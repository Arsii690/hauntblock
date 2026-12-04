import * as THREE from 'three';
import { buildVoxel, getBoxes } from './voxel.js';
import { gloomling, cubeGhost, lanternMoth, bat, miniSkeleton, vampire, pumpkinImp } from './models.js';
import { canSpawn, pickCreatureType, type CreatureType } from './spawner.js';
import type { AudioEngine } from './audio.js';
import * as synth from './synth.js';

interface CreatureInstance {
  type: CreatureType;
  model: THREE.Group;
  phase: 'emerge' | 'drift' | 'rush' | 'burst' | 'timeout' | 'done';
  spawnTime: number;
  portalWorldPos: THREE.Vector3;
  currentZ: number;
  targetZ: number;
  driftStartTime: number;
  rushStartTime: number;
  burstStartTime: number;
  burstCubes: BurstCube[];
  flameLight?: THREE.PointLight;
  fragments?: THREE.Object3D[];
  wings?: THREE.Object3D[];
  driftPhase: number;
}

interface BurstCube {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
  startTime: number;
}

interface KillEffect {
  position: THREE.Vector3;
  startTime: number;
  element: HTMLDivElement;
}

export function startCreatures(
  scene: THREE.Scene,
  camera: THREE.Camera,
  onScare: (value: number) => void,
  onKill: (count: number) => void
): {
  update: (nowMs: number) => void;
  handleTap: (x: number, y: number, camera: THREE.Camera) => boolean;
  spawnCreature: (portalWorldPos: THREE.Vector3) => void;
  getAliveCount: () => number;
  getCreatureScreenPositions: () => Array<{ x: number; y: number }>;
  cleanup: () => void;
} {
  const creatures: CreatureInstance[] = [];
  const killEffects: KillEffect[] = [];
  let totalKills = 0;
  let activeRush: CreatureInstance | null = null;

  const raycaster = new THREE.Raycaster();
  const tapPoint = new THREE.Vector2();

  function createCreature(type: CreatureType, portalWorldPos: THREE.Vector3, nowMs: number): CreatureInstance {
    let boxes;
    
    switch (type) {
      case 'ghost':
        boxes = cubeGhost();
        break;
      case 'bat':
        boxes = bat();
        break;
      case 'miniSkeleton':
        boxes = miniSkeleton();
        break;
      case 'vampire':
        boxes = vampire();
        break;
      case 'pumpkinImp':
        boxes = pumpkinImp();
        break;
      case 'gloomling':
        boxes = gloomling();
        break;
      case 'lanternMoth':
        boxes = lanternMoth();
        break;
    }

    const model = buildVoxel(boxes);
    model.scale.setScalar(0.2); // Start small for emerge
    model.position.copy(portalWorldPos);
    scene.add(model);

    const instance: CreatureInstance = {
      type,
      model,
      phase: 'emerge',
      spawnTime: nowMs,
      portalWorldPos: portalWorldPos.clone(),
      currentZ: portalWorldPos.z,
      targetZ: 1.6,
      driftStartTime: 0,
      rushStartTime: 0,
      burstStartTime: 0,
      burstCubes: [],
      driftPhase: Math.random() * Math.PI * 2,
    };

    // Find wings for bat, lanternMoth
    if (type === 'bat' || type === 'lanternMoth') {
      const wings: THREE.Object3D[] = [];
      model.traverse((child) => {
        if (child instanceof THREE.InstancedMesh) {
          const material = child.material as THREE.MeshStandardMaterial;
          const color = material.color.getHex();
          if (type === 'bat' && color === 0x4a3560) {
            wings.push(child);
          } else if (type === 'lanternMoth' && color === 0xe8dcc0) {
            wings.push(child);
          }
        }
      });
      if (wings.length > 0) {
        instance.wings = wings;
      }
    }

    // Find fragments for gloomling
    if (type === 'gloomling') {
      const fragments: THREE.Object3D[] = [];
      model.traverse((child) => {
        if (child instanceof THREE.InstancedMesh) {
          const material = child.material as THREE.MeshStandardMaterial;
          if (material.opacity < 1 && material.opacity > 0.8) {
            fragments.push(child);
          }
        }
      });
      if (fragments.length > 0) {
        instance.fragments = fragments;
      }
    }

    // Add flame light
    if (type === 'gloomling' || type === 'lanternMoth') {
      const light = new THREE.PointLight(0xffa040, 1.5, 3);
      if (type === 'gloomling') {
        light.position.set(0, 1.0, 0);
      } else {
        light.position.set(0, 0.9, 0);
      }
      model.add(light);
      instance.flameLight = light;
    }

    return instance;
  }

  function burstCreature(instance: CreatureInstance, nowMs: number, killPosition?: THREE.Vector3) {
    if (instance.phase === 'burst' || instance.phase === 'done') return;

    instance.phase = 'burst';
    instance.burstStartTime = nowMs;
    instance.model.visible = false;

    const boxes = getBoxes(instance.model);
    const worldPos = killPosition || new THREE.Vector3();
    if (!killPosition) {
      instance.model.getWorldPosition(worldPos);
    }

    for (const box of boxes) {
      const geometry = new THREE.BoxGeometry(box.w, box.h, box.d);
      const material = new THREE.MeshStandardMaterial({
        color: box.color,
        roughness: 0.85,
        metalness: 0,
        emissive: box.emissive ?? 0,
        emissiveIntensity: box.emissive ? 1.6 : 0,
        transparent: box.opacity !== undefined && box.opacity < 1,
        opacity: box.opacity ?? 1,
      });

      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(
        worldPos.x + box.x + box.w / 2,
        worldPos.y + box.y + box.h / 2,
        worldPos.z + box.z + box.d / 2
      );

      scene.add(mesh);

      const speed = 2 + Math.random() * 3;
      const angle = Math.random() * Math.PI * 2;
      const elevation = Math.random() * Math.PI / 3;
      
      const velocity = new THREE.Vector3(
        Math.cos(angle) * Math.cos(elevation) * speed,
        Math.sin(elevation) * speed,
        Math.sin(angle) * Math.cos(elevation) * speed
      );

      const angularVelocity = new THREE.Vector3(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      );

      instance.burstCubes.push({
        mesh,
        velocity,
        angularVelocity,
        startTime: nowMs,
      });
    }

    synth.sfx.poof();
  }

  function easeOut(t: number): number {
    return 1 - Math.pow(1 - t, 3);
  }

  let lastRushTime = -Infinity;

  function updateCreatures(nowMs: number) {
    for (let i = creatures.length - 1; i >= 0; i--) {
      const creature = creatures[i];
      const elapsed = nowMs - creature.spawnTime;

      if (creature.phase === 'burst') {
        const burstElapsed = nowMs - creature.burstStartTime;
        const burstDuration = 900;

        if (burstElapsed >= burstDuration) {
          for (const cube of creature.burstCubes) {
            scene.remove(cube.mesh);
          }
          scene.remove(creature.model);
          creatures.splice(i, 1);
          continue;
        }

        for (const cube of creature.burstCubes) {
          const dt = 0.016;
          cube.velocity.y -= 9.8 * dt;
          cube.mesh.position.addScaledVector(cube.velocity, dt);
          cube.mesh.rotation.x += cube.angularVelocity.x * dt;
          cube.mesh.rotation.y += cube.angularVelocity.y * dt;
          cube.mesh.rotation.z += cube.angularVelocity.z * dt;

          const t = burstElapsed / burstDuration;
          const material = cube.mesh.material as THREE.MeshStandardMaterial;
          material.opacity = 1 - t;
        }

        continue;
      }

      if (creature.phase === 'emerge') {
        const emergeT = Math.min(elapsed / 700, 1);
        const scale = 0.55 * (0.2 + easeOut(emergeT) * 0.8);
        creature.model.scale.setScalar(scale);

        const moveDistance = 0.6;
        creature.currentZ = creature.portalWorldPos.z + moveDistance * easeOut(emergeT);
        creature.model.position.z = creature.currentZ;

        if (emergeT >= 1) {
          creature.phase = 'drift';
          creature.driftStartTime = nowMs;
          creature.currentZ = creature.portalWorldPos.z + 0.6;
        }
      } else if (creature.phase === 'drift') {
        const driftElapsed = nowMs - creature.driftStartTime;
        const driftT = Math.min(driftElapsed / 6000, 1);

        const startZ = creature.portalWorldPos.z + 0.6;
        const endZ = 2.4;
        creature.currentZ = startZ + (endZ - startZ) * driftT;
        creature.model.position.z = creature.currentZ;

        // Type-specific motion
        const time = nowMs / 1000;
        if (creature.type === 'ghost') {
          // Figure of eight drift with bob
          const scale = 0.15;
          creature.model.position.x = creature.portalWorldPos.x + Math.sin(time * 0.5 + creature.driftPhase) * scale;
          creature.model.position.y = creature.portalWorldPos.y + Math.sin(time * 0.5 + creature.driftPhase + Math.PI / 2) * scale * 0.5 + Math.sin(time * 2) * 0.08;
        } else if (creature.type === 'bat') {
          // Erratic darting
          const dartT = Math.sin(time * 3 + creature.driftPhase) * Math.sin(time * 5);
          creature.model.position.x = creature.portalWorldPos.x + dartT * 0.2;
          creature.model.position.y = creature.portalWorldPos.y + Math.abs(Math.sin(time * 2.5)) * 0.1;

          // Flap wings at 10 Hz
          if (creature.wings) {
            const flapT = time * 10;
            const flapAngle = Math.sin(flapT * Math.PI * 2) * 0.4;
            for (const wing of creature.wings) {
              wing.rotation.y = flapAngle;
            }
          }
        } else if (creature.type === 'miniSkeleton') {
          // Hops with rattle wobble
          const hopT = (time % 0.6) / 0.6;
          const hop = Math.abs(Math.sin(hopT * Math.PI)) * 0.15;
          creature.model.position.y = creature.portalWorldPos.y + hop;
          creature.model.rotation.z = Math.sin(time * 8) * 0.1;
        } else if (creature.type === 'vampire') {
          // Glides with cape sway and one swoop
          creature.model.position.x = creature.portalWorldPos.x + Math.sin(time * 0.3 + creature.driftPhase) * 0.1;
          if (driftElapsed > 2000 && driftElapsed < 2800) {
            const swoopT = (driftElapsed - 2000) / 800;
            creature.model.position.y = creature.portalWorldPos.y - Math.sin(swoopT * Math.PI) * 0.3;
          }
        } else if (creature.type === 'pumpkinImp') {
          // Bounces
          const bounceT = (time % 0.5) / 0.5;
          const bounce = Math.abs(Math.sin(bounceT * Math.PI)) * 0.18;
          creature.model.position.y = creature.portalWorldPos.y + bounce;
        } else if (creature.type === 'gloomling') {
          // Bob like teammate's
          const bob = Math.sin(time * Math.PI + creature.driftPhase) * 0.035;
          creature.model.position.y = creature.portalWorldPos.y + bob;

          // Fragments orbit
          if (creature.fragments) {
            const orbitT = time / 3;
            for (const fragment of creature.fragments) {
              fragment.rotation.y = orbitT * Math.PI * 2;
            }
          }
        } else if (creature.type === 'lanternMoth') {
          // Flutters
          const flutter = Math.sin(time * 4) * 0.08;
          creature.model.position.y = 1.3 + flutter;

          if (creature.wings) {
            const flapT = time * 6;
            const flapAngle = Math.sin(flapT * Math.PI * 2) * 0.3;
            for (const wing of creature.wings) {
              wing.rotation.y = flapAngle;
            }
          }
        }

        // Q3: Check if 6s drift is done
        if (driftT >= 1) {
          const canRush = !activeRush && (nowMs - lastRushTime >= 8000);
          if (canRush) {
            creature.phase = 'rush';
            creature.rushStartTime = nowMs;
            activeRush = creature;
            lastRushTime = nowMs;
          } else {
            // Q1: Timeout without rushing - shrink and whoosh
            creature.phase = 'timeout';
            creature.burstStartTime = nowMs;
            synth.sfx.whoosh();
          }
        }
      } else if (creature.phase === 'timeout') {
        // Q1: Shrink to 0 over 400ms and move back toward spawn
        const timeoutElapsed = nowMs - creature.burstStartTime;
        const timeoutT = Math.min(timeoutElapsed / 400, 1);
        
        creature.model.scale.setScalar(0.55 * (1 - timeoutT));
        creature.model.position.z = creature.currentZ + (creature.portalWorldPos.z - creature.currentZ) * timeoutT;
        
        if (timeoutT >= 1) {
          scene.remove(creature.model);
          creatures.splice(i, 1);
          if (activeRush === creature) {
            activeRush = null;
          }
        }
      } else if (creature.phase === 'rush') {
        const rushElapsed = nowMs - creature.rushStartTime;
        const rushT = Math.min(rushElapsed / 1200, 1);

        // Move to camera front at 0.6m
        const startZ = creature.currentZ;
        const endZ = -0.6;
        creature.model.position.z = startZ + (endZ - startZ) * rushT;

        // Move x to center
        creature.model.position.x += (0 - creature.model.position.x) * 0.05;

        if (rushT >= 1) {
          // Lunge
          creature.model.scale.setScalar(0.55 * 1.3);
          onScare(1);

          if ('vibrate' in navigator) {
            navigator.vibrate([60, 30, 120]);
          }

          // Burst after lunge
          setTimeout(() => {
            burstCreature(creature, performance.now());
            if (activeRush === creature) {
              activeRush = null;
            }
          }, 120);
        }
      }

      // Face camera (yaw only)
      const cameraPos = camera.position;
      const dirToCamera = new THREE.Vector3(
        cameraPos.x - creature.model.position.x,
        0,
        cameraPos.z - creature.model.position.z
      ).normalize();
      const angle = Math.atan2(dirToCamera.x, dirToCamera.z);
      creature.model.rotation.y = angle;
    }

    // Update kill effects
    for (let i = killEffects.length - 1; i >= 0; i--) {
      const effect = killEffects[i];
      const elapsed = nowMs - effect.startTime;

      if (elapsed >= 500) {
        effect.element.remove();
        killEffects.splice(i, 1);
      } else {
        const t = elapsed / 500;
        const y = -20 * t;
        const opacity = 1 - t;
        effect.element.style.transform = `translate(-50%, ${y}px)`;
        effect.element.style.opacity = opacity.toString();
      }
    }
  }

  function showKillEffect(screenX: number, screenY: number) {
    const element = document.createElement('div');
    element.style.position = 'fixed';
    element.style.left = `${screenX}px`;
    element.style.top = `${screenY}px`;
    element.style.transform = 'translate(-50%, 0)';
    element.style.fontSize = '16px';
    element.style.fontFamily = "'Hauntify Pixel', monospace";
    element.style.color = '#ffd166';
    element.style.textShadow = '2px 0 0 #2a0f3a, -2px 0 0 #2a0f3a, 0 2px 0 #2a0f3a, 0 -2px 0 #2a0f3a';
    element.style.pointerEvents = 'none';
    element.style.zIndex = '100';
    element.textContent = '+1';
    document.body.appendChild(element);

    killEffects.push({
      position: new THREE.Vector3(),
      startTime: performance.now(),
      element,
    });
  }

  function handleTap(x: number, y: number, camera: THREE.Camera): boolean {
    tapPoint.set(x, y);
    raycaster.setFromCamera(tapPoint, camera);

    const visibleModels = creatures
      .filter((c) => c.model.visible && c.phase !== 'burst' && c.phase !== 'done')
      .map((c) => c.model);

    const intersects = raycaster.intersectObjects(visibleModels, true);

    if (intersects.length > 0) {
      const hitModel = intersects[0].object;
      let hitCreature: CreatureInstance | undefined;

      for (const creature of creatures) {
        if (creature.model === hitModel || creature.model.children.includes(hitModel as any)) {
          hitCreature = creature;
          break;
        }

        let found = false;
        creature.model.traverse((child) => {
          if (child === hitModel) {
            found = true;
          }
        });
        if (found) {
          hitCreature = creature;
          break;
        }
      }

      if (hitCreature) {
        const screenPos = intersects[0].point.clone().project(camera);
        const screenX = (screenPos.x + 1) / 2 * window.innerWidth;
        const screenY = -(screenPos.y - 1) / 2 * window.innerHeight;

        burstCreature(hitCreature, performance.now(), intersects[0].point);
        totalKills++;
        onKill(totalKills);
        showKillEffect(screenX, screenY);

        if (activeRush === hitCreature) {
          activeRush = null;
        }

        return true;
      }
    }

    return false;
  }

  function spawnCreature(portalWorldPos: THREE.Vector3) {
    const type = pickCreatureType(Math.random);
    const instance = createCreature(type, portalWorldPos, performance.now());
    creatures.push(instance);
  }

  function getAliveCount(): number {
    return creatures.filter((c) => c.phase !== 'burst' && c.phase !== 'done').length;
  }

  function getCreatureScreenPositions(): Array<{ x: number; y: number }> {
    const positions: Array<{ x: number; y: number }> = [];
    for (const creature of creatures) {
      if (creature.phase === 'burst' || creature.phase === 'done') continue;
      const worldPos = new THREE.Vector3();
      creature.model.getWorldPosition(worldPos);
      const screenPos = worldPos.clone().project(camera);
      positions.push({
        x: (screenPos.x + 1) / 2 * window.innerWidth,
        y: -(screenPos.y - 1) / 2 * window.innerHeight,
      });
    }
    return positions;
  }

  function cleanup() {
    for (const creature of creatures) {
      scene.remove(creature.model);
      for (const cube of creature.burstCubes) {
        scene.remove(cube.mesh);
      }
    }
    creatures.length = 0;

    for (const effect of killEffects) {
      effect.element.remove();
    }
    killEffects.length = 0;
  }

  return {
    update: updateCreatures,
    handleTap,
    spawnCreature,
    getAliveCount,
    getCreatureScreenPositions,
    cleanup,
  };
}
