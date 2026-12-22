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
const docsManifest = fs.readFileSync(path.join(DOCS_DIR, 'manifest.webmanifest'), 'utf8');
const rootManifest = fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8');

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
        `  B.__s7bHooks = {
    getState: () => state,
    CATALOG,
    activePark: () => activePark(),
    rebuildNav: () => rebuildNav(),
    getNavCache: () => navCache,
    assignAttendants: (p) => assignAttendants(p),
    simulateTick: (dt) => simulateTick(dt),
    onNewDay: (p) => onNewDay(p),
    enterStructureNow: (v, s, p, opts) => enterStructureNow(v, s, p, opts),
    routeVisitorToEntrance: (v, p, reason) => routeVisitorToEntrance(v, p, reason),
    removeStructureAndCleanup: (p, structId) => removeStructureAndCleanup(p, structId),
    recordStaffJobCompletion: (p, st, jobType) => recordStaffJobCompletion(p, st, jobType),
    normalizeLoadedState: (raw) => normalizeLoadedState(raw),
    staffMarketWage: (st) => staffMarketWage(st),
    staffEffectiveWage: (st) => staffEffectiveWage(st),
    staffMinWage: (st) => staffMinWage(st),
    staffMaxWage: (st) => staffMaxWage(st),
    staffUpgradeCost: (r, l) => staffUpgradeCost(r, l),
    setInspector: (sel) => { state.inspector = sel; },
    renderInspector: () => renderInspector(),
    openModal: (name) => openModal(name),
    updateTutorialUI: () => updateTutorialUI(),
    saveState: (silent, opts) => saveState(silent, opts)
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const hooks = window.Barkitect.__s7bHooks;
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
  state.cash = 50000;
  state.dayNumber = 3;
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
    duty: overrides.duty || (overrides.role === 'SCOOPER' ? 'CLEANING' : 'FLOATING'),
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
    animPhase: 0,
    assignedStructureId: overrides.assignedStructureId || null,
    xp: typeof overrides.xp === 'number' ? overrides.xp : 0,
    jobsToday: typeof overrides.jobsToday === 'number' ? overrides.jobsToday : 0,
    totalJobs: typeof overrides.totalJobs === 'number' ? overrides.totalJobs : 0,
    lastLevelUpDay: overrides.lastLevelUpDay ?? null,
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
    isBroken: Boolean(overrides.isBroken),
    isOpen: overrides.isOpen !== false,
    price: overrides.price ?? 8,
    usesToday: overrides.usesToday ?? 0,
    revenueToday: overrides.revenueToday ?? 0,
    assignedAttendantId: overrides.assignedAttendantId || null,
    queue: overrides.queue || []
  };
}

function makeVisitor(overrides = {}) {
  return {
    id: overrides.id || `v_${Math.random().toString(36).slice(2, 7)}`,
    ownerName: overrides.ownerName || 'Jordan',
    dogName: overrides.dogName || 'Biscuit',
    breed: 'Golden Retriever',
    dogSize: 'LARGE',
    fx: typeof overrides.fx === 'number' ? overrides.fx : 16.5,
    fy: typeof overrides.fy === 'number' ? overrides.fy : 16.5,
    path: [],
    state: overrides.state || 'WALKING',
    happiness: 80,
    hunger: 60,
    thirst: 60,
    energy: 80,
    bladder: 20,
    fun: 40,
    cash: 100,
    spent: 0,
    actionTimer: overrides.actionTimer ?? 0,
    targetStructId: overrides.targetStructId ?? null,
    visitedTypes: [],
    thoughts: [],
    spawnTime: 0
  };
}

test('S7B-1. StaffSystem XP thresholds, job XP rewards, progress metadata, and training preview helpers', () => {
  const env = createGameEnv();
  const SS = env.B.StaffSystem;

  assert.deepEqual(Array.from(SS.STAFF_XP_THRESHOLDS), [0, 100, 250, 450, 700]);
  assert.equal(SS.STAFF_MAX_LEVEL, 5);
  assert.equal(SS.STAFF_MAX_XP, 700);

  assert.equal(SS.getXpForJob('SCOOPER', 'LITTER'), 5);
  assert.equal(SS.getXpForJob('CLEANER', 'LITTER'), 5);
  assert.equal(SS.getXpForJob('CLEANER', 'REPAIR'), 15);
  assert.equal(SS.getXpForJob('ATTENDANT', 'GUEST_SERVICE'), 5);
  assert.equal(SS.getXpForJob('TRAINER', 'COACHING'), 0);
  assert.equal(SS.getXpForJob('TRAINER', 'LITTER'), 0);
  assert.equal(SS.getXpForJob('TRAINER', 'REPAIR'), 0);
  assert.equal(SS.getXpForJob('TRAINER', 'GUEST_SERVICE'), 0);

  assert.equal(SS.getLevelForXp(0), 1);
  assert.equal(SS.getLevelForXp(99), 1);
  assert.equal(SS.getLevelForXp(100), 2);
  assert.equal(SS.getLevelForXp(249), 2);
  assert.equal(SS.getLevelForXp(250), 3);
  assert.equal(SS.getLevelForXp(449), 3);
  assert.equal(SS.getLevelForXp(450), 4);
  assert.equal(SS.getLevelForXp(699), 4);
  assert.equal(SS.getLevelForXp(700), 5);
  assert.equal(SS.getLevelForXp(9999), 5);

  const p1 = SS.getXpProgress(makeStaff({ level: 1, xp: 40 }));
  assert.equal(p1.isMaxLevel, false);
  assert.equal(p1.nextThreshold, 100);
  assert.equal(p1.remainingXp, 60);
  assert.equal(p1.pct, 40);

  const pMax = SS.getXpProgress(makeStaff({ level: 5, xp: 700 }));
  assert.equal(pMax.isMaxLevel, true);
  assert.equal(pMax.remainingXp, 0);
  assert.equal(pMax.pct, 100);

  const helpers = {
    staffUpgradeCost: env.hooks.staffUpgradeCost,
    staffMarketWage: env.hooks.staffMarketWage,
    staffEffectiveWage: env.hooks.staffEffectiveWage,
    staffMinWage: env.hooks.staffMinWage,
    staffMaxWage: env.hooks.staffMaxWage
  };

  const previewMarket = SS.buildTrainingPreview(makeStaff({ role: 'CLEANER', level: 2 }), helpers);
  assert.ok(previewMarket);
  assert.equal(previewMarket.currentLevel, 2);
  assert.equal(previewMarket.nextLevel, 3);
  assert.equal(previewMarket.trainingCost, env.hooks.staffUpgradeCost('CLEANER', 2));
  assert.equal(previewMarket.currentMarketWage, env.hooks.staffMarketWage({ role: 'CLEANER', level: 2 }));
  assert.equal(previewMarket.nextMarketWage, env.hooks.staffMarketWage({ role: 'CLEANER', level: 3 }));
  assert.equal(previewMarket.hasCustomWage, false);

  const previewCustom = SS.buildTrainingPreview(makeStaff({ role: 'CLEANER', level: 2, customWage: 95 }), helpers);
  assert.ok(previewCustom);
  assert.equal(previewCustom.hasCustomWage, true);
  assert.equal(previewCustom.customWagePreservedValue, 95);

  const previewMax = SS.buildTrainingPreview(makeStaff({ role: 'CLEANER', level: 5 }), helpers);
  assert.equal(previewMax, null);
});

test('S7B-2. Qualifying job completions award exact XP and job counts for Scooper, Cleaner (litter & repair), and Attendant (ride & concession)', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // 1. Scooper removes litter -> +5 XP, +1 job
  const scooper = makeStaff({ id: 'sc_1', role: 'SCOOPER', duty: 'CLEANING', fx: 15.5, fy: 15.5 });
  park.staff.push(scooper);
  park.litter.push({ id: 'lit_1', fx: 15.6, fy: 15.5 });
  hooks.simulateTick(0.1);
  assert.equal(park.litter.length, 0);
  assert.equal(scooper.xp, 5);
  assert.equal(scooper.jobsToday, 1);
  assert.equal(scooper.totalJobs, 1);

  // 2. Cleaner (FLOATING) removes litter -> +5 XP, +1 job
  const cleanerFloat = makeStaff({ id: 'cl_float', role: 'CLEANER', duty: 'FLOATING', fx: 18.5, fy: 15.5 });
  park.staff.push(cleanerFloat);
  park.litter.push({ id: 'lit_2', fx: 18.6, fy: 15.5 });
  hooks.simulateTick(0.1);
  assert.equal(park.litter.length, 0);
  assert.equal(cleanerFloat.xp, 5);
  assert.equal(cleanerFloat.jobsToday, 1);
  assert.equal(cleanerFloat.totalJobs, 1);

  // 3. Cleaner (CLEANING) removes litter -> +5 XP, +1 job
  const cleanerClean = makeStaff({ id: 'cl_clean', role: 'CLEANER', duty: 'CLEANING', fx: 20.5, fy: 15.5 });
  park.staff.push(cleanerClean);
  park.litter.push({ id: 'lit_3', fx: 20.6, fy: 15.5 });
  hooks.simulateTick(0.1);
  assert.equal(cleanerClean.xp, 5);
  assert.equal(cleanerClean.jobsToday, 1);
  assert.equal(cleanerClean.totalJobs, 1);

  // 4. Cleaner (REPAIRS) repairs damaged structure -> +15 XP, +1 job
  const bench = makeStruct({ id: 's_bench', type: 'BENCH', x: 16, y: 19, condition: 40, isBroken: true });
  park.structures.push(bench);
  hooks.rebuildNav();
  const benchTile = hooks.getNavCache().interactionTilesByStruct.get(bench.id)[0];
  const cleanerRepair = makeStaff({
    id: 'cl_rep',
    role: 'CLEANER',
    duty: 'REPAIRS',
    fx: benchTile.x + 0.5,
    fy: benchTile.y + 0.5
  });
  park.staff.push(cleanerRepair);
  hooks.simulateTick(0.1);
  assert.equal(bench.condition, 100);
  assert.equal(bench.isBroken, false);
  assert.equal(cleanerRepair.xp, 15);
  assert.equal(cleanerRepair.jobsToday, 1);
  assert.equal(cleanerRepair.totalJobs, 1);

  // 5. Attendant completes guest service on a paid ride (PUPPY_SLIDE) -> +5 XP, +1 job
  const slide = makeStruct({ id: 's_slide', type: 'PUPPY_SLIDE', x: 19, y: 19 });
  const attRide = makeStaff({
    id: 'att_ride',
    role: 'ATTENDANT',
    assignedStructureId: slide.id,
    fx: 19.5,
    fy: 18.5
  });
  slide.assignedAttendantId = attRide.id;
  park.structures.push(slide);
  park.staff.push(attRide);

  // 6. Attendant completes guest service on a concession (COFFEE_CART) -> +5 XP, +1 job
  const coffee = makeStruct({ id: 's_coffee', type: 'COFFEE_CART', x: 14, y: 19 });
  const attCafe = makeStaff({
    id: 'att_cafe',
    role: 'ATTENDANT',
    assignedStructureId: coffee.id,
    fx: 14.5,
    fy: 18.5
  });
  coffee.assignedAttendantId = attCafe.id;
  park.structures.push(coffee);
  park.staff.push(attCafe);
  hooks.rebuildNav();

  const vRide = makeVisitor({ id: 'v_ride', fx: 19.5, fy: 19.5 });
  const vCafe = makeVisitor({ id: 'v_cafe', fx: 14.5, fy: 19.5 });
  park.visitors.push(vRide, vCafe);

  assert.equal(hooks.enterStructureNow(vRide, slide, park), true);
  assert.equal(hooks.enterStructureNow(vCafe, coffee, park), true);

  // Immediately on entry (task start): ZERO XP and ZERO jobs!
  assert.equal(attRide.xp, 0, 'Ride Attendant must not earn XP before service completes');
  assert.equal(attRide.jobsToday, 0);
  assert.equal(attCafe.xp, 0, 'Concession Attendant must not earn XP before service completes');
  assert.equal(attCafe.jobsToday, 0);

  // Complete both services
  vRide.actionTimer = 0.05;
  vCafe.actionTimer = 0.05;
  hooks.simulateTick(0.1);

  assert.equal(attRide.xp, 5, 'Ride Attendant must earn +5 XP on service completion');
  assert.equal(attRide.jobsToday, 1);
  assert.equal(attRide.totalJobs, 1);
  assert.equal(attCafe.xp, 5, 'Concession Attendant must earn +5 XP on service completion');
  assert.equal(attCafe.jobsToday, 1);
  assert.equal(attCafe.totalJobs, 1);
});

test('S7B-3. No XP or job counts for movement, waiting/idling, assignment, targeting, or mid-action start', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const slide = makeStruct({ id: 's_slide_idle', type: 'PUPPY_SLIDE', x: 19, y: 19 });
  const brokenBench = makeStruct({ id: 's_bench_far', type: 'BENCH', x: 21, y: 21, condition: 30, isBroken: true });
  park.structures.push(slide, brokenBench);
  park.litter.push({ id: 'lit_far', fx: 21.5, fy: 14.5 });

  const scooper = makeStaff({ id: 'sc_walk', role: 'SCOOPER', fx: 13.5, fy: 14.5 });
  const cleaner = makeStaff({ id: 'cl_walk', role: 'CLEANER', duty: 'REPAIRS', fx: 13.5, fy: 21.5 });
  const attendant = makeStaff({ id: 'att_wait', role: 'ATTENDANT', fx: 13.5, fy: 18.5 });
  park.staff.push(scooper, cleaner, attendant);
  hooks.rebuildNav();
  hooks.assignAttendants(park);

  // Verify assignment occurred, but no XP earned
  assert.equal(attendant.assignedStructureId, slide.id);
  assert.equal(attendant.xp, 0);

  // Tick a couple short steps while walking/targeting (still far from targets)
  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  assert.ok(scooper.path.length > 0, 'Scooper should be walking toward far litter');
  assert.ok(cleaner.path.length > 0, 'Cleaner should be walking toward far broken bench');
  assert.equal(scooper.xp, 0);
  assert.equal(scooper.jobsToday, 0);
  assert.equal(cleaner.xp, 0);
  assert.equal(cleaner.jobsToday, 0);
  assert.equal(attendant.xp, 0);
  assert.equal(attendant.jobsToday, 0);

  // Guest starts service but actionTimer > 0 (not complete yet)
  const v = makeVisitor({ id: 'v_mid' });
  park.visitors.push(v);
  assert.equal(hooks.enterStructureNow(v, slide, park), true);
  v.actionTimer = 5.0;
  hooks.simulateTick(0.5);
  assert.equal(attendant.xp, 0, 'No XP while guest service is still in progress');
  assert.equal(attendant.jobsToday, 0);
});

test('S7B-4. Interrupted/abandoned jobs and Attendant dismissed or reassigned mid-service award ZERO credit', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // Case A: Attendant dismissed mid-service -> zero credit to former Attendant
  const slideA = makeStruct({ id: 's_dismiss', type: 'PUPPY_SLIDE', x: 14, y: 14 });
  const attDismissed = makeStaff({ id: 'att_dismissed', role: 'ATTENDANT', assignedStructureId: slideA.id, fx: 14.5, fy: 13.5 });
  slideA.assignedAttendantId = attDismissed.id;
  park.structures.push(slideA);
  park.staff.push(attDismissed);
  hooks.rebuildNav();

  const vA = makeVisitor({ id: 'v_dismiss' });
  park.visitors.push(vA);
  assert.equal(hooks.enterStructureNow(vA, slideA, park), true);
  // Dismiss attendant mid-service
  park.staff = park.staff.filter((s) => s.id !== attDismissed.id);
  slideA.assignedAttendantId = null;
  vA.actionTimer = 0.05;
  hooks.simulateTick(0.1);
  assert.equal(attDismissed.xp, 0, 'Dismissed Attendant must receive 0 XP');
  assert.equal(attDismissed.jobsToday, 0, 'Dismissed Attendant must receive 0 jobsToday');
  assert.equal(attDismissed.totalJobs, 0, 'Dismissed Attendant must receive 0 totalJobs');

  // Case B: Attendant reassigned mid-service (even with replacement Attendant assigned) -> zero credit to former OR replacement Attendant
  const slideB1 = makeStruct({ id: 's_reassign_1', type: 'PUPPY_SLIDE', x: 18, y: 14 });
  const slideB2 = makeStruct({ id: 's_reassign_2', type: 'COFFEE_CART', x: 21, y: 14 });
  const attFormer = makeStaff({ id: 'att_former', role: 'ATTENDANT', assignedStructureId: slideB1.id, fx: 18.5, fy: 13.5 });
  const attSwapIn = makeStaff({ id: 'att_swap', role: 'ATTENDANT', assignedStructureId: slideB2.id, fx: 21.5, fy: 13.5 });
  slideB1.assignedAttendantId = attFormer.id;
  slideB2.assignedAttendantId = attSwapIn.id;
  park.structures.push(slideB1, slideB2);
  park.staff.push(attFormer, attSwapIn);
  hooks.rebuildNav();

  const vB = makeVisitor({ id: 'v_reassign' });
  park.visitors.push(vB);
  assert.equal(hooks.enterStructureNow(vB, slideB1, park), true);

  // Swap attendants mid-service
  attFormer.assignedStructureId = slideB2.id;
  slideB2.assignedAttendantId = attFormer.id;
  attSwapIn.assignedStructureId = slideB1.id;
  slideB1.assignedAttendantId = attSwapIn.id;

  vB.actionTimer = 0.05;
  hooks.simulateTick(0.1);
  assert.equal(attFormer.xp, 0, 'Reassigned former Attendant must receive 0 XP for abandoned service');
  assert.equal(attFormer.jobsToday, 0);
  assert.equal(attFormer.totalJobs, 0);
  assert.equal(attSwapIn.xp, 0, 'Swap-in Attendant must not receive unearned XP for service started by former Attendant');
  assert.equal(attSwapIn.jobsToday, 0);

  // Case C: Structure bulldozed mid-service -> zero credit
  const slideC = makeStruct({ id: 's_bulldoze', type: 'COFFEE_CART', x: 14, y: 18 });
  const attC = makeStaff({ id: 'att_c', role: 'ATTENDANT', assignedStructureId: slideC.id, fx: 14.5, fy: 17.5 });
  slideC.assignedAttendantId = attC.id;
  park.structures.push(slideC);
  park.staff.push(attC);
  hooks.rebuildNav();

  const vC = makeVisitor({ id: 'v_bulldoze' });
  park.visitors.push(vC);
  assert.equal(hooks.enterStructureNow(vC, slideC, park), true);
  hooks.removeStructureAndCleanup(park, slideC.id);
  vC.actionTimer = 0.05;
  hooks.simulateTick(0.1);
  assert.equal(attC.xp, 0, 'Bulldozed structure mid-service must award 0 XP');
  assert.equal(attC.jobsToday, 0);

  // Case D: Guest routed to entrance / banned mid-service -> zero credit
  const slideD = makeStruct({ id: 's_route', type: 'COFFEE_CART', x: 18, y: 18 });
  const attD = makeStaff({ id: 'att_d', role: 'ATTENDANT', assignedStructureId: slideD.id, fx: 18.5, fy: 17.5 });
  slideD.assignedAttendantId = attD.id;
  park.structures.push(slideD);
  park.staff.push(attD);
  hooks.rebuildNav();

  const vD = makeVisitor({ id: 'v_route' });
  park.visitors.push(vD);
  assert.equal(hooks.enterStructureNow(vD, slideD, park), true);
  hooks.routeVisitorToEntrance(vD, park, 'BANNED');
  vD.actionTimer = 0.05;
  hooks.simulateTick(0.1);
  assert.equal(attD.xp, 0, 'Visitor routed out mid-service must award 0 XP');
  assert.equal(attD.jobsToday, 0);

  // Case E: Cleaner duty switched from REPAIRS to CLEANING before reaching broken bench -> zero repair XP
  const benchE = makeStruct({ id: 's_bench_abort', type: 'BENCH', x: 21, y: 21, condition: 30, isBroken: true });
  park.structures.push(benchE);
  hooks.rebuildNav();
  const cleanerE = makeStaff({ id: 'cl_abort', role: 'CLEANER', duty: 'REPAIRS', fx: 13.5, fy: 21.5 });
  park.staff.push(cleanerE);
  hooks.simulateTick(0.1);
  cleanerE.duty = 'CLEANING';
  hooks.simulateTick(0.1);
  assert.equal(cleanerE.xp, 0);
  assert.equal(cleanerE.jobsToday, 0);
  assert.equal(benchE.isBroken, true);
});

test('S7B-5. Duplicate completion prevention across ticks and single-staff attribution with competing staff', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  // Two Scoopers standing directly on the exact same single litter pile
  const sc1 = makeStaff({ id: 'sc_a', role: 'SCOOPER', fx: 15.5, fy: 15.5 });
  const sc2 = makeStaff({ id: 'sc_b', role: 'SCOOPER', fx: 15.5, fy: 15.5 });
  park.staff.push(sc1, sc2);
  park.litter.push({ id: 'lit_single', fx: 15.5, fy: 15.5 });

  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  assert.equal(sc1.xp + sc2.xp, 5, 'Exactly one Scooper must earn 5 XP for one litter pile');
  assert.equal(sc1.totalJobs + sc2.totalJobs, 1, 'Exactly one Scooper must record 1 job');

  // Two Cleaners standing directly on the exact same damaged bench interaction tile
  const bench = makeStruct({ id: 's_bench_dup', type: 'BENCH', x: 18, y: 18, condition: 35, isBroken: true });
  park.structures.push(bench);
  hooks.rebuildNav();
  const tile = hooks.getNavCache().interactionTilesByStruct.get(bench.id)[0];
  const cl1 = makeStaff({ id: 'cl_a', role: 'CLEANER', duty: 'REPAIRS', fx: tile.x + 0.5, fy: tile.y + 0.5 });
  const cl2 = makeStaff({ id: 'cl_b', role: 'CLEANER', duty: 'REPAIRS', fx: tile.x + 0.5, fy: tile.y + 0.5 });
  park.staff.push(cl1, cl2);

  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  assert.equal(cl1.xp + cl2.xp, 15, 'Exactly one Cleaner must earn 15 XP for one repair');
  assert.equal(cl1.totalJobs + cl2.totalJobs, 1, 'Exactly one Cleaner must record 1 repair job');

  // Guest service completion must not double-credit on subsequent ticks
  const slide = makeStruct({ id: 's_slide_dup', type: 'PUPPY_SLIDE', x: 14, y: 19 });
  const att = makeStaff({ id: 'att_dup', role: 'ATTENDANT', assignedStructureId: slide.id, fx: 14.5, fy: 18.5 });
  slide.assignedAttendantId = att.id;
  park.structures.push(slide);
  park.staff.push(att);
  hooks.rebuildNav();

  const v = makeVisitor({ id: 'v_dup' });
  park.visitors.push(v);
  assert.equal(hooks.enterStructureNow(v, slide, park), true);
  v.actionTimer = 0.05;
  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  hooks.simulateTick(0.1);
  assert.equal(att.xp, 5, 'Guest service must award XP once and never duplicate on later ticks');
  assert.equal(att.totalJobs, 1);
});

test('S7B-6. Cumulative thresholds (0/100/250/450/700), XP retention after level-up, and lastLevelUpDay matches state.dayNumber', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;
  const state = hooks.getState();

  const cleaner = makeStaff({ id: 'cl_prog', role: 'CLEANER', duty: 'REPAIRS', level: 1, xp: 0 });
  park.staff.push(cleaner);

  // Reach Level 2 at 100 XP (6 repairs = 90 XP -> still L1; 7th repair = 105 XP -> L2, XP retained at 105!)
  state.dayNumber = 4;
  for (let i = 0; i < 6; i++) hooks.recordStaffJobCompletion(park, cleaner, 'REPAIR');
  assert.equal(cleaner.xp, 90);
  assert.equal(cleaner.level, 1);
  assert.equal(cleaner.lastLevelUpDay, null);

  hooks.recordStaffJobCompletion(park, cleaner, 'REPAIR');
  assert.equal(cleaner.xp, 105, 'XP must be retained cumulatively after leveling up');
  assert.equal(cleaner.level, 2);
  assert.equal(cleaner.lastLevelUpDay, 4, 'lastLevelUpDay must record state.dayNumber on XP promotion');

  // Reach Level 3 at 250 XP
  state.dayNumber = 7;
  cleaner.xp = 245;
  hooks.recordStaffJobCompletion(park, cleaner, 'LITTER'); // +5 -> 250
  assert.equal(cleaner.xp, 250);
  assert.equal(cleaner.level, 3);
  assert.equal(cleaner.lastLevelUpDay, 7);

  // Reach Level 4 at 450 XP
  state.dayNumber = 11;
  cleaner.xp = 440;
  hooks.recordStaffJobCompletion(park, cleaner, 'REPAIR'); // +15 -> 455
  assert.equal(cleaner.xp, 455);
  assert.equal(cleaner.level, 4);
  assert.equal(cleaner.lastLevelUpDay, 11);

  // Reach Level 5 at 700 XP
  state.dayNumber = 19;
  cleaner.xp = 695;
  hooks.recordStaffJobCompletion(park, cleaner, 'REPAIR'); // +15 -> clamped to 700
  assert.equal(cleaner.xp, 700);
  assert.equal(cleaner.level, 5);
  assert.equal(cleaner.lastLevelUpDay, 19);
});

test('S7B-7. Level-5 XP cap stops at 700 while jobsToday and totalJobs continue incrementing (XP-promoted & paid-trained)', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const scMax = makeStaff({ id: 'sc_max', role: 'SCOOPER', level: 5, xp: 700, jobsToday: 2, totalJobs: 80, lastLevelUpDay: 12 });
  const scPaidMax = makeStaff({ id: 'sc_paid_max', role: 'SCOOPER', level: 5, xp: 40, jobsToday: 0, totalJobs: 3, lastLevelUpDay: null });
  park.staff.push(scMax, scPaidMax);

  hooks.recordStaffJobCompletion(park, scMax, 'LITTER');
  hooks.recordStaffJobCompletion(park, scMax, 'LITTER');
  assert.equal(scMax.xp, 700, 'Level 5 XP must stop at 700');
  assert.equal(scMax.level, 5);
  assert.equal(scMax.jobsToday, 4, 'jobsToday must continue incrementing at Level 5');
  assert.equal(scMax.totalJobs, 82, 'totalJobs must continue incrementing at Level 5');
  assert.equal(scMax.lastLevelUpDay, 12);

  // Paid-trained Level 5 staff member with xp < 700: Level 5 stops accumulating XP immediately, still counts jobs!
  hooks.recordStaffJobCompletion(park, scPaidMax, 'LITTER');
  assert.equal(scPaidMax.xp, 40, 'Level 5 staff must stop accumulating XP even if reached via paid training');
  assert.equal(scPaidMax.level, 5);
  assert.equal(scPaidMax.jobsToday, 1);
  assert.equal(scPaidMax.totalJobs, 4);
});

test('S7B-8. Trainer receives zero XP and zero job counts during simulation ticks', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const trainer = makeStaff({ id: 'tr_1', role: 'TRAINER', fx: 16.5, fy: 16.5 });
  const v = makeVisitor({ id: 'v_train', fx: 16.6, fy: 16.5 });
  park.staff.push(trainer);
  park.visitors.push(v);

  for (let i = 0; i < 10; i++) {
    hooks.simulateTick(0.2);
  }
  assert.equal(trainer.xp, 0, 'Trainer must receive 0 XP in Stage 7B');
  assert.equal(trainer.jobsToday, 0);
  assert.equal(trainer.totalJobs, 0);

  // Even direct recordStaffJobCompletion for TRAINER awards 0 XP and 0 jobs
  hooks.recordStaffJobCompletion(park, trainer, 'COACHING');
  assert.equal(trainer.xp, 0);
  assert.equal(trainer.jobsToday, 0);
  assert.equal(trainer.totalJobs, 0);
});

test('S7B-9. Daily jobsToday resets strictly at in-game onNewDay while preserving xp, totalJobs, and lastLevelUpDay', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const sc = makeStaff({ id: 'sc_day', role: 'SCOOPER', level: 2, xp: 135, jobsToday: 9, totalJobs: 34, lastLevelUpDay: 2 });
  park.staff.push(sc);

  // Ordinary simulation ticks during the day must NOT reset jobsToday
  hooks.simulateTick(0.2);
  hooks.simulateTick(0.2);
  assert.equal(sc.jobsToday, 9);

  // Trigger in-game day transition
  hooks.onNewDay(park);
  assert.equal(sc.jobsToday, 0, 'onNewDay must reset jobsToday to 0');
  assert.equal(sc.xp, 135, 'onNewDay must preserve xp');
  assert.equal(sc.totalJobs, 34, 'onNewDay must preserve totalJobs');
  assert.equal(sc.lastLevelUpDay, 2, 'onNewDay must preserve lastLevelUpDay');
});

test('S7B-10. Staff reassignment preserves xp, jobsToday, totalJobs, and lastLevelUpDay', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks } = env;

  const s1 = makeStruct({ id: 's_r1', type: 'PUPPY_SLIDE', x: 14, y: 14 });
  const s2 = makeStruct({ id: 's_r2', type: 'COFFEE_CART', x: 18, y: 14 });
  const att = makeStaff({
    id: 'att_re',
    role: 'ATTENDANT',
    level: 2,
    xp: 120,
    jobsToday: 4,
    totalJobs: 24,
    lastLevelUpDay: 2,
    assignedStructureId: s1.id
  });
  s1.assignedAttendantId = att.id;
  const cl = makeStaff({
    id: 'cl_re',
    role: 'CLEANER',
    duty: 'FLOATING',
    level: 3,
    xp: 290,
    jobsToday: 6,
    totalJobs: 30,
    lastLevelUpDay: 3
  });
  park.structures.push(s1, s2);
  park.staff.push(att, cl);
  hooks.rebuildNav();

  // Reassign Attendant from s1 to s2 via Inspector dropdown/data
  s1.assignedAttendantId = null;
  att.assignedStructureId = s2.id;
  s2.assignedAttendantId = att.id;
  cl.duty = 'REPAIRS';
  hooks.simulateTick(0.1);

  assert.equal(att.xp, 120);
  assert.equal(att.jobsToday, 4);
  assert.equal(att.totalJobs, 24);
  assert.equal(att.lastLevelUpDay, 2);

  assert.equal(cl.xp, 290);
  assert.equal(cl.jobsToday, 6);
  assert.equal(cl.totalJobs, 30);
  assert.equal(cl.lastLevelUpDay, 3);
});

test('S7B-11. Paid training awards no XP, preserves customWage & stats, and paid-trained staff earning work XP never downgrade level', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, document } = env;

  const sc = makeStaff({
    id: 'sc_train',
    role: 'SCOOPER',
    level: 1,
    xp: 15,
    jobsToday: 3,
    totalJobs: 3,
    lastLevelUpDay: null,
    customWage: 65
  });
  park.staff.push(sc);

  // Train via Inspector (#insp-train) from Level 1 -> Level 2
  hooks.setInspector({ kind: 'staff', id: sc.id });
  hooks.renderInspector();
  const inspTrainBtn = document.getElementById('insp-train');
  assert.ok(inspTrainBtn, 'Inspector Train button must exist');
  inspTrainBtn.click();
  assert.equal(sc.level, 2);
  assert.equal(sc.xp, 15, 'Paid training must not award or alter XP');
  assert.equal(sc.jobsToday, 3, 'Paid training must not alter jobsToday');
  assert.equal(sc.totalJobs, 3, 'Paid training must not alter totalJobs');
  assert.equal(sc.lastLevelUpDay, null, 'Paid training must not alter lastLevelUpDay');
  assert.equal(sc.customWage, 65, 'Paid training must preserve customWage');

  // Train via Roster ([data-train-e]) from Level 2 -> Level 3
  hooks.openModal('staffRoster');
  const rosterTrainBtn = document.querySelector(`[data-train-e="${sc.id}"]`);
  assert.ok(rosterTrainBtn, 'Roster Train button must exist');
  rosterTrainBtn.click();
  assert.equal(sc.level, 3);
  assert.equal(sc.xp, 15);
  assert.equal(sc.customWage, 65);
  assert.equal(sc.lastLevelUpDay, null);

  // Paid-trained Level 3 employee (with only 15 XP) completes work -> NO level downgrade!
  hooks.recordStaffJobCompletion(park, sc, 'LITTER'); // +5 -> 20 XP (threshold for L1, NOT L3)
  assert.equal(sc.level, 3, 'Paid-trained employee earning work XP must NEVER downgrade level');
  assert.equal(sc.xp, 20, 'XP must still increment normally');
  assert.equal(sc.jobsToday, 4);
  assert.equal(sc.totalJobs, 4);
  assert.equal(sc.lastLevelUpDay, null, 'No false level-up day recorded when level did not increase');

  // Once XP eventually passes Level 4 threshold (450), normal XP promotion resumes!
  hooks.getState().dayNumber = 9;
  sc.xp = 445;
  hooks.recordStaffJobCompletion(park, sc, 'LITTER'); // +5 -> 450 -> Level 4!
  assert.equal(sc.level, 4);
  assert.equal(sc.xp, 450);
  assert.equal(sc.lastLevelUpDay, 9);
});

test('S7B-12. Staff Inspector & Staff Roster UI show XP progress, Jobs counts, Max Level state, and inline Training Preview with custom wage notice', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, document } = env;

  const clCustom = makeStaff({
    id: 'cl_ui',
    name: 'Morgan',
    role: 'CLEANER',
    level: 2,
    xp: 175,
    jobsToday: 4,
    totalJobs: 21,
    customWage: 110
  });
  const scMax = makeStaff({
    id: 'sc_ui_max',
    name: 'Riley',
    role: 'SCOOPER',
    level: 5,
    xp: 700,
    jobsToday: 7,
    totalJobs: 145
  });
  park.staff.push(clCustom, scMax);

  // 1. Inspector for Level 2 Cleaner with customWage
  hooks.setInspector({ kind: 'staff', id: clCustom.id });
  hooks.renderInspector();
  const inspTitle = document.getElementById('insp-title').textContent;
  const inspText = document.getElementById('insp-body').textContent;
  assert.ok(inspTitle.includes('Lvl 2'), 'Inspector title must show current level');
  assert.ok(inspText.includes('175 / 250 XP'), 'Inspector must show XP progress toward next level');
  assert.ok(inspText.includes('XP to Lvl 3'), 'Inspector must show next level target');
  assert.ok(inspText.includes('Jobs Today') && document.getElementById('insp-jobs-today').textContent === '4', 'Inspector must show Jobs Today');
  assert.ok(inspText.includes('Lifetime Jobs') && document.getElementById('insp-total-jobs').textContent === '21', 'Inspector must show Lifetime Jobs');
  assert.equal(inspText.toLowerCase().includes('productivity rating'), false, 'Must not label job counts as productivity ratings');
  assert.ok(document.querySelector('#insp-body .xp-bar-fill'), 'Inspector must render XP progress bar');

  const inspPreview = document.getElementById('insp-train-preview');
  assert.ok(inspPreview, 'Inspector must render inline training preview panel');
  const expectedCost = hooks.staffUpgradeCost('CLEANER', 2);
  const expectedCurrMkt = hooks.staffMarketWage(clCustom);
  const expectedNextMkt = hooks.staffMarketWage({ role: 'CLEANER', level: 3 });
  assert.ok(inspPreview.textContent.includes('Lvl 2 → Lvl 3'), 'Preview must show current -> next level');
  assert.ok(inspPreview.textContent.includes(`$${expectedCost}`), 'Preview must show training cost');
  assert.ok(inspPreview.textContent.includes(`$${expectedCurrMkt}/day → $${expectedNextMkt}/day`), 'Preview must show current -> next market wage');
  assert.ok(inspPreview.textContent.includes('Custom wage preserved ($110/day)'), 'Preview must show custom wage preservation notice');

  // 2. Inspector for Level 5 Max Level Scooper
  hooks.setInspector({ kind: 'staff', id: scMax.id });
  hooks.renderInspector();
  const maxInspText = document.getElementById('insp-body').textContent;
  assert.ok(maxInspText.includes('Max Level'), 'Level 5 Inspector must show Max Level state');
  assert.ok(maxInspText.includes('MAX LEVEL (700 XP)'), 'Level 5 Inspector must show 700 XP Max Level badge');
  assert.equal(document.getElementById('insp-jobs-today').textContent, '7');
  assert.equal(document.getElementById('insp-total-jobs').textContent, '145');
  assert.equal(document.getElementById('insp-train'), null, 'Level 5 Inspector must not show Train button');
  assert.equal(document.getElementById('insp-train-preview'), null, 'Level 5 Inspector must not show Train preview');

  // 3. Staff Roster modal
  hooks.openModal('staffRoster');
  const modalText = document.getElementById('modal-body').textContent;
  assert.ok(modalText.includes('175 / 250'), 'Roster must show compact XP progress');
  assert.ok(modalText.includes('Jobs: 4 today • 21 lifetime'), 'Roster must show Jobs Today and Lifetime Jobs');
  assert.ok(modalText.includes('Lvl 5 • Max Level (700 XP)'), 'Roster must show Level 5 Max Level state');
  assert.equal(modalText.toLowerCase().includes('productivity rating'), false, 'Roster must not label job counts as productivity ratings');
  const rosterPreview = document.querySelector(`[data-train-preview="${clCustom.id}"]`);
  assert.ok(rosterPreview, 'Roster must show inline training preview for trainable staff');
  assert.ok(rosterPreview.textContent.includes('Train Lvl 2 → Lvl 3'));
  assert.ok(rosterPreview.textContent.includes(`Cost $${expectedCost}`));
  assert.ok(rosterPreview.textContent.includes(`Market wage $${expectedCurrMkt} → $${expectedNextMkt}/day`));
  assert.ok(rosterPreview.textContent.includes('Custom wage preserved ($110/day)'));
  assert.equal(document.querySelector(`[data-train-preview="${scMax.id}"]`), null, 'Roster must not show training preview for Level 5 staff');
});

test('S7B-13. Save/load persistence (SCHEMA_VERSION=2), legacy save defaults, and invalid/out-of-range sanitization', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;

  assert.equal(B.SaveCore.SCHEMA_VERSION, 2, 'SCHEMA_VERSION must remain 2');

  const stValid = makeStaff({
    id: 'st_persist',
    name: 'Taylor',
    role: 'CLEANER',
    level: 3,
    xp: 310,
    jobsToday: 6,
    totalJobs: 42,
    lastLevelUpDay: 5,
    customWage: 88
  });
  park.staff.push(stValid);

  // Round-trip save & load on the same day -> preserves all 4 fields including jobsToday
  const envelope = B.SaveCore.createCanonicalEnvelope(hooks.getState(), 1);
  assert.equal(envelope.schemaVersion, 2);
  const reloaded = B.SaveCore.sanitizeGameState(JSON.parse(JSON.stringify(envelope.data)));
  const reloadedStaff = reloaded.parks[reloaded.activeParkId].staff[0];
  assert.equal(reloadedStaff.xp, 310);
  assert.equal(reloadedStaff.jobsToday, 6, 'Same-day save/load must preserve jobsToday');
  assert.equal(reloadedStaff.totalJobs, 42);
  assert.equal(reloadedStaff.lastLevelUpDay, 5);
  assert.equal(reloadedStaff.customWage, 88);

  // Legacy save missing all 4 Stage 7B fields -> neutral defaults (0, 0, 0, null), zero fabricated history
  const legacyRaw = JSON.parse(JSON.stringify(envelope.data));
  const legacyStaff = legacyRaw.parks[legacyRaw.activeParkId].staff[0];
  delete legacyStaff.xp;
  delete legacyStaff.jobsToday;
  delete legacyStaff.totalJobs;
  delete legacyStaff.lastLevelUpDay;
  const sanitizedLegacy = B.SaveCore.sanitizeGameState(legacyRaw);
  const migratedStaff = sanitizedLegacy.parks[sanitizedLegacy.activeParkId].staff[0];
  assert.equal(migratedStaff.level, 3, 'Legacy staff level must be preserved');
  assert.equal(migratedStaff.customWage, 88, 'Legacy staff customWage must be preserved');
  assert.equal(migratedStaff.xp, 0, 'Missing legacy xp must default to 0 (no fabricated XP)');
  assert.equal(migratedStaff.jobsToday, 0, 'Missing legacy jobsToday must default to 0');
  assert.equal(migratedStaff.totalJobs, 0, 'Missing legacy totalJobs must default to 0');
  assert.equal(migratedStaff.lastLevelUpDay, null, 'Missing legacy lastLevelUpDay must default to null');

  // Invalid / out-of-range values sanitized cleanly
  const badCases = [
    { raw: { xp: -10, jobsToday: -3, totalJobs: -5, lastLevelUpDay: 0 }, expect: { xp: 0, jobsToday: 0, totalJobs: 0, lastLevelUpDay: null } },
    { raw: { xp: 999, jobsToday: 3.8, totalJobs: 11.7, lastLevelUpDay: -1 }, expect: { xp: 700, jobsToday: 3, totalJobs: 11, lastLevelUpDay: null } },
    { raw: { xp: NaN, jobsToday: NaN, totalJobs: Infinity, lastLevelUpDay: 2.5 }, expect: { xp: 0, jobsToday: 0, totalJobs: 0, lastLevelUpDay: null } },
    { raw: { xp: 42.9, jobsToday: '7', totalJobs: null, lastLevelUpDay: '5' }, expect: { xp: 42, jobsToday: 0, totalJobs: 0, lastLevelUpDay: null } },
    { raw: { xp: 700, jobsToday: 0, totalJobs: 100, lastLevelUpDay: 14 }, expect: { xp: 700, jobsToday: 0, totalJobs: 100, lastLevelUpDay: 14 } }
  ];

  for (const tc of badCases) {
    const rawState = JSON.parse(JSON.stringify(envelope.data));
    Object.assign(rawState.parks[rawState.activeParkId].staff[0], tc.raw);
    const cleaned = B.SaveCore.sanitizeGameState(rawState).parks[rawState.activeParkId].staff[0];
    assert.equal(cleaned.xp, tc.expect.xp, `xp sanitization failed for ${JSON.stringify(tc.raw)}`);
    assert.equal(cleaned.jobsToday, tc.expect.jobsToday, `jobsToday sanitization failed for ${JSON.stringify(tc.raw)}`);
    assert.equal(cleaned.totalJobs, tc.expect.totalJobs, `totalJobs sanitization failed for ${JSON.stringify(tc.raw)}`);
    assert.equal(cleaned.lastLevelUpDay, tc.expect.lastLevelUpDay, `lastLevelUpDay sanitization failed for ${JSON.stringify(tc.raw)}`);
  }

  // normalizeLoadedState also safely backfills neutral defaults if called directly
  const normRaw = JSON.parse(JSON.stringify(legacyRaw));
  const normOut = hooks.normalizeLoadedState(normRaw);
  const normSt = normOut.parks[normOut.activeParkId].staff[0];
  assert.equal(normSt.xp, 0);
  assert.equal(normSt.jobsToday, 0);
  assert.equal(normSt.totalJobs, 0);
  assert.equal(normSt.lastLevelUpDay, null);
});

test('S7B-14. Economy wage/training formulas remain unchanged and root/docs parity holds at barkitect-pwa-v55', () => {
  const env = createGameEnv();
  const { hooks } = env;

  // Verify exact Stage 7A/baseline wage & training cost formulas are completely unchanged
  const roles = hooks.CATALOG.STAFF_ROLES;
  assert.equal(hooks.staffMarketWage({ role: 'SCOOPER', level: 1 }), roles.SCOOPER.wage);
  assert.equal(hooks.staffMarketWage({ role: 'SCOOPER', level: 2 }), roles.SCOOPER.wage + 10);
  assert.equal(hooks.staffMarketWage({ role: 'CLEANER', level: 1 }), roles.CLEANER.wage);
  assert.equal(hooks.staffMarketWage({ role: 'CLEANER', level: 5 }), roles.CLEANER.wage + 40);
  assert.equal(hooks.staffMarketWage({ role: 'ATTENDANT', level: 1 }), roles.ATTENDANT.wage);
  assert.equal(hooks.staffMarketWage({ role: 'TRAINER', level: 1 }), roles.TRAINER.wage);
  const fairC2 = hooks.staffMarketWage({ role: 'CLEANER', level: 2 });
  assert.equal(hooks.staffMinWage({ role: 'CLEANER', level: 2 }), Math.max(10, Math.round(fairC2 * 0.6)));
  assert.equal(hooks.staffMaxWage({ role: 'CLEANER', level: 2 }), Math.max(hooks.staffMinWage({ role: 'CLEANER', level: 2 }) + 10, Math.round(fairC2 * 1.6)));
  assert.equal(hooks.staffUpgradeCost('CLEANER', 1), Math.floor(roles.CLEANER.hire * (0.9 + 1 * 0.85)));
  assert.equal(hooks.staffUpgradeCost('CLEANER', 2), Math.floor(roles.CLEANER.hire * (0.9 + 2 * 0.85)));

  // Root / docs SW parity at barkitect-pwa-v55
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v55';"), 'docs/sw.js must be at barkitect-pwa-v55');
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v55';"), 'sw.js must be at barkitect-pwa-v55');
  assert.equal(docsSw, rootSw.replace(/'\.\/docs\//g, "'./"), 'docs/sw.js and root sw.js must stay strictly mirrored');

  // Manifests & HTML entry parity
  assert.ok(docsManifest.includes('Barkitect Tycoon') && rootManifest.includes('Barkitect Tycoon'));
  assert.ok(docsHtml.includes('id="badge-staff"') && rootHtml.includes('id="badge-staff"'));
});
