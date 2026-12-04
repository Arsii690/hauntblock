export interface GridDims {
  readonly cols: number;
  readonly rows: number;
}

export function gridDims(imageW: number, imageH: number, longSide = 96): GridDims {
  if (!Number.isFinite(imageW) || imageW <= 0 || !Number.isFinite(imageH) || imageH <= 0) {
    return { cols: 96, rows: 96 };
  }
  if (imageW >= imageH) {
    const rows = Math.max(1, Math.round((longSide * imageH) / imageW));
    return { cols: longSide, rows };
  }
  const cols = Math.max(1, Math.round((longSide * imageW) / imageH));
  return { rows: longSide, cols };
}

export function cameraFovDeg(dims: GridDims, aspect: number): number {
  if (!Number.isFinite(aspect) || aspect <= 0) {
    return 60;
  }
  const tan30 = Math.tan((30 * Math.PI) / 180);
  const photoTanV = (tan30 * dims.rows) / dims.cols;
  const tanHalf = Math.max(photoTanV, tan30 / aspect);
  return (2 * Math.atan(tanHalf) * 180) / Math.PI;
}

export function depthToDistance(d: number): number {
  if (!Number.isFinite(d)) {
    return 8;
  }
  const dist = 1 / (0.12 + 0.88 * d);
  return Math.max(0.9, Math.min(8, dist));
}

export function unproject(
  col: number,
  row: number,
  dist: number,
  dims: GridDims
): { x: number; y: number; z: number } {
  if (!Number.isFinite(dist) || dist <= 0) {
    return { x: 0, y: 0, z: 0 };
  }
  const ndcX = ((col + 0.5) / dims.cols) * 2 - 1;
  const ndcY = 1 - ((row + 0.5) / dims.rows) * 2;
  const tan30 = Math.tan((30 * Math.PI) / 180);
  const aspect = dims.cols / dims.rows;
  const tanVAngle = tan30 / aspect;
  const dirX = tan30 * ndcX;
  const dirY = tanVAngle * ndcY;
  const dirZ = -1;
  const len = Math.sqrt(dirX * dirX + dirY * dirY + dirZ * dirZ);
  return {
    x: (dirX / len) * dist,
    y: (dirY / len) * dist,
    z: (dirZ / len) * dist,
  };
}

export function cellFootprint(
  col: number,
  row: number,
  dist: number,
  dims: GridDims
): { width: number; height: number } {
  if (!Number.isFinite(dist) || dist <= 0) {
    return { width: 0.1, height: 0.1 };
  }
  const tan30 = Math.tan((30 * Math.PI) / 180);
  const aspect = dims.cols / dims.rows;
  const tanVAngle = tan30 / aspect;
  const width = (dist * tan30 * 2) / dims.cols;
  const height = (dist * tanVAngle * 2) / dims.rows;
  return { width, height };
}
