import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

function loadModules() {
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
  vm.runInContext(fs.readFileSync('docs/staff_system.js', 'utf8'), sandbox, { filename: 'docs/staff_system.js' });
  vm.runInContext(fs.readFileSync('docs/render.js', 'utf8'), sandbox, { filename: 'docs/render.js' });
  vm.runInContext(fs.readFileSync('docs/render3d.js', 'utf8'), sandbox, { filename: 'docs/render3d.js' });
  return sandbox.Barkitect;
}

const TEST_CATALOG = {
  PARKS: {
    NEIGHBORHOOD_MEADOW: { id: 'NEIGHBORHOOD_MEADOW', name: 'Neighborhood Meadow' }
  },
  STAFF_ROLES: {
    CLEANER: { role: 'CLEANER', name: 'Park Ranger', hire: 110, wage: 40 },
    SCOOPER: { role: 'SCOOPER', name: 'Scoop Crew', hire: 65, wage: 24 },
    ATTENDANT: { role: 'ATTENDANT', name: 'Ride & Stall Attendant', hire: 95, wage: 32 },
    TRAINER: { role: 'TRAINER', name: 'Dog Trainer', hire: 140, wage: 48 }
  },
  STRUCTURES: {
    BENCH: { type: 'BENCH', w: 1, h: 1, requiresAttendant: false },
    PUPPY_SLIDE: { type: 'PUPPY_SLIDE', w: 2, h: 1, requiresAttendant: true },
    TREAT_STAND: { type: 'TREAT_STAND', w: 1, h: 1, requiresAttendant: true }
  }
};

function makeHelpers() {
  const staffMarketWage = (st) => {
    const def = TEST_CATALOG.STAFF_ROLES[st.role];
    return Math.round((def ? def.wage : 30) * (1 + ((st.level || 1) - 1) * 0.16));
  };
  const staffEffectiveWage = (st) => (typeof st.customWage === 'number' ? st.customWage : staffMarketWage(st));
  const staffMinWage = (st) => Math.max(10, Math.round(staffMarketWage(st) * 0.55));
  const staffMaxWage = (st) => Math.round(staffMarketWage(st) * 1.85);
  return { staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage };
}

function makePark(overrides = {}) {
  return {
    parkId: 'NEIGHBORHOOD_MEADOW',
    unlocked: true,
    admissionFee: 8,
    rating: 2.5,
    entranceTile: { x: 17, y: 23 },
    ownedPlots: [{ px: 1, py: 1 }],
    pathTiles: {},
    fences: {},
    paddocks: [],
    structures: [],
    staff: [],
    visitors: [],
    litter: [],
    popups: [],
    staffFeedbackLog: [],
    unreadStaffFeedback: 0,
    weather: 'SUNNY',
    forecast: ['SUNNY', 'CLOUDY', 'BREEZY'],
    camera: { centerIsoX: 0, centerIsoY: 0, zoom: 1.0, rotationDegrees: 0, pitchDegrees: 38 },
    ...overrides
  };
}

test('1. Morale thresholds map accurately across all 5 states (0..100)', () => {
  const { StaffSystem } = loadModules();
  assert.equal(StaffSystem.getMoraleState(95).label, 'Very Happy');
  assert.equal(StaffSystem.getMoraleState(80).label, 'Very Happy');
  assert.equal(StaffSystem.getMoraleState(79).label, 'Satisfied');
  assert.equal(StaffSystem.getMoraleState(60).label, 'Satisfied');
  assert.equal(StaffSystem.getMoraleState(59).label, 'Unhappy');
  assert.equal(StaffSystem.getMoraleState(40).label, 'Unhappy');
  assert.equal(StaffSystem.getMoraleState(39).label, 'Very Unhappy');
  assert.equal(StaffSystem.getMoraleState(20).label, 'Very Unhappy');
  assert.equal(StaffSystem.getMoraleState(19).label, 'Critical Morale');
  assert.equal(StaffSystem.getMoraleState(0).label, 'Critical Morale');
});

test('2. Expanded dialogue library covers all 4 roles x 5 categories with >= 12 unique lines each (240+ lines) and clean interpolation', () => {
  const { StaffSystem } = loadModules();
  const roles = ['CLEANER', 'SCOOPER', 'ATTENDANT', 'TRAINER'];
  const cats = ['POSITIVE', 'NEGATIVE', 'NEUTRAL', 'URGENT', 'CAREER'];

  let totalLines = 0;
  const globalSeenIds = new Set();

  for (const role of roles) {
    assert.ok(StaffSystem.DIALOGUE_LIBRARY[role], `Missing role ${role}`);
    for (const cat of cats) {
      const list = StaffSystem.DIALOGUE_LIBRARY[role][cat];
      assert.ok(Array.isArray(list), `Missing category ${role}.${cat}`);
      assert.ok(list.length >= 12, `Expected >= 12 lines in ${role}.${cat}, got ${list.length}`);
      const uniqueTexts = new Set(list.map((x) => x.text));
      assert.equal(uniqueTexts.size, list.length, `Duplicate dialogue text inside ${role}.${cat}`);
      for (const item of list) {
        assert.ok(!globalSeenIds.has(item.id), `Duplicate dialogue id ${item.id}`);
        globalSeenIds.add(item.id);
        totalLines++;
      }
    }
  }
  assert.ok(totalLines >= 240, `Expected >= 240 total dialogue lines, got ${totalLines}`);

  // Verify token interpolation & anti-repetition across 10 consecutive selections
  const st = { id: 'emp_test', name: 'Mina', role: 'CLEANER', personality: 'HARDWORKING', recentDialogueIds: [] };
  const ctx = {
    wage: 30, fair: 40, litter: 6, broken: 2, guests: 14,
    weatherLabel: 'sunny', parkName: 'Neighborhood Meadow', rating: '3.2', daysEmployed: 8, staffName: 'Mina'
  };
  const pickedIds = [];
  for (let i = 0; i < 10; i++) {
    const res = StaffSystem.selectDialogueLine(st, 'POSITIVE', ctx, { rng: () => 0.25 });
    assert.ok(res.text && !res.text.includes('{'), `Unreplaced token in dialogue: ${res.text}`);
    pickedIds.push(res.id);
  }
  // All 10 consecutive selections from a 12-line pool must be distinct!
  assert.equal(new Set(pickedIds).size, 10, `Expected 10 unique non-repeating lines, got ${new Set(pickedIds).size}`);
});

