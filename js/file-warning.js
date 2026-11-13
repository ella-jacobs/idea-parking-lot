/**
 * file-warning.js — explains the empty lot you get when index.html is
 * opened straight from disk.
 *
 * Role: browsers refuse to load ES modules (and to fetch ideas.md) from
 * file:// URLs, so double-clicking index.html shows the header and nothing
 * else, with no hint why. This is a classic, non-module script, which
 * file:// pages still run. It un-hides the #file-warning note in index.html
 * on a file:// page and does nothing over http(s). Loaded with `defer`, so
 * the note already exists when it runs.
 */

if (window.location.protocol === 'file:') {
  const note = document.getElementById('file-warning');
  if (note) note.hidden = false;
}
