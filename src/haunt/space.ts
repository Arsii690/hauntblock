export function videoToScreen(
  nx: number,
  ny: number,
  videoW: number,
  videoH: number,
  screenW: number,
  screenH: number,
  mirror: boolean
): { x: number; y: number } {
  const videoAspect = videoW / videoH;
  const screenAspect = screenW / screenH;

  if (videoAspect > screenAspect) {
    const s = screenH / videoH;
    const offX = (screenW - videoW * s) / 2;
    const x = (mirror ? 1 - nx : nx) * videoW * s + offX;
    const y = ny * screenH;
    return { x, y };
  } else {
    const s = screenW / videoW;
    const offY = (screenH - videoH * s) / 2;
    const x = (mirror ? 1 - nx : nx) * screenW;
    const y = ny * videoH * s + offY;
    return { x, y };
  }
}

export function screenToWorld(
  px: number,
  py: number,
  depth: number,
  screenW: number,
  screenH: number,
  fovDeg: number
): { x: number; y: number; z: number } {
  const fovRad = (fovDeg * Math.PI) / 180;
  const halfHeight = depth * Math.tan(fovRad / 2);
  const halfWidth = halfHeight * (screenW / screenH);

  const nx = px / screenW;
  const ny = py / screenH;

  const x = (nx - 0.5) * 2 * halfWidth;
  const y = (0.5 - ny) * 2 * halfHeight;
  const z = -depth;

  return { x, y, z };
}

export function worldHeightForPixels(
  pixels: number,
  depth: number,
  screenH: number,
  fovDeg: number
): number {
  const fovRad = (fovDeg * Math.PI) / 180;
  return (pixels / screenH) * 2 * depth * Math.tan(fovRad / 2);
}

export function findBrightBlob(
  gray: Uint8Array,
  w: number,
  h: number,
  threshold = 235,
  minArea = 3,
  maxAreaFrac = 0.15
): { cx: number; cy: number; w: number; h: number } | null {
  const visited = new Uint8Array(w * h);
  const maxArea = Math.floor(w * h * maxAreaFrac);
  let largestBlob: { cx: number; cy: number; w: number; h: number } | null = null;
  let largestArea = 0;

  for (let startY = 0; startY < h; startY++) {
    for (let startX = 0; startX < w; startX++) {
      const startIdx = startY * w + startX;
      if (visited[startIdx] || gray[startIdx] < threshold) continue;

      const queue: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
      visited[startIdx] = 1;
      let area = 0;
      let minX = startX;
      let maxX = startX;
      let minY = startY;
      let maxY = startY;
      let sumX = 0;
      let sumY = 0;

      let queueIdx = 0;
      while (queueIdx < queue.length) {
        const { x, y } = queue[queueIdx++];
        area++;
        sumX += x;
        sumY += y;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);

        const neighbors = [
          { x: x - 1, y },
          { x: x + 1, y },
          { x, y: y - 1 },
          { x, y: y + 1 },
        ];

        for (const n of neighbors) {
          if (n.x < 0 || n.x >= w || n.y < 0 || n.y >= h) continue;
          const idx = n.y * w + n.x;
          if (visited[idx] || gray[idx] < threshold) continue;
          visited[idx] = 1;
          queue.push(n);
        }
      }

      if (area >= minArea && area <= maxArea) {
        if (area > largestArea) {
          largestArea = area;
          const blobW = maxX - minX + 1;
          const blobH = maxY - minY + 1;
          largestBlob = {
            cx: sumX / area / w,
            cy: sumY / area / h,
            w: blobW / w,
            h: blobH / h,
          };
        }
      }
    }
  }

  return largestBlob;
}

export function materialForColor(r: number, g: number, b: number): 'wood' | 'stone' {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  if (max === 0) return 'stone';

  const saturation = delta / max;
  const value = max;

  let hue = 0;
  if (delta !== 0) {
    if (max === r) {
      hue = ((g - b) / delta + (g < b ? 6 : 0)) / 6;
    } else if (max === g) {
      hue = ((b - r) / delta + 2) / 6;
    } else {
      hue = ((r - g) / delta + 4) / 6;
    }
  }

  const hueDeg = hue * 360;
  const isBrownish =
    hueDeg >= 15 && hueDeg <= 50 && saturation > 0.25 && value >= 0.15 && value <= 0.8;

  return isBrownish ? 'wood' : 'stone';
}
