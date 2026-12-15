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
    getPendingImport: () => pendingImportCandidate,
    getPendingHire: () => pendingHireCandidate,
    getRotationController: () => rotationController,
    activePark,
    CATALOG,
    ENFORCEMENT,
    TUTORIAL_STEPS,
    TutorialGate,
    PauseManager,
    isTutorialActive,
    isTutorialIntroPaused,
    confirmTutorialIntro,
    completeTutorialStep,
    advanceTutorialContinue: typeof advanceTutorialContinue === 'function' ? advanceTutorialContinue : null,
    navigateTutorialBack,
    navigateTutorialNext,
    getTutorialViewStep,
    isTutorialRewardClaimed,
    claimTutorialRewardOnce,
    triggerTutorialDemoBreakdown,
    updateTutorialUI,
    applyTutorialLocks,
    setTool,
    handleCanvasTap,
    spawnVisitor,
    simulateTick,
    requestHireStaff,
    confirmPendingHire,
    cancelPendingHire,
    buyPlot,
    openModal,
    closeModal,
    renderInspector,
    renderDockStrip,
    updateHud,
    rebuildNav,
    saveState,
    exportCurrentSave,
    handleRawImportedSave,
    applyConfirmedImport,
    executeConfirmedReset,
    getGatePrerequisite,
    startRotateMode: enterRotateMode,
    stepRotateMode,
    confirmRotateMode,
    cancelRotateMode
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
        if (parsed.id) registry.byId.set(parsed.id, child);
      }
    }
  };

  if (el.id) registry.byId.set(el.id, el);
  return el;
}

