/**
 * storage.js — JunkyardStore: saves the junkyard in localStorage without
 * ever letting a storage error break the page.
 *
 * Role: used by main.js (load at startup) and ParkingLotApp (save after each
 * change). localStorage can be missing, can throw just from being read
 * (blocked site data), or can refuse writes (private mode, quota). Every
 * access is wrapped; callers get a `problem` or a boolean instead of an
 * exception. Tested in tests/storage.test.js with fake storages.
 */

import { STORAGE_KEY } from './config.js';
import { Junkyard } from './junkyard.js';

/**
 * Read window.localStorage. A function, not a value, because in some
 * browsers merely touching the property throws a SecurityError.
 *
 * @returns {Storage|undefined}
 */
function defaultStorage() {
  return globalThis.localStorage;
}

export class JunkyardStore {
  /** @type {() => (Storage|undefined)} */
  #getStorage;
  /** @type {string} */
  #key;
  /** @type {Storage|null|undefined} undefined until probed, null if unusable */
  #storage;

  /**
   * @param {object} [options]
   * @param {() => (Storage|undefined)} [options.getStorage]  returns the storage to use
   * @param {string} [options.key]  key the junkyard is saved under
   */
  constructor({ getStorage = defaultStorage, key = STORAGE_KEY } = {}) {
    this.#getStorage = getStorage;
    this.#key = key;
  }

  /**
   * The storage, if it exists and accepts a test write; probed once.
   *
   * @returns {Storage|null}
   */
  #resolve() {
    if (this.#storage !== undefined) return this.#storage;
    try {
      const storage = this.#getStorage();
      if (!storage) {
        this.#storage = null;
      } else {
        const probe = `${this.#key}:probe`;
        storage.setItem(probe, '1');
        storage.removeItem(probe);
        this.#storage = storage;
      }
    } catch {
      this.#storage = null;
    }
    return this.#storage;
  }

  /**
   * Whether saving works in this browser. False in private modes that
   * refuse writes and when site data is blocked.
   *
   * @returns {boolean}
   */
  get available() {
    return this.#resolve() !== null;
  }

  /**
   * Load the saved junkyard.
   *
   * @returns {{junkyard: Junkyard, problem: null | 'unavailable' | 'corrupt'}}
   *   an empty junkyard whenever there's a problem
   */
  load() {
    const storage = this.#resolve();
    if (!storage) return { junkyard: new Junkyard(), problem: 'unavailable' };
    let raw;
    try {
      raw = storage.getItem(this.#key);
    } catch {
      return { junkyard: new Junkyard(), problem: 'unavailable' };
    }
    return Junkyard.fromJSON(raw);
  }

  /**
   * Save the junkyard.
   *
   * @param {Junkyard} junkyard
   * @returns {boolean} true if it was written
   */
  save(junkyard) {
    const storage = this.#resolve();
    if (!storage) return false;
    try {
      storage.setItem(this.#key, JSON.stringify(junkyard));
      return true;
    } catch {
      return false;
    }
  }
}
