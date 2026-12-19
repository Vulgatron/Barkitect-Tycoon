import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
const rootHtml = fs.readFileSync('index.html', 'utf8');
const cssSrc = fs.readFileSync('docs/styles.css', 'utf8');
const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const loadingSrc = fs.readFileSync('docs/loading_screen.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

// Extract the actual inline early-viewport-bootstrap script from docs/index.html
function extractInlineBootstrap(html) {
  const m = /<script id="early-viewport-bootstrap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m && m[1], 'Missing #early-viewport-bootstrap inline script');
  return m[1];
}

const earlyBootstrapSrc = extractInlineBootstrap(docsHtml);

const qaHookSnippet = `
  B.__DUO_QA__ = {
    getState: () => state,
    activePark,
    saveState,
    getBootMeta: () => ({ bootStarted, bootCompleted })
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__DUO_QA__'), 'Failed to attach __DUO_QA__ hook');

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
    save() {}, restore() {}, scale() {}, clearRect() {}, fillRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    ellipse() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {}
  };
}

function createIphoneDuoSandbox(opts = {}) {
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
  const storageMap = new Map(Object.entries(opts.initialStorage || {}));
  const cssVars = new Map();
  const elementsById = new Map();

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
    'badge-guests', 'toast-banner', 'modal-backdrop'
  ]) {
    const cls = ['loading-error-panel', 'portrait-rotate-overlay', 'toast-banner', 'modal-backdrop'].includes(id) ? ['hidden'] : [];
    makeEl(id.includes('canvas') ? 'canvas' : 'div', id, cls);
  }

  const docEl = {
    clientWidth: opts.clientWidth ?? opts.innerWidth ?? 1180,
    clientHeight: opts.clientHeight ?? opts.innerHeight ?? 820,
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
    width: opts.vvWidth ?? opts.innerWidth ?? 1180,
    height: opts.vvHeight ?? opts.innerHeight ?? 820,
    scale: opts.vvScale ?? 1,
    addEventListener(ev, fn) {
      if (!vvListeners.has(ev)) vvListeners.set(ev, []);
      vvListeners.get(ev).push(fn);
    }
  };

  let screenOrientationType = 'orientationType' in opts
    ? opts.orientationType
    : ((opts.vvWidth ?? opts.innerWidth ?? 1180) <= (opts.vvHeight ?? opts.innerHeight ?? 820) ? 'portrait-primary' : 'landscape-primary');
  let stalePortraitMatchMedia = 'stalePortraitMatchMedia' in opts ? opts.stalePortraitMatchMedia : null;

  const windowObj = {
    innerWidth: opts.innerWidth ?? 1180,
    innerHeight: opts.innerHeight ?? 820,
    orientation: opts.windowOrientation,
    devicePixelRatio: opts.dpr ?? 3,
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
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
      standalone: true,
      maxTouchPoints: 5,
      vibrate() {}
    },
    screen: {
      orientation: {
        get type() { return screenOrientationType === null ? undefined : screenOrientationType; },
        lock() { return Promise.resolve(); },
        addEventListener(ev, fn) {
          if (!oriListeners.has(ev)) oriListeners.set(ev, []);
          oriListeners.get(ev).push(fn);
        }
      }
    },
    matchMedia(q) {
      return {
        media: q,
        get matches() {
          if (q === '(orientation: portrait)' || q === '(max-aspect-ratio: 1/1)') {
            if (stalePortraitMatchMedia !== null) return !!stalePortraitMatchMedia;
            return windowObj.innerWidth <= windowObj.innerHeight;
          }
          if (q === '(pointer: coarse)' || q === '(hover: none)' || q === '(display-mode: standalone)') {
            return true;
          }
          return false;
        },
        addEventListener() {}
      };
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
    console: { log() {}, warn() {}, error() {} },
    Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise, parseInt, parseFloat, isNaN, isFinite
  });

  // 1. Run early inline viewport bootstrap FIRST (before any game scripts load, exact browser order)
  vm.runInContext(earlyBootstrapSrc, sandbox, { filename: 'early-viewport-bootstrap' });
  const earlyVpAfterBootstrap = {
    w: cssVars.get('--vp-w'),
    h: cssVars.get('--vp-h'),
    hasVpLandscape: docEl.classList.contains('vp-landscape'),
    hasVpPortrait: docEl.classList.contains('vp-portrait')
  };

  // 2. Load game scripts
  vm.runInContext(navSrc, sandbox);
  vm.runInContext(saveSrc, sandbox);
  vm.runInContext(staffSrc, sandbox);
  vm.runInContext(rotSrc, sandbox);
  vm.runInContext(renderSrc, sandbox);
  vm.runInContext(loadingSrc, sandbox);
  windowObj.Barkitect.__BOOT_TEST_HOOKS__ = Object.assign({ nowFn: () => virtualNow }, opts.bootHooks || {});
  vm.runInContext(gameSrc, sandbox);

  function flushMicrotasks() {
    return new Promise((resolve) => setImmediate(resolve));
  }

  function advanceTime(ms) {
    const target = virtualNow + ms;
    const step = 40;
    while (virtualNow < target) {
      virtualNow = Math.min(target, virtualNow + step);
      for (const [id, entry] of Array.from(timeouts.entries())) {
        if (entry.at <= virtualNow) {
          timeouts.delete(id);
          entry.fn();
        }
      }
      for (const [id, entry] of Array.from(intervals.entries())) {
        if (!intervals.has(id)) continue;
        if (entry.nextAt <= virtualNow) {
          entry.nextAt += entry.every;
          entry.fn();
        }
      }
      const pendingRafs = Array.from(rafs.entries());
      rafs.clear();
      for (const [, cb] of pendingRafs) cb(virtualNow);
    }
  }

  function setViewport(w, h, extra = {}) {
    windowObj.innerWidth = w;
    windowObj.innerHeight = h;
    docEl.clientWidth = extra.clientWidth ?? w;
    docEl.clientHeight = extra.clientHeight ?? h;
    visualViewport.width = extra.vvWidth ?? w;
    visualViewport.height = extra.vvHeight ?? h;
    visualViewport.scale = extra.vvScale ?? 1;
    if ('orientationType' in extra) {
      screenOrientationType = extra.orientationType;
    } else if (screenOrientationType !== null) {
      const effW = extra.vvWidth ?? w;
      const effH = extra.vvHeight ?? h;
      screenOrientationType = effW <= effH ? 'portrait-primary' : 'landscape-primary';
    }
    if ('windowOrientation' in extra) {
      windowObj.orientation = extra.windowOrientation;
    }
    if ('stalePortraitMatchMedia' in extra) {
      stalePortraitMatchMedia = extra.stalePortraitMatchMedia;
    }
    for (const fn of (vvListeners.get('resize') || []).slice()) fn({ type: 'resize' });
    for (const fn of (winListeners.get('resize') || []).slice()) fn({ type: 'resize' });
    if (extra.orientationChange) {
      for (const fn of (winListeners.get('orientationchange') || []).slice()) fn({ type: 'orientationchange' });
      for (const fn of (oriListeners.get('change') || []).slice()) fn({ type: 'change' });
    }
  }

  async function boot() {
    for (const fn of (winListeners.get('DOMContentLoaded') || []).slice()) fn();
    await flushMicrotasks();
  }

  return {
    window: windowObj,
    document: documentObj,
    cssVars,
    earlyVpAfterBootstrap,
    QA: windowObj.Barkitect.__DUO_QA__,
    LoadingScreen: windowObj.Barkitect.LoadingScreen,
    boot,
    advanceTime,
    setViewport,
    dispatchVisibility(hidden) {
      documentObj.hidden = hidden;
      for (const fn of (docListeners.get('visibilitychange') || []).slice()) fn({ type: 'visibilitychange' });
      if (!hidden) {
        for (const fn of (winListeners.get('pageshow') || []).slice()) fn({ type: 'pageshow', persisted: true });
      }
    }
  };
}

test('ID1. HTML viewport unlocks iOS standalone scale, paints #0B1F16 immediately, and preserves BARKITECT-only splash branding', () => {
  for (const [name, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    const vpMatch = /<meta\s+name="viewport"\s+content="([^"]+)"/i.exec(html);
    assert.ok(vpMatch, `${name} missing viewport meta tag`);
    const vpContent = vpMatch[1];
    assert.ok(vpContent.includes('width=device-width'), `${name} missing width=device-width`);
    assert.ok(vpContent.includes('viewport-fit=cover'), `${name} missing viewport-fit=cover`);
    assert.ok(!vpContent.includes('maximum-scale=1'), `${name} must not lock maximum-scale=1.0 (traps iOS standalone unfold width)`);
    assert.ok(!vpContent.includes('minimum-scale=1'), `${name} must not lock minimum-scale=1.0 (traps iOS standalone unfold width)`);

    // Initial dark-green pre-paint backdrop (eliminates black flash)
    assert.ok(html.includes('id="critical-launch-css"'), `${name} missing inline critical launch CSS`);
    assert.ok(html.includes('background-color: #0b1f16'), `${name} critical CSS must paint #0b1f16 dark green immediately`);
    assert.ok(html.includes('rel="apple-touch-startup-image"'), `${name} missing iOS standalone dark-green startup image`);
    assert.ok(html.includes('id="early-viewport-bootstrap"'), `${name} missing early viewport bootstrap script`);
    assert.ok(html.includes('<title>Barkitect Tycoon</title>'), `${name} must preserve Barkitect Tycoon in-game title`);

    // Splash branding strictly BARKITECT only (never TYCOON)
    const splashIdx = html.indexOf('id="launch-loading-screen"');
    assert.ok(splashIdx > 0);
    assert.ok(!/Tycoon/i.test(html.slice(splashIdx)), `${name} splash screen must display BARKITECT only`);

    // Root orientation class CSS guard prevents stale media queries from overriding verified landscape
    assert.ok(html.includes('html.vp-landscape .portrait-rotate-overlay { display: none !important; }'),
      `${name} missing html.vp-landscape overlay override guard`);
    assert.ok(html.includes('html:not(.vp-landscape) .portrait-rotate-overlay { display: flex !important; }'),
      `${name} missing html:not(.vp-landscape) scoped portrait media query guard`);
  }
  assert.equal(extractInlineBootstrap(docsHtml), extractInlineBootstrap(rootHtml),
    'docs/index.html and index.html must keep identical #early-viewport-bootstrap scripts');
  assert.match(cssSrc, /html\.vp-landscape\s+\.portrait-rotate-overlay\s*\{\s*display:\s*none\s*!important;\s*\}/,
    'docs/styles.css missing html.vp-landscape overlay override guard');
  assert.match(cssSrc, /html:not\(\.vp-landscape\)\s+\.portrait-rotate-overlay\s*\{\s*display:\s*flex\s*!important;\s*\}/,
    'docs/styles.css missing html:not(.vp-landscape) scoped portrait media query guard');
});