function matchSingleAttrFilter(el, filterStr) {
  const attrRe = /\[data-([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
  let m;
  let count = 0;
  while ((m = attrRe.exec(filterStr)) !== null) {
    count++;
    const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const ok = m[2] !== undefined ? el.dataset[key] === m[2] : (key in el.dataset);
    if (!ok) return false;
  }
  return count > 0;
}

function matchSelector(list, selector) {
  const out = [];
  const trimmed = selector.trim();
  for (const el of list) {
    let matched = false;
    if (trimmed.startsWith('.')) {
      matched = el.classList.contains(trimmed.slice(1));
    } else if (trimmed.startsWith('#')) {
      matched = el.id === trimmed.slice(1);
    } else if (trimmed.startsWith('[data-')) {
      matched = matchSingleAttrFilter(el, trimmed);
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
    initialAndroidSaveJson = null,
    initialStorageEntries = null,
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

  // Core DOM IDs present in docs/index.html
  getOrCreateById('app', 'div');
  getOrCreateById('park-sky-canvas', 'canvas');
  getOrCreateById('park-gl-canvas', 'canvas');
  getOrCreateById('park-canvas', 'canvas');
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
  getOrCreateById('modal-body', 'div');
  getOrCreateById('modal-title', 'h2');
  getOrCreateById('modal-subtitle', 'div');
  getOrCreateById('modal-icon', 'span');
  getOrCreateById('modal-card', 'div');
  getOrCreateById('portrait-rotate-overlay', 'div', { class: 'hidden' });
  getOrCreateById('side-rail', 'aside');
  getOrCreateById('side-rail-pull', 'button', { class: 'hidden' });
  getOrCreateById('rail-pull-dot', 'span', { class: 'hidden' });
  getOrCreateById('badge-staff', 'span');
  getOrCreateById('compact-hub-btn', 'button');
  getOrCreateById('dock-expand-pill', 'button');
  getOrCreateById('tutorial-card', 'div', { class: 'tutorial-card hidden' });
  getOrCreateById('tutorial-badge', 'span');
  getOrCreateById('tutorial-title', 'strong');
  getOrCreateById('tutorial-grant', 'span', { class: 'hidden' });
  getOrCreateById('tutorial-skip-btn', 'button');
  getOrCreateById('tutorial-body', 'div');
  getOrCreateById('tutorial-visual-hint', 'div', { class: 'hidden' });
  getOrCreateById('tutorial-progress-row', 'div', { class: 'hidden' });
  getOrCreateById('tutorial-progress-fill', 'div');
  getOrCreateById('tutorial-progress-lbl', 'span');
  getOrCreateById('tutorial-nav-row', 'div', { class: 'hidden' });
  getOrCreateById('tutorial-back-btn', 'button');
  getOrCreateById('tutorial-review-pill', 'span', { class: 'hidden' });
  getOrCreateById('tutorial-next-btn', 'button', { class: 'hidden' });
  getOrCreateById('tutorial-confirm-row', 'div', { class: 'hidden' });
  getOrCreateById('tutorial-confirm-btn', 'button');
  getOrCreateById('tutorial-continue-row', 'div', { class: 'hidden' });
  getOrCreateById('tutorial-continue-btn', 'button');
  getOrCreateById('compass-cluster', 'div');
  getOrCreateById('hud-cash', 'div');
  getOrCreateById('hud-speed-group', 'div');

  for (const t of ['inspect', 'relocate', 'bulldoze']) {
    registry.toolBtns.push(createMockElement('button', registry, { 'data-tool': t }));
  }
  for (const tab of ['paths', 'fences', 'attractions', 'amenities', 'staff', 'land', 'finances']) {
    registry.sideTabBtns.push(createMockElement('button', registry, { 'data-tab': tab }));
  }
  for (const modal of ['inventory', 'prices', 'staffRoster', 'ledger', 'social', 'visitors', 'banned', 'gallery', 'analytics', 'settings']) {
    registry.modalBtns.push(createMockElement('button', registry, { 'data-modal': modal }));
  }
  for (const spd of ['0', '1', '2', '3']) {
    registry.speedBtns.push(createMockElement('button', registry, { class: 'speed-btn', 'data-speed': spd }));
  }

  const winListeners = new Map();
  const docListeners = new Map();
  const storageMap = new Map(initialStorageEntries ? Object.entries(initialStorageEntries) : []);
  let androidSavedJson = initialAndroidSaveJson;
  let androidSaveCalls = 0;

  const mockDocument = {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    body: {
      appendChild() {},
      removeChild() {}
    },
    getElementById(id) { return getOrCreateById(id); },
    querySelectorAll(sel) {
      if (sel === '[data-tool]') return registry.toolBtns;
      if (sel === '#side-rail [data-tab]') return registry.sideTabBtns;
      if (sel === '[data-modal]') return registry.modalBtns;
      if (sel === '.speed-btn') return registry.speedBtns;
      if (sel === '[data-compact-tab]') {
        return getOrCreateById('compact-tabs-row').querySelectorAll('[data-compact-tab]');
      }
      if (sel === '#dock-items-strip [data-act]') {
        return getOrCreateById('dock-items-strip').querySelectorAll('[data-act]');
      }
      if (sel === '.tutorial-spotlight') {
        const all = [
          ...registry.byId.values(),
          ...registry.toolBtns,
          ...registry.sideTabBtns,
          ...registry.modalBtns,
          ...registry.speedBtns,
          ...getOrCreateById('dock-items-strip').children,
          ...getOrCreateById('compact-tabs-row').children
        ];
        return all.filter((e) => e.classList.contains('tutorial-spotlight'));
      }
      if (sel.startsWith('#side-rail ')) {
        return matchSelector(registry.sideTabBtns.concat(registry.modalBtns), sel.slice('#side-rail '.length));
      }
      if (sel.startsWith('#dock-items-strip ')) {
        return matchSelector(getOrCreateById('dock-items-strip').children, sel.slice('#dock-items-strip '.length));
      }
      if (sel.startsWith('#')) {
        const el = registry.byId.get(sel.slice(1));
        return el ? [el] : [];
      }
      if (sel.startsWith('[data-')) {
        const pool = [
          ...registry.modalBtns,
          ...getOrCreateById('compact-tabs-row').children,
          ...getOrCreateById('modal-body').children,
          ...getOrCreateById('dock-items-strip').children
        ];
        return matchSelector(pool, sel);
      }
      return [];
    },
    querySelector(sel) { return mockDocument.querySelectorAll(sel)[0] || null; },
    createElement(tag) { return createMockElement(tag, registry); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  const mockStorage = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); }
  };

  const mockNative = useAndroidBridge ? {
    loadInitialSaveEnvelope() {
      return JSON.stringify({ hasSave: !!androidSavedJson, json: androidSavedJson, migratedFromLegacy: false, recoveredFromBackup: false });
    },
    saveUnifiedJsonWithForce(json) {
      androidSaveCalls++;
      androidSavedJson = String(json);
      return true;
    },
    saveUnifiedJson(json) {
      androidSaveCalls++;
      androidSavedJson = String(json);
      return true;
    },
    resetUnifiedSave(json) {
      androidSaveCalls++;
      androidSavedJson = String(json);
      return true;
    },
    haptic() {}
  } : undefined;

  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, Number, String, Boolean,
    RegExp, Error, Float32Array, Uint8Array, Uint16Array, Int32Array,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    innerWidth: VIEW_W,
    innerHeight: VIEW_H,
    devicePixelRatio: 1,
    document: mockDocument,
    localStorage: mockStorage,
    screen: { orientation: { addEventListener() {} } },
    performance: { now: () => Date.now() },
    navigator: { userAgent: 'Tutorial-QA-Audit', vibrate() {} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    scrollTo: () => {},
    AudioContext: undefined,
    webkitAudioContext: undefined,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(type, ev = {}) {
      for (const fn of (winListeners.get(type) || [])) fn(ev);
    },
    BarkitectNative: mockNative
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(navSrc, sandbox, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, sandbox, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, sandbox, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, sandbox, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(renderSrc, sandbox, { filename: 'docs/render.js' });
  vm.runInContext(gameSrc, sandbox, { filename: 'docs/game.js' });

  for (const fn of (winListeners.get('DOMContentLoaded') || [])) fn();

  const B = sandbox.Barkitect;
  const QA = B.__QA__;

  const worldToScreen = (wx, wy) => {
    const cam = QA.activePark().camera;
    return B.IsoMath.worldToScreen(wx, wy, 0, cam, VIEW_W, VIEW_H);
  };

  const tapWorld = (wx, wy) => {
    const pt = worldToScreen(wx, wy);
    QA.handleCanvasTap(pt.x, pt.y, VIEW_W, VIEW_H);
  };

  const tapEdge = (x, y, horizontal) => {
    const wx = horizontal ? x + 0.5 : x;
    const wy = horizontal ? y : y + 0.5;
    tapWorld(wx, wy);
  };

  const getContinueBtn = () => {
    const cont = registry.byId.get('tutorial-continue-btn');
    const contRow = registry.byId.get('tutorial-continue-row');
    if (cont && contRow && !contRow.classList.contains('hidden')) return cont;
    const conf = registry.byId.get('tutorial-confirm-btn');
    const confRow = registry.byId.get('tutorial-confirm-row');
    if (conf && confRow && !confRow.classList.contains('hidden')) return conf;
    return null;
  };

  const tapContinueIfWaiting = () => {
    if (QA.getState().tutorialAwaitingContinue) {
      const btn = getContinueBtn();
      assert.ok(btn, 'Continue button must be visible when tutorialAwaitingContinue is true');
      btn.click();
      return true;
    }
    return false;
  };

  return {
    sandbox,
    B,
    QA,
    document: mockDocument,
    registry,
    tapWorld,
    tapEdge,
    getContinueBtn,
    tapContinueIfWaiting,
    getToast: () => mockDocument.getElementById('toast-banner').textContent,
    getAndroidSavedJson: () => androidSavedJson,
    getAndroidSaveCalls: () => androidSaveCalls,
    storageMap
  };
}

function buildPerimeterEdges(x0, y0, w, h, skipEdge = null) {
  const edges = [];
  for (let x = x0; x < x0 + w; x++) {
    edges.push({ x, y: y0, horizontal: true });
    edges.push({ x, y: y0 + h, horizontal: true });
  }
  for (let y = y0; y < y0 + h; y++) {
    edges.push({ x: x0, y, horizontal: false });
    edges.push({ x: x0 + w, y, horizontal: false });
  }
  if (!skipEdge) return edges;
  return edges.filter((e) => !(e.x === skipEdge.x && e.y === skipEdge.y && e.horizontal === skipEdge.horizontal));
}

// ============================================================================
// SECTION 1: TUTORIAL PROGRESSION (P1–P8)
// ============================================================================

test('P1. Fresh new game triggers Step 1 (Open for Business) paused at Day 1 ($0) with Let\'s Go confirm', () => {
  const env = bootGame();
  const st = env.QA.getState();

  assert.equal(st.tutorialStep, 0);
  assert.equal(st.tutorialIntroConfirmed, false);
  assert.equal(st.dayNumber, 1);
  assert.equal(st.cash, 0);
  assert.equal(st.simSpeed, 0);
  assert.equal(env.QA.isTutorialActive(), true);
  assert.equal(env.QA.isTutorialIntroPaused(), true);

  const card = env.document.getElementById('tutorial-card');
  const confirmRow = env.document.getElementById('tutorial-confirm-row');
  assert.equal(card.classList.contains('hidden'), false, 'Tutorial card must be visible on fresh start');
  assert.equal(confirmRow.classList.contains('hidden'), false, 'Let\'s Go confirm row must be visible on Step 1 intro');
  assert.equal(env.document.getElementById('tutorial-badge').textContent, 'STEP 1/12');
  assert.equal(env.document.getElementById('tutorial-title').textContent, 'Open for Business');
});

test('P2. Confirm button (Let\'s Go) resumes simulation from Step 1 intro pause and unlocks speed controls', () => {
  const env = bootGame();
  const st = env.QA.getState();

  // Clicking speed button before Let's Go must stay locked
  assert.equal(env.QA.TutorialGate.isSpeedAllowed(2), false);
  env.registry.speedBtns[2].click();
  assert.equal(st.simSpeed, 0, 'Speed must stay 0 before Let\'s Go is confirmed');

  // Tap Let's Go
  env.document.getElementById('tutorial-confirm-btn').click();
  assert.equal(st.tutorialIntroConfirmed, true);
  assert.equal(env.QA.isTutorialIntroPaused(), false);
  assert.equal(st.simSpeed, 1, 'Simulation must start at 1x after Let\'s Go');
  assert.equal(env.document.getElementById('tutorial-confirm-row').classList.contains('hidden'), true);
  assert.equal(env.QA.TutorialGate.isSpeedAllowed(2), true);
  assert.equal(env.QA.TutorialGate.isSpeedAllowed(3), true);
  assert.ok(env.getAndroidSaveCalls() >= 1, 'Confirming Let\'s Go must save state');
});

test('P3. Back and Next buttons review completed steps without altering active step or skipping forward', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 4;
  st.tutorialViewStep = 4;
  st.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths', 'fences'];
  env.QA.updateHud();

  // Back from Step 5 (idx 4) -> idx 3 -> idx 2 -> idx 1 -> idx 0
  env.document.getElementById('tutorial-back-btn').click();
  assert.equal(st.tutorialStep, 4, 'Back must not regress active tutorialStep');
  assert.equal(env.QA.getTutorialViewStep(), 3);
  assert.equal(env.document.getElementById('tutorial-badge').textContent, 'STEP 4/12');
  assert.equal(env.document.getElementById('tutorial-review-pill').classList.contains('hidden'), false);
  assert.equal(env.document.getElementById('tutorial-next-btn').classList.contains('hidden'), false);

  env.document.getElementById('tutorial-back-btn').click();
  env.document.getElementById('tutorial-back-btn').click();
  env.document.getElementById('tutorial-back-btn').click();
  assert.equal(env.QA.getTutorialViewStep(), 0);
  // Extra Back at step 0 stays clamped at 0
  env.document.getElementById('tutorial-back-btn').click();
  assert.equal(env.QA.getTutorialViewStep(), 0);
  assert.equal(env.document.getElementById('tutorial-confirm-row').classList.contains('hidden'), true, 'Let\'s Go must not reappear while reviewing Step 1');

  // Next steps forward up to activeStep (4), never beyond
  for (let i = 0; i < 8; i++) env.document.getElementById('tutorial-next-btn').click();
  assert.equal(env.QA.getTutorialViewStep(), 4, 'Next must stop at active tutorialStep');
  assert.equal(st.tutorialStep, 4);
  assert.equal(env.document.getElementById('tutorial-review-pill').classList.contains('hidden'), true);
});

test('P4. TutorialGate prevents progression and blocks disallowed tabs, tools, modals, and canvas taps', () => {
  const env = bootGame();
  const st = env.QA.getState();

  // Before Let's Go
  assert.equal(env.QA.TutorialGate.isTabAllowed('paths'), false);
  assert.equal(env.QA.TutorialGate.isToolAllowed({ kind: 'path', tier: 1 }), false);
  assert.equal(env.QA.TutorialGate.isCanvasTapAllowed({ kind: 'path', tier: 1 }), false);
  assert.equal(env.QA.TutorialGate.isModalAllowed('prices'), false);
  assert.equal(env.QA.TutorialGate.isModalAllowed('settings'), true, 'Settings must remain allowed');

  // Step 3 (paths): allows only T1 path, blocks T2 path, fences, structures, prices
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  env.QA.updateHud();
  assert.equal(env.QA.TutorialGate.isTabAllowed('paths'), true);
  assert.equal(env.QA.TutorialGate.isTabAllowed('fences'), false);
  assert.equal(env.QA.TutorialGate.isToolAllowed({ kind: 'path', tier: 1 }), true);
  assert.equal(env.QA.TutorialGate.isToolAllowed({ kind: 'path', tier: 2 }), false);
  assert.equal(env.QA.TutorialGate.isToolAllowed({ kind: 'fence', tier: 1, isGate: false }), false);
  assert.equal(env.QA.TutorialGate.isDockActionAllowed('path', { tier: '1' }), true);
  assert.equal(env.QA.TutorialGate.isDockActionAllowed('path', { tier: '2' }), false);

  // Calling completeTutorialStep for wrong step must do nothing
  env.QA.completeTutorialStep(3);
  assert.equal(st.tutorialStep, 2, 'Out-of-order step completion must be ignored');
});

test('P5. [TUT-2] Fast steps (Step 1 & Step 2) require explicit Continue tap instead of auto-advancing immediately', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();

  // Confirm Let's Go on Step 1
  env.document.getElementById('tutorial-confirm-btn').click();
  assert.equal(st.tutorialStep, 0);

  // Spawn 2 visitors ($8 each = $16 >= $12 Dirt Trail cost)
  env.QA.spawnVisitor(park);
  env.QA.spawnVisitor(park);

  assert.equal(st.tutorialStep, 0, 'Step 1 must NOT silently auto-advance to Step 2 before Continue tap');
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 1 must enter tutorialAwaitingContinue state once cash goal is met');
  assert.ok(env.QA.isTutorialRewardClaimed('gate_income'), 'Step 1 reward should be claimed upon completing requirement');
  const contBtn1 = env.getContinueBtn();
  assert.ok(contBtn1, 'Continue button must be visible after Step 1 requirement completes');

  // Tap Continue -> advances to Step 2 (Explore in 3D)
  contBtn1.click();
  assert.equal(st.tutorialStep, 1, 'Tapping Continue must advance from Step 1 to Step 2');
  assert.equal(!!st.tutorialAwaitingContinue, false);

  // Trigger camera action in Step 2 (zoom in)
  env.document.getElementById('cam-zoom-in').click();
  assert.equal(st.tutorialStep, 1, 'Step 2 (Explore in 3D) must NOT silently auto-advance before Continue tap');
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 2 must wait for explicit Continue tap');
  const contBtn2 = env.getContinueBtn();
  assert.ok(contBtn2, 'Continue button must be visible after Step 2 camera action');

  contBtn2.click();
  assert.equal(st.tutorialStep, 2, 'Tapping Continue must advance from Step 2 to Step 3');
});

test('P6. Complete end-to-end 12-step tutorial sequence runs in exact canonical order and unlocks full park', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();

  const expectedIds = [
    'gate_income', 'camera_3d', 'paths', 'fences', 'amenities', 'attractions',
    'concessions', 'rides', 'staff', 'pricing', 'repairs', 'land'
  ];
  assert.deepEqual(Array.from(env.QA.TUTORIAL_STEPS.map((s) => s.id)), expectedIds);

  // Step 1: Open for Business
  env.document.getElementById('tutorial-confirm-btn').click();
  env.QA.spawnVisitor(park);
  env.QA.spawnVisitor(park);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 1);

  // Step 2: Explore in 3D
  env.document.getElementById('cam-zoom-in').click();
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 2);

  // Step 3: Lay Park Paths (3 tiles)
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(17.5, 22.5);
  env.tapWorld(17.5, 21.5);
  env.tapWorld(17.5, 20.5);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 3);

  // Step 4: Fence a 2x3 Dog Paddock + Gate
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  const gateEdge = { x: 14, y: 18, horizontal: true };
  for (const e of buildPerimeterEdges(13, 16, 3, 2, gateEdge)) {
    env.tapEdge(e.x, e.y, e.horizontal);
  }
  assert.equal(env.QA.getGatePrerequisite(park).unlocked, true);
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: true });
  env.tapEdge(gateEdge.x, gateEdge.y, gateEdge.horizontal);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 4);

  // Step 5: Place Essential Amenities (WATER_BOWL)
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 20.5);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 5);

  // Step 6: Build a Dog Attraction (AGILITY_RAMP)
  env.QA.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  env.tapWorld(20.5, 16.5);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 6);

  // Step 7: Open a Concession Stand (TREAT_STAND)
  env.QA.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  env.tapWorld(14.5, 20.5);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 7);

  // Step 8: Build a Paid Dog Ride (PUPPY_SLIDE)
  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.tapWorld(18.5, 13.5);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 8);

  // Step 9: Hire Your Park Crew (ATTENDANT + SCOOPER)
  env.QA.requestHireStaff('ATTENDANT');
  env.QA.confirmPendingHire(env.QA.getPendingHire().token);
  assert.equal(st.tutorialStep, 8, 'Must not finish Step 9 until both Attendant and Care staff hired');
  env.QA.requestHireStaff('SCOOPER');
  env.QA.confirmPendingHire(env.QA.getPendingHire().token);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 9);

  // Step 10: Tune Park & Ride Prices
  env.QA.openModal('prices');
  env.document.getElementById('price-adm-up').click();
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 10);

  // Step 11: Perform Emergency Repairs (demo breakdown triggered on entering Step 11)
  const broken = park.structures.find((s) => s.isBroken);
  assert.ok(broken, 'Step 11 must have a broken demo attraction ready to repair');
  env.QA.openModal('inventory');
  const fixBtn = env.document.getElementById('modal-body').querySelector('[data-fix-s]');
  assert.ok(fixBtn, 'Inventory modal must expose Repair button for broken structure');
  fixBtn.click();
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 11);

  // Step 12: Expand Your Park Land
  env.QA.buyPlot(0, 1);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 12);
  assert.equal(env.QA.isTutorialActive(), false);
  assert.equal(env.document.getElementById('tutorial-card').classList.contains('hidden'), true);
  assert.equal(env.QA.TutorialGate.isExtraButtonAllowed(), true);
  assert.equal(env.QA.TutorialGate.isModalAllowed('ledger'), true);
});

