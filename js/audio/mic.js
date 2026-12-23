/* The microphone: permission, iOS routing and raw samples. */

export class MicError extends Error {}

export class Mic {
  constructor(engine) { this.engine = engine; this.stream = null; this.last = -1; }
  get open() { return !!this.stream && this.stream.getAudioTracks().some(t => t.readyState === 'live'); }

  /**
   * Ask for the microphone. With headphones the raw signal is best. Without them the phone hears its own
   * loudspeaker, so echo cancellation helps, at the cost of a thinner sound.
   */
  async start({ headphones = true } = {}) {
    if (this.open && this.headphones === headphones) return this;
    this.stop(false);
    if (!navigator.mediaDevices?.getUserMedia) throw new MicError(globalThis.isSecureContext ? 'This browser gives web pages no microphone.' : 'The microphone only works over https.');
    const { engine } = this;
    await engine.start();
    engine.route('play-and-record');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !headphones, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
    } catch (e) {
      engine.route('playback');
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') throw new MicError('The microphone is blocked. Allow it for this site, then try again. On iPhone: Settings, Apps, Safari, Microphone.');
      if (e.name === 'NotFoundError') throw new MicError('No microphone found.');
      throw new MicError('The microphone could not be opened. Another app may be using it.');
    }
    this.headphones = headphones;
    const { ctx } = engine;
    if (ctx.state !== 'running') await ctx.resume().catch(() => {});
    this.source = ctx.createMediaStreamSource(this.stream);
    const size = ctx.sampleRate > 70000 ? 16384 : 8192;                // about 0.17 s; each listener takes the newest part it needs
    this.buf = new Float32Array(size);
    this.node = ctx.createAnalyser(); this.node.fftSize = size; this.node.smoothingTimeConstant = 0;
    // Safari only runs nodes that lead to the output, so connect through a silent gain.
    this.mute = ctx.createGain(); this.mute.gain.value = 0;
    this.source.connect(this.node); this.node.connect(this.mute); this.mute.connect(ctx.destination);
    this.stream.getAudioTracks()[0].onended = () => { this.onlost?.(); };
    this.last = -1;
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

  stop(route = true) {
    if (this.stream) {
      this.stream.getTracks().forEach(t => { t.onended = null; t.stop(); });
      try { this.source.disconnect(); this.node.disconnect(); this.mute.disconnect(); } catch { /* closed already */ }
    }
    this.stream = null;
    if (route) this.engine.route('playback');
  }
}