test('ID2. CSS removes fixed-body iOS trap and scales splash proportionally with safe-area padding across unfolded & closed displays', () => {
  const bodyBlock = /body\s*\{([^}]+)\}/.exec(cssSrc);
  assert.ok(bodyBlock, 'Missing body rule in styles.css');
  assert.ok(!/position\s*:\s*fixed/.test(bodyBlock[1]), 'body must not use position: fixed (traps iOS standalone viewport width on unfold)');

  const splashBlock = /\.launch-loading-screen\s*\{([^}]+)\}/.exec(cssSrc);
  assert.ok(splashBlock, 'Missing .launch-loading-screen rule');
  assert.ok(splashBlock[1].includes('width: var(--vp-w, 100%)'), 'Splash overlay must track live --vp-w');
  assert.ok(splashBlock[1].includes('min-width: 100%'), 'Splash overlay must never render narrower than 100% of active viewport');
  assert.ok(splashBlock[1].includes('var(--safe-left)') && splashBlock[1].includes('var(--safe-right)'), 'Splash overlay must respect horizontal safe areas');

  const svgBlock = /\.loading-scene-svg\s*\{([^}]+)\}/.exec(cssSrc);
  assert.ok(svgBlock, 'Missing .loading-scene-svg rule');
  assert.ok(svgBlock[1].includes('aspect-ratio: 920 / 315'), 'Splash SVG must preserve natural 920:315 aspect ratio without stretching');
  assert.ok(!svgBlock[1].includes('305px'), 'Splash SVG must not be artificially capped at 305px on unfolded displays');
  assert.ok(cssSrc.includes('@media (min-width: 700px) and (min-height: 580px)'), 'Missing unfolded inner-display responsive rule');
  assert.ok(cssSrc.includes('@media (max-height: 440px)'), 'Missing compact landscape mobile rule');
});

