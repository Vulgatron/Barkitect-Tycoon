import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const loadingSrc = fs.readFileSync('docs/loading_screen.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

const qaHookSnippet = `
  B.__QA__ = {
    getState: () => state,
    activePark,
    PauseManager,
    TutorialGate,
    isTutorialIntroPaused,
    confirmTutorialIntro,
    simulateTick,
    saveState,
    openModal,
    closeModal,
    setTool,
    updateHud,
    getSaveController: () => saveController,
    getBootMeta: () => ({
      bootStarted,
      bootCompleted,
      systemsWired,
      mainLoopStarted,
      appBackgrounded,
      initAttemptCount
    })
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__QA__'), 'Failed to attach QA hook to game.js');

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
    contains(c) { return set.has(c); },
    toString() { return Array.from(set).join(' '); }
  };
}

function createFakeCtx() {
  return {
    save() {}, restore() {}, scale() {}, translate() {}, rotate() {}, clip() {},
    clearRect() {}, fillRect() {}, strokeRect() {}, rect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
    quadraticCurveTo() {}, bezierCurveTo() {},
    ellipse() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {},
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt',
    lineJoin: 'miter', globalAlpha: 1, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic'
  };
}

function createStorageMock(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    snapshot() { return Object.fromEntries(map.entries()); }
  };
}

function createLaunchSandbox(opts = {}) {
  const {
    storage = createStorageMock(),
    bootHooks = null,
    withServiceWorker = true,
    hasSwController = true,
    nativeBridge = undefined,
    standaloneDisplayMode = false,
    navigatorStandalone = false,
    devicePixelRatio = 1
  } = opts;

  let virtualNow = 1000;
  let nextTimerId = 1;
  const timeouts = new Map();
  const intervals = new Map();
  let nextRafId = 1;
  const rafs = new Map();
  let audioCalls = 0;
  let reloadCalls = 0;
  const swRegisterCalls = [];
  let swUpdateCalls = 0;

  const elementsById = new Map();
  const allElements = [];

  function makeElement(tag, id = '', classes = [], attrs = {}) {
    const listeners = new Map();
    const children = [];
    const attrMap = new Map(Object.entries(attrs));
    let innerHtmlVal = '';
    const el = {
      tagName: tag.toUpperCase(),
      id,
      classList: createClassList(classes),
      style: {},
      dataset: {},
      textContent: '',
      get innerHTML() { return innerHtmlVal; },
      set innerHTML(html) {
        innerHtmlVal = String(html || '');
        const re = /\bid="([^"]+)"/g;
        let m;
        while ((m = re.exec(innerHtmlVal)) !== null) {
          if (!elementsById.has(m[1])) {
            makeElement('button', m[1]);
          }
        }
      },
      value: '',
      width: 1280,
      height: 720,
      children,
      get firstChild() { return children[0] || null; },
      appendChild(child) {
        children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = children.indexOf(child);
        if (idx >= 0) children.splice(idx, 1);
        return child;
      },
      setAttribute(k, v) {
        attrMap.set(k, String(v));
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
          el.dataset[camel] = String(v);
        }
      },
      getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener(ev, fn) {
        const arr = listeners.get(ev);
        if (!arr) return;
        const idx = arr.indexOf(fn);
        if (idx >= 0) arr.splice(idx, 1);
      },
      dispatchEvent(evObj) {
        const type = typeof evObj === 'string' ? evObj : evObj.type;
        const arr = (listeners.get(type) || []).slice();
        arr.forEach((fn) => fn(evObj));
      },
      click() {
        el.dispatchEvent({ type: 'click', target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} });
      },
      getContext() { return createFakeCtx(); },
      getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720 }; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      closest() { return null; },
      setPointerCapture() {},
      releasePointerCapture() {},
      _listeners: listeners
    };
    if (id) elementsById.set(id, el);
    allElements.push(el);
    return el;
  }

  // Create key DOM elements matching docs/index.html
  const requiredIds = [
    'app', 'park-sky-canvas', 'park-gl-canvas', 'park-canvas',
    'photo-filter-layer', 'photo-grid-lines', 'photo-stamp', 'photo-stamp-park', 'photo-stamp-meta',
    'side-rail', 'rail-collapse-btn', 'side-rail-pull', 'rail-pull-dot',
    'badge-inventory', 'badge-staff', 'badge-social', 'badge-guests', 'badge-banned', 'badge-photos',
    'rail-photo-mode-btn', 'rail-install-btn',
    'top-hud', 'hud-cash', 'hud-rating', 'hud-rating-fill', 'park-switcher-btn', 'hud-park-name',
    'park-dropdown', 'weather-pill-btn', 'hud-weather-ico', 'hud-day',
    'hud-speed-group', 'compact-install-btn', 'compact-hub-btn',
    'move-banner', 'move-banner-text', 'rotate-ccw-btn', 'rotate-cw-btn', 'move-done-btn', 'rotate-cancel-btn',
    'event-banner', 'tutorial-card', 'tutorial-badge', 'tutorial-title', 'tutorial-grant',
    'tutorial-skip-btn', 'tutorial-body', 'tutorial-visual-hint', 'tutorial-progress-row',
    'tutorial-progress-fill', 'tutorial-progress-lbl', 'tutorial-nav-row', 'tutorial-back-btn',
    'tutorial-review-pill', 'tutorial-next-btn', 'tutorial-confirm-row', 'tutorial-confirm-btn',
    'tutorial-continue-row', 'tutorial-complete-pill', 'tutorial-continue-btn',
    'toast-banner', 'weather-popover', 'weather-close-btn', 'weather-popover-body',
    'compass-cluster', 'compass-reset-btn', 'compass-needle', 'compass-deg', 'cam-recenter-btn',
    'cam-rot-ccw', 'cam-rot-cw', 'cam-tilt-up', 'cam-tilt-down', 'cam-eye-toggle',
    'cam-zoom-in', 'cam-zoom-lbl', 'cam-zoom-out',
    'inspector-card', 'insp-title', 'insp-subtitle', 'insp-close-btn', 'insp-body',
    'bottom-dock', 'dock-expand-pill', 'dock-panel', 'dock-compact-header', 'compact-tabs-row',
    'dock-collapse-compact', 'dock-rail-strip-header', 'dock-active-cat-title', 'dock-hide-btn', 'dock-items-strip',
    'photo-mode-hud', 'photo-exit-btn', 'photo-filters-row', 'photo-freeze-btn', 'photo-grid-btn',
    'photo-stamp-btn', 'photo-open-gallery-btn', 'photo-count-lbl', 'photo-shutter-btn', 'photo-rot-l', 'photo-rot-r', 'photo-flash',
    'modal-backdrop', 'modal-card', 'modal-icon', 'modal-title', 'modal-subtitle', 'modal-close-btn', 'modal-body',
    'save-import-file-input', 'portrait-rotate-overlay',
    // Loading screen DOM elements
    'launch-loading-screen', 'loading-scene-svg', 'loading-letters-layer', 'loading-celebration-sparkles',
    'loading-dog-mascot', 'loading-dog-tail', 'loading-dog-body', 'loading-dog-head',
    'loading-dog-leg-fl', 'loading-dog-leg-fr', 'loading-dog-leg-bl', 'loading-dog-leg-br',
    'loading-dog-carry', 'loading-dog-carry-char',
    'loading-stage-label', 'loading-progress-pct', 'loading-progress-track', 'loading-progress-fill',
    'loading-humor-message', 'loading-error-panel', 'loading-error-text', 'loading-retry-btn'
  ];
  for (const id of requiredIds) {
    const tag = id.includes('canvas') ? 'canvas' : id.includes('btn') ? 'button' : 'div';
    const cls = (id === 'loading-error-panel' || id === 'modal-backdrop' || id === 'portrait-rotate-overlay' || id === 'toast-banner') ? ['hidden'] : [];
    makeElement(tag, id, cls);
  }

  // Speed buttons for HUD sync verification
  const speedBtns = [0, 1, 2, 3].map((spd) => {
    const b = makeElement('button', `speed-btn-${spd}`, ['speed-btn'], { 'data-speed': String(spd) });
    b.dataset.speed = String(spd);
    return b;
  });

  const docListeners = new Map();
  const winListeners = new Map();
  const swListeners = new Map();

  const documentObj = {
    hidden: false,
    documentElement: {
      clientWidth: 1280,
      clientHeight: 720,
      style: { setProperty() {} }
    },
    body: makeElement('body', 'doc-body'),
    getElementById(id) { return elementsById.get(id) || null; },
    createElement(tag) { return makeElement(tag); },
    createElementNS(_ns, tag) { return makeElement(tag); },
    querySelector(sel) {
      if (sel.startsWith('#')) return elementsById.get(sel.slice(1)) || null;
      return null;
    },
    querySelectorAll(sel) {
      if (sel === '.speed-btn') return speedBtns;
      return [];
    },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = docListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const type = typeof ev === 'string' ? ev : ev.type;
      (docListeners.get(type) || []).slice().forEach((fn) => fn(ev));
    }
  };

  const serviceWorkerMock = {
    controller: hasSwController ? { scriptURL: './sw.js' } : null,
    addEventListener(ev, fn) {
      if (!swListeners.has(ev)) swListeners.set(ev, []);
      swListeners.get(ev).push(fn);
    },
    register(scriptUrl, regOpts) {
      swRegisterCalls.push({ scriptUrl, regOpts });
      return Promise.resolve({
        update() {
          swUpdateCalls += 1;
          return Promise.resolve();
        }
      });
    }
  };

  const windowObj = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio,
    scrollX: 0,
    scrollY: 0,
    scrollTo() {},
    localStorage: storage,
    ...(nativeBridge !== undefined ? { BarkitectNative: nativeBridge } : {}),
    document: documentObj,
    navigator: {
      userAgent: 'Mozilla/5.0 (Linux; Android 14)',
      maxTouchPoints: 5,
      vibrate() {},
      ...(navigatorStandalone ? { standalone: true } : {}),
      ...(withServiceWorker ? { serviceWorker: serviceWorkerMock } : {})
    },
    location: {
      reload() { reloadCalls += 1; }
    },
    screen: { orientation: { lock() { return Promise.resolve(); }, addEventListener() {} } },
    matchMedia(query) { return { matches: Boolean(standaloneDisplayMode && query === '(display-mode: standalone)') }; },
    performance: { now: () => virtualNow },
    Audio: function FakeAudio() { audioCalls += 1; },
    AudioContext: function FakeAudioContext() { audioCalls += 1; },
    webkitAudioContext: function FakeWebkitAudioContext() { audioCalls += 1; },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = winListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafs.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafs.delete(id);
    },
    setTimeout(fn, ms = 0) {
      const id = nextTimerId++;
      timeouts.set(id, { fn, at: virtualNow + Math.max(0, ms) });
      return id;
    },
    clearTimeout(id) {
      timeouts.delete(id);
    },
    setInterval(fn, ms = 16) {
      const id = nextTimerId++;
      intervals.set(id, { fn, every: Math.max(1, ms), nextAt: virtualNow + Math.max(1, ms) });
      return id;
    },
    clearInterval(id) {
      intervals.delete(id);
    }
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;

  const sandbox = vm.createContext({
    window: windowObj,
    self: windowObj,
    document: documentObj,
    navigator: windowObj.navigator,
    localStorage: storage,
    performance: windowObj.performance,
    screen: windowObj.screen,
    location: windowObj.location,
    Audio: windowObj.Audio,
    AudioContext: windowObj.AudioContext,
    webkitAudioContext: windowObj.webkitAudioContext,
    requestAnimationFrame: windowObj.requestAnimationFrame,
    cancelAnimationFrame: windowObj.cancelAnimationFrame,
    setTimeout: windowObj.setTimeout,
    clearTimeout: windowObj.clearTimeout,
    setInterval: windowObj.setInterval,
    clearInterval: windowObj.clearInterval,
    console: { log() {}, warn() {}, error() {} },
    Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise, parseInt, parseFloat, isNaN, isFinite
  });

  vm.runInContext(navSrc, sandbox);
  vm.runInContext(saveSrc, sandbox);
  vm.runInContext(staffSrc, sandbox);
  vm.runInContext(rotSrc, sandbox);
  vm.runInContext(renderSrc, sandbox);
  vm.runInContext(loadingSrc, sandbox);

  if (bootHooks) {
    windowObj.Barkitect.__BOOT_TEST_HOOKS__ = Object.assign({ nowFn: () => virtualNow }, bootHooks);
  } else {
    windowObj.Barkitect.__BOOT_TEST_HOOKS__ = { nowFn: () => virtualNow };
  }

  vm.runInContext(gameSrc, sandbox);

  function flushMicrotasks() {
    return new Promise((resolve) => setImmediate(resolve));
  }

  function advanceTime(ms) {
    const target = virtualNow + ms;
    const step = 50;
    while (virtualNow < target) {
      virtualNow = Math.min(target, virtualNow + step);
      // Run due timeouts
      for (const [id, entry] of Array.from(timeouts.entries())) {
        if (entry.at <= virtualNow) {
          timeouts.delete(id);
          entry.fn();
        }
      }
      // Run due intervals
      for (const [id, entry] of Array.from(intervals.entries())) {
        if (!intervals.has(id)) continue;
        if (entry.nextAt <= virtualNow) {
          entry.nextAt += entry.every;
          entry.fn();
        }
      }
      // Run queued animation frames once per tick
      const pendingRafs = Array.from(rafs.entries());
      rafs.clear();
      for (const [, cb] of pendingRafs) {
        cb(virtualNow);
      }
    }
  }

  function stepRaf(dtMs) {
    virtualNow += dtMs;
    const pendingRafs = Array.from(rafs.entries());
    rafs.clear();
    for (const [, cb] of pendingRafs) {
      cb(virtualNow);
    }
  }

  async function bootFreshLaunch() {
    for (const fn of (winListeners.get('DOMContentLoaded') || []).slice()) fn();
    await flushMicrotasks();
  }

  return {
    window: windowObj,
    document: documentObj,
    storage,
    speedBtns,
    QA: windowObj.Barkitect.__QA__,
    LoadingScreen: windowObj.Barkitect.LoadingScreen,
    ParkRenderer: windowObj.Barkitect.ParkRenderer,
    bootFreshLaunch,
    advanceTime,
    stepRaf,
    flushMicrotasks,
    getNow: () => virtualNow,
    getAudioCalls: () => audioCalls,
    getReloadCalls: () => reloadCalls,
    getSwRegisterCalls: () => swRegisterCalls.slice(),
    getSwUpdateCalls: () => swUpdateCalls,
    getSwListenerCount: (type) => (swListeners.get(type) || []).length,
    getActiveCounts: () => ({ rafs: rafs.size, timeouts: timeouts.size, intervals: intervals.size }),
    dispatchWindowEvent(type, payload = {}) {
      for (const fn of (winListeners.get(type) || []).slice()) fn(Object.assign({ type }, payload));
    },
    dispatchDocumentEvent(type, payload = {}) {
      for (const fn of (docListeners.get(type) || []).slice()) fn(Object.assign({ type }, payload));
    },
    dispatchSwEvent(type, payload = {}) {
      for (const fn of (swListeners.get(type) || []).slice()) fn(Object.assign({ type }, payload));
    }
  };
}

function makeReturningParkStorage(savedSimSpeed = 0, extra = {}) {
  const storage = createStorageMock();
  const seed = createLaunchSandbox({
    storage,
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  // Put game into a returning park state (Day 5, tutorial completed, $1450 cash)
  const st = seed.QA.getState();
  st.cash = 1450;
  st.dayNumber = 5;
  st.dayProgress = 0.32;
  st.tutorialStep = 12;
  st.tutorialIntroConfirmed = true;
  st.simSpeed = savedSimSpeed;
  if (extra.pendingMonthlySummary) {
    seed.QA.activePark().pendingMonthlySummary = extra.pendingMonthlySummary;
  }
  seed.QA.saveState(true, { force: true });
  return storage;
}

test('L1. Fresh launch displays branded loading screen with random 6-8s duration across launches', async () => {
  const env = createLaunchSandbox();
  const LS = env.LoadingScreen;

  // Verify random duration bounds and genuine spread across 50 fresh samples
  const samples = [];
  for (let i = 0; i < 50; i++) {
    const d = LS.pickRandomMinDurationMs();
    assert.ok(d >= 6000 && d <= 8000, `Duration ${d}ms out of [6000, 8000] bounds`);
    samples.push(d);
  }
  const uniqueCount = new Set(samples).size;
  assert.ok(uniqueCount >= 20, `Expected high random duration variety, got ${uniqueCount} unique values`);
  assert.ok(Math.min(...samples) < 6750 && Math.max(...samples) > 7250, 'Random durations should span lower and upper ranges');

  await env.bootFreshLaunch();
  const overlay = env.document.getElementById('launch-loading-screen');
  assert.equal(LS.isActive(), true, 'Loading screen must be active on fresh launch');
  assert.equal(overlay.classList.contains('hidden'), false, 'Loading screen overlay must be visible');
  assert.equal(env.getAudioCalls(), 0, 'Loading screen must remain strictly silent (zero audio calls)');
});

test('L2. Fast initialization runs in parallel and waits cleanly for the random 6-8s minimum duration without faking 100%', async () => {
  const stagesSeen = [];
  const env = createLaunchSandbox({
    bootHooks: {
      overrideMinDurationMs: 7000,
      onStage(stageKey) { stagesSeen.push(stageKey); }
    }
  });
  await env.bootFreshLaunch();

  // Real initialization ran immediately in parallel!
  assert.deepEqual(stagesSeen, ['save', 'world', 'graphics', 'systems', 'ready']);
  assert.equal(env.LoadingScreen.isActive(), true, 'Must stay visible while minimum duration has not elapsed');
  assert.equal(env.QA.getState().isBootLoading, true, 'Simulation boot gate must stay locked during loading');

  // At 4000ms (< 7000ms), progress must be below 100% and loading screen still active
  env.advanceTime(4000);
  const mid = env.LoadingScreen.getDiagnostics();
  assert.equal(mid.active, true);
  assert.ok(mid.lastProgressPct > 0 && mid.lastProgressPct < 100, `Expected honest <100% progress, got ${mid.lastProgressPct}%`);

  // Once 7000ms + 320ms fade-out elapses, loading screen finishes and cleans up cleanly
  env.advanceTime(3500);
  const done = env.LoadingScreen.getDiagnostics();
  assert.equal(done.active, false);
  assert.equal(done.hasCompletedFreshLaunch, true);
  assert.equal(done.lastProgressPct, 100);
  assert.equal(done.hasActiveRaf, false, 'Loading RAF must be cancelled after dismissal');
  assert.equal(done.hasMessageInterval, false, 'Message rotation interval must be cleared after dismissal');
  assert.equal(done.hasFadeTimer, false, 'Fade-out timeout must be cleared after dismissal');
  assert.equal(env.document.getElementById('launch-loading-screen').classList.contains('hidden'), true);
  assert.equal(env.QA.getState().isBootLoading, false);
});

test('L3. Slow initialization extends cleanly past minimum duration and never fakes 100% before ready', async () => {
  let finishDeferredInit = null;
  const env = createLaunchSandbox({
    bootHooks: {
      overrideMinDurationMs: 6200,
      deferInitComplete(resolveInit) {
        finishDeferredInit = resolveInit;
      }
    }
  });
  await env.bootFreshLaunch();
  assert.equal(typeof finishDeferredInit, 'function');

  // Advance well past 6200ms while real initialization is still pending
  env.advanceTime(8200);
  const stillLoading = env.LoadingScreen.getDiagnostics();
  assert.equal(stillLoading.active, true, 'Loading screen must stay visible past min duration while init is incomplete');
  assert.equal(stillLoading.initComplete, false);
  assert.ok(stillLoading.lastProgressPct <= 92, `Progress must never fake 100% while init is incomplete (got ${stillLoading.lastProgressPct}%)`);
  assert.equal(env.QA.getState().isBootLoading, true);

  // Complete real initialization now -> transitions cleanly to 100% and dismisses
  finishDeferredInit();
  env.advanceTime(500);
  const after = env.LoadingScreen.getDiagnostics();
  assert.equal(after.active, false);
  assert.equal(after.hasCompletedFreshLaunch, true);
  assert.equal(after.lastProgressPct, 100);
  assert.equal(env.QA.getState().isBootLoading, false);
});

test('L4. Icon-exact articulated hard-hat puppy physically walks and builds BARKITECT (only) letter-by-letter, sits to celebrate, and idles cleanly', async () => {
  // Verify exact extracted icon-cutout Barkedore assets exist on disk (seated + articulated walking rig)
  for (const spriteFile of [
    'barkedore_full.png',
    'barkedore_tail.png',
    'barkedore_body.png',
    'barkedore_head.png',
    'barkedore_torso.png',
    'barkedore_leg_fl.png',
    'barkedore_leg_fr.png',
    'barkedore_leg_hind.png'
  ]) {
    const p = `docs/icons/${spriteFile}`;
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 2000, `Missing extracted Barkedore sprite asset: ${p}`);
  }

  // Verify exact icon-cutout articulated Barkedore walking rig & BARKITECT-only title copy in both docs/index.html and root index.html
  for (const htmlPath of ['docs/index.html', 'index.html']) {
    const html = fs.readFileSync(htmlPath, 'utf8');
    const loadingStart = html.indexOf('id="launch-loading-screen"');
    const loadingBlock = loadingStart >= 0 ? html.slice(loadingStart) : '';
    assert.ok(loadingStart >= 0, `${htmlPath} missing #launch-loading-screen`);
    assert.ok(!/Tycoon/i.test(loadingBlock), `${htmlPath} title/loading screen must show only Barkitect, not Tycoon`);
    assert.ok(html.includes('id="loading-dog-mascot"'), `${htmlPath} missing #loading-dog-mascot`);
    assert.ok(html.includes('data-art-source="icon-cutout-rig"'), `${htmlPath} missing icon-cutout-rig source marker`);
    for (const splashLayer of [
      'barkedore_tail.png',
      'barkedore_torso.png',
      'barkedore_leg_fl.png',
      'barkedore_leg_fr.png',
      'barkedore_leg_hind.png',
      'barkedore_head.png'
    ]) {
      assert.ok(loadingBlock.includes(splashLayer), `${htmlPath} splash rig missing articulated icon-cutout layer: ${splashLayer}`);
    }
    assert.ok(html.includes('id="loading-dog-eyelids-blink"') && html.includes('id="loading-dog-eyes-happy"'), `${htmlPath} missing periodic blink and happy celebration eye overlays`);
    assert.ok(html.includes('loading_screen.js'), `${htmlPath} missing loading_screen.js script tag`);
  }

  let releaseInit = null;
  const env = createLaunchSandbox({
    bootHooks: {
      overrideMinDurationMs: 7200,
      deferInitComplete(resolveInit) { releaseInit = resolveInit; }
    }
  });
  await env.bootFreshLaunch();

  assert.deepEqual(Array.from(env.LoadingScreen.TITLE_ROWS), ['BARKITECT'], 'Title screen must only build BARKITECT');
  const diagStart = env.LoadingScreen.getDiagnostics();
  assert.equal(diagStart.animState.phase, 'building');
  assert.ok(diagStart.buildDurationMs >= 4500 && diagStart.buildDurationMs <= 5500, `Expected relaxed 4.5-5.5s build, got ${diagStart.buildDurationMs}ms`);
  assert.ok(diagStart.celebrationDurationMs >= 1500 && diagStart.celebrationDurationMs <= 2200, `Expected 1.5-2.2s celebration, got ${diagStart.celebrationDurationMs}ms`);

  // Verify letters actively transition through carrying (moving visibly toward target) -> placed
  // and Barkedore walks back and forth with articulated stepping legs
  let sawCarryingInMotion = false;
  let maxIntermediateCount = 0;
  let maxAbsLegSwing = 0;
  let minDogX = Infinity;
  let maxDogX = -Infinity;
  for (let t = 120; t <= diagStart.buildDurationMs; t += 120) {
    env.LoadingScreen.stepForTest(t);
    const snap = env.LoadingScreen.getDiagnostics().animState;
    const carryingTile = snap.letterPositions.find((p) => p.status === 'carrying');
    if (carryingTile && (carryingTile.x !== carryingTile.targetX || carryingTile.y !== carryingTile.targetY)) {
      sawCarryingInMotion = true;
    }
    if (snap.placedCount > 0 && snap.placedCount < 9) {
      maxIntermediateCount = Math.max(maxIntermediateCount, snap.placedCount);
    }
    if (typeof snap.legSwingDeg === 'number') {
      maxAbsLegSwing = Math.max(maxAbsLegSwing, Math.abs(snap.legSwingDeg));
    }
    if (typeof snap.dogX === 'number') {
      minDogX = Math.min(minDogX, snap.dogX);
      maxDogX = Math.max(maxDogX, snap.dogX);
    }
  }
  assert.equal(sawCarryingInMotion, true, 'Letters must visibly move into place rather than popping instantly');
  assert.ok(maxIntermediateCount >= 6, 'Title must build letter by letter progressively');
  assert.ok(maxAbsLegSwing >= 12, `Expected articulated stepping leg swing >= 12deg while walking, got ${maxAbsLegSwing}`);
  assert.ok(maxDogX - minDogX >= 250, `Expected Barkedore to walk across the loading screen (>=250px span), got ${maxDogX - minDogX}`);

  // Right after build finishes -> celebratory seated icon pose (0 deg legs) with exact title BARKITECT and sparkles
  env.LoadingScreen.stepForTest(diagStart.buildDurationMs + 150);
  const cel = env.LoadingScreen.getDiagnostics().animState;
  assert.equal(cel.phase, 'celebrating');
  assert.equal(cel.placedCount, 9);
  assert.equal(cel.placedRow1, 'BARKITECT');
  assert.equal(cel.placedTitle, 'BARKITECT');
  assert.equal(cel.sparklesVisible, true);
  assert.equal(cel.legSwingDeg, 0, 'Barkedore must settle smoothly back to exact 0deg seated icon pose on celebration');

  // If loading stays visible longer than celebration -> transitions smoothly into calm idle state
  env.LoadingScreen.stepForTest(diagStart.buildDurationMs + diagStart.celebrationDurationMs + 250);
  const idle = env.LoadingScreen.getDiagnostics().animState;
  assert.equal(idle.phase, 'idle');
  assert.equal(idle.placedTitle, 'BARKITECT');
  assert.equal(idle.legSwingDeg, 0, 'Idle pose must keep legs at exact 0deg seated icon pose');
  assert.equal(env.getAudioCalls(), 0, 'Title animation and celebration must remain silent');

  releaseInit();
  env.advanceTime(8000);
  assert.equal(env.LoadingScreen.isActive(), false);
});

