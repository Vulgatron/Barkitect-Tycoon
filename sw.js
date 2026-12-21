// Cache ownership convention: Barkitect Tycoon exclusively owns versioned caches
// matching /^barkitect-pwa-v\d+$/. This relies on the naming-convention assumption
// that no unrelated same-origin application intentionally uses "barkitect-pwa-v<number>".
const CACHE_PREFIX = 'barkitect-pwa-v';
const CACHE_NAME = 'barkitect-pwa-v54';
const OWNED_CACHE_PATTERN = /^barkitect-pwa-v\d+$/;

const CORE_PRECACHE_ASSETS = [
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
  './docs/game.js'
];

const OPTIONAL_PRECACHE_ASSETS = [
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

const PRECACHE_ASSETS = CORE_PRECACHE_ASSETS.concat(OPTIONAL_PRECACHE_ASSETS);

const ALLOWED_MIMES_BY_CATEGORY = {
  document: new Set(['text/html', 'application/xhtml+xml']),
  script: new Set([
    'application/javascript',
    'text/javascript',
    'application/x-javascript',
    'application/ecmascript',
    'text/ecmascript'
  ]),
  style: new Set(['text/css']),
  manifest: new Set(['application/manifest+json', 'application/json']),
  image: new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/gif',
    'image/x-icon',
    'image/vnd.microsoft.icon',
    'image/svg+xml'
  ]),
  font: new Set([
    'font/woff2',
    'font/woff',
    'font/ttf',
    'font/otf',
    'application/font-woff',
    'application/font-woff2',
    'application/x-font-ttf',
    'application/x-font-opentype',
    'application/vnd.ms-fontobject',
    'application/octet-stream'
  ])
};

const HTML_MIMES = ALLOWED_MIMES_BY_CATEGORY.document;

function isOwnedCacheName(key) {
  return typeof key === 'string' && OWNED_CACHE_PATTERN.test(key);
}

function getMimeEssence(response) {
  if (!response || !response.headers || typeof response.headers.get !== 'function') return '';
  const raw = response.headers.get('content-type');
  if (!raw || typeof raw !== 'string') return '';
  return raw.split(';')[0].trim().toLowerCase();
}

function isValidMimeForCategory(contentType, category) {
  if (!contentType) return false;
  if (category === 'other') {
    return !HTML_MIMES.has(contentType);
  }
  const allowed = ALLOWED_MIMES_BY_CATEGORY[category];
  return Boolean(allowed && allowed.has(contentType));
}

function classifyUrlExtension(pathname) {
  const p = String(pathname || '').toLowerCase();
  if (p.endsWith('.js') || p.endsWith('.mjs')) return 'script';
  if (p.endsWith('.css')) return 'style';
  if (p.endsWith('.webmanifest')) return 'manifest';
  if (
    p.endsWith('.png') ||
    p.endsWith('.jpg') ||
    p.endsWith('.jpeg') ||
    p.endsWith('.webp') ||
    p.endsWith('.gif') ||
    p.endsWith('.ico') ||
    p.endsWith('.svg')
  ) {
    return 'image';
  }
  if (p.endsWith('.woff2') || p.endsWith('.woff') || p.endsWith('.ttf') || p.endsWith('.otf')) {
    return 'font';
  }
  return 'other';
}

function classifyPrecacheAsset(assetPath) {
  const p = String(assetPath || '').toLowerCase();
  if (p === './' || p.endsWith('/') || p.endsWith('.html') || p.endsWith('.htm')) return 'document';
  return classifyUrlExtension(p);
}

function classifyRequest(request, url) {
  if (request.mode === 'navigate' || request.destination === 'document') {
    return 'document';
  }
  const dest = String(request.destination || '').toLowerCase();
  if (dest === 'script' || dest === 'worker' || dest === 'sharedworker') return 'script';
  if (dest === 'style') return 'style';
  if (dest === 'manifest') return 'manifest';
  if (dest === 'image') return 'image';
  if (dest === 'font') return 'font';
  // Empty or unknown Request.destination is NEVER assumed to be a navigation.
  return classifyUrlExtension(url.pathname);
}

