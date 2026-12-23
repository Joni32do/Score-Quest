/* The songs of a screen: a row of groups and, below it, the songs of the chosen one, easy ones first. */

import { h, put, clear, refill } from './dom.js';
import { store } from '../app.js';
import { LIBRARY } from '../data/library.js';
import { SONGS } from '../data/songs.js';

const GROUPS = { first: 'First steps', classical: 'Classical', folk: 'Folk', oldies: 'Oldies', kids: 'Kids', christmas: 'Christmas' };
const ALL = [...LIBRARY, ...SONGS];

/** `groups` in the order of the buttons: the first one is open until another is tapped. `fits` leaves out songs that are no use on this screen, `level` tells how hard they are there. */
export function shelf(screen, title, groups, row, fits = () => true, level = p => p.level) {
  const songs = ALL.filter(fits).sort((a, b) => level(a) - level(b)), belongs = (p, g) => (g === 'first' ? level(p) < 3 : p.group === g), shown = groups.filter(g => songs.some(p => belongs(p, g))), { shelf: last } = store.state;
  const chips = h('div', { class: 'chips', role: 'group', 'aria-label': title }), list = h('div', { class: 'list' });
  const draw = () => {
    const at = shown.includes(last[screen]) ? last[screen] : shown[0];
    refill(chips, shown.map(g => h('button', { type: 'button', class: 'chip' + (g === at ? ' on' : ''), 'aria-pressed': String(g === at), onclick: () => { last[screen] = g; store.save(); draw(); } }, GROUPS[g])));
    put(clear(list), songs.filter(p => belongs(p, at)).map(row));
  };
  draw();
  return h('section', null, h('h2', null, title), chips, list);
}