test('L5. Humorous dog-park messages provide 25+ entries, randomize without immediate repeats, and rotate on schedule', async () => {
  const env = createLaunchSandbox({
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  const LS = env.LoadingScreen;
  assert.ok(LS.MESSAGES.length >= 25, `Expected at least 25 humorous messages, got ${LS.MESSAGES.length}`);

  // Stress-test message deck across 80 consecutive draws (>2 full bag reshuffles)
  const deck = LS.createMessageDeck();
  let prev = null;
  const drawn = [];
  for (let i = 0; i < 80; i++) {
    const msg = deck.next();
    assert.ok(typeof msg === 'string' && msg.trim().length > 5);
    assert.notEqual(msg, prev, `Immediate repeat detected at draw ${i}: "${msg}"`);
    prev = msg;
    drawn.push(msg);
  }
  assert.equal(new Set(drawn).size, LS.MESSAGES.length, 'Every message in the pool should appear across full rotations');

  // Verify live rotation during loading screen
  await env.bootFreshLaunch();
  const msgEl = env.document.getElementById('loading-humor-message');
  const firstMsg = msgEl.textContent;
  assert.ok(LS.MESSAGES.includes(firstMsg), 'Initial message must come from humorous pool');
  env.advanceTime(2400);
  const secondMsg = msgEl.textContent;
  assert.ok(LS.MESSAGES.includes(secondMsg));
  assert.notEqual(secondMsg, firstMsg, 'Loading message must rotate to a new message');
});

test('L6. Initialization failure displays clear Retry UI, preserves saved data, and recovers cleanly on Retry without duplicate loops', async () => {
  const storage = makeReturningParkStorage(1);
  const snapshotBefore = storage.snapshot();

  let failOnce = true;
  const env = createLaunchSandbox({
    storage,
    bootHooks: {
      overrideMinDurationMs: 6000,
      onStage(stageKey) {
        if (stageKey === 'world' && failOnce) {
          failOnce = false;
          throw new Error('Simulated nav rebuild failure');
        }
      }
    }
  });

  await env.bootFreshLaunch();
  const errPanel = env.document.getElementById('loading-error-panel');
  const errText = env.document.getElementById('loading-error-text');
  assert.equal(errPanel.classList.contains('hidden'), false, 'Error panel must appear on init failure');
  assert.ok(errText.textContent.includes('Simulated nav rebuild failure'));
  assert.equal(env.LoadingScreen.getDiagnostics().initFailed, true);
  assert.deepEqual(storage.snapshot(), snapshotBefore, 'Initialization failure must NEVER erase or corrupt saved data');

  // Tap Retry -> recovers cleanly, preserves $1450 Day 5 park, and finishes without duplicating systems
  env.document.getElementById('loading-retry-btn').click();
  assert.equal(errPanel.classList.contains('hidden'), true, 'Error panel must hide when Retry starts');
  env.advanceTime(6600);

  const st = env.QA.getState();
  const meta = env.QA.getBootMeta();
  assert.equal(env.LoadingScreen.isActive(), false);
  assert.equal(st.isBootLoading, false);
  assert.equal(st.cash, 1450, 'Saved cash must remain intact after Retry recovery');
  assert.equal(st.dayNumber, 5, 'Saved dayNumber must remain intact after Retry recovery');
  assert.equal(st.simSpeed, 1, 'Recovered returning park must start at 1x speed');
  assert.equal(meta.systemsWired, true);
  assert.equal(meta.mainLoopStarted, true);
  assert.equal(meta.initAttemptCount, 2);
});

test('L7. Simulation stays frozen during loading, returning parks start at 1x (even from stale 0x save), and Step 0 intro pause is preserved', async () => {
  // Case A: Returning park saved with stale simSpeed: 0 (e.g. from prior bug)
  const stalePausedStorage = makeReturningParkStorage(0);
  const envA = createLaunchSandbox({
    storage: stalePausedStorage,
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  await envA.bootFreshLaunch();

  // While loading screen is active, simulation clock MUST NOT advance
  const dpBefore = envA.QA.getState().dayProgress;
  const elapsedBefore = envA.QA.getState().elapsedSec;
  envA.QA.simulateTick(0.5);
  assert.equal(envA.QA.getState().dayProgress, dpBefore, 'dayProgress must not advance during loading screen');
  assert.equal(envA.QA.getState().elapsedSec, elapsedBefore, 'elapsedSec must not advance during loading screen');

  // After loading screen completes -> normal 1x unpaused!
  envA.advanceTime(6600);
  assert.equal(envA.QA.getState().isBootLoading, false);
  assert.equal(envA.QA.getState().simSpeed, 1, 'Returning fresh launch must start at normal 1x speed (not paused)');
  const activeSpeedBtn = envA.speedBtns.find((b) => b.classList.contains('active'));
  assert.equal(activeSpeedBtn?.dataset.speed, '1', 'HUD 1x speed button must reflect live 1x state');

  // Verify simulation now advances smoothly
  const dpAfterBoot = envA.QA.getState().dayProgress;
  envA.QA.simulateTick(1.0);
  assert.ok(envA.QA.getState().dayProgress > dpAfterBoot, 'Simulation must advance normally after loading completes');

  // Case B: Brand-new park with Tutorial Step 0 active keeps Step 0 intro pause until "Let's Go"
  const envFresh = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  await envFresh.bootFreshLaunch();
  envFresh.advanceTime(6600);
  assert.equal(envFresh.QA.getState().tutorialStep, 0);
  assert.equal(envFresh.QA.getState().tutorialIntroConfirmed, false);
  assert.equal(envFresh.QA.getState().simSpeed, 0, 'Brand-new Step 0 intro pause must be preserved');
  envFresh.QA.confirmTutorialIntro();
  assert.equal(envFresh.QA.getState().simSpeed, 1, 'Confirming Let\'s Go must start simulation at 1x');

  // Case C: Restored pending Monthly Summary modal opens paused and resumes at 1x when closed
  const pendingSummaryStorage = makeReturningParkStorage(0, {
    pendingMonthlySummary: { month: 1, income: 500, expenses: 200, net: 300, visits: 40, rating: 3.5 }
  });
  const envModal = createLaunchSandbox({
    storage: pendingSummaryStorage,
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  await envModal.bootFreshLaunch();
  envModal.advanceTime(6600);
  assert.equal(envModal.QA.getState().activeModal, 'monthlySummary');
  assert.equal(envModal.QA.getState().simSpeed, 0);
  envModal.QA.closeModal();
  assert.equal(envModal.QA.getState().simSpeed, 1, 'Closing restored decision modal must resume at 1x');
});

test('L8. Effective speed serialization prevents temporary build/menu pauses from writing 0x into storage', async () => {
  const storage = makeReturningParkStorage(1);
  const env = createLaunchSandbox({
    storage,
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  await env.bootFreshLaunch();
  env.advanceTime(6600);

  // Player sets speed to 3x, enters build mode (auto-paused to 0x), and autosave fires
  env.QA.PauseManager.requestSpeed(3);
  assert.equal(env.QA.getState().simSpeed, 3);
  env.QA.setTool({ kind: 'path', pathType: 'DIRT' });
  assert.equal(env.QA.getState().simSpeed, 0, 'Build mode auto-pauses active simSpeed');
  assert.equal(env.QA.getState().preBuildSpeed, 3);
  env.QA.saveState(true, { force: true });

  const saved = env.QA.getSaveController().loadInitial();
  assert.equal(saved.stateData.simSpeed, 3, 'Saved speed must record effective 3x speed, not transient build pause 0x');
});

test('L9. Background/resume (visibilitychange, pageshow, Android onPause/onResume) never replays loading screen or resets speed/pause', async () => {
  const storage = makeReturningParkStorage(1);
  const env = createLaunchSandbox({
    storage,
    bootHooks: { overrideMinDurationMs: 6000 }
  });
  await env.bootFreshLaunch();
  env.advanceTime(6600);
  assert.equal(env.LoadingScreen.isActive(), false);
  assert.equal(env.QA.getState().simSpeed, 1);

  // Test across every speed state: deliberate pause (0x), 1x, 2x, 3x
  for (const targetSpeed of [0, 1, 2, 3]) {
    env.QA.PauseManager.requestSpeed(targetSpeed);
    assert.equal(env.QA.getState().simSpeed, targetSpeed);

    // Simulate browser tab hide -> show
    env.document.hidden = true;
    env.dispatchDocumentEvent('visibilitychange');
    env.advanceTime(1200);
    env.document.hidden = false;
    env.dispatchDocumentEvent('visibilitychange');
    env.dispatchWindowEvent('pageshow', { persisted: true });

    assert.equal(env.LoadingScreen.isActive(), false, `Loading screen must NOT replay on tab resume (speed ${targetSpeed})`);
    assert.equal(env.document.getElementById('launch-loading-screen').classList.contains('hidden'), true);
    assert.equal(env.QA.getState().simSpeed, targetSpeed, `Tab background/resume must preserve exact speed ${targetSpeed}`);

    // Simulate Android Activity onPause -> onResume
    env.window.BarkitectApp.setPaused(true);
    env.advanceTime(1200);
    env.window.BarkitectApp.setPaused(false);

    assert.equal(env.LoadingScreen.isActive(), false, `Loading screen must NOT replay on Android resume (speed ${targetSpeed})`);
    assert.equal(env.QA.getState().simSpeed, targetSpeed, `Android background/resume must preserve exact speed ${targetSpeed}`);
  }

  // Opening and closing Settings menu during normal play (tutorial complete) must not unexpectedly alter speed
  env.QA.PauseManager.requestSpeed(2);
  env.QA.openModal('settings');
  env.QA.closeModal();
  assert.equal(env.QA.getState().simSpeed, 2, 'Opening/closing Settings menu must preserve 2x speed');

  // Deliberately paused (0x) stays paused across menu open/close
  env.QA.PauseManager.requestSpeed(0);
  env.QA.openModal('settings');
  env.QA.closeModal();
  assert.equal(env.QA.getState().simSpeed, 0, 'Opening/closing Settings menu must preserve deliberate 0x pause');
});

test('L10. Safe PWA service worker update saves progress without auto-reloading, single-init prevents duplicates, and sw.js caches loading_screen.js', async () => {
  // Verify PWA precache parity in both docs/sw.js and root sw.js
  const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
  const rootSw = fs.readFileSync('sw.js', 'utf8');
  assert.ok(docsSw.includes("'./loading_screen.js'"), 'docs/sw.js must precache ./loading_screen.js');
  assert.ok(rootSw.includes("'./docs/loading_screen.js'"), 'sw.js must precache ./docs/loading_screen.js');
  const docsVer = docsSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  const rootVer = rootSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  assert.ok(docsVer && Number(docsVer[1]) >= 35, 'docs/sw.js must be at v35 or newer');
  assert.ok(rootVer && rootVer[1] === docsVer[1], 'sw.js must stay synchronized with docs/sw.js');

  const storage = makeReturningParkStorage(1);
  const env = createLaunchSandbox({
    storage,
    bootHooks: { overrideMinDurationMs: 6000 },
    withServiceWorker: true,
    hasSwController: true
  });
  await env.bootFreshLaunch();
  env.advanceTime(6600);

  // Trigger a duplicate DOMContentLoaded -> must be ignored by single-init guard
  const attemptsBefore = env.QA.getBootMeta().initAttemptCount;
  env.dispatchWindowEvent('DOMContentLoaded');
  assert.equal(env.QA.getBootMeta().initAttemptCount, attemptsBefore, 'Duplicate DOMContentLoaded must not re-run startup');
  assert.equal(env.LoadingScreen.isActive(), false, 'Duplicate DOMContentLoaded must not replay loading screen');

  // Mutate cash in memory, then simulate SW controllerchange mid-session
  env.QA.getState().cash = 2999;
  env.dispatchSwEvent('controllerchange');
  assert.equal(env.getReloadCalls(), 0, 'Service worker controllerchange must NOT trigger destructive mid-session reload');
  const savedAfterSw = env.QA.getSaveController().loadInitial();
  assert.equal(savedAfterSw.stateData.cash, 2999, 'SW update handler must flush current save safely');
  const toastEl = env.document.getElementById('toast-banner');
  assert.ok(toastEl.textContent.toLowerCase().includes('next launch'), 'SW update handler must notify player update applies next launch');
});

test('L11. Android WebView (window.BarkitectNative present) skips PWA service-worker registration while normal browser/PWA still registers ./sw.js', async () => {
  // 1. Android WebView host: MainActivity attaches window.BarkitectNative before loadUrl()
  let nativeSavedJson = '';
  const nativeBridgeMock = {
    isNativeBridgeReady() { return true; },
    loadInitialSaveEnvelope() {
      return JSON.stringify({
        hasSave: false,
        json: null,
        migratedFromLegacy: false,
        recoveredFromBackup: false,
        status: 'NO_SAVE',
        unsupportedSchemaVersion: false
      });
    },
    saveUnifiedJson(json) {
      nativeSavedJson = json;
      return true;
    },
    saveUnifiedJsonWithForce(json) {
      nativeSavedJson = json;
      return true;
    },
    resetUnifiedSave(json) {
      nativeSavedJson = json;
      return true;
    }
  };

  const webViewEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: nativeBridgeMock
  });
  await webViewEnv.bootFreshLaunch();
  webViewEnv.advanceTime(250);
  await webViewEnv.flushMicrotasks();

  assert.equal(
    webViewEnv.getSwRegisterCalls().length,
    0,
    'Android WebView with window.BarkitectNative must NOT call navigator.serviceWorker.register()'
  );
  assert.equal(
    webViewEnv.getSwListenerCount('controllerchange'),
    0,
    'Android WebView must NOT attach service-worker controllerchange listener'
  );
  assert.equal(webViewEnv.getSwUpdateCalls(), 0);
  assert.equal(webViewEnv.QA.getSaveController().hasNativeBridge(), true);
  webViewEnv.QA.getState().cash = 777;
  assert.equal(webViewEnv.QA.saveState(true).ok, true);
  assert.ok(nativeSavedJson.includes('"cash":777'), 'Native bridge persistence must still function cleanly');

  // Minimal bridge stub (e.g., before optional methods inspected) also skips SW cleanly
  const minimalBridgeEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: { isNativeBridgeReady: () => true }
  });
  await minimalBridgeEnv.bootFreshLaunch();
  minimalBridgeEnv.advanceTime(250);
  await minimalBridgeEnv.flushMicrotasks();
  assert.equal(minimalBridgeEnv.getSwRegisterCalls().length, 0);

  // 2. Normal browser / PWA host (no window.BarkitectNative) still registers ./sw.js as before
  const browserEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false
  });
  await browserEnv.bootFreshLaunch();
  browserEnv.advanceTime(250);
  await browserEnv.flushMicrotasks();

  const regCalls = browserEnv.getSwRegisterCalls();
  assert.equal(regCalls.length, 1, 'Normal browser/PWA must register service worker exactly once');
  assert.equal(regCalls[0].scriptUrl, './sw.js');
  assert.deepEqual(Object.assign({}, regCalls[0].regOpts), { updateViaCache: 'none' });
  assert.equal(browserEnv.getSwUpdateCalls(), 1, 'Normal browser/PWA must invoke registration.update()');
  assert.equal(browserEnv.getSwListenerCount('controllerchange'), 1, 'Normal browser/PWA must attach controllerchange listener');

  // 3. Explicit null window.BarkitectNative in browser still registers SW normally
  const nullBridgeBrowserEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: null
  });
  await nullBridgeBrowserEnv.bootFreshLaunch();
  nullBridgeBrowserEnv.advanceTime(250);
  await nullBridgeBrowserEnv.flushMicrotasks();
  assert.equal(nullBridgeBrowserEnv.getSwRegisterCalls().length, 1);
});

