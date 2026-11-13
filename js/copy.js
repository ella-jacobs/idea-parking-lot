/**
 * copy.js — every piece of page text that is built in code.
 *
 * Role: fixed text lives in index.html; text that depends on data (a count,
 * a load problem) is made here, so all of it can be read and reworded in
 * one place. The "// ... //" lines follow the original's empty-junkyard
 * message. Pure functions; tested in tests/copy.test.js.
 */

import { IDEAS_URL } from './config.js';

/**
 * The count at the end of the footer. The original had "12 IDEAS" typed
 * in; this counts the ideas in the file (junked ones included, as the
 * typed-in number did).
 *
 * @param {number} count
 * @returns {string} e.g. "8 IDEAS", "1 IDEA"
 */
export function ideaCountLabel(count) {
  return `${count} ${count === 1 ? 'IDEA' : 'IDEAS'}`;
}

/**
 * The line shown above the lot when ideas.md couldn't be used.
 *
 * @param {import('./ideas-source.js').LoadProblem | null} problem
 * @param {string} [url]
 * @returns {string} message, or '' when there is no problem
 */
export function problemMessage(problem, url = IDEAS_URL) {
  if (!problem) return '';
  if (problem.kind === 'empty') return `// no ideas in ${url} yet. add a ### heading for each one //`;
  return `// couldn't load ${url} (${problem.detail}). serve this folder and reload //`;
}

/** Shown if starting the page fails in a way nothing else caught. */
export const STARTUP_FAILED = '// the lot could not start. the browser console has details //';

/**
 * Accessible name for a car, read by screen readers when it gets focus.
 *
 * @param {{plate: string, title: string}} idea
 * @returns {string} e.g. "RECIPE: Recipe Scaler"
 */
export function carLabel(idea) {
  return `${idea.plate}: ${idea.title}`;
}
