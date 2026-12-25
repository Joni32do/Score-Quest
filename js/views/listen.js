/* Listen: take a song apart, find tunes by humming, name chords from the air, train the ear. */

import { h, put, clear, icon, iconButton, button, toggle, toast, clock, segmented } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { shelf } from '../ui/shelf.js';
import { hero, tool, songRow } from '../ui/cards.js';
import { app, engine, transport, store, mic, awake, openStage, closeStage, openSong, pickMidi, analysisOf, recognise, tuneIndex } from '../app.js';
import { Roll, ROLE } from '../ui/roll.js';
import { Keys } from '../ui/keys.js';
import { Lane } from '../ui/lane.js';
import { beatToSec, secToBeat, barAt } from '../core/song.js';
import { guessStyle, keyOfChroma } from '../core/analysis.js';
import { ChordEar } from '../core/chordear.js';
import { identifyHum } from '../core/identify.js';
import { segmentNotes } from '../core/voice.js';
import { chordName, chordPcs, chordRole, keyName, mod } from '../core/theory.js';
import { arrange, styleFor } from '../audio/band.js';
import { instrumentOf, INSTRUMENTS } from '../audio/engine.js';
import { VoiceIn } from '../audio/voice-in.js';
import { log, grade } from '../core/coach.js';
import { known } from '../core/guide.js';
import { openGame } from './games.js';
import { openPiece, ownFiles } from './play.js';
import { head } from './settings.js';

/** `all`: the page with the songs to look into. `open`: 'hum' goes straight to finding a tune. */
export function listenView(root, { song, all, open } = {}) {
  if (all) put(root, head('Look inside', () => app.go('listen', { all: '' })),
    ownFiles('midi', 'Your music', f => songRow({ id: f.id, title: f.title }, () => explore(f.id), { end: null })),
    shelf('listen', ['first', 'classical', 'folk', 'oldies', 'kids', 'christmas', 'german'], p => songRow(p, () => explore(p.id), { end: null })),
    h('div', { class: 'list' }, tool('upload', 'Your own music', 'Open a MIDI file', async () => { const s = await pickMidi(); if (s) explore(s.id); })));
  else put(root, head('Listen'),
    hero({ ico: 'note', title: 'Which tune is this?', text: 'Hear it, then pick the name', run: () => openGame('tune') }),
    h('section', null, h('h2', null, 'Train your ear'), h('div', { class: 'list' }, tool('steps', 'Near or far apart?', 'The distance between two notes', () => openGame('interval')), tool('chord', 'Bright or dark?', 'The mood of a chord', () => openGame('chord')))),
    h('section', null, h('h2', null, 'Find out'), h('div', { class: 'list' }, tool('hum', 'Find a tune', 'Hum it, and the app names it', humToFind), tool('phones', 'Name chords', 'Play something near the phone', liveChords), tool('look', 'Look inside a song', 'See what makes it sound that way', () => app.go('listen', { all: 'songs' })))));
  if (song) explore(song);
  if (open === 'hum') humToFind();
}

const frameOf = title => {
  const body = h('div', { class: 'stage-body' });
  return { body, stage: h('div', { class: 'stage', 'data-tone': 'listen', role: 'dialog', 'aria-label': title }, h('header', { class: 'stage-bar' }, iconButton('back', 'Back', () => closeStage()), h('div', { class: 't' }, h('b', null, title)), themeButton()), body) };
};

/* --- one song, explained ------------------------------------------------------------------ */

const ROLE_TEXT = { home: 'at rest', away: 'on the way', tension: 'wants to go home', colour: 'from another key' };

