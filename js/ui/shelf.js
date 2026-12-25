/* All songs of a section: a field to search, the kinds of songs in one row, and the list, easy ones first.
   As soon as something is typed, the list shows what fits from all of them. */

import { h, put, clear, refill, iconButton } from './dom.js';
import { store } from '../app.js';
import { grade } from '../core/coach.js';
import { LIBRARY } from '../data/library.js';
import { SONGS, TABS } from '../data/songs.js';

const GROUPS = { first: 'Easy', classical: 'Classical', folk: 'Folk', oldies: 'Oldies', kids: 'Kids', christmas: 'Christmas', german: 'German', tabs: 'Pieces' };
export const ALL = [...LIBRARY, ...SONGS, ...TABS];

/** The bare letters: "Schöner", "schoner" and "schoener" are the same, and so are "What's" and "whats". */
export const plain = s => s.normalize('NFD').toLowerCase().replace(/ß/g, 'ss').replace(/([aou])\u0308?e/g, '$1').replace(/[^\p{L}\p{N}]/gu, '');

/** `groups` in the order of the buttons: the first one is open until another is tapped. `fits` leaves out songs that are no use on this screen, `level` tells how hard they are there. */
export function shelf(screen, groups, row, fits = p => p.group !== 'tabs', level = p => p.level) {
  const songs = ALL.filter(fits).sort((a, b) => level(a) - level(b)), { shelf: last } = store.state;
  const belongs = (p, g) => (g === 'first' ? grade(level(p)) === 'Easy' && p.group !== 'tabs' : g === 'german' ? p.lang === 'de' : p.group === g), shown = groups.filter(g => songs.some(p => belongs(p, g)));
  const chips = h('div', { class: 'chips slide', role: 'group', 'aria-label': 'Kind of songs' }), list = h('div', { class: 'grades' });
  const field = h('input', { class: 'field', type: 'search', placeholder: 'Search', 'aria-label': 'Search', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: () => fill(), onkeydown: e => { if (e.key === 'Enter') field.blur(); else if (e.key === 'Escape' && field.value) { e.stopPropagation(); wipe(); } } });
  const wipe = () => { field.value = ''; fill(); field.focus({ preventScroll: true }); }, cross = iconButton('close', 'Clear the search', wipe);
  const open = () => (shown.includes(last[screen]) ? last[screen] : shown[0]);
  const fill = () => {
    const want = plain(field.value), typed = !!field.value.trim(), at = open(), found = songs.filter(p => (typed ? plain(p.title).includes(want) || plain(p.composer).includes(want) : belongs(p, at)));
    chips.hidden = typed; cross.hidden = !typed; box.classList.toggle('finding', typed);
    const parts = ['Easy', 'Medium', 'Hard'].map(g => [g, found.filter(p => grade(level(p)) === g)]).filter(([, l]) => l.length);
    put(clear(list), found.length ? parts.map(([name, part]) => [parts.length > 1 && h('h2', null, name), h('div', { class: 'list' }, part.map(row))]) : h('p', { class: 'none', role: 'status' }, 'Nothing found.'));
  };
  const box = h('section', { class: 'shelf' }, h('div', { class: 'finder' }, field, cross), chips, list);
  const draw = () => { refill(chips, shown.map(g => h('button', { type: 'button', class: 'chip' + (g === open() ? ' on' : ''), 'aria-pressed': String(g === open()), onclick: () => { last[screen] = g; store.save(); draw(); } }, GROUPS[g]))); fill(); };
  draw();
  // The chosen kind may be further to the right than the screen is wide.
  requestAnimationFrame(() => { const on = chips.querySelector('.on'); if (on) chips.scrollLeft = on.offsetLeft - chips.offsetLeft - 60; });
  return box;
}
