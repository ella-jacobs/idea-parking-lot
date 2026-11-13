/**
 * main.js — entry point: loads ideas.md and the saved junkyard, then starts
 * the app.
 *
 * Role: loaded by index.html as an ES module, so it runs after the page is
 * parsed. It's the only file that looks elements up by id. Whatever goes
 * wrong (no ideas.md, an empty one, blocked storage, an unexpected error),
 * the lot is still drawn and a message explains what happened; the page
 * never goes blank.
 *
 *   JunkyardStore.load() ─┐
 *   loadIdeas(fetch) ─────┴─> new ParkingLotApp(...).start()
 */

import { ParkingLotApp } from './app.js';
import { STARTUP_FAILED, problemMessage } from './copy.js';
import { loadIdeas } from './ideas-source.js';
import { log } from './log.js';
import { JunkyardStore } from './storage.js';

/**
 * Look up an element that index.html must contain.
 *
 * @param {string} id
 * @returns {HTMLElement}
 * @throws {Error} if it's missing, which means index.html and the script disagree
 */
function byId(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`index.html is missing #${id}`);
  return el;
}

/**
 * Look up the first element matching a selector that index.html must contain.
 *
 * @param {string} selector
 * @returns {HTMLElement}
 * @throws {Error} if nothing matches
 */
function bySelector(selector) {
  const el = document.querySelector(selector);
  if (!el) throw new Error(`index.html has no ${selector}`);
  return el;
}

/** @returns {import('./app.js').PageElements} */
function findElements() {
  return {
    pageContent: [bySelector('.header-row'), byId('status'), byId('file-warning'), byId('lot'), bySelector('footer')],
    lot: byId('lot'),
    lotBackground: byId('lot-bg'),
    cars: byId('cars'),
    ideaCount: byId('idea-count'),
    idea: {
      backdrop: byId('backdrop'),
      closeButton: byId('close'),
      title: byId('modal-title'),
      body: byId('modal-body'),
      links: byId('modal-links'),
      archiveButton: byId('archive-btn'),
    },
    junkyard: {
      backdrop: byId('junkyard-backdrop'),
      closeButton: byId('junkyard-close'),
      heading: byId('junkyard-heading'),
      openButton: byId('junkyard-btn'),
      count: byId('junkyard-count'),
      list: byId('junkyard-list'),
      empty: byId('junkyard-empty'),
      saveOff: byId('junkyard-save-off'),
    },
  };
}

/**
 * Show a one-line message above the lot.
 *
 * @param {string} text
 */
function showStatus(text) {
  const status = document.getElementById('status');
  if (!status) return;
  status.textContent = text;
  status.hidden = false;
}

/**
 * Boot the page.
 * Side effects: reads localStorage, fetches ideas.md, builds the lot.
 */
async function main() {
  const elements = findElements();

  const store = new JunkyardStore();
  const { junkyard, problem: storageProblem } = store.load();
  if (storageProblem === 'corrupt') log.warn('the saved junkyard was partly or wholly unreadable; unreadable entries were dropped');
  if (storageProblem === 'unavailable') log.warn('localStorage is unavailable, so the junkyard will reset when this tab closes');

  const { ideas, warnings, problem } = await loadIdeas(globalThis.fetch?.bind(globalThis));
  for (const warning of warnings) log.warn(warning);
  if (problem) {
    showStatus(problemMessage(problem));
    if (problem.kind === 'unreachable') log.error(`could not load ideas.md: ${problem.detail}`);
  }

  new ParkingLotApp({ ideas, junkyard, store, elements }).start();
}

main().catch((error) => {
  log.error(error);
  showStatus(STARTUP_FAILED);
});
