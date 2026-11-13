/**
 * drag.test.js — DragSession, the driving rules: a click vs. a drag, out of
 * a stall and along the aisle, snapping, no passing, crashing into a taken
 * stall (E16), aisle cars blocking a column (E17), releasing outside the lot
 * (E15), and the two bugs the original had (junked cars, ghost stalls).
 *
 * Points are viewBox coordinates, as LotView passes them after converting
 * from the screen. Stall centers: columns at x 80, 160, 240, ...; top row
 * y 65, aisle y 160, bottom row y 245.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DragSession } from '../js/drag.js';
import { ParkingLot } from '../js/parking-lot.js';
import {
  AISLE_Y, BOTTOM_Y, TOP_Y, ROW_BOTTOM, ROW_TOP, CAR_BODY_H,
} from '../js/config.js';

/** A lot with n ideas, all parked: CAR0-3 top row 0-3, CAR4-7 bottom row 0-3, ... */
function parked(n) {
  const ids = Array.from({ length: n }, (_, i) => `CAR${i}`);
  const lot = new ParkingLot(ids);
  lot.reset(ids);
  return lot;
}

/** Start a drag on a car's center and feed it a list of [x, y] points. */
function drive(lot, id, points) {
  const car = lot.car(id);
  const session = new DragSession(lot, id, { x: car.x, y: car.y });
  const results = points.map(([x, y]) => session.move({ x, y }));
  return { session, results };
}

/** Drive CAR0 (top row, column 0) out onto the aisle and along it to x. */
function toAisle(lot, x) {
  return drive(lot, 'CAR0', [[80, 120], [80, AISLE_Y], [130, AISLE_Y], [x, AISLE_Y]]);
}

test('press and release without moving is a click; nothing moves', () => {
  const lot = parked(8);
  const session = new DragSession(lot, 'CAR0', { x: 80, y: 65 });
  assert.deepEqual(session.end(), { click: true });
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: TOP_Y, rotated: false });
  assert.equal(lot.occupant(ROW_TOP, 0), 'CAR0');
});

test('a wobble of 3 units or less is still a click', () => {
  const lot = parked(8);
  const { session, results } = drive(lot, 'CAR0', [[82, 67]]);
  assert.equal(results[0].moved, false);
  assert.equal(session.moved, false);
  assert.deepEqual(session.end(), { click: true });
  assert.equal(lot.car('CAR0').y, TOP_Y);
});

test('a parked car only slides along its column until it reaches the aisle', () => {
  const lot = parked(8);
  drive(lot, 'CAR0', [[80, 120], [200, 130]]);
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: 130, rotated: false });
});

test('it cannot slide into a taken stall across the aisle', () => {
  const lot = parked(8); // CAR4 is in the bottom stall of column 0
  drive(lot, 'CAR0', [[80, 120], [80, 400]]);
  assert.equal(lot.car('CAR0').y, AISLE_Y);
});

test('the stall it started in stays its own while it is still in the column', () => {
  const lot = parked(8);
  drive(lot, 'CAR0', [[80, 120]]);
  assert.equal(lot.occupant(ROW_TOP, 0), 'CAR0');
});

test('on the aisle, pulling sideways switches to driving along it and frees the stall', () => {
  const lot = parked(8);
  toAisle(lot, 200);
  assert.deepEqual(lot.car('CAR0'), { x: 200, y: AISLE_Y, rotated: false });
  assert.equal(lot.occupant(ROW_TOP, 0), null);
});

test('a small sideways pull (22 or less) does not leave the column', () => {
  const lot = parked(8);
  drive(lot, 'CAR0', [[80, 120], [80, AISLE_Y], [100, AISLE_Y], [100, 120]]);
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: 120, rotated: false });
});

test('on the aisle, a car snaps to a column within 14 units', () => {
  const lot = parked(8);
  toAisle(lot, 171);
  assert.equal(lot.car('CAR0').x, 160);
  const other = parked(8);
  toAisle(other, 175);
  assert.equal(other.car('CAR0').x, 175);
});

test('E16: pulling toward a taken stall reports a crash and stays on the aisle', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 160);
  const result = session.move({ x: 160, y: 100 }); // CAR1 is in the top stall of column 1
  assert.deepEqual(result, { moved: true, crash: 'CAR1' });
  assert.equal(lot.car('CAR0').y, AISLE_Y);
  assert.equal(session.move({ x: 160, y: 300 }).crash, 'CAR5');
});

test('a small vertical pull (22 or less) from the aisle does nothing', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 400);
  assert.deepEqual(session.move({ x: 400, y: AISLE_Y - 20 }), { moved: true, crash: null });
  assert.equal(lot.car('CAR0').y, AISLE_Y);
});

test('pulling into a free stall turns the car into it; releasing parks it there', () => {
  const lot = parked(8); // column 4 is empty
  const { session } = toAisle(lot, 400);
  session.move({ x: 400, y: 100 });
  session.move({ x: 400, y: 60 });
  assert.deepEqual(session.end(), { click: false });
  assert.deepEqual(lot.car('CAR0'), { x: 400, y: TOP_Y, rotated: false });
  assert.equal(lot.occupant(ROW_TOP, 4), 'CAR0');
  assert.equal(lot.occupant(ROW_TOP, 0), null);
});

