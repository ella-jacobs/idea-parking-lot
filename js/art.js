/**
 * art.js — the pixel-art car and the lot background, described as data.
 *
 * Role: returns plain shape objects ({ tag, attrs, children?, text? }) that
 * LotView turns into SVG elements with createElementNS/setAttribute. Keeping
 * the drawing as data means it can be tested without a browser, and idea
 * text (the plate) is only ever a text node, never parsed as markup.
 *
 * Every coordinate and color here is the original page's drawing, unchanged.
 * Car coordinates are in the car's own 50x80 box (center 25,40); lot
 * coordinates are in the lot's viewBox. These view-only drawing values live
 * here rather than in config.js because nothing else needs them.
 */

import { shade } from './color.js';
import { COL_WIDTH, LOT_HEIGHT, LOT_MARGIN, PLATE_TEXT_WIDTH } from './config.js';

/**
 * @typedef {object} Shape
 * @property {string} tag  SVG element name: rect, line, polygon, text or g
 * @property {Record<string, string|number>} attrs  attribute name -> value
 * @property {Shape[]} [children]  child shapes (for g)
 * @property {string}  [text]      text content (for text)
 */

// Fixed car colors.
const TIRE = '#0a0a0a';
const GLASS = '#3a5570';
const GLASS_GLARE = '#5d7a95';
const HEADLIGHT = '#FDF6DA';
const TAILLIGHT = '#E3001B';
const PLATE_BG = '#FDF6DA';
const PLATE_INK = '#000';

// How much darker the roof/hood/trunk (DARK) and the roof seam (DARKER) are.
const DARK = 0.35;
const DARKER = 0.55;

// Lot colors.
const ASPHALT = '#2a2a2a';
const SPECKLE = '#333';
const CURB = '#1a1a1a';
const STRIPE = '#F5C518';
const PAINT = '#FDF6DA';
const IN_SIGN = '#3EC1C7';
const OUT_SIGN = '#E3001B';
const SIGN_INK = '#1a1a1a';

const PIXEL_FONT = "'Press Start 2P', monospace";

// Curbs: a 14-unit dark strip along the top and bottom, with a yellow
// triangle every 24 units.
const CURB_HEIGHT = 14;
const STRIPE_STEP = 24;

// Stall rows: stall lines run from y1 to y2; a closing line runs along the
// curb side of each row.
const STALL_ROWS = [
  { y1: 20, y2: 130, curbY: 20 },
  { y1: 190, y2: 300, curbY: 300 },
];

// Aisle center line: 16-unit dashes every 32 units, 2 units thick at y 159.
const DASH_Y = 159;
const DASH_LENGTH = 16;
const DASH_STEP = 32;

// Hand-placed asphalt speckles (2x2) from the original, plus a repeating
// pattern past x = 480 for wider lots.
const SPECKLE_SEEDS = [
  [50, 40], [180, 70], [320, 55], [420, 90], [100, 160], [260, 150], [400, 170],
  [70, 240], [220, 260], [350, 230], [450, 280],
];
const SPECKLE_REPEAT_FROM = 480;
const SPECKLE_REPEAT_STEP = 80;
const SPECKLE_REPEAT = [[20, 60], [10, 155], [30, 265]];

/**
 * A rect shape. Without `fill` it takes its color from the enclosing group,
 * as the original's speckles and aisle dashes did.
 *
 * @returns {Shape}
 */
function rect(x, y, width, height, fill, extra = {}) {
  const attrs = { x, y, width, height, ...extra };
  if (fill !== undefined) attrs.fill = fill;
  return { tag: 'rect', attrs };
}

/**
 * Font size for a plate of `length` characters. Up to 7 characters use the
 * original's three hand-picked sizes; longer plates shrink so the text
 * stays inside the plate (the pixel font is monospace, 1em per character).
 *
 * @param {number} length  number of characters on the plate
 * @returns {number} font size in car units
 */
export function plateFontSize(length) {
  if (!(length > 5)) return 4.5; // also catches 0 and NaN
  if (length <= 6) return 3.8;
  return Math.min(3.2, PLATE_TEXT_WIDTH / length);
}

/**
 * The car drawing for one idea, back to front, in the car's 50x80 box with
 * the nose at the top. LotView positions and turns it with carTransform().
 *
 * @param {string} color  body color, "#RRGGBB" (already validated)
 * @param {string} plate  plate text, drawn as a text node
 * @returns {Shape[]}
 * @throws {TypeError} if color isn't a hex color
 */
