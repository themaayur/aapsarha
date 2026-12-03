const IMG_CACHE = 'aapsarha-img-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== IMG_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

function isImageRequest(request) {
  if (request.method !== 'GET') return false;
  if (request.destination === 'image') return true;
  return /\.(?:webp|png|jpe?g|avif|gif)(?:\?.*)?$/i.test(request.url);
}

self.addEventListener('fetch', (event) => {
  if (!isImageRequest(event.request)) return;

  event.respondWith(
    caches.open(IMG_CACHE).then(async (cache) => {
      const cached = await cache.match(event.request);
      if (cached) return cached;

      const response = await fetch(event.request);
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(event.request, response.clone());
      }
      return response;
    })
  );
});
