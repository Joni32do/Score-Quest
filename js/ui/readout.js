/* The note being sung and how far off it is. */

import { h } from './dom.js';
import { midiName, clamp } from '../core/theory.js';
import { centsColor } from './lane.js';

export class Readout {
  constructor() {
    this.name = h('b', null, '–'); this.needle = h('i', { style: { opacity: 0 } }); this.text = h('span');
    this.el = h('div', { class: 'readout' }, this.name, h('div', { class: 'cents', 'aria-hidden': 'true' }, this.needle), this.text);
  }
  /** `cents` from the target, or from the nearest key when there is no target. */
  set(midi, cents, { sf = 0, minor = false, target = true } = {}) {
    if (midi === null) { this.name.textContent = '–'; this.name.style.color = ''; this.text.textContent = ''; this.needle.style.opacity = 0; return; }
    this.name.textContent = midiName(midi, sf, minor); this.name.style.color = centsColor(cents); this.needle.style.opacity = 1;
    this.needle.style.left = 50 + clamp(cents, -100, 100) / 2 + '%';
    const a = Math.abs(cents);
    this.text.textContent = a <= 20 ? (target ? 'On it' : 'In tune') : `${a > 60 && target ? '' : 'a bit '}${cents > 0 ? 'high' : 'low'}`;
  }
}
