// Dirt-first service worker: app shell offline, cache-first map data, user-downloaded areas.
const VER = '2026-12-15b';
const SHELL = 'dirtfirst-shell-' + VER, RUNTIME = 'dirtfirst-runtime-v1', OFF = 'dirtfirst-offline-v1';
const SHELL_FILES = ['./', 'index.html', 'router.js', 'vendor/leaflet.min.js', 'vendor/leaflet.min.css', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'data/index.json', 'data/overview.json'];
const RUNTIME_MAX = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dirtfirst-shell-') && k !== SHELL).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isMapData = u => u.origin === self.location.origin && /\/data\/(net|terrain|sat)\//.test(u.pathname);
const isRemoteTile = u => u.hostname === 'basemap.nationalmap.gov' || u.hostname === 'fonts.gstatic.com' || u.hostname === 'fonts.googleapis.com';

async function trim() {
  const c = await caches.open(RUNTIME), ks = await c.keys();
  for (let i = 0; i < ks.length - RUNTIME_MAX; i++) await c.delete(ks[i]);
}
async function cacheFirst(req) {
  const hit = await caches.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    const c = await caches.open(RUNTIME); c.put(req, res.clone()).then(() => Math.random() < .05 && trim());
  }
  return res;
}
async function shellFirst(req) {
  const hit = await caches.match(req, { ignoreSearch: true });
  const net = fetch(req).then(res => { if (res.ok) caches.open(SHELL).then(c => c.put(req, res.clone())); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => { caches.open(SHELL).then(c => c.put('index.html', res.clone())); return res; })
      .catch(() => caches.match('index.html')));
    return;
  }
  if (isMapData(u) || isRemoteTile(u)) { e.respondWith(cacheFirst(req)); return; }
  if (u.origin === self.location.origin) e.respondWith(shellFirst(req));
});