test('3. Workplace factors drive morale, trigger sustained pay requests, and accept/decline updates wage & morale cleanly', () => {
  const { StaffSystem } = loadModules();
  const helpers = makeHelpers();
  const park = makePark({
    litter: Array.from({ length: 9 }, (_, i) => ({ id: `l${i}`, fx: 15, fy: 15 })),
    staff: [{
      id: 'emp_sc_1',
      name: 'Sam',
      role: 'SCOOPER',
      level: 1,
      morale: 54,
      customWage: 16, // underpaid vs $24 market
      personality: 'AMBITIOUS',
      hiredDay: 1,
      lowMoraleDays: 0,
      criticalMoraleDays: 0,
      lastPayRequestDay: 0,
      payRequestDeclines: 0,
      resignationWarningDay: 0,
      pendingPayRequest: null,
      recentDialogueIds: []
    }]
  });

  // Day 2: first day of low morale -> morale drops smoothly (capped <= 14), no instant pay request yet (lowMoraleDays === 1)
  const r1 = StaffSystem.processDailyStaffUpdate(park, 2, { catalog: TEST_CATALOG, helpers, rng: () => 0.1 });
  assert.ok(park.staff[0].morale < 54 && park.staff[0].morale >= 40, `Expected bounded morale drop, got ${park.staff[0].morale}`);
  assert.equal(r1.payRequests.length, 0);
  assert.equal(park.staff[0].pendingPayRequest, null);

  // Day 3: sustained low morale (lowMoraleDays === 2) -> triggers pay request!
  const r2 = StaffSystem.processDailyStaffUpdate(park, 3, { catalog: TEST_CATALOG, helpers, rng: () => 0.1 });
  assert.equal(r2.payRequests.length, 1);
  const req = park.staff[0].pendingPayRequest;
  assert.ok(req && req.requestedWage > req.currentWage && req.pctIncrease > 0 && req.reason.length > 10);

  // Day 4: while request is still pending, does NOT create duplicate pay requests
  const r3 = StaffSystem.processDailyStaffUpdate(park, 4, { catalog: TEST_CATALOG, helpers, rng: () => 0.1 });
  assert.equal(r3.payRequests.length, 0);

  // Decline request: morale dips slightly, employee does NOT resign immediately, cooldown applies
  const beforeDeclineMorale = park.staff[0].morale;
  const decRes = StaffSystem.resolvePayRequest(park, 'emp_sc_1', false, 4, { catalog: TEST_CATALOG, helpers, rng: () => 0.5 });
  assert.equal(decRes.ok, true);
  assert.equal(decRes.accepted, false);
  assert.equal(park.staff.length, 1, 'Declining a pay request must not cause instant resignation');
  assert.ok(park.staff[0].morale < beforeDeclineMorale);
  assert.equal(park.staff[0].pendingPayRequest, null);

  // Trigger a new pay request after cooldown (Day 9) and ACCEPT it -> wage updates immediately & morale rises
  park.staff[0].morale = 48;
  park.staff[0].lowMoraleDays = 2;
  const r4 = StaffSystem.processDailyStaffUpdate(park, 9, { catalog: TEST_CATALOG, helpers, rng: () => 0.05 });
  assert.equal(r4.payRequests.length, 1);
  const requestedWage = park.staff[0].pendingPayRequest.requestedWage;
  const beforeAcceptMorale = park.staff[0].morale;
  const accRes = StaffSystem.resolvePayRequest(park, 'emp_sc_1', true, 9, { catalog: TEST_CATALOG, helpers, rng: () => 0.5 });
  assert.equal(accRes.ok, true);
  assert.equal(accRes.accepted, true);
  assert.equal(park.staff[0].customWage, requestedWage);
  assert.equal(helpers.staffEffectiveWage(park.staff[0]), requestedWage);
  assert.ok(park.staff[0].morale > beforeAcceptMorale, 'Accepting pay request must boost morale');
  assert.equal(park.staff[0].pendingPayRequest, null);
});

