import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

const docsHtml = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const docsSw = fs.readFileSync(path.join(DOCS_DIR, 'sw.js'), 'utf8');
const rootSw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

const LOAD_SCRIPTS = [
  'nav.js',
  'save_system.js',
  'staff_system.js',
  'rotation_controller.js',
  'render.js',
  'ball_launcher_fetch.js',
  'barkedore.js',
  'viewport.js',
  'loading_screen.js',
  'game.js'
].filter((file) => fs.existsSync(path.join(DOCS_DIR, file)));

function createGameEnv(htmlSource = docsHtml) {
  const dom = new JSDOM(htmlSource, {
    url: 'https://vulgatron.github.io/Barkitect-Tycoon/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  const { document } = window;

  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });
  Object.defineProperty(window.navigator, 'deviceMemory', { value: 8, configurable: true });
  Object.defineProperty(window.navigator, 'hardwareConcurrency', { value: 8, configurable: true });
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: 0, configurable: true });
  window.navigator.vibrate = () => true;

  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.requestAnimationFrame = () => 1;
  window.cancelAnimationFrame = () => {};
  window.setInterval = () => 1;
  window.clearInterval = () => {};

  const noopCtx = {
    save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, fill() {},
    arc() {}, ellipse() {}, roundRect() {}, rect() {}, fillText() {}, strokeText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    setTransform() {}, scale() {}, translate() {}, rotate() {},
    measureText(t) { return { width: String(t || '').length * 7 }; }
  };
  window.HTMLCanvasElement.prototype.getContext = function getContext() {
    return noopCtx;
  };

  for (const file of LOAD_SCRIPTS) {
    let code = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8');
    if (file === 'game.js') {
      code = code.replace(
        '  B.CrowdCapacity = {',
        `  B.__s7aHooks = {
    getState: () => state,
    CATALOG,
    activePark: () => activePark(),
    rebuildNav: () => rebuildNav(),
    getNavCache: () => navCache,
    assignAttendants: (p) => assignAttendants(p),
    simulateTick: (dt) => simulateTick(dt),
    getStaffRuntimeTarget: (st) => getStaffRuntimeTarget(st),
    structureNeedsRepair: (s) => structureNeedsRepair(s),
    classifyStaffAlerts: (p) => classifyStaffAlerts(p),
    evaluateWeeklyStaffFeedback: (p, day) => evaluateWeeklyStaffFeedback(p, day),
    evaluateStaffPay: (st) => evaluateStaffPay(st),
    staffMarketWage: (st) => staffMarketWage(st),
    syncLiveHudBadges: (p) => syncLiveHudBadges(p),
    updateBannedBadges: (p) => updateBannedBadges(p),
    updateHud: () => updateHud(),
    updateTutorialUI: () => updateTutorialUI(),
    buildBarkedoreContext: (p) => buildBarkedoreContext(p),
    saveState: (silent, opts) => saveState(silent, opts)
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const hooks = window.Barkitect.__s7aHooks;
  hooks.getState().tutorialStep = -1;
  hooks.getState().tutorialIntroConfirmed = true;
  hooks.getState().simSpeed = 1;
  hooks.updateTutorialUI();
  return {
    dom,
    window,
    document,
    B: window.Barkitect,
    hooks
  };
}

function setupOpenPark(env) {
  const { hooks } = env;
  const park = hooks.activePark();
  const state = hooks.getState();
  state.simSpeed = 1;
  park.weather = 'SUNNY';
  park.visitors = [];
  park.structures = [];
  park.staff = [];
  park.litter = [];
  park.fences = {};
  park.paddocks = [];
  park.paths = [];
  park.unreadSocial = 0;
  park.bannedGuests = [];
  // Lay a generous walkable plaza around the default Neighborhood Meadow parcel (12..23, 12..23)
  for (let x = 13; x <= 22; x++) {
    for (let y = 13; y <= 22; y++) {
      park.paths.push({ x, y, type: 'GRAVEL' });
    }
  }
  hooks.rebuildNav();
  return park;
}

function makeStaff(overrides = {}) {
  return {
    id: overrides.id || `st_${Math.random().toString(36).slice(2, 7)}`,
    name: overrides.name || 'Casey',
    role: overrides.role || 'SCOOPER',
    level: overrides.level || 1,
    duty: overrides.duty || 'FLOATING',
    morale: typeof overrides.morale === 'number' ? overrides.morale : 82,
    personality: overrides.personality || 'CHEERFUL',
    hiredDay: overrides.hiredDay || 1,
    lastFeedbackDay: overrides.lastFeedbackDay || 0,
    lowMoraleDays: overrides.lowMoraleDays || 0,
    criticalMoraleDays: overrides.criticalMoraleDays || 0,
    lastPayRequestDay: overrides.lastPayRequestDay || 0,
    payRequestDeclines: overrides.payRequestDeclines || 0,
    resignationWarningDay: overrides.resignationWarningDay || 0,
    pendingPayRequest: overrides.pendingPayRequest || null,
    recentDialogueIds: overrides.recentDialogueIds || [],
    lastMoraleFactors: overrides.lastMoraleFactors || [],
    fx: typeof overrides.fx === 'number' ? overrides.fx : 17.5,
    fy: typeof overrides.fy === 'number' ? overrides.fy : 17.5,
    path: overrides.path || [],
    assignedStructureId: overrides.assignedStructureId || null,
    ...(typeof overrides.customWage === 'number' ? { customWage: overrides.customWage } : {})
  };
}

function makeStruct(overrides = {}) {
  return {
    id: overrides.id || `s_${Math.random().toString(36).slice(2, 7)}`,
    type: overrides.type || 'PUPPY_SLIDE',
    x: overrides.x ?? 16,
    y: overrides.y ?? 16,
    rot: overrides.rot ?? 0,
    tier: overrides.tier ?? 1,
    condition: typeof overrides.condition === 'number' ? overrides.condition : 100,
    isBroken: !!overrides.isBroken,
    assignedAttendantId: overrides.assignedAttendantId || null,
    waitingTier: 1,
    usesToday: 0,
    revToday: 0,
    totalUses: 0,
    totalRevenue: 0,
    queueAbandonmentsToday: 0
  };
}

function fenceBoxAroundStructure(navCache, park, s, w, h) {
  const mk = (x1, y1, x2, y2) => navCache.edgeBetween(x1, y1, x2, y2);
  for (let x = s.x; x < s.x + w; x++) {
    park.fences[mk(x, s.y, x, s.y - 1)] = { type: 'WOOD_FENCE' };
    park.fences[mk(x, s.y + h - 1, x, s.y + h)] = { type: 'WOOD_FENCE' };
  }
  for (let y = s.y; y < s.y + h; y++) {
    park.fences[mk(s.x, y, s.x - 1, y)] = { type: 'WOOD_FENCE' };
    park.fences[mk(s.x + w - 1, y, s.x + w, y)] = { type: 'WOOD_FENCE' };
  }
}

test('S7A-1. [S7-B1] Assigned Attendant reaches booth, stays stationed for 60+ simulated seconds, and returns if displaced without random patrol interference', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, window } = env;

  const ride = makeStruct({ id: 'ride_booth', type: 'TREAT_STAND', x: 18, y: 18 });
  park.structures.push(ride);

  const assignedAtt = makeStaff({ id: 'att_assigned', name: 'Mina', role: 'ATTENDANT', fx: 14.5, fy: 14.5 });
  const idleAtt = makeStaff({ id: 'att_idle', name: 'Toby', role: 'ATTENDANT', fx: 21.5, fy: 21.5 });
  park.staff.push(assignedAtt, idleAtt);

  hooks.rebuildNav();
  hooks.assignAttendants(park);
  assert.equal(ride.assignedAttendantId, 'att_assigned');
  assert.equal(assignedAtt.assignedStructureId, 'ride_booth');
  assert.equal(idleAtt.assignedStructureId, null);

  const boothTiles = hooks.getNavCache().interactionTilesByStruct.get(ride.id);
  assert.ok(boothTiles && boothTiles.length > 0, 'Ride must have reachable booth tiles');
  const boothTile = boothTiles[0];

  // Deterministic RNG: always < simDt * 0.5 (0.05) on patrol check, and varies tile pick so unassigned patrols visibly
  const origRandom = window.Math.random;
  let rngTick = 0;
  window.Math.random = () => {
    rngTick++;
    return rngTick % 2 === 1 ? 0.001 : ((rngTick * 0.13) % 0.99);
  };
  try {
    const idleStartX = idleAtt.fx;
    const idleStartY = idleAtt.fy;
    let unassignedMoved = false;

    // Let assigned attendant walk to booth (up to 15 simulated seconds)
    for (let i = 0; i < 150; i++) {
      hooks.simulateTick(0.1);
      if (Math.hypot(idleAtt.fx - idleStartX, idleAtt.fy - idleStartY) > 0.5) {
        unassignedMoved = true;
      }
    }
    assert.equal(Math.floor(assignedAtt.fx), boothTile.x, 'Assigned attendant must arrive at booth X');
    assert.equal(Math.floor(assignedAtt.fy), boothTile.y, 'Assigned attendant must arrive at booth Y');

    // Now simulate 65 additional seconds and verify zero wandering off booth
    for (let i = 0; i < 650; i++) {
      hooks.simulateTick(0.1);
      assert.equal(Math.floor(assignedAtt.fx), boothTile.x, `Assigned attendant drifted off booth X at tick ${i}`);
      assert.equal(Math.floor(assignedAtt.fy), boothTile.y, `Assigned attendant drifted off booth Y at tick ${i}`);
      assert.equal(assignedAtt.path.length, 0, `Assigned attendant must not receive patrol paths at tick ${i}`);
      if (Math.hypot(idleAtt.fx - idleStartX, idleAtt.fy - idleStartY) > 0.5) {
        unassignedMoved = true;
      }
    }
    assert.equal(unassignedMoved, true, 'Unassigned attendant must preserve existing patrol behavior');

    // Displace assigned attendant away from booth and verify clean return without patrol overwrite
    assignedAtt.fx = 14.5;
    assignedAtt.fy = 21.5;
    assignedAtt.path = [];
    hooks.simulateTick(0.1);
    assert.ok(assignedAtt.path.length > 0, 'Displaced assigned attendant must compute return path');
    const destStep = assignedAtt.path[assignedAtt.path.length - 1];
    assert.equal(destStep.x, boothTile.x, 'Return path destination X must be booth tile (not overwritten by patrol)');
    assert.equal(destStep.y, boothTile.y, 'Return path destination Y must be booth tile (not overwritten by patrol)');

    for (let i = 0; i < 120; i++) hooks.simulateTick(0.1);
    assert.equal(Math.floor(assignedAtt.fx), boothTile.x, 'Displaced attendant must return to booth X');
    assert.equal(Math.floor(assignedAtt.fy), boothTile.y, 'Displaced attendant must return to booth Y');
  } finally {
    window.Math.random = origRandom;
  }
});

test('S7A-2. [S7-B2] Multiple Scoopers/Cleaners distribute across litter piles across ticks without duplicate dispatch and without polluting serialized staff objects', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const sc1 = makeStaff({ id: 'sc_1', name: 'Scout', role: 'SCOOPER', fx: 14.5, fy: 14.5 });
  const sc2 = makeStaff({ id: 'sc_2', name: 'Bree', role: 'SCOOPER', fx: 14.5, fy: 15.5 });
  const cl1 = makeStaff({ id: 'cl_1', name: 'Ranger', role: 'CLEANER', duty: 'CLEANING', fx: 15.5, fy: 14.5 });
  park.staff.push(sc1, sc2, cl1);

  // Place 3 distinct distant litter piles (all far enough so staff must walk across multiple ticks)
  park.litter.push(
    { id: 'lit_a', fx: 21.5, fy: 14.5 },
    { id: 'lit_b', fx: 21.5, fy: 18.5 },
    { id: 'lit_c', fx: 21.5, fy: 21.5 }
  );

  // Tick 1: all 3 dispatch to 3 distinct litter piles
  hooks.simulateTick(0.1);
  const t1 = hooks.getStaffRuntimeTarget(sc1).litterId;
  const t2 = hooks.getStaffRuntimeTarget(sc2).litterId;
  const t3 = hooks.getStaffRuntimeTarget(cl1).litterId;
  assert.ok(t1 && t2 && t3, `All 3 staff must claim a litter target (${t1}, ${t2}, ${t3})`);
  assert.equal(new Set([t1, t2, t3]).size, 3, 'All 3 staff must claim distinct litter targets on tick 1');

  // Tick 2..5: add a 4th idle Scooper with only 3 already-claimed piles -> must NOT double-claim any claimed pile!
  const sc3 = makeStaff({ id: 'sc_3', name: 'Extra', role: 'SCOOPER', fx: 16.5, fy: 14.5 });
  park.staff.push(sc3);
  for (let i = 0; i < 4; i++) {
    hooks.simulateTick(0.1);
    const extraTarget = hooks.getStaffRuntimeTarget(sc3).litterId;
    assert.equal(extraTarget, null, '4th Scooper must NOT claim a litter pile already claimed by an active walking staff member');
  }

  // Runtime target tracking must not attach persistent keys to staff objects
  for (const st of park.staff) {
    assert.equal('litterId' in st, false, 'Staff object must not contain serialized litterId');
    assert.equal('repairStructId' in st, false, 'Staff object must not contain serialized repairStructId');
    assert.equal('targetLitterId' in st, false, 'Staff object must not contain targetLitterId');
  }

  // Simulate until all 3 litter piles are cleaned, then verify all claims are released
  for (let i = 0; i < 80; i++) hooks.simulateTick(0.1);
  assert.equal(park.litter.length, 0, 'All 3 litter piles must be cleaned');
  for (const st of park.staff) {
    assert.equal(hooks.getStaffRuntimeTarget(st).litterId, null, `Litter claim must be released for ${st.id}`);
  }
});

test('S7A-3. [S7-B3] Cleaners prioritise isBroken first, then lowest condition, then nearest distance, and do not duplicate repair dispatch', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // Put mildly worn structure FIRST in array, more worn SECOND, and genuinely broken LAST (further away)
  const sWornMild = makeStruct({ id: 's_mild', type: 'BENCH', x: 15, y: 15, condition: 68, isBroken: false });
  const sWornHeavy = makeStruct({ id: 's_heavy', type: 'BENCH', x: 16, y: 19, condition: 35, isBroken: false });
  const sBrokenFar = makeStruct({ id: 's_broken', type: 'BENCH', x: 21, y: 21, condition: 45, isBroken: true });
  const sWornHeavyCloser = makeStruct({ id: 's_heavy_near', type: 'BENCH', x: 15, y: 17, condition: 35, isBroken: false });
  park.structures.push(sWornMild, sWornHeavy, sBrokenFar, sWornHeavyCloser);
  hooks.rebuildNav();

  const cl1 = makeStaff({ id: 'cl_1', role: 'CLEANER', duty: 'REPAIRS', fx: 13.5, fy: 15.5 });
  const cl2 = makeStaff({ id: 'cl_2', role: 'CLEANER', duty: 'REPAIRS', fx: 13.5, fy: 16.5 });
  const cl3 = makeStaff({ id: 'cl_3', role: 'CLEANER', duty: 'REPAIRS', fx: 13.5, fy: 17.5 });
  park.staff.push(cl1, cl2, cl3);

  hooks.simulateTick(0.1);

  assert.equal(
    hooks.getStaffRuntimeTarget(cl1).repairStructId,
    's_broken',
    'First Cleaner must prioritise genuinely broken structure even when it is last in array and farthest'
  );
  assert.equal(
    hooks.getStaffRuntimeTarget(cl2).repairStructId,
    's_heavy_near',
    'Second Cleaner must pick most damaged unclaimed structure with nearest distance tie-breaker'
  );
  assert.equal(
    hooks.getStaffRuntimeTarget(cl3).repairStructId,
    's_heavy',
    'Third Cleaner must pick next most damaged unclaimed structure without duplicating cl1/cl2 targets'
  );
});

test('S7A-4. [S7-B3] Cleaners skip path-blocked / unreachable repair targets and repair reachable alternatives', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // Put a broken, completely fenced-off structure FIRST in array
  const sBlocked = makeStruct({ id: 's_blocked', type: 'BENCH', x: 15, y: 15, condition: 0, isBroken: true });
  const sReachable = makeStruct({ id: 's_reachable', type: 'BENCH', x: 20, y: 20, condition: 55, isBroken: false });
  park.structures.push(sBlocked, sReachable);
  fenceBoxAroundStructure(hooks.getNavCache(), park, sBlocked, 1, 1);
  hooks.rebuildNav();

  assert.equal(hooks.getNavCache().interactionTilesByStruct.get('s_blocked').length, 0, 's_blocked must have 0 reachable tiles');
  assert.ok(hooks.getNavCache().interactionTilesByStruct.get('s_reachable').length > 0, 's_reachable must be reachable');

  const cl = makeStaff({ id: 'cl_1', role: 'CLEANER', duty: 'REPAIRS', fx: 18.5, fy: 18.5 });
  park.staff.push(cl);

  hooks.simulateTick(0.1);
  assert.equal(
    hooks.getStaffRuntimeTarget(cl).repairStructId,
    's_reachable',
    'Cleaner must skip unreachable broken structure and select reachable damaged alternative'
  );

  // Simulate until repaired
  let reachedFullCondition = false;
  for (let i = 0; i < 60; i++) {
    hooks.simulateTick(0.1);
    if (sReachable.condition === 100) reachedFullCondition = true;
  }
  assert.equal(reachedFullCondition, true, 'Reachable damaged structure must be repaired to 100%');
  assert.ok(sReachable.condition >= 95, `Reachable damaged structure should stay near 100% after repair (got ${sReachable.condition})`);
  assert.equal(sReachable.isBroken, false);
  assert.equal(hooks.getStaffRuntimeTarget(cl).repairStructId, null, 'Repair claim must be released after completion');
});

test('S7A-5. [S7-B2 & S7-B3] Litter and repair claims are released immediately when targets disappear, are repaired externally, or duty changes', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const s1 = makeStruct({ id: 's_rep1', type: 'BENCH', x: 21, y: 21, condition: 40, isBroken: true });
  const s2 = makeStruct({ id: 's_rep2', type: 'BENCH', x: 21, y: 14, condition: 50, isBroken: false });
  park.structures.push(s1, s2);
  park.litter.push({ id: 'lit_x', fx: 21.5, fy: 17.5 });
  hooks.rebuildNav();

  const cl = makeStaff({ id: 'cl_1', role: 'CLEANER', duty: 'REPAIRS', fx: 14.5, fy: 14.5 });
  const sc = makeStaff({ id: 'sc_1', role: 'SCOOPER', fx: 14.5, fy: 17.5 });
  park.staff.push(cl, sc);

  hooks.simulateTick(0.1);
  assert.equal(hooks.getStaffRuntimeTarget(cl).repairStructId, 's_rep1');
  assert.equal(hooks.getStaffRuntimeTarget(sc).litterId, 'lit_x');

  // 1. Emergency-repair s_rep1 externally + remove lit_x externally -> claims release and pivot cleanly
  s1.condition = 100;
  s1.isBroken = false;
  park.litter = [];
  hooks.simulateTick(0.1);
  assert.equal(hooks.getStaffRuntimeTarget(sc).litterId, null, 'Disappeared litter must release Scooper claim');
  assert.equal(hooks.getStaffRuntimeTarget(cl).repairStructId, 's_rep2', 'Externally fixed structure must release claim and pivot to s_rep2');

  // 2. Switch Cleaner duty to CLEANING -> repair claim must release immediately
  cl.duty = 'CLEANING';
  park.litter.push({ id: 'lit_y', fx: 20.5, fy: 15.5 });
  hooks.simulateTick(0.1);
  assert.equal(hooks.getStaffRuntimeTarget(cl).repairStructId, null, 'Switching Cleaner to CLEANING must release repair claim');
  assert.equal(hooks.getStaffRuntimeTarget(cl).litterId, 'lit_y', 'Cleaner switched to CLEANING must immediately pick up litter');
});

test('S7A-6. [S7-B9] Floating Cleaner uses consistent <70 and isBroken repair-priority threshold', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  assert.equal(hooks.structureNeedsRepair({ condition: 70, isBroken: false }), false);
  assert.equal(hooks.structureNeedsRepair({ condition: 69, isBroken: false }), true);
  assert.equal(hooks.structureNeedsRepair({ condition: 85, isBroken: true }), true);

  // Case A: Structure at condition 67 (between old 65 and 70 thresholds) + litter present -> Floating Cleaner prioritizes repair
  const s67 = makeStruct({ id: 's_67', type: 'BENCH', x: 20, y: 20, condition: 67, isBroken: false });
  park.structures.push(s67);
  park.litter.push({ id: 'lit_1', fx: 16.5, fy: 16.5 });
  hooks.rebuildNav();

  const floatingCl = makeStaff({ id: 'cl_float', role: 'CLEANER', duty: 'FLOATING', fx: 14.5, fy: 14.5 });
  park.staff.push(floatingCl);
  hooks.simulateTick(0.1);
  assert.equal(
    hooks.getStaffRuntimeTarget(floatingCl).repairStructId,
    's_67',
    'Floating Cleaner must prioritise condition=67 repair over litter (consistent <70 threshold)'
  );
  assert.equal(hooks.getStaffRuntimeTarget(floatingCl).litterId, null);

  // Case B: Structure at condition 75 with isBroken=true -> still prioritised over litter
  s67.condition = 75;
  s67.isBroken = true;
  floatingCl.path = [];
  hooks.simulateTick(0.1);
  assert.equal(
    hooks.getStaffRuntimeTarget(floatingCl).repairStructId,
    's_67',
    'Floating Cleaner must prioritise isBroken=true regardless of condition'
  );

  // Case C: Structure healthy (condition 70, isBroken=false) -> Floating Cleaner cleans litter
  s67.condition = 70;
  s67.isBroken = false;
  floatingCl.path = [];
  hooks.simulateTick(0.1);
  assert.equal(hooks.getStaffRuntimeTarget(floatingCl).repairStructId, null);
  assert.equal(
    hooks.getStaffRuntimeTarget(floatingCl).litterId,
    'lit_1',
    'Floating Cleaner must clean litter once no reachable structure needs repair'
  );
});

test('S7A-7. [S7-B7] HUD staff badge and Barkedore Park Pulse align on <30 warning and <20 critical thresholds', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, document, B } = env;

  const badge = document.getElementById('badge-staff');
  const pullDot = document.getElementById('rail-pull-dot');

  const checkPulse = () => {
    const ctx = hooks.buildBarkedoreContext(park);
    const res = B.Barkedore.analyzeParkPulse(park, hooks.CATALOG, ctx);
    const list = Array.isArray(res) ? res : (res && Array.isArray(res.issues) ? res.issues : []);
    return list.find((i) => i.id === 'staff_alerts') || null;
  };

  // 1. Morale 30 -> healthy (no HUD alert, no Barkedore alert)
  const st = makeStaff({ id: 'st_morale', name: 'Nora', role: 'CLEANER', morale: 30 });
  park.staff = [st];
  hooks.syncLiveHudBadges(park);
  hooks.updateBannedBadges(park);
  assert.equal(badge.classList.contains('alert'), false, 'Morale 30 must not trigger HUD alert');
  assert.equal(badge.textContent, '1');
  assert.equal(badge.dataset.severity, 'none');
  assert.equal(pullDot.classList.contains('hidden'), true);
  assert.equal(checkPulse(), null, 'Morale 30 must not trigger Barkedore staff_alerts');

  // 2. Morale 25 (<30, >=20) -> WARNING on both HUD and Barkedore
  st.morale = 25;
  hooks.syncLiveHudBadges(park);
  hooks.updateBannedBadges(park);
  const warnPulse = checkPulse();
  assert.equal(badge.classList.contains('alert'), true, 'Morale 25 must trigger HUD staff badge');
  assert.equal(badge.classList.contains('warn'), true, 'Morale 25 must use warn severity style');
  assert.equal(badge.dataset.severity, 'warn');
  assert.equal(badge.textContent, '!1');
  assert.equal(pullDot.classList.contains('hidden'), false, 'Morale 25 must light up rail-pull-dot');
  assert.ok(warnPulse, 'Morale 25 must trigger Barkedore staff_alerts');
  assert.equal(warnPulse.severity, 'warn', 'Morale 25 Barkedore severity must be warn');

  // 3. Morale 19 (<20) -> CRITICAL on both HUD and Barkedore
  st.morale = 19;
  hooks.syncLiveHudBadges(park);
  hooks.updateBannedBadges(park);
  const critPulse = checkPulse();
  assert.equal(badge.classList.contains('alert'), true, 'Morale 19 must trigger HUD staff alert');
  assert.equal(badge.classList.contains('warn'), false, 'Morale 19 must NOT be downgraded to warn');
  assert.equal(badge.dataset.severity, 'critical');
  assert.equal(badge.textContent, '!1');
  assert.equal(pullDot.classList.contains('hidden'), false);
  assert.ok(critPulse, 'Morale 19 must trigger Barkedore staff_alerts');
  assert.equal(critPulse.severity, 'critical', 'Morale 19 Barkedore severity must be critical');
  assert.ok(critPulse.text.includes('critical morale'), 'Morale 19 Barkedore copy should reflect critical morale');

  // 4. Pending pay request at morale 65 -> WARNING on both HUD and Barkedore
  st.morale = 65;
  st.pendingPayRequest = { id: 'pr_1', currentWage: 48, requestedWage: 54, fairWage: 48, pctIncrease: 13 };
  hooks.syncLiveHudBadges(park);
  hooks.updateBannedBadges(park);
  const payPulse = checkPulse();
  assert.equal(badge.classList.contains('alert'), true);
  assert.equal(badge.classList.contains('warn'), true);
  assert.equal(badge.dataset.severity, 'warn');
  assert.ok(payPulse && payPulse.severity === 'warn');

  // 5. Resignation warning at morale 25 -> CRITICAL on both HUD and Barkedore
  st.morale = 25;
  st.pendingPayRequest = null;
  st.resignationWarningDay = 4;
  hooks.syncLiveHudBadges(park);
  hooks.updateBannedBadges(park);
  const resignPulse = checkPulse();
  assert.equal(badge.classList.contains('alert'), true);
  assert.equal(badge.classList.contains('warn'), false);
  assert.equal(badge.dataset.severity, 'critical');
  assert.ok(resignPulse && resignPulse.severity === 'critical');
});

test('S7A-8. [S7-B11] Fallback evaluateWeeklyStaffFeedback uses strict ratio > 1.15 for GENEROUS matching StaffSystem and evaluateStaffPay', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // Pick a role+level whose market wage is cleanly divisible by 20:
  // TRAINER Lvl 4 => 70 + 30 = $100/day; exact 1.15x = $115/day, above 1.15x = $116/day
  const stExact = makeStaff({ id: 'st_exact115', name: 'Exact', role: 'TRAINER', level: 4, customWage: 115, morale: 70 });
  const stAbove = makeStaff({ id: 'st_above115', name: 'Above', role: 'TRAINER', level: 4, customWage: 116, morale: 70 });

  assert.equal(hooks.staffMarketWage(stExact), 100);
  assert.equal(hooks.evaluateStaffPay(stExact).tier, 'FAIR', 'evaluateStaffPay treats exact 1.15 as FAIR');
  assert.equal(hooks.evaluateStaffPay(stAbove).tier, 'GENEROUS', 'evaluateStaffPay treats 1.16 as GENEROUS');

  park.staff = [stExact, stAbove];
  park.staffFeedbackLog = [];
  hooks.evaluateWeeklyStaffFeedback(park, 7);

  const exactEntry = park.staffFeedbackLog.find((f) => f.staffId === 'st_exact115');
  const aboveEntry = park.staffFeedbackLog.find((f) => f.staffId === 'st_above115');
  assert.ok(exactEntry && aboveEntry, 'Both staff members must log fallback feedback');
  assert.equal(exactEntry.category, 'MORALE', 'Exact 1.15 ratio must NOT be classified as GENEROUS WAGE praise');
  assert.equal(stExact.morale, 73, 'Exact 1.15 ratio receives regular +3 morale, not +8 generous wage bonus');
  assert.equal(aboveEntry.category, 'WAGE', 'Ratio 1.16 (> 1.15) must be classified as GENEROUS WAGE praise');
  assert.equal(stAbove.morale, 78, 'Ratio 1.16 (> 1.15) receives +8 generous wage bonus');
});

test('S7A-9. [S7-B11] Fallback evaluateWeeklyStaffFeedback retains up to 48 feedback entries (matching StaffSystem)', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // Seed 45 existing feedback entries + 6 eligible staff -> 51 total -> must cap at 48 (not 32)
  park.staffFeedbackLog = Array.from({ length: 45 }, (_, i) => ({
    id: `seed_${i}`,
    staffId: `old_${i}`,
    staffName: `Old${i}`,
    role: 'SCOOPER',
    day: 1,
    sentiment: 'POSITIVE',
    category: 'MORALE',
    message: 'Seeded entry'
  }));
  park.staff = Array.from({ length: 6 }, (_, i) =>
    makeStaff({ id: `new_${i}`, name: `New${i}`, role: 'SCOOPER', lastFeedbackDay: 0 })
  );

  hooks.evaluateWeeklyStaffFeedback(park, 7);
  assert.equal(park.staffFeedbackLog.length, 48, 'Fallback feedback log must retain exactly 48 entries');
});

test('S7A-10. Save compatibility (SCHEMA_VERSION=2, zero runtime target or loyalty leakage, exact Stage 7B/7C persistent keys only) and root/docs SW v56 parity', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;

  assert.equal(B.SaveCore.SCHEMA_VERSION, 2, 'SCHEMA_VERSION must remain 2');

  // Create active runtime claims on a Scooper and Cleaner, then serialize via SaveCore
  const broken = makeStruct({ id: 's_brk', type: 'BENCH', x: 21, y: 21, condition: 20, isBroken: true });
  park.structures.push(broken);
  park.litter.push({ id: 'lit_save', fx: 21.5, fy: 15.5 });
  const sc = makeStaff({ id: 'sc_save', role: 'SCOOPER', fx: 14.5, fy: 15.5 });
  const cl = makeStaff({ id: 'cl_save', role: 'CLEANER', duty: 'REPAIRS', fx: 14.5, fy: 21.5 });
  park.staff.push(sc, cl);
  hooks.rebuildNav();
  hooks.simulateTick(0.1);

  assert.equal(hooks.getStaffRuntimeTarget(sc).litterId, 'lit_save');
  assert.equal(hooks.getStaffRuntimeTarget(cl).repairStructId, 's_brk');

  const envelope = B.SaveCore.createCanonicalEnvelope(hooks.getState(), 1);
  const parsed = JSON.parse(JSON.stringify(envelope));
  assert.equal(parsed.schemaVersion, 2);
  const savedStaff = parsed.data.parks[hooks.getState().activeParkId].staff;
  assert.equal(savedStaff.length, 2);

  // Strict schema key allowlist: Stage 7A canonical sanitizeStaff keys + Stage 7B (4 keys) + Stage 7C (2 keys)
  const allowedStaffKeys = new Set([
    'id', 'name', 'role', 'level', 'duty', 'morale', 'personality',
    'hiredDay', 'hiredDayUncertain', 'lastFeedbackDay', 'lowMoraleDays', 'criticalMoraleDays',
    'lastPayRequestDay', 'payRequestDeclines', 'resignationWarningDay',
    'pendingPayRequest', 'recentDialogueIds', 'lastMoraleFactors', 'moraleHistory',
    'fx', 'fy', 'path', 'animPhase', 'assignedStructureId',
    'skinToneIndex', 'hairStyleIndex', 'customWage',
    'xp', 'jobsToday', 'totalJobs', 'lastLevelUpDay'
  ]);
  for (const s of savedStaff) {
    for (const forbidden of ['litterId', 'repairStructId', 'targetLitterId', 'targetStructId', 'loyalty']) {
      assert.equal(forbidden in s, false, `Saved staff must not contain runtime/forbidden key '${forbidden}'`);
    }
    for (const key of Object.keys(s)) {
      assert.equal(allowedStaffKeys.has(key), true, `Saved staff contains unexpected non-schema key '${key}'`);
    }
    // Verify Stage 7B & 7C persistent fields exist with clean defaults
    assert.equal(s.xp, 0);
    assert.equal(s.jobsToday, 0);
    assert.equal(s.totalJobs, 0);
    assert.equal(s.lastLevelUpDay, null);
    assert.deepEqual(s.moraleHistory, []);
    assert.equal(s.hiredDayUncertain, false);
  }

  // Root / docs SW parity at v56
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'docs/sw.js must be at barkitect-pwa-v56');
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'sw.js must be at barkitect-pwa-v56');
  assert.ok(docsHtml.includes('id="badge-staff"') && rootHtml.includes('id="badge-staff"'));
});

test('S7A-11. [S7-B3 & S7-B9] Floating Cleaner selects reachable litter when damaged structure has interaction tiles but no path from Cleaner', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;

  // Damaged structure outside near entrance -> non-empty interaction tiles (reachable from entrance)
  const sOutside = makeStruct({ id: 's_outside_broken', type: 'BENCH', x: 20, y: 20, condition: 35, isBroken: true });
  park.structures.push(sOutside);

  // Fence off a 4x4 walkable pocket (x: 13..16, y: 13..16) containing a Floating Cleaner and a reachable litter pile
  fenceBoxAroundStructure(hooks.getNavCache(), park, { x: 13, y: 13 }, 4, 4);
  hooks.rebuildNav();

  const cl = makeStaff({ id: 'cl_enclosed', role: 'CLEANER', duty: 'FLOATING', fx: 13.5, fy: 13.5 });
  const lit = { id: 'lit_inside', fx: 16.5, fy: 16.5 };
  park.staff.push(cl);
  park.litter.push(lit);

  const nav = hooks.getNavCache();
  const structTiles = nav.interactionTilesByStruct.get(sOutside.id);
  assert.ok(structTiles && structTiles.length > 0, 'Damaged structure must have non-empty interaction tiles');
  assert.equal(
    B.ParkNav.findPath(nav, park, Math.floor(cl.fx), Math.floor(cl.fy), structTiles),
    null,
    'Floating Cleaner must have no valid path to the damaged structure tiles'
  );
  assert.ok(
    B.ParkNav.findPath(nav, park, Math.floor(cl.fx), Math.floor(cl.fy), [{ x: Math.floor(lit.fx), y: Math.floor(lit.fy) }]),
    'Litter pile inside enclosure must be reachable from the Floating Cleaner'
  );

  // Tick: Floating Cleaner must NOT suppress litter due to the unreachable damaged structure
  hooks.simulateTick(0.1);
  assert.equal(
    hooks.getStaffRuntimeTarget(cl).repairStructId,
    null,
    'Floating Cleaner must not claim an unreachable damaged structure'
  );
  assert.equal(
    hooks.getStaffRuntimeTarget(cl).litterId,
    lit.id,
    'Floating Cleaner must select reachable unclaimed litter when all damaged structures are unreachable from that Cleaner'
  );
  assert.ok(cl.path.length > 0, 'Floating Cleaner must begin walking toward the reachable litter');
});

