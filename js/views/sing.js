/* Sing: find your range, warm up, sing songs with live pitch, or sing along with a video. */

import { h, put, clear, icon, iconButton, button, segmented, toggle, modal, toast, refill } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { shelf, ALL } from '../ui/shelf.js';
import { hero, tool, songRow, tip } from '../ui/cards.js';
import { app, engine, transport, store, awake, openStage, closeStage, openSong, pickMidi, analysisOf, melodyOf, askHeadphones, knowsHeadphones } from '../app.js';
import { Lane } from '../ui/lane.js';
import { Readout } from '../ui/readout.js';
import { showResult } from '../ui/result.js';
import { VoiceIn } from '../audio/voice-in.js';
import { SingScorer, RangeProbe, fitToRange, phrasesOf, voiceType } from '../core/voice.js';
import { VOICE_WARMUPS, voiceWarmup } from '../data/exercises.js';
import { beatToSec, secToBeat, barAt } from '../core/song.js';
import { arrange, styleFor, countIn, clickTrack } from '../audio/band.js';
import { instrumentOf } from '../audio/engine.js';
import { recordSing, toSing, tick } from '../core/coach.js';
import { part } from '../core/guitar.js';
import { midiName, keyName, tonicPc, sfOf, chordPcs, mod, clamp } from '../core/theory.js';
import { videoId } from '../core/links.js';
import { known } from '../core/guide.js';
import { openVideo, openFree } from './video.js';
import { songsForYou, ownFiles } from './play.js';
import { head, label } from './settings.js';

const range = () => store.state.voice, hasRange = () => range().low !== null && range().high !== null;

/** `all`: the page with all songs. `open`: 'video' goes straight to YouTube. */
export function singView(root, { song, all, open } = {}) {
  const v = range(), best = x => (x ? h('span', { class: 'pill' }, x + '%') : null), row = p => songRow(p, () => singSong(p.id), { end: best(v.best[p.id]) }), { videos } = store.state, sings = p => p.lyrics || p.sing;
  const alone = tool('hum', 'Just sing', 'See every note you hit', () => openFree()), browse = () => app.go('sing', { all: 'songs' });
  const own = () => ownFiles('midi', 'Your music', f => songRow({ title: f.title }, () => singSong(f.id), { end: best(v.best[f.id]) }));
  if (all) put(root, head('All songs', () => app.go('sing', { all: '' })), own(), shelf('sing', ['folk', 'oldies', 'kids', 'christmas', 'german', 'classical'], row, sings),
    h('div', { class: 'list' }, tool('upload', 'Your own music', 'Open a MIDI file', async () => { const s = await pickMidi(); if (s) singSong(s.id); })));
  else if (!hasRange()) put(root, head('Sing'), hero({ ico: 'sing', title: 'Find your range', text: 'Then every song fits your voice', run: () => findRange() }), h('div', { class: 'list' }, alone, tool('look', 'All songs', 'Have a look around', browse)));
  else {
    const [first, ...list] = toSing(store.state, ALL.filter(sings)), was = v.best[first.id];
    put(root, head('Sing'),
      hero({ ico: 'sing', title: first.title, text: was ? `Last time ${was}%` : 'A good one to begin with', run: () => singSong(first.id), label: 'Sing it' }),
      songsForYou(list.map(row), browse),
      videos.length > 0 && h('section', null, h('h2', null, 'YouTube'), h('div', { class: 'list' }, videos.slice(0, 5).map(x => songRow({ title: x.title || 'YouTube video' }, () => openVideo(x.id), { end: best(x.best) })))),
      h('section', null, h('h2', null, 'Practise'), h('div', { class: 'list' }, tool('steps', 'Warm-up', 'Wake up your voice', chooseWarmup), alone, tool('video', 'Sing with YouTube', 'Any song you like', askVideo))),
      button(`Your range: ${midiName(v.low)} to ${midiName(v.high)}, ${voiceType(v.low, v.high).toLowerCase()}`, () => findRange(), { cls: 'quiet wide' }));
  }
  if (song) singSong(song);
  if (open === 'video') askVideo();
}
function chooseWarmup() {
  const m = modal(h('div', { class: 'ask' }, h('div', { class: 'list' }, VOICE_WARMUPS.map(w => tool('hum', w.title, w.about, () => { m.close(); singWarmup(w.id); })))), { title: 'Warm-up', tone: 'sing' });
}

