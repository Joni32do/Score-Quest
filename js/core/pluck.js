/* Single notes on the guitar: which string, which fret, which finger. For tabs, and for the tune of every song.
   Strings are counted from the low E (0) to the high E (5), as in guitar.js. The hand lies where its index finger is: at fret `pos`. */

import { TUNING, keyBelow } from './guitar.js';
import { clamp, mod } from './theory.js';
import { finish, fromLibrary, beatToSec } from './song.js';

const EPS = 0.02, BEAM = 36;
/** Notes that start together, in the order of time. */
export function together(notes) {
  const at = new Map();
  for (const n of notes) { const k = Math.round(n.beat * 96); if (!at.has(k)) at.set(k, { beat: n.beat, notes: [] }); at.get(k).notes.push(n); }
  return [...at.values()].sort((a, b) => a.beat - b.beat);
}
/** Every way to put these notes on different strings, within the reach of one hand. */
function ways(notes, most, capo, tuning) {
  const given = notes.every(n => n.fixed), out = [], pick = (i, list) => {
    if (i === notes.length) { const f = list.map(x => x.fret).filter(Boolean); if (given || !f.length || Math.max(...f) - Math.min(...f) < 5) out.push(list); return; }
    const n = notes[i];
    if (n.string !== undefined && n.fixed) return list.some(x => x.string === n.string) ? null : pick(i + 1, [...list, { n, string: n.string, fret: n.midi - tuning[n.string] - capo }]);
    tuning.forEach((open, string) => { const fret = n.midi - open - capo; if (fret >= 0 && fret <= most && !list.some(x => x.string === string)) pick(i + 1, [...list, { n, string, fret }]); });
  };
  pick(0, []);
  return out;
}

/**
 * Finds a place for every note: near the nut, with little moving about, and so that long notes can ring on.
 * Sets `string`, `fret`, `finger` (0 = open) and `pos` of each note. Notes that are marked `fixed` keep their string.
 * Frets are counted from the capo. Returns the notes that cannot be played, which stay without a string.
 */
