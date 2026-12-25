/* Play: piano or guitar. For the piano: the library, own files, exercises, and the page of a piece with its ladder. */

import { h, put, iconButton, button, toast, ask, segmented, modal, refill } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { shelf, ALL } from '../ui/shelf.js';
import { hero, tool, songRow, ladder, finished } from '../ui/cards.js';
import { app, store, openSong, pickMidi, openStage, closeStage, analysisOf, removeFile, renameFile, recognise } from '../app.js';
import { Files } from '../core/store.js';
import { known } from '../core/guide.js';
import { ladderFor, weakSpot, forYou, grade } from '../core/coach.js';
import { fiveFinger, scale, arpeggio, cadence, sightReading } from '../data/exercises.js';
import { keyName } from '../core/theory.js';
import { Practice } from './practice.js';
import { songbook, guitarSongs } from './songbook.js';
import { head } from './settings.js';

/** `all`: 'piano' or 'guitar' for the page with all songs. */
export function playView(root, { on, all } = {}) {
  if (on) store.set('on', on);
  if (all) return put(root, head('All songs', () => app.go('play', { all: '' })), all === 'guitar' ? guitarSongs() : shelf('play', ['first', 'classical', 'folk', 'oldies', 'kids', 'christmas', 'german'], p => songRow(p, () => openPiece(p.id))));
  const guitar = store.settings.on === 'guitar', both = known(store.state, 'piano') && known(store.state, 'guitar');
  put(root, head(both ? 'Play' : guitar ? 'Guitar' : 'Piano'), both && segmented([['piano', 'Piano'], ['guitar', 'Guitar']], store.settings.on, v => app.go('play', { on: v }), 'Instrument'));
  (guitar ? songbook : pianoSide)(root);
}
function pianoSide(root) {
  const { state } = store, { pieces } = state, [last] = Object.entries(pieces).filter(([, p]) => p.kind === 'piece' && !finished(p)).sort((a, b) => b[1].last - a[1].last), songs = ALL.filter(p => p.group !== 'tabs'), list = forYou(state, songs, { skip: last?.[0], n: last ? 3 : 4 });
  put(root,
    last ? goingOn(last[1], 'play', async () => { const s = await openSong(last[0]); if (s) goOn(s); }) : hero({ ico: 'play', title: list[0].title, text: 'A good one to begin with', run: () => openPiece(list[0].id) }),
    songsForYou(list.slice(last ? 0 : 1).map(p => songRow(p, () => openPiece(p.id))), () => app.go('play', { all: 'piano' })),
    ownFiles('midi', 'Your music', f => songRow({ id: f.id, title: f.title, composer: null }, () => openPiece(f.id))),
    h('section', null, h('h2', null, 'Practise'), h('div', { class: 'list' },
      tool('hum', 'Warm-up', 'Loosen your fingers', chooseWarmup), tool('book', 'Sight-reading', 'A tune you have never seen', () => sight()), tool('upload', 'Your own music', 'Open a MIDI file', async () => { const s = await pickMidi(); if (s) openPiece(s.id); }))));
}
/** The piece somebody is in the middle of. */
export const goingOn = (p, ico, run) => hero({ ico, title: p.title, text: `Step ${p.stage + 1} of ${p.steps}`, run, label: 'Go on' });
/** A few songs that fit now, and the way to all the others. */
export const songsForYou = (rows, all) => h('section', null, h('h2', null, 'Songs for you'), h('div', { class: 'list' }, rows), button('All songs', all, { cls: 'wide', ico: 'look' }));
/** Files from the user: the newest ones, the others on request. The section shows up as soon as there are any. */
export function ownFiles(kind, title, row, some = 3) {
  const box = h('section', { hidden: true });
  Files.all(kind).then(list => {
    if (!list.length || !box.isConnected) return;
    const rows = h('div', { class: 'list' }, list.slice(0, some).map(row)), more = list.length > some && button(`Show all ${list.length}`, () => { more.remove(); put(rows, list.slice(some).map(row)); }, { cls: 'quiet wide' });
    box.hidden = false; put(box, h('h2', null, title), rows, more);
  });
  return box;
}
/** Straight into the next step of a piece. */
export function goOn(song, next = null) { const steps = ladderFor(song); new Practice(song, { step: steps[Math.min(store.state.pieces[song.id]?.stage || 0, steps.length - 1)].id, next }); }

/** The page of one piece. */
export async function openPiece(id, next = null) {
  const song = await openSong(id);
  if (!song) return;
  analysisOf(song);
  const body = h('div', { class: 'stage-body' }), page = h('div', { class: 'stage', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }), themeButton()), body);
  const p = store.state.pieces[id] || { stage: 0, best: {} }, steps = ladderFor(song), done = p.stage >= steps.length, weak = weakSpot(p), found = song.source === 'midi' ? recognise(song) : null;
  const go = o => new Practice(song, { ...o, next }), leave = view => () => { closeStage(true); app.go(view, { song: id }); }, met = view => known(store.state, view);
  put(body,
    h('h1', null, song.title), h('p', { class: 'by' }, [song.composer || (found && (found.title === song.title ? found.composer : `${found.title}, ${found.composer}`)), grade(song.level)].filter(Boolean).join(' · ')),
    done && button('Play', () => go({ step: steps.at(-1).id }), { cls: 'primary wide big', ico: 'start' }),
    ladder(steps, p, step => go({ step })),
    weak && button(`Fix bar${weak.to > weak.from ? `s ${weak.from}–${weak.to}` : ' ' + weak.from}`, () => go({ loop: barsAt(song, weak.from, weak.to), drill: true, mode: 'wait' }), { cls: 'wide', ico: 'target' }),
    (met('listen') || met('sing')) && h('div', { class: 'row stack' }, met('listen') && button('Look inside', leave('listen'), { cls: 'grow', ico: 'listen' }), met('sing') && button('Sing it', leave('sing'), { cls: 'grow', ico: 'sing' })),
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
