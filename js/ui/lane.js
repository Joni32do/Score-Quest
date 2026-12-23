/* The pitch lane: target notes come from the right, the voice draws its line on top. */

import { h, crisp } from './dom.js';
import { clamp, midiName, isBlack } from '../core/theory.js';
import { round } from './sheet.js';

const COLOR = { perfect: '#81c784', good: '#c5e1a5', close: '#ffb74d', off: '#ef5350' };
export const centsColor = c => (Math.abs(c) <= 20 ? COLOR.perfect : Math.abs(c) <= 50 ? COLOR.good : Math.abs(c) <= 100 ? COLOR.close : COLOR.off);

const WORDS = bold => `${bold ? 700 : 500} 16px system-ui, sans-serif`;

export class Lane {
  /** `now()` gives the time on screen in seconds. */
  constructor(now, { span = 5, head = 0.3 } = {}) {
    this.now = now; this.span = span; this.head = head;
    this.canvas = h('canvas', { class: 'lane', role: 'img', 'aria-label': 'Your pitch and the melody' });
    this.view = crisp(this.canvas, (g, w, hh) => this.#draw(g, w, hh));
    this.targets = []; this.trail = []; this.lo = 52; this.hi = 72; this.sf = 0; this.minor = false; this.hits = new Map(); this.need = null;
  }
  destroy() { this.view.stop(); }
  /** Targets: [{ t, dur, midi, syl }]. The lane shows them at singing pitch. */
  setTargets(targets, { sf = 0, minor = false } = {}) {
    this.targets = targets; this.sf = sf; this.minor = minor; this.hits.clear(); this.need = null;
    if (targets.length) { const m = targets.map(t => t.midi); this.#range(Math.min(...m) - 3, Math.max(...m) + 3); }
  }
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

  /** Pixels per second at which most words fit side by side. */
  #wordScale(g) {
    if (this.need !== null) return this.need;
    const words = this.targets.filter(t => t.syl), needs = [];
    g.font = WORDS(true);
    for (let i = 0; i + 1 < words.length; i++) needs.push((g.measureText(words[i].syl.trim()).width + 7) / Math.max(0.05, words[i + 1].t - words[i].t));
    return (this.need = needs.sort((a, b) => a - b)[Math.floor(needs.length * 0.92)] || 0);
  }

  #draw(g, w, hh) {
    const { lo, hi, span, head } = this, now = this.now(), px = clamp(this.#wordScale(g), w / span, w / span * 1.8), x0 = w * head, foot = this.targets.some(t => t.syl) ? 34 : 8, top = 8, H = hh - foot - top;
    const X = t => x0 + (t - now) * px, Y = m => top + H * (1 - (m - lo) / (hi - lo)), row = H / (hi - lo);
    g.fillStyle = '#12161d'; g.fillRect(0, 0, w, hh);
    g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
    for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) {
      if (!isBlack(m)) { g.fillStyle = 'rgba(255,255,255,.028)'; g.fillRect(0, Y(m) - row / 2, w, row); }
      if (m % 12 === 0) { g.fillStyle = 'rgba(255,255,255,.13)'; g.fillRect(0, Y(m) + row / 2, w, 1); }
    }
    let free = -Infinity;                                              // where the next word may start
    for (const n of this.targets) {
      const x = X(n.t), wd = Math.max(5, n.dur * px - 3);
      if (x > w || x + wd < 0) continue;
      const on = now >= n.t && now <= n.t + n.dur, done = this.hits.get(n), hgt = clamp(row * 0.92, 10, 24);
      g.fillStyle = on ? '#4fc3f7' : done !== undefined ? centsColor(done) : '#3d5a73';
      g.globalAlpha = done !== undefined && !on ? 0.55 : on ? 0.55 : 0.9;
      round(g, x, Y(n.midi) - hgt / 2, wd, hgt, hgt / 2); g.fill(); g.globalAlpha = 1;
      if (n.syl) { g.fillStyle = on ? '#fff' : now > n.t ? '#7b828c' : '#c7ccd4'; g.font = WORDS(on); g.textBaseline = 'alphabetic'; const at = Math.max(x, free), s = n.syl.trim(); g.fillText(s, at, hh - 12); free = at + g.measureText(s).width + 5; g.textBaseline = 'middle'; }
    }
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0 - 0.75, 0, 1.5, hh - foot + 4);
    // the voice
    g.lineCap = g.lineJoin = 'round'; g.lineWidth = 4;
    let prev = null;
    for (const p of this.trail) {
      const x = X(p.t);
      if (x < -20) { prev = p; continue; }
      if (p.midi !== null && prev && prev.midi !== null && p.t - prev.t < 0.12 && Math.abs(p.midi - prev.midi) < 3) {
        g.strokeStyle = p.cents === null ? '#e8eaed' : centsColor(p.cents);
        g.beginPath(); g.moveTo(X(prev.t), Y(clamp(prev.midi, lo - 1, hi + 1))); g.lineTo(x, Y(clamp(p.midi, lo - 1, hi + 1))); g.stroke();
      }
      prev = p;
    }
    if (prev && prev.midi !== null && now - prev.t < 0.25) { g.fillStyle = prev.cents === null ? '#fff' : centsColor(prev.cents); g.beginPath(); g.arc(X(prev.t), Y(clamp(prev.midi, lo - 1, hi + 1)), 7, 0, 7); g.fill(); g.strokeStyle = '#12161d'; g.lineWidth = 2; g.stroke(); }
    // note names on the left edge
    g.fillStyle = 'rgba(18,22,29,.82)'; g.fillRect(0, 0, 32, hh - foot + 4);
    g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'right';
    for (let m = Math.ceil(lo); m <= Math.floor(hi); m++) if (!isBlack(m) && (row > 9 || m % 12 === 0 || m % 12 === 7)) { g.fillStyle = m % 12 === 0 ? '#e8eaed' : '#8b9099'; g.fillText(midiName(m, this.sf, this.minor, m % 12 === 0), 27, Y(m)); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  }
}
