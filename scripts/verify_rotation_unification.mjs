import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const TEST_CATALOG = {
  PLOT_SIZE: 12,
  STRUCTURES: {
    BENCH: { name: 'Park Bench', short: 'Bench', w: 1, h: 1 },
    AGILITY_RAMP: { name: 'A-Frame', short: 'A-Frame', w: 2, h: 1 },
    PUPPY_SLIDE: { name: 'Puppy Slide', short: 'Slide', w: 3, h: 2 },
    WATER_BOWL: { name: 'Water Bowl', short: 'Water', w: 1, h: 1 }
  }
};

function plain(v) {
  return JSON.parse(JSON.stringify(v));
}

function loadRuntime(extraWindow = {}) {
  const sandbox = {
    window: { ...extraWindow },
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    RegExp,
    Error
  };
  for (const file of ['docs/nav.js', 'docs/save_system.js', 'docs/rotation_controller.js']) {
    vm.runInNewContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
  }
  return sandbox.window.Barkitect;
}

function createHarness(structures, opts = {}) {
  // Simulated browser + Android native persistence bridge matching SaveCore's real BarkitectNative contract
  const storage = new Map();
  let androidSavedJson = null;
  const nativeBridge = {
    saveUnifiedJsonWithForce(jsonStr, _force) {
      androidSavedJson = jsonStr;
      return true;
    },
    saveUnifiedJson(jsonStr) {
      androidSavedJson = jsonStr;
      return true;
    },
    loadInitialSaveEnvelope() {
      return JSON.stringify({ hasSave: !!androidSavedJson, json: androidSavedJson || '' });
    }
  };
  const B = loadRuntime({
    BarkitectNative: nativeBridge,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, v),
      removeItem: (k) => storage.delete(k)
    }
  });
  const { ParkNav, SaveCore, RotationController } = B;

  const park = {
    id: 'NEIGHBORHOOD_MEADOW',
    ownedPlots: opts.ownedPlots || [{ px: 0, py: 0 }],
    entranceTile: opts.entranceTile || { x: 0, y: 5 },
    pathTiles: {},
    fences: {},
    paddocks: [],
    structures: structures.map((s) => ({ tier: 1, condition: 100, isBroken: false, ...s })),
    visitors: [],
    staff: [],
    waste: [],
    guestProfiles: [],
    bannedGuests: [],
    socialFeed: [],
    photos: [],
    rating: 4.0,
    admissionFee: 8,
    camera: { centerIsoX: 0, centerIsoY: 0, zoom: 1, rotationDegrees: 45, pitchDegrees: 38 }
  };

  const state = {
    cash: 1500,
    dayNumber: 3,
    dayProgress: 0.25,
    simSpeed: 1,
    elapsedSec: 12,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    tool: { kind: 'inspect' },
    inspector: null,
    itemRotation: 0,
    ghost: null,
    parks: { NEIGHBORHOOD_MEADOW: park }
  };

  let navCache = ParkNav.buildNavCache(park, TEST_CATALOG);
  const toasts = [];
  const saves = [];
  let hudUpdates = 0;

  const persistence = SaveCore.createPersistenceController();

  let controller = null;
  function setTool(tool) {
    if (controller) controller.clearSessionIfToolLeft(tool);
    state.tool = tool;
    state.ghost = null;
  }

  controller = RotationController.createSessionController({
    getPark: () => state.parks[state.activeParkId],
    getState: () => state,
    catalog: TEST_CATALOG,
    parkNav: ParkNav,
    setTool,
    setInspector: (insp) => { state.inspector = insp; },
    rebuildNav: () => { navCache = ParkNav.buildNavCache(state.parks[state.activeParkId], TEST_CATALOG); },
    saveState: (immediate) => {
      const res = persistence.save(state, { immediate: !!immediate });
      saves.push(res);
    },
    updateHud: () => { hudUpdates++; },
    showToast: (msg) => toasts.push(msg),
    triggerHaptic: () => {}
  });

  // Simulates Move tool selection of an existing object (exactly as handleCanvasTap / insp-move does)
  function selectInMoveMenu(structId, hoveredTile = null) {
    const s = park.structures.find((x) => x.id === structId);
    assert.ok(s, `Structure ${structId} must exist`);
    setTool({ kind: 'relocate', movingGate: false, structureId: s.id });
    state.itemRotation = RotationController.normalizeRotation(s.rotation);
    state.ghost = {
      tile: hoveredTile ? { x: hoveredTile.x, y: hoveredTile.y } : { x: s.x, y: s.y },
      edge: null,
      valid: true
    };
  }

  // Simulates Inspect menu Rotate button (exactly as #insp-rotate does)
  function openFromInspectMenu(structId) {
    state.inspector = { kind: 'structure', id: structId };
    return controller.open(structId, 'inspect');
  }

  // Simulates Done button on unified top banner (exactly as #move-done-btn does)
  function pressDoneButton() {
    if (state.tool.kind === 'rotate') return controller.confirm();
    setTool({ kind: 'inspect' });
    return { exitedMove: true };
  }

  return {
    B,
    ParkNav,
    SaveCore,
    RotationController,
    park,
    state,
    controller,
    persistence,
    getNavCache: () => navCache,
    getAndroidSavedJson: () => androidSavedJson,
    toasts,
    saves,
    getHudUpdates: () => hudUpdates,
    selectInMoveMenu,
    openFromInspectMenu,
    pressDoneButton,
    setTool
  };
}

