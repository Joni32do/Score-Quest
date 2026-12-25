/* Sheet music on a canvas: systems that wrap like text, drawn only where they are visible.
   A song for the guitar gets six lines with the numbers of the frets instead, and the rhythm below them. */

import { chordName, clamp } from '../core/theory.js';
import { keyAt, barAt, activeAt } from '../core/song.js';
import { notateStaff, CLEFS } from '../core/notation.js';
import { skin } from './theme.js';

const INK = '#23201b', FAINT = '#a59d8d';
const SMALL = 0.68;                                                       // size of grace notes
const GAP = 1.35, STEM = [0.7, 3.1];                                      // tabs: from string to string, and where the stems below begin and end
export const NOTE_COLORS = { now: '#0277bd', hit: '#2e7d32', miss: '#c62828', wait: '#0277bd', late: '#8d6e00' };
const MUSIC = 'ScoreMusic', SERIF = '"Times New Roman", Times, serif', SANS = '-apple-system, system-ui, "Segoe UI", Roboto, sans-serif';
const ACC = { 2: ['\u{1D12A}', 0.52, 1], 1: ['♯', 0.715, 0.86], 0: ['♮', 0.385, 0.95], '-1': ['♭', 0.45, 1], '-2': ['\u{1D12B}', 0.35, 1] };   // glyph, height of its centre, size
const SHARP_AT = [38, 35, 39, 36, 33, 37, 34], FLAT_AT = [34, 37, 33, 36, 32, 35, 31];

let fontReady = null;
const loadMusicFont = () => (fontReady ||= document.fonts ? Promise.all([document.fonts.load(`40px ${MUSIC}`, '\u{1D11E}'), document.fonts.load(`40px ${MUSIC}`, '♯')]).catch(() => {}) : Promise.resolve());

export class Sheet {
  /** `el` is a scrollable container. Options: onTap({ bar, beat }), zoom, lyrics, chords, names. */
  constructor(el, opts = {}) {
    this.el = el; this.opts = { zoom: 1, lyrics: true, chords: true, names: false, ...opts };
    el.classList.add('sheet');
    el.innerHTML = '<canvas></canvas><div class="sheet-space"></div>';
    this.canvas = el.firstChild; this.space = el.lastChild; this.ctx = this.canvas.getContext('2d');
    this.states = new Map(); this.cache = new Map(); this.song = null; this.beat = null; this.range = null;
    el.addEventListener('scroll', () => this.draw(), { passive: true });
    el.addEventListener('pointerdown', () => { this.touched = performance.now(); this.glide = null; }, { passive: true });
    this.canvas.addEventListener('click', e => {
      if (!this.opts.onTap || !this.systems) return;
      const r = this.canvas.getBoundingClientRect(), hit = this.at(e.clientX - r.left, e.clientY - r.top + el.scrollTop);
      if (hit) this.opts.onTap(hit);
    });
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(el);
    this.look = () => this.draw(); addEventListener('theme', this.look);
    // Clefs need the music font. If it takes long, the notes come first.
    const show = () => { this.ready = true; this.cache.clear(); this.draw(); }, late = setTimeout(show, 1200);
    loadMusicFont().then(() => { clearTimeout(late); show(); });
  }
  destroy() { this.gone = true; this.watch.disconnect(); removeEventListener('theme', this.look); cancelAnimationFrame(this.raf); this.glide = this.song = this.systems = null; this.cache.clear(); this.canvas.width = this.canvas.height = 0; }

  setSong(song, { roles = ['rh', 'lh'], chords = null } = {}) {
    this.song = song; this.states.clear(); this.beat = null; this.range = null;
    const parts = song.parts.filter(p => roles.includes(p.role)), use = parts.length ? parts : song.parts.filter(p => p.role !== 'drums').slice(0, 1);
    use.sort((a, b) => (a.role === 'lh') - (b.role === 'lh'));
    // The strings of a guitar, on request with the notes above them. A capo would make the two disagree.
    if (song.tab) this.staves = [...(this.opts.both && !song.capo ? ['guitar'] : []), 'tab'].map((clef, index) => ({ role: 'rh', clef, tab: clef === 'tab', bars: notateStaff(song, use[0].notes), index }));
    else this.staves = use.slice(0, 2).map((p, i) => {
      const mean = p.notes.reduce((a, n) => a + n.midi, 0) / p.notes.length;
      return { role: p.role, clef: (p.role === 'lh' ? mean > 65 : mean > 54) ? 'treble' : 'bass', bars: notateStaff(song, p.notes), index: i };
    });
    this.chords = chords || song.chords || [];
    this.hasLyrics = this.opts.lyrics && use.some(p => p.notes.some(n => n.syl));
    this.width = 0;
    this.resize();
  }

