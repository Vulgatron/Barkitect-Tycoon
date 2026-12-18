import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const htmlSrc = fs.readFileSync('docs/index.html', 'utf8');
const navSrc = fs.readFileSync('docs/nav.js', 'utf8');
const saveSrc = fs.readFileSync('docs/save_system.js', 'utf8');
const staffSrc = fs.readFileSync('docs/staff_system.js', 'utf8');
const rotSrc = fs.readFileSync('docs/rotation_controller.js', 'utf8');
const renderSrc = fs.readFileSync('docs/render.js', 'utf8');
const gameSrcRaw = fs.readFileSync('docs/game.js', 'utf8');

// Inject a non-destructive in-memory QA hook without modifying docs/game.js on disk.
const qaHookSnippet = `
  B.__SEC_QA__ = {
    getState: () => state,
    setState: (s) => { state = s; },
    getUiFilters: () => uiFilters,
    setPendingPayRequestStaffId: (id) => { pendingPayRequestStaffId = id; },
    setPendingHireCandidate: (cand) => { pendingHireCandidate = cand; },
    getPendingImport: () => pendingImportCandidate,
    getSaveController: () => saveController,
    activePark,
    handleRawImportedSave,
    applyConfirmedImport,
    exportCurrentSave,
    openModal,
    closeModal,
    renderInspector,
    updatePhotoOverlay,
    hydrateStateFromData
  };
  window.addEventListener('DOMContentLoaded', start);
})();`;

const gameSrc = gameSrcRaw.replace(
  /\s*window\.addEventListener\('DOMContentLoaded',\s*start\);\s*\}\)\(\);\s*$/,
  qaHookSnippet
);
assert.ok(gameSrc.includes('B.__SEC_QA__'), 'Failed to attach in-memory security QA hook');

// Genuine minimal binary raster fixtures with real magic headers.
const VALID_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPglhcDAAB5AEEs6ANPAAAAAElFTkSuQmCC';

const VALID_JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9
]);
const VALID_JPEG_DATA_URL = `data:image/jpeg;base64,${VALID_JPEG_BYTES.toString('base64')}`;

const VALID_WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x14, 0x00, 0x00, 0x00, // size
  0x57, 0x45, 0x42, 0x50, // WEBP
  0x56, 0x50, 0x38, 0x20, // VP8
  0x08, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00
]);
const VALID_WEBP_DATA_URL = `data:image/webp;base64,${VALID_WEBP_BYTES.toString('base64')}`;

const MALICIOUS_PAYLOADS = {
  script: "<script>alert('XSS')</script>",
  imgOnerror: '<img src=x onerror=alert(1)>',
  svgOnload: '<svg onload=alert(1)>',
  attrBreakout: '"><img src=x onerror=alert(1)>',
  selectorBreakout: 'a"]<img src=x onerror=alert(1)>',
  jsUrl: 'javascript:alert(1)',
  svgDataUrl: `data:image/svg+xml;base64,${Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>').toString('base64')}`,
  htmlDataUrl: `data:text/html;base64,${Buffer.from('<script>alert(1)</script>').toString('base64')}`,
  externalUrl: 'https://evil.example/tracker.png',
  forgedPngHeader: `data:image/png;base64,${Buffer.from('<svg onload=alert(1)>not-a-png</svg>').toString('base64')}`,
  entitiesAndUnicode: `O'Malley "Ace" &amp; &lt;Pups&gt; 🐕 Café 日本語`
};

function createMockCanvasContext() {
  return {
    save() {}, restore() {}, scale() {}, clearRect() {}, fillRect() {}, strokeRect() {},
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    ellipse() {}, roundRect() {}, fill() {}, stroke() {}, fillText() {},
    drawImage() {}, translate() {}, rotate() {}, clip() {}, rect() {},
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    measureText(t) { return { width: String(t || '').length * 7 }; },
    setLineDash() {},
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt',
    lineJoin: 'miter', globalAlpha: 1, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic'
  };
}

