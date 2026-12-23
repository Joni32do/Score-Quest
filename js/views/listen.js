/* Listen: take a song apart, find tunes by humming, name chords from the air, train the ear. */

import { h, put, clear, icon, iconButton, button, toggle, toast, clock, segmented } from '../ui/dom.js';
import { app, engine, transport, store, mic, awake, openStage, closeStage, songById, pickMidi, analysisOf, recognise, tuneIndex, melodyOf } from '../app.js';
import { Files } from '../core/store.js';
import { Roll, ROLE } from '../ui/roll.js';
import { Keys } from '../ui/keys.js';
import { Lane } from '../ui/lane.js';
import { LIBRARY } from '../data/library.js';
import { beatToSec, secToBeat, barAt, parseNotes } from '../core/song.js';
import { guessStyle, LEVEL_WORDS, keyOfChroma } from '../core/analysis.js';
import { ChordEar } from '../core/chordear.js';
import { identifyHum } from '../core/identify.js';
import { segmentNotes } from '../core/voice.js';
import { chordName, chordPcs, romanNumeral, chordRole, keyName, mod } from '../core/theory.js';
import { arrange, styleFor } from '../audio/band.js';
import { instrumentOf, INSTRUMENTS } from '../audio/engine.js';
import { VoiceIn } from '../audio/voice-in.js';
import { log } from '../core/coach.js';
import { openGame, GAME_LIST } from './games.js';
import { openPiece } from './play.js';

const FIRST = ['canon', 'blues', 'entertainer', 'greensleeves', 'prelude', 'gymnopedie'];

export function listenView(root, { song } = {}) {
  const row = (id, title, sub) => h('button', { type: 'button', class: 'item', onclick: () => explore(id) }, h('span', { class: 'badge-ico' }, icon('listen', 22)), h('span', { class: 't' }, h('b', null, title), h('small', null, sub)), icon('next', 20));
  const tile = (ico, title, sub, onclick) => h('button', { type: 'button', class: 'tile', onclick }, icon(ico), h('b', null, title), h('small', null, sub));
  const own = h('section', { hidden: true }), pieces = h('div', { class: 'list' }, FIRST.map(id => LIBRARY.find(p => p.id === id)).map(p => row(p.id, p.title, p.composer)));
  const more = button('Show all pieces', () => { more.remove(); put(pieces, ...LIBRARY.filter(p => !FIRST.includes(p.id)).map(p => row(p.id, p.title, p.composer))); }, { cls: 'quiet' });
  put(root, 
    h('header', { class: 'head' }, h('div', null, h('h1', null, 'Listen'), h('p', null, 'Open a song and see how it works.'))),
    h('div', { class: 'tiles lead' },
      tile('upload', 'Open a MIDI file', 'Key, chords, form, and what it is', async () => { const s = await pickMidi(); if (s) explore(s.id); }),
      tile('hum', 'What is this tune?', 'Hum it, the app looks it up', humToFind),
      tile('phones', 'What chord is that?', 'Hold the phone to any music', liveChords)),
    own,
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Train your ear'), store.state.ear.right ? h('small', null, `${store.state.ear.right} right answers so far`) : null), h('div', { class: 'tiles lead' }, GAME_LIST.map(g => tile(g.ico, g.title, 'Five questions', () => openGame(g.id))))),
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Take one of these apart')), pieces, h('div', { class: 'row', style: { 'justify-content': 'center' } }, more)));
  Files.all().then(list => { if (list.length && root.isConnected) { own.hidden = false; put(own, h('div', { class: 'sec' }, h('h2', null, 'Your files')), h('div', { class: 'list' }, list.map(f => row(f.id, f.title, 'MIDI file')))); } });
  if (song) explore(song);
}

const frameOf = (title, tone = 'listen', right = null) => {
  const body = h('div', { class: 'stage-body' }), sub = h('small');
  return { body, sub, stage: h('div', { class: 'stage', 'data-tone': tone, role: 'dialog', 'aria-label': title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }, h('b', null, title), sub), right || h('span', { style: { width: '46px' } })), body) };
};

/* --- one song, explained ------------------------------------------------------------------ */

const ROLE_TEXT = { home: 'at rest', away: 'on the way', tension: 'wants to go home', colour: 'borrowed from another key' };

