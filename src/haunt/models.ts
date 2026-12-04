import type { Box } from './voxel.js';

const CRYPT_STONE_1 = 0x6b6478;
const CRYPT_STONE_2 = 0x514a5e;
const BONE = 0xe8e2cc;
const WAX = 0xefe6c8;
const LILAC = 0xb9a3e6;
const DARK_VIOLET = 0x2b1d3a;
const ROTTEN_WOOD = 0x5a3e2b;
const IRON = 0x3b3b42;
const PUMPKIN = 0xff7a1a;
const FLAME = 0xffb347;
const WINDOW_AMBER = 0xffc04d;
const ECTO_GREEN = 0x7dff9a;
const MOSS = 0x4f6b3a;
const RUSTED_IRON = 0x8a5a2b;
const DULL_RED = 0x8c1c2b;

export function gloomling(): Box[] {
  const boxes: Box[] = [];
  const bodySize = 0.6;
  const legW = 0.14;
  const legH = 0.16;
  
  // P1: gloomling body lilac #c9b3f0 with top faces lighter #dccdf7
  boxes.push({
    x: -bodySize / 2,
    y: legH,
    z: -bodySize / 2,
    w: bodySize,
    h: bodySize,
    d: bodySize,
    color: 0xc9b3f0,
    opacity: 0.85,
  });
  
  // Top face lighter
  boxes.push({
    x: -bodySize / 2,
    y: legH + bodySize - 0.02,
    z: -bodySize / 2,
    w: bodySize,
    h: 0.02,
    d: bodySize,
    color: 0xdccdf7,
    opacity: 0.85,
  });
  
  boxes.push({
    x: -bodySize / 3,
    y: 0,
    z: -bodySize / 3,
    w: legW,
    h: legH,
    d: legW,
    color: 0xc9b3f0,
    opacity: 0.85,
  });
  
  boxes.push({
    x: bodySize / 3 - legW,
    y: 0,
    z: -bodySize / 3,
    w: legW,
    h: legH,
    d: legW,
    color: 0xc9b3f0,
    opacity: 0.85,
  });
  
  // P2: eyes at least 0.12 m x 0.12 m, emissive intensity 2.5, amber #ffc04d
  boxes.push({
    x: -0.18,
    y: legH + bodySize * 0.4,
    z: -bodySize / 2 - 0.02,
    w: 0.12,
    h: 0.12,
    d: 0.04,
    color: 0xffc04d,
    emissive: 0xffc04d,
  });
  
  boxes.push({
    x: 0.08,
    y: legH + bodySize * 0.5,
    z: -bodySize / 2 - 0.02,
    w: 0.12,
    h: 0.12,
    d: 0.04,
    color: 0xffc04d,
    emissive: 0xffc04d,
  });
  
  const candleW = 0.06;
  const candleH = 0.18;
  boxes.push({
    x: -candleW / 2 + 0.08,
    y: legH + bodySize,
    z: -candleW / 2,
    w: candleW,
    h: candleH * 0.7,
    d: candleW,
    color: WAX,
  });
  
  boxes.push({
    x: -candleW / 2 + 0.1,
    y: legH + bodySize + candleH * 0.7,
    z: -candleW / 2 - 0.02,
    w: candleW * 0.8,
    h: candleH * 0.3,
    d: candleW * 0.8,
    color: WAX,
  });
  
  // P2: flame emissive intensity 2.5
  boxes.push({
    x: -0.03,
    y: legH + bodySize + candleH,
    z: -0.03,
    w: 0.06,
    h: 0.08,
    d: 0.06,
    color: FLAME,
    emissive: FLAME,
  });
  
  const armW = 0.1;
  const armH = 0.08;
  boxes.push({
    x: -bodySize / 2 - armW,
    y: legH + bodySize * 0.6,
    z: -armW / 2,
    w: armW,
    h: armH,
    d: armW,
    color: 0xc9b3f0,
    opacity: 0.85,
  });
  
  boxes.push({
    x: bodySize / 2,
    y: legH + bodySize * 0.6,
    z: -armW / 2,
    w: armW,
    h: armH,
    d: armW,
    color: 0xc9b3f0,
    opacity: 0.85,
  });
  
  const fragmentSize = 0.06;
  const orbitR = bodySize * 0.8;
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    boxes.push({
      x: Math.cos(angle) * orbitR - fragmentSize / 2,
      y: legH + bodySize / 2 - fragmentSize / 2,
      z: Math.sin(angle) * orbitR - fragmentSize / 2,
      w: fragmentSize,
      h: fragmentSize,
      d: fragmentSize,
      color: 0xc9b3f0,
      opacity: 0.85,
    });
  }
  
  return boxes;
}