test('4. Sustained critical morale (<20%) issues warning first, then resigns after >=2 days and clears structure assignment', () => {
  const { StaffSystem } = loadModules();
  const helpers = makeHelpers();
  const park = makePark({
    structures: [
      { id: 'st_ride_1', type: 'PUPPY_SLIDE', x: 15, y: 15, rotation: 0, isBroken: false, condition: 100, assignedAttendantId: 'emp_att_1' },
      { id: 'st_stand_2', type: 'TREAT_STAND', x: 18, y: 15, rotation: 0, isBroken: false, condition: 100, assignedAttendantId: null },
      { id: 'st_stand_3', type: 'TREAT_STAND', x: 20, y: 15, rotation: 0, isBroken: false, condition: 100, assignedAttendantId: null }
    ],
    staff: [{
      id: 'emp_att_1',
      name: 'Taylor',
      role: 'ATTENDANT',
      level: 1,
      morale: 18,
      customWage: 18, // severely underpaid vs $32
      personality: 'EASILY_FRUSTRATED',
      hiredDay: 1,
      lowMoraleDays: 3,
      criticalMoraleDays: 0,
      lastPayRequestDay: 2,
      payRequestDeclines: 1,
      resignationWarningDay: 0,
      pendingPayRequest: null,
      assignedStructureId: 'st_ride_1',
      recentDialogueIds: []
    }]
  });

  // Day 3 (criticalMoraleDays -> 1): no warning or quit yet
  const d3 = StaffSystem.processDailyStaffUpdate(park, 3, { catalog: TEST_CATALOG, helpers, rng: () => 0.5 });
  assert.equal(d3.warnings.length, 0);
  assert.equal(d3.resignations.length, 0);
  assert.equal(park.staff.length, 1);

  // Day 4 (criticalMoraleDays -> 2): issues Resignation Warning FIRST, does NOT resign yet
  const d4 = StaffSystem.processDailyStaffUpdate(park, 4, { catalog: TEST_CATALOG, helpers, rng: () => 0.5 });
  assert.equal(d4.warnings.length, 1);
  assert.equal(d4.resignations.length, 0);
  assert.equal(park.staff.length, 1);
  assert.equal(park.staff[0].resignationWarningDay, 4);

  // Day 5 (1 day after warning, criticalMoraleDays -> 3): still gives player time to recover
  const d5 = StaffSystem.processDailyStaffUpdate(park, 5, { catalog: TEST_CATALOG, helpers, rng: () => 0.5 });
  assert.equal(d5.resignations.length, 0);
  assert.equal(park.staff.length, 1);

  // Day 6 (2 full days after warning, criticalMoraleDays -> 4): employee resigns cleanly!
  const d6 = StaffSystem.processDailyStaffUpdate(park, 6, { catalog: TEST_CATALOG, helpers, rng: () => 0.5 });
  assert.equal(d6.resignations.length, 1);
  assert.equal(d6.resignations[0].staffId, 'emp_att_1');
  assert.equal(park.staff.length, 0, 'Resigned employee must be removed from roster');
  assert.equal(park.structures[0].assignedAttendantId, null, 'Resigned employee must be unassigned from structures');
});

test('5. SaveCore v2 persists all new staff morale, personality, pay request, warning & dialogue fields without duplication', () => {
  const { SaveCore } = loadModules();
  const state = {
    cash: 1450,
    dayNumber: 12,
    dayProgress: 0.4,
    simSpeed: 1,
    elapsedSec: 120,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    tutorialStep: 12,
    tutorialV2: true,
    tutorialIntroConfirmed: true,
    claimedTutorialRewards: SaveCore.TUTORIAL_STEP_IDS,
    parks: {
      NEIGHBORHOOD_MEADOW: makePark({
        structures: [{ id: 'b1', type: 'BENCH', x: 16, y: 16, rotation: 3, tier: 2, condition: 95, isBroken: false, price: 0 }],
        staff: [{
          id: 'emp_save_1',
          name: 'Riley',
          role: 'CLEANER',
          level: 2,
          duty: 'REPAIRS',
          morale: 42,
          personality: 'PRACTICAL',
          hiredDay: 4,
          lastFeedbackDay: 10,
          lowMoraleDays: 3,
          criticalMoraleDays: 0,
          lastPayRequestDay: 11,
          payRequestDeclines: 1,
          resignationWarningDay: 0,
          customWage: 36,
          pendingPayRequest: {
            id: 'payreq_11',
            currentWage: 36,
            requestedWage: 46,
            pctIncrease: 28,
            reason: 'Below market pay ($36 vs $46/day).',
            createdDay: 11,
            moraleAtRequest: 42
          },
          recentDialogueIds: ['cl_neg_1', 'cl_car_1'],
          lastMoraleFactors: ['Below market pay ($36 vs $46/day)']
        }]
      })
    }
  };

  const env = SaveCore.createCanonicalEnvelope(state, 5);
  const parsed = SaveCore.validateAndMigrateSavePayload(JSON.stringify(env));
  assert.equal(parsed.ok, true);
  const loadedPark = parsed.stateData.parks.NEIGHBORHOOD_MEADOW;
  assert.equal(loadedPark.structures[0].rotation, 3);
  assert.equal(loadedPark.staff.length, 1);

  const st = loadedPark.staff[0];
  assert.equal(st.personality, 'PRACTICAL');
  assert.equal(st.hiredDay, 4);
  assert.equal(st.morale, 42);
  assert.equal(st.lowMoraleDays, 3);
  assert.equal(st.lastPayRequestDay, 11);
  assert.equal(st.payRequestDeclines, 1);
  assert.ok(st.pendingPayRequest);
  assert.equal(st.pendingPayRequest.requestedWage, 46);
  assert.equal(st.pendingPayRequest.pctIncrease, 28);
  assert.deepEqual(Array.from(st.recentDialogueIds), ['cl_neg_1', 'cl_car_1']);
  assert.deepEqual(Array.from(st.lastMoraleFactors), ['Below market pay ($36 vs $46/day)']);

  // Legacy Android save migration assigns valid personality & safe defaults
  const legacySave = {
    cash: 500,
    dayNumber: 5,
    parks: [{
      parkId: 'meadow',
      unlocked: true,
      staff: [{ id: 'leg_1', name: 'Casey', role: 'ranger', level: 1, morale: 65, fx: 16, fy: 16 }]
    }]
  };
  const mig = SaveCore.validateAndMigrateSavePayload(legacySave);
  assert.equal(mig.ok, true);
  const migEmp = mig.stateData.parks.NEIGHBORHOOD_MEADOW.staff[0];
  assert.equal(migEmp.role, 'CLEANER');
  assert.ok(typeof migEmp.personality === 'string' && migEmp.personality.length > 0);
  assert.equal(migEmp.pendingPayRequest, null);
  assert.equal(migEmp.lowMoraleDays, 0);
});

