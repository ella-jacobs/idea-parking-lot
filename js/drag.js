/**
 * drag.js — DragSession: the rules for driving one car with the pointer.
 *
 * Role: LotView starts a session on pointerdown, feeds it every pointermove
 * (already converted to lot coordinates) and ends it on pointerup. The
 * session moves the car through ParkingLot and reports back whether the
 * press was a click (open the popup) and which parked car, if any, to flash
 * for a crash. No DOM; tested in tests/drag.test.js.
 *
 * The rules are the original's: a car drives the way a real one would.
 *
 *   vertical mode    locked to its column, sliding between its stall and
 *                    the aisle (or across to the facing stall, if free).
 *                    An aisle car in front of the column keeps it on its
 *                    own side.
 *   horizontal mode  locked to the aisle, sliding left/right without
 *                    passing other aisle cars, snapping to columns. Pulling
 *                    up or down at a column turns into that stall if it's
 *                    free, or "crashes" into the car parked there.
 *
 *   stall --(reach aisle, pull sideways)--> horizontal
 *   horizontal --(at a column, pull up/down, stall free)--> vertical
 */

import {
  ALIGN_TOLERANCE, AISLE_Y, BOTTOM_Y, CAR_BODY_H, COL_SNAP, COL_TRANSITION,
  DRAG_START_DISTANCE, ROW_AISLE, ROW_BOTTOM, ROW_THRESHOLD, ROW_TOP, TOP_Y,
} from './config.js';
import { clamp, nearestCol, onAisle, rowAt } from './geometry.js';

/**
 * @typedef {{x: number, y: number}} Point  a position in the lot's viewBox
 */

const VERTICAL = 'vertical';
const HORIZONTAL = 'horizontal';

export class DragSession {
  /** @type {import('./parking-lot.js').ParkingLot} */
  #lot;
  /** @type {string} */
  #id;
  /** @type {Point} where the press started */
  #start;
  /** @type {{row: number, col: number}} where the car was when the press started */
  #origin;
  /** @type {VERTICAL|HORIZONTAL} */
  #mode;
  /** @type {number} the column a vertical-mode car is locked to */
  #col;
  #moved = false;
  #ended = false;

  /**
   * Begin a press on a car.
   *
   * @param {import('./parking-lot.js').ParkingLot} lot
   * @param {string} id     the car pressed
   * @param {Point}  point  pointer position in lot coordinates
   * @throws {Error} if the car isn't on the lot
   */
  constructor(lot, id, point) {
    const car = lot.car(id);
    if (!car) throw new Error(`car ${id} is not on the lot`);
    this.#lot = lot;
    this.#id = id;
    this.#start = { x: point.x, y: point.y };
    const row = rowAt(car.y);
    this.#origin = { row, col: row === ROW_AISLE ? -1 : nearestCol(car.x, lot.layout.colX) };
    this.#mode = row === ROW_AISLE ? HORIZONTAL : VERTICAL;
    this.#col = this.#origin.col;
  }

  /** @returns {string} the car being driven */
  get id() {
    return this.#id;
  }

  /** @returns {boolean} whether the pointer has moved far enough to count as a drag */
  get moved() {
    return this.#moved;
  }

