// Creature rendering and behavior
// Loads creature images, renders them in the scene, handles STALK/RUSH/PEEK events

import * as THREE from 'three';
import { initialState, update, rushDistance, type DirectorState, type ScareEvent } from './scare-director';
import type { AudioEngine } from './audio';

export interface CreatureControls {
  update: (nowMs: number, audio: AudioEngine) => void;
  handleTap: (x: number, y: number, camera: THREE.Camera, audio: AudioEngine) => void;
  cleanup: () => void;
}

const CREATURE_FILES = {
  wraith: `${import.meta.env.BASE_URL}haunt/creatures/wraith.webp`,
  crawler: `${import.meta.env.BASE_URL}haunt/creatures/crawler.webp`,
  'skeleton-king': `${import.meta.env.BASE_URL}haunt/creatures/skeleton-king.webp`,
  scarecrow: `${import.meta.env.BASE_URL}haunt/creatures/scarecrow.webp`,
  stitched: `${import.meta.env.BASE_URL}haunt/creatures/stitched.webp`,
};

const CREATURE_HEIGHTS = {
  wraith: 1.75,
  crawler: 0.95,
  'skeleton-king': 1.9,
  scarecrow: 1.85,
  stitched: 2.0,
};

const EYE_HEIGHT = 1.55;

