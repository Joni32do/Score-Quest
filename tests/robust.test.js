/* Things that go wrong in real life: damaged files, lost connections, a microphone that opens too late. */

import test from 'node:test';
import assert from 'node:assert/strict';
import { songFromMidi, songToMidi } from '../js/core/midi.js';
import { analyse } from '../js/core/analysis.js';
import { barAt, finish } from '../js/core/song.js';
import { Store, Files } from '../js/core/store.js';
import * as C from '../js/core/coach.js';
import { Transport, Engine } from '../js/audio/engine.js';
import { Mic } from '../js/audio/mic.js';
import { Input } from '../js/audio/input.js';
import { getPiece, LIBRARY } from '../js/data/library.js';

const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const DAY = 864e5, noon = new Date(2026, 4, 4, 12).getTime();

/* --- MIDI files ------------------------------------------------------------------------------- */

const READABLE = /MIDI|notes|timing/;
const open = bytes => { const s = songFromMidi(Uint8Array.from(bytes).buffer, 'x.mid'); return { s, a: analyse(s) }; };
/** A file with one track of raw events. */
const file = (events, division = 480) => { const body = [...events, 0, 0xff, 0x2f, 0]; return [0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, division >> 8, division & 255, 0x4d, 0x54, 0x72, 0x6b, 0, 0, body.length >> 8, body.length & 255, ...body]; };
const NOTE = [0, 0x90, 60, 80, 0x83, 0x60, 0x80, 60, 0], TUNE = [60, 62, 64, 65, 67].flatMap(m => [0, 0x90, m, 80, 0x83, 0x60, 0x80, m, 0]);

test('a senseless metre or tempo does not freeze the app', () => {
  for (const den of [12, 30, 255]) { const { s } = open(file([0, 0xff, 0x58, 4, 4, den, 24, 8, ...TUNE])); assert.ok(s.bars.length < 20, `denominator 2^${den}: ${s.bars.length} bars`); }
  assert.ok(open(file([0, 0xff, 0x58, 4, 1, 6, 24, 8, ...Array(60).fill(TUNE).flat()])).s.bars.length <= 4000);
  for (const us of [[0, 0, 0], [0, 0, 1], [255, 255, 255]]) { const { a } = open(file([0, 0xff, 0x51, 3, ...us, ...TUNE])); assert.ok(a.bpm > 1 && a.bpm <= 1000 && a.seconds > 0.05 && a.seconds < 600, `${us}: ${a.bpm} bpm, ${a.seconds} s`); }
});

test('a pause of a few years is not a song', () => {
  assert.throws(() => open(file([...NOTE, 0xff, 0xff, 0xff, 0x7f, 0x90, 64, 80, 0x60, 0x80, 64, 0], 1)), READABLE);
  const { s } = open(file([...NOTE, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f, 0x90, 64, 80, 0x60, 0x80, 64, 0]));         // a number that never ends
  assert.ok(s.end < 10);
});

test('damaged files open or are refused in plain words, and quickly', () => {
  let seed = 7;
  const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const files = ['ode', 'blues', 'canon'].map(id => [...songToMidi(getPiece(id))]);
  let opened = 0;
  for (let i = 0; i < 150; i++) {
    const b = files[i % 3].slice(), kind = i % 5, any = () => Math.floor(rnd() * b.length);
    if (kind === 0) b.length = Math.max(1, any()); else if (kind === 1) for (let k = 0; k < 12; k++) b[any()] = Math.floor(rnd() * 256); else if (kind === 2) b.splice(any(), Math.floor(rnd() * 150));
    else if (kind === 3) { b[22 + Math.floor(rnd() * 40)] = Math.floor(rnd() * 256); b[8 + Math.floor(rnd() * 6)] = Math.floor(rnd() * 256); } else for (let k = 0; k < 150; k++) b[14 + Math.floor(rnd() * (b.length - 14))] = Math.floor(rnd() * 256);
    const t0 = performance.now();
    try {
      const { s, a } = open(b); opened++;
      assert.ok(s.end > 0 && s.bars.every(x => x.len > 0), `file ${i}`);
      assert.ok(s.parts.every(p => p.notes.every(n => Number.isFinite(n.beat) && n.dur > 0 && n.midi >= 0 && n.midi < 128)), `file ${i}: impossible notes`);
      assert.ok(Number.isFinite(a.seconds) && !/NaN|undefined/.test(JSON.stringify([a.cards, a.moments])), `file ${i}: nonsense in the text`);
    } catch (e) { if (e.code === 'ERR_ASSERTION') throw e; assert.match(e.message, READABLE, `file ${i}`); }
    assert.ok(performance.now() - t0 < 2500, `file ${i} took ${Math.round(performance.now() - t0)} ms`);
  }
  assert.ok(opened > 60, `${opened} of 150 could still be opened`);
});

