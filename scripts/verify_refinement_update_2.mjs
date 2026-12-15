import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

function loadEngineModules() {
  const sandbox = {
    window: {},
    document: { createElement: () => ({ getContext: () => null }) },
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
    Error,
    Float32Array,
    Uint8Array,
    Uint16Array,
    Int32Array
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('docs/nav.js', 'utf8'), sandbox, { filename: 'docs/nav.js' });
  vm.runInContext(fs.readFileSync('docs/save_system.js', 'utf8'), sandbox, { filename: 'docs/save_system.js' });
  vm.runInContext(fs.readFileSync('docs/render.js', 'utf8'), sandbox, { filename: 'docs/render.js' });
  vm.runInContext(fs.readFileSync('docs/render3d.js', 'utf8'), sandbox, { filename: 'docs/render3d.js' });
  return sandbox.Barkitect;
}

function makePark() {
  return {
    parkId: 'NEIGHBORHOOD_MEADOW',
    unlocked: true,
    ownedPlots: [{ px: 1, py: 1 }], // tiles x: 12..23, y: 12..23
    entranceTile: { x: 17, y: 23 },
    pathTiles: {},
    fences: {},
    paddocks: [],
    structures: [],
    visitors: [],
    staff: [],
    litter: [],
    popups: [],
    camera: { centerIsoX: 0, centerIsoY: 0, zoom: 1.0, rotationDegrees: 45, pitchDegrees: 32 }
  };
}

function addFenceBox(park, x0, y0, width, height, { skipBottomRightEdge = false, gateBottomRight = false } = {}) {
  for (let dx = 0; dx < width; dx++) {
    park.fences[`${x0 + dx},${y0},H`] = { x: x0 + dx, y: y0, horizontal: true, tier: 1, isGate: false };
    const isLast = dx === width - 1;
    if (isLast && skipBottomRightEdge) continue;
    park.fences[`${x0 + dx},${y0 + height},H`] = {
      x: x0 + dx,
      y: y0 + height,
      horizontal: true,
      tier: 1,
      isGate: isLast && gateBottomRight
    };
  }
  for (let dy = 0; dy < height; dy++) {
    park.fences[`${x0},${y0 + dy},V`] = { x: x0, y: y0 + dy, horizontal: false, tier: 1, isGate: false };
    park.fences[`${x0 + width},${y0 + dy},V`] = { x: x0 + width, y: y0 + dy, horizontal: false, tier: 1, isGate: false };
  }
}

function makeMockBatch() {
  const ops = [];
  return {
    ops,
    addCapsule(x0, y0, z0, x1, y1, z1, r0, r1, segs, col) {
      ops.push({ kind: 'capsule', x0, y0, z0, x1, y1, z1, col });
    },
    addCylinder(cx, cy, z0, r0, r1, h, segs, col) {
      ops.push({ kind: 'cylinder', cx, cy, z0, h, col });
    },
    addCone(cx, cy, z0, r, h, segs, col, topCol, yaw) {
      ops.push({ kind: 'cone', cx, cy, z0, yaw, col });
    },
    addEllipsoid(cx, cy, cz, rx, ry, rz) {
      ops.push({ kind: 'ellipsoid', cx, cy, cz, rx, ry, rz });
    },
    addTorus(cx, cy, cz, r, tube) {
      ops.push({ kind: 'torus', cx, cy, cz, r, tube });
    },
    addBox(cx, cy, z0, sx, sy, sz) {
      ops.push({ kind: 'box', cx, cy, z0, sx, sy, sz });
    },
    addSweptTube(fn, steps) {
      const pts = [];
      for (let i = 0; i <= 2; i++) pts.push(fn(i / 2));
      ops.push({ kind: 'sweptTube', pts });
    },
    addSculptedSlideChute(fn) {
      ops.push({ kind: 'slideChute', p0: fn(0), p1: fn(1) });
    },
    addCastShadow(cx, cy) {
      ops.push({ kind: 'shadow', cx, cy });
    },
    addDog() {}
  };
}

