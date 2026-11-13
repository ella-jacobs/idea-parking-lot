/**
 * art.test.js — the car and lot drawings, which art.js returns as plain
 * shape descriptions. These pin the original drawing (coordinates, colors,
 * counts) and check that idea text only ever appears as a text node.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { plateFontSize, carShapes, lotShapes } from '../js/art.js';
import { shade } from '../js/color.js';
import { lotLayout } from '../js/geometry.js';
import { LOT_HEIGHT, PLATE_TEXT_WIDTH } from '../js/config.js';

/** Every shape in a tree, depth first. */
function flatten(shapes) {
  return shapes.flatMap((s) => [s, ...flatten(s.children ?? [])]);
}

test('plateFontSize: the original three sizes for plates up to 7 characters', () => {
  assert.equal(plateFontSize(4), 4.5);
  assert.equal(plateFontSize(5), 4.5);
  assert.equal(plateFontSize(6), 3.8);
  assert.equal(plateFontSize(7), 3.2);
});

test('plateFontSize: any length fits the plate (monospace font, 1em per letter)', () => {
  for (let len = 1; len <= 40; len++) {
    assert.ok(len * plateFontSize(len) <= PLATE_TEXT_WIDTH, `length ${len}`);
  }
});

test('plateFontSize: zero or nonsense lengths fall back to the largest size', () => {
  assert.equal(plateFontSize(0), 4.5);
  assert.equal(plateFontSize(NaN), 4.5);
});

test('carShapes: four wheels, then the body in the idea color', () => {
  const shapes = carShapes('#3AAA6A', 'PLANTS');
  const wheels = shapes.slice(0, 4);
  assert.deepEqual(wheels.map((w) => [w.attrs.x, w.attrs.y]), [[0, 14], [44, 14], [0, 52], [44, 52]]);
  for (const w of wheels) assert.equal(w.attrs.fill, '#0a0a0a');
  const body = shapes[4];
  assert.equal(body.attrs.class, 'car-body');
  assert.equal(body.attrs.fill, '#3AAA6A');
  assert.deepEqual([body.attrs.x, body.attrs.y, body.attrs.width, body.attrs.height], [4, 8, 42, 64]);
});

test('carShapes: roof and trunk use the original 35% and 55% shades', () => {
  const fills = carShapes('#E8609A', 'RECIPE').map((s) => s.attrs.fill);
  assert.ok(fills.includes(shade('#E8609A', 0.35)));
  assert.ok(fills.includes(shade('#E8609A', 0.55)));
});

test('carShapes: the plate is a text node, sized by length, centered on the plate', () => {
  const text = carShapes('#005CA9', 'BOOKS').find((s) => s.tag === 'text');
  assert.equal(text.text, 'BOOKS');
  assert.equal(text.attrs['font-size'], 4.5);
  assert.equal(text.attrs.x, 25);
  assert.equal(text.attrs['text-anchor'], 'middle');
});

test('carShapes: markup in a plate stays text, never attributes or tags', () => {
  const shapes = carShapes('#005CA9', '<b>HI</b>');
  assert.equal(shapes.find((s) => s.tag === 'text').text, '<b>HI</b>');
  for (const s of shapes) {
    for (const value of Object.values(s.attrs)) assert.ok(!String(value).includes('<'));
  }
});

test('carShapes: an invalid color is refused rather than drawn', () => {
  assert.throws(() => carShapes('red', 'X'), TypeError);
});

test('lotShapes: asphalt covers the whole lot', () => {
  const layout = lotLayout(6);
  const [asphalt] = lotShapes(layout);
  assert.deepEqual([asphalt.attrs.width, asphalt.attrs.height, asphalt.attrs.fill], [560, LOT_HEIGHT, '#2a2a2a']);
});

test('lotShapes: one stall line per column edge in each row, plus a curb-side line', () => {
  const layout = lotLayout(6);
  const lines = flatten(lotShapes(layout)).filter((s) => s.tag === 'line');
  assert.equal(lines.length, 2 * (6 + 1 + 1));
  const closers = lines.filter((l) => l.attrs.y1 === l.attrs.y2);
  assert.deepEqual(closers.map((l) => [l.attrs.x1, l.attrs.x2, l.attrs.y1]), [[40, 520, 20], [40, 520, 300]]);
});

test('lotShapes: the aisle has a dash every 32 units between the stall edges', () => {
  const dashes = flatten(lotShapes(lotLayout(6))).filter((s) => s.tag === 'rect' && s.attrs.y === 159);
  assert.equal(dashes.length, 15);
  assert.equal(dashes[0].attrs.x, 40);
  assert.ok(dashes.at(-1).attrs.x + 16 <= 520);
});

test('lotShapes: curb stripes run the full width, the last one clipped at the edge', () => {
  const layout = lotLayout(6);
  const stripes = flatten(lotShapes(layout)).filter((s) => s.tag === 'polygon' && /,0 |,306 /.test(s.attrs.points));
  const perCurb = Math.ceil(layout.width / 24);
  assert.equal(stripes.length, 2 * perCurb);
  for (const p of stripes) {
    for (const pair of p.attrs.points.split(' ')) assert.ok(Number(pair.split(',')[0]) <= layout.width);
  }
});

test('lotShapes: IN sign on the left, OUT sign 32 units in from the right edge', () => {
  const layout = lotLayout(7);
  const texts = flatten(lotShapes(layout)).filter((s) => s.tag === 'text');
  assert.deepEqual(texts.map((t) => [t.text, t.attrs.x]), [['IN', 19], ['OUT', layout.width - 19]]);
  const outSign = flatten(lotShapes(layout)).find((s) => s.tag === 'rect' && s.attrs.fill === '#E3001B');
  assert.equal(outSign.attrs.x, layout.width - 32);
});

test('lotShapes: speckles past the lot edge are left out', () => {
  const layout = lotLayout(1);
  const speckles = flatten(lotShapes(layout)).filter((s) => s.tag === 'rect' && s.attrs.width === 2);
  assert.ok(speckles.length > 0);
  for (const s of speckles) assert.ok(s.attrs.x < layout.width);
});
