/**
 * junkyard.js — the ideas taken off the lot, in the order the user keeps
 * them.
 *
 * Role: pure state for ParkingLotApp and JunkyardDialog. Holds idea ids
 * (not array indexes, which break as soon as ideas.md is edited) and knows
 * how to save and read itself as JSON. JunkyardStore does the actual
 * localStorage access. Tested in tests/junkyard.test.js.
 */

import { STORAGE_VERSION } from './config.js';

/**
 * Unique, non-empty string ids from any iterable, in first-seen order.
 *
 * @param {Iterable<unknown>} values
 * @returns {{ids: string[], dropped: number}} the ids, and how many values were skipped
 */
function cleanIds(values) {
  const ids = [];
  let dropped = 0;
  for (const value of values) {
    if (typeof value === 'string' && value !== '' && !ids.includes(value)) ids.push(value);
    else dropped++;
  }
  return { ids, dropped };
}

export class Junkyard {
  /** @type {string[]} every junked id, including ids no longer in ideas.md */
  #order;

  /**
   * @param {Iterable<unknown>} [ids]  saved order; duplicates and non-strings are dropped
   */
  constructor(ids = []) {
    this.#order = cleanIds(ids).ids;
  }

  /**
   * Read a saved junkyard. Never throws: anything unusable is dropped and
   * reported as a problem so the caller can log it.
   *
   * @param {string|null|undefined} raw  what localStorage returned
   * @returns {{junkyard: Junkyard, problem: null | 'corrupt'}}
   */
  static fromJSON(raw) {
    if (raw === null || raw === undefined || raw === '') return { junkyard: new Junkyard(), problem: null };
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return { junkyard: new Junkyard(), problem: 'corrupt' };
    }
    // A bare array is accepted as the order, for hand-edited storage.
    const order = Array.isArray(data) ? data : data?.order;
    if (!Array.isArray(order)) return { junkyard: new Junkyard(), problem: 'corrupt' };
    const { ids, dropped } = cleanIds(order);
    return { junkyard: new Junkyard(ids), problem: dropped > 0 ? 'corrupt' : null };
  }

  /**
   * @param {string} id
   * @returns {boolean} whether the idea is in the junkyard
   */
  has(id) {
    return this.#order.includes(id);
  }

  /**
   * Junk an idea: it goes to the bottom of the list, as in the original.
   *
   * @param {string} id
   * @returns {boolean} false if it was already junked
   */
  add(id) {
    if (this.has(id)) return false;
    this.#order.push(id);
    return true;
  }

  /**
   * Bring an idea back out of the junkyard.
   *
   * @param {string} id
   * @returns {boolean} false if it wasn't junked
   */
  remove(id) {
    const index = this.#order.indexOf(id);
    if (index < 0) return false;
    this.#order.splice(index, 1);
    return true;
  }

  /**
   * Drag-to-reorder: the dragged id takes the target's position. Dragging
   * down lands it just after the target, dragging up just before, which is
   * what the original's remove-then-insert-at-target-index did.
   *
   * @param {string} id        the row being dragged
   * @param {string} targetId  the row it was dropped on
   * @returns {boolean} whether anything moved
   */
  move(id, targetId) {
    if (id === targetId) return false;
    const from = this.#order.indexOf(id);
    const to = this.#order.indexOf(targetId);
    if (from < 0 || to < 0) return false;
    this.#order.splice(from, 1);
    this.#order.splice(to, 0, id);
    return true;
  }

  /**
   * @returns {string[]} a copy of every junked id, in order
   */
  ids() {
    return [...this.#order];
  }

  /**
   * The junked ids that still match an idea in ideas.md, in order. Ids for
   * ideas that were removed from the file stay saved but aren't shown, so a
   * half-edited or briefly empty file can't wipe the junkyard.
   *
   * @param {Iterable<string>} knownIds  ids of the ideas currently in the file
   * @returns {string[]}
   */
  visible(knownIds) {
    const known = knownIds instanceof Set ? knownIds : new Set(knownIds);
    return this.#order.filter((id) => known.has(id));
  }

  /**
   * Called by JSON.stringify.
   *
   * @returns {{version: number, order: string[]}}
   */
  toJSON() {
    return { version: STORAGE_VERSION, order: this.ids() };
  }
}
