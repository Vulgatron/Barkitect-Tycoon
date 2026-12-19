import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
const rootHtml = fs.readFileSync('index.html', 'utf8');
const cssSrc = fs.readFileSync('docs/styles.css', 'utf8');
const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
const rootSw = fs.readFileSync('sw.js', 'utf8');
const manifestDocs = fs.readFileSync('docs/manifest.webmanifest', 'utf8');
const manifestRoot = fs.readFileSync('manifest.webmanifest', 'utf8');
const androidManifest = fs.readFileSync('app/src/main/AndroidManifest.xml', 'utf8');

const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const fetchSrc = fs.readFileSync('docs/ball_launcher_fetch.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const loadingSrc = fs.readFileSync('docs/loading_screen.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

function extractInlineBootstrap(html) {
  const m = /<script id="early-viewport-bootstrap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m && m[1], 'Missing #early-viewport-bootstrap inline script');
  return m[1];
}

const earlyBootstrapSrc = extractInlineBootstrap(docsHtml);

const qaHookSnippet = `
  B.__ORIENT_QA__ = {
    getState: () => state,
    activePark,
    PauseManager,
    openModal,
    closeModal,
    setTool,
    saveState,
    loadState,
    simulateTick,
    isPortraitViewport,
    syncOrientationGuard,
    isTutorialIntroPaused,
    confirmTutorialIntro,
    pauseForDecisionModal,
    resumeFromDecisionModal,
    getBootMeta: () => ({ bootStarted, bootCompleted })
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__ORIENT_QA__'), 'Failed to attach __ORIENT_QA__ hook');

function createClassList(initial = []) {
  const set = new Set(initial.filter(Boolean));
  return {
    add(...cls) { cls.forEach((c) => set.add(c)); },
    remove(...cls) { cls.forEach((c) => set.delete(c)); },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) set.add(c); else set.delete(c);
      return !!force;
    },
    contains(c) { return set.has(c); }
  };
}

function createFakeCtx() {
  return {
    save() {}, restore() {}, scale() {}, translate() {}, rotate() {}, clip() {},
    clearRect() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    quadraticCurveTo() {}, bezierCurveTo() {},
    ellipse() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {}
  };
}

function createOrientationSandbox(opts = {}) {
  let virtualNow = 1000;
  let nextTimerId = 1;
  let nextRafId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  const rafs = new Map();
  const winListeners = new Map();
  const docListeners = new Map();
  const vvListeners = new Map();
  const oriListeners = new Map();
  const mqlListeners = new Map();
  const storageMap = new Map(Object.entries(opts.initialStorage || {}));
  const cssVars = new Map();
  const elementsById = new Map();
  let renderCalls = 0;
  let maxObservedSimDt = 0;

  function makeEl(tag, id = '', classes = []) {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id,
      classList: createClassList(classes),
      style: {
        setProperty(k, v) { cssVars.set(k, String(v)); },
        removeProperty(k) { cssVars.delete(k); }
      },
      dataset: {},
      textContent: '',
      innerHTML: '',
      width: 0,
      height: 0,
      children,
      get firstChild() { return children[0] || null; },
      appendChild(c) { children.push(c); return c; },
      removeChild(c) { const idx = children.indexOf(c); if (idx >= 0) children.splice(idx, 1); return c; },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener() {},
      dispatch(ev, payload = {}) {
        (listeners.get(ev) || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {}, ...payload }));
      },
      click() { (listeners.get('click') || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {} })); },
      getBoundingClientRect() { return { left: 0, top: 0, width: windowObj.innerWidth, height: windowObj.innerHeight }; },
      getContext(kind) { return kind === '2d' ? createFakeCtx() : null; },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
    if (id) elementsById.set(id, el);
    return el;
  }

  for (const id of [
    'app', 'park-sky-canvas', 'park-gl-canvas', 'park-canvas',
    'launch-loading-screen', 'loading-progress-fill', 'loading-progress-track',
    'loading-progress-pct', 'loading-stage-label', 'loading-humor-message',
    'loading-error-panel', 'loading-error-text', 'loading-retry-btn',
    'loading-letters-layer', 'loading-dog-mascot', 'loading-dog-body',
    'loading-dog-head', 'loading-dog-tail', 'loading-dog-leg-fl',
    'loading-dog-leg-fr', 'loading-dog-leg-bl', 'loading-dog-leg-br',
    'loading-dog-carry', 'loading-dog-carry-char', 'loading-celebration-sparkles',
    'portrait-rotate-overlay', 'hud-cash', 'hud-rating', 'hud-rating-fill',
    'badge-guests', 'toast-banner', 'modal-backdrop', 'modal-title', 'modal-body',
    'modal-close-btn', 'inspector-panel', 'tutorial-banner', 'tutorial-step-badge',
    'tutorial-title', 'tutorial-desc', 'tutorial-confirm-row', 'tutorial-confirm-btn',
    'tutorial-continue-row', 'tutorial-continue-btn', 'tutorial-back-btn',
    'tutorial-next-btn', 'tutorial-skip-btn'
  ]) {
    const cls = ['loading-error-panel', 'portrait-rotate-overlay', 'toast-banner', 'modal-backdrop', 'inspector-panel', 'tutorial-banner'].includes(id)
      ? ['hidden'] : [];
    makeEl(id.includes('canvas') ? 'canvas' : 'div', id, cls);
  }

  const docEl = {
    clientWidth: opts.clientWidth ?? opts.innerWidth ?? 932,
    clientHeight: opts.clientHeight ?? opts.innerHeight ?? 430,
    classList: createClassList(),
    style: {
      setProperty(k, v) { cssVars.set(k, String(v)); },
      getPropertyValue(k) { return cssVars.get(k) || ''; }
    }
  };

  const documentObj = {
    hidden: false,
    documentElement: docEl,
    body: makeEl('body', 'body'),
    getElementById(id) { return elementsById.get(id) || makeEl('div', id); },
    createElement(tag) { return makeEl(tag); },
    createElementNS(_ns, tag) { return makeEl(tag); },
    querySelector(sel) { return sel.startsWith('#') ? (elementsById.get(sel.slice(1)) || null) : null; },
    querySelectorAll() { return []; },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    removeEventListener() {}
  };

  const visualViewport = {
    width: opts.vvWidth ?? opts.innerWidth ?? 932,
    height: opts.vvHeight ?? opts.innerHeight ?? 430,
    scale: opts.vvScale ?? 1,
    addEventListener(ev, fn) {
      if (!vvListeners.has(ev)) vvListeners.set(ev, []);
      vvListeners.get(ev).push(fn);
    }
  };

  let screenOrientationType = 'orientationType' in opts
    ? opts.orientationType
    : ((opts.innerWidth ?? 932) <= (opts.innerHeight ?? 430) ? 'portrait-primary' : 'landscape-primary');
  let stalePortraitMatchMedia = 'stalePortraitMatchMedia' in opts ? opts.stalePortraitMatchMedia : null;
  let orientationLockCalls = 0;

  const isTouch = opts.touchDevice !== undefined ? opts.touchDevice : true;

  const windowObj = {
    innerWidth: opts.innerWidth ?? 932,
    innerHeight: opts.innerHeight ?? 430,
    orientation: opts.windowOrientation,
    devicePixelRatio: opts.dpr ?? 2,
    scrollX: 0,
    scrollY: 0,
    scrollTo() {},
    visualViewport,
    document: documentObj,
    localStorage: {
      getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
      setItem(k, v) { storageMap.set(k, String(v)); },
      removeItem(k) { storageMap.delete(k); },
      clear() { storageMap.clear(); }
    },
    navigator: {
      userAgent: opts.userAgent || (isTouch
        ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15'
        : 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/126.0'),
      standalone: opts.standalone !== undefined ? opts.standalone : isTouch,
      maxTouchPoints: isTouch ? 5 : 0,
      vibrate() {}
    },
    screen: {
      orientation: {
        get type() { return screenOrientationType === null ? undefined : screenOrientationType; },
        lock() { orientationLockCalls += 1; return Promise.resolve(); },
        addEventListener(ev, fn) {
          if (!oriListeners.has(ev)) oriListeners.set(ev, []);
          oriListeners.get(ev).push(fn);
        }
      }
    },
    matchMedia(q) {
      const mql = {
        media: q,
        get matches() {
          if (q === '(orientation: portrait)' || q === '(max-aspect-ratio: 1/1)') {
            if (stalePortraitMatchMedia !== null) return !!stalePortraitMatchMedia;
            return windowObj.innerWidth <= windowObj.innerHeight;
          }
          if (q === '(pointer: coarse)' || q === '(hover: none)') return isTouch;
          if (q === '(display-mode: standalone)') return !!opts.standalone;
          return false;
        },
        addEventListener(ev, fn) {
          if (!mqlListeners.has(q)) mqlListeners.set(q, []);
          mqlListeners.get(q).push(fn);
        }
      };
      return mql;
    },
    performance: { now: () => virtualNow },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener() {},
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafs.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) { rafs.delete(id); },
    setTimeout(fn, ms = 0) {
      const id = nextTimerId++;
      timeouts.set(id, { fn, at: virtualNow + Math.max(0, ms) });
      return id;
    },
    clearTimeout(id) { timeouts.delete(id); },
    setInterval(fn, ms = 16) {
      const id = nextTimerId++;
      intervals.set(id, { fn, every: Math.max(1, ms), nextAt: virtualNow + Math.max(1, ms) });
      return id;
    },
    clearInterval(id) { intervals.delete(id); }
  };
  if (opts.isAndroidNative) {
    windowObj.BarkitectNative = { triggerHaptic() {}, saveBackupJson() {} };
  }
  windowObj.window = windowObj;
  windowObj.self = windowObj;

  const sandbox = vm.createContext({
    window: windowObj,
    self: windowObj,
    document: documentObj,
    navigator: windowObj.navigator,
    localStorage: windowObj.localStorage,
    performance: windowObj.performance,
    screen: windowObj.screen,
    requestAnimationFrame: windowObj.requestAnimationFrame,
    cancelAnimationFrame: windowObj.cancelAnimationFrame,
    setTimeout: windowObj.setTimeout,
    clearTimeout: windowObj.clearTimeout,
    setInterval: windowObj.setInterval,
    clearInterval: windowObj.clearInterval,
    console,
    Math, Date, JSON, Array, Object, Set, Map, Number, String, Boolean, RegExp, Error, Promise, parseInt, parseFloat, isNaN, isFinite
  });

  vm.runInContext(earlyBootstrapSrc, sandbox);
  vm.runInContext(navSrc, sandbox);
  vm.runInContext(saveSrc, sandbox);
  vm.runInContext(staffSrc, sandbox);
  vm.runInContext(rotSrc, sandbox);
  vm.runInContext(fetchSrc, sandbox);
  vm.runInContext(renderSrc, sandbox);
  vm.runInContext(loadingSrc, sandbox);

  // Instrument ParkRenderer.render to count renders & confirm zero renders while portrait-blocked
  const origRender = windowObj.Barkitect.ParkRenderer.render;
  windowObj.Barkitect.ParkRenderer.render = function (...args) {
    renderCalls += 1;
    return origRender.apply(this, args);
  };

  windowObj.Barkitect.__BOOT_TEST_HOOKS__ = {
    nowFn: () => virtualNow,
    overrideMinDurationMs: opts.overrideMinDurationMs ?? 6000,
    ...(opts.bootHooks || {})
  };

  vm.runInContext(gameSrc, sandbox);

  const origSimTick = windowObj.Barkitect.__ORIENT_QA__.simulateTick;

  function stepTimersAndRafs(stepMs = 16) {
    virtualNow += stepMs;
    const dueTimeouts = [];
    for (const [id, t] of timeouts.entries()) {
      if (t.at <= virtualNow) dueTimeouts.push([id, t]);
    }
    dueTimeouts.sort((a, b) => a[1].at - b[1].at);
    for (const [id, t] of dueTimeouts) {
      if (!timeouts.has(id)) continue;
      timeouts.delete(id);
      t.fn();
    }
    for (const [, iv] of intervals.entries()) {
      if (iv.nextAt <= virtualNow) {
        iv.nextAt = virtualNow + iv.every;
        iv.fn();
      }
    }
    const pendingRafs = Array.from(rafs.entries());
    rafs.clear();
    for (const [, cb] of pendingRafs) {
      cb(virtualNow);
    }
  }

  function advanceTime(totalMs, stepMs = 16) {
    let left = totalMs;
    while (left > 0) {
      const s = Math.min(stepMs, left);
      stepTimersAndRafs(s);
      left -= s;
    }
  }

  function setViewport(w, h, evOpts = {}) {
    windowObj.innerWidth = w;
    windowObj.innerHeight = h;
    docEl.clientWidth = evOpts.clientWidth ?? w;
    docEl.clientHeight = evOpts.clientHeight ?? h;
    visualViewport.width = evOpts.vvW ?? w;
    visualViewport.height = evOpts.vvH ?? h;
    if ('orientationType' in evOpts) {
      screenOrientationType = evOpts.orientationType;
    } else {
      screenOrientationType = w <= h ? 'portrait-primary' : 'landscape-primary';
    }
    if ('windowOrientation' in evOpts) {
      windowObj.orientation = evOpts.windowOrientation;
    }
    if ('stalePortraitMatchMedia' in evOpts) {
      stalePortraitMatchMedia = evOpts.stalePortraitMatchMedia;
    }
    if (evOpts.skipEvents) return;

    if (evOpts.onlyOrientationApi) {
      (oriListeners.get('change') || []).forEach((fn) => fn());
      return;
    }
    if (evOpts.onlyMediaQuery) {
      (mqlListeners.get('(orientation: portrait)') || []).forEach((fn) => fn({ matches: w <= h }));
      (mqlListeners.get('(max-aspect-ratio: 1/1)') || []).forEach((fn) => fn({ matches: w <= h }));
      return;
    }
    (winListeners.get('resize') || []).forEach((fn) => fn());
    (vvListeners.get('resize') || []).forEach((fn) => fn());
    if (evOpts.orientationChange) {
      (winListeners.get('orientationchange') || []).forEach((fn) => fn());
      (oriListeners.get('change') || []).forEach((fn) => fn());
    }
  }

  function dispatchVisibility(hidden, optsVis = {}) {
    documentObj.hidden = hidden;
    if (hidden) {
      (docListeners.get('visibilitychange') || []).forEach((fn) => fn({ type: 'visibilitychange' }));
      if (optsVis.firePagehide !== false) {
        (winListeners.get('pagehide') || []).forEach((fn) => fn({ type: 'pagehide' }));
      }
    } else {
      (docListeners.get('visibilitychange') || []).forEach((fn) => fn({ type: 'visibilitychange' }));
      if (optsVis.firePageshow !== false) {
        (winListeners.get('pageshow') || []).forEach((fn) => fn({ type: 'pageshow', persisted: true }));
      }
    }
  }

  async function boot(finishSplash = true) {
    (winListeners.get('DOMContentLoaded') || []).forEach((fn) => fn());
    await Promise.resolve();
    await Promise.resolve();
    if (finishSplash) {
      advanceTime(6600, 20);
    }
  }

  return {
    window: windowObj,
    document: documentObj,
    cssVars,
    storageMap,
    QA: windowObj.Barkitect.__ORIENT_QA__,
    LoadingScreen: windowObj.Barkitect.LoadingScreen,
    SaveCore: windowObj.Barkitect.SaveCore,
    boot,
    advanceTime,
    setViewport,
    dispatchVisibility,
    getRenderCalls: () => renderCalls,
    resetRenderCalls: () => { renderCalls = 0; },
    getOrientationLockCalls: () => orientationLockCalls,
    getNow: () => virtualNow,
    jumpClockWithoutRaf(deltaMs) { virtualNow += deltaMs; },
    stepOnce(ms = 16) { stepTimersAndRafs(ms); },
    origSimTick
  };
}

function makeReturningPlayerSave() {
  // Minimal valid schema v2 save with tutorial completed so game starts running at 1x
  const base = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  return base;
}

// =========================================================================
// M1. Mandatory Overlay UI, Copy, Accessibility, Safe Area, Z-Index & Config
// =========================================================================
test('M1. Mandatory rotate warning markup, CSS, safe-area padding, z-index above splash, and zero dismiss controls in both HTML files', () => {
  for (const [name, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    assert.ok(html.includes('id="portrait-rotate-overlay"'), `${name} missing #portrait-rotate-overlay`);
    assert.ok(html.includes('PLEASE ROTATE YOUR DEVICE'), `${name} missing required heading`);
    assert.ok(html.includes('Barkitect Tycoon is best enjoyed in landscape mode!'), `${name} missing landscape message`);
    assert.ok(html.includes('Please rotate your device to continue playing.'), `${name} missing continue instruction`);
    assert.ok(html.includes('portrait-rotate-icon'), `${name} missing animated rotation device illustration`);
    assert.ok(html.includes('@media (max-aspect-ratio: 1/1)'), `${name} missing immediate CSS portrait fallback`);
    assert.ok(html.includes('z-index: 9999'), `${name} overlay must sit above launch splash (2500) and modals (70)`);

    // Must be mandatory — NO close, dismiss, skip, or continue button inside the overlay!
    const startIdx = html.indexOf('<div id="portrait-rotate-overlay"');
    const endIdx = html.indexOf('<div id="launch-loading-screen"', startIdx);
    assert.ok(startIdx > 0 && endIdx > startIdx, `${name} could not extract portrait-rotate-overlay block`);
    const overlayHtml = html.slice(startIdx, endIdx);
    assert.ok(!/<button/i.test(overlayHtml), `${name} mandatory rotate overlay must NOT contain any dismiss/close button`);
  }

  assert.ok(cssSrc.includes('@keyframes phoneRotateTilt'), 'styles.css missing smooth portrait-to-landscape rotation animation');
  assert.ok(cssSrc.includes('var(--safe-top)') && cssSrc.includes('var(--safe-left)') && cssSrc.includes('var(--safe-right)') && cssSrc.includes('var(--safe-bottom)'),
    'styles.css rotate overlay must respect all safe-area insets');
  assert.ok(cssSrc.includes('@media (max-aspect-ratio: 1/1)'), 'styles.css missing CSS max-aspect-ratio: 1/1 guard');

  // Supplementary orientation locking configs intact
  assert.ok(manifestDocs.includes('"orientation": "landscape"'), 'docs/manifest.webmanifest must keep landscape orientation');
  assert.ok(manifestRoot.includes('"orientation": "landscape"'), 'root manifest.webmanifest must keep landscape orientation');
  assert.ok(androidManifest.includes('android:screenOrientation="sensorLandscape"'), 'AndroidManifest must keep sensorLandscape');

  // Service worker cache versions bumped and synced
  const mDocs = /CACHE_NAME\s*=\s*'barkitect-pwa-v(\d+)'/.exec(docsSw);
  const mRoot = /CACHE_NAME\s*=\s*'barkitect-pwa-v(\d+)'/.exec(rootSw);
  assert.ok(mDocs && mRoot && mDocs[1] === mRoot[1], 'docs/sw.js and sw.js CACHE_NAME must match');
  assert.ok(Number(mDocs[1]) >= 37, `Service worker cache must be >= v37 (got v${mDocs[1]})`);
});

