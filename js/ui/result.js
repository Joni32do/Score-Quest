/* The page after an exercise: how it went, what was earned, what comes next. */

import { h, modal, ring, confetti, button, mark } from './dom.js';
import { engine, store } from '../app.js';
import { today, rankOf } from '../core/coach.js';

/**
 * `reward`: what the coach returned. `actions`: [[label, run, 'primary' | 'quiet' | ''], …], the first one is the main one.
 * `retry` runs when the page is dismissed without a choice.
 */
export function showResult({ score = null, title, text, stats = [], reward = {}, actions = [], tone = 'play', extra = null, onclose }) {
  const badges = reward.badges || [], party = badges.length || reward.goalReached || reward.ahead, day = today(store.state), goal = store.state.goal, xp = store.totalXp(), rank = rankOf(xp), up = reward.xp && rankOf(xp - reward.xp).name !== rank.name;
  let chosen = null;
  if (party || up) confetti();
  if (engine.ctx) engine.chime(party || up ? 'great' : score === null || score >= 60 ? 'good' : 'bad');
  const m = modal(h('div', { class: 'result', 'data-tone': tone },
    score !== null ? ring(score / 100, { size: 116, width: 10, center: score + '%', color: score >= 80 ? 'var(--green)' : score >= 60 ? 'var(--accent)' : 'var(--amber)' }) : null,
    h('h2', null, title), text && h('p', { class: 'comment' }, text),
    h('div', { class: 'stats' }, stats.map(([v, l]) => h('span', null, h('b', null, v), l)), reward.xp ? h('span', null, h('b', null, '+' + reward.xp), 'XP') : null),
    extra,
    up && h('div', { class: 'earned' }, h('i', null, '★'), h('div', null, h('b', null, `New rank: ${rank.name}`))),
    badges.map(b => h('div', { class: 'earned' }, h('i', null, mark(b[1], 26)), h('div', null, h('b', null, b[2]), h('div', null, h('small', null, b[3]))))),
    h('div', { style: { width: '100%' } }, h('div', { class: 'bar' }, h('i', { style: { width: Math.min(100, 100 * day.min / goal) + '%' } })), h('p', { class: 'note', style: { 'margin-top': '6px' } }, day.min >= goal ? `Daily goal reached: ${Math.floor(day.min)} minutes today.` : day.min < 1 ? `The first of ${goal} minutes today.` : `${Math.floor(day.min)} of ${goal} minutes today.`)),
    h('div', { class: 'actions' }, actions.map(([label, run, look], i) => button(label, () => { chosen = run; m.close(); }, { cls: look ?? (i ? '' : 'primary') }))),
  ), { onclose: () => (chosen ? chosen() : onclose?.()) });
  return m;
}
