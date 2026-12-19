# Barkitect Tycoon — Read-Only Pre-Implementation Audit

This is a read-only codebase inspection covering all 12 requested areas. Zero files, configs, saves, or build outputs were modified.

---

## 1. Executive Summary

Barkitect Tycoon is a single-codebase Web/PWA + Android WebView (`assets.srcDir(rootProject.file("docs"))` in `app/build.gradle.kts:58`) game centered on `docs/game.js` (9,213 lines), supported by dedicated modules for navigation (`docs/nav.js`), 3D/2D rendering (`docs/render3d.js`, `docs/render.js`, `docs/three_characters.js`), staff simulation (`docs/staff_system.js`), mascot guidance (`docs/barkedore.js`), and schema-validated persistence (`docs/save_system.js`).

A major finding of this audit is how much **reusable foundation already exists** across several requested systems:
- **Staff morale, personalities, pay-rise requests, and resignations** are already deeply built in `docs/staff_system.js` (8 personalities, 5 morale tiers, 240 contextual lines, `buildPayRequest`, `resolvePayRequest`, `processDailyStaffUpdate`).
- **Waiting areas** (3 tiers, comfort score, proximity synergies, FIFO stepping, 2D/3D umbrellas & pergolas) already exist across all 8 attractions (`docs/game.js`, `docs/render3d.js`, `docs/render.js`).
- **30-day monthly park summaries** (`generateMonthlyGuestSummary`) and `monthlySummaryHistory` are already generated and persisted, though `monthlySummaryHistory` has no UI viewer yet and notifications force-pause instead of supporting **Open / Review Later**.
- **Persistent guest rosters** (`park.guestProfiles`, up to 240 profiles) and **toon-shaded 3D characters with espresso ink outlines** (`docs/three_characters.js`) are already in place and can be extended rather than rewritten.
- **iPhone Duo PWA landscape orientation failures** trace to **three concrete code/CSS bugs** in `docs/index.html`, `docs/styles.css`, and `docs/game.js` that force the portrait rotate blocker even when the viewport is landscape.

Conversely, several requested systems are **Confirmed missing** and will require careful schema design and performance budgeting: **entrance gate rotation / 2-tile width**, **120-day staff summaries & Barkedore Reports hub**, **queue patience / abandonment / weather mechanics**, **guest/dog memories, friendships & social preferences**, **dog trainer area coverage & dog conflict simulation**, **attraction ageing & refurbishment**, and **Barks rating UI conversion**.

---

## 2. Existing Functionality (by Audit Area)

### 1. Entrance Gate
- **Confirmed existing**: Single-tile gate stored as `park.entranceTile = { x, y }` (default `{ x: 17, y: 23 }`, `docs/game.js:1246`), persisted in `docs/save_system.js:1106-1109`.
- **Confirmed existing**: Gate relocation via `relocate` tool (`movingGate: true`, `docs/game.js:3409-3415, 3973-3979`), validated against `ParkNav.isBoundaryEdgeTile(park, tx, ty)` (`docs/nav.js:233-237`), which checks whether a tile is owned and has at least one orthogonal unowned neighbor.
- **Confirmed existing**: Gate inspector shows coordinates and admission fee controls (`docs/game.js:5515-5535`).

### 2. Barkedore Reporting
- **Confirmed existing**: In-game day tracking (`state.dayNumber`, `state.dayProgress`, `ENFORCEMENT.DAY_DURATION_SECONDS = 150`, `ENFORCEMENT.DAYS_PER_MONTH = 30`, `docs/game.js:434, 467, 2153-2172, 3227-3229`).
- **Confirmed existing**: Automatic 30-day park summary generated in `onNewDay` (`docs/game.js:3345-3354`) via `generateMonthlyGuestSummary` (`docs/game.js:3156-3225`), producing `monthNumber`, `startDay`, `endDay`, `overallSentiment`, `sentimentScore`, `averageRating`, `totalGuestsServed`, `totalRevenue`, `netProfit`, `topPraise`, `recurringComplaints`, and `focusRecommendation`.
- **Confirmed existing**: Persistence of `park.pendingMonthlySummary` and `park.monthlySummaryHistory` (capped at 12 in `docs/game.js:468, 3350`, sanitized up to 60 in `docs/save_system.js:1161-1164`), plus 30-day `park.history`, `park.payrollLog`, and 48-entry `park.staffFeedbackLog`.
- **Confirmed existing**: Barkedore post-tutorial floating assistant FAB + topic panel (`docs/barkedore.js:284-384, 587-642`) with `ASSISTANT_TOPICS` and live `buildLiveParkPulseTip`. *(Note existing bug: `docs/barkedore.js:367` reads `park.poops` instead of `park.litter`, and line `355` checks `def.isConcession || def.isRide || def.needsStaff` instead of `def.requiresAttendant`.)*

### 3. Visual Consistency (Dogs, Guests, Staff vs Barkedore)
- **Confirmed existing**: `docs/three_characters.js` already shares `B.CelShading.applyToonShader` (`187-196`) with a 4-band RGB `toonGradient` (`140-176`) and warm dark-espresso inverted-hull `inkOutlineMat` (`261, 799-807`) applied to major human (`1587, 1628-1736`) and dog (`1948, 1956, 1972-2135`) meshes.
- **Confirmed existing**: Procedural `CanvasTexture` pipelines for human shirts/uniforms (`337-420`), 512×256 mood-reactive faces (`happy`/`neutral`/`upset`, `423-620, 1580-1584, 1760-1764`), and 256×256 mottled/dorsal-ventral dog coats (`623-690`), plus breed-proportioned dog rigs (`classifyDogBreed`, `1895-1918`) with catchlight eyes (`2110-2125`), wet nose shine (`2100-2107`), and cobalt collar + gold tag (`2042-2055`).

### 4. iPhone Duo PWA Orientation
- **Confirmed existing**: Dual-layer orientation detection exists in the inline boot script (`docs/index.html:72-160`, mirrored in root `index.html`) and runtime viewport manager (`docs/game.js:8280-8560`), including a `sameHeightUnfold` heuristic for foldable / dual-screen devices and regression coverage in `scripts/verify_iphone_duo_splash.mjs` and `scripts/verify_mandatory_landscape_pause.mjs`.
- **Confirmed existing**: `docs/manifest.webmanifest` declares `"orientation": "landscape"` and `"display": "standalone"`.

