import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

class FakeEl {
  constructor(id = '', tag = 'div') {
    this.id = id;
    this.tagName = tag.toUpperCase();
    this.children = [];
    this.listeners = new Map();
    this.dataset = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this._innerHTML = '';
    this.textContent = '';
    this.value = '';
    this.disabled = false;
    this.classList = {
      _set: new Set(),
      add(...cls) { cls.forEach((c) => this._set.add(c)); },
      remove(...cls) { cls.forEach((c) => this._set.delete(c)); },
      toggle(c, f) {
        if (typeof f === 'boolean') { f ? this._set.add(c) : this._set.delete(c); return f; }
        if (this._set.has(c)) { this._set.delete(c); return false; }
        this._set.add(c); return true;
      },
      contains(c) { return this._set.has(c); }
    };
  }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(html) {
    this._innerHTML = String(html || '');
    if (this._ownerDoc) {
      const idRe = /id="([^"]+)"/g;
      let m;
      while ((m = idRe.exec(this._innerHTML)) !== null) {
        this._ownerDoc._ensure(m[1]);
      }
    }
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener() {}
  dispatch(type, evt = {}) {
    (this.listeners.get(type) || []).forEach((fn) => fn(evt));
    if (type === 'click' && typeof this.onclick === 'function') this.onclick(evt);
  }
  click() { this.dispatch('click', { target: this, preventDefault() {}, stopPropagation() {} }); }
  appendChild(c) { this.children.push(c); return c; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; }
  setPointerCapture() {}
  releasePointerCapture() {}
  getContext() {
    return {
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
      arc() {}, ellipse() {}, roundRect() {}, rect() {}, fillText() {}, strokeText() {},
      createLinearGradient() { return { addColorStop() {} }; },
      setTransform() {}, scale() {}, translate() {}, rotate() {},
      measureText(t) { return { width: String(t || '').length * 7 }; }
    };
  }
}

function createFakeDocument() {
  const byId = new Map();
  const doc = {
    hidden: false,
    body: new FakeEl('body', 'body'),
    documentElement: new FakeEl('html', 'html'),
    _ensure(id) {
      if (!byId.has(id)) {
        const el = new FakeEl(id);
        el._ownerDoc = doc;
        byId.set(id, el);
      }
      return byId.get(id);
    },
    getElementById(id) { return this._ensure(id); },
    createElement(tag) { const el = new FakeEl('', tag); el._ownerDoc = doc; return el; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };
  for (const id of [
    'park-canvas', 'park-gl-canvas', 'park-sky-canvas',
    'hud-cash', 'hud-rating', 'hud-rating-fill', 'badge-guests', 'badge-day',
    'inspector-card', 'insp-title', 'insp-subtitle', 'insp-body', 'insp-close-btn',
    'toast-msg', 'dock-items', 'tool-banner', 'tool-banner-text',
    'modal-overlay', 'modal-title', 'modal-body', 'modal-close-btn',
    'tutorial-card', 'tutorial-step-label', 'tutorial-title', 'tutorial-desc',
    'btn-speed-pause', 'btn-speed-1', 'btn-speed-2', 'btn-speed-3'
  ]) doc._ensure(id);
  return doc;
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    get(k) { return map.get(k); }
  };
}

