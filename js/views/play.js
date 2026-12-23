/* Play: piano or guitar. For the piano: the library, own files, exercises, and the page of a piece with its ladder. */

import { h, put, clear, icon, iconButton, button, toast, ask, segmented, modal, refill } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { shelf } from '../ui/shelf.js';
import { app, store, openSong, pickMidi, openStage, closeStage, analysisOf, removeFile, renameFile, recognise } from '../app.js';
import { Files } from '../core/store.js';
import { ladderFor, bestOf, weakSpot, LADDER } from '../core/coach.js';
import { fiveFinger, scale, arpeggio, cadence, sightReading } from '../data/exercises.js';
import { keyName } from '../core/theory.js';
import { Practice } from './practice.js';
import { songbook } from './songbook.js';
import { head } from './settings.js';

export const finished = p => !!p?.steps && p.stage >= p.steps;
export const stepDots = (id, n = LADDER.length) => { const p = store.state.pieces[id]; return p?.stage ? h('span', { class: 'steps', 'aria-label': `${p.stage} of ${p.steps || n} steps` }, [...Array(p.steps || n).keys()].map(i => h('i', { class: i < p.stage ? 'on' : '' }))) : null; };
/** A square button with a picture and a word or two. */
export const tile = (ico, title, onclick) => h('button', { type: 'button', class: 'tile', onclick }, icon(ico, 28), h('b', null, title));

export function playView(root, { on } = {}) {
  if (on) store.set('on', on);
  const box = h('div', { class: 'page' }), draw = () => { clear(box); (store.settings.on === 'guitar' ? songbook : pianoSide)(box); };
  put(root, head('Play'), segmented([['piano', 'Piano'], ['guitar', 'Guitar']], store.settings.on, v => { store.set('on', v); draw(); }, 'Instrument'), box);
  draw();
}
function pianoSide(root) {
  const { pieces } = store.state, own = h('section', { hidden: true });
  const row = (id, title, sub, mark) => h('button', { type: 'button', class: 'item', onclick: () => openPiece(id) }, h('span', { class: 'badge-ico' + (finished(pieces[id]) ? ' done' : '') }, mark), h('span', { class: 't' }, h('b', null, title), sub && h('small', null, sub)), stepDots(id) || icon('next', 20));
  const [last] = Object.entries(pieces).filter(([, p]) => p.kind === 'piece' && !finished(p)).sort((a, b) => b[1].last - a[1].last);
  put(root,
    last && h('button', { type: 'button', class: 'card go', onclick: async () => { const s = await openSong(last[0]); if (s) goOn(s); } }, h('span', { class: 'main-btn' }, icon('start', 26)), h('span', { class: 't' }, h('small', null, 'Continue'), h('b', null, last[1].title)), stepDots(last[0])),
    h('div', { class: 'tiles' }, tile('book', 'Sight-read', () => sight()), tile('hum', 'Warm-up', chooseWarmup), tile('upload', 'Open MIDI', async () => { const s = await pickMidi(); if (s) openPiece(s.id); })),
    own,
    shelf('play', 'Songs', ['first', 'classical', 'folk', 'oldies', 'kids', 'christmas', 'german'], p => row(p.id, p.title, p.composer, p.level)));
  Files.all('midi').then(list => { if (!list.length || !root.isConnected) return; own.hidden = false; put(own, h('h2', null, 'Your files'), h('div', { class: 'list' }, list.map(f => row(f.id, f.title, null, f.level || '♪')))); });
}
/** Straight into the next step of a piece. */
export function goOn(song, next = null) { const steps = ladderFor(song); new Practice(song, { step: steps[Math.min(store.state.pieces[song.id]?.stage || 0, steps.length - 1)].id, next }); }