export function cubeGhost(): Box[] {
  const boxes: Box[] = [];
  const baseW = 0.6;
  const layers = 8;
  const baseY = 0.2;
  
  // P1: cubeGhost cubes #f0ecff and #d9d0f5, opacity 0.75
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const w = baseW * (1 - t * 0.4);
    const h = 0.15;
    const y = baseY + i * h;
    const color = i % 2 === 0 ? 0xf0ecff : 0xd9d0f5;
    
    boxes.push({
      x: -w / 2,
      y,
      z: -w / 2,
      w,
      h,
      d: w,
      color,
      opacity: 0.75,
    });
  }
  
  // P2: eyes at least 0.12 m x 0.12 m, dark #120a1a holes with no emission
  boxes.push({
    x: -0.18,
    y: baseY + 0.5,
    z: -baseW / 2 - 0.02,
    w: 0.12,
    h: 0.12,
    d: 0.04,
    color: 0x120a1a,
  });
  
  boxes.push({
    x: 0.08,
    y: baseY + 0.5,
    z: -baseW / 2 - 0.02,
    w: 0.12,
    h: 0.12,
    d: 0.04,
    color: 0x120a1a,
  });
  
  boxes.push({
    x: -0.06,
    y: baseY + 0.3,
    z: -baseW / 2 - 0.02,
    w: 0.12,
    h: 0.08,
    d: 0.04,
    color: 0x120a1a,
  });
  
  const hangCount = 6;
  for (let i = 0; i < hangCount; i++) {
    const xOff = ((i / (hangCount - 1)) - 0.5) * baseW * 0.8;
    const hLen = 0.08 + Math.random() * 0.08;
    boxes.push({
      x: xOff - 0.04,
      y: baseY - hLen,
      z: -0.04,
      w: 0.08,
      h: hLen,
      d: 0.08,
      color: 0xf0ecff,
      opacity: 0.75,
    });
  }
  
  return boxes;
}

export function lanternMoth(): Box[] {
  const boxes: Box[] = [];
  
  // P1: body #6b4a33
  const bodyW = 0.12;
  const bodyH = 0.4;
  boxes.push({
    x: -bodyW / 2,
    y: 1.1,
    z: -bodyW / 2,
    w: bodyW,
    h: bodyH,
    d: bodyW,
    color: 0x6b4a33,
  });
  
  // P1: wings #e8dcc0 with #2b1d3a eye spots
  const wingW = 0.4;
  const wingH = 0.3;
  const wingD = 0.02;
  
  boxes.push({
    x: -bodyW / 2 - wingW,
    y: 1.2,
    z: -wingW / 2,
    w: wingW,
    h: wingH,
    d: wingD,
    color: 0xe8dcc0,
  });
  
  boxes.push({
    x: -bodyW / 2 - wingW * 0.6,
    y: 1.25,
    z: -wingW / 3,
    w: 0.1,
    h: 0.1,
    d: wingD,
    color: 0x2b1d3a,
  });
  
  boxes.push({
    x: bodyW / 2,
    y: 1.2,
    z: -wingW / 2,
    w: wingW,
    h: wingH,
    d: wingD,
    color: 0xe8dcc0,
  });
  
  boxes.push({
    x: bodyW / 2 + wingW * 0.5,
    y: 1.25,
    z: -wingW / 3,
    w: 0.1,
    h: 0.1,
    d: wingD,
    color: 0x2b1d3a,
  });
  
  boxes.push({
    x: -bodyW / 2 - wingW * 0.7,
    y: 0.95,
    z: -wingW / 2.5,
    w: wingW * 0.5,
    h: wingH * 0.6,
    d: wingD,
    color: 0xe8dcc0,
  });
  
  boxes.push({
    x: -bodyW / 2 - wingW * 0.5,
    y: 1.0,
    z: -wingW / 3.5,
    w: 0.08,
    h: 0.08,
    d: wingD,
    color: 0x2b1d3a,
  });
  
  boxes.push({
    x: bodyW / 2 + wingW * 0.2,
    y: 0.95,
    z: -wingW / 2.5,
    w: wingW * 0.5,
    h: wingH * 0.6,
    d: wingD,
    color: 0xe8dcc0,
  });
  
  boxes.push({
    x: bodyW / 2 + wingW * 0.42,
    y: 1.0,
    z: -wingW / 3.5,
    w: 0.08,
    h: 0.08,
    d: wingD,
    color: 0x2b1d3a,
  });
  
  const antennaW = 0.02;
  const antennaH = 0.15;
  boxes.push({
    x: -bodyW / 3,
    y: 1.5,
    z: -bodyW / 2,
    w: antennaW,
    h: antennaH,
    d: antennaW,
    color: 0x6b4a33,
  });
  
  boxes.push({
    x: bodyW / 3,
    y: 1.5,
    z: -bodyW / 2,
    w: antennaW,
    h: antennaH,
    d: antennaW,
    color: 0x6b4a33,
  });
  
  const lanternW = 0.08;
  const lanternH = 0.12;
  boxes.push({
    x: -lanternW / 2,
    y: 0.85,
    z: -lanternW / 2,
    w: lanternW,
    h: lanternH,
    d: lanternW,
    color: IRON,
  });
  
  // P2: flame emissive intensity 2.5, P2: eyes ecto green #7dff9a
  boxes.push({
    x: -0.03,
    y: 0.9,
    z: -0.03,
    w: 0.06,
    h: 0.06,
    d: 0.06,
    color: FLAME,
    emissive: FLAME,
  });
  
  return boxes;
}