### 5. Queue Satisfaction & Waiting Areas
- **Confirmed existing**: Built-in `waitingArea` specs on all 8 attractions (`docs/game.js:79-86`), 3 upgradeable tiers (`waitingTier` 1–3 via `upgradeWaitingArea`, `docs/game.js:192-367`), and structure inspector card showing queue occupancy, comfort %, linked perks, and upgrade button (`docs/game.js:5562-5578`).
- **Confirmed existing**: `evaluateWaitingArea` computes `queueCapacity`, `comfort` (0–100), `appealBonusPct`, and proximity synergies (benches, water bowls, waste stations, paved paths, fences).
- **Confirmed existing**: Strict FIFO single-file stepping (`advanceStructureQueues`, `docs/game.js:2650-2750`), passive comfort happiness regen & water-synergy thirst relief while queuing (`2709-2716`), and waiting-area presentation bonus in park rating (`2476-2483`, capped at `+0.35`).
- **Confirmed existing**: Visual T2 shade umbrellas and T3 timber pergolas/awnings already render in 3D (`docs/render3d.js:3341-3398`) and 2D (`docs/render.js:259-310`).
- **Confirmed existing**: 5 weather states (`SUNNY`, `CLOUDY`, `BREEZY`, `RAINY`, `HEATWAVE`) cycle daily (`docs/game.js:135-140, 3339-3341`) and render visually in `docs/render3d.js:4379-4525`, and impact staff morale (`docs/staff_system.js:701`).

### 6. Guest Personalities, Memories & Relationships
- **Confirmed existing**: Persistent `park.guestProfiles` roster (`ENFORCEMENT.DEFAULT_ROSTER_SIZE = 24`, `MAX_ROSTER_SIZE = 240`, `docs/game.js:474-475, 919-979`), persisted in `docs/save_system.js:655-686, 997-999` (hard cap 300). Stores identity, appearance, `ownerPersona` (5 economic/appeal personas: `VIP_PAMPERER`, `COFFEE_CONNOISSEUR`, `AGILITY_ENTHUSIAST`, `WEEKEND_EXPLORER`, `BUDGET_NEIGHBOR`, `docs/game.js:476-482`), `scoopDiligence`, and fine/ban history.
- **Confirmed existing**: Active visitors (`park.visitors`, up to `CROWD_HARD_MAX_CAP = 120`, `docs/game.js:530`) store `fun`, `energy`, `happiness`, `dogFun`, `thirst`, `dogBladder`, `wallet`, `activity`, and `profileId` (`docs/save_system.js:522-584`).
- **Confirmed existing**: Visitor Inspector card (`docs/game.js:5679-5704`) and Visiting Dogs & Owners modal (`docs/game.js:6523-6640`).

### 7. Dog Trainer Coverage
- **Confirmed existing**: `CATALOG.STAFF_ROLES.TRAINER` (`docs/game.js:109`) already exists as one of the 4 staff roles (`SCOOPER`, `CLEANER`, `ATTENDANT`, `TRAINER`).
- **Confirmed existing**: In `simulateTick` (`docs/game.js:2371-2380`), each Trainer passively radiates a `7.5`-tile radius aura adding `dogFun` (`(1.6 + level * 0.35) * effMult * simDt`) and `happiness` (`funGain * 0.45`) to nearby visitors, while patrolling random reachable tiles (`2450-2457`).
- **Confirmed existing**: Flat park-rating bonus (`trainers * 0.25`, `docs/game.js:2474, 2491`) and Trainer morale workload check in `docs/staff_system.js:665-684`.

### 8. Barks Rating Conversion
- **Confirmed existing**: Unified 0.5–5.0 numeric rating (`park.rating`) computed in `docs/game.js:2472-2495`, crowd milestones (`CROWD_MILESTONES` at 2.0, 3.0, 4.0, 5.0 in `docs/game.js:522-527`), item/path/fence unlock gates (`minStars` in `CATALOG`, `docs/game.js:3908, 5160-5270`), park unlock gates (`unlockStars`, `docs/game.js:5226, 5476`), and per-post review ratings (`post.stars` 1–5 in `docs/game.js:1958, 6462-6479`).

### 9. Guest Feedback & Appeals
- **Confirmed existing**: `postRichSocialReview` (`docs/game.js:1951-1973`) creates BarkFeed posts (`author`, `handle`, `breed`, `text`, `stars`, `sentiment`, `topic`, `hashtags`, `hint`, `likes`, `photoData`) triggered by admission value (`1884-1895`) and structure visits (`2583-2622`), displayed in the BarkFeed modal (`6420-6522`).
- **Confirmed existing**: Banned-guest appeal lifecycle (`createReentryAppeal`, `tickBannedAppeals`, `resolveAppealOffer`, `declineAppeal`, `pardonBannedGuest`, `docs/game.js:1096-1239`) with 6 static `ENFORCEMENT.APPEAL_MESSAGES` templates (`483-490`) substituting `{dog}` and fee acceptance math scaled by `ownerPersona` and `park.rating`.

### 10. Staff Wages & Morale
- **Confirmed existing**: Full morale & pay-request engine in `docs/staff_system.js`:
  - 5 `MORALE_TIERS` (`80+`, `60-79`, `40-59`, `20-39`, `<20`).
  - 8 `PERSONALITIES` (`CHEERFUL`, `HARDWORKING`, `RESERVED`, `AMBITIOUS`, `EASILY_FRUSTRATED`, `OPTIMISTIC`, `PRACTICAL`, `SOCIABLE`) with `negScale`, `posScale`, `wageSensitivity`, `toneTags`.
  - `evaluateEmployeeMoraleFactors` factoring wage ratio, role workload, litter, broken rides, weather (`RAINY`/`HEATWAVE`), and tenure.
  - `processDailyStaffUpdate` (`775-979`) handling daily morale shifts, resignation warnings (`morale < 20` for 2 days), resignations (2 days after warning), and unhappy-morale pay requests (`lowMoraleDays >= 2 && nextMorale < 58`, 4–5 day cooldown).
  - `resolvePayRequest` (`981-1075`) granting `+12..22` morale on accept and a `-7 * negScale` dip (floored at 10, never instant quit) on decline.
- **Confirmed existing**: Wage/leveling formulas in `docs/game.js:406-417, 2907-2944` (`staffMarketWage = def.wage + (lvl - 1) * 10`, `staffMinWage = 0.6x`, `staffMaxWage = 1.6x`, `staffEfficiencyMultiplier` 0.62–1.30x) and manual paid training (`insp-train`, `5765-5776`, levels 1–5).

### 11. Attraction Maintenance & Ageing
- **Confirmed existing**: Per-use condition wear (`s.condition = Math.max(0, s.condition - (1.8 / s.tier))`, `docs/game.js:2513`) with breakdown when `condition <= 0` (`isBroken = true`).
- **Confirmed existing**: Flat daily upkeep (`def.upkeep` in `onNewDay`, `docs/game.js:3242-3246`), Park Ranger automatic repair to 100% (`docs/game.js:2427-2447`), manual Emergency Repair (`emergencyRepairCost = 15 + tier * 12`, `docs/game.js:382-385, 5621-5639`), and tier upgrades (T1–T5) restoring condition to 100% (`5640-5654`).

### 12. Economic Progression
- **Confirmed existing**: Full cashflow pipeline across admission fees (`spawnVisitor`, `docs/game.js:1870-1905`), paid ride/concession visits (`enterStructureNow`, `2516-2545`), litter/ban fines (`2233-2236, 1184-1186`), quarter-day payroll installments (`2154-2168, 3230-3241`), daily structure upkeep (`3242-3246`), build/upgrade/land costs (`nextPlotCost`, `397-404`), and 30-day ledger history (`3250-3288`).

---

## 3. Missing or Incomplete Functionality (with Status Labels)

