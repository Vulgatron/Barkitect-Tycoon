import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

function makeElement(id = '') {
  const attrs = new Map();
  const listeners = new Map();
  const classSet = new Set();
  const el = {
    id,
    tagName: 'DIV',
    style: { setProperty() {}, removeProperty() {} },
    dataset: {},
    value: '',
    textContent: '',
    innerHTML: '',
    disabled: false,
    hidden: false,
    className: '',
    width: 1280,
    height: 720,
    clientWidth: 1280,
    clientHeight: 720,
    classList: {
      add(...cls) { cls.forEach((c) => classSet.add(c)); },
      remove(...cls) { cls.forEach((c) => classSet.delete(c)); },
      toggle(c, force) {
        if (typeof force === 'boolean') {
          if (force) classSet.add(c);
          else classSet.delete(c);
          return force;
        }
        if (classSet.has(c)) { classSet.delete(c); return false; }
        classSet.add(c); return true;
      },
      contains(c) { return classSet.has(c); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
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
    click() {
      if (typeof el.onclick === 'function') el.onclick({ preventDefault() {}, stopPropagation() {} });
      for (const fn of (listeners.get('click') || [])) fn({ preventDefault() {}, stopPropagation() {} });
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    appendChild(child) { return child; },
    remove() {},
    focus() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }; },
    getContext() {
      return {
        save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
        quadraticCurveTo() {}, bezierCurveTo() {}, fill() {}, stroke() {}, clip() {},
        translate() {}, rotate() {}, scale() {}, setTransform() {}, setLineDash() {},
        fillText() {}, strokeText() {}, drawImage() {},
        measureText(t) { return { width: String(t || '').length * 7 }; },
        createLinearGradient() { return { addColorStop() {} }; },
        createRadialGradient() { return { addColorStop() {} }; }
      };
    }
  };
  return el;
}

function bootGame(opts = {}) {
  const html = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
  const elemMap = new Map();
  const idRe = /\bid="([^"]+)"/g;
  let m;
  while ((m = idRe.exec(html)) !== null) {
    if (!elemMap.has(m[1])) elemMap.set(m[1], makeElement(m[1]));
  }
  const storage = new Map();
  if (opts.savedJson) {
    storage.set('barkitect_tycoon_pwa_v1', typeof opts.savedJson === 'string' ? opts.savedJson : JSON.stringify(opts.savedJson));
  }

  const doc = {
    body: makeElement('body'),
    documentElement: makeElement('html'),
    visibilityState: 'visible',
    hidden: false,
    getElementById(id) {
      if (!elemMap.has(id)) elemMap.set(id, makeElement(id));
      return elemMap.get(id);
    },
    querySelector(sel) {
      const mId = /^#([A-Za-z0-9_-]+)$/.exec(sel || '');
      if (mId) return doc.getElementById(mId[1]);
      return null;
    },
    querySelectorAll() { return []; },
    createElement(tag) {
      const el = makeElement('');
      el.tagName = String(tag || 'div').toUpperCase();
      return el;
    },
    addEventListener() {},
    removeEventListener() {}
  };

  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Promise,
    Float32Array,
    Uint16Array,
    Uint32Array,
    Int32Array,
    RegExp,
    Error,
    TypeError,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    document: doc,
    navigator: { userAgent: 'node-test', vibrate() {} },
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(k, String(v)); },
      removeItem(k) { storage.delete(k); },
      clear() { storage.clear(); }
    },
    location: { href: 'http://localhost/', search: '', hash: '', protocol: 'http:' },
    innerWidth: 1280,
    innerHeight: 720,
    scrollTo() {},
    visualViewport: { width: 1280, height: 720, addEventListener() {} },
    screen: { orientation: { addEventListener() {} } },
    devicePixelRatio: 1,
    performance: { now: () => Date.now() },
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    setTimeout(fn) { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    addEventListener() {},
    removeEventListener() {},
    matchMedia() { return { matches: false, addEventListener() {}, removeEventListener() {} }; },
    AudioContext: undefined,
    webkitAudioContext: undefined,
    URL: { createObjectURL() { return 'blob:test'; }, revokeObjectURL() {} },
    Blob: class {},
    Image: class {}
  };
  const winListeners = new Map();
  sandbox.addEventListener = (ev, fn) => {
    if (!winListeners.has(ev)) winListeners.set(ev, []);
    winListeners.get(ev).push(fn);
  };
  sandbox.removeEventListener = () => {};
  doc.addEventListener = (ev, fn) => {
    if (!winListeners.has(ev)) winListeners.set(ev, []);
    winListeners.get(ev).push(fn);
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.__BARKITECT_QA_HOOKS__ = true;

  const ctx = vm.createContext(sandbox);
  for (const file of ['nav.js', 'save_system.js', 'staff_system.js', 'rotation_controller.js', 'render.js']) {
    const code = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8');
    vm.runInContext(code, ctx, { filename: file });
  }
  const gameRaw = fs.readFileSync(path.join(DOCS_DIR, 'game.js'), 'utf8');
  const gameInjected = gameRaw.replace(
    /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
    `
  B.__QA__ = {
    getState: () => state,
    getNavCache: () => navCache,
    activePark,
    CATALOG,
    rotationController,
    setTool,
    handleCanvasTap,
    enterRotateMode,
    stepRotateMode,
    confirmRotateMode,
    cancelRotateMode,
    rebuildNav,
    renderInspector,
    evaluateStructurePlacement,
    saveState
  };
  window.addEventListener('DOMContentLoaded', start);
})();`
  );
  vm.runInContext(gameInjected, ctx, { filename: 'game.js' });
  for (const fn of (winListeners.get('DOMContentLoaded') || [])) {
    fn({ target: doc, preventDefault() {} });
  }

  const qa = sandbox.Barkitect.__QA__;
  const state = qa.getState();
  const park = qa.activePark();

  if (opts.skipTutorial !== false) {
    state.tutorialStep = 12;
    state.tutorialIntroConfirmed = true;
    state.simSpeed = 1;
    state.cash = typeof opts.cash === 'number' ? opts.cash : 5000;
  }
  if (Array.isArray(opts.initialStructures)) {
    park.structures = opts.initialStructures.map((s) => ({
      id: s.id || `st_${Math.random().toString(36).slice(2, 7)}`,
      type: s.type,
      x: s.x,
      y: s.y,
      rotation: s.rotation || 0,
      tier: s.tier || 1,
      condition: typeof s.condition === 'number' ? s.condition : 100,
      isBroken: !!s.isBroken,
      price: s.price || 0,
      assignedAttendantId: null,
      usesToday: s.usesToday || 0,
      revToday: s.revToday || 0,
      totalUses: s.totalUses || 0,
      totalRevenue: s.totalRevenue || 0
    }));
  }
  if (opts.initialFences) {
    park.fences = { ...opts.initialFences };
  }
  if (opts.initialPaths) {
    park.pathTiles = { ...park.pathTiles, ...opts.initialPaths };
  }
  qa.rebuildNav();

  function placeTile(tx, ty) {
    const pt = sandbox.Barkitect.IsoMath.worldToScreen(tx + 0.5, ty + 0.5, 0, qa.activePark().camera, 1280, 720);
    qa.handleCanvasTap(pt.x, pt.y, 1280, 720);
  }
  qa.placeTile = placeTile;

  return {
    sandbox,
    doc,
    storage,
    qa,
    B: sandbox.Barkitect,
    state: () => qa.getState(),
    park: () => qa.activePark(),
    catalog: sandbox.Barkitect.__QA__.CATALOG
  };
}

