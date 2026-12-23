/* The guitar in pictures: the neck with fingers that glide from chord to chord, the left hand, and the small pictures above the words. */

import { h } from './dom.js';
import { lies, lowest } from '../core/guitar.js';
import { round } from './sheet.js';

const FINGERS = [1, 2, 3, 4], X = i => 36 + i * 31.2, TOP = 38, ROW = 44;
/** Only for our own markup and numbers, never for names from a file. */
const svg = text => { const t = document.createElement('template'); t.innerHTML = text; return t.content.firstChild; };
const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

const NECK = `<svg viewBox="0 0 216 278" aria-hidden="true">
<defs><linearGradient id="wood"><stop offset="0" stop-color="#3b2318"/><stop offset=".12" stop-color="#5a3826"/><stop offset=".55" stop-color="#6b452f"/><stop offset="1" stop-color="#432819"/></linearGradient></defs>
<rect x="22" y="36" width="184" height="222" rx="3" fill="url(#wood)"/>
<g fill="none" stroke="#2a170e" stroke-opacity=".35" stroke-width="1.4">${[31, 58, 83, 120, 149, 181].map((x, i) => `<path d="M${x} 38 C${x + 5 - i} 110 ${x - 7 + i * 2} 180 ${x + 3} 258"/>`).join('')}</g>
<g class="inlay" fill="#e9e1cf" fill-opacity=".8"></g>
${[1, 2, 3, 4, 5].map(r => `<rect x="22" y="${TOP + r * ROW - 1.4}" width="184" height="2.8" fill="#d6d0c2"/><rect x="22" y="${TOP + r * ROW + 1.4}" width="184" height="1.4" fill="#000" fill-opacity=".35"/>`).join('')}
<rect class="nut" x="20" y="31" width="188" height="8" rx="2" fill="#efe6d2" stroke="#8d846f" stroke-width=".6"/>
<g class="clamp"><rect x="12" y="24" width="202" height="15" rx="7.5" fill="#5d6675"/><rect x="18" y="27" width="190" height="3" rx="1.5" fill="#fff" fill-opacity=".35"/></g>
${[3.3, 2.8, 2.3, 1.7, 1.4, 1.2].map((w, i) => `<line class="string" x1="${X(i)}" x2="${X(i)}" y1="36" y2="258" stroke="${i < 3 ? '#d2ab6e' : '#e3e6ea'}" stroke-width="${w}"/>`).join('')}
<g class="marks" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"></g><text class="fret" x="9" y="${TOP + ROW / 2 + 5}"></text>
${[...'EADGBE'].map((n, i) => `<text x="${X(i)}" y="275">${n}</text>`).join('')}</svg>`;

const TIPS = [[38, 24], [58, 13], [78, 21], [97, 40]];
const PALM = TIPS.map(([x, y]) => `<rect x="${x - 9.5}" y="${y - 10}" width="19" height="${92 - y}" rx="9.5"/>`).join('') + '<path d="M28.5 68H106.5V98a27 27 0 0 1-27 27H56a27 27 0 0 1-27.500-27z"/><rect x="24" y="50" width="20" height="66" rx="10" transform="rotate(-38 34 108)"/>';
const HAND = `<svg class="hand" viewBox="-14 0 124 128" role="img" aria-label="Fingers: 1 index, 2 middle, 3 ring, 4 little"><g class="line">${PALM}</g><g class="skin">${PALM}</g>${TIPS.map(([x, y], i) => `<g class="tip"><circle cx="${x}" cy="${y}" r="9.5"/><text x="${x}" y="${y + 5}">${i + 1}</text></g>`).join('')}</svg>`;

