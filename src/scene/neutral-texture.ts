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

  const baseValue = 0.95;
  const baseHex = `#${Math.floor(baseValue * 255).toString(16).padStart(2, '0')}${Math.floor(baseValue * 255).toString(16).padStart(2, '0')}${Math.floor(baseValue * 255).toString(16).padStart(2, '0')}`;
  const thread = '#4DFFC3';

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 400; i++) {
    const x = Math.floor(random() * 256);
    const y = Math.floor(random() * 256);
    const variation = (random() - 0.5) * 0.1;
    const v = Math.min(1, Math.max(0.93, baseValue + variation));
    const vHex = Math.floor(v * 255);
    ctx.fillStyle = `rgb(${vHex}, ${vHex}, ${vHex})`;
    ctx.fillRect(x, y, 2, 2);
  }

  const gradient = ctx.createRadialGradient(128, 128, 80, 128, 128, 144);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 256, 256);

  const threadRgb = hexToRgb(thread);
  const darkValue = 0.75;
  const darkHex = Math.floor(darkValue * 255);
  ctx.strokeStyle = `rgb(${darkHex}, ${darkHex}, ${darkHex})`;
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
