import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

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

function createGameEnv(opts = {}) {
  const html = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
  const dom = new JSDOM(html, {
    url: 'https://vulgatron.github.io/Barkitect-Tycoon/',
    runScripts: 'outside-only',
    pretendToBeVisual: true
  });
  const { window } = dom;
  const { document } = window;

  Object.defineProperty(window, 'innerWidth', { value: opts.innerWidth ?? 1280, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: opts.innerHeight ?? 720, configurable: true });
  Object.defineProperty(window.navigator, 'deviceMemory', { value: opts.deviceMemory ?? 8, configurable: true });
  Object.defineProperty(window.navigator, 'hardwareConcurrency', { value: opts.hardwareConcurrency ?? 8, configurable: true });
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: opts.maxTouchPoints ?? 0, configurable: true });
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

  if (opts.initialSave) {
    const raw = typeof opts.initialSave === 'string' ? opts.initialSave : JSON.stringify(opts.initialSave);
    window.localStorage.setItem('barkitect_tycoon_pwa_v1', raw);
  }

  for (const file of LOAD_SCRIPTS) {
    let code = fs.readFileSync(path.join(DOCS_DIR, file), 'utf8');
    if (file === 'game.js') {
      code = code.replace(
        '  B.CrowdCapacity = {',
        `  B.__testHooks = {
    getState: () => state,
    activePark: () => activePark(),
    getNavCache: () => navCache,
    rebuildNav: (p) => { navCache = ParkNav.buildNavCache(p, CATALOG); return navCache; },
    spawnVisitor: (p) => spawnVisitor(p),
    simulate: (dt) => simulateTick(dt),
    openModal: (k) => openModal(k),
    closeModal: () => closeModal(),
    evaluateWaitingArea: (p, s) => evaluateWaitingArea(p, s),
    enterStructureNow: (v, s, p) => enterStructureNow(v, s, p),
    saveState: (force) => saveState(force),
    updateHud: () => updateHud(),
    renderDockStrip: () => renderDockStrip(),
    selectOrUnlockPark: (id) => selectOrUnlockPark(id),
    setPendingImportCandidate: (c) => { pendingImportCandidate = c; },
    getCatalog: () => CATALOG,
    getTutorialSteps: () => TUTORIAL_STEPS
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  // Disable boot loading overlay timer for synchronous deterministic testing
  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));

  const hooks = window.Barkitect.__testHooks;
  const crowd = window.Barkitect.CrowdCapacity;
  const state = hooks.getState();
  state.isBootLoading = false;
  state.tutorialStep = 12;
  state.tutorialIntroConfirmed = true;
  state.simSpeed = 1;

  return {
    dom,
    window,
    document,
    B: window.Barkitect,
    hooks,
    crowd,
    state,
    park: hooks.activePark(),
    toastText: () => {
      const el = document.getElementById('toast-banner');
      return el ? el.textContent : '';
    }
  };
}

function makeAllNinePlots() {
  const plots = [];
  for (let px = 0; px < 3; px++) {
    for (let py = 0; py < 3; py++) {
      plots.push({ px, py });
    }
  }
  return plots;
}

function makeOperationalStructures(count, opts = {}) {
  const types = ['WATER_BOWL', 'BENCH', 'WASTE_STATION', 'AGILITY_RAMP', 'WEAVE_POLES'];
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push({
      id: `st_${i + 1}`,
      type: opts.type || types[i % types.length],
      x: 2 + (i % 6) * 4,
      y: 2 + Math.floor(i / 6) * 4,
      rotation: 0,
      tier: 1,
      waitingTier: 1,
      condition: 100,
      isBroken: false,
      price: 0,
      assignedAttendantId: opts.assignedAttendantId || null,
      usesToday: 0,
      revToday: 0,
      totalUses: 0,
      totalRevenue: 0
    });
  }
  return list;
}

test('MP1. Guest capacity scales smoothly from starter (18) to mid (54) to 4★ (82) to 5★ mega-park (120)', () => {
  const env = createGameEnv({ deviceMemory: 8, hardwareConcurrency: 8 });
  const { crowd, park } = env;

  // Starter park: 1.0★, 1 plot, 0 structures -> 8 + 10 + 0 + 0 = 18
  park.rating = 1.0;
  park.ownedPlots = [{ px: 1, py: 1 }];
  park.structures = [];
  let cap = crowd.computeParkGuestCapacity(park, 'MEGA');
  assert.equal(cap.base, 8);
  assert.equal(cap.ratingBonus, 10);
  assert.equal(cap.plotBonus, 0);
  assert.equal(cap.structureBonus, 0);
  assert.equal(cap.potentialCap, 18);
  assert.equal(cap.effectiveCap, 18);

  // Mid park: 3.0★, 3 plots, 8 operational structures -> 8 + 30 + 8 + 8 = 54
  park.rating = 3.0;
  park.ownedPlots = [{ px: 1, py: 1 }, { px: 0, py: 1 }, { px: 2, py: 1 }];
  park.structures = makeOperationalStructures(8);
  cap = crowd.computeParkGuestCapacity(park, 'MEGA');
  assert.equal(cap.ratingBonus, 30);
  assert.equal(cap.plotBonus, 8);
  assert.equal(cap.structureBonus, 8);
  assert.equal(cap.potentialCap, 54);
  assert.equal(cap.effectiveCap, 54);

  // Thriving park: 4.0★, 5 plots, 14 structures -> 8 + 44 + 16 + 14 = 82
  park.rating = 4.0;
  park.ownedPlots = makeAllNinePlots().slice(0, 5);
  park.structures = makeOperationalStructures(14);
  cap = crowd.computeParkGuestCapacity(park, 'MEGA');
  assert.equal(cap.ratingBonus, 44);
  assert.equal(cap.plotBonus, 16);
  assert.equal(cap.structureBonus, 14);
  assert.equal(cap.potentialCap, 82);

  // Full 5.0★ mega-park: 9 plots, 22 operational structures (capped at +20) -> 8 + 60 + 32 + 20 = 120
  park.rating = 5.0;
  park.ownedPlots = makeAllNinePlots();
  park.structures = makeOperationalStructures(22);
  cap = crowd.computeParkGuestCapacity(park, 'MEGA');
  assert.equal(cap.ratingBonus, 60);
  assert.equal(cap.plotBonus, 32);
  assert.equal(cap.structureBonus, 20);
  assert.equal(cap.potentialCap, 120);
  assert.equal(cap.effectiveCap, 120);

  // Broken and unstaffed attendant-required rides do NOT inflate structureBonus
  park.structures = [
    ...makeOperationalStructures(5),
    { ...makeOperationalStructures(1)[0], id: 'broken_1', isBroken: true },
    { ...makeOperationalStructures(1, { type: 'TREAT_STAND' })[0], id: 'unstaffed_1', assignedAttendantId: null }
  ];
  cap = crowd.computeParkGuestCapacity(park, 'MEGA');
  assert.equal(cap.structureBonus, 5, 'broken and unstaffed structures must not count toward structureBonus');
});

test('MP2. Settings Crowd Size presets clamp effectiveCap, AUTO adapts to hardware, and lowering cap sends excess guests home gracefully', () => {
  const lowRamEnv = createGameEnv({ deviceMemory: 4, hardwareConcurrency: 4 });
  assert.equal(lowRamEnv.crowd.resolveCrowdSizeCeiling('AUTO'), 75, 'AUTO must default to 75 on 4GB/4-core hardware');
  assert.equal(lowRamEnv.crowd.resolveCrowdSizeCeiling('MEGA'), 120, 'explicit MEGA overrides AUTO');

  const env = createGameEnv({ deviceMemory: 8, hardwareConcurrency: 8 });
  const { crowd, park, state, hooks, document } = env;
  assert.equal(crowd.resolveCrowdSizeCeiling('AUTO'), 120, 'AUTO must allow 120 on capable hardware');

  park.rating = 5.0;
  park.ownedPlots = makeAllNinePlots();
  park.structures = makeOperationalStructures(20);
  hooks.rebuildNav(park);

  state.crowdSizePreset = 'MEGA';
  for (let i = 0; i < 80; i++) hooks.spawnVisitor(park);
  assert.equal(park.visitors.length, 80);

  // Put 2 visitors on an active ride so graceful exit respects riding dogs
  park.visitors[0].activity = 'PLAYING';
  park.visitors[1].activity = 'PLAYING';

  // Open Settings modal and click Cozy (36)
  hooks.openModal('settings');
  const cozyBtn = document.querySelector('[data-crowd-preset="COZY"]');
  assert.ok(cozyBtn, 'Settings modal must expose Cozy (36) crowd preset button');
  cozyBtn.click();

  assert.equal(state.crowdSizePreset, 'COZY');
  const cap = crowd.computeParkGuestCapacity(park);
  assert.equal(cap.effectiveCap, 36);
  assert.equal(cap.potentialCap, 120);
  assert.equal(cap.isThrottledBySetting, true);

  // Visitors are NOT instantaneously deleted; excess roaming guests are transitioned to LEAVING
  assert.equal(park.visitors.length, 80, 'guests must stroll out naturally instead of popping out');
  const leavingCount = park.visitors.filter((v) => v.activity === 'LEAVING').length;
  assert.equal(leavingCount, 44, 'exact excess (80 - 36 = 44) should transition to LEAVING');
  assert.equal(park.visitors[0].activity, 'PLAYING', 'riding dog must remain untouched');
  assert.equal(park.visitors[1].activity, 'PLAYING', 'riding dog must remain untouched');
});

test('MP3. Mega-park spawning fills to 120 concurrent guests with expanded 240-profile roster', () => {
  const env = createGameEnv({ deviceMemory: 8, hardwareConcurrency: 8 });
  const { park, state, hooks } = env;

  park.rating = 5.0;
  park.ownedPlots = makeAllNinePlots();
  park.structures = makeOperationalStructures(20);
  park.admissionFee = 5;
  state.crowdSizePreset = 'MEGA';
  hooks.rebuildNav(park);

  for (let i = 0; i < 140; i++) {
    hooks.spawnVisitor(park);
  }
  assert.equal(park.visitors.length, 120, 'mega-park should cap cleanly at 120 concurrent guests');
  assert.ok(park.guestProfiles.length >= 120 && park.guestProfiles.length <= 240,
    `expected expanded guest roster >= 120 and <= 240, got ${park.guestProfiles.length}`);
  const uniqueProfileIds = new Set(park.visitors.map((v) => v.profileId));
  assert.equal(uniqueProfileIds.size, 120, 'every concurrent guest should have a distinct persistent profile');
});

test('MP4. Dynamic litter cap, nearest-litter targeting, mega-crowd queue overflow, and crowd-aware staff morale scale cleanly', () => {
  const env = createGameEnv();
  const { crowd, park, hooks, B } = env;

  // 1. Dynamic litter cap scales from 24 (small) up to 56 (mega-park)
  park.ownedPlots = [{ px: 1, py: 1 }];
  park.visitors = [];
  assert.equal(crowd.computeDynamicLitterCap(park), 24);

  park.ownedPlots = makeAllNinePlots();
  park.rating = 5.0;
  park.structures = makeOperationalStructures(20);
  hooks.rebuildNav(park);
  for (let i = 0; i < 120; i++) hooks.spawnVisitor(park);
  assert.equal(crowd.computeDynamicLitterCap(park), 56);

  // 2. Waiting Area overflow bonus stays 0 below 35 guests (preserving WA7) and scales at >= 35 guests
  const slide = {
    id: 'slide_wa_test',
    type: 'PUPPY_SLIDE',
    x: 15,
    y: 15,
    rotation: 0,
    tier: 1,
    waitingTier: 3,
    condition: 100,
    isBroken: false,
    price: 6,
    assignedAttendantId: null
  };
  park.structures = [slide];
  const savedVisitors = park.visitors;
  park.visitors = savedVisitors.slice(0, 10);
  const waSmall = hooks.evaluateWaitingArea(park, slide);
  assert.equal(waSmall.crowdOverflowBonus, 0);

  park.visitors = savedVisitors.slice(0, 45);
  const waMega = hooks.evaluateWaitingArea(park, slide);
  assert.equal(waMega.crowdOverflowBonus, 4, 'T3 waiting area gets +4 mega-park queue overflow at >= 35 guests');
  assert.equal(waMega.queueCapacity, waSmall.queueCapacity + 4);

  // 3. Nearest unclaimed litter targeting spreads 2 Scoopers across different piles
  // Place Scoopers > 1.3 tiles from litter so they route to it instead of sweeping instantly
  park.structures = [];
  park.visitors = [];
  park.litter = [
    { id: 'lit_west', fx: 13.5, fy: 17.5, x: 13, y: 17 },
    { id: 'lit_east', fx: 21.5, fy: 17.5, x: 21, y: 17 }
  ];
  park.staff = [
    { id: 'sc_1', role: 'SCOOPER', name: 'Sam', level: 2, morale: 85, fx: 19.5, fy: 17.5, path: [], duty: 'CLEANING', state: 'IDLE', timer: 0, targetLitterId: null },
    { id: 'sc_2', role: 'SCOOPER', name: 'Rio', level: 2, morale: 85, fx: 15.5, fy: 17.5, path: [], duty: 'CLEANING', state: 'IDLE', timer: 0, targetLitterId: null }
  ];
  hooks.rebuildNav(park);
  hooks.simulate(0.05);
  const sc1Goal = park.staff[0].path[park.staff[0].path.length - 1];
  const sc2Goal = park.staff[1].path[park.staff[1].path.length - 1];
  assert.ok(sc1Goal && sc2Goal, 'both scoopers should route to litter');
  assert.equal(sc1Goal.x, 21, 'east scooper should target nearest east litter');
  assert.equal(sc2Goal.x, 13, 'west scooper should target nearest west litter');

  // 4. Crowd-aware staff morale factors trigger under mega-park crowd ratios
  const staffHelpers = { staffMarketWage: () => 50, staffEffectiveWage: () => 50 };
  const snapHeavy = {
    completedDay: 5,
    litterCount: 2,
    brokenCount: 0,
    unstaffedCount: 0,
    guestCount: 90,
    avgVisitorHappiness: 75,
    rangerCount: 1,
    scooperCount: 1,
    attendantCount: 2,
    trainerCount: 1,
    staffCount: 5,
    weather: 'SUNNY',
    weatherLabel: 'sunny'
  };
  const scooperEval = B.StaffSystem.evaluateEmployeeMoraleFactors({ id: 'sc_1', role: 'SCOOPER', hiredDay: 1, personality: 'CHEERFUL' }, snapHeavy, staffHelpers);
  assert.ok(scooperEval.factors.some((f) => f.code === 'workload' && f.delta < 0), '90 guests / 2 cleaners must trigger crowd workload strain');

  const attEval = B.StaffSystem.evaluateEmployeeMoraleFactors({ id: 'att_1', role: 'ATTENDANT', hiredDay: 1, personality: 'CHEERFUL' }, snapHeavy, staffHelpers);
  assert.ok(attEval.factors.some((f) => f.code === 'workload' && f.delta < 0), '90 guests / 2 attendants must trigger queue crowd strain');
});

test('MP5. O(N) spatial-hash applyCrowdSeparation cleanly separates 120 guests (250 actors) rapidly without NaN', () => {
  const env = createGameEnv();
  const { crowd, park, state, hooks } = env;

  park.rating = 5.0;
  park.ownedPlots = makeAllNinePlots();
  park.structures = makeOperationalStructures(20);
  state.crowdSizePreset = 'MEGA';
  const nav = hooks.rebuildNav(park);

  for (let i = 0; i < 120; i++) {
    hooks.spawnVisitor(park);
    const v = park.visitors[i];
    // Cluster pairs tightly in small groups to verify collision separation across grid boundaries
    const gx = 14 + (i % 10) * 0.9;
    const gy = 14 + Math.floor(i / 10) * 0.9;
    v.fx = gx;
    v.fy = gy;
    v.ownerFx = gx + 0.05;
    v.ownerFy = gy + 0.05;
  }
  for (let s = 0; s < 10; s++) {
    park.staff.push({ id: `stf_${s}`, role: 'SCOOPER', fx: 16 + s * 0.4, fy: 16, yaw: 0, isMovingNow: true });
  }

  const beforeDist0 = Math.hypot(park.visitors[0].fx - park.visitors[0].ownerFx, park.visitors[0].fy - park.visitors[0].ownerFy);
  const t0 = performance.now();
  for (let step = 0; step < 5; step++) {
    crowd.applyCrowdSeparation(park, nav, 0.05);
  }
  const elapsedMs = performance.now() - t0;
  const afterDist0 = Math.hypot(park.visitors[0].fx - park.visitors[0].ownerFx, park.visitors[0].fy - park.visitors[0].ownerFy);

  assert.ok(afterDist0 > beforeDist0, `overlapping owner/dog must separate (${beforeDist0.toFixed(3)} -> ${afterDist0.toFixed(3)})`);
  assert.ok(elapsedMs < 250, `5 ticks of spatial-hash separation for 250 actors should be fast (took ${elapsedMs.toFixed(1)}ms)`);
  for (const v of park.visitors) {
    assert.ok(Number.isFinite(v.fx) && Number.isFinite(v.fy), 'dog coords must remain finite');
    assert.ok(Number.isFinite(v.ownerFx) && Number.isFinite(v.ownerFy), 'owner coords must remain finite');
  }
});

test('MP6. Rating milestone toasts fire once per tier without duplicate spam on rating dip or legacy load', () => {
  const env = createGameEnv();
  const { crowd, park, toastText } = env;

  park.rating = 1.5;
  park.highestCrowdMilestone = 0;
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);

  // Cross 2.0★ -> fires tier 1
  park.rating = 2.1;
  const m1 = crowd.checkCrowdRatingMilestone(park);
  assert.equal(m1.tier, 1);
  assert.equal(park.highestCrowdMilestone, 1);
  assert.match(toastText(), /2\.0 Barks Neighborhood Favorite/);
  assert.equal(/[★☆⭐🌟]/.test(toastText()), false, 'Milestone toast must not retain star symbols');

  // Re-checking at 2.3 Barks or dipping to 1.8 Barks and recovering to 2.2 Barks must NOT re-fire
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);
  park.rating = 1.8;
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);
  park.rating = 2.2;
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);

  // Crossing 5.0 Barks fires tier 4
  park.rating = 5.0;
  const m4 = crowd.checkCrowdRatingMilestone(park);
  assert.equal(m4.tier, 4);
  assert.equal(park.highestCrowdMilestone, 4);
  assert.match(toastText(), /5\.0 Barks Barkitect Mega-Park/);
  assert.equal(/[★☆⭐🌟]/.test(toastText()), false, 'Max milestone toast must not retain star symbols');
});

test('MP7. Guests modal displays capacity breakdown, activity filter chips, 25-card pagination, and Settings shortcut when throttled', () => {
  const env = createGameEnv({ deviceMemory: 8, hardwareConcurrency: 8 });
  const { park, state, hooks, document } = env;

  park.rating = 5.0;
  park.ownedPlots = makeAllNinePlots();
  park.structures = makeOperationalStructures(20);
  state.crowdSizePreset = 'MEGA';
  hooks.rebuildNav(park);

  for (let i = 0; i < 60; i++) hooks.spawnVisitor(park);
  park.visitors[0].activity = 'QUEUING';
  park.visitors[1].activity = 'QUEUING';
  park.visitors[2].activity = 'PLAYING';
  const finedV = park.visitors[3];
  finedV.weeklyFineCount = 2;
  const finedProfile = park.guestProfiles.find((gp) => gp.profileId === finedV.profileId);
  if (finedProfile) {
    finedProfile.fineDays = [state.dayNumber, state.dayNumber];
  }

  hooks.openModal('visitors');
  const summary = document.getElementById('crowd-capacity-summary');
  assert.ok(summary, 'Guests modal must render crowd capacity breakdown card');
  assert.match(summary.textContent, /60 \/ 120 guests/);
  assert.match(summary.textContent, /Base \+8/);
  assert.match(summary.textContent, /Rating \+60/);
  assert.match(summary.textContent, /Plots \+32/);
  assert.match(summary.textContent, /Structures \+20/);

  // Initial pagination cap is 25 guest cards
  assert.equal(document.querySelectorAll('[data-jump-v]').length, 25);
  const showMore = document.getElementById('btn-visitors-show-more');
  assert.ok(showMore, 'Show More pagination button must render for > 25 guests');
  showMore.click();
  assert.equal(document.querySelectorAll('[data-jump-v]').length, 50);

  // Filter by Queuing
  const qBtn = document.querySelector('[data-vfilter="QUEUING"]');
  assert.ok(qBtn);
  qBtn.click();
  assert.equal(document.querySelectorAll('[data-jump-v]').length, 2);

  // Filter by Fined
  const fBtn = document.querySelector('[data-vfilter="FINED"]');
  assert.ok(fBtn);
  fBtn.click();
  assert.equal(document.querySelectorAll('[data-jump-v]').length, 1);

  // Throttled by Settings shows shortcut button
  state.crowdSizePreset = 'COZY';
  hooks.openModal('visitors');
  const openSettingsBtn = document.getElementById('btn-crowd-open-settings');
  assert.ok(openSettingsBtn, 'throttled Guests UI must show Crowd Settings shortcut');
  openSettingsBtn.click();
  assert.ok(document.getElementById('settings-crowd-card'), 'clicking shortcut must open Settings modal with crowd card');
});

test('MP8. Save v2 round-trip preserves crowdSizePreset and highestCrowdMilestone and safely defaults legacy saves', () => {
  const env = createGameEnv();
  const { B, state, park } = env;
  const SaveCore = B.SaveCore;

  assert.equal(SaveCore.SCHEMA_VERSION, 2, 'must preserve v2 save schema');
  state.crowdSizePreset = 'BUSY';
  park.rating = 4.2;
  park.highestCrowdMilestone = 3;

  const envelope = SaveCore.createCanonicalEnvelope(state, { saveSeq: 1 });
  const parsed = SaveCore.validateAndMigrateSavePayload(JSON.parse(JSON.stringify(envelope)));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.stateData.crowdSizePreset, 'BUSY');
  assert.equal(parsed.stateData.parks.NEIGHBORHOOD_MEADOW.highestCrowdMilestone, 3);

  const rootKey = envelope.gameState ? 'gameState' : envelope.state ? 'state' : 'data';

  // Legacy save missing both fields: crowdSizePreset -> AUTO, highestCrowdMilestone derived from rating (4.2 -> tier 3)
  const legacyObj = JSON.parse(JSON.stringify(envelope));
  delete legacyObj[rootKey].crowdSizePreset;
  delete legacyObj[rootKey].parks.NEIGHBORHOOD_MEADOW.highestCrowdMilestone;
  legacyObj[rootKey].parks.NEIGHBORHOOD_MEADOW.rating = 4.2;
  const parsedLegacy = SaveCore.validateAndMigrateSavePayload(legacyObj);
  assert.equal(parsedLegacy.ok, true);
  assert.equal(parsedLegacy.stateData.crowdSizePreset, 'AUTO');
  assert.equal(parsedLegacy.stateData.parks.NEIGHBORHOOD_MEADOW.highestCrowdMilestone, 3,
    'legacy 4.2★ save should initialize highestCrowdMilestone=3 so stale retro-toasts do not fire on boot');

  // Invalid values are sanitized cleanly
  const badObj = JSON.parse(JSON.stringify(envelope));
  badObj[rootKey].crowdSizePreset = 'HUGE_INVALID';
  badObj[rootKey].parks.NEIGHBORHOOD_MEADOW.highestCrowdMilestone = 99;
  const parsedBad = SaveCore.validateAndMigrateSavePayload(badObj);
  assert.equal(parsedBad.ok, true);
  assert.equal(parsedBad.stateData.crowdSizePreset, 'AUTO');
  assert.equal(parsedBad.stateData.parks.NEIGHBORHOOD_MEADOW.highestCrowdMilestone, 4);
});

test('BR1. Centralized Barks formatters and compact/standard HUD & all-park displays convert ratings across all 3 parks while keeping Cash untouched', () => {
  const env = createGameEnv();
  const { B, state, hooks, document, toastText } = env;
  const rf = B.RatingFormat;
  assert.ok(rf, 'Centralized RatingFormat helpers must be defined');
  assert.equal(rf.formatBarksRating(4.5), '4.5 Barks');
  assert.equal(rf.formatBarksRating(1), '1.0 Barks');
  assert.equal(rf.formatCompactBarksRating(4.5), '4.5 B');
  assert.equal(rf.formatCompactBarksRating(1), '1.0 B');
  assert.equal(rf.formatReviewBarks(5), '5/5 Barks');
  assert.equal(rf.formatReviewBarks(1), '1/5 Barks');

  // Verify HUD compact display + accessible tooltip across all 3 parks
  state.cash = 1250;
  state.parks.NEIGHBORHOOD_MEADOW.rating = 2.4;
  state.parks.LAKESIDE_RETREAT.rating = 3.8;
  state.parks.DOWNTOWN_ROOFTOP.rating = 4.5;
  state.parks.LAKESIDE_RETREAT.unlocked = true;
  state.parks.DOWNTOWN_ROOFTOP.unlocked = false;

  const hudRating = document.getElementById('hud-rating');
  const hudCash = document.getElementById('hud-cash');
  const ratingChip = hudRating.closest('.chip-star');
  assert.ok(ratingChip, '.chip-star container must be preserved');
  assert.ok(document.getElementById('hud-rating-fill'), '#hud-rating-fill progress bar must be preserved');
  assert.match(ratingChip.getAttribute('title') || '', /Barks Rating/i);

  hooks.updateHud();
  assert.equal(hudRating.textContent, '2.4 B');
  assert.match(hudRating.title, /Park Barks Rating: 2\.4 Barks/);
  assert.equal(hudCash.textContent, '$ 1,250', 'Cash HUD formatting must remain strictly $');

  // Switch to Lakeside Retreat and verify HUD updates to its Barks rating
  hooks.selectOrUnlockPark('LAKESIDE_RETREAT');
  assert.equal(state.activeParkId, 'LAKESIDE_RETREAT');
  assert.equal(hudRating.textContent, '3.8 B');
  assert.match(hudRating.title, /Park Barks Rating: 3\.8 Barks/);

  // Park switcher displays Barks for all unlocked parks and Barks + preserved $ cost for locked park
  document.getElementById('park-switcher-btn').click();
  const ddHtml = document.getElementById('park-dropdown').innerHTML;
  assert.ok(ddHtml.includes('2.4 Barks'), 'Meadow Barks rating missing in switcher');
  assert.ok(ddHtml.includes('3.8 Barks'), 'Lakeside Barks rating missing in switcher');
  assert.ok(ddHtml.includes('4.5 Barks + $65000'), 'Locked Rooftop must show Barks requirement + untouched $65000 cost');
  assert.equal(ddHtml.includes('★'), false, 'Park switcher must not contain star rating symbols');

  // Attempt to unlock Downtown Rooftop below 4.5 Barks -> toast uses Barks
  hooks.selectOrUnlockPark('DOWNTOWN_ROOFTOP');
  assert.match(toastText(), /Requires 4\.5 Barks rating!/);
  assert.equal(toastText().includes('★'), false);

  // Land dock tab shows Barks ratings & requirements + untouched $ unlock cost
  state.activeTab = 'land';
  hooks.renderDockStrip();
  const landHtml = document.getElementById('dock-items-strip').innerHTML;
  assert.ok(landHtml.includes('2.4 Barks • Owned'));
  assert.ok(landHtml.includes('3.8 Barks • Owned'));
  assert.ok(landHtml.includes('Requires 4.5 Barks'));
  assert.ok(landHtml.includes('$65,000'), 'Locked park dollar unlock cost must remain unchanged');
  assert.equal(landHtml.includes('★'), false);
});

test('BR2. Build unlocks, modals (Prices, Visitors, Analytics, Monthly, Import, BarkFeed), tutorials, Barkedore, and Staff dialogue use Barks while decorative stars & cash stay intact', () => {
  const env = createGameEnv();
  const { B, state, park, hooks, document } = env;

  // Build dock locked paths, fences, and structures show Barks thresholds
  park.rating = 1.0;
  state.activeTab = 'paths';
  hooks.renderDockStrip();
  const pathsHtml = document.getElementById('dock-items-strip').innerHTML;
  assert.ok(pathsHtml.includes('Locked • 2.0 Barks'));
  assert.ok(pathsHtml.includes('$10/tile'), 'Path cash cost must remain unchanged');
  assert.equal(pathsHtml.includes('★'), false);

  state.activeTab = 'attractions';
  hooks.renderDockStrip();
  const attrHtml = document.getElementById('dock-items-strip').innerHTML;
  assert.ok(attrHtml.includes('Locked • 1.5 Barks'));
  assert.ok(attrHtml.includes('$480'), 'Attraction cash cost must remain unchanged');
  assert.equal(attrHtml.includes('★'), false);

  // Prices modal shows Barks rating alongside untouched $ fair price
  park.rating = 3.5;
  hooks.openModal('prices');
  const pricesHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(pricesHtml.includes('3.5 Barks'));
  assert.ok(pricesHtml.includes('$'), 'Prices modal must keep $ formatting');
  assert.equal(pricesHtml.includes('★'), false);

  // Visitors modal shows Barks Rating capacity pill & next Barks milestone
  hooks.openModal('visitors');
  const visitorsHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(visitorsHtml.includes('Barks Rating +'));
  assert.ok(visitorsHtml.includes('Reach 4.0 Barks (Premier Destination)'));
  assert.equal(visitorsHtml.includes('★'), false);

  // BarkFeed review scores display as Barks while preserving numeric p.stars
  park.socialFeed.push({
    id: 'post_barks_test',
    author: 'Sam & Bean',
    handle: '@sam_bean',
    breed: 'Corgi',
    stars: 2,
    topic: 'pricing',
    sentiment: 'complaint',
    text: 'A bit pricey at the gate.',
    likes: 1,
    liked: false,
    day: 2,
    comments: []
  });
  hooks.openModal('social');
  const feedHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(feedHtml.includes('5/5 Barks'));
  assert.ok(feedHtml.includes('2/5 Barks'));
  assert.equal(/[★☆]/.test(feedHtml), false, 'BarkFeed must not render star glyphs for review scores');
  assert.equal(park.socialFeed.find((p) => p.id === 'post_barks_test').stars, 2, 'Numeric p.stars field must remain preserved');

  // 30-Day Analytics modal uses Barks for rating and $ for revenue/expenses
  park.history = [{ day: 1, revenue: 120, expense: 40, builds: 0, guests: 15, rating: 3.4 }];
  hooks.openModal('analytics');
  const analyticsHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(analyticsHtml.includes('3.4 Barks'));
  assert.ok(analyticsHtml.includes('Rev $120'));
  assert.equal(analyticsHtml.includes('★'), false);

  // Monthly Summary modal uses Barks for Avg Rating and $ for Revenue/Profit
  park.pendingMonthlySummary = {
    monthNumber: 1, startDay: 1, endDay: 30,
    overallSentiment: 'Thriving', sentimentScore: 88,
    averageRating: '4.2', totalGuestsServed: 90,
    totalRevenue: 1500, netProfit: 600,
    topPraise: [], recurringComplaints: [],
    focusRecommendation: 'Keep expanding!'
  };
  hooks.openModal('monthlySummary');
  const monthlyHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(monthlyHtml.includes('4.2 Barks'));
  assert.ok(monthlyHtml.includes('$1500'));
  assert.equal(monthlyHtml.includes('★'), false);

  // Import Confirm modal uses Barks for Rating and $ for Cash
  hooks.setPendingImportCandidate({
    summary: { activeParkName: 'Neighborhood Meadow', dayNumber: 5, cash: 2500, rating: '4.1', structureCount: 3, staffCount: 2, unlockedParks: 1, tutorialLabel: 'Completed' },
    stateData: state
  });
  hooks.openModal('importConfirm');
  const importHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(importHtml.includes('4.1 Barks'));
  assert.ok(importHtml.includes('$2,500'));
  assert.equal(importHtml.includes('★'), false);

  // Decorative non-rating stars remain intact (Celestial Star Carousel & ★ MAX level pills)
  const catalog = hooks.getCatalog();
  assert.equal(catalog.TIER_NAMES.BARK_CAROUSEL[4], 'Celestial Star Carousel');
  assert.equal(catalog.STAFF_ROLES.TRAINER.desc, 'Boosts dog fun & Barks rating');
  park.structures.push({
    id: 'max_wb', type: 'WATER_BOWL', x: 10, y: 10, rotation: 0, tier: 5, waitingTier: 1,
    condition: 100, isBroken: false, price: 0, assignedAttendantId: null,
    usesToday: 0, revToday: 0, totalUses: 0, totalRevenue: 0
  });
  hooks.openModal('inventory');
  assert.ok(document.getElementById('modal-body').innerHTML.includes('★ MAX'), 'Non-rating ★ MAX tier indicator must remain unchanged');

  // Tutorial, Barkedore, and Staff dialogue use Barks and contain no star-rating phrasing
  const tutStep = hooks.getTutorialSteps().find((s) => s.id === 'attractions');
  assert.match(tutStep.body(), /Barks Rating/);
  assert.doesNotMatch(tutStep.body(), /Star Rating/i);

  const barkedoreSrc = fs.readFileSync(path.join(DOCS_DIR, 'barkedore.js'), 'utf8');
  assert.equal(/Star Rating|★/.test(barkedoreSrc), false, 'Barkedore must have zero Star Rating or ★ rating references');
  assert.ok(barkedoreSrc.includes('Barks Rating') && barkedoreSrc.includes('${rating} Barks'));

  const staffSrc = fs.readFileSync(path.join(DOCS_DIR, 'staff_system.js'), 'utf8');
  assert.equal(/-star|star rating|ruins our stars/i.test(staffSrc), false, 'Staff dialogue must have zero star-rating or star-review copy');
  assert.ok(staffSrc.includes('Barks rating') && staffSrc.includes('1/5 Barks') && staffSrc.includes('5/5 Barks'));
});

test('BR3. Root/docs HTML and SW parity plus deferred handleBackgroundPause() guard preserving repeated save flushes', () => {
  const docsHtml = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
  const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const [label, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    assert.ok(html.includes('title="Park Barks Rating"'), `${label} missing accessible Barks Rating tooltip`);
    assert.ok(html.includes('>1.0 B<'), `${label} missing compact 1.0 B initial rating`);
    assert.ok(html.includes('id="hud-cash" title="Franchise Cash">$ 0<'), `${label} must preserve Cash HUD untouched`);
    assert.equal(html.includes('Park Star Rating'), false, `${label} must not retain Park Star Rating`);
    assert.equal(html.includes('★ 1.0'), false, `${label} must not retain ★ 1.0`);
  }

  const docsSw = fs.readFileSync(path.join(DOCS_DIR, 'sw.js'), 'utf8');
  const rootSw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v51';"));
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v51';"));

  // Deferred Stage 1 cleanup: handleBackgroundPause() avoids duplicate Android sync while still flushing saves
  const env = createGameEnv();
  const { window, document, state, B } = env;
  let androidStateCalls = 0;
  window.BarkitectNative = {
    setGameState: () => { androidStateCalls++; }
  };

  state.cash = 888;
  window.BarkitectApp.setPaused(true);
  const callsAfterFirstPause = androidStateCalls;
  assert.equal(JSON.parse(window.localStorage.getItem(B.SaveCore.SAVE_KEY)).data.cash, 888);

  state.cash = 999;
  window.dispatchEvent(new window.Event('pagehide'));
  assert.equal(androidStateCalls, callsAfterFirstPause, 'Repeated pagehide while already backgrounded must not re-sync Android state');
  assert.equal(JSON.parse(window.localStorage.getItem(B.SaveCore.SAVE_KEY)).data.cash, 999, 'Repeated pagehide must still flush latest save');

  state.cash = 1010;
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  document.dispatchEvent(new window.Event('visibilitychange'));
  assert.equal(androidStateCalls, callsAfterFirstPause, 'Repeated visibilitychange(hidden) while already backgrounded must not re-sync Android state');
  assert.equal(JSON.parse(window.localStorage.getItem(B.SaveCore.SAVE_KEY)).data.cash, 1010, 'Repeated visibilitychange(hidden) must still flush latest save');
});