function createRealDomHarness() {
  // Note: jsdom default runScripts is NOT 'dangerously', so malicious <script> tags
  // or event handlers are NEVER executed as JS while full WHATWG HTML5 DOM parsing runs.
  const dom = new JSDOM(htmlSrc, {
    url: 'https://barkitect.local/',
    pretendToBeVisual: false
  });
  const { window } = dom;
  const { document } = window;

  Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: 720, configurable: true });
  Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.requestAnimationFrame = () => 1;
  window.cancelAnimationFrame = () => {};
  window.scrollTo = () => {};
  window.URL.createObjectURL = () => 'blob:mock';
  window.URL.revokeObjectURL = () => {};

  // Stub 2D/WebGL canvas context on real HTMLCanvasElement prototype.
  window.HTMLCanvasElement.prototype.getContext = function getContext(kind) {
    if (kind === '2d') return createMockCanvasContext();
    return null;
  };
  window.HTMLCanvasElement.prototype.toDataURL = function toDataURL() {
    return VALID_PNG_DATA_URL;
  };

  // Controlled localStorage wrapper that also allows simulating write failures.
  const storageMap = new Map();
  let failStorageWrites = false;
  const customStorage = {
    getItem(k) { return storageMap.has(k) ? storageMap.get(k) : null; },
    setItem(k, v) {
      if (failStorageWrites) {
        const err = new Error('QuotaExceededError: Simulated write failure');
        err.name = 'QuotaExceededError';
        throw err;
      }
      storageMap.set(k, String(v));
    },
    removeItem(k) { storageMap.delete(k); },
    clear() { storageMap.clear(); }
  };
  Object.defineProperty(window, 'localStorage', { value: customStorage, configurable: true });

  // Evaluate game scripts directly against the real jsdom window context.
  const context = vm.createContext({
    window,
    document,
    navigator: window.navigator,
    location: window.location,
    localStorage: customStorage,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    URL: window.URL,
    Blob: window.Blob,
    FileReader: window.FileReader,
    DOMParser: window.DOMParser,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame,
    performance: { now: () => 1000 },
    console,
    Math,
    Date,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    Map,
    Set,
    RegExp,
    Error,
    TypeError,
    Promise,
    Uint8Array
  });
  // Ensure `window.atob`/`window.btoa` and `globalThis` match inside vm scripts.
  window.atob = context.atob;
  window.btoa = context.btoa;
  context.globalThis = window;
  context.self = window;

  vm.runInContext(navSrc, context, { filename: 'docs/nav.js' });
  vm.runInContext(saveSrc, context, { filename: 'docs/save_system.js' });
  vm.runInContext(staffSrc, context, { filename: 'docs/staff_system.js' });
  vm.runInContext(rotSrc, context, { filename: 'docs/rotation_controller.js' });
  vm.runInContext(renderSrc, context, { filename: 'docs/render.js' });
  vm.runInContext(gameSrc, context, { filename: 'docs/game.js' });

  // Trigger DOMContentLoaded to boot start() with real DOM elements from docs/index.html.
  window.dispatchEvent(new window.Event('DOMContentLoaded'));

  return {
    dom,
    window,
    document,
    SaveCore: window.Barkitect.SaveCore,
    QA: window.Barkitect.__SEC_QA__,
    setFailStorageWrites(flag) { failStorageWrites = !!flag; },
    cleanup() { dom.window.close(); }
  };
}

/**
 * Real DOM tree security assertion.
 * Walks every parsed Element node in a real jsdom container and verifies:
 *  - No forbidden executable or embedded tags (<script>, <svg>, <iframe>, <object>, <embed>, <style>, <link>, <meta>, <base>)
 *  - No inline on* event-handler attributes on any node
 *  - No unsafe URL protocols or unapproved src/href attributes
 */
function assertCleanDomTree(container, { label, allowedImgSrcs = [], allowedLinkHrefs = [] }) {
  assert.ok(container, `${label}: container must exist`);
  const allElements = Array.from(container.querySelectorAll('*'));
  const forbiddenTags = new Set(['SCRIPT', 'SVG', 'IFRAME', 'OBJECT', 'EMBED', 'STYLE', 'LINK', 'META', 'BASE']);
  const allowedImgs = new Set(allowedImgSrcs);
  const allowedLinks = new Set(allowedLinkHrefs);

  for (const el of allElements) {
    assert.ok(
      !forbiddenTags.has(el.tagName),
      `${label}: unexpected forbidden element <${el.tagName.toLowerCase()}> injected into DOM`
    );

    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = String(attr.value || '');
      assert.ok(
        !name.startsWith('on'),
        `${label}: forbidden event-handler attribute "${attr.name}" found on <${el.tagName.toLowerCase()}>`
      );

      if (name === 'src' || name === 'href' || name === 'action' || name === 'formaction') {
        const lower = val.trim().toLowerCase();
        assert.ok(!lower.startsWith('javascript:'), `${label}: javascript: URL found in ${name}`);
        assert.ok(!lower.startsWith('data:image/svg'), `${label}: SVG data URL found in ${name}`);
        assert.ok(!lower.startsWith('data:text/html'), `${label}: HTML data URL found in ${name}`);
        assert.ok(!lower.startsWith('http://') && !lower.startsWith('https://') && !lower.startsWith('//'),
          `${label}: external URL found in ${name}: ${val}`);
      }
    }

    if (el.tagName === 'IMG') {
      const src = el.getAttribute('src') || '';
      assert.ok(
        allowedImgs.has(src),
        `${label}: <img> created with unapproved src="${src.slice(0, 60)}"`
      );
    }

    if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      assert.ok(
        allowedLinks.has(href),
        `${label}: <a> created with unapproved href="${href.slice(0, 60)}"`
      );
    }
  }
}

