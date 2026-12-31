/*
 * Shush – Service Worker
 *
 * Caches:
 *   shush-shell-<version>  App-Shell (HTML, CSS, JS, Manifest, Icons) – wird bei jedem
 *                          Shell-Update über VERSION geleert und neu befüllt.
 *   shush-audio-v1         MP3-Titel – bleibt bei Shell-Updates erhalten (echte Offline-Kopie).
 *   shush-images-v1        Titelbilder – bleiben bei Shell-Updates erhalten.
 *   shush-data-v1          tracks.json – bleibt bei Shell-Updates erhalten.
 *
 * Wenn du eine MP3-Datei unter GLEICHEM Namen austauschst, erhöhe AUDIO_CACHE
 * (z. B. auf 'shush-audio-v2'), damit alte Offline-Kopien verworfen werden.
 */

const VERSION = 'v6';
const SHELL_CACHE = `shush-shell-${VERSION}`;
const AUDIO_CACHE = 'shush-audio-v2';
const IMAGE_CACHE = 'shush-images-v1';
const DATA_CACHE = 'shush-data-v1';
const KEEP_CACHES = [SHELL_CACHE, AUDIO_CACHE, IMAGE_CACHE, DATA_CACHE];

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const scope = self.registration.scope;
      const requests = SHELL_ASSETS.map((path) => new Request(new URL(path, scope).href, { cache: 'reload' }));
      await cache.addAll(requests);
      // Kein automatisches skipWaiting: Ein Update wartet, bis die App es über
      // den Update-Hinweis im Header freigibt (Nachricht SKIP_WAITING) –
      // beim allerersten Installieren gibt es keinen alten Worker und der
      // neue wird sofort aktiv.
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0];
  if (data.type === 'GET_VERSION') {
    if (port) port.postMessage({ version: VERSION });
  } else if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    if (port) port.postMessage({ ok: true, version: VERSION });
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('shush-') && !KEEP_CACHES.includes(key))
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Reichweiten-Anfragen des <audio>-Elements (Streaming) nie abfangen –
  // teilweise Antworten (206) dürfen nicht in den Cache.
  if (request.headers.has('range')) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request));
    return;
  }

  if (url.pathname.endsWith('/tracks.json')) {
    event.respondWith(handleData(request));
    return;
  }

  if (/\.(mp3|m4a|ogg|wav|flac)$/i.test(url.pathname)) {
    event.respondWith(handleAudio(request));
    return;
  }

  if (/\.(png|jpe?g|webp|svg|gif|avif|ico)$/i.test(url.pathname)) {
    event.respondWith(handleImage(request));
    return;
  }

  // Übrige Shell-Dateien (styles.css, app.js, manifest.webmanifest …) kommen
  // ausschließlich aus dem Shell-Cache – so startet die App auch bei komplett
  // abgeschaltetem Server (nicht nur bei „offline“ im Browser).
  if (/\.(css|js|webmanifest)$/i.test(url.pathname)) {
    event.respondWith(handleShell(request));
    return;
  }
});

async function handleNavigate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const indexUrl = new URL('./index.html', self.registration.scope).href;
  const cached = await cache.match(indexUrl);
  if (cached) return cached;
  return fetch(request);
}

async function handleShell(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return fetch(request);
}

// tracks.json: online immer frisch (GitHub-Pages-CDN-Cache wird umgangen),
// offline aus dem Daten-Cache.
async function handleData(request) {
  const cache = await caches.open(DATA_CACHE);
  const key = new URL(request.url);
  key.search = '';
  try {
    const response = await fetch(new Request(key.href, { cache: 'no-store' }));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await cache.put(key.href, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(key.href);
    if (cached) return cached;
    return new Response(JSON.stringify({ error: 'tracks-unavailable' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
}

// Audio: cache-first. Bei einem Fehlschlag (offline, nicht gespeichert)
// lehnt fetch ab – die App zeigt dann einen Hinweis.
async function handleAudio(request) {
  const cache = await caches.open(AUDIO_CACHE);
  const cached = await cache.match(request.url);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok && response.status === 200) {
    await cache.put(request.url, response.clone());
  }
  return response;
}

// Bilder: erst in irgendeinem Cache (auch Shell-Cache) suchen, sonst laden
// und im Bild-Cache ablegen.
async function handleImage(request) {
  const anyCache = await caches.match(request);
  if (anyCache) return anyCache;
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}
