/* The practice stand: sheet music, keys, and a run that plays along, waits for you or keeps time.
   With a tab it is a guitar: six lines instead of the notes, and the neck with the fingers instead of the keys. */

import { h, put, clear, icon, iconButton, segmented, toggle, modal, toast, refill } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { Sheet } from '../ui/sheet.js';
import { Keys } from '../ui/keys.js';
import { Board } from '../ui/board.js';
import { showResult } from '../ui/result.js';
import { tip } from '../ui/cards.js';
import { engine, transport, input, store, analysisOf, openStage, closeStage, awake, askHeadphones, knowsHeadphones } from '../app.js';
import { label, inputChoice } from './settings.js';
import { openTuner } from './strings.js';
import { hasMidi } from '../audio/input.js';
import { WaitSession, PerformSession, worstBar } from '../core/practice.js';
import { ladderFor, recordPlay, comment, weakSpot, experience, grade } from '../core/coach.js';
import { arrange, styleFor, canonVoice, clickTrack, countIn } from '../audio/band.js';
import { instrumentOf } from '../audio/engine.js';
import { barAt, beatToSec, secToBeat, keyAt } from '../core/song.js';
import { midiName, keyLabel, clamp } from '../core/theory.js';

const HAND = { rh: '#29b6f6', lh: '#ffa726' }, WRONG = '#ef5350', RIGHT = '#66bb6a';
const HANDS = { rh: 'Right hand', lh: 'Left hand', both: 'Both hands' }, HOW = { listen: 'Listen', wait: 'Waits for you', perform: 'In time' };

export class Practice {
  /** Options: step (a rung of the ladder) or mode, hands, speed; loop [first, last] bar positions; drill: finish after three good rounds; next { label, run }. */
  constructor(song, o = {}) {
    this.song = song; this.a = analysisOf(song); this.steps = ladderFor(song); this.next = o.next; this.kind = song.kind || 'piece'; this.drill = !!o.drill; this.tab = !!song.tab;
    this.two = ['rh', 'lh'].every(r => song.parts.some(p => p.role === r));
    this.backed = song.parts.some(p => p.role === 'other' || p.role === 'drums');       // a file with its own band
    this.style = this.backed ? 'own' : styleFor(song, this.a);
    this.opt = { mode: 'wait', hands: 'both', speed: 1, band: false, metronome: store.settings.metronome };
    this.loop = o.loop || null; this.state = 'idle'; this.at = 0; this.goodRounds = 0; this.rings = [];
    this.#build();
    this.#apply(this.steps.find(s => s.id === o.step) || { mode: o.mode, hands: o.hands, speed: o.speed, band: o.band });
    this.#show(); this.reset(); this.begin();
  }

  /* --- screen ------------------------------------------------------------------------------ */

