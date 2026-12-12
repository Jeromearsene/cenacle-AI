import { ensureContrast } from './contrast';

/** The two themes' gutter (the line between cells) and ink, as in src/renderer/styles.css
 * (`--palette-*-line` and `--palette-*-ink`; e2e/focus-ring.spec.ts checks they still agree). */
export const GUTTER = { light: '#d6d3c6', dark: '#3a3835' };
export const INK = { light: '#2b2a27', dark: '#ece9e1' };

/**
 * The color of the frame around the focused cell, for each theme. The frame is a graphic that has
 * to stand out from the gutters around it (3:1): the account color is darkened in the light theme,
 * where most of the palette is too close to the gutter, and kept as it is in the dark one unless
 * a custom color needs it lighter.
 */
export function focusRing(color: string): { light: string; dark: string } {
  return {
    light: ensureContrast(color, GUTTER.light, INK.light),
    dark: ensureContrast(color, GUTTER.dark, INK.dark),
  };
}
