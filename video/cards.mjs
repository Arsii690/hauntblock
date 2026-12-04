import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const cards = [
  {
    name: 'title',
    html: `
      <div style="
        width: 1920px;
        height: 1080px;
        background: #1C1528;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: ui-rounded, system-ui, sans-serif;
        color: #E6DFD0;
      ">
        <h1 style="
          font-size: 120px;
          margin: 0;
          font-weight: 700;
        ">Hauntblock</h1>
        <p style="
          font-size: 48px;
          margin: 40px 0 0 0;
          color: #4DFFC3;
        ">Build your spooky-cozy world</p>
      </div>
    `
  },
  {
    name: 'end',
    html: `
      <div style="
        width: 1920px;
        height: 1080px;
        background: #1C1528;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        font-family: ui-rounded, system-ui, sans-serif;
        color: #E6DFD0;
      ">
        <h2 style="
          font-size: 72px;
          margin: 0;
          font-weight: 700;
        ">Try it now</h2>
        <p style="
          font-size: 56px;
          margin: 40px 0 0 0;
          color: #FFB547;
        ">arsii690.github.io/hauntblock</p>
        <p style="
          font-size: 36px;
          margin: 60px 0 0 0;
          color: #4DFFC3;
        ">No install. No sign-up. Pure web magic.</p>
      </div>
    `
  }
];

const rawDir = join(process.cwd(), 'raw');
const outDir = join(process.cwd(), 'out');
if (!existsSync(rawDir)) mkdirSync(rawDir, { recursive: true });
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 }
});

for (const card of cards) {
  console.log(`Rendering card: ${card.name}`);
  
  await page.setContent(card.html);
  const pngPath = join(rawDir, `${card.name}.png`);
  await page.screenshot({ path: pngPath, fullPage: false });
  console.log(`  PNG: ${pngPath}`);
  
  const mp4Path = join(outDir, `${card.name}.mp4`);
  execSync(
    `ffmpeg -loop 1 -i "${pngPath}" -c:v libx264 -t 3 -r 30 -pix_fmt yuv420p -y "${mp4Path}"`,
    { stdio: 'inherit' }
  );
  console.log(`  MP4: ${mp4Path}`);
}

await browser.close();
console.log('All cards rendered');
