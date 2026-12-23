/* Three listening games: name the tune, name the interval, name the chord. Five questions a round. */

import { h, put, clear, icon, iconButton, button } from '../ui/dom.js';
import { showResult } from '../ui/result.js';
import { engine, store, openStage, closeStage, announce } from '../app.js';
import { recordEar } from '../core/coach.js';
import { THEMES } from '../data/themes.js';
import { parseNotes } from '../core/song.js';
import { CHORDS, INTERVALS } from '../core/theory.js';

const ROUND = 5;
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
/** Tunes in which each interval opens the melody. */
const MEMORY = { 1: 'the first two notes of Für Elise, upwards', 2: 'the first two notes of Frère Jacques', 3: 'the start of Greensleeves', 4: 'the start of When the Saints', 5: 'the start of Amazing Grace', 6: 'the most restless jump of all', 7: 'the jump in Twinkle, Twinkle', 8: 'the big jump in The Entertainer', 9: 'the start of My Bonnie', 10: 'an octave, one whole step too short', 11: 'an octave, a hair too short', 12: 'the same note, higher' };
const CHORD_SETS = [['', 'm'], ['', 'm', 'dim', '7'], ['', 'm', 'dim', '7', 'maj7', 'm7']];
const CHORD_TEXT = { '': ['Major', 'bright and at rest'], m: ['Minor', 'darker, also at rest'], dim: ['Diminished', 'tight and nervous'], 7: ['Seventh', 'wants to move on'], maj7: ['Major seventh', 'soft and dreamy'], m7: ['Minor seventh', 'mellow'] };

const GAMES = {
  tune: {
    title: 'Name that tune', ask: 'Which tune is this?',
    make() {
      const right = pick(THEMES), same = THEMES.filter(t => t !== right && t[3] === right[3] && t[1] !== right[1]), others = shuffle(same.length > 2 ? same : THEMES.filter(t => t !== right)).slice(0, 3), { notes } = parseNotes(right[2]), short = notes.filter(n => n.beat < 9 || n === notes[0]);
      const run = (list, bpm) => list.map(n => ({ midi: n.midi, at: n.beat * 60 / bpm, dur: n.dur * 60 / bpm, vel: 84 }));
      return { sound: run(short.length > 4 ? short : notes, 112), after: run(notes, 112), options: shuffle([right, ...others]).map(t => ({ label: t[0], sub: t[1], ok: t === right })), text: ok => `${ok ? 'Yes' : 'It was'}: ${right[0]}, ${right[1]}.` };
    },
  },
  interval: {
    title: 'Name the interval', ask: 'How far is it from the first note to the second?',
    make() {
      const n = store.state.ear.right, pool = n < 12 ? [2, 4, 7, 12] : n < 35 ? [2, 3, 4, 5, 7, 9, 12] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], right = pick(pool), root = 52 + Math.floor(Math.random() * 14);
      const options = [right, ...shuffle(pool.filter(x => x !== right)).sort((a, b) => Math.abs(a - right) - Math.abs(b - right)).slice(0, 3)].sort((a, b) => a - b), two = [{ midi: root, at: 0, dur: 0.85, vel: 84 }, { midi: root + right, at: 0.8, dur: 1.3, vel: 84 }];
      return { sound: two, after: [...two, { midi: root, at: 2.1, dur: 1.4, vel: 74 }, { midi: root + right, at: 2.1, dur: 1.4, vel: 74 }], options: options.map(i => ({ label: cap(INTERVALS[i]), sub: `${i} half step${i > 1 ? 's' : ''}`, ok: i === right })), text: ok => `${ok ? 'Yes' : 'It was'}: ${INTERVALS[right]}. Remember it as ${MEMORY[right]}.` };
    },
  },
  chord: {
    title: 'Name the chord', ask: 'What kind of chord is this?',
    make() {
      const n = store.state.ear.right, pool = CHORD_SETS[n < 12 ? 0 : n < 35 ? 1 : 2], right = pick(pool), root = 52 + Math.floor(Math.random() * 10), notes = CHORDS[right].pcs.map(p => root + p);
      const block = at => notes.map(m => ({ midi: m, at, dur: 1.5, vel: 76 }));
      return { sound: [...block(0), ...notes.map((m, i) => ({ midi: m, at: 1.6 + i * 0.28, dur: 1.5, vel: 72 }))], after: block(0), options: shuffle([right, ...shuffle(pool.filter(x => x !== right)).slice(0, 3)]).sort((a, b) => pool.indexOf(a) - pool.indexOf(b)).map(q => ({ label: CHORD_TEXT[q][0], sub: CHORD_TEXT[q][1], ok: q === right })), text: ok => `${ok ? 'Yes' : 'It was'} ${CHORD_TEXT[right][0].toLowerCase()}: ${CHORD_TEXT[right][1]}.` };
    },
  },
};
export const GAME_LIST = [['tune', 'hum'], ['interval', 'target'], ['chord', 'phones']].map(([id, ico]) => ({ id, ico, title: GAMES[id].title }));

