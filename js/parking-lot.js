/**
 * parking-lot.js — ParkingLot: which car is where, and which stalls are
 * taken.
 *
 * Role: the state behind the lot. ParkingLotApp creates one per page load;
 * DragSession moves cars through it while the user drags; LotView reads car
 * positions from it to draw. It holds only the cars that are on the lot
 * (junked ideas have no entry at all), which is what fixes the original's
 * crash after junking. No DOM; tested in tests/parking-lot.test.js.
 */

import {
  AISLE_PARK_OFFSET, AISLE_PARK_TRIES, AISLE_Y, INITIAL_PLACEMENTS, MIN_AISLE_GAP, MIN_COLS,
  ROW_BOTTOM, ROW_TOP,
} from './config.js';
import {
  clamp, columnsNeeded, lotLayout, onAisle, rowY,
} from './geometry.js';

/**
 * @typedef {object} CarState
 * @property {number}  x        center x in the lot's viewBox
 * @property {number}  y        center y
 * @property {boolean} rotated  true when the car faces the bottom curb
 */

/**
 * @typedef {object} Stall
 * @property {number} row  ROW_TOP or ROW_BOTTOM
 * @property {number} col  column index
 */

export class ParkingLot {
  /** @type {string[]} every idea id, in ideas.md order */
  #fileOrder;
  /** @type {ReadonlyArray<Stall>} preferred starting stall by file index */
  #placements;
  /** @type {number} */
  #minCols;
  /** @type {Map<string, CarState>} cars on the lot, in the order they were placed */
  #cars = new Map();
  /** @type {Record<number, (string|null)[]>} stall row -> column -> car id */
  #stalls = {};
  /** @type {import('./geometry.js').LotLayout} current size; replaced when the lot grows */
  #layout;

  /**
   * An empty lot. Call reset() with the ideas that aren't junked to park them.
   *
   * @param {Iterable<string>} fileOrderIds  every idea id, in ideas.md order
   * @param {object} [options]
   * @param {ReadonlyArray<Stall>} [options.placements]  starting stall per file index
   * @param {number} [options.minCols]  smallest lot to draw
   */
  constructor(fileOrderIds, { placements = INITIAL_PLACEMENTS, minCols = MIN_COLS } = {}) {
    this.#fileOrder = [...fileOrderIds];
    this.#placements = placements;
    this.#minCols = minCols;
    this.#layout = lotLayout(columnsNeeded(0, 0, placements, minCols));
    this.#clearStalls();
  }

  /**
   * The lot's current size and column positions.
   *
   * @returns {import('./geometry.js').LotLayout}
   */
  get layout() {
    return this.#layout;
  }