function bootGame(opts = {}) {
  const storage = createMemoryStorage(
    opts.savedJson
      ? { barkitect_tycoon_pwa_v1: typeof opts.savedJson === 'string' ? opts.savedJson : JSON.stringify(opts.savedJson) }
      : {}
  );
  const doc = createFakeDocument();
  const winListeners = new Map();
  let nextTimerId = 1;

  const sandbox = {
    console, Math, Date, JSON, Number, String, Boolean, Array, Object, Set, Map,
    Float32Array, Uint16Array, Uint32Array, Int32Array, Promise, Error, TypeError, RegExp,
    parseInt, parseFloat, isNaN, isFinite,
    document: doc,
    localStorage: storage,
    navigator: { vibrate() {} },
    innerWidth: 960,
    innerHeight: 540,
    devicePixelRatio: 1,
    performance: { now: () => 1000 },
    requestAnimationFrame: () => nextTimerId++,
    cancelAnimationFrame() {},
    setTimeout: () => nextTimerId++,
    clearTimeout() {},
    setInterval: () => nextTimerId++,
    clearInterval() {},
    AudioContext: undefined,
    webkitAudioContext: undefined,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    scrollTo() {},
    visualViewport: { width: 960, height: 540, addEventListener() {} },
    screen: { orientation: { lock: () => Promise.resolve(), addEventListener() {} } },
    BarkitectNative: undefined
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  for (const f of ['nav.js', 'save_system.js', 'staff_system.js', 'rotation_controller.js', 'render.js']) {
    vm.runInContext(fs.readFileSync(path.join(DOCS_DIR, f), 'utf8'), ctx, { filename: f });
  }

  let gameSrc = fs.readFileSync(path.join(DOCS_DIR, 'game.js'), 'utf8');
  const qaBridge = `
    B._waQA = {
      CATALOG,
      getState: () => state,
      activePark,
      getNavCache: () => navCache,
      rebuildNav,
      setTool,
      renderInspector,
      saveState,
      simulateTick,
      pickVisitorGoal,
      enterStructureNow,
      advanceStructureQueues,
      evaluateWaitingArea,
      upgradeWaitingArea,
      waitingAreaUpgradeCost,
      structureSellRefund,
      rotationController,
      placeTile: (tx, ty) => {
        const park = activePark();
        const p = IsoMath.worldToScreen(tx + 0.5, ty + 0.5, 0, park.camera, 960, 540);
        handleCanvasTap(p.x, p.y, 960, 540);
      },
      enterRotateMode,
      stepRotateMode,
      confirmRotateMode,
      cancelRotateMode
    };
  `;
  gameSrc = gameSrc.replace("window.addEventListener('DOMContentLoaded', start);", `${qaBridge}\n  window.addEventListener('DOMContentLoaded', start);`);
  vm.runInContext(gameSrc, ctx, { filename: 'game.js' });

  for (const fn of (winListeners.get('DOMContentLoaded') || [])) fn();

  const qa = sandbox.Barkitect._waQA;
  const st = qa.getState();
  if (opts.skipTutorial !== false && !opts.savedJson) {
    st.tutorialStep = 12;
    st.tutorialIntroConfirmed = true;
    st.tutorialAwaitingContinue = false;
    st.simSpeed = 1;
    st.cash = opts.cash ?? 25000;
    const park = qa.activePark();
    park.rating = opts.rating ?? 4.8;
    if (opts.extraPlots) {
      for (const p of opts.extraPlots) park.ownedPlots.push(p);
    }
    if (opts.initialStructures) {
      for (const s of opts.initialStructures) {
        park.structures.push({
          tier: 1,
          waitingTier: 1,
          condition: 100,
          isBroken: false,
          price: qa.CATALOG.STRUCTURES[s.type]?.defaultPrice || 0,
          assignedAttendantId: null,
          usesToday: 0,
          revToday: 0,
          totalUses: 0,
          totalRevenue: 0,
          ...s
        });
      }
    }
    if (opts.initialFences) Object.assign(park.fences, opts.initialFences);
    if (opts.initialPaths) Object.assign(park.pathTiles, opts.initialPaths);
    qa.rebuildNav();
  }

  return {
    B: sandbox.Barkitect,
    qa,
    doc,
    storage,
    catalog: qa.CATALOG,
    state: () => qa.getState(),
    park: () => qa.activePark()
  };
}

const ALL_8_RIDES = [
  { type: 'BALL_LAUNCHER', w: 1, h: 2, equipW: 1, equipH: 1, waitCount: 1 },
  { type: 'WEAVE_POLES', w: 2, h: 2, equipW: 2, equipH: 1, waitCount: 2 },
  { type: 'AGILITY_RAMP', w: 2, h: 3, equipW: 1, equipH: 3, waitCount: 3 },
  { type: 'SPLASH_PAD', w: 2, h: 3, equipW: 2, equipH: 2, waitCount: 2 },
  { type: 'PUPPY_SLIDE', w: 3, h: 3, equipW: 3, equipH: 2, waitCount: 3 },
  { type: 'SPLASH_FLUME', w: 3, h: 3, equipW: 3, equipH: 2, waitCount: 3 },
  { type: 'BARK_CAROUSEL', w: 3, h: 4, equipW: 3, equipH: 3, waitCount: 3 },
  { type: 'PAW_COASTER', w: 4, h: 4, equipW: 4, equipH: 3, waitCount: 4 }
];

const UNRELATED_BUILDINGS = [
  { type: 'WATER_BOWL', w: 1, h: 1 },
  { type: 'BENCH', w: 1, h: 1 },
  { type: 'WASTE_STATION', w: 1, h: 1 },
  { type: 'TREAT_STAND', w: 1, h: 1 },
  { type: 'COFFEE_CART', w: 2, h: 1 },
  { type: 'DOG_WASH', w: 2, h: 1 }
];

test('WA1. All 8 rides include built-in waiting areas with proportionate footprints; all 6 unrelated buildings are untouched', () => {
  const g = bootGame();
  const S = g.catalog.STRUCTURES;
  const { ParkNav } = g.B;

  for (const spec of ALL_8_RIDES) {
    const def = S[spec.type];
    assert.ok(def, `${spec.type} exists in catalog`);
    assert.equal(def.w, spec.w, `${spec.type}.w must be ${spec.w}`);
    assert.equal(def.h, spec.h, `${spec.type}.h must be ${spec.h}`);
    assert.ok(def.waitingArea, `${spec.type} must declare waitingArea config`);
    assert.equal(def.waitingArea.equipW, spec.equipW, `${spec.type} equipW must be ${spec.equipW}`);
    assert.equal(def.waitingArea.equipH, spec.equipH, `${spec.type} equipH must be ${spec.equipH}`);
    const layout = ParkNav.getWaitingAreaLayout({ id: 't', type: spec.type, x: 14, y: 14, rotation: 0 }, g.catalog);
    assert.ok(layout, `${spec.type} layout must resolve`);
    assert.equal(layout.waitTiles.length, spec.waitCount, `${spec.type} waiting strip tile count`);
    assert.equal(layout.equipTiles.length, spec.equipW * spec.equipH, `${spec.type} equipment tile count`);
    assert.equal(layout.equipTiles.length + layout.waitTiles.length, spec.w * spec.h, `${spec.type} equip + wait must partition full footprint`);
    assert.ok(layout.entryTile && layout.exitTile && layout.viewTile, `${spec.type} has entry/exit/view tiles`);
  }

  for (const nb of UNRELATED_BUILDINGS) {
    const def = S[nb.type];
    assert.equal(def.w, nb.w, `Unrelated ${nb.type}.w must remain ${nb.w}`);
    assert.equal(def.h, nb.h, `Unrelated ${nb.type}.h must remain ${nb.h}`);
    assert.equal(def.waitingArea, undefined, `Unrelated ${nb.type} must NOT have waitingArea`);
    assert.equal(ParkNav.getWaitingAreaLayout({ id: 'u', type: nb.type, x: 14, y: 14, rotation: 0 }, g.catalog), null);
  }
});

test('WA2. Every one of the 8 rides has an immediately usable, walkable waiting area on placement and detects fencing blockages', () => {
  for (const spec of ALL_8_RIDES) {
    const g = bootGame({ cash: 25000, rating: 4.8 });
    g.state().itemRotation = 0;
    g.qa.setTool({ kind: 'structure', type: spec.type });
    g.qa.placeTile(14, 14);
    assert.equal(g.park().structures.length, 1, `${spec.type} must place cleanly at (14,14)`);
    const s = g.park().structures[0];
    assert.equal(s.waitingTier, 1, `${spec.type} starts at waitingTier 1`);

    const nav = g.qa.getNavCache();
    const layout = g.B.ParkNav.getWaitingAreaLayout(s, g.catalog);
    assert.equal(nav.blockedStructureIds.has(s.id), false, `${spec.type} must be immediately reachable on placement`);
    assert.equal(nav.interactionTilesByStruct.get(s.id).length, spec.waitCount, `${spec.type} interaction tiles equal reachable waiting tiles`);

    // Equipment tiles block walking; waiting tiles are walkable AND still occupied/selectable!
    for (const et of layout.equipTiles) {
      const k = `${et.x},${et.y}`;
      assert.equal(nav.occupied.has(k), true, `${spec.type} equip tile ${k} occupied`);
      assert.equal(nav.isWalkable(et.x, et.y), false, `${spec.type} equip tile ${k} blocks walking`);
      assert.equal(nav.structByTile.get(k).id, s.id);
    }
    for (const wt of layout.waitTiles) {
      const k = `${wt.x},${wt.y}`;
      assert.equal(nav.occupied.has(k), true, `${spec.type} wait tile ${k} occupied (prevents overlap)`);
      assert.equal(nav.isWalkable(wt.x, wt.y), true, `${spec.type} wait tile ${k} is walkable`);
      assert.equal(nav.reachable.has(k), true, `${spec.type} wait tile ${k} is reachable from park entrance`);
      assert.equal(nav.structByTile.get(k).id, s.id, `${spec.type} clicking wait tile selects ride`);
    }

    // Queue slots fill built-in waiting strip first
    const slots = g.B.ParkNav.computeQueueSlots(nav, g.park(), s, g.catalog, 4);
    assert.ok(slots.length > 0 && slots[0].inWaitingArea, `${spec.type} slot 0 must be inside waiting strip`);
    assert.equal(slots[0].tileX, layout.entryTile.x);
    assert.equal(slots[0].tileY, layout.entryTile.y);
  }
});

test('WA3. All 4 rotations (0, 90, 180, 270) rotate equipment, waiting strip, IN/OUT, collision, and relocation atomically', () => {
  const g = bootGame({ cash: 25000, rating: 4.8 });
  const { ParkNav, RotationController } = g.B;

  for (const spec of ALL_8_RIDES) {
    const seenOutDirs = new Set();
    for (const rot of [0, 1, 2, 3]) {
      const fake = { id: `rot_${spec.type}_${rot}`, type: spec.type, x: 15, y: 15, rotation: rot };
      const sz = ParkNav.structSize(fake, g.catalog);
      const layout = ParkNav.getWaitingAreaLayout(fake, g.catalog);
      seenOutDirs.add(`${layout.outDir[0]},${layout.outDir[1]}`);

      const allKeys = new Set();
      for (const et of layout.equipTiles) {
        assert.ok(et.x >= 15 && et.x < 15 + sz.w && et.y >= 15 && et.y < 15 + sz.h, `${spec.type} rot=${rot} equip inside bounds`);
        allKeys.add(`${et.x},${et.y}`);
      }
      for (const wt of layout.waitTiles) {
        assert.ok(wt.x >= 15 && wt.x < 15 + sz.w && wt.y >= 15 && wt.y < 15 + sz.h, `${spec.type} rot=${rot} wait inside bounds`);
        assert.equal(allKeys.has(`${wt.x},${wt.y}`), false, `${spec.type} rot=${rot} equip and wait never overlap`);
        allKeys.add(`${wt.x},${wt.y}`);
      }
      assert.equal(allKeys.size, sz.w * sz.h, `${spec.type} rot=${rot} covers every tile of ${sz.w}x${sz.h}`);
    }
    assert.equal(seenOutDirs.size, 4, `${spec.type} waiting strip must face all 4 distinct cardinal directions across rotations`);
  }

  // Test live rotate + relocate + collision on waiting strip tiles
  g.state().itemRotation = 0;
  g.qa.setTool({ kind: 'structure', type: 'SPLASH_PAD' }); // 2x3: equip (14..15,14..15), wait (14..15,16)
  g.qa.placeTile(14, 14);
  const pad = g.park().structures[0];

  // Placing a Bench directly ON the waiting strip tile (14,16) must be REJECTED!
  const overlapWait = RotationController.evaluateStructurePlacement(g.park(), g.catalog, ParkNav, 'BENCH', 14, 16, 0);
  assert.equal(overlapWait.valid, false, 'Placing another building on top of a ride waiting strip must be rejected');
  assert.equal(overlapWait.reason, 'overlap');

  // Rotate Splash Pad 90° (2x3 -> 3x2): waiting strip rotates to west column (14,14..15), equip moves to (15..16,14..15)
  g.qa.enterRotateMode(pad.id, 'inspect');
  assert.equal(g.qa.stepRotateMode(1), true);
  assert.equal(g.qa.confirmRotateMode(), true);
  const rotLayout = ParkNav.getWaitingAreaLayout(pad, g.catalog);
  assert.deepEqual({ ...rotLayout.waitBox }, { x: 14, y: 14, w: 1, h: 2 });
  assert.deepEqual({ ...rotLayout.equipBox }, { x: 15, y: 14, w: 2, h: 2 });
  assert.equal(g.qa.getNavCache().occupied.has('14,16'), false, 'Old waiting strip tile released after rotation');

  // Relocate whole Splash Pad to (18, 17)
  g.qa.setTool({ kind: 'relocate', movingGate: false, structureId: pad.id });
  g.qa.placeTile(18, 17);
  assert.equal(pad.x, 18);
  assert.equal(pad.y, 17);
  const movedLayout = ParkNav.getWaitingAreaLayout(pad, g.catalog);
  assert.deepEqual({ ...movedLayout.waitBox }, { x: 18, y: 17, w: 1, h: 2 });
  assert.equal(g.qa.getNavCache().occupied.has('15,14'), false, 'Old tiles cleared after relocation');
});

test('WA4. 3D geometry bounds fit combined footprints across all 8 rides, 4 rotations & Tiers 1-3; render.js draws dual-zone previews', () => {
  const sandbox = {
    console, Math, Float32Array, Uint16Array, Uint32Array, Object, Array, Set, Map,
    document: { createElement() { return { getContext() { return null; } }; } }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(DOCS_DIR, 'nav.js'), 'utf8'), ctx, { filename: 'nav.js' });
  vm.runInContext(fs.readFileSync(path.join(DOCS_DIR, 'render3d.js'), 'utf8'), ctx, { filename: 'render3d.js' });

  const g = bootGame();
  const renderer = Object.create(sandbox.Barkitect.ParkWebGLRenderer.prototype);
  renderer.useThree = false;

  for (const spec of ALL_8_RIDES) {
    const def = g.catalog.STRUCTURES[spec.type];
    let primCountT1 = 0;
    let primCountT2 = 0;
    let primCountT3 = 0;

    for (const rot of [0, 1, 2, 3]) {
      for (const wt of [1, 2, 3]) {
        const min = { x: Infinity, y: Infinity, z: Infinity };
        const max = { x: -Infinity, y: -Infinity, z: -Infinity };
        let prims = 0;
        const track = (x, y, z) => {
          if (x < min.x) min.x = x;
          if (y < min.y) min.y = y;
          if (z < min.z) min.z = z;
          if (x > max.x) max.x = x;
          if (y > max.y) max.y = y;
          if (z > max.z) max.z = z;
        };
        const fakeBatch = {
          addBox(x, y, z, sx, sy, sz) { prims++; track(x - sx * 0.5, y - sy * 0.5, z); track(x + sx * 0.5, y + sy * 0.5, z + sz); },
          addCylinder(x, y, z, rb, rt, h) { prims++; const r = Math.max(rb, rt); track(x - r, y - r, z); track(x + r, y + r, z + h); },
          addCone(x, y, z, r, h) { prims++; track(x - r, y - r, z); track(x + r, y + r, z + h); },
          addEllipsoid(x, y, z, rx, ry, rz) { prims++; track(x - rx, y - ry, z - rz); track(x + rx, y + ry, z + rz); },
          addTorus(x, y, z, R, r) { prims++; track(x - R - r, y - R - r, z - r); track(x + R + r, y + R + r, z + r); },
          addCapsule(x0, y0, z0, x1, y1, z1, r0, r1) {
            prims++;
            const r = Math.max(r0, r1);
            track(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.min(z0, z1));
            track(Math.max(x0, x1) + r, Math.max(y0, y1) + r, Math.max(z0, z1));
          },
          addSweptTube(fn, segs) {
            prims++;
            for (let i = 0; i <= segs; i++) {
              const [x, y, z] = fn(i / segs);
              track(x, y, z);
            }
          },
          addSculptedSlideChute(fn, segs, halfW = 0.15) {
            prims++;
            for (let i = 0; i <= segs; i++) {
              const [x, y, z] = fn(i / segs);
              track(x - halfW, y - halfW, z);
              track(x + halfW, y + halfW, z);
            }
          },
          addCastShadow() {}
        };

        const s = { id: `${spec.type}_${rot}_${wt}`, type: spec.type, x: 12, y: 12, rotation: rot, tier: 1, waitingTier: wt };
        const layout = sandbox.Barkitect.ParkNav.getWaitingAreaLayout(s, g.catalog);

        // First verify waiting-area 3D geometry strictly inside waitBox (zero overhang onto neighbors!)
        renderer.addWaitingArea3D(fakeBatch, fakeBatch, s, def, layout, 0.5, 1);
        const wb = layout.waitBox;
        assert.ok(min.x >= wb.x - 0.08 && max.x <= wb.x + wb.w + 0.08, `${spec.type} rot=${rot} T${wt} waitBox X [${min.x.toFixed(2)},${max.x.toFixed(2)}] within [${wb.x},${wb.x + wb.w}]`);
        assert.ok(min.y >= wb.y - 0.08 && max.y <= wb.y + wb.h + 0.08, `${spec.type} rot=${rot} T${wt} waitBox Y [${min.y.toFixed(2)},${max.y.toFixed(2)}] within [${wb.y},${wb.y + wb.h}]`);

        // Then verify full attraction (equipment + waiting deck + airborne particles) within combined footprint
        min.x = Infinity; min.y = Infinity; min.z = Infinity;
        max.x = -Infinity; max.y = -Infinity; max.z = -Infinity;
        prims = 0;
        renderer.addStructure3D(fakeBatch, fakeBatch, s, def, 0.5, [], 1);

        const expW = rot % 2 === 0 ? def.w : def.h;
        const expH = rot % 2 === 0 ? def.h : def.w;
        assert.ok(min.x >= 12 - 0.50 && max.x <= 12 + expW + 0.50, `${spec.type} rot=${rot} T${wt} X [${min.x.toFixed(2)},${max.x.toFixed(2)}] within [12,${12 + expW}]`);
        assert.ok(min.y >= 12 - 0.50 && max.y <= 12 + expH + 0.50, `${spec.type} rot=${rot} T${wt} Y [${min.y.toFixed(2)},${max.y.toFixed(2)}] within [12,${12 + expH}]`);
        if (rot === 0) {
          if (wt === 1) primCountT1 = prims;
          if (wt === 2) primCountT2 = prims;
          if (wt === 3) primCountT3 = prims;
        }
      }
    }
    assert.ok(primCountT2 > primCountT1, `${spec.type} Waiting Tier 2 must add visible 3D bench/shade/planter geometry`);
    assert.ok(primCountT3 > primCountT2, `${spec.type} Waiting Tier 3 must add visible 3D pergola/lantern geometry`);
  }

  const renderSrc = fs.readFileSync(path.join(DOCS_DIR, 'render.js'), 'utf8');
  assert.ok(renderSrc.includes('function drawStructurePlacementPreview'), 'render.js must implement dual-zone preview');
  assert.ok(renderSrc.includes("'IN'") && renderSrc.includes("'OUT'"), 'render.js preview must display IN and OUT markers');
});

