/* What the app remembers. Progress lives in localStorage, imported MIDI files in IndexedDB. */

const KEY = 'scoreQuest.app.v1', QUEST_KEY = 'scoreQuest.v1';

const DEFAULTS = () => ({
  v: 1, xp: 0, goal: 10, days: {}, freezes: 1, badges: {}, plan: null, pieces: {}, warmups: 0,
  voice: { low: null, high: null, best: {} }, ear: { played: 0, right: 0, best: 0 }, sight: { level: 1, good: 0 }, videos: [],
  settings: { input: 'auto', headphones: true, speed: 1, names: 'auto', band: true, metronome: false, calm: false, a4: 440, volume: 0.9 },
});

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    let saved = null;
    try { saved = JSON.parse(storage.getItem(KEY)); } catch { /* start fresh */ }
    const d = DEFAULTS();
    this.state = saved && typeof saved === 'object' ? { ...d, ...saved, voice: { ...d.voice, ...saved.voice }, ear: { ...d.ear, ...saved.ear }, sight: { ...d.sight, ...saved.sight }, settings: { ...d.settings, ...saved.settings } } : d;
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
    this.state = new Store(this.storage).state;
  }
  reset() { this.state = DEFAULTS(); this.save(); }
}

/* --- files ----------------------------------------------------------------------- */

let dbp = null;
const memory = new Map();                                  // private windows may refuse IndexedDB
function db() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('score-quest', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function run(mode, fn) {
  const s = (await db()).transaction('files', mode).objectStore('files');
  return new Promise((ok, no) => { const r = fn(s); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
export const Files = {
  /** { id, title, kind, data: ArrayBuffer | object, added } */
  async put(f) { try { await run('readwrite', s => s.put(f)); } catch { memory.set(f.id, f); } },
  async get(id) { try { return (await run('readonly', s => s.get(id))) || memory.get(id); } catch { return memory.get(id); } },
  async all() { try { return [...(await run('readonly', s => s.getAll())), ...memory.values()].sort((a, b) => b.added - a.added); } catch { return [...memory.values()]; } },
  async remove(id) { memory.delete(id); try { await run('readwrite', s => s.delete(id)); } catch { /* gone anyway */ } },
};