function buildMaliciousV2Save() {
  const badStructId = 'st"><img src=x onerror=alert(1)>';
  const badStaffId = 'sf"><svg onload=alert(1)>';
  const badProfileId = 'gp"><img src=x onerror=alert(1)>';
  const badVisitorId = 'v"><script>alert(1)</script>';

  return {
    format: 'barkitect-tycoon-save',
    schemaVersion: 2,
    savedAt: '2026-06-01T12:00:00.000Z',
    source: 'web-export',
    data: {
      cash: 4500,
      dayNumber: 12,
      timeOfDay: 0.45,
      weather: 'SUNNY',
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      unlockedParks: ['NEIGHBORHOOD_MEADOW'],
      tutorialCompleted: true,
      tutorialV2: true,
      tutorialIntroConfirmed: true,
      tutorialStep: 12,
      tutorialProgress: {
        demoBrokenId: badStructId
      },
      photoFilter: 'warm" onclick="alert(1)',
      savedPhotos: [
        {
          id: 'ph_evil_svg',
          caption: MALICIOUS_PAYLOADS.script,
          day: 11,
          parkId: 'NEIGHBORHOOD_MEADOW',
          filter: 'warm',
          dataUrl: MALICIOUS_PAYLOADS.svgDataUrl
        },
        {
          id: 'ph_evil_forged',
          caption: MALICIOUS_PAYLOADS.attrBreakout,
          day: 11,
          parkId: 'NEIGHBORHOOD_MEADOW',
          filter: 'golden',
          dataUrl: MALICIOUS_PAYLOADS.forgedPngHeader
        },
        {
          id: 'ph_evil_ext',
          caption: MALICIOUS_PAYLOADS.imgOnerror,
          day: 12,
          parkId: 'NEIGHBORHOOD_MEADOW',
          filter: 'none',
          dataUrl: MALICIOUS_PAYLOADS.externalUrl
        },
        {
          id: 'ph_valid_png',
          caption: MALICIOUS_PAYLOADS.entitiesAndUnicode,
          day: 12,
          parkId: 'NEIGHBORHOOD_MEADOW',
          filter: 'warm',
          dataUrl: VALID_PNG_DATA_URL
        }
      ],
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          unlockedSize: 16,
          admissionFee: 14,
          entranceTile: { x: 8, y: 15 },
          rating: 4.3,
          pathTiles: {
            '17,22': 1,
            '17,21': 1,
            '17,20': 1
          },
          fences: {},
          structures: [
            {
              id: badStructId,
              type: 'AGILITY_RAMP',
              x: 15,
              y: 18,
              tier: 2,
              rotation: 0,
              condition: 82,
              isBroken: false,
              price: 9,
              assignedAttendantId: badStaffId,
              queueIds: []
            }
          ],
          blockedStructureIds: [badStructId],
          staff: [
            {
              id: badStaffId,
              role: 'ATTENDANT',
              name: MALICIOUS_PAYLOADS.script,
              trait: 'SPEEDY',
              tier: 2,
              wage: 45,
              marketWage: 45,
              morale: 72,
              x: 8.5,
              y: 12.5,
              assignedStructureId: badStructId,
              lastMoraleFactors: [MALICIOUS_PAYLOADS.imgOnerror, MALICIOUS_PAYLOADS.attrBreakout],
              pendingPayRequest: {
                id: 'pr_1',
                requestedWage: 55,
                marketWage: 52,
                dayRequested: 12,
                reason: MALICIOUS_PAYLOADS.svgOnload
              }
            },
            {
              id: 'sf_selector_safe',
              role: 'CLEANER',
              name: MALICIOUS_PAYLOADS.selectorBreakout,
              trait: 'STEADY',
              tier: 1,
              wage: 32,
              marketWage: 32,
              morale: 85,
              x: 7.5,
              y: 12.5
            }
          ],
          staffFeedbackLog: [
            {
              id: 'fb_1',
              day: 12,
              staffId: badStaffId,
              staffName: MALICIOUS_PAYLOADS.imgOnerror,
              role: 'ATTENDANT',
              category: MALICIOUS_PAYLOADS.attrBreakout,
              severity: 'warn',
              message: MALICIOUS_PAYLOADS.script
            }
          ],
          visitors: [
            {
              id: badVisitorId,
              profileId: badProfileId,
              ownerName: MALICIOUS_PAYLOADS.attrBreakout,
              dogName: MALICIOUS_PAYLOADS.imgOnerror,
              breed: MALICIOUS_PAYLOADS.svgOnload,
              x: 6.5,
              y: 10.5,
              state: 'RIDING',
              activity: MALICIOUS_PAYLOADS.script,
              targetStructId: badStructId,
              activeRideStructureId: badStructId,
              queueStructureId: badStructId,
              happiness: 80,
              thirst: 25,
              energy: 75,
              bladder: 20,
              wallet: 60
            }
          ],
          guestProfiles: [
            {
              profileId: badProfileId,
              ownerName: MALICIOUS_PAYLOADS.attrBreakout,
              dogName: MALICIOUS_PAYLOADS.imgOnerror,
              breed: MALICIOUS_PAYLOADS.svgOnload,
              ownerPersona: MALICIOUS_PAYLOADS.script,
              banCount: 4,
              permanentlyBanned: false,
              warningCount: 3,
              totalVisits: 9
            }
          ],
          bannedGuests: [
            {
              profileId: badProfileId,
              ownerName: MALICIOUS_PAYLOADS.attrBreakout,
              dogName: MALICIOUS_PAYLOADS.imgOnerror,
              breed: MALICIOUS_PAYLOADS.svgOnload,
              ownerPersona: MALICIOUS_PAYLOADS.script,
              banCount: 2,
              offenseDays: [4, 9],
              returnEligibleDay: 14,
              activeAppeal: {
                id: 'app_1',
                type: 'SORRY',
                submittedDay: 12,
                expiresDay: 15,
                message: MALICIOUS_PAYLOADS.script
              }
            },
            {
              profileId: 'gp_waiting_ban',
              ownerName: MALICIOUS_PAYLOADS.entitiesAndUnicode,
              dogName: MALICIOUS_PAYLOADS.selectorBreakout,
              breed: 'Corgi',
              ownerPersona: MALICIOUS_PAYLOADS.imgOnerror,
              banCount: 1,
              offenseDays: [10],
              returnEligibleDay: 18,
              activeAppeal: null
            }
          ],
          pendingBanEscalationProfileId: badProfileId,
          socialFeed: [
            {
              id: 'sf_post_bad_svg',
              day: 12,
              author: MALICIOUS_PAYLOADS.script,
              handle: MALICIOUS_PAYLOADS.attrBreakout,
              breed: MALICIOUS_PAYLOADS.svgOnload,
              sentiment: 'pos',
              text: MALICIOUS_PAYLOADS.imgOnerror,
              hashtags: ['#bark', MALICIOUS_PAYLOADS.attrBreakout],
              hint: MALICIOUS_PAYLOADS.script,
              topic: MALICIOUS_PAYLOADS.attrBreakout,
              visitorId: badVisitorId,
              photoData: MALICIOUS_PAYLOADS.svgDataUrl
            },
            {
              id: 'sf_post_bad_js',
              day: 12,
              author: MALICIOUS_PAYLOADS.selectorBreakout,
              handle: '@evil',
              breed: 'Husky',
              sentiment: 'neg',
              text: MALICIOUS_PAYLOADS.entitiesAndUnicode,
              hashtags: ['#test'],
              hint: '',
              photoData: MALICIOUS_PAYLOADS.jsUrl
            },
            {
              id: 'sf_post_valid_png',
              day: 12,
              author: MALICIOUS_PAYLOADS.entitiesAndUnicode,
              handle: '@clean',
              breed: 'Beagle',
              sentiment: 'pos',
              text: 'Valid photo post!',
              hashtags: ['#gooddog'],
              hint: '',
              photoData: VALID_PNG_DATA_URL
            }
          ],
          payrollLog: [
            {
              day: 12,
              revenue: 420,
              expense: 180,
              net: 240,
              note: MALICIOUS_PAYLOADS.script
            }
          ],
          history: [
            { day: 11, rating: 4.1, cash: 4100, visitors: 16, revenue: 390, expense: 160, net: 230 },
            { day: 12, rating: 4.3, cash: 4500, visitors: 20, revenue: 420, expense: 180, net: 240 }
          ],
          pendingMonthlySummary: {
            monthNumber: 1,
            startDay: 1,
            endDay: 12,
            overallSentiment: MALICIOUS_PAYLOADS.script,
            averageRating: 4.3,
            totalRevenue: 4200,
            totalExpense: 1800,
            netProfit: 2400,
            totalVisits: 140,
            newBans: 2,
            resolvedAppeals: 1,
            topPraise: [
              { label: MALICIOUS_PAYLOADS.imgOnerror, detail: MALICIOUS_PAYLOADS.attrBreakout, count: 5 }
            ],
            recurringComplaints: [
              { label: MALICIOUS_PAYLOADS.svgOnload, detail: MALICIOUS_PAYLOADS.script, count: 3 }
            ],
            focusRecommendation: MALICIOUS_PAYLOADS.attrBreakout
          }
        }
      }
    }
  };
}