test('Scenario 1: Select a bench through Move, rotate left, press Done — permanently applies rotation', () => {
  const h = createHarness([{ id: 'b1', type: 'BENCH', x: 5, y: 5, rotation: 0 }]);
  h.selectInMoveMenu('b1');

  const stepRes = h.controller.step(-1);
  assert.equal(stepRes.ok, true);
  assert.equal(stepRes.valid, true);
  assert.equal(h.state.tool.kind, 'rotate');
  assert.equal(h.state.tool.returnSource, 'move');
  assert.equal(h.state.itemRotation, 3);
  assert.equal(h.park.structures[0].rotation, 0, 'Object data must remain unchanged until Done is pressed');

  const conf = h.pressDoneButton();
  assert.equal(conf.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 3, 'Pressing Done must permanently commit rotated orientation');
  assert.equal(h.park.structures[0].x, 5);
  assert.equal(h.park.structures[0].y, 5);
  assert.equal(h.state.tool.kind, 'relocate', 'Should return to Move mode with bench ready to move or exit');
  assert.equal(h.state.itemRotation, 3);

  // Exiting Move mode afterward must NEVER revert the confirmed rotation!
  h.pressDoneButton();
  assert.equal(h.state.tool.kind, 'inspect');
  assert.equal(h.park.structures[0].rotation, 3, 'Exiting Move mode must preserve confirmed rotation');
});

test('Scenario 2: Select a bench through Move, rotate right, press Done — permanently applies rotation', () => {
  const h = createHarness([{ id: 'b1', type: 'BENCH', x: 4, y: 6, rotation: 0 }]);
  h.selectInMoveMenu('b1');

  const stepRes = h.controller.step(1);
  assert.equal(stepRes.ok, true);
  assert.equal(h.state.itemRotation, 1);

  const conf = h.pressDoneButton();
  assert.equal(conf.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 1);
  assert.equal(h.park.structures[0].x, 4);
  assert.equal(h.park.structures[0].y, 6);

  // Exit Move mode
  h.pressDoneButton();
  assert.equal(h.park.structures[0].rotation, 1);
});

test('Scenario 3: Select a bench through Inspect, rotate left, press Done — permanently applies rotation', () => {
  const h = createHarness([{ id: 'b1', type: 'BENCH', x: 5, y: 5, rotation: 0 }]);
  const opened = h.openFromInspectMenu('b1');
  assert.equal(opened.ok, true);
  assert.equal(h.state.tool.kind, 'rotate');
  assert.equal(h.state.tool.returnSource, 'inspect');

  h.controller.step(-1);
  assert.equal(h.state.itemRotation, 3);

  const conf = h.pressDoneButton();
  assert.equal(conf.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 3);
  assert.equal(h.state.tool.kind, 'inspect');
  assert.deepEqual(plain(h.state.inspector), { kind: 'structure', id: 'b1' });
});