test('P7. Incomplete or interrupted steps retain progress without prematurely completing', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  st.cash = 100;
  env.QA.updateHud();

  // Place 2 of 3 path tiles
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(17.5, 22.5);
  env.tapWorld(17.5, 21.5);
  assert.equal(st.tutorialStep, 2);
  assert.equal(st.tutorialProgress.pathsPlaced, 2);

  // Interrupt by opening Menu & closing Menu, then reloading save
  env.QA.openModal('settings');
  env.QA.closeModal();
  const savedJson = env.getAndroidSavedJson();
  assert.ok(savedJson);

  const env2 = bootGame({ initialAndroidSaveJson: savedJson });
  assert.equal(env2.QA.getState().tutorialStep, 2);
  assert.equal(env2.QA.getState().tutorialProgress.pathsPlaced, 2);

  // Place 3rd tile -> fulfills Step 3
  env2.QA.setTool({ kind: 'path', tier: 1 });
  env2.tapWorld(17.5, 20.5);
  env2.tapContinueIfWaiting();
  assert.equal(env2.QA.getState().tutorialStep, 3);
});

test('P8. [TUT-3] Tutorial Skip opens confirmation modal; Cancel keeps tutorial; Confirm exits with zero unearned rewards', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  st.simSpeed = 2;
  st.cash = 90;
  st.claimedTutorialRewards = ['gate_income', 'camera_3d'];
  env.QA.updateHud();

  // Tap Skip button -> MUST open skipTutorialConfirm modal instead of skipping immediately
  env.document.getElementById('tutorial-skip-btn').click();
  assert.equal(st.tutorialStep, 2, 'Single tap on Skip must NOT immediately exit tutorial without confirmation');
  assert.equal(st.activeModal, 'skipTutorialConfirm', 'Skip button must open skipTutorialConfirm modal');
  assert.equal(st.simSpeed, 0, 'Skip confirmation modal must pause simulation while open');

  // Cancel Skip -> stays on Step 3 and restores 2x speed
  const cancelBtn = env.document.getElementById('btn-cancel-skip-tutorial');
  assert.ok(cancelBtn, 'skipTutorialConfirm must have Cancel button');
  cancelBtn.click();
  assert.equal(st.tutorialStep, 2);
  assert.equal(st.activeModal, null);
  assert.equal(st.simSpeed, 2, 'Cancelling Skip must restore prior 2x speed');
  assert.equal(st.cash, 90);

  // Re-open Skip and Confirm -> exits cleanly with ZERO unearned grants
  env.document.getElementById('tutorial-skip-btn').click();
  const confirmBtn = env.document.getElementById('btn-confirm-skip-tutorial');
  assert.ok(confirmBtn, 'skipTutorialConfirm must have Confirm Skip button');
  confirmBtn.click();
  assert.equal(st.tutorialStep, 12);
  assert.equal(env.QA.isTutorialActive(), false);
  assert.equal(st.cash, 90, 'Skipping tutorial must grant $0 in unearned rewards');
  assert.deepEqual(Array.from(st.claimedTutorialRewards), ['gate_income', 'camera_3d'], 'Unearned steps must not be marked claimed');
});