test('parking in a bottom stall turns the car to face the bottom curb', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 400);
  session.move({ x: 400, y: 220 });
  session.move({ x: 400, y: 240 });
  session.end();
  assert.deepEqual(lot.car('CAR0'), { x: 400, y: BOTTOM_Y, rotated: true });
});

test('released less than halfway out of a stall, the car rolls back into it', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 400);
  session.move({ x: 400, y: 100 });
  session.move({ x: 400, y: 110 }); // 45 from the top row, under half of 95
  session.end();
  assert.equal(lot.occupant(ROW_TOP, 4), 'CAR0');
});

test('released between rows, the car settles on the aisle at that column', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 400);
  session.move({ x: 400, y: 100 });
  session.move({ x: 400, y: 120 });
  session.end();
  assert.deepEqual(lot.car('CAR0'), { x: 400, y: AISLE_Y, rotated: false });
  assert.equal(lot.occupant(ROW_TOP, 4), null);
});

test('cars on the aisle cannot pass each other', () => {
  const lot = parked(8);
  lot.releaseSpots('CAR3');
  lot.moveCar('CAR3', 300, AISLE_Y);
  const { session } = toAisle(lot, 450);
  assert.equal(lot.car('CAR0').x, 240);
  session.end();
  assert.equal(lot.car('CAR0').x, 240);
});

test('E17: an aisle car in front of a column keeps the column\'s cars on their side', () => {
  const lot = parked(8);
  lot.releaseSpots('CAR1');
  lot.moveCar('CAR1', 200, AISLE_Y); // within 60 of column 2 (x 240)
  const top = drive(lot, 'CAR2', [[240, 120], [240, 400]]);
  assert.equal(lot.car('CAR2').y, AISLE_Y - CAR_BODY_H);
  top.session.end();
  assert.equal(lot.occupant(ROW_TOP, 2), 'CAR2');

  const bottom = drive(lot, 'CAR6', [[240, 200], [240, -400]]);
  assert.equal(lot.car('CAR6').y, AISLE_Y + CAR_BODY_H);
  bottom.session.end();
  assert.equal(lot.occupant(ROW_BOTTOM, 2), 'CAR6');
});

test('E15: released far outside the lot, a car on the aisle stays inside it', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 200);
  session.move({ x: -1000, y: 5000 });
  session.end();
  const car = lot.car('CAR0');
  assert.equal(car.y, AISLE_Y);
  assert.equal(car.x, lot.layout.aisleXMin);
});

test('E15: dragged far above the lot, a parked car stays in its stall', () => {
  const lot = parked(8);
  const { session } = drive(lot, 'CAR0', [[80, 60], [80, -500]]);
  session.end();
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: TOP_Y, rotated: false });
  assert.equal(lot.occupant(ROW_TOP, 0), 'CAR0');
});

test('E15: cancel (pointercancel, window blur) settles the car like a release, never a click', () => {
  const lot = parked(8);
  const still = new DragSession(lot, 'CAR1', { x: 160, y: 65 });
  still.cancel();
  assert.equal(lot.occupant(ROW_TOP, 1), 'CAR1');

  const { session } = toAisle(lot, 400);
  session.move({ x: 400, y: 100 });
  session.move({ x: 400, y: 120 });
  session.cancel();
  assert.deepEqual(lot.car('CAR0'), { x: 400, y: AISLE_Y, rotated: false });
});

test('once ended, a session ignores further moves and ends', () => {
  const lot = parked(8);
  const { session } = toAisle(lot, 400);
  session.end();
  assert.deepEqual(session.move({ x: 100, y: AISLE_Y }), { moved: false, crash: null });
  assert.deepEqual(session.end(), { click: false });
  assert.equal(lot.car('CAR0').x, 400);
});

test('a car starting on the aisle drives along it straight away', () => {
  const lot = parked(8);
  toAisle(lot, 400).session.end();
  drive(lot, 'CAR0', [[300, AISLE_Y]]);
  assert.equal(lot.car('CAR0').x, 300);
});

test('a session on a car that is not on the lot is refused', () => {
  assert.throws(() => new DragSession(parked(1), 'NOPE', { x: 0, y: 0 }), /not on the lot/);
});

test('original bug 1: dragging still works after an idea is junked', () => {
  const lot = parked(8);
  lot.remove('CAR3');
  const { session } = drive(lot, 'CAR1', [[160, 120], [160, AISLE_Y], [220, AISLE_Y], [400, AISLE_Y]]);
  session.end();
  assert.deepEqual(lot.car('CAR1'), { x: 400, y: AISLE_Y, rotated: false });
});

test('original bug 2: dropped on the aisle from its own stall, the stall is freed', () => {
  const lot = parked(8);
  const { session } = drive(lot, 'CAR0', [[80, 120], [80, AISLE_Y]]);
  session.end();
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: AISLE_Y, rotated: false });
  assert.equal(lot.occupant(ROW_TOP, 0), null);
});

test('original bug 2: driven straight across to the facing stall, the old stall is freed', () => {
  const lot = parked(4); // bottom row empty
  const { session } = drive(lot, 'CAR0', [[80, 120], [80, 250]]);
  session.end();
  assert.equal(lot.occupant(ROW_TOP, 0), null);
  assert.equal(lot.occupant(ROW_BOTTOM, 0), 'CAR0');
  assert.deepEqual(lot.car('CAR0'), { x: 80, y: BOTTOM_Y, rotated: true });
});
