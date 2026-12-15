import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const VIEW_W = 1280;
const VIEW_H = 720;

const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

// Inject a non-destructive in-memory QA inspection hook without touching docs/game.js on disk.
const qaHookSnippet = `
  B.__QA__ = {
    getState: () => state,
    getNavCache: () => navCache,
    getPendingHire: () => pendingHireCandidate,
    getHireInFlight: () => hireConfirmInFlight,
    getPendingPayReqStaffId: () => pendingPayRequestStaffId,
    activePark,
    CATALOG,
    ENFORCEMENT,
    PauseManager,
    TutorialGate,
    requestHireStaff,
    hireStaff,
    cancelPendingHire,
    confirmPendingHire,
    openPayRequestModal,
    checkAutoSatisfyPayRequest,
    assignAttendants,
    staffMarketWage,
    staffMinWage,
    staffMaxWage,
    staffEffectiveWage,
    evaluateStaffPay,
    staffEfficiencyMultiplier,
    staffUpgradeCost,
    payrollInstallmentAmount,
    simulateTick,
    onNewDay,
    openModal,
    closeModal,
    renderInspector,
    renderDockStrip,
    updateHud,
    updateBannedBadges,
    rebuildNav,
    saveState,
    exportCurrentSave,
    handleRawImportedSave,
    applyConfirmedImport,
    getUiFilters: () => uiFilters
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__QA__'), 'Failed to attach in-memory QA hook to game.js copy');

function createClassList(initial = []) {
  const set = new Set(initial.filter(Boolean));
  return {
    add(...cls) { cls.forEach((c) => set.add(c)); },
    remove(...cls) { cls.forEach((c) => set.delete(c)); },
    toggle(c, force) {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) set.add(c); else set.delete(c);
      return !!force;
    },
    contains(c) { return set.has(c); },
    toString() { return Array.from(set).join(' '); }
  };
}

function createMockCanvasContext() {
  return {
    save() {}, restore() {}, scale() {}, clearRect() {}, fillRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    ellipse() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {},
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt',
    lineJoin: 'miter', globalAlpha: 1, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic'
  };
}

function createMockElement(tagName, registry, attrs = {}) {
  const listeners = new Map();
  const children = [];
  const dataset = {};
  const classList = createClassList((attrs.class || '').split(/\s+/));
  let _innerHTML = '';
  let _textContent = '';

  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('data-')) {
      const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      dataset[camel] = v;
    }
  }

  const el = {
    tagName: tagName.toUpperCase(),
    id: attrs.id || '',
    className: attrs.class || '',
    classList,
    dataset,
    style: { setProperty() {} },
    disabled: 'disabled' in attrs,
    width: VIEW_W,
    height: VIEW_H,
    value: attrs.value !== undefined ? String(attrs.value) : '',
    min: attrs.min !== undefined ? String(attrs.min) : '',
    max: attrs.max !== undefined ? String(attrs.max) : '',
    onclick: null,
    oninput: null,
    onchange: null,
    children,
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: VIEW_W, height: VIEW_H, right: VIEW_W, bottom: VIEW_H };
    },
    getContext() {
      if (!el._ctx2d) el._ctx2d = createMockCanvasContext();
      return el._ctx2d;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(type, ev = {}) {
      const eventObj = {
        type,
        target: ev.target || el,
        preventDefault() {},
        stopPropagation() {},
        ...ev
      };
      if (type === 'click' && typeof el.onclick === 'function') el.onclick(eventObj);
      if (type === 'input' && typeof el.oninput === 'function') el.oninput(eventObj);
      if (type === 'change' && typeof el.onchange === 'function') el.onchange(eventObj);
      for (const fn of (listeners.get(type) || [])) fn(eventObj);
    },
    click() { el.dispatchEvent('click', { target: el }); },
    querySelectorAll(selector) { return matchSelector(children, selector); },
    querySelector(selector) { return matchSelector(children, selector)[0] || null; },
    get textContent() { return _textContent; },
    set textContent(v) { _textContent = String(v ?? ''); },
    get innerHTML() { return _innerHTML; },
    set innerHTML(html) {
      _innerHTML = String(html || '');
      children.length = 0;
      const tagRe = /<(button|div|span|input)\b([^>]*)>/gi;
      let m;
      while ((m = tagRe.exec(_innerHTML)) !== null) {
        const tag = m[1];
        const rawAttrs = m[2] || '';
        const parsed = {};
        const attrRe = /([a-zA-Z0-9_-]+)="([^"]*)"/g;
        let am;
        while ((am = attrRe.exec(rawAttrs)) !== null) {
          parsed[am[1]] = am[2];
        }
        if (/\bdisabled\b/.test(rawAttrs)) parsed.disabled = 'true';
        const child = createMockElement(tag, registry, parsed);
        children.push(child);
        if (parsed.id) registry.byId.set(parsed.id, child);
      }
    }
  };

  if (el.id) registry.byId.set(el.id, el);
  return el;
}

function matchSelector(list, selector) {
  const out = [];
  const trimmed = selector.trim();
  for (const el of list) {
    let matched = false;
    if (trimmed.startsWith('.')) {
      matched = el.classList.contains(trimmed.slice(1));
    } else if (trimmed.startsWith('[data-')) {
      const m = trimmed.match(/^\[data-([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
      if (m) {
        const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
        matched = m[2] !== undefined ? el.dataset[key] === m[2] : (key in el.dataset);
      }
    } else if (trimmed.includes(' ')) {
      const parts = trimmed.split(/\s+/);
      const last = parts[parts.length - 1];
      matched = matchSelector([el], last).length > 0;
    }
    if (matched) out.push(el);
  }
  return out;
}

function makeSeededRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function bootGame(options = {}) {
  const {
    skipTutorial = true,
    cash = 10000,
    rating = 4.0,
    simSpeed = 1,
    initialStructures = [],
    initialStaff = [],
    initialVisitors = [],
    initialLitter = [],
    useAndroidBridge = true
  } = options;

  const registry = {
    byId: new Map(),
    toolBtns: [],
    sideTabBtns: [],
    modalBtns: [],
    speedBtns: []
  };

  const getOrCreateById = (id, tag = 'div', attrs = {}) => {
    if (!registry.byId.has(id)) {
      createMockElement(tag, registry, { id, ...attrs });
    }
    return registry.byId.get(id);
  };

  getOrCreateById('app', 'div');
  getOrCreateById('park-sky-canvas', 'canvas');
  getOrCreateById('park-gl-canvas', 'canvas');
  getOrCreateById('park-canvas', 'canvas');
  getOrCreateById('toast-banner', 'div', { class: 'hidden' });
  getOrCreateById('move-banner', 'div', { class: 'hidden' });
  getOrCreateById('move-banner-text', 'span');
  getOrCreateById('rotate-ccw-btn', 'button', { class: 'hidden' });
  getOrCreateById('rotate-cw-btn', 'button', { class: 'hidden' });
  getOrCreateById('rotate-cancel-btn', 'button', { class: 'hidden' });
  getOrCreateById('move-done-btn', 'button');
  getOrCreateById('inspector-card', 'section', { class: 'hidden' });
  getOrCreateById('insp-body', 'div');
  getOrCreateById('dock-items-strip', 'div');
  getOrCreateById('compact-tabs-row', 'div');
  getOrCreateById('modal-backdrop', 'div', { class: 'hidden' });
  getOrCreateById('modal-body', 'div');
  getOrCreateById('modal-title', 'h2');
  getOrCreateById('modal-subtitle', 'div');
  getOrCreateById('modal-icon', 'span');
  getOrCreateById('modal-card', 'div');
  getOrCreateById('portrait-rotate-overlay', 'div', { class: 'hidden' });
  getOrCreateById('side-rail', 'aside');
  getOrCreateById('side-rail-pull', 'button', { class: 'hidden' });
  getOrCreateById('rail-pull-dot', 'span', { class: 'hidden' });
  getOrCreateById('badge-staff', 'span');

  for (const t of ['inspect', 'relocate', 'bulldoze']) {
    registry.toolBtns.push(createMockElement('button', registry, { 'data-tool': t }));
  }
  for (const tab of ['paths', 'fences', 'attractions', 'amenities', 'staff', 'land', 'finances']) {
    registry.sideTabBtns.push(createMockElement('button', registry, { 'data-tab': tab }));
  }
  for (const spd of ['0', '1', '2', '3']) {
    registry.speedBtns.push(createMockElement('button', registry, { class: 'speed-btn', 'data-speed': spd }));
  }

  const winListeners = new Map();
  const docListeners = new Map();
  const storageMap = new Map();
  let androidSavedJson = null;
  let androidSaveCalls = 0;

  const mockDocument = {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    getElementById(id) { return getOrCreateById(id); },
    querySelectorAll(sel) {
      if (sel === '[data-tool]') return registry.toolBtns;
      if (sel === '#side-rail [data-tab]') return registry.sideTabBtns;
      if (sel === '[data-modal]') return registry.modalBtns;
      if (sel === '.speed-btn') return registry.speedBtns;
      if (sel === '#dock-items-strip [data-act]') {
        return getOrCreateById('dock-items-strip').querySelectorAll('[data-act]');
      }
      return [];
    },
    querySelector(sel) { return mockDocument.querySelectorAll(sel)[0] || null; },
    createElement(tag) { return createMockElement(tag, registry); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    }
  };

  const mockStorage = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) { storageMap.set(k, String(v)); },
    removeItem(k) { storageMap.delete(k); }
  };

  const mockNative = useAndroidBridge ? {
    loadInitialSaveEnvelope() {
      return JSON.stringify({ hasSave: !!androidSavedJson, json: androidSavedJson, migratedFromLegacy: false, recoveredFromBackup: false });
    },
    saveUnifiedJsonWithForce(json) {
      androidSaveCalls++;
      androidSavedJson = String(json);
      return true;
    },
    saveUnifiedJson(json) {
      androidSaveCalls++;
      androidSavedJson = String(json);
      return true;
    },
    resetUnifiedSave(json) {
      androidSaveCalls++;
      androidSavedJson = String(json);
      return true;
    },
    haptic() {}
  } : undefined;

  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, Number, String, Boolean,
    RegExp, Error, Float32Array, Uint8Array, Uint16Array, Int32Array, URL, Blob,
    innerWidth: VIEW_W,
    innerHeight: VIEW_H,
    devicePixelRatio: 1,
    document: mockDocument,
    localStorage: mockStorage,
    screen: { orientation: { addEventListener() {} } },
    performance: { now: () => Date.now() },
    navigator: { userAgent: 'QA-Audit', vibrate() {} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    scrollTo: () => {},
    AudioContext: undefined,
    webkitAudioContext: undefined,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatchEvent(type, ev = {}) {
      for (const fn of (winListeners.get(type) || [])) fn(ev);
    },
    BarkitectNative: mockNative
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(navSrc, sandbox, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, sandbox, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, sandbox, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, sandbox, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(renderSrc, sandbox, { filename: 'docs/render.js' });
  vm.runInContext(gameSrc, sandbox, { filename: 'docs/game.js' });

  for (const fn of (winListeners.get('DOMContentLoaded') || [])) fn();

  const B = sandbox.Barkitect;
  const QA = B.__QA__;
  const state = QA.getState();
  const park = QA.activePark();

  if (skipTutorial) {
    state.tutorialStep = 12;
    state.tutorialIntroConfirmed = true;
    state.tutorialV2 = true;
    state.simSpeed = simSpeed;
  }
  state.cash = cash;
  park.rating = rating;
  park.structures = JSON.parse(JSON.stringify(initialStructures));
  park.staff = JSON.parse(JSON.stringify(initialStaff));
  park.visitors = JSON.parse(JSON.stringify(initialVisitors));
  park.litter = JSON.parse(JSON.stringify(initialLitter));
  park.todayExpense = { wages: 0, upkeep: 0, builds: 0 };
  park.todayIncome = { admission: 0, rides: 0, shops: 0, fines: 0 };
  park.payrollQuartersPaidToday = 0;
  park.payrollLog = [];
  park.staffFeedbackLog = [];
  park.unreadStaffFeedback = 0;
  park.unreadSocial = 0;
  QA.rebuildNav();
  QA.updateHud();

  return {
    B, QA, state, park, sandbox, registry,
    getEl: (id) => mockDocument.getElementById(id),
    getToast: () => mockDocument.getElementById('toast-banner').textContent,
    getAndroidSavedJson: () => androidSavedJson,
    getAndroidSaveCalls: () => androidSaveCalls,
    resetSaveCalls: () => { androidSaveCalls = 0; },
    storageMap
  };
}

function makeStaff(overrides = {}) {
  return {
    id: overrides.id || 'emp_1',
    name: overrides.name || 'Amina',
    role: overrides.role || 'SCOOPER',
    level: overrides.level ?? 1,
    duty: overrides.duty || 'FLOATING',
    morale: overrides.morale ?? 84,
    personality: overrides.personality || 'CHEERFUL',
    hiredDay: overrides.hiredDay ?? 1,
    lastFeedbackDay: overrides.lastFeedbackDay ?? 0,
    lowMoraleDays: overrides.lowMoraleDays ?? 0,
    criticalMoraleDays: overrides.criticalMoraleDays ?? 0,
    lastPayRequestDay: overrides.lastPayRequestDay ?? 0,
    payRequestDeclines: overrides.payRequestDeclines ?? 0,
    resignationWarningDay: overrides.resignationWarningDay ?? 0,
    pendingPayRequest: overrides.pendingPayRequest ?? null,
    recentDialogueIds: overrides.recentDialogueIds ? [...overrides.recentDialogueIds] : [],
    lastMoraleFactors: overrides.lastMoraleFactors ? [...overrides.lastMoraleFactors] : [],
    fx: overrides.fx ?? 17.5,
    fy: overrides.fy ?? 21.5,
    path: [],
    animPhase: 0,
    assignedStructureId: overrides.assignedStructureId ?? null,
    skinToneIndex: 0,
    hairStyleIndex: 0,
    ...(typeof overrides.customWage === 'number' ? { customWage: overrides.customWage } : {})
  };
}

// ============================================================================
// GROUP A: HIRING & RECRUITMENT
// ============================================================================

test('A1. Successful hiring across all 4 roles deducts exact cost, logs expense, and sets valid defaults', () => {
  const env = bootGame({ cash: 5000 });
  const roles = ['CLEANER', 'SCOOPER', 'ATTENDANT', 'TRAINER'];
  let expectedCash = 5000;
  let expectedBuildExp = 0;

  for (const role of roles) {
    const def = env.QA.CATALOG.STAFF_ROLES[role];
    const opened = env.QA.requestHireStaff(role);
    assert.equal(opened, true);
    const cand = env.QA.getPendingHire();
    assert.ok(cand && cand.role === role && cand.hireCost === def.hire && cand.dailyWage === def.wage);

    const ok = env.QA.confirmPendingHire(cand.token);
    assert.equal(ok, true);
    expectedCash -= def.hire;
    expectedBuildExp += def.hire;
    assert.equal(env.state.cash, expectedCash, `Cash mismatch after hiring ${role}`);
    assert.equal(env.park.todayExpense.builds, expectedBuildExp, `Expense mismatch after hiring ${role}`);

    const emp = env.park.staff.find((s) => s.id === cand.id);
    assert.ok(emp, `Missing hired employee ${role}`);
    assert.equal(emp.morale, 84);
    assert.equal(emp.hiredDay, env.state.dayNumber);
    assert.equal(env.QA.staffEffectiveWage(emp), def.wage);
    assert.ok(env.B.StaffSystem.PERSONALITIES[emp.personality], `Invalid personality ${emp.personality}`);
  }
  assert.equal(env.park.staff.length, 4);
});

test('A2. Hiring cancellation via cancelPendingHire, closeModal, and Android Back causes zero side effects', () => {
  const env = bootGame({ cash: 1000 });

  // 1. Cancel via button
  env.QA.requestHireStaff('CLEANER');
  env.QA.cancelPendingHire();
  assert.equal(env.state.cash, 1000);
  assert.equal(env.park.staff.length, 0);
  assert.equal(env.QA.getPendingHire(), null);

  // 2. Cancel via closeModal (backdrop / X)
  env.QA.requestHireStaff('SCOOPER');
  env.QA.closeModal();
  assert.equal(env.state.cash, 1000);
  assert.equal(env.park.staff.length, 0);
  assert.equal(env.QA.getPendingHire(), null);

  // 3. Cancel via Android Back (returning to staffRoster when launched from there)
  env.QA.openModal('staffRoster');
  env.QA.requestHireStaff('ATTENDANT', 'staffRoster');
  const handled = env.sandbox.BarkitectApp.handleAndroidBack();
  assert.equal(handled, true);
  assert.equal(env.state.cash, 1000);
  assert.equal(env.park.staff.length, 0);
  assert.equal(env.state.activeModal, 'staffRoster');
});

test('A3. Insufficient funds blocks hire confirmation and disables Confirm button with shortfall notice', () => {
  const env = bootGame({ cash: 100 }); // CLEANER costs $200
  env.QA.requestHireStaff('CLEANER');
  const cand = env.QA.getPendingHire();
  const confirmBtn = env.getEl('btn-confirm-hire');
  assert.equal(confirmBtn.disabled, true, 'Confirm button must be disabled when cash < hireCost');
  assert.ok(env.getEl('modal-body').innerHTML.includes('Insufficient Funds'), 'Must explain shortfall');

  const ok = env.QA.confirmPendingHire(cand.token);
  assert.equal(ok, false);
  assert.equal(env.state.cash, 100);
  assert.equal(env.park.staff.length, 0);
});

test('A4. Duplicate hiring prevention blocks rapid double-click and token replay', () => {
  const env = bootGame({ cash: 1000 });
  env.QA.requestHireStaff('SCOOPER'); // $140
  const cand = env.QA.getPendingHire();
  const token = cand.token;

  const first = env.QA.confirmPendingHire(token);
  const second = env.QA.confirmPendingHire(token);
  assert.equal(first, true);
  assert.equal(second, false, 'Replaying hire token must not hire a duplicate');
  assert.equal(env.park.staff.length, 1);
  assert.equal(env.state.cash, 1000 - 140);
});

test('A5. [SM-1] Hire Confirm modal pauses simulation and restores prior speed on cancel or confirm', () => {
  const env = bootGame({ cash: 1000, simSpeed: 2 });
  assert.equal(env.state.simSpeed, 2);

  env.QA.requestHireStaff('SCOOPER');
  assert.equal(env.state.simSpeed, 0, 'Simulation must pause while Hire Confirm modal is open');

  env.QA.cancelPendingHire();
  assert.equal(env.state.simSpeed, 2, 'Simulation speed must restore to 2x after cancelling hire');

  env.QA.requestHireStaff('SCOOPER');
  assert.equal(env.state.simSpeed, 0, 'Simulation must pause on second Hire Confirm');
  const cand = env.QA.getPendingHire();
  env.QA.confirmPendingHire(cand.token);
  assert.equal(env.state.simSpeed, 2, 'Simulation speed must restore to 2x after confirming hire');
});

test('A6. [SM-10] Newly hired Attendants and Trainers receive role-appropriate default duty (not CLEANING)', () => {
  const env = bootGame({ cash: 2000 });
  for (const role of ['ATTENDANT', 'TRAINER']) {
    env.QA.requestHireStaff(role);
    const cand = env.QA.getPendingHire();
    env.QA.confirmPendingHire(cand.token);
    const emp = env.park.staff.find((s) => s.id === cand.id);
    assert.notEqual(emp.duty, 'CLEANING', `${role} should not default to CLEANING duty`);
  }
});

test('A7. Hiring an Attendant immediately assigns them to an unstaffed attendant-requiring ride/stall', () => {
  const env = bootGame({
    cash: 1000,
    initialStructures: [
      { id: 's_treat_1', type: 'TREAT_STAND', x: 16, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 6, assignedAttendantId: null }
    ]
  });
  env.QA.requestHireStaff('ATTENDANT');
  const cand = env.QA.getPendingHire();
  env.QA.confirmPendingHire(cand.token);
  const att = env.park.staff[0];
  assert.equal(att.assignedStructureId, 's_treat_1');
  assert.equal(env.park.structures[0].assignedAttendantId, att.id);
});

// ============================================================================
// GROUP B: WAGES, TRAINING & DAILY PAYROLL
// ============================================================================

test('B8. Quarter-day payroll installments sum accurately to daily wage with zero double-charging', () => {
  const env = bootGame({
    cash: 5000,
    initialStaff: [
      makeStaff({ id: 'e1', role: 'CLEANER', customWage: 49 }), // odd total
      makeStaff({ id: 'e2', role: 'SCOOPER', customWage: 27 }),
      makeStaff({ id: 'e3', role: 'ATTENDANT', customWage: 55 })
    ]
  });
  // Total = 49 + 27 + 55 = 131
  const qSum = [0, 1, 2, 3].reduce((acc, q) => acc + env.QA.payrollInstallmentAmount(131, q), 0);
  assert.equal(qSum, 131);

  // Advance day via 4 ticks (each 0.25 of dayDuration = 37.5s at 1x)
  const quarterSec = env.QA.ENFORCEMENT.DAY_DURATION_SECONDS / 4;
  env.QA.simulateTick(quarterSec + 0.1);
  assert.equal(env.park.payrollQuartersPaidToday, 1);
  env.QA.simulateTick(quarterSec);
  assert.equal(env.park.payrollQuartersPaidToday, 2);
  env.QA.simulateTick(quarterSec);
  assert.equal(env.park.payrollQuartersPaidToday, 3);
  env.QA.simulateTick(quarterSec); // crosses 1.0 -> onNewDay
  assert.equal(env.state.dayNumber, 2);
  assert.equal(env.park.payrollQuartersPaidToday, 0);
  assert.equal(env.park.payrollLog[0].wages, 131);
  const revDay1 = env.park.payrollLog[0].revenue;
  const upkeepDay1 = env.park.payrollLog[0].upkeep;
  const revDay2SoFar = (env.park.todayIncome.admission || 0) + (env.park.todayIncome.rides || 0) + (env.park.todayIncome.shops || 0) + (env.park.todayIncome.fines || 0);
  assert.equal(env.state.cash, 5000 + revDay1 + revDay2SoFar - 131 - upkeepDay1, 'Cash must deduct exact $131 payroll across 4 quarters with zero double-charge');
});

test('B9. Custom wage adjustments stay bounded, persist, and refresh HUD on both +$2 and -$2 in inspector', () => {
  const env = bootGame({
    cash: 1000,
    initialStaff: [makeStaff({ id: 'e_wage', role: 'SCOOPER' })] // market 26, min 16, max 42
  });
  const st = env.park.staff[0];
  env.state.inspector = { kind: 'staff', id: st.id };
  env.QA.renderInspector();

  // Increase wage
  env.getEl('insp-wage-up').click();
  assert.equal(st.customWage, 28);
  assert.equal(env.QA.staffEffectiveWage(st), 28);

  // Decrease wage and verify HUD cash/staff badge updates (SM-6b)
  env.state.cash = 9876; // mutate cash to check whether insp-wage-dn triggers updateHud()
  env.getEl('insp-wage-dn').click();
  assert.equal(st.customWage, 26);
  assert.equal(env.getEl('hud-cash').textContent, '$ 9,876', 'insp-wage-dn must call updateHud() just like insp-wage-up');

  // Verify clamp at min & max
  st.customWage = 1;
  assert.equal(env.QA.staffEffectiveWage(st), env.QA.staffMinWage(st));
  st.customWage = 9999;
  assert.equal(env.QA.staffEffectiveWage(st), env.QA.staffMaxWage(st));
});

test('B10. Wage changes after accepting a pay request apply immediately in next daily payroll', () => {
  const env = bootGame({
    cash: 2000,
    initialStaff: [
      makeStaff({
        id: 'e_raise',
        role: 'CLEANER',
        morale: 42,
        customWage: 36,
        pendingPayRequest: {
          id: 'pr_1', currentWage: 36, requestedWage: 50, pctIncrease: 39,
          reason: 'Below market pay', createdDay: 1, moraleAtRequest: 42
        }
      })
    ]
  });
  const res = env.B.StaffSystem.resolvePayRequest(env.park, 'e_raise', true, 1, {
    catalog: env.QA.CATALOG,
    helpers: {
      staffMarketWage: env.QA.staffMarketWage,
      staffEffectiveWage: env.QA.staffEffectiveWage,
      staffMinWage: env.QA.staffMinWage,
      staffMaxWage: env.QA.staffMaxWage
    }
  });
  assert.equal(res.ok, true);
  assert.equal(env.park.staff[0].customWage, 50);

  env.QA.onNewDay(env.park);
  assert.equal(env.park.payrollLog[0].wages, 50);
  assert.equal(env.state.cash, 2000 - 50);
});

test('B11. Zero payroll deductions occur on days after an employee resigns or is dismissed', () => {
  const env = bootGame({
    cash: 2000,
    initialStaff: [
      makeStaff({
        id: 'e_quit',
        role: 'SCOOPER',
        customWage: 16,
        morale: 10,
        criticalMoraleDays: 3,
        resignationWarningDay: 1
      })
    ]
  });
  env.state.dayNumber = 4;
  // Day 4 rollover: paid for Day 4 ($16), then resigns at end of Day 4
  env.QA.onNewDay(env.park);
  assert.equal(env.park.payrollLog[0].wages, 16);
  assert.equal(env.park.staff.length, 0, 'Employee should have resigned after Day 4');
  const cashAfterQuit = env.state.cash;

  // Day 5 rollover: zero wages deducted
  env.QA.onNewDay(env.park);
  assert.equal(env.park.payrollLog[0].wages, 0);
  assert.equal(env.state.cash, cashAfterQuit, 'No payroll may be deducted after resignation');
});

test('B12. [SM-3] Training a staff member logs cost in todayExpense and keeps customWage unchanged', () => {
  const env = bootGame({
    cash: 2000,
    initialStaff: [makeStaff({ id: 'e_tr', role: 'CLEANER', level: 1, customWage: 44 })]
  });
  const st = env.park.staff[0];
  const cost = env.QA.staffUpgradeCost(st.role, st.level);
  assert.ok(cost > 0);

  env.state.inspector = { kind: 'staff', id: st.id };
  env.QA.renderInspector();
  env.getEl('insp-train').click();

  assert.equal(st.level, 2);
  assert.equal(env.state.cash, 2000 - cost);
  assert.equal(st.customWage, 44, 'Custom wage must stay unchanged after training (Decision 2)');
  assert.equal(env.park.todayExpense.builds, cost, 'Training cost must be logged in park.todayExpense.builds');

  // Also test training from Staff Roster modal
  const cost2 = env.QA.staffUpgradeCost(st.role, st.level);
  env.QA.openModal('staffRoster');
  const trainBtn = env.getEl('modal-body').querySelector('[data-train-e]');
  assert.ok(trainBtn);
  trainBtn.click();
  assert.equal(st.level, 3);
  assert.equal(st.customWage, 44);
  assert.equal(env.park.todayExpense.builds, cost + cost2, 'Roster training cost must also be logged in todayExpense');
});

test('B13. [SM-6a] Wage slider oninput updates live value without destroying modal DOM or spamming saves', () => {
  const env = bootGame({
    cash: 2000,
    initialStaff: [makeStaff({ id: 'e_slide', role: 'CLEANER', customWage: 48 })]
  });
  env.QA.openModal('staffRoster');
  const body = env.getEl('modal-body');
  const sliderBefore = body.querySelector('[data-wage-range]');
  assert.ok(sliderBefore, 'Missing wage slider');

  env.resetSaveCalls();
  sliderBefore.value = '56';
  sliderBefore.dispatchEvent('input');

  const sliderAfter = body.querySelector('[data-wage-range]');
  assert.equal(sliderAfter, sliderBefore, 'oninput must NOT rebuild modal DOM and destroy the active slider element');
  assert.equal(env.getAndroidSaveCalls(), 0, 'oninput should not spam saveState(true) on every drag tick');
  assert.equal(env.park.staff[0].customWage, 56);
});

test('B14. [SM-7] Scoop Crew moves 1.7x faster on waste duty and Dog Trainer boosts dog fun & star rating', () => {
  const env = bootGame({
    cash: 2000,
    initialStaff: [
      makeStaff({ id: 'e_sc', role: 'SCOOPER', fx: 15.5, fy: 18.5, morale: 80 }),
      makeStaff({ id: 'e_cl', role: 'CLEANER', fx: 15.5, fy: 20.5, morale: 80 })
    ]
  });
  env.park.staff[0].path = [{ x: 18, y: 18 }];
  env.park.staff[1].path = [{ x: 18, y: 20 }];
  env.QA.simulateTick(0.5);
  const scooperDist = env.park.staff[0].fx - 15.5;
  const cleanerDist = env.park.staff[1].fx - 15.5;
  assert.ok(
    scooperDist > cleanerDist * 1.45,
    `Scoop Crew should move ~1.7x faster than Ranger (scooper=${scooperDist.toFixed(3)}, ranger=${cleanerDist.toFixed(3)})`
  );

  // Trainer dogFun boost check
  const envTr = bootGame({
    cash: 2000,
    initialStaff: [makeStaff({ id: 'e_tr', role: 'TRAINER', fx: 17.5, fy: 20.5, morale: 85 })],
    initialVisitors: [{
      id: 'v1', profileId: 'gp1', dogName: 'Astro', ownerName: 'Amara', dogSize: 'LARGE',
      fx: 17.5, fy: 20.5, ownerFx: 17.2, ownerFy: 20.7, activity: 'ROAMING',
      path: [], actionTimer: 5, stayTimer: 60, happiness: 70, dogFun: 50, thirst: 10, dogBladder: 10, wallet: 40
    }]
  });
  const startFun = envTr.park.visitors[0].dogFun;
  envTr.QA.simulateTick(2.0);
  assert.ok(envTr.park.visitors[0].dogFun > startFun, `Dog Trainer should boost nearby/park dog fun (was ${startFun}, now ${envTr.park.visitors[0].dogFun})`);
});

// ============================================================================
// GROUP C: MORALE & PERSONALITY EFFECTS
// ============================================================================

test('C15. Morale increases under favorable conditions and remains clamped within [0, 100]', () => {
  const env = bootGame({
    initialStaff: [makeStaff({ id: 'e_ok', role: 'SCOOPER', morale: 92, customWage: 34 })], // generous vs 26
    initialVisitors: Array.from({ length: 6 }, (_, i) => ({ id: `v${i}`, happiness: 88 }))
  });
  env.park.litter = [];
  env.park.weather = 'SUNNY';

  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  env.B.StaffSystem.processDailyStaffUpdate(env.park, 2, { catalog: env.QA.CATALOG, helpers, rng: makeSeededRng(1) });
  assert.ok(env.park.staff[0].morale > 92 && env.park.staff[0].morale <= 100);
  env.B.StaffSystem.processDailyStaffUpdate(env.park, 3, { catalog: env.QA.CATALOG, helpers, rng: makeSeededRng(2) });
  assert.equal(env.park.staff[0].morale, 100, 'Morale must never exceed 100');
});

test('C16. Morale decreases under poor conditions with bounded single-day swing [-14, +12] and floor 0', () => {
  const env = bootGame({
    initialStaff: [makeStaff({ id: 'e_bad', role: 'CLEANER', personality: 'EASILY_FRUSTRATED', morale: 50, customWage: 29 })],
    initialStructures: [
      { id: 's1', type: 'BENCH', x: 15, y: 15, isBroken: true, condition: 10 },
      { id: 's2', type: 'BENCH', x: 16, y: 15, isBroken: true, condition: 10 },
      { id: 's3', type: 'BENCH', x: 17, y: 15, isBroken: true, condition: 10 }
    ],
    initialLitter: Array.from({ length: 10 }, (_, i) => ({ id: `l${i}`, fx: 16, fy: 16 })),
    initialVisitors: Array.from({ length: 5 }, (_, i) => ({ id: `v${i}`, happiness: 30 }))
  });
  env.park.weather = 'HEATWAVE';
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  env.B.StaffSystem.processDailyStaffUpdate(env.park, 2, { catalog: env.QA.CATALOG, helpers, rng: makeSeededRng(3) });
  assert.equal(env.park.staff[0].morale, 36, 'Single-day drop must be capped at -14 (50 -> 36)');

  env.park.staff[0].morale = 5;
  env.B.StaffSystem.processDailyStaffUpdate(env.park, 3, { catalog: env.QA.CATALOG, helpers, rng: makeSeededRng(4) });
  assert.equal(env.park.staff[0].morale, 0, 'Morale must clamp cleanly at 0');
});

test('C17. All 8 personalities produce appropriate morale and wage-sensitivity differentiation', () => {
  const env = bootGame({
    initialVisitors: Array.from({ length: 6 }, (_, i) => ({ id: `v${i}`, happiness: 86 }))
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  const snapBad = env.B.StaffSystem.computeParkSnapshot({
    ...env.park,
    litter: Array.from({ length: 6 }, (_, i) => ({ id: `l${i}`, fx: 15, fy: 15 })),
    visitors: Array.from({ length: 6 }, (_, i) => ({ id: `v${i}`, happiness: 60 }))
  }, env.QA.CATALOG, 5);

  const evalFor = (personality, wage, snap) =>
    env.B.StaffSystem.evaluateEmployeeMoraleFactors(
      makeStaff({ role: 'SCOOPER', personality, customWage: wage }),
      snap,
      helpers
    );

  // Easily Frustrated vs Optimistic under moderate poor conditions & underpay (within [-14, 0] cap)
  const eFrust = evalFor('EASILY_FRUSTRATED', 20, snapBad);
  const eOpt = evalFor('OPTIMISTIC', 20, snapBad);
  assert.ok(eFrust.delta < eOpt.delta, `EASILY_FRUSTRATED (${eFrust.delta}) should drop faster than OPTIMISTIC (${eOpt.delta})`);

  // Ambitious vs Cheerful under moderate underpay in clean park
  const snapClean = env.B.StaffSystem.computeParkSnapshot(env.park, env.QA.CATALOG, 5);
  const eAmb = evalFor('AMBITIOUS', 20, snapClean);
  const eCheer = evalFor('CHEERFUL', 20, snapClean);
  assert.ok(eAmb.delta < eCheer.delta, `AMBITIOUS (${eAmb.delta}) should react more negatively to underpay than CHEERFUL (${eCheer.delta})`);

  // Sociable gains more from happy crowds than Reserved
  const eSoc = evalFor('SOCIABLE', 26, snapClean);
  const eRes = evalFor('RESERVED', 26, snapClean);
  assert.ok(eSoc.delta > eRes.delta, `SOCIABLE (${eSoc.delta}) should gain more morale from happy crowds than RESERVED (${eRes.delta})`);

  // All 8 personalities exist and return valid descriptors
  assert.equal(env.B.StaffSystem.PERSONALITY_IDS.length, 8);
});

test('C18. Morale changes only at daily rollover intervals, not during mid-day ticks', () => {
  const env = bootGame({
    initialStaff: [makeStaff({ id: 'e_int', role: 'SCOOPER', morale: 75, customWage: 16 })],
    initialLitter: Array.from({ length: 10 }, (_, i) => ({ id: `l${i}`, fx: 16, fy: 16 }))
  });
  for (let i = 0; i < 10; i++) env.QA.simulateTick(5.0); // 50s (< 150s day)
  assert.equal(env.state.dayNumber, 1);
  assert.equal(env.park.staff[0].morale, 75, 'Morale should stay constant until daily evaluation');
});

test('C19. [SM-8a] Morale tiers and Fair/Generous pay boundary at ratio === 1.15 are consistent', () => {
  const env = bootGame();
  const st = makeStaff({ id: 'e_b', role: 'CLEANER', level: 1 }); // market = 48
  // Build custom helpers with market=100, actual=115 => exact ratio 1.15
  const payUi = env.QA.evaluateStaffPay({ role: 'CLEANER', level: 1, customWage: 55 }); // 55/48 = 1.1458
  assert.equal(payUi.tier, 'FAIR');

  // Direct exact ratio 1.15 test
  const exactHelpers = {
    staffMarketWage: () => 100,
    staffEffectiveWage: () => 115,
    staffMinWage: () => 60,
    staffMaxWage: () => 160
  };
  const uiEvalExact = 115 / 100; // evaluateStaffPay checks ratio <= 1.15 => FAIR
  assert.equal(uiEvalExact <= 1.15, true);
  const snap = env.B.StaffSystem.computeParkSnapshot(env.park, env.QA.CATALOG, 5);
  const eval115 = env.B.StaffSystem.evaluateEmployeeMoraleFactors(st, snap, exactHelpers);
  const hasGoodPay = eval115.factors.some((f) => f.code === 'good_pay');
  assert.equal(hasGoodPay, false, 'At exact ratio 1.15 (UI Fair Pay), morale engine must not treat pay as Generous');
});

test('C20. Tenure expectation applies after 10+ days when paid below 95% of fair market wage', () => {
  const env = bootGame();
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  const st = makeStaff({ role: 'CLEANER', hiredDay: 1, customWage: 44 }); // 44/48 = 0.916 < 0.95
  const snapDay3 = env.B.StaffSystem.computeParkSnapshot(env.park, env.QA.CATALOG, 3);
  const snapDay12 = env.B.StaffSystem.computeParkSnapshot(env.park, env.QA.CATALOG, 12);
  const e3 = env.B.StaffSystem.evaluateEmployeeMoraleFactors(st, snapDay3, helpers);
  const e12 = env.B.StaffSystem.evaluateEmployeeMoraleFactors(st, snapDay12, helpers);
  assert.ok(e12.factors.some((f) => /Long tenure/i.test(f.label)));
  assert.ok(!e3.factors.some((f) => /Long tenure/i.test(f.label)));
});

// ============================================================================
// GROUP D: PAY NEGOTIATIONS
// ============================================================================

test('D21-D25. Pay request generation, calculation, accept, decline, and cooldown rules', () => {
  const env = bootGame({
    initialLitter: Array.from({ length: 8 }, (_, i) => ({ id: `l${i}`, fx: 16, fy: 16 })),
    initialStaff: [makeStaff({ id: 'e_neg', role: 'SCOOPER', personality: 'AMBITIOUS', morale: 54, customWage: 18 })]
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };

  // Day 2: lowMoraleDays -> 1 (not yet eligible)
  const d2 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 2, { catalog: env.QA.CATALOG, helpers, rng: () => 0.05 });
  assert.equal(d2.payRequests.length, 0);

  // Day 3: lowMoraleDays -> 2 -> request generated
  const d3 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 3, { catalog: env.QA.CATALOG, helpers, rng: () => 0.05 });
  assert.equal(d3.payRequests.length, 1);
  const req = env.park.staff[0].pendingPayRequest;
  assert.ok(req.requestedWage > req.currentWage);
  assert.equal(req.requestedWage % 2, 0, 'Requested wage should match $2 slider step');
  assert.ok(req.requestedWage <= env.QA.staffMaxWage(env.park.staff[0]));
  assert.ok(req.pctIncrease > 0);

  // Day 4: still pending -> zero duplicate requests
  const d4 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 4, { catalog: env.QA.CATALOG, helpers, rng: () => 0.01 });
  assert.equal(d4.payRequests.length, 0);

  // Decline on Day 4: wage unchanged, morale dips but >= 10, no instant quit
  const wageBeforeDecline = env.park.staff[0].customWage;
  const moraleBeforeDecline = env.park.staff[0].morale;
  const dec = env.B.StaffSystem.resolvePayRequest(env.park, 'e_neg', false, 4, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(dec.ok, true);
  assert.equal(env.park.staff[0].customWage, wageBeforeDecline);
  assert.ok(env.park.staff[0].morale < moraleBeforeDecline && env.park.staff[0].morale >= 10);
  assert.equal(env.park.staff[0].payRequestDeclines, 1);
  assert.equal(env.park.staff.length, 1);

  // Cooldown check: AMBITIOUS cooldown is 4 days -> Days 5, 6, 7 must NOT generate a request
  env.park.staff[0].morale = 45;
  env.park.staff[0].lowMoraleDays = 5;
  for (const day of [5, 6, 7]) {
    const r = env.B.StaffSystem.processDailyStaffUpdate(env.park, day, { catalog: env.QA.CATALOG, helpers, rng: () => 0.01 });
    assert.equal(r.payRequests.length, 0, `Cooldown must block pay request on Day ${day}`);
  }

  // Day 8 (4 days after Day 4): eligible again -> accept
  env.park.staff[0].morale = 45;
  const d8 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 8, { catalog: env.QA.CATALOG, helpers, rng: () => 0.01 });
  assert.equal(d8.payRequests.length, 1);
  const reqWage = env.park.staff[0].pendingPayRequest.requestedWage;
  const mBeforeAcc = env.park.staff[0].morale;
  const acc = env.B.StaffSystem.resolvePayRequest(env.park, 'e_neg', true, 8, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(acc.ok, true);
  assert.equal(env.park.staff[0].customWage, reqWage);
  assert.ok(env.park.staff[0].morale >= mBeforeAcc + 12);
  assert.equal(env.park.staff[0].lowMoraleDays, 0);
  assert.equal(env.park.staff[0].pendingPayRequest, null);
});

test('D26. [SM-1] Pay Request modal pauses simulation and restores prior speed on Accept, Decline, or Close', () => {
  const env = bootGame({
    simSpeed: 3,
    initialStaff: [
      makeStaff({
        id: 'e_prp',
        role: 'CLEANER',
        morale: 42,
        customWage: 36,
        pendingPayRequest: {
          id: 'pr_pause', currentWage: 36, requestedWage: 48, pctIncrease: 33,
          reason: 'Underpaid', createdDay: 2, moraleAtRequest: 42
        }
      })
    ]
  });
  assert.equal(env.state.simSpeed, 3);
  env.QA.openPayRequestModal('e_prp');
  assert.equal(env.state.simSpeed, 0, 'Simulation must pause while Pay Request modal is open');

  env.QA.closeModal();
  assert.equal(env.state.simSpeed, 3, 'Closing Pay Request modal must restore speed to 3x');

  env.QA.openPayRequestModal('e_prp');
  assert.equal(env.state.simSpeed, 0);
  env.getEl('btn-accept-payreq').click();
  assert.equal(env.state.simSpeed, 3, 'Accepting Pay Request must restore speed to 3x');
});

test('D27. [SM-2 & SM-8b] Manually raising wage ABOVE pendingPayRequest does NOT clobber higher wage down', () => {
  const env = bootGame({
    initialStaff: [
      makeStaff({
        id: 'e_clobber',
        role: 'CLEANER',
        morale: 45,
        customWage: 36,
        pendingPayRequest: {
          id: 'pr_c', currentWage: 36, requestedWage: 48, pctIncrease: 33,
          reason: 'Underpaid', createdDay: 2, moraleAtRequest: 45
        }
      })
    ]
  });
  const st = env.park.staff[0];
  // Player manually sets wage to $60 (higher than requested $48)
  st.customWage = 60;
  env.QA.checkAutoSatisfyPayRequest(env.park, st);
  assert.equal(st.pendingPayRequest, null, 'Pending request should be satisfied');
  assert.equal(st.customWage, 60, 'Auto-satisfy must NEVER overwrite player wage ($60) back down to requestedWage ($48)');
});

// ============================================================================
// GROUP E: RESIGNATIONS, WARNINGS & REFERENCE CLEANUP
// ============================================================================

test('E28. Critical morale issues warning first (day 2), preserves recovery window, then resigns (day 4)', () => {
  const env = bootGame({
    initialStaff: [makeStaff({ id: 'e_res', role: 'CLEANER', morale: 14, customWage: 29, personality: 'EASILY_FRUSTRATED' })]
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  const r2 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 2, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(r2.warnings.length, 0);
  assert.equal(r2.resignations.length, 0);

  const r3 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 3, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(r3.warnings.length, 1);
  assert.equal(r3.resignations.length, 0);
  assert.equal(env.park.staff[0].resignationWarningDay, 3);

  const r4 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 4, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(r4.resignations.length, 0);

  const r5 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 5, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(r5.resignations.length, 1);
  assert.equal(env.park.staff.length, 0);
});

test('E29. [SM-4a] Accepting a pay request clears active resignationWarningDay even if morale rises into 20-29%', () => {
  const env = bootGame({
    initialStaff: [
      makeStaff({
        id: 'e_rec',
        role: 'SCOOPER',
        morale: 8,
        customWage: 20,
        criticalMoraleDays: 2,
        resignationWarningDay: 4,
        pendingPayRequest: {
          id: 'pr_rec', currentWage: 20, requestedWage: 22, pctIncrease: 10,
          reason: 'Underpaid', createdDay: 3, moraleAtRequest: 8
        }
      })
    ]
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  const res = env.B.StaffSystem.resolvePayRequest(env.park, 'e_rec', true, 5, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.equal(res.ok, true);
  assert.ok(env.park.staff[0].morale >= 20 && env.park.staff[0].morale < 30, `Expected morale in 20..29%, got ${env.park.staff[0].morale}`);
  assert.equal(env.park.staff[0].resignationWarningDay, 0, 'Approving an employee pay request must clear resignationWarningDay');
});

test('E30. [SM-4b] Morale bouncing into 20-29% after a warning does not desync warning and critical counters', () => {
  const env = bootGame({
    initialStaff: [
      makeStaff({
        id: 'e_bounce',
        role: 'CLEANER',
        morale: 18,
        customWage: 29,
        criticalMoraleDays: 2,
        resignationWarningDay: 4
      })
    ]
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  // Simulate a 1-day bounce to 22% (generous pay for 1 day)
  env.park.staff[0].customWage = 60;
  env.B.StaffSystem.processDailyStaffUpdate(env.park, 5, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  assert.ok(env.park.staff[0].morale >= 20 && env.park.staff[0].morale < 30);

  // Drop back to severely underpaid -> falls below 20% again
  env.park.staff[0].customWage = 29;
  const r6 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 6, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  const r7 = env.B.StaffSystem.processDailyStaffUpdate(env.park, 7, { catalog: env.QA.CATALOG, helpers, rng: () => 0.5 });
  // After returning to critical for 2 days with prior warning, should either re-warn or resign cleanly within 2 days—not stay silent!
  assert.ok(
    r6.warnings.length + r7.warnings.length + r6.resignations.length + r7.resignations.length >= 1,
    'Employee dropping back into critical morale after a 20-29% bounce must not stall silently without warning or resignation'
  );
});

test('E31. [SM-4c] Resigning employee cleans up structure assignment, reassigns backup, clears inspector & pendingPayRequest modal', () => {
  const env = bootGame({
    initialStructures: [
      { id: 'r1', type: 'PUPPY_SLIDE', x: 16, y: 16, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 7, assignedAttendantId: 'att_quit' }
    ],
    initialStaff: [
      makeStaff({
        id: 'att_quit', role: 'ATTENDANT', customWage: 33, morale: 10,
        criticalMoraleDays: 3, resignationWarningDay: 1, assignedStructureId: 'r1',
        pendingPayRequest: { id: 'pr_q', currentWage: 33, requestedWage: 55, pctIncrease: 67, reason: 'Underpaid', createdDay: 1, moraleAtRequest: 10 }
      }),
      makeStaff({ id: 'att_bak', role: 'ATTENDANT', customWage: 55, morale: 85, assignedStructureId: null })
    ]
  });
  env.state.dayNumber = 4;
  env.state.inspector = { kind: 'staff', id: 'att_quit' };
  env.QA.openPayRequestModal('att_quit');
  assert.equal(env.state.activeModal, 'staffPayRequest');

  env.QA.onNewDay(env.park);
  assert.equal(env.park.staff.some((s) => s.id === 'att_quit'), false);
  assert.equal(env.park.structures[0].assignedAttendantId, 'att_bak', 'Backup attendant must take over structure');
  assert.equal(env.state.inspector, null, 'Inspector pointing to resigned employee must be cleared');
  assert.equal(env.QA.getPendingPayReqStaffId(), null, 'pendingPayRequestStaffId must be cleared on resignation');
  assert.notEqual(env.state.activeModal, 'staffPayRequest', 'Open pay request modal for resigned staff must close');
});

test('E32. [SM-5] Dismissing staff from Staff Roster clears inspector, pendingPayRequestStaffId, and structure links', () => {
  const env = bootGame({
    initialStructures: [
      { id: 'r1', type: 'TREAT_STAND', x: 16, y: 16, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 6, assignedAttendantId: 'att_1' }
    ],
    initialStaff: [
      makeStaff({ id: 'att_1', role: 'ATTENDANT', assignedStructureId: 'r1' })
    ]
  });
  env.state.inspector = { kind: 'staff', id: 'att_1' };
  env.QA.openModal('staffRoster');
  const fireBtn = env.getEl('modal-body').querySelector('[data-fire-e]');
  assert.ok(fireBtn);
  fireBtn.click();

  assert.equal(env.park.staff.length, 0);
  assert.equal(env.park.structures[0].assignedAttendantId, null);
  assert.equal(env.state.inspector, null, 'Dismissing inspected employee from Staff Roster must clear state.inspector');
});

test('E33. [SM-9] Staff alerts update #badge-staff AND light up collapsed side-rail #rail-pull-dot', () => {
  const env = bootGame({
    initialStaff: [
      makeStaff({
        id: 'e_alert', role: 'CLEANER', morale: 18, resignationWarningDay: 3
      })
    ]
  });
  env.QA.updateHud();
  assert.equal(env.getEl('badge-staff').textContent, '!1');
  assert.equal(env.getEl('badge-staff').classList.contains('alert'), true);
  assert.equal(env.getEl('rail-pull-dot').classList.contains('hidden'), false);
  // Triggering updateBannedBadges (e.g., on fine/appeal) must NOT wipe out the staff alert dot!
  env.QA.updateBannedBadges(env.park);
  assert.equal(
    env.getEl('rail-pull-dot').classList.contains('hidden'),
    false,
    'updateBannedBadges must preserve collapsed side-rail #rail-pull-dot when urgent staff alerts exist'
  );
});

// ============================================================================
// GROUP F: STAFF DIALOGUE & FEEDBACK
// ============================================================================

test('F34. Dialogue matches employee role across all 4 roles x 5 categories with clean token interpolation', () => {
  const env = bootGame();
  const SS = env.B.StaffSystem;
  const ctx = {
    wage: 32, fair: 48, litter: 7, broken: 2, guests: 15,
    weatherLabel: 'rainy', parkName: 'Neighborhood Meadow', rating: '3.8', daysEmployed: 12, staffName: 'Amina'
  };
  for (const role of ['CLEANER', 'SCOOPER', 'ATTENDANT', 'TRAINER']) {
    for (const cat of ['POSITIVE', 'NEGATIVE', 'NEUTRAL', 'URGENT', 'CAREER']) {
      const st = makeStaff({ role });
      const res = SS.selectDialogueLine(st, cat, ctx, { rng: makeSeededRng(77) });
      assert.ok(res.id.startsWith(`${role.toLowerCase()}_${cat.toLowerCase()}_`), `Expected role/cat match, got ${res.id}`);
      assert.ok(!res.text.includes('{') && !res.text.includes('}'), `Uninterpolated token in ${res.text}`);
    }
  }
});

test('F35. Dialogue sub-context reflects live park circumstances (underpaid, litter, repairs, staffing, good_pay)', () => {
  const env = bootGame();
  const SS = env.B.StaffSystem;
  const ctx = { wage: 20, fair: 48, litter: 9, broken: 3, guests: 18, weatherLabel: 'sunny', parkName: 'Meadow', rating: '4.2', daysEmployed: 5, staffName: 'Amina' };

  const stC = makeStaff({ role: 'CLEANER' });
  const rRep = SS.selectDialogueLine(stC, 'NEGATIVE', ctx, { sub: 'repairs', rng: () => 0.2 });
  assert.ok(/repair|wrench|broken|worn|maintenance|scuffed/i.test(rRep.text), `Expected repair line, got: ${rRep.text}`);

  const stS = makeStaff({ role: 'SCOOPER' });
  const rLit = SS.selectDialogueLine(stS, 'URGENT', ctx, { sub: 'litter', rng: () => 0.2 });
  assert.ok(/mess|waste|sanitation|hygiene|cleanliness/i.test(rLit.text), `Expected litter urgent line, got: ${rLit.text}`);

  const stA = makeStaff({ role: 'ATTENDANT' });
  const rPay = SS.selectDialogueLine(stA, 'POSITIVE', { ...ctx, wage: 70 }, { sub: 'good_pay', rng: () => 0.2 });
  assert.ok(rPay.text.includes('$70/day'), `Expected good_pay line with wage, got: ${rPay.text}`);
});

test('F36. Personality tone tags measurably influence dialogue selection', () => {
  const env = bootGame();
  const SS = env.B.StaffSystem;
  const ctx = { wage: 48, fair: 48, litter: 0, broken: 0, guests: 10, weatherLabel: 'sunny', parkName: 'Meadow', rating: '4.5', daysEmployed: 10, staffName: 'Yuki' };

  let careerTagHitsAmbitious = 0;
  let careerTagHitsOptimistic = 0;
  const libPos = SS.DIALOGUE_LIBRARY.CLEANER.POSITIVE;

  const rngA = makeSeededRng(98765);
  const rngB = makeSeededRng(98765);
  for (let i = 0; i < 200; i++) {
    const stAmb = makeStaff({ role: 'CLEANER', personality: 'AMBITIOUS', recentDialogueIds: [] });
    const stOpt = makeStaff({ role: 'CLEANER', personality: 'OPTIMISTIC', recentDialogueIds: [] });
    const lAmb = libPos.find((x) => x.id === SS.selectDialogueLine(stAmb, 'POSITIVE', ctx, { rng: rngA }).id);
    const lOpt = libPos.find((x) => x.id === SS.selectDialogueLine(stOpt, 'POSITIVE', ctx, { rng: rngB }).id);
    if (lAmb && lAmb.tags.includes('career')) careerTagHitsAmbitious++;
    if (lOpt && lOpt.tags.includes('career')) careerTagHitsOptimistic++;
  }
  assert.ok(careerTagHitsAmbitious > careerTagHitsOptimistic, `AMBITIOUS (${careerTagHitsAmbitious}) should pick career-tagged lines more often than OPTIMISTIC (${careerTagHitsOptimistic})`);
});

test('F37. Anti-repetition avoids back-to-back repeats and caps recentDialogueIds at 14', () => {
  const env = bootGame();
  const SS = env.B.StaffSystem;
  const st = makeStaff({ role: 'TRAINER', personality: 'SOCIABLE' });
  const ctx = { wage: 70, fair: 70, litter: 0, broken: 0, guests: 10, weatherLabel: 'sunny', parkName: 'Meadow', rating: '4.5', daysEmployed: 6, staffName: 'Zara' };
  const rng = makeSeededRng(42);
  const picks = [];
  for (let i = 0; i < 18; i++) {
    picks.push(SS.selectDialogueLine(st, 'NEUTRAL', ctx, { rng }).id);
  }
  // First 12 from a 12-line pool must all be distinct
  assert.equal(new Set(picks.slice(0, 12)).size, 12, 'First 12 lines from a 12-line pool must not repeat');
  // Zero immediate back-to-back repeats across all 18
  for (let i = 1; i < picks.length; i++) {
    assert.notEqual(picks[i], picks[i - 1], `Back-to-back repeat at index ${i}: ${picks[i]}`);
  }
  assert.equal(st.recentDialogueIds.length, 14, 'recentDialogueIds must cap at 14');
});

test('F38. Urgent staff warnings are flagged urgent, increment unread counter, and feedback log caps at 48', () => {
  const env = bootGame({
    initialLitter: Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, fx: 16, fy: 16 })),
    initialStaff: [makeStaff({ id: 'e_fb', role: 'SCOOPER', morale: 65, customWage: 26 })]
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  env.B.StaffSystem.processDailyStaffUpdate(env.park, 3, { catalog: env.QA.CATALOG, helpers, rng: makeSeededRng(9) });
  assert.ok(env.park.staffFeedbackLog.length >= 1);
  assert.equal(env.park.staffFeedbackLog[0].urgent, true);
  assert.equal(env.park.staffFeedbackLog[0].category, 'URGENT');
  assert.ok(env.park.unreadStaffFeedback >= 1);

  // Opening feedback tab clears unreadStaffFeedback
  env.QA.getUiFilters().staffTab = 'feedback';
  env.QA.openModal('staffRoster');
  assert.equal(env.park.unreadStaffFeedback, 0);
});

// ============================================================================
// GROUP G: LONG-TERM 30–60 DAY SIMULATIONS & SAVE COMPATIBILITY
// ============================================================================

test('G39. 60-day well-run park simulation maintains steady high morale, zero spurious pay requests, zero resignations, exact payroll', () => {
  const env = bootGame({
    cash: 50000,
    rating: 4.5,
    initialStructures: [
      { id: 's1', type: 'TREAT_STAND', x: 16, y: 18, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 6, assignedAttendantId: 'st_att' }
    ],
    initialStaff: [
      makeStaff({ id: 'st_cl', name: 'Amina', role: 'CLEANER', personality: 'PRACTICAL', morale: 84 }),
      makeStaff({ id: 'st_sc', name: 'Malik', role: 'SCOOPER', personality: 'HARDWORKING', morale: 84 }),
      makeStaff({ id: 'st_att', name: 'Yuki', role: 'ATTENDANT', personality: 'SOCIABLE', morale: 84, assignedStructureId: 's1' }),
      makeStaff({ id: 'st_tr', name: 'Mateo', role: 'TRAINER', personality: 'EASILY_FRUSTRATED', morale: 84 })
    ],
    initialVisitors: Array.from({ length: 8 }, (_, i) => ({ id: `v${i}`, happiness: 86 }))
  });

  const expectedDailyPayroll = 48 + 26 + 55 + 70; // $199/day
  let totalPayRequests = 0;
  let totalWarnings = 0;
  let totalResignations = 0;
  let minMoraleSeen = 100;
  const rng = makeSeededRng(2026);
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };

  const weatherCycle = ['SUNNY', 'SUNNY', 'CLOUDY', 'BREEZY', 'SUNNY', 'RAINY', 'SUNNY', 'HEATWAVE'];
  for (let day = 1; day <= 60; day++) {
    env.park.weather = weatherCycle[day % weatherCycle.length];
    env.park.litter = [];
    // Settle daily payroll directly via onNewDay-equivalent check
    const wagesToday = env.park.staff.reduce((a, s) => a + env.QA.staffEffectiveWage(s), 0);
    assert.equal(wagesToday, expectedDailyPayroll, `Day ${day} payroll mismatch`);

    const res = env.B.StaffSystem.processDailyStaffUpdate(env.park, day, { catalog: env.QA.CATALOG, helpers, rng });
    totalPayRequests += res.payRequests.length;
    totalWarnings += res.warnings.length;
    totalResignations += res.resignations.length;
    for (const s of env.park.staff) minMoraleSeen = Math.min(minMoraleSeen, s.morale);
  }

  console.log(`[TELEMETRY 60d Well-Run] minMorale=${minMoraleSeen}, payReqs=${totalPayRequests}, warnings=${totalWarnings}, resignations=${totalResignations}, feedbackEntries=${env.park.staffFeedbackLog.length}`);
  assert.equal(env.park.staff.length, 4, 'No staff should resign in a well-run park over 60 days');
  assert.equal(totalResignations, 0);
  assert.equal(totalWarnings, 0);
  assert.equal(totalPayRequests, 0, 'Well-run fairly-paid park should not generate spurious pay requests');
  assert.ok(minMoraleSeen >= 75, `Well-run park morale should stay steady (>=75), saw min=${minMoraleSeen}`);
});

test('G40. 60-day strained park with pay negotiation & acceptance stabilizes without pay-request spam', () => {
  const env = bootGame({
    cash: 50000,
    initialLitter: Array.from({ length: 6 }, (_, i) => ({ id: `l${i}`, fx: 16, fy: 16 })),
    initialStaff: [
      makeStaff({ id: 'st_amb', name: 'Priya', role: 'CLEANER', personality: 'AMBITIOUS', morale: 75, customWage: 38 }), // underpaid vs 48
      makeStaff({ id: 'st_res', name: 'Kenji', role: 'SCOOPER', personality: 'RESERVED', morale: 75, customWage: 20 }) // underpaid vs 26
    ]
  });
  const helpers = {
    staffMarketWage: env.QA.staffMarketWage,
    staffEffectiveWage: env.QA.staffEffectiveWage,
    staffMinWage: env.QA.staffMinWage,
    staffMaxWage: env.QA.staffMaxWage
  };
  const rng = makeSeededRng(3030);
  const reqDaysByStaff = { st_amb: [], st_res: [] };
  let totalResignations = 0;

  for (let day = 1; day <= 60; day++) {
    const res = env.B.StaffSystem.processDailyStaffUpdate(env.park, day, { catalog: env.QA.CATALOG, helpers, rng });
    totalResignations += res.resignations.length;
    for (const pr of res.payRequests) {
      reqDaysByStaff[pr.staffId].push(day);
      // Player accepts the raise and cleans up litter once they realize staff is strained
      env.B.StaffSystem.resolvePayRequest(env.park, pr.staffId, true, day, { catalog: env.QA.CATALOG, helpers, rng });
      env.park.litter = [];
    }
  }

  console.log(`[TELEMETRY 60d Negotiated] st_amb reqDays=${JSON.stringify(reqDaysByStaff.st_amb)} finalWage=${env.park.staff[0].customWage} finalMorale=${env.park.staff[0].morale}; st_res reqDays=${JSON.stringify(reqDaysByStaff.st_res)} finalWage=${env.park.staff[1].customWage} finalMorale=${env.park.staff[1].morale}`);
  assert.equal(totalResignations, 0, 'Accepting raises and fixing litter must prevent resignations');
  assert.ok(reqDaysByStaff.st_amb.length >= 1 && reqDaysByStaff.st_amb.length <= 3, `Expected 1-3 requests for st_amb, got ${reqDaysByStaff.st_amb.length}`);
  assert.ok(reqDaysByStaff.st_res.length >= 1 && reqDaysByStaff.st_res.length <= 3, `Expected 1-3 requests for st_res, got ${reqDaysByStaff.st_res.length}`);
  for (const s of env.park.staff) {
    assert.ok(s.morale >= 70, `After raise + cleanup, morale should stabilize >=70 (got ${s.morale})`);
  }
});

test('G41. 30-day critical neglect simulation warns first, resigns reliably, and zeroes payroll afterward', () => {
  const env = bootGame({
    cash: 20000,
    initialStructures: [
      { id: 'r1', type: 'PUPPY_SLIDE', x: 16, y: 16, rotation: 0, tier: 1, condition: 20, isBroken: true, price: 7, assignedAttendantId: 'st_neg_att' },
      { id: 'r2', type: 'TREAT_STAND', x: 19, y: 16, rotation: 0, tier: 1, condition: 20, isBroken: true, price: 6, assignedAttendantId: null },
      { id: 'r3', type: 'COFFEE_CART', x: 19, y: 19, rotation: 0, tier: 1, condition: 20, isBroken: true, price: 7, assignedAttendantId: null }
    ],
    initialLitter: Array.from({ length: 10 }, (_, i) => ({ id: `l${i}`, fx: 16, fy: 16 })),
    initialVisitors: Array.from({ length: 8 }, (_, i) => ({ id: `v${i}`, happiness: 30 })),
    initialStaff: [
      makeStaff({ id: 'st_neg_cl', name: 'Nora', role: 'CLEANER', personality: 'EASILY_FRUSTRATED', morale: 84, customWage: 29 }),
      makeStaff({ id: 'st_neg_att', name: 'Felix', role: 'ATTENDANT', personality: 'OPTIMISTIC', morale: 84, customWage: 33, assignedStructureId: 'r1' })
    ]
  });

  const warnDay = {};
  const quitDay = {};
  let payrollDaysAfterAllQuit = 0;

  for (let day = 1; day <= 30; day++) {
    env.park.weather = 'HEATWAVE';
    const beforeLen = env.park.staff.length;
    const cashBefore = env.state.cash;
    env.QA.onNewDay(env.park);

    for (const s of env.park.staff) {
      if (s.resignationWarningDay && !warnDay[s.id]) warnDay[s.id] = s.resignationWarningDay;
    }
    for (const id of ['st_neg_cl', 'st_neg_att']) {
      if (!quitDay[id] && !env.park.staff.some((s) => s.id === id)) {
        quitDay[id] = day;
      }
    }
    if (beforeLen === 0) {
      assert.equal(env.park.payrollLog[0].wages, 0, `Day ${day}: payroll must be $0 after all staff resigned`);
      payrollDaysAfterAllQuit++;
    }
  }

  console.log(`[TELEMETRY 30d Critical Neglect] warnDays=${JSON.stringify(warnDay)}, quitDays=${JSON.stringify(quitDay)}, zeroPayrollDays=${payrollDaysAfterAllQuit}`);
  assert.ok(warnDay.st_neg_cl && quitDay.st_neg_cl, 'Frustrated severely neglected Ranger must warn and resign within 30 days');
  assert.ok(warnDay.st_neg_att && quitDay.st_neg_att, 'Even Optimistic severely neglected Attendant must warn and resign within 30 days');
  assert.ok(quitDay.st_neg_cl >= warnDay.st_neg_cl + 2, 'Resignation must occur at least 2 days after warning');
  assert.ok(quitDay.st_neg_att >= warnDay.st_neg_att + 2, 'Resignation must occur at least 2 days after warning');
  assert.ok(quitDay.st_neg_cl >= 7, `Staff should not resign unrealistically fast (quitDay=${quitDay.st_neg_cl})`);
  assert.equal(env.park.structures[0].assignedAttendantId, null, 'No dangling attendant reference after resignation');
  assert.ok(payrollDaysAfterAllQuit > 0);
});

test('G42. Save, load, export, import, and legacy migration preserve all staff state fields accurately', () => {
  const env = bootGame({
    cash: 3450,
    initialStructures: [
      { id: 's_ride', type: 'PUPPY_SLIDE', x: 16, y: 16, rotation: 0, tier: 1, condition: 100, isBroken: false, price: 7, assignedAttendantId: 'emp_full' }
    ],
    initialStaff: [
      makeStaff({
        id: 'emp_full',
        name: 'Samira',
        role: 'ATTENDANT',
        level: 3,
        duty: 'FLOATING',
        morale: 41,
        personality: 'PRACTICAL',
        hiredDay: 2,
        lastFeedbackDay: 11,
        lowMoraleDays: 3,
        criticalMoraleDays: 1,
        lastPayRequestDay: 10,
        payRequestDeclines: 2,
        resignationWarningDay: 0,
        customWage: 62,
        assignedStructureId: 's_ride',
        pendingPayRequest: {
          id: 'pr_full', currentWage: 62, requestedWage: 78, pctIncrease: 26,
          reason: 'Heavy booth crowd', createdDay: 10, moraleAtRequest: 41
        },
        recentDialogueIds: ['attendant_negative_1', 'attendant_career_1'],
        lastMoraleFactors: ['Below market pay ($62 vs $75/day)', 'Heavy booth crowd']
      })
    ]
  });
  env.state.dayNumber = 12;
  env.park.payrollQuartersPaidToday = 2;
  env.park.unreadStaffFeedback = 3;
  env.park.staffFeedbackLog = [{
    id: 'sfb_1', staffId: 'emp_full', staffName: 'Samira', role: 'ATTENDANT',
    personality: 'PRACTICAL', day: 11, sentiment: 'NEGATIVE', category: 'CAREER', urgent: true,
    message: 'Requesting a raise.'
  }];
  env.park.payrollLog = [{ day: 11, wages: 62, upkeep: 20, revenue: 150, net: 68, note: 'Samira ($62)' }];

  // Save + Export + Validate + Re-import
  env.QA.saveState(true);
  const rawSaved = env.getAndroidSavedJson();
  assert.ok(rawSaved);
  const parsed = env.B.SaveCore.validateAndMigrateSavePayload(rawSaved);
  assert.equal(parsed.ok, true);

  const loadedPark = parsed.stateData.parks.NEIGHBORHOOD_MEADOW;
  const st = loadedPark.staff[0];
  assert.equal(st.id, 'emp_full');
  assert.equal(st.morale, 41);
  assert.equal(st.personality, 'PRACTICAL');
  assert.equal(st.customWage, 62);
  assert.equal(st.level, 3);
  assert.equal(st.hiredDay, 2);
  assert.equal(st.lastFeedbackDay, 11);
  assert.equal(st.lowMoraleDays, 3);
  assert.equal(st.criticalMoraleDays, 1);
  assert.equal(st.lastPayRequestDay, 10);
  assert.equal(st.payRequestDeclines, 2);
  assert.equal(st.resignationWarningDay, 0);
  assert.equal(st.assignedStructureId, 's_ride');
  assert.deepEqual(Array.from(st.recentDialogueIds), ['attendant_negative_1', 'attendant_career_1']);
  assert.deepEqual(Array.from(st.lastMoraleFactors), ['Below market pay ($62 vs $75/day)', 'Heavy booth crowd']);
  assert.equal(st.pendingPayRequest.requestedWage, 78);
  assert.equal(loadedPark.payrollQuartersPaidToday, 2);
  assert.equal(loadedPark.unreadStaffFeedback, 3);
  assert.equal(loadedPark.staffFeedbackLog.length, 1);
  assert.equal(loadedPark.payrollLog.length, 1);
});

test('G43. [SM-10] SaveCore sanitizes unknown/corrupted staff role so inspector and roster never crash', () => {
  const env = bootGame();
  const payload = env.B.SaveCore.createCanonicalEnvelope(env.state, 1);
  payload.data.parks.NEIGHBORHOOD_MEADOW.staff = [
    makeStaff({ id: 'e_badrole', role: 'UNKNOWN_BOSS_ROLE', name: 'Glitch' })
  ];
  const parsed = env.B.SaveCore.validateAndMigrateSavePayload(JSON.stringify(payload));
  assert.equal(parsed.ok, true);
  const sanitizedRole = parsed.stateData.parks.NEIGHBORHOOD_MEADOW.staff[0].role;
  assert.ok(
    ['CLEANER', 'SCOOPER', 'ATTENDANT', 'TRAINER'].includes(sanitizedRole),
    `Unknown staff role must be sanitized to a valid catalog role, got '${sanitizedRole}'`
  );
});