// =========================================================================
// M2. Strict Portrait Detection (width <= height) Across ALL Devices & Signals
// =========================================================================
test('M2. Strict width <= height portrait detection works across phones, tablets, foldables, desktop, Android WebView, and multiple browser APIs', async () => {
  // 1) Tall phone portrait-primary (390x844) & portrait-secondary
  const envPhone = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envPhone.boot(true);
  assert.equal(envPhone.QA.getState().isPortraitBlocked, false);

  envPhone.setViewport(390, 844, { orientationChange: true, orientationType: 'portrait-primary' });
  assert.equal(envPhone.QA.getState().isPortraitBlocked, true);
  assert.equal(envPhone.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), false);

  // Portrait-secondary while already in portrait: stays blocked without re-triggering or breaking state
  envPhone.setViewport(390, 844, { orientationChange: true, orientationType: 'portrait-secondary' });
  assert.equal(envPhone.QA.getState().isPortraitBlocked, true);

  // Exact square viewport (width === height, e.g. 768x768) MUST be treated as portrait (width <= height)
  envPhone.setViewport(768, 768, { orientationChange: true });
  assert.equal(envPhone.QA.getState().isPortraitBlocked, true);

  // Landscape-secondary (844x390) clears after stabilization
  envPhone.setViewport(844, 390, { orientationChange: true, orientationType: 'landscape-secondary' });
  envPhone.advanceTime(220);
  assert.equal(envPhone.QA.getState().isPortraitBlocked, false);
  assert.equal(envPhone.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);

  // 2) Unfolded foldable held vertically (744x844) MUST be blocked; unfolded landscape (844x744) allowed
  const envFold = createOrientationSandbox({ innerWidth: 844, innerHeight: 744 });
  await envFold.boot(true);
  assert.equal(envFold.QA.getState().isPortraitBlocked, false);
  envFold.setViewport(744, 844, { orientationChange: true });
  assert.equal(envFold.QA.getState().isPortraitBlocked, true, 'Unfolded foldable held vertically (744x844) must trigger mandatory portrait warning');

  // 3) Desktop / non-touch narrow window (600x900) MUST also be blocked
  const envDesk = createOrientationSandbox({ innerWidth: 1280, innerHeight: 800, touchDevice: false });
  await envDesk.boot(true);
  assert.equal(envDesk.QA.getState().isPortraitBlocked, false);
  envDesk.setViewport(600, 900);
  assert.equal(envDesk.QA.getState().isPortraitBlocked, true, 'Desktop portrait window (w <= h) must trigger mandatory portrait warning');

  // 4) Android native WebView (BarkitectNative present) in portrait (412x915) MUST also be blocked
  const envAndroid = createOrientationSandbox({ innerWidth: 915, innerHeight: 412, isAndroidNative: true });
  await envAndroid.boot(true);
  assert.equal(envAndroid.QA.getState().isPortraitBlocked, false);
  envAndroid.setViewport(412, 915, { orientationChange: true });
  assert.equal(envAndroid.QA.getState().isPortraitBlocked, true, 'Android WebView in portrait must trigger mandatory portrait warning');

  // 5) Screen Orientation API 'change' event alone detects portrait transition
  const envApi = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envApi.boot(true);
  envApi.setViewport(430, 932, { onlyOrientationApi: true });
  assert.equal(envApi.QA.getState().isPortraitBlocked, true, 'Screen Orientation API change event must trigger portrait guard');

  // 6) matchMedia change event alone detects portrait transition
  const envMql = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envMql.boot(true);
  envMql.setViewport(430, 932, { onlyMediaQuery: true });
  assert.equal(envMql.QA.getState().isPortraitBlocked, true, 'MediaQueryList change event must trigger portrait guard');
});