export function cryptGuardian(): Box[] {
  const boxes: Box[] = [];
  
  // P1: stone #8a8396 and #6f6880
  const torsoW = 0.8;
  const torsoH = 1.0;
  boxes.push({
    x: -torsoW / 2,
    y: 0.6,
    z: -torsoW / 2,
    w: torsoW,
    h: torsoH,
    d: torsoW * 0.6,
    color: 0x8a8396,
  });
  
  const legW = 0.3;
  const legH = 0.6;
  boxes.push({
    x: -torsoW / 2 + 0.1,
    y: 0,
    z: -legW / 2,
    w: legW,
    h: legH,
    d: legW,
    color: 0x6f6880,
  });
  
  boxes.push({
    x: torsoW / 2 - legW - 0.1,
    y: 0,
    z: -legW / 2,
    w: legW,
    h: legH,
    d: legW,
    color: 0x6f6880,
  });
  
  const headW = 0.5;
  const headH = 0.5;
  boxes.push({
    x: -headW / 2,
    y: torsoH + 0.6,
    z: -headW / 2,
    w: headW,
    h: headH,
    d: headW,
    color: 0x8a8396,
  });
  
  // P2: eyes at least 0.12 m x 0.12 m, emissive intensity 2.5, amber #ffc04d
  boxes.push({
    x: -0.18,
    y: torsoH + 0.8,
    z: -headW / 2 - 0.02,
    w: 0.12,
    h: 0.12,
    d: 0.04,
    color: 0xffc04d,
    emissive: 0xffc04d,
  });
  
  boxes.push({
    x: 0.08,
    y: torsoH + 0.8,
    z: -headW / 2 - 0.02,
    w: 0.12,
    h: 0.12,
    d: 0.04,
    color: 0xffc04d,
    emissive: 0xffc04d,
  });
  
  const armW = 0.2;
  const armH = 0.9;
  boxes.push({
    x: -torsoW / 2 - armW,
    y: 0.8,
    z: -armW / 2,
    w: armW,
    h: armH,
    d: armW,
    color: 0x6f6880,
  });
  
  boxes.push({
    x: torsoW / 2,
    y: 0.8,
    z: -armW / 2,
    w: armW,
    h: armH,
    d: armW,
    color: 0x6f6880,
  });
  
  const plateW = torsoW * 0.7;
  const plateH = torsoH * 0.6;
  boxes.push({
    x: -plateW / 2,
    y: 0.8,
    z: -torsoW / 2 - 0.08,
    w: plateW,
    h: plateH,
    d: 0.06,
    color: ROTTEN_WOOD,
  });
  
  for (let i = 0; i < 3; i++) {
    const bandY = 0.8 + plateH * (0.3 + i * 0.3);
    boxes.push({
      x: -plateW / 2,
      y: bandY,
      z: -torsoW / 2 - 0.09,
      w: plateW,
      h: 0.04,
      d: 0.04,
      color: IRON,
    });
  }
  
  // P1: ecto green crack boxes #7dff9a (emissive)
  for (let i = 0; i < 8; i++) {
    const angle = Math.random() * Math.PI * 2;
    const r = 0.3 + Math.random() * 0.3;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y = 0.8 + Math.random() * torsoH;
    
    boxes.push({
      x: x - 0.03,
      y,
      z: z - 0.03,
      w: 0.06,
      h: 0.06,
      d: 0.06,
      color: 0x7dff9a,
      emissive: 0x7dff9a,
    });
  }
  
  const lanternW = 0.12;
  const lanternH = 0.18;
  boxes.push({
    x: torsoW / 2 + armW / 2 - lanternW / 2,
    y: 0.3,
    z: -lanternW / 2,
    w: lanternW,
    h: lanternH,
    d: lanternW,
    color: IRON,
  });
  
  // P2: flame emissive intensity 2.5
  boxes.push({
    x: torsoW / 2 + armW / 2 - 0.04,
    y: 0.35,
    z: -0.04,
    w: 0.08,
    h: 0.08,
    d: 0.08,
    color: FLAME,
    emissive: FLAME,
  });
  
  return boxes;
}

