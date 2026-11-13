/**
 * lot-view.js — LotView: draws the lot and its cars as SVG and turns pointer
 * input into DragSession calls.
 *
 * Role: the DOM side of the lot. It reads car positions from ParkingLot,
 * builds SVG elements from the shape data in art.js, and on each pointer
 * move asks the current DragSession to move the car, then redraws just that
 * car. Opening a popup is left to the onOpen callback (ParkingLotApp).
 *
 * Idea text reaches the DOM only through textContent (plates via the shape
 * data's `text`), never innerHTML. Pointer events (not mouse events) are
 * used so a car can be dragged with a finger as well as a mouse. Each car
 * is also a focusable button: Tab reaches it, Enter or Space opens it.
 */

import { carShapes, lotShapes } from './art.js';
import { CRASH_FLASH_MS, LOT_HEIGHT } from './config.js';
import { carLabel } from './copy.js';
import { DragSession } from './drag.js';
import { carTransform } from './geometry.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Append SVG elements for a list of shape descriptions (see art.js).
 *
 * @param {Element} parent
 * @param {import('./art.js').Shape[]} shapes
 */
function appendShapes(parent, shapes) {
  for (const shape of shapes) {
    const el = document.createElementNS(SVG_NS, shape.tag);
    for (const [name, value] of Object.entries(shape.attrs)) el.setAttribute(name, String(value));
    if (shape.text !== undefined) el.textContent = shape.text;
    if (shape.children) appendShapes(el, shape.children);
    parent.appendChild(el);
  }
}

export class LotView {
  /** @type {SVGSVGElement} */
  #svg;
  /** @type {SVGGElement} */
  #background;
  /** @type {SVGGElement} */
  #carsGroup;
  /** @type {import('./parking-lot.js').ParkingLot} */
  #lot;
  /** @type {Map<string, import('./ideas-parser.js').Idea>} */
  #ideas;
  /** @type {(id: string, carEl: SVGGElement, fromKeyboard: boolean) => void} */
  #onOpen;
  /** @type {Map<string, SVGGElement>} car id -> its <g> */
  #carEls = new Map();
  /** @type {DragSession|null} the drag in progress */
  #session = null;
  /** @type {number|null} the pointer that started it; other pointers are ignored */
  #pointerId = null;
  /** @type {string|null} car last pressed with a pointer, to recognize its click event */
  #pressedId = null;

