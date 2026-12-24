/* Every way to play a note, behind one callback: screen keys, a real piano through the microphone,
   a MIDI keyboard, or the letters of a computer keyboard. */

import { PianoEar } from '../core/ear.js';

const TYPED = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ', 'KeyK', 'KeyO', 'KeyL', 'KeyP', 'Semicolon'];   // physical keys, so it works on any layout
export const hasMidi = () => typeof navigator !== 'undefined' && !!navigator.requestMIDIAccess;

export class Input {
  constructor(engine, mic, store) {
    this.engine = engine; this.mic = mic; this.store = store;
    this.kind = 'touch'; this.voice = 'piano'; this.held = new Map(); this.sustained = new Set(); this.pedal = false; this.base = 60;
    /** onNote(midi, { t, source, vel }) and onEnd(midi). Times are in AudioContext seconds. */
    this.onNote = null; this.onEnd = null;
    this.queue = []; this.listening = false;
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', e => this.#typed(e, true)); document.addEventListener('keyup', e => this.#typed(e, false));
      globalThis.addEventListener?.('blur', () => this.releaseAll());
    }
  }

  /** Which source to use: the choice in the settings, or a MIDI keyboard that is plugged in. */
  get preferred() { const c = this.store.settings.input; return c === 'auto' ? (this.midiNames().length ? 'midi' : 'touch') : c === 'midi' && !hasMidi() ? 'touch' : c; }

  /** Get a source ready. The microphone may throw a MicError with a message for the user. */
  async open(kind = this.preferred) {
    if (kind === 'mic') {
      this.listening = true;
      await this.mic.start({ headphones: !!this.store.settings.headphones });
      if (this.ear?.sampleRate !== this.mic.sampleRate) this.ear = new PianoEar(this.mic.sampleRate);
      this.ear.strings = this.voice === 'guitar';
      this.ear.reset(); this.queue = [];
    } else {
      this.deaf();
      if (kind === 'midi') await this.connectMidi();
    }
    return (this.kind = kind);
  }
  close() { this.releaseAll(); this.deaf(); this.queue = []; }
  /** Switch the microphone off, also while it is still being opened. */
  deaf() { if (this.listening) { this.listening = false; this.mic.stop(); } }

  /* --- keys on the screen, on a MIDI keyboard or on the computer --------------------- */

  press(midi, vel = 84, source = 'touch') {
    const { engine } = this;
    if (engine.ctx && (source !== 'midi' || this.store.settings.midiSound !== false)) {
      engine.stop(this.held.get(midi), 0.05);
      this.held.set(midi, engine.play({ inst: this.voice, midi, when: engine.now, dur: 12, vel, bus: 'player' }));
      this.sustained.delete(midi);
    }
    this.onNote?.(midi, { t: engine.now - engine.latency, source, vel });
  }
  release(midi) {
    if (this.pedal) this.sustained.add(midi);
    else { this.engine.stop(this.held.get(midi)); this.held.delete(midi); }
    this.onEnd?.(midi);
  }
  releaseAll() { this.pedal = false; for (const v of this.held.values()) this.engine.stop(v); this.held.clear(); this.sustained.clear(); }

  #typed(e, down) {
    if (!this.onNote || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    if (down && !e.repeat && (e.code === 'KeyZ' || e.code === 'KeyX')) { this.releaseAll(); this.base = Math.max(24, Math.min(84, this.base + (e.code === 'KeyX' ? 12 : -12))); return; }
    const i = TYPED.indexOf(e.code);
    if (i < 0 || e.repeat) return;
    if (down) this.press(this.base + i, 84, 'typed'); else this.release(this.base + i);
  }

  /* --- MIDI ---------------------------------------------------------------------------- */

  midiNames() { return this.access ? [...this.access.inputs.values()].filter(i => i.state !== 'disconnected').map(i => i.name || 'MIDI keyboard') : []; }
  /** Connects all MIDI keyboards, now and whenever one is plugged in. Returns their names. */
  async connectMidi() {
    if (!hasMidi()) throw new Error('This browser does not support MIDI keyboards. On an iPhone, use the microphone.');
    if (!this.access) {
      try { this.access = await navigator.requestMIDIAccess(); } catch { throw new Error('Access to MIDI keyboards was refused.'); }
      const bind = () => { for (const i of this.access.inputs.values()) i.onmidimessage = m => this.#midi(m.data); this.onmidi?.(this.midiNames()); };
      this.access.onstatechange = bind; bind();
    }
    return this.midiNames();
  }
  #midi([status, a, b]) {
    const type = status & 0xf0;
    if (type === 0x90 && b > 0) this.press(a, b, 'midi');
    else if (type === 0x80 || type === 0x90) this.release(a);
    else if (type === 0xb0 && a === 64) {
      this.pedal = b >= 64;
      if (!this.pedal) { for (const m of this.sustained) { this.engine.stop(this.held.get(m)); this.held.delete(m); } this.sustained.clear(); }
    }
  }

  /* --- microphone ------------------------------------------------------------------------ */

  /** The keys that should come next. Call it once per step. */
  expect(midis) { if (this.kind === 'mic') this.ear.expect(midis); }
  /** The app plays this note itself at time `t`, so its echo must not count. */
  own(midi, t) { if (this.kind === 'mic') this.queue.push({ midi, t: t + this.engine.latency }); }

  /** Listen to the newest sound. Call it on every frame. */
  tick() {
    if (this.kind !== 'mic' || !this.mic.open) return;
    for (const f of this.mic.looks(this.ear.size)) {
      this.queue = this.queue.filter(o => (o.t <= f.t ? this.ear.ownNote(o.midi, o.t) : true));
      for (const e of this.ear.push(f.x, f.t)) this.onNote?.(e.midi, { t: e.t - this.engine.latency, source: 'mic', vel: 80, wrong: e.type === 'wrong' });
      if (!this.mic.open) return;                                               // that note ended the exercise
    }
  }
  /** Loudness 0..1 for the meter. */
  get level() { return this.kind === 'mic' && this.mic.open ? Math.min(1, Math.sqrt((this.ear.rms || 0) * 6)) : 0; }
}
