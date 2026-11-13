/**
 * app.js — ParkingLotApp: connects the ideas, the lot, the junkyard, its
 * storage and the views, and carries out junk / bring back / reorder.
 *
 * Role: created once by main.js after ideas.md has loaded. Every user
 * action that changes state comes through here, which updates the models
 * first, saves, and then tells the views what to redraw. The rules
 * themselves live in the models (ParkingLot, DragSession, Junkyard).
 */

import { ideaCountLabel } from './copy.js';
import { IdeaDialog, JunkyardDialog } from './dialogs.js';
import { log } from './log.js';
import { LotView } from './lot-view.js';
import { ParkingLot } from './parking-lot.js';

/**
 * @typedef {object} PageElements  everything the app draws into (found by main.js)
 * @property {SVGSVGElement} lot
 * @property {SVGGElement}   lotBackground
 * @property {SVGGElement}   cars
 * @property {HTMLElement}   ideaCount
 * @property {Element[]}     pageContent  everything outside the popups (made inert behind them)
 * @property {object} idea      elements for IdeaDialog (see dialogs.js)
 * @property {object} junkyard  elements for JunkyardDialog (see dialogs.js)
 */

export class ParkingLotApp {
  /** @type {Map<string, import('./ideas-parser.js').Idea>} */
  #ideas;
  /** @type {import('./junkyard.js').Junkyard} */
  #junkyard;
  /** @type {import('./storage.js').JunkyardStore} */
  #store;
  /** @type {ParkingLot} */
  #lot;
  /** @type {LotView} */
  #lotView;
  /** @type {IdeaDialog} */
  #ideaDialog;
  /** @type {JunkyardDialog} */
  #junkyardDialog;
  /** whether the "could not save" warning has been logged (it's only logged once) */
  #saveFailureLogged = false;

  /**
   * @param {object} options
   * @param {import('./ideas-parser.js').Idea[]} options.ideas  in ideas.md order
   * @param {import('./junkyard.js').Junkyard} options.junkyard  loaded from storage
   * @param {import('./storage.js').JunkyardStore} options.store
   * @param {PageElements} options.elements
   */
  constructor({ ideas, junkyard, store, elements }) {
    this.#ideas = new Map(ideas.map((idea) => [idea.id, idea]));
    this.#junkyard = junkyard;
    this.#store = store;

    this.#lot = new ParkingLot(this.#ideas.keys());
    // After "send to junkyard" the car is gone, so focus goes to the junkyard button.
    const focus = { background: elements.pageContent, fallbackFocus: elements.junkyard.openButton };
    this.#ideaDialog = new IdeaDialog(elements.idea, (id) => this.archive(id), focus);
    this.#junkyardDialog = new JunkyardDialog(elements.junkyard, {
      onRestore: (id) => this.restore(id),
      onReorder: (id, targetId) => this.reorder(id, targetId),
    }, focus);
    this.#lotView = new LotView({
      svg: elements.lot,
      background: elements.lotBackground,
      carsGroup: elements.cars,
      lot: this.#lot,
      ideas: this.#ideas,
      // Focus goes back to the car only for keyboard users; a mouse click leaves it alone.
      onOpen: (id, carEl, fromKeyboard) => this.#ideaDialog.open(this.#ideas.get(id), fromKeyboard ? carEl : null),
    });

    elements.ideaCount.textContent = ideaCountLabel(this.#ideas.size);
  }

  /** Park every idea that isn't junked and draw the page. */
  start() {
    this.#lot.reset([...this.#ideas.keys()].filter((id) => !this.#junkyard.has(id)));
    this.#lotView.render();
    this.#refreshJunkyard();
    if (!this.#store.available) this.#junkyardDialog.showSaveOff();
  }

  /**
   * Send an idea to the junkyard: its car leaves the lot (other cars stay
   * where they are) and its popup closes.
   *
   * @param {string} id
   */
  archive(id) {
    if (!this.#ideas.has(id) || !this.#junkyard.add(id)) return;
    this.#lot.remove(id);
    this.#lotView.removeCar(id);
    this.#save();
    this.#ideaDialog.close();
    this.#refreshJunkyard();
  }

  /**
   * Bring an idea back from the junkyard. If the lot has to grow to fit it,
   * the whole lot is redrawn and every car returns to its starting stall.
   *
   * @param {string} id
   */
  restore(id) {
    if (!this.#ideas.has(id) || !this.#junkyard.remove(id)) return;
    this.#save();
    const { relaid } = this.#lot.restore(id);
    if (relaid) this.#lotView.render();
    else this.#lotView.addCar(id);
    this.#refreshJunkyard();
  }

  /**
   * Move a junkyard row onto another row's place.
   *
   * @param {string} id        the dragged row
   * @param {string} targetId  the row it was dropped on
   */
  reorder(id, targetId) {
    if (!this.#junkyard.move(id, targetId)) return;
    this.#save();
    this.#refreshJunkyard();
  }

  /** Redraw the junkyard list and count from the model. */
  #refreshJunkyard() {
    const visible = this.#junkyard.visible(this.#ideas.keys());
    this.#junkyardDialog.setItems(visible.map((id) => this.#ideas.get(id)));
  }

  /** Save the junkyard; if that fails, say so once and keep going in memory. */
  #save() {
    if (this.#store.save(this.#junkyard)) return;
    this.#junkyardDialog.showSaveOff();
    if (!this.#saveFailureLogged) {
      log.warn('the junkyard could not be saved, so it will reset when this tab closes');
      this.#saveFailureLogged = true;
    }
  }
}