test('Scenario 4: Select a bench through Inspect, rotate right, press Done — permanently applies rotation', () => {
  const h = createHarness([{ id: 'b1', type: 'BENCH', x: 4, y: 6, rotation: 0 }]);
  h.openFromInspectMenu('b1');

  h.controller.step(1);
  assert.equal(h.state.itemRotation, 1);

  const conf = h.pressDoneButton();
  assert.equal(conf.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 1);
  assert.equal(h.state.tool.kind, 'inspect');
  assert.deepEqual(plain(h.state.inspector), { kind: 'structure', id: 'b1' });
});

test('Scenario 5: Rotate an object several times before confirming — updates preview immediately and commits final angle', () => {
  const h = createHarness([{ id: 'b1', type: 'BENCH', x: 5, y: 5, rotation: 1 }]);
  h.selectInMoveMenu('b1');

  // Sequence: +1 (2), +1 (3), +1 (0), -1 (3), -1 (2)
  const expected = [2, 3, 0, 3, 2];
  const deltas = [1, 1, 1, -1, -1];
  deltas.forEach((d, idx) => {
    const r = h.controller.step(d);
    assert.equal(r.previewRotation, expected[idx]);
    assert.equal(h.state.itemRotation, expected[idx]);
  });

  // Still not committed until Done
  assert.equal(h.park.structures[0].rotation, 1);

  const conf = h.pressDoneButton();
  assert.equal(conf.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 2);
});

test('Scenario 6: Rotate an object and cancel — restores original orientation from both Move and Inspect', () => {
  // Move entry cancel
  const hm = createHarness([{ id: 'b1', type: 'BENCH', x: 6, y: 6, rotation: 2 }]);
  hm.selectInMoveMenu('b1');
  hm.controller.step(1);
  hm.controller.step(1);
  assert.equal(hm.state.itemRotation, 0);

  const cancelMove = hm.controller.cancel();
  assert.equal(cancelMove.cancelled, true);
  assert.equal(hm.park.structures[0].rotation, 2);
  assert.equal(hm.park.structures[0].x, 6);
  assert.equal(hm.park.structures[0].y, 6);
  assert.equal(hm.state.itemRotation, 2);
  assert.equal(hm.state.tool.kind, 'relocate', 'Cancelling from Move returns to Move mode');
  assert.equal(hm.saves.length, 0, 'Cancelled rotation must not persist changes');

  // Inspect entry cancel
  const hi = createHarness([{ id: 'b1', type: 'BENCH', x: 6, y: 6, rotation: 2 }]);
  hi.openFromInspectMenu('b1');
  hi.controller.step(-1);
  assert.equal(hi.state.itemRotation, 1);

  const cancelInsp = hi.controller.cancel();
  assert.equal(cancelInsp.cancelled, true);
  assert.equal(hi.park.structures[0].rotation, 2);
  assert.equal(hi.state.itemRotation, 2);
  assert.equal(hi.state.tool.kind, 'inspect', 'Cancelling from Inspect returns to Inspect mode');
  assert.deepEqual(plain(hi.state.inspector), { kind: 'structure', id: 'b1' });
});

test('Scenario 7: Attempt a rotation that creates a collision — blocks Done with clear explanation', () => {
  // 2x1 A-Frame at (5,5) rot=0 occupies (5,5) and (6,5).
  // Placing a Water Bowl at (5,6) blocks rot=1 (which needs (5,5) and (5,6)).
  const h = createHarness([
    { id: 'r1', type: 'AGILITY_RAMP', x: 5, y: 5, rotation: 0 },
    { id: 'w1', type: 'WATER_BOWL', x: 5, y: 6, rotation: 0 }
  ]);
  h.selectInMoveMenu('r1');

  const blockedStep = h.controller.step(1);
  assert.equal(blockedStep.ok, true);
  assert.equal(blockedStep.valid, false);
  assert.equal(blockedStep.reason, 'overlap');
  assert.equal(h.state.ghost.valid, false);

  const toolbar = h.controller.getToolbarViewState();
  assert.equal(toolbar.blocked, true);
  assert.equal(toolbar.doneDisabled, true);
  assert.ok(h.toasts.some((m) => m.includes('collide with another object')), 'Must display clear collision explanation');

  // Pressing Done while colliding must be rejected and keep rotation interface open
  const blockedConfirm = h.pressDoneButton();
  assert.equal(blockedConfirm.confirmed, false);
  assert.equal(blockedConfirm.reason, 'overlap');
  assert.equal(h.state.tool.kind, 'rotate', 'Toolbar must stay open when confirmation is blocked');
  assert.equal(h.park.structures[0].rotation, 0);

  // Rotating one more step to rot=2 (2x1 at (5,5)-(6,5)) is valid and can now confirm!
  const clearStep = h.controller.step(1);
  assert.equal(clearStep.valid, true);
  const okConfirm = h.pressDoneButton();
  assert.equal(okConfirm.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 2);
});

