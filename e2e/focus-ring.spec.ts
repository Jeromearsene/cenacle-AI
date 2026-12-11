// The color of the frame around the focused cell, with no Electron and no window: that it
// stands out from the gutters in both themes, and that the colors it was computed against are
// the ones of the style sheet.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PALETTE } from '../src/main/state';
import { contrastRatio, GRAPHIC_CONTRAST } from '../src/shared/contrast';
import { focusRing, GUTTER, INK } from '../src/shared/focus-ring';
import { expect, test } from './fixtures';

const css = readFileSync(join(__dirname, '../src/renderer/styles.css'), 'utf8');
const palette = (name: string) =>
  css.match(new RegExp(`--palette-${name}:\\s*(#[0-9a-f]{6})`, 'i'))?.[1];

test.describe('frame of the focused cell (pure logic)', () => {
  test('stands out from the gutters in both themes, whatever the account color', () => {
    for (const color of [...PALETTE, '#ffffff', '#000000', '#ece9e1', '#3a3835']) {
      const ring = focusRing(color);
      expect(
        contrastRatio(ring.light, palette('light-line') as string),
        color
      ).toBeGreaterThanOrEqual(GRAPHIC_CONTRAST);
      expect(
        contrastRatio(ring.dark, palette('dark-line') as string),
        color
      ).toBeGreaterThanOrEqual(GRAPHIC_CONTRAST);
    }
  });

  test('keeps the hue of the palette colors in the dark theme', () => {
    for (const color of PALETTE) expect(focusRing(color).dark, color).toBe(color);
  });

  test('is computed against the gutter and the ink of the style sheet', () => {
    // if the constants of focus-ring.ts drift from styles.css, the contrast it guarantees is
    // against the wrong colors
    expect(GUTTER.light).toBe(palette('light-line'));
    expect(INK.light).toBe(palette('light-ink'));
    expect(GUTTER.dark).toBe(palette('dark-line'));
    expect(INK.dark).toBe(palette('dark-ink'));
  });
});
