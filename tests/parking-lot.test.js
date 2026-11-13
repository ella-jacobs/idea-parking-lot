/**
 * parking-lot.test.js — the ParkingLot model: where cars start, how the lot
 * grows (E1), junking and bringing back (E21), stall bookkeeping, and the
 * aisle rules (E17). Positions are viewBox units; see js/config.js.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ParkingLot } from '../js/parking-lot.js';
import {
  AISLE_Y, BOTTOM_Y, TOP_Y, ROW_BOTTOM, ROW_TOP, MIN_AISLE_GAP,
} from '../js/config.js';

const ids = (n) => Array.from({ length: n }, (_, i) => `CAR${i}`);

/** A lot with n ideas, all parked. */
function parked(n) {
  const all = ids(n);
  const lot = new ParkingLot(all);
  lot.reset(all);
  return lot;
}

/** [row, col] of a parked car, or null if it isn't in a stall. */
function stallOf(lot, id) {
  for (const row of [ROW_TOP, ROW_BOTTOM]) {
    for (let col = 0; col < lot.layout.numCols; col++) {
      if (lot.occupant(row, col) === id) return [row, col];
    }
  }
  return null;
}

test('starting stalls follow the original table: top 0-3, bottom 0-3, then columns 4 and 5', () => {
  const lot = parked(12);
  const expected = [
    [0, 0], [0, 1], [0, 2], [0, 3], [2, 0], [2, 1], [2, 2], [2, 3], [0, 4], [2, 4], [0, 5], [2, 5],
  ];
  assert.deepEqual(ids(12).map((id) => stallOf(lot, id)), expected);
});

test('a parked car sits at its stall center; bottom-row cars are turned around', () => {
  const lot = parked(5);
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: TOP_Y, rotated: false });
  assert.deepEqual(lot.car('CAR4'), { x: 80, y: BOTTOM_Y, rotated: true });
});

test('car() returns a copy, so changing it does not move the car', () => {
  const lot = parked(1);
  const car = lot.car('CAR0');
  car.x = 999;
  assert.equal(lot.car('CAR0').x, 80);
});

test('car() of an idea not on the lot is null', () => {
  assert.equal(parked(1).car('NOPE'), null);
});

test('E2: zero ideas still gives a 6-column lot with every stall free', () => {
  const lot = parked(0);
  assert.equal(lot.layout.numCols, 6);
  assert.deepEqual(lot.carIds(), []);
  assert.equal(lot.findEmptySpot().col, 0);
});

test('E1: more ideas than stalls widens the lot; every car gets a stall', () => {
  const lot = parked(30);
  assert.equal(lot.layout.numCols, 15);
  for (const id of ids(30)) assert.ok(stallOf(lot, id), `${id} has a stall`);
});

test('E1: ideas after the 12th take the first free stall, column by column', () => {
  const lot = parked(14);
  assert.deepEqual(stallOf(lot, 'CAR12'), [ROW_TOP, 6]);
  assert.deepEqual(stallOf(lot, 'CAR13'), [ROW_BOTTOM, 6]);
});

test('E1: if every stall is taken, a car waits on the aisle instead of being lost', () => {
  const lot = new ParkingLot(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], { placements: [], minCols: 3 });
  lot.reset(['A', 'B', 'C', 'D', 'E', 'F']); // 3 columns, 6 stalls, all taken
  assert.equal(lot.findEmptySpot(), null);
  lot.place('G');
  lot.place('H');
  // The search starts 30 in from the aisle's left end and steps by the 60 gap.
  assert.deepEqual(lot.car('G'), { x: 95, y: AISLE_Y, rotated: false });
  assert.deepEqual(lot.car('H'), { x: 95 + MIN_AISLE_GAP, y: AISLE_Y, rotated: false });
});

test('reset places only the active ideas, in file order, keeping file-order stalls', () => {
  const all = ids(4);
  const lot = new ParkingLot(all);
  lot.reset(['CAR3', 'CAR1']); // order given doesn't matter; CAR0 and CAR2 are junked
  assert.deepEqual(lot.carIds(), ['CAR1', 'CAR3']);
  assert.deepEqual(stallOf(lot, 'CAR1'), [ROW_TOP, 1]);
  assert.deepEqual(stallOf(lot, 'CAR3'), [ROW_TOP, 3]);
});

test('reset ignores ids that are not in the file', () => {
  const lot = new ParkingLot(['A']);
  lot.reset(['A', 'GHOST']);
  assert.deepEqual(lot.carIds(), ['A']);
});

