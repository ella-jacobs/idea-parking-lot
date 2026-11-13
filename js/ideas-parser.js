/**
 * ideas-parser.js — turns ideas.md into the list of ideas the lot parks.
 *
 * Role: the markdown file is the source of truth and the page mirrors it.
 * parseIdeas() is pure (text in, ideas and warnings out) and never throws on
 * bad input: anything it can't use is skipped or replaced with a default,
 * and described in a warning that the boot code logs. The format is
 * documented in the README and DESIGN.md; tests in
 * tests/ideas-parser.test.js.
 *
 * Nothing here escapes or strips HTML. Idea text is kept exactly as written
 * and the views only ever display it with textContent, which is what makes
 * markup in an idea harmless.
 */

import { fallbackColor, normalizeColor } from './color.js';
import {
  ALLOWED_LINK_PROTOCOLS, DEFAULT_LINK_LABEL, DEFAULT_PLATE, MAX_PLATE_LENGTH, UNTITLED,
} from './config.js';

/**
 * @typedef {object} IdeaLink
 * @property {string} label  link text shown in the popup
 * @property {string} url    href, already checked by safeHref()
 */

/**
 * @typedef {object} Idea
 * @property {string} id     stable key for the junkyard: the plate, made unique
 * @property {string} plate  license plate text, uppercase, at most 8 characters
 * @property {string} color  body color, "#RRGGBB"
 * @property {string} title  popup heading
 * @property {string} body   popup text; "\n" separates lines, "\n\n" paragraphs
 * @property {ReadonlyArray<IdeaLink>} links
 */

// An ATX heading: up to 3 spaces of indent, 1-6 #'s, then a space or the
// end of the line (CommonMark: "###Title" is not a heading).
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/;
// An optional closing run of #'s, which must follow a space ("C#" stays).
const CLOSING_HASHES = /(?:^|[ \t]+)#+$/;
// Opening or closing line of a fenced code block.
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
// A metadata line right after a heading.
const META = /^(plate|colou?r|link)[ \t]*:[ \t]*(.*)$/i;
// A list item, which starts its own line in the body instead of joining.
const LIST_ITEM = /^([-*+]|\d{1,9}[.)])[ \t]/;
// [label](url); the url is everything up to the last ")" so URLs that
// contain parentheses survive.
const MARKDOWN_LINK = /^\[(.*?)\]\((.*)\)$/;
// Words for a plate made from the title (letters and digits, any script).
const WORD = /[\p{L}\p{N}]+/gu;
// A made-up plate prefers the first word at least this long ("A plant app" -> PLANT).
const MIN_PLATE_WORD = 3;

/**
 * Show inline markdown as the plain text it would render to: links and
 * images become their text, and paired **, __, ~~ and ` markers are dropped.
 * Single * and _ are left alone so snake_case and 2*3 survive.
 *
 * @param {string} text  one line of markdown
 * @returns {string} trimmed plain text
 */
export function plainText(text) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '$2')
    .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim();
}

/**
 * Check a link target. The WHATWG URL parser decides the scheme, so tricks
 * like "java\tscript:" or leading spaces resolve exactly as the browser
 * would resolve them in an href.
 *
 * @param {unknown} raw  the URL as written
 * @returns {string|null} the trimmed URL if it is relative or uses an
 *   allowed scheme (http, https, mailto); otherwise null
 */
export function safeHref(raw) {
  if (typeof raw !== 'string') return null;
  const url = raw.trim();
  if (url === '') return null;
  let parsed;
  try {
    // The base only matters for relative URLs, which inherit its https: scheme.
    parsed = new URL(url, 'https://relative.invalid/');
  } catch {
    return null;
  }
  return ALLOWED_LINK_PROTOCOLS.includes(parsed.protocol) ? url : null;
}

/**
 * A plate made from a title: its first word of 3+ letters or digits (or its
 * first word, if none is that long), uppercased and cut to the plate length.
 *
 * @param {string} title
 * @returns {string} plate, or DEFAULT_PLATE if the title has no usable word
 */
export function derivePlate(title) {
  const words = title.toUpperCase().match(WORD) ?? [];
  const word = words.find((w) => Array.from(w).length >= MIN_PLATE_WORD) ?? words[0];
  return word ? Array.from(word).slice(0, MAX_PLATE_LENGTH).join('') : DEFAULT_PLATE;
}

/**
 * Split the file into idea blocks: one per `###` heading, holding the
 * heading text and the raw lines under it. Lines before the first `###`,
 * and under any `#`/`##` heading, belong to no block and are dropped.
 *
 * @param {string[]} lines
 * @returns {{heading: string, lineNo: number, lines: string[]}[]}
 */
function splitBlocks(lines) {
  const blocks = [];
  let current = null;
  let fence = null;
  lines.forEach((line, index) => {
    const fenceMatch = FENCE.exec(line);
    if (fence || fenceMatch) {
      if (!fence) fence = fenceMatch[1];
      else if (fenceMatch && fenceMatch[1].startsWith(fence[0]) && fenceMatch[1].length >= fence.length) fence = null;
      current?.lines.push(line);
      return;
    }
    const heading = HEADING.exec(line);
    const level = heading ? heading[1].length : 0;
    if (level === 3) {
      const text = (heading[2] ?? '').replace(CLOSING_HASHES, '');
      current = { heading: text, lineNo: index + 1, lines: [] };
      blocks.push(current);
    } else if (level === 1 || level === 2) {
      current = null;
    } else {
      current?.lines.push(line);
    }
  });
  return blocks;
}