test('L12. PWA install buttons stay hidden in native Android WebView and standalone PWA while remaining available in normal browsers', async () => {
  // 0. HTML parity: both docs/index.html and root index.html keep both install button elements and IDs intact
  for (const relPath of ['docs/index.html', 'index.html']) {
    const html = fs.readFileSync(relPath, 'utf8');
    assert.ok(html.includes('id="rail-install-btn"'), `${relPath} must keep #rail-install-btn intact`);
    assert.ok(html.includes('id="compact-install-btn"'), `${relPath} must keep #compact-install-btn intact`);
  }

  // 1. Native Android bridge present: both install buttons must be hidden
  const nativeEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: { isNativeBridgeReady: () => true }
  });
  await nativeEnv.bootFreshLaunch();
  nativeEnv.advanceTime(250);
  await nativeEnv.flushMicrotasks();

  const nativeRailBtn = nativeEnv.document.getElementById('rail-install-btn');
  const nativeCompactBtn = nativeEnv.document.getElementById('compact-install-btn');
  assert.ok(nativeRailBtn, 'rail-install-btn element must exist in native Android WebView');
  assert.ok(nativeCompactBtn, 'compact-install-btn element must exist in native Android WebView');
  assert.equal(nativeRailBtn.classList.contains('hidden'), true, 'rail-install-btn must be hidden when window.BarkitectNative is present');
  assert.equal(nativeCompactBtn.classList.contains('hidden'), true, 'compact-install-btn must be hidden when window.BarkitectNative is present');

  nativeEnv.QA.openModal('settings');
  const nativeMenuHtml = nativeEnv.document.getElementById('modal-body').innerHTML;
  assert.equal(
    nativeMenuHtml.includes('data-open-sub="install"'),
    false,
    'Game menu Install App button must be hidden when window.BarkitectNative is present'
  );
  assert.ok(nativeMenuHtml.includes('id="hub-photo-mode"'), 'Other game menu controls must remain intact in native Android');

  // 2. Normal browser / non-installed PWA: both install buttons and game-menu Install option must remain available
  for (const bridgeOpt of [undefined, null]) {
    const browserEnv = createLaunchSandbox({
      storage: createStorageMock(),
      bootHooks: { overrideMinDurationMs: 100 },
      withServiceWorker: true,
      hasSwController: false,
      nativeBridge: bridgeOpt
    });
    await browserEnv.bootFreshLaunch();
    browserEnv.advanceTime(250);
    await browserEnv.flushMicrotasks();

    const railBtn = browserEnv.document.getElementById('rail-install-btn');
    const compactBtn = browserEnv.document.getElementById('compact-install-btn');
    assert.equal(railBtn.classList.contains('hidden'), false, 'rail-install-btn must remain available in a normal browser');
    assert.equal(compactBtn.classList.contains('hidden'), false, 'compact-install-btn must remain available in a normal browser');

    browserEnv.QA.openModal('settings');
    const browserMenuHtml = browserEnv.document.getElementById('modal-body').innerHTML;
    assert.equal(
      browserMenuHtml.includes('data-open-sub="install"'),
      true,
      'Game menu Install App button must remain available in a normal browser/PWA'
    );
  }

  // 3a. Installed standalone PWA via matchMedia (display-mode: standalone): both install buttons remain hidden
  const standaloneMediaEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    standaloneDisplayMode: true
  });
  await standaloneMediaEnv.bootFreshLaunch();
  standaloneMediaEnv.advanceTime(250);
  await standaloneMediaEnv.flushMicrotasks();

  assert.equal(
    standaloneMediaEnv.document.getElementById('rail-install-btn').classList.contains('hidden'),
    true,
    'rail-install-btn must remain hidden in display-mode: standalone PWA'
  );
  assert.equal(
    standaloneMediaEnv.document.getElementById('compact-install-btn').classList.contains('hidden'),
    true,
    'compact-install-btn must remain hidden in display-mode: standalone PWA'
  );

  // 3b. Installed standalone PWA via iOS navigator.standalone === true: both install buttons remain hidden
  const standaloneIosEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    navigatorStandalone: true
  });
  await standaloneIosEnv.bootFreshLaunch();
  standaloneIosEnv.advanceTime(250);
  await standaloneIosEnv.flushMicrotasks();

  assert.equal(
    standaloneIosEnv.document.getElementById('rail-install-btn').classList.contains('hidden'),
    true,
    'rail-install-btn must remain hidden when navigator.standalone === true'
  );
  assert.equal(
    standaloneIosEnv.document.getElementById('compact-install-btn').classList.contains('hidden'),
    true,
    'compact-install-btn must remain hidden when navigator.standalone === true'
  );
});

