import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const ROOT = process.cwd();
const DOCS_DIR = path.join(ROOT, 'docs');

const docsHtml = fs.readFileSync(path.join(DOCS_DIR, 'index.html'), 'utf8');
const rootHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const docsCss = fs.readFileSync(path.join(DOCS_DIR, 'styles.css'), 'utf8');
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
        `  B.__s5Hooks = {
    getState: () => state,
    CATALOG,
    activePark: () => activePark(),
    openModal: (k) => openModal(k),
    closeModal: () => closeModal(),
    renderInspector: () => renderInspector(),
    syncLiveHudBadges: (p) => syncLiveHudBadges(p),
    updateHud: () => updateHud(),
    updateTutorialUI: () => updateTutorialUI(),
    buildBarkedoreContext: (p) => buildBarkedoreContext(p),
    spawnVisitor: (p) => spawnVisitor(p),
    onNewDay: (p) => onNewDay(p),
    generateMonthlyGuestSummary: (p, d) => generateMonthlyGuestSummary(p, d)
  };
  B.CrowdCapacity = {`
      );
    }
    window.eval(code);
  }

  window.Barkitect.LoadingScreen = null;
  document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));
  const hooks = window.Barkitect.__s5Hooks;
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

test('S5-1. Park Pulse reads real park.litter, attendant/splash catalog flags, staff alerts, cash deficit, overpriced gate, and ranks multiple simultaneous issues', () => {
  const { B, hooks } = createGameEnv();
  const state = hooks.getState();
  const park = hooks.activePark();

  state.cash = -120;
  park.litter = [
    { id: 'l1', fx: 10, fy: 10 },
    { id: 'l2', fx: 11, fy: 10 },
    { id: 'l3', fx: 12, fy: 10 },
    { id: 'l4', fx: 13, fy: 10 },
    { id: 'l5', fx: 14, fy: 10 }
  ];
  park.structures = [
    { id: 's_ride', type: 'PUPPY_SLIDE', x: 10, y: 10, isBroken: false, condition: 95, assignedAttendantId: null },
    { id: 's_shop', type: 'TREAT_STAND', x: 12, y: 10, isBroken: false, condition: 90, assignedAttendantId: null },
    { id: 's_broken', type: 'AGILITY_RAMP', x: 14, y: 10, isBroken: true, condition: 0, assignedAttendantId: null }
  ];
  park.blockedStructureIds = ['s_shop'];
  park.staff = [
    { id: 'st_1', name: 'Milo', role: 'CLEANER', morale: 18, pendingPayRequest: { requestedWage: 55 }, resignationWarningDay: 5 }
  ];
  park.admissionFee = 99;
  park.pendingMonthlySummary = { monthNumber: 1, startDay: 1, endDay: 30 };

  const ctx = hooks.buildBarkedoreContext(park);
  const pulse = B.Barkedore.analyzeParkPulse(ctx.park, ctx.catalog, {
    state: ctx.state,
    admissionEval: ctx.admissionEval,
    crowdCap: ctx.crowdCap
  });

  const ids = pulse.issues.map((i) => i.id);
  assert.ok(ids.includes('cash_deficit'), 'must detect negative cash');
  assert.ok(ids.includes('broken_structures'), 'must detect broken structures');
  assert.ok(ids.includes('staff_alerts'), 'must detect resignation/pay alerts');
  assert.ok(ids.includes('unstaffed_attractions'), 'must detect unstaffed paid ride + concession via catalog flags');
  assert.ok(ids.includes('blocked_structures'), 'must detect blocked structures');
  assert.ok(ids.includes('litter_messes'), 'must read park.litter (not non-existent park.poops)');
  assert.ok(ids.includes('overpriced_admission'), 'must detect overpriced admission');
  assert.ok(ids.includes('pending_monthly'), 'must surface pending monthly report');
  assert.ok(ids.includes('missing_water'), 'must detect missing water/splash attractions');
  assert.ok(pulse.issues.length >= 8, 'must return ranked multi-issue list instead of hiding issues behind early returns');
  assert.equal(pulse.issues[0].id, 'cash_deficit', 'cash deficit must outrank non-critical warnings');

  const unstaffedIssue = pulse.issues.find((i) => i.id === 'unstaffed_attractions');
  assert.ok(unstaffedIssue.text.includes('2 rides/stands'), 'both TEACUPS and PUP_CAFE must be counted as unstaffed');

  // Verify WATER_BOWL / SPLASH_PAD / SPLASH_FLUME clears missing_water
  park.structures.push({ id: 's_splash', type: 'SPLASH_PAD', x: 15, y: 10, isBroken: false, condition: 100 });
  const pulseWithSplash = B.Barkedore.analyzeParkPulse(park, hooks.CATALOG, {
    cash: 500,
    admissionEval: { isOverpriced: false },
    crowdCap: { cap: 20 }
  });
  assert.equal(pulseWithSplash.issues.some((i) => i.id === 'missing_water'), false, 'SPLASH_PAD must satisfy splash check');
  assert.equal(/Star Rating|★/.test(pulse.summaryText), false, 'Stage 2 Barks terminology preserved');
});