test('6. Independent rotate mode activates construction grid, hides static mesh for live preview, and rotates Bench 360 degrees', () => {
  const { ParkRenderer, ParkWebGLRenderer } = loadModules();
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'rotate', structureId: 'b1' } }), true);
  assert.equal(ParkRenderer.isConstructionGridActive({ isPhotoMode: false, tool: { kind: 'inspect' } }), false);

  const renderer3d = Object.create(ParkWebGLRenderer.prototype);
  const park = makePark({
    structures: [{ id: 'b1', type: 'BENCH', x: 16, y: 16, rotation: 0, tier: 1, condition: 100 }]
  });
  const keyInspect = renderer3d.computeStaticKey(park, { tool: { kind: 'inspect' } }, false, false);
  const keyRotate = renderer3d.computeStaticKey(park, { tool: { kind: 'rotate', structureId: 'b1' } }, false, false);
  assert.notEqual(keyInspect, keyRotate, 'computeStaticKey must invalidate static GPU cache when entering rotate mode');

  // Verify all 4 Bench orientations produce 4 distinct backrest positions in 3D
  const backrests = [];
  for (let rot = 0; rot < 4; rot++) {
    const ops = [];
    const batch = {
      addCapsule(x0, y0, z0, x1, y1, z1) { ops.push({ x0, y0, z0, x1, y1, z1 }); },
      addCylinder() {},
      addCone() {},
      addEllipsoid() {},
      addCastShadow() {}
    };
    renderer3d.addStructure3D(batch, batch, { id: 'b1', type: 'BENCH', x: 16, y: 16, rotation: rot, tier: 1, condition: 100 }, TEST_CATALOG.STRUCTURES.BENCH, 0, [], 1);
    const topBackrest = ops.find((o) => Math.abs(o.z0 - 0.51) < 0.01);
    assert.ok(topBackrest, `Missing Bench backrest capsule for rotation ${rot}`);
    backrests.push(`${((topBackrest.x0 + topBackrest.x1) * 0.5).toFixed(2)},${((topBackrest.y0 + topBackrest.y1) * 0.5).toFixed(2)}`);
  }
  assert.equal(new Set(backrests).size, 4, `Bench must have 4 distinct orientations, got ${backrests.join(' | ')}`);
});

test('7. Source integration check: hireConfirm, independent rotate controls, collision messaging, and HTML/SW sync', () => {
  const gameSrc = fs.readFileSync('docs/game.js', 'utf8');
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');
  const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
  const rootSw = fs.readFileSync('sw.js', 'utf8');

  // Staff purchase confirmation checks
  assert.ok(gameSrc.includes("kind === 'hireConfirm'"), 'Missing hireConfirm modal');
  assert.ok(gameSrc.includes('Are you sure you want to hire this staff member?'), 'Missing confirmation prompt copy');
  assert.ok(gameSrc.includes('hireConfirmInFlight'), 'Missing double-click hire lock');
  assert.ok(gameSrc.includes('requestHireStaff('), 'Missing requestHireStaff entrypoint');
  assert.ok(gameSrc.includes('Insufficient Funds:'), 'Missing insufficient funds explanation');

  // Independent rotation checks
  assert.ok(gameSrc.includes('id="insp-rotate"'), 'Missing Rotate button in structure inspector');
  assert.ok(gameSrc.includes('function enterRotateMode('), 'Missing enterRotateMode');
  assert.ok(gameSrc.includes('function confirmRotateMode('), 'Missing confirmRotateMode');
  assert.ok(gameSrc.includes('function cancelRotateMode('), 'Missing cancelRotateMode');
  assert.ok(gameSrc.includes('Cannot rotate here — the new orientation would collide with another object.'), 'Missing clear rotation collision error');

  // Staff pay request & resignation integration checks
  assert.ok(gameSrc.includes("kind === 'staffPayRequest'"), 'Missing staffPayRequest modal');
  assert.ok(gameSrc.includes('StaffSystem.processDailyStaffUpdate('), 'Missing daily StaffSystem update in onNewDay');
  assert.ok(gameSrc.includes('StaffSystem.resolvePayRequest('), 'Missing pay request resolution');

  // HTML & SW sync checks
  assert.ok(docsHtml.includes('./staff_system.js'), 'docs/index.html missing staff_system.js');
  assert.ok(rootHtml.includes('./docs/staff_system.js'), 'index.html missing docs/staff_system.js');
  assert.ok(docsHtml.includes('id="rotate-ccw-btn"') && docsHtml.includes('id="rotate-cancel-btn"'), 'docs/index.html missing rotate banner buttons');
  assert.ok(rootHtml.includes('id="rotate-ccw-btn"') && rootHtml.includes('id="rotate-cancel-btn"'), 'index.html missing rotate banner buttons');
  assert.ok(docsSw.includes('./staff_system.js'), 'docs/sw.js missing staff_system.js');
  assert.ok(rootSw.includes('./docs/staff_system.js'), 'sw.js missing docs/staff_system.js');
});

