import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

function loadBrowserModules() {
  const sandbox = {
    window: {},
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
    Error
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('docs/nav.js', 'utf8'), sandbox, { filename: 'docs/nav.js' });
  vm.runInContext(fs.readFileSync('docs/save_system.js', 'utf8'), sandbox, { filename: 'docs/save_system.js' });
  return sandbox.Barkitect;
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map
  };
}

function makeSampleState(overrides = {}) {
  return Object.assign({
    cash: 1450,
    dayNumber: 12,
    dayProgress: 0.45,
    simSpeed: 2,
    elapsedSec: 342.5,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    goldenHour: true,
    invertRotation: true,
    oneFingerMode: 'PAN',
    muted: false,
    activeTab: 'fences',
    dockExpanded: true,
    railCollapsed: false,
    tutorialStep: 12,
    tutorialV2: true,
    tutorialIntroConfirmed: true,
    tutorialProgress: { pathsPlaced: 3, fencesPlaced: 8, cameraMoved: true, demoBrokenId: null, priceAdjusted: true },
    tool: { kind: 'structure', type: 'PUPPY_SLIDE' }, // transient — must be stripped
    ghost: { x: 15, y: 15, valid: true }, // transient — must be stripped
    activeModal: 'settings', // transient — must be stripped
    isPhotoMode: true, // transient — must be stripped
    itemRotation: 2,
    photoFilter: 'warm',
    photoGrid: true,
    photoStamp: true,
    savedPhotos: [],
    unreadPhotos: 0,
    parks: {
      NEIGHBORHOOD_MEADOW: {
        parkId: 'NEIGHBORHOOD_MEADOW',
        unlocked: true,
        admissionFee: 18,
        rating: 3.4,
        entranceTile: { x: 17, y: 23 },
        ownedPlots: [{ px: 1, py: 1 }, { px: 2, py: 1 }],
        pathTiles: { '17,22': 2, '17,21': 2 },
        fences: {
          '14,15,H': { x: 14, y: 15, horizontal: true, tier: 2, isGate: false },
          '15,15,H': { x: 15, y: 15, horizontal: true, tier: 2, isGate: true }
        },
        paddocks: [{ id: 'pad_14,15', tiles: ['14,15', '15,15', '14,16', '15,16'], gateEdges: ['15,15,H'], rule: 'SMALL_ONLY' }],
        structures: [{
          id: 'st_1', type: 'PUPPY_SLIDE', x: 18, y: 16, rotation: 1, tier: 3,
          condition: 91.5, isBroken: false, price: 11, assignedAttendantId: 'emp_1',
          usesToday: 5, revToday: 55, totalUses: 42, totalRevenue: 462
        }],
        ridePricePolicies: { PUPPY_SLIDE: { referencePrice: 11, anchorTier: 3, explicitTier5: false } },
        concessionPricePolicies: {},
        staff: [{
          id: 'emp_1', name: 'Amara', role: 'ATTENDANT', level: 2, duty: 'FLOATING',
          morale: 88, lastFeedbackDay: 10, fx: 18.5, fy: 17.5, path: [], animPhase: 0.2,
          assignedStructureId: 'st_1', skinToneIndex: 2, hairStyleIndex: 1, customWage: 62
        }],
        visitors: [{
          id: 'vis_1', profileId: 'gp_1', ownerPersona: 'WEEKEND_EXPLORER',
          dogName: 'Astro', breed: 'Corgi', ownerName: 'Maya', dogSize: 'SMALL',
          fx: 17.5, fy: 21.5, ownerFx: 17.3, ownerFy: 21.7, activity: 'ROAMING',
          path: [], happiness: 92, dogFun: 85, thirst: 18, dogBladder: 25, wallet: 50
        }],
        guestProfiles: [],
        bannedGuests: [],
        totalFinesCollected: 60,
        totalBanFeesCollected: 25,
        litter: [],
        popups: [{ fx: 17.5, fy: 21.5, text: '+$18', color: '#86efac', age: 0.2, maxAge: 1.5 }],
        socialFeed: [],
        unreadSocial: 0,
        unreadStaffFeedback: 0,
        payrollQuartersPaidToday: 2,
        blockedStructureIds: [],
        todayIncome: { admission: 180, rides: 110, shops: 40, fines: 15 },
        todayExpense: { wages: 62, upkeep: 28, builds: 200 },
        payrollLog: [],
        staffFeedbackLog: [],
        pendingMonthlySummary: null,
        monthlySummaryHistory: [],
        pendingBanEscalationProfileId: null,
        history: [{ day: 11, revenue: 310, expense: 90, guests: 14, rating: 3.3 }],
        weather: 'BREEZY',
        forecast: ['SUNNY', 'RAINY', 'CLOUDY'],
        spawnAccumulator: 1.2,
        camera: { centerIsoX: 25, centerIsoY: -12, zoom: 1.4, rotationDegrees: 90, pitchDegrees: 32 }
      },
      LAKESIDE_RETREAT: { parkId: 'LAKESIDE_RETREAT', unlocked: true, ownedPlots: [{ px: 1, py: 1 }], structures: [], staff: [], visitors: [], fences: {}, pathTiles: {}, paddocks: [] },
      DOWNTOWN_ROOFTOP: { parkId: 'DOWNTOWN_ROOFTOP', unlocked: false, ownedPlots: [{ px: 1, py: 1 }], structures: [], staff: [], visitors: [], fences: {}, pathTiles: {}, paddocks: [] }
    }
  }, overrides);
}

