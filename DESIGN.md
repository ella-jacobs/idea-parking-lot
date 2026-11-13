# Design notes

How the parking lot is put together, and the edge cases it was designed
against. These notes were first written before the single-file original (the
first commit) was split into modules, so the tests could pin each case down
first, and have been kept in step with the code since.

## What the original does

One HTML file, about 1,100 lines, with inline CSS and JavaScript:

- An aerial, pixel-style parking lot drawn as SVG: asphalt, two rows of
  stalls, a center aisle with a dashed line, yellow-striped curbs, IN and OUT
  signs.
- Each idea in a hard-coded `IDEAS` array is a car with a license plate and a
  body color. Clicking a car opens a retro popup with the idea's title, body
  and links.
- Cars can be dragged, but only the way a car can drive: straight out of a
  stall into the aisle, along the aisle, then into another stall. Cars on the
  aisle can't pass each other, and pulling toward a taken stall flashes the
  parked car red ("crash").
- "Send to junkyard" takes a car off the lot. The junkyard is a popup list
  that can be reordered by dragging and has a "bring back" button per idea.
  The junkyard is saved in `localStorage`; car positions are not.
- The lot grows a column at a time when there are more ideas than stalls.

## The pieces

```
index.html ──> js/main.js   boot: load ideas.md, parse it, start the app,
                 │          or show a friendly message instead
                 ├─ js/ideas-source.js   fetch ideas.md; classify failures
                 ├─ js/ideas-parser.js   markdown -> Idea[] (+ warnings)    ─┐
                 ├─ js/storage.js        JunkyardStore: localStorage,       │
                 │                       never throws                       │ pure:
                 └─ js/app.js            ParkingLotApp: archive / restore   │ no DOM,
                      ├─ js/parking-lot.js  ParkingLot: stalls, cars,       │ tested
                      │                     placement, aisle clamping       │ with
                      ├─ js/drag.js         DragSession: the driving rules  │ node --test
                      ├─ js/junkyard.js     Junkyard: ordered junked ids    │
                      ├─ js/art.js          car + lot pixel art as data     │
                      ├─ js/color.js        hex parsing, shading, fallback  │
                      ├─ js/geometry.js     lot size, columns, rows         ─┘
                      ├─ js/lot-view.js     LotView: SVG rendering, pointer
                      │                     and keyboard input (DOM)
                      └─ js/dialogs.js      IdeaDialog, JunkyardDialog (DOM)

   js/config.js        every tunable number, the storage key, the palette
   js/copy.js          page text built in code (messages, the footer count)
   js/log.js           the one console helper
   js/file-warning.js  classic script: explains the blank page on file://
```

- **Model vs. view.** `ParkingLot`, `DragSession` and `Junkyard` hold all the
  state and rules and never touch the DOM, so the driving rules (L-shaped
  moves, no passing, crash, re-parking) run under `node --test`. `LotView`
  and the dialogs own the DOM: they turn pointer and key events into model
  calls and redraw from the model.
- **Art as data.** The car and lot drawings are returned by `art.js` as
  plain shape descriptions (`{ tag, attrs, children, text }`). The view turns
  them into SVG elements with `createElementNS` and `setAttribute`. That keeps
  the pixel art testable (stall lines, sign positions, plate text) and means
  no idea text ever goes through `innerHTML`.
- **Ideas from markdown.** The original's ideas were a JavaScript array that
  mirrored a markdown file by hand. Here `ideas.md` is the source of truth and
  the page reads it at load time, so there is one copy of the ideas, not two.
- **Ideas keyed by id, not index.** The original saved the junkyard as array
  indexes into `IDEAS`, which point at the wrong idea as soon as the list is
  edited. Each idea now has a stable id (its plate, made unique), and the
  junkyard stores ids.
- **Why ES modules, no build.** Splitting along model / view / storage lines
  makes each file readable on its own and lets the logic be tested without a
  browser, while staying a plain static site with no dependencies. The cost:
  ES modules (and `fetch`) don't work from `file://`, so local use needs a
  static server (`python3 -m http.server`).

### Data flow

