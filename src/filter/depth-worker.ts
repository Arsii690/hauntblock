/**
 * Depth estimation Web Worker.
 * 
 * This is a placeholder for task 6. The full implementation will load
 * the Depth Anything V2 Small model from Hugging Face.
 * 
 * For now, this stub responds with a simple depth map.
 * Task 6 will implement the full depth estimation.
 */

// Placeholder: respond with loading state
// The full implementation will be added in task 6

let depthData: Uint8Array | null = null;

self.onmessage = async (e: MessageEvent) => {
  // For task 4, just acknowledge but don't do real depth estimation
  // Full implementation comes in task 6
  
  // Send ready message to indicate depth is available (stub)
  self.postMessage({ kind: 'ready' });
  
  // If we receive an ImageBitmap, just respond with empty depth
  if (e.data instanceof ImageBitmap) {
    // Create a simple depth map (all mid-range for now)
    const width = 256;
    const height = 192;
    const data = new Uint8Array(width * height).fill(128);
    
    const dataCopy = new Uint8Array(data);
    self.postMessage({ 
      kind: 'data', 
      width, 
      height, 
      data: dataCopy 
    });
  }
};

export {};