test('S5-2. Live Barkedore updates while open and post-tutorial context sampling is throttled', () => {
  const { document, B, hooks } = createGameEnv();
  const park = hooks.activePark();
  const state = hooks.getState();

  state.cash = 1000;
  park.litter = [];
  park.structures = [
    { id: 's_w', type: 'WATER_BOWL', x: 10, y: 10, isBroken: false, condition: 100 }
  ];
  park.paddocks = [{ id: 'pad_1', tiles: ['10,10'], hasGate: true }];
  hooks.updateTutorialUI();

  // Open assistant
  const fab = document.getElementById('barkedore-assistant-fab');
  fab.click();
  assert.equal(document.getElementById('barkedore-assistant-panel').classList.contains('hidden'), false);
  const initialTip = document.getElementById('barkedore-assistant-tip').textContent;
  assert.ok(initialTip.includes('Barks'), `Healthy Park Pulse summary must show Barks rating, got: ${initialTip}`);

  // Throttling check: small simulation steps below interval should not sample on every frame
  let samples = 0;
  for (let i = 0; i < 60; i++) {
    if (B.Barkedore.shouldSampleContext(0.016, false)) samples++;
  }
  assert.ok(samples >= 1 && samples <= 3, `expected 1-3 throttled samples over ~0.96s, got ${samples}`);

  // Introduce live broken structure while panel stays open -> tick refreshes visible report
  park.structures.push({ id: 's_brk', type: 'AGILITY_RAMP', x: 12, y: 10, isBroken: true, condition: 0 });
  const freshCtx = hooks.buildBarkedoreContext(park);
  B.Barkedore.tick(0.8, freshCtx);
  const updatedTip = document.getElementById('barkedore-assistant-tip').textContent;
  const reportHtml = document.getElementById('barkedore-assistant-report').innerHTML;
  assert.ok(updatedTip.includes('Emergency Repair') && updatedTip.includes('0%'), `live tip must refresh while panel is open, got: ${updatedTip}`);
  assert.ok(reportHtml.includes('Repair') && reportHtml.includes('0%'), 'live structured issue row must update while panel is open');
  assert.equal(document.getElementById('barkedore-fab-badge').classList.contains('hidden'), false);
});

