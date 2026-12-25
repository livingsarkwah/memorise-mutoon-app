/*
 * Service worker: makes the website work offline once it has been opened,
 * and lets it be installed as an app (Android "Install", iPhone "Add to Home Screen").
 *
 * Strategy, kept deliberately simple:
 *  - Pages, code and texts: network first, so updates show up straight away;
 *    the cached copy is used when offline.
 *  - Fonts, icons and audio: cache first, they don't change.
 *
 * Bump VERSION to throw away old caches after a big change.
 */
const VERSION = 'v1';
const CACHE = `memorise-${VERSION}`;
const PRECACHE = ['./', './index.html', './manifest.webmanifest', './fonts/fonts.css', './texts/index.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

/** Saves the app shell, its built JS/CSS (names change every build) and every bundled text. */
async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(PRECACHE);
  const html = await (await cache.match('./index.html')).text();
  const assets = [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const { texts } = await (await cache.match('./texts/index.json')).json();
  await cache.addAll([...assets, ...texts.map((id) => `./texts/${id}/content.json`)]);
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Audio is fetched in byte ranges; let the browser handle those directly.
  if (request.headers.has('range')) return;

  const cacheFirst = /\/(fonts|icons)\/|\.(mp3|m4a|ogg|woff2)$/.test(request.url);
  event.respondWith(cacheFirst ? fromCacheFirst(request) : fromNetworkFirst(request));
});

async function fromCacheFirst(request) {
  const cached = await caches.match(request);
  return cached || save(request, await fetch(request));
}

async function fromNetworkFirst(request) {
  try {
    return save(request, await fetch(request));
  } catch {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === 'navigate') return caches.match('./index.html');
    throw new Error('Offline and not cached: ' + request.url);
  }
}

function save(request, response) {
  if (response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return response;
}