test('L13. Android safe-area inset CSS wiring, PWA non-interference, and BarkitectGameModeBridge profiles work cleanly', async () => {
  const cssSrc = fs.readFileSync('docs/styles.css', 'utf8');
  for (const edge of ['top', 'bottom', 'left', 'right']) {
    assert.ok(
      cssSrc.includes(`--safe-${edge}: max(env(safe-area-inset-${edge}, 0px), var(--android-inset-${edge}, 0px));`),
      `docs/styles.css must combine env(safe-area-inset-${edge}) with --android-inset-${edge}`
    );
  }

  // 1. Non-Android PWA / browser context: pacing stays disabled even on 120 Hz displays
  const pwaEnv = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: undefined
  });
  await pwaEnv.bootFreshLaunch();
  pwaEnv.advanceTime(250);
  await pwaEnv.flushMicrotasks();
  for (let i = 0; i < 10; i++) pwaEnv.stepRaf(1000 / 120);
  const pwaProfile = Object.assign({}, pwaEnv.window.BarkitectGameModeBridge.getProfile());
  assert.equal(pwaProfile.pacingActive, false, 'PWA/browser rendering must not activate Android Game Mode pacing');
  assert.equal(pwaProfile.stride, 1, 'PWA/browser stride must remain 1 even on 120 Hz displays');
  assert.equal(pwaProfile.maxDpr, 2, 'PWA/browser DPR cap must remain 2');
  assert.equal(pwaProfile.skyIntervalMs, 83, 'PWA/browser sky redraw interval must remain 83ms');

  // 2. Native Android WebView host: standard, battery, performance, custom (API 34+), and fallback
  const env = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: { isNativeBridgeReady: () => true }
  });
  await env.bootFreshLaunch();
  env.advanceTime(250);
  await env.flushMicrotasks();

  const bridge = env.window.BarkitectGameModeBridge;
  assert.ok(bridge, 'window.BarkitectGameModeBridge must be registered after boot');
  assert.equal(bridge.getGameMode(), 'standard');
  assert.deepEqual(Object.assign({}, bridge.getProfile()), {
    mode: 'standard',
    pacingActive: true,
    estimatedRefreshHz: 60,
    stride: 1,
    maxDpr: 2,
    skyIntervalMs: 83
  });

  const batteryProfile = Object.assign({}, bridge.onGameModeChanged('battery'));
  assert.equal(bridge.getGameMode(), 'battery');
  assert.equal(batteryProfile.maxDpr, 1);
  assert.equal(batteryProfile.stride, 2, 'Battery mode at 60 Hz must use VSync stride 2 (30 FPS)');
  assert.equal(batteryProfile.skyIntervalMs, 250, 'Battery mode must throttle horizon sky redraws to 250ms (~4 FPS)');

  const perfProfile = Object.assign({}, bridge.onGameModeChanged('performance'));
  assert.equal(bridge.getGameMode(), 'performance');
  assert.equal(perfProfile.maxDpr, 2);
  assert.equal(perfProfile.stride, 1);
  assert.equal(perfProfile.skyIntervalMs, 83);

  const customProfile = Object.assign({}, bridge.onGameModeChanged('custom'));
  assert.equal(bridge.getGameMode(), 'custom');
  assert.equal(customProfile.maxDpr, 2);
  assert.equal(customProfile.stride, 1);
  assert.equal(customProfile.skyIntervalMs, 83);

  const fallbackProfile = Object.assign({}, bridge.onGameModeChanged('unsupported'));
  assert.equal(bridge.getGameMode(), 'standard');
  assert.equal(fallbackProfile.maxDpr, 2);
  assert.equal(fallbackProfile.stride, 1);
  assert.equal(fallbackProfile.skyIntervalMs, 83);
});