test('S5-3. Truthful monthly summary counts actual admission events, handles partial/legacy history, and never fabricates sentiment or multipliers', () => {
  const { hooks } = createGameEnv();
  const state = hooks.getState();
  const park = hooks.activePark();

  // Verify spawnVisitor increments park.todayAdmissions at actual admission event
  park.todayAdmissions = 0;
  park.visitors = [];
  park.admissionFee = 5;
  const beforeAdm = park.todayAdmissions;
  const beforeVis = park.visitors.length;
  hooks.spawnVisitor(park);
  assert.equal(park.visitors.length, beforeVis + 1, 'visitor should spawn cleanly into park.visitors');
  assert.equal(park.todayAdmissions, beforeAdm + 1, 'spawnVisitor must increment todayAdmissions');

  // Verify onNewDay persists admissions and resets todayAdmissions
  state.dayNumber = 3;
  park.todayAdmissions = 14;
  park.visitors = [{ id: 'v_midnight_only' }]; // only 1 still inside at midnight
  hooks.onNewDay(park);
  const day3Hist = park.history.find((h) => h.day === 3);
  assert.ok(day3Hist, 'Day 3 history entry must exist');
  assert.equal(day3Hist.admissions, 14, 'history must record true cumulative admissions (14), not midnight headcount (1)');
  assert.equal(day3Hist.guests, 1, 'end-of-day headcount remains tracked separately');
  assert.equal(park.todayAdmissions, 0, 'todayAdmissions resets on new day');

  // Test complete admissions + zero BarkFeed posts -> honest null sentimentScore, zero fabricated praise/complaints
  park.history = [
    { day: 1, revenue: 200, expense: 100, opExpense: 100, admissions: 10, guests: 2, rating: 3.5 },
    { day: 2, revenue: 300, expense: 450, opExpense: 450, admissions: 15, guests: 3, rating: 3.7 }
  ];
  park.socialFeed = [];
  const sumNoPosts = hooks.generateMonthlyGuestSummary(park, 30);
  assert.equal(sumNoPosts.dataSource, 'recorded_v2');
  assert.equal(sumNoPosts.admissionsCoverage, 'complete');
  assert.equal(sumNoPosts.totalAdmissions, 25, 'exact sum of recorded admissions');
  assert.equal(sumNoPosts.totalRevenue, 500);
  assert.equal(sumNoPosts.netProfit, -50, 'true negative net profit preserved');
  assert.equal(sumNoPosts.sentimentScore, null, 'must NOT invent a sentimentScore when 0 BarkFeed posts exist');
  assert.equal(sumNoPosts.topPraise.length, 0, 'must NOT fabricate top praise with 0 posts');
  assert.equal(sumNoPosts.recurringComplaints.length, 0, 'must NOT fabricate complaints with 0 posts');

  // Test real BarkFeed window counting (no fabricated multipliers) + 32-post cap flag
  park.socialFeed = [];
  for (let i = 0; i < 32; i++) {
    park.socialFeed.push({
      id: `p_${i}`,
      day: 10,
      topic: i < 20 ? 'Pawsome Park!' : 'Dirty Grounds',
      stars: i < 20 ? 5 : 2,
      text: i < 20 ? 'Great park!' : 'Too messy!'
    });
  }
  const sumWithPosts = hooks.generateMonthlyGuestSummary(park, 30);
  assert.equal(sumWithPosts.feedSampleCount, 32);
  assert.equal(sumWithPosts.feedSampleCapped, true, 'must flag 32-post feed retention cap');
  assert.equal(sumWithPosts.raveCount, 20);
  assert.equal(sumWithPosts.complaintCount, 12);
  assert.equal(sumWithPosts.topPraise[0].count, 20, 'exact post count (no artificial *2/+1 multiplier)');
  assert.equal(sumWithPosts.recurringComplaints[0].count, 12, 'exact complaint post count');

  // Test legacy history lacking admissions -> admissionsCoverage === 'unavailable', totalAdmissions === null
  park.history = [
    { day: 1, revenue: 100, expense: 50, guests: 8, rating: 3.2 },
    { day: 2, revenue: 150, expense: 60, guests: 9, rating: 3.4 }
  ];
  const sumLegacyHist = hooks.generateMonthlyGuestSummary(park, 30);
  assert.equal(sumLegacyHist.admissionsCoverage, 'unavailable');
  assert.equal(sumLegacyHist.totalAdmissions, null, 'must never infer admissions from legacy end-of-day guests');
});

