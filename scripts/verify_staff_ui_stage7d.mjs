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
const docsCss = fs.readFileSync(path.join(DOCS_DIR, 'styles.css'), 'utf8');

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
        `  B.__s7dHooks = {
    getState: () => state,
    CATALOG,
    activePark: () => activePark(),
    rebuildNav: () => rebuildNav(),
    assignAttendants: (p) => assignAttendants(p),
    simulateTick: (dt) => simulateTick(dt),
    enterStructureNow: (v, s, p, opts) => enterStructureNow(v, s, p, opts),
    routeVisitorToEntrance: (v, p, reason) => routeVisitorToEntrance(v, p, reason),
    removeStructureAndCleanup: (p, structId) => removeStructureAndCleanup(p, structId),
    recordStaffJobCompletion: (p, st, jobType) => recordStaffJobCompletion(p, st, jobType),
    staffMarketWage: (st) => staffMarketWage(st),
    staffEffectiveWage: (st) => staffEffectiveWage(st),
    staffMinWage: (st) => staffMinWage(st),
    staffMaxWage: (st) => staffMaxWage(st),
    staffUpgradeCost: (r, l) => staffUpgradeCost(r, l),
    setInspector: (sel) => { state.inspector = sel; },
    renderInspector: () => renderInspector(),
    openModal: (name) => openModal(name),
    closeModal: () => closeModal(),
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
  const hooks = window.Barkitect.__s7dHooks;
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
  state.dayNumber = 10;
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
    hiredDay: overrides.hiredDay || 2,
    hiredDayUncertain: overrides.hiredDayUncertain === true,
    lastFeedbackDay: overrides.lastFeedbackDay || 0,
    lowMoraleDays: overrides.lowMoraleDays || 0,
    criticalMoraleDays: overrides.criticalMoraleDays || 0,
    lastPayRequestDay: overrides.lastPayRequestDay || 0,
    payRequestDeclines: overrides.payRequestDeclines || 0,
    resignationWarningDay: overrides.resignationWarningDay || 0,
    pendingPayRequest: overrides.pendingPayRequest || null,
    recentDialogueIds: overrides.recentDialogueIds || [],
    lastMoraleFactors: overrides.lastMoraleFactors || [],
    moraleHistory: overrides.moraleHistory || [
      { day: 8, morale: 76 },
      { day: 9, morale: 80 },
      { day: 10, morale: 82 }
    ],
    fx: typeof overrides.fx === 'number' ? overrides.fx : 16,
    fy: typeof overrides.fy === 'number' ? overrides.fy : 16,
    path: [],
    pathIdx: 0,
    state: 'IDLE',
    timer: 0,
    workTarget: null,
    assignedStructId: overrides.assignedStructId || null,
    customWage: overrides.customWage ?? null,
    xp: overrides.xp || 0,
    jobsToday: overrides.jobsToday || 0,
    totalJobs: overrides.totalJobs || 0,
    lastLevelUpDay: overrides.lastLevelUpDay || 0
  };
}

function makeStructure(overrides = {}) {
  return {
    id: overrides.id || 's_booth_1',
    type: overrides.type || 'TICKET_KIOSK',
    x: overrides.x ?? 18,
    y: overrides.y ?? 16,
    w: overrides.w ?? 2,
    h: overrides.h ?? 2,
    builtDay: 1,
    condition: overrides.condition ?? 100,
    status: overrides.status || 'OPEN',
    price: overrides.price ?? 8,
    uses: 0,
    todayRevenue: 0,
    assignedStaffId: null,
    queue: [],
    activeVisitors: [],
    serviceCapacity: 2,
    maxQueue: 6
  };
}

function makeVisitor(overrides = {}) {
  return {
    id: overrides.id || 'v_1',
    ownerName: 'Alex',
    dogName: 'Biscuit',
    dogBreed: 'CORGI',
    dogEnergy: 80,
    dogHunger: 40,
    dogHygiene: 80,
    dogSocial: 75,
    happiness: 80,
    cash: 200,
    fx: overrides.fx ?? 18,
    fy: overrides.fy ?? 16,
    path: [],
    pathIdx: 0,
    state: overrides.state || 'WALKING',
    timer: overrides.timer ?? 0,
    targetStructId: overrides.targetStructId ?? null,
    targetPaddockId: null,
    visitedCount: 0,
    leaving: false,
    admitted: true,
    isStaffDog: false,
    servedAttendantId: overrides.servedAttendantId ?? null
  };
}

test('S7D-01: Ordinary completed job refreshes open Staff Inspector live without level-up', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const scooper = makeStaff({
    id: 'st_s7d_1',
    name: 'Milo',
    role: 'SCOOPER',
    level: 1,
    xp: 20,
    jobsToday: 2,
    totalJobs: 6,
    fx: 16,
    fy: 16
  });
  park.staff.push(scooper);
  park.litter.push({ id: 'lit_live_1', fx: 16, fy: 16, createdAt: 0 });

  hooks.setInspector({ kind: 'staff', id: scooper.id });
  hooks.renderInspector();

  assert.equal(document.getElementById('insp-xp-label').textContent, '20 / 100 XP');
  assert.equal(document.getElementById('insp-jobs-today').textContent, '2');
  assert.equal(document.getElementById('insp-total-jobs').textContent, '6');
  assert.equal(document.getElementById('insp-xp-bar-wrap').getAttribute('aria-valuenow'), '20');
  assert.equal(document.getElementById('insp-xp-bar').style.width, '20%');

  // Run real simulation ticks so the Scooper actually picks up the litter
  for (let i = 0; i < 40 && park.litter.length > 0; i++) {
    hooks.simulateTick(0.25);
  }

  assert.equal(park.litter.length, 0, 'Scooper should complete the real litter pickup');
  assert.equal(scooper.xp, 25);
  assert.equal(scooper.level, 1, 'Ordinary job must not level up here');
  assert.equal(document.getElementById('insp-xp-label').textContent, '25 / 100 XP');
  assert.equal(document.getElementById('insp-jobs-today').textContent, '3');
  assert.equal(document.getElementById('insp-total-jobs').textContent, '7');
  assert.equal(document.getElementById('insp-xp-bar-wrap').getAttribute('aria-valuenow'), '25');
  assert.match(document.getElementById('insp-xp-bar-wrap').getAttribute('aria-valuetext'), /25 of 100 XP/);
  assert.equal(document.getElementById('insp-xp-bar').style.width, '25%');
});

test('S7D-02: Ordinary job updates only the matching visible Roster card in place without rebuilding the Roster', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const empA = makeStaff({ id: 'st_emp_a', name: 'Pip', role: 'SCOOPER', level: 1, xp: 10, jobsToday: 1, totalJobs: 3 });
  const empB = makeStaff({ id: 'st_emp_b', name: 'Nora', role: 'CLEANER', level: 2, xp: 120, jobsToday: 4, totalJobs: 18 });
  park.staff.push(empA, empB);

  hooks.openModal('staffRoster');
  const modalBody = document.getElementById('modal-body');
  const cardA = modalBody.querySelector('[data-staff-card="st_emp_a"]');
  const cardB = modalBody.querySelector('[data-staff-card="st_emp_b"]');
  assert.ok(cardA && cardB, 'Both staff cards should be rendered in Roster');

  // Attach identity sentinels to verify no full Roster DOM rebuild happens
  cardA.__s7dSentinel = 'cardA_same_node';
  cardB.__s7dSentinel = 'cardB_same_node';
  const cardBTextBefore = cardB.textContent;

  const res = hooks.recordStaffJobCompletion(park, empA, 'LITTER');
  assert.ok(res && res.awarded === true && res.xpAdded === 5 && !res.leveledUp);

  const cardAAfter = modalBody.querySelector('[data-staff-card="st_emp_a"]');
  const cardBAfter = modalBody.querySelector('[data-staff-card="st_emp_b"]');
  assert.strictEqual(cardAAfter, cardA, 'Target Roster card DOM node must be patched in place');
  assert.strictEqual(cardBAfter, cardB, 'Sibling Roster card DOM node must remain untouched');
  assert.equal(cardAAfter.__s7dSentinel, 'cardA_same_node');
  assert.equal(cardBAfter.__s7dSentinel, 'cardB_same_node');

  assert.match(cardA.querySelector('[data-staff-xp-text]').textContent, /15 \/ 100/);
  assert.equal(cardA.querySelector('[data-staff-jobs]').textContent, 'Jobs: 2 today • 4 lifetime');
  assert.equal(cardA.querySelector('[data-staff-xp-bar]').style.width, '15%');
  assert.equal(cardA.querySelector('[data-staff-xp-wrap]').getAttribute('aria-valuenow'), '15');
  assert.equal(cardB.textContent, cardBTextBefore, 'Unrelated employee card must not change');
});

test('S7D-03: Level-up refreshes Inspector and patches Roster card in place (including Level 4 -> 5 MAX)', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const emp = makeStaff({ id: 'st_lvl_1', name: 'Rowan', role: 'CLEANER', level: 1, xp: 90, jobsToday: 5, totalJobs: 20 });
  park.staff.push(emp);

  // Open BOTH Inspector and Roster simultaneously
  hooks.setInspector({ kind: 'staff', id: emp.id });
  hooks.renderInspector();
  hooks.openModal('staffRoster');

  const cardBefore = document.querySelector('[data-staff-card="st_lvl_1"]');
  assert.ok(cardBefore);
  cardBefore.__s7dKeep = true;

  // Complete a REPAIR (+15 XP -> 105 XP -> Level 2)
  const res1 = hooks.recordStaffJobCompletion(park, emp, 'REPAIR');
  assert.equal(res1.leveledUp, true);
  assert.equal(emp.level, 2);

  // Inspector refreshed for level-up
  assert.match(document.getElementById('insp-title').textContent, /Lvl 2/);
  assert.equal(document.getElementById('insp-xp-label').textContent, '105 / 250 XP');
  assert.equal(document.getElementById('insp-jobs-today').textContent, '6');
  assert.equal(document.getElementById('insp-total-jobs').textContent, '21');
  const nextCost = hooks.staffUpgradeCost('CLEANER', 2);
  assert.match(document.getElementById('insp-train').textContent, new RegExp(`\\$${nextCost}`));
  assert.match(document.getElementById('insp-train-preview').textContent, /Lvl 2 → Lvl 3/);

  // Roster card patched in place without rebuilding the Roster
  const cardAfterLvl2 = document.querySelector('[data-staff-card="st_lvl_1"]');
  assert.strictEqual(cardAfterLvl2, cardBefore, 'Roster card node identity preserved across level-up');
  assert.equal(cardAfterLvl2.__s7dKeep, true);
  assert.equal(cardAfterLvl2.querySelector('[data-staff-level-badge]').textContent, 'Lvl 2');
  assert.match(cardAfterLvl2.querySelector('[data-staff-xp-text]').textContent, /105 \/ 250/);
  assert.match(cardAfterLvl2.querySelector('[data-train-e]').textContent, new RegExp(`\\$${nextCost}`));
  assert.match(cardAfterLvl2.querySelector('[data-train-preview]').textContent, /Lvl 2 → Lvl 3/);
  assert.equal(cardAfterLvl2.querySelector('[data-wage-range]').min, String(hooks.staffMinWage(emp)));
  assert.equal(cardAfterLvl2.querySelector('[data-wage-range]').max, String(hooks.staffMaxWage(emp)));

  // Now advance near Level 5 cap and trigger Level 4 -> 5 promotion
  emp.level = 4;
  emp.xp = 690;
  const resMax = hooks.recordStaffJobCompletion(park, emp, 'REPAIR');
  assert.equal(resMax.leveledUp, true);
  assert.equal(emp.level, 5);
  assert.equal(emp.xp, 700);

  // Inspector MAX state
  assert.match(document.getElementById('insp-title').textContent, /Lvl 5/);
  assert.equal(document.getElementById('insp-xp-label').textContent, 'MAX LEVEL (700 XP)');
  assert.ok(document.getElementById('insp-max-level'), 'Inspector should render MAX pill');
  assert.equal(document.getElementById('insp-train-preview'), null, 'Training preview omitted at Lvl 5');

  // Roster card MAX state patched in place
  const cardAfterMax = document.querySelector('[data-staff-card="st_lvl_1"]');
  assert.strictEqual(cardAfterMax, cardBefore, 'Roster card node identity preserved at Lvl 5');
  assert.equal(cardAfterMax.querySelector('[data-staff-level-badge]').textContent, 'Lvl 5');
  assert.match(cardAfterMax.querySelector('[data-staff-xp-text]').textContent, /Max Level/);
  assert.equal(cardAfterMax.querySelector('[data-train-preview]'), null);
  assert.equal(cardAfterMax.querySelector('[data-train-e]'), null);
  assert.match(cardAfterMax.querySelector('[data-staff-train-slot]').textContent, /MAX/);
});

test('S7D-04: Active Roster slider drag and focused Train button are protected during live level-ups and flush cleanly afterwards', () => {
  const env = createGameEnv();
  const { window, document, hooks } = env;
  const park = setupOpenPark(env);

  const empDrag = makeStaff({ id: 'st_drag', name: 'Toby', role: 'CLEANER', level: 1, xp: 90, customWage: null });
  const empTrainFocus = makeStaff({ id: 'st_focus_btn', name: 'Sora', role: 'CLEANER', level: 4, xp: 690 });
  park.staff.push(empDrag, empTrainFocus);

  hooks.openModal('staffRoster');

  // Case A: User is actively dragging Toby's wage slider when Toby levels up 1 -> 2
  const cardDrag = document.querySelector('[data-staff-card="st_drag"]');
  const slider = cardDrag.querySelector('[data-wage-range="st_drag"]');
  const oldMin = slider.min;
  const oldMax = slider.max;
  slider.focus();
  slider.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
  const draggedVal = String(Number(oldMin) + 2);
  slider.value = draggedVal;
  slider.dispatchEvent(new window.Event('input', { bubbles: true }));

  const lvlRes = hooks.recordStaffJobCompletion(park, empDrag, 'REPAIR');
  assert.equal(lvlRes.leveledUp, true);
  assert.equal(empDrag.level, 2);

  // Level badge, XP, and training preview updated immediately, while active slider was NOT clobbered mid-drag
  assert.equal(cardDrag.querySelector('[data-staff-level-badge]').textContent, 'Lvl 2');
  assert.equal(document.activeElement, slider, 'Focused slider must not lose focus mid-drag');
  assert.equal(slider.min, oldMin, 'Active slider min must be deferred while dragging');
  assert.equal(slider.max, oldMax, 'Active slider max must be deferred while dragging');
  assert.equal(slider.value, draggedVal, 'User dragged value must remain intact during level-up');

  // Once interaction finishes (pointerup + blur), deferred bounds flush cleanly
  slider.dispatchEvent(new window.Event('pointerup', { bubbles: true }));
  slider.blur();
  assert.equal(slider.min, String(hooks.staffMinWage(empDrag)), 'Deferred slider min flushes after interaction finishes');
  assert.equal(slider.max, String(hooks.staffMaxWage(empDrag)), 'Deferred slider max flushes after interaction finishes');
  assert.equal(cardDrag.querySelector('[data-wage-bounds]').textContent, `$${hooks.staffMinWage(empDrag)}–$${hooks.staffMaxWage(empDrag)}`);

  // Case B: User has keyboard focus on Sora's Train button when Sora levels up 4 -> 5
  const cardFocus = document.querySelector('[data-staff-card="st_focus_btn"]');
  const trainBtn = cardFocus.querySelector('[data-train-e="st_focus_btn"]');
  assert.ok(trainBtn);
  trainBtn.focus();
  assert.strictEqual(document.activeElement, trainBtn);

  const maxRes = hooks.recordStaffJobCompletion(park, empTrainFocus, 'REPAIR');
  assert.equal(maxRes.leveledUp, true);
  assert.equal(empTrainFocus.level, 5);

  // Button remains attached and focused with aria-disabled="true" & MAX label
  assert.strictEqual(document.activeElement, trainBtn, 'Focused Train button must not be detached during live promotion');
  assert.equal(trainBtn.getAttribute('aria-disabled'), 'true');
  assert.match(trainBtn.textContent, /MAX/);

  // Blurring flushes the deferred swap to the non-interactive MAX pill
  trainBtn.blur();
  assert.equal(cardFocus.querySelector('[data-train-e="st_focus_btn"]'), null);
  assert.ok(cardFocus.querySelector('.fg-max-pill'), 'MAX pill should replace Train button once focus leaves');
});

test('S7D-05: Multiple employees never cross-update the wrong Inspector or Roster card', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const empA = makeStaff({ id: 'st_multi_a', name: 'Alpha', role: 'SCOOPER', level: 1, xp: 15, jobsToday: 3, totalJobs: 9 });
  const empB = makeStaff({ id: 'st_multi_b', name: 'Beta', role: 'SCOOPER', level: 1, xp: 40, jobsToday: 8, totalJobs: 22 });
  park.staff.push(empA, empB);

  // Inspector shows Alpha while Beta completes a job
  hooks.setInspector({ kind: 'staff', id: empA.id });
  hooks.renderInspector();
  hooks.openModal('staffRoster');

  const cardA = document.querySelector('[data-staff-card="st_multi_a"]');
  const cardB = document.querySelector('[data-staff-card="st_multi_b"]');
  const inspBefore = {
    xp: document.getElementById('insp-xp-label').textContent,
    today: document.getElementById('insp-jobs-today').textContent,
    total: document.getElementById('insp-total-jobs').textContent
  };
  const cardABefore = cardA.innerHTML;

  hooks.recordStaffJobCompletion(park, empB, 'LITTER');

  // Alpha's Inspector & Roster card completely untouched
  assert.equal(document.getElementById('insp-xp-label').textContent, inspBefore.xp);
  assert.equal(document.getElementById('insp-jobs-today').textContent, inspBefore.today);
  assert.equal(document.getElementById('insp-total-jobs').textContent, inspBefore.total);
  assert.equal(cardA.innerHTML, cardABefore);

  // Beta's Roster card updated
  assert.match(cardB.querySelector('[data-staff-xp-text]').textContent, /45 \/ 100/);
  assert.equal(cardB.querySelector('[data-staff-jobs]').textContent, 'Jobs: 9 today • 23 lifetime');
});

test('S7D-06: Dismissal and reassignment prevent stale or misdirected progress updates', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const empFire = makeStaff({ id: 'st_fire_me', name: 'Juno', role: 'SCOOPER', level: 1, xp: 30, jobsToday: 2, totalJobs: 5 });
  const empStay = makeStaff({ id: 'st_stay', name: 'Koda', role: 'CLEANER', level: 1, xp: 50, jobsToday: 1, totalJobs: 4, duty: 'FLOATING' });
  park.staff.push(empFire, empStay);

  hooks.setInspector({ kind: 'staff', id: empFire.id });
  hooks.renderInspector();
  hooks.openModal('staffRoster');

  // Dismiss via Roster button
  const fireBtn = document.querySelector('[data-fire-e="st_fire_me"]');
  assert.ok(fireBtn);
  fireBtn.click();

  assert.equal(park.staff.some((s) => s.id === 'st_fire_me'), false);
  assert.equal(hooks.getState().inspector, null, 'Inspector clears when inspected staff member is dismissed');

  // Late job completion callback referencing dismissed staff object must be ignored cleanly
  const lateRes = hooks.recordStaffJobCompletion(park, empFire, 'LITTER');
  assert.equal(lateRes, null);
  assert.equal(empFire.xp, 30, 'Dismissed staff must not receive late XP');
  assert.equal(empFire.jobsToday, 2);

  // Reassign Cleaner duty via Roster chip, then complete a valid job -> only live cleaner updates cleanly
  const dutyBtn = document.querySelector('[data-set-duty="st_stay"][data-duty="REPAIRS"]');
  assert.ok(dutyBtn);
  dutyBtn.click();
  assert.equal(empStay.duty, 'REPAIRS');

  const stayCard = document.querySelector('[data-staff-card="st_stay"]');
  const resStay = hooks.recordStaffJobCompletion(park, empStay, 'REPAIR');
  assert.equal(resStay.awarded, true);
  assert.equal(resStay.xpAdded, 15);
  assert.match(stayCard.querySelector('[data-staff-xp-text]').textContent, /65 \/ 100/);
  assert.equal(stayCard.querySelector('[data-staff-jobs]').textContent, 'Jobs: 2 today • 5 lifetime');
});

test('S7D-07: Modal transitions and tab switches cause zero stale DOM updates or exceptions', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const emp = makeStaff({ id: 'st_nav', name: 'Lulu', role: 'SCOOPER', level: 1, xp: 10, jobsToday: 0, totalJobs: 0 });
  park.staff.push(emp);

  // 1. Open Roster -> switch to Staff Feedback tab -> complete job
  hooks.openModal('staffRoster');
  const fbTab = document.querySelector('[data-stab="feedback"]');
  assert.ok(fbTab);
  fbTab.click();
  const fbHtmlBefore = document.getElementById('modal-body').innerHTML;

  hooks.recordStaffJobCompletion(park, emp, 'LITTER');
  assert.equal(emp.xp, 15);
  assert.equal(document.getElementById('modal-body').innerHTML, fbHtmlBefore, 'Feedback tab DOM must not be mutated by Roster sync');

  // 2. Switch to unrelated Ledger modal -> complete job
  hooks.openModal('ledger');
  const ledgerHtmlBefore = document.getElementById('modal-body').innerHTML;
  hooks.recordStaffJobCompletion(park, emp, 'LITTER');
  assert.equal(emp.xp, 20);
  assert.equal(document.getElementById('modal-body').innerHTML, ledgerHtmlBefore, 'Ledger modal DOM must not be mutated');

  // 3. Close modal with Inspector hidden -> complete job -> reopen Inspector & Roster -> latest values shown
  hooks.closeModal();
  hooks.setInspector(null);
  hooks.renderInspector();
  hooks.recordStaffJobCompletion(park, emp, 'LITTER');
  assert.equal(emp.xp, 25);
  assert.equal(emp.jobsToday, 3);

  hooks.setInspector({ kind: 'staff', id: emp.id });
  hooks.renderInspector();
  assert.equal(document.getElementById('insp-xp-label').textContent, '25 / 100 XP');
  assert.equal(document.getElementById('insp-jobs-today').textContent, '3');

  // Switch back to Team Roster tab and confirm latest state renders accurately
  hooks.openModal('staffRoster');
  const rosterTab = document.querySelector('[data-stab="roster"]');
  if (rosterTab) rosterTab.click();
  const card = document.querySelector('[data-staff-card="st_nav"]');
  assert.ok(card);
  assert.match(card.querySelector('[data-staff-xp-text]').textContent, /25 \/ 100/);
  assert.equal(card.querySelector('[data-staff-jobs]').textContent, 'Jobs: 3 today • 3 lifetime');
});

test('S7D-08: Interrupted or unsuccessful jobs award zero progress and trigger zero UI updates', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  // 1. Litter vanishes before Scooper arrives
  const scooper = makeStaff({ id: 'st_int_sc', name: 'Bo', role: 'SCOOPER', level: 1, xp: 10, jobsToday: 1, totalJobs: 1, fx: 13, fy: 13 });
  park.staff.push(scooper);
  park.litter.push({ id: 'lit_vanish', fx: 21, fy: 21, createdAt: 0 });

  hooks.setInspector({ kind: 'staff', id: scooper.id });
  hooks.renderInspector();
  hooks.openModal('staffRoster');

  hooks.simulateTick(0.2); // acquires target and starts walking
  park.litter = []; // litter disappears mid-walk
  for (let i = 0; i < 20; i++) hooks.simulateTick(0.25);

  assert.equal(scooper.xp, 10, 'Disappeared litter must award 0 XP');
  assert.equal(scooper.jobsToday, 1);
  assert.equal(document.getElementById('insp-xp-label').textContent, '10 / 100 XP');
  assert.equal(document.querySelector('[data-staff-card="st_int_sc"] [data-staff-jobs]').textContent, 'Jobs: 1 today • 1 lifetime');

  // 2. Structure repaired externally before Cleaner arrives
  const cleaner = makeStaff({ id: 'st_int_cl', name: 'Remi', role: 'CLEANER', level: 1, xp: 20, jobsToday: 0, totalJobs: 2, fx: 13, fy: 15, duty: 'REPAIRS' });
  const brokenStruct = makeStructure({ id: 's_rep_int', type: 'DOG_WASH', x: 20, y: 15, condition: 40 });
  park.staff.push(cleaner);
  park.structures.push(brokenStruct);
  hooks.rebuildNav();
  hooks.openModal('staffRoster');

  hooks.simulateTick(0.2);
  brokenStruct.condition = 100; // repaired externally
  for (let i = 0; i < 20; i++) hooks.simulateTick(0.25);

  assert.equal(cleaner.xp, 20, 'Externally repaired structure must award 0 XP');
  assert.equal(cleaner.jobsToday, 0);
  assert.equal(document.querySelector('[data-staff-card="st_int_cl"] [data-staff-jobs]').textContent, 'Jobs: 0 today • 2 lifetime');

  // 3. Attendant dismissed mid-service receives zero credit when visitor completes service
  const booth = makeStructure({ id: 's_att_booth', type: 'PUPPY_SLIDE', x: 18, y: 18, condition: 100 });
  const att = makeStaff({ id: 'st_int_att', name: 'Gigi', role: 'ATTENDANT', level: 1, xp: 30, jobsToday: 0, totalJobs: 0, fx: 18.5, fy: 17.5 });
  att.assignedStructureId = booth.id;
  booth.assignedAttendantId = att.id;
  const vis = makeVisitor({ id: 'v_int_1', fx: 18, fy: 18 });
  park.structures.push(booth);
  park.staff.push(att);
  park.visitors.push(vis);
  hooks.rebuildNav();
  assert.equal(hooks.enterStructureNow(vis, booth, park), true);

  // Dismiss attendant before visitor finishes service
  park.staff = park.staff.filter((s) => s.id !== att.id);
  booth.assignedAttendantId = null;
  vis.actionTimer = 0.05;
  hooks.simulateTick(0.1);

  assert.equal(att.xp, 30, 'Dismissed attendant must not receive credit after service finishes');
  assert.equal(att.jobsToday, 0);
});

test('S7D-09: Accessibility semantics, non-color indicators, and narrow-phone stacked layout styles are present', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const park = setupOpenPark(env);

  const emp = makeStaff({
    id: 'st_a11y',
    name: 'Mochi',
    role: 'SCOOPER',
    level: 2,
    xp: 140,
    morale: 74,
    moraleHistory: [
      { day: 8, morale: 68 },
      { day: 9, morale: 71 },
      { day: 10, morale: 74 }
    ]
  });
  park.staff.push(emp);

  hooks.setInspector({ kind: 'staff', id: emp.id });
  hooks.renderInspector();
  hooks.openModal('staffRoster');

  // Inspector progressbars & trend accessibility
  const inspXpWrap = document.getElementById('insp-xp-bar-wrap');
  assert.equal(inspXpWrap.getAttribute('role'), 'progressbar');
  assert.equal(inspXpWrap.getAttribute('aria-valuemin'), '0');
  assert.equal(inspXpWrap.getAttribute('aria-valuemax'), '250');
  assert.equal(inspXpWrap.getAttribute('aria-valuenow'), '140');
  assert.ok(inspXpWrap.getAttribute('aria-label').includes('Mochi'));

  const inspMoraleBar = document.querySelector('#insp-body .morale-bar-wrap');
  assert.equal(inspMoraleBar.getAttribute('role'), 'progressbar');
  assert.equal(inspMoraleBar.getAttribute('aria-valuenow'), '74');
  assert.ok(inspMoraleBar.getAttribute('aria-valuetext').includes('74%'));

  const inspTrend = document.getElementById('insp-morale-trend');
  assert.match(inspTrend.textContent, /[↗→↘•]/, 'Trend includes non-color directional glyph');
  assert.match(inspTrend.textContent, /Improving|Stable|Declining|Tracking/, 'Trend includes non-color text label');
  const inspTrendBars = inspTrend.querySelector('.morale-trend-bars');
  assert.equal(inspTrendBars.getAttribute('role'), 'img');
  assert.ok(inspTrendBars.getAttribute('aria-label').length > 0);

  // Roster progressbars & trend accessibility match Inspector
  const rosterCard = document.querySelector('[data-staff-card="st_a11y"]');
  const rosterXpWrap = rosterCard.querySelector('[data-staff-xp-wrap]');
  assert.equal(rosterXpWrap.getAttribute('role'), 'progressbar');
  assert.equal(rosterXpWrap.getAttribute('aria-valuenow'), '140');
  assert.equal(rosterXpWrap.getAttribute('aria-valuemax'), '250');

  const rosterMoraleBar = rosterCard.querySelector('.morale-bar-wrap');
  assert.equal(rosterMoraleBar.getAttribute('role'), 'progressbar');
  assert.equal(rosterMoraleBar.getAttribute('aria-valuenow'), '74');

  const rosterTrendBars = rosterCard.querySelector('.morale-trend-bars');
  assert.equal(rosterTrendBars.getAttribute('role'), 'img');
  assert.ok(rosterTrendBars.getAttribute('aria-label').length > 0);

  // Roster structural classes for phone stacking
  assert.ok(rosterCard.querySelector('.staff-roster-head'));
  assert.ok(rosterCard.querySelector('.staff-roster-actions'));
  assert.ok(rosterCard.querySelector('.staff-roster-wage-row'));

  // CSS rules for narrow phones (<= 599px) stack action buttons cleanly below header
  assert.match(docsCss, /\.staff-roster-head\s*\{/);
  assert.match(docsCss, /\.staff-roster-actions\s*\{/);
  assert.match(docsCss, /@media\s*\(max-width:\s*599px\)[\s\S]*\.staff-roster-head\s*\{[\s\S]*flex-direction:\s*column/);
  assert.match(docsCss, /@media\s*\(max-width:\s*599px\)[\s\S]*\.staff-roster-actions\s*\{[\s\S]*width:\s*100%/);
});

test('S7D-10: Save schema v2, service worker v56 parity, and excluded mechanics remain unchanged', () => {
  const env = createGameEnv();
  const { B } = env;

  assert.equal(B.SaveCore.SCHEMA_VERSION, 2, 'Save schema version must remain v2');
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'docs/sw.js must remain at barkitect-pwa-v56');
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'root sw.js must remain at barkitect-pwa-v56');
  assert.equal(docsSw, rootSw.replace(/'\.\/docs\//g, "'./"), 'root sw.js and docs/sw.js must remain strictly mirrored');
  assert.ok(docsHtml.includes('href="./styles.css"') && rootHtml.includes('href="./docs/styles.css"'), 'root and docs index.html must load docs/styles.css');
  assert.ok(docsHtml.includes('src="./game.js"') && rootHtml.includes('src="./docs/game.js"'), 'root and docs index.html must load docs/game.js');
  assert.ok(docsHtml.includes('id="badge-staff"') && rootHtml.includes('id="badge-staff"'), 'root and docs index.html must share staff HUD entry point');
  assert.ok(docsHtml.includes('id="insp-body"') && rootHtml.includes('id="insp-body"'), 'root and docs index.html must share Inspector body');
  assert.equal(JSON.parse(docsManifest).name, JSON.parse(rootManifest).name, 'manifest names must match between root and docs');

  // XP reward and threshold invariants unchanged
  assert.equal(B.StaffSystem.getXpForJob('SCOOPER', 'LITTER'), 5);
  assert.equal(B.StaffSystem.getXpForJob('CLEANER', 'LITTER'), 5);
  assert.equal(B.StaffSystem.getXpForJob('CLEANER', 'REPAIR'), 15);
  assert.equal(B.StaffSystem.getXpForJob('ATTENDANT', 'GUEST_SERVICE'), 5);
  assert.equal(B.StaffSystem.getXpForJob('TRAINER', 'COACHING'), 0);
  assert.deepEqual(Array.from(B.StaffSystem.STAFF_XP_THRESHOLDS), [0, 100, 250, 450, 700]);
  assert.equal(B.StaffSystem.STAFF_MAX_XP, 700);
});

test('S7D-11: Inactive-park completion callbacks award no XP, no job counts, and no UI updates while active-park completion works normally', () => {
  const env = createGameEnv();
  const { document, hooks } = env;
  const activePark = setupOpenPark(env);
  const state = hooks.getState();

  const otherParkId = Object.keys(state.parks || {}).find((id) => id !== state.activeParkId);
  const inactivePark = otherParkId
    ? state.parks[otherParkId]
    : { id: 'INACTIVE_PARK', staff: [], popups: [], structures: [], litter: [], visitors: [] };
  if (!Array.isArray(inactivePark.staff)) inactivePark.staff = [];
  if (!Array.isArray(inactivePark.popups)) inactivePark.popups = [];
  assert.notStrictEqual(inactivePark, activePark, 'Test requires a distinct non-active park instance');

  // Place a staff member near level-up in the non-active park and another active employee in the active park
  const inactiveEmp = makeStaff({
    id: 'st_inactive_1',
    name: 'Waffles',
    role: 'CLEANER',
    level: 1,
    xp: 95,
    jobsToday: 2,
    totalJobs: 7
  });
  inactivePark.staff.push(inactiveEmp);

  const activeEmp = makeStaff({
    id: 'st_active_1',
    name: 'Clover',
    role: 'SCOOPER',
    level: 1,
    xp: 20,
    jobsToday: 1,
    totalJobs: 4
  });
  activePark.staff.push(activeEmp);

  hooks.setInspector({ kind: 'staff', id: activeEmp.id });
  hooks.renderInspector();
  hooks.openModal('staffRoster');

  const inspXpBefore = document.getElementById('insp-xp-label').textContent;
  const inspTodayBefore = document.getElementById('insp-jobs-today').textContent;
  const rosterCardBefore = document.querySelector('[data-staff-card="st_active_1"]').innerHTML;
  const popupsBefore = inactivePark.popups.length;

  // Late callback targeting the non-active park must be rejected before awardWorkXp()
  const staleRes = hooks.recordStaffJobCompletion(inactivePark, inactiveEmp, 'REPAIR');
  assert.equal(staleRes, null, 'Inactive-park completion must return null');
  assert.equal(inactiveEmp.xp, 95, 'Inactive-park employee must receive 0 XP');
  assert.equal(inactiveEmp.level, 1, 'Inactive-park employee must not level up');
  assert.equal(inactiveEmp.jobsToday, 2, 'Inactive-park employee jobsToday must not increment');
  assert.equal(inactiveEmp.totalJobs, 7, 'Inactive-park employee totalJobs must not increment');
  assert.equal(inactivePark.popups.length, popupsBefore, 'Inactive-park callback must not add popups');
  assert.equal(document.getElementById('insp-xp-label').textContent, inspXpBefore, 'Open Inspector must remain untouched');
  assert.equal(document.getElementById('insp-jobs-today').textContent, inspTodayBefore);
  assert.equal(document.querySelector('[data-staff-card="st_active_1"]').innerHTML, rosterCardBefore, 'Open Roster must remain untouched');

  // Active-park job completion continues to work normally and updates both Inspector and Roster live
  const activeRes = hooks.recordStaffJobCompletion(activePark, activeEmp, 'LITTER');
  assert.ok(activeRes && activeRes.awarded === true && activeRes.xpAdded === 5 && !activeRes.leveledUp);
  assert.equal(activeEmp.xp, 25);
  assert.equal(activeEmp.jobsToday, 2);
  assert.equal(activeEmp.totalJobs, 5);
  assert.equal(document.getElementById('insp-xp-label').textContent, '25 / 100 XP');
  assert.equal(document.getElementById('insp-jobs-today').textContent, '2');
  assert.equal(document.getElementById('insp-total-jobs').textContent, '5');
  assert.match(document.querySelector('[data-staff-card="st_active_1"] [data-staff-xp-text]').textContent, /25 \/ 100/);
  assert.equal(document.querySelector('[data-staff-card="st_active_1"] [data-staff-jobs]').textContent, 'Jobs: 2 today • 5 lifetime');
});