/**
 * Body lines -> display text. Adjacent lines join into one paragraph, as in
 * markdown; blank lines separate paragraphs; list items and deeper headings
 * start their own line; fenced code is kept line for line without the fences.
 *
 * @param {string[]} lines
 * @returns {string}
 */
function bodyText(lines) {
  const out = [];
  let joinable = false;
  let fence = null;
  for (const raw of lines) {
    const line = raw.trim();
    const fenceMatch = FENCE.exec(raw);
    if (fence) {
      if (fenceMatch && fenceMatch[1].startsWith(fence[0]) && fenceMatch[1].length >= fence.length) fence = null;
      else out.push(raw.trimEnd());
      joinable = false;
      continue;
    }
    if (fenceMatch) {
      fence = fenceMatch[1];
      joinable = false;
      continue;
    }
    if (line === '') {
      if (out.length > 0 && out.at(-1) !== '') out.push('');
      joinable = false;
      continue;
    }
    const heading = HEADING.exec(line);
    const text = plainText(heading ? (heading[2] ?? '').replace(CLOSING_HASHES, '') : line);
    if (joinable && !heading && !LIST_ITEM.test(line)) {
      out[out.length - 1] += ` ${text}`;
    } else {
      out.push(text);
    }
    joinable = !heading;
  }
  while (out.at(-1) === '') out.pop();
  return out.join('\n');
}

/**
 * Read one `link:` value.
 *
 * @param {string} value  "[LABEL](url)" or a bare URL
 * @returns {{link: IdeaLink}|{error: string}}
 */
function parseLink(value) {
  let label = DEFAULT_LINK_LABEL;
  let url;
  const markdown = MARKDOWN_LINK.exec(value);
  if (markdown) {
    label = plainText(markdown[1]) || DEFAULT_LINK_LABEL;
    url = markdown[2].trim().replace(/^<(.*)>$/, '$1');
  } else if (/^\S+$/.test(value)) {
    url = value;
  } else {
    return { error: 'write links as [LABEL](url) or as a single URL' };
  }
  const href = safeHref(url);
  if (!href) return { error: `only http, https, mailto and relative links are allowed, so "${url}" was dropped` };
  return { link: Object.freeze({ label, url: href }) };
}

/**
 * Build one idea from a block.
 *
 * @param {{heading: string, lineNo: number, lines: string[]}} block
 * @param {Set<string>} usedIds  ids taken by earlier ideas; this one's is added
 * @param {string[]} warnings    appended to
 * @returns {Idea}
 */
function buildIdea(block, usedIds, warnings) {
  const warn = (offset, message) => warnings.push(`ideas.md line ${block.lineNo + offset}: ${message}`);

  let title = plainText(block.heading);
  if (!title) {
    warn(0, `### heading has no text, so the idea is called "${UNTITLED}"`);
    title = UNTITLED;
  }

  let plate = null;
  let color = null;
  const links = [];
  let i = 0;
  for (; i < block.lines.length; i++) {
    const line = block.lines[i].trim();
    if (line === '') continue;
    const meta = META.exec(line);
    if (!meta) break;
    const key = meta[1].toLowerCase();
    const value = meta[2].trim();
    const offset = i + 1;
    if (key === 'plate') {
      if (plate !== null) warn(offset, 'plate is given twice; using this one');
      plate = { value, offset };
    } else if (key === 'link') {
      const result = parseLink(value);
      if (result.link) links.push(result.link);
      else warn(offset, result.error);
    } else {
      if (color !== null) warn(offset, 'color is given twice; using this one');
      color = { value, offset };
    }
  }

  let plateText = plate ? plate.value.replace(/\s+/g, ' ').toUpperCase() : '';
  if (plate && Array.from(plateText).length > MAX_PLATE_LENGTH) {
    const cut = Array.from(plateText).slice(0, MAX_PLATE_LENGTH).join('');
    warn(plate.offset, `plate "${plateText}" is longer than ${MAX_PLATE_LENGTH} characters, so it shows as "${cut}"`);
    plateText = cut;
  }
  if (!plateText) plateText = derivePlate(title);

  let id = plateText;
  for (let n = 2; usedIds.has(id); n++) id = `${plateText}~${n}`;
  if (id !== plateText) {
    warn(0, `plate "${plateText}" is already used by an earlier idea; both cars show it`);
  }
  usedIds.add(id);

  let colorHex = null;
  if (color) {
    colorHex = normalizeColor(color.value);
    if (!colorHex) warn(color.offset, `color "${color.value}" isn't a #RGB or #RRGGBB hex color, so a palette color is used`);
  }

  return Object.freeze({
    id,
    plate: plateText,
    color: colorHex ?? fallbackColor(id),
    title,
    body: bodyText(block.lines.slice(i)),
    links: Object.freeze(links),
  });
}

/**
 * Parse ideas.md.
 *
 * @param {unknown} markdown  file contents (null/undefined count as empty)
 * @returns {{ideas: Idea[], warnings: string[]}} ideas in file order, and a
 *   human-readable warning for everything that was skipped or defaulted
 */
export function parseIdeas(markdown) {
  const text = String(markdown ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const warnings = [];
  const usedIds = new Set();
  const ideas = splitBlocks(text.split('\n')).map((block) => buildIdea(block, usedIds, warnings));
  if (ideas.length === 0 && text.trim() !== '') {
    warnings.push('ideas.md has no "### " headings, so there are no ideas to park');
  }
  return { ideas, warnings };
}