  /**
   * Follow the pointer.
   *
   * @param {Point} point  pointer position in lot coordinates
   * @returns {{moved: boolean, crash: string|null}} moved: the car may have
   *   moved and should be redrawn; crash: id of a parked car to flash
   */
  move(point) {
    if (this.#ended) return { moved: false, crash: null };
    if (!this.#moved) {
      if (Math.hypot(point.x - this.#start.x, point.y - this.#start.y) <= DRAG_START_DISTANCE) {
        return { moved: false, crash: null };
      }
      this.#moved = true;
    }
    const crash = this.#mode === VERTICAL ? this.#moveVertical(point) : this.#moveHorizontal(point);
    return { moved: true, crash };
  }

  /**
   * Vertical mode: slide along the locked column within whatever range is
   * open, and switch to horizontal once on the aisle and pulled sideways.
   *
   * @param {Point} point
   * @returns {null} vertical moves never crash; the range stops the car
   */
  #moveVertical(point) {
    const lot = this.#lot;
    const id = this.#id;
    const x = lot.layout.colX[this.#col];
    const topOk = lot.spotFree(id, ROW_TOP, this.#col);
    const bottomOk = lot.spotFree(id, ROW_BOTTOM, this.#col);
    const blocked = lot.aisleBlockedAt(this.#col, id);

    let yMin = AISLE_Y;
    let yMax = AISLE_Y;
    if (blocked) {
      // Can't cross the aisle car: stay a car-length short of the aisle.
      if (this.#origin.row === ROW_TOP) {
        yMin = TOP_Y;
        yMax = AISLE_Y - CAR_BODY_H;
      } else if (this.#origin.row === ROW_BOTTOM) {
        yMin = AISLE_Y + CAR_BODY_H;
        yMax = BOTTOM_Y;
      }
    } else if (topOk && bottomOk) {
      yMin = TOP_Y;
      yMax = BOTTOM_Y;
    } else if (topOk) {
      yMin = TOP_Y;
    } else if (bottomOk) {
      yMax = BOTTOM_Y;
    }

    const y = clamp(point.y, yMin, yMax);
    lot.moveCar(id, x, y);

    if (!blocked && onAisle(y) && Math.abs(point.x - x) > COL_TRANSITION) {
      // Out of the stall: the car no longer holds it.
      lot.releaseSpots(id);
      this.#mode = HORIZONTAL;
    }
    return null;
  }

  /**
   * Horizontal mode: slide along the aisle (snapping near columns, never
   * passing), and turn into a stall when pulled up or down at a column.
   *
   * @param {Point} point
   * @returns {string|null} the parked car to flash, if the stall is taken
   */
  #moveHorizontal(point) {
    const lot = this.#lot;
    const id = this.#id;
    lot.releaseSpots(id);

    const col = nearestCol(point.x, lot.layout.colX);
    const colX = lot.layout.colX[col];
    const targetX = Math.abs(point.x - colX) < COL_SNAP ? colX : point.x;
    const x = lot.clampAisleX(id, targetX);
    lot.moveCar(id, x, AISLE_Y);

    const dy = point.y - AISLE_Y;
    if (Math.abs(dy) > ROW_THRESHOLD && Math.abs(x - colX) < ALIGN_TOLERANCE) {
      const row = dy < 0 ? ROW_TOP : ROW_BOTTOM;
      if (lot.spotFree(id, row, col)) {
        this.#mode = VERTICAL;
        this.#col = col;
      } else {
        return lot.occupant(row, col);
      }
    }
    return null;
  }

  /**
   * Release: park the car where it ended up. In vertical mode it parks in
   * the stall it's closer to if that stall is free, otherwise it settles on
   * the aisle at its column. In horizontal mode it stays on the aisle.
   *
   * @returns {{click: boolean}} click is true if the pointer never moved
   *   far enough to drag (the caller opens the idea's popup)
   */
  end() {
    if (this.#ended) return { click: false };
    this.#ended = true;
    if (!this.#moved) return { click: true };
    this.#settle();
    return { click: false };
  }

  /**
   * The drag was interrupted (pointercancel, the window lost focus): settle
   * the car exactly as a release would, but never count it as a click.
   */
  cancel() {
    if (this.#ended) return;
    this.#ended = true;
    if (this.#moved) this.#settle();
  }

  /** Snap the car to a stall or the aisle after a drag. */
  #settle() {
    const lot = this.#lot;
    const id = this.#id;
    const car = lot.car(id);
    if (this.#mode === VERTICAL) {
      const col = this.#col;
      if (Math.abs(car.y - TOP_Y) < (AISLE_Y - TOP_Y) / 2 && lot.spotFree(id, ROW_TOP, col)) {
        lot.parkAt(id, ROW_TOP, col);
      } else if (Math.abs(car.y - BOTTOM_Y) < (BOTTOM_Y - AISLE_Y) / 2 && lot.spotFree(id, ROW_BOTTOM, col)) {
        lot.parkAt(id, ROW_BOTTOM, col);
      } else {
        lot.releaseSpots(id);
        lot.moveCar(id, lot.layout.colX[col], AISLE_Y);
      }
    } else {
      lot.releaseSpots(id);
      lot.moveCar(id, lot.clampAisleX(id, car.x), AISLE_Y);
    }
  }
}
