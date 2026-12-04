// Audio engine for Hauntblock
// Web Audio API with positional sound and mute toggle

export interface AudioEngine {
  playFootstepsBlocks: (x: number, distance: number) => void;
  playRunBlocks: (x: number, distance: number) => AudioBufferSourceNode | null;
  playGhostMoan: (x: number) => void;
  playGloomlingGiggle: (x: number) => void;
  playMothFlutter: (x: number) => void;
  playGuardianGrind: (x: number) => void;
  playJumpscare: () => void;
  playCubeBurst: () => void;
  playBlockBreakWood: () => void;
  playBlockBreakStone: () => void;
  playLanternIgnite: () => void;
  playPortalHum: () => AudioBufferSourceNode | null;
  stopPortalHum: (source: AudioBufferSourceNode | null) => void;
  playShutter: () => void;
  toggleMute: () => void;
  cleanup: () => void;
}

const AUDIO_FILES = {
  ambience: `${import.meta.env.BASE_URL}haunt/sfx/ambience.mp3`,
  portalHum: `${import.meta.env.BASE_URL}haunt/sfx/portal_hum.mp3`,
  blockBreakStone: `${import.meta.env.BASE_URL}haunt/sfx/block_break_stone.mp3`,
  blockBreakWood: `${import.meta.env.BASE_URL}haunt/sfx/block_break_wood.mp3`,
  cubeBurst: `${import.meta.env.BASE_URL}haunt/sfx/cube_burst.mp3`,
  footstepsBlocks: `${import.meta.env.BASE_URL}haunt/sfx/footsteps_blocks.mp3`,
  runBlocks: `${import.meta.env.BASE_URL}haunt/sfx/run_blocks.mp3`,
  ghostMoan: `${import.meta.env.BASE_URL}haunt/sfx/ghost_moan.mp3`,
  gloomlingGiggle: `${import.meta.env.BASE_URL}haunt/sfx/gloomling_giggle.mp3`,
  mothFlutter: `${import.meta.env.BASE_URL}haunt/sfx/moth_flutter.mp3`,
  guardianGrind: `${import.meta.env.BASE_URL}haunt/sfx/guardian_grind.mp3`,
  jumpscare: `${import.meta.env.BASE_URL}haunt/sfx/jumpscare.mp3`,
  lanternIgnite: `${import.meta.env.BASE_URL}haunt/sfx/lantern_ignite.mp3`,
  shutter: `${import.meta.env.BASE_URL}haunt/sfx/shutter.mp3`,
};

const MUTE_KEY = 'hauntblock.muted';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

async function loadAudioBuffer(
  ctx: AudioContext,
  url: string
): Promise<AudioBuffer | null> {
  try {
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  } catch (error) {
    // Skip missing files silently
    return null;
  }
}

