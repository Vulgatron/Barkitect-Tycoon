import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { performance as nodePerf } from 'node:perf_hooks';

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
    getHireConfirmInFlight: () => hireConfirmInFlight,
    getPendingImport: () => pendingImportCandidate,
    getPendingPayRequestStaffId: () => pendingPayRequestStaffId,
    getLastSavedAtIso: () => lastSavedAtIso,
    getSaveController: () => saveController,
    getRotationController: () => rotationController,
    activePark,
    CATALOG,
    ENFORCEMENT,
    PauseManager,
    TutorialGate,
    isTutorialActive,
    confirmTutorialIntro,
    completeTutorialStep,
    advanceTutorialContinue,
    setTool,
    handleCanvasTap,
    enterRotateMode,
    stepRotateMode,
    confirmRotateMode,
    cancelRotateMode,
    requestHireStaff,
    confirmPendingHire,
    cancelPendingHire,
    openPayRequestModal,
    buyPlot,
    structureSellRefund,
    staffEffectiveWage,
    staffMarketWage,
    payrollInstallmentAmount,
    spawnVisitor,
    simulateTick,
    onNewDay,
    openModal,
    closeModal,
    renderInspector,
    updateHud,
    rebuildNav,
    assignAttendants,
    saveState,
    exportCurrentSave,
    handleRawImportedSave,
    applyConfirmedImport,
    executeConfirmedReset,
    setSpeed: (spd) => {
      PauseManager.requestSpeed(spd);
      updateHud();
    }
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

function matchesSelector(el, sel) {
  if (!sel) return false;
  if (sel.startsWith('#')) return el.id === sel.slice(1);
  if (sel.startsWith('.')) return el.classList.contains(sel.slice(1)) || (el.className || '').split(/\s+/).includes(sel.slice(1));
  const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
  if (attrMatch) {
    const [, attrName, attrVal] = attrMatch;
    if (attrName.startsWith('data-')) {
      const camel = attrName.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      if (!(camel in el.dataset)) return false;
      return attrVal === undefined ? true : el.dataset[camel] === attrVal;
    }
  }
  const tagAttrMatch = sel.match(/^([a-zA-Z]+)\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
  if (tagAttrMatch) {
    const [, tag, attrName, attrVal] = tagAttrMatch;
    if (el.tagName !== tag.toUpperCase()) return false;
    if (attrName.startsWith('data-')) {
      const camel = attrName.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      if (!(camel in el.dataset)) return false;
      return attrVal === undefined ? true : el.dataset[camel] === attrVal;
    }
  }
  return el.tagName === sel.toUpperCase();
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
    files: [],
    href: '',
    download: '',
    onclick: null,
    oninput: null,
    onchange: null,
    children,
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: VIEW_W, height: VIEW_H, right: VIEW_W, bottom: VIEW_H };
    },
    getContext() { return createMockCanvasContext(); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((f) => f !== fn));
    },
    dispatchEvent(evt) {
      for (const fn of listeners.get(evt.type) || []) fn(evt);
    },
    click() {
      if (this.disabled) return;
      if (typeof this.onclick === 'function') this.onclick({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} });
      this.dispatchEvent({ type: 'click', target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} });
    },
    appendChild(child) {
      children.push(child);
      if (child && child.id) registry.set(child.id, child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      return child;
    },
    setAttribute(k, v) {
      if (k === 'id') { this.id = String(v); registry.set(this.id, this); }
      else if (k === 'class') { this.className = String(v); }
      else if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        dataset[camel] = String(v);
      }
    },
    getAttribute(k) {
      if (k === 'id') return this.id;
      if (k === 'class') return this.className;
      return null;
    },
    querySelectorAll(sel) {
      const matches = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (matchesSelector(ch, sel)) matches.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return matches;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    get textContent() { return _textContent; },
    set textContent(v) { _textContent = String(v ?? ''); },
    get innerHTML() { return _innerHTML; },
    set innerHTML(html) {
      _innerHTML = String(html ?? '');
      children.length = 0;
      const tagRegex = /<(button|div|span|input|select|option|a|p|label)([^>]*)>/gi;
      let m;
      while ((m = tagRegex.exec(_innerHTML)) !== null) {
        const tag = m[1];
        const attrStr = m[2] || '';
        const parsedAttrs = {};
        const attrRegex = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
        let am;
        while ((am = attrRegex.exec(attrStr)) !== null) {
          parsedAttrs[am[1]] = am[2] !== undefined ? am[2] : '';
        }
        const child = createMockElement(tag, registry, parsedAttrs);
        children.push(child);
        if (child.id) registry.set(child.id, child);
      }
    }
  };
  if (el.id) registry.set(el.id, el);
  return el;
}

function createStorageMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
    _dump() { return Object.fromEntries(store.entries()); }
  };
}