function isNetworkFirstSubresource(category, url) {
  const p = url.pathname.toLowerCase();
  if (p.includes('/vendor/')) return false;
  return category === 'script' || category === 'style' || category === 'manifest';
}

function isValidResponseForCategory(response, category, opts) {
  const requireBasic = Boolean(opts && opts.requireBasic);
  const requireUnusedBody = Boolean(opts && opts.requireUnusedBody);
  if (!response || !response.ok) return false;
  if (typeof response.status === 'number' && (response.status < 200 || response.status >= 300)) {
    return false;
  }
  const type = String(response.type || '').toLowerCase();
  if (type === 'opaque' || type === 'opaqueredirect' || type === 'error') return false;
  if (requireBasic && type !== 'basic') return false;
  if (requireUnusedBody && response.bodyUsed) return false;
  const mime = getMimeEssence(response);
  return isValidMimeForCategory(mime, category);
}

function safeCloneForCache(response) {
  if (!response || response.bodyUsed || typeof response.clone !== 'function') return null;
  try {
    return response.clone();
  } catch (_) {
    return null;
  }
}

function createOfflineDocumentResponse() {
  return new Response(
    '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Barkitect Tycoon — Offline</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0b1f16;color:#f6f4ee;font-family:system-ui,-apple-system,sans-serif;text-align:center;padding:24px}main{max-width:360px}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;opacity:.85;margin:0}</style></head><body><main><h1>Barkitect Tycoon is Offline</h1><p>Reconnect to the internet to load the park.</p></main></body></html>',
    {
      status: 503,
      statusText: 'Service Unavailable',
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store'
      }
    }
  );
}

