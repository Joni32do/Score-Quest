/* Touch keyboard: multi-touch, slides to where the music is, shows hints and what was played. */

import { h, crisp } from './dom.js';
import { isBlack, clamp, midiName } from '../core/theory.js';
import { round } from './sheet.js';
import { skin } from './theme.js';

const LO = 21, HI = 108;
const WHITE = []; for (let m = LO; m <= HI; m++) if (!isBlack(m)) WHITE.push(m);
const whiteIndex = m => { let i = 0; for (let k = LO; k < m; k++) if (!isBlack(k)) i++; return i; };       // for black keys: the white key to the right

export class Keys {
  /** Options: onDown(midi, velocity), onUp(midi), names ('all' | 'c'), sf */
  constructor(opts = {}) {
    this.opts = { names: 'c', sf: 0, ...opts };
    this.map = h('canvas', { class: 'keys-map', 'aria-hidden': 'true' });
    this.canvas = h('canvas', { class: 'keys-main', role: 'application', 'aria-label': 'Piano keyboard' });
    this.el = h('div', { class: 'keys' }, this.map, this.canvas);
    this.lit = new Map(); this.down = new Map(); this.held = new Set(); this.pos = whiteIndex(53); this.goal = this.pos;
    this.main = crisp(this.canvas, (g, w, hh) => this.#draw(g, w, hh)); this.over = crisp(this.map, (g, w, hh) => this.#overview(g, w, hh));
    const c = this.canvas;
    c.addEventListener('pointerdown', e => { e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } this.#press(e); });
    c.addEventListener('pointermove', e => { if (this.down.has(e.pointerId)) { const k = this.#hit(e); if (k !== this.down.get(e.pointerId)) { this.#lift(e); if (k !== null) this.#press(e); } } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) c.addEventListener(t, e => this.#lift(e));
    c.addEventListener('contextmenu', e => e.preventDefault());
    const drag = e => { const r = this.map.getBoundingClientRect(); this.#slide((e.clientX - r.left) / r.width * WHITE.length - this.count / 2, true); };
    this.map.addEventListener('pointerdown', e => { e.preventDefault(); this.map.setPointerCapture(e.pointerId); this.drag = true; drag(e); });
    this.map.addEventListener('pointermove', e => { if (this.drag) drag(e); });
    for (const t of ['pointerup', 'pointercancel']) this.map.addEventListener(t, () => { this.drag = false; });
  }
  destroy() { this.main.stop(); this.over.stop(); cancelAnimationFrame(this.raf); }
  /** White keys on screen: as many as fit well, or as the music needs while they stay playable. */
  get count() { const w = this.canvas.clientWidth || 390; return clamp(Math.max(Math.round(w / (w < 500 ? 35 : 38)), Math.min(this.span || 0, Math.floor(w / 24))), 9, 36); }
  /** The same note in an octave that is on screen. */
  fold(m) {
    const lo = WHITE[Math.ceil(this.goal - 0.01)], hi = WHITE[Math.min(WHITE.length, Math.floor(this.goal + this.count + 0.01)) - 1];
    let k = m;
    while (k < lo && k + 12 <= hi) k += 12;
    while (k > hi && k - 12 >= lo) k -= 12;
    return k;
  }

  /** The lowest and highest key of the piece. If everything between them fits, the keyboard stays where it is. */
  range(lo, hi) { this.ends = [whiteIndex(lo) - (isBlack(lo) ? 1 : 0), whiteIndex(hi)]; this.#rail(); }
  /** The strip for sliding is only there when there is something to slide to. */
  #rail() { this.map.hidden = !!this.ends && this.ends[1] - this.ends[0] + 1 <= this.count; }
  /** Where a key is on the screen: { x, y, width, height }. Null if it is outside. */
  spot(m) {
    const r = this.canvas.getBoundingClientRect(), kw = r.width / this.count, black = isBlack(m), x = (whiteIndex(m) - this.goal) * kw - (black ? kw * 0.3 : 0);
    return x < -1 || x > r.width - kw * 0.5 ? null : { x: r.x + x, y: r.y, width: black ? kw * 0.6 : kw, height: r.height };
  }
  /** Make these notes visible with the least movement. */
  focus(midis, calm = true) {
    if (!midis.length) return;
    this.wanted = midis; this.#slide(this.#aim(midis), !calm);
  }
  #aim(midis) {
    const lo = whiteIndex(Math.min(...midis)), hi = whiteIndex(Math.max(...midis)), n = this.count, pad = n > 11 ? 2 : 1;
    let g = this.goal;
    if (this.ends && this.ends[1] - this.ends[0] + 1 <= n) g = (this.ends[0] + this.ends[1] + 1 - n) / 2;
    else if (hi - lo + 1 + pad > n) g = lo;
    else { if (lo - pad < g) g = lo - pad; if (hi + pad + 1 > g + n) g = hi + pad + 1 - n; }
    return clamp(g, 0, WHITE.length - n);
  }
  #slide(goal, now) {
    this.goal = clamp(goal, 0, WHITE.length - this.count);
    if (now) { this.pos = this.goal; this.#both(); return; }
    if (this.raf) return;
    const step = () => {
      this.raf = 0;
      const d = this.goal - this.pos;
      this.pos = Math.abs(d) < 0.02 ? this.goal : this.pos + d * 0.22;
      this.#both();
      if (this.pos !== this.goal) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }
  #both() { this.main.draw(); this.over.draw(); }

  light(midi, color) { if (color) this.lit.set(midi, color); else this.lit.delete(midi); this.#both(); }
  lights(map) { this.lit = new Map(map); this.#both(); }
  /** Colour a key for a moment. */
  flash(midi, color, ms = 260) { this.light(midi, color); setTimeout(() => { if (this.lit.get(midi) === color) this.light(midi, null); }, ms); }

  #hit(e) {
    const r = this.canvas.getBoundingClientRect(), w = r.width / this.count, x = e.clientX - r.left, y = e.clientY - r.top;
    if (y < -30 || y > r.height + 40) return null;
    const i = Math.floor(x / w + this.pos), m = WHITE[clamp(i, 0, WHITE.length - 1)];
    if (y < r.height * 0.6) {
      const f = x / w + this.pos - i;
      if (f < 0.32 && isBlack(m - 1) && m > LO) return m - 1;
      if (f > 0.68 && isBlack(m + 1) && m < HI) return m + 1;
    }
    return m;
  }
  #press(e) {
    const m = this.#hit(e);
    if (m === null) return;
    const r = this.canvas.getBoundingClientRect(), y = clamp((e.clientY - r.top) / r.height, 0, 1);
    this.down.set(e.pointerId, m); this.held.add(m);
    this.opts.onDown?.(m, Math.round(62 + 42 * y));
    this.main.draw();
  }
  #lift(e) {
    if (!this.down.has(e.pointerId)) return;
    const m = this.down.get(e.pointerId);
    this.down.delete(e.pointerId);
    if (![...this.down.values()].includes(m)) this.held.delete(m);
    this.opts.onUp?.(m); this.main.draw();
  }

  #draw(g, w, hh) {
    const look = skin().keys, n = this.count, kw = w / n, bw = kw * 0.6, bh = hh * 0.6;
    if (n !== this.shown) { this.shown = n; this.#rail(); if (this.wanted) this.goal = this.pos = this.#aim(this.wanted); this.over.draw(); }       // first layout, or the phone was turned
    if (this.pos > WHITE.length - n) this.pos = this.goal = WHITE.length - n;
    const first = Math.floor(this.pos);
    g.fillStyle = look.gap; g.fillRect(0, 0, w, hh);
    for (let i = first; i <= first + n && i < WHITE.length; i++) {
      const m = WHITE[i], x = (i - this.pos) * kw, held = this.held.has(m), lit = this.lit.get(m);
      g.fillStyle = lit || (held ? look.held : look.white);
      round(g, x + 0.75, -6, kw - 1.5, hh + 4 - (held ? 0 : 2), 6); g.fill();
      if (!lit && !held) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(x + 1.5, hh - 5, kw - 3, 2.5); }
      const name = this.opts.names === 'all' || m % 12 === 0;
      if (name) { g.fillStyle = lit ? '#fff' : m % 12 === 0 ? '#5f6368' : '#7d838a'; g.font = `600 ${Math.min(13, kw * 0.36)}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(midiName(m, 0, false, m % 12 === 0), x + kw / 2, hh - 12); }
    }
    for (let i = first; i <= first + n + 1 && i < WHITE.length; i++) {
      const m = WHITE[i] - 1;
      if (m < LO || !isBlack(m)) continue;
      const x = (i - this.pos) * kw - bw / 2, held = this.held.has(m), lit = this.lit.get(m);
      g.fillStyle = lit || (held ? '#3c4043' : '#17191d'); round(g, x, -6, bw, bh + 6, 5); g.fill();
      if (!lit && !held) { g.fillStyle = 'rgba(255,255,255,.09)'; round(g, x + bw * 0.16, -6, bw * 0.68, bh - 2, 4); g.fill(); }
      if (lit && this.opts.names === 'all') { g.fillStyle = '#fff'; g.font = `600 ${Math.min(11, kw * 0.3)}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(midiName(m, this.opts.sf, false, false), x + bw / 2, bh - 8); }
    }
  }
  #overview(g, w, hh) {
    const look = skin().keys, k = w / WHITE.length;
    g.clearRect(0, 0, w, hh);
    g.fillStyle = look.rail; g.fillRect(0, hh * 0.3, w, hh * 0.4);
    g.fillStyle = look.middle; for (let i = 0; i < WHITE.length; i++) if (WHITE[i] === 60) g.fillRect(i * k, hh * 0.15, 2, hh * 0.7);
    for (const [m, c] of this.lit) { g.fillStyle = c; g.fillRect(whiteIndex(m) * k, hh * 0.1, Math.max(3, k), hh * 0.8); }
    g.strokeStyle = look.frame; g.lineWidth = 1.5; round(g, this.pos * k + 1, 1.5, this.count * k - 2, hh - 3, 4); g.stroke();
  }
}
