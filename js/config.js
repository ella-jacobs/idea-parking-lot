/**
 * config.js — every tunable number and fixed setting in one place.
 *
 * Role: imported by the pure modules (geometry, parking lot, drag rules,
 * parser, storage) and the views. Holds no state and touches no DOM.
 *
 * Units: all positions are SVG user units in the lot's viewBox, not screen
 * pixels. The lot is 320 units tall and grows wider a column at a time; the
 * browser scales the whole SVG to the window, so these numbers never change
 * with screen size.
 */

/** Height of the lot's viewBox. The width depends on the column count. */
export const LOT_HEIGHT = 320;

/**
 * The three rows a car can be in. Rows 0 and 2 are stalls; row 1 is the
 * aisle. The numbering (rather than 0/1 for stalls) matches the original
 * and lets "the row between two stalls" be plain arithmetic.
 */
export const ROW_TOP = 0;
export const ROW_AISLE = 1;
export const ROW_BOTTOM = 2;

/** Car center y in each row. */
export const TOP_Y = 65;
export const AISLE_Y = 160;
export const BOTTOM_Y = 245;

/** Spacing between stall centers, and the empty margin left and right of them. */
export const COL_WIDTH = 80;
export const LOT_MARGIN = 40;

/**
 * Fewest columns the lot is drawn with. The original placement table
 * (INITIAL_PLACEMENTS) reaches column 5, so in practice the lot is never
 * narrower than 6 columns; that quirk is kept on purpose (see DESIGN.md).
 */
export const MIN_COLS = 5;

/**
 * Closest two car centers may be on the aisle. Cars are 50 units wide, so
 * 60 leaves a visible gap; it is also how close an aisle car may sit to a
 * column before it blocks cars in that column from crossing.
 */
export const MIN_AISLE_GAP = 60;

/**
 * Leftmost car center on the aisle (the IN sign and arrows sit left of it).
 * The rightmost is the same distance in from the right edge.
 */
export const AISLE_X_MIN = 65;

/** Height of a car's body; a blocked car stops this far short of the aisle. */
export const CAR_BODY_H = 64;

/** Size of a car's local drawing box; its center is the car's position. */
export const CAR_W = 50;
export const CAR_H = 80;

/**
 * Drag tuning, all in viewBox units:
 * - DRAG_START_DISTANCE: pointer travel before a press counts as a drag,
 *   so a slightly shaky click still opens the popup.
 * - ROW_THRESHOLD: how far above or below the aisle the pointer must pull
 *   before a car on the aisle turns into a stall.
 * - COL_SNAP: within this distance of a column, a car on the aisle snaps to
 *   it, which makes re-parking easy.
 * - COL_TRANSITION: how far sideways the pointer must pull before a car that
 *   has reached the aisle starts driving along it.
 */
export const DRAG_START_DISTANCE = 3;
export const ROW_THRESHOLD = 22;
export const COL_SNAP = 14;
export const COL_TRANSITION = 22;

/**
 * Tolerances for reading a car's row from its y position: within
 * ROW_TOLERANCE of a stall row counts as parked there, within
 * AISLE_TOLERANCE of the aisle counts as on it. Positions are clamped
 * exactly, so these only absorb floating-point noise.
 */
export const ROW_TOLERANCE = 5;
export const AISLE_TOLERANCE = 2;

/**
 * A car on the aisle must be within this many units of a column's center
 * (in practice: snapped to it by COL_SNAP) before it can turn into a stall.
 */
export const ALIGN_TOLERANCE = 2;

/**
 * Where the search for a free aisle spot starts, measured from AISLE_X_MIN.
 * Only used if every stall is taken, which the growing lot should prevent.
 */
export const AISLE_PARK_OFFSET = 30;

/** How many gaps the aisle search tries before giving up and overlapping. */
export const AISLE_PARK_TRIES = 30;

/**
 * Starting stalls for the first 12 ideas, in file order, kept from the
 * original layout: top row columns 0-3, bottom row 0-3, then columns 4 and
 * 5 top and bottom. Ideas after the 12th take the first free stall.
 */
export const INITIAL_PLACEMENTS = Object.freeze([
  { row: ROW_TOP, col: 0 }, { row: ROW_TOP, col: 1 }, { row: ROW_TOP, col: 2 }, { row: ROW_TOP, col: 3 },
  { row: ROW_BOTTOM, col: 0 }, { row: ROW_BOTTOM, col: 1 }, { row: ROW_BOTTOM, col: 2 }, { row: ROW_BOTTOM, col: 3 },
  { row: ROW_TOP, col: 4 }, { row: ROW_BOTTOM, col: 4 },
  { row: ROW_TOP, col: 5 }, { row: ROW_BOTTOM, col: 5 },
]);

/** How long a parked car flashes red when another car tries to pull in. */
export const CRASH_FLASH_MS = 250;

/**
 * License plates: at most 8 characters (the longest a real plate usually
 * gets). The plate's text area is 26 units wide (28 minus a unit of
 * padding each side), which plateFontSize() uses to keep any plate inside.
 */
export const MAX_PLATE_LENGTH = 8;
export const PLATE_TEXT_WIDTH = 26;

/** Plate used when neither a plate nor a usable title word is given. */
export const DEFAULT_PLATE = 'IDEA';

/** Title used for a `###` heading with no text. */
export const UNTITLED = 'Untitled';

/** Label used for a bare-URL link with no [label]. */
export const DEFAULT_LINK_LABEL = 'LINK';

/** URL schemes a link may use. Relative URLs are always allowed. */
export const ALLOWED_LINK_PROTOCOLS = Object.freeze(['http:', 'https:', 'mailto:']);

/**
 * Car colors for ideas without a valid `color:` line: the colors the
 * original lot's cars used (Haribo, teal and purple families), minus clay.
 * fallbackColor() picks one by plate so a car keeps its color across loads.
 */
export const FALLBACK_COLORS = Object.freeze([
  '#E8609A', '#E3001B', '#F5841F', '#F5C518', '#3AAA6A', '#5EC4CC',
  '#1F8A9E', '#005CA9', '#9A3DBF', '#5E4B8A', '#9B87C4',
]);

/** Where the ideas come from, relative to index.html. */
export const IDEAS_URL = 'ideas.md';

/**
 * localStorage key for the junkyard. Namespaced because every project
 * served at http://localhost:8000 shares one origin, and so one storage.
 * The original's index-based keys are deliberately not read (DESIGN.md E14).
 */
export const STORAGE_KEY = 'idea-parking-lot:junkyard';

/** Version written with the saved junkyard, for any future format change. */
export const STORAGE_VERSION = 1;