// =========================================================================
// M3. Immediate Complete Simulation Freeze While Portrait-Blocked
// =========================================================================
test('M3. Portrait mode immediately freezes time, dogs/guests, economy, staff timers, and attractions — zero drift over 10 seconds', async () => {
  const env = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await env.boot(true);
  // Exit Step 0 intro pause so simulation runs actively
  env.QA.confirmTutorialIntro();
  env.QA.PauseManager.requestSpeed(2);
  env.advanceTime(800, 20);

  const st = env.QA.getState();
  const park = env.QA.activePark();
  assert.ok(st.elapsedSec > 0, 'Simulation must be advancing in landscape before rotation');

  // Rotate to portrait
  env.setViewport(430, 932, { orientationChange: true });
  assert.equal(st.isPortraitBlocked, true);
  assert.equal(st.simSpeed, 0);

  const snapElapsed = st.elapsedSec;
  const snapDay = st.dayProgress;
  const snapCash = st.cash;
  const snapVisitors = park.visitors.map((v) => ({ id: v.id, x: v.x, y: v.y, fun: v.fun, thirst: v.thirst }));
  const snapStaff = park.staff.map((s) => ({ id: s.id, x: s.x, y: s.y, morale: s.morale }));
  const snapStructs = park.structures.map((s) => ({ id: s.id, condition: s.condition, uses: s.uses }));
  env.resetRenderCalls();

  // Simulate 10 full seconds in portrait (including direct simulateTick call attempts!)
  env.advanceTime(10000, 50);
  env.QA.simulateTick(0.05);
  env.QA.simulateTick(1.0);

  assert.equal(st.elapsedSec, snapElapsed, 'Simulation elapsedSec must be completely frozen in portrait');
  assert.equal(st.dayProgress, snapDay, 'Day progress clock must be completely frozen in portrait');
  assert.equal(st.cash, snapCash, 'Economy/cash must be completely frozen in portrait');
  assert.deepEqual(park.visitors.map((v) => ({ id: v.id, x: v.x, y: v.y, fun: v.fun, thirst: v.thirst })), snapVisitors, 'Guests & dogs must not move or decay in portrait');
  assert.deepEqual(park.staff.map((s) => ({ id: s.id, x: s.x, y: s.y, morale: s.morale })), snapStaff, 'Staff must not move or change morale in portrait');
  assert.deepEqual(park.structures.map((s) => ({ id: s.id, condition: s.condition, uses: s.uses })), snapStructs, 'Attractions must not wear or run in portrait');
  assert.equal(env.getRenderCalls(), 0, 'Active canvas rendering must stay frozen while portrait overlay covers screen');

  // Touch/pointer input & Android Back button are ignored while portrait-blocked
  assert.equal(env.window.BarkitectApp.handleAndroidBack(), true, 'Android back must be consumed without dismissing overlay while in portrait');
  assert.equal(st.isPortraitBlocked, true);
});

