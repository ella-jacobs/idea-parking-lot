/**
 * copy.test.js — page text built in code: the footer count, load-problem
 * messages and car labels.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { carLabel, ideaCountLabel, problemMessage } from '../js/copy.js';

test('ideaCountLabel: plural except for exactly one', () => {
  assert.equal(ideaCountLabel(8), '8 IDEAS');
  assert.equal(ideaCountLabel(1), '1 IDEA');
  assert.equal(ideaCountLabel(0), '0 IDEAS');
});

test('problemMessage: one message per problem, none when all is well', () => {
  assert.equal(problemMessage(null), '');
  assert.match(problemMessage({ kind: 'empty' }), /no ideas in ideas\.md/);
  assert.match(problemMessage({ kind: 'unreachable', detail: 'HTTP 404' }), /couldn't load ideas\.md \(HTTP 404\)/);
});

test('carLabel: plate, then title', () => {
  assert.equal(carLabel({ plate: 'RECIPE', title: 'Recipe Scaler' }), 'RECIPE: Recipe Scaler');
});
