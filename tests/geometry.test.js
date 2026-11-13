/**
 * geometry.test.js — lot size, column positions, row lookup and the car
 * transform. Expected numbers come from the original single-file page, so a
 * change here means the lot would look or behave differently.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  lotLayout, columnsNeeded, nearestCol, rowY, rowAt, onAisle, carTransform, clamp,
} from '../js/geometry.js';
import {
  AISLE_Y, BOTTOM_Y, TOP_Y, ROW_AISLE, ROW_BOTTOM, ROW_TOP, INITIAL_PLACEMENTS,
} from '../js/config.js';

test('lotLayout: six columns match the original lot (560 wide, stalls 80 apart)', () => {
  const lot = lotLayout(6);
  assert.equal(lot.numCols, 6);
  assert.equal(lot.width, 560);
  assert.deepEqual(lot.colX, [80, 160, 240, 320, 400, 480]);
  assert.equal(lot.rightEdge, 520);
  assert.equal(lot.aisleXMin, 65);
  assert.equal(lot.aisleXMax, 495);
});

test('lotLayout: every extra column adds 80 units', () => {
  assert.equal(lotLayout(7).width - lotLayout(6).width, 80);
  assert.equal(lotLayout(30).colX.length, 30);
});

test('lotLayout: rejects a column count that is not a positive integer', () => {
  for (const bad of [0, -1, 2.5, NaN, Infinity, '6']) {
    assert.throws(() => lotLayout(bad), RangeError, `numCols=${String(bad)}`);
  }
});

test('columnsNeeded: the placement table keeps the lot at least 6 wide', () => {
  assert.equal(columnsNeeded(0), 6);
  assert.equal(columnsNeeded(8), 6);
  assert.equal(columnsNeeded(12), 6);
});

test('columnsNeeded: more ideas than stalls widens the lot, two cars per column', () => {
  assert.equal(columnsNeeded(13), 7);
  assert.equal(columnsNeeded(14), 7);
  assert.equal(columnsNeeded(15), 8);
  assert.equal(columnsNeeded(101), 51);
});

test('columnsNeeded: the lot never shrinks during a session', () => {
  assert.equal(columnsNeeded(2, 9), 9);
});

test('columnsNeeded: without a placement table, MIN_COLS (5) is the floor', () => {
  assert.equal(columnsNeeded(0, 0, []), 5);
  assert.equal(columnsNeeded(11, 0, []), 6);
});

test('columnsNeeded: a negative or non-numeric count counts as zero ideas', () => {
  assert.equal(columnsNeeded(-4), 6);
  assert.equal(columnsNeeded(NaN), 6);
});

test('nearestCol: picks the closest column center', () => {
  const { colX } = lotLayout(6);
  assert.equal(nearestCol(80, colX), 0);
  assert.equal(nearestCol(155, colX), 1);
  assert.equal(nearestCol(479, colX), 5);
});

test('nearestCol: x beyond either end clamps to the end column', () => {
  const { colX } = lotLayout(6);
  assert.equal(nearestCol(-500, colX), 0);
  assert.equal(nearestCol(5000, colX), 5);
});

test('nearestCol: exactly halfway goes to the left column, like the original', () => {
  const { colX } = lotLayout(6);
  assert.equal(nearestCol(120, colX), 0);
});

test('nearestCol: no columns gives -1', () => {
  assert.equal(nearestCol(100, []), -1);
});

test('rowY and rowAt are inverses for the three rows', () => {
  assert.equal(rowY(ROW_TOP), TOP_Y);
  assert.equal(rowY(ROW_AISLE), AISLE_Y);
  assert.equal(rowY(ROW_BOTTOM), BOTTOM_Y);
  for (const row of [ROW_TOP, ROW_AISLE, ROW_BOTTOM]) assert.equal(rowAt(rowY(row)), row);
});

test('rowAt: anything not within 5 units of a stall row is the aisle', () => {
  assert.equal(rowAt(TOP_Y + 4.9), ROW_TOP);
  assert.equal(rowAt(TOP_Y + 5), ROW_AISLE);
  assert.equal(rowAt(BOTTOM_Y - 4), ROW_BOTTOM);
  assert.equal(rowAt(110), ROW_AISLE);
});

test('onAisle: only a car on the aisle line itself, not one partway out of a stall', () => {
  assert.equal(onAisle(AISLE_Y), true);
  assert.equal(onAisle(AISLE_Y + 1.9), true);
  assert.equal(onAisle(AISLE_Y - 2), false);
  assert.equal(onAisle(TOP_Y), false);
});

test('rowY: an unknown row throws', () => {
  assert.throws(() => rowY(3), RangeError);
});

test('carTransform: centers the 50x80 car and turns bottom-row cars around', () => {
  assert.equal(carTransform(80, 65, false), 'translate(55,25) rotate(0 25 40)');
  assert.equal(carTransform(80, 245, true), 'translate(55,205) rotate(180 25 40)');
});

test('clamp keeps a value inside the range', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
});

test('the placement table only uses stall rows and columns inside 6 columns', () => {
  for (const p of INITIAL_PLACEMENTS) {
    assert.ok(p.row === ROW_TOP || p.row === ROW_BOTTOM);
    assert.ok(p.col >= 0 && p.col < 6);
  }
});
