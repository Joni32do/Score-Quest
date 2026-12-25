/* The coach: remembers what went wrong, plans the day, and keeps practice moving. */

import { clamp } from './theory.js';

export const RANKS = [[0, 'Page Turner'], [400, 'Copyist'], [1200, 'Répétiteur'], [2500, 'Konzertmeister'], [4200, 'Kapellmeister'], [6500, 'Maestro']];   // the same ladder as in the quest
export function rankOf(xp) {
  let i = 0;
  while (i + 1 < RANKS.length && xp >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1];
  return { name: RANKS[i][1], floor: RANKS[i][0], next: next ? next[0] : null, part: next ? (xp - RANKS[i][0]) / (next[0] - RANKS[i][0]) : 1 };
}

/** The way through a piece, from first hearing to playing with the band. */
export const LADDER = [
  { id: 'listen', title: 'Listen', text: 'Hear how it goes', mode: 'listen', hands: 'both', pass: 0 },
  { id: 'rh', title: 'Right hand', text: 'It waits for every note', mode: 'wait', hands: 'rh', pass: 85 },
  { id: 'lh', title: 'Left hand', text: 'It waits for every note', mode: 'wait', hands: 'lh', pass: 85 },
  { id: 'both', title: 'Both hands', text: 'Still no hurry', mode: 'wait', hands: 'both', pass: 80 },
  { id: 'time', title: 'Slowly in time', text: 'Now with the beat', mode: 'perform', hands: 'both', speed: 0.7, pass: 75 },
  { id: 'band', title: 'With the band', text: 'Full speed, not alone', mode: 'perform', hands: 'both', speed: 1, band: true, pass: 80 },
];
/** The same for a song with chords on the guitar. */
export const GUITAR_LADDER = [
  { id: 'listen', title: 'Listen', text: 'Hear it and see the fingers', mode: 'listen', hands: 'guitar', pass: 0 },
  { id: 'wait', title: 'Chord by chord', text: 'It waits for every chord', mode: 'wait', hands: 'guitar', pass: 75 },
  { id: 'time', title: 'Slowly in time', text: 'Now with the beat', mode: 'perform', hands: 'guitar', speed: 0.7, pass: 70 },
  { id: 'band', title: 'With the band', text: 'Full speed, not alone', mode: 'perform', hands: 'guitar', speed: 1, band: true, pass: 80 },
];
/** And for a tab, note by note. */
export const TAB_LADDER = [
  { id: 'listen', title: 'Listen', text: 'Hear it and see the fingers', mode: 'listen', hands: 'both', pass: 0 },
  { id: 'notes', title: 'Note by note', text: 'It waits for every note', mode: 'wait', hands: 'both', pass: 80 },
  { id: 'time', title: 'Slowly in time', text: 'Now with the beat', mode: 'perform', hands: 'both', speed: 0.7, pass: 70 },
  { id: 'band', title: 'At full speed', text: 'The real thing', mode: 'perform', hands: 'both', speed: 1, band: true, pass: 80 },
];
export const ladderFor = song => (song.tab ? TAB_LADDER.slice(0, song.loose ? 2 : 4) : LADDER.filter(s => s.hands === 'both' || song.parts.some(p => p.role === s.hands)).filter(s => song.parts.some(p => p.role === 'lh') || !['lh', 'both'].includes(s.id)));

/* --- calendar ---------------------------------------------------------------------- */

export const dayKey = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const back = (now, n) => { const d = new Date(now); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return dayKey(d.getTime()); };
const active = day => !!day && (day.min >= 2 || day.done > 0);

export function today(state, now = Date.now()) { return state.days[dayKey(now)] ||= { min: 0, xp: 0, done: 0, play: 0, listen: 0, sing: 0, read: 0 }; }

