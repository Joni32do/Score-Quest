/* A song as guitar players read it: the words with the chords above them, or rows of bars. And the rules of playing along. */

const EPS = 1e-3;

/** The chord at a beat, as its place in `shapes`, or -1 before the first one. */
export function chordAt(shapes, beat) { let i = shapes.length - 1; while (i >= 0 && shapes[i].beat > beat + 0.02) i--; return i; }

/**
 * Lines of cells { beat, text, more, chord }: `more` means that the word goes on in the next cell, `chord` is a place in `shapes`.
 * A chord stands at the syllable with which it begins, or in a gap of its own.
 */
export function wordLines(notes, shapes) {
  const cells = notes.filter(n => n.syl?.trim()).map(n => ({ beat: n.beat, text: n.syl.trim().replace(/-$/, ''), more: /-\s*$/.test(n.syl) }));
  shapes.forEach((c, i) => {
    const to = Math.min(c.beat + 1.01, shapes[i + 1]?.beat ?? Infinity), k = cells.findIndex(w => w.beat >= c.beat - EPS), at = k < 0 ? cells.length : k;
    if (k >= 0 && cells[k].beat < to && cells[k].chord === undefined) cells[k].chord = i;
    else cells.splice(at, 0, { beat: c.beat, text: '', more: !!cells[at - 1]?.more, chord: i });
  });
  return breakLines(cells).map(cells => ({ cells }));
}
/** Where a line of verse ends: at a comma or a full stop if there is one near, never in the middle of a word. */
function breakLines(cells) {
  const words = [];
  for (const c of cells) { const last = words[words.length - 1]; if (last?.open) last.cells.push(c); else words.push({ cells: [c] }); words[words.length - 1].open = c.more; }
  const size = words.map(w => Math.max(w.cells.reduce((a, c) => a + c.text.length, 0), 4 * w.cells.filter(c => c.chord !== undefined).length) + 1), ends = words.map((w, i) => {
    const c = w.cells[w.cells.length - 1], next = words[i + 1]?.cells[0];
    return !next || /[.;:!?…]["”’]?$/.test(c.text) ? 0 : /,["”’]?$/.test(c.text) ? 0.25 : /^["“]?(?!I\b|I['’])[A-ZÄÖÜ]/.test(next.text) ? 0.45 : next.beat - c.beat > 1.9 ? 0.9 : 2;
  });
  const best = [{ cost: 0, from: 0 }];                                      // best[n]: the cheapest way to set the first n words
  for (let n = 1; n <= words.length; n++) for (let i = n - 1, long = 0, stops = 0; i >= 0 && n - i < 16; i--) {
    long += size[i]; if (i < n - 1 && !ends[i]) stops++;                    // a new sentence starts better on a new line
    const cost = best[i].cost + ends[n - 1] + 0.8 * stops + (long > 34 ? 1.5 + (long - 34) * 0.4 : long < 14 ? (14 - long) * 0.14 : Math.abs(long - 24) * 0.03);
    if (!best[n] || cost < best[n].cost) best[n] = { cost, from: i };
  }
  const lines = [];
  for (let n = words.length; n > 0; n = best[n].from) lines.unshift(words.slice(best[n].from, n).flatMap(w => w.cells));
  return lines;
}

/** For songs without words: rows of bars { beat, cells: [{ beat, chord, again }] }. `again`: the chord of the bar before goes on. */
export function barRows(song, shapes, per = 4) {
  const bars = song.bars.map(b => {
    const cells = shapes.flatMap((c, i) => (c.beat >= b.beat - EPS && c.beat < b.beat + b.len - EPS ? [{ beat: c.beat, chord: i }] : [])), before = chordAt(shapes, b.beat);
    if ((!cells.length || cells[0].beat > b.beat + EPS) && before >= 0) cells.unshift({ beat: b.beat, chord: before, again: true });
    return { beat: b.beat, end: b.beat + b.len, cells };
  }), rows = [];
  while (bars.length > 1 && !bars[0].cells.length) bars.shift();            // nothing to play yet
  for (let i = 0; i < bars.length; i += per) rows.push({ bars: bars.slice(i, i + per) });
  return rows;
}

/* --- playing along --------------------------------------------------------------------------- */

/**
 * Goes from chord to chord. `secs(beat)`: seconds at the speed of this run. With `wait` the music may go on only as far as `limit`
 * until the chord has been heard; otherwise every chord has its time, and then it is over. `early`: seconds before its beat at which
 * a chord may come.
 */
export class ChordRun {
  constructor(shapes, secs, { from = 0, to = Infinity, wait = false, beatLen = 0.6, early = 0.4 } = {}) {
    this.wait = wait; this.to = to; this.early = early; this.i = 0;
    const same = (a, b) => a && a.root === b.root && a.quality === b.quality && a.bass === b.bass, runs = [];
    shapes.forEach((c, i) => { if (same(shapes[i - 1], c)) runs[runs.length - 1].stop = c.beat + c.dur; else runs.push({ i, beat: c.beat, stop: c.beat + c.dur }); });      // the same chord again needs no change
    this.list = runs.flatMap(c => {
      const beat = Math.max(c.beat, from), stop = Math.min(c.stop, to);
      if (stop - beat < EPS) return [];
      const t = secs(beat), end = secs(stop), grace = beat <= from + EPS ? 0 : Math.min(Math.max(beatLen, 0.7), 0.55 * (end - t));
      return [{ i: c.i, beat, stop, t, end, gate: beat + (stop - beat) * grace / (end - t), state: end - t < 0.75 ? 'quick' : null }];       // too quick to be heard one by one
    });
    this.#skip();
  }
  #skip() { while (this.list[this.i]?.state) this.i++; }
  /** The chord that should come next, or null. */
  get next() { return this.list[this.i] || null; }
  get done() { return this.i >= this.list.length; }
  /** How far the music may play, in beats. */
  get limit() { return !this.wait || !this.next ? this.to : Math.min(this.to, this.next.gate); }
  /** The chord to listen for at the moment `t`, or null. */
  due(t) {
    if (!this.wait) { while (this.next && t > this.next.end + 0.15) { this.next.state = 'miss'; this.i++; this.#skip(); } }
    return this.next && t >= this.next.t - this.early ? this.next : null;
  }
  /** It was heard at `t`. `stopped`: the music had to wait for it. Returns the entry. */
  heard(t, stopped = false) { const n = this.next; if (!n) return null; n.state = stopped || (!this.wait && t > n.t + 1.1) ? 'late' : 'hit'; n.at = t; this.i++; this.#skip(); return n; }
  /** Going on without it. */
  skip() { const n = this.next; if (n) { n.state = 'skip'; this.i++; this.#skip(); } return n; }
  /** Share of the chords that were played. In time, one that was late counts little more than half. `barOf(beat)` gives the printed number. */
  result(barOf = () => 0) {
    const all = this.list.filter(e => e.state !== 'quick'), bars = new Map(), worth = { hit: 1, late: this.wait ? 1 : 0.6 };
    for (const e of all) { const b = barOf(e.beat), x = bars.get(b) || { i: b, n: 0, miss: 0 }; x.n++; x.miss += 1 - (worth[e.state] || 0); bars.set(b, x); }
    const hit = all.filter(e => e.state === 'hit').length, late = all.filter(e => e.state === 'late').length;
    return { score: all.length ? Math.round(100 * (hit + worth.late * late) / all.length) : 0, notes: all.length, hit, late, missed: all.length - hit - late, clean: all.length > 0 && hit === all.length, bars: [...bars.values()] };
  }
}

/** The change that went wrong most often, as [from, to] in `shapes`, or null. */
export function hardest(run, shapes) {
  const count = new Map(), name = i => shapes[i].name;
  run.list.forEach((e, k) => { const was = run.list[k - 1]; if (!was || !['late', 'miss', 'skip'].includes(e.state)) return; const key = name(was.i) + ' ' + name(e.i), x = count.get(key) || { n: 0, pair: [was.i, e.i] }; x.n += e.state === 'late' ? 1 : 1.5; count.set(key, x); });
  const [top] = [...count.values()].sort((a, b) => b.n - a.n);
  return top ? top.pair : null;
}
