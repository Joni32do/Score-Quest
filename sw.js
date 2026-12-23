/* Offline copy. Code comes from the network when it answers quickly, so a push is live at the next start;
   without a network the last copy is used. Sounds, font and icons hardly change and come from the copy first. */

const CACHE = 'score-quest-1';                    // raise the number when files in MEDIA change
const CODE = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'quest/index.html',
  'js/main.js', 'js/app.js', 'js/session.js',
  'js/audio/band.js', 'js/audio/engine.js', 'js/audio/input.js', 'js/audio/mic.js', 'js/audio/voice-in.js',
  'js/core/analysis.js', 'js/core/chordear.js', 'js/core/coach.js', 'js/core/dsp.js', 'js/core/ear.js', 'js/core/identify.js', 'js/core/links.js', 'js/core/midi.js',
  'js/core/notation.js', 'js/core/practice.js', 'js/core/song.js', 'js/core/store.js', 'js/core/theory.js', 'js/core/voice.js',
  'js/data/exercises.js', 'js/data/library.js', 'js/data/themes.js',
  'js/ui/dom.js', 'js/ui/keys.js', 'js/ui/lane.js', 'js/ui/readout.js', 'js/ui/result.js', 'js/ui/roll.js', 'js/ui/sheet.js',
  'js/views/games.js', 'js/views/listen.js', 'js/views/play.js', 'js/views/practice.js', 'js/views/settings.js', 'js/views/sing.js', 'js/views/today.js', 'js/views/video.js',
];
const MEDIA = [
  'assets/fonts/noto-music-subset.woff2', 'assets/icons/icon-180.png', 'assets/icons/icon-192.png', 'assets/icons/icon-512.png', 'assets/icons/icon-maskable-512.png',
  'assets/samples/index.json', ...['piano', 'guitar', 'bass', 'mallet', 'organ', 'strings', 'choir', 'brass', 'reed', 'flute', 'drums'].map(n => `assets/samples/${n}.m4a`),
];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll([...CODE, ...MEDIA].map(u => new Request(u, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('score-quest-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;           // YouTube and the like go their own way
  e.respondWith(url.pathname.includes('/assets/') ? mediaFirst(request) : codeFirst(e, request));
});

async function mediaFirst(request) {
  const c = await caches.open(CACHE), hit = await c.match(request, { ignoreSearch: true });
  if (hit) return hit;
  const r = await fetch(request);
  if (r.ok && r.status === 200) c.put(request, r.clone());
  return r;
}
async function codeFirst(e, request) {
  const c = await caches.open(CACHE);
  const net = fetch(request, { cache: 'no-cache' }).then(r => { if (r.ok) e.waitUntil(c.put(request, r.clone())); return r; });
  net.catch(() => {});
  const late = new Promise(done => setTimeout(done, 3000));
  try { const r = await Promise.race([net, late]); if (r) return r; } catch { /* offline */ }
  return (await c.match(request, { ignoreSearch: true })) || (request.mode === 'navigate' && !request.url.includes('/quest') ? await c.match('./') : null) || net;
}