// =========================================================================
// M4. Exact Speed & Manual Pause Preservation (1x, 2x, 3x, and Manual 0x)
// =========================================================================
test('M4. Landscape -> Portrait -> Landscape preserves exact speed (1x, 2x, 3x) and NEVER resumes a manually paused (0x) game', async () => {
  const env = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await env.boot(true);
  env.QA.confirmTutorialIntro();
  const st = env.QA.getState();

  for (const speed of [1, 2, 3, 0]) {
    env.QA.PauseManager.requestSpeed(speed);
    assert.equal(st.simSpeed, speed);

    env.setViewport(430, 932, { orientationChange: true });
    assert.equal(st.isPortraitBlocked, true);
    assert.equal(st.simSpeed, 0);
    assert.equal(st.prePortraitSpeed, speed);

    env.setViewport(932, 430, { orientationChange: true });
    // Before stabilization finishes (e.g. 60ms), must STILL be paused & overlay still visible
    env.advanceTime(60, 20);
    assert.equal(st.isPortraitBlocked, true, 'Must remain blocked during stabilization window');
    assert.equal(st.simSpeed, 0);

    // After stabilization finishes (>160ms), exact prior speed restored
    env.advanceTime(200, 20);
    assert.equal(st.isPortraitBlocked, false);
    assert.equal(st.simSpeed, speed, `Returning to landscape must restore exact speed ${speed}x (not default 1x)`);
  }
});

