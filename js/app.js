/* What all screens share: sound, microphone, storage, songs, and the way from one screen to the next. */

import { Engine, Transport } from './audio/engine.js';
import { Mic } from './audio/mic.js';
import { Input } from './audio/input.js';
import { Store, Files, Songs } from './core/store.js';
import * as guide from './core/guide.js';
import { recordBadge } from './core/coach.js';
import { analyse } from './core/analysis.js';
import { songFromMidi, melodyPart } from './core/midi.js';
import { skyline, attachLyrics, fromLibrary, beatToSec } from './core/song.js';
import { songFromTab } from './core/tab.js';
import { part, different, levelOf } from './core/guitar.js';
import { fromTabs, tabLevel, slot as tabSlot } from './core/pluck.js';
import { buildIndex, identifySong } from './core/identify.js';
import { LIBRARY, getPiece } from './data/library.js';
import { SONGS, TABS, GUITAR } from './data/songs.js';
import { THEMES } from './data/themes.js';
import { h, icon, button, modal, toast, confetti } from './ui/dom.js';

export const store = new Store();
export const engine = new Engine();
export const transport = new Transport(engine);
export const mic = new Mic(engine);
export const input = new Input(engine, mic, store);
/** Filled in by main.js: go(view, params), refresh(). */
export const app = { go: () => {}, refresh: () => {} };

/* --- songs ------------------------------------------------------------------------------ */

const analyses = new WeakMap(), opened = new Map();
export function analysisOf(song) {
  let a = analyses.get(song);
  if (!a) {
    a = analyse(song); analyses.set(song, a);
    song.keys ||= [{ beat: 0, sf: a.key.sf, minor: a.key.minor }];      // files without a key signature
    song.level ||= a.level;
  }
  return a;
}
/** The line to sing or to recognise. Karaoke text is laid under it. */
export function melodyOf(song) {
  if (!song.melody) {
    song.melody = skyline((song.source === 'midi' ? melodyPart(song) : song.parts.find(p => p.role === 'rh') || song.parts[0]).notes);
    if (song.lyrics) attachLyrics(song.melody, song.lyrics);
  }
  return song.melody;
}
/** Built-in piece, song from the list, or imported file. */
export async function songById(id) {
  if (opened.has(id)) return opened.get(id);
  const listed = [...SONGS, ...TABS].find(s => s.id === id), notes = listed && await Songs.get(id);
  let song = getPiece(id) || (notes && (notes.tab ? fromTabs : fromLibrary)({ ...listed, ...notes }));
  if (!song) {
    const f = await Files.get(id);
    if (!f) return null;
    song = f.kind === 'tab' ? songFromTab(f.data) : songFromMidi(f.data, f.title); song.id = id; song.title = f.title;
  }
  opened.set(id, song);
  return song;
}
let turn = 0, note = null;
/** Another screen or another song: one that is still on its way does not open any more, and what was said about it goes. */
export function moveOn() { turn++; note?.remove(); note = null; }
/** For the screens: the song. Null if the user has moved on while it loaded, or if it cannot be had. Then `failed` runs, and they are told why. */
export async function openSong(id, failed = () => null) {
  moveOn();
  const mine = turn, late = setTimeout(() => { if (mine === turn) note = toast('Loading …', 20000); }, 500);
  let song = null, problem = 'This song could not be opened.';
  try { song = await songById(id); } catch (e) { problem = e.message; }
  clearTimeout(late);
  if (mine !== turn) return null;
  moveOn();
  if (!song) { const other = failed(); note = toast(other || problem, 4000); }
  return song;
}
export async function importFile(file) {
  if (file.size > 4e6) throw new Error('This file is too large for a MIDI file.');
  const data = await file.arrayBuffer(), head = new TextDecoder('latin1').decode(new Uint8Array(data, 0, Math.min(12, data.byteLength)));
  if (!head.startsWith('MThd') && !/^RIFF....RMID/s.test(head)) throw new Error(/\.(mp3|m4a|wav|aac|flac|ogg)$/i.test(file.name) ? 'That is a recording. The app needs a MIDI file (.mid).' : 'That is not a MIDI file (.mid).');
  const song = songFromMidi(data, file.name), level = analysisOf(song).level, known = recognise(song);
  if (song.unnamed && known?.sure > 0.75) song.title = known.title;           // better than a file name
  if (!(await Files.put({ id: song.id, title: song.title, kind: 'midi', data, added: Date.now(), level }))) toast('The file could not be saved. Close and reopen the app to keep it.', 5000);
  opened.set(song.id, song);
  const won = recordBadge(store.state, 'import');
  store.save(); announce({ badges: won });
  return song;
}
/** A tab as text: chords with words, six lines with numbers, or both. */
export async function importTab(text, name = '') {
  if (text.trim().length < 2) throw new Error('Nothing to open yet.');
  const song = songFromTab(text, name), id = 'tab-' + Date.now().toString(36);
  if (!song.chords.length && !song.lead) throw new Error('No chords or tab lines found in it.');
  const { shapes } = part(song, song.chords);
  song.id = id; opened.set(id, song);
  if (!(await Files.put({ id, title: song.title, kind: 'tab', data: text, added: Date.now(), chords: [shapes.length ? levelOf(shapes, beatToSec(song, song.end)) : tabLevel(song.lead), different(shapes).map(c => c.name).join(' ')] }))) toast('The tab could not be saved. Close and reopen the app to keep it.', 5000);
  return song;
}
export async function renameFile(id, title) { const f = await Files.get(id); if (!f) return; await Files.put({ ...f, title }); if (opened.has(id)) opened.get(id).title = title; for (const k of [id, 'gtr:' + id, tabSlot(id)]) if (store.state.pieces[k]) store.state.pieces[k].title = title; for (const i of store.state.plan?.items || []) if (i.id === id && i.kind === 'piece') i.title = title; store.save(); }
export async function removeFile(id) { await Files.remove(id); opened.delete(id); delete store.state.pieces[id]; delete store.state.pieces['gtr:' + id]; delete store.state.pieces[tabSlot(id)]; delete store.state.guitar[id]; delete store.state.voice.best[id]; if (store.state.plan?.items.some(i => i.id === id)) store.state.plan = null; store.save(); }
/** Opens the file picker. iPhones know no file type for MIDI, so every file can be picked and is checked afterwards. */
export function pickMidi() {
  return new Promise(done => {
    const el = h('input', { type: 'file', style: { display: 'none' }, onchange: async () => { const f = el.files[0]; el.remove(); if (!f) return done(null); try { done(await importFile(f)); } catch (e) { toast(e.message, 5000); done(null); } }, oncancel: () => { el.remove(); done(null); } });
    document.body.append(el); el.click();
  });
}
/** What the coach may choose from for the instrument of the user: the built-in pieces, and songs from the list once they are started. */
export function catalogue(me = store.settings.me) {
  const { pieces } = store.state;
  if (me === 'sing') return LIBRARY.filter(p => p.lyrics || p.sing);
  if (me !== 'guitar') return [...LIBRARY.map(d => { const k = Array.isArray(d.key) ? d.key[0] : d.key; return { id: d.id, title: d.title, level: d.level, sf: k.sf, minor: !!k.minor }; }), ...SONGS.filter(s => pieces[s.id])];
  const of = (id, song, title, tab) => { const [level, chords] = GUITAR[song] || [TABS.find(t => t.id === song)?.level || 3]; return { id, song, title, tab, chords, level: tab && GUITAR[song] ? 2 : level }; };
  const begun = Object.entries(pieces).filter(([, p]) => p.kind === 'guitar' || p.kind === 'tab').map(([id, p]) => of(id, id.replace(/^(gtr|tab):/, ''), p.title, p.kind === 'tab'));
  return [...begun, ...LIBRARY.filter(p => GUITAR[p.id] && !pieces['gtr:' + p.id]).map(p => of('gtr:' + p.id, p.id, p.title))];
}
/** Somebody opens a part of the app: from now on it has its place in the bar below. */
export function meet(id) { if (guide.meet(store.state, id)) store.save(); }
/** What the user wants to learn: 'piano', 'guitar' or 'sing'. */
export function learn(me) { Object.assign(store.settings, me === 'sing' ? { me } : { me, on: me }); guide.meet(store.state, me); store.save(); }