test('E21: remove frees the stall; restore puts the car back in its own stall if free', () => {
  const lot = parked(8);
  lot.remove('CAR2');
  assert.equal(lot.car('CAR2'), null);
  assert.equal(lot.occupant(ROW_TOP, 2), null);
  assert.deepEqual(lot.restore('CAR2'), { relaid: false });
  assert.deepEqual(stallOf(lot, 'CAR2'), [ROW_TOP, 2]);
});

test('E21: restore uses the first free stall when its own is taken', () => {
  const lot = parked(8);
  lot.remove('CAR2');
  lot.parkAt('CAR0', ROW_TOP, 2); // someone else takes the stall
  lot.restore('CAR2');
  assert.deepEqual(stallOf(lot, 'CAR2'), [ROW_TOP, 0]);
});

test('E21: restore that needs another column re-lays the whole lot', () => {
  const all = ids(13);
  const lot = new ParkingLot(all);
  lot.reset(all.slice(0, 12)); // 6 columns, full
  assert.equal(lot.layout.numCols, 6);
  assert.deepEqual(lot.restore('CAR12'), { relaid: true });
  assert.equal(lot.layout.numCols, 7);
  assert.equal(lot.carIds().length, 13);
});

test('restore of a car already on the lot does nothing', () => {
  const lot = parked(2);
  assert.deepEqual(lot.restore('CAR0'), { relaid: false });
  assert.equal(lot.carIds().length, 2);
});

test('the lot never shrinks while open, even after junking', () => {
  const lot = parked(16);
  assert.equal(lot.layout.numCols, 8);
  for (const id of ids(10)) lot.remove(id);
  lot.reset(lot.carIds());
  assert.equal(lot.layout.numCols, 8);
});

test('spotFree: free, or held by the same car', () => {
  const lot = parked(2);
  assert.equal(lot.spotFree('CAR0', ROW_TOP, 0), true);
  assert.equal(lot.spotFree('CAR1', ROW_TOP, 0), false);
  assert.equal(lot.spotFree('CAR1', ROW_BOTTOM, 0), true);
});

test('parkAt moves a car into a free stall and releases its old one', () => {
  const lot = parked(2);
  lot.parkAt('CAR0', ROW_BOTTOM, 3);
  assert.equal(lot.occupant(ROW_TOP, 0), null);
  assert.deepEqual(lot.car('CAR0'), { x: 320, y: BOTTOM_Y, rotated: true });
});

test('parkAt into a stall held by another car is refused', () => {
  const lot = parked(2);
  assert.throws(() => lot.parkAt('CAR0', ROW_TOP, 1), /taken/);
});

test('releaseSpots frees every stall a car holds', () => {
  const lot = parked(1);
  lot.releaseSpots('CAR0');
  assert.equal(lot.occupant(ROW_TOP, 0), null);
});

test('E17: clampAisleX keeps a gap of 60 to the aisle cars on either side', () => {
  const lot = parked(3);
  lot.releaseSpots('CAR0');
  lot.moveCar('CAR0', 200, AISLE_Y);
  lot.releaseSpots('CAR1');
  lot.moveCar('CAR1', 300, AISLE_Y);
  // CAR1 can't pass CAR0 going left, CAR0 can't pass CAR1 going right.
  assert.equal(lot.clampAisleX('CAR1', 100), 260);
  assert.equal(lot.clampAisleX('CAR0', 400), 240);
  // Parked cars don't count.
  assert.equal(lot.clampAisleX('CAR1', 450), 450);
});

test('E17: clampAisleX keeps cars between the aisle ends', () => {
  const lot = parked(1);
  lot.moveCar('CAR0', 200, AISLE_Y);
  assert.equal(lot.clampAisleX('CAR0', -100), lot.layout.aisleXMin);
  assert.equal(lot.clampAisleX('CAR0', 10_000), lot.layout.aisleXMax);
});

test('E17: an aisle car within 60 of a column blocks it; parked cars do not', () => {
  const lot = parked(3);
  assert.equal(lot.aisleBlockedAt(1, 'CAR1'), false);
  lot.releaseSpots('CAR0');
  lot.moveCar('CAR0', 200, AISLE_Y); // column 1 is at x 160, column 2 at 240
  assert.equal(lot.aisleBlockedAt(1, 'CAR1'), true);
  assert.equal(lot.aisleBlockedAt(2, 'CAR2'), true);
  assert.equal(lot.aisleBlockedAt(3, 'CAR2'), false);
  assert.equal(lot.aisleBlockedAt(1, 'CAR0'), false, 'a car never blocks itself');
});

test('moveCar on an unknown id is refused', () => {
  assert.throws(() => parked(1).moveCar('NOPE', 0, 0), /not on the lot/);
});
