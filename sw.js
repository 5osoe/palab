/* =========================================
   PALAB — SERVICE WORKER
   sw.js v2.0
   Strategy: Cache First for assets, Network First for data
   ========================================= */

const CACHE_NAME = 'palab-v2.0';
const CACHE_URLS = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/manifest.json',
    '/icon-32.png',
    '/icon-192.png',
    '/icon-512.png',
];

/* =========================================
   INSTALL — Cache all core assets
   ========================================= */
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(CACHE_URLS);
        }).then(() => {
            // Activate new SW immediately without waiting
            return self.skipWaiting();
        })
    );
});

/* =========================================
   ACTIVATE — Clean up old caches
   ========================================= */
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((cacheNames) => {
            return Promise.all(
                cacheNames
                    .filter(name => name !== CACHE_NAME)
                    .map(name => caches.delete(name))
            );
        }).then(() => {
            // Take control of all clients immediately
            return self.clients.claim();
        })
    );
});

/* =========================================
   FETCH — Cache First strategy
   ========================================= */
self.addEventListener('fetch', (event) => {
    // Only handle GET requests
    if (event.request.method !== 'GET') return;

    // Skip chrome-extension and other non-http requests
    if (!event.request.url.startsWith('http')) return;

    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            if (cachedResponse) {
                // Serve from cache, update in background
                const fetchPromise = fetch(event.request).then((networkResponse) => {
                    if (networkResponse && networkResponse.status === 200) {
                        const cloned = networkResponse.clone();
                        caches.open(CACHE_NAME).then(cache => cache.put(event.request, cloned));
                    }
                    return networkResponse;
                }).catch(() => cachedResponse); // fallback to cache if network fails

                // Return cached immediately (Stale While Revalidate)
                return cachedResponse;
            }

            // Not in cache — fetch from network and cache it
            return fetch(event.request).then((networkResponse) => {
                if (!networkResponse || networkResponse.status !== 200 || networkResponse.type === 'opaque') {
                    return networkResponse;
                }
                const cloned = networkResponse.clone();
                caches.open(CACHE_NAME).then(cache => cache.put(event.request, cloned));
                return networkResponse;
            }).catch(() => {
                // Offline fallback — return main page
                return caches.match('/index.html');
            });
        })
    );
});

/* =========================================
   MESSAGE — Handle skip waiting from client
   ========================================= */
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
