/**
 * ideas-source.test.js — loading ideas.md over HTTP and turning every
 * failure into a problem the page can explain (DESIGN.md E2, E3). Uses a
 * fake fetch, so no server is needed.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { loadIdeas, problemMessage } from '../js/ideas-source.js';

/** A fetch stand-in that answers every request with the given response. */
function fakeFetch({ status = 200, body = '', throws = null, textThrows = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (throws) throw throws;
    return {
      ok: status >= 200 && status < 300,
      status,
      text: async () => {
        if (textThrows) throw new Error('stream broke');
        return body;
      },
    };
  };
  return { fetchImpl, calls };
}

test('a good file gives its ideas and no problem', async () => {
  const { fetchImpl } = fakeFetch({ body: '### One\nplate: ONE\n\n### Two\nplate: TWO' });
  const result = await loadIdeas(fetchImpl);
  assert.equal(result.problem, null);
  assert.deepEqual(result.ideas.map((i) => i.plate), ['ONE', 'TWO']);
});

test('asks for ideas.md and revalidates, so edits show up on reload', async () => {
  const { fetchImpl, calls } = fakeFetch({ body: '### One' });
  await loadIdeas(fetchImpl);
  assert.equal(calls[0].url, 'ideas.md');
  assert.equal(calls[0].options.cache, 'no-cache');
});

test('parser warnings are passed through', async () => {
  const { fetchImpl } = fakeFetch({ body: '### One\ncolor: tomato' });
  const result = await loadIdeas(fetchImpl);
  assert.equal(result.warnings.length, 1);
});

test('E3: a missing file is "unreachable" with the HTTP status', async () => {
  const { fetchImpl } = fakeFetch({ status: 404, body: 'File not found' });
  const result = await loadIdeas(fetchImpl);
  assert.deepEqual(result.problem, { kind: 'unreachable', detail: 'HTTP 404' });
  assert.deepEqual(result.ideas, []);
});

test('E3: a network failure is "unreachable", never a thrown error', async () => {
  const { fetchImpl } = fakeFetch({ throws: new TypeError('Failed to fetch') });
  const result = await loadIdeas(fetchImpl);
  assert.deepEqual(result.problem, { kind: 'unreachable', detail: 'network error' });
});

test('E3: a body that fails to read is "unreachable"', async () => {
  const { fetchImpl } = fakeFetch({ textThrows: true });
  const result = await loadIdeas(fetchImpl);
  assert.equal(result.problem.kind, 'unreachable');
});

test('E3: no fetch at all (very old browser) is "unreachable"', async () => {
  const result = await loadIdeas(undefined);
  assert.equal(result.problem.kind, 'unreachable');
});

test('E2: an empty file is "empty"', async () => {
  const { fetchImpl } = fakeFetch({ body: '' });
  assert.deepEqual((await loadIdeas(fetchImpl)).problem, { kind: 'empty' });
});

test('E2: a file with text but no ### headings is "empty", with the parser warning', async () => {
  const { fetchImpl } = fakeFetch({ body: '<!doctype html><p>not markdown</p>' });
  const result = await loadIdeas(fetchImpl);
  assert.deepEqual(result.problem, { kind: 'empty' });
  assert.equal(result.warnings.length, 1);
});

test('problemMessage: one message per problem, none when all is well', () => {
  assert.equal(problemMessage(null), '');
  assert.match(problemMessage({ kind: 'empty' }), /ideas\.md/);
  assert.match(problemMessage({ kind: 'unreachable', detail: 'HTTP 404' }), /HTTP 404/);
});