test('S5-4. Monthly Report Archive is accessible in Analytics with safe legacy-save handling and shortcut from Monthly Summary modal', () => {
  const { document, hooks } = createGameEnv();
  const park = hooks.activePark();

  // Empty archive state
  park.monthlySummaryHistory = [];
  hooks.openModal('analytics');
  const archiveTabBtn = document.querySelector('#modal-body [data-atab="monthly"]');
  assert.ok(archiveTabBtn, 'Analytics modal must expose Monthly Archive tab');
  archiveTabBtn.click();
  assert.ok(document.getElementById('modal-body').innerHTML.includes('No Monthly Reports Archived Yet'));

  // Populate both recorded_v2 (Month 2, newest first) and legacy (Month 1) monthly reports
  const legacyM1 = {
    monthNumber: 1, startDay: 1, endDay: 30,
    overallSentiment: 'Positive', sentimentScore: 76,
    averageRating: '3.9', totalGuestsServed: 84,
    totalRevenue: 1400, netProfit: -120,
    topPraise: [{ label: 'Clean Paths', count: 3, detail: 'Nice walk' }],
    recurringComplaints: [],
    focusRecommendation: 'Add benches.'
  };
  const v2M2 = {
    dataSource: 'recorded_v2',
    monthNumber: 2, startDay: 31, endDay: 60, daysRecorded: 30,
    overallSentiment: 'Thriving', sentimentScore: 91,
    averageRating: '4.6', totalAdmissions: 312, admissionsCoverage: 'complete', admissionsTrackedDays: 30,
    avgEndOfDayGuests: 11.4, totalGuestsServed: 312,
    totalRevenue: 4800, totalOperatingExpense: 2100, netProfit: 2700,
    feedSampleCount: 18, feedSampleCapped: false, raveCount: 16, mixedCount: 2, complaintCount: 0,
    topPraise: [{ label: 'Pawsome Park!', count: 16, detail: 'Best dog park!' }],
    recurringComplaints: [],
    monthEndSnapshot: ['1 broken attraction needing repair'],
    focusRecommendation: 'Day 60 operational priority: 1 broken attraction needing repair.'
  };
  park.monthlySummaryHistory = [v2M2, legacyM1];
  park.pendingMonthlySummary = v2M2;

  // Open Monthly Summary modal and verify View Monthly Archive button transitions directly into Archive tab
  hooks.openModal('monthlySummary');
  const mHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(mHtml.includes('312'), 'shows exact recorded admissions');
  assert.ok(mHtml.includes('Day 60 Operational Snapshot'), 'separates Day-60 snapshot from 30-day history');
  const viewArchBtn = document.getElementById('btn-open-monthly-archive');
  assert.ok(viewArchBtn, 'Monthly Summary modal must include View Monthly Archive shortcut');
  viewArchBtn.click();

  // Now in Archive tab defaulting to newest (Month 2, index 0)
  let archHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(archHtml.includes('Days 31–60 Consolidated Report'), 'Archive defaults to latest month');
  assert.ok(archHtml.includes('Month 1') && archHtml.includes('Month 2'), 'Archive lists all archived months');

  // Switch to Month 1 (legacy format, index 1)
  const m1Btn = document.querySelector('#modal-body [data-month-idx="1"]');
  assert.ok(m1Btn);
  m1Btn.click();
  archHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(archHtml.includes('Legacy Guests'), 'Legacy summary explicitly labels historical guest count');
  assert.ok(archHtml.includes('Legacy report format'), 'Legacy summary shows clear legacy note');
  assert.ok(archHtml.includes('-$120'), 'Negative net profit formatted with leading minus sign');
});