test('1. Enclosure validation enforces connected 2x3 or 3x2 area and rejects undersized or disconnected shapes', () => {
  const { ParkNav } = loadEngineModules();

  // 1x6 skinny strip (6 tiles but width is only 1 -> rejected!)
  const pSkinny = makePark();
  addFenceBox(pSkinny, 14, 14, 1, 6);
  const rSkinny = ParkNav.evaluateGatePrerequisite(pSkinny);
  assert.equal(rSkinny.unlocked, false);
  assert.equal(rSkinny.reason, 'too_small');
  assert.match(rSkinny.feedbackMessage, /2×3|2x3/);

  // 2x2 closed loop -> rejected with diagnostic dimensions
  const p2x2 = makePark();
  addFenceBox(p2x2, 14, 14, 2, 2);
  const r2x2 = ParkNav.evaluateGatePrerequisite(p2x2);
  assert.equal(r2x2.unlocked, false);
  assert.equal(r2x2.reason, 'too_small');
  assert.equal(r2x2.bestBounds.width, 2);
  assert.equal(r2x2.bestBounds.height, 2);

  // 2x3 closed loop -> unlocked!
  const p2x3 = makePark();
  addFenceBox(p2x3, 14, 14, 2, 3);
  const r2x3 = ParkNav.evaluateGatePrerequisite(p2x3);
  assert.equal(r2x3.unlocked, true);
  assert.equal(r2x3.reason, 'closed_loop');
  assert.equal(r2x3.bestBounds.width, 2);
  assert.equal(r2x3.bestBounds.height, 3);

  // 3x2 closed loop -> unlocked!
  const p3x2 = makePark();
  addFenceBox(p3x2, 14, 14, 3, 2);
  const r3x2 = ParkNav.evaluateGatePrerequisite(p3x2);
  assert.equal(r3x2.unlocked, true);
  assert.equal(r3x2.reason, 'closed_loop');
  assert.equal(r3x2.bestBounds.width, 3);
  assert.equal(r3x2.bestBounds.height, 2);

  // 3x2 with 1-gap doorway -> unlocked with suggested gate edge!
  const p3x2Gap = makePark();
  addFenceBox(p3x2Gap, 14, 14, 3, 2, { skipBottomRightEdge: true });
  const r3x2Gap = ParkNav.evaluateGatePrerequisite(p3x2Gap);
  assert.equal(r3x2Gap.unlocked, true);
  assert.equal(r3x2Gap.reason, 'one_gap_perimeter');
  assert.ok(r3x2Gap.suggestedGateEdges.includes('16,16,H'));

  // computePaddocks rejects 2x2 with gate, accepts 2x3 with gate
  const pSmallPaddock = makePark();
  addFenceBox(pSmallPaddock, 14, 14, 2, 2, { gateBottomRight: true });
  assert.equal(ParkNav.computePaddocks(pSmallPaddock).length, 0);

  const pValidPaddock = makePark();
  addFenceBox(pValidPaddock, 14, 14, 2, 3, { gateBottomRight: true });
  const validPads = ParkNav.computePaddocks(pValidPaddock);
  assert.equal(validPads.length, 1);
  assert.equal(validPads[0].tiles.length, 6);
  assert.equal(validPads[0].bounds.width, 2);
  assert.equal(validPads[0].bounds.height, 3);
});