test('L14. Android VSync integer-stride pacing adapts to 30/60/90/120/144 Hz, runtime refresh changes, and Battery DPR scaling', async () => {
  const env = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: { overrideMinDurationMs: 100 },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: { isNativeBridgeReady: () => true },
    devicePixelRatio: 2
  });
  await env.bootFreshLaunch();
  env.advanceTime(250);
  await env.flushMicrotasks();

  const bridge = env.window.BarkitectGameModeBridge;
  const parkCanvas = env.document.getElementById('park-canvas');

  // Verify VSync integer-stride cadence matrix across refresh rates
  const expectedStrides = [
    { hz: 30, standard: 1, performance: 1, battery: 1, custom: 1 },
    { hz: 60, standard: 1, performance: 1, battery: 2, custom: 1 },
    { hz: 90, standard: 1, performance: 1, battery: 3, custom: 1 },
    { hz: 120, standard: 2, performance: 1, battery: 4, custom: 2 },
    { hz: 144, standard: 2, performance: 1, battery: 5, custom: 2 }
  ];
  for (const row of expectedStrides) {
    bridge.onDisplayRefreshChanged(row.hz);
    for (const mode of ['standard', 'performance', 'battery', 'custom']) {
      const p = Object.assign({}, bridge.onGameModeChanged(mode));
      assert.equal(p.estimatedRefreshHz, row.hz, `Expected estimatedRefreshHz=${row.hz} for ${mode}`);
      assert.equal(
        p.stride,
        row[mode],
        `Mode '${mode}' at ${row.hz} Hz must use VSync stride ${row[mode]} (got ${p.stride})`
      );
    }
  }

  // Runtime refresh-rate transitions via rolling rAF estimator (no fixed 15.2ms cutoff)
  bridge.onGameModeChanged('standard');
  bridge.onDisplayRefreshChanged(60);
  assert.equal(bridge.getProfile().stride, 1);
  // Simulate display switching dynamically to 120 Hz
  for (let i = 0; i < 9; i++) env.stepRaf(1000 / 120);
  assert.equal(bridge.getProfile().estimatedRefreshHz, 120);
  assert.equal(bridge.getProfile().stride, 2, 'Standard mode must dynamically adopt stride 2 when display shifts to 120 Hz');
  // Simulate display switching dynamically to 90 Hz (must stay stride 1 = 90 FPS, avoiding 45 FPS drop)
  for (let i = 0; i < 9; i++) env.stepRaf(1000 / 90);
  assert.equal(bridge.getProfile().estimatedRefreshHz, 90);
  assert.equal(bridge.getProfile().stride, 1, 'Standard mode must stay stride 1 on 90 Hz to avoid dropping to 45 FPS');

  // Verify Battery DPR capping (1.0x) vs Standard/Performance full 2.0x DPR on high-DPI displays
  bridge.onDisplayRefreshChanged(60);
  bridge.onGameModeChanged('standard');
  env.stepRaf(16.67);
  assert.equal(parkCanvas.width, 2560, 'Standard mode must render at 2.0x DPR (2560px)');
  assert.equal(parkCanvas.height, 1440, 'Standard mode must render at 2.0x DPR (1440px)');

  bridge.onGameModeChanged('battery');
  env.stepRaf(16.67);
  assert.equal(parkCanvas.width, 1280, 'Battery mode must cap render backbuffer at 1.0x DPR (1280px)');
  assert.equal(parkCanvas.height, 720, 'Battery mode must cap render backbuffer at 1.0x DPR (720px)');
  assert.equal(bridge.getProfile().skyIntervalMs, 250);

  bridge.onGameModeChanged('performance');
  env.stepRaf(16.67);
  assert.equal(parkCanvas.width, 2560, 'Performance mode must restore 2.0x DPR (2560px)');
  assert.equal(parkCanvas.height, 1440, 'Performance mode must restore 2.0x DPR (1440px)');
  assert.equal(bridge.getProfile().skyIntervalMs, 83);
});