export async function explore(id) {
  const song = await songById(id).catch(() => null);
  if (!song) return toast('This song could not be opened.');
  const a = analysisOf(song), found = song.source === 'midi' ? recognise(song) : null, style = guessStyle(song, a), { body, stage } = frameOf(song.title);
  const generated = song.parts.every(p => p.role === 'rh' || p.role === 'lh') && styleFor(song, a) !== 'none', band = { name: 'Band, added by the app', gen: true }, muted = new Set(generated ? [band] : []);
  let beat = 0, speed = 1, raf = 0, playing = false, nowChord = null, spent = 0, since = 0, stop = 0;

  const roll = new Roll(song, a, { onSeek: b => jump(b) }); roll.muted = muted;
  const time = h('small'), main = h('button', { type: 'button', class: 'main-btn', onclick: () => (playing ? pause() : play()) }), big = h('div', { class: 'big' }), role = h('span', { class: 'role' }), why = h('p', { class: 'note' });
  const moments = a.moments.map(m => h('button', { type: 'button', class: 'item moment', onclick: () => { const b = song.bars[Math.max(0, barAt(song, m.beat) - 1)].beat; jump(b); play(Math.min(song.end, song.bars[barAt(song, m.beat)].beat + 2 * song.bars[0].len + (m.beat - b))); } }, h('span', { class: 'badge-ico' }, m.bar), h('span', { class: 't' }, h('b', null, m.title), h('small', { style: { 'white-space': 'normal' } }, m.text)), icon('start', 18)));

  const show = () => {
    roll.set(beat); time.textContent = `${clock(beatToSec(song, beat) / speed)} / ${clock(a.seconds / speed)}`;
    roll.canvas.setAttribute('aria-valuenow', String(song.bars[barAt(song, beat)].index));
    let i = a.chords.findIndex(c => c.beat <= beat + 1e-3 && c.beat + c.dur > beat + 1e-3);
    if (i !== nowChord) {
      nowChord = i; const c = a.chords[i], later = c && a.chords.slice(i + 1).find(x => x.name !== c.name);
      big.textContent = c ? c.name : '–'; role.textContent = c ? ROLE[c.role][1] : ''; role.style.background = c ? ROLE[c.role][0] : 'none'; role.hidden = !c;
      why.textContent = c ? `${c.roman}, ${ROLE_TEXT[c.role]}.${later ? ` Next: ${later.name}.` : ''}` : 'No chord here.';
    }
    moments.forEach((m, k) => m.classList.toggle('on', playing && Math.abs(a.moments[k].beat - beat) < song.bars[0].len * 0.75));
  };
  const button_ = () => { put(clear(main), icon(playing ? 'pause' : 'start', 26)); main.setAttribute('aria-label', playing ? 'Pause' : 'Play'); main.classList.toggle('run', playing); };
  const events = () => [...song.parts.flatMap((p, k) => p.notes.map(n => ({ inst: p.role === 'drums' ? 'drums' : instrumentOf(p.program), beat: n.beat, dur: n.dur, midi: n.midi, vel: n.vel, bus: 'part' + k }))), ...(generated ? arrange(song, a.chords, styleFor(song, a)).map(e => ({ ...e, bus: 'gen' })) : [])];
  const levels = () => { song.parts.forEach((p, k) => engine.setBus('part' + k, muted.has(p) ? 0 : 1)); engine.setBus('gen', muted.has(band) ? 0 : 0.7); };
  async function play(until = 0) {
    await engine.start(); engine.setVolume(store.settings.volume);
    const ev = events(); await engine.load(ev.map(e => e.inst));
    if (!stage.isConnected) return;
    if (beat >= song.end - 0.1) beat = 0;
    levels(); transport.onNote = null; stop = until; awake(true);
    transport.play({ events: ev, toSec: b => beatToSec(song, b), toBeat: s => secToBeat(song, s), from: beat, to: song.end, speed, onEnd: () => { beat = 0; pause(); } });
    playing = true; since = performance.now(); button_(); raf ||= requestAnimationFrame(tick);
  }
  function pause() { if (playing) { spent += (performance.now() - since) / 1000; if (transport.playing) beat = Math.max(0, transport.beat); transport.stop(); } playing = false; stop = 0; cancelAnimationFrame(raf); raf = 0; awake(false); button_(); show(); }
  function jump(b) { const was = playing, until = stop; if (was) { spent += (performance.now() - since) / 1000; transport.stop(); } beat = b; show(); if (was) play(until > b ? until : 0); }
  function tick() { raf = 0; if (!playing) return; raf = requestAnimationFrame(tick); beat = Math.max(0, Math.min(song.end - 0.01, transport.beat)); if (stop && beat >= stop) return pause(); show(); }

  const facts = `${style ? style[0].toUpperCase() + style.slice(1) : 'A piece'} in ${keyName(a.key.sf, a.key.minor)}. ${clock(a.seconds)} long, ${song.bars.length} bars, level ${a.level} of 10 for the piano (${LEVEL_WORDS[a.level].toLowerCase()}).`;
  const mixer = [...song.parts, ...(generated ? [band] : [])];
  put(body, 
    found ? h('div', { class: 'card found' }, h('small', null, found.sure > 0.75 ? 'I know this one' : 'This could be'), h('h2', null, found.title), h('p', null, found.composer)) : null,
    h('p', { style: { 'margin-block': '14px' } }, facts),
    roll.canvas, h('div', { class: 'row', style: { 'margin-block': '10px' } }, main, h('div', { class: 'grow' }, time), segmented([[0.75, '75%'], [1, '100%'], [1.25, '125%']], 1, v => { speed = v; if (playing) { beat = transport.beat; play(stop); } show(); }, 'Speed')),
    a.chords.length ? h('div', { class: 'card' }, h('div', { class: 'nowchord', style: { margin: 0 } }, big, role), why, h('div', { class: 'legend' }, Object.values(ROLE).map(([c, l]) => h('span', null, h('i', { style: { background: c } }), l)))) : null,
    moments.length ? h('section', null, h('div', { class: 'sec' }, h('h2', null, 'What to listen for')), h('div', { class: 'list' }, moments)) : null,
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'How it is made')), h('div', { class: 'facts' }, a.cards.map(c => h('div', { class: 'card' }, h('small', null, c.kicker), h('h3', null, c.title), h('p', null, c.text))))),
    mixer.length > 1 ? h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Who plays'), h('small', null, 'Switch parts off to hear the others')), h('div', { class: 'card', style: { padding: '6px 16px' } }, mixer.map(p => toggle(p.gen ? p.name : p.name || INSTRUMENTS[p.role === 'drums' ? 'drums' : instrumentOf(p.program)], !muted.has(p), on => { if (on) muted.delete(p); else muted.add(p); if (engine.ctx) levels(); roll.refresh(); }, p.gen ? null : `${p.role === 'rh' && song.parts.length > 1 ? 'Melody, ' : p.role === 'lh' ? 'Low part, ' : ''}${INSTRUMENTS[p.role === 'drums' ? 'drums' : instrumentOf(p.program)].toLowerCase()}`)))) : null,
    h('section', null, h('div', { class: 'row' }, button('Play it', () => openPiece(id), { cls: 'grow', ico: 'play' }), button('Sing it', () => { closeStage(true); app.go('sing', { song: id }); }, { cls: 'grow', ico: 'sing' }))));
  button_(); show();
  openStage(stage, () => {
    pause(); roll.destroy(); if (engine.ctx) mixer.forEach((p, k) => engine.setBus('part' + k, 1));
    if (spent > 15) { const sec = Math.min(spent, 900); log(store.state, { kind: 'listen', seconds: sec, xp: Math.round(Math.min(20, sec / 12)) }); store.save(); }
  });
}

