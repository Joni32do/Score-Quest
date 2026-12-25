/* Runs the plan of the day, one exercise after the other. */

import { app, store, openSong, closeStage, catalogue, meet } from './app.js';
import { todaysPlan, today, streak } from './core/coach.js';
import { firstTune } from './data/exercises.js';
import { showResult } from './ui/result.js';
import { Practice } from './views/practice.js';
import { warmup, sight, barsAt, goOn } from './views/play.js';
import { goOn as strumOn, tabOf } from './views/songbook.js';
import { openTuner, openChanges, shapeOf } from './views/strings.js';
import { openGame } from './views/games.js';
import { singWarmup, singSong, findRange } from './views/sing.js';

export const planOfToday = () => { const p = todaysPlan(store.state, catalogue()); store.save(); return p; };

/** Open one item of the plan. */
export async function launch(item, next = null) {
  const g = item.go;
  if (g.view === 'listen') meet('listen'); else if (g.view === 'song' || g.view === 'sing') meet('sing');
  if (g.view === 'listen') return openGame(g.game, next);
  if (g.view === 'sing') return singWarmup(g.warmup, next);
  if (g.view === 'song') return singSong(g.id, next);
  if (g.view === 'range') return findRange(next?.run);
  if (g.view === 'tuner') return openTuner({ next });
  if (g.view === 'changes') return openChanges(g.pair.map(shapeOf), next);
  if (g.exercise === 'first') return void new Practice(firstTune(), { mode: 'wait', hands: 'rh', next });
  if (g.exercise === 'sight') return sight(next);
  if (g.exercise) return void new Practice(warmup(g), { mode: 'wait', hands: g.hands, next });
  const song = await openSong(g.id, () => {
    const gone = !catalogue().some(p => (p.song || p.id) === g.id);
    if (gone) { store.state.plan = null; store.save(); }
    closeStage(true); app.refresh();
    return gone && 'That piece is gone. Here is a new plan.';
  });
  if (!song) return;
  const sheet = g.tab ? tabOf(song) : song;
  if (g.loop) return void new Practice(sheet, { loop: barsAt(sheet, ...g.loop), drill: true, mode: 'wait', next });
  if (g.view === 'guitar') return strumOn(song, g.tab && sheet, next);
  goOn(song, next);
}

/** All open items in a row. */
export function startSession() {
  const open = planOfToday().items.filter(i => !(i.done >= 1)), before = { ...today(store.state) };
  const step = i => {
    if (i >= open.length) {
      closeStage();
      const d = today(store.state), n = streak(store.state);
      return showResult({ title: 'All done!', text: n < 2 ? 'See you tomorrow.' : `${n} days in a row.`, stats: [[Math.max(1, Math.round(d.min - before.min)), 'minutes'], [d.xp - before.xp, 'XP']], party: true, actions: [['Done', () => app.refresh()]], onclose: () => app.refresh() });
    }
    launch(open[i], { label: open[i + 1] ? `Next: ${open[i + 1].title}` : 'Finish', run: () => step(i + 1) });
  };
  step(0);
}