test('WA5. Guests queue inside waiting strip, owners watch on waiting tiles, and dogs dismount at exitTile without blocking paths', () => {
  const g = bootGame({
    initialStructures: [
      { id: 'ramp1', type: 'AGILITY_RAMP', x: 14, y: 15, rotation: 0 } // equip (14,15..17), wait (15,15..17)
    ]
  });
  const park = g.park();
  const ramp = park.structures[0];
  const layout = g.B.ParkNav.getWaitingAreaLayout(ramp, g.catalog);
  const nav = g.qa.getNavCache();

  // Compute queue slots: slot 0 & 1 are inside waiting strip; exitTile (15,17) is reserved clear for dismount!
  const slots = g.B.ParkNav.computeQueueSlots(nav, park, ramp, g.catalog, 5);
  assert.equal(slots[0].tileX, layout.entryTile.x);
  assert.equal(slots[0].tileY, layout.entryTile.y);
  assert.equal(slots[0].inWaitingArea, true);
  assert.equal(slots[1].inWaitingArea, true);
  assert.equal(
    slots.some((sl) => sl.tileX === layout.exitTile.x && sl.tileY === layout.exitTile.y),
    false,
    'Exit tile must stay clear of queue slots on 3-tile waiting strip so dogs exit unobstructed'
  );

  // Spawn a guest & board the A-Frame
  const v = {
    id: 'vis_1',
    profileId: 'prof_1',
    dogName: 'Astro',
    breed: 'Golden Retriever',
    ownerName: 'Amara',
    dogSize: 'LARGE',
    fx: 15.5,
    fy: 15.5,
    ownerFx: 15.5,
    ownerFy: 15.5,
    yaw: 0,
    ownerYaw: 0,
    stayTimer: 120,
    fun: 60,
    happiness: 75,
    thirst: 20,
    dogBladder: 0,
    activity: 'WALKING_TO',
    targetStructId: ramp.id,
    path: [],
    animPhase: 0
  };
  park.visitors.push(v);

  g.qa.enterStructureNow(v, ramp, park);
  assert.equal(v.activity, 'PLAYING');
  // Dog plays centered on equipBox (14.5, 16.5)
  assert.equal(v.fx, layout.equipBox.x + layout.equipBox.w * 0.5);
  assert.equal(v.fy, layout.equipBox.y + layout.equipBox.h * 0.5);
  // Owner watches from a walkable waiting-strip tile (NOT inside equipment!)
  const ownerTx = Math.floor(v.ownerFx);
  const ownerTy = Math.floor(v.ownerFy);
  assert.ok(layout.waitKeySet.has(`${ownerTx},${ownerTy}`), 'Owner must wait inside built-in waiting strip while dog rides');
  assert.equal(nav.isWalkable(ownerTx, ownerTy), true);
  // Dog returnTile targets exitTile
  assert.equal(v.returnTile.x, layout.exitTile.x);
  assert.equal(v.returnTile.y, layout.exitTile.y);

  // Finish play timer -> dog dismounts cleanly onto walkable exitTile
  v.actionTimer = 0.05;
  g.qa.simulateTick(0.1);
  assert.notEqual(v.activity, 'PLAYING');
  assert.equal(nav.isWalkable(Math.floor(v.fx), Math.floor(v.fy)), true, 'Dismounted dog must stand on walkable tile');
});