function bootGame(opts = {}) {
  const storage = opts.storage || createStorageMock(opts.initialStorage || {});
  const registry = new Map();
  const toasts = [];
  const consoleErrors = [];
  const consoleWarnings = [];
  const windowListeners = new Map();
  const docListeners = new Map();

  const html = fs.readFileSync('docs/index.html', 'utf8');
  const idRegex = /<([a-zA-Z0-9]+)[^>]*\bid="([^"]+)"[^>]*>/g;
  let m;
  while ((m = idRegex.exec(html)) !== null) {
    createMockElement(m[1], registry, { id: m[2] });
  }

  const toastEl = registry.get('toast-banner');
  if (toastEl) {
    let innerText = '';
    Object.defineProperty(toastEl, 'textContent', {
      get() { return innerText; },
      set(v) { innerText = String(v ?? ''); if (innerText) toasts.push(innerText); }
    });
  }

  const documentMock = {
    hidden: false,
    documentElement: { clientWidth: VIEW_W, clientHeight: VIEW_H, style: { setProperty() {} } },
    body: { classList: createClassList(), appendChild(el) { return el; }, removeChild() {} },
    getElementById(id) { return registry.get(id) || null; },
    querySelectorAll(sel) {
      const out = [];
      for (const el of registry.values()) {
        if (matchesSelector(el, sel)) out.push(el);
      }
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    createElement(tag) { return createMockElement(tag, registry); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      for (const fn of docListeners.get(evt.type) || []) fn(evt);
    }
  };

  const trackedConsole = {
    log() {},
    info() {},
    warn(...args) { consoleWarnings.push(args.map(String).join(' ')); },
    error(...args) { consoleErrors.push(args.map(String).join(' ')); }
  };

  class MockBlob {
    constructor(parts, blobOpts) {
      this.parts = parts;
      this.textContent = parts.map((p) => String(p)).join('');
      this.type = (blobOpts && blobOpts.type) || '';
    }
  }

  const ctxObj = {
    console: trackedConsole,
    Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map, RegExp, Error, TypeError,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    Blob: MockBlob,
    URL: { createObjectURL() { return 'blob:mock'; }, revokeObjectURL() {} },
    localStorage: storage,
    navigator: { vibrate() {}, userAgent: 'MockBrowser' },
    document: documentMock,
    innerWidth: VIEW_W,
    innerHeight: VIEW_H,
    devicePixelRatio: 1,
    screen: { orientation: { addEventListener() {}, removeEventListener() {} } },
    visualViewport: { width: VIEW_W, height: VIEW_H, addEventListener() {}, removeEventListener() {} },
    scrollTo() {},
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    performance: { now: () => 1000 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      for (const fn of windowListeners.get(evt.type) || []) fn(evt);
    }
  };
  ctxObj.window = ctxObj;
  ctxObj.globalThis = ctxObj;

  const context = vm.createContext(ctxObj);
  vm.runInContext(navSrc, context, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, context, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, context, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, context, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(renderSrc, context, { filename: 'docs/render.js' });
  vm.runInContext(gameSrc, context, { filename: 'docs/game.js' });

  for (const fn of windowListeners.get('DOMContentLoaded') || []) fn();

  function tapWorld(wx, wy) {
    const park = ctxObj.Barkitect.__QA__.activePark();
    const scr = ctxObj.Barkitect.IsoMath.worldToScreen(wx, wy, 0, park.camera, VIEW_W, VIEW_H);
    ctxObj.Barkitect.__QA__.handleCanvasTap(scr.x, scr.y, VIEW_W, VIEW_H);
  }

  function tapEdge(x, y, horizontal) {
    const wx = horizontal ? x + 0.5 : x;
    const wy = horizontal ? y : y + 0.5;
    tapWorld(wx, wy);
  }

  function placeRectPaddock(x0, y0, w, h, tier = 1, gateEdge = 'bottom') {
    const qa = ctxObj.Barkitect.__QA__;
    qa.setTool({ kind: 'fence', tier, isGate: false });
    const gx = x0 + Math.floor(w / 2);
    // Top & bottom horizontal edges (leave gate slot open until perimeter is ready, or place all non-gate edges)
    for (let dx = 0; dx < w; dx++) {
      tapEdge(x0 + dx, y0, true);
      if (!(gateEdge === 'bottom' && x0 + dx === gx)) {
        tapEdge(x0 + dx, y0 + h, true);
      }
    }
    // Left & right vertical edges
    for (let dy = 0; dy < h; dy++) {
      tapEdge(x0, y0 + dy, false);
      tapEdge(x0 + w, y0 + dy, false);
    }
    // Place gate on the reserved bottom edge
    qa.setTool({ kind: 'fence', tier, isGate: true });
    tapEdge(gx, y0 + h, true);
    qa.setTool({ kind: 'inspect' });
  }

  function advanceOneDay(dt = 0.25) {
    const qa = ctxObj.Barkitect.__QA__;
    const st = qa.getState();
    const startDay = st.dayNumber;
    if (st.simSpeed === 0) st.simSpeed = 1;
    let ticks = 0;
    while (st.dayNumber === startDay && ticks < 600) {
      qa.simulateTick(dt);
      ticks++;
    }
    return ticks;
  }

  return {
    window: ctxObj,
    document: documentMock,
    storage,
    toasts,
    consoleErrors,
    consoleWarnings,
    qa: ctxObj.Barkitect.__QA__,
    SaveCore: ctxObj.Barkitect.SaveCore,
    ParkNav: ctxObj.Barkitect.ParkNav,
    StaffSystem: ctxObj.Barkitect.StaffSystem,
    IsoMath: ctxObj.Barkitect.IsoMath,
    getEl: (id) => registry.get(id) || null,
    tapWorld,
    placeRectPaddock,
    advanceOneDay
  };
}

function completeFullTutorialNaturally(env) {
  const { qa, tapWorld, placeRectPaddock } = env;
  const st = qa.getState();
  const park = qa.activePark();

  // Step 0: Fresh start paused -> Let's Go -> wait for visitors to pay gate income
  assert.equal(st.tutorialStep, 0);
  assert.equal(st.simSpeed, 0);
  qa.confirmTutorialIntro();
  assert.equal(st.tutorialIntroConfirmed, true);
  assert.equal(st.simSpeed, 1);
  // Spawn visitors via real simulation ticks until step 0 completes
  let guard = 0;
  while (st.tutorialStep === 0 && !st.tutorialAwaitingContinue && guard < 120) {
    qa.simulateTick(0.25);
    guard++;
  }
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 0 should complete via gate income and await Continue');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 1);

  // Step 1: Explore 3D camera
  env.getEl('cam-zoom-in').click();
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 1 should await Continue');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 2);

  // Step 2: Place 3 paths
  qa.setTool({ kind: 'path', tier: 1 });
  tapWorld(17.5, 22.5);
  tapWorld(17.5, 21.5);
  tapWorld(17.5, 20.5);
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 2 should complete after 3 paths');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 3);

  // Step 3: Build valid 3x2 fenced paddock + gate
  placeRectPaddock(14, 17, 3, 2, 1, 'bottom');
  assert.ok(park.paddocks.length >= 1, 'Valid 3x2 paddock with gate must be detected');
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 3 should complete after valid fenced paddock + gate');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 4);

  // Step 4: Place Water Bowl amenity
  qa.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  tapWorld(18.5, 21.5);
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 4 should complete after placing Water Bowl');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 5);

  // Step 5: Place Dog Attraction (Agility Ramp, 3x1 rotated) inside 3x2 paddock
  st.itemRotation = 1;
  qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  tapWorld(14.5, 17.5);
  st.itemRotation = 0;
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 5 should complete after placing attraction');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 6);

  // Step 6: Place Concession (Treat Stand)
  qa.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  tapWorld(18.5, 19.5);
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 6 should complete after placing concession');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 7);

  // Step 7: Place Paid Dog Ride (Puppy Slide)
  qa.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  tapWorld(19.5, 15.5);
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 7 should complete after placing Puppy Slide');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 8);

  // Step 8: Hire Staff (Attendant + Scooper) via Purchase Confirmation Modal
  qa.requestHireStaff('ATTENDANT', null);
  assert.equal(st.activeModal, 'hireConfirm', 'Hiring staff must open purchase confirmation modal');
  const hireBtn1 = env.getEl('btn-confirm-hire');
  assert.ok(hireBtn1, 'Confirm hire button must render');
  hireBtn1.click();
  qa.requestHireStaff('SCOOPER', null);
  assert.equal(st.activeModal, 'hireConfirm');
  env.getEl('btn-confirm-hire').click();
  assert.equal(park.staff.length, 2, 'Confirmed hires must add both Attendant and Scooper');
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 8 should complete after hiring Attendant + Care staff');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 9);

  // Step 9: Adjust Pricing in Prices modal
  qa.openModal('prices');
  const admUp = env.getEl('price-adm-up');
  assert.ok(admUp, 'Admission up button must exist in prices modal');
  admUp.click();
  qa.closeModal();
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 9 should complete after adjusting price');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 10);

  // Step 10: Repair demo broken structure
  const brokenStruct = park.structures.find((s) => s.isBroken);
  assert.ok(brokenStruct, 'Step 10 should trigger a demo broken attraction');
  qa.openModal('inventory');
  const repairBtn = env.getEl('modal-body').querySelector('[data-fix-s]');
  assert.ok(repairBtn, 'Inventory repair button must exist');
  repairBtn.click();
  assert.equal(brokenStruct.isBroken, false, 'Structure should be repaired');
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 10 should complete after repair');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 11);

  // Step 11: Buy adjacent land plot (2,1)
  qa.buyPlot(2, 1);
  assert.equal(park.ownedPlots.length, 2, 'Land plot (2,1) should be purchased');
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 11 should complete after buying plot');
  qa.advanceTutorialContinue();
  assert.equal(st.tutorialStep, 12, 'Tutorial should be fully completed');
  assert.equal(st.claimedTutorialRewards.length, 12, 'All 12 tutorial rewards should be claimed exactly once');
}

// ============================================================================
// 1. COMPLETE END-TO-END GAMEPLAY SCENARIO (STEPS 1 - 13)
// ============================================================================

test('E2E-1: Complete natural gameplay journey (Steps 1–13): fresh park -> tutorial -> build/move/rotate -> hire/assign -> operate -> morale/pay/resign -> save/reload -> continue', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  const { qa, tapWorld, placeRectPaddock } = env;

  // Steps 1-2: Start new park & complete entire 12-step introductory tutorial
  completeFullTutorialNaturally(env);
  const st = qa.getState();
  const park = qa.activePark();
  assert.equal(env.consoleErrors.length, 0, `Zero console errors during tutorial: ${env.consoleErrors.join('; ')}`);

  // Steps 3-4: Build a second valid 2x3 enclosure + gate + paths + additional facilities/attractions
  st.cash += 3000; // Realistic operating budget for mid-park expansion
  placeRectPaddock(24, 16, 2, 3, 1, 'bottom');
  assert.ok(park.paddocks.length >= 2, 'Second valid 2x3 fenced paddock should be detected');

  qa.setTool({ kind: 'path', tier: 1 });
  tapWorld(18.5, 20.5);
  tapWorld(19.5, 20.5);
  tapWorld(20.5, 20.5);
  qa.setTool({ kind: 'structure', type: 'BENCH' });
  tapWorld(18.5, 22.5);
  qa.setTool({ kind: 'structure', type: 'WASTE_STATION' });
  tapWorld(16.5, 21.5);
  qa.setTool({ kind: 'structure', type: 'WEAVE_POLES' });
  tapWorld(20.5, 19.5);
  qa.setTool({ kind: 'inspect' });

  const weave = park.structures.find((s) => s.type === 'WEAVE_POLES');
  assert.ok(weave, 'Weave Poles (2x1) should be placed');
  const origWeaveX = weave.x;
  const origWeaveY = weave.y;
  const origWeaveRot = weave.rotation;

  // Step 5: Move and rotate existing objects
  qa.setTool({ kind: 'relocate', movingGate: false, structureId: weave.id });
  tapWorld(21.5, 19.5);
  assert.equal(weave.x, 21, 'Moved Weave Poles should relocate to x=21');
  assert.equal(weave.y, 19, 'Moved Weave Poles should stay at y=19');
  assert.notEqual(weave.x, origWeaveX);

  qa.enterRotateMode(weave.id, 'inspect');
  qa.stepRotateMode(1);
  qa.confirmRotateMode();
  assert.equal(weave.rotation, (origWeaveRot + 1) % 4, 'Confirmed rotation should update structure rotation');
  const rotSz = env.ParkNav.structSize(weave, qa.CATALOG);
  assert.equal(rotSz.w, 2, 'Weave Poles combined footprint with waiting strip remains 2x2');
  assert.equal(rotSz.h, 2, 'Weave Poles combined footprint with waiting strip remains 2x2');
  const rotLayout = env.ParkNav.getWaitingAreaLayout(weave, qa.CATALOG);
  assert.equal(rotLayout.equipBox.w, 1, 'Rotated Weave Poles equipment width should become 1');
  assert.equal(rotLayout.equipBox.h, 2, 'Rotated Weave Poles equipment height should become 2');

  // Step 6-7: Hire additional staff via purchase confirmation modal & verify assignments
  for (const role of ['ATTENDANT', 'CLEANER']) {
    qa.requestHireStaff(role, null);
    assert.equal(st.activeModal, 'hireConfirm');
    env.getEl('btn-confirm-hire').click();
  }
  assert.equal(park.staff.length, 4, 'Park should now have 4 staff members (2 from tutorial + 2 hired)');
  const assignedAttendants = park.staff.filter((e) => e.role === 'ATTENDANT' && e.assignedStructureId);
  assert.equal(assignedAttendants.length, 2, 'Both paid rides/concessions (Treat Stand + Puppy Slide) should have assigned attendants');

  // Step 8-9: Operate park over 3 simulated days & monitor visitors, income, expenses
  st.simSpeed = 1;
  for (let d = 0; d < 3; d++) {
    env.advanceOneDay(0.25);
  }
  assert.ok(st.dayNumber >= 4, 'Simulation should advance past Day 4');
  assert.ok(park.history.length >= 3, 'Daily history should record completed days');
  assert.ok(park.payrollLog.length >= 3, 'Payroll log should record daily payroll');
  const recentRev = park.history.reduce((sum, h) => sum + h.revenue, 0);
  const recentPayroll = park.payrollLog.reduce((sum, p) => sum + p.wages, 0);
  assert.ok(recentRev > 0, 'Park should earn visitor revenue across simulated days');
  assert.ok(recentPayroll > 0, 'Staff payroll should be deducted across simulated days');

  // Step 10-11: Observe staff morale, feedback, pay request & resignation warning lifecycle
  const targetEmp = park.staff.find((e) => e.role === 'SCOOPER');
  targetEmp.customWage = Math.max(10, Math.round(qa.staffMarketWage(targetEmp) * 0.55));
  targetEmp.morale = 25;
  targetEmp.lowMoraleDays = 3;
  let sawPayRequest = false;
  let sawResignWarning = false;
  let sawFeedback = false;
  for (let d = 0; d < 6; d++) {
    env.advanceOneDay(0.25);
    if (park.staffFeedbackLog.length > 0) sawFeedback = true;
    const liveEmp = park.staff.find((e) => e.id === targetEmp.id);
    if (liveEmp && liveEmp.pendingPayRequest) {
      sawPayRequest = true;
      // Open pay request modal and grant raise to test recovery flow
      qa.openPayRequestModal(liveEmp.id);
      assert.equal(st.activeModal, 'staffPayRequest', 'Pay request modal should open');
      const acceptBtn = env.getEl('btn-accept-payreq');
      assert.ok(acceptBtn, 'Accept pay raise button must render');
      acceptBtn.click();
      assert.equal(liveEmp.pendingPayRequest, null, 'Accepted pay request must clear');
    }
    if (liveEmp && liveEmp.resignationWarningDay > 0) sawResignWarning = true;
  }
  assert.ok(sawFeedback, 'Staff feedback log should generate entries during operation');
  assert.ok(sawPayRequest || sawResignWarning, 'Underpaid low-morale staff should trigger pay request or resignation warning');

  // Step 12: Save and cold-reload into a fresh VM session
  const cashBeforeReload = st.cash;
  const dayBeforeReload = st.dayNumber;
  const staffCountBefore = park.staff.length;
  const structCountBefore = park.structures.length;
  const paddockCountBefore = park.paddocks.length;
  const weaveRotBefore = weave.rotation;
  const saveRes = qa.saveState(true);
  assert.equal(saveRes.ok, true, 'Manual save before reload must succeed');

  const env2 = bootGame({ storage });
  const st2 = env2.qa.getState();
  const park2 = env2.qa.activePark();

  assert.equal(st2.cash, cashBeforeReload, 'Cash must match after cold reload');
  assert.equal(st2.dayNumber, dayBeforeReload, 'Day number must match after cold reload');
  assert.equal(st2.tutorialStep, 12, 'Completed tutorial must remain completed after reload');
  assert.equal(st2.claimedTutorialRewards.length, 12, 'Claimed rewards must remain protected');
  assert.equal(park2.structures.length, structCountBefore, 'All structures must restore');
  assert.equal(park2.staff.length, staffCountBefore, 'All staff must restore');
  assert.equal(park2.paddocks.length, paddockCountBefore, 'All paddocks must restore');
  const weave2 = park2.structures.find((s) => s.id === weave.id);
  assert.equal(weave2.x, 21);
  assert.equal(weave2.y, 19);
  assert.equal(weave2.rotation, weaveRotBefore);

  // Step 13: Continue playing from restored save (simulate 2 more days + place new structure)
  st2.simSpeed = 1;
  env2.advanceOneDay(0.25);
  env2.advanceOneDay(0.25);
  assert.equal(st2.dayNumber, dayBeforeReload + 2, 'Continued gameplay must advance days cleanly after reload');
  assert.equal(env.consoleErrors.length, 0, `Session 1 console errors: ${env.consoleErrors.join('; ')}`);
  assert.equal(env2.consoleErrors.length, 0, `Session 2 console errors: ${env2.consoleErrors.join('; ')}`);
});

