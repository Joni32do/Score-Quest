/* The microphone as a voice: a steady stream of { t, midi, level }. */

import { VoiceTracker } from '../core/voice.js';
import { mic, store } from '../app.js';

export class VoiceIn {
  /** `lost` is called when the system takes the microphone away. False if the exercise was closed in the meantime. */
  async open(lost) {
    this.using = true;
    await mic.start({ headphones: !!store.settings.headphones });
    if (!this.using || !mic.open) return false;
    this.tracker = new VoiceTracker(mic.sampleRate); mic.onlost = lost;
    return true;
  }
  /** The new frames, oldest first: usually one, none if nothing new has arrived. Call on every animation frame. `want(t)`: the note to listen for, see VoiceTracker. */
  read(want = () => null) { return this.using && mic.open ? mic.looks(this.tracker.need).map(f => this.tracker.push(f.x, f.t, want(f.t))) : []; }
  /** Also stops a microphone that is still being opened. */
  close() { if (this.using) { this.using = false; mic.stop(); } }
}