// =========================================================================
// M5. Menus, Decision Modals, Construction Tools, and Tutorial Preservation
// =========================================================================
test('M5. Portrait transitions preserve open menus, decision modals, build/relocate/rotate tools, and tutorial progress', async () => {
  // A) Active settings menu opened while running at 2x
  const envMenu = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envMenu.boot(true);
  envMenu.QA.confirmTutorialIntro();
  envMenu.QA.PauseManager.requestSpeed(2);
  envMenu.QA.openModal('settings');
  assert.equal(envMenu.QA.getState().activeModal, 'settings');
  assert.equal(envMenu.QA.getState().simSpeed, 0);
  assert.equal(envMenu.QA.getState().preMenuSpeed, 2);

  envMenu.setViewport(430, 932, { orientationChange: true });
  envMenu.setViewport(932, 430, { orientationChange: true });
  envMenu.advanceTime(250, 20);
  assert.equal(envMenu.QA.getState().activeModal, 'settings', 'Menu must remain open after portrait round-trip');
  assert.equal(envMenu.QA.getState().simSpeed, 0, 'Game must remain paused while settings menu is open');
  envMenu.QA.closeModal();
  assert.equal(envMenu.QA.getState().simSpeed, 2, 'Closing settings menu after portrait round-trip must restore original 2x speed');

  // B) Active construction / placement tool opened while running at 3x (post-tutorial)
  const envBuild = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envBuild.boot(true);
  envBuild.QA.confirmTutorialIntro();
  envBuild.QA.getState().tutorialDone = true;
  envBuild.QA.getState().tutorialStep = 99;
  envBuild.QA.PauseManager.requestSpeed(3);
  envBuild.QA.setTool({ kind: 'structure', type: 'ball_launcher' });
  assert.equal(envBuild.QA.getState().simSpeed, 0);
  assert.equal(envBuild.QA.getState().preBuildSpeed, 3);

  envBuild.setViewport(430, 932, { orientationChange: true });
  envBuild.setViewport(932, 430, { orientationChange: true });
  envBuild.advanceTime(250, 20);
  assert.equal(envBuild.QA.getState().tool.kind, 'structure', 'Active build tool must be preserved');
  assert.equal(envBuild.QA.getState().tool.type, 'ball_launcher');
  assert.equal(envBuild.QA.getState().simSpeed, 0, 'Must stay paused while build tool is still active');
  envBuild.QA.setTool({ kind: 'inspect' });
  assert.equal(envBuild.QA.getState().simSpeed, 3, 'Exiting build tool after portrait round-trip must restore 3x speed');

  // C) Active tutorial Step 0 intro pause vs Step 1 running
  const envTut0 = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envTut0.boot(true);
  assert.equal(envTut0.QA.isTutorialIntroPaused(), true);
  assert.equal(envTut0.QA.getState().simSpeed, 0);
  envTut0.setViewport(430, 932, { orientationChange: true });
  envTut0.setViewport(932, 430, { orientationChange: true });
  envTut0.advanceTime(250, 20);
  assert.equal(envTut0.QA.isTutorialIntroPaused(), true, 'Tutorial Step 0 intro pause must remain active');
  assert.equal(envTut0.QA.getState().simSpeed, 0, 'Tutorial Step 0 must remain paused until player taps Let\'s Go');

  // D) Decision modal active while running at 2x
  const envDec = createOrientationSandbox({ innerWidth: 932, innerHeight: 430 });
  await envDec.boot(true);
  envDec.QA.confirmTutorialIntro();
  envDec.QA.getState().tutorialDone = true;
  envDec.QA.getState().tutorialStep = 99;
  envDec.QA.activePark().pendingMonthlySummary = {
    monthNumber: 1, startDay: 1, endDay: 30, overallSentiment: 'Happy', sentimentScore: 85,
    averageRating: '4.2', totalGuestsServed: 120, totalRevenue: 950, netProfit: 450,
    topPraise: [], recurringComplaints: [], focusRecommendation: 'Expand park!'
  };
  envDec.QA.PauseManager.requestSpeed(2);
  envDec.QA.pauseForDecisionModal('monthlySummary');
  assert.equal(envDec.QA.getState().simSpeed, 0);
  envDec.setViewport(430, 932, { orientationChange: true });
  envDec.setViewport(932, 430, { orientationChange: true });
  envDec.advanceTime(250, 20);
  assert.equal(envDec.QA.getState().simSpeed, 0, 'Decision modal must keep simulation paused after returning to landscape');
  envDec.QA.resumeFromDecisionModal();
  assert.equal(envDec.QA.getState().simSpeed, 2, 'Resuming decision modal must restore 2x speed');
});