// ============================================================================
// 2. CROSS-SYSTEM INTERACTION TESTS (INT-2 - INT-9)
// ============================================================================

test('INT-2: Construction pauses, Tutorial pauses, Menu pauses & Decision modals nest and restore speed independently', () => {
  const env = bootGame();
  const { qa } = env;
  const st = qa.getState();

  // During Step 0 intro pause: opening and closing Menu must keep simSpeed = 0
  assert.equal(st.simSpeed, 0);
  qa.openModal('settings');
  assert.equal(st.simSpeed, 0);
  qa.closeModal();
  assert.equal(st.simSpeed, 0, 'Closing Menu during Step 0 intro pause must NOT resume simulation');

  // Complete tutorial and test nested Build + Menu + HireConfirm pauses from 2x speed
  completeFullTutorialNaturally(env);
  st.cash = 2000;
  qa.setSpeed(2);
  assert.equal(st.simSpeed, 2);

  qa.setTool({ kind: 'fence', tier: 1, isGate: false });
  assert.equal(st.simSpeed, 0, 'Entering fence construction must pause simulation');

  qa.openModal('settings');
  assert.equal(st.simSpeed, 0, 'Opening Menu while in build mode keeps paused');
  qa.closeModal();
  assert.equal(st.simSpeed, 0, 'Closing Menu while still in build mode must NOT override construction pause');

  qa.setTool({ kind: 'inspect' });
  assert.equal(st.simSpeed, 2, 'Exiting build mode must restore original 2x speed');

  // Hire confirmation modal pause & cancel restoration
  qa.requestHireStaff('SCOOPER', null);
  assert.equal(st.simSpeed, 0, 'Hire confirmation must pause simulation');
  qa.cancelPendingHire();
  assert.equal(st.simSpeed, 2, 'Cancelling hire confirmation must restore 2x speed');
});

