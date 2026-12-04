// Three.js scene for the horror film grade
// Two-pass rendering: source + creatures to RT, then grade to screen

import * as THREE from 'three';
import { gradeVertexShader, gradeFragmentShader, sourceVertexShader, sourceFragmentShader } from './grade-shader';

export interface GradeControls {
  render: (time: number) => void;
  setRemoteStream: (stream: MediaStream) => void;
  setScare: (value: number) => void;
  setFxTexture: (texture: THREE.Texture | null) => void;
  cleanup: () => void;
  creatureScene: THREE.Scene;
  perspectiveCamera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  video: HTMLVideoElement;
}

export function startGrade(
  stream: MediaStream,
  container: HTMLElement
): GradeControls {
  // Create renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setSize(container.clientWidth, container.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.appendChild(renderer.domElement);
  
  // Create render target (same size as drawing buffer)
  const renderTarget = new THREE.WebGLRenderTarget(
    container.clientWidth * renderer.getPixelRatio(),
    container.clientHeight * renderer.getPixelRatio(),
    {
      type: THREE.UnsignedByteType,
      colorSpace: THREE.NoColorSpace,
      depthBuffer: true,
    }
  );
  
  // Create creature scene and perspective camera
  const creatureScene = new THREE.Scene();
  const perspectiveCamera = new THREE.PerspectiveCamera(
    75,
    container.clientWidth / container.clientHeight,
    0.1,
    100
  );
  perspectiveCamera.position.set(0, 0, 0);

  // Add lights to the creature scene (W5)
  const hemiLight = new THREE.HemisphereLight(0xb8a8e0, 0x3a2a22, 2.6);
  creatureScene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffd6a0, 2.2);
  dirLight.position.set(-2, 4, 3);
  creatureScene.add(dirLight);

  // P3: cool back light for rim lighting
  const rimLight = new THREE.DirectionalLight(0x9fd0ff, 1.4);
  rimLight.position.set(0, 2, -4);
  creatureScene.add(rimLight);
  
  // Create video texture from stream
  const video = document.createElement('video');
  video.srcObject = stream;
  video.autoplay = true;
  video.playsInline = true;
  video.muted = true;
  video.play();
  
  const videoTexture = new THREE.VideoTexture(video);
  videoTexture.colorSpace = THREE.SRGBColorSpace;
  
  // Detect front camera
  const videoTrack = stream.getVideoTracks()[0];
  const settings = videoTrack.getSettings();
  const isFrontCamera = settings.facingMode === 'user';
  
  // Create source shader material (cover fit, mirror, crossfade)
  const sourceMaterial = new THREE.ShaderMaterial({
    vertexShader: sourceVertexShader,
    fragmentShader: sourceFragmentShader,
    uniforms: {
      uSource: { value: videoTexture },
      uSourceAI: { value: null },
      uMix: { value: 0 },
      uMirror: { value: isFrontCamera ? 1 : 0 },
      uVideoAspect: { value: 1 },
      uScreenAspect: { value: container.clientWidth / container.clientHeight },
      uAIAspect: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  });
  
  // Create full screen quad for source
  const sourceGeometry = new THREE.PlaneGeometry(2, 2);
  const sourceMesh = new THREE.Mesh(sourceGeometry, sourceMaterial);
  sourceMesh.frustumCulled = false;
  
  // Create a simple scene for the source quad
  const sourceScene = new THREE.Scene();
  sourceScene.add(sourceMesh);

  // FX canvas quad (W3) - drawn after camera, before 3D
  let fxMesh: THREE.Mesh | null = null;
  let fxTexture: THREE.Texture | null = null;

  function setFxTexture(texture: THREE.Texture | null) {
    fxTexture = texture;
    if (texture && !fxMesh) {
      const fxMaterial = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const fxGeometry = new THREE.PlaneGeometry(2, 2);
      fxMesh = new THREE.Mesh(fxGeometry, fxMaterial);
      fxMesh.frustumCulled = false;
      sourceScene.add(fxMesh);
    } else if (fxMesh && texture) {
      (fxMesh.material as THREE.MeshBasicMaterial).map = texture;
    } else if (!texture && fxMesh) {
      sourceScene.remove(fxMesh);
      fxMesh = null;
    }
  }
  
  // Create orthographic camera for full screen quads
  const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  
  // Create a default mask texture (1x1 black) - removed, no longer used
  
  // Calculate cell and line sizes
  const pixelRatio = renderer.getPixelRatio();
  const cellSize = Math.max(2.0, 2.0 * pixelRatio);
  const lineSize = 1.0;
  
  // Create grade shader material
  const gradeMaterial = new THREE.ShaderMaterial({
    vertexShader: gradeVertexShader,
    fragmentShader: gradeFragmentShader,
    uniforms: {
      uSource: { value: renderTarget.texture },
      uTime: { value: 0 },
      uScare: { value: 0 },
      uCell: { value: cellSize },
      uLine: { value: lineSize },
      uResolution: { value: new THREE.Vector2(
        container.clientWidth * pixelRatio,
        container.clientHeight * pixelRatio
      ) },
    },
  });
  
  // Create full screen quad for grade
  const gradeGeometry = new THREE.PlaneGeometry(2, 2);
  const gradeMesh = new THREE.Mesh(gradeGeometry, gradeMaterial);
  gradeMesh.frustumCulled = false;
  
  // Create scene for grade quad
  const gradeScene = new THREE.Scene();
  gradeScene.add(gradeMesh);
  
  // AI stream crossfade state
  let aiVideo: HTMLVideoElement | null = null;
  let aiVideoTexture: THREE.VideoTexture | null = null;
  let crossfadeStart: number | null = null;
  const crossfadeDuration = 600; // ms
  
  // Handle window resize
  const handleResize = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    renderer.setSize(width, height);
    perspectiveCamera.aspect = width / height;
    perspectiveCamera.updateProjectionMatrix();
    
    // Resize render target
    const pixelRatio = renderer.getPixelRatio();
    renderTarget.setSize(width * pixelRatio, height * pixelRatio);
    
    // Update screen aspect
    sourceMaterial.uniforms.uScreenAspect.value = width / height;
    
    // Update resolution and pixel sizes
    const cellSize = Math.max(2.0, 2.0 * pixelRatio);
    const lineSize = 1.0;
    gradeMaterial.uniforms.uCell.value = cellSize;
    gradeMaterial.uniforms.uLine.value = lineSize;
    gradeMaterial.uniforms.uResolution.value.set(width * pixelRatio, height * pixelRatio);
  };
  window.addEventListener('resize', handleResize);
  
  // Render function
  const render = (time: number) => {
    gradeMaterial.uniforms.uTime.value = time / 1000; // convert to seconds
    
    // Update video aspect once video is ready
    if (video.videoWidth > 0) {
      sourceMaterial.uniforms.uVideoAspect.value = video.videoWidth / video.videoHeight;
    }
    if (aiVideo && aiVideo.videoWidth > 0) {
      sourceMaterial.uniforms.uAIAspect.value = aiVideo.videoWidth / aiVideo.videoHeight;
    }
    
    // Update crossfade
    if (crossfadeStart !== null) {
      const elapsed = time - crossfadeStart;
      const progress = Math.min(elapsed / crossfadeDuration, 1);
      sourceMaterial.uniforms.uMix.value = progress;
      
      if (progress >= 1) {
        crossfadeStart = null;
      }
    }
    
    // Pass 1: Render source + creatures to render target
    renderer.setRenderTarget(renderTarget);
    renderer.autoClear = false;
    renderer.clear(true, true, true);
    renderer.render(sourceScene, orthoCamera);
    renderer.clearDepth();
    renderer.render(creatureScene, perspectiveCamera);
    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    renderer.render(gradeScene, orthoCamera);
    renderer.autoClear = true;
  };
  
  // Set remote AI stream (crossfade from camera to AI)
  const setRemoteStream = (remoteStream: MediaStream) => {
    aiVideo = document.createElement('video');
    aiVideo.srcObject = remoteStream;
    aiVideo.autoplay = true;
    aiVideo.playsInline = true;
    aiVideo.muted = true;
    aiVideo.play();
    
    aiVideoTexture = new THREE.VideoTexture(aiVideo);
    aiVideoTexture.colorSpace = THREE.SRGBColorSpace;
    
    sourceMaterial.uniforms.uSourceAI.value = aiVideoTexture;
    crossfadeStart = performance.now();
  };
  
  // Set scare intensity
  const setScare = (value: number) => {
    gradeMaterial.uniforms.uScare.value = value;
  };
  
  // Cleanup
  const cleanup = () => {
    window.removeEventListener('resize', handleResize);
    renderer.dispose();
    sourceGeometry.dispose();
    gradeGeometry.dispose();
    sourceMaterial.dispose();
    gradeMaterial.dispose();
    videoTexture.dispose();
    if (aiVideoTexture) {
      aiVideoTexture.dispose();
    }
    renderTarget.dispose();
    video.srcObject = null;
    if (aiVideo) {
      aiVideo.srcObject = null;
    }
  };
  
  return {
    render,
    setRemoteStream,
    setScare,
    setFxTexture,
    cleanup,
    creatureScene,
    perspectiveCamera,
    renderer,
    video,
  };
}