export function crown(): Box[] {
  const boxes: Box[] = [];
  
  const bandW = 0.3;
  const bandH = 0.05;
  const bandColor = 0xb8862b;
  const trimColor = 0x7a5520;
  const pointColor = 0xc99a3c;
  const gemColor = 0xc0283c;
  
  // Band trim (darker)
  boxes.push({
    x: -bandW / 2,
    y: 0,
    z: -bandW / 2,
    w: bandW,
    h: bandH * 0.3,
    d: bandW,
    color: trimColor,
  });
  
  // Band main (rusted gold)
  boxes.push({
    x: -bandW / 2,
    y: bandH * 0.3,
    z: -bandW / 2,
    w: bandW,
    h: bandH * 0.7,
    d: bandW,
    color: bandColor,
  });
  
  const pointW = 0.05;
  const pointH = 0.1;
  
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    const r = bandW / 2;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    
    boxes.push({
      x: x - pointW / 2,
      y: bandH,
      z: z - pointW / 2,
      w: pointW,
      h: pointH,
      d: pointW,
      color: pointColor,
    });
    
    if (i < 3) {
      boxes.push({
        x: x - 0.02,
        y: bandH + pointH - 0.03,
        z: z - 0.02,
        w: 0.04,
        h: 0.04,
        d: 0.04,
        color: gemColor,
        emissive: gemColor,
      });
    }
  }
  
  return boxes;
}

export function jackOLantern(): Box[] {
  const boxes: Box[] = [];
  
  const size = 0.3;
  boxes.push({
    x: -size / 2,
    y: 0,
    z: -size / 2,
    w: size,
    h: size,
    d: size,
    color: PUMPKIN,
  });
  
  boxes.push({
    x: -size / 6,
    y: size * 0.6,
    z: -size / 2 - 0.01,
    w: size / 6,
    h: size / 6,
    d: 0.02,
    color: FLAME,
    emissive: FLAME,
  });
  
  boxes.push({
    x: size / 12,
    y: size * 0.6,
    z: -size / 2 - 0.01,
    w: size / 6,
    h: size / 6,
    d: 0.02,
    color: FLAME,
    emissive: FLAME,
  });
  
  for (let i = 0; i < 5; i++) {
    const w = 0.03;
    const h = 0.08;
    const x = -size * 0.3 + i * 0.04;
    boxes.push({
      x,
      y: size * 0.3,
      z: -size / 2 - 0.01,
      w,
      h,
      d: 0.02,
      color: FLAME,
      emissive: FLAME,
    });
  }
  
  const stemW = 0.06;
  const stemH = 0.08;
  boxes.push({
    x: -stemW / 2,
    y: size,
    z: -stemW / 2,
    w: stemW,
    h: stemH,
    d: stemW,
    color: 0x2d5016,
  });
  
  return boxes;
}

export function potion(): Box[] {
  const boxes: Box[] = [];
  
  const bottleW = 0.12;
  const bottleH = 0.25;
  boxes.push({
    x: -bottleW / 2,
    y: 0,
    z: -bottleW / 2,
    w: bottleW,
    h: bottleH,
    d: bottleW,
    color: 0xd0e8f0,
    opacity: 0.6,
  });
  
  boxes.push({
    x: -bottleW / 2.5,
    y: 0.02,
    z: -bottleW / 2.5,
    w: bottleW / 1.25,
    h: bottleH * 0.7,
    d: bottleW / 1.25,
    color: ECTO_GREEN,
    emissive: ECTO_GREEN,
    opacity: 0.6,
  });
  
  const neckW = bottleW * 0.5;
  const neckH = 0.08;
  boxes.push({
    x: -neckW / 2,
    y: bottleH,
    z: -neckW / 2,
    w: neckW,
    h: neckH,
    d: neckW,
    color: 0xd0e8f0,
    opacity: 0.6,
  });
  
  const corkW = neckW * 0.8;
  const corkH = 0.05;
  boxes.push({
    x: -corkW / 2,
    y: bottleH + neckH,
    z: -corkW / 2,
    w: corkW,
    h: corkH,
    d: corkW,
    color: ROTTEN_WOOD,
  });
  
  return boxes;
}