test('INT-3: Staff wages, raises & resignations stay synchronized with payroll and attendant assignments', () => {
  const env = bootGame();
  const { qa, tapWorld } = env;
  completeFullTutorialNaturally(env);
  const st = qa.getState();
  const park = qa.activePark();
  st.cash = 3000;

  // Track exact quarter-by-quarter payroll synchronization as live staff levels/wages evolve (including Stage 7B work XP)
  function advanceDayTrackingExactPayroll(dt = 0.25) {
    const startDay = st.dayNumber;
    if (st.simSpeed === 0) st.simSpeed = 1;
    let expectedWages = 0;
    let lastQ = park.payrollQuartersPaidToday || 0;
    let ticks = 0;
    while (st.dayNumber === startDay && ticks < 600) {
      const liveDailySum = park.staff.reduce((sum, e) => sum + qa.staffEffectiveWage(e), 0);
      qa.simulateTick(dt);
      const curQ = st.dayNumber === startDay ? (park.payrollQuartersPaidToday || 0) : 4;
      for (let q = lastQ; q < curQ; q++) {
        const base = Math.floor(liveDailySum / 4);
        const rem = liveDailySum % 4;
        expectedWages += liveDailySum > 0 ? (base + (q < rem ? 1 : 0)) : 0;
      }
      lastQ = curQ;
      ticks++;
    }
    return expectedWages;
  }

  // Ensure we have 1 attendant assigned to Treat Stand or Puppy Slide
  const att = park.staff.find((e) => e.role === 'ATTENDANT');
  assert.ok(att && att.assignedStructureId, 'Initial attendant must be assigned to a paid structure');
  const assignedStructId = att.assignedStructureId;
  const assignedStruct = park.structures.find((s) => s.id === assignedStructId);
  assert.equal(assignedStruct.assignedAttendantId, att.id);

  // Give custom raise and verify payroll matches exact quarter-synchronized live wage sum (including customWage)
  const attWageBeforeRaise = qa.staffEffectiveWage(att);
  att.customWage = 95;
  assert.ok(qa.staffEffectiveWage(att) > attWageBeforeRaise, 'Custom raise must increase effective wage');
  const expectedDailyWages = advanceDayTrackingExactPayroll(0.25);
  assert.equal(park.payrollLog[0].wages, expectedDailyWages, 'Day payroll log must exactly match quarter-synchronized updated custom wage sum');

  // Drive attendant to critical morale resignation (requires >= 2 days after warning with criticalMoraleDays >= 2)
  att.morale = 5;
  att.criticalMoraleDays = 5;
  att.resignationWarningDay = Math.max(1, st.dayNumber - 2);
  att.customWage = 10;
  env.advanceOneDay(0.25);
  if (park.staff.find((e) => e.id === att.id)) {
    att.morale = 5;
    env.advanceOneDay(0.25);
  }

  const stillThere = park.staff.find((e) => e.id === att.id);
  assert.equal(stillThere, undefined, 'Sustained critical morale after warning must trigger resignation');
  assert.equal(assignedStruct.assignedAttendantId, null, 'Resigned attendant must be cleared from assigned structure');

  // Next day payroll must immediately reflect only remaining staff without the departed attendant
  const expectedWagesWithoutAtt = advanceDayTrackingExactPayroll(0.25);
  assert.equal(park.payrollLog[0].wages, expectedWagesWithoutAtt, 'Next day payroll must exactly match remaining staff wages without departed attendant');
  assert.equal(park.payrollLog[0].note.includes(att.name), false, 'Departed attendant must not appear in next day payroll breakdown');
});