test('S5-5. Finance Ledger separates Actual Operating Net (So Far Today) from Projected Full-Day Operating Costs without altering simulation balance', () => {
  const { document, hooks } = createGameEnv();
  const park = hooks.activePark();

  park.todayIncome = { admission: 300, rides: 100, shops: 50, fines: 0 };
  park.todayExpense = { wages: 40, upkeep: 0, builds: 200 };
  park.staff = [{ id: 'st1', name: 'Ava', role: 'CLEANER', wage: 160 }];
  park.structures = [{ id: 's1', type: 'PUPPY_SLIDE', x: 10, y: 10, isBroken: false, condition: 100 }];

  hooks.openModal('ledger');
  const html = document.getElementById('modal-body').innerHTML;
  assert.ok(html.includes('Actual Operating Net (So Far Today)'), 'must clearly label actual part-day operating net');
  assert.ok(html.includes('Projected Full-Day Operating Costs'), 'must clearly label projected full-day operating costs');
  assert.ok(html.includes('vs. Full-Day Operating Costs'), 'must distinguish projected full-day comparison from actual part-day net');
  assert.ok(html.includes('+$410'), 'actual part-day operating net should equal $450 - $40 = +$410');
});

test('S5-6. BarkFeed empty state renders neutral 0% bars and Awaiting First Reviews instead of 100% red negative warning', () => {
  const { document, hooks } = createGameEnv();
  const park = hooks.activePark();

  park.socialFeed = [];
  hooks.openModal('social');
  const html = document.getElementById('modal-body').innerHTML;
  assert.ok(html.includes('No Posts Yet'), 'empty BarkFeed must display No Posts Yet');
  assert.ok(html.includes('Awaiting First Reviews'), 'empty BarkFeed must display Awaiting First Reviews');
  assert.equal(html.includes('Guests Need Attention'), false, '0-post BarkFeed must NOT display Guests Need Attention');
  assert.equal(html.includes('width:100%'), false, '0-post BarkFeed must NOT render a 100% red bar');

  // 32-post retention cap disclosure
  park.socialFeed = Array.from({ length: 32 }, (_, i) => ({
    id: `f_${i}`, day: 5, topic: 'Fun!', stars: 5, text: 'Loved it!'
  }));
  hooks.openModal('social');
  const cappedHtml = document.getElementById('modal-body').innerHTML;
  assert.ok(cappedHtml.includes('up to 32 most recent posts'), 'BarkFeed should disclose 32-post retention cap when full');
});