  #build() {
    const { song } = this;
    this.sub = h('small'); this.prog = h('i'); this.say = h('div', { class: 'say', 'aria-live': 'polite' }); this.count = h('div', { class: 'countdown', 'aria-hidden': 'true' });
    this.main = h('button', { type: 'button', class: 'main-btn', onclick: () => this.toggle() });
    this.loopBtn = iconButton('loop', 'Repeat some bars', () => this.pickLoop());
    this.gear = iconButton('gear', 'Practice options', () => this.options());
    this.skipBtn = iconButton('skip', 'Skip this note', () => this.#react(this.run?.skip?.(engine.now) || [], { source: 'skip' }));
    const paper = h('div');
    this.keys = this.tab ? new Board({ notes: song.parts[0].notes, capo: song.capo, tuning: song.tuning, onTap: (string, fret) => this.#touch(string, fret) }) : new Keys({ onDown: (m, v) => input.press(m, v), onUp: m => input.release(m), names: 'c' });
    input.voice = this.tab ? 'guitar' : 'piano';
    this.stage = h('div', { class: 'stage practice', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title },
      h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, song.title), this.sub), this.gear),
      h('div', { class: 'progress' }, this.prog),
      h('div', { class: 'paper' }, paper, this.count),
      h('div', { class: 'dock-row' }, iconButton('again', 'From the start', () => this.restart()), this.loopBtn, this.say, this.skipBtn, this.main),
      this.keys.el);
    openStage(this.stage, () => this.destroy(), () => { if (this.running) this.pause(); });
    this.sheet = new Sheet(paper, { zoom: store.settings.zoom || 1, both: store.settings.staff, onTap: p => this.#tap(p) });
    input.onNote = (m, e) => this.#hear(m, e);
    this.space = e => {
      if (/^(BUTTON|INPUT)$/.test(e.target.tagName) || document.querySelector('.scrim')) return;
      if (e.code === 'Space') { e.preventDefault(); this.toggle(); } else if (this.tab && /^(ArrowRight|PageDown)$/.test(e.key) && this.waiting) { e.preventDefault(); if (this.judged) this.skipBtn.click(); else this.#touch(); }       // a pedal for turning pages
    };
    document.addEventListener('keydown', this.space);
  }
  destroy() {
    this.#halt(); this.#saveUnfinished(); this.state = 'closed';
    input.onNote = null; input.close(); input.voice = 'piano'; awake(false);
    document.removeEventListener('keydown', this.space);
    this.sheet.destroy(); this.keys.destroy();
  }

  #apply(s) {
    const o = this.opt;
    o.mode = s.mode || o.mode; o.hands = s.hands || o.hands; o.speed = s.speed || 1;
    o.band = s.band ?? (this.kind === 'piece' && o.mode !== 'listen' && store.settings.band && o.mode === 'perform');
  }
  get running() { return this.state === 'run' || this.state === 'load'; }
  get waiting() { return this.state === 'run' && this.opt.mode === 'wait'; }
  /** What is listened to. A guitar can only be heard, or it is left alone and nobody judges. */
  get source() { return !this.tab ? input.preferred : store.settings.hear ? 'mic' : 'touch'; }
  get judged() { return !this.tab || this.source === 'mic'; }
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
    const s = store.settings, easy = this.song.level <= 1, one = !this.tab && this.two && this.opt.mode !== 'listen' && this.opt.hands !== 'both';
    this.sheet.opts.names = s.names === 'on' || (s.names === 'auto' && easy && /^(piece|first)$/.test(this.kind));
    // One hand needs one staff, and nothing else to read.
    this.sheet.opts.zoom = (s.zoom || 1) * (!this.song.plain || this.tab ? 1 : this.kind === 'first' && innerWidth > 700 && innerHeight > 480 ? 1.8 : 1.25);       // a few notes may be larger
    this.sheet.setSong(this.song, { roles: one ? this.roles : undefined, chords: this.song.plain || one || (!this.tab && grade(this.song.level) === 'Easy') ? [] : this.tab ? this.song.chords || [] : this.a.chords });
    this.sheet.setRange(this.loop);
    this.keys.opts.names = s.names === 'on' || easy ? 'all' : 'c'; this.keys.opts.sf = this.song.keys[0].sf;
    // Wide enough for most moments of the piece.
    const { bars } = this.song, notes = this.mine, lo = [], hi = [];
    for (const n of notes) for (let i = barAt(this.song, n.beat); i < bars.length && bars[i].beat < n.beat + n.dur; i++) { const x = Math.round(n.midi * 7 / 12); lo[i] = Math.min(lo[i] ?? x, x); hi[i] = Math.max(hi[i] ?? x, x); }
    const spans = Object.keys(lo).map(i => hi[i] - lo[i] + 2);
    this.keys.span = spans.sort((x, y) => x - y)[Math.floor(spans.length * 0.9)] || 0;
    if (notes.length) this.keys.range(Math.min(...notes.map(n => n.midi)), Math.max(...notes.map(n => n.midi)));
  }