test('1. SaveCore escapeHtml, photo validation, and photo filter validation', () => {
  const h = createRealDomHarness();
  try {
    const { SaveCore } = h;

    // escapeHtml covers &, <, >, ", '
    assert.equal(
      SaveCore.escapeHtml(`<img src="x" alt='y' &>`),
      '&lt;img src=&quot;x&quot; alt=&#39;y&#39; &amp;&gt;'
    );
    assert.equal(SaveCore.escapeHtml(null), '');
    assert.equal(SaveCore.escapeHtml(undefined), '');

    // Genuine raster formats accepted
    assert.equal(SaveCore.sanitizePhotoDataUrl(VALID_PNG_DATA_URL), VALID_PNG_DATA_URL);
    assert.equal(SaveCore.sanitizePhotoDataUrl(VALID_JPEG_DATA_URL), VALID_JPEG_DATA_URL);
    assert.equal(SaveCore.sanitizePhotoDataUrl(VALID_WEBP_DATA_URL), VALID_WEBP_DATA_URL);

    // Unsafe/malformed photo formats rejected
    assert.equal(SaveCore.sanitizePhotoDataUrl(MALICIOUS_PAYLOADS.svgDataUrl), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl(MALICIOUS_PAYLOADS.htmlDataUrl), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl(MALICIOUS_PAYLOADS.jsUrl), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl(MALICIOUS_PAYLOADS.externalUrl), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl('//evil.example/x.png'), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl(MALICIOUS_PAYLOADS.forgedPngHeader), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl('data:image/png;base64,!!!not-base64!!!'), null);
    assert.equal(SaveCore.sanitizePhotoDataUrl('data:image/png;base64,AA=='), null);

    // Oversized (> 2MB decoded) PNG rejected
    const oversizedPng = Buffer.alloc(2 * 1024 * 1024 + 64, 0);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(oversizedPng, 0);
    const oversizedUrl = `data:image/png;base64,${oversizedPng.toString('base64')}`;
    assert.equal(SaveCore.sanitizePhotoDataUrl(oversizedUrl), null);

    // Photo filter allowlist
    assert.equal(SaveCore.sanitizePhotoFilter('warm'), 'warm');
    assert.equal(SaveCore.sanitizePhotoFilter('golden'), 'golden');
    assert.equal(SaveCore.sanitizePhotoFilter('warm" onclick="alert(1)'), 'none');
    assert.equal(SaveCore.sanitizePhotoFilter('warm extra'), 'none');
  } finally {
    h.cleanup();
  }
});

