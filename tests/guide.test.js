/* The way into the app: little at first, one new thing at a time, and nothing out of reach. */

import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/core/guide.js';
import * as C from '../js/core/coach.js';
import { Store } from '../js/core/store.js';
import { LIBRARY, getPiece } from '../js/data/library.js';
import { GUITAR } from '../js/data/songs.js';
import { THEMES, FAMOUS } from '../js/data/themes.js';
import { firstTune } from '../js/data/exercises.js';

const DAY = 864e5, noon = new Date(2026, 6, 15, 12).getTime();
const memory = (start = {}) => { const m = new Map(Object.entries(start)); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const saved = s => new Store(memory({ 'scoreQuest.app.v1': JSON.stringify({ v: 2, ...s }) })).state;
const LISTS = {
  piano: LIBRARY.map(d => ({ id: d.id, title: d.title, level: d.level, sf: 0, minor: false })),
  guitar: LIBRARY.filter(d => GUITAR[d.id]).map(d => ({ id: 'gtr:' + d.id, song: d.id, title: d.title, level: GUITAR[d.id][0], chords: GUITAR[d.id][1] })),
  sing: LIBRARY.filter(d => d.lyrics || d.sing),
};
/** A new player who has chosen what to learn. */
const player = me => { const { state } = new Store(memory()); state.settings.me = me; G.meet(state, me); return state; };
const practise = (state, n, now = noon) => { for (let i = 0; i < n; i++) C.log(state, { kind: 'play', seconds: 60, done: 1 }, now); };
const kinds = plan => plan.items.map(i => i.kind);

test('a new player sees three buttons, and everything else is one touch away', () => {
  for (const [me, tab] of [['piano', 'play'], ['guitar', 'play'], ['sing', 'sing']]) {
    const state = player(me);
    assert.deepEqual(G.tabsOf(state), ['today', tab, 'more']);
    assert.deepEqual(G.unknown(state).map(a => a.id).sort(), G.AREAS.map(a => a.id).filter(id => id !== me).sort());
    assert.equal(G.news(state, noon), null, 'nothing new on the first day');
  }
});

test('what has been opened stays in the bar, and "More" goes when nothing is left in it', () => {
  const state = player('piano');
  assert.equal(G.meet(state, 'sing'), true); assert.equal(G.meet(state, 'sing'), false);
  assert.deepEqual(G.tabsOf(state), ['today', 'play', 'sing', 'more']);
  for (const a of G.AREAS) G.meet(state, a.id);
  assert.deepEqual(G.tabsOf(state), ['today', 'play', 'listen', 'sing', 'quest']);
});

test('one new thing at a time, after some practice, and "not now" is respected', () => {
  const state = player('piano'), seen = [];
  for (let day = 0; day < 40; day++) {
    const now = noon + day * DAY; practise(state, 1, now);
    const a = G.news(state, now);
    if (!a) continue;
    assert.ok(!seen.includes(a.id), `${a.id} is offered twice`);
    if (seen.length) assert.ok(day - seen.at(-1).day >= 3 || seen.at(-1).day === undefined);
    seen.push(a.id); if (seen.length % 2) G.meet(state, a.id); else G.decline(state, a.id);
    assert.equal(G.news(state, now), null, 'the next one takes its time');
  }
  assert.deepEqual(seen.slice(0, 4), ['listen', 'sing', 'quest', 'guitar']);
  assert.ok(seen.includes('files') && seen.includes('hum'));
  assert.ok(!seen.includes('video'), 'singing was declined, so nothing about it');
  assert.ok(G.unknown(state).some(a => a.id === 'sing'), 'but it can still be found');
});

test('what is in the plan of the day needs no advertising', () => {
  const state = player('piano'); practise(state, 5);
  state.plan = { date: C.dayKey(noon), me: 'piano', items: [{ kind: 'ear', go: { view: 'listen' } }, { kind: 'sing', go: { view: 'song' } }] };
  const later = noon + DAY;
  assert.equal(G.news(state, later).id, 'quest');
  state.plan.items[0].done = 1; assert.equal(G.news(state, later).id, 'listen');
});

test('one new thing a day at most, however much somebody practises', () => {
  for (const me of ['piano', 'guitar', 'sing']) {
    const state = player(me), perDay = []; practise(state, 12, noon);
    assert.equal(G.news(state, noon), null, 'the first day has enough of its own');
    for (let day = 1; day < 12; day++) {
      const now = noon + day * DAY, offered = [];
      for (let i = 0; i < 12; i++) { practise(state, 1, now); const a = G.news(state, now); if (a) { offered.push(a.id); G.meet(state, a.id); if (a.area) state.seen[a.id] ||= 1; } }
      perDay.push(offered);
    }
    assert.ok(perDay.every(l => l.length <= 1), JSON.stringify(perDay));
    const own = { piano: 'files', guitar: 'tabs', sing: 'video' }[me], finds = perDay.flat().filter(id => ['tabs', 'hum', 'video', 'files'].includes(id));
    assert.equal(finds[0], own, 'what belongs to the own instrument comes first'); assert.equal(finds.length, 4);
  }
});

test('a save from before knows what has been used', () => {
  const used = s => Object.keys(saved(s).seen).sort();
  assert.deepEqual(used({}), []);
  assert.deepEqual(used({ pieces: { ode: { kind: 'piece', stage: 2, best: {}, bars: {} } }, voice: { low: 48, high: 67, best: {} } }), ['piano', 'sing']);
  assert.deepEqual(used({ pieces: { 'gtr:ode': { kind: 'guitar', stage: 1, best: {}, bars: {} } }, ear: { played: 5, right: 3, best: 2 }, videos: [{ id: 'x' }] }), ['guitar', 'listen', 'sing', 'video']);
  const quest = new Store(memory({ 'scoreQuest.v1': JSON.stringify({ xp: 40 }) })).state;
  assert.deepEqual(Object.keys(quest.seen), ['quest']);
  assert.deepEqual(used({ seen: { piano: 1 }, videos: [{ id: 'x' }] }), ['piano'], 'only once');
});

test('a backup from before is understood as well, and a fresh start really is one', () => {
  const a = new Store(memory());
  a.importText(JSON.stringify({ app: 'score-quest', saved: { v: 2, xp: 90, warmups: 3 }, quest: {} }));
  assert.deepEqual(Object.keys(a.state.seen), ['piano']); assert.equal(a.settings.me, null, 'then the app asks once');
  a.settings.me = 'piano'; a.state.tips.note = 1; a.reset();
  assert.deepEqual([a.settings.me, a.state.seen, a.state.tips], [null, {}, {}]);
});

test('the first day is short and easy for every instrument', () => {
  const plan = me => C.todaysPlan(player(me), LISTS[me], noon);
  assert.deepEqual(kinds(plan('piano')), ['first', 'piece', 'ear']); assert.equal(plan('piano').items[1].id, 'ode');
  assert.deepEqual(kinds(plan('guitar')), ['tuner', 'piece', 'ear']); assert.ok(LISTS.guitar.find(p => p.id === plan('guitar').items[1].id).level < 2);
  assert.deepEqual(kinds(plan('sing')), ['range', 'sing', 'ear']);
  for (const me of Object.keys(LISTS)) for (const i of plan(me).items) assert.ok(i.title && i.sub && i.min && i.go.view, JSON.stringify(i));
});

test('the plan grows with the player, and beginners play with one hand', () => {
  const state = player('piano'), song = getPiece('ode'), steps = C.ladderFor(song), all = [];
  practise(state, 2);
  for (let day = 1; day < 7; day++) { const w = C.todaysPlan(state, LISTS.piano, noon + day * DAY).items[0]; assert.deepEqual([w.kind, w.go.exercise, w.go.hands], ['warmup', 'five', 'rh']); }
  for (const s of steps) C.recordPlay(state, { id: 'ode', title: 'Ode', kind: 'piece', stage: s.id, steps, hands: s.hands, mode: s.mode, score: 95, notes: 60, seconds: 80, bars: [], whole: true }, noon + 7 * DAY);
  C.recordPlay(state, { id: 'greensleeves', title: 'Greensleeves', kind: 'piece', stage: 'both', steps, hands: 'both', mode: 'wait', score: 92, notes: 60, seconds: 80, bars: [], whole: true }, noon + 7 * DAY);
  practise(state, 8, noon + 7 * DAY); state.voice.low = 48; state.voice.high = 67;
  for (let day = 8; day < 14; day++) { const p = C.todaysPlan(state, LISTS.piano, noon + day * DAY); all.push(...p.items.map(i => i.go.exercise || i.kind)); assert.ok(p.items.length >= 4 && p.items.length <= 6); assert.equal(p.items[0].go.hands, 'both'); }
  for (const k of ['scale', 'sight', 'sing', 'ear', 'piece']) assert.ok(all.includes(k), k);
});

test('another instrument on the same day gets its own plan and keeps what is done', () => {
  const state = player('piano'), one = C.todaysPlan(state, LISTS.piano, noon);
  C.recordEar(state, true, { last: true }, noon); assert.equal(one.items.find(i => i.kind === 'ear').done, 1);
  assert.equal(C.todaysPlan(state, LISTS.piano, noon), one, 'the plan of a day stays');
  state.settings.me = 'guitar'; const two = C.todaysPlan(state, LISTS.guitar, noon);
  assert.equal(two.items[0].kind, 'tuner'); assert.equal(two.items.find(i => i.kind === 'ear').done, 1);
});

test('every kind of exercise can be ticked off', () => {
  const done = (state, kind) => state.plan.items.find(i => i.kind === kind)?.done;
  const g = player('guitar'); practise(g, 1); C.todaysPlan(g, LISTS.guitar, noon + DAY); const pair = g.plan.items.find(i => i.kind === 'changes').go.pair;
  assert.equal(pair.length, 2); C.tick(g, 'tuner', null, noon + DAY); C.recordChanges(g, { pair, n: 12 }, noon + DAY);
  assert.deepEqual([done(g, 'tuner'), done(g, 'changes')], [1, 1]);
  const p = player('piano'); C.todaysPlan(p, LISTS.piano, noon);
  const song = getPiece('ode'), steps = C.ladderFor(song), run = (stage, mode, more = {}) => C.recordPlay(p, { id: 'ode', title: 'Ode', kind: 'piece', stage, steps, hands: 'rh', mode, score: 100, notes: 60, seconds: 80, bars: [], whole: true, ...more }, noon);
  C.recordPlay(p, { id: 'first', title: 'First', kind: 'first', steps, hands: 'rh', mode: 'wait', score: 90, notes: 15, seconds: 30, bars: [], whole: true }, noon);
  assert.equal(done(p, 'first'), 1); assert.equal(p.pieces.first, undefined, 'an exercise is no piece');
  run('listen', 'listen'); assert.ok(!done(p, 'piece'), 'to hear a piece is not to play it');
  run('rh', 'wait'); assert.equal(done(p, 'piece'), 1);
});

test('the next step of a piece is named in the plan', () => {
  const state = player('piano'); const plan = C.todaysPlan(state, LISTS.piano, noon), song = getPiece('ode'), steps = C.ladderFor(song);
  assert.equal(plan.items[1].sub, 'Listen');
  C.recordPlay(state, { id: 'ode', title: 'Ode', kind: 'piece', stage: 'listen', steps, hands: 'both', mode: 'listen', score: 0, notes: 0, seconds: 60, bars: [], whole: true }, noon);
  assert.equal(C.todaysPlan(state, LISTS.piano, noon).items[1].sub, 'Right hand');
});

test('songs for you: easy ones at first, begun ones in front, then a little harder', () => {
  const state = player('piano'), ids = () => C.forYou(state, LISTS.piano).map(p => p.id), level = id => LISTS.piano.find(p => p.id === id).level;
  assert.equal(ids().length, 4); assert.ok(ids().every(id => level(id) <= 2), ids().join());
  const steps = C.LADDER, run = (id, stage) => C.recordPlay(state, { id, title: id, kind: 'piece', stage, steps, hands: 'both', mode: 'wait', score: 95, notes: 60, seconds: 80, bars: [], whole: true }, noon);
  run('twinkle', 'rh'); assert.equal(ids()[0], 'twinkle'); assert.ok(!C.forYou(state, LISTS.piano, { skip: 'twinkle' }).some(p => p.id === 'twinkle'));
  run('greensleeves', 'band'); assert.ok(ids().slice(1).every(id => level(id) >= level('greensleeves') - 0.5), ids().join());
  assert.ok(!ids().includes('greensleeves'), 'finished');
  const sing = C.toSing(state, LISTS.sing); assert.equal(sing.length, 4); state.voice.best[sing[0].id] = 60; state.voice.best[sing[1].id] = 95;
  assert.equal(C.toSing(state, LISTS.sing)[0].id, sing[0].id, 'what did not go well yet'); assert.ok(!C.toSing(state, LISTS.sing).some(p => p.id === sing[1].id));
});

test('the first tune needs five keys and one hand', () => {
  const s = firstTune(), rh = s.parts.find(p => p.role === 'rh').notes;
  assert.equal(rh.length, 15); assert.equal(s.end, 16);
  assert.ok(rh.every(n => [60, 62, 64, 65, 67].includes(n.midi)));
  assert.deepEqual(rh.slice(0, 8).map(n => n.midi), getPiece('ode').parts[0].notes.slice(0, 8).map(n => n.midi), 'it is the Ode to Joy');
  assert.equal(s.praise.length, 2);
});

test('the first riddles are tunes that everybody knows', () => {
  const known = FAMOUS.map(t => THEMES.find(x => x[0] === t));
  assert.ok(known.every(Boolean), FAMOUS.filter((_, i) => !known[i]).join());
  for (const t of known) assert.ok(THEMES.length > 40 && known.filter(x => x[1] !== t[1]).length >= 3);
});

test('explanations are one short sentence', () => {
  for (const { title, text } of [...G.AREAS, ...C.LADDER, ...C.GUITAR_LADDER, ...C.TAB_LADDER]) { assert.ok(text.length <= 34, text); assert.ok(title.length <= 18, title); assert.ok(!/[.!]$/.test(text), text); }
});
