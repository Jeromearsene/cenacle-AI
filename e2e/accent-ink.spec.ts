// The text of the pills tinted with the accent (Relaunch, Scheduled), with no Electron and no
// window: that it can be read on every background such a pill can sit on, in both themes.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PALETTE } from '../src/main/state';
import { contrastRatio } from '../src/shared/contrast';
import { expect, test } from './fixtures';

const css = readFileSync(join(__dirname, '../src/renderer/styles.css'), 'utf8');
const palette = (name: string) =>
  css.match(new RegExp(`--palette-${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1] as string;
const ACCENT = css.match(/--color-accent:\s*(#[0-9a-f]{6})/i)?.[1] as string;

const rgb = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
/** `top` painted over `under` with the given opacity, as a #rrggbb. */
function over(top: string, under: string, opacity: number): string {
  const [a, b] = [rgb(top), rgb(under)];
  const mixed = a.map((v, i) => Math.round(v * opacity + (b[i] as number) * (1 - opacity)));
  return `#${mixed.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

// Where the pill can be: the plain surfaces, the header of the other cells (with the wash of
// any usage tone), and the header of the focused cell (the cell's color tinted with any account
// color, as styles.css does).
function backgrounds(theme: 'light' | 'dark'): string[] {
  const surfaces = [palette(`${theme}-bg`), palette(`${theme}-panel`), palette(`${theme}-cell`)];
  const idle = theme === 'light' ? palette('light-panel') : palette('dark-bg');
  const tint =
    Number.parseInt(
      css.match(new RegExp(`--palette-${theme}-head-tint:\\s*(\\d+)%`))?.[1] as string,
      10
    ) / 100;
  const washes = ['ok', 'warn', 'full'].map((tone) =>
    over(palette(`${theme}-quota-${tone}`), idle, 0.1)
  );
  const focused = PALETTE.map((c) => over(c, palette(`${theme}-cell`), tint));
  return [...surfaces, idle, ...washes, ...focused];
}

for (const theme of ['light', 'dark'] as const) {
  test(`the accent ink of the pills reads on every header (${theme} theme, pure logic)`, () => {
    const ink = palette(`${theme}-accent-ink`);
    for (const bg of backgrounds(theme)) {
      // the pill is the accent at 10%, 20% when hovered, over the header
      for (const opacity of [0.1, 0.2]) {
        const pill = over(ACCENT, bg, opacity);
        expect(contrastRatio(ink, pill), `${ink} on ${pill} (header ${bg})`).toBeGreaterThanOrEqual(
          4.5
        );
      }
    }
  });
}
