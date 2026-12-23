/* The shell: tabs, start-up, offline copy. The way between screens is kept in memory on purpose:
   on an iPhone every change of the address would ask for the microphone again. */

import { h, clear, icon, toast } from './ui/dom.js';
import { app, store, engine, input, stageOpen, moveOn } from './app.js';
import { settle, dayKey } from './core/coach.js';
import { todayView } from './views/today.js';
import { playView } from './views/play.js';
import { listenView } from './views/listen.js';
import { singView } from './views/sing.js';

const VIEWS = { today: todayView, play: playView, listen: listenView, sing: singView }, TABS = [['today', 'Today'], ['play', 'Play'], ['listen', 'Listen'], ['sing', 'Sing']];
const root = document.querySelector('#view'), nav = document.querySelector('.tabs'), frame = document.querySelector('#app'), places = {};
let view = null, day = null, touched = false;

app.go = (name, params = {}) => {
  if (view) places[view] = root.scrollTop;
  moveOn();
  view = name; frame.dataset.tone = name; clear(root);
  const page = h('div', { class: 'page' }); root.append(page);
  VIEWS[name](page, params);
  root.scrollTop = places[name] || 0;
  for (const b of nav.children) { const on = b.dataset.tab === name; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
};
app.refresh = () => { if (view && !stageOpen()) app.go(view); };
/** At the start and whenever the app comes back: a phone keeps it open for days. */
function wake() {
  if (dayKey() !== day) {
    day = dayKey(); const n = settle(store.state); store.save();
    if (n) setTimeout(() => toast(`${n === 1 ? 'A spare day' : 'Two spare days'} saved your streak.`, 4500), 900);
  }
  if (view === 'today') app.refresh();
}

nav.append(...TABS.map(([id, label]) => h('button', { type: 'button', 'data-tab': id, onclick: () => (view === id ? root.scrollTo({ top: 0, behavior: 'smooth' }) : app.go(id)) }, icon(id), label)), h('a', { href: 'quest/index.html' }, icon('quest'), 'Quest'));
view = 'today'; wake(); navigator.storage?.persist?.().catch(() => {});

// The first touch wakes the sound, so that later taps play at once.
addEventListener('pointerup', () => { touched = true; engine.setVolume(store.settings.volume); engine.start().then(() => { if (store.settings.input === 'mic') engine.route('playback'); engine.load(['piano', 'mallet']); }); }, { once: true });
if (store.settings.input === 'midi') input.connectMidi().catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
addEventListener('pageshow', e => { if (e.persisted) wake(); });               // back from the quest

/* The offline copy. The app always starts from it at once; when a newer version has arrived, it is loaded at a moment that disturbs nobody. */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const sw = navigator.serviceWorker;
  let had = !!sw.controller, ready = false, reg = null;
  const renew = () => { if (!ready || stageOpen() || document.querySelector('.scrim') || Date.now() - (sessionStorage.renewed || 0) < 6e4) return; sessionStorage.renewed = Date.now(); location.reload(); };
  const fresh = () => { ready = true; if (!touched) renew(); };
  sw.addEventListener('message', e => { if (e.data === 'new version') fresh(); });
  sw.addEventListener('controllerchange', () => { if (had) fresh(); had = true; });      // the very first one is no news
  document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (ready) return renew(); reg?.update().catch(() => {}); sw.controller?.postMessage('check'); });
  sw.register('sw.js').then(r => { reg = r; sw.controller?.postMessage('check'); }).catch(e => console.warn('offline copy not available', e));
}
