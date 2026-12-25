/* The guitar: the fingers of every chord, the words, and a run that plays, waits for each chord or keeps time. */

import { h, put, clear, icon, iconButton, button, segmented, toggle, modal, toast, refill } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { Neck, mini } from '../ui/frets.js';
import { Words } from '../ui/words.js';
import { showResult } from '../ui/result.js';
import { tip } from '../ui/cards.js';
import { engine, transport, mic, store, analysisOf, melodyOf, openStage, closeStage, awake, askHeadphones, knowsHeadphones } from '../app.js';
import { part, easy, strum, strings, soundsOf, keyBelow } from '../core/guitar.js';
import { wordLines, barRows, chordAt, ChordRun, hardest } from '../core/chart.js';
import { ChordCheck } from '../core/chordear.js';
import { GUITAR_LADDER, recordPlay } from '../core/coach.js';
import { arrange, styleFor, clickTrack, countIn } from '../audio/band.js';
import { beatToSec, secToBeat, barAt } from '../core/song.js';
import { CHORDS, keyName, clamp, mod } from '../core/theory.js';
import { label } from './settings.js';
import { hear, openChanges, openTuner } from './strings.js';

const HOW = { listen: 'Listen', wait: 'Waits for you', perform: 'In time' };
/** The guitar keeps its progress apart from that at the piano. */
export const slot = id => 'gtr:' + id;
const tuneOf = song => (song.parts.length ? melodyOf(song) : []);
/** The chords of a song with everything the player has chosen for it. A tab brings its chords along and has no notes to analyse. */
export const partOf = song => part(song, song.source === 'tab' ? song.chords : analysisOf(song).chords, tuneOf(song), store.state.guitar[song.id]);

export class Guitar {
  /** `step`: a rung of the ladder. `next` { label, run }: what comes after this song. */
  constructor(song, { step = 'listen', next = null } = {}) {
    this.song = song; this.next = next; this.notes = tuneOf(song);
    this.free = !this.notes.length;                                          // a tab: nobody knows how long its chords last, so the page follows the player
    this.opt = { metronome: store.settings.metronome, tune: true }; this.#apply(GUITAR_LADDER.find(s => s.id === step));
    this.state = 'idle'; this.run = null; this.seconds = 0;
    this.#build(); this.#arrange(); this.reset(0);
    if (this.opt.mode !== 'perform') this.start(); else tip('ready', this.main, 'Guitar ready? Tap here. It counts you in.');
  }

  /* --- screen ------------------------------------------------------------------------------- */