test('8. Unified top rotation bar replaces duplicate right-side controls and unused dependencies/assets are cleaned up', () => {
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');
  const stylesCss = fs.readFileSync('docs/styles.css', 'utf8');
  const gameSrc = fs.readFileSync('docs/game.js', 'utf8');
  const gradleKts = fs.readFileSync('app/build.gradle.kts', 'utf8');

  // Duplicate right-side rotation pill & secondary move-rotate button are completely removed
  for (const [name, text] of [
    ['docs/index.html', docsHtml],
    ['index.html', rootHtml],
    ['docs/styles.css', stylesCss],
    ['docs/game.js', gameSrc]
  ]) {
    assert.ok(!text.includes('tool-context-pill'), `${name} still references removed tool-context-pill`);
    assert.ok(!text.includes('tool-rotate-item'), `${name} still references removed tool-rotate-item`);
    assert.ok(!text.includes('tool-cancel-btn'), `${name} still references removed tool-cancel-btn`);
    assert.ok(!text.includes('move-rotate-btn'), `${name} still references removed move-rotate-btn`);
  }

  // Rotation menu appears ONLY after user selects Rotate on an item + tap-object-to-rotate works
  assert.ok(gameSrc.includes("if (state.tool.kind === 'rotate' && state.tool.structureId)"), 'Rotation menu must be gated strictly on selected rotate target');
  assert.ok(!gameSrc.includes("else if (state.tool.kind === 'structure')"), 'Rotation menu must not appear in structure build mode');
  assert.ok(gameSrc.includes('if (hitOrig || hitPreview)'), 'Missing tap-object-to-rotate footprint hit check');
  assert.ok(gameSrc.includes('if (rotCcwBtn) rotCcwBtn.onclick = () => tryRotateActivePlacement(-1);'), 'Missing unified CCW rotate binding');
  assert.ok(gameSrc.includes('if (rotCwBtn) rotCwBtn.onclick = () => tryRotateActivePlacement(1);'), 'Missing unified CW rotate binding');

  // New Barkitect blueprint app icons replaced cleanly and old launcher drawable removed
  const fgXml = fs.readFileSync('app/src/main/res/drawable/ic_launcher_foreground.xml', 'utf8');
  const bgXml = fs.readFileSync('app/src/main/res/drawable/ic_launcher_background.xml', 'utf8');
  assert.ok(fgXml.includes('@drawable/barkitect_blueprint_icon'), 'Adaptive foreground should reference new blueprint icon');
  assert.ok(bgXml.includes('#1B4679'), 'Adaptive background should match blueprint navy hex');
  assert.ok(fs.existsSync('app/src/main/res/drawable/barkitect_blueprint_icon.jpg'), 'Missing new blueprint drawable');
  assert.ok(!fs.existsSync('app/src/main/res/drawable/barkitect_icon_1795553126921.jpg'), 'Old launcher drawable should be removed');

  // Unused Android dependencies are commented out and activity-ktx is active
  assert.ok(gradleKts.includes('implementation(libs.androidx.activity.ktx)'), 'Missing lean activity-ktx dependency');
  assert.ok(!/^\s*implementation\(libs\.androidx\.compose\.material\.icons\.extended\)/m.test(gradleKts), 'Unused material-icons-extended should be commented out');
  assert.ok(!/^\s*implementation\(libs\.androidx\.compose\.material3\)/m.test(gradleKts), 'Unused compose-material3 should be commented out');
  assert.ok(!/^\s*implementation\(libs\.kotlinx\.coroutines\.android\)/m.test(gradleKts), 'Unused coroutines-android should be commented out');

  // Redundant assets, dead theme files, unused native fonts, and old screenshots are removed
  const removedPaths = [
    'app/src/main/java/com/example/ui/theme/Color.kt',
    'app/src/main/java/com/example/ui/theme/Theme.kt',
    'app/src/main/java/com/example/ui/theme/Type.kt',
    'app/src/main/res/font/fredoka.ttf',
    'app/src/main/res/font/jetbrains_mono.ttf',
    'app/src/main/res/font/plus_jakarta_sans.ttf',
    'app/src/main/res/drawable/tex_park_brick.jpg',
    'app/src/main/res/drawable/tex_park_grass.jpg',
    'app/src/main/res/drawable/tex_park_stone.jpg',
    'app/src/main/res/drawable/tex_park_water.jpg',
    'app/src/main/res/drawable/tex_park_wood.jpg',
    'app/src/main/res/values/colors.xml'
  ];
  for (const rel of removedPaths) {
    assert.ok(!fs.existsSync(rel), `Expected redundant file to be removed: ${rel}`);
  }
  // Authoritative docs/textures remain intact for WebView & PWA
  assert.ok(fs.existsSync('docs/textures/tex_park_grass.jpg'), 'docs/textures/tex_park_grass.jpg must remain intact');
});