test('Scenario 8: Rotate an object near the park boundary — blocks out-of-bounds orientation and explains clearly', () => {
  // Owned plot is (0..11, 0..11). 2x1 A-Frame at (5, 11) rot=0 occupies (5,11) & (6,11) — valid.
  // Rotating to rot=1 makes it 1x2 occupying (5,11) & (5,12) — outside owned bounds!
  const h = createHarness([{ id: 'r_edge', type: 'AGILITY_RAMP', x: 5, y: 11, rotation: 0 }]);
  h.selectInMoveMenu('r_edge');

  const edgeStep = h.controller.step(1);
  assert.equal(edgeStep.valid, false);
  assert.equal(edgeStep.reason, 'outside_bounds');
  assert.ok(h.toasts.some((m) => m.includes('outside the buildable park area')), 'Must explain park boundary violation');

  const blockedConfirm = h.pressDoneButton();
  assert.equal(blockedConfirm.confirmed, false);
  assert.equal(blockedConfirm.reason, 'outside_bounds');
  assert.equal(h.state.tool.kind, 'rotate');

  // Rotating to rot=2 (back to 2x1 horizontal at y=11) succeeds cleanly
  const validStep = h.controller.step(1);
  assert.equal(validStep.valid, true);
  const okConfirm = h.pressDoneButton();
  assert.equal(okConfirm.confirmed, true);
  assert.equal(h.park.structures[0].rotation, 2);
  assert.equal(h.park.structures[0].x, 5);
  assert.equal(h.park.structures[0].y, 11);
});

test('Scenario 9: Rotate an object and verify normal save/reload, export/import, and Android save persistence', () => {
  const h = createHarness([
    { id: 'b1', type: 'BENCH', x: 3, y: 4, rotation: 0 },
    { id: 's1', type: 'PUPPY_SLIDE', x: 6, y: 4, rotation: 0 }
  ]);

  // Rotate bench via Move -> Left (rot=3) and Puppy Slide via Inspect -> Right (rot=1)
  h.selectInMoveMenu('b1');
  h.controller.step(-1);
  assert.equal(h.pressDoneButton().confirmed, true);
  h.pressDoneButton(); // exit Move

  h.openFromInspectMenu('s1');
  h.controller.step(1);
  assert.equal(h.pressDoneButton().confirmed, true);

  // 1. Normal browser/Android persistence reload
  const reloaded = h.persistence.loadInitial();
  assert.equal(reloaded.found, true);
  assert.equal(reloaded.source, 'android-native');
  const reloadedStructs = reloaded.stateData.parks.NEIGHBORHOOD_MEADOW.structures;
  assert.equal(reloadedStructs.find((s) => s.id === 'b1').rotation, 3);
  assert.equal(reloadedStructs.find((s) => s.id === 's1').rotation, 1);

  // 2. Android native bridge JSON persisted exact confirmed rotations
  const androidJson = h.getAndroidSavedJson();
  assert.ok(androidJson && androidJson.length > 0, 'Android native save bridge must receive updated save');
  const androidParsed = h.SaveCore.validateAndMigrateSavePayload(androidJson);
  assert.equal(androidParsed.ok, true);
  assert.equal(androidParsed.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'b1').rotation, 3);
  assert.equal(androidParsed.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 's1').rotation, 1);

  // 3. Export -> Import round-trip preserves exact confirmed rotations & coordinates
  const exported = h.persistence.buildPortableExport(h.state);
  const imported = h.SaveCore.validateAndMigrateSavePayload(exported.json);
  assert.equal(imported.ok, true);
  const impB = imported.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'b1');
  const impS = imported.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 's1');
  assert.deepEqual({ x: impB.x, y: impB.y, rotation: impB.rotation }, { x: 3, y: 4, rotation: 3 });
  assert.deepEqual({ x: impS.x, y: impS.y, rotation: impS.rotation }, { x: 6, y: 4, rotation: 1 });
});

