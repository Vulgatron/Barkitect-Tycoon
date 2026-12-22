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
        `  B.__s7cHooks = {
    getState: () => state,
    CATALOG,
    activePark: () => activePark(),
    rebuildNav: () => rebuildNav(),
    assignAttendants: (p) => assignAttendants(p),
    onNewDay: (p) => onNewDay(p),
    normalizeLoadedState: (raw) => normalizeLoadedState(raw),
    staffMarketWage: (st) => staffMarketWage(st),
    staffEffectiveWage: (st) => staffEffectiveWage(st),
    staffMinWage: (st) => staffMinWage(st),
    staffMaxWage: (st) => staffMaxWage(st),
    staffUpgradeCost: (r, l) => staffUpgradeCost(r, l),
    checkAutoSatisfyPayRequest: (p, st) => checkAutoSatisfyPayRequest(p, st),
    openPayRequestModal: (staffId) => openPayRequestModal(staffId),
    requestHireStaff: (role, returnModal) => requestHireStaff(role, returnModal),
    confirmPendingHire: (token) => confirmPendingHire(token),
    getPendingHireToken: () => (pendingHireCandidate ? pendingHireCandidate.token : null),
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
  const hooks = window.Barkitect.__s7cHooks;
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
  state.dayNumber = 5;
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
    morale: typeof overrides.morale === 'number' ? overrides.morale : 80,
    personality: overrides.personality || 'CHEERFUL',
    hiredDay: overrides.hiredDay !== undefined ? overrides.hiredDay : 1,
    hiredDayUncertain: overrides.hiredDayUncertain !== undefined ? overrides.hiredDayUncertain : false,
    lastFeedbackDay: overrides.lastFeedbackDay || 0,
    lowMoraleDays: overrides.lowMoraleDays || 0,
    criticalMoraleDays: overrides.criticalMoraleDays || 0,
    lastPayRequestDay: overrides.lastPayRequestDay || 0,
    payRequestDeclines: overrides.payRequestDeclines || 0,
    resignationWarningDay: overrides.resignationWarningDay || 0,
    pendingPayRequest: overrides.pendingPayRequest || null,
    recentDialogueIds: overrides.recentDialogueIds || [],
    lastMoraleFactors: overrides.lastMoraleFactors || [],
    moraleHistory: Array.isArray(overrides.moraleHistory) ? overrides.moraleHistory : [],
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

function plain(val) {
  return JSON.parse(JSON.stringify(val));
}

// =========================================================================
// S7C-01: Daily morale history recording, deduplication, and 7-day cap
// =========================================================================
test('S7C-01. Morale history records at daily transition, avoids same-day duplicates, and caps at 7 recent entries', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;
  const state = hooks.getState();

  state.dayNumber = 1;
  const st = makeStaff({ id: 'emp_hist', name: 'Mina', role: 'SCOOPER', morale: 75, hiredDay: 1 });
  park.staff.push(st);

  // Run 9 consecutive day transitions -> history must keep strictly the 7 most recent chronological entries
  for (let d = 1; d <= 9; d++) {
    state.dayNumber = d;
    hooks.onNewDay(park);
  }
  assert.equal(st.moraleHistory.length, 7, 'moraleHistory must be capped at 7 entries');
  assert.deepEqual(
    plain(st.moraleHistory.map((e) => e.day)),
    [3, 4, 5, 6, 7, 8, 9],
    'moraleHistory must retain the 7 most recent days in ascending order'
  );
  for (const sample of st.moraleHistory) {
    assert.ok(Number.isInteger(sample.day) && sample.day >= 1);
    assert.ok(typeof sample.morale === 'number' && sample.morale >= 0 && sample.morale <= 100);
  }

  // Recording the same completed day twice must overwrite in place, never duplicate
  B.StaffSystem.recordMoraleHistorySample(st, 9, 64);
  B.StaffSystem.recordMoraleHistorySample(st, 9, 68);
  assert.equal(st.moraleHistory.length, 7, 'duplicate day sample must not increase length');
  const day9Entries = st.moraleHistory.filter((e) => e.day === 9);
  assert.equal(day9Entries.length, 1, 'same day must have exactly one sample');
  assert.equal(day9Entries[0].morale, 68, 'latest value for the same day must win');
});

// =========================================================================
// S7C-02: Morale history sanitization, persistence, and legacy empty default
// =========================================================================
test('S7C-02. Malformed moraleHistory is sanitized safely, valid history persists across save/load, and legacy saves keep empty history', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;

  const dirty = [
    null,
    'bad',
    42,
    { day: 0, morale: 50 },
    { day: -2, morale: 60 },
    { day: 1.5, morale: 60 },
    { day: 5, morale: NaN },
    { day: 5, morale: Infinity },
    { day: 10, morale: 145 },
    { day: 2, morale: -20 },
    { day: 6, morale: 71 },
    { day: 6, morale: 74 }, // duplicate day -> latest wins
    { day: 3, morale: 55 },
    { day: 4, morale: 58 },
    { day: 7, morale: 79 },
    { day: 8, morale: 81 },
    { day: 9, morale: 85 },
    { day: 11, morale: 88 }
  ];
  const cleaned = B.StaffSystem.sanitizeMoraleHistory(dirty);
  assert.equal(cleaned.length, 7, 'sanitized history must cap at 7 entries');
  assert.deepEqual(
    plain(cleaned),
    [
      { day: 4, morale: 58 },
      { day: 6, morale: 74 },
      { day: 7, morale: 79 },
      { day: 8, morale: 81 },
      { day: 9, morale: 85 },
      { day: 10, morale: 100 },
      { day: 11, morale: 88 }
    ],
    'sanitized history must drop invalid entries, clamp 0..100, dedupe by day, sort ascending, and cap at 7'
  );

  // Round-trip via SaveCore envelope + normalizeLoadedState
  const st = makeStaff({ id: 'emp_save', name: 'Owen', moraleHistory: cleaned, hiredDay: 2, hiredDayUncertain: false });
  const legacyNoHistory = makeStaff({ id: 'emp_legacy', name: 'Tessa', hiredDay: 1 });
  delete legacyNoHistory.moraleHistory;
  delete legacyNoHistory.hiredDayUncertain;
  park.staff.push(st, legacyNoHistory);

  const envelope = B.SaveCore.createCanonicalEnvelope(hooks.getState(), 1);
  const savedStaff = envelope.data.parks[hooks.getState().activeParkId].staff;
  const savedOwen = savedStaff.find((s) => s.id === 'emp_save');
  const savedTessa = savedStaff.find((s) => s.id === 'emp_legacy');

  assert.deepEqual(plain(savedOwen.moraleHistory), plain(cleaned), 'valid moraleHistory must persist through SaveCore');
  assert.equal(savedOwen.hiredDayUncertain, false);
  assert.deepEqual(plain(savedTessa.moraleHistory), [], 'missing moraleHistory must default to empty [] with zero fabricated samples');
  assert.equal(savedTessa.hiredDayUncertain, true, 'legacy unflagged hiredDay === 1 must conservatively infer hiredDayUncertain = true');

  // Legacy Android-array save migration must not invent history and must mark hire date uncertain
  const legacyArrayJson = JSON.stringify({
    cash: 1500,
    day: 12,
    activePark: 'meadow',
    parks: [
      {
        parkId: 'meadow',
        structures: [],
        paths: [],
        staff: [{ id: 'old_1', name: 'Retro', role: 'scooper', level: 2, morale: 70 }]
      }
    ]
  });
  const migratedRes = B.SaveCore.validateAndMigrateSavePayload(legacyArrayJson);
  assert.equal(migratedRes.ok, true, `legacy array save migration must succeed (${migratedRes.error || ''})`);
  const migratedEmp = migratedRes.envelope.data.parks.NEIGHBORHOOD_MEADOW.staff[0];
  assert.deepEqual(plain(migratedEmp.moraleHistory), [], 'legacy migrated employee must not invent historical morale samples');
  assert.equal(migratedEmp.hiredDayUncertain, true, 'legacy migrated employee must have hiredDayUncertain = true');

  // Legacy v2 save whose staff entry omits hiredDay and moraleHistory must also mark hiredDayUncertain = true and keep []
  const legacyV2Json = JSON.stringify({
    format: B.SaveCore.FORMAT_ID,
    schemaVersion: 2,
    data: {
      cash: 2500,
      dayNumber: 15,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          structures: [],
          paths: [],
          staff: [{ id: 'old_v2', name: 'Vintage', role: 'CLEANER', level: 1, morale: 72 }]
        }
      }
    }
  });
  const v2Res = B.SaveCore.validateAndMigrateSavePayload(legacyV2Json);
  assert.equal(v2Res.ok, true, `legacy v2 save must validate (${v2Res.error || ''})`);
  const v2Emp = v2Res.envelope.data.parks.NEIGHBORHOOD_MEADOW.staff[0];
  assert.deepEqual(plain(v2Emp.moraleHistory), [], 'v2 save without moraleHistory must stay empty []');
  assert.equal(v2Emp.hiredDayUncertain, true, 'v2 save without explicit hiredDay must mark hiredDayUncertain = true');
});

// =========================================================================
// S7C-03: Morale trend classification (TRACKING, IMPROVING, DECLINING, STABLE)
// =========================================================================
test('S7C-03. getMoraleTrend accurately classifies insufficient data, improving, declining, and stable morale histories', () => {
  const env = createGameEnv();
  const { B } = env;

  const emptyTrend = B.StaffSystem.getMoraleTrend({ moraleHistory: [] });
  assert.equal(emptyTrend.direction, 'TRACKING');
  assert.equal(emptyTrend.sampleCount, 0);
  assert.equal(emptyTrend.bars.length, 0);

  const oneDayTrend = B.StaffSystem.getMoraleTrend({ moraleHistory: [{ day: 1, morale: 76 }] });
  assert.equal(oneDayTrend.direction, 'TRACKING');
  assert.equal(oneDayTrend.label, '1d Logged');
  assert.equal(oneDayTrend.bars.length, 1);

  const improving = B.StaffSystem.getMoraleTrend({
    moraleHistory: [
      { day: 1, morale: 58 },
      { day: 2, morale: 63 },
      { day: 3, morale: 70 }
    ]
  });
  assert.equal(improving.direction, 'IMPROVING');
  assert.equal(improving.delta, 12);
  assert.equal(improving.cls, 'green');
  assert.equal(improving.bars.length, 3);

  const declining = B.StaffSystem.getMoraleTrend({
    moraleHistory: [
      { day: 1, morale: 74 },
      { day: 2, morale: 66 },
      { day: 3, morale: 59 }
    ]
  });
  assert.equal(declining.direction, 'DECLINING');
  assert.equal(declining.delta, -15);
  assert.equal(declining.cls, 'coral');

  const stable = B.StaffSystem.getMoraleTrend({
    moraleHistory: [
      { day: 1, morale: 75 },
      { day: 2, morale: 76 },
      { day: 3, morale: 74 },
      { day: 4, morale: 76 }
    ]
  });
  assert.equal(stable.direction, 'STABLE');
  assert.equal(stable.cls, 'sky');
});

// =========================================================================
// S7C-04: Tenure milestones (7, 14, 30 completed days) & exact-day non-repeat
// =========================================================================
test('S7C-04. Tenure milestones recognize 7, 14, and 30 completed days accurately without repeating daily', () => {
  const env = createGameEnv();
  const { B } = env;
  const st = makeStaff({ id: 'emp_ten', hiredDay: 5, hiredDayUncertain: false });

  // Day 5 -> 0 completed days (hired today)
  const d0 = B.StaffSystem.getTenureInfo(st, 5);
  assert.equal(d0.uncertain, false);
  assert.equal(d0.completedDays, 0);
  assert.deepEqual(plain(d0.achievedMilestones), []);
  assert.equal(d0.nextMilestone, 7);
  assert.equal(d0.daysUntilNext, 7);
  assert.equal(d0.justReachedMilestone, null);

  // Day 11 -> 6 completed days (1 day before 7-day milestone)
  const d6 = B.StaffSystem.getTenureInfo(st, 11);
  assert.equal(d6.completedDays, 6);
  assert.equal(d6.highestMilestone, null);
  assert.equal(d6.nextMilestone, 7);
  assert.equal(d6.daysUntilNext, 1);
  assert.equal(d6.justReachedMilestone, null);

  // Day 12 -> exactly 7 completed days
  const d7 = B.StaffSystem.getTenureInfo(st, 12);
  assert.equal(d7.completedDays, 7);
  assert.deepEqual(plain(d7.achievedMilestones), [7]);
  assert.equal(d7.highestMilestone, 7);
  assert.equal(d7.nextMilestone, 14);
  assert.equal(d7.justReachedMilestone, 7);
  assert.ok(d7.milestoneBadge.includes('Reached 7-Day'));

  // Day 13 -> 8 completed days -> milestone stays achieved, justReachedMilestone clears (no daily repeat)
  const d8 = B.StaffSystem.getTenureInfo(st, 13);
  assert.equal(d8.completedDays, 8);
  assert.equal(d8.highestMilestone, 7);
  assert.equal(d8.justReachedMilestone, null);
  assert.equal(d8.milestoneBadge, '7-Day Milestone');

  // Day 19 -> 14 completed days
  const d14 = B.StaffSystem.getTenureInfo(st, 19);
  assert.equal(d14.completedDays, 14);
  assert.deepEqual(plain(d14.achievedMilestones), [7, 14]);
  assert.equal(d14.justReachedMilestone, 14);
  assert.equal(d14.nextMilestone, 30);

  // Day 35 -> 30 completed days
  const d30 = B.StaffSystem.getTenureInfo(st, 35);
  assert.equal(d30.completedDays, 30);
  assert.deepEqual(plain(d30.achievedMilestones), [7, 14, 30]);
  assert.equal(d30.highestMilestone, 30);
  assert.equal(d30.justReachedMilestone, 30);
  assert.equal(d30.nextMilestone, null);

  // Day 36 -> 31 completed days -> no repeat
  const d31 = B.StaffSystem.getTenureInfo(st, 36);
  assert.equal(d31.justReachedMilestone, null);
  assert.equal(d31.milestoneBadge, '30-Day Milestone');
});

// =========================================================================
// S7C-05: Zero gameplay bonuses from tenure + reassignment preserves hire date
// =========================================================================
test('S7C-05. Tenure milestones grant zero cash/wage/XP/morale bonuses and reassignment preserves hire date', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;
  const state = hooks.getState();

  const att = makeStaff({
    id: 'att_ten',
    name: 'Sam',
    role: 'ATTENDANT',
    level: 1,
    morale: 80,
    hiredDay: 1,
    hiredDayUncertain: false,
    xp: 25
  });
  const cl = makeStaff({
    id: 'cl_ten',
    name: 'Nora',
    role: 'CLEANER',
    duty: 'FLOATING',
    level: 1,
    morale: 80,
    hiredDay: 1,
    hiredDayUncertain: false
  });
  park.staff.push(att, cl);

  // Reassign Attendant to a booth and switch Cleaner duty -> hiredDay & hiredDayUncertain remain intact
  park.structures.push({
    id: 'stall_1',
    type: 'TREAT_STAND',
    x: 16,
    y: 16,
    rotation: 0,
    condition: 100,
    isBroken: false,
    assignedAttendantId: null,
    price: 6
  });
  hooks.assignAttendants(park);
  cl.duty = 'REPAIRS';
  assert.equal(att.assignedStructureId, 'stall_1');
  assert.equal(att.hiredDay, 1);
  assert.equal(att.hiredDayUncertain, false);
  assert.equal(cl.hiredDay, 1);
  assert.equal(cl.hiredDayUncertain, false);

  // Compare daily wage and morale delta on day 6 (before milestone) vs day 8 (7 completed days)
  const marketBefore = hooks.staffMarketWage(att);
  const effectiveBefore = hooks.staffEffectiveWage(att);
  const helpers = {
    staffMarketWage: hooks.staffMarketWage,
    staffEffectiveWage: hooks.staffEffectiveWage
  };
  const snapDay6 = B.StaffSystem.computeParkSnapshot(park, hooks.CATALOG, 6);
  const snapDay8 = B.StaffSystem.computeParkSnapshot(park, hooks.CATALOG, 8);
  const eval6 = B.StaffSystem.evaluateEmployeeMoraleFactors(att, snapDay6, helpers);
  const eval8 = B.StaffSystem.evaluateEmployeeMoraleFactors(att, snapDay8, helpers);

  assert.equal(hooks.staffMarketWage(att), marketBefore, 'tenure must not change market wage');
  assert.equal(hooks.staffEffectiveWage(att), effectiveBefore, 'tenure must not change effective wage');
  assert.equal(eval8.delta, eval6.delta, '7-day tenure milestone must not add any hidden morale bonus');

  // Crossing day 8 via onNewDay must not add cash bonus or XP bonus (only exact payroll + structure upkeep deducted)
  state.cash = 10000;
  state.dayNumber = 8;
  const xpBefore = att.xp;
  const expectedPayroll = hooks.staffEffectiveWage(att) + hooks.staffEffectiveWage(cl);
  const expectedUpkeep = hooks.CATALOG.STRUCTURES.TREAT_STAND.upkeep || 0;
  hooks.onNewDay(park);
  assert.equal(att.xp, xpBefore, 'tenure milestone must not grant XP');
  assert.equal(state.cash, 10000 - expectedPayroll - expectedUpkeep, 'tenure milestone must not grant cash bonus (only exact payroll + structure upkeep deducted)');
});

// =========================================================================
// S7C-06: Conservative legacy hire-date handling
// =========================================================================
test('S7C-06. Legacy employees with uncertain or missing hire dates do not claim historical tenure milestones', () => {
  const env = createGameEnv();
  const { B } = env;

  const uncertainEmp = makeStaff({ id: 'leg_1', hiredDay: 1, hiredDayUncertain: true });
  const info = B.StaffSystem.getTenureInfo(uncertainEmp, 40);
  assert.equal(info.uncertain, true);
  assert.equal(info.completedDays, null);
  assert.deepEqual(plain(info.achievedMilestones), []);
  assert.equal(info.highestMilestone, null);
  assert.equal(info.justReachedMilestone, null);
  assert.ok(/legacy/i.test(info.durationLabel));

  const missingHiredDayEmp = { id: 'leg_2', name: 'Old', role: 'SCOOPER', level: 1, morale: 75 };
  const infoMissing = B.StaffSystem.getTenureInfo(missingHiredDayEmp, 40);
  assert.equal(infoMissing.uncertain, true);
  assert.deepEqual(plain(infoMissing.achievedMilestones), []);
});

// =========================================================================
// S7C-07: Pay satisfaction clarity & unchanged economy formulas
// =========================================================================
test('S7C-07. Pay satisfaction summary distinguishes all pay bands and custom vs market wages while keeping wage formulas unchanged', () => {
  const env = createGameEnv();
  const { hooks, B } = env;
  const helpers = {
    staffMarketWage: hooks.staffMarketWage,
    staffEffectiveWage: hooks.staffEffectiveWage
  };

  // Standard (market) employee
  const stdEmp = makeStaff({ id: 'p_std', role: 'CLEANER', level: 2 });
  const market = hooks.staffMarketWage(stdEmp);
  assert.equal(market, hooks.CATALOG.STAFF_ROLES.CLEANER.wage + (2 - 1) * 10, 'market wage formula unchanged');
  const sStd = B.StaffSystem.getPaySatisfactionSummary(stdEmp, helpers);
  assert.equal(sStd.band, 'AT_MARKET');
  assert.equal(sStd.hasCustomWage, false);
  assert.ok(sStd.comparisonText.includes('Standard'));

  // Severely below market custom wage
  const sevEmp = makeStaff({ id: 'p_sev', role: 'CLEANER', level: 2, customWage: Math.floor(market * 0.65) });
  const sSev = B.StaffSystem.getPaySatisfactionSummary(sevEmp, helpers);
  assert.equal(sSev.band, 'SEVERELY_BELOW');
  assert.equal(sSev.hasCustomWage, true);
  assert.ok(sSev.comparisonText.includes('Custom') && sSev.comparisonText.includes(`$${market}/day`));

  // Below market custom wage
  const belEmp = makeStaff({ id: 'p_bel', role: 'CLEANER', level: 2, customWage: Math.round(market * 0.80) });
  assert.equal(B.StaffSystem.getPaySatisfactionSummary(belEmp, helpers).band, 'BELOW');

  // Near market custom wage
  const nearEmp = makeStaff({ id: 'p_near', role: 'CLEANER', level: 2, customWage: Math.round(market * 0.92) });
  assert.equal(B.StaffSystem.getPaySatisfactionSummary(nearEmp, helpers).band, 'NEAR_BELOW');

  // Above market custom wage
  const aboveEmp = makeStaff({ id: 'p_abv', role: 'CLEANER', level: 2, customWage: Math.round(market * 1.25) });
  const sAbove = B.StaffSystem.getPaySatisfactionSummary(aboveEmp, helpers);
  assert.equal(sAbove.band, 'ABOVE');
  assert.ok(sAbove.comparisonText.includes('above'));
});

// =========================================================================
// S7C-08: Pending pay request, declined note, auto-satisfy, and modal clarity
// =========================================================================
test('S7C-08. Pay request modal contrasts current/market/requested wages, declined note shows cleanly, and manual raise auto-satisfies', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B, document } = env;
  const helpers = {
    staffMarketWage: hooks.staffMarketWage,
    staffEffectiveWage: hooks.staffEffectiveWage,
    staffMinWage: hooks.staffMinWage,
    staffMaxWage: hooks.staffMaxWage
  };

  const st = makeStaff({
    id: 'emp_payreq',
    name: 'Devon',
    role: 'SCOOPER',
    level: 2,
    morale: 42,
    customWage: 24,
    payRequestDeclines: 1,
    pendingPayRequest: {
      id: 'req_1',
      currentWage: 24,
      requestedWage: 34,
      pctIncrease: 42,
      reason: 'Below market pay ($24 vs $30/day).',
      createdDay: 4,
      moraleAtRequest: 42
    }
  });
  park.staff.push(st);

  // While request is pending, declinedNote is suppressed (no duplicate clutter)
  const summaryPending = B.StaffSystem.getPaySatisfactionSummary(st, helpers);
  assert.ok(summaryPending.pendingRequest);
  assert.equal(summaryPending.declinedNote, null, 'declinedNote must stay hidden while an active request is pending');

  // Pay Request Modal shows Current (Custom), Market Reference, Requested, and Prior Declines
  hooks.openPayRequestModal(st.id);
  const currentText = document.getElementById('payreq-current-wage')?.textContent || '';
  const marketText = document.getElementById('payreq-market-wage')?.textContent || '';
  const reqText = document.getElementById('payreq-requested-wage')?.textContent || '';
  const declinesText = document.getElementById('payreq-prior-declines')?.textContent || '';
  assert.ok(currentText.includes('$24/day') && currentText.includes('Custom'), `current wage row should clarify custom wage: ${currentText}`);
  assert.ok(marketText.includes(`$${hooks.staffMarketWage(st)}/day`), `market wage row must show market reference: ${marketText}`);
  assert.ok(reqText.includes('$34/day'), `requested wage row must show requested wage: ${reqText}`);
  assert.equal(declinesText.trim(), '1', 'prior declines row must show decline count');

  // Manual wage raise to >= requestedWage preserves existing auto-satisfy behavior
  st.customWage = 34;
  hooks.checkAutoSatisfyPayRequest(park, st);
  assert.equal(st.pendingPayRequest, null, 'manual wage meeting requestedWage must auto-satisfy pendingPayRequest');

  // Now that pending request is cleared, prior declined note surfaces cleanly
  const summaryAfter = B.StaffSystem.getPaySatisfactionSummary(st, helpers);
  assert.equal(summaryAfter.pendingRequest, null);
  assert.ok(summaryAfter.declinedNote && summaryAfter.declinedNote.includes('1 prior raise request declined'));
});

// =========================================================================
// S7C-09: Resignation guidance states & stale pay-factor suppression
// =========================================================================
test('S7C-09. Resignation guidance surfaces non-stale drivers, suppresses stale pay factors after raise, and distinguishes critical vs fragile recovery', () => {
  const env = createGameEnv();
  const { hooks, B } = env;
  const helpers = {
    staffMarketWage: hooks.staffMarketWage,
    staffEffectiveWage: hooks.staffEffectiveWage
  };

  // 1. WARNING_CRITICAL with underpaid wage + litter factor
  const critEmp = makeStaff({
    id: 'emp_crit',
    role: 'SCOOPER',
    level: 2,
    morale: 16,
    customWage: 18,
    resignationWarningDay: 6,
    lastMoraleFactors: ['Severely underpaid ($18 vs $30/day)', 'Heavy park cleanup (10 messes)']
  });
  const gCrit = B.StaffSystem.getResignationGuidance(critEmp, 7, helpers);
  assert.equal(gCrit.state, 'WARNING_CRITICAL');
  assert.equal(gCrit.active, true);
  assert.equal(gCrit.cls, 'warning');
  assert.ok(gCrit.drivers.length >= 1 && gCrit.drivers.length <= 2);
  assert.ok(gCrit.actions.some((a) => /wage|market/i.test(a)), 'must include concrete wage action');

  // 2. Player raises pay to market & morale lifts into fragile recovery (20..29%) -> stale pay complaint suppressed!
  critEmp.customWage = hooks.staffMarketWage(critEmp);
  critEmp.morale = 25;
  const gRec = B.StaffSystem.getResignationGuidance(critEmp, 7, helpers);
  assert.equal(gRec.state, 'WARNING_RECOVERING');
  assert.equal(gRec.cls, 'recovery');
  assert.ok(gRec.recoveryNote.includes('30%+'), 'fragile recovery must explain reaching 30%+ clears risk');
  assert.equal(
    gRec.drivers.some((d) => /underpaid|below market/i.test(d)),
    false,
    'stale pay-deficit factor must be suppressed once live wage is at market'
  );
  assert.ok(
    gRec.drivers.some((d) => /cleanup/i.test(d)),
    'still-relevant workload/cleanup driver must remain visible'
  );

  // 3. Morale < 20 without warning yet -> AT_RISK
  const riskEmp = makeStaff({ id: 'emp_risk', morale: 17, resignationWarningDay: 0 });
  const gRisk = B.StaffSystem.getResignationGuidance(riskEmp, 7, helpers);
  assert.equal(gRisk.state, 'AT_RISK');
  assert.equal(gRisk.active, true);

  // 4. Healthy employee -> NONE
  const okEmp = makeStaff({ id: 'emp_ok', morale: 78, resignationWarningDay: 0 });
  const gOk = B.StaffSystem.getResignationGuidance(okEmp, 7, helpers);
  assert.equal(gOk.state, 'NONE');
  assert.equal(gOk.active, false);
});

// =========================================================================
// S7C-10: Preserve fragile recovery buffer (20–29%), clearance at 30%+, and personality timing
// =========================================================================
test('S7C-10. Existing fragile 20-29% recovery buffer, 30%+ warning clearance, and personality thresholds remain intact', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;
  const helpers = {
    staffMarketWage: hooks.staffMarketWage,
    staffEffectiveWage: hooks.staffEffectiveWage,
    staffMinWage: hooks.staffMinWage,
    staffMaxWage: hooks.staffMaxWage
  };

  // Employee with active warning at morale 24 (fragile zone 20..29%): keep morale in 20..29% -> warning stays active, no resignation
  const fragile = makeStaff({
    id: 'emp_frag',
    name: 'Rory',
    role: 'SCOOPER',
    morale: 24,
    personality: 'DEDICATED',
    resignationWarningDay: 4,
    criticalMoraleDays: 2,
    hiredDay: 1
  });
  park.staff.push(fragile);
  park.litter = Array.from({ length: 5 }, (_, i) => ({ id: `l_${i}`, fx: 16.5, fy: 16.5 })); // mild litter keeps delta near 0/-1 -> stays in 20-29%

  const resFragile = B.StaffSystem.processDailyStaffUpdate(park, 5, { catalog: hooks.CATALOG, helpers });
  assert.equal(resFragile.resignations.length, 0, 'employee in 20-29% fragile recovery must not resign');
  assert.equal(park.staff.length, 1);
  assert.ok(fragile.morale >= 20 && fragile.morale < 30, `expected fragile morale 20..29, got ${fragile.morale}`);
  assert.equal(fragile.resignationWarningDay, 4, 'warning must stay active while morale remains below 30%');
  assert.equal(fragile.moraleHistory.length, 1, 'daily update must also log morale sample');

  // Clean park + generous wage pushes morale >= 30% -> warning clears!
  park.litter = [];
  fragile.customWage = Math.round(hooks.staffMarketWage(fragile) * 1.25);
  fragile.morale = 29;
  B.StaffSystem.processDailyStaffUpdate(park, 6, { catalog: hooks.CATALOG, helpers });
  assert.ok(fragile.morale >= 30, `expected morale >= 30 after recovery, got ${fragile.morale}`);
  assert.equal(fragile.resignationWarningDay, 0, 'reaching 30%+ must clear resignationWarningDay');
  assert.equal(fragile.criticalMoraleDays, 0, 'reaching 30%+ must reset criticalMoraleDays');
});

// =========================================================================
// S7C-11: Inspector & Staff Roster UI consistency (trend, bars, tenure, pay clarity, declined note, single banner)
// =========================================================================
test('S7C-11. Staff Inspector and Staff Roster render consistent trend bars, tenure milestones, pay clarity, declined note, and unified recovery banner', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, document } = env;
  const state = hooks.getState();

  state.dayNumber = 15; // 14 completed days since hiredDay 1 -> exact 14-day milestone!
  const st = makeStaff({
    id: 'emp_ui',
    name: 'Harper',
    role: 'CLEANER',
    level: 2,
    morale: 25,
    hiredDay: 1,
    hiredDayUncertain: false,
    customWage: hooks.staffMarketWage({ role: 'CLEANER', level: 2 }),
    resignationWarningDay: 14,
    payRequestDeclines: 2,
    pendingPayRequest: null,
    lastMoraleFactors: ['Below market pay ($20 vs $35/day)', '2 attractions need maintenance'],
    moraleHistory: [
      { day: 11, morale: 16 },
      { day: 12, morale: 19 },
      { day: 13, morale: 22 },
      { day: 14, morale: 25 }
    ]
  });
  park.staff.push(st);

  // 1. Inspect Staff Inspector DOM
  hooks.setInspector({ kind: 'staff', id: st.id });
  hooks.renderInspector();

  const inspTrend = document.getElementById('insp-morale-trend');
  const inspTenure = document.getElementById('insp-tenure');
  const inspPay = document.getElementById('insp-pay-clarity');
  const inspBanner = document.getElementById('insp-resignation-banner');
  assert.ok(inspTrend, 'Inspector must render #insp-morale-trend');
  assert.equal(inspTrend.getAttribute('data-trend-dir'), 'IMPROVING');
  assert.equal(inspTrend.querySelectorAll('.morale-trend-bar').length, 4, 'Inspector must render 4 morale trend bars');
  assert.ok(inspTenure && inspTenure.textContent.includes('14 completed days') && inspTenure.textContent.includes('Reached 14-Day Milestone'));
  assert.ok(inspPay && inspPay.textContent.includes('Custom') && inspPay.textContent.includes('2 prior raise requests declined'));
  assert.ok(inspBanner, 'Inspector must render #insp-resignation-banner');
  assert.equal(inspBanner.getAttribute('data-resignation-state'), 'WARNING_RECOVERING');
  assert.equal(document.querySelectorAll('#insp-body .staff-alert-box.warning, #insp-body .staff-alert-box.recovery').length, 1, 'Inspector must show exactly one resignation/recovery banner');
  assert.equal(document.querySelectorAll('#insp-body .staff-factors-list').length, 0, 'Inspector must not duplicate factor list beneath active warning banner');
  assert.equal(/loyalty/i.test(document.getElementById('insp-body').textContent), false, 'Inspector must never mention loyalty');

  // 2. Inspect Staff Roster DOM -> must match Inspector semantics cleanly
  hooks.openModal('staffRoster');
  const rosterTrend = document.querySelector(`[data-morale-trend="${st.id}"]`);
  const rosterTenure = document.querySelector(`[data-tenure="${st.id}"]`);
  const rosterPay = document.querySelector(`[data-pay-clarity="${st.id}"]`);
  const rosterBanner = document.querySelector(`[data-resignation-banner="${st.id}"]`);
  assert.ok(rosterTrend, 'Roster must render morale trend row');
  assert.equal(rosterTrend.getAttribute('data-trend-dir'), 'IMPROVING');
  assert.equal(rosterTrend.querySelectorAll('.morale-trend-bar').length, 4, 'Roster must render matching 4 morale trend bars');
  assert.ok(rosterTenure && rosterTenure.textContent.includes('14 completed days') && rosterTenure.textContent.includes('Reached 14-Day Milestone'));
  assert.ok(rosterPay && rosterPay.textContent.includes('Custom') && rosterPay.textContent.includes('2 prior raise requests declined'));
  assert.ok(rosterBanner, 'Roster must render resignation/recovery banner');
  assert.equal(rosterBanner.getAttribute('data-resignation-state'), 'WARNING_RECOVERING');
  assert.equal(document.querySelectorAll(`#modal-body [data-resignation-banner="${st.id}"]`).length, 1, 'Roster must render exactly one warning/recovery banner per staff');
  assert.equal(/loyalty/i.test(document.getElementById('modal-body').textContent), false, 'Roster must never mention loyalty');
});