test('INT-4: Moving and rotating structures updates footprints, collision maps & preserves enclosure validity', () => {
  const env = bootGame();
  const { qa, tapWorld } = env;
  completeFullTutorialNaturally(env);
  const st = qa.getState();
  const park = qa.activePark();
  st.cash = 3000;

  const paddocksBefore = park.paddocks.length;
  // Place a 1x2 Ball Launcher (equipment + built-in waiting strip) at (20, 20) -> occupies (20,20) and (20,21)
  qa.setTool({ kind: 'structure', type: 'BALL_LAUNCHER' });
  tapWorld(20.5, 20.5);
  const launcher = park.structures.find((s) => s.type === 'BALL_LAUNCHER');
  assert.ok(launcher, 'Ball Launcher (1x2 with waiting strip) should be placed at (20, 20)');
  assert.equal(qa.getNavCache().structByTile.get('20,20')?.id, launcher.id);
  assert.equal(qa.getNavCache().structByTile.get('20,21')?.id, launcher.id);

  // Rotate 90 degrees -> now 2x1 occupying (20,20) and (21,20); (20,21) must be freed!
  qa.enterRotateMode(launcher.id, 'inspect');
  qa.stepRotateMode(1);
  qa.confirmRotateMode();
  assert.equal(qa.getNavCache().structByTile.get('20,20')?.id, launcher.id);
  assert.equal(qa.getNavCache().structByTile.get('21,20')?.id, launcher.id);
  assert.equal(qa.getNavCache().structByTile.get('20,21'), undefined, 'Freed tile (20,21) must no longer block placement');

  // Attempt overlapping placement at newly occupied rotated tile (21,20) -> must be rejected
  const countBeforeOverlap = park.structures.length;
  qa.setTool({ kind: 'structure', type: 'BENCH' });
  tapWorld(21.5, 20.5);
  assert.equal(park.structures.length, countBeforeOverlap, 'Placement overlapping rotated footprint tile must be rejected');

  // Placement at freed tile (20,21) -> must succeed
  tapWorld(20.5, 21.5);
  assert.equal(park.structures.length, countBeforeOverlap + 1, 'Placement at freed tile after rotation must succeed');

  // Move rotated structure to (22, 18) and confirm enclosure validation intact
  qa.setTool({ kind: 'relocate', movingGate: false, structureId: launcher.id });
  tapWorld(22.5, 18.5);
  assert.equal(launcher.x, 22);
  assert.equal(launcher.y, 18);
  assert.equal(qa.getNavCache().structByTile.get('20,20'), undefined);
  assert.equal(qa.getNavCache().structByTile.get('22,18')?.id, launcher.id);
  assert.equal(qa.getNavCache().structByTile.get('23,18')?.id, launcher.id);
  assert.equal(park.paddocks.length, paddocksBefore, 'Moving/rotating structures must not corrupt enclosure count');
});

test('INT-5: Tutorial rewards remain protected across Save/Load AND Portable Export/Import + Replay', () => {
  const storage1 = createStorageMock();
  const env1 = bootGame({ storage: storage1 });
  completeFullTutorialNaturally(env1);
  env1.qa.saveState(true);
  const exportedJson = env1.qa.getSaveController().buildPortableExport(env1.qa.getState()).json;

  // Import into a brand new session
  const storage2 = createStorageMock();
  const env2 = bootGame({ storage: storage2 });
  assert.equal(env2.qa.handleRawImportedSave(exportedJson, 'completed_tut.json'), true);
  assert.equal(env2.qa.applyConfirmedImport(), true);

  const cashAfterImport = env2.qa.getState().cash;
  assert.equal(env2.qa.getState().claimedTutorialRewards.length, 12);

  // Replay tutorial from Settings -> step completions must grant $0 duplicate cash
  env2.qa.openModal('settings');
  env2.getEl('btn-replay-tutorial').click();
  env2.qa.confirmTutorialIntro();
  env2.qa.completeTutorialStep(0);
  env2.qa.advanceTutorialContinue();
  env2.qa.completeTutorialStep(1);
  assert.equal(env2.qa.getState().cash, cashAfterImport, 'Replaying tutorial after import must grant $0 duplicate rewards');
});