test('WA6. Player customization via adjacent Benches, Water Bowls, Waste Bins, Paths & Fences dynamically boosts stats and stays independently editable', () => {
  const g = bootGame({
    cash: 15000,
    initialStructures: [
      { id: 'slide1', type: 'PUPPY_SLIDE', x: 14, y: 14, rotation: 0 } // equip (14..16,14..15), wait (14..16,16)
    ]
  });
  const park = g.park();
  const slide = park.structures[0];

  const baseWa = g.qa.evaluateWaitingArea(park, slide);
  assert.equal(baseWa.waitingTier, 1);
  assert.equal(baseWa.queueCapacity, 7);
  assert.equal(baseWa.comfort, 40);
  assert.equal(baseWa.appealBonusPct, 0);
  assert.equal(baseWa.hasWaterSynergy, false);

  // Place existing build-menu Bench (14,17), Water Bowl (15,17), Waste Bin (16,17), Paved Path (13,16), and Fence ('14,17,H') beside the waiting strip
  g.qa.setTool({ kind: 'structure', type: 'BENCH' });
  g.qa.placeTile(14, 17);
  g.qa.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  g.qa.placeTile(15, 17);
  g.qa.setTool({ kind: 'structure', type: 'WASTE_STATION' });
  g.qa.placeTile(16, 17);
  g.qa.setTool({ kind: 'path', tier: 3 });
  g.qa.placeTile(13, 16);
  park.fences['14,17,H'] = { x: 14, y: 17, horizontal: true, tier: 2, isGate: false };
  g.qa.rebuildNav();

  assert.equal(park.structures.length, 4, 'All 3 adjacent customization amenities must place without overlap');

  const customWa = g.qa.evaluateWaitingArea(park, slide);
  assert.ok(customWa.queueCapacity > baseWa.queueCapacity, `Adjacent bench+path must expand capacity (${baseWa.queueCapacity} -> ${customWa.queueCapacity})`);
  assert.ok(customWa.comfort > baseWa.comfort + 30, `Adjacent amenities must significantly improve comfort (${baseWa.comfort} -> ${customWa.comfort})`);
  assert.ok(customWa.appealBonusPct > 0, `Adjacent amenities must boost attraction appeal (+${customWa.appealBonusPct}%)`);
  assert.equal(customWa.hasWaterSynergy, true, 'Adjacent Water Bowl must activate waiting thirst-relief synergy');
  assert.ok(customWa.linkedPerks.length >= 5, 'All 5 linked customization perks must display in Inspector');

  // Verify waiting comfort improves queued guest happiness and water synergy lowers thirst while waiting
  const qv = {
    id: 'vis_q',
    profileId: 'prof_q',
    dogName: 'Juno',
    breed: 'Beagle',
    ownerName: 'Mateo',
    dogSize: 'SMALL',
    fx: 14.5,
    fy: 16.5,
    ownerFx: 14.8,
    ownerFy: 16.5,
    yaw: 0,
    ownerYaw: 0,
    stayTimer: 120,
    fun: 60,
    happiness: 70,
    thirst: 40,
    dogBladder: 0,
    activity: 'QUEUING',
    queueStructureId: slide.id,
    queueSlotIndex: 0,
    path: [],
    animPhase: 0
  };
  park.visitors.push(qv);
  // Keep ride at full cap so qv remains waiting in queue during tick
  for (let r = 0; r < 6; r++) {
    park.visitors.push({ ...qv, id: `rider_${r}`, activity: 'PLAYING', activeRideStructureId: slide.id, queueStructureId: null, actionTimer: 20 });
  }
  const happyBefore = qv.happiness;
  const thirstBefore = qv.thirst;
  g.qa.advanceStructureQueues(park, 2.0);
  assert.ok(qv.happiness > happyBefore, 'High waiting comfort must boost waiting guest happiness');
  assert.ok(qv.thirst < thirstBefore, 'Adjacent Water Station must reduce thirst while waiting');

  // Independently remove the Bench -> ride stays intact and waiting stats recalibrate immediately!
  const bench = park.structures.find((s) => s.type === 'BENCH');
  g.state().inspector = { kind: 'structure', id: bench.id };
  g.qa.renderInspector();
  g.doc.getElementById('insp-sell').click();
  assert.equal(park.structures.some((s) => s.id === slide.id), true, 'Removing adjacent Bench must never remove the ride');
  const afterBenchRemoved = g.qa.evaluateWaitingArea(park, slide);
  assert.equal(afterBenchRemoved.benchCount, 0);
  assert.ok(afterBenchRemoved.comfort < customWa.comfort, 'Removing Bench must dynamically reduce waiting comfort');
  assert.ok(afterBenchRemoved.queueCapacity < customWa.queueCapacity, 'Removing Bench must dynamically reduce bonus capacity');
});

