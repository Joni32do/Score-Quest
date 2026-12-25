/* Offline copy. The app always starts from the copy: at once, complete, with or without a network. Meanwhile the files are
   compared with the server. If any has changed, a whole new copy is made and the page is told, so versions never mix. */

const SOUNDS = 'score-quest-media-1';             // raise the number when files in MEDIA change
const COPY = 'score-quest-code-', DONE = 'complete';
const CODE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'quest/index.html',
  'js/main.js', 'js/app.js', 'js/session.js',
  'js/audio/band.js', 'js/audio/engine.js', 'js/audio/input.js', 'js/audio/mic.js', 'js/audio/voice-in.js',
  'js/core/analysis.js', 'js/core/chart.js', 'js/core/chordear.js', 'js/core/coach.js', 'js/core/dsp.js', 'js/core/ear.js', 'js/core/guide.js', 'js/core/guitar.js', 'js/core/identify.js', 'js/core/links.js', 'js/core/midi.js',
  'js/core/notation.js', 'js/core/pluck.js', 'js/core/practice.js', 'js/core/song.js', 'js/core/store.js', 'js/core/tab.js', 'js/core/theory.js', 'js/core/voice.js',
  'js/data/exercises.js', 'js/data/library.js', 'js/data/songs.js', 'js/data/themes.js',
  'js/ui/board.js', 'js/ui/cards.js', 'js/ui/dom.js', 'js/ui/frets.js', 'js/ui/keys.js', 'js/ui/lane.js', 'js/ui/readout.js', 'js/ui/result.js', 'js/ui/roll.js', 'js/ui/sheet.js', 'js/ui/shelf.js', 'js/ui/theme.js', 'js/ui/words.js',
  'js/views/games.js', 'js/views/guitar.js', 'js/views/listen.js', 'js/views/play.js', 'js/views/practice.js', 'js/views/settings.js', 'js/views/sing.js', 'js/views/songbook.js', 'js/views/strings.js', 'js/views/today.js', 'js/views/video.js', 'js/views/welcome.js',
];
const MEDIA = [
  'assets/fonts/noto-music-subset.woff2', 'assets/icons/icon-180.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png',
  'assets/samples/index.json', ...['piano', 'guitar', 'bass', 'mallet', 'organ', 'strings', 'choir', 'brass', 'reed', 'flute', 'drums'].map(n => `assets/samples/${n}.m4a`),
];

self.addEventListener('install', e => e.waitUntil((async () => {
  const sounds = await caches.open(SOUNDS), here = await Promise.all(MEDIA.map(u => sounds.match(u))), missing = MEDIA.filter((_, i) => !here[i]);
  await Promise.all([sounds.addAll(missing.map(u => new Request(u, { cache: 'reload' }))), download('reload').then(keep)]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil(tidy(1).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'check') e.waitUntil(check()); });
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;           // YouTube and the like go their own way
  e.respondWith(url.pathname.includes('/assets/') ? sound(e, request) : code(e, request, url));
});

/** All files of the app and this script itself, fresh from the server. Fails if a single one is missing. */
const download = cache => Promise.all([...CODE, 'sw.js'].map(async u => { const r = await fetch(u, { cache }); if (!r.ok || r.redirected) throw new Error(`${u}: ${r.status}`); return [u, r]; }));

/** Store a complete set. The mark comes last, so that a copy cut short is never used. "no-cache" makes the browser ask here
    for every file. Otherwise its own short memory would mix files of the last version into the new one after a reload.
    (Safari does that with rel="modulepreload" in any case, so index.html must not use it.) */
async function keep(files) {
  const name = COPY + Date.now(), c = await caches.open(name);
  await Promise.all(files.map(async ([u, r]) => c.put(u, new Response(await r.blob(), { headers: { 'content-type': r.headers.get('content-type'), 'cache-control': 'no-cache' } }))));
  await c.put(DONE, new Response('yes'));
  current = name;
}
let current = null;
const copies = async () => (await caches.keys()).filter(k => k.startsWith(COPY)).sort((a, b) => b.slice(COPY.length) - a.slice(COPY.length));
async function newest() {
  if (current && await caches.has(current)) return current;
  for (const name of await copies()) if (await caches.match(DONE, { cacheName: name })) return (current = name);
  return (current = null);
}
/** Delete all copies except the newest `n`: a page that is open may still need the one before. The songs, which js/core/store.js keeps, stay. */
async function tidy(n) {
  for (const k of await copies()) {
    const whole = await caches.match(DONE, { cacheName: k }), old = Date.now() - k.slice(COPY.length) > 6e5;
    if (whole ? n-- < 1 : old) await caches.delete(k);
  }
  for (const k of await caches.keys()) if (k.startsWith('score-quest-') && k !== SOUNDS && !k.startsWith('score-quest-songs-') && !k.startsWith(COPY)) await caches.delete(k);
}

const pages = new Map();                          // which copy each open page came from
async function code(e, request, url) {
  const start = request.mode === 'navigate', copy = (!start && pages.get(e.clientId)) || await newest(), key = /\/quest\/$/.test(url.pathname) ? 'quest/index.html' : request;
  if (start) { if (copy) pages.set(e.resultingClientId, copy); e.waitUntil(check()); }
  return (copy && await caches.match(key, { cacheName: copy, ignoreSearch: true })) || fetch(request);
}
async function sound(e, request) {
  const hit = await caches.match(request, { cacheName: SOUNDS, ignoreSearch: true });
  if (hit) return hit;
  const r = await fetch(request);
  if (r.status === 200) { const copy = r.clone(); e.waitUntil(caches.open(SOUNDS).then(c => c.put(request, copy)).catch(() => {})); }
  return r;
}

/** Is there anything new? Without a network nothing happens. */
let busy = null, last = 0;
function check() {
  if (!busy && Date.now() - last > 2e4) busy = compare().catch(() => {}).finally(() => { busy = null; last = Date.now(); });
  return busy;
}
async function compare() {
  const name = await newest();
  if (!name) return;
  const files = await download('no-cache');
  const same = await Promise.all(files.map(async ([u, r]) => { const [now, was] = await Promise.all([r.clone().text(), caches.match(u, { cacheName: name }).then(x => x?.text())]); return now === was; }));
  if (same.every(Boolean)) return;
  if (!same[same.length - 1]) return;             // a new script brings its own list of files, and the browser looks for that by itself
  await keep(files); await tidy(2);
  for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage('new version');
}