test('2. Prototype-pollution defense explicitly rejects __proto__, constructor, and prototype keys', () => {
  const h = createRealDomHarness();
  try {
    const { SaveCore } = h;

    const protoTop = '{"schemaVersion":2,"__proto__":{"polluted":true},"state":{"cash":100}}';
    const r1 = SaveCore.validateAndMigrateSavePayload(protoTop);
    assert.equal(r1.ok, false);
    assert.equal(({}).polluted, undefined);

    const ctorNested = JSON.stringify({
      schemaVersion: 2,
      state: {
        cash: 100,
        parks: {
          NEIGHBORHOOD_MEADOW: {
            parkId: 'NEIGHBORHOOD_MEADOW',
            staff: [{ id: 's1', name: 'Ok', constructor: { prototype: { polluted: true } } }]
          }
        }
      }
    });
    const r2 = SaveCore.validateAndMigrateSavePayload(ctorNested);
    assert.equal(r2.ok, false);
    assert.equal(({}).polluted, undefined);

    const protoKeyNested = '{"schemaVersion":2,"state":{"parks":{"NEIGHBORHOOD_MEADOW":{"prototype":{"polluted":true}}}}}';
    const r3 = SaveCore.validateAndMigrateSavePayload(protoKeyNested);
    assert.equal(r3.ok, false);
    assert.equal(({}).polluted, undefined);
  } finally {
    h.cleanup();
  }
});

test('3. ID validation, duplicate handling, cross-reference remapping, and malformed optional fallbacks', () => {
  const h = createRealDomHarness();
  try {
    const { SaveCore } = h;

    // Build payload with invalid XSS IDs, duplicate IDs, and malformed optional fields.
    const payload = buildMaliciousV2Save();
    const park = payload.data.parks.NEIGHBORHOOD_MEADOW;
    // Add a duplicate valid staff ID and malformed optional fields.
    park.staff.push({ id: 'sf_selector_safe', role: 'SCOOPER', name: 'Second Valid', wage: Number.NaN, morale: Infinity });
    park.visitors.push(null, 'broken-entry', { id: 'v_ok', dogName: { bad: 1 }, ownerName: '', breed: null });
    park.payrollLog.push('bad-row', { day: 'nope', revenue: Infinity, note: 'A'.repeat(500) });

    const res = SaveCore.validateAndMigrateSavePayload(JSON.stringify(payload));
    assert.equal(res.ok, true, `Expected valid payload, got error: ${res.error}`);
    const outState = res.stateData;
    const outPark = outState.parks.NEIGHBORHOOD_MEADOW;

    // 1. Structure ID remapped cleanly & all dependent references updated consistently
    const remappedStructId = outPark.structures[0].id;
    assert.ok(SaveCore.isValidId(remappedStructId), 'Remapped structure ID must be valid');
    assert.notEqual(remappedStructId, 'st"><img src=x onerror=alert(1)>');
    assert.equal(outPark.blockedStructureIds[0], remappedStructId);
    assert.equal(outPark.staff[0].assignedStructureId, remappedStructId);
    assert.equal(outPark.visitors[0].targetStructId, remappedStructId);
    assert.equal(outPark.visitors[0].activeRideStructureId, remappedStructId);
    assert.equal(outPark.visitors[0].queueStructureId, remappedStructId);
    assert.equal(outState.tutorialProgress.demoBrokenId, remappedStructId);

    // 2. Staff ID remapped & cross-referenced in structure and feedback log
    const remappedStaffId = outPark.staff[0].id;
    assert.ok(SaveCore.isValidId(remappedStaffId), 'Remapped staff ID must be valid');
    assert.equal(outPark.structures[0].assignedAttendantId, remappedStaffId);
    assert.equal(outPark.staffFeedbackLog[0].staffId, remappedStaffId);

    // 3. Duplicate valid staff ID deduplicated without dropping either record
    assert.equal(outPark.staff.length, 3);
    assert.notEqual(outPark.staff[1].id, outPark.staff[2].id);
    assert.equal(outPark.staff[2].customWage, undefined);
    assert.ok(Number.isFinite(outPark.staff[2].morale));

    // 4. Guest profileId remapped & cross-referenced in bannedGuests, visitors, and escalation
    const remappedProfileId = outPark.guestProfiles[0].profileId;
    assert.ok(SaveCore.isValidId(remappedProfileId));
    assert.equal(outPark.bannedGuests[0].profileId, remappedProfileId);
    assert.equal(outPark.visitors[0].profileId, remappedProfileId);
    assert.equal(outPark.pendingBanEscalationProfileId, remappedProfileId);

    // 5. Visitor ID remapped & cross-referenced in socialFeed
    const remappedVisitorId = outPark.visitors[0].id;
    assert.ok(SaveCore.isValidId(remappedVisitorId));
    assert.equal(outPark.socialFeed[0].visitorId, remappedVisitorId);

    // 6. Malformed optional entries fell back cleanly; long note truncated
    assert.equal(outPark.visitors.length, 2); // null and string skipped, 2 valid objects preserved
    assert.equal(outPark.visitors[1].dogName, 'Astro');
    assert.equal(outPark.visitors[1].ownerName, 'Guest');
    assert.equal(outPark.payrollLog.length, 2);
    assert.ok(outPark.payrollLog[1].note.length <= 200);

    // 7. Raw text preserved without HTML entity mutation at storage time
    assert.equal(outPark.staff[0].name, MALICIOUS_PAYLOADS.script);
    assert.equal(outState.savedPhotos[3].caption, MALICIOUS_PAYLOADS.entitiesAndUnicode);

    // 8. Saved photos keep metadata with null dataUrl for rejected photos, exact dataUrl for valid PNG
    assert.equal(outState.savedPhotos.length, 4);
    assert.equal(outState.savedPhotos[0].dataUrl, null);
    assert.equal(outState.savedPhotos[1].dataUrl, null);
    assert.equal(outState.savedPhotos[2].dataUrl, null);
    assert.equal(outState.savedPhotos[3].dataUrl, VALID_PNG_DATA_URL);

    // 9. Round-trip export -> re-import preserves raw text verbatim (no double-escaping)
    const exported = SaveCore.createCanonicalEnvelope(outState, 1);
    const reimported = SaveCore.validateAndMigrateSavePayload(JSON.stringify(exported));
    assert.equal(reimported.ok, true, `Re-import failed: ${reimported.error}`);
    assert.equal(reimported.stateData.parks.NEIGHBORHOOD_MEADOW.staff[0].name, MALICIOUS_PAYLOADS.script);
    assert.equal(reimported.stateData.savedPhotos[3].caption, MALICIOUS_PAYLOADS.entitiesAndUnicode);
  } finally {
    h.cleanup();
  }
});