test('WA7. Inspector Waiting Area tier upgrades (T1->T2->T3) expand capacity/comfort/appeal with zero footprint change and balanced cost', () => {
  const g = bootGame({
    cash: 2000,
    initialStructures: [
      { id: 'c1', type: 'BARK_CAROUSEL', x: 14, y: 14, rotation: 0 } // 3x4
    ]
  });
  const park = g.park();
  const carousel = park.structures[0];

  const szBefore = { ...g.B.ParkNav.structSize(carousel, g.catalog) };
  const wa1 = g.qa.evaluateWaitingArea(park, carousel);
  assert.equal(wa1.waitingTier, 1);
  assert.equal(wa1.nextUpgradeCost, 200);

  // Open Inspector -> verify Waiting Area card & Upgrade button render
  g.state().inspector = { kind: 'structure', id: carousel.id };
  g.qa.renderInspector();
  const bodyHtml1 = g.doc.getElementById('insp-body').innerHTML;
  assert.ok(bodyHtml1.includes('Waiting Area') && bodyHtml1.includes('insp-wa-upg'), 'Inspector must render Waiting Area upgrade card');

  // Upgrade T1 -> T2 via Inspector button
  const cashBefore1 = g.state().cash;
  g.doc.getElementById('insp-wa-upg').click();
  assert.equal(carousel.waitingTier, 2);
  assert.equal(g.state().cash, cashBefore1 - 200);
  const wa2 = g.qa.evaluateWaitingArea(park, carousel);
  assert.equal(wa2.queueCapacity, wa1.queueCapacity + 2);
  assert.ok(wa2.comfort > wa1.comfort);
  assert.ok(wa2.appealBonusPct > wa1.appealBonusPct);

  // Upgrade T2 -> T3 via Inspector button
  const cashBefore2 = g.state().cash;
  g.doc.getElementById('insp-wa-upg').click();
  assert.equal(carousel.waitingTier, 3);
  assert.equal(g.state().cash, cashBefore2 - 370);
  const wa3 = g.qa.evaluateWaitingArea(park, carousel);
  assert.equal(wa3.queueCapacity, wa1.queueCapacity + 4);
  assert.ok(wa3.comfort > wa2.comfort);
  assert.equal(wa3.nextUpgradeCost, 0);
  assert.ok(g.doc.getElementById('insp-body').innerHTML.includes('MAX WAITING TIER'), 'Tier 3 must show MAX WAITING TIER');

  // Footprint must NEVER change after upgrades
  assert.deepEqual({ ...g.B.ParkNav.structSize(carousel, g.catalog) }, szBefore);

  // Refund includes 60% of spent waiting upgrades cleanly
  assert.ok(
    g.qa.structureSellRefund('BARK_CAROUSEL', 1, 3) > g.qa.structureSellRefund('BARK_CAROUSEL', 1, 1),
    'Selling a ride with upgraded waiting area must refund 60% of waiting upgrades too'
  );
});