// ============================================================================
// SECTION 2: BUILDING & FENCING TUTORIAL (F9–F15)
// ============================================================================

test('F9. Step 4 fencing copy and visual diagram clearly explain 2x3 / 3x2 requirement and gate placement', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 3;
  st.tutorialViewStep = 3;
  env.QA.updateHud();

  const body = env.document.getElementById('tutorial-body').textContent;
  const hintHtml = env.document.getElementById('tutorial-visual-hint').innerHTML;
  assert.ok(body.includes('2 tiles') && body.includes('3 tiles'), 'Body must state 2x3 minimum dimensions');
  assert.ok(body.toLowerCase().includes('gate'), 'Body must explain placing an entrance gate');
  assert.ok(hintHtml.includes('2×3') && hintHtml.includes('GATE'), 'Visual hint diagram must depict 2x3 enclosure and GATE');
});

test('F10. Minimum 2x3 and 3x2 enclosure enforcement rejects 2x2 and unlocks gate for both 2x3 and 3x2', () => {
  // Case A: 2x2 too small -> gate stays locked
  const env1 = bootGame();
  const st1 = env1.QA.getState();
  const park1 = env1.QA.activePark();
  st1.tutorialIntroConfirmed = true;
  st1.tutorialStep = 3;
  st1.tutorialViewStep = 3;
  st1.cash = 500;
  env1.QA.updateHud();

  env1.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  for (const e of buildPerimeterEdges(14, 14, 2, 2)) {
    env1.tapEdge(e.x, e.y, e.horizontal);
  }
  const gsSmall = env1.QA.getGatePrerequisite(park1);
  assert.equal(gsSmall.unlocked, false);
  assert.equal(gsSmall.reason, 'too_small');
  assert.equal(env1.QA.TutorialGate.isToolAllowed({ kind: 'fence', tier: 1, isGate: true }), false);
  env1.QA.setTool({ kind: 'fence', tier: 1, isGate: true });
  assert.notEqual(st1.tool.isGate, true, 'Gate tool must remain blocked for 2x2 enclosure');
  assert.ok(env1.document.getElementById('tutorial-body').textContent.includes('too small'));

  // Case B: 2x3 (width 2, height 3) unlocks gate
  const env2 = bootGame();
  const st2 = env2.QA.getState();
  const park2 = env2.QA.activePark();
  st2.tutorialIntroConfirmed = true;
  st2.tutorialStep = 3;
  st2.cash = 500;
  env2.QA.updateHud();
  env2.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  for (const e of buildPerimeterEdges(14, 14, 2, 3, { x: 14, y: 17, horizontal: true })) {
    env2.tapEdge(e.x, e.y, e.horizontal);
  }
  assert.equal(env2.QA.getGatePrerequisite(park2).unlocked, true, '2x3 enclosure must unlock Gate');

  // Case C: 3x2 (width 3, height 2) unlocks gate
  const env3 = bootGame();
  const st3 = env3.QA.getState();
  const park3 = env3.QA.activePark();
  st3.tutorialIntroConfirmed = true;
  st3.tutorialStep = 3;
  st3.cash = 500;
  env3.QA.updateHud();
  env3.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  for (const e of buildPerimeterEdges(14, 14, 3, 2, { x: 15, y: 16, horizontal: true })) {
    env3.tapEdge(e.x, e.y, e.horizontal);
  }
  assert.equal(env3.QA.getGatePrerequisite(park3).unlocked, true, '3x2 enclosure must unlock Gate');
});

test('F11. Invalid fence and gate placements during Step 4 give clear guidance and never falsely complete Step 4', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 3;
  st.cash = 500;
  // Place an existing structure inside meadow to test cuts_structure guard
  park.structures.push({ id: 's_block', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 7 });
  env.QA.rebuildNav();
  env.QA.updateHud();

  // 1. Outside owned bounds
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  env.tapEdge(2, 2, true);
  assert.ok(env.getToast().toLowerCase().includes('outside'), 'Out-of-bounds fence must show boundary guidance');
  assert.equal(Object.keys(park.fences).length, 0);

  // 2. Cutting through existing 2x2 structure (internal edge x=19, y=18 vertical)
  env.tapEdge(19, 18, false);
  assert.ok(env.getToast().toLowerCase().includes('building'), 'Fence cutting building must show guidance');
  assert.equal(Object.keys(park.fences).length, 0);

  // 3. Build valid 3x2 enclosure, unlock gate, then try placing gate off-enclosure
  for (const e of buildPerimeterEdges(13, 14, 3, 2, { x: 14, y: 16, horizontal: true })) {
    env.tapEdge(e.x, e.y, e.horizontal);
  }
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: true });
  env.tapEdge(21, 21, true); // far away from enclosure
  assert.ok(env.getToast().toLowerCase().includes('enclosure'), 'Off-enclosure gate must show enclosure guidance');
  assert.equal(park.paddocks.length, 0);
  assert.equal(st.tutorialStep, 3);
  assert.equal(!!st.tutorialAwaitingContinue, false);
});

test('F12. Valid 2x3 enclosure + gate forms a paddock and completes Step 4 cleanly', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 3;
  st.cash = 500;
  env.QA.updateHud();

  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  const gateEdge = { x: 14, y: 16, horizontal: true };
  for (const e of buildPerimeterEdges(13, 14, 3, 2, gateEdge)) {
    env.tapEdge(e.x, e.y, e.horizontal);
  }
  assert.equal(env.QA.getGatePrerequisite(park).unlocked, true);
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: true });
  env.tapEdge(gateEdge.x, gateEdge.y, gateEdge.horizontal);
  assert.equal(park.paddocks.length, 1);
  assert.equal(park.paddocks[0].tiles.length, 6);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 4);
});

