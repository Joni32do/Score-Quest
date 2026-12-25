/* For the guitar: the sound of a chord, the tuner, and changing between two chords against the clock. */

import { h, put, clear, iconButton, button, ring, toast, refill } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { Neck, mini } from '../ui/frets.js';
import { showResult } from '../ui/result.js';
import { tip } from '../ui/cards.js';
import { engine, mic, store, openStage, closeStage, awake } from '../app.js';
import { VoiceIn } from '../audio/voice-in.js';
import { ChordCheck } from '../core/chordear.js';
import { hold, strings, soundsOf, TUNING } from '../core/guitar.js';
import { chordOf } from '../core/tab.js';
import { recordChanges, tick } from '../core/coach.js';
import { clamp } from '../core/theory.js';

/** One strum, to hear what a chord sounds like. */
export async function hear(shape, capo = 0) {
  await engine.start(); await engine.load(['guitar']);
  engine.setBus('hands', 0.95);
  const t = engine.now + 0.02;
  strings(shape.hold).forEach((s, k) => engine.play({ inst: 'guitar', midi: TUNING[s] + capo + shape.hold.frets[s], when: t + k * 0.03, dur: 2.4, vel: 88 - 4 * k, bus: 'hands' }));
}
/** A full screen with a title. `then` runs when it is closed. */
function screen(title, body, stop, pause) {
  openStage(h('div', { class: 'stage', 'data-tone': 'play', role: 'dialog', 'aria-label': title }, h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, title)), themeButton()), body), stop, pause);
}

/* --- tuner ------------------------------------------------------------------------------------------- */

const NAMES = [...'EADGBE'], NEAR = 5;                                       // cents that nobody hears
/** `then` runs when it is closed. `next` { label, run }: what comes after it in the plan of the day. */
export function openTuner({ then = null, next = null } = {}) {
  const voice = new VoiceIn(), letter = h('div', { class: 'chord-now' }), needle = h('i'), word = h('p', { class: 'comment', 'aria-live': 'polite' }), meter = h('div', { class: 'cents', 'aria-hidden': 'true' }, needle);
  const pegs = NAMES.map((n, i) => h('button', { type: 'button', class: 'peg', 'aria-label': `String ${6 - i}, ${n}`, onclick: () => choose(i) }, n)), main = button('Start', () => start(), { cls: 'primary big', ico: 'sing' }), good = new Set();
  const count = all => { if (all || good.size) { tick(store.state, 'tuner'); store.save(); } }, on = next && button(next.label, () => { count(true); next.run(); }, { cls: 'big' });
  let raf = 0, only = null, last = [], deaf = 0, steady = 0, seen = -9, busy = false;
  const show = (string, cents) => {
    const on = string !== null, fine = on && Math.abs(cents) <= NEAR;
    letter.textContent = on ? NAMES[string] : '–'; needle.style.opacity = on ? 1 : 0; letter.classList.toggle('good', fine);
    if (on) needle.style.left = 50 + clamp(cents, -50, 50) + '%';
    word.textContent = !on ? (raf ? 'Pluck a string' : '') : fine ? 'In tune' : cents < 0 ? 'Too low: tighten' : 'Too high: loosen';
    pegs.forEach((p, i) => p.classList.toggle('on', i === (only ?? string)));
  };
  /** Hear the string, and tune only this one until it is touched again. */
  async function choose(i) {
    only = only === i ? null : i; last = []; show(null);
    if (only === null) return;
    deaf = Infinity; await engine.start(); await engine.load(['guitar']);
    engine.setBus('hands', 0.95); engine.play({ inst: 'guitar', midi: TUNING[i], when: engine.now + 0.02, dur: 2.2, vel: 92, bus: 'hands' }); deaf = engine.now + 2.4;
  }
  function look() {
    raf = requestAnimationFrame(look);
    for (const f of voice.read()) {
      if (f.t < deaf) continue;
      if (f.midi === null) { if (f.t - seen > 2.5 && last.length) { last = []; show(null); } continue; }
      const i = only ?? TUNING.reduce((a, m, k) => (Math.abs(m - f.midi) < Math.abs(TUNING[a] - f.midi) ? k : a), 0);
      if (last[0]?.i !== i) { last = []; steady = 0; }
      last.push({ i, c: 100 * (f.midi - TUNING[i]) }); if (last.length > 15) last.shift();
      seen = f.t;
      if (last.length < 5) continue;
      const cents = last.map(x => x.c).sort((a, b) => a - b)[last.length >> 1];
      show(i, cents);
      steady = Math.abs(cents) <= NEAR ? steady + 1 : 0;
      if (steady === 21) { pegs[i].classList.add('done'); good.add(i); if (good.size === 6) { word.textContent = 'All in tune'; on?.classList.add('primary'); } } else if (Math.abs(cents) > 12) pegs[i].classList.remove('done');
    }
  }
  const stop = () => { cancelAnimationFrame(raf); raf = 0; voice.close(); awake(false); main.hidden = false; last = []; show(null); };
  async function start() {
    if (busy) return;
    busy = true;
    try { if (await voice.open(() => { stop(); toast('The microphone was switched off.'); })) { awake(true); main.hidden = true; look(); show(null); } } catch (e) { toast(e.message, 6000); } finally { busy = false; }
  }
  screen('Tuner', h('div', { class: 'stage-body tuner' }, letter, meter, word, h('div', { class: 'pegs' }, pegs), main, on), () => { stop(); count(); if (then) setTimeout(then); }, stop);
  show(null); start(); tip('pegs', () => pegs[0].parentElement.getBoundingClientRect(), 'Tap a letter to hear how the string should sound', { wait: 2500 });
}