test('WA8. Save/reload preserves waitingTier & customizations; legacy pre-waiting-area saves migrate cleanly without overlaps or lost rides', () => {
  // 1. Round-trip save/reload with upgraded waiting area + adjacent customization
  const g1 = bootGame({ cash: 5000, rating: 4.8 });
  g1.state().itemRotation = 1;
  g1.qa.setTool({ kind: 'structure', type: 'PAW_COASTER' });
  g1.qa.placeTile(14, 14);
  const coaster = g1.park().structures[0];
  assert.equal(g1.qa.upgradeWaitingArea(g1.park(), coaster.id).ok, true);
  assert.equal(g1.qa.upgradeWaitingArea(g1.park(), coaster.id).ok, true);
  assert.equal(coaster.waitingTier, 3);
  g1.qa.setTool({ kind: 'structure', type: 'BENCH' });
  g1.qa.placeTile(13, 14); // directly beside coaster's West-facing waiting strip (rot=1)
  g1.qa.saveState(true, { force: true });

  const savedRaw = g1.storage.get('barkitect_tycoon_pwa_v1');
  const parsedSave = JSON.parse(savedRaw);
  assert.equal(parsedSave.data.waitingAreaVersion, 1);

  const g2 = bootGame({ savedJson: savedRaw, skipTutorial: false });
  const reloadedCoaster = g2.park().structures.find((s) => s.type === 'PAW_COASTER');
  assert.ok(reloadedCoaster);
  assert.equal(reloadedCoaster.waitingTier, 3, 'waitingTier=3 must survive save/reload');
  assert.equal(reloadedCoaster.rotation, 1, 'rotation must survive save/reload');
  const reloadedWa = g2.qa.evaluateWaitingArea(g2.park(), reloadedCoaster);
  assert.equal(reloadedWa.benchCount, 1, 'Adjacent Bench synergy must survive save/reload');

  // 2. Legacy pre-waiting-area park save (aframeFootprintVersion=2, NO waitingAreaVersion)
  // Rides flush against bottom border y=23 and tight neighbors -> must auto-reconcile with 0 overlaps & 0 lost rides!
  const legacySave = {
    format: 'barkitect-tycoon-save',
    schemaVersion: 2,
    app: 'Barkitect Tycoon',
    saveSeq: 12,
    savedAt: '2026-07-01T10:00:00.000Z',
    data: {
      cash: 6000,
      dayNumber: 9,
      dayProgress: 0.5,
      simSpeed: 1,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      tutorialStep: 12,
      tutorialV2: true,
      tutorialIntroConfirmed: true,
      aframeFootprintVersion: 2,
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          unlocked: true,
          admissionFee: 10,
          rating: 3.5,
          entranceTile: { x: 17, y: 23 },
          ownedPlots: [{ px: 1, py: 1 }],
          pathTiles: { '17,22': 2 },
          fences: {},
          paddocks: [],
          structures: [
            // Pre-waiting-area Ball Launcher (was 1x1) at bottom edge (13,23) -> now 1x2, must shift up to y=22!
            { id: 'leg_bl', type: 'BALL_LAUNCHER', x: 13, y: 23, rotation: 0, tier: 2, condition: 95, totalUses: 31 },
            // Pre-waiting-area Weave Poles (was 2x1) at (14,14) with Bench directly below at (14,15) -> must shift/rotate cleanly!
            { id: 'leg_wp', type: 'WEAVE_POLES', x: 14, y: 14, rotation: 0, tier: 3, condition: 88, totalUses: 52 },
            { id: 'leg_bench', type: 'BENCH', x: 14, y: 15, rotation: 0, tier: 1, condition: 100 },
            // Pre-waiting-area Splash Pad (was 2x2) at bottom-right (22,22) -> now 2x3, must shift up cleanly!
            { id: 'leg_sp', type: 'SPLASH_PAD', x: 22, y: 22, rotation: 0, tier: 2, condition: 92, totalUses: 19 },
            // Pre-waiting-area Puppy Slide (was 3x2) in open space (18,14) -> fits in-place at (18,14)!
            { id: 'leg_ps', type: 'PUPPY_SLIDE', x: 18, y: 14, rotation: 0, tier: 1, condition: 100, totalUses: 11 }
          ],
          staff: [],
          visitors: []
        }
      }
    }
  };

  const gMig = bootGame({ savedJson: legacySave, skipTutorial: false });
  const migStructs = gMig.park().structures;
  assert.equal(migStructs.length, 5, 'Zero rides or amenities may be deleted during legacy waiting-area migration');

  // Puppy Slide in open space stays strictly in place
  const migPs = migStructs.find((s) => s.id === 'leg_ps');
  assert.equal(migPs.x, 18);
  assert.equal(migPs.y, 14);
  assert.equal(migPs.rotation, 0);
  assert.equal(migPs.waitingTier, 1);
  assert.equal(migPs.totalUses, 11);

  // Every migrated structure must pass strict placement validation with zero overlaps and inside bounds!
  for (const s of migStructs) {
    const check = gMig.B.RotationController.evaluateStructurePlacement(
      gMig.park(), gMig.catalog, gMig.B.ParkNav, s.type, s.x, s.y, s.rotation, s.id
    );
    assert.equal(check.valid, true, `Migrated ${s.id} (${s.type}) at (${s.x},${s.y},rot=${s.rotation}) must be valid (got ${check.reason})`);
  }

  // Re-save and reload: strictly idempotent!
  gMig.qa.saveState(true, { force: true });
  const resaved = gMig.storage.get('barkitect_tycoon_pwa_v1');
  const gReload = bootGame({ savedJson: resaved, skipTutorial: false });
  for (const prev of migStructs) {
    const next = gReload.park().structures.find((s) => s.id === prev.id);
    assert.equal(next.x, prev.x);
    assert.equal(next.y, prev.y);
    assert.equal(next.rotation, prev.rotation);
    assert.equal(next.waitingTier, prev.waitingTier);
  }
});