test('9. Move+Rotate (direction-free), Save-before-Export, Pause freeze, 3-ban 2x entry (+20% cleanup & 2-day retry), non-clipping hair, and icon toon styling', () => {
  const gameSrc = fs.readFileSync('docs/game.js', 'utf8');
  const charSrc = fs.readFileSync('docs/three_characters.js', 'utf8');
  const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
  const rootSw = fs.readFileSync('sw.js', 'utf8');
  const { SaveCore } = loadModules();

  // 1. Move automatically shows rotate buttons; NO direction/degrees in rotation banner or toast
  assert.ok(gameSrc.includes('const showMoveRotate = !!(s && !state.tool.movingGate);'), 'Move mode must auto-show rotate buttons when a structure is selected');
  assert.ok(gameSrc.includes("if (rotCcw) rotCcw.classList.toggle('hidden', !showMoveRotate);"), 'Move mode must toggle rotCcw visibility');
  assert.ok(gameSrc.includes("if (rotCw) rotCw.classList.toggle('hidden', !showMoveRotate);"), 'Move mode must toggle rotCw visibility');
  assert.ok(!gameSrc.includes('Facing ${rotationLabel('), 'Rotation banner must not show cardinal direction or degrees');
  assert.ok(!gameSrc.includes('to ${rotationLabel('), 'Rotation confirmation toast must not show cardinal direction or degrees');

  // 2. Save Now removed from Settings menu and Export calls saveState(true) before exporting
  assert.ok(!gameSrc.includes('id="btn-save-now"'), 'Save Now button must be removed from Settings menu');
  assert.ok(!gameSrc.includes("getElementById('btn-save-now')"), 'Save Now handler must be removed');
  const exportIdx = gameSrc.indexOf('function exportCurrentSave()');
  assert.ok(exportIdx > 0, 'Missing exportCurrentSave');
  const exportBody = gameSrc.slice(exportIdx, exportIdx + 420);
  const saveIdx = exportBody.indexOf('saveState(true)');
  const buildIdx = exportBody.indexOf('saveController.buildPortableExport(state)');
  assert.ok(saveIdx > 0 && buildIdx > saveIdx, 'exportCurrentSave must call saveState(true) before buildPortableExport');

  // 3. Complete pause freeze: simSpeed === 0 return happens BEFORE state.elapsedSec advances
  const simIdx = gameSrc.indexOf('function simulateTick(dt)');
  assert.ok(simIdx > 0, 'Missing simulateTick');
  const simHead = gameSrc.slice(simIdx, simIdx + 400);
  const pauseRetIdx = simHead.indexOf('if (state.simSpeed === 0) return;');
  const elapsedIdx = simHead.indexOf('state.elapsedSec +=');
  assert.ok(pauseRetIdx > 0 && elapsedIdx > pauseRetIdx, 'state.elapsedSec must not advance while simSpeed === 0 (freezes rides and tail wags)');

  // 4. 3-ban permanent 2x entry option, persona/rating RNG (35-70%), +20% pet cleanup diligence, 2-day retry wait, 2x admission charge
  assert.ok(gameSrc.includes('DOUBLE_ENTRY_BAN_THRESHOLD: 3'), 'Missing 3-ban threshold');
  assert.ok(gameSrc.includes('DOUBLE_ENTRY_MIN_ODDS: 0.35') && gameSrc.includes('DOUBLE_ENTRY_MAX_ODDS: 0.70'), 'Missing 35%-70% double entry RNG bounds');
  assert.ok(gameSrc.includes('DOUBLE_ENTRY_REJECT_WAIT_DAYS: 2'), 'Missing 2-day retry wait on rejection');
  assert.ok(gameSrc.includes('DOUBLE_ENTRY_CLEANUP_BONUS: 0.20'), 'Missing +20% pet cleanup bonus');
  assert.ok(gameSrc.includes('function calculateDoubleEntryOdds('), 'Missing calculateDoubleEntryOdds');
  assert.ok(gameSrc.includes('class="neg-double-entry"'), 'Missing toggleable 2x entry checkbox in Banned appeals UI');
  assert.ok(gameSrc.includes('prof.permanentDoubleEntry = true;'), 'Missing permanentDoubleEntry persistence on acceptance');
  assert.ok(gameSrc.includes('prof.scoopDiligence = Math.min(1.0, (prof.scoopDiligence ?? 0.4) + ENFORCEMENT.DOUBLE_ENTRY_CLEANUP_BONUS);'), 'Missing +20% scoopDiligence boost on 2x acceptance');
  assert.ok(gameSrc.includes('rec.minAppealEligibleDay = state.dayNumber + ENFORCEMENT.DOUBLE_ENTRY_REJECT_WAIT_DAYS;'), 'Missing 2-day cooldown on 2x refusal');
  assert.ok(gameSrc.includes('const fee = isDoublePenalty ? park.admissionFee * 2 : park.admissionFee;'), 'Missing 2x admission charge in spawnVisitor');

  // Verify SaveCore v2 round-trips permanentDoubleEntry on both guestProfiles and active visitors
  const sampleState = {
    cash: 900,
    dayNumber: 15,
    dayProgress: 0.2,
    simSpeed: 1,
    elapsedSec: 50,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    parks: {
      NEIGHBORHOOD_MEADOW: makePark({
        guestProfiles: [{ profileId: 'gp_3ban', ownerName: 'Alex', dogName: 'Biscuit', timesBanned: 3, permanentDoubleEntry: true, scoopDiligence: 0.65 }],
        visitors: [{ id: 'v_3ban', profileId: 'gp_3ban', ownerName: 'Alex', dogName: 'Biscuit', permanentDoubleEntry: true }]
      })
    }
  };
  const saved = SaveCore.validateAndMigrateSavePayload(JSON.stringify(SaveCore.createCanonicalEnvelope(sampleState, 1)));
  assert.equal(saved.ok, true);
  assert.equal(saved.stateData.parks.NEIGHBORHOOD_MEADOW.guestProfiles[0].permanentDoubleEntry, true);
  assert.equal(saved.stateData.parks.NEIGHBORHOOD_MEADOW.guestProfiles[0].scoopDiligence, 0.65);
  assert.equal(saved.stateData.parks.NEIGHBORHOOD_MEADOW.visitors[0].permanentDoubleEntry, true);

  // 5. Icon-matched cel-shaded toon look, dark ink outlines, expressive dog smile/tongue, and non-clipping guest hair clearance
  assert.ok(charSrc.includes('new THREE.MeshToonMaterial('), 'Characters must use MeshToonMaterial cel shading');
  assert.ok(charSrc.includes('B.CelShading.createGradientMap') && charSrc.includes('new THREE.DataTexture(gradData, width, 1'), 'Missing 256x1 anti-aliased 4-band RGB cel gradientMap');
  assert.ok(charSrc.includes("color: new THREE.Color('#2b170b')"), 'Missing warm dark-espresso toon ink outline color');
  assert.ok(charSrc.includes('function addToonOutline('), 'Missing inverted-hull toon outline helper');
  assert.ok(charSrc.includes('dogEyeCatchlight') && charSrc.includes('dogTongue') && charSrc.includes('dogRuff'), 'Missing expressive icon-matched dog features');
  assert.ok(charSrc.includes('function buildOpenFaceShellGeo('), 'Hair crown must use open-face sculpted shell clearing skull rx=0.072/ry=0.094/rz=0.081 without obstructing the face');

  // 6. Service Worker caches synced at >= v30
  const docsVer = docsSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  const rootVer = rootSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  assert.ok(docsVer && Number(docsVer[1]) >= 30, 'docs/sw.js must be at v30 or newer');
  assert.ok(rootVer && rootVer[1] === docsVer[1], 'sw.js must stay synchronized with docs/sw.js');
});