test('SaveCore strips transient fields and preserves complete gameplay state in canonical v2 envelope', () => {
  const { SaveCore } = loadBrowserModules();
  const state = makeSampleState();
  const env = SaveCore.createCanonicalEnvelope(state, 7, '2026-12-12T10:30:00.000Z');

  assert.equal(env.format, 'barkitect-tycoon-save');
  assert.equal(env.schemaVersion, 2);
  assert.equal(env.saveSeq, 7);
  assert.equal(env.data.cash, 1450);
  assert.equal(env.data.dayNumber, 12);
  assert.equal(env.data.oneFingerMode, 'PAN');
  assert.equal(env.data.tutorialIntroConfirmed, true);
  assert.equal(env.data.parks.NEIGHBORHOOD_MEADOW.structures[0].tier, 3);
  assert.equal(env.data.parks.NEIGHBORHOOD_MEADOW.staff[0].customWage, 62);
  assert.equal(env.data.parks.NEIGHBORHOOD_MEADOW.visitors[0].dogName, 'Astro');
  assert.equal(env.data.parks.LAKESIDE_RETREAT.unlocked, true);

  // Transient UI/runtime fields must NOT be serialized
  assert.equal('tool' in env.data, false);
  assert.equal('ghost' in env.data, false);
  assert.equal('activeModal' in env.data, false);
  assert.equal('isPhotoMode' in env.data, false);
  assert.equal(env.data.parks.NEIGHBORHOOD_MEADOW.popups.length, 0);
});

test('SaveCore export filename follows BarkitectTycoon_Save_YYYY-MM-DD.json and does not mutate state or saveSeq', () => {
  const { SaveCore } = loadBrowserModules();
  const storage = makeMemoryStorage();
  const ctrl = SaveCore.createPersistenceController({ storage, nativeBridge: null });
  const state = makeSampleState();

  const filename = SaveCore.buildExportFilename(new Date(2026, 11, 12));
  assert.equal(filename, 'BarkitectTycoon_Save_2026-12-12.json');

  const saveRes = ctrl.save(state);
  assert.equal(saveRes.ok, true);
  const seqBefore = ctrl.getCurrentSeq();
  const exported = ctrl.buildPortableExport(state);
  assert.equal(ctrl.getCurrentSeq(), seqBefore);
  assert.match(exported.filename, /^BarkitectTycoon_Save_\d{4}-\d{2}-\d{2}\.json$/);

  const revalidated = SaveCore.validateAndMigrateSavePayload(exported.json);
  assert.equal(revalidated.ok, true);
  assert.equal(revalidated.summary.cash, 1450);
  assert.equal(revalidated.summary.dayNumber, 12);
  assert.equal(revalidated.summary.structureCount, 1);
  assert.equal(revalidated.summary.staffCount, 1);
  assert.equal(revalidated.summary.unlockedParks, 2);
});