export function layOut(notes, { most = 15, capo = 0, tuning = TUNING } = {}) {
  const lost = [];
  let beam = [{ cost: 0, pos: 1, on: [], idle: true, list: null, back: null }];
  for (const s of together(notes)) {
    let list = s.notes.slice().sort((a, b) => b.midi - a.midi), all = ways(list, most, capo, tuning);
    while (!all.length && list.length) { const n = list.splice(list.length > 1 ? 1 : 0, 1)[0]; delete n.string; lost.push(n); all = ways(list, most, capo, tuning); }        // more than six fingers and strings can do: an inner note goes
    if (!list.length) continue;
    const next = [];
    for (const b of beam) for (const way of all) {
      const low = way.filter(x => x.fret), min = Math.min(...low.map(x => x.fret)), max = Math.max(...low.map(x => x.fret)), hands = [];
      if (!low.length) hands.push([b.pos, 0]);
      const rings = b.on.filter(h => h.end > s.beat + EPS * 3), alone = low.length < 2 && !rings.some(h => h.fret);
      if (low.length) { for (let p = Math.max(1, max - 3); p <= min; p++) hands.push([p, 0]); if (!alone && max > 4) hands.push([max - 4, 1.1]); if (!alone && min > 1 && min + 4 >= max) hands.push([min + 1, 1.4]); if (!hands.length) hands.push([min, 3]); }       // a stretch only if other fingers have to stay
      for (const [pos, stretch] of hands) {
        let cost = b.cost + stretch + 0.15 * (pos - 1);
        if (pos !== b.pos) cost += (0.6 + 0.25 * Math.abs(pos - b.pos)) * (b.idle ? 0.5 : 1);
        for (const x of low) cost += 0.1 + 0.02 * x.fret + (x.fret > pos + 2 ? 0.06 : 0);
        const kept = [];
        for (const h of rings) {
          const hit = way.find(x => x.string === h.string), left = Math.min(1, h.end - s.beat);
          if (hit) { if (hit.n.midi !== h.midi) cost += 1.2 * left; }                                              // the string is needed again
          else if (h.fret && (h.fret < pos - 1 || h.fret > pos + 4 || Math.abs(pos - b.pos) > 1)) cost += 0.8 * left;                              // the hand moves away
          else { kept.push(h); if (h.fret && pos !== b.pos) cost += 0.5 * left; }                                     // that finger would have to stretch
        }
        const down = [...low, ...kept.filter(h => h.fret)], frets = down.map(x => x.fret);
        cost += 0.15 * (frets.length - new Set(frets).size) + (new Set(frets.map((f, i) => (f === pos ? 'i' : i))).size > 4 ? 6 : 0);
        const was = b.list?.find(x => x.fret), one = low.length === 1 && was && b.list.length === 1 && low[0].fret === was.fret && low[0].string !== was.string;
        if (one) cost += 0.2;                                                                                  // the same finger would have to hop
        next.push({ cost, pos, idle: !down.length, on: [...kept, ...way.map(x => ({ string: x.string, fret: x.fret, midi: x.n.midi, end: x.n.beat + x.n.dur }))], list: way, back: b, beat: s.beat });
      }
    }
    next.sort((a, b) => a.cost - b.cost);
    const seen = new Set();
    beam = next.filter(x => { const k = x.pos + '|' + x.on.map(h => h.string + ':' + h.fret).sort().join(); return !seen.has(k) && seen.add(k); }).slice(0, BEAM);
  }
  const path = [];
  for (let b = beam[0]; b?.back; b = b.back) path.push(b);
  path.reverse();
  let held = [], last = [];
  path.forEach((step, i) => {
    held = held.filter(h => h.end > step.beat + EPS * 3 && !step.list.some(x => x.string === h.string) && step.on.some(o => o.string === h.string && o.fret === h.fret));
    // Notes that come at once or while these still ring belong to the same grip, so they get their fingers together.
    const now = step.list.filter(x => x.fret), end = Math.max(step.beat + 0.95, Math.min(...now.map(x => x.n.beat + x.n.dur))), grip = [...now];
    for (let k = i + 1; now.length && k < path.length && path[k].pos === step.pos && path[k].beat < end - EPS * 3 && grip.length < 5; k++) {
      if (path[k].list.some(x => [...grip, ...held].some(y => y.string === x.string && y.fret !== x.fret))) break;
      grip.push(...path[k].list.filter(x => x.fret && ![...grip, ...held].some(y => y.string === x.string)));
    }
    last = last.filter(l => l.beat > step.beat - 1.05);
    const fingers = place(grip, held, last, step.pos, step.on.filter(o => !o.fret).map(o => o.string));
    for (const x of step.list) Object.assign(x.n, { string: x.string, fret: x.fret, finger: x.fret ? fingers.get(x) : 0, pos: step.pos });
    const fresh = step.list.filter(x => x.fret).map(x => ({ string: x.string, fret: x.fret, finger: x.n.finger, beat: step.beat, end: x.n.beat + x.n.dur }));
    held = [...held, ...fresh]; last = [...last.filter(l => !step.list.some(x => x.string === l.string)), ...fresh];
  });
  return lost;
}
/** Fingers for the notes of one grip: one finger per fret from the place of the hand, none twice, and none that is still needed. */
function place(list, held, last, pos, open) {
  const order = list.slice().sort((a, b) => a.fret - b.fret || a.string - b.string), n = order.length, best = { cost: Infinity, at: [] }, at = [];
  // What each finger costs for each note, whatever the others do.
  const alone = order.map(x => [1, 2, 3, 4].map(f => {
    const usual = clamp(x.fret - pos + 1, 1, 4), owner = held.find(h => h.finger === f);
    let c = (f < usual ? 1.25 : 1.2) * Math.abs(f - usual);
    for (const h of held) if ((h.fret < x.fret && h.finger > f) || (h.fret > x.fret && h.finger < f)) c += 3;
    if (owner && owner.fret !== x.fret) c += 5;
    for (const l of last) {                                                                                    // what the fingers have just done
      if (l.string === x.string) c += l.fret === x.fret ? (l.finger === f ? -0.3 : 0.4) : l.finger === f ? 0.4 : 0;
      else if (l.finger === f && !held.includes(l)) c += l.fret === x.fret ? 0.9 : 0.2;
    }
    return c;
  }));
  // Strings below a flat finger that sound open or lower: there it cannot lie.
  const under = order.map(x => [...open, ...[...list, ...held].filter(y => y.fret < x.fret).map(y => y.string)]);
  const go = (i, cost) => {
    if (cost >= best.cost) return;
    if (i === n) { best.cost = cost; best.at = at.slice(); return; }
    const x = order[i];
    for (let f = 1; f <= 4; f++) {
      let c = alone[i][f - 1], flat = 0, low = x.string, high = x.string;
      const lie = s => { flat++; low = Math.min(low, s); high = Math.max(high, s); };
      for (const h of held) if (h.finger === f && h.fret === x.fret) lie(h.string);
      for (let k = 0; k < i; k++) { const y = order[k], g = at[k]; if (g === f) { if (y.fret === x.fret) lie(y.string); else c += 9; } else if (g > f) c += y.fret < x.fret ? 5 : 0.6; }
      // One finger may lie across several strings, best the first one.
      if (flat) c += (f > 1 ? 1.7 : flat > 1 ? 0.1 : 0.8) + (under[i].some(s => s > low && s < high) ? 9 : 0);
      at[i] = f; go(i + 1, cost + c);
    }
  };
  go(0, 0);
  return new Map(order.map((x, i) => [x, best.at[i]]));
}

