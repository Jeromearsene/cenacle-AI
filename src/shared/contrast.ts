// Contrast maths (WCAG 2.x), pure: no DOM, no Electron. An account's color is any `#rrggbb` the
// user (or the palette) picked, so whether it is readable against a background cannot be decided
// by a table: it is computed.

/** WCAG's minimum contrast for graphical objects such as a frame or an icon (non-text). */
export const GRAPHIC_CONTRAST = 3;

type Rgb = readonly [number, number, number];

const HEX_RE = /^#[0-9a-f]{6}$/i;

function parseHex(hex: string): Rgb | null {
  if (!HEX_RE.test(hex)) return null;
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function toHex([r, g, b]: Rgb): string {
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/** The relative luminance of an sRGB color, from 0 (black) to 1 (white). */
function luminance([r, g, b]: Rgb): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * The contrast ratio between two `#rrggbb` colors, from 1 (identical) to 21 (black on white).
 * Returns 1 when one of them is not a valid color, the lowest value, so nothing passes by mistake.
 */
export function contrastRatio(a: string, b: string): number {
  const ca = parseHex(a);
  const cb = parseHex(b);
  if (!ca || !cb) return 1;
  const [hi, lo] = [luminance(ca), luminance(cb)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** `color` with `amount` (0 to 1) of `toward` mixed in, like CSS `color-mix(in srgb, …)`. */
function mixToward(color: Rgb, toward: Rgb, amount: number): Rgb {
  const channel = (i: 0 | 1 | 2) => Math.round(color[i] * (1 - amount) + toward[i] * amount);
  return [channel(0), channel(1), channel(2)];
}

/**
 * `color`, moved toward `toward` as little as possible (1% steps) until its contrast against
 * `background` reaches `min`. A color that already passes comes back unchanged, so the hue the
 * user picked is only touched when it has to be. When even `toward` does not reach `min`, the
 * closest it can get (`toward` itself) is returned. An invalid `color` is returned as is.
 *
 * Typical use: the frame of the focused cell has to stand out from the gutters around it, in the
 * light theme by darkening (`toward` = the ink), in the dark one by lightening if needed.
 */
export function ensureContrast(
  color: string,
  background: string,
  toward: string,
  min = GRAPHIC_CONTRAST
): string {
  const from = parseHex(color);
  const target = parseHex(toward);
  if (!from || !target || !parseHex(background)) return color;
  if (contrastRatio(color, background) >= min) return color;
  for (let percent = 1; percent <= 100; percent++) {
    const mixed = toHex(mixToward(from, target, percent / 100));
    if (contrastRatio(mixed, background) >= min) return mixed;
  }
  return toHex(target);
}