  resize() {
    if (!this.song) return;
    const w = this.el.clientWidth, h = this.el.clientHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    if (!w || !h) return;
    if (w === this.width && h === this.height && dpr === this.dpr) return;
    const rewrap = w !== this.width || dpr !== this.dpr;
    this.width = w; this.height = h; this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    if (rewrap) { this.cache.clear(); this.#layout(); }
    this.space.style.height = Math.max(0, this.total - h) + 'px';
    if (this.beat !== null) this.follow(this.beat, true);
    this.draw();
  }
  zoom(z) { this.opts.zoom = z; this.width = 0; this.resize(); }
  /** How high a staff is from its first line to its last. */
  #tall(s) { return (s.tab ? 5 * GAP : 4) * this.G; }

  /* --- layout ------------------------------------------------------------------- */

  #layout() {
    const { song, staves, ctx } = this, W = this.width, compact = this.height < 330;
    const G = this.G = clamp(W / (W < 500 ? 47 : 74), 7.4, 10.5) * this.opts.zoom * (compact ? 0.92 : 1);
    const last = song.bars.length - 1;
    ctx.font = `${1.75 * G}px ${SANS}`;
    const bars = song.bars.map((bar, bi) => {
      const cols = new Map(), col = beat => { const k = Math.round(beat * 96); if (!cols.has(k)) cols.set(k, { beat, left: 0, right: 0, text: 0, chord: 0 }); return cols.get(k); };
      for (const s of staves) for (const e of s.bars[bi].elems) {
        const c = col(e.beat);
        if (e.whole) { c.right = Math.max(c.right, 2 * G); continue; }
        if (s.tab) {
          const wide = Math.max(1, ...e.notes.map(n => String(n.src.fret).length + (n.tieIn ? 1 : 0))) * 0.5 * G;
          c.left = Math.max(c.left, wide + (e.small?.length || 0) * 1.5 * G); c.right = Math.max(c.right, wide + 0.25 * G);
        } else {
          const accs = e.notes.filter(n => n.acc !== null).length;
          e.accCols = accs ? accColumns(e.notes) : 0;
          c.left = Math.max(c.left, e.accCols * 1.05 * G + (accs ? 0.25 * G : 0) + (e.small?.length ? 0.5 * G + e.small.reduce((a, n) => a + this.#room(n), 0) : 0));
          const second = e.notes.some((n, i) => i && n.dia - e.notes[i - 1].dia === 1);
          c.right = Math.max(c.right, 0.62 * G + (second ? 1.1 * G : 0) + (e.dots ? 0.85 * G : 0) + (!e.group && e.base <= 0.5 && !e.rest ? 0.7 * G : 0));
        }
        if (this.hasLyrics) for (const n of e.notes) if (n.src.syl && !n.tieIn) c.text = Math.max(c.text, ctx.measureText(n.src.syl.trim()).width / 2 + 0.42 * G);
      }
      if (this.opts.chords) {
        ctx.save(); ctx.font = `600 ${1.75 * G}px ${SANS}`;
        for (const c of this.chords) if (c.beat >= bar.beat - 0.01 && c.beat < bar.beat + bar.len - 0.01) { const k = keyAt(song, c.beat); c.label = c.name || chordName(c, k.sf, k.minor); col(c.beat).chord = ctx.measureText(c.label).width + 1.1 * G; }
        ctx.restore();
      }
      const list = [...cols.values()].sort((a, b) => a.beat - b.beat);
      let x = 0, textEnd = -Infinity, chordEnd = -Infinity;
      list.forEach((c, i) => {
        const prev = list[i - 1];
        if (!prev) x = Math.max(c.left, c.text - 0.6 * G) + 0.62 * G;
        else {
          const ideal = G * (1.15 + 2.15 * Math.sqrt(c.beat - prev.beat));
          x = Math.max(x + ideal, x + prev.right + c.left + 0.75 * G);
          if (c.text) x = Math.max(x, textEnd + c.text);
          if (c.chord) x = Math.max(x, chordEnd);
        }
        if (c.text) textEnd = x + c.text;
        if (c.chord) chordEnd = x + c.chord;
        c.x = x;
      });
      const end = list[list.length - 1], tail = G * (0.6 + 1.5 * Math.sqrt(bar.beat + bar.len - end.beat));
      const width = Math.max(x + Math.max(tail, end.right + 0.5 * G, end.text), chordEnd - 0.4 * G) + 0.6 * G;
      return { bi, list, width, lead: 0.9 * G };
    });

    // Break into systems, then stretch each one to the full width.
    this.systems = [];
    const margin = Math.max(8, 1.1 * G), brace = staves.length > 1 ? 0.9 * G : 0;
    let y = 0.8 * G;
    for (let i = 0; i <= last;) {
      const key = keyAt(song, song.bars[i].beat), first = i === 0, head = this.#headWidth(key, first), room = W - 2 * margin - brace - head;
      let sum = 0, j = i;
      while (j <= last) {
        const change = j > i ? this.#changeWidth(j) : 0, w = bars[j].width + bars[j].lead + change;
        // Squeeze a little rather than wrap, and never leave an upbeat alone on its line.
        const slack = i === 0 && j === 1 && song.pickup ? 1.45 : this.hasLyrics ? 1.03 : 1.08;
        if (j > i && sum + w > room * slack) break;
        sum += w; j++;
      }
      const fixed = bars.slice(i, j).reduce((a, b, k) => a + b.lead + (k ? this.#changeWidth(b.bi) : 0), 0);
      const k = (room - fixed) / (sum - fixed), stretch = j > last ? Math.min(k, 1.45) : k;
      const sys = { index: this.systems.length, from: i, to: j, y, x0: margin + brace, bars: [] };
      let x = margin + brace + head;
      for (let b = i; b < j; b++) {
        const change = b > i ? this.#changeWidth(b) : 0, x0 = x + change + bars[b].lead;
        sys.bars.push({ bi: b, x, change, xs: new Map(bars[b].list.map(c => [Math.round(c.beat * 96), x0 + c.x * stretch])), list: bars[b].list.map(c => [c.beat, x0 + c.x * stretch]), x1: x0 + bars[b].width * stretch });
        x = x0 + bars[b].width * stretch;
      }
      sys.right = x; sys.key = key; sys.first = first;
      this.#verticals(sys);
      this.systems.push(sys);
      y += sys.height;
      i = j;
    }
    this.total = y + 1.5 * G;
    this.where = new Map();
    for (const s of this.systems) for (const b of s.bars) b.sys = s;
  }
  /** Room for a grace note and its sign. */
  #room(n) { return (n.acc !== null ? 1.95 : 1.2) * this.G; }
  #headWidth(key, first) { const G = this.G; return this.staves[0].tab ? (first ? 5.2 : 3) * G : (key.sf ? 3.95 : 3.6) * G + Math.abs(key.sf) * 0.95 * G + (key.sf ? 0.4 * G : 0) + (first ? 2.4 * G : 0); }
  /** Extra room at a barline where key or metre change. */
  #changeWidth(bi) {
    const { song, G } = this, b = song.bars[bi], p = song.bars[bi - 1], k = keyAt(song, b.beat), was = keyAt(song, p.beat);
    return (k.sf !== was.sf && !this.staves[0].tab ? (Math.max(Math.abs(k.sf), Math.abs(was.sf)) * 0.95 + 0.8) * G : 0) + (p.index && (b.num !== p.num || b.den !== p.den) ? 2.3 * G : 0);
  }

  /** Staff positions of a system, from the highest and lowest notes in it. */
  #verticals(sys) {
    const { G, staves } = this;
    let y = 0;
    sys.tops = []; sys.lyricY = null;
    staves.forEach((s, i) => {
      if (s.tab) {
        const above = i ? 1.9 : 1.2, three = s.bars.slice(sys.from, sys.to).some(b => b.tuplets.length);
        y += (i ? above : (this.opts.chords && this.chords.length ? 2.5 : 0.6) + above) * G; sys.tops.push(y);
        if (!i) sys.chordY = y - (above + 0.75) * G;
        y += this.#tall(s) + (STEM[1] + (three ? 1.5 : 0.3)) * G;
        if (!i && this.hasLyrics) { sys.lyricY = y + 1.55 * G; y += 2.1 * G; }
        return;
      }
      const clef = CLEFS[s.clef];
      let hi = clef.top, lo = clef.top - 8, up = 0, down = 0;
      for (let b = sys.from; b < sys.to; b++) for (const e of s.bars[b].elems) if (e.notes.length) {
        const a = e.notes[0].dia, z = e.notes[e.notes.length - 1].dia, stemUp = this.#stemUp(e, clef);
        hi = Math.max(hi, z); lo = Math.min(lo, a);
        for (const n of e.small) { hi = Math.max(hi, n.dia); lo = Math.min(lo, n.dia); up = Math.max(up, n.dia + 5 - clef.top); }
        if (e.base < 4) { if (stemUp) up = Math.max(up, z + 7 - clef.top); else down = Math.max(down, clef.top - 8 - (a - 7)); }
        if (s.bars[b].tuplets.length) up = Math.max(up, 3);
      }
      const above = Math.max((hi - clef.top) / 2 + 0.7, up / 2 + 0.3, i ? 0 : 1.2), below = Math.max((clef.top - 8 - lo) / 2 + 0.7, down / 2 + 0.3, 0.6);
      if (i === 0) y += (this.opts.chords && this.chords.length ? 2.5 : 0.6) * G + above * G;
      else y += Math.max(above, 1.6) * G;
      sys.tops.push(y);
      if (i === 0) sys.chordY = y - above * G - 0.75 * G;
      y += 4 * G + below * G;
      if (i === 0 && this.hasLyrics) { sys.lyricY = y + 1.55 * G; y += 2.5 * G; }
    });
    sys.height = y + 1.4 * G;
  }
  #stemUp(e, clef) {
    if (e.up !== undefined) return e.up;
    const list = e.group || [e];
    let far = 0;
    for (const x of list) for (const n of x.notes) { const d = n.dia - clef.mid; if (Math.abs(d) > Math.abs(far)) far = d; }
    const up = far < 0;
    for (const x of list) x.up = up;
    return up;
  }

  /* --- drawing --------------------------------------------------------------------- */

  xOf(sysBar, beat) {
    const { list, x1 } = sysBar;
    let i = 0;
    while (i + 1 < list.length && list[i + 1][0] <= beat + 1e-4) i++;
    const [b0, xa] = list[i], next = list[i + 1], bar = this.song.bars[sysBar.bi], b1 = next ? next[0] : bar.beat + bar.len, xb = next ? next[1] : x1;
    return beat <= b0 ? xa : xa + (xb - xa) * clamp((beat - b0) / (b1 - b0), 0, 1);
  }
  systemOf(beat) { const bi = barAt(this.song, beat); return this.systems.find(s => bi >= s.from && bi < s.to); }
  at(x, y) {
    const s = this.systems.find(s => y >= s.y && y < s.y + s.height);
    if (!s) return null;
    const b = s.bars.find(b => x < b.x1) || s.bars[s.bars.length - 1], near = b.list.reduce((a, c) => (Math.abs(c[1] - x) < Math.abs(a[1] - x) ? c : a));
    return { bar: b.bi, beat: near[0] };
  }

  /** The static ink of one system, rendered once. */
  #ink(sys) {
    let c = this.cache.get(sys.index);
    if (c) { this.cache.delete(sys.index); this.cache.set(sys.index, c); return c; }
    c = document.createElement('canvas');
    c.width = this.canvas.width; c.height = Math.ceil(sys.height * this.dpr);
    const g = c.getContext('2d');
    g.scale(this.dpr, this.dpr);
    this.#drawSystem(g, sys);
    this.cache.set(sys.index, c);
    if (this.cache.size > Math.max(9, 2 * this.shown)) { const old = this.cache.keys().next().value; this.cache.get(old).width = 0; this.cache.delete(old); }
    return c;
  }

  draw() { if (!this.raf && !this.gone) this.raf = requestAnimationFrame(() => { this.raf = 0; this.#paint(); }); }
  #paint() {
    if (!this.systems) return;
    const { ctx, dpr, G } = this, top = this.el.scrollTop, seen = this.systems.filter(s => s.y + s.height >= top && s.y <= top + this.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = skin().paper; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.ready) return;
    this.shown = seen.length;
    for (const s of seen) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, (s.y - top) * dpr);
      if (this.range) for (const b of s.bars) if (b.bi >= this.range[0] && b.bi <= this.range[1]) { ctx.fillStyle = 'rgba(255,183,77,.22)'; ctx.fillRect(b.x, s.tops[0] - G, b.x1 - b.x, s.tops[s.tops.length - 1] + this.#tall(this.staves.at(-1)) + 2 * G - s.tops[0]); }
      if (this.beat !== null) {
        const sb = s.bars.find(b => b.bi === barAt(this.song, this.beat));
        if (sb && this.beat < this.song.end) { const x = this.xOf(sb, this.beat); ctx.fillStyle = 'rgba(79,195,247,.28)'; round(ctx, x - 0.95 * G, s.tops[0] - 1.4 * G, 1.9 * G, s.tops[s.tops.length - 1] + this.#tall(this.staves.at(-1)) + 2.8 * G - s.tops[0], 0.6 * G); ctx.fill(); }
      }
      const ink = this.#ink(s);
      ctx.setTransform(1, 0, 0, 1, 0, Math.round((s.y - top) * dpr));
      ctx.drawImage(ink, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, (s.y - top) * dpr);
      this.#states(ctx, s);
    }
  }
  /** Coloured heads on top of the ink. */
  #states(g, sys) {
    if (!this.states.size) return;
    this.staves.forEach((s, si) => {
      const clef = CLEFS[s.clef], top = sys.tops[si], numbers = [];
      for (const b of sys.bars) for (const e of s.bars[b.bi].elems) for (const n of [...(e.small || []), ...e.notes]) {
        const st = this.states.get(n.src);
        if (!st) continue;
        if (s.tab) {
          if (n.tieIn) continue;
          const x = b.xs.get(Math.round(e.beat * 96)) + (n.dx || 0), y = this.#lineY(top, n.src.string), k = n.src.small ? SMALL : 1;
          g.fillStyle = NOTE_COLORS[st]; g.beginPath(); g.arc(x, y, (n.src.fret > 9 ? 1.2 : 1) * k * this.G, 0, 7); g.fill();
          numbers.push([n, x, y]);                                      // on top of all discs, for they touch in a chord
          continue;
        }
        const x = b.xs.get(Math.round(e.beat * 96)) + (n.dx || 0), y = top + (clef.top - n.dia) * this.G / 2;
        if (st === 'now' || st === 'wait') { g.fillStyle = 'rgba(2,119,189,.16)'; g.beginPath(); g.arc(x, y, this.G * 1.25, 0, 7); g.fill(); }
        this.#head(g, x, y, n.src.small ? 0.5 : e.base, NOTE_COLORS[st], n);
      }
      for (const [n, x, y] of numbers) this.#number(g, n, x, y, '#fff');
    });
  }
  mark(note, state) { if (state) this.states.set(note, state); else this.states.delete(note); this.draw(); }
  clearMarks() { this.states.clear(); this.draw(); }
  /** Where a moment of the music is on the screen: { x, y, width, height }. Null if it cannot be seen. */
  spot(beat) {
    const s = this.systems && this.systemOf(beat), x = s?.bars.map(b => b.xs.get(Math.round(beat * 96))).find(v => v !== undefined), r = this.el.getBoundingClientRect();
    if (x === undefined) return null;
    const y = r.y + s.y + s.tops[0] - this.el.scrollTop, height = s.tops.at(-1) - s.tops[0] + this.#tall(this.staves.at(-1));
    return y < r.y || y + height > r.bottom ? null : { x: r.x + x - 8, y, width: 16, height };
  }
  setRange(r) { this.range = r; this.draw(); }

  /** Move the playhead and keep its system in view. */
  setBeat(beat, follow = true) { this.beat = beat; if (follow) this.follow(beat); this.draw(); }
  follow(beat, jump = false) {
    if (!this.systems || beat === null) return;
    if (!jump && performance.now() - (this.touched || -1e9) < 3000) return;      // the reader is scrolling
    const s = this.systemOf(Math.min(beat, this.song.end - 0.01));
    if (!s) return;
    const next = this.systems[s.index + 1], fits = next && s.height + next.height <= this.height;
    const target = clamp(s.y - (fits || s.height > this.height ? 0 : (this.height - s.height) / 2), 0, Math.max(0, this.total - this.height));
    if (this.target === target && (this.glide || Math.abs(this.el.scrollTop - target) < 2)) return;
    this.target = target;
    if (jump) { this.glide = null; this.el.scrollTop = target; return; }
    const from = this.el.scrollTop, t0 = performance.now(), dur = 380, id = this.glide = {};
    const step = now => {
      if (this.glide !== id) return;
      const k = clamp((now - t0) / dur, 0, 1);
      this.el.scrollTop = from + (target - from) * (1 - (1 - k) ** 3);
      if (k < 1) requestAnimationFrame(step); else this.glide = null;
    };
    requestAnimationFrame(step);
  }

  #drawSystem(g, sys) {
    const { G, staves, song } = this, lw = Math.max(0.7, G * 0.11), last = sys.to === song.bars.length;
    const yTop = sys.tops[0], yEnd = sys.tops[sys.tops.length - 1] + this.#tall(staves.at(-1));
    g.lineCap = 'butt';
    if (staves.length > 1) {
      // brace
      g.save(); g.fillStyle = INK; g.translate(sys.x0 - 0.35 * G, yEnd); g.scale(0.5, 1); g.font = `${yEnd - yTop}px ${MUSIC}`; g.textAlign = 'right'; g.fillText('\u{1D114}', 0, 0); g.restore();
    }
    g.strokeStyle = INK; g.lineWidth = lw * 1.2; line(g, sys.x0, yTop, sys.x0, yEnd);
    g.fillStyle = '#8a8272'; g.font = `${1.25 * G}px ${SANS}`; g.textAlign = 'left';
    if (sys.from > 0 && song.bars[sys.from].index > 1) g.fillText(song.bars[sys.from].index, sys.x0, yTop - 0.9 * G);

    staves.forEach((s, si) => {
      if (s.tab) return this.#drawTab(g, sys, s, sys.tops[si], lw);
      const top = sys.tops[si], clef = CLEFS[s.clef];
      g.strokeStyle = '#5b554a'; g.lineWidth = lw;
      for (let i = 0; i < 5; i++) line(g, sys.x0, top + i * G, sys.right, top + i * G);
      g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.font = `${4 * G}px ${MUSIC}`; g.fillText(clef.glyph, sys.x0 + 0.5 * G, top + 4 * G);
      if (clef.low) { g.font = `italic bold ${1.5 * G}px ${SERIF}`; g.textAlign = 'center'; g.fillText('8', sys.x0 + 1.75 * G, top + 7 * G); g.textAlign = 'left'; }
      this.#keySignature(g, sys.key.sf, sys.x0 + 4.1 * G, top, clef);
      if (sys.first) this.#timeSignature(g, activeAt(song.times, 0), sys.x0 + 4.75 * G + Math.abs(sys.key.sf) * 0.95 * G + (sys.key.sf ? 0.7 * G : 0), top);
      for (const b of sys.bars) {
        if (b.change) {
          const cur = keyAt(song, song.bars[b.bi].beat), was = keyAt(song, song.bars[b.bi - 1].beat);
          let x = b.x + 0.7 * G;
          if (cur.sf !== was.sf) { this.#keySignature(g, cur.sf, x, top, clef, was.sf); x += (Math.max(Math.abs(cur.sf), Math.abs(was.sf)) * 0.95 + 0.5) * G; }
          const p = song.bars[b.bi - 1], q = song.bars[b.bi];
          if (p.index && (p.num !== q.num || p.den !== q.den)) this.#timeSignature(g, q, x + 0.9 * G, top);
        }
        this.#drawBar(g, s, sys, b, top, clef);
      }
    });
    g.strokeStyle = INK;
    for (const b of sys.bars) { g.lineWidth = lw * 1.3; if (!(last && b.bi === song.bars.length - 1)) line(g, b.x1, yTop, b.x1, yEnd); }
    if (last) { g.lineWidth = lw * 1.3; line(g, sys.right - 0.75 * G, yTop, sys.right - 0.75 * G, yEnd); g.lineWidth = 0.45 * G; line(g, sys.right - 0.22 * G, yTop, sys.right - 0.22 * G, yEnd); }

    if (this.opts.chords) {
      g.fillStyle = '#8a4b00'; g.font = `600 ${1.75 * G}px ${SANS}`; g.textAlign = 'left';
      let said = null;                                                 // a repeated chord is named once per line
      for (const c of this.chords) { const b = sys.bars.find(b => { const q = song.bars[b.bi]; return c.beat >= q.beat - 0.01 && c.beat < q.beat + q.len - 0.01; }); if (b && c.label !== said) { g.fillText(c.label, this.xOf(b, c.beat) - 0.6 * G, sys.chordY); said = c.label; } }
    }
  }

  #keySignature(g, sf, x, top, clef, was = 0) {
    const { G } = this, shift = clef === CLEFS.bass ? 14 : clef.low ? 7 : 0, one = (at, i, acc) => this.#acc(g, acc, x + (i + 0.45) * 0.95 * G, top + (clef.top - (at - shift)) * G / 2);
    if (sf === 0 && was) { for (let i = 0; i < Math.abs(was); i++) one((was > 0 ? SHARP_AT : FLAT_AT)[i], i, 0); return; }
    for (let i = 0; i < Math.abs(sf); i++) one((sf > 0 ? SHARP_AT : FLAT_AT)[i], i, Math.sign(sf));
  }

  /* --- six lines for the guitar ------------------------------------------------------------ */

  /** The high E is on top. */
  #lineY(top, string) { return top + (5 - string) * GAP * this.G; }
  #number(g, n, x, y, color) {
    const { G } = this, size = (n.src.small ? 1.25 : 1.72) * G;
    g.fillStyle = color; g.font = `700 ${size}px ${SANS}`; g.textAlign = 'center'; g.fillText(n.tieIn ? `(${n.src.fret})` : n.src.fret, x, y + 0.36 * size); g.textAlign = 'left';
  }
  #drawTab(g, sys, s, top, lw) {
    const { G, song } = this, holes = Array.from({ length: 6 }, () => []), foot = top + this.#tall(s), from = foot + STEM[0] * G, tip = foot + STEM[1] * G, numbers = [];
    // Around the numbers the strings leave a gap, so that the light behind the page shines through evenly.
    for (const b of sys.bars) for (const e of s.bars[b.bi].elems) {
      const x = b.xs.get(Math.round(e.beat * 96));
      (e.small || []).forEach((n, i, all) => { n.dx = -(all.length - i) * 1.5 * G; });
      for (const n of [...(e.small || []), ...e.notes]) { const half = (0.42 + 0.46 * (String(n.src.fret).length + (n.tieIn ? 1 : 0))) * G * (n.src.small ? SMALL : 1), at = x + (n.dx || 0); holes[n.src.string].push([at - half, at + half]); numbers.push([n, at]); }
    }
    g.strokeStyle = '#8a8272'; g.lineWidth = lw;
    holes.forEach((list, string) => { const y = this.#lineY(top, string); let x = sys.x0; for (const [a, z] of list.sort((p, q) => p[0] - q[0])) { if (a > x) line(g, x, y, a, y); x = Math.max(x, z); } line(g, x, y, sys.right, y); });
    g.fillStyle = INK; g.font = `700 ${1.75 * G}px ${SANS}`; g.textAlign = 'center';
    [...'TAB'].forEach((c, i) => g.fillText(c, sys.x0 + 1.35 * G, top + (2.5 + (i - 1) * 1.36) * GAP * G + 0.63 * G)); g.textAlign = 'left';
    const middle = top + (this.#tall(s) - 4 * G) / 2;
    if (sys.first) this.#timeSignature(g, activeAt(song.times, 0), sys.x0 + 3.9 * G, middle);
    for (const [n, x] of numbers) this.#number(g, n, x, this.#lineY(top, n.src.string), n.tieIn ? FAINT : INK);
    for (const b of sys.bars) {
      const { elems, groups, tuplets } = s.bars[b.bi], xOf = e => b.xs.get(Math.round(e.beat * 96)), p = song.bars[b.bi - 1], q = song.bars[b.bi], stem = Math.max(0.8, G * 0.135);
      if (b.change && p?.index && (p.num !== q.num || p.den !== q.den)) this.#timeSignature(g, q, b.x + b.change - 0.9 * G, middle);
      g.fillStyle = g.strokeStyle = '#4b463c';
      for (const e of elems) {
        const x = xOf(e);
        if (e.rest) { this.#rest(g, e, e.whole ? (b.x + b.x1) / 2 + b.change / 2 : x, middle); continue; }
        if (e.base < 4) { g.lineWidth = stem; line(g, x, e.base >= 2 ? (from + tip) / 2 : from, x, tip); }            // a half note has half a stem
        if (e.dots) { g.beginPath(); g.arc(x + 0.62 * G, tip - 0.35 * G - (e.base <= 0.5 ? 1.1 * G : 0), 0.2 * G, 0, 7); g.fill(); }
        if (e.base <= 0.5 && !e.group) for (let f = 0; f < Math.round(-Math.log2(e.base)); f++) this.#flag(g, x, tip - f * 0.8 * G, false);
      }
      for (const grp of groups) this.#beams(g, grp, grp.map(xOf), (a, z, l) => g.fillRect(a, tip - (l * 0.78 + 0.5) * G, z - a, 0.5 * G), stem / 2);
      for (const t of tuplets) if (t.elems.length > 1) { g.font = `italic bold ${1.4 * G}px ${SERIF}`; g.textAlign = 'center'; g.fillText('3', (xOf(t.elems[0]) + xOf(t.elems.at(-1))) / 2, tip + 1.25 * G); g.textAlign = 'left'; }
      if (sys.lyricY !== null && !s.index) { g.fillStyle = '#4b463c'; g.font = `${1.75 * G}px ${SANS}`; g.textAlign = 'center'; for (const e of elems) for (const n of e.notes) if (n.src.syl && !n.tieIn) g.fillText(n.src.syl.trim(), xOf(e), sys.lyricY); g.textAlign = 'left'; }
    }
  }

  #timeSignature(g, t, x, top) {
    const { G } = this;
    g.font = `bold ${2.75 * G}px ${SERIF}`; g.textAlign = 'center';
    g.fillText(t.num, x, top + 1.93 * G); g.fillText(t.den, x, top + 3.93 * G);
    g.textAlign = 'left';
  }
  #acc(g, a, x, y, k = 1) {
    const [ch, mid, full] = ACC[a], { G } = this, size = full * k;
    g.font = `${4 * G * size}px ${MUSIC}`; g.textAlign = 'center'; g.fillText(ch, x, y + mid * size * G); g.textAlign = 'left';
  }

  #drawBar(g, staff, sys, b, top, clef) {
    const { G } = this, { elems, groups, tuplets } = staff.bars[b.bi], yOf = dia => top + (clef.top - dia) * G / 2, xOf = e => b.xs.get(Math.round(e.beat * 96));
    const lw = Math.max(0.7, G * 0.11), bottom = clef.top - 8;
    g.fillStyle = INK; g.strokeStyle = INK;
    for (const e of elems) {
      const x = xOf(e);
      if (e.rest) { this.#rest(g, e, e.whole ? (b.x + b.x1) / 2 + b.change / 2 : x, top); continue; }
      const up = this.#stemUp(e, clef);
      this.#place(e, up);
      const ledgers = (dia, x, w) => {
        g.lineWidth = lw * 1.15; g.strokeStyle = INK;
        for (let d = clef.top + 2; d <= dia; d += 2) line(g, x - w, yOf(d), x + w, yOf(d));
        for (let d = bottom - 2; d >= dia; d -= 2) line(g, x - w, yOf(d), x + w, yOf(d));
        g.fillStyle = INK;
      };
      for (const n of e.small) ledgers(n.dia, x + n.dx, 0.72 * G);
      if (e.small.length) this.#graces(g, e.small, x, yOf);
      for (const n of e.notes) {
        const y = yOf(n.dia), hx = x + (n.dx || 0);
        ledgers(n.dia, hx, 0.98 * G);
        this.#head(g, hx, y, e.base, INK, n);
        if (n.acc !== null) this.#acc(g, n.acc, x - 0.62 * G - (n.accCol + 0.55) * 1.05 * G, y);
        if (e.dots) { g.beginPath(); g.arc(x + (e.wide ? 1.1 * G : 0) + 1.2 * G, n.dia % 2 === clef.top % 2 ? y - 0.45 * G : y, 0.2 * G, 0, 7); g.fill(); }
      }
      if (e.base < 4 && !e.group) {
        const ends = e.notes, a = yOf(ends[0].dia), z = yOf(ends[ends.length - 1].dia), sx = x + (up ? 0.56 : -0.56) * G;
        let tip = up ? z - 3.4 * G : a + 3.4 * G;
        if (up && tip > yOf(clef.mid)) tip = yOf(clef.mid); if (!up && tip < yOf(clef.mid)) tip = yOf(clef.mid);     // stems reach the middle line
        g.lineWidth = lw * 1.25; line(g, sx, up ? a - 0.15 * G : z + 0.15 * G, sx, tip);
        if (e.base <= 0.5) for (let f = 0; f < Math.round(-Math.log2(e.base)); f++) this.#flag(g, sx, tip + (up ? 1 : -1) * f * 0.8 * G, up);
        e.tip = tip; e.sx = sx;
      }
    }
    for (const grp of groups) this.#beam(g, grp, xOf, yOf, clef);
    for (const t of tuplets) {
      if (t.elems.length < 2) continue;
      const a = t.elems[0], z = t.elems[t.elems.length - 1], up = a.up !== false, tips = t.elems.filter(e => e.tip !== undefined).map(e => e.tip);
      const y = tips.length ? (up ? Math.min(...tips) - 0.35 * G : Math.max(...tips) + 1.35 * G) : top - G, x = (xOf(a) + xOf(z)) / 2;
      g.fillStyle = INK; g.font = `italic bold ${1.4 * G}px ${SERIF}`; g.textAlign = 'center'; g.fillText('3', x + (up ? 0.5 : -0.5) * G, y); g.textAlign = 'left';
    }
    // ties
    elems.forEach((e, i) => {
      for (const n of e.notes) {
        const x = xOf(e) + (n.dx || 0), y = yOf(n.dia), up = !e.up ? -1 : 1;
        if (n.tieOut) {
          const after = elems[i + 1] ? null : sys.bars[sys.bars.indexOf(b) + 1], next = after && staff.bars[after.bi].elems[0];
          const nx = elems[i + 1] ? xOf(elems[i + 1]) - 0.75 * G : next ? after.xs.get(Math.round(next.beat * 96)) - 0.75 * G : b.x1 - 0.1 * G;
          arc(g, x + 0.75 * G, nx, y + up * 0.55 * G, up * 0.75 * G, G);
        }
        if (n.tieIn && i === 0 && sys.bars[0] === b) arc(g, x - 2.1 * G, x - 0.75 * G, y + up * 0.55 * G, up * 0.75 * G, G);
      }
    });
    if (sys.lyricY !== null && staff.index === 0) {
      g.fillStyle = '#4b463c'; g.font = `${1.75 * G}px ${SANS}`; g.textAlign = 'center';
      for (const e of elems) for (const n of e.notes) if (n.src.syl && !n.tieIn) { g.fillText(n.src.syl.trim(), xOf(e), sys.lyricY); }
      g.textAlign = 'left';
    }
  }

  /** Sideways offsets: seconds in a chord step aside, accidentals stack to the left, and grace notes come before them. */
  #place(e, up) {
    if (e.placed === this.G) return;
    e.placed = this.G; e.wide = false;
    let left = (e.accCols * 1.05 + (e.accCols ? 0.25 : 0) + 1.35) * this.G;
    for (const n of e.small.slice().reverse()) { n.dx = -left; left += this.#room(n); }
    const list = up ? e.notes : e.notes.slice().reverse();
    list.forEach((n, i) => { n.dx = i && Math.abs(n.dia - list[i - 1].dia) === 1 && !list[i - 1].dx ? (up ? 1.12 : -1.12) * this.G : 0; if (n.dx > 0) e.wide = true; });
    accColumns(e.notes);
  }

  /** Stems up, joined by two beams. A single one has a flag with a stroke through it. */
  #graces(g, list, x, yOf) {
    const { G } = this, xs = list.map(n => x + n.dx + 0.56 * SMALL * G), ys = list.map(n => yOf(n.dia)), tip = Math.min(...ys) - 2.3 * G, n = list.length - 1;
    list.forEach((s, i) => { this.#head(g, x + s.dx, ys[i], 0.5, INK, s); if (s.acc !== null) this.#acc(g, s.acc, x + s.dx - 1.02 * G, ys[i], SMALL); g.lineWidth = Math.max(0.7, G * 0.1); line(g, xs[i], ys[i] - 0.1 * G, xs[i], tip); });
    if (n) for (const d of [0, 0.5]) { g.lineWidth = 0.3 * G; line(g, xs[0], tip + d * G + 0.15 * G, xs[n], tip + d * G + 0.15 * G); }
    else { g.save(); g.translate(xs[0], tip); g.scale(SMALL, SMALL); this.#flag(g, 0, 0, true); g.restore(); g.lineWidth = Math.max(0.7, G * 0.1); line(g, xs[0] - 0.55 * G, tip + 1.35 * G, xs[0] + 0.75 * G, tip + 0.45 * G); }
  }
  #head(g, x, y, base, color, n) {
    const { G } = this, rx = base >= 4 ? 0.82 * G : 0.66 * G, ry = 0.47 * G;
    g.save(); g.translate(x, y); g.fillStyle = color;
    if (n.src.small) g.scale(SMALL, SMALL);
    g.beginPath();
    if (base >= 4) { g.ellipse(0, 0, rx, ry, 0, 0, 7); g.moveTo(0.42 * G, 0); g.ellipse(0, 0, 0.4 * G, 0.3 * G, 0.9, 0, 7, true); }
    else { g.ellipse(0, 0, rx, ry, -0.38, 0, 7); if (base >= 2) { g.moveTo(0.5 * G, -0.1 * G); g.ellipse(0, 0, 0.54 * G, 0.24 * G, -0.6, 0, 7, true); } }
    g.fill('evenodd');
    if (this.opts.names) { g.fillStyle = base >= 2 ? color : '#fff'; g.font = `bold ${0.86 * G}px ${SANS}`; g.textAlign = 'center'; if (base < 2) g.fillText(n.p.letter.toUpperCase(), 0, 0.31 * G); else { g.font = `bold ${1.1 * G}px ${SANS}`; g.fillText(n.p.letter.toUpperCase(), 1.35 * G, 0.4 * G); } }
    g.restore();
  }

  #rest(g, e, x, top) {
    const { G } = this;
    if (e.base >= 2) { g.fillRect(x - 0.65 * G, e.base >= 4 || e.whole ? top + G : top + 1.5 * G, 1.3 * G, 0.5 * G); }
    else { g.font = `${4 * G}px ${MUSIC}`; g.textAlign = 'center'; g.fillText({ 1: '\u{1D13D}', 0.5: '\u{1D13E}', 0.25: '\u{1D13F}', 0.125: '\u{1D140}' }[e.base] || '\u{1D13D}', x, top + 4 * G); g.textAlign = 'left'; }
    if (e.dots) { g.beginPath(); g.arc(x + 1.05 * G, top + 1.5 * G, 0.2 * G, 0, 7); g.fill(); }
  }

  #flag(g, x, y, up) {
    const { G } = this, s = up ? 1 : -1;
    g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + 0.1 * G, y + s * 0.9 * G, x + 1.25 * G, y + s * 1.2 * G, x + 0.78 * G, y + s * 2.7 * G);
    g.bezierCurveTo(x + 1.0 * G, y + s * 1.75 * G, x + 0.45 * G, y + s * 1.3 * G, x, y + s * 0.95 * G);
    g.fill();
  }

  #beam(g, grp, xOf, yOf, clef) {
    const { G } = this, up = this.#stemUp(grp[0], clef), s = up ? -1 : 1, off = (up ? 0.56 : -0.56) * G, thick = 0.5 * G, gap = 0.78 * G;
    const xs = grp.map(e => xOf(e) + off), edge = grp.map(e => yOf(up ? e.notes[e.notes.length - 1].dia : e.notes[0].dia)), far = grp.map(e => yOf(up ? e.notes[0].dia : e.notes[e.notes.length - 1].dia));
    const n = grp.length - 1, levels = Math.max(...grp.map(e => Math.round(-Math.log2(e.base)))), min = (2.6 + 0.55 * (levels - 1)) * G;
    const slope = clamp((edge[n] - edge[0]) / (xs[n] - xs[0] || 1), -0.14, 0.14) * (levels > 1 ? 0.7 : 1);
    let y0 = up ? Infinity : -Infinity;                       // beam height at the first stem
    grp.forEach((e, i) => { const need = edge[i] + s * min - slope * (xs[i] - xs[0]); y0 = up ? Math.min(y0, need) : Math.max(y0, need); });
    const mid = yOf(clef.mid);
    y0 = up ? Math.min(y0, mid) : Math.max(y0, mid);
    const yAt = x => y0 + slope * (x - xs[0]);
    g.lineWidth = Math.max(0.8, G * 0.135);
    grp.forEach((e, i) => { line(g, xs[i], far[i] + (up ? -0.15 : 0.15) * G, xs[i], yAt(xs[i])); e.tip = yAt(xs[i]); });
    const bar = (xa, xb, l) => { const d = -s * l * gap; g.beginPath(); g.moveTo(xa, yAt(xa) + d); g.lineTo(xb, yAt(xb) + d); g.lineTo(xb, yAt(xb) + d - s * thick); g.lineTo(xa, yAt(xa) + d - s * thick); g.fill(); };
    this.#beams(g, grp, xs, bar, g.lineWidth / 2);
  }
  /** Which stems of a group are joined, level by level: `bar(from, to, level)` draws one beam. */
  #beams(g, grp, xs, bar, w) {
    const { G } = this, levels = Math.max(...grp.map(e => Math.round(-Math.log2(e.base))));
    for (let l = 0; l < levels; l++) {
      for (let i = 0; i < grp.length;) {
        if (Math.round(-Math.log2(grp[i].base)) <= l) { i++; continue; }
        let j = i;
        while (j + 1 < grp.length && Math.round(-Math.log2(grp[j + 1].base)) > l) j++;
        if (j > i) bar(xs[i] - w, xs[j] + w, l);
        else { const back = i === grp.length - 1 || (i > 0 && grp[i - 1].dots); bar(back ? xs[i] - 0.95 * G : xs[i] - w, back ? xs[i] + w : xs[i] + 0.95 * G, l); }
        i = j + 1;
      }
    }
  }
}

/** Assign accidental columns so that signs closer than a sixth do not collide. Returns the number of columns. */
function accColumns(notes) {
  const placed = [];
  for (const n of notes.filter(n => n.acc !== null).reverse()) {
    let c = 0;
    while (placed.some(p => p.c === c && Math.abs(p.dia - n.dia) < 6)) c++;
    n.accCol = c; placed.push({ dia: n.dia, c });
  }
  return placed.length ? Math.max(...placed.map(p => p.c)) + 1 : 0;
}
function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function arc(g, x1, x2, y, h, G) {
  if (x2 - x1 < 0.4 * G) x2 = x1 + 0.4 * G;
  const m = (x1 + x2) / 2;
  g.beginPath(); g.moveTo(x1, y); g.quadraticCurveTo(m, y + h * 1.35, x2, y); g.quadraticCurveTo(m, y + h * 0.95, x1, y); g.fill();
}
export function round(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