export function cauldron(): Box[] {
  const boxes: Box[] = [];
  
  const baseW = 0.35;
  const baseH = 0.25;
  boxes.push({
    x: -baseW / 2,
    y: 0,
    z: -baseW / 2,
    w: baseW,
    h: baseH,
    d: baseW,
    color: IRON,
  });
  
  const topW = baseW * 1.2;
  const topH = 0.05;
  boxes.push({
    x: -topW / 2,
    y: baseH,
    z: -topW / 2,
    w: topW,
    h: topH,
    d: topW,
    color: IRON,
  });
  
  const liquidW = baseW * 0.8;
  boxes.push({
    x: -liquidW / 2,
    y: baseH - 0.05,
    z: -liquidW / 2,
    w: liquidW,
    h: topH * 2,
    d: liquidW,
    color: ECTO_GREEN,
    emissive: ECTO_GREEN,
  });
  
  for (let i = 0; i < 4; i++) {
    const bubbleSize = 0.03 + Math.random() * 0.03;
    const x = (Math.random() - 0.5) * liquidW * 0.6;
    const z = (Math.random() - 0.5) * liquidW * 0.6;
    boxes.push({
      x: x - bubbleSize / 2,
      y: baseH + topH,
      z: z - bubbleSize / 2,
      w: bubbleSize,
      h: bubbleSize,
      d: bubbleSize,
      color: ECTO_GREEN,
      emissive: ECTO_GREEN,
    });
  }
  
  return boxes;
}

export function spellbook(): Box[] {
  const boxes: Box[] = [];
  
  const bookW = 0.3;
  const bookH = 0.08;
  const bookD = 0.4;
  
  boxes.push({
    x: -bookW / 2,
    y: 0,
    z: -bookD / 2,
    w: bookW,
    h: bookH / 3,
    d: bookD,
    color: ROTTEN_WOOD,
  });
  
  boxes.push({
    x: -bookW / 2,
    y: bookH * 2 / 3,
    z: -bookD / 2,
    w: bookW,
    h: bookH / 3,
    d: bookD,
    color: ROTTEN_WOOD,
  });
  
  const pageW = bookW * 0.9;
  const pageD = bookD * 0.9;
  boxes.push({
    x: -pageW / 2,
    y: bookH / 3,
    z: -pageD / 2,
    w: pageW,
    h: bookH / 3,
    d: pageD,
    color: BONE,
  });
  
  boxes.push({
    x: -0.05,
    y: bookH * 2 / 3 + 0.01,
    z: -0.05,
    w: 0.1,
    h: 0.02,
    d: 0.1,
    color: ECTO_GREEN,
    emissive: ECTO_GREEN,
  });
  
  return boxes;
}

export function crackedClock(): Box[] {
  const boxes: Box[] = [];
  
  // P5: stone frame #8a8396
  const clockW = 0.3;
  const clockD = 0.08;
  
  boxes.push({
    x: -clockW / 2,
    y: 0,
    z: -clockD / 2,
    w: clockW,
    h: clockW,
    d: clockD,
    color: 0x8a8396,
  });
  
  // P5: face #d4ccb4, big readable square at least 60 percent of model width
  const faceW = clockW * 0.65;
  boxes.push({
    x: -faceW / 2,
    y: clockW * 0.175,
    z: -clockD / 2 - 0.01,
    w: faceW,
    h: faceW,
    d: 0.02,
    color: 0xd4ccb4,
  });
  
  // P5: two black #120a1a hands
  const handW = 0.02;
  const handH = faceW * 0.35;
  boxes.push({
    x: -handW / 2,
    y: clockW / 2,
    z: -clockD / 2 - 0.02,
    w: handW,
    h: handH,
    d: 0.01,
    color: 0x120a1a,
  });
  
  boxes.push({
    x: -handW / 2,
    y: clockW / 2 - handH * 0.5,
    z: -clockD / 2 - 0.02,
    w: handH * 0.6,
    h: handW,
    d: 0.01,
    color: 0x120a1a,
  });
  
  // P5: two dark crack lines
  const crackLen = faceW * 0.5;
  boxes.push({
    x: -faceW * 0.3,
    y: clockW / 2 - crackLen * 0.3,
    z: -clockD / 2 - 0.01,
    w: 0.015,
    h: crackLen,
    d: 0.01,
    color: 0x120a1a,
  });
  
  boxes.push({
    x: faceW * 0.2,
    y: clockW / 2 + crackLen * 0.1,
    z: -clockD / 2 - 0.01,
    w: 0.015,
    h: crackLen * 0.7,
    d: 0.01,
    color: 0x120a1a,
  });
  
  return boxes;
}