test('4. Atomic import preserves live park state on invalid import and rolls back on storage failure', () => {
  const h = createRealDomHarness();
  try {
    const { QA } = h;
    const liveState = QA.getState();
    liveState.cash = 9876;
    liveState.dayNumber = 7;
    const livePark = QA.activePark();
    livePark.staff.push({ id: 'sf_live_1', role: 'CLEANER', name: 'Original Guard', tier: 1, wage: 30, morale: 90, x: 5, y: 5 });

    // 4a. Failed import (prototype pollution) must NOT modify live state
    const badResult = QA.handleRawImportedSave('{"schemaVersion":2,"__proto__":{"polluted":1},"state":{"cash":1}}', 'evil.json');
    assert.equal(badResult, false);
    assert.equal(QA.getPendingImport(), null);
    assert.equal(QA.getState().cash, 9876);
    assert.equal(QA.getState().dayNumber, 7);
    assert.equal(QA.activePark().staff[0].name, 'Original Guard');

    // 4b. Simulated storage write failure during applyConfirmedImport rolls back atomically
    const candidatePayload = buildMaliciousV2Save();
    const parsedOk = QA.handleRawImportedSave(JSON.stringify(candidatePayload), 'candidate.json');
    assert.equal(parsedOk, true);
    assert.ok(QA.getPendingImport(), 'Pending import candidate should be staged');
    // Live state must still be untouched before confirmation
    assert.equal(QA.getState().cash, 9876);

    h.setFailStorageWrites(true);
    const applied = QA.applyConfirmedImport();
    h.setFailStorageWrites(false);

    assert.equal(applied, false, 'Import must fail when persistence write fails');
    assert.equal(QA.getState().cash, 9876, 'Live cash must be rolled back after failed commit');
    assert.equal(QA.getState().dayNumber, 7, 'Live dayNumber must be rolled back after failed commit');
    assert.equal(QA.activePark().staff[0].name, 'Original Guard', 'Live staff must be rolled back after failed commit');
  } finally {
    h.cleanup();
  }
});

