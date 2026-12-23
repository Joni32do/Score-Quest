/* The words with the chord pictures above them, or rows of bars for music without words. Goes along with the music. */

import { h, put, clear } from './dom.js';
import { mini } from './frets.js';
import { cutStrings } from '../core/tab.js';

const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');

export class Words {
  /** `onTap(beat)`: somebody touched a chord or a word. */
  constructor(onTap) {
    this.onTap = onTap; this.cells = []; this.chords = []; this.now = null; this.on = null;
    this.el = h('div', { class: 'words' });
    for (const e of ['wheel', 'touchmove']) this.el.addEventListener(e, () => { this.touched = performance.now(); }, { passive: true });
    this.watch = new ResizeObserver(() => { if (this.el.clientWidth !== this.width) this.#fit(); });
    this.watch.observe(this.el);
  }
  destroy() { this.watch.disconnect(); }

  /** `lines` as in core/chart.js, or those of a tab with { head }, { gap } and { strings } between them. */
  set(lines, shapes) {
    this.cells = []; this.chords = []; this.tabs = []; this.now = this.on = this.row = null;
    const picture = (i, beat, again) => {
      const c = shapes[i], el = h('button', { type: 'button', class: 'chord' + (again ? ' again' : ''), 'aria-label': `Chord ${c.name}`, onclick: () => this.onTap(beat) }, h('b', null, c.name), mini(c.hold));
      if (!again) this.chords.push({ i, beat, el });
      return el;
    };
    const cell = (c, el) => { if (c.beat !== undefined) this.cells.push({ beat: c.beat, el }); return el; };
    put(clear(this.el), lines.map(l => {
      if (l.gap) return h('div', { class: 'gap' });
      if (l.head) return h('h3', null, l.head);
      if (l.strings) { const el = h('pre'); this.tabs.push({ el, rows: l.strings }); return el; }
      if (l.bars) return h('div', { class: 'bars' }, l.bars.map(b => cell(b, h('div', { class: 'bar-box' }, b.cells.map(c => picture(c.chord, c.beat, c.again))))));
      let word = null;                                                       // the words of a tab have no beat of their own, only the one of their chord
      return h('p', { class: 'line' + (l.cells.some(c => c.chord !== undefined) ? '' : ' bare') }, l.cells.flatMap(c => {
        const at = c.beat ?? c.at, space = word ? [] : [' ', word = h('span', { class: 'word' })], syl = cell(c, h('span', { class: 'syl' }, c.chord !== undefined && picture(c.chord, at), h('span', { onclick: () => this.onTap(at) }, c.text || '\u00a0')));
        put(word, syl);
        if (!c.more) word = null;
        return space;
      }));
    }));
    this.cells.sort((a, b) => a.beat - b.beat); this.chords.sort((a, b) => a.beat - b.beat);
    this.width = 0; this.#fit();
  }
  /** Two pictures side by side must not touch, and tabs are cut to the width of the screen. */
  #fit() {
    if (!(this.width = this.el.clientWidth)) return;
    if (this.tabs.length) {
      const probe = h('pre', null, '0'.repeat(20)); probe.style.position = 'absolute'; put(this.el, probe);
      const one = probe.getBoundingClientRect().width / 20, room = Math.floor((this.width - parseFloat(getComputedStyle(this.el).paddingLeft) * 2) / one); probe.remove();
      for (const t of this.tabs) t.el.textContent = cutStrings(t.rows, room).map(part => part.join('\n')).join('\n\n');
    }
    const all = this.chords.map(c => c.el).filter(el => el.parentNode.classList.contains('syl'));
    for (const el of all) el.parentNode.style.marginLeft = '';
    let last = null;
    for (const el of all) { const r = el.getBoundingClientRect(); if (last && Math.abs(last.top - r.top) < 4 && r.left < last.right + 2) { el.parentNode.style.marginLeft = last.right + 2 - r.left + 'px'; last = el.getBoundingClientRect(); } else last = r; }
  }
  /** Where the music is. Before the start nothing is marked but the first chord. */
  follow(beat, playing, jump = false) {
    const find = list => { let hit = null; for (const c of list) { if (c.beat > beat + 0.02) break; hit = c; } return hit; }, now = playing ? find(this.cells) : null, on = find(this.chords) || this.chords[0];
    if (now !== this.now) { this.now?.el.classList.remove('now'); now?.el.classList.add('now'); this.now = now; }
    if (on !== this.on) { this.on?.el.classList.remove('on'); on?.el.classList.add('on'); this.on = on; }
    const line = (now || on)?.el.closest('.line, .bars');
    if (!line || (line === this.row && !jump)) return;
    this.row = line;
    if (!jump && (!playing || performance.now() - (this.touched || -1e9) < 3000)) return;                    // the reader is scrolling
    this.el.scrollTo({ top: line.offsetTop - Math.max(8, (this.el.clientHeight - line.offsetHeight) / 2), behavior: jump || calm?.matches ? 'auto' : 'smooth' });
  }
  /** How a chord went: 'hit', 'late' or 'miss'. */
  mark(i, state) { const c = this.chords.find(x => x.i === i); if (c) c.el.dataset.state = state; }
  clearMarks() { for (const c of this.chords) delete c.el.dataset.state; }
}
