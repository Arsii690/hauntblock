import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const scenes = {
  home: async (page) => {
    await page.goto(url);
    await page.waitForTimeout(4000);
  },
  
  build: async (page) => {
    await page.goto(url);
    await page.click('text=Build anywhere');
    await page.waitForTimeout(1500);
    
    const positions = [
      { x: 800, y: 400 },
      { x: 900, y: 400 },
      { x: 1000, y: 400 },
      { x: 850, y: 450 },
      { x: 950, y: 450 },
      { x: 900, y: 500 }
    ];
    
    for (const pos of positions) {
      await page.mouse.move(pos.x, pos.y, { steps: 20 });
      await page.waitForTimeout(300);
      await page.mouse.click(pos.x, pos.y);
      await page.waitForTimeout(500);
    }
    
    await page.keyboard.press('2');
    await page.waitForTimeout(800);
    
    await page.mouse.move(850, 400, { steps: 20 });
    await page.waitForTimeout(300);
    await page.mouse.click(850, 400);
    await page.waitForTimeout(500);
    
    await page.keyboard.press('5');
    await page.waitForTimeout(800);
    
    await page.mouse.move(950, 450, { steps: 20 });
    await page.waitForTimeout(300);
    await page.mouse.click(950, 450);
    await page.waitForTimeout(1000);
  },
  
  photo: async (page) => {
    throw new Error('Photo scene stub - to be implemented in phase 2');
  },
  
  filter: async (page) => {
    throw new Error('Filter scene stub - to be implemented in phase 2');
  },
  
  'kiro-specs': async (page) => {
    await page.goto('https://github.com/Arsii690/hauntblock/tree/main/.kiro/specs');
    await page.waitForTimeout(3000);
    
    await page.getByRole('link', { name: 'photo-world' }).first().click();
    await page.waitForTimeout(2000);
    
    await page.getByRole('link', { name: 'tasks.md' }).click();
    await page.waitForTimeout(3000);
    
    const scrollDistance = 300 * 15;
    const scrollSpeed = 300;
    const scrollTime = scrollDistance / scrollSpeed;
    const steps = Math.floor(scrollTime * 30);
    
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, scrollDistance / steps);
      await page.waitForTimeout(33);
    }
    
    await page.waitForTimeout(1000);
  },
  
  'kiro-agents': async (page) => {
    await page.goto('https://github.com/Arsii690/hauntblock/tree/main/.kiro/agents');
    await page.waitForTimeout(3000);
    
    await page.getByRole('link', { name: 'builder.json' }).click();
    await page.waitForTimeout(3000);
    
    await page.waitForTimeout(5000);
  },
  
  'kiro-commits': async (page) => {
    await page.goto('https://github.com/Arsii690/hauntblock/commits/main');
    await page.waitForTimeout(2000);
    
    const scrollDistance = 300 * 10;
    const scrollSpeed = 300;
    const scrollTime = scrollDistance / scrollSpeed;
    const steps = Math.floor(scrollTime * 30);
    
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, scrollDistance / steps);
      await page.waitForTimeout(33);
    }
    
    await page.waitForTimeout(1000);
  },
  
  'kiro-steering': async (page) => {
    await page.goto('https://github.com/Arsii690/hauntblock/tree/main/.kiro/steering');
    await page.waitForTimeout(3000);
    
    await page.getByRole('link', { name: 'original-look.md' }).click();
    await page.waitForTimeout(3000);
    
    await page.waitForTimeout(3000);
  }
};

const sceneName = process.argv[2];
const url = process.argv[3] || 'https://arsii690.github.io/hauntblock/';

if (!sceneName || !scenes[sceneName]) {
  console.error(`Usage: node record.mjs <scene> [url]`);
  console.error(`Available scenes: ${Object.keys(scenes).join(', ')}`);
  process.exit(1);
}

const rawDir = join(__dirname, 'raw');
const outDir = join(__dirname, 'out');
if (!existsSync(rawDir)) mkdirSync(rawDir, { recursive: true });
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1,
  timezoneId: 'Asia/Karachi',
  locale: 'en-US',
  recordVideo: {
    dir: rawDir,
    size: { width: 1920, height: 1080 }
  }
});

const page = await context.newPage();

await page.addInitScript(() => {
  const style = document.createElement('style');
  style.textContent = `
    #playwright-cursor {
      position: fixed;
      width: 22px;
      height: 22px;
      border: 2px solid #4DFFC3;
      border-radius: 50%;
      pointer-events: none;
      z-index: 999999;
      transform: translate(-50%, -50%);
      transition: transform 0.1s ease-out;
    }
    #playwright-cursor.click {
      transform: translate(-50%, -50%) scale(1.4);
    }
  `;
  document.head.appendChild(style);
  
  const cursor = document.createElement('div');
  cursor.id = 'playwright-cursor';
  document.body.appendChild(cursor);
  
  document.addEventListener('mousemove', (e) => {
    cursor.style.left = e.clientX + 'px';
    cursor.style.top = e.clientY + 'px';
  });
  
  document.addEventListener('mousedown', () => {
    cursor.classList.add('click');
    setTimeout(() => cursor.classList.remove('click'), 150);
  });
});

console.log(`Recording scene: ${sceneName}`);
await scenes[sceneName](page);

const videoPath = await page.video().path();
await context.close();
await browser.close();

console.log(`Raw video saved to: ${videoPath}`);

const outputPath = join(outDir, `${sceneName}.mp4`);
console.log(`Converting to MP4 at 30 fps: ${outputPath}`);

execSync(`ffmpeg -i "${videoPath}" -r 30 -c:v libx264 -preset medium -crf 23 -y "${outputPath}"`, {
  stdio: 'inherit'
});

console.log(`Done: ${outputPath}`);
