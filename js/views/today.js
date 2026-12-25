/* Today: the one thing to do now. Everything else keeps quiet: the plan and the progress open when they are touched, and new parts of the app are offered one by one. */

import { h, put, icon, iconButton, ring, mark, modal } from '../ui/dom.js';
import { app, store, meet } from '../app.js';
import { hero, tool } from '../ui/cards.js';
import { today, streak, week, rankOf, experience, BADGES } from '../core/coach.js';
import { news, decline } from '../core/guide.js';
import { planOfToday, startSession, launch } from '../session.js';
import { head } from './settings.js';

const KIND = { first: 'play', warmup: 'hum', repair: 'target', piece: 'play', sight: 'book', ear: 'listen', sing: 'sing', range: 'sing', tuner: 'tune', changes: 'swap' };
const pic = i => (i.kind === 'piece' && i.go.view === 'guitar' ? 'guitar' : KIND[i.kind]), toneOf = i => ({ listen: 'listen', sing: 'sing', song: 'sing', range: 'sing' }[i.go.view] || 'play');
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
let unfolded = false;          // the list of today stays open once it was opened

export function todayView(root) {
  const { state } = store, { items } = planOfToday(), left = items.filter(i => !(i.done >= 1)), [now] = left, minutes = left.reduce((a, i) => a + i.min, 0), hour = new Date().getHours(), begun = experience(state) > 0, extra = left.length < items.length && news(state);       // something new only after something is done
  const dots = h('div', { class: 'dots', 'aria-label': `${items.length - left.length} of ${items.length} done` }, items.map(i => h('i', { class: i.done >= 1 ? 'ok' : i === now ? 'on' : '' })));
  put(root,
    head(!begun ? 'Welcome' : hour < 11 ? 'Good morning' : hour < 18 ? 'Hello' : 'Good evening'),
    now ? hero({ ico: pic(now), title: now.title, text: now.sub, tone: toneOf(now), run: startSession, label: left.length < items.length ? 'Go on' : 'Start', more: dots })
      : hero({ ico: 'check', title: 'Done for today', text: 'See you tomorrow. Or just play something.', tone: 'sing', label: 'Play something', run: () => app.go(store.settings.me === 'sing' ? 'sing' : 'play', { all: '' }), more: dots }),
    begun && h('button', { type: 'button', class: 'card go slim', 'aria-label': 'Your progress', onclick: showProgress }, h('span', { class: 'streak lit' }, icon('flame', 24), h('b', null, streak(state))), h('div', { class: 'week' }, weekDots(state)), icon('next', 20)),
    extra && h('section', { class: 'news' }, h('h2', null, 'New for you'), h('div', { class: 'card go' }, tool(extra.ico, extra.title, extra.text, () => tryOut(extra), { tone: { piano: 'play', guitar: 'play', tabs: 'play', files: 'play', hum: 'listen', video: 'sing' }[extra.id] || extra.id, end: null }), iconButton('close', 'Not now', () => { decline(state, extra.id); store.save(); app.refresh(); }))),
    begun && items.length > 1 && h('details', { class: 'more plan', open: unfolded, ontoggle: e => { unfolded = e.target.open; } }, h('summary', null, now ? `Today: ${left.length} ${left.length === 1 ? 'step' : 'steps'}, ${minutes} min` : 'Today'),
      h('div', { class: 'list' }, items.map(i => tool(i.done >= 1 ? 'check' : pic(i), i.title, i.sub, () => launch(i), { tone: toneOf(i), end: h('span', { class: 'pill' }, `${i.min} min`) })))));
}
/** The offer is taken: the part gets its place in the app and opens. */
function tryOut({ id, area }) {
  meet(id);
  if (id === 'quest') return void (location.href = 'quest/index.html');
  if (id === 'piano' || id === 'guitar') { store.set('on', id); return app.go('play', { all: '' }); }
  if (area === 'piano' || area === 'guitar') { store.set('on', area); if (id === 'tabs') { store.state.shelf.guitar = 'tabs'; store.save(); } return app.go('play', { all: id === 'tabs' ? 'guitar' : '' }); }
  app.go(area || id, { all: '', open: id });
}

const weekDots = state => week(state).map(w => h('div', { class: [w.active && 'on', w.frozen && 'ice', w.today && 'now'].filter(Boolean).join(' '), 'aria-label': `${w.key}: ${Math.round(w.min)} minutes` }, h('i', null, w.active ? icon('check', 13) : w.frozen ? icon('shield', 12) : null), w.label));
/** Streak, rank and badges: for those who want to know. */
function showProgress() {
  const { state } = store, { min } = today(state), { goal, freezes } = state, n = streak(state), xp = store.totalXp(), rank = rankOf(xp), got = b => state.badges[b[0]], open = BADGES.filter(b => !got(b)), soon = 3 - (BADGES.length - open.length) % 3, badge = b => h('div', { class: got(b) ? 'got' : '' }, h('i', null, mark(b[1], 24)), h('b', null, b[2]), h('small', null, b[3]));
  modal(h('div', { class: 'ask' },
    h('div', { class: 'hero' }, ring(min / goal, { size: 104, width: 10, center: String(Math.floor(min)), sub: `of ${goal} min`, color: min >= goal ? 'var(--green)' : 'var(--accent)' }),
      h('div', { class: 'grow' }, h('div', { class: 'streak' + (n ? ' lit' : '') }, icon('flame', 26), h('b', null, n), h('small', null, `${days(n).split(' ')[1]} in a row`)), h('div', { class: 'week' }, weekDots(state)))),
    freezes > 0 && h('p', { class: 'note' }, `You may miss ${freezes === 1 ? 'one day' : 'two days'}. The streak goes on.`),
    h('div', null, h('div', { class: 'label' }, h('b', null, rank.name), rank.next ? `${xp} / ${rank.next} XP` : `${xp} XP`), h('div', { class: 'bar' }, h('i', { style: { width: 100 * rank.part + '%' } }))),
    h('div', { class: 'badges' }, BADGES.filter(got).map(badge), open.slice(0, soon).map(badge)),
    open.length > soon && h('details', { class: 'more' }, h('summary', null, 'All badges'), h('div', { class: 'badges' }, open.slice(soon).map(badge)))), { title: 'Your progress' });
}
