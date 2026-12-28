/*
 * BuddyLift service worker. Deliberately tiny: it never caches pages, data or code, so the app can
 * never show an old version or someone else's data. Its only job is to show a friendly "You're
 * offline" screen (instead of the browser's error page) when the installed app opens with no internet.
 */
const CACHE = 'buddylift-offline-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([OFFLINE_URL, '/icon-192.png'])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Only full page loads; everything else (API, scripts, images) goes straight to the network.
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL)));
});