test('AF1. AGILITY_RAMP equipment is 1x3 inside its 2x3 waiting-area footprint, gameplay stats preserved, and non-ride footprints unchanged', () => {
  const g = bootGame();
  const S = g.catalog.STRUCTURES;
  const ramp = S.AGILITY_RAMP;

  assert.equal(ramp.w, 2, 'AGILITY_RAMP combined width (1 equip + 1 waiting strip) must be 2');
  assert.equal(ramp.h, 3, 'AGILITY_RAMP combined height must be 3');
  assert.equal(ramp.waitingArea.equipW, 1, 'AGILITY_RAMP equipment width must remain 1');
  assert.equal(ramp.waitingArea.equipH, 3, 'AGILITY_RAMP equipment height must remain 3');
  assert.equal(ramp.cost, 220, 'Cost must remain $220');
  assert.equal(ramp.upkeep, 8, 'Upkeep must remain $8');
  assert.equal(ramp.cap, 3, 'Capacity must remain 3');
  assert.equal(ramp.minStars, 0, 'minStars must remain 0');
  assert.equal(ramp.isPlay, true, 'isPlay must remain true');
  assert.equal(ramp.isPaidRide, false);
  assert.equal(ramp.requiresAttendant, false);

  // Verify every non-ride building footprint is strictly untouched, and all rides have +1 waiting strip
  const expectedOthers = {
    WATER_BOWL: [1, 1],
    BENCH: [1, 1],
    WASTE_STATION: [1, 1],
    TREAT_STAND: [1, 1],
    COFFEE_CART: [2, 1],
    DOG_WASH: [2, 1],
    WEAVE_POLES: [2, 2],
    BALL_LAUNCHER: [1, 2],
    SPLASH_PAD: [2, 3],
    PUPPY_SLIDE: [3, 3],
    BARK_CAROUSEL: [3, 4],
    SPLASH_FLUME: [3, 3],
    PAW_COASTER: [4, 4]
  };
  for (const [type, [ew, eh]] of Object.entries(expectedOthers)) {
    assert.equal(S[type].w, ew, `${type}.w must be ${ew}`);
    assert.equal(S[type].h, eh, `${type}.h must be ${eh}`);
  }
});