test('ID3. iPhone Duo unfolded inner display (landscape, near-square, and iOS standalone desync) fills full viewport from Frame 0', async () => {
  // Case A: Unfolded inner landscape (e.g. 1180x820)
  const envLand = createIphoneDuoSandbox({ innerWidth: 1180, innerHeight: 820, bootHooks: { overrideMinDurationMs: 2600 } });
  assert.equal(envLand.earlyVpAfterBootstrap.w, '1180px', 'Early bootstrap must set full unfolded width before game.js loads');
  assert.equal(envLand.earlyVpAfterBootstrap.h, '820px', 'Early bootstrap must set full unfolded height before game.js loads');
  await envLand.boot();
  assert.equal(envLand.QA.getState()._vpW, 1180);
  assert.equal(envLand.QA.getState()._vpH, 820);
  assert.equal(envLand.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);

  // Case B: Unfolded near-square inner display in landscape (860x780) fills full viewport cleanly;
  // unfolded foldable held vertically (780x860, width <= height) enforces the mandatory rotate warning.
  const envSquareLand = createIphoneDuoSandbox({ innerWidth: 860, innerHeight: 780, bootHooks: { overrideMinDurationMs: 2600 } });
  await envSquareLand.boot();
  assert.equal(envSquareLand.cssVars.get('--vp-w'), '860px');
  assert.equal(envSquareLand.cssVars.get('--vp-h'), '780px');
  assert.equal(envSquareLand.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true, 'Unfolded near-square landscape inner screen must render without portrait block');
  assert.equal(envSquareLand.QA.getState().isPortraitBlocked, false);

  const envSquarePort = createIphoneDuoSandbox({ innerWidth: 780, innerHeight: 860, bootHooks: { overrideMinDurationMs: 2600 } });
  await envSquarePort.boot();
  assert.equal(envSquarePort.cssVars.get('--vp-w'), '780px');
  assert.equal(envSquarePort.cssVars.get('--vp-h'), '860px');
  assert.equal(envSquarePort.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), false, 'Unfolded foldable held vertically (width <= height) must enforce mandatory rotate warning');
  assert.equal(envSquarePort.QA.getState().isPortraitBlocked, true);

  // Case C: iOS standalone unfold launch where innerWidth briefly lags at 430 while visualViewport is already 1024
  const envDesync = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 820,
    clientWidth: 430,
    clientHeight: 820,
    vvWidth: 1024,
    vvHeight: 820,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(envDesync.earlyVpAfterBootstrap.w, '1024px', 'Early bootstrap must recover full unfolded visualViewport width instead of locking to 430px');
  await envDesync.boot();
  assert.equal(envDesync.QA.getState()._vpW, 1024);
});

