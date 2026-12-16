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

// Inject a non-destructive in-memory QA inspection hook without touching docs/game.js on disk.
const qaHookSnippet = `
  B.__QA__ = {
    getState: () => state,
    getNavCache: () => navCache,
    activePark,
    CATALOG,
    PauseManager,
    TutorialGate,
    rotationController,
    setTool,
    handleCanvasTap,
    tryRotateActivePlacement,
    enterRotateMode,
    stepRotateMode,
    confirmRotateMode,
    cancelRotateMode,
    buyPlot,
    selectOrUnlockPark,
    enterPhotoMode,
    exitPhotoMode,
    completeTutorialStep,
    assignAttendants,
    rebuildNav,
    renderInspector,
    renderDockStrip,
    updateHud,
    evaluateStructurePlacement,
    structureSellRefund,
    structureTierCost,
    saveState,
    simulateTick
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
  const calls = { fillText: [], strokes: 0, fills: 0, nanCoords: [] };
  const track = (...nums) => {
    for (const n of nums) {
      if (typeof n === 'number' && Number.isNaN(n)) calls.nanCoords.push(n);
    }
  };
  return {
    calls,
    save() {},
    restore() {},
    scale() {},
    clearRect() {},
    fillRect(x, y, w, h) { track(x, y, w, h); calls.fills++; },
    beginPath() {},
    closePath() {},
    moveTo(x, y) { track(x, y); },
    lineTo(x, y) { track(x, y); },
    arc(x, y, r) { track(x, y, r); },
    ellipse(x, y, rx, ry) { track(x, y, rx, ry); },
    roundRect(x, y, w, h) { track(x, y, w, h); },
    fill() { calls.fills++; },
    stroke() { calls.strokes++; },
    fillText(text, x, y) {
      track(x, y);
      calls.fillText.push({ text: String(text), x, y });
    },
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {},
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic'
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
    style: {},
    disabled: false,
    width: VIEW_W,
    height: VIEW_H,
    value: '',
    onclick: null,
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
      if (type === 'click' && typeof el.onclick === 'function') {
        el.onclick(eventObj);
      }
      for (const fn of (listeners.get(type) || [])) {
        fn(eventObj);
      }
    },
    click() {
      el.dispatchEvent('click', { target: el });
    },
    querySelectorAll(selector) {
      return matchSelector(children, selector);
    },
    querySelector(selector) {
      return matchSelector(children, selector)[0] || null;
    },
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
        const child = createMockElement(tag, registry, parsed);
        children.push(child);
        if (parsed.id) registry.byId.set(parsed.id, child);
      }
    }
  };

  if (el.id) registry.byId.set(el.id, el);
  return el;
}

function matchSelector(list, selector) {
  const out = [];
  const trimmed = selector.trim();
  for (const el of list) {
    let matched = false;
    if (trimmed.startsWith('.')) {
      matched = el.classList.contains(trimmed.slice(1));
    } else if (trimmed.startsWith('[data-')) {
      const m = trimmed.match(/^\[data-([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
      if (m) {
        const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        matched = m[2] !== undefined ? el.dataset[key] === m[2] : (key in el.dataset);
      }
    } else if (trimmed.includes(' ')) {
      const parts = trimmed.split(/\s+/);
      const last = parts[parts.length - 1];
      matched = matchSelector([el], last).length > 0;
    }
    if (matched) out.push(el);
  }
  return out;
}

function bootGame(options = {}) {
  const {
    skipTutorial = true,
    cash = 10000,
    rating = 4.0,
    simSpeed = 1,
    initialStructures = [],
    initialFences = {},
    initialPaths = {},
    useAndroidBridge = true
  } = options;

  const registry = {
    byId: new Map(),
    toolBtns: [],
    sideTabBtns: [],
    modalBtns: [],
    speedBtns: []
  };

  const getOrCreateById = (id, tag = 'div', attrs = {}) => {
    if (!registry.byId.has(id)) {
      createMockElement(tag, registry, { id, ...attrs });
    }
    return registry.byId.get(id);
  };

  // Pre-seed core DOM elements referenced by wireControls / updateHud / start
  getOrCreateById('app', 'div');
  getOrCreateById('park-sky-canvas', 'canvas');
  getOrCreateById('park-gl-canvas', 'canvas');
  const canvasEl = getOrCreateById('park-canvas', 'canvas');
  getOrCreateById('toast-banner', 'div', { class: 'hidden' });
  getOrCreateById('move-banner', 'div', { class: 'hidden' });
  getOrCreateById('move-banner-text', 'span');
  getOrCreateById('rotate-ccw-btn', 'button', { class: 'hidden' });
  getOrCreateById('rotate-cw-btn', 'button', { class: 'hidden' });
  getOrCreateById('rotate-cancel-btn', 'button', { class: 'hidden' });
  getOrCreateById('move-done-btn', 'button');
  getOrCreateById('inspector-card', 'section', { class: 'hidden' });
  getOrCreateById('insp-body', 'div');
  getOrCreateById('dock-items-strip', 'div');
  getOrCreateById('compact-tabs-row', 'div');
  getOrCreateById('modal-backdrop', 'div', { class: 'hidden' });
  getOrCreateById('portrait-rotate-overlay', 'div', { class: 'hidden' });
  getOrCreateById('side-rail', 'aside');
  getOrCreateById('side-rail-pull', 'button', { class: 'hidden' });

  for (const t of ['inspect', 'relocate', 'bulldoze']) {
    registry.toolBtns.push(createMockElement('button', registry, { 'data-tool': t }));
  }
  for (const tab of ['paths', 'fences', 'attractions', 'amenities', 'staff', 'land', 'finances']) {
    registry.sideTabBtns.push(createMockElement('button', registry, { 'data-tab': tab }));
  }
  for (const spd of ['0', '1', '2', '3']) {
    registry.speedBtns.push(createMockElement('button', registry, { class: 'speed-btn', 'data-speed': spd }));
  }

  const winListeners = new Map();
  const docListeners = new Map();
  const storageMap = new Map();
  let androidSavedJson = null;
  let androidSaveCalls = 0;

  const mockDocument = {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    getElementById(id) {
      return getOrCreateById(id);
    },
    querySelectorAll(sel) {
      if (sel === '[data-tool]') return registry.toolBtns;
      if (sel === '#side-rail [data-tab]') return registry.sideTabBtns;
      if (sel === '[data-modal]') return registry.modalBtns;
      if (sel === '.speed-btn') return registry.speedBtns;
      if (sel === '#dock-items-strip [data-act]') {
        return getOrCreateById('dock-items-strip').querySelectorAll('[data-act]');
      }
      if (sel === '[data-compact-tab]') {
        return getOrCreateById('compact-tabs-row').querySelectorAll('[data-compact-tab]');
      }
      return [];
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  let rafCallback = null;
  const localStorageMock = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); }
  };

  const sandbox = {
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    JSON,
    RegExp,
    Error,
    Float32Array,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    performance: { now: () => 1000 },
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: (cb) => { rafCallback = cb; return 1; },
    localStorage: localStorageMock,
    document: mockDocument,
    navigator: { vibrate: () => {}, maxTouchPoints: 5, userAgent: 'Android Mobile' },
    screen: { orientation: { lock: () => Promise.resolve() } },
    visualViewport: { width: VIEW_W, height: VIEW_H, addEventListener() {} },
    ResizeObserver: class { observe() {} },
    Blob: class {},
    URL: { createObjectURL: () => '', revokeObjectURL() {} },
    FileReader: class {},
    window: null
  };

  sandbox.window = sandbox;
  sandbox.innerWidth = VIEW_W;
  sandbox.innerHeight = VIEW_H;
  sandbox.devicePixelRatio = 1;
  sandbox.scrollTo = () => {};
  sandbox.matchMedia = () => ({ matches: false });
  sandbox.addEventListener = (type, fn) => {
    if (!winListeners.has(type)) winListeners.set(type, []);
    winListeners.get(type).push(fn);
  };
  sandbox.dispatchWindowEvent = (type, ev = {}) => {
    for (const fn of (winListeners.get(type) || [])) {
      fn({ target: { tagName: 'BODY' }, preventDefault() {}, ...ev });
    }
  };

  if (useAndroidBridge) {
    sandbox.BarkitectNative = {
      loadInitialSaveEnvelope: () => androidSavedJson,
      saveUnifiedJsonWithForce: (json) => {
        androidSavedJson = String(json);
        androidSaveCalls++;
        return true;
      },
      saveUnifiedJson: (json) => {
        androidSavedJson = String(json);
        androidSaveCalls++;
        return true;
      },
      clearAllSaves: () => {
        androidSavedJson = null;
        return true;
      }
    };
  }

  const ctx = vm.createContext(sandbox);
  vm.runInContext(navSrc, ctx);
  vm.runInContext(saveSrc, ctx);
  vm.runInContext(staffSrc, ctx);
  vm.runInContext(rotSrc, ctx);
  vm.runInContext(renderSrc, ctx);
  vm.runInContext(gameSrc, ctx);

  // Trigger DOMContentLoaded to boot start()
  sandbox.dispatchWindowEvent('DOMContentLoaded');

  const B = sandbox.Barkitect;
  const qa = B.__QA__;
  const state = qa.getState();
  const park = qa.activePark();

  if (skipTutorial) {
    state.tutorialStep = 99;
    state.tutorialIntroConfirmed = true;
    state.simSpeed = simSpeed;
  }
  state.cash = cash;
  park.rating = rating;
  park.structures = initialStructures.map((s) => ({
    tier: 1,
    condition: 100,
    isBroken: false,
    price: qa.CATALOG.STRUCTURES[s.type]?.defaultPrice || 0,
    assignedAttendantId: null,
    usesToday: 0,
    revToday: 0,
    totalUses: 0,
    totalRevenue: 0,
    rotation: 0,
    ...s
  }));
  park.fences = { ...initialFences };
  park.pathTiles = { ...initialPaths };
  qa.rebuildNav();
  qa.updateHud();

  const baselineSaveCalls = androidSaveCalls;

  function worldToClient(wx, wy) {
    return B.IsoMath.worldToScreen(wx, wy, 0, qa.activePark().camera, VIEW_W, VIEW_H);
  }

  function tapWorld(wx, wy) {
    const pt = worldToClient(wx, wy);
    qa.handleCanvasTap(pt.x, pt.y, VIEW_W, VIEW_H);
  }

  function tapTile(tx, ty) {
    tapWorld(tx + 0.5, ty + 0.5);
  }

  function tapEdge(x, y, horizontal) {
    // Offset slightly inside the edge so nearestEdge resolves unambiguously
    if (horizontal) {
      tapWorld(x + 0.5, y + 0.04);
    } else {
      tapWorld(x + 0.04, y + 0.5);
    }
  }

  function pointerTapWorld(wx, wy, { cancel = false, dragPx = 0 } = {}) {
    const pt = worldToClient(wx, wy);
    canvasEl.dispatchEvent('pointerdown', { pointerId: 1, clientX: pt.x, clientY: pt.y, button: 0, buttons: 1 });
    if (dragPx > 0) {
      canvasEl.dispatchEvent('pointermove', { pointerId: 1, clientX: pt.x + dragPx, clientY: pt.y, button: 0, buttons: 1 });
    }
    canvasEl.dispatchEvent(cancel ? 'pointercancel' : 'pointerup', {
      pointerId: 1,
      clientX: pt.x + dragPx,
      clientY: pt.y,
      button: 0,
      buttons: 0
    });
  }

  function pressKey(key, extra = {}) {
    sandbox.dispatchWindowEvent('keydown', { key, shiftKey: false, ...extra });
  }

  function clickSpeed(spd) {
    const btn = registry.speedBtns.find((b) => Number(b.dataset.speed) === spd);
    assert.ok(btn, `Missing speed button for ${spd}`);
    btn.click();
  }

  function getToast() {
    return getOrCreateById('toast-banner').textContent;
  }

  return {
    B,
    qa,
    state,
    park: () => qa.activePark(),
    doc: mockDocument,
    canvasEl,
    registry,
    sandbox,
    worldToClient,
    tapWorld,
    tapTile,
    tapEdge,
    pointerTapWorld,
    pressKey,
    clickSpeed,
    getToast,
    getSaveCount: () => androidSaveCalls - baselineSaveCalls,
    getAndroidSavedJson: () => androidSavedJson,
    getRafCallback: () => rafCallback,
    getStorage: () => storageMap
  };
}

function buildRectFence(park, x0, y0, w, h, tier = 1, skipEdgeKey = null) {
  for (let x = x0; x < x0 + w; x++) {
    const topK = `${x},${y0},H`;
    const botK = `${x},${y0 + h},H`;
    if (topK !== skipEdgeKey) park.fences[topK] = { x, y: y0, horizontal: true, tier, isGate: false };
    if (botK !== skipEdgeKey) park.fences[botK] = { x, y: y0 + h, horizontal: true, tier, isGate: false };
  }
  for (let y = y0; y < y0 + h; y++) {
    const leftK = `${x0},${y},V`;
    const rightK = `${x0 + w},${y},V`;
    if (leftK !== skipEdgeKey) park.fences[leftK] = { x: x0, y, horizontal: false, tier, isGate: false };
    if (rightK !== skipEdgeKey) park.fences[rightK] = { x: x0 + w, y, horizontal: false, tier, isGate: false };
  }
}

// ============================================================================
// A. OBJECT PLACEMENT (Tests 1–7)
// ============================================================================

test('A1. Valid placement places 1x1, 2x1, 2x2, 3x2, and 4x3 structures with accurate cost, occupancy, and save', () => {
  const g = bootGame({ cash: 5000, rating: 4.0 });
  const placements = [
    { type: 'BENCH', x: 13, y: 13, w: 1, h: 1 },
    { type: 'AGILITY_RAMP', x: 15, y: 13, w: 1, h: 3 },
    { type: 'SPLASH_PAD', x: 18, y: 13, w: 2, h: 2 },
    { type: 'PUPPY_SLIDE', x: 13, y: 16, w: 3, h: 2 },
    { type: 'PAW_COASTER', x: 17, y: 16, w: 4, h: 3 }
  ];

  let expectedCash = 5000;
  for (const p of placements) {
    const cost = g.qa.CATALOG.STRUCTURES[p.type].cost;
    g.qa.setTool({ kind: 'structure', type: p.type });
    g.state.itemRotation = 0;
    const savesBefore = g.getSaveCount();
    g.tapTile(p.x, p.y);
    expectedCash -= cost;
    assert.equal(g.state.cash, expectedCash, `${p.type} cash deduction mismatch`);
    assert.ok(g.getSaveCount() > savesBefore, `${p.type} placement must trigger saveState`);
    const nav = g.qa.getNavCache();
    for (let dx = 0; dx < p.w; dx++) {
      for (let dy = 0; dy < p.h; dy++) {
        assert.ok(nav.occupied.has(`${p.x + dx},${p.y + dy}`), `${p.type} tile (${p.x + dx},${p.y + dy}) must be occupied`);
      }
    }
  }
  assert.equal(g.park().structures.length, 5);
  assert.equal(g.park().todayExpense.builds, 5000 - expectedCash);
});

test('A2. Invalid placement rejects occupied structure tiles and park entrance tile without deducting cash', () => {
  const g = bootGame({
    cash: 2000,
    initialStructures: [{ id: 's1', type: 'PUPPY_SLIDE', x: 14, y: 14, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  // Overlap secondary tile (16, 15) of 3x2 Puppy Slide
  g.tapTile(16, 15);
  assert.equal(g.park().structures.length, 1);
  assert.equal(g.state.cash, 2000);

  // Attempt placement directly on park entranceTile (17, 23)
  g.tapTile(g.park().entranceTile.x, g.park().entranceTile.y);
  assert.equal(g.park().structures.length, 1);
  assert.equal(g.state.cash, 2000);
});

test('A3. Invalid placement rejects unowned plots, negative coordinates, and partial boundary overhang', () => {
  const g = bootGame({ cash: 3000 });
  // Owned starting plot is (1,1) => tiles 12..23 in x and y
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  g.tapTile(11, 15); // outside left edge
  g.tapTile(24, 15); // outside right edge
  assert.equal(g.park().structures.length, 0);
  assert.equal(g.state.cash, 3000);

  // Partial overhang: 3x2 Puppy Slide at (22, 15) spills onto x=24
  g.qa.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  g.state.itemRotation = 0;
  g.tapTile(22, 15);
  assert.equal(g.park().structures.length, 0);
  assert.equal(g.state.cash, 3000);
});

test('A4. Pre-placement rotation updates rectangular footprints accurately for 2x1 and 2x3 structures', () => {
  const g = bootGame({ cash: 3000 });
  // 2x3 Agility A-Frame (with waiting strip) rotated 90 deg at x=22, y=14 becomes 3x2 (x=22,23,24 -> OOB),
  // while rot=0 is 2x3 (x=22,23; y=14,15,16) which fits cleanly inside the owned plot!
  g.qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  g.state.itemRotation = 1;
  assert.equal(g.qa.evaluateStructurePlacement(g.park(), 'AGILITY_RAMP', 22, 14, 1).valid, false);
  g.qa.tryRotateActivePlacement(1); // rot=2 -> 2x3
  assert.equal(g.state.itemRotation, 2);
  g.tapTile(22, 14);
  assert.equal(g.park().structures.length, 1);
  assert.equal(g.park().structures[0].rotation, 2);
  const nav = g.qa.getNavCache();
  assert.ok(nav.occupied.has('22,14') && nav.occupied.has('23,16'));
  assert.equal(nav.occupied.has('24,14'), false);
});

test('A5. Placement rejects star-locked structures and unaffordable structures', () => {
  const g = bootGame({ cash: 50, rating: 0.5 });
  // Star-locked Splash Pad requires 1.0★
  g.qa.setTool({ kind: 'structure', type: 'SPLASH_PAD' });
  g.tapTile(14, 14);
  assert.equal(g.park().structures.length, 0);
  assert.equal(g.state.cash, 50);

  // Unaffordable Bench costs $85
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  g.tapTile(14, 14);
  assert.equal(g.park().structures.length, 0);
  assert.equal(g.state.cash, 50);
});

test('A6. [Audit CB-5] Placing a multi-tile structure across an existing interior solid fence edge is blocked', () => {
  const g = bootGame({
    cash: 2000,
    initialFences: {
      // Vertical fence between tile (15,15) and (16,15)
      '16,15,V': { x: 16, y: 15, horizontal: false, tier: 1, isGate: false }
    }
  });
  g.qa.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' }); // 3x2 spanning x=15..17, y=15..16
  g.state.itemRotation = 0;
  g.tapTile(15, 15);
  assert.equal(g.park().structures.length, 0, 'Multi-tile structure must NOT straddle an existing interior fence');
  assert.equal(g.state.cash, 2000);
});

test('A7. [Audit CB-3] pointercancel gesture interruption never triggers construction placement or spending', () => {
  const g = bootGame({ cash: 2000 });
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  // Simulate Android touch gesture interrupted by system swipe/palm rejection (pointercancel)
  g.pointerTapWorld(15.5, 15.5, { cancel: true });
  assert.equal(g.park().structures.length, 0, 'pointercancel must NEVER place a structure');
  assert.equal(g.state.cash, 2000, 'pointercancel must NEVER deduct cash');
});

// ============================================================================
// B. OBJECT MOVEMENT & RELOCATION (Tests 8–13)
// ============================================================================

test('B8. Valid relocation moves structure cleanly with zero cost, updated occupancy, and persistence', () => {
  const g = bootGame({
    cash: 1500,
    initialStructures: [{ id: 's1', type: 'AGILITY_RAMP', x: 13, y: 13, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  g.tapTile(13, 13); // select structure
  assert.equal(g.state.tool.structureId, 's1');

  const savesBefore = g.getSaveCount();
  g.tapTile(18, 18); // relocate to empty spot
  assert.equal(g.park().structures[0].x, 18);
  assert.equal(g.park().structures[0].y, 18);
  assert.equal(g.state.cash, 1500, 'Relocation must be free');
  assert.equal(g.state.tool.kind, 'inspect');
  assert.ok(g.getSaveCount() > savesBefore);
  const nav = g.qa.getNavCache();
  assert.equal(nav.occupied.has('13,13'), false);
  assert.equal(nav.occupied.has('13,14'), false);
  assert.equal(nav.occupied.has('13,15'), false);
  assert.ok(nav.occupied.has('18,18') && nav.occupied.has('18,19') && nav.occupied.has('18,20'));
});

test('B9. Invalid relocation onto occupied tile, entrance tile, or out-of-bounds preserves original coordinates', () => {
  const g = bootGame({
    initialStructures: [
      { id: 's1', type: 'BENCH', x: 13, y: 13, rotation: 0 },
      { id: 's2', type: 'WATER_BOWL', x: 16, y: 16, rotation: 0 }
    ]
  });
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: 's1' });
  g.tapTile(16, 16); // occupied
  assert.deepEqual({ x: g.park().structures[0].x, y: g.park().structures[0].y }, { x: 13, y: 13 });
  g.tapTile(g.park().entranceTile.x, g.park().entranceTile.y); // entrance
  assert.deepEqual({ x: g.park().structures[0].x, y: g.park().structures[0].y }, { x: 13, y: 13 });
  g.tapTile(24, 15); // outside bounds
  assert.deepEqual({ x: g.park().structures[0].x, y: g.park().structures[0].y }, { x: 13, y: 13 });
});

test('B10. Cancelling movement via Escape or Done preserves original X/Y coordinates and rotation', () => {
  const g = bootGame({
    initialStructures: [{ id: 's1', type: 'BENCH', x: 14, y: 15, rotation: 2 }]
  });
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  g.tapTile(14, 15);
  // Hover somewhere else before cancelling
  g.state.ghost = { tile: { x: 20, y: 20 }, edge: null, valid: true };
  g.pressKey('Escape');
  assert.equal(g.state.tool.kind, 'inspect');
  assert.deepEqual(
    { x: g.park().structures[0].x, y: g.park().structures[0].y, rotation: g.park().structures[0].rotation },
    { x: 14, y: 15, rotation: 2 }
  );

  // Repeat with Done button
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  g.tapTile(14, 15);
  g.state.ghost = { tile: { x: 19, y: 19 }, edge: null, valid: true };
  g.doc.getElementById('move-done-btn').click();
  assert.equal(g.state.tool.kind, 'inspect');
  assert.deepEqual(
    { x: g.park().structures[0].x, y: g.park().structures[0].y, rotation: g.park().structures[0].rotation },
    { x: 14, y: 15, rotation: 2 }
  );
});

test('B11. Park Entrance Gate relocation accepts empty outer edge tiles and rejects interior or occupied tiles', () => {
  const g = bootGame({
    initialStructures: [{ id: 's1', type: 'BENCH', x: 12, y: 15, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  g.tapTile(g.park().entranceTile.x, g.park().entranceTile.y);
  assert.equal(g.state.tool.movingGate, true);

  // Reject interior tile (15,15)
  g.tapTile(15, 15);
  assert.deepEqual({ x: g.park().entranceTile.x, y: g.park().entranceTile.y }, { x: 17, y: 23 });

  // Reject occupied boundary tile (12,15)
  g.tapTile(12, 15);
  assert.deepEqual({ x: g.park().entranceTile.x, y: g.park().entranceTile.y }, { x: 17, y: 23 });

  // Accept empty boundary tile (12,18)
  g.tapTile(12, 18);
  assert.deepEqual({ x: g.park().entranceTile.x, y: g.park().entranceTile.y }, { x: 12, y: 18 });
  assert.ok(g.qa.getNavCache().reachable.has('12,18'));
});

test('B12. Move + Rotate stays separated: rotating in Move locks original X/Y, then moving relocates separately', () => {
  const g = bootGame({
    initialStructures: [{ id: 's1', type: 'BENCH', x: 14, y: 14, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  g.tapTile(14, 14);
  g.state.ghost = { tile: { x: 20, y: 20 }, edge: null, valid: true };
  // Rotate right -> enters shared rotate session anchored at (14,14)
  g.doc.getElementById('rotate-cw-btn').click();
  assert.equal(g.state.tool.kind, 'rotate');
  g.doc.getElementById('move-done-btn').click();
  // Returned to Move mode with confirmed rotation and locked original coordinates
  assert.equal(g.state.tool.kind, 'relocate');
  assert.deepEqual(
    { x: g.park().structures[0].x, y: g.park().structures[0].y, rotation: g.park().structures[0].rotation },
    { x: 14, y: 14, rotation: 1 }
  );
  // Now separately move to (19, 19)
  g.tapTile(19, 19);
  assert.deepEqual(
    { x: g.park().structures[0].x, y: g.park().structures[0].y, rotation: g.park().structures[0].rotation },
    { x: 19, y: 19, rotation: 1 }
  );
});

test('B13. [Audit CB-10] Entering Photo Mode or switching parks cleanly clears active construction and rotation sessions', () => {
  const g = bootGame({
    initialStructures: [{ id: 's1', type: 'BENCH', x: 14, y: 14, rotation: 0 }]
  });
  // Enter Rotate mode then enter Photo Mode
  g.qa.enterRotateMode('s1', 'inspect');
  assert.equal(g.state.tool.kind, 'rotate');
  g.qa.enterPhotoMode();
  assert.equal(g.state.tool.kind, 'inspect', 'enterPhotoMode must exit active rotate/construction tool');
  assert.equal(g.qa.rotationController.isActive(), false, 'enterPhotoMode must clear active rotation session');
  assert.ok(g.doc.getElementById('move-banner').classList.contains('hidden'), 'move-banner must be hidden in Photo Mode');

  // Unlock second park and switch while in Move mode
  g.qa.exitPhotoMode();
  g.state.parks.LAKESIDE_RETREAT.unlocked = true;
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: 's1' });
  g.qa.selectOrUnlockPark('LAKESIDE_RETREAT');
  assert.equal(g.state.tool.kind, 'inspect', 'selectOrUnlockPark must reset active relocate tool');
});

// ============================================================================
// C. OBJECT ROTATION REGRESSION GUARD (Tests 14–17)
// ============================================================================

test('C14. Unified Move and Inspect rotation left/right/multi-step/cancel produce identical results', () => {
  const g = bootGame({
    initialStructures: [
      { id: 'b1', type: 'BENCH', x: 14, y: 14, rotation: 0 },
      { id: 'b2', type: 'BENCH', x: 17, y: 14, rotation: 0 }
    ]
  });
  // Rotate b1 via Move: Right, Right, Left -> rot=1 -> Done
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: null });
  g.tapTile(14, 14);
  g.doc.getElementById('rotate-cw-btn').click();
  g.doc.getElementById('rotate-cw-btn').click();
  g.doc.getElementById('rotate-ccw-btn').click();
  g.doc.getElementById('move-done-btn').click();

  // Rotate b2 via Inspect: same sequence
  g.qa.enterRotateMode('b2', 'inspect');
  g.doc.getElementById('rotate-cw-btn').click();
  g.doc.getElementById('rotate-cw-btn').click();
  g.doc.getElementById('rotate-ccw-btn').click();
  g.doc.getElementById('move-done-btn').click();

  assert.equal(g.park().structures[0].rotation, 1);
  assert.equal(g.park().structures[1].rotation, 1);

  // Cancel restores exact previous orientation
  g.qa.enterRotateMode('b2', 'inspect');
  g.doc.getElementById('rotate-cw-btn').click();
  g.doc.getElementById('rotate-cancel-btn').click();
  assert.equal(g.park().structures[1].rotation, 1);
});

test('C15. [Audit CB-5] Rotating a rectangular structure across an existing solid fence edge is blocked', () => {
  const g = bootGame({
    initialStructures: [{ id: 'r1', type: 'AGILITY_RAMP', x: 15, y: 15, rotation: 0 }], // 1x3: (15,15), (15,16), (15,17)
    initialFences: {
      // Vertical fence along right edge of (15,15), between (15,15) and (16,15)
      '16,15,V': { x: 16, y: 15, horizontal: false, tier: 1, isGate: false }
    }
  });
  // Rotating to rot=1 makes footprint 3x1: (15,15), (16,15), (17,15), which cuts directly across '16,15,V'!
  g.qa.enterRotateMode('r1', 'inspect');
  const stepRes = g.qa.rotationController.step(1);
  assert.equal(stepRes.valid, false, 'Rotating a structure across an existing fence edge must be blocked');
  const confirmRes = g.qa.rotationController.confirm();
  assert.equal(confirmRes.confirmed, false);
  assert.equal(g.park().structures[0].rotation, 0);
});

test('C16. Rotating rectangular structures updates navCache.occupied, structByTile, and interaction tiles', () => {
  const g = bootGame({
    initialStructures: [{ id: 'p1', type: 'AGILITY_RAMP', x: 15, y: 15, rotation: 1 }] // 3x2 (x=15..17, y=15..16)
  });
  assert.ok(g.qa.getNavCache().occupied.has('17,15'));
  assert.equal(g.qa.getNavCache().occupied.has('15,17'), false);

  g.qa.enterRotateMode('p1', 'inspect');
  g.qa.stepRotateMode(1); // rot=2 -> 2x3 (x=15..16, y=15..17)
  assert.equal(g.qa.confirmRotateMode(), true);

  const nav = g.qa.getNavCache();
  assert.equal(nav.occupied.has('17,15'), false, 'Old 3rd column must be released');
  assert.ok(nav.occupied.has('15,17') && nav.occupied.has('16,17'), 'New 3rd row must be occupied');
  assert.ok(nav.interactionTilesByStruct.get('p1').length > 0);
});

test('C17. Confirmed rotations persist cleanly across Android save bridge and export/import round-trip', () => {
  const g = bootGame({
    initialStructures: [{ id: 'p1', type: 'PUPPY_SLIDE', x: 15, y: 15, rotation: 0 }]
  });
  g.qa.enterRotateMode('p1', 'inspect');
  g.qa.stepRotateMode(-1); // rot = 3
  assert.equal(g.qa.confirmRotateMode(), true);

  const savedJson = g.getAndroidSavedJson();
  assert.ok(savedJson);
  const parsed = g.B.SaveCore.validateAndMigrateSavePayload(savedJson);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.stateData.parks.NEIGHBORHOOD_MEADOW.structures[0].rotation, 3);
});

// ============================================================================
// D. FENCING, ENCLOSURES & GATES (Tests 18–25)
// ============================================================================

test('D18. Valid 2x3 and 3x2 fenced enclosures unlock gates and form active paddocks once gated', () => {
  const g = bootGame();
  // 2x3 enclosure at (14,14)..(15,16)
  buildRectFence(g.park(), 14, 14, 2, 3, 1);
  g.qa.rebuildNav();
  assert.equal(g.B.ParkNav.evaluateGatePrerequisite(g.park()).unlocked, true);
  g.park().fences['14,14,H'].isGate = true;
  g.qa.rebuildNav();
  assert.equal(g.park().paddocks.length, 1);
  assert.equal(g.park().paddocks[0].tiles.length, 6);

  // 3x2 enclosure at (18,14)..(20,15)
  buildRectFence(g.park(), 18, 14, 3, 2, 1);
  g.park().fences['18,14,H'].isGate = true;
  g.qa.rebuildNav();
  assert.equal(g.park().paddocks.length, 2);
});

test('D19. Undersized (1x3, 2x2, 1x5) and incomplete (2-gap) enclosures reject gate unlock and paddock creation', () => {
  for (const [w, h] of [[1, 3], [2, 2], [1, 5]]) {
    const g = bootGame();
    buildRectFence(g.park(), 14, 14, w, h, 1);
    g.qa.rebuildNav();
    const res = g.B.ParkNav.evaluateGatePrerequisite(g.park());
    assert.equal(res.unlocked, false, `${w}x${h} must remain locked`);
    assert.equal(res.reason, 'too_small');
  }

  // 2-gap incomplete 3x3 perimeter
  const gGap = bootGame();
  buildRectFence(gGap.park(), 14, 14, 3, 3, 1, '14,14,H');
  delete gGap.park().fences['15,14,H'];
  gGap.qa.rebuildNav();
  assert.equal(gGap.B.ParkNav.evaluateGatePrerequisite(gGap.park()).unlocked, false);
});

test('D20. Disconnected fence segments never unlock gates', () => {
  const g = bootGame();
  for (let i = 0; i < 6; i++) {
    g.park().fences[`${13 + i},14,H`] = { x: 13 + i, y: 14, horizontal: true, tier: 1, isGate: false };
    g.park().fences[`${13 + i},18,H`] = { x: 13 + i, y: 18, horizontal: true, tier: 1, isGate: false };
  }
  g.qa.rebuildNav();
  assert.equal(g.B.ParkNav.evaluateGatePrerequisite(g.park()).unlocked, false);
});

test('D21. [Audit CB-1] Fence and gate placement rejects edges outside owned park boundaries', () => {
  const g = bootGame({ cash: 1000 });
  g.qa.setTool({ kind: 'fence', tier: 1, isGate: false });
  // Completely outside owned plot (12..23)
  g.tapEdge(5, 5, true);
  assert.equal(Object.keys(g.park().fences).length, 0, 'Fence must NOT be placed outside owned park plots');
  assert.equal(g.state.cash, 1000, 'Cash must NOT be deducted for out-of-bounds fence');
});

test('D22. [Audit CB-2] Tapping an edge that already has the same fence or gate tier does not double-charge', () => {
  const g = bootGame({ cash: 1000 });
  g.qa.setTool({ kind: 'fence', tier: 1, isGate: false });
  g.tapEdge(15, 15, true);
  assert.equal(g.state.cash, 988);
  // Tap the exact same edge a second time
  g.tapEdge(15, 15, true);
  assert.equal(g.state.cash, 988, 'Repeated tap on identical fence edge must NOT charge cash again');
});

test('D23. [Audit CB-4] Gate placement is blocked on standalone open-grass edges off a valid enclosure', () => {
  const g = bootGame({ cash: 1000 });
  // Create one valid 2x3 enclosure so gate tool unlocks globally
  buildRectFence(g.park(), 13, 13, 2, 3, 1);
  g.qa.rebuildNav();

  g.qa.setTool({ kind: 'fence', tier: 1, isGate: true });
  // Attempt to place gate far away in open grass at (20, 20)
  g.tapEdge(20, 20, true);
  assert.equal(g.park().fences['20,20,H'], undefined, 'Gate must NOT be placed off-enclosure in open grass');
  assert.equal(g.state.cash, 1000);
});

test('D24. [Audit CB-5] Placing a fence directly through the interior of a multi-tile structure is blocked', () => {
  const g = bootGame({
    cash: 1000,
    initialStructures: [{ id: 's1', type: 'PUPPY_SLIDE', x: 14, y: 14, rotation: 0 }] // 3x2: x=14..16, y=14..15
  });
  g.qa.setTool({ kind: 'fence', tier: 1, isGate: false });
  // Vertical edge at x=15, y=14 runs directly between (14,14) and (15,14) inside the slide
  g.tapEdge(15, 14, false);
  assert.equal(g.park().fences['15,14,V'], undefined, 'Fence must NOT cut through interior of a multi-tile structure');
  assert.equal(g.state.cash, 1000);
});

test('D25. [Audit CB-12 & CB-9] Entrance tile is excluded from paddocks and paddock rule badges render valid coordinates', () => {
  // CB-12: Fence enclosing park.entranceTile (17,23) plus 5 adjacent tiles
  const g1 = bootGame();
  buildRectFence(g1.park(), 16, 22, 3, 2, 1); // covers x=16..18, y=22..23 (includes entrance 17,23!)
  g1.park().fences['16,22,H'].isGate = true;
  g1.qa.rebuildNav();
  assert.equal(g1.park().paddocks.length, 0, 'Region containing park entranceTile must NOT be classified as a paddock');

  // CB-9: Valid paddock with SMALL_ONLY rule renders SM badge at finite (non-NaN) screen coordinates
  const g2 = bootGame();
  buildRectFence(g2.park(), 14, 14, 2, 3, 1);
  g2.park().fences['14,14,H'].isGate = true;
  g2.qa.rebuildNav();
  g2.park().paddocks[0].rule = 'SMALL_ONLY';

  const mockCtx = createMockCanvasContext();
  g2.B.ParkRenderer.renderOverlay2D(mockCtx, VIEW_W, VIEW_H, g2.state, g2.qa.CATALOG);
  const smBadge = mockCtx.calls.fillText.find((t) => t.text === 'SM');
  assert.ok(smBadge, 'Expected SM badge draw call');
  assert.ok(Number.isFinite(smBadge.x) && Number.isFinite(smBadge.y), `SM badge coords must be finite, got (${smBadge.x}, ${smBadge.y})`);
});

// ============================================================================
// E. PATHS & CLEAR / REFUNDS (Tests 26–31)
// ============================================================================

test('E26. Valid path placement deducts cost, sets tier, improves A* step cost, and persists', () => {
  const g = bootGame({ cash: 1000, rating: 4.5 });
  g.qa.setTool({ kind: 'path', tier: 1 });
  const savesBefore = g.getSaveCount();
  g.tapTile(16, 20);
  assert.equal(g.park().pathTiles['16,20'], 1);
  assert.equal(g.state.cash, 990);
  assert.ok(g.getSaveCount() > savesBefore);

  // Upgrade same tile to Tier 3 ($60 - $6 T1 salvage refund = $54 net)
  g.qa.setTool({ kind: 'path', tier: 3 });
  g.tapTile(16, 20);
  assert.equal(g.park().pathTiles['16,20'], 3);
  assert.equal(g.state.cash, 936);
});

test('E27. Paths are allowed underneath buildings while keeping building tiles non-walkable in navCache', () => {
  const g = bootGame({
    cash: 1000,
    initialStructures: [{ id: 'b1', type: 'BENCH', x: 15, y: 15, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'path', tier: 1 });
  g.tapTile(15, 15);
  assert.equal(g.park().pathTiles['15,15'], 1, 'Confirmed rule: paths allowed under buildings');
  assert.equal(g.state.cash, 990);
  assert.equal(g.qa.getNavCache().isWalkable(15, 15), false, 'Building tile must remain non-walkable');
});

test('E28. Invalid path placement outside owned bounds and duplicate same-tier taps do not deduct cash', () => {
  const g = bootGame({ cash: 1000 });
  g.qa.setTool({ kind: 'path', tier: 1 });
  g.tapTile(5, 5); // outside bounds
  assert.equal(g.park().pathTiles['5,5'], undefined);
  assert.equal(g.state.cash, 1000);

  g.tapTile(15, 15);
  assert.equal(g.state.cash, 990);
  // Same-tier re-tap (and short drag 8px then pointerup) must not charge again
  g.pointerTapWorld(15.5, 15.5, { dragPx: 8 });
  assert.equal(g.state.cash, 990);
});

test('E29. Path adjacency and 4-way intersection connections resolve neighbor masks cleanly', () => {
  const g = bootGame({
    initialPaths: {
      '16,16': 3, // center of 4-way intersection
      '16,15': 3, // up
      '16,17': 3, // down
      '15,16': 3, // left
      '17,16': 3  // right
    }
  });
  const pt = g.park().pathTiles;
  const openEdges = (tx, ty) => ({
    nUp: !pt[`${tx},${ty - 1}`],
    nDn: !pt[`${tx},${ty + 1}`],
    nLt: !pt[`${tx - 1},${ty}`],
    nRt: !pt[`${tx + 1},${ty}`]
  });
  // Center intersection has 0 outer curbs; arm ends have 3 outer curbs
  assert.deepEqual(openEdges(16, 16), { nUp: false, nDn: false, nLt: false, nRt: false });
  assert.deepEqual(openEdges(16, 15), { nUp: true, nDn: false, nLt: true, nRt: true });

  // A* pathfinder routes cleanly along the paved intersection
  const route = g.B.ParkNav.findPath(g.qa.getNavCache(), g.park(), 15, 16, [{ x: 17, y: 16 }]);
  assert.ok(route && route.some((t) => t.x === 16 && t.y === 16));
});

test('E30. [Audit CB-7 & CB-11] Clear/Sell refunds 60% for structures, fences, gates, and paths, saves state, and cleans attendant refs', () => {
  const g = bootGame({
    cash: 1000,
    initialStructures: [{ id: 'r1', type: 'PUPPY_SLIDE', x: 14, y: 14, rotation: 0 }],
    initialFences: {
      '18,18,H': { x: 18, y: 18, horizontal: true, tier: 2, isGate: false },  // cost $30 -> 60% = $18
      '19,18,H': { x: 19, y: 18, horizontal: true, tier: 2, isGate: true }    // cost $65 -> 60% = $39
    },
    initialPaths: {
      '20,20': 3 // cost $60 -> 60% = $36
    }
  });
  // Add an attendant assigned to r1
  g.park().staff.push({ id: 'att1', role: 'ATTENDANT', name: 'Amina', level: 1, fx: 14.5, fy: 16.5, assignedStructureId: null });
  g.qa.rebuildNav();
  assert.equal(g.park().staff[0].assignedStructureId, 'r1');

  g.qa.setTool({ kind: 'bulldoze' });

  // 1. Clear structure -> 60% of $480 = $288, saves state, clears attendant.assignedStructureId
  let savesBefore = g.getSaveCount();
  g.tapTile(14, 14);
  assert.equal(g.park().structures.length, 0);
  assert.equal(g.state.cash, 1288);
  assert.ok(g.getSaveCount() > savesBefore, 'Bulldozing structure must call saveState(true)');
  assert.equal(g.park().staff[0].assignedStructureId, null, 'Idle attendant assignedStructureId must clear when structure is removed');

  // 2. Clear fence -> 60% of $30 = $18, updates HUD & saves
  savesBefore = g.getSaveCount();
  g.tapEdge(18, 18, true);
  assert.equal(g.park().fences['18,18,H'], undefined);
  assert.equal(g.state.cash, 1306, 'Clearing fence must refund 60% ($18)');
  assert.ok(g.getSaveCount() > savesBefore, 'Clearing fence must call saveState(true)');

  // 3. Clear gate -> 60% of $65 = $39, updates HUD & saves
  savesBefore = g.getSaveCount();
  g.tapEdge(19, 18, true);
  assert.equal(g.park().fences['19,18,H'], undefined);
  assert.equal(g.state.cash, 1345, 'Clearing gate must refund 60% ($39)');
  assert.ok(g.getSaveCount() > savesBefore, 'Clearing gate must call saveState(true)');

  // 4. Clear path -> 60% of $60 = $36, updates HUD & saves
  savesBefore = g.getSaveCount();
  g.tapTile(20, 20);
  assert.equal(g.park().pathTiles['20,20'], undefined);
  assert.equal(g.state.cash, 1381, 'Clearing path must refund 60% ($36)');
  assert.ok(g.getSaveCount() > savesBefore, 'Clearing path must call saveState(true)');
});

test('E31. [Audit CB-7] Clear (bulldoze) mode pauses simulation via PauseManager and restores prior speed on exit', () => {
  const g = bootGame({ simSpeed: 2 });
  assert.equal(g.state.simSpeed, 2);
  g.qa.setTool({ kind: 'bulldoze' });
  assert.equal(g.state.simSpeed, 0, 'Entering bulldoze/clear mode must pause simulation');
  g.qa.setTool({ kind: 'inspect' });
  assert.equal(g.state.simSpeed, 2, 'Exiting bulldoze/clear mode must restore prior speed');
});

// ============================================================================
// F. SIMULATION PAUSE & SPEED RESTORATION (Tests 32–37)
// ============================================================================

test('F32. Construction tools auto-pause simulation and restore exact pre-construction speed (0x/1x/2x/3x)', () => {
  for (const startSpd of [0, 1, 2, 3]) {
    const g = bootGame({ simSpeed: startSpd });
    g.qa.setTool({ kind: 'structure', type: 'BENCH' });
    assert.equal(g.state.simSpeed, 0);
    g.qa.setTool({ kind: 'inspect' });
    assert.equal(g.state.simSpeed, startSpd, `Speed ${startSpd}x must be restored after exiting construction`);
  }
});

test('F33. Switching directly across construction tools preserves original preBuildSpeed', () => {
  const g = bootGame({
    simSpeed: 3,
    initialStructures: [{ id: 'b1', type: 'BENCH', x: 14, y: 14, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'path', tier: 1 });
  assert.equal(g.state.simSpeed, 0);
  g.qa.setTool({ kind: 'fence', tier: 1, isGate: false });
  assert.equal(g.state.simSpeed, 0);
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  assert.equal(g.state.simSpeed, 0);
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: 'b1' });
  assert.equal(g.state.simSpeed, 0);
  g.qa.enterRotateMode('b1', 'move');
  assert.equal(g.state.simSpeed, 0);
  g.qa.cancelRotateMode(); // returns to relocate
  assert.equal(g.state.simSpeed, 0);
  g.qa.setTool({ kind: 'inspect' });
  assert.equal(g.state.simSpeed, 3, 'Original 3x speed must survive chained construction tool switches');
});

test('F34. [Audit CB-6] Tapping speed buttons or Space during construction keeps sim paused and applies speed on exit', () => {
  const g = bootGame({ simSpeed: 1 });
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  assert.equal(g.state.simSpeed, 0);

  // Player taps 3x while building -> must stay paused (0x) and queue 3x for exit
  g.clickSpeed(3);
  assert.equal(g.state.simSpeed, 0, 'Simulation must remain paused while construction tool is active');
  assert.equal(g.state.preBuildSpeed, 3, 'Chosen 3x speed should be queued in preBuildSpeed');

  g.qa.setTool({ kind: 'inspect' });
  assert.equal(g.state.simSpeed, 3, 'Queued 3x speed must activate upon exiting construction');
});

test('F35. Cancelling construction via Escape or Rotate Cancel restores pre-construction simulation speed', () => {
  const g = bootGame({
    simSpeed: 2,
    initialStructures: [{ id: 'b1', type: 'BENCH', x: 14, y: 14, rotation: 0 }]
  });
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  assert.equal(g.state.simSpeed, 0);
  g.pressKey('Escape');
  assert.equal(g.state.tool.kind, 'inspect');
  assert.equal(g.state.simSpeed, 2);

  g.qa.enterRotateMode('b1', 'inspect');
  assert.equal(g.state.simSpeed, 0);
  g.qa.cancelRotateMode();
  assert.equal(g.state.simSpeed, 2);
});

test('F36. [Audit CB-6] Tutorial intro pause and decision-modal pause are never overridden by construction exit or Space', () => {
  // 1. Decision modal pause + construction tool exit + Space key
  const g = bootGame({ simSpeed: 2 });
  g.qa.PauseManager.enterDecisionPause();
  assert.equal(g.state.simSpeed, 0);
  assert.equal(g.state.preDecisionSpeed, 2);

  // Press Space while decision modal is active -> must stay paused!
  g.pressKey(' ');
  assert.equal(g.state.simSpeed, 0, 'Space key must NOT unpause while a decision modal pause is active');

  // Enter & exit build tool while decision modal pause is active -> must stay paused!
  g.qa.setTool({ kind: 'path', tier: 1 });
  g.qa.setTool({ kind: 'inspect' });
  assert.equal(g.state.simSpeed, 0);

  // Exiting decision modal restores 2x
  g.qa.PauseManager.exitDecisionPause();
  assert.equal(g.state.simSpeed, 2);

  // 2. Tutorial intro pause
  const gt = bootGame({ skipTutorial: false });
  assert.equal(gt.state.simSpeed, 0);
  gt.pressKey(' ');
  assert.equal(gt.state.simSpeed, 0, 'Tutorial intro pause must not be overridden by Space');
});

test('F37. [Audit CB-8] Portrait-block during build mode followed by build exit and landscape restore recovers original speed', () => {
  const g = bootGame({ simSpeed: 2 });
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  assert.equal(g.state.simSpeed, 0);

  // Rotate to portrait while in Build mode
  g.qa.PauseManager.setPortraitBlocked(true);
  assert.equal(g.state.simSpeed, 0);

  // Exit Build mode while portrait-blocked
  g.qa.setTool({ kind: 'inspect' });
  assert.equal(g.state.simSpeed, 0);

  // Rotate back to landscape -> must restore original 2x, NOT stay stuck at 0x!
  g.qa.PauseManager.setPortraitBlocked(false);
  assert.equal(g.state.simSpeed, 2, 'Returning to landscape must restore pre-build 2x speed instead of locking at 0x');
});

// ============================================================================
// G. ADDITIONAL AUDIT POLISH VERIFICATION (CB-13, CB-14, CB-15)
// ============================================================================

test('G38. [Audit CB-13] Brand-new structure placement displays top banner Left/Right rotate controls for touch devices', () => {
  const g = bootGame({ cash: 2000 });
  g.qa.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  const banner = g.doc.getElementById('move-banner');
  const ccw = g.doc.getElementById('rotate-ccw-btn');
  const cw = g.doc.getElementById('rotate-cw-btn');
  assert.equal(banner.classList.contains('hidden'), false, 'Build banner must be visible for structure placement');
  assert.equal(ccw.classList.contains('hidden'), false, 'Rotate Left button must be visible for structure placement');
  assert.equal(cw.classList.contains('hidden'), false, 'Rotate Right button must be visible for structure placement');
  cw.click();
  assert.equal(g.state.itemRotation, 1);
  g.doc.getElementById('move-done-btn').click();
  assert.equal(g.state.tool.kind, 'inspect');
});

test('G39. [Audit CB-14] buyPlot rejects duplicate, out-of-range, and non-adjacent parcels, logs expense, and saves', () => {
  const g = bootGame({ cash: 5000 });
  const startPlots = g.park().ownedPlots.length;
  // Duplicate (1,1) rejected
  g.qa.buyPlot(1, 1);
  assert.equal(g.park().ownedPlots.length, startPlots);
  assert.equal(g.state.cash, 5000);
  // Out-of-bounds (-1, 0) & non-adjacent (0, 0) rejected
  g.qa.buyPlot(-1, 0);
  g.qa.buyPlot(0, 0);
  assert.equal(g.park().ownedPlots.length, startPlots);
  assert.equal(g.state.cash, 5000);
  // Valid adjacent parcel (1, 0) accepted, logs build expense & saves
  const savesBefore = g.getSaveCount();
  g.qa.buyPlot(1, 0);
  assert.equal(g.park().ownedPlots.length, startPlots + 1);
  assert.equal(g.state.cash, 5000 - 1300);
  assert.equal(g.park().todayExpense.builds, 1300);
  assert.ok(g.getSaveCount() > savesBefore);
});

test('G40. [Audit CB-15] Invalid fence/gate hover ghost evaluates false and renders red warning overlay', () => {
  const g = bootGame();
  g.qa.setTool({ kind: 'fence', tier: 1, isGate: false });
  const pt = g.worldToClient(5.5, 5.04); // outside owned plots
  g.canvasEl.dispatchEvent('pointermove', { pointerId: 1, clientX: pt.x, clientY: pt.y, buttons: 0 });
  assert.ok(g.state.ghost && g.state.ghost.valid === false, 'Out-of-bounds fence hover must mark ghost invalid');
  const mockCtx = createMockCanvasContext();
  g.B.ParkRenderer.renderOverlay2D(mockCtx, VIEW_W, VIEW_H, g.state, g.qa.CATALOG);
  assert.ok(mockCtx.calls.strokes > 0, 'Invalid fence ghost must draw red warning highlight');
});