| Area | Finding | Status | Code Evidence |
| :--- | :--- | :--- | :--- |
| **1. Entrance Gate** | Auto-rotation / facing by boundary side (N/S/E/W) | **Confirmed missing** | `ensureMoveSession`/`applyMovePreview` hardcode `rotation: 0` (`docs/game.js:3431, 3474`); `addEntranceGate3D` (`docs/render3d.js:3441-3470`) and `drawEntranceGate` (`docs/render.js:229-255`) hardcode East–West horizontal arches facing South. |
| **1. Entrance Gate** | Two-tile-wide gate footprint, placement rules & multi-tile pathing | **Confirmed missing** | `park.entranceTile` is a single `{ x, y }` object (`docs/game.js:1246`, `docs/save_system.js:1106`); `isBoundaryEdgeTile` checks 1 tile only (`docs/nav.js:233`). |
| **2. Barkedore Reports** | 30-day park summary generation & persistence | **Confirmed existing** | `generateMonthlyGuestSummary` (`docs/game.js:3156`), `onNewDay` (`3345-3354`), `save_system.js:1161-1164`. |
| **2. Barkedore Reports** | 120-day staff summary generation & history | **Confirmed missing** | No 120-day cadence, no staff summary builder, no `staffSummaryHistory` field in `game.js` or `save_system.js`. |
| **2. Barkedore Reports** | Non-blocking **Open / Review Later** notification flow & unread report queue | **Confirmed missing** | `onNewDay` force-pauses via `pauseForDecisionModal('monthlySummary')` (`docs/game.js:3351-3354`); closing clears `pendingMonthlySummary` (`7537-7543`) with no deferred unread state. |
| **2. Barkedore Reports** | Dedicated **Barkedore Reports** UI section to browse past & deferred reports | **Confirmed missing** | `monthlySummaryHistory` is populated and saved, but zero UI renders it anywhere in `docs/game.js` or `docs/barkedore.js`. |
| **2. Barkedore Reports** | Barkedore pulse tip data mismatches | **Partially implemented** | `docs/barkedore.js:367` reads `park.poops` (actual field: `park.litter`); line `355` checks `def.isConcession \|\| def.isRide \|\| def.needsStaff` (actual field: `def.requiresAttendant`). |
| **3. Visual Consistency** | Match Barkedore's clean cel-shaded storybook clarity across dogs, guests & staff *(without replacing models/animations)* | **Partially implemented** | Shared toon shader & outlines already exist (`docs/three_characters.js:140-261, 799-807`), but `getDogCoatTexture` (`671-682`) paints 2,000 thin noisy fur strokes (`lineWidth 0.9–1.7`) that muddy cel bands compared to Barkedore's clean high-contrast golden cel planes; staff uniform palettes/trim contrast can be harmonized via existing procedural canvas textures & toon ramp tuning without altering geometry or animations. |
| **4. iPhone Duo PWA** | Landscape launch / unfold orientation detection without false rotate prompt | **Partially implemented** *(bugged)* | Three confirmed root causes: (1) `@media (max-aspect-ratio: 1/1) { .portrait-rotate-overlay { display: flex !important; } }` in `docs/index.html:62-64` and `docs/styles.css:908-912` overrides `.hidden` whenever WebKit reports stale portrait/square layout dimensions; (2) `isPortraitViewport` (`docs/game.js:8395-8406`) checks `matchMedia('(max-aspect-ratio: 1/1)')` even after `w > h` is resolved; (3) `winPortrait !== vvPortrait` (`docs/index.html:93-95`, `docs/game.js:8370-8372`) falls back to stale `winW/winH` instead of live landscape `visualViewport`. |
| **5. Queue Satisfaction** | Queue wait-time tracking, patience decay, queue abandonment & queue complaints | **Confirmed missing** | Queued visitors sit indefinitely in `QUEUING` (`docs/game.js:2265-2268, 2650-2750`) with no `queueWaitSec`, no patience decay, no abandonment, no queue-specific BarkFeed complaints, and no rating penalty for chronic long waits. |
| **5. Queue Satisfaction** | Weather gameplay effects on guests & queued visitors + T2/T3 shelter protection | **Confirmed missing** | `park.weather` (`RAINY`/`HEATWAVE`) has zero effect on visitor thirst, fun, happiness, or queues (`docs/game.js:2188-2327`), even though T2 umbrellas & T3 pergolas already exist visually in `docs/render3d.js:3341-3398`. |
| **5. Queue Satisfaction** | Attraction wait-time / abandonment / satisfaction telemetry stats | **Confirmed missing** | Structures only store `usesToday`, `revToday`, `totalUses`, `totalRevenue` (`docs/game.js:3942-3945`). |
| **6. Guest Personalities & Memories** | Persistent guest personalities, dynamic mood/tone & queue patience traits | **Partially implemented** | `ownerPersona` (`docs/game.js:476-482`) only adjusts appeal/spending tolerance; no mood/patience/behavioral personality traits exist on `guestProfiles`. |
| **6. Guest Personalities & Memories** | Visit memories, attraction likes/dislikes, staff memories, dog recognition & dog friendships | **Confirmed missing** | None exist in `guestProfiles`, `visitors`, or `save_system.js`. |
| **6. Guest Personalities & Memories** | Dog social preferences (`sociable`, `selective`, `independent`, `shy`, `playful`) | **Confirmed missing** | Only `breed`, `dogSize`, `coatIdx`, `perkedEars` exist (`docs/save_system.js:666-675`). |
| **6. Guest Personalities & Memories** | Word of Mouth (future interest only — not pre-arrival expectations/satisfaction) & visible loyalty levels | **Confirmed missing** | No visit counter, loyalty tier, or word-of-mouth spawn/interest modifier exists. |
| **6. Guest Personalities & Memories** | Expanded Guest & Dog Info panels | **Partially implemented** | Inspector (`docs/game.js:5679-5704`) only shows Activity, 7d Fines, Fun, and Hydration — no personality, loyalty, memories, social preference, or dog friends. |
| **7. Dog Trainer Coverage** | Area-based Trainer coverage, dog density monitoring, dog conflicts/incidents, warnings & map overlays | **Confirmed missing** | Trainers only emit a 7.5-tile fun/happiness aura (`docs/game.js:2371-2380`) and flat `trainers * 0.25` rating (`2474`). Zero dog conflict/tension simulation, zero coverage-zone assignment/heatmap overlay, and zero under-supervision warnings. |
| **8. Barks Rating Conversion** | Player-facing **Stars / ★** converted to **Barks** across HUD, menus, summaries, BarkFeed, Barkedore & lock tags | **Confirmed missing** | All UI strings still use `★`, `Star Rating`, `#5StarPark`, and `chip-star` across `docs/index.html`, `index.html`, `docs/game.js`, `docs/barkedore.js`, and `docs/styles.css`. |
| **9. Guest Feedback & Appeals** | Personality/mood/memory-influenced feedback & appeal variety *(without changing satisfaction math)* | **Partially implemented** | `postRichSocialReview` (`docs/game.js:1951-1973`) uses fixed per-trigger strings; `ENFORCEMENT.APPEAL_MESSAGES` (`483-490`) has only 6 static templates with no personality/memory phrasing or anti-repetition tracking. |
| **10. Staff Wages & Morale** | Periodic & performance-based pay-rise requests, XP tracking, higher skill/tier wage curves, gradual decline & loyalty bonus | **Partially implemented** | `docs/staff_system.js` already has unhappy-morale pay requests, gradual decline on refusal (`-7 * negScale`), and resignation warnings, **but** lacks: (a) staff XP / performance tracking, (b) periodic tenure or high-performance pay-rise triggers (currently gated strictly behind `lowMoraleDays >= 2 && morale < 58`, `894-898`), (c) loyalty bonus state on fair raises, and (d) steeper skill/tier market wage scaling (`staffMarketWage` is flat `+$10/lvl`, `docs/game.js:2910`). |
| **11. Attraction Maintenance & Ageing** | Attraction age tracking (`builtDay`), age+complexity maintenance scaling & refurbishment | **Confirmed missing** | Structures have no `builtDay`, `lastRefurbishedDay`, or complexity multiplier (`docs/game.js:3930-3946`, `docs/save_system.js:955-971`). Daily upkeep is flat `def.upkeep` (`3242-3246`), and wear (`1.8 / s.tier`, `2513`) actually *decreases* at higher tiers with zero ageing effect or refurbishment action. |
| **12. Economic Progression** | Diagnosis of late-game excess profitability & balancing levers *(analysis only — no numerical edits)* | **Confirmed existing** *(imbalance identified)* | Complete cashflow math audited below in Section 5 & Section 9; clear structural causes of runaway profit identified. |

