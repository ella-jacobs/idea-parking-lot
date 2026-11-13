/**
 * ideas-parser.test.js — the ideas.md format: headings, the optional
 * plate/color/link lines, body text, and every malformed-input case from
 * DESIGN.md (E2, E5-E10). Also checks the repo's own sample ideas.md.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseIdeas, safeHref, plainText, derivePlate } from '../js/ideas-parser.js';
import { fallbackColor } from '../js/color.js';

/** Parse and return the only idea, failing if there isn't exactly one. */
function one(markdown) {
  const { ideas } = parseIdeas(markdown);
  assert.equal(ideas.length, 1, `expected one idea, got ${ideas.length}`);
  return ideas[0];
}

test('a heading with plate, color, link and body becomes one idea', () => {
  const idea = one([
    '### Recipe Scaler',
    'plate: RECIPE',
    'color: #E8609A',
    'link: [DEMO](https://example.com/recipes)',
    '',
    'Paste a recipe and rescale it.',
  ].join('\n'));
  assert.deepEqual({ ...idea, links: [...idea.links] }, {
    id: 'RECIPE',
    plate: 'RECIPE',
    color: '#E8609A',
    title: 'Recipe Scaler',
    body: 'Paste a recipe and rescale it.',
    links: [{ label: 'DEMO', url: 'https://example.com/recipes' }],
  });
});

test('several headings become several ideas, in file order', () => {
  const { ideas } = parseIdeas('### One\nplate: A1\n\n### Two\nplate: B2\n\n### Three\nplate: C3\n');
  assert.deepEqual(ideas.map((i) => i.title), ['One', 'Two', 'Three']);
});

test('text before the first ### heading is ignored', () => {
  const { ideas, warnings } = parseIdeas('# Parking Lot\n\nIntro text.\n\n## Ideas\n\n### Only\nBody.');
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].body, 'Body.');
  assert.deepEqual(warnings, []);
});

test('a # or ## heading ends the current idea and its text is ignored', () => {
  const { ideas } = parseIdeas('### First\nBody one.\n\n## Done\nOld notes.\n\n### Second\nBody two.');
  assert.deepEqual(ideas.map((i) => [i.title, i.body]), [['First', 'Body one.'], ['Second', 'Body two.']]);
});

test('E2: an empty or blank file gives no ideas and no warnings', () => {
  for (const text of ['', '   \n\n  \t\n', null, undefined]) {
    assert.deepEqual(parseIdeas(text), { ideas: [], warnings: [] });
  }
});

test('E2: text with no ### headings gives no ideas and says why', () => {
  const { ideas, warnings } = parseIdeas('# My ideas\n\n- one\n- two\n');
  assert.equal(ideas.length, 0);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /###/);
});

test('###Title without a space is not a heading (CommonMark), #### is body text', () => {
  const { ideas } = parseIdeas('###NoSpace\n\n### Real\n#### Sub heading\nText.');
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].body, 'Sub heading\nText.');
});

test('closing hashes on a heading are dropped; a # inside the title is kept', () => {
  assert.equal(one('### Learn C# ###').title, 'Learn C#');
});

test('Windows line endings and a byte-order mark are handled', () => {
  const idea = one('﻿### Title\r\nplate: WIN\r\n\r\nLine one\r\nline two\r\n');
  assert.equal(idea.plate, 'WIN');
  assert.equal(idea.body, 'Line one line two');
});

test('### inside a fenced code block is not a heading', () => {
  const { ideas } = parseIdeas('### Real\n```\n### not an idea\n```\n');
  assert.equal(ideas.length, 1);
  assert.equal(ideas[0].body, '### not an idea');
});

test('body: adjacent lines join, blank lines separate paragraphs', () => {
  const idea = one('### T\nFirst line\nsecond line.\n\n\nNew paragraph.\n\n');
  assert.equal(idea.body, 'First line second line.\n\nNew paragraph.');
});

test('body: list items keep their own lines', () => {
  const idea = one('### T\nIntro:\n- one\n- two\n  continued\n1. numbered');
  assert.equal(idea.body, 'Intro:\n- one\n- two continued\n1. numbered');
});

