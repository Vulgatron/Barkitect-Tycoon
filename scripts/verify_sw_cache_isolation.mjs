import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const DOCS_SW_PATH = 'docs/sw.js';
const ROOT_SW_PATH = 'sw.js';

const docsSwSrc = fs.readFileSync(DOCS_SW_PATH, 'utf8');
const rootSwSrc = fs.readFileSync(ROOT_SW_PATH, 'utf8');
const gameSrc = fs.readFileSync('docs/game.js', 'utf8');
const docsManifest = JSON.parse(fs.readFileSync('docs/manifest.webmanifest', 'utf8'));
const rootManifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));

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

function createBrowserResponse(body, {
  ok,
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
  const effectiveOk = typeof ok === 'boolean' ? ok : (status >= 200 && status < 300);
  const res = {
    body,
    ok: effectiveOk,
    status,
    statusText,
    type,
    headers: hdrs,
    bodyUsed: false,
    clone() {
      if (this.bodyUsed) throw new TypeError('Response body is already used');
      return createBrowserResponse(body, {
        ok: effectiveOk,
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
  return res;
}

function normalizeUrlKey(reqOrUrl, baseHref, ignoreSearch = false) {
  const raw = typeof reqOrUrl === 'string' ? reqOrUrl : reqOrUrl.url;
  const u = new URL(raw, baseHref);
  if (ignoreSearch) u.search = '';
  return u.href;
}

/**
 * Stateful in-memory CacheStorage + ServiceWorkerGlobalScope harness.
 * Executes the actual service-worker script in an isolated VM context and logs
 * every CacheStorage and Cache operation.
 */
function createSwHarness({
  swSource,
  filename,
  swUrl = 'https://shared-origin.example/barkitect/sw.js',
  initialCaches = {},
  fetchImpl = null,
  failKeys = false,
  failDeleteKeys = []
}) {
  const stores = new Map();
  for (const [name, entries] of Object.entries(initialCaches)) {
    const map = new Map();
    for (const [rawUrl, response] of Object.entries(entries || {})) {
      map.set(normalizeUrlKey(rawUrl, swUrl, false), response);
    }
    stores.set(name, map);
  }

  const failDeleteSet = new Set(failDeleteKeys);
  const calls = {
    open: [],
    keys: 0,
    delete: [],
    globalMatch: [],
    cacheMatch: [],
    cachePut: [],
    cacheAddAll: [],
    skipWaiting: 0,
    clientsClaim: 0,
    fetch: []
  };

  function makeCacheHandle(cacheName) {
    return {
      async addAll(urls) {
        calls.cacheAddAll.push({ cacheName, count: urls.length, urls: [...urls] });
        const store = stores.get(cacheName);
        for (const u of urls) {
          const full = normalizeUrlKey(u, swUrl, false);
          store.set(full, createBrowserResponse(`PRECACHED:${u}`, { contentType: inferMimeFromUrl(u) }));
        }
      },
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
        calls.cachePut.push({ cacheName, key });
        const store = stores.get(cacheName);
        if (store) store.set(key, response);
      }
    };
  }

  const caches = {
    async open(cacheName) {
      calls.open.push(cacheName);
      if (!stores.has(cacheName)) {
        stores.set(cacheName, new Map());
      }
      return makeCacheHandle(cacheName);
    },
    async keys() {
      calls.keys++;
      if (failKeys) {
        throw new Error('Simulated CacheStorage.keys() failure');
      }
      return Array.from(stores.keys());
    },
    async delete(cacheName) {
      calls.delete.push(cacheName);
      if (failDeleteSet.has(cacheName)) {
        throw new Error(`Simulated CacheStorage.delete(${cacheName}) failure`);
      }
      return stores.delete(cacheName);
    },
    async match(request, options = {}) {
      const target = normalizeUrlKey(request, swUrl, !!(options && options.ignoreSearch));
      calls.globalMatch.push({ target, options });
      // Real browser global caches.match searches across ALL caches on the origin.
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
        waitPromises.push(Promise.resolve(p));
      }
    };
    for (const fn of listeners.get(type) || []) {
      fn(event);
    }
    await Promise.all(waitPromises);
  }

  async function dispatchFetch(url, { method = 'GET', mode = 'cors', destination = '' } = {}) {
    const fullUrl = new URL(url, swUrl).href;
    let respondedPromise = null;
    const waitPromises = [];
    const event = {
      request: { url: fullUrl, method, mode, destination },
      respondWith(p) {
        respondedPromise = Promise.resolve(p);
      },
      waitUntil(p) {
        waitPromises.push(Promise.resolve(p));
      }
    };
    for (const fn of listeners.get('fetch') || []) {
      fn(event);
    }
    const response = respondedPromise ? await respondedPromise : undefined;
    if (waitPromises.length > 0) await Promise.all(waitPromises);
    return {
      intercepted: respondedPromise !== null,
      response
    };
  }

  return {
    stores,
    calls,
    dispatchLifecycle,
    dispatchFetch,
    getCacheNames() {
      return Array.from(stores.keys()).sort();
    },
    setFailKeys(flag) {
      failKeys = !!flag;
    }
  };
}

const TARGET_WORKERS = [
  {
    label: 'docs/sw.js',
    source: docsSwSrc,
    swUrl: 'https://shared-origin.example/barkitect/sw.js',
    sampleCodePath: './game.js',
    sampleAssetPath: './icons/icon-192.png'
  },
  {
    label: 'sw.js',
    source: rootSwSrc,
    swUrl: 'https://shared-origin.example/sw.js',
    sampleCodePath: './docs/game.js',
    sampleAssetPath: './docs/icons/icon-192.png'
  }
];

for (const target of TARGET_WORKERS) {
  test(`[${target.label}] 1. Install precaches active v52 cache; activate deletes ONLY obsolete barkitect-pwa-v<N> caches and preserves all unrelated & unfamiliar caches`, async () => {
    const unrelatedAndUnfamiliar = [
      'other-app-v1',
      'workbox-precache-v2-https://shared-origin.example/',
      'analytics-runtime-cache',
      'my-site-static-v3',
      'barkitect-other-app-v1',
      'barkitect-pwa-temp',
      'barkitect-pwa-v51-backup',
      'my-barkitect-pwa-v1',
      'barkitect',
      'v51'
    ];
    const obsoleteOwned = ['barkitect-pwa-v1', 'barkitect-pwa-v46', 'barkitect-pwa-v47', 'barkitect-pwa-v48', 'barkitect-pwa-v49', 'barkitect-pwa-v50', 'barkitect-pwa-v51', 'barkitect-pwa-v52'];

    const initialCaches = {
      'barkitect-pwa-v56': { './existing-marker': createBrowserResponse('CURRENT_DATA', { contentType: 'text/plain' }) }
    };
    for (const name of [...obsoleteOwned, ...unrelatedAndUnfamiliar]) {
      initialCaches[name] = { './marker': createBrowserResponse(`DATA:${name}`, { contentType: 'text/plain' }) };
    }

    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches
    });

    // Install
    await sw.dispatchLifecycle('install');
    assert.deepEqual(sw.calls.open, ['barkitect-pwa-v56'], 'install may open only active Barkitect cache');
    assert.ok(sw.calls.cachePut.length >= 32, 'install must validate and precache all 32 app bundle assets');
    assert.ok(sw.calls.cachePut.every((p) => p.cacheName === 'barkitect-pwa-v56'));
    assert.equal(sw.calls.skipWaiting, 1);
    assert.equal(sw.calls.delete.length, 0, 'install must not delete caches');

    // Activate
    await sw.dispatchLifecycle('activate');
    assert.equal(sw.calls.keys, 1);
    assert.deepEqual(
      [...sw.calls.delete].sort(),
      [...obsoleteOwned].sort(),
      'activate must call caches.delete() ONLY for obsolete owned barkitect-pwa-v<N> caches'
    );
    assert.equal(sw.calls.clientsClaim, 1, 'activate must claim clients after cleanup settles');

    // Verify surviving caches
    assert.ok(sw.stores.has('barkitect-pwa-v56'), 'active Barkitect cache must remain intact');
    for (const name of obsoleteOwned) {
      assert.equal(sw.stores.has(name), false, `obsolete owned cache ${name} must be deleted`);
    }
    for (const name of unrelatedAndUnfamiliar) {
      assert.equal(sw.stores.has(name), true, `unrelated/unfamiliar cache ${name} must remain present`);
      assert.equal(
        sw.stores.get(name).get(normalizeUrlKey('./marker', target.swUrl))?.body,
        `DATA:${name}`,
        `contents of ${name} must remain unmodified`
      );
    }
  });

  test(`[${target.label}] 2. Repeated activation is idempotent and performs zero extra deletions`, async () => {
  const sw = createSwHarness({
    swSource: target.source,
    filename: target.label,
    swUrl: target.swUrl,
    initialCaches: {
      'barkitect-pwa-v56': { './index.html': createBrowserResponse('BARKITECT_HTML', { contentType: 'text/html' }) },
      'barkitect-pwa-v50': { './index.html': createBrowserResponse('OLD_HTML', { contentType: 'text/html' }) },
      'barkitect-pwa-v49': { './index.html': createBrowserResponse('OLD_HTML', { contentType: 'text/html' }) },
      'other-app-v1': { './index.html': createBrowserResponse('OTHER_APP', { contentType: 'text/html' }) }
    }
  });

  await sw.dispatchLifecycle('activate');
  assert.deepEqual(sw.calls.delete, ['barkitect-pwa-v50', 'barkitect-pwa-v49']);
  assert.equal(sw.calls.clientsClaim, 1);

  // Second activation
  await sw.dispatchLifecycle('activate');
  assert.deepEqual(
    sw.calls.delete,
    ['barkitect-pwa-v50', 'barkitect-pwa-v49'],
    'second activation must issue zero additional caches.delete() calls'
  );
  assert.equal(sw.calls.clientsClaim, 2);
  assert.deepEqual(sw.getCacheNames(), ['barkitect-pwa-v56', 'other-app-v1']);
});

  test(`[${target.label}] 3a. Activation handles caches.keys() failure safely without broad deletion and still claims clients`, async () => {
    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v56': {},
        'barkitect-pwa-v50': {},
        'other-app-v1': {}
      },
      failKeys: true
    });

    await sw.dispatchLifecycle('activate');
    assert.equal(sw.calls.keys, 1);
    assert.equal(sw.calls.delete.length, 0, 'failed caches.keys() must never trigger any caches.delete() call');
    assert.equal(sw.calls.clientsClaim, 1, 'self.clients.claim() must still be attempted when caches.keys() fails');
    assert.deepEqual(sw.getCacheNames(), ['barkitect-pwa-v50', 'barkitect-pwa-v56', 'other-app-v1']);
  });

  test(`[${target.label}] 3b. Activation handles individual caches.delete() failure safely, deletes remaining obsolete owned caches, preserves unrelated caches, and claims clients`, async () => {
    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v56': {},
        'barkitect-pwa-v49': {},
        'barkitect-pwa-v50': {},
        'other-app-v1': { './app.js': createBrowserResponse('OTHER_JS', { contentType: 'application/javascript' }) },
        'unfamiliar-cache': {}
      },
      failDeleteKeys: ['barkitect-pwa-v49']
    });

    await sw.dispatchLifecycle('activate');
    assert.deepEqual([...sw.calls.delete].sort(),
  ['barkitect-pwa-v49', 'barkitect-pwa-v50'],
  'must attempt deletion only on obsolete owned caches'
);
assert.equal(sw.stores.has('barkitect-pwa-v49'), true, 'failed deletion must leave the cache intact');
assert.equal(sw.stores.has('barkitect-pwa-v50'), false, 'other obsolete owned cache must still be deleted');
    assert.equal(sw.stores.has('barkitect-pwa-v56'), true, 'active cache must remain');
    assert.equal(sw.stores.has('other-app-v1'), true, 'unrelated cache must remain untouched');
    assert.equal(sw.stores.has('unfamiliar-cache'), true, 'unfamiliar cache must remain untouched');
    assert.equal(sw.calls.clientsClaim, 1, 'self.clients.claim() must still be attempted after a per-key delete failure');
  });

  test(`[${target.label}] 4. Fetch isolation: never serves foreign responses from unrelated caches (even on own-cache miss), never calls global caches.match(), and writes only to active cache`, async () => {
    const sw = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        // Active Barkitect cache intentionally EMPTY (cache miss)
        'barkitect-pwa-v56': {},
        // Foreign app cache contains matching URLs for Barkitect code, index, and static icon
        'other-app-v1': {
          [target.sampleCodePath]: createBrowserResponse('FOREIGN_APP_CODE', { contentType: 'application/javascript' }),
          [target.sampleAssetPath]: createBrowserResponse('FOREIGN_APP_IMAGE', { contentType: 'image/png' }),
          './index.html': createBrowserResponse('FOREIGN_INDEX_HTML', { contentType: 'text/html' })
        }
      },
      fetchImpl: async () => {
        throw new Error('Simulated offline network failure');
      }
    });

    // Offline code/document request with own-cache miss -> 503 missing asset, never foreign code or foreign HTML
    const codeRes = await sw.dispatchFetch(target.sampleCodePath, { destination: 'script' });
    assert.equal(codeRes.intercepted, true);
    assert.equal(codeRes.response.status, 503);
    const codeBody = await codeRes.response.text();
    assert.equal(codeBody.includes('FOREIGN_APP_CODE'), false);
    assert.equal(codeBody.includes('FOREIGN_INDEX_HTML'), false);

    // Offline static image request with own-cache miss -> 503 missing asset, never foreign image or foreign HTML
    const assetRes = await sw.dispatchFetch(target.sampleAssetPath, { destination: 'image' });
    assert.equal(assetRes.intercepted, true);
    assert.equal(assetRes.response.status, 503);
    const assetBody = await assetRes.response.text();
    assert.equal(assetBody.includes('FOREIGN_APP_IMAGE'), false);
    assert.equal(assetBody.includes('FOREIGN_INDEX_HTML'), false);

    // Verify ZERO origin-wide caches.match() calls occurred
    assert.equal(sw.calls.globalMatch.length, 0, 'service worker fetch path must NEVER call origin-wide caches.match()');
    assert.ok(
      sw.calls.cacheMatch.every((m) => m.cacheName === 'barkitect-pwa-v56'),
      'all cache.match() calls must target only barkitect-pwa-v56'
    );

    // Now seed Barkitect's own cache and verify offline reads serve Barkitect's own entries
    const ownedStore = sw.stores.get('barkitect-pwa-v56');
    ownedStore.set(
      normalizeUrlKey(target.sampleCodePath, target.swUrl),
      createBrowserResponse('BARKITECT_CODE', { contentType: 'application/javascript' })
    );
    ownedStore.set(
      normalizeUrlKey(target.sampleAssetPath, target.swUrl),
      createBrowserResponse('BARKITECT_IMAGE', { contentType: 'image/png' })
    );

    const ownCodeRes = await sw.dispatchFetch(target.sampleCodePath, { destination: 'script' });
    assert.equal(await ownCodeRes.response.text(), 'BARKITECT_CODE');

    const ownAssetRes = await sw.dispatchFetch(target.sampleAssetPath, { destination: 'image' });
    assert.equal(await ownAssetRes.response.text(), 'BARKITECT_IMAGE');
    assert.equal(sw.calls.globalMatch.length, 0, 'global caches.match() must remain unused');

    // Verify online response writes ONLY to barkitect-pwa-v56 and never mutates other-app-v1
    const swOnline = createSwHarness({
      swSource: target.source,
      filename: target.label,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v56': {},
        'other-app-v1': {
          [target.sampleCodePath]: createBrowserResponse('FOREIGN_APP_CODE', { contentType: 'application/javascript' })
        }
      },
      fetchImpl: async () => createBrowserResponse('FRESH_BARKITECT_CODE', { contentType: 'application/javascript' })
    });
    const freshRes = await swOnline.dispatchFetch(target.sampleCodePath, { destination: 'script' });
    assert.equal(await freshRes.response.text(), 'FRESH_BARKITECT_CODE');
    assert.ok(
      swOnline.calls.cachePut.every((p) => p.cacheName === 'barkitect-pwa-v56'),
      'cache.put() must write only to barkitect-pwa-v56'
    );
    assert.equal(
      swOnline.stores.get('other-app-v1').get(normalizeUrlKey(target.sampleCodePath, target.swUrl))?.body,
      'FOREIGN_APP_CODE',
      'other-app-v1 must remain untouched'
    );
  });

  test(`[${target.label}] 5. Simulated cache version bump (v56 -> v57) removes v56 and leaves unrelated caches untouched`, async () => {
    const v57Source = target.source.replace(
      "const CACHE_NAME = 'barkitect-pwa-v56';",
      "const CACHE_NAME = 'barkitect-pwa-v57';"
    );
    assert.ok(v57Source.includes("const CACHE_NAME = 'barkitect-pwa-v57';"));

    const sw = createSwHarness({
      swSource: v57Source,
      filename: `${target.label}#v57`,
      swUrl: target.swUrl,
      initialCaches: {
        'barkitect-pwa-v57': {},
        'barkitect-pwa-v56': {},
        'other-app-v1': {},
        'workbox-precache-v2': {},
        'barkitect-pwa-v56-custom': {}
      }
    });

    await sw.dispatchLifecycle('activate');
    assert.deepEqual(sw.calls.delete, ['barkitect-pwa-v56']);
    assert.deepEqual(sw.getCacheNames(), [
      'barkitect-pwa-v56-custom',
      'barkitect-pwa-v57',
      'other-app-v1',
      'workbox-precache-v2'
    ]);
  });
}

