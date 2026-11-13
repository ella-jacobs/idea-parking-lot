/**
 * color.js — car colors: parsing a `color:` value, shading a body color for
 * the roof and trunk, and picking a stable color when none is given.
 *
 * Role: pure helpers for the ideas parser and the car art. No DOM, no state;
 * tested in tests/color.test.js.
 */

import { FALLBACK_COLORS } from './config.js';

const HEX6 = /^#([0-9a-f]{6})$/i;
const HEX3 = /^#([0-9a-f]{3})$/i;

/**
 * Turn a `#RGB` or `#RRGGBB` string into uppercase `#RRGGBB`.
 *
 * Only hex is accepted, on purpose: the value ends up in an SVG `fill`
 * attribute, and a strict format means nothing else can ride along.
 *
 * @param {unknown} value  e.g. "#e8609a", " #abc "
 * @returns {string|null}  "#E8609A", or null if it isn't a hex color
 */
export function normalizeColor(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const six = HEX6.exec(text);
  if (six) return `#${six[1].toUpperCase()}`;
  const three = HEX3.exec(text);
  if (three) {
    const [r, g, b] = three[1].toUpperCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

/**
 * Darken (positive amount) or lighten (negative amount) a color, using the
 * original page's formula so the cars keep their exact shading: darkening
 * scales each channel by (1 - amount); lightening moves it toward 255.
 *
 * @param {string} hex     "#RRGGBB" or "#RGB"
 * @param {number} amount  -1..1; 0.35 is the roof/trunk, 0.55 the roof seam
 * @returns {string} CSS "rgb(r,g,b)"
 * @throws {TypeError} if hex isn't a hex color
 */
export function shade(hex, amount) {
  const normalized = normalizeColor(hex);
  if (!normalized) throw new TypeError(`not a hex color: ${String(hex)}`);
  const channel = (start) => parseInt(normalized.slice(start, start + 2), 16);
  const apply = (c) => {
    if (amount >= 0) return Math.max(0, Math.floor(c * (1 - amount)));
    return Math.min(255, Math.floor(c + (255 - c) * -amount));
  };
  return `rgb(${apply(channel(1))},${apply(channel(3))},${apply(channel(5))})`;
}

/**
 * A palette color chosen by hashing `key` (the idea's plate), so an idea
 * without a color keeps the same one every time the page loads, and
 * reordering ideas.md doesn't repaint the lot.
 *
 * @param {string} key  any string; usually the plate
 * @param {ReadonlyArray<string>} [palette]
 * @returns {string} one of the palette colors
 * @throws {RangeError} if the palette is empty
 */
export function fallbackColor(key, palette = FALLBACK_COLORS) {
  if (palette.length === 0) throw new RangeError('fallback palette is empty');
  // djb2 string hash, kept to 32 bits; any stable spread would do.
  let hash = 5381;
  for (const ch of String(key)) hash = ((hash * 33) ^ ch.codePointAt(0)) >>> 0;
  return palette[hash % palette.length];
}