test('2. Tutorial reward ledger persists across save/load/export/import, migrates legacy saves, and clears only on reset', () => {
  const { SaveCore } = loadEngineModules();
  const storageMap = new Map();
  const storage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k)
  };
  const ctrl = SaveCore.createPersistenceController({ storage, nativeBridge: null });

  const state = {
    cash: 650,
    dayNumber: 3,
    simSpeed: 1,
    tutorialStep: 4,
    tutorialV2: true,
    tutorialIntroConfirmed: true,
    claimedTutorialRewards: ['gate_income', 'camera_3d', 'paths', 'fences', 'fences', 'invalid_id'],
    parks: { NEIGHBORHOOD_MEADOW: makePark() }
  };

  assert.equal(ctrl.save(state).ok, true);
  const loaded = ctrl.loadInitial();
  assert.equal(loaded.found, true);
  // Deduplicated and validated against canonical TUTORIAL_STEP_IDS
  assert.deepEqual(Array.from(loaded.stateData.claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths', 'fences']);

  // Replay Tutorial scenario: tutorialStep drops to 0, but claimedTutorialRewards stays intact!
  const replayed = { ...loaded.stateData, tutorialStep: 0, tutorialIntroConfirmed: false };
  const exported = ctrl.buildPortableExport(replayed);
  const reimported = SaveCore.validateAndMigrateSavePayload(exported.json);
  assert.equal(reimported.ok, true);
  assert.equal(reimported.stateData.tutorialStep, 0);
  assert.deepEqual(Array.from(reimported.stateData.claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths', 'fences']);

  // Legacy save without claimedTutorialRewards auto-marks steps < tutorialStep
  const legacyV1 = {
    cash: 500,
    dayNumber: 5,
    tutorialStep: 5,
    tutorialV2: true,
    parks: { NEIGHBORHOOD_MEADOW: makePark() }
  };
  const migrated = SaveCore.validateAndMigrateSavePayload(JSON.stringify(legacyV1));
  assert.equal(migrated.ok, true);
  assert.deepEqual(Array.from(migrated.stateData.claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths', 'fences', 'amenities']);

  // Reset Game clears claimedTutorialRewards
  const fresh = {
    cash: 0,
    dayNumber: 1,
    simSpeed: 0,
    tutorialStep: 0,
    tutorialV2: true,
    tutorialIntroConfirmed: false,
    claimedTutorialRewards: [],
    parks: { NEIGHBORHOOD_MEADOW: makePark() }
  };
  assert.equal(ctrl.resetAllAndSaveFresh(fresh).ok, true);
  const afterReset = ctrl.loadInitial();
  assert.deepEqual(Array.from(afterReset.stateData.claimedTutorialRewards), []);
});

test('3. 4-way Bench rotation and asymmetric 3D structures produce 4 distinct orientations and persist cleanly', () => {
  const { ParkWebGLRenderer, StructureRotation, SaveCore } = loadEngineModules();
  const renderer = Object.create(ParkWebGLRenderer.prototype);
  renderer.useThree = false;
  renderer.charSys = null;

  // Verify pure rotation math cycles 0 -> 1 -> 2 -> 3 -> 0
  assert.deepEqual(Array.from(StructureRotation.rotateLocalOffset(1, 0, 0)), [1, 0]);
  assert.deepEqual(Array.from(StructureRotation.rotateLocalOffset(1, 0, 1)), [0, 1]);
  assert.deepEqual(Array.from(StructureRotation.rotateLocalOffset(1, 0, 2)), [-1, 0]);
  assert.deepEqual(Array.from(StructureRotation.rotateLocalOffset(1, 0, 3)), [0, -1]);
  assert.equal(StructureRotation.normalizeStructureRotation(-1), 3);
  assert.equal(StructureRotation.normalizeStructureRotation(5), 1);

  // Render BENCH at rotations 0, 1, 2, 3 and verify 4 distinct backrest positions!
  const benchDef = { type: 'BENCH', w: 1, h: 1, swatch: '#b45309' };
  const backrestSignatures = new Set();
  for (let rot = 0; rot < 4; rot++) {
    const batch = makeMockBatch();
    const trans = makeMockBatch();
    renderer.addStructure3D(
      batch,
      trans,
      { id: 'b1', type: 'BENCH', x: 15, y: 15, rotation: rot, tier: 2, isBroken: false },
      benchDef,
      0,
      [],
      1
    );
    const backrestCapsules = batch.ops.filter((op) => op.kind === 'capsule' && op.col === '#92400e');
    assert.equal(backrestCapsules.length, 3, `Expected 3 backrest slats for rotation ${rot}`);
    const sig = backrestCapsules.map((c) => `${c.x0.toFixed(2)},${c.y0.toFixed(2)}->${c.x1.toFixed(2)},${c.y1.toFixed(2)}`).join('|');
    backrestSignatures.add(sig);
  }
  assert.equal(backrestSignatures.size, 4, 'BENCH must produce 4 distinct 3D orientations for rotations 0, 1, 2, 3');

  // Verify other asymmetric structures rotate across all 4 orientations cleanly
  const defs = [
    { type: 'WASTE_STATION', w: 1, h: 1, swatch: '#15803d' },
    { type: 'TREAT_STAND', w: 1, h: 1, swatch: '#ef4444' },
    { type: 'BALL_LAUNCHER', w: 1, h: 1, swatch: '#84cc16' },
    { type: 'COFFEE_CART', w: 2, h: 1, swatch: '#78350f' },
    { type: 'PUPPY_SLIDE', w: 3, h: 2, swatch: '#ef4444' }
  ];
  for (const def of defs) {
    for (let rot = 0; rot < 4; rot++) {
      const batch = makeMockBatch();
      const trans = makeMockBatch();
      renderer.addStructure3D(
        batch,
        trans,
        { id: `s_${def.type}_${rot}`, type: def.type, x: 14, y: 14, rotation: rot, tier: 1, isBroken: false },
        def,
        0.5,
        [],
        1
      );
      assert.ok(batch.ops.length > 0, `${def.type} rotation ${rot} produced no geometry`);
    }
  }

  // Verify BENCH rotation persists across SaveCore v2 serialization
  const park = makePark();
  park.structures.push({
    id: 'bench_rot3', type: 'BENCH', x: 16, y: 16, rotation: 3, tier: 2, condition: 100
  });
  const env = SaveCore.createCanonicalEnvelope({ cash: 100, dayNumber: 1, parks: { NEIGHBORHOOD_MEADOW: park } }, 1);
  const parsed = SaveCore.validateAndMigrateSavePayload(JSON.stringify(env));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.stateData.parks.NEIGHBORHOOD_MEADOW.structures[0].rotation, 3);
});

test('4. Construction grid activates automatically during build/fence/path/move modes and hides during inspect/photo mode', () => {
  const { ParkRenderer } = loadEngineModules();
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'inspect' } }), false);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: true, tool: { kind: 'structure', type: 'BENCH' } }), false);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'structure', type: 'BENCH' } }), true);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'relocate', structureId: 's1' } }), true);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'fence', tier: 1, isGate: false } }), true);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'path', tier: 1 } }), true);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'bulldoze' } }), true);

  // Smoke-test renderOverlay2D with construction grid enabled on a mock 2D context
  let strokeCalls = 0;
  const mockCtx = {
    clearRect() {},
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    fillRect() {},
    fillText() {},
    fill() {},
    stroke() { strokeCalls++; },
    createRadialGradient() { return { addColorStop() {} }; },
    createLinearGradient() { return { addColorStop() {} }; }
  };
  const park = makePark();
  park.structures.push({ id: 'b1', type: 'BENCH', x: 15, y: 15, rotation: 1, tier: 1, condition: 100 });
  const state = {
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    elapsedSec: 1.5,
    isPhotoMode: false,
    goldenHour: false,
    tool: { kind: 'structure', type: 'BENCH' },
    ghost: { tile: { x: 16, y: 16 }, valid: true },
    itemRotation: 1,
    inspector: null,
    parks: { NEIGHBORHOOD_MEADOW: park }
  };
  const catalog = { STRUCTURES: { BENCH: { w: 1, h: 1, isPaidRide: false, requiresAttendant: false } } };
  ParkRenderer.renderOverlay2D(mockCtx, 1280, 720, state, catalog);
  assert.ok(strokeCalls >= 4, 'Expected construction grid + outer park boundary + placement footprint strokes');
});