---

## 4. Relevant Files and Functions

### Core Simulation & UI
- `docs/game.js`:
  - Catalog, waiting areas, staff roles, weather: `CATALOG` (`60-150`)
  - Waiting area evaluation & upgrades: `evaluateWaitingArea`, `upgradeWaitingArea` (`192-367`)
  - Costs, economy constants & personas: `emergencyRepairCost` (`382`), `nextPlotCost` (`397`), `staffUpgradeCost` (`406`), `ENFORCEMENT` (`433-491`), `CROWD_SIZE_PRESETS` / `CROWD_MILESTONES` / `computeParkGuestCapacity` (`515-657`)
  - Fair pricing & tier pricing: `fairAdmissionFee` (`659`), `evaluateAdmissionFeedback` (`668`), `calculateTierPrice` (`721`), `evaluateStructurePriceValue` (`832`)
  - Guest profiles & appeals: `createRandomGuestProfile` (`919`), `selectEligibleProfile` (`960`), `createReentryAppeal` (`1096`), `tickBannedAppeals` (`1109`), `resolveAppealOffer` (`1159`)
  - Spawning, reviews & goals: `spawnVisitor` (`1870`), `postRichSocialReview` (`1951`), `pickVisitorGoal` (`1975`)
  - Tick loop (visitors, queues, staff/trainer, ranger repairs): `simulateTick` (`2137-2466`), rating calculation (`2472-2495`), `enterStructureNow` (`2505-2645`), `advanceStructureQueues` (`2650-2750`)
  - Staff wage & efficiency math: `staffMarketWage`–`staffEfficiencyMultiplier` (`2907-2944`)
  - Monthly summaries & daily rollover: `generateMonthlyGuestSummary` (`3156-3225`), `onNewDay` (`3227-3365`)
  - Gate/structure move & placement: `ensureMoveSession` / `applyMovePreview` (`3407-3545`), structure creation (`3910-3970`)
  - HUD & Inspectors: `updateHud` (`4120-4150`), `renderInspector` (`5500-5800`), BarkFeed & Visitors modals (`6410-6650`), Monthly Summary modal (`7466-7543`)
  - Viewport & orientation detection: `measure` / `isPortraitViewport` / `updateOrientationLock` (`8280-8560`)

### Supporting Modules
- `docs/nav.js`: `isBoundaryEdgeTile` (`233-237`), `buildNavCache`, `findPath`, `getWaitingAreaLayout`, `structureCapacity`.
- `docs/barkedore.js`: `ASSISTANT_TOPICS` (`284-333`), `buildLiveParkPulseTip` (`335-384`), `createController` (`387-888`).
- `docs/staff_system.js`: `MORALE_TIERS`, `PERSONALITIES`, `DIALOGUE_LIBRARY`, `computeParkSnapshot`, `evaluateEmployeeMoraleFactors` (`520-774`), `processDailyStaffUpdate` (`775-979`), `resolvePayRequest` (`981-1075`).
- `docs/three_characters.js`: `toonGradient` (`140-176`), `enhanceCharToonMat` (`187-196`), `inkOutlineMat` (`261`), `getTorsoTexture` (`337-420`), `getFaceTexture` (`423-620`), `getDogCoatTexture` (`623-690`), `addToonOutline` (`799-807`), `createHumanRig` (`1580-1841`), `createDogRig` (`1920-2200`).
- `docs/render3d.js`: waiting-area 3D umbrellas/pergolas (`3243-3398`), static cache key (`3435-3438`), `addEntranceGate3D` (`3441-3470`), weather visuals (`4379-4525`).
- `docs/render.js`: `drawEntranceGate` (`229-255`), 2D waiting areas (`259-310`).
- `docs/save_system.js`: `SCHEMA_VERSION = 2` (`6`), `MAX_IMPORT_BYTES = 12 MB` (`10`), `sanitizeVisitor` (`522-584`), `sanitizeStaff` (`586-653`), `sanitizeGuestProfile` (`655-686`), `sanitizeAppeal` (`688-699`), `sanitizePark` (`935-1179`), `sanitizeGameState` (`1185-1280`).
- `docs/index.html`, `index.html`, `docs/styles.css` (`879-975`), `docs/manifest.webmanifest`, `manifest.webmanifest`, `docs/sw.js`, `sw.js`: orientation lock CSS/JS, HUD rating chip (`#hud-rating`), PWA/offline asset sync.
- `app/build.gradle.kts` (`56-60`): Android WebView bundles `docs/` directly as its assets directory.

---

## 5. Dependencies & Economic Progression Analysis

### Cross-System Dependencies
1. **Asset & Platform Synchronization**:
   - Android bundles `docs/` directly (`app/build.gradle.kts:58`).
   - Root `index.html`, `manifest.webmanifest`, and `sw.js` must stay synchronized with `docs/` for PWA/GitHub Pages parity, and any new JS/CSS/icon files added under `docs/` must be registered in `docs/sw.js` (verified by `scripts/verify_sw_offline_assets.mjs`).