test('AF2. Placement, tile occupancy, picking bounds, and inspector dimensions in both 2x3 (1x3 equip) and 3x2 (3x1 equip) orientations', () => {
  const g = bootGame();
  const { ParkNav } = g.B;

  // Verify combined structSize and equipment box across all 4 rotations
  assert.deepEqual({ ...ParkNav.structSize({ type: 'AGILITY_RAMP', rotation: 0 }, g.catalog) }, { w: 2, h: 3 });
  assert.deepEqual({ ...ParkNav.structSize({ type: 'AGILITY_RAMP', rotation: 1 }, g.catalog) }, { w: 3, h: 2 });
  assert.deepEqual({ ...ParkNav.structSize({ type: 'AGILITY_RAMP', rotation: 2 }, g.catalog) }, { w: 2, h: 3 });
  assert.deepEqual({ ...ParkNav.structSize({ type: 'AGILITY_RAMP', rotation: 3 }, g.catalog) }, { w: 3, h: 2 });

  // Place 2x3 (rot=0) at (14, 15) -> equip=(14,15..17), waiting=(15,15..17)
  const cashBefore = g.state().cash;
  g.state().itemRotation = 0;
  g.qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  g.qa.placeTile(14, 15);
  assert.equal(g.park().structures.length, 1);
  assert.equal(g.state().cash, cashBefore - 220);

  const sVert = g.park().structures[0];
  assert.equal(sVert.rotation, 0);
  const layV = ParkNav.getWaitingAreaLayout(sVert, g.catalog);
  assert.deepEqual({ ...layV.equipBox }, { x: 14, y: 15, w: 1, h: 3 });
  assert.deepEqual({ ...layV.waitBox }, { x: 15, y: 15, w: 1, h: 3 });
  let nav = g.qa.getNavCache();
  assert.ok(nav.occupied.has('14,15') && nav.occupied.has('14,16') && nav.occupied.has('14,17'), 'All 3 vertical equipment tiles occupied');
  assert.ok(nav.occupied.has('15,15') && nav.occupied.has('15,16') && nav.occupied.has('15,17'), 'All 3 waiting strip tiles occupied');
  assert.equal(nav.isWalkable(14, 15), false, 'Equipment tile must block walking');
  assert.equal(nav.isWalkable(15, 15), true, 'Waiting strip tile must be walkable');
  assert.equal(nav.occupied.has('16,15'), false, '3rd X column must NOT be occupied');
  assert.equal(nav.occupied.has('14,18'), false, '4th Y tile must NOT be occupied');
  // Every occupied tile maps to this structure for inspect/move/bulldoze picking
  assert.equal(nav.structByTile.get('14,15').id, sVert.id);
  assert.equal(nav.structByTile.get('15,16').id, sVert.id);
  assert.equal(nav.structByTile.get('14,17').id, sVert.id);

  // Place 3x2 (rot=1) at (17, 15) -> equip=(17..19,15), waiting=(17..19,16)
  g.state().itemRotation = 1;
  g.qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  g.qa.placeTile(17, 15);
  assert.equal(g.park().structures.length, 2);
  const sHoriz = g.park().structures[1];
  assert.equal(sHoriz.rotation, 1);
  const layH = ParkNav.getWaitingAreaLayout(sHoriz, g.catalog);
  assert.deepEqual({ ...layH.equipBox }, { x: 17, y: 15, w: 3, h: 1 });
  assert.deepEqual({ ...layH.waitBox }, { x: 17, y: 16, w: 3, h: 1 });

  nav = g.qa.getNavCache();
  assert.ok(nav.occupied.has('17,15') && nav.occupied.has('18,15') && nav.occupied.has('19,15'), 'All 3 horizontal equipment tiles occupied');
  assert.ok(nav.occupied.has('17,16') && nav.occupied.has('18,16') && nav.occupied.has('19,16'), 'All 3 horizontal waiting tiles occupied');
  assert.equal(nav.occupied.has('20,15'), false, '4th X tile must NOT be occupied');
  assert.equal(nav.structByTile.get('17,15').id, sHoriz.id);
  assert.equal(nav.structByTile.get('18,16').id, sHoriz.id);
  assert.equal(nav.structByTile.get('19,15').id, sHoriz.id);

  // Inspector shows live rotated combined footprint (2x3 vs 3x2)
  g.state().inspector = { kind: 'structure', id: sVert.id };
  g.qa.renderInspector();
  assert.ok(g.doc.getElementById('insp-subtitle').textContent.startsWith('2×3'), 'Vertical A-frame inspector must show 2×3');

  g.state().inspector = { kind: 'structure', id: sHoriz.id };
  g.qa.renderInspector();
  assert.ok(g.doc.getElementById('insp-subtitle').textContent.startsWith('3×2'), 'Horizontal A-frame inspector must show 3×2');
});