```
boot    fetch ideas.md ──> parseIdeas() ──> ideas + warnings (warnings -> console)
        JunkyardStore.load() ──> Junkyard (ids)            corrupt/blocked -> empty
        ParkingLot.reset(ideas not in the junkyard) ──> LotView.render()

drag    pointerdown on a car ──> new DragSession(lot, id, point)
        pointermove ──> session.move(point) ──> LotView moves that one car
                                            └─> crash? LotView flashes the parked car
        pointerup   ──> session.end() ──> click? open IdeaDialog : car settles

junk    IdeaDialog "send to junkyard" ──> app.archive(id): lot.remove, junkyard.add,
                                          store.save, view removes the car
restore JunkyardDialog "bring back" ──> app.restore(id): junkyard.remove, store.save,
                                        lot.restore (may widen the lot -> full redraw)
```

## The `ideas.md` format

Designed to read naturally as markdown and to match the original's
`### Title` + body layout.

```markdown
# Anything up here is ignored (title, intro, notes to yourself)

### Recipe Scaler
plate: RECIPE
color: #E8609A
link: [EXAMPLE LINK](https://example.com)

Body text. Lines that are next to each other join into one paragraph,
like markdown. A blank line starts a new paragraph.

- List items stay on their own lines.

### Next idea
...
```

- Every `### ` heading starts an idea; its text is the title.
- `#` and `##` headings end the current idea, and text under them is ignored
  until the next `###`. Deeper headings (`####`) inside an idea are body text.
- Optional `key: value` lines right after the heading (blank lines allowed
  between them) set details. Keys are case-insensitive:
  - `plate:` the license plate. Uppercased; longer than 8 characters is cut
    to 8 with a warning. Missing: taken from the first word of the title.
  - `color:` `#RGB` or `#RRGGBB`. Missing or invalid: a color is picked from
    the lot's palette, the same one every time for the same plate.
  - `link:` `[LABEL](url)` or a bare URL (label `LINK`). Repeatable. Only
    `http:`, `https:`, `mailto:` and relative URLs are kept.
  - Once a body line appears, `key: value` lines are just body text.
- Inline markdown in titles and bodies (`**bold**`, `__bold__`,
  `~~strike~~`, `` `code` ``, `[text](url)`) shows as plain text. Single `*`
  and `_` are left alone so `snake_case` and `2*3` survive.
- `###` lines inside fenced code blocks are not headings.

## Edge cases and failure modes

Written before the restructure; each row names where it is handled and which
test file pins it (or "manual" where only a browser can check it).