interface CreatureMesh {
  id: string;
  mesh: THREE.Mesh;
  shadow: THREE.Mesh;
  texture: THREE.Texture;
  aspectRatio: number;
  baseScale: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function startCreatures(
  gradeScene: THREE.Scene,
  camera: THREE.Camera,
  onScare: (value: number) => void
): CreatureControls {
  const creatures: { [key: string]: CreatureMesh } = {};
  const textureLoader = new THREE.TextureLoader();
  
  // Check for reduced motion
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  
  // Add exponential fog
  gradeScene.fog = new THREE.FogExp2(0x070a09, 0.035);
  
  // Initialize scare director
  let directorState: DirectorState = initialState(performance.now());
  
  // Track active events and their animation state
  const activeAnimations = new Map<number, {
    event: ScareEvent;
    lungeStartTime?: number;
    banishStartTime?: number;
  }>();
  
  // Scare decay state
  let scareDecayStartTime: number | null = null;
  let scareDecayDuration = 700; // ms
  
  // Raycaster for tap detection
  const raycaster = new THREE.Raycaster();
  const tapPoint = new THREE.Vector2();
  
  // Track played sounds per event
  const playedSounds = new Set<string>();
  
  // Load creature images with TextureLoader
  for (const [id, path] of Object.entries(CREATURE_FILES)) {
    textureLoader.loadAsync(path).then(texture => {
      texture.colorSpace = THREE.NoColorSpace;
      
      const aspectRatio = texture.image.width / texture.image.height;
      const height = CREATURE_HEIGHTS[id as keyof typeof CREATURE_HEIGHTS];
      const width = height * aspectRatio;
      
      // Create geometry sized from real height
      const geometry = new THREE.PlaneGeometry(width, height);
      
      // Create material
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        alphaTest: 0.05,
        depthWrite: false,
        fog: true,
        color: new THREE.Color(1, 1, 1),
      });
      
      const mesh = new THREE.Mesh(geometry, material);
      mesh.visible = false;
      mesh.renderOrder = 1;
      gradeScene.add(mesh);
      
      // Create contact shadow (flat plane on ground)
      const shadowSize = 0.9 * height;
      const shadowGeometry = new THREE.PlaneGeometry(shadowSize, shadowSize);
      shadowGeometry.rotateX(-Math.PI / 2);
      
      const shadowCanvas = document.createElement('canvas');
      shadowCanvas.width = 128;
      shadowCanvas.height = 128;
      const ctx = shadowCanvas.getContext('2d')!;
      const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 128, 128);
      
      const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
      const shadowMaterial = new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
        fog: true,
      });
      const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
      shadow.visible = false;
      gradeScene.add(shadow);
      
      creatures[id] = {
        id,
        mesh,
        shadow,
        texture,
        aspectRatio,
        baseScale: 1,
        height,
      };
    }).catch(() => {
      // Skip missing files silently
    });
  }
  
  // Update function
  function updateCreatures(nowMs: number, audio: AudioEngine) {
    // Update director state
    directorState = update(directorState, nowMs, Math.random);
    
    // Hide all creatures first
    for (const creature of Object.values(creatures)) {
      creature.mesh.visible = false;
      creature.shadow.visible = false;
    }
    
    // Handle scare decay
    if (scareDecayStartTime !== null) {
      const elapsed = nowMs - scareDecayStartTime;
      const progress = clamp(elapsed / scareDecayDuration, 0, 1);
      const scareValue = 1 - progress;
      onScare(scareValue);
      
      if (progress >= 1) {
        scareDecayStartTime = null;
        onScare(0);
        // Ramp heartbeat back down
        audio.setHeartbeatGain(0);
      }
    }
    
    // Process active events
    for (const event of directorState.events) {
      const creature = creatures[event.creature];
      if (!creature) continue;
      
      const elapsed = nowMs - event.startTime;
      const progress = elapsed / event.duration;
      
      // Skip if event hasn't started or has ended
      if (elapsed < 0 || progress > 1) {
        activeAnimations.delete(event.startTime);
        continue;
      }
      
      // Get or create animation state
      let animState = activeAnimations.get(event.startTime);
      if (!animState) {
        animState = { event };
        activeAnimations.set(event.startTime, animState);
      }
      
      // Check if banished
      if (animState.banishStartTime !== undefined) {
        const banishElapsed = nowMs - animState.banishStartTime;
        const banishProgress = clamp(banishElapsed / 500, 0, 1);
        
        if (banishProgress < 1) {
          // Fade out
          creature.mesh.visible = true;
          creature.shadow.visible = true;
          (creature.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - banishProgress;
          (creature.shadow.material as THREE.MeshBasicMaterial).opacity = 1 - banishProgress;
          
          // Position at last known position (don't update during banish)
        }
        continue;
      }
      
      // Show creature
      creature.mesh.visible = true;
      creature.shadow.visible = true;
      (creature.mesh.material as THREE.MeshBasicMaterial).opacity = 1;
      (creature.shadow.material as THREE.MeshBasicMaterial).opacity = 1;
      
      // Calculate Y position: feet on floor
      const meshY = -EYE_HEIGHT + creature.height / 2;
      const shadowY = -EYE_HEIGHT + 0.01;
      
      // Position and animate based on type
      if (event.type === 'STALK') {
        // Position at side, far away
        const z = -6;
        creature.mesh.position.set(event.x, meshY, z);
        creature.shadow.position.set(event.x, shadowY, z);
        
        // Sway animation (0.5 Hz)
        const swayAngle = Math.sin(nowMs / 1000 * Math.PI) * 0.05;
        creature.mesh.rotation.z = swayAngle;
        
        creature.baseScale = 1;
        creature.mesh.scale.set(1, 1, 1);
        
        // Play footsteps at start (once per event)
        const walkCue = `${event.startTime}:footsteps-walk`;
        if (!playedSounds.has(walkCue)) {
          audio.playFootstepsWalk(event.x, Math.abs(z));
          playedSounds.add(walkCue);
        }
        
      } else if (event.type === 'RUSH') {
        // Run at camera
        const rushDuration = event.rushDuration || 1800;
        const t = Math.min(elapsed, rushDuration);
        const z = -rushDistance(t / 1000, rushDuration / 1000);
        
        // X moves from event.x to 0
        const xProgress = clamp(t / rushDuration, 0, 1);
        const x = event.x * (1 - xProgress);
        
        creature.mesh.position.set(x, meshY, z);
        creature.shadow.position.set(x, shadowY, z);
        
        // Bobbing with stride
        const strideFreq = 4; // Hz
        const bobAmount = 0.1;
        const bob = Math.sin(nowMs / 1000 * Math.PI * 2 * strideFreq) * bobAmount;
        creature.mesh.position.y += bob;
        
        // Play running footsteps once at start, with ramping playbackRate
        const runCue = `${event.startTime}:footsteps-run`;
        if (!playedSounds.has(runCue)) {
          const distance = Math.abs(z);
          audio.playFootstepsRun(x, distance, 1.0);
          playedSounds.add(runCue);
        }
        
        // Update heartbeat based on distance
        const distance = Math.abs(z);
        const heartbeatGain = clamp(1 - distance / 10, 0, 0.8);
        audio.setHeartbeatGain(heartbeatGain);
        
        // Check for lunge (at 0.6m)
        if (distance <= 0.6 && !animState.lungeStartTime) {
          animState.lungeStartTime = nowMs;
          
          // Play scream and stinger (once)
          const screamCue = `${event.startTime}:scream`;
          if (!playedSounds.has(screamCue)) {
            audio.playScream(x);
            playedSounds.add(screamCue);
          }
          const stingerCue = `${event.startTime}:stinger`;
          if (!playedSounds.has(stingerCue)) {
            audio.playStinger();
            playedSounds.add(stingerCue);
          }
          
          // Vibrate if available
          if ('vibrate' in navigator) {
            navigator.vibrate([80, 40, 160]);
          }
          
          // Start scare spike
          onScare(1);
          scareDecayStartTime = nowMs;
        }
        
        // Lunge animation
        if (animState.lungeStartTime) {
          const lungeElapsed = nowMs - animState.lungeStartTime;
          const lungeProgress = clamp(lungeElapsed / 120, 0, 1);
          
          if (lungeProgress < 1 && !prefersReducedMotion) {
            const scale = 1 + lungeProgress * 0.35;
            creature.mesh.scale.set(scale, scale, 1);
          } else if (!prefersReducedMotion) {
            creature.mesh.scale.set(1.35, 1.35, 1);
          }
        }
        
      } else if (event.type === 'PEEK') {
        // Lean in from side
        const z = -2.2;
        const totalDuration = event.duration;
        const slideInDuration = totalDuration * 0.4;
        const holdDuration = totalDuration * 0.3;
        const slideOutDuration = totalDuration * 0.3;
        
        let x: number;
        if (elapsed < slideInDuration) {
          // Slide in from side
          const slideInProgress = elapsed / slideInDuration;
          const startX = event.x > 0 ? 2.6 : -2.6;
          const endX = event.x > 0 ? 1.6 : -1.6;
          x = startX + (endX - startX) * slideInProgress;
        } else if (elapsed < slideInDuration + holdDuration) {
          // Hold
          x = event.x > 0 ? 1.6 : -1.6;
        } else {
          // Slide out
          const slideOutProgress = (elapsed - slideInDuration - holdDuration) / slideOutDuration;
          const startX = event.x > 0 ? 1.6 : -1.6;
          const endX = event.x > 0 ? 2.6 : -2.6;
          x = startX + (endX - startX) * slideOutProgress;
        }
        
        creature.mesh.position.set(x, meshY, z);
        creature.shadow.position.set(x, shadowY, z);
        
        creature.baseScale = 1;
        creature.mesh.scale.set(1, 1, 1);
        
        // Play whisper at start (once)
        const whisperCue = `${event.startTime}:whisper`;
        if (!playedSounds.has(whisperCue)) {
          audio.playWhisper(x);
          playedSounds.add(whisperCue);
        }
      }
      
      // Always face camera
      creature.mesh.lookAt(camera.position);
      
      // Handle special crawler sound (once per event)
      if (event.creature === 'crawler') {
        const crawlCue = `${event.startTime}:crawl`;
        if (!playedSounds.has(crawlCue)) {
          const distance = event.type === 'STALK' ? 6 : event.type === 'PEEK' ? 2.2 : 10;
          audio.playCrawl(event.x, distance);
          playedSounds.add(crawlCue);
        }
      }
    }
    
    // Clean up old played sounds
    const activeEventTimes = new Set(directorState.events.map(e => e.startTime));
    for (const key of playedSounds) {
      const eventTime = parseInt(key.split(':')[0]);
      if (!activeEventTimes.has(eventTime)) {
        playedSounds.delete(key);
      }
    }
  }
  
  // Handle tap to banish
  function handleTap(x: number, y: number, tapCamera: THREE.Camera, audio: AudioEngine) {
    // Convert screen coords to normalized device coords
    const rect = document.querySelector('canvas')?.getBoundingClientRect();
    if (!rect) return;
    
    tapPoint.x = ((x - rect.left) / rect.width) * 2 - 1;
    tapPoint.y = -((y - rect.top) / rect.height) * 2 + 1;
    
    // Raycast against visible creatures
    raycaster.setFromCamera(tapPoint, tapCamera);
    
    const visibleMeshes = Object.values(creatures)
      .filter(c => c.mesh.visible)
      .map(c => c.mesh);
    
    const intersects = raycaster.intersectObjects(visibleMeshes);
    
    if (intersects.length > 0) {
      const hitMesh = intersects[0].object as THREE.Mesh;
      
      // Find the creature
      for (const [id, creature] of Object.entries(creatures)) {
        if (creature.mesh === hitMesh) {
          // Find the active event for this creature
          for (const [startTime, animState] of activeAnimations.entries()) {
            if (animState.event.creature === id && !animState.banishStartTime) {
              // For RUSH, only banish if distance is > 2m
              if (animState.event.type === 'RUSH') {
                const elapsed = performance.now() - animState.event.startTime;
                const rushDuration = animState.event.rushDuration || 1800;
                const t = elapsed / rushDuration;
                const z = rushDistance(Math.min(t, 1) * rushDuration / 1000, rushDuration / 1000);
                
                if (z < 2) {
                  // Too close, cannot banish
                  continue;
                }
              }
              
              // Banish!
              animState.banishStartTime = performance.now();
              audio.playBanish();
              
              // Reset heartbeat
              audio.setHeartbeatGain(0);
              
              // Remove event from director (force a new gap)
              directorState = {
                ...directorState,
                events: directorState.events.filter(e => e.startTime !== animState.event.startTime),
                nextEventTime: performance.now() + 7000 + Math.random() * 9000,
              };
              
              break;
            }
          }
          break;
        }
      }
    }
  }
  
  // Cleanup
  function cleanup() {
    for (const creature of Object.values(creatures)) {
      gradeScene.remove(creature.mesh);
      gradeScene.remove(creature.shadow);
      creature.mesh.geometry.dispose();
      (creature.mesh.material as THREE.Material).dispose();
      creature.texture.dispose();
      const shadowMat = creature.shadow.material as THREE.MeshBasicMaterial;
      shadowMat.map?.dispose();
      shadowMat.dispose();
    }
  }
  
  return {
    update: updateCreatures,
    handleTap,
    cleanup,
  };
}