export function creepyPlush(): Box[] {
  const boxes: Box[] = [];
  
  const bodyW = 0.25;
  const bodyH = 0.3;
  
  boxes.push({
    x: -bodyW / 2,
    y: 0,
    z: -bodyW / 2,
    w: bodyW,
    h: bodyH,
    d: bodyW,
    color: LILAC,
  });
  
  const headW = bodyW * 0.8;
  boxes.push({
    x: -headW / 2,
    y: bodyH,
    z: -headW / 2,
    w: headW,
    h: headW,
    d: headW,
    color: LILAC,
  });
  
  boxes.push({
    x: -headW / 3,
    y: bodyH + headW * 0.6,
    z: -headW / 2 - 0.01,
    w: 0.06,
    h: 0.06,
    d: 0.02,
    color: WINDOW_AMBER,
    emissive: WINDOW_AMBER,
  });
  
  boxes.push({
    x: headW / 6,
    y: bodyH + headW * 0.6,
    z: -headW / 2 - 0.01,
    w: 0.04,
    h: 0.04,
    d: 0.02,
    color: DARK_VIOLET,
  });
  
  const legW = 0.08;
  const legH = 0.12;
  boxes.push({
    x: -bodyW / 3,
    y: -legH,
    z: -legW / 2,
    w: legW,
    h: legH,
    d: legW,
    color: LILAC,
  });
  
  boxes.push({
    x: bodyW / 3 - legW,
    y: -legH,
    z: -legW / 2,
    w: legW,
    h: legH,
    d: legW,
    color: LILAC,
  });
  
  const armW = 0.07;
  const armH = 0.15;
  boxes.push({
    x: -bodyW / 2 - armW,
    y: bodyH * 0.6,
    z: -armW / 2,
    w: armW,
    h: armH,
    d: armW,
    color: LILAC,
  });
  
  boxes.push({
    x: bodyW / 2,
    y: bodyH * 0.6,
    z: -armW / 2,
    w: armW,
    h: armH,
    d: armW,
    color: LILAC,
  });
  
  for (let i = 0; i < 4; i++) {
    const stitchX = (Math.random() - 0.5) * bodyW * 0.6;
    const stitchY = bodyH / 2 + (Math.random() - 0.5) * bodyH * 0.4;
    boxes.push({
      x: stitchX - 0.01,
      y: stitchY,
      z: -bodyW / 2 - 0.01,
      w: 0.02,
      h: 0.03,
      d: 0.01,
      color: DARK_VIOLET,
    });
  }
  
  return boxes;
}

export function thornBush(): Box[] {
  const boxes: Box[] = [];
  
  const baseW = 0.35;
  const baseH = 0.4;
  
  for (let i = 0; i < 15; i++) {
    const angle = (i / 15) * Math.PI * 2 + Math.random() * 0.5;
    const r = 0.08 + Math.random() * 0.1;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y = Math.random() * baseH;
    const w = 0.03 + Math.random() * 0.02;
    const h = 0.08 + Math.random() * 0.08;
    
    boxes.push({
      x: x - w / 2,
      y,
      z: z - w / 2,
      w,
      h,
      d: w,
      color: MOSS,
    });
  }
  
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2 + Math.random() * 0.3;
    const r = 0.1 + Math.random() * 0.08;
    const x = Math.cos(angle) * r;
    const z = Math.sin(angle) * r;
    const y = Math.random() * baseH * 0.8;
    const w = 0.015;
    const h = 0.04 + Math.random() * 0.04;
    
    boxes.push({
      x: x - w / 2,
      y,
      z: z - w / 2,
      w,
      h,
      d: w,
      color: DARK_VIOLET,
    });
  }
  
  return boxes;
}

// S5: New creature models