  /** Back to the beginning of the piece or of the loop, ready to start. */
  reset(at = this.range[0]) {
    this.#halt(); this.state = 'idle'; this.at = at; this.run = null;
    this.sheet.clearMarks(); this.sheet.setBeat(at); this.sheet.follow(at, true); this.#dark();
    this.#compact(); this.#focus(at); this.#paint();
    this.#tell(this.loop ? h('span', null, h('b', null, this.#loopName()), this.drill && this.#dots()) : at > 0 ? `From bar ${this.song.bars[barAt(this.song, at)].index}` : { listen: 'Follow the notes', wait: 'Take your time', perform: 'Keep going, even after a slip' }[this.opt.mode]);
    this.prog.style.width = '0';
  }
  /** The keys on the screen are only a mirror when they are not the instrument. */
  #compact() { this.stage.classList.toggle('compact', !this.tab && (input.preferred === 'mic' || this.opt.mode === 'listen')); }
  #loopName() { const { bars } = this.song, [a, b] = this.loop.map(i => bars[i].index); return a === b ? `Bar ${a}` : `Bars ${a}–${b}`; }
  #dots() { return h('div', { class: 'dots', 'aria-label': `${this.goodRounds} of 3 good rounds` }, [0, 1, 2].map(i => h('i', { class: i < this.goodRounds ? 'ok' : '' }))); }
  #tell(...x) { put(clear(this.say), ...x); }
  #paint() {
    const { mode, speed, hands } = this.opt, run = this.running;
    this.sub.textContent = [mode !== 'listen' && this.two && HANDS[hands], HOW[mode], this.song.capo > 0 && `Capo ${this.song.capo}`, mode !== 'wait' && speed !== 1 && Math.round(speed * 100) + '%'].filter(Boolean).join(' · ');
    put(clear(this.main), icon(run ? 'pause' : 'start', 26)); this.main.setAttribute('aria-label', run ? 'Stop' : 'Start'); this.main.classList.toggle('run', run);
    this.skipBtn.hidden = mode !== 'wait' || !this.judged; this.skipBtn.classList.toggle('ghost', !this.waiting || !this.stuck);       // offered to those who are stuck
    this.loopBtn.hidden = !this.loop && (this.kind !== 'piece' || mode === 'listen' || experience(store.state) < 4); this.loopBtn.classList.toggle('on', !!this.loop || !!this.picking);
  }
  /** One hint for this screen, at the moment it helps: what has not been said before. */
  #explain() {
    const { mode } = this.opt, beat = this.run?.step?.beat ?? this.at, note = () => this.sheet.spot(beat), all = [];
    if (this.tab) all.push(['tab', note, 'A line is a string, the number is the fret'], mode === 'wait' && !this.judged && ['neck', this.keys.el, 'Played it? Tap the neck to go on']);
    else if (mode === 'wait') {
      const due = this.run?.pending() || [], s = due.length > 1 ? 's' : '', hues = new Set(due.map(n => (this.#colorOf(n) === HAND.lh ? 'orange' : 'blue')));
      all.push(due.length && this.shown && input.kind === 'touch' ? ['note', () => this.keys.spot(this.keys.fold(due[0].midi)), `Press the ${hues.size > 1 ? 'coloured' : [...hues][0]} key${s}. The app waits for you.`] : ['note', note, `Play the blue note${s}. The app waits for you.`]);
    }
    if (mode === 'perform' && !this.running) all.push(['ready', this.main, 'Hands ready? Tap here. It counts you in.'], ['slower', this.gear, 'Too fast? Slow it down in here.']);
    if (!this.loopBtn.hidden && !this.loop) all.push(['loop', this.loopBtn, 'Repeat only the hard bars']);
    const next = all.find(x => x && !store.state.tips[x[0]]);
    if (next) { this.hinted?.(); this.hinted = tip(...next); }
  }
  #focus(beat) {
    const len = 4, [, to] = this.range, ahead = this.mine.filter(n => n.beat >= beat - 1e-3 && n.beat < Math.min(to, beat + len));
    if (ahead.length) this.keys.focus(ahead.map(n => n.midi), ahead);
  }

  /* --- running -------------------------------------------------------------------------------- */

  toggle() { if (this.running) this.pause(); else this.start(); }
  /** Listening and waiting start by themselves. Only for playing in time the hands must be ready first. */
  begin() { if (this.opt.mode !== 'perform') this.start(); else this.#explain(); }
  restart() { const was = this.running; this.#saveUnfinished(); this.goodRounds = 0; this.reset(); if (was) this.start(); }
  pause() {
    const { mode } = this.opt, beat = mode === 'wait' ? this.run?.step?.beat : transport.playing ? transport.beat : this.at;
    this.#halt();
    if (this.state === 'closed') return;
    this.state = 'paused'; this.#dark();
    if (mode !== 'wait' || !this.run || this.run.done) { const b = this.song.bars[barAt(this.song, clamp(beat ?? 0, this.range[0], this.range[1] - 0.01))]; if (mode === 'perform') { this.#saveUnfinished(); this.run = null; } this.at = this.loop ? this.range[0] : mode === 'listen' ? clamp(beat ?? 0, 0, this.song.end - 0.01) : b.beat; }
    this.#paint(); this.#tell('Paused');
  }
  #halt() {
    cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.again); this.queue = [];
    if (this.state === 'run') { transport.stop(); this.#clock(); }
    this.count.textContent = '';
    input.deaf(); awake(false);
  }
  /** Adds up time that was really spent playing. */
  #clock(start = false) { const now = performance.now() / 1000; if (!start && this.clockAt) this.seconds = (this.seconds || 0) + Math.min(this.opt.mode === 'wait' ? 12 : 1e4, now - this.clockAt); this.clockAt = start || this.state === 'run' ? now : 0; }

  async start() {
    if (this.running) return;
    const asking = this.opt.mode !== 'listen' && this.#questions();
    if (asking && (!(await asking) || this.state === 'closed' || this.running)) return;
    if (this.picking) { this.picking = null; this.sheet.setRange(this.loop); }
    const [from, to] = this.range;
    if (this.opt.mode !== 'listen' && !this.mine.some(n => n.beat >= from - 1e-3 && n.beat < to)) return this.#tell('No notes for this hand here');
    const token = this.token = {}, alive = () => this.token === token && this.state === 'load';
    this.state = 'load'; this.#paint();
    try {
      const ready = engine.start();                                    // must begin inside the tap
      awake(true);
      await ready;
      if (!alive()) return;                                            // closed already: no microphone any more
      await input.open(this.opt.mode === 'listen' ? 'touch' : this.source);
      if (alive()) this.#tell('Loading …');
      const names = [input.voice, 'mallet', ...this.#backing(true).map(e => e.inst)];
      await engine.load(names);
    } catch (e) { if (alive()) { this.state = 'idle'; this.reset(this.at); this.#tell(e.message); toast(e.message, 6000); } return; }
    if (!alive()) return;
    this.state = 'run'; this.#clock(true); this.#levels();
    if (input.kind === 'mic') input.mic.onlost = () => { this.pause(); toast('The microphone was switched off.'); };
    this[{ listen: 'runListen', wait: 'runWait', perform: 'runPerform' }[this.opt.mode]]();
    this.#paint(); if (this.opt.mode === 'wait') this.#explain();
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
      for (const n of p.notes) out.push({ inst, beat: n.beat, dur: n.dur, midi: n.midi, vel: n.vel, small: n.small, bus: own ? 'mine' : hand ? 'hands' : 'band', role: p.role, note: n });
    }
    if (!this.backed && opt.band && this.style !== 'none') out.push(...arrange(song, this.a.chords, this.style), ...canonVoice(song));
    return out.sort((a, b) => a.beat - b.beat);
  }
  #play(from, extra) {
    const { song, opt } = this;
    transport.onNote = (e, t) => { if (e.inst !== 'drums') input.own(e.midi, t); if (this.tab && e.bus === 'mine') setTimeout(() => this.keys.pluck([e.note]), Math.max(0, 1000 * (t - engine.now + engine.latency))); };
    transport.play({ toSec: b => beatToSec(song, b), toBeat: s => secToBeat(song, s), from, to: this.range[1], speed: opt.speed, clicks: opt.metronome ? clickTrack(song) : [], ...extra });
  }

  runListen() {
    const all = this.song.parts.filter(p => p.role === 'rh' || p.role === 'lh').flatMap(p => p.notes.map(n => ({ n, color: HAND[p.role] }))).sort((a, b) => a.n.beat - b.n.beat);
    this.hands = all; this.run = null; this.#tell('');
    this.#play(this.at, { events: this.#backing(true), loop: !!this.loop, onEnd: () => this.#done() });
  }
  runPerform() {
    const from = this.at, [, to] = this.range;
    this.sheet.clearMarks(); this.whole = !this.loop && from === 0; this.hands = this.mine.map(n => ({ n, color: HAND.rh }));
    this.#play(from, { events: this.#backing(), countIn: countIn(this.song, from), onEnd: () => this.#done(), lead: 0.25 });
    this.run = this.judged ? new PerformSession(this.mine, b => transport.timeOf(b), { from, to, octaves: input.kind === 'touch' }) : null; this.expStep = -1;
    this.#tell('');
  }
  runWait() {
    if (!this.run || this.run.done || this.run.from !== this.at) {
      this.run = new WaitSession(this.mine, { from: this.at, to: this.range[1], octaves: input.kind === 'touch' && !this.tab }); this.run.from = this.at;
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
    this.sheet.setBeat(s.beat); this.since = this.stood = engine.now; this.shown = false; this.#stick(false);
    input.expect(s.notes.map(n => n.midi));
    this.#focus(s.beat); this.#dark();
    if (this.#hints()) this.#light();
    const [from, to] = this.range;
    this.prog.style.width = 100 * (s.beat - from) / (to - from) + '%';
    this.#tell(this.loop && this.drill ? this.#dots() : !this.run.i ? (this.judged ? `Play the blue note${s.notes.length > 1 ? 's' : ''}` : 'Play it, then tap the neck') : `Bar ${this.song.bars[barAt(this.song, s.beat)].index} / ${this.song.bars[this.song.bars.length - 1].index}`);
  }
  /** Nothing has come for a while: now there is a button to go on without this note. */
  #stick(on) { this.stuck = on; this.skipBtn.classList.toggle('ghost', !on); }
  #hints() { const c = store.settings.hints || 'auto'; return this.tab || c === 'on' || (c === 'auto' && this.kind !== 'sight' && (this.opt.hands !== 'both' || this.song.level <= 1)); }
  #light() {
    this.shown = true;
    const fold = m => (input.kind === 'touch' ? this.keys.fold(m) : m);
    this.keys.lights(this.run.pending().map(n => [fold(n.midi), this.#colorOf(n), n]));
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
      if (this.tab) { if (!this.stuck && now - this.stood > 5) this.#stick(true); if (this.judged && this.since && now - this.since > 14) { this.since = 0; this.#tell(this.#tunerChip()); } } else if (!this.stuck && now - this.since > 3.5) {
        this.#stick(true);
        const k = keyAt(this.song, this.run.step.beat);
        if (store.settings.hints !== 'off') { this.#light(); this.#tell(h('span', null, 'Next: ', h('b', null, this.run.pending().map(n => midiName(n.midi, k.sf, k.minor, false)).join(' + ')))); }
      }
      return;
    }
    const n = transport.counting, beat = Math.max(transport.beat, this.at), [from, to] = this.range;
    if (this.count.textContent !== (n ? String(n) : '')) this.count.textContent = n || '';
    this.sheet.setBeat(Math.min(beat, to - 0.01)); this.prog.style.width = clamp(100 * (beat - from) / (to - from), 0, 100) + '%';
    if (!this.run) {
      const early = mode === 'listen' ? 0 : 0.3, on = this.hands.filter(x => x.n.beat <= beat + early && x.n.beat + x.n.dur > beat + early + 0.02);       // hands that play along need to know a little sooner
      this.#sync(on.map(x => [x.n.midi, x.color, x.n]));
      const bar = barAt(this.song, beat); if (bar !== this.barWas) { this.barWas = bar; this.#focusAll(beat); }
    } else {
      for (const e of this.run.tick(heard)) if (e.type === 'miss') this.sheet.mark(e.note, 'miss');
      const x = this.run.expected(heard);
      if (x && x.step !== this.expStep) { this.expStep = x.step; input.expect(x.midis); }
      if (this.#hints() || store.settings.hints === 'on') { const soon = this.run.notes.filter(a => !a.state && a.t - heard < 0.45 && a.t - heard > -0.2); if (soon.length || !this.tab) this.#sync(soon.map(a => [input.kind === 'touch' ? this.keys.fold(a.note.midi) : a.note.midi, this.#colorOf(a.note), a.note])); }
      const bar = barAt(this.song, beat + 0.5); if (bar !== this.barWas) { this.barWas = bar; if (!this.tab) this.#focus(this.song.bars[bar].beat); }
    }
  };
  #focusAll(beat) { const m = this.hands.filter(x => x.n.beat >= beat - 0.1 && x.n.beat < beat + 4).map(x => x.n); if (m.length) this.keys.focus(m.map(n => n.midi), m); }
  #sync(list) {
    const id = list.map(x => (this.tab ? x[2].beat + ':' : '') + x[0]).join();
    if (id === this.lit) return;
    this.lit = id; if (this.tab && list.length) this.#focusAll(Math.max(...list.map(x => x[2].beat)));      // a hand on the neck moves in the middle of a bar, too
    this.keys.lights(list);
  }
  #dark() { this.lit = ''; this.keys.lights([]); }

  /* --- what the player does ------------------------------------------------------------------------ */

  /** The neck was touched: that note sounds. Without a microphone it also means that the player has played and wants to go on. */
  #touch(string, fret) {
    if (input.kind === 'mic' && this.state === 'run') return;
    if (this.waiting) {
      for (const n of this.run.pending()) {
        engine.stop(this.rings[n.string], 0.05); this.rings[n.string] = engine.play({ inst: 'guitar', midi: n.midi, when: engine.now, dur: clamp(beatToSec(this.song, n.beat + n.dur) - beatToSec(this.song, n.beat), 0.5, 4), vel: 88, bus: 'player' });
        this.#hear(n.midi, { t: engine.now, source: 'touch' });
      }
      return;
    }
    if (this.running || string === undefined) return;
    engine.start().then(() => engine.load(['guitar'])).then(() => { engine.setBus('player', 1); engine.play({ inst: 'guitar', midi: this.song.tuning[string] + this.song.capo + fret, when: engine.now, dur: 1.6, vel: 88, bus: 'player' }); this.keys.pluck([{ string, fret, beat: 0, dur: 0 }]); }).catch(() => {});
  }
  #tunerChip() { const { song, rung, next } = this; return h('button', { type: 'button', class: 'chip small', onclick: () => openTuner({ then: () => new Practice(song, { step: rung?.id, next }) }) }, icon('tune', 18), 'Is it in tune?'); }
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
        if (src.source === 'mic') this.keys.flash(e.note.midi, RIGHT, 300); else if (this.tab) this.keys.pluck([e.note]);
        else if (this.shown) this.#light();
      } else if (e.type === 'wrong') {
        this.keys.flash(e.midi, WRONG, 420);
        if (this.opt.mode === 'wait') { const { step } = this.run, k = keyAt(this.song, step?.beat || 0); this.#tell(h('span', null, 'That was ', h('b', null, keyLabel(e.midi, k.sf, k.minor, false)))); if (step && store.settings.hints !== 'off') setTimeout(() => { if (this.state === 'run' && this.run?.step === step) this.#light(); }, 430); }
      } else if (e.type === 'step') {
        this.hinted?.();                                                 // understood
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
    const out = recordPlay(store.state, { id: this.song.id, title: this.song.title, kind: this.tab ? 'tab' : this.kind, stage: rung?.id, steps: this.steps, hands: this.two ? o.hands : 'both', two: this.two, mode: o.mode, score: r.score, notes: r.notes, clean: r.clean, seconds: secs, bars: r.bars, whole, loop: !!this.loop });
    store.save();
    return { ...out, rung, secs };
  }
  /** Leaving in the middle still counts as practice. */
  #saveUnfinished() {
    if (this.state === 'closed' || !this.run || this.opt.mode === 'listen') return;
    const r = this.run.result(b => this.song.bars[barAt(this.song, b)].index), played = this.opt.mode === 'wait' ? this.run.i : r.hit;
    this.run = null;
    if (played >= 8) this.#record({ ...r, score: !this.judged ? null : this.opt.mode === 'wait' ? r.score : Math.round(100 * r.hit / Math.max(1, r.notes)), clean: false, bars: this.opt.mode === 'wait' ? r.bars : [] }, false);
  }

  #done() {
    const { song, opt } = this, listen = opt.mode === 'listen', bar = b => song.bars[barAt(song, b)].index;
    const r = listen ? { score: 0, notes: 0, clean: false, bars: [] } : this.judged ? this.run.result(bar) : { score: null, notes: 0, clean: false, bars: [] }, whole = listen ? this.at === 0 && !this.loop : this.whole;
    this.#clock();
    const tail = opt.mode === 'wait' ? this.queue : [];
    this.#halt(); this.state = 'idle'; this.run = null;
    if (tail.length) { const t = engine.now; for (const q of tail) engine.play({ ...q.e, when: Math.max(q.t, t), dur: q.dur }); }
    this.prog.style.width = '100%'; this.#dark(); this.#paint();
    if (this.loop && !listen) return this.#round(r);
    const got = this.#record(r, whole), worst = listen ? null : worstBar(r.bars);
    clearTimeout(this.again);
    this.again = setTimeout(() => { if (this.state === 'idle' && this.stage.isConnected) this.#result(r, got, whole, worst); }, listen ? 500 : 900);
  }

  /** One time through a loop. */
  #round(r) {
    const good = r.score === null || r.score >= 85, got = this.#record(r, false), o = this.opt;
    this.goodRounds = good ? this.goodRounds + 1 : Math.max(0, this.goodRounds - 1);
    for (const b of got.badges) toast(`Badge earned: ${b[2]}`);
    if (this.drill && this.goodRounds >= 3) {
      engine.chime('great');
      return showResult({ score: r.score, title: `${this.#loopName()} ${this.loop[0] === this.loop[1] ? 'sits' : 'sit'} now`, text: 'Three good rounds.', reward: got,
        actions: [...(this.next ? [[this.next.label, () => this.next.run()]] : []), ['Whole piece', () => { this.loop = null; this.drill = false; this.sheet.setRange(null); this.reset(); this.begin(); }, this.next ? '' : 'primary'], ['Close', () => closeStage(), 'quiet']], onclose: () => { this.goodRounds = 0; this.reset(); } });
    }
    let more = '';
    if (good && o.mode === 'perform' && o.speed < 1) { o.speed = Math.min(1, Math.round(o.speed * 20 + 1) / 20); more = ` Now ${Math.round(o.speed * 100)}%`; }
    this.#tell(h('span', null, r.score !== null && h('b', null, r.score + '%'), good ? (r.clean ? ' Clean!' : ' Good!') : ' Once more', more, this.drill && this.#dots()));
    this.again = setTimeout(() => { if (this.state === 'idle' && this.stage.isConnected) { this.at = this.range[0]; this.sheet.clearMarks(); this.start(); } }, 1300);
  }

  #result(r, got, whole, worst) {
    const { opt, song } = this, listen = opt.mode === 'listen', i = got.rung ? this.steps.indexOf(got.rung) : -1, nextStep = got.passed && i >= 0 ? this.steps[i + 1] : null;
    const weak = this.kind === 'piece' ? weakSpot(store.state.pieces[song.id]) : null, actions = [];
    const step = s => () => { this.#apply(s); this.loop = null; this.#show(); this.reset(); this.begin(); };
    const { praise } = song, on = nextStep && [`Next: ${nextStep.title}`, step(nextStep)];
    if (on && (listen || !this.next)) actions.push(on);                  // having heard it, now play it
    if (this.next) actions.push([this.next.label, () => this.next.run()]);
    else if (weak && !listen && r.score < 95) actions.push([`Fix bar${weak.to > weak.from ? 's' : ''} ${weak.from}${weak.to > weak.from ? '–' + weak.to : ''}`, () => { this.loop = [weak.from, weak.to].map(n => song.bars.findIndex(b => b.index === n)); this.drill = true; this.goodRounds = 0; this.opt.mode = 'wait'; this.#show(); this.reset(); this.begin(); }]);
    if (this.kind === 'sight') actions.push(['Another one', () => this.onAnother?.()]);
    actions.push(['Again', () => { this.reset(); this.begin(); }], ['Close', () => closeStage()]);
    actions[0][2] = 'primary';
    const stats = !listen && r.steady !== undefined ? [[r.steady + '%', 'timing']] : [];
    showResult({
      score: listen ? null : r.score, stats, reward: got, actions,
      title: praise ? praise[0] : listen ? 'Now you know it' : r.score === null ? 'Well played' : got.passed && got.ahead ? `${got.rung.title}: done` : r.score >= 90 ? 'Beautiful' : r.score >= 75 ? 'Well played' : r.score >= 50 ? 'Getting there' : 'A start',
      text: praise ? praise[1] : listen || r.score === null ? null : comment({ score: r.score, previous: got.previous, passed: got.passed, whole, mode: opt.mode, clean: r.clean, worst, timing: r.timing, tab: this.tab }),
      onclose: () => this.reset(),
    });
  }

  /* --- choices ------------------------------------------------------------------------------------------- */

  #tap({ bar }) {
    if (this.picking) {
      this.picking.push(bar);
      if (this.picking.length === 1) { this.sheet.setRange([bar, bar]); return this.#tell('Tap the last bar'); }
      this.loop = [Math.min(...this.picking), Math.max(...this.picking)]; this.picking = null; this.drill = false; this.goodRounds = 0;
      this.sheet.setRange(this.loop); return this.reset();
    }
    if (this.loop) return;
    const was = this.running;
    this.#saveUnfinished(); this.reset(this.song.bars[bar].beat);
    if (was) this.start();
  }
  pickLoop() {
    if (this.loop || this.picking) { this.loop = this.picking = null; this.drill = false; this.sheet.setRange(null); this.#saveUnfinished(); return this.reset(); }
    this.#saveUnfinished(); this.reset(); this.picking = []; this.#paint(); this.#tell('Tap the first bar');
  }

  /** Asked once: what is played on, and whether the microphone also hears the app. Null when both are known: the sound of an iPhone must start inside the tap. */
  #questions() {
    if (this.tab) return !this.judged || knowsHeadphones() ? null : askHeadphones();
    const phones = () => input.preferred !== 'mic' || knowsHeadphones() ? true : askHeadphones();
    return !store.settings.asked ? this.#askInput().then(ok => ok && phones()) : phones() === true ? null : askHeadphones();
  }
  #askInput() {
    return new Promise(done => {
      let ok = false;
      const row = (ico, title, text, kind) => h('button', { type: 'button', class: 'item', onclick: () => { engine.start(); store.settings.input = kind; store.set('asked', true); ok = true; m.close(); } }, h('span', { class: 'badge-ico' }, icon(ico)), h('span', { class: 't' }, h('b', null, title), h('small', null, text)));
      const m = modal(h('div', { class: 'list' },
        row('sing', 'Real piano', 'The app listens', 'mic'), row('play', 'Screen', 'Tap the keys', 'touch'), hasMidi() && row('upload', 'MIDI keyboard', 'By cable or Bluetooth', 'midi')),
      { title: 'What do you play on?', tone: 'play', onclose: () => { this.#compact(); done(ok); } });
    });
  }

  options() {
    if (this.running) this.pause();
    const o = this.opt, s = store.settings, speed = () => `${Math.round(o.speed * 100)}%`, say = h('b', null, speed()), box = h('div', { class: 'ask options' }), here = this.loop ? this.range[0] : this.run?.step?.beat ?? this.at;
    let open = false, look = false, from = null;                       // from: where to begin again, if the run cannot simply go on
    const change = fn => v => { look = true; fn(v); draw(); }, afresh = (beat, fn = () => {}) => v => { this.#saveUnfinished(); from = beat; fn(v); draw(); };
    const band = () => this.style !== 'none' && toggle(this.backed ? 'Other instruments' : 'Band', o.band, change(v => { o.band = v; if (o.mode === 'perform') store.set('band', v); })), ticks = () => toggle('Metronome', o.metronome, change(v => { o.metronome = v; store.set('metronome', v); }));
    const draw = () => refill(box,
      segmented([['listen', 'Listen'], ['wait', 'Wait for me'], ['perform', 'In time']], o.mode, afresh(this.range[0], v => { o.mode = v; if (v === 'perform' && this.kind === 'piece') o.band = s.band; }), 'Mode'),
      this.two && o.mode !== 'listen' && segmented([['lh', 'Left'], ['both', 'Both hands'], ['rh', 'Right']], o.hands, afresh(this.range[0], v => { o.hands = v; }), 'Hands'),
      o.mode !== 'wait' && h('div', null, h('div', { class: 'label' }, 'Speed', say), h('input', { type: 'range', min: 40, max: 120, step: 5, value: String(o.speed * 100), 'aria-label': 'Speed', oninput: e => { o.speed = e.target.value / 100; say.textContent = speed(); look = true; } })),
      o.mode === 'perform' && h('div', null, band(), ticks()),
      h('details', { class: 'more', open, ontoggle: e => { open = e.target.open; } }, h('summary', null, 'More'),
        o.mode !== 'listen' && !this.tab && [label('I play on'), inputChoice(afresh(from ?? here))],
        h('div', null,
          o.mode !== 'listen' && this.tab && toggle('Hear my guitar', s.hear, afresh(from ?? here, v => store.set('hear', v))),
          o.mode !== 'listen' && this.source === 'mic' && toggle('Headphones', s.headphones, change(v => store.set('headphones', v))),
          o.mode !== 'perform' && band(), o.mode === 'listen' && ticks(),
          this.tab && !this.song.capo && toggle('Notes above the tab', s.staff, change(v => { store.set('staff', v); this.sheet.opts.both = v; }))),
        !this.tab && [label('Light up the keys'), segmented([['auto', 'Auto'], ['on', 'Always'], ['off', 'Never']], s.hints || 'auto', change(v => store.set('hints', v)), 'Light up the keys'),
          label('Letters in the notes'), segmented([['auto', 'Auto'], ['on', 'Always'], ['off', 'Never']], s.names, change(v => store.set('names', v)), 'Letters in the notes')],
        label('Size of the notes'), segmented([['0.85', 'S'], ['1', 'M'], ['1.25', 'L'], ['1.5', 'XL']], String(s.zoom || 1), change(v => { store.set('zoom', +v); }), 'Size of the notes')));
    draw();
    modal(box, { title: 'Options', extra: themeButton(), tone: 'play', onclose: () => { if (from === null && !look) return; const marks = [...this.sheet.states]; this.#show(); if (from !== null) return this.reset(from); for (const m of marks) this.sheet.mark(...m); this.sheet.setBeat(here); this.sheet.follow(here, true); this.#paint(); } });
  }
}