// =========================================================================
// M6. Portrait on Application Launch (Immediate Even on Launch Splash!)
// =========================================================================
test('M6. Launching in portrait shows rotate warning immediately even over launch splash and stays paused until rotated to landscape', async () => {
  const env = createOrientationSandbox({ innerWidth: 390, innerHeight: 844, overrideMinDurationMs: 6000 });
  await env.boot(false); // Frame 0 while splash is active!

  const st = env.QA.getState();
  const overlay = env.document.getElementById('portrait-rotate-overlay');
  assert.equal(env.LoadingScreen.isActive(), true, 'Splash is active during boot');
  assert.equal(st.isPortraitBlocked, true, 'Portrait guard must activate immediately on Frame 0 even on launch splash');
  assert.equal(overlay.classList.contains('hidden'), false, 'Rotate warning must be visible immediately on launch in portrait');
  assert.equal(st.simSpeed, 0);

  // Let boot splash finish while STILL in portrait
  env.advanceTime(6600, 20);
  assert.equal(st.isBootLoading, false);
  assert.equal(st.isPortraitBlocked, true);
  assert.equal(st.simSpeed, 0);
  assert.equal(st.elapsedSec, 0, 'Simulation must not advance a single ms while launched in portrait');

  // Rotate to landscape -> stabilizes, renders crisp landscape canvas, hides overlay
  env.setViewport(844, 390, { orientationChange: true });
  env.advanceTime(250, 20);
  assert.equal(st.isPortraitBlocked, false);
  assert.equal(overlay.classList.contains('hidden'), true);
  const glCanvas = env.document.getElementById('park-gl-canvas');
  assert.equal(glCanvas.width, 844 * 2, 'Canvas backing width must sync to landscape dimensions on resume');
  assert.equal(glCanvas.height, 390 * 2, 'Canvas backing height must sync to landscape dimensions on resume');
});

