/* The whole song at a glance: sections, harmony and notes. Tap or drag to move. */

import { h, crisp } from './dom.js';
import { clamp } from '../core/theory.js';
import { round } from './sheet.js';

export const ROLE = { home: ['#4f9d69', 'Home'], away: ['#4a7fb5', 'Away'], tension: ['#d9803b', 'Tension'], colour: ['#9b6fc3', 'Outside the key'] };
const SECTION = ['#35506b', '#6b4b35', '#3f6b45', '#5d4070', '#6b6535', '#356b68', '#703f4d', '#4a4a6e'];
const PART = { rh: '#8fd3ff', lh: '#ffcf8f', other: '#b8c0cc', drums: '#666d78' };

export class Roll {
  constructor(song, a, { onSeek } = {}) {
    this.song = song; this.a = a; this.beat = 0; this.muted = new Set();
    this.canvas = h('canvas', { class: 'roll', role: 'slider', tabindex: '0', 'aria-label': 'Position in the song', 'aria-valuemin': '1', 'aria-valuemax': String(song.bars.length), 'aria-valuenow': '1' });
    this.view = crisp(this.canvas, (g, w, hh) => this.#draw(g, w, hh));
    this.ink = null;
    const seek = e => { const r = this.canvas.getBoundingClientRect(); onSeek?.(clamp((e.clientX - r.left) / r.width, 0, 0.999) * song.end); };
    this.canvas.addEventListener('pointerdown', e => { this.canvas.setPointerCapture(e.pointerId); this.drag = true; seek(e); });
    this.canvas.addEventListener('pointermove', e => { if (this.drag) seek(e); });
    for (const t of ['pointerup', 'pointercancel']) this.canvas.addEventListener(t, () => { this.drag = false; });
    this.canvas.addEventListener('keydown', e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); onSeek?.(clamp(this.beat + d * song.bars[0].len, 0, song.end - 0.01)); } });
  }
  destroy() { this.view.stop(); }
  set(beat) { this.beat = beat; this.view.draw(); }
  refresh() { this.ink = null; this.view.draw(); }

  #draw(g, w, hh) {
    const { song, a } = this, k = w / song.end;
    if (!this.ink || this.ink.w !== w || this.ink.h !== hh) {
      const c = document.createElement('canvas'), d = Math.min(3, devicePixelRatio || 1);
      c.width = Math.round(w * d); c.height = Math.round(hh * d);
      const q = c.getContext('2d'); q.scale(d, d);
      q.fillStyle = '#0f1218'; q.fillRect(0, 0, w, hh);
      const letters = [...new Set(a.sections.map(s => s.letter))];
      q.font = '700 12px system-ui, sans-serif'; q.textBaseline = 'middle';
      for (const s of a.sections) {
        const x = song.bars[s.from].beat * k, z = (song.bars[s.to - 1].beat + song.bars[s.to - 1].len) * k;
        q.fillStyle = SECTION[letters.indexOf(s.letter) % SECTION.length]; round(q, x + 0.5, 0, z - x - 1, 18, 3); q.fill();
        if (z - x > 14) { q.fillStyle = '#fff'; q.fillText(s.letter + (s.varied ? '′' : ''), x + 6, 10); }
      }
      const y0 = a.sections.length ? 22 : 2, y1 = hh - 10;
      const all = song.parts.filter(p => p.role !== 'drums').flatMap(p => p.notes.map(n => n.midi)), lo = Math.min(...all) - 1, hi = Math.max(...all) + 1, row = (y1 - y0) / (hi - lo);
      for (const p of song.parts.slice().reverse()) {
        if (p.role === 'drums') continue;
        q.fillStyle = PART[p.role]; q.globalAlpha = this.muted.has(p) ? 0.12 : p.role === 'other' ? 0.45 : 0.9;
        for (const n of p.notes) q.fillRect(n.beat * k, y1 - (n.midi - lo) * row - row / 2, Math.max(1, n.dur * k - 0.4), Math.max(1.4, row * 0.9));
      }
      q.globalAlpha = 1;
      for (const c2 of a.chords) { q.fillStyle = ROLE[c2.role][0]; q.fillRect(c2.beat * k, hh - 7, Math.max(1, c2.dur * k - 0.5), 7); }
      this.ink = { c, w, h: hh };
    }
    g.drawImage(this.ink.c, 0, 0, w, hh);
    const x = this.beat * k;
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(0, 0, x, hh);
    g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2.5, hh);
  }
}