test('5. Game logic wiring verifies PauseManager, tutorial Back/Next, tutorial item moving, and rotation collision protection', () => {
  const gameJs = fs.readFileSync('docs/game.js', 'utf8');
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');

  // Tutorial UI elements in both HTML files
  for (const [label, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    assert.ok(html.includes('id="tutorial-visual-hint"'), `${label} missing #tutorial-visual-hint`);
    assert.ok(html.includes('id="tutorial-back-btn"'), `${label} missing #tutorial-back-btn`);
    assert.ok(html.includes('id="tutorial-next-btn"'), `${label} missing #tutorial-next-btn`);
    assert.ok(html.includes('id="tutorial-review-pill"'), `${label} missing #tutorial-review-pill`);
    assert.ok(html.includes('id="portrait-rotate-overlay"'), `${label} missing #portrait-rotate-overlay`);
  }

  // Fencing 2x3 tutorial copy + SVG diagram
  assert.ok(gameJs.includes('at least 2 tiles wide and 3 tiles long'));
  assert.ok(gameJs.includes('Min 2×3 (or 3×2) connected yard'));

  // Tutorial Back/Next navigation & reward deduplication
  assert.ok(gameJs.includes('function navigateTutorialBack()'));
  assert.ok(gameJs.includes('function navigateTutorialNext()'));
  assert.ok(gameJs.includes('function claimTutorialRewardOnce(spec)'));
  assert.ok(gameJs.includes('function isTutorialRewardClaimed(stepId)'));

  // Allowing selecting & moving previously placed structures during active tutorial
  assert.ok(gameJs.includes("if (tool && tool.kind === 'relocate')"));
  assert.ok(gameJs.includes("(!introPaused && k === 'relocate' && hasStructures)"));

  // Centralized PauseManager for build/move/fence/path auto-pause and speed restoration
  assert.ok(gameJs.includes('const PauseManager = {'));
  assert.ok(gameJs.includes('isBuildTool: isBuildPauseTool'));
  assert.ok(gameJs.includes('syncForToolChange(prevTool, nextTool)'));
  assert.ok(gameJs.includes('state.preBuildSpeed'));

  // Rotation collision validation & clear feedback messages (unified in RotationController)
  const rotationControllerJs = fs.readFileSync('docs/rotation_controller.js', 'utf8');
  assert.ok(gameJs.includes('function evaluateStructurePlacement('));
  assert.ok(gameJs.includes('function tryRotateActivePlacement()'));
  assert.ok(gameJs.includes('RotationController.createSessionController('));
  assert.ok(rotationControllerJs.includes('Cannot rotate here — the new orientation would collide with another object.'));
  assert.ok(rotationControllerJs.includes('Cannot rotate here — the new orientation extends outside the buildable park area.'));
});

test('6. Landscape orientation is enforced across AndroidManifest, MainActivity, PWA manifests, and web portrait guard', () => {
  const manifestXml = fs.readFileSync('app/src/main/AndroidManifest.xml', 'utf8');
  const mainActivityKt = fs.readFileSync('app/src/main/java/com/example/MainActivity.kt', 'utf8');
  const docsManifest = JSON.parse(fs.readFileSync('docs/manifest.webmanifest', 'utf8'));
  const rootManifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
  const gameJs = fs.readFileSync('docs/game.js', 'utf8');

  assert.ok(manifestXml.includes('android:screenOrientation="sensorLandscape"'), 'AndroidManifest missing sensorLandscape');
  assert.ok(mainActivityKt.includes('ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE'), 'MainActivity missing sensorLandscape enforcement');
  assert.ok(mainActivityKt.includes('override fun onConfigurationChanged'), 'MainActivity missing onConfigurationChanged inset refresh');
  assert.equal(docsManifest.orientation, 'landscape');
  assert.equal(rootManifest.orientation, 'landscape');
  assert.ok(gameJs.includes('function syncOrientationGuard('));
  assert.ok(gameJs.includes('function tryLockLandscapeOrientation()'));
  assert.ok(gameJs.includes("screen.orientation.lock('landscape')"));
});
