// Draws the sharing images of the website (link previews: 1200 × 630 px, the size every network
// expects): site/assets/og-en.png and site/assets/og-fr.png.
//
//   yarn site:og
//
// The card is plain HTML rendered by Chromium (Playwright). The first time:
// `npx playwright install chromium`. Run `yarn site:images` first: the card shows the grid capture.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { messages } from '../../site/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ASSETS = path.join(ROOT, 'site/assets');

function card(lang) {
  const m = messages[lang];
  const file = path.join(ASSETS, `${lang === 'fr' ? 'fr-' : ''}grid-1280.webp`);
  const shot = `data:image/webp;base64,${fs.readFileSync(file).toString('base64')}`;
  return `<!doctype html>
<html lang="${lang}"><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; overflow: hidden; position: relative;
    background: #f5f4ee; color: #2b2a27;
    font-family: Inter, ui-sans-serif, system-ui, sans-serif;
  }
  .text { position: absolute; left: 72px; top: 76px; width: 520px; }
  .brand { display: flex; align-items: center; gap: 14px; font-size: 40px; font-weight: 700; letter-spacing: -0.02em; }
  .dots { display: flex; gap: 5px; }
  .dots i { width: 16px; height: 16px; border-radius: 50%; }
  h1 { margin-top: 56px; font-size: 56px; line-height: 1.06; letter-spacing: -0.03em; }
  h1 span { display: block; }
  h1 span + span { color: #8a3d1f; }
  p { margin-top: 32px; font-size: 22px; line-height: 1.4; color: #5f5c52; }
  .shot {
    position: absolute; left: 610px; top: 120px; width: 760px; border-radius: 16px;
    box-shadow: 0 24px 60px rgba(43, 42, 39, 0.28); border: 1px solid #d6d3c6;
  }
</style>
<div class="text">
  <div class="brand"><span class="dots"><i style="background:#d97757"></i><i style="background:#6a9bcc"></i><i style="background:#788c5d"></i></span>Cénacle</div>
  <h1><span>${m.h1a}</span><span>${m.h1b}</span></h1>
  <p>${m.badge}</p>
</div>
<img class="shot" src="${shot}">`;
}

const browser = await chromium.launch();
try {
  for (const lang of ['en', 'fr']) {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(card(lang));
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => document.querySelector('img')?.complete);
    const file = path.join(ASSETS, `og-${lang}.png`);
    fs.writeFileSync(file, await page.screenshot({ type: 'png' }));
    console.log(`${path.relative(ROOT, file)}`);
    await page.close();
  }
} finally {
  await browser.close();
}