test('bars are found the same way in long songs', () => {
  const song = finish({ parts: [{ role: 'rh', notes: [{ beat: 0, dur: 9000, midi: 60 }] }], times: [{ beat: 0, num: 3, den: 4 }], tempos: [{ beat: 0, bpm: 100 }] }, 1);
  const slow = b => { let i = 0; while (i + 1 < song.bars.length && song.bars[i + 1].beat <= b + 1e-4) i++; return i; };
  for (const b of [-1, 0, 0.5, 0.99995, 1, 3.9, 4, 4.0001, 100.5, 8999, 9000, 1e6]) assert.equal(barAt(song, b), slow(b), `beat ${b}`);
  const t0 = performance.now(); for (let i = 0; i < 200000; i++) barAt(song, (i * 37) % 9000);
  assert.ok(performance.now() - t0 < 400);
});

/* --- progress ----------------------------------------------------------------------------------- */

const run = (state, o) => C.recordPlay(state, { id: 'ode', title: 'Ode', kind: 'piece', steps: C.ladderFor(getPiece('ode')), hands: 'both', mode: 'perform', notes: 60, clean: false, seconds: 30, bars: [], whole: true, ...o }, noon);

test('slowly in time and with the band are two different results', () => {
  const { state } = new Store(memory()), steps = C.ladderFor(getPiece('ode')), step = id => steps.find(s => s.id === id);
  run(state, { stage: 'time', score: 96 });
  assert.equal(C.bestOf(state.pieces.ode, step('time')), 96);
  assert.equal(C.bestOf(state.pieces.ode, step('band')), null, 'the last step has not been played yet');
  const r = run(state, { stage: 'band', score: 70 });
  assert.equal(r.previous, null, 'no comparison with the slow version');
  assert.equal(C.bestOf(state.pieces.ode, step('band')), 70);
  // Saves from before kept one number for both.
  const old = { stage: 5, best: { 'perform:both': 88, 'wait:rh': 97 }, bars: {} };
  assert.deepEqual(['rh', 'lh', 'time', 'band'].map(id => C.bestOf(old, step(id))), [97, null, 88, null]);
  assert.equal(C.bestOf({ ...old, stage: 6 }, step('band')), 88);
});

test('spare days cover as many missed days as there are', () => {
  const fresh = (freezes, days) => { const { state } = new Store(memory()); state.freezes = freezes; for (const n of days) C.log(state, { kind: 'play', seconds: 300, done: 1 }, noon - n * DAY); return state; };
  const two = fresh(2, [5, 4, 3]);
  assert.ok(C.settle(two, noon)); assert.equal(two.freezes, 0); assert.equal(C.streak(two, noon), 3);
  assert.ok(!C.settle(two, noon), 'only once');
  const one = fresh(1, [5, 4, 3]);
  assert.ok(!C.settle(one, noon), 'one spare day cannot bridge two'); assert.equal(one.freezes, 1, 'and is not wasted');
});

test('a round of listening counts when it is finished, whatever the score', () => {
  const { state } = new Store(memory()), ear = () => state.plan.items.find(i => i.kind === 'ear');
  state.plan = { date: C.dayKey(noon), items: [{ kind: 'ear', title: 'Ear training', min: 2 }] };
  const first = C.recordEar(state, false, { run: 0, game: 'tune' }, noon);
  assert.deepEqual([first.badges.length, ear().done || 0], [0, 0]);                 // one wrong answer is nothing to celebrate
  C.recordEar(state, true, { run: 1, game: 'tune' }, noon); assert.ok(ear().done < 0.3);
  const end = C.recordEar(state, false, { run: 0, game: 'tune', last: true }, noon);
  assert.equal(ear().done, 1); assert.deepEqual(end.badges.map(b => b[0]), ['first']);
});