2. **Feature Dependency Graph**:
   - **Area 2 (Barkedore Reports)** depends on **Area 10 (Staff System)** metrics for the 120-day staff summary, and on **Area 8 (Barks)** for report rating labels.
   - **Area 6 (Guest Personalities/Memories/Dog Social)** feeds **Area 5 (Queue Patience)**, **Area 7 (Dog Trainer Conflicts — e.g. shy/selective vs playful dog tension)**, and **Area 9 (Feedback & Appeal Tone)**, while keeping spending math strictly decoupled.
   - **Area 5 (Queue Satisfaction & Weather)** feeds **Area 2 (30-day park summary complaints)** and **Area 9 (Queue/Weather BarkFeed posts)**.
   - **Area 11 (Attraction Maintenance & Ageing)** and **Area 10 (Staff Wages)** are primary late-game cost sinks that directly interact with **Area 12 (Economic Progression)**.
   - **Area 1 (2-tile Entrance Gate)** touches `docs/nav.js`, `docs/game.js`, `docs/render.js`, `docs/render3d.js`, and `docs/save_system.js` simultaneously.

### Area 12 — Economic Progression Diagnosis (Why Late-Game Profit Becomes Excessive)
Inspecting `docs/game.js` reveals **six compounding structural drivers** that cause cashflow to skyrocket after 2–3 in-game months (60–90 days):
1. **Guest Capacity & Spawn Rate Scale Strongly with Rating & Structures**: `computeParkGuestCapacity` (`570-603`) grows from ~18 guests early game up to `120` guests (`CROWD_HARD_MAX_CAP`) as rating, plots, and operational structures rise, while spawn rate scales additively with `rating`, `structures.length`, and `headroom` (`2175-2180`).
2. **Admission Fair Fee Scales Linearly with Both Rating and Attraction Count**: `fairAdmissionFee` (`659-666`) is `4 + rating * 4.2 + workingAttractionCount * 1.4` (multiplied by park tolerance), allowing late-game admission fees of `$40–$60+` per entering visitor on top of ride/shop revenue.
3. **Ride/Concession Fair Prices Scale Strongly with Tiers (Up to 5x) While Upkeep Stays Flat**: Upgrading a paid ride/shop to Tier 5 scales fair price by `1 + 4 * 0.42 = 2.68x` (`evaluateStructurePriceValue`, `850`) or up to `5x` via proportional reference pricing (`calculateTierPrice`, `732`), whereas `def.upkeep` in `onNewDay` (`3242-3246`) is a **flat Tier-1 constant** regardless of tier, age, or usage volume!
4. **Wear *Decreases* at Higher Tiers**: `s.condition - (1.8 / s.tier)` (`2513`) makes Tier 5 attractions wear down **5x slower** than Tier 1, and Park Rangers repair them for **$0 cash** (`2434`), eliminating repair expense entirely once a Ranger is hired.
5. **Staff Wages Grow Slowly and Cap Early**: `staffMarketWage` (`2910`) only adds `+$10/day` per level (max level 5 = `+$40/day`), and a small team of 6–10 staff handles a 120-guest park at ~$400–$700/day while revenue easily exceeds thousands per day.
6. **Zero Recurring Land/Expansion Upkeep & Capped One-Time Sinks**: Land plots (`nextPlotCost`, `397-404`, max 9 plots) and structure upgrades (max T5) are purely one-time capital outlays; once built, recurring expenses flatten while income compounds.

**Balancing Levers Identified (Analysis Only — No Numerical Changes Recommended Now)**:
- **Lever A (Area 11)**: Complexity-, tier-, and age-scaled daily maintenance + periodic refurbishment cost (replaces flat `def.upkeep` + zero-cost infinite Ranger restoration).
- **Lever B (Area 10)**: Higher wage expectations for skilled/high-level/veteran staff and periodic/performance pay-rise requests.
- **Lever C (Area 7)**: Area-based Dog Trainer staffing needs as park footprint and dog density scale across multiple plots.
- **Lever D (Area 5)**: Queue abandonment / lost throughput and waiting-area upgrade investment when attractions bottleneck at high crowd caps.
- **Lever E (Optional Future Economy Pass)**: Diminishing returns in `fairAdmissionFee` beyond N attractions, per-plot municipal/grounds upkeep, or Ranger parts cost per repair — kept **strictly separate** from feature stages until telemetry from Levers A–D is measured.

---

## 6. Save Compatibility

Current persistence uses `FORMAT_ID = 'barkitect-tycoon-save'`, `SCHEMA_VERSION = 2`, `MAX_SUPPORTED_SCHEMA_VERSION = 2` (`docs/save_system.js:5-7`), with a 12 MB import ceiling (`MAX_IMPORT_BYTES`, `10`), `localStorage` primary + backup keys (`39-40`, ~5 MB browser quota), and Android Auto Backup / SAF export compatibility.

### Migration & Backward-Compatibility Risks by Feature
1. **Entrance Gate (Area 1)**:
   - *Risk*: Existing saves store single-tile `entranceTile: { x, y }`. Expanding to 2 tiles could collide with adjacent paths/fences/structures in existing parks.
   - *Safe Migration*: Keep `entranceTile` (anchor tile) intact; add optional `entranceFacing` (`'N'|'S'|'E'|'W'`, inferred automatically from boundary edge if absent) and `entranceWidth` (`1` or `2`). For legacy saves, default to `entranceWidth: 1` (or auto-expand to `2` only if the adjacent boundary tile is completely unoccupied and fence-free; never delete player-placed objects on load).
2. **Barkedore Reports (Area 2)**:
   - *Risk*: Existing saves have `monthlySummaryHistory` and `pendingMonthlySummary` without unread flags or staff summaries.
   - *Safe Migration*: Add optional `park.reports` / `park.staffSummaryHistory` / `park.unreadReportIds` with clean empty-array defaults in `sanitizePark`. Preserve `pendingMonthlySummary` & `monthlySummaryHistory` migration so existing history appears in the new Reports section.
3. **Guest Personalities, Memories & Relationships (Area 6)**:
   - *Risk*: **Highest save-bloat risk.** `guestProfiles` allows up to 240–300 entries per park × 3 parks = up to 900 profiles! Unbounded visit logs or all-pairs dog friendship matrices (`N²`) would quickly breach `localStorage` (~5 MB) and slow JSON serialization on every autosave (`saveState`).
   - *Safe Migration*: Add compact, strictly bounded fields to `sanitizeGuestProfile` (e.g., `personalityId`, `dogSocialPref`, `visitCount`, `loyaltyLevel`, `wordOfMouthScore`, `favoriteTypes` ≤ 3, `dislikedTypes` ≤ 2, `recentMemories` ≤ 5 compact tuples/codes, `dogFriends` ≤ 6 `{ profileId, affinity }` refs, `staffMemories` ≤ 3). Deterministically seed missing personality/social preference from `profileId` hash on legacy load.
4. **Attraction Ageing (Area 11)**:
   - *Risk*: Existing structures lack `builtDay` / `lastRefurbishedDay`.
   - *Safe Migration*: Default `builtDay` to `Math.max(1, state.dayNumber)` (or `1` only if desired; defaulting to current `dayNumber` avoids sudden unfair maintenance spikes on day-100 legacy saves!) and `lastRefurbishedDay: null` in `sanitizePark` (`docs/save_system.js:955-971`).
5. **Staff XP / Loyalty / Raise History (Area 10)**:
   - *Safe Migration*: Optional numeric fields (`xp`, `loyaltyBonusDays`, `lastPeriodicRaiseDay`, `performanceScore`) defaulting to `0` in `sanitizeStaff` (`docs/save_system.js:608-652`).