/* --- hum to find ------------------------------------------------------------------------------- */

async function humToFind() {
  const { body, stage } = frameOf('What is this tune?'), voice = new VoiceIn();
  let frames = [], raf = 0, on = false, t0 = 0;
  const lane = new Lane(() => (on ? engine.now - t0 : frames.length ? frames[frames.length - 1].t : 0), { span: 7, head: 0.86 }); lane.canvas.classList.add('short');
  const out = h('div', { 'aria-live': 'polite' }), main = button('Start humming', () => (on ? finish() : begin()), { cls: 'primary wide', ico: 'sing' }), hint = h('p', { class: 'note' }, 'Hum or sing “la la la” for five seconds or more. The key and the speed do not matter.');
  put(body, hint, h('div', { style: { height: '200px', 'margin-block': '14px', display: 'flex' } }, lane.canvas), main, out);
  openStage(stage, () => { cancelAnimationFrame(raf); voice.close(); lane.destroy(); if (engine.ctx) engine.hush(); awake(false); });
  async function begin() {
    try { engine.hush?.(); await voice.open(); } catch (e) { return toast(e.message, 6000); }
    if (!stage.isConnected) return voice.close();
    frames = []; lane.reset(); clear(out); on = true; t0 = engine.now; main.lastChild.textContent = 'Done, look it up'; awake(true); loop();
  }
  function loop() { if (!on) return; raf = requestAnimationFrame(loop); const f = voice.read(); if (f) { f.t -= t0; frames.push(f); lane.add(f.t, f.midi); lane.autoRange(); } lane.draw(); if (engine.now - t0 > 25) finish(); }
  function finish() {
    on = false; cancelAnimationFrame(raf); voice.close(); awake(false); main.lastChild.textContent = 'Hum again';
    const notes = segmentNotes(frames).map(n => ({ beat: n.t, dur: n.dur, midi: n.midi }));
    if (notes.length < 5) { put(clear(out), h('p', { class: 'empty' }, `I heard only ${notes.length} clear note${notes.length === 1 ? '' : 's'}. Sing a little louder, with a new “la” for every note.`)); return; }
    const hits = identifyHum(tuneIndex(), notes, 5), best = hits[0].score;
    put(clear(out), h('div', { class: 'sec', style: { 'margin-top': '22px' } }, h('h2', null, best > 0.78 ? 'Found it' : best > 0.62 ? 'It could be one of these' : 'Not sure. The closest are'), h('small', null, `${notes.length} notes heard`)),
      h('div', { class: 'list' }, hits.slice(0, best > 0.78 ? 3 : 5).map(m => h('div', { class: 'item' }, h('button', { type: 'button', class: 'icon-btn', 'aria-label': `Play ${m.title}`, onclick: () => hear(m) }, icon('start')), h('span', { class: 't' }, h('b', null, m.title), h('small', null, m.composer)), m.piece ? button('Play', () => openPiece(m.piece)) : h('span', { class: 'pill' }, Math.round(100 * Math.min(1, m.score)) + '%')))),
      h('p', { class: 'note', style: { 'margin-top': '10px' } }, `The app knows ${tuneIndex().length} classical themes, folk songs and carols by heart. It does not know current songs.`));
  }
  async function hear(m) { await engine.start(); await engine.load(['piano']); engine.hush(); const t = engine.now + 0.05; for (const n of m.notes.slice(0, 40)) engine.play({ inst: 'piano', midi: n.midi, when: t + n.beat * 0.5, dur: n.dur * 0.5, vel: 84 }); }
}

