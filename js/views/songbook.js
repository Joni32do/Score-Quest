/* Play, for the guitar: songs with their chords and their tune, pieces in tabs, own tabs, and the page of a song. */

import { h, put, clear, icon, iconButton, button, segmented, toast, modal } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { mini } from '../ui/frets.js';
import { shelf } from '../ui/shelf.js';
import { app, store, openSong, importTab, melodyOf, openStage, closeStage } from '../app.js';
import { Files } from '../core/store.js';
import { TUNING, different } from '../core/guitar.js';
import { tuneOf, slot as tabSlot } from '../core/pluck.js';
import { midiName } from '../core/theory.js';
import { GUITAR_LADDER, ladderFor, bestOf } from '../core/coach.js';
import { GUITAR } from '../data/songs.js';
import { Guitar, partOf, slot } from './guitar.js';
import { Practice } from './practice.js';
import { hear, openTuner, openChanges } from './strings.js';
import { tile, stepDots, rename, erase, finished } from './play.js';

/** The lower part of Play when the guitar is chosen. */
export function songbook(root) {
  const { pieces } = store.state, own = h('section', { hidden: true });
  const row = (id, title, [level, chords] = [], sub = chords && chords.split(' ').join(' · '), at = slot(id)) => h('button', { type: 'button', class: 'item', onclick: () => openChords(id) }, h('span', { class: 'badge-ico' + (finished(pieces[at]) ? ' done' : '') }, level ? Math.min(9, Math.round(level)) : icon('guitar', 22)), h('span', { class: 't' }, h('b', null, title), sub && h('small', null, sub)), stepDots(at, GUITAR_LADDER.length) || icon('next', 20));
  const [last] = Object.entries(pieces).filter(([, p]) => /^(guitar|tab)$/.test(p.kind) && !finished(p)).sort((a, b) => b[1].last - a[1].last);
  put(root,
    last && h('button', { type: 'button', class: 'card go', onclick: async () => { const s = await openSong(last[0].replace(/^(gtr|tab):/, '')); if (s) goOn(s, last[1].kind === 'tab' && tabOf(s)); } }, h('span', { class: 'main-btn' }, icon('start', 26)), h('span', { class: 't' }, h('small', null, 'Continue'), h('b', null, last[1].title)), stepDots(last[0], GUITAR_LADDER.length)),
    h('div', { class: 'tiles' }, tile('tune', 'Tuner', () => openTuner()), tile('swap', 'Changes', () => openChanges()), tile('paste', 'Open tab', openTab)),
    own,
    shelf('guitar', 'Songs', ['first', 'tabs', 'folk', 'oldies', 'kids', 'christmas', 'german', 'classical'], p => (p.group === 'tabs' ? row(p.id, p.title, [p.level], p.composer, p.id) : row(p.id, p.title, GUITAR[p.id])), p => p.group === 'tabs' || p.id in GUITAR, p => GUITAR[p.id]?.[0] ?? p.level));
  Files.all('tab').then(tabs => { if (!tabs.length || !root.isConnected) return; own.hidden = false; put(own, h('h2', null, 'Your tabs'), h('div', { class: 'list' }, tabs.map(f => (f.chords?.[1] === '' ? row(f.id, f.title, f.chords, 'Tab', tabSlot(f.id)) : row(f.id, f.title, f.chords))))); });
}
/** The song as a tab: a piece for the guitar as it is, the lines with numbers of an own tab, or the tune of any other song in the key of its chords. */
const tabOf = song => (song.tab ? song : song.source === 'tab' ? { ...song.lead, id: tabSlot(song.id), title: song.title } : tuneOf(song, melodyOf(song), partOf(song)));
const stage = (id, steps) => Math.min(store.state.pieces[id]?.stage || 0, steps.length - 1);
const goOn = (song, tab, next = null) => (tab ? new Practice(tab, { step: ladderFor(tab)[stage(tab.id, ladderFor(tab))].id, next }) : new Guitar(song, { step: GUITAR_LADDER[stage(slot(song.id), GUITAR_LADDER)].id, next }));