test('10. Two-pass high-quality cel-shading revamp + matte terrain, normalized specular, and far-horizon fog calibration', () => {
  const render3dSrc = fs.readFileSync('docs/render3d.js', 'utf8');
  const charSrc = fs.readFileSync('docs/three_characters.js', 'utf8');
  const render2dSrc = fs.readFileSync('docs/render.js', 'utf8');
  const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
  const rootSw = fs.readFileSync('sw.js', 'utf8');

  // 1. High-resolution 256x1 RGB cel ramp, outgoingLight directSpecular fix, RECIPROCAL_PI normalization & B.CelShading export
  assert.ok(render3dSrc.includes('function createHighQualityCelGradientMap('), 'Missing 256x1 cel gradient generator');
  assert.ok(render3dSrc.includes('function applyHighQualityCelShader('), 'Missing cel toon shader enhancer');
  assert.ok(
    render3dSrc.includes('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.directSpecular + reflectedLight.indirectDiffuse + totalEmissiveRadiance;'),
    'Three.js meshtoon_frag outgoingLight must include reflectedLight.directSpecular for cel specular and Fresnel rim highlights'
  );
  assert.ok(render3dSrc.includes('vec3 normLight = directLight.color * RECIPROCAL_PI;'), 'Cel specular/rim must normalize PI-scaled directLight.color to prevent glare blowout');
  assert.ok(render3dSrc.includes('specStrength: 0.0,') && render3dSrc.includes('verticalRimOnly: true,'), 'Matte worldOpaqueMat must disable flat-ground specular glare and gate rim to vertical silhouettes');
  assert.ok(render3dSrc.includes('new THREE.Fog(0xbfe4dc, 58, 128)'), 'Scene fog must start far beyond playable park (58..128) so zoomed-out views stay crisp');
  assert.ok(render3dSrc.includes('renderer.toneMappingExposure = 0.94;'), 'ACES exposure must stay balanced to preserve rich storybook saturation');
  assert.ok(render3dSrc.includes('B.CelShading = {'), 'render3d.js must export B.CelShading for shared character cel shading');
  assert.ok(!render3dSrc.includes('function loadPhotorealisticTextures('), 'Unused photorealistic texture loader should be removed');

  // 2. Refined world ink outlines & dedicated non-outlined dynFoliage slot (prevents grass/butterfly outline blobs)
  assert.ok(render3dSrc.includes('function createWorldOutlineMaterial('), 'Missing world inverted-hull cel outline shader');
  assert.ok(render3dSrc.includes('this.dynFoliage = new MeshBatch(16000)'), 'Missing non-outlined dynFoliage batch');
  assert.ok(render3dSrc.includes('this.dynFoliageSlot = makeBatchMesh(16000, worldOpaqueMat, false, false, null)'), 'dynFoliageSlot must disable outlines and shadow casting');
  assert.ok(render3dSrc.includes('this.syncBatchToThreeSlot(foliage, this.dynFoliageSlot)'), 'dynFoliage must sync to dynFoliageSlot each frame');

  // 3. Live weather/Golden Hour cel mood syncing across world, translucent water/glass & 3D characters + toon leashes
  assert.ok(render3dSrc.includes('this.charSys.setCelLightingMood(celRimHex, celRimStr + 0.035, celShadowHex, celInkHex)'), 'World renderer must sync character cel lighting mood every frame');
  assert.ok(charSrc.includes('setCelLightingMood(rimColorHex, rimStrength, shadowTintHex, inkColorHex)'), 'ThreeCharacterSystem must implement setCelLightingMood');
  assert.ok(!charSrc.includes('new THREE.MeshStandardMaterial('), 'three_characters.js must use cel-shaded MeshToonMaterial rather than MeshStandardMaterial');

  // 4. Revamped paths (Tier 1-5 borders + corner studs), entrance threshold, and cel sky/clouds
  assert.ok(render3dSrc.includes('Pass 2 cel-shaded walkway borders'), 'Missing Pass 2 path border & corner stud trims');
  assert.ok(render3dSrc.includes('Cel-shaded cobblestone welcome threshold apron'), 'Missing entrance archway threshold apron');
  assert.ok(render2dSrc.includes('Cel-Shaded Storybook Cumulus Clouds'), 'Missing cel-shaded 2D sky clouds');
  assert.ok(render2dSrc.includes('const ridgeInk ='), 'Missing crisp cel ridge contours on 2D distant horizon vistas');

  // 5. Service Workers synced at >= v30
  const docsVer2 = docsSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  const rootVer2 = rootSw.match(/const CACHE_NAME = 'barkitect-pwa-v(\d+)';/);
  assert.ok(docsVer2 && Number(docsVer2[1]) >= 30, 'docs/sw.js must be at v30 or newer');
  assert.ok(rootVer2 && rootVer2[1] === docsVer2[1], 'sw.js must stay synchronized with docs/sw.js');
});