test('ID4. Live folding & unfolding during splash and gameplay expands and shrinks cleanly, with strict portrait guard and stabilized landscape return', async () => {
  const env = createIphoneDuoSandbox({ innerWidth: 1180, innerHeight: 820, dpr: 3, bootHooks: { overrideMinDurationMs: 6000 } });
  await env.boot();
  assert.equal(env.LoadingScreen.isActive(), true);
  assert.equal(env.cssVars.get('--vp-w'), '1180px');

  // Fold mid-splash -> closed outer display in landscape (844x390): MUST shrink cleanly (not stay stuck at 1180px!)
  env.setViewport(844, 390, { orientationChange: true });
  assert.equal(env.cssVars.get('--vp-w'), '844px', 'Folding to outer landscape must shrink --vp-w cleanly');
  assert.equal(env.cssVars.get('--vp-h'), '390px', 'Folding to outer landscape must shrink --vp-h cleanly');
  assert.equal(env.QA.getState()._vpW, 844);
  assert.equal(env.QA.getState()._vpH, 390);
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);

  // Rotate closed outer display to tall narrow portrait (390x844) -> Rotate-to-Landscape prompt engages immediately
  env.setViewport(390, 844, { orientationChange: true });
  assert.equal(env.cssVars.get('--vp-w'), '390px');
  assert.equal(env.cssVars.get('--vp-h'), '844px');
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), false, 'Tall narrow outer portrait phone must show Rotate-to-Landscape guard');
  assert.equal(env.QA.getState().isPortraitBlocked, true);

  // Unfold into inner near-square landscape display (880x820) -> stabilizes then clears guard and expands cleanly
  env.setViewport(880, 820, { orientationChange: true });
  env.advanceTime(250);
  assert.equal(env.cssVars.get('--vp-w'), '880px');
  assert.equal(env.cssVars.get('--vp-h'), '820px');
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true, 'Unfolding to inner landscape screen must dismiss portrait guard after stabilization');
  assert.equal(env.QA.getState().isPortraitBlocked, false);

  // Finish splash and confirm active gameplay canvases scale to unfolded inner landscape (1180x820 @ capped 2x DPR)
  env.setViewport(1180, 820, { orientationChange: true });
  env.advanceTime(6500);
  assert.equal(env.LoadingScreen.isActive(), false);
  const glCanvas = env.document.getElementById('park-gl-canvas');
  assert.equal(glCanvas.width, 2360, '3D canvas backing width must match unfolded 1180 * 2x capped DPR');
  assert.equal(glCanvas.height, 1640, '3D canvas backing height must match unfolded 820 * 2x capped DPR');

  // Background & resume must refresh viewport without replaying splash screen
  env.dispatchVisibility(true);
  env.advanceTime(800);
  env.setViewport(844, 390);
  env.dispatchVisibility(false);
  env.advanceTime(200);
  assert.equal(env.LoadingScreen.isActive(), false, 'Returning from background must never replay splash screen');
  assert.equal(env.cssVars.get('--vp-w'), '844px', 'Returning from background in folded state must sync viewport cleanly');
});

