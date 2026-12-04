import { CanvasTexture, SRGBColorSpace } from 'three';

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) throw new Error(`Invalid hex: ${hex}`);
  return {
    r: parseInt(result[1], 16) / 255,
    g: parseInt(result[2], 16) / 255,
    b: parseInt(result[3], 16) / 255,
  };
}

export function createNeutralTexture(random: () => number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get canvas context');

  const base = '#A69FB8';
  const thread = '#4DFFC3';

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);

  const baseRgb = hexToRgb(base);
  for (let i = 0; i < 400; i++) {
    const x = Math.floor(random() * 256);
    const y = Math.floor(random() * 256);
    const variation = (random() - 0.5) * 0.1;
    const r = Math.min(1, Math.max(0, baseRgb.r + variation));
    const g = Math.min(1, Math.max(0, baseRgb.g + variation));
    const b = Math.min(1, Math.max(0, baseRgb.b + variation));
    ctx.fillStyle = `rgb(${Math.floor(r * 255)}, ${Math.floor(g * 255)}, ${Math.floor(b * 255)})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const gradient = ctx.createRadialGradient(128, 128, 80, 128, 128, 144);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);

  const threadRgb = hexToRgb(thread);
  ctx.strokeStyle = `rgb(${Math.floor(threadRgb.r * 255)}, ${Math.floor(threadRgb.g * 255)}, ${Math.floor(threadRgb.b * 255)})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);

  ctx.beginPath();
  ctx.moveTo(18, 18);
  ctx.lineTo(238, 18);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(18, 238);
  ctx.lineTo(238, 238);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(18, 18);
  ctx.lineTo(18, 238);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(238, 18);
  ctx.lineTo(238, 238);
  ctx.stroke();

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