/** The page of one piece. */
export async function openPiece(id, next = null) {
  const song = await openSong(id);
  if (!song) return;
  analysisOf(song);
  const body = h('div', { class: 'stage-body' }), page = h('div', { class: 'stage', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }), themeButton()), body);
  const p = store.state.pieces[id] || { stage: 0, best: {} }, steps = ladderFor(song), at = Math.min(p.stage, steps.length - 1), done = p.stage >= steps.length, weak = weakSpot(p), found = song.source === 'midi' ? recognise(song) : null;
  const go = o => new Practice(song, { ...o, next }), leave = view => () => { closeStage(true); app.go(view, { song: id }); };
  put(body,
    h('h1', null, song.title), h('p', { class: 'by' }, [song.composer || (found && (found.title === song.title ? found.composer : `${found.title}, ${found.composer}`)), `Level\u00a0${song.level}`].filter(Boolean).join(' · ')),
    h('div', { class: 'stack' },
      button(done ? 'Play' : `${p.stage ? 'Continue' : 'Start'}: ${steps[at].title}`, () => go({ step: steps[at].id }), { cls: 'primary wide big', ico: 'start' }),
      weak && button(`Fix bar${weak.to > weak.from ? `s ${weak.from}–${weak.to}` : ' ' + weak.from}`, () => go({ loop: barsAt(song, weak.from, weak.to), drill: true, mode: 'wait' }), { cls: 'wide', ico: 'target' })),
    h('div', { class: 'list ladder' }, steps.map((s, i) => h('button', { type: 'button', class: 'item' + (i === at && !done ? ' cur' : ''), onclick: () => go({ step: s.id }) }, h('span', { class: 'badge-ico' + (i < p.stage ? ' done' : '') }, i < p.stage ? icon('check', 22) : i + 1), h('span', { class: 't' }, h('b', null, s.title)), bestOf(p, s) !== null && h('span', { class: 'pill' }, bestOf(p, s) + '%')))),
    h('div', { class: 'row stack' }, button('Explore', leave('listen'), { cls: 'grow', ico: 'listen' }), button('Sing it', leave('sing'), { cls: 'grow', ico: 'sing' })),
    song.source === 'midi' && h('div', { class: 'row' }, button('Rename', () => rename(song, () => openPiece(id, next)), { cls: 'quiet' }), button('Delete', () => erase(song), { cls: 'quiet danger', ico: 'trash' })));
  openStage(page);
}
export async function erase(song) { if (await ask(`Delete “${song.title}”?`, 'The file and its results are removed.', 'Delete')) { await removeFile(song.id); closeStage(); toast('Deleted.'); } }
export function rename(song, then) {
  const field = h('input', { class: 'field', value: song.title, 'aria-label': 'Title', maxlength: '80', onkeydown: e => { if (e.key === 'Enter') save(); } }), save = async () => { const t = field.value.trim(); if (t) await renameFile(song.id, t); m.close(); then(); };
  const m = modal(h('div', { class: 'ask' }, field, button('Save', save, { cls: 'primary wide' })), { title: 'Rename', tone: 'play' });
  field.focus(); field.select();
}
/** Printed bar numbers to positions in the song. */
export const barsAt = (song, from, to) => [from, to].map(n => Math.max(0, song.bars.findIndex(b => b.index === n)));

/* --- exercises ---------------------------------------------------------------------------- */

export function warmup({ exercise, sf = 0, minor = false, variant = 0 }) {
  return exercise === 'scale' ? scale(sf, minor) : exercise === 'arpeggio' ? arpeggio(sf, minor) : exercise === 'cadence' ? cadence(sf, minor) : fiveFinger(sf, minor, variant);
}
export function sight(next = null) {
  const song = sightReading(store.state.sight.level, (Date.now() ^ Math.random() * 1e9) >>> 0), p = new Practice(song, { mode: 'wait', next });
  p.onAnother = () => sight(next);
}
function chooseWarmup() {
  let kind = 'five', key = 0;
  const KEYS = [[0, false], [1, false], [-1, false], [2, false], [-2, false], [3, false], [-3, false], [0, true], [1, true], [-1, true]];
  const keys = h('div', { class: 'chips', role: 'group', 'aria-label': 'Key' });
  const draw = () => refill(keys, KEYS.map(([sf, minor], i) => h('button', { type: 'button', class: 'chip' + (i === key ? ' on' : ''), 'aria-pressed': String(i === key), onclick: () => { key = i; draw(); } }, keyName(sf, minor).replace(' major', '').replace(' minor', 'm'))));
  draw();
  const m = modal(h('div', { class: 'ask' }, segmented([['five', 'Fingers'], ['scale', 'Scale'], ['arpeggio', 'Arpeggio'], ['cadence', 'Chords']], kind, v => { kind = v; }, 'Exercise'), keys,
    button('Start', () => { m.close(); const [sf, minor] = KEYS[key]; new Practice(warmup({ exercise: kind, sf, minor, variant: store.state.warmups }), { mode: 'wait' }); }, { cls: 'primary wide big', ico: 'start' })), { title: 'Warm-up', tone: 'play' });
}
