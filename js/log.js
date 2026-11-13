/**
 * log.js — the one place the app writes to the console.
 *
 * Role: parser warnings, storage problems and load failures all go through
 * here, prefixed so they're easy to find among other console output. Kept
 * tiny on purpose; the pure modules return warnings instead of logging, and
 * only the boot code and views call this.
 */

const PREFIX = '[parking lot]';

export const log = {
  /**
   * Something the user may want to fix (a bad line in ideas.md, storage off).
   * @param {...unknown} parts  values passed straight to console.warn
   */
  warn(...parts) {
    console.warn(PREFIX, ...parts);
  },

  /**
   * Something went wrong that the page recovered from by showing a message.
   * @param {...unknown} parts  values passed straight to console.error
   */
  error(...parts) {
    console.error(PREFIX, ...parts);
  },
};