test('AF3. Placement validation, 3rd-tile collision, boundary checks, and fence seam blocking in both orientations', () => {
  // Owned plot is (12..23, 12..23); entrance at (17, 23)
  const g = bootGame({
    initialStructures: [
      { id: 'blocker', type: 'WATER_BOWL', x: 16, y: 18, rotation: 0 }
    ],
    initialFences: {
      '19,17,H': { x: 19, y: 17, horizontal: true, tier: 1, isGate: false },
      '15,14,V': { x: 15, y: 14, horizontal: false, tier: 1, isGate: false }
    }
  });
  const evalPlace = (tx, ty, rot, ignoreId = null) =>
    g.B.RotationController.evaluateStructurePlacement(g.park(), g.catalog, g.B.ParkNav, 'AGILITY_RAMP', tx, ty, rot, ignoreId);

  // 1. Overlap on 3rd tile in 2x3 (rot=0): (16,16) occupies (16..17, 16..18) hitting blocker at (16,18)
  assert.equal(evalPlace(16, 16, 0).valid, false);
  assert.equal(evalPlace(16, 16, 0).reason, 'overlap');
  // One tile higher (16,15) -> (16..17, 15..17) clears blocker
  assert.equal(evalPlace(16, 15, 0).valid, true);

  // 2. Overlap on 3rd tile in 3x2 (rot=1): (14,18) occupies (14..16, 18..19) hitting blocker at (16,18)
  assert.equal(evalPlace(14, 18, 1).valid, false);
  assert.equal(evalPlace(14, 18, 1).reason, 'overlap');
  // One tile left (13,18) -> (13..15, 18..19) clears blocker
  assert.equal(evalPlace(13, 18, 1).valid, true);

  // 3. Entrance overlap on 3rd tile: entrance is at (17,23)
  assert.equal(evalPlace(17, 21, 0).valid, false);
  assert.equal(evalPlace(17, 21, 0).reason, 'overlap');
  assert.equal(evalPlace(15, 22, 1).valid, false);
  assert.equal(evalPlace(15, 22, 1).reason, 'overlap');

  // 4. Plot boundary checks: owned Y is 12..23, X is 12..23
  assert.equal(evalPlace(13, 21, 0).valid, true, '2x3 at (13,21) occupies x=13..14, y=21..23 -> valid');
  assert.equal(evalPlace(13, 22, 0).valid, false, '2x3 at y=22 extends to y=24 -> outside_bounds');
  assert.equal(evalPlace(13, 22, 0).reason, 'outside_bounds');
  assert.equal(evalPlace(21, 13, 1).valid, true, '3x2 at (21,13) occupies x=21..23, y=13..14 -> valid');
  assert.equal(evalPlace(22, 13, 1).valid, false, '3x2 at x=22 extends to x=24 -> outside_bounds');
  assert.equal(evalPlace(22, 13, 1).reason, 'outside_bounds');

  // 5. Internal fence seam blocking on 2nd-to-3rd tile seam
  assert.equal(evalPlace(19, 15, 0).valid, false, '2x3 at (19,15..17) crosses 19,17,H');
  assert.equal(evalPlace(19, 15, 0).reason, 'fence_overlap');
  assert.equal(evalPlace(13, 14, 1).valid, false, '3x2 at (13..15,14..15) crosses 15,14,V');
  assert.equal(evalPlace(13, 14, 1).reason, 'fence_overlap');

  // 6. Reverse check: placing a fence across internal seams of a placed 2x3 A-Frame is blocked
  g.state().itemRotation = 0;
  g.qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  g.qa.placeTile(20, 18); // occupies (20..21, 18..20)
  const f1 = g.B.ParkNav.evaluateFenceEdgePlacement(g.park(), g.catalog, { x: 20, y: 19, horizontal: true }, false, 1);
  const f2 = g.B.ParkNav.evaluateFenceEdgePlacement(g.park(), g.catalog, { x: 20, y: 20, horizontal: true }, false, 1);
  const f3 = g.B.ParkNav.evaluateFenceEdgePlacement(g.park(), g.catalog, { x: 21, y: 18, horizontal: false }, false, 1);
  assert.equal(f1.valid, false, 'Internal seam 1-2 of A-Frame must block fence placement');
  assert.equal(f2.valid, false, 'Internal seam 2-3 of A-Frame must block fence placement');
  assert.equal(f3.valid, false, 'Internal seam between equip and waiting strip must block fence placement');
});

