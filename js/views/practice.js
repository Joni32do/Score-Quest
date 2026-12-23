/* The practice stand: sheet music, keys, and a run that plays along, waits for you or keeps time. */

import { h, put, clear, icon, iconButton, segmented, toggle, modal, toast } from '../ui/dom.js';
import { Sheet, loadMusicFont } from '../ui/sheet.js';
import { Keys } from '../ui/keys.js';
import { showResult } from '../ui/result.js';
import { engine, transport, input, store, analysisOf, openStage, closeStage, awake } from '../app.js';
import { hasMidi } from '../audio/input.js';
import { WaitSession, PerformSession, worstBar } from '../core/practice.js';
import { ladderFor, recordPlay, comment, weakSpot } from '../core/coach.js';
import { arrange, styleFor, canonVoice, clickTrack, countIn } from '../audio/band.js';
import { instrumentOf } from '../audio/engine.js';
import { barAt, beatToSec, secToBeat, keyAt } from '../core/song.js';
import { midiName, clamp } from '../core/theory.js';

const HAND = { rh: '#29b6f6', lh: '#ffa726' }, WRONG = '#ef5350', RIGHT = '#66bb6a';
const HANDS = { rh: 'right hand', lh: 'left hand', both: 'both hands' };

export class Practice {
  /** Options: step (a rung of the ladder) or mode, hands, speed; loop [first, last] bar positions; drill: finish after three good rounds; next { label, run }. */
  constructor(song, o = {}) {
    this.song = song; this.a = analysisOf(song); this.steps = ladderFor(song); this.next = o.next; this.kind = song.kind || 'piece'; this.drill = !!o.drill;
    this.two = ['rh', 'lh'].every(r => song.parts.some(p => p.role === r));
    this.backed = song.parts.some(p => p.role === 'other' || p.role === 'drums');       // a file with its own band
    this.style = this.backed ? 'own' : styleFor(song, this.a);
    this.opt = { mode: 'wait', hands: 'both', speed: 1, band: false, metronome: store.settings.metronome };
    this.loop = o.loop || null; this.state = 'idle'; this.at = 0; this.goodRounds = 0;
    this.#build();
    this.#apply(this.steps.find(s => s.id === o.step) || { mode: o.mode, hands: o.hands, speed: o.speed, band: o.band });
    loadMusicFont().then(() => { if (this.state !== 'closed') { this.#show(); this.reset(); } });
  }

  /* --- screen ------------------------------------------------------------------------------ */

  #build() {
    const { song } = this;
    this.sub = h('small'); this.prog = h('i'); this.say = h('div', { class: 'say', 'aria-live': 'polite' }); this.count = h('div', { class: 'countdown', 'aria-hidden': 'true' });
    this.main = h('button', { type: 'button', class: 'main-btn', onclick: () => this.toggle() });
    this.loopBtn = iconButton('loop', 'Repeat some bars', () => this.pickLoop());
    this.skipBtn = iconButton('skip', 'Skip this note', () => this.#react(this.run?.skip?.(engine.now) || [], { source: 'skip' }));
    const paper = h('div');
    this.keys = new Keys({ onDown: (m, v) => input.press(m, v), onUp: m => input.release(m), names: 'c' });
    this.stage = h('div', { class: 'stage practice', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title },
      h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, song.title), this.sub), iconButton('gear', 'Practice options', () => this.options())),
      h('div', { class: 'progress' }, this.prog),
      h('div', { class: 'paper' }, paper, this.count),
      h('div', { class: 'dock-row' }, iconButton('again', 'From the start', () => this.restart()), this.loopBtn, this.say, this.skipBtn, this.main),
      this.keys.el);
    openStage(this.stage, () => this.destroy());
    this.sheet = new Sheet(paper, { zoom: store.settings.zoom || 1, onTap: p => this.#tap(p) });
    input.onNote = (m, e) => this.#hear(m, e);
    this.hidden = () => { if (document.hidden && this.state === 'run') this.pause(); };
    document.addEventListener('visibilitychange', this.hidden);
    this.space = e => { if (e.code === 'Space' && !/^(BUTTON|INPUT)$/.test(e.target.tagName) && !document.querySelector('.scrim')) { e.preventDefault(); this.toggle(); } if (e.key === 'Escape' && !document.querySelector('.scrim')) closeStage(); };
    document.addEventListener('keydown', this.space);
  }
  destroy() {
    this.#halt(); this.#saveUnfinished(); this.state = 'closed';
    input.onNote = null; input.close(); awake(false);
    document.removeEventListener('visibilitychange', this.hidden); document.removeEventListener('keydown', this.space);
    this.sheet.destroy(); this.keys.destroy();
  }

  #apply(s) {
    const o = this.opt;
    o.mode = s.mode || o.mode; o.hands = s.hands || o.hands; o.speed = s.speed || 1;
    o.band = s.band ?? (this.kind === 'piece' && o.mode !== 'listen' && store.settings.band && o.mode === 'perform');
  }
  get roles() { return this.opt.hands === 'both' ? ['rh', 'lh'] : [this.opt.hands]; }
  get mine() { return this.song.parts.filter(p => this.roles.includes(p.role)).flatMap(p => p.notes); }
  /** First and last beat of what is practised now. */
  get range() { const { bars, end } = this.song; if (!this.loop) return [0, end]; const [a, b] = this.loop; return [bars[a].beat, bars[b].beat + bars[b].len]; }
  /** The rung of the ladder that matches the current options. */
  get rung() {
    const o = this.opt, two = this.two;
    return this.kind !== 'piece' ? null : [...this.steps].reverse().find(s => s.mode === o.mode && (s.mode === 'listen' || s.hands === o.hands || !two) && (s.mode !== 'perform' || (o.speed >= s.speed - 0.001 && (!s.band || o.band || this.style === 'none')))) || null;
  }

  #show() {
    const s = store.settings, easy = this.song.level <= 1;
    this.sheet.opts.names = s.names === 'on' || (s.names === 'auto' && easy && this.kind === 'piece');
    this.sheet.setSong(this.song, { chords: this.a.chords, dim: this.opt.mode === 'listen' ? [] : ['rh', 'lh'].filter(r => !this.roles.includes(r)) });
    this.sheet.setRange(this.loop);
    this.keys.opts.names = s.names === 'on' || easy ? 'all' : 'c'; this.keys.opts.sf = this.song.keys[0].sf;
    // Wide enough for most moments of the piece.
    const w = m => Math.round(m * 7 / 12), notes = this.mine, spans = [];
    for (const b of this.song.bars) { const m = notes.filter(n => n.beat < b.beat + b.len && n.beat + n.dur > b.beat).map(n => n.midi); if (m.length) spans.push(w(Math.max(...m)) - w(Math.min(...m)) + 2); }
    this.keys.span = spans.sort((x, y) => x - y)[Math.floor(spans.length * 0.9)] || 0;
    if (notes.length) this.keys.range(Math.min(...notes.map(n => n.midi)), Math.max(...notes.map(n => n.midi)));
  }