test('F13. Moving and rotating previously placed objects works during active tutorial without breaking speed or locks', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 5; // Build a Dog Attraction (already placed WATER_BOWL in Step 5)
  st.simSpeed = 2;
  park.structures.push({ id: 'wb1', type: 'WATER_BOWL', x: 18, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 0 });
  env.QA.rebuildNav();
  env.QA.updateHud();

  // Select relocate tool during tutorial
  assert.equal(env.QA.TutorialGate.isToolAllowed({ kind: 'relocate' }), true);
  env.QA.setTool({ kind: 'relocate', structureId: null, movingGate: false });
  assert.equal(st.simSpeed, 0, 'Relocate mode must auto-pause simulation');

  // Tap structure to pick it up
  env.tapWorld(18.5, 18.5);
  assert.equal(st.tool.structureId, 'wb1');

  // Rotate it via shared RotationController during Move mode
  env.document.getElementById('rotate-cw-btn').click();
  assert.equal(st.tool.kind, 'rotate');
  env.document.getElementById('move-done-btn').click();
  assert.equal(st.tool.kind, 'relocate', 'Confirming rotation from Move must return to Move mode');
  assert.equal(park.structures[0].rotation, 1);

  // Tap new valid tile to relocate
  env.tapWorld(20.5, 19.5);
  assert.equal(park.structures[0].x, 20);
  assert.equal(park.structures[0].y, 19);
  assert.equal(st.tool.kind, 'inspect');
  assert.equal(st.simSpeed, 2, 'Exiting Move mode must restore exact 2x speed');
  assert.equal(st.tutorialStep, 5, 'Moving a structure must not disturb current tutorial step');
});

test('F14. [TUT-4] Replay Tutorial on a park with an existing valid paddock detects completion on Step 4 without soft-lock', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();

  // Existing park already has a valid 3x2 paddock with gate
  for (const e of buildPerimeterEdges(13, 14, 3, 2)) {
    const isGate = e.x === 14 && e.y === 16 && e.horizontal;
    park.fences[env.B.IsoMath.edgeKey(e.x, e.y, e.horizontal)] = { ...e, tier: 1, isGate };
  }
  env.QA.rebuildNav();
  assert.equal(park.paddocks.length, 1);

  // Enter Step 4 (index 3) via completing Step 3 during Replay
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  st.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths', 'fences'];
  st.cash = 200;
  env.QA.completeTutorialStep(2);
  env.tapContinueIfWaiting();

  assert.equal(st.tutorialStep, 3);
  // Step 4 should immediately recognize existing paddock and offer Continue (no soft-lock requiring duplicate paddock)
  assert.equal(st.tutorialAwaitingContinue, true, 'Step 4 must detect already-completed paddock on replay and offer Continue');
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 4);
});

test('F15. Step 3 path placement ignores duplicate and out-of-bounds taps and requires 3 distinct tiles', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  st.cash = 100;
  env.QA.updateHud();

  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(2.5, 2.5); // out of bounds
  assert.equal(st.tutorialProgress.pathsPlaced, 0);
  env.tapWorld(17.5, 22.5);
  env.tapWorld(17.5, 22.5); // duplicate same tile
  assert.equal(st.tutorialProgress.pathsPlaced, 1);
  env.tapWorld(17.5, 21.5);
  assert.equal(st.tutorialProgress.pathsPlaced, 2);
  assert.equal(st.tutorialStep, 2);
  env.tapWorld(17.5, 20.5);
  assert.equal(st.tutorialProgress.pathsPlaced, 3);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 3);
});

// ============================================================================
// SECTION 3: TUTORIAL REWARDS (R16–R21)
// ============================================================================

test('R16. Exact reward amounts match all 12 steps and are granted only at their exact stage', () => {
  const env = bootGame();
  const expectedGrants = [50, 40, 140, 130, 260, 360, 520, 440, 150, 120, 1350, 250];
  assert.deepEqual(Array.from(env.QA.TUTORIAL_STEPS.map((s) => s.grant)), expectedGrants);

  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  // Provide one structure so Step 11 demo breakdown doesn't auto-complete
  park.structures.push({ id: 's1', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 7 });

  let runningCash = 0;
  for (let i = 0; i < 12; i++) {
    const before = st.cash;
    env.QA.completeTutorialStep(i);
    assert.equal(st.cash - before, expectedGrants[i], `Step ${i + 1} must grant exactly $${expectedGrants[i]}`);
    runningCash += expectedGrants[i];
    env.tapContinueIfWaiting();
  }
  assert.equal(runningCash, 3810);
  assert.equal(st.cash, 3810);
  assert.equal(st.claimedTutorialRewards.length, 12);
});

test('R17. Rewards cannot be claimed more than once even on repeated calls or re-triggered actions', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.cash = 100;

  env.QA.completeTutorialStep(0);
  assert.equal(st.cash, 150);
  // Repeated call while still on step 0 or after advancing
  env.QA.completeTutorialStep(0);
  const dup = env.QA.claimTutorialRewardOnce(env.QA.TUTORIAL_STEPS[0]);
  assert.equal(dup, 0);
  assert.equal(st.cash, 150);
  assert.deepEqual(Array.from(st.claimedTutorialRewards), ['gate_income']);
});

test('R18. Leaving and replaying the tutorial never duplicates already-claimed rewards', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.cash = 100;

  env.QA.completeTutorialStep(0);
  env.tapContinueIfWaiting();
  env.QA.completeTutorialStep(1);
  env.tapContinueIfWaiting();
  assert.equal(st.cash, 190); // 100 + 50 + 40
  assert.deepEqual(Array.from(st.claimedTutorialRewards), ['gate_income', 'camera_3d']);

  // Replay tutorial from Settings
  env.QA.openModal('settings');
  env.document.getElementById('btn-replay-tutorial').click();
  assert.equal(st.tutorialStep, 0);
  assert.equal(st.tutorialIntroConfirmed, false);
  assert.deepEqual(Array.from(st.claimedTutorialRewards), ['gate_income', 'camera_3d']);

  // Re-complete Steps 0 and 1 -> $0 extra grant; Step 2 (unclaimed) grants $140
  env.document.getElementById('tutorial-confirm-btn').click();
  env.QA.completeTutorialStep(0);
  env.tapContinueIfWaiting();
  assert.equal(st.cash, 190, 'Replaying Step 1 must not duplicate $50 grant');
  env.QA.completeTutorialStep(1);
  env.tapContinueIfWaiting();
  assert.equal(st.cash, 190, 'Replaying Step 2 must not duplicate $40 grant');
  env.QA.completeTutorialStep(2);
  env.tapContinueIfWaiting();
  assert.equal(st.cash, 330, 'First-time completion of Step 3 must still grant $140');
});

test('R19. Saving and reloading preserves reward claim status and prevents duplicate claims', () => {
  const env1 = bootGame();
  const st1 = env1.QA.getState();
  st1.tutorialIntroConfirmed = true;
  env1.QA.completeTutorialStep(0);
  env1.tapContinueIfWaiting();
  env1.QA.saveState(true, { force: true });

  const savedJson = env1.getAndroidSavedJson();
  const env2 = bootGame({ initialAndroidSaveJson: savedJson });
  const st2 = env2.QA.getState();
  assert.deepEqual(Array.from(st2.claimedTutorialRewards), ['gate_income']);
  assert.equal(st2.cash, 50);
  assert.equal(env2.QA.claimTutorialRewardOnce(env2.QA.TUTORIAL_STEPS[0]), 0);
  assert.equal(st2.cash, 50);
});

