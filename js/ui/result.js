/* The page after an exercise: how it went, what was earned, what comes next. */

import { h, modal, ring, confetti, button, mark } from './dom.js';
import { engine, store } from '../app.js';
import { rankOf } from '../core/coach.js';

/**
 * `reward`: what the coach returned. `actions`: [[label, run, 'primary' | 'quiet' | ''], …], the first one is the main one.
 * `onclose` runs when the page is dismissed without a choice. Confetti is for the great moments only: a badge, the daily goal, a new rank, or a `party`.
 */
export function showResult({ score = null, title, text, stats = [], reward = {}, actions = [], tone = 'play', extra = null, party = false, onclose }) {
  const badges = reward.badges || [], xp = store.totalXp(), rank = rankOf(xp), up = reward.xp && rankOf(xp - reward.xp).name !== rank.name, great = party || badges.length > 0 || reward.goalReached || up;
  const earned = (sign, name) => h('div', { class: 'earned' }, h('i', null, sign), h('b', null, name));
  let chosen = null;
  if (great) confetti();
  if (engine.ctx) engine.chime(great ? 'great' : score === null || score >= 60 ? 'good' : 'bad');
  const m = modal(h('div', { class: 'result' },
    score !== null && ring(score / 100, { size: 116, width: 10, center: score + '%', color: score >= 80 ? 'var(--green)' : score >= 60 ? 'var(--accent)' : 'var(--amber)' }),
    h('h2', null, title), text && h('p', { class: 'comment' }, text),
    (stats.length > 0 || reward.xp > 0) && h('div', { class: 'stats' }, stats.map(([v, l]) => h('span', null, h('b', null, v), l)), reward.xp > 0 && h('span', null, h('b', null, '+' + reward.xp), 'XP')),
    extra, up && earned('★', `New rank: ${rank.name}`), reward.goalReached && earned(mark('flame', 26), 'Daily goal reached'), badges.map(b => earned(mark(b[1], 26), `Badge: ${b[2]}`)),
    h('div', { class: 'actions' }, actions.map(([name, run, look], i) => button(name, () => { chosen = run; m.close(); }, { cls: look ?? (i ? '' : 'primary') }))),
  ), { tone, onclose: () => (chosen ? chosen() : onclose?.()) });
  return m;
}
