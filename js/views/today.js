/* Today: goal, streak, the plan, and what has been reached. */

import { h, put, icon, button, ring, mark, modal, toast } from '../ui/dom.js';
import { app, store } from '../app.js';
import { today, streak, week, rankOf, BADGES } from '../core/coach.js';
import { planOfToday, startSession, launch } from '../session.js';
import { head } from './settings.js';

const KIND = { warmup: 'hum', repair: 'target', piece: 'play', sight: 'book', ear: 'listen', sing: 'sing' };

export function todayView(root) {
  const { state } = store, { min } = today(state), { goal } = state, n = streak(state), { items } = planOfToday(), left = items.filter(i => !(i.done >= 1)), xp = store.totalXp(), rank = rankOf(xp), got = BADGES.filter(b => state.badges[b[0]]), hour = new Date().getHours();
  const spare = state.freezes ? `${state.freezes} spare day${state.freezes > 1 ? 's' : ''}` : '';
  put(root,
    head(!got.length ? 'Welcome' : hour < 11 ? 'Good morning' : hour < 18 ? 'Hello' : 'Good evening'),
    h('div', { class: 'card hero' }, ring(min / goal, { size: 104, width: 10, center: String(Math.floor(min)), sub: `of ${goal} min`, color: min >= goal ? 'var(--green)' : 'var(--accent)' }),
      h('div', { class: 'grow' },
        h('div', { class: 'streak' + (n ? ' lit' : '') }, icon('flame', 26), h('b', null, n), h('small', null, n === 1 ? 'day' : 'days'),
          spare && h('button', { type: 'button', class: 'spare', 'aria-label': spare, onclick: () => toast(`${spare}: a missed day will not break your streak.`, 4000) }, icon('shield', 18), state.freezes)),
        h('div', { class: 'week' }, week(state).map(w => h('div', { class: [w.active && 'on', w.frozen && 'ice', w.today && 'now'].filter(Boolean).join(' '), 'aria-label': `${w.key}: ${Math.round(w.min)} minutes` }, h('i', null, w.active ? icon('check', 13) : w.frozen ? icon('shield', 12) : null), w.label))))),
    left.length ? button(`${left.length < items.length ? 'Continue' : 'Start'} · ${left.reduce((a, i) => a + i.min, 0)} min`, startSession, { cls: 'primary wide big', ico: 'start' }) : button('All done. Play something?', () => app.go('play'), { cls: 'wide big', ico: 'check' }),
    h('div', { class: 'list' }, items.map(i => h('button', { type: 'button', class: 'item', onclick: () => launch(i) }, h('span', { class: 'badge-ico' + (i.done >= 1 ? ' done' : '') }, icon(i.done >= 1 ? 'check' : KIND[i.kind], 22)), h('span', { class: 't' }, h('b', null, i.title), i.sub && h('small', null, i.sub)), h('span', { class: 'pill' }, `${i.min} min`)))),
    h('div', { class: 'list' },
      h('div', { class: 'item' }, h('span', { class: 'badge-ico' }, icon('star', 22)), h('span', { class: 't' }, h('b', null, rank.name), h('div', { class: 'bar' }, h('i', { style: { width: 100 * rank.part + '%' } }))), h('span', { class: 'pill' }, rank.next ? `${xp} / ${rank.next} XP` : `${xp} XP`)),
      h('button', { type: 'button', class: 'item', onclick: () => showBadges(state) }, h('span', { class: 'badge-ico' }, icon('medal', 22)), h('span', { class: 't' }, h('b', null, 'Badges')), h('span', { class: 'pill' }, `${got.length} / ${BADGES.length}`), icon('next', 20))));
}
const showBadges = state => modal(h('div', { class: 'badges' }, BADGES.map(b => h('div', { class: state.badges[b[0]] ? 'got' : '' }, h('i', null, mark(b[1], 24)), h('b', null, b[2]), h('small', null, b[3])))), { title: 'Badges' });
