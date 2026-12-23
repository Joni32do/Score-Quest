/* Runs the plan of the day, one exercise after the other. */

import { app, store, openSong, closeStage, catalogue } from './app.js';
import { todaysPlan, today, streak } from './core/coach.js';
import { showResult } from './ui/result.js';
import { Practice } from './views/practice.js';
import { warmup, sight, barsAt, goOn } from './views/play.js';
import { openGame } from './views/games.js';
import { singWarmup } from './views/sing.js';

export const planOfToday = () => { const p = todaysPlan(store.state, catalogue()); store.save(); return p; };

/** Open one item of the plan. */
export async function launch(item, next = null) {
  const g = item.go;
  if (g.view === 'listen') return openGame(g.game, next);
  if (g.view === 'sing') return singWarmup(g.warmup, next);
  if (g.exercise === 'sight') return sight(next);
  if (g.exercise) return void new Practice(warmup(g), { mode: 'wait', next });
  const song = await openSong(g.id, () => {
    const gone = !catalogue().some(p => p.id === g.id);
    if (gone) { store.state.plan = null; store.save(); }
    closeStage(true); app.refresh();
    return gone && 'That piece is gone. Here is a new plan.';
  });
  if (!song) return;
  if (g.loop) return void new Practice(song, { loop: barsAt(song, ...g.loop), drill: true, mode: 'wait', next });
  goOn(song, next);
}

/** All open items in a row. */
export function startSession() {
  const open = planOfToday().items.filter(i => !(i.done >= 1)), before = { ...today(store.state) };
  const step = i => {
    if (i >= open.length) {
      closeStage();
      const d = today(store.state), n = streak(store.state);
      return showResult({ title: 'All done!', stats: [[Math.max(1, Math.round(d.min - before.min)), 'minutes'], [d.xp - before.xp, 'XP'], [n, n === 1 ? 'day' : 'days']], reward: { goalReached: true }, actions: [['Done', () => app.refresh()]], onclose: () => app.refresh() });
    }
    launch(open[i], { label: open[i + 1] ? `Next: ${open[i + 1].title}` : 'Finish', run: () => step(i + 1) });
  };
  step(0);
}