/** Days in a row with practice. A saved freeze covers a missed day. */
export function streak(state, now = Date.now()) {
  let n = active(state.days[dayKey(now)]) ? 1 : 0;
  for (let i = 1; i < 2000; i++) {
    const d = state.days[back(now, i)];
    if (active(d)) n++;
    else if (!d?.frozen) break;
  }
  return n;
}
/** Call at the start of a day: spends freezes on the days missed just now, if there are enough to keep the streak alive. Returns how many. */
export function settle(state, now = Date.now()) {
  const missed = i => { const d = state.days[back(now, i)]; return !active(d) && !d?.frozen; };
  let gap = 0;
  while (gap <= state.freezes && missed(gap + 1)) gap++;
  if (!gap || gap > state.freezes || streakUpTo(state, now, gap + 1) < 2) return 0;
  for (let i = 1; i <= gap; i++) { const y = back(now, i); state.days[y] = { min: 0, xp: 0, done: 0, ...state.days[y], frozen: 1 }; }
  state.freezes -= gap;
  return gap;
}
function streakUpTo(state, now, from) {
  let n = 0;
  for (let i = from; i < 2000; i++) { const d = state.days[back(now, i)]; if (active(d)) n++; else if (!d?.frozen) break; }
  return n;
}
export function week(state, now = Date.now()) {
  return [...Array(7).keys()].reverse().map(i => { const key = back(now, i), d = state.days[key]; return { key, label: 'SMTWTFS'[new Date(key + 'T12:00').getDay()], min: d?.min || 0, active: active(d), frozen: !!d?.frozen, today: i === 0 }; });
}

/* --- results ------------------------------------------------------------------------- */

/** [id, icon name or text, title, how to earn it] */
export const BADGES = [
  ['first', '♪', 'First notes', 'Finish an exercise'],
  ['days3', '𝄐', 'Three in a row', '3 days in a row'],
  ['days7', '7', 'A full week', '7 days in a row'],
  ['days30', '30', 'A habit', '30 days in a row'],
  ['clean', 'check', 'Clean sheet', '16 notes, no mistake'],
  ['hands', 'play', 'Two hands', 'Play with both hands'],
  ['band', 'drum', 'Band member', 'Full speed with the band'],
  ['pieces5', '5', 'Small repertoire', 'Finish 5 pieces'],
  ['tune', 'sing', 'In tune', 'Sing a song at 85%'],
  ['ears', 'listen', 'Good ears', '25 right answers'],
  ['detective', 'hum', 'Tune detective', 'Name 5 tunes in a row'],
  ['import', 'upload', 'Own music', 'Open a MIDI file'],
  ['reader', 'book', 'Sight-reader', 'Read 10 new pieces at 80%'],
];

/** Best result of a step of the ladder, or null. Older saves kept one number for both steps in time. */
export function bestOf(piece, step) {
  if (step.mode === 'listen') return null;
  const b = piece?.best || {}, old = step.id === 'band' && !(piece?.stage >= (piece?.steps || LADDER.length)) ? null : b[step.mode + ':' + step.hands] ?? (step.hands === 'rh' ? b[step.mode + ':both'] : null);
  return b[step.id] ?? old ?? null;
}
const pieceOf = (state, id) => state.pieces[id] ||= { stage: 0, best: {}, bars: {}, plays: 0, last: 0 };

function award(state, id, list) { if (!state.badges[id]) { state.badges[id] = Date.now(); list.push(BADGES.find(b => b[0] === id)); } }

/** Practice time and XP for the day. */
export function log(state, { kind, seconds = 0, xp = 0, done = 0 }, now = Date.now()) {
  const d = today(state, now), minutes = clamp(seconds, 0, 3600) / 60, before = d.min;
  d.min += minutes; d.xp += xp; d.done += done; d[kind] = (d[kind] || 0) + 1;
  state.xp += xp;
  const badges = [], n = streak(state, now);
  if (done) award(state, 'first', badges);
  if (n >= 3) award(state, 'days3', badges);
  if (n >= 7) award(state, 'days7', badges);
  if (n >= 30) award(state, 'days30', badges);
  if (n && n % 7 === 0 && !d.earned) { d.earned = 1; state.freezes = Math.min(2, state.freezes + 1); }
  return { badges, goalReached: before < state.goal && d.min >= state.goal, streak: n };
}

