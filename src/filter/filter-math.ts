/**
 * Pure filter math functions.
 * These functions have no side effects and no dependencies on Three.js, DOM, or timing.
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CoverFitResult {
  readonly scale: number;
  readonly offset: { readonly x: number; readonly y: number };
}

/**
 * Calculates the cover-fit transformation: the visible part of the video fills
 * the view and is centred. Returns the scale factor and offset in video pixels.
 *
 * @param videoW - Video width in pixels
 * @param videoH - Video height in pixels
 * @param viewW - View width in pixels
 * @param viewH - View height in pixels
 * @returns Scale and offset for cover-fit
 */
export function coverFit(
  videoW: number,
  videoH: number,
  viewW: number,
  viewH: number
): CoverFitResult {
  // Validate inputs: all must be finite and positive
  if (
    !Number.isFinite(videoW) ||
    !Number.isFinite(videoH) ||
    !Number.isFinite(viewW) ||
    !Number.isFinite(viewW) ||
    videoW <= 0 ||
    videoH <= 0 ||
    viewW <= 0 ||
    viewH <= 0
  ) {
    return { scale: 1, offset: { x: 0, y: 0 } };
  }

  const viewAspect = viewW / viewH;
  const videoAspect = videoW / videoH;

  let scale: number;
  let offsetX: number;
  let offsetY: number;

  if (videoAspect > viewAspect) {
    // Video is wider than view: fit to height
    scale = viewH / videoH;
    offsetX = (videoW * scale - viewW) / 2;
    offsetY = 0;
  } else {
    // Video is taller than view: fit to width
    scale = viewW / videoW;
    offsetX = 0;
    offsetY = (videoH * scale - viewH) / 2;
  }

  return { scale, offset: { x: offsetX, y: offsetY } };
}

export interface PaletteColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

/**
 * Finds the index of the palette entry with the smallest Euclidean RGB distance.
 * @param r - Red component (0-255)
 * @param g - Green component (0-255)
 * @param b - Blue component (0-255)
 * @param palette - Array of palette colors
 * @returns Index of nearest palette color
 */
export function nearestPaletteIndex(
  r: number,
  g: number,
  b: number,
  palette: readonly PaletteColor[]
): number {
  if (palette.length === 0) {
    return 0;
  }

  let minDistance = Infinity;
  let minIndex = 0;

  for (let i = 0; i < palette.length; i++) {
    const color = palette[i];
    const dr = color.r - r;
    const dg = color.g - g;
    const db = color.b - b;
    const distance = Math.sqrt(dr * dr + dg * dg + db * db);

    // Return first index on tie
    if (distance < minDistance) {
      minDistance = distance;
      minIndex = i;
    }
  }

  return minIndex;
}

/**
 * Returns the cell index for a pixel position.
 * @param px - Pixel position
 * @param cellSize - Size of each cell in pixels
 * @returns Cell index (floor of px / cellSize)
 */
export function cellOf(px: number, cellSize: number): number {
  if (!Number.isFinite(cellSize) || cellSize <= 0) {
    return 0;
  }
  return Math.floor(px / cellSize);
}

/**
 * Clamps a value between min and max.
 * @param value - Value to clamp
 * @param min - Minimum value
 * @param max - Maximum value
 * @returns Clamped value
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}