test('INT-6: Financial transactions (purchase, hire, sell refund, daily rollover) remain accurate after importing a save', () => {
  const env1 = bootGame();
  completeFullTutorialNaturally(env1);
  env1.qa.getState().cash = 2000;
  env1.qa.saveState(true);
  const exported = env1.qa.getSaveController().buildPortableExport(env1.qa.getState()).json;

  const env2 = bootGame();
  assert.equal(env2.qa.handleRawImportedSave(exported, 'finance_import.json'), true);
  assert.equal(env2.qa.applyConfirmedImport(), true);

  const st = env2.qa.getState();
  const park = env2.qa.activePark();
  assert.equal(st.cash, 2000);

  // Buy a Bench ($85)
  const benchCost = env2.qa.CATALOG.STRUCTURES.BENCH.cost;
  env2.qa.setTool({ kind: 'structure', type: 'BENCH' });
  env2.tapWorld(16.5, 21.5);
  const bench = park.structures.find((s) => s.type === 'BENCH');
  assert.ok(bench);
  assert.equal(st.cash, 2000 - benchCost, 'Post-import structure purchase must deduct exact catalog cost');

  // Sell the Bench -> check exact refund
  const expectedRefund = env2.qa.structureSellRefund(bench.type, bench.tier);
  const cashBeforeSell = st.cash;
  st.inspector = { kind: 'structure', id: bench.id };
  env2.qa.renderInspector();
  const sellBtn = env2.getEl('insp-sell');
  assert.ok(sellBtn, 'Sell button must render in inspector');
  sellBtn.click();
  assert.equal(st.cash, cashBeforeSell + expectedRefund, 'Post-import sell must credit exact refund');

  // Hire Scoop Crew ($140)
  const hireCost = env2.qa.CATALOG.STAFF_ROLES.SCOOPER.hire;
  const cashBeforeHire = st.cash;
  env2.qa.requestHireStaff('SCOOPER', null);
  env2.getEl('btn-confirm-hire').click();
  assert.equal(st.cash, cashBeforeHire - hireCost, 'Post-import confirmed hire must deduct exact hire fee');

  // Run one full day rollover and verify payroll + upkeep deduction matches ledger
  const cashBeforeRollover = st.cash;
  const expectedWages = park.staff.reduce((s, e) => s + env2.qa.staffEffectiveWage(e), 0);
  const expectedUpkeep = park.structures.reduce((s, x) => s + env2.qa.CATALOG.STRUCTURES[x.type].upkeep, 0);
  env2.qa.onNewDay(park);
  assert.equal(park.payrollLog[0].wages, expectedWages);
  assert.equal(park.payrollLog[0].upkeep, expectedUpkeep);
  assert.equal(st.cash, cashBeforeRollover - expectedWages - expectedUpkeep);
});

test('INT-7: [CROSS-SYSTEM MODAL CONFLICT CHECK] Day 30 monthlySummary rollover does not corrupt an active hireConfirm or importConfirm modal', () => {
  const env = bootGame();
  const { qa } = env;
  completeFullTutorialNaturally(env);
  const st = qa.getState();
  const park = qa.activePark();
  st.cash = 2500;

  // Scenario A: Player has importConfirm modal open when Day 30 rolls over (e.g. if triggered right on boundary)
  const exported = qa.getSaveController().buildPortableExport(st).json;
  assert.equal(qa.handleRawImportedSave(exported, 'conflict_test.json'), true);
  assert.equal(st.activeModal, 'importConfirm');
  assert.ok(qa.getPendingImport(), 'pendingImportCandidate should be set');

  st.dayNumber = 30;
  qa.onNewDay(park);

  // If monthlySummary replaced importConfirm, pendingImportCandidate MUST be cleared (or importConfirm preserved),
  // otherwise future imports become permanently deadlocked!
  if (st.activeModal !== 'importConfirm') {
    assert.equal(
      qa.getPendingImport(),
      null,
      'If Day 30 monthlySummary replaces importConfirm, pendingImportCandidate must be cleared so future imports are not permanently blocked!'
    );
  }
  // Dismiss monthly summary if open
  const dismissBtn = env.getEl('btn-dismiss-monthly');
  if (dismissBtn) dismissBtn.click();

  // Verify player can still import cleanly afterwards (no permanent deadlock)
  const canImportAgain = qa.handleRawImportedSave(exported, 'after_day30.json');
  assert.equal(canImportAgain, true, 'Player must NOT be permanently blocked from importing after Day 30 rollover');
  qa.closeModal();

  // Scenario B: Player has hireConfirm modal open when Day 60 rolls over
  qa.requestHireStaff('SCOOPER', null);
  assert.equal(st.activeModal, 'hireConfirm');
  assert.ok(qa.getPendingHire(), 'pendingHireCandidate should be set');
  st.dayNumber = 60;
  qa.onNewDay(park);
  if (st.activeModal !== 'hireConfirm') {
    assert.equal(
      qa.getPendingHire(),
      null,
      'If Day 60 monthlySummary replaces hireConfirm, pendingHireCandidate must be cleared cleanly'
    );
  }
});

test('INT-8: Visitor simulation, rotated structures, litter/scooping & enforcement never produce NaN or broken states', () => {
  const env = bootGame();
  const { qa } = env;
  completeFullTutorialNaturally(env);
  const st = qa.getState();
  const park = qa.activePark();
  st.cash = 2000;

  // Hire Scooper + Ranger
  qa.requestHireStaff('SCOOPER', null);
  env.getEl('btn-confirm-hire').click();
  qa.requestHireStaff('CLEANER', null);
  env.getEl('btn-confirm-hire').click();

  // Run 5 full days with visitors actively spawning, playing, littering, and scooping
  st.simSpeed = 2;
  for (let d = 0; d < 5; d++) {
    env.advanceOneDay(0.25);
    assert.ok(Number.isFinite(st.cash), `Cash must remain finite on Day ${st.dayNumber}`);
    assert.ok(Number.isFinite(park.rating) && park.rating >= 0.5 && park.rating <= 5.0);
    for (const v of park.visitors) {
      assert.ok(Number.isFinite(v.fx) && Number.isFinite(v.fy), 'Visitor coords must be finite');
      assert.ok(Number.isFinite(v.fun), `Visitor fun must not be NaN (got ${v.fun})`);
      assert.ok(Number.isFinite(v.energy), `Visitor energy must not be NaN (got ${v.energy})`);
      assert.ok(Number.isFinite(v.thirst), `Visitor thirst must not be NaN (got ${v.thirst})`);
      assert.ok(Number.isFinite(v.dogBladder), `Visitor bladder must not be NaN (got ${v.dogBladder})`);
    }
    for (const e of park.staff) {
      assert.ok(Number.isFinite(e.fx) && Number.isFinite(e.fy), 'Staff coords must be finite');
      assert.ok(Number.isFinite(e.morale) && e.morale >= 0 && e.morale <= 100);
    }
  }
  assert.equal(env.consoleErrors.length, 0);
});