/** Store a run at the piano or on the guitar. `r`: { id, stage, hands, two (false: there is only one), mode, speed, score, notes, clean, seconds, bars: [{ i, n, miss }], whole, kind }. `score` null: nobody has judged it. */
export function recordPlay(state, r, now = Date.now()) {
  const p = pieceOf(state, r.id), badges = [], step = r.stage && r.steps?.find(s => s.id === r.stage), key = r.stage || [r.mode, r.hands, r.speed].filter(Boolean).join(':');
  const previous = (step ? bestOf(p, step) : p.best[key]) ?? null;
  for (const b of r.bars) {
    const old = p.bars[b.i], rate = b.n ? b.miss / b.n : 0;
    p.bars[b.i] = { e: old ? old.e * 0.5 + rate * 0.5 : rate, k: (old?.k || 0) + 1, t: now };
  }
  p.plays++; p.last = now; p.title = r.title; p.kind = r.kind;
  let passed = false, ahead = false;
  if (r.whole && r.stage) {
    const steps = r.steps, at = steps.findIndex(s => s.id === r.stage);
    passed = r.score === null || r.score >= steps[at].pass;
    if (passed && at + 1 > p.stage) { p.stage = at + 1; ahead = true; }
    p.steps = steps.length;
  }
  const improved = r.whole && previous !== null && r.score > previous, judged = r.score !== null;
  if (r.whole && judged) p.best[key] = Math.max(previous ?? 0, r.score);
  let xp = Math.round(Math.min(120, r.notes * 0.8) * (r.score / 100) ** 1.5);
  if (passed) xp += r.mode === 'listen' ? (ahead ? 10 : 2) : 20;
  if (improved) xp += 10;
  if (r.clean && r.notes >= 16) award(state, 'clean', badges);
  if (passed && r.two !== false && r.hands === 'both' && r.mode !== 'listen' && r.stage !== 'listen') award(state, 'hands', badges);
  if (passed && r.stage === 'band') award(state, 'band', badges);
  if (Object.values(state.pieces).filter(x => x.kind !== 'exercise' && x.steps && x.stage >= x.steps).length >= 5) award(state, 'pieces5', badges);
  if (r.kind === 'sight' && r.whole) {
    if (r.score >= 80) { state.sight.good++; if (state.sight.good % 3 === 0) state.sight.level = Math.min(4, state.sight.level + 1); if (state.sight.good >= 10) award(state, 'reader', badges); }
    else if (r.score < 50) state.sight.level = Math.max(1, state.sight.level - 1);
  }
  const drill = ['first', 'sight', 'warmup'].includes(r.kind);
  if (drill) { if (r.kind === 'warmup') state.warmups++; delete state.pieces[r.id]; }
  const day = log(state, { kind: 'play', seconds: r.seconds, xp, done: 1 }, now);
  tick(state, drill ? r.kind : r.whole ? r.mode !== 'listen' && 'piece' : r.loop && 'repair', r.id, now);
  return { xp, passed, ahead, improved, previous, badges: [...badges, ...day.badges], goalReached: day.goalReached, streak: day.streak };
}

/** A minute of changing between two chords: `n` changes. */
export function recordChanges(state, { pair, n, seconds = 60 }, now = Date.now()) {
  const id = [...pair].sort().join(' '), previous = state.changes[id] ?? null;
  state.changes[id] = Math.max(previous ?? 0, n);
  tick(state, 'changes', null, now);
  return { previous, ...log(state, { kind: 'play', seconds, xp: Math.min(40, n), done: n > 3 ? 1 : 0 }, now), xp: Math.min(40, n) };
}

export function recordSing(state, r, now = Date.now()) {
  const badges = [], previous = state.voice.best[r.id] ?? null, improved = previous !== null && r.score > previous;
  if (r.whole) state.voice.best[r.id] = Math.max(previous ?? 0, r.score);
  if (r.whole && r.score >= 85 && r.kind !== 'voice') award(state, 'tune', badges);
  const xp = Math.round(Math.min(90, r.notes) * (r.score / 100) ** 1.5) + (improved ? 10 : 0);
  const day = log(state, { kind: 'sing', seconds: r.seconds, xp, done: 1 }, now);
  tick(state, 'sing', r.id, now);
  return { xp, improved, previous, badges: [...badges, ...day.badges], goalReached: day.goalReached, streak: day.streak };
}

/** One answer in a listening game. `last`: it completes a round, which counts as an exercise. */
export function recordEar(state, right, { run = 0, seconds = 8, game = '', last = false } = {}, now = Date.now()) {
  const badges = [];
  state.ear.played++; if (right) state.ear.right++;
  state.ear.best = Math.max(state.ear.best, run);
  if (state.ear.right >= 25) award(state, 'ears', badges);
  if (game === 'tune' && run >= 5) award(state, 'detective', badges);
  const day = log(state, { kind: 'listen', seconds, xp: right ? 6 : 1, done: last ? 1 : 0 }, now);
  if (last || right) tick(state, 'ear', null, now, last ? 1 : 0.2);
  return { badges: [...badges, ...day.badges], goalReached: day.goalReached };
}
export function recordBadge(state, id) { const list = []; award(state, id, list); return list; }

/* --- weak spots ------------------------------------------------------------------------ */