// =========================================================================
// S7C-12: Save schema v2 compatibility, zero loyalty leakage, and SW v56 parity
// =========================================================================
test('S7C-12. Save schema stays at v2 with zero loyalty fields, and root/docs SW parity holds at barkitect-pwa-v56', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;

  assert.equal(B.SaveCore.SCHEMA_VERSION, 2, 'SCHEMA_VERSION must remain 2');

  const emp = makeStaff({
    id: 'emp_schema',
    name: 'Kira',
    hiredDay: 2,
    hiredDayUncertain: false,
    moraleHistory: [{ day: 2, morale: 78 }, { day: 3, morale: 81 }],
    loyalty: 99 // injected extraneous field -> must be stripped by sanitizeStaff
  });
  park.staff.push(emp);

  const envelope = B.SaveCore.createCanonicalEnvelope(hooks.getState(), 1);
  assert.equal(envelope.schemaVersion, 2);
  const saved = envelope.data.parks[hooks.getState().activeParkId].staff[0];
  assert.equal('loyalty' in saved, false, 'loyalty must never be serialized');
  assert.deepEqual(plain(saved.moraleHistory), [{ day: 2, morale: 78 }, { day: 3, morale: 81 }]);
  assert.equal(saved.hiredDayUncertain, false);

  // Root / docs SW parity at barkitect-pwa-v56
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'docs/sw.js must be at barkitect-pwa-v56');
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'sw.js must be at barkitect-pwa-v56');
  assert.equal(docsSw, rootSw.replace(/'\.\/docs\//g, "'./"), 'docs/sw.js and root sw.js must stay strictly mirrored');

  // Manifest and HTML entry parity
  assert.ok(docsHtml.includes('id="badge-staff"') && rootHtml.includes('id="badge-staff"'));
  assert.equal(JSON.parse(docsManifest).name, JSON.parse(rootManifest).name);
});

