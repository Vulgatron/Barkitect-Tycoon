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

// Inject a non-destructive in-memory QA inspection hook without altering docs/game.js on disk.
const qaHookSnippet = `
  B.__QA__ = {
    getState: () => state,
    setState: (s) => { state = s; },
    getLastSavedAtIso: () => lastSavedAtIso,
    getInitialLoadStatus: () => initialLoadStatus,
    getPendingImport: () => pendingImportCandidate,
    getSaveController: () => saveController,
    activePark,
    CATALOG,
    createInitialState,
    createPark,
    normalizeLoadedState,
    hydrateStateFromData,
    loadState,
    saveState,
    exportCurrentSave,
    requestImportSave,
    handleRawImportedSave,
    applyConfirmedImport,
    executeConfirmedReset,
    rebuildNav,
    assignAttendants,
    spawnVisitor,
    openModal,
    closeModal,
    updateHud,
    completeTutorialStep,
    confirmTutorialIntro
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
    files: [],
    href: '',
    download: '',
    onclick: null,
    oninput: null,
    onchange: null,
    children,
    setPointerCapture() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: VIEW_W, height: VIEW_H, right: VIEW_W, bottom: VIEW_H };
    },
    getContext() { return createMockCanvasContext(); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      if (!listeners.has(type)) return;
      listeners.set(type, listeners.get(type).filter((f) => f !== fn));
    },
    dispatchEvent(evt) {
      const list = listeners.get(evt.type) || [];
      for (const fn of list) fn(evt);
    },
    click() {
      if (this.disabled) return;
      if (typeof this.onclick === 'function') this.onclick({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} });
      this.dispatchEvent({ type: 'click', target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} });
    },
    appendChild(child) {
      children.push(child);
      if (child && child.id) registry.set(child.id, child);
      return child;
    },
    removeChild(child) {
      const idx = children.indexOf(child);
      if (idx >= 0) children.splice(idx, 1);
      return child;
    },
    setAttribute(k, v) {
      if (k === 'id') { this.id = String(v); registry.set(this.id, this); }
      else if (k === 'class') { this.className = String(v); }
      else if (k.startsWith('data-')) {
        const camel = k.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
        dataset[camel] = String(v);
      }
    },
    getAttribute(k) {
      if (k === 'id') return this.id;
      if (k === 'class') return this.className;
      return null;
    },
    querySelectorAll(sel) {
      const matches = [];
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (matchesSelector(ch, sel)) matches.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return matches;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
    get textContent() { return _textContent; },
    set textContent(v) { _textContent = String(v ?? ''); },
    get innerHTML() { return _innerHTML; },
    set innerHTML(html) {
      _innerHTML = String(html ?? '');
      children.length = 0;
      const tagRegex = /<(button|div|span|input|select|option|a|p|label)([^>]*)>/gi;
      let m;
      while ((m = tagRegex.exec(_innerHTML)) !== null) {
        const tag = m[1];
        const attrStr = m[2] || '';
        const parsedAttrs = {};
        const attrRegex = /([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g;
        let am;
        while ((am = attrRegex.exec(attrStr)) !== null) {
          parsedAttrs[am[1]] = am[2] !== undefined ? am[2] : '';
        }
        const child = createMockElement(tag, registry, parsedAttrs);
        children.push(child);
        if (child.id) registry.set(child.id, child);
      }
    }
  };

  if (el.id) registry.set(el.id, el);
  return el;
}

function matchesSelector(el, sel) {
  if (!sel) return false;
  if (sel.startsWith('#')) return el.id === sel.slice(1);
  if (sel.startsWith('.')) return el.classList.contains(sel.slice(1)) || (el.className || '').split(/\s+/).includes(sel.slice(1));
  const attrMatch = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
  if (attrMatch) {
    const [, attrName, attrVal] = attrMatch;
    if (attrName.startsWith('data-')) {
      const camel = attrName.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      if (!(camel in el.dataset)) return false;
      return attrVal === undefined ? true : el.dataset[camel] === attrVal;
    }
  }
  const tagAttrMatch = sel.match(/^([a-zA-Z]+)\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
  if (tagAttrMatch) {
    const [, tag, attrName, attrVal] = tagAttrMatch;
    if (el.tagName !== tag.toUpperCase()) return false;
    if (attrName.startsWith('data-')) {
      const camel = attrName.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      if (!(camel in el.dataset)) return false;
      return attrVal === undefined ? true : el.dataset[camel] === attrVal;
    }
  }
  return el.tagName === sel.toUpperCase();
}

function createStorageMock(initial = {}, hooks = {}) {
  const store = new Map(Object.entries(initial));
  const mock = {
    failWrites: false,
    failKey: null,
    quotaBytes: null,
    getItem(k) {
      if (hooks.onGet) return hooks.onGet(k, store);
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      if (mock.failWrites && (!mock.failKey || mock.failKey === k)) {
        const err = new Error('QuotaExceededError: Storage full');
        err.name = 'QuotaExceededError';
        throw err;
      }
      const strVal = String(v);
      if (typeof mock.quotaBytes === 'number') {
        let used = 0;
        for (const [ek, ev] of store.entries()) {
          if (ek !== k) used += ev.length;
        }
        if (used + strVal.length > mock.quotaBytes) {
          const err = new Error('QuotaExceededError: Exceeded quota');
          err.name = 'QuotaExceededError';
          throw err;
        }
      }
      if (hooks.onSet) hooks.onSet(k, strVal, store);
      store.set(k, strVal);
    },
    removeItem(k) {
      store.delete(k);
    },
    clear() { store.clear(); },
    _dump() { return Object.fromEntries(store.entries()); }
  };
  return mock;
}

function bootGame(opts = {}) {
  const storage = opts.storage || createStorageMock(opts.initialStorage || {});
  const registry = new Map();
  const toasts = [];
  const downloads = [];
  const windowListeners = new Map();
  const docListeners = new Map();

  const html = fs.readFileSync('docs/index.html', 'utf8');
  const idRegex = /<([a-zA-Z0-9]+)[^>]*\bid="([^"]+)"[^>]*>/g;
  let m;
  while ((m = idRegex.exec(html)) !== null) {
    createMockElement(m[1], registry, { id: m[2] });
  }

  const toastEl = registry.get('toast-banner');
  if (toastEl) {
    let innerText = '';
    Object.defineProperty(toastEl, 'textContent', {
      get() { return innerText; },
      set(v) { innerText = String(v ?? ''); if (innerText) toasts.push(innerText); }
    });
  }

  const documentMock = {
    hidden: false,
    documentElement: {
      clientWidth: VIEW_W,
      clientHeight: VIEW_H,
      style: { setProperty() {} }
    },
    body: {
      classList: createClassList(),
      appendChild(el) {
        if (el && el.tagName === 'A') {
          el._appended = true;
        }
        return el;
      },
      removeChild() {}
    },
    getElementById(id) { return registry.get(id) || null; },
    querySelectorAll(sel) {
      const out = [];
      for (const el of registry.values()) {
        if (matchesSelector(el, sel)) out.push(el);
      }
      return out;
    },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    createElement(tag) {
      const el = createMockElement(tag, registry);
      if (tag.toLowerCase() === 'a') {
        el.click = () => {
          downloads.push({ filename: el.download, href: el.href });
        };
      }
      return el;
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      for (const fn of docListeners.get(evt.type) || []) fn(evt);
    }
  };

  class MockBlob {
    constructor(parts, blobOpts) {
      this.parts = parts;
      this.textContent = parts.map((p) => String(p)).join('');
      this.type = (blobOpts && blobOpts.type) || '';
    }
  }

  const createdBlobs = new Map();
  let blobSeq = 0;

  class MockFileReader {
    constructor() {
      this.result = null;
      this.onload = null;
      this.onerror = null;
    }
    readAsText(file) {
      if (file && file._forceReadError) {
        if (typeof this.onerror === 'function') this.onerror(new Error('Read error'));
        return;
      }
      this.result = file && typeof file._text === 'string' ? file._text : '';
      if (typeof this.onload === 'function') this.onload({ target: this });
    }
  }

  const ctxObj = {
    console,
    Math,
    Date,
    JSON,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    Error,
    TypeError,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    Blob: MockBlob,
    FileReader: MockFileReader,
    URL: {
      createObjectURL(blob) {
        const u = `blob:mock-${++blobSeq}`;
        createdBlobs.set(u, blob);
        return u;
      },
      revokeObjectURL() {}
    },
    localStorage: storage,
    navigator: { vibrate() {}, userAgent: 'MockBrowser' },
    document: documentMock,
    innerWidth: VIEW_W,
    innerHeight: VIEW_H,
    devicePixelRatio: 1,
    screen: { orientation: { addEventListener() {}, removeEventListener() {} } },
    visualViewport: { width: VIEW_W, height: VIEW_H, addEventListener() {}, removeEventListener() {} },
    scrollTo() {},
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    setTimeout() { return 1; },
    clearTimeout() {},
    setInterval() { return 1; },
    clearInterval() {},
    performance: { now: () => 1000 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener(type, fn) {
      if (!windowListeners.has(type)) windowListeners.set(type, []);
      windowListeners.get(type).push(fn);
    },
    dispatchEvent(evt) {
      for (const fn of windowListeners.get(evt.type) || []) fn(evt);
    }
  };
  ctxObj.window = ctxObj;
  ctxObj.globalThis = ctxObj;
  if (opts.nativeBridge !== undefined) {
    ctxObj.BarkitectNative = opts.nativeBridge;
  }

  const context = vm.createContext(ctxObj);
  vm.runInContext(navSrc, context, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, context, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, context, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, context, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(renderSrc, context, { filename: 'docs/render.js' });
  vm.runInContext(gameSrc, context, { filename: 'docs/game.js' });

  for (const fn of windowListeners.get('DOMContentLoaded') || []) fn();

  return {
    window: ctxObj,
    document: documentMock,
    storage,
    toasts,
    downloads,
    createdBlobs,
    qa: ctxObj.Barkitect.__QA__,
    SaveCore: ctxObj.Barkitect.SaveCore,
    StaffSystem: ctxObj.Barkitect.StaffSystem,
    getEl: (id) => registry.get(id) || null
  };
}

function buildRepresentativeParkState(env) {
  const { qa } = env;
  const st = qa.getState();

  st.cash = 4825;
  st.dayNumber = 18;
  st.dayProgress = 0.64;
  st.simSpeed = 2;
  st.elapsedSec = 9412.5;
  st.activeParkId = 'NEIGHBORHOOD_MEADOW';
  st.goldenHour = true;
  st.invertRotation = false;
  st.oneFingerMode = 'PAN';
  st.muted = true;
  st.activeTab = 'attractions';
  st.dockExpanded = true;
  st.railCollapsed = true;
  st.itemRotation = 3;
  st.tutorialStep = 8;
  st.tutorialViewStep = 8;
  st.tutorialV2 = true;
  st.tutorialIntroConfirmed = true;
  st.tutorialAwaitingContinue = true;
  st.tutorialCompleteNote = 'Unlocked Staffing step!';
  st.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths', 'fences', 'amenities', 'attractions', 'concessions', 'rides'];
  st.tutorialProgress = {
    pathsPlaced: 9,
    fencesPlaced: 12,
    cameraMoved: true,
    demoBrokenId: 'st_slide_rot',
    priceAdjusted: true
  };
  st.photoFilter = 'warm';
  st.photoGrid = true;
  st.photoStamp = false;
  st.unreadPhotos = 2;
  st.savedPhotos = [
    { id: 'ph_1', caption: 'Sunny Meadow', day: 17, parkId: 'NEIGHBORHOOD_MEADOW', filter: 'warm', dataUrl: 'data:image/png;base64,AA==' }
  ];

  // Configure Neighborhood Meadow richly
  const meadow = st.parks.NEIGHBORHOOD_MEADOW;
  meadow.unlocked = true;
  meadow.admissionFee = 22;
  meadow.rating = 4.3;
  meadow.weather = 'BREEZY';
  meadow.forecast = ['BREEZY', 'RAINY', 'SUNNY'];
  meadow.activeEvent = { id: 'evt_corgi_day', name: 'Corgi Festival', remainingDays: 2, bonusMultiplier: 1.25 };
  meadow.ownedPlots = [{ px: 1, py: 1 }, { px: 2, py: 1 }, { px: 1, py: 2 }];
  meadow.camera = { centerIsoX: 42.5, centerIsoY: -18.25, zoom: 1.75, rotationDegrees: 135, pitchDegrees: 44 };
  meadow.pathTiles = {
    '17,22': 3,
    '17,21': 3,
    '17,20': 2,
    '18,20': 2,
    '19,20': 1
  };
  // 3x2 fenced paddock with gate
  meadow.fences = {
    '14,17,H': { x: 14, y: 17, horizontal: true, tier: 2, isGate: false },
    '15,17,H': { x: 15, y: 17, horizontal: true, tier: 2, isGate: false },
    '16,17,H': { x: 16, y: 17, horizontal: true, tier: 2, isGate: false },
    '14,19,H': { x: 14, y: 19, horizontal: true, tier: 2, isGate: false },
    '15,19,H': { x: 15, y: 19, horizontal: true, tier: 2, isGate: true },
    '16,19,H': { x: 16, y: 19, horizontal: true, tier: 2, isGate: false },
    '14,17,V': { x: 14, y: 17, horizontal: false, tier: 2, isGate: false },
    '14,18,V': { x: 14, y: 18, horizontal: false, tier: 2, isGate: false },
    '17,17,V': { x: 17, y: 17, horizontal: false, tier: 2, isGate: false },
    '17,18,V': { x: 17, y: 18, horizontal: false, tier: 2, isGate: false }
  };
  meadow.paddocks = [
    { id: 'pad_1', tiles: ['14,17', '15,17', '16,17', '14,18', '15,18', '16,18'], gateEdges: ['15,19,H'], rule: 'SMALL_ONLY' }
  ];

  // Structures: multiple attractions/amenities, rotated & relocated
  meadow.structures = [
    {
      id: 'st_bowl_1', type: 'WATER_BOWL', x: 18, y: 21, rotation: 1, tier: 2,
      condition: 91.5, isBroken: false, price: 0, assignedAttendantId: null,
      usesToday: 7, revToday: 0, totalUses: 84, totalRevenue: 0
    },
    {
      id: 'st_treat_1', type: 'TREAT_STAND', x: 19, y: 19, rotation: 2, tier: 3,
      condition: 82.0, isBroken: false, price: 11, assignedAttendantId: 'emp_att_1',
      usesToday: 12, revToday: 132, totalUses: 190, totalRevenue: 2090
    },
    {
      id: 'st_slide_rot', type: 'PUPPY_SLIDE', x: 20, y: 15, rotation: 3, tier: 4,
      condition: 38.0, isBroken: true, price: 16, assignedAttendantId: 'emp_att_2',
      usesToday: 9, revToday: 144, totalUses: 215, totalRevenue: 3440
    },
    {
      id: 'st_ramp_reloc', type: 'AGILITY_RAMP', x: 14, y: 17, rotation: 1, tier: 2,
      condition: 97.0, isBroken: false, price: 0, assignedAttendantId: null,
      usesToday: 15, revToday: 0, totalUses: 160, totalRevenue: 0
    }
  ];
  meadow.ridePricePolicies = { PUPPY_SLIDE: { referencePrice: 16, anchorTier: 4, explicitTier5: false } };
  meadow.concessionPricePolicies = { TREAT_STAND: { referencePrice: 11, anchorTier: 3, explicitTier5: false } };

  // Staff: diverse roles, personalities, custom wages, morale, pending pay request, resignation warning
  meadow.staff = [
    {
      id: 'emp_att_1', name: 'Amina', role: 'ATTENDANT', level: 3, duty: 'FLOATING',
      morale: 88, personality: 'CHEERFUL', hiredDay: 3, lastFeedbackDay: 14,
      lowMoraleDays: 0, criticalMoraleDays: 0, lastPayRequestDay: 0, payRequestDeclines: 0,
      resignationWarningDay: 0, pendingPayRequest: null,
      recentDialogueIds: ['dlg_a1'], lastMoraleFactors: ['Great pay'],
      fx: 19.5, fy: 19.5, path: [{ x: 19, y: 20 }], animPhase: 1.2,
      assignedStructureId: 'st_treat_1', skinToneIndex: 2, hairStyleIndex: 1, customWage: 72
    },
    {
      id: 'emp_att_2', name: 'Malik', role: 'ATTENDANT', level: 2, duty: 'FLOATING',
      morale: 34, personality: 'AMBITIOUS', hiredDay: 5, lastFeedbackDay: 12,
      lowMoraleDays: 4, criticalMoraleDays: 2, lastPayRequestDay: 17, payRequestDeclines: 1,
      resignationWarningDay: 17,
      pendingPayRequest: {
        id: 'payreq_17_malik', currentWage: 62, requestedWage: 78, pctIncrease: 26,
        reason: 'Heavy ride queues every afternoon.', createdDay: 17, moraleAtRequest: 34
      },
      recentDialogueIds: ['dlg_m1', 'dlg_m2'], lastMoraleFactors: ['Underpaid', 'Heavy load'],
      fx: 20.5, fy: 16.5, path: [], animPhase: 0.4,
      assignedStructureId: 'st_slide_rot', skinToneIndex: 5, hairStyleIndex: 3, customWage: 62
    },
    {
      id: 'emp_rng_1', name: 'Yuki', role: 'CLEANER', level: 4, duty: 'REPAIRS',
      morale: 76, personality: 'HARDWORKING', hiredDay: 2, lastFeedbackDay: 15,
      lowMoraleDays: 0, criticalMoraleDays: 0, lastPayRequestDay: 0, payRequestDeclines: 0,
      resignationWarningDay: 0, pendingPayRequest: null,
      recentDialogueIds: [], lastMoraleFactors: ['Balanced duties'],
      fx: 17.5, fy: 20.5, path: [], animPhase: 2.0,
      assignedStructureId: null, skinToneIndex: 1, hairStyleIndex: 4
    },
    {
      id: 'emp_scp_1', name: 'Mateo', role: 'SCOOPER', level: 2, duty: 'CLEANING',
      morale: 64, personality: 'PRACTICAL', hiredDay: 6, lastFeedbackDay: 13,
      lowMoraleDays: 1, criticalMoraleDays: 0, lastPayRequestDay: 0, payRequestDeclines: 0,
      resignationWarningDay: 0, pendingPayRequest: null,
      recentDialogueIds: [], lastMoraleFactors: [],
      fx: 16.5, fy: 19.5, path: [], animPhase: 0.8,
      assignedStructureId: null, skinToneIndex: 3, hairStyleIndex: 0
    }
  ];

  // Finances & ledger
  meadow.todayIncome = { admission: 440, rides: 144, shops: 132, fines: 75 };
  meadow.todayExpense = { wages: 185, upkeep: 52, builds: 340 };
  meadow.payrollQuartersPaidToday = 3;
  meadow.totalFinesCollected = 520;
  meadow.totalBanFeesCollected = 150;
  meadow.payrollLog = [{ day: 18, quarter: 3, amount: 62, staffCount: 4 }];
  meadow.history = [
    { day: 16, revenue: 910, expense: 410, guests: 24, rating: 4.1 },
    { day: 17, revenue: 1080, expense: 455, guests: 29, rating: 4.3 }
  ];
  meadow.monthlySummaryHistory = [
    { monthNumber: 1, startDay: 1, endDay: 15, avgRating: 4.1, totalVisitors: 310, totalRevenue: 11200, netProfit: 6400, overallSentiment: 'Thriving' }
  ];
  meadow.pendingMonthlySummary = {
    monthNumber: 2, startDay: 16, endDay: 30, sentimentScore: 87, averageRating: '4.3', totalGuestsServed: 88, totalRevenue: 3100, netProfit: 1750, overallSentiment: 'Growing',
    topPraise: [{ label: 'Clean Paths', count: 14, detail: 'Spotless park!' }],
    recurringComplaints: [{ label: 'Long Slide Queue', count: 3, detail: 'Wait was long.' }],
    focusRecommendation: 'Consider adding another ride.'
  };

  // Live visitor with fun, energy, unscoopedWaste
  meadow.visitors = [
    {
      id: 'vis_test_1', profileId: meadow.guestProfiles[0].profileId,
      ownerPersona: 'DEVOTED_DOG_PARENT', permanentDoubleEntry: false,
      dogName: 'Astro', breed: 'Golden Retriever', ownerName: 'Amara', dogSize: 'LARGE',
      coatIdx: 1, shirtIdx: 2, skinToneIndex: 3, hairStyleIndex: 2, perkedEars: true,
      fx: 17.5, fy: 21.2, ownerFx: 17.2, ownerFy: 21.4,
      activity: 'ROAMING', targetStructId: 'st_bowl_1', activeRideStructureId: null,
      queueStructureId: null, queueSlotIndex: -1, returnTile: { x: 17, y: 21 },
      path: [{ x: 17, y: 20 }], actionTimer: 1.5, stayTimer: 78.5,
      fun: 88.5, energy: 63.0, thirst: 19.0, dogBladder: 42.0,
      unscoopedWaste: { id: 'lit_v1', fx: 17.5, fy: 21.0 },
      weeklyFineCount: 1, animPhase: 2.3
    }
  ];

  // Secondary unlocked park
  const lakeside = st.parks.LAKESIDE_RETREAT;
  lakeside.unlocked = true;
  lakeside.admissionFee = 14;
  lakeside.rating = 2.6;
  lakeside.structures = [
    {
      id: 'ls_bench_1', type: 'BENCH', x: 18, y: 20, rotation: 2, tier: 1,
      condition: 100, isBroken: false, price: 0, assignedAttendantId: null,
      usesToday: 3, revToday: 0, totalUses: 21, totalRevenue: 0
    }
  ];

  // Transient fields that MUST NOT persist
  st.tool = { kind: 'fence', tier: 2 };
  st.ghost = { x: 16, y: 16 };
  st.inspector = { kind: 'structure', id: 'st_slide_rot' };
  st.activeModal = 'settings';
  st.isPhotoMode = true;
  st.preBuildSpeed = 2;
  st.preMenuSpeed = 1;
  meadow.popups = [{ id: 'pop_1', text: '+$22', fx: 17, fy: 23, ttl: 1.2 }];

  qa.rebuildNav();
  return st;
}

// ============================================================================
// SECTION A: Complete Representative Park Save & Load Round-Trip (R1 - R8)
// ============================================================================

test('R1: Representative park structures, rotations, relocations, fences, gates, paths & multi-park state round-trip', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);

  const saveRes = env1.qa.saveState(true);
  assert.equal(saveRes.ok, true, 'Save should succeed');

  // Simulate closing and cold-reloading the game with the same storage
  const env2 = bootGame({ storage });
  const loaded = env2.qa.getState();
  const m = loaded.parks.NEIGHBORHOOD_MEADOW;

  assert.equal(m.structures.length, 4);
  const slide = m.structures.find((s) => s.id === 'st_slide_rot');
  assert.ok(slide, 'Rotated Puppy Slide must exist');
  assert.equal(slide.x, 20);
  assert.equal(slide.y, 15);
  assert.equal(slide.rotation, 3);
  assert.equal(slide.tier, 4);
  assert.equal(slide.condition, 38);
  assert.equal(slide.isBroken, true);
  assert.equal(slide.price, 16);
  assert.equal(slide.totalUses, 215);
  assert.equal(slide.totalRevenue, 3440);

  const ramp = m.structures.find((s) => s.id === 'st_ramp_reloc');
  assert.equal(ramp.x, 14);
  assert.equal(ramp.y, 17);
  assert.equal(ramp.rotation, 1);

  assert.equal(m.pathTiles['17,22'], 3);
  assert.equal(m.pathTiles['19,20'], 1);
  assert.equal(Object.keys(m.fences).length, 10);
  assert.equal(m.fences['15,19,H'].isGate, true);
  assert.equal(m.fences['15,19,H'].tier, 2);
  assert.equal(m.ownedPlots.length, 3);

  // Secondary park persisted
  assert.equal(loaded.parks.LAKESIDE_RETREAT.unlocked, true);
  assert.equal(loaded.parks.LAKESIDE_RETREAT.structures.length, 1);
  assert.equal(loaded.parks.LAKESIDE_RETREAT.structures[0].rotation, 2);
  assert.equal(loaded.parks.DOWNTOWN_ROOFTOP.unlocked, false);
});

test('R2: Staff roster, personalities, morale, custom wages, assignments, pay requests & resignation warnings round-trip', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  assert.equal(env1.qa.saveState(true).ok, true);

  const env2 = bootGame({ storage });
  const m = env2.qa.getState().parks.NEIGHBORHOOD_MEADOW;

  assert.equal(m.staff.length, 4);
  const amina = m.staff.find((e) => e.id === 'emp_att_1');
  assert.equal(amina.role, 'ATTENDANT');
  assert.equal(amina.personality, 'CHEERFUL');
  assert.equal(amina.morale, 88);
  assert.equal(amina.customWage, 72);
  assert.equal(amina.assignedStructureId, 'st_treat_1');

  const malik = m.staff.find((e) => e.id === 'emp_att_2');
  assert.equal(malik.personality, 'AMBITIOUS');
  assert.equal(malik.morale, 34);
  assert.equal(malik.customWage, 62);
  assert.equal(malik.lowMoraleDays, 4);
  assert.equal(malik.criticalMoraleDays, 2);
  assert.equal(malik.payRequestDeclines, 1);
  assert.equal(malik.resignationWarningDay, 17);
  assert.ok(malik.pendingPayRequest, 'Pending pay request must survive reload');
  assert.equal(malik.pendingPayRequest.requestedWage, 78);
  assert.equal(malik.pendingPayRequest.currentWage, 62);
  assert.equal(malik.assignedStructureId, 'st_slide_rot');

  const yuki = m.staff.find((e) => e.id === 'emp_rng_1');
  assert.equal(yuki.role, 'CLEANER');
  assert.equal(yuki.duty, 'REPAIRS');
  assert.equal(yuki.level, 4);
  assert.equal(yuki.customWage, undefined);
});

test('R3: Finances, daily ledgers, payroll quarters, pricing policies & monthly summaries round-trip', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  assert.equal(env1.qa.saveState(true).ok, true);

  const env2 = bootGame({ storage });
  const loaded = env2.qa.getState();
  const m = loaded.parks.NEIGHBORHOOD_MEADOW;

  assert.equal(loaded.cash, 4825);
  assert.equal(m.admissionFee, 22);
  assert.deepEqual(JSON.parse(JSON.stringify(m.todayIncome)), { admission: 440, rides: 144, shops: 132, fines: 75 });
  assert.deepEqual(JSON.parse(JSON.stringify(m.todayExpense)), { wages: 185, upkeep: 52, builds: 340 });
  assert.equal(m.payrollQuartersPaidToday, 3);
  assert.equal(m.totalFinesCollected, 520);
  assert.equal(m.totalBanFeesCollected, 150);
  assert.equal(m.payrollLog.length, 1);
  assert.equal(m.history.length, 2);
  assert.equal(m.monthlySummaryHistory.length, 1);
  assert.equal(m.monthlySummaryHistory[0].netProfit, 6400);
  assert.ok(m.pendingMonthlySummary, 'Pending monthly summary must survive reload');
  assert.equal(m.pendingMonthlySummary.monthNumber, 2);
  assert.equal(m.ridePricePolicies.PUPPY_SLIDE.referencePrice, 16);
  assert.equal(m.concessionPricePolicies.TREAT_STAND.referencePrice, 11);
});

test('R4: Tutorial progress, awaiting-continue state & claimed rewards round-trip accurately', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  assert.equal(env1.qa.saveState(true).ok, true);

  const env2 = bootGame({ storage });
  const loaded = env2.qa.getState();

  assert.equal(loaded.tutorialStep, 8);
  assert.equal(loaded.tutorialV2, true);
  assert.equal(loaded.tutorialIntroConfirmed, true);
  assert.equal(loaded.tutorialAwaitingContinue, true);
  assert.equal(loaded.tutorialCompleteNote, 'Unlocked Staffing step!');
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.claimedTutorialRewards)), [
    'gate_income', 'camera_3d', 'paths', 'fences', 'amenities', 'attractions', 'concessions', 'rides'
  ]);
  assert.equal(loaded.tutorialProgress.pathsPlaced, 9);
  assert.equal(loaded.tutorialProgress.fencesPlaced, 12);
  assert.equal(loaded.tutorialProgress.demoBrokenId, 'st_slide_rot');
  assert.equal(loaded.tutorialProgress.priceAdjusted, true);
});

test('R5: Simulation settings, camera, weather, forecast & photo studio data round-trip', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  // Clear pendingMonthlySummary so boot doesn't auto-pause simSpeed for decision modal
  env1.qa.getState().parks.NEIGHBORHOOD_MEADOW.pendingMonthlySummary = null;
  assert.equal(env1.qa.saveState(true).ok, true);

  const env2 = bootGame({ storage });
  const loaded = env2.qa.getState();
  const m = loaded.parks.NEIGHBORHOOD_MEADOW;

  assert.equal(loaded.dayNumber, 18);
  assert.equal(loaded.dayProgress, 0.64);
  assert.equal(env2.qa.getSaveController().loadInitial().stateData.simSpeed, 2);
  assert.equal(loaded.simSpeed, 1);
  assert.equal(loaded.goldenHour, true);
  assert.equal(loaded.invertRotation, false);
  assert.equal(loaded.oneFingerMode, 'PAN');
  assert.equal(loaded.muted, true);
  assert.equal(loaded.itemRotation, 3);
  assert.equal(m.weather, 'BREEZY');
  assert.deepEqual(JSON.parse(JSON.stringify(m.forecast)), ['BREEZY', 'RAINY', 'SUNNY']);
  assert.equal(m.camera.centerIsoX, 42.5);
  assert.equal(m.camera.zoom, 1.75);
  assert.equal(m.camera.rotationDegrees, 135);
  assert.equal(m.camera.pitchDegrees, 44);
  assert.equal(loaded.photoFilter, 'warm');
  assert.equal(loaded.photoGrid, true);
  assert.equal(loaded.photoStamp, false);
  assert.equal(loaded.savedPhotos.length, 1);
  assert.equal(loaded.savedPhotos[0].caption, 'Sunny Meadow');
});

test('R6: [DATA-INTEGRITY CHECK] Live visitor gameplay fields (fun, energy, unscoopedWaste) survive save and reload', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  assert.equal(env1.qa.saveState(true).ok, true);

  const env2 = bootGame({ storage });
  const vis = env2.qa.getState().parks.NEIGHBORHOOD_MEADOW.visitors[0];
  assert.ok(vis, 'Visitor should exist after reload');
  assert.equal(vis.fun, 88.5, 'Visitor fun must survive save/reload (must not drop to undefined)');
  assert.equal(vis.energy, 63.0, 'Visitor energy must survive save/reload (must not drop to undefined)');
  assert.ok(vis.unscoopedWaste && vis.unscoopedWaste.id === 'lit_v1', 'Visitor unscoopedWaste reference must survive save/reload');
});

test('R7: [DATA-INTEGRITY CHECK] Park activeEvent survives save and reload', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  assert.equal(env1.qa.saveState(true).ok, true);

  const env2 = bootGame({ storage });
  const m = env2.qa.getState().parks.NEIGHBORHOOD_MEADOW;
  assert.ok(m.activeEvent, 'Active park event must survive save/reload');
  assert.equal(m.activeEvent.id, 'evt_corgi_day');
  assert.equal(m.activeEvent.remainingDays, 2);
});

test('R8: Transient runtime fields are stripped from persisted JSON and cleanly reset on load', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  env1.qa.getState().parks.NEIGHBORHOOD_MEADOW.pendingMonthlySummary = null;
  assert.equal(env1.qa.saveState(true).ok, true);

  const rawSaved = JSON.parse(storage.getItem(env1.SaveCore.SAVE_KEY));
  assert.equal(rawSaved.data.tool, undefined);
  assert.equal(rawSaved.data.ghost, undefined);
  assert.equal(rawSaved.data.inspector, undefined);
  assert.equal(rawSaved.data.activeModal, undefined);
  assert.equal(rawSaved.data.preBuildSpeed, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(rawSaved.data.parks.NEIGHBORHOOD_MEADOW.popups)), []);

  const env2 = bootGame({ storage });
  const loaded = env2.qa.getState();
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.tool)), { kind: 'inspect' });
  assert.equal(loaded.ghost, null);
  assert.equal(loaded.inspector, null);
  assert.equal(loaded.activeModal, null);
  assert.equal(loaded.isPhotoMode, false);
});

// ============================================================================
// SECTION B: Export & Import Validation, Edge Cases, Size Cap & Lock (E9 - E16)
// ============================================================================

test('E9: Successful portable export -> import round-trip preserves park without mutating live saveSeq', () => {
  const env1 = bootGame();
  buildRepresentativeParkState(env1);
  env1.qa.getState().parks.NEIGHBORHOOD_MEADOW.pendingMonthlySummary = null;
  env1.qa.saveState(true);

  const seqBefore = env1.qa.getSaveController().getCurrentSeq();
  const exported = env1.qa.getSaveController().buildPortableExport(env1.qa.getState());
  assert.equal(env1.qa.getSaveController().getCurrentSeq(), seqBefore, 'Export must not bump persisted saveSeq');
  assert.match(exported.filename, /^BarkitectTycoon_Save_\d{4}-\d{2}-\d{2}\.json$/);

  // Import into a brand new session
  const env2 = bootGame();
  assert.equal(env2.qa.getState().cash, 0);
  const opened = env2.qa.handleRawImportedSave(exported.json, exported.filename);
  assert.equal(opened, true);
  assert.equal(env2.qa.getState().activeModal, 'importConfirm');

  env2.qa.applyConfirmedImport();
  assert.equal(env2.qa.getState().cash, 4825);
  assert.equal(env2.qa.getState().dayNumber, 18);
  assert.equal(env2.qa.getState().parks.NEIGHBORHOOD_MEADOW.structures.length, 4);
  assert.equal(env2.qa.getState().parks.NEIGHBORHOOD_MEADOW.staff.length, 4);
});

test('E10: Importing valid save over an active game replaces it on confirm; cancel leaves active game untouched', () => {
  const storage = createStorageMock();
  const envA = bootGame({ storage });
  buildRepresentativeParkState(envA);
  envA.qa.getState().parks.NEIGHBORHOOD_MEADOW.pendingMonthlySummary = null;
  envA.qa.saveState(true);
  const exportedA = envA.qa.getSaveController().buildPortableExport(envA.qa.getState()).json;

  // Build different active park B
  const storageB = createStorageMock();
  const envB = bootGame({ storage: storageB });
  envB.qa.getState().cash = 999;
  envB.qa.getState().dayNumber = 5;
  envB.qa.saveState(true);
  const diskBefore = storageB.getItem(envB.SaveCore.SAVE_KEY);

  // Open import confirmation, then CANCEL
  assert.equal(envB.qa.handleRawImportedSave(exportedA, 'parkA.json'), true);
  assert.equal(envB.qa.getState().activeModal, 'importConfirm');
  envB.getEl('btn-cancel-import').click();
  assert.equal(envB.qa.getState().cash, 999, 'Cancelled import must not alter live cash');
  assert.equal(storageB.getItem(envB.SaveCore.SAVE_KEY), diskBefore, 'Cancelled import must not alter saved storage');

  // Now re-open and CONFIRM
  assert.equal(envB.qa.handleRawImportedSave(exportedA, 'parkA.json'), true);
  envB.getEl('btn-confirm-import').click();
  assert.equal(envB.qa.getState().cash, 4825);
  assert.equal(envB.qa.getState().dayNumber, 18);
  assert.notEqual(storageB.getItem(envB.SaveCore.SAVE_KEY), diskBefore);
});

test('E11: Invalid, empty, truncated, wrong-format & corrupted-field imports are rejected without harming live save', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  env.qa.getState().cash = 1234;
  env.qa.getState().dayNumber = 7;
  env.qa.saveState(true);
  const savedBefore = storage.getItem(env.SaveCore.SAVE_KEY);

  const badPayloads = [
    '',
    '   ',
    '{not valid json',
    '[]',
    '"hello"',
    JSON.stringify({ format: 'wrong-game-save', schemaVersion: 2, data: {} }),
    JSON.stringify({ format: 'barkitect-tycoon-save', schemaVersion: 2, data: { parks: {} } }),
    JSON.stringify({
      format: 'barkitect-tycoon-save',
      schemaVersion: 2,
      data: { cash: 'NaN', dayNumber: 2, parks: { NEIGHBORHOOD_MEADOW: {} } }
    }),
    JSON.stringify({
      format: 'barkitect-tycoon-save',
      schemaVersion: 2,
      data: { cash: 100, dayNumber: 0, parks: { NEIGHBORHOOD_MEADOW: {} } }
    }),
    JSON.stringify({
      format: 'barkitect-tycoon-save',
      schemaVersion: 2,
      data: { cash: 100, dayNumber: 2, parks: { NEIGHBORHOOD_MEADOW: { structures: 'bad' } } }
    })
  ];

  for (const raw of badPayloads) {
    const ok = env.qa.handleRawImportedSave(raw, 'bad.json');
    assert.equal(ok, false, `Payload should be rejected: ${raw.slice(0, 50)}`);
  }

  assert.equal(env.qa.getState().cash, 1234, 'Live cash must remain intact after rejected imports');
  assert.equal(env.qa.getState().dayNumber, 7, 'Live dayNumber must remain intact after rejected imports');
  assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), savedBefore, 'Saved storage must remain untouched');
});

test('E12: Unsupported future and invalid schema versions are rejected with clear error', () => {
  const env = bootGame();
  const base = env.qa.getSaveController().buildPortableExport(env.qa.getState()).envelope;

  const future = env.SaveCore.validateAndMigrateSavePayload(JSON.stringify({ ...base, schemaVersion: 99 }));
  assert.equal(future.ok, false);
  assert.match(future.error, /newer version/i);

  const zero = env.SaveCore.validateAndMigrateSavePayload(JSON.stringify({ ...base, schemaVersion: 0 }));
  assert.equal(zero.ok, false);

  const frac = env.SaveCore.validateAndMigrateSavePayload(JSON.stringify({ ...base, schemaVersion: 2.5 }));
  assert.equal(frac.ok, false);
});

test('E13: [VALIDATION GAP CHECK] Corrupted secondary parks (LAKESIDE_RETREAT / DOWNTOWN_ROOFTOP) are rejected instead of silently wiped', () => {
  const env = bootGame();
  const base = env.qa.getSaveController().buildPortableExport(env.qa.getState()).envelope;
  base.data.parks.LAKESIDE_RETREAT = {
    parkId: 'LAKESIDE_RETREAT',
    unlocked: true,
    structures: 'CORRUPTED_STRING_NOT_ARRAY',
    fences: ['not-an-object']
  };

  const res = env.SaveCore.validateAndMigrateSavePayload(JSON.stringify(base));
  assert.equal(res.ok, false, 'Corrupted secondary park structures/fences must fail validation instead of silently wiping park data');
});

test('E14: [CRASH-SAFETY CHECK] Imported save with unknown structure type does not crash rebuildNav / assignAttendants', () => {
  const env = bootGame();
  const base = env.qa.getSaveController().buildPortableExport(env.qa.getState()).envelope;
  base.data.parks.NEIGHBORHOOD_MEADOW.structures = [
    { id: 'st_unknown', type: 'PUPPUCCINO_STAND', x: 18, y: 18, rotation: 0, tier: 2, condition: 100, isBroken: false, price: 8 }
  ];

  const opened = env.qa.handleRawImportedSave(JSON.stringify(base), 'unknown_struct.json');
  if (opened) {
    assert.doesNotThrow(() => {
      env.qa.applyConfirmedImport();
    }, 'Confirming imported save with legacy/unknown structure type must never crash assignAttendants/rebuildNav');
  }
});

test('E15: [USER-PREF CHECK] Overlapping import attempt while confirmation is open is blocked; deliberate re-import after closing succeeds', () => {
  const env = bootGame();
  const base1 = env.qa.getSaveController().buildPortableExport(env.qa.getState()).envelope;
  base1.data.cash = 1111;
  const base2 = JSON.parse(JSON.stringify(base1));
  base2.data.cash = 2222;

  assert.equal(env.qa.handleRawImportedSave(JSON.stringify(base1), 'first.json'), true);
  assert.equal(env.qa.getState().activeModal, 'importConfirm');
  assert.equal(env.qa.getPendingImport().summary.cash, 1111);

  // Overlapping import while importConfirm is already open MUST be blocked
  const secondAccepted = env.qa.handleRawImportedSave(JSON.stringify(base2), 'second.json');
  assert.equal(secondAccepted, false, 'Overlapping import while confirmation dialog is open must be blocked');
  assert.equal(env.qa.getPendingImport().summary.cash, 1111, 'Original pending import candidate must remain intact');

  // Confirm first import
  env.qa.applyConfirmedImport();
  assert.equal(env.qa.getState().cash, 1111);

  // Deliberate re-import of the exact same save file after confirmation closed MUST be allowed
  const reimportAccepted = env.qa.handleRawImportedSave(JSON.stringify(base1), 'first.json');
  assert.equal(reimportAccepted, true, 'Deliberate confirmed re-import of same save file must be allowed');
});

test('E16: [USER-PREF CHECK] Oversized save file (>12 MB cap) is rejected with clear error in JS validator and browser input', () => {
  const env = bootGame();
  const hugePayload = '{"format":"barkitect-tycoon-save","schemaVersion":2,"pad":"' + 'A'.repeat(13 * 1024 * 1024) + '"}';

  const valRes = env.SaveCore.validateAndMigrateSavePayload(hugePayload);
  assert.equal(valRes.ok, false, 'Oversized payload (>12 MB) must be rejected');
  assert.match(valRes.error, /large|size|MB|limit/i, 'Error message should clearly mention file size limit');

  // Also test browser file input rejection before FileReader reads huge file
  const input = env.getEl('save-import-file-input');
  env.toasts.length = 0;
  let readAttempted = false;
  const origFR = env.window.FileReader;
  env.window.FileReader = class {
    readAsText() { readAttempted = true; }
  };
  input.dispatchEvent({
    type: 'change',
    target: { files: [{ name: 'giant.json', size: 15 * 1024 * 1024, _text: '{}' }] }
  });
  env.window.FileReader = origFR;
  assert.equal(readAttempted, false, 'Browser file input should reject >12 MB file before reading into memory');
  assert.ok(env.toasts.some((t) => /large|size|MB|limit/i.test(t)), 'Should show clear size limit error toast');
});

// ============================================================================
// SECTION C: Recovery, Corruption, Interrupted Writes & Storage Errors (C17 - C23)
// ============================================================================

test('C17: Corrupted primary browser save recovers automatically from healthy backup without corrupting backup', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  env1.qa.getState().cash = 2500;
  env1.qa.getState().dayNumber = 9;
  env1.qa.saveState(true);

  // Second save rotates first save into SAVE_BACKUP_KEY
  env1.qa.getState().cash = 3100;
  env1.qa.getState().dayNumber = 10;
  env1.qa.saveState(true);

  assert.ok(storage.getItem(env1.SaveCore.SAVE_BACKUP_KEY), 'Backup key should exist after second save');

  // Corrupt primary save (simulate truncated/interrupted write)
  storage.setItem(env1.SaveCore.SAVE_KEY, '{"format":"barkitect-tycoon-save","data":{"cash":31');

  const env2 = bootGame({ storage });
  const status = env2.qa.getInitialLoadStatus();
  assert.equal(status.found, true);
  assert.equal(status.source, 'browser-backup');
  assert.equal(status.recoveredFromBackup, true);
  assert.equal(env2.qa.getState().cash, 2500);
  assert.equal(env2.qa.getState().dayNumber, 9);
  assert.ok(env2.toasts.some((t) => /backup/i.test(t)), 'User should be notified of backup recovery');
  // Primary should now be repaired to valid JSON
  assert.equal(env2.SaveCore.validateAndMigrateSavePayload(storage.getItem(env2.SaveCore.SAVE_KEY)).ok, true);
});

test('C18: Both primary and backup corrupted falls back safely to clean fresh state without crashing', () => {
  const storage = createStorageMock({
    barkitect_tycoon_pwa_v1: '{corrupt-primary',
    barkitect_tycoon_pwa_v1_bak: 'NOT_JSON_AT_ALL'
  });

  const env = bootGame({ storage });
  const status = env.qa.getInitialLoadStatus();
  assert.equal(status.found, false);
  assert.equal(status.source, 'fresh');
  assert.equal(env.qa.getState().dayNumber, 1);
  assert.equal(env.qa.getState().cash, 0);
});

test('C19: Minimal v2 save with missing optional fields hydrates cleanly with safe defaults', () => {
  const minimalV2 = JSON.stringify({
    format: 'barkitect-tycoon-save',
    schemaVersion: 2,
    saveSeq: 3,
    data: {
      cash: 750,
      dayNumber: 4,
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          unlocked: true,
          structures: [{ id: 's1', type: 'WATER_BOWL', x: 17, y: 20 }],
          staff: [{ id: 'e1', name: 'Nora', role: 'CLEANER' }]
        }
      }
    }
  });

  const storage = createStorageMock({ barkitect_tycoon_pwa_v1: minimalV2 });
  const env = bootGame({ storage });
  const st = env.qa.getState();
  const m = st.parks.NEIGHBORHOOD_MEADOW;

  assert.equal(st.cash, 750);
  assert.equal(st.dayNumber, 4);
  assert.equal(m.structures[0].tier, 1);
  assert.equal(m.structures[0].rotation, 0);
  assert.equal(m.structures[0].condition, 100);
  assert.equal(m.staff[0].level, 1);
  assert.equal(m.staff[0].morale, 80);
  assert.ok(m.staff[0].personality, 'Missing personality should get deterministic fallback');
  assert.ok(Array.isArray(m.guestProfiles) && m.guestProfiles.length > 0);
  assert.ok(st.parks.LAKESIDE_RETREAT);
  assert.ok(st.parks.DOWNTOWN_ROOFTOP);
});

test('C20: [USER-PREF CHECK] Storage write failure shows warning, preserves lastSavedAtIso, and does not drift saveSeq', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  env.qa.getState().cash = 500;
  const firstRes = env.qa.saveState(true);
  assert.equal(firstRes.ok, true);

  const savedAtBefore = env.qa.getLastSavedAtIso();
  const seqBefore = env.qa.getSaveController().getCurrentSeq();
  assert.ok(savedAtBefore, 'Initial successful save should record lastSavedAtIso');

  // Simulate full storage / I/O error
  storage.failWrites = true;
  env.toasts.length = 0;
  env.qa.getState().cash = 600;
  const failRes = env.qa.saveState(false);

  assert.equal(failRes.ok, false, 'Failed storage write must report ok: false');
  assert.ok(env.toasts.some((t) => /failed|could not save|full|storage/i.test(t)), 'Failure toast must be shown');
  assert.equal(env.qa.getLastSavedAtIso(), savedAtBefore, 'Previous lastSavedAtIso must be preserved on write failure');
  assert.equal(env.qa.getSaveController().getCurrentSeq(), seqBefore, 'saveSeq must not increment on failed save write');
});

test('C21: [DATA-INTEGRITY CHECK] Failed storage write during applyConfirmedImport does not diverge live state from disk', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  env.qa.getState().cash = 1000;
  env.qa.getState().dayNumber = 6;
  env.qa.saveState(true);
  const savedAtBefore = env.qa.getLastSavedAtIso();

  const importEnv = env.qa.getSaveController().buildPortableExport(env.qa.getState()).envelope;
  importEnv.data.cash = 9999;
  importEnv.data.dayNumber = 40;

  assert.equal(env.qa.handleRawImportedSave(JSON.stringify(importEnv), 'import.json'), true);

  // Storage fails right when confirming import
  storage.failWrites = true;
  env.toasts.length = 0;
  env.qa.applyConfirmedImport();

  assert.equal(env.qa.getLastSavedAtIso(), savedAtBefore, 'lastSavedAtIso must remain preserved on failed import save');
  assert.equal(env.qa.getState().cash, 1000, 'Live state must roll back / remain consistent with disk when import persistence fails');
  assert.ok(!env.toasts.some((t) => /imported successfully/i.test(t)), 'Must not claim import succeeded when storage write failed');
});

test('C22: [USER-PREF CHECK] Failed storage write during executeConfirmedReset preserves previous lastSavedAtIso', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  env.qa.getState().cash = 800;
  env.qa.saveState(true);
  const savedAtBefore = env.qa.getLastSavedAtIso();

  storage.failWrites = true;
  env.qa.executeConfirmedReset();

  assert.equal(
    env.qa.getLastSavedAtIso(),
    savedAtBefore,
    'executeConfirmedReset must NOT overwrite lastSavedAtIso with current time when storage write failed'
  );
});

test('C23: [TRUTHFUL-REPORTING CHECK] Re-entrant save while writeInFlight must not claim ok: true before write completes', () => {
  const env = bootGame();
  let reentrantResult = null;
  let controller = null;

  const reentrantBridge = {
    saveUnifiedJson() { return true; },
    saveUnifiedJsonWithForce(json) {
      if (!reentrantResult) {
        // Trigger a second save call synchronously while first write is in flight
        reentrantResult = controller.save(env.qa.getState());
      }
      return true;
    }
  };

  controller = env.SaveCore.createPersistenceController({
    nativeBridge: reentrantBridge,
    storage: createStorageMock()
  });

  controller.save(env.qa.getState());
  assert.ok(reentrantResult, 'Re-entrant save call should have occurred');
  assert.equal(
    reentrantResult.ok,
    false,
    'Queued/deferred save while writeInFlight must not prematurely report ok: true before storage completes'
  );
});

// ============================================================================
// SECTION D: Save Migrations — v1 Web & Legacy Native Android (M24 - M29)
// ============================================================================

test('M24: Schema v1 completed web save migrates to v2 without losing progress or re-granting tutorial rewards', () => {
  const v1Flat = {
    cash: 2200,
    dayNumber: 14,
    simSpeed: 1,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    tutorialStep: 7,
    parks: {
      NEIGHBORHOOD_MEADOW: {
        parkId: 'NEIGHBORHOOD_MEADOW',
        unlocked: true,
        admissionFee: 15,
        rating: 3.4,
        structures: [
          { id: 's_v1', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 2, tier: 3, condition: 89, isBroken: false, price: 10 }
        ],
        staff: [
          { id: 'st_v1', name: 'Amina', role: 'ATTENDANT', level: 2, duty: 'FLOATING', morale: 84 }
        ],
        fences: { '14,15,H': { x: 14, y: 15, horizontal: true, tier: 2, isGate: true } },
        pathTiles: { '17,22': 2 }
      }
    }
  };

  const storage = createStorageMock({ barkitect_tycoon_pwa_v1: JSON.stringify(v1Flat) });
  const env = bootGame({ storage });
  const st = env.qa.getState();

  assert.equal(st.cash, 2200);
  assert.equal(st.dayNumber, 14);
  assert.equal(st.tutorialStep, 12, 'Completed v1 step 7 must migrate to v2 completed step 12');
  assert.equal(st.tutorialV2, true);
  assert.equal(st.claimedTutorialRewards.length, 12, 'All 12 tutorial rewards must be marked claimed');
  assert.equal(st.parks.NEIGHBORHOOD_MEADOW.structures[0].rotation, 2);
  assert.equal(st.parks.NEIGHBORHOOD_MEADOW.staff[0].role, 'ATTENDANT');
});

test('M25: Schema v1 mid-tutorial save preserves exact claimed reward boundary without double-granting', () => {
  const v1Mid = {
    cash: 450,
    dayNumber: 2,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    tutorialStep: 4,
    parks: {
      NEIGHBORHOOD_MEADOW: {
        parkId: 'NEIGHBORHOOD_MEADOW',
        unlocked: true,
        structures: [],
        staff: [],
        fences: {},
        pathTiles: { '17,22': 1 }
      }
    }
  };

  const storage = createStorageMock({ barkitect_tycoon_pwa_v1: JSON.stringify(v1Mid) });
  const env = bootGame({ storage });
  const st = env.qa.getState();

  assert.equal(st.tutorialStep, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(st.claimedTutorialRewards)), ['gate_income', 'camera_3d', 'paths', 'fences']);
  assert.equal(st.cash, 450);

  // Attempting to re-trigger step 3 must not grant duplicate cash
  env.qa.completeTutorialStep(3);
  assert.equal(st.cash, 450, 'Already-claimed migrated tutorial step must never grant cash again');
});

test('M26: Legacy native Android array save migrates all structure types, rotations, staff & cash cleanly via JS', () => {
  const legacyAndroid = {
    version: 2,
    cash: 1422,
    activeParkId: 'meadow',
    dayNumber: 288,
    dayProgress: 0.42,
    totalElapsedSec: 18240.5,
    simSpeed: 1,
    invertRotation: true,
    oneFingerMode: 'pan',
    onboardingStep: 7,
    parks: [
      {
        parkId: 'meadow',
        unlocked: true,
        admissionFee: 61,
        rating: 5.0,
        entranceX: 17,
        entranceY: 23,
        paths: [{ x: 17, y: 22, t: 5 }],
        fences: [{ x: 14, y: 15, a: 'H', t: 5, g: true }],
        structures: [
          { id: 's1', type: 'puppy_slide', x: 16, y: 18, rot: 2, tier: 5, cond: 94.5, broken: false, price: 21, uses: 312, rev: 6552 },
          { id: 's2', type: 'puppuccino_stand', x: 18, y: 19, rot: 1, tier: 4, cond: 88, broken: false, price: 12, uses: 205, rev: 2460 },
          { id: 's3', type: 'doggie_coaster', x: 20, y: 15, rot: 3, tier: 5, cond: 99, broken: false, price: 30, uses: 400, rev: 12000 },
          { id: 's4', type: 'grooming_spa', x: 15, y: 20, rot: 1, tier: 3, cond: 90, broken: false, price: 18, uses: 50, rev: 900 }
        ],
        staff: [
          { id: 'emp_1', name: 'Ava', role: 'cleaner', level: 4, duty: 'repairs', morale: 92, customWage: 78, lastFbDay: 284 }
        ],
        finances: { tAdm: 610, tRide: 420, tCon: 280, tFin: 45, tWag: 120, tMnt: 95, tCns: 0, hist: [{ d: 287, a: 540, rt: 390, c: 240, fn: 30, w: 240, m: 110 }] },
        socialFeed: [{ id: 'p1', author: 'Maya & Cooper', stars: 5, body: 'Awesome!', day: 288 }],
        monthlySummaryHistory: [{ month: 9, startDay: 241, endDay: 270, avgRating: 4.9, visitors: 680, revenue: 31400 }],
        ridePricePolicies: { puppy_slide: { ref: 21, anchor: 5, t5: true } }
      }
    ]
  };

  const env = bootGame();
  const opened = env.qa.handleRawImportedSave(JSON.stringify(legacyAndroid), 'legacy_day288.json');
  assert.equal(opened, true);
  env.qa.applyConfirmedImport();

  const st = env.qa.getState();
  const m = st.parks.NEIGHBORHOOD_MEADOW;
  assert.equal(st.cash, 1422);
  assert.equal(st.dayNumber, 288);
  assert.equal(st.tutorialStep, 12);
  assert.equal(st.claimedTutorialRewards.length, 12);
  assert.equal(m.structures.length, 4);
  for (const s of m.structures) {
    assert.ok(env.qa.CATALOG.STRUCTURES[s.type], `Migrated structure type ${s.type} must exist in CATALOG.STRUCTURES`);
  }
  assert.equal(m.structures.find((s) => s.id === 's1').rotation, 2);
  assert.equal(m.structures.find((s) => s.id === 's3').type, 'PAW_COASTER');
  assert.equal(m.structures.find((s) => s.id === 's3').rotation, 3);
  assert.equal(m.staff[0].customWage, 78);
  assert.equal(m.staff[0].duty, 'REPAIRS');
});

test('M27: [MIGRATION PARITY CHECK] JS legacy Android migrator preserves history, socialFeed, monthlySummaryHistory & price policies', () => {
  const legacyAndroid = {
    version: 2,
    cash: 1422,
    activeParkId: 'meadow',
    dayNumber: 288,
    onboardingStep: 7,
    parks: [
      {
        parkId: 'meadow',
        unlocked: true,
        structures: [{ id: 's1', type: 'puppy_slide', x: 16, y: 18, rot: 0, tier: 5, price: 21 }],
        finances: {
          tAdm: 100, tRide: 50, tCon: 20, tFin: 10, tWag: 40, tMnt: 15, tCns: 0,
          hist: [{ d: 287, a: 540, rt: 390, c: 240, fn: 30, w: 240, m: 110 }]
        },
        socialFeed: [{ id: 'post_1', author: 'Maya & Cooper', stars: 5, body: 'Best slide!', day: 288 }],
        monthlySummaryHistory: [{ month: 9, startDay: 241, endDay: 270, avgRating: 4.9, visitors: 680, revenue: 31400 }],
        ridePricePolicies: { puppy_slide: { ref: 21, anchor: 5, t5: true } }
      }
    ]
  };

  const env = bootGame();
  const res = env.SaveCore.validateAndMigrateSavePayload(JSON.stringify(legacyAndroid));
  assert.equal(res.ok, true);
  const m = res.stateData.parks.NEIGHBORHOOD_MEADOW;

  assert.ok(m.history.length >= 1, 'Legacy finances.hist should migrate into park.history');
  assert.ok(m.socialFeed.length >= 1, 'Legacy socialFeed should migrate');
  assert.ok(m.monthlySummaryHistory.length >= 1, 'Legacy monthlySummaryHistory should migrate');
  assert.ok(m.ridePricePolicies.PUPPY_SLIDE, 'Legacy ridePricePolicies should migrate');
});

test('M28: [CRITICAL CROSS-LAYER CHECK] Output of Kotlin LegacyAndroidSaveMigrator (with PUPPUCCINO_STAND) must not crash JS boot', () => {
  // Exact structure payload shape emitted by Kotlin LegacyAndroidSaveMigrator.kt for Day 288 sample
  const kotlinMigratedOutput = {
    cash: 1422,
    dayNumber: 288,
    dayProgress: 0.42,
    simSpeed: 1,
    activeParkId: 'NEIGHBORHOOD_MEADOW',
    tutorialStep: 7,
    migratedFromLegacyAndroid: true,
    parks: {
      NEIGHBORHOOD_MEADOW: {
        parkId: 'NEIGHBORHOOD_MEADOW',
        unlocked: true,
        admissionFee: 61,
        rating: 5.0,
        structures: [
          { id: 'st_slide_1', type: 'PUPPY_SLIDE', x: 16, y: 18, rotation: 2, tier: 5, condition: 94.5, isBroken: false, price: 21 },
          { id: 'st_pup_1', type: 'PUPPUCCINO_STAND', x: 18, y: 19, rotation: 1, tier: 4, condition: 88, isBroken: false, price: 12 }
        ],
        staff: [
          { id: 'emp_ava', name: 'Ava', role: 'CLEANER', level: 4, duty: 'REPAIRS', morale: 92, customWage: 78 }
        ],
        fences: {},
        pathTiles: { '17,22': 5 }
      }
    }
  };

  const nativeBridge = {
    loadInitialSaveEnvelope() {
      return JSON.stringify({
        hasSave: true,
        migratedFromLegacy: true,
        recoveredFromBackup: false,
        json: JSON.stringify(kotlinMigratedOutput)
      });
    },
    saveUnifiedJsonWithForce() { return true; },
    saveUnifiedJson() { return true; }
  };

  assert.doesNotThrow(() => {
    const env = bootGame({ nativeBridge });
    const m = env.qa.getState().parks.NEIGHBORHOOD_MEADOW;
    for (const s of m.structures) {
      assert.ok(env.qa.CATALOG.STRUCTURES[s.type], `Booted structure ${s.type} must map to a valid CATALOG.STRUCTURES entry`);
    }
  }, 'Booting from Kotlin LegacyAndroidSaveMigrator output must never throw TypeError in assignAttendants/rebuildNav');
});

test('M29: Importing a save with claimed tutorial rewards preserves claim status and prevents duplicate rewards on reload', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  buildRepresentativeParkState(env1);
  const exported = env1.qa.getSaveController().buildPortableExport(env1.qa.getState()).json;

  const storage2 = createStorageMock();
  const env2 = bootGame({ storage: storage2 });
  env2.qa.handleRawImportedSave(exported, 'claimed.json');
  env2.qa.applyConfirmedImport();

  const cashAfterImport = env2.qa.getState().cash;
  // Replay tutorial via Settings button -> cash must not increase when re-completing already-claimed steps
  env2.qa.openModal('settings');
  env2.getEl('btn-replay-tutorial').click();
  env2.qa.confirmTutorialIntro();
  env2.qa.completeTutorialStep(0);
  env2.qa.completeTutorialStep(1);

  assert.equal(env2.qa.getState().cash, cashAfterImport, 'Replaying already-claimed steps after import must not duplicate cash');
  env2.qa.saveState(true);

  const env3 = bootGame({ storage: storage2 });
  assert.equal(env3.qa.getState().claimedTutorialRewards.length, 8);
});

// ============================================================================
// SECTION E: Browser & Android Native Bridge Persistence (A30 - A34)
// ============================================================================

test('A30: Browser persistence survives reload and rotates primary into backup on subsequent saves', () => {
  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  env1.qa.getState().cash = 111;
  env1.qa.saveState(true);
  assert.equal(storage.getItem(env1.SaveCore.SAVE_BACKUP_KEY), null);

  env1.qa.getState().cash = 222;
  env1.qa.saveState(true);
  const bak = JSON.parse(storage.getItem(env1.SaveCore.SAVE_BACKUP_KEY));
  const pri = JSON.parse(storage.getItem(env1.SaveCore.SAVE_KEY));
  assert.equal(bak.data.cash, 111);
  assert.equal(pri.data.cash, 222);

  const env2 = bootGame({ storage });
  assert.equal(env2.qa.getState().cash, 222);
});

test('A31: Android native bridge loads initial envelope, flags backup recovery, enforces seq & mirrors to localStorage', () => {
  const storage = createStorageMock();
  const savedWrites = [];

  const envSeed = bootGame();
  envSeed.qa.getState().cash = 3333;
  envSeed.qa.getState().dayNumber = 22;
  const seedEnv = envSeed.qa.getSaveController().buildPortableExport(envSeed.qa.getState()).envelope;
  seedEnv.saveSeq = 7;

  const nativeBridge = {
    loadInitialSaveEnvelope() {
      return JSON.stringify({
        hasSave: true,
        migratedFromLegacy: false,
        recoveredFromBackup: true,
        json: JSON.stringify(seedEnv)
      });
    },
    saveUnifiedJsonWithForce(json, force) {
      savedWrites.push({ parsed: JSON.parse(json), force });
      return true;
    },
    saveUnifiedJson(json) {
      savedWrites.push({ parsed: JSON.parse(json), force: false });
      return true;
    }
  };

  const env = bootGame({ storage, nativeBridge });
  assert.equal(env.qa.getState().cash, 3333);
  assert.equal(env.qa.getInitialLoadStatus().source, 'android-native');
  assert.equal(env.qa.getInitialLoadStatus().recoveredFromBackup, true);
  assert.ok(env.toasts.some((t) => /backup/i.test(t)));

  env.qa.getState().cash = 3400;
  const res = env.qa.saveState(false);
  assert.equal(res.ok, true);
  assert.equal(res.target, 'android-native');
  assert.equal(savedWrites.length, 1);
  assert.equal(savedWrites[0].parsed.saveSeq, 8, 'Sequence number should increment monotonically from 7 -> 8');
  assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_KEY)).data.cash, 3400, 'Browser mirror should stay synced');
});

test('A32: BarkitectSaveBridge callbacks & BarkitectApp lifecycle hooks flush saves cleanly', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });

  // Export callbacks
  env.toasts.length = 0;
  env.window.BarkitectSaveBridge.onExportResult(false, true, 'Export cancelled.');
  assert.ok(env.toasts.some((t) => /cancelled/i.test(t)));
  env.window.BarkitectSaveBridge.onExportResult(true, false, 'Saved to Downloads!');
  assert.ok(env.toasts.some((t) => /Downloads/i.test(t)));
  env.window.BarkitectSaveBridge.onExportResult(false, false, 'Disk full');
  assert.ok(env.toasts.some((t) => /Disk full/i.test(t)));

  // Import callbacks: cancelled and error
  env.window.BarkitectSaveBridge.onImportResult(false, true, '', '', 'Import cancelled.');
  env.window.BarkitectSaveBridge.onImportResult(false, false, '', '', 'File too large');
  assert.ok(env.toasts.some((t) => /File too large/i.test(t)));

  // Lifecycle flush via BarkitectApp + pagehide + visibilitychange
  env.qa.getState().cash = 777;
  env.window.BarkitectApp.flushSave();
  assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_KEY)).data.cash, 777);

  env.qa.getState().cash = 888;
  env.window.BarkitectApp.setPaused(true);
  assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_KEY)).data.cash, 888);

  env.qa.getState().cash = 999;
  env.window.dispatchEvent({ type: 'pagehide' });
  assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_KEY)).data.cash, 999);

  env.qa.getState().cash = 1010;
  env.document.hidden = true;
  env.document.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_KEY)).data.cash, 1010);
});

test('A33: Export still generates downloadable backup even when localStorage is full/failing', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  env.qa.getState().cash = 5555;
  storage.failWrites = true;

  env.qa.exportCurrentSave();
  assert.equal(env.downloads.length, 1, 'Portable export download must still trigger even if localStorage write failed');
  const blob = env.createdBlobs.get(env.downloads[0].href);
  assert.ok(blob, 'Export blob must exist');
  const exported = JSON.parse(blob.textContent);
  assert.equal(exported.data.cash, 5555);
});

test('A34: Android native bridge clean reset invokes resetUnifiedSave and clears browser mirror', () => {
  const storage = createStorageMock();
  let resetCalledWith = null;
  const nativeBridge = {
    loadInitialSaveEnvelope() { return JSON.stringify({ hasSave: false }); },
    saveUnifiedJsonWithForce() { return true; },
    saveUnifiedJson() { return true; },
    resetUnifiedSave(json) { resetCalledWith = JSON.parse(json); return true; }
  };

  const env = bootGame({ storage, nativeBridge });
  env.qa.getState().cash = 4444;
  env.qa.saveState(true);
  env.qa.getState().cash = 4500;
  env.qa.saveState(true);
  assert.ok(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY));

  env.qa.executeConfirmedReset();
  assert.ok(resetCalledWith, 'Native resetUnifiedSave must be called');
  assert.equal(resetCalledWith.data.cash, 0);
  assert.equal(resetCalledWith.data.dayNumber, 1);
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), null, 'Browser backup must be cleared on reset');
});

// ============================================================================
// SECTION P: Phase 2 Batch 1 Player-Data Protection Regression Tests (P1 - P6)
// ============================================================================

test('P1: Android unsupported future-schema native save does not fall through to stale localStorage, blocks autosaves, and preserves status through boot', () => {
  const storage = createStorageMock();
  const seed = bootGame();
  seed.qa.getState().cash = 4242;
  seed.qa.getState().dayNumber = 19;
  const stalePrimary = seed.qa.getSaveController().buildPortableExport(seed.qa.getState()).json;
  seed.qa.getState().cash = 3131;
  const staleBackup = seed.qa.getSaveController().buildPortableExport(seed.qa.getState()).json;
  storage.setItem(seed.SaveCore.SAVE_KEY, stalePrimary);
  storage.setItem(seed.SaveCore.SAVE_BACKUP_KEY, staleBackup);

  let nativeSaveAttempts = 0;
  const nativeBridge = {
    loadInitialSaveEnvelope() {
      return JSON.stringify({
        hasSave: false,
        json: null,
        migratedFromLegacy: false,
        recoveredFromBackup: false,
        status: 'UNSUPPORTED_FUTURE_SCHEMA',
        unsupportedSchemaVersion: true,
        foundVersion: 99
      });
    },
    saveUnifiedJsonWithForce() {
      nativeSaveAttempts += 1;
      return true;
    },
    saveUnifiedJson() {
      nativeSaveAttempts += 1;
      return true;
    }
  };

  const env = bootGame({ storage, nativeBridge });
  const status = env.qa.getInitialLoadStatus();
  assert.equal(status.found, false);
  assert.equal(status.source, 'unsupported-future-schema');
  assert.equal(status.protectedSource, 'android-native');
  assert.equal(status.unsupportedSchemaVersion, true);
  assert.equal(status.foundVersion, 99);
  assert.equal(env.qa.getSaveController().isFutureSchemaProtected(), true);

  // Must NOT have loaded stale cash (4242) or backup cash (3131) from localStorage
  assert.equal(env.qa.getState().cash, 0);
  assert.equal(nativeSaveAttempts, 0, 'Must never attempt to overwrite newer native save during startup');
  assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), stalePrimary, 'Browser primary mirror must remain untouched');
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), staleBackup, 'Browser backup mirror must remain untouched');
  assert.ok(
    env.toasts.some((t) => /newer park save/i.test(t) && /update/i.test(t)),
    'Boot must show a clear non-destructive update notice'
  );

  // Silent autosaves and forced saves must be blocked while protected without calling native or mutating localStorage
  const toastCountBeforeAutosave = env.toasts.length;
  env.qa.getState().cash = 999;
  const autoRes = env.qa.saveState(true);
  assert.equal(autoRes.ok, false);
  assert.equal(autoRes.blockedByFutureSchema, true);
  assert.equal(env.toasts.length, toastCountBeforeAutosave, 'Silent autosave must not spam repeated error toasts');

  const forcedRes = env.qa.saveState(false, { force: true });
  assert.equal(forcedRes.ok, false);
  assert.equal(forcedRes.blockedByFutureSchema, true);
  assert.equal(nativeSaveAttempts, 0, 'Even forced saves must never overwrite protected native future-schema save');
  assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), stalePrimary);
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), staleBackup);

  // Settings modal should clearly display the non-destructive protection banner
  env.qa.openModal('settings');
  const modalBody = env.document.getElementById('modal-body').innerHTML;
  assert.ok(/Newer Save Protected/i.test(modalBody) && /Update Required/i.test(modalBody));
});

test('P2: Browser/PWA future-schema protection covers all primary, backup, corrupt, and autosave scenarios', () => {
  const seed = bootGame();
  seed.qa.getState().cash = 2222;
  const validV2Json = seed.qa.getSaveController().buildPortableExport(seed.qa.getState()).json;
  const futureV9Envelope = seed.qa.getSaveController().buildPortableExport(seed.qa.getState()).envelope;
  futureV9Envelope.schemaVersion = 9;
  futureV9Envelope.data.cash = 99999;
  const futurePrimaryJson = JSON.stringify(futureV9Envelope);

  const futureBackupEnv = seed.qa.getSaveController().buildPortableExport(seed.qa.getState()).envelope;
  futureBackupEnv.schemaVersion = 12;
  futureBackupEnv.data.cash = 120000;
  const futureBackupJson = JSON.stringify(futureBackupEnv);

  // Direct validateAndMigrateSavePayload structured indicator
  const directCheck = seed.SaveCore.validateAndMigrateSavePayload(futurePrimaryJson);
  assert.equal(directCheck.ok, false);
  assert.equal(directCheck.unsupportedSchemaVersion, true);
  assert.equal(directCheck.foundVersion, 9);

  // Scenario 1: Future-schema primary with valid older backup -> never fall back, preserve both, block autosave
  {
    const storage = createStorageMock();
    storage.setItem(seed.SaveCore.SAVE_KEY, futurePrimaryJson);
    storage.setItem(seed.SaveCore.SAVE_BACKUP_KEY, validV2Json);
    const env = bootGame({ storage });
    const status = env.qa.getInitialLoadStatus();
    assert.equal(status.found, false);
    assert.equal(status.unsupportedSchemaVersion, true);
    assert.equal(status.foundVersion, 9);
    assert.equal(env.qa.getState().cash, 0, 'Must NOT load older backup over future-schema primary');
    assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), futurePrimaryJson);
    assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), validV2Json);

    env.qa.getState().cash = 555;
    const autoRes = env.qa.saveState(true);
    assert.equal(autoRes.ok, false);
    assert.equal(autoRes.blockedByFutureSchema, true);
    assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), futurePrimaryJson, 'Autosave must never overwrite future-schema primary');
    assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), validV2Json, 'Autosave must never overwrite backup');
  }

  // Scenario 2: Future-schema primary with no backup -> preserve primary untouched, block autosave
  {
    const storage = createStorageMock();
    storage.setItem(seed.SaveCore.SAVE_KEY, futurePrimaryJson);
    const env = bootGame({ storage });
    assert.equal(env.qa.getInitialLoadStatus().unsupportedSchemaVersion, true);
    assert.equal(env.qa.getInitialLoadStatus().foundVersion, 9);
    const saveRes = env.qa.saveState(true, { force: true });
    assert.equal(saveRes.ok, false);
    assert.equal(saveRes.blockedByFutureSchema, true);
    assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), futurePrimaryJson);
    assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), null);
  }

  // Scenario 3: Valid primary with corrupt backup -> loads valid primary cleanly and normal saves still work
  {
    const storage = createStorageMock();
    storage.setItem(seed.SaveCore.SAVE_KEY, validV2Json);
    storage.setItem(seed.SaveCore.SAVE_BACKUP_KEY, '{corrupt truncated json');
    const env = bootGame({ storage });
    assert.equal(env.qa.getInitialLoadStatus().found, true);
    assert.equal(env.qa.getInitialLoadStatus().source, 'browser-primary');
    assert.equal(env.qa.getState().cash, 2222);
    env.qa.getState().cash = 2345;
    const saveRes = env.qa.saveState(true);
    assert.equal(saveRes.ok, true);
    assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_KEY)).data.cash, 2345);
    assert.equal(JSON.parse(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY)).data.cash, 2222);
  }

  // Scenario 4: Corrupt primary with valid backup -> recovers cleanly from backup
  {
    const storage = createStorageMock();
    storage.setItem(seed.SaveCore.SAVE_KEY, '{"broken":');
    storage.setItem(seed.SaveCore.SAVE_BACKUP_KEY, validV2Json);
    const env = bootGame({ storage });
    assert.equal(env.qa.getInitialLoadStatus().found, true);
    assert.equal(env.qa.getInitialLoadStatus().source, 'browser-backup');
    assert.equal(env.qa.getInitialLoadStatus().recoveredFromBackup, true);
    assert.equal(env.qa.getState().cash, 2222);
  }

  // Scenario 5a: Corrupt/missing primary with future-schema backup -> preserve both untouched & block autosave
  {
    const storage = createStorageMock();
    storage.setItem(seed.SaveCore.SAVE_KEY, '{"corrupt":');
    storage.setItem(seed.SaveCore.SAVE_BACKUP_KEY, futureBackupJson);
    const env = bootGame({ storage });
    const status = env.qa.getInitialLoadStatus();
    assert.equal(status.found, false);
    assert.equal(status.unsupportedSchemaVersion, true);
    assert.equal(status.protectedSource, 'browser-backup');
    assert.equal(status.foundVersion, 12);
    const saveRes = env.qa.saveState(true);
    assert.equal(saveRes.ok, false);
    assert.equal(saveRes.blockedByFutureSchema, true);
    assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), '{"corrupt":', 'Primary slot must remain untouched');
    assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), futureBackupJson, 'Future-schema backup must remain untouched');
  }

  // Scenario 5b: Valid v2 primary + future-schema backup -> mid-session save detects future backup and refuses to overwrite it
  {
    const storage = createStorageMock();
    storage.setItem(seed.SaveCore.SAVE_KEY, validV2Json);
    storage.setItem(seed.SaveCore.SAVE_BACKUP_KEY, futureBackupJson);
    const env = bootGame({ storage });
    assert.equal(env.qa.getState().cash, 2222);
    env.qa.getState().cash = 2500;
    const saveRes = env.qa.saveState(true);
    assert.equal(saveRes.ok, false);
    assert.equal(saveRes.blockedByFutureSchema, true);
    assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), futureBackupJson, 'Future-schema backup must NEVER be overwritten');
  }
});

test('P3: All 5 live gameplay guest personas and legacy Android personas survive sanitization, save/load, and export/import', () => {
  const LIVE_PERSONAS = [
    'VIP_PAMPERER',
    'COFFEE_CONNOISSEUR',
    'AGILITY_ENTHUSIAST',
    'WEEKEND_EXPLORER',
    'BUDGET_NEIGHBOR'
  ];
  const LEGACY_PERSONAS = [
    'METICULOUS_PLANNER',
    'RUSHED_COMMUTER',
    'FORGETFUL_DREAMER'
  ];

  const storage = createStorageMock();
  const env1 = bootGame({ storage });
  const meadow = env1.qa.getState().parks.NEIGHBORHOOD_MEADOW;

  meadow.guestProfiles = LIVE_PERSONAS.concat(LEGACY_PERSONAS).map((persona, idx) => ({
    profileId: `gp_p_${idx}`,
    ownerName: `Owner ${idx}`,
    dogName: `Pup ${idx}`,
    breed: 'Golden Retriever',
    dogSize: idx % 2 === 0 ? 'SMALL' : 'LARGE',
    ownerPersona: persona,
    coatIdx: 0,
    shirtIdx: 0,
    skinToneIndex: 0,
    hairStyleIndex: 0,
    perkedEars: true,
    scoopDiligence: 0.7,
    fineDays: [],
    offenseDays: [],
    totalFinesCount: 0,
    totalFinesPaid: 0,
    timesBanned: 0,
    dailyOffenseDay: 0,
    dailyOffenseCount: 0
  }));

  meadow.visitors = LIVE_PERSONAS.map((persona, idx) => ({
    id: `vis_p_${idx}`,
    profileId: `gp_p_${idx}`,
    ownerPersona: persona,
    permanentDoubleEntry: false,
    dogName: `Pup ${idx}`,
    breed: 'Golden Retriever',
    ownerName: `Owner ${idx}`,
    dogSize: 'LARGE',
    coatIdx: 0,
    shirtIdx: 0,
    skinToneIndex: 0,
    hairStyleIndex: 0,
    perkedEars: true,
    fx: 17.5,
    fy: 21.5,
    ownerFx: 17.2,
    ownerFy: 21.7,
    activity: 'ROAMING',
    targetStructId: null,
    activeRideStructureId: null,
    queueStructureId: null,
    queueSlotIndex: -1,
    returnTile: null,
    path: [],
    actionTimer: 1,
    stayTimer: 60,
    fun: 75,
    energy: 80,
    thirst: 20,
    dogBladder: 20,
    unscoopedWaste: null,
    weeklyFineCount: 0,
    animPhase: 0
  }));

  meadow.bannedGuests = LIVE_PERSONAS.map((persona, idx) => ({
    profileId: `gp_p_${idx}`,
    ownerName: `Owner ${idx}`,
    dogName: `Pup ${idx}`,
    breed: 'Golden Retriever',
    dogSize: 'LARGE',
    ownerPersona: persona,
    coatIdx: 0,
    shirtIdx: 0,
    bannedDay: 5,
    offensesCount: 4,
    lifetimeOffensesCount: 4,
    offenseDays: [1, 2, 3, 5],
    timesBanned: 1,
    totalFinesPaid: 80,
    appealCooldownSec: 20,
    minAppealEligibleDay: 12,
    sentenceType: 'STANDARD',
    banExpiresDay: null,
    needsEscalationDecision: false,
    activeAppeal: null
  }));

  assert.equal(env1.qa.saveState(true).ok, true);

  // 1. Reload round-trip must preserve every single live & legacy persona exactly
  const env2 = bootGame({ storage });
  const m2 = env2.qa.getState().parks.NEIGHBORHOOD_MEADOW;
  assert.deepEqual(
    m2.guestProfiles.map((g) => g.ownerPersona),
    LIVE_PERSONAS.concat(LEGACY_PERSONAS),
    'All 5 live personas + 3 legacy Android personas must survive save/load round-trip'
  );
  assert.deepEqual(
    m2.visitors.map((v) => v.ownerPersona),
    LIVE_PERSONAS,
    'All 5 live visitor personas must survive save/load round-trip'
  );
  assert.deepEqual(
    m2.bannedGuests.map((b) => b.ownerPersona),
    LIVE_PERSONAS,
    'All 5 live banned-guest personas must survive save/load round-trip'
  );

  // 2. Portable JSON export/import must preserve every persona exactly
  const exportedJson = env2.qa.getSaveController().buildPortableExport(env2.qa.getState()).json;
  const storage3 = createStorageMock();
  const env3 = bootGame({ storage: storage3 });
  assert.equal(env3.qa.handleRawImportedSave(exportedJson, 'personas.json'), true);
  assert.equal(env3.qa.applyConfirmedImport(), true);
  const m3 = env3.qa.getState().parks.NEIGHBORHOOD_MEADOW;
  assert.deepEqual(m3.guestProfiles.map((g) => g.ownerPersona), LIVE_PERSONAS.concat(LEGACY_PERSONAS));
  assert.deepEqual(m3.visitors.map((v) => v.ownerPersona), LIVE_PERSONAS);
  assert.deepEqual(m3.bannedGuests.map((b) => b.ownerPersona), LIVE_PERSONAS);

  // 3. Legacy Android short keys map consistently with LegacyAndroidSaveMigrator.kt, while invalid strings fall back safely
  const legacyShortSave = {
    dayNumber: 4,
    cash: 300,
    parks: [
      {
        parkId: 'meadow',
        unlocked: true,
        guestProfiles: [
          { id: 'lg1', owner: 'A', dog: 'D1', persona: 'planner' },
          { id: 'lg2', owner: 'B', dog: 'D2', persona: 'explorer' },
          { id: 'lg3', owner: 'C', dog: 'D3', persona: 'rushed' },
          { id: 'lg4', owner: 'D', dog: 'D4', persona: 'forgetful' },
          { id: 'lg5', owner: 'E', dog: 'D5', persona: '<script>alert(1)</script>' }
        ]
      }
    ]
  };
  const migrated = env3.SaveCore.validateAndMigrateSavePayload(legacyShortSave);
  assert.equal(migrated.ok, true);
  assert.deepEqual(
    migrated.stateData.parks.NEIGHBORHOOD_MEADOW.guestProfiles.map((g) => g.ownerPersona),
    ['METICULOUS_PLANNER', 'WEEKEND_EXPLORER', 'RUSHED_COMMUTER', 'FORGETFUL_DREAMER', 'WEEKEND_EXPLORER']
  );
});

test('P4: Failed Android native save leaves localStorage primary and backup unchanged and reports failure accurately', () => {
  const storage = createStorageMock();
  let allowNativeSave = true;
  let throwOnSave = false;

  const nativeBridge = {
    loadInitialSaveEnvelope() { return JSON.stringify({ hasSave: false }); },
    saveUnifiedJsonWithForce() {
      if (throwOnSave) throw new Error('Simulated Binder IO failure');
      return allowNativeSave;
    },
    saveUnifiedJson() {
      if (throwOnSave) throw new Error('Simulated Binder IO failure');
      return allowNativeSave;
    }
  };

  const env = bootGame({ storage, nativeBridge });
  // Create valid primary + backup mirrors via two successful native saves
  env.qa.getState().cash = 1000;
  assert.equal(env.qa.saveState(true).ok, true);
  env.qa.getState().cash = 2000;
  assert.equal(env.qa.saveState(true).ok, true);

  const primaryBefore = storage.getItem(env.SaveCore.SAVE_KEY);
  const backupBefore = storage.getItem(env.SaveCore.SAVE_BACKUP_KEY);
  const seqBefore = env.qa.getSaveController().getCurrentSeq();
  assert.equal(JSON.parse(primaryBefore).data.cash, 2000);
  assert.equal(JSON.parse(backupBefore).data.cash, 1000);

  // Native save returns false -> localStorage primary & backup MUST remain untouched
  allowNativeSave = false;
  env.qa.getState().cash = 9999;
  const failRes = env.qa.saveState(true);
  assert.equal(failRes.ok, false);
  assert.equal(failRes.target, 'android-native');
  assert.equal(env.qa.getSaveController().getCurrentSeq(), seqBefore, 'saveSeq must not advance on failed native save');
  assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), primaryBefore, 'localStorage primary must remain unchanged on native failure');
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), backupBefore, 'localStorage backup must remain unchanged on native failure');

  // Native save throws -> localStorage primary & backup MUST also remain untouched
  throwOnSave = true;
  env.qa.getState().cash = 8888;
  const throwRes = env.qa.saveState(true);
  assert.equal(throwRes.ok, false);
  assert.equal(env.qa.getSaveController().getCurrentSeq(), seqBefore);
  assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), primaryBefore);
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), backupBefore);
});

test('P5: Failed Android native reset leaves localStorage primary and backup unchanged and reports failure accurately', () => {
  const storage = createStorageMock();
  let allowReset = false;

  const nativeBridge = {
    loadInitialSaveEnvelope() { return JSON.stringify({ hasSave: false }); },
    saveUnifiedJsonWithForce() { return true; },
    saveUnifiedJson() { return true; },
    resetUnifiedSave() { return allowReset; }
  };

  const env = bootGame({ storage, nativeBridge });
  env.qa.getState().cash = 1500;
  assert.equal(env.qa.saveState(true).ok, true);
  env.qa.getState().cash = 2500;
  assert.equal(env.qa.saveState(true).ok, true);

  const primaryBefore = storage.getItem(env.SaveCore.SAVE_KEY);
  const backupBefore = storage.getItem(env.SaveCore.SAVE_BACKUP_KEY);
  const seqBefore = env.qa.getSaveController().getCurrentSeq();

  const failedReset = env.qa.getSaveController().resetAllAndSaveFresh(env.qa.getState());
  assert.equal(failedReset.ok, false);
  assert.equal(failedReset.target, 'android-native');
  assert.equal(env.qa.getSaveController().getCurrentSeq(), seqBefore, 'saveSeq must not reset when native reset fails');
  assert.equal(storage.getItem(env.SaveCore.SAVE_KEY), primaryBefore, 'localStorage primary must not be cleared when native reset fails');
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), backupBefore, 'localStorage backup must not be cleared when native reset fails');

  // Succeeding native reset still clears backup and updates mirror cleanly
  allowReset = true;
  const okReset = env.qa.getSaveController().resetAllAndSaveFresh(env.qa.getState());
  assert.equal(okReset.ok, true);
  assert.equal(env.qa.getSaveController().getCurrentSeq(), 1);
  assert.equal(storage.getItem(env.SaveCore.SAVE_BACKUP_KEY), null);
});

test('P6: Sticky force:true flag is preserved when a re-entrant non-forced save coalesces over a queued forced save', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });
  const writes = [];
  let controller = null;
  let triggeredReentrant = false;

  const nativeBridge = {
    loadInitialSaveEnvelope() { return JSON.stringify({ hasSave: false }); },
    saveUnifiedJson(json) {
      writes.push({ cash: JSON.parse(json).data.cash, force: false });
      return true;
    },
    saveUnifiedJsonWithForce(json, force) {
      const parsed = JSON.parse(json);
      writes.push({ cash: parsed.data.cash, force: !!force });
      if (!triggeredReentrant) {
        triggeredReentrant = true;
        // 1. Queued forced save arrives while first write is in flight
        const stateMid = Object.assign({}, env.qa.getState(), { cash: 500 });
        const q1 = controller.save(stateMid, { force: true });
        assert.equal(q1.queued, true);
        // 2. Subsequent non-forced save arrives and replaces payload while still in flight
        const stateLatest = Object.assign({}, env.qa.getState(), { cash: 750 });
        const q2 = controller.save(stateLatest, { force: false });
        assert.equal(q2.queued, true);
        // 3. Another save with omitted options arrives while still in flight
        const stateFinal = Object.assign({}, env.qa.getState(), { cash: 900 });
        const q3 = controller.save(stateFinal);
        assert.equal(q3.queued, true);
      }
      return true;
    }
  };

  controller = env.SaveCore.createPersistenceController({ storage, nativeBridge });
  const initialState = Object.assign({}, env.qa.getState(), { cash: 100 });
  const finalRes = controller.save(initialState, { force: false });

  assert.equal(finalRes.ok, true);
  assert.equal(writes.length, 2, 'Single-flight queue must execute first write + single coalesced follow-up write');
  assert.deepEqual(writes[0], { cash: 100, force: false });
  assert.deepEqual(writes[1], { cash: 900, force: true }, 'Latest state must be saved with sticky force:true preserved');
});

test('P7: Sticky force-save queue preserves force across both orderings, resets after consumption, and survives in-flight failures', () => {
  const storage = createStorageMock();
  const env = bootGame({ storage });

  // Case A: Ordinary queued save followed by force save, then another ordinary save, then post-consumption ordinary save
  {
    const writes = [];
    let controller = null;
    let triggeredReentrant = false;

    const nativeBridge = {
      loadInitialSaveEnvelope() { return JSON.stringify({ hasSave: false }); },
      saveUnifiedJson(json) {
        writes.push({ cash: JSON.parse(json).data.cash, force: false });
        return true;
      },
      saveUnifiedJsonWithForce(json, force) {
        writes.push({ cash: JSON.parse(json).data.cash, force: !!force });
        if (!triggeredReentrant) {
          triggeredReentrant = true;
          // 1. Ordinary save queued first
          assert.equal(controller.save(Object.assign({}, env.qa.getState(), { cash: 200 }), { force: false }).queued, true);
          // 2. Force save queued second (ordinary -> force ordering)
          assert.equal(controller.save(Object.assign({}, env.qa.getState(), { cash: 300 }), { force: true }).queued, true);
          // 3. Another ordinary save queued third (force -> ordinary ordering)
          assert.equal(controller.save(Object.assign({}, env.qa.getState(), { cash: 400 }), { force: false }).queued, true);
        }
        return true;
      }
    };

    controller = env.SaveCore.createPersistenceController({ storage, nativeBridge });
    const res1 = controller.save(Object.assign({}, env.qa.getState(), { cash: 100 }), { force: false });
    assert.equal(res1.ok, true);
    assert.equal(writes.length, 2, 'First write plus one coalesced follow-up write');
    assert.deepEqual(writes[0], { cash: 100, force: false });
    assert.deepEqual(writes[1], { cash: 400, force: true }, 'Coalesced save must keep latest snapshot and sticky force:true');

    // After the queued force save is consumed, a subsequent ordinary save must NOT inherit stale force:true
    const res2 = controller.save(Object.assign({}, env.qa.getState(), { cash: 500 }), { force: false });
    assert.equal(res2.ok, true);
    assert.equal(writes.length, 3);
    assert.deepEqual(writes[2], { cash: 500, force: false }, 'Sticky force must reset once consumed by the executed save');
  }

  // Case B: Pure ordinary -> force ordering (exact 2 queued calls) and in-flight failure/exception survival
  {
    const writes = [];
    let controller = null;
    let firstWrite = true;

    const nativeBridge = {
      loadInitialSaveEnvelope() { return JSON.stringify({ hasSave: false }); },
      saveUnifiedJson(json) {
        writes.push({ cash: JSON.parse(json).data.cash, force: false });
        return true;
      },
      saveUnifiedJsonWithForce(json, force) {
        const cash = JSON.parse(json).data.cash;
        writes.push({ cash, force: !!force });
        if (firstWrite) {
          firstWrite = false;
          assert.equal(controller.save(Object.assign({}, env.qa.getState(), { cash: 610 }), { force: false }).queued, true);
          assert.equal(controller.save(Object.assign({}, env.qa.getState(), { cash: 620 }), { force: true }).queued, true);
          throw new Error('Simulated transient first-write failure');
        }
        return true;
      }
    };

    controller = env.SaveCore.createPersistenceController({ storage, nativeBridge });
    const res = controller.save(Object.assign({}, env.qa.getState(), { cash: 600 }), { force: false });
    assert.equal(res.ok, true, 'Queued sticky force save must still flush and succeed after first write throws');
    assert.deepEqual(writes, [
      { cash: 600, force: false },
      { cash: 620, force: true }
    ]);
  }
});


