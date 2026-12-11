// Turns the screenshots of docs/images into the lighter WebP images used by the website.
//
//   yarn site:images
//
// Every PNG becomes two WebP files in site/assets: full size (2560 px) and half size
// (name-1280.webp), so that phones download the small one (see srcset in site/index.html).
// Needs ImageMagick (`magick`, or `convert` on older installs). Run it after `yarn screenshots`.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SOURCE = path.join(ROOT, 'docs/images');
const TARGET = path.join(ROOT, 'site/assets');
const QUALITY = '82';

function findConverter() {
  for (const command of ['magick', 'convert']) {
    try {
      execFileSync(command, ['-version'], { stdio: 'ignore' });
      return command;
    } catch {
      // Try the next name.
    }
  }
  throw new Error('ImageMagick is required (https://imagemagick.org): `magick` was not found.');
}

const converter = findConverter();
fs.mkdirSync(TARGET, { recursive: true });

for (const file of fs.readdirSync(SOURCE).filter((name) => name.endsWith('.png'))) {
  const name = path.basename(file, '.png');
  const source = path.join(SOURCE, file);
  const common = ['-quality', QUALITY, '-define', 'webp:method=6'];
  execFileSync(converter, [source, ...common, path.join(TARGET, `${name}.webp`)]);
  execFileSync(converter, [
    source,
    '-resize',
    '1280x',
    ...common,
    path.join(TARGET, `${name}-1280.webp`),
  ]);
  const full = fs.statSync(path.join(TARGET, `${name}.webp`)).size;
  const half = fs.statSync(path.join(TARGET, `${name}-1280.webp`)).size;
  console.log(`${name}: ${Math.round(full / 1024)} kB, ${Math.round(half / 1024)} kB (1280 px)`);
}