test('AF4. 90-degree in-place rotation toggles 2x3 <-> 3x2, blocks colliding/OOB rotations, and updates navCache cleanly', () => {
  const g = bootGame({
    initialStructures: [
      { id: 'r_open', type: 'AGILITY_RAMP', x: 14, y: 14, rotation: 0 }, // 2x3: (14..15,14..16)
      { id: 'r_edge', type: 'AGILITY_RAMP', x: 22, y: 15, rotation: 0 }, // 2x3 at x=22 (22..23): valid; 3x2 hits x=24 OOB
      { id: 'r_col', type: 'AGILITY_RAMP', x: 18, y: 14, rotation: 0 },
      { id: 'b_near', type: 'BENCH', x: 20, y: 14, rotation: 0 } // blocks 3rd tile of r_col when rotated to 3x2
    ]
  });

  // 1. Open A-Frame rotates 0 (2x3) -> 1 (3x2) cleanly
  g.qa.enterRotateMode('r_open', 'inspect');
  const s1 = g.qa.rotationController.step(1);
  assert.equal(s1.valid, true);
  assert.equal(g.qa.confirmRotateMode(), true);
  let nav = g.qa.getNavCache();
  assert.ok(nav.occupied.has('14,14') && nav.occupied.has('15,14') && nav.occupied.has('16,14'), '3x2 equipment row occupied after rotation');
  assert.ok(nav.occupied.has('14,15') && nav.occupied.has('15,15') && nav.occupied.has('16,15'), '3x2 waiting row occupied after rotation');
  assert.equal(nav.occupied.has('14,16'), false, 'Old vertical tile 3 released');
  assert.equal(nav.occupied.has('15,16'), false, 'Old vertical waiting tile 3 released');

  // 2. Boundary-adjacent 2x3 at x=22 blocks rotating 90 deg into 3x2 (extends to x=24)
  g.qa.enterRotateMode('r_edge', 'inspect');
  const edgeStep = g.qa.rotationController.step(1);
  assert.equal(edgeStep.valid, false);
  assert.equal(edgeStep.reason, 'outside_bounds');
  assert.equal(g.qa.rotationController.confirm().confirmed, false);
  g.qa.rotationController.cancel();
  assert.equal(g.park().structures.find((s) => s.id === 'r_edge').rotation, 0);

  // 3. Neighbor on 3rd rotated tile (20,14) blocks rotating r_col to 3x2
  g.qa.enterRotateMode('r_col', 'inspect');
  const colStep = g.qa.rotationController.step(1);
  assert.equal(colStep.valid, false);
  assert.equal(colStep.reason, 'overlap');
  assert.equal(g.qa.rotationController.confirm().confirmed, false);
  g.qa.rotationController.cancel();
});

