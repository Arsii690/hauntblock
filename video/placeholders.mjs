import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';

const placeholders = [
  { name: 'phone-01', duration: 10, text: 'Phone Scene 1\nTransformation' },
  { name: 'phone-02', duration: 5, text: 'Phone Scene 2\nHome Screen' },
  { name: 'phone-03', duration: 20, text: 'Phone Scene 3\nLive Filter' },
  { name: 'phone-04', duration: 15, text: 'Phone Scene 4\nCapture' },
  { name: 'phone-05', duration: 20, text: 'Phone Scene 5\nWalking' },
  { name: 'phone-06', duration: 15, text: 'Phone Scene 6\nBuilding' },
  { name: 'phone-07', duration: 5, text: 'Phone Scene 7\nShy Ghost' },
  { name: 'kiro-depth', duration: 25, text: 'Kiro Scene\nDepth Explanation' },
  { name: 'phone-11', duration: 10, text: 'Phone Scene 11\nEnd with Ghost' }
];

const rawDir = join(process.cwd(), 'raw');
const outDir = join(process.cwd(), 'out');
if (!existsSync(rawDir)) mkdirSync(rawDir, { recursive: true });
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 }
});

for (const placeholder of placeholders) {
  console.log(`Rendering placeholder: ${placeholder.name}`);
  
  const html = `
    <div style="
      width: 1920px;
      height: 1080px;
      background: #2B2140;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: ui-rounded, system-ui, sans-serif;
      color: #E6DFD0;
    ">
      <div style="
        font-size: 72px;
        text-align: center;
        line-height: 1.4;
        white-space: pre-line;
      ">${placeholder.text}</div>
    </div>
  `;
  
  await page.setContent(html);
  const pngPath = join(rawDir, `${placeholder.name}.png`);
  await page.screenshot({ path: pngPath, fullPage: false });
  
  const duration = placeholder.duration;
  const mp4Path = join(outDir, `${placeholder.name}.mp4`);
  execSync(
    `ffmpeg -loop 1 -i "${pngPath}" -c:v libx264 -t ${duration} -r 30 -pix_fmt yuv420p -y "${mp4Path}"`,
    { stdio: 'inherit' }
  );
  console.log(`  ${mp4Path}`);
}

await browser.close();
console.log('All placeholders rendered');