// =========================================================================
// S7C-13: Legacy v2 hiredDay === 1 conservative uncertainty inference vs verified hires
// =========================================================================
test('S7C-13. Legacy v2 unflagged hiredDay=1 is conservatively uncertain while current day-1 hires, hiredDay>1, and explicit flags behave accurately across round trips', () => {
  const env = createGameEnv();
  const park = setupOpenPark(env);
  const { hooks, B } = env;
  const state = hooks.getState();

  // 1. Real current-game Day-1 hire via confirmPendingHire -> must have hiredDay: 1 and hiredDayUncertain: false
  state.dayNumber = 1;
  state.cash = 50000;
  hooks.requestHireStaff('SCOOPER', null);
  const token = hooks.getPendingHireToken();
  assert.ok(token, 'pending hire candidate token must be generated');
  const hiredOk = hooks.confirmPendingHire(token);
  assert.equal(hiredOk, true, 'Day-1 hire must succeed');
  const day1Hire = park.staff[park.staff.length - 1];
  assert.equal(day1Hire.hiredDay, 1);
  assert.equal(day1Hire.hiredDayUncertain, false, 'new Day-1 hire must initialize hiredDayUncertain: false');

  // Verify legitimate Day-1 hire earns 7/14/30-day milestones
  const day1AtDay8 = B.StaffSystem.getTenureInfo(day1Hire, 8);
  assert.equal(day1AtDay8.uncertain, false, 'verified Day-1 hire must not be treated as uncertain');
  assert.equal(day1AtDay8.completedDays, 7);
  assert.deepEqual(plain(day1AtDay8.achievedMilestones), [7]);
  assert.equal(day1AtDay8.justReachedMilestone, 7);

  // 2. Older v2 save payload containing multiple edge-case records (no hiredDayUncertain on legacy entries)
  const mixedV2Json = JSON.stringify({
    format: B.SaveCore.FORMAT_ID,
    schemaVersion: 2,
    data: {
      cash: 8000,
      dayNumber: 25,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          structures: [],
          paths: [],
          staff: [
            // Older v2 record: hiredDay: 1, no uncertainty flag, no moraleHistory -> conservatively uncertain
            { id: 'leg_d1_unflagged', name: 'LegacyDayOne', role: 'SCOOPER', level: 1, morale: 80, hiredDay: 1 },
            // Verified current Day-1 hire: hiredDay: 1, explicit hiredDayUncertain: false -> verified
            { id: 'cur_d1_verified', name: 'CurrentDayOne', role: 'SCOOPER', level: 1, morale: 80, hiredDay: 1, hiredDayUncertain: false },
            // Verified older hire: hiredDay > 1, no uncertainty flag -> verified
            { id: 'leg_d4_unflagged', name: 'LegacyDayFour', role: 'CLEANER', level: 2, morale: 82, hiredDay: 4 },
            // Explicitly true uncertainty flag even with hiredDay > 1 -> stays true
            { id: 'explicit_true_d4', name: 'MarkedUncertain', role: 'ATTENDANT', level: 1, morale: 78, hiredDay: 4, hiredDayUncertain: true },
            // Malformed non-integer hiredDay with explicit false -> invalid hire date remains uncertain
            { id: 'malformed_hired', name: 'MalformedDate', role: 'SCOOPER', level: 1, morale: 75, hiredDay: 2.5, hiredDayUncertain: false }
          ]
        }
      }
    }
  });

  const validated = B.SaveCore.validateAndMigrateSavePayload(mixedV2Json);
  assert.equal(validated.ok, true, `mixed v2 payload must validate (${validated.error || ''})`);
  const parsedStaff = validated.envelope.data.parks.NEIGHBORHOOD_MEADOW.staff;
  const byId = (list, id) => list.find((s) => s.id === id);

  // Check sanitizer inference
  const sLegD1 = byId(parsedStaff, 'leg_d1_unflagged');
  assert.equal(sLegD1.hiredDay, 1);
  assert.equal(sLegD1.hiredDayUncertain, true, 'older v2 record with hiredDay: 1 and no flag must be uncertain');
  assert.deepEqual(plain(sLegD1.moraleHistory), [], 'older v2 record without history must stay empty []');
  const tLegD1 = B.StaffSystem.getTenureInfo(sLegD1, 25);
  assert.equal(tLegD1.uncertain, true);
  assert.deepEqual(plain(tLegD1.achievedMilestones), [], 'uncertain legacy Day-1 record must not fabricate milestones');
  assert.equal(tLegD1.highestMilestone, null);
  assert.equal(tLegD1.justReachedMilestone, null);

  // Even direct getTenureInfo on a raw unnormalized legacy object { hiredDay: 1 } must be conservative
  const tRawUnflaggedD1 = B.StaffSystem.getTenureInfo({ id: 'raw_d1', hiredDay: 1 }, 25);
  assert.equal(tRawUnflaggedD1.uncertain, true, 'getTenureInfo on unflagged hiredDay: 1 must be conservative');
  assert.deepEqual(plain(tRawUnflaggedD1.achievedMilestones), []);

  const sCurD1 = byId(parsedStaff, 'cur_d1_verified');
  assert.equal(sCurD1.hiredDay, 1);
  assert.equal(sCurD1.hiredDayUncertain, false, 'verified current Day-1 hire must stay verified');
  const tCurD1 = B.StaffSystem.getTenureInfo(sCurD1, 25);
  assert.equal(tCurD1.uncertain, false);
  assert.equal(tCurD1.completedDays, 24);
  assert.deepEqual(plain(tCurD1.achievedMilestones), [7, 14]);

  const sLegD4 = byId(parsedStaff, 'leg_d4_unflagged');
  assert.equal(sLegD4.hiredDay, 4);
  assert.equal(sLegD4.hiredDayUncertain, false, 'older v2 record with valid hiredDay > 1 and no flag must remain verified');
  const tLegD4 = B.StaffSystem.getTenureInfo(sLegD4, 25);
  assert.equal(tLegD4.uncertain, false);
  assert.equal(tLegD4.completedDays, 21);
  assert.deepEqual(plain(tLegD4.achievedMilestones), [7, 14]);

  const sExpTrue = byId(parsedStaff, 'explicit_true_d4');
  assert.equal(sExpTrue.hiredDay, 4);
  assert.equal(sExpTrue.hiredDayUncertain, true, 'explicitly true hiredDayUncertain must remain true');
  assert.equal(B.StaffSystem.getTenureInfo(sExpTrue, 25).uncertain, true);

  const sMalformed = byId(parsedStaff, 'malformed_hired');
  assert.equal(sMalformed.hiredDay, 1);
  assert.equal(sMalformed.hiredDayUncertain, true, 'non-integer/malformed hiredDay must remain uncertain');

  // 3. Direct normalizeLoadedState check (independent of SaveCore) + full save/load round trip
  const rawLoaded = JSON.parse(mixedV2Json).data;
  const normalized = hooks.normalizeLoadedState(rawLoaded);
  const normStaff = normalized.parks.NEIGHBORHOOD_MEADOW.staff;
  assert.equal(byId(normStaff, 'leg_d1_unflagged').hiredDayUncertain, true, 'normalizeLoadedState must infer uncertain for unflagged hiredDay === 1');
  assert.equal(byId(normStaff, 'cur_d1_verified').hiredDayUncertain, false, 'normalizeLoadedState must preserve explicit false for Day-1 hire');
  assert.equal(byId(normStaff, 'leg_d4_unflagged').hiredDayUncertain, false, 'normalizeLoadedState must treat unflagged hiredDay > 1 as verified');
  assert.equal(byId(normStaff, 'explicit_true_d4').hiredDayUncertain, true, 'normalizeLoadedState must preserve explicit true');
  assert.equal(byId(normStaff, 'malformed_hired').hiredDayUncertain, true, 'normalizeLoadedState must mark malformed hiredDay uncertain');

  // Save/load round trip via SaveCore.createCanonicalEnvelope -> JSON -> validateAndMigrateSavePayload preserves all inferred flags
  const roundTripEnv = B.SaveCore.createCanonicalEnvelope(normalized, 2);
  const roundTripRes = B.SaveCore.validateAndMigrateSavePayload(JSON.stringify(roundTripEnv));
  assert.equal(roundTripRes.ok, true);
  const rtStaff = roundTripRes.envelope.data.parks.NEIGHBORHOOD_MEADOW.staff;
  assert.equal(byId(rtStaff, 'leg_d1_unflagged').hiredDayUncertain, true);
  assert.equal(byId(rtStaff, 'cur_d1_verified').hiredDayUncertain, false);
  assert.equal(byId(rtStaff, 'leg_d4_unflagged').hiredDayUncertain, false);
  assert.equal(byId(rtStaff, 'explicit_true_d4').hiredDayUncertain, true);
  assert.equal(byId(rtStaff, 'malformed_hired').hiredDayUncertain, true);
});
