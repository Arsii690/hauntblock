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

const post = (msg: unknown, transfer: Transferable[] = []): void => 
  (self as unknown as Worker).postMessage(msg, transfer);

/**
 * Initialize the depth estimation pipeline.
 * Called on first message to load the model.
 */
async function initPipeline(): Promise<void> {
  // Notify that model is loading
  post({ kind: 'loading' });

  try {
    // Load depth estimation model - uses WebGPU with fp16 for efficiency
    depthPipeline = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
      device: 'webgpu',
      dtype: 'fp16',
    });

    // Notify that model is ready
    post({ kind: 'ready' });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    post({ kind: 'error', message });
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
    post({
      kind: 'data',
      width: depth.width,
      height: depth.height,
      data: data,
    }, [data.buffer]);

  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    post({ kind: 'error', message });
  }
}

/**
 * Process a still image request.
 * @param bitmap - The image to process
 */
async function processStill(bitmap: ImageBitmap): Promise<void> {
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

  // Close the bitmap
  bitmap.close();

  // If pipeline doesn't exist yet, initialize it with device selection
  if (!depthPipeline) {
    let useGpu = false;
    let adapter: GPUAdapter | null = null;

    // Check WebGPU availability
    if (navigator.gpu) {
      try {
        adapter = await navigator.gpu.requestAdapter();
        useGpu = adapter !== null && adapter.features.has('shader-f16');
      } catch {
        // requestAdapter threw, treat as null
        adapter = null;
        useGpu = false;
      }
    }

    // Try WebGPU + fp16 first if available
    if (useGpu) {
      post({ kind: 'loading' });
      try {
        depthPipeline = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
          device: 'webgpu',
          dtype: 'fp16',
        });
        post({ kind: 'ready' });

        // Try running it once on the image
        await depthPipeline(image);
      } catch {
        // WebGPU failed, dispose and fall back to wasm
        if (depthPipeline) {
          try {
            await depthPipeline.dispose();
          } catch {
            // Ignore dispose errors
          }
          depthPipeline = null;
        }
        useGpu = false;
      }
    }

    // Fall back to wasm + q8 if WebGPU is unavailable or failed
    if (!useGpu) {
      post({ kind: 'loading' });
      try {
        depthPipeline = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-small', {
          device: 'wasm',
          dtype: 'q8',
        });
        post({ kind: 'ready' });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        post({ kind: 'error', message });
        return;
      }
    }
  }

  // Run depth estimation
  const result = await depthPipeline(image);

  // The result has a 'depth' field which is a RawImage
  const depth = result.depth;

  // Create a Uint8Array from the depth data (0-255, 255 = nearest)
  const data = new Uint8Array(depth.data);

  // Post the depth data back to main thread
  post({
    kind: 'stillDepth',
    width: depth.width,
    height: depth.height,
    data: data,
  }, [data.buffer]);
}

// Handle messages from main thread
self.onmessage = async (e: MessageEvent) => {
  // Handle still image requests
  if (e.data && typeof e.data === 'object' && e.data.kind === 'still') {
    try {
      await processStill(e.data.bitmap);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      post({ kind: 'error', message });
    }
    return;
  }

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