test('ID5. Progress bar paces smoothly without jumping to 68% on fast init, stays honest on slow init, and keeps dog/letter animation intact', async () => {
  // Fast init case (completes in <20ms inside a 7000ms launch window)
  const envFast = createIphoneDuoSandbox({ innerWidth: 1180, innerHeight: 820, bootHooks: { overrideMinDurationMs: 7000 } });
  await envFast.boot();

  // Immediately after fast init finishes (~0ms elapsed), progress MUST NOT jump to 68%
  const earlyDiag = envFast.LoadingScreen.getDiagnostics();
  assert.equal(earlyDiag.initComplete, true);
  assert.ok(earlyDiag.lastProgressPct <= 15, `Progress must not jump abruptly after fast init (got ${earlyDiag.lastProgressPct}%)`);

  // Sample progress across the 7000ms launch window: strictly monotonic and smoothly paced
  const samples = [earlyDiag.lastProgressPct];
  for (const step of [700, 1400, 1400, 1400, 1400]) {
    envFast.advanceTime(step);
    const snap = envFast.LoadingScreen.getDiagnostics();
    samples.push(snap.lastProgressPct);
  }
  for (let i = 1; i < samples.length; i++) {
    assert.ok(samples[i] >= samples[i - 1], `Progress must never move backward (${samples.join(' -> ')})`);
  }
  assert.ok(samples[1] >= 12 && samples[1] <= 38, `At 700ms/7000ms expected smooth early progress, got ${samples[1]}%`);
  assert.ok(samples[3] >= 48 && samples[3] <= 84, `At 3500ms/7000ms expected mid-range progress, got ${samples[3]}%`);
  assert.ok(samples[samples.length - 1] < 100, `At 6300ms/7000ms must still be <100%, got ${samples[samples.length - 1]}%`);

  // Complete remaining window + fade out
  envFast.advanceTime(1300);
  const done = envFast.LoadingScreen.getDiagnostics();
  assert.equal(done.active, false);
  assert.equal(done.lastProgressPct, 100);
  assert.equal(done.animState.placedTitle, 'BARKITECT');

  // Slow init case: holds honestly <= 92% past minDurationMs until init resolves
  let finishInit = null;
  const envSlow = createIphoneDuoSandbox({
    innerWidth: 1180,
    innerHeight: 820,
    bootHooks: {
      overrideMinDurationMs: 6200,
      deferInitComplete(resolve) { finishInit = resolve; }
    }
  });
  await envSlow.boot();
  envSlow.advanceTime(7500);
  const stalled = envSlow.LoadingScreen.getDiagnostics();
  assert.equal(stalled.active, true);
  assert.ok(stalled.lastProgressPct <= 92, `Slow init must stay <= 92% until ready (got ${stalled.lastProgressPct}%)`);
  finishInit();
  envSlow.advanceTime(500);
  assert.equal(envSlow.LoadingScreen.isActive(), false);
  assert.equal(envSlow.LoadingScreen.getDiagnostics().lastProgressPct, 100);
});