test('5. Real jsdom DOM verification across ALL dynamic UI modals, inspector cards, selectors, and overlays', () => {
  const h = createRealDomHarness();
  try {
    const { document, window, QA } = h;
    const modalBody = document.getElementById('modal-body');
    const modalHeader = document.getElementById('modal-title');
    const modalSubtitle = document.getElementById('modal-subtitle');
    const inspBody = document.getElementById('insp-body');
    const inspTitle = document.getElementById('insp-title');

    const maliciousSave = buildMaliciousV2Save();
    const evilFileName = `"><img src=x onerror=alert(1)>.json`;

    // Stage import & check importConfirm modal in REAL DOM
    const staged = QA.handleRawImportedSave(JSON.stringify(maliciousSave), evilFileName);
    assert.equal(staged, true);
    assertCleanDomTree(modalBody, { label: 'modal:importConfirm:body' });
    assertCleanDomTree(modalSubtitle, { label: 'modal:importConfirm:subtitle' });
    assert.ok(modalSubtitle.textContent.includes(evilFileName), 'importConfirm subtitle should display raw filename safely as text');

    // Commit the malicious save into live state
    const committed = QA.applyConfirmedImport();
    assert.equal(committed, true);
    const state = QA.getState();
    const park = QA.activePark();

    // 5.1 Inspector: structure (with malicious riding dog), visitor, staff
    state.inspector = { kind: 'structure', id: park.structures[0].id };
    QA.renderInspector();
    assertCleanDomTree(inspBody, { label: 'inspector:structure' });
    assert.ok(inspBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror), 'Structure inspector must show dog name as literal text');

    state.inspector = { kind: 'visitor', id: park.visitors[0].id };
    QA.renderInspector();
    assertCleanDomTree(inspBody, { label: 'inspector:visitor' });
    assert.ok(inspTitle.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));
    assert.ok(inspTitle.textContent.includes(MALICIOUS_PAYLOADS.svgOnload));
    assert.ok(document.getElementById('insp-subtitle').textContent.includes(MALICIOUS_PAYLOADS.attrBreakout));
    assert.equal(park.visitors[0].activity, 'ROAMING', 'Invalid XSS visitor activity must normalize to allowlisted enum');

    state.inspector = { kind: 'staff', id: park.staff[0].id };
    QA.renderInspector();
    assertCleanDomTree(inspBody, { label: 'inspector:staff' });
    assert.ok(inspTitle.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(inspBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));

    // 5.2 Inventory modal
    QA.openModal('inventory');
    assertCleanDomTree(modalBody, { label: 'modal:inventory' });

    // 5.3 Staff Roster modal (roster tab + live wage slider input event + feedback tab)
    QA.getUiFilters().staffTab = 'roster';
    QA.openModal('staffRoster');
    assertCleanDomTree(modalBody, { label: 'modal:staffRoster:roster' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.selectorBreakout));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.svgOnload));

    // Trigger wage slider input event to verify safe dataset matching (no CSS selector injection)
    const slider = modalBody.querySelector('[data-wage-range]');
    assert.ok(slider, 'Wage slider must exist in staff roster');
    slider.value = '50';
    slider.dispatchEvent(new window.Event('input'));
    const matchingReadout = Array.from(modalBody.querySelectorAll('[data-wage-readout]'))
      .find((el) => el.dataset.wageReadout === slider.dataset.wageRange);
    assert.ok(matchingReadout && matchingReadout.textContent.includes('$50'), 'Wage readout must update cleanly via dataset lookup');

    // Switch to feedback tab
    QA.getUiFilters().staffTab = 'feedback';
    QA.openModal('staffRoster');
    assertCleanDomTree(modalBody, { label: 'modal:staffRoster:feedback' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.attrBreakout.toUpperCase()));

    // 5.4 Ledger modal
    QA.openModal('ledger');
    assertCleanDomTree(modalBody, { label: 'modal:ledger' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));

    // 5.5 BarkFeed (social) modal: rejected photo posts MUST NOT create <img>; valid PNG MUST create 1 <img>
    QA.openModal('social');
    assertCleanDomTree(modalBody, {
      label: 'modal:social',
      allowedImgSrcs: [VALID_PNG_DATA_URL]
    });
    const socialImgs = modalBody.querySelectorAll('img');
    assert.equal(socialImgs.length, 1, 'Only the 1 valid raster PNG BarkFeed post may create an <img>');
    assert.equal(socialImgs[0].getAttribute('src'), VALID_PNG_DATA_URL);
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.entitiesAndUnicode));

    // 5.6 Visitors modal
    QA.openModal('visitors');
    assertCleanDomTree(modalBody, { label: 'modal:visitors' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.attrBreakout));

    // 5.7 Banned guests & appeals modal
    QA.openModal('banned');
    assertCleanDomTree(modalBody, { label: 'modal:banned' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.attrBreakout));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.entitiesAndUnicode));

    // 5.8 BarkCam Gallery modal: rejected photos create ZERO <img> and ZERO <a>, valid PNG creates 1 <img> and 1 <a>
    QA.openModal('gallery');
    assertCleanDomTree(modalBody, {
      label: 'modal:gallery',
      allowedImgSrcs: [VALID_PNG_DATA_URL],
      allowedLinkHrefs: [VALID_PNG_DATA_URL]
    });
    const galleryImgs = modalBody.querySelectorAll('img');
    const galleryLinks = modalBody.querySelectorAll('a');
    assert.equal(galleryImgs.length, 1, 'Only 1 valid PNG photo may render an <img> in BarkCam gallery');
    assert.equal(galleryLinks.length, 1, 'Only 1 valid PNG photo may render a download <a> in BarkCam gallery');
    assert.equal(galleryImgs[0].getAttribute('src'), VALID_PNG_DATA_URL);
    assert.equal(galleryLinks[0].getAttribute('href'), VALID_PNG_DATA_URL);
    assert.ok(modalBody.textContent.includes('Image unavailable'), 'Rejected photos must render safe unavailable placeholder');
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.entitiesAndUnicode));

    // Clicking Share on a rejected photo must NOT attach unsafe photoData to socialFeed
    const rejectedShareBtn = modalBody.querySelector('[data-share-ph="ph_evil_svg"]');
    assert.ok(rejectedShareBtn, 'Share button for metadata record exists');
    const beforeFeedLen = park.socialFeed.length;
    rejectedShareBtn.click();
    assert.equal(park.socialFeed.length, beforeFeedLen + 1);
    assert.equal(park.socialFeed[0].photoData, null, 'Sharing a rejected photo must keep photoData null');

    // 5.9 Analytics modal
    QA.openModal('analytics');
    assertCleanDomTree(modalBody, { label: 'modal:analytics' });

    // 5.10 Staff Pay Request modal
    QA.setPendingPayRequestStaffId(park.staff[0].id);
    QA.openModal('staffPayRequest');
    assertCleanDomTree(modalBody, { label: 'modal:staffPayRequest' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.svgOnload));

    // 5.11 Fourth Ban Escalation modal
    QA.openModal('fourthBanEscalation');
    assertCleanDomTree(modalBody, { label: 'modal:fourthBanEscalation' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.attrBreakout));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));

    // 5.12 Monthly Summary modal
    QA.openModal('monthlySummary');
    assertCleanDomTree(modalBody, { label: 'modal:monthlySummary' });
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.script));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.imgOnerror));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.svgOnload));
    assert.ok(modalBody.textContent.includes(MALICIOUS_PAYLOADS.attrBreakout));

    // 5.13 Photo filter overlay class safety
    state.photoFilter = 'warm" onclick="alert(1)';
    QA.updatePhotoOverlay();
    const filterLayer = document.getElementById('photo-filter-layer');
    assert.equal(filterLayer.className.trim(), 'photo-filter-layer');
    state.photoFilter = 'warm';
    QA.updatePhotoOverlay();
    assert.equal(filterLayer.className.trim(), 'photo-filter-layer filter-warm');
    assert.ok(modalHeader.textContent.length > 0);
  } finally {
    h.cleanup();
  }
});