export function initAudio(): AudioEngine {
  const ctx = new AudioContext();
  
  // Resume on iOS (may be suspended until user interaction)
  if (ctx.state === 'suspended') {
    ctx.resume();
  }
  
  // Load mute state from localStorage
  const savedMuted = localStorage.getItem(MUTE_KEY) === 'true';
  
  // Create audio graph
  const compressor = ctx.createDynamicsCompressor();
  compressor.connect(ctx.destination);
  
  const masterGain = ctx.createGain();
  masterGain.gain.value = savedMuted ? 0 : 0.9;
  masterGain.connect(compressor);
  
  // Audio buffers
  const buffers: { [key: string]: AudioBuffer | null } = {};
  
  // Active sources for cleanup
  const activeSources: AudioBufferSourceNode[] = [];
  
  let ambienceSource: AudioBufferSourceNode | null = null;
  
  let isMuted = savedMuted;
  
  // Load priority sounds first (ambience)
  Promise.all([
    loadAudioBuffer(ctx, AUDIO_FILES.ambience),
  ]).then(([ambienceBuf]) => {
    buffers.ambience = ambienceBuf;
    
    // Start ambience loop
    if (ambienceBuf) {
      ambienceSource = ctx.createBufferSource();
      ambienceSource.buffer = ambienceBuf;
      ambienceSource.loop = true;
      const ambienceGain = ctx.createGain();
      ambienceGain.gain.value = 0.5;
      ambienceSource.connect(ambienceGain);
      ambienceGain.connect(masterGain);
      ambienceSource.start();
      activeSources.push(ambienceSource);
    }
  });
  
  // Load remaining sounds
  Promise.all([
    loadAudioBuffer(ctx, AUDIO_FILES.portalHum),
    loadAudioBuffer(ctx, AUDIO_FILES.blockBreakStone),
    loadAudioBuffer(ctx, AUDIO_FILES.blockBreakWood),
    loadAudioBuffer(ctx, AUDIO_FILES.cubeBurst),
    loadAudioBuffer(ctx, AUDIO_FILES.footstepsBlocks),
    loadAudioBuffer(ctx, AUDIO_FILES.runBlocks),
    loadAudioBuffer(ctx, AUDIO_FILES.ghostMoan),
    loadAudioBuffer(ctx, AUDIO_FILES.gloomlingGiggle),
    loadAudioBuffer(ctx, AUDIO_FILES.mothFlutter),
    loadAudioBuffer(ctx, AUDIO_FILES.guardianGrind),
    loadAudioBuffer(ctx, AUDIO_FILES.jumpscare),
    loadAudioBuffer(ctx, AUDIO_FILES.lanternIgnite),
    loadAudioBuffer(ctx, AUDIO_FILES.shutter),
  ]).then(([portalHumBuf, blockBreakStoneBuf, blockBreakWoodBuf, cubeBurstBuf, footstepsBlocksBuf, runBlocksBuf, ghostMoanBuf, gloomlingGiggleBuf, mothFlutterBuf, guardianGrindBuf, jumpscareBuf, lanternIgniteBuf, shutterBuf]) => {
    buffers.portalHum = portalHumBuf;
    buffers.blockBreakStone = blockBreakStoneBuf;
    buffers.blockBreakWood = blockBreakWoodBuf;
    buffers.cubeBurst = cubeBurstBuf;
    buffers.footstepsBlocks = footstepsBlocksBuf;
    buffers.runBlocks = runBlocksBuf;
    buffers.ghostMoan = ghostMoanBuf;
    buffers.gloomlingGiggle = gloomlingGiggleBuf;
    buffers.mothFlutter = mothFlutterBuf;
    buffers.guardianGrind = guardianGrindBuf;
    buffers.jumpscare = jumpscareBuf;
    buffers.lanternIgnite = lanternIgniteBuf;
    buffers.shutter = shutterBuf;
  });
  
  // Play a positional sound
  function playPositional(
    buffer: AudioBuffer | null,
    x: number,
    distance: number,
    playbackRate = 1
  ): AudioBufferSourceNode | null {
    if (!buffer) return null;
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackRate;
    
    // Stereo panning based on x position
    const panner = ctx.createStereoPanner();
    panner.pan.value = clamp(x / 3, -1, 1);
    
    // Distance-based gain
    const gain = ctx.createGain();
    gain.gain.value = clamp(1.6 / Math.max(distance, 0.6), 0, 1);
    
    source.connect(panner);
    panner.connect(gain);
    gain.connect(masterGain);
    
    source.start();
    activeSources.push(source);
    
    // Clean up after playback
    source.onended = () => {
      const idx = activeSources.indexOf(source);
      if (idx !== -1) activeSources.splice(idx, 1);
    };
    
    return source;
  }
  
  // Play a non-positional sound
  function playDirect(buffer: AudioBuffer | null, gainValue = 1) {
    if (!buffer) return;
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    
    if (gainValue !== 1) {
      const gain = ctx.createGain();
      gain.gain.value = gainValue;
      source.connect(gain);
      gain.connect(masterGain);
    } else {
      source.connect(masterGain);
    }
    
    source.start();
    activeSources.push(source);
    
    source.onended = () => {
      const idx = activeSources.indexOf(source);
      if (idx !== -1) activeSources.splice(idx, 1);
    };
  }
  
  // Play a looping sound
  function playLoop(buffer: AudioBuffer | null, gainValue = 1): AudioBufferSourceNode | null {
    if (!buffer) return null;
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    source.connect(gain);
    gain.connect(masterGain);
    
    source.start();
    activeSources.push(source);
    
    return source;
  }
  
  return {
    playFootstepsBlocks(x: number, distance: number) {
      playPositional(buffers.footstepsBlocks, x, distance);
    },
    
    playRunBlocks(x: number, distance: number) {
      const source = playPositional(buffers.runBlocks, x, distance, 1.0);
      if (source) {
        // Ramp playbackRate over rush duration (assume 2s)
        const rushDuration = 2;
        const targetRate = 1.5;
        source.playbackRate.linearRampToValueAtTime(targetRate, ctx.currentTime + rushDuration);
      }
      return source;
    },
    
    playGhostMoan(x: number) {
      playPositional(buffers.ghostMoan, x, 2);
    },
    
    playGloomlingGiggle(x: number) {
      playPositional(buffers.gloomlingGiggle, x, 2);
    },
    
    playMothFlutter(x: number) {
      playPositional(buffers.mothFlutter, x, 2);
    },
    
    playGuardianGrind(x: number) {
      playPositional(buffers.guardianGrind, x, 2);
    },
    
    playJumpscare() {
      playDirect(buffers.jumpscare);
    },
    
    playCubeBurst() {
      playDirect(buffers.cubeBurst);
    },
    
    playBlockBreakWood() {
      playDirect(buffers.blockBreakWood);
    },
    
    playBlockBreakStone() {
      playDirect(buffers.blockBreakStone);
    },
    
    playLanternIgnite() {
      playDirect(buffers.lanternIgnite);
    },
    
    playPortalHum() {
      return playLoop(buffers.portalHum, 0.25);
    },
    
    stopPortalHum(source: AudioBufferSourceNode | null) {
      if (source) {
        try {
          source.stop();
          const idx = activeSources.indexOf(source);
          if (idx !== -1) activeSources.splice(idx, 1);
        } catch (e) {
          // May already be stopped
        }
      }
    },
    
    playShutter() {
      playDirect(buffers.shutter);
    },
    
    toggleMute() {
      isMuted = !isMuted;
      localStorage.setItem(MUTE_KEY, String(isMuted));
      
      // Ramp gain over 150 ms
      const targetGain = isMuted ? 0 : 0.9;
      masterGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.05);
    },
    
    cleanup() {
      // Stop all active sources
      for (const source of activeSources) {
        try {
          source.stop();
        } catch (e) {
          // May already be stopped
        }
      }
      activeSources.length = 0;
      
      // Close the audio context
      ctx.close();
    },
  };
}
