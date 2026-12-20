import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

const docsCss = fs.readFileSync(path.join(DOCS_DIR, 'styles.css'), 'utf8');
const docsHtml = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const gameSrc = fs.readFileSync(path.join(DOCS_DIR, 'game.js'), 'utf8');
const docsSw = fs.readFileSync(path.join(DOCS_DIR, 'sw.js'), 'utf8');
const rootSw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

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

function extractCssBlock(css, selectorLiteral) {
  const escaped = selectorLiteral.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[},\\n\\r\\s])${escaped}[^{]*\\{([^}]*)\\}`, 'm');
  const m = css.match(re);
  return m ? m[1] : null;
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
        `  B.__vcHooks = {
    getState: () => state,
    activePark: () => activePark(),
    openModal: (k) => openModal(k),
    closeModal: () => closeModal(),
    renderDockStrip: () => renderDockStrip()
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const hooks = window.Barkitect.__vcHooks;
  hooks.getState().tutorialStep = -1;
  hooks.getState().tutorialIntroConfirmed = true;
  return {
    dom,
    window,
    document,
    B: window.Barkitect,
    hooks
  };
}

test('VC1. P1-1 & P3-2: All management-modal .fg-* utility classes and Firefox range rules have substantive CSS definitions', () => {
  const checks = [
    ['.fg-row', ['display: flex', 'justify-content: space-between', 'flex-wrap: wrap']],
    ['.fg-title', ['font-weight: 800', 'color: var(--text-primary)']],
    ['.fg-meta', ['color: var(--text-secondary)']],
    ['.fg-slider-wrap', ['display: flex', 'align-items: center']],
    ['.fg-stepper-group', ['display: inline-flex', 'align-items: center']],
    ['.fg-link-btn', ['border-radius: 10px', 'color: var(--gold)', 'cursor: pointer']],
    ['.fg-count-pill', ['border-radius: 999px', 'color: var(--meadow-light)']],
    ['.fg-section-head h3', ['font-weight: 800', 'color: var(--text-primary)']],
    ['.fg-section-head p', ['color: var(--text-secondary)']],
    ['.fg-reason-right', ['font-weight: 800', 'white-space: nowrap']],
    ['.fg-reason-right.warn', ['color: #fca5a5']],
    ['.fg-tier-pill.hi', ['color: var(--gold)']],
    ['.fg-range.warn', ['linear-gradient']],
    ['.fg-range::-moz-range-track', ['border-radius: 999px']],
    ['.fg-range::-moz-range-thumb', ['background: #6ee787', 'cursor: pointer']],
    ['.fg-range.warn::-moz-range-thumb', ['background: #fca5a5']],
    ['.fg-hire-title', ['font-weight: 800', 'var(--hire-col']],
    ['.fg-hire-sub', ['color: var(--text-secondary)']]
  ];

  for (const [selector, expectedDecls] of checks) {
    const body = extractCssBlock(docsCss, selector);
    assert.ok(body, `Missing CSS rule for selector: ${selector}`);
    for (const decl of expectedDecls) {
      assert.ok(
        body.includes(decl),
        `Selector ${selector} must include "${decl}", got: ${body.trim()}`
      );
    }
  }
});

test('VC2. P1-2 & P1-4: Alias selectors (.paw-sub, .barkfeed-posts) are wired and undefined --text-muted is eliminated', () => {
  const pawBody = extractCssBlock(docsCss, '.paw-sub');
  assert.ok(pawBody, '.paw-sub must have a CSS rule (aliased onto .fg-avatar-paw)');
  assert.ok(pawBody.includes('position: absolute') && pawBody.includes('background: var(--gold)'));

  const postsBody = extractCssBlock(docsCss, '.barkfeed-posts');
  assert.ok(postsBody, '.barkfeed-posts must have a CSS rule (aliased onto .barkfeed-list)');
  assert.ok(postsBody.includes('display: flex') && postsBody.includes('flex-direction: column') && postsBody.includes('gap: 10px'));

  const negCopySpan = extractCssBlock(docsCss, '.neg-double-copy span');
  assert.ok(negCopySpan && negCopySpan.includes('color: var(--text-secondary)'));
  assert.equal(docsCss.includes('--text-muted'), false, 'docs/styles.css must contain zero undefined --text-muted references');
});

