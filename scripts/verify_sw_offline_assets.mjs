import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
n
const DOCS_SW_PATH = 'docs/sw.js';
const ROOT_SW_PATH = 'sw.js';

const docsSwSrc = fs.readFileSync(DOCS_SW_PATH, 'utf8');
const rootSwSrc = fs.readFileSync(ROOT_SW_PATH, 'utf8');

function inferMimeFromUrl(rawUrl) {
  const p = String(rawUrl || '').split('?')[0].toLowerCase();
  if (p === './' || p.endsWith('/') || p.endsWith('.html') || p.endsWith('.htm')) return 'text/html; charset=utf-8';
  if (p.endsWith('.js') || p.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (p.endsWith('.css')) return 'text/css; charset=utf-8';
  if (p.endsWith('.webmanifest')) return 'application/manifest+json; charset=utf-8';
  if (p.endsWith('.png')) return 'image/png';
  if (p.endsWith('.jpg') || p.endsWith('.jpeg')) return 'image/jpeg';
  if (p.endsWith('.webp')) return 'image/webp';
  if (p.endsWith('.woff2')) return 'font/woff2';
  return 'application/octet-stream';
}

/**
 * Browser-faithful Response mock for Node VM service-worker testing.
 * Models browser same-origin Response.type === 'basic', Headers, clone(), and bodyUsed.
 */
function createBrowserResponse(body, {
  status = 200,
  statusText = 'OK',
  type = 'basic',
  contentType = 'application/octet-stream',
  headers = {}
} = {}) {
  const hdrs = new Headers(headers);
  if (contentType && !hdrs.has('content-type')) {
    hdrs.set('content-type', contentType);
  }
  const ok = type !== 'opaque' && type !== 'error' && status >= 200 && status < 300;
  return {
    body,
    ok,
    status: type === 'opaque' ? 0 : status,
    statusText: type === 'opaque' ? '' : statusText,
    type,
    headers: hdrs,
    bodyUsed: false,
    clone() {
      if (this.bodyUsed) throw new TypeError('Response body is already used');
      return createBrowserResponse(body, {
        status,
        statusText,
        type,
        contentType: hdrs.get('content-type') || '',
        headers: Object.fromEntries(hdrs.entries())
      });
    },
    async text() {
      this.bodyUsed = true;
      return String(body);
    }
  };
}

function normalizeUrlKey(reqOrUrl, baseHref, ignoreSearch = false) {
  const raw = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
  const u = new URL(raw, baseHref);
  if (ignoreSearch) u.search = '';
  return u.href;
}

function createSwHarness({
  swSource,
  filename,
  swUrl,
  initialCaches = {},
  fetchImpl = null,
  failOpen = false,
  failKeys = false
}) {
  const stores = new Map();
  for (const [name, entries] of Object.entries(initialCaches)) {
    const map = new Map();
    for (const [rawUrl, response] of Object.entries(entries || {})) {
      map.set(normalizeUrlKey(rawUrl, swUrl, false), response);
    }
    stores.set(name, map);
  }

  const calls = {
    open: [],
    keys: 0,
    delete: [],
    globalMatch: [],
    cacheMatch: [],
    cachePut: [],
    skipWaiting: 0,
    clientsClaim: 0,
    fetch: [],
    waitUntilCount: 0
  };

  function makeCacheHandle(cacheName) {
    return {
      async match(request, options = {}) {
        const ignoreSearch = !!(options && options.ignoreSearch);
        const target = normalizeUrlKey(request, swUrl, ignoreSearch);
        calls.cacheMatch.push({ cacheName, target, ignoreSearch });
        const store = stores.get(cacheName);
        if (!store) return undefined;
        if (!ignoreSearch) return store.get(target);
        for (const [k, v] of store.entries()) {
          if (normalizeUrlKey(k, swUrl, true) === target) return v;
        }
        return undefined;
      },
      async put(request, response) {
        const key = normalizeUrlKey(request, swUrl, false);
        calls.cachePut.push({ cacheName, key, contentType: response?.headers?.get('content-type') || '' });
        const store = stores.get(cacheName);
        if (store) store.set(key, response);
      }
    };
  }

  const caches = {
    async open(cacheName) {
      calls.open.push(cacheName);
      if (failOpen) throw new Error('Simulated CacheStorage.open() failure');
      if (!stores.has(cacheName)) stores.set(cacheName, new Map());
      return makeCacheHandle(cacheName);
    },
    async keys() {
      calls.keys++;
      if (failKeys) throw new Error('Simulated CacheStorage.keys() failure');
      return Array.from(stores.keys());
    },
    async delete(cacheName) {
      calls.delete.push(cacheName);
      return stores.delete(cacheName);
    },
    async match(request, options = {}) {
      const target = normalizeUrlKey(request, swUrl, !!(options && options.ignoreSearch));
      calls.globalMatch.push({ target, options });
      for (const cacheName of stores.keys()) {
        const hit = await makeCacheHandle(cacheName).match(request, options);
        if (hit) return hit;
      }
      return undefined;
    },
    async clear() {
      throw new Error('caches.clear() is forbidden');
    }
  };

  const listeners = new Map();
  const selfObj = {
    location: new URL(swUrl),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    async skipWaiting() {
      calls.skipWaiting++;
    },
    clients: {
      async claim() {
        calls.clientsClaim++;
      }
    }
  };

  const fetchMock = async (request, init) => {
    const url = typeof request === 'string' ? request : request.url;
    calls.fetch.push({ url, init });
    if (fetchImpl) return fetchImpl(request, init);
    return createBrowserResponse(`ONLINE:${url}`, { contentType: inferMimeFromUrl(url) });
  };

  const context = vm.createContext({
    self: selfObj,
    caches,
    fetch: fetchMock,
    Response,
    Headers,
    URL,
    Promise,
    Array,
    Set,
    RegExp,
    Error,
    TypeError,
    console
  });
  context.globalThis = selfObj;
  vm.runInContext(swSource, context, { filename });

  async function dispatchLifecycle(type) {
    const waitPromises = [];
    const event = {
      waitUntil(p) {
        calls.waitUntilCount++;
        waitPromises.push(Promise.resolve(p));
      }
    };
    for (const fn of listeners.get(type) || []) {
      fn(event);
    }
    await Promise.all(waitPromises);
  }

  async function dispatchFetch(url, { method = 'GET', mode = 'cors', destination = '', awaitBackground = true } = {}) {
    const fullUrl = new URL(url, swUrl).href;
    let respondedPromise = null;
    const waitPromises = [];
    const event = {
      request: { url: fullUrl, method, mode, destination },
      respondWith(p) {
        respondedPromise = Promise.resolve(p);
      },
      waitUntil(p) {
        calls.waitUntilCount++;
        waitPromises.push(Promise.resolve(p));
      }
    };
    for (const fn of listeners.get('fetch') || []) {
      fn(event);
    }
    const response = respondedPromise ? await respondedPromise : undefined;
    const settleBackground = async () => {
      if (waitPromises.length > 0) await Promise.all(waitPromises);
    };
    if (awaitBackground) await settleBackground();
    return {
      intercepted: respondedPromise !== null,
      response,
      waitUntilCount: waitPromises.length,
      settleBackground
    };
  }

  return { stores, calls, dispatchLifecycle, dispatchFetch };
}

function assertNotHtmlResponse(response, bodyText, label) {
  const ct = (response.headers.get('content-type') || '').toLowerCase();
  assert.equal(ct.includes('text/html'), false, `${label}: Content-Type must never be text/html (got ${ct})`);
  assert.equal(ct.includes('xhtml'), false, `${label}: Content-Type must never be XHTML (got ${ct})`);
  assert.equal(/<!doctype\s+html|<html[\s>]/i.test(bodyText), false, `${label}: body must never contain HTML document`);
}

const TARGETS = [
  {
    label: 'docs/sw.js',
    source: docsSwSrc,
    baseDir: 'docs',
    swUrl: 'https://shared-origin.example/barkitect/sw.js',
    scriptPath: './game.js',
    cssPath: './styles.css',
    imagePath: './icons/icon-192.png',
    texturePath: './textures/tex_park_grass.jpg',
    fontPath: './fonts/display.woff2',
    emptyDestPath: './api/status'
  },
  {
    label: 'sw.js',
    source: rootSwSrc,
    baseDir: '.',
    swUrl: 'https://shared-origin.example/sw.js',
    scriptPath: './docs/game.js',
    cssPath: './docs/styles.css',
    imagePath: './docs/icons/icon-192.png',
    texturePath: './docs/textures/tex_park_grass.jpg',
    fontPath: './docs/fonts/display.woff2',
    emptyDestPath: './api/status'
  }
];

for (const target of TARGETS) {
  test(`[${target.label}] 1-3. Navigation handling: online HTML succeeds & caches, offline returns cached Barkitect HTML, missing/invalid offline returns deliberate 503 offline HTML`, async () => {
    // 1. Online navigation
    const onlineSw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: { 'barkitect-pwa-v46': {} },
      fetchImpl: async () =>
        createBrowserResponse('<!DOCTYPE html><html><body>Live Barkitect</body></html>', {
          status: 200,
          contentType: 'text/html; charset=utf-8'
        })
    });
    const navOnline = await onlineSw.dispatchFetch('./', { mode: 'navigate', destination: 'document' });
    assert.equal(navOnline.intercepted, true);
    assert.equal(navOnline.response.status, 200);
    assert.ok((navOnline.response.headers.get('content-type') || '').includes('text/html'));
    assert.ok((await navOnline.response.text()).includes('Live Barkitect'));
    assert.ok(onlineSw.stores.get('barkitect-pwa-v46').has(normalizeUrlKey('./', target.swUrl)));

    // 2. Offline navigation returns cached Barkitect HTML document (never foreign cache)
    const offlineHitSw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v46': {
          './index.html': createBrowserResponse('<!DOCTYPE html><html><body>Cached Barkitect App</body></html>', {
            status: 200,
            contentType: 'text/html; charset=utf-8'
          })
        },
        'other-app-v1': {
          './': createBrowserResponse('<!DOCTYPE html><html><body>Foreign App</body></html>', {
            status: 200,
            contentType: 'text/html; charset=utf-8'
          })
        }
      },
      fetchImpl: async () => { throw new Error('Offline'); }
    });
    const navOfflineHit = await offlineHitSw.dispatchFetch('./', { mode: 'navigate', destination: 'document' });
    assert.equal(navOfflineHit.response.status, 200);
    assert.ok((navOfflineHit.response.headers.get('content-type') || '').includes('text/html'));
    const cachedHtml = await navOfflineHit.response.text();
    assert.ok(cachedHtml.includes('Cached Barkitect App'));
    assert.equal(cachedHtml.includes('Foreign App'), false);
    assert.equal(offlineHitSw.calls.globalMatch.length, 0);

    // 2b. Verify mode === 'navigate' alone and destination === 'document' alone both receive cached HTML fallback
    const navModeOnly = await offlineHitSw.dispatchFetch('./', { mode: 'navigate', destination: '' });
    assert.equal(navModeOnly.response.status, 200);
    assert.ok((await navModeOnly.response.text()).includes('Cached Barkitect App'));
    const docDestOnly = await offlineHitSw.dispatchFetch('./index.html', { mode: 'same-origin', destination: 'document' });
    assert.equal(docDestOnly.response.status, 200);
    assert.ok((await docDestOnly.response.text()).includes('Cached Barkitect App'));

    // 3. Offline navigation when Barkitect cache has NO valid HTML (empty or poisoned non-HTML) returns deliberate 503 offline HTML
    const offlineMissSw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v46': {
          './index.html': createBrowserResponse('{"not":"html"}', { status: 200, contentType: 'application/json' })
        },
        'other-app-v1': {
          './index.html': createBrowserResponse('<!DOCTYPE html><html><body>Foreign App</body></html>', {
            status: 200,
            contentType: 'text/html; charset=utf-8'
          })
        }
      },
      fetchImpl: async () => { throw new Error('Offline'); }
    });
    const navOfflineMiss = await offlineMissSw.dispatchFetch('./', { mode: 'navigate', destination: 'document' });
    assert.equal(navOfflineMiss.response.status, 503);
    assert.ok((navOfflineMiss.response.headers.get('content-type') || '').includes('text/html'));
    assert.equal(navOfflineMiss.response.headers.get('cache-control'), 'no-store');
    const offlineHtml = await navOfflineMiss.response.text();
    assert.ok(offlineHtml.includes('Barkitect Tycoon is Offline'));
    assert.equal(offlineHtml.includes('Foreign App'), false);
    assert.equal(offlineMissSw.calls.globalMatch.length, 0);
  });

  test(`[${target.label}] 4-9. Missing image, texture, JS, CSS, font, and empty-destination requests NEVER return HTML (offline or 200 HTML soft-404)`, async () => {
    const cases = [
      { name: 'image', url: target.imagePath, destination: 'image' },
      { name: 'texture', url: target.texturePath, destination: 'image' },
      { name: 'javascript', url: target.scriptPath, destination: 'script' },
      { name: 'css', url: target.cssPath, destination: 'style' },
      { name: 'font', url: target.fontPath, destination: 'font' },
      { name: 'empty-destination', url: target.emptyDestPath, destination: '' }
    ];

    // 4a-9a. Offline cache miss (even when index.html IS in barkitect-pwa-v46 and matching URL IS in other-app-v1)
    const swOffline = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v46': {
          './index.html': createBrowserResponse('<!DOCTYPE html><html><body>App Shell</body></html>', {
            status: 200,
            contentType: 'text/html; charset=utf-8'
          })
        },
        'other-app-v1': {
          [target.imagePath]: createBrowserResponse('FOREIGN_PNG', { contentType: 'image/png' }),
          [target.texturePath]: createBrowserResponse('FOREIGN_JPG', { contentType: 'image/jpeg' }),
          [target.scriptPath]: createBrowserResponse('console.log("foreign")', { contentType: 'application/javascript' }),
          [target.cssPath]: createBrowserResponse('body{color:red}', { contentType: 'text/css' }),
          [target.fontPath]: createBrowserResponse('FOREIGN_FONT', { contentType: 'font/woff2' }),
          [target.emptyDestPath]: createBrowserResponse('{"foreign":true}', { contentType: 'application/json' })
        }
      },
      fetchImpl: async () => { throw new Error('Offline'); }
    });

    for (const c of cases) {
      const res = await swOffline.dispatchFetch(c.url, { mode: 'cors', destination: c.destination });
      assert.equal(res.intercepted, true, `${c.name}: should be intercepted`);
      assert.equal(res.response.status, 503, `${c.name}: offline miss must return 503`);
      assert.equal(res.response.headers.get('content-type'), 'text/plain; charset=utf-8', `${c.name}: missing asset must return text/plain; charset=utf-8`);
      assert.equal(res.response.headers.get('cache-control'), 'no-store');
      const body = await res.response.text();
      assertNotHtmlResponse(res.response, body, `${c.name} offline miss`);
      assert.equal(body.includes('FOREIGN'), false, `${c.name}: must never serve foreign cache`);
    }
    assert.equal(swOffline.calls.globalMatch.length, 0);

    // 4b-9b. Online host returns 200 text/html soft-404 -> must NEVER be cached or returned as successful asset
    const swSoft404 = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: { 'barkitect-pwa-v46': {} },
      fetchImpl: async () =>
        createBrowserResponse('<!DOCTYPE html><html><body>SPA 404 Page</body></html>', {
          status: 200,
          contentType: 'text/html; charset=utf-8'
        })
    });

    for (const c of cases) {
      const res = await swSoft404.dispatchFetch(c.url, { mode: 'cors', destination: c.destination });
      assert.equal(res.response.status, 503, `${c.name}: 200 text/html soft-404 must be rejected with 503`);
      assert.equal(res.response.headers.get('content-type'), 'text/plain; charset=utf-8', `${c.name}: soft-404 rejection must return text/plain; charset=utf-8`);
      assert.equal(res.response.headers.get('cache-control'), 'no-store');
      const body = await res.response.text();
      assertNotHtmlResponse(res.response, body, `${c.name} soft-404`);
      assert.equal(
        swSoft404.stores.get('barkitect-pwa-v46').has(normalizeUrlKey(c.url, target.swUrl)),
        false,
        `${c.name}: soft-404 HTML must NEVER be cached under asset URL`
      );
    }
  });

  test(`[${target.label}] 10. Valid image/texture responses preserve exact Content-Type; poisoned cached non-document responses are rejected on read; opaque responses are never cached`, async () => {
    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v46': {
          // Pre-poisoned entries with invalid MIME types
          [target.scriptPath]: createBrowserResponse('<!DOCTYPE html><html>Poisoned JS</html>', { contentType: 'text/html' }),
          [target.cssPath]: createBrowserResponse('not css', { contentType: 'text/plain' })
        }
      },
      fetchImpl: async (req) => {
        const url = typeof req === 'string' ? req : req.url;
        if (url.includes('opaque.png')) {
          return createBrowserResponse('', { status: 0, type: 'opaque', contentType: '' });
        }
        if (url.endsWith('.png')) {
          return createBrowserResponse('PNG_BINARY_BYTES', { status: 200, contentType: 'image/png' });
        }
        if (url.endsWith('.jpg')) {
          return createBrowserResponse('JPG_BINARY_BYTES', { status: 200, contentType: 'image/jpeg' });
        }
        throw new Error('Offline');
      }
    });

    // Valid PNG keeps image/png
    const pngRes = await sw.dispatchFetch(target.imagePath, { destination: 'image' });
    assert.equal(pngRes.response.status, 200);
    assert.equal(pngRes.response.headers.get('content-type'), 'image/png');
    assert.equal(await pngRes.response.text(), 'PNG_BINARY_BYTES');

    // Valid JPEG texture keeps image/jpeg
    const jpgRes = await sw.dispatchFetch(target.texturePath, { destination: 'image' });
    assert.equal(jpgRes.response.status, 200);
    assert.equal(jpgRes.response.headers.get('content-type'), 'image/jpeg');
    assert.equal(await jpgRes.response.text(), 'JPG_BINARY_BYTES');

    // Poisoned cached JS (text/html) and CSS (text/plain) are rejected on read -> 503
    const jsRes = await sw.dispatchFetch(target.scriptPath, { destination: 'script' });
    assert.equal(jsRes.response.status, 503);
    assertNotHtmlResponse(jsRes.response, await jsRes.response.text(), 'poisoned cached JS');

    const cssRes = await sw.dispatchFetch(target.cssPath, { destination: 'style' });
    assert.equal(cssRes.response.status, 503);

    // Opaque response is never cached
    const opaqueUrl = './icons/opaque.png';
    await sw.dispatchFetch(opaqueUrl, { destination: 'image' });
    assert.equal(sw.stores.get('barkitect-pwa-v46').has(normalizeUrlKey(opaqueUrl, target.swUrl)), false);
  });

  test(`[${target.label}] 11. Safe background refresh: returns valid cached media immediately, tracks via event.waitUntil(), updates only on valid refresh, and preserves good cached media on failure/500/HTML/opaque refresh`, async () => {
    let resolveSlowRefresh;
    const slowRefreshPromise = new Promise((resolve) => { resolveSlowRefresh = resolve; });

    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v46': {
          [target.imagePath]: createBrowserResponse('GOOD_CACHED_PNG_V1', { status: 200, contentType: 'image/png' })
        }
      },
      fetchImpl: async () => slowRefreshPromise
    });

    // Must return cached response immediately WITHOUT waiting for slowRefreshPromise
    const immediate = await sw.dispatchFetch(target.imagePath, { destination: 'image', awaitBackground: false });
    assert.equal(immediate.response.status, 200);
    assert.equal(immediate.response.headers.get('content-type'), 'image/png');
    assert.equal(await immediate.response.text(), 'GOOD_CACHED_PNG_V1');
    assert.equal(immediate.waitUntilCount, 1, 'background refresh must be registered with event.waitUntil()');

    // Now resolve with an INVALID 200 text/html soft-404 -> must NOT overwrite good cached PNG!
    resolveSlowRefresh(createBrowserResponse('<html>Soft 404</html>', { status: 200, contentType: 'text/html' }));
    await immediate.settleBackground();
    const storedAfterHtml = sw.stores.get('barkitect-pwa-v46').get(normalizeUrlKey(target.imagePath, target.swUrl));
    assert.equal(storedAfterHtml.body, 'GOOD_CACHED_PNG_V1', 'HTML soft-404 refresh must NEVER overwrite valid cached image');

    // Test failed network error, HTTP 500, and opaque refresh: none may overwrite GOOD_CACHED_PNG_V1
    for (const mode of ['network-error', 'http-500', 'opaque']) {
      const swFail = createSwHarness({
        swSource: target.source,
        filename: target.label,
        swUrl: target.swUrl,
        initialCaches: {
          'barkitect-pwa-v46': {
            [target.texturePath]: createBrowserResponse('GOOD_CACHED_JPG', { status: 200, contentType: 'image/jpeg' })
          }
        },
        fetchImpl: async () => {
          if (mode === 'network-error') throw new Error('Transient disconnect');
          if (mode === 'http-500') return createBrowserResponse('Server error', { status: 500, contentType: 'text/plain' });
          return createBrowserResponse('', { status: 0, type: 'opaque', contentType: '' });
        }
      });
      const r = await swFail.dispatchFetch(target.texturePath, { destination: 'image' });
      assert.equal(await r.response.text(), 'GOOD_CACHED_JPG');
      const persisted = swFail.stores.get('barkitect-pwa-v46').get(normalizeUrlKey(target.texturePath, target.swUrl));
      assert.equal(persisted.body, 'GOOD_CACHED_JPG', `refresh failure (${mode}) must preserve good cached texture`);
    }

    // Valid image/png refresh updates cache cleanly
    const swValidRefresh = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v46': {
          [target.imagePath]: createBrowserResponse('GOOD_CACHED_PNG_V1', { status: 200, contentType: 'image/png' })
        }
      },
      fetchImpl: async () => createBrowserResponse('GOOD_CACHED_PNG_V2', { status: 200, contentType: 'image/png' })
    });
    const rValid = await swValidRefresh.dispatchFetch(target.imagePath, { destination: 'image' });
    assert.equal(await rValid.response.text(), 'GOOD_CACHED_PNG_V1');
    const updated = swValidRefresh.stores.get('barkitect-pwa-v46').get(normalizeUrlKey(target.imagePath, target.swUrl));
    assert.equal(updated.body, 'GOOD_CACHED_PNG_V2', 'valid basic image/png refresh must update cached image');
  });

  test(`[${target.label}] 12. Strict essential precaching & failed installation safety: missing/soft-404 core asset rejects install without partial shell or skipWaiting; retry succeeds; single optional icon/texture miss is tolerated`, async () => {
    // 12a. Core script returns 200 text/html soft-404 -> install MUST reject, skipWaiting NOT called, no partial shell written
    const swCoreHtml = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: { 'other-app-v1': {} },
      fetchImpl: async (req) => {
        const url = typeof req === 'string' ? req : req.url;
        if (url.endsWith('game.js')) {
          return createBrowserResponse('<!DOCTYPE html><html>Soft 404</html>', { status: 200, contentType: 'text/html' });
        }
        return createBrowserResponse(`VALID:${url}`, { status: 200, contentType: inferMimeFromUrl(url) });
      }
    });
    await assert.rejects(() => swCoreHtml.dispatchLifecycle('install'), /Invalid precache response/);
    assert.equal(swCoreHtml.calls.skipWaiting, 0, 'failed install must NOT call skipWaiting()');
    assert.equal(swCoreHtml.stores.has('barkitect-pwa-v46'), false, 'failed core install must not commit partial shell');
    assert.equal(swCoreHtml.calls.delete.length, 0);

    // 12b. Core CSS missing (network error) -> install rejects; subsequent install retry with healthy network succeeds cleanly
    let coreBroken = true;
    const swRetry = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: { 'other-app-v1': {} },
      fetchImpl: async (req) => {
        const url = typeof req === 'string' ? req : req.url;
        if (coreBroken && url.endsWith('styles.css')) {
          throw new Error('Network error on core CSS');
        }
        return createBrowserResponse(`VALID:${url}`, { status: 200, contentType: inferMimeFromUrl(url) });
      }
    });
    await assert.rejects(() => swRetry.dispatchLifecycle('install'), /Network error on core CSS/);
    assert.equal(swRetry.calls.skipWaiting, 0);
    assert.equal(swRetry.stores.has('barkitect-pwa-v46'), false);

    // Subsequent installation attempt succeeds once core asset is healthy
    coreBroken = false;
    await swRetry.dispatchLifecycle('install');
    assert.equal(swRetry.calls.skipWaiting, 1);
    assert.equal(swRetry.stores.get('barkitect-pwa-v47').size, 32, 'retry install must cache complete 32-asset bundle');

    // 12c. Optional icon returns 404 and optional texture returns 200 text/html -> install STILL succeeds, invalid optional assets NOT cached
    const swOptFail = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      fetchImpl: async (req) => {
        const url = typeof req === 'string' ? req : req.url;
        if (url.endsWith('icon-512.png')) {
          return createBrowserResponse('Not Found', { status: 404, contentType: 'text/plain' });
        }
        if (url.endsWith('tex_park_stone.jpg')) {
          return createBrowserResponse('<html>Soft 404</html>', { status: 200, contentType: 'text/html' });
        }
        return createBrowserResponse(`VALID:${url}`, { status: 200, contentType: inferMimeFromUrl(url) });
      }
    });
    await swOptFail.dispatchLifecycle('install');
    assert.equal(swOptFail.calls.skipWaiting, 1, 'optional icon/texture miss must not reject install');
    const cached = swOptFail.stores.get('barkitect-pwa-v46');
    assert.equal(cached.size, 30, 'all 16 core shell + 14 valid optional assets cached; 2 invalid optional skipped');
    assert.equal(cached.has(normalizeUrlKey(target.label === 'docs/sw.js' ? './icons/icon-512.png' : './docs/icons/icon-512.png', target.swUrl)), false);
    assert.equal(cached.has(normalizeUrlKey(target.label === 'docs/sw.js' ? './textures/tex_park_stone.jpg' : './docs/textures/tex_park_stone.jpg', target.swUrl)), false);
  });

  test(`[${target.label}] 13. Cache Storage errors during fetch/activate never access or delete unrelated caches`, async () => {
    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'other-app-v1': { [target.imagePath]: createBrowserResponse('FOREIGN', { contentType: 'image/png' }) }
      },
      fetchImpl: async () => { throw new Error('Offline'); },
      failOpen: true,
      failKeys: true
    });

    await sw.dispatchLifecycle('activate');
    assert.equal(sw.calls.delete.length, 0);
    assert.equal(sw.calls.clientsClaim, 1);

    const imgRes = await sw.dispatchFetch(target.imagePath, { destination: 'image' });
    assert.equal(imgRes.response.status, 503);
    assert.equal(sw.calls.globalMatch.length, 0);
    assert.equal(sw.calls.delete.length, 0);
    assert.ok(sw.stores.has('other-app-v1'));
  });
}