  /** Back to the beginning of the piece or of the loop, ready to start. */
  reset(at = this.range[0]) {
    this.#halt(); this.state = 'idle'; this.at = at; this.run = null;
    this.sheet.clearMarks(); this.sheet.setBeat(at); this.sheet.follow(at, true); this.keys.lights([]);
    const kind = input.preferred;
    this.stage.classList.toggle('compact', kind === 'mic' || this.opt.mode === 'listen');
    this.#focus(at); this.#paint();
    const { mode, hands } = this.opt, bar = this.song.bars[barAt(this.song, at)];
    const how = mode === 'listen' ? 'Listen and follow the notes.' : mode === 'wait' ? `${cap(HANDS[this.two ? hands : 'rh'])}. The music waits for you.` : `${cap(HANDS[this.two ? hands : 'rh'])} at ${Math.round(this.opt.speed * 100)}%. Keep going, whatever happens.`;
    this.#tell(this.loop ? h('span', null, h('b', null, this.#loopName()), this.drill ? this.#dots() : '. Round and round until it sits.') : at > 0 ? `From bar ${bar.index}.` : how);
    this.prog.style.width = '0';
  }
  #loopName() { const { bars } = this.song, [a, b] = this.loop.map(i => bars[i].index); return a === b ? `Bar ${a}` : `Bars ${a}–${b}`; }
  #dots() { return h('div', { class: 'dots', 'aria-label': `${this.goodRounds} of 3 good rounds` }, [0, 1, 2].map(i => h('i', { class: i < this.goodRounds ? 'ok' : '' }))); }
  #tell(...x) { put(clear(this.say), ...x); }
  #paint() {
    const { mode, speed, hands } = this.opt, run = this.state === 'run' || this.state === 'load', title = { listen: 'Listen', wait: 'Waits for you', perform: 'In time' }[mode];
    this.sub.textContent = [title, mode !== 'listen' && this.two ? HANDS[hands] : null, mode !== 'wait' && speed !== 1 ? Math.round(speed * 100) + '%' : null, mode === 'perform' && this.opt.band && this.style !== 'none' ? 'band' : null].filter(Boolean).join(' · ');
    put(clear(this.main), icon(run ? 'pause' : 'start', 26)); this.main.setAttribute('aria-label', run ? 'Stop' : 'Start'); this.main.classList.toggle('run', run);
    this.skipBtn.hidden = !(mode === 'wait' && this.state === 'run'); this.loopBtn.classList.toggle('on', !!this.loop || !!this.picking);
  }
  #focus(beat) {
    const len = 4, [, to] = this.range, ahead = this.mine.filter(n => n.beat >= beat - 1e-3 && n.beat < Math.min(to, beat + len)).map(n => n.midi);
    if (ahead.length) this.keys.focus(ahead);
  }

  /* --- running -------------------------------------------------------------------------------- */

  toggle() { if (this.state === 'run' || this.state === 'load') this.pause(); else this.start(); }
  restart() { const was = this.state === 'run'; this.#saveUnfinished(); this.goodRounds = 0; this.reset(); if (was) this.start(); }
  pause() {
    const { mode } = this.opt, beat = mode === 'wait' ? this.run?.step?.beat : transport.playing ? transport.beat : this.at;
    this.#halt();
    if (this.state === 'closed') return;
    this.state = 'paused'; this.keys.lights([]);
    if (mode !== 'wait' || !this.run || this.run.done) { const b = this.song.bars[barAt(this.song, clamp(beat ?? 0, this.range[0], this.range[1] - 0.01))]; if (mode === 'perform') { this.#saveUnfinished(); this.run = null; } this.at = this.loop ? this.range[0] : mode === 'listen' ? clamp(beat ?? 0, 0, this.song.end - 0.01) : b.beat; }
    this.#paint(); this.#tell('Paused. Tap play to go on.');
  }
  #halt() {
    cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.again); this.queue = [];
    if (this.state === 'run') { transport.stop(); this.#clock(); }
    this.count.textContent = '';
    if (input.kind === 'mic') input.close();
    awake(false);
  }
  /** Adds up time that was really spent playing. */
  #clock(start = false) { const now = performance.now() / 1000; if (!start && this.clockAt) this.seconds = (this.seconds || 0) + Math.min(this.opt.mode === 'wait' ? 12 : 1e4, now - this.clockAt); this.clockAt = start || this.state === 'run' ? now : 0; }

  async start() {
    if (this.state === 'load') return;
    if (!store.settings.asked && this.opt.mode !== 'listen' && !(await this.#askInput())) return;
    const token = this.token = {}, alive = () => this.token === token && this.state === 'load';
    this.state = 'load'; this.#paint();
    try {
      const ready = engine.start();                                    // must begin inside the tap
      awake(true);
      await ready;
      if (this.opt.mode !== 'listen') await input.open(); else await input.open('touch');
      this.#tell('Loading sounds …');
      const names = ['piano', 'mallet', ...this.#backing(true).map(e => e.inst)];
      await engine.load(names);
    } catch (e) { if (alive()) { this.state = 'idle'; this.reset(this.at); this.#tell(e.message); toast(e.message, 6000); } return; }
    if (!alive()) return;
    this.state = 'run'; this.#clock(true); this.#levels();
    input.mic.onlost = () => { this.pause(); toast('The microphone was switched off by the system.'); };
    this[{ listen: 'runListen', wait: 'runWait', perform: 'runPerform' }[this.opt.mode]]();
    this.#paint();
    this.raf ||= requestAnimationFrame(this.frame);
  }
  #levels() {
    const loud = input.kind === 'mic' && !store.settings.headphones;       // the piano must stay on top
    engine.setVolume(store.settings.volume);
    engine.setBus('player', 1); engine.setBus('mine', 1); engine.setBus('hands', loud ? 0.45 : 0.75); engine.setBus('band', loud ? 0.35 : 0.7); engine.setBus('click', loud ? 0.35 : 0.9);
  }
  /** What the app plays: the other hand, the other parts, the band. With `mine` also the part to learn. */
  #backing(mine = false) {
    const { song, opt } = this, out = [];
    for (const p of song.parts) {
      const own = this.roles.includes(p.role), hand = p.role === 'rh' || p.role === 'lh';
      if ((own && !mine) || (!hand && !opt.band && opt.mode !== 'listen')) continue;
      const inst = p.role === 'drums' ? 'drums' : instrumentOf(p.program);
      for (const n of p.notes) out.push({ inst, beat: n.beat, dur: n.dur, midi: n.midi, vel: n.vel, bus: own ? 'mine' : hand ? 'hands' : 'band', role: p.role });
    }
    if (!this.backed && opt.band && this.style !== 'none') out.push(...arrange(song, this.a.chords, this.style), ...canonVoice(song));
    return out.sort((a, b) => a.beat - b.beat);
  }
  #play(from, extra) {
    const { song, opt } = this;
    transport.onNote = (e, t) => { if (e.inst !== 'drums') input.own(e.midi, t); };
    transport.play({ toSec: b => beatToSec(song, b), toBeat: s => secToBeat(song, s), from, to: this.range[1], speed: opt.speed, clicks: opt.metronome ? clickTrack(song) : [], ...extra });
  }

  runListen() {
    const all = this.song.parts.filter(p => p.role === 'rh' || p.role === 'lh').flatMap(p => p.notes.map(n => ({ n, color: HAND[p.role] }))).sort((a, b) => a.n.beat - b.n.beat);
    this.hands = all; this.#tell('');
    this.#play(this.at, { events: this.#backing(true), loop: !!this.loop, onEnd: () => this.#done() });
  }
  runPerform() {
    const from = this.at, [, to] = this.range;
    this.sheet.clearMarks();
    this.#play(from, { events: this.#backing(), countIn: countIn(this.song, from), onEnd: () => this.#done(), lead: 0.25 });
    this.run = new PerformSession(this.mine, b => transport.timeOf(b), { from, to, octaves: input.kind === 'touch' }); this.whole = !this.loop && from === 0; this.expStep = -1;
    this.#tell('');
  }
  runWait() {
    if (!this.run || this.run.done || this.run.from !== this.at) {
      this.run = new WaitSession(this.mine, { from: this.at, to: this.range[1], octaves: input.kind === 'touch' }); this.run.from = this.at;
      this.whole = !this.loop && this.at === 0; this.sheet.clearMarks();
    }
    this.behind = this.#backing(); this.queue = []; this.bpm = 60 / (beatToSec(this.song, this.at + 1) - beatToSec(this.song, this.at));
    const s = this.run.step;
    if (!s) return this.#done();
    if (!this.run.i && s.beat > this.at + 0.01) this.#follow(this.at, s.beat, engine.now + 0.1);   // the music may begin without this hand
    this.#wait();
  }
  /** Show what the app is waiting for. */
  #wait() {
    const s = this.run.step;
    if (!s) return;
    for (const n of s.notes) this.sheet.mark(n, 'wait');
    this.sheet.setBeat(s.beat); this.since = engine.now; this.shown = false; this.stuck = false;
    input.expect(s.notes.map(n => n.midi));
    this.#focus(s.beat); this.keys.lights([]);
    if (this.#hints()) this.#light();
    const [from, to] = this.range;
    this.prog.style.width = 100 * (s.beat - from) / (to - from) + '%';
    this.#tell(this.loop && this.drill ? this.#dots() : `Bar ${this.song.bars[barAt(this.song, s.beat)].index} of ${this.song.bars[this.song.bars.length - 1].index}`);
  }
  #hints() { const c = store.settings.hints || 'auto'; return c === 'on' || (c === 'auto' && this.kind !== 'sight' && (this.opt.hands !== 'both' || this.song.level <= 1)); }
  #light() {
    this.shown = true;
    const fold = m => (input.kind === 'touch' ? this.keys.fold(m) : m);
    this.keys.lights(this.run.pending().map(n => [fold(n.midi), this.#colorOf(n)]));
  }
  #colorOf(n) { this.handOf ||= new Map(this.song.parts.flatMap(p => p.notes.map(x => [x, HAND[p.role]]))); return this.handOf.get(n) || HAND.rh; }
  /** Accompaniment from one step to the next, at the pace of the player. */
  #follow(from, to, t) {
    const pace = clamp(this.run.pace() || this.bpm / 60 * this.opt.speed * 0.85, 0.3, this.bpm / 60 * 1.4);
    this.queue = this.behind.filter(e => e.beat >= from - 0.02 && e.beat < to - 0.02).map(e => ({ e, t: t + Math.max(0, e.beat - from) / pace, dur: Math.min(e.dur, Math.max(to - e.beat, 1)) / pace }));
  }
  #pump(now) {
    while (this.queue.length && this.queue[0].t < now + 0.05) { const { e, t, dur } = this.queue.shift(), at = Math.max(t, now); engine.play({ ...e, when: at, dur }); if (e.inst !== 'drums') input.own(e.midi, at); }
  }

  frame = () => {
    this.raf = 0;
    if (this.state !== 'run') return;
    this.raf = requestAnimationFrame(this.frame);
    const now = engine.now, { mode } = this.opt, heard = now - engine.latency;
    input.tick();
    if (this.state !== 'run') return;                                 // the last note ended the run
    if (input.kind === 'mic') this.main.style.setProperty('--lv', Math.round(40 + 60 * input.level) + '%');
    if (mode === 'wait') {
      this.#pump(now);
      if (input.kind === 'mic') this.#react(this.run.settle(now), { source: 'mic' });
      if (this.state !== 'run' || !this.run.step) return;
      if (!this.stuck && now - this.since > 3.5) {
        this.stuck = true;
        const k = keyAt(this.song, this.run.step.beat);
        if (store.settings.hints !== 'off') { this.#light(); this.#tell(h('span', null, 'Next: ', h('b', null, this.run.pending().map(n => midiName(n.midi, k.sf, k.minor, false)).join(' + ')))); }
      }
      return;
    }
    const n = transport.counting, beat = Math.max(transport.beat, this.at), [from, to] = this.range;
    if (this.count.textContent !== (n ? String(n) : '')) this.count.textContent = n || '';
    this.sheet.setBeat(Math.min(beat, to - 0.01)); this.prog.style.width = clamp(100 * (beat - from) / (to - from), 0, 100) + '%';
    if (mode === 'listen') {
      const on = this.hands.filter(x => x.n.beat <= beat && x.n.beat + x.n.dur > beat + 0.02);
      this.#sync(on.map(x => [x.n.midi, x.color]));
      const bar = barAt(this.song, beat); if (bar !== this.barWas) { this.barWas = bar; this.#focusAll(beat); }
    } else {
      for (const e of this.run.tick(heard)) if (e.type === 'miss') this.sheet.mark(e.note, 'miss');
      const x = this.run.expected(heard);
      if (x && x.step !== this.expStep) { this.expStep = x.step; input.expect(x.midis); }
      if (this.#hints() || store.settings.hints === 'on') { const soon = this.run.notes.filter(a => !a.state && a.t - heard < 0.45 && a.t - heard > -0.2); this.#sync(soon.map(a => [input.kind === 'touch' ? this.keys.fold(a.note.midi) : a.note.midi, this.#colorOf(a.note)])); }
      const bar = barAt(this.song, beat + 0.5); if (bar !== this.barWas) { this.barWas = bar; this.#focus(this.song.bars[bar].beat); }
    }
  };
  #focusAll(beat) { const m = this.hands.filter(x => x.n.beat >= beat - 0.1 && x.n.beat < beat + 4).map(x => x.n.midi); if (m.length) this.keys.focus(m); }
  #sync(list) { const id = list.map(x => x[0]).join(); if (id !== this.lit) { this.lit = id; this.keys.lights(list); } }

  /* --- what the player does ------------------------------------------------------------------------ */

  #hear(midi, e) {
    if (e.source === 'midi' || e.source === 'typed') this.keys.focus([midi]);
    if (this.state !== 'run' || !this.run || this.opt.mode === 'listen') return;
    this.#clock();
    this.#react(this.run.input(midi, e.t, { soft: e.source === 'mic' }), e);
  }
  #react(events, src) {
    for (const e of events) {
      if (e.type === 'hit') {
        this.sheet.mark(e.note, e.early || e.late ? 'late' : 'hit');
        if (src.source === 'mic') this.keys.flash(e.note.midi, RIGHT, 300);
        else if (this.shown) this.#light();
      } else if (e.type === 'wrong') {
        this.keys.flash(e.midi, WRONG, 420);
        if (this.opt.mode === 'wait') { const k = keyAt(this.song, this.run.step?.beat || 0); this.#tell(h('span', null, 'That was ', h('b', null, midiName(e.midi, k.sf, k.minor, false)), '.')); if (store.settings.hints !== 'off') setTimeout(() => { if (this.state === 'run' && this.run?.step) this.#light(); }, 430); }
      } else if (e.type === 'step') {
        for (const n of e.step.notes) this.sheet.mark(n, e.step.helped ? 'miss' : e.step.wrong ? 'late' : 'hit');
        this.#follow(e.step.beat, e.next ? e.next.beat : this.range[1], engine.now); this.#pump(engine.now);
        if (e.next) this.#wait();
      } else if (e.type === 'done') this.#done();
    }
  }

  /* --- the end of a run ------------------------------------------------------------------------------- */

  #record(r, whole) {
    const o = this.opt, rung = whole ? this.rung : null, secs = this.seconds || 0;
    this.seconds = 0;
    const out = recordPlay(store.state, { id: this.song.id, title: this.song.title, kind: this.kind, stage: rung?.id, steps: this.steps, hands: this.two ? o.hands : 'both', mode: o.mode, score: r.score, notes: r.notes, clean: r.clean, seconds: secs, bars: r.bars, whole, loop: !!this.loop });
    store.save();
    return { ...out, rung, secs };
  }
  /** Leaving in the middle still counts as practice. */
  #saveUnfinished() {
    if (this.state === 'closed' || !this.run || this.opt.mode === 'listen') return;
    const r = this.run.result(b => this.song.bars[barAt(this.song, b)].index), played = this.opt.mode === 'wait' ? this.run.i : r.hit;
    this.run = null;
    if (played >= 8) this.#record({ ...r, score: this.opt.mode === 'wait' ? r.score : Math.round(100 * r.hit / Math.max(1, r.notes)), clean: false, bars: this.opt.mode === 'wait' ? r.bars : [] }, false);
  }

  #done() {
    const { song, opt } = this, listen = opt.mode === 'listen', bar = b => song.bars[barAt(song, b)].index;
    const r = listen ? { score: 0, notes: 0, clean: false, bars: [] } : this.run.result(bar), whole = listen ? this.at === 0 && !this.loop : this.whole;
    this.#clock();
    const tail = opt.mode === 'wait' ? this.queue : [];
    this.#halt(); this.state = 'idle'; this.run = null;
    if (tail.length) { const t = engine.now; for (const q of tail) engine.play({ ...q.e, when: Math.max(q.t, t), dur: q.dur }); }
    this.prog.style.width = '100%'; this.keys.lights([]); this.#paint();
    if (this.loop && !listen) return this.#round(r);
    const got = this.#record(r, whole), worst = listen ? null : worstBar(r.bars);
    clearTimeout(this.again);
    this.again = setTimeout(() => { if (this.state === 'idle' && this.stage.isConnected) this.#result(r, got, whole, worst); }, listen ? 500 : 900);
  }

  /** One time through a loop. */
  #round(r) {
    const good = r.score >= 85, got = this.#record(r, false), o = this.opt;
    this.goodRounds = good ? this.goodRounds + 1 : Math.max(0, this.goodRounds - 1);
    for (const b of got.badges) toast(`Badge earned: ${b[2]}`);
    if (this.drill && this.goodRounds >= 3) {
      engine.chime('great');
      return showResult({ score: r.score, title: `${this.#loopName()}: done`, text: 'Three good rounds. Now it sits.', stats: [[r.notes, 'notes']], reward: got,
        actions: [...(this.next ? [[this.next.label, () => this.next.run()]] : []), ['Play the whole piece', () => { this.loop = null; this.drill = false; this.sheet.setRange(null); this.reset(); }, this.next ? '' : 'primary'], ['Close', () => closeStage(), 'quiet']], onclose: () => { this.goodRounds = 0; this.reset(); } });
    }
    let more = '';
    if (good && o.mode === 'perform' && o.speed < 1) { o.speed = Math.min(1, Math.round(o.speed * 20 + 1) / 20); more = ` Now at ${Math.round(o.speed * 100)}%.`; }
    this.#tell(h('span', null, h('b', null, r.score + '%'), good ? (r.clean ? ' Clean!' : ' Good.') : ' Once more, slower.', more, this.drill ? this.#dots() : ''));
    this.again = setTimeout(() => { if (this.state === 'idle' && this.stage.isConnected) { this.at = this.range[0]; this.sheet.clearMarks(); this.start(); } }, 1300);
  }

  #result(r, got, whole, worst) {
    const { opt, song } = this, listen = opt.mode === 'listen', i = got.rung ? this.steps.indexOf(got.rung) : -1, nextStep = got.passed && i >= 0 ? this.steps[i + 1] : null;
    const weak = this.kind === 'piece' ? weakSpot(store.state.pieces[song.id]) : null, actions = [];
    const step = s => () => { this.#apply(s); this.loop = null; this.#show(); this.reset(); };
    if (this.next) actions.push([this.next.label, () => this.next.run()]);
    if (nextStep) actions.push([`Next step: ${nextStep.title.toLowerCase()}`, step(nextStep)]);
    if (weak && !listen && r.score < 95) actions.push([`Fix bar${weak.to > weak.from ? 's' : ''} ${weak.from}${weak.to > weak.from ? '–' + weak.to : ''}`, () => { this.loop = [weak.from, weak.to].map(n => song.bars.findIndex(b => b.index === n)); this.drill = true; this.goodRounds = 0; this.opt.mode = 'wait'; this.#show(); this.reset(); }]);
    if (this.kind === 'sight') actions.push(['Another one', () => this.onAnother?.()]);
    actions.push([listen ? 'Listen again' : 'Play it again', () => this.reset()], ['Close', () => closeStage(), 'quiet']);
    if (!actions.some(a => a[2] === 'primary')) actions[0][2] = 'primary';
    const stats = listen ? [] : [[r.notes, 'notes'], [r.wrong || 0, 'wrong notes']];
    if (r.steady !== undefined) stats.push([r.steady + '%', 'timing']); else if (r.pace) stats.push([`${Math.round(60 * r.pace)}`, 'your tempo']);
    showResult({
      score: listen ? null : r.score, stats, reward: got, actions,
      title: listen ? 'That is how it goes' : got.passed && got.ahead ? `${got.rung.title}: passed` : r.score >= 90 ? 'Beautiful' : r.score >= 75 ? 'Well played' : r.score >= 50 ? 'Getting there' : 'A start',
      text: listen ? 'Now your fingers know what to aim for.' : comment({ score: r.score, previous: got.previous, passed: got.passed, whole, mode: opt.mode, clean: r.clean, worst, timing: r.timing }),
      onclose: () => this.reset(),
    });
  }

  /* --- choices ------------------------------------------------------------------------------------------- */

  #tap({ bar }) {
    if (this.picking) {
      this.picking.push(bar);
      if (this.picking.length === 1) { this.sheet.setRange([bar, bar]); return this.#tell('Now tap the last bar.'); }
      this.loop = [Math.min(...this.picking), Math.max(...this.picking)]; this.picking = null; this.drill = false; this.goodRounds = 0;
      this.sheet.setRange(this.loop); return this.reset();
    }
    if (this.loop) return;
    const was = this.state === 'run';
    this.#saveUnfinished(); this.reset(this.song.bars[bar].beat);
    if (was) this.start();
  }
  pickLoop() {
    if (this.loop || this.picking) { this.loop = this.picking = null; this.drill = false; this.sheet.setRange(null); this.#saveUnfinished(); return this.reset(); }
    this.#saveUnfinished(); this.reset(); this.picking = []; this.#paint(); this.#tell('Tap the first bar to repeat.');
  }

  /** Asked once: how the notes reach the app. */
  #askInput() {
    return new Promise(done => {
      let ok = false;
      const choose = kind => { store.settings.input = kind; store.set('asked', true); ok = true; m.close(); };
      const row = (ico, title, text, kind) => h('button', { type: 'button', class: 'item', onclick: () => { engine.start(); choose(kind); } }, h('span', { class: 'badge-ico' }, icon(ico)), h('span', { class: 't' }, h('b', null, title), h('small', { style: { 'white-space': 'normal' } }, text)));
      const m = modal(h('div', { class: 'ask', 'data-tone': 'play' }, h('h2', null, 'What do you play on?'), h('div', { class: 'list' },
        row('sing', 'A real piano or keyboard', 'The app listens through the microphone. Put the phone on the music stand.', 'mic'),
        row('play', 'The keys on the screen', 'Works everywhere. Turn the phone sideways for more keys.', 'touch'),
        hasMidi() && row('upload', 'A MIDI keyboard', 'Connected by cable or Bluetooth. The most exact way.', 'midi')), h('p', { class: 'note' }, 'You can change this at any time with the gear button.')), { onclose: () => { this.stage.classList.toggle('compact', input.preferred === 'mic' || this.opt.mode === 'listen'); done(ok); } });
    });
  }

  options() {
    if (this.state === 'run') this.pause();
    const o = this.opt, s = store.settings, bpm = () => `${Math.round(this.a.bpm * o.speed)} bpm (${Math.round(o.speed * 100)}%)`, label = h('b', null, bpm());
    let changed = false;
    const change = fn => v => { fn(v); changed = true; draw(); }, box = h('div', { class: 'ask options', 'data-tone': 'play' });
    const draw = () => {
      put(clear(box), h('h2', null, 'Practice options'),
        segmented([['listen', 'Listen'], ['wait', 'Wait for me'], ['perform', 'In time']], o.mode, change(v => { o.mode = v; if (v === 'perform' && this.kind === 'piece') o.band = store.settings.band; }), 'What happens'));
      if (this.two && o.mode !== 'listen') put(box, segmented([['lh', 'Left'], ['both', 'Both hands'], ['rh', 'Right']], o.hands, change(v => { o.hands = v; }), 'Hands'));
      put(box, h('div', null, h('div', { class: 'label', style: { 'margin-top': 0 } }, 'Speed', label), h('input', { type: 'range', min: 40, max: 120, step: 5, value: String(o.speed * 100), 'aria-label': 'Speed', oninput: e => { o.speed = e.target.value / 100; label.textContent = bpm(); changed = true; } })));
      if (o.mode !== 'listen') {
        put(box, h('div', { class: 'label', style: { margin: 0 } }, 'I play on'), segmented([['mic', 'Real piano'], ['touch', 'Screen'], ...(hasMidi() ? [['midi', 'MIDI']] : [])], input.preferred, change(async v => { store.settings.asked = true; store.set('input', v); if (v === 'midi') try { const n = await input.connectMidi(); toast(n.length ? `Connected: ${n.join(', ')}` : 'No MIDI keyboard found yet. Plug it in, it is picked up by itself.', 4500); } catch (e) { toast(e.message, 5000); store.set('input', 'touch'); draw(); } }), 'Input'));
        if (input.preferred === 'mic') put(box, toggle('Headphones on', s.headphones, change(v => store.set('headphones', v)), 'Off: the app plays softly, so the microphone hears the piano.'));
      }
      put(box, h('div', null,
        this.style !== 'none' && toggle(this.backed ? 'Other instruments' : 'Band', o.band, change(v => { o.band = v; if (o.mode === 'perform') store.set('band', v); }), o.mode === 'wait' ? 'It follows your pace.' : null),
        o.mode !== 'wait' && toggle('Metronome', o.metronome, change(v => { o.metronome = v; store.set('metronome', v); }))),
        h('div', { class: 'label', style: { margin: 0 } }, 'Light up the keys to press'), segmented([['auto', 'When useful'], ['on', 'Always'], ['off', 'Never']], s.hints || 'auto', change(v => store.set('hints', v)), 'Key hints'),
        h('div', { class: 'label', style: { margin: 0 } }, 'Letters in the notes'), segmented([['auto', 'First pieces'], ['on', 'Always'], ['off', 'Never']], s.names, change(v => store.set('names', v)), 'Note names'),
        h('div', { class: 'label', style: { margin: 0 } }, 'Size of the notes'), segmented([['0.85', 'S'], ['1', 'M'], ['1.25', 'L'], ['1.5', 'XL']], String(s.zoom || 1), change(v => { store.set('zoom', +v); this.sheet.opts.zoom = +v; }), 'Size'));
    };
    draw();
    modal(box, { onclose: () => { if (!changed) return; this.#saveUnfinished(); if (!store.settings.band && o.mode === 'perform') o.band = false; this.#show(); this.reset(); } });
  }
}
const cap = s => s[0].toUpperCase() + s.slice(1);
