const IMG_CACHE = 'aapsarha-img-v2';
const MAX_CACHED_IMAGES = 60;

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

function isCacheableImageRequest(request) {
  if (request.method !== 'GET') return false;
  try {
    const url = new URL(request.url);
    const sameOrigin = url.origin === self.location.origin;
    const allowedApiOrigin = url.hostname === 'api.aapsarha.com';
    if (!sameOrigin && !allowedApiOrigin) return false;
  } catch {
    return false;
  }
  if (request.destination === 'image') return true;
  return /\.(?:webp|png|jpe?g|avif|gif)(?:\?.*)?$/i.test(request.url);
}

async function trimCache(cache) {
  const keys = await cache.keys();
  const overflow = keys.length - MAX_CACHED_IMAGES;
  if (overflow > 0) {
    await Promise.all(keys.slice(0, overflow).map((req) => cache.delete(req)));
  }
}

self.addEventListener('fetch', (event) => {
  if (!isCacheableImageRequest(event.request)) return;

  event.respondWith(
    caches.open(IMG_CACHE).then(async (cache) => {
      const cached = await cache.match(event.request);
      if (cached) return cached;

      const response = await fetch(event.request);
      if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
        await cache.put(event.request, response.clone());
        await trimCache(cache);
      }
      return response;
    })
  );
});
