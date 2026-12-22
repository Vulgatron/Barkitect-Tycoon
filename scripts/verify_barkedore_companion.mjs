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
const barkedoreSrc = fs.readFileSync('docs/barkedore.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');
const docsHtml = fs.readFileSync('docs/index.html', 'utf8');
const rootHtml = fs.readFileSync('index.html', 'utf8');
const docsCss = fs.readFileSync('docs/styles.css', 'utf8');
const docsSw = fs.readFileSync('docs/sw.js', 'utf8');
const rootSw = fs.readFileSync('sw.js', 'utf8');

const qaHookSnippet = `
  B.__QA__ = {
    getState: () => state,
    activePark,
    CATALOG,
    TUTORIAL_STEPS,
    TutorialGate,
    PauseManager,
    Barkedore,
    buildBarkedoreContext,
    isTutorialActive,
    isTutorialIntroPaused,
    confirmTutorialIntro,
    completeTutorialStep,
    advanceTutorialContinue,
    navigateTutorialBack,
    navigateTutorialNext,
    updateTutorialUI,
    updateHud,
    setTool,
    handleCanvasTap,
    spawnVisitor,
    requestHireStaff,
    confirmPendingHire,
    getPendingHire: () => pendingHireCandidate,
    buyPlot,
    openModal,
    closeModal,
    rebuildNav,
    saveState,
    getGatePrerequisite,
    syncOrientationGuard
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__QA__'), 'Failed to attach QA hook to game.js copy');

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

function matchSingleAttrFilter(el, filterStr) {
  const attrRe = /\[data-([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]/g;
  let m;
  let count = 0;
  while ((m = attrRe.exec(filterStr)) !== null) {
    count++;
    const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    const ok = m[2] !== undefined ? el.dataset[key] === m[2] : (key in el.dataset);
    if (!ok) return false;
  }
  return count > 0;
}

function matchSelector(list, selector) {
  const out = [];
  const trimmed = selector.trim();
  for (const el of list) {
    let matched = false;
    if (trimmed.startsWith('.')) {
      matched = el.classList.contains(trimmed.slice(1));
    } else if (trimmed.startsWith('#')) {
      matched = el.id === trimmed.slice(1);
    } else if (trimmed.startsWith('[data-')) {
      matched = matchSingleAttrFilter(el, trimmed);
    } else if (trimmed.includes(' ')) {
      const parts = trimmed.split(/\s+/);
      matched = matchSelector([el], parts[parts.length - 1]).length > 0;
    }
    if (matched) out.push(el);
  }
  return out;
}

function createMockElement(tagName, registry, attrs = {}) {
  const listeners = new Map();
  const children = [];
  const dataset = {};
  const attributes = new Map();
  const classList = createClassList((attrs.class || '').split(/\s+/));
  let _innerHTML = '';
  let _textContent = '';

  for (const [k, v] of Object.entries(attrs)) {
    attributes.set(k, String(v));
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
    onclick: null,
    oninput: null,
    onchange: null,
    children,
    setAttribute(k, v) { attributes.set(k, String(v)); },
    getAttribute(k) { return attributes.has(k) ? attributes.get(k) : null; },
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
      const tagRe = /<(button|div|span|input|svg)\b([^>]*)>/gi;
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

function bootGame(options = {}) {
  const { initialAndroidSaveJson = null } = options;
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

  // Core + Barkedore DOM elements
  [
    ['app', 'div'],
    ['park-sky-canvas', 'canvas'],
    ['park-gl-canvas', 'canvas'],
    ['park-canvas', 'canvas'],
    ['toast-banner', 'div', { class: 'hidden' }],
    ['move-banner', 'div', { class: 'hidden' }],
    ['move-banner-text', 'span'],
    ['rotate-ccw-btn', 'button', { class: 'hidden' }],
    ['rotate-cw-btn', 'button', { class: 'hidden' }],
    ['rotate-cancel-btn', 'button', { class: 'hidden' }],
    ['move-done-btn', 'button'],
    ['inspector-card', 'section', { class: 'hidden' }],
    ['insp-body', 'div'],
    ['dock-items-strip', 'div'],
    ['compact-tabs-row', 'div'],
    ['modal-backdrop', 'div', { class: 'hidden' }],
    ['modal-body', 'div'],
    ['modal-title', 'h2'],
    ['modal-subtitle', 'div'],
    ['modal-icon', 'span'],
    ['modal-card', 'div'],
    ['portrait-rotate-overlay', 'div', { class: 'hidden' }],
    ['side-rail', 'aside'],
    ['side-rail-pull', 'button', { class: 'hidden' }],
    ['rail-pull-dot', 'span', { class: 'hidden' }],
    ['badge-staff', 'span'],
    ['compact-hub-btn', 'button'],
    ['dock-expand-pill', 'button'],
    ['compass-cluster', 'div'],
    ['hud-cash', 'div'],
    ['hud-speed-group', 'div'],
    ['barkedore-tutorial-wrap', 'div', { class: 'barkedore-tutorial-wrap hidden' }],
    ['barkedore-tutorial-avatar', 'button', { class: 'barkedore-tutorial-avatar' }],
    ['barkedore-speaker-row', 'div', { class: 'barkedore-speaker-row' }],
    ['barkedore-speaker-name', 'span', { class: 'barkedore-speaker-name' }],
    ['barkedore-hint-strip', 'div', { class: 'barkedore-hint-strip hidden' }],
    ['barkedore-hint-text', 'span', { class: 'barkedore-hint-text' }],
    ['tutorial-card', 'div', { class: 'tutorial-card barkedore-speech-bubble hidden' }],
    ['tutorial-badge', 'span'],
    ['tutorial-title', 'strong'],
    ['tutorial-grant', 'span', { class: 'hidden' }],
    ['tutorial-skip-btn', 'button'],
    ['tutorial-body', 'div'],
    ['tutorial-visual-hint', 'div', { class: 'hidden' }],
    ['tutorial-progress-row', 'div', { class: 'hidden' }],
    ['tutorial-progress-fill', 'div'],
    ['tutorial-progress-lbl', 'span'],
    ['tutorial-nav-row', 'div', { class: 'hidden' }],
    ['tutorial-back-btn', 'button'],
    ['tutorial-review-pill', 'span', { class: 'hidden' }],
    ['tutorial-next-btn', 'button', { class: 'hidden' }],
    ['tutorial-confirm-row', 'div', { class: 'hidden' }],
    ['tutorial-confirm-btn', 'button'],
    ['tutorial-continue-row', 'div', { class: 'hidden' }],
    ['tutorial-continue-btn', 'button'],
    ['barkedore-assistant-fab', 'button', { class: 'barkedore-assistant-fab hidden' }],
    ['barkedore-fab-avatar', 'span', { class: 'barkedore-fab-avatar' }],
    ['barkedore-assistant-panel', 'aside', { class: 'barkedore-assistant-panel hidden' }],
    ['barkedore-assistant-avatar', 'div', { class: 'barkedore-assistant-avatar' }],
    ['barkedore-assistant-close', 'button', { class: 'icon-close barkedore-assistant-close' }],
    ['barkedore-assistant-tip', 'div', { class: 'barkedore-assistant-tip' }],
    ['barkedore-assistant-topics', 'div', { class: 'barkedore-assistant-topics' }]
  ].forEach(([id, tag, attrs]) => getOrCreateById(id, tag, attrs));

  for (const t of ['inspect', 'relocate', 'bulldoze']) {
    registry.toolBtns.push(createMockElement('button', registry, { 'data-tool': t }));
  }
  for (const tab of ['paths', 'fences', 'attractions', 'amenities', 'staff', 'land', 'finances']) {
    registry.sideTabBtns.push(createMockElement('button', registry, { 'data-tab': tab }));
  }
  for (const modal of ['inventory', 'prices', 'staffRoster', 'ledger', 'social', 'visitors', 'banned', 'gallery', 'analytics', 'settings']) {
    registry.modalBtns.push(createMockElement('button', registry, { 'data-modal': modal }));
  }
  for (const spd of ['0', '1', '2', '3']) {
    registry.speedBtns.push(createMockElement('button', registry, { class: 'speed-btn', 'data-speed': spd }));
  }

  const winListeners = new Map();
  const storageMap = new Map();
  let androidSavedJson = initialAndroidSaveJson;

  const mockDocument = {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    body: { appendChild() {}, removeChild() {} },
    getElementById(id) { return getOrCreateById(id); },
    querySelectorAll(sel) {
      if (sel === '[data-tool]') return registry.toolBtns;
      if (sel === '#side-rail [data-tab]') return registry.sideTabBtns;
      if (sel === '[data-modal]') return registry.modalBtns;
      if (sel === '.speed-btn') return registry.speedBtns;
      if (sel === '[data-compact-tab]') return getOrCreateById('compact-tabs-row').querySelectorAll('[data-compact-tab]');
      if (sel === '#dock-items-strip [data-act]') return getOrCreateById('dock-items-strip').querySelectorAll('[data-act]');
      if (sel === '.tutorial-spotlight') {
        const all = [
          ...registry.byId.values(),
          ...registry.toolBtns,
          ...registry.sideTabBtns,
          ...registry.modalBtns,
          ...registry.speedBtns,
          ...getOrCreateById('dock-items-strip').children
        ];
        return all.filter((e) => e.classList.contains('tutorial-spotlight'));
      }
      if (sel.startsWith('#side-rail ')) return matchSelector(registry.sideTabBtns.concat(registry.modalBtns), sel.slice('#side-rail '.length));
      if (sel.startsWith('#dock-items-strip ')) return matchSelector(getOrCreateById('dock-items-strip').children, sel.slice('#dock-items-strip '.length));
      if (sel.startsWith('#')) {
        const el = registry.byId.get(sel.slice(1));
        return el ? [el] : [];
      }
      if (sel.startsWith('[data-')) {
        const pool = [
          ...registry.modalBtns,
          ...getOrCreateById('modal-body').children,
          ...getOrCreateById('dock-items-strip').children,
          ...getOrCreateById('barkedore-assistant-topics').children
        ];
        return matchSelector(pool, sel);
      }
      return [];
    },
    querySelector(sel) { return mockDocument.querySelectorAll(sel)[0] || null; },
    createElement(tag) { return createMockElement(tag, registry); },
    addEventListener() {}
  };

  const sandbox = {
    console, Date, Math, JSON, Set, Map, Array, Object, Number, String, Boolean,
    RegExp, Error, Float32Array, Uint8Array, Uint16Array, Int32Array,
    URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} },
    Blob: class MockBlob { constructor(parts) { this.parts = parts; } },
    innerWidth: VIEW_W,
    innerHeight: VIEW_H,
    devicePixelRatio: 1,
    document: mockDocument,
    localStorage: {
      getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
      setItem(k, v) { storageMap.set(k, String(v)); },
      removeItem(k) { storageMap.delete(k); }
    },
    screen: { orientation: { addEventListener() {} } },
    performance: { now: () => Date.now() },
    navigator: { userAgent: 'Barkedore-Verify', vibrate() {} },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    scrollTo: () => {},
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    BarkitectNative: {
      loadInitialSaveEnvelope() {
        return JSON.stringify({ hasSave: !!androidSavedJson, json: androidSavedJson, migratedFromLegacy: false, recoveredFromBackup: false });
      },
      saveUnifiedJsonWithForce(json) { androidSavedJson = String(json); return true; },
      saveUnifiedJson(json) { androidSavedJson = String(json); return true; },
      resetUnifiedSave(json) { androidSavedJson = String(json); return true; },
      haptic() {}
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  vm.runInContext(navSrc, sandbox, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, sandbox, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, sandbox, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, sandbox, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(renderSrc, sandbox, { filename: 'docs/render.js' });
  vm.runInContext(barkedoreSrc, sandbox, { filename: 'docs/barkedore.js' });
  vm.runInContext(gameSrc, sandbox, { filename: 'docs/game.js' });

  for (const fn of (winListeners.get('DOMContentLoaded') || [])) fn();

  const B = sandbox.Barkitect;
  const QA = B.__QA__;

  const worldToScreen = (wx, wy) => B.IsoMath.worldToScreen(wx, wy, 0, QA.activePark().camera, VIEW_W, VIEW_H);
  const tapWorld = (wx, wy) => {
    const pt = worldToScreen(wx, wy);
    QA.handleCanvasTap(pt.x, pt.y, VIEW_W, VIEW_H);
  };
  const tapEdge = (x, y, horizontal) => tapWorld(horizontal ? x + 0.5 : x, horizontal ? y : y + 0.5);
  const tapContinue = () => {
    const btn = mockDocument.getElementById('tutorial-continue-btn');
    btn.click();
  };

  return {
    B, QA, document: mockDocument, registry, tapWorld, tapEdge, tapContinue,
    getAndroidSavedJson: () => androidSavedJson
  };
}

function buildPerimeterEdges(x0, y0, w, h, skipEdge = null) {
  const edges = [];
  for (let x = x0; x < x0 + w; x++) {
    edges.push({ x, y: y0, horizontal: true });
    edges.push({ x, y: y0 + h, horizontal: true });
  }
  for (let y = y0; y < y0 + h; y++) {
    edges.push({ x: x0, y, horizontal: false });
    edges.push({ x: x0 + w, y, horizontal: false });
  }
  if (!skipEdge) return edges;
  return edges.filter((e) => !(e.x === skipEdge.x && e.y === skipEdge.y && e.horizontal === skipEdge.horizontal));
}

// 1. Barkedore welcome intro & exact identity
test('1. Barkedore introduces himself at tutorial start with exact name, welcome line, and paused Step 1', () => {
  const env = bootGame();
  const wrap = env.document.getElementById('barkedore-tutorial-wrap');
  const card = env.document.getElementById('tutorial-card');
  const speaker = env.document.getElementById('barkedore-speaker-name');
  const body = env.document.getElementById('tutorial-body');
  const fab = env.document.getElementById('barkedore-assistant-fab');

  assert.equal(wrap.classList.contains('hidden'), false, 'Docked Barkedore tutorial wrap must be visible on fresh start');
  assert.equal(card.classList.contains('hidden'), false, 'Tutorial speech bubble must be visible');
  assert.equal(fab.classList.contains('hidden'), true, 'Post-tutorial assistant FAB must stay hidden while tutorial is active');
  assert.ok(speaker.textContent.includes('Barkedore'), 'Speaker badge must clearly identify Barkedore');
  assert.ok(
    body.textContent.includes("Well, hello there! I'm Barkedore, your official park companion!"),
    'Opening speech bubble must contain Barkedore welcome dialogue'
  );
  assert.equal(env.QA.Barkedore.getDebugState().mood, 'welcome', 'Barkedore must show welcoming mood on intro');
  assert.equal(env.QA.isTutorialIntroPaused(), true, 'Tutorial must remain paused until Let\'s Go is tapped');
});

// 2. Exact official icon cutout & articulated animation rig across splash, tutorial, and corner assistant
test('2. Barkedore uses exact official icon cutout layers with full articulated animation rig across all surfaces', () => {
  // Verify all 8 extracted icon-cutout PNG layers exist on disk (seated tutorial + walking splash rig)
  for (const spriteFile of [
    'barkedore_full.png',
    'barkedore_tail.png',
    'barkedore_body.png',
    'barkedore_head.png',
    'barkedore_torso.png',
    'barkedore_leg_fl.png',
    'barkedore_leg_fr.png',
    'barkedore_leg_hind.png'
  ]) {
    const p = `docs/icons/${spriteFile}`;
    assert.ok(fs.existsSync(p) && fs.statSync(p).size > 2000, `Missing extracted Barkedore cutout sprite: ${p}`);
  }

  const env = bootGame();
  const tutSvg = env.document.getElementById('barkedore-tutorial-avatar').innerHTML;
  const fabSvg = env.document.getElementById('barkedore-fab-avatar').innerHTML;

  // Verify splash screen, docked tutorial companion, and corner assistant icon all use the exact icon-cutout rig
  const splashSlice = docsHtml.slice(docsHtml.indexOf('id="loading-dog-mascot"'));
  assert.ok(
    splashSlice.includes('data-art-source="icon-cutout-rig"') &&
      splashSlice.includes('barkedore_tail.png') &&
      splashSlice.includes('barkedore_torso.png') &&
      splashSlice.includes('barkedore_leg_fl.png') &&
      splashSlice.includes('barkedore_leg_fr.png') &&
      splashSlice.includes('barkedore_leg_hind.png') &&
      splashSlice.includes('barkedore_head.png'),
    'Splash screen #loading-dog-mascot must use the 6-layer articulated icon-exact walking rig'
  );
  for (const signature of [
    'data-art-source="icon-cutout-rig"',
    'barkedore_tail.png',
    'barkedore_body.png',
    'barkedore_head.png',
    'bd-tail',
    'bd-body',
    'bd-head',
    'bd-eyelids-blink',
    'bd-eyes-happy'
  ]) {
    assert.ok(tutSvg.includes(signature), `Docked Barkedore SVG must include articulated icon-cutout token: ${signature}`);
  }
  for (const signature of [
    'data-art-source="icon-cutout-rig"',
    'barkedore_head.png',
    'bd-head',
    'bd-eyelids-blink',
    'bd-eyes-happy'
  ]) {
    assert.ok(fabSvg.includes(signature), `Assistant corner portrait SVG must include animated icon head token: ${signature}`);
  }

  // Verify frameless transparent tutorial cutout & full animation keyframes in CSS
  assert.ok(docsCss.includes('background: transparent;'), 'Docked tutorial Barkedore must render as a clean frameless transparent cutout');
  assert.ok(docsCss.includes('@keyframes barkedoreBlink'), 'Natural periodic blinking keyframes must exist');
  assert.ok(docsCss.includes('@keyframes barkedoreBreathe'), 'Gentle breathing keyframes must exist');
  assert.ok(docsCss.includes('@keyframes barkedoreCornerHeadIdle'), 'Subtle corner-icon head tilt keyframes must exist');
});

// 3. Consistent naming across HTML, JS, and UI surfaces
test('3. Official mascot name Barkedore is used consistently across HTML, ARIA labels, and controller', () => {
  assert.equal(docsHtml.includes('Barkedore'), true);
  assert.equal(rootHtml.includes('Barkedore'), true);
  assert.ok(docsHtml.includes('id="barkedore-tutorial-wrap"'));
  assert.ok(docsHtml.includes('id="barkedore-assistant-fab"'));
  assert.ok(docsHtml.includes('id="barkedore-assistant-panel"'));
  assert.ok(rootHtml.includes('id="barkedore-tutorial-wrap"'));
  assert.ok(rootHtml.includes('id="barkedore-assistant-fab"'));
  assert.ok(rootHtml.includes('id="barkedore-assistant-panel"'));
  const env = bootGame();
  assert.equal(env.QA.Barkedore.MASCOT_NAME, 'Barkedore');
});

// 4 & 5 & 6 & 9 & 10. Full 12-step tutorial guided by Barkedore with celebrations, preserved 2x3 fence rules, and graduation
test('4. Barkedore guides all 12 tutorial steps, celebrates completions, preserves 2x3 fence rules, and graduates cleanly', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();

  // Confirm Let's Go
  env.document.getElementById('tutorial-confirm-btn').click();
  assert.equal(st.tutorialIntroConfirmed, true);
  assert.equal(st.simSpeed, 1);

  // Step 1: Gate income
  env.QA.spawnVisitor(park);
  env.QA.spawnVisitor(park);
  assert.equal(st.tutorialAwaitingContinue, true);
  assert.equal(env.QA.Barkedore.getDebugState().mood, 'celebrate');
  env.tapContinue();
  assert.equal(st.tutorialStep, 1);

  // Step 2: Camera 3D
  env.document.getElementById('cam-zoom-in').click();
  assert.equal(env.QA.Barkedore.getDebugState().mood, 'celebrate');
  env.tapContinue();
  assert.equal(st.tutorialStep, 2);

  // Step 3: Paths
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(17.5, 22.5);
  env.tapWorld(17.5, 21.5);
  env.tapWorld(17.5, 20.5);
  env.tapContinue();
  assert.equal(st.tutorialStep, 3);

  // Step 4: Verify 2x3 enclosure guidance keywords & actual rule enforcement remain intact
  const step4Text = env.document.getElementById('tutorial-body').textContent;
  assert.ok(step4Text.includes('2 tiles') && step4Text.includes('3 tiles') && step4Text.toLowerCase().includes('gate'));
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  const gateEdge = { x: 14, y: 18, horizontal: true };
  for (const e of buildPerimeterEdges(13, 16, 3, 2, gateEdge)) {
    env.tapEdge(e.x, e.y, e.horizontal);
  }
  assert.equal(env.QA.getGatePrerequisite(park).unlocked, true);
  env.QA.setTool({ kind: 'fence', tier: 1, isGate: true });
  env.tapEdge(gateEdge.x, gateEdge.y, gateEdge.horizontal);
  assert.equal(park.paddocks.length, 1);
  env.tapContinue();
  assert.equal(st.tutorialStep, 4);

  // Step 5–8: Amenities, Attraction, Concession, Ride
  env.QA.setTool({ kind: 'structure', type: 'WATER_BOWL' });
  env.tapWorld(19.5, 20.5);
  env.tapContinue();

  env.QA.setTool({ kind: 'structure', type: 'AGILITY_RAMP' });
  env.tapWorld(20.5, 16.5);
  env.tapContinue();

  env.QA.setTool({ kind: 'structure', type: 'TREAT_STAND' });
  env.tapWorld(14.5, 20.5);
  env.tapContinue();

  env.QA.setTool({ kind: 'structure', type: 'PUPPY_SLIDE' });
  env.tapWorld(18.5, 13.5);
  env.tapContinue();

  // Step 9: Staff
  env.QA.requestHireStaff('ATTENDANT');
  env.QA.confirmPendingHire(env.QA.getPendingHire().token);
  env.QA.requestHireStaff('SCOOPER');
  env.QA.confirmPendingHire(env.QA.getPendingHire().token);
  env.tapContinue();

  // Step 10: Pricing
  env.QA.openModal('prices');
  env.document.getElementById('price-adm-up').click();
  env.tapContinue();

  // Step 11: Emergency Repairs
  env.QA.openModal('inventory');
  env.document.getElementById('modal-body').querySelector('[data-fix-s]').click();
  env.tapContinue();

  // Step 12: Land Expansion -> Proud graduation mood before Finish Tutorial
  env.QA.buyPlot(0, 1);
  assert.equal(st.tutorialAwaitingContinue, true);
  assert.equal(env.QA.Barkedore.getDebugState().mood, 'proud', 'Final step completion must trigger proud graduation mood');
  env.tapContinue();

  // Post-graduation state: tutorial hidden, optional Barkedore assistant FAB visible
  assert.equal(env.QA.isTutorialActive(), false);
  assert.equal(env.document.getElementById('barkedore-tutorial-wrap').classList.contains('hidden'), true);
  assert.equal(env.document.getElementById('barkedore-assistant-fab').classList.contains('hidden'), false);
});

// 7. Encouraging reaction on player mistake during tutorial
test('5. Barkedore responds with encouraging expression and note on invalid placement during tutorial', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 3;
  st.cash = 400;
  env.QA.updateHud();

  env.QA.setTool({ kind: 'fence', tier: 1, isGate: false });
  env.tapEdge(1, 1, true); // outside owned bounds

  const dbg = env.QA.Barkedore.getDebugState();
  assert.equal(dbg.mood, 'encourage', 'Invalid placement must trigger encouraging mood');
  assert.ok(dbg.reactionNote && dbg.reactionNote.length > 10, 'Encouraging coaching note must be populated');
  assert.equal(env.document.getElementById('barkedore-hint-strip').classList.contains('hidden'), false);
});

// 8. Smart 20-second contextual stuck-player hints (non-repeating, pause-aware, progress-reset, tap-on-demand)
test('6. Stuck-player hint appears after 20s without progress, fires once per step, respects pause/progress, and works on tap', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2; // Lay Park Paths
  st.tutorialViewStep = 2;
  st.cash = 200;
  st.simSpeed = 1;
  env.QA.updateHud();

  const ctx = () => env.QA.buildBarkedoreContext(park);

  // 15s elapsed -> not yet shown
  env.QA.Barkedore.tick(15, ctx());
  assert.equal(env.QA.Barkedore.getDebugState().activeHintText, null);

  // Place 1 path tile (enters build tool auto-pause) -> resets 20s inactivity timer!
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.tapWorld(17.5, 22.5);
  assert.equal(st.tutorialProgress.pathsPlaced, 1);
  assert.equal(env.QA.Barkedore.getDebugState().idleElapsedSec, 0, 'Progress must reset stuck-hint timer');

  // While manually paused in inspect mode (simSpeed === 0), timer must NOT trigger false stuck hint
  env.QA.setTool({ kind: 'inspect' });
  st.simSpeed = 0;
  env.QA.Barkedore.tick(30, ctx());
  assert.equal(env.QA.Barkedore.getDebugState().activeHintText, null, 'Manual pause must not trigger stuck hint');

  // While reviewing an earlier step, timer must NOT trigger stuck hint
  st.simSpeed = 1;
  st.tutorialViewStep = 1;
  env.QA.Barkedore.tick(30, ctx());
  assert.equal(env.QA.Barkedore.getDebugState().activeHintText, null, 'Step review must not trigger stuck hint');
  st.tutorialViewStep = 2;
  env.QA.updateHud();

  // Even while holding the Path build tool (build auto-pause), 20s without progress shows a single gentle hint
  env.QA.setTool({ kind: 'path', tier: 1 });
  env.QA.Barkedore.tick(20.1, ctx());
  const hint1 = env.QA.Barkedore.getDebugState().activeHintText;
  assert.ok(hint1 && hint1.includes('Hint:'), 'Contextual hint must appear after 20s without progress');
  assert.equal(env.document.getElementById('barkedore-hint-strip').classList.contains('hidden'), false);
  assert.deepEqual(env.QA.Barkedore.getDebugState().hintShownSteps, ['paths']);

  // Verify tapping docked Barkedore also surfaces on-demand hint on another step without waiting 20s
  st.tutorialStep = 4; // Amenities
  st.tutorialViewStep = 4;
  env.QA.updateHud();
  assert.equal(env.QA.Barkedore.getDebugState().activeHintText, null);
  env.document.getElementById('barkedore-tutorial-avatar').click();
  assert.ok(env.QA.Barkedore.getDebugState().activeHintText.includes('Water Bowl'));
});

// 11. Skipping tutorial stops tutorial dialogue immediately & shows optional assistant button
test('7. Skipping tutorial silences tutorial dialogue and transitions to optional Barkedore assistant icon', () => {
  const env = bootGame();
  const st = env.QA.getState();
  st.tutorialIntroConfirmed = true;
  st.tutorialStep = 2;
  env.QA.updateHud();

  env.document.getElementById('tutorial-skip-btn').click();
  env.document.getElementById('btn-confirm-skip-tutorial').click();

  assert.equal(env.QA.isTutorialActive(), false);
  assert.equal(env.document.getElementById('barkedore-tutorial-wrap').classList.contains('hidden'), true);
  assert.equal(env.document.getElementById('barkedore-assistant-fab').classList.contains('hidden'), false);
  assert.equal(env.document.getElementById('barkedore-assistant-panel').classList.contains('hidden'), true, 'Assistant must stay closed until player opts in');
  assert.equal(env.QA.Barkedore.getDebugState().activeHintText, null);
});

// 12. Post-tutorial assistant open/close, live park pulse, and strictly real feature topics
test('8. Optional post-tutorial Barkedore assistant opens, closes, gives live Park Pulse tips, and covers real features only', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();
  st.tutorialStep = 12;
  st.tutorialIntroConfirmed = true;
  env.QA.updateHud();

  // Add a broken attraction to verify dynamic Live Park Pulse advice
  park.structures.push({
    id: 's_broken', type: 'PUPPY_SLIDE', x: 18, y: 18, rotation: 0, tier: 1,
    condition: 18, isBroken: true, price: 7
  });

  const fab = env.document.getElementById('barkedore-assistant-fab');
  const panel = env.document.getElementById('barkedore-assistant-panel');
  const tip = env.document.getElementById('barkedore-assistant-tip');

  assert.equal(fab.classList.contains('hidden'), false);
  fab.click();
  assert.equal(panel.classList.contains('hidden'), false, 'Tapping Barkedore FAB must open assistant popover');
  assert.ok(tip.textContent.toLowerCase().includes('repair'), 'Live Park Pulse must advise repairing the broken Puppy Slide');

  // Switch through real feature topic chips (Move & Rotate includes drag-and-drop!)
  const topics = env.document.getElementById('barkedore-assistant-topics');
  const moveChip = topics.querySelector('[data-bd-topic="moving"]');
  assert.ok(moveChip, 'Move & Rotate topic chip must exist');
  moveChip.click();
  assert.ok(tip.textContent.toLowerCase().includes('drag'), 'Move & Rotate advice must mention real drag-and-drop & Park Entrance Gate');

  const dogsChip = topics.querySelector('[data-bd-topic="dogs"]');
  assert.ok(dogsChip);
  dogsChip.click();
  assert.ok(tip.textContent.includes('Ball Launcher'), 'Dogs & Play advice must reflect real implemented Ball Launcher & play structures');

  // Close button dismisses cleanly
  env.document.getElementById('barkedore-assistant-close').click();
  assert.equal(panel.classList.contains('hidden'), true);

  // Opening any modal auto-closes the assistant panel
  fab.click();
  assert.equal(panel.classList.contains('hidden'), false);
  env.QA.openModal('settings');
  assert.equal(panel.classList.contains('hidden'), true);
});

// 13 & 14. Portrait orientation warning priority & non-interference with Move/Rotate/Camera
test('9. Mandatory portrait orientation warning takes full priority over Barkedore and freezes hint timer', () => {
  const env = bootGame();
  const st = env.QA.getState();
  const park = env.QA.activePark();

  // Case A: Post-tutorial assistant open -> rotate to portrait -> closes assistant & hides FAB
  st.tutorialStep = 12;
  st.tutorialIntroConfirmed = true;
  env.QA.updateHud();
  env.document.getElementById('barkedore-assistant-fab').click();
  assert.equal(env.document.getElementById('barkedore-assistant-panel').classList.contains('hidden'), false);

  env.QA.syncOrientationGuard(412, 915, { immediate: true });
  assert.equal(st.isPortraitBlocked, true);
  assert.equal(env.document.getElementById('portrait-rotate-overlay').classList.contains('hidden'), false);
  assert.equal(env.document.getElementById('barkedore-assistant-panel').classList.contains('hidden'), true);
  assert.equal(env.document.getElementById('barkedore-assistant-fab').classList.contains('hidden'), true);

  // Case B: Mid-tutorial in portrait -> 20s stuck hint timer must remain frozen
  st.tutorialStep = 2;
  env.QA.updateHud();
  env.QA.Barkedore.tick(45, env.QA.buildBarkedoreContext(park));
  assert.equal(env.QA.Barkedore.getDebugState().activeHintText, null, 'Portrait pause must freeze Barkedore hint timer');

  // Verify CSS z-index layering keeps portrait overlay strictly above Barkedore
  assert.ok(docsCss.includes('z-index: 9999;'), 'Portrait overlay must remain at z-index 9999');
  assert.ok(docsCss.includes('.barkedore-tutorial-wrap {\n  pointer-events: none;'), 'Tutorial companion wrapper must not block canvas input');
});

// 15 & 16. Save/reload persistence mid-tutorial & tutorial replay behavior
test('10. Saving & reloading mid-tutorial restores exact Barkedore step state; Replay resets Barkedore cleanly', () => {
  const env1 = bootGame();
  const st1 = env1.QA.getState();
  st1.tutorialIntroConfirmed = true;
  st1.tutorialStep = 4; // Amenities
  st1.tutorialViewStep = 4;
  st1.claimedTutorialRewards = ['gate_income', 'camera_3d', 'paths', 'fences'];
  st1.cash = 300;
  env1.QA.saveState(true, { force: true });
  const savedJson = env1.getAndroidSavedJson();
  assert.ok(savedJson);

  // Reload into fresh environment -> Barkedore restores Step 5 (Amenities) immediately without re-showing Step 1 welcome
  const env2 = bootGame({ initialAndroidSaveJson: savedJson });
  assert.equal(env2.QA.getState().tutorialStep, 4);
  assert.equal(env2.QA.getState().tutorialIntroConfirmed, true);
  assert.equal(env2.document.getElementById('tutorial-badge').textContent, 'STEP 5/12');
  assert.ok(env2.document.getElementById('tutorial-body').textContent.includes('Water Bowl'));
  assert.equal(env2.document.getElementById('barkedore-tutorial-wrap').classList.contains('hidden'), false);

  // Replay tutorial from Settings -> restores Barkedore welcome intro while preserving claimed rewards
  env2.QA.openModal('settings');
  env2.document.getElementById('btn-replay-tutorial').click();
  assert.equal(env2.QA.getState().tutorialStep, 0);
  assert.equal(env2.QA.getState().tutorialIntroConfirmed, false);
  assert.ok(env2.document.getElementById('tutorial-body').textContent.includes("I'm Barkedore"));
  assert.equal(env2.QA.Barkedore.getDebugState().mood, 'welcome');
  assert.deepEqual(Array.from(env2.QA.getState().claimedTutorialRewards), ['gate_income', 'camera_3d', 'paths', 'fences']);
});

// 17. PWA sync & mobile landscape styling checks
test('11. PWA service workers, HTML entries, and mobile landscape CSS are synchronized for Barkedore', () => {
  assert.ok(docsSw.includes("barkitect-pwa-v56") && docsSw.includes("'./barkedore.js'"));
  assert.ok(rootSw.includes("barkitect-pwa-v56") && rootSw.includes("'./docs/barkedore.js'"));
  for (const layer of [
    'barkedore_full.png',
    'barkedore_tail.png',
    'barkedore_body.png',
    'barkedore_head.png',
    'barkedore_torso.png',
    'barkedore_leg_fl.png',
    'barkedore_leg_fr.png',
    'barkedore_leg_hind.png'
  ]) {
    assert.ok(docsSw.includes(`./icons/${layer}`), `docs/sw.js must precache ${layer}`);
    assert.ok(rootSw.includes(`./docs/icons/${layer}`), `sw.js must precache ${layer}`);
  }
  assert.ok(docsHtml.includes('<script src="./barkedore.js"></script>'));
  assert.ok(rootHtml.includes('<script src="./docs/barkedore.js"></script>'));
  const mobileMediaMarker = '@media (max-height: 500px), (max-width: 900px)';
  const mobileMediaStart = docsCss.indexOf(mobileMediaMarker);
  assert.ok(mobileMediaStart !== -1, 'docs/styles.css must define the small-screen/mobile-landscape media query');
  const nextMediaIdx = docsCss.indexOf('@media ', mobileMediaStart + mobileMediaMarker.length);
  const mobileMediaBlock = nextMediaIdx === -1
    ? docsCss.slice(mobileMediaStart)
    : docsCss.slice(mobileMediaStart, nextMediaIdx);
  for (const selector of [
    '.barkedore-tutorial-wrap',
    '.barkedore-tutorial-avatar',
    '.barkedore-assistant-fab',
    '.barkedore-assistant-fab.dock-raised',
    '.barkedore-fab-label',
    '.barkedore-assistant-panel',
    '.barkedore-assistant-panel.dock-raised'
  ]) {
    assert.ok(
      mobileMediaBlock.includes(selector),
      `Small-screen/mobile-landscape CSS block must include Barkedore rule: ${selector}`
    );
  }
  assert.ok(docsCss.includes('@media (prefers-reduced-motion: reduce)'));
});
