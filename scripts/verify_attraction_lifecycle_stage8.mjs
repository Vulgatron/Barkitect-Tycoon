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
    activePark: () => activePark(),
    setTool: (t) => setTool(t),
    tapTile: (tx, ty) => {
      const p = activePark();
      const pt = IsoMath.worldToScreen(tx + 0.5, ty + 0.5, 0, p.camera, 1280, 720);
      handleCanvasTap(pt.x, pt.y, 1280, 720);
    },
    normalizeLoadedState: (loaded) => normalizeLoadedState(loaded),
    onNewDay: (park) => onNewDay(park),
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

test('S8A-07: HTML script load order, root/docs parity, unchanged SW in Phase 8A, and zero Phase 8B-8D wear/breakdown side effects', () => {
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

  // 3. Service worker cache version & precache remain untouched in Phase 8A
  assert.ok(docsSw.includes("CACHE_NAME = 'barkitect-pwa-v56'"), 'docs/sw.js must remain at barkitect-pwa-v56 in Phase 8A');
  assert.ok(rootSw.includes("CACHE_NAME = 'barkitect-pwa-v56'"), 'sw.js must remain at barkitect-pwa-v56 in Phase 8A');
  assert.equal(docsSw.includes('attraction_lifecycle.js'), false, 'docs/sw.js precache must not change in Phase 8A');
  assert.equal(rootSw.includes('attraction_lifecycle.js'), false, 'sw.js precache must not change in Phase 8A');

  // 4. Phase 8A scope guard: no calendar wear, breakdown probability, or refurbishment actions exposed or executed
  const env = createGameEnv();
  try {
    const { AL, hooks, state, park } = env;
    assert.equal(typeof AL.computeDailyCalendarWear, 'undefined', 'Phase 8B calendar wear must not exist in Phase 8A');
    assert.equal(typeof AL.computeDailyBreakdownProbability, 'undefined', 'Phase 8B breakdown risk must not exist in Phase 8A');
    assert.equal(typeof AL.computeRefurbishmentQuote, 'undefined', 'Phase 8C refurbishment quote must not exist in Phase 8A');

    // Verify day rollover does not apply calendar wear or age breakdown in Phase 8A
    state.dayNumber = 150;
    park.structures.push({
      id: 'st_old_idle',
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
    });
    hooks.onNewDay(park);
    const oldIdle = park.structures.find((s) => s.id === 'st_old_idle');
    assert.equal(oldIdle.condition, 100, 'Phase 8A day rollover must NOT apply calendar wear');
    assert.equal(oldIdle.isBroken, false, 'Phase 8A day rollover must NOT trigger age breakdowns');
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