test('SaveCore strictly rejects corrupted, malformed, empty, and unsupported future save payloads', () => {
  const { SaveCore } = loadBrowserModules();

  assert.equal(SaveCore.validateAndMigrateSavePayload('').ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload('{broken json').ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload('[]').ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload(JSON.stringify({ format: 'other-game', data: {} })).ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload(JSON.stringify({ format: 'barkitect-tycoon-save', schemaVersion: 99, data: { parks: { NEIGHBORHOOD_MEADOW: {} } } })).ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload(JSON.stringify({ cash: 100 })).ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload(JSON.stringify({ cash: 'not-a-number', parks: { NEIGHBORHOOD_MEADOW: {} } })).ok, false);
  assert.equal(SaveCore.validateAndMigrateSavePayload(JSON.stringify({ cash: 100, parks: { NEIGHBORHOOD_MEADOW: { structures: 'invalid' } } })).ok, false);
});

test('SaveCore migrates v1 flat unified saves and legacy Android parks[] saves cleanly', () => {
  const { SaveCore } = loadBrowserModules();

  // v1 flat unified save (no envelope, old tutorialStep=7)
  const v1Flat = {
    cash: 777,
    dayNumber: 9,
    tutorialStep: 7,
    parks: { NEIGHBORHOOD_MEADOW: { parkId: 'NEIGHBORHOOD_MEADOW', unlocked: true, structures: [] } }
  };
  const v1Res = SaveCore.validateAndMigrateSavePayload(JSON.stringify(v1Flat));
  assert.equal(v1Res.ok, true);
  assert.equal(v1Res.migratedFrom, 'v1-unified');
  assert.equal(v1Res.stateData.cash, 777);
  assert.equal(v1Res.stateData.tutorialStep, 12);
  assert.equal(v1Res.stateData.tutorialIntroConfirmed, true);

  // Legacy native Android franchise array save
  const legacyAndroid = {
    version: 2,
    cash: 2500,
    dayNumber: 44,
    activeParkId: 'meadow',
    oneFingerMode: 'pan',
    onboardingStep: 7,
    parks: [{
      parkId: 'meadow',
      unlocked: true,
      admissionFee: 24,
      rating: 4.1,
      ownedPlots: [{ px: 1, py: 1 }],
      paths: [{ x: 17, y: 22, t: 3 }],
      fences: [{ x: 14, y: 15, a: 'H', t: 2, g: false }],
      structures: [{ id: 's1', type: 'puppy_slide', x: 16, y: 18, rot: 1, tier: 4, cond: 95, price: 14 }],
      staff: [{ id: 'e1', name: 'Ava', role: 'cleaner', level: 3, duty: 'repairs', customWage: 70 }]
    }]
  };
  const legRes = SaveCore.validateAndMigrateSavePayload(JSON.stringify(legacyAndroid));
  assert.equal(legRes.ok, true);
  assert.equal(legRes.migratedFrom, 'legacy-android');
  assert.equal(legRes.stateData.cash, 2500);
  assert.equal(legRes.stateData.oneFingerMode, 'PAN');
  assert.equal(legRes.stateData.parks.NEIGHBORHOOD_MEADOW.structures[0].type, 'PUPPY_SLIDE');
  assert.equal(legRes.stateData.parks.NEIGHBORHOOD_MEADOW.staff[0].customWage, 70);
});