| # | Case | Behavior | Where | Test |
|---|---|---|---|---|
| E1 | More ideas than stalls | The lot widens: columns = max(5, ceil(active ideas / 2)), and at least 6 so the original's placement table fits. It only grows during a session. If every stall is somehow full, a car is parked on the aisle at the first free gap instead of being lost | `columnsNeeded`, `ParkingLot.place` | geometry, parking-lot |
| E2 | Zero ideas (empty file, whitespace only, or no `###` headings) | The empty lot is still drawn, the footer says 0 IDEAS, and a message says how to add one. Never a blank page | `parseIdeas`, `loadIdeas`, `main.js` | ideas-parser, ideas-source |
| E3 | `ideas.md` missing, server error, network failure | Same empty lot plus a message saying `ideas.md` couldn't be loaded and why (HTTP status or network) | `loadIdeas`, `main.js` | ideas-source |
| E4 | Page opened from disk (`file://`) | ES modules are blocked there; a classic script still runs and shows how to serve the folder | `file-warning.js` | manual |
| E5 | Very long title | Kept in full. The popup and junkyard row wrap it, breaking a single very long word if it has to; the popup scrolls if it is taller than the window | `css/style.css` | manual |
| E6 | Very long plate | Cut to 8 characters with a warning. The plate font shrinks so any length fits the plate | `parseIdeas`, `plateFontSize` | ideas-parser, art |
| E7 | Duplicate plates | Both cars show the plate as written; the second gets an internal id like `SOUP~2` so the junkyard can tell them apart, plus a console warning | `parseIdeas` | ideas-parser |
| E8 | Missing or invalid color | Deterministic pick from the lot's palette, keyed by plate, so the car keeps its color between reloads. Invalid values also log a warning | `parseIdeas`, `fallbackColor` | ideas-parser, color |
| E9 | HTML in idea text (`<script>`, `<img onerror>`) | Shown literally. Titles, bodies, plates and labels only ever go through `textContent` or SVG text nodes; a test fails if any module uses `innerHTML`. A Content-Security-Policy blocks inline script as a second line of defense | `lot-view.js`, `dialogs.js`, `index.html` | safety, manual |
| E10 | Dangerous link (`javascript:`, `data:`, tab-split `java\tscript:`) | Dropped with a warning. URLs are checked with the WHATWG URL parser, which strips the same characters the browser would | `safeHref` | ideas-parser |
| E11 | `localStorage` blocked (private mode, disabled site data); even reading the property can throw | Every access is wrapped. The junkyard works for the session and the junkyard popup says it won't be kept | `JunkyardStore` | storage |
| E12 | Saved junkyard corrupt (bad JSON, wrong types, duplicates) | Bad entries dropped; unreadable data means an empty junkyard and a console warning. Never throws | `Junkyard.fromJSON`, `JunkyardStore` | junkyard, storage |
| E13 | Junkyard names ideas no longer in the file | Ignored on screen (not counted, not listed) but kept in storage, so a half-edited or temporarily empty `ideas.md` can't wipe the junkyard | `Junkyard.visible` | junkyard |
| E14 | Saved data from the original (index-based keys) | Ignored on purpose: indexes can't be mapped to ideas reliably. The new key is namespaced, since every local project shares the `localhost:8000` origin | `config.js` | storage |
| E15 | Drag released outside the lot or outside the window | Position is clamped to the lot on every move, so the car settles in a stall or on the aisle. `pointercancel` and window `blur` end the drag the same way as a release | `DragSession`, `LotView` | drag |
| E16 | Drag into a taken stall | The car can't enter; the parked car flashes red (the original's crash). Dropping between rows parks only in a free stall, otherwise the car stays on the aisle | `DragSession` | drag |
| E17 | Car on the aisle in front of a column | Blocks cars in that column from crossing the aisle, and cars on the aisle can't pass each other (60-unit minimum gap) | `ParkingLot.clampAisleX`, `aisleBlockedAt` | parking-lot, drag |
| E18 | Window resize, including mid-drag | The lot is one SVG with a viewBox, so it rescales on its own; pointer positions are converted with the current screen matrix on every move | `LotView` | manual |
| E19 | Phone width | Viewport meta (the original had none, so phones zoomed out to desktop width), header wraps, popups scroll. Pointer events instead of mouse events, so a car can be dragged by touch | `index.html`, `css/style.css`, `LotView` | manual |
| E20 | Keyboard or screen reader only | Each car is a focusable button named "PLATE: title". Enter or Space opens its popup (so does a screen reader's click, which has no pointer press); focus moves to the popup's heading, which has no ring, so mouse users see nothing new. Esc closes it and focus returns to the car (a mouse-opened popup leaves focus alone, as before). While a popup is open the rest of the page is inert, so Tab stays inside it | `LotView`, `dialogs.js` | manual |
| E21 | Junk the car whose popup is open, then bring it back | Popup closes, car leaves; "bring back" parks it in its preferred stall if free, else the first free one. If that needs another column the whole lot is redrawn (the original did the same) | `ParkingLotApp`, `ParkingLot.restore` | parking-lot |

### Bugs in the original, found while writing the table

Reading the original code against these cases turned up a few things that the
restructure fixes. They are listed so the change in behavior is on record.

1. **Dragging broke after junking anything.** The drag code looped over every
   car slot and read `.y`, but a junked idea's slot was `null` (or an empty
   hole, if it was junked before the page loaded). Once an idea was junked,
   the loop threw a `TypeError` on every mouse move and the dragged car
   didn't move. The model now only holds cars that are on the lot.
2. **Ghost stalls.** A car dragged straight down its own column (top stall
   to bottom stall, or out to the aisle and dropped there) never released the
   stall it started in, so that stall stayed "taken" by a car that had left.
   Dropping now re-syncs the car's stall.

Both were reproduced in headless Chrome on the first commit before fixing.
3. **Idea text through `innerHTML`.** Plates and titles were put into the
   car SVG and the junkyard list with template strings and `innerHTML`, so
   markup in an idea would be parsed as HTML. (The popup itself already used
   `textContent`.)
4. **Hard-coded count.** The footer said "12 IDEAS" as fixed text; it now
   counts the ideas in the file.

### Other changes in behavior

Small, deliberate differences from the original, beyond the fixes above:

