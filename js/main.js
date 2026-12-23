/* The shell: tabs, start-up, offline copy. The way between screens is kept in memory on purpose:
   on an iPhone every change of the address would ask for the microphone again. */

import { h, clear, icon, toast } from './ui/dom.js';
import { app, store, engine, input, stageOpen } from './app.js';
import { settle } from './core/coach.js';
import { todayView } from './views/today.js';
import { playView } from './views/play.js';
import { listenView } from './views/listen.js';
import { singView } from './views/sing.js';

const VIEWS = { today: todayView, play: playView, listen: listenView, sing: singView }, TABS = [['today', 'Today'], ['play', 'Play'], ['listen', 'Listen'], ['sing', 'Sing']];
const root = document.querySelector('#view'), nav = document.querySelector('.tabs'), frame = document.querySelector('#app'), places = {};
let view = null;

app.go = (name, params = {}) => {
  if (view) places[view] = root.scrollTop;
  const same = view === name;
  view = name; frame.dataset.tone = name; clear(root);
  const page = h('div', { class: 'page' }); root.append(page);
  VIEWS[name](page, params);
  root.scrollTop = same || places[name] ? places[name] || 0 : 0;
  for (const b of nav.children) { const on = b.dataset.tab === name; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
};
app.refresh = () => { if (view && !stageOpen()) app.go(view); };

nav.append(...TABS.map(([id, label]) => h('button', { type: 'button', 'data-tab': id, onclick: () => { places[id] = view === id ? 0 : places[id]; app.go(id); } }, icon(id), label)), h('a', { href: 'quest/index.html' }, icon('quest'), 'Quest'));
if (settle(store.state)) setTimeout(() => toast('You missed a day. A spare day saved your streak.', 4500), 900);
store.save(); navigator.storage?.persist?.().catch(() => {});
app.go('today');

// The first touch wakes the sound, so that later taps play at once.
addEventListener('pointerup', () => { engine.setVolume(store.settings.volume); engine.start().then(() => { if (store.settings.input === 'mic') engine.route('playback'); engine.load(['piano', 'mallet']); }); }, { once: true });
if (store.settings.input === 'midi') input.connectMidi().catch(() => {});
document.addEventListener('visibilitychange', () => { if (!document.hidden && !stageOpen() && view === 'today') app.refresh(); });

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline copy not available', e));
