import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

function makeSeededRng(seed = 20261216) {
  let s = seed >>> 0;
  return function rng() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loadRuntime() {
  const sandbox = {
    window: {},
    globalThis: {},
    console,
    Math,
    Date,
    Set,
    Map,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['docs/nav.js', 'docs/save_system.js', 'docs/ball_launcher_fetch.js']) {
    const src = fs.readFileSync(file, 'utf8');
    vm.runInContext(src, sandbox, { filename: file });
  }
  return sandbox.Barkitect;
}

const CATALOG = {
  BREEDS: [
    'Golden Retriever', 'Pembroke Corgi', 'Australian Shepherd', 'Mini Dachshund',
    'Beagle', 'Pomeranian', 'Shiba Inu', 'Siberian Husky',
    'French Bulldog', 'Labrador', 'Border Collie', 'Bernese Mountain'
  ],
  STRUCTURES: {
    BALL_LAUNCHER: {
      type: 'BALL_LAUNCHER', name: 'Auto Fetch Ball Launcher', short: 'Ball Launcher',
      w: 1, h: 2, cap: 4, isPlay: true,
      waitingArea: { side: 'S', equipW: 1, equipH: 1, baseQueueCap: 3, style: 'compact', upgradeCosts: [110, 210] }
    },
    PUPPY_SLIDE: {
      type: 'PUPPY_SLIDE', name: 'Puppy Slide', short: 'Slide',
      w: 3, h: 3, cap: 4, isPlay: true,
      waitingArea: { side: 'S', equipW: 3, equipH: 2, baseQueueCap: 4, style: 'medium', upgradeCosts: [130, 250] }
    },
    TREAT_STAND: {
      type: 'TREAT_STAND', name: 'Treat Stand', short: 'Treats',
      w: 1, h: 1, cap: 2, isPlay: false
    },
    BENCH: {
      type: 'BENCH', name: 'Park Bench', short: 'Bench',
      w: 1, h: 1, cap: 2, isPlay: false
    }
  }
};

function createTestPark(structures = [], fences = {}) {
  return {
    parkId: 'NEIGHBORHOOD_MEADOW',
    name: 'Neighborhood Meadow',
    ownedPlots: [{ px: 1, py: 1 }, { px: 2, py: 1 }], // 24x12 owned region: x in [12..35], y in [12..23]
    entranceTile: { x: 17, y: 23 },
    pathTiles: {},
    fences,
    paddocks: [],
    structures,
    visitors: [],
    staff: [],
    litter: [],
    popups: [],
    activeFetchBalls: []
  };
}

function makeDogVisitor(id, breed, energy = 80, dogSize = 'LARGE') {
  return {
    id,
    profileId: `prof_${id}`,
    ownerName: `Owner_${id}`,
    dogName: `Dog_${id}`,
    breed,
    dogSize,
    coatIdx: 0,
    shirtIdx: 0,
    fx: 17.5,
    fy: 18.5,
    ownerFx: 17.5,
    ownerFy: 18.5,
    activity: 'PLAYING',
    activeRideStructureId: null,
    targetStructId: null,
    returnTile: { x: 17, y: 18 },
    path: [],
    actionTimer: 30,
    fun: 50,
    dogFun: 50,
    happiness: 75,
    energy,
    thirst: 20,
    animPhase: 0
  };
}

test('BL1: Horizontal launch distance is randomized strictly between 2.0x and 3.5x with independent vertical arc and zero ground clipping', () => {
  const { ParkNav, BallLauncherFetch } = loadRuntime();
  const { CONFIG } = BallLauncherFetch;
  const rng = makeSeededRng(1001);
  const multipliers = [];
  const apexHeights = [];

  for (let rot = 0; rot < 4; rot++) {
    const launcher = { id: `bl_rot_${rot}`, type: 'BALL_LAUNCHER', x: 22, y: 17, rotation: rot, tier: 1, condition: 100, isBroken: false };
    const park = createTestPark([launcher]);
    const navCache = ParkNav.buildNavCache(park, CATALOG);
    const ready = BallLauncherFetch.pickReadyTile(park, launcher, navCache, CATALOG);

    for (let i = 0; i < 30; i++) {
      const plan = BallLauncherFetch.selectValidLandingPoint(park, launcher, navCache, CATALOG, ready, rng);
      assert.ok(plan, 'Should produce valid launch plan in open park');
      assert.equal(plan.wasShortened, false, 'Open park launch should not require shortening');
      const minExpected = CONFIG.BASE_LAUNCH_DISTANCE * CONFIG.MIN_DISTANCE_MULTIPLIER;
      const maxExpected = CONFIG.BASE_LAUNCH_DISTANCE * CONFIG.MAX_DISTANCE_MULTIPLIER;
      assert.ok(
        plan.horizontalDist >= minExpected - 0.03 && plan.horizontalDist <= maxExpected + 0.03,
        `Horizontal dist ${plan.horizontalDist.toFixed(3)} out of [2.0x, 3.5x] range [${minExpected.toFixed(2)}, ${maxExpected.toFixed(2)}]`
      );
      multipliers.push(plan.distanceMultiplier);

      // Verify independent vertical arc across flight
      const peakHeight = CONFIG.MIN_ARC_APEX + rng() * (CONFIG.MAX_ARC_APEX - CONFIG.MIN_ARC_APEX);
      apexHeights.push(peakHeight);
      const mockBall = { ...plan, peakHeight };
      let maxZ = -Infinity;
      let minZ = Infinity;
      let prev = null;
      for (let step = 0; step <= 40; step++) {
        const u = step / 40;
        const pos = BallLauncherFetch.evaluateBallArcPosition(mockBall, u);
        maxZ = Math.max(maxZ, pos.z);
        minZ = Math.min(minZ, pos.z);
        if (prev) {
          const stepDist = Math.hypot(pos.x - prev.x, pos.y - prev.y);
          assert.ok(stepDist < 0.25, `Smooth motion without teleporting (step=${stepDist.toFixed(3)})`);
        }
        prev = pos;
      }
      assert.ok(minZ >= CONFIG.BALL_GROUND_RADIUS - 1e-6, `Ball clipped underground: minZ=${minZ}`);
      assert.ok(maxZ >= 1.15 && maxZ <= CONFIG.MAX_ARC_APEX + 0.25, `Vertical arc height ${maxZ.toFixed(3)} should remain natural and bounded`);
    }
  }

  const minMult = Math.min(...multipliers);
  const maxMult = Math.max(...multipliers);
  assert.ok(minMult < 2.25 && maxMult > 3.25, `Expected natural variation across [2.0x..3.5x], got [${minMult.toFixed(2)}x..${maxMult.toFixed(2)}x]`);
});

test('BL2: Valid landing positions respect boundaries, buildings, fences, waiting areas, and enclosed spaces', () => {
  const { ParkNav, IsoMath, BallLauncherFetch } = loadRuntime();
  const rng = makeSeededRng(2002);

  // Place launcher near top-right park boundary, with obstacles & a solid fence wall directly in front (+X)
  const launcher = { id: 'bl_edge', type: 'BALL_LAUNCHER', x: 32, y: 13, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const slide = { id: 'sl_1', type: 'PUPPY_SLIDE', x: 28, y: 12, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const stand = { id: 'st_1', type: 'TREAT_STAND', x: 31, y: 13, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const fences = {};
  // Solid vertical fence blocking x=34 (isolating x=34..35 behind a wall)
  for (let y = 12; y <= 23; y++) {
    fences[IsoMath.edgeKey(34, y, false)] = { x: 34, y, horizontal: false, tier: 1, isGate: false };
  }
  const park = createTestPark([launcher, slide, stand], fences);
  const navCache = ParkNav.buildNavCache(park, CATALOG);
  const ready = BallLauncherFetch.pickReadyTile(park, launcher, navCache, CATALOG);

  for (let i = 0; i < 60; i++) {
    const plan = BallLauncherFetch.selectValidLandingPoint(park, launcher, navCache, CATALOG, ready, rng);
    assert.ok(plan, 'Deflected launch must always find a valid reachable landing spot');
    const tx = Math.floor(plan.targetX);
    const ty = Math.floor(plan.targetY);
    const tk = IsoMath.tileKey(tx, ty);
    assert.ok(navCache.owned.has(tk), `Landing tile (${tx},${ty}) must be inside owned park bounds`);
    assert.ok(navCache.isWalkable(tx, ty), `Landing tile (${tx},${ty}) must be walkable (not on buildings/obstacles)`);
    assert.ok(tx < 34, `Ball must not land behind closed solid fence wall (landed at x=${tx})`);
    assert.ok(!navCache.waitingAreaByTile.has(tk), `Ball should avoid landing inside waiting area (${tx},${ty})`);
    const path = ParkNav.findPath(navCache, park, ready.x, ready.y, [{ x: tx, y: ty }]);
    assert.ok(path && path.length > 0, `Dog must have a valid path to landing tile (${tx},${ty})`);
  }

  // Test tightly boxed-in small fenced pen fallback (3x3 reachable room around launcher)
  const penFences = {};
  for (let x = 16; x <= 18; x++) {
    penFences[IsoMath.edgeKey(x, 16, true)] = { x, y: 16, horizontal: true, tier: 1, isGate: false };
    penFences[IsoMath.edgeKey(x, 19, true)] = { x, y: 19, horizontal: true, tier: 1, isGate: x === 17 };
  }
  for (let y = 16; y <= 18; y++) {
    penFences[IsoMath.edgeKey(16, y, false)] = { x: 16, y, horizontal: false, tier: 1, isGate: false };
    penFences[IsoMath.edgeKey(19, y, false)] = { x: 19, y, horizontal: false, tier: 1, isGate: false };
  }
  // Close the gate too to test strict enclosure fallback
  penFences[IsoMath.edgeKey(17, 19, true)].isGate = false;
  const penLauncher = { id: 'bl_pen', type: 'BALL_LAUNCHER', x: 17, y: 16, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const penPark = createTestPark([penLauncher], penFences);
  // Move entrance inside pen so navCache.reachable covers the pen
  penPark.entranceTile = { x: 16, y: 18 };
  const penNav = ParkNav.buildNavCache(penPark, CATALOG);
  const penReady = BallLauncherFetch.pickReadyTile(penPark, penLauncher, penNav, CATALOG);
  const penPlan = BallLauncherFetch.selectValidLandingPoint(penPark, penLauncher, penNav, CATALOG, penReady, rng);
  assert.ok(penPlan, 'Tightly fenced pen must still safely select a valid reachable landing spot');
  const ptx = Math.floor(penPlan.targetX);
  const pty = Math.floor(penPlan.targetY);
  assert.ok(ptx >= 16 && ptx <= 18 && pty >= 16 && pty <= 18, `Fallback must stay inside closed pen, got (${ptx},${pty})`);
  assert.ok(penNav.isWalkable(ptx, pty), 'Fallback tile must be walkable');
});

test('BL3: Explicit fetch state machine, visible mouth carry, return-to-launcher, and 1-to-2 energy launches', () => {
  const { ParkNav, BallLauncherFetch } = loadRuntime();
  const { FETCH_PHASES, BALL_STATES } = BallLauncherFetch;
  const launcher = { id: 'bl_sm', type: 'BALL_LAUNCHER', x: 18, y: 17, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const park = createTestPark([launcher]);
  const navCache = ParkNav.buildNavCache(park, CATALOG);

  // High-energy dog should plan and complete 2 launches
  const energeticDog = makeDogVisitor('v_hi', 'Border Collie', 90, 'LARGE');
  energeticDog.activeRideStructureId = launcher.id;
  park.visitors.push(energeticDog);
  BallLauncherFetch.startFetchSession(park, energeticDog, launcher, navCache, CATALOG);
  assert.equal(energeticDog.fetchState.plannedThrows, 2, 'High-energy dog should plan 2 launches');

  const seenPhases = new Set();
  let sawCarriedAtMouth = false;
  let completedThrows = 0;
  const rng = makeSeededRng(3003);

  for (let tick = 0; tick < 1800 && energeticDog.fetchState; tick++) {
    seenPhases.add(energeticDog.fetchState.phase);
    const activeBall = park.activeFetchBalls.find((b) => b.dogId === energeticDog.id);
    if (activeBall && (activeBall.state === BALL_STATES.CARRIED || activeBall.state === BALL_STATES.CAUGHT_AIRBORNE)) {
      const distToDog = Math.hypot(activeBall.x - energeticDog.fx, activeBall.y - energeticDog.fy);
      assert.ok(distToDog < 0.65, `Carried ball must stay attached to dog snout (dist=${distToDog.toFixed(3)})`);
      sawCarriedAtMouth = true;
    }
    BallLauncherFetch.tickFetchSystem(park, 1 / 30, navCache, CATALOG, {
      rng,
      onFetchComplete: () => { completedThrows++; }
    });
  }

  assert.equal(completedThrows, 2, 'Energetic dog should complete both planned launches');
  assert.equal(energeticDog.fetchState, null, 'Fetch state must clean up completely after visit finishes');
  assert.equal(park.activeFetchBalls.length, 0, 'No orphaned balls should remain after completion');
  assert.ok(seenPhases.has(FETCH_PHASES.WAITING_NEAR_LAUNCHER), 'Must enter WAITING_NEAR_LAUNCHER');
  assert.ok(seenPhases.has(FETCH_PHASES.REACTING_TO_LAUNCH), 'Must enter REACTING_TO_LAUNCH');
  assert.ok(seenPhases.has(FETCH_PHASES.RETURNING_BALL), 'Must enter RETURNING_BALL');
  assert.ok(sawCarriedAtMouth, 'Ball must be visibly carried at dog mouth during return');

  // Low-energy dog should plan and complete 1 launch
  const tiredDog = makeDogVisitor('v_lo', 'French Bulldog', 38, 'SMALL');
  tiredDog.activeRideStructureId = launcher.id;
  park.visitors = [tiredDog];
  BallLauncherFetch.startFetchSession(park, tiredDog, launcher, navCache, CATALOG);
  assert.equal(tiredDog.fetchState.plannedThrows, 1, 'Low-energy dog should plan 1 launch');
  let lowThrows = 0;
  for (let tick = 0; tick < 1200 && tiredDog.fetchState; tick++) {
    BallLauncherFetch.tickFetchSystem(park, 1 / 30, navCache, CATALOG, {
      rng,
      onFetchComplete: () => { lowThrows++; }
    });
  }
  assert.equal(lowThrows, 1, 'Low-energy dog should complete exactly 1 launch');
  assert.equal(park.activeFetchBalls.length, 0, 'Ball cleaned up after low-energy fetch');
});

test('BL4: 150 completed fetch interactions verify ~30% airborne catch vs ~70% ground chase distribution + fallback safety', () => {
  const { ParkNav, IsoMath, BallLauncherFetch } = loadRuntime();
  const launcher = { id: 'bl_stat', type: 'BALL_LAUNCHER', x: 20, y: 17, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const park = createTestPark([launcher]);
  const navCache = ParkNav.buildNavCache(park, CATALOG);
  const rng = makeSeededRng(4042026);

  let completed = 0;
  let airborneCatches = 0;
  let groundChases = 0;
  const TARGET_RUNS = 150;

  for (let run = 0; run < TARGET_RUNS; run++) {
    const breed = CATALOG.BREEDS[run % CATALOG.BREEDS.length];
    // Use low energy so each run is a crisp 1-launch completed fetch interaction
    const dog = makeDogVisitor(`v_run_${run}`, breed, 40, run % 2 === 0 ? 'LARGE' : 'SMALL');
    dog.activeRideStructureId = launcher.id;
    park.visitors = [dog];
    // Clear launcher cooldown between independent runs
    BallLauncherFetch.ensureParkFetchRuntime(park);
    if (park._ballLauncherStates[launcher.id]) park._ballLauncherStates[launcher.id].cooldownTimer = 0;

    BallLauncherFetch.startFetchSession(park, dog, launcher, navCache, CATALOG, { rng });
    let runOutcome = null;
    for (let step = 0; step < 900 && dog.fetchState; step++) {
      BallLauncherFetch.tickFetchSystem(park, 1 / 30, navCache, CATALOG, {
        rng,
        onFetchComplete: (_v, _l, outcome) => {
          runOutcome = outcome;
        }
      });
    }
    assert.ok(runOutcome === 'AIRBORNE_CATCH' || runOutcome === 'GROUND_CHASE', `Run ${run} did not complete cleanly (outcome=${runOutcome})`);
    completed++;
    if (runOutcome === 'AIRBORNE_CATCH') airborneCatches++;
    else groundChases++;
    assert.equal(park.activeFetchBalls.length, 0, `Run ${run} left active ball behind`);
  }

  const catchRate = airborneCatches / completed;
  const chaseRate = groundChases / completed;
  console.log(`[BL4 Telemetry] Completed=${completed}, AirborneCatches=${airborneCatches} (${(catchRate * 100).toFixed(1)}%), GroundChases=${groundChases} (${(chaseRate * 100).toFixed(1)}%)`);
  assert.equal(completed, TARGET_RUNS, 'All 150 fetch interactions must complete');
  assert.ok(
    catchRate >= 0.25 && catchRate <= 0.35,
    `Airborne catch rate ${(catchRate * 100).toFixed(1)}% outside 25%-35% target band (catches=${airborneCatches}, chases=${groundChases})`
  );
  assert.ok(
    chaseRate >= 0.65 && chaseRate <= 0.75,
    `Ground chase rate ${(chaseRate * 100).toFixed(1)}% outside 65%-75% target band`
  );

  // Also test airborne catch fallback when an obstacle fence forces a long detour around to the landing tile
  const detourFences = {};
  for (let y = 13; y <= 21; y++) {
    detourFences[IsoMath.edgeKey(22, y, false)] = { x: 22, y, horizontal: false, tier: 1, isGate: false };
  }
  const detourLauncher = { id: 'bl_detour', type: 'BALL_LAUNCHER', x: 20, y: 17, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const detourPark = createTestPark([detourLauncher], detourFences);
  const detourNav = ParkNav.buildNavCache(detourPark, CATALOG);
  const slowDog = makeDogVisitor('v_slow_fb', 'French Bulldog', 40, 'SMALL');
  slowDog.activeRideStructureId = detourLauncher.id;
  detourPark.visitors = [slowDog];
  BallLauncherFetch.startFetchSession(detourPark, slowDog, detourLauncher, detourNav, CATALOG);
  // Force an airborne-catch roll against a tile across the long detour so the ball lands before dog arrives
  const ball = BallLauncherFetch.fireBallForDog(detourPark, slowDog, detourLauncher, detourNav, CATALOG, {
    rng: makeSeededRng(99),
    catchChance: 1.0
  });
  // Place target manually on a valid reachable tile requiring a 12-tile detour around the fence
  ball.targetX = 23.5;
  ball.targetY = 17.5;
  ball.targetTile = { x: 23, y: 17 };
  ball.flightDuration = 1.25;
  let fallbackCompletedOutcome = null;
  for (let step = 0; step < 900 && slowDog.fetchState; step++) {
    BallLauncherFetch.tickFetchSystem(detourPark, 1 / 30, detourNav, CATALOG, {
      onFetchComplete: (_v, _l, outcome) => { fallbackCompletedOutcome = outcome; }
    });
  }
  assert.equal(fallbackCompletedOutcome, 'GROUND_CHASE', 'Unreachable mid-air interception must cleanly fall back to ground chase and complete');
  assert.ok(detourPark._fetchMetrics.airborneFallbacks >= 1, 'Fallback metric should record airborne-to-ground fallback');
});

test('BL5: Dog personality & breed variation preserves balanced zero-sum catch rate while varying speed & reaction', () => {
  const { BallLauncherFetch } = loadRuntime();
  const ath = BallLauncherFetch.getDogTemperament({ breed: 'Border Collie' });
  const eager = BallLauncherFetch.getDogTemperament({ breed: 'Golden Retriever' });
  const playful = BallLauncherFetch.getDogTemperament({ breed: 'Pembroke Corgi' });
  const chill = BallLauncherFetch.getDogTemperament({ breed: 'French Bulldog' });

  assert.ok(ath.reactionDelay < eager.reactionDelay && eager.reactionDelay < chill.reactionDelay, 'Athletic dogs should react faster than chill dogs');
  assert.ok(ath.chaseSpeedMult > eager.chaseSpeedMult && eager.chaseSpeedMult > chill.chaseSpeedMult, 'Athletic dogs should chase faster than chill dogs');
  assert.ok(ath.catchMod > chill.catchMod, 'Athletic dogs should have a modest positive catch modifier');

  // Verify aggregate breed catchMod average across all 12 catalog breeds is exactly 0.0
  const sumMod = CATALOG.BREEDS.reduce((acc, b) => acc + BallLauncherFetch.getDogTemperament({ breed: b }).catchMod, 0);
  assert.ok(Math.abs(sumMod) < 1e-9, `Breed catch modifiers must be zero-sum balanced (sum=${sumMod})`);
});

test('BL6: Multi-launcher isolation prevents ball stealing, duplicate balls, and premature rapid firing', () => {
  const { ParkNav, BallLauncherFetch } = loadRuntime();
  const l1 = { id: 'bl_a', type: 'BALL_LAUNCHER', x: 15, y: 15, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const l2 = { id: 'bl_b', type: 'BALL_LAUNCHER', x: 22, y: 15, rotation: 1, tier: 1, condition: 100, isBroken: false };
  const l3 = { id: 'bl_c', type: 'BALL_LAUNCHER', x: 29, y: 18, rotation: 2, tier: 1, condition: 100, isBroken: false };
  const park = createTestPark([l1, l2, l3]);
  const navCache = ParkNav.buildNavCache(park, CATALOG);

  const d1 = makeDogVisitor('dog_a', 'Border Collie', 42, 'LARGE');
  const d2 = makeDogVisitor('dog_b', 'Golden Retriever', 42, 'LARGE');
  const d3 = makeDogVisitor('dog_c', 'Pembroke Corgi', 42, 'SMALL');
  d1.activeRideStructureId = l1.id;
  d2.activeRideStructureId = l2.id;
  d3.activeRideStructureId = l3.id;
  park.visitors.push(d1, d2, d3);

  BallLauncherFetch.startFetchSession(park, d1, l1, navCache, CATALOG);
  BallLauncherFetch.startFetchSession(park, d2, l2, navCache, CATALOG);
  BallLauncherFetch.startFetchSession(park, d3, l3, navCache, CATALOG);

  const completedByDog = new Set();
  const rng = makeSeededRng(6006);
  let sawThreeSimultaneousBalls = false;

  for (let step = 0; step < 1800 && park.visitors.some((v) => v.fetchState); step++) {
    BallLauncherFetch.tickFetchSystem(park, 1 / 30, navCache, CATALOG, {
      rng,
      onFetchComplete: (v) => completedByDog.add(v.id)
    });
    // Check strict isolation: at most 1 ball per launcher, and every dog's ballId matches its own launcher & dogId
    const ballsPerLauncher = new Map();
    for (const b of park.activeFetchBalls) {
      ballsPerLauncher.set(b.launcherId, (ballsPerLauncher.get(b.launcherId) || 0) + 1);
      assert.ok(ballsPerLauncher.get(b.launcherId) <= 1, `Launcher ${b.launcherId} fired duplicate balls!`);
      const owner = park.visitors.find((v) => v.id === b.dogId);
      assert.ok(owner && owner.fetchState && owner.fetchState.launcherId === b.launcherId, 'Ball must stay strictly bound to its dog & launcher');
      assert.equal(owner.fetchState.ballId, b.id, 'Dog must never track another dog ball');
    }
    if (park.activeFetchBalls.length === 3) sawThreeSimultaneousBalls = true;

    // Attempting to force a second fire on a busy launcher must be rejected
    if (park.activeFetchBalls.some((b) => b.launcherId === l1.id)) {
      const dup = BallLauncherFetch.fireBallForDog(park, d1, l1, navCache, CATALOG, { rng });
      assert.equal(dup, null, 'Busy launcher must reject premature rapid re-fire');
    }
  }

  assert.ok(sawThreeSimultaneousBalls, 'All 3 launchers should operate independently at the same time');
  assert.equal(completedByDog.size, 3, 'All 3 dogs must complete their independent fetch rounds');
  assert.equal(park.activeFetchBalls.length, 0, 'All balls cleaned up after multi-launcher completion');
});

test('BL7: Delta-time consistency across 1x, 2x, and 3x simulation speeds', () => {
  const { ParkNav, BallLauncherFetch } = loadRuntime();
  for (const speedMult of [1, 2, 3]) {
    const launcher = { id: `bl_spd_${speedMult}`, type: 'BALL_LAUNCHER', x: 20, y: 17, rotation: 0, tier: 1, condition: 100, isBroken: false };
    const park = createTestPark([launcher]);
    const navCache = ParkNav.buildNavCache(park, CATALOG);
    const dog = makeDogVisitor(`v_spd_${speedMult}`, 'Labrador', 40, 'LARGE');
    dog.activeRideStructureId = launcher.id;
    park.visitors.push(dog);

    const rng = makeSeededRng(7007);
    BallLauncherFetch.startFetchSession(park, dog, launcher, navCache, CATALOG, { rng });
    let finished = false;
    const dt = (1 / 60) * speedMult;
    let simElapsed = 0;
    for (let step = 0; step < 1500 && dog.fetchState; step++) {
      simElapsed += dt;
      BallLauncherFetch.tickFetchSystem(park, dt, navCache, CATALOG, {
        rng,
        onFetchComplete: () => { finished = true; }
      });
    }
    assert.ok(finished, `Fetch must complete cleanly at ${speedMult}x simulation speed`);
    assert.ok(simElapsed > 2.0 && simElapsed < 14.0, `Simulated duration ${simElapsed.toFixed(2)}s should be consistent at ${speedMult}x`);
    assert.equal(park.activeFetchBalls.length, 0, `No orphaned balls at ${speedMult}x speed`);
  }
});

test('BL8: Cancel on demolish/move/rotate and Save/Reload compatibility preserve park data cleanly', () => {
  const { ParkNav, SaveCore, BallLauncherFetch } = loadRuntime();
  const launcher = { id: 'bl_save', type: 'BALL_LAUNCHER', x: 18, y: 17, rotation: 0, tier: 1, condition: 100, isBroken: false };
  const park = createTestPark([launcher]);
  const navCache = ParkNav.buildNavCache(park, CATALOG);
  const dog = makeDogVisitor('v_save', 'Golden Retriever', 85, 'LARGE');
  dog.activeRideStructureId = launcher.id;
  park.visitors.push(dog);

  const rng = makeSeededRng(8008);
  BallLauncherFetch.startFetchSession(park, dog, launcher, navCache, CATALOG, { rng });
  // Advance until ball is actively in flight
  for (let i = 0; i < 40 && park.activeFetchBalls.length === 0; i++) {
    BallLauncherFetch.tickFetchSystem(park, 1 / 30, navCache, CATALOG, { rng });
  }
  assert.equal(park.activeFetchBalls.length, 1, 'Ball should be actively in flight before save');

  // Test Save -> Load round-trip mid-fetch
  const rawState = {
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    cash: 2500,
    dayNumber: 4,
    parks: { NEIGHBORHOOD_MEADOW: park }
  };
  const envelope = SaveCore.createCanonicalEnvelope(rawState, 5);
  assert.equal(envelope.schemaVersion, 2, 'Save schemaVersion must remain unchanged at 2');
  const loaded = SaveCore.validateAndMigrateSavePayload(JSON.stringify(envelope));
  assert.ok(loaded.ok, 'Saved state with active fetch must load cleanly');
  const loadedPark = loaded.envelope.data.parks.NEIGHBORHOOD_MEADOW;
  const loadedDog = loadedPark.visitors.find((v) => v.id === 'v_save');
  assert.ok(loadedDog, 'Visitor must survive save/reload');
  assert.equal(loadedDog.fetchState, undefined, 'Transient fetchState must not persist in save');
  assert.equal(loadedDog.activity, 'ROAMING', 'Dog saved mid-fetch must safely reset to ROAMING on load');
  assert.equal(loadedDog.activeRideStructureId, null, 'activeRideStructureId must clear safely on reload');

  // Test cancelFetchForStructure (demolish / move / rotate cleanup)
  BallLauncherFetch.cancelFetchForStructure(park, launcher.id, navCache);
  assert.equal(park.activeFetchBalls.length, 0, 'Canceling launcher must immediately clean up active balls');
  assert.equal(dog.fetchState, null, 'Canceling launcher must clear dog fetchState');
  assert.equal(dog.activity, 'ROAMING', 'Dog must cleanly resume ROAMING after launcher cancel');
});

test('BL9: HTML, Service Workers, and 3D/2D Renderers wire BallLauncherFetch cleanly', () => {
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');
  const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
  const rootSw = fs.readFileSync('sw.js', 'utf8');
  const render3d = fs.readFileSync('docs/render3d.js', 'utf8');
  const render2d = fs.readFileSync('docs/render.js', 'utf8');

  assert.ok(docsHtml.includes('<script src="./ball_launcher_fetch.js"></script>'), 'docs/index.html must load ball_launcher_fetch.js');
  assert.ok(rootHtml.includes('<script src="./docs/ball_launcher_fetch.js"></script>'), 'index.html must load docs/ball_launcher_fetch.js');
  assert.ok(docsSw.includes("'./ball_launcher_fetch.js'"), 'docs/sw.js must precache ball_launcher_fetch.js');
  assert.ok(rootSw.includes("'./docs/ball_launcher_fetch.js'"), 'sw.js must precache docs/ball_launcher_fetch.js');
  const vDocs = docsSw.match(/barkitect-pwa-v(\d+)/);
  const vRoot = rootSw.match(/barkitect-pwa-v(\d+)/);
  assert.ok(vDocs && vRoot && vDocs[1] === vRoot[1], 'Both service workers must share identical cache version');

  assert.ok(render3d.includes('park.activeFetchBalls'), 'render3d.js must render authoritative park.activeFetchBalls');
  assert.ok(render3d.includes('B.BallLauncherFetch.getLauncherState'), 'render3d.js must aim barrel from authoritative launcher state');
  assert.ok(!render3d.includes('rotLocal(0.30 + bp * 0.64, 0)'), 'render3d.js must remove legacy 0.64-tile fake ball loop');
  assert.ok(render2d.includes('drawFetchBall2D'), 'render.js must render authoritative 2D fetch balls, trail, shadow, and landing ring');
  assert.ok(render2d.includes('park.activeFetchBalls'), 'render.js must read authoritative park.activeFetchBalls');
});