export function bat(): Box[] {
  const boxes: Box[] = [];
  const bodyColor = 0x2b1d3a;
  const wingColor = 0x4a3560;
  const eyeColor = 0xffc04d;

  // Body (small oval)
  boxes.push({
    x: -0.06,
    y: 0,
    z: -0.04,
    w: 0.12,
    h: 0.08,
    d: 0.08,
    color: bodyColor,
  });

  // Head
  boxes.push({
    x: -0.04,
    y: 0.08,
    z: -0.04,
    w: 0.08,
    h: 0.06,
    d: 0.06,
    color: bodyColor,
  });

  // Eyes (emissive amber)
  boxes.push({
    x: -0.03,
    y: 0.10,
    z: -0.05,
    w: 0.02,
    h: 0.02,
    d: 0.01,
    color: eyeColor,
    emissive: eyeColor,
  });

  boxes.push({
    x: 0.01,
    y: 0.10,
    z: -0.05,
    w: 0.02,
    h: 0.02,
    d: 0.01,
    color: eyeColor,
    emissive: eyeColor,
  });

  // Left wing (two groups for flapping)
  boxes.push({
    x: -0.25,
    y: 0.02,
    z: -0.02,
    w: 0.19,
    h: 0.02,
    d: 0.04,
    color: wingColor,
  });

  boxes.push({
    x: -0.20,
    y: 0,
    z: -0.01,
    w: 0.14,
    h: 0.02,
    d: 0.03,
    color: wingColor,
  });

  // Right wing
  boxes.push({
    x: 0.06,
    y: 0.02,
    z: -0.02,
    w: 0.19,
    h: 0.02,
    d: 0.04,
    color: wingColor,
  });

  boxes.push({
    x: 0.06,
    y: 0,
    z: -0.01,
    w: 0.14,
    h: 0.02,
    d: 0.03,
    color: wingColor,
  });

  return boxes;
}

export function miniSkeleton(): Box[] {
  const boxes: Box[] = [];
  const boneColor = 0xd4ccb4;
  const socketColor = 0x120a1a;

  // Skull
  boxes.push({
    x: -0.08,
    y: 0.5,
    z: -0.08,
    w: 0.16,
    h: 0.18,
    d: 0.16,
    color: boneColor,
  });

  // Eye sockets
  boxes.push({
    x: -0.06,
    y: 0.58,
    z: -0.09,
    w: 0.04,
    h: 0.04,
    d: 0.02,
    color: socketColor,
  });

  boxes.push({
    x: 0.02,
    y: 0.58,
    z: -0.09,
    w: 0.04,
    h: 0.04,
    d: 0.02,
    color: socketColor,
  });

  // Jaw
  boxes.push({
    x: -0.06,
    y: 0.50,
    z: -0.08,
    w: 0.12,
    h: 0.06,
    d: 0.12,
    color: boneColor,
  });

  // Spine
  boxes.push({
    x: -0.03,
    y: 0.25,
    z: -0.02,
    w: 0.06,
    h: 0.25,
    d: 0.04,
    color: boneColor,
  });

  // Ribs (4 pairs)
  for (let i = 0; i < 4; i++) {
    const y = 0.4 - i * 0.06;
    boxes.push({
      x: -0.08,
      y,
      z: -0.02,
      w: 0.05,
      h: 0.03,
      d: 0.04,
      color: boneColor,
    });
    boxes.push({
      x: 0.03,
      y,
      z: -0.02,
      w: 0.05,
      h: 0.03,
      d: 0.04,
      color: boneColor,
    });
  }

  // Arms
  boxes.push({
    x: -0.12,
    y: 0.3,
    z: -0.02,
    w: 0.04,
    h: 0.15,
    d: 0.04,
    color: boneColor,
  });

  boxes.push({
    x: 0.08,
    y: 0.3,
    z: -0.02,
    w: 0.04,
    h: 0.15,
    d: 0.04,
    color: boneColor,
  });

  // Legs
  boxes.push({
    x: -0.06,
    y: 0,
    z: -0.02,
    w: 0.04,
    h: 0.25,
    d: 0.04,
    color: boneColor,
  });

  boxes.push({
    x: 0.02,
    y: 0,
    z: -0.02,
    w: 0.04,
    h: 0.25,
    d: 0.04,
    color: boneColor,
  });

  return boxes;
}