test('body: inline markdown shows as plain text', () => {
  const idea = one('### ~~Old~~ **New** name\n**Bold** and __also__, `code`, [a link](https://x.example) and ~~gone~~.');
  assert.equal(idea.title, 'Old New name');
  assert.equal(idea.body, 'Bold and also, code, a link and gone.');
});

test('body: single * and _ are left alone', () => {
  assert.equal(one('### T\nsnake_case_name and 2*3*4').body, 'snake_case_name and 2*3*4');
});

test('body: an idea with no body has an empty body', () => {
  assert.equal(one('### Just a title\nplate: JUST').body, '');
});

test('metadata keys are case-insensitive and may have blank lines between them', () => {
  const idea = one('### T\nPLATE: abc\n\nColour: #3aaa6a\n\nBody.');
  assert.equal(idea.plate, 'ABC');
  assert.equal(idea.color, '#3AAA6A');
  assert.equal(idea.body, 'Body.');
});

test('a key: value line after the body starts is body text', () => {
  const idea = one('### T\nplate: ONE\nBody first.\ncolor: #000000');
  assert.equal(idea.body, 'Body first. color: #000000');
  assert.notEqual(idea.color, '#000000');
});

test('other "Word:" lines right after the heading are body, not metadata', () => {
  assert.equal(one('### T\nNote: remember this.').body, 'Note: remember this.');
});

test('a repeated plate or color line: the last one wins, with a warning', () => {
  const { ideas, warnings } = parseIdeas('### T\nplate: ONE\nplate: TWO\n');
  assert.equal(ideas[0].plate, 'TWO');
  assert.equal(warnings.length, 1);
});

test('plates are uppercased and inner spaces collapsed', () => {
  assert.equal(one('### T\nplate:   my   car ').plate, 'MY CAR');
});

test('E6: a plate over 8 characters is cut to 8, with a warning naming the line', () => {
  const { ideas, warnings } = parseIdeas('### T\nplate: SUPERCALIFRAGILISTIC');
  assert.equal(ideas[0].plate, 'SUPERCAL');
  assert.match(warnings[0], /line 2/);
});

test('E6: plate length counts characters, not UTF-16 units', () => {
  assert.equal(one('### T\nplate: 🚗🚗🚗🚗🚗🚗🚗🚗🚗🚗').plate, '🚗'.repeat(8));
});

test('missing plate: taken from the first real word of the title', () => {
  assert.equal(one('### Recipe Scaler').plate, 'RECIPE');
  assert.equal(one('### A plant app').plate, 'PLANT');
  assert.equal(one('### Go').plate, 'GO');
  assert.equal(one('### Plant-watering reminder').plate, 'PLANT');
  assert.equal(one('### Bicycleroutes').plate, 'BICYCLER');
});

test('derivePlate: a title with no letters or digits gets the default plate', () => {
  assert.equal(derivePlate('!!! ???'), 'IDEA');
  assert.equal(derivePlate(''), 'IDEA');
});

test('E5: a very long title is kept in full', () => {
  const long = 'Word '.repeat(80).trim();
  assert.equal(one(`### ${long}`).title, long);
});

test('an empty ### heading gets the title "Untitled" and a warning', () => {
  const { ideas, warnings } = parseIdeas('###\nplate: NONE\nBody.');
  assert.equal(ideas[0].title, 'Untitled');
  assert.equal(ideas[0].plate, 'NONE');
  assert.equal(warnings.length, 1);
});

test('E7: duplicate plates both show, but get distinct ids', () => {
  const { ideas, warnings } = parseIdeas('### A\nplate: SOUP\n### B\nplate: soup\n### C\nplate: SOUP');
  assert.deepEqual(ideas.map((i) => i.plate), ['SOUP', 'SOUP', 'SOUP']);
  assert.deepEqual(ideas.map((i) => i.id), ['SOUP', 'SOUP~2', 'SOUP~3']);
  assert.equal(warnings.length, 2);
});

test('E7: a written plate that looks like a generated id still gets a unique id', () => {
  const { ideas } = parseIdeas('### A\nplate: SOUP~2\n### B\nplate: SOUP\n### C\nplate: SOUP');
  assert.equal(new Set(ideas.map((i) => i.id)).size, 3);
});

test('E8: missing color: a palette color chosen by id', () => {
  const idea = one('### Recipe Scaler\nplate: RECIPE');
  assert.equal(idea.color, fallbackColor('RECIPE'));
});

