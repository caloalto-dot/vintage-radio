// Only the radio interface is available offline. Leave all media requests alone.
const root = self.registration.scope;
const indexURL = new URL('index.html', root).href;
const prefix = 'vintage-radio:' + root + ':';
const cacheName = prefix + 'v1';
const assets = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']
  .map(path => new URL(path, root).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([indexURL, ...assets].map(url => new Request(url, {cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function onlineFirst(request, key) {
  let response;
  try {
    response = await fetch(request, {cache:'no-cache'});
  } catch (error) {
    const backup = await caches.match(key, {cacheName});
    if (backup) return backup;
    throw error;
  }
  if (response.status === 200 && !response.redirected &&
      (key !== indexURL || response.headers.get('content-type')?.includes('text/html'))) {
    try {
      const cache = await caches.open(cacheName);
      await cache.put(key, response.clone());
    } catch { /* Storage may be full. The network response is still usable. */ }
  }
  return response;
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(root) || request.headers.has('range')) return;
  const url = new URL(request.url);
  const path = url.origin + url.pathname;
  if (request.mode === 'navigate' && (path === root || path === indexURL)) {
    event.respondWith(onlineFirst(request, indexURL));
  } else if (assets.includes(request.url)) {
    event.respondWith(onlineFirst(request, request.url));
  }
});