/** The song plays in the player of YouTube, the only way open to other apps. */
function askVideo() {
  const link = h('input', { class: 'field', type: 'url', inputmode: 'url', placeholder: 'Paste a link', 'aria-label': 'YouTube link', autocomplete: 'off', onkeydown: e => { if (e.key === 'Enter') add(); } });
  const hint = h('p', { 'aria-live': 'polite' }, 'In YouTube or YouTube Music: Share, Copy link.');          // above the field, where no keyboard covers it
  const add = () => { const id = videoId(link.value); if (id) { m.close(); return openVideo(id); } hint.textContent = 'That is not a YouTube link.'; hint.style.color = 'var(--red)'; link.select(); };
  const m = modal(h('div', { class: 'ask' }, hint, link, button('Open', add, { cls: 'primary wide' })), { title: 'YouTube', tone: 'sing' });
  link.focus();
}

/** Runs `then` once the range is known. */
const withRange = then => (hasRange() ? then() : findRange(then));
export const singWarmup = (id, next = null) => withRange(() => new Singer(voiceWarmup(id, range().low, range().high), { next }));
export async function singSong(id, next = null) {
  const song = await openSong(id);
  if (!song) return;
  if (melodyOf(song).length < 4) return toast('No melody found in this file.');
  withRange(() => new Singer(song, { next }));
}

/* --- range ------------------------------------------------------------------------------------ */

export function findRange(then = null) {
  const voice = new VoiceIn(), read = new Readout(), title = h('h2'), text = h('p', { class: 'comment' }), found = h('div', { class: 'chord-now small' }), pic = h('div', null, icon('sing', 52)), main = button('', () => step(), { cls: 'primary wide big' }), body = h('div', { class: 'stage-body' }, h('div', { class: 'center' }, pic, title, text, found, read.el, main));
  const stage = h('div', { class: 'stage', 'data-tone': 'sing', role: 'dialog', 'aria-label': 'Your range' }, h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, 'Your range')), themeButton()), body);
  read.el.classList.add('bare');
  let raf = 0, probe = null, low = null, phase = 0, busy = false;
  const stop = () => { cancelAnimationFrame(raf); voice.close(); awake(false); }, back = () => { stop(); phase = 0; paint(); };
  openStage(stage, stop, back);
  const paint = () => {
    title.textContent = ['One low note, one high note', 'Your lowest note', 'Your highest note'][phase];
    text.textContent = ['Then every song fits your voice.', 'Slide down on “ah” and hold it.', 'Slide up and hold it. No shouting.'][phase];
    main.lastChild.textContent = ['Start', 'This is my lowest', 'This is my highest'][phase]; main.disabled = phase > 0 && probe.best === null; pic.hidden = phase > 0; read.el.hidden = found.hidden = !phase; found.textContent = phase && probe.best !== null ? midiName(probe.best) : phase ? '…' : '';
  };
  async function step() {
    if (busy) return;
    if (phase === 0) {
      busy = true;
      try { if (!(await voice.open(() => { back(); toast('The microphone was switched off.'); }))) return; } catch (e) { return toast(e.message, 6000); } finally { busy = false; }
      awake(true); phase = 1; probe = new RangeProbe(-1); loop();
    } else if (phase === 1) { low = probe.best; phase = 2; probe = new RangeProbe(1); }
    else {
      const high = probe.best;
      if (high - low < 7) { toast('Very close together. Try a higher one.'); probe = new RangeProbe(1); return paint(); }
      range().low = low; range().high = high; tick(store.state, 'range'); store.save(); closeStage(!!then);
      toast(`${midiName(low)} to ${midiName(high)}: ${voiceType(low, high).toLowerCase()}`, 3500);
      return then?.();
    }
    paint();
  }
  const loop = () => { raf = requestAnimationFrame(loop); const was = probe.best; for (const f of voice.read()) { probe.push(f); read.set(f.midi, null); } if (probe.best !== was) paint(); };
  paint();
}