test('E8: invalid color: palette color plus a warning', () => {
  const { ideas, warnings } = parseIdeas('### T\nplate: P\ncolor: tomato');
  assert.equal(ideas[0].color, fallbackColor('P'));
  assert.match(warnings[0], /color/);
});

test('E9: HTML in titles and bodies is kept as literal text, not removed or decoded', () => {
  const idea = one('### <img src=x onerror=alert(1)>\nplate: XSS\n<script>alert("hi")</script> &amp; more');
  assert.equal(idea.title, '<img src=x onerror=alert(1)>');
  assert.equal(idea.body, '<script>alert("hi")</script> &amp; more');
});

test('links: a bare URL gets the label LINK; several links keep their order', () => {
  const idea = one('### T\nlink: https://example.com/a\nlink: [SECOND](https://example.com/b)');
  assert.deepEqual(idea.links.map((l) => [l.label, l.url]), [
    ['LINK', 'https://example.com/a'],
    ['SECOND', 'https://example.com/b'],
  ]);
});

test('links: relative URLs and URLs with parentheses are kept', () => {
  const idea = one('### T\nlink: [NOTES](notes/plan.html)\nlink: [WIKI](https://en.wikipedia.org/wiki/Foo_(bar))');
  assert.deepEqual(idea.links.map((l) => l.url), ['notes/plan.html', 'https://en.wikipedia.org/wiki/Foo_(bar)']);
});

test('links: an empty [] label falls back to LINK', () => {
  assert.equal(one('### T\nlink: [](https://example.com)').links[0].label, 'LINK');
});

test('E10: javascript:, data: and disguised schemes are dropped with a warning', () => {
  const { ideas, warnings } = parseIdeas([
    '### T',
    'link: [A](javascript:alert(1))',
    'link: [B](JaVaScRiPt:alert(1))',
    'link: data:text/html,<script>alert(1)</script>',
    'link: [C](java\tscript:alert(1))',
    'link: [OK](https://example.com)',
  ].join('\n'));
  assert.deepEqual(ideas[0].links.map((l) => l.label), ['OK']);
  assert.equal(warnings.length, 4);
});

test('links: a link line that is neither [label](url) nor one URL is dropped with a warning', () => {
  const { ideas, warnings } = parseIdeas('### T\nlink: my site https://example.com');
  assert.equal(ideas[0].links.length, 0);
  assert.equal(warnings.length, 1);
});

test('safeHref: allows http, https, mailto and relative; rejects the rest', () => {
  assert.equal(safeHref('https://example.com'), 'https://example.com');
  assert.equal(safeHref('  http://example.com/x  '), 'http://example.com/x');
  assert.equal(safeHref('mailto:someone@example.com'), 'mailto:someone@example.com');
  assert.equal(safeHref('../other/page.html'), '../other/page.html');
  assert.equal(safeHref('//example.com/x'), '//example.com/x');
  for (const bad of ['javascript:alert(1)', ' javascript:alert(1)', 'vbscript:x', 'data:text/html,x',
    'file:///etc/passwd', '', '   ', null]) {
    assert.equal(safeHref(bad), null, `input ${String(bad)}`);
  }
});

test('plainText strips image syntax down to its alt text', () => {
  assert.equal(plainText('see ![a car](car.png) here'), 'see a car here');
});

test('parsed ideas are frozen, so views cannot change them by accident', () => {
  const idea = one('### T\nlink: https://example.com');
  assert.ok(Object.isFrozen(idea));
  assert.ok(Object.isFrozen(idea.links));
  assert.ok(Object.isFrozen(idea.links[0]));
});

test("the repo's sample ideas.md parses cleanly: 8 ideas, unique plates, no warnings", () => {
  const text = readFileSync(new URL('../ideas.md', import.meta.url), 'utf8');
  const { ideas, warnings } = parseIdeas(text);
  assert.deepEqual(warnings, []);
  assert.equal(ideas.length, 8);
  assert.equal(new Set(ideas.map((i) => i.plate)).size, 8);
  for (const idea of ideas) {
    assert.ok(idea.body.length > 0, `${idea.plate} has a body`);
    assert.match(idea.color, /^#[0-9A-F]{6}$/);
  }
});