test('S5-7. Analytics orders newest-first, computes net-per-day summary, and Save/Load preserves opExpense, admissions, todayAdmissions, and recorded_v2 monthly summaries', () => {
  const { document, B, hooks } = createGameEnv();
  const state = hooks.getState();
  const park = hooks.activePark();

  park.todayAdmissions = 19;
  park.history = [
    { day: 1, revenue: 100, expense: 40, opExpense: 40, builds: 50, refunds: 10, grants: 25, guests: 5, rating: 3.1 }, // legacy-like without admissions
    { day: 2, revenue: 300, expense: 120, opExpense: 120, builds: 0, refunds: 0, grants: 0, admissions: 22, guests: 7, rating: 3.8 },
    { day: 3, revenue: 500, expense: 200, opExpense: 200, builds: 100, refunds: 5, grants: 0, admissions: 35, guests: 10, rating: 4.2 }
  ];
  park.monthlySummaryHistory = [
    {
      dataSource: 'recorded_v2',
      monthNumber: 1, startDay: 1, endDay: 30, daysRecorded: 30,
      overallSentiment: 'No Posts Logged', sentimentScore: null,
      averageRating: '4.1', totalAdmissions: 210, admissionsCoverage: 'complete', admissionsTrackedDays: 30,
      avgEndOfDayGuests: 8.5, totalGuestsServed: 210,
      totalRevenue: 2400, totalOperatingExpense: 1200, netProfit: 1200,
      feedSampleCount: 0, feedSampleCapped: false, raveCount: 0, mixedCount: 0, complaintCount: 0,
      topPraise: [], recurringComplaints: [],
      monthEndSnapshot: ['2 unscooped messes on grounds'],
      focusRecommendation: 'Keep it up.'
    }
  ];

  // Check Analytics UI ordering (Day 3 before Day 2 before Day 1) and Period Summary
  hooks.openModal('analytics');
  const html = document.getElementById('modal-body').innerHTML;
  const idx3 = html.indexOf('Day 3');
  const idx2 = html.indexOf('Day 2');
  const idx1 = html.indexOf('Day 1');
  assert.ok(idx3 !== -1 && idx2 !== -1 && idx1 !== -1, 'all 3 days rendered');
  assert.ok(idx3 < idx2 && idx2 < idx1, 'Analytics Daily Log must be ordered newest-first');
  assert.ok(html.includes('3-Day Summary (Newest First)'), 'Period Summary card must appear');
  assert.ok(html.includes('Avg Net/Day'), 'Net-per-day summary must appear');
  assert.ok(html.includes('+$180'), 'Average net/day = (60+180+300)/3 = +$180');
  assert.ok(html.includes('35 admitted'), 'Tracked day shows honest admissions label');
  assert.ok(html.includes('5 at close'), 'Legacy day without admissions shows honest end-of-day label');

  // Round-trip through SaveCore canonical envelope + validation/migration
  const env = B.SaveCore.createCanonicalEnvelope(state, 1);
  const res = B.SaveCore.validateAndMigrateSavePayload(env);
  assert.equal(res.ok, true, 'SaveCore must accept Stage 5 state cleanly');
  const savedPark = res.stateData.parks[res.stateData.activeParkId];
  assert.equal(savedPark.todayAdmissions, 19, 'todayAdmissions must survive save/load');
  assert.equal(savedPark.history[0].opExpense, 40, 'opExpense must survive save/load');
  assert.equal(savedPark.history[0].refunds, 10, 'refunds must survive save/load');
  assert.equal(savedPark.history[0].grants, 25, 'grants must survive save/load');
  assert.equal(savedPark.history[0].admissions, undefined, 'legacy history entry must NOT get fake admissions: 0 on save/load');
  assert.equal(savedPark.history[1].admissions, 22, 'recorded admissions must survive save/load');
  assert.equal(savedPark.history[2].admissions, 35, 'recorded admissions must survive save/load');
  const savedSum = savedPark.monthlySummaryHistory[0];
  assert.equal(savedSum.dataSource, 'recorded_v2');
  assert.equal(savedSum.sentimentScore, null, 'null sentimentScore must survive save/load without becoming 75');
  assert.equal(savedSum.totalAdmissions, 210);
  assert.equal(savedSum.admissionsCoverage, 'complete');
  assert.deepEqual(savedSum.monthEndSnapshot, ['2 unscooped messes on grounds']);
});

