import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const cards = [
  {
    name: 'title',
    duration: 3,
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
        ">Your world, stitched into blocks.</p>
      </div>
    `
  },
  {
    name: 'property-test',
    duration: 5,
    html: `
      <div style="
        width: 1920px;
        height: 1080px;
        background: #1C1528;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 100px;
        box-sizing: border-box;
        font-family: ui-rounded, system-ui, sans-serif;
        color: #E6DFD0;
      ">
        <h2 style="
          font-size: 64px;
          margin: 0 0 60px 0;
          font-weight: 700;
          color: #FFB547;
        ">A property test caught a real bug</h2>
        <pre style="
          font-family: ui-monospace, monospace;
          font-size: 28px;
          background: #0E0B16;
          color: #4DFFC3;
          padding: 40px 60px;
          border-radius: 8px;
          margin: 0;
          line-height: 1.6;
          border: 2px solid #4DFFC3;
        ">FAIL tests/core/raycast.test.ts &gt; raycast &gt; P6: raycastBlocks matches brute-force for random data
Error: Property failed after 4 tests
Counterexample: [[[0,0,-1]],-0.401,-0.0010000000000000002,0.0010000000000000002,0,0,-1,1.0000000000000004,false,false,false]</pre>
      </div>
    `
  },
  {
    name: 'end',
    duration: 5,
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
          margin: 0 0 50px 0;
          font-weight: 700;
        ">Try it now</h2>
        <p style="
          font-size: 56px;
          margin: 0 0 80px 0;
          color: #FFB547;
        ">arsii690.github.io/hauntblock</p>
        <p style="
          font-size: 48px;
          margin: 0 0 20px 0;
          color: #7A6E93;
        ">github.com/Arsii690/hauntblock</p>
        <div style="
          margin-top: 100px;
          display: flex;
          gap: 80px;
          font-size: 32px;
          color: #A69FB8;
        ">
          <div>Built with Kiro</div>
          <div>Voice: ElevenLabs</div>
        </div>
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
  
  const duration = card.duration || 3;
  const mp4Path = join(outDir, `${card.name}.mp4`);
  execSync(
    `ffmpeg -loop 1 -i "${pngPath}" -c:v libx264 -t ${duration} -r 30 -pix_fmt yuv420p -y "${mp4Path}"`,
    { stdio: 'inherit' }
  );
  console.log(`  MP4: ${mp4Path}`);
}

await browser.close();
console.log('All cards rendered');