test('INT-9: Duplicate rapid taps on Confirm Hire, Confirm Import, and Tutorial Continue do not double-process', () => {
  const env = bootGame();
  const { qa } = env;
  const st = qa.getState();
  const park = qa.activePark();

  // Double-tap tutorial Continue on Step 0
  qa.confirmTutorialIntro();
  qa.completeTutorialStep(0);
  qa.advanceTutorialContinue();
  qa.advanceTutorialContinue(); // Second tap must NOT skip Step 1!
  assert.equal(st.tutorialStep, 1, 'Double-tapping Continue must not skip ahead past Step 1');

  // Finish remaining steps cleanly in a fresh env for Hire + Import duplicate tap tests
  const envB = bootGame();
  completeFullTutorialNaturally(envB);
  const stB = envB.qa.getState();
  const parkB = envB.qa.activePark();
  stB.cash = 1000;
  const staffBefore = parkB.staff.length;

  // Double-click Confirm Hire
  envB.qa.requestHireStaff('SCOOPER', null);
  const hireBtn = envB.getEl('btn-confirm-hire');
  hireBtn.click();
  hireBtn.click();
  assert.equal(parkB.staff.length, staffBefore + 1, 'Double-clicking Confirm Hire must hire exactly once');
  assert.equal(stB.cash, 1000 - envB.qa.CATALOG.STAFF_ROLES.SCOOPER.hire, 'Double-clicking Confirm Hire must deduct once');

  // Double-click Confirm Import
  const exported = envB.qa.getSaveController().buildPortableExport(stB).json;
  assert.equal(envB.qa.handleRawImportedSave(exported, 'dup_confirm.json'), true);
  assert.equal(envB.qa.applyConfirmedImport(), true);
  assert.equal(envB.qa.applyConfirmedImport(), false, 'Second applyConfirmedImport must safely no-op');
});

// ============================================================================
// 3. 60-DAY EXPANDING PARK LONG-SESSION SIMULATION & PERFORMANCE TELEMETRY
// ============================================================================

