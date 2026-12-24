/* The neck of the guitar, lying as in a tab: the high E on top. Fingers glide to the notes that come, and strings shake when they are plucked.
   It takes the place of the piano keys on the practice stand and answers to the same calls. */

import { h, crisp } from './dom.js';
import { TUNING } from '../core/guitar.js';
import { lookAt } from '../core/pluck.js';
import { clamp, midiName } from '../core/theory.js';
import { round } from './sheet.js';
import { skin } from './theme.js';

const LEFT = 34, TOP = 8, FOOT = 20, WOOD = ['#432819', '#6b452f', '#5a3826', '#3b2318'], THICK = [3.3, 2.8, 2.3, 1.7, 1.4, 1.2], METAL = ['#d2ab6e', '#d2ab6e', '#d2ab6e', '#e3e6ea', '#e3e6ea', '#e3e6ea'];
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

export class Board {
  /** `notes` with string, fret and finger as set by core/pluck.js. `onTap(string, fret)` runs when the neck is touched. */
  constructor({ notes, capo = 0, tuning = TUNING, onTap }) {
    this.notes = notes; this.capo = capo; this.tuning = tuning; this.names = tuning.map(m => midiName(m, -1, false, false)); this.opts = {};
    this.canvas = h('canvas', { class: 'board-main', role: 'application', 'aria-label': 'Guitar neck' });
    this.el = h('div', { class: 'keys board' }, this.canvas);
    this.dots = [1, 2, 3, 4].map(finger => ({ finger, x: 0, y: 0, tall: 0, seen: 0, to: null }));
    this.base = this.at = 1; this.fresh = []; this.shaken = Array(6).fill(-9); this.spots = [];
    this.view = crisp(this.canvas, (g, w, hh) => this.#draw(g, w, hh));
    this.canvas.addEventListener('pointerdown', e => { e.preventDefault(); const r = this.canvas.getBoundingClientRect(); onTap(...this.#place(e.clientX - r.left, e.clientY - r.top)); });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
  }
  destroy() { this.view.stop(); clearTimeout(this.timer); }
  /** Frets on screen: five on a phone, up to the twelfth on a desk. */
  get count() { return clamp(Math.round(((this.canvas.clientWidth || 390) - LEFT) / 74), 5, 12); }
  range() { /* the neck is always the same */ }
  fold(m) { return m; }

  /** Move along the neck so that the next notes are in view. */
  focus(_, notes = []) {
    this.base = lookAt(notes, this.count, this.base); this.view.draw();
  }
  /** [[midi, colour, note]]: the notes to pluck. What still rings from before keeps its finger, a little paler. */
  lights(list) {
    const now = list.map(x => x[2]).filter(n => n?.string !== undefined), beat = Math.max(...now.map(n => n.beat)), fresh = now.filter(n => n.beat > beat - 0.02);
    this.fresh = fresh;
    const held = now.length ? this.notes.filter(n => n.fret && n.beat < beat - 0.02 && n.beat + n.dur > beat + 0.06 && !fresh.some(f => f.string === n.string || (f.finger === n.finger && f.fret !== n.fret))) : [];
    for (const d of this.dots) { const own = fresh.filter(n => n.finger === d.finger), all = own.length ? own : held.filter(n => n.finger === d.finger); d.to = all.length ? { fret: all[0].fret, low: Math.min(...all.map(n => n.string)), high: Math.max(...all.map(n => n.string)), pale: !own.length } : null; }
    this.view.draw();
  }
  light() { /* only whole hands */ }
  /** Colour a place for a moment. A wrong note is shown where it was probably played: near the fingers. */
  flash(midi, color, ms = 260) {
    const own = this.fresh.find(n => n.midi === midi) || this.last?.find(n => n.midi === midi), near = this.fresh[0] || this.last?.[0], ways = this.tuning.map((m, string) => ({ string, fret: midi - m - this.capo })).filter(p => p.fret >= 0 && p.fret < 20);
    const spot = own || (near && ways.sort((a, b) => cost(a, near) - cost(b, near))[0]);
    if (!spot) return;
    const s = { string: spot.string, fret: spot.fret, color, until: performance.now() + ms };
    this.spots = [...this.spots.filter(x => x.string !== s.string), s]; if (own) this.pluck([own]);
    this.view.draw(); clearTimeout(this.timer); this.timer = setTimeout(() => this.view.draw(), ms + 20);
  }
  /** These strings were struck. */
  pluck(notes) { this.last = notes; if (!calm?.matches) for (const n of notes) this.shaken[n.string] = performance.now(); this.view.draw(); }

  #size(w = this.canvas.clientWidth, hh = this.canvas.clientHeight) { return { cell: (w - LEFT - 8) / this.count, row: (hh - TOP - FOOT) / 6 }; }
  #place(x, y) {
    const { cell, row } = this.#size(), string = clamp(5 - Math.floor((y - TOP) / row), 0, 5), fret = x < LEFT ? 0 : clamp(Math.floor((x - LEFT) / cell) + this.base, 1, this.base + this.count - 1);
    return [string, fret];
  }

  #draw(g, w, hh) {
    const { cell, row } = this.#size(w, hh), look = skin(), now = performance.now(), n = this.count, tall = 6 * row, Y = s => TOP + (5.5 - s) * row, d = this.base - this.at;
    this.at = Math.abs(d) < 0.02 || calm?.matches ? this.base : this.at + d * 0.2;
    const X = f => LEFT + (f - this.at + 0.5) * cell;
    let busy = this.at !== this.base;
    g.clearRect(0, 0, w, hh);
    const wood = g.createLinearGradient(0, TOP, 0, TOP + tall); WOOD.forEach((c, i) => wood.addColorStop(i / 3, c));
    g.fillStyle = wood; round(g, LEFT, TOP, w - LEFT + 8, tall, 3); g.fill();
    g.save(); g.beginPath(); g.rect(LEFT - 4, 0, w, hh); g.clip();
    const first = Math.floor(this.at), last = first + n + 1;
    for (let f = first; f <= last; f++) {
      const x = X(f), edge = x + cell / 2, mark = (f + this.capo) % 12;
      g.fillStyle = 'rgba(233,225,207,.8)';
      for (const s of [3, 5, 7, 9].includes(mark) ? [2.5] : mark === 0 ? [1.5, 3.5] : []) { g.beginPath(); g.arc(x, Y(s), Math.min(6, row * 0.24), 0, 7); g.fill(); }
      g.fillStyle = '#d6d0c2'; g.fillRect(edge - 1.4, TOP, 2.8, tall); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(edge + 1.4, TOP, 1.4, tall);
      g.fillStyle = look.lane.name; g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(f, x, hh - 5);
    }
    const nut = X(1) - cell / 2;
    if (nut > LEFT - 6) { g.fillStyle = this.capo ? '#5d6675' : '#efe6d2'; round(g, nut - (this.capo ? 7 : 5), TOP - 3, this.capo ? 12 : 6, tall + 6, this.capo ? 6 : 2); g.fill(); }
    g.restore();
    // Strings: the ones to pluck shine from the finger on.
    for (let s = 0; s < 6; s++) {
      const age = (now - this.shaken[s]) / 1000, y = Y(s), note = this.fresh.find(x => x.string === s), from = note?.fret ? X(note.fret) : LEFT - 4, swing = age < 0.45 ? 2.6 * Math.exp(-age * 6) * Math.cos(age * 75) : 0;
      if (age < 0.45) busy = true;
      const wire = (x, color, thick) => { g.strokeStyle = color; g.lineWidth = thick; g.beginPath(); g.moveTo(x, y); if (swing) g.quadraticCurveTo((x + w) / 2, y + 2 * swing, w, y); else g.lineTo(w, y); g.stroke(); };
      wire(LEFT - 4, METAL[s], THICK[s]);
      if (note) wire(from, FINGER.color, THICK[s] + 1.6);
      g.textAlign = 'center';
      if (note && !note.fret) { g.fillStyle = FINGER.color; g.beginPath(); g.arc(15, y, Math.min(12, row * 0.46), 0, 7); g.fill(); g.fillStyle = FINGER.ink; g.font = `700 ${Math.min(14, row * 0.55)}px system-ui, sans-serif`; g.fillText('0', 15, y + Math.min(14, row * 0.55) * 0.36); }
      else { g.fillStyle = look.lane.name; g.font = '600 13px system-ui, sans-serif'; g.fillText(this.names[s], 15, y + 4.5); }
    }
    // Fingers.
    const r = Math.min(row * 0.48, cell * 0.3, 15);
    for (const dot of this.dots) {
      const { to } = dot;
      if (to) {
        const x = X(to.fret) + cell * 0.06, y = Y(to.high), high = Y(to.low) - y, k = dot.seen < 0.05 || calm?.matches ? 1 : 0.34;
        dot.x += (x - dot.x) * k; dot.y += (y - dot.y) * k; dot.tall += (high - dot.tall) * k;
        if (Math.abs(x - dot.x) + Math.abs(y - dot.y) + Math.abs(high - dot.tall) > 0.4) busy = true; else Object.assign(dot, { x, y, tall: high });
      }
      const goal = to ? (to.pale ? 0.5 : 1) : 0; dot.seen += (goal - dot.seen) * 0.35; if (Math.abs(goal - dot.seen) > 0.02) busy = true; else dot.seen = goal;
      if (dot.seen < 0.03 || dot.x < LEFT - r) continue;
      g.globalAlpha = dot.seen; g.fillStyle = 'rgba(0,0,0,.35)'; round(g, dot.x - r, dot.y - r + 1.5, 2 * r, dot.tall + 2 * r, r); g.fill();
      g.fillStyle = FINGER.color; round(g, dot.x - r, dot.y - r, 2 * r, dot.tall + 2 * r, r); g.fill();
      g.fillStyle = FINGER.ink; g.font = `700 ${Math.round(r * 1.2)}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(dot.finger, dot.x, dot.y + dot.tall / 2 + r * 0.42); g.globalAlpha = 1;
    }
    this.spots = this.spots.filter(s => s.until > now);
    for (const s of this.spots) { const x = s.fret ? X(s.fret) + cell * 0.06 : 15; if (x > w) continue; g.fillStyle = s.color; g.beginPath(); g.arc(x, Y(s.string), r + 1, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${Math.round(r * 1.2)}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(s.fret, x, Y(s.string) + r * 0.42); }
    if (busy) this.view.draw();
  }
}
const FINGER = { color: '#4fc3f7', ink: '#07222f' };                          // as in the stylesheet, the same in light and dark
const cost = (p, near) => Math.abs(p.fret - near.fret) + 1.5 * Math.abs(p.string - near.string);