test('R20. Importing an existing save preserves reward claims and does not re-grant rewards', () => {
  const env1 = bootGame();
  const st1 = env1.QA.getState();
  st1.tutorialIntroConfirmed = true;
  st1.cash = 250;
  st1.tutorialStep = 3;
  st1.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths'];
  const exported = env1.B.SaveCore.createCanonicalEnvelope(st1, 5, '2026-12-15T10:00:00Z');

  const env2 = bootGame();
  assert.equal(env2.QA.handleRawImportedSave(JSON.stringify(exported), 'park.json'), true);
  env2.QA.applyConfirmedImport();
  const st2 = env2.QA.getState();

  assert.equal(st2.tutorialStep, 3);
  assert.equal(st2.cash, 250);
  assert.deepEqual(Array.from(st2.claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths']);
  // Replay after import -> still $0 for claimed steps
  env2.QA.openModal('settings');
  env2.document.getElementById('btn-replay-tutorial').click();
  env2.document.getElementById('tutorial-confirm-btn').click();
  env2.QA.completeTutorialStep(0);
  env2.tapContinueIfWaiting();
  assert.equal(st2.cash, 250, 'Imported claimed rewards must never be granted again');
});

test('R21. Skipping mid-tutorial grants $0 unearned rewards and preserves exact claimed list', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  env.QA.completeTutorialStep(0); // +$50
  env.tapContinueIfWaiting();
  assert.equal(st.cash, 50);

  env.document.getElementById('tutorial-skip-btn').click();
  const confirmBtn = env.document.getElementById('btn-confirm-skip-tutorial');
  if (confirmBtn) confirmBtn.click();

  assert.equal(st.tutorialStep, 12);
  assert.equal(st.cash, 50, 'Skipping must not grant unearned step rewards');
  assert.deepEqual(Array.from(st.claimedTutorialRewards), ['gate_income']);
});

// ============================================================================
// SECTION 4: PAUSE & SIMULATION BEHAVIOUR (S22–S27)
// ============================================================================

test('S22. Simulation pauses on Step 1 intro, rejects speed acceleration, and resumes cleanly on Let\'s Go', () => {
  const env = bootGame();
  const st = env.QA.getState();
  assert.equal(st.simSpeed, 0);
  assert.equal(env.QA.PauseManager.requestSpeed(3), false);
  assert.equal(st.simSpeed, 0);

  env.document.getElementById('tutorial-confirm-btn').click();
  assert.equal(st.simSpeed, 1);
  assert.equal(env.QA.PauseManager.requestSpeed(3), true);
  assert.equal(st.simSpeed, 3);
});

test('S23. [TUT-1] Opening Main Menu during an active tutorial step pauses simulation and restores prior speed on close', () => {
  const env = bootGame();
  const st = env.QA.getState();
  env.document.getElementById('tutorial-confirm-btn').click();
  st.tutorialStep = 2;
  env.QA.PauseManager.requestSpeed(3);
  assert.equal(st.simSpeed, 3);

  // Open Main Menu (settings) during tutorial
  env.QA.openModal('settings');
  assert.equal(st.simSpeed, 0, 'Opening Main Menu during active tutorial must pause simulation');

  // Close Menu -> must restore exact 3x speed
  env.QA.closeModal();
  assert.equal(st.simSpeed, 3, 'Closing Main Menu must restore exact prior 3x speed');
});

test('S24. [TUT-1] Closing Main Menu or Reset Cancel during Step 1 intro pause does NOT resume simulation', () => {
  const env = bootGame();
  const st = env.QA.getState();
  assert.equal(env.QA.isTutorialIntroPaused(), true);
  assert.equal(st.simSpeed, 0);

  env.QA.openModal('settings');
  assert.equal(st.simSpeed, 0);
  env.document.getElementById('btn-reset-game').click();
  assert.equal(st.activeModal, 'resetConfirm');
  env.document.getElementById('btn-cancel-reset').click();
  assert.equal(st.activeModal, 'settings');
  env.QA.closeModal();

  assert.equal(env.QA.isTutorialIntroPaused(), true);
  assert.equal(st.simSpeed, 0, 'Closing Menu during Step 1 intro must never override tutorial intro pause');
});

test('S25. Construction pause, tutorial pause, and hire decision pause operate independently', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  st.cash = 500;
  env.QA.PauseManager.requestSpeed(2);
  assert.equal(st.simSpeed, 2);

  // Enter construction mode (path) -> auto-pauses
  env.QA.setTool({ kind: 'path', tier: 1 });
  assert.equal(st.simSpeed, 0);
  // Exit construction mode -> restores 2x
  env.QA.setTool({ kind: 'inspect' });
  assert.equal(st.simSpeed, 2);

  // Step 9 decision modal (hireConfirm) pauses 3x and restores 3x on cancel
  st.tutorialStep = 8;
  env.QA.PauseManager.requestSpeed(3);
  env.QA.requestHireStaff('ATTENDANT');
  assert.equal(st.simSpeed, 0);
  env.QA.cancelPendingHire();
  assert.equal(st.simSpeed, 3);
});

test('S26. [TUT-1] Opening and closing Main Menu while in a construction tool preserves construction pause until build exit', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  env.QA.PauseManager.requestSpeed(2);

  env.QA.setTool({ kind: 'path', tier: 1 });
  assert.equal(st.simSpeed, 0);

  // Open Main Menu while path tool is active, then close Menu
  env.QA.openModal('settings');
  assert.equal(st.simSpeed, 0);
  env.QA.closeModal();
  assert.equal(st.simSpeed, 0, 'Closing Menu while build tool is still active must keep build pause active');

  // Now exit build tool -> restores original 2x speed!
  env.QA.setTool({ kind: 'inspect' });
  assert.equal(st.simSpeed, 2, 'Exiting build tool after Menu round-trip must restore original 2x speed');
});

test('S27. [TUT-4] Replay Interactive Tutorial and Reset cleanly clear rotation/build/menu pause state and hold Step 1 intro paused', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 5;
  st.simSpeed = 3;
  park.structures.push({ id: 'wb_r', type: 'WATER_BOWL', x: 18, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 0 });
  env.QA.rebuildNav();

  // Start rotate session, then open Settings and click Replay Tutorial
  env.QA.startRotateMode('wb_r', 'inspect');
  assert.equal(st.tool.kind, 'rotate');
  env.QA.openModal('settings');
  env.document.getElementById('btn-replay-tutorial').click();

  assert.equal(st.tutorialStep, 0);
  assert.equal(st.tutorialIntroConfirmed, false);
  assert.equal(st.simSpeed, 0, 'Replay Tutorial must stay paused at Step 1 intro after closing Settings');
  assert.equal(st.tool.kind, 'inspect');
  assert.equal(env.QA.getRotationController().isActive(), false, 'Replay Tutorial must clear active rotation session');
  assert.equal(st.preBuildSpeed, null);
  assert.equal(st.preDecisionSpeed, null);
});

// ============================================================================
// SECTION 5: MENU ACCESSIBILITY (M28–M33)
// ============================================================================

test('M28. Main Menu is accessible during every tutorial step while disallowed modals remain locked', () => {
  const env = bootGame();
  const st = env.QA.getState();

  for (let step = 0; step < 12; step++) {
    st.tutorialStep = step;
    st.tutorialIntroConfirmed = step > 0;
    env.QA.updateHud();
    assert.equal(env.QA.TutorialGate.isModalAllowed('settings'), true, `Menu must be allowed on Step ${step + 1}`);
    assert.equal(env.document.getElementById('compact-hub-btn').classList.contains('tutorial-locked'), false);
    assert.equal(env.QA.TutorialGate.isModalAllowed('ledger'), false, `Ledger must remain locked on Step ${step + 1}`);
    assert.equal(env.QA.TutorialGate.isModalAllowed('social'), false, `Social must remain locked on Step ${step + 1}`);
  }
});

