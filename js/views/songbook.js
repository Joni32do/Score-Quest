/* Play, for the guitar: songs with their chords, own tabs, and the page of a song. */

import { h, put, icon, iconButton, button, toast, ask, modal } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { mini } from '../ui/frets.js';
import { shelf } from '../ui/shelf.js';
import { app, store, openSong, importTab, openStage, closeStage } from '../app.js';
import { Files } from '../core/store.js';
import { different } from '../core/guitar.js';
import { GUITAR_LADDER, bestOf } from '../core/coach.js';
import { GUITAR } from '../data/songs.js';
import { Guitar, partOf, slot } from './guitar.js';
import { hear, openTuner, openChanges } from './strings.js';
import { tile, stepDots, rename, erase, finished } from './play.js';

/** The lower part of Play when the guitar is chosen. */
export function songbook(root) {
  const { pieces } = store.state, own = h('section', { hidden: true });
  const row = (id, title, [level, chords] = []) => h('button', { type: 'button', class: 'item', onclick: () => openChords(id) }, h('span', { class: 'badge-ico' + (finished(pieces[slot(id)]) ? ' done' : '') }, level ? Math.min(9, Math.round(level)) : icon('guitar', 22)), h('span', { class: 't' }, h('b', null, title), chords && h('small', null, chords.split(' ').join(' · '))), stepDots(slot(id), GUITAR_LADDER.length) || icon('next', 20));
  const [last] = Object.entries(pieces).filter(([, p]) => p.kind === 'guitar' && !finished(p)).sort((a, b) => b[1].last - a[1].last);
  put(root,
    last && h('button', { type: 'button', class: 'card go', onclick: async () => { const s = await openSong(last[0].slice(4)); if (s) goOn(s); } }, h('span', { class: 'main-btn' }, icon('start', 26)), h('span', { class: 't' }, h('small', null, 'Continue'), h('b', null, last[1].title)), stepDots(last[0], GUITAR_LADDER.length)),
    h('div', { class: 'tiles' }, tile('tune', 'Tuner', () => openTuner()), tile('swap', 'Changes', () => openChanges()), tile('paste', 'Open tab', openTab)),
    own,
    shelf('guitar', 'Songs', ['first', 'folk', 'oldies', 'kids', 'christmas', 'german', 'classical'], p => row(p.id, p.title, GUITAR[p.id]), p => p.id in GUITAR, p => GUITAR[p.id][0]));
  Files.all('tab').then(tabs => { if (!tabs.length || !root.isConnected) return; own.hidden = false; put(own, h('h2', null, 'Your tabs'), h('div', { class: 'list' }, tabs.map(f => row(f.id, f.title, f.chords)))); });
}
const goOn = (song, next = null) => new Guitar(song, { step: GUITAR_LADDER[Math.min(store.state.pieces[slot(song.id)]?.stage || 0, GUITAR_LADDER.length - 1)].id, next });

/** The page of a song: its chords, and the way from listening to playing with the band. */
export async function openChords(id, next = null) {
  const song = await openSong(id);
  if (!song) return;
  const { shapes, capo } = partOf(song), all = different(shapes), tab = song.source === 'tab', p = store.state.pieces[slot(id)] || { stage: 0, best: {} }, steps = GUITAR_LADDER, at = Math.min(p.stage, steps.length - 1), done = p.stage >= steps.length;
  if (!shapes.length) return toast('There are no chords in this song.');
  const go = step => new Guitar(song, { step, next });
  openStage(h('div', { class: 'stage', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }), themeButton()),
    h('div', { class: 'stage-body' },
      h('h1', null, song.title), h('p', { class: 'by' }, [song.composer, capo && `Capo ${capo}`].filter(Boolean).join(' · ')),
      h('div', { class: 'chord-row' }, all.map(c => h('button', { type: 'button', class: 'chord', 'aria-label': `Hear ${c.name}`, onclick: () => hear(c, capo) }, h('b', null, c.name), mini(c.hold)))),
      h('div', { class: 'stack' }, button(done ? 'Play' : `${p.stage ? 'Continue' : 'Start'}: ${steps[at].title}`, () => go(steps[at].id), { cls: 'primary wide big', ico: 'start' })),
      h('div', { class: 'list ladder' }, steps.map((s, i) => h('button', { type: 'button', class: 'item' + (i === at && !done ? ' cur' : ''), onclick: () => go(s.id) }, h('span', { class: 'badge-ico' + (i < p.stage ? ' done' : '') }, i < p.stage ? icon('check', 22) : i + 1), h('span', { class: 't' }, h('b', null, s.title)), bestOf(p, s) !== null && h('span', { class: 'pill' }, bestOf(p, s) + '%')))),
      tab ? h('div', { class: 'row' }, button('Rename', () => rename(song, () => openChords(id, next)), { cls: 'quiet' }), button('Delete', () => erase(song), { cls: 'quiet danger', ico: 'trash' }))
        : h('div', { class: 'row stack' }, button('Sing it', () => { store.set('strum', true); closeStage(true); app.go('sing', { song: id }); }, { cls: 'grow', ico: 'sing' })))));
}

/** Chords and words from a web page, a book or a file. They stay on this device. */
function openTab() {
  const field = h('textarea', { class: 'field', rows: 9, placeholder: 'Paste chords and words here', 'aria-label': 'Tab', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  const take = async (text, name) => { try { const song = await importTab(text, name); m.close(); openChords(song.id); } catch (e) { toast(e.message, 5000); } };
  const pick = h('input', { type: 'file', style: { display: 'none' }, onchange: async () => { const [f] = pick.files; pick.value = ''; if (!f) return; if (f.size > 3e5) return toast('That is not a text file.', 5000); const data = await f.arrayBuffer(); let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { text = new TextDecoder('windows-1252').decode(data); } take(text, f.name); } });
  const m = modal(h('div', { class: 'ask' }, field, pick, h('div', { class: 'row' }, button('File', () => pick.click(), { ico: 'upload', cls: 'grow' }), button('Open', () => take(field.value, ''), { cls: 'primary grow' }))), { title: 'Open tab', tone: 'play' });
}
