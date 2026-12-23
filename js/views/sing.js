/* Sing: find your range, warm up, sing songs with live pitch, or sing along with a video. */

import { h, put, clear, icon, iconButton, button, segmented, toggle, modal, toast } from '../ui/dom.js';
import { app, engine, transport, store, awake, openStage, closeStage, songById, pickMidi, analysisOf, melodyOf } from '../app.js';
import { Files } from '../core/store.js';
import { Lane } from '../ui/lane.js';
import { Readout } from '../ui/readout.js';
import { showResult } from '../ui/result.js';
import { VoiceIn } from '../audio/voice-in.js';
import { SingScorer, RangeProbe, fitToRange, phrasesOf, voiceType } from '../core/voice.js';
import { VOICE_WARMUPS, voiceWarmup } from '../data/exercises.js';
import { LIBRARY } from '../data/library.js';
import { beatToSec, secToBeat, barAt } from '../core/song.js';
import { arrange, styleFor, countIn, clickTrack } from '../audio/band.js';
import { instrumentOf } from '../audio/engine.js';
import { recordSing } from '../core/coach.js';
import { midiName, keyName, tonicPc, sfOf, chordPcs, mod, clamp } from '../core/theory.js';
import { videoId } from '../core/links.js';
import { openVideo, openFree } from './video.js';

const range = () => store.state.voice, hasRange = () => range().low !== null && range().high !== null;

export function singView(root, { song } = {}) {
  const v = range(), best = id => (v.best[id] ? h('span', { class: 'pill' }, v.best[id] + '%') : icon('next', 20));
  const row = (id, title, sub) => h('button', { type: 'button', class: 'item', onclick: () => singSong(id) }, h('span', { class: 'badge-ico' }, icon('sing', 22)), h('span', { class: 't' }, h('b', null, title), h('small', null, sub)), best(id));
  const own = h('section', { hidden: true }), link = h('input', { class: 'field', type: 'url', inputmode: 'url', placeholder: 'Paste a YouTube or YouTube Music link', 'aria-label': 'YouTube link', autocomplete: 'off', onkeydown: e => { if (e.key === 'Enter') add(); } });
  const add = () => { const id = videoId(link.value); if (!id) return toast('That is not a YouTube link. In YouTube Music: Share, Copy link.', 4500); link.value = ''; openVideo(id); };
  put(root, 
    h('header', { class: 'head' }, h('div', null, h('h1', null, 'Sing'), h('p', null, 'See your pitch while you sing.'))),
    h('div', { class: 'card hero' }, h('span', { class: 'badge-ico' + (hasRange() ? ' done' : '') }, icon('sing')), h('div', { class: 'grow' }, h('b', null, hasRange() ? `${midiName(v.low)} to ${midiName(v.high)}` : 'Find your range first'), h('div', null, h('small', null, hasRange() ? `${voiceType(v.low, v.high)}. Songs are moved to fit you.` : 'One low note, one high note. Then every song fits your voice.'))), button(hasRange() ? 'Again' : 'Start', () => findRange(), { cls: hasRange() ? 'quiet' : 'primary' })),
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Warm up')), h('div', { class: 'tiles' }, VOICE_WARMUPS.map(w => h('button', { type: 'button', class: 'tile', onclick: () => singWarmup(w.id) }, h('b', null, w.title), h('small', null, w.about))))),
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Songs')), h('div', { class: 'list' }, LIBRARY.filter(p => p.lyrics).map(p => row(p.id, p.title, p.composer))),
      h('div', { class: 'row', style: { 'margin-top': '12px' } }, button('Open a karaoke or MIDI file', async () => { const s = await pickMidi(); if (s) singSong(s.id); }, { cls: 'grow', ico: 'upload' }), button('Just sing', () => openFree(), { ico: 'hum' }))),
    own,
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Sing along with YouTube')), h('div', { class: 'card', style: { display: 'grid', gap: '10px' } }, h('div', { class: 'row' }, h('div', { class: 'grow' }, link), button('Open', add, { cls: 'primary' })), h('p', { class: 'note' }, 'Your song plays in the YouTube player and the app rates how well in tune you sing. It cannot use a YouTube Music subscription, because YouTube offers no way in for other apps.')),
      store.state.videos.length ? h('div', { class: 'list', style: { 'margin-top': '10px' } }, store.state.videos.map(x => h('button', { type: 'button', class: 'item', onclick: () => openVideo(x.id) }, h('span', { class: 'badge-ico' }, icon('video', 22)), h('span', { class: 't' }, h('b', null, x.title || 'YouTube video'), h('small', null, x.guide ? 'With your own guide melody' : 'Rated by intonation')), x.best ? h('span', { class: 'pill' }, x.best + '%') : icon('next', 20)))) : null));
  Files.all().then(list => { if (list.length && root.isConnected) { own.hidden = false; put(own, h('div', { class: 'sec' }, h('h2', null, 'Your files')), h('div', { class: 'list' }, list.map(f => row(f.id, f.title, 'MIDI file')))); } });
  if (song) singSong(song);
}

