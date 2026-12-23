/* Singing along with a YouTube video, or with nothing at all. The app cannot know the melody here, so it rates
   intonation: whether the notes fit each other and are held steadily. A good take can become the guide melody.
   While a video plays, the app itself makes no sound, as YouTube's rules ask. */

import { h, put, clear, icon, iconButton, button, segmented, modal, toast } from '../ui/dom.js';
import { themeButton } from '../ui/theme.js';
import { engine, store, awake, openStage, closeStage, askHeadphones, knowsHeadphones } from '../app.js';
import { label } from './settings.js';
import { Lane } from '../ui/lane.js';
import { Readout } from '../ui/readout.js';
import { showResult } from '../ui/result.js';
import { VoiceIn } from '../audio/voice-in.js';
import { freeIntonation, segmentNotes, SingScorer } from '../core/voice.js';
import { recordSing } from '../core/coach.js';

let api = null;
const loadApi = () => (api ||= new Promise((ok, no) => {
  const fail = () => { api = null; el.remove(); no(new Error('YouTube could not be reached. Are you online?')); }, el = h('script', { src: 'https://www.youtube.com/iframe_api', onerror: fail }), late = setTimeout(fail, 15000);
  globalThis.onYouTubeIframeAPIReady = () => { clearTimeout(late); ok(globalThis.YT); };
  put(document.head, el);
}));
const ERRORS = { 2: 'This link is not valid.', 5: 'This video does not play here.', 100: 'This video is private or was deleted.', 101: 'This video plays only on YouTube itself. Try a lyric video or a karaoke version.', 153: 'YouTube refused to play here.' };
ERRORS[150] = ERRORS[101];

