/**
 * geometry.js — the lot's shape: how wide it is, where each column of
 * stalls sits, which row a y position means, and how a car is positioned.
 *
 * Role: pure functions used by the parking-lot model, the drag rules, the
 * pixel art and the view. No DOM, no state; tested in tests/geometry.test.js.
 */

import {
  AISLE_TOLERANCE, AISLE_X_MIN, AISLE_Y, BOTTOM_Y, CAR_H, CAR_W, COL_WIDTH,
  INITIAL_PLACEMENTS, LOT_MARGIN, MIN_COLS, ROW_AISLE, ROW_BOTTOM, ROW_TOLERANCE,
  ROW_TOP, TOP_Y,
} from './config.js';

/**
 * @typedef {object} LotLayout
 * @property {number}   numCols    number of stall columns
 * @property {number}   width      viewBox width of the whole lot
 * @property {number[]} colX       center x of each column, left to right
 * @property {number}   rightEdge  x of the last stall line
 * @property {number}   aisleXMin  leftmost car center allowed on the aisle
 * @property {number}   aisleXMax  rightmost car center allowed on the aisle
 */

/**
 * Size and column positions for a lot with `numCols` columns.
 *
 * @param {number} numCols  positive integer
 * @returns {LotLayout}
 * @throws {RangeError} if numCols isn't a positive integer
 */
export function lotLayout(numCols) {
  if (!Number.isInteger(numCols) || numCols < 1) {
    throw new RangeError(`numCols must be a positive integer, got ${String(numCols)}`);
  }
  const width = LOT_MARGIN * 2 + numCols * COL_WIDTH;
  const colX = [];
  for (let c = 0; c < numCols; c++) colX.push(LOT_MARGIN + c * COL_WIDTH + COL_WIDTH / 2);
  return {
    numCols,
    width,
    colX,
    rightEdge: LOT_MARGIN + numCols * COL_WIDTH,
    aisleXMin: AISLE_X_MIN,
    aisleXMax: width - AISLE_X_MIN,
  };
}

/**
 * How many columns the lot needs: two cars per column, never fewer than
 * `minCols`, wide enough for every placement in the table, and never fewer
 * than it already has (the lot only grows while the page is open, so cars
 * don't jump around under the user).
 *
 * @param {number} activeCount   ideas on the lot (not in the junkyard)
 * @param {number} [currentCols] columns the lot has now (0 before the first draw)
 * @param {ReadonlyArray<{col: number}>} [placements] starting-stall table
 * @param {number} [minCols]     smallest lot to draw
 * @returns {number} column count
 */
export function columnsNeeded(activeCount, currentCols = 0, placements = INITIAL_PLACEMENTS, minCols = MIN_COLS) {
  const count = Number.isFinite(activeCount) && activeCount > 0 ? activeCount : 0;
  let cols = Math.max(currentCols, minCols, Math.ceil(count / 2));
  for (const p of placements) cols = Math.max(cols, p.col + 1);
  return cols;
}

/**
 * Index of the column whose center is closest to `x`. On an exact tie the
 * left column wins, as in the original.
 *
 * @param {number}   x     viewBox x
 * @param {number[]} colX  column centers from lotLayout()
 * @returns {number} column index, or -1 if there are no columns
 */
export function nearestCol(x, colX) {
  let best = -1;
  let bestDistance = Infinity;
  for (let c = 0; c < colX.length; c++) {
    const d = Math.abs(x - colX[c]);
    if (d < bestDistance) {
      bestDistance = d;
      best = c;
    }
  }
  return best;
}

/**
 * Car center y for a row.
 *
 * @param {number} row  ROW_TOP, ROW_AISLE or ROW_BOTTOM
 * @returns {number}
 * @throws {RangeError} for any other row
 */
export function rowY(row) {
  if (row === ROW_TOP) return TOP_Y;
  if (row === ROW_AISLE) return AISLE_Y;
  if (row === ROW_BOTTOM) return BOTTOM_Y;
  throw new RangeError(`unknown row ${String(row)}`);
}

/**
 * Which row a car at height `y` is in. Only a car (almost) exactly at a
 * stall row counts as parked; anywhere else, including mid-way out of a
 * stall, counts as the aisle row.
 *
 * @param {number} y  car center y
 * @returns {number} ROW_TOP, ROW_AISLE or ROW_BOTTOM
 */
export function rowAt(y) {
  if (Math.abs(y - TOP_Y) < ROW_TOLERANCE) return ROW_TOP;
  if (Math.abs(y - BOTTOM_Y) < ROW_TOLERANCE) return ROW_BOTTOM;
  return ROW_AISLE;
}

/**
 * Whether a car at height `y` is on the aisle line itself (as opposed to
 * partway between a stall and the aisle).
 *
 * @param {number} y
 * @returns {boolean}
 */
export function onAisle(y) {
  return Math.abs(y - AISLE_Y) < AISLE_TOLERANCE;
}

/**
 * SVG transform that puts a car's 50x80 drawing with its center at (x, y),
 * turned 180° when `rotated` (bottom-row cars face the bottom curb).
 *
 * @param {number}  x
 * @param {number}  y
 * @param {boolean} rotated
 * @returns {string} value for the `transform` attribute
 */
export function carTransform(x, y, rotated) {
  const cx = CAR_W / 2;
  const cy = CAR_H / 2;
  return `translate(${x - cx},${y - cy}) rotate(${rotated ? 180 : 0} ${cx} ${cy})`;
}

/**
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number} value limited to [min, max]
 */
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
