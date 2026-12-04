// Hauntblock: Decart realtime AI transform integration

import { PROMPTS } from './prompts';
import { decodeSigil } from './sigil';

const AI_SESSION_SECONDS = 120;

type ConnectionStatus = 'connecting' | 'connected' | 'generating' | 'reconnecting' | 'disconnected';

export function startDecart(
  cameraStream: MediaStream,
  onRemoteStream: (stream: MediaStream) => void,
  onStatusChange: (status: ConnectionStatus) => void,
  onError: (message: string) => void
): {
  setPrompt: (text: string) => void;
  flipCamera: (facingMode: 'environment' | 'user') => Promise<void>;
  disconnect: () => void;
} {
  // Decode the key from the sigil
  const sigil = typeof __HAUNT_SIGIL__ === 'undefined' ? [] : __HAUNT_SIGIL__;
  const key = decodeSigil(sigil);
  
  // If no key, return a no-op object
  if (!key) {
    return {
      setPrompt: () => {},
      flipCamera: async () => {},
      disconnect: () => {},
    };
  }

  let client: any = null;
  let rt: any = null;
  let sessionTimer: number | null = null;
  let currentFacingMode: 'environment' | 'user' = 'environment';
  let currentVideoTrack: MediaStreamTrack | null = null;

  async function connect(stream: MediaStream, promptText: string) {
    try {
      // Dynamic import of Decart SDK
      const { createDecartClient, models } = await import('@decartai/sdk');
      
      if (!client) {
        client = createDecartClient({ apiKey: key });
      }

      const model = models.realtime('lucy-latest');
      
      // Get the video track from the stream
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) {
        onError('No video track found');
        return;
      }
      
      currentVideoTrack = videoTrack;
      
      // Try to apply model constraints to the existing track (ignore failures per owner's correction)
      try {
        const constraints: MediaTrackConstraints = {
          width: { ideal: model.width as number },
          height: { ideal: model.height as number },
        };
        
        // Add frameRate if model.fps is a number
        if (typeof model.fps === 'number') {
          constraints.frameRate = { ideal: model.fps };
        }
        
        await videoTrack.applyConstraints(constraints);
      } catch (err) {
        // Silently ignore constraint failures
      }

      onStatusChange('connecting');

      // Connect to Decart with the SAME stream
      rt = await client.realtime.connect(stream, {
        model,
        onRemoteStream,
        initialState: {
          prompt: {
            text: promptText,
            enhance: true,
          },
        },
        mirror: false,
      });

      // Listen to connection state changes
      rt.on('connectionChange', (state: ConnectionStatus) => {
        onStatusChange(state);
      });

      // Listen to errors
      rt.on('error', (err: any) => {
        onError('Connection lost');
        onStatusChange('disconnected');
      });

      // Start session timer (disconnect after AI_SESSION_SECONDS)
      if (sessionTimer) {
        clearTimeout(sessionTimer);
      }
      sessionTimer = window.setTimeout(() => {
        disconnect();
        onStatusChange('disconnected');
      }, AI_SESSION_SECONDS * 1000);

      // Listen to visibility changes
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'hidden') {
          disconnect();
        } else if (document.visibilityState === 'visible' && !rt) {
          // Reconnect when visible
          connect(stream, PROMPTS[0].text);
        }
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);

    } catch (err) {
      onError('Connection failed');
      onStatusChange('disconnected');
    }
  }

  function disconnect() {
    if (rt) {
      rt.disconnect();
      rt = null;
    }
    if (sessionTimer) {
      clearTimeout(sessionTimer);
      sessionTimer = null;
    }
  }

  function setPrompt(text: string) {
    if (rt) {
      rt.setPrompt(text, { enhance: true });
    }
  }

  async function flipCamera(facingMode: 'environment' | 'user') {
    currentFacingMode = facingMode;
    
    // Disconnect current session
    disconnect();
    
    // The main.ts will handle getting the new stream and calling startDecart again
    // This function is called from main.ts after the new stream is obtained
    // So we don't need to do anything else here
  }

  // Start the initial connection
  connect(cameraStream, PROMPTS[0].text);

  return {
    setPrompt,
    flipCamera,
    disconnect,
  };
}