/** The page of a song: its chords or its tab, and the way from listening to playing with the band. */
export async function openChords(id, next = null) {
  const song = await openSong(id);
  if (!song) return;
  const { shapes, capo } = song.tab ? { shapes: [] } : partOf(song), own = song.source === 'tab', body = h('div', { class: 'stage-body' }), ways = [shapes.length && 'chords', (!own || song.lead) && 'tab'].filter(Boolean);
  if (!ways.length) return toast('There are no chords in this song.');
  // Where the player was last; for something new the chords, unless an own tab has chords without words.
  const { pieces } = store.state;
  const last = [slot(id), tabSlot(id)].map(k => pieces[k]?.last || 0), sung = !own || song.lines.some(l => l.cells?.some(c => c.chord !== undefined) && l.cells.some(c => /\w/.test(c.text)));
  let way = ways.length > 1 && (last[1] > last[0] || (!last[0] && !sung)) ? 'tab' : ways[0];
  const draw = () => {
    const tab = way === 'tab' ? tabOf(song) : null, at = tab ? tab.id : slot(id), steps = tab ? ladderFor(tab) : GUITAR_LADDER, p = pieces[at] || { stage: 0, best: {} }, now = stage(at, steps), done = p.stage >= steps.length, fret = tab ? tab.capo : capo;
    const go = step => (tab ? new Practice(tab, { step, next }) : new Guitar(song, { step, next }));
    put(clear(body),
      h('h1', null, song.title), h('p', { class: 'by' }, [song.composer, fret > 0 && `Capo ${fret}`, tab && String(tab.tuning) !== String(TUNING) && `Tuning ${tab.tuning.map(m => midiName(m, -1, false, false)).join(' ')}`].filter(Boolean).join(' · ')),
      ways.length > 1 && segmented([['chords', 'Chords'], ['tab', own ? 'Tab' : 'Tune']], way, v => { way = v; draw(); }, 'What to play'),
      !tab && h('div', { class: 'chord-row' }, different(shapes).map(c => h('button', { type: 'button', class: 'chord', 'aria-label': `Hear ${c.name}`, onclick: () => hear(c, capo) }, h('b', null, c.name), mini(c.hold)))),
      h('div', { class: 'stack' }, button(done ? 'Play' : `${p.stage ? 'Continue' : 'Start'}: ${steps[now].title}`, () => go(steps[now].id), { cls: 'primary wide big', ico: 'start' })),
      h('div', { class: 'list ladder' }, steps.map((s, i) => h('button', { type: 'button', class: 'item' + (i === now && !done ? ' cur' : ''), onclick: () => go(s.id) }, h('span', { class: 'badge-ico' + (i < p.stage ? ' done' : '') }, i < p.stage ? icon('check', 22) : i + 1), h('span', { class: 't' }, h('b', null, s.title)), bestOf(p, s) !== null && h('span', { class: 'pill' }, bestOf(p, s) + '%')))),
      own ? h('div', { class: 'row' }, button('Rename', () => rename(song, () => openChords(id, next)), { cls: 'quiet' }), button('Delete', () => erase(song), { cls: 'quiet danger', ico: 'trash' }))
        : song.tab ? song.by && h('p', { class: 'note' }, `From a score by ${song.by}, `, h('a', { href: 'https://www.mutopiaproject.org', target: '_blank', rel: 'noopener' }, 'Mutopia'), ', ', h('a', { href: 'https://creativecommons.org/licenses/by/3.0/', target: '_blank', rel: 'noopener' }, 'CC BY 3.0'), '.')
        : h('div', { class: 'row stack' }, button('Sing it', () => { store.set('strum', true); closeStage(true); app.go('sing', { song: id }); }, { cls: 'grow', ico: 'sing' })));
  };
  draw();
  openStage(h('div', { class: 'stage', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }), themeButton()), body));
}

/** Chords and words from a web page, a book or a file. They stay on this device. */
function openTab() {
  const field = h('textarea', { class: 'field', rows: 9, placeholder: 'Paste chords or a tab here', 'aria-label': 'Tab', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  const take = async (text, name) => { try { const song = await importTab(text, name); m.close(); openChords(song.id); } catch (e) { toast(e.message, 5000); } };
  const pick = h('input', { type: 'file', style: { display: 'none' }, onchange: async () => { const [f] = pick.files; pick.value = ''; if (!f) return; if (f.size > 3e5) return toast('That is not a text file.', 5000); const data = await f.arrayBuffer(); let text; try { text = new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { text = new TextDecoder('windows-1252').decode(data); } take(text, f.name); } });
  const m = modal(h('div', { class: 'ask' }, field, pick, h('div', { class: 'row' }, button('File', () => pick.click(), { ico: 'upload', cls: 'grow' }), button('Open', () => take(field.value, ''), { cls: 'primary grow' }))), { title: 'Open tab', tone: 'play' });
}
