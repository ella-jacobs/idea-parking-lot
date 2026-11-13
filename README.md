# Parking Lot

A pixel-art parking lot for ideas that aren't being worked on yet: each idea is a car with a license plate. Click a car to read the idea, drive it to another stall, or send it to the junkyard. The ideas come from a plain markdown file.

<!-- TODO(Ella): why you built this -->

![Parking Lot: an aerial pixel-art lot with yellow-striped curbs, IN and OUT signs and a dashed center aisle. Seven cars with license plates (RECIPE, PLANTS, BIKE, BOOKS, CHORES, PANTRY, FOCUS) are parked in two rows of stalls; a red car plated PACKING has been driven out of its stall onto the aisle](docs/screenshot.png)

<sub>The eight ideas in this repo are generic samples, not real plans. Replace them with your own in <a href="ideas.md"><code>ideas.md</code></a>.</sub>

## What it does

- **One car per idea.** Every `###` heading in `ideas.md` becomes a car with its own plate and color. Bottom-row cars face the other curb, so their plates read upside down, as seen from above.
- **Click for info.** A car opens a retro popup with the idea's title, notes and links.
- **Drive, don't teleport.** Cars move the way a real car would: straight out of a stall to the aisle, along the aisle, then into a free stall. Cars on the aisle can't pass each other, and pulling toward a taken stall makes the parked car flash red.
- **Junkyard.** "Send to junkyard" takes an idea off the lot. The junkyard list can be reordered by dragging, and "bring back" returns an idea to the lot. It is saved in your browser (`localStorage`).
- **Grows as needed.** With more ideas than stalls, the lot gets wider, two stalls per column.
- **Works without a mouse.** Tab to a car, Enter or Space to open it, Esc to close. Cars can also be dragged by touch.

## How it works

Plain HTML, CSS and JavaScript ES modules: no framework, no build step, no dependencies. The rules live in small modules that never touch the DOM, so they run under `node --test`; two view modules turn them into SVG and popups.

```
boot    fetch ideas.md ──> parseIdeas() ──> ideas (+ warnings in the console)
        JunkyardStore.load() ──> Junkyard        blocked or corrupt -> empty, never throws
        ParkingLot.reset(ideas not junked) ──> LotView.render()

drag    pointerdown on a car ──> DragSession(lot, car, point)
        pointermove ──> session.move(point) ──> redraw that car (+ crash flash)
        pointerup   ──> session.end() ──> a click? open its popup : park the car
```

```
index.html ──> js/main.js
                 ├─ js/ideas-source.js  fetch ideas.md, explain failures      ─┐
                 ├─ js/ideas-parser.js  markdown -> ideas                      │ pure,
                 ├─ js/storage.js       JunkyardStore (localStorage wrapper)   │ no DOM,
                 └─ js/app.js           ParkingLotApp: junk / bring back       │ unit-tested
                      ├─ js/parking-lot.js  ParkingLot: stalls and cars        │ with
                      ├─ js/drag.js         DragSession: the driving rules     │ node --test
                      ├─ js/junkyard.js     Junkyard: ordered junked ids       │
                      ├─ js/art.js          the car and lot drawing, as data  ─┘
                      ├─ js/lot-view.js     LotView: SVG + pointer/keyboard input
                      └─ js/dialogs.js      IdeaDialog, JunkyardDialog
```

The page started as a single HTML file of about 1,100 lines (the first commit). The restructure kept its look and behavior: at 1280×800 the lot, an open popup and the junkyard are pixel-for-pixel identical to the original. Ideas are now keyed by plate instead of by position in a list, so editing `ideas.md` doesn't scramble the junkyard. Idea text only ever reaches the page through `textContent`, backed by a strict Content-Security-Policy. [`DESIGN.md`](DESIGN.md) has the design notes, the 21 edge cases the tests were written from, and two bugs in the original that the restructure fixed.

## Run it

ES modules and `fetch` don't work from `file://`, so serve the folder:

```sh
git clone https://github.com/ella-jacobs/idea-parking-lot.git
cd idea-parking-lot
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open <http://localhost:8000>. `--bind 127.0.0.1` keeps the server private to your machine. Edit `ideas.md` and reload to see changes. The only network requests are for the two pixel fonts (Press Start 2P and VT323, from Google Fonts); without them the page falls back to a monospace font.

## The `ideas.md` format

```markdown
# Anything above the first ### is ignored