/** Runs `then` once the range is known. */
const withRange = then => (hasRange() ? then() : findRange(then));
export const singWarmup = (id, next = null) => withRange(() => new Singer(voiceWarmup(id, range().low, range().high), { next }));
export async function singSong(id, next = null) {
  const song = await songById(id).catch(() => null);
  if (!song) return toast('This song could not be opened.');
  if (melodyOf(song).length < 4) return toast('No melody found in this file.');
  withRange(() => new Singer(song, { next }));
}

/* --- range ------------------------------------------------------------------------------------ */

function findRange(then = null) {
  const voice = new VoiceIn(), read = new Readout(), title = h('h2'), text = h('p', { class: 'comment' }), found = h('div', { class: 'chord-now small' }, '–'), main = button('', () => step(), { cls: 'primary wide' }), body = h('div', { class: 'stage-body' }, h('div', { class: 'center' }, title, text, found, read.el, main));
  const stage = h('div', { class: 'stage', 'data-tone': 'sing', role: 'dialog', 'aria-label': 'Find your range' }, h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, 'Your range')), h('span', { style: { width: '46px' } })), body);
  let raf = 0, probe = null, low = null, phase = 0;
  openStage(stage, () => { cancelAnimationFrame(raf); voice.close(); awake(false); });
  const paint = () => {
    title.textContent = ['Two notes are enough', 'Now sing low', 'Now sing high'][phase];
    text.textContent = ['Sing a comfortable low note and hold it, then a comfortable high one. Do not force it.', 'Slide down on “ah” to your lowest comfortable note and hold it.', 'Slide up to your highest comfortable note and hold it. No shouting.'][phase];
    main.lastChild.textContent = ['I am ready', 'That is my lowest', 'That is my highest'][phase]; main.disabled = phase > 0 && probe.best === null; read.el.hidden = !phase; found.textContent = phase && probe.best !== null ? midiName(probe.best) : phase ? '…' : '';
  };
  async function step() {
    if (phase === 0) { try { await voice.open(); } catch (e) { return toast(e.message, 6000); } if (!stage.isConnected) return voice.close(); awake(true); phase = 1; probe = new RangeProbe(-1); loop(); }
    else if (phase === 1) { low = probe.best; phase = 2; probe = new RangeProbe(1); }
    else {
      const high = probe.best;
      if (high - low < 7) { toast('These two are very close together. Try a higher one.'); probe = new RangeProbe(1); return paint(); }
      range().low = low; range().high = high; store.save(); closeStage(!!then);
      toast(`${midiName(low)} to ${midiName(high)}: ${voiceType(low, high).toLowerCase()}.`, 3500);
      return then?.();
    }
    paint();
  }
  const loop = () => { raf = requestAnimationFrame(loop); const f = voice.read(); if (!f) return; const was = probe.best; probe.push(f); read.set(f.midi, f.midi === null ? 0 : 100 * (f.midi - Math.round(f.midi)), { target: false }); if (probe.best !== was) paint(); };
  paint();
}

/* --- singing a song or a warm-up ------------------------------------------------------------------ */

export class Singer {
  constructor(song, { next = null } = {}) {
    this.song = song; this.next = next; this.a = analysisOf(song); this.notes = melodyOf(song); this.warm = song.kind === 'voice';
    this.fit = this.warm ? { key: 0, octave: 0 } : fitToRange(this.notes, range().low, range().high);
    this.phrases = this.warm ? this.notes.map(n => Math.floor((n.beat - 4) / song.phraseBeats)) : phrasesOf(this.notes);
    this.speed = 1; this.only = null; this.state = 'idle'; this.voice = new VoiceIn();
    this.backed = song.parts.some(p => p.role === 'other' || p.role === 'drums'); this.style = styleFor(song, this.a);
    this.#build(); this.reset();
  }
  get shift() { return this.fit.key + 12 * this.fit.octave; }
  get guide() { return store.settings.guide ?? store.settings.headphones; }

