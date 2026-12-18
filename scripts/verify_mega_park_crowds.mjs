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
    updateHud: () => updateHud()
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  // Disable boot loading overlay timer for synchronous deterministic testing
  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded'));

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
  park.structures = [];
  park.visitors = [];
  park.litter = [
    { id: 'lit_west', fx: 13.5, fy: 17.5, x: 13, y: 17 },
    { id: 'lit_east', fx: 21.5, fy: 17.5, x: 21, y: 17 }
  ];
  park.staff = [
    { id: 'sc_1', role: 'SCOOPER', name: 'Sam', level: 2, morale: 85, fx: 20.5, fy: 17.5, path: [], duty: 'CLEANING', state: 'IDLE', timer: 0, targetLitterId: null },
    { id: 'sc_2', role: 'SCOOPER', name: 'Rio', level: 2, morale: 85, fx: 14.5, fy: 17.5, path: [], duty: 'CLEANING', state: 'IDLE', timer: 0, targetLitterId: null }
  ];
  hooks.rebuildNav(park);
  let sc1Goal = null;
  let sc2Goal = null;
  for (let i = 0; i < 40; i++) {
    hooks.simulate(0.05);
    const g1 = park.staff[0].path && park.staff[0].path[park.staff[0].path.length - 1];
    const g2 = park.staff[1].path && park.staff[1].path[park.staff[1].path.length - 1];
    if (g1 && (g1.x === 21 || g1.x === 13)) sc1Goal = g1;
    if (g2 && (g2.x === 21 || g2.x === 13)) sc2Goal = g2;
    if (sc1Goal && sc2Goal) break;
  }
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
  assert.match(toastText(), /2\.0★ Neighborhood Favorite/);

  // Re-checking at 2.3★ or dipping to 1.8★ and recovering to 2.2★ must NOT re-fire
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);
  park.rating = 1.8;
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);
  park.rating = 2.2;
  assert.equal(crowd.checkCrowdRatingMilestone(park), null);

  // Crossing 5.0★ fires tier 4
  park.rating = 5.0;
  const m4 = crowd.checkCrowdRatingMilestone(park);
  assert.equal(m4.tier, 4);
  assert.equal(park.highestCrowdMilestone, 4);
  assert.match(toastText(), /5\.0★ Barkitect Mega-Park/);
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
  finedV.finesToday = 2;
  finedV.fineCount = 2;
  finedV.sameDayFineCount = 2;
  finedV.totalFines = 2;
  finedV.finedToday = true;
  finedV.fineAmount = 30;
  finedV.strikes = 2;
  finedV.banCount = 1;
  const finedProfile = park.guestProfiles.find((p) => p.id === finedV.profileId);
  if (finedProfile) {
    finedProfile.weeklyFineCount = 2;
    finedProfile.finesToday = 2;
    finedProfile.fineCount = 2;
    finedProfile.sameDayFineCount = 2;
    finedProfile.totalFines = 2;
    finedProfile.finedToday = true;
    finedProfile.fineAmount = 30;
    finedProfile.strikes = 2;
    finedProfile.banCount = 1;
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
