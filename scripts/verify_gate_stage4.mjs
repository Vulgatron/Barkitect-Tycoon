import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const fetchSrc = fs.readFileSync('docs/ball_launcher_fetch.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const render3dSrcRaw = fs.readFileSync('docs/render3d.js', 'utf8');
const render3dSrc = render3dSrcRaw.replace(
  'B.ParkWebGLRenderer = ParkWebGLRenderer;',
  'B.ParkWebGLRenderer = ParkWebGLRenderer;\n  B.__R3D_QA__ = { MeshBatch, FLOATS_PER_VERT };'
);
assert.ok(render3dSrc.includes('B.__R3D_QA__'), 'Failed to attach __R3D_QA__ hook');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

const qaHookSnippet = `
  B.__GATE_QA__ = {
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
    updateHud,
    renderInspector,
    spawnVisitor,
    pickVisitorGoal,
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
assert.ok(gameSrc.includes('B.__GATE_QA__'), 'Failed to attach __GATE_QA__ hook');

const plain = (v) => JSON.parse(JSON.stringify(v));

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

function createRecordingCtx() {
  const points = [];
  const calls = [];
  const rec = (name, x, y) => {
    calls.push({ name, x, y });
    if (Number.isFinite(x) && Number.isFinite(y)) {
      points.push({ x, y });
    } else if (x !== undefined || y !== undefined) {
      points.push({ x, y, nan: true });
    }
  };
  return {
    points,
    calls,
    save() {}, restore() {}, scale() {}, translate() {}, rotate() {}, clip() {},
    clearRect() {}, fillRect(x, y) { rec('fillRect', x, y); }, strokeRect(x, y) { rec('strokeRect', x, y); },
    beginPath() {}, closePath() {},
    moveTo(x, y) { rec('moveTo', x, y); },
    lineTo(x, y) { rec('lineTo', x, y); },
    arc(x, y) { rec('arc', x, y); },
    quadraticCurveTo(cpx, cpy, x, y) { rec('quad', x, y); },
    bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x, y) { rec('bezier', x, y); },
    ellipse(x, y) { rec('ellipse', x, y); },
    roundRect(x, y) { rec('roundRect', x, y); },
    fill() {}, stroke() {}, fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {}
  };
}

function createSandbox(opts = {}) {
  const storageMap = new Map(Object.entries(opts.initialStorage || {}));
  const elementsById = new Map();
  const winListeners = new Map();
  const capturedPointers = new Set();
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
      getContext(kind) { return kind === '2d' ? createRecordingCtx() : null; },
      setPointerCapture(pid) { capturedPointers.add(pid); },
      releasePointerCapture(pid) { capturedPointers.delete(pid); },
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
    'toast-banner', 'modal-backdrop', 'inspector-card', 'insp-title',
    'insp-subtitle', 'insp-body', 'tutorial-banner',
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
    clearInterval() {},
    confirm() { return true; },
    prompt() { return null; }
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;
  windowObj.globalThis = windowObj;

  const ctx = vm.createContext({
    window: windowObj,
    self: windowObj,
    globalThis: windowObj,
    document: documentObj,
    localStorage: windowObj.localStorage,
    navigator: windowObj.navigator,
    performance: windowObj.performance,
    screen: windowObj.screen,
    console,
    Math, Date, Set, Map, Array, Object, JSON, Number, String, Boolean, RegExp, Error, Promise,
    parseInt, parseFloat, isNaN, isFinite,
    Float32Array, Uint16Array, Uint32Array, Int32Array,
    requestAnimationFrame: windowObj.requestAnimationFrame,
    cancelAnimationFrame: windowObj.cancelAnimationFrame,
    setTimeout: windowObj.setTimeout,
    clearTimeout: windowObj.clearTimeout,
    setInterval: windowObj.setInterval,
    clearInterval: windowObj.clearInterval
  });

  vm.runInContext(navSrc, ctx, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, ctx, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, ctx, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, ctx, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(fetchSrc, ctx, { filename: 'docs/ball_launcher_fetch.js' });
  vm.runInContext(renderSrc, ctx, { filename: 'docs/render.js' });
  vm.runInContext(render3dSrc, ctx, { filename: 'docs/render3d.js' });
  vm.runInContext(gameSrc, ctx, { filename: 'docs/game.js' });

  for (const fn of (winListeners.get('DOMContentLoaded') || [])) fn();

  const qa = windowObj.Barkitect.__GATE_QA__;
  const state = qa.getState();
  state.tutorialDone = true;
  state.tutorialStep = 99;
  state.isBootLoading = false;
  const park = qa.activePark();
  const canvas = elementsById.get('park-canvas');

  function worldToClient(wx, wy) {
    const s = qa.IsoMath.worldToScreen(wx, wy, 0, park.camera, 960, 540);
    return { clientX: s.x, clientY: s.y };
  }

  function pointer(type, wx, wy, optsEv = {}) {
    const pt = worldToClient(wx, wy);
    nowMs += optsEv.dt || 16;
    canvas.dispatch(type, {
      pointerId: optsEv.pointerId ?? 1,
      pointerType: optsEv.pointerType ?? 'mouse',
      button: optsEv.button ?? 0,
      buttons: optsEv.buttons ?? (type === 'pointerup' ? 0 : 1),
      clientX: pt.clientX,
      clientY: pt.clientY
    });
  }

  function tapWorld(wx, wy) {
    pointer('pointerdown', wx, wy, { pointerId: 1 });
    pointer('pointerup', wx, wy, { pointerId: 1 });
  }

  function keydown(key) {
    for (const fn of (winListeners.get('keydown') || [])) {
      fn({ key, target: { tagName: 'BODY' }, preventDefault() {}, stopPropagation() {} });
    }
  }

  return {
    windowObj,
    Barkitect: windowObj.Barkitect,
    qa,
    state,
    park,
    canvas,
    elementsById,
    storageMap,
    worldToClient,
    pointer,
    tapWorld,
    keydown
  };
}

// 1. All four boundary orientations (including expanded multi-plot boundaries)
test('S4-01: All four boundary orientations auto-orient outward on starter and expanded multi-plot boundaries', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.fences = {};

  // Starter plot (px=1, py=1 => x:12..23, y:12..23)
  const south = ParkNav.resolveEntrancePlacement(park, CATALOG, 17, 23);
  assert.equal(south.valid, true);
  assert.equal(south.rotation, 0);
  assert.deepEqual(plain(south.outward), [0, 1]);
  assert.equal(south.w, 2);
  assert.equal(south.h, 1);
  assert.deepEqual(plain(south.tiles), [{ x: 17, y: 23 }, { x: 18, y: 23 }]);

  const west = ParkNav.resolveEntrancePlacement(park, CATALOG, 12, 16);
  assert.equal(west.valid, true);
  assert.equal(west.rotation, 1);
  assert.deepEqual(plain(west.outward), [-1, 0]);
  assert.equal(west.w, 1);
  assert.equal(west.h, 2);
  assert.deepEqual(plain(west.tiles), [{ x: 12, y: 16 }, { x: 12, y: 17 }]);

  const north = ParkNav.resolveEntrancePlacement(park, CATALOG, 16, 12);
  assert.equal(north.valid, true);
  assert.equal(north.rotation, 2);
  assert.deepEqual(plain(north.outward), [0, -1]);
  assert.equal(north.w, 2);
  assert.equal(north.h, 1);
  assert.deepEqual(plain(north.tiles), [{ x: 16, y: 12 }, { x: 17, y: 12 }]);

  const east = ParkNav.resolveEntrancePlacement(park, CATALOG, 23, 16);
  assert.equal(east.valid, true);
  assert.equal(east.rotation, 3);
  assert.deepEqual(plain(east.outward), [1, 0]);
  assert.equal(east.w, 1);
  assert.equal(east.h, 2);
  assert.deepEqual(plain(east.tiles), [{ x: 23, y: 16 }, { x: 23, y: 17 }]);

  // Expanded multi-plot: unlock plot (2, 1) => x:24..35, y:12..23
  park.ownedPlots.push({ px: 2, py: 1 });
  // Old east edge (23, 16) is now interior and must be rejected!
  const formerEast = ParkNav.resolveEntrancePlacement(park, CATALOG, 23, 16);
  assert.equal(formerEast.valid, false);
  assert.equal(formerEast.reason, 'outside_bounds');
  // New east outer edge (35, 16) faces East (+X)
  const newEast = ParkNav.resolveEntrancePlacement(park, CATALOG, 35, 16);
  assert.equal(newEast.valid, true);
  assert.equal(newEast.rotation, 3);
  assert.deepEqual(plain(newEast.tiles), [{ x: 35, y: 16 }, { x: 35, y: 17 }]);
  // New north edge across expanded plot (28, 12) faces North (-Y)
  const expandedNorth = ParkNav.resolveEntrancePlacement(park, CATALOG, 28, 12);
  assert.equal(expandedNorth.valid, true);
  assert.equal(expandedNorth.rotation, 2);
  assert.deepEqual(plain(expandedNorth.tiles), [{ x: 28, y: 12 }, { x: 29, y: 12 }]);
});

// 2. Correct two-tile & single-tile footprint calculations
test('S4-02: ParkNav.entranceFootprint computes exact anchor, dimensions, tiles, center, and vectors', () => {
  const env = createSandbox();
  const { ParkNav } = env.qa;

  const s2 = ParkNav.entranceFootprint({ x: 17, y: 23, rotation: 0, width: 2 });
  assert.equal(s2.w, 2);
  assert.equal(s2.h, 1);
  assert.equal(s2.centerX, 18);
  assert.equal(s2.centerY, 23.5);
  assert.deepEqual(plain(s2.outward), [0, 1]);
  assert.deepEqual(plain(s2.inward), [0, -1]);
  assert.deepEqual(plain(s2.tiles), [{ x: 17, y: 23 }, { x: 18, y: 23 }]);

  const w2 = ParkNav.entranceFootprint({ x: 12, y: 16, rotation: 1, width: 2 });
  assert.equal(w2.w, 1);
  assert.equal(w2.h, 2);
  assert.equal(w2.centerX, 12.5);
  assert.equal(w2.centerY, 17);
  assert.deepEqual(plain(w2.outward), [-1, 0]);
  assert.deepEqual(plain(w2.inward), [1, 0]);
  assert.deepEqual(plain(w2.tiles), [{ x: 12, y: 16 }, { x: 12, y: 17 }]);

  const n2 = ParkNav.entranceFootprint({ x: 15, y: 12, rotation: 2, width: 2 });
  assert.equal(n2.w, 2);
  assert.equal(n2.h, 1);
  assert.deepEqual(plain(n2.outward), [0, -1]);
  assert.deepEqual(plain(n2.tiles), [{ x: 15, y: 12 }, { x: 16, y: 12 }]);

  const e2 = ParkNav.entranceFootprint({ x: 23, y: 19, rotation: 3, width: 2 });
  assert.equal(e2.w, 1);
  assert.equal(e2.h, 2);
  assert.deepEqual(plain(e2.outward), [1, 0]);
  assert.deepEqual(plain(e2.tiles), [{ x: 23, y: 19 }, { x: 23, y: 20 }]);

  // Legacy single-tile object without rotation/width
  const leg = ParkNav.entranceFootprint({ x: 18, y: 23 });
  assert.equal(leg.width, 1);
  assert.equal(leg.rotation, 0);
  assert.equal(leg.w, 1);
  assert.equal(leg.h, 1);
  assert.deepEqual(plain(leg.tiles), [{ x: 18, y: 23 }]);
  assert.equal(leg.centerX, 18.5);
  assert.equal(leg.centerY, 23.5);
});

// 3. Corner placement & deterministic ambiguity resolution
test('S4-03: Corner placement resolves deterministically by validity, adjacent path, pointer side, previous rotation, then canonical order', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.fences = {};
  park.pathTiles = {};

  // SW corner (12, 23) exposes South (0) and West (1)
  // Canonical fallback with no paths/pointer/previous -> South (0)
  const canon = ParkNav.resolveEntrancePlacement(park, CATALOG, 12, 23);
  assert.equal(canon.valid, true);
  assert.equal(canon.rotation, 0);
  assert.equal(canon.validCandidates.length, 2);

  // Previous rotation anti-flicker preserves West (1) when no path/pointer breaks tie
  const prevWest = ParkNav.resolveEntrancePlacement(park, CATALOG, 12, 23, { previousRotation: 1 });
  assert.equal(prevWest.valid, true);
  assert.equal(prevWest.rotation, 1);
  assert.deepEqual(plain(prevWest.tiles), [{ x: 12, y: 22 }, { x: 12, y: 23 }]);

  // Pointer strongly closer to West edge (fx=0.1, fy=0.45) picks West (1) even over previous=0
  const ptrWest = ParkNav.resolveEntrancePlacement(park, CATALOG, 12, 23, {
    worldX: 12.10, worldY: 23.45, previousRotation: 0
  });
  assert.equal(ptrWest.valid, true);
  assert.equal(ptrWest.rotation, 1);

  // Strongest adjacent path connection overrides pointer/previous
  park.pathTiles['13,22'] = 'STONE'; // Inward of West-facing (12,22)&(12,23)
  park.pathTiles['13,23'] = 'STONE';
  const pathWest = ParkNav.resolveEntrancePlacement(park, CATALOG, 12, 23, {
    worldX: 12.5, worldY: 23.92, previousRotation: 0
  });
  assert.equal(pathWest.valid, true);
  assert.equal(pathWest.rotation, 1);

  // Structure collision filtering: block West tile (12,22) => only South (0) remains valid
  park.structures.push({ id: 's_corner_blk', type: 'BENCH', x: 12, y: 22, rotation: 0, tier: 1 });
  const filtered = ParkNav.resolveEntrancePlacement(park, CATALOG, 12, 23, { previousRotation: 1 });
  assert.equal(filtered.valid, true);
  assert.equal(filtered.rotation, 0);
  assert.equal(filtered.validCandidates.length, 1);
  assert.deepEqual(plain(filtered.tiles), [{ x: 12, y: 23 }, { x: 13, y: 23 }]);
});

// 4. Manual rotation between valid corner orientations (and no-op / hidden on straight edges)
test('S4-04: Manual corner rotation toggles valid orientations and hides rotate controls on straight edges', () => {
  const env = createSandbox();
  const { qa, park, elementsById } = env;
  park.structures = [];
  park.fences = {};
  park.pathTiles = {};
  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };
  qa.rebuildNav();

  // Enter Relocate mode and select the entrance gate
  qa.setTool({ kind: 'relocate' });
  env.tapWorld(17.5, 23.5);
  assert.equal(env.state.tool.movingGate, true);

  // Straight South edge -> rotate buttons hidden, manual rotate does not break orientation
  const rotCcw = elementsById.get('rotate-ccw-btn');
  const rotCw = elementsById.get('rotate-cw-btn');
  assert.equal(rotCcw.classList.contains('hidden'), true);
  assert.equal(rotCw.classList.contains('hidden'), true);
  assert.equal(qa.tryRotateActivePlacement(1), false);
  assert.equal(env.state.moveSession.staged.rotation, 0);

  // Drag preview to SW corner (12, 23) -> 2 valid candidates (South=0, West=1)
  env.pointer('pointerdown', 17.5, 23.5, { pointerId: 3 });
  env.pointer('pointermove', 12.5, 23.5, { pointerId: 3 });
  env.pointer('pointerup', 12.5, 23.5, { pointerId: 3 });
  assert.equal(env.state.moveSession.staged.validCandidates.length, 2);
  assert.equal(rotCcw.classList.contains('hidden'), false);
  assert.equal(rotCw.classList.contains('hidden'), false);

  const firstRot = env.state.moveSession.staged.rotation;
  assert.equal(qa.tryRotateActivePlacement(1), true);
  const secondRot = env.state.moveSession.staged.rotation;
  assert.notEqual(secondRot, firstRot);
  assert.ok(secondRot === 0 || secondRot === 1);

  // Pressing 'r' cycles back to firstRot
  env.keydown('r');
  assert.equal(env.state.moveSession.staged.rotation, firstRot);

  // Repositioning staged drop to straight West edge (12, 18) hides rotate controls again
  env.tapWorld(12.5, 18.5);
  assert.equal(env.state.moveSession.staged.validCandidates.length, 1);
  assert.equal(rotCcw.classList.contains('hidden'), true);
  assert.equal(rotCw.classList.contains('hidden'), true);
});

// 5. Boundary clamping at corners and re-entrant multi-plot edges
test('S4-05: Boundary clamping shifts anchor along same boundary edge only, never across corners or interior', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.fences = {};

  // SE corner (23, 23): South orientation clamps anchor from x=23 to x=22 -> (22,23)&(23,23)
  const seSouth = ParkNav.resolveEntrancePlacement(park, CATALOG, 23, 23, { preferredRotation: 0 });
  assert.equal(seSouth.valid, true);
  assert.equal(seSouth.rotation, 0);
  assert.equal(seSouth.clamped, true);
  assert.deepEqual(plain(seSouth.tiles), [{ x: 22, y: 23 }, { x: 23, y: 23 }]);

  // SE corner (23, 23): East orientation clamps anchor from y=23 to y=22 -> (23,22)&(23,23)
  const seEast = ParkNav.resolveEntrancePlacement(park, CATALOG, 23, 23, { preferredRotation: 3 });
  assert.equal(seEast.valid, true);
  assert.equal(seEast.rotation, 3);
  assert.equal(seEast.clamped, true);
  assert.deepEqual(plain(seEast.tiles), [{ x: 23, y: 22 }, { x: 23, y: 23 }]);

  // Re-entrant L-shape: own (1,1), (2,1), and (1,2)
  park.ownedPlots = [{ px: 1, py: 1 }, { px: 2, py: 1 }, { px: 1, py: 2 }];
  const reEntrantEast = ParkNav.resolveEntrancePlacement(park, CATALOG, 23, 24);
  assert.equal(reEntrantEast.valid, true);
  assert.equal(reEntrantEast.rotation, 3);
  assert.deepEqual(plain(reEntrantEast.tiles), [{ x: 23, y: 24 }, { x: 23, y: 25 }]);

  // Interior tile (18, 18) must NEVER silently snap to a boundary
  const interior = ParkNav.resolveEntrancePlacement(park, CATALOG, 18, 18);
  assert.equal(interior.valid, false);
  assert.equal(interior.reason, 'outside_bounds');
});

// 6. Collision detection on either occupied tile & inaccessibility rejection
test('S4-06: Entrance validation rejects structure overlap on tile 0 or tile 1 and sealed inaccessible spots', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.fences = {};

  // Overlap on tile 0
  park.structures = [{ id: 'b0', type: 'BENCH', x: 15, y: 23, rotation: 0, tier: 1 }];
  const res0 = ParkNav.validateEntrancePlacement(park, CATALOG, 15, 23, 0, 2);
  assert.equal(res0.valid, false);
  assert.equal(res0.reason, 'overlap');

  // Overlap on tile 1 (x+1)
  park.structures = [{ id: 'b1', type: 'BENCH', x: 16, y: 23, rotation: 0, tier: 1 }];
  const res1 = ParkNav.validateEntrancePlacement(park, CATALOG, 15, 23, 0, 2);
  assert.equal(res1.valid, false);
  assert.equal(res1.reason, 'overlap');

  // Resolve must NOT clamp away from a bench on tile 1!
  const resResolve = ParkNav.resolveEntrancePlacement(park, CATALOG, 15, 23);
  assert.equal(resResolve.valid, false);
  assert.equal(resResolve.reason, 'overlap');

  // Completely sealed by solid fences on all inward/lateral edges -> inaccessible
  park.structures = [];
  park.fences = {
    '15,23,H': { tier: 1, isGate: false }, // north of (15,23)
    '16,23,H': { tier: 1, isGate: false }, // north of (16,23)
    '15,23,V': { tier: 1, isGate: false }, // west of (15,23)
    '17,23,V': { tier: 1, isGate: false }  // east of (16,23)
  };
  const sealed = ParkNav.validateEntrancePlacement(park, CATALOG, 15, 23, 0, 2);
  assert.equal(sealed.valid, false);
  assert.equal(sealed.reason, 'inaccessible');
});

// 7. Structure placement and rotation rejection on either occupied tile
test('S4-07: Structure placement and rotation reject overlap on both tiles of a 2-tile entrance', () => {
  const env = createSandbox();
  const { CATALOG, ParkNav } = env.qa;
  const { RotationController, SaveCore } = env.Barkitect;
  const park = env.park;
  park.structures = [];
  park.fences = {};
  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };

  // Bench on tile 0 (17,23) rejected
  const ev0 = RotationController.evaluateStructurePlacement(park, CATALOG, ParkNav, 'BENCH', 17, 23, 0);
  assert.equal(ev0.valid, false);
  assert.equal(ev0.reason, 'overlap');

  // Bench on tile 1 (18,23) rejected
  const ev1 = RotationController.evaluateStructurePlacement(park, CATALOG, ParkNav, 'BENCH', 18, 23, 0);
  assert.equal(ev1.valid, false);
  assert.equal(ev1.reason, 'overlap');

  // Adjacent tile (19,23) allowed
  const evAdj = RotationController.evaluateStructurePlacement(park, CATALOG, ParkNav, 'BENCH', 19, 23, 0);
  assert.equal(evAdj.valid, true);

  // Structure rotation into tile 1 rejected using a non-square structure
  const nonSqType = Object.keys(CATALOG.STRUCTURES).find((k) => CATALOG.STRUCTURES[k].w !== CATALOG.STRUCTURES[k].h);
  assert.ok(nonSqType, 'Expected at least one non-square structure in CATALOG');
  const def = CATALOG.STRUCTURES[nonSqType];
  const startRot = def.w > def.h ? 0 : 1; // wider along X (w >= 2, h == 1)
  const endRot = (startRot + 1) % 4;      // taller along Y (extends into y+1)
  const s = { id: 'nsq_rot_test', type: nonSqType, x: 18, y: 22, rotation: startRot, tier: 1 };
  park.structures.push(s);
  const rotEval = RotationController.evaluateStructurePlacement(park, CATALOG, ParkNav, nonSqType, 18, 22, endRot, s.id);
  assert.equal(rotEval.valid, false);
  assert.equal(rotEval.reason, 'overlap');

  // Legacy A-frame reconciliation via SaveCore also respects tile 1 (18,23) as occupied
  const testState = plain(env.state);
  testState.parks.NEIGHBORHOOD_MEADOW.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };
  testState.parks.NEIGHBORHOOD_MEADOW.structures = [
    { id: 'af_legacy', type: 'AGILITY_RAMP', x: 18, y: 21, rotation: 0, tier: 1 } // rot 0: 2x3 => occupies (18..19, 21..23) overlaps tile 1 (18,23)!
  ];
  const rec = SaveCore.reconcileLegacyAFramesInState(testState);
  // Either relocated away from (18,23) or refunded cleanly — must NOT leave structure overlapping (18,23)
  const remaining = testState.parks.NEIGHBORHOOD_MEADOW.structures.find((st) => st.id === 'af_legacy');
  if (remaining) {
    const rSz = ParkNav.structSize(remaining, CATALOG);
    let hitsEnt = false;
    for (let dx = 0; dx < rSz.w; dx++) {
      for (let dy = 0; dy < rSz.h; dy++) {
        if (ParkNav.isEntranceTile(testState.parks.NEIGHBORHOOD_MEADOW, remaining.x + dx, remaining.y + dy)) hitsEnt = true;
      }
    }
    assert.equal(hitsEnt, false, 'Reconciled structure must not overlap entrance tile 1');
  } else {
    assert.ok(rec.refunded > 0 || rec.moved > 0);
  }
});

// 8. Solid fence obstruction between the two entrance tiles & Option B unchanged
test('S4-08: Solid fence splitting the two entrance tiles is rejected with fence_overlap while fence gates remain single-edge', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.fences = {};

  // Vertical solid fence between (16,23) and (17,23) is edge '17,23,V'
  park.fences['17,23,V'] = { tier: 1, isGate: false };
  const blockedH = ParkNav.validateEntrancePlacement(park, CATALOG, 16, 23, 0, 2);
  assert.equal(blockedH.valid, false);
  assert.equal(blockedH.reason, 'fence_overlap');

  // Horizontal solid fence between (12,16) and (12,17) is edge '12,17,H'
  park.fences['12,17,H'] = { tier: 1, isGate: false };
  const blockedV = ParkNav.validateEntrancePlacement(park, CATALOG, 12, 16, 1, 2);
  assert.equal(blockedV.valid, false);
  assert.equal(blockedV.reason, 'fence_overlap');

  // Paddock fence gate remains strictly a single-edge object (Option B NOT implemented)
  park.fences['17,23,V'] = { tier: 1, isGate: true };
  assert.equal(Object.keys(park.fences).filter((k) => park.fences[k].isGate).length, 1);
  const allowedGate = ParkNav.validateEntrancePlacement(park, CATALOG, 16, 23, 0, 2);
  assert.equal(allowedGate.valid, true);
});

// 9. Paddock exclusion for both entrance tiles
test('S4-09: Paddock detection and gate prerequisite exclude both tiles of a 2-tile entrance gate', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.fences = {};
  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };

  // Build a fenced 2x2 room enclosing (18,22), (19,22), (18,23), (19,23) — includes entrance tile 1 (18,23)!
  park.fences = {
    '18,22,H': { tier: 1, isGate: false },
    '19,22,H': { tier: 1, isGate: false },
    '18,22,V': { tier: 1, isGate: false },
    '18,23,V': { tier: 1, isGate: false },
    '20,22,V': { tier: 1, isGate: false },
    '20,23,V': { tier: 1, isGate: false }
  };
  const paddocks = ParkNav.computePaddocks(park, CATALOG);
  assert.equal(paddocks.length, 0);

  // evaluateGatePrerequisite must NOT unlock a fence gate for an enclosure containing entrance tile 1 (18,23)
  const prereq = ParkNav.evaluateGatePrerequisite(park);
  assert.equal(prereq.unlocked, false);
});

// 10. Visitor navigation (BFS reachability) through either tile
test('S4-10: Nav cache BFS reachability succeeds through tile 1 even when tile 0 is walled off', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const park = env.park;
  park.structures = [];
  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };
  // Wall off tile 0 (17,23) on north, west, and east, leaving tile 1 (18,23) open to the park
  park.fences = {
    '17,23,H': { tier: 1, isGate: false },
    '17,23,V': { tier: 1, isGate: false },
    '18,23,V': { tier: 1, isGate: false }
  };

  const nav = ParkNav.buildNavCache(park, CATALOG);
  assert.equal(nav.reachable.has('17,23'), true);
  assert.equal(nav.reachable.has('18,23'), true);
  assert.equal(nav.reachable.has('18,22'), true);
  assert.equal(nav.reachable.has('15,15'), true);
});

// 11. Visitor departure routing to either tile
test('S4-11: Visitor departure routing finds path to reachable entrance tile when the other tile is blocked', () => {
  const env = createSandbox();
  const { qa, park } = env;
  park.structures = [];
  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };
  // Isolate tile 0 (17,23) completely from interior, keeping tile 1 (18,23) open
  park.fences = {
    '17,23,H': { tier: 1, isGate: false },
    '17,23,V': { tier: 1, isGate: false },
    '18,23,V': { tier: 1, isGate: false }
  };
  qa.rebuildNav();

  const v = {
    id: 'v_dep_test',
    fx: 15.5,
    fy: 18.5,
    stayTimer: 0,
    activity: 'ROAMING',
    path: [],
    targetStructId: null,
    queueStructureId: null,
    queueSlotIndex: -1,
    dogSize: 'MEDIUM'
  };
  qa.pickVisitorGoal(v, park);
  assert.equal(v.activity, 'LEAVING');
  assert.ok(Array.isArray(v.path) && v.path.length > 0, 'Expected valid departure path to tile 1');
  const dest = v.path[v.path.length - 1];
  assert.equal(dest.x, 18);
  assert.equal(dest.y, 23);
});

// 12. Ball-launcher landing exclusion for both tiles
test('S4-12: Ball launcher landing exclusion rejects both tiles of a 2-tile entrance gate', () => {
  const env = createSandbox();
  const { ParkNav, CATALOG } = env.qa;
  const { BallLauncherFetch } = env.Barkitect;
  const park = env.park;
  park.structures = [];
  park.fences = {};
  park.entranceTile = { x: 12, y: 16, rotation: 1, width: 2 };
  const nav = ParkNav.buildNavCache(park, CATALOG);

  const launcher = { id: 'bl_1', type: 'BALL_LAUNCHER', x: 15, y: 16, rotation: 3, tier: 1 };
  park.structures.push(launcher);

  for (let i = 0; i < 40; i++) {
    const pt = BallLauncherFetch.selectValidLandingPoint(park, launcher, nav, CATALOG, ParkNav);
    if (pt) {
      const tx = Math.floor(pt.x);
      const ty = Math.floor(pt.y);
      assert.equal(ParkNav.isEntranceTile(park, tx, ty), false, `Ball landed on entrance tile (${tx},${ty})`);
    }
  }
});

// 13. Selection (Inspect) and hit-testing (Relocate select & drag grab) on either tile
test('S4-13: Inspect hit-test and Relocate select/drag work identically on tile 0 and tile 1', () => {
  const env = createSandbox();
  const { qa, park, elementsById } = env;
  park.structures = [];
  park.fences = {};
  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };
  qa.rebuildNav();

  // Inspect click on tile 1 (18.5, 23.5)
  qa.setTool({ kind: 'inspect' });
  env.tapWorld(18.5, 23.5);
  assert.equal(env.state.inspector && env.state.inspector.kind, 'entrance');
  assert.match(elementsById.get('insp-subtitle').textContent, /South Boundary \(17,23 – 18,23\)/);

  // Clear and test Inspect on tile 0 (17.5, 23.5)
  env.state.inspector = null;
  env.tapWorld(17.5, 23.5);
  assert.equal(env.state.inspector && env.state.inspector.kind, 'entrance');

  // Relocate select by tapping tile 1 (18.5, 23.5)
  qa.setTool({ kind: 'relocate' });
  env.tapWorld(18.5, 23.5);
  assert.equal(env.state.tool.movingGate, true);
  assert.equal(env.state.moveSession.original.x, 17);
  assert.equal(env.state.moveSession.original.y, 23);

  // Drag-grab starting on tile 1 (18.5, 23.5) to West boundary (12.5, 18.5)
  env.pointer('pointerdown', 18.5, 23.5, { pointerId: 7 });
  env.pointer('pointermove', 12.5, 18.5, { pointerId: 7 });
  env.pointer('pointerup', 12.5, 18.5, { pointerId: 7 });
  assert.equal(env.state.moveSession.staged.x, 12);
  assert.equal(env.state.moveSession.staged.y, 18);
  assert.equal(env.state.moveSession.staged.rotation, 1);
  assert.equal(env.state.moveSession.staged.valid, true);
});

// 14. Move, commit ($0 cost), and cancel behavior (including legacy width: 1 restore)
test('S4-14: Move commit saves {x,y,rotation,width:2} at $0 cost and cancel restores exact original object', () => {
  const env = createSandbox();
  const { qa, park } = env;
  park.structures = [];
  park.fences = {};
  // Start with a legacy width:1 gate to prove Cancel preserves width:1 cleanly
  park.entranceTile = { x: 18, y: 23, rotation: 0, width: 1 };
  qa.rebuildNav();
  const startCash = env.state.cash;

  qa.setTool({ kind: 'relocate' });
  env.tapWorld(18.5, 23.5);
  assert.equal(env.state.tool.movingGate, true);
  // Drag-stage move to North edge (16, 12)
  env.pointer('pointerdown', 18.5, 23.5, { pointerId: 8 });
  env.pointer('pointermove', 16.5, 12.5, { pointerId: 8 });
  env.pointer('pointerup', 16.5, 12.5, { pointerId: 8 });
  assert.equal(env.state.moveSession.staged.x, 16);
  assert.equal(env.state.moveSession.staged.y, 12);
  assert.equal(env.state.moveSession.staged.rotation, 2);
  assert.equal(env.state.moveSession.staged.width, 2);

  // Cancel restores exact legacy { x: 18, y: 23, rotation: 0, width: 1 }
  qa.cancelMoveMode();
  assert.deepEqual(plain(park.entranceTile), { x: 18, y: 23, rotation: 0, width: 1 });
  assert.equal(env.state.cash, startCash);

  // Now drag-stage again and Commit -> becomes width:2 at North boundary with $0 cost
  qa.setTool({ kind: 'relocate' });
  env.tapWorld(18.5, 23.5);
  env.pointer('pointerdown', 18.5, 23.5, { pointerId: 9 });
  env.pointer('pointermove', 16.5, 12.5, { pointerId: 9 });
  env.pointer('pointerup', 16.5, 12.5, { pointerId: 9 });
  assert.equal(qa.commitStagedMove(), true);
  assert.deepEqual(plain(park.entranceTile), { x: 16, y: 12, rotation: 2, width: 2 });
  assert.equal(env.state.cash, startCash);
});

// 15. Correct 2D and 3D oriented rendering across all 4 rotations and both widths
test('S4-15: 2D ParkRenderer.render and 3D ParkWebGLRenderer.addEntranceGate3D orient accurately across all 4 rotations and widths 1 & 2', () => {
  const env = createSandbox();
  const { ParkRenderer, ParkWebGLRenderer } = env.Barkitect;
  const { park, state, qa } = env;
  park.structures = [];
  park.fences = {};

  // 2D rendering check via ParkRenderer.render(ctx, W, H, state, catalog) across all 4 rotations x 2 widths
  const boundarySamples = [
    { x: 17, y: 23, rotation: 0 },
    { x: 12, y: 17, rotation: 1 },
    { x: 17, y: 12, rotation: 2 },
    { x: 23, y: 17, rotation: 3 }
  ];
  for (const width of [1, 2]) {
    for (const sample of boundarySamples) {
      park.entranceTile = { ...sample, width };
      qa.rebuildNav();
      const ctx2d = createRecordingCtx();
      ParkRenderer.render(ctx2d, 960, 540, state, qa.CATALOG);
      assert.ok(ctx2d.points.length > 40, `2D render produced too few points for rot=${sample.rotation} w=${width}`);
      assert.equal(ctx2d.points.some((p) => p.nan), false, `NaN detected in 2D render for rot=${sample.rotation} w=${width}`);
    }
  }

  // 3D rendering geometry & real MeshBatch vertex containment check across all 4 rotations x 2 widths
  const { MeshBatch, FLOATS_PER_VERT } = env.Barkitect.__R3D_QA__;
  assert.equal(typeof MeshBatch, 'function', 'Expected real MeshBatch class from render3d.js');
  assert.ok(Number.isInteger(FLOATS_PER_VERT) && FLOATS_PER_VERT >= 3);

  const r3d = Object.create(ParkWebGLRenderer.prototype);
  function capture3D(ent) {
    const boxes = [];
    const tubes = [];
    const batch = {
      addBox(wx, wy, z, sx, sy, sz) { boxes.push({ kind: 'box', wx, wy, z, sx, sy, sz }); },
      addCylinder(wx, wy, z, rBot, rTop, h) { boxes.push({ kind: 'cyl', wx, wy, z, rBot, rTop, h }); },
      addEllipsoid(wx, wy, z, rx, ry, rz) { boxes.push({ kind: 'ell', wx, wy, z, rx, ry, rz }); },
      addCone(wx, wy, z, r, h) { boxes.push({ kind: 'cone', wx, wy, z, r, h }); },
      addSweptTube(fn, segs) {
        const pts = [];
        for (let i = 0; i <= segs; i++) pts.push(fn(i / segs));
        tubes.push(pts);
      }
    };
    const trans = {
      addCastShadow(wx, wy, rx, ry, alpha) { boxes.push({ kind: 'shadow', wx, wy, rx, ry, alpha }); },
      addEllipsoid(wx, wy, z, rx, ry, rz) { boxes.push({ kind: 'glow', wx, wy, z, rx, ry, rz }); }
    };
    r3d.addEntranceGate3D(batch, trans, ent, 1);
    return { boxes, tubes };
  }

  function inspectMeshBounds(mesh, fp) {
    const [outX, outY] = fp.outward;
    const alongX = outY;
    const alongY = -outX || 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (let i = 0; i < mesh.vertCount; i++) {
      const base = i * FLOATS_PER_VERT;
      const vx = mesh.data[base];
      const vy = mesh.data[base + 1];
      const vz = mesh.data[base + 2];
      assert.ok(Number.isFinite(vx) && Number.isFinite(vy) && Number.isFinite(vz), `Non-finite vertex at index ${i}`);
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
      const dx = vx - fp.centerX;
      const dy = vy - fp.centerY;
      const u = dx * alongX + dy * alongY;
      const v = dx * outX + dy * outY;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }
    return { vertCount: mesh.vertCount, minX, maxX, minY, maxY, minU, maxU, minV, maxV };
  }

  for (const width of [1, 2]) {
    for (let rot = 0; rot < 4; rot++) {
      const ent = { x: 17, y: 17, rotation: rot, width };
      const fp = env.qa.ParkNav.entranceFootprint(ent);
      const isVert = rot === 1 || rot === 3;
      const [outX, outY] = fp.outward;

      // 1) Primitive-level checks
      const { boxes, tubes } = capture3D(ent);
      assert.ok(boxes.length > 10 && tubes.length === 2);
      for (const b of boxes) {
        assert.ok(Number.isFinite(b.wx) && Number.isFinite(b.wy), `NaN in 3D primitive for rot=${rot} w=${width}`);
      }

      // Arch tube endpoints span along X for horizontal (rot 0/2) and along Y for vertical (rot 1/3)
      const arch = tubes[0];
      const startPt = arch[0];
      const endPt = arch[arch.length - 1];
      const spanX = Math.abs(endPt[0] - startPt[0]);
      const spanY = Math.abs(endPt[1] - startPt[1]);
      if (rot === 0 || rot === 2) {
        assert.ok(spanX > (width === 2 ? 1.4 : 0.7), `Expected X arch span for rot=${rot} w=${width}, got ${spanX}`);
        assert.ok(spanY < 0.001, `Expected ~0 Y arch span for rot=${rot}, got ${spanY}`);
      } else {
        assert.ok(spanY > (width === 2 ? 1.4 : 0.7), `Expected Y arch span for rot=${rot} w=${width}, got ${spanY}`);
        assert.ok(spanX < 0.001, `Expected ~0 X arch span for rot=${rot}, got ${spanX}`);
      }

      // Cobblestone apron exact approved geometry and containment within [fp.x, fp.x+fp.w] x [fp.y, fp.y+fp.h]
      const shadowCall = boxes[0];
      const apron = boxes[1];
      const inlay = boxes[2];
      assert.equal(shadowCall.kind, 'shadow');
      assert.equal(apron.kind, 'box');
      assert.equal(inlay.kind, 'cyl');

      const apronOut = (apron.wx - fp.centerX) * outX + (apron.wy - fp.centerY) * outY;
      assert.ok(Math.abs(apronOut - 0.06) < 1e-6, `Expected apron outward offset 0.06 for rot=${rot} w=${width}, got ${apronOut}`);
      assert.ok(Math.abs(apron.z - 0.02) < 1e-6);
      assert.ok(Math.abs(apron.sz - 0.045) < 1e-6);
      const expectedApronU = width === 2 ? 1.96 : 0.96;
      const expectedApronV = width === 2 ? 0.82 : 0.76;
      assert.ok(Math.abs(apron.sx - (isVert ? expectedApronV : expectedApronU)) < 1e-6);
      assert.ok(Math.abs(apron.sy - (isVert ? expectedApronU : expectedApronV)) < 1e-6);
      assert.ok(apron.wx - apron.sx / 2 >= fp.x && apron.wx + apron.sx / 2 <= fp.x + fp.w, `Apron X overhang rot=${rot} w=${width}`);
      assert.ok(apron.wy - apron.sy / 2 >= fp.y && apron.wy + apron.sy / 2 <= fp.y + fp.h, `Apron Y overhang rot=${rot} w=${width}`);

      // Brass border inlay exact approved geometry and containment within footprint
      const inlayOut = (inlay.wx - fp.centerX) * outX + (inlay.wy - fp.centerY) * outY;
      assert.ok(Math.abs(inlayOut - 0.06) < 1e-6, `Expected inlay outward offset 0.06 for rot=${rot} w=${width}, got ${inlayOut}`);
      assert.ok(Math.abs(inlay.rBot - (width === 2 ? 0.38 : 0.36)) < 1e-6);
      assert.ok(Math.abs(inlay.rTop - (width === 2 ? 0.36 : 0.34)) < 1e-6);
      const inlayR = Math.max(inlay.rBot, inlay.rTop);
      assert.ok(inlay.wx - inlayR >= fp.x && inlay.wx + inlayR <= fp.x + fp.w, `Inlay X overhang rot=${rot} w=${width}`);
      assert.ok(inlay.wy - inlayR >= fp.y && inlay.wy + inlayR <= fp.y + fp.h, `Inlay Y overhang rot=${rot} w=${width}`);

      // Pillar & planter outward orientation and full-footprint containment (both width:1 and width:2)
      const pillarAndPlanterBoxes = boxes.slice(3).filter((b) => b.kind === 'box');
      assert.equal(pillarAndPlanterBoxes.length, 8, `Expected 6 pillar + 2 planter boxes for rot=${rot} w=${width}`);
      const expectedPlanterSize = width === 2 ? 0.16 : 0.14;
      for (const pb of pillarAndPlanterBoxes) {
        const pbOut = (pb.wx - fp.centerX) * outX + (pb.wy - fp.centerY) * outY;
        const pbHalfV = (isVert ? pb.sx : pb.sy) / 2;
        const isPlanter = Math.abs(pb.sx - expectedPlanterSize) < 1e-6 && Math.abs(pb.sy - expectedPlanterSize) < 1e-6;
        if (isPlanter) {
          assert.ok(Math.abs(pbOut - 0.32) < 1e-6, `Expected planter outward offset 0.32, got ${pbOut}`);
        } else {
          assert.ok(Math.abs(pbOut - 0.18) < 1e-6, `Expected pillar outward offset 0.18, got ${pbOut}`);
        }
        assert.ok(
          pbOut - pbHalfV >= -0.50 && pbOut + pbHalfV <= 0.50,
          `Pillar/planter outward overhang rot=${rot} w=${width}: [${pbOut - pbHalfV}, ${pbOut + pbHalfV}]`
        );
        assert.ok(pb.wx - pb.sx / 2 >= fp.x && pb.wx + pb.sx / 2 <= fp.x + fp.w, `Pillar/planter X overhang rot=${rot} w=${width}`);
        assert.ok(pb.wy - pb.sy / 2 >= fp.y && pb.wy + pb.sy / 2 <= fp.y + fp.h, `Pillar/planter Y overhang rot=${rot} w=${width}`);
      }

      // 2) Isolated real MeshBatch.addCastShadow vertex containment (includes +0.11/+0.09 world sun shift and 1.18 feathering)
      const shadowOnlyBatch = new MeshBatch();
      shadowOnlyBatch.addCastShadow(shadowCall.wx, shadowCall.wy, shadowCall.rx, shadowCall.ry, shadowCall.alpha);
      const sb = inspectMeshBounds(shadowOnlyBatch, fp);
      assert.ok(sb.vertCount > 0, `Expected non-empty cast shadow mesh for rot=${rot} w=${width}`);
      assert.ok(
        sb.minX >= fp.x && sb.maxX <= fp.x + fp.w && sb.minY >= fp.y && sb.maxY <= fp.y + fp.h,
        `Cast shadow vertices exceed footprint for rot=${rot} w=${width}: X=[${sb.minX.toFixed(4)}, ${sb.maxX.toFixed(4)}] vs [${fp.x}, ${fp.x + fp.w}], Y=[${sb.minY.toFixed(4)}, ${sb.maxY.toFixed(4)}] vs [${fp.y}, ${fp.y + fp.h}]`
      );

      // 3) Full real MeshBatch vertex containment from actual addEntranceGate3D output (both width:1 and width:2)
      const realBatch = new MeshBatch();
      const realTrans = new MeshBatch();
      r3d.addEntranceGate3D(realBatch, realTrans, ent, 1);
      const solidBounds = inspectMeshBounds(realBatch, fp);
      const transBounds = inspectMeshBounds(realTrans, fp);
      assert.ok(solidBounds.vertCount > 200 && transBounds.vertCount > 50);

      // Outward/inward axis containment: ZERO outer or inner boundary overhang for ANY width or rotation
      assert.ok(
        solidBounds.minV >= -0.50 && solidBounds.maxV <= 0.50,
        `Solid 3D vertices exceed outward/inward boundary for rot=${rot} w=${width}: v=[${solidBounds.minV.toFixed(4)}, ${solidBounds.maxV.toFixed(4)}]`
      );
      assert.ok(
        transBounds.minV >= -0.50 && transBounds.maxV <= 0.50,
        `Transparent 3D vertices exceed outward/inward boundary for rot=${rot} w=${width}: v=[${transBounds.minV.toFixed(4)}, ${transBounds.maxV.toFixed(4)}]`
      );

      // EVERY solid and transparent vertex lies strictly inside the full world footprint for BOTH width:1 and width:2
      assert.ok(
        solidBounds.minX >= fp.x && solidBounds.maxX <= fp.x + fp.w &&
        solidBounds.minY >= fp.y && solidBounds.maxY <= fp.y + fp.h,
        `Solid 3D vertices exceed footprint for rot=${rot} w=${width}: X=[${solidBounds.minX.toFixed(4)}, ${solidBounds.maxX.toFixed(4)}] vs [${fp.x}, ${fp.x + fp.w}], Y=[${solidBounds.minY.toFixed(4)}, ${solidBounds.maxY.toFixed(4)}] vs [${fp.y}, ${fp.y + fp.h}]`
      );
      assert.ok(
        transBounds.minX >= fp.x && transBounds.maxX <= fp.x + fp.w &&
        transBounds.minY >= fp.y && transBounds.maxY <= fp.y + fp.h,
        `Transparent 3D vertices exceed footprint for rot=${rot} w=${width}: X=[${transBounds.minX.toFixed(4)}, ${transBounds.maxX.toFixed(4)}] vs [${fp.x}, ${fp.x + fp.w}], Y=[${transBounds.minY.toFixed(4)}, ${transBounds.maxY.toFixed(4)}] vs [${fp.y}, ${fp.y + fp.h}]`
      );
    }
  }
});

// 16. computeStaticKey changes whenever anchor, rotation, or width changes
test('S4-16: ParkWebGLRenderer.computeStaticKey invalidates on anchor, rotation, or width change', () => {
  const env = createSandbox();
  const { ParkWebGLRenderer } = env.Barkitect;
  const r3d = Object.create(ParkWebGLRenderer.prototype);
  const park = env.park;
  const state = env.state;

  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 2 };
  const hBase = r3d.computeStaticKey(park, state, false, false);

  park.entranceTile = { x: 16, y: 23, rotation: 0, width: 2 };
  const hMoved = r3d.computeStaticKey(park, state, false, false);
  assert.notEqual(hMoved, hBase);

  park.entranceTile = { x: 17, y: 23, rotation: 1, width: 2 };
  const hRot = r3d.computeStaticKey(park, state, false, false);
  assert.notEqual(hRot, hBase);

  park.entranceTile = { x: 17, y: 23, rotation: 0, width: 1 };
  const hWidth = r3d.computeStaticKey(park, state, false, false);
  assert.notEqual(hWidth, hBase);
});

// 17. New save round-trip ({ x, y, rotation, width: 2 })
test('S4-17: New save round-trip preserves { x, y, rotation, width: 2 } and SCHEMA_VERSION = 2', () => {
  const env = createSandbox();
  const { SaveCore } = env.Barkitect;
  const { qa, park } = env;
  assert.equal(SaveCore.SCHEMA_VERSION, 2);

  park.entranceTile = { x: 12, y: 17, rotation: 1, width: 2 };
  qa.saveState();
  const raw = env.storageMap.get(SaveCore.SAVE_KEY);
  assert.ok(raw, 'Expected saved JSON in localStorage');
  const parsed = JSON.parse(raw);
  assert.equal(parsed.schemaVersion, 2);
  const savedParks = parsed.data ? parsed.data.parks : parsed.parks;
  assert.deepEqual(savedParks.NEIGHBORHOOD_MEADOW.entranceTile, { x: 12, y: 17, rotation: 1, width: 2 });

  // Reload in fresh sandbox
  const env2 = createSandbox({ initialStorage: { [SaveCore.SAVE_KEY]: raw } });
  assert.deepEqual(plain(env2.park.entranceTile), { x: 12, y: 17, rotation: 1, width: 2 });
});

// 18. Legacy single-tile save preservation
test('S4-18: Legacy single-tile save { x, y } loads as width:1, rotation:0 without auto-expanding until relocated', () => {
  const env1 = createSandbox();
  const { SaveCore } = env1.Barkitect;
  env1.qa.saveState();
  const saveObj = JSON.parse(env1.storageMap.get(SaveCore.SAVE_KEY));
  const targetParks = saveObj.data ? saveObj.data.parks : saveObj.parks;
  // Strip rotation & width like pre-Stage 4 saves and place a bench right next to (17,23) at (18,23)
  targetParks.NEIGHBORHOOD_MEADOW.entranceTile = { x: 17, y: 23 };
  targetParks.NEIGHBORHOOD_MEADOW.structures = [
    { id: 'legacy_adj_bench', type: 'BENCH', x: 18, y: 23, rotation: 0, tier: 1 }
  ];

  const env2 = createSandbox({ initialStorage: { [SaveCore.SAVE_KEY]: JSON.stringify(saveObj) } });
  assert.deepEqual(plain(env2.park.entranceTile), { x: 17, y: 23, rotation: 0, width: 1 });
  // Adjacent bench at (18,23) must remain intact (no auto-expansion conflict!)
  assert.equal(env2.park.structures.some((s) => s.id === 'legacy_adj_bench'), true);

  // Relocating the legacy gate via tap-to-place immediately commits and upgrades it to width:2
  env2.qa.setTool({ kind: 'relocate' });
  env2.tapWorld(17.5, 23.5);
  env2.tapWorld(12.5, 16.5);
  assert.deepEqual(plain(env2.park.entranceTile), { x: 12, y: 16, rotation: 1, width: 2 });
});

// 19. Legacy Android save compatibility
test('S4-19: Legacy Android save with entranceX/entranceY migrates cleanly to width:1, rotation:0', () => {
  const env = createSandbox();
  const { SaveCore } = env.Barkitect;

  const legacyAndroid = {
    activeParkId: 'meadow',
    cash: 2500,
    parks: [
      {
        parkId: 'meadow',
        entranceX: 16,
        entranceY: 23,
        ownedPlots: [{ px: 1, py: 1 }],
        structures: []
      }
    ]
  };
  const res = SaveCore.validateAndMigrateSavePayload(legacyAndroid);
  assert.equal(res.ok, true);
  const migratedData = res.data || (res.envelope && res.envelope.data);
  assert.deepEqual(plain(migratedData.parks.NEIGHBORHOOD_MEADOW.entranceTile), { x: 16, y: 23, rotation: 0, width: 1 });
});

// 20. Portable export/import compatibility (new 2-tile and legacy 1-tile)
test('S4-20: Portable export/import preserves both 2-tile and legacy 1-tile entrance gates', () => {
  const env = createSandbox();
  const { SaveCore } = env.Barkitect;

  // Export & import a 2-tile rotated gate via canonical envelope
  env.park.entranceTile = { x: 23, y: 15, rotation: 3, width: 2 };
  const envelope2 = SaveCore.createCanonicalEnvelope(env.state, 5);
  const imported2 = SaveCore.validateAndMigrateSavePayload(JSON.stringify(envelope2));
  assert.equal(imported2.ok, true);
  const d2 = imported2.data || (imported2.envelope && imported2.envelope.data);
  assert.deepEqual(plain(d2.parks.NEIGHBORHOOD_MEADOW.entranceTile), { x: 23, y: 15, rotation: 3, width: 2 });

  // Import a legacy portable JSON lacking rotation/width
  const legacyPortable = plain(envelope2);
  const legParks = legacyPortable.data ? legacyPortable.data.parks : legacyPortable.parks;
  legParks.NEIGHBORHOOD_MEADOW.entranceTile = { x: 19, y: 23 };
  const imported1 = SaveCore.validateAndMigrateSavePayload(JSON.stringify(legacyPortable));
  assert.equal(imported1.ok, true);
  const d1 = imported1.data || (imported1.envelope && imported1.envelope.data);
  assert.deepEqual(plain(d1.parks.NEIGHBORHOOD_MEADOW.entranceTile), { x: 19, y: 23, rotation: 0, width: 1 });
});

// 21. Malformed rotation/width handling, out-of-bounds/unowned second tile, invalid relocation immutability & walkable spawning
test('S4-21: Malformed rotation/width sanitize safely, out-of-bounds/unowned second tiles reject without mutating state, and visitors spawn on walkable tiles', () => {
  const env = createSandbox();
  const { SaveCore } = env.Barkitect;
  const { qa, park } = env;
  const { ParkNav, CATALOG } = qa;

  // Malformed rotation & width fields in imported saves normalize safely without throwing or auto-expanding
  const baseEnv = SaveCore.createCanonicalEnvelope(env.state, 5);
  const badCases = [
    { input: { x: 17, y: 23, rotation: 99, width: 3 }, expected: { x: 17, y: 23, rotation: 3, width: 1 } },
    { input: { x: 17, y: 23, rotation: -3, width: 0 }, expected: { x: 17, y: 23, rotation: 1, width: 1 } },
    { input: { x: 17, y: 23, rotation: 'bad', width: '2' }, expected: { x: 17, y: 23, rotation: 0, width: 1 } },
    { input: { x: 35, y: 23, rotation: 0, width: 2 }, expected: { x: 34, y: 23, rotation: 0, width: 2 } },
    { input: { x: 23, y: 35, rotation: 3, width: 2 }, expected: { x: 23, y: 34, rotation: 3, width: 2 } }
  ];
  for (const tc of badCases) {
    const payload = plain(baseEnv);
    const parksObj = payload.data ? payload.data.parks : payload.parks;
    parksObj.NEIGHBORHOOD_MEADOW.entranceTile = tc.input;
    const res = SaveCore.validateAndMigrateSavePayload(JSON.stringify(payload));
    assert.equal(res.ok, true, `Expected malformed entrance payload ${JSON.stringify(tc.input)} to sanitize cleanly`);
    const outData = res.data || (res.envelope && res.envelope.data);
    assert.deepEqual(plain(outData.parks.NEIGHBORHOOD_MEADOW.entranceTile), tc.expected);
  }

  // Unowned second tile (e.g. x=23, y=23 rot=0 width=2 -> tile 1 at x=24 is unowned) rejected
  const unownedSecond = ParkNav.validateEntrancePlacement(park, CATALOG, 23, 23, 0, 2);
  assert.equal(unownedSecond.valid, false);
  assert.equal(unownedSecond.reason, 'outside_bounds');

  // Out-of-bounds world edge second tile (x=35, y=23 rot=0 width=2 -> tile 1 at x=36 out of world) rejected
  const oobSecond = ParkNav.validateEntrancePlacement(park, CATALOG, 35, 23, 0, 2);
  assert.equal(oobSecond.valid, false);
  assert.equal(oobSecond.reason, 'outside_bounds');

  // Invalid placement attempt leaves committed entranceTile completely unchanged
  const committedBefore = plain(park.entranceTile);
  qa.setTool({ kind: 'relocate' });
  env.tapWorld(committedBefore.x + 0.5, committedBefore.y + 0.5);
  env.tapWorld(18.5, 18.5); // Interior tile -> invalid
  assert.deepEqual(plain(park.entranceTile), committedBefore);
  qa.cancelMoveMode();
  assert.deepEqual(plain(park.entranceTile), committedBefore);

  // Visitor spawning on a rotated 2-tile entrance places visitors on valid walkable owned tiles
  park.structures = [];
  park.fences = {};
  park.entranceTile = { x: 12, y: 17, rotation: 1, width: 2 };
  qa.rebuildNav();
  const prevVisCount = park.visitors.length;
  qa.spawnVisitor(park, 1);
  assert.ok(park.visitors.length > prevVisCount, 'Expected visitor to spawn at rotated 2-tile entrance');
  const spawned = park.visitors[park.visitors.length - 1];
  assert.ok(Number.isFinite(spawned.fx) && Number.isFinite(spawned.fy), 'Expected finite visitor fx/fy');
  assert.ok(Number.isFinite(spawned.ownerFx) && Number.isFinite(spawned.ownerFy), 'Expected finite ownerFx/ownerFy');
  const spawnTx = Math.floor(spawned.fx);
  const spawnTy = Math.floor(spawned.fy);
  assert.equal(ParkNav.isTileOwned(park, spawnTx, spawnTy), true, `Spawned visitor at (${spawned.fx}, ${spawned.fy}) must be on an owned walkable tile`);
  assert.equal(ParkNav.isEntranceTile(park, spawnTx, spawnTy), true, `Spawned visitor tile (${spawnTx}, ${spawnTy}) must lie within the 2-tile entrance opening`);
});