### Recipe Scaler
plate: RECIPE
color: #E8609A
link: [EXAMPLE LINK](https://example.com)

Notes about the idea. Lines next to each other join into one paragraph;
a blank line starts a new one.

- List items keep their own lines.
```

- Each `### ` heading is one idea; its text is the title. `#` and `##` headings end the current idea, so a `## Done` section can hold notes that stay off the lot.
- The `key: value` lines right after a heading are optional. Once the notes start, such lines are ordinary text.

| Line | What it does | If missing or invalid |
| --- | --- | --- |
| `plate: TEXT` | License plate, uppercased, up to 8 characters | Taken from the title's first word; longer plates are cut to 8 |
| `color: #RRGGBB` | Car color (`#RGB` works too) | A color from the lot's palette, always the same one for the same plate |
| `link: [LABEL](url)` | A link in the popup; repeat for more. A bare URL gets the label `LINK` | Links other than `http`, `https`, `mailto` or relative ones are dropped |

- Bold, strikethrough, code and links inside titles and notes show as plain text.
- Two ideas can share a plate; both cars show it.
- Anything skipped or replaced gets a warning in the browser console naming the line in `ideas.md`. An empty or missing file still draws the lot, with a message above it.

## Tests

Requires Node 20 or newer; nothing to install.

```sh
node --test        # or: npm test
```

The suite has 192 tests: the parser (every rule above, HTML and `javascript:` links in idea text, duplicate plates, Windows line endings), loading `ideas.md` with a fake `fetch` (missing, empty, network error), the lot model (placement, growth, junk and bring back, no passing), the driving rules (click vs. drag, crashes, releasing outside the lot, both original bugs), the junkyard and its storage (blocked, full or corrupt `localStorage`), the car and lot drawing, and a static check that no module uses `innerHTML` or similar.

### How it was tested, and why

The driving rules and the parser are where the bugs were, so they were pulled out of the page into DOM-free modules and pinned with unit tests before the page was rewired. That is also how the original's bugs surfaced: writing the edge-case table turned up a crash when dragging after junking an idea and stalls left "taken" by cars that had driven away. Both were reproduced in the original before being fixed, and each has a test.

What `node --test` can't reach (pointer and touch dragging, focus and keyboard behavior, phone layout, the look itself) was checked in headless Chrome: screenshots of the restructured page compared pixel by pixel with the original, keyboard-only and touch runs, and a deliberately hostile `ideas.md`. [`DESIGN.md`](DESIGN.md#manual-test-checklist) lists those checks so they can be repeated by hand.

## Limitations

This is a personal tool, built around one person's list in one browser, not a product. Things it doesn't do:

- **No sync.** The junkyard lives in one browser's `localStorage`; another browser or device has its own.
- **Car positions aren't saved.** A reload puts every car back in its starting stall.
- **Ideas are edited in the file**, not on the page.
- **The lot grows without limit.** Past about 30 ideas the cars get small, especially on a phone.
- **Keyboard users can open, junk and bring back ideas, but can't drive cars or reorder the junkyard.** Reordering uses HTML drag and drop, which has no keyboard equivalent here and doesn't work in every touch browser.

A real product would also need accounts and sync, editing and search on the page, undo for the junkyard, keyboard driving, and a lot that pages or scrolls instead of shrinking. The edge cases it does handle are in [`DESIGN.md`](DESIGN.md#edge-cases-and-failure-modes).

## Project structure

```
.
├── index.html            page markup and Content-Security-Policy
├── ideas.md              the ideas (8 generic samples)
├── css/style.css         the retro look
├── js/
│   ├── main.js           entry point: load ideas.md and the junkyard, start the app
│   ├── app.js            ParkingLotApp: junk, bring back, reorder
│   ├── ideas-source.js   fetch ideas.md and classify failures
│   ├── ideas-parser.js   ideas.md -> ideas
│   ├── parking-lot.js    ParkingLot model: stalls, cars, placement
│   ├── drag.js           DragSession: the driving rules
│   ├── junkyard.js       Junkyard model: ordered junked ids, saved as JSON
│   ├── storage.js        JunkyardStore: localStorage, never throws
│   ├── geometry.js       lot size, columns, rows
│   ├── art.js            car and lot drawing as shape data
│   ├── color.js          hex parsing, shading, fallback colors
│   ├── copy.js           page text built in code
│   ├── lot-view.js       LotView: SVG rendering, pointer and keyboard input
│   ├── dialogs.js        IdeaDialog and JunkyardDialog
│   ├── config.js         every tunable number, the storage key, the palette
│   ├── log.js            console helper
│   └── file-warning.js   explains the blank page when opened from disk
├── tests/                node --test suites, one per module, plus safety.test.js
├── docs/screenshot.png   README screenshot
├── DESIGN.md             design notes, edge cases, manual test checklist
├── package.json          "type": "module" and npm test; no dependencies
└── LICENSE
```

## Credits

- Fonts: [Press Start 2P](https://fonts.google.com/specimen/Press+Start+2P) by CodeMan38 and [VT323](https://fonts.google.com/specimen/VT323) by Peter Hull, both under the SIL Open Font License, loaded from Google Fonts at runtime. Not redistributed here.
- Built by Ella Jacobs.

## License

[MIT](LICENSE)
