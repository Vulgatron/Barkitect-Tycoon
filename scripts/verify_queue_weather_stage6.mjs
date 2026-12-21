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
const render3dSrc = fs.readFileSync(path.join(DOCS_DIR, 'render3d.js'), 'utf8');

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
        `  B.__s6Hooks = {
    getState: () => state,
    CATALOG,
    activePark: () => activePark(),
    rebuildNav: () => rebuildNav(),
    getNavCache: () => navCache,
    evaluateWaitingArea: (p, s) => evaluateWaitingArea(p, s),
    getWeatherQueueGuidance: (w) => getWeatherQueueGuidance(w),
    getEffectiveQueueComfort: (wa, w, t) => getEffectiveQueueComfort(wa, w, t),
    computeQueueOvertimeDecayPerSec: (wait, grace, eff) => computeQueueOvertimeDecayPerSec(wait, grace, eff),
    isStructureOpenForQueue: (s, nav) => isStructureOpenForQueue(s, nav),
    routeVisitorToEntrance: (v, p, r) => routeVisitorToEntrance(v, p, r),
    releaseQueueForStructure: (p, sid, r, opts) => releaseQueueForStructure(p, sid, r, opts),
    abandonQueue: (p, v, s, r) => abandonQueue(p, v, s, r),
    assignAttendants: (p) => assignAttendants(p),
    removeStructureAndCleanup: (p, sid) => removeStructureAndCleanup(p, sid),
    spawnVisitor: (p) => spawnVisitor(p),
    pickVisitorGoal: (v, p) => pickVisitorGoal(v, p),
    simulateTick: (dt) => simulateTick(dt),
    enterStructureNow: (v, s, p, opts) => enterStructureNow(v, s, p, opts),
    advanceStructureQueues: (p, dt) => advanceStructureQueues(p, dt),
    onNewDay: (p) => onNewDay(p),
    setTool: (t) => setTool(t),
    commitStagedMove: () => commitStagedMove(),
    enterRotateMode: (id, src) => enterRotateMode(id, src),
    stepRotateMode: (d) => stepRotateMode(d),
    confirmRotateMode: () => confirmRotateMode(),
    renderInspector: () => renderInspector(),
    openModal: (k) => openModal(k),
    updateHud: () => updateHud(),
    updateTutorialUI: () => updateTutorialUI(),
    buildBarkedoreContext: (p) => buildBarkedoreContext(p),
    hydrateStateFromData: (d) => hydrateStateFromData(d),
    saveState: (silent, opts) => saveState(silent, opts)
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const hooks = window.Barkitect.__s6Hooks;
  hooks.getState().tutorialStep = -1;
  hooks.getState().tutorialIntroConfirmed = true;
  hooks.updateTutorialUI();
  return {
    dom,
    window,
    document,
    B: window.Barkitect,
    hooks
  };
}

function setupSimplePark(env, opts = {}) {
  const { hooks } = env;
  const park = hooks.activePark();
  const state = hooks.getState();
  park.weather = opts.weather || 'SUNNY';
  park.visitors = [];
  park.structures = [];
  park.staff = [];
  park.fences = [];
  park.litter = [];
  park.todayQueueAbandonments = 0;
  park.todayEarlyExits = 0;
  state.simSpeed = 1;

  // Build clean connected path network from entrance outward into park
  const ent = park.entranceTile;
  for (let y = Math.max(0, ent.y - 6); y <= ent.y; y++) {
    for (let x = Math.max(0, ent.x - 4); x <= Math.min(park.gridW - 1, ent.x + 5); x++) {
      park.paths[`${x},${y}`] = 'SAND';
    }
  }
  hooks.rebuildNav();
  return { park, state, ent };
}

function addRide(env, id, type, x, y, extra = {}) {
  const { hooks } = env;
  const park = hooks.activePark();
  const s = {
    id,
    type,
    x,
    y,
    rotation: 0,
    condition: 100,
    isBroken: false,
    assignedAttendantId: null,
    waitingTier: extra.waitingTier || 1,
    queueAbandonmentsToday: 0,
    ...extra
  };
  park.structures.push(s);
  hooks.rebuildNav();
  return s;
}

function addAttendantFor(env, struct, id = 'att_1') {
  const { hooks } = env;
  const park = hooks.activePark();
  const st = {
    id,
    name: 'Sam',
    role: 'ATTENDANT',
    fx: struct.x + 0.5,
    fy: struct.y + 0.5,
    energy: 100,
    morale: 90,
    wage: 32,
    assignedStructId: struct.id
  };
  park.staff.push(st);
  struct.assignedAttendantId = st.id;
  return st;
}

function fillRideCapacity(env, struct, count = 6) {
  const { hooks } = env;
  const park = hooks.activePark();
  const riders = [];
  for (let i = 0; i < count; i++) {
    const r = {
      id: `rider_${struct.id}_${i}`,
      name: `Rider ${i}`,
      dogName: `Pup ${i}`,
      dogBreed: 'Corgi',
      fx: struct.x + 0.5,
      fy: struct.y + 0.5,
      activity: 'PLAYING',
      activeRideStructureId: struct.id,
      targetStructId: struct.id,
      actionTimer: 120,
      stayTimer: 300,
      happiness: 80,
      fun: 50,
      hunger: 20,
      thirst: 20,
      energy: 80,
      path: [],
      visitedIds: []
    };
    park.visitors.push(r);
    riders.push(r);
  }
  return riders;
}

function makeQueuingVisitor(env, struct, overrides = {}) {
  const { hooks } = env;
  const park = hooks.activePark();
  const nav = hooks.getNavCache();
  const inter = (nav.interactionTilesByStruct.get(struct.id) || [{ x: struct.x, y: struct.y + 2 }])[0];
  const v = {
    id: overrides.id || `qv_${Math.random().toString(36).slice(2, 7)}`,
    name: overrides.name || 'Alex',
    dogName: overrides.dogName || 'Biscuit',
    dogBreed: 'Golden',
    fx: inter.x + 0.5,
    fy: inter.y + 0.5,
    activity: 'QUEUING',
    queueStructureId: struct.id,
    queueSlotIndex: 0,
    queueWaitSec: 0,
    queueStallSec: 0,
    queueAbandonCount: 0,
    lastAbandonedStructId: null,
    departureReason: null,
    earlyExitRecorded: false,
    lastQueueFeedbackWaitSec: -999,
    targetStructId: struct.id,
    activeRideStructureId: null,
    actionTimer: 0,
    stayTimer: 180,
    happiness: 75,
    fun: 55,
    hunger: 20,
    thirst: 20,
    energy: 80,
    thought: null,
    thoughtTimer: 0,
    path: [],
    visitedIds: [],
    ...overrides
  };
  park.visitors.push(v);
  return v;
}

test('S6-01. Queue wait uses simDt, scales with simSpeed, pauses at simSpeed=0, and resets on boarding/release', () => {
  const env = createGameEnv();
  const { park, state, ent } = setupSimplePark(env);
  const ride = addRide(env, 's_slide', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4);
  addAttendantFor(env, ride);
  fillRideCapacity(env, ride, env.hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);
  const qv = makeQueuingVisitor(env, ride, { id: 'qv_speed' });

  // 1x speed
  state.simSpeed = 1;
  env.hooks.simulateTick(0.25);
  assert.ok(Math.abs(qv.queueWaitSec - 0.25) < 1e-6, `Expected 0.25s at 1x, got ${qv.queueWaitSec}`);

  // 2x speed
  state.simSpeed = 2;
  env.hooks.simulateTick(0.25);
  assert.ok(Math.abs(qv.queueWaitSec - 0.75) < 1e-6, `Expected 0.75s after +0.5s at 2x, got ${qv.queueWaitSec}`);

  // 3x speed
  state.simSpeed = 3;
  env.hooks.simulateTick(0.25);
  assert.ok(Math.abs(qv.queueWaitSec - 1.5) < 1e-6, `Expected 1.5s after +0.75s at 3x, got ${qv.queueWaitSec}`);

  // Paused (0x speed)
  state.simSpeed = 0;
  env.hooks.simulateTick(0.5);
  assert.ok(Math.abs(qv.queueWaitSec - 1.5) < 1e-6, 'Wait timer must pause completely at simSpeed === 0');

  // Reset on boarding
  park.visitors = park.visitors.filter((v) => v.id === qv.id);
  const boarded = env.hooks.enterStructureNow(qv, ride, park);
  assert.equal(boarded, true, 'Visitor must board when capacity is open');
  assert.equal(qv.queueWaitSec, 0, 'queueWaitSec must reset to 0 on boarding');
  assert.equal(qv.queueStallSec, 0, 'queueStallSec must reset to 0 on boarding');

  // Reset on queue release
  const qv2 = makeQueuingVisitor(env, ride, { id: 'qv_rel', queueWaitSec: 11.5, queueStallSec: 3.2 });
  env.hooks.releaseQueueForStructure(park, ride.id, 'closed');
  assert.equal(qv2.queueWaitSec, 0, 'queueWaitSec must reset to 0 on release');
  assert.equal(qv2.queueStallSec, 0, 'queueStallSec must reset to 0 on release');
  assert.equal(qv2.queueStructureId, null);
});

test('S6-02. Spawn initializes happiness=75 and comfortable short waits preserve WA6 positive comfort boost', () => {
  const env = createGameEnv();
  const { park, ent } = setupSimplePark(env, { weather: 'SUNNY' });
  const prevCount = park.visitors.length;
  env.hooks.spawnVisitor(park);
  assert.equal(park.visitors.length, prevCount + 1, 'spawnVisitor must push a new visitor');
  const spawned = park.visitors[park.visitors.length - 1];
  assert.equal(spawned.happiness, 75, 'newly spawned visitors must initialize happiness = 75');
  assert.equal(spawned.queueWaitSec, 0);
  assert.equal(spawned.queueAbandonCount, 0);
  assert.equal(spawned.earlyExitRecorded, false);

  // Comfortable waiting area (Tier 3 Deluxe Lounge + adjacent water bowl synergy)
  const ride = addRide(env, 's_deluxe', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4, { waitingTier: 3 });
  addAttendantFor(env, ride);
  addRide(env, 's_wb', 'WATER_BOWL', ent.x - 1, ent.y - 1);
  fillRideCapacity(env, ride, env.hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);

  const qv = makeQueuingVisitor(env, ride, { id: 'qv_comfy', happiness: 60, thirst: 45 });
  const wa = env.hooks.evaluateWaitingArea(park, ride);
  const eff = env.hooks.getEffectiveQueueComfort(wa, 'SUNNY', ride.type);
  assert.ok(eff.effectiveComfort >= 55, `Expected effectiveComfort >= 55, got ${eff.effectiveComfort}`);

  const beforeHappy = qv.happiness;
  const beforeThirst = qv.thirst;
  env.hooks.advanceStructureQueues(park, 2.0);
  const expectedBoost = (eff.effectiveComfort - 45) * 0.025 * 2.0;
  assert.ok(qv.happiness > beforeHappy, 'Comfortable short wait must increase happiness');
  assert.ok(
    Math.abs((qv.happiness - beforeHappy) - expectedBoost) < 1e-4,
    `Expected exact WA6 boost ${expectedBoost}, got ${qv.happiness - beforeHappy}`
  );
  assert.ok(qv.thirst < beforeThirst, 'Water synergy must still reduce thirst during queue');
});

test('S6-03. Prolonged waits decay happiness via exact overtime formula and emit non-spammy thought bubbles', () => {
  const env = createGameEnv();
  const { park, ent } = setupSimplePark(env, { weather: 'SUNNY' });
  const ride = addRide(env, 's_basic', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4, { waitingTier: 1 });
  addAttendantFor(env, ride);
  fillRideCapacity(env, ride, env.hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);

  const wa = env.hooks.evaluateWaitingArea(park, ride);
  const eff = env.hooks.getEffectiveQueueComfort(wa, 'SUNNY', ride.type);
  assert.ok(Math.abs(eff.graceSec - (8 + (eff.effectiveComfort / 100) * 14)) < 1e-6);
  assert.ok(Math.abs(eff.maxWaitSec - (26 + (eff.effectiveComfort / 100) * 34)) < 1e-6);

  // Verify exact overtime formula
  const wait = eff.graceSec + 10;
  const expectedRate = (0.45 + 0.55 * Math.min(2.5, 10 / 20)) * (1.35 - (eff.effectiveComfort / 100) * 0.75);
  assert.ok(Math.abs(env.hooks.computeQueueOvertimeDecayPerSec(wait, eff.graceSec, eff.effectiveComfort) - expectedRate) < 1e-6);

  // Tick 1s past grace
  const qv = makeQueuingVisitor(env, ride, { id: 'qv_over', happiness: 75, queueWaitSec: eff.graceSec + 9 });
  env.hooks.advanceStructureQueues(park, 1.0);
  // After dt=1.0, queueWaitSec = eff.graceSec + 10
  assert.ok(Math.abs((75 - qv.happiness) - expectedRate) < 1e-4, `Expected decay ${expectedRate}, got ${75 - qv.happiness}`);
  assert.ok(qv.thoughtBubble && qv.thoughtBubble.text.length > 0, 'Guest should show queue frustration thought past grace');
  const firstThought = qv.thoughtBubble.text;
  const firstFeedbackAt = qv.lastQueueFeedbackWaitSec;

  // Immediate next tick (within 12s cooldown and while thoughtBubble active) must NOT spam/overwrite thought
  qv.thoughtBubble = { text: 'Custom active thought', timer: 3.5, duration: 3.5 };
  env.hooks.advanceStructureQueues(park, 1.0);
  assert.equal(qv.thoughtBubble.text, 'Custom active thought', 'Must not overwrite an active thought bubble');
  assert.equal(qv.lastQueueFeedbackWaitSec, firstFeedbackAt, 'Must enforce 12s feedback cooldown');

  // Mild discomfort when effectiveComfort < 35 within grace (e.g. RAINY on Tier 1)
  park.weather = 'RAINY';
  const rainEff = env.hooks.getEffectiveQueueComfort(wa, 'RAINY', ride.type);
  assert.ok(rainEff.effectiveComfort < 35, `Expected RAINY Tier 1 comfort < 35, got ${rainEff.effectiveComfort}`);
  const qvRain = makeQueuingVisitor(env, ride, { id: 'qv_rain_mild', happiness: 75, queueWaitSec: 1.0 });
  env.hooks.advanceStructureQueues(park, 1.0);
  const expectedMild = (35 - rainEff.effectiveComfort) * 0.04 * 1.0;
  assert.ok(Math.abs((75 - qvRain.happiness) - expectedMild) < 1e-4, 'Mild discomfort within grace must match formula');
  assert.ok(firstThought.length > 0);
});

test('S6-04. Queue abandonment triggers at maxWaitSec or happiness<=30, records once, stays in park, and avoids immediate repeat', () => {
  const env = createGameEnv();
  const { park, ent } = setupSimplePark(env, { weather: 'SUNNY' });
  const rideA = addRide(env, 's_a', 'PUPPY_SLIDE', ent.x - 2, ent.y - 4, { waitingTier: 1 });
  const rideB = addRide(env, 's_b', 'AGILITY_RAMP', ent.x + 2, ent.y - 4, { waitingTier: 1 });
  addAttendantFor(env, rideA, 'att_a');
  fillRideCapacity(env, rideA, env.hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);

  const wa = env.hooks.evaluateWaitingArea(park, rideA);
  const eff = env.hooks.getEffectiveQueueComfort(wa, 'SUNNY', rideA.type);

  // Trigger 1: Wait timeout with happiness > 20 and stayTimer > 15 -> stays in park, avoids rideA, picks rideB
  const qv1 = makeQueuingVisitor(env, rideA, {
    id: 'qv_timeout',
    happiness: 55,
    stayTimer: 120,
    queueWaitSec: eff.maxWaitSec - 0.1
  });
  env.hooks.advanceStructureQueues(park, 0.5);
  assert.equal(qv1.queueAbandonCount, 1, 'Abandonment must increment visitor queueAbandonCount once');
  assert.equal(park.todayQueueAbandonments, 1, 'Abandonment must increment park.todayQueueAbandonments once');
  assert.equal(rideA.queueAbandonmentsToday, 1, 'Abandonment must increment structure queueAbandonmentsToday once');
  assert.equal(park.todayEarlyExits, 0, 'Guest with happiness > 20 and stayTimer > 15 must stay in park');
  assert.notEqual(qv1.activity, 'LEAVING');
  assert.notEqual(qv1.activity, 'QUEUING');
  assert.notEqual(qv1.targetStructId, rideA.id, 'Guest must not immediately re-select abandoned attraction');
  if (qv1.targetStructId === rideB.id) {
    assert.equal(qv1.lastAbandonedStructId, null, 'lastAbandonedStructId must clear after selecting another attraction');
  }

  // Direct idempotency guard: calling abandonQueue on a non-QUEUING visitor is a no-op
  const noopRes = env.hooks.abandonQueue(park, qv1, rideA, 'WAIT_TIMEOUT');
  assert.equal(noopRes.abandoned, false);
  assert.equal(park.todayQueueAbandonments, 1, 'Must never double-count abandonment');

  // Trigger 2: Happiness threshold (<= 30) while wait < maxWaitSec
  const qv2 = makeQueuingVisitor(env, rideA, {
    id: 'qv_happy_thresh',
    happiness: 29,
    stayTimer: 120,
    queueWaitSec: 5
  });
  env.hooks.advanceStructureQueues(park, 0.5);
  assert.equal(qv2.queueAbandonCount, 1, 'Happiness <= 30 must trigger queue abandonment');
  assert.equal(park.todayQueueAbandonments, 2);
  assert.equal(rideA.queueAbandonmentsToday, 2);
  assert.equal(park.todayEarlyExits, 0, 'Happiness 29 > 20 & stayTimer 120 > 15 stays in park');
  assert.notEqual(qv2.activity, 'LEAVING');
});

test('S6-05. Frustrated early exit routes to Stage 4 entrance, records once, and never refunds admission', () => {
  const env = createGameEnv();
  const { park, state, ent } = setupSimplePark(env, { weather: 'SUNNY' });
  assert.equal(ent.width, 2, 'Stage 4 two-tile entrance footprint preserved');
  const ride = addRide(env, 's_frust', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4);
  addAttendantFor(env, ride);
  fillRideCapacity(env, ride, env.hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);

  state.cash = 1234;
  park.todayIncome.admission = 240;

  const qv = makeQueuingVisitor(env, ride, {
    id: 'qv_early',
    happiness: 18,
    stayTimer: 120,
    queueWaitSec: 10
  });
  env.hooks.advanceStructureQueues(park, 0.5);

  assert.equal(qv.activity, 'LEAVING');
  assert.equal(qv.departureReason, 'QUEUE_ABANDONED');
  assert.equal(qv.stayTimer, 0);
  assert.equal(qv.earlyExitRecorded, true);
  assert.equal(park.todayQueueAbandonments, 1);
  assert.equal(park.todayEarlyExits, 1);
  assert.equal(state.cash, 1234, 'Early exit must NOT refund cash');
  assert.equal(park.todayIncome.admission, 240, 'Early exit must NOT reduce admission income');

  // Verify exit path targets Stage 4 entrance footprint tiles
  const fp = env.B.ParkNav.entranceFootprint(ent);
  assert.ok(qv.path && qv.path.length > 0, 'Early exiting visitor must have a valid path to the entrance');
  const dest = qv.path[qv.path.length - 1];
  assert.ok(
    fp.tiles.some((t) => t.x === dest.x && t.y === dest.y),
    `Exit path destination (${dest.x},${dest.y}) must be inside Stage 4 entrance footprint`
  );

  // Verify stayTimer <= 15 also triggers early exit, and earlyExitRecorded prevents double-counting
  const qv2 = makeQueuingVisitor(env, ride, {
    id: 'qv_short_stay',
    happiness: 28,
    stayTimer: 10,
    queueWaitSec: 10
  });
  env.hooks.advanceStructureQueues(park, 0.5);
  assert.equal(qv2.activity, 'LEAVING');
  assert.equal(qv2.departureReason, 'QUEUE_ABANDONED');
  assert.equal(park.todayEarlyExits, 2);

  // Force re-entry with earlyExitRecorded already true -> cannot increment todayEarlyExits again
  qv2.activity = 'QUEUING';
  qv2.queueStructureId = ride.id;
  env.hooks.abandonQueue(park, qv2, ride, 'LOW_HAPPINESS');
  assert.equal(park.todayEarlyExits, 2, 'earlyExitRecorded guard must prevent double-counting early exits');
});

test('S6-06. Weather comfort modifiers, HEATWAVE water mitigation, +35% outdoor thirst drift, and zero weather closures', () => {
  const env = createGameEnv();
  const { hooks } = env;
  const base = 60;

  const expectedTable = {
    SUNNY: [0, 0, 0],
    CLOUDY: [0, 0, 0],
    BREEZY: [0, 0, 0],
    RAINY: [-18, -6, 0],
    HEATWAVE: [-20, -8, -2]
  };
  for (const [weather, mods] of Object.entries(expectedTable)) {
    for (let tier = 1; tier <= 3; tier++) {
      const res = hooks.getEffectiveQueueComfort({ comfort: base, waitingTier: tier, hasWaterSynergy: false }, weather, 'PUPPY_SLIDE');
      assert.equal(res.weatherModifier, mods[tier - 1], `${weather} Tier ${tier} modifier`);
      assert.equal(res.effectiveComfort, base + mods[tier - 1], `${weather} Tier ${tier} effectiveComfort`);
    }
  }

  // +8 water synergy mitigation during HEATWAVE (capped at 0)
  const hwT1Water = hooks.getEffectiveQueueComfort({ comfort: 60, waitingTier: 1, hasWaterSynergy: true }, 'HEATWAVE', 'PUPPY_SLIDE');
  assert.equal(hwT1Water.weatherModifier, -12, 'HEATWAVE Tier 1 + water synergy = -20 + 8 = -12');
  const hwT2Water = hooks.getEffectiveQueueComfort({ comfort: 60, waitingTier: 2, hasWaterSynergy: true }, 'HEATWAVE', 'PUPPY_SLIDE');
  assert.equal(hwT2Water.weatherModifier, 0, 'HEATWAVE Tier 2 + water synergy = min(0, -8 + 8) = 0');
  const hwT3Water = hooks.getEffectiveQueueComfort({ comfort: 60, waitingTier: 3, hasWaterSynergy: true }, 'HEATWAVE', 'PUPPY_SLIDE');
  assert.equal(hwT3Water.weatherModifier, 0, 'HEATWAVE Tier 3 + water synergy capped at 0 (never positive)');

  // Splash/water attractions themselves receive +8 HEATWAVE mitigation even without separate water synergy
  for (const wType of ['WATER_BOWL', 'SPLASH_PAD', 'SPLASH_FLUME']) {
    const res = hooks.getEffectiveQueueComfort({ comfort: 60, waitingTier: 1, hasWaterSynergy: false }, 'HEATWAVE', wType);
    assert.equal(res.waterMitigation, 8, `${wType} must receive +8 HEATWAVE mitigation`);
    assert.equal(res.weatherModifier, -12);
  }

  // Clamping 0..100
  const lowClamp = hooks.getEffectiveQueueComfort({ comfort: 10, waitingTier: 1, hasWaterSynergy: false }, 'HEATWAVE', 'PUPPY_SLIDE');
  assert.equal(lowClamp.effectiveComfort, 0);
  const highClamp = hooks.getEffectiveQueueComfort({ comfort: 100, waitingTier: 3, hasWaterSynergy: true }, 'SUNNY', 'PUPPY_SLIDE');
  assert.equal(highClamp.effectiveComfort, 100);

  // +35% thirst drift during HEATWAVE queuing outdoors without water synergy
  const { park, ent } = setupSimplePark(env, { weather: 'SUNNY' });
  const ride = addRide(env, 's_hw', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4, { waitingTier: 1 });
  addAttendantFor(env, ride);
  fillRideCapacity(env, ride, hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);

  const qvSunny = makeQueuingVisitor(env, ride, { id: 'qv_sun', thirst: 10 });
  hooks.simulateTick(1.0);
  const sunnyDelta = qvSunny.thirst - 10;

  park.weather = 'HEATWAVE';
  const qvHeat = makeQueuingVisitor(env, ride, { id: 'qv_heat', thirst: 10 });
  hooks.simulateTick(1.0);
  const heatDelta = qvHeat.thirst - 10;
  assert.ok(heatDelta > sunnyDelta, `HEATWAVE thirst drift (${heatDelta}) must exceed SUNNY (${sunnyDelta})`);
  assert.ok(
    Math.abs((heatDelta / sunnyDelta) - 1.35) < 0.02,
    `Expected ~1.35x thirst drift ratio, got ${(heatDelta / sunnyDelta).toFixed(3)}`
  );

  // Zero weather closures: structures remain open for queue in both RAINY and HEATWAVE
  for (const w of ['RAINY', 'HEATWAVE']) {
    park.weather = w;
    assert.equal(hooks.isStructureOpenForQueue(ride, hooks.getNavCache()), true, `Attraction must NOT close during ${w}`);
  }
});

test('S6-07. Queue lifecycle fixes B1 (attendant), B2 (delete), B3 (expired stay), B5 (move/rotate), B6 (FIFO stall)', () => {
  const env = createGameEnv();
  const { hooks } = env;
  const { park, state, ent } = setupSimplePark(env);

  // B1: Unstaffed attendant-required attraction blocks joining/boarding, and firing/removing attendant releases queue
  const ride = addRide(env, 's_b1', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4);
  assert.equal(hooks.isStructureOpenForQueue(ride, hooks.getNavCache()), false, 'Unstaffed PUPPY_SLIDE must not be open for queue');
  const vTry = makeQueuingVisitor(env, ride, { id: 'v_try_board', activity: 'WALKING_TO', queueStructureId: null, targetStructId: ride.id, path: [] });
  assert.equal(hooks.enterStructureNow(vTry, ride, park, { enforceStaffing: true }), false, 'Live boarding must reject unstaffed attendant ride');
  // Live arrival at unstaffed ride during simulateTick must NOT join queue or board
  vTry.activity = 'WALKING_TO';
  vTry.targetStructId = ride.id;
  vTry.path = [];
  hooks.simulateTick(0.25);
  assert.notEqual(vTry.activity, 'QUEUING', 'Arriving at unstaffed ride must NOT join queue');
  assert.notEqual(vTry.activity, 'PLAYING', 'Arriving at unstaffed ride must NOT board');

  const att = addAttendantFor(env, ride, 'att_b1');
  assert.equal(hooks.isStructureOpenForQueue(ride, hooks.getNavCache()), true);
  const qvB1 = makeQueuingVisitor(env, ride, { id: 'qv_b1', queueWaitSec: 7 });
  // Remove attendant and run assignAttendants -> queue released
  park.staff = park.staff.filter((st) => st.id !== att.id);
  hooks.assignAttendants(park);
  assert.equal(ride.assignedAttendantId, null);
  assert.equal(qvB1.queueStructureId, null, 'Losing attendant must release queued visitors');
  assert.notEqual(qvB1.activity, 'QUEUING');
  assert.equal(qvB1.queueWaitSec, 0);

  // B2: removeStructureAndCleanup clears queued/walking visitors to valid states (never 'WANDERING')
  const rideDel = addRide(env, 's_del', 'AGILITY_RAMP', ent.x + 2, ent.y - 4);
  const qvDel = makeQueuingVisitor(env, rideDel, { id: 'qv_del', stayTimer: 90 });
  const wvDel = makeQueuingVisitor(env, rideDel, {
    id: 'wv_del',
    activity: 'WALKING_TO',
    queueStructureId: null,
    targetStructId: rideDel.id,
    stayTimer: 90
  });
  hooks.removeStructureAndCleanup(park, rideDel.id);
  assert.equal(qvDel.queueStructureId, null);
  assert.equal(wvDel.targetStructId, null);
  assert.notEqual(qvDel.activity, 'WANDERING');
  assert.notEqual(wvDel.activity, 'WANDERING');
  assert.ok(['ROAMING', 'WALKING_TO', 'LEAVING'].includes(qvDel.activity));

  // B3: Expired stayTimer while QUEUING transitions cleanly to LEAVING
  const rideStay = addRide(env, 's_b3', 'AGILITY_RAMP', ent.x + 2, ent.y - 4);
  fillRideCapacity(env, rideStay, hooks.CATALOG.STRUCTURES.AGILITY_RAMP.capacity || 6);
  const qvExpire = makeQueuingVisitor(env, rideStay, { id: 'qv_b3', stayTimer: 0.1 });
  hooks.simulateTick(0.5);
  assert.equal(qvExpire.activity, 'LEAVING', 'Expired stayTimer while QUEUING must transition to LEAVING');
  assert.equal(qvExpire.queueStructureId, null, 'Expired queuing guest must clear queueStructureId');

  // B5: Moving & rotating structure releases queued visitors cleanly
  park.structures = [];
  park.visitors = [];
  const rideMove = addRide(env, 's_b5', 'AGILITY_RAMP', ent.x - 1, ent.y - 6);
  const qvMove = makeQueuingVisitor(env, rideMove, { id: 'qv_move' });
  hooks.setTool({ kind: 'relocate', structureId: rideMove.id });
  state.moveSession = {
    targetKind: 'structure',
    structureId: rideMove.id,
    original: { x: rideMove.x, y: rideMove.y, rotation: rideMove.rotation },
    staged: { x: ent.x, y: ent.y - 6, rotation: 0, valid: true },
    hasStagedDrop: true,
    isDragging: false
  };
  assert.equal(hooks.commitStagedMove(), true, 'Staged structure move should commit');
  assert.equal(qvMove.queueStructureId, null, 'Moving structure must release queued visitors');
  assert.notEqual(qvMove.activity, 'QUEUING');

  const qvRot = makeQueuingVisitor(env, rideMove, { id: 'qv_rot' });
  assert.equal(hooks.enterRotateMode(rideMove.id, 'inspect'), true);
  hooks.stepRotateMode(1);
  assert.equal(hooks.confirmRotateMode(), true, 'Rotating structure should confirm');
  assert.equal(qvRot.queueStructureId, null, 'Rotating structure must release queued visitors');
  assert.notEqual(qvRot.activity, 'QUEUING');

  // B6: FIFO head-of-line stall recovery (stalled head skipped after 6s, released after 14s)
  const rideFifo = addRide(env, 's_b6', 'AGILITY_RAMP', ent.x - 1, ent.y - 2);
  park.visitors = [];
  const headStalled = makeQueuingVisitor(env, rideFifo, {
    id: 'qv_head_stall',
    fx: 0.5, // far away from interaction tile -> not ready to board
    fy: 0.5,
    queueSlotIndex: 0,
    queueStallSec: 6.2
  });
  const secondReady = makeQueuingVisitor(env, rideFifo, {
    id: 'qv_second_ready',
    queueSlotIndex: 1,
    queueStallSec: 0
  });
  hooks.advanceStructureQueues(park, 0.5);
  assert.equal(secondReady.activity, 'PLAYING', 'Second ready visitor must bypass head stalled > 6s');

  // Head stalled > 14s gets released
  headStalled.queueStallSec = 14.5;
  hooks.advanceStructureQueues(park, 0.5);
  assert.equal(headStalled.queueStructureId, null, 'Head stalled > 14s must be released from queue');
  assert.notEqual(headStalled.activity, 'QUEUING');
});

test('S6-08. Save/load compatibility: missing happiness->75, orphaned QUEUING repair (B4), prospective history & truthful legacy Analytics', () => {
  const env = createGameEnv();
  const { B, hooks, document } = env;
  const { park, state, ent } = setupSimplePark(env);

  // Verify schema version not bumped
  assert.equal(B.SaveCore.SCHEMA_VERSION, 2, 'Save schema version must remain unchanged at 2');

  // Build legacy-like raw save payload with missing happiness, orphaned QUEUING, and legacy history entry
  const validStruct = addRide(env, 's_keep', 'AGILITY_RAMP', ent.x - 1, ent.y - 4);
  const baseState = JSON.parse(JSON.stringify(state));
  const rawPark = baseState.parks[state.activeParkId];
  rawPark.structures = [JSON.parse(JSON.stringify(validStruct))];
  rawPark.visitors = [
    {
      id: 'v_legacy_no_happy',
      name: 'Pat',
      dogName: 'Milo',
      dogBreed: 'Beagle',
      fx: ent.x + 0.5,
      fy: ent.y - 1.5,
      activity: 'ROAMING',
      stayTimer: 100
    },
    {
      id: 'v_orphan_q',
      name: 'Orphan',
      dogName: 'Rex',
      dogBreed: 'Pug',
      fx: ent.x + 0.5,
      fy: ent.y - 1.5,
      activity: 'QUEUING',
      queueStructureId: 'deleted_struct_xyz',
      queueWaitSec: 12,
      lastAbandonedStructId: 'deleted_struct_xyz',
      stayTimer: 100
    }
  ];
  rawPark.history = [
    { day: 1, income: 100, expenses: 40, profit: 60, rating: 3.0, visitors: 5, admissions: 5 }
  ];

  const sanitized = B.SaveCore.sanitizeGameState(baseState);
  const outPark = sanitized.parks[state.activeParkId];
  const vNoHappy = outPark.visitors.find((v) => v.id === 'v_legacy_no_happy');
  const vOrphan = outPark.visitors.find((v) => v.id === 'v_orphan_q');

  assert.equal(vNoHappy.happiness, 75, 'Missing happiness in legacy save must default to 75');
  assert.equal(vOrphan.activity, 'ROAMING', 'Orphaned QUEUING visitor must be repaired to ROAMING');
  assert.equal(vOrphan.queueStructureId, null, 'Orphaned queueStructureId must be cleared');
  assert.equal(vOrphan.queueWaitSec, 0, 'Orphaned queueWaitSec must be reset to 0');
  assert.equal(vOrphan.lastAbandonedStructId, null, 'Orphaned lastAbandonedStructId must be cleared');
  assert.equal(outPark.history[0].queueAbandonments, undefined, 'Legacy history must NOT fabricate queueAbandonments');
  assert.equal(outPark.history[0].earlyExits, undefined, 'Legacy history must NOT fabricate earlyExits');

  // Runtime B4 repair: orphaned QUEUING visitor in live park
  const runtimeOrphan = makeQueuingVisitor(env, validStruct, {
    id: 'v_rt_orphan',
    queueStructureId: 'non_existent_999',
    queueWaitSec: 9
  });
  hooks.advanceStructureQueues(park, 0.5);
  assert.ok(['ROAMING', 'WALKING_TO'].includes(runtimeOrphan.activity), 'Runtime B4 must repair orphaned QUEUING visitor out of QUEUING');
  assert.equal(runtimeOrphan.queueStructureId, null);

  // Prospective history recorded on onNewDay and preserved through sanitizeGameData
  state.dayNumber = 2;
  park.history = [{ day: 1, income: 100, expenses: 40, profit: 60, rating: 3.0, visitors: 5, admissions: 5 }];
  park.todayQueueAbandonments = 3;
  park.todayEarlyExits = 1;
  validStruct.queueAbandonmentsToday = 3;
  hooks.onNewDay(park);

  assert.equal(park.todayQueueAbandonments, 0, 'onNewDay must reset todayQueueAbandonments');
  assert.equal(park.todayEarlyExits, 0, 'onNewDay must reset todayEarlyExits');
  assert.equal(validStruct.queueAbandonmentsToday, 0, 'onNewDay must reset structure queueAbandonmentsToday');
  const recordedDay = park.history[park.history.length - 1];
  assert.equal(recordedDay.queueAbandonments, 3, 'New day history must record queueAbandonments');
  assert.equal(recordedDay.earlyExits, 1, 'New day history must record earlyExits');

  // Analytics UI displays truthful partial tracking alongside legacy days
  hooks.openModal('analytics');
  const mixedModalHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(mixedModalHtml.includes('Left Queue: 3'), 'Analytics must display tracked queue abandonment count');
  assert.ok(mixedModalHtml.includes('Early Exits: 1'), 'Analytics must display tracked early exit count');
  assert.ok(mixedModalHtml.includes('(1/2d tracked)'), 'Analytics must accurately note partial tracking when legacy days exist');

  // Pure legacy history (zero tracked days) displays explicit "Not tracked in older saves"
  park.history = [{ day: 1, income: 100, expenses: 40, profit: 60, rating: 3.0, visitors: 5, admissions: 5 }];
  hooks.openModal('analytics');
  const legacyModalHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(legacyModalHtml.includes('Queue metrics: Not tracked in older saves'), 'Pure legacy saves must truthfully label queue metrics as untracked');
});

test('S6-09. UI surfaces, Barkedore Park Pulse queue/weather alerts, and 3D guestMood happiness', () => {
  const env = createGameEnv();
  const { B, hooks, document } = env;
  const { park, state, ent } = setupSimplePark(env, { weather: 'HEATWAVE' });

  const ride = addRide(env, 's_ui', 'PUPPY_SLIDE', ent.x - 1, ent.y - 4, { waitingTier: 1 });
  addAttendantFor(env, ride);
  fillRideCapacity(env, ride, hooks.CATALOG.STRUCTURES.PUPPY_SLIDE.capacity || 6);
  ride.queueAbandonmentsToday = 2;
  park.todayQueueAbandonments = 4;
  park.todayEarlyExits = 2;

  const qv = makeQueuingVisitor(env, ride, {
    id: 'qv_ui',
    happiness: 38,
    queueWaitSec: 36,
    queueAbandonCount: 1
  });

  // Visitor Inspector
  state.inspector = { kind: 'visitor', id: qv.id };
  hooks.renderInspector();
  const vInspText = document.getElementById('insp-body').textContent;
  assert.ok(vInspText.includes('Happiness'), 'Visitor Inspector must show Happiness');
  assert.ok(vInspText.includes('38%'), 'Visitor Inspector must show happiness percentage');
  assert.ok(vInspText.includes('Queue Wait') && vInspText.includes('36s'), 'Visitor Inspector must show live queue wait');
  assert.ok(vInspText.includes('Queues Left'), 'Visitor Inspector must show queues left count');

  // Structure Inspector
  state.inspector = { kind: 'structure', id: ride.id };
  hooks.renderInspector();
  const sInspText = document.getElementById('insp-body').textContent;
  assert.ok(sInspText.includes('Avg Wait:') && sInspText.includes('Max Wait:') && sInspText.includes('36s'), 'Structure Inspector must show avg/max live wait');
  assert.ok(sInspText.includes('Left Queue Today') && sInspText.includes('2'), 'Structure Inspector must show today abandonments');
  assert.ok(sInspText.includes('-20'), 'Structure Inspector must show active HEATWAVE Tier 1 weather comfort modifier (-20)');

  // Visitors Modal
  hooks.openModal('visitors');
  const visitorsModalText = document.getElementById('modal-body').textContent;
  assert.ok(visitorsModalText.includes('Happy 38%'), 'Visitors modal must display guest happiness');
  assert.ok(visitorsModalText.includes('Wait 36s'), 'Visitors modal must display live queue wait');

  // Weather popover guidance
  document.getElementById('weather-pill-btn').click();
  const weatherGuidance = document.getElementById('weather-queue-guidance');
  assert.ok(weatherGuidance, 'Weather popover must include #weather-queue-guidance');
  assert.ok(weatherGuidance.textContent.includes('Heatwave'), 'Weather popover must show HEATWAVE queue guidance');

  // Barkedore Park Pulse alerts for long queues, queue abandonment, and weather shelter
  const ctx = hooks.buildBarkedoreContext(park);
  const pulse = B.Barkedore.analyzeParkPulse(ctx.park, ctx.catalog, {
    state: ctx.state,
    admissionEval: ctx.admissionEval,
    crowdCap: ctx.crowdCap
  });
  const issueIds = pulse.issues.map((i) => i.id);
  assert.ok(issueIds.includes('queue_abandonment'), 'Barkedore must flag queue_abandonment');
  assert.ok(issueIds.includes('long_queues'), 'Barkedore must flag long_queues');
  assert.ok(issueIds.includes('weather_shelter'), 'Barkedore must flag weather_shelter during HEATWAVE with Tier 1 areas');

  // Also verify RAINY triggers weather_shelter
  park.weather = 'RAINY';
  const rainCtx = hooks.buildBarkedoreContext(park);
  const rainPulse = B.Barkedore.analyzeParkPulse(rainCtx.park, rainCtx.catalog, {
    state: rainCtx.state,
    admissionEval: rainCtx.admissionEval,
    crowdCap: rainCtx.crowdCap
  });
  assert.ok(rainPulse.issues.some((i) => i.id === 'weather_shelter'), 'Barkedore must flag weather_shelter during RAINY');

  // 3D guestMood incorporates v.happiness
  assert.ok(
    render3dSrc.includes('vHappy < 40') && render3dSrc.includes('vHappy >= 68'),
    'render3d.js guestMood must reflect guest happiness thresholds'
  );
});

test('S6-10. Service workers maintain strict parity at barkitect-pwa-v54 and HTML weather popover stays mirrored', () => {
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v54';"), 'docs/sw.js must be at barkitect-pwa-v54');
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v54';"), 'sw.js must be at barkitect-pwa-v54');
  assert.ok(docsHtml.includes('id="weather-popover-body"'), 'docs/index.html must contain #weather-popover-body');
  assert.ok(rootHtml.includes('id="weather-popover-body"'), 'index.html must contain #weather-popover-body');
});