test('VC3. P1-3, P2-4 & P3-3: Root and docs HTML share identical modal header structure and synced analytics/rail tooltips', () => {
  for (const [label, html] of [['docs/index.html', docsHtml], ['index.html', rootHtml]]) {
    const dom = new JSDOM(html);
    const { document } = dom.window;

    assert.ok(document.querySelector('.modal-header .modal-header-main'), `${label} missing .modal-header-main`);
    assert.equal(document.querySelector('.modal-head-left'), null, `${label} must not retain stale .modal-head-left`);
    assert.equal(document.querySelector('.modal-head-text'), null, `${label} must not retain stale .modal-head-text`);

    const icon = document.getElementById('modal-icon');
    assert.ok(icon && icon.tagName === 'SPAN' && icon.classList.contains('modal-icon-ring') && icon.classList.contains('hidden'), `${label} #modal-icon mismatch`);
    assert.equal(icon.getAttribute('aria-hidden'), 'true', `${label} #modal-icon must have aria-hidden="true"`);

    const titleGroup = document.querySelector('.modal-header-main .modal-title-group');
    assert.ok(titleGroup && titleGroup.querySelector('#modal-title'), `${label} missing .modal-title-group > #modal-title`);

    const subtitle = document.getElementById('modal-subtitle');
    assert.ok(subtitle && subtitle.classList.contains('modal-subtitle') && subtitle.classList.contains('hidden'), `${label} #modal-subtitle must start hidden`);

    const closeBtn = document.getElementById('modal-close-btn');
    assert.ok(closeBtn && closeBtn.getAttribute('aria-label') === 'Close', `${label} #modal-close-btn must have aria-label="Close"`);

    assert.equal(
      document.querySelector('.rail-btn[data-modal="prices"]')?.getAttribute('title'),
      'Park Prices (Admission, Rides & Concessions)',
      `${label} Prices rail title mismatch`
    );
    assert.equal(
      document.querySelector('.rail-btn[data-modal="staffRoster"]')?.getAttribute('title'),
      'Staff Roster & Team Pulse',
      `${label} Staff rail title mismatch`
    );
    assert.equal(
      document.querySelector('.rail-btn[data-modal="analytics"]')?.getAttribute('title'),
      '30-Day Analytics',
      `${label} Analytics rail title must be 30-Day Analytics`
    );
    assert.equal(html.includes('7-Day Analytics'), false, `${label} must not contain stale 7-Day Analytics label`);
  }
  assert.equal(gameSrc.includes('7-Day Analytics'), false, 'docs/game.js must not contain stale 7-Day Analytics label');
});

