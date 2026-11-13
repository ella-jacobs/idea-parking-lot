/**
 * color.test.js — hex parsing, the original's shade() math, and the
 * deterministic fallback color for ideas without a valid `color:` line.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { normalizeColor, shade, fallbackColor } from '../js/color.js';
import { FALLBACK_COLORS } from '../js/config.js';

test('normalizeColor: six-digit hex is uppercased', () => {
  assert.equal(normalizeColor('#e8609a'), '#E8609A');
  assert.equal(normalizeColor('#3AAA6A'), '#3AAA6A');
});

test('normalizeColor: three-digit hex is expanded', () => {
  assert.equal(normalizeColor('#abc'), '#AABBCC');
});

test('normalizeColor: surrounding spaces are ignored', () => {
  assert.equal(normalizeColor('  #005ca9 '), '#005CA9');
});

test('normalizeColor: anything else is rejected with null', () => {
  for (const bad of ['', 'red', '005CA9', '#12345', '#1234567', '#GGGGGG', 'rgb(1,2,3)',
    '#fff" onload="x', null, undefined, 42]) {
    assert.equal(normalizeColor(bad), null, `input ${String(bad)}`);
  }
});

test('shade: positive amounts darken by that fraction (original formula)', () => {
  assert.equal(shade('#E8609A', 0.35), 'rgb(150,62,100)');
  assert.equal(shade('#FFFFFF', 0.35), 'rgb(165,165,165)');
  assert.equal(shade('#E8609A', 0), 'rgb(232,96,154)');
});

test('shade: negative amounts lighten toward white', () => {
  assert.equal(shade('#000000', -0.5), 'rgb(127,127,127)');
  assert.equal(shade('#000000', -1), 'rgb(255,255,255)');
});

test('shade: accepts three-digit hex too', () => {
  assert.equal(shade('#fff', 0.35), 'rgb(165,165,165)');
});

test('shade: an invalid color throws instead of returning NaN', () => {
  assert.throws(() => shade('tomato', 0.35), TypeError);
});

test('fallbackColor: same key always gives the same palette color', () => {
  const first = fallbackColor('RECIPE');
  for (let i = 0; i < 5; i++) assert.equal(fallbackColor('RECIPE'), first);
  assert.ok(FALLBACK_COLORS.includes(first));
});

test('fallbackColor: different keys spread across the palette', () => {
  const keys = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N'];
  const used = new Set(keys.map((k) => fallbackColor(k)));
  assert.ok(used.size >= 5, `only ${used.size} colors used`);
});

test('fallbackColor: empty key still returns a palette color', () => {
  assert.ok(FALLBACK_COLORS.includes(fallbackColor('')));
});

test('fallbackColor: an empty palette is a programming error', () => {
  assert.throws(() => fallbackColor('X', []), RangeError);
});