function createMissingAssetResponse() {
  return new Response('Offline — requested resource unavailable.', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function matchOwnedCache(request, options) {
  return Promise.resolve()
    .then(() => caches.open(CACHE_NAME))
    .then((cache) => cache.match(request, options))
    .catch(() => undefined);
}

function matchValidatedOwnedCache(request, category, options) {
  return matchOwnedCache(request, options).then((cached) => {
    if (!isValidResponseForCategory(cached, category, { requireBasic: false })) {
      return undefined;
    }
    return cached;
  });
}

function writeOwnedCache(request, response) {
  return Promise.resolve()
    .then(() => caches.open(CACHE_NAME))
    .then((cache) => cache.put(request, response))
    .catch(() => {});
}

function scheduleBackgroundWork(event, promise) {
  const safePromise = Promise.resolve(promise).catch(() => {});
  if (event && typeof event.waitUntil === 'function') {
    event.waitUntil(safePromise);
  }
  return safePromise;
}

function cleanupObsoleteOwnedCaches() {
  return Promise.resolve()
    .then(() => caches.keys())
    .then((keys) => {
      const obsoleteOwned = (Array.isArray(keys) ? keys : []).filter(
        (key) => isOwnedCacheName(key) && key !== CACHE_NAME
      );
      return Promise.allSettled(
        obsoleteOwned.map((key) =>
          Promise.resolve()
            .then(() => caches.delete(key))
            .catch(() => false)
        )
      );
    })
    .catch(() => []);
}

function fetchAndValidatePrecacheAsset(assetPath) {
  const category = classifyPrecacheAsset(assetPath);
  return Promise.resolve()
    .then(() => fetch(assetPath, { cache: 'no-cache' }))
    .then((response) => {
      if (!isValidResponseForCategory(response, category, { requireBasic: true, requireUnusedBody: true })) {
        throw new Error(`Invalid precache response for ${assetPath}`);
      }
      return { assetPath, response };
    });
}

self.addEventListener('install', (event) => {
  // Fetch and MIME-validate every essential app-shell asset BEFORE committing to CACHE_NAME
  // or calling skipWaiting(), so a missing/soft-404 core asset rejects installation cleanly.
  // Optional visual icons/textures are validated and cached individually via Promise.allSettled.
  event.waitUntil(
    Promise.all(CORE_PRECACHE_ASSETS.map((assetPath) => fetchAndValidatePrecacheAsset(assetPath)))
      .then((validatedCoreEntries) =>
        caches.open(CACHE_NAME).then((cache) =>
          Promise.all(validatedCoreEntries.map((entry) => cache.put(entry.assetPath, entry.response)))
            .then(() =>
              Promise.allSettled(
                OPTIONAL_PRECACHE_ASSETS.map((assetPath) =>
                  fetchAndValidatePrecacheAsset(assetPath)
                    .then((entry) => cache.put(entry.assetPath, entry.response))
                    .catch(() => false)
                )
              )
            )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    cleanupObsoleteOwnedCaches()
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  const category = classifyRequest(event.request, reqUrl);

  // 1. Navigation / document requests: network-first with verified HTML offline fallback.
  if (category === 'document') {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (isValidResponseForCategory(response, 'document', { requireBasic: true, requireUnusedBody: true })) {
            const copy = safeCloneForCache(response);
            if (copy) scheduleBackgroundWork(event, writeOwnedCache(event.request, copy));
            return response;
          }
          if (response && !response.ok) {
            return response;
          }
          return matchValidatedOwnedCache(event.request, 'document', { ignoreSearch: true })
            .then((cached) => cached || matchValidatedOwnedCache('./index.html', 'document'))
            .then((cachedHtml) => cachedHtml || createOfflineDocumentResponse());
        })
        .catch(() =>
          matchValidatedOwnedCache(event.request, 'document', { ignoreSearch: true })
            .then((cached) => cached || matchValidatedOwnedCache('./index.html', 'document'))
            .then((cachedHtml) => cachedHtml || createOfflineDocumentResponse())
        )
    );
    return;
  }

  // 2. Code / style / manifest subresources: network-first with validated active-cache fallback.
  // Never return HTML as a fallback for missing non-document assets.
  if (isNetworkFirstSubresource(category, reqUrl)) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((response) => {
          if (isValidResponseForCategory(response, category, { requireBasic: true, requireUnusedBody: true })) {
            const copy = safeCloneForCache(response);
            if (copy) scheduleBackgroundWork(event, writeOwnedCache(event.request, copy));
            return response;
          }
          if (response && !response.ok) {
            return response;
          }
          // Reject 200 soft-404 HTML or MIME-mismatched response: never cache or serve it.
          return matchValidatedOwnedCache(event.request, category, { ignoreSearch: true })
            .then((cached) => cached || createMissingAssetResponse());
        })
        .catch(() =>
          matchValidatedOwnedCache(event.request, category, { ignoreSearch: true })
            .then((cached) => cached || createMissingAssetResponse())
        )
    );
    return;
  }

  // 3. Images, textures, fonts, vendor scripts, and empty/unknown-destination requests:
  // Cache-first with event.waitUntil()-tracked safe background refresh, scoped strictly to CACHE_NAME.
  // Never return HTML for a missing non-document resource.
  event.respondWith(
    matchValidatedOwnedCache(event.request, category, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        const refreshPromise = Promise.resolve()
          .then(() => fetch(event.request))
          .then((fresh) => {
            if (!isValidResponseForCategory(fresh, category, { requireBasic: true, requireUnusedBody: true })) {
              return;
            }
            const copy = safeCloneForCache(fresh);
            if (!copy) return;
            return writeOwnedCache(event.request, copy);
          })
          .catch(() => {});
        scheduleBackgroundWork(event, refreshPromise);
        return cached;
      }

      return fetch(event.request)
        .then((response) => {
          if (isValidResponseForCategory(response, category, { requireBasic: true, requireUnusedBody: true })) {
            const copy = safeCloneForCache(response);
            if (copy) scheduleBackgroundWork(event, writeOwnedCache(event.request, copy));
            return response;
          }
          if (response && !response.ok) {
            return response;
          }
          // Reject 200 HTML soft-404 or wrong-MIME response for non-document assets.
          return createMissingAssetResponse();
        })
        .catch(() => createMissingAssetResponse());
    })
  );
});
