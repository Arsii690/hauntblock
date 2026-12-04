// Audio engine for Hauntblock
// Web Audio API with positional sound and mute toggle

export interface AudioEngine {
  playFootstepsWalk: (x: number, distance: number) => void;
  playFootstepsRun: (x: number, distance: number, speed: number) => AudioBufferSourceNode | null;
  playScream: (x: number) => void;
  playStinger: () => void;
  playWhisper: (x: number) => void;
  playCrawl: (x: number, distance: number) => void;
  playBanish: () => void;
  playShutter: () => void;
  setHeartbeatGain: (value: number) => void;
  toggleMute: () => void;
  cleanup: () => void;
}

const AUDIO_FILES = {
  ambience: `${import.meta.env.BASE_URL}haunt/sfx/ambience.mp3`,
  heartbeat: `${import.meta.env.BASE_URL}haunt/sfx/heartbeat.mp3`,
  footstepsWalk: `${import.meta.env.BASE_URL}haunt/sfx/footsteps-walk.mp3`,
  footstepsRun: `${import.meta.env.BASE_URL}haunt/sfx/footsteps-run.mp3`,
  scream1: `${import.meta.env.BASE_URL}haunt/sfx/scream-1.mp3`,
  scream2: `${import.meta.env.BASE_URL}haunt/sfx/scream-2.mp3`,
  stinger: `${import.meta.env.BASE_URL}haunt/sfx/stinger.mp3`,
  whisper: `${import.meta.env.BASE_URL}haunt/sfx/whisper.mp3`,
  crawl: `${import.meta.env.BASE_URL}haunt/sfx/crawl.mp3`,
  banish: `${import.meta.env.BASE_URL}haunt/sfx/banish.mp3`,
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
  
  const heartbeatGain = ctx.createGain();
  heartbeatGain.gain.value = 0;
  heartbeatGain.connect(masterGain);
  
  // Audio buffers
  const buffers: { [key: string]: AudioBuffer | null } = {};
  
  // Active sources for cleanup
  const activeSources: AudioBufferSourceNode[] = [];
  
  let ambienceSource: AudioBufferSourceNode | null = null;
  let heartbeatSource: AudioBufferSourceNode | null = null;
  
  let isMuted = savedMuted;
  
  // Load priority sounds first (ambience and heartbeat)
  Promise.all([
    loadAudioBuffer(ctx, AUDIO_FILES.ambience),
    loadAudioBuffer(ctx, AUDIO_FILES.heartbeat),
  ]).then(([ambienceBuf, heartbeatBuf]) => {
    buffers.ambience = ambienceBuf;
    buffers.heartbeat = heartbeatBuf;
    
    // Start ambience loop
    if (ambienceBuf) {
      ambienceSource = ctx.createBufferSource();
      ambienceSource.buffer = ambienceBuf;
      ambienceSource.loop = true;
      ambienceSource.connect(masterGain);
      ambienceSource.start();
      activeSources.push(ambienceSource);
    }
    
    // Start heartbeat loop
    if (heartbeatBuf) {
      heartbeatSource = ctx.createBufferSource();
      heartbeatSource.buffer = heartbeatBuf;
      heartbeatSource.loop = true;
      heartbeatSource.connect(heartbeatGain);
      heartbeatSource.start();
      activeSources.push(heartbeatSource);
    }
  });
  
  // Load remaining sounds
  Promise.all([
    loadAudioBuffer(ctx, AUDIO_FILES.footstepsWalk),
    loadAudioBuffer(ctx, AUDIO_FILES.footstepsRun),
    loadAudioBuffer(ctx, AUDIO_FILES.scream1),
    loadAudioBuffer(ctx, AUDIO_FILES.scream2),
    loadAudioBuffer(ctx, AUDIO_FILES.stinger),
    loadAudioBuffer(ctx, AUDIO_FILES.whisper),
    loadAudioBuffer(ctx, AUDIO_FILES.crawl),
    loadAudioBuffer(ctx, AUDIO_FILES.banish),
    loadAudioBuffer(ctx, AUDIO_FILES.shutter),
  ]).then(([walkBuf, runBuf, scream1Buf, scream2Buf, stingerBuf, whisperBuf, crawlBuf, banishBuf, shutterBuf]) => {
    buffers.footstepsWalk = walkBuf;
    buffers.footstepsRun = runBuf;
    buffers.scream1 = scream1Buf;
    buffers.scream2 = scream2Buf;
    buffers.stinger = stingerBuf;
    buffers.whisper = whisperBuf;
    buffers.crawl = crawlBuf;
    buffers.banish = banishBuf;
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
  function playDirect(buffer: AudioBuffer | null) {
    if (!buffer) return;
    
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(masterGain);
    source.start();
    activeSources.push(source);
    
    source.onended = () => {
      const idx = activeSources.indexOf(source);
      if (idx !== -1) activeSources.splice(idx, 1);
    };
  }
  
  return {
    playFootstepsWalk(x: number, distance: number) {
      playPositional(buffers.footstepsWalk, x, distance);
    },
    
    playFootstepsRun(x: number, distance: number, speed: number) {
      const source = playPositional(buffers.footstepsRun, x, distance, 1.0);
      if (source) {
        // Ramp playbackRate over rush duration (assume 2s)
        const rushDuration = 2;
        const targetRate = 1.6;
        source.playbackRate.linearRampToValueAtTime(targetRate, ctx.currentTime + rushDuration);
      }
      return source;
    },
    
    playScream(x: number) {
      // Alternate between scream-1 and scream-2
      const buffer = Math.random() < 0.5 ? buffers.scream1 : buffers.scream2;
      playPositional(buffer, x, 1);
    },
    
    playStinger() {
      playDirect(buffers.stinger);
    },
    
    playWhisper(x: number) {
      playPositional(buffers.whisper, x, 2);
    },
    
    playCrawl(x: number, distance: number) {
      playPositional(buffers.crawl, x, distance);
    },
    
    playBanish() {
      playDirect(buffers.banish);
    },
    
    playShutter() {
      playDirect(buffers.shutter);
    },
    
    setHeartbeatGain(value: number) {
      const targetGain = clamp(value, 0, 0.8);
      // Ramp back to 0 over 1s when value is 0
      if (value === 0) {
        heartbeatGain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
      } else {
        heartbeatGain.gain.value = targetGain;
      }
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