export function carShapes(color, plate) {
  const dark = shade(color, DARK);
  const darker = shade(color, DARKER);
  return [
    rect(0, 14, 6, 14, TIRE), // front wheels
    rect(44, 14, 6, 14, TIRE),
    rect(0, 52, 6, 14, TIRE), // back wheels
    rect(44, 52, 6, 14, TIRE),
    rect(4, 8, 42, 64, color, { class: 'car-body' }),
    rect(6, 9, 38, 3, dark), // front bumper
    rect(8, 9, 4, 2, HEADLIGHT),
    rect(38, 9, 4, 2, HEADLIGHT),
    rect(9, 14, 32, 10, GLASS), // windshield
    rect(9, 14, 32, 2, GLASS_GLARE),
    rect(9, 24, 32, 22, dark), // roof
    rect(24, 24, 2, 22, darker), // roof seam
    rect(9, 46, 32, 8, GLASS), // rear window
    rect(6, 56, 38, 12, dark), // trunk
    rect(8, 65, 4, 3, TAILLIGHT),
    rect(38, 65, 4, 3, TAILLIGHT),
    rect(11, 60, 28, 8, PLATE_BG, { stroke: PLATE_INK, 'stroke-width': 0.4 }),
    {
      tag: 'text',
      attrs: {
        x: 25,
        y: 66,
        'font-family': PIXEL_FONT,
        'font-size': plateFontSize(Array.from(plate).length),
        fill: PLATE_INK,
        'text-anchor': 'middle',
      },
      text: plate,
    },
  ];
}

/**
 * Yellow curb triangles along one curb, every STRIPE_STEP units. The last
 * one is cut off at the lot's right edge.
 *
 * @param {number} width  lot width
 * @param {number} yBase  top of the curb strip
 * @returns {Shape[]}
 */
function curbStripes(width, yBase) {
  const stripes = [];
  for (let i = 0; i * STRIPE_STEP < width; i++) {
    const xBase = i * STRIPE_STEP;
    const half = STRIPE_STEP / 2;
    const apex = i === 0 ? 0 : xBase - half;
    const points = xBase + half > width
      ? `${width},${yBase} ${width},${yBase + 2} ${apex},${yBase + CURB_HEIGHT}`
      : `${xBase},${yBase} ${xBase + half},${yBase} ${apex},${yBase + CURB_HEIGHT}`;
    stripes.push({ tag: 'polygon', attrs: { points } });
  }
  return stripes;
}

/**
 * An entrance/exit sign: a small colored box with a label.
 *
 * @returns {Shape} a g containing the box and its text
 */
function sign(x, fill, label, ink) {
  return {
    tag: 'g',
    attrs: {},
    children: [
      rect(x, 146, 26, 28, fill, { stroke: SIGN_INK, 'stroke-width': 2 }),
      {
        tag: 'text',
        attrs: { x: x + 13, y: 164, 'font-family': PIXEL_FONT, 'font-size': 6, fill: ink, 'text-anchor': 'middle' },
        text: label,
      },
    ],
  };
}

/**
 * The lot background for a given layout: asphalt, speckles, curbs, stall
 * lines, the dashed aisle line, aisle arrows and the IN/OUT signs.
 *
 * @param {import('./geometry.js').LotLayout} layout
 * @returns {Shape[]}
 */
export function lotShapes(layout) {
  const { width, numCols, rightEdge } = layout;

  const speckles = SPECKLE_SEEDS
    .filter(([x]) => x < width)
    .map(([x, y]) => rect(x, y, 2, 2));
  for (let x = SPECKLE_REPEAT_FROM; x < width; x += SPECKLE_REPEAT_STEP) {
    for (const [dx, y] of SPECKLE_REPEAT) speckles.push(rect(x + dx, y, 2, 2));
  }

  const curbs = [0, LOT_HEIGHT - CURB_HEIGHT].map((yBase) => ({
    tag: 'g',
    attrs: {},
    children: [
      rect(0, yBase, width, CURB_HEIGHT, CURB),
      { tag: 'g', attrs: { fill: STRIPE }, children: curbStripes(width, yBase) },
    ],
  }));

  const stallRows = STALL_ROWS.map(({ y1, y2, curbY }) => {
    const lines = [{ tag: 'line', attrs: { x1: LOT_MARGIN, y1: curbY, x2: rightEdge, y2: curbY } }];
    for (let c = 0; c <= numCols; c++) {
      const x = LOT_MARGIN + c * COL_WIDTH;
      lines.push({ tag: 'line', attrs: { x1: x, y1, x2: x, y2 } });
    }
    return {
      tag: 'g',
      attrs: { stroke: PAINT, 'stroke-width': 2, 'shape-rendering': 'crispEdges' },
      children: lines,
    };
  });

  const dashes = [];
  for (let x = LOT_MARGIN; x + DASH_LENGTH <= rightEdge; x += DASH_STEP) {
    dashes.push(rect(x, DASH_Y, DASH_LENGTH, 2));
  }

  return [
    rect(0, 0, width, LOT_HEIGHT, ASPHALT),
    { tag: 'g', attrs: { fill: SPECKLE }, children: speckles },
    ...curbs,
    ...stallRows,
    { tag: 'g', attrs: { fill: STRIPE }, children: dashes },
    // Decorative "this way" arrows at the aisle entrance.
    {
      tag: 'g',
      attrs: { fill: PAINT, opacity: 0.5 },
      children: [
        { tag: 'polygon', attrs: { points: '62,142 70,138 70,146' } },
        { tag: 'polygon', attrs: { points: '62,178 70,174 70,182' } },
      ],
    },
    sign(6, IN_SIGN, 'IN', SIGN_INK),
    sign(width - 32, OUT_SIGN, 'OUT', PAINT),
  ];
}