/** Up to `max` neighbouring bars that went wrong most, or null. */
export function weakSpot(piece, max = 2) {
  const bad = Object.entries(piece?.bars || {}).map(([i, b]) => ({ i: +i, e: b.e })).filter(b => b.e > 0.2).sort((a, b) => b.e - a.e);
  if (!bad.length) return null;
  let from = bad[0].i, to = from;
  while (to - from + 1 < max) {
    const l = piece.bars[from - 1]?.e ?? -1, r = piece.bars[to + 1]?.e ?? -1;
    if (l < 0 && r < 0) break;
    if (l > r) from--; else to++;
  }
  return { from, to, e: bad[0].e };
}

/* --- what comes next --------------------------------------------------------------------- */

/** Finished exercises of all days: how far somebody has come. */
export const experience = state => Object.values(state.days).reduce((n, d) => n + (d?.done || 0), 0);
export const grade = level => (level < 2.5 ? 'Easy' : level < 5.5 ? 'Medium' : 'Hard');
const isOpen = p => !!p && !(p.steps && p.stage >= p.steps);
/** The hardest piece somebody can play slowly. */
const skillOf = (state, list, level = p => p.level, slot = p => p.id) => list.reduce((m, p) => { const s = state.pieces[slot(p)]; return s && s.stage >= Math.max(2, (s.steps || LADDER.length) - 2) ? Math.max(m, level(p)) : m; }, 0);

/** A few songs that fit now: begun ones first, then new ones a little harder than what goes well. `slot`: where the progress is kept, `skip`: a slot to leave out. */
export function forYou(state, songs, { level = p => p.level, slot = p => p.id, skip = null, n = 4 } = {}) {
  const of = p => state.pieces[slot(p)], goal = skillOf(state, songs, level, slot) + 0.8, near = p => Math.abs(level(p) - goal), last = (a, b) => of(b).last - of(a).last, list = songs.filter(p => slot(p) !== skip);
  return [...list.filter(p => isOpen(of(p))).sort(last).slice(0, 2), ...list.filter(p => !of(p)).sort((a, b) => near(a) - near(b)), ...list.filter(p => of(p) && !isOpen(of(p))).sort(last)].slice(0, n);
}
/** The same for the voice: what did not go well yet, then something new. */
export function toSing(state, songs, n = 4) {
  const { best } = state.voice, easy = (a, b) => a.level - b.level;
  return [...songs.filter(p => best[p.id] < 85).sort(easy).slice(0, 2), ...songs.filter(p => best[p.id] === undefined).sort(easy), ...songs.filter(p => best[p.id] >= 85)].slice(0, n);
}

const RIDDLES = { tune: 'Which tune is this?', interval: 'Near or far apart?', chord: 'Bright or dark?' };
const VOICE = { five: 'Five steps up', hold: 'Long, quiet notes', arp: 'A broken chord', thirds: 'Small jumps' };
/** The next step of a piece in the plan. */
function stepOf(state, i, me) {
  const s = state.pieces[i.id], way = i.tab ? TAB_LADDER : me === 'guitar' ? GUITAR_LADDER : s?.steps < LADDER.length ? LADDER.filter(l => l.id !== 'lh' && l.id !== 'both') : LADDER;
  return way[Math.min(s?.stage || 0, way.length - 1)];
}

/**
 * The plan for the instrument in `settings.me`, made once a day and stored in the state. It begins small and grows with the player.
 * `library`: what may be chosen, [{ id (where the progress is kept), song, title, level, sf, minor, chords, tab }].
 * Each item: { kind, title, sub, min, go: { view, ... }, done }
 */
