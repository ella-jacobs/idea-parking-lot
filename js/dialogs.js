/**
 * dialogs.js — the two retro popups: IdeaDialog (one idea's title, body and
 * links, with "send to junkyard") and JunkyardDialog (the junked ideas,
 * reorderable, each with "bring back").
 *
 * Role: DOM only. They show what ParkingLotApp hands them and report button
 * presses back through callbacks; they hold no idea state of their own
 * beyond which idea is open. Each closes on its X button, a click on the
 * dark backdrop, or Esc, as in the original.
 *
 * Keyboard: opening a popup focuses its heading (so a screen reader starts
 * there; it has no focus ring, so mouse users see no change) and makes the
 * page behind it inert, so Tab stays inside. Closing gives focus back to
 * the opener when one was given (keyboard opens), or a fallback if that
 * element is gone.
 *
 * Idea text is set with textContent only, so markup in ideas.md shows as
 * text. Link URLs were already checked by safeHref() in the parser.
 */

/**
 * Shared open/close behavior for a backdrop + popup pair.
 */
class Dialog {
  /** @type {HTMLElement} */
  #backdrop;
  /** @type {HTMLElement} focused on open */
  #heading;
  /** @type {Element[]} page content made inert while the popup is open */
  #background;
  /** @type {HTMLElement|null} focused on close if the opener is gone */
  #fallbackFocus;
  /** @type {HTMLElement|SVGElement|null} gets focus back on close */
  #returnFocus = null;

  /**
   * @param {HTMLElement} backdrop     the full-screen dark layer (has class "open" when shown)
   * @param {HTMLElement} closeButton  the red X
   * @param {HTMLElement} heading      the popup's h2 (tabindex="-1")
   * @param {object} [focus]
   * @param {Element[]} [focus.background]        page content behind the popup
   * @param {HTMLElement|null} [focus.fallbackFocus]  where focus goes if the opener was removed
   */
  constructor(backdrop, closeButton, heading, { background = [], fallbackFocus = null } = {}) {
    this.#backdrop = backdrop;
    this.#heading = heading;
    this.#background = background;
    this.#fallbackFocus = fallbackFocus;
    closeButton.addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
  }

  /** @returns {boolean} */
  get isOpen() {
    return this.#backdrop.classList.contains('open');
  }

  /**
   * Show the popup and move focus into it.
   *
   * @param {HTMLElement|SVGElement|null} opener  gets focus back on close; null to leave
   *   focus alone afterwards (a mouse click on a car, as in the original)
   */
  show(opener) {
    this.#returnFocus = opener;
    this.#backdrop.classList.add('open');
    for (const el of this.#background) el.inert = true;
    this.#heading.focus();
  }

  /** Hide the popup and give focus back. Safe to call when it's already closed. */
  close() {
    if (!this.isOpen) return;
    this.#backdrop.classList.remove('open');
    // Un-inert first: an inert element can't take focus.
    for (const el of this.#background) el.inert = false;
    const opener = this.#returnFocus;
    this.#returnFocus = null;
    if (!opener) return;
    (opener.isConnected ? opener : this.#fallbackFocus)?.focus({ preventScroll: true });
  }
}

export class IdeaDialog extends Dialog {
  /** @type {HTMLElement} */
  #title;
  /** @type {HTMLElement} */
  #body;
  /** @type {HTMLElement} */
  #links;
  /** @type {string|null} id of the idea shown, while open */
  #currentId = null;

  /**
   * @param {object} elements
   * @param {HTMLElement} elements.backdrop
   * @param {HTMLElement} elements.closeButton
   * @param {HTMLElement} elements.title          the popup heading
   * @param {HTMLElement} elements.body           the popup text
   * @param {HTMLElement} elements.links          container for link anchors
   * @param {HTMLElement} elements.archiveButton  "send to junkyard"
   * @param {(id: string) => void} onArchive      called with the open idea's id
   * @param {object} [focus]  see Dialog
   */
  constructor({ backdrop, closeButton, title, body, links, archiveButton }, onArchive, focus) {
    super(backdrop, closeButton, title, focus);
    this.#title = title;
    this.#body = body;
    this.#links = links;
    archiveButton.addEventListener('click', () => {
      if (this.#currentId !== null) onArchive(this.#currentId);
    });
  }

  /**
   * Fill the popup with an idea and show it.
   *
   * @param {import('./ideas-parser.js').Idea} idea
   * @param {SVGElement|null} opener  the car, if opened from the keyboard; gets focus back
   */
  open(idea, opener) {
    this.#currentId = idea.id;
    this.#title.textContent = idea.title;
    this.#body.textContent = idea.body;
    this.#links.replaceChildren(...idea.links.map((link) => {
      const a = document.createElement('a');
      a.href = link.url;
      a.textContent = link.label;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      return a;
    }));
    this.show(opener);
  }

  /** Hide the popup and forget which idea it showed. */
  close() {
    super.close();
    this.#currentId = null;
  }
}

export class JunkyardDialog extends Dialog {
  /** @type {HTMLUListElement} */
  #list;
  /** @type {HTMLElement} */
  #empty;
  /** @type {HTMLElement} */
  #count;
  /** @type {HTMLElement} */
  #saveOff;
  /** @type {string|null} id of the row being dragged */
  #draggedId = null;