test('SIM-10: 60-day expanding park simulation: stability, staff retention, finances, visitor health, memory bounds & performance', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  const { qa, tapWorld, placeRectPaddock } = env;

  completeFullTutorialNaturally(env);
  const st = qa.getState();
  const park = qa.activePark();

  // Give realistic initial seed capital after tutorial so park can expand across 60 days
  st.cash = Math.max(st.cash, 1800);
  st.simSpeed = 1;

  const dayTimingsMs = [];
  const snapshots = [];
  let totalTicks = 0;
  let totalPayRequestsHandled = 0;
  let totalResignationsObserved = 0;
  let totalMonthlySummariesDismissed = 0;
  let maxVisitors = 0;
  let maxLitter = 0;
  let maxPopups = 0;
  let maxSocialFeed = 0;
  let maxHistory = 0;
  let maxPayrollLog = 0;
  let nanDetections = 0;
  let duplicateSameTickToasts = 0;
  const duplicateToastSamples = [];

  // Helper to hire staff via real modal when affordable
  function hireViaModal(role) {
    const cost = qa.CATALOG.STAFF_ROLES[role].hire;
    if (st.cash < cost) return false;
    qa.requestHireStaff(role, null);
    const btn = env.getEl('btn-confirm-hire');
    if (btn) btn.click();
    return true;
  }

  // Initial staff setup: 1 Scooper + 1 Ranger + 2 Attendants (1 already from tutorial)
  hireViaModal('SCOOPER');
  hireViaModal('CLEANER');
  hireViaModal('ATTENDANT');

  const startDay = st.dayNumber;
  const targetDays = 60;

  for (let d = 1; d <= targetDays; d++) {
    const t0 = nodePerf.now();
    const toastsBeforeDay = env.toasts.length;
    const staffBeforeDay = park.staff.length;

    // Scheduled realistic park expansion milestones across 60 days
    if (d === 5 && st.cash >= 700) {
      placeRectPaddock(24, 16, 2, 3, 1, 'bottom');
      qa.setTool({ kind: 'structure', type: 'WASTE_STATION' });
      tapWorld(16.5, 21.5);
      qa.setTool({ kind: 'structure', type: 'BENCH' });
      tapWorld(18.5, 22.5);
      qa.setTool({ kind: 'inspect' });
    } else if (d === 10 && st.cash >= 900) {
      qa.setTool({ kind: 'structure', type: 'COFFEE_CART' });
      tapWorld(21.5, 19.5);
      qa.setTool({ kind: 'inspect' });
      hireViaModal('ATTENDANT');
    } else if (d === 18 && st.cash >= 1000) {
      qa.setTool({ kind: 'structure', type: 'SPLASH_PAD' });
      tapWorld(24.5, 16.5);
      qa.setTool({ kind: 'inspect' });
      hireViaModal('SCOOPER');
    } else if (d === 26 && st.cash >= 1200) {
      qa.buyPlot(1, 2);
      qa.setTool({ kind: 'structure', type: 'DOG_WASH' });
      tapWorld(21.5, 21.5);
      qa.setTool({ kind: 'inspect' });
      hireViaModal('ATTENDANT');
    } else if (d === 36 && st.cash >= 1500) {
      qa.setTool({ kind: 'structure', type: 'BARK_CAROUSEL' });
      tapWorld(25.5, 20.5);
      qa.setTool({ kind: 'inspect' });
      hireViaModal('ATTENDANT');
      hireViaModal('TRAINER');
    } else if (d === 48 && st.cash >= 1800) {
      qa.buyPlot(2, 2);
      qa.setTool({ kind: 'structure', type: 'SPLASH_FLUME' });
      tapWorld(25.5, 24.5);
      qa.setTool({ kind: 'inspect' });
      hireViaModal('ATTENDANT');
      hireViaModal('CLEANER');
    }

    // Handle any pending staff pay requests realistically (accept if affordable)
    for (const emp of [...park.staff]) {
      if (emp.pendingPayRequest) {
        qa.openPayRequestModal(emp.id);
        const acc = env.getEl('btn-accept-payreq');
        const dec = env.getEl('btn-decline-payreq');
        if (st.cash >= 200 && acc) acc.click();
        else if (dec) dec.click();
        totalPayRequestsHandled++;
      }
    }

    // Handle any pending 4th-ban escalation modal if it ever occurs
    if (st.activeModal === 'fourthBanEscalation') {
      const b1 = env.getEl('btn-ban-1yr');
      if (b1) b1.click();
    }

    // Simulate one full in-game day
    st.simSpeed = 1;
    const ticks = env.advanceOneDay(0.25);
    totalTicks += ticks;

    // Handle monthly summary decision modal on Day 30 / Day 60
    if (st.activeModal === 'monthlySummary' || park.pendingMonthlySummary) {
      const dismissBtn = env.getEl('btn-dismiss-monthly');
      if (dismissBtn) dismissBtn.click();
      else {
        park.pendingMonthlySummary = null;
        qa.closeModal();
      }
      totalMonthlySummariesDismissed++;
    }

    const elapsedMs = nodePerf.now() - t0;
    dayTimingsMs.push(elapsedMs);

    if (park.staff.length < staffBeforeDay) {
      totalResignationsObserved += (staffBeforeDay - park.staff.length);
    }

    // Track peak array sizes & NaN checks
    maxVisitors = Math.max(maxVisitors, park.visitors.length);
    maxLitter = Math.max(maxLitter, park.litter.length);
    maxPopups = Math.max(maxPopups, park.popups.length);
    maxSocialFeed = Math.max(maxSocialFeed, park.socialFeed.length);
    maxHistory = Math.max(maxHistory, park.history.length);
    maxPayrollLog = Math.max(maxPayrollLog, park.payrollLog.length);

    if (!Number.isFinite(st.cash) || !Number.isFinite(park.rating)) nanDetections++;
    for (const v of park.visitors) {
      if (!Number.isFinite(v.fx) || !Number.isFinite(v.fy) || !Number.isFinite(v.fun) || !Number.isFinite(v.energy)) {
        nanDetections++;
      }
    }

    // Check for immediate back-to-back duplicate identical toasts within the same day
    const dayToasts = env.toasts.slice(toastsBeforeDay);
    for (let i = 1; i < dayToasts.length; i++) {
      if (dayToasts[i] === dayToasts[i - 1]) {
        duplicateSameTickToasts++;
        if (duplicateToastSamples.length < 5) duplicateToastSamples.push(`Day ${d}: ${dayToasts[i]}`);
      }
    }

    if (d === 1 || d === 15 || d === 30 || d === 45 || d === 60) {
      const lastHist = park.history[park.history.length - 1] || { revenue: 0, expense: 0 };
      const lastPay = park.payrollLog[0] || { wages: 0, upkeep: 0 };
      snapshots.push({
        simDay: d,
        gameDay: st.dayNumber,
        cash: st.cash,
        rating: Number(park.rating.toFixed(2)),
        structures: park.structures.length,
        paddocks: park.paddocks.length,
        staff: park.staff.length,
        visitors: park.visitors.length,
        lastRev: lastHist.revenue,
        lastWages: lastPay.wages,
        lastUpkeep: lastPay.upkeep
      });
    }
  }

  // Verify no overlapping structure footprints after 60 days of expansion
  const occupiedTiles = new Set();
  let footprintCollisions = 0;
  for (const s of park.structures) {
    const sz = env.ParkNav.structSize(s, qa.CATALOG);
    for (let dy = 0; dy < sz.h; dy++) {
      for (let dx = 0; dx < sz.w; dx++) {
        const key = `${s.x + dx},${s.y + dy}`;
        if (occupiedTiles.has(key)) footprintCollisions++;
        occupiedTiles.add(key);
      }
    }
  }

  // Save and cold-reload the 60-day expanded park to verify persistence at scale
  const save60 = qa.saveState(true);
  assert.equal(save60.ok, true, 'Day 60 expanded park save must succeed');
  const savedPayloadSizeBytes = storage.getItem(env.SaveCore.SAVE_KEY).length;
  const envReloaded = bootGame({ storage });
  assert.equal(envReloaded.qa.getState().dayNumber, st.dayNumber);
  assert.equal(envReloaded.qa.getState().cash, st.cash);
  assert.equal(envReloaded.qa.activePark().structures.length, park.structures.length);
  assert.equal(envReloaded.qa.activePark().staff.length, park.staff.length);

  const avgFirst10Ms = dayTimingsMs.slice(0, 10).reduce((a, b) => a + b, 0) / 10;
  const avgLast10Ms = dayTimingsMs.slice(-10).reduce((a, b) => a + b, 0) / 10;
  const maxDayMs = Math.max(...dayTimingsMs);

  // Emit structured telemetry so the audit report quotes exact measured numbers
  process.stdout.write(
    `\n[SIM-10 60-DAY TELEMETRY] ${JSON.stringify({
      daysSimulated: targetDays,
      startDay,
      endDay: st.dayNumber,
      totalTicks,
      avgFirst10DaysMs: Number(avgFirst10Ms.toFixed(2)),
      avgLast10DaysMs: Number(avgLast10Ms.toFixed(2)),
      maxSingleDayMs: Number(maxDayMs.toFixed(2)),
      savedPayloadSizeBytes,
      peaks: { maxVisitors, maxLitter, maxPopups, maxSocialFeed, maxHistory, maxPayrollLog },
      events: { totalPayRequestsHandled, totalResignationsObserved, totalMonthlySummariesDismissed, duplicateSameTickToasts, duplicateToastSamples },
      integrity: { nanDetections, footprintCollisions, consoleErrors: env.consoleErrors.length, consoleWarnings: env.consoleWarnings.length },
      snapshots
    })}\n`
  );

  // Core stability & integrity assertions
  assert.equal(env.consoleErrors.length, 0, `Zero console errors across 60 days: ${env.consoleErrors.join('; ')}`);
  assert.equal(envReloaded.consoleErrors.length, 0, `Zero console errors reloading Day 60 park`);
  assert.equal(nanDetections, 0, 'Zero NaN values across 60 days');
  assert.equal(footprintCollisions, 0, 'Zero overlapping structure footprints across 60 days');
  assert.ok(park.paddocks.length >= 1, 'Valid enclosures preserved across 60 days');
  assert.ok(maxHistory <= 30, `park.history must stay bounded <= 30 (got ${maxHistory})`);
  assert.ok(maxPayrollLog <= 30, `park.payrollLog must stay bounded <= 30 (got ${maxPayrollLog})`);
  assert.ok(maxSocialFeed <= 60, `park.socialFeed should remain bounded (got ${maxSocialFeed})`);
  assert.ok(totalMonthlySummariesDismissed >= 2, `Should trigger and handle at least 2 monthly summaries over 60 days (got ${totalMonthlySummariesDismissed})`);
  assert.ok(savedPayloadSizeBytes < 1024 * 1024, `Day 60 save payload should stay well under 1 MB (got ${savedPayloadSizeBytes} bytes)`);
});