  /** Empty every stall for the current column count. */
  #clearStalls() {
    const empty = () => new Array(this.layout.numCols).fill(null);
    this.#stalls = { [ROW_TOP]: empty(), [ROW_BOTTOM]: empty() };
  }

  /**
   * @param {string} id
   * @returns {CarState}
   * @throws {Error} if the car isn't on the lot
   */
  #get(id) {
    const car = this.#cars.get(id);
    if (!car) throw new Error(`car ${id} is not on the lot`);
    return car;
  }

  /**
   * Clear the lot and park the given ideas in file order, widening the lot
   * first if they need more stalls. Car positions start over, as in the
   * original's full redraw.
   *
   * @param {Iterable<string>} activeIds  ideas to park (any order; unknown ids ignored)
   */
  reset(activeIds) {
    const active = new Set(activeIds);
    const toPark = this.#fileOrder.filter((id) => active.has(id));
    const cols = columnsNeeded(toPark.length, this.layout.numCols, this.#placements, this.#minCols);
    this.#layout = lotLayout(cols);
    this.#clearStalls();
    this.#cars.clear();
    for (const id of toPark) this.place(id);
  }

  /**
   * Park one car: in its starting stall from the placement table if that
   * exists and is free, otherwise in the first free stall (column by
   * column, top before bottom), otherwise on the aisle. The aisle case can't
   * happen through reset()/restore(), which widen the lot first, but it
   * means a car is never lost.
   *
   * @param {string} id
   */
  place(id) {
    const fileIndex = this.#fileOrder.indexOf(id);
    let stall = this.#placements[fileIndex];
    if (!stall || stall.col >= this.layout.numCols || this.#stalls[stall.row][stall.col] !== null) {
      stall = this.findEmptySpot();
    }
    if (stall) {
      this.#cars.set(id, { x: 0, y: 0, rotated: false });
      this.parkAt(id, stall.row, stall.col);
    } else {
      this.#cars.set(id, { x: this.#freeAisleX(id), y: AISLE_Y, rotated: false });
    }
  }

  /**
   * First x on the aisle at least MIN_AISLE_GAP from every other aisle car,
   * searching left to right and wrapping around (the original's search).
   *
   * @param {string} id  the car being placed (ignored in the search)
   * @returns {number}
   */
  #freeAisleX(id) {
    const start = this.layout.aisleXMin + AISLE_PARK_OFFSET;
    let x = start;
    for (let tries = 0; tries < AISLE_PARK_TRIES; tries++) {
      const crowded = [...this.#cars].some(([otherId, other]) => (
        otherId !== id && onAisle(other.y) && Math.abs(other.x - x) < MIN_AISLE_GAP
      ));
      if (!crowded) return x;
      x += MIN_AISLE_GAP;
      if (x > this.layout.aisleXMax) x = start;
    }
    return x;
  }

  /**
   * First free stall, column by column, top before bottom.
   *
   * @returns {Stall|null}
   */
  findEmptySpot() {
    for (let col = 0; col < this.layout.numCols; col++) {
      if (this.#stalls[ROW_TOP][col] === null) return { row: ROW_TOP, col };
      if (this.#stalls[ROW_BOTTOM][col] === null) return { row: ROW_BOTTOM, col };
    }
    return null;
  }

  /**
   * Take a car off the lot (it went to the junkyard).
   *
   * @param {string} id
   */
  remove(id) {
    this.releaseSpots(id);
    this.#cars.delete(id);
  }

  /**
   * Put a junked car back. If the lot needs another column for it, every
   * car is re-parked from scratch (the original did the same).
   *
   * @param {string} id
   * @returns {{relaid: boolean}} relaid is true when the whole lot was redone,
   *   so the view must redraw everything rather than add one car
   */
  restore(id) {
    if (this.#cars.has(id)) return { relaid: false };
    const needed = columnsNeeded(this.#cars.size + 1, this.layout.numCols, this.#placements, this.#minCols);
    if (needed > this.layout.numCols) {
      this.reset([...this.#cars.keys(), id]);
      return { relaid: true };
    }
    this.place(id);
    return { relaid: false };
  }

  /**
   * @param {string} id
   * @returns {CarState|null} a copy of the car's position, or null if it isn't on the lot
   */
  car(id) {
    const car = this.#cars.get(id);
    return car ? { ...car } : null;
  }

  /**
   * @returns {string[]} ids of the cars on the lot, in the order they were placed
   */
  carIds() {
    return [...this.#cars.keys()];
  }

  /**
   * @param {number} row  ROW_TOP or ROW_BOTTOM
   * @param {number} col
   * @returns {string|null} the car in that stall
   */
  occupant(row, col) {
    return this.#stalls[row]?.[col] ?? null;
  }

  /**
   * Whether car `id` may use a stall: it is empty, or already the car's own.
   *
   * @param {string} id
   * @param {number} row
   * @param {number} col
   * @returns {boolean}
   */
  spotFree(id, row, col) {
    const holder = this.occupant(row, col);
    return holder === null || holder === id;
  }

  /**
   * Move a car to an exact position. Stalls and rotation are left alone;
   * DragSession calls this on every pointer move.
   *
   * @param {string} id
   * @param {number} x
   * @param {number} y
   * @throws {Error} if the car isn't on the lot
   */
  moveCar(id, x, y) {
    const car = this.#get(id);
    car.x = x;
    car.y = y;
  }

  /**
   * Park a car in a stall: free whatever stall it held before, take this
   * one, center it, and face it toward the curb.
   *
   * @param {string} id
   * @param {number} row  ROW_TOP or ROW_BOTTOM
   * @param {number} col
   * @throws {Error} if another car has the stall, or the car isn't on the lot
   */
  parkAt(id, row, col) {
    const car = this.#get(id);
    if (!this.spotFree(id, row, col)) throw new Error(`stall ${row}/${col} is taken`);
    this.releaseSpots(id);
    this.#stalls[row][col] = id;
    car.x = this.layout.colX[col];
    car.y = rowY(row);
    car.rotated = row === ROW_BOTTOM;
  }

  /**
   * Free every stall marked as this car's. A car only ever holds one, but
   * clearing all of them is what guarantees no "ghost" stall is left behind.
   *
   * @param {string} id
   */
  releaseSpots(id) {
    for (const row of [ROW_TOP, ROW_BOTTOM]) {
      const cols = this.#stalls[row];
      for (let col = 0; col < cols.length; col++) if (cols[col] === id) cols[col] = null;
    }
  }

  /**
   * Limit how far a car may drive along the aisle: no passing, and at least
   * MIN_AISLE_GAP between cars, so the nearest aisle car on each side (as
   * seen from where the car is now) is a wall.
   *
   * @param {string} id
   * @param {number} desiredX  where the pointer wants the car
   * @returns {number} the allowed x
   */
  clampAisleX(id, desiredX) {
    const here = this.#get(id).x;
    let left = this.layout.aisleXMin;
    let right = this.layout.aisleXMax;
    for (const [otherId, other] of this.#cars) {
      if (otherId === id || !onAisle(other.y)) continue;
      if (other.x < here) left = Math.max(left, other.x + MIN_AISLE_GAP);
      else if (other.x > here) right = Math.min(right, other.x - MIN_AISLE_GAP);
    }
    return clamp(desiredX, left, right);
  }

  /**
   * Whether another car on the aisle is close enough to a column to block
   * cars in that column from crossing the aisle.
   *
   * @param {number} col
   * @param {string} exceptId  the car asking (never blocks itself)
   * @returns {boolean}
   */
  aisleBlockedAt(col, exceptId) {
    const x = this.layout.colX[col];
    for (const [otherId, other] of this.#cars) {
      if (otherId !== exceptId && onAisle(other.y) && Math.abs(other.x - x) < MIN_AISLE_GAP) return true;
    }
    return false;
  }
}
