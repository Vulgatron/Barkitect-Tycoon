const CACHE_NAME = 'barkitect-pwa-v42';
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './nav.js',
  './save_system.js',
  './staff_system.js',
  './rotation_controller.js',
  './ball_launcher_fetch.js',
  './vendor/three.min.js',
  './three_characters.js',
  './render3d.js',
  './render.js',
  './loading_screen.js',
  './barkedore.js',
  './game.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/barkedore_full.png',
  './icons/barkedore_tail.png',
  './icons/barkedore_body.png',
  './icons/barkedore_head.png',
  './icons/barkedore_torso.png',
  './icons/barkedore_leg_fl.png',
  './icons/barkedore_leg_fr.png',
  './icons/barkedore_leg_hind.png',
  './textures/tex_park_grass.jpg',
  './textures/tex_park_brick.jpg',
  './textures/tex_park_wood.jpg',
  './textures/tex_park_water.jpg',
  './textures/tex_park_stone.jpg'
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

  // Network-first for HTML/JS/CSS/manifest so deployed updates appear immediately when online,
  // with seamless offline fallback to the precached bundle.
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

  // Cache-first with background refresh for static images and textures.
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