/* --- chords from the air -------------------------------------------------------------------------- */

async function liveChords() {
  const { body, stage } = frameOf('What chord is that?'), keys = new Keys({ names: 'all' }), big = h('div', { class: 'chord-now', 'aria-live': 'polite' }, '…'), role = h('p', { class: 'comment' }, 'Play something, or hold the phone to a loudspeaker.'), past = h('div', { class: 'chips past' }), key = h('p', { class: 'note' });
  let ear = null, raf = 0, last = null, noted = null, at = 0;
  put(body, h('div', { class: 'center' }, big, role, key, past)); keys.el.classList.add('inline'); put(stage, keys.el); stage.classList.add('compact');
  openStage(stage, () => { cancelAnimationFrame(raf); mic.stop(); keys.destroy(); awake(false); });
  try { await mic.start({ headphones: true }); } catch (e) { put(clear(body), h('p', { class: 'empty' }, e.message), button('Try again', () => { closeStage(true); liveChords(); }, { cls: 'primary' })); return; }
  if (!stage.isConnected) return mic.stop();
  ear = new ChordEar(mic.sampleRate); awake(true);
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (engine.now - at < 0.048) return;
    const f = mic.read(); if (!f) return;
    at = f.t;
    const c = ear.push(f.x, f.t), id = c && c.root + c.quality;
    if (id === last) return;
    last = id;
    const k = keyOfChroma(ear.all), sure = ear.all.reduce((a, b) => a + b) > 60;
    if (!c) { big.textContent = '…'; keys.lights([]); return; }
    big.textContent = chordName(c, k.sf, k.minor);
    const pcs = chordPcs(c), notes = pcs.map(p => 60 + mod(p - 60, 12)).sort((a, b) => a - b); keys.lights(notes.map(m => [m, '#ff9800'])); keys.focus(notes);
    role.textContent = sure ? `${romanNumeral(c, k.sf, k.minor)}: ${ROLE_TEXT[chordRole(c, k.sf, k.minor)]}.` : 'Listening for the key …';
    key.textContent = sure ? `Most likely ${keyName(k.sf, k.minor)}.` : '';
    // The trail keeps the plain chord: passing melody notes come and go as sevenths.
    const name = chordName({ root: c.root, bass: c.root, quality: { m: 'm', m7: 'm', m7b5: 'dim', dim: 'dim', dim7: 'dim', aug: 'aug' }[c.quality] || '' }, k.sf, k.minor);
    if (name !== noted) { noted = name; put(past, h('span', { class: 'chip' }, name)); while (past.children.length > 16) past.firstChild.remove(); }
  };
  loop();
}
