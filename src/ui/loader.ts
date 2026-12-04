// Hauntify: Loader screen with Halloween party scene background
import './loader.css';
import { drawSprite, drawLoaderSprite, getSpriteSize, type SpriteId } from './sprites';

const SPRITE_IDS: SpriteId[] = ['bat', 'ghost', 'pumpkin', 'skull', 'spider', 'eyes'];

interface PopSprite {
  id: SpriteId;
  x: number;
  y: number;
  canvas: HTMLCanvasElement;
  spawnTime: number;
  stayDuration: number;
  frame: number;
  frameInterval: number;
  lastFrameTime: number;
  cells: Array<{ x: number; y: number }>;
}

interface DancingSkeleton {
  x: number;
  y: number;
  frame: number;
}

interface FlyingBat {
  x: number;
  y: number;
  frame: number;
  speed: number;
  yOffset: number;
}

interface FloatingGhost {
  x: number;
  y: number;
  frame: number;
  bobPhase: number;
}

interface Bubble {
  x: number;
  y: number;
  age: number;
  speed: number;
}

export function showLoader(): {
  setProgress: (p: number) => void;
  setReady: () => void;
  setDenied: () => void;
  hide: () => void;
} {
  const loader = document.createElement('div');
  loader.id = 'haunt-loader';

  // Background canvas for the Halloween scene
  const bgCanvas = document.createElement('canvas');
  bgCanvas.id = 'haunt-loader-bg';
  const bgCtx = bgCanvas.getContext('2d')!;

  // Content
  const content = document.createElement('div');
  content.id = 'haunt-loader-content';

  const text = document.createElement('div');
  text.id = 'haunt-loader-text';

  const barWrap = document.createElement('div');
  barWrap.id = 'haunt-loader-bar-wrap';

  const bar = document.createElement('div');
  bar.id = 'haunt-loader-bar';

  const percent = document.createElement('div');
  percent.id = 'haunt-loader-percent';
  percent.textContent = '0%';

  const spritesContainer = document.createElement('canvas');
  spritesContainer.id = 'haunt-loader-sprites';
  const spritesCtx = spritesContainer.getContext('2d')!;

  bar.appendChild(barWrap);
  barWrap.appendChild(percent);
  content.appendChild(text);
  content.appendChild(bar);
  loader.appendChild(bgCanvas);
  loader.appendChild(spritesContainer);
  loader.appendChild(content);
  document.body.appendChild(loader);

  // State for animated elements
  const dancingSkeletons: DancingSkeleton[] = [
    { x: 0.2, y: 0.85, frame: 0 },
    { x: 0.5, y: 0.85, frame: 1 },
    { x: 0.8, y: 0.85, frame: 0 },
  ];

  const flyingBats: FlyingBat[] = [
    { x: 0, y: 0.15, frame: 0, speed: 0.0008, yOffset: 0 },
    { x: 0.3, y: 0.25, frame: 1, speed: 0.0012, yOffset: 0.05 },
    { x: 0.6, y: 0.2, frame: 0, speed: 0.001, yOffset: 0.1 },
  ];

  const floatingGhosts: FloatingGhost[] = [
    { x: 0.15, y: 0.65, frame: 0, bobPhase: 0 },
    { x: 0.75, y: 0.7, frame: 1, bobPhase: 1.5 },
  ];

  const bubbles: Bubble[] = [];
  let lastBubbleTime = 0;

  let witchX = 1.1;
  let witchVisible = false;
  let lastWitchTime = 0;

  let windowFlicker = [true, true, true];
  let lastFlickerTime = 0;

  let pumpkinFlicker = [true, true, true];
  let lastPumpkinFlickerTime = 0;

  let lanternSwing = 0;

  function drawBackground(now: number) {
    const w = bgCanvas.width;
    const h = bgCanvas.height;
    const cellSize = 4;

    bgCtx.clearRect(0, 0, w, h);

    // Sky in 5 hard stepped bands
    const skyColors = ['#1b0f2e', '#1f1032', '#231136', '#27123a', '#2d1442'];
    const bandHeight = h * 0.6;
    for (let i = 0; i < 5; i++) {
      bgCtx.fillStyle = skyColors[i];
      bgCtx.fillRect(0, (i * bandHeight) / 5, w, bandHeight / 5);
    }

    // Ground
    bgCtx.fillStyle = '#120a1a';
    bgCtx.fillRect(0, bandHeight, w, h - bandHeight);

    // Twinkling stars (1 pixel, random flicker)
    bgCtx.fillStyle = '#ffd27a';
    for (let i = 0; i < 50; i++) {
      const sx = (i * 123.456) % w;
      const sy = (i * 234.567) % (bandHeight * 0.8);
      if (Math.sin(now * 0.005 + i) > 0.3) {
        bgCtx.fillRect(sx, sy, cellSize, cellSize);
      }
    }

    // Moon (upper right)
    const moonX = w * 0.8;
    const moonY = h * 0.15;
    const moonR = 40;
    bgCtx.fillStyle = '#ffd27a';
    bgCtx.beginPath();
    bgCtx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    bgCtx.fill();

    // Moon craters
    bgCtx.fillStyle = '#f2b84b';
    bgCtx.fillRect(moonX - 15, moonY - 10, 8, 8);
    bgCtx.fillRect(moonX + 5, moonY + 8, 12, 12);
    bgCtx.fillRect(moonX - 8, moonY + 15, 6, 6);

    // Q5: Ground and hill at 72% of screen height
    const hillY = h * 0.72;
    
    // Q5: Haunted house on left (x 6-30%), roof below bar + 24px
    const houseX = w * 0.06;
    const houseBottom = hillY;
    const houseHeight = 80;
    const houseY = houseBottom - houseHeight;
    bgCtx.fillStyle = '#0e0718';
    bgCtx.fillRect(houseX, houseY, 100, houseHeight);
    bgCtx.fillRect(houseX + 30, houseY - 40, 40, 40);

    // Windows (flicker)
    if (now - lastFlickerTime > 300) {
      windowFlicker = [Math.random() > 0.2, Math.random() > 0.2, Math.random() > 0.2];
      lastFlickerTime = now;
    }
    bgCtx.fillStyle = '#ffb347';
    if (windowFlicker[0]) bgCtx.fillRect(houseX + 15, houseY + 20, 15, 20);
    if (windowFlicker[1]) bgCtx.fillRect(houseX + 45, houseY + 20, 15, 20);
    if (windowFlicker[2]) bgCtx.fillRect(houseX + 70, houseY + 20, 15, 20);

    // Graveyard fence at hill line
    bgCtx.fillStyle = '#0e0718';
    for (let i = 0; i < 15; i++) {
      bgCtx.fillRect(i * (w / 15), hillY, w / 20, h * 0.05);
    }

    // Tombstones
    for (let i = 0; i < 4; i++) {
      const tx = w * (0.15 + i * 0.2);
      const ty = hillY - 48;
      bgCtx.fillRect(tx, ty, 25, 40);
      bgCtx.fillRect(tx + 5, ty - 10, 15, 10);
    }

    // Pumpkins on ground with flickering faces
    if (now - lastPumpkinFlickerTime > 400) {
      pumpkinFlicker = [Math.random() > 0.3, Math.random() > 0.3, Math.random() > 0.3];
      lastPumpkinFlickerTime = now;
    }

    for (let i = 0; i < 3; i++) {
      const px = w * (0.1 + i * 0.4);
      const py = hillY + 10;
      bgCtx.fillStyle = '#ff7a1a';
      bgCtx.fillRect(px, py, 24, 24);
      bgCtx.fillStyle = '#4f6b3a';
      bgCtx.fillRect(px + 8, py - 4, 8, 4);

      if (pumpkinFlicker[i]) {
        bgCtx.fillStyle = '#ffb347';
        bgCtx.fillRect(px + 4, py + 6, 6, 6);
        bgCtx.fillRect(px + 14, py + 6, 6, 6);
        bgCtx.fillRect(px + 8, py + 14, 8, 6);
      }
    }

    // Party lanterns swinging across the top
    lanternSwing = Math.sin(now * 0.002) * 10;
    const lanternColors = ['#ff7a1a', '#8a4dff', '#7dff9a'];
    for (let i = 0; i < 8; i++) {
      const lx = w * (0.1 + i * 0.1);
      const ly = h * 0.08 + (i % 2 === 0 ? lanternSwing : -lanternSwing);
      bgCtx.strokeStyle = '#2a1f3a';
      bgCtx.lineWidth = 2;
      bgCtx.beginPath();
      bgCtx.moveTo(lx, h * 0.02);
      bgCtx.lineTo(lx, ly);
      bgCtx.stroke();

      bgCtx.fillStyle = lanternColors[i % 3];
      bgCtx.fillRect(lx - 8, ly, 16, 20);
    }

    // Dancing skeletons
    if (now % 250 < 125) {
      dancingSkeletons.forEach((s) => {
        s.frame = (s.frame + 1) % 2;
      });
    }
    dancingSkeletons.forEach((s) => {
      drawLoaderSprite(bgCtx, 'skeleton', w * s.x, hillY - 10, s.frame, cellSize);
    });

    // Witch on broom
    if (now - lastWitchTime > 7000) {
      witchVisible = true;
      witchX = -0.1;
      lastWitchTime = now;
    }
    if (witchVisible) {
      witchX += 0.0015;
      if (witchX > 1.1) {
        witchVisible = false;
      }
      drawLoaderSprite(bgCtx, 'witch', w * witchX, moonY - 20, 0, cellSize);
    }

    // Q5: Bats with colors #5d4b74 and #ffc04d eyes
    flyingBats.forEach((bat) => {
      bat.x += bat.speed;
      if (bat.x > 1.1) bat.x = -0.1;
      bat.frame = Math.floor(now / 150) % 2;
      const by = h * (bat.y + Math.sin(now * 0.003 + bat.yOffset * 10) * 0.02);
      
      // Draw bat manually with new colors
      const batX = w * bat.x;
      const batY = by;
      const batSize = cellSize;
      
      // Simple bat shape in #5d4b74 with #ffc04d eyes
      bgCtx.fillStyle = '#5d4b74';
      bgCtx.fillRect(batX - 6 * batSize, batY, 3 * batSize, 2 * batSize);
      bgCtx.fillRect(batX + 3 * batSize, batY, 3 * batSize, 2 * batSize);
      bgCtx.fillRect(batX - 2 * batSize, batY - 1 * batSize, 4 * batSize, 3 * batSize);
      
      // Eyes
      bgCtx.fillStyle = '#ffc04d';
      bgCtx.fillRect(batX - 1 * batSize, batY, batSize, batSize);
      bgCtx.fillRect(batX + 1 * batSize, batY, batSize, batSize);
    });

    // Floating ghosts bobbing behind tombstones
    floatingGhosts.forEach((ghost) => {
      const gy = hillY - 60 + Math.sin(now * 0.002 + ghost.bobPhase) * 10;
      drawLoaderSprite(bgCtx, 'floatingGhost', w * ghost.x, gy, ghost.frame, cellSize);
      ghost.frame = Math.floor(now / 500) % 2;
    });

    // Cauldron with bubbles
    const cauldronX = w * 0.6;
    const cauldronY = hillY - 10;
    drawLoaderSprite(bgCtx, 'cauldron', cauldronX, cauldronY, 0, cellSize);

    // Spawn bubbles
    if (now - lastBubbleTime > 200) {
      bubbles.push({
        x: cauldronX + 20 + Math.random() * 20,
        y: cauldronY + 10,
        age: 0,
        speed: 0.3 + Math.random() * 0.5,
      });
      lastBubbleTime = now;
    }

    // Update and draw bubbles
    bgCtx.fillStyle = '#7dff9a';
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i];
      b.y -= b.speed;
      b.age++;
      if (b.age > 200 || b.y < cauldronY - 50) {
        bubbles.splice(i, 1);
      } else {
        bgCtx.fillRect(b.x, b.y, cellSize, cellSize);
      }
    }
  }

  // Resize canvases
  function resizeCanvases() {
    bgCanvas.width = window.innerWidth;
    bgCanvas.height = window.innerHeight;
    spritesContainer.width = window.innerWidth;
    spritesContainer.height = window.innerHeight;
  }
  resizeCanvases();
  window.addEventListener('resize', resizeCanvases);

  // Text sequence
  const texts = [
    'Loading Hauntify!',
    'The walls are listening...',
    "They know you're here.",
  ];
  let textIndex = 0;
  let textSwapInProgress = false;
  let letterRevealIndex = 0;
  let textSequenceInterval: number | null = null;
  let letterRevealInterval: number | null = null;
  let textFadeTimeout: number | null = null;
  let textCycleTimeout: number | null = null;
  let finished = false;
  const loaderStartTime = performance.now();

  function setTextContent(newText: string, instant = false) {
    if (finished) return;
    if (instant) {
      text.textContent = newText;
      text.classList.remove('haunt-loader-pulse');
      return;
    }

    if (textSwapInProgress) return;
    textSwapInProgress = true;

    // Fade out old text
    if (textFadeTimeout !== null) {
      clearTimeout(textFadeTimeout);
    }

    textFadeTimeout = setTimeout(() => {
      if (finished) return;
      text.textContent = '';
      letterRevealIndex = 0;

      if (letterRevealInterval !== null) {
        clearInterval(letterRevealInterval);
      }

      letterRevealInterval = setInterval(() => {
        if (finished) {
          if (letterRevealInterval !== null) {
            clearInterval(letterRevealInterval);
            letterRevealInterval = null;
          }
          return;
        }
        if (letterRevealIndex < newText.length) {
          text.textContent += newText[letterRevealIndex];
          letterRevealIndex++;
        } else {
          if (letterRevealInterval !== null) {
            clearInterval(letterRevealInterval);
            letterRevealInterval = null;
          }
          textSwapInProgress = false;
        }
      }, 300 / newText.length) as unknown as number;
    }, 200) as unknown as number;
  }

  setTextContent(texts[0], true);

  textCycleTimeout = setTimeout(() => {
    if (finished) return;
    textSequenceInterval = setInterval(() => {
      if (finished) {
        if (textSequenceInterval !== null) {
          clearInterval(textSequenceInterval);
          textSequenceInterval = null;
        }
        return;
      }
      textIndex++;
      if (textIndex >= texts.length) {
        textIndex = 1;
      }
      setTextContent(texts[textIndex]);
    }, 1800) as unknown as number;
  }, 1800) as unknown as number;

  // Progress bar with running skeleton
  let currentProgress = 0;
  let skeletonX = 0;
  let skeletonFrame = 0;
  let skeletonAtEnd = false;

  function updateProgress(p: number) {
    currentProgress = Math.max(0, Math.min(1, p));
    percent.textContent = `${Math.round(currentProgress * 100)}%`;

    if (currentProgress >= 1) {
      skeletonAtEnd = true;
    }
  }

  updateProgress(0);

  // Popping sprites (max 2 at once, only in empty sky)
  const popSprites: PopSprite[] = [];
  let lastPopTime = 0;

  function spawnPopSprite(now: number) {
    if (popSprites.length >= 2) return;

    const id = SPRITE_IDS[Math.floor(Math.random() * SPRITE_IDS.length)];
    const size = getSpriteSize(id);

    // Only in empty sky (top 60%, avoid centre text area)
    const skyHeight = window.innerHeight * 0.6;
    const centreLeft = window.innerWidth * 0.15;
    const centreRight = window.innerWidth * 0.85;
    const centreTop = window.innerHeight * 0.35;
    const centreBottom = window.innerHeight * 0.65;

    let x: number, y: number;
    let attempts = 0;
    do {
      x = Math.random() * (window.innerWidth - size.w);
      y = Math.random() * (skyHeight - size.h);
      attempts++;
    } while (
      attempts < 20 &&
      x >= centreLeft &&
      x <= centreRight - size.w &&
      y >= centreTop &&
      y <= centreBottom - size.h
    );

    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    const ctx = canvas.getContext('2d')!;
    drawSprite(ctx, id, 0, 0, 0);

    const cells: Array<{ x: number; y: number }> = [];
    for (let row = 0; row < size.h / 5; row++) {
      for (let col = 0; col < size.w / 5; col++) {
        cells.push({ x: col * 5, y: row * 5 });
      }
    }

    popSprites.push({
      id,
      x,
      y,
      canvas,
      spawnTime: now,
      stayDuration: 800 + Math.random() * 600,
      frame: 0,
      frameInterval: id === 'bat' ? 150 : 1000,
      lastFrameTime: now,
      cells,
    });

    lastPopTime = now;
  }

  function updatePopSprites(now: number) {
    if (now - lastPopTime > 450 + Math.random() * 250) {
      spawnPopSprite(now);
    }

    spritesCtx.clearRect(0, 0, spritesContainer.width, spritesContainer.height);

    for (let i = popSprites.length - 1; i >= 0; i--) {
      const sprite = popSprites[i];
      const age = now - sprite.spawnTime;

      if (sprite.id === 'bat' && now - sprite.lastFrameTime > sprite.frameInterval) {
        sprite.frame = (sprite.frame + 1) % 2;
        sprite.lastFrameTime = now;
        const ctx = sprite.canvas.getContext('2d')!;
        ctx.clearRect(0, 0, sprite.canvas.width, sprite.canvas.height);
        drawSprite(ctx, sprite.id, 0, 0, sprite.frame);
      }

      let alpha = 1;
      let scale = 1;

      if (age < 180) {
        const t = age / 180;
        const step = Math.floor(t * 4) / 4;
        if (step < 0.5) {
          scale = step * 2 * 1.15;
        } else {
          scale = 1.15 - (step - 0.5) * 2 * 0.15;
        }
      } else if (age < 180 + sprite.stayDuration) {
        scale = 1;
      } else if (age < 180 + sprite.stayDuration + 300) {
        const eraseT = (age - 180 - sprite.stayDuration) / 300;
        const cellsToRemove = Math.floor(eraseT * sprite.cells.length);

        const ctx = sprite.canvas.getContext('2d')!;
        const imgData = ctx.getImageData(0, 0, sprite.canvas.width, sprite.canvas.height);
        const shuffled = [...sprite.cells].sort(() => Math.random() - 0.5);

        for (let j = 0; j < cellsToRemove; j++) {
          const cell = shuffled[j];
          for (let dy = 0; dy < 5; dy++) {
            for (let dx = 0; dx < 5; dx++) {
              const px = cell.x + dx;
              const py = cell.y + dy;
              if (px < sprite.canvas.width && py < sprite.canvas.height) {
                const idx = (py * sprite.canvas.width + px) * 4;
                imgData.data[idx + 3] = 0;
              }
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } else {
        popSprites.splice(i, 1);
        continue;
      }

      spritesCtx.save();
      spritesCtx.globalAlpha = alpha;
      spritesCtx.translate(
        sprite.x + sprite.canvas.width / 2,
        sprite.y + sprite.canvas.height / 2
      );
      spritesCtx.scale(scale, scale);
      spritesCtx.drawImage(
        sprite.canvas,
        -sprite.canvas.width / 2,
        -sprite.canvas.height / 2
      );
      spritesCtx.restore();
    }

    // Draw running skeleton on the bar
    const barRect = bar.getBoundingClientRect();
    if (barRect.width > 0) {
      const targetX = currentProgress * (barRect.width - 24);
      skeletonX += (targetX - skeletonX) * 0.1;

      if (!skeletonAtEnd) {
        skeletonFrame = Math.floor(now / 100) % 4;
        // Dust puffs
        if (skeletonX > 0 && Math.random() > 0.7) {
          spritesCtx.fillStyle = 'rgba(100, 80, 70, 0.5)';
          spritesCtx.fillRect(
            barRect.left + skeletonX - 4,
            barRect.top + barRect.height + 2,
            4,
            4
          );
        }
      } else {
        // Jump and wave at 100%
        skeletonFrame = 1;
      }

      drawLoaderSprite(
        spritesCtx,
        'skeleton',
        barRect.left + skeletonX,
        barRect.top - 32,
        skeletonFrame,
        2
      );
    }
  }

  // Animation loop
  let animationId: number;
  function animate() {
    const now = performance.now();
    drawBackground(now);
    updatePopSprites(now);
    animationId = requestAnimationFrame(animate);
  }
  animate();

  // Public API
  let loadingFinished = false;
  let cameraDenied = false;
  let readyTimerId: number | null = null;

  return {
    setProgress: (p: number) => {
      updateProgress(p);
    },

    setReady: () => {
      const elapsed = performance.now() - loaderStartTime;
      const minShowTime = 3600;

      const doSetReady = () => {
        if (finished) return;
        finished = true;

        if (textSequenceInterval !== null) {
          clearInterval(textSequenceInterval);
          textSequenceInterval = null;
        }
        if (letterRevealInterval !== null) {
          clearInterval(letterRevealInterval);
          letterRevealInterval = null;
        }
        if (textFadeTimeout !== null) {
          clearTimeout(textFadeTimeout);
          textFadeTimeout = null;
        }
        if (textCycleTimeout !== null) {
          clearTimeout(textCycleTimeout);
          textCycleTimeout = null;
        }

        loadingFinished = true;
        updateProgress(1);
        text.textContent = 'Tap to enter';
        text.classList.add('haunt-loader-pulse');
      };

      if (elapsed < minShowTime) {
        readyTimerId = setTimeout(doSetReady, minShowTime - elapsed) as unknown as number;
      } else {
        doSetReady();
      }
    },

    setDenied: () => {
      finished = true;

      if (textSequenceInterval !== null) {
        clearInterval(textSequenceInterval);
        textSequenceInterval = null;
      }
      if (letterRevealInterval !== null) {
        clearInterval(letterRevealInterval);
        letterRevealInterval = null;
      }
      if (textFadeTimeout !== null) {
        clearTimeout(textFadeTimeout);
        textFadeTimeout = null;
      }
      if (textCycleTimeout !== null) {
        clearTimeout(textCycleTimeout);
        textCycleTimeout = null;
      }
      if (readyTimerId !== null) {
        clearTimeout(readyTimerId);
        readyTimerId = null;
      }

      cameraDenied = true;
      barWrap.style.display = 'none';
      text.textContent = 'Hauntify needs your camera. Allow it and reload.';
      text.classList.remove('haunt-loader-pulse');
    },

    hide: () => {
      finished = true;

      cancelAnimationFrame(animationId);

      if (textSequenceInterval !== null) {
        clearInterval(textSequenceInterval);
        textSequenceInterval = null;
      }
      if (letterRevealInterval !== null) {
        clearInterval(letterRevealInterval);
        letterRevealInterval = null;
      }
      if (textFadeTimeout !== null) {
        clearTimeout(textFadeTimeout);
        textFadeTimeout = null;
      }
      if (textCycleTimeout !== null) {
        clearTimeout(textCycleTimeout);
        textCycleTimeout = null;
      }
      if (readyTimerId !== null) {
        clearTimeout(readyTimerId);
        readyTimerId = null;
      }

      window.removeEventListener('resize', resizeCanvases);

      loader.style.transition = 'opacity 500ms';
      loader.style.opacity = '0';
      setTimeout(() => {
        loader.remove();
      }, 500);
    },
  };
}