test('M29. [TUT-1] Touch control settings work inside Menu during tutorial and keep Menu pause intact across toggles', () => {
  const env = bootGame();
  const st = env.QA.getState();
  env.document.getElementById('tutorial-confirm-btn').click();
  st.tutorialStep = 1;
  env.QA.PauseManager.requestSpeed(2);

  env.QA.openModal('settings');
  assert.equal(st.simSpeed, 0, 'Settings must pause simulation during tutorial');

  // Toggle 1-Finger mode, Invert Rotation, Golden Hour (each re-renders settings modal!)
  env.document.getElementById('set-1f-pan').click();
  assert.equal(st.oneFingerMode, 'PAN');
  assert.equal(st.simSpeed, 0);
  env.document.getElementById('set-inv-rot').click();
  assert.equal(st.invertRotation, false);
  assert.equal(st.simSpeed, 0);
  env.document.getElementById('set-golden').click();
  assert.equal(st.goldenHour, true);
  assert.equal(st.simSpeed, 0);

  // Close Menu -> must still restore the original 2x speed (not 0x from re-opening Settings!)
  env.QA.closeModal();
  assert.equal(st.simSpeed, 2, 'Toggling touch settings must not lose pre-menu 2x speed on Menu close');
});

test('M30. Reset requires confirmation; Cancel preserves tutorial progress; Confirm resets cleanly to fresh Day 1', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 4;
  st.cash = 420;
  st.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths', 'fences'];
  env.QA.PauseManager.requestSpeed(2);

  env.QA.openModal('settings');
  env.document.getElementById('btn-reset-game').click();
  assert.equal(st.activeModal, 'resetConfirm');

  // Cancel reset
  env.document.getElementById('btn-cancel-reset').click();
  assert.equal(st.activeModal, 'settings');
  assert.equal(st.tutorialStep, 4);
  assert.equal(st.cash, 420);

  // Confirm reset
  env.document.getElementById('btn-reset-game').click();
  env.document.getElementById('btn-confirm-reset').click();
  const fresh = env.QA.getState();
  assert.equal(fresh.tutorialStep, 0);
  assert.equal(fresh.tutorialIntroConfirmed, false);
  assert.equal(fresh.cash, 0);
  assert.equal(fresh.dayNumber, 1);
  assert.equal(fresh.simSpeed, 0);
  assert.deepEqual(Array.from(fresh.claimedTutorialRewards), []);
});

test('M31. Returning from Menu via Android Back preserves exact tutorial step, review step, and progress', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  st.tutorialProgress.pathsPlaced = 2;
  env.QA.PauseManager.requestSpeed(2);
  env.QA.updateHud();

  env.QA.openModal('settings');
  assert.equal(st.activeModal, 'settings');
  const handled = env.sandbox.BarkitectApp.handleAndroidBack();
  assert.equal(handled, true);
  assert.equal(st.activeModal, null);
  assert.equal(st.tutorialStep, 2);
  assert.equal(st.tutorialProgress.pathsPlaced, 2);
  assert.equal(st.simSpeed, 2);
});

test('M32. [TUT-7] Step 10 Prices slider does not close modal mid-drag, and Step 11 Inventory repair logs expense & saves', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 9;
  st.cash = 500;
  park.structures.push({ id: 'ps1', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 7 });
  env.QA.rebuildNav();

  // Step 10: drag admission slider (oninput) -> should update admission fee without abruptly yanking modal closed mid-drag
  env.QA.openModal('prices');
  const slider = env.document.getElementById('price-adm-slider');
  assert.ok(slider, 'Prices modal must have admission slider');
  slider.value = '12';
  slider.dispatchEvent('input', { target: slider });
  assert.equal(park.admissionFee, 12);
  assert.equal(st.activeModal, 'prices', 'Dragging price slider (oninput) should not abruptly destroy/close Prices modal mid-drag');
  // Committing via onchange fulfills Step 10
  slider.dispatchEvent('change', { target: slider });
  assert.equal(st.tutorialProgress.priceAdjusted, true);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 10);

  // Step 11: Inventory repair logs expense and saves
  const savesBefore = env.getAndroidSaveCalls();
  const buildsBefore = park.todayExpense.builds || 0;
  env.QA.openModal('inventory');
  const fixBtn = env.document.getElementById('modal-body').querySelector('[data-fix-s]');
  assert.ok(fixBtn);
  fixBtn.click();
  assert.ok(park.todayExpense.builds > buildsBefore, 'Inventory emergency repair must log cost in park.todayExpense.builds');
  assert.ok(env.getAndroidSaveCalls() > savesBefore, 'Inventory emergency repair must persist save');
});

test('M33. [TUT-2] Step 11 demo breakdown waits for Step 10 Continue tap, and Ranger auto-repair pauses on Step 11 Continue', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 9;
  st.cash = 500;
  park.structures.push({ id: 'ps2', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 7 });
  env.QA.rebuildNav();

  // Complete Step 10 (pricing) -> MUST NOT trigger Step 11 demo breakdown until player taps Continue!
  env.QA.openModal('prices');
  env.document.getElementById('price-adm-up').click();
  assert.equal(st.tutorialStep, 9);
  assert.equal(st.tutorialAwaitingContinue, true);
  assert.equal(park.structures[0].isBroken, false, 'Step 11 demo breakdown must NOT trigger before player taps Continue on Step 10');

  // Tap Continue -> now enters Step 11 and triggers demo breakdown
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 10);
  assert.equal(park.structures[0].isBroken, true);

  // Simulate Ranger auto-repair completing Step 11 -> must enter Continue state instead of jumping silently to Step 12
  env.QA.completeTutorialStep(10, 'Your Park Ranger handled the repair!');
  assert.equal(st.tutorialStep, 10);
  assert.equal(st.tutorialAwaitingContinue, true);
  env.tapContinueIfWaiting();
  assert.equal(st.tutorialStep, 11);
});

// ============================================================================
// SECTION 6: SAVE, LOAD, EXPORT, IMPORT & MIGRATION (L34–L38)
// ============================================================================

test('L34. [TUT-5] Normal save and load preserves tutorialStep, progress, rewards, and tutorialAwaitingContinue', () => {
  const env1 = bootGame();
  const st1 = env1.QA.getState();
  env1.document.getElementById('tutorial-confirm-btn').click();
  env1.QA.spawnVisitor(env1.QA.activePark());
  env1.QA.spawnVisitor(env1.QA.activePark());
  assert.equal(st1.tutorialStep, 0);
  assert.equal(st1.tutorialAwaitingContinue, true);
  env1.QA.saveState(true, { force: true });

  const savedJson = env1.getAndroidSavedJson();
  const env2 = bootGame({ initialAndroidSaveJson: savedJson });
  const st2 = env2.QA.getState();
  assert.equal(st2.tutorialStep, 0);
  assert.equal(st2.tutorialIntroConfirmed, true);
  assert.equal(st2.tutorialAwaitingContinue, true, 'SaveCore must preserve tutorialAwaitingContinue across reload');
  assert.deepEqual(Array.from(st2.claimedTutorialRewards), ['gate_income']);
  const cashBeforeCont = st2.cash;
  env2.tapContinueIfWaiting();
  assert.equal(st2.tutorialStep, 1);
  assert.equal(st2.cash, cashBeforeCont, 'Continuing after reload must never re-grant Step 1 reward');
});