test('Scenario 10: Rotate an object without changing its original X/Y position (even after hovering elsewhere in Move)', () => {
  const h = createHarness([{ id: 'b1', type: 'BENCH', x: 2, y: 7, rotation: 0 }]);

  // Simulate user selecting bench in Move mode and hovering cursor over (9, 9) before clicking Rotate Left
  h.selectInMoveMenu('b1', { x: 9, y: 9 });
  assert.deepEqual(plain(h.state.ghost.tile), { x: 9, y: 9 });

  h.controller.step(-1);
  // Entering shared RotationController MUST immediately lock preview anchor back to original (2, 7)!
  assert.deepEqual(plain(h.state.ghost.tile), { x: 2, y: 7 }, 'Rotation preview must lock onto original (x, y) tile');
  assert.equal(h.pressDoneButton().confirmed, true);

  assert.equal(h.park.structures[0].x, 2, 'Original X coordinate must never change on rotation');
  assert.equal(h.park.structures[0].y, 7, 'Original Y coordinate must never change on rotation');
  assert.equal(h.park.structures[0].rotation, 3);
});

test('Scenario 11: Move and Inspect produce identical final orientation, footprint, toolbar UI, and saved state', () => {
  const initial = [{ id: 'slide1', type: 'PUPPY_SLIDE', x: 4, y: 4, rotation: 0 }];
  const hMove = createHarness(initial);
  const hInspect = createHarness(initial);

  // Same action sequence: Right, Right, Left -> Done
  hMove.selectInMoveMenu('slide1');
  hMove.controller.step(1);
  const moveToolbar = hMove.controller.getToolbarViewState();
  hMove.controller.step(1);
  hMove.controller.step(-1);
  const moveConfirm = hMove.pressDoneButton();

  hInspect.openFromInspectMenu('slide1');
  hInspect.controller.step(1);
  const inspectToolbar = hInspect.controller.getToolbarViewState();
  hInspect.controller.step(1);
  hInspect.controller.step(-1);
  const inspectConfirm = hInspect.pressDoneButton();

  // Identical toolbar presentation & controls
  assert.deepEqual(plain(moveToolbar), plain(inspectToolbar), 'Move and Inspect must display identical rotation toolbar state');

  // Identical confirmed orientation & position
  assert.equal(moveConfirm.rotation, inspectConfirm.rotation);
  assert.equal(moveConfirm.rotation, 1);
  assert.deepEqual(
    { x: hMove.park.structures[0].x, y: hMove.park.structures[0].y, rotation: hMove.park.structures[0].rotation },
    { x: hInspect.park.structures[0].x, y: hInspect.park.structures[0].y, rotation: hInspect.park.structures[0].rotation }
  );

  // Identical footprint occupancy in navigation cache
  const moveTiles = Array.from(hMove.getNavCache().structByTile.keys()).sort();
  const inspectTiles = Array.from(hInspect.getNavCache().structByTile.keys()).sort();
  assert.deepEqual(moveTiles, inspectTiles);
});