export async function explore(id) {
  const song = await openSong(id);
  if (!song) return;
  const a = analysisOf(song), found = song.source === 'midi' ? recognise(song) : null, style = guessStyle(song, a), { body, stage } = frameOf(song.title);
  const generated = song.parts.every(p => p.role === 'rh' || p.role === 'lh') && styleFor(song, a) !== 'none', band = { name: 'Band', gen: true }, muted = new Set(generated ? [band] : []);
  let beat = 0, speed = 1, raf = 0, playing = false, nowChord = null, spent = 0, since = 0, stop = 0, turn = 0;

  const roll = new Roll(song, a, { onSeek: b => jump(b) }); roll.muted = muted;
  const time = h('small'), main = h('button', { type: 'button', class: 'main-btn', onclick: () => (playing ? pause() : play()) }), big = h('div', { class: 'big' }), role = h('span', { class: 'role' }), why = h('small');
  const moments = a.moments.map((m, k) => h('button', { type: 'button', class: 'item moment', onclick: () => { moments.forEach((x, i) => x.classList.toggle('open', i === k)); const at = barAt(song, m.beat); beat = song.bars[Math.max(0, at - 1)].beat; play(Math.min(song.end, song.bars[at].beat + 3 * song.bars[at].len)); } }, h('span', { class: 'badge-ico' }, icon('start', 22)), h('span', { class: 't' }, h('b', null, m.title), h('small', null, m.text)), h('span', { class: 'pill' }, `Bar ${m.bar}`)));

  const show = () => {
    roll.set(beat); time.textContent = `${clock(beatToSec(song, beat) / speed)} / ${clock(a.seconds / speed)}`;
    roll.canvas.setAttribute('aria-valuenow', String(song.bars[barAt(song, beat)].index));
    const i = a.chords.findIndex(c => c.beat <= beat + 1e-3 && c.beat + c.dur > beat + 1e-3);
    if (i !== nowChord) {
      nowChord = i; const c = a.chords[i], later = c && a.chords.slice(i + 1).find(x => x.name !== c.name);
      big.textContent = c ? c.name : '–'; role.hidden = !c;
      if (c) { role.textContent = ROLE[c.role][1]; role.style.background = ROLE[c.role][0]; }
      why.textContent = c ? `${ROLE_TEXT[c.role]}${later ? `, next ${later.name}` : ''}` : '';
    }
    moments.forEach((m, k) => m.classList.toggle('on', playing && Math.abs(a.moments[k].beat - beat) < song.bars[0].len * 0.75));
  };
  const paint = () => { put(clear(main), icon(playing ? 'pause' : 'start', 26)); main.setAttribute('aria-label', playing ? 'Pause' : 'Play'); main.classList.toggle('run', playing); };
  const events = () => [...song.parts.flatMap((p, k) => p.notes.map(n => ({ inst: p.role === 'drums' ? 'drums' : instrumentOf(p.program), beat: n.beat, dur: n.dur, midi: n.midi, vel: n.vel, small: n.small, bus: 'part' + k }))), ...(generated ? arrange(song, a.chords, styleFor(song, a)).map(e => ({ ...e, bus: 'gen' })) : [])];
  const levels = () => { song.parts.forEach((p, k) => engine.setBus('part' + k, muted.has(p) ? 0 : 1)); engine.setBus('gen', muted.has(band) ? 0 : 0.7); };
  /** Adds up the time that was really spent listening. */
  const tally = () => { const t = performance.now(); if (playing && transport.playing) spent += (t - since) / 1000; since = t; };
  async function play(until = 0) {
    const mine = ++turn;
    tally(); transport.stop(); playing = true; stop = until; paint(); show(); awake(true);
    const ev = events();
    try { await engine.start(); engine.setVolume(store.settings.volume); await engine.load(ev.map(e => e.inst)); } catch (e) { if (mine === turn) { pause(); toast(e.message, 5000); } return; }
    if (mine !== turn) return;                                         // stopped or moved in the meantime
    if (beat >= song.end - 0.1) beat = 0;
    levels(); transport.onNote = null; since = performance.now();
    transport.play({ events: ev, toSec: b => beatToSec(song, b), toBeat: s => secToBeat(song, s), from: beat, to: song.end, speed, onEnd: () => { beat = 0; pause(); } });
    raf ||= requestAnimationFrame(tick);
  }
  function pause() { turn++; tally(); if (transport.playing && playing) { beat = Math.max(0, transport.beat); transport.stop(); } playing = false; stop = 0; cancelAnimationFrame(raf); raf = 0; awake(false); paint(); show(); }
  function jump(b) { const until = stop; beat = b; if (playing) play(until > b ? until : 0); else show(); }
  function tick() { raf = 0; if (!playing) return; raf = requestAnimationFrame(tick); if (!transport.playing) return; beat = clampBeat(transport.beat); if (stop && beat >= stop) return pause(); show(); }
  const clampBeat = b => Math.max(0, Math.min(song.end - 0.01, b));

  const mixer = [...song.parts, ...(generated ? [band] : [])], sound = p => INSTRUMENTS[p.role === 'drums' ? 'drums' : instrumentOf(p.program)];
  const fold = (kicker, title, text) => h('details', { class: 'fold' }, h('summary', null, h('small', null, kicker), h('b', null, title)), h('p', null, text));
  put(body,
    found && h('div', { class: 'card found' }, h('small', null, found.sure > 0.75 ? 'This is' : 'This could be'), h('h2', null, found.title), h('p', null, found.composer)),
    h('div', { class: 'sum' }, h('b', null, `${style[0].toUpperCase() + style.slice(1)} in ${keyName(a.key.sf, a.key.minor)}`), h('span', { class: 'pill' }, `♩ = ${a.bpm}`), h('span', { class: 'pill' }, clock(a.seconds)), h('span', { class: 'pill' }, grade(a.level))),
    roll.canvas, h('div', { class: 'row deck' }, main, h('div', { class: 'grow' }, time), segmented([[0.75, '75%'], [1, '100%'], [1.25, '125%']], 1, v => { if (playing && transport.playing) beat = clampBeat(transport.beat); speed = v; if (playing) play(stop); else show(); }, 'Speed')),
    a.chords.length > 0 && h('div', { class: 'card nowchord' }, big, h('div', null, role, why)),
    moments.length > 0 && h('section', null, h('h2', null, 'Highlights'), h('div', { class: 'list' }, moments)),
    h('details', { class: 'more' }, h('summary', null, 'How it works'), h('div', { class: 'list' }, song.about && fold('Story', song.composer || song.title, song.about), a.cards.map(c => fold(c.kicker, c.title, c.text)))),
    mixer.length > 1 && h('details', { class: 'more' }, h('summary', null, 'Instruments'), h('div', { class: 'card flat' }, mixer.map(p => toggle(p.name || sound(p), !muted.has(p), on => { if (on) muted.delete(p); else muted.add(p); if (engine.ctx) levels(); roll.refresh(); })))),
    h('div', { class: 'row stack' }, button('Play it', () => openPiece(id), { cls: 'grow', ico: 'play' }), known(store.state, 'sing') && button('Sing it', () => { closeStage(true); app.go('sing', { song: id }); }, { cls: 'grow', ico: 'sing' })));
  paint(); show();
  openStage(stage, () => {
    pause(); roll.destroy(); if (engine.ctx) mixer.forEach((p, k) => engine.setBus('part' + k, 1));
    if (spent > 15) { const sec = Math.min(spent, 900); log(store.state, { kind: 'listen', seconds: sec, xp: Math.round(Math.min(20, sec / 12)) }); store.save(); }
  }, () => { if (playing) pause(); });
}