- Only the primary mouse button starts a drag. In the original a right-click
  also opened the popup (along with the browser's context menu).
- Cars can be dragged by touch (pointer events instead of mouse events), and
  a drag interrupted by the browser settles the car instead of leaving it
  stuck to the pointer.
- Cars are reachable and operable from the keyboard and screen readers (E20).
- The page has a viewport meta tag, so phones lay it out at their own width
  (E19), and popups taller than the window scroll.
- An empty data: favicon stops the `/favicon.ico` 404 the original logged.

### Behavior kept on purpose

- Car positions aren't saved; a reload, or a restore that widens the lot,
  puts every car back in its starting stall.
- The first 12 ideas use the original's placement table (top row 0-3, bottom
  row 0-3, then columns 4 and 5), which also makes the lot at least 6 columns
  wide even though `MIN_COLS` is 5. After that, the first free stall wins.
- Bottom-row cars are turned 180°, so their plates read upside down, as seen
  from above.
- Pulling toward a taken stall re-triggers the crash flash on every pointer
  move, exactly as before.

## Motion and effects

No animation, transition or motion is added. The effects below all exist in
the original and are kept unchanged:

- **Crash flash:** the parked car gets a red outline and brighter fill for
  250 ms (`.car.crash`), applied and removed instantly.
- **Hover:** a cream outline on a car body; color changes on buttons and
  links.
- **Dragging:** the dragged car follows the pointer (direct manipulation);
  the cursor switches to `grabbing`.
- **Junkyard reordering:** the dragged row dims (`opacity: 0.35`) and the row
  under it turns yellow.

Keyboard focus on a car reuses the hover outline, so no new style is needed.
The popup's heading takes focus on open without a ring, so mouse users see
exactly what they saw before.

## Manual test checklist

What `node --test` can't reach. Each item was checked in headless Chrome
during the restructure; repeat them by hand after changing a view, the CSS or
index.html. Serve the folder (`python3 -m http.server 8000 --bind 127.0.0.1`)
and open <http://localhost:8000>.

1. **Look unchanged.** At a 1280x800 window with the sample ideas, the lot,
   an open popup and the open junkyard look exactly like the first commit's
   page. (Checked by pixel comparison of screenshots: identical.)
2. **Click vs. drag.** Click a car: its popup opens. Drag a car a little:
   no popup. Drag one out of its stall, along the aisle and into an empty
   stall: it parks there and its old stall can be used by another car.
3. **Crash.** Drive a car on the aisle under a taken stall and pull toward
   it: the parked car flashes red and the moving car stays on the aisle.
4. **No passing.** Put two cars on the aisle; neither can drive past the
   other.
5. **Release outside.** Drag a car and release far outside the lot and the
   window: it settles inside the lot.
6. **Junkyard.** Junk an idea from its popup: the car leaves, the count goes
   up, other cars stay put. Reorder two junkyard rows by dragging. Bring one
   back. Reload: the junkyard is as you left it. Junk an idea, then drag
   another car (the original threw an error here).
7. **Keyboard.** Tab to the junkyard button, then the cars (each is read as
   "PLATE: title"). Enter or Space opens a popup with focus on its heading,
   Tab stays inside, Esc closes and focus returns to the car. Junking from
   the keyboard leaves focus on the junkyard button.
8. **Phone.** At 375x667 with touch: the header stacks, there is no sideways
   scrolling, a finger drags a car without scrolling the page, and a very
   long idea's popup scrolls to show its top.
9. **Hostile ideas.md.** Replace `ideas.md` with: a title several hundred
   characters long ending in a 135-letter word, a 20-letter plate, an `<img onerror>` title, a
   `<script>` body, a `javascript:` link, two ideas with the same plate, a
   missing and an invalid color, an empty `###`, and 20 ideas in all. Expect:
   20 cars on a 10-column lot, markup shown as text with nothing executed,
   the bad link gone, every plate inside its plate, five console warnings
   naming lines.
10. **Missing or empty file.** Empty `ideas.md` (only a `#` heading): the
    empty lot, "0 IDEAS", and a message. Delete `ideas.md`: the lot plus a
    message naming HTTP 404.
11. **Storage.** Set `localStorage['idea-parking-lot:junkyard']` to `{oops`
    and reload: the page works with an empty junkyard and warns in the
    console. With site data blocked, junking still works for the session
    and the junkyard says saving is off.
12. **Opened from disk.** Double-click `index.html`: a note explains how to
    serve the folder.
13. **Console.** On a normal load there are no errors or warnings, including
    no Content-Security-Policy reports.
