/* The microphone: permission, iOS routing and raw samples. */

import { clamp } from '../core/theory.js';

export class MicError extends Error {}

export class Mic {
  constructor(engine) { this.engine = engine; this.stream = null; this.last = -9; this.turn = 0; this.asking = null; this.onlost = null; }
  get open() { return !!this.stream && this.stream.getAudioTracks().some(t => t.readyState === 'live'); }

  /**
   * Ask for the microphone. With headphones the raw signal is best. Without them the phone hears its own
   * loudspeaker, so echo cancellation helps, at the cost of a thinner sound.
   * If `stop` is called while the question is still on the screen, the late microphone is switched off at once: check `open`.
   */
  start({ headphones = true } = {}) {
    if (this.open && this.headphones === headphones) return Promise.resolve(this);
    if (this.asking?.headphones === headphones) return this.asking.done;                 // a second tap
    this.stop(false);
    const ask = this.asking = { headphones };
    ask.done = this.#open(headphones, this.turn).finally(() => { if (this.asking === ask) this.asking = null; });
    return ask.done;
  }
  async #open(headphones, turn) {
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError(globalThis.isSecureContext ? 'This browser has no microphone for web pages.' : 'The microphone only works over https.');
    const { engine } = this;
    await engine.start();
    if (turn !== this.turn) return this;
    engine.route('play-and-record');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !headphones, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    } catch (e) {
      if (turn !== this.turn) return this;
      engine.route('playback');
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw new MicError('The microphone is blocked. Allow it for this site and try again. iPhone: Settings, Apps, Safari, Microphone.');
      if (e.name === 'NotFoundError') throw new MicError('No microphone found.');
      throw new MicError('The microphone could not be opened. Another app may be using it.');
    }
    if (turn !== this.turn) { stream.getTracks().forEach(t => t.stop()); return this; }
    this.stream = stream; this.headphones = headphones;
    const { ctx } = engine;
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    this.source = ctx.createMediaStreamSource(this.stream);
    const size = ctx.sampleRate > 70000 ? 16384 : 8192;                // about 0.17 s; each listener takes the newest part it needs
    this.buf = new Float32Array(size);
    this.node = ctx.createAnalyser(); this.node.fftSize = size; this.node.smoothingTimeConstant = 0;
    // Safari only runs nodes that lead to the output, so connect through a silent gain.
    this.mute = ctx.createGain(); this.mute.gain.value = 0;
    this.source.connect(this.node); this.node.connect(this.mute); this.mute.connect(ctx.destination);
    this.stream.getAudioTracks()[0].onended = () => { const tell = this.onlost; this.stop(); tell?.(); };
    this.last = -9;
    return this;
  }
  get sampleRate() { return this.engine.ctx.sampleRate; }

  /** The newest samples and their time, or null if nothing new has arrived. */
  read() {
    if (!this.stream) return null;
    const t = this.engine.now;
    if (t === this.last) return null;
    this.last = t;
    this.node.getFloatTimeDomainData(this.buf);
    return { x: this.buf, t };
  }

  /**
   * The newest sound in looks of `size` samples, about 60 per second, which is what the ears are tuned to. A phone in
   * low power mode draws only 30 pictures per second, so then the older half comes along as a look of its own.
   */
  looks(size) {
    const since = this.engine.now - this.last;
    if (since >= 0 && since < 0.0135) return [];
    const f = this.read();
    if (!f) return [];
    const hop = Math.round(this.sampleRate / 60), room = Math.floor((f.x.length - size) / hop), n = since > 0 && since < 1 ? clamp(Math.round(since * 60), 1, Math.min(4, room + 1)) : 1, out = [];
    for (let k = n - 1; k >= 0; k--) out.push({ x: f.x.subarray(f.x.length - size - k * hop, f.x.length - k * hop), t: f.t - k * hop / this.sampleRate });
    return out;
  }

  stop(route = true) {
    this.turn++; this.asking = null; this.onlost = null;
    if (this.stream) {
      this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
      try { this.source.disconnect(); this.node.disconnect(); this.mute.disconnect(); } catch { /* closed already */ }
    }
    this.stream = null;
    if (route) this.engine.route('playback');
  }
}
