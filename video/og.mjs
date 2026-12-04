import { chromium } from 'playwright';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const url = 'https://arsii690.github.io/hauntblock/';
const outputPath = join(__dirname, '..', 'public', 'og.png');

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1200, height: 630 },
  deviceScaleFactor: 1
});

console.log(`Opening ${url}...`);
await page.goto(url);

console.log('Waiting 3 seconds for home screen...');
await page.waitForTimeout(3000);

console.log(`Saving screenshot to ${outputPath}...`);
await page.screenshot({ path: outputPath });

await browser.close();

console.log(`Done: ${outputPath}`);
