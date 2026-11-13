/**
 * safety.test.js — static checks behind DESIGN.md E9 (HTML in idea text):
 * idea text must only ever reach the page through textContent, so no
 * module may use an HTML-parsing sink, and the page may not run inline
 * script. A future edit that reaches for innerHTML fails here.
 *
 * Run: node --test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const jsFiles = readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js'));

// Comments may mention these by name (several explain why they're avoided),
// so strip comments before looking.
function code(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('there are modules to check', () => {
  assert.ok(jsFiles.length >= 10, `found ${jsFiles.length}`);
});

for (const file of jsFiles) {
  test(`${file}: no HTML-parsing or code-evaluating sinks`, () => {
    const source = code(readFileSync(new URL(`js/${file}`, root), 'utf8'));
    for (const sink of [/\.innerHTML\b/, /\.outerHTML\b/, /insertAdjacentHTML/, /document\.write/, /\beval\s*\(/, /new\s+Function\b/, /createContextualFragment/]) {
      assert.doesNotMatch(source, sink);
    }
  });
}

test('index.html: no inline scripts or inline event handlers', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8');
  for (const tag of html.match(/<script\b[^>]*>/g) ?? []) assert.match(tag, /\bsrc=/, tag);
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
});

test('index.html: a Content-Security-Policy that allows no inline script', () => {
  const html = readFileSync(new URL('index.html', root), 'utf8');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
  assert.ok(csp, 'CSP meta tag present');
  assert.match(csp, /default-src 'self'/);
  assert.doesNotMatch(csp, /unsafe-inline|unsafe-eval/);
});