  /**
   * @param {object} elements
   * @param {HTMLElement} elements.backdrop
   * @param {HTMLElement} elements.closeButton
   * @param {HTMLElement} elements.heading     the popup's h2 (tabindex="-1")
   * @param {HTMLElement} elements.openButton  the JUNKYARD button in the header
   * @param {HTMLElement} elements.count       the red count badge on that button
   * @param {HTMLUListElement} elements.list   one row per junked idea
   * @param {HTMLElement} elements.empty       "nothing junked yet" line
   * @param {HTMLElement} elements.saveOff     note shown when saving is off
   * @param {object} callbacks
   * @param {(id: string) => void} callbacks.onRestore  "bring back" pressed
   * @param {(id: string, targetId: string) => void} callbacks.onReorder  row dropped on another row
   * @param {object} [focus]  see Dialog
   */
  constructor({ backdrop, closeButton, heading, openButton, count, list, empty, saveOff }, { onRestore, onReorder }, focus) {
    super(backdrop, closeButton, heading, focus);
    this.#list = list;
    this.#empty = empty;
    this.#count = count;
    this.#saveOff = saveOff;
    openButton.addEventListener('click', () => this.show(openButton));

    // "Bring back", delegated from the list.
    list.addEventListener('click', (e) => {
      const button = e.target.closest('.junk-restore');
      if (!button) return;
      e.stopPropagation();
      onRestore(button.dataset.id);
    });

    // Drag-to-reorder with native HTML drag and drop; the order changes on drop.
    list.addEventListener('dragstart', (e) => {
      const row = e.target.closest('.junk-item');
      if (!row) return;
      this.#draggedId = row.dataset.id;
      row.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    list.addEventListener('dragend', (e) => {
      e.target.closest('.junk-item')?.classList.remove('dragging');
      this.#clearDropTargets();
      this.#draggedId = null;
    });
    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      const row = e.target.closest('.junk-item');
      this.#clearDropTargets();
      if (row && row.dataset.id !== this.#draggedId) row.classList.add('drop-target');
    });
    list.addEventListener('drop', (e) => {
      e.preventDefault();
      const row = e.target.closest('.junk-item');
      if (!row || this.#draggedId === null || row.dataset.id === this.#draggedId) return;
      onReorder(this.#draggedId, row.dataset.id);
    });
  }

  /** Remove the yellow drop-target highlight from every row. */
  #clearDropTargets() {
    for (const row of this.#list.querySelectorAll('.drop-target')) row.classList.remove('drop-target');
  }

  /**
   * Show these ideas as the junkyard, in order, and update the count badge.
   *
   * @param {import('./ideas-parser.js').Idea[]} ideas
   */
  setItems(ideas) {
    this.#count.textContent = String(ideas.length);
    this.#empty.hidden = ideas.length > 0;
    this.#list.replaceChildren(...ideas.map((idea) => {
      const row = document.createElement('li');
      row.className = 'junk-item';
      row.draggable = true;
      row.dataset.id = idea.id;

      const handle = document.createElement('span');
      handle.className = 'junk-handle';
      handle.textContent = '≡';
      const plate = document.createElement('span');
      plate.className = 'junk-plate';
      plate.textContent = idea.plate;
      const title = document.createElement('span');
      title.className = 'junk-title';
      title.textContent = idea.title;
      const restore = document.createElement('button');
      restore.className = 'junk-restore';
      restore.type = 'button';
      restore.dataset.id = idea.id;
      restore.textContent = '↑ BRING BACK';

      row.append(handle, plate, title, restore);
      return row;
    }));
  }

  /** Say that the junkyard won't be kept after the tab closes. */
  showSaveOff() {
    this.#saveOff.hidden = false;
  }
}