test('14. Precache integrity: all 32 configured precache paths in both docs/sw.js and sw.js exist on disk, match logically, and cover both workers independently', () => {
  assert.deepEqual(
    TARGETS.map((t) => t.label),
    ['docs/sw.js', 'sw.js'],
    'Both deployed docs/sw.js and root sw.js must be covered independently'
  );

  const normalizedSets = {};
  for (const target of TARGETS) {
    const coreMatch = target.source.match(/CORE_PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
    const optMatch = target.source.match(/OPTIONAL_PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\];/);
    assert.ok(coreMatch && optMatch, `${target.label} must define CORE_PRECACHE_ASSETS and OPTIONAL_PRECACHE_ASSETS`);
    const coreItems = [...coreMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const optItems = [...optMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    assert.equal(coreItems.length, 16, `${target.label} must have 16 core shell assets`);
    assert.equal(optItems.length, 16, `${target.label} must have 16 optional visual assets`);

    const allItems = [...coreItems, ...optItems];
    normalizedSets[target.label] = allItems.map((item) => item.replace(/^\.\/docs\//, './'));

    for (const item of allItems) {
      if (item === './') continue;
      const diskPath = path.join(target.baseDir, item);
      assert.equal(fs.existsSync(diskPath), true, `${target.label}: precache asset missing on disk: ${diskPath}`);
    }
  }

  assert.deepEqual(
    normalizedSets['docs/sw.js'],
    normalizedSets['sw.js'],
    'docs/sw.js and root sw.js must precache the exact same 32 logical assets'
  );
});
