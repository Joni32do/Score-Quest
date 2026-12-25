/* The building blocks of the sections: the one thing to do now, rows that say what they are for, and hints that point at something. */

import { h, icon, button } from './dom.js';
import { store } from '../app.js';
import { LADDER, bestOf } from '../core/coach.js';

/** One big card for the main thing of a screen. `more` goes above the picture. */
export const hero = ({ ico, title, text, run, label = 'Start', tone = null, more = null }) => h('section', { class: 'card lead', 'data-tone': tone },
  more, h('span', { class: 'badge-ico big' }, icon(ico, 34)), h('div', { class: 't' }, h('h2', null, title), text && h('p', null, text)), button(label, run, { cls: 'primary wide big', ico: 'start' }));

/** A row with a picture, a name and one sentence. */
export const tool = (ico, title, text, onclick, { tone = null, end = icon('next', 20), href = null } = {}) => h(href ? 'a' : 'button', { ...(href ? { href } : { type: 'button' }), class: 'item tool', 'data-tone': tone, onclick }, h('span', { class: 'badge-ico' }, icon(ico, 22)), h('span', { class: 't' }, h('b', null, title), text && h('small', null, text)), end);

export const finished = p => !!p?.steps && p.stage >= p.steps;
const stepDots = (id, n = LADDER.length) => { const p = store.state.pieces[id]; return p?.stage ? h('span', { class: 'steps', 'aria-label': `${p.stage} of ${p.steps || n} steps` }, [...Array(p.steps || n).keys()].map(i => h('i', { class: i < p.stage ? 'on' : '' }))) : null; };
/** A song in a list: its name and, once it has been begun, how far one has come. `slot`: where the progress is kept, `end`: something else to show instead. */
export const songRow = (p, onclick, { sub = p.composer, slot = p.id, n, end = finished(store.state.pieces[slot]) ? h('span', { class: 'ok', 'aria-label': 'Finished' }, icon('check', 20)) : stepDots(slot, n) } = {}) =>
  h('button', { type: 'button', class: 'item song', onclick }, h('span', { class: 't' }, h('b', { lang: p.lang }, p.title), sub && h('small', null, sub)), end);
/** The way through a piece. The step to do now stands out and says what it is about, the others keep quiet. */
export const ladder = (steps, p, go) => h('div', { class: 'list ladder' }, steps.map((s, i) => {
  const cur = i === p.stage, done = i < p.stage, best = bestOf(p, s);
  return h('button', { type: 'button', class: 'item' + (cur ? ' cur' : ''), 'aria-current': cur && 'step', onclick: () => go(s.id) }, h('span', { class: 'badge-ico' + (done ? ' done' : '') }, cur ? icon('start', 26) : done ? icon('check', 20) : i + 1), h('span', { class: 't' }, h('b', null, s.title), cur && h('small', null, s.text)), best !== null && h('span', { class: 'pill' }, best + '%'));
}));

let shownOn = null;
/**
 * A hint, once in a lifetime and one per screen: a bubble with one sentence that points at `at`, an element or a function that returns { x, y, width, height }.
 * It covers nothing important, needs no answer and goes with the next touch. Returns a function that takes it away, for when somebody has understood.
 */
export function tip(id, at, text, { wait = 700, stay = 12000 } = {}) {
  const { tips } = store.state, stage = document.querySelector('.stage'), nothing = () => {};
  if (tips[id] || !stage || shownOn === stage) return nothing;
  let el = null, gone = false, t0 = 0;
  const place = () => {
    const r = typeof at === 'function' ? at() : at.isConnected && at.getClientRects().length ? at.getBoundingClientRect() : null;
    if (!r) return false;
    const w = innerWidth, x = Math.min(w - 24, Math.max(24, r.x + r.width / 2)), wide = el.offsetWidth, left = Math.min(w - wide - 10, Math.max(10, x - wide / 2)), over = r.y > el.offsetHeight + 70;
    el.classList.toggle('over', over); el.style.left = left + 'px'; el.style.top = Math.min(innerHeight - el.offsetHeight - 10, over ? r.y - el.offsetHeight - 13 : r.y + r.height + 13) + 'px'; el.style.setProperty('--x', Math.min(wide - 22, Math.max(22, x - left)) + 'px');
    return true;
  };
  const go = () => {
    if (gone) return; gone = true; clearTimeout(late); clearTimeout(end); removeEventListener('pointerdown', touch, true); removeEventListener('resize', place); el?.remove();
    if (t0 && performance.now() - t0 > 900) { tips[id] = 1; store.save(); }                    // long enough to be read
  };
  const touch = () => { if (t0 && performance.now() - t0 > 350) go(); };
  let end = 0;
  const late = setTimeout(() => {
    if (!stage.isConnected || document.querySelector('.scrim, .bubble')) return go();
    el = h('div', { class: 'bubble', role: 'status', 'data-tone': stage.dataset.tone }, text); document.body.append(el);
    if (!place()) return go();
    shownOn = stage; t0 = performance.now(); end = setTimeout(go, stay); addEventListener('pointerdown', touch, true); addEventListener('resize', place);
  }, wait);
  return go;
}