test('PersistenceController coordinates browser backup recovery, Android bridge priority, and clean reset', () => {
  const { SaveCore } = loadBrowserModules();
  const storage = makeMemoryStorage();
  const browserCtrl = SaveCore.createPersistenceController({ storage, nativeBridge: null });

  const s1 = makeSampleState({ cash: 300, dayNumber: 2 });
  const s2 = makeSampleState({ cash: 900, dayNumber: 5 });
  assert.equal(browserCtrl.save(s1).ok, true);
  assert.equal(browserCtrl.save(s2).ok, true);

  // Corrupt primary key; backup recovery should automatically restore s1
  storage.setItem(SaveCore.SAVE_KEY, '{corrupt');
  const recovered = browserCtrl.loadInitial();
  assert.equal(recovered.found, true);
  assert.equal(recovered.recoveredFromBackup, true);
  assert.equal(recovered.stateData.cash, 300);

  // Android native bridge priority + reset clearing both native and browser
  let nativeStored = null;
  let nativeResetCalled = false;
  const fakeNative = {
    loadInitialSaveEnvelope: () => JSON.stringify({
      hasSave: !!nativeStored,
      json: nativeStored,
      migratedFromLegacy: false,
      recoveredFromBackup: false
    }),
    saveUnifiedJson: (j) => { nativeStored = j; return true; },
    saveUnifiedJsonWithForce: (j) => { nativeStored = j; return true; },
    resetUnifiedSave: (j) => { nativeResetCalled = true; nativeStored = j; return true; }
  };
  const nativeCtrl = SaveCore.createPersistenceController({ storage, nativeBridge: fakeNative });
  assert.equal(nativeCtrl.hasNativeBridge(), true);
  assert.equal(nativeCtrl.save(s2).target, 'android-native');
  assert.equal(nativeCtrl.loadInitial().source, 'android-native');
  assert.equal(nativeCtrl.loadInitial().stateData.cash, 900);

  // Clean reset
  const fresh = makeSampleState({ cash: 0, dayNumber: 1, simSpeed: 0, tutorialStep: 0, tutorialIntroConfirmed: false });
  const resetRes = nativeCtrl.resetAllAndSaveFresh(fresh);
  assert.equal(resetRes.ok, true);
  assert.equal(nativeResetCalled, true);
  assert.equal(storage.getItem(SaveCore.SAVE_BACKUP_KEY), null);
  const afterReset = nativeCtrl.loadInitial();
  assert.equal(afterReset.stateData.cash, 0);
  assert.equal(afterReset.stateData.simSpeed, 0);
  assert.equal(afterReset.stateData.tutorialStep, 0);
  assert.equal(afterReset.stateData.tutorialIntroConfirmed, false);
});

