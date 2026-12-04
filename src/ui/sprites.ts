// Hauntify: Pixel art sprites for the loader
// Each sprite is drawn from a string array with a palette map

export type SpriteId = 'bat' | 'ghost' | 'pumpkin' | 'skull' | 'spider' | 'eyes';

export type LoaderSpriteId =
  | 'skeleton'
  | 'witch'
  | 'flyingBat'
  | 'partyLantern'
  | 'floatingGhost'
  | 'cauldron';

interface SpriteData {
  w: number;
  h: number;
  frames: string[][];
  palette: Record<string, string>;
}

const sprites: Record<SpriteId, SpriteData> = {
  bat: {
    w: 16,
    h: 8,
    frames: [
      [
        '                ',
        '  ##      ##    ',
        ' ####    ####   ',
        '##############  ',
        '  ####BB####    ',
        '    ######      ',
        '    ##  ##      ',
        '                ',
      ],
      [
        '                ',
        '##          ##  ',
        '####        ####',
        '  ############  ',
        '    ####BB####  ',
        '      ####      ',
        '    ##    ##    ',
        '                ',
      ],
    ],
    palette: { '#': '#3a2f4a', B: '#ff7a1a' },
  },
  ghost: {
    w: 12,
    h: 14,
    frames: [
      [
        '    ####    ',
        '  ########  ',
        ' ########## ',
        ' ##BB##BB## ',
        ' ########## ',
        ' ########## ',
        ' ########## ',
        ' ########## ',
        ' ########## ',
        ' ########## ',
        ' ########## ',
        ' ## ## ## ##',
        '  #  #  #  #',
        '            ',
      ],
    ],
    palette: { '#': '#d9c9e6', B: '#1a0f1f' },
  },
  pumpkin: {
    w: 12,
    h: 12,
    frames: [
      [
        '    ####    ',
        '    GGGG    ',
        '  ########  ',
        ' ########## ',
        ' ##BB##BB## ',
        ' ########## ',
        ' ########## ',
        ' #BBBBBBBB# ',
        ' ########## ',
        '  ########  ',
        '   ######   ',
        '            ',
      ],
    ],
    palette: { '#': '#ff7a1a', B: '#1a0f1f', G: '#4f6b3a' },
  },
  skull: {
    w: 12,
    h: 12,
    frames: [
      [
        '   ######   ',
        '  ########  ',
        ' ########## ',
        ' ##BB##BB## ',
        ' ########## ',
        ' ########## ',
        ' ########## ',
        '  ########  ',
        '  #BB##BB#  ',
        '   ######   ',
        '    ####    ',
        '            ',
      ],
    ],
    palette: { '#': '#e8e2cc', B: '#1a0f1f' },
  },
  spider: {
    w: 10,
    h: 12,
    frames: [
      [
        '    TT    ',
        '    TT    ',
        '    ##    ',
        '   ####   ',
        ' ######## ',
        '  ######  ',
        '   ####   ',
        '  BB  BB  ',
        ' #      # ',
        '##      ##',
        '          ',
        '          ',
      ],
    ],
    palette: { '#': '#3a2f4a', B: '#ff7a1a', T: '#2a1f3a' },
  },
  eyes: {
    w: 10,
    h: 4,
    frames: [
      [
        ' ##    ## ',
        '####  ####',
        '####  ####',
        ' ##    ## ',
      ],
    ],
    palette: { '#': '#7dff9a' },
  },
};