/* --- hum to find ------------------------------------------------------------------------------- */

async function humToFind() {
  const { body, stage } = frameOf('Find a tune'), voice = new VoiceIn();
  let frames = [], raf = 0, on = false, busy = false, t0 = 0;
  const lane = new Lane(() => (on ? engine.now - t0 : frames.length ? frames[frames.length - 1].t : 0), { span: 7, head: 0.86 }); lane.canvas.classList.add('short');
  const out = h('div', { 'aria-live': 'polite' }), main = button('Start humming', () => (on ? finish() : begin()), { cls: 'primary wide big', ico: 'sing' });
  put(body, h('p', { class: 'comment' }, 'Hum for five seconds'), h('div', { class: 'lane-box' }, lane.canvas), main, out);
  openStage(stage, () => { on = false; cancelAnimationFrame(raf); voice.close(); lane.destroy(); if (engine.ctx) engine.hush(); awake(false); }, () => { if (on) finish(); else voice.close(); });
  async function begin() {
    if (busy) return; busy = true;
    try { if (engine.ctx) engine.hush(); if (!(await voice.open(() => { if (on) finish(); }))) return; } catch (e) { return toast(e.message, 6000); } finally { busy = false; }
    frames = []; lane.reset(); clear(out); on = true; t0 = engine.now; main.lastChild.textContent = 'Done'; awake(true); loop();
  }
  function loop() { if (!on) return; raf = requestAnimationFrame(loop); for (const f of voice.read()) { f.t -= t0; frames.push(f); lane.add(f.t, f.midi); lane.autoRange(); } lane.draw(); if (engine.now - t0 > 25) finish(); }
  function finish() {
    on = false; cancelAnimationFrame(raf); voice.close(); awake(false); main.lastChild.textContent = 'Hum again';
    const notes = segmentNotes(frames).map(n => ({ beat: n.t, dur: n.dur, midi: n.midi }));
    if (notes.length < 5) return put(clear(out), h('p', { class: 'empty' }, 'Too few notes. Try a little louder, with “la la la”.'));
    const hits = identifyHum(tuneIndex(), notes, 5), best = hits[0].score;
    put(clear(out), h('section', null, h('h2', null, best > 0.78 ? 'Found it' : best > 0.62 ? 'Maybe one of these' : 'Not sure. The closest:'),
      h('div', { class: 'list' }, hits.slice(0, best > 0.78 ? 3 : 5).map(m => h('div', { class: 'item' }, iconButton('start', `Play ${m.title}`, () => hear(m)), h('span', { class: 't' }, h('b', null, m.title), h('small', null, m.composer)), m.piece ? button('Open', () => openPiece(m.piece)) : h('span', { class: 'pill' }, Math.round(100 * Math.min(1, m.score)) + '%')))),
      h('p', { class: 'note' }, `The app knows ${tuneIndex().length} classical themes, folk songs and carols, but no current songs.`)));
  }
  async function hear(m) { await engine.start(); await engine.load(['piano']); if (!stage.isConnected || on) return; engine.hush(); const t = engine.now + 0.05; for (const n of m.notes.slice(0, 40)) engine.play({ inst: 'piano', midi: n.midi, when: t + n.beat * 0.5, dur: n.dur * 0.5, vel: 84 }); }
}

