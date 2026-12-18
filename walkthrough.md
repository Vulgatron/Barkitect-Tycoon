# Security Summary

Imported save files for Barkitect Tycoon have been hardened against HTML injection, cross-site scripting (XSS), unsafe photo URL injection, CSS selector injection, and prototype pollution across the entire save import, normalization, and UI rendering pipeline.

### Key Protections Added
- **Centralized Safe Rendering (`docs/save_system.js`, `docs/game.js`):** Added `SaveCore.escapeHtml()` for HTML text and double-quoted attribute contexts, used `textContent` and programmatic DOM node creation (`document.createElement('img')`, `document.createElement('a')`) for photo and download elements, clamped inline percentage styles, and replaced dynamic CSS selector interpolation (`[data-wage-readout="${e.id}"]`) with `dataset` matching.
- **Strict Save Validation & Prototype-Pollution Defense (`docs/save_system.js`):** Explicitly rejects `__proto__`, `constructor`, and `prototype` keys anywhere in imported JSON payloads, constructs normalized park/staff/visitor/guest/social/photo/summary records field-by-field, enforces finite bounds and length limits while preserving raw user text (`<`, `>`, `&`, `'`, `"`, Unicode), and preserves compatibility with v1, v2, and legacy native Android saves.
- **ID & Reference Integrity (`docs/save_system.js`):** Validates record IDs against `/^[A-Za-z0-9_.:-]{1,64}$/`, deduplicates colliding IDs without dropping records, and remaps dependent cross-references consistently across structures, staff, visitors, guest profiles, banned guests, social posts, and tutorial state.
- **Strict Raster Photo & Filter Validation (`docs/save_system.js`, `docs/game.js`):** Validates BarkCam and BarkFeed image URLs strictly as base64-encoded raster PNG, JPEG, or WebP data URLs (`<= 2 MB` decoded size with verified PNG/JPEG/WEBP magic bytes). Rejects SVG, HTML, `javascript:`, external URLs, malformed base64, oversized payloads, and forged headers; no `<img>` or download `<a>` elements are created for rejected images.
- **Atomic Import Commit & Rollback (`docs/game.js`):** Imports are parsed, migrated, and validated in isolation without touching live state, and persistence failures roll back the live park cleanly.

## PoC Verification

Verified with an automated real-DOM (`jsdom` v31.3.0, scripts disabled) regression suite in `scripts/verify_imported_save_security.mjs`:
- **XSS Payload Injection (Before vs. After):** Crafted v2, v1, and legacy native Android saves containing `<script>alert('XSS')</script>`, `<img src=x onerror=alert(1)>`, `<svg onload=alert(1)>`, `"><img src=x onerror=alert(1)>`, and `a"]<img src=x onerror=alert(1)>` across staff names, feedback, visitor records, banned guest appeals, BarkFeed posts, BarkCam captions, ledger notes, monthly summaries, and import filenames were imported and rendered into real WHATWG HTML5 DOM trees across all modals and inspector cards. Every DOM tree contained zero injected `<script>`, `<svg>`, `<iframe>`, or `on*` event-handler attributes while displaying the literal text safely.
- **Unsafe Photo URLs & Forged Headers:** `data:image/svg+xml`, `data:text/html`, `javascript:alert(1)`, `https://evil.example/tracker.png`, oversized `> 2 MB` payloads, and a forged `data:image/png;base64,...` header wrapping `<svg onload=alert(1)>` were all rejected; zero `<img>` or `<a>` elements were created for rejected photos in BarkCam or BarkFeed, while valid PNG, JPEG, and WebP photos rendered normally.
- **Prototype Pollution & Atomic Rollback:** Payloads with top-level `__proto__`, nested `constructor.prototype`, and nested `prototype` keys were rejected with `{ ok: false }` and left `Object.prototype` and live park state untouched. Simulated storage failure during import confirmation rolled back live park state intact.
- **Android Save Integrity & WebView Isolation (`UnifiedSaveStore.kt`, `SaveJson.kt`, `MainActivity.kt`, `BarkitectAssetInterceptor.kt`):** Enforces 12 MB payload, 32-level nesting, and 20,000-entry parser bounds; SHA-256 sidecar verification with two validated backup generations (`.bak` and `.bak.1`) and future-schema overwrite protection; `allowFileAccess = false` and `allowContentAccess = false`; virtual-origin-only WebView asset serving (`https://appassets.barkitect.local/`, HTTP 403 for non-virtual hosts); and zero dangerous Android permissions (SAF pickers with 12 MB UTF-8 read cap).
- **Test Execution Results (Phase 1 Step 7 Regression Audit):**
  - JavaScript syntax validation (`node --check` on 13 application and service-worker files): **13/13 passed**
  - `node --test scripts/verify_imported_save_security.mjs`: **6/6 passed**
  - `node --test scripts/verify_sw_cache_isolation.mjs scripts/verify_sw_offline_assets.mjs`: **26/26 passed**
  - `node --test --test-reporter=spec scripts/verify_*.mjs`: **338/338 passed** across all 21 suites
  - `./gradlew :app:testDebugUnitTest --stacktrace`: **29/29 passed** across 6 JVM and Robolectric test classes
  - `./gradlew :app:assembleDebug --stacktrace` & `compile_applet`: **Succeeded**