test('AF5. Path access, built-in waiting-strip interaction tiles, and queue anchors work in both 2x3 and 3x2', () => {
  const g = bootGame({
    initialStructures: [
      { id: 'r_vert', type: 'AGILITY_RAMP', x: 14, y: 15, rotation: 0 }, // 2x3: equip (14,15..17), wait (15,15..17)
      { id: 'r_horiz', type: 'AGILITY_RAMP', x: 18, y: 15, rotation: 1 } // 3x2: equip (18..20,15), wait (18..20,16)
    ],
    initialPaths: {
      '15,15': 1,
      '20,16': 1
    }
  });
  const nav = g.qa.getNavCache();

  // Built-in 3-tile waiting strip serves as direct walkable interaction tiles
  const vertTiles = nav.interactionTilesByStruct.get('r_vert');
  assert.equal(vertTiles.length, 3, '2x3 A-Frame must have 3 reachable waiting-strip tiles');
  assert.equal(nav.blockedStructureIds.has('r_vert'), false);

  const horizTiles = nav.interactionTilesByStruct.get('r_horiz');
  assert.equal(horizTiles.length, 3, '3x2 A-Frame must have 3 reachable waiting-strip tiles');
  assert.equal(nav.blockedStructureIds.has('r_horiz'), false);

  // Queue slot 0 selects entryTile of waiting strip in BOTH orientations while leaving exitTile clear
  const qVert = g.B.ParkNav.computeQueueSlots(nav, g.park(), g.park().structures[0], g.catalog, 4);
  assert.ok(qVert.length > 0);
  assert.equal(qVert[0].tileX, 15);
  assert.equal(qVert[0].tileY, 15, '2x3 A-Frame queue anchor starts at waiting-strip entryTile (15,15)');
  assert.equal(qVert[0].inWaitingArea, true);

  const qHoriz = g.B.ParkNav.computeQueueSlots(nav, g.park(), g.park().structures[1], g.catalog, 4);
  assert.ok(qHoriz.length > 0);
  assert.equal(qHoriz[0].tileX, 20);
  assert.equal(qHoriz[0].tileY, 16, '3x2 A-Frame queue anchor starts at waiting-strip entryTile (20,16)');
  assert.equal(qHoriz[0].inWaitingArea, true);
});

test('AF6. 3D geometry bounds and 2D multi-tile placement preview accurately cover all 3 occupied tiles in all 4 rotations', () => {
  // Inspect 3D emitted box/cylinder/capsule/cone/swept-tube centers directly via addStructure3D
  const sandbox = {
    console, Math, Float32Array, Uint16Array, Uint32Array, Object, Array, Set, Map,
    document: { createElement() { return { getContext() { return null; } }; } }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DOCS_DIR, 'nav.js'), 'utf8'), ctx, { filename: 'nav.js' });
  vm.runInContext(fs.readFileSync(path.join(DOCS_DIR, 'render3d.js'), 'utf8'), ctx, { filename: 'render3d.js' });

  const def = { type: 'AGILITY_RAMP', w: 1, h: 3, swatch: '#d97706' };

  for (const rot of [0, 1, 2, 3]) {
    const min = { x: Infinity, y: Infinity, z: Infinity };
    const max = { x: -Infinity, y: -Infinity, z: -Infinity };
    const trackPt = (x, y, z) => {
      if (x < min.x) min.x = x;
      if (y < min.y) min.y = y;
      if (z < min.z) min.z = z;
      if (x > max.x) max.x = x;
      if (y > max.y) max.y = y;
      if (z > max.z) max.z = z;
    };
    const fakeBatch = {
      addBox(x, y, z, sx, sy, sz) {
        trackPt(x - sx * 0.5, y - sy * 0.5, z);
        trackPt(x + sx * 0.5, y + sy * 0.5, z + sz);
      },
      addCylinder(x, y, z, rb, rt, h) {
        const r = Math.max(rb, rt);
        trackPt(x - r, y - r, z);
        trackPt(x + r, y + r, z + h);
      },
      addCone(x, y, z, r, h) {
        trackPt(x - r, y - r, z);
        trackPt(x + r, y + r, z + h);
      },
      addCapsule(x0, y0, z0, x1, y1, z1, r0, r1) {
        const r = Math.max(r0, r1);
        trackPt(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.min(z0, z1));
        trackPt(Math.max(x0, x1) + r, Math.max(y0, y1) + r, Math.max(z0, z1));
      },
      addSweptTube(fn, segs) {
        for (let i = 0; i <= segs; i++) {
          const [x, y, z] = fn(i / segs);
          trackPt(x, y, z);
        }
      },
      addCastShadow() {}
    };

    const s = { id: `r_${rot}`, type: 'AGILITY_RAMP', x: 10, y: 12, rotation: rot, tier: 1 };
    const renderer = Object.create(sandbox.Barkitect.ParkWebGLRenderer.prototype);
    renderer.useThree = false;
    renderer.addStructure3D(fakeBatch, fakeBatch, s, def, 0.5, [], 1);

    const expectedW = rot % 2 === 0 ? 1 : 3;
    const expectedH = rot % 2 === 0 ? 3 : 1;
    // Geometry must fill the 3-tile span (>2.7 tiles long) and NEVER spill outside [x0, x0+w] x [y0, y0+h]
    assert.ok(min.x >= 10 - 0.01 && max.x <= 10 + expectedW + 0.01, `rot=${rot} X bounds [${min.x.toFixed(2)}, ${max.x.toFixed(2)}] must fit inside [10, ${10 + expectedW}]`);
    assert.ok(min.y >= 12 - 0.01 && max.y <= 12 + expectedH + 0.01, `rot=${rot} Y bounds [${min.y.toFixed(2)}, ${max.y.toFixed(2)}] must fit inside [12, ${12 + expectedH}]`);
    assert.ok((max.x - min.x) > expectedW - 0.2, `rot=${rot} X span ${(max.x - min.x).toFixed(2)} must be proportionate to ${expectedW}`);
    assert.ok((max.y - min.y) > expectedH - 0.2, `rot=${rot} Y span ${(max.y - min.y).toFixed(2)} must be proportionate to ${expectedH}`);
    assert.ok(max.z > 1.0, `rot=${rot} peaked A-frame apex height ${max.z.toFixed(2)} should exceed 1.0`);
  }

  // Verify placement preview draws per-tile subdivision lines in render.js
  const renderSrc = fs.readFileSync(path.join(DOCS_DIR, 'render.js'), 'utf8');
  assert.ok(renderSrc.includes('for (let dx = 1; dx < w; dx++)') && renderSrc.includes('for (let dy = 1; dy < h; dy++)'),
    'drawPlacementFootprint must subdivide multi-tile previews so all 3 occupied tiles are visibly delineated');
});