  #build() {
    this.lane = new Lane(() => this.time()); this.read = new Readout(); this.prog = h('i'); this.say = h('div', { class: 'say', 'aria-live': 'polite' }); this.sub = h('small'); this.count = h('div', { class: 'countdown', 'aria-hidden': 'true' });
    this.main = h('button', { type: 'button', class: 'main-btn', onclick: () => (this.state === 'run' || this.state === 'load' ? this.stopHere() : this.start()) });
    this.stage = h('div', { class: 'stage sing-stage', 'data-tone': 'sing', role: 'dialog', 'aria-label': this.song.title },
      h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, this.song.title), this.sub), iconButton('gear', 'Options', () => this.options())),
      h('div', { class: 'progress' }, this.prog), this.read.el, h('div', { class: 'lane-wrap' }, this.lane.canvas, this.count),
      h('div', { class: 'dock-row' }, iconButton('again', 'From the start', () => { const was = this.state === 'run'; this.only = null; this.reset(); if (was) this.start(); }), this.say, this.main));
    openStage(this.stage, () => { this.halt(); this.state = 'closed'; this.lane.destroy(); document.removeEventListener('visibilitychange', this.hidden); });
    this.hidden = () => { if (document.hidden && this.state === 'run') this.stopHere(); };
    document.addEventListener('visibilitychange', this.hidden);
  }
  /** The part to sing now: everything or one phrase, with a short run-up. */
  get span() {
    const { song, notes } = this;
    if (this.only === null) return [0, song.end];
    const list = notes.filter((_, i) => this.phrases[i] === this.only), first = list[0], last = list[list.length - 1], b = barAt(song, first.beat), bar = song.bars[b];
    return [this.warm ? first.beat - 4 : first.beat - bar.beat < bar.len / 2 && b ? song.bars[b - 1].beat : bar.beat, Math.min(song.end, last.beat + last.dur + 0.5)];
  }
  reset() {
    this.halt();
    const { song, speed } = this, [from, to] = this.span, sec = b => beatToSec(song, b) / speed;
    this.targets = this.notes.map((n, i) => ({ t: sec(n.beat), dur: sec(n.beat + n.dur) - sec(n.beat), midi: n.midi + this.shift, syl: n.syl, phrase: this.phrases[i], beat: n.beat })).filter(n => n.beat >= from - 0.01 && n.beat < to && (this.only === null || n.phrase === this.only));
    const k = song.keys[0], minor = k.minor;
    this.key = { sf: this.warm ? 0 : sfOf(mod(tonicPc(k.sf, minor) + this.fit.key, 12), minor), minor };
    this.lane.reset(); this.lane.setTargets(this.targets, this.key); this.still = sec(from); this.scorer = new SingScorer(this.targets); this.state = 'idle'; this.live = null; this.prog.style.width = '0'; this.count.textContent = '';
    this.read.set(null); this.lane.draw(); this.#paint();
    put(clear(this.say), this.only !== null ? 'Only this phrase.' : this.warm ? song.about : store.settings.headphones ? 'Put on your headphones and sing along.' : 'Without headphones the app plays softly.');
  }
  #paint() {
    const run = this.state === 'run' || this.state === 'load';
    put(clear(this.main), icon(run ? 'pause' : 'start', 26)); this.main.setAttribute('aria-label', run ? 'Stop' : 'Start'); this.main.classList.toggle('run', run);
    this.sub.textContent = this.warm ? 'Warm-up' : [keyName(this.key.sf, this.key.minor), this.speed !== 1 ? Math.round(this.speed * 100) + '%' : null].filter(Boolean).join(' · ');
  }
  /** Seconds on the clock of the targets, for a moment of the audio clock. */
  time(t = engine.now) { return this.state === 'run' && transport.playing ? transport.s0 / this.speed + (t - engine.latency - transport.t0) : this.still; }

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
    if (this.guide) for (const n of notes) out.push({ inst: 'piano', beat: n.beat, dur: n.dur, midi: n.midi + this.shift, vel: 62, bus: 'guide' });
    return out;
  }

  async start() {
    const token = this.token = {}, { song } = this;
    this.reset(); this.state = 'load'; this.#paint();
    try {
      const ready = engine.start(); awake(true); await ready; await this.voice.open();
      put(clear(this.say), 'Loading sounds …');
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
    const f = this.voice.read(), n = transport.counting, t = this.time();
    this.still = t;
    if (this.count.textContent !== (n ? String(n) : '')) this.count.textContent = n || '';
    if (f) {
      const x = { ...f, t: this.time(f.t) }, live = this.scorer.push(x), e = this.errs;
      if (live && live.index !== e.i) { this.#settle(); e.i = live.index; e.list = []; }
      if (live && live.cents !== null) e.list.push(live.cents);
      const near = live && f.midi !== null ? live.target.midi + live.cents / 100 : f.midi;
      this.lane.add(x.t - this.scorer.lag, near, live?.cents ?? null);
      this.read.set(near, live ? live.cents ?? 0 : f.midi === null ? 0 : 100 * (f.midi - Math.round(f.midi)), { ...this.key, target: !!live });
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
    if (r.sung < 0.15) { this.reset(); put(clear(this.say), 'I could not hear you. Come closer to the microphone.'); return; }
    const got = recordSing(store.state, { id: this.song.id, kind: this.song.kind || 'song', score: r.score, notes: r.notes.length, seconds: secs, whole }); store.save();
    const weak = r.phrases.filter(p => p.score < 85).sort((a, b) => a.score - b.score)[0], words = p => this.targets.filter(t => t.phrase === p.id).slice(0, 5).map(t => (t.syl || '').trim()).join(' ').replace(/- /g, '').replace(/-$/, '…');
    const practise = p => () => { this.only = p.id; this.reset(); this.start(); };
    const list = r.phrases.length > 1 ? h('div', { class: 'phrases' }, r.phrases.map((p, i) => h('div', { class: 'phrase', title: words(p) || `Phrase ${i + 1}` }, h('i', { style: { height: Math.max(6, p.score * 0.44) + 'px', background: p.score >= 80 ? 'var(--green)' : p.score >= 55 ? 'var(--amber)' : 'var(--red)' } }), h('small', null, i + 1)))) : null;
    const say = Math.abs(r.bias) > 18 ? `You sing about ${Math.abs(r.bias)} cents too ${r.bias > 0 ? 'high' : 'low'} on average. ${r.bias > 0 ? 'Relax and let the note settle.' : 'Think the note a little brighter and keep the breath moving.'}` : got.improved ? `${r.score - got.previous} points better than before.` : r.score >= 85 ? 'Right in the middle of the notes.' : weak ? `The weakest spot is phrase ${r.phrases.indexOf(weak) + 1}${words(weak) && !this.warm ? `, “${words(weak)}”` : ''}.` : 'Good pitch. Hold the long notes to the end.';
    const actions = [];
    if (this.next) actions.push([this.next.label, () => this.next.run()]);
    if (weak && this.only === null && r.phrases.length > 1) actions.push([`Repeat phrase ${r.phrases.indexOf(weak) + 1}`, practise(weak)]);
    if (this.only !== null) actions.push(['The whole song', () => { this.only = null; this.reset(); }]);
    actions.push(['Sing it again', () => { this.reset(); this.start(); }], ['Close', () => closeStage(), 'quiet']); if (!this.next && actions[0][2] !== 'quiet') actions[0][2] = 'primary';
    showResult({ score: r.score, tone: 'sing', title: r.score >= 90 ? 'Beautifully in tune' : Math.abs(r.bias) > 28 ? `A shade too ${r.bias > 0 ? 'high' : 'low'}` : r.score >= 75 ? 'Well sung' : r.score >= 50 ? 'Getting closer' : 'A start', text: say, extra: list, stats: [[r.notes.filter(n => n.score > 0.75).length + ' of ' + r.notes.length, 'notes in tune'], ['±' + r.spread, 'cents steady']], reward: got, actions, onclose: () => this.reset() });
  }

  options() {
    if (this.state !== 'idle') this.reset();
    const s = store.settings, box = h('div', { class: 'ask options', 'data-tone': 'sing' });
    const draw = () => put(clear(box), h('h2', null, 'Singing options'),
      this.warm ? '' : h('div', null, h('div', { class: 'label', style: { margin: 0 } }, 'Key', h('b', null, `${keyName(this.key.sf, this.key.minor)}${this.fit.key ? ` (${this.fit.key > 0 ? '+' : ''}${this.fit.key})` : ', as written'}`)), h('div', { class: 'row', style: { 'margin-top': '8px' } }, button('Lower', () => { this.fit.key--; this.reset(); draw(); }, { cls: 'grow' }), button('Higher', () => { this.fit.key++; this.reset(); draw(); }, { cls: 'grow' }), button('Fit to me', () => { this.fit = fitToRange(this.notes, range().low, range().high); this.reset(); draw(); }, { cls: 'grow' }))),
      h('div', { class: 'label', style: { margin: 0 } }, 'Speed'), segmented([[0.7, '70%'], [0.85, '85%'], [1, '100%']], this.speed, v => { this.speed = v; this.reset(); }, 'Speed'),
      h('div', null, toggle('Play the melody softly', this.guide, v => { store.set('guide', v); }, 'A guide to hold on to.'), toggle('Metronome', s.metronome, v => store.set('metronome', v)), toggle('I use headphones', s.headphones, v => { store.set('headphones', v); this.reset(); }, 'Strongly recommended. Otherwise the microphone also hears the band.')),
      h('div', { class: 'row' }, button('Measure my range again', () => { m.close(); closeStage(true); findRange(() => new Singer(this.warm ? voiceWarmup(this.song.id.slice(6), range().low, range().high) : this.song, { next: this.next })); }, { cls: 'quiet' })));
    draw();
    const m = modal(box);
  }
}