// =========================================================================
// M7. Rapid Repeated Rotations, Stabilization Gate, Zero Visual Jump & Save Safety
// =========================================================================
test('M7. Rapid L->P->L->P->L rotations stabilize cleanly with no canvas portrait jump, no dt spike, and intact save system', async () => {
  const env = createOrientationSandbox({ innerWidth: 932, innerHeight: 430, dpr: 2 });
  await env.boot(true);
  env.QA.confirmTutorialIntro();
  env.QA.PauseManager.requestSpeed(2);
  env.advanceTime(200, 20);

  const st = env.QA.getState();
  const glCanvas = env.document.getElementById('park-gl-canvas');
  assert.equal(glCanvas.width, 932 * 2);
  assert.equal(glCanvas.height, 430 * 2);

  // Rotate to portrait -> canvas buffers MUST NOT jump to portrait size (430*2 x 932*2)
  env.setViewport(430, 932, { orientationChange: true });
  env.advanceTime(120, 20);
  assert.equal(glCanvas.width, 932 * 2, 'Canvas must NOT resize to portrait dimensions while blocked');
  assert.equal(glCanvas.height, 430 * 2, 'Canvas must NOT resize to portrait dimensions while blocked');

  // Portrait while saving -> save succeeds with schema v2 & full integrity
  const savedOk = env.QA.saveState(true, { force: true });
  assert.ok(savedOk !== false);
  const rawSave = env.storageMap.get(env.SaveCore.SAVE_KEY);
  assert.ok(rawSave && rawSave.length > 50, 'Save must write cleanly while in portrait');
  const parsed = JSON.parse(rawSave);
  assert.equal(parsed.schemaVersion, 2, 'Save schema version must remain v2');

  // Rapid oscillation: brief landscape (40ms) -> back to portrait -> new landscape (1024x600)
  env.setViewport(932, 430, { orientationChange: true });
  env.advanceTime(40, 20); // Still inside 160ms stabilization window
  assert.equal(st.isPortraitBlocked, true, 'Brief 40ms landscape blip must NOT dismiss overlay prematurely');
  assert.equal(st.simSpeed, 0);

  env.setViewport(430, 932, { orientationChange: true });
  env.advanceTime(60, 20);
  assert.equal(st.isPortraitBlocked, true);
  assert.equal(st.prePortraitSpeed, 2, 'Rapid oscillation must preserve original prePortraitSpeed=2');

  // Spend 12 seconds paused in portrait, then settle on a new landscape resolution (1024x600)
  env.advanceTime(12000, 100);
  const elapsedBeforeResume = st.elapsedSec;
  env.setViewport(1024, 600, { orientationChange: true });
  env.advanceTime(220, 20);

  assert.equal(st.isPortraitBlocked, false);
  assert.equal(st.simSpeed, 2, 'Exact 2x speed must be restored after rapid repeated rotations');
  assert.equal(glCanvas.width, 1024 * 2, 'Canvas must resize cleanly to settled landscape 1024x600');
  assert.equal(glCanvas.height, 600 * 2);

  // Verify zero huge dt spike on the very first frames after 12s pause
  const elapsedAfterResume = st.elapsedSec;
  assert.ok((elapsedAfterResume - elapsedBeforeResume) < 0.5,
    `No huge dt spike after 12s portrait pause (elapsed delta=${(elapsedAfterResume - elapsedBeforeResume).toFixed(3)}s)`);
});

// =========================================================================
// M8. Cold Launch Delayed Viewport Update (Grace Window + Persistent-Portrait Enforcement)
// =========================================================================
test('M8. Cold launch with delayed landscape viewport update avoids false portrait block, while persistent portrait enforces block after grace expiry', async () => {
  // Positive case: iOS standalone cold launch starts with 430x932 while screen.orientation is landscape-primary,
  // then WebKit delivers settled 932x430 at 80ms (inside 220ms grace window).
  const envSettle = createOrientationSandbox({
    innerWidth: 430,
    innerHeight: 932,
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'landscape-primary',
    overrideMinDurationMs: 6000
  });
  await envSettle.boot(false);

  const stSettle = envSettle.QA.getState();
  const overlaySettle = envSettle.document.getElementById('portrait-rotate-overlay');
  assert.equal(stSettle.isPortraitBlocked, false, 'Stale portrait cold-launch frame must be deferred while hardware orientation is landscape');
  assert.equal(overlaySettle.classList.contains('hidden'), true, 'Overlay must stay hidden during cold-launch grace window');
  assert.equal(envSettle.document.documentElement.classList.contains('vp-landscape'), true);

  // At 80ms, settled landscape viewport arrives
  envSettle.advanceTime(80, 20);
  envSettle.setViewport(932, 430, { orientationType: 'landscape-primary' });
  assert.equal(stSettle.isPortraitBlocked, false);
  assert.equal(overlaySettle.classList.contains('hidden'), true);
  assert.equal(envSettle.cssVars.get('--vp-w'), '932px');
  assert.equal(envSettle.cssVars.get('--vp-h'), '430px');

  // Finish splash and confirm gameplay runs cleanly without ever being blocked
  envSettle.advanceTime(6600, 20);
  assert.equal(stSettle.isBootLoading, false);
  assert.equal(stSettle.isPortraitBlocked, false);
  assert.equal(overlaySettle.classList.contains('hidden'), true);

  // Negative case: Portrait dimensions (430x932) persist past the 220ms grace window despite landscape hint -> MUST enforce portrait block
  const envPersist = createOrientationSandbox({
    innerWidth: 430,
    innerHeight: 932,
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'landscape-primary',
    overrideMinDurationMs: 6000
  });
  await envPersist.boot(false);
  assert.equal(envPersist.QA.getState().isPortraitBlocked, false, 'Initially deferred at t=0 inside grace window');

  // Advance past 260ms settle timer without delivering landscape dimensions
  envPersist.advanceTime(280, 20);
  assert.equal(envPersist.QA.getState().isPortraitBlocked, true, 'Persistent portrait viewport past grace window MUST enforce mandatory portrait block');
  assert.equal(envPersist.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), false);
  assert.equal(envPersist.document.documentElement.classList.contains('vp-portrait'), true);
  assert.equal(envPersist.document.documentElement.classList.contains('vp-landscape'), false);
  assert.equal(envPersist.QA.getState().simSpeed, 0);
});

