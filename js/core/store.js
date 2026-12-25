/* What the app remembers. Progress lives in localStorage, imported MIDI files in IndexedDB, opened songs in a cache of their own. */

import { settleIn } from './guide.js';

const KEY = 'scoreQuest.app.v1', QUEST_KEY = 'scoreQuest.v1';

const DEFAULTS = () => ({
  v: 2, xp: 0, goal: 10, days: {}, freezes: 1, badges: {}, plan: null, pieces: {}, warmups: 0,
  voice: { low: null, high: null, best: {} }, ear: { played: 0, right: 0, best: 0 }, sight: { level: 1, good: 0 }, videos: [], shelf: {}, guitar: {}, changes: {}, seen: {}, tips: {},
  settings: { me: null, input: 'auto', headphones: null, names: 'auto', band: true, metronome: false, volume: 0.9, hear: true, on: 'piano', strum: false },       // headphones: null means nobody asked yet
});

/** The browser may refuse its storage altogether. */
const local = () => { try { return globalThis.localStorage; } catch { return null; } };
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x);

export class Store {
  constructor(storage = local()) { this.storage = storage; this.#load(); }
  #load() { this.#read(); settleIn(this.state, this.questSave()); }
  #read() {
    let saved = null;
    try { saved = JSON.parse(this.storage.getItem(KEY)); } catch { /* start fresh */ }
    const s = this.state = DEFAULTS();
    if (!plain(saved)) return;
    // Only what has the right shape is taken over, so a damaged save costs its broken part and not the whole app.
    for (const [k, v] of Object.entries(saved)) {
      const d = s[k];
      if (k === 'plan') s.plan = Array.isArray(v?.items) ? v : null;
      else if (plain(d)) { if (plain(v)) s[k] = { ...d, ...v }; } else if (d === undefined || (typeof v === typeof d && Array.isArray(v) === Array.isArray(d))) s[k] = v;
    }
    if (!(saved.v >= 2) && s.settings.headphones) s.settings.headphones = null;                // was simply assumed before
    s.v = 2;
  }
  save() { try { this.storage.setItem(KEY, JSON.stringify(this.state)); return true; } catch { return false; } }
  set(name, value) { this.state.settings[name] = value; this.save(); }
  get settings() { return this.state.settings; }

  /** XP earned in the reading game counts too. */
  questSave() { try { return JSON.parse(this.storage.getItem(QUEST_KEY)) || {}; } catch { return {}; } }
  totalXp() { return this.state.xp + (this.questSave().xp || 0); }

  exportText() { return JSON.stringify({ app: 'score-quest', saved: this.state, quest: this.questSave() }, null, 1); }
  importText(text) {
    const d = JSON.parse(text);
    if (d?.app !== 'score-quest' || typeof d.saved !== 'object' || !d.saved) throw new Error('This is not a Score Quest backup.');
    this.storage.setItem(KEY, JSON.stringify(d.saved));
    if (d.quest && Object.keys(d.quest).length) this.storage.setItem(QUEST_KEY, JSON.stringify(d.quest));
    this.#load();
  }
  /** Points, streak and results, here and in the quest. The settings stay, but the app begins with its first question again. */
  reset() {
    const { settings, goal } = this.state, { settings: quest } = this.questSave();
    this.state = { ...DEFAULTS(), settings: { ...settings, me: null }, goal }; this.save();
    try { if (quest) this.storage.setItem(QUEST_KEY, JSON.stringify({ settings: quest })); else this.storage.removeItem(QUEST_KEY); } catch { /* nothing was stored */ }
  }
}

/* --- files ----------------------------------------------------------------------- */

let dbp = null;
const memory = new Map();                                  // private windows may refuse IndexedDB
function db() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('score-quest', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; ok(r.result); };
    r.onerror = () => no(r.error);
  });
}
async function once(mode, fn) {
  const s = (await db()).transaction('files', mode).objectStore('files');
  return new Promise((ok, no) => { const r = fn(s); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
/** iOS sometimes drops the connection while the app is in the background, so a failure is tried again on a new one. */
async function run(mode, fn) {
  try { return await once(mode, fn); } catch { const old = dbp; dbp = null; old?.then(d => d.close()).catch(() => {}); return once(mode, fn); }
}
export const Files = {
  /** { id, title, kind: 'midi' | 'tab', data: ArrayBuffer | text, added } */
  /** False if the file will be gone after closing the app. */
  async put(f) { try { await run('readwrite', s => s.put(f)); return true; } catch { memory.set(f.id, f); return false; } },
  async get(id) { try { return (await run('readonly', s => s.get(id))) || memory.get(id); } catch { return memory.get(id); } },
  /** Those of one kind, the newest first. */
  async all(kind) { let saved = []; try { saved = await run('readonly', s => s.getAll()); } catch { /* only what is in memory */ } return [...saved, ...memory.values()].filter(f => f.kind === kind).sort((a, b) => b.added - a.added); },
  async remove(id) { memory.delete(id); try { await run('readwrite', s => s.delete(id)); } catch { /* gone anyway */ } },
};

/* --- songs from the list ----------------------------------------------------------- */

export const Songs = {
  /** The notes: fetched when the song is opened for the first time, then kept on the device. Null if the site does not have it. */
  async get(id) {
    const url = `songs/${id}.json`, kept = await globalThis.caches?.open('score-quest-songs-1').catch(() => null);          // sw.js leaves this one alone
    const load = async () => {
      const r = await fetch(url, { cache: 'no-cache', signal: AbortSignal.timeout?.(15000) }), text = await r.text(), data = r.ok ? JSON.parse(text) : null;
      if (data) kept?.put(url, new Response(text)).catch(() => {});
      return data;
    };
    const had = await kept?.match(url).then(r => r?.json()).catch(() => null);
    if (had) { load().catch(() => {}); return had; }                                                                        // a corrected version is there the next time
    return load().catch(() => { throw new Error('No internet. Songs you have opened before still work.'); });
  },
};