test('L35. Portable export and import round-trip preserves full tutorial progress and reward status', () => {
  const env1 = bootGame();
  const st1 = env1.QA.getState();
  st1.tutorialIntroConfirmed = true;
  st1.tutorialStep = 4;
  st1.tutorialProgress.pathsPlaced = 3;
  st1.tutorialProgress.fencesPlaced = 10;
  st1.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths', 'fences'];
  st1.cash = 360;

  const exported = env1.B.SaveCore.createCanonicalEnvelope(st1, 9, '2026-12-15T10:15:00Z');
  const env2 = bootGame();
  assert.equal(env2.QA.handleRawImportedSave(JSON.stringify(exported), 'tutorial_mid.json'), true);
  env2.QA.applyConfirmedImport();

  const st2 = env2.QA.getState();
  assert.equal(st2.tutorialStep, 4);
  assert.equal(st2.tutorialIntroConfirmed, true);
  assert.equal(st2.tutorialProgress.pathsPlaced, 3);
  assert.equal(st2.tutorialProgress.fencesPlaced, 10);
  assert.deepEqual(Array.from(st2.claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths', 'fences']);
  assert.equal(st2.cash, 360);
});

test('L36. Close and reopen app preserves Step 1 intro pause vs active running speed accurately', () => {
  // Case A: Closed while still on Step 1 intro pause
  const env1 = bootGame();
  env1.QA.saveState(true, { force: true });
  const reopened1 = bootGame({ initialAndroidSaveJson: env1.getAndroidSavedJson() });
  assert.equal(reopened1.QA.isTutorialIntroPaused(), true);
  assert.equal(reopened1.QA.getState().simSpeed, 0);

  // Case B: Closed after Let's Go at 2x speed on Step 3
  const env2 = bootGame();
  env2.document.getElementById('tutorial-confirm-btn').click();
  env2.QA.getState().tutorialStep = 2;
  env2.QA.PauseManager.requestSpeed(2);
  env2.QA.saveState(true, { force: true });
  const reopened2 = bootGame({ initialAndroidSaveJson: env2.getAndroidSavedJson() });
  assert.equal(reopened2.QA.getState().tutorialStep, 2);
  assert.equal(reopened2.QA.getState().tutorialIntroConfirmed, true);
  assert.equal(reopened2.QA.getState().simSpeed, 2);
});

test('L37. Legacy v1 flat saves migrate tutorial completion and partial progress cleanly without re-granting rewards', () => {
  const env = bootGame();
  const basePark = JSON.parse(JSON.stringify(env.QA.activePark()));

  // v1 completed (old 7-step tutorialStep: 7 -> v2 12)
  const v1Done = {
    cash: 1200,
    dayNumber: 5,
    tutorialStep: 7,
    parks: { NEIGHBORHOOD_MEADOW: basePark }
  };
  const resDone = env.B.SaveCore.validateAndMigrateSavePayload(JSON.stringify(v1Done));
  assert.equal(resDone.ok, true);
  assert.equal(resDone.stateData.tutorialStep, 12);
  assert.equal(resDone.stateData.tutorialIntroConfirmed, true);
  assert.equal(resDone.stateData.claimedTutorialRewards.length, 12);

  // v1 mid-tutorial (tutorialStep: 3 -> preserves step 3 and claims first 3 rewards)
  const v1Mid = {
    cash: 200,
    dayNumber: 1,
    tutorialStep: 3,
    parks: { NEIGHBORHOOD_MEADOW: basePark }
  };
  const resMid = env.B.SaveCore.validateAndMigrateSavePayload(JSON.stringify(v1Mid));
  assert.equal(resMid.ok, true);
  assert.equal(resMid.stateData.tutorialStep, 3);
  assert.deepEqual(Array.from(resMid.stateData.claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths']);
});

test('L38. Legacy native Android array saves migrate onboardingStep cleanly with accurate reward claims', () => {
  const env = bootGame();
  const legacyCompleted = {
    cash: 2500,
    dayNumber: 4,
    activeParkId: 'meadow',
    onboardingStep: 6,
    parks: [{ parkId: 'meadow', unlocked: true, admissionFee: 10, rating: 3.2, structures: [] }]
  };
  const res1 = env.B.SaveCore.validateAndMigrateSavePayload(JSON.stringify(legacyCompleted));
  assert.equal(res1.ok, true);
  assert.equal(res1.migratedFrom, 'legacy-android');
  assert.equal(res1.stateData.tutorialStep, 12);
  assert.equal(res1.stateData.tutorialIntroConfirmed, true);
  assert.equal(res1.stateData.claimedTutorialRewards.length, 12);

  const legacyPartial = {
    cash: 50,
    dayNumber: 1,
    activeParkId: 'meadow',
    onboardingStep: 2,
    parks: [{ parkId: 'meadow', unlocked: true, admissionFee: 8, rating: 1.0, structures: [] }]
  };
  const res2 = env.B.SaveCore.validateAndMigrateSavePayload(JSON.stringify(legacyPartial));
  assert.equal(res2.ok, true);
  assert.equal(res2.stateData.tutorialStep, 2);
  assert.deepEqual(Array.from(res2.stateData.claimedTutorialRewards), ['gate_income', 'camera_3d']);
});

// ============================================================================
// SECTION 7: USER EXPERIENCE & COPY CLARITY (U39–U42)
// ============================================================================

test('U39. [TUT-6] Step 2 (Explore in 3D) copy reflects live invertRotation setting (ON vs OFF)', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 1;
  st.tutorialViewStep = 1;
  st.oneFingerMode = 'ROTATE';

  st.invertRotation = true;
  env.QA.updateTutorialUI();
  assert.ok(env.document.getElementById('tutorial-body').textContent.includes('invert rotation ON'));

  st.invertRotation = false;
  env.QA.updateTutorialUI();
  const bodyOff = env.document.getElementById('tutorial-body').textContent;
  assert.ok(!bodyOff.includes('invert rotation ON'), 'Step 2 body must NOT say invert rotation ON when invertRotation is false');
});

test('U40. All 12 steps render clear non-empty copy with accurate live catalog prices and valid target selectors', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  park.structures.push({ id: 's_u40', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 0, tier: 1, condition: 22, isBroken: true, price: 7 });
  env.QA.rebuildNav();

  for (let i = 0; i < 12; i++) {
    st.tutorialStep = i;
    st.tutorialViewStep = i;
    st.tutorialIntroConfirmed = i > 0;
    env.QA.updateTutorialUI();
    const title = env.document.getElementById('tutorial-title').textContent;
    const body = env.document.getElementById('tutorial-body').textContent;
    assert.ok(title.length >= 6, `Step ${i + 1} title must be descriptive`);
    assert.ok(body.length >= 40, `Step ${i + 1} body must clearly explain action and purpose`);
    assert.ok(!body.includes('undefined') && !body.includes('NaN'), `Step ${i + 1} body must never contain undefined/NaN`);
  }
});

test('U41. [TUT-6] docs/index.html and root index.html have synchronized tutorial card markup including Continue button', () => {
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');

  for (const [label, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    assert.ok(html.includes('id="tutorial-card"'), `${label} missing #tutorial-card`);
    assert.ok(html.includes('id="tutorial-confirm-btn"'), `${label} missing #tutorial-confirm-btn`);
    assert.ok(html.includes('id="tutorial-continue-btn"'), `${label} missing #tutorial-continue-btn`);
    assert.ok(html.includes('id="tutorial-back-btn"'), `${label} missing #tutorial-back-btn`);
    assert.ok(html.includes('id="tutorial-next-btn"'), `${label} missing #tutorial-next-btn`);
    assert.ok(html.includes('id="tutorial-skip-btn"'), `${label} missing #tutorial-skip-btn`);
    assert.ok(html.includes('>$0 / $10<'), `${label} should match Dirt Trail $10 initial progress label`);
  }
});

test('U42. [TUT-2] Reviewing an earlier step with Back while awaiting Continue hides Continue button until returning to active step', () => {
  const env = bootGame();
  const st = env.QA.getState();
  env.document.getElementById('tutorial-confirm-btn').click();
  env.QA.spawnVisitor(env.QA.activePark());
  env.QA.spawnVisitor(env.QA.activePark());
  env.tapContinueIfWaiting(); // now on Step 2 (idx 1)

  env.document.getElementById('cam-zoom-in').click();
  assert.equal(st.tutorialStep, 1);
  assert.equal(st.tutorialAwaitingContinue, true);
  assert.ok(env.getContinueBtn(), 'Continue button must be visible on active completed step');

  // Tap Back to review Step 1
  env.document.getElementById('tutorial-back-btn').click();
  assert.equal(env.QA.getTutorialViewStep(), 0);
  assert.equal(env.getContinueBtn(), null, 'Continue button must be hidden while reviewing an earlier step');
  assert.equal(env.document.getElementById('tutorial-review-pill').classList.contains('hidden'), false);

  // Return to Step 2 -> Continue button reappears!
  env.document.getElementById('tutorial-next-btn').click();
  assert.equal(env.QA.getTutorialViewStep(), 1);
  assert.ok(env.getContinueBtn(), 'Continue button must reappear when returning to active awaiting step');
});