export async function openGame(kind, next = null) {
  const game = GAMES[kind], marks = [], body = h('div', { class: 'stage-body game' });
  let q = null, run = 0, right = 0, started = performance.now(), answered = false, timer = 0;
  const stage = h('div', { class: 'stage', 'data-tone': 'listen', role: 'dialog', 'aria-label': game.title }, h('header', { class: 'stage-bar' }, iconButton('close', 'Close', () => closeStage()), h('div', { class: 't' }, h('b', null, game.title)), h('span', { style: { width: '46px' } })), body);
  openStage(stage, () => { clearTimeout(timer); if (engine.ctx) engine.hush(); });
  const sound = list => { engine.hush(); const t = engine.now + 0.08; for (const n of list) engine.play({ inst: 'piano', midi: n.midi, when: t + n.at, dur: n.dur, vel: n.vel }); };
  const dots = () => h('div', { class: 'dots', 'aria-label': `Question ${Math.min(ROUND, marks.length + 1)} of ${ROUND}` }, [...Array(ROUND).keys()].map(i => h('i', { class: marks[i] === undefined ? '' : marks[i] ? 'ok' : 'no' })));

  function ask() {
    q = game.make(); answered = false; started = performance.now();
    const say = h('p', { class: 'comment', 'aria-live': 'polite' }, game.ask), go = h('div', { class: 'after' }), answers = h('div', { class: 'answers' });
    q.options.forEach(o => put(answers, h('button', { type: 'button', class: 'btn', onclick: e => { if (!answered) reply(o, e.currentTarget); else sound(q.after); } }, h('span', null, h('b', null, o.label), h('small', null, o.sub)))));
    const reply = (o, el) => {
      answered = true; marks.push(o.ok); run = o.ok ? run + 1 : 0; if (o.ok) right++;
      [...answers.children].forEach((b, i) => { if (q.options[i].ok) b.classList.add('right'); else if (b === el) b.classList.add('wrong'); });
      say.textContent = q.text(o.ok);
      const r = recordEar(store.state, o.ok, { run: kind === 'tune' ? run : run, game: kind, seconds: Math.min(40, (performance.now() - started) / 1000) });
      store.save(); announce(r); sound(q.after);
      head.replaceWith(head = dots());
      put(go, button(marks.length < ROUND ? 'Next question' : 'See the result', () => (marks.length < ROUND ? ask() : finish()), { cls: 'primary wide' })); go.firstChild.focus({ preventScroll: true });
    };
    let head = dots();
    put(clear(body), head, h('div', { class: 'speaker' }, h('button', { type: 'button', class: 'main-btn big', 'aria-label': 'Play the sound again', onclick: () => sound(answered ? q.after : q.sound) }, icon('listen', 44))), say, answers, go);
    sound(q.sound);
  }
  function finish() {
    showResult({ score: 100 * right / ROUND, tone: 'listen', title: right === ROUND ? 'All of them!' : right >= 3 ? 'Good ears' : 'Ears grow with practice', text: right === ROUND ? 'Five out of five.' : `${right} of ${ROUND} right.`, reward: { ahead: right === ROUND },
      actions: [...(next ? [[next.label, () => next.run()]] : []), ['Another round', () => { marks.length = 0; run = right = 0; ask(); }, next ? '' : 'primary'], ['Close', () => closeStage(), 'quiet']], onclose: () => closeStage() });
  }
  put(clear(body), h('p', { class: 'empty' }, 'Loading sounds …'));
  const begin = async () => { await engine.start(); await engine.load(['piano', 'mallet']); if (stage.isConnected) ask(); };
  begin();
}
const cap = s => s[0].toUpperCase() + s.slice(1);