test('a blocked or damaged memory does not stop the app', () => {
  assert.equal(new Store(null).save(), false);
  const s = new Store(memory({ 'scoreQuest.app.v1': JSON.stringify({ xp: 'many', days: null, pieces: [], voice: 5, settings: { volume: 0.4 }, videos: {} }) }));
  assert.equal(s.state.xp, 0); assert.deepEqual(s.state.days, {}); assert.deepEqual(s.state.videos, []); assert.equal(s.settings.volume, 0.4); assert.equal(s.state.voice.low, null);
  C.todaysPlan(s.state, LIBRARY.map(d => ({ id: d.id, title: d.title, level: d.level, sf: 0, minor: false })), noon);
});

test('deleting the progress keeps the settings and also clears the quest', () => {
  const m = memory({ 'scoreQuest.v1': JSON.stringify({ xp: 900, levels: { a: { stars: 3 } }, settings: { volume: 0.3 } }) }), s = new Store(m);
  s.state.xp = 50; s.set('volume', 0.2); s.set('input', 'mic');
  s.reset();
  assert.equal(s.totalXp(), 0); assert.equal(s.settings.volume, 0.2); assert.equal(s.settings.input, 'mic');
  assert.deepEqual(JSON.parse(m.getItem('scoreQuest.v1')), { settings: { volume: 0.3 } });
});

test('files come back after the phone has closed the database', async () => {
  let connections = 0, lost = false;
  const kept = new Map(), reply = (req, value) => { queueMicrotask(() => { req.result = value; req.onsuccess?.(); }); return req; };
  globalThis.indexedDB = { open() { connections++; const mine = connections, r = {}; return reply(r, { close() {}, transaction() { if (lost && mine === 1) throw new Error('Connection to Indexed Database server lost.'); return { objectStore: () => ({ put: f => reply({}, kept.set(f.id, f) && f.id), get: id => reply({}, kept.get(id)), getAll: () => reply({}, [...kept.values()]), delete: id => reply({}, kept.delete(id)) }) }; } }); } };
  try {
    await Files.put({ id: 'a', added: 1 }); lost = true;
    assert.equal((await Files.get('a'))?.id, 'a'); assert.equal(connections, 2);
    await Files.put({ id: 'b', added: 2 }); assert.ok(kept.has('b'), 'saved for good, not only in memory');
  } finally { delete globalThis.indexedDB; }
});

/* --- microphone --------------------------------------------------------------------------------- */

/** A browser whose microphone takes `delay` ms to open. */
function fakeMic(delay = 20) {
  const tracks = [], node = () => ({ connect() {}, disconnect() {}, gain: { value: 1 }, getFloatTimeDomainData() {} });
  const ctx = { sampleRate: 48000, state: 'running', destination: {}, createMediaStreamSource: node, createAnalyser: node, createGain: node }, routes = [];
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { async getUserMedia() { await wait(delay); const t = { readyState: 'live', stop() { this.readyState = 'ended'; } }; tracks.push(t); return { getTracks: () => [t], getAudioTracks: () => [t] }; } } });
  const engine = { ctx, now: 0, latency: 0, start: async () => engine, route: r => routes.push(r), stop() {} };
  return { mic: new Mic(engine), engine, tracks, routes, live: () => tracks.filter(t => t.readyState === 'live').length };
}

test('a microphone that opens after the exercise was closed is switched off at once', async () => {
  const { mic, live, tracks, routes } = fakeMic(), p = mic.start();
  await wait(5); mic.stop(); await p;
  assert.equal(tracks.length, 1); assert.equal(live(), 0); assert.ok(!mic.open); assert.equal(routes.at(-1), 'playback');
  const again = mic.start(); mic.stop(); await mic.start(); await again;
  assert.ok(mic.open); assert.equal(live(), 1, 'only the last one stays');
  mic.stop(); assert.equal(live(), 0);
});