test('S5-8. Barkedore accessibility, Escape key dismissal, quick links, and Inspector/Compass mutual exclusion', () => {
  const { window, document, hooks } = createGameEnv();
  const state = hooks.getState();
  const park = hooks.activePark();

  // Ensure an issue exists so FAB badge is visible
  park.structures = [{ id: 's_b', type: 'PUPPY_SLIDE', x: 10, y: 10, isBroken: true, condition: 0 }];
  hooks.updateTutorialUI();

  const fab = document.getElementById('barkedore-assistant-fab');
  const badge = document.getElementById('barkedore-fab-badge');
  const panel = document.getElementById('barkedore-assistant-panel');
  const tip = document.getElementById('barkedore-assistant-tip');

  assert.equal(badge.classList.contains('hidden'), false, 'FAB alert badge visible when issues exist');
  assert.ok((fab.getAttribute('aria-label') || '').includes('alert'), 'FAB aria-label announces active alert count');
  assert.equal(tip.getAttribute('role'), 'tabpanel');
  assert.equal(tip.getAttribute('aria-live'), 'polite');

  // Open Inspector and Compass drawer first -> opening Barkedore must close both
  state.inspector = { kind: 'structure', id: 's_b' };
  hooks.renderInspector();
  assert.equal(document.getElementById('inspector-card').classList.contains('hidden'), false);
  state.cameraControlsExpanded = true;

  fab.click();
  assert.equal(panel.classList.contains('hidden'), false, 'Barkedore panel opened');
  assert.equal(document.getElementById('inspector-card').classList.contains('hidden'), true, 'Opening Barkedore must close Inspector');
  assert.equal(state.cameraControlsExpanded, false, 'Opening Barkedore must close Compass drawer');

  // Verify topic chips have proper tab ARIA attributes
  const chips = Array.from(document.querySelectorAll('#barkedore-assistant-topics .bd-topic-chip'));
  assert.ok(chips.length >= 6);
  assert.ok(chips.every((c) => c.getAttribute('role') === 'tab' && c.hasAttribute('aria-selected')));
  assert.equal(chips.filter((c) => c.getAttribute('aria-selected') === 'true').length, 1);

  // Quick link button opens target modal (e.g. Ledger) and closes Barkedore
  const ledgerBtn = document.querySelector('#barkedore-assistant-report [data-bd-open-modal="ledger"]');
  assert.ok(ledgerBtn, 'Barkedore report must provide Ledger quick link');
  ledgerBtn.click();
  assert.equal(panel.classList.contains('hidden'), true, 'Quick link must close Barkedore panel');
  assert.equal(state.activeModal, 'ledger', 'Quick link must open Finance Ledger modal');
  hooks.closeModal();

  // Reopen Barkedore -> Escape closes panel and restores focus to FAB
  fab.click();
  assert.equal(panel.classList.contains('hidden'), false);
  document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(panel.classList.contains('hidden'), true, 'Escape must dismiss Barkedore panel');
  assert.equal(document.activeElement, fab, 'Escape dismissal must restore focus to Barkedore FAB');

  // Opening Inspector while Barkedore is open must close Barkedore
  fab.click();
  assert.equal(panel.classList.contains('hidden'), false);
  state.inspector = { kind: 'structure', id: 's_b' };
  hooks.renderInspector();
  assert.equal(panel.classList.contains('hidden'), true, 'Opening Inspector must close Barkedore panel');

  // CSS focus-visible & touch target checks
  for (const sel of [
    '.barkedore-assistant-close:focus-visible',
    '.barkedore-tutorial-avatar:focus-visible',
    '.bd-topic-chip:focus-visible',
    '.bd-quick-btn:focus-visible',
    '.barkedore-fab-badge'
  ]) {
    assert.ok(docsCss.includes(sel), `docs/styles.css must define ${sel}`);
  }
});

