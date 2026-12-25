/* The pitch lane: target notes come from the right, the voice draws its line on top. */

import { h, crisp } from './dom.js';
import { clamp, keyLabel, isBlack } from '../core/theory.js';
import { round } from './sheet.js';
import { drawMini } from './frets.js';
import { skin } from './theme.js';

export const centsColor = c => { const a = Math.abs(c); return skin().lane.cents[a <= 20 ? 0 : a <= 50 ? 1 : a <= 100 ? 2 : 3]; };

const WORDS = bold => `${bold ? 700 : 500} 16px system-ui, sans-serif`;

export class Lane {
  /** `now()` gives the time on screen in seconds. */
  constructor(now, { span = 5, head = 0.3 } = {}) {
    this.now = now; this.span = span; this.head = head;
    this.canvas = h('canvas', { class: 'lane', role: 'img', 'aria-label': 'Your pitch and the melody' });
    this.view = crisp(this.canvas, (g, w, hh) => this.#draw(g, w, hh));
    this.targets = []; this.chords = []; this.trail = []; this.lo = 52; this.hi = 72; this.sf = 0; this.minor = false; this.hits = new Map(); this.need = null;
  }
  destroy() { this.view.stop(); }
  /** Targets: [{ t, dur, midi, syl }]. The lane shows them at singing pitch. */
  setTargets(targets, { sf = 0, minor = false } = {}) {
    this.targets = targets; this.sf = sf; this.minor = minor; this.hits.clear(); this.need = null;
    if (targets.length) { const m = targets.map(t => t.midi); this.#range(Math.min(...m) - 3, Math.max(...m) + 3); }
  }
  /** Fingers for the guitar above the notes: [{ t, end, name, hold }]. */
  setChords(chords) { this.chords = chords; }
  #range(lo, hi) { const mid = (lo + hi) / 2, half = Math.max(8, (hi - lo) / 2); this.lo = mid - half; this.hi = mid + half; }
  /** Without targets the view follows the voice. */
  autoRange() {
    const m = this.trail.filter(p => p.midi !== null).slice(-400).map(p => p.midi).sort((a, b) => a - b);
    if (m.length < 10) return;
    const lo = m[Math.floor(m.length * 0.03)] - 3, hi = m[Math.floor(m.length * 0.97)] + 3;
    const a = Math.min(lo, hi - 16), b = Math.max(hi, a + 16);
    this.lo += (a - this.lo) * 0.04; this.hi += (b - this.hi) * 0.04;
  }
  /** `midi` is shifted by whole octaves so that it lands near the target. */
  add(t, midi, cents = null) { this.trail.push({ t, midi, cents }); if (this.trail.length > 4000) this.trail.splice(0, 1000); }
  reset() { this.trail = []; this.hits.clear(); }
  draw() { this.view.draw(); }
  /** Where the first note is on the screen, for a hint that points at it. */
  spot() { const r = this.canvas.getBoundingClientRect(); return this.first && { ...this.first, x: r.x + this.first.x, y: r.y + this.first.y }; }

  /** Pixels per second at which most words fit side by side. */
  #wordScale(g) {
    if (this.need !== null) return this.need;
    const words = this.targets.filter(t => t.syl), needs = [];
    g.font = WORDS(true);
    for (let i = 0; i + 1 < words.length; i++) needs.push((g.measureText(words[i].syl.trim()).width + 7) / Math.max(0.05, words[i + 1].t - words[i].t));
    return (this.need = needs.sort((a, b) => a - b)[Math.floor(needs.length * 0.92)] || 0);
  }

  #draw(g, w, hh) {
    const { lo, hi, span, head } = this, ink = skin().lane, now = this.now(), px = clamp(this.#wordScale(g), w / span, w / span * 1.8), x0 = w * head, foot = this.targets.some(t => t.syl) ? 34 : 8, frets = !this.chords.length ? null : hh > 330 ? 1 : hh > 210 ? 0.8 : 0, over = frets === null ? 0 : frets ? 22 + 60 * frets : 26, top = over + 8, H = hh - foot - top;
    const X = t => x0 + (t - now) * px, Y = m => top + H * (1 - (m - lo) / (hi - lo)), row = H / (hi - lo);
    g.fillStyle = ink.bg; g.fillRect(0, 0, w, hh);
    g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) {
      if (!isBlack(m)) { g.fillStyle = ink.row; g.fillRect(0, Y(m) - row / 2, w, row); }
      if (m % 12 === 0) { g.fillStyle = ink.line; g.fillRect(0, Y(m) + row / 2, w, 1); }
    }
    const [one] = this.targets; this.first = one ? { x: X(one.t), y: Y(one.midi) - 14, width: Math.max(5, one.dur * px - 3), height: 28 } : null;
    let free = -Infinity;                                              // where the next word may start
    for (const n of this.targets) {
      const x = X(n.t), wd = Math.max(5, n.dur * px - 3);
      if (x > w || x + wd < 0) continue;
      const on = now >= n.t && now <= n.t + n.dur, done = this.hits.get(n), hgt = clamp(row * 0.92, 10, 24);
      g.fillStyle = on ? ink.on : done !== undefined ? centsColor(done) : ink.note;
      g.globalAlpha = done !== undefined && !on ? 0.55 : on ? 0.55 : 0.9;
      round(g, x, Y(n.midi) - hgt / 2, wd, hgt, hgt / 2); g.fill(); g.globalAlpha = 1;
      if (n.syl) { g.fillStyle = on ? ink.here : now > n.t ? ink.sung : ink.word; g.font = WORDS(on); g.textBaseline = 'alphabetic'; const at = Math.max(x, free), s = n.syl.trim(); g.fillText(s, at, hh - 12); free = at + g.measureText(s).width + 5; g.textBaseline = 'middle'; }
    }
    g.fillStyle = ink.now; g.fillRect(x0 - 0.75, over, 1.5, hh - foot + 4 - over);
    // the voice
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = 4;
    let prev = null;
    for (const p of this.trail) {
      const x = X(p.t);
      if (x < -20) { prev = p; continue; }
      if (p.midi !== null && prev && prev.midi !== null && p.t - prev.t < 0.12 && Math.abs(p.midi - prev.midi) < 3) {
        g.strokeStyle = p.cents === null ? ink.voice : centsColor(p.cents);
        g.beginPath(); g.moveTo(X(prev.t), Y(clamp(prev.midi, lo - 1, hi + 1))); g.lineTo(x, Y(clamp(p.midi, lo - 1, hi + 1))); g.stroke();
      }
      prev = p;
    }
    if (prev && prev.midi !== null && now - prev.t < 0.25) { g.fillStyle = prev.cents === null ? ink.here : centsColor(prev.cents); g.beginPath(); g.arc(X(prev.t), Y(clamp(prev.midi, lo - 1, hi + 1)), 7, 0, 7); g.fill(); g.strokeStyle = ink.bg; g.lineWidth = 2; g.stroke(); }
    // note names on the left edge
    g.fillStyle = ink.edge; g.fillRect(0, over, 32, hh - foot + 4 - over);
    g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'right';
    for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) if (!isBlack(m) && (row > 9 || m % 12 === 0 || m % 12 === 7)) { g.fillStyle = m % 12 === 0 ? ink.c : ink.name; g.fillText(keyLabel(m, this.sf, this.minor, m % 12 === 0), 27, Y(m)); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    if (over) this.#frets(g, w, X, now, frets, over);
  }
  /** One picture per chord, smaller where they come quickly. The chord that sounds stays in sight until the next one pushes it out. */
  #frets(g, w, X, now, size, high) {
    const ink = skin().lane, { chords } = this;
    g.fillStyle = ink.bg; g.fillRect(0, 0, w, high); g.fillStyle = ink.line; g.fillRect(0, high, w, 1);
    chords.forEach((c, i) => {
      const next = chords[i + 1], room = next ? X(next.t) - X(c.t) - 4 : 1e4, k = size * 56 > room ? (room > 30 ? room / 56 : 0) : size, on = now < c.end && (now >= c.t || !i);
      g.font = `${on ? 700 : 600} ${size === 1 ? 16 : 14}px system-ui, sans-serif`;
      const wide = Math.max(56 * k, g.measureText(c.name).width + 8), x = on ? Math.min(Math.max(X(c.t), 4), next ? X(next.t) - wide - 4 : 1e4) : X(c.t);
      if (x > w || x + wide < 0) return;
      if (on) { g.fillStyle = ink.on; g.globalAlpha = 0.2; round(g, x, 3, wide, high - 6, 8); g.fill(); }
      g.globalAlpha = now >= c.end ? 0.45 : 1; g.fillStyle = on ? ink.here : ink.word; g.textAlign = 'center'; g.fillText(c.name, x + wide / 2, 18);
      if (k && c.hold) drawMini(g, c.hold, x + (wide - 56 * k) / 2, 20, k, { line: ink.name, dot: ink.on });
      g.globalAlpha = 1; g.textAlign = 'left';
    });
  }
}
