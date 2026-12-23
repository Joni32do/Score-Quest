/* The note being sung and how far off it is. */

import { h } from './dom.js';
import { keyLabel, clamp } from '../core/theory.js';
import { pitchWord } from '../core/voice.js';
import { centsColor } from './lane.js';

export class Readout {
  constructor() {
    this.name = h('b', null, '–'); this.needle = h('i', { style: { opacity: 0 } }); this.text = h('span');
    this.el = h('div', { class: 'readout' }, this.name, h('div', { class: 'cents', 'aria-hidden': 'true' }, this.needle), this.text);
  }
  /** `cents` from the target, from the nearest key (`free`), or null for the name alone. */
  set(midi, cents, { sf = 0, minor = false, free = false } = {}) {
    const rated = midi !== null && cents !== null;
    this.name.textContent = midi === null ? '–' : keyLabel(midi, sf, minor); this.name.style.color = rated ? centsColor(cents) : ''; this.needle.style.opacity = rated ? 1 : 0;
    if (rated) this.needle.style.left = 50 + clamp(cents, -100, 100) / 2 + '%';
    this.text.textContent = pitchWord(rated ? cents : null, free);
  }
}
