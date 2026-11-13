/**
 * storage.test.js — JunkyardStore against fake storages: working, missing,
 * blocked (reading the property throws), full (writes throw), and holding
 * corrupt data (DESIGN.md E11, E12, E14).
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { JunkyardStore } from '../js/storage.js';
import { Junkyard } from '../js/junkyard.js';
import { STORAGE_KEY } from '../js/config.js';

/** In-memory stand-in for window.localStorage. */
class MemoryStorage {
  constructor(entries = {}) {
    this.map = new Map(Object.entries(entries));
  }
  getItem(key) {
    return this.map.has(key) ? this.map.get(key) : null;
  }
  setItem(key, value) {
    this.map.set(key, String(value));
  }
  removeItem(key) {
    this.map.delete(key);
  }
}

/** Storage that reads fine but refuses every write (quota full, Safari private mode). */
class FullStorage extends MemoryStorage {
  setItem() {
    throw new DOMException('quota exceeded', 'QuotaExceededError');
  }
}

test('saves and loads a junkyard under the namespaced key', () => {
  const storage = new MemoryStorage();
  const store = new JunkyardStore({ getStorage: () => storage });
  assert.equal(store.save(new Junkyard(['B', 'A'])), true);
  assert.ok(storage.getItem(STORAGE_KEY));
  const { junkyard, problem } = store.load();
  assert.equal(problem, null);
  assert.deepEqual(junkyard.ids(), ['B', 'A']);
});

test('nothing saved yet: empty junkyard, no problem, storage available', () => {
  const store = new JunkyardStore({ getStorage: () => new MemoryStorage() });
  const { junkyard, problem } = store.load();
  assert.deepEqual(junkyard.ids(), []);
  assert.equal(problem, null);
  assert.equal(store.available, true);
});

test('the availability probe leaves nothing behind', () => {
  const storage = new MemoryStorage();
  const store = new JunkyardStore({ getStorage: () => storage });
  assert.equal(store.available, true);
  assert.equal(storage.map.size, 0);
});

test('E11: reading localStorage throws (blocked site data): unavailable, never throws', () => {
  const store = new JunkyardStore({
    getStorage: () => {
      throw new DOMException('denied', 'SecurityError');
    },
  });
  assert.equal(store.available, false);
  const { junkyard, problem } = store.load();
  assert.deepEqual(junkyard.ids(), []);
  assert.equal(problem, 'unavailable');
  assert.equal(store.save(new Junkyard(['A'])), false);
});

test('E11: no localStorage at all: unavailable', () => {
  const store = new JunkyardStore({ getStorage: () => undefined });
  assert.equal(store.available, false);
  assert.equal(store.load().problem, 'unavailable');
});

test('E11: writes throw (storage full): unavailable, save reports false', () => {
  const store = new JunkyardStore({ getStorage: () => new FullStorage() });
  assert.equal(store.available, false);
  assert.equal(store.save(new Junkyard(['A'])), false);
});

test('E11: a write that starts failing later makes save return false', () => {
  const storage = new MemoryStorage();
  const store = new JunkyardStore({ getStorage: () => storage });
  assert.equal(store.available, true);
  storage.setItem = () => {
    throw new DOMException('quota exceeded', 'QuotaExceededError');
  };
  assert.equal(store.save(new Junkyard(['A'])), false);
});

test('E12: corrupt saved data: empty junkyard and a "corrupt" problem', () => {
  const store = new JunkyardStore({ getStorage: () => new MemoryStorage({ [STORAGE_KEY]: '{oops' }) });
  const { junkyard, problem } = store.load();
  assert.deepEqual(junkyard.ids(), []);
  assert.equal(problem, 'corrupt');
});

test('E12: getItem itself throwing counts as unavailable', () => {
  const storage = new MemoryStorage();
  storage.getItem = () => {
    throw new Error('boom');
  };
  const store = new JunkyardStore({ getStorage: () => storage });
  assert.equal(store.load().problem, 'unavailable');
});

test("E14: the original page's index-based keys are not read", () => {
  const storage = new MemoryStorage({ 'parking-archived': '[0,3]', 'parking-junkyard-order': '[3,0]' });
  const store = new JunkyardStore({ getStorage: () => storage });
  assert.deepEqual(store.load().junkyard.ids(), []);
});
