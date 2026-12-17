const CACHE_NAME = 'barkitect-pwa-v42';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './docs/styles.css',
  './docs/nav.js',
  './docs/save_system.js',
  './docs/staff_system.js',
  './docs/rotation_controller.js',
  './docs/ball_launcher_fetch.js',
  './docs/vendor/three.min.js',
  './docs/three_characters.js',
  './docs/render3d.js',
  './docs/render.js',
  './docs/loading_screen.js',
  './docs/barkedore.js',
  './docs/game.js',
  './docs/icons/icon-192.png',
  './docs/icons/icon-512.png',
  './docs/icons/apple-touch-icon.png',
  './docs/icons/barkedore_full.png',
  './docs/icons/barkedore_tail.png',
  './docs/icons/barkedore_body.png',
  './docs/icons/barkedore_head.png',
  './docs/icons/barkedore_torso.png',
  './docs/icons/barkedore_leg_fl.png',
  './docs/icons/barkedore_leg_fr.png',
  './docs/icons/barkedore_leg_hind.png',
  './docs/textures/tex_park_grass.jpg',
  './docs/textures/tex_park_brick.jpg',
  './docs/textures/tex_park_wood.jpg',
  './docs/textures/tex_park_water.jpg',
  './docs/textures/tex_park_stone.jpg'
];

function isCodeOrDocumentRequest(request, url) {
  if (request.mode === 'navigate') return true;
  const p = url.pathname.toLowerCase();
  if (p.includes('/vendor/')) return false;
  return p.endsWith('/') ||
    p.endsWith('.html') ||
    p.endsWith('.js') ||
    p.endsWith('.css') ||
    p.endsWith('.webmanifest');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  if (isCodeOrDocumentRequest(event.request, reqUrl)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(event.request, { ignoreSearch: true })
            .then((cached) => cached || caches.match('./index.html'))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        fetch(event.request)
          .then((fresh) => {
            if (fresh && fresh.ok && fresh.type === 'basic') {
              caches.open(CACHE_NAME).then((cache) => cache.put(event.request, fresh.clone()));
            }
          })
          .catch(() => {});
        return cached;
      }
      return fetch(event.request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'));
    })
  );
});