test('two taps open one microphone', async () => {
  const { mic, live, tracks } = fakeMic();
  await Promise.all([mic.start(), mic.start()]);
  assert.equal(live(), 1); assert.equal(tracks.length, 1); mic.stop(); assert.equal(live(), 0);
});

test('closing an exercise closes a microphone that is still opening', async () => {
  const { mic, engine, live } = fakeMic(), input = new Input(engine, mic, new Store(memory()));
  const p = input.open('mic'); await wait(5); input.close(); await p;
  assert.equal(live(), 0);
});

test('at 30 pictures per second the piano ear still gets its 60 looks', async () => {
  const { mic, engine } = fakeMic(0), input = new Input(engine, mic, new Store(memory()));
  await input.open('mic');
  const looks = []; input.ear.push = (x, t) => { looks.push([t, x.length]); return []; };
  for (let i = 0; i < 60; i++) { engine.now = 1 + i / 30; input.tick(); }
  assert.ok(looks.length >= 115, `${looks.length} looks in two seconds`);
  assert.ok(looks.every(([t], i) => !i || t > looks[i - 1][0]), 'in order'); assert.ok(looks.every(l => l[1] >= input.ear.size));
  looks.length = 0;
  for (let i = 0; i < 120; i++) { engine.now = 10 + i / 60; input.tick(); }
  assert.ok(looks.length >= 118 && looks.length <= 124, `${looks.length} looks at 60 pictures per second`);
  input.close();
});

/* --- sound ---------------------------------------------------------------------------------------- */

test('the playhead does not jump ahead when a loop starts again', async () => {
  const t0 = performance.now(), engine = { get now() { return (performance.now() - t0) / 1000; }, latency: 0, ctx: {}, play() {}, click() {}, hush() {} }, t = new Transport(engine);
  t.play({ events: [], toSec: b => b / 10, toBeat: s => s * 10, from: 4, to: 8, loop: true, lead: 0 });          // once around takes 0.4 s
  let last = 4, rounds = 0, worst = 0;
  try {
    while (engine.now < 1.3) {
      await wait(4);
      const beat = t.beat;
      if (beat < last - 2) { rounds++; worst = Math.max(worst, 8 - last, beat - 4); } else assert.ok(beat >= last - 1e-6, `runs backwards: ${last.toFixed(2)} to ${beat.toFixed(2)}`);
      assert.ok(beat >= 4 - 1e-6 && beat <= 8.2, `beat ${beat.toFixed(2)} is outside the loop`);
      last = beat;
    }
  } finally { t.stop(); }
  assert.equal(rounds, 3); assert.ok(worst < 0.6, `jumps ${worst.toFixed(2)} beats`);
});

test('a sound clock that stands still after a break is started again', async () => {
  class Ctx { constructor() { this.state = 'running'; this.stuck = false; this.base = performance.now(); this.calls = []; this.destination = {}; }
    get currentTime() { return this.stuck ? 5 : (performance.now() - this.base) / 1000; }
    createGain() { return { gain: { value: 1, setTargetAtTime() {} }, connect() {}, disconnect() {} }; }
    createDynamicsCompressor() { const p = () => ({ value: 0 }); return { threshold: p(), knee: p(), ratio: p(), attack: p(), release: p(), connect() {} }; }
    async suspend() { this.calls.push('suspend'); this.state = 'suspended'; } async resume() { this.calls.push('resume'); this.state = 'running'; if (this.calls.includes('suspend')) this.stuck = false; } }
  globalThis.AudioContext = Ctx;
  try {
    const e = new Engine(); await e.start(); await e.revive();
    assert.deepEqual(e.ctx.calls, [], 'a healthy clock is left alone');
    e.ctx.stuck = true; await e.revive();
    assert.deepEqual(e.ctx.calls, ['suspend', 'resume']); assert.ok(!e.ctx.stuck);
  } finally { delete globalThis.AudioContext; }
});