test('11. Unobstructed guest & staff faces, zero bald-spot crown clearance, tilted-back hats, and live mood expressions', () => {
  const THREE = require(path.resolve('docs/vendor/three.min.js'));
  const charSrc = fs.readFileSync('docs/three_characters.js', 'utf8');
  const render3dSrc = fs.readFileSync('docs/render3d.js', 'utf8');

  // Stub minimal 2D canvas context so ThreeCharacterSystem builds real Three.js geometries & textures in Node
  const createdCanvases = [];
  const fakeCtx = () => ({
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; }
  });

  const sandbox = {
    window: { Barkitect: {} },
    document: {
      createElement(tag) {
        if (tag === 'canvas') {
          const cv = { width: 0, height: 0, getContext: fakeCtx };
          createdCanvases.push(cv);
          return cv;
        }
        return {};
      }
    },
    Math,
    Map,
    Set,
    Uint8Array,
    Float32Array,
    console
  };
  vm.runInNewContext(charSrc, sandbox);
  const { ThreeCharacterSystem } = sandbox.window.Barkitect;
  assert.ok(ThreeCharacterSystem, 'ThreeCharacterSystem must export cleanly');

  const scene = new THREE.Scene();
  const sys = new ThreeCharacterSystem(THREE, scene);

  // 1. Verify open-face hair crown & hijab geometries have outward normals, generous top/back clearance, and ZERO front-face intrusion
  const G = sys.assets.geometries;
  for (const key of ['hairCrownFull', 'hairCrownShort', 'hairCrownUnderHat', 'hijabWrap']) {
    const geo = G[key];
    assert.ok(geo, `Missing geometry ${key}`);
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    let maxCrownY = -99;
    let minBackZ = 99;
    let outwardCount = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
      if (y > maxCrownY) maxCrownY = y;
      if (z < minBackZ) minBackZ = z;
      if (x * nx + y * ny + z * nz > 0) outwardCount++;
      // Front face window (brows to chin: |x| < 0.048, -0.045 < y < 0.042, z > 0.055) MUST be 100% clear!
      const blocksFace = Math.abs(x) < 0.048 && y > -0.045 && y < 0.042 && z > 0.055;
      assert.equal(blocksFace, false, `${key} vertex (${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}) must not intrude into front face!`);
    }
    assert.ok(maxCrownY >= 0.102, `${key} crown top (${maxCrownY.toFixed(3)}) must clear cranium ry=0.094 (zero bald spots)`);
    assert.ok(minBackZ <= -0.088, `${key} back (${minBackZ.toFixed(3)}) must clear cranium -rz=-0.081 (zero rear bald spots)`);
    assert.ok(outwardCount / pos.count > 0.95, `${key} vertex normals must face outward`);
  }

  // 2. Verify all 8 guest styles AND staff roles (CLEANER & capped staff) keep front eyes/nose/mouth 100% unobstructed in headPivot local space
  const testCases = [
    ...Array.from({ length: 8 }, (_, style) => ({ id: `g_${style}`, cfg: { seed: 2 + style * 3, skinIdx: style % 5, hairColIdx: style % 4, hairStyleIdx: style, shirtIdx: style, staffRole: null } })),
    { id: 'st_cleaner', cfg: { seed: 4, skinIdx: 2, hairColIdx: 1, hairStyleIdx: 0, staffRole: 'CLEANER', staffColor: '#22c55e' } },
    { id: 'st_trainer', cfg: { seed: 7, skinIdx: 3, hairColIdx: 2, hairStyleIdx: 1, staffRole: 'TRAINER', staffColor: '#3b82f6' } }
  ];

  const vTmp = new THREE.Vector3();
  const invHead = new THREE.Matrix4();
  for (const tc of testCases) {
    sys.beginFrame();
    sys.syncHuman(tc.id, tc.cfg, 0, 0, 0, 0, 0, false, false, false, 'CLOUDY', 'happy');
    const rig = sys.humans.get(tc.id);
    const bodyPivot = rig.root.children[0];
    // Find headPivot (child of upperPivot holding cranium mesh with G.humanHead)
    let headPivot = null;
    let craniumMesh = null;
    bodyPivot.traverse((obj) => {
      if (obj.isMesh && !obj.userData.isToonOutline && obj.geometry === G.humanHead) {
        craniumMesh = obj;
        headPivot = obj.parent;
      }
    });
    assert.ok(headPivot && craniumMesh, `Missing headPivot/cranium for ${tc.id}`);

    // Verify dynamic Happy / Neutral / Upset mood switching swaps cached face materials cleanly
    const happyMat = craniumMesh.material;
    assert.equal(happyMat.map.image.width, 512, 'Face texture must use 512x256 (2:1 equirectangular ratio)');
    assert.equal(happyMat.map.image.height, 256, 'Face texture must use 512x256 (2:1 equirectangular ratio)');

    sys.syncHuman(tc.id, tc.cfg, 0, 0, 0, 0, 0, false, false, false, 'CLOUDY', 'neutral');
    const neutralMat = craniumMesh.material;
    assert.notEqual(neutralMat, happyMat, 'Neutral mood must switch to distinct face material');

    sys.syncHuman(tc.id, tc.cfg, 0, 0, 0, 0, 0, false, false, false, 'CLOUDY', 'upset');
    const upsetMat = craniumMesh.material;
    assert.notEqual(upsetMat, happyMat, 'Upset mood must switch to distinct face material');
    assert.notEqual(upsetMat, neutralMat, 'Upset mood must differ from neutral face material');

    // Check every non-cranium, non-nose, non-ear, non-outline mesh under headPivot for face-window intrusion
    rig.root.updateMatrixWorld(true);
    invHead.copy(headPivot.matrixWorld).invert();
    headPivot.traverse((obj) => {
      if (!obj.isMesh || obj.userData.isToonOutline) return;
      if (obj.geometry === G.humanHead || obj.geometry === G.noseBridge || obj.geometry === G.earFlat) return;
      const pAttr = obj.geometry.attributes.position;
      for (let i = 0; i < pAttr.count; i++) {
        vTmp.fromBufferAttribute(pAttr, i).applyMatrix4(obj.matrixWorld).applyMatrix4(invHead);
        const blocksFace = Math.abs(vTmp.x) < 0.044 && vTmp.y > -0.040 && vTmp.y < 0.032 && vTmp.z > 0.062;
        assert.equal(
          blocksFace,
          false,
          `${tc.id} headwear/hair mesh intruded into face at (${vTmp.x.toFixed(3)}, ${vTmp.y.toFixed(3)}, ${vTmp.z.toFixed(3)})`
        );
      }
    });
  }

  // 3. Verify render3d.js wires live guestMood and staffMood into syncHuman
  assert.ok(render3dSrc.includes('const guestMood = isRiding'), 'render3d.js must compute live guestMood');
  assert.ok(render3dSrc.includes('const staffMood = stMorale < 35'), 'render3d.js must compute live staffMood');
  assert.ok(render3dSrc.includes("park.weather || 'SUNNY', guestMood"), 'render3d.js must pass guestMood to syncHuman');
  assert.ok(render3dSrc.includes("park.weather || 'SUNNY', staffMood"), 'render3d.js must pass staffMood to syncHuman');
});




