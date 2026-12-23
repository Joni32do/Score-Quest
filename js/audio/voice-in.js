/* The microphone as a voice: a steady stream of { t, midi, level }. */

import { VoiceTracker } from '../core/voice.js';
import { engine, mic, store } from '../app.js';

export class VoiceIn {
  async open() {
    await mic.start({ headphones: store.settings.headphones });
    this.tracker = new VoiceTracker(mic.sampleRate); this.last = -1;
    return this;
  }
  /** The newest frame or null. Call on every animation frame; it answers at most 70 times per second. */
  read() {
    if (!mic.open || engine.now - this.last < 0.0135) return null;
    const f = mic.read();
    if (!f) return null;
    this.last = f.t;
    return this.tracker.push(f.x.subarray(f.x.length - this.tracker.need), f.t);
  }
  close() { if (mic.open) mic.stop(); }
}