/** The first fret to show when only `n` fit on the screen: with as many of the next notes in view as possible, and no move without need. */
export function lookAt(notes, n, from = 1) {
  let lo = 99, hi = 0;
  for (const { fret } of notes) if (fret) { const a = Math.min(lo, fret), b = Math.max(hi, fret); if (b - a >= n) break; lo = a; hi = b; }
  return !hi ? from : hi <= n ? 1 : lo < from || hi >= from + n ? lo : from;
}

/** A tab keeps its progress apart from that at the piano and from that with chords. */
export const slot = id => 'tab:' + id;
/** A song for one guitar: its notes get strings and fingers. */
export function onStrings(song) {
  const [part] = song.parts;
  part.program = 24; song.tab = true; song.capo ||= 0; song.tuning ||= TUNING;
  layOut(part.notes, { capo: song.capo, tuning: song.tuning });
  part.notes = part.notes.filter(n => n.string !== undefined);
  return song;
}
/** A piece from the list. Its file says on which string every note is, with one digit each. */
export function fromTabs(d) {
  const song = Object.assign(fromLibrary(d), { by: d.by });
  song.parts[0].notes.forEach((n, i) => { n.string = Number(d.tab[i]); n.fixed = true; });
  return onStrings(song);
}
/** How hard a tab is, from 1 to about 9: how fast it goes, how much sounds at once, and how the hand has to travel. */
export function tabLevel(song) {
  const steps = together(song.parts[0].notes.filter(n => !n.small)), n = steps.length, share = k => steps.filter(s => s.notes.length >= k).length / n, moves = steps.filter((s, i) => i && s.notes[0].pos !== steps[i - 1].notes[0].pos).length;
  const rate = n / beatToSec(song, song.end), high = Math.max(...steps.map(s => s.notes[0].pos)), busy = steps.reduce((a, s) => a + s.notes.filter(x => x.fret).length, 0) / n;
  return clamp(Math.round(-2.9 + 1.65 * Math.log2(1 + rate) + 1.8 * share(2) + 2.4 * share(3) + 13.5 * moves / n + 0.375 * (high - 1) + 0.75 * busy), 1, 9);
}
/**
 * The tune of a song as a tab: an octave lower, because that is where a guitar sounds, and `down` half steps lower still, where its chords are easy.
 * `tune`: the notes to play. The rest is how the chords are held, as from `part` in guitar.js. With a capo everything sounds higher.
 */
export function tuneOf(song, tune, { down = 0, capo = 0, shapes = [] } = {}) {
  const lows = tune.map(n => n.midi - down), low = Math.min(...lows), high = Math.max(...lows);
  let best = 0, cost = Infinity;
  for (const k of [-24, -12, 0, 12]) { const c = Math.max(0, 40 - low - k) * 50 + Math.max(0, high + k - 67) + 0.4 * Math.max(0, 48 - low - k); if (c < cost) { cost = c; best = k; } }
  const notes = tune.map(({ beat, dur, midi, vel, syl, small }) => ({ beat, dur, midi: midi - down + best + capo, vel, ...(syl ? { syl } : {}), ...(small ? { small } : {}) }));
  const out = finish({
    ...song, id: slot(song.id), source: 'library', canon: null, melody: null, found: undefined, level: undefined, capo,
    keys: song.keys.map(k => ({ ...k, sf: keyBelow(k.sf, k.minor, down - capo) })), parts: [{ name: 'Guitar', role: 'rh', program: 24, notes }],
    chords: shapes.map(({ beat, dur, root, quality, bass, name }) => ({ beat, dur, root: mod(root + capo, 12), quality, bass: mod((bass ?? root) + capo, 12), name })),
  }, song.pickup);
  return onStrings(out);
}