test('ParkNav.evaluateGatePrerequisite accurately enforces closed fence loop or 1-gap perimeter before Gate unlock', () => {
  const { ParkNav } = loadBrowserModules();
  const basePark = () => ({
    ownedPlots: [{ px: 1, py: 1 }], // tiles x: 12..23, y: 12..23
    fences: {},
    paddocks: []
  });
  const addFence = (park, x, y, horizontal, isGate = false) => {
    const key = `${x},${y},${horizontal ? 'H' : 'V'}`;
    park.fences[key] = { x, y, horizontal, tier: 1, isGate };
  };

  // 1. Empty park -> locked
  const pEmpty = basePark();
  assert.equal(ParkNav.evaluateGatePrerequisite(pEmpty).unlocked, false);

  // 2. Straight line of 8 fences -> locked (not enclosed)
  const pLine = basePark();
  for (let i = 0; i < 8; i++) addFence(pLine, 13 + i, 15, true);
  assert.equal(ParkNav.evaluateGatePrerequisite(pLine).unlocked, false);

  // 3. 3-sided U-shape around 3x3 (9 fences, 3-tile wide gap) -> locked
  const pWideGap = basePark();
  for (let i = 0; i < 3; i++) {
    addFence(pWideGap, 14 + i, 14, true);  // top
    addFence(pWideGap, 14, 14 + i, false); // left
    addFence(pWideGap, 17, 14 + i, false); // right
  }
  assert.equal(ParkNav.evaluateGatePrerequisite(pWideGap).unlocked, false);

  // 4. Tiny 1x1 and undersized 2x2 closed loops -> locked (minimum 2x3 required)
  const pTiny = basePark();
  addFence(pTiny, 15, 15, true);
  addFence(pTiny, 15, 16, true);
  addFence(pTiny, 15, 15, false);
  addFence(pTiny, 16, 15, false);
  assert.equal(ParkNav.evaluateGatePrerequisite(pTiny).unlocked, false);
  assert.equal(ParkNav.evaluateGatePrerequisite(pTiny).reason, 'too_small');

  const pTwoByTwo = basePark();
  addFence(pTwoByTwo, 14, 14, true);
  addFence(pTwoByTwo, 15, 14, true);
  addFence(pTwoByTwo, 14, 16, true);
  addFence(pTwoByTwo, 15, 16, true);
  addFence(pTwoByTwo, 14, 14, false);
  addFence(pTwoByTwo, 14, 15, false);
  addFence(pTwoByTwo, 16, 14, false);
  addFence(pTwoByTwo, 16, 15, false);
  assert.equal(ParkNav.evaluateGatePrerequisite(pTwoByTwo).unlocked, false);
  assert.equal(ParkNav.evaluateGatePrerequisite(pTwoByTwo).reason, 'too_small');

  // 5. 1-gap 2x3 perimeter (9 solid fences, 1 edge open) -> UNLOCKED!
  const pOneGap = basePark();
  // Box covering 2 cols (14, 15) x 3 rows (14, 15, 16) = 6 tiles
  addFence(pOneGap, 14, 14, true);  // top-left
  addFence(pOneGap, 15, 14, true);  // top-right
  addFence(pOneGap, 14, 17, true);  // bottom-left
  // Leave (15,17,H) open as the 1-tile gate doorway!
  addFence(pOneGap, 14, 14, false); // left-row0
  addFence(pOneGap, 14, 15, false); // left-row1
  addFence(pOneGap, 14, 16, false); // left-row2
  addFence(pOneGap, 16, 14, false); // right-row0
  addFence(pOneGap, 16, 15, false); // right-row1
  addFence(pOneGap, 16, 16, false); // right-row2
  const resOneGap = ParkNav.evaluateGatePrerequisite(pOneGap);
  assert.equal(resOneGap.unlocked, true);
  assert.equal(resOneGap.reason, 'one_gap_perimeter');
  assert.ok(resOneGap.suggestedGateEdges.includes('15,17,H'));

  // 6. Complete closed 2x3 fence loop (10 solid fences) -> UNLOCKED!
  const pClosed = basePark();
  Object.assign(pClosed.fences, pOneGap.fences);
  addFence(pClosed, 15, 17, true);
  const resClosed = ParkNav.evaluateGatePrerequisite(pClosed);
  assert.equal(resClosed.unlocked, true);
  assert.equal(resClosed.reason, 'closed_loop');

  // 7. Existing park with active paddock -> UNLOCKED!
  const pExisting = basePark();
  pExisting.paddocks = [{ id: 'pad_1', tiles: ['14,14', '15,14', '14,15', '15,15', '14,16', '15,16'], gateEdges: ['15,17,H'], rule: 'ALL_DOGS' }];
  const resExisting = ParkNav.evaluateGatePrerequisite(pExisting);
  assert.equal(resExisting.unlocked, true);
  assert.equal(resExisting.reason, 'existing_paddock');
});

test('HTML and JS wiring confirms Step 1 pause, Let\'s Go button, Menu access during tutorial, and safe confirmation modals', () => {
  const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
  const rootHtml = fs.readFileSync('index.html', 'utf8');
  const gameJs = fs.readFileSync('docs/game.js', 'utf8');

  for (const [name, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    assert.ok(html.includes('id="tutorial-confirm-btn"'), `${name} missing Let's Go button`);
    assert.ok(html.includes('id="save-import-file-input"'), `${name} missing hidden save import input`);
    assert.ok(html.includes('save_system.js'), `${name} missing save_system.js script tag`);
  }

  assert.ok(gameJs.includes('function isTutorialIntroPaused()'));
  assert.ok(gameJs.includes('if (isTutorialIntroPaused()) return;'));
  assert.ok(gameJs.includes("if (kind === 'settings' || kind === 'importConfirm' || kind === 'resetConfirm' || kind === 'skipTutorialConfirm') return true;"));
  assert.ok(gameJs.includes("const GATE_LOCKED_MESSAGE = 'Build your park fence before placing the entrance gate.';"));
  assert.ok(gameJs.includes("else if (kind === 'importConfirm')"));
  assert.ok(gameJs.includes("else if (kind === 'resetConfirm')"));
  assert.ok(gameJs.includes('window.BarkitectSaveBridge ='));
  assert.ok(gameJs.includes('handleAndroidBack:'));
});
