/* Today: goal, streak, the plan, and what has been reached. */

import { h, put, icon, iconButton, button, ring, mark } from '../ui/dom.js';
import { app, store } from '../app.js';
import { today, streak, week, rankOf, BADGES } from '../core/coach.js';
import { planOfToday, startSession, launch } from '../session.js';
import { openSettings } from './settings.js';

const KIND = { warmup: 'flame', repair: 'target', piece: 'play', sight: 'book', ear: 'listen', sing: 'sing' };

export function todayView(root) {
  const { state } = store, d = today(state), n = streak(state), plan = planOfToday(), left = plan.items.filter(i => !(i.done >= 1)), xp = store.totalXp(), rank = rankOf(xp), hour = new Date().getHours();
  const min = left.reduce((a, i) => a + i.min, 0), fresh = !Object.keys(state.badges).length;
  put(root, 
    h('header', { class: 'head' }, h('div', null, h('h1', null, fresh ? 'Welcome' : hour < 11 ? 'Good morning' : hour < 18 ? 'Hello again' : 'Good evening'), h('p', null, fresh ? 'Play, listen, sing. Ten minutes a day are enough.' : n > 1 ? `${n} days in a row.` : 'A few minutes now make tomorrow easier.')), iconButton('gear', 'Settings', openSettings)),
    h('div', { class: 'card hero' }, ring(d.min / state.goal, { size: 104, width: 10, center: String(Math.floor(d.min)), sub: `of ${state.goal} min`, color: d.min >= state.goal ? 'var(--green)' : 'var(--accent)' }),
      h('div', { class: 'grow' }, h('b', null, d.min >= state.goal ? 'Goal reached' : n ? `${n} day${n > 1 ? 's' : ''} in a row` : 'Start your streak'), state.freezes ? h('div', null, h('small', null, `${state.freezes} spare day${state.freezes > 1 ? 's' : ''} saved, if you ever miss one`)) : null,
        h('div', { class: 'week' }, week(state).map(w => h('div', { class: [w.active && 'on', w.frozen && 'ice', w.today && 'now'].filter(Boolean).join(' '), 'aria-label': `${w.key}: ${Math.round(w.min)} minutes` }, h('i', null, w.active ? icon('check', 13) : null), w.label))))),
    h('section', null, h('div', { class: 'sec' }, h('h2', null, left.length ? 'Your session' : 'All done for today'), left.length ? h('small', null, `about ${min} min`) : null),
      h('div', { class: 'list' }, plan.items.map(i => h('button', { type: 'button', class: 'item', onclick: () => launch(i) }, h('span', { class: 'badge-ico' + (i.done >= 1 ? ' done' : '') }, icon(i.done >= 1 ? 'check' : KIND[i.kind], 22)), h('span', { class: 't' }, h('b', null, i.title), h('small', { style: { 'white-space': 'normal' } }, i.why)), h('span', { class: 'pill' }, `${i.min} min`)))),
      h('div', { style: { 'margin-top': '14px' } }, left.length ? button(left.length < plan.items.length ? 'Continue session' : 'Start session', startSession, { cls: 'primary wide', ico: 'start' }) : button('Play something you like', () => app.go('play'), { cls: 'wide' }))),
    h('section', null, h('div', { class: 'sec' }, h('h2', null, rank.name), h('small', null, `${xp} XP`)), h('div', { class: 'bar' }, h('i', { style: { width: 100 * rank.part + '%' } })), h('p', { class: 'note', style: { 'margin-top': '8px' } }, rank.next ? `${rank.next - xp} XP to the next rank. The Quest counts too.` : 'The highest rank. Now it is only about the music.')),
    h('section', null, h('div', { class: 'sec' }, h('h2', null, 'Badges'), h('small', null, `${Object.keys(state.badges).length} of ${BADGES.length}`)), h('div', { class: 'badges' }, BADGES.map(b => h('div', { class: state.badges[b[0]] ? 'got' : '', title: b[3] }, h('i', null, mark(b[1], 24)), b[2])))));
}
