/* The shell: tabs, start-up, offline copy. The way between screens is kept in memory on purpose:
   on an iPhone every change of the address would ask for the microphone again. */

import { h, put, clear, icon, toast, modal, button } from './ui/dom.js';
import { app, store, engine, input, stageOpen, moveOn, meet } from './app.js';
import { settle, dayKey } from './core/coach.js';
import { AREAS, unknown, tabsOf } from './core/guide.js';
import { tool } from './ui/cards.js';
import { welcomeView } from './views/welcome.js';
import { todayView } from './views/today.js';
import { playView } from './views/play.js';
import { listenView } from './views/listen.js';
import { singView } from './views/sing.js';

const VIEWS = { welcome: welcomeView, today: todayView, play: playView, listen: listenView, sing: singView }, NAMES = { today: 'Today', play: 'Play', listen: 'Listen', sing: 'Sing', quest: 'Quest', more: 'More' };
const root = document.querySelector('#view'), nav = document.querySelector('.tabs'), frame = document.querySelector('#app'), places = {}, deep = {};
let view = null, day = null, touched = false;

/** `all`: the page with all songs, one level below. A section stays there until its button is touched again. */
app.go = (name, { all = deep[name], ...params } = {}) => {
  if (!store.settings.me) name = 'welcome';
  if (view) places[view + (deep[view] || '')] = root.scrollTop;
  moveOn();
  view = name; deep[name] = all; frame.dataset.tone = name; clear(root);
  if (name !== 'welcome' && name !== 'today') meet(name === 'play' ? params.on || store.settings.on : name);
  const page = h('div', { class: 'page' }); root.append(page);
  VIEWS[name](page, { ...params, all });
  root.scrollTop = places[name + (all || '')] || 0;
  bar();
};
app.refresh = () => { if (view && !stageOpen()) app.go(view); };
/** The bar below begins short and grows with what is used. */
function bar() {
  const at = nav.contains(document.activeElement) && document.activeElement.dataset.tab;
  nav.hidden = view === 'welcome';
  put(clear(nav), tabsOf(store.state).map(id => {
    const inside = [icon(id), NAMES[id]];
    if (id === 'quest') return h('a', { href: 'quest/index.html' }, inside);
    return h('button', { type: 'button', 'data-tab': id, class: id === view ? 'on' : '', 'aria-current': id === view && 'page', onclick: () => (id === 'more' ? more() : view !== id ? app.go(id) : deep[id] ? app.go(id, { all: '' }) : root.scrollTo({ top: 0, behavior: 'smooth' })) }, inside);
  }));
  if (at) nav.querySelector(`[data-tab=${at}]`)?.focus({ preventScroll: true });
}
/** Everything that has not been opened yet, each with one sentence. */
function more() {
  const open = id => () => { meet(id); m.close(); if (id === 'piano' || id === 'guitar') { store.set('on', id); app.go('play', { all: '' }); } else app.go(id); };
  const m = modal(h('div', { class: 'ask' }, h('div', { class: 'list' }, unknown(store.state).map(a => tool(a.ico, a.title, a.text, a.id === 'quest' ? () => meet('quest') : open(a.id), { tone: { piano: 'play', guitar: 'play' }[a.id] || a.id, href: a.id === 'quest' && 'quest/index.html' }))),
    button('Show everything', () => { for (const a of AREAS) meet(a.id); m.close(); app.refresh(); }, { cls: 'quiet' })), { title: 'More' });
}
/** At the start and whenever the app comes back: a phone keeps it open for days. */
function wake() {
  if (dayKey() !== day) {
    day = dayKey(); const n = settle(store.state); store.save();
    if (n) setTimeout(() => toast(`${n === 1 ? 'A spare day' : 'Two spare days'} saved your streak.`, 4500), 900);
  }
  if (view === 'today') app.refresh();
}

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