6. **Waiting Area Stats & Queue Timers (Area 5)**:
   - *Safe Migration*: Optional `queueWaitSec`, `queuePatience` on `sanitizeVisitor` (default `0` / `100`), and optional `avgWaitSec`, `abandonmentsToday`, `totalAbandonments` on structures.
7. **Barks Rating Conversion (Area 8)**:
   - **Zero schema risk** if internal property names (`park.rating`, `post.stars`, `minStars`, `unlockStars`) remain unchanged and only player-facing display strings/icons change.

---

## 7. Performance Risks

1. **Guest Memories & Dog Relationships in Mega-Parks (Area 6 — HIGH RISK)**:
   - With `CROWD_HARD_MAX_CAP = 120` active visitors (`docs/game.js:530`), naive per-tick `O(N²)` dog-to-dog proximity & friendship checks (`120 × 120 = 14,400` pairs at 60 FPS) would tank mobile WebView frame pacing.
   - *Mitigation*: Run dog social/recognition checks on a throttled cadence (e.g., every 1.0–2.0s sim-time, or staggered 10 visitors/tick like `activeTickPathBudget` at `docs/game.js:2186`) using a lightweight spatial grid bucket (`tileKey` / 3×3-tile cell map, `O(N)`). Cap persisted memory/friend arrays per profile to keep `JSON.stringify` under a few milliseconds during autosave.
2. **Dog Trainer Coverage & Conflict Checks (Area 7 — MEDIUM RISK)**:
   - Currently `simulateTick` loops `staff × visitors` every tick for Trainers (`docs/game.js:2371-2380`). Adding pairwise dog conflict scanning + live coverage heatmap rendering in 3D every frame could cause GC churn and draw-call spikes.
   - *Mitigation*: Reuse the same throttled spatial grid for dog density & conflict probability; render the Trainer coverage overlay only when toggled on (or when selecting/hiring a Trainer) using pooled/cached ground meshes rather than rebuilding static geometry every frame (`docs/render3d.js:3435-3438`).
3. **3D Character Visual Harmonization (Area 3 — MEDIUM RISK)**:
   - Adding extra outline meshes or per-dog dynamic textures multiplies WebGL draw calls and GPU memory (`120` dogs + `120` owners + staff = `250+` rigs).
   - *Mitigation*: Modify **only** shared cached procedural textures (`getDogCoatTexture`, `getTorsoTexture`, `getFaceTexture`), shared `toonGradient` bands, and material color contrast in `docs/three_characters.js` — zero extra meshes or draw calls.
4. **Queue & Weather Tick Overhead (Area 5 — LOW RISK)**:
   - `evaluateWaitingArea` is currently called inside `advanceStructureQueues` and arrival checks. Caching waiting-area evaluation per structure (invalidated only on `rebuildNav()` / waiting-tier upgrade) avoids redundant tile-proximity loops for 120 guests.
5. **Autosave Serialization Stutter**:
   - Enriching 240–300 `guestProfiles` plus historical 30-day & 120-day reports increases `localStorage.setItem` payload size. Measure serialized byte size in tests (`< 1.5 MB` worst-case across 3 mega-parks without photos) so autosave remains non-janky and well below browser `localStorage` and Android 12 MB limits.

---

## 8. Testing Requirements

The repository already has 20 Node-based automated verification scripts under `scripts/` (`verify_waiting_areas.mjs`, `verify_barkedore_companion.mjs`, `verify_staff_qa_audit.mjs`, `verify_save_qa_audit.mjs`, `verify_economy_qa_audit.mjs`, `verify_iphone_duo_splash.mjs`, `verify_mandatory_landscape_pause.mjs`, `verify_mega_park_crowds.mjs`, `verify_construction_qa_audit.mjs`, `verify_sw_offline_assets.mjs`, etc.) plus Android Robolectric unit tests.

### Required Automated & Regression Tests by Stage
1. **Orientation Regression (`scripts/verify_iphone_duo_splash.mjs`, `verify_mandatory_landscape_pause.mjs`)**:
   - Simulate iOS standalone PWA cold launch in landscape with stale portrait `window.innerWidth/innerHeight` + landscape `visualViewport`, stale `matchMedia('(max-aspect-ratio: 1/1)')`, and portrait→landscape rotation transitions. Verify `.portrait-rotate-overlay` is NOT forced visible when true landscape is active, while real portrait still pauses simulation and shows the overlay.
2. **Barks Rating UI Regression**:
   - Assert zero player-facing `Star Rating` / `★` regressions across HUD, BarkFeed, build cards, park switcher, Barkedore tips, and monthly summaries, while confirming all 5 rating levels, unlock thresholds (`minStars`, `unlockStars`, `CROWD_MILESTONES`), and `park.rating` numeric math remain bit-for-bit identical.
3. **Entrance Gate Geometry & Navigation Tests**:
   - Test gate auto-orientation on all 4 boundary sides (N, S, E, W), 2-tile-wide placement validation (rejecting corners, overlaps, fences), multi-tile pathfinding reachability from both gate tiles, and 1-tile legacy save migration without deleting adjacent objects.
4. **Barkedore Reporting Tests**:
   - Verify 30-day park summary & 120-day staff summary triggers, non-blocking toast with **Open / Review Later**, unread badge persistence across save/reload, dedicated Barkedore Reports viewer, and fixed `park.litter` / `def.requiresAttendant` pulse tips.
5. **Queue Satisfaction & Weather Tests**:
   - Verify wait-time accumulation, patience decay, queue abandonment (with clean state reset & re-goal), `RAINY`/`HEATWAVE` penalties on unshielded queues vs T2 partial / T3 full shelter mitigation, queue complaints & rating impact, and persistence.
6. **Guest Personalities, Memories, Relationships & Spending Invariance Tests**:
   - **Critical invariant test**: Snapshot admission, ride, and concession spending calculations before and after adding personalities/memories/word-of-mouth and verify **0% change in spending amounts** and **0% change in pre-arrival expectations/satisfaction from Word of Mouth**.
   - Verify memory/friend array caps, deterministic legacy profile migration, save payload size ceiling at 240 profiles + 120 active guests, and tick budget performance.
7. **Dog Trainer Coverage & Conflicts Tests**:
   - Verify area-based coverage calculation, dog density + shy/selective conflict rate scaling when uncovered vs covered by Trainer, warnings/overlay toggle, and zero new staff roles added.
8. **Guest Feedback & Appeals Variety Tests**:
   - Verify expanded message pools reflect personality/mood/memories without altering satisfaction scores or appeal acceptance probability formulas.
9. **Staff Wages, XP & Morale Tests**:
   - Extend `scripts/verify_staff_qa_audit.mjs` for XP gain, skill/tier market wage scaling, periodic + performance-based pay requests, gradual decline on refusal, and loyalty bonuses on fair raises.
10. **Attraction Maintenance & Ageing Tests**:
    - Verify `builtDay` tracking, legacy save migration (no shock spike), age + complexity daily upkeep calculation, refurbishment cost & effective-age reset, and breakdown/repair compatibility.