/* --- singing a song or a warm-up ------------------------------------------------------------------ */

export class Singer {
  constructor(song, { next = null } = {}) {
    this.song = song; this.next = next; this.a = analysisOf(song); this.notes = melodyOf(song); this.warm = song.kind === 'voice';
    this.fit = this.warm ? { key: 0, octave: 0 } : fitToRange(this.notes, range().low, range().high);
    this.phrases = this.warm ? this.notes.map(n => Math.floor((n.beat - 4) / song.phraseBeats)) : phrasesOf(this.notes);
    this.speed = 1; this.only = null; this.capo = null; this.state = 'idle'; this.voice = new VoiceIn();
    this.backed = song.parts.some(p => p.role === 'other' || p.role === 'drums'); this.style = styleFor(song, this.a);
    this.#build(); this.reset();
    tip('lane', () => this.lane.spot(), this.warm ? 'Hear the note, then sing it. Your voice draws a line.' : 'Sing these notes. Your voice draws a line.');
  }
  get shift() { return this.fit.key + 12 * this.fit.octave; }
  get guide() { return store.settings.guide ?? !!store.settings.headphones; }
  get running() { return this.state === 'run' || this.state === 'load'; }

  #build() {
    this.lane = new Lane(() => this.time()); this.read = new Readout(); this.prog = h('i'); this.say = h('div', { class: 'say', 'aria-live': 'polite' }); this.sub = h('small'); this.count = h('div', { class: 'countdown', 'aria-hidden': 'true' });
    this.main = h('button', { type: 'button', class: 'main-btn', onclick: () => (this.running ? this.stopHere() : this.start()) });
    this.stage = h('div', { class: 'stage sing-stage', 'data-tone': 'sing', role: 'dialog', 'aria-label': this.song.title },
      h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, this.song.title), this.sub), iconButton('gear', 'Options', () => this.options())),
      h('div', { class: 'progress' }, this.prog), this.read.el, h('div', { class: 'lane-wrap' }, this.lane.canvas, this.count),
      h('div', { class: 'dock-row' }, iconButton('again', 'From the start', () => { const was = this.running; this.only = null; this.reset(); if (was) this.start(); }), this.say, this.main));
    openStage(this.stage, () => { this.halt(); this.state = 'closed'; this.lane.destroy(); }, () => { if (this.running) this.stopHere(); });
  }
  /** The part to sing now: everything or one phrase, with a short run-up. */
  get span() {
    const { song, notes } = this;
    if (this.only === null) return [0, song.end];
    const list = notes.filter((_, i) => this.phrases[i] === this.only), first = list[0], last = list[list.length - 1], b = barAt(song, first.beat), bar = song.bars[b];
    return [this.warm ? first.beat - 4 : first.beat - bar.beat < bar.len / 2 && b ? song.bars[b - 1].beat : bar.beat, Math.min(song.end, last.beat + last.dur + 0.5)];
  }
  /** For somebody who plays the guitar to it: the chords in the key that is sung. A capo makes them easy. Null without a guitar. */
  #strummed() {
    const { song, notes, fit, capo } = this;
    if (this.warm || !store.settings.strum) return null;
    const p = part(song, this.a.chords, notes, { key: fit.key, capo, all: store.state.guitar[song.id]?.all });
    return p.shapes.length ? p : null;
  }
  reset() {
    this.halt();
    const { song, speed } = this, [from, to] = this.span, sec = b => beatToSec(song, b) / speed;
    this.targets = this.notes.map((n, i) => ({ t: sec(n.beat), dur: sec(n.beat + n.dur) - sec(n.beat), midi: n.midi + this.shift, syl: n.syl, phrase: this.phrases[i], beat: n.beat })).filter(n => n.beat >= from - 0.01 && n.beat < to && (this.only === null || n.phrase === this.only));
    const k = song.keys[0], minor = k.minor;
    this.key = { sf: this.warm ? 0 : sfOf(mod(tonicPc(k.sf, minor) + this.fit.key, 12), minor), minor };
    this.guitar = this.#strummed();
    this.lane.reset(); this.lane.setTargets(this.targets, this.key); this.lane.setChords((this.guitar?.shapes || []).filter(c => c.beat < to && c.beat + c.dur > from).map(c => ({ t: sec(c.beat), end: sec(c.beat + c.dur), name: c.name, hold: c.hold }))); this.still = sec(from); this.scorer = new SingScorer(this.targets); this.state = 'idle'; this.live = null; this.prog.style.width = '0'; this.count.textContent = '';
    this.read.set(null); this.lane.draw(); this.#paint();
    put(clear(this.say), this.only !== null ? 'Only this phrase' : this.warm ? song.about : knowsHeadphones() ? [this.#chip('phones', 'Headphones', 'headphones'), this.a.chords.length > 0 && known(store.state, 'guitar') && this.#chip('guitar', 'Guitar', 'strum')] : 'Tap play and sing');
  }
  /** People put headphones on and off or take a guitar, and the app cannot see it. */
  #chip(ico, name, setting) { const on = !!store.settings[setting]; return h('button', { type: 'button', class: 'chip small' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': name, onclick: () => { store.set(setting, !on); this.reset(); } }, icon(ico, 18), on ? 'On' : 'Off'); }
  #paint() {
    const run = this.running;
    put(clear(this.main), icon(run ? 'pause' : 'start', 26)); this.main.setAttribute('aria-label', run ? 'Stop' : 'Start'); this.main.classList.toggle('run', run);
    this.sub.textContent = this.warm ? 'Warm-up' : [keyName(this.key.sf, this.key.minor), this.guitar?.capo && `Capo ${this.guitar.capo}`, this.speed !== 1 ? Math.round(this.speed * 100) + '%' : null].filter(Boolean).join(' · ');
  }
  /** Seconds on the clock of the targets, for a moment of the audio clock. */
  time(t = engine.now) { return this.state === 'run' ? transport.s0 / this.speed + (t - engine.latency - transport.t0) : this.still; }

  events() {
    const { song, a, notes } = this, out = [], key = this.fit.key;
    if (this.warm) for (const c of song.chords) {
      const root = 48 + mod(c.root, 12), voicing = chordPcs(c).map(p => 55 + mod(p - 55, 12));
      for (const [at, vel] of [[0, 66], [4, 46]]) { out.push({ inst: 'piano', beat: c.beat + at, dur: 3.5, midi: root, vel, bus: 'band' }); for (const m of voicing) out.push({ inst: 'piano', beat: c.beat + at, dur: 3.5, midi: m, vel, bus: 'band' }); }
      const first = notes.find(n => n.beat >= c.beat); if (first) out.push({ inst: 'piano', beat: c.beat + 2, dur: 1.6, midi: first.midi, vel: 74, bus: 'band' });      // your first note
    }
    else if (this.backed) { const src = song.parts.find(p => p.notes.some(n => n.beat === notes[0].beat && n.midi === notes[0].midi) && p.role === 'rh') || song.parts.find(p => p.role === 'rh'); for (const p of song.parts) if (p !== src) for (const n of p.notes) out.push({ inst: p.role === 'drums' ? 'drums' : instrumentOf(p.program), beat: n.beat, dur: n.dur, midi: n.midi, vel: n.vel, bus: 'band' }); }
    else if (this.style !== 'none') out.push(...arrange(song, a.chords, this.style));
    else for (const p of song.parts) if (p.role === 'lh') for (const n of p.notes) out.push({ inst: 'piano', beat: n.beat, dur: n.dur, midi: n.midi, vel: n.vel, bus: 'band' });
    for (const e of out) if (key && e.inst !== 'drums') e.midi += key;
    if (this.guitar) out.splice(0, out.length, ...out.filter(e => e.inst !== 'guitar'));        // that is the singer's part now
    if (this.guide) for (const n of notes) out.push({ inst: 'piano', beat: n.beat, dur: n.dur, midi: n.midi + this.shift, vel: 62, bus: 'guide' });
    return out;
  }

  async start() {
    if (!knowsHeadphones() && !(await askHeadphones())) return;
    if (this.running || this.state === 'closed') return;
    const token = this.token = {}, { song } = this;
    this.reset(); this.state = 'load'; this.#paint();
    try {
      const ready = engine.start(); awake(true); await ready;
      if (this.token !== token || this.state !== 'load') return;          // closed already: no microphone any more
      await this.voice.open(() => { if (this.running) this.stopHere(); toast('The microphone was switched off.'); });
      if (this.token !== token || this.state !== 'load') return;
      put(clear(this.say), 'Loading …');
      const ev = this.ev = this.events(); await engine.load(['piano', 'mallet', ...ev.map(e => e.inst)]);
    } catch (e) { if (this.token === token && this.state === 'load') { this.reset(); toast(e.message, 6000); } return; }
    if (this.token !== token || this.state !== 'load') return;
    const [from, to] = this.span, loud = !store.settings.headphones;
    engine.setVolume(store.settings.volume); engine.setBus('band', loud ? 0.4 : 0.75); engine.setBus('guide', loud ? 0.4 : 0.8); engine.setBus('click', loud ? 0.4 : 0.9); transport.onNote = null;
    transport.play({ events: this.ev, toSec: b => beatToSec(song, b), toBeat: s => secToBeat(song, s), from, to, speed: this.speed, clicks: store.settings.metronome ? clickTrack(song) : [], countIn: this.warm ? null : countIn(song, from), lead: 0.3, onEnd: () => { this.ending = setTimeout(() => this.done(), 350); } });
    this.state = 'run'; this.began = performance.now(); this.errs = { i: -1, list: [] }; clear(this.say); this.#paint();
    this.raf = requestAnimationFrame(this.frame);
  }
  frame = () => {
    if (this.state !== 'run') return;
    this.raf = requestAnimationFrame(this.frame);
    const n = transport.counting;
    this.still = this.time();
    if (this.count.textContent !== (n ? String(n) : '')) this.count.textContent = n || '';
    for (const f of this.voice.read(this.guitar ? t => this.scorer.wanted(this.time(t)) : undefined)) {
      const x = { ...f, t: this.time(f.t) }, live = this.scorer.push(x), e = this.errs;
      if (live && live.index !== e.i) { this.#settle(); e.i = live.index; e.list = []; }
      if (live && live.cents !== null) e.list.push(live.cents);
      const near = live && f.midi !== null ? live.target.midi + live.cents / 100 : f.midi;
      this.lane.add(x.t - this.scorer.lag, near, live?.cents ?? null);
      this.read.set(near, live ? live.cents ?? 0 : null, this.key);
      if (++this.seen % 90 === 0) this.scorer.findLag();
    }
    const [from, to] = this.span; this.prog.style.width = clamp(100 * (transport.beat - from) / (to - from), 0, 100) + '%';
    this.lane.draw();
  };
  seen = 0;
  #settle() { const e = this.errs, t = this.scorer.targets[e.i]; if (!t) return; const l = e.list.slice(Math.floor(e.list.length * 0.25)).sort((a, b) => a - b); this.lane.hits.set(t, l.length ? l[l.length >> 1] : 999); }
  halt() { cancelAnimationFrame(this.raf); clearTimeout(this.ending); if (this.state === 'run') { this.still = this.time(); transport.stop(); } this.voice.close(); awake(false); }
  /** Stopping early shows a result if enough was sung. */
  stopHere() {
    const t = this.state === 'run' ? this.time() : 0, sung = this.targets.filter(n => n.t + n.dur < t).length;
    if (this.state === 'run' && sung >= 8) return this.done(t);
    this.reset();
  }

  done(until = Infinity) {
    if (this.state !== 'run') return;
    const secs = (performance.now() - this.began) / 1000;
    this.halt(); this.state = 'idle'; this.#paint(); this.read.set(null);
    if (until < Infinity) this.scorer.targets = this.targets.filter(n => n.t + n.dur < until);
    const r = this.scorer.result(i => this.scorer.targets[i].phrase), whole = this.only === null && until === Infinity;
    if (r.sung < 0.15) { this.reset(); put(clear(this.say), this.guitar ? 'Sing closer to the phone' : 'I could not hear you'); return; }
    const got = recordSing(store.state, { id: this.song.id, kind: this.song.kind || 'song', score: r.score, notes: r.notes.length, seconds: secs, whole }); store.save();
    const weak = r.phrases.filter(p => p.score < 85).sort((a, b) => a.score - b.score)[0], words = p => this.targets.filter(t => t.phrase === p.id).slice(0, 5).map(t => (t.syl || '').trim()).join(' ').replace(/- /g, '').replace(/-$/, '…');
    const practise = p => () => { this.only = p.id; this.reset(); this.start(); };
    const list = r.phrases.length > 1 ? h('div', { class: 'phrases' }, r.phrases.map((p, i) => h('div', { class: 'phrase', title: words(p) || `Phrase ${i + 1}` }, h('i', { style: { height: Math.max(6, p.score * 0.44) + 'px', background: p.score >= 80 ? 'var(--green)' : p.score >= 55 ? 'var(--amber)' : 'var(--red)' } }), h('small', null, i + 1)))) : null;
    const say = Math.abs(r.bias) > 18 ? (r.bias > 0 ? 'A bit too high. Relax and let the note settle.' : 'A bit too low. Keep the breath moving.') : got.improved ? `${r.score - got.previous} points better than before.` : r.score >= 85 ? 'Right on the notes.' : weak && words(weak) && !this.warm ? `Try “${words(weak)}” again.` : null;
    const actions = [];
    if (this.next) actions.push([this.next.label, () => this.next.run()]);
    else if (weak && this.only === null && r.phrases.length > 1) actions.push([`Repeat phrase ${r.phrases.indexOf(weak) + 1}`, practise(weak)]);
    if (this.only !== null) actions.push(['Whole song', () => { this.only = null; this.reset(); }]);
    actions.push(['Again', () => { this.reset(); this.start(); }], ['Close', () => closeStage()]);
    showResult({ score: r.score, tone: 'sing', title: r.score >= 90 ? 'Beautifully in tune' : r.score >= 75 ? 'Well sung' : r.score >= 50 ? 'Getting closer' : 'A start', text: say, extra: list, reward: got, actions, onclose: () => this.reset() });
  }

  options() {
    this.reset();
    const s = store.settings, box = h('div', { class: 'ask options' }), key = n => () => { this.fit.key = clamp(this.fit.key + n, -12, 12); this.capo = null; this.reset(); draw(); };
    let open = false;
    const draw = () => refill(box,
      !this.warm && [label('Key', `${keyName(this.key.sf, this.key.minor)}${this.fit.key ? ` (${this.fit.key > 0 ? '+' : ''}${this.fit.key})` : ''}`), h('div', { class: 'row' }, button('Lower', key(-1), { cls: 'grow' }), button('Fit to me', () => { this.fit = fitToRange(this.notes, range().low, range().high); this.capo = null; this.reset(); draw(); }, { cls: 'grow' }), button('Higher', key(1), { cls: 'grow' }))],
      label('Speed'), segmented([[0.7, '70%'], [0.85, '85%'], [1, '100%']], this.speed, v => { this.speed = v; this.reset(); }, 'Speed'),
      h('div', null, toggle('Play the melody', this.guide, v => store.set('guide', v)), toggle('Headphones', s.headphones, v => { store.set('headphones', v); this.reset(); draw(); })),
      h('details', { class: 'more', open, ontoggle: e => { open = e.target.open; } }, h('summary', null, 'More'),
        h('div', null, toggle('Metronome', s.metronome, v => store.set('metronome', v)), !this.warm && this.a.chords.length > 0 && toggle('Guitar', s.strum, v => { store.set('strum', v); this.reset(); draw(); })),
        this.guitar && [label('Capo'), segmented([0, 1, 2, 3, 4, 5, 6, 7].map(n => [n, n || 'No']), this.guitar.capo, v => { this.capo = v; this.reset(); }, 'Capo')],
        button('Measure my range', () => { m.close(); closeStage(true); findRange(() => new Singer(this.warm ? voiceWarmup(this.song.id.slice(6), range().low, range().high) : this.song, { next: this.next })); }, { cls: 'quiet' })));
    draw();
    const m = modal(box, { title: 'Options', extra: themeButton(), tone: 'sing' });
  }
}