let index = null;
export const tuneIndex = () => (index ||= buildIndex([...THEMES.map(t => [...t, SONGS.find(s => t[0].includes(s.title))?.id]), ...LIBRARY.map(d => [d.title, d.composer, skyline(getPiece(d.id).parts[0].notes).slice(0, 30), 'library', d.id]), ...SONGS.filter(s => s.tune).map(s => [s.title, s.composer, s.tune, 'song', s.id])]));
/** "This is …" for an imported song, or null. */
export function recognise(song) {
  if (song.found === undefined) { const [m] = identifySong(tuneIndex(), song, 1); song.found = m && m.sure > 0.4 ? m : null; }
  return song.found;
}

/* --- screens ----------------------------------------------------------------------------- */

let stage = null;
/** Show a full screen over the tabs. `close` runs once when it goes away, `hide` whenever the app leaves the screen, so that no microphone stays on. */
export function openStage(el, close, hide) {
  closeStage(true); moveOn();
  stage = { el, close, hide, was: document.activeElement };
  document.querySelector('#app').inert = true;
  document.body.append(el);
  el.tabIndex = -1; el.focus({ preventScroll: true });
}
export function closeStage(silent = false) {
  if (!stage) return;
  const s = stage;
  stage = null; document.querySelector('.bubble')?.remove();
  try { s.close?.(); } finally { s.el.remove(); document.querySelector('#app').inert = false; }
  if (!silent) { s.was?.focus?.({ preventScroll: true }); app.refresh(); }
}
export const stageOpen = () => !!stage;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.hidden) stage?.hide?.(); else if (wanted) awake(true); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('.scrim')) closeStage(); });
}

/** Asked once, because without headphones the microphone hears the app as well. Resolves to false if the question was dismissed. */
export const knowsHeadphones = () => store.settings.headphones !== null;
export function askHeadphones() {
  if (knowsHeadphones()) return Promise.resolve(true);
  return new Promise(done => {
    const pick = v => () => { engine.start(); store.set('headphones', v); m.close(); };
    const m = modal(h('div', { class: 'ask center' }, icon('phones', 52), h('p', null, 'With them, the app hears only you.'), h('div', { class: 'row' }, button('No', pick(false), { cls: 'grow' }), button('Yes', pick(true), { cls: 'primary grow' }))), { title: 'Are you wearing headphones?', onclose: () => done(knowsHeadphones()) });
  });
}

/** Keep the screen on while practising. */
let lock = null, wanted = false;
export async function awake(on) {
  wanted = on;
  if (on && (!lock || lock.released)) { try { lock = await navigator.wakeLock?.request('screen'); } catch { lock = null; } }
  if (!wanted && lock) { lock.release().catch(() => {}); lock = null; }
}

/** Good news after an exercise that has no result page of its own. */
export function announce(r) {
  const b = r.badges?.[0];
  if (b) { toast(`Badge earned: ${b[2]}`, 3600); confetti(); if (engine.ctx) engine.chime('level'); } else if (r.goalReached) { toast('Daily goal reached.', 3200); confetti(); }
}
