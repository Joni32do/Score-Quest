/* Sound output: a small sampler on Web Audio, with the care an iPhone needs. */

import { clamp, midiToFreq } from '../core/theory.js';

const BASE = new URL('../../assets/samples/', import.meta.url);
/** General MIDI program -> instrument. */
export const instrumentOf = p => (p < 8 ? 'piano' : p < 16 ? 'mallet' : p < 24 ? 'organ' : p < 32 ? 'guitar' : p < 40 ? 'bass' : p < 52 ? 'strings' : p < 55 ? 'choir' : p < 56 ? 'strings'
  : p < 64 ? 'brass' : p < 72 ? 'reed' : p < 80 ? 'flute' : p < 88 ? 'organ' : p < 104 ? 'strings' : p < 112 ? 'guitar' : p < 120 ? 'mallet' : 'piano');
export const INSTRUMENTS = { piano: 'Piano', guitar: 'Guitar', bass: 'Bass', mallet: 'Vibraphone', organ: 'Organ', strings: 'Strings', choir: 'Choir', brass: 'Brass', reed: 'Clarinet', flute: 'Flute', drums: 'Drums' };
const GAIN = { piano: 1, guitar: 0.7, bass: 0.75, mallet: 0.5, organ: 0.38, strings: 0.34, choir: 0.4, brass: 0.36, reed: 0.28, flute: 0.24, drums: 0.75 };
const RELEASE = { piano: 0.09, guitar: 0.12, bass: 0.06, mallet: 0.35, organ: 0.06, strings: 0.16, choir: 0.18, brass: 0.07, reed: 0.06, flute: 0.07, drums: 1 };
/** Drum sounds missing from the sprite are played with the nearest relative. */
const DRUM_ALIAS = { 40: 38, 41: 45, 43: 45, 47: 45, 52: 49, 55: 49, 57: 49, 53: 51, 59: 51, 56: 37, 58: 39, 69: 70, 82: 70, 60: 50, 61: 48, 62: 50, 63: 48, 64: 45, 65: 50, 66: 45, 75: 37, 76: 37, 77: 37, 80: 54, 81: 54 };
const MAX_VOICES = 56;