test('L15. Android 13+ GameState reporting tracks boot loading, active gameplay, modals, portrait lock, and pause with deduplication', async () => {
  const reported = [];
  let releaseInit = null;

  const env = createLaunchSandbox({
    storage: createStorageMock(),
    bootHooks: {
      overrideMinDurationMs: 6000,
      deferInitComplete: (resolveInit) => { releaseInit = resolveInit; }
    },
    withServiceWorker: true,
    hasSwController: false,
    nativeBridge: {
      isNativeBridgeReady: () => true,
      reportGameState: (isLoading, mode) => {
        reported.push({ isLoading: Boolean(isLoading), mode: String(mode) });
      }
    }
  });

  // 1. Boot startup: loading=true, mode=none while launch screen is active
  await env.bootFreshLaunch();
  assert.ok(reported.length >= 1, 'Initial loading GameState must be reported during boot');
  assert.deepEqual(reported[reported.length - 1], { isLoading: true, mode: 'none' });
  assert.deepEqual(
    Object.assign({}, env.window.BarkitectGameModeBridge.getGameState()),
    { isLoading: true, mode: 'none' }
  );

  // 2. Finish initialization & reveal park: transitions to active gameplay_interruptible
  releaseInit();
  env.advanceTime(6600);
  await env.flushMicrotasks();
  assert.equal(env.QA.getState().isBootLoading, false, 'Loading screen must finish reveal after init completes');
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'gameplay_interruptible' });

  // 3. Open non-gameplay modal (Settings -> Prices directly): transitions once to none, deduplicated
  const countBeforeModal = reported.length;
  env.QA.openModal('settings');
  assert.equal(reported.length, countBeforeModal + 1);
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'none' });

  env.QA.openModal('prices');
  assert.equal(reported.length, countBeforeModal + 1, 'Switching between modals must not emit duplicate MODE_NONE reports');

  // 4. Close modal: returns to active gameplay_interruptible
  env.QA.closeModal();
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'gameplay_interruptible' });

  // 5. Portrait-blocked overlay -> MODE_NONE -> landscape resume -> MODE_GAMEPLAY_INTERRUPTIBLE
  env.QA.PauseManager.setPortraitBlocked(true);
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'none' });
  env.QA.PauseManager.setPortraitBlocked(false);
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'gameplay_interruptible' });

  // 6. Native lifecycle background pause -> MODE_NONE -> resume -> MODE_GAMEPLAY_INTERRUPTIBLE
  env.window.BarkitectApp.setPaused(true);
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'none' });
  env.window.BarkitectApp.setPaused(false);
  assert.deepEqual(reported[reported.length - 1], { isLoading: false, mode: 'gameplay_interruptible' });

  // Confirm strict deduplication across entire sequence (no consecutive identical entries)
  for (let i = 1; i < reported.length; i++) {
    const prev = reported[i - 1];
    const curr = reported[i];
    assert.notDeepEqual(curr, prev, `Duplicate consecutive GameState report at index ${i}`);
  }
});