test('Scenario 12: Test benches (1x1) and rectangular structures (2x1, 3x2) update footprints accurately across all 4 rotations', () => {
  const h = createHarness([
    { id: 'bench1', type: 'BENCH', x: 1, y: 1, rotation: 0 },
    { id: 'ramp1', type: 'AGILITY_RAMP', x: 4, y: 2, rotation: 0 },
    { id: 'slide1', type: 'PUPPY_SLIDE', x: 7, y: 5, rotation: 0 }
  ]);

  // Verify initial footprints:
  // ramp1 (2x1 at 4,2 rot=0): (4,2), (5,2)
  // slide1 (3x2 at 7,5 rot=0): (7,5),(8,5),(9,5),(7,6),(8,6),(9,6)
  assert.deepEqual(plain(h.ParkNav.structSize(h.park.structures[0], TEST_CATALOG)), { w: 1, h: 1 });
  assert.deepEqual(plain(h.ParkNav.structSize(h.park.structures[1], TEST_CATALOG)), { w: 2, h: 1 });
  assert.deepEqual(plain(h.ParkNav.structSize(h.park.structures[2], TEST_CATALOG)), { w: 3, h: 2 });

  // Rotate 2x1 Agility Ramp via Move -> Right (rot=1 => 1x2 at (4,2),(4,3))
  h.selectInMoveMenu('ramp1');
  h.controller.step(1);
  assert.equal(h.pressDoneButton().confirmed, true);
  h.pressDoneButton();

  assert.deepEqual(plain(h.ParkNav.structSize(h.park.structures[1], TEST_CATALOG)), { w: 1, h: 2 });
  assert.equal(h.getNavCache().structByTile.get('4,2')?.id, 'ramp1');
  assert.equal(h.getNavCache().structByTile.get('4,3')?.id, 'ramp1');
  assert.equal(h.getNavCache().structByTile.has('5,2'), false, 'Old horizontal footprint tile must be cleared after rotation');

  // Rotate 3x2 Puppy Slide via Inspect -> Left (rot=3 => 2x3 at x=7..8, y=5..7)
  h.openFromInspectMenu('slide1');
  h.controller.step(-1);
  assert.equal(h.pressDoneButton().confirmed, true);

  assert.deepEqual(plain(h.ParkNav.structSize(h.park.structures[2], TEST_CATALOG)), { w: 2, h: 3 });
  for (const k of ['7,5', '8,5', '7,6', '8,6', '7,7', '8,7']) {
    assert.equal(h.getNavCache().structByTile.get(k)?.id, 'slide1', `Expected rotated slide occupancy at ${k}`);
  }
  assert.equal(h.getNavCache().structByTile.has('9,5'), false, 'Old horizontal slide tile (9,5) must be cleared');
  assert.equal(h.getNavCache().structByTile.has('9,6'), false, 'Old horizontal slide tile (9,6) must be cleared');

  // Rotate 1x1 Bench through full 4-way cycle via Move -> all 4 orientations valid & persisted
  for (const targetRot of [1, 2, 3, 0]) {
    h.selectInMoveMenu('bench1');
    h.controller.step(1);
    assert.equal(h.pressDoneButton().confirmed, true);
    h.pressDoneButton();
    assert.equal(h.park.structures[0].rotation, targetRot);
    assert.equal(h.park.structures[0].x, 1);
    assert.equal(h.park.structures[0].y, 1);
  }
});

test('Integration check: game.js, HTML entrypoints, and service workers wire shared RotationController cleanly', () => {
  const gameSrc = fs.readFileSync('docs/game.js', 'utf8');
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');
  const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
  const rootSw = fs.readFileSync('sw.js', 'utf8');

  assert.ok(gameSrc.includes('RotationController.createSessionController('), 'game.js must instantiate shared RotationController');
  assert.ok(gameSrc.includes("tool.kind === 'relocate' && tool.structureId && !tool.movingGate"), 'Move rotation must route directly into shared RotationController');
  assert.ok(!gameSrc.includes("if (tool.kind === 'relocate') {\n      state.itemRotation = nextRot;"), 'Old duplicate Move-only rotation branch must be removed');
  assert.ok(gameSrc.includes('rotationController.getToolbarViewState()'), 'updateHud must render toolbar from shared RotationController state');
  assert.ok(docsHtml.includes('<script src="./rotation_controller.js"></script>'), 'docs/index.html must load rotation_controller.js');
  assert.ok(rootHtml.includes('<script src="./docs/rotation_controller.js"></script>'), 'index.html must load docs/rotation_controller.js');
  const docsVer = docsSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  const rootVer = rootSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  assert.ok(docsSw.includes("'./rotation_controller.js'") && docsVer && Number(docsVer[1]) >= 30, 'docs/sw.js must precache rotation_controller.js at v30+');
  assert.ok(rootSw.includes("'./docs/rotation_controller.js'") && rootVer && rootVer[1] === docsVer[1], 'sw.js must precache docs/rotation_controller.js synced with docs/sw.js');
});