/* --- changes ---------------------------------------------------------------------------------------- */

const EASY = ['Em', 'E', 'Am', 'A', 'Dm', 'D', 'G', 'C', 'F', 'B7', 'E7', 'A7', 'D7', 'G7'], MINUTE = 60;
export const shapeOf = name => { const c = chordOf(name); return { ...c, name, hold: hold(c) }; };
/** `two`: the shapes to begin with, for example the hardest change of a song. */
export function openChanges(two = null, on = null) {
  const best = names => store.state.changes[[...names].sort().join(' ')];
  let pair = two || (store.settings.pair || ['Em', 'G']).map(shapeOf), state = 'idle', at = 0, n = 0, t0 = 0, raf = 0, last = -1, check = null, picked = [];
  const neck = new Neck(() => { if (state === 'idle') hear(pair[at]); }), name = h('div', { class: 'chord-name' }), after = h('div', { class: 'after' }), number = h('div'), chips = h('div', { class: 'chips pick' }), main = button('Start', () => (state === 'idle' ? start() : stop()), { cls: 'primary wide big', ico: 'start' }), text = h('p', { class: 'comment', 'aria-live': 'polite' });
  const show = () => {
    const [c, next] = [pair[at], pair[1 - at]], left = state === 'run' && t0 ? clamp(MINUTE - (engine.now - t0), 0, MINUTE) : MINUTE;
    neck.show(c.hold); name.textContent = c.name; name.classList.toggle('long', c.name.length > 4); put(clear(after), h('small', null, 'Next'), mini(next.hold), h('b', null, next.name));
    put(clear(number), ring(left / MINUTE, { size: 104, width: 8, center: String(n), sub: Math.ceil(left) + ' s' }));
  };
  const paint = () => {
    const run = state !== 'idle', top = best(pair.map(c => c.name));
    chips.hidden = run; main.lastChild.textContent = run ? 'Stop' : 'Start'; main.classList.toggle('primary', !run);
    text.textContent = run ? (t0 ? '' : `Strum ${pair[0].name} to start`) : top ? `Best: ${top} in a minute` : 'How often can you change in a minute?';
    refill(chips, [...new Set([...EASY, ...pair.map(c => c.name)])].map(x => { const on = picked.length ? picked.includes(x) : pair.some(c => c.name === x); return h('button', { type: 'button', class: 'chip' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: () => pick(x) }, x); }));
    show();
  };
  /** The first tap begins a new pair, the second one completes it. */
  function pick(x) {
    if (picked.includes(x)) return;
    picked = [...picked, x]; const c = pair.find(p => p.name === x) || shapeOf(x);
    if (picked.length < 2) { pair = [c, pair.find(p => p.name !== x)]; } else { pair = [pair[0], c]; picked = []; store.set('pair', pair.map(p => p.name)); }
    at = picked.length ? 0 : 1; paint(); hear(c); at = 0; if (!picked.length) setTimeout(() => { if (state === 'idle') show(); }, 700);
  }
  const listen = () => { const [c, was] = [pair[at], pair[1 - at]]; check.expect(soundsOf(c), t0 ? soundsOf(was) : []); };
  async function start() {
    state = 'load'; at = n = t0 = 0; picked = []; paint();
    try { await engine.start(); await engine.load(['mallet']); if (state !== 'load') return; awake(true); await mic.start({ headphones: true }); } catch (e) { stop(); return toast(e.message, 6000); }
    if (state !== 'load' || !mic.open) return;
    state = 'run'; check = new ChordCheck(mic.sampleRate); mic.onlost = () => { stop(); toast('The microphone was switched off.'); };
    listen(); look();
  }
  function look() {
    raf = requestAnimationFrame(look);
    const now = engine.now;
    if (t0 && now - t0 >= MINUTE) return done();
    if (now - last < 0.03) return;
    const f = mic.read();
    if (!f) return;
    last = f.t;
    const sec = Math.ceil(t0 ? MINUTE - (now - t0) : MINUTE);
    if (check.hear(f.x, f.t)) {
      strings(pair[at].hold).forEach(s => neck.shake(s));
      if (t0) n++; else { t0 = now; text.textContent = ''; }
      at = 1 - at; listen(); show();
    } else if (sec !== look.sec) { look.sec = sec; show(); }
  }
  const halt = () => { cancelAnimationFrame(raf); if (state !== 'idle') mic.stop(); awake(false); state = 'idle'; }, stop = () => { halt(); at = n = t0 = 0; paint(); };
  function done() {
    const r = recordChanges(store.state, { pair: pair.map(c => c.name), n }), better = r.previous !== null && n > r.previous;
    store.save(); halt();
    showResult({ title: `${n} ${n === 1 ? 'change' : 'changes'}`, text: better ? `${n - r.previous} more than ever before.` : r.previous ? `Best: ${Math.max(n, r.previous)}` : null, reward: r, actions: [...(on ? [[on.label, () => on.run()]] : []), ['Again', () => { stop(); start(); }], ['Close', () => closeStage()]], onclose: stop });
    at = 0; t0 = 0; n = 0; paint();
  }
  screen('Chord changes', h('div', { class: 'stage-body changes' }, h('div', { class: 'fret-box' }, neck.el, h('div', { class: 'side' }, name, neck.hand, after)), h('div', { class: 'tally' }, number, text), main, chips), halt, () => { if (state !== 'idle') stop(); });
  paint();
}
