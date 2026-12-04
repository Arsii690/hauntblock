// HauntBlock · palette guard · arsii
// Every 6-digit hex colour in src/ and index.html must be one of the 24 palette colours.
// The palette is read from the art direction steering file, so the steering stays the source of truth.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const steering = readFileSync(join(root, '.kiro/steering/art-direction.md'), 'utf8');
const palette = new Set([...steering.matchAll(/#[0-9A-Fa-f]{6}\b/g)].map((m) => m[0].toUpperCase()));
if (palette.size !== 24) {
  console.error(`palette guard: expected 24 colours in art-direction.md, found ${palette.size}`);
  process.exit(1);
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* files(p);
    else if (/\.(js|css|html)$/.test(name)) yield p;
  }
}

const bad = [];
for (const file of [join(root, 'index.html'), ...files(join(root, 'src'))]) {
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/#[0-9A-Fa-f]{6}\b/g)) {
      if (!palette.has(m[0].toUpperCase())) bad.push(`${relative(root, file)}:${i + 1}  ${m[0]}`);
    }
  });
}

if (bad.length) {
  console.error('palette guard: colours outside the 24-colour palette:\n  ' + bad.join('\n  '));
  process.exit(1);
}
console.log(`palette guard: ok (${palette.size} colours)`);