/* --- chords from the air -------------------------------------------------------------------------- */

async function liveChords() {
  const { body, stage } = frameOf('Name chords'), keys = new Keys({ names: 'all' }), big = h('div', { class: 'chord-now', 'aria-live': 'polite' }, '…'), role = h('p', { class: 'comment' }), past = h('div', { class: 'chips past' }), key = h('p', { class: 'note' }), main = button('Listen', () => begin(), { cls: 'primary wide big', ico: 'listen' });
  let ear = null, raf = 0, last = null, noted = null, at = 0;
  put(body, h('div', { class: 'center' }, big, role, key, past, main)); keys.el.classList.add('inline'); put(stage, keys.el); stage.classList.add('compact');
  const end = text => { cancelAnimationFrame(raf); mic.stop(); awake(false); main.hidden = false; role.textContent = text; };
  openStage(stage, () => { end(''); keys.destroy(); }, () => end('Paused'));
  async function begin() {
    main.hidden = true; role.textContent = 'Play something near the phone';
    try { await mic.start({ headphones: true }); } catch (e) { return end(e.message); }
    if (!stage.isConnected || !mic.open) return;
    mic.onlost = () => end('The microphone was switched off.'); ear = new ChordEar(mic.sampleRate); last = null; awake(true); cancelAnimationFrame(raf); loop();
  }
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
    role.textContent = sure ? ROLE_TEXT[chordRole(c, k.sf, k.minor)] : ''; key.textContent = sure ? keyName(k.sf, k.minor) : '';
    // The trail keeps the plain chord: passing melody notes come and go as sevenths.
    const name = chordName({ root: c.root, bass: c.root, quality: { m: 'm', m7: 'm', m7b5: 'dim', dim: 'dim', dim7: 'dim', aug: 'aug' }[c.quality] || '' }, k.sf, k.minor);
    if (name !== noted) { noted = name; put(past, h('span', { class: 'chip' }, name)); while (past.children.length > 16) past.firstChild.remove(); }
  };
  begin();
}