test('VC4. P1-3, P2-4 & P3-3 Runtime: Modal headers reset cleanly across transitions, subtitle toggles hidden class, Finances dock shows 30-Day Analytics, and BarkFeed keeps clean CSS Barks styling', () => {
  const { document, hooks } = createGameEnv(docsHtml);
  const state = hooks.getState();
  const park = hooks.activePark();

  const iconEl = document.getElementById('modal-icon');
  const titleEl = document.getElementById('modal-title');
  const subEl = document.getElementById('modal-subtitle');

  // 1. Open banned modal first so header has coral icon & banned subtitle
  hooks.openModal('banned');
  assert.equal(subEl.classList.contains('hidden'), false, '#modal-subtitle must unhide when subtitle text is present');
  assert.ok(subEl.textContent.length > 0);
  const bannedSub = subEl.textContent;

  // 2. Switch to gallery -> must reset icon, title (exact preserved title), and subtitle (no stale banned carryover)
  hooks.openModal('gallery');
  assert.equal(titleEl.textContent, `BarkCam Album (${state.savedPhotos.length})`);
  assert.equal(iconEl.textContent, '🖼');
  assert.ok(iconEl.classList.contains('sky'));
  assert.equal(subEl.classList.contains('hidden'), false);
  assert.notEqual(subEl.textContent, bannedSub);
  assert.ok(subEl.textContent.includes('Captured park snapshots'));

  // 3. Switch to monthlySummary -> must reset header and preserve exact title
  park.pendingMonthlySummary = {
    monthNumber: 1,
    startDay: 1,
    endDay: 30,
    overallSentiment: 'Positive',
    sentimentScore: 82,
    averageRating: 4.3,
    totalGuestsServed: 120,
    totalRevenue: 4500,
    netProfit: 1800,
    topPraise: ['Clean paths'],
    recurringComplaints: []
  };
  hooks.openModal('monthlySummary');
  assert.equal(titleEl.textContent, 'Month 1 Guest Feedback Summary');
  assert.equal(iconEl.textContent, '📋');
  assert.ok(iconEl.classList.contains('gold'));
  assert.equal(subEl.classList.contains('hidden'), false);
  assert.ok(subEl.textContent.includes('Days 1–30'));

  // 4. Switch to fourthBanEscalation -> must reset header and preserve exact title
  park.bannedGuests = [{
    profileId: 'prof_repeat_1',
    ownerName: 'Alex Mercer',
    dogName: 'Chomper',
    breed: 'Bulldog',
    timesBanned: 4,
    lifetimeOffensesCount: 4,
    offensesCount: 4
  }];
  park.pendingBanEscalationProfileId = 'prof_repeat_1';
  hooks.openModal('fourthBanEscalation');
  assert.equal(titleEl.textContent, 'Repeat Offender — 4th Ban Escalation');
  assert.equal(iconEl.textContent, '⚖');
  assert.ok(iconEl.classList.contains('coral'));
  assert.equal(subEl.classList.contains('hidden'), false);
  assert.ok(subEl.textContent.includes('Alex Mercer & Chomper'));

  // 5. Finances dock card displays 30-Day Analytics
  state.activeTab = 'finances';
  hooks.renderDockStrip();
  const dockText = document.getElementById('dock-items-strip').textContent;
  assert.ok(dockText.includes('30-Day Analytics'), 'Finances dock strip must label analytics card "30-Day Analytics"');
  assert.equal(dockText.includes('7-Day Analytics'), false, 'Finances dock strip must not contain "7-Day Analytics"');

  // 6. BarkFeed renders .barkfeed-stars without redundant inline styles while keeping exact Stage 2 Barks string
  park.socialPosts = [{
    id: 'post_vc_1',
    author: 'Sam',
    handle: '@sampaws',
    breed: 'Corgi',
    day: 3,
    rating: 5,
    text: 'Best park ever!',
    topic: 'attractions',
    likes: 4,
    liked: false
  }];
  hooks.openModal('social');
  const barksBadge = document.querySelector('#modal-body .barkfeed-stars');
  assert.ok(barksBadge, 'BarkFeed must render .barkfeed-stars badge');
  assert.equal(barksBadge.textContent.trim(), '5/5 Barks', 'Stage 2 BarkFeed review format must remain intact');
  assert.equal(barksBadge.getAttribute('style'), null, '.barkfeed-stars should use CSS rules instead of redundant inline styles');

  // Also verify modal header works identically when booting root index.html
  const rootEnv = createGameEnv(rootHtml);
  rootEnv.hooks.openModal('prices');
  const rootSub = rootEnv.document.getElementById('modal-subtitle');
  assert.equal(rootSub.classList.contains('hidden'), false, 'Root index.html #modal-subtitle must become visible on openModal');
  assert.ok(rootSub.textContent.includes('Admission'));
});

