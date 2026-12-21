import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const VIEW_W = 1280;
const VIEW_H = 720;

const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

// Inject a non-destructive in-memory QA inspection hook without altering docs/game.js on disk.
const qaHookSnippet = `
  B.__QA__ = {
    getState: () => state,
    getNavCache: () => navCache,
    getPendingHire: () => pendingHireCandidate,
    getPendingImport: () => pendingImportCandidate,
    activePark,
    CATALOG,
    ENFORCEMENT,
    PauseManager,
    TutorialGate,
    isTutorialActive,
    confirmTutorialIntro,
    completeTutorialStep,
    advanceTutorialContinue: typeof advanceTutorialContinue === 'function' ? advanceTutorialContinue : null,
    structureTierCost,
    structureUpgradeCost,
    structureSellRefund,
    fenceSellRefund,
    pathSellRefund,
    emergencyRepairCost,
    nextPlotCost,
    staffUpgradeCost,
    staffMarketWage,
    staffEffectiveWage,
    payrollInstallmentAmount,
    fairAdmissionFee,
    evaluateAdmissionFeedback,
    evaluateStructurePriceValue,
    calculateSameDayPoopFine,
    recordLitterFine,
    resolveAppealOffer,
    enterStructureNow,
    spawnVisitor,
    simulateTick,
    onNewDay,
    generateMonthlyGuestSummary,
    setTool,
    handleCanvasTap,
    requestHireStaff,
    confirmPendingHire,
    cancelPendingHire,
    buyPlot,
    selectOrUnlockPark,
    openModal,
    closeModal,
    renderInspector,
    renderDockStrip,
    updateHud,
    rebuildNav,
    assignAttendants,
    saveState,
    exportCurrentSave,
    handleRawImportedSave,
    applyConfirmedImport,
    executeConfirmedReset
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__QA__'), 'Failed to attach in-memory QA hook to game.js copy');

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

function createMockCanvasContext() {
  return {
    save() {}, restore() {}, scale() {}, clearRect() {}, fillRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    ellipse() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {},
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt',
    lineJoin: 'miter', globalAlpha: 1, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic'
  };
}

function createMockElement(tagName, registry, attrs = {}) {
  const listeners = new Map();
  const children = [];
  const dataset = {};
  const classList = createClassList((attrs.class || '').split(/\s+/));
  let _innerHTML = '';
  let _textContent = '';

  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      dataset[camel] = v;
    }
  }

  const el = {
    tagName: tagName.toUpperCase(),
    id: attrs.id || '',
    className: attrs.class || '',
    classList,
    dataset,
    style: { setProperty() {} },
    disabled: 'disabled' in attrs,
    width: VIEW_W,
    height: VIEW_H,
    value: attrs.value !== undefined ? String(attrs.value) : '',
    min: attrs.min !== undefined ? String(attrs.min) : '',
    max: attrs.max !== undefined ? String(attrs.max) : '',
    onclick: null,
    oninput: null,
    onchange: null,
    children,
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: VIEW_W, height: VIEW_H, right: VIEW_W, bottom: VIEW_H };
    },
    getContext() {
      if (!el._ctx2d) el._ctx2d = createMockCanvasContext();
      return el._ctx2d;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(type, ev = {}) {
      const eventObj = {
        type,
        target: ev.target || el,
        preventDefault() {},
        stopPropagation() {},
        ...ev
      };
      if (type === 'click' && typeof el.onclick === 'function') el.onclick(eventObj);
      if (type === 'input' && typeof el.oninput === 'function') el.oninput(eventObj);
      if (type === 'change' && typeof el.onchange === 'function') el.onchange(eventObj);
      for (const fn of (listeners.get(type) || [])) fn(eventObj);
    },
    click() { el.dispatchEvent('click', { target: el }); },
    querySelectorAll(selector) { return matchSelector(children, selector); },
    querySelector(selector) { return matchSelector(children, selector)[0] || null; },
    get textContent() { return _textContent; },
    set textContent(v) { _textContent = String(v ?? ''); },
    get innerHTML() { return _innerHTML; },
    set innerHTML(html) {
      _innerHTML = String(html || '');
      children.length = 0;
      const tagRe = /<(button|div|span|input)\b([^>]*)>/gi;
      let m;
      while ((m = tagRe.exec(_innerHTML)) !== null) {
        const tag = m[1];
        const rawAttrs = m[2] || '';
        const parsed = {};
        const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
        let am;
        while ((am = attrRe.exec(rawAttrs)) !== null) {
          parsed[am[1]] = am[2];
        }
        if (/\bdisabled\b/.test(rawAttrs)) parsed.disabled = 'true';
        const child = createMockElement(tag, registry, parsed);
        children.push(child);
        if (parsed.id) registry.set(parsed.id, child);
      }
    }
  };

  if (attrs.id) registry.set(attrs.id, el);
  return el;
}

function matchSingleSelector(el, sel) {
  const s = sel.trim();
  if (!s) return false;
  if (s.startsWith('#')) return el.id === s.slice(1);
  if (s.startsWith('.')) return el.classList.contains(s.slice(1));
  const attrEq = s.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
  if (attrEq) {
    const attr = attrEq[1];
    const val = attrEq[2];
    if (attr.startsWith('data-')) {
      const camel = attr.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      return String(el.dataset[camel] ?? '') === val;
    }
    return false;
  }
  const attrOnly = s.match(/^\[([a-zA-Z0-9_-]+)\]$/);
  if (attrOnly) {
    const attr = attrOnly[1];
    if (attr.startsWith('data-')) {
      const camel = attr.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      return el.dataset[camel] !== undefined;
    }
    return false;
  }
  return el.tagName.toLowerCase() === s.toLowerCase();
}

function matchSelector(list, selector) {
  const parts = selector.split(',').map((p) => p.trim()).filter(Boolean);
  const out = [];
  for (const el of list) {
    for (const p of parts) {
      const tokens = p.split(/\s+/);
      const last = tokens[tokens.length - 1];
      if (matchSingleSelector(el, last)) {
        out.push(el);
        break;
      }
    }
  }
  return out;
}

function createStorage(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    _store: store,
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); }
  };
}

function bootGameEnv(options = {}) {
  const storage = options.storage || createStorage(options.storageSeed || {});
  const registry = new Map();
  const staticElements = [];
  const docListeners = new Map();
  const winListeners = new Map();
  const toasts = [];
  let savedBlobCount = 0;

  const ensureId = (id, tag = 'div', extraAttrs = {}) => {
    if (registry.has(id)) return registry.get(id);
    const el = createMockElement(tag, registry, { id, ...extraAttrs });
    staticElements.push(el);
    return el;
  };

  [
    ['sky-canvas', 'canvas'], ['gl-canvas', 'canvas'], ['park-canvas', 'canvas'],
    ['hud-cash', 'span'], ['hud-rating', 'span'], ['hud-rating-fill', 'div'],
    ['hud-park-name', 'span'], ['hud-weather-ico', 'span'], ['hud-day', 'span'],
    ['badge-inv', 'span'], ['badge-social', 'span'], ['badge-guests', 'span'],
    ['badge-banned', 'span'], ['badge-staff', 'span'], ['rail-pull-dot', 'span'],
    ['tool-banner', 'div'], ['tool-banner-text', 'span'], ['tool-rotate-btn', 'button'],
    ['tool-cancel-btn', 'button'], ['rotate-confirm-bar', 'div'], ['rotate-bar-title', 'span'],
    ['rotate-bar-dir', 'span'], ['rotate-step-left', 'button'], ['rotate-step-right', 'button'],
    ['rotate-confirm-btn', 'button'], ['rotate-cancel-btn', 'button'],
    ['toast-banner', 'div'], ['tutorial-card', 'div'], ['tutorial-step-badge', 'span'],
    ['tutorial-reward-badge', 'span'], ['tutorial-title', 'div'], ['tutorial-body', 'div'],
    ['tutorial-progress-fill', 'div'], ['tutorial-progress-text', 'span'],
    ['tutorial-confirm-row', 'div'], ['tutorial-confirm-btn', 'button'],
    ['tutorial-continue-row', 'div'], ['tutorial-complete-pill', 'span'], ['tutorial-continue-btn', 'button'],
    ['tutorial-back-btn', 'button'], ['tutorial-next-btn', 'button'], ['tutorial-skip-btn', 'button'],
    ['tutorial-spotlight', 'div'],
    ['inspector-card', 'div'], ['insp-title', 'div'], ['insp-subtitle', 'div'],
    ['insp-body', 'div'], ['insp-close', 'button'],
    ['modal-overlay', 'div'], ['modal-title', 'div'], ['modal-subtitle', 'div'],
    ['modal-icon', 'span'], ['modal-body', 'div'], ['modal-close', 'button'],
    ['side-rail', 'div'], ['rail-toggle', 'button'], ['rail-expand-tab', 'button'],
    ['bottom-dock', 'div'], ['dock-panel', 'div'], ['dock-items-strip', 'div'],
    ['dock-tab-title', 'span'], ['dock-collapse-btn', 'button'], ['dock-expand-pill', 'button'],
    ['btn-camera-settings', 'button'], ['btn-photo-mode', 'button'], ['btn-install-app', 'button'],
    ['photo-overlay', 'div'], ['photo-grid-lines', 'div'], ['btn-photo-exit', 'button'],
    ['btn-photo-grid', 'button'], ['btn-photo-snap', 'button'],
    ['save-import-file-input', 'input'], ['portrait-lock-overlay', 'div']
  ].forEach(([id, tag]) => ensureId(id, tag));

  ['0', '1', '2', '3'].forEach((spd) => {
    staticElements.push(createMockElement('button', registry, { class: 'speed-btn', 'data-speed': spd }));
  });
  ['paths', 'fences', 'attractions', 'amenities', 'staff', 'land', 'finances'].forEach((tab) => {
    staticElements.push(createMockElement('button', registry, { class: 'dock-tab', 'data-tab': tab }));
    staticElements.push(createMockElement('button', registry, { class: 'compact-tab-btn', 'data-compact-tab': tab }));
  });
  ['inventory', 'prices', 'staffRoster', 'ledger', 'social', 'visitors', 'banned', 'gallery', 'analytics', 'settings'].forEach((m) => {
    staticElements.push(createMockElement('button', registry, { class: 'rail-btn', 'data-modal': m }));
  });
  ['bulldoze', 'relocate'].forEach((t) => {
    staticElements.push(createMockElement('button', registry, { class: 'dock-action-btn', 'data-tool': t }));
  });

  const toastEl = registry.get('toast-banner');
  Object.defineProperty(toastEl, 'textContent', {
    get() { return toastEl._t || ''; },
    set(v) {
      toastEl._t = String(v ?? '');
      if (toastEl._t) toasts.push(toastEl._t);
    }
  });

  const documentObj = {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    body: Object.assign(createMockElement('body', registry), { appendChild() {}, removeChild() {} }),
    getElementById(id) { return ensureId(id); },
    createElement(tag) {
      const el = createMockElement(tag, registry);
      el.click = () => { savedBlobCount++; };
      return el;
    },
    querySelectorAll(sel) {
      const all = [...staticElements];
      for (const el of registry.values()) {
        if (!all.includes(el)) all.push(el);
        for (const c of el.children) if (!all.includes(c)) all.push(c);
      }
      return matchSelector(all, sel);
    },
    querySelector(sel) { return documentObj.querySelectorAll(sel)[0] || null; },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  let rafCallback = null;
  let nowMs = 1000;
  const windowObj = {
    innerWidth: VIEW_W,
    innerHeight: VIEW_H,
    devicePixelRatio: 1,
    location: { reload() {} },
    localStorage: storage,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL() {} },
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(type, ev = {}) {
      for (const fn of (winListeners.get(type) || [])) fn(ev);
    },
    requestAnimationFrame(cb) { rafCallback = cb; return 1; },
    setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {}
  };
  windowObj.window = windowObj;
  windowObj.document = documentObj;
  windowObj.scrollTo = () => {};
  windowObj.performance = { now: () => nowMs };
  windowObj.navigator = { userAgent: 'Mozilla/5.0 Android', vibrate() {} };
  windowObj.screen = { orientation: { type: 'landscape-primary', lock: () => Promise.resolve(), addEventListener() {} } };
  windowObj.matchMedia = () => ({ matches: false, addEventListener() {} });
  windowObj.ResizeObserver = class { observe() {} disconnect() {} };
  if (options.nativeBridge) windowObj.BarkitectNativeSave = options.nativeBridge;

  // Deterministic PRNG helper if requested
  let rngSeed = options.rngSeed || null;
  const customMath = Object.create(Math);
  if (rngSeed !== null) {
    let s = rngSeed >>> 0;
    customMath.random = () => {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  const sandbox = {
    window: windowObj,
    document: documentObj,
    localStorage: storage,
    navigator: windowObj.navigator,
    screen: windowObj.screen,
    matchMedia: windowObj.matchMedia,
    performance: windowObj.performance,
    ResizeObserver: windowObj.ResizeObserver,
    URL: windowObj.URL,
    Blob: windowObj.Blob,
    requestAnimationFrame: windowObj.requestAnimationFrame,
    setTimeout, clearTimeout,
    setInterval: () => 1, clearInterval() {},
    console,
    Math: customMath,
    Date, JSON, Object, Array, Number, String, Boolean, Set, Map, RegExp, Error, Promise, parseInt, parseFloat, isNaN, isFinite
  };
  vm.createContext(sandbox);
  for (const [name, src] of [
    ['nav.js', navSrc],
    ['save_system.js', saveSrc],
    ['staff_system.js', staffSrc],
    ['rotation_controller.js', rotSrc],
    ['render.js', renderSrc],
    ['game.js', gameSrc]
  ]) {
    vm.runInContext(src, sandbox, { filename: name });
  }

  for (const fn of (winListeners.get('DOMContentLoaded') || [])) fn();

  const B = windowObj.Barkitect;
  const QA = B.__QA__;
  assert.ok(QA, 'QA hook did not initialize');

  function tapWorld(wx, wy) {
    const park = QA.activePark();
    const pt = B.IsoMath.worldToScreen(wx, wy, 0, park.camera, VIEW_W, VIEW_H);
    QA.handleCanvasTap(pt.x, pt.y, VIEW_W, VIEW_H);
  }

  function advanceFullDay(steps = 150) {
    const st = QA.getState();
    const park = QA.activePark();
    const dt = QA.ENFORCEMENT.DAY_DURATION_SECONDS / steps;
    const targetDay = st.dayNumber + 1;
    let guard = 0;
    while (st.dayNumber < targetDay && guard < steps + 12) {
      if (park.pendingBanEscalationProfileId) {
        park.pendingBanEscalationProfileId = null;
        if (st.activeModal === 'fourthBanEscalation') QA.closeModal();
      }
      if (st.simSpeed === 0 && st.preDecisionSpeed !== null && st.activeModal === 'fourthBanEscalation') {
        st.preDecisionSpeed = null;
        st.simSpeed = 1;
      }
      if (st.simSpeed === 0) st.simSpeed = 1;
      QA.simulateTick(dt);
      guard++;
    }
  }

  function setupSandboxPark({ cash = 5000, finishTutorial = true } = {}) {
    const st = QA.getState();
    if (finishTutorial) {
      st.tutorialStep = 12;
      st.tutorialIntroConfirmed = true;
      st.tutorialAwaitingContinue = false;
      st.simSpeed = 1;
    }
    st.cash = cash;
    QA.updateHud();
    return { st, park: QA.activePark() };
  }

  function buildValidEnclosure(park, originX = 14, originY = 14, w = 3, h = 2, tier = 1) {
    for (let x = originX; x < originX + w; x++) {
      park.fences[B.IsoMath.edgeKey(x, originY, true)] = { x, y: originY, horizontal: true, tier, isGate: false };
      park.fences[B.IsoMath.edgeKey(x, originY + h, true)] = { x, y: originY + h, horizontal: true, tier, isGate: false };
    }
    for (let y = originY; y < originY + h; y++) {
      park.fences[B.IsoMath.edgeKey(originX, y, false)] = { x: originX, y, horizontal: false, tier, isGate: false };
      park.fences[B.IsoMath.edgeKey(originX + w, y, false)] = { x: originX + w, y, horizontal: false, tier, isGate: false };
    }
    QA.rebuildNav();
  }

  return {
    window: windowObj,
    document: documentObj,
    storage,
    B,
    QA,
    toasts,
    getSavedBlobCount: () => savedBlobCount,
    getRafCallback: () => rafCallback,
    tapWorld,
    advanceFullDay,
    setupSandboxPark,
    buildValidEnclosure,
    el: (id) => documentObj.getElementById(id)
  };
}

// ============================================================================
// 1. TRANSACTION INTEGRITY (T1 – T10)
// ============================================================================

test('T1. New game starts with $0 cash, $8 default admission, and zeroed daily ledgers', () => {
  const env = bootGameEnv();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  assert.equal(st.cash, 0);
  assert.equal(st.dayNumber, 1);
  assert.equal(park.admissionFee, 8);
  assert.equal(park.todayIncome.admission, 0);
  assert.equal(park.todayIncome.rides, 0);
  assert.equal(park.todayIncome.shops, 0);
  assert.equal(park.todayIncome.fines, 0);
  assert.equal(park.todayExpense.wages, 0);
  assert.equal(park.todayExpense.upkeep, 0);
  assert.equal(park.todayExpense.builds, 0);
  assert.equal(park.payrollQuartersPaidToday, 0);
  assert.equal(env.el('hud-cash').textContent, '$ 0');
});

test('T2. Successful construction purchases deduct exact catalog prices and log to todayExpense.builds', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 2000 });
  const pathCost = env.QA.CATALOG.PATH_TIERS[0].cost; // 10
  const fenceCost = env.QA.CATALOG.FENCE_TIERS[0].cost; // 12
  const gateCost = env.QA.CATALOG.FENCE_TIERS[0].gateCost; // 30
  const waterCost = env.QA.CATALOG.STRUCTURES.WATER_BOWL.cost; // 90

  // Path
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(16.5, 20.5);
  assert.equal(st.cash, 2000 - pathCost);
  assert.equal(park.todayExpense.builds, pathCost);

  // Fence
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  env.tapWorld(14.5, 14.02);
  assert.equal(st.cash, 2000 - pathCost - fenceCost);
  assert.equal(park.todayExpense.builds, pathCost + fenceCost);

  // Complete enclosure manually then place Gate on enclosure perimeter
  env.buildValidEnclosure(park, 14, 14, 3, 2, 1);
  const cashBeforeGate = st.cash;
  const buildsBeforeGate = park.todayExpense.builds;
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: true });
  env.tapWorld(15.5, 16.02);
  assert.equal(st.cash, cashBeforeGate - gateCost);
  assert.equal(park.todayExpense.builds, buildsBeforeGate + gateCost);

  // Structure
  const cashBeforeStruct = st.cash;
  const buildsBeforeStruct = park.todayExpense.builds;
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  assert.equal(st.cash, cashBeforeStruct - waterCost);
  assert.equal(park.todayExpense.builds, buildsBeforeStruct + waterCost);
});

test('T3. Insufficient funds rejects every purchase type with zero balance deduction', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 5 });

  // Path ($10)
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(16.5, 20.5);
  assert.equal(st.cash, 5);
  assert.equal(Object.keys(park.pathTiles).length, 0);

  // Fence ($12)
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  env.tapWorld(14.5, 14.02);
  assert.equal(st.cash, 5);
  assert.equal(Object.keys(park.fences).length, 0);

  // Structure ($90)
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  assert.equal(st.cash, 5);
  assert.equal(park.structures.length, 0);

  // Staff hire ($140)
  env.QA.requestHireStaff('SCOOPER');
  const token = env.QA.getPendingHire().token;
  assert.equal(env.QA.confirmPendingHire(token), false);
  assert.equal(st.cash, 5);
  assert.equal(park.staff.length, 0);
  env.QA.cancelPendingHire();

  // Land parcel ($1,300)
  env.QA.buyPlot(1, 0);
  assert.equal(st.cash, 5);
  assert.equal(park.ownedPlots.length, 1);

  // Park unlock ($18,000)
  park.rating = 4.0;
  env.QA.selectOrUnlockPark('LAKESIDE_RETREAT');
  assert.equal(st.cash, 5);
  assert.equal(st.parks.LAKESIDE_RETREAT.unlocked, false);
});

test('T4. Cancelled purchases (hire cancel, build cancel) deduct $0 and leave clean state', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 500 });

  // Start hire modal, cancel it
  env.QA.requestHireStaff('CLEANER');
  assert.ok(env.QA.getPendingHire());
  env.QA.cancelPendingHire();
  assert.equal(st.cash, 500);
  assert.equal(park.staff.length, 0);
  assert.equal(park.todayExpense.builds, 0);

  // Enter structure tool, cancel without tapping
  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.QA.setTool({ kind: 'inspect' });
  assert.equal(st.cash, 500);
  assert.equal(park.structures.length, 0);
});

test('T5. [AUDIT] Duplicate transaction prevention on hire confirmation, selling, and emergency repair', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 2000 });

  // 1. Hire confirm double-call with same token must only hire & charge once
  env.QA.requestHireStaff('SCOOPER');
  const tok = env.QA.getPendingHire().token;
  assert.equal(env.QA.confirmPendingHire(tok), true);
  assert.equal(env.QA.confirmPendingHire(tok), false);
  assert.equal(park.staff.length, 1);
  assert.equal(st.cash, 2000 - 140);

  // 2. Build a Water Bowl ($90), damage it, then fire inspector repair button twice rapidly
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  const wb = park.structures[0];
  wb.condition = 40;
  wb.isBroken = true;
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  const repairBtn = env.el('insp-repair');
  const repCost = env.QA.emergencyRepairCost(wb);
  const cashBeforeRepair = st.cash;
  repairBtn.click();
  // Second rapid click on same stale button reference before modal/card hides
  repairBtn.click();
  assert.equal(
    st.cash,
    cashBeforeRepair - repCost,
    `Duplicate rapid repair click must NOT charge twice! Expected ${cashBeforeRepair - repCost}, got ${st.cash}`
  );

  // 3. Fire inspector sell button twice rapidly on same structure
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  const sellBtn = env.el('insp-sell');
  const refund = env.QA.structureSellRefund(wb.type, wb.tier);
  const cashBeforeSell = st.cash;
  sellBtn.click();
  sellBtn.click();
  assert.equal(
    st.cash,
    cashBeforeSell + refund,
    `Duplicate rapid sell click must NOT grant duplicate refund! Expected ${cashBeforeSell + refund}, got ${st.cash}`
  );
});

test('T6. Exact 60% sell & bulldoze refunds for structures (T1-T5), fences, gates, and paths', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 5000 });

  // Verify mathematical formulas across tiers
  assert.equal(env.QA.structureSellRefund('WATER_BOWL', 1), Math.floor(90 * 0.6)); // 54
  assert.equal(env.QA.structureSellRefund('PUPPY_SLIDE', 2), Math.floor(Math.floor(480 * 2.1) * 0.6)); // 604
  assert.equal(env.QA.fenceSellRefund(1, false), Math.floor(12 * 0.6)); // 7
  assert.equal(env.QA.fenceSellRefund(1, true), Math.floor(30 * 0.6)); // 18
  assert.equal(env.QA.pathSellRefund(1), Math.floor(10 * 0.6)); // 6

  // Bulldoze structure
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  const afterBuildCash = st.cash;
  env.QA.setTool({ kind: 'bulldoze' });
  env.tapWorld(19.5, 19.5);
  assert.equal(st.cash, afterBuildCash + 54);
  assert.equal(park.structures.length, 0);

  // Bulldoze path
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(16.5, 20.5);
  const afterPathCash = st.cash;
  env.QA.setTool({ kind: 'bulldoze' });
  env.tapWorld(16.5, 20.5);
  assert.equal(st.cash, afterPathCash + 6);

  // Bulldoze fence
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  env.tapWorld(14.5, 14.02);
  const afterFenceCash = st.cash;
  env.QA.setTool({ kind: 'bulldoze' });
  env.tapWorld(14.5, 14.02);
  assert.equal(st.cash, afterFenceCash + 7);
});

test('T7. [AUDIT] All capital expenditures (inspector repair, inspector/inventory upgrades, park unlocks) log to todayExpense.builds & save', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 50000 });
  park.rating = 4.0;

  // Build Water Bowl ($90)
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  const wb = park.structures[0];
  let expectedBuilds = 90;
  assert.equal(park.todayExpense.builds, expectedBuilds);

  // 1. Inspector Repair
  wb.condition = 40;
  wb.isBroken = true;
  const repCost = env.QA.emergencyRepairCost(wb);
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  env.el('insp-repair').click();
  expectedBuilds += repCost;
  assert.equal(
    park.todayExpense.builds,
    expectedBuilds,
    `Inspector repair ($${repCost}) must log to todayExpense.builds! Expected ${expectedBuilds}, got ${park.todayExpense.builds}`
  );

  // 2. Inspector Upgrade (T1 -> T2)
  const upg1 = env.QA.structureUpgradeCost(wb.type, wb.tier);
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  env.el('insp-upg').click();
  expectedBuilds += upg1;
  assert.equal(
    park.todayExpense.builds,
    expectedBuilds,
    `Inspector upgrade ($${upg1}) must log to todayExpense.builds! Expected ${expectedBuilds}, got ${park.todayExpense.builds}`
  );

  // 3. Inventory Upgrade (T2 -> T3)
  const upg2 = env.QA.structureUpgradeCost(wb.type, wb.tier);
  env.QA.openModal('inventory');
  const invUpgBtn = env.el('modal-body').querySelector(`[data-upg-s="${wb.id}"]`);
  invUpgBtn.click();
  expectedBuilds += upg2;
  assert.equal(
    park.todayExpense.builds,
    expectedBuilds,
    `Inventory upgrade ($${upg2}) must log to todayExpense.builds! Expected ${expectedBuilds}, got ${park.todayExpense.builds}`
  );

  // 4. Park Unlock ($18,000 for Lakeside Retreat)
  const unlockCost = env.QA.CATALOG.PARKS.LAKESIDE_RETREAT.unlockCost;
  env.QA.selectOrUnlockPark('LAKESIDE_RETREAT');
  expectedBuilds += unlockCost;
  assert.equal(
    park.todayExpense.builds,
    expectedBuilds,
    `Park unlock ($${unlockCost}) must log to todayExpense.builds! Expected ${expectedBuilds}, got ${park.todayExpense.builds}`
  );
});

test('T8. [AUDIT] Replacing an existing path or fence with a different tier credits salvage refund (no silent overcharge)', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 1000 });
  park.rating = 3.0;

  // Place Tier 1 Dirt Trail ($10)
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(16.5, 20.5);
  assert.equal(st.cash, 990);

  // Upgrade same tile directly to Tier 2 Crushed Gravel ($25)
  // Expect salvage credit of 60% of Tier 1 ($6) so net cost is $19 (same as bulldoze + place), never full $25 loss
  env.QA.setTool({ kind: 'path', tier: 2 });
  env.tapWorld(16.5, 20.5);
  const expectedNetPathUpgrade = 25 - env.QA.pathSellRefund(1); // 19
  assert.equal(
    st.cash,
    990 - expectedNetPathUpgrade,
    `Overwriting T1 path with T2 should credit T1 salvage ($6) for net $${expectedNetPathUpgrade} (got net $${990 - st.cash})`
  );
});

test('T9. [AUDIT] Land parcel cost applies park landCostMultiplier consistently in Dock UI and buyPlot()', () => {
  const env = bootGameEnv();
  const { st } = env.setupSandboxPark({ cash: 100000 });
  st.parks.NEIGHBORHOOD_MEADOW.rating = 5.0;
  env.QA.selectOrUnlockPark('LAKESIDE_RETREAT');
  const lakeside = env.QA.activePark();
  const mult = env.QA.CATALOG.PARKS.LAKESIDE_RETREAT.landCostMultiplier; // 1.35
  const baseCost = 850 + lakeside.ownedPlots.length * 450; // 1300
  const expectedCost = Math.round(baseCost * mult); // 1755

  assert.equal(
    env.QA.nextPlotCost(lakeside),
    expectedCost,
    `Lakeside Retreat land parcel should apply ${mult}x landCostMultiplier (expected $${expectedCost}, got $${env.QA.nextPlotCost(lakeside)})`
  );
});

test('T10. Moving structures or entrance gate costs $0 and never duplicates or leaks cash', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 1000 });
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  const cashAfterBuild = st.cash;
  const buildsAfterBuild = park.todayExpense.builds;

  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  env.tapWorld(19.5, 19.5);
  env.tapWorld(20.5, 19.5);
  assert.equal(st.cash, cashAfterBuild);
  assert.equal(park.todayExpense.builds, buildsAfterBuild);
});

// ============================================================================
// 2. DAILY INCOME, EXPENSES & PAUSE ISOLATION (D11 – D19)
// ============================================================================

test('D11. Visitor gate admission (1x normal and 2x penalty) updates cash and todayIncome.admission accurately', () => {
  const env = bootGameEnv({ rngSeed: 42 });
  const { st, park } = env.setupSandboxPark({ cash: 100 });
  park.admissionFee = 12;

  // Normal guest
  park.guestProfiles[0].permanentDoubleEntry = false;
  park.guestProfiles = [park.guestProfiles[0]];
  env.QA.spawnVisitor(park);
  assert.equal(st.cash, 112);
  assert.equal(park.todayIncome.admission, 12);

  // Double-entry penalty guest
  park.visitors = [];
  park.guestProfiles[0].permanentDoubleEntry = true;
  env.QA.spawnVisitor(park);
  assert.equal(st.cash, 112 + 24);
  assert.equal(park.todayIncome.admission, 12 + 24);
});

test('D12. Paid rides and concessions credit cash, todayIncome (rides vs shops), and structure revenue counters', () => {
  const env = bootGameEnv({ rngSeed: 7 });
  const { st, park } = env.setupSandboxPark({ cash: 2000 });

  // Place Puppy Slide (paid ride, default $7) & Treat Stand (concession, default $6) & Water Bowl (free $0)
  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.tapWorld(14.5, 14.5);
  env.QA.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  env.tapWorld(19.5, 14.5);
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(21.5, 14.5);

  const slide = park.structures.find((s) => s.type === 'PUPPY_SLIDE');
  const stand = park.structures.find((s) => s.type === 'TREAT_STAND');
  const bowl = park.structures.find((s) => s.type === 'WATER_BOWL');

  env.QA.spawnVisitor(park);
  const v = park.visitors[0];
  const cashStart = st.cash;

  env.QA.enterStructureNow(v, slide, park);
  assert.equal(st.cash, cashStart + slide.price);
  assert.equal(park.todayIncome.rides, slide.price);
  assert.equal(slide.revToday, slide.price);
  assert.equal(slide.totalRevenue, slide.price);

  env.QA.enterStructureNow(v, stand, park);
  assert.equal(st.cash, cashStart + slide.price + stand.price);
  assert.equal(park.todayIncome.shops, stand.price);
  assert.equal(stand.revToday, stand.price);
  assert.equal(stand.totalRevenue, stand.price);

  env.QA.enterStructureNow(v, bowl, park);
  assert.equal(st.cash, cashStart + slide.price + stand.price);
  assert.equal(bowl.revToday, 0);
});

test('D13. Escalating same-day litter fines and ban appeal fees credit cash, todayIncome.fines, and lifetime counters', () => {
  const env = bootGameEnv({ rngSeed: 11 });
  const { st, park } = env.setupSandboxPark({ cash: 100 });
  env.QA.spawnVisitor(park);
  const v = park.visitors[0];
  const cashStart = st.cash;

  // Trigger 3 same-day fines ($15, $30, $60)
  const expectedFines = [15, 30, 60];
  let sumFines = 0;
  for (const exp of expectedFines) {
    const res = env.QA.recordLitterFine(park, v, st.dayNumber);
    assert.equal(res.fineAmount, exp);
    st.cash += res.fineAmount;
    park.todayIncome.fines += res.fineAmount;
    sumFines += res.fineAmount;
  }
  assert.equal(park.totalFinesCollected, sumFines);
  assert.equal(park.todayIncome.fines, sumFines);

  // 4th strike bans guest ($120), then resolve an appeal at base offer
  const res4 = env.QA.recordLitterFine(park, v, st.dayNumber);
  assert.equal(res4.newlyBanned, true);
  const banned = park.bannedGuests[0];
  banned.activeAppeal = { baseOffer: 95, message: 'Sorry!' };
  const cashBeforeAppeal = st.cash;
  const appRes = env.QA.resolveAppealOffer(park, banned.profileId, 95, false);
  assert.equal(appRes.accepted, true);
  assert.equal(st.cash, cashBeforeAppeal + 95);
  assert.equal(park.totalBanFeesCollected, 95);
  assert.equal(park.todayIncome.fines, sumFines + 95);
});

test('D14. Quarter-day payroll (4 installments) sums exactly to daily wages with zero rounding drift or double-charging', () => {
  const env = bootGameEnv({ rngSeed: 123 });
  const { st, park } = env.setupSandboxPark({ cash: 2000 });
  // Set admission to $0 so visitor spawns don't confound cash delta
  park.admissionFee = 0;

  // Test indivisible wage totals (e.g. 26 + 48 + 55 = 129 -> quarters 33, 32, 32, 32 = 129)
  park.staff.push(
    { id: 'e1', name: 'A', role: 'SCOOPER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] },
    { id: 'e2', name: 'B', role: 'CLEANER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] },
    { id: 'e3', name: 'C', role: 'ATTENDANT', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] }
  );
  const expectedWages = 26 + 48 + 55; // 129
  const qSum = [0, 1, 2, 3].reduce((acc, q) => acc + env.QA.payrollInstallmentAmount(expectedWages, q), 0);
  assert.equal(qSum, expectedWages);

  const cashStart = st.cash;
  env.advanceFullDay(150);
  const log = park.payrollLog[0];
  assert.equal(log.day, 1);
  assert.equal(log.wages, expectedWages);
  assert.equal(log.upkeep, 0);
  const day2InProgress =
    (park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + park.todayIncome.fines) -
    (park.todayExpense.wages || 0);
  assert.equal(st.cash, cashStart - expectedWages + log.revenue + day2InProgress);
  assert.equal(park.payrollQuartersPaidToday, 0);
  assert.equal(park.todayExpense.wages, 0);
});

test('D15. Daily structure upkeep matches exact catalog sum across all placed structures', () => {
  const env = bootGameEnv({ rngSeed: 5 });
  const { st, park } = env.setupSandboxPark({ cash: 5000 });
  park.admissionFee = 0;

  const types = ['WATER_BOWL', 'BENCH', 'WASTE_STATION', 'AGILITY_RAMP', 'TREAT_STAND', 'PUPPY_SLIDE'];
  let expectedUpkeep = 0;
  let tx = 14;
  for (const t of types) {
    const def = env.QA.CATALOG.STRUCTURES[t];
    expectedUpkeep += def.upkeep;
    park.structures.push({
      id: `st_${t}`, type: t, x: tx, y: 14, rotation: 0, tier: 1,
      condition: 100, isBroken: false, price: 0, assignedAttendantId: null,
      usesToday: 0, revToday: 0, totalUses: 0, totalRevenue: 0
    });
    tx += def.w + 1;
  }

  const cashStart = st.cash;
  env.QA.onNewDay(park);
  assert.equal(park.payrollLog[0].upkeep, expectedUpkeep);
  assert.equal(st.cash, cashStart - expectedUpkeep);
});

test('D16. [AUDIT] Strict conservation-of-cash invariant across a mixed day (builds, upgrades, repairs, refunds, grants, revenue, payroll, upkeep)', () => {
  const env = bootGameEnv({ rngSeed: 99 });
  const { st, park } = env.setupSandboxPark({ cash: 5000 });
  park.admissionFee = 10;

  const startingCash = st.cash;

  // Mix of transactions during Day 1:
  // 1. Build Water Bowl ($90)
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  const wb = park.structures[0];

  // 2. Upgrade Water Bowl via Inspector
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  env.el('insp-upg').click();

  // 3. Damage & Repair Water Bowl via Inspector
  wb.condition = 50;
  wb.isBroken = true;
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  env.el('insp-repair').click();

  // 4. Build & immediately bulldoze a Path ($10 cost, +$6 refund)
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(16.5, 20.5);
  env.QA.setTool({ kind: 'bulldoze' });
  env.tapWorld(16.5, 20.5);
  env.QA.setTool({ kind: 'inspect' });

  // 5. Hire a Scooper ($140)
  env.QA.requestHireStaff('SCOOPER');
  env.QA.confirmPendingHire(env.QA.getPendingHire().token);

  // 6. Advance full day
  env.advanceFullDay(150);

  const endingCash = st.cash;
  const actualCashDelta = endingCash - startingCash;
  const log = park.payrollLog[0];

  // Reconcile using payrollLog fields + any Day 2 in-progress delta from rollover overshoot:
  // Operating Net = revenue - (wages + upkeep)
  // Total Cash Delta MUST equal Operating Net - capitalSpent + refunds + grants + day2Pending
  assert.equal(log.net, log.revenue - (log.wages + log.upkeep), 'Operating net must equal revenue - (wages + upkeep)');
  assert.equal(typeof log.builds, 'number', 'payrollLog entry must record daily capital spending (builds) separately');
  assert.equal(typeof log.refunds, 'number', 'payrollLog entry must record daily refunds separately');
  assert.equal(typeof log.grants, 'number', 'payrollLog entry must record daily grants separately');
  const day2Pending =
    (park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + park.todayIncome.fines) -
    (park.todayExpense.wages || 0);
  const reconciledDelta = log.net - log.builds + log.refunds + log.grants + day2Pending;
  assert.equal(
    reconciledDelta,
    actualCashDelta,
    `Cash conservation mismatch! Actual delta=$${actualCashDelta}, Reconciled=$${reconciledDelta} (net=${log.net}, builds=${log.builds}, refunds=${log.refunds}, grants=${log.grants}, day2Pending=${day2Pending})`
  );
});

test('D17. Paused simulation (manual pause, intro pause, build pause, menu pause, hire modal pause) processes ZERO financial ticks', () => {
  const env = bootGameEnv({ rngSeed: 15 });
  const { st, park } = env.setupSandboxPark({ cash: 1000 });
  park.staff.push({ id: 'e1', name: 'A', role: 'CLEANER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] });

  const assertFrozen = (label) => {
    const c0 = st.cash;
    const d0 = st.dayNumber;
    const dp0 = st.dayProgress;
    const q0 = park.payrollQuartersPaidToday;
    const inc0 = park.todayIncome.admission;
    for (let i = 0; i < 60; i++) env.QA.simulateTick(1.0);
    assert.equal(st.cash, c0, `${label}: cash changed while paused`);
    assert.equal(st.dayNumber, d0, `${label}: day advanced while paused`);
    assert.equal(st.dayProgress, dp0, `${label}: dayProgress moved while paused`);
    assert.equal(park.payrollQuartersPaidToday, q0, `${label}: payroll quarter charged while paused`);
    assert.equal(park.todayIncome.admission, inc0, `${label}: admission collected while paused`);
  };

  // Manual pause
  env.QA.PauseManager.requestSpeed(0);
  assertFrozen('manual pause');

  // Build pause
  env.QA.PauseManager.requestSpeed(2);
  env.QA.setTool({ kind: 'path', tier: 1 });
  assertFrozen('build pause');
  env.QA.setTool({ kind: 'inspect' });

  // Menu pause (during active tutorial step)
  st.tutorialStep = 3;
  env.QA.PauseManager.requestSpeed(2);
  env.QA.openModal('settings');
  assertFrozen('menu pause (during tutorial)');
  env.QA.closeModal();
  st.tutorialStep = 12;

  // Hire decision modal pause
  env.QA.requestHireStaff('SCOOPER');
  assertFrozen('hire modal pause');
  env.QA.cancelPendingHire();
});

test('D18. Mid-day staff dismissal stops remaining payroll installments; resigned staff incurs $0 next day', () => {
  const env = bootGameEnv({ rngSeed: 22 });
  const { st, park } = env.setupSandboxPark({ cash: 1000 });
  park.admissionFee = 0;
  park.staff.push({ id: 'e1', name: 'A', role: 'CLEANER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] }); // $48/day -> $12/quarter

  // Advance 1 quarter (37.5s -> 1 installment = $12)
  for (let i = 0; i < 40; i++) env.QA.simulateTick(1.0);
  assert.equal(park.payrollQuartersPaidToday, 1);
  assert.equal(park.todayExpense.wages, 12);

  // Dismiss employee mid-day
  park.staff = [];
  env.advanceFullDay(150);
  // Only the 1 already-paid quarter ($12) should be charged for Day 1
  assert.equal(park.payrollLog[0].wages, 12);

  // Day 2 should charge $0 wages
  env.advanceFullDay(150);
  assert.equal(park.payrollLog[0].wages, 0);
});

test('D19. [AUDIT] Daily structure counters (usesToday, revToday) reset on rollover while lifetime totals persist', () => {
  const env = bootGameEnv({ rngSeed: 19 });
  const { st, park } = env.setupSandboxPark({ cash: 2000 });
  env.QA.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  env.tapWorld(19.5, 14.5);
  const stand = park.structures[0];
  env.QA.spawnVisitor(park);
  env.QA.enterStructureNow(park.visitors[0], stand, park);
  assert.equal(stand.revToday, 6);
  assert.equal(stand.totalRevenue, 6);

  env.QA.onNewDay(park);
  assert.equal(stand.revToday, 0);
  assert.equal(stand.usesToday, 0);
  assert.equal(stand.totalRevenue, 6);
  assert.equal(stand.totalUses, 1);
});

// ============================================================================
// 3. LONG-TERM 30–60 DAY ECONOMY SIMULATION & BALANCE TELEMETRY (B20 – B26)
// ============================================================================

test('B20. [AUDIT] Day 1 rollover must NOT create a duplicate Day 1 entry in park.history', () => {
  const env = bootGameEnv({ rngSeed: 31 });
  const { park } = env.setupSandboxPark({ cash: 500 });
  env.advanceFullDay(150);
  const day1Entries = park.history.filter((h) => h.day === 1);
  assert.equal(
    day1Entries.length,
    1,
    `park.history contains ${day1Entries.length} entries for Day 1! (placeholder row collides with completed Day 1)`
  );
});

test('B21. [AUDIT] 30-day & 60-day Monthly Summary aggregates exact 30-day revenue and operating net without Day-1 placeholder distortion', () => {
  const env = bootGameEnv({ rngSeed: 303 });
  const { st, park } = env.setupSandboxPark({ cash: 2500 });
  park.admissionFee = 10;

  // Add starter attractions & 1 attendant so revenue flows smoothly
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(16.5, 19.5);
  env.QA.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  env.tapWorld(18.5, 19.5);
  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.tapWorld(14.5, 15.5);
  env.QA.requestHireStaff('ATTENDANT');
  env.QA.confirmPendingHire(env.QA.getPendingHire().token);

  for (let d = 1; d <= 30; d++) {
    env.advanceFullDay(30);
    if (park.pendingMonthlySummary && d < 30) {
      park.pendingMonthlySummary = null;
      env.QA.closeModal();
    }
  }
  assert.equal(st.dayNumber, 31);
  const m1 = park.pendingMonthlySummary;
  assert.ok(m1, 'Month 1 summary must be generated on Day 30');
  assert.equal(m1.monthNumber, 1);
  assert.equal(m1.startDay, 1);
  assert.equal(m1.endDay, 30);

  // Sum exact payrollLog entries for days 1..30
  const m1Logs = park.payrollLog.filter((l) => l.day >= 1 && l.day <= 30);
  assert.equal(m1Logs.length, 30);
  const expectedM1Rev = m1Logs.reduce((a, l) => a + l.revenue, 0);
  const expectedM1OpNet = m1Logs.reduce((a, l) => a + l.net, 0);

  assert.equal(m1.totalRevenue, expectedM1Rev, 'Month 1 totalRevenue must match 30-day payrollLog sum');
  assert.equal(
    m1.netProfit,
    expectedM1OpNet,
    `Month 1 netProfit ($${m1.netProfit}) must match 30-day operating net ($${expectedM1OpNet}) without capital/placeholder distortion`
  );
  // Check park.history has exactly 30 unique days (no duplicate Day 1)
  const uniqueDays = new Set(park.history.map((h) => h.day));
  assert.equal(park.history.length, 30);
  assert.equal(uniqueDays.size, 30);
});

test('B22. 60-day Starter Park simulation (Meadow, $0 start, $8 admission, 0 staff -> organic early growth telemetry)', () => {
  const env = bootGameEnv({ rngSeed: 1001 });
  const { st, park } = env.setupSandboxPark({ cash: 0 });
  let minCash = st.cash;
  let maxCash = st.cash;
  let totalRev = 0;
  let totalWages = 0;
  let totalUpkeep = 0;

  for (let d = 1; d <= 60; d++) {
    env.advanceFullDay(30);
    const l = park.payrollLog[0];
    totalRev += l.revenue;
    totalWages += l.wages;
    totalUpkeep += l.upkeep;
    minCash = Math.min(minCash, st.cash);
    maxCash = Math.max(maxCash, st.cash);
    if (park.pendingMonthlySummary) {
      park.pendingMonthlySummary = null;
      env.QA.closeModal();
    }
    if (st.simSpeed === 0) st.simSpeed = 1;
  }

  const day61Pending =
    (park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + park.todayIncome.fines) -
    (park.todayExpense.wages || 0);
  console.log(`[TELEMETRY B22 Starter 60d] endCash=$${st.cash}, totalRev=$${totalRev} ($${Math.round(totalRev / 60)}/d), wages=$${totalWages}, upkeep=$${totalUpkeep}, day61Pending=$${day61Pending}, min=$${minCash}, max=$${maxCash}`);
  assert.ok(Number.isFinite(st.cash) && !Number.isNaN(st.cash));
  assert.equal(
    st.cash,
    totalRev - totalWages - totalUpkeep + day61Pending,
    'Zero-build 60-day cash must match exact cumulative revenue - wages - upkeep (+ Day 61 in-progress delta)'
  );
});

test('B23. 60-day Staffed Mid-Game Park simulation (Paid Ride + Treat Stand + 3 Staff + Amenities)', () => {
  const env = bootGameEnv({ rngSeed: 2002 });
  const { st, park } = env.setupSandboxPark({ cash: 3000 });
  park.admissionFee = 10;

  // Build realistic mid-game Meadow park
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(16.5, 20.5);
  env.QA.setTool({ kind: 'structure', type: 'WASTE_STATION' });
  env.tapWorld(18.5, 20.5);
  env.QA.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  env.tapWorld(14.5, 19.5);
  env.QA.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  env.tapWorld(19.5, 18.5);
  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.tapWorld(14.5, 14.5);

  // Hire 2 Attendants (for Slide + Treat Stand) + 1 Park Ranger (for repairs & cleaning)
  for (const role of ['ATTENDANT', 'ATTENDANT', 'CLEANER']) {
    env.QA.requestHireStaff(role);
    env.QA.confirmPendingHire(env.QA.getPendingHire().token);
  }
  const cashAfterSetup = st.cash;

  let totalRev = 0;
  let totalAdm = 0;
  let totalRides = 0;
  let totalShops = 0;
  let totalFines = 0;
  let totalWages = 0;
  let totalUpkeep = 0;
  let minCash = st.cash;
  let negativeDays = 0;

  for (let d = 1; d <= 60; d++) {
    // Track per-day category revenue right before rollover by advancing 29/30 then finishing the day safely
    const dt = env.QA.ENFORCEMENT.DAY_DURATION_SECONDS / 30;
    for (let s = 0; s < 29; s++) {
      if (park.pendingBanEscalationProfileId) {
        park.pendingBanEscalationProfileId = null;
        if (st.activeModal === 'fourthBanEscalation') env.QA.closeModal();
      }
      if (st.simSpeed === 0) st.simSpeed = 1;
      env.QA.simulateTick(dt);
    }
    totalAdm += park.todayIncome.admission;
    totalRides += park.todayIncome.rides;
    totalShops += park.todayIncome.shops;
    totalFines += park.todayIncome.fines;
    const prevDay = st.dayNumber;
    for (let g = 0; g < 10 && st.dayNumber === prevDay; g++) {
      if (park.pendingBanEscalationProfileId) {
        park.pendingBanEscalationProfileId = null;
        if (st.activeModal === 'fourthBanEscalation') env.QA.closeModal();
      }
      if (st.simSpeed === 0) st.simSpeed = 1;
      env.QA.simulateTick(dt);
    }

    const l = park.payrollLog[0];
    totalRev += l.revenue;
    totalWages += l.wages;
    totalUpkeep += l.upkeep;
    minCash = Math.min(minCash, st.cash);
    if (st.cash < 0) negativeDays++;
    if (park.pendingMonthlySummary) {
      park.pendingMonthlySummary = null;
      env.QA.closeModal();
    }
    if (st.simSpeed === 0) st.simSpeed = 1;
  }

  const day61InProgress = (park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + park.todayIncome.fines) - (park.todayExpense.wages || 0);
  console.log(`[TELEMETRY B23 Mid-Game 60d] startAfterSetup=$${cashAfterSetup}, endCash=$${st.cash}, totalRev=$${totalRev} ($${Math.round(totalRev / 60)}/d: adm~${totalAdm}, rides~${totalRides}, shops~${totalShops}, fines~${totalFines}), wages=$${totalWages} ($${Math.round(totalWages / 60)}/d), upkeep=$${totalUpkeep} ($${Math.round(totalUpkeep / 60)}/d), net60d=$${totalRev - totalWages - totalUpkeep}, day61Pending=$${day61InProgress}, staffLeft=${park.staff.length}, negDays=${negativeDays}`);
  assert.equal(
    st.cash - cashAfterSetup,
    (totalRev - totalWages - totalUpkeep) + day61InProgress,
    '60-day staffed park cash delta must match exact cumulative revenue - wages - upkeep + Day 61 in-progress delta'
  );
});

test('B24. 60-day High-Expansion Park simulation (Multiple Paid Rides, Concessions, 6 Staff, Fair Pricing)', () => {
  const env = bootGameEnv({ rngSeed: 3003 });
  const { st, park } = env.setupSandboxPark({ cash: 15000 });
  park.rating = 4.0;
  park.admissionFee = 22;

  const placements = [
    ['WATER_BOWL', 14.5, 20.5],
    ['WASTE_STATION', 16.5, 20.5],
    ['BENCH', 18.5, 20.5],
    ['TREAT_STAND', 20.5, 20.5],
    ['COFFEE_CART', 21.5, 18.5],
    ['PUPPY_SLIDE', 14.5, 15.5],
    ['BARK_CAROUSEL', 18.5, 14.5]
  ];
  for (const [type, x, y] of placements) {
    env.QA.setTool({ kind: 'structure', type });
    env.tapWorld(x, y);
  }
  for (const role of ['ATTENDANT', 'ATTENDANT', 'ATTENDANT', 'ATTENDANT', 'CLEANER', 'SCOOPER']) {
    env.QA.requestHireStaff(role);
    env.QA.confirmPendingHire(env.QA.getPendingHire().token);
  }
  const cashAfterSetup = st.cash;
  let totalRev = 0, totalWages = 0, totalUpkeep = 0;
  for (let d = 1; d <= 60; d++) {
    env.advanceFullDay(30);
    const l = park.payrollLog[0];
    totalRev += l.revenue;
    totalWages += l.wages;
    totalUpkeep += l.upkeep;
    if (park.pendingMonthlySummary) {
      park.pendingMonthlySummary = null;
      env.QA.closeModal();
    }
    if (st.simSpeed === 0) st.simSpeed = 1;
  }
  const day61InProgress = (park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + park.todayIncome.fines) - (park.todayExpense.wages || 0);
  console.log(`[TELEMETRY B24 High-Expansion 60d] startAfterSetup=$${cashAfterSetup}, endCash=$${st.cash}, totalRev=$${totalRev} ($${Math.round(totalRev / 60)}/d), wages=$${totalWages} ($${Math.round(totalWages / 60)}/d), upkeep=$${totalUpkeep} ($${Math.round(totalUpkeep / 60)}/d), net60d=$${totalRev - totalWages - totalUpkeep}, day61Pending=$${day61InProgress}, staffLeft=${park.staff.length}`);
  assert.equal(st.cash - cashAfterSetup, (totalRev - totalWages - totalUpkeep) + day61InProgress);
});

test('B25. [BALANCE OBSERVATION] Overpriced paid rides & concessions behavior vs UI warning ("guests skip above $X")', () => {
  const env = bootGameEnv({ rngSeed: 404 });
  const { st, park } = env.setupSandboxPark({ cash: 2000 });
  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.tapWorld(14.5, 15.5);
  const slide = park.structures[0];
  slide.price = 60; // Extreme overpricing (Fair is ~$7, Overpriced threshold is $10)
  const ev = env.QA.evaluateStructurePriceValue(park, slide);
  assert.equal(ev.isOverpriced, true);

  let paidCount = 0;
  for (let i = 0; i < 20; i++) {
    park.visitors = [];
    env.QA.spawnVisitor(park);
    const before = st.cash;
    env.QA.enterStructureNow(park.visitors[0], slide, park);
    if (st.cash > before) paidCount++;
  }
  console.log(`[BALANCE B25 Overpriced Ride $60 vs Fair $${ev.fairPrice}] paidCount=${paidCount}/20 (UI says: "${ev.reason}")`);
  // Non-failing observation test (tracks whether guests ever skip extreme $60 T1 rides)
  assert.ok(paidCount >= 0);
});

test('B26. Negative debt recovery across multiple days (debt allowed, recovers cleanly through revenue)', () => {
  const env = bootGameEnv({ rngSeed: 505 });
  const { st, park } = env.setupSandboxPark({ cash: 10 });
  park.admissionFee = 10;
  park.staff.push({ id: 'e1', name: 'A', role: 'CLEANER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] }); // $48/day

  // Force immediate rollover with $0 revenue so balance goes negative (-$38)
  env.QA.onNewDay(park);
  assert.equal(st.cash, -38, 'Balance should allow negative debt from payroll/upkeep');

  // Collect 5 visitors ($50) -> balance recovers to +$12
  for (let i = 0; i < 5; i++) {
    park.visitors = [];
    env.QA.spawnVisitor(park);
  }
  assert.equal(st.cash, 12);
});

// ============================================================================
// 4. PLAYER-FACING FINANCIAL DISPLAYS & WARNINGS (U27 – U33)
// ============================================================================

test('U27. [AUDIT] HUD cash formats negative balances cleanly (-$120, not "$ -120") and flags low/negative cash', () => {
  const env = bootGameEnv();
  const { st } = env.setupSandboxPark({ cash: -120 });
  env.QA.updateHud();
  const hudText = env.el('hud-cash').textContent;
  assert.equal(
    hudText,
    '-$120',
    `Negative cash should format cleanly as "-$120" (got "${hudText}")`
  );
  assert.ok(
    env.el('hud-cash').classList.contains('debt') || env.el('hud-cash').classList.contains('low-cash'),
    'HUD cash element must show a visual debt/low-cash class when balance is negative'
  );
});

test('U28. [AUDIT] Finance Ledger displays current balance, operating net, separate capital & refund lines, and projected daily upkeep', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 1200 });
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5); // $90 build, $4 upkeep
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(16.5, 20.5); // $10 build
  env.QA.setTool({ kind: 'bulldoze' });
  env.tapWorld(16.5, 20.5); // +$6 refund
  env.QA.setTool({ kind: 'inspect' });
  env.QA.onNewDay(park);

  env.QA.openModal('ledger');
  const html = env.el('modal-body').innerHTML;
  assert.ok(html.includes('Capital') || html.includes('Builds'), 'Ledger must display separate Capital / Builds spending line');
  assert.ok(html.includes('Refund'), 'Ledger must display separate Refunds line');
  assert.ok(html.includes('Upkeep'), 'Ledger must display projected daily upkeep');
  assert.ok(html.includes('Operating Net') || html.includes('Op. Net'), 'Ledger must clearly label Operating Net');
});

test('U29. [AUDIT] Low-cash and negative-balance warnings trigger clearly on payroll/upkeep shortfall', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 20 });
  park.staff.push({ id: 'e1', name: 'A', role: 'CLEANER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] }); // $48/day
  env.toasts.length = 0;

  env.QA.onNewDay(park);
  assert.equal(st.cash, -28);
  const warningToast = env.toasts.find((t) => /debt|negative|low cash|overdrawn|deficit/i.test(t));
  assert.ok(
    warningToast,
    `Expected clear negative-balance/low-cash warning toast when balance drops to -$28! Toasts seen: ${JSON.stringify(env.toasts)}`
  );
});

test('U30. Pre-confirmation purchase costs are displayed accurately across Dock, Hire Modal, Inspector, and Inventory', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 2000 });

  // Dock Attractions tab
  st.activeTab = 'attractions';
  env.QA.renderDockStrip();
  assert.ok(env.el('dock-items-strip').innerHTML.includes('$480'), 'Puppy Slide $480 cost missing in Dock');

  // Hire Confirmation modal shows hire cost, daily wage, current balance, and remaining balance
  env.QA.requestHireStaff('CLEANER');
  const hireHtml = env.el('modal-body').innerHTML;
  assert.ok(hireHtml.includes('$200'), 'Hire modal missing $200 hiring cost');
  assert.ok(hireHtml.includes('$48/day'), 'Hire modal missing $48/day wage');
  assert.ok(hireHtml.includes('$1,800'), 'Hire modal missing remaining balance after hire');
  env.QA.cancelPendingHire();

  // Inspector shows exact repair, upgrade, and sell refund amounts
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 19.5);
  const wb = park.structures[0];
  wb.condition = 50;
  st.inspector = { kind: 'structure', id: wb.id };
  env.QA.renderInspector();
  const inspHtml = env.el('insp-body').innerHTML;
  assert.ok(inspHtml.includes(`$${env.QA.emergencyRepairCost(wb)}`), 'Inspector missing exact repair cost');
  assert.ok(inspHtml.includes(`$${env.QA.structureUpgradeCost('WATER_BOWL', 1)}`), 'Inspector missing exact upgrade cost');
  assert.ok(inspHtml.includes(`+$${env.QA.structureSellRefund('WATER_BOWL', 1)}`), 'Inspector missing exact sell refund');
});

test('U31. [AUDIT] Analytics modal shows accurate window matching its title with zero duplicate Day 1 rows', () => {
  const env = bootGameEnv({ rngSeed: 77 });
  const { park } = env.setupSandboxPark({ cash: 1000 });
  for (let d = 1; d <= 10; d++) env.advanceFullDay(20);
  env.QA.openModal('analytics');
  const title = env.el('modal-title').textContent;
  const html = env.el('modal-body').innerHTML;
  const dayMatches = html.match(/<strong>Day \d+<\/strong>/g) || [];
  const day1Matches = html.match(/<strong>Day 1<\/strong>/g) || [];
  assert.equal(day1Matches.length, 1, `Analytics must not show Day 1 twice (found ${day1Matches.length})`);
  if (/7-Day/i.test(title)) {
    assert.ok(dayMatches.length <= 7, `Analytics titled "${title}" rendered ${dayMatches.length} days instead of <= 7`);
  }
});

test('U32. Park Prices fair-value labels update consistently with park rating, attraction count, and tier', () => {
  const env = bootGameEnv();
  const { park } = env.setupSandboxPark({ cash: 5000 });
  const fairEmpty = env.QA.fairAdmissionFee(park);
  park.rating = 3.5;
  env.QA.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  env.tapWorld(16.5, 19.5);
  const fairRich = env.QA.fairAdmissionFee(park);
  assert.ok(fairRich > fairEmpty, `Fair admission should rise with rating & attractions (${fairEmpty} -> ${fairRich})`);

  park.admissionFee = fairRich;
  assert.equal(env.QA.evaluateAdmissionFeedback(park).label, 'Fair Price');
  park.admissionFee = fairRich * 3;
  assert.equal(env.QA.evaluateAdmissionFeedback(park).isOverpriced, true);
});

test('U33. Park Switcher & Unlocking a Park saves immediately so the unlock purchase cannot be lost on reload', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 25000 });
  park.rating = 4.0;
  env.QA.selectOrUnlockPark('LAKESIDE_RETREAT');
  assert.equal(st.cash, 7000);
  assert.equal(st.parks.LAKESIDE_RETREAT.unlocked, true);

  // Reload from same storage without manually calling saveState()
  const env2 = bootGameEnv({ storage: env.storage });
  assert.equal(
    env2.QA.getState().parks.LAKESIDE_RETREAT.unlocked,
    true,
    'Unlocking a new park must persist immediately to storage!'
  );
  assert.equal(env2.QA.getState().cash, 7000, 'Cash deduction from park unlock must persist immediately!');
});

// ============================================================================
// 5. FINANCIAL SAVE, LOAD, EXPORT & IMPORT PERSISTENCE (S34 – S38)
// ============================================================================

test('S34. Normal save and reload preserves exact positive/negative cash, todayIncome, todayExpense, quarters, payrollLog, and structure revenue', () => {
  const env1 = bootGameEnv({ rngSeed: 61 });
  const { st: st1, park: p1 } = env1.setupSandboxPark({ cash: 1000 });
  p1.admissionFee = 14;
  env1.QA.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  env1.tapWorld(19.5, 14.5);
  const stand = p1.structures[0];
  env1.QA.spawnVisitor(p1);
  env1.QA.enterStructureNow(p1.visitors[0], stand, p1);
  env1.QA.onNewDay(p1);
  // Put player into negative debt mid-Day 2 with partial quarter payroll
  st1.cash = -75;
  p1.todayIncome.admission = 28;
  p1.todayIncome.rides = 14;
  p1.todayIncome.shops = 12;
  p1.todayIncome.fines = 15;
  p1.todayExpense.wages = 24;
  p1.todayExpense.builds = 90;
  p1.payrollQuartersPaidToday = 2;
  env1.QA.saveState(true);

  const env2 = bootGameEnv({ storage: env1.storage });
  const st2 = env2.QA.getState();
  const p2 = env2.QA.activePark();
  assert.equal(st2.cash, -75);
  assert.equal(p2.admissionFee, 14);
  assert.equal(p2.todayIncome.admission, 28);
  assert.equal(p2.todayIncome.rides, 14);
  assert.equal(p2.todayIncome.shops, 12);
  assert.equal(p2.todayIncome.fines, 15);
  assert.equal(p2.todayExpense.wages, 24);
  assert.equal(p2.todayExpense.builds, 90);
  assert.equal(p2.payrollQuartersPaidToday, 2);
  assert.equal(p2.payrollLog.length, p1.payrollLog.length);
  assert.equal(p2.payrollLog[0].revenue, p1.payrollLog[0].revenue);
  assert.equal(p2.structures[0].totalRevenue, 6);
});

test('S35. Portable JSON export and import round-trip preserves full financial history, price policies, and custom staff wages', () => {
  const env1 = bootGameEnv({ rngSeed: 62 });
  const { st: st1, park: p1 } = env1.setupSandboxPark({ cash: 4321 });
  p1.admissionFee = 19;
  p1.ridePricePolicies = { PUPPY_SLIDE: { referencePrice: 11, anchorTier: 1, explicitTier5: false } };
  p1.staff.push({ id: 'emp_wage', name: 'Nora', role: 'CLEANER', level: 2, customWage: 64, morale: 88, fx: 17.5, fy: 20.5, path: [] });
  env1.QA.onNewDay(p1);
  const exported = env1.B.SaveCore.createCanonicalEnvelope(st1, { saveSeq: 5 });
  const rawJson = JSON.stringify(exported);

  const env2 = bootGameEnv({ rngSeed: 63 });
  env2.QA.handleRawImportedSave(rawJson, 'economy_test.json');
  env2.QA.applyConfirmedImport();
  const st2 = env2.QA.getState();
  const p2 = env2.QA.activePark();

  assert.equal(st2.cash, st1.cash);
  assert.equal(p2.admissionFee, 19);
  assert.equal(p2.ridePricePolicies.PUPPY_SLIDE.referencePrice, 11);
  assert.equal(p2.staff[0].customWage, 64);
  assert.equal(p2.payrollLog.length, 1);
  assert.equal(p2.payrollLog[0].wages, 64);
});

test('S36. Close and reopen (pagehide/visibility flush) does NOT double-charge already-paid payroll quarters on Day resume', () => {
  const env1 = bootGameEnv({ rngSeed: 64 });
  const { st: st1, park: p1 } = env1.setupSandboxPark({ cash: 1000 });
  p1.admissionFee = 0;
  p1.staff.push({ id: 'e1', name: 'A', role: 'CLEANER', level: 1, morale: 85, fx: 17.5, fy: 20.5, path: [] }); // $48/day

  // Advance halfway through Day 1 (2 quarters = $24 paid)
  for (let i = 0; i < 80; i++) env1.QA.simulateTick(1.0);
  assert.equal(p1.payrollQuartersPaidToday, 2);
  assert.equal(p1.todayExpense.wages, 24);
  const cashMidDay = st1.cash;

  // Flush save via lifecycle hook
  env1.window.BarkitectApp.setPaused(true);

  // Reopen in fresh VM and finish Day 1
  const env2 = bootGameEnv({ storage: env1.storage, rngSeed: 64 });
  const st2 = env2.QA.getState();
  const p2 = env2.QA.activePark();
  assert.equal(st2.cash, cashMidDay);
  assert.equal(p2.payrollQuartersPaidToday, 2);

  env2.advanceFullDay(150);
  assert.equal(p2.payrollLog[0].wages, 48, 'Total Day 1 wages across mid-day save/reload must be exactly $48');
  const day2Pending = (p2.todayIncome.admission + p2.todayIncome.rides + p2.todayIncome.shops + p2.todayIncome.fines) - (p2.todayExpense.wages || 0);
  assert.equal(st2.cash, 1000 - 48 + p2.payrollLog[0].revenue + day2Pending);
});

test('S37. Legacy native Android save migration preserves cash, daily income/expense counters, and payroll quarters accurately', () => {
  const env = bootGameEnv();
  const legacyPayload = {
    version: 1,
    cash: 2450,
    dayNumber: 9,
    dayProgress: 0.52,
    simSpeed: 1,
    activeParkId: 'meadow',
    onboardingStep: 6,
    parks: [
      {
        id: 'meadow',
        unlocked: true,
        admissionFee: 11,
        rating: 2.8,
        entranceX: 17,
        entranceY: 23,
        ownedPlots: [{ px: 1, py: 1 }],
        payrollQuartersPaidToday: 2,
        totalFinesCollected: 105,
        totalBanFeesCollected: 80,
        finances: { tAdm: 88, tRide: 42, tCon: 30, tFin: 15, tWag: 24, tMnt: 0, tCns: 220 },
        structures: [],
        staff: []
      }
    ]
  };
  const res = env.B.SaveCore.validateAndMigrateSavePayload(legacyPayload);
  assert.equal(res.ok, true);
  const migrated = res.stateData;
  assert.ok(migrated);
  assert.equal(migrated.cash, 2450);
  const mp = migrated.parks.NEIGHBORHOOD_MEADOW;
  assert.equal(mp.todayIncome.admission, 88);
  assert.equal(mp.todayIncome.rides, 42);
  assert.equal(mp.todayIncome.shops, 30);
  assert.equal(mp.todayIncome.fines, 15);
  assert.equal(mp.todayExpense.wages, 24);
  assert.equal(mp.todayExpense.builds, 220);
  assert.equal(mp.payrollQuartersPaidToday, 2);
  assert.equal(mp.totalFinesCollected, 105);
  assert.equal(mp.totalBanFeesCollected, 80);
});

test('S38. [AUDIT] Reset New Park zeroes all financial counters, history, and balances cleanly', () => {
  const env = bootGameEnv();
  const { st, park } = env.setupSandboxPark({ cash: 9999 });
  park.todayIncome.admission = 200;
  park.todayExpense.builds = 500;
  env.QA.onNewDay(park);

  env.QA.executeConfirmedReset();
  const stAfter = env.QA.getState();
  const pAfter = env.QA.activePark();
  assert.equal(stAfter.cash, 0);
  assert.equal(stAfter.dayNumber, 1);
  assert.equal(pAfter.payrollLog.length, 0);
  assert.equal(pAfter.todayIncome.admission, 0);
  assert.equal(pAfter.todayExpense.builds, 0);
  assert.equal(pAfter.totalFinesCollected, 0);
});
