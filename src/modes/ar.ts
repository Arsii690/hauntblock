import {
  WebGLRenderer,
  Group,
  Scene,
  PerspectiveCamera,
  Mesh,
  BoxGeometry,
  MeshBasicMaterial,
  Matrix4,
} from 'three';
import { addLights } from '../scene/lights';
import { cellOnSurface, Tool, Target } from '../core/placement';
import { raycastBlocks, BlockHit } from '../core/raycast';
import { transformPoint, transformDirection, invertRigid, yawPose, gridPoseFrom, anchorOffset } from '../core/transform';
import { Cell, Vec3 } from '../core/types';
import { ModeHooks } from './viewer';

// SHIFT matrix: moves the center of cell (0, 0, 0) to the surface point
const SHIFT: number[] = [
  1, 0, 0, 0,
  0, 1, 0, 0,
  0, 0, 1, 0,
  -0.05, 0, -0.05, 1,
];

/**
 * Starts live mode (AR) on an existing session.
 * Returns a promise that resolves when the session ends.
 */
export async function startAr(
  renderer: WebGLRenderer,
  session: XRSession,
  overlay: HTMLElement,
  content: Group,
  hooks: ModeHooks,
  onEnd: () => void
): Promise<void> {
  // Step 3: Create scene with lights and content, no background/fog/floor
  const scene = new Scene();
  addLights(scene);
  scene.add(content);

  // Create camera (replaced by XR camera during presentation)
  const camera = new PerspectiveCamera(50, 1, 0.01, 100);

  // Create ghost block as child of content
  const ghostGeometry = new BoxGeometry(0.102, 0.102, 0.102);
  const ghostMaterial = new MeshBasicMaterial({
    color: '#4DFFC3',
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
  });
  const ghost = new Mesh(ghostGeometry, ghostMaterial);
  ghost.visible = false;
  content.add(ghost);

  // Disable auto-update for content - we'll set matrix manually
  content.matrixAutoUpdate = false;

  // Set up XR reference space
  await renderer.xr.setReferenceSpaceType('local');
  await renderer.xr.setSession(session);

  // Get reference spaces
  const refSpace = renderer.xr.getReferenceSpace()!;
  const viewerSpace = await session.requestReferenceSpace('viewer');

  // Request hit test source
  const hitTestSource = await session.requestHitTestSource?.({ space: viewerSpace });

  // If hit test is not available, show notice and end session
  if (!hitTestSource) {
    hooks.notice('Could not start AR. You can still explore without AR.');
    await session.end();
    return;
  }

  // State variables
  let gridPose: number[] | null = null;
  let offset: number[] | null = null;
  let anchor: XRAnchor | null = null;
  let pendingTap = false;
  let hasFoundSurface = false;
  let lastTrackingOk = true;
  let lastSurfaceOk = true;

  // Step 4: beforexrselect listener to prevent HUD taps from acting in the room
  const onBeforeXRSelect = (e: Event) => {
    if (e.target !== overlay) {
      e.preventDefault();
    }
  };
  overlay.addEventListener('beforexrselect', onBeforeXRSelect);

  // Step 5: Session select event only sets pendingTap
  const onSelect = () => {
    pendingTap = true;
  };
  session.addEventListener('select', onSelect);

  // Step 7: Session end handler
  const onSessionEnd = () => {
    renderer.setAnimationLoop(null);
    hitTestSource.cancel();
    overlay.removeEventListener('beforexrselect', onBeforeXRSelect);
    session.removeEventListener('select', onSelect);
    content.remove(ghost);
    content.matrixAutoUpdate = true;
    content.visible = true;
    onEnd();
  };
  session.addEventListener('end', onSessionEnd);

  // Animation loop
  const animate = (time: number, frame?: XRFrame) => {
    if (!frame) return;

    // Step 5.1: Get viewer pose
    const viewerPose = frame.getViewerPose(refSpace);
    if (!viewerPose) {
      if (lastTrackingOk) {
        hooks.notice('Move your phone slowly to find the room again');
        lastTrackingOk = false;
      }
      pendingTap = false;
      renderer.render(scene, camera);
      return;
    }

    if (!lastTrackingOk) {
      hooks.notice('');
      lastTrackingOk = true;
    }

    // Step 5.2: Handle anchor tracking
    let currentGridPose = gridPose;
    if (anchor && frame.trackedAnchors?.has(anchor)) {
      const anchorPose = frame.getPose(anchor.anchorSpace, refSpace) ?? null;
      if (anchorPose) {
        currentGridPose = gridPoseFrom(anchorPose.transform.matrix, offset!);
      }
      // Otherwise keep the last gridPose
    }

    // Step 5.3: Hit test
    const hitTestResults = frame.getHitTestResults(hitTestSource);
    let hitPose: XRPose | null = null;
    let surfacePoint: Vec3 | null = null;
    let surfaceNormal: Vec3 | null = null;
    let surfaceHit = false;

    if (hitTestResults.length > 0) {
      hitPose = hitTestResults[0].getPose(refSpace) ?? null;
      if (hitPose) {
        const hm = hitPose.transform.matrix;
        surfacePoint = { x: hm[12], y: hm[13], z: hm[14] };
        // Y axis of hit pose is the surface normal
        surfaceNormal = { x: hm[4], y: hm[5], z: hm[6] };
        surfaceHit = true;

        // Show surface notice until first hit
        if (!hasFoundSurface) {
          hasFoundSurface = true;
          hooks.notice('');
        }
      }
    }

    // Track surface state for notices
    if (surfaceHit !== lastSurfaceOk) {
      if (!surfaceHit && hasFoundSurface) {
        hooks.notice('Move your phone slowly to find a surface');
      }
      lastSurfaceOk = surfaceHit;
    }

    // Step 5.4: Get viewer matrix for ray
    const vm = viewerPose.transform.matrix;
    const rayOrigin: Vec3 = { x: vm[12], y: vm[13], z: vm[14] };
    const cameraForward: Vec3 = { x: -vm[8], y: -vm[9], z: -vm[10] };

    // Step 5.5: Determine P (grid pose or aim pose)
    let P: number[] | null = null;
    if (gridPose) {
      P = gridPose;
    } else if (surfaceHit && surfacePoint && surfaceNormal) {
      // Create grid pose at surface
      P = gridPoseFrom(
        yawPose(surfacePoint, cameraForward),
        SHIFT
      );
    }

    // Step 5.6: Transform to grid space and raycast
    let gridRayOrigin: Vec3 | null = null;
    let gridCameraForward: Vec3 | null = null;
    let gridSurfacePoint: Vec3 | null = null;
    let gridSurfaceNormal: Vec3 | null = null;
    let blockHit: BlockHit | null = null;
    let surfaceDistance = Infinity;

    if (P) {
      const inv = invertRigid(P);
      gridRayOrigin = transformPoint(inv, rayOrigin);
      gridCameraForward = transformDirection(inv, cameraForward);

      if (surfacePoint && surfaceNormal) {
        gridSurfacePoint = transformPoint(inv, surfacePoint);
        gridSurfaceNormal = transformDirection(inv, surfaceNormal);
        surfaceDistance = Math.sqrt(
          (gridSurfacePoint.x - gridRayOrigin.x) ** 2 +
          (gridSurfacePoint.y - gridRayOrigin.y) ** 2 +
          (gridSurfacePoint.z - gridRayOrigin.z) ** 2
        );
      }

      // Raycast against blocks (only after grid exists)
      if (gridRayOrigin && gridCameraForward && gridPose) {
        blockHit = raycastBlocks(gridRayOrigin, gridCameraForward, 5, hooks.isSolid);
      }
    }

    // Step 5.7: Determine target
    let target: Target | null = null;

    if (blockHit) {
      const useBlock = !surfaceHit || blockHit.distance <= surfaceDistance + 0.05;
      if (useBlock) {
        target = { kind: 'block', hit: blockHit };
      } else if (gridSurfacePoint && gridSurfaceNormal) {
        const cell = cellOnSurface(gridSurfacePoint, gridSurfaceNormal);
        target = { kind: 'surface', cell };
      }
    } else if (surfaceHit && gridSurfacePoint && gridSurfaceNormal) {
      const cell = cellOnSurface(gridSurfacePoint, gridSurfaceNormal);
      target = { kind: 'surface', cell };
    }

    // Update ghost visibility
    const currentTool = hooks.tool();
    const targetCellResult = target && currentTool === 'build' ? (
      target.kind === 'surface' ? target.cell :
      { x: target.hit.cell.x + target.hit.normal.x, y: target.hit.cell.y + target.hit.normal.y, z: target.hit.cell.z + target.hit.normal.z }
    ) : null;

    if (currentTool === 'build' && targetCellResult && gridPose) {
      ghost.position.set(
        (targetCellResult.x + 0.5) * 0.1,
        (targetCellResult.y + 0.5) * 0.1,
        (targetCellResult.z + 0.5) * 0.1
      );
      ghost.visible = true;
    } else {
      ghost.visible = false;
    }

    // Step 5.8: Handle tap
    if (pendingTap) {
      pendingTap = false;

      if (!gridPose && target?.kind === 'surface') {
        // First tap on a surface creates the grid
        if (P) {
          gridPose = P;
          currentGridPose = P;

          // Create anchor if supported
          const anchorsSupported = session.enabledFeatures?.includes('anchors');
          if (anchorsSupported && hitPose && target.kind === 'surface') {
            const hm = hitPose.transform.matrix;
            offset = anchorOffset(hm, gridPose);
            // Use createAnchor - it creates anchor at the hit test location
            const hitTestResult = hitTestResults[0] as XRHitTestResult;
            if (hitTestResult.createAnchor) {
              const createAnchorResult = hitTestResult.createAnchor();
              if (createAnchorResult) {
                createAnchorResult.then((createdAnchor: XRAnchor) => {
                  anchor = createdAnchor;
                }).catch(() => {
                  // Anchor creation failed, continue without anchor
                });
              }
            }
          }
        }
      }

      // If grid exists and there's a target, process the tap
      if (gridPose && target) {
        hooks.onTap(target);
      }
    }

    // Step 5.9: Render
    if (P) {
      content.visible = true;
      const matrix = new Matrix4();
      matrix.fromArray(P);
      content.matrix.copy(matrix);
      content.matrixWorldNeedsUpdate = true;
    }

    hooks.onFrame(time);
    renderer.render(scene, camera);
  };

  renderer.setAnimationLoop(animate);
}