// =========================================================================
// M9. Background Resume Stale Portrait Frame vs Genuine Portrait Resume
// =========================================================================
test('M9. Background resume suppresses transient stale portrait frame without flicker, pause, or dt spike, while genuine portrait blocks immediately', async () => {
  // Case A: Landscape game running at 2x backgrounds for 5s and resumes with a transient 60ms stale portrait frame
  const env = createOrientationSandbox({ innerWidth: 932, innerHeight: 430, orientationType: 'landscape-primary' });
  await env.boot(true);
  env.QA.confirmTutorialIntro();
  env.QA.PauseManager.requestSpeed(2);
  env.advanceTime(400, 20);

  const st = env.QA.getState();
  const overlay = env.document.getElementById('portrait-rotate-overlay');
  const elapsedBeforeBg = st.elapsedSec;
  assert.ok(elapsedBeforeBg > 0);

  env.dispatchVisibility(true);
  env.advanceTime(5000, 100);
  assert.equal(st.elapsedSec, elapsedBeforeBg, 'Simulation must not advance while app is backgrounded');

  // Inject transient stale portrait measurements right before foreground resume while hardware orientation is landscape
  env.setViewport(430, 932, { vvW: 430, vvH: 932, orientationType: 'landscape-primary', skipEvents: true });
  env.dispatchVisibility(false); // Fires both visibilitychange and pageshow back-to-back

  assert.equal(st.isPortraitBlocked, false, 'Transient stale portrait frame on landscape resume must not trigger portrait block');
  assert.equal(overlay.classList.contains('hidden'), true, 'Overlay must not flicker on transient stale portrait resume');
  assert.equal(env.document.documentElement.classList.contains('vp-landscape'), true);
  assert.equal(st.simSpeed, 2, 'Exact 2x speed must remain uninterrupted across transient stale frame');
  assert.equal(env.cssVars.get('--vp-w'), '932px', 'Deferred stale portrait frame must not overwrite valid landscape --vp-w');

  // Settled landscape arrives 60ms later
  env.advanceTime(60, 20);
  env.setViewport(932, 430, { orientationType: 'landscape-primary' });
  env.advanceTime(40, 20);
  assert.equal(st.isPortraitBlocked, false);
  assert.equal(overlay.classList.contains('hidden'), true);
  assert.equal(st.simSpeed, 2);
  assert.ok((st.elapsedSec - elapsedBeforeBg) < 0.6,
    `No dt spike after 5s background resume (elapsed delta=${(st.elapsedSec - elapsedBeforeBg).toFixed(3)}s)`);

  // Case B: Genuine portrait on background resume (orientationType = 'portrait-primary') blocks immediately with zero grace delay
  env.dispatchVisibility(true);
  env.advanceTime(1000, 100);
  env.setViewport(430, 932, { vvW: 430, vvH: 932, orientationType: 'portrait-primary', skipEvents: true });
  env.dispatchVisibility(false);

  assert.equal(st.isPortraitBlocked, true, 'Genuine portrait on foreground resume must block immediately');
  assert.equal(overlay.classList.contains('hidden'), false);
  assert.equal(env.document.documentElement.classList.contains('vp-portrait'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-landscape'), false);
  assert.equal(st.simSpeed, 0);
  assert.equal(st.prePortraitSpeed, 2);
});

// =========================================================================
// M10. Rotation Directions With Conflicting visualViewport Lag & Stabilization Ownership
// =========================================================================
test('M10. L->P and P->L rotations with conflicting visualViewport lag keep vp-portrait during 160ms stabilization and restore exact prior speed', async () => {
  const env = createOrientationSandbox({ innerWidth: 932, innerHeight: 430, orientationType: 'landscape-primary' });
  await env.boot(true);
  env.QA.confirmTutorialIntro();

  const st = env.QA.getState();
  const overlay = env.document.getElementById('portrait-rotate-overlay');
  const rootCls = env.document.documentElement.classList;

  for (const priorSpeed of [3, 0]) {
    env.QA.PauseManager.requestSpeed(priorSpeed);
    assert.equal(st.simSpeed, priorSpeed);

    // 1) L -> P where visualViewport lags in landscape (932x430) while innerWidth/height (430x932) + portrait-primary are portrait
    env.setViewport(430, 932, {
      vvW: 932,
      vvH: 430,
      orientationType: 'portrait-primary',
      orientationChange: true
    });
    assert.equal(st.isPortraitBlocked, true, 'L->P with lagging landscape visualViewport must still block immediately');
    assert.equal(overlay.classList.contains('hidden'), false);
    assert.equal(rootCls.contains('vp-portrait'), true);
    assert.equal(rootCls.contains('vp-landscape'), false);
    assert.equal(st.simSpeed, 0);
    assert.equal(st.prePortraitSpeed, priorSpeed);

    // 2) P -> L where innerWidth/height lag in portrait (430x932) and matchMedia is stale portrait,
    // while visualViewport (932x430) + landscape-primary are already landscape.
    env.setViewport(430, 932, {
      vvW: 932,
      vvH: 430,
      orientationType: 'landscape-primary',
      stalePortraitMatchMedia: true,
      orientationChange: true
    });

    // Mid-stabilization (60ms and 120ms): MUST keep vp-portrait and overlay visible until 160ms settles!
    env.advanceTime(60, 20);
    assert.equal(st.isPortraitBlocked, true, 'Must remain portrait-blocked at 60ms inside stabilization window');
    assert.equal(st.orientationStabilizing, true);
    assert.equal(overlay.classList.contains('hidden'), false);
    assert.equal(rootCls.contains('vp-portrait'), true, 'html.vp-portrait must remain set during 160ms stabilization window');
    assert.equal(rootCls.contains('vp-landscape'), false, 'html.vp-landscape must NOT be set prematurely during stabilization');
    assert.equal(st.simSpeed, 0);

    env.advanceTime(60, 20); // 120ms total
    assert.equal(st.isPortraitBlocked, true, 'Must remain portrait-blocked at 120ms inside stabilization window');
    assert.equal(rootCls.contains('vp-landscape'), false);

    // After 160ms stabilization completes: overlay dismisses, html.vp-landscape takes over, exact speed restored
    env.advanceTime(100, 20); // 220ms total
    assert.equal(st.isPortraitBlocked, false, 'P->L with lagging innerWidth must resume cleanly after stabilization');
    assert.equal(st.orientationStabilizing, false);
    assert.equal(overlay.classList.contains('hidden'), true);
    assert.equal(rootCls.contains('vp-landscape'), true, 'html.vp-landscape must be set once stabilized resume completes');
    assert.equal(rootCls.contains('vp-portrait'), false);
    assert.equal(st.simSpeed, priorSpeed, `Stabilized P->L resume must restore exact speed ${priorSpeed}x`);
  }
});

