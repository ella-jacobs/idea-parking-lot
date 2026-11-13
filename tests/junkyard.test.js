/**
 * junkyard.test.js — the ordered list of junked idea ids: adding, bringing
 * back, drag-to-reorder (same result as the original's splice), ids that are
 * no longer in ideas.md (E13), and reading saved data, good or bad (E12).
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Junkyard } from '../js/junkyard.js';

test('starts empty; add puts an id at the end', () => {
  const yard = new Junkyard();
  assert.deepEqual(yard.ids(), []);
  assert.equal(yard.add('A'), true);
  assert.equal(yard.add('B'), true);
  assert.deepEqual(yard.ids(), ['A', 'B']);
  assert.equal(yard.has('A'), true);
  assert.equal(yard.has('Z'), false);
});

test('adding an id that is already junked changes nothing', () => {
  const yard = new Junkyard(['A', 'B']);
  assert.equal(yard.add('A'), false);
  assert.deepEqual(yard.ids(), ['A', 'B']);
});

test('remove takes an id out and keeps the rest in order', () => {
  const yard = new Junkyard(['A', 'B', 'C']);
  assert.equal(yard.remove('B'), true);
  assert.deepEqual(yard.ids(), ['A', 'C']);
  assert.equal(yard.remove('B'), false);
});

test('the constructor drops duplicates and non-string ids', () => {
  assert.deepEqual(new Junkyard(['A', 'A', 3, null, 'B', '']).ids(), ['A', 'B']);
});

test('ids() is a copy, so callers cannot change the junkyard by accident', () => {
  const yard = new Junkyard(['A']);
  yard.ids().push('B');
  assert.deepEqual(yard.ids(), ['A']);
});

test('move down: the dragged row takes the target row\'s place (original splice)', () => {
  const yard = new Junkyard(['A', 'B', 'C', 'D']);
  assert.equal(yard.move('A', 'C'), true);
  assert.deepEqual(yard.ids(), ['B', 'C', 'A', 'D']);
});

test('move up: the dragged row lands just before the target', () => {
  const yard = new Junkyard(['A', 'B', 'C', 'D']);
  assert.equal(yard.move('D', 'B'), true);
  assert.deepEqual(yard.ids(), ['A', 'D', 'B', 'C']);
});

test('move onto itself or an unknown id does nothing', () => {
  const yard = new Junkyard(['A', 'B']);
  assert.equal(yard.move('A', 'A'), false);
  assert.equal(yard.move('A', 'Z'), false);
  assert.equal(yard.move('Z', 'A'), false);
  assert.deepEqual(yard.ids(), ['A', 'B']);
});

test('E13: visible() lists only ids still in ideas.md, in junkyard order', () => {
  const yard = new Junkyard(['GONE', 'B', 'A']);
  assert.deepEqual(yard.visible(new Set(['A', 'B', 'C'])), ['B', 'A']);
  assert.deepEqual(yard.visible(['A']), ['A']);
});

test('E13: ids not in the file are kept, so they come back junked if the idea returns', () => {
  const yard = new Junkyard(['GONE', 'B']);
  yard.visible(['B']);
  assert.deepEqual(yard.ids(), ['GONE', 'B']);
});

test('E13: reordering visible rows works around hidden ids', () => {
  const yard = new Junkyard(['A', 'GONE', 'B', 'C']);
  yard.move('C', 'A');
  assert.deepEqual(yard.visible(['A', 'B', 'C']), ['C', 'A', 'B']);
  yard.move('A', 'B');
  assert.deepEqual(yard.visible(['A', 'B', 'C']), ['C', 'B', 'A']);
});

test('toJSON / fromJSON round trip', () => {
  const yard = new Junkyard(['B', 'A']);
  const { junkyard, problem } = Junkyard.fromJSON(JSON.stringify(yard));
  assert.equal(problem, null);
  assert.deepEqual(junkyard.ids(), ['B', 'A']);
});

test('toJSON writes a version number for future format changes', () => {
  assert.deepEqual(new Junkyard(['A']).toJSON(), { version: 1, order: ['A'] });
});

test('fromJSON: nothing saved yet is an empty junkyard, not a problem', () => {
  for (const raw of [null, undefined, '']) {
    const { junkyard, problem } = Junkyard.fromJSON(raw);
    assert.deepEqual(junkyard.ids(), []);
    assert.equal(problem, null);
  }
});

test('E12: unreadable JSON is an empty junkyard and a "corrupt" problem', () => {
  for (const raw of ['{not json', 'undefined', '"just a string"', '42', 'null', '{"order": "A"}']) {
    const { junkyard, problem } = Junkyard.fromJSON(raw);
    assert.deepEqual(junkyard.ids(), [], raw);
    assert.equal(problem, 'corrupt', raw);
  }
});

test('E12: bad entries are dropped and good ones kept, flagged as "corrupt"', () => {
  const { junkyard, problem } = Junkyard.fromJSON('{"version":1,"order":["A",7,null,"A",{"x":1},"B"]}');
  assert.deepEqual(junkyard.ids(), ['A', 'B']);
  assert.equal(problem, 'corrupt');
});

test('fromJSON accepts a bare array of ids too', () => {
  const { junkyard, problem } = Junkyard.fromJSON('["A","B"]');
  assert.deepEqual(junkyard.ids(), ['A', 'B']);
  assert.equal(problem, null);
});