  #build() {
    const { song } = this;
    this.sub = h('small'); this.prog = h('i'); this.say = h('div', { class: 'say', 'aria-live': 'polite' }); this.count = h('div', { class: 'countdown', 'aria-hidden': 'true' });
    this.neck = new Neck(() => { if (!this.running) hear(this.shapes[this.shown], this.capo); else if (!this.hears) this.#got(true); });
    this.words = new Words(beat => this.#jump(beat));
    this.name = h('div', { class: 'chord-name' }); this.after = h('button', { type: 'button', class: 'after' });
    this.main = h('button', { type: 'button', class: 'main-btn', onclick: () => this.toggle() });
    this.gear = iconButton('gear', 'Options', () => this.options()); this.skipBtn = iconButton('skip', 'Next chord', () => this.#got(true));
    this.stage = h('div', { class: 'stage guitar', 'data-tone': 'play', role: 'dialog', 'aria-label': song.title },
      h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, song.title), this.sub), this.gear),
      h('div', { class: 'progress' }, this.prog),
      h('div', { class: 'fret-box' }, this.neck.el, h('div', { class: 'side' }, this.name, this.neck.hand, this.after)),
      h('div', { class: 'words-box' }, this.words.el, this.count),
      h('div', { class: 'dock-row' }, iconButton('again', 'From the start', () => { const was = this.running; this.#saveUnfinished(); this.reset(0); if (was) this.start(); }), this.say, this.skipBtn, this.main));
    openStage(this.stage, () => this.destroy(), () => { if (this.running) this.pause(); });
    // Pedals for turning pages send an arrow or a page key, so both hands can stay on the guitar.
    this.keys = e => {
      if (/^(BUTTON|INPUT|TEXTAREA|SUMMARY)$/.test(e.target.tagName) || document.querySelector('.scrim')) return;
      if (e.code === 'Space') { e.preventDefault(); this.toggle(); } else if (/^(ArrowRight|PageDown)$/.test(e.key) && !this.skipBtn.hidden) { e.preventDefault(); this.#got(true); }
    };
    document.addEventListener('keydown', this.keys);
  }
  destroy() { this.#halt(); this.#saveUnfinished(); this.state = 'closed'; document.removeEventListener('keydown', this.keys); this.words.destroy(); }

  #apply({ mode, speed = 1, band = false }) { Object.assign(this.opt, { mode, speed, band }); }
  get running() { return this.state === 'run' || this.state === 'load'; }
  /** The rung of the ladder that matches the current options. */
  get rung() { const o = this.opt; return [...GUITAR_LADDER].reverse().find(s => s.mode === o.mode && (s.mode !== 'perform' || (o.speed >= s.speed - 0.001 && (!s.band || o.band)))) || null; }
  sec(beat) { return beatToSec(this.song, beat) / this.opt.speed; }

  /** The chords as they are held: anew when the key, the capo or their number changes. */
  #arrange() {
    const { song, notes } = this, first = song.bars[song.pickup ? 1 : 0] || song.bars[0], style = this.free ? 'folk' : styleFor(song, analysisOf(song));
    Object.assign(this, partOf(song));
    this.style = style !== 'none' ? style : first.num === 3 ? 'waltz' : 'folk';
    const sung = notes.filter(n => n.syl).length > 7, busy = this.shapes.length / song.bars.length;
    this.words.set(song.lines || (sung ? wordLines(notes, this.shapes) : barRows(song, this.shapes, busy > 1.4 ? 2 : 4)), this.shapes);
    if (song.lang) this.words.el.lang = song.lang;
  }
  /** Stand still at a beat, ready to start from there. */
  reset(at = this.at) {
    this.#halt(); this.state = 'idle'; this.at = at; this.run = null; this.whole = at === 0;
    this.words.clearMarks(); this.#still();
  }
  #still() { this.shown = null; this.#show(this.at, true); this.prog.style.width = 100 * this.at / this.song.end + '%'; this.#paint(); this.#tell(''); }
  #tell(...x) { put(clear(this.say), ...x); }
  #paint() {
    const { mode, speed } = this.opt, run = this.running;
    this.sub.textContent = [HOW[mode], this.capo && `Capo ${this.capo}`, speed !== 1 && !(this.free && mode === 'wait') && Math.round(speed * 100) + '%'].filter(Boolean).join(' · ');
    put(clear(this.main), icon(run ? 'pause' : 'start', 26)); this.main.setAttribute('aria-label', run ? 'Stop' : 'Start'); this.main.classList.toggle('run', run);
    this.skipBtn.hidden = !(mode === 'wait' && this.state === 'run'); this.skipBtn.classList.add('ghost');
  }
  /** Fingers, name and words for a beat. */
  #show(beat, jump = false) {
    const { shapes } = this, i = Math.max(0, chordAt(shapes, beat)), c = shapes[i];
    this.words.follow(beat, this.state === 'run', jump);
    if (i === this.shown || !c) return;
    this.shown = i;
    const next = shapes.find((x, k) => k > i && x.name !== c.name);
    this.neck.show(c.hold, this.capo); this.name.textContent = c.name; this.name.classList.toggle('long', c.name.length > 4);
    this.after.style.visibility = next ? '' : 'hidden'; this.after.onclick = next ? () => this.#jump(next.beat) : null;
    if (next) put(clear(this.after), h('small', null, 'Next'), mini(next.hold), h('b', null, next.name));
  }

  /* --- running --------------------------------------------------------------------------------- */

  toggle() { if (this.running) this.pause(); else this.start(); }
  pause() {
    const { mode } = this.opt, { beat } = this;
    if (mode === 'perform') { this.#saveUnfinished(); return this.reset(this.song.bars[barAt(this.song, beat)].beat); }
    this.#halt(); this.state = 'idle';                                       // a run that waits goes on later where it was
    this.at = this.run ? Math.min(beat, this.run.limit) : this.shapes[chordAt(this.shapes, beat)]?.beat ?? 0;
    this.#still();
  }
  #halt() {
    cancelAnimationFrame(this.raf); clearTimeout(this.later); transport.onNote = null; this.count.textContent = '';
    if (this.state === 'run') { this.#clock(); this.at = this.beat; transport.stop(); }
    if (this.hears) { this.hears = false; mic.stop(); }
    this.holding = false; this.stage.classList.remove('waits'); awake(false);
  }
  /** Adds up the time really spent playing. Somebody who has left the room is not playing. */
  #clock(go = false) { const now = performance.now() / 1000; if (this.began) this.seconds += Math.min(now - this.began, this.run?.wait ? 20 : 1e4); this.began = go ? now : 0; }
  get beat() { return transport.playing && this.state === 'run' ? clamp(transport.beat, this.at, this.song.end) : this.at; }
  /** Where the music is at a moment of the audio clock, in seconds of this run. */
  time(t = engine.now) { return transport.playing ? this.sec(this.at) + t - engine.latency - transport.t0 : this.sec(this.at); }

  /** What the app plays: the tune, the band, and to listen also the guitar. */
  events() {
    const { song, opt, key, capo, shapes, chords, style } = this, out = [], open = !this.hears || store.settings.headphones;
    if (opt.mode === 'listen') for (const e of strum(song.bars, shapes, { capo, style, end: song.end })) out.push({ ...e, bus: 'hands' });
    if (opt.tune) for (const n of this.notes) out.push({ inst: 'flute', beat: n.beat, dur: n.dur, midi: n.midi + key, vel: 70, small: n.small, bus: 'guide' });
    // Through the loudspeaker the microphone would take the bass for the guitar.
    if (opt.band) for (const e of arrange(song, chords.every(c => c.quality in CHORDS) ? chords : easy(chords, { every: true }), style)) if (e.inst === 'drums') out.push(e); else if (e.inst !== 'guitar' && open) out.push({ ...e, midi: e.midi + key });
    return out;
  }
  async start() {
    if (this.running || this.state === 'closed') return;
    const { opt, song } = this, s = store.settings, hears = opt.mode !== 'listen' && s.hear;
    if (hears && !knowsHeadphones() && (!(await askHeadphones()) || this.running || this.state === 'closed')) return;
    const token = this.token = {}, alive = () => this.token === token && this.state === 'load';
    if (this.at > song.end - 0.1) this.reset(0);
    this.state = 'load'; this.hears = hears; this.#paint();
    try {
      const ready = engine.start();                                          // must begin inside the tap
      awake(true); await ready;
      if (!alive()) return;                                                  // closed already: no microphone any more
      if (hears) await mic.start({ headphones: !!s.headphones });
      if (!alive()) return;
      this.#tell('Loading …'); this.ev = this.events(); await engine.load(['mallet', 'guitar', ...this.ev.map(e => e.inst)]);
    } catch (e) { if (alive()) { this.reset(); toast(e.message, 6000); } return; }
    if (!alive()) return;
    const loud = hears && !s.headphones, on = this.run && !this.run.done;
    if (hears) { this.check = new ChordCheck(mic.sampleRate); this.due = null; this.last = -1; mic.onlost = () => { this.pause(); toast('The microphone was switched off.'); }; }
    engine.setVolume(s.volume); engine.setBus('hands', 0.95); engine.setBus('band', loud ? 0.4 : 0.6); engine.setBus('guide', loud ? 0.3 : opt.mode === 'listen' ? 0.42 : 0.6); engine.setBus('click', loud ? 0.35 : 0.8);
    this.state = 'run'; this.fresh = true; this.#clock(true); this.#tell('');
    transport.onNote = (e, t) => { if (e.string !== undefined) setTimeout(() => this.neck.shake(e.string), Math.max(0, 1000 * (t - engine.now + engine.latency))); };
    if (!on) {
      this.words.clearMarks();
      this.run = opt.mode === 'wait' || (opt.mode === 'perform' && hears) ? new ChordRun(this.shapes, b => this.sec(b), { from: this.at, to: song.end, wait: opt.mode === 'wait', beatLen: this.sec(this.at + 1) - this.sec(this.at), early: this.free && opt.mode === 'wait' ? Infinity : 0.4 }) : null;
    }
    if (this.run && (this.free && this.run.wait || this.run.limit <= this.at + 1e-3)) this.#hold(); else this.#go(this.at, opt.mode === 'listen' || on ? null : countIn(song, this.at));
    this.#paint(); this.raf = requestAnimationFrame(this.frame);
    this.hinted?.(); this.hinted = opt.mode === 'listen' ? tip('fingers', this.neck.el, 'The number is the finger: 1 is your index finger') : opt.mode === 'wait' ? (hears ? tip('strum', this.neck.el, 'Hold this and strum. The app listens and waits.') : tip('neck', this.neck.el, 'Played it? Tap the neck to go on')) : null;
  }
  /** The music from here to where it may go. */
  #go(from, ticks = null) {
    const { song, opt, run } = this;
    this.holding = false; this.stage.classList.remove('waits'); this.at = from;
    transport.play({ events: this.ev, toSec: b => beatToSec(song, b), toBeat: s => secToBeat(song, s), from, to: run ? run.limit : song.end, speed: opt.speed, clicks: opt.metronome || (this.free && opt.mode === 'perform') ? clickTrack(song) : [],
      countIn: ticks, lead: ticks ? 0.25 : opt.mode === 'listen' ? 0.15 : 0.03, onEnd: () => { this.at = transport.to; if (run && run.limit < song.end - 1e-3) this.#hold(); else this.later = setTimeout(() => this.#done(), 700); } });
  }
  /** The music stands still until the chord comes. */
  #hold() {
    const { next } = this.run, { name } = this.shapes[next.i];
    if (this.free) this.at = next.beat;
    this.holding = true; this.since = engine.now; this.stage.classList.add('waits'); this.#show(next.beat);
    this.stood = engine.now; this.skipBtn.classList.add('ghost');
    this.#tell(h('span', null, this.hears ? 'Play ' : 'Got it? Tap the neck: ', h('b', null, name)));
  }
  frame = () => {
    const { song } = this;
    if (this.state !== 'run') return;
    this.raf = requestAnimationFrame(this.frame);
    const n = transport.counting;
    if (this.count.textContent !== (n ? String(n) : '')) this.count.textContent = n || '';
    if (this.hears) this.#listen();
    if (this.state !== 'run') return;
    if (!this.holding) this.#show(this.beat); else if (engine.now - this.stood > 5) this.skipBtn.classList.remove('ghost');       // offered to those who are stuck
    if (this.holding && this.hears && this.since && engine.now - this.since > 14) { this.since = 0; this.#tell(h('button', { type: 'button', class: 'chip small', onclick: () => openTuner({ then: () => new Guitar(song, { step: this.rung?.id, next: this.next }) }) }, icon('tune', 18), 'Is it in tune?')); }
    this.prog.style.width = 100 * this.beat / this.song.end + '%';
  };
  /** About 30 looks a second at what the microphone hears. */
  #listen() {
    const { run, check } = this;
    if (engine.now - this.last < 0.03) return;
    const f = mic.read();
    if (!f) return;
    this.last = f.t;
    const from = run.i, due = run.due(this.time(f.t));
    for (const e of run.list.slice(from, run.i)) if (e.state === 'miss') this.words.mark(e.i, 'miss');
    if (due !== this.due) { const last = due && run.list[run.list.indexOf(due) - 1]; this.due = due; check.expect(due && this.#sound(due), last ? this.#sound(last) : []); }
    const ok = check.hear(f.x, f.t);
    this.main.style.setProperty('--lv', Math.round(40 + 60 * Math.min(1, Math.sqrt((check.loud || 0) * 6))) + '%');
    if (ok) this.#got();
  }
  #sound(e) { const { root, quality } = this.shapes[e.i]; return soundsOf({ root: root + this.capo, quality }); }
  /** The chord is there, or the player goes on without it. */
  #got(tapped = false) {
    const { run, holding, fresh } = this, e = run?.next;
    if (this.state !== 'run' || !e) return;
    if (tapped && this.hears) run.skip(); else run.heard(this.time(), holding && !fresh && !this.free);        // the first one after a start cannot be late
    this.fresh = false; this.due = null; this.#clock(true); this.skipBtn.classList.add('ghost'); this.hinted?.();
    this.words.mark(e.i, e.state === 'skip' ? 'miss' : e.state);
    if (e.state !== 'skip') { this.name.classList.remove('good'); void this.name.offsetWidth; this.name.classList.add('good'); for (const s of strings(this.shapes[e.i].hold)) this.neck.shake(s); }
    if (!run.wait) return;
    this.#tell('');
    if (this.free) { clearTimeout(this.later); this.since = 0; this.later = setTimeout(() => (run.next ? this.#hold() : this.#done()), run.next ? 160 : 900); } else if (holding) this.#go(this.at); else transport.to = run.limit;
  }
  /** Somebody touched a chord or a word. */
  #jump(beat) {
    const was = this.running;
    this.#saveUnfinished(); this.reset(beat);
    if (was) this.start(); else hear(this.shapes[this.shown], this.capo);
  }

  /* --- the end of a run ------------------------------------------------------------------------------- */

  #record(r, whole) {
    const { song, opt } = this, rung = whole ? this.rung : null, seconds = this.seconds;
    this.seconds = 0;
    const got = recordPlay(store.state, { id: slot(song.id), title: song.title, kind: 'guitar', stage: rung?.id, steps: GUITAR_LADDER, hands: 'guitar', mode: opt.mode, score: r.score, notes: r.notes, clean: r.clean, bars: r.bars, seconds, whole });
    store.save();
    return { ...got, rung };
  }
  /** Leaving in the middle still counts as practice. */
  #saveUnfinished() {
    const { run } = this;
    if (this.state === 'run') { this.#clock(true); this.at = this.beat; }
    this.run = null;
    if (!run || run.done || run.list.filter(e => e.state === 'hit' || e.state === 'late').length < 6) return;
    this.#record({ ...run.result(), clean: false, bars: [] }, false);
  }
  #done() {
    const { song, opt, run, hears, whole, shapes } = this, bar = b => song.bars[barAt(song, b)].index;
    run?.due(Infinity);                                                      // whatever is still open has not come
    const r = run ? run.result(bar) : { notes: 0, bars: [] }, pair = hears && run ? hardest(run, shapes) : null;
    if (!hears) Object.assign(r, { score: null, clean: false });
    this.#clock(); const got = this.#record(r, whole);
    this.#halt(); this.state = 'idle'; this.run = null; this.#paint(); this.#tell(''); this.prog.style.width = '100%';
    if (!this.stage.isConnected) return;
    const next = got.passed && got.rung ? GUITAR_LADDER[GUITAR_LADDER.indexOf(got.rung) + 1] : null, step = s => () => { this.#apply(s); this.reset(0); if (s.mode !== 'perform') this.start(); }, actions = [];
    if (next && (opt.mode === 'listen' || !this.next)) actions.push([`Next: ${next.title}`, step(next)]);
    if (this.next) actions.push([this.next.label, () => this.next.run()]);
    if (pair && r.score < 90 && !this.next) { const two = pair.map(i => shapes[i]); actions.push([`Train ${two.map(c => c.name).join(' – ')}`, () => openChanges(two)]); }
    actions.push(['Again', step(opt)], ['Close', () => closeStage()]);
    actions[0][2] = 'primary';
    showResult({
      score: r.score, reward: got, actions, stats: !hears || run.wait ? [] : [r.late > 0 && [r.late, 'late'], r.missed > 0 && [r.missed, 'missed']].filter(Boolean),
      title: opt.mode === 'listen' ? 'Now you know it' : r.score === null ? 'Well played' : got.passed && got.ahead ? `${got.rung.title}: done` : r.score >= 90 ? 'Beautiful' : r.score >= 75 ? 'Well played' : r.score >= 50 ? 'Getting there' : 'A start',
      text: r.score === null ? null : r.clean ? (run.wait ? 'Every single chord.' : 'Every chord in time.') : got.previous !== null && r.score >= got.previous + 5 ? `${r.score - got.previous} points better than before.` : pair ? `Hardest change: ${shapes[pair[0]].name} to ${shapes[pair[1]].name}.` : null,
      onclose: () => this.reset(0),
    });
  }

  /* --- choices ------------------------------------------------------------------------------------------- */

  options() {
    if (this.running) this.pause();
    const { opt, song, free } = this, s = store.settings, box = h('div', { class: 'ask options' }), k = song.keys[0], percent = () => Math.round(opt.speed * 100) + '%', say = h('b', null, percent());
    const open = {};
    let anew = false;                                                        // other chords or another way of playing: a run cannot simply go on
    const again = fn => v => { this.#saveUnfinished(); anew = true; fn(v); draw(); }, setting = name => v => { store.set(name, v); draw(); };
    const mine = change => { store.state.guitar[song.id] = { ...store.state.guitar[song.id], ...change }; store.save(); this.#arrange(); }, key = n => again(() => mine({ down: mod(this.down - n + 6, 12) - 6, capo: this.capo }));
    const fold = (id, name, ...kids) => h('details', { class: 'more', open: open[id], ontoggle: e => { open[id] = e.target.open; } }, h('summary', null, name), ...kids);
    const band = () => !(free && opt.mode === 'wait') && toggle('Band', opt.band, v => { opt.band = v; }), ticks = () => !(free && opt.mode !== 'listen') && toggle('Metronome', opt.metronome, v => { opt.metronome = v; store.set('metronome', v); });
    const draw = () => refill(box,
      segmented([['listen', 'Listen'], ['wait', 'Wait for me'], ['perform', 'In time']], opt.mode, again(v => { opt.mode = v; }), 'Mode'),
      !(free && opt.mode === 'wait') && h('div', null, h('div', { class: 'label' }, 'Speed', say), h('input', { type: 'range', min: 40, max: 120, step: 5, value: String(opt.speed * 100), 'aria-label': 'Speed', oninput: e => { opt.speed = e.target.value / 100; say.textContent = percent(); anew = true; } })),
      opt.mode === 'perform' && h('div', null, band(), ticks()),
      fold('key', 'Key and capo',
        h('div', null, toggle('Easy chords', !(store.state.guitar[song.id]?.all ?? free), again(v => mine({ all: !v, down: null })))),
        label('Key', free ? null : keyName(keyBelow(k.sf, k.minor, this.down), k.minor)), h('div', { class: 'row' }, button('Lower', key(-1), { cls: 'grow' }), button(free ? 'As written' : 'Easiest', again(() => mine({ down: null, capo: null })), { cls: 'grow' }), button('Higher', key(1), { cls: 'grow' })),
        label('Capo'), segmented([0, 1, 2, 3, 4, 5, 6, 7].map(n => [n, n || 'No']), this.capo, again(capo => mine({ capo, down: this.down })), 'Capo')),
      fold('more', 'More', h('div', null,
        opt.mode !== 'listen' && toggle('Hear my guitar', s.hear, again(v => store.set('hear', v))),
        opt.mode !== 'listen' && s.hear && toggle('Headphones', s.headphones, setting('headphones')),
        !free && toggle('Tune', opt.tune, v => { opt.tune = v; }),
        opt.mode !== 'perform' && [band(), ticks()])));
    draw();
    modal(box, { title: 'Options', extra: themeButton(), tone: 'play', onclose: () => { if (anew) { this.#saveUnfinished(); this.reset(0); } else this.#paint(); } });
  }
}