test('6. Both service workers maintain strict version/logic parity, zero origin-wide caches.match()/caches.clear(), and unchanged registration scope & update behavior', () => {
  assert.deepEqual(
    TARGET_WORKERS.map((w) => w.label),
    ['docs/sw.js', 'sw.js'],
    'Both deployed docs/sw.js and root sw.js must be tested independently'
  );

  const versions = {};
  for (const { label, source } of TARGET_WORKERS) {
    assert.ok(source.includes("const CACHE_PREFIX = 'barkitect-pwa-v';"), `${label} must define CACHE_PREFIX`);
    const verMatch = source.match(/const CACHE_NAME = '(barkitect-pwa-v\d+)';/);
    assert.ok(verMatch, `${label} must declare CACHE_NAME using barkitect-pwa-v<N>`);
    versions[label] = verMatch[1];
    assert.equal(verMatch[1], 'barkitect-pwa-v56', `${label} must be at barkitect-pwa-v56`);
    assert.ok(source.includes('const OWNED_CACHE_PATTERN = /^barkitect-pwa-v\\d+$/;'), `${label} must use strict ownership regex`);
    assert.equal(/\bcaches\.match\s*\(/.test(source), false, `${label} must have zero origin-wide caches.match() calls`);
    assert.equal(/\bcaches\.clear\s*\(/.test(source), false, `${label} must have zero caches.clear() calls`);
  }

  // Deployed docs/sw.js and root sw.js must have identical version and equivalent normalized implementation
  assert.equal(
    versions['docs/sw.js'],
    versions['sw.js'],
    'docs/sw.js and root sw.js cache versions must never diverge'
  );
  const normalizedRootSw = rootSwSrc.replace(/'\.\/docs\//g, "'./");
  assert.equal(
    docsSwSrc,
    normalizedRootSw,
    'docs/sw.js and root sw.js must remain behaviorally identical apart from ./ vs ./docs/ asset path prefixes'
  );

  // Registration URL, updateViaCache, and safe update notice in docs/game.js remain unchanged
  assert.ok(
    gameSrc.includes("navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })"),
    'Service worker registration URL and options must remain unchanged'
  );
  assert.ok(
    gameSrc.includes('Update ready — new version will apply on your next launch.'),
    'Safe non-reloading SW update notice must remain intact'
  );

  // Manifest scope & start_url remain unchanged in both manifests
  assert.equal(docsManifest.scope, './');
  assert.equal(docsManifest.start_url, './');
  assert.equal(rootManifest.scope, './');
  assert.equal(rootManifest.start_url, './');
});