test('AF7. Saving and reloading preserves both 1x3 and 3x1 A-Frame buildings verbatim without mutation', () => {
  const g1 = bootGame();
  // Place vertical 1x3 (rot=0) at (14,14) and horizontal 3x1 (rot=1) at (18,16)
  g1.state().itemRotation = 0;
  g1.qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  g1.qa.placeTile(14, 14);
  g1.state().itemRotation = 1;
  g1.qa.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  g1.qa.placeTile(18, 16);
  g1.park().structures[0].tier = 3;
  g1.park().structures[1].tier = 2;

  const saveRes = g1.qa.saveState(true, { force: true });
  assert.equal(saveRes.ok, true);
  const rawSaved = g1.storage.get('barkitect_tycoon_pwa_v1');
  assert.ok(rawSaved);
  const parsed = JSON.parse(rawSaved);
  assert.equal(parsed.data.aframeFootprintVersion, 2);

  // Reboot from saved JSON
  const g2 = bootGame({ savedJson: rawSaved, skipTutorial: false });
  const structs = g2.park().structures;
  assert.equal(structs.length, 2);
  const s0 = structs.find((s) => s.x === 14 && s.y === 14);
  const s1 = structs.find((s) => s.x === 18 && s.y === 16);
  assert.ok(s0 && s0.rotation === 0 && s0.tier === 3, '1x3 A-Frame (rot=0) must reload at exact (14,14,rot=0)');
  assert.ok(s1 && s1.rotation === 1 && s1.tier === 2, '3x1 A-Frame (rot=1) must reload at exact (18,16,rot=1)');

  const nav2 = g2.qa.getNavCache();
  assert.ok(nav2.occupied.has('14,14') && nav2.occupied.has('14,15') && nav2.occupied.has('14,16'));
  assert.ok(nav2.occupied.has('18,16') && nav2.occupied.has('19,16') && nav2.occupied.has('20,16'));
});

