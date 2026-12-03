/**
 * Depth estimation Web Worker.
 * 
 * Uses Depth Anything V2 Small model from Hugging Face to estimate depth
 * from camera frames. Runs in a WebGPU-enabled browser.
 * 
 * Model: https://huggingface.co/onnx-community/depth-anything-v2-small
 * License: Apache-2.0
 */

import { pipeline, RawImage } from '@huggingface/transformers';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DepthPipeline = any;

let depthPipeline: DepthPipeline | null = null;

/**
 * Initialize the depth estimation pipeline.
 * Called on first message to load the model.
 */
async function initPipeline(): Promise<void> {
  // Notify that model is loading
  self.postMessage({ kind: 'loading' });

  try {
    // Load depth estimation model - uses WebGPU with fp16 for efficiency
    depthPipeline = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
      device: 'webgpu',
      dtype: 'fp16',
    });

    // Notify that model is ready
    self.postMessage({ kind: 'ready' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    self.postMessage({ kind: 'error', message });
  }
}

/**
 * Process an ImageBitmap to estimate depth.
 * @param bitmap - The image to process
 */
async function processFrame(bitmap: ImageBitmap): Promise<void> {
  if (!depthPipeline) {
    return;
  }

  try {
    // Create an OffscreenCanvas to draw the bitmap
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to get 2D context');
    }

    // Draw the bitmap onto the canvas
    ctx.drawImage(bitmap, 0, 0);

    // Convert canvas to RawImage for the pipeline
    const image = await RawImage.fromCanvas(canvas);

    // Run depth estimation
    const result = await depthPipeline(image);

    // The result has a 'depth' field which is a RawImage
    const depth = result.depth;

    // Create a Uint8Array from the depth data (0-255, 255 = nearest)
    // The depth data is already in the right format
    const data = new Uint8Array(depth.data);

    // Post the depth data back to main thread
    // Transfer the buffer for efficiency
    self.postMessage({
      kind: 'data',
      width: depth.width,
      height: depth.height,
      data: data,
    }, { transfer: [data.buffer] });

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    self.postMessage({ kind: 'error', message });
  }
}

// Handle messages from main thread
self.onmessage = async (e: MessageEvent) => {
  // First message: initialize the pipeline
  if (!depthPipeline && e.data === 'init') {
    await initPipeline();
    return;
  }

  // Subsequent messages: process ImageBitmap frames
  if (e.data instanceof ImageBitmap) {
    // Ensure pipeline is initialized
    if (!depthPipeline) {
      await initPipeline();
    }
    
    if (depthPipeline) {
      await processFrame(e.data);
    }
  }
};

// Export empty object to make this a valid ES module
export {};