const loaderSprites: Record<LoaderSpriteId, SpriteData> = {
  skeleton: {
    w: 12,
    h: 16,
    frames: [
      [
        '    ####    ',
        '   ######   ',
        '   ##BB##   ',
        '    ####    ',
        '   ######   ',
        '    ####    ',
        '   ##  ##   ',
        '  ##    ##  ',
        '   ##  ##   ',
        '    ####    ',
        '   ##  ##   ',
        '  ##    ##  ',
        '   ##  ##   ',
        '  ##    ##  ',
        '  ##    ##  ',
        '            ',
      ],
      [
        '    ####    ',
        '   ######   ',
        '   ##BB##   ',
        '    ####    ',
        '   ######   ',
        '    ####    ',
        '  ##    ##  ',
        ' ##      ## ',
        '  ##    ##  ',
        '   ######   ',
        '  ##    ##  ',
        ' ##      ## ',
        '  ##    ##  ',
        ' ##      ## ',
        ' ##      ## ',
        '            ',
      ],
      [
        '    ####    ',
        '   ######   ',
        '   ##BB##   ',
        '    ####    ',
        '   ######   ',
        '    ####    ',
        '   ##  ##   ',
        '  ##    ##  ',
        '   ##  ##   ',
        '    ####    ',
        '   ##  ##   ',
        '  ##    ##  ',
        '  ##    ##  ',
        '  ##    ##  ',
        ' ##      ## ',
        '            ',
      ],
      [
        '    ####    ',
        '   ######   ',
        '   ##BB##   ',
        '    ####    ',
        '   ######   ',
        '    ####    ',
        '  ##    ##  ',
        ' ##      ## ',
        '  ##    ##  ',
        '   ######   ',
        '  ##    ##  ',
        ' ##      ## ',
        ' ##      ## ',
        ' ##      ## ',
        '##        ##',
        '            ',
      ],
    ],
    palette: { '#': '#d4ccb4', B: '#120a1a' },
  },
  witch: {
    w: 20,
    h: 16,
    frames: [
      [
        '      ####          ',
        '    ########        ',
        '   ##########       ',
        '  ############      ',
        ' ###HH####HH###     ',
        '################    ',
        '   ####  ####       ',
        '    ####BB####      ',
        '     ########       ',
        '    ##########      ',
        '   ####    ####     ',
        '  ####      ####    ',
        ' ####        ####   ',
        '####          ####  ',
        '                    ',
        '                    ',
      ],
    ],
    palette: { '#': '#1a0f1f', B: '#c9c1b6', H: '#4f6b3a' },
  },
  flyingBat: {
    w: 12,
    h: 8,
    frames: [
      [
        '            ',
        ' ##      ## ',
        '####    ####',
        '############',
        ' ##########',
        '   ######   ',
        '   ##  ##   ',
        '            ',
      ],
      [
        '            ',
        '##        ##',
        '###      ###',
        ' ########## ',
        '  ########  ',
        '   ######   ',
        '  ##    ##  ',
        '            ',
      ],
    ],
    palette: { '#': '#2b1d3a' },
  },
  partyLantern: {
    w: 8,
    h: 12,
    frames: [
      [
        '  SSSS  ',
        ' SSSSSS ',
        ' ###### ',
        '########',
        '########',
        '########',
        '########',
        '########',
        ' ###### ',
        '  ####  ',
        '  ####  ',
        '        ',
      ],
    ],
    palette: { '#': '#ff7a1a', S: '#2a1f3a' },
  },
  floatingGhost: {
    w: 10,
    h: 12,
    frames: [
      [
        '   ####   ',
        '  ######  ',
        ' ######## ',
        ' ##BB#### ',
        ' ######## ',
        ' ######## ',
        ' ######## ',
        ' ######## ',
        ' ## ## ## ',
        '  #  #  # ',
        '          ',
        '          ',
      ],
      [
        '   ####   ',
        '  ######  ',
        ' ######## ',
        ' ##BB#### ',
        ' ######## ',
        ' ######## ',
        ' ######## ',
        ' ######## ',
        ' ## ## ## ',
        ' #  #  #  ',
        '          ',
        '          ',
      ],
    ],
    palette: { '#': '#d9c9e6', B: '#1a0f1f' },
  },
  cauldron: {
    w: 16,
    h: 12,
    frames: [
      [
        '  GG    GG      ',
        '   GG  GG       ',
        '    GGGG        ',
        ' ############   ',
        '##############  ',
        '##############  ',
        ' ############# ',
        '  ############ ',
        '   ##########  ',
        '    ########   ',
        '    ##    ##   ',
        '                ',
      ],
    ],
    palette: { '#': '#3b3b42', G: '#7dff9a' },
  },
};

export function getSpriteSize(sprite: SpriteId): { w: number; h: number } {
  const data = sprites[sprite];
  return { w: data.w * 5, h: data.h * 5 };
}

export function getLoaderSpriteSize(sprite: LoaderSpriteId): { w: number; h: number } {
  const data = loaderSprites[sprite];
  return { w: data.w, h: data.h };
}

export function drawSprite(
  ctx: CanvasRenderingContext2D,
  sprite: SpriteId,
  x: number,
  y: number,
  frame: number
): void {
  const data = sprites[sprite];
  const grid = data.frames[frame % data.frames.length];
  const cellSize = 5;

  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < line.length; col++) {
      const char = line[col];
      if (char !== ' ') {
        const color = data.palette[char] || '#ffffff';
        ctx.fillStyle = color;
        ctx.fillRect(x + col * cellSize, y + row * cellSize, cellSize, cellSize);
      }
    }
  }
}

export function drawLoaderSprite(
  ctx: CanvasRenderingContext2D,
  sprite: LoaderSpriteId,
  x: number,
  y: number,
  frame: number,
  cellSize = 4
): void {
  const data = loaderSprites[sprite];
  const grid = data.frames[frame % data.frames.length];

  for (let row = 0; row < grid.length; row++) {
    const line = grid[row];
    for (let col = 0; col < line.length; col++) {
      const char = line[col];
      if (char !== ' ') {
        const color = data.palette[char] || '#ffffff';
        ctx.fillStyle = color;
        ctx.fillRect(x + col * cellSize, y + row * cellSize, cellSize, cellSize);
      }
    }
  }
}