11. **Manual Device & Visual Verification**:
    - Physical iPhone (iOS Safari + Home Screen standalone PWA launched in landscape & rotated portrait↔landscape) + foldable/tablet check (Area 4).
    - Side-by-side 3D visual review of dogs, guests, and staff vs Barkedore portrait under Sunny, Golden Hour, and Rainy lighting without model/animation changes (Area 3).
    - Full `docs/` ↔ root PWA parity & `verify_sw_offline_assets.mjs` + Android `./gradlew :app:testDebugUnitTest` check.

---

## 9. Implementation Recommendations & Key Technical Guardrails

1. **Area 4 (iPhone Duo PWA Orientation) — Safe Root-Cause Fix**:
   - Remove the unconditional CSS `@media (max-aspect-ratio: 1/1) { .portrait-rotate-overlay { display: flex !important; } }` override in `docs/index.html:62-64`, `index.html`, and `docs/styles.css:908-912` (or scope it only via a JS-controlled class like `html.orientation-portrait` / pre-JS fallback that JS cleanly supersedes once booted).
   - Fix `isPortraitViewport` (`docs/game.js:8395-8406`) so CSS `matchMedia('(max-aspect-ratio: 1/1)')` cannot override a verified landscape `w > h` measurement.
   - Fix the `winPortrait !== vvPortrait` tie-breaker (`docs/index.html:93-95`, `docs/game.js:8370-8372`) to consult `screen.orientation.type` / `window.orientation` and prefer the matching live `visualViewport` landscape dimensions during cold PWA launch and orientation settle delays (plus re-check on `pageshow`, `visibilitychange`, and `orientationchange` with short settle frames).
2. **Area 3 (Visual Consistency) — Preserve Models & Animations Strictly**:
   - Do **not** alter dog/human/staff geometries, rig proportions, or animation loops in `docs/three_characters.js`.
   - Achieve Barkedore parity through **material & texture refinement only**: clean up `getDogCoatTexture` (`671-682`) to use crisp painterly cel patches + softer warm highlights rather than 2,000 noisy thin strokes; slightly warm and widen the mid-to-highlight step in `toonGradient` (`140-176`) to echo Barkedore's warm golden storybook lighting; sharpen eye-catchlight readability and give the 4 staff uniform palettes (`getTorsoTexture`) crisper trim/badge contrast matching Barkedore's color language.
3. **Area 6 (Guest Personalities, Memories & Relationships) — Strict Invariants**:
   - Keep `spawnVisitor` admission fee check, `enterStructureNow` ride/concession fee math, and `fairAdmissionFee` / `evaluateStructurePriceValue` **completely untouched** (spending invariant).
   - Wire **Word of Mouth** exclusively into `park.spawnAccumulator` / `selectEligibleProfile` return-visit interest weight (never into guest initial happiness, expectations, or review score math).
4. **Area 7 (Dog Trainer Coverage) — Extend Existing `TRAINER` Role Only**:
   - Do **not** add a 5th staff role. Extend `CATALOG.STAFF_ROLES.TRAINER` with optional patrol zone / coverage radius logic (matching existing `CLEANER` duty selector pattern in `renderInspector`, `docs/game.js:5736-5741`), dog-density tension tracking, minor playful/scuffle incidents that reduce local happiness unless a Trainer intervenes, HUD/Barkedore under-coverage warnings, and a toggleable 3D/2D coverage ring overlay.
5. **Area 8 (Barks Rating Conversion) — Display-Layer Only**:
   - Keep `park.rating` (0.5–5.0), `CROWD_MILESTONES`, `minStars`, `unlockStars`, and all rating math untouched. Centralize formatting via a helper (e.g., `formatBarksRating(val)` / custom Bark icon SVG or paw/bark glyph) and update all user-facing strings across `docs/index.html`, `index.html`, `docs/game.js`, `docs/barkedore.js`, and `docs/styles.css`.
6. **Area 12 (Economic Progression)**:
   - Do **not** change economy balance numbers in this round. Instrument daily income/expense breakdown telemetry first as Areas 10, 11, 7, and 5 land, then review real multi-month curves before any dedicated balancing pass.

---

## 10. Risk Assessment

| Risk | Severity | Why It Matters | Containment Strategy |
| :--- | :--- | :--- | :--- |
| **2-Tile Gate Breaking Legacy Saves / Pathfinding** | **High** | Moving from 1×1 `entranceTile` to 2-tile rotated gate touches `ParkNav`, visitor spawn/exit, fence validation, 2D/3D renderers, and save sanitization simultaneously. | Implement auto-rotation for 1-tile gate first or gate 2-tile expansion behind non-destructive legacy migration (`entranceWidth` 1→2 only when adjacent tile is clear). Keep isolated in its own stage. |
| **Guest Memory / Relationship Save Bloat & Frame Drops** | **High** | Up to 300 profiles × 3 parks + 120 active guests can blow past `localStorage` limits or cause `O(N²)` frame drops on mobile WebView. | Hard-cap per-profile arrays (≤5 memories, ≤6 dog friends, ≤3 favorites), use spatial grid bucketing + throttled ticks, and add a save-size benchmark test. Keep isolated in its own stage. |
| **Accidental Economy / Spending Regression** | **High** | Areas 5, 6, 8, 9, 10, and 11 all touch systems near revenue/rating/satisfaction. | Add automated invariance tests for spending (Area 6), rating scale/thresholds (Area 8), and satisfaction math (Area 9). Never bundle economy re-tuning with feature stages. |
| **iOS Standalone PWA Regression on Other Form Factors** | **Medium** | Modifying viewport/orientation CSS/JS can break Android foldables, iPad multitasking, or mandatory portrait pause. | Run both `verify_iphone_duo_splash.mjs` and `verify_mandatory_landscape_pause.mjs` plus physical iOS/Android checks; keep Stage 1 completely isolated from gameplay changes. |
| **SW Cache / Root-vs-Docs Asset Drift** | **Medium** | Editing `docs/index.html` or adding new assets without syncing root `index.html`/`sw.js` breaks PWA offline installs or GitHub Pages. | Enforce `verify_sw_offline_assets.mjs` and root/docs diff check at the end of every stage. |
| **Visual Drift / Model Breakage (Area 3)** | **Low–Medium** | Unintended geometry/scale edits could break leash anchors, ride seating, or shadows. | Restrict changes strictly to procedural textures, toon gradient ramp, and material palette definitions. |

**Areas to Keep Strictly Separate**:
- **Platform/UI-only stages** (iPhone Duo PWA orientation, Barks rating conversion, Visual texture/shader polish) must never be bundled with **simulation/save-schema stages** (Entrance gate, Guest memories, Queue/Weather, Staff wages, Attraction ageing).
- **Economy rebalancing (Area 12)** must remain deferred and separate from all feature stages.

---

## Recommended Implementation Roadmap

Small, independently verifiable stages ordered from lowest-risk/highest-value foundations to deeper simulation systems:

### Stage 1 — iPhone Duo PWA Orientation Fix (Area 4)
- **Scope**: Fix the 3 confirmed root causes in `docs/index.html`, `index.html`, `docs/styles.css`, and `docs/game.js` (`@media` override, `isPortraitViewport` `matchMedia` precedence, `winPortrait !== vvPortrait` fallback) + orientation settle re-checks.
- **Acceptance Criteria**:
  - Cold-launching standalone PWA in landscape never shows `.portrait-rotate-overlay`.
  - Genuine portrait orientation still pauses simulation and displays the rotate prompt.
  - `verify_iphone_duo_splash.mjs` and `verify_mandatory_landscape_pause.mjs` pass with new landscape-launch / stale-`matchMedia` regression cases.

### Stage 2 — Barks Rating UI Conversion (Area 8)
- **Scope**: Replace all player-facing Star/★ labels and rating visuals with **Barks** across HUD, build/park unlock tags, BarkFeed, Barkedore copy, ledger, and summaries.
- **Acceptance Criteria**:
  - Zero player-facing "Star Rating" or `★` strings remain (internal keys and save format unchanged).
  - All 5 rating levels, unlock thresholds, crowd milestones, and `park.rating` calculations remain 100% unchanged.

### Stage 3 — Visual Consistency Polish (Area 3)
- **Scope**: Refine `docs/three_characters.js` procedural dog coats, toon gradient bands, eye catchlight clarity, and staff uniform trim/palette contrast to match Barkedore's clean storybook aesthetic.
- **Acceptance Criteria**:
  - Zero changes to 3D geometry builders, proportions, leash anchors, or animation loops.
  - Zero increase in WebGL draw calls per character.

### Stage 4 — Entrance Gate Auto-Rotation & 2-Tile-Wide Gate (Area 1)
- **Scope**: Add boundary-side auto-orientation (N/S/E/W) and 2-tile-wide gate placement/rendering/pathfinding across `docs/nav.js`, `docs/game.js`, `docs/render.js`, `docs/render3d.js`, and `docs/save_system.js`.
- **Acceptance Criteria**:
  - Gate automatically faces inward on all 4 park borders during placement and drag-move.
  - 2-tile-wide gate validates contiguous edge tiles (rejects corners/fences/obstacles) and routes guests smoothly through both tiles.
  - Legacy 1-tile saves load cleanly without deleting adjacent structures/paths.

### Stage 5 — Barkedore Reports Hub, 30-Day & 120-Day Summaries (Area 2)
- **Scope**: Fix Barkedore pulse-tip field bugs (`park.litter`, `def.requiresAttendant`), add non-blocking report notification with **Open / Review Later**, persist unread/archived reports, build the dedicated **Barkedore Reports** UI viewer, and add automatic 120-day staff summaries.
- **Acceptance Criteria**:
  - Day 30/60/… park summaries and Day 120/240/… staff summaries notify without hard-blocking; **Review Later** queues them unread in Barkedore Reports.
  - Historical and unread reports persist cleanly across save/export/import/reload.

### Stage 6 — Queue Satisfaction, Waiting-Area Weather Protection & Abandonment (Area 5)
- **Scope**: Add queue wait-time & patience tracking, queue abandonment, queue complaints & rating impact, `RAINY`/`HEATWAVE` visitor/queue effects, T2 partial / T3 full waiting-area weather shelter mechanics, and attraction wait/abandonment stats.
- **Acceptance Criteria**:
  - Long unshielded queues in Rain/Heatwave drain patience faster and trigger abandonments + BarkFeed complaints.
  - Upgrading waiting areas to T2/T3 visibly and measurably mitigates weather penalties and improves queue retention.
  - All existing `verify_waiting_areas.mjs` checks pass plus new queue/weather tests.

### Stage 7 — Staff Wages, XP, Performance Raises & Loyalty (Area 10)
- **Scope**: Extend `docs/staff_system.js` and `docs/game.js` with staff XP/performance tracking, steeper skill/tier market wage scaling, periodic tenure & performance-based pay-rise requests (alongside existing morale-based requests), gradual morale decline on refusal, and loyalty bonuses on fair raises.
- **Acceptance Criteria**:
  - Skilled/higher-tier staff expect proportionally higher market wages.
  - High-performing/tenured staff request periodic/performance raises even above 58% morale; declining causes gradual decline (never instant quit), while fair raises grant a visible loyalty state.
  - `verify_staff_qa_audit.mjs` passes with new coverage.

### Stage 8 — Attraction Ageing, Complexity Maintenance & Refurbishment (Area 11)
- **Scope**: Persist `builtDay` and `lastRefurbishedDay` on structures, add age + tier/complexity maintenance scaling, and add a **Refurbish** action in the Structure Inspector.
- **Acceptance Criteria**:
  - Older/higher-complexity attractions cost more to maintain and wear noticeably faster until refurbished.
  - Refurbishing resets effective ageing and restores reliability at a clear cost.
  - Legacy saves default `builtDay` safely with zero day-1 maintenance shock.

### Stage 9 — Guest Personalities, Memories, Dog Social Preferences & Word of Mouth (Area 6)
- **Scope**: Extend `guestProfiles` with compact persistent personalities, mood/queue patience modifiers, bounded visit/attraction/staff memories, dog social preferences (`sociable`, `selective`, `independent`, `shy`, `playful`), dog recognition & friendships, visible loyalty levels, Word of Mouth (interest-only), and upgraded Guest/Dog Inspector panels.
- **Acceptance Criteria**:
  - Automated invariance test proves **zero change** to spending formulas and **zero change** to pre-arrival expectations/satisfaction from Word of Mouth.
  - Spatial-bucketed throttled social ticks maintain target FPS at 120 guests, and worst-case 240-profile save stays well within storage budgets.

### Stage 10 — Dog Trainer Area Coverage & Dog Conflict Supervision (Area 7)
- **Scope**: Extend existing `TRAINER` role (no new staff role) with area-based coverage/patrol zones, dog-density & social-compatibility conflict/incident checks, under-supervision warnings, and a toggleable coverage overlay.
- **Acceptance Criteria**:
  - High dog density outside Trainer coverage increases dog tension/incidents and triggers actionable warnings; assigning/repositioning Trainers resolves coverage gaps cleanly.
  - No new staff role is introduced; Trainer coverage integrates cleanly with Stage 9 dog social preferences.

### Stage 11 — Guest Feedback & Appeal Variety Polish (Area 9)
- **Scope**: Expand BarkFeed review templates and banned-guest appeal messages using Stage 6/9 personality, mood, and memory context with anti-repetition tracking.
- **Acceptance Criteria**:
  - Reviews and appeals reflect guest personality, mood, and visit memories with noticeably higher variety.
  - Satisfaction scores, rating weights, and appeal acceptance odds remain unchanged.

### Stage 12 — Post-Implementation Economy Telemetry Review (Area 12 — Observation Only)
- **Scope**: Observe multi-month progression curves after Stages 5–11 are live before deciding whether any separate numerical economy tuning is needed.
- **Acceptance Criteria**:
  - Empirical 30/90/180-day profit/expense telemetry captured without premature economy alterations.