test('ID6. iOS standalone landscape cold launch with stale portrait innerWidth resolves to live landscape visualViewport', async () => {
  // Primary path: screen.orientation.type = 'landscape-primary'
  const env = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 932,
    clientWidth: 430,
    clientHeight: 932,
    vvWidth: 932,
    vvHeight: 430,
    orientationType: 'landscape-primary',
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(env.earlyVpAfterBootstrap.w, '932px', 'Early bootstrap must prefer live landscape visualViewport over stale portrait innerWidth');
  assert.equal(env.earlyVpAfterBootstrap.h, '430px');
  assert.equal(env.earlyVpAfterBootstrap.hasVpLandscape, true, 'Early bootstrap must mark html.vp-landscape immediately');
  assert.equal(env.earlyVpAfterBootstrap.hasVpPortrait, false);

  await env.boot();
  assert.equal(env.window.BarkitectViewport.getOrientationClassOwner(), 'runtime', 'Runtime must claim orientation-class ownership in start()');
  assert.equal(env.QA.getState()._vpW, 932);
  assert.equal(env.QA.getState()._vpH, 430);
  assert.equal(env.QA.getState().isPortraitBlocked, false, 'Landscape cold launch must not trigger portrait block');
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-landscape'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-portrait'), false);

  // Legacy iOS WebKit fallback path: screen.orientation.type unavailable, window.orientation === 90
  const envLegacy = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 932,
    clientWidth: 430,
    clientHeight: 932,
    vvWidth: 932,
    vvHeight: 430,
    orientationType: null,
    windowOrientation: 90,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(envLegacy.earlyVpAfterBootstrap.w, '932px', 'Legacy window.orientation=90 fallback must resolve landscape conflict');
  assert.equal(envLegacy.earlyVpAfterBootstrap.h, '430px');
  await envLegacy.boot();
  assert.equal(envLegacy.QA.getState().isPortraitBlocked, false);
  assert.equal(envLegacy.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);
  assert.equal(envLegacy.document.documentElement.classList.contains('vp-landscape'), true);
});

