const SHELL = 'navad-shell-v11';
const DATA = 'navad-data-v1';
const shellFiles = ['./', './index.html', './style.css', './app.js', './logic.js', './holding.js', './taf.js', './weather-race.js', './weather-decode.js', './weather-charts.js', './pattern.js', './pattern-ui.js', './manifest.webmanifest', './icons/icon-192-v3.png', './icons/icon-512-v3.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(SHELL).then(cache => cache.addAll(shellFiles)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(Promise.all([
  self.clients.claim(),
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('navad-shell-') && key !== SHELL).map(key => caches.delete(key))))
])));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (url.pathname.endsWith('/database.json')) {
    event.respondWith((async () => {
      const cached = await caches.open(DATA).then(cache => cache.match(event.request)).catch(() => null);
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) {
        try { await caches.open(DATA).then(cache => cache.put(event.request, response.clone())); }
        catch { const clients = await self.clients.matchAll(); clients.forEach(client => client.postMessage({ type: 'DATA_CACHE_FAILED' })); }
      }
      return response;
    })());
    return;
  }
  if (shellFiles.some(file => url.pathname.endsWith(file.replace('./', '/'))) || url.pathname.endsWith('/')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(event.request);
        if (response.ok) {
          try { await caches.open(SHELL).then(cache => cache.put(event.request, response.clone())); }
          catch { /* online shell still works if storage is unavailable */ }
        }
        return response;
      } catch {
        return await caches.match(event.request) || Response.error();
      }
    })());
  }
});
