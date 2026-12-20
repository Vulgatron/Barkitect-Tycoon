import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const cssSrc = fs.readFileSync('docs/styles.css', 'utf8');
const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
const rootSw = fs.readFileSync('sw.js', 'utf8');
const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const fetchSrc = fs.readFileSync('docs/ball_launcher_fetch.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const render3dSrc = fs.readFileSync('docs/render3d.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

const qaHookSnippet = `
  B.__DRAG_QA__ = {
    getState: () => state,
    activePark,
    getNavCache: () => navCache,
    setTool,
    commitStagedMove,
    cancelMoveMode,
    tryRotateActivePlacement,
    rotationController,
    saveState,
    loadState,
    rebuildNav,
    CATALOG,
    IsoMath,
    ParkNav
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__DRAG_QA__'), 'Failed to attach __DRAG_QA__ hook');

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

function createDragSandbox(opts = {}) {
  const storageMap = new Map(Object.entries(opts.initialStorage || {}));
  const elementsById = new Map();
  const winListeners = new Map();
  const capturedPointers = new Set();
  const captureLog = [];
  const releaseLog = [];
  let nowMs = 1000;

  function makeEl(tag, id = '', classes = []) {
    const listeners = new Map();
    const attrs = new Map();
    const el = {
      tagName: tag.toUpperCase(),
      id,
      classList: createClassList(classes),
      style: { setProperty() {}, removeProperty() {} },
      dataset: {},
      textContent: '',
      innerHTML: '',
      disabled: false,
      width: 960,
      height: 540,
      onclick: null,
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener() {},
      dispatch(ev, payload = {}) {
        const event = {
          preventDefault() {},
          stopPropagation() {},
          ...payload
        };
        (listeners.get(ev) || []).forEach((fn) => fn(event));
      },
      click() {
        if (typeof el.onclick === 'function' && !el.disabled) el.onclick({ preventDefault() {}, stopPropagation() {} });
        el.dispatch('click');
      },
      getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; },
      getContext(kind) { return kind === '2d' ? createFakeCtx() : null; },
      setPointerCapture(pid) { capturedPointers.add(pid); captureLog.push(pid); },
      releasePointerCapture(pid) { capturedPointers.delete(pid); releaseLog.push(pid); },
      hasPointerCapture(pid) { return capturedPointers.has(pid); },
      querySelector() { return null; },
      querySelectorAll() { return []; }
    };
    if (id) elementsById.set(id, el);
    return el;
  }

  for (const id of [
    'app', 'park-sky-canvas', 'park-gl-canvas', 'park-canvas',
    'move-banner', 'move-banner-text', 'rotate-ccw-btn', 'rotate-cw-btn',
    'rotate-cancel-btn', 'move-done-btn', 'portrait-rotate-overlay',
    'hud-cash', 'hud-rating', 'hud-rating-fill', 'badge-guests',
    'toast-banner', 'modal-backdrop', 'inspector-panel', 'tutorial-banner',
    'dock-panel', 'dock-expand-pill', 'side-rail', 'side-rail-pull'
  ]) {
    const cls = ['portrait-rotate-overlay', 'toast-banner', 'modal-backdrop', 'inspector-panel', 'tutorial-banner', 'move-banner'].includes(id)
      ? ['hidden'] : [];
    makeEl(id.includes('canvas') ? 'canvas' : 'div', id, cls);
  }

  const documentObj = {
    hidden: false,
    documentElement: { clientWidth: 960, clientHeight: 540, style: { setProperty() {} } },
    body: makeEl('body', 'body'),
    getElementById(id) { return elementsById.get(id) || makeEl('div', id); },
    createElement(tag) { return makeEl(tag); },
    createElementNS(_ns, tag) { return makeEl(tag); },
    querySelector(sel) { return sel.startsWith('#') ? (elementsById.get(sel.slice(1)) || null) : null; },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {}
  };

  const windowObj = {
    innerWidth: 960,
    innerHeight: 540,
    devicePixelRatio: 2,
    scrollX: 0,
    scrollY: 0,
    scrollTo() {},
    document: documentObj,
    localStorage: {
      getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
      setItem(k, v) { storageMap.set(k, String(v)); },
      removeItem(k) { storageMap.delete(k); },
      clear() { storageMap.clear(); }
    },
    navigator: { userAgent: 'Mozilla/5.0', maxTouchPoints: 5, vibrate() {} },
    screen: { orientation: { lock() { return Promise.resolve(); }, addEventListener() {} } },
    matchMedia() { return { matches: false, addEventListener() {} }; },
    performance: { now: () => nowMs },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener() {},
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    setTimeout(fn) { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {}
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
    console,
    Math, Date, JSON, Array, Object, Set, Map, Number, String, Boolean, RegExp, Error, Promise, parseInt, parseFloat, isNaN, isFinite
  });

  vm.runInContext(navSrc, sandbox);
  vm.runInContext(saveSrc, sandbox);
  vm.runInContext(staffSrc, sandbox);
  vm.runInContext(rotSrc, sandbox);
  vm.runInContext(fetchSrc, sandbox);
  vm.runInContext(renderSrc, sandbox);
  vm.runInContext(gameSrc, sandbox);

  (winListeners.get('DOMContentLoaded') || []).forEach((fn) => fn());

  const QA = windowObj.Barkitect.__DRAG_QA__;
  const state = QA.getState();
  state.tutorialDone = true;
  state.tutorialStep = 99;
  state.isBootLoading = false;
  state.simSpeed = 1;

  const park = QA.activePark();
  if (opts.initialStructures) {
    park.structures = opts.initialStructures.map((s, i) => ({
      id: s.id || `s_${i + 1}`,
      type: s.type,
      x: s.x,
      y: s.y,
      rotation: s.rotation || 0,
      tier: s.tier || 1,
      waitingTier: s.waitingTier || 1,
      condition: 100,
      uses: 0,
      isBroken: false
    }));
  }
  if (opts.fences) {
    park.fences = { ...opts.fences };
  }
  QA.rebuildNav();

  const canvas = documentObj.getElementById('park-canvas');

  function worldToClient(wx, wy) {
    const p = QA.IsoMath.worldToScreen(wx, wy, 0, park.camera, 960, 540);
    return { x: p.x, y: p.y };
  }

  function dispatchPointer(type, wx, wy, extra = {}) {
    const pt = (typeof extra.clientX === 'number' && typeof extra.clientY === 'number')
      ? { x: extra.clientX, y: extra.clientY }
      : worldToClient(wx, wy);
    canvas.dispatch(type, {
      pointerId: extra.pointerId ?? 1,
      pointerType: extra.pointerType ?? 'touch',
      button: extra.button ?? 0,
      buttons: extra.buttons ?? (type === 'pointerup' ? 0 : 1),
      clientX: pt.x,
      clientY: pt.y
    });
  }

  function dragWorld(fromWx, fromWy, toWx, toWy, extra = {}) {
    const pid = extra.pointerId ?? 1;
    const ptype = extra.pointerType ?? 'touch';
    dispatchPointer('pointerdown', fromWx, fromWy, { pointerId: pid, pointerType: ptype, button: 0 });
    dispatchPointer('pointermove', (fromWx + toWx) * 0.5, (fromWy + toWy) * 0.5, { pointerId: pid, pointerType: ptype, button: 0 });
    dispatchPointer('pointermove', toWx, toWy, { pointerId: pid, pointerType: ptype, button: 0 });
    if (!extra.holdOpen) {
      dispatchPointer('pointerup', toWx, toWy, { pointerId: pid, pointerType: ptype, button: 0 });
    }
  }

  function pressKey(key, extra = {}) {
    (winListeners.get('keydown') || []).forEach((fn) => fn({
      key,
      shiftKey: !!extra.shiftKey,
      target: { tagName: 'BODY' },
      preventDefault() {}
    }));
  }

  return {
    QA,
    state,
    park,
    canvas,
    doc: documentObj,
    window: windowObj,
    storageMap,
    capturedPointers,
    captureLog,
    releaseLog,
    worldToClient,
    dispatchPointer,
    dragWorld,
    pressKey
  };
}

// =========================================================================
// D1. Unified Pointer Events Compliance, Scoped touch-action & Render3D Sync
// =========================================================================
test('D1. Unified Pointer Events API only (zero mouse/touch drag duplication), scoped touch-action, and 3D Entrance Gate preview', () => {
  const inputSectionStart = gameSrcRaw.indexOf('function initCanvasInput');
  const inputSectionEnd = gameSrcRaw.indexOf('function wireControls', inputSectionStart);
  const inputSection = gameSrcRaw.slice(inputSectionStart, inputSectionEnd);

  assert.ok(inputSection.includes("'pointerdown'"), 'Must use pointerdown');
  assert.ok(inputSection.includes("'pointermove'"), 'Must use pointermove');
  assert.ok(inputSection.includes("'pointerup'"), 'Must use pointerup');
  assert.ok(inputSection.includes("'pointercancel'"), 'Must use pointercancel');
  assert.ok(inputSection.includes("'lostpointercapture'"), 'Must use lostpointercapture');
  assert.ok(inputSection.includes('setPointerCapture'), 'Must call setPointerCapture');
  assert.ok(!/addEventListener\s*\(\s*['"](mousedown|mousemove|mouseup|touchstart|touchmove|touchend)['"]/.test(inputSection),
    'Must NOT duplicate drag handling using legacy mouse or touch events');

  // touch-action: none must be scoped to #park-canvas / blocking overlays, NOT body
  const bodyRule = /body\s*\{([^}]+)\}/.exec(cssSrc);
  assert.ok(bodyRule && !bodyRule[1].includes('touch-action: none'), 'body must NOT indiscriminately set touch-action: none');
  assert.ok(/#park-canvas\s*\{[^}]*touch-action:\s*none/.test(cssSrc), '#park-canvas must keep touch-action: none');
  assert.ok(cssSrc.includes('#park-canvas.is-dragging-object'), 'Missing active drag styling');

  // 3D live Entrance Gate preview present
  assert.ok(render3dSrc.includes('addEntranceGate3D'), 'render3d.js must support live 3D Entrance Gate drag preview');

  // Service worker cache synced at v38
  const mDocs = /CACHE_NAME\s*=\s*'barkitect-pwa-v(\d+)'/.exec(docsSw);
  const mRoot = /CACHE_NAME\s*=\s*'barkitect-pwa-v(\d+)'/.exec(rootSw);
  assert.ok(mDocs && mRoot && mDocs[1] === mRoot[1] && Number(mDocs[1]) >= 38, 'SW cache must be bumped and synced to >= v38');
});

// =========================================================================
// D2. Dragging a 1x1 Bench (Touch & Mouse) + Stage -> Done Confirmation
// =========================================================================
test('D2. Dragging a 1x1 bench with touch and mouse stages live preview on drop and commits cleanly on Done', () => {
  const env = createDragSandbox({
    initialStructures: [{ id: 'bench1', type: 'BENCH', x: 14, y: 14, rotation: 0 }]
  });
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'bench1' });

  // Touch drag from (14.5, 14.5) to (18.5, 17.5) -> stages at (18, 17)
  env.dragWorld(14.5, 14.5, 18.5, 17.5, { pointerId: 11, pointerType: 'touch' });
  assert.ok(env.captureLog.includes(11), 'Must call setPointerCapture on drag start');
  assert.ok(env.releaseLog.includes(11), 'Must release pointer capture on pointerup');

  // Object MUST NOT be committed yet — staged in Move mode awaiting Done
  assert.equal(env.state.tool.kind, 'relocate');
  assert.equal(env.park.structures[0].x, 14, 'Original structure coords must stay untouched until Done');
  assert.equal(env.park.structures[0].y, 14);
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 18, y: 17 });
  assert.equal(env.state.ghost.valid, true);
  assert.equal(env.doc.getElementById('move-done-btn').disabled, false);
  assert.equal(env.doc.getElementById('rotate-cancel-btn').classList.contains('hidden'), false);

  // Confirm with Done button -> permanently commits, updates navCache, exits Move mode
  env.doc.getElementById('move-done-btn').click();
  assert.equal(env.state.tool.kind, 'inspect');
  assert.equal(env.park.structures[0].x, 18);
  assert.equal(env.park.structures[0].y, 17);
  assert.equal(env.QA.getNavCache().occupied.has('14,14'), false);
  assert.equal(env.QA.getNavCache().occupied.has('18,17'), true);

  // Now move again using Desktop Mouse ('mouse') + Enter key confirm
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'bench1' });
  env.dragWorld(18.5, 17.5, 20.5, 15.5, { pointerId: 2, pointerType: 'mouse' });
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 20, y: 15 });
  env.pressKey('Enter');
  assert.equal(env.state.tool.kind, 'inspect');
  assert.equal(env.park.structures[0].x, 20);
  assert.equal(env.park.structures[0].y, 15);
});

// =========================================================================
// D3. Large Attraction & Rectangular Object Drag with Grab-Offset Fidelity
// =========================================================================
test('D3. Dragging a large attraction and a rectangular object preserves grab offset and updates complete multi-tile footprint', () => {
  // AGILITY_RAMP is a rectangular ride (2x3) and PAW_COASTER is a large 4x4 attraction (both with built-in waiting strips)
  const env = createDragSandbox({
    initialStructures: [
      { id: 'ramp1', type: 'AGILITY_RAMP', x: 13, y: 13, rotation: 0 },
      { id: 'coaster1', type: 'PAW_COASTER', x: 18, y: 18, rotation: 0 }
    ]
  });
  const rampSize = env.QA.ParkNav.structSize(env.park.structures[0], env.QA.CATALOG);
  assert.ok(rampSize.w !== rampSize.h || rampSize.w * rampSize.h > 1, 'Agility Ramp must be multi-tile');

  // Grab the rectangular ramp near its far corner (not origin!) and drag by (+3, +1)
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'ramp1' });
  const grabX = 13 + rampSize.w - 0.3;
  const grabY = 13 + rampSize.h - 0.3;
  env.dragWorld(grabX, grabY, grabX + 3, grabY + 1, { pointerId: 3, pointerType: 'pen' });

  // Because grabOffsetWorld is preserved, destination MUST snap to exact (16, 14) — ZERO corner jump!
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 16, y: 14 });
  assert.equal(env.state.ghost.valid, true);
  env.doc.getElementById('move-done-btn').click();
  assert.equal(env.park.structures[0].x, 16);
  assert.equal(env.park.structures[0].y, 14);

  // Verify ALL footprint tiles moved cleanly in navCache
  const nav = env.QA.getNavCache();
  for (let dx = 0; dx < rampSize.w; dx++) {
    for (let dy = 0; dy < rampSize.h; dy++) {
      assert.equal(nav.occupied.has(`${16 + dx},${14 + dy}`), true, `New footprint tile (${16 + dx},${14 + dy}) must be occupied`);
    }
  }
  assert.equal(nav.occupied.has('13,13'), false, 'Old anchor tile must be freed');

  // Drag large 4x4 attraction (Paw-Coaster) to an open corner (13, 18)
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'coaster1' });
  env.dragWorld(19.5, 19.5, 14.5, 19.5, { pointerId: 4, pointerType: 'touch' });
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 13, y: 18 });
  assert.equal(env.state.ghost.valid, true);
  env.doc.getElementById('move-done-btn').click();
  assert.equal(env.park.structures[1].x, 13);
  assert.equal(env.park.structures[1].y, 18);
});

// =========================================================================
// D4. Drag -> Rotate -> Continue Dragging (Rectangular Footprint & Collision Update)
// =========================================================================
test('D4. Dragging a rectangular object, rotating it at the staged spot, and continuing to drag updates rotated footprint & collision immediately', () => {
  const env = createDragSandbox({
    initialStructures: [
      { id: 'ramp1', type: 'AGILITY_RAMP', x: 13, y: 13, rotation: 0 },
      { id: 'blocker', type: 'BENCH', x: 19, y: 16, rotation: 0 }
    ]
  });
  const size0 = env.QA.ParkNav.structSize({ type: 'AGILITY_RAMP', rotation: 0 }, env.QA.CATALOG);
  const size1 = env.QA.ParkNav.structSize({ type: 'AGILITY_RAMP', rotation: 1 }, env.QA.CATALOG);
  assert.notDeepEqual(size0, size1, 'Rectangular ramp must swap w/h when rotated 90 degrees');

  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'ramp1' });
  // Step 1: Drag to (17, 16) at rot=0 (2x3 footprint: x=17..18, y=16..18 -> misses blocker at 19,16!)
  env.dragWorld(13.5, 13.5, 17.5, 16.5, { pointerId: 5, pointerType: 'mouse' });
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 17, y: 16 });
  assert.equal(env.state.ghost.valid, true);

  // Step 2: Rotate CW right at the staged spot -> becomes 3x2 (x=17..19, y=16..17) overlapping blocker at (19, 16) -> immediately INVALID!
  env.doc.getElementById('rotate-cw-btn').click();
  assert.equal(env.state.tool.kind, 'relocate', 'Rotating a staged dragged object stays in Move mode');
  assert.equal(env.state.itemRotation, 1);
  assert.equal(env.state.ghost.valid, false, 'Rotated rectangular footprint overlapping blocker at (19,16) must immediately show invalid');
  assert.equal(env.doc.getElementById('move-done-btn').disabled, true, 'Done must be disabled while rotated staged preview is invalid');

  // Step 3: Continue dragging the NOW-ROTATED object to clear space (15, 19) -> immediately VALID!
  env.dragWorld(17.5, 16.5, 15.5, 19.5, { pointerId: 6, pointerType: 'touch' });
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 15, y: 19 });
  assert.equal(env.state.itemRotation, 1);
  assert.equal(env.state.ghost.valid, true);
  assert.equal(env.doc.getElementById('move-done-btn').disabled, false);

  // Step 4: Confirm Done -> commits BOTH new position AND new rotation!
  env.doc.getElementById('move-done-btn').click();
  assert.equal(env.park.structures[0].x, 15);
  assert.equal(env.park.structures[0].y, 19);
  assert.equal(env.park.structures[0].rotation, 1);
});

// =========================================================================
// D5. Invalid Drop (Overlap, Fence Crossing, Out-of-Bounds) & Safe Cancel
// =========================================================================
test('D5. Dropping on invalid locations keeps object in Move mode; Cancel / Escape / Android Back restores original pos, rotation & footprint', () => {
  const env = createDragSandbox({
    initialStructures: [
      { id: 'ramp1', type: 'AGILITY_RAMP', x: 13, y: 13, rotation: 2 },
      { id: 'b2', type: 'BENCH', x: 18, y: 18, rotation: 0 }
    ],
    fences: {
      '16,17,H': { x: 16, y: 17, horizontal: true, tier: 1, isGate: false }
    }
  });
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'ramp1' });

  // Drop onto occupied bench (18, 18) -> invalid, stays in Move mode, Done disabled
  env.dragWorld(13.5, 13.5, 18.5, 18.5, { pointerId: 7 });
  assert.equal(env.state.tool.kind, 'relocate');
  assert.equal(env.state.ghost.valid, false);
  assert.equal(env.doc.getElementById('move-done-btn').disabled, true);
  assert.equal(env.park.structures[0].x, 13, 'Invalid drop must never mutate structure coordinates');

  // Drop across internal fence at (16, 16) -> invalid
  env.dragWorld(18.5, 18.5, 16.5, 16.5, { pointerId: 8 });
  assert.equal(env.state.ghost.valid, false);
  assert.equal(env.state.ghost.reason, 'fence_overlap');

  // Drop outside owned park bounds -> invalid
  env.dragWorld(16.5, 16.5, 30.5, 30.5, { pointerId: 9 });
  assert.equal(env.state.ghost.valid, false);
  assert.equal(env.state.ghost.reason, 'outside_bounds');

  // Rotate then Cancel -> restores original (13, 13, rot=2) and navCache untouched!
  env.doc.getElementById('rotate-cw-btn').click();
  assert.equal(env.state.itemRotation, 3);
  env.doc.getElementById('rotate-cancel-btn').click();
  assert.equal(env.state.tool.kind, 'inspect');
  assert.deepEqual(
    { x: env.park.structures[0].x, y: env.park.structures[0].y, rotation: env.park.structures[0].rotation },
    { x: 13, y: 13, rotation: 2 }
  );
  assert.equal(env.QA.getNavCache().occupied.has('13,13'), true);

  // Also test Escape & Android Back cancelling a staged drag
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'ramp1' });
  env.dragWorld(13.5, 13.5, 19.5, 14.5, { pointerId: 10 });
  assert.equal(env.window.BarkitectApp.handleAndroidBack(), true);
  assert.equal(env.state.tool.kind, 'inspect');
  assert.equal(env.park.structures[0].x, 13);
});

// =========================================================================
// D6. Pointer Capture Outside Bounds, Multi-Touch Isolation & Interruption Recovery
// =========================================================================
test('D6. Pointer capture tracks outside bounds, ignores 2nd pointerId during drag, and recovers cleanly on pointercancel / lostpointercapture', () => {
  const env = createDragSandbox({
    initialStructures: [{ id: 'bench1', type: 'BENCH', x: 15, y: 15, rotation: 0 }]
  });
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'bench1' });

  // Start drag on bench with pointerId=101, move to valid (18, 16), keep holding
  env.dragWorld(15.5, 15.5, 18.5, 16.5, { pointerId: 101, pointerType: 'touch', holdOpen: true });
  assert.equal(env.capturedPointers.has(101), true, 'Active drag pointer must hold pointer capture');
  assert.equal(env.canvas.classList.contains('is-dragging-object'), true);
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 18, y: 16 });

  const camBefore = { ...env.park.camera };

  // Unrelated second finger (pointerId=202) touches and drags -> MUST be ignored (no drag hijack, no camera zoom!)
  env.dispatchPointer('pointerdown', 12, 12, { pointerId: 202, pointerType: 'touch' });
  env.dispatchPointer('pointermove', 22, 22, { pointerId: 202, pointerType: 'touch' });
  env.dispatchPointer('pointerup', 22, 22, { pointerId: 202, pointerType: 'touch' });
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 18, y: 16 }, 'Second pointer must not alter active drag position');
  assert.equal(env.park.camera.zoom, camBefore.zoom, 'Second pointer during active drag must not zoom camera');

  // Move pointerId=101 far outside original bench bounds to (21, 19) -> continuous tracking via capture
  env.dispatchPointer('pointermove', 21.5, 19.5, { pointerId: 101, pointerType: 'touch' });
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 21, y: 19 });

  // Simulate OS interruption via pointercancel -> safely snaps back without leaving object stuck
  env.dispatchPointer('pointercancel', 21.5, 19.5, { pointerId: 101, pointerType: 'touch' });
  assert.equal(env.canvas.classList.contains('is-dragging-object'), false);
  assert.equal(env.state.moveSession.isDragging, false);
  assert.equal(env.park.structures[0].x, 15, 'Interrupted drag must never corrupt original structure');

  // Simulate lostpointercapture mid-drag -> recovers cleanly to last valid staged tile
  env.dragWorld(15.5, 15.5, 19.5, 16.5, { pointerId: 102, pointerType: 'touch' }); // stage valid (19, 16)
  assert.deepEqual({ ...env.state.moveSession.lastValid }, { x: 19, y: 16, rotation: 0 });
  env.dragWorld(19.5, 16.5, 30.5, 30.5, { pointerId: 103, pointerType: 'touch', holdOpen: true }); // drag to invalid
  env.dispatchPointer('lostpointercapture', 30.5, 30.5, { pointerId: 103, pointerType: 'touch' });
  assert.equal(env.state.moveSession.isDragging, false);
  assert.deepEqual({ ...env.state.ghost.tile }, { x: 19, y: 16 }, 'lostpointercapture must safely restore last valid staged position');
});

// =========================================================================
// D7. Park Entrance Gate Dragging Along Outer Boundary Edges
// =========================================================================
test('D7. Dragging the Park Entrance Gate validates outer boundary edges and commits cleanly on Done', () => {
  const env = createDragSandbox({
    initialStructures: [{ id: 'b1', type: 'BENCH', x: 12, y: 15, rotation: 0 }]
  });
  const startGate = { ...env.park.entranceTile };
  env.QA.setTool({ kind: 'relocate', movingGate: true, structureId: null });

  // Drag gate to an interior tile (15, 15) -> invalid
  env.dragWorld(startGate.x + 0.5, startGate.y + 0.5, 15.5, 15.5, { pointerId: 21 });
  assert.equal(env.state.ghost.valid, false);
  assert.equal(env.doc.getElementById('move-done-btn').disabled, true);

  // Drag gate from staged preview to an occupied boundary edge (12, 15) -> invalid
  env.dragWorld(15.5, 15.5, 12.5, 15.5, { pointerId: 22 });
  assert.equal(env.state.ghost.valid, false);

  // Drag gate to an empty outer boundary edge (12, 18) -> valid, confirm Done
  env.dragWorld(12.5, 15.5, 12.5, 18.5, { pointerId: 23 });
  assert.equal(env.state.ghost.valid, true);
  assert.equal(env.doc.getElementById('move-done-btn').disabled, false);
  env.doc.getElementById('move-done-btn').click();
  assert.deepEqual({ ...env.park.entranceTile }, { x: 12, y: 18, rotation: 1, width: 2 });
  assert.equal(env.state.tool.kind, 'inspect');
});

// =========================================================================
// D8. Camera Coexistence (Pan on Empty Ground, Pinch Zoom, Wheel Zoom) & Save/Reload
// =========================================================================
test('D8. Camera pan & zoom work reliably on empty ground in Move mode and in normal gameplay; moved objects survive Save & Reload', () => {
  const env = createDragSandbox({
    initialStructures: [{ id: 'bench1', type: 'BENCH', x: 14, y: 14, rotation: 0 }]
  });
  env.state.oneFingerMode = 'PAN';

  // 1) In Move mode, dragging empty ground away from the selected bench moves the camera (NOT the bench!)
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'bench1' });
  const camIsoX0 = env.park.camera.centerIsoX;
  const emptyPt = env.worldToClient(21, 21);
  env.dispatchPointer('pointerdown', 21, 21, { pointerId: 31, pointerType: 'touch', clientX: emptyPt.x, clientY: emptyPt.y });
  env.dispatchPointer('pointermove', 21, 21, { pointerId: 31, pointerType: 'touch', clientX: emptyPt.x + 80, clientY: emptyPt.y + 40 });
  env.dispatchPointer('pointerup', 21, 21, { pointerId: 31, pointerType: 'touch', clientX: emptyPt.x + 80, clientY: emptyPt.y + 40 });
  assert.notEqual(env.park.camera.centerIsoX, camIsoX0, 'Dragging empty ground in Move mode must pan camera');
  assert.equal(env.state.moveSession.hasStagedDrop, false, 'Empty-ground camera pan must not pick up or stage the bench');

  // 2) Outside Move mode: camera panning + pinch-to-zoom + wheel zoom work normally
  env.QA.setTool({ kind: 'inspect' });
  const camBeforeInspectPan = env.park.camera.centerIsoX;
  env.dispatchPointer('pointerdown', 18, 18, { pointerId: 32, pointerType: 'mouse', clientX: 400, clientY: 260 });
  env.dispatchPointer('pointermove', 18, 18, { pointerId: 32, pointerType: 'mouse', clientX: 490, clientY: 300 });
  env.dispatchPointer('pointerup', 18, 18, { pointerId: 32, pointerType: 'mouse', clientX: 490, clientY: 300 });
  assert.notEqual(env.park.camera.centerIsoX, camBeforeInspectPan, 'Camera pan outside Move mode must work');

  // Pinch-to-zoom with two touch pointers
  const zoomBeforePinch = env.park.camera.zoom;
  env.dispatchPointer('pointerdown', 18, 18, { pointerId: 40, pointerType: 'touch', clientX: 400, clientY: 250 });
  env.dispatchPointer('pointerdown', 18, 18, { pointerId: 41, pointerType: 'touch', clientX: 460, clientY: 250 });
  env.dispatchPointer('pointermove', 18, 18, { pointerId: 41, pointerType: 'touch', clientX: 540, clientY: 250 });
  env.dispatchPointer('pointerup', 18, 18, { pointerId: 40, pointerType: 'touch', clientX: 400, clientY: 250 });
  env.dispatchPointer('pointerup', 18, 18, { pointerId: 41, pointerType: 'touch', clientX: 540, clientY: 250 });
  assert.ok(env.park.camera.zoom > zoomBeforePinch, 'Two-finger pinch-to-zoom must zoom in during normal gameplay');

  // Mouse wheel zoom
  const zoomBeforeWheel = env.park.camera.zoom;
  env.canvas.dispatch('wheel', { deltaY: -120 });
  assert.ok(env.park.camera.zoom > zoomBeforeWheel, 'Mouse wheel zoom must work during normal gameplay');

  // 3) Drag bench to (19, 17), rotate to 1, confirm Done, then reload into a fresh sandbox & verify persistence!
  env.QA.setTool({ kind: 'relocate', movingGate: false, structureId: 'bench1' });
  env.dragWorld(14.5, 14.5, 19.5, 17.5, { pointerId: 50, pointerType: 'touch' });
  env.doc.getElementById('rotate-cw-btn').click();
  env.doc.getElementById('move-done-btn').click();
  assert.deepEqual({ x: env.park.structures[0].x, y: env.park.structures[0].y, rotation: env.park.structures[0].rotation }, { x: 19, y: 17, rotation: 1 });

  // Reload from saved localStorage snapshot
  const savedEntries = Object.fromEntries(env.storageMap.entries());
  const envReloaded = createDragSandbox({ initialStorage: savedEntries });
  const reloadedBench = envReloaded.park.structures.find((s) => s.id === 'bench1');
  assert.ok(reloadedBench, 'Moved bench must exist after reload');
  assert.deepEqual({ x: reloadedBench.x, y: reloadedBench.y, rotation: reloadedBench.rotation }, { x: 19, y: 17, rotation: 1 });
});