test('VC5. P1-5, P2-1, P2-2, P2-3 & P3-1: Responsive popover/modal bounds, Barkedore media-query preservation, card surface hierarchy, focus rings, and dark scrollbars', () => {
  // P2-1: safe-area & --vp-h aware modal-card max-height
  const modalCardBody = extractCssBlock(docsCss, '.modal-card');
  assert.ok(modalCardBody && modalCardBody.includes('--vp-h') && modalCardBody.includes('--safe-top') && modalCardBody.includes('--safe-bottom'));

  // P2-1 + Barkedore compatibility inside @media (max-height: 500px), (max-width: 900px)
  const mobileMarker = '@media (max-height: 500px), (max-width: 900px)';
  const mobileStart = docsCss.indexOf(mobileMarker);
  assert.notEqual(mobileStart, -1);
  const nextMedia = docsCss.indexOf('@media ', mobileStart + mobileMarker.length);
  const mobileBlock = nextMedia === -1 ? docsCss.slice(mobileStart) : docsCss.slice(mobileStart, nextMedia);
  for (const sel of ['.modal-card', '.modal-header', '.modal-body', '.barkedore-assistant-fab', '.barkedore-assistant-panel']) {
    assert.ok(mobileBlock.includes(sel), `Compact landscape media block must include ${sel}`);
  }

  // P1-5: Trailing @media (max-width: 599px) overrides .popover-card left without var(--rail-width)
  const narrowMarker = '@media (max-width: 599px)';
  const lastNarrowStart = docsCss.lastIndexOf(narrowMarker);
  assert.notEqual(lastNarrowStart, -1);
  const nextAfterNarrow = docsCss.indexOf('@media ', lastNarrowStart + narrowMarker.length);
  const trailingNarrowBlock = nextAfterNarrow === -1 ? docsCss.slice(lastNarrowStart) : docsCss.slice(lastNarrowStart, nextAfterNarrow);
  const popoverNarrowBody = extractCssBlock(trailingNarrowBlock, '.popover-card');
  assert.ok(popoverNarrowBody, 'Trailing @media (max-width: 599px) must define .popover-card');
  assert.ok(popoverNarrowBody.includes('left: calc(var(--safe-left) + 8px)'), 'Narrow .popover-card must not reserve rail width');
  assert.equal(popoverNarrowBody.includes('--rail-width'), false);

  // P2-3: Modal cards harmonized while inspector .ui-card remains compact
  const baseUiCard = extractCssBlock(docsCss, '.ui-card');
  assert.ok(baseUiCard && baseUiCard.includes('padding: 9px 11px') && baseUiCard.includes('border-radius: 12px'));
  for (const sel of ['.modal-body .ui-card', '.fg-card', '.inv-item-row', '.banned-stat-card', '.watchlist-card', '.appeal-card', '.hire-confirm-box']) {
    const body = extractCssBlock(docsCss, sel);
    assert.ok(body && body.includes('border-radius: 14px'), `${sel} must use harmonized 14px modal card radius`);
  }

  // P2-2: Interactive polish & non-clickable div.build-card guard
  assert.ok(docsCss.includes('div.build-card:hover'), 'div.build-card must suppress clickable hover/active styling');
  assert.ok(docsCss.includes('button.build-card:focus-visible'), 'Focus-visible ring must target button.build-card, not div.build-card');
  assert.equal(docsCss.includes('div.build-card:focus-visible'), false);
  assert.ok(docsCss.includes('outline: 2px solid var(--gold)'));

  // P3-1 & P3-3: Dropdown bounds, dark scrollbars, and overscroll containment
  const dropdownBody = extractCssBlock(docsCss, '.dropdown-menu');
  assert.ok(dropdownBody && dropdownBody.includes('max-width:') && dropdownBody.includes('max-height:') && dropdownBody.includes('overflow-y: auto'));
  assert.ok(docsCss.includes('scrollbar-color: rgba(134, 239, 172, 0.34)'));
  assert.ok(docsCss.includes('.modal-body::-webkit-scrollbar-thumb'));
  assert.ok(docsCss.includes('overscroll-behavior: contain'));
});

test('VC6. Stage 1 orientation guards, Stage 2 Barks system, and SW v49 parity remain intact', () => {
  // Stage 1 guards untouched
  assert.ok(docsCss.includes('html.vp-landscape .portrait-rotate-overlay'));
  assert.ok(docsHtml.includes('getOrientationHint'));
  assert.ok(rootHtml.includes('getOrientationHint'));
  assert.ok(gameSrc.includes('function getOrientationHint'));

  // Stage 2 Barks formatters untouched
  assert.ok(gameSrc.includes('function formatBarksRating'));
  assert.ok(gameSrc.includes('function formatCompactBarksRating'));
  assert.ok(gameSrc.includes('function formatReviewBarks'));

  // SW v50 parity
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v50';"));
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v50';"));
});