  /**
   * @param {object} options
   * @param {SVGSVGElement} options.svg         the #lot element
   * @param {SVGGElement}   options.background  group for the asphalt, lines and signs
   * @param {SVGGElement}   options.carsGroup   group for the cars
   * @param {import('./parking-lot.js').ParkingLot} options.lot
   * @param {Map<string, import('./ideas-parser.js').Idea>} options.ideas  by id
   * @param {(id: string, carEl: SVGGElement, fromKeyboard: boolean) => void} options.onOpen
   *   a car was clicked, or activated from the keyboard or a screen reader
   */
  constructor({ svg, background, carsGroup, lot, ideas, onOpen }) {
    this.#svg = svg;
    this.#background = background;
    this.#carsGroup = carsGroup;
    this.#lot = lot;
    this.#ideas = ideas;
    this.#onOpen = onOpen;

    // Moves and releases are tracked on the window, so a drag keeps working
    // when the pointer leaves the car or the lot.
    window.addEventListener('pointermove', (e) => this.#handleMove(e));
    window.addEventListener('pointerup', (e) => this.#handleUp(e));
    window.addEventListener('pointercancel', (e) => this.#handleCancel(e));
    window.addEventListener('blur', () => this.#cancelDrag());
  }

  /**
   * Draw everything from scratch: background sized to the lot, then every
   * car. Used at startup and when the lot grows.
   */
  render() {
    const { width } = this.#lot.layout;
    this.#background.replaceChildren();
    appendShapes(this.#background, lotShapes(this.#lot.layout));
    this.#svg.setAttribute('viewBox', `0 0 ${width} ${LOT_HEIGHT}`);
    // aspect-ratio keeps the SVG's height in step with its width as the lot grows.
    this.#svg.style.aspectRatio = `${width} / ${LOT_HEIGHT}`;

    this.#carsGroup.replaceChildren();
    this.#carEls.clear();
    for (const id of this.#lot.carIds()) this.addCar(id);
  }

  /**
   * Draw one car at its current position.
   *
   * @param {string} id  must be on the lot and in the ideas map
   */
  addCar(id) {
    const idea = this.#ideas.get(id);
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'car');
    g.dataset.id = id;
    // A keyboard-reachable button named "PLATE: title" for screen readers.
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', carLabel(idea));
    appendShapes(g, carShapes(idea.color, idea.plate));
    g.addEventListener('pointerdown', (e) => this.#handleDown(e, id));
    g.addEventListener('keydown', (e) => this.#handleKey(e, id, g));
    g.addEventListener('click', (e) => this.#handleClick(e, id, g));
    this.#carEls.set(id, g);
    this.#carsGroup.appendChild(g);
    this.#position(id);
  }

  /**
   * Remove a car's drawing (it went to the junkyard).
   *
   * @param {string} id
   */
  removeCar(id) {
    this.#carEls.get(id)?.remove();
    this.#carEls.delete(id);
  }

  /**
   * Move a car's drawing to its model position.
   *
   * @param {string} id
   */
  #position(id) {
    const car = this.#lot.car(id);
    const el = this.#carEls.get(id);
    if (car && el) el.setAttribute('transform', carTransform(car.x, car.y, car.rotated));
  }

  /**
   * The original crash effect: outline the parked car in red and brighten
   * it for CRASH_FLASH_MS. Instant on and off; no transition.
   *
   * @param {string} id
   */
  #flashCrash(id) {
    const el = this.#carEls.get(id);
    if (!el) return;
    el.classList.add('crash');
    setTimeout(() => el.classList.remove('crash'), CRASH_FLASH_MS);
  }

  /**
   * Convert a pointer event's screen position into lot coordinates, using
   * the SVG's current screen matrix, so resizing the window (even mid-drag)
   * can't throw the mapping off.
   *
   * @param {PointerEvent} event
   * @returns {{x: number, y: number}|null} null if the SVG isn't rendered
   */
  #toLotPoint(event) {
    const matrix = this.#svg.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }

  /** Enter or Space on a focused car opens its popup, like a click. */
  #handleKey(event, id, carEl) {
    if ((event.key !== 'Enter' && event.key !== ' ') || event.repeat || this.#session) return;
    event.preventDefault(); // Space would otherwise scroll the page
    this.#onOpen(id, carEl, true);
  }

  /**
   * Screen readers activate a role="button" with a bare click event and no
   * pointer press, so open on those. A click that ends a real press is
   * ignored: pointerup already handled it (and a drag must not open it).
   */
  #handleClick(event, id, carEl) {
    const fromPointer = Boolean(event.pointerType) || this.#pressedId === id;
    this.#pressedId = null;
    if (!fromPointer) this.#onOpen(id, carEl, true);
  }

  /** Press on a car: start a drag session (it may turn out to be a click). */
  #handleDown(event, id) {
    this.#pressedId = id;
    if (!event.isPrimary || event.button !== 0 || this.#session) return;
    const point = this.#toLotPoint(event);
    if (!point) return;
    // Stops the browser starting a text selection or a native drag.
    event.preventDefault();
    this.#session = new DragSession(this.#lot, id, point);
    this.#pointerId = event.pointerId;
  }

  /** Pointer moved: drive the car (only for the pointer that started the drag). */
  #handleMove(event) {
    if (!this.#session || event.pointerId !== this.#pointerId) return;
    const point = this.#toLotPoint(event);
    if (!point) return;
    const { moved, crash } = this.#session.move(point);
    if (!moved) return;
    const id = this.#session.id;
    this.#carEls.get(id)?.classList.add('dragging');
    this.#position(id);
    if (crash) this.#flashCrash(crash);
  }

  /** Pointer released: park the car, or open its popup if it was a click. */
  #handleUp(event) {
    if (!this.#session || event.pointerId !== this.#pointerId) return;
    const session = this.#finishDrag();
    const { click } = session.end();
    this.#position(session.id);
    if (click) this.#onOpen(session.id, this.#carEls.get(session.id), false);
  }

  /** The browser took the pointer away (e.g. a system gesture). */
  #handleCancel(event) {
    if (event.pointerId === this.#pointerId) this.#cancelDrag();
  }

  /** End an interrupted drag: settle the car where a release would. */
  #cancelDrag() {
    if (!this.#session) return;
    const session = this.#finishDrag();
    session.cancel();
    this.#position(session.id);
  }

  /**
   * Clear the drag state and the dragging style.
   *
   * @returns {DragSession} the session that was in progress
   */
  #finishDrag() {
    const session = this.#session;
    this.#carEls.get(session.id)?.classList.remove('dragging');
    this.#session = null;
    this.#pointerId = null;
    return session;
  }
}