test('6. Legacy v1 flat save and legacy native Android array save remain loadable and render safely in real jsdom', () => {
  const h = createRealDomHarness();
  try {
    const { document, QA } = h;
    const modalBody = document.getElementById('modal-body');

    // 6a. Legacy v1 unified flat save with special characters and XSS-like strings
    const v1FlatSave = {
      cash: 3250,
      dayNumber: 9,
      timeOfDay: 0.3,
      weather: 'RAINY',
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      unlockedParks: ['NEIGHBORHOOD_MEADOW'],
      tutorialCompleted: true,
      tutorialV2: true,
      tutorialIntroConfirmed: true,
      tutorialStep: 12,
      parks: {
        NEIGHBORHOOD_MEADOW: {
          parkId: 'NEIGHBORHOOD_MEADOW',
          unlockedSize: 16,
          admissionFee: 12,
          rating: 3.8,
          pathTiles: { '17,22': 1 },
          fences: {},
          structures: [{ id: 'st_v1_1', type: 'WATER_BOWL', x: 16, y: 20, tier: 1, rotation: 0, condition: 95 }],
          staff: [{ id: 'sf_v1_1', role: 'CLEANER', name: `Sam <img src=x onerror=alert(1)> O'Brien`, tier: 1, wage: 35, morale: 80 }],
          socialFeed: [{
            id: 'p_v1',
            day: 9,
            author: `Alex & Co "VIP" 🐾`,
            handle: '@alex',
            breed: 'Beagle',
            text: `Great park! <script>alert(1)</script>`,
            photoData: VALID_JPEG_DATA_URL
          }]
        }
      }
    };

    assert.equal(QA.handleRawImportedSave(JSON.stringify(v1FlatSave), 'legacy_v1.json'), true);
    assert.equal(QA.applyConfirmedImport(), true);
    assert.equal(QA.getState().cash, 3250);
    assert.equal(QA.getState().dayNumber, 9);
    assert.equal(QA.activePark().structures.length, 1);

    QA.getUiFilters().staffTab = 'roster';
    QA.openModal('staffRoster');
    assertCleanDomTree(modalBody, { label: 'legacy-v1:staffRoster' });
    assert.ok(modalBody.textContent.includes(`Sam <img src=x onerror=alert(1)> O'Brien`));

    QA.openModal('social');
    assertCleanDomTree(modalBody, { label: 'legacy-v1:social', allowedImgSrcs: [VALID_JPEG_DATA_URL] });
    assert.equal(modalBody.querySelectorAll('img').length, 1);
    assert.ok(modalBody.textContent.includes(`Alex & Co "VIP" 🐾`));
    assert.ok(modalBody.textContent.includes(`Great park! <script>alert(1)</script>`));

    // 6b. Legacy native Android array save with abbreviated keys & malicious payloads
    const legacyAndroidSave = {
      cash: 6100,
      dayNumber: 15,
      timeOfDay: 0.6,
      activePark: 'meadow',
      tutorialCompleted: true,
      tutorialStep: 12,
      parks: [
        {
          parkId: 'meadow',
          unlocked: true,
          admissionFee: 16,
          rating: 4.4,
          paths: [{ x: 17, y: 22, t: 2 }],
          fences: [],
          structures: [{ id: 'st_and_1', type: 'agility_ramp', x: 15, y: 18, tier: 2, cond: 90 }],
          staff: [{ id: 'sf_and_1', role: 'attendant', name: `<b>Android</b> Staff 🐶`, level: 2, morale: 84 }],
          guestProfiles: [
            { id: 'gp_and_1', owner: `Owner <svg onload=alert(1)>`, dog: `Rex "Boss"`, breed: 'Poodle', persona: 'WEEKEND_EXPLORER', finesCount: 4 }
          ],
          bannedGuests: [
            {
              id: 'gp_and_1',
              owner: `Owner <svg onload=alert(1)>`,
              dog: `Rex "Boss"`,
              breed: 'Poodle',
              persona: 'WEEKEND_EXPLORER',
              bannedDay: 10,
              offenses: 4,
              offenseDays: [10, 12, 13, 14],
              appeal: { id: 'aa_1', offer: 45, day: 15, msg: `Please <script>alert(1)</script>` }
            }
          ],
          socialFeed: [
            { id: 'soc_and_1', day: 15, author: `Android Fan <script>alert(1)</script>`, body: `Love it!`, photoData: MALICIOUS_PAYLOADS.htmlDataUrl }
          ]
        },
        {
          parkId: 'lakeside',
          unlocked: true,
          admissionFee: 18,
          rating: 3.5,
          paths: [],
          fences: [],
          structures: [],
          staff: []
        }
      ]
    };

    assert.equal(QA.handleRawImportedSave(JSON.stringify(legacyAndroidSave), 'android_legacy.json'), true);
    assert.equal(QA.applyConfirmedImport(), true);
    assert.equal(QA.getState().cash, 6100);
    assert.equal(QA.getState().dayNumber, 15);
    assert.equal(QA.getState().parks.LAKESIDE_RETREAT.unlocked, true);

    QA.openModal('banned');
    assertCleanDomTree(modalBody, { label: 'legacy-android:banned' });
    assert.ok(modalBody.textContent.includes(`Owner <svg onload=alert(1)>`));
    assert.ok(modalBody.textContent.includes(`Please <script>alert(1)</script>`));

    QA.openModal('social');
    assertCleanDomTree(modalBody, { label: 'legacy-android:social', allowedImgSrcs: [] });
    assert.equal(modalBody.querySelectorAll('img').length, 0, 'HTML data URL in Android save must be rejected');
    assert.ok(modalBody.textContent.includes(`Android Fan <script>alert(1)</script>`));
  } finally {
    h.cleanup();
  }
});