test('ID7. Stale portrait layout viewport (430x820) and portrait matchMedia never falsely block live landscape visualViewport (1024x820)', async () => {
  const env = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 820,
    clientWidth: 430,
    clientHeight: 820,
    vvWidth: 1024,
    vvHeight: 820,
    orientationType: 'landscape-primary',
    stalePortraitMatchMedia: true,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(env.earlyVpAfterBootstrap.w, '1024px', 'Early bootstrap must resolve viewport width to 1024px');
  assert.equal(env.earlyVpAfterBootstrap.h, '820px', 'Early bootstrap must resolve viewport height to 820px');
  assert.equal(env.earlyVpAfterBootstrap.hasVpLandscape, true, 'Early bootstrap must set html.vp-landscape immediately');
  assert.equal(env.earlyVpAfterBootstrap.hasVpPortrait, false);

  await env.boot();
  assert.equal(env.QA.getState()._vpW, 1024, 'Runtime resolved width must be 1024');
  assert.equal(env.QA.getState()._vpH, 820, 'Runtime resolved height must be 820');
  assert.equal(env.cssVars.get('--vp-w'), '1024px');
  assert.equal(env.cssVars.get('--vp-h'), '820px');
  assert.equal(env.QA.getState().isPortraitBlocked, false, 'Measured landscape visualViewport must override stale layout viewport and portrait matchMedia');
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-landscape'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-portrait'), false);
});