test('L16. Simulation timing stays independent of render FPS across 30/60/90/120 Hz, irregular frames, and Game Modes while clamping long pauses', async () => {
  const baseStorageSnapshot = makeReturningParkStorage(1).snapshot();

  async function runTimeline({ mode, refreshHz, frameDeltasMs }) {
    const env = createLaunchSandbox({
      storage: createStorageMock(baseStorageSnapshot),
      bootHooks: { overrideMinDurationMs: 6000 },
      withServiceWorker: true,
      hasSwController: false,
      nativeBridge: { isNativeBridgeReady: () => true }
    });
    await env.bootFreshLaunch();
    env.advanceTime(6600);
    await env.flushMicrotasks();
    assert.equal(env.QA.getState().isBootLoading, false, 'Boot loading must complete before timed simulation run');

    const bridge = env.window.BarkitectGameModeBridge;
    bridge.onDisplayRefreshChanged(refreshHz);
    bridge.onGameModeChanged(mode);

    const st = env.QA.getState();
    st.simSpeed = 1;
    // Align frame clock before starting timed measurement
    env.stepRaf(0);

    let renderCount = 0;
    const origRender = env.ParkRenderer.render;
    env.ParkRenderer.render = function (...args) {
      renderCount += 1;
      return origRender.apply(this, args);
    };

    const startTotalDays = st.dayNumber + st.dayProgress;
    for (const dt of frameDeltasMs) {
      env.stepRaf(dt);
    }
    const endTotalDays = st.dayNumber + st.dayProgress;
    env.ParkRenderer.render = origRender;

    return {
      env,
      dayAdvance: endTotalDays - startTotalDays,
      renderCount,
      frameCount: frameDeltasMs.length
    };
  }

  const makeUniform = (hz, seconds = 10) => {
    const count = Math.round(hz * seconds);
    return Array.from({ length: count }, () => 1000 / hz);
  };
  // Exact 10,000 ms composed of irregular foreground frame deltas including >50ms hitches (75ms, 95ms, 105ms, 120ms)
  const irregularCycle = [10, 18, 42, 75, 120, 35, 95, 105]; // sums to 500 ms
  const irregular10s = Array.from({ length: 20 }, () => irregularCycle).flat();

  const baseline60Std = await runTimeline({ mode: 'standard', refreshHz: 60, frameDeltasMs: makeUniform(60) });
  assert.ok(baseline60Std.dayAdvance > 0.01, 'Baseline 60 Hz Standard simulation must advance game time');

  const scenarios = [
    { name: '30 Hz Standard', mode: 'standard', refreshHz: 30, frameDeltasMs: makeUniform(30) },
    { name: '30 Hz Battery', mode: 'battery', refreshHz: 30, frameDeltasMs: makeUniform(30) },
    { name: '60 Hz Battery', mode: 'battery', refreshHz: 60, frameDeltasMs: makeUniform(60) },
    { name: '90 Hz Standard', mode: 'standard', refreshHz: 90, frameDeltasMs: makeUniform(90) },
    { name: '90 Hz Performance', mode: 'performance', refreshHz: 90, frameDeltasMs: makeUniform(90) },
    { name: '90 Hz Battery', mode: 'battery', refreshHz: 90, frameDeltasMs: makeUniform(90) },
    { name: '120 Hz Standard', mode: 'standard', refreshHz: 120, frameDeltasMs: makeUniform(120) },
    { name: '120 Hz Performance', mode: 'performance', refreshHz: 120, frameDeltasMs: makeUniform(120) },
    { name: '120 Hz Battery', mode: 'battery', refreshHz: 120, frameDeltasMs: makeUniform(120) },
    { name: 'Irregular (>50ms hitches) Standard', mode: 'standard', refreshHz: 60, frameDeltasMs: irregular10s },
    { name: 'Irregular (>50ms hitches) Battery', mode: 'battery', refreshHz: 60, frameDeltasMs: irregular10s }
  ];

  const results = new Map();
  for (const sc of scenarios) {
    const res = await runTimeline(sc);
    results.set(sc.name, res);
    assert.ok(
      Math.abs(res.dayAdvance - baseline60Std.dayAdvance) < 0.0005,
      `${sc.name} simulation elapsed time (${res.dayAdvance.toFixed(6)}) must match 60 Hz Standard (${baseline60Std.dayAdvance.toFixed(6)}) without discarding time`
    );
  }

  // Verify render throttling reduces draw calls as designed while simulation remained identical
  assert.equal(baseline60Std.renderCount, 600, '60 Hz Standard renders every frame (60 FPS)');
  assert.equal(results.get('60 Hz Battery').renderCount, 300, '60 Hz Battery renders half of frames (30 FPS)');
  assert.equal(results.get('90 Hz Standard').renderCount, 900, '90 Hz Standard renders at native 90 FPS (stride 1)');
  assert.equal(results.get('90 Hz Battery').renderCount, 300, '90 Hz Battery renders 1/3 of frames (30 FPS)');
  assert.equal(results.get('120 Hz Performance').renderCount, 1200, '120 Hz Performance renders native 120 FPS (stride 1)');
  assert.equal(results.get('120 Hz Standard').renderCount, 600, '120 Hz Standard renders 1/2 of frames (60 FPS)');
  assert.equal(results.get('120 Hz Battery').renderCount, 300, '120 Hz Battery renders 1/4 of frames (30 FPS)');

  // Verify long pause clamping (5000 ms gap caps at MAX_FOREGROUND_CATCHUP = 0.25s, never jumps 5s)
  const pauseEnv = baseline60Std.env;
  const st = pauseEnv.QA.getState();
  const perSecondDayRate = baseline60Std.dayAdvance / 10;
  const beforeLongGap = st.dayNumber + st.dayProgress;
  pauseEnv.stepRaf(5000);
  const longGapDelta = (st.dayNumber + st.dayProgress) - beforeLongGap;
  assert.ok(
    Math.abs(longGapDelta - perSecondDayRate * 0.25) < 0.0005,
    `5000 ms stall must clamp cleanly to 0.25s catch-up (got ${(longGapDelta / perSecondDayRate).toFixed(3)}s)`
  );

  // Verify backgrounded app advances 0s of simulation time
  pauseEnv.window.BarkitectApp.setPaused(true);
  const beforeBgGap = st.dayNumber + st.dayProgress;
  pauseEnv.stepRaf(5000);
  const bgGapDelta = (st.dayNumber + st.dayProgress) - beforeBgGap;
  assert.equal(bgGapDelta, 0, 'Backgrounded app must advance zero simulation time');
});
