import { GridDims, depthToDistance, unproject, cellFootprint } from './grid-math';
import { RGB, gradeColor } from './palette-grade';

export interface TerrainBlock {
  readonly position: { x: number; y: number; z: number };
  readonly size: { x: number; y: number; z: number };
  readonly color: RGB;
  readonly cellIndex: number;
  readonly frontFace: { x: number; y: number; z: number };
  readonly backFace: { x: number; y: number; z: number };
}

export function buildTerrain(
  imageData: ImageData,
  depthData: Uint8Array,
  depthWidth: number,
  depthHeight: number,
  dims: GridDims
): TerrainBlock[] {
  const blocks: TerrainBlock[] = [];
  const imageW = imageData.width;
  const imageH = imageData.height;

  for (let row = 0; row < dims.rows; row++) {
    for (let col = 0; col < dims.cols; col++) {
      const imgX0 = Math.floor((col / dims.cols) * imageW);
      const imgX1 = Math.ceil(((col + 1) / dims.cols) * imageW);
      const imgY0 = Math.floor((row / dims.rows) * imageH);
      const imgY1 = Math.ceil(((row + 1) / dims.rows) * imageH);

      let rSum = 0,
        gSum = 0,
        bSum = 0,
        count = 0;
      for (let y = imgY0; y < imgY1 && y < imageH; y++) {
        for (let x = imgX0; x < imgX1 && x < imageW; x++) {
          const idx = (y * imageW + x) * 4;
          rSum += imageData.data[idx];
          gSum += imageData.data[idx + 1];
          bSum += imageData.data[idx + 2];
          count++;
        }
      }
      const r = count > 0 ? rSum / count / 255 : 0;
      const g = count > 0 ? gSum / count / 255 : 0;
      const b = count > 0 ? bSum / count / 255 : 0;

      const depthX0 = Math.floor((col / dims.cols) * depthWidth);
      const depthX1 = Math.ceil(((col + 1) / dims.cols) * depthWidth);
      const depthY0 = Math.floor((row / dims.rows) * depthHeight);
      const depthY1 = Math.ceil(((row + 1) / dims.rows) * depthHeight);

      let depthSum = 0,
        depthCount = 0;
      for (let y = depthY0; y < depthY1 && y < depthHeight; y++) {
        for (let x = depthX0; x < depthX1 && x < depthWidth; x++) {
          depthSum += depthData[y * depthWidth + x];
          depthCount++;
        }
      }
      const d = depthCount > 0 ? depthSum / depthCount / 255 : 0;

      const dist = depthToDistance(d);
      const frontFaceCenter = unproject(col, row, dist, dims);
      const { width, height } = cellFootprint(col, row, dist, dims);
      const color = gradeColor(r, g, b, 0.35);
      const cellIndex = col + row * dims.cols;

      blocks.push({
        position: frontFaceCenter,
        size: { x: width, y: height, z: width },
        color,
        cellIndex,
        frontFace: frontFaceCenter,
        backFace: frontFaceCenter,
      });
    }
  }

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const col = i % dims.cols;
    const row = Math.floor(i / dims.cols);
    let maxGap = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nCol = col + dx;
        const nRow = row + dy;
        if (nCol >= 0 && nCol < dims.cols && nRow >= 0 && nRow < dims.rows) {
          const nIdx = nCol + nRow * dims.cols;
          const gap = Math.abs(blocks[nIdx].frontFace.z - block.frontFace.z);
          maxGap = Math.max(maxGap, gap);
        }
      }
    }
    const thickness = maxGap > 0 ? Math.max(block.size.x, maxGap) : block.size.x;
    
    // Compute ray direction: r = p / dist (so r.z = -1)
    const dist = Math.sqrt(
      block.frontFace.x * block.frontFace.x +
      block.frontFace.y * block.frontFace.y +
      block.frontFace.z * block.frontFace.z
    );
    const rx = block.frontFace.x / dist;
    const ry = block.frontFace.y / dist;
    const rz = block.frontFace.z / dist;
    
    // Back face center = front face + r * thickness
    const backFaceX = block.frontFace.x + rx * thickness;
    const backFaceY = block.frontFace.y + ry * thickness;
    const backFaceZ = block.frontFace.z + rz * thickness;
    
    // Position (box center) = midpoint between front and back faces
    const posX = (block.frontFace.x + backFaceX) / 2;
    const posY = (block.frontFace.y + backFaceY) / 2;
    const posZ = (block.frontFace.z + backFaceZ) / 2;
    
    blocks[i] = {
      ...block,
      position: { x: posX, y: posY, z: posZ },
      size: { x: block.size.x, y: block.size.y, z: thickness },
      frontFace: block.frontFace,
      backFace: { x: backFaceX, y: backFaceY, z: backFaceZ },
    };
  }

  return blocks;
}

export function revealOrder(blocks: readonly TerrainBlock[]): number[] {
  const indices = blocks.map((_, i) => i);
  indices.sort((a, b) => {
    const distA = Math.sqrt(
      blocks[a].position.x ** 2 + blocks[a].position.y ** 2 + blocks[a].position.z ** 2
    );
    const distB = Math.sqrt(
      blocks[b].position.x ** 2 + blocks[b].position.y ** 2 + blocks[b].position.z ** 2
    );
    return distA - distB;
  });
  return indices;
}
