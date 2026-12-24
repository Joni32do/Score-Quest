/* The songs of a screen: a row of groups and, below it, the songs of the chosen one, easy ones first.
   The magnifying glass puts a field in place of the groups, and the list then shows what fits from all of them. */

import { h, put, clear, refill, icon, iconButton } from './dom.js';
import { store } from '../app.js';
import { LIBRARY } from '../data/library.js';
import { SONGS, TABS } from '../data/songs.js';

const GROUPS = { first: 'First steps', classical: 'Classical', folk: 'Folk', oldies: 'Oldies', kids: 'Kids', christmas: 'Christmas', german: 'German', tabs: 'Tabs' };
const ALL = [...LIBRARY, ...SONGS, ...TABS];

/** The bare letters: "Schöner", "schoner" and "schoener" are the same, and so are "What's" and "whats". */
export const plain = s => s.normalize('NFD').toLowerCase().replace(/ß/g, 'ss').replace(/([aou])\u0308?e/g, '$1').replace(/[^\p{L}\p{N}]/gu, '');

/** `groups` in the order of the buttons: the first one is open until another is tapped. `fits` leaves out songs that are no use on this screen, `level` tells how hard they are there. */
export function shelf(screen, title, groups, row, fits = p => p.group !== 'tabs', level = p => p.level) {
  const songs = ALL.filter(fits).sort((a, b) => level(a) - level(b)), { shelf: last } = store.state;
  const belongs = (p, g) => (g === 'first' ? level(p) < 3 && p.group !== 'tabs' : g === 'german' ? p.lang === 'de' : p.group === g), shown = groups.filter(g => songs.some(p => belongs(p, g)));
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': title }), list = h('div', { class: 'list' });
  const field = h('input', { class: 'field', type: 'search', placeholder: 'Search', 'aria-label': 'Search', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', oninput: () => fill(), onkeydown: e => { if (e.key === 'Enter') field.blur(); else if (e.key === 'Escape') look(false); } });
  const finder = h('div', { class: 'finder', hidden: true }, field, iconButton('close', 'Close the search', () => look(false))), box = h('section', null, h('h2', null, title), chips, finder, list);
  const open = () => (shown.includes(last[screen]) ? last[screen] : shown[0]);
  const fill = () => {
    const want = plain(field.value), at = open(), found = songs.filter(p => (finder.hidden ? belongs(p, at) : plain(p.title).includes(want) || plain(p.composer).includes(want)));
    put(clear(list), found.length ? found.map(p => { const el = row(p); if (p.lang) el.querySelector('b').lang = p.lang; return el; }) : h('p', { class: 'none', role: 'status' }, 'Nothing found.'));
  };
  const draw = () => {
    refill(chips, h('button', { type: 'button', class: 'chip look', 'aria-label': 'Search', onclick: () => look(true) }, icon('look', 20)),
      shown.map(g => h('button', { type: 'button', class: 'chip' + (g === open() ? ' on' : ''), 'aria-pressed': String(g === open()), onclick: () => { last[screen] = g; store.save(); draw(); } }, GROUPS[g])));
    fill();
  };
  const look = on => {
    finder.hidden = !on; chips.hidden = on; field.value = ''; box.classList.toggle('finding', on); fill();
    if (on) { field.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); } else chips.firstChild.focus({ preventScroll: true });
  };
  draw();
  return box;
}