/** The neck and the hand. `hear` runs when the neck is tapped. */
export class Neck {
  constructor(hear) {
    this.el = h('button', { type: 'button', class: 'neck', 'aria-label': 'Hear this chord', onclick: hear }, svg(NECK), FINGERS.map(k => h('span', { class: 'finger off' }, k)));
    this.hand = svg(HAND); this.shown = null;
    const part = name => this.el.querySelector(name);
    Object.assign(this, { strings: [...this.el.querySelectorAll('.string')], dots: [...this.el.querySelectorAll('.finger')], tips: [...this.hand.querySelectorAll('.tip')], nut: part('.nut'), clamp: part('.clamp'), marks: part('.marks'), fret: part('.fret'), inlay: part('.inlay') });
  }
  /** `shape`: { frets, fingers } as found by `hold` in core/guitar.js. */
  show(shape, capo = 0) {
    if (this.shown === shape && this.capo === capo) return;
    this.shown = shape; this.capo = capo;
    const base = lowest(shape);
    this.dots.forEach((el, i) => {
      const d = lies(shape, i + 1);
      el.classList.toggle('off', !d); this.tips[i].classList.toggle('on', !!d);
      if (d) Object.assign(el.style, { left: (X(d.from) - 14) / 2.16 + '%', width: (X(d.to) - X(d.from) + 28) / 2.16 + '%', top: (TOP + (d.fret - base + 0.56) * ROW - 14) / 2.78 + '%' });
    });
    this.marks.innerHTML = shape.frets.map((f, i) => (f === null ? `<path d="M${X(i) - 5} 8l10 10m0-10l-10 10"/>` : f === 0 ? `<circle cx="${X(i)}" cy="13" r="5.5"/>` : '')).join('');
    this.nut.style.display = base === 1 && !capo ? '' : 'none'; this.clamp.style.display = base === 1 && capo ? '' : 'none'; this.fret.textContent = base > 1 ? base : '';
    this.inlay.innerHTML = [1, 2, 3, 4, 5].map(r => ([3, 5, 7, 9].includes(capo + base - 1 + r) ? `<circle cx="${(X(2) + X(3)) / 2}" cy="${TOP + (r - 0.5) * ROW}" r="6"/>` : '')).join('');
  }
  /** A string that was struck. */
  shake(string) { if (!calm?.matches) this.strings[string]?.animate?.([1.9, -1.8, 1.5, -1.3, 1, -0.8, 0.5, -0.3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420 }); }
}

const DOT = 8.4, LINE = 11.5;
/** A small picture of a chord. */
export function mini(shape) {
  const base = lowest(shape), x = i => 7 + i * DOT, y = r => 12 + r * LINE, lines = shape.frets.map((_, i) => `M${x(i)} 12V58`).join('') + [0, 1, 2, 3, 4].map(r => `M7 ${y(r)}H49`).join('');
  const dots = FINGERS.map(k => lies(shape, k)).filter(Boolean).map(d => `<rect class="dot" x="${x(d.from) - 4}" y="${y(d.fret - base + 0.5) - 4}" width="${x(d.to) - x(d.from) + 8}" height="8" rx="4"/>`).join('');
  const tops = shape.frets.map((f, i) => (f === null ? `M${x(i) - 2.3} 3.7l4.6 4.6m0-4.6l-4.6 4.6` : f === 0 ? `M${x(i) - 2.4} 6a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0-4.8 0` : '')).join('');
  return svg(`<svg class="mini" viewBox="0 0 56 60" aria-hidden="true"><path d="${lines}" stroke-width=".9"/>${base === 1 ? '<path d="M6.500 11.500H49.500" stroke-width="2.6"/>' : `<text x="-5" y="${y(0.5) + 4}">${base}</text>`}<path d="${tops}" stroke-width="1.1"/>${dots}</svg>`);
}
/** The same on a canvas: `k` pixels per unit, 56 × 60 units. `ink`: { line, dot }. */
export function drawMini(g, shape, left, top, k, ink) {
  const base = lowest(shape), x = i => left + (7 + i * DOT) * k, y = r => top + (12 + r * LINE) * k, stroke = (w, list) => { g.lineWidth = w * k; g.beginPath(); for (const [a, b, c, d] of list) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); };
  g.strokeStyle = ink.line; g.lineCap = 'butt';
  stroke(0.9, [...shape.frets.map((_, i) => [x(i), y(0), x(i), y(4)]), ...[0, 1, 2, 3, 4].map(r => [x(0), y(r), x(5), y(r)])]);
  if (base === 1) stroke(2.6, [[x(0) - 0.5 * k, y(0), x(5) + 0.5 * k, y(0)]]);
  else { g.fillStyle = ink.line; g.font = `600 ${11 * k}px system-ui, sans-serif`; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.fillText(base, x(0) - 4 * k, y(0.5) + 4 * k); g.textAlign = 'left'; }
  g.lineWidth = 1.1 * k;
  shape.frets.forEach((f, i) => { const c = top + 6 * k, r = 2.4 * k; g.beginPath(); if (f === null) { g.moveTo(x(i) - r, c - r); g.lineTo(x(i) + r, c + r); g.moveTo(x(i) + r, c - r); g.lineTo(x(i) - r, c + r); } else if (f === 0) g.arc(x(i), c, r, 0, 7); g.stroke(); });
  g.fillStyle = ink.dot;
  for (const d of FINGERS.map(n => lies(shape, n))) if (d) { round(g, x(d.from) - 4 * k, y(d.fret - base + 0.5) - 4 * k, x(d.to) - x(d.from) + 8 * k, 8 * k, 4 * k); g.fill(); }
}
