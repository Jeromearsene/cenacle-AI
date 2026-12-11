// The contrast maths behind the frame of the focused cell, with no Electron and no window: the
// ratios themselves, and that every color of the account palette ends up readable against the
// gutters of both themes.

import { PALETTE } from '../src/main/state';
import { contrastRatio, ensureContrast, GRAPHIC_CONTRAST } from '../src/shared/contrast';
import { expect, test } from './fixtures';

// The gutters and the inks of src/renderer/styles.css (--palette-*-line and --palette-*-ink).
const LIGHT = { gutter: '#d6d3c6', ink: '#2b2a27' };
const DARK = { gutter: '#3a3835', ink: '#ece9e1' };

test.describe('contrast ratio (pure logic)', () => {
  test('matches the WCAG reference values', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#d97757', '#d97757')).toBe(1);
    // the same pair as the WCAG documentation's "#777 on white" example
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 2);
  });

  test('is 1 for something that is not a #rrggbb color', () => {
    expect(contrastRatio('red', '#ffffff')).toBe(1);
    expect(contrastRatio('#fff', '#000000')).toBe(1);
  });
});

test.describe('ensureContrast (pure logic)', () => {
  test('leaves a color that already passes untouched', () => {
    expect(ensureContrast('#2b2a27', LIGHT.gutter, LIGHT.ink)).toBe('#2b2a27');
  });

  test('darkens every palette color to 3:1 against the light gutter, and no more than needed', () => {
    for (const color of PALETTE) {
      const ring = ensureContrast(color, LIGHT.gutter, LIGHT.ink);
      expect(contrastRatio(ring, LIGHT.gutter), color).toBeGreaterThanOrEqual(GRAPHIC_CONTRAST);
      // one 1% step lighter would not pass: the color is not darkened for nothing
      expect(contrastRatio(ring, LIGHT.gutter), color).toBeLessThan(GRAPHIC_CONTRAST + 0.15);
    }
  });

  test('keeps the palette as is in the dark theme, where it already stands out', () => {
    for (const color of PALETTE) {
      expect(ensureContrast(color, DARK.gutter, DARK.ink), color).toBe(color);
    }
  });

  test('lightens a color that is too dark for the dark theme', () => {
    const ring = ensureContrast('#3a3a3a', DARK.gutter, DARK.ink);
    expect(ring).not.toBe('#3a3a3a');
    expect(contrastRatio(ring, DARK.gutter)).toBeGreaterThanOrEqual(GRAPHIC_CONTRAST);
  });

  test('gives the target back when nothing in between is enough', () => {
    expect(ensureContrast('#d97757', LIGHT.gutter, LIGHT.ink, 25)).toBe(LIGHT.ink);
  });

  test('returns an invalid color as it came', () => {
    expect(ensureContrast('tomato', LIGHT.gutter, LIGHT.ink)).toBe('tomato');
  });
});