export class Engine {
  constructor() {
    this.ctx = null; this.sprites = {}; this.loading = {}; this.voices = new Set(); this.index = null; this.level = 0.9; this.onstate = null;
    this.recording = false;
    // iOS suspends audio on calls, locks and app switches. Wake up again at the next chance.
    if (typeof document !== 'undefined') {
      const wake = () => { if (this.ctx && this.ctx.state !== 'running' && document.visibilityState === 'visible') this.ctx.resume().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.revive(); });
      for (const e of ['touchend', 'pointerup', 'keydown']) document.addEventListener(e, wake, { passive: true });
    }
  }

  /** Must run inside a tap the first time. */
  async start() {
    if (!this.ctx) {
      this.route('playback');
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = ctx.createGain(); this.master.gain.value = this.level;
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.2;
      this.master.connect(lim); lim.connect(ctx.destination);
      this.buses = {};
      ctx.onstatechange = () => this.onstate?.(ctx.state);
    }
    if (this.ctx.state !== 'running') await Promise.race([this.ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
    const at = performance.now(), t = this.ctx.currentTime, was = this.pulse;
    if (!was || at - was.at > 300) this.pulse = { at, t };
    if (was && at - was.at > 300 && t === was.t && this.ctx.state === 'running') await this.revive();
    return this;
  }
  /** After a break iOS may say "running" while the clock stands still. Then only stopping and starting it brings the sound back (WebKit bug 263627). */
  async revive() {
    const { ctx } = this, soon = p => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => setTimeout(r, 800))]);
    if (!ctx || this.reviving) return;
    this.reviving = true;
    if (ctx.state !== 'running') await soon(ctx.resume());
    const t = ctx.currentTime;
    await new Promise(r => setTimeout(r, 250));
    if (ctx.state === 'running' && ctx.currentTime === t) { await soon(ctx.suspend()); await soon(ctx.resume()); }
    this.reviving = false;
  }
  get now() { return this.ctx ? this.ctx.currentTime : 0; }
  /** Seconds between scheduling a sound and hearing it. */
  get latency() { const c = this.ctx; return c ? clamp(c.outputLatency || c.baseLatency || 0.01, 0, 0.5) : 0; }

  /** Tell iOS what the sound is for: 'playback' ignores the mute switch, 'play-and-record' opens the microphone. */
  route(type) { try { if (navigator.audioSession && navigator.audioSession.type !== type) navigator.audioSession.type = type; } catch { /* not an Apple browser */ } }

  setVolume(v) { this.level = v; if (this.ctx) this.master.gain.setTargetAtTime(v, this.now, 0.02); }
  bus(name) {
    if (!this.buses[name]) { const g = this.buses[name] = this.ctx.createGain(); g.connect(this.master); }
    return this.buses[name];
  }
  setBus(name, v, time = 0.03) { this.bus(name).gain.setTargetAtTime(v, this.now, time); }

  /** Fetch and decode instruments. Resolves when they are ready; failures fall back to a synth tone. */
  load(names) { return Promise.all([...new Set(names)].map(n => this.loading[n] ||= this.#loadOne(n))); }
  async #loadOne(name) {
    try {
      this.index ||= fetch(new URL('index.json', BASE)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
      const index = await this.index, r = await fetch(new URL(name + '.m4a', BASE));
      if (!r.ok) throw new Error(r.status);
      const data = await r.arrayBuffer();
      const buffer = await new Promise((ok, no) => { const p = this.ctx.decodeAudioData(data, ok, no); p?.then?.(ok, no); });
      // AAC decoders add a varying delay. The sprite starts with a click at a known place to measure it.
      const x = buffer.getChannelData(0), end = Math.min(x.length, Math.round(0.2 * buffer.sampleRate));
      let peak = 0;
      for (let i = 1; i < end; i++) if (Math.abs(x[i]) > Math.abs(x[peak])) peak = i;
      const g = index._, shift = peak / buffer.sampleRate - g.click;
      const d = index[name];
      this.sprites[name] = { ...d, buffer, at: d.notes.map((_, i) => g.head + i * d.slot + g.lead + shift) };
    } catch (e) {
      console.warn('sound', name, 'not available:', e);
      if (!this.index || e instanceof TypeError) this.index = null;
      delete this.loading[name];                                    // try again next time
    }
  }

  /** Play a note. Times are in AudioContext seconds. Returns a handle for `stop`. */
  play({ inst = 'piano', midi, when = 0, dur = 0.5, vel = 80, bus = 'main', gain = 1 }) {
    const { ctx } = this;
    if (!ctx) return null;
    const t = Math.max(when, ctx.currentTime), sp = this.sprites[inst];
    if (!sp) return this.#synth({ inst, midi, t, dur, vel, bus, gain });
    let key = midi;
    if (inst === 'drums') { key = sp.notes.includes(midi) ? midi : DRUM_ALIAS[midi]; if (key === undefined) return null; }
    let i = 0;
    for (let k = 1; k < sp.notes.length; k++) if (Math.abs(sp.notes[k] - key) < Math.abs(sp.notes[i] - key)) i = k;
    const src = ctx.createBufferSource(), g = ctx.createGain(), rate = inst === 'drums' ? 1 : 2 ** ((key - sp.notes[i]) / 12);
    src.buffer = sp.buffer; src.playbackRate.value = rate;
    const level = clamp(vel / 127, 0.05, 1) ** 1.5 * GAIN[inst] * gain, start = sp.at[i], rel = RELEASE[inst];
    let out = src;
    if (inst === 'piano' && vel < 112) {                            // softer strokes sound darker
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = clamp(midiToFreq(midi) * 3 + 700 + 9000 * (vel / 112) ** 2, 800, 15000);
      src.connect(f); out = f;
    }
    out.connect(g); g.connect(this.bus(bus));
    const long = sp.loops && dur * rate > sp.loops[i][1] - 0.1, full = sp.keep / rate, len = sp.loops ? dur : Math.min(dur, full - 0.05);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + (sp.loops ? 0.02 : 0.002));
    if (long) { src.loop = true; src.loopStart = start + sp.loops[i][0]; src.loopEnd = start + sp.loops[i][1]; }
    src.start(t, start);
    const v = { g, src, inst, midi, bus, t, end: Infinity, level };
    if (inst === 'drums') { src.stop(t + full); v.end = t + full; }
    else this.#release(v, t + Math.max(0.05, len), rel);
    src.onended = () => { this.voices.delete(v); g.disconnect(); };
    this.voices.add(v);
    if (this.voices.size > MAX_VOICES) { const old = this.voices.values().next().value; this.voices.delete(old); this.#cut(old, 0.03); }
    return v;
  }
  #release(v, at, rel) {
    v.g.gain.setTargetAtTime(0, at, rel);
    v.src.stop(at + rel * 6); v.end = at;
  }
  #cut(v, rel) {
    const t = this.now;
    if (v.t > t) { try { v.src.stop(t); } catch { /* already over */ } v.g.disconnect(); return; }      // it has not begun: a fade would start at full level
    try { v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, Math.max(t, v.t), rel); v.src.stop(Math.max(t, v.t) + rel * 6); } catch { /* already over */ }
  }
  /** Let go of a held note. */
  stop(v, rel) { if (v && this.voices.has(v)) this.#cut(v, rel ?? RELEASE[v.inst] ?? 0.08); }
  /** Silence everything, or one bus. */
  hush(bus = null, rel = 0.04) { for (const v of [...this.voices]) if (!bus || v.bus === bus) { this.voices.delete(v); this.#cut(v, rel); } }

  #synth({ inst, midi, t, dur, vel, bus, gain }) {
    if (inst === 'drums') return null;
    const { ctx } = this, o = ctx.createOscillator(), g = ctx.createGain(), level = 0.16 * (vel / 127) * gain;
    o.type = 'triangle'; o.frequency.value = midiToFreq(midi);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.setTargetAtTime(level * 0.35, t + 0.01, 0.5);
    o.connect(g); g.connect(this.bus(bus)); o.start(t);
    const v = { g, src: o, inst, midi, bus, t, level };
    this.#release(v, t + Math.max(0.06, dur), 0.08);
    o.onended = () => { this.voices.delete(v); g.disconnect(); };
    this.voices.add(v);
    return v;
  }

  /** Metronome and signals. */
  click(when, strong = false, bus = 'click') {
    const { ctx } = this;
    if (!ctx) return;
    const t = Math.max(when, ctx.currentTime), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = strong ? 1568 : 1046.5;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(strong ? 0.3 : 0.2, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    o.connect(g); g.connect(this.bus(bus)); o.start(t); o.stop(t + 0.09);
    o.onended = () => g.disconnect();
  }
  chime(kind = 'good') {
    if (!this.ctx) return;
    const seq = { good: [76, 81], great: [72, 76, 79, 84], bad: [52, 51], level: [67, 72, 76, 79, 84] }[kind];
    seq.forEach((m, i) => this.play({ inst: 'mallet', midi: m, when: this.now + i * 0.09, dur: 0.5, vel: 70, bus: 'fx' }));
  }
}

/* --- transport ----------------------------------------------------------------------- */

/** Plays events [{ beat, dur, midi, vel, inst, bus, gain }] along a tempo map, with speed changes and loops. */
export class Transport {
  constructor(engine) { this.engine = engine; this.playing = false; }

  /**
   * `toSec(beat)` and `toBeat(sec)` describe the song at normal speed. `clicks` adds a metronome from [{ beat, strong }].
   * `countIn`: { unit, beats, per } from band.js: how many ticks before the start, their length in beats and how many make a bar.
   */
  play({ events, toSec, toBeat, from = 0, to, speed = 1, clicks = [], countIn = null, onEnd, onLoop, loop = false, lead = 0.12 }) {
    this.stop();
    Object.assign(this, { events: events.slice().sort((a, b) => a.beat - b.beat), toSec, toBeat, from, to, speed, clicks, onEnd, onLoop, loop });
    const ticks = countIn?.beats || 0, gap = ticks ? countIn.unit * Math.max(0.05, toSec(from + 1) - toSec(from)) / speed : 0;
    this.t0 = this.engine.now + lead + ticks * gap;                  // context time of beat `from`
    this.s0 = toSec(from); this.round = null;
    this.count = ticks ? { ticks, gap, per: countIn.per } : null;
    for (let i = 0; i < ticks; i++) this.engine.click(this.t0 - (ticks - i) * gap, i % countIn.per === 0);
    this.playing = true; this.#seek(from);
    this.timer = setInterval(() => this.#pump(), 25);
    this.#pump();
  }
  #seek(beat) {
    this.next = this.events.findIndex(e => e.beat >= beat - (e.small ? 0.3 : 1e-4)); if (this.next < 0) this.next = this.events.length;
    this.nextClick = this.clicks.findIndex(c => c.beat >= beat - 1e-4); if (this.nextClick < 0) this.nextClick = this.clicks.length;
  }
  /** Context time at which a beat sounds. */
  timeOf(beat) { return this.t0 + (this.toSec(beat) - this.s0) / this.speed; }
  /** The number to show while counting in, or 0 once the music plays. */
  get counting() {
    const c = this.count, left = this.playing && c ? this.t0 - (this.engine.now - this.engine.latency) : 0;
    if (left <= 0) return 0;
    const i = c.ticks - Math.ceil(left / c.gap);
    return i < 0 ? 0 : i % c.per + 1;
  }
  /** The beat being heard right now. */
  get beat() {
    if (!this.playing) return this.last ?? this.from ?? 0;
    const t = this.engine.now - this.engine.latency;
    if (this.round && t < this.t0) return this.toBeat(this.round.s0 + (t - this.round.t0) * this.speed);        // the last round is still sounding
    return this.toBeat(Math.max(0, this.s0 + (t - this.t0) * this.speed)) + (t < this.t0 && this.s0 === 0 ? (t - this.t0) * this.speed * (this.toBeat(1) - this.toBeat(0)) : 0);
  }
  #pump() {
    if (!this.playing) return;
    const { engine } = this, ahead = engine.now + (globalThis.document?.hidden ? 1.6 : 0.14);
    for (; this.next < this.events.length; this.next++) {
      const e = this.events[this.next];
      if (e.beat >= this.to - 1e-4) break;
      if (e.small && e.beat > this.to - 0.3) continue;                // a grace note belongs to the bar it leads into
      const t = this.timeOf(e.beat);
      if (t > ahead) break;
      if (t < engine.now - 0.1) continue;
      const end = this.timeOf(Math.min(e.beat + e.dur, this.loop ? this.to : Infinity));
      engine.play({ ...e, when: t, dur: (end - t) * (e.inst === 'piano' || e.inst === 'guitar' ? 1 : 0.96) });
      this.onNote?.(e, t);
    }
    for (; this.nextClick < this.clicks.length; this.nextClick++) {
      const c = this.clicks[this.nextClick];
      if (c.beat >= this.to - 1e-4) break;
      const t = this.timeOf(c.beat);
      if (t > ahead) break;
      if (t >= engine.now - 0.05) engine.click(t, c.strong);
    }
    const end = this.timeOf(this.to);
    if (this.loop ? ahead >= end : engine.now >= end) {
      if (this.loop) { this.round = { t0: this.t0, s0: this.s0 }; this.t0 = end; this.s0 = this.toSec(this.from); this.#seek(this.from); this.onLoop?.(); }
      else { this.stop(false); this.last = this.to; this.onEnd?.(); }
    }
  }
  setSpeed(speed) {
    if (this.playing) { const t = this.engine.now, s = this.s0 + (t - this.t0) * this.speed; this.t0 = t; this.s0 = s; this.round = null; }
    this.speed = speed;
  }
  stop(hush = true) {
    if (this.playing) this.last = this.beat;
    clearInterval(this.timer);
    this.playing = false;
    if (hush && this.engine.ctx) this.engine.hush(null, 0.06);
  }
}
