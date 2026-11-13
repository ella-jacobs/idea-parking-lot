/**
 * ideas-source.js — fetches ideas.md and reports what went wrong, if
 * anything, in a form the page can explain.
 *
 * Role: called once by main.js at startup. It never throws: a missing file,
 * a network failure or a file with no ideas all come back as a `problem`,
 * so the page always draws the lot and shows a message (copy.js) instead
 * of going blank. fetch is passed in so tests/ideas-source.test.js can fake
 * it.
 */

import { IDEAS_URL } from './config.js';
import { parseIdeas } from './ideas-parser.js';

/**
 * @typedef {{kind: 'unreachable', detail: string} | {kind: 'empty'}} LoadProblem
 */

/**
 * Fetch and parse ideas.md.
 *
 * @param {typeof fetch | undefined} fetchImpl  usually the browser's fetch
 * @param {string} [url]  path to the ideas file
 * @returns {Promise<{
 *   ideas: import('./ideas-parser.js').Idea[],
 *   warnings: string[],
 *   problem: LoadProblem | null
 * }>}
 */
export async function loadIdeas(fetchImpl, url = IDEAS_URL) {
  const unreachable = (detail) => ({ ideas: [], warnings: [], problem: { kind: 'unreachable', detail } });
  if (typeof fetchImpl !== 'function') return unreachable('this browser cannot fetch files');

  let response;
  try {
    // "no-cache" still uses the cache but checks with the server first, so
    // an edited ideas.md shows up on the next reload.
    response = await fetchImpl(url, { cache: 'no-cache' });
  } catch {
    return unreachable('network error');
  }
  if (!response.ok) return unreachable(`HTTP ${response.status}`);

  let text;
  try {
    text = await response.text();
  } catch {
    return unreachable('the file could not be read');
  }

  const { ideas, warnings } = parseIdeas(text);
  return { ideas, warnings, problem: ideas.length === 0 ? { kind: 'empty' } : null };
}