test('S5-9. User/game-generated text in Barkedore reports, Monthly Archive, and Ledger is HTML-escaped against XSS', () => {
  const { document, hooks } = createGameEnv();
  const park = hooks.activePark();
  const payload = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';

  park.staff = [{ id: 'st_xss', name: payload, role: 'CLEANER', morale: 10, resignationWarningDay: 5 }];
  park.monthlySummaryHistory = [{
    dataSource: 'recorded_v2',
    monthNumber: 1, startDay: 1, endDay: 30, daysRecorded: 30,
    overallSentiment: payload, sentimentScore: 80,
    averageRating: '4.0', totalAdmissions: 10, admissionsCoverage: 'complete', admissionsTrackedDays: 30,
    avgEndOfDayGuests: 2, totalGuestsServed: 10,
    totalRevenue: 100, totalOperatingExpense: 50, netProfit: 50,
    feedSampleCount: 1, feedSampleCapped: false, raveCount: 1, mixedCount: 0, complaintCount: 0,
    topPraise: [{ label: payload, count: 1, detail: payload }],
    recurringComplaints: [{ label: payload, count: 1, detail: payload }],
    monthEndSnapshot: [payload],
    focusRecommendation: payload
  }];
  park.payrollLog = [{ day: 1, wages: 30, upkeep: 10, revenue: 100, net: 60, note: payload }];

  // Open Barkedore panel
  document.getElementById('barkedore-assistant-fab').click();
  const reportEl = document.getElementById('barkedore-assistant-report');
  assert.equal(reportEl.querySelectorAll('img, script').length, 0, 'Barkedore report must escape HTML');

  // Open Analytics -> Archive
  hooks.openModal('analytics');
  document.querySelector('#modal-body [data-atab="monthly"]').click();
  const modalBody = document.getElementById('modal-body');
  assert.equal(modalBody.querySelectorAll('img, script').length, 0, 'Monthly Archive must escape HTML');
  assert.ok(modalBody.textContent.includes('<img src=x'), 'Escaped literal text preserved safely');

  // Open Ledger
  hooks.openModal('ledger');
  assert.equal(modalBody.querySelectorAll('img, script').length, 0, 'Finance Ledger must escape HTML');
});

test('S5-10. Live HUD inventory, staff, social, guest, banned, and rail-pull badges stay current via syncLiveHudBadges', () => {
  const { document, hooks } = createGameEnv();
  const park = hooks.activePark();

  park.structures = [];
  park.blockedStructureIds = [];
  park.staff = [];
  park.unreadSocial = 0;
  park.unreadStaffFeedback = 0;
  park.visitors = [];
  park.bannedGuests = [];
  hooks.syncLiveHudBadges(park);

  assert.equal(document.getElementById('badge-inventory').classList.contains('alert'), false);
  assert.equal(document.getElementById('badge-inventory').textContent, '0');
  assert.equal(document.getElementById('badge-staff').classList.contains('alert'), false);
  assert.equal(document.getElementById('badge-staff').textContent, '0');
  assert.equal(document.getElementById('rail-pull-dot').classList.contains('hidden'), true);

  // Trigger broken structure + staff pay request mid-day -> syncLiveHudBadges immediately reflects alerts
  park.structures.push({ id: 's_1', type: 'SLIDE', x: 10, y: 10, isBroken: true, condition: 0 });
  park.staff.push({ id: 'st_1', name: 'Rex', role: 'ATTENDANT', morale: 25, pendingPayRequest: { requestedWage: 60 } });
  park.visitors.push({ id: 'v1' }, { id: 'v2' });
  hooks.syncLiveHudBadges(park);

  assert.equal(document.getElementById('badge-inventory').classList.contains('alert'), true);
  assert.equal(document.getElementById('badge-inventory').textContent, '1');
  assert.equal(document.getElementById('badge-staff').classList.contains('alert'), true);
  assert.equal(document.getElementById('badge-staff').textContent, '!1');
  assert.equal(document.getElementById('badge-guests').textContent, '2');
  assert.equal(document.getElementById('rail-pull-dot').classList.contains('hidden'), false);
});

test('S5-11. Root and docs HTML + Service Workers remain strictly synchronized at v55', () => {
  for (const snippet of [
    'id="barkedore-fab-badge"',
    'id="barkedore-assistant-report"',
    'id="barkedore-assistant-tip" class="barkedore-assistant-tip" role="tabpanel" aria-live="polite"'
  ]) {
    assert.ok(docsHtml.includes(snippet), `docs/index.html missing ${snippet}`);
    assert.ok(rootHtml.includes(snippet), `index.html missing ${snippet}`);
  }
  assert.ok(docsSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'docs/sw.js must be at v56');
  assert.ok(rootSw.includes("const CACHE_NAME = 'barkitect-pwa-v56';"), 'sw.js must be at v56');
});