class Take {
  constructor({ title, video = null }) {
    this.video = video; this.entry = video && store.state.videos.find(v => v.id === video); this.voice = new VoiceIn(); this.on = false; this.frames = []; this.scorer = null; this.clockAt = 0; this.est = 0;
    this.lane = new Lane(() => this.time(), { head: video && this.entry?.guide ? 0.3 : 0.8, span: 7 }); this.read = new Readout(); this.say = h('div', { class: 'say', 'aria-live': 'polite' });
    this.main = h('button', { type: 'button', class: 'main-btn', onclick: () => (this.on ? this.finish() : this.begin()) }); this.name = h('b', null, title); this.box = video ? h('div', { class: 'video' }) : null;
    this.stage = h('div', { class: 'stage sing-stage' + (video ? ' with-video' : ''), 'data-tone': 'sing', role: 'dialog', 'aria-label': title }, h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, this.name), video ? iconButton('gear', 'Options', () => this.options()) : themeButton()),
      this.box, this.read.el, h('div', { class: 'lane-wrap' }, this.lane.canvas), h('div', { class: 'dock-row' }, this.say, this.main));
    openStage(this.stage, () => { cancelAnimationFrame(this.raf); this.on = false; this.voice.close(); this.lane.destroy(); this.player?.destroy?.(); this.closed = true; awake(false); }, () => { if (this.on) this.finish(); else this.voice.close(); });
    this.#idle(); if (video) this.#load();
  }
  #idle(text) { put(clear(this.main), icon(this.on ? 'check' : 'sing', 26)); this.main.setAttribute('aria-label', this.on ? 'Finish and rate' : 'Start listening to me'); this.main.classList.toggle('run', this.on); if (text !== null) put(clear(this.say), text || (this.video ? 'Tap the microphone, then start the video' : 'Tap the microphone and sing')); }

  async #load() {
    const src = new URL('https://www.youtube.com/embed/' + this.video);
    for (const [k, v] of Object.entries({ enablejsapi: 1, playsinline: 1, rel: 0, origin: location.origin })) src.searchParams.set(k, v);
    const frame = h('iframe', { src: src.href, title: 'YouTube player', allow: 'autoplay; encrypted-media; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin', allowfullscreen: true });
    put(this.box, frame);
    try {
      const YT = await loadApi();
      if (this.closed) return;
      this.player = new YT.Player(frame, { events: {
        onReady: () => { const t = this.player.getVideoData?.()?.title; if (t) this.name.textContent = t; this.#remember(t); },
        onStateChange: e => { this.playing = e.data === 1; if (this.playing && this.on) put(clear(this.say), 'Listening …'); if (e.data === 0 && this.on) this.finish(); },
        onError: e => { put(clear(this.say), ERRORS[e.data] || ERRORS[5]); toast(ERRORS[e.data] || ERRORS[5], 6000); this.failed = true; },
      } });
    } catch (e) { if (!this.closed) put(clear(this.say), e.message); }
  }
  #remember(title) {
    const list = store.state.videos; this.entry = list.find(v => v.id === this.video);
    if (!this.entry) { this.entry = { id: this.video, title: title || '', added: Date.now() }; list.unshift(this.entry); if (list.length > 40) list.length = 40; } else if (title) this.entry.title = title;
    store.save(); this.#guide();
  }
  #guide() { const g = this.entry?.guide; this.lane.head = g ? 0.3 : 0.8; this.lane.setTargets(g ? g.map(([t, dur, midi]) => ({ t, dur, midi })) : []); this.lane.draw(); }

  /** Seconds: the position of the video, or since the start. The player reports its time only now and then, so it is carried on in between. */
  time() {
    const now = performance.now() / 1000, dt = now - (this.tick || now);
    this.tick = now;
    if (!this.video) return this.on ? engine.now - this.t0 : this.est;
    if (!this.player?.getCurrentTime) return this.est;
    const t = this.player.getCurrentTime() || 0;
    if (this.playing) this.est += dt * (this.player.getPlaybackRate?.() || 1);
    if (t !== this.said) { this.said = t; this.est += Math.abs(t - this.est) > 0.4 ? t - this.est : (t - this.est) * 0.15; }
    return this.est;
  }

  async begin() {
    if (this.busy) return; this.busy = true;
    try {
      if (this.video && !knowsHeadphones()) { this.player?.pauseVideo?.(); if (!(await askHeadphones()) || this.closed) return; }      // nothing may cover a playing video
      if (!(await this.voice.open(() => { if (this.on) this.finish(); }))) return;
    } catch (e) { return toast(e.message, 6000); } finally { this.busy = false; }
    this.on = true; this.frames = []; this.lane.reset(); this.t0 = engine.now; this.began = performance.now(); this.scorer = this.entry?.guide ? new SingScorer(this.lane.targets) : null; awake(true);
    this.#idle(this.video ? (this.playing ? 'Listening …' : 'Now start the video') : 'Listening …'); this.raf = requestAnimationFrame(this.frame);
  }
  frame = () => {
    if (!this.on) return;
    this.raf = requestAnimationFrame(this.frame);
    const now = this.time(), heard = this.voice.read(), last = heard.at(-1)?.t;
    if (!this.video || this.playing) for (const f of heard) {
      const t = now - (last - f.t), x = { ...f, t }, live = this.scorer?.push(x); this.frames.push(x);
      const near = live && f.midi !== null ? live.target.midi + live.cents / 100 : f.midi;
      this.lane.add(this.scorer ? t - this.scorer.lag : t, near, live ? live.cents : f.midi === null ? null : 100 * (f.midi - Math.round(f.midi)));
      this.read.set(near, live ? live.cents ?? 0 : this.scorer || f.midi === null ? null : 100 * (f.midi - Math.round(f.midi)), { free: !live });
      if (!this.scorer) this.lane.autoRange(); else if (this.frames.length % 120 === 0) this.scorer.findLag();
      if (this.frames.length % 90 === 0 && !this.scorer) { const r = freeIntonation(this.frames.slice(-1800)); if (r) put(clear(this.say), h('span', null, h('b', null, r.score + '%'), ' in tune')); }
    }
    this.lane.draw();
  };
  finish() {
    if (!this.on) return;
    this.on = false; cancelAnimationFrame(this.raf); this.player?.pauseVideo?.(); this.voice.close(); awake(false); this.read.set(null); this.#idle();
    const secs = (performance.now() - this.began) / 1000, free = freeIntonation(this.frames), r = this.scorer ? this.scorer.result() : free;
    if (!r || (this.scorer && r.sung < 0.1)) { put(clear(this.say), 'Too little singing to rate'); return; }
    const id = this.video ? 'yt-' + this.video : 'free', count = this.scorer ? r.notes.length : r.notes, got = recordSing(store.state, { id, kind: 'song', score: r.score, notes: count, seconds: secs, whole: count >= 20 });
    if (this.entry) this.entry.best = Math.max(this.entry.best || 0, count >= 20 ? r.score : 0);
    store.save();
    const actions = [['Again', () => {}, 'primary']];
    if (this.video && free && !this.scorer) actions.push(['Keep as guide', () => this.#keep(free.offset / 100)]);
    actions.push(['Close', () => closeStage()]);
    showResult({ score: r.score, tone: 'sing', title: r.score >= 85 ? 'Very well in tune' : r.score >= 65 ? 'Mostly in tune' : 'Keep going', text: this.scorer ? null : r.wobble < 18 ? 'Your notes are steady.' : 'Hold the notes a little steadier.', stats: [[count, 'notes']], reward: got, actions });
  }
  /** Turn a take into targets: every note moves to the nearest key, in the tuning of the recording. */
  #keep(offset) { this.entry.guide = segmentNotes(this.frames, { minDur: 0.13 }).map(n => [+n.t.toFixed(2), +n.dur.toFixed(2), +(Math.round(n.midi - offset) + offset).toFixed(2)]); store.save(); this.#guide(); toast('Saved. Now sing along with your own notes.', 3500); }

  options() {
    this.player?.pauseVideo?.();                                     // nothing may cover a playing video
    const url = 'https://music.youtube.com/watch?v=' + this.video, rates = (this.player?.getAvailablePlaybackRates?.() || [1]).filter(r => r >= 0.5 && r <= 1);
    const m = modal(h('div', { class: 'ask options' },
      rates.length > 1 && [label('Speed'), segmented(rates.map(r => [r, Math.round(r * 100) + '%']), this.player.getPlaybackRate(), r => this.player.setPlaybackRate(r), 'Speed')],
      this.entry?.guide && button('Forget the guide melody', () => { delete this.entry.guide; store.save(); this.#guide(); m.close(); }),
      h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener' }, icon('share', 20), h('span', null, 'Open in YouTube Music')),
      h('p', { class: 'note' }, 'Video too quiet? Play the song on another device and use “Just sing”.'),
      button('Remove from the list', () => { store.state.videos = store.state.videos.filter(v => v.id !== this.video); store.save(); m.close(); closeStage(); }, { cls: 'quiet danger' })), { title: 'Options', extra: themeButton(), tone: 'sing' });
  }
}
export const openVideo = id => new Take({ title: store.state.videos.find(v => v.id === id)?.title || 'YouTube', video: id });
export const openFree = () => new Take({ title: 'Just sing' });
