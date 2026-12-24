import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

const docsHtml = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const docsSw = fs.readFileSync(path.join(DOCS_DIR, 'sw.js'), 'utf8');
const rootSw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const lifecycleSrc = fs.readFileSync(path.join(DOCS_DIR, 'attraction_lifecycle.js'), 'utf8');
const saveSrc = fs.readFileSync(path.join(DOCS_DIR, 'save_system.js'), 'utf8');

const LOAD_SCRIPTS = [
  'nav.js',
  'save_system.js',
  'staff_system.js',
  'attraction_lifecycle.js',
  'rotation_controller.js',
  'render.js',
  'ball_launcher_fetch.js',
  'barkedore.js',
  'loading_screen.js',
  'game.js'
].filter((file) => fs.existsSync(path.join(DOCS_DIR, file)));

function createStandaloneSandbox({ includeLifecycle = true } = {}) {
  const sandbox = { window: {}, globalThis: null, console, Date, Math, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Error, TypeError, Buffer };
  sandbox.globalThis = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(saveSrc, sandbox, { filename: 'docs/save_system.js' });
  if (includeLifecycle) {
    vm.runInContext(lifecycleSrc, sandbox, { filename: 'docs/attraction_lifecycle.js' });
  }
  return sandbox.window.Barkitect;
}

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
        `  B.__s8aHooks = {
    getState: () => state,
    CATALOG,
    ENFORCEMENT,
    CLEANER_REPAIR_THRESHOLD,
    activePark: () => activePark(),
    setTool: (t) => setTool(t),
    tapTile: (tx, ty) => {
      const p = activePark();
      const pt = IsoMath.worldToScreen(tx + 0.5, ty + 0.5, 0, p.camera, 1280, 720);
      handleCanvasTap(pt.x, pt.y, 1280, 720);
    },
    normalizeLoadedState: (loaded) => normalizeLoadedState(loaded),
    onNewDay: (park, opts) => onNewDay(park, opts),
    simulateTick: (dt) => simulateTick(dt),
    enterStructureNow: (v, s, park, opts) => enterStructureNow(v, s, park, opts),
    structureNeedsRepair: (s) => structureNeedsRepair(s),
    countActiveUsers: (park, structId) => countActiveUsers(park, structId),
    releaseQueueForStructure: (park, structId, reason, opts) => releaseQueueForStructure(park, structId, reason, opts),
    rebuildNavCache: () => rebuildNav(),
    getNavCache: () => navCache,
    recordStaffJobCompletion: (park, st, jobType, opts) => recordStaffJobCompletion(park, st, jobType, opts),
    saveState: (silent, opts) => saveState(silent, opts)
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));

  const hooks = window.Barkitect.__s8aHooks;
  assert.ok(hooks, 'Stage 8A game hooks must mount cleanly');
  return {
    dom,
    window,
    document,
    B: window.Barkitect,
    AL: window.Barkitect.AttractionLifecycle,
    SaveCore: window.Barkitect.SaveCore,
    hooks,
    state: hooks.getState(),
    park: hooks.activePark(),
    cleanup() {
      dom.window.close();
    }
  };
}

function makeBaseMeadowPark(structures = [], extras = {}) {
  return Object.assign({
    parkId: 'NEIGHBORHOOD_MEADOW',
    unlocked: true,
    admissionFee: 8,
    rating: 3.5,
    entranceTile: { x: 17, y: 23, rotation: 0, width: 1 },
    ownedPlots: [{ px: 1, py: 1 }],
    pathTiles: { '17,22': 1, '17,21': 1 },
    fences: {},
    paddocks: [],
    structures,
    staff: [],
    visitors: [],
    guestProfiles: [],
    bannedGuests: [],
    litter: [],
    socialFeed: [],
    staffFeedbackLog: [],
    payrollLog: [],
    history: [],
    weather: 'SUNNY',
    forecast: ['SUNNY', 'CLOUDY', 'BREEZY']
  }, extras);
}

test('S8A-01: Eligibility covers all 8 attractions and 3 staffed concessions, and excludes all passive amenities', () => {
  const env = createGameEnv();
  try {
    const { AL, hooks } = env;
    const { CATALOG } = hooks;

    const expectedAttractions = [
      'AGILITY_RAMP',
      'WEAVE_POLES',
      'BALL_LAUNCHER',
      'SPLASH_PAD',
      'PUPPY_SLIDE',
      'BARK_CAROUSEL',
      'SPLASH_FLUME',
      'PAW_COASTER'
    ];
    const expectedConcessions = ['TREAT_STAND', 'COFFEE_CART', 'DOG_WASH'];
    const expectedExcluded = ['WATER_BOWL', 'BENCH', 'WASTE_STATION'];

    assert.deepEqual([...AL.ATTRACTION_TYPES], expectedAttractions);
    assert.deepEqual([...AL.STAFFED_CONCESSION_TYPES], expectedConcessions);
    assert.equal(AL.ELIGIBLE_STRUCTURE_TYPES.length, 11);
    assert.deepEqual([...AL.EXCLUDED_AMENITY_TYPES], expectedExcluded);

    // Every single catalog structure must agree between catalog-backed lookup and standalone type lookup
    const catalogTypes = Object.keys(CATALOG.STRUCTURES);
    assert.equal(catalogTypes.length, 14, 'Catalog must contain 14 total structures');

    for (const type of [...expectedAttractions, ...expectedConcessions]) {
      const def = CATALOG.STRUCTURES[type];
      assert.ok(def, `Catalog missing ${type}`);
      assert.equal(AL.isEligibleStructure(type, CATALOG), true, `${type} must be eligible with CATALOG`);
      assert.equal(AL.isEligibleStructure({ type }, CATALOG), true, `{ type: ${type} } must be eligible with CATALOG`);
      assert.equal(AL.isEligibleStructure(def), true, `def for ${type} must be eligible directly`);
      assert.equal(AL.isEligibleStructure(type), true, `${type} must be eligible standalone`);
    }

    for (const type of expectedExcluded) {
      const def = CATALOG.STRUCTURES[type];
      assert.ok(def, `Catalog missing passive amenity ${type}`);
      assert.equal(def.cat, 'amenities');
      assert.equal(def.isConcession, false);
      assert.equal(AL.isEligibleStructure(type, CATALOG), false, `Passive amenity ${type} must be excluded with CATALOG`);
      assert.equal(AL.isEligibleStructure({ type }, CATALOG), false, `Passive amenity object ${type} must be excluded`);
      assert.equal(AL.isEligibleStructure(def), false, `Passive amenity def ${type} must be excluded`);
      assert.equal(AL.isEligibleStructure(type), false, `Passive amenity ${type} must be excluded standalone`);
    }

    assert.equal(AL.isEligibleStructure(null, CATALOG), false);
    assert.equal(AL.isEligibleStructure(undefined, CATALOG), false);
    assert.equal(AL.isEligibleStructure('UNKNOWN_BUILDING', CATALOG), false);
    assert.equal(AL.isEligibleStructure({}, CATALOG), false);
  } finally {
    env.cleanup();
  }
});

test('S8A-02: Age-band boundaries (14/15, 34/35, 59/60, 89/90) and chronological/effective age helpers are deterministic', () => {
  const B = createStandaloneSandbox({ includeLifecycle: true });
  const AL = B.AttractionLifecycle;

  const boundaryCases = [
    [-5, 'NEW', 'New'],
    [0, 'NEW', 'New'],
    [14, 'NEW', 'New'],
    [15, 'ESTABLISHED', 'Established'],
    [34, 'ESTABLISHED', 'Established'],
    [35, 'AGEING', 'Ageing'],
    [59, 'AGEING', 'Ageing'],
    [60, 'OLD', 'Old'],
    [89, 'OLD', 'Old'],
    [90, 'VERY_OLD', 'Very Old'],
    [180, 'VERY_OLD', 'Very Old'],
    [NaN, 'NEW', 'New'],
    [null, 'NEW', 'New']
  ];

  for (const [days, expectedId, expectedLabel] of boundaryCases) {
    const band = AL.getAgeBand(days);
    assert.equal(band.id, expectedId, `Age ${days} should map to band ${expectedId}`);
    assert.equal(band.label, expectedLabel, `Age ${days} should have label "${expectedLabel}"`);
  }

  // Chronological vs effective age separation
  const refurbishedSlide = {
    type: 'PUPPY_SLIDE',
    builtDay: 10,
    ageUnknown: false,
    effectiveAgeOriginDay: 70,
    refurbishmentCount: 1,
    lastRefurbishedDay: 70,
    refurbishment: null
  };
  assert.equal(AL.getChronologicalAgeDays(refurbishedSlide, 85), 75);
  assert.equal(AL.getEffectiveAgeDays(refurbishedSlide, 85), 15);
  assert.equal(AL.getAgeBand(AL.getEffectiveAgeDays(refurbishedSlide, 85)).id, 'ESTABLISHED');

  // Legacy unknown chronological age with safe effective baseline
  const legacyStand = {
    type: 'TREAT_STAND',
    builtDay: null,
    ageUnknown: true,
    effectiveAgeOriginDay: 40,
    refurbishmentCount: 0,
    lastRefurbishedDay: null,
    refurbishment: null
  };
  assert.equal(AL.getChronologicalAgeDays(legacyStand, 40), null);
  assert.equal(AL.getEffectiveAgeDays(legacyStand, 40), 0);
  assert.equal(AL.getChronologicalAgeDays(legacyStand, 100), null);
  assert.equal(AL.getEffectiveAgeDays(legacyStand, 100), 60);
  assert.equal(AL.getAgeBand(AL.getEffectiveAgeDays(legacyStand, 100)).id, 'OLD');

  // Passive amenity safely returns null/0 and summary eligible: false
  const bench = { type: 'BENCH' };
  assert.equal(AL.getChronologicalAgeDays(bench, 50), null);
  assert.equal(AL.getEffectiveAgeDays(bench, 50), 0);
  assert.equal(AL.getLifecycleSummary(bench, 50).eligible, false);
});

test('S8A-03: New construction initializes lifecycle fields for eligible attractions & concessions while leaving passive amenities untouched', () => {
  const env = createGameEnv();
  try {
    const { hooks, state, park, AL } = env;
    state.tutorialStep = 12;
    state.tutorialIntroConfirmed = true;
    state.cash = 10000;
    state.dayNumber = 27;
    park.rating = 5.0;

    // 1. Build an attraction (PUPPY_SLIDE) on Day 27
    hooks.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
    hooks.tapTile(13, 13);
    const slide = park.structures.find((s) => s.type === 'PUPPY_SLIDE');
    assert.ok(slide, 'PUPPY_SLIDE should be constructed');
    assert.equal(slide.builtDay, 27);
    assert.equal(slide.ageUnknown, false);
    assert.equal(slide.effectiveAgeOriginDay, 27);
    assert.equal(slide.refurbishmentCount, 0);
    assert.equal(slide.lastRefurbishedDay, null);
    assert.equal(slide.refurbishment, null);
    assert.equal(AL.getChronologicalAgeDays(slide, 27, hooks.CATALOG), 0);
    assert.equal(AL.getEffectiveAgeDays(slide, 27, hooks.CATALOG), 0);
    assert.equal(AL.getAgeBand(AL.getEffectiveAgeDays(slide, 27, hooks.CATALOG)).id, 'NEW');

    // 2. Build a staffed concession (TREAT_STAND) on Day 27
    hooks.setTool({ kind: 'structure', type: 'TREAT_STAND' });
    hooks.tapTile(18, 13);
    const stand = park.structures.find((s) => s.type === 'TREAT_STAND');
    assert.ok(stand, 'TREAT_STAND should be constructed');
    assert.equal(stand.builtDay, 27);
    assert.equal(stand.ageUnknown, false);
    assert.equal(stand.effectiveAgeOriginDay, 27);
    assert.equal(stand.refurbishmentCount, 0);
    assert.equal(stand.lastRefurbishedDay, null);
    assert.equal(stand.refurbishment, null);

    // 3. Build all 3 passive amenities — none should gain lifecycle fields
    const amenityPlacements = [
      ['WATER_BOWL', 20, 13],
      ['BENCH', 21, 13],
      ['WASTE_STATION', 22, 13]
    ];
    for (const [type, tx, ty] of amenityPlacements) {
      hooks.setTool({ kind: 'structure', type });
      hooks.tapTile(tx, ty);
      const item = park.structures.find((s) => s.type === type);
      assert.ok(item, `${type} should be constructed`);
      assert.equal('builtDay' in item, false, `${type} must not have builtDay`);
      assert.equal('ageUnknown' in item, false, `${type} must not have ageUnknown`);
      assert.equal('effectiveAgeOriginDay' in item, false, `${type} must not have effectiveAgeOriginDay`);
      assert.equal('refurbishmentCount' in item, false, `${type} must not have refurbishmentCount`);
      assert.equal('lastRefurbishedDay' in item, false, `${type} must not have lastRefurbishedDay`);
      assert.equal('refurbishment' in item, false, `${type} must not have refurbishment`);
    }
  } finally {
    env.cleanup();
  }
});

test('S8A-04: Legacy v1, pre-Stage-8 v2, and legacy Android saves migrate with unknown chronological age, zero retroactive effective age, and full data preservation', () => {
  const B = createStandaloneSandbox({ includeLifecycle: true });
  const { SaveCore, AttractionLifecycle: AL } = B;

  // 1. Pre-Stage-8 v2 envelope on Day 45 (no lifecycle fields on structures)
  const preStage8V2 = {
    format: 'barkitect-tycoon-save',
    schemaVersion: 2,
    saveSeq: 12,
    savedAt: '2026-01-15T12:00:00.000Z',
    data: {
      cash: 4321,
      dayNumber: 45,
      dayProgress: 0.4,
      simSpeed: 1,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      tutorialStep: 12,
      tutorialV2: true,
      tutorialIntroConfirmed: true,
      aframeFootprintVersion: 2,
      waitingAreaVersion: 1,
      parks: {
        NEIGHBORHOOD_MEADOW: makeBaseMeadowPark([
          {
            id: 'st_legacy_slide',
            type: 'PUPPY_SLIDE',
            x: 13,
            y: 13,
            rotation: 1,
            tier: 3,
            waitingTier: 2,
            condition: 74,
            isBroken: false,
            price: 11,
            assignedAttendantId: 'emp_att_1',
            usesToday: 6,
            revToday: 66,
            totalUses: 215,
            totalRevenue: 2365
          },
          {
            id: 'st_legacy_coffee',
            type: 'COFFEE_CART',
            x: 19,
            y: 14,
            rotation: 0,
            tier: 2,
            condition: 82,
            isBroken: false,
            price: 9,
            assignedAttendantId: null,
            usesToday: 4,
            revToday: 36,
            totalUses: 98,
            totalRevenue: 882
          },
          {
            id: 'st_legacy_bowl',
            type: 'WATER_BOWL',
            x: 16,
            y: 20,
            rotation: 0,
            tier: 2,
            condition: 91,
            isBroken: false,
            price: 0,
            totalUses: 140,
            totalRevenue: 0
          }
        ], {
          staff: [{ id: 'emp_att_1', name: 'Amina', role: 'ATTENDANT', level: 2, duty: 'FLOATING', morale: 86, assignedStructureId: 'st_legacy_slide', hiredDay: 10, hiredDayUncertain: false }],
          visitors: [{ id: 'vis_1', profileId: 'gp_1', dogName: 'Astro', ownerName: 'Amara', activity: 'ROAMING', happiness: 88, wallet: 45 }]
        })
      }
    }
  };

  const v2Res = SaveCore.validateAndMigrateSavePayload(preStage8V2);
  assert.equal(v2Res.ok, true, v2Res.error);
  assert.equal(v2Res.envelope.schemaVersion, 2, 'Schema version must remain 2');

  const meadowV2 = v2Res.stateData.parks.NEIGHBORHOOD_MEADOW;
  const legSlide = meadowV2.structures.find((s) => s.id === 'st_legacy_slide');
  const legCoffee = meadowV2.structures.find((s) => s.id === 'st_legacy_coffee');
  const legBowl = meadowV2.structures.find((s) => s.id === 'st_legacy_bowl');

  // Legacy eligible structures get unknown chronological age & safe Day-45 baseline (0 effective age)
  for (const s of [legSlide, legCoffee]) {
    assert.equal(s.builtDay, null);
    assert.equal(s.ageUnknown, true);
    assert.equal(s.effectiveAgeOriginDay, 45);
    assert.equal(s.refurbishmentCount, 0);
    assert.equal(s.lastRefurbishedDay, null);
    assert.equal(s.refurbishment, null);
    assert.equal(AL.getChronologicalAgeDays(s, 45), null);
    assert.equal(AL.getEffectiveAgeDays(s, 45), 0);
  }
  // Existing gameplay fields preserved completely
  assert.equal(legSlide.condition, 74);
  assert.equal(legSlide.totalUses, 215);
  assert.equal(legSlide.totalRevenue, 2365);
  assert.equal(legSlide.assignedAttendantId, 'emp_att_1');
  assert.equal(legSlide.tier, 3);
  assert.equal(legSlide.waitingTier, 2);
  assert.equal(meadowV2.staff[0].assignedStructureId, 'st_legacy_slide');
  assert.equal(meadowV2.visitors[0].happiness, 88);
  assert.equal(v2Res.stateData.cash, 4321);

  // Passive amenity preserved without lifecycle fields
  assert.equal(legBowl.condition, 91);
  assert.equal(legBowl.totalUses, 140);
  assert.equal('builtDay' in legBowl, false);
  assert.equal('ageUnknown' in legBowl, false);

  // Reloading the already-migrated legacy structure on Day 62 keeps effectiveAgeOriginDay = 45 (ages forward cleanly)
  const laterState = structuredClone(v2Res.stateData);
  laterState.dayNumber = 62;
  const laterEnv = SaveCore.createCanonicalEnvelope(laterState, 13);
  const laterRes = SaveCore.validateAndMigrateSavePayload(laterEnv);
  assert.equal(laterRes.ok, true);
  const reloadedSlide = laterRes.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'st_legacy_slide');
  assert.equal(reloadedSlide.builtDay, null);
  assert.equal(reloadedSlide.ageUnknown, true);
  assert.equal(reloadedSlide.effectiveAgeOriginDay, 45);
  assert.equal(AL.getEffectiveAgeDays(reloadedSlide, 62), 17);
  assert.equal(AL.getAgeBand(AL.getEffectiveAgeDays(reloadedSlide, 62)).id, 'ESTABLISHED');

  // 2. Schema v1 flat unified save on Day 30
  const v1Flat = {
    cash: 1500,
    dayNumber: 30,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    parks: {
      NEIGHBORHOOD_MEADOW: makeBaseMeadowPark([
        { id: 'st_v1_ramp', type: 'AGILITY_RAMP', x: 14, y: 14, rotation: 0, tier: 2, condition: 68, totalUses: 77, totalRevenue: 0 },
        { id: 'st_v1_bench', type: 'BENCH', x: 18, y: 18, rotation: 0, tier: 1, condition: 100 }
      ])
    }
  };
  const v1Res = SaveCore.validateAndMigrateSavePayload(v1Flat);
  assert.equal(v1Res.ok, true, v1Res.error);
  assert.equal(v1Res.migratedFrom, 'v1-unified');
  assert.equal(v1Res.envelope.schemaVersion, 2);
  const v1Ramp = v1Res.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'st_v1_ramp');
  const v1Bench = v1Res.stateData.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'st_v1_bench');
  assert.equal(v1Ramp.builtDay, null);
  assert.equal(v1Ramp.ageUnknown, true);
  assert.equal(v1Ramp.effectiveAgeOriginDay, 30);
  assert.equal(v1Ramp.condition, 68);
  assert.equal(v1Ramp.totalUses, 77);
  assert.equal('builtDay' in v1Bench, false);

  // 3. Legacy Android array save on Day 52
  const legacyAndroid = {
    cash: 2800,
    dayNumber: 52,
    activeParkId: 'meadow',
    parks: [
      {
        parkId: 'meadow',
        unlocked: true,
        rating: 3.2,
        ownedPlots: [{ px: 1, py: 1 }],
        structures: [
          { id: 'and_1', type: 'puppy_slide', x: 14, y: 14, rot: 0, tier: 2, cond: 83, price: 9, uses: 112, rev: 1008 },
          { id: 'and_2', type: 'dog_wash', x: 20, y: 15, rot: 0, tier: 1, cond: 95, price: 14, uses: 33, rev: 462 },
          { id: 'and_3', type: 'waste_station', x: 16, y: 20, rot: 0, tier: 1, cond: 100 }
        ]
      }
    ]
  };
  const andRes = SaveCore.validateAndMigrateSavePayload(legacyAndroid);
  assert.equal(andRes.ok, true, andRes.error);
  assert.equal(andRes.migratedFrom, 'legacy-android');
  assert.equal(andRes.envelope.schemaVersion, 2);
  const andStructs = andRes.stateData.parks.NEIGHBORHOOD_MEADOW.structures;
  const andSlide = andStructs.find((s) => s.id === 'and_1');
  const andWash = andStructs.find((s) => s.id === 'and_2');
  const andWaste = andStructs.find((s) => s.id === 'and_3');
  assert.equal(andSlide.builtDay, null);
  assert.equal(andSlide.ageUnknown, true);
  assert.equal(andSlide.effectiveAgeOriginDay, 52);
  assert.equal(andSlide.condition, 83);
  assert.equal(andSlide.totalUses, 112);
  assert.equal(andSlide.totalRevenue, 1008);
  assert.equal(andWash.builtDay, null);
  assert.equal(andWash.ageUnknown, true);
  assert.equal(andWash.effectiveAgeOriginDay, 52);
  assert.equal('builtDay' in andWaste, false);
});

test('S8A-05: Schema stays at v2, valid lifecycle & future Phase 8C refurbishment records round-trip cleanly with or without AttractionLifecycle loaded', () => {
  for (const includeLifecycle of [true, false]) {
    const B = createStandaloneSandbox({ includeLifecycle });
    const { SaveCore } = B;
    assert.equal(SaveCore.SCHEMA_VERSION, 2);
    assert.equal(SaveCore.MAX_SUPPORTED_SCHEMA_VERSION, 2);

    const stateObj = {
      cash: 6000,
      dayNumber: 42,
      dayProgress: 0.5,
      simSpeed: 1,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      tutorialStep: 12,
      tutorialV2: true,
      tutorialIntroConfirmed: true,
      parks: {
        NEIGHBORHOOD_MEADOW: makeBaseMeadowPark([
          {
            id: 'st_known',
            type: 'BARK_CAROUSEL',
            x: 13,
            y: 13,
            rotation: 0,
            tier: 2,
            condition: 88,
            totalUses: 190,
            totalRevenue: 1710,
            builtDay: 12,
            ageUnknown: false,
            effectiveAgeOriginDay: 38,
            refurbishmentCount: 1,
            lastRefurbishedDay: 38,
            refurbishment: null
          },
          {
            id: 'st_active_refurb',
            type: 'PAW_COASTER',
            x: 18,
            y: 14,
            rotation: 0,
            tier: 3,
            condition: 60,
            totalUses: 310,
            totalRevenue: 3720,
            builtDay: 5,
            ageUnknown: false,
            effectiveAgeOriginDay: 5,
            refurbishmentCount: 0,
            lastRefurbishedDay: null,
            refurbishment: {
              startedDay: 41,
              durationDays: 3,
              completionDay: 44,
              costPaid: 460,
              effectiveAgeAtStart: 36
            }
          },
          {
            id: 'st_bench_rogue',
            type: 'BENCH',
            x: 16,
            y: 21,
            rotation: 0,
            tier: 1,
            condition: 100,
            builtDay: 3,
            refurbishment: { startedDay: 41, durationDays: 2, completionDay: 43, costPaid: 60 }
          }
        ])
      }
    };

    const env = SaveCore.createCanonicalEnvelope(stateObj, 7);
    assert.equal(env.schemaVersion, 2);
    const res = SaveCore.validateAndMigrateSavePayload(JSON.stringify(env));
    assert.equal(res.ok, true, `Round-trip failed (includeLifecycle=${includeLifecycle}): ${res.error}`);

    const structs = res.stateData.parks.NEIGHBORHOOD_MEADOW.structures;
    const known = structs.find((s) => s.id === 'st_known');
    assert.equal(known.builtDay, 12);
    assert.equal(known.ageUnknown, false);
    assert.equal(known.effectiveAgeOriginDay, 38);
    assert.equal(known.refurbishmentCount, 1);
    assert.equal(known.lastRefurbishedDay, 38);
    assert.equal(known.refurbishment, null);

    const active = structs.find((s) => s.id === 'st_active_refurb');
    assert.deepEqual(JSON.parse(JSON.stringify(active.refurbishment)), {
      startedDay: 41,
      durationDays: 3,
      completionDay: 44,
      costPaid: 460,
      effectiveAgeAtStart: 36
    });

    const bench = structs.find((s) => s.id === 'st_bench_rogue');
    assert.equal('builtDay' in bench, false, 'Passive amenity must strip rogue builtDay on save sanitization');
    assert.equal('refurbishment' in bench, false, 'Passive amenity must strip rogue refurbishment on save sanitization');
  }
});

test('S8A-06: Malformed, impossible, future-started, pre-construction, or overlapping-history refurbishment records are cleared to null without triggering completion', () => {
  const badRefurbs = [
    ['string', 'active'],
    ['array', [40, 2, 42]],
    ['empty-object', {}],
    ['future-start', { startedDay: 55, durationDays: 2, completionDay: 57, costPaid: 120 }],
    ['pre-construction-start', { startedDay: 15, durationDays: 2, completionDay: 17, costPaid: 120 }],
    ['zero-duration', { startedDay: 50, durationDays: 0, completionDay: 50, costPaid: 120 }],
    ['excessive-duration', { startedDay: 50, durationDays: 9, completionDay: 59, costPaid: 120 }],
    ['mismatched-completion', { startedDay: 49, durationDays: 2, completionDay: 55, costPaid: 120 }],
    ['inverted-completion', { startedDay: 49, durationDays: 2, completionDay: 45, costPaid: 120 }],
    ['negative-cost', { startedDay: 49, durationDays: 3, completionDay: 52, costPaid: -50 }],
    ['nan-cost', { startedDay: 49, durationDays: 3, completionDay: 52, costPaid: Number.NaN }],
    ['negative-eff-age', { startedDay: 49, durationDays: 3, completionDay: 52, costPaid: 120, effectiveAgeAtStart: -4 }],
    ['float-days', { startedDay: 49.5, durationDays: 2, completionDay: 51.5, costPaid: 120 }]
  ];

  for (const includeLifecycle of [true, false]) {
    const B = createStandaloneSandbox({ includeLifecycle });
    const { SaveCore } = B;
    const structures = badRefurbs.map(([name, bad], idx) => ({
      id: `st_bad_${idx}`,
      type: 'SPLASH_PAD',
      x: 13 + (idx % 4) * 2,
      y: 13 + Math.floor(idx / 4) * 3,
      rotation: 0,
      tier: 1,
      condition: 42,
      isBroken: true,
      totalUses: 55,
      totalRevenue: 440,
      builtDay: 20,
      ageUnknown: false,
      effectiveAgeOriginDay: 20,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: bad,
      _caseName: name
    }));

    // Overlapping refurbishment history (stale duplicate or overlapping prior completion)
    structures.push({
      id: 'st_overlap_stale',
      type: 'PUPPY_SLIDE',
      x: 20,
      y: 18,
      rotation: 0,
      tier: 2,
      condition: 51,
      isBroken: true,
      totalUses: 120,
      totalRevenue: 1080,
      builtDay: 10,
      ageUnknown: false,
      effectiveAgeOriginDay: 40,
      refurbishmentCount: 1,
      lastRefurbishedDay: 40,
      refurbishment: { startedDay: 37, durationDays: 3, completionDay: 40, costPaid: 180, effectiveAgeAtStart: 27 }
    });
    structures.push({
      id: 'st_overlap_partial',
      type: 'BALL_LAUNCHER',
      x: 22,
      y: 18,
      rotation: 0,
      tier: 2,
      condition: 63,
      isBroken: false,
      totalUses: 90,
      totalRevenue: 720,
      builtDay: 10,
      ageUnknown: false,
      effectiveAgeOriginDay: 40,
      refurbishmentCount: 1,
      lastRefurbishedDay: 40,
      refurbishment: { startedDay: 39, durationDays: 3, completionDay: 42, costPaid: 180, effectiveAgeAtStart: 29 }
    });

    // Also include impossible future builtDay / inconsistent lastRefurbishedDay
    structures.push({
      id: 'st_future_built',
      type: 'DOG_WASH',
      x: 22,
      y: 20,
      rotation: 0,
      tier: 1,
      condition: 80,
      isBroken: false,
      builtDay: 999,
      ageUnknown: false,
      effectiveAgeOriginDay: 999,
      refurbishmentCount: 0,
      lastRefurbishedDay: 40,
      refurbishment: null
    });

    const res = SaveCore.validateAndMigrateSavePayload({
      format: 'barkitect-tycoon-save',
      schemaVersion: 2,
      data: {
        cash: 1000,
        dayNumber: 50,
        activeParkId: 'NEIGHBORHOOD_MEADOW',
        parks: { NEIGHBORHOOD_MEADOW: makeBaseMeadowPark(structures) }
      }
    });
    assert.equal(res.ok, true, res.error);
    const outStructs = res.stateData.parks.NEIGHBORHOOD_MEADOW.structures;
    for (let i = 0; i < badRefurbs.length; i++) {
      const s = outStructs.find((item) => item.id === `st_bad_${i}`);
      const label = `Case "${badRefurbs[i][0]}" (includeLifecycle=${includeLifecycle})`;
      assert.equal(s.refurbishment, null, `${label} must sanitize refurbishment to null`);
      assert.equal(s.condition, 42, `${label} must NOT restore condition`);
      assert.equal(s.isBroken, true, `${label} must NOT clear isBroken`);
      assert.equal(s.effectiveAgeOriginDay, 20, `${label} must NOT reset effectiveAgeOriginDay`);
      assert.equal(s.refurbishmentCount, 0, `${label} must NOT increment refurbishmentCount`);
      assert.equal(s.lastRefurbishedDay, null, `${label} must NOT set lastRefurbishedDay`);
      assert.equal(s.totalUses, 55, `${label} must preserve totalUses`);
      assert.equal(s.totalRevenue, 440, `${label} must preserve totalRevenue`);
    }

    const overlapStale = outStructs.find((item) => item.id === 'st_overlap_stale');
    assert.equal(overlapStale.refurbishment, null);
    assert.equal(overlapStale.condition, 51, 'Stale duplicate refurbishment must not trigger completion');
    assert.equal(overlapStale.isBroken, true);
    assert.equal(overlapStale.effectiveAgeOriginDay, 40);
    assert.equal(overlapStale.refurbishmentCount, 1);
    assert.equal(overlapStale.lastRefurbishedDay, 40);

    const overlapPartial = outStructs.find((item) => item.id === 'st_overlap_partial');
    assert.equal(overlapPartial.refurbishment, null);
    assert.equal(overlapPartial.condition, 63, 'Overlapping prior history must not trigger completion');
    assert.equal(overlapPartial.effectiveAgeOriginDay, 40);
    assert.equal(overlapPartial.refurbishmentCount, 1);
    assert.equal(overlapPartial.lastRefurbishedDay, 40);

    const futureBuilt = outStructs.find((item) => item.id === 'st_future_built');
    assert.equal(futureBuilt.builtDay, null, 'Future builtDay must fall back to unknown');
    assert.equal(futureBuilt.ageUnknown, true);
    assert.equal(futureBuilt.effectiveAgeOriginDay, 50, 'Future effectiveAgeOriginDay must reset safely to stateDay');
    assert.equal(futureBuilt.lastRefurbishedDay, null, 'lastRefurbishedDay with count 0 must sanitize to null');
  }

  // Also verify normalizeLoadedState in docs/game.js sanitizes legacy and malformed structures cleanly without completing corrupt records
  const env = createGameEnv();
  try {
    const rawLoaded = {
      cash: 2500,
      dayNumber: 60,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      parks: {
        NEIGHBORHOOD_MEADOW: makeBaseMeadowPark([
          {
            id: 'st_norm_legacy',
            type: 'SPLASH_FLUME',
            x: 13,
            y: 13,
            rotation: 0,
            tier: 2,
            condition: 58,
            isBroken: true,
            totalUses: 44,
            totalRevenue: 440,
            refurbishment: { startedDay: 55, durationDays: 99, completionDay: 154, costPaid: 200 }
          },
          {
            id: 'st_norm_bowl',
            type: 'WATER_BOWL',
            x: 18,
            y: 18,
            rotation: 0,
            tier: 1,
            condition: 90
          }
        ])
      }
    };
    const normalized = env.hooks.normalizeLoadedState(rawLoaded);
    const flume = normalized.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'st_norm_legacy');
    const bowl = normalized.parks.NEIGHBORHOOD_MEADOW.structures.find((s) => s.id === 'st_norm_bowl');
    assert.equal(flume.builtDay, null);
    assert.equal(flume.ageUnknown, true);
    assert.equal(flume.effectiveAgeOriginDay, 60);
    assert.equal(flume.refurbishment, null);
    assert.equal(flume.condition, 58, 'Corrupt refurbishment in normalizeLoadedState must not restore condition');
    assert.equal(flume.isBroken, true, 'Corrupt refurbishment in normalizeLoadedState must not clear isBroken');
    assert.equal(flume.refurbishmentCount, 0);
    assert.equal(flume.lastRefurbishedDay, null);
    assert.equal(flume.totalUses, 44);
    assert.equal(flume.totalRevenue, 440);
    assert.equal('builtDay' in bowl, false);
  } finally {
    env.cleanup();
  }
});

test('S8A-07: HTML script load order, root/docs parity, unchanged SW in Stage 8B, and Phase 8C/8D scope boundaries', () => {
  // 1. docs/index.html load order: staff_system.js -> attraction_lifecycle.js -> game.js
  const docsStaffIdx = docsHtml.indexOf('<script src="./staff_system.js"></script>');
  const docsLifeIdx = docsHtml.indexOf('<script src="./attraction_lifecycle.js"></script>');
  const docsGameIdx = docsHtml.indexOf('<script src="./game.js"></script>');
  assert.ok(docsStaffIdx > 0, 'docs/index.html must load ./staff_system.js');
  assert.ok(docsLifeIdx > docsStaffIdx, 'docs/index.html must load ./attraction_lifecycle.js after ./staff_system.js');
  assert.ok(docsGameIdx > docsLifeIdx, 'docs/index.html must load ./attraction_lifecycle.js before ./game.js');

  // 2. root index.html parity: ./docs/staff_system.js -> ./docs/attraction_lifecycle.js -> ./docs/game.js
  const rootStaffIdx = rootHtml.indexOf('<script src="./docs/staff_system.js"></script>');
  const rootLifeIdx = rootHtml.indexOf('<script src="./docs/attraction_lifecycle.js"></script>');
  const rootGameIdx = rootHtml.indexOf('<script src="./docs/game.js"></script>');
  assert.ok(rootStaffIdx > 0, 'index.html must load ./docs/staff_system.js');
  assert.ok(rootLifeIdx > rootStaffIdx, 'index.html must load ./docs/attraction_lifecycle.js after ./docs/staff_system.js');
  assert.ok(rootGameIdx > rootLifeIdx, 'index.html must load ./docs/attraction_lifecycle.js before ./docs/game.js');

  // 3. Service worker cache version & precache remain untouched through Stage 8B
  assert.ok(docsSw.includes("CACHE_NAME = 'barkitect-pwa-v56'"), 'docs/sw.js must remain at barkitect-pwa-v56 in Stage 8B');
  assert.ok(rootSw.includes("CACHE_NAME = 'barkitect-pwa-v56'"), 'sw.js must remain at barkitect-pwa-v56 in Stage 8B');
  assert.equal(docsSw.includes('attraction_lifecycle.js'), false, 'docs/sw.js precache must not change in Stage 8B');
  assert.equal(rootSw.includes('attraction_lifecycle.js'), false, 'sw.js precache must not change in Stage 8B');

  // 4. Stage 8B scope guard: 8B daily wear & breakdown helpers exist; Phase 8C refurbishment actions remain unimplemented
  const env = createGameEnv();
  try {
    const { AL } = env;
    assert.equal(typeof AL.computeDailyCalendarWear, 'function', 'Stage 8B calendar wear helper must be defined');
    assert.equal(typeof AL.computeDailyBreakdownProbability, 'function', 'Stage 8B breakdown risk helper must be defined');
    assert.equal(typeof AL.processDailyParkLifecycle, 'function', 'Stage 8B daily park lifecycle processor must be defined');
    assert.equal(typeof AL.computeRefurbishmentQuote, 'undefined', 'Phase 8C refurbishment quote must not exist in Stage 8B');
    assert.equal(typeof AL.startRefurbishment, 'undefined', 'Phase 8C refurbishment start must not exist in Stage 8B');
  } finally {
    env.cleanup();
  }
});

test('S8A-08: Overdue and exact-day active refurbishments complete exactly once on load normalization and remain idempotent across re-normalization and persistence', () => {
  function makeOverduePayload() {
    return {
      format: 'barkitect-tycoon-save',
      schemaVersion: 2,
      saveSeq: 19,
      savedAt: '2026-02-01T10:00:00.000Z',
      data: {
        cash: 7500,
        dayNumber: 55,
        dayProgress: 0.25,
        simSpeed: 1,
        activeParkId: 'NEIGHBORHOOD_MEADOW',
        tutorialStep: 12,
        tutorialV2: true,
        tutorialIntroConfirmed: true,
        parks: {
          NEIGHBORHOOD_MEADOW: makeBaseMeadowPark([
            {
              // 1. Future completionDay (> 55): must stay active and untouched
              id: 'st_future_refurb',
              type: 'PAW_COASTER',
              x: 13,
              y: 13,
              rotation: 0,
              tier: 3,
              condition: 47,
              isBroken: true,
              totalUses: 320,
              totalRevenue: 4480,
              builtDay: 8,
              ageUnknown: false,
              effectiveAgeOriginDay: 8,
              refurbishmentCount: 0,
              lastRefurbishedDay: null,
              refurbishment: {
                startedDay: 54,
                durationDays: 3,
                completionDay: 57,
                costPaid: 420,
                effectiveAgeAtStart: 46
              }
            },
            {
              // 2. Overdue completionDay (< 55): must complete once with lastRefurbishedDay = 48
              id: 'st_overdue_refurb',
              type: 'BARK_CAROUSEL',
              x: 18,
              y: 13,
              rotation: 0,
              tier: 2,
              condition: 22,
              isBroken: true,
              totalUses: 210,
              totalRevenue: 2520,
              builtDay: 10,
              ageUnknown: false,
              effectiveAgeOriginDay: 10,
              refurbishmentCount: 1,
              lastRefurbishedDay: 30,
              refurbishment: {
                startedDay: 45,
                durationDays: 3,
                completionDay: 48,
                costPaid: 290,
                effectiveAgeAtStart: 35
              }
            },
            {
              // 3. Exact-day completionDay (=== 55) on a legacy unknown-age structure: must complete once with lastRefurbishedDay = 55
              id: 'st_exact_day_refurb',
              type: 'COFFEE_CART',
              x: 21,
              y: 14,
              rotation: 0,
              tier: 2,
              condition: 41,
              isBroken: true,
              totalUses: 88,
              totalRevenue: 792,
              builtDay: null,
              ageUnknown: true,
              effectiveAgeOriginDay: 40,
              refurbishmentCount: 0,
              lastRefurbishedDay: null,
              refurbishment: {
                startedDay: 52,
                durationDays: 3,
                completionDay: 55,
                costPaid: 165,
                effectiveAgeAtStart: 12
              }
            }
          ])
        }
      }
    };
  }

  function assertExpectedState(structs, AL, contextLabel) {
    const future = structs.find((s) => s.id === 'st_future_refurb');
    assert.deepEqual(JSON.parse(JSON.stringify(future.refurbishment)), {
      startedDay: 54,
      durationDays: 3,
      completionDay: 57,
      costPaid: 420,
      effectiveAgeAtStart: 46
    }, `${contextLabel}: future refurbishment must remain active`);
    assert.equal(future.condition, 47, `${contextLabel}: future refurbishment must not restore condition early`);
    assert.equal(future.isBroken, true, `${contextLabel}: future refurbishment must not clear isBroken early`);
    assert.equal(future.effectiveAgeOriginDay, 8);
    assert.equal(future.refurbishmentCount, 0);
    assert.equal(future.lastRefurbishedDay, null);
    assert.equal('completedOverdueRefurbishment' in future, false);

    const overdue = structs.find((s) => s.id === 'st_overdue_refurb');
    assert.equal(overdue.condition, 100, `${contextLabel}: overdue refurbishment must restore condition to 100`);
    assert.equal(overdue.isBroken, false, `${contextLabel}: overdue refurbishment must clear isBroken`);
    assert.equal(overdue.builtDay, 10, `${contextLabel}: overdue refurbishment must preserve builtDay`);
    assert.equal(overdue.ageUnknown, false, `${contextLabel}: overdue refurbishment must preserve ageUnknown`);
    assert.equal(overdue.effectiveAgeOriginDay, 55, `${contextLabel}: overdue refurbishment must reset effectiveAgeOriginDay to currentDay`);
    assert.equal(overdue.totalUses, 210, `${contextLabel}: overdue refurbishment must preserve totalUses`);
    assert.equal(overdue.totalRevenue, 2520, `${contextLabel}: overdue refurbishment must preserve totalRevenue`);
    assert.equal(overdue.refurbishmentCount, 2, `${contextLabel}: overdue refurbishment must increment refurbishmentCount exactly once`);
    assert.equal(overdue.lastRefurbishedDay, 48, `${contextLabel}: overdue refurbishment must record scheduled completionDay (48)`);
    assert.equal(overdue.refurbishment, null, `${contextLabel}: overdue refurbishment must clear active refurbishment`);
    assert.equal('completedOverdueRefurbishment' in overdue, false, `${contextLabel}: internal completion flag must never persist`);
    if (AL) {
      assert.equal(AL.getEffectiveAgeDays(overdue, 55), 0);
      assert.equal(AL.getChronologicalAgeDays(overdue, 55), 45);
    }

    const exactDay = structs.find((s) => s.id === 'st_exact_day_refurb');
    assert.equal(exactDay.condition, 100, `${contextLabel}: exact-day refurbishment must restore condition to 100`);
    assert.equal(exactDay.isBroken, false, `${contextLabel}: exact-day refurbishment must clear isBroken`);
    assert.equal(exactDay.builtDay, null, `${contextLabel}: exact-day refurbishment must preserve legacy null builtDay`);
    assert.equal(exactDay.ageUnknown, true, `${contextLabel}: exact-day refurbishment must preserve legacy ageUnknown`);
    assert.equal(exactDay.effectiveAgeOriginDay, 55, `${contextLabel}: exact-day refurbishment must reset effectiveAgeOriginDay to currentDay`);
    assert.equal(exactDay.totalUses, 88, `${contextLabel}: exact-day refurbishment must preserve totalUses`);
    assert.equal(exactDay.totalRevenue, 792, `${contextLabel}: exact-day refurbishment must preserve totalRevenue`);
    assert.equal(exactDay.refurbishmentCount, 1, `${contextLabel}: exact-day refurbishment must increment refurbishmentCount exactly once`);
    assert.equal(exactDay.lastRefurbishedDay, 55, `${contextLabel}: exact-day refurbishment must record scheduled completionDay (55)`);
    assert.equal(exactDay.refurbishment, null, `${contextLabel}: exact-day refurbishment must clear active refurbishment`);
    assert.equal('completedOverdueRefurbishment' in exactDay, false, `${contextLabel}: internal completion flag must never persist`);
    if (AL) {
      assert.equal(AL.getEffectiveAgeDays(exactDay, 55), 0);
      assert.equal(AL.getChronologicalAgeDays(exactDay, 55), null);
    }
  }

  // Path A: SaveCore validation with and without AttractionLifecycle loaded + repeated SaveCore & persistence round-trip
  for (const includeLifecycle of [true, false]) {
    const B = createStandaloneSandbox({ includeLifecycle });
    const { SaveCore, AttractionLifecycle: AL } = B;
    const label = `SaveCore(includeLifecycle=${includeLifecycle})`;

    const firstPass = SaveCore.validateAndMigrateSavePayload(makeOverduePayload());
    assert.equal(firstPass.ok, true, firstPass.error);
    assertExpectedState(firstPass.stateData.parks.NEIGHBORHOOD_MEADOW.structures, AL, `${label} pass 1`);

    // Re-persist and re-validate to verify idempotency and finalized persistence
    const persistedEnv = SaveCore.createCanonicalEnvelope(firstPass.stateData, 20);
    assert.equal(persistedEnv.schemaVersion, 2);
    const secondPass = SaveCore.validateAndMigrateSavePayload(JSON.stringify(persistedEnv));
    assert.equal(secondPass.ok, true, secondPass.error);
    assertExpectedState(secondPass.stateData.parks.NEIGHBORHOOD_MEADOW.structures, AL, `${label} pass 2 (persisted round-trip)`);
  }

  // Path B: Full game pipeline — SaveCore.sanitizeGameState -> normalizeLoadedState -> repeated normalizeLoadedState -> persist
  const env = createGameEnv();
  try {
    const { SaveCore, AL, hooks } = env;
    const validated = SaveCore.validateAndMigrateSavePayload(makeOverduePayload());
    assert.equal(validated.ok, true, validated.error);
    const norm1 = hooks.normalizeLoadedState(validated.stateData);
    assertExpectedState(norm1.parks.NEIGHBORHOOD_MEADOW.structures, AL, 'SaveCore + normalizeLoadedState pass 1');
    const norm2 = hooks.normalizeLoadedState(norm1);
    assertExpectedState(norm2.parks.NEIGHBORHOOD_MEADOW.structures, AL, 'SaveCore + normalizeLoadedState pass 2');

    // Path C: Direct normalizeLoadedState on raw un-sanitized state -> repeated normalizeLoadedState -> SaveCore persistence
    const rawDirect = makeOverduePayload().data;
    const direct1 = hooks.normalizeLoadedState(rawDirect);
    assertExpectedState(direct1.parks.NEIGHBORHOOD_MEADOW.structures, AL, 'Direct normalizeLoadedState pass 1');
    const direct2 = hooks.normalizeLoadedState(direct1);
    assertExpectedState(direct2.parks.NEIGHBORHOOD_MEADOW.structures, AL, 'Direct normalizeLoadedState pass 2');
    const directPersisted = SaveCore.createCanonicalEnvelope(direct2, 21);
    const directReloaded = SaveCore.validateAndMigrateSavePayload(JSON.stringify(directPersisted));
    assert.equal(directReloaded.ok, true, directReloaded.error);
    assertExpectedState(directReloaded.stateData.parks.NEIGHBORHOOD_MEADOW.structures, AL, 'Direct normalizeLoadedState -> persist -> reload');
  } finally {
    env.cleanup();
  }
});

test('S8A-09: Android app version in app/build.gradle.kts remains restored at versionCode 28 and versionName "28.0"', () => {
  const gradleSrc = fs.readFileSync(path.join(ROOT, 'app', 'build.gradle.kts'), 'utf8');
  assert.match(gradleSrc, /\bversionCode\s*=\s*28\b/, 'app/build.gradle.kts must keep versionCode = 28');
  assert.match(gradleSrc, /\bversionName\s*=\s*"28\.0"/, 'app/build.gradle.kts must keep versionName = "28.0"');
});

test('S8A-10: Refurbishment costPaid cap (0..5000) and invalid-cost rejection match across lifecycle-module and standalone fallback validators without overdue completion side effects', () => {
  const currentDay = 60;
  const acceptedCosts = [0, 5000];
  const rejectedCosts = [
    ['over-cap-5001', 5001],
    ['legacy-cap-50000', 50000],
    ['negative-1', -1],
    ['negative-50', -50],
    ['nan', Number.NaN],
    ['pos-infinity', Number.POSITIVE_INFINITY],
    ['neg-infinity', Number.NEGATIVE_INFINITY],
    ['string-numeric', '500'],
    ['null', null],
    ['undefined', undefined],
    ['object', { amount: 500 }]
  ];

  // 1. Direct unit check on AttractionLifecycle.sanitizeRefurbishmentState()
  const standaloneWithAL = createStandaloneSandbox({ includeLifecycle: true });
  const AL = standaloneWithAL.AttractionLifecycle;
  for (const costPaid of acceptedCosts) {
    const clean = AL.sanitizeRefurbishmentState(
      { startedDay: 59, durationDays: 3, completionDay: 62, costPaid, effectiveAgeAtStart: 30 },
      currentDay,
      { builtDay: 10 }
    );
    assert.ok(clean, `sanitizeRefurbishmentState must accept costPaid=${costPaid}`);
    assert.equal(clean.costPaid, costPaid);
  }
  for (const [label, costPaid] of rejectedCosts) {
    const activeRes = AL.sanitizeRefurbishmentState(
      { startedDay: 59, durationDays: 3, completionDay: 62, costPaid, effectiveAgeAtStart: 30 },
      currentDay,
      { builtDay: 10 }
    );
    assert.equal(activeRes, null, `sanitizeRefurbishmentState must reject active costPaid case "${label}"`);
    const overdueRes = AL.sanitizeRefurbishmentState(
      { startedDay: 52, durationDays: 3, completionDay: 55, costPaid, effectiveAgeAtStart: 30 },
      currentDay,
      { builtDay: 10 }
    );
    assert.equal(overdueRes, null, `sanitizeRefurbishmentState must reject overdue costPaid case "${label}"`);
  }

  // 2. Full save normalization check on both paths: includeLifecycle=true and includeLifecycle=false
  function buildCostBoundaryPayload() {
    const structures = [];
    let col = 0;
    const nextCoords = () => {
      const x = 13 + (col % 6) * 2;
      const y = 13 + Math.floor(col / 6) * 2;
      col += 1;
      return { x, y };
    };

    // Accepted future active records (costPaid = 0 and 5000)
    for (const costPaid of acceptedCosts) {
      const { x, y } = nextCoords();
      structures.push({
        id: `st_ok_active_${costPaid}`,
        type: 'PAW_COASTER',
        x,
        y,
        rotation: 0,
        tier: 3,
        condition: 52,
        isBroken: true,
        totalUses: 150,
        totalRevenue: 2100,
        builtDay: 10,
        ageUnknown: false,
        effectiveAgeOriginDay: 10,
        refurbishmentCount: 0,
        lastRefurbishedDay: null,
        refurbishment: {
          startedDay: 59,
          durationDays: 3,
          completionDay: 62,
          costPaid,
          effectiveAgeAtStart: 49
        }
      });
    }

    // Accepted overdue record at exact upper bound (costPaid = 5000)
    {
      const { x, y } = nextCoords();
      structures.push({
        id: 'st_ok_overdue_5000',
        type: 'BARK_CAROUSEL',
        x,
        y,
        rotation: 0,
        tier: 2,
        condition: 33,
        isBroken: true,
        totalUses: 180,
        totalRevenue: 1620,
        builtDay: 12,
        ageUnknown: false,
        effectiveAgeOriginDay: 12,
        refurbishmentCount: 1,
        lastRefurbishedDay: 35,
        refurbishment: {
          startedDay: 54,
          durationDays: 3,
          completionDay: 57,
          costPaid: 5000,
          effectiveAgeAtStart: 42
        }
      });
    }

    // Rejected future active records
    for (const [label, costPaid] of rejectedCosts) {
      const { x, y } = nextCoords();
      structures.push({
        id: `st_bad_active_${label}`,
        type: 'PUPPY_SLIDE',
        x,
        y,
        rotation: 0,
        tier: 2,
        condition: 44,
        isBroken: true,
        totalUses: 75,
        totalRevenue: 600,
        builtDay: 15,
        ageUnknown: false,
        effectiveAgeOriginDay: 15,
        refurbishmentCount: 1,
        lastRefurbishedDay: 30,
        refurbishment: {
          startedDay: 59,
          durationDays: 3,
          completionDay: 62,
          costPaid,
          effectiveAgeAtStart: 44
        }
      });
    }

    // Rejected overdue records — MUST NOT trigger completion side effects
    for (const [label, costPaid] of rejectedCosts) {
      const { x, y } = nextCoords();
      structures.push({
        id: `st_bad_overdue_${label}`,
        type: 'SPLASH_FLUME',
        x,
        y,
        rotation: 0,
        tier: 2,
        condition: 38,
        isBroken: true,
        totalUses: 95,
        totalRevenue: 950,
        builtDay: 15,
        ageUnknown: false,
        effectiveAgeOriginDay: 15,
        refurbishmentCount: 1,
        lastRefurbishedDay: 30,
        refurbishment: {
          startedDay: 52,
          durationDays: 3,
          completionDay: 55,
          costPaid,
          effectiveAgeAtStart: 37
        }
      });
    }

    return {
      format: 'barkitect-tycoon-save',
      schemaVersion: 2,
      saveSeq: 30,
      savedAt: '2026-03-01T12:00:00.000Z',
      data: {
        cash: 9000,
        dayNumber: currentDay,
        dayProgress: 0.5,
        simSpeed: 1,
        activeParkId: 'NEIGHBORHOOD_MEADOW',
        tutorialStep: 12,
        tutorialV2: true,
        tutorialIntroConfirmed: true,
        parks: {
          NEIGHBORHOOD_MEADOW: makeBaseMeadowPark(structures)
        }
      }
    };
  }

  const resultsByPath = {};
  for (const includeLifecycle of [true, false]) {
    const B = createStandaloneSandbox({ includeLifecycle });
    const res = B.SaveCore.validateAndMigrateSavePayload(buildCostBoundaryPayload());
    assert.equal(res.ok, true, `Validation failed (includeLifecycle=${includeLifecycle}): ${res.error}`);
    const outStructs = res.stateData.parks.NEIGHBORHOOD_MEADOW.structures;
    resultsByPath[includeLifecycle ? 'lifecycle' : 'fallback'] = JSON.parse(JSON.stringify(outStructs));

    // Accepted active records (0 and 5000) remain active
    for (const costPaid of acceptedCosts) {
      const s = outStructs.find((item) => item.id === `st_ok_active_${costPaid}`);
      assert.deepEqual(JSON.parse(JSON.stringify(s.refurbishment)), {
        startedDay: 59,
        durationDays: 3,
        completionDay: 62,
        costPaid,
        effectiveAgeAtStart: 49
      }, `includeLifecycle=${includeLifecycle}: costPaid=${costPaid} active record must be accepted`);
      assert.equal(s.condition, 52);
      assert.equal(s.isBroken, true);
      assert.equal(s.effectiveAgeOriginDay, 10);
      assert.equal(s.refurbishmentCount, 0);
      assert.equal(s.lastRefurbishedDay, null);
    }

    // Accepted overdue record at exact upper bound (5000) completes cleanly
    const okOverdue = outStructs.find((item) => item.id === 'st_ok_overdue_5000');
    assert.equal(okOverdue.refurbishment, null);
    assert.equal(okOverdue.condition, 100);
    assert.equal(okOverdue.isBroken, false);
    assert.equal(okOverdue.builtDay, 12);
    assert.equal(okOverdue.ageUnknown, false);
    assert.equal(okOverdue.effectiveAgeOriginDay, currentDay);
    assert.equal(okOverdue.refurbishmentCount, 2);
    assert.equal(okOverdue.lastRefurbishedDay, 57);
    assert.equal(okOverdue.totalUses, 180);
    assert.equal(okOverdue.totalRevenue, 1620);

    // Rejected active records are cleared without side effects
    for (const [label] of rejectedCosts) {
      const s = outStructs.find((item) => item.id === `st_bad_active_${label}`);
      const ctx = `includeLifecycle=${includeLifecycle} active case "${label}"`;
      assert.equal(s.refurbishment, null, `${ctx}: must reject to null`);
      assert.equal(s.condition, 44, `${ctx}: must not alter condition`);
      assert.equal(s.isBroken, true, `${ctx}: must not alter isBroken`);
      assert.equal(s.effectiveAgeOriginDay, 15, `${ctx}: must not alter effectiveAgeOriginDay`);
      assert.equal(s.refurbishmentCount, 1, `${ctx}: must not alter refurbishmentCount`);
      assert.equal(s.lastRefurbishedDay, 30, `${ctx}: must not alter lastRefurbishedDay`);
      assert.equal(s.totalUses, 75);
      assert.equal(s.totalRevenue, 600);
    }

    // Rejected overdue records are cleared WITHOUT triggering completion side effects
    for (const [label] of rejectedCosts) {
      const s = outStructs.find((item) => item.id === `st_bad_overdue_${label}`);
      const ctx = `includeLifecycle=${includeLifecycle} overdue case "${label}"`;
      assert.equal(s.refurbishment, null, `${ctx}: must reject to null`);
      assert.equal(s.condition, 38, `${ctx}: must NOT restore condition`);
      assert.equal(s.isBroken, true, `${ctx}: must NOT clear isBroken`);
      assert.equal(s.effectiveAgeOriginDay, 15, `${ctx}: must NOT reset effectiveAgeOriginDay`);
      assert.equal(s.refurbishmentCount, 1, `${ctx}: must NOT increment refurbishmentCount`);
      assert.equal(s.lastRefurbishedDay, 30, `${ctx}: must NOT overwrite lastRefurbishedDay`);
      assert.equal(s.totalUses, 95, `${ctx}: must preserve totalUses`);
      assert.equal(s.totalRevenue, 950, `${ctx}: must preserve totalRevenue`);
    }
  }

  // 3. Exact equivalence between lifecycle-module validator and standalone fallback validator
  assert.deepEqual(
    resultsByPath.fallback,
    resultsByPath.lifecycle,
    'Standalone fallback validator and lifecycle-module validator must produce identical results'
  );
});

// =============================================================================
// STAGE 8B — DAILY ATTRACTION AGEING, CALENDAR WEAR & RELIABILITY TESTS
// =============================================================================

function createSeededLcg(seed = 424242) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

test('S8B-01: Calendar wear formula, exact daily & cumulative reference values, 15% floor, eligibility, legacy & refurbishment origins', () => {
  const B = createStandaloneSandbox({ includeLifecycle: true });
  const AL = B.AttractionLifecycle;

  // 1. Constants match approved specification
  assert.equal(AL.CALENDAR_WEAR_HORIZON_DAYS, 180);
  assert.equal(AL.CALENDAR_WEAR_MAX_PER_DAY, 1.80);
  assert.equal(AL.CALENDAR_WEAR_EXPONENT, 1.35);
  assert.equal(AL.CALENDAR_WEAR_CONDITION_FLOOR, 15);

  // 2. Exact daily reference values
  const dailyRefs = [
    [-5, 0.00],
    [0, 0.00],
    [15, 0.06],
    [35, 0.20],
    [60, 0.41],
    [90, 0.71],
    [120, 1.04],
    [180, 1.80],
    [250, 1.80]
  ];
  for (const [age, expected] of dailyRefs) {
    assert.equal(AL.computeDailyCalendarWear(age), expected, `Daily wear at effective age ${age} must equal ${expected}`);
  }

  // 3. Exact cumulative potential calendar wear (eff = 1..N with daily rounding)
  const cumulativeRefs = new Map([
    [15, 0.43],
    [30, 2.13],
    [35, 3.04],
    [60, 10.63],
    [90, 27.36],
    [120, 53.66],
    [180, 138.74]
  ]);
  let runningPotential = 0;
  for (let eff = 1; eff <= 180; eff++) {
    runningPotential = round2(runningPotential + AL.computeDailyCalendarWear(eff));
    if (cumulativeRefs.has(eff)) {
      assert.equal(
        runningPotential,
        cumulativeRefs.get(eff),
        `Cumulative potential wear at eff=${eff} must equal ${cumulativeRefs.get(eff)}`
      );
    }
  }

  // 4. Floor clamping & prevented-wear accounting
  const nearFloor = AL.computeCalendarWearStep(15.50, 120); // potential 1.04
  assert.equal(nearFloor.potentialWear, 1.04);
  assert.equal(nearFloor.appliedWear, 0.50);
  assert.equal(nearFloor.preventedByFloor, 0.54);
  assert.equal(nearFloor.nextCondition, 15);

  const atFloor = AL.computeCalendarWearStep(15, 180); // potential 1.80
  assert.equal(atFloor.potentialWear, 1.80);
  assert.equal(atFloor.appliedWear, 0);
  assert.equal(atFloor.preventedByFloor, 1.80);
  assert.equal(atFloor.nextCondition, 15);

  const belowFloorFromUsage = AL.computeCalendarWearStep(11.4, 180);
  assert.equal(belowFloorFromUsage.appliedWear, 0);
  assert.equal(belowFloorFromUsage.preventedByFloor, 1.80);
  assert.equal(belowFloorFromUsage.nextCondition, 11.4);

  // 5. All 11 eligible structures receive wear; 3 passive amenities, broken, and actively refurbishing structures receive 0 wear
  const env = createGameEnv();
  try {
    const { AL: gameAL, hooks } = env;
    const { CATALOG } = hooks;
    const allEligible = [...gameAL.ATTRACTION_TYPES, ...gameAL.STAFFED_CONCESSION_TYPES];
    assert.equal(allEligible.length, 11);

    for (const type of allEligible) {
      const s = {
        id: `st_${type}`,
        type,
        condition: 100,
        isBroken: false,
        builtDay: 1,
        ageUnknown: false,
        effectiveAgeOriginDay: 1,
        refurbishmentCount: 0,
        lastRefurbishedDay: null,
        refurbishment: null
      };
      const res = gameAL.processDailyStructureLifecycle(s, 61, { catalog: CATALOG, rng: () => 0.999 });
      assert.equal(res.eligible, true);
      assert.equal(res.skipped, false);
      assert.equal(res.effectiveAgeDays, 60);
      assert.equal(res.potentialCalendarWear, 0.41);
      assert.equal(res.appliedCalendarWear, 0.41);
      assert.equal(s.condition, 99.59, `${type} must apply 0.41 daily wear at eff=60`);
    }

    for (const type of gameAL.EXCLUDED_AMENITY_TYPES) {
      const a = { id: `st_${type}`, type, condition: 88, isBroken: false };
      const res = gameAL.processDailyStructureLifecycle(a, 181, { catalog: CATALOG, rng: () => 0 });
      assert.equal(res.eligible, false);
      assert.equal(res.skipped, true);
      assert.equal(res.appliedCalendarWear, 0);
      assert.equal(a.condition, 88, `Passive amenity ${type} must receive zero calendar wear`);
      assert.equal(a.isBroken, false);
    }

    // Broken structure skipped
    const broken = {
      id: 'st_broken',
      type: 'PUPPY_SLIDE',
      condition: 22,
      isBroken: true,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 1,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: null
    };
    const brokenRes = gameAL.processDailyStructureLifecycle(broken, 121, { catalog: CATALOG, rng: () => 0 });
    assert.equal(brokenRes.skipped, true);
    assert.equal(brokenRes.skipReason, 'broken');
    assert.equal(brokenRes.potentialCalendarWear, 0);
    assert.equal(broken.condition, 22);

    // Actively refurbishing structure skipped
    const refurb = {
      id: 'st_refurb',
      type: 'BARK_CAROUSEL',
      condition: 50,
      isBroken: false,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 1,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: { startedDay: 121, durationDays: 4, completionDay: 125, costPaid: 365, effectiveAgeAtStart: 120 }
    };
    const refurbRes = gameAL.processDailyStructureLifecycle(refurb, 122, { catalog: CATALOG, rng: () => 0 });
    assert.equal(refurbRes.skipped, true);
    assert.equal(refurbRes.skipReason, 'refurbishing');
    assert.equal(refurbRes.potentialCalendarWear, 0);
    assert.equal(refurbRes.breakdownRolled, false);
    assert.equal(refurb.condition, 50);

    // Legacy Stage 8A baseline & post-refurbishment origin
    const legacy = {
      id: 'st_leg',
      type: 'TREAT_STAND',
      condition: 100,
      isBroken: false,
      builtDay: null,
      ageUnknown: true,
      effectiveAgeOriginDay: 40,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: null
    };
    const legDay40 = gameAL.processDailyStructureLifecycle(legacy, 40, { catalog: CATALOG, rng: () => 0.999 });
    assert.equal(legDay40.effectiveAgeDays, 0);
    assert.equal(legDay40.appliedCalendarWear, 0);
    const legDay100 = gameAL.processDailyStructureLifecycle(legacy, 100, { catalog: CATALOG, rng: () => 0.999 });
    assert.equal(legDay100.effectiveAgeDays, 60);
    assert.equal(legDay100.appliedCalendarWear, 0.41);
    assert.equal(legacy.condition, 99.59);

    const postRefurb = {
      id: 'st_post_refurb',
      type: 'PUPPY_SLIDE',
      condition: 100,
      isBroken: false,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 125,
      refurbishmentCount: 1,
      lastRefurbishedDay: 125,
      refurbishment: null
    };
    const prDay125 = gameAL.processDailyStructureLifecycle(postRefurb, 125, { catalog: CATALOG, rng: () => 0.999 });
    assert.equal(prDay125.effectiveAgeDays, 0);
    assert.equal(prDay125.appliedCalendarWear, 0);
    const prDay140 = gameAL.processDailyStructureLifecycle(postRefurb, 140, { catalog: CATALOG, rng: () => 0.999 });
    assert.equal(prDay140.effectiveAgeDays, 15);
    assert.equal(prDay140.appliedCalendarWear, 0.06);
  } finally {
    env.cleanup();
  }
});

test('S8B-02: Breakdown probability formula, reference matrix, 10% hard cap, skip rules, and isolated injectable RNG', () => {
  const B = createStandaloneSandbox({ includeLifecycle: true });
  const AL = B.AttractionLifecycle;

  // 1. Constants match approved specification
  assert.equal(AL.MIN_BREAKDOWN_AGE_DAYS, 15);
  assert.equal(AL.BREAKDOWN_AGE_SPAN_DAYS, 165);
  assert.equal(AL.BREAKDOWN_SAFE_CONDITION, 75);
  assert.equal(AL.BREAKDOWN_BASE_MAX, 0.004);
  assert.equal(AL.BREAKDOWN_WEAR_MAX, 0.096);
  assert.equal(AL.BREAKDOWN_HARD_CAP, 0.10);

  // 2. Below age 15 returns 0 and never invokes RNG; age 15 starts at boundary (prob 0); age 180+ caps ageNorm at 1
  for (let age = 0; age < 15; age++) {
    assert.equal(AL.computeDailyBreakdownProbability(age, 15), 0);
    let rngCalls = 0;
    const s = { id: `u_${age}`, type: 'PUPPY_SLIDE', condition: 30, isBroken: false, builtDay: 1, ageUnknown: false, effectiveAgeOriginDay: 1 };
    const res = AL.processDailyStructureLifecycle(s, 1 + age, { rng: () => { rngCalls++; return 0; } });
    assert.equal(res.breakdownRolled, false, `Age ${age} must not perform a breakdown roll`);
    assert.equal(rngCalls, 0, `Age ${age} must never call RNG`);
    assert.equal(res.brokeDown, false);
  }

  assert.equal(AL.computeDailyBreakdownProbability(15, 0), 0, 'Age 15 has ageNorm = 0 so prob = 0');
  assert.ok(AL.computeDailyBreakdownProbability(16, 75) > 0, 'Age 16 has positive baseline prob');
  assert.equal(
    AL.computeDailyBreakdownProbability(180, 50),
    AL.computeDailyBreakdownProbability(260, 50),
    'Age 180+ must cap ageNorm at 1'
  );

  // 3. Approved probability reference matrix (percent rounded to 2 decimal places)
  const refTable = [
    // [condition, { 60, 90, 120, 180 }] (in percent)
    [100, { 60: 0.11, 90: 0.18, 120: 0.25, 180: 0.40 }],
    [75,  { 60: 0.11, 90: 0.18, 120: 0.25, 180: 0.40 }],
    [74,  { 60: 0.12, 90: 0.20, 120: 0.29, 180: 0.45 }],
    [72,  { 60: 0.15, 90: 0.26, 120: 0.37, 180: 0.60 }],
    [70,  { 60: 0.18, 90: 0.32, 120: 0.47, 180: 0.77 }],
    [69,  { 60: 0.20, 90: 0.35, 120: 0.52, 180: 0.86 }]
  ];
  for (const [cond, byAge] of refTable) {
    for (const [ageStr, expectedPct] of Object.entries(byAge)) {
      const age = Number(ageStr);
      const actualPct = round2(AL.computeDailyBreakdownProbability(age, cond) * 100);
      assert.equal(actualPct, expectedPct, `Breakdown prob at cond=${cond}%, age=${age} must equal ${expectedPct}%`);
    }
  }

  // 4. Lower condition strictly increases risk; hard cap is 10% (0.10)
  assert.ok(AL.computeDailyBreakdownProbability(120, 40) > AL.computeDailyBreakdownProbability(120, 70));
  assert.ok(AL.computeDailyBreakdownProbability(180, 15) > AL.computeDailyBreakdownProbability(180, 50));
  assert.equal(AL.computeDailyBreakdownProbability(180, 0), 0.10);
  assert.equal(AL.computeDailyBreakdownProbability(300, -10), 0.10);
  assert.equal(AL.computeDailyBreakdownProbability(180, 15, { isBroken: true }), 0);
  assert.equal(AL.computeDailyBreakdownProbability(180, 15, { isRefurbishing: true }), 0);

  // 5. Post-calendar-wear condition is used for the breakdown probability & exact RNG boundary behavior
  const sPostWear = { id: 'st_post', type: 'PAW_COASTER', condition: 75.5, isBroken: false, builtDay: 1, ageUnknown: false, effectiveAgeOriginDay: 1 };
  const expectedPostCond = round2(75.5 - 1.80); // 73.70
  const expectedProb = AL.computeDailyBreakdownProbability(180, expectedPostCond);
  assert.ok(expectedProb > AL.computeDailyBreakdownProbability(180, 75.5), 'Post-wear condition 73.7 must have higher risk than pre-wear 75.5');

  // Exact RNG equal to probability -> NO breakdown
  const eqClone = structuredClone(sPostWear);
  const eqRes = AL.processDailyStructureLifecycle(eqClone, 181, { rng: () => expectedProb });
  assert.equal(eqRes.conditionAfter, expectedPostCond);
  assert.equal(eqRes.breakdownProbability, expectedProb);
  assert.equal(eqRes.breakdownRolled, true);
  assert.equal(eqRes.brokeDown, false, 'RNG === probability must NOT trigger breakdown');
  assert.equal(eqClone.isBroken, false);

  // RNG strictly below probability -> breakdown
  const ltClone = structuredClone(sPostWear);
  const ltRes = AL.processDailyStructureLifecycle(ltClone, 181, { rng: () => expectedProb - 1e-9 });
  assert.equal(ltRes.brokeDown, true, 'RNG < probability must trigger breakdown');
  assert.equal(ltClone.isBroken, true);
  assert.equal(ltClone.condition, 25);

  // RNG 0.999 never triggers even at 10% hard cap
  const highClone = { id: 'st_hi', type: 'PAW_COASTER', condition: 15, isBroken: false, builtDay: 1, ageUnknown: false, effectiveAgeOriginDay: 1 };
  const highRes = AL.processDailyStructureLifecycle(highClone, 200, { rng: () => 0.999 });
  assert.equal(highRes.brokeDown, false);
  assert.equal(highClone.isBroken, false);

  // Global Math.random is never mutated or replaced
  const origRandom = Math.random;
  AL.processDailyStructureLifecycle(structuredClone(sPostWear), 181, { rng: () => 0.5 });
  assert.equal(Math.random, origRandom, 'Global Math.random must never be overridden');
});

test('S8B-03: Day-rollover frequency, single-day tick invariance, breakdown condition capping, queue release, and active-user protection', () => {
  const env = createGameEnv();
  try {
    const { hooks, state, park } = env;
    state.tutorialStep = 12;
    state.tutorialIntroConfirmed = true;
    state.cash = 10000;
    state.dayNumber = 120;
    state.dayProgress = 0.1;
    state.simSpeed = 1;
    park.rating = 5.0;

    // Build two attractions and one staffed concession on valid meadow tiles
    const slide = {
      id: 'st_b3_slide',
      type: 'PUPPY_SLIDE',
      x: 13,
      y: 13,
      rotation: 0,
      tier: 2,
      waitingTier: 1,
      condition: 60,
      isBroken: false,
      price: 7,
      assignedAttendantId: null,
      usesToday: 0,
      revToday: 0,
      queueAbandonmentsToday: 0,
      totalUses: 50,
      totalRevenue: 350,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 1,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: null
    };
    const lowCondRide = {
      id: 'st_b3_low',
      type: 'BARK_CAROUSEL',
      x: 19,
      y: 13,
      rotation: 0,
      tier: 2,
      waitingTier: 1,
      condition: 18,
      isBroken: false,
      price: 9,
      assignedAttendantId: null,
      usesToday: 0,
      revToday: 0,
      queueAbandonmentsToday: 0,
      totalUses: 80,
      totalRevenue: 720,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 1,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: null
    };
    const stand = {
      id: 'st_b3_stand',
      type: 'TREAT_STAND',
      x: 15,
      y: 19,
      rotation: 0,
      tier: 2,
      condition: 62,
      isBroken: false,
      price: 8,
      assignedAttendantId: null,
      usesToday: 0,
      revToday: 0,
      queueAbandonmentsToday: 0,
      totalUses: 40,
      totalRevenue: 320,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 1,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: null
    };
    park.structures = [slide, lowCondRide, stand];
    park.staff = [];
    hooks.rebuildNavCache();

    // Multiple simulation ticks within the same day (dayProgress < 1) must apply ZERO calendar wear
    for (let i = 0; i < 10; i++) {
      hooks.simulateTick(0.5);
    }
    assert.equal(state.dayNumber, 120);
    assert.equal(slide.condition, 60, 'Intra-day ticks must not apply calendar wear');
    assert.equal(lowCondRide.condition, 18, 'Intra-day ticks must not apply calendar wear');
    assert.equal(stand.condition, 62, 'Intra-day ticks must not apply calendar wear');

    // Add active users, queued users, and walking-to users for slide & concession
    const vPlaying = {
      id: 'v_play', dogName: 'Rex', ownerName: 'Sam', fx: 14.5, fy: 14.5, path: [],
      activity: 'PLAYING', activeRideStructureId: 'st_b3_slide', targetStructId: 'st_b3_slide',
      queueStructureId: null, queueSlotIndex: -1, queueWaitSec: 0, queueStallSec: 0,
      stayTimer: 120, actionTimer: 6, happiness: 85, thirst: 10, dogBladder: 10, dogFun: 60, wallet: 40
    };
    const vQueuing = {
      id: 'v_q', dogName: 'Milo', ownerName: 'Ada', fx: 14.5, fy: 16.5, path: [],
      activity: 'QUEUING', activeRideStructureId: null, targetStructId: 'st_b3_slide',
      queueStructureId: 'st_b3_slide', queueSlotIndex: 0, queueWaitSec: 5, queueStallSec: 0,
      stayTimer: 120, actionTimer: 0, happiness: 80, thirst: 10, dogBladder: 10, dogFun: 60, wallet: 40
    };
    const vWalking = {
      id: 'v_walk', dogName: 'Luna', ownerName: 'Eli', fx: 17.5, fy: 20.5, path: [{ x: 15, y: 16 }],
      activity: 'WALKING_TO', activeRideStructureId: null, targetStructId: 'st_b3_slide',
      queueStructureId: null, queueSlotIndex: -1, queueWaitSec: 0, queueStallSec: 0,
      stayTimer: 120, actionTimer: 0, happiness: 80, thirst: 10, dogBladder: 10, dogFun: 60, wallet: 40
    };
    const vConcessionActive = {
      id: 'v_rest', dogName: 'Coco', ownerName: 'Zoe', fx: 15.5, fy: 19.5, path: [],
      activity: 'RESTING', activeRideStructureId: null, targetStructId: 'st_b3_stand',
      queueStructureId: null, queueSlotIndex: -1, queueWaitSec: 0, queueStallSec: 0,
      stayTimer: 120, actionTimer: 5, happiness: 85, thirst: 10, dogBladder: 10, dogFun: 60, wallet: 40
    };
    const vConcessionQueue = {
      id: 'v_stand_q', dogName: 'Biscuit', ownerName: 'Kai', fx: 15.5, fy: 20.5, path: [],
      activity: 'QUEUING', activeRideStructureId: null, targetStructId: 'st_b3_stand',
      queueStructureId: 'st_b3_stand', queueSlotIndex: 0, queueWaitSec: 3, queueStallSec: 0,
      stayTimer: 120, actionTimer: 0, happiness: 80, thirst: 10, dogBladder: 10, dogFun: 60, wallet: 40
    };
    park.visitors = [vPlaying, vQueuing, vWalking, vConcessionActive, vConcessionQueue];

    assert.equal(hooks.countActiveUsers(park, 'st_b3_slide'), 1);
    assert.equal(hooks.countActiveUsers(park, 'st_b3_stand'), 1);

    // Trigger day rollover Day 120 -> Day 121 (eff = 120d, daily wear = 1.04) with forced breakdown (rng = 0)
    hooks.onNewDay(park, { lifecycleRng: () => 0 });
    assert.equal(state.dayNumber, 121);

    // Breakdown effects: isBroken=true, condition capped at 25 without increasing lower condition
    assert.equal(slide.isBroken, true);
    assert.equal(slide.condition, 25, 'Condition 58.96 after wear must be capped at 25 on breakdown');

    assert.equal(lowCondRide.isBroken, true);
    assert.equal(lowCondRide.condition, 16.96, 'Condition 18 - 1.04 = 16.96 must NOT be raised to 25 on breakdown');

    assert.equal(stand.isBroken, true);
    assert.equal(stand.condition, 25);

    // Queued & walking visitors released cleanly with zero stale queue/target references
    assert.equal(vQueuing.activity, 'ROAMING');
    assert.equal(vQueuing.queueStructureId, null);
    assert.equal(vQueuing.targetStructId, null);
    assert.equal(vWalking.activity, 'ROAMING');
    assert.equal(vWalking.queueStructureId, null);
    assert.equal(vWalking.targetStructId, null);
    assert.equal(vConcessionQueue.activity, 'ROAMING');
    assert.equal(vConcessionQueue.queueStructureId, null);
    assert.equal(vConcessionQueue.targetStructId, null);

    // Active users NOT ejected on either ride or staffed concession
    assert.equal(vPlaying.activity, 'PLAYING');
    assert.equal(vPlaying.activeRideStructureId, 'st_b3_slide');
    assert.equal(hooks.countActiveUsers(park, 'st_b3_slide'), 1);
    assert.equal(vConcessionActive.activity, 'RESTING');
    assert.equal(vConcessionActive.targetStructId, 'st_b3_stand');
    assert.equal(hooks.countActiveUsers(park, 'st_b3_stand'), 1);

    // Broken structure rejects new guest entries
    const entered = hooks.enterStructureNow(vQueuing, slide, park);
    assert.equal(entered, false, 'Broken structure must reject new guest entries');
  } finally {
    env.cleanup();
  }
});

test('S8B-04: Same-day Cleaner visibility (< 70 vs === 70), repair restoration to 100%, and zero duplicate XP/jobs', () => {
  const env = createGameEnv();
  try {
    const { hooks, state, park } = env;
    state.tutorialStep = 12;
    state.tutorialIntroConfirmed = true;
    state.cash = 10000;
    state.simSpeed = 1;
    park.rating = 5.0;

    // 1. Exact threshold check: strictly < 70 (70 is NOT eligible; 69.99 IS eligible)
    assert.equal(hooks.CLEANER_REPAIR_THRESHOLD, 70);
    assert.equal(hooks.structureNeedsRepair({ isBroken: false, condition: 70 }), false);
    assert.equal(hooks.structureNeedsRepair({ isBroken: false, condition: 69.99 }), true);
    assert.equal(hooks.structureNeedsRepair({ isBroken: true, condition: 100 }), true);

    // 2. Place an ageing Puppy Slide near path with a Park Ranger (CLEANER) standing on its interaction tile
    state.dayNumber = 121;
    park.structures = [{
      id: 'st_cleaner_target',
      type: 'PUPPY_SLIDE',
      x: 13,
      y: 13,
      rotation: 0,
      tier: 2,
      waitingTier: 1,
      condition: 70.50, // After Day 122 wear (1.05), drops to 69.45 (< 70)!
      isBroken: false,
      price: 7,
      assignedAttendantId: null,
      usesToday: 0,
      revToday: 0,
      queueAbandonmentsToday: 0,
      totalUses: 10,
      totalRevenue: 70,
      builtDay: 1,
      ageUnknown: false,
      effectiveAgeOriginDay: 1,
      refurbishmentCount: 0,
      lastRefurbishedDay: null,
      refurbishment: null
    }];
    park.litter = [];
    park.visitors = [];
    hooks.rebuildNavCache();
    const interactionTiles = hooks.getNavCache().interactionTilesByStruct.get('st_cleaner_target');
    assert.ok(interactionTiles && interactionTiles.length > 0, 'Target structure must have reachable interaction tiles');
    const spot = interactionTiles[0];

    // Place Cleaner directly on an actual interaction tile of st_cleaner_target
    const cleaner = {
      id: 'emp_ranger_1',
      name: 'Taylor',
      role: 'CLEANER',
      duty: 'REPAIRS',
      level: 1,
      xp: 0,
      morale: 85,
      wage: 30,
      jobsToday: 0,
      totalJobs: 0,
      fx: spot.x + 0.5,
      fy: spot.y + 0.5,
      path: [],
      hiredDay: 1,
      hiredDayUncertain: false
    };
    park.staff = [cleaner];

    // Confirm before rollover: condition 70.50 is NOT eligible for repair
    assert.equal(hooks.structureNeedsRepair(park.structures[0]), false);

    // Advance one tick that crosses dayProgress >= 1 -> triggers onNewDay (calendar wear -> 69.45) AND Cleaner update in the SAME frame!
    state.dayProgress = 0.999;
    hooks.simulateTick(0.5);
    assert.equal(state.dayNumber, 122, 'simulateTick must advance dayNumber to 122');
    assert.equal(state.simSpeed, 1, 'Simulation must remain unpaused on non-month-end day rollover');

    // Cleaner saw the newly worn (< 70) structure in the SAME simulation frame and repaired it to 100!
    const target = park.structures[0];
    assert.equal(target.condition, 100, 'Cleaner must repair newly worn (<70) structure to 100% on the same day');
    assert.equal(target.isBroken, false);
    assert.equal(cleaner.totalJobs, 1, 'Cleaner must record exactly 1 repair job');
    assert.equal(cleaner.jobsToday, 1);
    const xpAfterFirst = cleaner.xp;
    assert.ok(xpAfterFirst > 0, 'Cleaner must receive repair XP once');

    // Subsequent ticks on the same day must NOT duplicate repair, XP, or job completion
    for (let i = 0; i < 5; i++) hooks.simulateTick(0.5);
    assert.equal(cleaner.totalJobs, 1, 'No duplicate repair jobs on subsequent ticks');
    assert.equal(cleaner.xp, xpAfterFirst, 'No duplicate repair XP on subsequent ticks');

    // 3. Same-day Cleaner visibility for a newly broken structure via onNewDay + same-day ticks
    state.dayNumber = 178;
    state.dayProgress = 0.05;
    target.condition = 55;
    target.isBroken = false;
    hooks.onNewDay(park, { lifecycleRng: () => 0 }); // Forced breakdown at Day 179
    assert.equal(state.dayNumber, 179);
    assert.equal(target.isBroken, true);
    assert.equal(target.condition, 25);
    assert.equal(hooks.structureNeedsRepair(target), true);

    // Cleaner dispatches and completes the repair on the exact same in-game day (Day 179)
    for (let tStep = 0; tStep < 30 && target.isBroken; tStep++) {
      hooks.simulateTick(0.5);
    }
    assert.equal(state.dayNumber, 179, 'Repair must complete on the same in-game day');
    assert.equal(target.isBroken, false, 'Cleaner must clear broken state on the same day');
    assert.equal(target.condition, 100, 'Cleaner must restore condition to 100%');
    assert.equal(cleaner.totalJobs, 2, 'Cleaner totalJobs must increment once for the breakdown repair');
  } finally {
    env.cleanup();
  }
});

test('S8B-05: Existing gameplay preservation (usage wear 1.8/tier, revenue, passive amenities, schema v2, SW v56, Android 28/28.0)', () => {
  const env = createGameEnv();
  try {
    const { hooks, state, park, SaveCore } = env;
    state.tutorialStep = 12;
    state.tutorialIntroConfirmed = true;
    state.cash = 1000;
    state.dayNumber = 30;

    // Verify exact usage wear 1.8 / tier across Tiers 1..5 and exact revenue preservation
    for (let tier = 1; tier <= 5; tier++) {
      const s = {
        id: `st_t${tier}`,
        type: 'PUPPY_SLIDE',
        x: 13,
        y: 13,
        rotation: 0,
        tier,
        waitingTier: 1,
        condition: 100,
        isBroken: false,
        price: 10,
        assignedAttendantId: null,
        usesToday: 0,
        revToday: 0,
        queueAbandonmentsToday: 0,
        totalUses: 0,
        totalRevenue: 0,
        builtDay: 1,
        ageUnknown: false,
        effectiveAgeOriginDay: 1,
        refurbishmentCount: 0,
        lastRefurbishedDay: null,
        refurbishment: null
      };
      const v = {
        id: `v_t${tier}`, dogName: 'Pip', ownerName: 'Bo', fx: 14, fy: 14, path: [],
        activity: 'ROAMING', happiness: 80, thirst: 10, dogBladder: 10, dogFun: 50, wallet: 50, stayTimer: 100
      };
      const cashBefore = state.cash;
      const ok = hooks.enterStructureNow(v, s, park);
      assert.equal(ok, true);
      const expectedCond = 100 - (1.8 / tier);
      assert.ok(Math.abs(s.condition - expectedCond) < 1e-9, `Tier ${tier} usage wear must remain exact 1.8/${tier}`);
      assert.equal(state.cash, cashBefore + 10, 'Ride revenue must remain unchanged');
      assert.equal(s.totalUses, 1);
      assert.equal(s.totalRevenue, 10);
    }

    // Schema v2, SW v56, Android 28 / 28.0 unchanged
    assert.equal(SaveCore.SCHEMA_VERSION, 2);
    assert.equal(SaveCore.MAX_SUPPORTED_SCHEMA_VERSION, 2);
    assert.ok(docsSw.includes("CACHE_NAME = 'barkitect-pwa-v56'"));
    assert.ok(rootSw.includes("CACHE_NAME = 'barkitect-pwa-v56'"));
    const gradleSrc = fs.readFileSync(path.join(ROOT, 'app', 'build.gradle.kts'), 'utf8');
    assert.match(gradleSrc, /\bversionCode\s*=\s*28\b/);
    assert.match(gradleSrc, /\bversionName\s*=\s*"28\.0"/);
  } finally {
    env.cleanup();
  }
});

test('S8B-06: 180-Day Deterministic Simulation Benchmark (All 5 Scenarios, seed = 424242)', (t) => {
  function runBenchmarkScenario({
    name,
    days = 180,
    usesPerDay = 0,
    withCleaner = false,
    manualRepairAfterOneDownDay = false,
    rngFactory = () => createSeededLcg(424242),
    refurbishOnDay121 = false
  }) {
    const env = createGameEnv();
    try {
      const { hooks, state, park, AL } = env;
      state.tutorialStep = 12;
      state.tutorialIntroConfirmed = true;
      state.cash = 50000;
      state.dayNumber = 1;
      state.dayProgress = 0;
      state.simSpeed = 1;
      park.rating = 5.0;

      const slide = {
        id: 'bench_slide',
        type: 'PUPPY_SLIDE',
        x: 13,
        y: 13,
        rotation: 0,
        tier: 2,
        waitingTier: 1,
        condition: 100,
        isBroken: false,
        price: 7,
        assignedAttendantId: null,
        usesToday: 0,
        revToday: 0,
        queueAbandonmentsToday: 0,
        totalUses: 0,
        totalRevenue: 0,
        builtDay: 1,
        ageUnknown: false,
        effectiveAgeOriginDay: 1,
        refurbishmentCount: 0,
        lastRefurbishedDay: null,
        refurbishment: null
      };
      park.structures = [slide];
      park.litter = [];
      park.visitors = [];

      const cleaner = withCleaner
        ? {
          id: 'bench_ranger',
          name: 'Ranger Riley',
          role: 'CLEANER',
          duty: 'REPAIRS',
          level: 1,
          xp: 0,
          morale: 90,
          wage: 30,
          jobsToday: 0,
          totalJobs: 0,
          fx: 13.5,
          fy: 12.5,
          path: [],
          hiredDay: 1,
          hiredDayUncertain: false
        }
        : null;
      park.staff = cleaner ? [cleaner] : [];
      hooks.rebuildNavCache();

      const rng = rngFactory();
      const counters = {
        name,
        potentialCalendarWear: 0,
        actualCalendarWear: 0,
        actualUsageWear: 0,
        calendarWearPreventedByFloor: 0,
        daysOperational: 0,
        daysBroken: 0,
        daysRefurbishing: 0,
        ageBreakdownCount: 0,
        cleanerRepairsFirstHalf: 0,
        cleanerRepairsSecondHalf: 0,
        conditionSamples: 0,
        conditionSum: 0,
        refurbQuoteCost: null,
        postRefurbCheck: null
      };

      const dummyGuest = () => ({
        id: 'bench_guest', dogName: 'Scout', ownerName: 'Pat', fx: 14, fy: 14, path: [],
        activity: 'ROAMING', happiness: 85, thirst: 10, dogBladder: 10, dogFun: 60, wallet: 100, stayTimer: 100
      });

      let downDaysSinceBroken = 0;

      for (let step = 1; step <= days; step++) {
        // Day rollover advances state.dayNumber from step -> step + 1 (evaluates eff = step for Day-1 build)
        const targetDay = state.dayNumber + 1;

        // Scenario 5 compatibility: establish Stage 8A refurbishment record on Day 121 (start) and verify Stage 8A completion on Day 125
        if (refurbishOnDay121 && targetDay === 121) {
          const quoteCost = slide.isBroken ? 400 : 365;
          counters.refurbQuoteCost = quoteCost;
          slide.refurbishment = {
            startedDay: 121,
            durationDays: 4,
            completionDay: 125,
            costPaid: quoteCost,
            effectiveAgeAtStart: AL.getEffectiveAgeDays(slide, 121, hooks.CATALOG)
          };
        }
        if (refurbishOnDay121 && targetDay === 125) {
          const usesBefore = slide.totalUses;
          const revBefore = slide.totalRevenue;
          // Exercise Stage 8A load-normalization completion path (no Phase 8C gameplay logic)
          AL.sanitizeStructureLifecycle(slide, 125, hooks.CATALOG);
          counters.postRefurbCheck = {
            condition: slide.condition,
            isBroken: slide.isBroken,
            effectiveAge: AL.getEffectiveAgeDays(slide, 125, hooks.CATALOG),
            builtDay: slide.builtDay,
            chronologicalAge: AL.getChronologicalAgeDays(slide, 125, hooks.CATALOG),
            refurbishmentCount: slide.refurbishmentCount,
            lastRefurbishedDay: slide.lastRefurbishedDay,
            refurbishment: slide.refurbishment,
            usesPreserved: slide.totalUses === usesBefore,
            revenuePreserved: slide.totalRevenue === revBefore
          };
        }

        const wasBrokenBeforeRollover = slide.isBroken;
        const wasRefurbishing = AL.isActivelyRefurbishing(slide, targetDay, hooks.CATALOG);
        const condBeforeRollover = slide.condition;
        const effBeforeRollover = AL.getEffectiveAgeDays(slide, targetDay, hooks.CATALOG);

        // Compute expected wear step for telemetry before calling real onNewDay(park, { lifecycleRng: rng })
        const expectedWear = (!wasBrokenBeforeRollover && !wasRefurbishing)
          ? AL.computeCalendarWearStep(condBeforeRollover, effBeforeRollover)
          : { potentialWear: 0, appliedWear: 0, preventedByFloor: 0, nextCondition: condBeforeRollover };

        hooks.onNewDay(park, { lifecycleRng: rng });
        assert.equal(state.dayNumber, targetDay);

        if (!wasBrokenBeforeRollover && !wasRefurbishing) {
          counters.potentialCalendarWear = round2(counters.potentialCalendarWear + expectedWear.potentialWear);
          counters.actualCalendarWear = round2(counters.actualCalendarWear + expectedWear.appliedWear);
          counters.calendarWearPreventedByFloor = round2(counters.calendarWearPreventedByFloor + expectedWear.preventedByFloor);
        }

        const brokeOnRollover = !wasBrokenBeforeRollover && !wasRefurbishing && slide.isBroken;
        if (brokeOnRollover) {
          counters.ageBreakdownCount += 1;
        }

        // Track operational / broken / refurbishing day status
        if (wasRefurbishing) {
          counters.daysRefurbishing += 1;
          // Closed during refurbishment: 0 usage, 0 Cleaner repairs
          continue;
        }

        if (slide.isBroken) {
          counters.daysBroken += 1;
          downDaysSinceBroken += 1;
          counters.conditionSum += slide.condition;
          counters.conditionSamples += 1;

          if (withCleaner && cleaner && hooks.structureNeedsRepair(slide)) {
            slide.condition = 100;
            slide.isBroken = false;
            downDaysSinceBroken = 0;
            hooks.recordStaffJobCompletion(park, cleaner, 'REPAIR');
            if (step <= 90) counters.cleanerRepairsFirstHalf += 1;
            else counters.cleanerRepairsSecondHalf += 1;
          } else if (manualRepairAfterOneDownDay && downDaysSinceBroken >= 1) {
            // Manual repair after 1 down day
            slide.condition = 100;
            slide.isBroken = false;
            downDaysSinceBroken = 0;
          }
          continue;
        }

        // Operational day
        counters.daysOperational += 1;
        downDaysSinceBroken = 0;

        // Daytime visitor usage via real enterStructureNow
        for (let u = 0; u < usesPerDay; u++) {
          if (slide.isBroken) break;
          const cBefore = slide.condition;
          hooks.enterStructureNow(dummyGuest(), slide, park);
          const delta = Math.max(0, cBefore - slide.condition);
          counters.actualUsageWear = round2(counters.actualUsageWear + delta);
        }

        counters.conditionSum += slide.condition;
        counters.conditionSamples += 1;

        // Cleaner checks structureNeedsRepair (strictly < 70 or isBroken) during the day
        if (withCleaner && cleaner && hooks.structureNeedsRepair(slide)) {
          slide.condition = 100;
          slide.isBroken = false;
          hooks.recordStaffJobCompletion(park, cleaner, 'REPAIR');
          if (step <= 90) counters.cleanerRepairsFirstHalf += 1;
          else counters.cleanerRepairsSecondHalf += 1;
        }
      }

      counters.endCondition = round2(slide.condition);
      counters.endIsBroken = slide.isBroken;
      counters.averageCondition = counters.conditionSamples > 0
        ? round2(counters.conditionSum / counters.conditionSamples)
        : 0;
      counters.cleanerTotalJobs = cleaner ? cleaner.totalJobs : 0;
      counters.cleanerXp = cleaner ? cleaner.xp : 0;
      counters.totalUses = slide.totalUses;
      counters.totalRevenue = slide.totalRevenue;
      return counters;
    } finally {
      env.cleanup();
    }
  }

  // Scenario 1 — Idle structure, no Cleaner (180d, rng = 0.999)
  const s1 = runBenchmarkScenario({
    name: 'Scenario 1 (180d Idle, No Cleaner)',
    days: 180,
    usesPerDay: 0,
    withCleaner: false,
    rngFactory: () => () => 0.999
  });
  t.diagnostic(JSON.stringify(s1));
  assert.equal(s1.actualUsageWear, 0);
  assert.equal(s1.potentialCalendarWear, 138.74);
  assert.equal(s1.actualCalendarWear, 85.00);
  assert.equal(s1.calendarWearPreventedByFloor, 53.74);
  assert.equal(s1.endCondition, 15);
  assert.equal(s1.daysOperational, 180);
  assert.equal(s1.daysBroken, 0);
  assert.equal(s1.daysRefurbishing, 0);
  assert.equal(s1.ageBreakdownCount, 0);

  // Scenario 2 — New structure, high usage, 14-day baseline
  const s2 = runBenchmarkScenario({
    name: 'Scenario 2 (14d Baseline, 4 uses/day, No Cleaner)',
    days: 14,
    usesPerDay: 4,
    withCleaner: false
  });
  t.diagnostic(JSON.stringify(s2));
  assert.equal(s2.actualUsageWear, 50.40);
  assert.equal(s2.potentialCalendarWear, 0.37);
  assert.equal(s2.actualCalendarWear, 0.37);
  assert.equal(s2.calendarWearPreventedByFloor, 0);
  assert.equal(s2.ageBreakdownCount, 0);
  assert.equal(s2.daysOperational, 14);
  assert.equal(s2.daysBroken, 0);
  assert.ok(s2.actualUsageWear / (s2.actualUsageWear + s2.actualCalendarWear) > 0.99, 'Usage wear must exceed 99% of total applied wear in Days 1-14');

  // Scenario 3 — Ageing structure, no Cleaner (180d, 4 uses/day, seeded 424242, manual repair after 1 down day)
  const s3 = runBenchmarkScenario({
    name: 'Scenario 3 (180d Ageing, 4 uses/day, No Cleaner, Seed 424242)',
    days: 180,
    usesPerDay: 4,
    withCleaner: false,
    manualRepairAfterOneDownDay: true
  });
  t.diagnostic(JSON.stringify(s3));
  assert.ok(s3.potentialCalendarWear >= 120 && s3.potentialCalendarWear <= 140, `S3 potentialCalendarWear ${s3.potentialCalendarWear} out of [120, 140]`);
  assert.ok(s3.actualCalendarWear >= 95 && s3.actualCalendarWear <= 130, `S3 actualCalendarWear ${s3.actualCalendarWear} out of [95, 130]`);
  assert.ok(s3.calendarWearPreventedByFloor > 0, `S3 calendarWearPreventedByFloor ${s3.calendarWearPreventedByFloor} must be > 0`);
  assert.ok(s3.actualUsageWear >= 550 && s3.actualUsageWear <= 650, `S3 actualUsageWear ${s3.actualUsageWear} out of [550, 650]`);
  assert.ok(s3.daysOperational >= 165, `S3 daysOperational ${s3.daysOperational} must be >= 165`);
  assert.ok(s3.daysBroken >= 5 && s3.daysBroken <= 15, `S3 daysBroken ${s3.daysBroken} out of [5, 15]`);
  assert.ok(s3.ageBreakdownCount >= 1 && s3.ageBreakdownCount <= 6, `S3 ageBreakdownCount ${s3.ageBreakdownCount} out of [1, 6]`);

  // Scenario 4 — Ageing structure with Cleaner (180d, 4 uses/day, 1 active Park Ranger, seeded 424242)
  const s4 = runBenchmarkScenario({
    name: 'Scenario 4 (180d Ageing, 4 uses/day, With Cleaner, Seed 424242)',
    days: 180,
    usesPerDay: 4,
    withCleaner: true
  });
  t.diagnostic(JSON.stringify(s4));
  assert.equal(s4.potentialCalendarWear, 138.74);
  assert.equal(s4.actualCalendarWear, 138.74);
  assert.equal(s4.calendarWearPreventedByFloor, 0);
  assert.ok(s4.actualUsageWear >= 635 && s4.actualUsageWear <= 650, `S4 actualUsageWear ${s4.actualUsageWear} out of [635, 650]`);
  assert.ok(s4.averageCondition >= 80, `S4 averageCondition ${s4.averageCondition} must be >= 80`);
  assert.ok(s4.daysOperational >= 177, `S4 daysOperational ${s4.daysOperational} must be >= 177`);
  assert.ok(s4.daysBroken <= 3, `S4 daysBroken ${s4.daysBroken} must be <= 3`);
  assert.ok(s4.ageBreakdownCount <= 2, `S4 ageBreakdownCount ${s4.ageBreakdownCount} must be <= 2`);
  assert.ok(s4.ageBreakdownCount < s3.ageBreakdownCount, `S4 breakdowns (${s4.ageBreakdownCount}) must be fewer than S3 (${s3.ageBreakdownCount})`);
  assert.ok(s4.cleanerRepairsSecondHalf > s4.cleanerRepairsFirstHalf, `S4 second-half repairs (${s4.cleanerRepairsSecondHalf}) must exceed first-half (${s4.cleanerRepairsFirstHalf})`);
  assert.ok(s4.cleanerRepairsSecondHalf <= s4.cleanerRepairsFirstHalf * 1.6, `S4 second-half repairs (${s4.cleanerRepairsSecondHalf}) must be <= 1.6x first-half (${s4.cleanerRepairsFirstHalf})`);
  assert.equal(s4.cleanerTotalJobs, s4.cleanerRepairsFirstHalf + s4.cleanerRepairsSecondHalf, 'Cleaner totalJobs must match exact repair count (zero duplicate jobs/XP)');

  // Scenario 5 — Refurbishment compatibility simulation (Stage 8A data model + Stage 8B processor compatibility; no Phase 8C gameplay)
  const s5 = runBenchmarkScenario({
    name: 'Scenario 5 (180d Refurbishment Compatibility on Days 121-125, With Cleaner, Seed 424242)',
    days: 180,
    usesPerDay: 4,
    withCleaner: true,
    refurbishOnDay121: true
  });
  t.diagnostic(JSON.stringify(s5));
  assert.ok(s5.refurbQuoteCost === 365 || s5.refurbQuoteCost === 400);
  assert.equal(s5.daysRefurbishing, 4, 'Must be closed for Days 121-124 (4 days)');
  assert.ok(s5.postRefurbCheck, 'Day 125 Stage 8A completion normalization must execute');
  assert.equal(s5.postRefurbCheck.condition, 100);
  assert.equal(s5.postRefurbCheck.isBroken, false);
  assert.equal(s5.postRefurbCheck.effectiveAge, 0);
  assert.equal(s5.postRefurbCheck.builtDay, 1);
  assert.equal(s5.postRefurbCheck.chronologicalAge, 124);
  assert.equal(s5.postRefurbCheck.refurbishmentCount, 1);
  assert.equal(s5.postRefurbCheck.lastRefurbishedDay, 125);
  assert.equal(s5.postRefurbCheck.refurbishment, null);
  assert.equal(s5.postRefurbCheck.usesPreserved, true);
  assert.equal(s5.postRefurbCheck.revenuePreserved, true);
  assert.ok(s5.potentialCalendarWear < s4.potentialCalendarWear * 0.5, `S5 potentialCalendarWear (${s5.potentialCalendarWear}) must be < 50% of S4 (${s4.potentialCalendarWear})`);
  assert.equal(s5.calendarWearPreventedByFloor, 0);
});