test('AF8. Legacy pre-1x3 saves migrate existing A-Frames preserving visual axis, auto-shifting conflicts, and staying idempotent', () => {
  // Construct a pre-update v2 save (NO aframeFootprintVersion) containing:
  // 1. Legacy horizontal 2x1 at (14,14, rot=0) in open space -> stays horizontal as 3x1 (rot=1) at (14,14)
  // 2. Legacy horizontal 2x1 at (22,18, rot=0) on right edge (occupied 22,23) -> expands to 3x1, shifts back 1 tile to (21,18, rot=1) so it fits 21,22,23!
  // 3. Legacy vertical 1x2 at (16,22, rot=1) on bottom edge (occupied 16,22 & 16,23) -> expands to 1x3 (rot=2), shifts up 1 tile to (16,21, rot=2) so it fits 21,22,23!
  // 4. Legacy horizontal 2x1 at (14,20, rot=0) blocked on tile 3 by a BENCH at (16,20) -> shifts left to (13,20, rot=1) cleanly!
  const legacyEnvelope = {
    format: 'barkitect-tycoon-save',
    schemaVersion: 2,
    app: 'Barkitect Tycoon',
    saveSeq: 7,
    savedAt: '2026-06-01T12:00:00.000Z',
    data: {
      cash: 2400,
      dayNumber: 5,
      dayProgress: 0.4,
      simSpeed: 1,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      tutorialStep: 12,
      tutorialV2: true,
      tutorialIntroConfirmed: true,
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          unlocked: true,
          admissionFee: 8,
          rating: 2.4,
          entranceTile: { x: 17, y: 23 },
          ownedPlots: [{ px: 1, py: 1 }],
          pathTiles: { '17,22': 1, '17,21': 1 },
          fences: {},
          paddocks: [],
          structures: [
            { id: 'leg_open_h', type: 'AGILITY_RAMP', x: 14, y: 14, rotation: 0, tier: 2, condition: 90, totalUses: 44 },
            { id: 'leg_edge_h', type: 'AGILITY_RAMP', x: 22, y: 18, rotation: 0, tier: 3, condition: 82, totalUses: 19 },
            { id: 'leg_edge_v', type: 'AGILITY_RAMP', x: 16, y: 22, rotation: 1, tier: 1, condition: 100, totalUses: 8 },
            { id: 'leg_neigh_h', type: 'AGILITY_RAMP', x: 14, y: 20, rotation: 0, tier: 2, condition: 95, totalUses: 12 },
            { id: 'bench_block', type: 'BENCH', x: 16, y: 20, rotation: 0, tier: 1, condition: 100 }
          ],
          staff: [],
          visitors: []
        }
      }
    }
  };

  const g = bootGame({ savedJson: legacyEnvelope, skipTutorial: false });
  const structs = g.park().structures;
  assert.equal(structs.length, 5, 'All 5 structures must survive legacy migration');

  const openH = structs.find((s) => s.id === 'leg_open_h');
  assert.equal(openH.x, 14);
  assert.equal(openH.y, 14);
  assert.equal(openH.rotation, 1, 'Legacy rot=0 (horizontal) must become rot=1 (3x1 horizontal)');
  assert.equal(openH.tier, 2);
  assert.equal(openH.totalUses, 44);

  const edgeH = structs.find((s) => s.id === 'leg_edge_h');
  assert.equal(edgeH.x, 21, 'Right-edge legacy A-Frame must shift 1 tile left to fit 21,22,23');
  assert.equal(edgeH.y, 18);
  assert.equal(edgeH.rotation, 1);

  const edgeV = structs.find((s) => s.id === 'leg_edge_v');
  // Entrance is at (17,23); 2x3 vertical A-Frame at (16,21) would touch (17,23), so migration cleanly shifts it off the entrance!
  assert.equal(edgeV.rotation, 2, 'Legacy rot=1 (vertical) must become rot=2 (vertical 2x3 with waiting strip)');
  assert.ok(edgeV.x >= 12 && edgeV.y >= 12 && edgeV.y + 3 <= 24, 'Migrated vertical A-Frame stays strictly inside owned bounds');

  const neighH = structs.find((s) => s.id === 'leg_neigh_h');
  assert.equal(neighH.x, 13, 'Neighbor-blocked legacy A-Frame must shift 1 tile left to clear bench at (16,20)');
  assert.equal(neighH.y, 20);
  assert.equal(neighH.rotation, 1);

  // Verify zero overlaps and all structures strictly valid inside owned bounds!
  for (const s of structs) {
    const check = g.B.RotationController.evaluateStructurePlacement(
      g.park(), g.catalog, g.B.ParkNav, s.type, s.x, s.y, s.rotation, s.id
    );
    assert.equal(check.valid, true, `Migrated structure ${s.id} at (${s.x},${s.y},rot=${s.rotation}) must be 100% valid (got ${check.reason})`);
  }

  // Re-save and reload: must be strictly idempotent (no second rotation or shift!)
  g.qa.saveState(true, { force: true });
  const resaved = g.storage.get('barkitect_tycoon_pwa_v1');
  const gReload = bootGame({ savedJson: resaved, skipTutorial: false });
  for (const prev of structs) {
    const next = gReload.park().structures.find((s) => s.id === prev.id);
    assert.equal(next.x, prev.x, `${prev.id}.x must remain stable after re-save/reload`);
    assert.equal(next.y, prev.y, `${prev.id}.y must remain stable after re-save/reload`);
    assert.equal(next.rotation, prev.rotation, `${prev.id}.rotation must remain stable after re-save/reload`);
  }
});
