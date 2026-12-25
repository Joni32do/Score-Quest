/* The way into the app: what is on the screen from the start, and what arrives later, one new thing at a time, each with one sentence.
   Nothing is locked. Whatever has not arrived yet waits under "More". */

import { experience, dayKey } from './coach.js';

/** The parts of the app. A part gets its place in the bar below as soon as it has been opened once. */
export const AREAS = [
  { id: 'piano', ico: 'play', title: 'Piano', text: 'Songs that wait for you' },
  { id: 'guitar', ico: 'guitar', title: 'Guitar', text: 'Every chord with its fingers' },
  { id: 'listen', ico: 'listen', title: 'Listen', text: 'Riddles for your ears' },
  { id: 'sing', ico: 'sing', title: 'Sing', text: 'See if you hit the note' },
  { id: 'quest', ico: 'quest', title: 'Quest', text: 'Learn to read notes in a game' },
];
/** Things inside a part that are easily missed. */
const FINDS = [
  { id: 'tabs', area: 'guitar', ico: 'guitar', title: 'Guitar pieces', text: 'Note by note, from easy to hard' },
  { id: 'hum', area: 'listen', ico: 'hum', title: 'Find a tune', text: 'Hum it, and the app names it' },
  { id: 'video', area: 'sing', ico: 'video', title: 'Sing with YouTube', text: 'Any song you like' },
  { id: 'files', area: 'piano', ico: 'upload', title: 'Your own music', text: 'Open a MIDI file' },
];
const PAUSE = 3;                                                             // exercises from one new thing to the next, and it is never on the same day

const now = state => 1 + experience(state);
export const known = (state, id) => !!state.seen[id];
/** Somebody has opened this part. True if it was the first time. */
export function meet(state, id) { if (known(state, id)) return false; state.seen[id] = now(state); return true; }
/** What has not been opened yet. */
export const unknown = state => AREAS.filter(a => !known(state, a.id));
/** The buttons of the bar below. */
export const tabsOf = state => ['today', (known(state, 'piano') || known(state, 'guitar')) && 'play', ...['listen', 'sing', 'quest'].filter(id => known(state, id)), unknown(state).length > 0 && 'more'].filter(Boolean);

/** The one new thing to offer now, or null: none on the first day, one a day at most, none twice, and nothing that is in the plan of the day anyway. */
export function news(state, time = Date.now()) {
  const morning = now(state) - (state.days[dayKey(time)]?.done || 0), mine = f => (f.area === state.settings.me ? 0 : 1);
  const last = Math.max(1, ...Object.values(state.seen), ...Object.entries(state.tips).filter(([k]) => k.startsWith('new-')).map(e => e[1]));
  if (morning < 2 || last > morning || now(state) < last + PAUSE) return null;
  const planned = (state.plan?.items || []).filter(i => !(i.done >= 1)).map(i => (/^(song|range)$/.test(i.go?.view) ? 'sing' : i.go?.view));
  return [...AREAS.filter(a => a.id !== 'piano' && a.id !== 'guitar'), ...AREAS.slice(0, 2), ...FINDS.filter(f => known(state, f.area)).sort((a, b) => mine(a) - mine(b))].find(a => !known(state, a.id) && !state.tips['new-' + a.id] && !planned.includes(a.id)) || null;
}
/** "Not now": it is not offered again, but stays where it can be found. */
export function decline(state, id) { state.tips['new-' + id] = now(state); }

/** For a save from before: what has been used is known. */
export function settleIn(state, quest = {}) {
  if (Object.keys(state.seen).length) return;
  const days = Object.values(state.days), did = k => days.some(d => d?.[k] > 0), kinds = Object.values(state.pieces).map(p => p?.kind), strings = kinds.some(k => k === 'guitar' || k === 'tab') || Object.keys(state.changes).length > 0;
  for (const [id, used] of Object.entries({ piano: state.warmups > 0 || state.sight.good > 0 || kinds.includes('piece') || (did('play') && !strings), guitar: strings, listen: state.ear.played > 0 || did('listen'), sing: state.voice.low !== null || state.videos.length > 0 || did('sing'), quest: quest.xp > 0, video: state.videos.length > 0 })) if (used) state.seen[id] = 1;
}