export function todaysPlan(state, library, now = Date.now()) {
  const key = dayKey(now), me = state.settings.me || 'piano', was = state.plan?.date === key ? state.plan : null;
  if (was && (was.me || 'piano') === me) { for (const i of was.items) if (i.kind === 'piece' && !(i.done >= 1)) i.sub = stepOf(state, i, me).title; return was; }
  const n = Math.floor(new Date(key + 'T12:00').getTime() / 864e5), x = experience(state), { voice, ear, pieces } = state, skill = skillOf(state, library), game = ear.played < 10 ? 'tune' : ['tune', 'interval', 'chord'][n % 3];
  const riddles = { kind: 'ear', title: 'Ear training', sub: RIDDLES[game], min: 2, go: { view: 'listen', game } }, warm = Object.keys(VOICE)[n % 4], items = [];
  const singing = id => ({ kind: 'sing', id, title: me === 'sing' ? 'Warm-up' : 'Singing', sub: VOICE[warm], min: 3, go: { view: 'sing', warmup: warm } });
  if (me === 'sing') {
    const tried = toSing(state, library, 1)[0], fresh = library.filter(p => voice.best[p.id] === undefined).sort((a, b) => a.level - b.level)[0], song = (n % 2 ? tried : fresh) || tried;
    items.push(voice.low === null ? { kind: 'range', title: 'Find your range', sub: 'One low note, one high note', min: 1, go: { view: 'range' } } : singing('voice-' + warm), { kind: 'sing', id: song.id, title: song.title, sub: 'Sing it', min: 4, go: { view: 'song', id: song.id } }, riddles);
  } else {
    const first = !x && !Object.keys(pieces).length, near = forYou(state, library), piece = (first && library.find(p => p.id === 'ode')) || near[0], { id, song = id, title, tab } = piece, item = { kind: 'piece', title, min: 4, id, tab, go: { view: me === 'guitar' ? 'guitar' : 'play', id: song, tab } }, two = near.map(p => (p.chords || '').split(' ').slice(0, 2)).find(c => c.length > 1);
    item.sub = stepOf(state, item, me).title;
    if (me === 'guitar') {
      items.push({ kind: 'tuner', title: 'Tune up', sub: 'Is every string right?', min: 1, go: { view: 'tuner' } });
      if (!first && two) items.push({ kind: 'changes', title: 'Chord changes', sub: `${two.join(' and ')}, for a minute`, min: 2, go: { view: 'changes', pair: two } });
    } else if (first) items.push({ kind: 'first', title: 'Your first tune', sub: 'One hand, five keys', min: 1, go: { view: 'play', exercise: 'first' } });
    else {
      const drills = ['five', 'scale', 'five', 'arpeggio', 'five', 'cadence'].slice(0, skill < 2 ? 1 : skill < 3 ? 2 : 6), both = Object.values(pieces).some(p => p.kind === 'piece' && p.stage >= 4);
      items.push({ kind: 'warmup', title: 'Warm-up', sub: 'Loosen your fingers', min: 2, go: { view: 'play', exercise: drills[n % drills.length], sf: piece.sf || 0, minor: !!piece.minor, variant: state.warmups, hands: both ? 'both' : 'rh' } });
    }
    for (const p of library.filter(p => isOpen(pieces[p.id]) && (me === 'piano' || p.tab)).sort((a, b) => pieces[b.id].last - pieces[a.id].last).slice(0, 3)) {
      const weak = weakSpot(pieces[p.id]);
      if (weak) { items.push({ kind: 'repair', title: `Fix bar${weak.to > weak.from ? 's' : ''} ${weak.from}${weak.to > weak.from ? '–' + weak.to : ''}`, sub: p.title, min: 3, id: p.id, tab: p.tab, go: { view: me === 'guitar' ? 'guitar' : 'play', id: p.song || p.id, tab: p.tab, loop: [weak.from, weak.to] } }); break; }
    }
    const extra = [riddles, voice.low !== null && singing(), me === 'piano' && skill >= 1 && x >= 6 && { kind: 'sight', title: 'Sight-reading', sub: 'A tune you have never seen', min: 2, go: { view: 'play', exercise: 'sight' } }].filter(Boolean);
    items.push(item, ...[0, 1].slice(0, Math.min(extra.length, x < 8 ? 1 : 2)).map(i => extra[(n + i) % extra.length]));
  }
  for (const i of items) { const old = was?.items.find(w => w.kind === i.kind && w.id === i.id); if (old?.done) i.done = old.done; }      // another instrument, the same day
  return (state.plan = { date: key, me, items });
}
/** Mark a plan item as done. Fractions add up, for example five questions. */
export function tick(state, kind, id = null, now = Date.now(), part = 1) {
  if (state.plan?.date !== dayKey(now)) return;
  const it = state.plan.items.find(x => x.kind === kind && !(x.done >= 1) && (!x.id || !id || x.id === id));
  if (it) it.done = Math.min(1, (it.done || 0) + part + 1e-9);
}

/** One honest, short sentence about a run. */
export function comment({ score, previous, passed, whole, mode, clean, worst, timing, tab }) {
  if (clean) return 'Not a single wrong note.';
  if (previous !== null && previous !== undefined && score >= previous + 5) return `${score - previous} points better than before.`;
  if (mode === 'perform' && timing !== null && Math.abs(timing) > 60) return timing < 0 ? 'You rush a little.' : 'You drag a little.';
  if (worst) return `${whole && passed ? 'Still to polish' : 'Most slips'}: bar ${worst}.`;
  if (score < 50) return tab ? 'Try it slower.' : 'Try it slower, or one hand at a time.';
  return passed ? '' : 'Once more and it will stick.';
}