test('ID8. Height-changing foldable unfold recovers landscape visualViewport even when innerWidth lags and orientation hint is absent', async () => {
  const env = createIphoneDuoSandbox({
    innerWidth: 390,
    innerHeight: 844,
    vvWidth: 390,
    vvHeight: 844,
    orientationType: null,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  await env.boot();
  assert.equal(env.QA.getState().isPortraitBlocked, true);
  assert.equal(env.document.documentElement.classList.contains('vp-portrait'), true);

  // Unfold from 390x844 outer screen to 1024x780 inner screen while innerWidth/innerHeight lag at 390x844
  env.setViewport(390, 844, {
    clientWidth: 390,
    clientHeight: 844,
    vvWidth: 1024,
    vvHeight: 780,
    orientationType: null,
    orientationChange: true
  });
  env.advanceTime(250);
  assert.equal(env.cssVars.get('--vp-w'), '1024px', 'Height-changing unfold area heuristic must select expanded landscape visualViewport');
  assert.equal(env.cssVars.get('--vp-h'), '780px');
  assert.equal(env.QA.getState().isPortraitBlocked, false);
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-landscape'), true);
  assert.equal(env.document.documentElement.classList.contains('vp-portrait'), false);
});

test('ID9. Early bootstrap prevents cold-launch portrait overlay flicker before and after runtime startup while preserving genuine portrait & rotation enforcement', async () => {
  function isOverlayEffectivelyVisible(env) {
    const rootCls = env.document.documentElement.classList;
    const overlayCls = env.document.getElementById('portrait-rotate-overlay').classList;
    const mqPortrait = env.window.matchMedia('(max-aspect-ratio: 1/1)').matches;
    if (rootCls.contains('vp-landscape')) return false;
    if (mqPortrait && !rootCls.contains('vp-landscape')) return true;
    return !overlayCls.contains('hidden');
  }

  // Case A: Cold launch where BOTH window and visualViewport temporarily report portrait (430x932),
  // matchMedia reports portrait, and hardware orientation already reports landscape-primary.
  const envGrace = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 932,
    clientWidth: 430,
    clientHeight: 932,
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'landscape-primary',
    stalePortraitMatchMedia: true,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  // BEFORE runtime startup (bootstrap owns orientation classes): overlay MUST NOT flash visible
  assert.equal(envGrace.window.BarkitectViewport.getOrientationClassOwner(), 'bootstrap');
  assert.equal(envGrace.earlyVpAfterBootstrap.hasVpLandscape, true, 'Early bootstrap must suppress premature portrait class during 220ms cold-launch grace');
  assert.equal(envGrace.earlyVpAfterBootstrap.hasVpPortrait, false);
  assert.equal(isOverlayEffectivelyVisible(envGrace), false, 'Portrait overlay must remain hidden BEFORE runtime startup during cold-launch grace');

  // AFTER runtime startup (within grace window): overlay stays hidden, runtime claims ownership
  await envGrace.boot();
  assert.equal(envGrace.window.BarkitectViewport.getOrientationClassOwner(), 'runtime');
  assert.equal(envGrace.QA.getState().isPortraitBlocked, false);
  assert.equal(isOverlayEffectivelyVisible(envGrace), false, 'Portrait overlay must remain hidden AFTER runtime startup while waiting for landscape frame');

  // Landscape dimensions arrive at 80ms -> settles cleanly with zero overlay flicker
  envGrace.advanceTime(80);
  envGrace.setViewport(932, 430, { orientationType: 'landscape-primary', stalePortraitMatchMedia: false });
  assert.equal(envGrace.cssVars.get('--vp-w'), '932px');
  assert.equal(envGrace.cssVars.get('--vp-h'), '430px');
  assert.equal(envGrace.QA.getState().isPortraitBlocked, false);
  assert.equal(isOverlayEffectivelyVisible(envGrace), false);

  // Case B: Persistent portrait after cold-launch grace expires -> runtime MUST enforce portrait mode
  const envPersist = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 932,
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'landscape-primary',
    stalePortraitMatchMedia: true,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(isOverlayEffectivelyVisible(envPersist), false, 'Deferred at t=0 before runtime startup');
  await envPersist.boot();
  assert.equal(isOverlayEffectivelyVisible(envPersist), false, 'Still deferred at t=0 right after runtime startup');
  envPersist.advanceTime(280);
  assert.equal(envPersist.QA.getState().isPortraitBlocked, true, 'Runtime must enforce portrait block once 220ms grace expires');
  assert.equal(envPersist.document.documentElement.classList.contains('vp-portrait'), true);
  assert.equal(envPersist.document.documentElement.classList.contains('vp-landscape'), false);
  assert.equal(isOverlayEffectivelyVisible(envPersist), true, 'Overlay must become visible once grace expires on persistent portrait');

  // Case C: Bootstrap-only grace expiry (even if runtime has not booted yet by 280ms)
  const envBootExpiry = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 932,
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'landscape-primary',
    stalePortraitMatchMedia: true
  });
  assert.equal(isOverlayEffectivelyVisible(envBootExpiry), false);
  envBootExpiry.advanceTime(280);
  assert.equal(envBootExpiry.window.BarkitectViewport.getOrientationClassOwner(), 'bootstrap');
  assert.equal(envBootExpiry.document.documentElement.classList.contains('vp-portrait'), true);
  assert.equal(isOverlayEffectivelyVisible(envBootExpiry), true, 'Bootstrap settle timer must enforce portrait if dimensions stay portrait past 220ms');

  // Case D: Genuine portrait cold launch (portrait-primary) MUST show overlay immediately before AND after runtime startup (no grace)
  const envGenuine = createIphoneDuoSandbox({
    innerWidth: 430,
    innerHeight: 932,
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'portrait-primary',
    stalePortraitMatchMedia: true,
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(envGenuine.earlyVpAfterBootstrap.hasVpPortrait, true, 'Genuine portrait cold launch must set html.vp-portrait immediately');
  assert.equal(envGenuine.earlyVpAfterBootstrap.hasVpLandscape, false);
  assert.equal(isOverlayEffectivelyVisible(envGenuine), true, 'Genuine portrait must show overlay immediately BEFORE runtime startup');
  await envGenuine.boot();
  assert.equal(envGenuine.QA.getState().isPortraitBlocked, true);
  assert.equal(isOverlayEffectivelyVisible(envGenuine), true, 'Genuine portrait must keep overlay visible AFTER runtime startup');

  // Case E: Normal rotation from landscape to portrait within 40ms of cold launch must NOT wait for startup grace
  const envRotate = createIphoneDuoSandbox({
    innerWidth: 932,
    innerHeight: 430,
    vvWidth: 932,
    vvHeight: 430,
    orientationType: 'landscape-primary',
    bootHooks: { overrideMinDurationMs: 2600 }
  });
  assert.equal(isOverlayEffectivelyVisible(envRotate), false);
  envRotate.advanceTime(40);
  envRotate.setViewport(430, 932, {
    vvWidth: 430,
    vvHeight: 932,
    orientationType: 'landscape-primary',
    stalePortraitMatchMedia: true,
    orientationChange: true
  });
  assert.equal(envRotate.document.documentElement.classList.contains('vp-portrait'), true, 'Initial landscape clears startup grace so normal portrait rotation blocks immediately');
  assert.equal(isOverlayEffectivelyVisible(envRotate), true);
});


