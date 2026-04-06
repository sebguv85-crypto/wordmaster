var CACHE_NAME = 'wordmaster-v1';

var CORE_ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js'
];

var OPTIONAL_ASSETS = [
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// Install
self.addEventListener('install', function(e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      console.log('[SW] Caching core assets...');
      var promises = CORE_ASSETS.concat(OPTIONAL_ASSETS).map(function(url) {
        return cache.add(url).then(function() {
          console.log('[SW] Cached: ' + url);
        }).catch(function(err) {
          console.warn('[SW] Failed to cache: ' + url, err);
        });
      });
      return Promise.all(promises);
    }).then(function() {
      console.log('[SW] Install complete!');
      return self.skipWaiting();
    })
  );
});

// Activate
self.addEventListener('activate', function(e) {
  e.waitUntil(
    caches.keys().then(function(names) {
      return Promise.all(
        names.filter(function(n) { return n !== CACHE_NAME; })
             .map(function(n) {
               console.log('[SW] Deleting old cache: ' + n);
               return caches.delete(n);
             })
      );
    }).then(function() {
      console.log('[SW] Activated!');
      return self.clients.claim();
    })
  );
});

// Fetch - cache first for app assets, network first for API
self.addEventListener('fetch', function(e) {
  if (e.request.method !== 'GET') return;

  // Don't cache API calls
  if (e.request.url.indexOf('api.x.ai') > -1) return;

  // Don't cache cross-origin
  if (!e.request.url.startsWith(self.location.origin)) return;

  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then(function(cached) {
      if (cached) {
        return cached;
      }

      var url = new URL(e.request.url);
      if (url.pathname.endsWith('/')) {
        return caches.match(url.pathname + 'index.html').then(function(idx) {
          if (idx) return idx;
          return fetchAndCache(e.request);
        });
      }

      return fetchAndCache(e.request);
    }).catch(function() {
      return caches.match('./index.html');
    })
  );
});

function fetchAndCache(request) {
  return fetch(request).then(function(resp) {
    if (!resp || resp.status !== 200) return resp;
    var clone = resp.clone();
    caches.open(CACHE_NAME).then(function(cache) {
      cache.put(request, clone);
    });
    return resp;
  });
}