export function vampire(): Box[] {
  const boxes: Box[] = [];
  const faceColor = 0xc9c1b6;
  const hairColor = 0x120a1a;
  const eyeColor = 0xff3040;
  const capeOuter = 0x1a0f1f;
  const capeInner = 0x8c1c2b;

  // Head
  boxes.push({
    x: -0.10,
    y: 0.9,
    z: -0.10,
    w: 0.20,
    h: 0.25,
    d: 0.20,
    color: faceColor,
  });

  // Slicked hair
  boxes.push({
    x: -0.11,
    y: 1.05,
    z: -0.10,
    w: 0.22,
    h: 0.10,
    d: 0.20,
    color: hairColor,
  });

  // Eyes (emissive red)
  boxes.push({
    x: -0.07,
    y: 1.00,
    z: -0.11,
    w: 0.04,
    h: 0.04,
    d: 0.02,
    color: eyeColor,
    emissive: eyeColor,
  });

  boxes.push({
    x: 0.03,
    y: 1.00,
    z: -0.11,
    w: 0.04,
    h: 0.04,
    d: 0.02,
    color: eyeColor,
    emissive: eyeColor,
  });

  // Body
  boxes.push({
    x: -0.12,
    y: 0.3,
    z: -0.08,
    w: 0.24,
    h: 0.60,
    d: 0.16,
    color: 0x1a1a1a,
  });

  // Collar (high)
  boxes.push({
    x: -0.14,
    y: 0.85,
    z: -0.10,
    w: 0.28,
    h: 0.12,
    d: 0.04,
    color: hairColor,
  });

  // Cape left half (can sway)
  boxes.push({
    x: -0.30,
    y: 0.3,
    z: 0.08,
    w: 0.18,
    h: 0.70,
    d: 0.03,
    color: capeOuter,
  });

  boxes.push({
    x: -0.29,
    y: 0.31,
    z: 0.07,
    w: 0.16,
    h: 0.68,
    d: 0.02,
    color: capeInner,
  });

  // Cape right half
  boxes.push({
    x: 0.12,
    y: 0.3,
    z: 0.08,
    w: 0.18,
    h: 0.70,
    d: 0.03,
    color: capeOuter,
  });

  boxes.push({
    x: 0.13,
    y: 0.31,
    z: 0.07,
    w: 0.16,
    h: 0.68,
    d: 0.02,
    color: capeInner,
  });

  // Legs
  boxes.push({
    x: -0.08,
    y: 0,
    z: -0.04,
    w: 0.07,
    h: 0.30,
    d: 0.08,
    color: 0x1a1a1a,
  });

  boxes.push({
    x: 0.01,
    y: 0,
    z: -0.04,
    w: 0.07,
    h: 0.30,
    d: 0.08,
    color: 0x1a1a1a,
  });

  return boxes;
}

export function pumpkinImp(): Box[] {
  const boxes: Box[] = [];
  const pumpkinColor = 0xff7a1a;
  const faceColor = 0xffb347;
  const stemColor = 0x2d5016;
  const bodyColor = 0x2a2a2a;

  // Jack o lantern head
  boxes.push({
    x: -0.15,
    y: 0.25,
    z: -0.15,
    w: 0.30,
    h: 0.30,
    d: 0.30,
    color: pumpkinColor,
  });

  // Carved eyes (emissive)
  boxes.push({
    x: -0.10,
    y: 0.38,
    z: -0.16,
    w: 0.06,
    h: 0.06,
    d: 0.02,
    color: faceColor,
    emissive: faceColor,
  });

  boxes.push({
    x: 0.04,
    y: 0.38,
    z: -0.16,
    w: 0.06,
    h: 0.06,
    d: 0.02,
    color: faceColor,
    emissive: faceColor,
  });

  // Carved mouth (emissive jagged)
  boxes.push({
    x: -0.08,
    y: 0.28,
    z: -0.16,
    w: 0.03,
    h: 0.05,
    d: 0.02,
    color: faceColor,
    emissive: faceColor,
  });

  boxes.push({
    x: -0.02,
    y: 0.28,
    z: -0.16,
    w: 0.04,
    h: 0.06,
    d: 0.02,
    color: faceColor,
    emissive: faceColor,
  });

  boxes.push({
    x: 0.04,
    y: 0.28,
    z: -0.16,
    w: 0.03,
    h: 0.05,
    d: 0.02,
    color: faceColor,
    emissive: faceColor,
  });

  // Green stem
  boxes.push({
    x: -0.03,
    y: 0.55,
    z: -0.03,
    w: 0.06,
    h: 0.05,
    d: 0.06,
    color: stemColor,
  });

  // Tiny dark body
  boxes.push({
    x: -0.06,
    y: 0.10,
    z: -0.06,
    w: 0.12,
    h: 0.15,
    d: 0.12,
    color: bodyColor,
  });

  // Stick arms
  boxes.push({
    x: -0.14,
    y: 0.18,
    z: -0.02,
    w: 0.08,
    h: 0.02,
    d: 0.02,
    color: bodyColor,
  });

  boxes.push({
    x: 0.06,
    y: 0.18,
    z: -0.02,
    w: 0.08,
    h: 0.02,
    d: 0.02,
    color: bodyColor,
  });

  return boxes;
}

