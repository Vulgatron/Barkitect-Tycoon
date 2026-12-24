(function () {
  const B = (window.Barkitect = window.Barkitect || {});
  const { IsoMath, ParkNav, ParkRenderer, SaveCore, StaffSystem, AttractionLifecycle, RotationController, BallLauncherFetch, Barkedore } = B;

  const SAVE_KEY = SaveCore ? SaveCore.SAVE_KEY : 'barkitect_tycoon_pwa_v1';
  const escapeHtml = SaveCore.escapeHtml;
  const sanitizePhotoDataUrl = SaveCore.sanitizePhotoDataUrl;
  const sanitizePhotoFilter = SaveCore.sanitizePhotoFilter;
  const clampPct = (v) => Math.max(0, Math.min(100, Number.isFinite(Number(v)) ? Number(v) : 0));
  const firstGlyph = (str, fallback) => {
    const s = String(str || fallback || 'A');
    return Array.from(s)[0] || String(fallback || 'A');
  };
  const safeAssignOwn = (target, source) => {
    if (!source || typeof source !== 'object') return target;
    for (const k of Object.keys(source)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      target[k] = source[k];
    }
    return target;
  };
  const GATE_LOCKED_MESSAGE = 'Build your park fence before placing the entrance gate.';
  const saveController = SaveCore.createPersistenceController();
  let initialLoadStatus = null;
  let pendingImportCandidate = null;
  let pendingHireCandidate = null;
  let hireConfirmInFlight = false;
  let pendingPayRequestStaffId = null;
  let lastSavedAtIso = null;

  const CATALOG = {
    PARKS: {
      NEIGHBORHOOD_MEADOW: {
        id: 'NEIGHBORHOOD_MEADOW', name: 'Neighborhood Meadow', short: 'Meadow',
        unlockStars: 0, unlockCost: 0,
        thirstRateMultiplier: 1.0, admissionToleranceMultiplier: 1.0, landCostMultiplier: 1.0, litterRateMultiplier: 1.0, drinkRevenueBonus: 1.0,
        grassLight: '#56aa4b', grassDark: '#4c9c42',
        skyDayTop: '#5ca9e6', skyDayBottom: '#cde9f9',
        skyGoldenTop: '#4a325c', skyGoldenBottom: '#f2994a'
      },
      LAKESIDE_RETREAT: {
        id: 'LAKESIDE_RETREAT', name: 'Lakeside Retreat', short: 'Lakeside',
        unlockStars: 3.0, unlockCost: 18000,
        thirstRateMultiplier: 1.35, admissionToleranceMultiplier: 1.25, landCostMultiplier: 1.35, litterRateMultiplier: 1.05, drinkRevenueBonus: 1.30,
        grassLight: '#469e6a', grassDark: '#3c8f5e',
        skyDayTop: '#3a91d6', skyDayBottom: '#bce7f5',
        skyGoldenTop: '#3e2c59', skyGoldenBottom: '#e88b52'
      },
      DOWNTOWN_ROOFTOP: {
        id: 'DOWNTOWN_ROOFTOP', name: 'Downtown Rooftop Run', short: 'Rooftop',
        unlockStars: 4.5, unlockCost: 65000,
        thirstRateMultiplier: 1.15, admissionToleranceMultiplier: 2.0, landCostMultiplier: 2.0, litterRateMultiplier: 1.60, drinkRevenueBonus: 1.45,
        grassLight: '#429660', grassDark: '#388554',
        skyDayTop: '#4f7fc4', skyDayBottom: '#dbeafe',
        skyGoldenTop: '#2b1e42', skyGoldenBottom: '#d97746'
      }
    },
    PATH_TIERS: [
      { tier: 1, name: 'Dirt Trail', cost: 10, minStars: 0, speed: 1.08, top: '#b58e63', accent: '#98734b' },
      { tier: 2, name: 'Crushed Gravel', cost: 25, minStars: 1.0, speed: 1.18, top: '#a8a29e', accent: '#78716c' },
      { tier: 3, name: 'Red Brick', cost: 60, minStars: 2.0, speed: 1.28, top: '#c25e48', accent: '#9a3e2d' },
      { tier: 4, name: 'Cobblestone', cost: 130, minStars: 3.2, speed: 1.40, top: '#8c96a0', accent: '#5e6873' },
      { tier: 5, name: 'Heated Marble Plaza', cost: 280, minStars: 4.2, speed: 1.55, top: '#f1ece1', accent: '#d4af37' }
    ],
    FENCE_TIERS: [
      { tier: 1, name: 'Chain-Link', cost: 12, gateCost: 30, minStars: 0, post: '#64748b', rail: '#94a3b8' },
      { tier: 2, name: 'Wood Picket', cost: 30, gateCost: 65, minStars: 1.0, post: '#f3ece1', rail: '#d6c7b2' },
      { tier: 3, name: 'Split-Rail Timber', cost: 65, gateCost: 120, minStars: 2.2, post: '#8d5b34', rail: '#6e4322' },
      { tier: 4, name: 'Wrought Iron', cost: 140, gateCost: 240, minStars: 3.4, post: '#1f2937', rail: '#374151' },
      { tier: 5, name: 'Smart Glass & LED', cost: 300, gateCost: 480, minStars: 4.4, post: '#0ea5e9', rail: '#67e8f9' }
    ],
    STRUCTURES: {
      WATER_BOWL: { type: 'WATER_BOWL', name: 'Water Bowl & Hydration', short: 'Water Bowl', cat: 'amenities', subcat: 'DOG_ATTRACTION', icon: '💧', w: 1, h: 1, cost: 90, upkeep: 4, minStars: 0, cap: 8, swatch: '#38bdf8', isPlay: false, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0 },
      BENCH: { type: 'BENCH', name: 'Bench & Shade Gazebo', short: 'Bench', cat: 'amenities', subcat: 'OWNER_AMENITY', icon: '🪑', w: 1, h: 1, cost: 85, upkeep: 2, minStars: 0, cap: 3, swatch: '#b45309', isPlay: false, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0 },
      WASTE_STATION: { type: 'WASTE_STATION', name: 'Waste Bag & Trash Station', short: 'Waste Bin', cat: 'amenities', subcat: 'OWNER_AMENITY', icon: '🗑', w: 1, h: 1, cost: 110, upkeep: 5, minStars: 0, cap: 8, swatch: '#15803d', isPlay: false, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0 },
      TREAT_STAND: { type: 'TREAT_STAND', name: 'Doggie Treat & Bakery', short: 'Treat Stand', cat: 'amenities', subcat: 'CONCESSION', icon: '🧁', w: 1, h: 1, cost: 340, upkeep: 14, minStars: 0, cap: 3, swatch: '#ef4444', isPlay: false, isPaidRide: false, isConcession: true, requiresAttendant: true, defaultPrice: 6, minPrice: 2, maxPrice: 30 },
      COFFEE_CART: { type: 'COFFEE_CART', name: 'Barista Coffee & Snacks', short: 'Coffee Cart', cat: 'amenities', subcat: 'CONCESSION', icon: '☕', w: 2, h: 1, cost: 440, upkeep: 18, minStars: 1.2, cap: 4, swatch: '#1f6f4a', isPlay: false, isPaidRide: false, isConcession: true, requiresAttendant: true, defaultPrice: 7, minPrice: 2, maxPrice: 35 },
      DOG_WASH: { type: 'DOG_WASH', name: 'Self-Serve Dog Wash Spa', short: 'Dog Wash', cat: 'amenities', subcat: 'CONCESSION', icon: '🛁', w: 2, h: 1, cost: 620, upkeep: 22, minStars: 1.6, cap: 3, swatch: '#0284c7', isPlay: false, isPaidRide: false, isConcession: true, requiresAttendant: true, defaultPrice: 14, minPrice: 5, maxPrice: 55 },
      AGILITY_RAMP: { type: 'AGILITY_RAMP', name: 'Agility A-Frame Ramp', short: 'A-Frame', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '⛰', w: 2, h: 3, cost: 220, upkeep: 8, minStars: 0, cap: 3, swatch: '#d97706', isPlay: true, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0, waitingArea: { side: 'E', equipW: 1, equipH: 3, baseQueueCap: 5, style: 'aframe', upgradeCosts: [130, 240] } },
      WEAVE_POLES: { type: 'WEAVE_POLES', name: 'Agility Weave Poles', short: 'Weave Poles', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '🚩', w: 2, h: 2, cost: 260, upkeep: 6, minStars: 0, cap: 3, swatch: '#4ade80', isPlay: true, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0, waitingArea: { side: 'S', equipW: 2, equipH: 1, baseQueueCap: 4, style: 'lane', upgradeCosts: [125, 230] } },
      BALL_LAUNCHER: { type: 'BALL_LAUNCHER', name: 'Auto Fetch Ball Launcher', short: 'Ball Launcher', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '🎾', w: 1, h: 2, cost: 380, upkeep: 10, minStars: 0, cap: 4, swatch: '#bef264', isPlay: true, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0, waitingArea: { side: 'S', equipW: 1, equipH: 1, baseQueueCap: 3, style: 'compact', upgradeCosts: [110, 210] } },
      SPLASH_PAD: { type: 'SPLASH_PAD', name: 'Interactive Splash Pad', short: 'Splash Pad', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '💦', w: 2, h: 3, cost: 550, upkeep: 15, minStars: 1.0, cap: 8, swatch: '#0ea5e9', isPlay: true, isPaidRide: false, isConcession: false, requiresAttendant: false, defaultPrice: 0, minPrice: 0, maxPrice: 0, waitingArea: { side: 'S', equipW: 2, equipH: 2, baseQueueCap: 6, style: 'deck', upgradeCosts: [150, 275] } },
      PUPPY_SLIDE: { type: 'PUPPY_SLIDE', name: 'Spiral Puppy Slide', short: 'Puppy Slide', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '🎢', w: 3, h: 3, cost: 480, upkeep: 20, minStars: 0, cap: 6, swatch: '#f97316', isPlay: true, isPaidRide: true, isConcession: false, requiresAttendant: true, defaultPrice: 7, minPrice: 2, maxPrice: 28, waitingArea: { side: 'S', equipW: 3, equipH: 2, baseQueueCap: 7, style: 'plaza', upgradeCosts: [170, 310] } },
      BARK_CAROUSEL: { type: 'BARK_CAROUSEL', name: 'Bark Carousel', short: 'Bark Carousel', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '🎠', w: 3, h: 4, cost: 620, upkeep: 26, minStars: 1.5, cap: 8, swatch: '#ef4444', isPlay: true, isPaidRide: true, isConcession: false, requiresAttendant: true, defaultPrice: 9, minPrice: 3, maxPrice: 32, waitingArea: { side: 'S', equipW: 3, equipH: 3, baseQueueCap: 8, style: 'promenade', upgradeCosts: [200, 370] } },
      SPLASH_FLUME: { type: 'SPLASH_FLUME', name: 'Splash Flume Water Slide', short: 'Splash Flume', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '🌊', w: 3, h: 3, cost: 700, upkeep: 30, minStars: 2.0, cap: 6, swatch: '#0284c7', isPlay: true, isPaidRide: true, isConcession: false, requiresAttendant: true, defaultPrice: 10, minPrice: 3, maxPrice: 36, waitingArea: { side: 'S', equipW: 3, equipH: 2, baseQueueCap: 7, style: 'boardwalk', upgradeCosts: [185, 340] } },
      PAW_COASTER: { type: 'PAW_COASTER', name: 'Paw-Coaster Mini Track', short: 'Paw-Coaster', cat: 'attractions', subcat: 'DOG_ATTRACTION', icon: '⚡', w: 4, h: 4, cost: 780, upkeep: 38, minStars: 2.5, cap: 9, swatch: '#a855f7', isPlay: true, isPaidRide: true, isConcession: false, requiresAttendant: true, defaultPrice: 12, minPrice: 4, maxPrice: 40, waitingArea: { side: 'S', equipW: 4, equipH: 3, baseQueueCap: 10, style: 'station', upgradeCosts: [230, 420] } }
    },
    WAITING_TIER_NAMES: ['Basic Waiting Apron', 'Shaded Viewing Deck', 'Deluxe Comfort Lounge'],
    TIER_NAMES: {
      WATER_BOWL: ['Steel Bowl', 'Twin Basin', 'Stone Fountain', 'Filtered Oasis', 'Smart Hydro Bar'],
      AGILITY_RAMP: ['Pine Ramp', 'Painted A-Frame', 'Pro Grip Ramp', 'Championship Arch', 'Holo-Telemetry Ramp'],
      WEAVE_POLES: ['PVC Poles', 'Striped Slalom', 'Spring-Flex Poles', 'Stadium Slalom', 'Laser-Timed Weave'],
      BALL_LAUNCHER: ['Mini Tosser', 'Auto-Fetch MkII', 'Turbo Cannon', 'Smart Tracking Lobber', 'Quantum Ball Turret'],
      SPLASH_PAD: ['Kiddie Pool', 'Sprinkler Pad', 'Lagoon Jets', 'Resort Waterpark', 'Thermal Hydro Dome'],
      PUPPY_SLIDE: ['Meadow Slide', 'Corkscrew Chute', 'Rainbow Spiral', 'Turbo Paw Twister', 'Aurora Sky Slide'],
      BARK_CAROUSEL: ['Garden Spinner', 'Canopy Carousel', 'Golden Wag-Go-Round', 'Grand Paw Pavilion', 'Celestial Star Carousel'],
      SPLASH_FLUME: ['Puddle Chute', 'Rapids Slide', 'Lagoon Plunge', 'Tidal Wave Flume', 'Hydro-Jet Aquacoaster'],
      PAW_COASTER: ['Puppy Express', 'Zoomie Loop', 'Tailspin Coaster', 'Bark-Force Racer', 'Hyper-Paws Grand Track'],
      BENCH: ['Timber Bench', 'Umbrella Bench', 'Pergola Seat', 'Garden Gazebo', 'Heated VIP Pavilion'],
      WASTE_STATION: ['Bag Post', 'Covered Bin', 'Odor-Lock Station', 'Solar Compactor', 'Bio-Clean Smart Hub'],
      TREAT_STAND: ['Biscuit Cart', 'Pupcake Booth', 'Artisan Bakery', 'Gourmet Barkery', 'Michelin Paw Patisserie'],
      COFFEE_CART: ['Drip Coffee Cart', 'Espresso Van', 'Craft Roastery', 'Terrace Cafe', 'Skyline Barista Lounge'],
      DOG_WASH: ['Tub & Hose', 'Suds Booth', 'Blow-Dry Station', 'Boutique Groomer', 'Luxury Canine Spa']
    },
    STAFF_ROLES: {
      CLEANER: { role: 'CLEANER', name: 'Park Ranger', hire: 200, wage: 48, color: '#2e7d32', desc: 'Flexible park pro: Repairs, Cleaning, or Floating' },
      SCOOPER: { role: 'SCOOPER', name: 'Scoop Crew', hire: 140, wage: 26, color: '#10b981', desc: 'Dedicated poop & waste specialist (1.7x faster)' },
      ATTENDANT: { role: 'ATTENDANT', name: 'Ride & Stall Attendant', hire: 210, wage: 55, color: '#d97706', desc: 'Operates Paid Dog Rides & Concessions' },
      TRAINER: { role: 'TRAINER', name: 'Dog Trainer', hire: 290, wage: 70, color: '#2563eb', desc: 'Boosts dog fun & Barks rating' }
    },
    DOG_NAMES: [
      'Astro', 'Juno', 'Clover', 'Pretzel', 'Sprout', 'Mango', 'Banjo', 'Kiwi',
      'Boomer', 'Zuzu', 'Churro', 'Pogo', 'Gizmo', 'Sunny', 'Peaches', 'Rascal',
      'Tater', 'Indie', 'Nimbus', 'Pippa', 'Bandit', 'Roux', 'Cricket', 'Bubbles',
      'Ozzy', 'Fern', 'Tango', 'Marigold', 'Zephyr', 'Puddles', 'Nacho', 'Dash'
    ],
    LEGACY_DOG_NAMES: new Set([
      'Biscuit', 'Waffles', 'Mochi', 'Pickles', 'Barnaby', 'Luna', 'Noodle', 'Taco',
      'Pepper', 'Cheddar', 'Maple', 'Ziggy', 'Otis', 'Koda', 'Bean', 'Copper',
      'Milo', 'Daisy', 'Cooper', 'Bella', 'Charlie', 'Max', 'Buddy', 'Rocky',
      'Teddy', 'Sadie', 'Bailey', 'Ruby', 'Rosie', 'Lola', 'Tucker', 'Murphy'
    ]),
    BREEDS: ['Golden Retriever', 'Pembroke Corgi', 'Australian Shepherd', 'Mini Dachshund', 'Beagle', 'Pomeranian', 'Shiba Inu', 'Siberian Husky', 'French Bulldog', 'Labrador', 'Border Collie', 'Bernese Mountain'],
    OWNER_NAMES: [
      'Amara', 'Mateo', 'Priya', 'Kenji', 'Malik', 'Sofia', 'Mei', 'Tariq',
      'Nadia', 'Carlos', 'Zara', 'Devon', 'Imani', 'Hana', 'Kwame', 'Elena',
      'Arjun', 'Camila', 'Yusuf', 'Aisha', 'Rafael', 'Tessa', 'Samira', 'Diego'
    ],
    STAFF_NAMES: [
      'Amina', 'Malik', 'Yuki', 'Mateo', 'Priya', 'Kenji', 'Imani', 'Tariq',
      'Zara', 'Rafael', 'Hana', 'Kwame', 'Camila', 'Arjun', 'Nadia', 'Diego',
      'Samira', 'Caleb', 'Nora', 'Felix', 'Iris', 'Julian', 'Mila', 'Soren',
      'Theo', 'Sienna', 'Jasper', 'Cora', 'Gideon', 'Wren', 'Micah', 'Clara'
    ],
    WEATHER_TYPES: [
      { id: 'SUNNY', ico: '☀', label: 'Sunny' },
      { id: 'CLOUDY', ico: '⛅', label: 'Cloudy' },
      { id: 'RAINY', ico: '🌧', label: 'Showers' },
      { id: 'BREEZY', ico: '🍃', label: 'Breezy' },
      { id: 'HEATWAVE', ico: '🌡', label: 'Heatwave' }
    ]
  };

  function structureTierName(type, tier) {
    const arr = CATALOG.TIER_NAMES[type];
    if (!arr) return (CATALOG.STRUCTURES[type] || {}).name || type;
    const idx = Math.max(0, Math.min(arr.length - 1, (tier || 1) - 1));
    return arr[idx];
  }

  function structureTierCost(type, tier) {
    const def = CATALOG.STRUCTURES[type];
    if (!def) return 100;
    const mults = [1.0, 2.1, 4.2, 8.5, 16.5];
    return Math.floor(def.cost * mults[Math.max(0, Math.min(4, (tier || 1) - 1))]);
  }

  function structureUpgradeCost(type, currentTier) {
    if (currentTier >= 5) return 0;
    return Math.floor(structureTierCost(type, currentTier + 1) * 0.78);
  }

  function waitingAreaTierName(waitingTier) {
    const idx = Math.max(0, Math.min(CATALOG.WAITING_TIER_NAMES.length - 1, (Number(waitingTier) || 1) - 1));
    return CATALOG.WAITING_TIER_NAMES[idx];
  }

  function waitingAreaUpgradeCost(type, currentWaitingTier) {
    const def = CATALOG.STRUCTURES[type];
    if (!def || !def.waitingArea) return 0;
    const wt = Math.max(1, Math.min(3, Math.trunc(Number(currentWaitingTier) || 1)));
    if (wt >= 3) return 0;
    const costs = def.waitingArea.upgradeCosts || [140, 260];
    return costs[wt - 1] || 0;
  }

  function structureSellRefund(type, tier, waitingTier = 1) {
    let spentWaiting = 0;
    const def = CATALOG.STRUCTURES[type];
    const wt = Math.max(1, Math.min(3, Math.trunc(Number(waitingTier) || 1)));
    if (def && def.waitingArea && wt > 1) {
      const costs = def.waitingArea.upgradeCosts || [140, 260];
      for (let i = 0; i < wt - 1; i++) spentWaiting += (costs[i] || 0);
    }
    return Math.floor((structureTierCost(type, tier) + spentWaiting) * 0.60);
  }

  // ---------- STAGE 8C: PAID REFURBISHMENT RUNTIME HELPERS ----------
  function isStructureRefurbishing(s, dayOverride) {
    if (!s || !AttractionLifecycle || typeof AttractionLifecycle.isActivelyRefurbishing !== 'function') {
      return false;
    }
    const day = (typeof dayOverride === 'number' && Number.isFinite(dayOverride))
      ? Math.max(1, Math.floor(dayOverride))
      : (state && typeof state.dayNumber === 'number' && Number.isFinite(state.dayNumber) ? state.dayNumber : 1);
    return AttractionLifecycle.isActivelyRefurbishing(s, day, CATALOG);
  }

  function getStructureRefurbishmentQuote(park, structureId, currentDay) {
    const targetPark = park || activePark();
    if (!targetPark || !Array.isArray(targetPark.structures) || !structureId) return null;
    if (!AttractionLifecycle || typeof AttractionLifecycle.computeRefurbishmentQuote !== 'function') return null;
    const s = targetPark.structures.find((x) => x.id === structureId);
    if (!s) return null;
    const day = (typeof currentDay === 'number' && Number.isFinite(currentDay))
      ? Math.max(1, Math.floor(currentDay))
      : state.dayNumber;
    return AttractionLifecycle.computeRefurbishmentQuote(s, day, {
      catalog: CATALOG,
      tierCostFn: structureTierCost
    });
  }

  /**
   * Atomically validates and starts a paid refurbishment for an eligible structure.
   * - Single charge, duplicate-safe, zero mutation on any validation failure.
   * - Releases queued & walking visitors while preserving active PLAYING/RESTING/BallLauncherFetch users.
   * - Reconciles Attendants (unassigns refurbishing structure, frees attendant for other structures).
   * - Persists state immediately via saveState(true).
   */
  function startStructureRefurbishment(park, structureId, currentDay, options) {
    const opts = options && typeof options === 'object' ? options : {};
    const targetPark = park || activePark();
    if (!targetPark || !Array.isArray(targetPark.structures)) {
      return { ok: false, reason: 'no_active_park' };
    }
    const s = targetPark.structures.find((x) => x.id === structureId);
    if (!s) {
      return { ok: false, reason: 'not_found' };
    }
    if (!AttractionLifecycle || typeof AttractionLifecycle.createRefurbishmentRecord !== 'function') {
      return { ok: false, reason: 'lifecycle_unavailable' };
    }
    if (!AttractionLifecycle.isEligibleStructure(s, CATALOG)) {
      return { ok: false, reason: 'ineligible' };
    }
    if (!opts.ignoreTutorialLock && (isTutorialActive() || !TutorialGate.isInspectorActionAllowed('refurbish'))) {
      return { ok: false, reason: 'tutorial_locked' };
    }
    const day = (typeof currentDay === 'number' && Number.isFinite(currentDay))
      ? Math.max(1, Math.floor(currentDay))
      : state.dayNumber;

    if (isStructureRefurbishing(s, day)) {
      return { ok: false, reason: 'already_refurbishing' };
    }
    // Reject corrupted/future lifecycle state conservatively before charging
    if (
      s.ageUnknown !== true &&
      typeof s.builtDay !== 'undefined' &&
      s.builtDay !== null &&
      (typeof s.builtDay !== 'number' || !Number.isInteger(s.builtDay) || s.builtDay < 1 || s.builtDay > day)
    ) {
      return { ok: false, reason: 'invalid_lifecycle_state' };
    }

    const built = AttractionLifecycle.createRefurbishmentRecord(s, day, {
      catalog: CATALOG,
      tierCostFn: structureTierCost
    });
    if (!built || !built.ok || !built.quote || !built.record) {
      return { ok: false, reason: (built && built.reason) || 'invalid_quote' };
    }

    const cost = built.quote.cost;
    if (state.cash < cost) {
      return { ok: false, reason: 'insufficient_funds', cost, cash: state.cash, quote: built.quote };
    }

    // Atomic commit: deduct cost once, attach record, release queues, unassign/reconcile attendants, persist
    state.cash -= cost;
    if (!targetPark.todayExpense) {
      targetPark.todayExpense = { wages: 0, upkeep: 0, builds: 0 };
    }
    targetPark.todayExpense.builds = (targetPark.todayExpense.builds || 0) + cost;
    s.refurbishment = built.record;

    const releasedVisitors = releaseQueueForStructure(targetPark, s.id, 'refurbishing');
    assignAttendants(targetPark);

    // If a move or rotation tool was open on this structure, cancel it cleanly before saving
    if (state.tool && state.tool.kind === 'relocate' && !state.tool.movingGate && state.tool.structureId === s.id) {
      cancelMoveMode();
    } else if (state.tool && state.tool.kind === 'rotate' && state.tool.structureId === s.id && rotationController) {
      rotationController.cancel();
    }

    if (!opts.silent) {
      const def = CATALOG.STRUCTURES[s.type];
      const name = (def && def.name) || s.type;
      triggerHaptic('medium');
      showToast(`Refurbishing ${name} (${built.quote.durationDays}d, completes Day ${built.quote.completionDay}).`);
      updateHud();
      if (state.inspector && state.inspector.kind === 'structure' && state.inspector.id === s.id) {
        renderInspector();
      }
      if (state.activeModal === 'inventory') {
        openModal('inventory');
      }
    }
    saveState(true);

    return {
      ok: true,
      reason: 'ok',
      structureId: s.id,
      quote: built.quote,
      refurbishment: { ...built.record },
      releasedVisitors,
      cashRemaining: state.cash
    };
  }

  /**
   * Evaluates hybrid built-in + adjacent build-menu waiting-area perks for any ride/attraction.
   * Returns null for non-ride structures so amenities/concessions remain unaffected.
   */
  function evaluateWaitingArea(park, s) {
    if (!park || !s) return null;
    const layout = ParkNav.getWaitingAreaLayout(s, CATALOG);
    if (!layout) return null;

    const waitingTier = Math.max(1, Math.min(3, Math.trunc(Number(s.waitingTier) || 1)));
    const tierName = waitingAreaTierName(waitingTier);
    const baseCap = layout.baseQueueCap || 4;
    const tierCapBonus = (waitingTier - 1) * 2;
    const tierComfortBonus = waitingTier === 3 ? 35 : waitingTier === 2 ? 18 : 0;
    const tierAppealPct = (waitingTier - 1) * 8;

    // Collect orthogonal/diagonal 1-tile perimeter around the waiting strip for player-placed customizations
    const waitKeySet = layout.waitKeySet;
    const nearBenchIds = new Set();
    let bestBenchTier = 1;
    const nearWaterIds = new Set();
    let bestWaterTier = 1;
    const nearWasteIds = new Set();
    let bestWasteTier = 1;

    const touchesWaitingStrip = (other) => {
      const osz = ParkNav.structSize(other, CATALOG);
      for (let ox = other.x; ox < other.x + osz.w; ox++) {
        for (let oy = other.y; oy < other.y + osz.h; oy++) {
          for (const wt of layout.waitTiles) {
            if (Math.abs(ox - wt.x) <= 1 && Math.abs(oy - wt.y) <= 1) return true;
          }
        }
      }
      return false;
    };

    for (const other of (park.structures || [])) {
      if (!other || other.id === s.id || other.isBroken) continue;
      if (other.type !== 'BENCH' && other.type !== 'WATER_BOWL' && other.type !== 'WASTE_STATION') continue;
      if (!touchesWaitingStrip(other)) continue;
      const ot = Math.max(1, Math.min(5, Number(other.tier) || 1));
      if (other.type === 'BENCH') {
        nearBenchIds.add(other.id);
        if (ot > bestBenchTier) bestBenchTier = ot;
      } else if (other.type === 'WATER_BOWL') {
        nearWaterIds.add(other.id);
        if (ot > bestWaterTier) bestWaterTier = ot;
      } else if (other.type === 'WASTE_STATION') {
        nearWasteIds.add(other.id);
        if (ot > bestWasteTier) bestWasteTier = ot;
      }
    }

    // Check paved path tiles on or bordering the waiting strip
    let pavedAccessCount = 0;
    let bestPathTier = 0;
    const checkedPathKeys = new Set();
    const dirs4 = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const wt of layout.waitTiles) {
      for (const [dx, dy] of dirs4) {
        const px = wt.x + dx;
        const py = wt.y + dy;
        const pk = IsoMath.tileKey(px, py);
        if (checkedPathKeys.has(pk)) continue;
        checkedPathKeys.add(pk);
        const pt = park.pathTiles ? (park.pathTiles[pk] || 0) : 0;
        if (pt > 0) {
          pavedAccessCount++;
          if (pt > bestPathTier) bestPathTier = pt;
        }
      }
    }

    // Check decorative perimeter fences bordering the waiting strip
    let borderingFenceCount = 0;
    const fences = park.fences || {};
    const checkedEdges = new Set();
    for (const wt of layout.waitTiles) {
      const candidateEdges = [
        IsoMath.edgeKey(wt.x, wt.y, true),
        IsoMath.edgeKey(wt.x, wt.y + 1, true),
        IsoMath.edgeKey(wt.x, wt.y, false),
        IsoMath.edgeKey(wt.x + 1, wt.y, false)
      ];
      for (const ek of candidateEdges) {
        if (checkedEdges.has(ek)) continue;
        checkedEdges.add(ek);
        if (fences[ek]) borderingFenceCount++;
      }
    }

    const benchCount = nearBenchIds.size;
    const waterCount = nearWaterIds.size;
    const wasteCount = nearWasteIds.size;

    const benchCapBonus = Math.min(4, benchCount * 2);
    const pathCapBonus = pavedAccessCount > 0 ? 1 : 0;
    const synergyCapBonus = benchCapBonus + pathCapBonus;

    const benchComfort = benchCount > 0 ? Math.min(30, benchCount * 15 + (bestBenchTier - 1) * 3) : 0;
    const waterComfort = waterCount > 0 ? Math.min(16, 10 + (bestWaterTier - 1) * 2) : 0;
    const wasteComfort = wasteCount > 0 ? Math.min(12, 8 + (bestWasteTier - 1) * 2) : 0;
    const pathComfort = pavedAccessCount > 0 ? Math.min(14, 6 + (bestPathTier - 1) * 2) : 0;
    const fenceComfort = borderingFenceCount > 0 ? 4 : 0;
    const synergyComfort = benchComfort + waterComfort + wasteComfort + pathComfort + fenceComfort;

    const benchAppeal = Math.min(10, benchCount * 5);
    const waterAppeal = waterCount > 0 ? Math.min(6, 4 + Math.floor((bestWaterTier - 1) / 2)) : 0;
    const wasteAppeal = wasteCount > 0 ? 3 : 0;
    const pathAppeal = pavedAccessCount > 0 ? 4 : 0;
    const fenceAppeal = borderingFenceCount > 0 ? 2 : 0;
    const synergyAppeal = benchAppeal + waterAppeal + wasteAppeal + pathAppeal + fenceAppeal;

    const activeCrowdCount = Array.isArray(park.visitors) ? park.visitors.length : 0;
    const crowdOverflowBonus = activeCrowdCount >= 35
      ? (waitingTier === 3 ? 4 : waitingTier === 2 ? 2 : 0)
      : 0;
    const queueCapacity = baseCap + tierCapBonus + synergyCapBonus + crowdOverflowBonus;
    const comfort = Math.max(0, Math.min(100, 40 + tierComfortBonus + synergyComfort));
    const appealBonusPct = Math.min(35, tierAppealPct + synergyAppeal);
    const comfortLabel = comfort >= 82 ? 'Deluxe' : comfort >= 62 ? 'Comfy' : 'Basic';
    const nextUpgradeCost = waitingAreaUpgradeCost(s.type, waitingTier);

    const linkedPerks = [];
    if (benchCount > 0) linkedPerks.push(`🪑 ${benchCount > 1 ? benchCount + '× ' : ''}Bench (+${benchCapBonus} Cap, +${benchComfort} Comfort)`);
    if (waterCount > 0) linkedPerks.push(`💧 Water Station (+${waterComfort} Comfort)`);
    if (wasteCount > 0) linkedPerks.push(`🗑 Waste Bin (+${wasteComfort} Comfort)`);
    if (pavedAccessCount > 0) linkedPerks.push(`🧱 Paved Access (+1 Cap, +${pathComfort} Comfort)`);
    if (borderingFenceCount > 0) linkedPerks.push(`🚧 Framed Fence (+${fenceComfort} Comfort)`);
    if (crowdOverflowBonus > 0) linkedPerks.push(`🐾 Mega-Park Queue Expansion (+${crowdOverflowBonus} Cap)`);

    return {
      layout,
      waitingTier,
      tierName,
      baseCap,
      tierCapBonus,
      synergyCapBonus,
      crowdOverflowBonus,
      queueCapacity,
      comfort,
      comfortLabel,
      appealBonusPct,
      nextUpgradeCost,
      benchCount,
      waterCount,
      wasteCount,
      pavedAccessCount,
      borderingFenceCount,
      hasWaterSynergy: waterCount > 0,
      linkedPerks
    };
  }

  function upgradeWaitingArea(park, structId) {
    if (!park || !structId) return { ok: false, reason: 'not_found' };
    const s = (park.structures || []).find((x) => x.id === structId);
    if (!s) return { ok: false, reason: 'not_found' };
    if (isStructureRefurbishing(s)) return { ok: false, reason: 'refurbishing' };
    const def = CATALOG.STRUCTURES[s.type];
    if (!def || !def.waitingArea) return { ok: false, reason: 'unsupported' };
    const curWt = Math.max(1, Math.min(3, Math.trunc(Number(s.waitingTier) || 1)));
    if (curWt >= 3) return { ok: false, reason: 'max_tier' };
    const cost = waitingAreaUpgradeCost(s.type, curWt);
    if (state.cash < cost) return { ok: false, reason: 'insufficient_funds', cost };

    state.cash -= cost;
    park.todayExpense.builds = (park.todayExpense.builds || 0) + cost;
    s.waitingTier = curWt + 1;

    const layout = ParkNav.getWaitingAreaLayout(s, CATALOG);
    if (layout) {
      addPopup(park, layout.waitBox.x + layout.waitBox.w * 0.5, layout.waitBox.y + layout.waitBox.h * 0.5, `✨ Waiting T${s.waitingTier}!`, '#f4b942');
    }
    triggerHaptic('medium');
    updateHud();
    renderInspector();
    saveState(true);
    return { ok: true, waitingTier: s.waitingTier, cost };
  }

  function fenceSellRefund(tier, isGate) {
    const idx = Math.max(0, Math.min(CATALOG.FENCE_TIERS.length - 1, (tier || 1) - 1));
    const spec = CATALOG.FENCE_TIERS[idx];
    const baseCost = isGate ? spec.gateCost : spec.cost;
    return Math.floor(baseCost * 0.60);
  }

  function pathSellRefund(tier) {
    const idx = Math.max(0, Math.min(CATALOG.PATH_TIERS.length - 1, (tier || 1) - 1));
    const spec = CATALOG.PATH_TIERS[idx];
    return Math.floor(spec.cost * 0.60);
  }

  function emergencyRepairCost(tierOrStruct) {
    const rawTier = (tierOrStruct && typeof tierOrStruct === 'object') ? tierOrStruct.tier : tierOrStruct;
    return 15 + Math.max(1, Math.min(5, Number(rawTier) || 1)) * 12;
  }

  function formatHudCash(val) {
    const n = Math.round(Number(val) || 0);
    return n < 0 ? `-$${Math.abs(n).toLocaleString()}` : `$ ${n.toLocaleString()}`;
  }

  function formatSignedCash(val) {
    const n = Math.round(Number(val) || 0);
    return n < 0 ? `-$${Math.abs(n).toLocaleString()}` : `+$${n.toLocaleString()}`;
  }

  function formatBarksRating(val) {
    const n = Number(val);
    const safe = Number.isFinite(n) ? n : 1.0;
    return `${safe.toFixed(1)} Barks`;
  }

  function formatCompactBarksRating(val) {
    const n = Number(val);
    const safe = Number.isFinite(n) ? n : 1.0;
    return `${safe.toFixed(1)} B`;
  }

  function formatReviewBarks(score) {
    const n = Math.max(1, Math.min(5, Math.round(Number(score) || 5)));
    return `${n}/5 Barks`;
  }

  function nextPlotCost(park) {
    const count = (park && Array.isArray(park.ownedPlots)) ? park.ownedPlots.length : 1;
    const spec = park && park.parkId ? CATALOG.PARKS[park.parkId] : null;
    const mult = (spec && typeof spec.landCostMultiplier === 'number' && spec.landCostMultiplier > 0)
      ? spec.landCostMultiplier
      : 1.0;
    return Math.round((850 + count * 450) * mult);
  }

  function staffUpgradeCost(roleOrStaff, currentLevel) {
    let role = roleOrStaff;
    let lvl = currentLevel;
    if (roleOrStaff && typeof roleOrStaff === 'object') {
      role = roleOrStaff.role;
      lvl = roleOrStaff.level;
    }
    const safeLevel = Math.max(1, Number(lvl) || 1);
    if (safeLevel >= 5) return 0;
    const def = CATALOG.STAFF_ROLES[role] || CATALOG.STAFF_ROLES.CLEANER;
    return Math.floor(def.hire * (0.9 + safeLevel * 0.85));
  }

  function migrateDogName(name, seedStr) {
    if (!name || CATALOG.LEGACY_DOG_NAMES.has(name)) {
      let h = 0;
      const s = String(seedStr || name || 'dog');
      for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
      return CATALOG.DOG_NAMES[Math.abs(h) % CATALOG.DOG_NAMES.length];
    }
    return name;
  }

  let uidCounter = 1;
  const uid = (p) => `${p}_${Date.now().toString(36)}_${uidCounter++}`;

  // ---------- CENTRALIZED BALANCE & ENFORCEMENT (1:1 WITH ParkBalance.kt) ----------
  const ENFORCEMENT = {
    DAY_DURATION_SECONDS: 150,
    PAYROLL_INSTALLMENTS_PER_DAY: 4,
    MIN_ADMISSION_FEE: 0,
    MAX_ADMISSION_FEE: 100,
    ADMISSION_FAIR_BASE: 4,
    ADMISSION_FAIR_RATING_WEIGHT: 4.2,
    ADMISSION_FAIR_ATTRACTION_WEIGHT: 1.4,
    ADMISSION_TURN_AWAY_MULTIPLIER: 1.35,
    RIDE_FAIR_TIER_STEP: 0.42,
    RIDE_OVERPRICED_MULTIPLIER: 1.48,
    CONCESSION_FAIR_TIER_STEP: 0.45,
    CONCESSION_OVERPRICED_MULTIPLIER: 1.45,
    STAFF_WAGE_INCREMENT_PER_LEVEL: 10,
    STAFF_WAGE_STEP: 2,
    STAFF_MIN_WAGE_ABSOLUTE: 10,
    STAFF_MIN_WAGE_RATIO: 0.50,
    STAFF_MAX_WAGE_RATIO: 2.00,
    CLEANLINESS_PENALTY_PER_LITTER: 6.5,
    CLEANLINESS_NEGATIVE_REVIEW_THRESHOLD: 78,
    LITTER_FINE_AMOUNT: 15,
    MAX_POOP_FINE: 1920,
    MAX_POOP_FINE_DOUBLINGS: 7,
    BAN_STRIKE_THRESHOLD: 4,
    BAN_WINDOW_DAYS: 7,
    MIN_BAN_DURATION_DAYS: 7,
    DOUBLE_ENTRY_BAN_THRESHOLD: 3,
    DOUBLE_ENTRY_MIN_ODDS: 0.35,
    DOUBLE_ENTRY_MAX_ODDS: 0.70,
    DOUBLE_ENTRY_REJECT_WAIT_DAYS: 2,
    DOUBLE_ENTRY_CLEANUP_BONUS: 0.20,
    ONE_YEAR_BAN_DAYS: 365,
    FOURTH_BAN_THRESHOLD: 4,
    STAFF_FEEDBACK_INTERVAL_DAYS: 7,
    DAYS_PER_MONTH: 30,
    MAX_MONTHLY_SUMMARIES: 12,
    CAMERA_ORBIT_SENSITIVITY: 0.14,
    CAMERA_TWIST_SENSITIVITY: 0.40,
    COUNTER_OFFER_STEP: 5,
    MAX_EXTRA_REQUEST: 150,
    MIN_ACCEPTANCE_ODDS: 0.05,
    DEFAULT_ROSTER_SIZE: 24,
    MAX_ROSTER_SIZE: 240,
    PERSONAS: [
      { id: 'VIP_PAMPERER', label: 'VIP Pamperer', delta: 15, factor: 1.30 },
      { id: 'COFFEE_CONNOISSEUR', label: 'Coffee Lover', delta: 5, factor: 1.10 },
      { id: 'AGILITY_ENTHUSIAST', label: 'Agility Fan', delta: 5, factor: 1.05 },
      { id: 'WEEKEND_EXPLORER', label: 'Weekend Walker', delta: 0, factor: 1.00 },
      { id: 'BUDGET_NEIGHBOR', label: 'Budget Neighbor', delta: -5, factor: 0.80 }
    ],
    APPEAL_MESSAGES: [
      'I bought a 500-pack of poop bags—please let {dog} back into the park!',
      '{dog} stares at the park gate every morning. I promise to scoop every single time!',
      'Lesson learned! I\'ll keep biodegradable bags clipped to {dog}\'s leash from now on.',
      'I\'m really sorry for walking away before. {dog} misses their friends here so much!',
      'No more forgetting bags—I\'ll be the tidiest owner in the park if {dog} can return.',
      'Please give us a second chance! {dog} hasn\'t stopped whining since we got banned.'
    ]
  };

  function triggerHaptic(kind = 'tap') {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        const ms = kind === 'warning' || kind === 'error' ? [18, 28, 18] : kind === 'medium' ? 16 : 8;
        navigator.vibrate(ms);
      }
    } catch (_) {}
  }

  function computeCleanliness(park) {
    const count = (park.litter || []).length;
    return Math.max(0, Math.min(100, 100 - count * ENFORCEMENT.CLEANLINESS_PENALTY_PER_LITTER));
  }

  function workingAttractionCount(park) {
    return (park.structures || []).filter((s) => {
      const def = CATALOG.STRUCTURES[s.type];
      return def && def.subcat === 'DOG_ATTRACTION' && !s.isBroken;
    }).length;
  }

  // ---------- MEGA-PARK CROWD SCALING ENGINE ----------
  const CROWD_SIZE_PRESETS = {
    AUTO: { id: 'AUTO', label: 'Auto', desc: 'Adapts ceiling to device capability' },
    COZY: { id: 'COZY', label: 'Cozy (36)', cap: 36, desc: 'Lighter crowds for maximum battery & FPS' },
    BUSY: { id: 'BUSY', label: 'Busy (75)', cap: 75, desc: 'Bustling crowds with smooth performance' },
    MEGA: { id: 'MEGA', label: 'Mega (120)', cap: 120, desc: 'Full 120-guest mega-park festival crowds' }
  };

  const CROWD_MILESTONES = [
    { tier: 1, stars: 2.0, title: 'Neighborhood Favorite' },
    { tier: 2, stars: 3.0, title: 'Regional Hotspot' },
    { tier: 3, stars: 4.0, title: 'Premier Destination' },
    { tier: 4, stars: 5.0, title: 'Barkitect Mega-Park' }
  ];

  const CROWD_MIN_CAP = 10;
  const CROWD_HARD_MAX_CAP = 120;

  function resolveCrowdSizeCeiling(preset) {
    const key = typeof preset === 'string' ? preset.trim().toUpperCase() : 'AUTO';
    if (key === 'COZY') return CROWD_SIZE_PRESETS.COZY.cap;
    if (key === 'BUSY') return CROWD_SIZE_PRESETS.BUSY.cap;
    if (key === 'MEGA') return CROWD_SIZE_PRESETS.MEGA.cap;
    // AUTO: choose 75 on lower-RAM / low-core mobile devices, 120 on capable phones/tablets/desktops
    try {
      if (typeof navigator !== 'undefined' && navigator) {
        const mem = typeof navigator.deviceMemory === 'number' ? navigator.deviceMemory : null;
        const cores = typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : null;
        if ((mem !== null && mem <= 4) || (cores !== null && cores <= 4)) return 75;
        const isSmallTouch = typeof navigator.maxTouchPoints === 'number' && navigator.maxTouchPoints > 0
          && typeof window !== 'undefined'
          && Math.min(window.innerWidth || 999, window.innerHeight || 999) <= 500;
        if (isSmallTouch && (mem === null || mem < 6)) return 75;
      }
    } catch (_) {}
    return CROWD_HARD_MAX_CAP;
  }

  function countOperationalStructures(park) {
    return ((park && park.structures) || []).filter((s) => {
      if (!s || s.isBroken) return false;
      const def = CATALOG.STRUCTURES[s.type];
      if (def && def.requiresAttendant && !s.assignedAttendantId) return false;
      return true;
    }).length;
  }

  function computeCrowdMilestoneTier(rating) {
    const r = Number(rating) || 1.0;
    let tier = 0;
    for (const m of CROWD_MILESTONES) {
      if (r >= m.stars) tier = m.tier;
    }
    return tier;
  }

  function computeParkGuestCapacity(park, presetOverride) {
    const base = 8;
    const rating = Math.max(0.5, Math.min(5.0, Number(park && park.rating) || 1.0));
    const ratingBonus = Math.floor(rating * 10) + (rating >= 4.0 ? 4 : 0) + (rating >= 5.0 ? 6 : 0);
    const plotCount = Math.max(1, Math.min(9, Array.isArray(park && park.ownedPlots) ? park.ownedPlots.length : 1));
    const plotBonus = (plotCount - 1) * 4;
    const operationalCount = countOperationalStructures(park);
    const structureBonus = Math.min(20, operationalCount);
    const potentialCap = Math.max(CROWD_MIN_CAP, Math.min(CROWD_HARD_MAX_CAP, base + ratingBonus + plotBonus + structureBonus));

    const rawPreset = typeof presetOverride === 'string'
      ? presetOverride.trim().toUpperCase()
      : ((typeof state !== 'undefined' && state && state.crowdSizePreset) ? String(state.crowdSizePreset).trim().toUpperCase() : 'AUTO');
    const preset = CROWD_SIZE_PRESETS[rawPreset] ? rawPreset : 'AUTO';
    const presetCeiling = resolveCrowdSizeCeiling(preset);
    const effectiveCap = Math.max(CROWD_MIN_CAP, Math.min(potentialCap, presetCeiling));
    const isThrottledBySetting = potentialCap > presetCeiling;
    const nextMilestone = CROWD_MILESTONES.find((m) => rating < m.stars) || null;

    return {
      base,
      ratingBonus,
      plotBonus,
      plotCount,
      structureBonus,
      operationalCount,
      potentialCap,
      presetCeiling,
      effectiveCap,
      preset,
      isThrottledBySetting,
      nextMilestone
    };
  }

  function computeDynamicLitterCap(park) {
    const guestCount = Array.isArray(park && park.visitors) ? park.visitors.length : 0;
    const plotCount = Math.max(1, Array.isArray(park && park.ownedPlots) ? park.ownedPlots.length : 1);
    return Math.max(24, Math.min(56, 24 + Math.max(0, Math.floor((guestCount - 28) * 0.28)) + Math.max(0, plotCount - 1) * 2));
  }

  function enforceCrowdCapGracefully(park, targetCap) {
    if (!park || !Array.isArray(park.visitors)) return 0;
    const cap = Math.max(CROWD_MIN_CAP, Math.trunc(Number(targetCap) || CROWD_HARD_MAX_CAP));
    const nonLeaving = park.visitors.filter((v) => v && v.activity !== 'LEAVING');
    let excess = nonLeaving.length - cap;
    if (excess <= 0) return 0;

    let transitioned = 0;
    // Prefer gently sending roaming/walking/queuing guests home first; leave riding dogs to finish
    for (let i = park.visitors.length - 1; i >= 0 && excess > 0; i--) {
      const v = park.visitors[i];
      if (!v || v.activity === 'LEAVING' || v.activity === 'PLAYING') continue;
      if (BallLauncherFetch && v.fetchState) BallLauncherFetch.cancelFetchForVisitor(park, v);
      v.activity = 'LEAVING';
      v.stayTimer = 0;
      v.departureReason = 'CROWD_CAP';
      v.targetStructId = null;
      v.activeRideStructureId = null;
      v.queueStructureId = null;
      v.queueSlotIndex = -1;
      v.queueWaitSec = 0;
      v.queueStallSec = 0;
      if (navCache && park.entranceTile) {
        const exitGoals = ParkNav.entranceFootprint(park.entranceTile).tiles;
        const exitPath = ParkNav.findPath(navCache, park, Math.floor(v.fx), Math.floor(v.fy), exitGoals);
        v.path = exitPath ? exitPath.slice(1) : [];
      } else {
        v.path = [];
      }
      excess--;
      transitioned++;
    }
    return transitioned;
  }

  function checkCrowdRatingMilestone(park) {
    if (!park || (typeof state !== 'undefined' && state && state.isBootLoading)) return null;
    const currentTier = computeCrowdMilestoneTier(park.rating);
    const prevTier = typeof park.highestCrowdMilestone === 'number' ? park.highestCrowdMilestone : 0;
    if (currentTier <= prevTier) return null;
    park.highestCrowdMilestone = currentTier;
    const achieved = CROWD_MILESTONES.find((m) => m.tier === currentTier);
    if (!achieved) return null;
    const capInfo = computeParkGuestCapacity(park);
    const capText = capInfo.isThrottledBySetting
      ? `Cap ${capInfo.effectiveCap} (${capInfo.potentialCap} potential)`
      : `Guest capacity is now ${capInfo.effectiveCap}`;
    showToast(`🐾 ${formatBarksRating(achieved.stars)} ${achieved.title}! ${capText}.`);
    triggerHaptic('medium');
    return achieved;
  }

  function fairAdmissionFee(park) {
    const theme = CATALOG.PARKS[park.parkId] || CATALOG.PARKS.NEIGHBORHOOD_MEADOW;
    const raw = (ENFORCEMENT.ADMISSION_FAIR_BASE +
      (park.rating || 1.0) * ENFORCEMENT.ADMISSION_FAIR_RATING_WEIGHT +
      workingAttractionCount(park) * ENFORCEMENT.ADMISSION_FAIR_ATTRACTION_WEIGHT) *
      (theme.admissionToleranceMultiplier || 1.0);
    return Math.max(1, Math.floor(raw));
  }

  function evaluateAdmissionFeedback(park) {
    const attrCount = workingAttractionCount(park);
    const fairPrice = fairAdmissionFee(park);
    const maxSlightly = Math.floor(fairPrice * ENFORCEMENT.ADMISSION_TURN_AWAY_MULTIPLIER);
    const attrNoun = attrCount === 1 ? '1 attraction' : `${attrCount} attractions`;
    const ratingStr = formatBarksRating(park.rating || 1.0);
    const fee = park.admissionFee || 0;
    let label = 'Fair Price';
    let tone = 'green';
    let reason = '';
    if (fee === 0) {
      label = 'Great Value';
      reason = `Free gate draws maximum foot traffic! Earn revenue via rides & snacks (Fair ~ $${fairPrice}).`;
    } else if (fee <= Math.max(1, Math.round(fairPrice * 0.85))) {
      label = 'Great Value';
      reason = `Great value gate for ${attrNoun} & ${ratingStr} rating — guests love the deal (Fair ~ $${fairPrice}).`;
    } else if (fee <= fairPrice) {
      label = 'Fair Price';
      reason = `Fair entry price for ${attrNoun} & ${ratingStr} park rating (Fair ~ $${fairPrice}).`;
    } else if (fee <= maxSlightly) {
      label = 'Slightly Pricey';
      tone = 'gold';
      reason = `Gate ($${fee}) feels steep for ${attrNoun} — add attractions or aim near $${fairPrice}.`;
    } else {
      label = 'Overpriced';
      tone = 'coral';
      reason = `Park entry ($${fee}) feels too expensive for ${attrNoun} — guests turn away above $${maxSlightly} (Fair ~ $${fairPrice}).`;
    }
    const isBargain = fee === 0 || fee <= Math.max(1, Math.round(fairPrice * 0.85));
    return {
      fairPrice,
      fairFee: fairPrice,
      attrCount,
      rides: attrCount,
      label,
      badge: label,
      tone,
      badgeCls: tone,
      reason,
      isBargain,
      isOverpriced: fee > maxSlightly && fee > 2
    };
  }

  // ---------- TIER-PROPORTIONAL RIDE & CONCESSION PRICING ENGINE (1:1 WITH RidePricingEngine.kt) ----------
  function maxRefPriceForType(type) {
    const def = CATALOG.STRUCTURES[type];
    if (!def) return 50;
    if (def.isPaidRide) return Math.max(def.maxPrice || 40, 60);
    if (def.isConcession) return Math.max(def.maxPrice || 35, 50);
    return def.maxPrice || 40;
  }

  function calculateTierPrice(refPriceOrPolicy, targetTier, refTier) {
    let refPrice = refPriceOrPolicy;
    let resolvedRefTier = refTier;
    if (refPriceOrPolicy && typeof refPriceOrPolicy === 'object') {
      refPrice = refPriceOrPolicy.referencePrice;
      resolvedRefTier = refPriceOrPolicy.explicitTier5 ? 5 : (refPriceOrPolicy.anchorTier || 1);
    }
    const clampedRef = Math.max(0, Math.round(Number(refPrice) || 0));
    if (clampedRef === 0) return 0;
    const t = Math.max(1, Math.min(5, Number(targetTier) || 1));
    const r = Math.max(1, Math.min(5, Number(resolvedRefTier) || 1));
    return Math.max(1, Math.round((clampedRef * t) / r));
  }

  function highestOwnedTier(park, type) {
    let best = 0;
    for (const s of park.structures || []) {
      if (s.type === type && (s.tier || 1) > best) best = s.tier || 1;
    }
    return best;
  }

  function defaultPolicyForType(park, type) {
    const def = CATALOG.STRUCTURES[type];
    const matching = (park.structures || []).filter((s) => s.type === type);
    const maxTier = matching.reduce((m, s) => Math.max(m, s.tier || 1), 1);
    const step = def && def.isConcession ? ENFORCEMENT.CONCESSION_FAIR_TIER_STEP : ENFORCEMENT.RIDE_FAIR_TIER_STEP;
    const topMatches = matching.filter((s) => (s.tier || 1) === maxTier);
    const existingTop = topMatches.length > 0 ? topMatches.reduce((m, s) => Math.max(m, s.price || 0), 0) : null;
    const baseRef = existingTop !== null && existingTop > 0
      ? existingTop
      : Math.round(((def && def.defaultPrice) || 8) * (1 + (maxTier - 1) * step));
    return {
      referencePrice: Math.max(0, Math.min(maxRefPriceForType(type), baseRef)),
      anchorTier: Math.max(1, Math.min(5, maxTier)),
      explicitTier5: maxTier >= 5
    };
  }

  function effectivePricePolicy(park, type) {
    const def = CATALOG.STRUCTURES[type];
    if (!def) return { referencePrice: 0, anchorTier: 1, explicitTier5: false };
    const map = def.isPaidRide ? (park.ridePricePolicies || {}) : (park.concessionPricePolicies || {});
    const existing = map[type];
    if (existing) {
      const maxOwned = highestOwnedTier(park, type);
      const anchor = existing.explicitTier5 ? 5 : Math.max(1, Math.min(5, Math.max(existing.anchorTier || 1, maxOwned)));
      return {
        referencePrice: Math.max(0, Math.min(maxRefPriceForType(type), existing.referencePrice)),
        anchorTier: anchor,
        explicitTier5: !!existing.explicitTier5
      };
    }
    return defaultPolicyForType(park, type);
  }

  function syncAllParkPrices(park) {
    if (!park.ridePricePolicies) park.ridePricePolicies = {};
    if (!park.concessionPricePolicies) park.concessionPricePolicies = {};
    for (const s of park.structures || []) {
      const def = CATALOG.STRUCTURES[s.type];
      if (!def) continue;
      if (def.isPaidRide) {
        if (!park.ridePricePolicies[s.type]) park.ridePricePolicies[s.type] = defaultPolicyForType(park, s.type);
        const pol = effectivePricePolicy(park, s.type);
        park.ridePricePolicies[s.type] = pol;
        s.price = calculateTierPrice(pol.referencePrice, s.tier || 1, pol.explicitTier5 ? 5 : pol.anchorTier);
      } else if (def.isConcession) {
        if (!park.concessionPricePolicies[s.type]) park.concessionPricePolicies[s.type] = defaultPolicyForType(park, s.type);
        const pol = effectivePricePolicy(park, s.type);
        park.concessionPricePolicies[s.type] = pol;
        s.price = calculateTierPrice(pol.referencePrice, s.tier || 1, pol.explicitTier5 ? 5 : pol.anchorTier);
      }
    }
  }

  function setTypeReferencePrice(park, type, newRefPrice) {
    const def = CATALOG.STRUCTURES[type];
    if (!def || (!def.isPaidRide && !def.isConcession)) return;
    const mapKey = def.isPaidRide ? 'ridePricePolicies' : 'concessionPricePolicies';
    if (!park[mapKey]) park[mapKey] = {};
    const prev = park[mapKey][type];
    const maxOwned = highestOwnedTier(park, type);
    const explicitT5 = (prev && prev.explicitTier5) || maxOwned >= 5;
    const refTier = explicitT5 ? 5 : Math.max(1, maxOwned);
    const clamped = Math.max(0, Math.min(maxRefPriceForType(type), Math.round(newRefPrice)));
    park[mapKey][type] = { referencePrice: clamped, anchorTier: refTier, explicitTier5: explicitT5 };
    syncAllParkPrices(park);
  }

  function onStructureAddedOrUpgraded(park, type, newTier) {
    const def = CATALOG.STRUCTURES[type];
    if (!def || (!def.isPaidRide && !def.isConcession)) return;
    const mapKey = def.isPaidRide ? 'ridePricePolicies' : 'concessionPricePolicies';
    if (!park[mapKey]) park[mapKey] = {};
    const prev = park[mapKey][type];
    if (!prev) {
      park[mapKey][type] = defaultPolicyForType(park, type);
    } else if (!prev.explicitTier5 && newTier > prev.anchorTier) {
      const scaled = prev.referencePrice === 0
        ? 0
        : Math.max(1, Math.min(maxRefPriceForType(type), Math.round((prev.referencePrice * newTier) / Math.max(1, prev.anchorTier))));
      park[mapKey][type] = {
        referencePrice: scaled,
        anchorTier: Math.max(1, Math.min(5, newTier)),
        explicitTier5: newTier >= 5
      };
    }
    syncAllParkPrices(park);
  }

  function evaluateStructurePriceValue(park, typeOrStruct, tier, price) {
    let type = typeOrStruct;
    let resolvedTier = tier;
    let resolvedPrice = price;
    if (typeOrStruct && typeof typeOrStruct === 'object') {
      type = typeOrStruct.type;
      resolvedTier = typeOrStruct.tier;
      resolvedPrice = typeOrStruct.price;
    }
    const def = CATALOG.STRUCTURES[type];
    // Free play attractions and free amenities are never billed or price-evaluated
    if (!def || (!def.isPaidRide && !def.isConcession)) return null;

    const theme = CATALOG.PARKS[park.parkId] || CATALOG.PARKS.NEIGHBORHOOD_MEADOW;
    const clampedTier = Math.max(1, Math.min(5, Number(resolvedTier) || 1));
    const isCon = !!def.isConcession;
    const step = isCon ? ENFORCEMENT.CONCESSION_FAIR_TIER_STEP : ENFORCEMENT.RIDE_FAIR_TIER_STEP;
    const overMult = isCon ? ENFORCEMENT.CONCESSION_OVERPRICED_MULTIPLIER : ENFORCEMENT.RIDE_OVERPRICED_MULTIPLIER;
    const fairRaw = (def.defaultPrice || 8) * (1 + (clampedTier - 1) * step) * (theme.admissionToleranceMultiplier || 1.0);
    const fairInt = Math.max(1, Math.round(fairRaw));
    const maxSlightly = Math.max(fairInt + 1, Math.floor(fairRaw * overMult));
    const excLabels = ['basic Tier 1 excitement', 'Tier 2 excitement', 'strong Tier 3 thrills', 'high Tier 4 thrills', 'top Tier 5 excitement'];
    const excLabel = excLabels[clampedTier - 1];
    const itemNoun = type === 'TREAT_STAND' ? 'snack' : type === 'COFFEE_CART' ? 'brew' : type === 'DOG_WASH' ? 'spa wash' : 'item';
    const safePrice = Number.isFinite(Number(resolvedPrice)) ? Math.max(0, Math.round(Number(resolvedPrice))) : (def.defaultPrice || 0);

    const makeResult = (label, tone, isBargain, isOverpriced, reason) => ({
      label,
      badge: label,
      tone,
      badgeCls: tone,
      fairPrice: fairInt,
      isBargain,
      isOverpriced,
      reason
    });

    if (safePrice === 0) {
      return makeResult(
        'Great Value', 'green', true, false,
        isCon
          ? `Free ${itemNoun}! Guests are thrilled, though Tier ${clampedTier} easily supports ~$${fairInt}.`
          : `Free ride! Huge fun boost, though guests will gladly pay ~$${fairInt} for ${excLabel}.`
      );
    }
    if (safePrice <= Math.max(1, Math.round(fairRaw * 0.85))) {
      return makeResult(
        'Great Value', 'green', true, false,
        isCon
          ? `Great value Tier ${clampedTier} ${itemNoun} ($${safePrice}) — guests buy eagerly (Fair ~$${fairInt}).`
          : `Great value ticket ($${safePrice}) for ${excLabel} — fair ~$${fairInt}.`
      );
    }
    if (safePrice <= Math.max(fairInt, Math.round(fairRaw * 1.12))) {
      return makeResult(
        'Fair Price', 'green', false, false,
        isCon
          ? `Fair Tier ${clampedTier} ${itemNoun} price ($${safePrice}) (Fair ~$${fairInt}).`
          : `Well-priced ($${safePrice}) for ${excLabel} (Fair ~$${fairInt}).`
      );
    }
    if (safePrice <= maxSlightly) {
      return makeResult(
        'Slightly Pricey', 'gold', false, false,
        isCon
          ? `A bit pricey ($${safePrice}) for Tier ${clampedTier} quality — upgrade stall or aim near $${fairInt}.`
          : `Slightly pricey ($${safePrice}) for ${excLabel} — upgrade tier or trim near $${fairInt}.`
      );
    }
    return makeResult(
      'Overpriced', 'coral', false, true,
      isCon
        ? `Too expensive ($${safePrice}) for a Tier ${clampedTier} ${itemNoun} — guests skip above $${maxSlightly} (Fair ~$${fairInt}).`
        : `Ticket ($${safePrice}) is too high for ${excLabel} — budget guests walk away above $${maxSlightly} (Fair ~$${fairInt}).`
    );
  }

  function calculateSameDayPoopFine(profile, currentDay) {
    const prevToday = (profile && profile.dailyOffenseDay === currentDay) ? Math.max(0, profile.dailyOffenseCount || 0) : 0;
    const doublings = Math.min(ENFORCEMENT.MAX_POOP_FINE_DOUBLINGS, prevToday);
    return Math.min(ENFORCEMENT.MAX_POOP_FINE, ENFORCEMENT.LITTER_FINE_AMOUNT * (1 << doublings));
  }

  function getPersonaInfo(id) {
    return ENFORCEMENT.PERSONAS.find((p) => p.id === id) || ENFORCEMENT.PERSONAS[3];
  }

  function createRandomGuestProfile(parkId, idx = 0) {
    const roll = Math.random();
    const scoopDiligence = roll < 0.34
      ? 0.14 + Math.random() * 0.22
      : roll < 0.72
        ? 0.44 + Math.random() * 0.24
        : 0.72 + Math.random() * 0.18;
    const persona = parkId === 'DOWNTOWN_ROOFTOP' && Math.random() < 0.42
      ? 'VIP_PAMPERER'
      : ENFORCEMENT.PERSONAS[Math.floor(Math.random() * ENFORCEMENT.PERSONAS.length)].id;
    return {
      profileId: `gp_${parkId}_${idx}_${uid('p')}`,
      ownerName: CATALOG.OWNER_NAMES[Math.floor(Math.random() * CATALOG.OWNER_NAMES.length)],
      dogName: CATALOG.DOG_NAMES[Math.floor(Math.random() * CATALOG.DOG_NAMES.length)],
      breed: CATALOG.BREEDS[Math.floor(Math.random() * CATALOG.BREEDS.length)],
      dogSize: Math.random() < 0.45 ? 'SMALL' : 'LARGE',
      ownerPersona: persona,
      coatIdx: Math.floor(Math.random() * 8),
      shirtIdx: Math.floor(Math.random() * 7),
      skinToneIndex: Math.floor(Math.random() * 8),
      hairStyleIndex: Math.floor(Math.random() * 5),
      perkedEars: Math.random() < 0.5,
      scoopDiligence,
      fineDays: [],
      offenseDays: [],
      totalFinesCount: 0,
      totalFinesPaid: 0,
      timesBanned: 0,
      dailyOffenseDay: 0,
      dailyOffenseCount: 0
    };
  }

  function createInitialGuestRoster(parkId, count = ENFORCEMENT.DEFAULT_ROSTER_SIZE) {
    const list = [];
    for (let i = 0; i < count; i++) list.push(createRandomGuestProfile(parkId, i));
    return list;
  }

  function recentFinesCount(profile, currentDay) {
    if (!profile || !Array.isArray(profile.fineDays)) return 0;
    const windowStart = currentDay - (ENFORCEMENT.BAN_WINDOW_DAYS - 1);
    return profile.fineDays.filter((d) => d >= windowStart).length;
  }

  function selectEligibleProfile(park) {
    if (!Array.isArray(park.guestProfiles) || park.guestProfiles.length === 0) {
      park.guestProfiles = createInitialGuestRoster(park.parkId);
    }
    const inParkIds = new Set((park.visitors || []).map((v) => v.profileId));
    const bannedIds = new Set((park.bannedGuests || []).map((b) => b.profileId));
    const eligible = park.guestProfiles.filter((gp) => !inParkIds.has(gp.profileId) && !bannedIds.has(gp.profileId));
    if (eligible.length > 0) {
      return eligible[Math.floor(Math.random() * eligible.length)];
    }
    const fresh = createRandomGuestProfile(park.parkId, park.guestProfiles.length);
    if (park.guestProfiles.length < ENFORCEMENT.MAX_ROSTER_SIZE) {
      park.guestProfiles.push(fresh);
    }
    return fresh;
  }

  function shouldGuestScoop(profile, nearWasteStation) {
    const base = profile && typeof profile.scoopDiligence === 'number' ? profile.scoopDiligence : 0.45;
    const eff = Math.max(0.10, Math.min(0.94, base + (nearWasteStation ? 0.28 : 0)));
    return Math.random() < eff;
  }

  function recordLitterFine(park, visitor, currentDay) {
    const windowStart = currentDay - (ENFORCEMENT.BAN_WINDOW_DAYS - 1);
    if (!Array.isArray(park.guestProfiles)) park.guestProfiles = [];
    if (!Array.isArray(park.bannedGuests)) park.bannedGuests = [];
    let profile = park.guestProfiles.find((gp) => gp.profileId === visitor.profileId);
    if (!profile) {
      profile = {
        profileId: visitor.profileId || `gp_dyn_${visitor.id}`,
        ownerName: visitor.ownerName,
        dogName: visitor.dogName,
        breed: visitor.breed,
        dogSize: visitor.dogSize,
        ownerPersona: visitor.ownerPersona || 'WEEKEND_EXPLORER',
        coatIdx: visitor.coatIdx || 0,
        shirtIdx: visitor.shirtIdx || 0,
        skinToneIndex: visitor.skinToneIndex || 0,
        hairStyleIndex: visitor.hairStyleIndex || 0,
        perkedEars: !!visitor.perkedEars,
        scoopDiligence: 0.35,
        fineDays: [],
        offenseDays: [],
        totalFinesCount: 0,
        totalFinesPaid: 0,
        timesBanned: 0,
        dailyOffenseDay: 0,
        dailyOffenseCount: 0
      };
      visitor.profileId = profile.profileId;
      park.guestProfiles.push(profile);
    }
    const fineAmount = calculateSameDayPoopFine(profile, currentDay);
    if (profile.dailyOffenseDay === currentDay) {
      profile.dailyOffenseCount = (profile.dailyOffenseCount || 0) + 1;
    } else {
      profile.dailyOffenseDay = currentDay;
      profile.dailyOffenseCount = 1;
    }
    profile.fineDays = (profile.fineDays || []).filter((d) => d >= windowStart);
    profile.fineDays.push(currentDay);
    if (!Array.isArray(profile.offenseDays)) profile.offenseDays = [...profile.fineDays.slice(0, -1)];
    profile.offenseDays.push(currentDay);
    if (profile.offenseDays.length > 24) profile.offenseDays = profile.offenseDays.slice(-24);
    const weeklyStrikes = profile.fineDays.length;
    const shouldBan = weeklyStrikes >= ENFORCEMENT.BAN_STRIKE_THRESHOLD;
    profile.totalFinesCount = (profile.totalFinesCount || 0) + 1;
    profile.totalFinesPaid = (profile.totalFinesPaid || 0) + fineAmount;
    park.totalFinesCollected = (park.totalFinesCollected || 0) + fineAmount;

    let newlyBanned = false;
    let bannedRecord = null;
    if (shouldBan) {
      profile.timesBanned = (profile.timesBanned || 0) + 1;
      const needsEscalation = profile.timesBanned >= ENFORCEMENT.FOURTH_BAN_THRESHOLD;
      if (!park.bannedGuests.some((b) => b.profileId === profile.profileId)) {
        bannedRecord = {
          profileId: profile.profileId,
          ownerName: profile.ownerName,
          dogName: profile.dogName,
          breed: profile.breed,
          dogSize: profile.dogSize,
          ownerPersona: profile.ownerPersona || 'WEEKEND_EXPLORER',
          coatIdx: profile.coatIdx || 0,
          shirtIdx: profile.shirtIdx || 0,
          bannedDay: currentDay,
          offensesCount: weeklyStrikes,
          lifetimeOffensesCount: profile.totalFinesCount,
          offenseDays: [...profile.offenseDays],
          timesBanned: profile.timesBanned,
          totalFinesPaid: profile.totalFinesPaid,
          appealCooldownSec: 55 + Math.random() * 40,
          activeAppeal: null,
          minAppealEligibleDay: currentDay + ENFORCEMENT.MIN_BAN_DURATION_DAYS,
          sentenceType: 'STANDARD',
          banExpiresDay: null,
          needsEscalationDecision: needsEscalation
        };
        park.bannedGuests.unshift(bannedRecord);
        newlyBanned = true;
        if (needsEscalation) {
          park.pendingBanEscalationProfileId = profile.profileId;
        }
      }
    }
    return { fineAmount, weeklyStrikes, newlyBanned, bannedRecord };
  }

  function daysUntilAppealEligible(rec, currentDay) {
    if (!rec) return 0;
    const minDay = typeof rec.minAppealEligibleDay === 'number' && rec.minAppealEligibleDay > 0
      ? rec.minAppealEligibleDay
      : (rec.bannedDay || 1) + ENFORCEMENT.MIN_BAN_DURATION_DAYS;
    return Math.max(0, minDay - currentDay);
  }

  function applyFourthBanSentence(park, profileId, sentenceType, currentDay) {
    const rec = (park.bannedGuests || []).find((r) => r.profileId === profileId);
    if (!rec) {
      park.pendingBanEscalationProfileId = null;
      return null;
    }
    rec.sentenceType = sentenceType === 'LIFETIME' ? 'LIFETIME' : 'ONE_YEAR';
    rec.banExpiresDay = rec.sentenceType === 'ONE_YEAR' ? (currentDay + ENFORCEMENT.ONE_YEAR_BAN_DAYS) : null;
    rec.needsEscalationDecision = false;
    rec.activeAppeal = null;
    rec.appealCooldownSec = 99999;
    park.pendingBanEscalationProfileId = null;
    return rec;
  }

  function createReentryAppeal(rec, currentDay, parkRating) {
    const pInfo = getPersonaInfo(rec.ownerPersona);
    const rawBase = 30 + pInfo.delta + Math.round(parkRating * 4) + Math.floor(Math.random() * 3) * 5;
    const baseOffer = Math.max(25, Math.min(65, Math.round(rawBase / 5) * 5));
    const tmpl = ENFORCEMENT.APPEAL_MESSAGES[Math.floor(Math.random() * ENFORCEMENT.APPEAL_MESSAGES.length)];
    return {
      appealId: uid('app'),
      baseOffer,
      message: tmpl.replace('{dog}', rec.dogName),
      submittedDay: currentDay
    };
  }

  function tickBannedAppeals(park, dt, dayRolledOver, currentDay) {
    if (!Array.isArray(park.bannedGuests) || park.bannedGuests.length === 0) return [];
    const newlySubmitted = [];
    for (let i = park.bannedGuests.length - 1; i >= 0; i--) {
      const rec = park.bannedGuests[i];
      if (rec.sentenceType === 'ONE_YEAR' && typeof rec.banExpiresDay === 'number' && currentDay >= rec.banExpiresDay) {
        park.bannedGuests.splice(i, 1);
        const prof = (park.guestProfiles || []).find((gp) => gp.profileId === rec.profileId);
        if (prof) prof.fineDays = [];
        continue;
      }
      if (rec.sentenceType === 'LIFETIME' || rec.sentenceType === 'ONE_YEAR' || rec.needsEscalationDecision) continue;
      if (daysUntilAppealEligible(rec, currentDay) > 0) continue;
      if (rec.activeAppeal) continue;
      const dayJump = dayRolledOver ? 28 : 0;
      rec.appealCooldownSec = (rec.appealCooldownSec || 60) - dt - dayJump;
      if (rec.appealCooldownSec <= 0) {
        rec.appealCooldownSec = 0;
        rec.activeAppeal = createReentryAppeal(rec, currentDay, park.rating || 1.0);
        newlySubmitted.push(rec);
      }
    }
    return newlySubmitted;
  }

  function calculateAcceptanceOdds(baseOffer, requestedFee, parkRating, personaId) {
    const extra = Math.max(0, requestedFee - baseOffer);
    if (extra === 0) return 1.0;
    const pInfo = getPersonaInfo(personaId);
    const ratingFactor = Math.max(0.85, Math.min(1.25, 0.85 + (parkRating || 1.0) * 0.08));
    const scale = Math.max(25, baseOffer) * 0.85 * pInfo.factor * ratingFactor;
    const raw = Math.exp(-(extra / scale));
    return Math.max(ENFORCEMENT.MIN_ACCEPTANCE_ODDS, Math.min(1.0, raw));
  }

  function calculateDoubleEntryOdds(parkRating, personaId) {
    const pInfo = getPersonaInfo(personaId);
    const personaDelta = (pInfo.factor - 0.80) * 0.36;
    const ratingDelta = Math.max(0, Math.min(4.0, (parkRating || 1.0) - 1.0)) * 0.035;
    const raw = 0.36 + personaDelta + ratingDelta;
    return Math.max(ENFORCEMENT.DOUBLE_ENTRY_MIN_ODDS, Math.min(ENFORCEMENT.DOUBLE_ENTRY_MAX_ODDS, raw));
  }

  function calculateCombinedAppealOdds(baseOffer, requestedFee, parkRating, personaId, requireDoubleEntry = false) {
    const feeOdds = calculateAcceptanceOdds(baseOffer, requestedFee, parkRating, personaId);
    if (!requireDoubleEntry) return feeOdds;
    const doubleOdds = calculateDoubleEntryOdds(parkRating, personaId);
    return Math.max(ENFORCEMENT.MIN_ACCEPTANCE_ODDS, Math.min(ENFORCEMENT.DOUBLE_ENTRY_MAX_ODDS, feeOdds * doubleOdds));
  }

  function resolveAppealOffer(park, profileId, requestedFee, requireDoubleEntry = false) {
    const idx = (park.bannedGuests || []).findIndex((r) => r.profileId === profileId);
    if (idx < 0) return { accepted: false, feeCollected: 0, message: 'Appeal no longer available.' };
    const rec = park.bannedGuests[idx];
    const appeal = rec.activeAppeal;
    if (!appeal) return { accepted: false, feeCollected: 0, message: `No active appeal for ${rec.ownerName}.` };

    const prof = (park.guestProfiles || []).find((gp) => gp.profileId === profileId);
    const bans = Math.max(rec.timesBanned || 1, prof ? (prof.timesBanned || 0) : 1);
    const applyDouble = !!requireDoubleEntry && bans >= ENFORCEMENT.DOUBLE_ENTRY_BAN_THRESHOLD && !(prof && prof.permanentDoubleEntry);

    const fee = Math.max(appeal.baseOffer, Math.min(appeal.baseOffer + ENFORCEMENT.MAX_EXTRA_REQUEST, Math.round(requestedFee)));
    const odds = calculateCombinedAppealOdds(appeal.baseOffer, fee, park.rating, rec.ownerPersona, applyDouble);
    const accepted = (!applyDouble && fee <= appeal.baseOffer) || Math.random() <= odds;
    if (accepted) {
      park.bannedGuests.splice(idx, 1);
      if (prof) {
        prof.fineDays = [];
        if (applyDouble) {
          prof.permanentDoubleEntry = true;
          prof.scoopDiligence = Math.min(1.0, (prof.scoopDiligence ?? 0.4) + ENFORCEMENT.DOUBLE_ENTRY_CLEANUP_BONUS);
        } else {
          prof.scoopDiligence = Math.min(0.92, (prof.scoopDiligence || 0.4) + 0.14);
        }
      }
      state.cash += fee;
      park.todayIncome.fines = (park.todayIncome.fines || 0) + fee;
      park.totalBanFeesCollected = (park.totalBanFeesCollected || 0) + fee;
      const entFp = ParkNav.entranceFootprint(park.entranceTile);
      addPopup(
        park,
        entFp.centerX,
        entFp.centerY,
        applyDouble ? `+$${fee} • 2× Entry Deal` : `+$${fee} Ban Lifted`,
        applyDouble ? '#f4b942' : '#4ade80'
      );
      return {
        accepted: true,
        feeCollected: fee,
        appliedDoubleEntry: applyDouble,
        message: applyDouble
          ? `${rec.ownerName} accepted $${fee} & permanent 2× entry! (+20% pet cleanup diligence)`
          : `${rec.ownerName} agreed to $${fee}! ${rec.dogName} is welcome back.`
      };
    } else {
      rec.activeAppeal = null;
      if (applyDouble) {
        rec.minAppealEligibleDay = state.dayNumber + ENFORCEMENT.DOUBLE_ENTRY_REJECT_WAIT_DAYS;
        rec.appealCooldownSec = 10;
        rec.lastRejectionReason = 'DOUBLE_ENTRY';
        return {
          accepted: false,
          feeCollected: 0,
          rejectedDoubleEntry: true,
          retryDay: rec.minAppealEligibleDay,
          message: `${rec.ownerName} refused permanent 2× entry — they can appeal again in ${ENFORCEMENT.DOUBLE_ENTRY_REJECT_WAIT_DAYS} days (Day ${rec.minAppealEligibleDay}).`
        };
      }
      rec.appealCooldownSec = 70 + Math.random() * 45;
      rec.lastRejectionReason = 'FEE';
      return { accepted: false, feeCollected: 0, message: `${rec.ownerName} balked at $${fee} and walked away—still banned!` };
    }
  }

  function declineAppeal(park, profileId) {
    const rec = (park.bannedGuests || []).find((r) => r.profileId === profileId);
    if (!rec) return;
    rec.activeAppeal = null;
    rec.appealCooldownSec = 85 + Math.random() * 45;
  }

  function pardonBannedGuest(park, profileId) {
    const idx = (park.bannedGuests || []).findIndex((r) => r.profileId === profileId);
    if (idx < 0) return null;
    const [rec] = park.bannedGuests.splice(idx, 1);
    const prof = (park.guestProfiles || []).find((gp) => gp.profileId === profileId);
    if (prof) {
      prof.fineDays = [];
      prof.scoopDiligence = Math.min(0.92, (prof.scoopDiligence || 0.4) + 0.10);
    }
    return rec;
  }

  function createPark(parkId, unlocked) {
    const park = {
      parkId,
      unlocked,
      ownedPlots: [{ px: 1, py: 1 }],
      entranceTile: { x: 17, y: 23, rotation: 0, width: 2 },
      admissionFee: 8,
      rating: 1.0,
      highestCrowdMilestone: 0,
      weather: 'SUNNY',
      forecast: ['SUNNY', 'CLOUDY', 'SUNNY'],
      activeEvent: null,
      pathTiles: {},
      fences: {},
      paddocks: [],
      structures: [],
      ridePricePolicies: {},
      concessionPricePolicies: {},
      staff: [],
      visitors: [],
      guestProfiles: createInitialGuestRoster(parkId),
      bannedGuests: [],
      totalFinesCollected: 0,
      totalBanFeesCollected: 0,
      litter: [],
      popups: [],
      socialFeed: [
        {
          id: uid('post'),
          author: 'Amara & Astro',
          handle: '@amara_astro',
          breed: 'Golden Retriever',
          stars: 5,
          topic: 'attractions',
          sentiment: 'rave',
          hashtags: ['#BarkitectPark', '#GoodBoy'],
          hint: 'Add a Water Bowl and agility play zones to keep dogs wagging!',
          text: 'Heard the brand-new dog park just opened its gates! Astro is already doing happy tippy-taps at the entrance.',
          likes: 12,
          liked: false,
          day: 1,
          photoData: null,
          comments: []
        }
      ],
      unreadSocial: 1,
      unreadStaffFeedback: 0,
      payrollQuartersPaidToday: 0,
      blockedStructureIds: [],
      todayIncome: { admission: 0, rides: 0, shops: 0, fines: 0 },
      todayAdmissions: 0,
      todayQueueAbandonments: 0,
      todayEarlyExits: 0,
      todayRefunds: 0,
      todayGrants: 0,
      todayExpense: { wages: 0, upkeep: 0, builds: 0 },
      payrollLog: [],
      staffFeedbackLog: [],
      pendingMonthlySummary: null,
      monthlySummaryHistory: [],
      pendingBanEscalationProfileId: null,
      history: [],
      spawnAccumulator: unlocked ? 2.2 : 0,
      camera: { centerIsoX: 0, centerIsoY: 0, zoom: 1.05, rotationDegrees: 0, pitchDegrees: IsoMath.DEFAULT_PITCH }
    };
    return park;
  }

  function createInitialState() {
    return {
      cash: 0,
      dayNumber: 1,
      dayProgress: 0,
      simSpeed: 0,
      preBuildSpeed: null,
      preMoveSpeed: null,
      preDecisionSpeed: null,
      preMenuSpeed: null,
      prePortraitSpeed: null,
      isPortraitBlocked: false,
      isBootLoading: false,
      elapsedSec: 0,
      activeParkId: 'NEIGHBORHOOD_MEADOW',
      goldenHour: false,
      invertRotation: true,
      oneFingerMode: 'ROTATE',
      muted: false,
      crowdSizePreset: 'AUTO',
      activeTab: 'paths',
      dockExpanded: false,
      railCollapsed: false,
      cameraControlsExpanded: false,
      tutorialStep: 0,
      tutorialViewStep: 0,
      tutorialV2: true,
      tutorialIntroConfirmed: false,
      tutorialAwaitingContinue: false,
      tutorialCompleteNote: null,
      claimedTutorialRewards: [],
      tutorialProgress: {
        pathsPlaced: 0,
        fencesPlaced: 0,
        cameraMoved: false,
        demoBrokenId: null,
        priceAdjusted: false
      },
      tool: { kind: 'inspect' },
      itemRotation: 0,
      ghost: null,
      moveSession: null,
      inspector: null,
      activeModal: null,
      isPhotoMode: false,
      photoFilter: 'none',
      photoGrid: false,
      photoStamp: true,
      savedPhotos: [],
      unreadPhotos: 0,
      aframeFootprintVersion: 2,
      waitingAreaVersion: 1,
      parks: {
        NEIGHBORHOOD_MEADOW: createPark('NEIGHBORHOOD_MEADOW', true),
        LAKESIDE_RETREAT: createPark('LAKESIDE_RETREAT', false),
        DOWNTOWN_ROOFTOP: createPark('DOWNTOWN_ROOFTOP', false)
      }
    };
  }

  // Ephemeral UI filters for modals (not serialized)
  const uiFilters = {
    invCat: 'all',
    staffTab: 'roster',
    staffRole: 'ALL',
    feedMood: 'all',
    feedTopic: 'all',
    visitorFilter: 'ALL',
    visitorLimit: 25
  };

  let state = loadState();
  let navCache = null;
  let deferredInstallPrompt = null;
  let toastTimer = null;

  function normalizeLoadedState(loaded) {
    if (!loaded || !loaded.parks) return createInitialState();
    for (const pk of Object.values(loaded.parks)) {
      if (!pk.camera) pk.camera = { centerIsoX: 0, centerIsoY: 0, zoom: 1.05, rotationDegrees: 0, pitchDegrees: IsoMath.DEFAULT_PITCH };
      if (typeof pk.camera.pitchDegrees !== 'number') {
        pk.camera.pitchDegrees = IsoMath.DEFAULT_PITCH;
        if (Math.abs(pk.camera.centerIsoY || 0) > 260) pk.camera.centerIsoY = 0;
      }
      pk.admissionFee = Math.max(ENFORCEMENT.MIN_ADMISSION_FEE, Math.min(ENFORCEMENT.MAX_ADMISSION_FEE, Math.round(pk.admissionFee ?? 8)));
      if (!pk.ridePricePolicies) pk.ridePricePolicies = {};
      if (!pk.concessionPricePolicies) pk.concessionPricePolicies = {};
      if (typeof pk.payrollQuartersPaidToday !== 'number') pk.payrollQuartersPaidToday = 0;
      if (typeof pk.unreadStaffFeedback !== 'number') pk.unreadStaffFeedback = 0;
      if (!Array.isArray(pk.guestProfiles) || pk.guestProfiles.length === 0) {
        pk.guestProfiles = createInitialGuestRoster(pk.parkId);
      }
      for (const gp of pk.guestProfiles) {
        if (!Array.isArray(gp.fineDays)) gp.fineDays = [];
        if (!Array.isArray(gp.offenseDays)) gp.offenseDays = [...gp.fineDays];
        if (typeof gp.totalFinesCount !== 'number') gp.totalFinesCount = gp.offenseDays.length;
        if (typeof gp.timesBanned !== 'number') gp.timesBanned = 0;
        if (typeof gp.dailyOffenseDay !== 'number') gp.dailyOffenseDay = 0;
        if (typeof gp.dailyOffenseCount !== 'number') gp.dailyOffenseCount = 0;
      }
      if (!Array.isArray(pk.bannedGuests)) pk.bannedGuests = [];
      for (const b of pk.bannedGuests) {
        if (typeof b.lifetimeOffensesCount !== 'number') b.lifetimeOffensesCount = Math.max(b.offensesCount || 4, 4);
        if (!Array.isArray(b.offenseDays)) b.offenseDays = [];
        if (typeof b.timesBanned !== 'number') b.timesBanned = 1;
        if (typeof b.minAppealEligibleDay !== 'number') b.minAppealEligibleDay = (b.bannedDay || 1) + ENFORCEMENT.MIN_BAN_DURATION_DAYS;
        if (!b.sentenceType) b.sentenceType = 'STANDARD';
        if (typeof b.banExpiresDay === 'undefined') b.banExpiresDay = null;
        if (typeof b.needsEscalationDecision !== 'boolean') b.needsEscalationDecision = false;
      }
      if (!Array.isArray(pk.staffFeedbackLog)) pk.staffFeedbackLog = [];
      if (!Array.isArray(pk.monthlySummaryHistory)) pk.monthlySummaryHistory = [];
      if (typeof pk.pendingMonthlySummary === 'undefined') pk.pendingMonthlySummary = null;
      if (typeof pk.pendingBanEscalationProfileId === 'undefined') pk.pendingBanEscalationProfileId = null;
      if (typeof pk.totalFinesCollected !== 'number') pk.totalFinesCollected = 0;
      if (typeof pk.totalBanFeesCollected !== 'number') pk.totalBanFeesCollected = 0;
      if (!pk.todayIncome) pk.todayIncome = { admission: 0, rides: 0, shops: 0, fines: 0 };
      if (typeof pk.todayIncome.fines !== 'number') pk.todayIncome.fines = 0;
      if (typeof pk.todayAdmissions !== 'number' || !Number.isFinite(pk.todayAdmissions)) pk.todayAdmissions = 0;
      if (typeof pk.todayQueueAbandonments !== 'number' || !Number.isFinite(pk.todayQueueAbandonments)) pk.todayQueueAbandonments = 0;
      if (typeof pk.todayEarlyExits !== 'number' || !Number.isFinite(pk.todayEarlyExits)) pk.todayEarlyExits = 0;
      if (typeof pk.todayRefunds !== 'number') pk.todayRefunds = 0;
      if (typeof pk.todayGrants !== 'number') pk.todayGrants = 0;
      const loadDay = Math.max(1, Math.floor(Number(loaded.dayNumber) || 1));
      for (const s of pk.structures || []) {
        if (typeof s.totalUses !== 'number') s.totalUses = s.usesToday || 0;
        if (typeof s.totalRevenue !== 'number') s.totalRevenue = s.revToday || 0;
        if (typeof s.queueAbandonmentsToday !== 'number' || !Number.isFinite(s.queueAbandonmentsToday)) s.queueAbandonmentsToday = 0;
        s.waitingTier = Math.max(1, Math.min(3, Math.trunc(Number(s.waitingTier) || 1)));
        if (AttractionLifecycle && typeof AttractionLifecycle.sanitizeStructureLifecycle === 'function') {
          AttractionLifecycle.sanitizeStructureLifecycle(s, loadDay, CATALOG);
        }
      }
      syncAllParkPrices(pk);
      const validStructIds = new Set((pk.structures || []).map((s) => s.id));
      for (const v of pk.visitors || []) {
        v.dogName = migrateDogName(v.dogName, v.id);
        if (typeof v.skinToneIndex !== 'number') v.skinToneIndex = Math.floor(Math.random() * 8);
        if (typeof v.hairStyleIndex !== 'number') v.hairStyleIndex = Math.floor(Math.random() * 5);
        if (typeof v.dogBladder !== 'number') v.dogBladder = 15 + Math.random() * 30;
        if (!v.profileId) v.profileId = `gp_mig_${v.id}`;
        if (typeof v.weeklyFineCount !== 'number') v.weeklyFineCount = 0;
        if (typeof v.happiness !== 'number' || !Number.isFinite(v.happiness)) v.happiness = 75;
        if (typeof v.queueStructureId === 'undefined') v.queueStructureId = null;
        if (typeof v.queueSlotIndex !== 'number' || !Number.isFinite(v.queueSlotIndex)) v.queueSlotIndex = -1;
        if (typeof v.queueWaitSec !== 'number' || !Number.isFinite(v.queueWaitSec) || v.queueWaitSec < 0) v.queueWaitSec = 0;
        if (typeof v.queueStallSec !== 'number' || !Number.isFinite(v.queueStallSec) || v.queueStallSec < 0) v.queueStallSec = 0;
        if (typeof v.queueAbandonCount !== 'number' || !Number.isFinite(v.queueAbandonCount) || v.queueAbandonCount < 0) v.queueAbandonCount = 0;
        if (typeof v.lastAbandonedStructId === 'undefined' || (v.lastAbandonedStructId && !validStructIds.has(v.lastAbandonedStructId))) {
          v.lastAbandonedStructId = null;
        }
        if (typeof v.departureReason === 'undefined') v.departureReason = null;
        if (typeof v.earlyExitRecorded !== 'boolean') v.earlyExitRecorded = false;
        // Stage 6 B4: repair orphaned QUEUING state if structure no longer exists
        if (v.activity === 'QUEUING' && (!v.queueStructureId || !validStructIds.has(v.queueStructureId))) {
          v.activity = 'ROAMING';
          v.queueStructureId = null;
          v.queueSlotIndex = -1;
          v.queueWaitSec = 0;
          v.queueStallSec = 0;
          v.actionTimer = 0.2;
        }
      }
      if (BallLauncherFetch) BallLauncherFetch.sanitizeParkFetchStateOnLoad(pk);
      for (const st of pk.staff || []) {
        if (typeof st.skinToneIndex !== 'number') st.skinToneIndex = Math.floor(Math.random() * 8);
        if (typeof st.hairStyleIndex !== 'number') st.hairStyleIndex = Math.floor(Math.random() * 5);
        if (typeof st.lastFeedbackDay !== 'number') st.lastFeedbackDay = 0;
        if (typeof st.morale !== 'number') st.morale = 80;
        if (!st.personality || (StaffSystem && !StaffSystem.PERSONALITIES[st.personality])) {
          st.personality = StaffSystem ? StaffSystem.assignPersonality(st.id || st.name) : 'CHEERFUL';
        }
        const hasValidHiredDay = typeof st.hiredDay === 'number' && Number.isFinite(st.hiredDay) && Number.isInteger(st.hiredDay) && st.hiredDay >= 1;
        if (!hasValidHiredDay) st.hiredDay = 1;
        st.hiredDayUncertain = !hasValidHiredDay
          ? true
          : (typeof st.hiredDayUncertain === 'boolean'
            ? st.hiredDayUncertain
            : st.hiredDay <= 1);
        if (typeof st.lowMoraleDays !== 'number') st.lowMoraleDays = 0;
        if (typeof st.criticalMoraleDays !== 'number') st.criticalMoraleDays = 0;
        if (typeof st.lastPayRequestDay !== 'number') st.lastPayRequestDay = 0;
        if (typeof st.payRequestDeclines !== 'number') st.payRequestDeclines = 0;
        if (typeof st.resignationWarningDay !== 'number') st.resignationWarningDay = 0;
        if (typeof st.pendingPayRequest === 'undefined') st.pendingPayRequest = null;
        if (!Array.isArray(st.recentDialogueIds)) st.recentDialogueIds = [];
        if (!Array.isArray(st.lastMoraleFactors)) st.lastMoraleFactors = [];
        st.moraleHistory = StaffSystem && typeof StaffSystem.sanitizeMoraleHistory === 'function'
          ? StaffSystem.sanitizeMoraleHistory(st.moraleHistory)
          : [];
        st.xp = typeof st.xp === 'number' && Number.isFinite(st.xp) && st.xp >= 0
          ? Math.min(700, Math.floor(st.xp))
          : 0;
        st.jobsToday = typeof st.jobsToday === 'number' && Number.isFinite(st.jobsToday) && st.jobsToday >= 0
          ? Math.floor(st.jobsToday)
          : 0;
        st.totalJobs = typeof st.totalJobs === 'number' && Number.isFinite(st.totalJobs) && st.totalJobs >= 0
          ? Math.floor(st.totalJobs)
          : 0;
        st.lastLevelUpDay = typeof st.lastLevelUpDay === 'number' && Number.isFinite(st.lastLevelUpDay) && Number.isInteger(st.lastLevelUpDay) && st.lastLevelUpDay >= 1
          ? st.lastLevelUpDay
          : null;
      }
      if (Array.isArray(pk.socialFeed)) {
        pk.socialFeed = pk.socialFeed.filter((post) => {
          const txt = String(post?.text || '');
          const hint = String(post?.hint || '');
          return !/\$undefined|\$0 is steep|undefined attractions/i.test(`${txt} ${hint}`);
        });
      }
      for (const post of pk.socialFeed || []) {
        if (post.author && post.author.includes('Biscuit')) {
          post.author = 'Amara & Astro';
          post.text = (post.text || '').replace(/Biscuit/g, 'Astro');
        }
        if (typeof post.stars !== 'number') post.stars = 5;
        if (!post.sentiment) post.sentiment = post.stars >= 4 ? 'rave' : post.stars === 3 ? 'mixed' : 'complaint';
        if (!post.topic) post.topic = 'attractions';
        if (!post.handle) post.handle = '@' + String(post.author || 'pupfan').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 16);
        if (!Array.isArray(post.hashtags)) post.hashtags = ['#BarkitectPark'];
        if (!Array.isArray(post.comments)) post.comments = [];
      }
      if (typeof pk.spawnAccumulator !== 'number') pk.spawnAccumulator = 0;
      if (typeof pk.highestCrowdMilestone !== 'number' || !Number.isFinite(pk.highestCrowdMilestone)) {
        pk.highestCrowdMilestone = computeCrowdMilestoneTier(pk.rating || 1.0);
      } else {
        pk.highestCrowdMilestone = Math.max(0, Math.min(4, Math.trunc(pk.highestCrowdMilestone)));
      }
    }
    const normCrowdPreset = typeof loaded.crowdSizePreset === 'string' ? loaded.crowdSizePreset.trim().toUpperCase() : 'AUTO';
    loaded.crowdSizePreset = CROWD_SIZE_PRESETS[normCrowdPreset] ? normCrowdPreset : 'AUTO';
    if (typeof loaded.tutorialStep !== 'number') {
      loaded.tutorialStep = 12;
      loaded.tutorialV2 = true;
      loaded.tutorialIntroConfirmed = true;
    } else if (!loaded.tutorialV2 && loaded.tutorialStep >= 7) {
      loaded.tutorialStep = 12;
      loaded.tutorialV2 = true;
      loaded.tutorialIntroConfirmed = true;
    } else {
      loaded.tutorialV2 = true;
    }
    if (typeof loaded.tutorialIntroConfirmed !== 'boolean') {
      const m = loaded.parks.NEIGHBORHOOD_MEADOW;
      loaded.tutorialIntroConfirmed =
        loaded.tutorialStep > 0 ||
        (loaded.dayNumber || 1) > 1 ||
        (loaded.cash || 0) > 0 ||
        (m && Array.isArray(m.structures) && m.structures.length > 0);
    }
    if (loaded.tutorialStep === 0 && !loaded.tutorialIntroConfirmed) {
      loaded.simSpeed = 0;
    }
    loaded.tutorialAwaitingContinue = !!(loaded.tutorialAwaitingContinue && loaded.tutorialStep < 12);
    loaded.tutorialCompleteNote = typeof loaded.tutorialCompleteNote === 'string' && loaded.tutorialCompleteNote.trim()
      ? loaded.tutorialCompleteNote.trim().slice(0, 180)
      : null;
    if (!loaded.tutorialProgress || typeof loaded.tutorialProgress !== 'object') {
      loaded.tutorialProgress = { pathsPlaced: 0, fencesPlaced: 0, cameraMoved: false, demoBrokenId: null, priceAdjusted: false };
    }
    loaded.claimedTutorialRewards = SaveCore.sanitizeClaimedTutorialRewards(
      loaded.claimedTutorialRewards,
      loaded.tutorialStep
    );
    loaded.tutorialViewStep = Math.max(0, Math.min(loaded.tutorialStep, 11));
    const meadow = loaded.parks.NEIGHBORHOOD_MEADOW;
    if (
      loaded.dayNumber === 1 &&
      meadow &&
      (meadow.todayExpense?.builds || 0) === 0 &&
      (meadow.structures || []).length === 3 &&
      meadow.structures.some((s) => s.type === 'PUPPY_SLIDE' && s.x === 19 && s.y === 15) &&
      (meadow.staff || []).length === 2 &&
      meadow.staff.some((e) => e.name === 'Amara') &&
      meadow.staff.some((e) => e.name === 'Mateo')
    ) {
      return createInitialState();
    }
    return loaded;
  }

  function hydrateStateFromData(stateData) {
    const sanitized = SaveCore.sanitizeGameState(stateData);
    const base = createInitialState();
    const mergedParks = {
      NEIGHBORHOOD_MEADOW: safeAssignOwn(createPark('NEIGHBORHOOD_MEADOW', true), (sanitized.parks && sanitized.parks.NEIGHBORHOOD_MEADOW) || {}),
      LAKESIDE_RETREAT: safeAssignOwn(createPark('LAKESIDE_RETREAT', false), (sanitized.parks && sanitized.parks.LAKESIDE_RETREAT) || {}),
      DOWNTOWN_ROOFTOP: safeAssignOwn(createPark('DOWNTOWN_ROOFTOP', false), (sanitized.parks && sanitized.parks.DOWNTOWN_ROOFTOP) || {})
    };
    const merged = safeAssignOwn(base, sanitized);
    return normalizeLoadedState(safeAssignOwn(merged, {
      parks: mergedParks,
      tool: { kind: 'inspect' },
      ghost: null,
      inspector: null,
      activeModal: null,
      isPhotoMode: false,
      preBuildSpeed: null,
      preMoveSpeed: null,
      preDecisionSpeed: null,
      preMenuSpeed: null,
      prePortraitSpeed: null,
      isPortraitBlocked: false,
      isBootLoading: false
    }));
  }

  function isFutureSchemaProtected() {
    return !!(
      (initialLoadStatus && initialLoadStatus.unsupportedSchemaVersion) ||
      (saveController && typeof saveController.isFutureSchemaProtected === 'function' && saveController.isFutureSchemaProtected())
    );
  }

  function loadState() {
    try {
      const res = saveController.loadInitial();
      initialLoadStatus = res;
      if (res && res.found && res.stateData) {
        if (res.summary && res.summary.savedAt) lastSavedAtIso = res.summary.savedAt;
        return hydrateStateFromData(res.stateData);
      }
      if (res && res.unsupportedSchemaVersion) {
        return createInitialState();
      }
    } catch (_) {}
    initialLoadStatus = { found: false, source: 'fresh', migratedFrom: null, recoveredFromBackup: false };
    return createInitialState();
  }

  function saveState(silent = true, options = {}) {
    try {
      if (isFutureSchemaProtected()) {
        const ver = initialLoadStatus && initialLoadStatus.foundVersion ? ` (v${initialLoadStatus.foundVersion})` : '';
        const errMsg = `Newer park save${ver} preserved — update Barkitect Tycoon to load and save your park.`;
        if (!silent) {
          showToast(errMsg);
        }
        return {
          ok: false,
          blockedByFutureSchema: true,
          unsupportedSchemaVersion: true,
          foundVersion: (initialLoadStatus && initialLoadStatus.foundVersion) || null,
          error: errMsg
        };
      }
      const res = saveController.save(state, { force: !!(options && options.force) });
      if (res && res.ok) {
        if (res.savedAt) lastSavedAtIso = res.savedAt;
        if (!silent) {
          showToast(res.target === 'android-native' ? 'Game saved to device!' : 'Game saved!');
        }
        return res;
      }
      if (res && res.queued) {
        return res;
      }
      if (res && res.blockedByFutureSchema) {
        if (!initialLoadStatus || !initialLoadStatus.unsupportedSchemaVersion) {
          initialLoadStatus = {
            found: false,
            source: 'unsupported-future-schema',
            unsupportedSchemaVersion: true,
            foundVersion: res.foundVersion || null,
            migratedFrom: null,
            recoveredFromBackup: false
          };
        }
        if (!silent) {
          showToast(res.error || 'Newer park save preserved — update Barkitect Tycoon before saving.');
        }
        return res;
      }
      const errMsg = (res && res.error) || 'Could not save game progress!';
      showToast(errMsg);
      return res || { ok: false, error: errMsg };
    } catch (_) {
      showToast('Could not save game progress!');
      return { ok: false, error: 'Unexpected error while saving.' };
    }
  }

  function exportCurrentSave() {
    try {
      saveState(true);
      if (state.activeModal === 'settings') openModal('settings');
      const exported = saveController.buildPortableExport(state);
      const native = window.BarkitectNative;
      if (native && typeof native.exportSaveFile === 'function') {
        const started = native.exportSaveFile(exported.filename, exported.json);
        if (!started) {
          showToast('Could not start save export on this device.');
        }
        return;
      }
      const blob = new Blob([exported.json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = exported.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exported ${exported.filename}!`);
    } catch (_) {
      showToast('Failed to export save file.');
    }
  }

  function requestImportSave() {
    if (pendingImportCandidate || state.activeModal === 'importConfirm') {
      showToast('Please confirm or cancel the active save import first.');
      return false;
    }
    const native = window.BarkitectNative;
    if (native && typeof native.requestImportSaveFile === 'function') {
      const started = native.requestImportSaveFile();
      if (!started) {
        showToast('Could not open file picker for import.');
      }
      return started;
    }
    const input = document.getElementById('save-import-file-input');
    if (!input) {
      showToast('File import is unavailable in this browser.');
      return false;
    }
    input.value = '';
    input.click();
    return true;
  }

  function handleRawImportedSave(rawJson, displayName) {
    if (pendingImportCandidate || state.activeModal === 'importConfirm') {
      triggerHaptic('warning');
      showToast('Please confirm or cancel the active save import first.');
      return false;
    }
    const validated = SaveCore.validateAndMigrateSavePayload(rawJson);
    if (!validated.ok) {
      triggerHaptic('warning');
      showToast(`Import failed: ${validated.error}`);
      return false;
    }
    pendingImportCandidate = {
      ...validated,
      displayName: SaveCore.sanitizeText(displayName, 'Imported Save (.json)', 120)
    };
    PauseManager.enterDecisionPause();
    updateHud();
    openModal('importConfirm');
    return true;
  }

  function applyConfirmedImport() {
    if (!pendingImportCandidate || !pendingImportCandidate.stateData) {
      closeModal();
      return false;
    }
    const candidate = pendingImportCandidate;
    pendingImportCandidate = null;
    const previousState = state;
    const previousSavedAtIso = lastSavedAtIso;

    let nextState;
    try {
      nextState = hydrateStateFromData(candidate.stateData);
    } catch (_) {
      triggerHaptic('warning');
      showToast('Import failed: Could not load save data safely.');
      closeModal();
      return false;
    }

    state = nextState;
    try {
      rebuildNav();
    } catch (_) {
      state = previousState;
      lastSavedAtIso = previousSavedAtIso;
      rebuildNav();
      triggerHaptic('warning');
      showToast('Import failed: Save file contains incompatible park data.');
      closeModal();
      renderInspector();
      updateHud();
      return false;
    }

    const saveRes = saveState(true, { force: true });
    if (!saveRes || !saveRes.ok) {
      state = previousState;
      lastSavedAtIso = previousSavedAtIso;
      rebuildNav();
      closeModal();
      renderInspector();
      updateHud();
      triggerHaptic('warning');
      showToast((saveRes && saveRes.error) || 'Import cancelled: Could not save imported park to storage.');
      return false;
    }

    closeModal();
    renderInspector();
    updateHud();
    const migNote = candidate.migratedFrom ? ' (migrated to current format)' : '';
    showToast(`Save imported successfully${migNote}!`);
    return true;
  }

  function executeConfirmedReset() {
    pendingImportCandidate = null;
    if (rotationController && rotationController.isActive()) {
      rotationController.clearSessionIfToolLeft({ kind: 'inspect' });
    }
    state = createInitialState();
    rebuildNav();
    const res = saveController.resetAllAndSaveFresh(state);
    if (res && res.ok) {
      lastSavedAtIso = res.savedAt || new Date().toISOString();
    }
    closeModal();
    renderInspector();
    updateHud();
    if (res && res.ok) {
      showToast('Park reset — welcome to your fresh meadow!');
    } else {
      showToast('Park reset locally, but storage could not be updated.');
    }
  }

  function activePark() {
    return state.parks[state.activeParkId];
  }

  const WEATHER_COMFORT_MODIFIERS = {
    SUNNY: [0, 0, 0],
    CLOUDY: [0, 0, 0],
    BREEZY: [0, 0, 0],
    RAINY: [-18, -6, 0],
    HEATWAVE: [-20, -8, -2]
  };

  const WEATHER_QUEUE_GUIDANCE = {
    SUNNY: 'Comfortable outdoor queues — no weather comfort penalty.',
    CLOUDY: 'Mild overcast skies — no weather comfort penalty.',
    BREEZY: 'Pleasant breeze — no weather comfort penalty.',
    RAINY: 'Showers reduce queue comfort (−18 Basic, −6 Shaded Deck, 0 Deluxe Lounge). Upgrade Waiting Areas for rain shelter.',
    HEATWAVE: 'Heatwave reduces queue comfort (−20 Basic, −8 Shaded Deck, −2 Deluxe Lounge) and raises outdoor queue thirst +35% without water synergy. Water Bowls and splash rides add +8 mitigation.'
  };

  const WATER_MITIGATION_STRUCT_TYPES = new Set(['WATER_BOWL', 'SPLASH_PAD', 'SPLASH_FLUME']);

  function getWeatherQueueGuidance(weather) {
    return WEATHER_QUEUE_GUIDANCE[weather] || WEATHER_QUEUE_GUIDANCE.SUNNY;
  }

  function getEffectiveQueueComfort(waStats, weather, structType) {
    const wKey = WEATHER_COMFORT_MODIFIERS[weather] ? weather : 'SUNNY';
    const baseComfort = waStats && typeof waStats.comfort === 'number' && Number.isFinite(waStats.comfort) ? waStats.comfort : 40;
    const waitingTier = waStats ? Math.max(1, Math.min(3, Math.trunc(Number(waStats.waitingTier) || 1))) : 1;
    const tierIdx = waitingTier - 1;
    const rawMod = WEATHER_COMFORT_MODIFIERS[wKey][tierIdx] || 0;
    const hasWaterMitigation = !!(waStats && waStats.hasWaterSynergy) || WATER_MITIGATION_STRUCT_TYPES.has(structType);
    const waterMitigation = (wKey === 'HEATWAVE' && hasWaterMitigation) ? 8 : 0;
    const weatherModifier = Math.min(0, rawMod + waterMitigation);
    const effectiveComfort = Math.max(0, Math.min(100, baseComfort + weatherModifier));
    const graceSec = 8 + (effectiveComfort / 100) * 14;
    const maxWaitSec = 26 + (effectiveComfort / 100) * 34;
    return {
      weather: wKey,
      baseComfort,
      waitingTier,
      rawMod,
      waterMitigation,
      weatherModifier,
      effectiveComfort,
      graceSec,
      maxWaitSec,
      hasWaterMitigation
    };
  }

  function computeQueueOvertimeDecayPerSec(waitSec, graceSec, effectiveComfort) {
    const overtimeRatio = Math.min(2.5, Math.max(0, waitSec - graceSec) / 20);
    const comfortFactor = 1.35 - (effectiveComfort / 100) * 0.75;
    return (0.45 + 0.55 * overtimeRatio) * comfortFactor;
  }

  function isStructureOpenForQueue(s, nav) {
    if (!s || s.isBroken || isStructureRefurbishing(s)) return false;
    const def = CATALOG.STRUCTURES[s.type];
    if (!def) return false;
    if (def.requiresAttendant && !s.assignedAttendantId) return false;
    if (nav && nav.interactionTilesByStruct) {
      const tiles = nav.interactionTilesByStruct.get(s.id);
      if (!tiles || tiles.length === 0) return false;
    }
    return true;
  }

  function routeVisitorToEntrance(v, park, reason = 'NORMAL') {
    if (!v || !park) return;
    clearVisitorActiveService(v);
    if (BallLauncherFetch && v.fetchState) BallLauncherFetch.cancelFetchForVisitor(park, v);
    v.activity = 'LEAVING';
    v.stayTimer = 0;
    if (!v.departureReason) v.departureReason = reason;
    v.targetStructId = null;
    v.activeRideStructureId = null;
    v.queueStructureId = null;
    v.queueSlotIndex = -1;
    v.queueWaitSec = 0;
    v.queueStallSec = 0;
    v.returnTile = null;
    if (navCache && park.entranceTile) {
      const exitGoals = ParkNav.entranceFootprint(park.entranceTile).tiles;
      const exitPath = ParkNav.findPath(navCache, park, Math.floor(v.fx), Math.floor(v.fy), exitGoals);
      v.path = exitPath ? exitPath.slice(1) : [];
    } else {
      v.path = [];
    }
  }

  function releaseQueueForStructure(park, structId, reason = 'closed', opts = {}) {
    if (!park || !structId || !Array.isArray(park.visitors)) return 0;
    const shouldRepath = opts.repath !== false && !!navCache;
    let released = 0;
    for (const v of park.visitors) {
      if (!v) continue;
      const inQueue = v.activity === 'QUEUING' && v.queueStructureId === structId;
      const walkingTo = v.activity === 'WALKING_TO' && v.targetStructId === structId;
      const danglingRef = v.queueStructureId === structId;
      if (!inQueue && !walkingTo && !danglingRef) continue;
      v.queueStructureId = null;
      v.queueSlotIndex = -1;
      v.queueWaitSec = 0;
      v.queueStallSec = 0;
      if (v.targetStructId === structId) v.targetStructId = null;
      clearVisitorActiveService(v);
      if (inQueue || walkingTo) {
        v.path = [];
        if ((v.stayTimer ?? 0) <= 0) {
          routeVisitorToEntrance(v, park, 'NORMAL');
        } else {
          v.activity = 'ROAMING';
          v.actionTimer = 0.2;
          if (shouldRepath) pickVisitorGoal(v, park);
        }
        released++;
      }
    }
    return released;
  }

  function abandonQueue(park, v, struct, reason = 'WAIT_TIMEOUT') {
    if (!park || !v || v.activity !== 'QUEUING') {
      return { abandoned: false, earlyExit: false };
    }
    const structId = (struct && struct.id) || v.queueStructureId || null;
    v.queueStructureId = null;
    v.queueSlotIndex = -1;
    v.queueWaitSec = 0;
    v.queueStallSec = 0;
    v.targetStructId = null;
    v.path = [];
    v.lastQueueFeedbackWaitSec = -999;

    v.queueAbandonCount = (v.queueAbandonCount || 0) + 1;
    v.lastAbandonedStructId = structId;
    park.todayQueueAbandonments = (park.todayQueueAbandonments || 0) + 1;
    if (struct) {
      struct.queueAbandonmentsToday = (struct.queueAbandonmentsToday || 0) + 1;
    }

    const happy = typeof v.happiness === 'number' && Number.isFinite(v.happiness) ? v.happiness : 75;
    const stay = typeof v.stayTimer === 'number' && Number.isFinite(v.stayTimer) ? v.stayTimer : 0;
    if (happy > 20 && stay > 15) {
      v.activity = 'ROAMING';
      v.actionTimer = 0.2;
      setVisitorThought(park, v, 'Line was too long — trying another spot!', 4.2);
      if (navCache) pickVisitorGoal(v, park);
      return { abandoned: true, earlyExit: false };
    }

    v.departureReason = 'QUEUE_ABANDONED';
    v.stayTimer = 0;
    let recordedEarlyExit = false;
    if (!v.earlyExitRecorded) {
      v.earlyExitRecorded = true;
      park.todayEarlyExits = (park.todayEarlyExits || 0) + 1;
      recordedEarlyExit = true;
    }
    setVisitorThought(park, v, 'Too much waiting — heading home!', 4.4);
    routeVisitorToEntrance(v, park, 'QUEUE_ABANDONED');
    return { abandoned: true, earlyExit: recordedEarlyExit };
  }

  function rebuildNav() {
    const p = activePark();
    p.paddocks = ParkNav.computePaddocks(p);
    navCache = ParkNav.buildNavCache(p, CATALOG);
    p.blockedStructureIds = Array.from(navCache.blockedStructureIds);
    for (const blockedId of p.blockedStructureIds) {
      releaseQueueForStructure(p, blockedId, 'blocked', { repath: false });
    }
    assignAttendants(p);
  }

  function assignAttendants(park) {
    const allStaffed = park.structures.filter((s) => CATALOG.STRUCTURES[s.type] && CATALOG.STRUCTURES[s.type].requiresAttendant);
    const prevAssigned = new Map(allStaffed.map((s) => [s.id, s.assignedAttendantId || null]));
    const needStaff = [];
    for (const s of allStaffed) {
      if (isStructureRefurbishing(s)) {
        // Clear assignment on refurbishing structures so their attendant is immediately eligible for another structure
        s.assignedAttendantId = null;
      } else {
        needStaff.push(s);
      }
    }
    const attendants = park.staff.filter((e) => e.role === 'ATTENDANT');
    const used = new Set();
    const assignedByAttendant = new Map();
    for (const s of needStaff) {
      if (
        s.assignedAttendantId &&
        !used.has(s.assignedAttendantId) &&
        attendants.some((a) => a.id === s.assignedAttendantId)
      ) {
        used.add(s.assignedAttendantId);
        assignedByAttendant.set(s.assignedAttendantId, s.id);
      } else {
        s.assignedAttendantId = null;
      }
    }
    for (const s of needStaff) {
      if (!s.assignedAttendantId) {
        const free = attendants.find((a) => !used.has(a.id));
        if (free) {
          s.assignedAttendantId = free.id;
          assignedByAttendant.set(free.id, s.id);
          used.add(free.id);
        }
      }
    }
    for (const a of attendants) {
      a.assignedStructureId = assignedByAttendant.get(a.id) || null;
    }
    for (const s of allStaffed) {
      if (prevAssigned.get(s.id) && !s.assignedAttendantId) {
        releaseQueueForStructure(park, s.id, isStructureRefurbishing(s) ? 'refurbishing' : 'unstaffed', { repath: false });
      }
    }
  }

  function removeStructureAndCleanup(park, structId) {
    if (!park || !Array.isArray(park.structures) || !structId) return false;
    const target = park.structures.find((x) => x.id === structId);
    if (!target) return false;
    // Final-commit safeguard: never remove or bulldoze a structure while it is being refurbished
    if (isStructureRefurbishing(target)) return false;
    if (BallLauncherFetch) BallLauncherFetch.cancelFetchForStructure(park, structId, navCache);
    park.structures = park.structures.filter((x) => x.id !== structId);
    for (const v of park.visitors || []) {
      if (!v) continue;
      if (v.lastAbandonedStructId === structId) v.lastAbandonedStructId = null;
      if (v.activeRideStructureId === structId || v.targetStructId === structId || v.queueStructureId === structId) {
        clearVisitorActiveService(v);
        v.activeRideStructureId = null;
        v.targetStructId = null;
        v.queueStructureId = null;
        v.queueSlotIndex = -1;
        v.queueWaitSec = 0;
        v.queueStallSec = 0;
        v.returnTile = null;
        if (
          v.activity === 'PLAYING' ||
          v.activity === 'QUEUING' ||
          v.activity === 'WALKING_TO' ||
          v.activity === 'DRINKING' ||
          v.activity === 'RESTING'
        ) {
          v.activity = 'ROAMING';
          v.actionTimer = 0;
          v.path = [];
        }
      }
    }
    rebuildNav();
    return true;
  }

  function addPopup(park, fx, fy, text, color) {
    park.popups.push({ fx, fy, text, color, age: 0, maxAge: 1.5 });
    if (park.popups.length > 24) park.popups.shift();
  }

  function setVisitorThought(park, v, text, duration = 4.4) {
    const activeCount = park.visitors.filter((other) => other.thoughtBubble && other.thoughtBubble.timer > 0).length;
    if (activeCount >= 2 && !v.thoughtBubble) return;
    v.thoughtBubble = { text, timer: duration, maxTimer: duration };
  }

  function showToast(msg) {
    const el = document.getElementById('toast-banner');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  // ---------- SIMULATION LOOP ----------
  let activeTickPathBudget = null;

  function spawnVisitor(park) {
    const capInfo = computeParkGuestCapacity(park);
    if (park.visitors.length >= capInfo.effectiveCap) return;
    const entFp = ParkNav.entranceFootprint(park.entranceTile);
    const isVertEnt = entFp.rotation === 1 || entFp.rotation === 3;
    const lateralSpread = entFp.width === 2 ? ((Math.random() - 0.5) * 0.72) : 0;
    const ex = entFp.centerX + (isVertEnt ? 0 : lateralSpread);
    const ey = entFp.centerY + (isVertEnt ? lateralSpread : 0);
    const ownerOffsetX = isVertEnt ? (entFp.inward[0] * -0.18) : -0.26;
    const ownerOffsetY = isVertEnt ? -0.26 : (entFp.inward[1] * -0.18);
    const profile = selectEligibleProfile(park);
    const dogName = profile.dogName;
    const breed = profile.breed;
    const ownerName = profile.ownerName;
    const isDoublePenalty = !!profile.permanentDoubleEntry;
    const fee = isDoublePenalty ? park.admissionFee * 2 : park.admissionFee;
    const admEval = evaluateAdmissionFeedback(park);
    if (!isDoublePenalty && admEval.isOverpriced && fee > admEval.fairFee + 18 && Math.random() < 0.45) {
      addPopup(park, ex, ey, `Too pricey! ($${fee})`, '#e85d56');
      if (Math.random() < 0.25) {
        postRichSocialReview(park, {
          author: `${ownerName} & ${dogName}`,
          breed,
          stars: 2,
          topic: 'pricing',
          sentiment: 'complaint',
          text: `$${fee} at the gate is steep for ${admEval.rides} attractions (fair is around $${admEval.fairFee}).`,
          hashtags: ['#ParkPrices', '#ValueCheck'],
          hint: admEval.reason
        });
      }
      return;
    }
    state.cash += fee;
    park.todayIncome.admission += fee;
    park.todayAdmissions = (park.todayAdmissions || 0) + 1;
    addPopup(park, ex, ey, isDoublePenalty ? `+$${fee} (2× Entry)` : `+$${fee}`, isDoublePenalty ? '#f4b942' : '#86efac');
    if (state.tutorialStep === 0 && state.tutorialIntroConfirmed && state.cash >= CATALOG.PATH_TIERS[0].cost) {
      completeTutorialStep(0);
    }

    park.visitors.push({
      id: uid('vis'),
      profileId: profile.profileId,
      ownerPersona: profile.ownerPersona || 'WEEKEND_EXPLORER',
      permanentDoubleEntry: isDoublePenalty,
      dogName,
      breed,
      ownerName,
      dogSize: profile.dogSize,
      coatIdx: profile.coatIdx,
      shirtIdx: profile.shirtIdx,
      skinToneIndex: profile.skinToneIndex,
      hairStyleIndex: profile.hairStyleIndex,
      perkedEars: profile.perkedEars,
      fx: ex,
      fy: ey,
      ownerFx: ex + ownerOffsetX,
      ownerFy: ey + ownerOffsetY,
      activity: 'ROAMING',
      targetStructId: null,
      activeRideStructureId: null,
      queueStructureId: null,
      queueSlotIndex: -1,
      queueWaitSec: 0,
      queueStallSec: 0,
      queueAbandonCount: 0,
      lastAbandonedStructId: null,
      departureReason: null,
      earlyExitRecorded: false,
      lastQueueFeedbackWaitSec: -999,
      returnTile: null,
      path: [],
      actionTimer: 0.4,
      fun: 45 + Math.random() * 20,
      happiness: 75,
      thirst: 25 + Math.random() * 25,
      dogBladder: 10 + Math.random() * 28,
      unscoopedWaste: null,
      weeklyFineCount: recentFinesCount(profile, state.dayNumber),
      energy: 80,
      stayTimer: 65 + Math.max(0, ((park.rating || 1) - 1) * 9) + Math.max(0, ((park.ownedPlots || []).length - 1) * 5) + Math.random() * 45,
      animPhase: Math.random() * 6,
      thoughtBubble: null
    });
    const spawned = park.visitors[park.visitors.length - 1];
    if (admEval.isBargain && Math.random() < 0.28) {
      setVisitorThought(park, spawned, `Awesome $${fee} gate value!`, 4.2);
    } else if (admEval.isOverpriced && Math.random() < 0.45) {
      setVisitorThought(park, spawned, `$${fee} entry feels steep (fair ~$${admEval.fairFee})`, 4.4);
    } else if (park.visitors.length <= 2) {
      setVisitorThought(park, spawned, `${dogName} is excited to explore the park!`, 4.2);
    }
  }

  function postRichSocialReview(park, opts) {
    const cleanHandle = '@' + String(opts.author || 'pupfan').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 18);
    park.socialFeed.unshift({
      id: uid('post'),
      author: opts.author,
      handle: opts.handle || cleanHandle,
      breed: opts.breed || 'Mixed Breed',
      stars: opts.stars ?? 5,
      topic: opts.topic || 'attractions',
      sentiment: opts.sentiment || ((opts.stars ?? 5) >= 4 ? 'rave' : (opts.stars ?? 5) === 3 ? 'mixed' : 'complaint'),
      text: opts.text,
      hashtags: opts.hashtags || ['#BarkitectPark'],
      hint: opts.hint || '',
      likes: opts.likes ?? Math.floor(6 + Math.random() * 28),
      liked: false,
      day: state.dayNumber,
      photoData: opts.photoData || null,
      visitorId: opts.visitorId || null,
      comments: opts.comments || []
    });
    park.socialFeed = park.socialFeed.slice(0, 32);
    park.unreadSocial++;
  }

  function pickVisitorGoal(v, park) {
    v.queueStructureId = null;
    v.queueSlotIndex = -1;
    v.queueWaitSec = 0;
    v.queueStallSec = 0;
    if (v.stayTimer <= 0) {
      routeVisitorToEntrance(v, park, 'NORMAL');
      return;
    }

    if (activeTickPathBudget !== null) {
      if (activeTickPathBudget <= 0) {
        v.activity = 'ROAMING';
        v.actionTimer = 0.25 + Math.random() * 0.35;
        return;
      }
      activeTickPathBudget--;
    }

    // Prefer water when thirsty, otherwise rides/attractions & shops!
    const allCandidates = park.structures.filter((s) => isStructureOpenForQueue(s, navCache));
    // Prevent immediate repeat selection of an attraction the guest just abandoned, without permanently blacklisting it
    const skippedLastAbandoned = !!(v.lastAbandonedStructId && allCandidates.some((s) => s.id === v.lastAbandonedStructId));
    const candidates = v.lastAbandonedStructId
      ? allCandidates.filter((s) => s.id !== v.lastAbandonedStructId)
      : allCandidates;

    let chosen = null;
    if (v.thirst > 60) {
      chosen = candidates.find((s) => s.type === 'WATER_BOWL');
    }
    if (!chosen && candidates.length > 0) {
      const rides = candidates.filter((s) => CATALOG.STRUCTURES[s.type].isPlay);
      const pool = rides.length > 0 && Math.random() < 0.78 ? rides : candidates;
      // Gently weight selection by waiting-area presentation & comfort appeal boost
      const weights = pool.map((s) => {
        const wa = evaluateWaitingArea(park, s);
        const existingQ = park.visitors.filter((o) => o.activity === 'QUEUING' && o.queueStructureId === s.id).length;
        const maxQ = wa ? wa.queueCapacity : 8;
        if (existingQ >= maxQ) return 0.15;
        return 1 + (wa ? wa.appealBonusPct / 100 : 0);
      });
      const totalW = weights.reduce((acc, w) => acc + w, 0);
      let r = Math.random() * totalW;
      chosen = pool[pool.length - 1];
      for (let pi = 0; pi < pool.length; pi++) {
        r -= weights[pi];
        if (r <= 0) {
          chosen = pool[pi];
          break;
        }
      }
    }

    if (chosen) {
      const waStats = evaluateWaitingArea(park, chosen);
      const maxQ = waStats ? waStats.queueCapacity : 8;
      const qSlots = ParkNav.computeQueueSlots(navCache, park, chosen, CATALOG, maxQ);
      const existingQ = park.visitors.filter((o) => o.activity === 'QUEUING' && o.queueStructureId === chosen.id).length;
      let goalTiles = navCache.interactionTilesByStruct.get(chosen.id);
      if (qSlots.length > 0) {
        const tailIdx = Math.min(existingQ, qSlots.length - 1);
        goalTiles = [{ x: qSlots[tailIdx].tileX, y: qSlots[tailIdx].tileY }];
      }
      const path = ParkNav.findPath(navCache, park, Math.floor(v.fx), Math.floor(v.fy), goalTiles);
      if (path) {
        v.targetStructId = chosen.id;
        v.activity = 'WALKING_TO';
        v.path = path.slice(1);
        if (v.lastAbandonedStructId && chosen.id !== v.lastAbandonedStructId) {
          v.lastAbandonedStructId = null;
        }
        return;
      }
    }

    // Fallback: roam to a reachable tile (if we skipped the park's only attraction, clear after roaming once)
    if (skippedLastAbandoned && candidates.length === 0) {
      v.lastAbandonedStructId = null;
    }
    const arr = Array.from(navCache.reachable);
    if (arr.length > 0) {
      const pick = arr[Math.floor(Math.random() * arr.length)].split(',').map(Number);
      const path = ParkNav.findPath(navCache, park, Math.floor(v.fx), Math.floor(v.fy), [{ x: pick[0], y: pick[1] }]);
      v.path = path ? path.slice(1) : [];
      v.activity = 'ROAMING';
      v.actionTimer = 2.0;
    }
  }

  function lerpAngle(cur, target, t) {
    if (typeof cur !== 'number' || Number.isNaN(cur)) return target;
    let diff = (target - cur) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return cur + diff * t;
  }

  function stepEntityAlongPath(ent, speed, dt, park, isVisitor) {
    if (!ent.path || ent.path.length === 0) {
      ent.isMovingNow = false;
      ent.ownerMovingNow = false;
      return true;
    }
    const next = ent.path[0];
    const tx = next.x + 0.5;
    const ty = next.y + 0.5;
    const curX = Math.floor(ent.fx);
    const curY = Math.floor(ent.fy);
    if ((curX !== next.x || curY !== next.y) && !navCache.canStep(curX, curY, next.x, next.y)) {
      ent.path = [];
      ent.isMovingNow = false;
      ent.ownerMovingNow = false;
      return true;
    }
    const pathTier = park.pathTiles[IsoMath.tileKey(curX, curY)] || 0;
    const mult = pathTier > 0 ? CATALOG.PATH_TIERS[pathTier - 1].speed : 1.0;
    const step = speed * mult * dt;
    const dx = tx - ent.fx;
    const dy = ty - ent.fy;
    const dist = Math.hypot(dx, dy);
    const turnBlend = Math.min(1, 1 - Math.exp(-9.5 * dt));
    if (dist > 0.002) {
      const targetYaw = Math.atan2(dy, dx);
      ent.yaw = lerpAngle(ent.yaw, targetYaw, turnBlend);
    }
    if (dist <= step) {
      ent.fx = tx;
      ent.fy = ty;
      ent.path.shift();
    } else {
      ent.fx += (dx / dist) * step;
      ent.fy += (dy / dist) * step;
    }
    ent.isMovingNow = true;
    ent.animPhase = (ent.animPhase || 0) + dt * 8.6 * mult;
    if (isVisitor) {
      // Owner stays safely on walkable tiles trailing smoothly behind dog
      const odx = ent.fx - ent.ownerFx;
      const ody = ent.fy - ent.ownerFy;
      const od = Math.hypot(odx, ody);
      if (od > 0.02) {
        ent.ownerYaw = lerpAngle(ent.ownerYaw, Math.atan2(ody, odx), turnBlend * 0.85);
      }
      if (od > 0.45) {
        const nx = ent.ownerFx + (odx / od) * step * 0.92;
        const ny = ent.ownerFy + (ody / od) * step * 0.92;
        const ntx = Math.floor(nx);
        const nty = Math.floor(ny);
        const otx = Math.floor(ent.ownerFx);
        const oty = Math.floor(ent.ownerFy);
        if (navCache.isWalkable(ntx, nty) && ((ntx === otx && nty === oty) || navCache.canStep(otx, oty, ntx, nty))) {
          ent.ownerFx = nx;
          ent.ownerFy = ny;
          ent.ownerMovingNow = true;
        } else {
          ent.ownerMovingNow = false;
        }
      } else {
        ent.ownerMovingNow = false;
      }
    }
    return ent.path.length === 0;
  }

  function simulateTick(dt) {
    if (state.isBootLoading) return;
    if (state.isPortraitBlocked) return;
    if (isTutorialIntroPaused()) return;
    if (state.simSpeed === 0) return;
    const simDt = dt * state.simSpeed;
    // Freeze all 3D scene motion (attractions, riding dogs, tail wags, guests, ambient sway) while paused
    state.elapsedSec += dt * Math.min(2.0, state.simSpeed);
    const park = activePark();

    for (let i = park.popups.length - 1; i >= 0; i--) {
      park.popups[i].age += dt;
      if (park.popups[i].age >= park.popups[i].maxAge) park.popups.splice(i, 1);
    }

    // Advance Day (150s full day with 4 quarter-day payroll installments matching native ParkEconomy)
    state.dayProgress += simDt / ENFORCEMENT.DAY_DURATION_SECONDS;
    const targetQuarters = Math.min(4, Math.floor(state.dayProgress * 4));
    while ((park.payrollQuartersPaidToday || 0) < targetQuarters && targetQuarters < 4) {
      const qIdx = park.payrollQuartersPaidToday || 0;
      const totalDailyWages = (park.staff || []).reduce((acc, st) => acc + staffEffectiveWage(st), 0);
      const installment = payrollInstallmentAmount(totalDailyWages, qIdx);
      if (installment > 0) {
        const cashBeforeQ = state.cash;
        state.cash -= installment;
        park.todayExpense.wages = (park.todayExpense.wages || 0) + installment;
        if (cashBeforeQ >= 0 && state.cash < 0) {
          showToast(`⚠ Negative balance (${formatHudCash(state.cash)}) after payroll (-$${installment})!`);
        }
      }
      park.payrollQuartersPaidToday = qIdx + 1;
    }
    if (state.dayProgress >= 1) {
      state.dayProgress -= 1;
      onNewDay(park);
    }

    // Spawn visitors smoothly (scales with rating, structures, and remaining crowd headroom)
    const crowdCapInfo = computeParkGuestCapacity(park);
    const earlyBoost = park.structures.length === 0 && park.visitors.length < 6 ? 0.34 : 0;
    const headroom = Math.max(0, crowdCapInfo.effectiveCap - park.visitors.length);
    const crowdRamp = headroom > 0 ? Math.min(1.6, headroom * 0.025) : 0;
    park.spawnAccumulator = (park.spawnAccumulator || 0) + simDt * (0.34 + earlyBoost + park.rating * 0.14 + Math.min(24, park.structures.length) * 0.05 + crowdRamp);
    if (park.spawnAccumulator >= 2.6) {
      park.spawnAccumulator = Math.min(park.spawnAccumulator - 2.6, 1.3);
      spawnVisitor(park);
    }

    // Update Visitors (stagger A* goal repathing across ticks during mega-park crowds)
    activeTickPathBudget = park.visitors.length > 40 ? 10 : null;
    const dynamicLitterCap = computeDynamicLitterCap(park);
    for (let i = park.visitors.length - 1; i >= 0; i--) {
      const v = park.visitors[i];
      v.stayTimer -= simDt;
      v.thirst = Math.min(100, v.thirst + simDt * 1.1);
      v.dogBladder = Math.min(100, (v.dogBladder || 0) + simDt * 1.9);
      if (v.thoughtBubble) {
        v.thoughtBubble.timer -= dt;
        if (v.thoughtBubble.timer <= 0) v.thoughtBubble = null;
      }

      // Gentle trapped-entity recovery (skip while riding on play surface)
      if (v.activity !== 'PLAYING' && !navCache.isWalkable(Math.floor(v.fx), Math.floor(v.fy))) {
        const safe = ParkNav.findNearestReachable(navCache, v.fx, v.fy);
        if (safe) {
          v.fx = safe.x + 0.5;
          v.fy = safe.y + 0.5;
          v.ownerFx = safe.x + 0.35;
          v.ownerFy = safe.y + 0.65;
          v.path = [];
        }
      }

      // Pet waste check when bladder is full (on walkable ground, not riding or leaving)
      if (v.dogBladder >= 100 && v.activity !== 'PLAYING' && v.activity !== 'LEAVING' && !v.unscoopedWaste) {
        v.dogBladder = 0;
        const nearBin = park.structures.some((s) => s.type === 'WASTE_STATION' && !s.isBroken && Math.hypot(s.x - v.fx, s.y - v.fy) < 6.5);
        const prof = (park.guestProfiles || []).find((gp) => gp.profileId === v.profileId);
        if (shouldGuestScoop(prof, nearBin)) {
          v.actionTimer = Math.max(v.actionTimer || 0, 1.2);
          addPopup(park, v.ownerFx, v.ownerFy, 'Scooped!', '#86efac');
          setVisitorThought(park, v, `${v.ownerName} scooped up after ${v.dogName}!`, 3.4);
        } else {
          if (park.litter.length < dynamicLitterCap) {
            park.litter.push({ id: uid('lit'), fx: v.fx, fy: v.fy });
          }
          v.unscoopedWaste = { fx: v.fx, fy: v.fy };
        }
      }

      // Automatic escalating same-day fine ($15, $30, $60... capped at $1,920) when walking away from unscooped waste
      if (v.unscoopedWaste) {
        const ownerDist = Math.hypot(v.ownerFx - v.unscoopedWaste.fx, v.ownerFy - v.unscoopedWaste.fy);
        const dogDist = Math.hypot(v.fx - v.unscoopedWaste.fx, v.fy - v.unscoopedWaste.fy);
        if (ownerDist >= 0.85 || dogDist >= 1.15 || v.activity === 'LEAVING') {
          v.unscoopedWaste = null;
          const res = recordLitterFine(park, v, state.dayNumber);
          const fineAmt = res.fineAmount || ENFORCEMENT.LITTER_FINE_AMOUNT;
          state.cash += fineAmt;
          park.todayIncome.fines = (park.todayIncome.fines || 0) + fineAmt;
          v.weeklyFineCount = res.weeklyStrikes;
          if (res.newlyBanned) {
            addPopup(park, v.ownerFx, v.ownerFy, 'BANNED! (4/4 Fines)', '#e85d56');
            setVisitorThought(park, v, `${v.ownerName} banned after 4 litter fines this week!`, 4.8);
            showToast(`Banned! ${v.ownerName} & ${v.dogName} hit 4 litter fines this week.`);
            triggerHaptic('warning');
            v.departureReason = 'BANNED';
            routeVisitorToEntrance(v, park, 'BANNED');
            if (res.bannedRecord && res.bannedRecord.needsEscalationDecision) {
              pauseForDecisionModal('fourthBanEscalation');
            } else if (state.activeModal === 'banned') {
              openModal('banned');
            }
          } else {
            addPopup(park, v.ownerFx, v.ownerFy, `+$${fineAmt} Fine (${res.weeklyStrikes}/4)`, '#f4b942');
            setVisitorThought(park, v, `${v.ownerName} fined $${fineAmt} for not scooping! (${res.weeklyStrikes}/4)`, 4.2);
          }
          updateBannedBadges(park);
        }
      }

      if (v.activity === 'QUEUING') {
        // Stage 6 B4: repair orphaned QUEUING state if referenced structure is missing
        if (!v.queueStructureId || !park.structures.some((x) => x.id === v.queueStructureId)) {
          v.queueStructureId = null;
          v.queueSlotIndex = -1;
          v.queueWaitSec = 0;
          v.queueStallSec = 0;
          v.targetStructId = null;
          v.path = [];
          if (v.stayTimer <= 0) {
            routeVisitorToEntrance(v, park, 'NORMAL');
          } else {
            v.activity = 'ROAMING';
            v.actionTimer = 0.2;
            pickVisitorGoal(v, park);
          }
          continue;
        }
        // Stage 6 B3: allow visitors whose stay timer expires while QUEUING to depart cleanly
        if (v.stayTimer <= 0) {
          routeVisitorToEntrance(v, park, 'NORMAL');
          continue;
        }
        // Position, wait-time & FIFO advancement handled neatly by advanceStructureQueues()
        continue;
      }

      if (v.activity === 'PLAYING' && v.fetchState && BallLauncherFetch) {
        // Authoritative Ball Launcher fetch state machine drives movement, catch, ground chase & return
        continue;
      }

      if (v.activity === 'PLAYING' || v.activity === 'DRINKING' || v.activity === 'RESTING') {
        v.animPhase += simDt * 8;
        v.actionTimer -= simDt;
        if (v.activity === 'PLAYING') v.fun = Math.min(100, v.fun + simDt * 10);
        if (v.activity === 'DRINKING') v.thirst = Math.max(0, v.thirst - simDt * 25);
        if (v.actionTimer <= 0) {
          const activeSvc = visitorActiveService.get(v) || null;
          clearVisitorActiveService(v);
          if (activeSvc && activeSvc.structId && activeSvc.attendantId) {
            const svcStruct = (park.structures || []).find((x) => x.id === activeSvc.structId);
            const svcDef = svcStruct ? CATALOG.STRUCTURES[svcStruct.type] : null;
            const svcAtt = (park.staff || []).find((e) => e.id === activeSvc.attendantId && e.role === 'ATTENDANT');
            if (
              svcStruct &&
              svcDef &&
              svcDef.requiresAttendant &&
              svcAtt &&
              svcStruct.assignedAttendantId === svcAtt.id &&
              (!svcAtt.assignedStructureId || svcAtt.assignedStructureId === svcStruct.id)
            ) {
              recordStaffJobCompletion(park, svcAtt, 'GUEST_SERVICE');
            }
          }
          if (v.returnTile) {
            v.fx = v.returnTile.x + 0.5;
            v.fy = v.returnTile.y + 0.5;
            v.returnTile = null;
          }
          v.activeRideStructureId = null;
          v.targetStructId = null;
          v.activity = 'ROAMING';
          pickVisitorGoal(v, park);
        }
        continue;
      }

      const arrived = stepEntityAlongPath(v, 1.55, simDt, park, true);
      if (arrived) {
        if (v.activity === 'LEAVING') {
          if (BallLauncherFetch && v.fetchState) BallLauncherFetch.cancelFetchForVisitor(park, v);
          park.visitors.splice(i, 1);
          continue;
        }
        if (v.activity === 'WALKING_TO' && v.targetStructId) {
          const s = park.structures.find((x) => x.id === v.targetStructId);
          // Stage 6 B1: require structure to be unbroken, staffed (if attendant required), and reachable
          if (isStructureOpenForQueue(s, navCache)) {
            const cap = s.type === 'BALL_LAUNCHER' ? 1 : ParkNav.structureCapacity(s, CATALOG);
            const waStats = evaluateWaitingArea(park, s);
            const maxQueueCap = waStats ? waStats.queueCapacity : 8;
            const activeCount = countActiveUsers(park, s.id);
            const queueCount = park.visitors.filter((o) => o.activity === 'QUEUING' && o.queueStructureId === s.id).length;
            if (queueCount === 0 && activeCount < cap) {
              const entered = enterStructureNow(v, s, park, { enforceStaffing: true });
              if (!entered) pickVisitorGoal(v, park);
            } else if (queueCount < maxQueueCap) {
              v.activity = 'QUEUING';
              v.queueStructureId = s.id;
              v.queueSlotIndex = queueCount;
              v.queueWaitSec = 0;
              v.queueStallSec = 0;
              v.lastQueueFeedbackWaitSec = -999;
              v.path = [];
            } else {
              pickVisitorGoal(v, park);
            }
          } else {
            v.targetStructId = null;
            pickVisitorGoal(v, park);
          }
        } else {
          v.actionTimer -= simDt;
          if (v.actionTimer <= 0) pickVisitorGoal(v, park);
        }
      }
    }

    activeTickPathBudget = null;

    // Advance authoritative Ball Launcher fetch trajectories, airborne catches, ground chases & returns
    if (BallLauncherFetch) {
      BallLauncherFetch.tickFetchSystem(park, simDt, navCache, CATALOG, {
        onLaunch: (v) => {
          if (Math.random() < 0.35) setVisitorThought(park, v, `${v.dogName} locked onto the launch! 🎾`, 3.0);
        },
        onCatchAirborne: (v) => {
          addPopup(park, v.fx, v.fy, '🎾 Mid-Air Catch!', '#bef264');
          setVisitorThought(park, v, `${v.dogName} caught it mid-air! 🎾`, 3.6);
        },
        onCollectGround: (v) => {
          if (Math.random() < 0.45) setVisitorThought(park, v, `${v.dogName} chased it down! 🐾`, 3.2);
        },
        onVisitComplete: (v) => {
          if (v.returnTile && navCache && navCache.isWalkable(v.returnTile.x, v.returnTile.y)) {
            v.fx = v.returnTile.x + 0.5;
            v.fy = v.returnTile.y + 0.5;
          }
          v.returnTile = null;
          pickVisitorGoal(v, park);
        }
      });
    }

    // Advance ordered single-file ride/shop queues & smoothly step queued pairs forward
    advanceStructureQueues(park, simDt);

    // Update Staff (reconcile runtime-only litter & repair target claims across ticks)
    const litterById = new Map();
    for (const lit of park.litter) litterById.set(lit.id, lit);
    const structById = new Map();
    for (const s of park.structures) structById.set(s.id, s);

    const claimedLitterIds = new Set();
    const claimedRepairIds = new Set();

    for (const st of park.staff) {
      const rt = getStaffRuntimeTarget(st);
      const canClean = st.role === 'SCOOPER' || (st.role === 'CLEANER' && st.duty !== 'REPAIRS');
      const canRepair = st.role === 'CLEANER' && st.duty !== 'CLEANING';
      const hasPath = Array.isArray(st.path) && st.path.length > 0;

      if (rt.litterId) {
        const lit = litterById.get(rt.litterId);
        const stillValid = !!lit && canClean && (hasPath || Math.hypot(lit.fx - st.fx, lit.fy - st.fy) < 1.3);
        if (stillValid && !claimedLitterIds.has(rt.litterId)) {
          claimedLitterIds.add(rt.litterId);
        } else {
          if (hasPath && (!lit || !canClean)) st.path = [];
          rt.litterId = null;
        }
      }

      if (rt.repairStructId) {
        const s = structById.get(rt.repairStructId);
        const tiles = s ? navCache.interactionTilesByStruct.get(s.id) : null;
        const hasTiles = !!(tiles && tiles.length > 0);
        const onSpot = hasTiles && tiles.some((t) => t.x === Math.floor(st.fx) && t.y === Math.floor(st.fy));
        const stillValid = !!s && canRepair && structureNeedsRepair(s) && hasTiles && (hasPath || onSpot);
        if (stillValid && !claimedRepairIds.has(rt.repairStructId)) {
          claimedRepairIds.add(rt.repairStructId);
        } else {
          if (hasPath && (!s || !canRepair || !structureNeedsRepair(s) || !hasTiles)) st.path = [];
          rt.repairStructId = null;
        }
      }
    }

    for (const st of park.staff) {
      const rt = getStaffRuntimeTarget(st);
      if (!navCache.isWalkable(Math.floor(st.fx), Math.floor(st.fy))) {
        const safe = ParkNav.findNearestReachable(navCache, st.fx, st.fy);
        if (safe) {
          st.fx = safe.x + 0.5;
          st.fy = safe.y + 0.5;
          st.path = [];
          if (rt.litterId) { claimedLitterIds.delete(rt.litterId); rt.litterId = null; }
          if (rt.repairStructId) { claimedRepairIds.delete(rt.repairStructId); rt.repairStructId = null; }
        }
      }

      const effMult = staffEfficiencyMultiplier(st);
      if (st.role === 'TRAINER') {
        const funGain = (1.6 + st.level * 0.35) * effMult * simDt;
        for (const v of park.visitors) {
          if (v.activity === 'LEAVING') continue;
          if (Math.hypot(v.fx - st.fx, v.fy - st.fy) <= 7.5) {
            v.dogFun = Math.min(100, (v.dogFun ?? 75) + funGain);
            v.happiness = Math.min(100, (v.happiness ?? 75) + funGain * 0.45);
          }
        }
      }
      const roleSpeedMult = st.role === 'SCOOPER' ? 1.7 : 1.0;
      const arrived = stepEntityAlongPath(st, (1.8 + st.level * 0.15) * effMult * roleSpeedMult, simDt, park, false);
      if (!arrived) continue;

      const sx = Math.floor(st.fx);
      const sy = Math.floor(st.fy);
      let precomputedRepairTarget;

      if (st.role === 'ATTENDANT') {
        const mine = park.structures.find((s) => s.assignedAttendantId === st.id);
        if (mine) {
          const tiles = navCache.interactionTilesByStruct.get(mine.id);
          if (tiles && tiles.length > 0) {
            const t = tiles[0];
            if (sx !== t.x || sy !== t.y) {
              const path = ParkNav.findPath(navCache, park, sx, sy, [t]) ||
                (tiles.length > 1 ? ParkNav.findPath(navCache, park, sx, sy, tiles) : null);
              if (path) st.path = path.slice(1);
            }
          }
          continue;
        }
      } else if (st.role === 'SCOOPER' || (st.role === 'CLEANER' && st.duty !== 'REPAIRS')) {
        // Clean nearby litter immediately
        const nearLitIdx = park.litter.findIndex((l) => Math.hypot(l.fx - st.fx, l.fy - st.fy) < 1.3);
        if (nearLitIdx >= 0) {
          const cleaned = park.litter.splice(nearLitIdx, 1)[0];
          if (cleaned) {
            litterById.delete(cleaned.id);
            claimedLitterIds.delete(cleaned.id);
            if (rt.litterId === cleaned.id) rt.litterId = null;
            recordStaffJobCompletion(park, st, 'LITTER');
          }
          addPopup(park, st.fx, st.fy, '✨ Clean', '#4ade80');
          continue;
        }

        // Release any unfulfilled litter claim held by this employee before re-evaluating
        if (rt.litterId) {
          claimedLitterIds.delete(rt.litterId);
          rt.litterId = null;
        }

        if (st.role === 'CLEANER' && st.duty === 'FLOATING') {
          precomputedRepairTarget = findBestReachableRepairTarget(
            park,
            navCache,
            st,
            sx,
            sy,
            claimedRepairIds,
            rt.repairStructId
          );
        }
        const shouldPrioritizeRepair = !!precomputedRepairTarget;

        if (park.litter.length > 0 && !shouldPrioritizeRepair) {
          const unclaimedCandidates = [];
          for (const lit of park.litter) {
            if (claimedLitterIds.has(lit.id)) continue;
            unclaimedCandidates.push({ lit, dist: Math.hypot(lit.fx - st.fx, lit.fy - st.fy) });
          }
          unclaimedCandidates.sort((a, b) => a.dist - b.dist);
          let dispatchedLitter = false;
          for (const cand of unclaimedCandidates) {
            const path = ParkNav.findPath(navCache, park, sx, sy, [{ x: Math.floor(cand.lit.fx), y: Math.floor(cand.lit.fy) }]);
            if (path) {
              if (rt.repairStructId) {
                claimedRepairIds.delete(rt.repairStructId);
                rt.repairStructId = null;
              }
              rt.litterId = cand.lit.id;
              claimedLitterIds.add(cand.lit.id);
              st.path = path.slice(1);
              dispatchedLitter = true;
              break;
            }
          }
          if (dispatchedLitter) continue;
        }
      }

      if (st.role === 'CLEANER' && st.duty !== 'CLEANING') {
        // First check if already standing on an interaction tile of a damaged structure
        let onSpotStruct = null;
        if (rt.repairStructId) {
          const claimedS = structById.get(rt.repairStructId);
          const claimedTiles = claimedS ? navCache.interactionTilesByStruct.get(claimedS.id) : null;
          if (claimedS && structureNeedsRepair(claimedS) && claimedTiles && claimedTiles.some((t) => t.x === sx && t.y === sy)) {
            onSpotStruct = claimedS;
          }
        }
        if (!onSpotStruct) {
          for (const s of park.structures) {
            if (!structureNeedsRepair(s)) continue;
            const tiles = navCache.interactionTilesByStruct.get(s.id);
            if (tiles && tiles.some((t) => t.x === sx && t.y === sy)) {
              if (!onSpotStruct || (s.isBroken && !onSpotStruct.isBroken) || ((!!s.isBroken === !!onSpotStruct.isBroken) && (s.condition ?? 100) < (onSpotStruct.condition ?? 100))) {
                onSpotStruct = s;
              }
            }
          }
        }
        if (onSpotStruct && structureNeedsRepair(onSpotStruct)) {
          onSpotStruct.condition = 100;
          onSpotStruct.isBroken = false;
          if (rt.repairStructId === onSpotStruct.id) rt.repairStructId = null;
          claimedRepairIds.delete(onSpotStruct.id);
          recordStaffJobCompletion(park, st, 'REPAIR');
          addPopup(park, st.fx, st.fy, '🔧 Fixed!', '#38bdf8');
          if (state.tutorialStep === 10 && (!state.tutorialProgress.demoBrokenId || onSpotStruct.id === state.tutorialProgress.demoBrokenId)) {
            completeTutorialStep(10, 'Your Park Ranger handled the repair!');
          }
          continue;
        }

        // Release any unfulfilled repair claim held by this employee before selecting the best target
        if (rt.repairStructId) {
          claimedRepairIds.delete(rt.repairStructId);
          rt.repairStructId = null;
        }

        const repairTarget = precomputedRepairTarget !== undefined
          ? precomputedRepairTarget
          : findBestReachableRepairTarget(park, navCache, st, sx, sy, claimedRepairIds, null);
        if (repairTarget && repairTarget.path) {
          if (rt.litterId) {
            claimedLitterIds.delete(rt.litterId);
            rt.litterId = null;
          }
          rt.repairStructId = repairTarget.s.id;
          claimedRepairIds.add(repairTarget.s.id);
          st.path = repairTarget.path.slice(1);
          continue;
        }
      }

      // Patrol reachable tiles
      if (Math.random() < simDt * 0.5) {
        const arr = Array.from(navCache.reachable);
        if (arr.length > 0) {
          const pick = arr[Math.floor(Math.random() * arr.length)].split(',').map(Number);
          const path = ParkNav.findPath(navCache, park, sx, sy, [{ x: pick[0], y: pick[1] }]);
          if (path) st.path = path.slice(1);
        }
      }
    }

    // Enforce personal-space crowd separation across all owners, dogs & staff (zero clipping!)
    applyCrowdSeparation(park, navCache, simDt);

    // Tick periodic re-entry appeals for banned guests
    const newAppeals = tickBannedAppeals(park, simDt, false, state.dayNumber);
    if (newAppeals.length > 0) {
      const first = newAppeals[0];
      showToast(`Re-entry appeal from ${first.ownerName} ($${first.activeAppeal.baseOffer} offer)! Open Banned List.`);
      updateBannedBadges(park);
      if (state.activeModal === 'banned') openModal('banned');
    }

    // Recompute Park Rating smoothly (with balanced presentation bonus from upgraded/decorated ride waiting areas)
    const broken = park.structures.filter((s) => s.isBroken).length;
    const trainers = park.staff.filter((e) => e.role === 'TRAINER').length;
    const variety = new Set(park.structures.map((s) => s.type)).size;
    let waitingPresentationBonus = 0;
    for (const s of park.structures) {
      if (s.isBroken) continue;
      const wa = evaluateWaitingArea(park, s);
      if (!wa) continue;
      waitingPresentationBonus += (wa.waitingTier - 1) * 0.04 + (wa.comfort >= 70 ? 0.03 : 0);
    }
    waitingPresentationBonus = Math.min(0.35, waitingPresentationBonus);
    const litterScale = Math.max(
      1,
      1 + Math.max(0, (park.ownedPlots || []).length - 1) * 0.18 + Math.max(0, park.visitors.length - 28) * 0.012
    );
    const litterRatingPenalty = Math.min(1.8, (park.litter.length / litterScale) * 0.08);
    const targetRating = Math.max(
      0.5,
      Math.min(5.0, 1.1 + variety * 0.34 + trainers * 0.25 + park.ownedPlots.length * 0.18 + waitingPresentationBonus - broken * 0.35 - litterRatingPenalty - park.blockedStructureIds.length * 0.2)
    );
    park.rating += (targetRating - park.rating) * Math.min(1, simDt * 0.25);
    checkCrowdRatingMilestone(park);
  }

  function countActiveUsers(park, structId) {
    let n = 0;
    for (const v of park.visitors) {
      if (v.activity === 'PLAYING' && v.activeRideStructureId === structId) n++;
      else if ((v.activity === 'DRINKING' || v.activity === 'RESTING') && v.targetStructId === structId) n++;
    }
    return n;
  }

  function enterStructureNow(v, s, park, opts = null) {
    clearVisitorActiveService(v);
    const def = s ? CATALOG.STRUCTURES[s.type] : null;
    const enforceStaffing = !!(opts && opts.enforceStaffing);
    if (!s || !def || s.isBroken || isStructureRefurbishing(s) || (enforceStaffing && def.requiresAttendant && !s.assignedAttendantId)) {
      if (v) {
        v.queueStructureId = null;
        v.queueSlotIndex = -1;
        v.queueWaitSec = 0;
        v.queueStallSec = 0;
        v.targetStructId = null;
        v.path = [];
      }
      return false;
    }
    v.queueStructureId = null;
    v.queueSlotIndex = -1;
    v.queueWaitSec = 0;
    v.queueStallSec = 0;
    v.lastQueueFeedbackWaitSec = -999;
    v.lastAbandonedStructId = null;
    v.path = [];
    s.usesToday = (s.usesToday || 0) + 1;
    s.totalUses = (s.totalUses || 0) + 1;
    s.condition = Math.max(0, s.condition - (1.8 / s.tier));
    if (s.condition <= 0) s.isBroken = true;

    const priceEval = evaluateStructurePriceValue(park, s);
    if (s.price > 0) {
      state.cash += s.price;
      s.revToday = (s.revToday || 0) + s.price;
      s.totalRevenue = (s.totalRevenue || 0) + s.price;
      if (def.isPaidRide) park.todayIncome.rides += s.price;
      else park.todayIncome.shops += s.price;
      addPopup(park, v.fx, v.fy, `+$${s.price}`, '#f4b942');
    }

    const tierTitle = structureTierName(s.type, s.tier);
    if (def.isPlay) {
      const { w, h } = ParkNav.structSize(s, CATALOG);
      const layout = ParkNav.getWaitingAreaLayout(s, CATALOG);
      if (layout) {
        const eqCx = layout.equipBox.x + layout.equipBox.w * 0.5;
        const eqCy = layout.equipBox.y + layout.equipBox.h * 0.5;
        const activeIdx = countActiveUsers(park, s.id);
        const reachableWaits = layout.waitTiles.filter((wt) => navCache && navCache.reachable.has(IsoMath.tileKey(wt.x, wt.y)));
        const viewPool = reachableWaits.length >= 3
          ? reachableWaits.slice(0, reachableWaits.length - 1)
          : (reachableWaits.length > 0 ? reachableWaits : [layout.viewTile]);
        const viewSpot = viewPool[activeIdx % viewPool.length] || layout.viewTile;
        const exitReachable = layout.exitTile && navCache && navCache.reachable.has(IsoMath.tileKey(layout.exitTile.x, layout.exitTile.y));
        const dismountTile = exitReachable
          ? { x: layout.exitTile.x, y: layout.exitTile.y }
          : (viewSpot ? { x: viewSpot.x, y: viewSpot.y } : { x: Math.floor(v.fx), y: Math.floor(v.fy) });

        // Spread watching owners gently along the waiting strip so they watch comfortably without blocking dog exit
        const lateralJitter = ((activeIdx % 3) - 1) * 0.16;
        const alongX = -layout.outDir[1];
        const alongY = layout.outDir[0];
        v.returnTile = dismountTile;
        v.ownerFx = viewSpot.x + 0.5 + alongX * lateralJitter + layout.outDir[0] * 0.14;
        v.ownerFy = viewSpot.y + 0.5 + alongY * lateralJitter + layout.outDir[1] * 0.14;
        v.ownerYaw = Math.atan2(eqCy - v.ownerFy, eqCx - v.ownerFx);
        v.ownerMovingNow = false;
        v.fx = eqCx;
        v.fy = eqCy;
      } else {
        v.returnTile = { x: Math.floor(v.fx), y: Math.floor(v.fy) };
        v.ownerFx = v.returnTile.x + 0.5;
        v.ownerFy = v.returnTile.y + 0.5;
        v.fx = s.x + w * 0.5;
        v.fy = s.y + h * 0.5;
      }
      v.activeRideStructureId = s.id;
      v.activity = 'PLAYING';
      if (s.type === 'BALL_LAUNCHER' && BallLauncherFetch) {
        v.actionTimer = 30;
        BallLauncherFetch.startFetchSession(park, v, s, navCache, CATALOG);
      } else {
        let playDuration = def.isPaidRide ? 8.5 : 5.5;
        if (def.isPaidRide && s.assignedAttendantId) {
          const att = (park.staff || []).find((e) => e.id === s.assignedAttendantId);
          const attLvl = att ? Math.max(1, Math.min(5, att.level || 1)) : 1;
          const wt = Math.max(1, Math.min(3, Math.trunc(Number(s.waitingTier) || 1)));
          const speedUp = Math.min(0.22, (wt - 1) * 0.06 + (attLvl - 1) * 0.03);
          playDuration = Number((playDuration * (1 - speedUp)).toFixed(2));
        }
        v.actionTimer = playDuration;
      }
      if (priceEval && priceEval.isOverpriced) {
        setVisitorThought(park, v, `$${s.price} for ${def.short} feels steep (fair ~$${priceEval.fairPrice})`, 4.6);
      } else {
        setVisitorThought(park, v, `${v.dogName} loves the ${tierTitle}!`, 4.6);
      }
      if (Math.random() < 0.08) {
        const cleanScore = computeCleanliness(park);
        if (priceEval && priceEval.isOverpriced) {
          postRichSocialReview(park, {
            author: `${v.ownerName} & ${v.dogName}`,
            breed: v.breed,
            stars: 2,
            topic: 'pricing',
            sentiment: 'complaint',
            text: `${v.dogName} liked the ${tierTitle}, but $${s.price} is steep for Tier ${s.tier} (fair is ~$${priceEval.fairPrice}).`,
            hashtags: ['#TicketPrices', '#BarkitectPark'],
            hint: priceEval.reason,
            visitorId: v.id
          });
        } else if (cleanScore < 78 && Math.random() < 0.35) {
          postRichSocialReview(park, {
            author: `${v.ownerName} & ${v.dogName}`,
            breed: v.breed,
            stars: 3,
            topic: 'cleanliness',
            sentiment: 'mixed',
            text: `Great fun on the ${tierTitle}, though paths could use another Scoop Crew or Waste Station!`,
            hashtags: ['#KeepItClean', '#DogPark'],
            hint: `Cleanliness is ${cleanScore}%. Add a Waste Station or Scoop Crew.`,
            visitorId: v.id
          });
        } else {
          postRichSocialReview(park, {
            author: `${v.ownerName} & ${v.dogName}`,
            breed: v.breed,
            stars: 5,
            topic: 'attractions',
            sentiment: 'rave',
            text: `${v.dogName} the ${v.breed} had an absolute blast on the ${tierTitle}! ${priceEval && priceEval.isBargain ? 'Amazing ticket value too!' : 'Worth every paw step!'}`,
            hashtags: ['#GoodBoy', `#${def.short.replace(/[^A-Za-z0-9]/g, '')}`, '#5StarPark'],
            hint: priceEval ? priceEval.reason : `Tier ${s.tier} attraction keeping guests thrilled!`,
            visitorId: v.id
          });
        }
      }
    } else if (s.type === 'WATER_BOWL') {
      v.targetStructId = s.id;
      v.activity = 'DRINKING';
      v.actionTimer = 3.2;
      v.isMovingNow = false;
      v.ownerMovingNow = false;
      setVisitorThought(park, v, `${v.dogName} cooled off at the ${tierTitle}!`, 3.6);
    } else {
      v.targetStructId = s.id;
      v.activity = 'RESTING';
      v.actionTimer = 3.0;
      v.isMovingNow = false;
      v.ownerMovingNow = false;
      if (s.type === 'BENCH') {
        const bRot = (((s.rotation || 0) % 4) + 4) % 4;
        const bDir = bRot === 1 ? [-1, 0] : bRot === 2 ? [0, -1] : bRot === 3 ? [1, 0] : [0, 1];
        const benchYaw = Math.atan2(bDir[1], bDir[0]);
        v.ownerYaw = benchYaw;
        v.yaw = benchYaw;
      }
      const msg = s.type === 'BENCH'
        ? `${v.ownerName} & ${v.dogName} are relaxing at the ${tierTitle}!`
        : priceEval && priceEval.isOverpriced
          ? `$${s.price} at ${def.short} is pricey (fair ~$${priceEval.fairPrice})`
          : `${v.ownerName} loved the ${tierTitle}!`;
      setVisitorThought(park, v, msg, 3.8);
    }
    if (def.requiresAttendant && s.assignedAttendantId) {
      const assignedAtt = (park.staff || []).find((e) => e.id === s.assignedAttendantId && e.role === 'ATTENDANT');
      if (assignedAtt && (!assignedAtt.assignedStructureId || assignedAtt.assignedStructureId === s.id)) {
        visitorActiveService.set(v, { structId: s.id, attendantId: assignedAtt.id });
      }
    }
    return true;
  }

  function advanceStructureQueues(park, dt) {
    if (!park || !(dt > 0)) return;
    const byStruct = new Map();
    for (const v of park.visitors) {
      if (!v || v.activity !== 'QUEUING') continue;
      // Stage 6 B4: heal orphaned QUEUING state with null queueStructureId
      if (!v.queueStructureId) {
        v.queueSlotIndex = -1;
        v.queueWaitSec = 0;
        v.queueStallSec = 0;
        v.targetStructId = null;
        v.path = [];
        if ((v.stayTimer ?? 0) <= 0) {
          routeVisitorToEntrance(v, park, 'NORMAL');
        } else {
          v.activity = 'ROAMING';
          v.actionTimer = 0.2;
          if (navCache) pickVisitorGoal(v, park);
        }
        continue;
      }
      // Stage 6 B3: allow expired stayTimer visitors to depart cleanly even if advanceStructureQueues runs directly
      if ((v.stayTimer ?? 0) <= 0) {
        routeVisitorToEntrance(v, park, 'NORMAL');
        continue;
      }
      if (!byStruct.has(v.queueStructureId)) byStruct.set(v.queueStructureId, []);
      byStruct.get(v.queueStructureId).push(v);
    }
    const turnBlend = Math.min(1, 1 - Math.exp(-8.5 * dt));

    for (const [structId, list] of byStruct.entries()) {
      const s = park.structures.find((x) => x.id === structId);
      const isBlocked = !!(s && navCache && navCache.interactionTilesByStruct && (() => {
        const t = navCache.interactionTilesByStruct.get(s.id);
        return !t || t.length === 0;
      })());
      const isRefurb = !!(s && isStructureRefurbishing(s));
      if (!s || s.isBroken || isRefurb || isBlocked) {
        releaseQueueForStructure(park, structId, !s ? 'deleted' : s.isBroken ? 'broken' : isRefurb ? 'refurbishing' : 'blocked');
        continue;
      }

      const def = CATALOG.STRUCTURES[s.type];
      const unstaffed = !!(def && def.requiresAttendant && !s.assignedAttendantId);
      const cap = s.type === 'BALL_LAUNCHER' ? 1 : ParkNav.structureCapacity(s, CATALOG);
      let activeCount = countActiveUsers(park, s.id);
      if (unstaffed && activeCount === 0) {
        releaseQueueForStructure(park, structId, 'unstaffed');
        continue;
      }

      list.sort((a, b) => (a.queueSlotIndex - b.queueSlotIndex) || String(a.id).localeCompare(String(b.id)));
      const waStats = evaluateWaitingArea(park, s);
      const comfortInfo = getEffectiveQueueComfort(waStats, park.weather || 'SUNNY', s.type);
      const maxQSlots = Math.max(waStats ? waStats.queueCapacity : 8, list.length);
      const slots = ParkNav.computeQueueSlots(navCache, park, s, CATALOG, maxQSlots);
      if (slots.length === 0) {
        releaseQueueForStructure(park, structId, 'blocked');
        continue;
      }

      let startIdx = 0;

      // Board head-of-line visitors in strict FIFO order whenever staffed, unbroken, not refurbishing & capacity opens up
      while (!unstaffed && !s.isBroken && !isStructureRefurbishing(s) && startIdx < list.length && activeCount < cap) {
        const head = list[startIdx];
        const headSlot = slots[0];
        const distHead = Math.hypot(head.fx - headSlot.fx, head.fy - headSlot.fy);
        if (distHead <= 0.65) {
          head.queueStallSec = 0;
          const entered = enterStructureNow(head, s, park, { enforceStaffing: true });
          if (!entered) break;
          activeCount++;
          startIdx++;
        } else {
          // Stage 6 B6: prevent stalled head-of-line visitor from trapping the entire queue indefinitely
          head.queueStallSec = (head.queueStallSec || 0) + dt;
          if (head.queueStallSec >= 4.0) {
            head.queueStructureId = null;
            head.queueSlotIndex = -1;
            head.queueWaitSec = 0;
            head.queueStallSec = 0;
            head.targetStructId = null;
            head.path = [];
            head.activity = 'ROAMING';
            head.actionTimer = 0.2;
            if (navCache) pickVisitorGoal(head, park);
            startIdx++;
            continue;
          }
          break;
        }
      }

      if (s.isBroken) {
        releaseQueueForStructure(park, structId, 'broken');
        continue;
      }

      // Smoothly move remaining queued guests into single-file slots & update wait time, happiness & weather effects
      const moveStep = 1.45 * dt;
      let nextSlotIdx = 0;
      for (let qIdx = startIdx; qIdx < list.length; qIdx++) {
        const v = list[qIdx];
        if (!v || v.activity !== 'QUEUING') continue;

        v.queueWaitSec = (typeof v.queueWaitSec === 'number' && Number.isFinite(v.queueWaitSec) ? v.queueWaitSec : 0) + dt;
        if (typeof v.happiness !== 'number' || !Number.isFinite(v.happiness)) v.happiness = 75;

        // Phase 2B & 2D: Weather-adjusted queue comfort & wait-time happiness mechanics
        const effComfort = comfortInfo.effectiveComfort;
        if (v.queueWaitSec <= comfortInfo.graceSec) {
          if (effComfort >= 55) {
            // Preserves exact WA6 positive comfort boost formula for comfortable short waits
            v.happiness = Math.min(100, v.happiness + (effComfort - 45) * 0.025 * dt);
          } else if (effComfort < 35) {
            v.happiness = Math.max(0, v.happiness - (35 - effComfort) * 0.04 * dt);
          }
        } else {
          const decayRate = computeQueueOvertimeDecayPerSec(v.queueWaitSec, comfortInfo.graceSec, effComfort);
          v.happiness = Math.max(0, v.happiness - decayRate * dt);
        }

        // Water-station proximity synergy vs outdoor heatwave thirst drift (+35% over 1.1/s base)
        if (waStats && waStats.hasWaterSynergy) {
          v.thirst = Math.max(0, v.thirst - dt * 0.55);
        } else if (comfortInfo.weather === 'HEATWAVE' && !comfortInfo.hasWaterMitigation && comfortInfo.waitingTier < 3) {
          v.thirst = Math.min(100, (v.thirst || 0) + dt * 1.1 * 0.35);
        }

        // Phase 2C: Queue abandonment when max wait is reached or happiness drops to <= 30
        if (v.queueWaitSec >= comfortInfo.maxWaitSec || v.happiness <= 30) {
          abandonQueue(park, v, s, v.queueWaitSec >= comfortInfo.maxWaitSec ? 'WAIT_TIMEOUT' : 'LOW_HAPPINESS');
          continue;
        }

        // Non-spammy queue feedback (minimum 12s sim cooldown per visitor; never overwrites active thought)
        const lastFeedbackAt = typeof v.lastQueueFeedbackWaitSec === 'number' ? v.lastQueueFeedbackWaitSec : -999;
        if (
          !v.thoughtBubble &&
          (v.queueWaitSec - lastFeedbackAt) >= 12 &&
          (v.queueWaitSec > comfortInfo.graceSec || (effComfort < 35 && v.queueWaitSec >= 6))
        ) {
          let waitMsg = 'This line is taking a while...';
          if (comfortInfo.weather === 'RAINY' && comfortInfo.weatherModifier < 0) {
            waitMsg = 'Getting soaked waiting in line...';
          } else if (comfortInfo.weather === 'HEATWAVE' && comfortInfo.weatherModifier < 0) {
            waitMsg = 'So hot waiting in line...';
          }
          setVisitorThought(park, v, waitMsg, 3.8);
          v.lastQueueFeedbackWaitSec = v.queueWaitSec;
        }

        const slotIdx = Math.min(nextSlotIdx, slots.length - 1);
        nextSlotIdx++;
        v.queueSlotIndex = slotIdx;
        const slot = slots[slotIdx];
        const dx = slot.fx - v.fx;
        const dy = slot.fy - v.fy;
        const d = Math.hypot(dx, dy);
        if (d > 0.06) {
          const prevX = v.fx;
          const prevY = v.fy;
          const step = Math.min(d, moveStep);
          const [nx, ny] = ParkNav.tryNudgeWalkable(navCache, v.fx, v.fy, (dx / d) * step, (dy / d) * step);
          v.fx = nx;
          v.fy = ny;
          const movedDist = Math.hypot(nx - prevX, ny - prevY);
          if (slotIdx === 0 && movedDist >= 0.02) {
            v.queueStallSec = Math.max(0, (v.queueStallSec || 0) - dt * 0.5);
          }
          v.yaw = lerpAngle(v.yaw, Math.atan2(dy, dx), turnBlend);
          v.isMovingNow = true;
          v.animPhase = (v.animPhase || 0) + dt * 7.5;
        } else {
          if (slotIdx === 0) v.queueStallSec = 0;
          v.yaw = lerpAngle(v.yaw, slot.faceYaw, turnBlend);
          v.isMovingNow = false;
        }

        // Heel owner cleanly beside dog at a comfortable 0.44-tile right lateral offset (never overlapping!)
        const perpX = -Math.sin(slot.faceYaw);
        const perpY = Math.cos(slot.faceYaw);
        const targetOx = v.fx + perpX * 0.42 - Math.cos(slot.faceYaw) * 0.14;
        const targetOy = v.fy + perpY * 0.42 - Math.sin(slot.faceYaw) * 0.14;
        const odx = targetOx - v.ownerFx;
        const ody = targetOy - v.ownerFy;
        const od = Math.hypot(odx, ody);
        if (od > 0.08) {
          const oStep = Math.min(od, moveStep);
          const [nox, noy] = ParkNav.tryNudgeWalkable(navCache, v.ownerFx, v.ownerFy, (odx / od) * oStep, (ody / od) * oStep);
          v.ownerFx = nox;
          v.ownerFy = noy;
          v.ownerYaw = lerpAngle(v.ownerYaw, Math.atan2(ody, odx), turnBlend);
          v.ownerMovingNow = true;
        } else {
          v.ownerYaw = lerpAngle(v.ownerYaw, slot.faceYaw, turnBlend);
          v.ownerMovingNow = false;
        }
      }
    }
  }

  function applyCrowdSeparation(park, cache, dt) {
    if (!cache || dt <= 0) return;
    const maxPush = Math.min(0.18, dt * 1.9);
    const actors = [];

    for (const v of park.visitors) {
      const riding = v.activity === 'PLAYING' && !!v.activeRideStructureId && !v.fetchState;
      // Owner is always grounded on walkable park space
      actors.push({
        kind: 'OWNER',
        id: v.id,
        ref: v,
        isOwnerField: true,
        x: v.ownerFx,
        y: v.ownerFy,
        dx: 0,
        dy: 0,
        moving: !!v.ownerMovingNow,
        yaw: typeof v.ownerYaw === 'number' ? v.ownerYaw : 0,
        weight: v.activity === 'QUEUING' ? 0.55 : 1.0
      });
      if (!riding) {
        actors.push({
          kind: 'DOG',
          id: v.id,
          ref: v,
          isOwnerField: false,
          x: v.fx,
          y: v.fy,
          dx: 0,
          dy: 0,
          moving: !!v.isMovingNow,
          yaw: typeof v.yaw === 'number' ? v.yaw : 0,
          weight: v.fetchState ? 0.42 : (v.activity === 'QUEUING' ? 0.50 : 1.0)
        });
      }
    }
    for (const st of park.staff) {
      const stationedAttendant = st.role === 'ATTENDANT' && !!st.assignedStructureId && (!st.path || st.path.length === 0);
      actors.push({
        kind: 'STAFF',
        id: st.id,
        ref: st,
        isOwnerField: false,
        x: st.fx,
        y: st.fy,
        dx: 0,
        dy: 0,
        moving: !stationedAttendant && !!st.isMovingNow,
        yaw: typeof st.yaw === 'number' ? st.yaw : 0,
        weight: stationedAttendant ? 0 : 0.9
      });
    }

    const pairRadius = (a, b) => {
      if (a.id === b.id && ((a.kind === 'OWNER' && b.kind === 'DOG') || (a.kind === 'DOG' && b.kind === 'OWNER'))) {
        return 0.42;
      }
      if (a.kind === 'OWNER' && b.kind === 'OWNER') return 0.62;
      if (a.kind === 'DOG' && b.kind === 'DOG') return 0.50;
      if ((a.kind === 'OWNER' && b.kind === 'DOG') || (a.kind === 'DOG' && b.kind === 'OWNER')) return 0.52;
      if (a.kind === 'STAFF' && b.kind === 'STAFF') return 0.58;
      return 0.56;
    };

    // Uniform 2D spatial hash grid (cellSize = 1.0 > max pairRadius 0.62) for O(N) mega-park separation
    const spatialGrid = new Map();
    const cellKey = (cx, cy) => ((cx + 64) << 8) | ((cy + 64) & 255);
    for (let i = 0; i < actors.length; i++) {
      const cx = Math.floor(actors[i].x);
      const cy = Math.floor(actors[i].y);
      const k = cellKey(cx, cy);
      let bucket = spatialGrid.get(k);
      if (!bucket) {
        bucket = [];
        spatialGrid.set(k, bucket);
      }
      bucket.push(i);
    }

    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      const cx = Math.floor(a.x);
      const cy = Math.floor(a.y);
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          const bucket = spatialGrid.get(cellKey(cx + ox, cy + oy));
          if (!bucket) continue;
          for (let bi = 0; bi < bucket.length; bi++) {
            const j = bucket[bi];
            if (j <= i) continue;
            const b = actors[j];
            const minR = pairRadius(a, b);
            let rx = a.x - b.x;
            let ry = a.y - b.y;
            let dist = Math.hypot(rx, ry);
            if (dist >= minR) continue;
            if (dist < 0.001) {
              // Deterministic tie-breaker so stacked spawns separate immediately
              const ang = ((i * 1.7 + j * 2.3) % 6.283);
              rx = Math.cos(ang);
              ry = Math.sin(ang);
              dist = 0.001;
            } else {
              rx /= dist;
              ry /= dist;
            }
            const overlap = minR - dist;
            const force = Math.min(maxPush, overlap * 0.58);
            const wSum = a.weight + b.weight || 1;
            const wa = a.weight / wSum;
            const wb = b.weight / wSum;
            a.dx += rx * force * wa;
            a.dy += ry * force * wa;
            b.dx -= rx * force * wb;
            b.dy -= ry * force * wb;

            // Subtle polite right-hand sidestep when two walking entities pass head-on
            if (a.moving && b.moving && a.id !== b.id) {
              const dotDir = Math.cos(a.yaw) * Math.cos(b.yaw) + Math.sin(a.yaw) * Math.sin(b.yaw);
              if (dotDir < -0.35) {
                const side = force * 0.28;
                a.dx += -Math.sin(a.yaw) * side;
                a.dy += Math.cos(a.yaw) * side;
                b.dx += -Math.sin(b.yaw) * side;
                b.dy += Math.cos(b.yaw) * side;
              }
            }
          }
        }
      }
    }

    for (const a of actors) {
      if (Math.abs(a.dx) < 1e-5 && Math.abs(a.dy) < 1e-5) continue;
      const len = Math.hypot(a.dx, a.dy);
      const scale = len > maxPush ? (maxPush / len) : 1;
      const [nx, ny] = ParkNav.tryNudgeWalkable(cache, a.x, a.y, a.dx * scale, a.dy * scale);
      if (a.isOwnerField) {
        a.ref.ownerFx = nx;
        a.ref.ownerFy = ny;
      } else {
        a.ref.fx = nx;
        a.ref.fy = ny;
      }
    }
  }

  // Exact ParkEconomy staff wage, morale & efficiency parity
  function staffMarketWage(st) {
    const def = CATALOG.STAFF_ROLES[st.role] || CATALOG.STAFF_ROLES.SCOOPER;
    const lvl = Math.max(1, Math.min(5, st.level || 1));
    return def.wage + (lvl - 1) * 10;
  }

  function staffMinWage(st) {
    return Math.max(10, Math.round(staffMarketWage(st) * 0.6));
  }

  function staffMaxWage(st) {
    return Math.max(staffMinWage(st) + 10, Math.round(staffMarketWage(st) * 1.6));
  }

  function staffEffectiveWage(st) {
    if (typeof st.customWage === 'number' && st.customWage > 0) {
      return Math.max(staffMinWage(st), Math.min(staffMaxWage(st), Math.round(st.customWage)));
    }
    return staffMarketWage(st);
  }

  function evaluateStaffPay(st) {
    const fair = staffMarketWage(st);
    const paid = staffEffectiveWage(st);
    const ratio = paid / Math.max(1, fair);
    if (ratio < 0.85) return { tier: 'UNDERPAID', label: 'Underpaid', cls: 'coral', ratio, fair, paid };
    if (ratio <= 1.15) return { tier: 'FAIR', label: 'Fair Pay', cls: 'green', ratio, fair, paid };
    return { tier: 'GENEROUS', label: 'Generous Pay', cls: 'gold', ratio, fair, paid };
  }

  function staffEfficiencyMultiplier(st) {
    const morale = Math.max(10, Math.min(100, st.morale ?? 78));
    const pay = evaluateStaffPay(st);
    let m = 0.72 + (morale / 100) * 0.42;
    if (pay.tier === 'GENEROUS') m += 0.08;
    else if (pay.tier === 'UNDERPAID') m -= 0.08;
    return Math.max(0.62, Math.min(1.30, m));
  }

  const CLEANER_REPAIR_THRESHOLD = 70;
  const STAFF_MORALE_WARN_THRESHOLD = 30;
  const STAFF_MORALE_CRITICAL_THRESHOLD = 20;
  const staffRuntimeTargets = new WeakMap();
  const visitorActiveService = new WeakMap();
  const activeRosterWageDragIds = new Set();
  const deferredRosterSyncStaffIds = new Set();

  function clearRosterInteractionState(staffId) {
    if (typeof staffId === 'string') {
      activeRosterWageDragIds.delete(staffId);
      deferredRosterSyncStaffIds.delete(staffId);
    } else {
      activeRosterWageDragIds.clear();
      deferredRosterSyncStaffIds.clear();
    }
  }

  function getStaffProgressViewModel(st) {
    const xpInfo = StaffSystem && typeof StaffSystem.getXpProgress === 'function'
      ? StaffSystem.getXpProgress(st)
      : { level: st.level || 1, xp: st.xp || 0, nextThreshold: 100, pct: 0, isMaxLevel: (st.level || 1) >= 5 };
    const jobsToday = StaffSystem && typeof StaffSystem.sanitizeJobCount === 'function'
      ? StaffSystem.sanitizeJobCount(st.jobsToday)
      : Math.max(0, Math.floor(Number(st.jobsToday) || 0));
    const totalJobs = StaffSystem && typeof StaffSystem.sanitizeJobCount === 'function'
      ? StaffSystem.sanitizeJobCount(st.totalJobs)
      : Math.max(0, Math.floor(Number(st.totalJobs) || 0));
    const safeName = st && st.name ? String(st.name) : 'Staff';
    const xpTitleText = xpInfo.isMaxLevel ? 'Level 5 • Max Level' : `XP to Lvl ${xpInfo.level + 1}`;
    const xpBadgeText = xpInfo.isMaxLevel ? `MAX LEVEL (${xpInfo.xp} XP)` : `${xpInfo.xp} / ${xpInfo.nextThreshold} XP`;
    const xpRosterTextHtml = xpInfo.isMaxLevel
      ? `<strong>Lvl 5 • Max Level</strong> (${xpInfo.xp} XP)`
      : `XP: <strong>${xpInfo.xp} / ${xpInfo.nextThreshold}</strong> to Lvl ${xpInfo.level + 1}`;
    const xpAriaLabel = `Work experience progress for ${safeName}`;
    const xpAriaMax = xpInfo.isMaxLevel ? 700 : (xpInfo.nextThreshold || 100);
    const xpAriaValueText = xpInfo.isMaxLevel
      ? `Level 5 max level (${xpInfo.xp} XP)`
      : `${xpInfo.xp} of ${xpInfo.nextThreshold} XP toward Level ${xpInfo.level + 1}`;
    return {
      xpInfo,
      jobsToday,
      totalJobs,
      xpTitleText,
      xpBadgeText,
      xpRosterTextHtml,
      xpAriaLabel,
      xpAriaMax,
      xpAriaValueText
    };
  }

  function renderSharedMoraleBarHtml(morale, mState, staffName) {
    const safePct = Math.round(clampPct(morale));
    const safeName = escapeHtml(staffName || 'Staff');
    const safeLbl = escapeHtml(mState.label || 'Morale');
    return `<div class="morale-bar-wrap" role="progressbar" aria-label="Morale for ${safeName}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${safePct}" aria-valuetext="${safePct}% ${safeLbl}"><div class="morale-bar-fill ${escapeHtml(mState.cls)}" style="width:${safePct}%"></div></div>`;
  }

  function renderSharedMoraleTrendHtml(trend, attr) {
    if (!trend) return '';
    const summaryText = trend.summary || trend.label || 'Tracking';
    const barsHtml = trend.bars.length > 0
      ? `<div class="morale-trend-bars" role="img" aria-label="7-day morale trend: ${escapeHtml(summaryText)}">${trend.bars.map((b) =>
          `<span class="morale-trend-bar ${escapeHtml(b.cls)}" style="height:${Math.max(18, Math.round(b.morale))}%" title="Day ${b.day}: ${b.morale}%" aria-hidden="true"></span>`
        ).join('')}</div>`
      : `<span class="morale-trend-summary">${escapeHtml(summaryText)}</span>`;
    return `<div class="morale-trend-row" ${attr} data-trend-dir="${escapeHtml(trend.direction)}">
      <span>Trend: <span class="pill-badge ${escapeHtml(trend.cls)}">${escapeHtml(trend.arrow)} ${escapeHtml(trend.label)}</span></span>
      ${barsHtml}
    </div>`;
  }

  function renderSharedTrainingPreviewHtml(trainPreview, attr, compact = false) {
    if (!trainPreview) return '';
    const heading = compact
      ? `<div><strong>Train Lvl ${trainPreview.currentLevel} → Lvl ${trainPreview.nextLevel}:</strong> Cost $${trainPreview.trainingCost} • Market wage $${trainPreview.currentMarketWage} → $${trainPreview.nextMarketWage}/day</div>`
      : `<div><strong>Training Preview:</strong> Lvl ${trainPreview.currentLevel} → Lvl ${trainPreview.nextLevel} • Cost: <strong>$${trainPreview.trainingCost}</strong></div>
          <div>Market Wage: $${trainPreview.currentMarketWage}/day → $${trainPreview.nextMarketWage}/day</div>`;
    const note = trainPreview.hasCustomWage
      ? `<div class="staff-train-preview-note">Custom wage preserved ($${trainPreview.customWagePreservedValue}/day) — training does not change actual custom pay.</div>`
      : compact
        ? `<div class="staff-train-preview-note">Standard pay tracks market wage ($${trainPreview.nextMarketWage}/day after training).</div>`
        : `<div class="staff-train-preview-note">Standard pay updates with market wage ($${trainPreview.nextMarketWage}/day).</div>`;
    return `<div class="staff-train-preview" ${attr}>${heading}${note}</div>`;
  }

  function renderSharedPayClarityHtml(paySummary, attr) {
    if (!paySummary) return '';
    return `<div class="staff-pay-clarity" ${attr} data-pay-band="${escapeHtml(paySummary.band)}">
      <div>${escapeHtml(paySummary.comparisonText)}</div>
      <div class="staff-pay-clarity-note">${escapeHtml(paySummary.moraleNote)}</div>
      ${paySummary.declinedNote ? `<div class="staff-declined-note">• ${escapeHtml(paySummary.declinedNote)}</div>` : ''}
    </div>`;
  }

  function findVisibleRosterCard(staffId) {
    if (state.activeModal !== 'staffRoster') return null;
    if ((uiFilters.staffTab || 'roster') !== 'roster') return null;
    const modalBody = document.getElementById('modal-body');
    if (!modalBody) return null;
    const cards = modalBody.querySelectorAll('[data-staff-card]');
    for (const card of cards) {
      if (card.dataset && card.dataset.staffCard === staffId) return card;
    }
    return null;
  }

  function syncLiveStaffProgressUI(park, st, xpRes) {
    if (!park || park !== activePark() || !st || !st.id) return;
    const liveSt = Array.isArray(park.staff) ? park.staff.find((x) => x.id === st.id) : null;
    if (!liveSt) {
      clearRosterInteractionState(st.id);
      return;
    }

    const vm = getStaffProgressViewModel(liveSt);
    const leveledUp = Boolean(xpRes && xpRes.leveledUp);

    // 1. Live update for open Staff Inspector showing this exact employee
    if (state.inspector && state.inspector.kind === 'staff' && state.inspector.id === liveSt.id) {
      const inspCard = document.getElementById('inspector-card');
      if (inspCard && !inspCard.classList.contains('hidden')) {
        if (leveledUp) {
          renderInspector();
        } else {
          const xpHeading = document.getElementById('insp-xp-heading');
          if (xpHeading) xpHeading.textContent = vm.xpTitleText;
          const xpLabel = document.getElementById('insp-xp-label');
          if (xpLabel) {
            xpLabel.textContent = vm.xpBadgeText;
            xpLabel.className = `pill-badge ${vm.xpInfo.isMaxLevel ? 'gold' : 'sky'}`;
          }
          const xpWrap = document.getElementById('insp-xp-bar-wrap');
          if (xpWrap) {
            xpWrap.setAttribute('aria-valuenow', String(vm.xpInfo.xp));
            xpWrap.setAttribute('aria-valuemax', String(vm.xpAriaMax));
            xpWrap.setAttribute('aria-valuetext', vm.xpAriaValueText);
          }
          const xpBar = document.getElementById('insp-xp-bar');
          if (xpBar) {
            xpBar.style.width = `${vm.xpInfo.pct}%`;
            xpBar.classList.toggle('max', vm.xpInfo.isMaxLevel);
          }
          const jobsTodayEl = document.getElementById('insp-jobs-today');
          if (jobsTodayEl) jobsTodayEl.textContent = String(vm.jobsToday);
          const totalJobsEl = document.getElementById('insp-total-jobs');
          if (totalJobsEl) totalJobsEl.textContent = String(vm.totalJobs);
        }
      }
    }

    // 2. Targeted in-place update for visible Staff Roster card (never rebuilds the full Roster)
    const rosterCard = findVisibleRosterCard(liveSt.id);
    if (!rosterCard) return;

    const xpTextEl = rosterCard.querySelector('[data-staff-xp-text]');
    if (xpTextEl) xpTextEl.innerHTML = vm.xpRosterTextHtml;
    const jobsEl = rosterCard.querySelector('[data-staff-jobs]');
    if (jobsEl) jobsEl.textContent = `Jobs: ${vm.jobsToday} today • ${vm.totalJobs} lifetime`;
    const xpWrapEl = rosterCard.querySelector('[data-staff-xp-wrap]');
    if (xpWrapEl) {
      xpWrapEl.setAttribute('aria-valuenow', String(vm.xpInfo.xp));
      xpWrapEl.setAttribute('aria-valuemax', String(vm.xpAriaMax));
      xpWrapEl.setAttribute('aria-valuetext', vm.xpAriaValueText);
    }
    const xpBarEl = rosterCard.querySelector('[data-staff-xp-bar]');
    if (xpBarEl) {
      xpBarEl.style.width = `${vm.xpInfo.pct}%`;
      xpBarEl.classList.toggle('max', vm.xpInfo.isMaxLevel);
    }

    if (!leveledUp) return;

    const staffHelpers = { staffUpgradeCost, staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage };
    const r = CATALOG.STAFF_ROLES[liveSt.role] || CATALOG.STAFF_ROLES.SCOOPER;
    const pay = evaluateStaffPay(liveSt);
    const minW = staffMinWage(liveSt);
    const maxW = staffMaxWage(liveSt);
    const spdPct = Math.round((staffEfficiencyMultiplier(liveSt) - 1) * 100);
    const trainCost = staffUpgradeCost(liveSt.role, liveSt.level);
    const trainPreview = StaffSystem && typeof StaffSystem.buildTrainingPreview === 'function'
      ? StaffSystem.buildTrainingPreview(liveSt, staffHelpers)
      : null;
    const tenureInfo = StaffSystem && typeof StaffSystem.getTenureInfo === 'function'
      ? StaffSystem.getTenureInfo(liveSt, state.dayNumber)
      : null;
    const paySummary = StaffSystem && typeof StaffSystem.getPaySatisfactionSummary === 'function'
      ? StaffSystem.getPaySatisfactionSummary(liveSt, staffHelpers)
      : null;
    const safeStaffId = escapeHtml(liveSt.id);

    const lvlBadge = rosterCard.querySelector('[data-staff-level-badge]');
    if (lvlBadge) lvlBadge.textContent = `Lvl ${liveSt.level}`;
    const metaEl = rosterCard.querySelector('[data-staff-meta]');
    if (metaEl) {
      const tenureLabel = tenureInfo ? tenureInfo.durationLabel : `${Math.max(0, state.dayNumber - (liveSt.hiredDay || 1))} completed days`;
      metaEl.textContent = `${r.name} • ${tenureLabel} • Speed ${spdPct >= 0 ? '+' : ''}${spdPct}% • Pay: ${paySummary ? paySummary.shortLabel : pay.label}`;
    }
    const previewSlot = rosterCard.querySelector('[data-staff-train-preview-slot]');
    if (previewSlot) {
      previewSlot.innerHTML = renderSharedTrainingPreviewHtml(trainPreview, `data-train-preview="${safeStaffId}"`, true);
    }
    const payClaritySlot = rosterCard.querySelector('[data-staff-pay-clarity-slot]');
    if (payClaritySlot) {
      payClaritySlot.innerHTML = renderSharedPayClarityHtml(paySummary, `data-pay-clarity="${safeStaffId}"`);
    }

    // Protect active wage slider drags & focused slider interactions from being overwritten mid-drag
    const slider = rosterCard.querySelector('[data-wage-range]');
    const sliderBusy = activeRosterWageDragIds.has(liveSt.id) || (slider && document.activeElement === slider);
    if (sliderBusy) {
      deferredRosterSyncStaffIds.add(liveSt.id);
    } else {
      const wPct = Math.round(clampPct(((pay.paid - minW) / Math.max(1, maxW - minW)) * 100));
      const wageReadout = rosterCard.querySelector('[data-wage-readout]');
      if (wageReadout) {
        wageReadout.textContent = `$${pay.paid}/day`;
        wageReadout.style.color = pay.cls === 'coral' ? '#fca5a5' : pay.cls === 'gold' ? '#fde68a' : '#86efac';
      }
      const wageMarketNote = rosterCard.querySelector('[data-wage-market-note]');
      if (wageMarketNote) {
        wageMarketNote.textContent = `(${paySummary && paySummary.hasCustomWage ? 'Custom' : 'Standard'} • Market $${pay.fair})`;
      }
      const wageBounds = rosterCard.querySelector('[data-wage-bounds]');
      if (wageBounds) {
        wageBounds.textContent = `$${minW}–$${maxW}`;
      }
      if (slider) {
        slider.min = String(minW);
        slider.max = String(maxW);
        slider.value = String(pay.paid);
        slider.classList.toggle('warn', pay.tier === 'UNDERPAID');
        if (slider.style && typeof slider.style.setProperty === 'function') {
          slider.style.setProperty('--pct', `${wPct}%`);
        }
      }
      const modalSub = document.getElementById('modal-sub');
      if (modalSub) {
        const dailyWages = park.staff.reduce((sum, e) => sum + staffEffectiveWage(e), 0);
        const pendingReqs = park.staff.filter((e) => !!e.pendingPayRequest).length;
        modalSub.textContent = `${park.staff.length} staff • $${dailyWages}/day payroll${pendingReqs > 0 ? ` • ${pendingReqs} pay request(s)` : ''}`;
      }
    }

    // Protect focused Train button from detachment/focus loss when leveling up
    const trainSlot = rosterCard.querySelector('[data-staff-train-slot]');
    if (trainSlot) {
      const existingTrainBtn = trainSlot.querySelector('[data-train-e]');
      if (liveSt.level < 5) {
        if (existingTrainBtn) {
          existingTrainBtn.textContent = `⬆ $${trainCost}`;
          existingTrainBtn.disabled = false;
        }
      } else if (existingTrainBtn && document.activeElement === existingTrainBtn) {
        existingTrainBtn.textContent = '★ MAX';
        existingTrainBtn.setAttribute('aria-disabled', 'true');
        existingTrainBtn.setAttribute('aria-label', `${liveSt.name} reached maximum level 5`);
        deferredRosterSyncStaffIds.add(liveSt.id);
      } else {
        trainSlot.innerHTML = '<span class="fg-max-pill">★ MAX</span>';
      }
    }
  }

  function clearVisitorActiveService(v) {
    if (v && typeof v === 'object') visitorActiveService.delete(v);
  }

  function recordStaffJobCompletion(park, st, jobType) {
    if (!park || park !== activePark() || !st || !StaffSystem || typeof StaffSystem.awardWorkXp !== 'function') return null;
    if (!Array.isArray(park.staff) || !park.staff.some((x) => x.id === st.id)) return null;
    const res = StaffSystem.awardWorkXp(st, jobType, state.dayNumber);
    if (!res) return null;
    if (res.leveledUp) {
      addPopup(park, st.fx, st.fy, `⭐ Lvl ${res.nextLevel}!`, '#f4b942');
      showToast(`${st.name} reached Level ${res.nextLevel} through work experience!`);
    }
    syncLiveStaffProgressUI(park, st, res);
    return res;
  }

  function getStaffRuntimeTarget(st) {
    if (!st || typeof st !== 'object') return { litterId: null, repairStructId: null };
    let rt = staffRuntimeTargets.get(st);
    if (!rt) {
      rt = { litterId: null, repairStructId: null };
      staffRuntimeTargets.set(st, rt);
    }
    return rt;
  }

  function structureNeedsRepair(s) {
    if (!s || isStructureRefurbishing(s)) return false;
    return !!(s.isBroken || (typeof s.condition === 'number' && s.condition < CLEANER_REPAIR_THRESHOLD));
  }

  function findBestReachableRepairTarget(park, nav, st, sx, sy, claimedRepairIds, ownRepairId) {
    const candidates = [];
    for (const s of park.structures) {
      if (!structureNeedsRepair(s)) continue;
      if (claimedRepairIds.has(s.id) && s.id !== ownRepairId) continue;
      const tiles = nav.interactionTilesByStruct.get(s.id);
      if (!tiles || tiles.length === 0) continue;
      const def = CATALOG.STRUCTURES[s.type];
      const w = def ? def.w : 1;
      const h = def ? def.h : 1;
      const dist = Math.hypot((s.x + w * 0.5) - st.fx, (s.y + h * 0.5) - st.fy);
      candidates.push({ s, tiles, dist });
    }
    candidates.sort((a, b) => {
      const brokenDiff = (b.s.isBroken ? 1 : 0) - (a.s.isBroken ? 1 : 0);
      if (brokenDiff !== 0) return brokenDiff;
      const condDiff = (a.s.condition ?? 100) - (b.s.condition ?? 100);
      if (condDiff !== 0) return condDiff;
      return a.dist - b.dist;
    });
    for (const cand of candidates) {
      if (cand.tiles.some((t) => t.x === sx && t.y === sy)) {
        return { s: cand.s, path: null, onSpot: true };
      }
      const path = ParkNav.findPath(nav, park, sx, sy, cand.tiles);
      if (path) {
        return { s: cand.s, path, onSpot: false };
      }
    }
    return null;
  }

  function classifyStaffAlerts(park) {
    const list = (park && Array.isArray(park.staff)) ? park.staff : [];
    let total = 0;
    let critical = 0;
    let warning = 0;
    for (const e of list) {
      const morale = typeof e.morale === 'number' ? e.morale : 80;
      const isCritical = !!e.resignationWarningDay || morale < STAFF_MORALE_CRITICAL_THRESHOLD;
      const isWarning = !isCritical && (!!e.pendingPayRequest || morale < STAFF_MORALE_WARN_THRESHOLD);
      if (isCritical) {
        critical++;
        total++;
      } else if (isWarning) {
        warning++;
        total++;
      }
    }
    return {
      total,
      critical,
      warning,
      severity: critical > 0 ? 'critical' : (warning > 0 ? 'warn' : 'none')
    };
  }

  function payrollInstallmentAmount(totalDailyWages, quarterIndex) {
    if (totalDailyWages <= 0) return 0;
    const q = Math.max(0, Math.min(3, quarterIndex));
    const base = Math.floor(totalDailyWages / 4);
    const rem = totalDailyWages % 4;
    return base + (q < rem ? 1 : 0);
  }

  function isBuildPauseTool(tool) {
    return !!(tool && (
      tool.kind === 'structure' ||
      tool.kind === 'relocate' ||
      tool.kind === 'rotate' ||
      tool.kind === 'fence' ||
      tool.kind === 'path' ||
      tool.kind === 'bulldoze'
    ));
  }

  const MENU_PAUSE_MODALS = new Set(['settings', 'resetConfirm', 'importConfirm', 'skipTutorialConfirm']);

  const PauseManager = {
    isBuildTool: isBuildPauseTool,
    hasExternalPause() {
      return !!state.isBootLoading || isTutorialIntroPaused() || state.preDecisionSpeed !== null || state.preMenuSpeed !== null || !!state.isPortraitBlocked;
    },
    requestSpeed(spd) {
      if (this.hasExternalPause()) {
        state.simSpeed = 0;
        return false;
      }
      if (isBuildPauseTool(state.tool)) {
        state.preBuildSpeed = spd;
        state.simSpeed = 0;
        showToast(spd === 0 ? 'Paused — will stay paused after building.' : `Speed ${spd}x queued — resumes when you exit build mode.`);
        return true;
      }
      state.simSpeed = spd;
      return true;
    },
    syncForToolChange(prevTool, nextTool) {
      const wasBuild = isBuildPauseTool(prevTool);
      const isBuild = isBuildPauseTool(nextTool);
      if (!wasBuild && isBuild) {
        if (state.preBuildSpeed === null) {
          state.preBuildSpeed = state.simSpeed;
        }
        state.simSpeed = 0;
      } else if (wasBuild && isBuild) {
        // Switching directly between construction tools: stay paused and keep original preBuildSpeed
        state.simSpeed = 0;
      } else if (wasBuild && !isBuild) {
        if (state.preBuildSpeed !== null) {
          const restored = state.preBuildSpeed;
          state.preBuildSpeed = null;
          state.simSpeed = this.hasExternalPause() ? 0 : restored;
        }
      }
    },
    enterMenuPause() {
      if (state.preMenuSpeed === null) {
        if (isBuildPauseTool(state.tool) || state.preDecisionSpeed !== null || isTutorialIntroPaused() || state.isPortraitBlocked) {
          state.simSpeed = 0;
          return;
        }
        if (state.simSpeed > 0) {
          state.preMenuSpeed = state.simSpeed;
          state.simSpeed = 0;
        }
      } else {
        state.simSpeed = 0;
      }
    },
    exitMenuPause() {
      if (state.preMenuSpeed !== null) {
        const restored = state.preMenuSpeed;
        state.preMenuSpeed = null;
        if (isBuildPauseTool(state.tool)) {
          if (state.preBuildSpeed === null) state.preBuildSpeed = restored;
          state.simSpeed = 0;
        } else if (!isTutorialIntroPaused() && state.preDecisionSpeed === null && !state.isPortraitBlocked) {
          state.simSpeed = restored;
        } else {
          state.simSpeed = 0;
        }
      }
    },
    enterDecisionPause() {
      if (state.preDecisionSpeed === null) {
        const effectiveSpeed = state.preBuildSpeed !== null
          ? state.preBuildSpeed
          : (state.preMenuSpeed !== null
            ? state.preMenuSpeed
            : (state.prePortraitSpeed !== null ? state.prePortraitSpeed : state.simSpeed));
        if (effectiveSpeed > 0) {
          state.preDecisionSpeed = effectiveSpeed;
          state.simSpeed = 0;
        }
      }
    },
    exitDecisionPause() {
      if (state.preDecisionSpeed !== null) {
        const restored = state.preDecisionSpeed;
        state.preDecisionSpeed = null;
        if (isBuildPauseTool(state.tool)) {
          state.preBuildSpeed = restored;
          state.simSpeed = 0;
        } else if (!isTutorialIntroPaused() && state.preMenuSpeed === null && !state.isPortraitBlocked) {
          state.simSpeed = restored;
        }
      }
    },
    setPortraitBlocked(blocked) {
      const next = !!blocked;
      if (next === !!state.isPortraitBlocked) return;
      state.isPortraitBlocked = next;
      if (next) {
        if (state.prePortraitSpeed === null) {
          state.prePortraitSpeed = state.preBuildSpeed !== null
            ? state.preBuildSpeed
            : (state.preDecisionSpeed !== null
              ? state.preDecisionSpeed
              : (state.preMenuSpeed !== null ? state.preMenuSpeed : state.simSpeed));
        }
        state.simSpeed = 0;
      } else if (state.prePortraitSpeed !== null) {
        const restored = state.prePortraitSpeed;
        state.prePortraitSpeed = null;
        if (isBuildPauseTool(state.tool)) {
          if (state.preBuildSpeed === null) state.preBuildSpeed = restored;
          state.simSpeed = 0;
        } else if (state.isBootLoading || isTutorialIntroPaused() || state.preDecisionSpeed !== null || state.preMenuSpeed !== null) {
          state.simSpeed = 0;
        } else {
          state.simSpeed = restored;
        }
      }
      syncAndroidGameState();
    }
  };

  function pauseForDecisionModal(modalKind) {
    PauseManager.enterDecisionPause();
    updateHud();
    openModal(modalKind);
  }

  function resumeFromDecisionModal() {
    PauseManager.exitDecisionPause();
  }

  function evaluateWeeklyStaffFeedback(park, completedDay) {
    if (!Array.isArray(park.staffFeedbackLog)) park.staffFeedbackLog = [];
    const brokenCount = (park.structures || []).filter((s) => s.isBroken || s.condition < 50).length;
    const litterCount = (park.litter || []).length;
    for (const st of park.staff || []) {
      const lastDay = st.lastFeedbackDay || 0;
      const eligible = lastDay === 0 || (completedDay - lastDay) >= ENFORCEMENT.STAFF_FEEDBACK_INTERVAL_DAYS;
      if (!eligible) continue;

      const market = staffMarketWage(st);
      const actual = staffEffectiveWage(st);
      const ratio = actual / Math.max(1, market);
      let sentiment = 'NEUTRAL';
      let category = 'MORALE';
      let message = '';

      if (ratio < 0.85) {
        sentiment = 'NEGATIVE';
        category = 'WAGE';
        st.morale = Math.max(20, (st.morale ?? 76) - 10);
        message = `My $${actual}/day pay is below the $${market}/day market rate—a small raise would really help!`;
      } else if (ratio > 1.15) {
        sentiment = 'POSITIVE';
        category = 'WAGE';
        st.morale = Math.min(100, (st.morale ?? 76) + 8);
        message = `Feeling valued at $${actual}/day! Happy to keep giving 110% for the pups.`;
      } else if ((st.role === 'SCOOPER' || st.role === 'CLEANER') && litterCount >= 6) {
        sentiment = 'NEGATIVE';
        category = 'WORKLOAD';
        st.morale = Math.max(30, (st.morale ?? 76) - 5);
        message = `Paths are getting messy (${litterCount} spots)—more Waste Stations or another Scooper would help.`;
      } else if (st.role === 'CLEANER' && brokenCount >= 2) {
        sentiment = 'NEGATIVE';
        category = 'WORKLOAD';
        st.morale = Math.max(35, (st.morale ?? 76) - 4);
        message = `${brokenCount} attractions need maintenance—could use an extra Ranger on repair duty!`;
      } else {
        sentiment = 'POSITIVE';
        category = 'MORALE';
        st.morale = Math.min(100, (st.morale ?? 76) + 3);
        message = `Great week with the park crew! Guests and dogs are loving the clean grounds.`;
      }

      st.lastFeedbackDay = completedDay;
      park.staffFeedbackLog.unshift({
        id: uid('sfb'),
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        day: completedDay,
        sentiment,
        category,
        message
      });
      park.unreadStaffFeedback = (park.unreadStaffFeedback || 0) + 1;
    }
    park.staffFeedbackLog = park.staffFeedbackLog.slice(0, 48);
  }

  function generateMonthlyGuestSummary(park, completedDay) {
    const monthNumber = Math.max(1, Math.floor(completedDay / ENFORCEMENT.DAYS_PER_MONTH));
    const startDay = completedDay - ENFORCEMENT.DAYS_PER_MONTH + 1;
    const windowHist = (park.history || []).filter((h) => h.day >= startDay && h.day <= completedDay);
    const totalRev = windowHist.reduce((acc, h) => acc + (h.revenue || 0), 0);
    const totalOpExp = windowHist.reduce((acc, h) => acc + (typeof h.opExpense === 'number' ? h.opExpense : (h.expense || 0)), 0);
    const netProfit = totalRev - totalOpExp;
    const avgRating = windowHist.length > 0
      ? Number((windowHist.reduce((acc, h) => acc + (h.rating || park.rating), 0) / windowHist.length).toFixed(1))
      : Number((park.rating || 1).toFixed(1));

    // Truthful admissions: aggregate ONLY days that actually recorded admission events (never infer from midnight headcount)
    const admissionDays = windowHist.filter((h) => typeof h.admissions === 'number' && Number.isFinite(h.admissions));
    const daysRecorded = windowHist.length;
    let admissionsCoverage = 'unavailable';
    let totalAdmissions = null;
    if (daysRecorded > 0 && admissionDays.length === daysRecorded) {
      admissionsCoverage = 'complete';
      totalAdmissions = admissionDays.reduce((acc, h) => acc + Math.max(0, Math.round(h.admissions)), 0);
    } else if (admissionDays.length > 0) {
      admissionsCoverage = 'partial';
      totalAdmissions = admissionDays.reduce((acc, h) => acc + Math.max(0, Math.round(h.admissions)), 0);
    }
    const avgEndOfDayGuests = daysRecorded > 0
      ? Number((windowHist.reduce((acc, h) => acc + (Number(h.guests) || 0), 0) / daysRecorded).toFixed(1))
      : null;

    // Truthful BarkFeed aggregation from posts actually retained in the [startDay..completedDay] window (cap: 32 most recent posts)
    const allFeed = Array.isArray(park.socialFeed) ? park.socialFeed : [];
    const monthPosts = allFeed.filter((p) => {
      const d = Number(p && p.day) || 0;
      return d >= startDay && d <= completedDay;
    });
    const feedSampleCapped = allFeed.length >= 32;
    const topicLabels = {
      attractions: 'Attractions & Rides',
      pricing: 'Pricing & Value',
      cleanliness: 'Park Cleanliness',
      amenities: 'Amenities & Comfort'
    };
    const praiseByTopic = new Map();
    const complaintByTopic = new Map();
    let raveCount = 0;
    let mixedCount = 0;
    let complaintCount = 0;

    for (const p of monthPosts) {
      const sent = p.sentiment || (p.stars >= 4 ? 'rave' : p.stars === 3 ? 'mixed' : 'complaint');
      const topicKey = (typeof p.topic === 'string' && topicLabels[p.topic]) ? p.topic : 'attractions';
      const topicLabel = topicLabels[topicKey];
      const snippet = typeof p.text === 'string' ? p.text.trim().slice(0, 140) : '';
      if (sent === 'rave') {
        raveCount++;
        const existing = praiseByTopic.get(topicKey) || { label: topicLabel, count: 0, detail: snippet };
        existing.count++;
        if (!existing.detail && snippet) existing.detail = snippet;
        praiseByTopic.set(topicKey, existing);
      } else if (sent === 'complaint') {
        complaintCount++;
        const existing = complaintByTopic.get(topicKey) || { label: topicLabel, count: 0, detail: snippet };
        existing.count++;
        if (!existing.detail && snippet) existing.detail = snippet;
        complaintByTopic.set(topicKey, existing);
      } else {
        mixedCount++;
      }
    }

    const praise = Array.from(praiseByTopic.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
    const complaints = Array.from(complaintByTopic.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);

    const sentimentScore = monthPosts.length > 0
      ? Math.max(0, Math.min(100, Math.round(((raveCount + mixedCount * 0.5) / monthPosts.length) * 100)))
      : null;
    const sentimentLabel = sentimentScore === null
      ? 'No Posts Recorded'
      : (sentimentScore >= 75 ? 'Thriving' : sentimentScore >= 55 ? 'Positive' : sentimentScore >= 40 ? 'Mixed' : 'Needs Care');

    // Explicit Day-30 operational snapshot (clearly separated from recorded guest feedback)
    const broken = (park.structures || []).filter((s) => s.isBroken).length;
    const litter = (park.litter || []).length;
    const unstaffed = (park.structures || []).filter((s) => CATALOG.STRUCTURES[s.type]?.requiresAttendant && !s.assignedAttendantId).length;
    const admEval = evaluateAdmissionFeedback(park);
    const monthEndSnapshot = [];
    if (broken > 0) monthEndSnapshot.push(`${broken} broken attraction${broken === 1 ? '' : 's'} needing repair`);
    if (unstaffed > 0) monthEndSnapshot.push(`${unstaffed} unstaffed ride${unstaffed === 1 ? '' : 's'}/stand${unstaffed === 1 ? '' : 's'}`);
    if (litter >= 5) monthEndSnapshot.push(`${litter} unscooped messes on grounds`);
    if (admEval.isOverpriced) monthEndSnapshot.push(`Gate fee ($${park.admissionFee}) above fair value (~$${admEval.fairPrice})`);

    let focusRecommendation = 'Operating performance is steady. Review Analytics or expand attractions when ready.';
    if (netProfit < 0) {
      focusRecommendation = `Operating net was ${formatSignedCash(netProfit)} across ${daysRecorded} recorded day${daysRecorded === 1 ? '' : 's'} — review Payroll & Prices in Ledger.`;
    } else if (monthEndSnapshot.length > 0) {
      focusRecommendation = `Day ${completedDay} operational priority: ${monthEndSnapshot[0]}.`;
    } else if (complaints.length > 0) {
      focusRecommendation = `Most frequent recorded complaint topic: ${complaints[0].label} (${complaints[0].count} post${complaints[0].count === 1 ? '' : 's'} in retained BarkFeed).`;
    }

    return {
      dataSource: 'recorded_v2',
      monthNumber,
      startDay,
      endDay: completedDay,
      daysRecorded,
      overallSentiment: sentimentLabel,
      sentimentScore,
      averageRating: avgRating,
      totalAdmissions,
      admissionsCoverage,
      admissionsTrackedDays: admissionDays.length,
      avgEndOfDayGuests,
      totalGuestsServed: totalAdmissions,
      totalRevenue: totalRev,
      totalOperatingExpense: totalOpExp,
      netProfit,
      feedSampleCount: monthPosts.length,
      feedSampleCapped,
      raveCount,
      mixedCount,
      complaintCount,
      topPraise: praise,
      recurringComplaints: complaints,
      monthEndSnapshot,
      focusRecommendation
    };
  }

  function onNewDay(park, opts = null) {
    const completedDay = state.dayNumber;
    state.dayNumber++;
    // Settle remaining unpaid quarter-day payroll installments (never double-charging!)
    let totalDailyWages = 0;
    const empBreakdown = [];
    for (const st of park.staff) {
      const wage = staffEffectiveWage(st);
      totalDailyWages += wage;
      empBreakdown.push(`${st.name} ($${wage})`);
    }
    let remainingWages = 0;
    for (let q = (park.payrollQuartersPaidToday || 0); q < 4; q++) {
      remainingWages += payrollInstallmentAmount(totalDailyWages, q);
    }
    let upkeep = 0;
    for (const s of park.structures) {
      const def = CATALOG.STRUCTURES[s.type];
      upkeep += def ? def.upkeep : 3;
    }
    const totalRev = park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + (park.todayIncome.fines || 0);
    const wagesPaidTotal = (park.todayExpense.wages || 0) + remainingWages;
    const opExp = wagesPaidTotal + upkeep;
    const buildsToday = park.todayExpense.builds || 0;
    const refundsToday = park.todayRefunds || 0;
    const grantsToday = park.todayGrants || 0;
    const admissionsToday = Math.max(0, Math.round(Number(park.todayAdmissions) || 0));
    const queueAbandonmentsToday = Math.max(0, Math.round(Number(park.todayQueueAbandonments) || 0));
    const earlyExitsToday = Math.max(0, Math.round(Number(park.todayEarlyExits) || 0));
    const cashBeforeRollover = state.cash;
    state.cash -= (remainingWages + upkeep);
    park.todayExpense.wages = wagesPaidTotal;
    park.todayExpense.upkeep = upkeep;

    park.payrollLog.unshift({
      day: completedDay,
      wages: wagesPaidTotal,
      upkeep,
      revenue: totalRev,
      net: totalRev - opExp,
      builds: buildsToday,
      refunds: refundsToday,
      grants: grantsToday,
      note: empBreakdown.join(', ') || 'No staff'
    });
    park.payrollLog = park.payrollLog.slice(0, 30);
    park.history = (park.history || []).filter((h) => h.day !== completedDay);
    park.history.push({
      day: completedDay,
      revenue: totalRev,
      expense: opExp,
      opExpense: opExp,
      builds: buildsToday,
      refunds: refundsToday,
      grants: grantsToday,
      admissions: admissionsToday,
      queueAbandonments: queueAbandonmentsToday,
      earlyExits: earlyExitsToday,
      guests: park.visitors.length,
      rating: Number(park.rating.toFixed(1))
    });
    park.history = park.history.slice(-30);

    park.todayIncome = { admission: 0, rides: 0, shops: 0, fines: 0 };
    park.todayAdmissions = 0;
    park.todayQueueAbandonments = 0;
    park.todayEarlyExits = 0;
    park.todayRefunds = 0;
    park.todayGrants = 0;
    park.todayExpense = { wages: 0, upkeep: 0, builds: 0 };
    park.payrollQuartersPaidToday = 0;
    for (const s of park.structures) { s.usesToday = 0; s.revToday = 0; s.queueAbandonmentsToday = 0; }
    for (const st of park.staff || []) { st.jobsToday = 0; }

    // Daily workplace morale evaluation, pay increase requests, warnings & resignations
    let staffEventNotice = null;
    if (StaffSystem && typeof StaffSystem.processDailyStaffUpdate === 'function') {
      const staffRes = StaffSystem.processDailyStaffUpdate(park, completedDay, {
        catalog: CATALOG,
        helpers: { staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage },
        uid,
        feedbackIntervalDays: 4
      });
      if (staffRes.resignations.length > 0) {
        assignAttendants(park);
        if (state.inspector && state.inspector.kind === 'staff' &&
          staffRes.resignations.some((r) => r.staffId === state.inspector.id)) {
          state.inspector = null;
          renderInspector();
        }
        if (pendingPayRequestStaffId &&
          staffRes.resignations.some((r) => r.staffId === pendingPayRequestStaffId)) {
          pendingPayRequestStaffId = null;
          if (state.activeModal === 'staffPayRequest') {
            resumeFromDecisionModal();
            closeModal();
          }
        }
        const firstQuit = staffRes.resignations[0];
        const roleNm = CATALOG.STAFF_ROLES[firstQuit.role]?.name || firstQuit.role;
        staffEventNotice = staffRes.resignations.length === 1
          ? `⚠ ${firstQuit.staffName} (${roleNm}) resigned after sustained critical morale.`
          : `⚠ ${staffRes.resignations.length} staff members resigned due to critical morale!`;
      } else if (staffRes.warnings.length > 0) {
        const w = staffRes.warnings[0];
        staffEventNotice = `⚠ ${w.staffName} has critical morale and may resign soon — check Staff!`;
      } else if (staffRes.payRequests.length > 0) {
        const p = staffRes.payRequests[0];
        staffEventNotice = `💼 ${p.staffName} requested a raise to $${p.request.requestedWage}/day — review in Staff!`;
      }
      if (state.activeModal === 'staffRoster') openModal('staffRoster');
    } else {
      evaluateWeeklyStaffFeedback(park, completedDay);
    }

    // Advance banned guest appeal cooldowns & 1-Year expiry on day rollover
    const rolloverAppeals = tickBannedAppeals(park, 0, true, state.dayNumber);
    if (rolloverAppeals.length > 0) {
      updateBannedBadges(park);
      if (state.activeModal === 'banned') openModal('banned');
    }

    // Advance 3-day weather forecast (all 5 weather states)
    park.weather = park.forecast.shift() || 'SUNNY';
    const wPool = ['SUNNY', 'SUNNY', 'CLOUDY', 'BREEZY', 'RAINY', 'HEATWAVE'];
    park.forecast.push(wPool[Math.floor(Math.random() * wPool.length)]);

    // Consolidated Monthly Guest Feedback Summary at the end of every 30-day month
    if (completedDay >= ENFORCEMENT.DAYS_PER_MONTH && completedDay % ENFORCEMENT.DAYS_PER_MONTH === 0) {
      const summary = generateMonthlyGuestSummary(park, completedDay);
      park.pendingMonthlySummary = summary;
      if (!Array.isArray(park.monthlySummaryHistory)) park.monthlySummaryHistory = [];
      park.monthlySummaryHistory.unshift(summary);
      park.monthlySummaryHistory = park.monthlySummaryHistory.slice(0, ENFORCEMENT.MAX_MONTHLY_SUMMARIES);
      if (!park.pendingBanEscalationProfileId) {
        pauseForDecisionModal('monthlySummary');
      }
    }

    // Stage 8B & 8C: Finalize due refurbishments, then apply daily calendar wear and independent breakdown checks.
    // Runs after completedDay morale/summary snapshots and before saveState & same-frame Cleaner dispatch.
    let completedRefurbNames = [];
    if (AttractionLifecycle && typeof AttractionLifecycle.processDailyParkLifecycle === 'function') {
      const lifecycleRng = opts && typeof opts.lifecycleRng === 'function' ? opts.lifecycleRng : undefined;
      const lifecycleResult = AttractionLifecycle.processDailyParkLifecycle(park, state.dayNumber, {
        catalog: CATALOG,
        rng: lifecycleRng,
        onBreakdown: (s) => {
          releaseQueueForStructure(park, s.id, 'broken');
        },
        onRefurbishmentComplete: (s) => {
          const def = CATALOG.STRUCTURES[s.type];
          completedRefurbNames.push((def && def.name) || s.type);
        }
      });
      if (lifecycleResult && lifecycleResult.completedRefurbishmentCount > 0) {
        assignAttendants(park);
      }
    }

    let cashNotice = null;
    if (state.cash < 0) {
      cashNotice = `⚠ Cash Deficit (${formatHudCash(state.cash)})! Day ${state.dayNumber} Payroll -$${wagesPaidTotal} • Upkeep -$${upkeep}`;
    } else if (opExp > 0 && state.cash < Math.max(100, opExp) && cashBeforeRollover >= Math.max(100, opExp)) {
      cashNotice = `⚠ Low Cash (${formatHudCash(state.cash)}) — Day ${state.dayNumber} Payroll -$${wagesPaidTotal} • Upkeep -$${upkeep}`;
    }
    const refurbNotice = completedRefurbNames.length === 1
      ? `✨ Refurbishment complete: ${completedRefurbNames[0]} reopened at 100%!`
      : completedRefurbNames.length > 1
        ? `✨ ${completedRefurbNames.length} refurbishments completed and reopened at 100%!`
        : null;
    showToast(cashNotice || refurbNotice || staffEventNotice || `Day ${state.dayNumber} • Payroll -$${wagesPaidTotal} • Upkeep -$${upkeep}`);
    saveState(true);
    updateHud();
    if (completedRefurbNames.length > 0) {
      if (state.inspector && state.inspector.kind === 'structure') renderInspector();
      if (state.activeModal === 'inventory') openModal('inventory');
    }
  }

  // ---------- BUILDING & INTERACTION ----------
  function getGatePrerequisite(park) {
    return ParkNav.evaluateGatePrerequisite(park || activePark());
  }

  function setTool(tool) {
    if (tool && tool.kind === 'fence' && tool.isGate) {
      const gateStatus = getGatePrerequisite(activePark());
      if (!gateStatus.unlocked) {
        triggerHaptic('warning');
        showToast(gateStatus.feedbackMessage || GATE_LOCKED_MESSAGE);
        return;
      }
    }
    if (isTutorialActive() && !TutorialGate.isToolAllowed(tool)) {
      tutorialLockNotice();
      return;
    }
    if (tool && tool.kind === 'relocate' && tool.structureId && !tool.movingGate) {
      const pk = activePark();
      const target = pk && Array.isArray(pk.structures) ? pk.structures.find((x) => x.id === tool.structureId) : null;
      if (target && isStructureRefurbishing(target)) {
        triggerHaptic('warning');
        showToast('Cannot move a structure while it is being refurbished.');
        return;
      }
    }
    const prevTool = state.tool;
    if (abortActiveObjectDragRef && (!tool || tool.kind !== 'relocate' ||
      (prevTool && prevTool.kind === 'relocate' && (prevTool.structureId !== tool.structureId || !!prevTool.movingGate !== !!tool.movingGate)))) {
      abortActiveObjectDragRef(false);
    }
    if (rotationController) rotationController.clearSessionIfToolLeft(tool);
    PauseManager.syncForToolChange(prevTool, tool);
    state.tool = tool;
    state.ghost = null;
    if (tool && tool.kind === 'relocate' && (tool.structureId || tool.movingGate)) {
      state.moveSession = null;
      const pk = activePark();
      ensureMoveSession(pk);
    } else {
      state.moveSession = null;
    }
    updateHud();
  }

  // ---------- MOVE STAGING & DRAG-AND-DROP SESSION ----------
  let abortActiveObjectDragRef = null;

  function evaluateMoveCandidate(park, session, tx, ty, rot, opts = {}) {
    if (!park || !session) return { valid: false, reason: 'invalid' };
    if (session.targetKind === 'entrance') {
      const prevRot = session.staged
        ? session.staged.rotation
        : (session.original ? session.original.rotation : 0);
      return ParkNav.resolveEntrancePlacement(park, CATALOG, tx, ty, {
        width: 2,
        worldX: opts.worldX,
        worldY: opts.worldY,
        preferredRotation: opts.preferredRotation,
        previousRotation: prevRot
      });
    }
    const orig = park.structures.find((x) => x.id === session.structureId);
    if (!orig) return { valid: false, reason: 'not_found' };
    return evaluateStructurePlacement(park, orig.type, tx, ty, rot, orig.id);
  }

  function ensureMoveSession(park) {
    if (!park || !state.tool || state.tool.kind !== 'relocate') {
      state.moveSession = null;
      return null;
    }
    if (state.tool.movingGate) {
      if (state.moveSession && state.moveSession.targetKind === 'entrance') {
        return state.moveSession;
      }
      const fp = ParkNav.entranceFootprint(park.entranceTile || { x: 17, y: 23, rotation: 0, width: 2 });
      const orig = { x: fp.x, y: fp.y, rotation: fp.rotation, width: fp.width };
      // Check if the entrance currently sits on a corner with multiple valid boundary orientations
      let cornerRef = { x: orig.x, y: orig.y };
      let initValidCandidates = [];
      for (const t of fp.tiles) {
        const probe = ParkNav.resolveEntrancePlacement(park, CATALOG, t.x, t.y, {
          width: 2,
          previousRotation: orig.rotation
        });
        if (probe.validCandidates && probe.validCandidates.length > initValidCandidates.length) {
          initValidCandidates = probe.validCandidates;
          cornerRef = { x: t.x, y: t.y };
        }
      }
      state.moveSession = {
        targetKind: 'entrance',
        structureId: null,
        original: { ...orig },
        staged: {
          ...orig,
          hoverTile: cornerRef,
          validCandidates: initValidCandidates,
          valid: true,
          reason: 'ok'
        },
        lastValid: { ...orig },
        preferredRotation: null,
        hasStagedDrop: false,
        isDragging: false
      };
      state.ghost = {
        tile: { x: orig.x, y: orig.y, rotation: orig.rotation, width: orig.width },
        hoverTile: cornerRef,
        validCandidates: initValidCandidates,
        edge: null,
        valid: true,
        reason: 'ok'
      };
      return state.moveSession;
    }
    if (state.tool.structureId) {
      const s = park.structures.find((x) => x.id === state.tool.structureId);
      if (!s || isStructureRefurbishing(s)) {
        state.moveSession = null;
        state.ghost = null;
        return null;
      }
      if (state.moveSession && state.moveSession.targetKind === 'structure' && state.moveSession.structureId === state.tool.structureId) {
        return state.moveSession;
      }
      const rot = RotationController.normalizeRotation(s.rotation);
      const orig = { x: s.x, y: s.y, rotation: rot };
      state.itemRotation = rot;
      state.moveSession = {
        targetKind: 'structure',
        structureId: s.id,
        original: { ...orig },
        staged: { ...orig, valid: true, reason: 'ok' },
        lastValid: { ...orig },
        hasStagedDrop: false,
        isDragging: false
      };
      state.ghost = { tile: { x: orig.x, y: orig.y }, edge: null, valid: true, reason: 'ok' };
      return state.moveSession;
    }
    state.moveSession = null;
    return null;
  }

  function applyMovePreview(park, session, tx, ty, rot, opts = {}) {
    if (!park || !session) return { valid: false, reason: 'invalid' };
    if (session.targetKind === 'entrance') {
      const check = evaluateMoveCandidate(park, session, tx, ty, rot, opts);
      const width = check.width || 2;
      const normRot = ParkNav.normalizeEntranceRotation(check.rotation);
      const hoverTile = check.hoverTile || { x: Math.trunc(tx), y: Math.trunc(ty) };
      const validCandidates = check.validCandidates || [];
      session.staged = {
        x: check.x,
        y: check.y,
        rotation: normRot,
        width,
        hoverTile,
        validCandidates,
        valid: !!check.valid,
        reason: check.reason || 'ok'
      };
      if (check.valid) {
        session.lastValid = { x: check.x, y: check.y, rotation: normRot, width };
      }
      state.ghost = {
        tile: { x: check.x, y: check.y, rotation: normRot, width },
        hoverTile,
        validCandidates,
        edge: null,
        valid: !!check.valid,
        reason: check.reason || 'ok'
      };
      return check;
    }
    const normRot = RotationController.normalizeRotation(rot);
    if (session.targetKind === 'structure') {
      const orig = park.structures.find((x) => x.id === session.structureId);
      if (!orig || isStructureRefurbishing(orig)) {
        return { valid: false, reason: 'refurbishing' };
      }
    }
    const check = evaluateMoveCandidate(park, session, tx, ty, normRot);
    session.staged = { x: tx, y: ty, rotation: normRot, valid: !!check.valid, reason: check.reason || 'ok' };
    if (check.valid) {
      session.lastValid = { x: tx, y: ty, rotation: normRot };
    }
    if (session.targetKind === 'structure') {
      state.itemRotation = normRot;
    }
    state.ghost = { tile: { x: tx, y: ty }, edge: null, valid: !!check.valid, reason: check.reason || 'ok' };
    return check;
  }

  function getMoveBlockedMessage(session, reason) {
    if (session && session.targetKind === 'entrance') {
      if (reason === 'fence_overlap') return 'Entrance Gate cannot span across a solid fence!';
      if (reason === 'inaccessible') return 'Entrance Gate must have walkable access into the park!';
      return reason === 'outside_bounds'
        ? 'Entrance Gate must sit on two adjacent outer boundary tiles!'
        : 'That outer edge space is blocked by another object!';
    }
    if (reason === 'outside_bounds') return 'Destination is outside owned park land!';
    if (reason === 'fence_overlap') return 'Destination crosses an existing fence!';
    return 'Destination is blocked by another object!';
  }

  function commitStagedMove() {
    const park = activePark();
    const session = ensureMoveSession(park);
    if (!session) {
      setTool({ kind: 'inspect' });
      return false;
    }
    if (abortActiveObjectDragRef) abortActiveObjectDragRef(false);
    const target = session.staged;
    if (session.targetKind === 'entrance') {
      const targetWidth = target.width === 1 ? 1 : 2;
      const targetRot = ParkNav.normalizeEntranceRotation(target.rotation);
      const check = ParkNav.validateEntrancePlacement(park, CATALOG, target.x, target.y, targetRot, targetWidth);
      if (!check.valid) {
        session.staged.valid = false;
        session.staged.reason = check.reason;
        state.ghost = {
          tile: { x: target.x, y: target.y, rotation: targetRot, width: targetWidth },
          hoverTile: target.hoverTile || { x: target.x, y: target.y },
          validCandidates: target.validCandidates || [],
          edge: null,
          valid: false,
          reason: check.reason
        };
        triggerHaptic('warning');
        showToast(getMoveBlockedMessage(session, check.reason));
        updateHud();
        return false;
      }
      park.entranceTile = { x: target.x, y: target.y, rotation: targetRot, width: targetWidth };
      rebuildNav();
      state.moveSession = null;
      setTool({ kind: 'inspect' });
      triggerHaptic('medium');
      showToast('Moved Park Entrance Gate!');
      saveState(true);
      return true;
    }
    // Final-commit safeguard: independently revalidate refurbishment state before committing move coordinates/rotation
    const orig = park.structures.find((x) => x.id === session.structureId);
    if (!orig) {
      cancelMoveMode();
      return false;
    }
    if (isStructureRefurbishing(orig)) {
      cancelMoveMode();
      triggerHaptic('warning');
      showToast('Cannot move a structure while it is being refurbished.');
      return false;
    }
    const check = evaluateMoveCandidate(park, session, target.x, target.y, target.rotation);
    if (!check.valid) {
      session.staged.valid = false;
      session.staged.reason = check.reason;
      state.ghost = { tile: { x: target.x, y: target.y }, edge: null, valid: false, reason: check.reason };
      triggerHaptic('warning');
      showToast(getMoveBlockedMessage(session, check.reason));
      updateHud();
      return false;
    }
    if (orig.type === 'BALL_LAUNCHER' && BallLauncherFetch) {
      BallLauncherFetch.cancelFetchForStructure(park, orig.id, navCache);
    }
    orig.x = target.x;
    orig.y = target.y;
    orig.rotation = RotationController.normalizeRotation(target.rotation);
    rebuildNav();
    releaseQueueForStructure(park, orig.id, 'moved');
    state.moveSession = null;
    setTool({ kind: 'inspect' });
    triggerHaptic('medium');
    showToast(`Moved ${CATALOG.STRUCTURES[orig.type].name}!`);
    saveState(true);
    return true;
  }

  function cancelMoveMode() {
    const session = state.moveSession;
    const hadStaged = !!(session && (session.hasStagedDrop || session.isDragging));
    if (abortActiveObjectDragRef) abortActiveObjectDragRef(false);
    if (session && session.targetKind === 'structure') {
      state.itemRotation = RotationController.normalizeRotation(session.original.rotation);
    } else if (session && session.targetKind === 'entrance' && session.original) {
      const park = activePark();
      if (park) {
        park.entranceTile = {
          x: session.original.x,
          y: session.original.y,
          rotation: ParkNav.normalizeEntranceRotation(session.original.rotation),
          width: session.original.width === 2 ? 2 : 1
        };
      }
    }
    state.moveSession = null;
    state.ghost = null;
    setTool({ kind: 'inspect' });
    if (hadStaged) {
      triggerHaptic('light');
      showToast('Move cancelled — original placement restored.');
    }
    return true;
  }

  function isPointerOnSelectedMoveTarget(park, session, worldX, worldY, pointerType) {
    if (!park || !session) return false;
    const anchor = (session.hasStagedDrop || session.isDragging) ? session.staged : session.original;
    let w = 1;
    let h = 1;
    if (session.targetKind === 'entrance') {
      const fp = ParkNav.entranceFootprint(anchor);
      w = fp.w;
      h = fp.h;
    } else if (session.targetKind === 'structure') {
      const orig = park.structures.find((x) => x.id === session.structureId);
      if (!orig) return false;
      const sz = ParkNav.structSize({ ...orig, rotation: anchor.rotation }, CATALOG);
      w = sz.w;
      h = sz.h;
    }
    const isTouch = pointerType === 'touch';
    const pad = isTouch ? ((w <= 1 && h <= 1) ? 0.42 : 0.22) : 0.08;
    return worldX >= (anchor.x - pad) &&
      worldX <= (anchor.x + w + pad) &&
      worldY >= (anchor.y - pad) &&
      worldY <= (anchor.y + h + pad);
  }

  function evaluateStructurePlacement(park, type, tx, ty, rot, ignoreId = null) {
    return RotationController.evaluateStructurePlacement(park, CATALOG, ParkNav, type, tx, ty, rot, ignoreId);
  }

  function canPlaceStructure(park, type, tx, ty, rot, ignoreId = null) {
    return evaluateStructurePlacement(park, type, tx, ty, rot, ignoreId).valid;
  }

  const ROTATION_DIRECTION_LABELS = ['South (0°)', 'West (90°)', 'North (180°)', 'East (270°)'];

  function rotationLabel(rot) {
    return ROTATION_DIRECTION_LABELS[RotationController.normalizeRotation(rot)];
  }

  // Single shared rotation controller used by Inspect, Move, tap-to-rotate, and keyboard shortcuts
  const rotationController = RotationController.createSessionController({
    getPark: activePark,
    getState: () => state,
    catalog: CATALOG,
    parkNav: ParkNav,
    canStartRotation: () => TutorialGate.isInspectorActionAllowed('rotate'),
    onBlockedStart: () => tutorialLockNotice(),
    canRotateStructure: (s) => !isStructureRefurbishing(s),
    onBlockedStructure: () => {
      triggerHaptic('warning');
      showToast('Cannot rotate a structure while it is being refurbished.');
    },
    setTool,
    setInspector: (insp) => {
      state.inspector = insp;
      renderInspector();
    },
    rebuildNav,
    saveState,
    updateHud,
    showToast,
    triggerHaptic
  });

  function enterRotateMode(structureId, returnSource = 'inspect') {
    return rotationController.open(structureId, returnSource).ok;
  }

  function stepRotateMode(delta = 1) {
    return rotationController.step(delta).valid;
  }

  function confirmRotateMode() {
    const rotatingId = state.tool && state.tool.kind === 'rotate' ? state.tool.structureId : null;
    const confirmed = rotationController.confirm().confirmed;
    if (confirmed && rotatingId) {
      const pk = activePark();
      const s = pk.structures.find((x) => x.id === rotatingId);
      if (s && s.type === 'BALL_LAUNCHER' && BallLauncherFetch) {
        BallLauncherFetch.cancelFetchForStructure(pk, s.id, navCache);
      }
      releaseQueueForStructure(pk, rotatingId, 'rotated');
    }
    return confirmed;
  }

  function cancelRotateMode() {
    return rotationController.cancel().cancelled;
  }

  function tryRotateActivePlacement() {
    const delta = typeof arguments[0] === 'number' ? arguments[0] : 1;
    const park = activePark();
    const tool = state.tool;
    if (!tool) return false;

    // If an object has been dragged to a staged location in Move mode, rotate right at the staged tile
    // using the exact same shared RotationController placement validator so the player can keep dragging or tap Done!
    if (tool.kind === 'relocate' && tool.structureId && !tool.movingGate) {
      const orig = park && Array.isArray(park.structures) ? park.structures.find((x) => x.id === tool.structureId) : null;
      if (orig && isStructureRefurbishing(orig)) {
        cancelMoveMode();
        triggerHaptic('warning');
        showToast('Cannot rotate a structure while it is being refurbished.');
        return false;
      }
      const session = state.moveSession;
      if (session && session.targetKind === 'structure' && session.structureId === tool.structureId && (session.hasStagedDrop || session.isDragging)) {
        const nextRot = RotationController.normalizeRotation((session.staged.rotation || 0) + delta);
        const check = applyMovePreview(park, session, session.staged.x, session.staged.y, nextRot);
        if (!check.valid) {
          triggerHaptic('warning');
          showToast(RotationController.getInvalidReasonMessage(check.reason));
        } else {
          triggerHaptic('light');
        }
        updateHud();
        return true;
      }
    }

    // Manual rotation for the Park Entrance Gate is enabled ONLY at corners where multiple valid boundary orientations exist
    if (tool.kind === 'relocate' && tool.movingGate) {
      const session = ensureMoveSession(park);
      if (!session) return false;
      const useStaged = !!(session.hasStagedDrop || session.isDragging);
      const refTile = useStaged
        ? (session.staged.hoverTile || { x: session.staged.x, y: session.staged.y })
        : ((state.ghost && state.ghost.hoverTile) ? state.ghost.hoverTile : (session.staged.hoverTile || { x: session.original.x, y: session.original.y }));
      const curRot = useStaged
        ? session.staged.rotation
        : ((state.ghost && state.ghost.tile && Number.isFinite(state.ghost.tile.rotation)) ? state.ghost.tile.rotation : session.staged.rotation);
      const probe = ParkNav.resolveEntrancePlacement(park, CATALOG, refTile.x, refTile.y, {
        width: 2,
        previousRotation: curRot
      });
      const validCands = probe.validCandidates || [];
      if (validCands.length <= 1) {
        triggerHaptic('warning');
        showToast('Entrance Gate automatically faces outward on straight boundaries.');
        return false;
      }
      const curIdx = Math.max(0, validCands.findIndex((c) => c.rotation === curRot));
      const step = delta < 0 ? -1 : 1;
      const nextCand = validCands[(curIdx + step + validCands.length) % validCands.length];
      session.preferredRotation = nextCand.rotation;
      applyMovePreview(park, session, refTile.x, refTile.y, nextCand.rotation, {
        preferredRotation: nextCand.rotation
      });
      if (!useStaged && ParkNav.isEntranceTile(park, refTile.x, refTile.y)) {
        session.hasStagedDrop = true;
      }
      triggerHaptic('light');
      updateHud();
      return true;
    }

    // All un-staged existing-object rotations (both Inspect -> Rotate and Move -> Rotate) use the single shared RotationController
    if (
      (tool.kind === 'rotate' && tool.structureId) ||
      (tool.kind === 'relocate' && tool.structureId && !tool.movingGate)
    ) {
      return rotationController.step(delta).ok;
    }

    // Pre-placement orientation for brand-new unbuilt structures from the Build dock
    if (tool.kind !== 'structure') return false;
    const type = tool.type;
    const anchorTile = (state.ghost && state.ghost.tile) ? state.ghost.tile : null;
    const nextRot = RotationController.normalizeRotation((state.itemRotation || 0) + delta);

    if (anchorTile) {
      const check = evaluateStructurePlacement(park, type, anchorTile.x, anchorTile.y, nextRot, null);
      if (!check.valid) {
        triggerHaptic('warning');
        showToast(
          check.reason === 'outside_bounds'
            ? 'Cannot rotate here — outside buildable park area.'
            : 'Cannot rotate here — the new orientation would collide with another object.'
        );
        return false;
      }
    }

    state.itemRotation = nextRot;
    if (anchorTile) {
      state.ghost = {
        tile: { x: anchorTile.x, y: anchorTile.y },
        edge: state.ghost ? state.ghost.edge : null,
        valid: true
      };
    }
    triggerHaptic('light');
    updateHud();
    return true;
  }

  function handleCanvasTap(sx, sy, W, H) {
    if (state.isPhotoMode || state.isPortraitBlocked) return;
    if (state.tool && state.tool.kind === 'rotate') {
      const park = activePark();
      const s = state.tool.structureId ? park.structures.find((x) => x.id === state.tool.structureId) : null;
      if (s) {
        const world = IsoMath.screenToWorld(sx, sy, park.camera, W, H);
        const tx = Math.floor(world.x);
        const ty = Math.floor(world.y);
        const origSz = ParkNav.structSize(s, CATALOG);
        const previewSz = ParkNav.structSize({ type: s.type, x: s.x, y: s.y, rotation: state.itemRotation }, CATALOG);
        const hitOrig = tx >= s.x && tx < s.x + origSz.w && ty >= s.y && ty < s.y + origSz.h;
        const hitPreview = tx >= s.x && tx < s.x + previewSz.w && ty >= s.y && ty < s.y + previewSz.h;
        if (hitOrig || hitPreview) {
          stepRotateMode(1);
          return;
        }
      }
      showToast('Tap the object or use ↺ Left / ↻ Right, then tap ✓ Done or Cancel.');
      return;
    }
    const park = activePark();
    const world = IsoMath.screenToWorld(sx, sy, park.camera, W, H);
    const tx = Math.floor(world.x);
    const ty = Math.floor(world.y);
    const tool = state.tool;

    if (isTutorialActive() && !TutorialGate.isCanvasTapAllowed(tool)) {
      if (isTutorialIntroPaused()) {
        tutorialLockNotice();
        return;
      }
      if (tool.kind === 'inspect') {
        const hitStruct = navCache.structByTile.get(IsoMath.tileKey(tx, ty));
        if (hitStruct) {
          state.inspector = { kind: 'structure', id: hitStruct.id };
          renderInspector();
          updateTutorialUI();
          return;
        }
        if (state.tutorialStep === 10) {
          tutorialLockNotice('Tap the broken attraction (or open Items) to repair it.');
        } else {
          state.inspector = null;
          renderInspector();
        }
        return;
      }
      tutorialLockNotice();
      return;
    }

    if (tool.kind === 'inspect') {
      if (isTutorialActive()) {
        const hitStruct = navCache.structByTile.get(IsoMath.tileKey(tx, ty));
        if (hitStruct) {
          state.inspector = { kind: 'structure', id: hitStruct.id };
          renderInspector();
          updateTutorialUI();
          return;
        }
        state.inspector = null;
        renderInspector();
        return;
      }
      if (ParkNav.isEntranceTile(park, tx, ty)) {
        state.inspector = { kind: 'entrance' };
        renderInspector();
        return;
      }
      // Hit-test visitors (either riding dog OR cheering owner!)
      let hitV = null;
      let bestVD = 0.9;
      for (const v of park.visitors) {
        const d = Math.min(Math.hypot(v.fx - world.x, v.fy - world.y), Math.hypot(v.ownerFx - world.x, v.ownerFy - world.y));
        if (d < bestVD) { bestVD = d; hitV = v; }
      }
      if (hitV) {
        state.inspector = { kind: 'visitor', id: hitV.id };
        renderInspector();
        return;
      }
      const hitStaff = park.staff.find((e) => Math.hypot(e.fx - world.x, e.fy - world.y) < 0.85);
      if (hitStaff) {
        state.inspector = { kind: 'staff', id: hitStaff.id };
        renderInspector();
        return;
      }
      const hitStruct = navCache.structByTile.get(IsoMath.tileKey(tx, ty));
      if (hitStruct) {
        state.inspector = { kind: 'structure', id: hitStruct.id };
        renderInspector();
        return;
      }
      const hitPad = (park.paddocks || []).find((p) => p.tiles.includes(IsoMath.tileKey(tx, ty)));
      if (hitPad) {
        state.inspector = { kind: 'paddock', id: hitPad.id };
        renderInspector();
        return;
      }
      state.inspector = null;
      renderInspector();
      return;
    }

    if (tool.kind === 'path') {
      if (!ParkNav.isTileOwned(park, tx, ty)) return;
      const spec = CATALOG.PATH_TIERS[tool.tier - 1];
      const tk = IsoMath.tileKey(tx, ty);
      const prevTier = park.pathTiles[tk];
      if (prevTier === tool.tier) return;
      const salvage = prevTier ? pathSellRefund(prevTier) : 0;
      const netDelta = spec.cost - salvage;
      if (netDelta > 0 && state.cash < netDelta) return showToast(`Need $${netDelta} for ${spec.name}!`);
      state.cash -= netDelta;
      park.todayExpense.builds += spec.cost;
      if (salvage > 0) park.todayRefunds = (park.todayRefunds || 0) + salvage;
      park.pathTiles[tk] = tool.tier;
      addPopup(park, tx + 0.5, ty + 0.5, salvage > 0 ? `${formatSignedCash(-netDelta)} (+$${salvage} salvage)` : `-$${spec.cost}`, netDelta <= 0 ? '#86efac' : '#e85d56');
      rebuildNav();
      if (state.tutorialStep === 2) {
        state.tutorialProgress.pathsPlaced = (state.tutorialProgress.pathsPlaced || 0) + 1;
        if (state.tutorialProgress.pathsPlaced >= 3) {
          completeTutorialStep(2);
          return;
        }
      }
      updateHud();
      saveState(true);
      return;
    }

    if (tool.kind === 'fence') {
      const beforeGateStatus = getGatePrerequisite(park);
      if (tool.isGate && !beforeGateStatus.unlocked) {
        triggerHaptic('warning');
        setTool({ kind: 'inspect' });
        showToast(beforeGateStatus.feedbackMessage || GATE_LOCKED_MESSAGE);
        return;
      }
      const wasGateUnlocked = beforeGateStatus.unlocked;
      const edge = IsoMath.nearestEdge(world.x, world.y);
      const edgeCheck = ParkNav.evaluateFenceEdgePlacement(park, CATALOG, edge, !!tool.isGate, tool.tier);
      if (!edgeCheck.valid) {
        if (edgeCheck.reason === 'already_same') return;
        triggerHaptic('warning');
        if (edgeCheck.reason === 'outside_bounds') {
          showToast('Cannot place fence outside owned park boundaries!');
          if (Barkedore && isTutorialActive()) Barkedore.onPlayerMistake('Try placing that fence inside your bright owned meadow borders!');
        } else if (edgeCheck.reason === 'cuts_structure') {
          showToast('Cannot place a fence through an existing building!');
          if (Barkedore && isTutorialActive()) Barkedore.onPlayerMistake('Ruff fit! Route your fence cleanly around existing buildings.');
        } else if (edgeCheck.reason === 'off_enclosure') {
          showToast('Gates must be placed on or closing a valid 2×3+ fenced enclosure.');
          if (Barkedore && isTutorialActive()) Barkedore.onPlayerMistake('Good try! Place your Fence Gate right on an edge of your 2×3+ fenced loop.');
        } else {
          showToast(edgeCheck.feedbackMessage || GATE_LOCKED_MESSAGE);
          if (Barkedore && isTutorialActive()) Barkedore.onPlayerMistake(edgeCheck.feedbackMessage || 'Finish enclosing at least a 2×3 fenced yard first, then add your Gate!');
        }
        return;
      }
      const spec = CATALOG.FENCE_TIERS[tool.tier - 1];
      const cost = tool.isGate ? spec.gateCost : spec.cost;
      const ek = IsoMath.edgeKey(edge.x, edge.y, edge.horizontal);
      const prevFence = park.fences[ek];
      const isGateInstallOnSameTierFence = !!(prevFence && !prevFence.isGate && tool.isGate && prevFence.tier === tool.tier);
      const salvage = (prevFence && !isGateInstallOnSameTierFence) ? fenceSellRefund(prevFence.tier, !!prevFence.isGate) : 0;
      const netDelta = cost - salvage;
      if (netDelta > 0 && state.cash < netDelta) return showToast(`Need $${netDelta} for ${tool.isGate ? spec.name + ' Gate' : spec.name}!`);
      state.cash -= netDelta;
      park.todayExpense.builds += cost;
      if (salvage > 0) park.todayRefunds = (park.todayRefunds || 0) + salvage;
      park.fences[ek] = { ...edge, tier: tool.tier, isGate: tool.isGate };
      rebuildNav();
      const afterGateStatus = getGatePrerequisite(park);
      const nowGateUnlocked = afterGateStatus.unlocked;
      if (state.tutorialStep === 3) {
        state.tutorialProgress.fencesPlaced = (state.tutorialProgress.fencesPlaced || 0) + 1;
        if (park.paddocks && park.paddocks.length > 0) {
          completeTutorialStep(3);
          return;
        }
      }
      if (!tool.isGate && !wasGateUnlocked && nowGateUnlocked) {
        triggerHaptic('medium');
        const b = afterGateStatus.bestBounds;
        const dimTxt = b ? ` (${b.width}×${b.height})` : '';
        showToast(`Fence enclosure complete${dimTxt} — Fence Gate unlocked!`);
      } else if (!tool.isGate && !nowGateUnlocked && afterGateStatus.reason === 'too_small') {
        triggerHaptic('warning');
        showToast(afterGateStatus.feedbackMessage);
      } else {
        showToast(tool.isGate ? 'Placed Fence Gate!' : 'Placed Fence!');
      }
      updateHud();
      saveState(true);
      return;
    }

    if (tool.kind === 'structure') {
      const def = CATALOG.STRUCTURES[tool.type];
      if (park.rating < def.minStars) return showToast(`Requires ${formatBarksRating(def.minStars)} rating!`);
      if (state.cash < def.cost) return showToast(`Need $${def.cost}!`);
      const placeCheck = evaluateStructurePlacement(park, tool.type, tx, ty, state.itemRotation);
      if (!placeCheck.valid) {
        const reasonMsg = placeCheck.reason === 'outside_bounds'
          ? 'Outside owned buildable land!'
          : placeCheck.reason === 'fence_overlap'
            ? 'Cannot build across an existing fence!'
            : 'Space is blocked by another object!';
        if (Barkedore && isTutorialActive()) {
          Barkedore.onPlayerMistake(
            placeCheck.reason === 'outside_bounds'
              ? 'Sniff closer to the meadow! Place it inside your owned green grass tiles.'
              : placeCheck.reason === 'fence_overlap'
                ? 'Mind the fence! Pick a clear grass tile beside your fenced yard.'
                : 'Spot is taken! Try a clear open grass tile nearby.'
          );
        }
        return showToast(reasonMsg);
      }
      state.cash -= def.cost;
      park.todayExpense.builds += def.cost;
      const s = {
        id: uid('st'),
        type: tool.type,
        x: tx,
        y: ty,
        rotation: state.itemRotation,
        tier: 1,
        waitingTier: 1,
        condition: 100,
        isBroken: false,
        price: def.defaultPrice,
        assignedAttendantId: null,
        usesToday: 0,
        revToday: 0,
        queueAbandonmentsToday: 0,
        totalUses: 0,
        totalRevenue: 0
      };
      if (AttractionLifecycle && typeof AttractionLifecycle.initializeNewStructureLifecycle === 'function') {
        AttractionLifecycle.initializeNewStructureLifecycle(s, state.dayNumber, CATALOG);
      }
      park.structures.push(s);
      onStructureAddedOrUpgraded(park, tool.type, 1);
      addPopup(park, tx + 0.5, ty + 0.5, `-$${def.cost}`, '#e85d56');
      triggerHaptic('light');
      rebuildNav();
      if (state.tutorialStep === 4 && tool.type === 'WATER_BOWL') {
        completeTutorialStep(4);
        return;
      } else if (state.tutorialStep === 5 && (tool.type === 'AGILITY_RAMP' || tool.type === 'WEAVE_POLES')) {
        completeTutorialStep(5);
        return;
      } else if (state.tutorialStep === 6 && tool.type === 'TREAT_STAND') {
        completeTutorialStep(6);
        return;
      } else if (state.tutorialStep === 7 && tool.type === 'PUPPY_SLIDE') {
        completeTutorialStep(7);
        return;
      }
      setTool({ kind: 'inspect' });
      showToast(`Built ${def.name}!`);
      saveState(true);
      return;
    }

    if (tool.kind === 'relocate') {
      if (!tool.structureId && !tool.movingGate) {
        if (!isTutorialActive() && ParkNav.isEntranceTile(park, tx, ty)) {
          state.tool = { kind: 'relocate', movingGate: true, structureId: null };
          state.moveSession = null;
          ensureMoveSession(park);
          showToast('Drag the Entrance Gate or tap any green outer edge tile');
          updateHud();
          return;
        }
        const s = navCache.structByTile.get(IsoMath.tileKey(tx, ty));
        if (s) {
          if (isStructureRefurbishing(s)) {
            triggerHaptic('warning');
            showToast('Cannot move a structure while it is being refurbished.');
            return;
          }
          state.tool = { kind: 'relocate', movingGate: false, structureId: s.id };
          state.itemRotation = ((s.rotation || 0) % 4 + 4) % 4;
          state.moveSession = null;
          ensureMoveSession(park);
          showToast(`Moving ${CATALOG.STRUCTURES[s.type].name} — drag it, tap a new spot, or Rotate`);
          updateHud();
        }
        return;
      }
      const session = ensureMoveSession(park);
      if (!session && !tool.movingGate && tool.structureId) {
        const blockedOrig = park.structures.find((x) => x.id === tool.structureId);
        if (blockedOrig && isStructureRefurbishing(blockedOrig)) {
          cancelMoveMode();
          triggerHaptic('warning');
          showToast('Cannot move a structure while it is being refurbished.');
          return;
        }
      }
      // If the player has already staged a drag placement, tapping repositions the staged preview
      // so they can continue adjusting and confirm with Done (or Cancel).
      if (session && session.hasStagedDrop) {
        const check = applyMovePreview(park, session, tx, ty, session.staged.rotation, { worldX: world.x, worldY: world.y });
        if (!check.valid) {
          triggerHaptic('warning');
          showToast(getMoveBlockedMessage(session, check.reason));
        } else {
          triggerHaptic('light');
        }
        updateHud();
        return;
      }
      if (tool.movingGate) {
        const usePreferred = (
          session &&
          Number.isFinite(session.preferredRotation) &&
          state.ghost &&
          state.ghost.hoverTile &&
          state.ghost.hoverTile.x === tx &&
          state.ghost.hoverTile.y === ty
        ) ? session.preferredRotation : undefined;
        const resolved = ParkNav.resolveEntrancePlacement(park, CATALOG, tx, ty, {
          width: 2,
          worldX: world.x,
          worldY: world.y,
          preferredRotation: usePreferred,
          previousRotation: session && session.staged ? session.staged.rotation : (park.entranceTile ? park.entranceTile.rotation : 0)
        });
        if (!resolved.valid) {
          return showToast(getMoveBlockedMessage(session, resolved.reason));
        }
        park.entranceTile = { x: resolved.x, y: resolved.y, rotation: resolved.rotation, width: resolved.width };
        rebuildNav();
        state.moveSession = null;
        setTool({ kind: 'inspect' });
        showToast('Moved Park Entrance Gate!');
        saveState(true);
        return;
      }
      // Final-commit safeguard: independently revalidate refurbishment state before direct tap relocation
      const orig = park.structures.find((x) => x.id === tool.structureId);
      if (orig && isStructureRefurbishing(orig)) {
        cancelMoveMode();
        triggerHaptic('warning');
        showToast('Cannot move a structure while it is being refurbished.');
        return;
      }
      const moveCheck = orig
        ? evaluateStructurePlacement(park, orig.type, tx, ty, state.itemRotation, orig.id)
        : { valid: false, reason: 'overlap' };
      if (orig && moveCheck.valid) {
        if (orig.type === 'BALL_LAUNCHER' && BallLauncherFetch) {
          BallLauncherFetch.cancelFetchForStructure(park, orig.id, navCache);
        }
        orig.x = tx;
        orig.y = ty;
        orig.rotation = ((state.itemRotation || 0) % 4 + 4) % 4;
        rebuildNav();
        releaseQueueForStructure(park, orig.id, 'moved');
        state.moveSession = null;
        setTool({ kind: 'inspect' });
        showToast(`Moved ${CATALOG.STRUCTURES[orig.type].name}!`);
        saveState(true);
      } else {
        triggerHaptic('warning');
        showToast(
          moveCheck.reason === 'outside_bounds'
            ? 'Destination is outside owned park land!'
            : moveCheck.reason === 'fence_overlap'
              ? 'Destination crosses an existing fence!'
              : 'Destination is blocked by another object!'
        );
      }
      return;
    }

    if (tool.kind === 'bulldoze') {
      const s = navCache.structByTile.get(IsoMath.tileKey(tx, ty));
      if (s) {
        if (isStructureRefurbishing(s)) {
          triggerHaptic('warning');
          showToast('Cannot sell a structure while it is being refurbished.');
          return;
        }
        const refund = structureSellRefund(s.type, s.tier, s.waitingTier || 1);
        if (!removeStructureAndCleanup(park, s.id)) {
          triggerHaptic('warning');
          showToast('Cannot sell a structure while it is being refurbished.');
          return;
        }
        state.cash += refund;
        park.todayRefunds = (park.todayRefunds || 0) + refund;
        addPopup(park, tx + 0.5, ty + 0.5, `+$${refund}`, '#86efac');
        triggerHaptic('medium');
        updateHud();
        saveState(true);
        return;
      }
      const edge = IsoMath.nearestEdge(world.x, world.y);
      const ek = IsoMath.edgeKey(edge.x, edge.y, edge.horizontal);
      if (park.fences[ek]) {
        const removed = park.fences[ek];
        const refund = fenceSellRefund(removed.tier, !!removed.isGate);
        delete park.fences[ek];
        state.cash += refund;
        park.todayRefunds = (park.todayRefunds || 0) + refund;
        addPopup(park, edge.x + (edge.horizontal ? 0.5 : 0), edge.y + (edge.horizontal ? 0 : 0.5), `+$${refund}`, '#86efac');
        triggerHaptic('light');
        rebuildNav();
        showToast(removed.isGate ? `Removed gate (+$${refund})` : `Removed fence (+$${refund})`);
        updateHud();
        saveState(true);
        return;
      }
      const tk = IsoMath.tileKey(tx, ty);
      if (park.pathTiles[tk]) {
        const refund = pathSellRefund(park.pathTiles[tk]);
        delete park.pathTiles[tk];
        state.cash += refund;
        park.todayRefunds = (park.todayRefunds || 0) + refund;
        addPopup(park, tx + 0.5, ty + 0.5, `+$${refund}`, '#86efac');
        triggerHaptic('light');
        rebuildNav();
        showToast(`Removed path (+$${refund})`);
        updateHud();
        saveState(true);
      }
    }
  }

  function updateBannedBadges(park) {
    const bannedCount = (park.bannedGuests || []).length;
    const pendingAppeals = (park.bannedGuests || []).filter((r) => !!r.activeAppeal).length;
    const banBadge = document.getElementById('badge-banned');
    if (banBadge) {
      if (pendingAppeals > 0) {
        banBadge.textContent = String(pendingAppeals);
        banBadge.classList.remove('hidden');
        banBadge.classList.add('alert');
      } else if (bannedCount > 0) {
        banBadge.textContent = String(bannedCount);
        banBadge.classList.remove('hidden');
        banBadge.classList.remove('alert');
      } else {
        banBadge.textContent = '0';
        banBadge.classList.add('hidden');
        banBadge.classList.remove('alert');
      }
    }
    const invAlerts = park.structures.filter((s) => s.isBroken).length + park.blockedStructureIds.length;
    const staffAlertSummary = classifyStaffAlerts(park);
    const pullDot = document.getElementById('rail-pull-dot');
    if (pullDot) pullDot.classList.toggle('hidden', invAlerts + park.unreadSocial + pendingAppeals + staffAlertSummary.total <= 0);
  }

  function syncLiveHudBadges(park) {
    if (!park) return;
    const invAlerts = (park.structures || []).filter((s) => s.isBroken).length + (park.blockedStructureIds || []).length;
    const invBadge = document.getElementById('badge-inventory');
    if (invBadge) {
      invBadge.textContent = invAlerts > 0 ? String(invAlerts) : String((park.structures || []).length);
      invBadge.classList.toggle('alert', invAlerts > 0);
    }

    const staffAlertSummary = classifyStaffAlerts(park);
    const staffBadge = document.getElementById('badge-staff');
    if (staffBadge) {
      staffBadge.textContent = staffAlertSummary.total > 0 ? `!${staffAlertSummary.total}` : String((park.staff || []).length);
      staffBadge.classList.toggle('alert', staffAlertSummary.total > 0);
      staffBadge.classList.toggle('warn', staffAlertSummary.total > 0 && staffAlertSummary.critical === 0);
      if (staffBadge.dataset) staffBadge.dataset.severity = staffAlertSummary.severity;
    }

    const guestsCapInfo = computeParkGuestCapacity(park);
    const guestsBadgeEl = document.getElementById('badge-guests');
    if (guestsBadgeEl) {
      guestsBadgeEl.textContent = String((park.visitors || []).length);
      const guestsBtn = typeof guestsBadgeEl.closest === 'function' ? guestsBadgeEl.closest('button') : null;
      if (guestsBtn) {
        guestsBtn.title = `Guests (${(park.visitors || []).length} / ${guestsCapInfo.effectiveCap})`;
        guestsBtn.setAttribute('aria-label', `Guests: ${(park.visitors || []).length} of ${guestsCapInfo.effectiveCap}`);
      }
    }

    const socBadge = document.getElementById('badge-social');
    if (socBadge) {
      socBadge.textContent = String(park.unreadSocial || 0);
      socBadge.classList.toggle('hidden', (park.unreadSocial || 0) <= 0);
    }

    const phoBadge = document.getElementById('badge-photos');
    if (phoBadge) {
      phoBadge.textContent = String(state.unreadPhotos || 0);
      phoBadge.classList.toggle('hidden', (state.unreadPhotos || 0) <= 0);
    }

    updateBannedBadges(park);
  }

  // ---------- UI RENDERING ----------
  function updateHud() {
    const park = activePark();
    const theme = CATALOG.PARKS[park.parkId];
    const wInfo = CATALOG.WEATHER_TYPES.find((w) => w.id === park.weather) || CATALOG.WEATHER_TYPES[0];

    const hudCashEl = document.getElementById('hud-cash');
    if (hudCashEl) {
      hudCashEl.textContent = formatHudCash(state.cash);
      hudCashEl.classList.toggle('debt', state.cash < 0);
      hudCashEl.classList.toggle('low-cash', state.cash >= 0 && state.cash < 100);
    }
    const hudRatingEl = document.getElementById('hud-rating');
    if (hudRatingEl) {
      hudRatingEl.textContent = formatCompactBarksRating(park.rating);
      hudRatingEl.title = `Park Barks Rating: ${formatBarksRating(park.rating)}`;
    }
    const ratingFill = document.getElementById('hud-rating-fill');
    if (ratingFill) ratingFill.style.width = `${Math.min(100, Math.max(4, (park.rating / 5) * 100)).toFixed(1)}%`;
    document.getElementById('hud-park-name').textContent = theme.name;
    document.getElementById('hud-weather-ico').textContent = wInfo.ico;
    document.getElementById('hud-day').textContent = `D${state.dayNumber}`;

    syncLiveHudBadges(park);

    document.getElementById('photo-count-lbl').textContent = String(state.savedPhotos.length);

    // Speed buttons
    document.querySelectorAll('.speed-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.speed) === state.simSpeed);
    });

    // Side rail & compact tool active states
    document.querySelectorAll('[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === state.tool.kind);
    });
    document.querySelectorAll('#side-rail [data-tab]').forEach((b) => {
      b.classList.toggle('active', state.dockExpanded && b.dataset.tab === state.activeTab);
    });

    // Top action banner: rotation buttons appear when rotating an item OR moving a selected structure (direction-free)
    const moveBanner = document.getElementById('move-banner');
    const bannerText = document.getElementById('move-banner-text');
    const rotCcw = document.getElementById('rotate-ccw-btn');
    const rotCw = document.getElementById('rotate-cw-btn');
    const moveDone = document.getElementById('move-done-btn');
    const rotCancel = document.getElementById('rotate-cancel-btn');

    if (state.tool.kind === 'rotate' && state.tool.structureId) {
      const rotBanner = rotationController.getToolbarViewState();
      moveBanner.classList.remove('hidden');
      moveBanner.classList.toggle('blocked', !!(rotBanner && rotBanner.blocked));
      if (bannerText) {
        bannerText.textContent = rotBanner ? rotBanner.text : 'ROTATE — Tap Object or Arrows';
      }
      if (rotCcw) rotCcw.classList.remove('hidden');
      if (rotCw) rotCw.classList.remove('hidden');
      if (rotCancel) rotCancel.classList.remove('hidden');
      if (moveDone) {
        moveDone.textContent = rotBanner ? rotBanner.doneText : '✓ Done';
        moveDone.classList.remove('coral');
        moveDone.classList.add('primary');
        moveDone.disabled = !!(rotBanner && rotBanner.doneDisabled);
      }
    } else if (state.tool.kind === 'relocate') {
      moveBanner.classList.remove('hidden');
      const s = state.tool.structureId ? park.structures.find((x) => x.id === state.tool.structureId) : null;
      const session = (s || state.tool.movingGate) ? ensureMoveSession(park) : null;
      const gateCornerValidCount = state.tool.movingGate
        ? ((session && (session.hasStagedDrop || session.isDragging))
          ? ((session.staged && session.staged.validCandidates) ? session.staged.validCandidates.length : 0)
          : ((state.ghost && state.ghost.validCandidates)
            ? state.ghost.validCandidates.length
            : ((session && session.staged && session.staged.validCandidates) ? session.staged.validCandidates.length : 0)))
        : 0;
      const showMoveRotate = !!(s && !state.tool.movingGate) || (!!state.tool.movingGate && gateCornerValidCount > 1);
      const stagedActive = !!(session && (session.hasStagedDrop || session.isDragging));
      const stagedValid = !!(session && session.staged && session.staged.valid);
      const targetName = state.tool.movingGate
        ? 'Park Entrance Gate'
        : (s ? (CATALOG.STRUCTURES[s.type]?.short || s.type) : '');
      moveBanner.classList.toggle('blocked', stagedActive && !stagedValid);
      if (bannerText) {
        if (stagedActive) {
          if (session.isDragging) {
            bannerText.textContent = stagedValid
              ? `DRAGGING: ${targetName} — Release to Position`
              : `BLOCKED: ${targetName} — Drag to Open Space`;
          } else {
            bannerText.textContent = stagedValid
              ? `MOVING: ${targetName} — Drag, ${showMoveRotate ? 'Rotate, ' : ''}or Tap ✓ Done`
              : `BLOCKED: ${targetName} — Drag to Open Space or Cancel`;
          }
        } else {
          bannerText.textContent = state.tool.movingGate
            ? 'MOVING: Park Entrance Gate — Drag or Tap Green Edge'
            : s
              ? `MOVING: ${targetName} — Drag Object or Tap Destination`
              : 'MOVE MODE (Auto-Paused) — Tap Structure or Entrance Gate';
        }
      }
      if (rotCcw) rotCcw.classList.toggle('hidden', !showMoveRotate);
      if (rotCw) rotCw.classList.toggle('hidden', !showMoveRotate);
      if (rotCancel) rotCancel.classList.toggle('hidden', !stagedActive);
      if (moveDone) {
        if (stagedActive) {
          moveDone.textContent = '✓ Done';
          moveDone.classList.remove('coral');
          moveDone.classList.add('primary');
          moveDone.disabled = !stagedValid;
        } else {
          moveDone.textContent = 'Done';
          moveDone.classList.remove('primary');
          moveDone.classList.add('coral');
          moveDone.disabled = false;
        }
      }
    } else if (state.tool.kind === 'structure' && state.tool.type) {
      const def = CATALOG.STRUCTURES[state.tool.type];
      moveBanner.classList.remove('hidden');
      moveBanner.classList.remove('blocked');
      if (bannerText) {
        bannerText.textContent = `BUILD: ${def ? def.short : state.tool.type} — Rotate or Tap Map to Place`;
      }
      if (rotCcw) rotCcw.classList.remove('hidden');
      if (rotCw) rotCw.classList.remove('hidden');
      if (rotCancel) rotCancel.classList.add('hidden');
      if (moveDone) {
        moveDone.textContent = 'Cancel';
        moveDone.classList.remove('primary');
        moveDone.classList.add('coral');
        moveDone.disabled = false;
      }
    } else {
      moveBanner.classList.add('hidden');
      moveBanner.classList.remove('blocked');
      if (rotCcw) rotCcw.classList.add('hidden');
      if (rotCw) rotCw.classList.add('hidden');
      if (rotCancel) rotCancel.classList.add('hidden');
      if (moveDone) moveDone.disabled = false;
    }

    // Compass & 3D Tilt Indicator
    updateCameraHud();

    // Dock expand/collapse visibility
    const isNarrow = window.innerWidth < 600;
    document.getElementById('dock-panel').classList.toggle('hidden', !state.dockExpanded);
    document.getElementById('dock-expand-pill').classList.toggle('hidden', state.dockExpanded || !isNarrow);

    // Rail collapsed & dock-open classes
    const app = document.getElementById('app');
    app.classList.toggle('rail-collapsed', state.railCollapsed);
    app.classList.toggle('dock-open', !!state.dockExpanded);
    document.getElementById('side-rail').classList.toggle('hidden', state.railCollapsed || state.isPhotoMode);
    document.getElementById('side-rail-pull').classList.toggle('hidden', !state.railCollapsed || state.isPhotoMode);

    // Collapsible small-screen camera controls drawer (auto-open during Tutorial Step 2: 3D Camera)
    const compassCluster = document.getElementById('compass-cluster');
    const compassExpandBtn = document.getElementById('compass-expand-btn');
    const forceCameraOpen = isTutorialActive() && state.tutorialStep === 1 && !state.tutorialAwaitingContinue;
    const cameraExpanded = !!(state.cameraControlsExpanded || forceCameraOpen);
    if (compassCluster && compassCluster.classList) {
      compassCluster.classList.toggle('is-expanded', cameraExpanded);
    }
    if (compassExpandBtn && compassExpandBtn.setAttribute) {
      compassExpandBtn.setAttribute('aria-expanded', cameraExpanded ? 'true' : 'false');
    }

    // Hide install buttons if already installed standalone or running in the native Android app
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true || Boolean(window.BarkitectNative);
    document.getElementById('rail-install-btn').classList.toggle('hidden', isStandalone);
    document.getElementById('compact-install-btn').classList.toggle('hidden', isStandalone);

    renderDockStrip();
    updateTutorialUI();
  }

  // Lightweight zero-reflow camera HUD updater for 60fps drag, pinch & wheel gestures
  function updateCameraHud() {
    const park = activePark();
    const normDeg = Math.round(((park.camera.rotationDegrees % 360) + 360) % 360);
    const pitch = IsoMath.clampPitch(park.camera.pitchDegrees);
    const isEye = pitch <= 24;
    const degEl = document.getElementById('compass-deg');
    const needleEl = document.getElementById('compass-needle');
    const zoomEl = document.getElementById('cam-zoom-lbl');
    if (degEl) degEl.textContent = `${normDeg}°`;
    if (needleEl) needleEl.style.transform = `rotate(${-normDeg}deg)`;
    if (zoomEl) zoomEl.textContent = `${park.camera.zoom.toFixed(1)}x`;
    const eyeBtn = document.getElementById('cam-eye-toggle');
    if (eyeBtn) {
      eyeBtn.textContent = `${Math.round(pitch)}°`;
      eyeBtn.classList.toggle('active', isEye);
    }
  }

  // ---------- LOCKED 12-STEP INTERACTIVE FIRST-PLAY TUTORIAL ----------
  const TUTORIAL_COMPLETE_STEP = 12;

  function createFreshTutorialProgress() {
    return {
      pathsPlaced: 0,
      fencesPlaced: 0,
      cameraMoved: false,
      demoBrokenId: null,
      priceAdjusted: false
    };
  }

  const TUTORIAL_STEPS = [
    {
      id: 'gate_income',
      title: 'Open for Business',
      grant: 50,
      body: (park) => {
        const pathCost = CATALOG.PATH_TIERS[0].cost;
        if (isTutorialIntroPaused()) {
          return `Welcome to your meadow! Simulation is paused while you get oriented (you can open the Menu anytime). Tap Let's Go to open the gates and earn $${park.admissionFee} per visitor toward your first $${pathCost} Dirt Trail!`;
        }
        return `Welcome to your meadow! Visiting dog owners pay $${park.admissionFee} at the gate. Use 2x or 3x speed until you earn $${pathCost} for your first Dirt Trail!`;
      },
      progress: () => {
        if (isTutorialIntroPaused()) return null;
        const goal = CATALOG.PATH_TIERS[0].cost;
        return { cur: state.cash, max: goal, label: state.cash >= goal ? `Ready ($${state.cash})` : `$${state.cash} / $${goal}` };
      },
      allowedTabs: [],
      allowedModals: ['settings'],
      allowPause: false,
      allowTool: (t) => t.kind === 'inspect',
      allowDockAction: () => false,
      allowCanvasTap: () => false,
      targets: () => isTutorialIntroPaused()
        ? ['#tutorial-confirm-btn']
        : ['#hud-cash', '#hud-speed-group']
    },
    {
      id: 'camera_3d',
      title: 'Explore in 3D',
      grant: 40,
      body: () => state.oneFingerMode === 'ROTATE'
        ? `Drag with 1 finger to orbit 360° (invert rotation ${state.invertRotation ? 'ON' : 'OFF'}), drag with 2 fingers to pan, pinch to zoom, or use the glowing 3D Compass controls.`
        : 'Drag with 1 finger to pan, drag with 2 fingers to orbit 360°, pinch to zoom, or use the glowing 3D Compass controls.',
      progress: () => null,
      allowedTabs: [],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect',
      allowDockAction: () => false,
      allowCanvasTap: () => false,
      targets: () => ['#compass-cluster']
    },
    {
      id: 'paths',
      title: 'Lay Park Paths',
      grant: 140,
      body: () => {
        const p = CATALOG.PATH_TIERS[0];
        return `Open the glowing Paths tab, select T1 ${p.name} ($${p.cost}/tile), and drag or tap to place 3 walkway tiles from the entrance.`;
      },
      progress: () => {
        const cur = Math.min(3, state.tutorialProgress.pathsPlaced || 0);
        return { cur, max: 3, label: `${cur} / 3 path tiles` };
      },
      allowedTabs: ['paths'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect' || (t.kind === 'path' && t.tier === 1),
      allowDockAction: (act, ds) => act === 'path' && Number(ds.tier) === 1,
      allowCanvasTap: (t) => t.kind === 'path' && t.tier === 1,
      targets: () => (state.dockExpanded && state.activeTab === 'paths')
        ? ['#dock-items-strip [data-act="path"][data-tier="1"]']
        : ['#side-rail [data-tab="paths"]', '#dock-expand-pill', '[data-compact-tab="paths"]']
    },
    {
      id: 'fences',
      title: 'Fence a 2×3 Dog Paddock',
      grant: 130,
      body: (park) => {
        const f = CATALOG.FENCE_TIERS[0];
        const gateStatus = getGatePrerequisite(park);
        if (!gateStatus.unlocked) {
          if (gateStatus.reason === 'too_small' && gateStatus.bestBounds) {
            const b = gateStatus.bestBounds;
            return `Your enclosure is ${b.width}×${b.height} — too small! Expand your connected ${f.name} ($${f.cost}/edge) to at least 2 tiles wide by 3 tiles long (or 3×2) before placing the entrance gate.`;
          }
          return `First, build a secure enclosure at least 2 tiles wide and 3 tiles long using ${f.name} ($${f.cost}/edge). Connect your fences to create a complete enclosed area (or leave 1 edge open) before placing the entrance gate.`;
        }
        const b = gateStatus.bestBounds;
        const dimTxt = b ? `${b.width}×${b.height} ` : '';
        return `Your ${dimTxt}fence enclosure is ready — Fence Gates are unlocked! Select ${f.name} Gate ($${f.gateCost}) and place it on one fence edge to finish your off-leash Dog Paddock!`;
      },
      visualHint: () => `
        <svg viewBox="0 0 96 68" width="84" height="58" aria-hidden="true">
          <rect x="14" y="10" width="66" height="44" rx="3" fill="rgba(74,222,128,0.16)" stroke="#d97706" stroke-width="3"/>
          <line x1="36" y1="10" x2="36" y2="54" stroke="rgba(255,255,255,0.28)" stroke-width="1" stroke-dasharray="2 2"/>
          <line x1="58" y1="10" x2="58" y2="54" stroke="rgba(255,255,255,0.28)" stroke-width="1" stroke-dasharray="2 2"/>
          <line x1="14" y1="32" x2="80" y2="32" stroke="rgba(255,255,255,0.28)" stroke-width="1" stroke-dasharray="2 2"/>
          <line x1="36" y1="54" x2="58" y2="54" stroke="#4ade80" stroke-width="4.2" stroke-linecap="round"/>
          <circle cx="14" cy="10" r="2.6" fill="#fde68a"/><circle cx="80" cy="10" r="2.6" fill="#fde68a"/>
          <circle cx="14" cy="54" r="2.6" fill="#fde68a"/><circle cx="80" cy="54" r="2.6" fill="#fde68a"/>
          <text x="47" y="8" text-anchor="middle" fill="#fde68a" font-size="8" font-weight="800">3 tiles</text>
          <text x="7" y="34" text-anchor="middle" fill="#fde68a" font-size="8" font-weight="800" transform="rotate(-90 7 34)">2 tiles</text>
          <text x="47" y="64" text-anchor="middle" fill="#4ade80" font-size="7.5" font-weight="800">GATE</text>
        </svg>
        <div class="tutorial-visual-caption"><strong>Min 2×3 (or 3×2) connected yard</strong><br>Connect all fence edges around 6+ grid squares, then place 1 Entrance Gate.</div>`,
      progress: (park) => {
        const done = (park.paddocks || []).length > 0;
        const gateStatus = getGatePrerequisite(park);
        const solidCount = gateStatus.solidFenceCount || 0;
        if (done) {
          return { cur: 10, max: 10, label: 'Paddock Ready!' };
        }
        if (gateStatus.unlocked) {
          return { cur: 9, max: 10, label: '2×3+ Enclosure ready • Place a Fence Gate!' };
        }
        if (gateStatus.reason === 'too_small' && gateStatus.bestBounds) {
          const b = gateStatus.bestBounds;
          return { cur: Math.min(8, solidCount), max: 10, label: `${b.width}×${b.height} too small • Need at least 2×3` };
        }
        return { cur: Math.min(8, solidCount), max: 10, label: `${solidCount} fence edges • Enclose a 2×3+ area` };
      },
      allowedTabs: ['fences'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect' || (t.kind === 'fence' && t.tier === 1 && (!t.isGate || getGatePrerequisite(activePark()).unlocked)),
      allowDockAction: (act, ds) => act === 'fence' && Number(ds.tier) === 1 && (ds.gate !== '1' || getGatePrerequisite(activePark()).unlocked),
      allowCanvasTap: (t) => t.kind === 'fence' && t.tier === 1 && (!t.isGate || getGatePrerequisite(activePark()).unlocked),
      targets: (park) => {
        if (state.dockExpanded && state.activeTab === 'fences') {
          const gateReady = getGatePrerequisite(park).unlocked;
          return gateReady
            ? ['#dock-items-strip [data-act="fence"][data-tier="1"][data-gate="1"]']
            : ['#dock-items-strip [data-act="fence"][data-tier="1"][data-gate="0"]'];
        }
        return ['#side-rail [data-tab="fences"]', '#dock-expand-pill', '[data-compact-tab="fences"]'];
      }
    },
    {
      id: 'amenities',
      title: 'Place Essential Amenities',
      grant: 260,
      body: () => {
        const wb = CATALOG.STRUCTURES.WATER_BOWL;
        return `Open the Shops/Amenities tab, choose ${wb.short} ($${wb.cost}), and place it on owned grass so visiting pups stay hydrated!`;
      },
      progress: () => {
        const cost = CATALOG.STRUCTURES.WATER_BOWL.cost;
        return { cur: state.cash, max: cost, label: state.cash >= cost ? `Ready ($${cost})` : `$${state.cash} / $${cost}` };
      },
      allowedTabs: ['amenities'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect' || (t.kind === 'structure' && t.type === 'WATER_BOWL'),
      allowDockAction: (act, ds) => act === 'struct' && ds.type === 'WATER_BOWL',
      allowCanvasTap: (t) => t.kind === 'structure' && t.type === 'WATER_BOWL',
      targets: () => (state.dockExpanded && state.activeTab === 'amenities')
        ? ['#dock-items-strip [data-act="struct"][data-type="WATER_BOWL"]']
        : ['#side-rail [data-tab="amenities"]', '#dock-expand-pill', '[data-compact-tab="amenities"]']
    },
    {
      id: 'attractions',
      title: 'Build a Dog Attraction',
      grant: 360,
      body: () => {
        const ramp = CATALOG.STRUCTURES.AGILITY_RAMP;
        const weave = CATALOG.STRUCTURES.WEAVE_POLES;
        return `Open Rides & Play and place an ${ramp.short} ($${ramp.cost}) or ${weave.short} ($${weave.cost}) to boost Dog Fun and Barks Rating!`;
      },
      progress: () => {
        const cost = CATALOG.STRUCTURES.AGILITY_RAMP.cost;
        return { cur: state.cash, max: cost, label: state.cash >= cost ? `Ready ($${cost}+)` : `$${state.cash} / $${cost}` };
      },
      allowedTabs: ['attractions'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect' || (t.kind === 'structure' && (t.type === 'AGILITY_RAMP' || t.type === 'WEAVE_POLES')),
      allowDockAction: (act, ds) => act === 'struct' && (ds.type === 'AGILITY_RAMP' || ds.type === 'WEAVE_POLES'),
      allowCanvasTap: (t) => t.kind === 'structure' && (t.type === 'AGILITY_RAMP' || t.type === 'WEAVE_POLES'),
      targets: () => (state.dockExpanded && state.activeTab === 'attractions')
        ? ['#dock-items-strip [data-act="struct"][data-type="AGILITY_RAMP"]', '#dock-items-strip [data-act="struct"][data-type="WEAVE_POLES"]']
        : ['#side-rail [data-tab="attractions"]', '#dock-expand-pill', '[data-compact-tab="attractions"]']
    },
    {
      id: 'concessions',
      title: 'Open a Concession Stand',
      grant: 520,
      body: () => {
        const ts = CATALOG.STRUCTURES.TREAT_STAND;
        return `Open Shops & Amenities and build a ${ts.short} ($${ts.cost}) to sell pup snacks! (Concessions earn extra income once staffed.)`;
      },
      progress: () => {
        const cost = CATALOG.STRUCTURES.TREAT_STAND.cost;
        return { cur: state.cash, max: cost, label: state.cash >= cost ? `Ready ($${cost})` : `$${state.cash} / $${cost}` };
      },
      allowedTabs: ['amenities'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect' || (t.kind === 'structure' && t.type === 'TREAT_STAND'),
      allowDockAction: (act, ds) => act === 'struct' && ds.type === 'TREAT_STAND',
      allowCanvasTap: (t) => t.kind === 'structure' && t.type === 'TREAT_STAND',
      targets: () => (state.dockExpanded && state.activeTab === 'amenities')
        ? ['#dock-items-strip [data-act="struct"][data-type="TREAT_STAND"]']
        : ['#side-rail [data-tab="amenities"]', '#dock-expand-pill', '[data-compact-tab="amenities"]']
    },
    {
      id: 'rides',
      title: 'Build a Paid Dog Ride',
      grant: 440,
      body: () => {
        const slide = CATALOG.STRUCTURES.PUPPY_SLIDE;
        return `Open Rides & Play and build your first paid thrill ride: ${slide.name} ($${slide.cost}, Ticket $${slide.defaultPrice})!`;
      },
      progress: () => {
        const cost = CATALOG.STRUCTURES.PUPPY_SLIDE.cost;
        return { cur: state.cash, max: cost, label: state.cash >= cost ? `Ready ($${cost})` : `$${state.cash} / $${cost}` };
      },
      allowedTabs: ['attractions'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect' || (t.kind === 'structure' && t.type === 'PUPPY_SLIDE'),
      allowDockAction: (act, ds) => act === 'struct' && ds.type === 'PUPPY_SLIDE',
      allowCanvasTap: (t) => t.kind === 'structure' && t.type === 'PUPPY_SLIDE',
      targets: () => (state.dockExpanded && state.activeTab === 'attractions')
        ? ['#dock-items-strip [data-act="struct"][data-type="PUPPY_SLIDE"]']
        : ['#side-rail [data-tab="attractions"]', '#dock-expand-pill', '[data-compact-tab="attractions"]']
    },
    {
      id: 'staff',
      title: 'Hire Your Park Crew',
      grant: 150,
      body: (park) => {
        const att = CATALOG.STAFF_ROLES.ATTENDANT;
        const scp = CATALOG.STAFF_ROLES.SCOOPER;
        const rng = CATALOG.STAFF_ROLES.CLEANER;
        const hasAtt = (park.staff || []).some((e) => e.role === 'ATTENDANT');
        if (!hasAtt) {
          return `Open Hire Staff and recruit a ${att.name} ($${att.hire}) to run your Treat Stand & Puppy Slide, plus a ${scp.name} ($${scp.hire}) or ${rng.name} ($${rng.hire})!`;
        }
        return `Great! Now hire a ${scp.name} ($${scp.hire}) or ${rng.name} ($${rng.hire}) to keep lawns clean and attractions repaired.`;
      },
      progress: (park) => {
        const hasAtt = (park.staff || []).some((e) => e.role === 'ATTENDANT') ? 1 : 0;
        const hasCare = (park.staff || []).some((e) => e.role === 'SCOOPER' || e.role === 'CLEANER') ? 1 : 0;
        const cur = hasAtt + hasCare;
        return { cur, max: 2, label: `${cur} / 2 crew hired (${hasAtt ? '✓' : '○'} Attendant, ${hasCare ? '✓' : '○'} Care)` };
      },
      allowedTabs: ['staff'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect',
      allowDockAction: (act, ds) => {
        if (act !== 'hire') return false;
        const p = activePark();
        const hasAtt = (p.staff || []).some((e) => e.role === 'ATTENDANT');
        const hasCare = (p.staff || []).some((e) => e.role === 'SCOOPER' || e.role === 'CLEANER');
        if (!hasAtt && ds.role === 'ATTENDANT') return true;
        if (!hasCare && (ds.role === 'SCOOPER' || ds.role === 'CLEANER')) return true;
        return false;
      },
      allowCanvasTap: () => false,
      targets: (park) => {
        if (state.dockExpanded && state.activeTab === 'staff') {
          const hasAtt = (park.staff || []).some((e) => e.role === 'ATTENDANT');
          return hasAtt
            ? ['#dock-items-strip [data-act="hire"][data-role="SCOOPER"]', '#dock-items-strip [data-act="hire"][data-role="CLEANER"]']
            : ['#dock-items-strip [data-act="hire"][data-role="ATTENDANT"]'];
        }
        return ['#side-rail [data-tab="staff"]', '#dock-expand-pill', '[data-compact-tab="staff"]'];
      }
    },
    {
      id: 'pricing',
      title: 'Tune Park & Ride Prices',
      grant: 120,
      body: () => 'Open the glowing Prices panel (or Cash tab → Park Prices) and adjust your Gate Admission, Ride Ticket, or Treat Stand price using the Fair Value guide!',
      progress: () => ({ cur: state.tutorialProgress.priceAdjusted ? 1 : 0, max: 1, label: 'Adjust any price in Park Prices' }),
      allowedTabs: ['finances'],
      allowedModals: ['prices'],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect',
      allowDockAction: (act, ds) => act === 'openModal' && ds.modal === 'prices',
      allowCanvasTap: () => false,
      targets: () => state.activeModal === 'prices'
        ? ['#price-adm-fair', '#price-adm-up', '#price-adm-dn', '[data-pstep-type]']
        : ['#side-rail [data-modal="prices"]', '#dock-items-strip [data-modal="prices"]', '#dock-expand-pill', '[data-compact-tab="finances"]']
    },
    {
      id: 'repairs',
      title: 'Perform Emergency Repairs',
      grant: 1350,
      body: (park) => {
        const broken = park.structures.find((s) => s.id === state.tutorialProgress.demoBrokenId) || park.structures.find((s) => s.isBroken || s.condition < 95);
        const repCost = emergencyRepairCost(broken || 1);
        const name = broken ? CATALOG.STRUCTURES[broken.type].short : 'attraction';
        return `Oh no—heavy pup play wore down your ${name}! Tap the glowing Repair ($${repCost}) button in the Inspector (or open Items) to restore it to 100%!`;
      },
      progress: (park) => {
        const broken = park.structures.find((s) => s.id === state.tutorialProgress.demoBrokenId) || park.structures.find((s) => s.isBroken || s.condition < 95);
        const cond = broken ? Math.round(broken.condition) : 100;
        const repCost = emergencyRepairCost(broken || 1);
        return { cur: cond, max: 100, label: `Condition ${cond}% • Repair $${repCost}` };
      },
      allowedTabs: [],
      allowedModals: ['inventory'],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect',
      allowDockAction: () => false,
      allowCanvasTap: () => false,
      targets: () => {
        if (state.activeModal === 'inventory') return ['[data-fix-s]'];
        if (state.inspector && state.inspector.kind === 'structure') return ['#insp-repair'];
        return ['#side-rail [data-modal="inventory"]'];
      }
    },
    {
      id: 'land',
      title: 'Expand Your Park Land',
      grant: 250,
      body: (park) => {
        const cost = nextPlotCost(park);
        return `You earned an Expansion Grant! Open the glowing Land tab and purchase an adjacent Expand Parcel ($${cost.toLocaleString()}) to unlock +144 buildable tiles!`;
      },
      progress: (park) => {
        const cost = nextPlotCost(park);
        return { cur: state.cash, max: cost, label: state.cash >= cost ? `Ready ($${cost.toLocaleString()})` : `$${state.cash.toLocaleString()} / $${cost.toLocaleString()}` };
      },
      allowedTabs: ['land'],
      allowedModals: [],
      allowPause: true,
      allowTool: (t) => t.kind === 'inspect',
      allowDockAction: (act) => act === 'buyPlot',
      allowCanvasTap: () => false,
      targets: () => (state.dockExpanded && state.activeTab === 'land')
        ? ['#dock-items-strip [data-act="buyPlot"]']
        : ['#side-rail [data-tab="land"]', '#dock-expand-pill', '[data-compact-tab="land"]']
    }
  ];

  function isTutorialActive() {
    return typeof state.tutorialStep === 'number' && state.tutorialStep >= 0 && state.tutorialStep < TUTORIAL_STEPS.length;
  }

  function isTutorialIntroPaused() {
    return state.tutorialStep === 0 && !state.tutorialIntroConfirmed;
  }

  function confirmTutorialIntro() {
    if (!isTutorialIntroPaused()) return;
    state.tutorialIntroConfirmed = true;
    state.simSpeed = 1;
    if (Barkedore) Barkedore.onIntroConfirmed();
    triggerHaptic('medium');
    saveState(true);
    updateHud();
    showToast('Park gates open — dog owners are arriving!');
  }

  function currentTutorialSpec() {
    return isTutorialActive() ? TUTORIAL_STEPS[state.tutorialStep] : null;
  }

  function tutorialLockNotice(customMsg) {
    const spec = currentTutorialSpec();
    if (!spec) return;
    triggerHaptic('warning');
    if (isTutorialIntroPaused() && !customMsg) {
      showToast('Tap "Let\'s Go" on the tutorial card to start your park!');
      return;
    }
    if (Barkedore) Barkedore.onPlayerMistake();
    showToast(customMsg || `Tutorial Step ${state.tutorialStep + 1}/${TUTORIAL_STEPS.length}: ${spec.title} (or tap Skip)`);
  }

  const TutorialGate = {
    isTabAllowed(tab) {
      if (isTutorialIntroPaused()) return false;
      const spec = currentTutorialSpec();
      return !spec || spec.allowedTabs.includes(tab);
    },
    isModalAllowed(kind) {
      if (kind === 'settings' || kind === 'importConfirm' || kind === 'resetConfirm' || kind === 'skipTutorialConfirm') return true;
      if (kind === 'fourthBanEscalation' || kind === 'monthlySummary') return true;
      if (isTutorialIntroPaused()) return false;
      if (kind === 'hireConfirm') return !isTutorialActive() || state.tutorialStep === 8;
      if (kind === 'staffPayRequest') return !isTutorialActive();
      const spec = currentTutorialSpec();
      if (!spec) return true;
      return spec.allowedModals.includes(kind);
    },
    isToolAllowed(tool) {
      if (isTutorialIntroPaused()) return tool && tool.kind === 'inspect';
      if (tool && tool.kind === 'relocate') {
        const park = activePark();
        return !!(park && Array.isArray(park.structures) && park.structures.length > 0 && !tool.movingGate);
      }
      if (tool && tool.kind === 'rotate') {
        const park = activePark();
        return !!(park && Array.isArray(park.structures) && park.structures.length > 0);
      }
      const spec = currentTutorialSpec();
      return !spec || spec.allowTool(tool);
    },
    isDockActionAllowed(act, dataset) {
      if (isTutorialIntroPaused()) return false;
      const spec = currentTutorialSpec();
      return !spec || spec.allowDockAction(act, dataset || {});
    },
    isCanvasTapAllowed(tool) {
      if (isTutorialIntroPaused()) return false;
      if (tool && tool.kind === 'relocate') {
        const park = activePark();
        return !!(park && Array.isArray(park.structures) && park.structures.length > 0 && !tool.movingGate);
      }
      if (tool && tool.kind === 'rotate') {
        const park = activePark();
        return !!(park && Array.isArray(park.structures) && park.structures.length > 0);
      }
      const spec = currentTutorialSpec();
      return !spec || spec.allowCanvasTap(tool);
    },
    isSpeedAllowed(spd) {
      if (isTutorialIntroPaused()) return false;
      const spec = currentTutorialSpec();
      if (!spec) return true;
      return spd !== 0 || spec.allowPause;
    },
    isInspectorActionAllowed(action) {
      if (isTutorialIntroPaused()) return false;
      const spec = currentTutorialSpec();
      if (!spec) return true;
      if (action === 'move' || action === 'rotate') return true;
      return state.tutorialStep === 10 && action === 'repair';
    },
    isExtraButtonAllowed() {
      return !isTutorialActive();
    }
  };

  function isTutorialRewardClaimed(stepId) {
    if (!stepId) return false;
    return Array.isArray(state.claimedTutorialRewards) && state.claimedTutorialRewards.includes(stepId);
  }

  function claimTutorialRewardOnce(spec) {
    if (!spec || !spec.id || !(spec.grant > 0)) return 0;
    if (!Array.isArray(state.claimedTutorialRewards)) {
      state.claimedTutorialRewards = [];
    }
    if (state.claimedTutorialRewards.includes(spec.id)) {
      return 0;
    }
    state.claimedTutorialRewards.push(spec.id);
    state.cash += spec.grant;
    const pk = activePark();
    if (pk) {
      pk.todayGrants = (pk.todayGrants || 0) + spec.grant;
    }
    return spec.grant;
  }

  function getTutorialViewStep() {
    const active = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, state.tutorialStep || 0));
    const view = typeof state.tutorialViewStep === 'number' ? state.tutorialViewStep : active;
    return Math.max(0, Math.min(active, view));
  }

  function navigateTutorialBack() {
    if (!isTutorialActive()) return;
    const cur = getTutorialViewStep();
    if (cur <= 0) return;
    state.tutorialViewStep = cur - 1;
    updateTutorialUI();
  }

  function navigateTutorialNext() {
    if (!isTutorialActive()) return;
    const active = state.tutorialStep;
    const cur = getTutorialViewStep();
    if (cur >= active) return;
    state.tutorialViewStep = Math.min(active, cur + 1);
    updateTutorialUI();
  }

  function triggerTutorialDemoBreakdown(park) {
    const candidates = (park.structures || []).filter((s) => s.type === 'PUPPY_SLIDE')
      .concat((park.structures || []).filter((s) => CATALOG.STRUCTURES[s.type]?.isPlay))
      .concat(park.structures || []);
    const target = candidates[0];
    if (!target) {
      completeTutorialStep(10, 'No structures needed repair!');
      return;
    }
    target.condition = 22;
    target.isBroken = true;
    state.tutorialProgress.demoBrokenId = target.id;
    focusWorld(target.x + 1, target.y + 1);
    state.inspector = { kind: 'structure', id: target.id };
    renderInspector();
    addPopup(park, target.x + 0.5, target.y + 0.5, '⚠ Needs Repair!', '#e85d56');
  }

  function enterTutorialStepHooks(stepIndex) {
    const park = activePark();
    if (stepIndex === 3 && park && Array.isArray(park.paddocks) && park.paddocks.length > 0) {
      completeTutorialStep(3, 'Your fenced dog paddock is already ready!');
      return;
    }
    if (stepIndex === 10) {
      triggerTutorialDemoBreakdown(park);
    } else if (stepIndex === 11) {
      state.inspector = null;
      renderInspector();
      if ((park.ownedPlots || []).length >= 9) {
        completeTutorialStep(11, 'All parcels already owned!');
      }
    }
  }

  function completeTutorialStep(expectedStep, customNote) {
    if (state.tutorialStep !== expectedStep) return;
    if (state.tutorialAwaitingContinue) return;
    if (expectedStep === 0 && !state.tutorialIntroConfirmed) return;
    const spec = TUTORIAL_STEPS[expectedStep];
    if (!spec) return;
    const awardedGrant = claimTutorialRewardOnce(spec);
    state.tutorialAwaitingContinue = true;
    state.tutorialCompleteNote = customNote || null;
    state.tutorialViewStep = expectedStep;
    const prevTool = state.tool;
    if (rotationController) rotationController.clearSessionIfToolLeft({ kind: 'inspect' });
    PauseManager.syncForToolChange(prevTool, { kind: 'inspect' });
    state.tool = { kind: 'inspect' };
    state.ghost = null;
    if (state.activeModal === 'prices' || state.activeModal === 'inventory') {
      closeModal();
    }
    state.dockExpanded = false;
    triggerHaptic('medium');

    const isFinalStep = expectedStep >= TUTORIAL_STEPS.length - 1;
    if (Barkedore) Barkedore.onStepCompleted(expectedStep, isFinalStep);
    const grantTxt = awardedGrant > 0
      ? (isFinalStep ? ` +$${awardedGrant} Graduation Bonus` : ` +$${awardedGrant} Grant`)
      : '';
    showToast(customNote
      ? `✓ ${customNote}${awardedGrant > 0 ? ` (+$${awardedGrant} Grant)` : ''} — Tap ${isFinalStep ? 'Finish Tutorial' : 'Continue'}!`
      : `✓ ${spec.title} complete!${grantTxt} — Tap ${isFinalStep ? 'Finish Tutorial' : 'Continue'}!`);

    saveState(true);
    updateHud();
  }

  function advanceTutorialContinue() {
    if (!isTutorialActive() || !state.tutorialAwaitingContinue) return;
    const completedStep = state.tutorialStep;
    state.tutorialAwaitingContinue = false;
    state.tutorialCompleteNote = null;
    state.tutorialStep = completedStep + 1;
    state.tutorialViewStep = Math.min(state.tutorialStep, TUTORIAL_STEPS.length - 1);
    triggerHaptic('light');

    if (state.tutorialStep >= TUTORIAL_STEPS.length) {
      state.inspector = null;
      renderInspector();
      if (Barkedore) Barkedore.onTutorialFinished();
      showToast('🎉 Tutorial Complete! Full Park Unlocked — tap Barkedore anytime for tips!');
      saveState(true);
      updateHud();
      return;
    }

    const nextSpec = TUTORIAL_STEPS[state.tutorialStep];
    showToast(`Step ${state.tutorialStep + 1}/${TUTORIAL_STEPS.length}: ${nextSpec.title}`);
    enterTutorialStepHooks(state.tutorialStep);
    saveState(true);
    updateHud();
  }

  function applyTutorialLocks(park) {
    const active = isTutorialActive();
    const spec = currentTutorialSpec();
    const hasStructures = !!(park && Array.isArray(park.structures) && park.structures.length > 0);
    const introPaused = isTutorialIntroPaused();

    // Rail tools (Inspect & Move unlocked once structures exist and intro is confirmed; Clear stays locked)
    document.querySelectorAll('[data-tool]').forEach((b) => {
      const k = b.dataset.tool;
      const allowed = !active ||
        (!introPaused && k === 'inspect' && (hasStructures || state.tutorialStep === 10)) ||
        (!introPaused && k === 'relocate' && hasStructures);
      b.classList.toggle('tutorial-locked', active && !allowed);
    });

    // Rail build tabs
    document.querySelectorAll('#side-rail [data-tab]').forEach((b) => {
      b.classList.toggle('tutorial-locked', active && !TutorialGate.isTabAllowed(b.dataset.tab));
    });

    // Compact dock tabs
    document.querySelectorAll('[data-compact-tab]').forEach((b) => {
      b.classList.toggle('tutorial-locked', active && !TutorialGate.isTabAllowed(b.dataset.compactTab));
    });

    // Rail modal buttons
    document.querySelectorAll('[data-modal]').forEach((b) => {
      b.classList.toggle('tutorial-locked', active && !TutorialGate.isModalAllowed(b.dataset.modal));
    });

    // Speed buttons
    document.querySelectorAll('.speed-btn').forEach((b) => {
      b.classList.toggle('tutorial-locked', active && !TutorialGate.isSpeedAllowed(Number(b.dataset.speed)));
    });

    // Secondary top/rail buttons locked during tutorial (compact-hub-btn / Menu stays ALWAYS unlocked!)
    ['rail-photo-mode-btn', 'rail-install-btn', 'compact-install-btn', 'park-switcher-btn', 'weather-pill-btn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('tutorial-locked', active);
    });
    const hubBtn = document.getElementById('compact-hub-btn');
    if (hubBtn) hubBtn.classList.remove('tutorial-locked');

    // Dock expand pill on narrow screens
    const expandPill = document.getElementById('dock-expand-pill');
    if (expandPill) {
      expandPill.classList.toggle('tutorial-locked', active && (!spec || spec.allowedTabs.length === 0));
    }

    // Individual dock item cards
    document.querySelectorAll('#dock-items-strip [data-act]').forEach((btn) => {
      const allowed = !active || TutorialGate.isDockActionAllowed(btn.dataset.act, btn.dataset);
      btn.classList.toggle('tutorial-locked', active && !allowed);
    });

    // Inspector secondary buttons during tutorial (Move stays unlocked after Step 1 intro!)
    if (active && state.inspector) {
      ['insp-upg', 'insp-sell', 'insp-pr-dn', 'insp-pr-up', 'insp-pr-all', 'insp-open-prices', 'insp-move-gate'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('tutorial-locked', true);
      });
      const moveEl = document.getElementById('insp-move');
      if (moveEl) moveEl.classList.toggle('tutorial-locked', introPaused);
    }
  }

  function buildBarkedoreContext(park) {
    const active = isTutorialActive();
    const activeStep = active ? state.tutorialStep : TUTORIAL_STEPS.length;
    const viewStep = active ? getTutorialViewStep() : TUTORIAL_STEPS.length - 1;
    const isReviewing = active && viewStep < activeStep;
    const isAwaiting = active && !isReviewing && !!state.tutorialAwaitingContinue;
    return {
      state,
      park,
      catalog: CATALOG,
      isTutorialActive: active,
      isIntroPaused: isTutorialIntroPaused(),
      isAwaiting,
      isReviewing,
      activeStep,
      viewStep,
      totalSteps: TUTORIAL_STEPS.length,
      spec: active ? TUTORIAL_STEPS[viewStep] : null,
      activeSpec: active ? TUTORIAL_STEPS[activeStep] : null,
      nextSpec: active ? (TUTORIAL_STEPS[activeStep + 1] || null) : null,
      gateStatus: park ? getGatePrerequisite(park) : { unlocked: false, solidFenceCount: 0 },
      admissionEval: (!active && park) ? evaluateAdmissionFeedback(park) : null,
      crowdCap: (!active && park) ? computeParkGuestCapacity(park) : null,
      emergencyRepairCost,
      nextPlotCost
    };
  }

  function updateTutorialUI() {
    document.querySelectorAll('.tutorial-spotlight').forEach((el) => el.classList.remove('tutorial-spotlight'));
    const card = document.getElementById('tutorial-card');
    if (!card) return;
    const park = activePark();
    applyTutorialLocks(park);

    if (!isTutorialActive() || state.isPhotoMode) {
      card.classList.add('hidden');
      const bdWrap = document.getElementById('barkedore-tutorial-wrap');
      if (bdWrap) bdWrap.classList.add('hidden');
      if (Barkedore) Barkedore.syncTutorialPresentation(buildBarkedoreContext(park));
      return;
    }
    const activeStep = state.tutorialStep;
    const viewStep = getTutorialViewStep();
    const isReviewing = viewStep < activeStep;
    const isAwaiting = !isReviewing && !!state.tutorialAwaitingContinue;
    const spec = TUTORIAL_STEPS[viewStep];
    const activeSpec = TUTORIAL_STEPS[activeStep];
    card.classList.remove('hidden');
    document.getElementById('tutorial-badge').textContent = `STEP ${viewStep + 1}/${TUTORIAL_STEPS.length}`;
    document.getElementById('tutorial-title').textContent = spec.title;
    if (isAwaiting) {
      const nextStepSpec = TUTORIAL_STEPS[activeStep + 1];
      const lead = state.tutorialCompleteNote || `${spec.title} complete!`;
      const follow = nextStepSpec
        ? `Next up: ${nextStepSpec.title}. Tap Continue when you are ready.`
        : 'All 12 guided steps finished! Tap Finish Tutorial to unlock full park controls.';
      document.getElementById('tutorial-body').textContent = `${lead} ${follow}`;
    } else {
      document.getElementById('tutorial-body').textContent = typeof spec.body === 'function' ? spec.body(park) : spec.body;
    }

    const visualEl = document.getElementById('tutorial-visual-hint');
    if (visualEl) {
      const hintHtml = !isAwaiting && typeof spec.visualHint === 'function' ? spec.visualHint(park) : '';
      if (hintHtml) {
        if (visualEl.dataset.stepId !== spec.id) {
          visualEl.innerHTML = hintHtml;
          visualEl.dataset.stepId = spec.id;
        }
        visualEl.classList.remove('hidden');
      } else {
        visualEl.classList.add('hidden');
      }
    }

    const grantEl = document.getElementById('tutorial-grant');
    if (grantEl) {
      if (spec.grant > 0) {
        const claimed = isTutorialRewardClaimed(spec.id);
        grantEl.textContent = claimed ? `Claimed ✓` : `Grant +$${spec.grant.toLocaleString()}`;
        grantEl.classList.toggle('claimed', claimed);
        grantEl.classList.remove('hidden');
      } else {
        grantEl.classList.add('hidden');
      }
    }

    const progRow = document.getElementById('tutorial-progress-row');
    const prog = !isReviewing && !isAwaiting && typeof spec.progress === 'function' ? spec.progress(park) : null;
    if (prog && prog.max > 0) {
      progRow.classList.remove('hidden');
      const pct = Math.min(100, Math.max(0, (prog.cur / prog.max) * 100));
      const ready = prog.cur >= prog.max;
      const fill = document.getElementById('tutorial-progress-fill');
      const lbl = document.getElementById('tutorial-progress-lbl');
      fill.style.width = `${pct.toFixed(1)}%`;
      fill.classList.toggle('ready', ready);
      lbl.textContent = prog.label;
      lbl.classList.toggle('ready', ready);
    } else {
      progRow.classList.add('hidden');
    }

    const navRow = document.getElementById('tutorial-nav-row');
    const backBtn = document.getElementById('tutorial-back-btn');
    const nextBtn = document.getElementById('tutorial-next-btn');
    const reviewPill = document.getElementById('tutorial-review-pill');
    if (navRow && backBtn && nextBtn && reviewPill) {
      const showNav = activeStep > 0;
      navRow.classList.toggle('hidden', !showNav);
      backBtn.disabled = viewStep <= 0;
      backBtn.classList.toggle('hidden', viewStep <= 0);
      reviewPill.classList.toggle('hidden', !isReviewing);
      if (isReviewing) {
        reviewPill.textContent = `Reviewing • Active: Step ${activeStep + 1}`;
      }
      nextBtn.classList.toggle('hidden', !isReviewing);
      if (isReviewing) {
        nextBtn.textContent = viewStep + 1 === activeStep ? `Return to Step ${activeStep + 1} →` : 'Next →';
      }
    }

    const confirmRow = document.getElementById('tutorial-confirm-row');
    if (confirmRow) {
      confirmRow.classList.toggle('hidden', !(viewStep === 0 && isTutorialIntroPaused()));
    }

    const continueRow = document.getElementById('tutorial-continue-row');
    const continueBtn = document.getElementById('tutorial-continue-btn');
    if (continueRow && continueBtn) {
      continueRow.classList.toggle('hidden', !isAwaiting);
      if (isAwaiting) {
        continueBtn.textContent = activeStep >= TUTORIAL_STEPS.length - 1 ? 'Finish Tutorial →' : 'Continue →';
      }
    }

    const targetSelectors = isAwaiting
      ? ['#tutorial-continue-btn']
      : (!isReviewing && activeSpec
        ? (typeof activeSpec.targets === 'function' ? activeSpec.targets(park) : (activeSpec.targets || []))
        : []);
    for (const sel of targetSelectors) {
      document.querySelectorAll(sel).forEach((el) => {
        if (!el.classList.contains('hidden')) el.classList.add('tutorial-spotlight');
      });
    }

    if (Barkedore) {
      Barkedore.syncTutorialPresentation(buildBarkedoreContext(park));
    }
  }

  function renderDockStrip() {
    const park = activePark();
    const strip = document.getElementById('dock-items-strip');
    const titleEl = document.getElementById('dock-active-cat-title');
    const tabNames = { paths: 'PATHS', fences: 'FENCES & GATES', attractions: 'RIDES & PLAY', amenities: 'AMENITIES & SHOPS', staff: 'HIRE STAFF', land: 'LAND & PARKS', finances: 'ADMISSION & CASH' };
    titleEl.textContent = tabNames[state.activeTab] || 'BUILD';

    // Compact tab bar
    const compactTabs = document.getElementById('compact-tabs-row');
    compactTabs.innerHTML = Object.entries(tabNames).map(([k, lbl]) =>
      `<button class="chip-tab ${state.activeTab === k ? 'active' : ''}" data-compact-tab="${k}">${lbl.split(' ')[0]}</button>`
    ).join('');
    compactTabs.querySelectorAll('[data-compact-tab]').forEach((b) => {
      b.onclick = () => {
        if (!TutorialGate.isTabAllowed(b.dataset.compactTab)) return tutorialLockNotice();
        state.activeTab = b.dataset.compactTab;
        state.dockExpanded = true;
        updateHud();
      };
    });

    let html = '';
    if (state.activeTab === 'paths') {
      html = CATALOG.PATH_TIERS.map((p) => {
        const locked = park.rating < p.minStars;
        const sel = state.tool.kind === 'path' && state.tool.tier === p.tier;
        return `<button class="build-card ${sel ? 'selected' : ''} ${locked ? 'locked' : ''}" data-act="path" data-tier="${p.tier}">
          <div class="build-card-top"><span class="build-swatch" style="background:${p.top}"></span><span class="build-title">T${p.tier} ${p.name}</span></div>
          <div class="build-sub">Speed +${Math.round((p.speed - 1) * 100)}%</div>
          <div class="build-price ${locked ? 'locked-tag' : ''}">${locked ? `Locked • ${formatBarksRating(p.minStars)}` : `$${p.cost}/tile`}</div>
        </button>`;
      }).join('');
    } else if (state.activeTab === 'fences') {
      const gateStatus = getGatePrerequisite(park);
      html = CATALOG.FENCE_TIERS.map((f) => {
        const locked = park.rating < f.minStars;
        const gateFenceLocked = !gateStatus.unlocked;
        const gateCardLocked = locked || gateFenceLocked;
        const selF = state.tool.kind === 'fence' && state.tool.tier === f.tier && !state.tool.isGate;
        const selG = state.tool.kind === 'fence' && state.tool.tier === f.tier && state.tool.isGate;
        const gateSub = gateFenceLocked ? GATE_LOCKED_MESSAGE : 'Walkable Entry Gate';
        const gatePrice = locked ? `Locked • ${formatBarksRating(f.minStars)}` : gateFenceLocked ? '🔒 Fence Required' : `$${f.gateCost}`;
        return `<button class="build-card ${selF ? 'selected' : ''} ${locked ? 'locked' : ''}" data-act="fence" data-tier="${f.tier}" data-gate="0">
          <div class="build-card-top"><span class="build-swatch" style="background:${f.post}"></span><span class="build-title">${f.name}</span></div>
          <div class="build-sub">Solid Fence Edge</div>
          <div class="build-price ${locked ? 'locked-tag' : ''}">${locked ? `Locked • ${formatBarksRating(f.minStars)}` : `$${f.cost}`}</div>
        </button><button class="build-card ${selG ? 'selected' : ''} ${gateCardLocked ? 'locked' : ''}" data-act="fence" data-tier="${f.tier}" data-gate="1" title="${gateFenceLocked ? GATE_LOCKED_MESSAGE : ''}">
          <div class="build-card-top"><span class="build-swatch" style="background:${gateFenceLocked ? '#64748b' : '#4ade80'}"></span><span class="build-title">${f.name} Gate</span></div>
          <div class="build-sub">${gateSub}</div>
          <div class="build-price ${gateCardLocked ? 'locked-tag' : ''}">${gatePrice}</div>
        </button>`;
      }).join('');
    } else if (state.activeTab === 'attractions' || state.activeTab === 'amenities') {
      html = Object.values(CATALOG.STRUCTURES).filter((d) => d.cat === state.activeTab).map((d) => {
        const locked = park.rating < d.minStars;
        const sel = state.tool.kind === 'structure' && state.tool.type === d.type;
        const badge = d.isPaidRide ? `Ticket $${d.defaultPrice}` : `${d.w}×${d.h}`;
        return `<button class="build-card ${sel ? 'selected' : ''} ${locked ? 'locked' : ''}" data-act="struct" data-type="${d.type}">
          <div class="build-card-top"><span class="build-swatch" style="background:${d.swatch}"></span><span class="build-title">${d.short}</span></div>
          <div class="build-sub">${d.w}×${d.h} • ${d.requiresAttendant ? 'Needs Staff' : 'Free Play'}</div>
          <div class="build-price ${locked ? 'locked-tag' : ''}">${locked ? `Locked • ${formatBarksRating(d.minStars)}` : `$${d.cost} • ${badge}`}</div>
        </button>`;
      }).join('');
    } else if (state.activeTab === 'staff') {
      html = Object.values(CATALOG.STAFF_ROLES).map((r) => `
        <button class="build-card" data-act="hire" data-role="${r.role}">
          <div class="build-card-top"><span class="build-swatch" style="background:${r.color}"></span><span class="build-title">+ ${r.name}</span></div>
          <div class="build-sub">${r.desc}</div>
          <div class="build-price">$${r.hire} • $${r.wage}/day</div>
        </button>`).join('');
    } else if (state.activeTab === 'land') {
      const adjPlots = [];
      for (let px = 0; px < 3; px++) {
        for (let py = 0; py < 3; py++) {
          if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
          if (park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1)) {
            adjPlots.push({ px, py, cost: nextPlotCost(park) });
          }
        }
      }
      html = adjPlots.map((p) => `
        <button class="build-card" data-act="buyPlot" data-px="${p.px}" data-py="${p.py}">
          <div class="build-title">Expand Parcel (${p.px + 1},${p.py + 1})</div>
          <div class="build-sub">+144 buildable tiles</div>
          <div class="build-price">$${p.cost.toLocaleString()}</div>
        </button>`).join('') +
        Object.values(CATALOG.PARKS).map((pk) => {
          const ps = state.parks[pk.id];
          return `<button class="build-card ${state.activeParkId === pk.id ? 'selected' : ''}" data-act="switchPark" data-park="${pk.id}">
            <div class="build-title">${pk.name}</div>
            <div class="build-sub">${ps.unlocked ? `${formatBarksRating(ps.rating)} • Owned` : `Requires ${formatBarksRating(pk.unlockStars)}`}</div>
            <div class="build-price">${ps.unlocked ? 'Switch' : `$${pk.unlockCost.toLocaleString()}`}</div>
          </button>`;
        }).join('');
    } else if (state.activeTab === 'finances') {
      const pendingAppeals = (park.bannedGuests || []).filter((r) => !!r.activeAppeal).length;
      const bannedTotal = (park.bannedGuests || []).length;
      html = `
        <div class="build-card">
          <div class="build-title">Park Gate Fee: $${park.admissionFee}</div>
          <div class="ui-row"><button class="ui-btn" data-act="fee" data-delta="-1">−$1</button><button class="ui-btn" data-act="fee" data-delta="1">+$1</button></div>
        </div>
        <button class="build-card" data-act="openModal" data-modal="prices"><div class="build-title">🏷 Park Prices</div><div class="build-sub">Admission, rides &amp; shops</div><div class="build-price">Adjust</div></button>
        <button class="build-card" data-act="openModal" data-modal="ledger"><div class="build-title">Finance Ledger</div><div class="build-sub">Fines today: +$${park.todayIncome.fines || 0}</div><div class="build-price">Open</div></button>
        <button class="build-card" data-act="openModal" data-modal="banned"><div class="build-title">Banned &amp; Appeals</div><div class="build-sub">${pendingAppeals > 0 ? `${pendingAppeals} pending appeal(s)!` : `${bannedTotal} banned guests`}</div><div class="build-price">${pendingAppeals > 0 ? 'Review' : 'Open'}</div></button>
        <button class="build-card" data-act="openModal" data-modal="analytics"><div class="build-title">30-Day Analytics</div><div class="build-sub">Growth &amp; profit trend</div><div class="build-price">View</div></button>`;
    }

    strip.innerHTML = html;
    strip.querySelectorAll('[data-act]').forEach((btn) => {
      btn.onclick = () => {
        const act = btn.dataset.act;
        if (act === 'fence' && btn.dataset.gate === '1') {
          const gateStatus = getGatePrerequisite(park);
          if (!gateStatus.unlocked) {
            triggerHaptic('warning');
            return showToast(gateStatus.feedbackMessage || GATE_LOCKED_MESSAGE);
          }
        }
        if (!TutorialGate.isDockActionAllowed(act, btn.dataset)) {
          return tutorialLockNotice();
        }
        if (act === 'path') {
          const t = Number(btn.dataset.tier);
          if (park.rating < CATALOG.PATH_TIERS[t - 1].minStars) return showToast('Locked — grow your Barks rating!');
          setTool({ kind: 'path', tier: t });
        } else if (act === 'fence') {
          const t = Number(btn.dataset.tier);
          if (park.rating < CATALOG.FENCE_TIERS[t - 1].minStars) return showToast('Locked — grow your Barks rating!');
          setTool({ kind: 'fence', tier: t, isGate: btn.dataset.gate === '1' });
        } else if (act === 'struct') {
          const type = btn.dataset.type;
          if (park.rating < CATALOG.STRUCTURES[type].minStars) return showToast('Locked — grow your Barks rating!');
          setTool({ kind: 'structure', type });
        } else if (act === 'hire') {
          hireStaff(btn.dataset.role);
        } else if (act === 'buyPlot') {
          buyPlot(Number(btn.dataset.px), Number(btn.dataset.py));
        } else if (act === 'switchPark') {
          selectOrUnlockPark(btn.dataset.park);
        } else if (act === 'fee') {
          park.admissionFee = Math.max(ENFORCEMENT.MIN_ADMISSION_FEE, Math.min(ENFORCEMENT.MAX_ADMISSION_FEE, park.admissionFee + Number(btn.dataset.delta)));
          updateHud();
        } else if (act === 'openModal') {
          openModal(btn.dataset.modal);
        }
      };
    });
  }

  function requestHireStaff(role, returnModal = null) {
    const def = CATALOG.STAFF_ROLES[role];
    if (!def) return false;
    if (!TutorialGate.isModalAllowed('hireConfirm')) {
      tutorialLockNotice();
      return false;
    }
    const names = CATALOG.STAFF_NAMES;
    const chosenName = names[Math.floor(Math.random() * names.length)];
    const candidateId = uid('emp');
    const personality = StaffSystem
      ? StaffSystem.assignPersonality(`${candidateId}_${chosenName}_${Math.random()}`)
      : 'CHEERFUL';
    pendingHireCandidate = {
      token: uid('hire_tok'),
      id: candidateId,
      name: chosenName,
      role,
      personality,
      hireCost: def.hire,
      dailyWage: def.wage,
      skinToneIndex: Math.floor(Math.random() * 8),
      hairStyleIndex: Math.floor(Math.random() * 5),
      returnModal
    };
    hireConfirmInFlight = false;
    PauseManager.enterDecisionPause();
    updateHud();
    openModal('hireConfirm');
    return true;
  }

  function cancelPendingHire() {
    const returnModal = pendingHireCandidate ? pendingHireCandidate.returnModal : null;
    pendingHireCandidate = null;
    hireConfirmInFlight = false;
    resumeFromDecisionModal();
    if (returnModal && TutorialGate.isModalAllowed(returnModal)) {
      openModal(returnModal);
      updateHud();
    } else {
      closeModal();
    }
  }

  function confirmPendingHire(token) {
    if (hireConfirmInFlight) return false;
    const cand = pendingHireCandidate;
    if (!cand || cand.token !== token) return false;
    const def = CATALOG.STAFF_ROLES[cand.role];
    if (!def) {
      pendingHireCandidate = null;
      resumeFromDecisionModal();
      return false;
    }
    if (state.cash < cand.hireCost) {
      triggerHaptic('warning');
      showToast(`Insufficient funds — need $${cand.hireCost} to hire ${def.name} (you have $${state.cash}).`);
      if (state.activeModal === 'hireConfirm') openModal('hireConfirm');
      return false;
    }
    hireConfirmInFlight = true;
    const park = activePark();
    const returnModal = cand.returnModal;
    pendingHireCandidate = null;

    state.cash -= cand.hireCost;
    park.todayExpense.builds += cand.hireCost;
    park.staff.push({
      id: cand.id || uid('emp'),
      name: cand.name,
      role: cand.role,
      level: 1,
      duty: cand.role === 'SCOOPER' ? 'CLEANING' : 'FLOATING',
      morale: 84,
      personality: cand.personality || (StaffSystem ? StaffSystem.assignPersonality(cand.id) : 'CHEERFUL'),
      hiredDay: state.dayNumber,
      hiredDayUncertain: false,
      lastFeedbackDay: 0,
      lowMoraleDays: 0,
      criticalMoraleDays: 0,
      lastPayRequestDay: 0,
      payRequestDeclines: 0,
      resignationWarningDay: 0,
      pendingPayRequest: null,
      recentDialogueIds: [],
      lastMoraleFactors: [],
      moraleHistory: [],
      fx: ParkNav.entranceFootprint(park.entranceTile).centerX,
      fy: ParkNav.entranceFootprint(park.entranceTile).centerY,
      path: [],
      animPhase: 0,
      assignedStructureId: null,
      skinToneIndex: cand.skinToneIndex,
      hairStyleIndex: cand.hairStyleIndex,
      xp: 0,
      jobsToday: 0,
      totalJobs: 0,
      lastLevelUpDay: null
    });
    assignAttendants(park);
    triggerHaptic('medium');
    resumeFromDecisionModal();
    saveState(true);
    hireConfirmInFlight = false;

    if (state.tutorialStep === 8) {
      const hasAtt = park.staff.some((e) => e.role === 'ATTENDANT');
      const hasCare = park.staff.some((e) => e.role === 'SCOOPER' || e.role === 'CLEANER');
      closeModal();
      if (hasAtt && hasCare) {
        completeTutorialStep(8);
        return true;
      }
      showToast(`Hired ${cand.name} (${def.name})! ${!hasAtt ? 'Now hire a Ride & Stall Attendant.' : 'Now hire a Scoop Crew or Park Ranger.'}`);
      updateHud();
      return true;
    }

    showToast(`Hired ${cand.name} as ${def.name}!`);
    if (returnModal === 'staffRoster') {
      openModal('staffRoster');
    } else {
      closeModal();
    }
    updateHud();
    return true;
  }

  function hireStaff(role) {
    return requestHireStaff(role, state.activeModal === 'staffRoster' ? 'staffRoster' : null);
  }

  function openPayRequestModal(staffId) {
    if (!TutorialGate.isModalAllowed('staffPayRequest')) {
      tutorialLockNotice();
      return false;
    }
    const park = activePark();
    const st = (park.staff || []).find((e) => e.id === staffId && e.pendingPayRequest);
    if (!st) {
      showToast('This pay request is no longer active.');
      return false;
    }
    pendingPayRequestStaffId = staffId;
    PauseManager.enterDecisionPause();
    updateHud();
    openModal('staffPayRequest');
    return true;
  }

  function checkAutoSatisfyPayRequest(park, st) {
    if (!st || !st.pendingPayRequest) return;
    if (staffEffectiveWage(st) >= st.pendingPayRequest.requestedWage && StaffSystem) {
      StaffSystem.resolvePayRequest(park, st.id, true, state.dayNumber, {
        catalog: CATALOG,
        helpers: { staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage },
        uid
      });
      showToast(`${st.name}'s pay request was satisfied!`);
    }
  }

  function buyPlot(px, py) {
    const park = activePark();
    if (!Number.isInteger(px) || !Number.isInteger(py) || px < 0 || px > 2 || py < 0 || py > 2) {
      return showToast('Invalid parcel coordinates.');
    }
    if (park.ownedPlots.some((p) => p.px === px && p.py === py)) {
      return showToast('Parcel already owned!');
    }
    const isAdjacent = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
    if (!isAdjacent) {
      return showToast('New parcel must border an owned parcel!');
    }
    const cost = nextPlotCost(park);
    if (state.cash < cost) return showToast(`Need $${cost.toLocaleString()}!`);
    state.cash -= cost;
    park.todayExpense.builds += cost;
    park.ownedPlots.push({ px, py });
    rebuildNav();
    if (state.tutorialStep === 11) {
      completeTutorialStep(11);
      return;
    }
    showToast('Unlocked new 12×12 Park Parcel!');
    updateHud();
    saveState(true);
  }

  function selectOrUnlockPark(parkId) {
    const target = state.parks[parkId];
    const spec = CATALOG.PARKS[parkId];
    const currentPark = activePark();
    let unlockedNow = false;
    if (!target.unlocked) {
      if (currentPark.rating < spec.unlockStars) return showToast(`Requires ${formatBarksRating(spec.unlockStars)} rating!`);
      if (state.cash < spec.unlockCost) return showToast(`Need $${spec.unlockCost.toLocaleString()}!`);
      state.cash -= spec.unlockCost;
      currentPark.todayExpense.builds = (currentPark.todayExpense.builds || 0) + spec.unlockCost;
      target.unlocked = true;
      unlockedNow = true;
    }
    if (state.tool && state.tool.kind === 'rotate') {
      rotationController.cancel();
    }
    if (state.tool && state.tool.kind !== 'inspect') {
      setTool({ kind: 'inspect' });
    }
    state.activeParkId = parkId;
    state.inspector = null;
    rebuildNav();
    showToast(unlockedNow ? `Unlocked & switched to ${spec.name}!` : `Switched to ${spec.name}`);
    updateHud();
    renderInspector();
    saveState(true);
  }

  function renderInspector() {
    const card = document.getElementById('inspector-card');
    const title = document.getElementById('insp-title');
    const sub = document.getElementById('insp-subtitle');
    const body = document.getElementById('insp-body');
    const park = activePark();
    const sel = state.inspector;
    if (!sel) { card.classList.add('hidden'); return; }
    if (Barkedore && typeof Barkedore.closeAssistant === 'function') {
      Barkedore.closeAssistant();
    }
    if (state.cameraControlsExpanded) {
      state.cameraControlsExpanded = false;
      const compassCluster = document.getElementById('compass-cluster');
      const compassExpandBtn = document.getElementById('compass-expand-btn');
      if (compassCluster && compassCluster.classList) compassCluster.classList.remove('is-expanded');
      if (compassExpandBtn && compassExpandBtn.setAttribute) compassExpandBtn.setAttribute('aria-expanded', 'false');
    }
    card.classList.remove('hidden');

    if (sel.kind === 'entrance') {
      const admEval = evaluateAdmissionFeedback(park);
      const entFp = ParkNav.entranceFootprint(park.entranceTile);
      const facingNames = ['South', 'West', 'North', 'East'];
      title.textContent = 'Park Entrance Gate';
      sub.textContent = entFp.width === 2
        ? `${facingNames[entFp.rotation]} Boundary (${entFp.tiles[0].x},${entFp.tiles[0].y} – ${entFp.tiles[1].x},${entFp.tiles[1].y})`
        : `Outer Edge (${entFp.x}, ${entFp.y})`;
      body.innerHTML = `
        <div class="ui-card">
          <div class="ui-row"><strong>Admission Fee</strong><span class="pill-badge ${escapeHtml(admEval.badgeCls)}">$${Number(park.admissionFee) || 0} • ${escapeHtml(admEval.badge)}</span></div>
          <div style="font-size:11px;color:#a7c4b5">${escapeHtml(admEval.reason)}</div>
          <div class="ui-row">
            <button class="ui-btn" id="insp-fee-down">−$1</button>
            <button class="ui-btn" id="insp-fee-up">+$1</button>
            <button class="ui-btn primary" id="insp-open-prices">🏷 Park Prices</button>
            <button class="ui-btn gold" id="insp-move-gate">✥ Move Gate</button>
          </div>
        </div>`;
      document.getElementById('insp-fee-down').onclick = () => { park.admissionFee = Math.max(ENFORCEMENT.MIN_ADMISSION_FEE, park.admissionFee - 1); updateHud(); renderInspector(); };
      document.getElementById('insp-fee-up').onclick = () => { park.admissionFee = Math.min(ENFORCEMENT.MAX_ADMISSION_FEE, park.admissionFee + 1); updateHud(); renderInspector(); };
      document.getElementById('insp-open-prices').onclick = () => openModal('prices');
      document.getElementById('insp-move-gate').onclick = () => { state.inspector = null; renderInspector(); setTool({ kind: 'relocate', movingGate: true, structureId: null }); };
      return;
    }

    if (sel.kind === 'structure') {
      const s = park.structures.find((x) => x.id === sel.id);
      if (!s) { state.inspector = null; card.classList.add('hidden'); return; }
      const def = CATALOG.STRUCTURES[s.type];
      const blocked = park.blockedStructureIds.includes(s.id);
      const upgCost = structureUpgradeCost(s.type, s.tier);
      const repCost = emergencyRepairCost(s);
      const refund = structureSellRefund(s.type, s.tier, s.waitingTier || 1);
      const priceEval = evaluateStructurePriceValue(park, s);
      const waStats = evaluateWaitingArea(park, s);
      const comfortInfo = waStats ? getEffectiveQueueComfort(waStats, park.weather || 'SUNNY', s.type) : null;
      const queuedVisitors = park.visitors.filter((v) => v.activity === 'QUEUING' && v.queueStructureId === s.id);
      const queuedCount = queuedVisitors.length;
      const waitTimes = queuedVisitors.map((v) => Math.max(0, Number(v.queueWaitSec) || 0));
      const avgWaitSec = waitTimes.length > 0 ? (waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length) : 0;
      const maxWaitSecLive = waitTimes.length > 0 ? Math.max(...waitTimes) : 0;
      const abandonsToday = Math.max(0, Math.round(Number(s.queueAbandonmentsToday) || 0));
      const riders = park.visitors.filter((v) => v.activeRideStructureId === s.id);
      const sz = ParkNav.structSize(s, CATALOG);
      const condPct = clampPct(s.condition);
      const comfortPct = waStats ? clampPct(waStats.comfort) : 0;
      const effComfortPct = comfortInfo ? clampPct(comfortInfo.effectiveComfort) : comfortPct;
      const weatherInfo = CATALOG.WEATHER_TYPES.find((x) => x.id === (park.weather || 'SUNNY')) || CATALOG.WEATHER_TYPES[0];
      title.textContent = `${structureTierName(s.type, s.tier)} (T${s.tier})`;
      sub.textContent = `${sz.w}×${sz.h} • Uses: ${s.totalUses || s.usesToday || 0} • Rev: $${s.totalRevenue || s.revToday || 0}`;
      body.innerHTML = `
        ${blocked ? `<div class="ui-card warn"><strong>⚠ Blocked Path!</strong> Guests cannot reach this structure. Add a gate or clear space around it.</div>` : ''}
        ${def.requiresAttendant && !s.assignedAttendantId ? `<div class="ui-card warn"><strong>⚠ Needs Ride Attendant!</strong> Hire an Attendant to open this ride/stand.</div>` : ''}
        <div class="ui-card">
          <div class="ui-row"><span>Condition</span><strong>${Math.round(condPct)}%</strong></div>
          <div class="stat-bar"><div class="stat-bar-fill" style="width:${condPct}%;background:${condPct < 45 ? '#e85d56' : '#4ade80'}"></div></div>
          ${riders.length > 0 ? `<div style="margin-top:4px;color:#f4b942">🐾 Riding now: ${riders.map((r) => escapeHtml(r.dogName)).join(', ')}</div>` : ''}
          ${!waStats ? `<div class="ui-row" style="font-size:11px;color:#cbd5e1;margin-top:5px">
            <span>Queue: <strong>${queuedCount}</strong> • Avg Wait: <strong>${Math.round(avgWaitSec)}s</strong> • Max: <strong>${Math.round(maxWaitSecLive)}s</strong></span>
            <span>Left Today: <strong>${abandonsToday}</strong></span>
          </div>` : ''}
        </div>
        ${waStats ? `<div class="ui-card">
          <div class="ui-row"><span><strong>Waiting Area</strong> • ${escapeHtml(waStats.tierName)}</span><span class="pill-badge sky">T${waStats.waitingTier}/3</span></div>
          <div class="ui-row" style="font-size:11px;color:#cbd5e1;margin-top:3px">
            <span>Queue: <strong>${queuedCount}/${waStats.queueCapacity}</strong></span>
            <span>Comfort: <strong>${Math.round(effComfortPct)}%${comfortInfo && comfortInfo.weatherModifier < 0 ? ` (${weatherInfo.ico} ${comfortInfo.weatherModifier})` : ` (${escapeHtml(waStats.comfortLabel)})`}</strong></span>
            ${waStats.appealBonusPct > 0 ? `<span class="pill-badge green">+${waStats.appealBonusPct}% Appeal</span>` : ''}
          </div>
          <div class="ui-row" style="font-size:11px;color:#cbd5e1;margin-top:3px" id="insp-queue-stats">
            <span>Avg Wait: <strong>${Math.round(avgWaitSec)}s</strong> • Max Wait: <strong>${Math.round(maxWaitSecLive)}s</strong></span>
            <span>Left Queue Today: <strong>${abandonsToday}</strong></span>
          </div>
          <div class="stat-bar" style="margin-top:4px"><div class="stat-bar-fill" style="width:${effComfortPct}%;background:${effComfortPct >= 80 ? '#38bdf8' : effComfortPct >= 60 ? '#4ade80' : '#f4b942'}"></div></div>
          ${waStats.linkedPerks.length > 0
            ? `<div style="font-size:10.5px;color:#86efac;margin-top:5px">${waStats.linkedPerks.map(escapeHtml).join(' • ')}</div>`
            : `<div style="font-size:10.5px;color:#a7c4b5;margin-top:5px">Tip: Place a Bench, Water Bowl, Waste Bin, or Paved Path beside the waiting strip to expand comfort &amp; capacity.</div>`}
          <div class="ui-row" style="margin-top:6px">
            ${waStats.waitingTier < 3
              ? `<button class="ui-btn primary" id="insp-wa-upg">⛱ Upgrade Waiting Area ($${waStats.nextUpgradeCost})</button>`
              : '<span class="pill-badge gold">MAX WAITING TIER</span>'}
          </div>
        </div>` : ''}
        ${priceEval ? `<div class="ui-card">
          <div class="ui-row"><span>Ticket / Stall Price</span><span class="pill-badge ${escapeHtml(priceEval.badgeCls)}">$${s.price} • ${escapeHtml(priceEval.badge)}</span></div>
          <div style="font-size:11px;color:#a7c4b5">${escapeHtml(priceEval.reason)}</div>
          <div class="ui-row">
            <button class="ui-btn" id="insp-pr-dn">−$1</button>
            <button class="ui-btn" id="insp-pr-up">+$1</button>
            <button class="ui-btn primary" id="insp-pr-all">🏷 All Prices</button>
          </div>
        </div>` : ''}
        <div class="ui-row">
          ${s.condition < 95 ? `<button class="ui-btn primary" id="insp-repair">🔧 Repair ($${repCost})</button>` : ''}
          ${s.tier < 5 ? `<button class="ui-btn gold" id="insp-upg">⬆ Upgrade ($${upgCost})</button>` : '<span class="pill-badge gold">MAX TIER</span>'}
          <button class="ui-btn gold" id="insp-rotate">⟳ Rotate</button>
          <button class="ui-btn" id="insp-move">✥ Move</button>
          <button class="ui-btn coral" id="insp-sell">Sell (+$${refund})</button>
        </div>`;
      if (document.getElementById('insp-wa-upg')) {
        document.getElementById('insp-wa-upg').onclick = () => {
          if (!TutorialGate.isInspectorActionAllowed('upgrade')) return tutorialLockNotice();
          const res = upgradeWaitingArea(park, s.id);
          if (!res.ok && res.reason === 'refurbishing') {
            triggerHaptic('warning');
            showToast('Cannot upgrade waiting area while this structure is being refurbished.');
          } else if (!res.ok && res.reason === 'insufficient_funds') {
            showToast(`Need $${res.cost} to upgrade Waiting Area!`);
          } else if (res.ok) {
            showToast(`Upgraded waiting area to ${waitingAreaTierName(res.waitingTier)}!`);
          }
        };
      }
      if (document.getElementById('insp-pr-dn')) {
        const pol = effectivePricePolicy(park, s.type);
        document.getElementById('insp-pr-dn').onclick = () => {
          if (!TutorialGate.isInspectorActionAllowed('price')) return tutorialLockNotice();
          setTypeReferencePrice(park, s.type, pol.referencePrice - 1); updateHud(); renderInspector();
        };
        document.getElementById('insp-pr-up').onclick = () => {
          if (!TutorialGate.isInspectorActionAllowed('price')) return tutorialLockNotice();
          setTypeReferencePrice(park, s.type, pol.referencePrice + 1); updateHud(); renderInspector();
        };
        document.getElementById('insp-pr-all').onclick = () => {
          if (!TutorialGate.isModalAllowed('prices')) return tutorialLockNotice();
          openModal('prices');
        };
      }
      if (document.getElementById('insp-repair')) {
        document.getElementById('insp-repair').onclick = () => {
          if (!TutorialGate.isInspectorActionAllowed('repair')) return tutorialLockNotice();
          const live = park.structures.find((x) => x.id === s.id);
          if (!live || (!live.isBroken && live.condition >= 95)) return;
          if (isStructureRefurbishing(live)) {
            triggerHaptic('warning');
            return showToast('Cannot repair a structure while it is being refurbished.');
          }
          const liveRepCost = emergencyRepairCost(live);
          if (state.cash < liveRepCost) return showToast(`Need $${liveRepCost}!`);
          state.cash -= liveRepCost;
          park.todayExpense.builds = (park.todayExpense.builds || 0) + liveRepCost;
          live.condition = 100;
          live.isBroken = false;
          triggerHaptic('light');
          if (state.tutorialStep === 10) {
            completeTutorialStep(10);
            return;
          }
          updateHud(); renderInspector(); saveState(true);
        };
      }
      if (document.getElementById('insp-upg')) {
        document.getElementById('insp-upg').onclick = () => {
          if (!TutorialGate.isInspectorActionAllowed('upgrade')) return tutorialLockNotice();
          const live = park.structures.find((x) => x.id === s.id);
          if (!live || live.tier >= 5) return;
          if (isStructureRefurbishing(live)) {
            triggerHaptic('warning');
            return showToast('Cannot upgrade a structure while it is being refurbished.');
          }
          const liveUpgCost = structureUpgradeCost(live.type, live.tier);
          if (state.cash < liveUpgCost) return showToast(`Need $${liveUpgCost}!`);
          state.cash -= liveUpgCost;
          park.todayExpense.builds = (park.todayExpense.builds || 0) + liveUpgCost;
          live.tier++; live.condition = 100; live.isBroken = false;
          onStructureAddedOrUpgraded(park, live.type, live.tier);
          triggerHaptic('medium');
          updateHud(); renderInspector(); saveState(true);
        };
      }
      document.getElementById('insp-rotate').onclick = () => {
        enterRotateMode(s.id, 'inspect');
      };
      document.getElementById('insp-move').onclick = () => {
        if (!TutorialGate.isInspectorActionAllowed('move')) return tutorialLockNotice();
        const live = park.structures.find((x) => x.id === s.id);
        if (!live) return;
        if (isStructureRefurbishing(live)) {
          triggerHaptic('warning');
          return showToast('Cannot move a structure while it is being refurbished.');
        }
        state.inspector = null; renderInspector();
        state.itemRotation = RotationController.normalizeRotation(live.rotation);
        setTool({ kind: 'relocate', movingGate: false, structureId: live.id });
        state.ghost = { tile: { x: live.x, y: live.y }, edge: null, valid: true };
        updateHud();
      };
      document.getElementById('insp-sell').onclick = () => {
        if (!TutorialGate.isInspectorActionAllowed('sell')) return tutorialLockNotice();
        const live = park.structures.find((x) => x.id === s.id);
        if (!live) return;
        if (isStructureRefurbishing(live)) {
          triggerHaptic('warning');
          return showToast('Cannot sell a structure while it is being refurbished.');
        }
        const liveRefund = structureSellRefund(live.type, live.tier, live.waitingTier || 1);
        if (!removeStructureAndCleanup(park, live.id)) {
          triggerHaptic('warning');
          return showToast('Cannot sell a structure while it is being refurbished.');
        }
        state.cash += liveRefund;
        park.todayRefunds = (park.todayRefunds || 0) + liveRefund;
        state.inspector = null; updateHud(); renderInspector(); saveState(true);
      };
      return;
    }

    if (sel.kind === 'visitor') {
      const v = park.visitors.find((x) => x.id === sel.id);
      if (!v) { state.inspector = null; card.classList.add('hidden'); return; }
      const prof = (park.guestProfiles || []).find((gp) => gp.profileId === v.profileId);
      const strikes = prof ? recentFinesCount(prof, state.dayNumber) : (v.weeklyFineCount || 0);
      const strikeBadgeCls = strikes >= 3 ? 'coral' : strikes > 0 ? 'gold' : 'green';
      const strikeLabel = strikes === 0 ? '0/4 • Clean' : strikes >= 3 ? `${strikes}/4 • 1 more = Ban!` : `${strikes}/4 fines`;
      const hasDoubleEntry = !!(v.permanentDoubleEntry || (prof && prof.permanentDoubleEntry));
      const funPct = clampPct(v.fun);
      const happyPct = clampPct(typeof v.happiness === 'number' && Number.isFinite(v.happiness) ? v.happiness : 75);
      const hydPct = clampPct(100 - (Number(v.thirst) || 0));
      const waitSec = v.activity === 'QUEUING' ? Math.max(0, Math.round(Number(v.queueWaitSec) || 0)) : 0;
      const queuedStruct = v.activity === 'QUEUING' && v.queueStructureId
        ? park.structures.find((x) => x.id === v.queueStructureId)
        : null;
      const queuedName = queuedStruct && CATALOG.STRUCTURES[queuedStruct.type]
        ? CATALOG.STRUCTURES[queuedStruct.type].short
        : null;
      const abandonCount = Math.max(0, Math.round(Number(v.queueAbandonCount) || 0));
      title.textContent = `${v.dogName} (${v.breed})`;
      sub.textContent = `Owner: ${v.ownerName} • ${v.dogSize} Dog`;
      body.innerHTML = `
        <div class="ui-card">
          <div class="ui-row"><span>Activity</span><span class="pill-badge sky">${escapeHtml(v.activity)}</span></div>
          ${v.activity === 'QUEUING' ? `<div class="ui-row" id="insp-visitor-queue-wait"><span>Queue Wait${queuedName ? ` (${escapeHtml(queuedName)})` : ''}</span><strong>${waitSec}s</strong></div>` : ''}
          ${abandonCount > 0 ? `<div class="ui-row"><span>Queues Left</span><span class="pill-badge gold">${abandonCount}</span></div>` : ''}
          ${hasDoubleEntry ? `<div class="ui-row"><span>Entry Status</span><span class="pill-badge gold">2× Entry Penalty ($${park.admissionFee * 2}/visit)</span></div>` : ''}
          <div class="ui-row"><span>Litter Fines (7d)</span><span class="pill-badge ${strikeBadgeCls}">${escapeHtml(strikeLabel)}</span></div>
          <div class="ui-row"><span>Happiness</span><strong>${Math.round(happyPct)}%</strong></div>
          <div class="stat-bar"><div class="stat-bar-fill" style="width:${happyPct}%;background:${happyPct < 40 ? '#e85d56' : happyPct >= 68 ? '#4ade80' : '#f4b942'}"></div></div>
          <div class="ui-row"><span>Fun</span><strong>${Math.round(funPct)}%</strong></div>
          <div class="stat-bar"><div class="stat-bar-fill" style="width:${funPct}%"></div></div>
          <div class="ui-row"><span>Hydration</span><strong>${Math.round(hydPct)}%</strong></div>
          <div class="stat-bar"><div class="stat-bar-fill" style="width:${hydPct}%;background:#38bdf8"></div></div>
        </div>
        <button class="ui-btn gold" id="insp-snap-dog">📷 Snap BarkCam Photo</button>`;
      document.getElementById('insp-snap-dog').onclick = () => { state.inspector = null; renderInspector(); enterPhotoMode(); };
      return;
    }

    const getFreshStaffFactors = (st, paySummary) => {
      const raw = Array.isArray(st && st.lastMoraleFactors) ? st.lastMoraleFactors : [];
      return raw.filter((label) => {
        if (typeof label !== 'string' || !label.trim()) return false;
        const lower = label.toLowerCase();
        const isPayFactor = lower.includes('underpaid') || lower.includes('below market pay') || lower.includes('without competitive pay');
        if (isPayFactor && paySummary && paySummary.ratio >= 0.95) return false;
        return true;
      });
    };

    const renderStaffTenureHtml = (tenure, attr) => {
      if (!tenure) return '';
      const extraNext = !tenure.uncertain && tenure.highestMilestone !== null && tenure.nextMilestone !== null
        ? `<span style="font-size:10.5px;opacity:0.85">${escapeHtml(tenure.nextLabel)}</span>`
        : '';
      return `<div class="staff-tenure-row" ${attr} data-tenure-uncertain="${tenure.uncertain ? 'true' : 'false'}">
        <span>Tenure: <strong>${escapeHtml(tenure.durationLabel)}</strong>${extraNext ? ` • ${extraNext}` : ''}</span>
        <span class="pill-badge ${escapeHtml(tenure.milestoneCls)}">${escapeHtml(tenure.milestoneBadge)}</span>
      </div>`;
    };

    const renderStaffResignationHtml = (guidance, attr) => {
      if (!guidance || !guidance.active) return '';
      return `<div class="staff-alert-box ${escapeHtml(guidance.cls)}" ${attr} data-resignation-state="${escapeHtml(guidance.state)}">
        <div><strong>${escapeHtml(guidance.title)}</strong></div>
        ${guidance.drivers.length > 0 ? `<div class="staff-warning-detail"><strong>Top Drivers:</strong> ${guidance.drivers.map(escapeHtml).join(' • ')}</div>` : ''}
        ${guidance.actions.length > 0 ? `<div class="staff-warning-detail"><strong>Next Step:</strong> ${guidance.actions.map(escapeHtml).join(' • ')}</div>` : ''}
        ${guidance.recoveryNote ? `<div class="staff-warning-detail">${escapeHtml(guidance.recoveryNote)}</div>` : ''}
      </div>`;
    };

    if (sel.kind === 'staff') {
      const st = park.staff.find((x) => x.id === sel.id);
      if (!st) { state.inspector = null; card.classList.add('hidden'); return; }
      const def = CATALOG.STAFF_ROLES[st.role];
      const trainCost = staffUpgradeCost(st.role, st.level);
      const pay = evaluateStaffPay(st);
      const morale = Math.round(clampPct(st.morale ?? 76));
      const mState = StaffSystem ? StaffSystem.getMoraleState(morale) : { label: morale >= 60 ? 'Satisfied' : 'Unhappy', cls: morale >= 60 ? 'green' : 'gold' };
      const trait = StaffSystem ? StaffSystem.getPersonality(st) : { label: 'Cheerful', color: '#4ade80' };
      const speedPct = Math.round((staffEfficiencyMultiplier(st) - 1) * 100);
      const vm = getStaffProgressViewModel(st);
      const { xpInfo, jobsToday, totalJobs } = vm;
      const staffHelpers = { staffUpgradeCost, staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage };
      const trainPreview = StaffSystem && typeof StaffSystem.buildTrainingPreview === 'function'
        ? StaffSystem.buildTrainingPreview(st, staffHelpers)
        : null;
      const moraleTrend = StaffSystem && typeof StaffSystem.getMoraleTrend === 'function'
        ? StaffSystem.getMoraleTrend(st)
        : null;
      const tenureInfo = StaffSystem && typeof StaffSystem.getTenureInfo === 'function'
        ? StaffSystem.getTenureInfo(st, state.dayNumber)
        : null;
      const paySummary = StaffSystem && typeof StaffSystem.getPaySatisfactionSummary === 'function'
        ? StaffSystem.getPaySatisfactionSummary(st, staffHelpers)
        : null;
      const resignationGuidance = StaffSystem && typeof StaffSystem.getResignationGuidance === 'function'
        ? StaffSystem.getResignationGuidance(st, state.dayNumber, staffHelpers)
        : null;
      const freshFactors = getFreshStaffFactors(st, paySummary);
      title.textContent = `${st.name} • Lvl ${st.level}`;
      sub.textContent = `${def.name} • ${trait.label} • ${tenureInfo ? tenureInfo.durationLabel : `${Math.max(0, state.dayNumber - (st.hiredDay || 1))} completed days`}`;
      body.innerHTML = `
        ${renderStaffResignationHtml(resignationGuidance, 'id="insp-resignation-banner"')}
        ${st.pendingPayRequest ? `<div class="staff-alert-box payreq" id="insp-payreq-box">
          <div><strong>💼 Pay Raise Requested:</strong> $${pay.paid} → $${Number(st.pendingPayRequest.requestedWage) || 0}/day (+${Number(st.pendingPayRequest.pctIncrease) || 0}% • Market $${pay.fair}/day)</div>
          <button type="button" class="ui-btn gold" id="insp-review-payreq">Review Pay Request</button>
        </div>` : ''}
        <div class="ui-card">
          <div class="ui-row"><span>Morale</span><span class="pill-badge ${escapeHtml(mState.cls)}">${morale}% • ${escapeHtml(mState.label)}</span></div>
          ${renderSharedMoraleBarHtml(morale, mState, st.name)}
          ${renderSharedMoraleTrendHtml(moraleTrend, 'id="insp-morale-trend"')}
          ${renderStaffTenureHtml(tenureInfo, 'id="insp-tenure"')}
          <div class="ui-row staff-insp-xp-head" style="margin-top:6px">
            <span id="insp-xp-heading">${escapeHtml(vm.xpTitleText)}</span>
            <span class="pill-badge ${xpInfo.isMaxLevel ? 'gold' : 'sky'}" id="insp-xp-label">${escapeHtml(vm.xpBadgeText)}</span>
          </div>
          <div class="xp-bar-wrap" id="insp-xp-bar-wrap" role="progressbar" aria-label="${escapeHtml(vm.xpAriaLabel)}" aria-valuemin="0" aria-valuemax="${vm.xpAriaMax}" aria-valuenow="${xpInfo.xp}" aria-valuetext="${escapeHtml(vm.xpAriaValueText)}"><div class="xp-bar-fill ${xpInfo.isMaxLevel ? 'max' : ''}" id="insp-xp-bar" style="width:${xpInfo.pct}%"></div></div>
          <div class="ui-row staff-insp-jobs-row" style="margin-top:6px">
            <span>Jobs Today: <strong id="insp-jobs-today">${jobsToday}</strong></span>
            <span>Lifetime Jobs: <strong id="insp-total-jobs">${totalJobs}</strong></span>
          </div>
          <div class="ui-row" style="margin-top:6px"><span>Daily Wage</span><span class="pill-badge ${escapeHtml(pay.cls)}">$${pay.paid}/day • ${escapeHtml(paySummary ? paySummary.shortLabel : pay.label)}</span></div>
          <div class="ui-row staff-insp-wage-controls">
            <button class="ui-btn" id="insp-wage-dn">−$2</button>
            <button class="ui-btn" id="insp-wage-up">+$2</button>
            <span class="pill-badge sky">Speed ${speedPct >= 0 ? '+' : ''}${speedPct}%</span>
          </div>
          ${renderSharedPayClarityHtml(paySummary, 'id="insp-pay-clarity"')}
          ${(!resignationGuidance || !resignationGuidance.active) && freshFactors.length > 0 ? `<div class="staff-factors-list">• ${freshFactors.map(escapeHtml).join(' • ')}</div>` : ''}
        </div>
        ${st.role === 'CLEANER' ? `<div class="ui-card"><strong>Ranger Duty</strong>
          <div class="ui-row">
            <button class="ui-btn ${st.duty === 'FLOATING' ? 'primary' : ''}" data-duty="FLOATING">Floating</button>
            <button class="ui-btn ${st.duty === 'REPAIRS' ? 'gold' : ''}" data-duty="REPAIRS">Repairs</button>
            <button class="ui-btn ${st.duty === 'CLEANING' ? 'primary' : ''}" data-duty="CLEANING">Cleaning</button>
          </div></div>` : ''}
        ${renderSharedTrainingPreviewHtml(trainPreview, 'id="insp-train-preview"', false)}
        <div class="ui-row staff-insp-actions">
          ${st.level < 5 ? `<button class="ui-btn gold" id="insp-train">⬆ Train ($${trainCost})</button>` : '<span class="pill-badge gold" id="insp-max-level">★ MAX LEVEL</span>'}
          <button class="ui-btn coral" id="insp-fire">Dismiss</button>
        </div>`;
      if (document.getElementById('insp-review-payreq')) {
        document.getElementById('insp-review-payreq').onclick = () => openPayRequestModal(st.id);
      }
      document.getElementById('insp-wage-dn').onclick = () => {
        st.customWage = Math.max(staffMinWage(st), pay.paid - 2);
        saveState(true);
        updateHud();
        renderInspector();
      };
      document.getElementById('insp-wage-up').onclick = () => {
        st.customWage = Math.min(staffMaxWage(st), pay.paid + 2);
        checkAutoSatisfyPayRequest(park, st);
        saveState(true);
        updateHud();
        renderInspector();
      };
      body.querySelectorAll('[data-duty]').forEach((b) => {
        b.onclick = () => { st.duty = b.dataset.duty; saveState(true); renderInspector(); };
      });
      if (document.getElementById('insp-train')) {
        document.getElementById('insp-train').onclick = () => {
          if (state.cash < trainCost) return showToast(`Need $${trainCost}!`);
          state.cash -= trainCost;
          park.todayExpense.builds = (park.todayExpense.builds || 0) + trainCost;
          st.level = Math.min(5, (st.level || 1) + 1);
          triggerHaptic('medium');
          saveState(true);
          updateHud();
          renderInspector();
        };
      }
      document.getElementById('insp-fire').onclick = () => {
        park.staff = park.staff.filter((x) => x.id !== st.id);
        clearRosterInteractionState(st.id);
        if (pendingPayRequestStaffId === st.id) pendingPayRequestStaffId = null;
        assignAttendants(park); state.inspector = null; saveState(true); updateHud(); renderInspector();
      };
      return;
    }

    if (sel.kind === 'paddock') {
      const p = (park.paddocks || []).find((x) => x.id === sel.id);
      if (!p) { state.inspector = null; card.classList.add('hidden'); return; }
      title.textContent = 'Enclosed Dog Paddock';
      sub.textContent = `${p.tiles.length} tiles • ${p.gateEdges.length} gate(s)`;
      body.innerHTML = `
        <div class="ui-card"><strong>Size Rule</strong>
          <div class="ui-row">
            <button class="ui-btn ${p.rule === 'ALL_DOGS' ? 'primary' : ''}" data-rule="ALL_DOGS">All Dogs</button>
            <button class="ui-btn ${p.rule === 'SMALL_ONLY' ? 'primary' : ''}" data-rule="SMALL_ONLY">Small Only</button>
            <button class="ui-btn ${p.rule === 'LARGE_ONLY' ? 'gold' : ''}" data-rule="LARGE_ONLY">Large Only</button>
          </div>
        </div>`;
      body.querySelectorAll('[data-rule]').forEach((b) => {
        b.onclick = () => { p.rule = b.dataset.rule; renderInspector(); };
      });
    }
  }

  // ---------- MODALS (Material-3 Forest-Glass) ----------
  function openModal(kind) {
    if (!TutorialGate.isModalAllowed(kind)) {
      tutorialLockNotice();
      return;
    }
    if (Barkedore) Barkedore.closeAssistant();
    const prevModal = state.activeModal;
    if (prevModal === 'staffRoster' || kind === 'staffRoster') {
      clearRosterInteractionState();
    }
    if (prevModal && prevModal !== kind) {
      if (prevModal === 'importConfirm') {
        pendingImportCandidate = null;
      }
      if (prevModal === 'hireConfirm') {
        pendingHireCandidate = null;
        hireConfirmInFlight = false;
      }
      if (prevModal === 'staffPayRequest') {
        pendingPayRequestStaffId = null;
      }
      if (prevModal === 'monthlySummary') {
        activePark().pendingMonthlySummary = null;
      }
      const decisionModals = new Set(['importConfirm', 'hireConfirm', 'staffPayRequest', 'monthlySummary', 'fourthBanEscalation']);
      if (decisionModals.has(prevModal) && !decisionModals.has(kind)) {
        resumeFromDecisionModal();
      }
    }
    if (MENU_PAUSE_MODALS.has(kind) && (isTutorialActive() || kind === 'skipTutorialConfirm')) {
      PauseManager.enterMenuPause();
    } else if (!MENU_PAUSE_MODALS.has(kind) && state.preMenuSpeed !== null) {
      PauseManager.exitMenuPause();
    }
    state.activeModal = kind;
    syncAndroidGameState();
    const backdrop = document.getElementById('modal-backdrop');
    const modalCard = document.getElementById('modal-card');
    const iconEl = document.getElementById('modal-icon');
    const title = document.getElementById('modal-title');
    const subEl = document.getElementById('modal-subtitle');
    const body = document.getElementById('modal-body');
    const park = activePark();
    const theme = CATALOG.PARKS[park.parkId] || CATALOG.PARKS.NEIGHBORHOOD_MEADOW;
    backdrop.classList.remove('hidden');

    const wideKinds = new Set(['prices', 'inventory', 'staffRoster', 'social', 'banned']);
    if (modalCard) modalCard.classList.toggle('wide-modal', wideKinds.has(kind));
    const setHeader = (icon, iconCls, ttl, subtitle) => {
      if (iconEl) {
        iconEl.textContent = icon;
        iconEl.className = `modal-icon-ring ${iconCls || ''}`;
      }
      title.textContent = ttl;
      if (subEl) {
        subEl.textContent = subtitle || '';
        subEl.classList.toggle('hidden', !subtitle);
      }
    };

    const avatarColors = ['#58cc7b', '#38bdf8', '#f4b942', '#a855f7', '#fb7185', '#2dd4bf', '#f59e0b'];
    const colorForName = (name) => {
      let h = 0;
      const str = String(name || 'A');
      for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
      return avatarColors[Math.abs(h) % avatarColors.length];
    };

    if (kind === 'prices') {
      setHeader('🏷', 'gold', 'Park Prices', `${theme.name} • Admission, Tiered Rides & Tiered Concessions`);
      const admEval = evaluateAdmissionFeedback(park);
      const admPct = Math.round(((park.admissionFee - ENFORCEMENT.MIN_ADMISSION_FEE) / Math.max(1, ENFORCEMENT.MAX_ADMISSION_FEE - ENFORCEMENT.MIN_ADMISSION_FEE)) * 100);
      const rideTypes = Object.values(CATALOG.STRUCTURES).filter((d) => d.isPaidRide && park.structures.some((s) => s.type === d.type));
      const concTypes = Object.values(CATALOG.STRUCTURES).filter((d) => d.isConcession && park.structures.some((s) => s.type === d.type));

      const renderPolicyCard = (def) => {
        const owned = park.structures.filter((s) => s.type === def.type);
        const hiTier = highestOwnedTier(park, def.type);
        const pol = effectivePricePolicy(park, def.type);
        const maxRef = maxRefPriceForType(def.type);
        const sampleStruct = owned.find((s) => s.tier === hiTier) || owned[0];
        const ev = evaluateStructurePriceValue(park, sampleStruct);
        const refVal = pol.referencePrice;
        const pct = Math.round(((refVal - 1) / Math.max(1, maxRef - 1)) * 100);
        const tierPills = [1, 2, 3, 4, 5]
          .filter((t) => owned.some((s) => s.tier === t))
          .map((t) => `<span class="fg-tier-pill ${t === hiTier ? 'hi' : ''}">T${t}: $${calculateTierPrice(pol.referencePrice, t, pol.explicitTier5 ? 5 : pol.anchorTier)}</span>`)
          .join('');
        return `
          <div class="fg-card" data-price-type="${def.type}">
            <div class="fg-row">
              <div>
                <div class="fg-title">${structureTierName(def.type, hiTier)} <span class="fg-outline-chip ${ev.badgeCls}">${ev.badge}</span></div>
                <div class="fg-meta">${owned.length} built • Highest owned: Tier ${hiTier} • Fair T${hiTier} ~$${ev.fairPrice}</div>
              </div>
              <span class="fg-ref-pill">T${pol.anchorTier} Ref: $${refVal}</span>
            </div>
            <div class="fg-slider-wrap">
              <button type="button" class="fg-circle-step" data-pstep-type="${def.type}" data-delta="-1">−</button>
              <input type="range" class="fg-range ${ev.isOverpriced ? 'warn' : ''}" data-prange-type="${def.type}" min="1" max="${maxRef}" value="${refVal}" style="--pct:${pct}%">
              <button type="button" class="fg-circle-step" data-pstep-type="${def.type}" data-delta="1">+</button>
            </div>
            ${tierPills ? `<div class="fg-tier-pills">${tierPills}</div>` : ''}
            <div class="fg-reason-bar">
              <span>${ev.reason}</span>
              <span class="fg-reason-right ${ev.isOverpriced ? 'warn' : ''}">Fair $${ev.fairPrice}</span>
            </div>
          </div>`;
      };

      body.innerHTML = `
        <div class="fg-card">
          <div class="fg-row">
            <div>
              <div class="fg-title">Gate Admission <span class="fg-outline-chip ${admEval.badgeCls}">${admEval.badge}</span></div>
              <div class="fg-meta">Allowed: $${ENFORCEMENT.MIN_ADMISSION_FEE}–$${ENFORCEMENT.MAX_ADMISSION_FEE} • Fair value ~$${admEval.fairFee}</div>
            </div>
            <div class="fg-price-big" id="price-adm-big">$${park.admissionFee}</div>
          </div>
          <div class="fg-row">
            <div class="fg-stepper-group">
              <button type="button" class="fg-circle-step" id="price-adm-dn">−</button>
              <div class="fg-num-box"><span class="cur">$</span><span id="price-adm-box">${park.admissionFee}</span></div>
              <button type="button" class="fg-circle-step" id="price-adm-up">+</button>
            </div>
            <button type="button" class="fg-link-btn" id="price-adm-fair">Set Fair ($${admEval.fairFee})</button>
          </div>
          <input type="range" class="fg-range ${admEval.isOverpriced ? 'warn' : ''}" id="price-adm-slider" min="${ENFORCEMENT.MIN_ADMISSION_FEE}" max="${ENFORCEMENT.MAX_ADMISSION_FEE}" value="${park.admissionFee}" style="--pct:${admPct}%">
          <div class="fg-reason-bar">
            <span>${admEval.reason}</span>
            <span class="fg-reason-right">${formatBarksRating(park.rating)} • ${admEval.rides} rides</span>
          </div>
        </div>

        <div class="fg-section-head">
          <div>
            <h3>Ride Ticket Pricing</h3>
            <p>Edit max-tier reference price • Lower tiers scale proportionally</p>
          </div>
          <span class="fg-count-pill">${rideTypes.length} owned</span>
        </div>
        ${rideTypes.length === 0
          ? '<div class="fg-card"><div class="fg-meta">Build a paid dog ride (Puppy Slide, Bark Carousel, Splash Flume, or Paw-Coaster) to customize ride tickets!</div></div>'
          : rideTypes.map(renderPolicyCard).join('')}

        <div class="fg-section-head">
          <div>
            <h3>Concession Pricing</h3>
            <p>Snack &amp; gift stall pricing • Auto-scales across tiers</p>
          </div>
          <span class="fg-count-pill">${concTypes.length} owned</span>
        </div>
        ${concTypes.length === 0
          ? '<div class="fg-card"><div class="fg-meta">Build a Treat Stand, Coffee Cart, or Dog Wash to customize concession prices!</div></div>'
          : concTypes.map(renderPolicyCard).join('')}`;

      const onTutorialPriceAdjusted = () => {
        if (state.tutorialStep === 9) {
          state.tutorialProgress.priceAdjusted = true;
          completeTutorialStep(9);
          return true;
        }
        return false;
      };
      const updateAdm = (val, commit = true) => {
        park.admissionFee = Math.max(ENFORCEMENT.MIN_ADMISSION_FEE, Math.min(ENFORCEMENT.MAX_ADMISSION_FEE, Math.round(val)));
        if (!commit) {
          const pct = Math.round(((park.admissionFee - ENFORCEMENT.MIN_ADMISSION_FEE) / Math.max(1, ENFORCEMENT.MAX_ADMISSION_FEE - ENFORCEMENT.MIN_ADMISSION_FEE)) * 100);
          const sliderEl = document.getElementById('price-adm-slider');
          if (sliderEl && sliderEl.style && sliderEl.style.setProperty) sliderEl.style.setProperty('--pct', `${pct}%`);
          const bigEl = document.getElementById('price-adm-big');
          if (bigEl) bigEl.textContent = `$${park.admissionFee}`;
          const boxEl = document.getElementById('price-adm-box');
          if (boxEl) boxEl.textContent = String(park.admissionFee);
          return;
        }
        saveState(true);
        if (!onTutorialPriceAdjusted()) openModal('prices');
      };
      document.getElementById('price-adm-dn').onclick = () => updateAdm(park.admissionFee - 1, true);
      document.getElementById('price-adm-up').onclick = () => updateAdm(park.admissionFee + 1, true);
      document.getElementById('price-adm-fair').onclick = () => updateAdm(admEval.fairFee, true);
      const admSlider = document.getElementById('price-adm-slider');
      admSlider.oninput = (e) => updateAdm(Number(e.target.value), false);
      admSlider.onchange = (e) => updateAdm(Number(e.target.value), true);

      body.querySelectorAll('[data-pstep-type]').forEach((b) => {
        b.onclick = () => {
          const type = b.dataset.pstepType;
          const pol = effectivePricePolicy(park, type);
          setTypeReferencePrice(park, type, pol.referencePrice + Number(b.dataset.delta));
          saveState(true);
          if (!onTutorialPriceAdjusted()) openModal('prices');
        };
      });
      body.querySelectorAll('[data-prange-type]').forEach((inp) => {
        inp.oninput = () => {
          const nextRef = Number(inp.value);
          setTypeReferencePrice(park, inp.dataset.prangeType, nextRef);
          const maxRef = Math.max(2, Number(inp.max) || 30);
          const pct = Math.round(((nextRef - 1) / Math.max(1, maxRef - 1)) * 100);
          if (inp.style && inp.style.setProperty) inp.style.setProperty('--pct', `${pct}%`);
        };
        inp.onchange = () => {
          setTypeReferencePrice(park, inp.dataset.prangeType, Number(inp.value));
          saveState(true);
          if (!onTutorialPriceAdjusted()) openModal('prices');
        };
      });
      if (isTutorialActive()) updateTutorialUI();
    } else if (kind === 'inventory') {
      const all = park.structures || [];
      const needsCareList = all.filter((s) => s.isBroken || s.condition < 65 || park.blockedStructureIds.includes(s.id));
      const avgTier = all.length > 0 ? (all.reduce((a, s) => a + (s.tier || 1), 0) / all.length).toFixed(1) : '0.0';
      const totalStallRev = all.reduce((a, s) => a + (s.totalRevenue || s.revToday || 0), 0);
      setHeader('📦', 'green', 'Installed Park Inventory', `${theme.name} • Upgrade, repair, or jump straight to any structure`);

      const catFilter = uiFilters.invCat || 'all';
      const matchesInvCat = (s, k) => {
        const d = CATALOG.STRUCTURES[s.type];
        if (!d) return false;
        if (k === 'attractions') return d.cat === 'attractions';
        if (k === 'concessions') return !!d.isConcession;
        if (k === 'amenities') return d.cat === 'amenities' && !d.isConcession;
        return true;
      };
      const counts = {
        all: all.length,
        attractions: all.filter((s) => matchesInvCat(s, 'attractions')).length,
        amenities: all.filter((s) => matchesInvCat(s, 'amenities')).length,
        concessions: all.filter((s) => matchesInvCat(s, 'concessions')).length,
        care: needsCareList.length
      };
      const filtered = all.filter((s) => {
        if (catFilter === 'care') return s.isBroken || s.condition < 65 || park.blockedStructureIds.includes(s.id);
        if (catFilter === 'all') return true;
        return matchesInvCat(s, catFilter);
      }).sort((a, b) => (Number(b.isBroken) - Number(a.isBroken)) || (a.condition - b.condition) || (b.tier - a.tier));

      body.innerHTML = `
        <div class="banned-summary-grid">
          <div class="banned-stat-card"><span class="banned-stat-label">Installed</span><span class="banned-stat-value green">${all.length}</span></div>
          <div class="banned-stat-card"><span class="banned-stat-label">Needs Care</span><span class="banned-stat-value ${needsCareList.length > 0 ? 'coral' : 'green'}">${needsCareList.length}</span></div>
          <div class="banned-stat-card"><span class="banned-stat-label">Avg Tier</span><span class="banned-stat-value gold">T${avgTier}</span></div>
          <div class="banned-stat-card"><span class="banned-stat-label">Stall Revenue</span><span class="banned-stat-value green">$${totalStallRev.toLocaleString()}</span></div>
        </div>
        <div class="fg-filter-strip">
          ${[
            ['all', `All (${counts.all})`],
            ['attractions', `Attractions (${counts.attractions})`],
            ['amenities', `Amenities (${counts.amenities})`],
            ['concessions', `Concessions (${counts.concessions})`],
            ['care', `Needs Care (${counts.care})`]
          ].map(([k, lbl]) => `<button type="button" class="fg-filter-chip ${catFilter === k ? 'active' : ''}" data-inv-cat="${k}">${lbl}</button>`).join('')}
        </div>
        ${filtered.length === 0
          ? '<div class="fg-card"><div class="fg-meta">No structures match this filter yet.</div></div>'
          : filtered.map((s) => {
              const d = CATALOG.STRUCTURES[s.type];
              const blocked = park.blockedStructureIds.includes(s.id);
              const cond = Math.round(clampPct(s.condition));
              const condColor = s.isBroken || cond < 40 ? '#e85d56' : cond < 70 ? '#f4b942' : '#4ade80';
              const upgCost = structureUpgradeCost(s.type, s.tier);
              const repCost = emergencyRepairCost(s);
              const safeStructId = escapeHtml(s.id);
              return `
                <div class="inv-item-row ${s.isBroken || blocked ? 'warn' : ''}">
                  <div class="inv-icon-tile">${d.icon || '🐾'}</div>
                  <div class="inv-mid">
                    <div class="inv-name-row">
                      <strong>${escapeHtml(d.name)}</strong>
                      <span class="pill-badge gold">T${s.tier}</span>
                      ${blocked ? '<span class="pill-badge coral">BLOCKED</span>' : ''}
                      ${s.isBroken ? '<span class="pill-badge coral">BROKEN</span>' : ''}
                    </div>
                    <div class="inv-sub">${escapeHtml(structureTierName(s.type, s.tier))} • Tile (${s.x}, ${s.y}) • ${s.totalUses || s.usesToday || 0} uses${(s.totalRevenue || s.revToday || 0) > 0 ? ` • $${(s.totalRevenue || s.revToday || 0).toLocaleString()} rev` : ''}</div>
                    <div class="inv-cond-row">
                      <span style="color:${condColor};font-weight:700">${cond}%</span>
                      <div class="inv-cond-track"><div class="inv-cond-fill" style="width:${cond}%;background:${condColor}"></div></div>
                    </div>
                  </div>
                  <div class="inv-actions">
                    <button type="button" class="ui-btn" data-jump-s="${safeStructId}" title="Jump to structure">🎯</button>
                    ${cond < 92 ? `<button type="button" class="ui-btn primary" data-fix-s="${safeStructId}">🔧 $${repCost}</button>` : ''}
                    ${s.tier >= 5
                      ? '<span class="fg-max-pill">★ MAX</span>'
                      : `<button type="button" class="ui-btn gold" data-upg-s="${safeStructId}">⬆ $${upgCost}</button>`}
                  </div>
                </div>`;
            }).join('')}`;

      body.querySelectorAll('[data-inv-cat]').forEach((b) => {
        b.onclick = () => { uiFilters.invCat = b.dataset.invCat; openModal('inventory'); };
      });
      body.querySelectorAll('[data-jump-s]').forEach((b) => {
        b.onclick = () => {
          const s = park.structures.find((x) => x.id === b.dataset.jumpS);
          if (s) { focusWorld(s.x + 1, s.y + 1); state.inspector = { kind: 'structure', id: s.id }; closeModal(); renderInspector(); }
        };
      });
      body.querySelectorAll('[data-fix-s]').forEach((b) => {
        b.onclick = () => {
          const s = park.structures.find((x) => x.id === b.dataset.fixS);
          if (!s || (!s.isBroken && s.condition >= 95)) return;
          if (isStructureRefurbishing(s)) {
            triggerHaptic('warning');
            return showToast('Cannot repair a structure while it is being refurbished.');
          }
          const cost = emergencyRepairCost(s);
          if (state.cash < cost) return showToast(`Need $${cost}!`);
          state.cash -= cost;
          park.todayExpense.builds = (park.todayExpense.builds || 0) + cost;
          s.condition = 100;
          s.isBroken = false;
          triggerHaptic('light');
          if (state.tutorialStep === 10) {
            completeTutorialStep(10);
            return;
          }
          saveState(true);
          updateHud();
          openModal('inventory');
        };
      });
      body.querySelectorAll('[data-upg-s]').forEach((b) => {
        if (isTutorialActive()) b.classList.add('tutorial-locked');
        b.onclick = () => {
          if (isTutorialActive()) return tutorialLockNotice();
          const s = park.structures.find((x) => x.id === b.dataset.upgS);
          if (!s || s.tier >= 5) return;
          if (isStructureRefurbishing(s)) {
            triggerHaptic('warning');
            return showToast('Cannot upgrade a structure while it is being refurbished.');
          }
          const cost = structureUpgradeCost(s.type, s.tier);
          if (state.cash < cost) return showToast(`Need $${cost}!`);
          state.cash -= cost;
          park.todayExpense.builds = (park.todayExpense.builds || 0) + cost;
          s.tier++; s.condition = 100; s.isBroken = false;
          onStructureAddedOrUpgraded(park, s.type, s.tier);
          triggerHaptic('medium');
          saveState(true); updateHud(); openModal('inventory');
        };
      });
      if (isTutorialActive()) updateTutorialUI();
    } else if (kind === 'staffRoster') {
      const dailyWages = park.staff.reduce((sum, e) => sum + staffEffectiveWage(e), 0);
      const unreadFb = park.unreadStaffFeedback || 0;
      const pendingReqs = park.staff.filter((e) => !!e.pendingPayRequest).length;
      const activeStaffTab = uiFilters.staffTab || 'roster';
      const roleFilter = uiFilters.staffRole || 'ALL';
      if (activeStaffTab === 'feedback') {
        park.unreadStaffFeedback = 0;
      }
      setHeader(
        '🪪',
        'sky',
        'Park Staff & Team Pulse',
        `${park.staff.length} staff • $${dailyWages}/day payroll${pendingReqs > 0 ? ` • ${pendingReqs} pay request(s)` : ''}`
      );

      const roleColors = { CLEANER: '#4ade80', SCOOPER: '#38bdf8', ATTENDANT: '#f4b942', TRAINER: '#c084fc' };
      const roleIcons = { CLEANER: '🔧', SCOOPER: '🧹', ATTENDANT: '🎟', TRAINER: '🎓' };
      const fbLog = park.staffFeedbackLog || [];
      const filteredStaff = park.staff.filter((st) => roleFilter === 'ALL' || st.role === roleFilter);

      let tabBody = '';
      if (activeStaffTab === 'roster') {
        tabBody = `
          <div class="fg-hire-grid">
            ${Object.values(CATALOG.STAFF_ROLES).map((r) => `
              <button type="button" class="fg-hire-card" style="border-color:${roleColors[r.role]}66" data-hire-r="${r.role}">
                <div class="fg-hire-title" style="color:${roleColors[r.role]}">${roleIcons[r.role]} + ${r.name}</div>
                <div class="fg-hire-sub">$${r.hire} • $${r.wage}/day</div>
              </button>`).join('')}
          </div>
          <div class="fg-filter-strip">
            <button type="button" class="fg-filter-chip ${roleFilter === 'ALL' ? 'active' : ''}" data-srole="ALL">All (${park.staff.length})</button>
            ${Object.values(CATALOG.STAFF_ROLES).map((r) => {
              const cnt = park.staff.filter((e) => e.role === r.role).length;
              return `<button type="button" class="fg-filter-chip ${roleFilter === r.role ? 'active' : ''}" data-srole="${r.role}">${r.name} (${cnt})</button>`;
            }).join('')}
          </div>
          ${filteredStaff.length === 0
            ? '<div class="fg-card"><div class="fg-meta">No staff in this category yet. Tap any role above to hire!</div></div>'
            : filteredStaff.map((st) => {
                const r = CATALOG.STAFF_ROLES[st.role] || CATALOG.STAFF_ROLES.SCOOPER;
                const pay = evaluateStaffPay(st);
                const minW = staffMinWage(st);
                const maxW = staffMaxWage(st);
                const wPct = Math.round(((pay.paid - minW) / Math.max(1, maxW - minW)) * 100);
                const morale = Math.round(st.morale ?? 80);
                const mState = StaffSystem ? StaffSystem.getMoraleState(morale) : { label: morale >= 60 ? 'Satisfied' : 'Unhappy', cls: morale >= 60 ? 'green' : 'gold' };
                const trait = StaffSystem ? StaffSystem.getPersonality(st) : { label: 'Cheerful', color: '#4ade80' };
                const spdPct = Math.round((staffEfficiencyMultiplier(st) - 1) * 100);
                const trainCost = staffUpgradeCost(st.role, st.level);
                const vm = getStaffProgressViewModel(st);
                const { xpInfo, jobsToday, totalJobs } = vm;
                const staffHelpers = { staffUpgradeCost, staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage };
                const trainPreview = StaffSystem && typeof StaffSystem.buildTrainingPreview === 'function'
                  ? StaffSystem.buildTrainingPreview(st, staffHelpers)
                  : null;
                const moraleTrend = StaffSystem && typeof StaffSystem.getMoraleTrend === 'function'
                  ? StaffSystem.getMoraleTrend(st)
                  : null;
                const tenureInfo = StaffSystem && typeof StaffSystem.getTenureInfo === 'function'
                  ? StaffSystem.getTenureInfo(st, state.dayNumber)
                  : null;
                const paySummary = StaffSystem && typeof StaffSystem.getPaySatisfactionSummary === 'function'
                  ? StaffSystem.getPaySatisfactionSummary(st, staffHelpers)
                  : null;
                const resignationGuidance = StaffSystem && typeof StaffSystem.getResignationGuidance === 'function'
                  ? StaffSystem.getResignationGuidance(st, state.dayNumber, staffHelpers)
                  : null;
                const freshFactors = (Array.isArray(st.lastMoraleFactors) ? st.lastMoraleFactors : []).filter((label) => {
                  if (typeof label !== 'string' || !label.trim()) return false;
                  const lower = label.toLowerCase();
                  const isPayFactor = lower.includes('underpaid') || lower.includes('below market pay') || lower.includes('without competitive pay');
                  if (isPayFactor && paySummary && paySummary.ratio >= 0.95) return false;
                  return true;
                });
                const taskNote = st.role === 'ATTENDANT'
                  ? (st.assignedStructureId ? 'Operating assigned ride / concession stall' : 'Ready to operate a ride or stall')
                  : st.role === 'CLEANER'
                    ? (st.duty === 'REPAIRS' ? 'Focused on repairing rides & attractions' : st.duty === 'CLEANING' ? 'Focused on keeping lawns spotless' : 'Floating between repairs and park cleanup')
                    : st.role === 'TRAINER'
                      ? 'Hosting trick classes & boosting park prestige'
                      : 'Patrolling lawns & keeping walkways spotless';
                const safeStaffId = escapeHtml(st.id);
                const safeStaffName = escapeHtml(st.name);
                const safeAvatar = escapeHtml(firstGlyph(st.name, 'S'));
                const safeMorale = Math.round(clampPct(morale));
                const safeWPct = Math.round(clampPct(wPct));
                const rCol = roleColors[st.role] || '#4ade80';
                const trendHtml = renderSharedMoraleTrendHtml(moraleTrend, `data-morale-trend="${safeStaffId}"`);
                const tenureHtml = tenureInfo ? `<div class="staff-tenure-row" data-tenure="${safeStaffId}" data-tenure-uncertain="${tenureInfo.uncertain ? 'true' : 'false'}">
                  <span>Tenure: <strong>${escapeHtml(tenureInfo.durationLabel)}</strong>${!tenureInfo.uncertain && tenureInfo.highestMilestone !== null && tenureInfo.nextMilestone !== null ? ` • <span style="font-size:10.5px;opacity:0.85">${escapeHtml(tenureInfo.nextLabel)}</span>` : ''}</span>
                  <span class="pill-badge ${escapeHtml(tenureInfo.milestoneCls)}">${escapeHtml(tenureInfo.milestoneBadge)}</span>
                </div>` : '';
                const resignationHtml = resignationGuidance && resignationGuidance.active ? `
                  <div class="staff-alert-box ${escapeHtml(resignationGuidance.cls)}" data-resignation-banner="${safeStaffId}" data-resignation-state="${escapeHtml(resignationGuidance.state)}">
                    <div><strong>${escapeHtml(resignationGuidance.title)}</strong></div>
                    ${resignationGuidance.drivers.length > 0 ? `<div class="staff-warning-detail"><strong>Top Drivers:</strong> ${resignationGuidance.drivers.map(escapeHtml).join(' • ')}</div>` : ''}
                    ${resignationGuidance.actions.length > 0 ? `<div class="staff-warning-detail"><strong>Next Step:</strong> ${resignationGuidance.actions.map(escapeHtml).join(' • ')}</div>` : ''}
                    ${resignationGuidance.recoveryNote ? `<div class="staff-warning-detail">${escapeHtml(resignationGuidance.recoveryNote)}</div>` : ''}
                  </div>` : '';
                const payClarityHtml = renderSharedPayClarityHtml(paySummary, `data-pay-clarity="${safeStaffId}"`);
                return `
                  <div class="fg-card ${(resignationGuidance && resignationGuidance.active) || st.pendingPayRequest ? 'warn' : ''}" data-staff-card="${safeStaffId}">
                    <div class="fg-row staff-roster-head">
                      <div class="staff-roster-identity">
                        <div class="fg-avatar-wrap" style="background:${rCol}22;color:${rCol};border-color:${rCol}66">${safeAvatar}</div>
                        <div class="staff-roster-body">
                          <div class="fg-title">${safeStaffName} <span class="pill-badge sky" data-staff-level-badge>Lvl ${st.level}</span> <span class="staff-personality-pill" style="border-color:${trait.color}66;color:${trait.color}">${escapeHtml(trait.label)}</span> <span class="pill-badge ${escapeHtml(mState.cls)}">${escapeHtml(mState.label)} (${safeMorale}%)</span></div>
                          <div class="fg-meta" data-staff-meta>${escapeHtml(r.name)} • ${escapeHtml(tenureInfo ? tenureInfo.durationLabel : `${Math.max(0, state.dayNumber - (st.hiredDay || 1))} completed days`)} • Speed ${spdPct >= 0 ? '+' : ''}${spdPct}% • Pay: ${escapeHtml(paySummary ? paySummary.shortLabel : pay.label)}</div>
                          ${renderSharedMoraleBarHtml(safeMorale, mState, st.name)}
                          ${trendHtml}
                          ${tenureHtml}
                          <div class="staff-xp-row" data-xp-readout="${safeStaffId}">
                            <span data-staff-xp-text>${vm.xpRosterTextHtml}</span>
                            <span data-staff-jobs>Jobs: ${jobsToday} today • ${totalJobs} lifetime</span>
                          </div>
                          <div class="xp-bar-wrap" data-staff-xp-wrap role="progressbar" aria-label="${escapeHtml(vm.xpAriaLabel)}" aria-valuemin="0" aria-valuemax="${vm.xpAriaMax}" aria-valuenow="${xpInfo.xp}" aria-valuetext="${escapeHtml(vm.xpAriaValueText)}"><div class="xp-bar-fill ${xpInfo.isMaxLevel ? 'max' : ''}" data-staff-xp-bar style="width:${xpInfo.pct}%"></div></div>
                          <div style="font-size:11px;color:#cde4d4;margin-top:3px;font-style:italic">"${escapeHtml(taskNote)}"</div>
                          ${(!resignationGuidance || !resignationGuidance.active) && freshFactors.length > 0 ? `<div class="staff-factors-list">• ${freshFactors.map(escapeHtml).join(' • ')}</div>` : ''}
                        </div>
                      </div>
                      <div class="staff-roster-actions">
                        <button type="button" class="ui-btn" data-jump-e="${safeStaffId}" title="Jump to staff" aria-label="Jump to ${safeStaffName}">🎯</button>
                        <span data-staff-train-slot>${st.level >= 5
                          ? '<span class="fg-max-pill">★ MAX</span>'
                          : `<button type="button" class="ui-btn gold" data-train-e="${safeStaffId}">⬆ $${trainCost}</button>`}</span>
                        <button type="button" class="ui-btn coral" data-fire-e="${safeStaffId}" title="Dismiss" aria-label="Dismiss ${safeStaffName}">✕</button>
                      </div>
                    </div>
                    <div data-staff-train-preview-slot>${renderSharedTrainingPreviewHtml(trainPreview, `data-train-preview="${safeStaffId}"`, true)}</div>
                    ${resignationHtml}
                    ${st.pendingPayRequest ? `
                      <div class="staff-alert-box payreq" data-payreq-box="${safeStaffId}">
                        <div class="fg-row">
                          <span><strong>💼 Pay Increase Request:</strong> $${pay.paid} → <strong>$${Number(st.pendingPayRequest.requestedWage) || 0}/day</strong> (+${Number(st.pendingPayRequest.pctIncrease) || 0}% • Market $${pay.fair}/day)</span>
                          <button type="button" class="ui-btn gold" data-review-payreq="${safeStaffId}">Review Request</button>
                        </div>
                        <div style="font-size:11px;opacity:0.92">${escapeHtml(st.pendingPayRequest.reason)}</div>
                      </div>` : ''}
                    <div class="fg-row staff-roster-wage-row" style="margin-top:4px">
                      <span style="font-size:12px;font-weight:700">Daily Wage: <span data-wage-readout="${safeStaffId}" style="color:${pay.cls === 'coral' ? '#fca5a5' : pay.cls === 'gold' ? '#fde68a' : '#86efac'}">$${pay.paid}/day</span> <span class="fg-meta" data-wage-market-note>(${paySummary && paySummary.hasCustomWage ? 'Custom' : 'Standard'} • Market $${pay.fair})</span></span>
                      <span class="fg-meta" data-wage-bounds>$${minW}–$${maxW}</span>
                    </div>
                    <div data-staff-pay-clarity-slot>${payClarityHtml}</div>
                    <div class="fg-slider-wrap">
                      <button type="button" class="fg-circle-step" data-wage-step="${safeStaffId}" data-delta="-2" aria-label="Decrease daily wage for ${safeStaffName}">−</button>
                      <input type="range" class="fg-range ${pay.tier === 'UNDERPAID' ? 'warn' : ''}" data-wage-range="${safeStaffId}" aria-label="Daily wage for ${safeStaffName}" min="${minW}" max="${maxW}" value="${pay.paid}" style="--pct:${safeWPct}%">
                      <button type="button" class="fg-circle-step" data-wage-step="${safeStaffId}" data-delta="2" aria-label="Increase daily wage for ${safeStaffName}">+</button>
                    </div>
                    ${st.role === 'CLEANER' ? `
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        <span class="fg-meta">Duty:</span>
                        ${[['FLOATING', 'Floating'], ['REPAIRS', 'Repairs Only'], ['CLEANING', 'Cleaning Only']].map(([dk, dl]) =>
                          `<button type="button" class="fg-duty-chip ${st.duty === dk ? 'active' : ''}" data-set-duty="${safeStaffId}" data-duty="${dk}">${dl}</button>`
                        ).join('')}
                      </div>` : ''}
                  </div>`;
              }).join('')}`;
      } else {
        tabBody = fbLog.length === 0
          ? '<div class="fg-card"><div class="fg-meta">Staff members share contextual updates based on their role, personality, pay, and park conditions as days progress.</div></div>'
          : fbLog.map((f) => {
              const r = CATALOG.STAFF_ROLES[f.role] || { name: f.role, role: f.role };
              const rCol = roleColors[f.role] || '#4ade80';
              const sCls = f.sentiment === 'POSITIVE' ? 'green' : f.sentiment === 'NEGATIVE' ? 'coral' : 'sky';
              const sLbl = f.urgent ? 'Urgent' : f.sentiment === 'POSITIVE' ? 'Happy' : f.sentiment === 'NEGATIVE' ? 'Concern' : 'Update';
              const traitObj = (StaffSystem && f.personality && StaffSystem.PERSONALITIES[f.personality]) ? StaffSystem.PERSONALITIES[f.personality] : null;
              return `
                <div class="fg-card ${f.sentiment === 'NEGATIVE' || f.urgent ? 'warn' : ''}">
                  <div class="fg-row">
                    <div style="display:flex;align-items:center;gap:10px">
                      <div class="fg-avatar-wrap" style="background:${rCol}22;color:${rCol};border-color:${rCol}66">${escapeHtml(firstGlyph(f.staffName, 'S'))}</div>
                      <div>
                        <div class="fg-title">${escapeHtml(f.staffName)} <span class="pill-badge ${sCls}">${sLbl}</span> <span class="pill-badge">${escapeHtml(f.category || 'MORALE')}</span>${traitObj ? ` <span class="staff-personality-pill" style="border-color:${traitObj.color}55;color:${traitObj.color}">${escapeHtml(traitObj.label)}</span>` : ''}</div>
                        <div class="fg-meta">${escapeHtml(r.name)} • Day ${Number(f.day) || 1}</div>
                      </div>
                    </div>
                  </div>
                  <div style="font-size:13px;line-height:1.45;color:#eefaf2">"${escapeHtml(f.message)}"</div>
                </div>`;
            }).join('');
      }

      body.innerHTML = `
        <div class="fg-seg-tabs">
          <button type="button" class="fg-seg-tab ${activeStaffTab === 'roster' ? 'active' : ''}" data-stab="roster">Team Roster (${park.staff.length})${pendingReqs > 0 ? ` <span class="pill-badge gold">${pendingReqs} req</span>` : ''}</button>
          <button type="button" class="fg-seg-tab ${activeStaffTab === 'feedback' ? 'active' : ''}" data-stab="feedback">Staff Feedback (${fbLog.length})${unreadFb > 0 ? ` <span class="pill-badge coral">${unreadFb} new</span>` : ''}</button>
        </div>
        ${tabBody}`;

      body.querySelectorAll('[data-stab]').forEach((b) => {
        b.onclick = () => { uiFilters.staffTab = b.dataset.stab; openModal('staffRoster'); };
      });
      body.querySelectorAll('[data-srole]').forEach((b) => {
        b.onclick = () => { uiFilters.staffRole = b.dataset.srole; openModal('staffRoster'); };
      });
      body.querySelectorAll('[data-hire-r]').forEach((b) => { b.onclick = () => requestHireStaff(b.dataset.hireR, 'staffRoster'); });
      body.querySelectorAll('[data-review-payreq]').forEach((b) => {
        b.onclick = () => openPayRequestModal(b.dataset.reviewPayreq);
      });
      body.querySelectorAll('[data-wage-step]').forEach((b) => {
        b.onclick = () => {
          const e = park.staff.find((x) => x.id === b.dataset.wageStep);
          if (e) {
            e.customWage = Math.max(staffMinWage(e), Math.min(staffMaxWage(e), staffEffectiveWage(e) + Number(b.dataset.delta)));
            checkAutoSatisfyPayRequest(park, e);
            saveState(true); updateHud(); openModal('staffRoster');
          }
        };
      });
      body.querySelectorAll('[data-wage-range]').forEach((inp) => {
        const staffId = inp.dataset.wageRange;
        const beginDrag = () => {
          if (staffId) activeRosterWageDragIds.add(staffId);
        };
        const endDragAndFlush = () => {
          if (!staffId) return;
          activeRosterWageDragIds.delete(staffId);
          if (deferredRosterSyncStaffIds.has(staffId) && document.activeElement !== inp) {
            deferredRosterSyncStaffIds.delete(staffId);
            const liveEmp = park.staff.find((x) => x.id === staffId);
            if (liveEmp) syncLiveStaffProgressUI(park, liveEmp, { leveledUp: true });
          }
        };
        inp.onpointerdown = beginDrag;
        inp.onmousedown = beginDrag;
        inp.ontouchstart = beginDrag;
        inp.onfocus = beginDrag;
        inp.onpointerup = endDragAndFlush;
        inp.onmouseup = endDragAndFlush;
        inp.ontouchend = endDragAndFlush;
        inp.onblur = endDragAndFlush;
        inp.oninput = () => {
          beginDrag();
          const e = park.staff.find((x) => x.id === staffId);
          if (!e) return;
          const minW = staffMinWage(e);
          const maxW = staffMaxWage(e);
          const nextW = Math.max(minW, Math.min(maxW, Number(inp.value)));
          e.customWage = nextW;
          const pct = Math.round(((nextW - minW) / Math.max(1, maxW - minW)) * 100);
          if (inp.style && typeof inp.style.setProperty === 'function') {
            inp.style.setProperty('--pct', `${pct}%`);
          }
          const readout = Array.from(body.querySelectorAll('[data-wage-readout]')).find((el) => el.dataset.wageReadout === e.id);
          if (readout) readout.textContent = `$${nextW}/day`;
        };
        inp.onchange = () => {
          clearRosterInteractionState(staffId);
          const e = park.staff.find((x) => x.id === staffId);
          if (e) {
            e.customWage = Math.max(staffMinWage(e), Math.min(staffMaxWage(e), Number(inp.value)));
            checkAutoSatisfyPayRequest(park, e);
            saveState(true); updateHud(); openModal('staffRoster');
          }
        };
      });
      body.querySelectorAll('[data-set-duty]').forEach((b) => {
        b.onclick = () => {
          const e = park.staff.find((x) => x.id === b.dataset.setDuty);
          if (e) { e.duty = b.dataset.duty; saveState(true); openModal('staffRoster'); }
        };
      });
      body.querySelectorAll('[data-train-e]').forEach((b) => {
        const staffId = b.dataset.trainE;
        b.onblur = () => {
          if (staffId && deferredRosterSyncStaffIds.has(staffId)) {
            deferredRosterSyncStaffIds.delete(staffId);
            const liveEmp = park.staff.find((x) => x.id === staffId);
            if (liveEmp) syncLiveStaffProgressUI(park, liveEmp, { leveledUp: true });
          }
        };
        b.onclick = () => {
          const e = park.staff.find((x) => x.id === staffId);
          if (!e || e.level >= 5) return;
          const cost = staffUpgradeCost(e.role, e.level);
          if (state.cash < cost) return showToast(`Need $${cost}!`);
          state.cash -= cost;
          park.todayExpense.builds = (park.todayExpense.builds || 0) + cost;
          e.level++;
          triggerHaptic('medium');
          saveState(true);
          updateHud();
          openModal('staffRoster');
        };
      });
      body.querySelectorAll('[data-fire-e]').forEach((b) => {
        b.onclick = () => {
          const fireId = b.dataset.fireE;
          park.staff = park.staff.filter((x) => x.id !== fireId);
          clearRosterInteractionState(fireId);
          if (state.inspector && state.inspector.kind === 'staff' && state.inspector.id === fireId) {
            state.inspector = null;
            renderInspector();
          }
          if (pendingPayRequestStaffId === fireId) pendingPayRequestStaffId = null;
          assignAttendants(park); saveState(true); updateHud(); openModal('staffRoster');
        };
      });
      body.querySelectorAll('[data-jump-e]').forEach((b) => {
        b.onclick = () => {
          const e = park.staff.find((x) => x.id === b.dataset.jumpE);
          if (e) { focusWorld(e.fx, e.fy); state.inspector = { kind: 'staff', id: e.id }; closeModal(); renderInspector(); }
        };
      });
    } else if (kind === 'ledger') {
      setHeader('📒', 'green', `Finance Ledger & Payroll`, `Day ${state.dayNumber} • ${theme.name}`);
      const finesToday = park.todayIncome.fines || 0;
      const refundsToday = park.todayRefunds || 0;
      const grantsToday = park.todayGrants || 0;
      const buildsToday = park.todayExpense.builds || 0;
      const wagesPaidToday = park.todayExpense.wages || 0;
      const upkeepPaidToday = park.todayExpense.upkeep || 0;
      const quartersPaid = park.payrollQuartersPaidToday || 0;
      const inc = park.todayIncome.admission + park.todayIncome.rides + park.todayIncome.shops + finesToday;
      const actualOpExpSoFar = wagesPaidToday + upkeepPaidToday;
      const actualOpNetSoFar = inc - actualOpExpSoFar;
      const projectedUpkeep = (park.structures || []).reduce((sum, s) => sum + (CATALOG.STRUCTURES[s.type]?.upkeep ?? 3), 0);
      const projectedWages = (park.staff || []).reduce((sum, e) => sum + staffEffectiveWage(e), 0);
      const projectedFullDayOpExp = projectedWages + projectedUpkeep;
      const remainingScheduledOpExp = Math.max(0, projectedWages - wagesPaidToday) + Math.max(0, projectedUpkeep - upkeepPaidToday);
      const projectedFullDayOpNet = inc - projectedFullDayOpExp;
      const lifetimeEnf = (park.totalFinesCollected || 0) + (park.totalBanFeesCollected || 0);
      body.innerHTML = `
        <div class="fg-card">
          <div class="fg-row"><strong>Current Balance</strong><span class="pill-badge ${state.cash < 0 ? 'coral' : 'green'}">${formatHudCash(state.cash)}</span></div>
          <div class="fg-row" style="margin-top:6px"><strong>Today's Revenue (Actual So Far)</strong><span class="pill-badge green">+$${inc.toLocaleString()}</span></div>
          <div>Admission: $${park.todayIncome.admission} • Paid Rides: $${park.todayIncome.rides} • Shops: $${park.todayIncome.shops} • Fines &amp; Fees: $${finesToday}</div>
          <div class="fg-row" style="margin-top:4px"><span>Paid Operating Costs So Far</span><span>Payroll -$${wagesPaidToday} (${quartersPaid}/4 qtrs) • Upkeep -$${upkeepPaidToday} (billed at day end)</span></div>
          <div class="fg-row" style="margin-top:4px"><strong>Actual Operating Net (So Far Today)</strong><span class="pill-badge ${actualOpNetSoFar >= 0 ? 'green' : 'coral'}">${formatSignedCash(actualOpNetSoFar)} Operating Net</span></div>
          <div class="fg-meta">Capital / Builds: -$${buildsToday.toLocaleString()} • Refunds: +$${refundsToday.toLocaleString()}${grantsToday > 0 ? ` • Grants: +$${grantsToday.toLocaleString()}` : ''}</div>
          <div class="fg-row" style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(167,196,181,0.18)"><span>Projected Full-Day Operating Costs</span><span>Payroll $${projectedWages}/day • Upkeep $${projectedUpkeep}/day ($${projectedFullDayOpExp}/day total)</span></div>
          <div class="fg-row" style="margin-top:4px"><span>vs. Full-Day Operating Costs (Today's Rev − Full-Day Costs)</span><span class="pill-badge ${projectedFullDayOpNet >= 0 ? 'sky' : 'gold'}">${formatSignedCash(projectedFullDayOpNet)}</span></div>
          <div class="fg-meta">Remaining scheduled payroll &amp; upkeep today: $${remainingScheduledOpExp.toLocaleString()} • Lifetime Fines &amp; Fees: $${lifetimeEnf}</div>
        </div>
        <strong>Daily Payroll &amp; Expense Log</strong>
        ${park.payrollLog.length === 0 ? '<p>Complete Day 1 to record your first daily payroll summary.</p>' : park.payrollLog.map((l) => {
          const b = Number(l.builds) || 0;
          const r = Number(l.refunds) || 0;
          const g = Number(l.grants) || 0;
          const dayNum = Number(l.day) || 1;
          const revNum = Number(l.revenue) || 0;
          const wagNum = Number(l.wages) || 0;
          const upkNum = Number(l.upkeep) || 0;
          const netNum = Number(l.net) || 0;
          return `
          <div class="ui-card">
            <div class="ui-row"><strong>Day ${dayNum}</strong><span class="pill-badge ${netNum >= 0 ? 'green' : 'coral'}">${formatSignedCash(netNum)} Operating Net</span></div>
            <div>Revenue: +$${revNum} • Payroll: -$${wagNum} • Upkeep: -$${upkNum}</div>
            <div style="font-size:11px;color:#cbd5e1">Capital / Builds: -$${b} • Refunds: +$${r}${g > 0 ? ` • Grants: +$${g}` : ''}</div>
            <div style="font-size:11px;color:#a7c4b5">${escapeHtml(l.note)}</div>
          </div>`;
        }).join('')}`;
    } else if (kind === 'social') {
      park.unreadSocial = 0;
      updateHud();
      const feed = park.socialFeed || [];
      const hasPosts = feed.length > 0;
      const raves = feed.filter((p) => (p.sentiment || (p.stars >= 4 ? 'rave' : p.stars === 3 ? 'mixed' : 'complaint')) === 'rave').length;
      const mixed = feed.filter((p) => (p.sentiment || (p.stars >= 4 ? 'rave' : p.stars === 3 ? 'mixed' : 'complaint')) === 'mixed').length;
      const comps = feed.filter((p) => (p.sentiment || (p.stars >= 4 ? 'rave' : p.stars === 3 ? 'mixed' : 'complaint')) === 'complaint').length;
      const posPct = hasPosts ? Math.round((raves / feed.length) * 100) : 0;
      const mixPct = hasPosts ? Math.round((mixed / feed.length) * 100) : 0;
      const negPct = hasPosts ? Math.max(0, 100 - posPct - mixPct) : 0;
      const moodF = uiFilters.feedMood || 'all';
      const topicF = uiFilters.feedTopic || 'all';
      const filtered = feed.filter((p) => {
        const s = p.sentiment || (p.stars >= 4 ? 'rave' : p.stars === 3 ? 'mixed' : 'complaint');
        const t = p.topic || 'attractions';
        return (moodF === 'all' || s === moodF) && (topicF === 'all' || t === topicF);
      });
      const statusHeadline = !hasPosts
        ? 'Awaiting First Reviews'
        : (posPct >= 70 ? 'Tails Are Wagging!' : posPct >= 45 ? 'Steady Paws' : 'Guests Need Attention');
      const statusColor = !hasPosts ? '#a7c4b5' : (posPct >= 70 ? '#86efac' : posPct >= 45 ? '#fde68a' : '#fca5a5');
      const meterBadgeHtml = !hasPosts
        ? '<span class="pill-badge sky">No Posts Yet</span>'
        : `<span class="pill-badge ${posPct >= 70 ? 'green' : posPct >= 45 ? 'gold' : 'coral'}">${posPct}% Pos</span>`;
      const feedCapNote = feed.length >= 32 ? ' • Showing up to 32 most recent posts' : '';
      setHeader('🐾', 'green', 'BarkFeed', `${theme.name} • Live guest reviews, photos & sentiment`);

      const topicCounts = ['attractions', 'pricing', 'cleanliness', 'amenities'].map((k) => [k, feed.filter((p) => (p.topic || 'attractions') === k).length]);
      body.innerHTML = `
        <div class="barkfeed-layout">
          <div class="barkfeed-sidebar">
            <div class="fg-card">
              <div class="fg-row"><strong>BarkMeter Sentiment</strong>${meterBadgeHtml}</div>
              <div class="barkmeter-bar" role="img" aria-label="${hasPosts ? `${posPct}% positive, ${mixPct}% mixed, ${negPct}% alerts` : 'No posts recorded yet'}">
                <div style="width:${posPct}%;background:#4ade80"></div>
                <div style="width:${mixPct}%;background:#f4b942"></div>
                <div style="width:${negPct}%;background:#e85d56"></div>
              </div>
              <div class="fg-title" style="color:${statusColor};margin-top:2px">${statusHeadline}</div>
              <div class="fg-meta">${hasPosts ? `${raves} raves • ${mixed} mixed • ${comps} alerts${feedCapNote}` : 'No guest reviews yet — open your gates and build attractions to collect feedback.'}</div>
            </div>
            <div class="fg-card">
              <strong style="font-size:12px">Filter by Mood</strong>
              <div class="fg-filter-strip">
                ${[['all', `All (${feed.length})`], ['rave', `Raves (${raves})`], ['mixed', `Mixed (${mixed})`], ['complaint', `Alerts (${comps})`]].map(([k, l]) =>
                  `<button type="button" class="fg-filter-chip ${moodF === k ? 'active' : ''}" data-fmood="${k}">${l}</button>`
                ).join('')}
              </div>
              <strong style="font-size:12px;margin-top:4px">Filter by Topic</strong>
              <div class="fg-filter-strip">
                <button type="button" class="fg-filter-chip ${topicF === 'all' ? 'active' : ''}" data-ftopic="all">All Topics</button>
                ${topicCounts.map(([k, c]) =>
                  `<button type="button" class="fg-filter-chip ${topicF === k ? 'active' : ''}" data-ftopic="${k}">${k[0].toUpperCase() + k.slice(1)} (${c})</button>`
                ).join('')}
              </div>
            </div>
          </div>
          <div class="barkfeed-posts">
            ${filtered.length === 0
              ? '<div class="fg-card"><div class="fg-meta">No posts match this filter yet!</div></div>'
              : filtered.map((p) => {
                  const reviewBarksStr = formatReviewBarks(p.stars);
                  const col = colorForName(p.author);
                  const tags = Array.isArray(p.hashtags) ? p.hashtags : [];
                  const safePostId = escapeHtml(p.id);
                  const safePhotoUrl = sanitizePhotoDataUrl(p.photoData);
                  return `
                    <div class="fg-card">
                      <div class="fg-row">
                        <div style="display:flex;align-items:center;gap:10px">
                          <div class="fg-avatar-wrap" style="background:${col}24;color:${col};border-color:${col}66">${escapeHtml(firstGlyph(p.author, 'G'))}<span class="paw-sub">🐾</span></div>
                          <div>
                            <div class="fg-title">${escapeHtml(p.author)}</div>
                            <div class="fg-meta">${escapeHtml(p.handle || '@parkguest')} • ${escapeHtml(p.breed || 'Dog Lover')} • Day ${Number(p.day) || 1}</div>
                          </div>
                        </div>
                        <span class="barkfeed-stars">${reviewBarksStr}</span>
                      </div>
                      <div style="font-size:13px;line-height:1.45">${escapeHtml(p.text)}</div>
                      ${tags.length > 0 ? `<div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11px;color:#7dd3fc">${tags.map((t) => `<span>${escapeHtml(t)}</span>`).join('')}</div>` : ''}
                      ${safePhotoUrl ? `<div class="barkfeed-photo-slot" data-feed-photo-id="${safePostId}"></div>` : ''}
                      ${p.hint ? `<div class="fg-reason-bar"><span>💡 ${escapeHtml(p.hint)}</span></div>` : ''}
                      <div class="fg-row">
                        <button type="button" class="ui-btn ${p.liked ? 'gold' : ''}" data-like="${safePostId}">♥ ${Number(p.likes) || 0}</button>
                        <div style="display:flex;gap:6px">
                          ${p.visitorId && park.visitors.some((v) => v.id === p.visitorId) ? `<button type="button" class="ui-btn" data-find-post-v="${escapeHtml(p.visitorId)}">🎯 Find Guest</button>` : ''}
                          <span class="pill-badge">${escapeHtml(p.topic || 'attractions')}</span>
                        </div>
                      </div>
                    </div>`;
                }).join('')}
          </div>
        </div>`;
      body.querySelectorAll('[data-feed-photo-id]').forEach((slot) => {
        const post = filtered.find((x) => x.id === slot.dataset.feedPhotoId);
        const safeUrl = post ? sanitizePhotoDataUrl(post.photoData) : null;
        if (!safeUrl) return;
        const img = document.createElement('img');
        img.src = safeUrl;
        img.alt = String(post.author || 'BarkFeed Photo');
        img.style.width = '100%';
        img.style.borderRadius = '12px';
        img.style.maxHeight = '200px';
        img.style.objectFit = 'cover';
        img.style.border = '1px solid rgba(167,225,180,0.2)';
        slot.appendChild(img);
      });
      body.querySelectorAll('[data-fmood]').forEach((b) => { b.onclick = () => { uiFilters.feedMood = b.dataset.fmood; openModal('social'); }; });
      body.querySelectorAll('[data-ftopic]').forEach((b) => { b.onclick = () => { uiFilters.feedTopic = b.dataset.ftopic; openModal('social'); }; });
      body.querySelectorAll('[data-like]').forEach((b) => {
        b.onclick = () => {
          const post = park.socialFeed.find((x) => x.id === b.dataset.like);
          if (post) { post.liked = !post.liked; post.likes += post.liked ? 1 : -1; openModal('social'); }
        };
      });
      body.querySelectorAll('[data-find-post-v]').forEach((b) => {
        b.onclick = () => {
          const v = park.visitors.find((x) => x.id === b.dataset.findPostV);
          if (v) { focusWorld(v.fx, v.fy); state.inspector = { kind: 'visitor', id: v.id }; closeModal(); renderInspector(); }
        };
      });
    } else if (kind === 'visitors') {
      const capInfo = computeParkGuestCapacity(park);
      const fillPct = Math.min(100, Math.round((park.visitors.length / Math.max(1, capInfo.effectiveCap)) * 100));
      setHeader('🐕', 'sky', `Visiting Dogs & Owners`, `${park.visitors.length} / ${capInfo.effectiveCap} guests • ${theme.name}`);

      const profileById = new Map((park.guestProfiles || []).map((gp) => [gp.profileId, gp]));
      const activeFilter = uiFilters.visitorFilter || 'ALL';
      const limit = Math.max(25, Number(uiFilters.visitorLimit) || 25);

      const getStrikes = (v) => {
        const prof = profileById.get(v.profileId);
        return prof ? recentFinesCount(prof, state.dayNumber) : (v.weeklyFineCount || 0);
      };
      const matchesFilter = (v, flt) => {
        if (flt === 'PLAYING') return v.activity === 'PLAYING' || v.activity === 'DRINKING' || v.activity === 'RESTING';
        if (flt === 'QUEUING') return v.activity === 'QUEUING';
        if (flt === 'ROAMING') return v.activity === 'ROAMING' || v.activity === 'WALKING_TO' || v.activity === 'LEAVING';
        if (flt === 'FINED') return getStrikes(v) > 0 || !!v.permanentDoubleEntry;
        return true;
      };

      const counts = {
        ALL: park.visitors.length,
        PLAYING: park.visitors.filter((v) => matchesFilter(v, 'PLAYING')).length,
        QUEUING: park.visitors.filter((v) => matchesFilter(v, 'QUEUING')).length,
        ROAMING: park.visitors.filter((v) => matchesFilter(v, 'ROAMING')).length,
        FINED: park.visitors.filter((v) => matchesFilter(v, 'FINED')).length
      };
      const filteredVisitors = park.visitors.filter((v) => matchesFilter(v, activeFilter));
      const visibleVisitors = filteredVisitors.slice(0, limit);

      const nextGrowthHint = (() => {
        if (capInfo.isThrottledBySetting) {
          const presetLabel = CROWD_SIZE_PRESETS[capInfo.preset] ? CROWD_SIZE_PRESETS[capInfo.preset].label : capInfo.preset;
          return `<span>Capped by Settings (<strong>${escapeHtml(presetLabel)}</strong> • Park potential: ${capInfo.potentialCap})</span><button class="ui-btn gold" id="btn-crowd-open-settings">⚙ Crowd Settings</button>`;
        }
        if (capInfo.potentialCap >= CROWD_HARD_MAX_CAP) {
          return '<span>🎉 Maximum 120-guest Mega-Park capacity reached!</span>';
        }
        const hints = [];
        if (capInfo.nextMilestone) {
          hints.push(`Reach ${formatBarksRating(capInfo.nextMilestone.stars)} (${capInfo.nextMilestone.title})`);
        }
        if (capInfo.plotCount < 9) {
          hints.push('unlock land plots (+4 each)');
        }
        if (capInfo.structureBonus < 20) {
          hints.push('build attractions (+1 each)');
        }
        return `<span>Grow capacity: ${escapeHtml(hints.join(' • '))}</span>`;
      })();

      const capCardHtml = `
        <div class="fg-card crowd-cap-card" id="crowd-capacity-summary">
          <div class="fg-row">
            <strong>🐾 Park Crowd Capacity</strong>
            <span class="pill-badge ${fillPct >= 90 ? 'gold' : 'sky'}">${park.visitors.length} / ${capInfo.effectiveCap} guests (${fillPct}%)</span>
          </div>
          <div class="crowd-cap-bar-track" aria-label="Crowd fill ${fillPct}%">
            <div class="crowd-cap-bar-fill" style="width:${fillPct}%"></div>
          </div>
          <div class="fg-tier-pills">
            <span class="fg-tier-pill">Base +${capInfo.base}</span>
            <span class="fg-tier-pill owned">Barks Rating +${capInfo.ratingBonus}</span>
            <span class="fg-tier-pill">🗺 Plots +${capInfo.plotBonus} (${capInfo.plotCount}/9)</span>
            <span class="fg-tier-pill">🎡 Structures +${capInfo.structureBonus}</span>
          </div>
          <div class="fg-reason-bar crowd-cap-hint">${nextGrowthHint}</div>
        </div>
        <div class="fg-filter-strip" id="visitor-filter-strip">
          <button class="fg-filter-chip ${activeFilter === 'ALL' ? 'active' : ''}" data-vfilter="ALL">All (${counts.ALL})</button>
          <button class="fg-filter-chip ${activeFilter === 'PLAYING' ? 'active' : ''}" data-vfilter="PLAYING">Playing (${counts.PLAYING})</button>
          <button class="fg-filter-chip ${activeFilter === 'QUEUING' ? 'active' : ''}" data-vfilter="QUEUING">Queuing (${counts.QUEUING})</button>
          <button class="fg-filter-chip ${activeFilter === 'ROAMING' ? 'active' : ''}" data-vfilter="ROAMING">Roaming (${counts.ROAMING})</button>
          <button class="fg-filter-chip gold ${activeFilter === 'FINED' ? 'active' : ''}" data-vfilter="FINED">Fined (${counts.FINED})</button>
        </div>`;

      const listHtml = park.visitors.length === 0
        ? '<p>Waiting for dogs to arrive at the Entrance Gate!</p>'
        : (filteredVisitors.length === 0
          ? '<p>No guests match this activity filter right now.</p>'
          : visibleVisitors.map((v) => {
            const prof = profileById.get(v.profileId);
            const strikes = prof ? recentFinesCount(prof, state.dayNumber) : (v.weeklyFineCount || 0);
            const hasDoubleEntry = !!(v.permanentDoubleEntry || (prof && prof.permanentDoubleEntry));
            const happyPct = Math.round(clampPct(typeof v.happiness === 'number' && Number.isFinite(v.happiness) ? v.happiness : 75));
            const waitPart = v.activity === 'QUEUING' ? ` • Wait ${Math.max(0, Math.round(Number(v.queueWaitSec) || 0))}s` : '';
            return `
            <div class="fg-card">
              <div class="fg-row"><strong>🐾 ${escapeHtml(v.dogName)} (${escapeHtml(v.breed)})</strong>
                <div>${hasDoubleEntry ? '<span class="pill-badge gold">2× Entry</span> ' : ''}${strikes > 0 ? `<span class="pill-badge ${strikes >= 3 ? 'coral' : 'gold'}">${strikes}/4 fines</span> ` : ''}<span class="pill-badge sky">${escapeHtml(v.activity)}</span></div>
              </div>
              <div class="fg-row"><span>Owner: ${escapeHtml(v.ownerName)} • Happy ${happyPct}% • Fun ${Math.round(clampPct(v.fun))}%${waitPart}</span><button class="ui-btn" data-jump-v="${escapeHtml(v.id)}">🎯 Find</button></div>
            </div>`;
          }).join(''));

      const showMoreHtml = filteredVisitors.length > visibleVisitors.length
        ? `<div class="crowd-pagination-row"><button class="ui-btn gold" id="btn-visitors-show-more">Show More (${visibleVisitors.length} of ${filteredVisitors.length} shown)</button></div>`
        : '';

      body.innerHTML = capCardHtml + listHtml + showMoreHtml;

      const openSettingsBtn = document.getElementById('btn-crowd-open-settings');
      if (openSettingsBtn) {
        openSettingsBtn.onclick = () => openModal('settings');
      }
      body.querySelectorAll('[data-vfilter]').forEach((b) => {
        b.onclick = () => {
          uiFilters.visitorFilter = b.dataset.vfilter || 'ALL';
          uiFilters.visitorLimit = 25;
          openModal('visitors');
        };
      });
      const showMoreBtn = document.getElementById('btn-visitors-show-more');
      if (showMoreBtn) {
        showMoreBtn.onclick = () => {
          uiFilters.visitorLimit = limit + 25;
          openModal('visitors');
        };
      }
      body.querySelectorAll('[data-jump-v]').forEach((b) => {
        b.onclick = () => {
          const v = park.visitors.find((x) => x.id === b.dataset.jumpV);
          if (v) { focusWorld(v.fx, v.fy); state.inspector = { kind: 'visitor', id: v.id }; closeModal(); renderInspector(); }
        };
      });
    } else if (kind === 'banned') {
      const bannedList = park.bannedGuests || [];
      const bannedIdSet = new Set(bannedList.map((r) => r.profileId));
      const inParkIds = new Set((park.visitors || []).map((v) => v.profileId));
      const appeals = bannedList.filter((r) => !!r.activeAppeal);
      const waiting = bannedList.filter((r) => !r.activeAppeal);
      const totalCollected = (park.totalFinesCollected || 0) + (park.totalBanFeesCollected || 0);
      const profiles = park.guestProfiles || [];
      const watchlist = profiles
        .filter((gp) => !bannedIdSet.has(gp.profileId))
        .map((gp) => ({ gp, strikes: recentFinesCount(gp, state.dayNumber) }))
        .filter((item) => item.strikes > 0)
        .sort((a, b) => (b.strikes - a.strikes) || ((b.gp.totalFinesCount || 0) - (a.gp.totalFinesCount || 0)));
      const profileOffensesSum = profiles.reduce((acc, gp) => acc + (gp.totalFinesCount || 0), 0);
      const bannedOffensesSum = bannedList.reduce((acc, r) => acc + (r.lifetimeOffensesCount || r.offensesCount || 0), 0);
      const totalOffenses = Math.max(profileOffensesSum, bannedOffensesSum);
      setHeader('⚖', 'coral', 'Offense Tracker & Banned List', `${theme.name} • 4 litter offenses in 7 days triggers an automatic ban`);

      const renderOffenseStrip = (weeklyStrikes, lifetimeOffenses, timesBanned, offenseDays, isWatch) => {
        const clamped = Math.max(0, Math.min(4, weeklyStrikes));
        let pips = '';
        for (let k = 0; k < 4; k++) {
          const cls = k < clamped ? (clamped >= 3 ? 'danger' : 'warn') : '';
          pips += `<span class="strike-pip ${cls}"></span>`;
        }
        const days = Array.isArray(offenseDays) ? offenseDays.slice(-6) : [];
        const startNum = Math.max(1, lifetimeOffenses - days.length + 1);
        const chipsHtml = days.length > 0
          ? `<div class="offense-chips">${days.map((d, idx) => `<span class="offense-chip ${isWatch ? 'watch' : ''}">#${startNum + idx} D${Math.max(1, Math.round(Number(d) || 1))}</span>`).join('')}</div>`
          : '';
        return `
          <div class="offense-strip">
            <div class="offense-strip-top">
              <div class="strike-pips" aria-label="${clamped} of 4 weekly strikes">${pips}<span class="offense-meta" style="margin-left:4px">${clamped}/4 7-Day Strikes</span></div>
              <span class="offense-meta">Offenses: <strong>${Number(lifetimeOffenses) || 0}</strong>${timesBanned > 0 ? ` • Bans: <strong>${Number(timesBanned) || 0}×</strong>` : ''}</span>
            </div>
            ${chipsHtml}
          </div>`;
      };

      let html = `
        <div class="banned-summary-grid">
          <div class="banned-stat-card">
            <span class="banned-stat-label">Total Offenses</span>
            <span class="banned-stat-value sky">${totalOffenses}</span>
          </div>
          <div class="banned-stat-card">
            <span class="banned-stat-label">Watchlist</span>
            <span class="banned-stat-value gold">${watchlist.length}</span>
          </div>
          <div class="banned-stat-card">
            <span class="banned-stat-label">Banned</span>
            <span class="banned-stat-value coral">${bannedList.length}</span>
          </div>
          <div class="banned-stat-card">
            <span class="banned-stat-label">Fines &amp; Fees</span>
            <span class="banned-stat-value green">$${totalCollected}</span>
          </div>
        </div>`;

      if (bannedList.length === 0 && watchlist.length === 0) {
        html += `
          <div class="fg-card banned-empty">
            <strong>Clean park record — zero offenses!</strong>
            <div class="fg-meta">Guests who walk away without scooping after their dog are automatically fined <strong>$15</strong> (doubling on repeat same-day offenses) and tracked on the Active Watchlist. Anyone fined <strong>4 times in a rolling 7-day week</strong> is escorted out and added to the Banned List.</div>
          </div>`;
      } else {
        if (appeals.length > 0) {
          html += `<strong>Pending Re-Entry Appeals (${appeals.length})</strong>`;
          for (const rec of appeals) {
            const app = rec.activeAppeal;
            const safeBaseOffer = Math.max(5, Math.round(Number(app.baseOffer) || 35));
            const maxReq = safeBaseOffer + ENFORCEMENT.MAX_EXTRA_REQUEST;
            const pInfo = getPersonaInfo(rec.ownerPersona);
            const prof = profiles.find((gp) => gp.profileId === rec.profileId);
            const lifetime = Math.max(rec.lifetimeOffensesCount || rec.offensesCount || 4, prof ? (prof.totalFinesCount || 0) : 0);
            const days = (rec.offenseDays && rec.offenseDays.length > 0) ? rec.offenseDays : (prof ? prof.offenseDays : []);
            const bans = Math.max(rec.timesBanned || 1, prof ? (prof.timesBanned || 0) : 1);
            const canDoubleEntry = bans >= ENFORCEMENT.DOUBLE_ENTRY_BAN_THRESHOLD && !(prof && prof.permanentDoubleEntry);
            const doubleOddsPct = Math.round(calculateDoubleEntryOdds(park.rating, rec.ownerPersona) * 100);
            const col = colorForName(rec.ownerName);
            const safeProfileId = escapeHtml(rec.profileId);
            const safeOwner = escapeHtml(rec.ownerName);
            const safeDog = escapeHtml(rec.dogName);
            const safeBreed = escapeHtml(rec.breed);
            const safePersona = escapeHtml(rec.ownerPersona);
            html += `
              <div class="appeal-card" data-appeal-card="${safeProfileId}" data-base="${safeBaseOffer}" data-max="${maxReq}" data-persona="${safePersona}">
                <div class="fg-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="fg-avatar-wrap" style="background:${col}24;color:${col};border-color:${col}66">${escapeHtml(firstGlyph(rec.ownerName, 'G'))}<span class="paw-sub">🐾</span></div>
                    <div>
                      <strong>${safeOwner} &amp; ${safeDog}</strong>
                      <div class="fg-meta">${safeBreed} • ${escapeHtml(pInfo.label)} • Banned Day ${Number(rec.bannedDay) || 1}</div>
                    </div>
                  </div>
                  <span class="pill-badge gold">Offers $${safeBaseOffer}</span>
                </div>
                ${renderOffenseStrip(rec.offensesCount || 4, lifetime, bans, days, false)}
                <div class="appeal-quote">"${escapeHtml(app.message)}"</div>
                <div class="neg-panel">
                  <div class="ui-row">
                    <span>Your Re-Entry Fee: <strong class="neg-fee-val">$${safeBaseOffer}</strong></span>
                    <span class="odds-pill high neg-odds-pill">100% Likely</span>
                  </div>
                  <div class="odds-bar"><div class="odds-bar-fill neg-odds-fill" style="width:100%;background:#4ade80"></div></div>
                  <div class="neg-slider-row">
                    <button type="button" class="neg-step-btn neg-minus" disabled>−$5</button>
                    <input type="range" class="neg-slider" min="${safeBaseOffer}" max="${maxReq}" step="${ENFORCEMENT.COUNTER_OFFER_STEP}" value="${safeBaseOffer}" aria-label="Requested re-entry fee for ${safeOwner}">
                    <button type="button" class="neg-step-btn neg-plus">+$5</button>
                  </div>
                  ${canDoubleEntry ? `
                  <label class="neg-double-row">
                    <input type="checkbox" class="neg-double-entry" aria-label="Permanently double entry fee for ${safeOwner}">
                    <div class="neg-double-copy">
                      <strong>3-Ban Penalty: Permanently Double Entry Fee (2×)</strong>
                      <span>Charges $${park.admissionFee * 2}/visit forever • +20% pet cleanup diligence • ~${doubleOddsPct}% base odds • Refusal = 2-day wait</span>
                    </div>
                  </label>` : ''}
                  <div class="neg-actions-row">
                    <button type="button" class="ui-btn primary neg-submit">Accept $${safeBaseOffer} (100%)</button>
                    <button type="button" class="ui-btn coral neg-decline">Decline</button>
                  </div>
                </div>
              </div>`;
          }
        }

        if (waiting.length > 0) {
          html += `<strong>Currently Banned (${waiting.length})</strong>`;
          for (const rec of waiting) {
            const pInfo = getPersonaInfo(rec.ownerPersona);
            const prof = profiles.find((gp) => gp.profileId === rec.profileId);
            const lifetime = Math.max(rec.lifetimeOffensesCount || rec.offensesCount || 4, prof ? (prof.totalFinesCount || 0) : 0);
            const days = (rec.offenseDays && rec.offenseDays.length > 0) ? rec.offenseDays : (prof ? prof.offenseDays : []);
            const bans = Math.max(rec.timesBanned || 1, prof ? (prof.timesBanned || 0) : 1);
            const waitDays = daysUntilAppealEligible(rec, state.dayNumber);
            const col = colorForName(rec.ownerName);
            const safeProfileId = escapeHtml(rec.profileId);
            let badgeText = 'BANNED';
            let statusLine = 'Eligible for appeal — waiting for guest submission...';
            let statusCls = 'sky';
            if (rec.needsEscalationDecision) {
              badgeText = '4TH BAN • ACTION';
              statusLine = 'Awaiting your sentencing choice (1-Year vs Lifetime Ban).';
              statusCls = 'gold';
            } else if (rec.sentenceType === 'LIFETIME') {
              badgeText = 'LIFETIME BAN';
              statusLine = 'Permanent Lifetime Ban — ineligible for appeals.';
              statusCls = 'coral';
            } else if (rec.sentenceType === 'ONE_YEAR') {
              const remYear = Math.max(1, (rec.banExpiresDay || (rec.bannedDay + 365)) - state.dayNumber);
              badgeText = `1-YEAR (${remYear}d left)`;
              statusLine = `1-Year Ban active — no appeals allowed (${remYear} days left).`;
              statusCls = 'gold';
            } else if (waitDays > 0 && rec.lastRejectionReason === 'DOUBLE_ENTRY') {
              badgeText = `2× REFUSED • ${waitDays}D`;
              statusLine = `Refused 2× Entry • Appeal eligible in ${waitDays} day${waitDays === 1 ? '' : 's'}.`;
              statusCls = 'gold';
            } else if (waitDays > 0) {
              badgeText = `1-WK MIN • ${waitDays}D`;
              statusLine = `1-Week Min Ban • Appeal eligible in ${waitDays} day${waitDays === 1 ? '' : 's'}.`;
              statusCls = 'sky';
            }
            html += `
              <div class="fg-card ${rec.needsEscalationDecision ? 'warn' : ''}">
                <div class="fg-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="fg-avatar-wrap" style="background:${col}24;color:${col};border-color:${col}66">${escapeHtml(firstGlyph(rec.ownerName, 'G'))}<span class="paw-sub">🐾</span></div>
                    <div>
                      <strong>${escapeHtml(rec.ownerName)} &amp; ${escapeHtml(rec.dogName)}</strong>
                      <div class="fg-meta">${escapeHtml(rec.breed)} • ${escapeHtml(pInfo.label)} • Banned Day ${Number(rec.bannedDay) || 1} • $${Number(rec.totalFinesPaid) || 0} paid</div>
                    </div>
                  </div>
                  <span class="pill-badge coral">${badgeText}</span>
                </div>
                ${renderOffenseStrip(rec.offensesCount || 4, lifetime, bans, days, false)}
                <div class="fg-row">
                  <span class="pill-badge ${statusCls}">${statusLine}</span>
                  ${rec.needsEscalationDecision
                    ? `<button type="button" class="ui-btn gold" data-sentence-open="${safeProfileId}">Choose Sentence</button>`
                    : `<button type="button" class="ui-btn" data-pardon="${safeProfileId}">Lift Ban ($0)</button>`}
                </div>
              </div>`;
          }
        }

        if (watchlist.length > 0) {
          html += `<strong>Active Offense Watchlist (${watchlist.length})</strong>`;
          for (const { gp, strikes } of watchlist) {
            const pInfo = getPersonaInfo(gp.ownerPersona);
            const inPark = inParkIds.has(gp.profileId);
            const liveV = inPark ? (park.visitors || []).find((v) => v.profileId === gp.profileId) : null;
            const col = colorForName(gp.ownerName);
            html += `
              <div class="watchlist-card">
                <div class="fg-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="fg-avatar-wrap" style="background:${col}24;color:${col};border-color:${col}66">${escapeHtml(firstGlyph(gp.ownerName, 'G'))}<span class="paw-sub">🐾</span></div>
                    <div>
                      <strong>${escapeHtml(gp.ownerName)} &amp; ${escapeHtml(gp.dogName)}</strong>
                      <div class="fg-meta">${escapeHtml(gp.breed)} • ${escapeHtml(pInfo.label)} • $${Number(gp.totalFinesPaid) || 0} fines paid</div>
                    </div>
                  </div>
                  <div style="display:flex;gap:4px;align-items:center">
                    ${inPark ? '<span class="pill-badge green">In Park</span>' : ''}
                    <span class="pill-badge ${strikes >= 3 ? 'coral' : 'gold'}">${strikes}/4 Strikes</span>
                  </div>
                </div>
                ${renderOffenseStrip(strikes, gp.totalFinesCount || strikes, gp.timesBanned || 0, gp.offenseDays || gp.fineDays || [], true)}
                ${liveV ? `<div class="fg-row"><span class="fg-meta">Currently ${escapeHtml(String(liveV.activity || 'ROAMING').toLowerCase().replace('_', ' '))}</span><button type="button" class="ui-btn" data-find-watch="${escapeHtml(liveV.id)}">🎯 Find</button></div>` : ''}
              </div>`;
          }
        }
      }

      body.innerHTML = html;

      body.querySelectorAll('[data-find-watch]').forEach((b) => {
        b.onclick = () => {
          const v = park.visitors.find((x) => x.id === b.dataset.findWatch);
          if (v) { focusWorld(v.fx, v.fy); state.inspector = { kind: 'visitor', id: v.id }; closeModal(); renderInspector(); }
        };
      });

      body.querySelectorAll('[data-appeal-card]').forEach((card) => {
        const profileId = card.dataset.appealCard;
        const baseOffer = Number(card.dataset.base);
        const maxReq = Number(card.dataset.max);
        const persona = card.dataset.persona;
        const slider = card.querySelector('.neg-slider');
        const minusBtn = card.querySelector('.neg-minus');
        const plusBtn = card.querySelector('.neg-plus');
        const feeVal = card.querySelector('.neg-fee-val');
        const oddsPill = card.querySelector('.neg-odds-pill');
        const oddsFill = card.querySelector('.neg-odds-fill');
        const submitBtn = card.querySelector('.neg-submit');
        const declineBtn = card.querySelector('.neg-decline');
        const doubleCheck = card.querySelector('.neg-double-entry');

        const syncNegotiation = (val) => {
          const clamped = Math.max(baseOffer, Math.min(maxReq, Math.round(val / 5) * 5));
          slider.value = String(clamped);
          const reqDouble = !!(doubleCheck && doubleCheck.checked);
          const odds = calculateCombinedAppealOdds(baseOffer, clamped, park.rating, persona, reqDouble);
          const pct = Math.round(odds * 100);
          feeVal.textContent = `$${clamped}`;
          minusBtn.disabled = clamped <= baseOffer;
          plusBtn.disabled = clamped >= maxReq;
          oddsFill.style.width = `${pct}%`;
          oddsPill.classList.remove('high', 'mid', 'low');
          if (pct >= 55) {
            oddsPill.classList.add('high');
            oddsFill.style.background = '#4ade80';
          } else if (pct >= 28) {
            oddsPill.classList.add('mid');
            oddsFill.style.background = '#f4b942';
          } else {
            oddsPill.classList.add('low');
            oddsFill.style.background = '#e85d56';
          }
          if (!reqDouble && clamped === baseOffer) {
            oddsPill.textContent = '100% Guaranteed';
            submitBtn.textContent = `Accept $${clamped} (100%)`;
          } else if (reqDouble) {
            oddsPill.textContent = `${pct}% Odds (2× Entry)`;
            submitBtn.textContent = `Propose $${clamped} + 2× Entry (${pct}%)`;
          } else {
            oddsPill.textContent = `${pct}% Odds`;
            submitBtn.textContent = `Request $${clamped} (${pct}% odds)`;
          }
        };

        slider.oninput = () => syncNegotiation(Number(slider.value));
        minusBtn.onclick = () => syncNegotiation(Number(slider.value) - ENFORCEMENT.COUNTER_OFFER_STEP);
        plusBtn.onclick = () => syncNegotiation(Number(slider.value) + ENFORCEMENT.COUNTER_OFFER_STEP);
        if (doubleCheck) doubleCheck.onchange = () => syncNegotiation(Number(slider.value));
        submitBtn.onclick = () => {
          const res = resolveAppealOffer(park, profileId, Number(slider.value), !!(doubleCheck && doubleCheck.checked));
          showToast(res.message);
          saveState(true);
          updateHud();
          openModal('banned');
        };
        declineBtn.onclick = () => {
          declineAppeal(park, profileId);
          showToast('Appeal declined — guest stays banned.');
          saveState(true);
          updateHud();
          openModal('banned');
        };
        syncNegotiation(baseOffer);
      });

      body.querySelectorAll('[data-pardon]').forEach((btn) => {
        btn.onclick = () => {
          const rec = pardonBannedGuest(park, btn.dataset.pardon);
          if (rec) showToast(`Lifted ban for ${rec.ownerName} & ${rec.dogName}.`);
          saveState(true);
          updateHud();
          openModal('banned');
        };
      });
      body.querySelectorAll('[data-sentence-open]').forEach((btn) => {
        btn.onclick = () => {
          park.pendingBanEscalationProfileId = btn.dataset.sentenceOpen;
          pauseForDecisionModal('fourthBanEscalation');
        };
      });
    } else if (kind === 'gallery') {
      state.unreadPhotos = 0;
      updateHud();
      setHeader('🖼', 'sky', `BarkCam Album (${state.savedPhotos.length})`, `${theme.name} • Captured park snapshots`);
      body.innerHTML = state.savedPhotos.length === 0
        ? '<p>Tap 📷 Cam on the Side Rail to snap photos of dogs zooming down rides!</p>'
        : `<div class="photo-gallery-grid">${state.savedPhotos.map((ph) => {
          const safePhotoId = escapeHtml(ph.id);
          const safeUrl = sanitizePhotoDataUrl(ph.dataUrl);
          return `
          <div class="photo-thumb-card" data-photo-card="${safePhotoId}">
            ${safeUrl ? `<div class="photo-thumb-img-slot" data-photo-img-slot="${safePhotoId}"></div>` : '<div class="photo-thumb-missing" style="padding:18px;text-align:center;font-size:11px;color:#a7c4b5">Image unavailable</div>'}
            <div class="photo-thumb-meta">
              <strong>${escapeHtml(ph.caption)}</strong>
              <div class="ui-row" data-photo-actions="${safePhotoId}">
                <button class="ui-btn" data-share-ph="${safePhotoId}">💬 Post</button>
              </div>
            </div>
          </div>`;
        }).join('')}</div>`;
      body.querySelectorAll('[data-photo-card]').forEach((cardEl) => {
        const ph = state.savedPhotos.find((x) => x.id === cardEl.dataset.photoCard);
        const safeUrl = ph ? sanitizePhotoDataUrl(ph.dataUrl) : null;
        if (!ph || !safeUrl) return;
        const imgSlot = cardEl.querySelector('[data-photo-img-slot]');
        if (imgSlot) {
          const img = document.createElement('img');
          img.src = safeUrl;
          img.alt = String(ph.caption || 'BarkCam Snapshot');
          imgSlot.appendChild(img);
        }
        const actionsRow = cardEl.querySelector('[data-photo-actions]');
        if (actionsRow) {
          const safeDay = Math.max(1, Math.trunc(Number(ph.day) || 1));
          const dlLink = document.createElement('a');
          dlLink.className = 'ui-btn primary';
          dlLink.href = safeUrl;
          dlLink.download = `barkitect-day${safeDay}.png`;
          dlLink.style.textDecoration = 'none';
          dlLink.textContent = '⬇ Save';
          actionsRow.insertBefore(dlLink, actionsRow.firstChild);
        }
      });
      body.querySelectorAll('[data-share-ph]').forEach((b) => {
        b.onclick = () => {
          const ph = state.savedPhotos.find((x) => x.id === b.dataset.sharePh);
          if (ph) {
            park.socialFeed.unshift({ id: uid('post'), author: 'Park BarkCam Official', text: ph.caption, likes: 22, liked: false, day: state.dayNumber, photoData: sanitizePhotoDataUrl(ph.dataUrl) });
            showToast('Shared photo to BarkFeed!');
            openModal('social');
          }
        };
      });
    } else if (kind === 'analytics') {
      const hist = park.history || [];
      const monthlyHist = Array.isArray(park.monthlySummaryHistory) ? park.monthlySummaryHistory : [];
      const activeTab = uiFilters.analyticsTab === 'monthly' ? 'monthly' : 'daily';
      setHeader(
        '📈',
        'sky',
        '30-Day Park Analytics',
        `${theme.name} • ${activeTab === 'monthly' ? `${monthlyHist.length} archived monthly report${monthlyHist.length === 1 ? '' : 's'}` : 'Daily operating revenue, expenses & net profit'}`
      );

      let tabContentHtml = '';
      if (activeTab === 'monthly') {
        if (monthlyHist.length === 0) {
          const daysIntoMonth = ((Math.max(1, state.dayNumber) - 1) % ENFORCEMENT.DAYS_PER_MONTH) + 1;
          tabContentHtml = `
            <div class="ui-card" id="monthly-archive-empty">
              <strong>No Monthly Reports Archived Yet</strong>
              <p style="margin:6px 0 0;color:#a7c4b5;font-size:12px">Your first consolidated monthly report generates automatically at the end of Day ${ENFORCEMENT.DAYS_PER_MONTH}. Currently on Day ${daysIntoMonth} of ${ENFORCEMENT.DAYS_PER_MONTH}.</p>
            </div>`;
        } else {
          const selectedIdx = Math.max(0, Math.min(monthlyHist.length - 1, Number(uiFilters.selectedMonthlyIdx) || 0));
          const selectedSum = monthlyHist[selectedIdx];
          tabContentHtml = `
            <div class="fg-filter-strip" id="monthly-archive-selector" role="tablist" aria-label="Archived monthly reports">
              ${monthlyHist.map((m, idx) => {
                const mNum = Math.max(1, Math.round(Number(m.monthNumber) || (monthlyHist.length - idx)));
                const isSel = idx === selectedIdx;
                return `<button type="button" class="fg-filter-chip ${isSel ? 'active' : ''}" role="tab" aria-selected="${isSel ? 'true' : 'false'}" data-month-idx="${idx}">Month ${mNum} (D${Number(m.startDay) || 1}–${Number(m.endDay) || 30})</button>`;
              }).join('')}
            </div>
            <div id="monthly-archive-detail">
              ${renderMonthlySummaryCardsHtml(selectedSum)}
            </div>`;
        }
      } else if (hist.length === 0) {
        tabContentHtml = '<div class="ui-card"><p style="margin:0;color:#a7c4b5">Complete Day 1 to record your first daily analytics report.</p></div>';
      } else {
        const orderedHist = [...hist].sort((a, b) => (Number(b.day) || 0) - (Number(a.day) || 0));
        const totalRev = orderedHist.reduce((acc, h) => acc + Math.max(0, Math.round(Number(h.revenue) || 0)), 0);
        const totalOpExp = orderedHist.reduce((acc, h) => acc + Math.max(0, Math.round(Number(typeof h.opExpense === 'number' ? h.opExpense : h.expense) || 0)), 0);
        const totalNet = totalRev - totalOpExp;
        const avgNet = Math.round(totalNet / orderedHist.length);
        const totalBuilds = orderedHist.reduce((acc, h) => acc + Math.max(0, Math.round(Number(h.builds) || 0)), 0);
        const trackedAdmDays = orderedHist.filter((h) => typeof h.admissions === 'number' && Number.isFinite(h.admissions));
        const admSummaryText = trackedAdmDays.length === 0
          ? 'Admissions: Legacy days only'
          : (trackedAdmDays.length === orderedHist.length
            ? `Admissions: ${trackedAdmDays.reduce((a, h) => a + Math.max(0, Math.round(h.admissions)), 0).toLocaleString()}`
            : `Admissions: ${trackedAdmDays.reduce((a, h) => a + Math.max(0, Math.round(h.admissions)), 0).toLocaleString()} (${trackedAdmDays.length}/${orderedHist.length}d tracked)`);
        const trackedQueueDays = orderedHist.filter((h) => typeof h.queueAbandonments === 'number' && Number.isFinite(h.queueAbandonments));
        const queueSummaryText = trackedQueueDays.length === 0
          ? 'Queue metrics: Not tracked in older saves'
          : (() => {
            const totalAb = trackedQueueDays.reduce((a, h) => a + Math.max(0, Math.round(h.queueAbandonments)), 0);
            const totalEx = trackedQueueDays.reduce((a, h) => a + (typeof h.earlyExits === 'number' && Number.isFinite(h.earlyExits) ? Math.max(0, Math.round(h.earlyExits)) : 0), 0);
            const suffix = trackedQueueDays.length === orderedHist.length ? '' : ` (${trackedQueueDays.length}/${orderedHist.length}d tracked)`;
            return `Left Queue: ${totalAb.toLocaleString()} • Early Exits: ${totalEx.toLocaleString()}${suffix}`;
          })();
        const maxVal = Math.max(100, ...orderedHist.map((h) => Math.max(
          Number(h.revenue) || 0,
          Number(typeof h.opExpense === 'number' ? h.opExpense : h.expense) || 0
        )));

        const summaryHtml = `
          <div class="fg-card" id="analytics-period-summary">
            <div class="fg-row">
              <strong>${orderedHist.length}-Day Summary (Newest First)</strong>
              <span class="pill-badge ${totalNet >= 0 ? 'green' : 'coral'}">${formatSignedCash(totalNet)} Net</span>
            </div>
            <div class="banned-summary-grid" style="margin-top:6px">
              <div class="banned-stat-card"><span class="banned-stat-label">Total Rev</span><span class="banned-stat-value green">$${totalRev.toLocaleString()}</span></div>
              <div class="banned-stat-card"><span class="banned-stat-label">Op. Exp</span><span class="banned-stat-value coral">$${totalOpExp.toLocaleString()}</span></div>
              <div class="banned-stat-card"><span class="banned-stat-label">Avg Net/Day</span><span class="banned-stat-value ${avgNet >= 0 ? 'green' : 'coral'}">${formatSignedCash(avgNet)}</span></div>
              <div class="banned-stat-card"><span class="banned-stat-label">Capital</span><span class="banned-stat-value sky">$${totalBuilds.toLocaleString()}</span></div>
            </div>
            <div class="fg-meta" style="margin-top:4px">${escapeHtml(admSummaryText)} • ${escapeHtml(queueSummaryText)} • Guest counts labeled "at close" reflect end-of-day headcount</div>
          </div>`;

        const rowsHtml = orderedHist.map((h) => {
          const dayNum = Math.max(1, Math.round(Number(h.day) || 1));
          const revNum = Math.max(0, Math.round(Number(h.revenue) || 0));
          const expNum = Math.max(0, Math.round(Number(typeof h.opExpense === 'number' ? h.opExpense : h.expense) || 0));
          const dayNet = revNum - expNum;
          const bldNum = Math.max(0, Math.round(Number(h.builds) || 0));
          const guestsNum = Math.max(0, Math.round(Number(h.guests) || 0));
          const hasAdmissions = typeof h.admissions === 'number' && Number.isFinite(h.admissions);
          const guestLabel = hasAdmissions
            ? `${Math.max(0, Math.round(h.admissions))} admitted • ${guestsNum} at close`
            : `${guestsNum} at close`;
          const hasQueueAb = typeof h.queueAbandonments === 'number' && Number.isFinite(h.queueAbandonments);
          const hasEarlyEx = typeof h.earlyExits === 'number' && Number.isFinite(h.earlyExits);
          const queueLabel = (hasQueueAb || hasEarlyEx)
            ? `Left Queue: ${hasQueueAb ? Math.max(0, Math.round(h.queueAbandonments)) : '—'} • Early Exits: ${hasEarlyEx ? Math.max(0, Math.round(h.earlyExits)) : '—'}`
            : 'Queue metrics: —';
          const ratingStr = escapeHtml(formatBarksRating(Number.isFinite(Number(h.rating)) ? Number(h.rating) : 1.0));
          return `
          <div class="ui-card" data-analytics-day="${dayNum}">
            <div class="ui-row">
              <strong>Day ${dayNum}</strong>
              <span class="pill-badge ${dayNet >= 0 ? 'green' : 'coral'}">${formatSignedCash(dayNet)} Net</span>
            </div>
            <div class="fg-meta">${ratingStr} • ${escapeHtml(guestLabel)} • ${escapeHtml(queueLabel)}</div>
            <div>Rev $${revNum.toLocaleString()}</div>
            <div class="stat-bar"><div class="stat-bar-fill" style="width:${clampPct((revNum / maxVal) * 100)}%"></div></div>
            <div>Op. Exp $${expNum.toLocaleString()}${bldNum > 0 ? ` • Capital $${bldNum.toLocaleString()}` : ''}</div>
            <div class="stat-bar"><div class="stat-bar-fill" style="width:${clampPct((expNum / maxVal) * 100)}%;background:#e85d56"></div></div>
          </div>`;
        }).join('');
        tabContentHtml = summaryHtml + rowsHtml;
      }

      body.innerHTML = `
        <div class="fg-seg-tabs" role="tablist" aria-label="Analytics views">
          <button type="button" class="fg-seg-tab ${activeTab === 'daily' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'daily' ? 'true' : 'false'}" data-atab="daily">Daily Log (${hist.length})</button>
          <button type="button" class="fg-seg-tab ${activeTab === 'monthly' ? 'active' : ''}" role="tab" aria-selected="${activeTab === 'monthly' ? 'true' : 'false'}" data-atab="monthly">Monthly Archive (${monthlyHist.length})</button>
        </div>
        ${tabContentHtml}`;

      body.querySelectorAll('[data-atab]').forEach((btn) => {
        btn.onclick = () => {
          uiFilters.analyticsTab = btn.dataset.atab || 'daily';
          openModal('analytics');
        };
      });
      body.querySelectorAll('[data-month-idx]').forEach((btn) => {
        btn.onclick = () => {
          uiFilters.selectedMonthlyIdx = Number(btn.dataset.monthIdx) || 0;
          openModal('analytics');
        };
      });
    } else if (kind === 'install') {
      const isSafari = /Safari/.test(navigator.userAgent) && !/Chrome|Chromium|Edg/.test(navigator.userAgent);
      setHeader('📲', 'gold', 'Install Barkitect Tycoon', 'Fullscreen standalone Progressive Web App with offline play');
      body.innerHTML = `
        <div class="ui-card">
          <strong>Play fullscreen &amp; offline as a standalone PWA!</strong>
          <p style="margin:4px 0;color:#a7c4b5">Install Barkitect Tycoon directly from your browser onto your desktop, tablet, or phone home screen—no app store required.</p>
          ${deferredInstallPrompt ? `<button class="ui-btn primary" id="trigger-pwa-install">📲 Install App Now</button>` : ''}
        </div>
        <div class="ui-card">
          <strong>🌐 Desktop &amp; Mobile Browsers (Chrome, Edge, Brave)</strong>
          <ol style="margin:4px 0 0 18px;padding:0;line-height:1.6">
            <li>Click the <strong>Install App</strong> button above, or click the install icon in your browser's address bar / menu (<strong>⋮</strong>).</li>
            <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
          </ol>
        </div>
        <div class="ui-card">
          <strong>🧭 Safari (iPhone, iPad &amp; Mac)</strong>
          <ol style="margin:4px 0 0 18px;padding:0;line-height:1.6">
            <li>Tap or click the <strong>Share</strong> icon (square with upward arrow).</li>
            <li>Select <strong>Add to Home Screen</strong> (or <strong>Add to Dock</strong> on Mac) and confirm.</li>
          </ol>
        </div>
        ${isSafari ? '<span class="pill-badge gold">Tip: In Safari, use Share → Add to Home Screen</span>' : ''}`;
      if (document.getElementById('trigger-pwa-install')) {
        document.getElementById('trigger-pwa-install').onclick = async () => {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
          deferredInstallPrompt = null;
          closeModal();
          updateHud();
        };
      }
    } else if (kind === 'settings') {
      const pendingAppeals = (park.bannedGuests || []).filter((r) => !!r.activeAppeal).length;
      const bannedTotal = (park.bannedGuests || []).length;
      const tutActive = isTutorialActive();
      const storageLabel = saveController.hasNativeBridge()
        ? 'Unified Android Device Storage (Atomic + Backup)'
        : 'Unified Browser Storage (Primary + Backup)';
      const futureProtected = isFutureSchemaProtected();
      const futureVerNote = initialLoadStatus && initialLoadStatus.foundVersion ? ` (v${initialLoadStatus.foundVersion})` : '';
      const lastSaveText = futureProtected
        ? `Autosave paused • Newer park save${futureVerNote} preserved untouched on this device. Update Barkitect Tycoon to load it.`
        : (lastSavedAtIso
          ? `Last saved: ${new Date(lastSavedAtIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Save #${saveController.getCurrentSeq()}`
          : `Autosave active • Schema v${SaveCore.SCHEMA_VERSION}`);
      const capInfo = computeParkGuestCapacity(park);
      const autoCeiling = resolveCrowdSizeCeiling('AUTO');
      const activeCrowdPreset = capInfo.preset;
      const subBtnCls = (sub) => (tutActive && !TutorialGate.isModalAllowed(sub) ? ' tutorial-locked' : '');
      const extraBtnCls = tutActive ? ' tutorial-locked' : '';
      const isNativeAndroid = Boolean(window.BarkitectNative);
      setHeader('⚙', 'green', 'Park Hub, Camera & Save', `${theme.name} • Day ${state.dayNumber}`);
      body.innerHTML = `
        ${futureProtected ? `<div class="ui-card" style="border-color:rgba(244,185,66,0.6)"><div class="ui-row"><strong style="color:#f4b942">Newer Save Protected${futureVerNote}</strong><span class="pill-badge gold">Update Required</span></div><div style="font-size:11px;color:#f6f4ee;margin-top:4px">A park saved by a newer version of Barkitect Tycoon was found on this device and kept safe. Update the app to load your saved park. Autosave is paused so your progress will not be overwritten.</div></div>` : ''}
        ${tutActive ? `<div class="ui-card" style="border-color:rgba(244,185,66,0.45)"><div class="ui-row"><strong style="color:#f4b942">Guided Tutorial Active (Step ${state.tutorialStep + 1}/${TUTORIAL_STEPS.length})</strong><span class="pill-badge gold">${isTutorialIntroPaused() ? 'Paused' : 'In Progress'}</span></div><div style="font-size:11px;color:#a7c4b5">Touch Controls, Camera, Save Export/Import, and Reset remain unlocked. Closing this menu resumes right where you left off.</div></div>` : ''}
        <div class="ui-row">
          <button class="ui-btn${subBtnCls('inventory')}" data-open-sub="inventory">📦 Inventory</button>
          <button class="ui-btn gold${subBtnCls('prices')}" data-open-sub="prices">🏷 Prices</button>
          <button class="ui-btn${subBtnCls('staffRoster')}" data-open-sub="staffRoster">🪪 Staff</button>
          <button class="ui-btn${subBtnCls('ledger')}" data-open-sub="ledger">📒 Ledger</button>
          <button class="ui-btn${subBtnCls('social')}" data-open-sub="social">💬 Feed</button>
          <button class="ui-btn${subBtnCls('visitors')}" data-open-sub="visitors">🐕 Guests</button>
          <button class="ui-btn ${pendingAppeals > 0 ? 'coral' : ''}${subBtnCls('banned')}" data-open-sub="banned">⚖ Banned${pendingAppeals > 0 ? ` (${pendingAppeals}!)` : bannedTotal > 0 ? ` (${bannedTotal})` : ''}</button>
          <button class="ui-btn${subBtnCls('gallery')}" data-open-sub="gallery">🖼 Photos</button>
          <button class="ui-btn${subBtnCls('analytics')}" data-open-sub="analytics">📊 Stats</button>
          <button class="ui-btn gold${extraBtnCls}" id="hub-photo-mode">📷 BarkCam</button>
          ${isNativeAndroid ? '' : `<button class="ui-btn gold${extraBtnCls}" data-open-sub="install">📲 Install App</button>`}
        </div>
        <div class="ui-card">
          <strong>Camera &amp; Touch Controls</strong>
          <div class="ui-row">
            <button class="ui-btn ${state.oneFingerMode === 'ROTATE' ? 'primary' : ''}" id="set-1f-rot">1-Finger Rotate / 2-Finger Pan</button>
            <button class="ui-btn ${state.oneFingerMode === 'PAN' ? 'primary' : ''}" id="set-1f-pan">1-Finger Pan / 2-Finger Rotate</button>
            <button class="ui-btn ${state.invertRotation ? 'gold' : ''}" id="set-inv-rot">Invert Rotation: ${state.invertRotation ? 'ON' : 'OFF'}</button>
            <button class="ui-btn ${state.goldenHour ? 'gold' : ''}" id="set-golden">Golden Hour: ${state.goldenHour ? 'ON' : 'OFF'}</button>
          </div>
          <div style="font-size:11px;color:#a7c4b5">Pinch with 2 fingers to zoom in either mode.</div>
        </div>
        <div class="ui-card" id="settings-crowd-card">
          <div class="ui-row">
            <strong>Crowd Size &amp; Performance</strong>
            <span class="pill-badge sky">Cap: ${capInfo.effectiveCap} / ${capInfo.potentialCap} potential</span>
          </div>
          <div class="ui-row" style="margin-top:6px">
            <button class="ui-btn ${activeCrowdPreset === 'AUTO' ? 'primary' : ''}" data-crowd-preset="AUTO">Auto (${autoCeiling})</button>
            <button class="ui-btn ${activeCrowdPreset === 'COZY' ? 'primary' : ''}" data-crowd-preset="COZY">Cozy (36)</button>
            <button class="ui-btn ${activeCrowdPreset === 'BUSY' ? 'primary' : ''}" data-crowd-preset="BUSY">Busy (75)</button>
            <button class="ui-btn ${activeCrowdPreset === 'MEGA' ? 'primary' : ''}" data-crowd-preset="MEGA">Mega (120)</button>
          </div>
          <div style="font-size:11px;color:#a7c4b5;margin-top:4px">${escapeHtml((CROWD_SIZE_PRESETS[activeCrowdPreset] || CROWD_SIZE_PRESETS.AUTO).desc)}. Lowering the limit lets extra guests stroll out naturally.</div>
        </div>
        <div class="ui-card">
          <div class="ui-row">
            <strong>Unified Save, Export &amp; Import</strong>
            <span class="pill-badge green">Schema v${SaveCore.SCHEMA_VERSION}</span>
          </div>
          <div style="font-size:11px;color:#a7c4b5;margin-top:2px">${storageLabel}<br/>${lastSaveText}</div>
          <div class="ui-row" style="margin-top:8px">
            <button class="ui-btn gold" id="btn-export-save">⬇ Save &amp; Export (.json)</button>
            <button class="ui-btn" id="btn-import-save">⬆ Import Save (.json)</button>
          </div>
        </div>
        <div class="ui-card">
          <strong>Tutorial &amp; Park Reset</strong>
          <div class="ui-row" style="margin-top:6px">
            <button class="ui-btn gold" id="btn-replay-tutorial">Replay Interactive Tutorial</button>
            <button class="ui-btn coral" id="btn-reset-game">Reset New Park ($0)</button>
          </div>
        </div>`;
      body.querySelectorAll('[data-open-sub]').forEach((b) => {
        b.onclick = () => {
          const sub = b.dataset.openSub;
          if (sub === 'install' && isTutorialActive()) return tutorialLockNotice();
          if (!TutorialGate.isModalAllowed(sub)) return tutorialLockNotice();
          openModal(sub);
        };
      });
      document.getElementById('hub-photo-mode').onclick = () => {
        if (!TutorialGate.isExtraButtonAllowed()) return tutorialLockNotice();
        closeModal();
        enterPhotoMode();
      };
      document.getElementById('set-1f-rot').onclick = () => { state.oneFingerMode = 'ROTATE'; saveState(true); openModal('settings'); };
      document.getElementById('set-1f-pan').onclick = () => { state.oneFingerMode = 'PAN'; saveState(true); openModal('settings'); };
      document.getElementById('set-inv-rot').onclick = () => { state.invertRotation = !state.invertRotation; saveState(true); openModal('settings'); };
      document.getElementById('set-golden').onclick = () => { state.goldenHour = !state.goldenHour; saveState(true); openModal('settings'); };
      body.querySelectorAll('[data-crowd-preset]').forEach((b) => {
        b.onclick = () => {
          const nextPreset = b.dataset.crowdPreset;
          if (!CROWD_SIZE_PRESETS[nextPreset]) return;
          state.crowdSizePreset = nextPreset;
          const updatedCap = computeParkGuestCapacity(park);
          const sentHome = enforceCrowdCapGracefully(park, updatedCap.effectiveCap);
          saveState(true);
          updateHud();
          openModal('settings');
          if (sentHome > 0) {
            showToast(`Crowd limit set to ${CROWD_SIZE_PRESETS[nextPreset].label} — ${sentHome} guest${sentHome === 1 ? '' : 's'} heading to the gate.`);
          }
        };
      });
      document.getElementById('btn-replay-tutorial').onclick = () => {
        const prevTool = state.tool;
        if (rotationController) rotationController.clearSessionIfToolLeft({ kind: 'inspect' });
        PauseManager.syncForToolChange(prevTool, { kind: 'inspect' });
        state.tutorialStep = 0;
        state.tutorialViewStep = 0;
        state.tutorialV2 = true;
        state.tutorialIntroConfirmed = false;
        state.tutorialAwaitingContinue = false;
        state.tutorialCompleteNote = null;
        state.simSpeed = 0;
        state.preBuildSpeed = null;
        state.preMenuSpeed = null;
        state.preDecisionSpeed = null;
        state.tutorialProgress = createFreshTutorialProgress();
        state.dockExpanded = false;
        state.inspector = null;
        state.tool = { kind: 'inspect' };
        state.ghost = null;
        // Preserve claimedTutorialRewards so replaying never double-awards grants
        if (Barkedore) Barkedore.onTutorialReplayed();
        saveState(true);
        closeModal();
        renderInspector();
        updateHud();
        showToast('Tutorial restarted — tap Let\'s Go when ready!');
      };
      document.getElementById('btn-export-save').onclick = () => exportCurrentSave();
      document.getElementById('btn-import-save').onclick = () => requestImportSave();
      document.getElementById('btn-reset-game').onclick = () => openModal('resetConfirm');
    } else if (kind === 'importConfirm') {
      const cand = pendingImportCandidate;
      if (!cand || !cand.summary) {
        closeModal();
        return;
      }
      const sum = cand.summary;
      setHeader('⬆', 'gold', 'Confirm Save Import', cand.displayName || 'Portable Save (.json)');
      body.innerHTML = `
        <div class="ui-card warn">
          <strong>Replace Current Park Progress?</strong>
          <div style="font-size:12px;margin-top:4px;line-height:1.45">
            Importing this save file will <strong>overwrite your current game</strong> immediately. Export your current save first if you want to keep it.
          </div>
        </div>
        <div class="ui-card">
          <div class="ui-row"><strong>${escapeHtml(sum.activeParkName)}</strong><span class="pill-badge green">Day ${Number(sum.dayNumber) || 1}</span></div>
          <div class="ui-row" style="margin-top:6px;font-size:12px;color:#d6ebe0">
            <span>Cash: <strong>$${Number(sum.cash || 0).toLocaleString()}</strong></span>
            <span>Rating: <strong>${escapeHtml(formatBarksRating(sum.rating))}</strong></span>
            <span>Structures: <strong>${Number(sum.structureCount) || 0}</strong></span>
            <span>Staff: <strong>${Number(sum.staffCount) || 0}</strong></span>
          </div>
          <div style="font-size:11px;color:#a7c4b5;margin-top:6px">
            Parks unlocked: ${Number(sum.unlockedParks) || 1}/3 • Tutorial: ${escapeHtml(sum.tutorialLabel)}${sum.migratedFrom ? ` • Auto-migrated (${escapeHtml(sum.migratedFrom)})` : ''}
          </div>
        </div>
        <div class="ui-row" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="ui-btn" id="btn-cancel-import">Cancel</button>
          <button type="button" class="ui-btn primary" id="btn-confirm-import">Confirm &amp; Load Save</button>
        </div>`;
      document.getElementById('btn-cancel-import').onclick = () => {
        pendingImportCandidate = null;
        openModal('settings');
      };
      document.getElementById('btn-confirm-import').onclick = () => applyConfirmedImport();
    } else if (kind === 'hireConfirm') {
      const cand = pendingHireCandidate;
      const def = cand ? CATALOG.STAFF_ROLES[cand.role] : null;
      if (!cand || !def) {
        pendingHireCandidate = null;
        closeModal();
        return;
      }
      const trait = StaffSystem ? StaffSystem.getPersonality(cand.personality) : { label: 'Cheerful', color: '#4ade80', desc: 'Positive park teammate.' };
      const canAfford = state.cash >= cand.hireCost;
      const remainingBalance = state.cash - cand.hireCost;
      const shortfall = Math.max(0, cand.hireCost - state.cash);
      setHeader('🪪', canAfford ? 'green' : 'coral', 'Confirm Staff Hire', 'Are you sure you want to hire this staff member?');
      body.innerHTML = `
        <div class="hire-confirm-box">
          <div class="hire-confirm-head">
            <div>
              <div style="font-size:15px;font-weight:800;color:#eefaf2">${escapeHtml(cand.name)}</div>
              <div style="font-size:12px;color:#a7c4b5">${escapeHtml(def.name)} — ${escapeHtml(def.desc)}</div>
            </div>
            <span class="staff-personality-pill" style="border-color:${trait.color}66;color:${trait.color}">${escapeHtml(trait.label)}</span>
          </div>
          <div style="font-size:11.5px;color:#cde4d4">${escapeHtml(trait.desc)}</div>
          <div class="hire-summary-grid">
            <span class="hire-summary-label">Staff Member</span>
            <span class="hire-summary-val">${escapeHtml(cand.name)}</span>
            <span class="hire-summary-label">Job Role</span>
            <span class="hire-summary-val">${escapeHtml(def.name)}</span>
            <span class="hire-summary-label">Hiring Cost</span>
            <span class="hire-summary-val">$${cand.hireCost.toLocaleString()}</span>
            <span class="hire-summary-label">Ongoing Daily Wage</span>
            <span class="hire-summary-val">$${cand.dailyWage.toLocaleString()}/day</span>
            <span class="hire-summary-label">Current Balance</span>
            <span class="hire-summary-val">$${state.cash.toLocaleString()}</span>
            <span class="hire-summary-label">Remaining Balance After Hire</span>
            <span class="hire-summary-val ${canAfford ? 'good' : 'warn'}">${canAfford ? `$${remainingBalance.toLocaleString()}` : `-$${Math.abs(remainingBalance).toLocaleString()} (Insufficient)`}</span>
          </div>
        </div>
        ${!canAfford ? `
          <div class="staff-alert-box warning">
            <strong>Insufficient Funds:</strong> You need <strong>$${shortfall.toLocaleString()} more</strong> to hire ${escapeHtml(cand.name)} as a ${escapeHtml(def.name)}.
          </div>` : ''}
        <div class="ui-row" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="ui-btn" id="btn-cancel-hire">Cancel</button>
          <button type="button" class="ui-btn primary" id="btn-confirm-hire" ${canAfford ? '' : 'disabled'}>Confirm Hire ($${cand.hireCost})</button>
        </div>`;
      document.getElementById('btn-cancel-hire').onclick = () => cancelPendingHire();
      const confirmBtn = document.getElementById('btn-confirm-hire');
      if (confirmBtn) {
        confirmBtn.onclick = () => {
          confirmBtn.disabled = true;
          const ok = confirmPendingHire(cand.token);
          if (!ok && state.activeModal === 'hireConfirm') {
            confirmBtn.disabled = state.cash < cand.hireCost;
          }
        };
      }
    } else if (kind === 'staffPayRequest') {
      const st = park.staff.find((e) => e.id === pendingPayRequestStaffId && e.pendingPayRequest);
      if (!st || !st.pendingPayRequest) {
        pendingPayRequestStaffId = null;
        resumeFromDecisionModal();
        closeModal();
        return;
      }
      const req = st.pendingPayRequest;
      const def = CATALOG.STAFF_ROLES[st.role] || { name: st.role };
      const trait = StaffSystem ? StaffSystem.getPersonality(st) : { label: 'Cheerful', color: '#4ade80' };
      const morale = Math.round(clampPct(st.morale ?? 50));
      const mState = StaffSystem ? StaffSystem.getMoraleState(morale) : { label: 'Unhappy', cls: 'gold' };
      const liveWage = staffEffectiveWage(st);
      const marketWage = staffMarketWage(st);
      const hasCustomWage = typeof st.customWage === 'number' && Number.isFinite(st.customWage) && st.customWage > 0;
      const declinesCount = Math.max(0, Math.floor(Number(st.payRequestDeclines) || 0));
      const safeReqWage = Math.max(liveWage + 1, Math.round(Number(req.requestedWage) || (liveWage + 1)));
      const diff = Math.max(1, safeReqWage - liveWage);
      const livePct = Math.max(1, Math.round((diff / Math.max(1, liveWage)) * 100));
      setHeader('💼', 'gold', 'Pay Increase Request', `${st.name} • ${def.name}`);
      body.innerHTML = `
        <div class="hire-confirm-box">
          <div class="hire-confirm-head">
            <div>
              <div style="font-size:15px;font-weight:800;color:#eefaf2">${escapeHtml(st.name)} <span class="pill-badge sky">Lvl ${st.level}</span></div>
              <div style="font-size:12px;color:#a7c4b5">${escapeHtml(def.name)} • Requested Day ${Number(req.createdDay) || 1}</div>
            </div>
            <span class="staff-personality-pill" style="border-color:${trait.color}66;color:${trait.color}">${escapeHtml(trait.label)}</span>
          </div>
          <div class="hire-summary-grid">
            <span class="hire-summary-label">Current Morale</span>
            <span class="hire-summary-val"><span class="pill-badge ${escapeHtml(mState.cls)}">${morale}% • ${escapeHtml(mState.label)}</span></span>
            <span class="hire-summary-label">Current Daily Wage</span>
            <span class="hire-summary-val" id="payreq-current-wage">$${liveWage}/day (${hasCustomWage ? 'Custom' : 'Standard'})</span>
            <span class="hire-summary-label">Market Reference Wage</span>
            <span class="hire-summary-val" id="payreq-market-wage">$${marketWage}/day</span>
            <span class="hire-summary-label">Requested Daily Wage</span>
            <span class="hire-summary-val good" id="payreq-requested-wage">$${safeReqWage}/day (+$${diff}/day • +${livePct}%)</span>
            ${declinesCount > 0 ? `<span class="hire-summary-label">Prior Declined Requests</span><span class="hire-summary-val" id="payreq-prior-declines">${declinesCount}</span>` : ''}
          </div>
          <div style="font-size:12px;color:#fde68a;line-height:1.4;margin-top:4px">${escapeHtml(req.reason)}</div>
        </div>
        <div class="ui-row" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="ui-btn coral" id="btn-decline-payreq">Decline Request</button>
          <button type="button" class="ui-btn primary" id="btn-accept-payreq">Accept Request ($${safeReqWage}/day)</button>
        </div>`;
      const finishPayDecision = (accepted) => {
        if (!StaffSystem) {
          resumeFromDecisionModal();
          return closeModal();
        }
        const res = StaffSystem.resolvePayRequest(park, st.id, accepted, state.dayNumber, {
          catalog: CATALOG,
          helpers: { staffMarketWage, staffEffectiveWage, staffMinWage, staffMaxWage },
          uid
        });
        pendingPayRequestStaffId = null;
        resumeFromDecisionModal();
        saveState(true);
        updateHud();
        if (res.ok) {
          showToast(accepted
            ? `Approved raise for ${st.name} ($${res.newWage}/day) — morale improved to ${res.newMorale}%!`
            : `Declined ${st.name}'s raise request — morale dipped to ${res.newMorale}%.`);
        }
        openModal('staffRoster');
      };
      document.getElementById('btn-decline-payreq').onclick = () => finishPayDecision(false);
      document.getElementById('btn-accept-payreq').onclick = () => finishPayDecision(true);
    } else if (kind === 'resetConfirm') {
      setHeader('⚠', 'coral', 'Reset Park & Start Fresh?', `${theme.name} • Day ${state.dayNumber}`);
      body.innerHTML = `
        <div class="ui-card warn">
          <strong>Discard Current Progress?</strong>
          <div style="font-size:12px;margin-top:4px;line-height:1.45">
            Resetting clears your current park, saved progress, and local backup files, then starts a brand-new meadow at Day 1 ($0) with the guided tutorial.
          </div>
        </div>
        <div class="ui-row" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="ui-btn" id="btn-cancel-reset">Cancel</button>
          <button type="button" class="ui-btn coral" id="btn-confirm-reset">Confirm Reset Game</button>
        </div>`;
      document.getElementById('btn-cancel-reset').onclick = () => openModal('settings');
      document.getElementById('btn-confirm-reset').onclick = () => executeConfirmedReset();
    } else if (kind === 'skipTutorialConfirm') {
      const remainingSteps = Math.max(0, TUTORIAL_STEPS.length - (state.tutorialStep || 0));
      setHeader('⏭', 'gold', 'Skip Guided Tutorial?', `Step ${Math.min(TUTORIAL_STEPS.length, (state.tutorialStep || 0) + 1)} of ${TUTORIAL_STEPS.length}`);
      body.innerHTML = `
        <div class="ui-card warn">
          <strong>Unlock Full Park Controls Now?</strong>
          <div style="font-size:12px;margin-top:4px;line-height:1.45">
            Skipping exits the guided tutorial immediately and unlocks all build tools, menus, and speed controls.
            <strong>Unearned tutorial grants (${remainingSteps} remaining step${remainingSteps === 1 ? '' : 's'}) will not be awarded</strong>, and you can replay the tutorial anytime from the Menu.
          </div>
        </div>
        <div class="ui-row" style="justify-content:flex-end;margin-top:8px">
          <button type="button" class="ui-btn" id="btn-cancel-skip-tutorial">Cancel</button>
          <button type="button" class="ui-btn coral" id="btn-confirm-skip-tutorial">Skip Tutorial</button>
        </div>`;
      document.getElementById('btn-cancel-skip-tutorial').onclick = () => closeModal();
      document.getElementById('btn-confirm-skip-tutorial').onclick = () => {
        const prevTool = state.tool;
        state.tutorialStep = TUTORIAL_COMPLETE_STEP;
        state.tutorialViewStep = TUTORIAL_COMPLETE_STEP - 1;
        state.tutorialV2 = true;
        state.tutorialIntroConfirmed = true;
        state.tutorialAwaitingContinue = false;
        state.tutorialCompleteNote = null;
        if (rotationController) rotationController.clearSessionIfToolLeft({ kind: 'inspect' });
        PauseManager.syncForToolChange(prevTool, { kind: 'inspect' });
        state.tool = { kind: 'inspect' };
        state.ghost = null;
        closeModal();
        if (Barkedore) Barkedore.onTutorialSkipped();
        if (state.simSpeed === 0 && !PauseManager.hasExternalPause()) state.simSpeed = 1;
        showToast('Tutorial skipped — full park controls unlocked!');
        saveState(true);
        updateHud();
      };
    } else if (kind === 'fourthBanEscalation') {
      const rec = (park.bannedGuests || []).find((r) => r.profileId === park.pendingBanEscalationProfileId);
      if (!rec) {
        park.pendingBanEscalationProfileId = null;
        resumeFromDecisionModal();
        closeModal();
        return;
      }
      setHeader('⚖', 'coral', 'Repeat Offender — 4th Ban Escalation', `${rec.ownerName} & ${rec.dogName} • Mandatory sentencing decision`);
      body.innerHTML = `
        <div class="ui-card warn">
          <div class="ui-row">
            <strong>${escapeHtml(rec.ownerName)} &amp; ${escapeHtml(rec.dogName)} (${escapeHtml(rec.breed)})</strong>
            <span class="pill-badge coral">${Number(rec.timesBanned) || 4}× Banned</span>
          </div>
          <div style="font-size:12px;margin-top:4px;line-height:1.45">
            This guest has reached their <strong>${Number(rec.timesBanned) || 4}th park ban</strong> (${Number(rec.lifetimeOffensesCount || rec.offensesCount) || 4} lifetime litter offenses). Choose a mandatory sentencing option:
          </div>
        </div>
        <div class="ui-card">
          <div class="ui-row"><strong>Option 1: 1-Year Ban</strong><span class="pill-badge gold">365 In-Game Days</span></div>
          <div style="font-size:12px;color:#a7c4b5">Blocks entry and re-entry appeals for 365 days, then automatically lifts on Day ${state.dayNumber + ENFORCEMENT.ONE_YEAR_BAN_DAYS}.</div>
          <button type="button" class="ui-btn gold" id="btn-sentence-year" style="margin-top:6px;width:100%">Impose 1-Year Ban (365 Days)</button>
        </div>
        <div class="ui-card">
          <div class="ui-row"><strong>Option 2: Lifetime Ban</strong><span class="pill-badge coral">Permanent</span></div>
          <div style="font-size:12px;color:#a7c4b5">Permanently bans ${escapeHtml(rec.ownerName)} from this park with zero future re-entry appeals.</div>
          <button type="button" class="ui-btn coral" id="btn-sentence-life" style="margin-top:6px;width:100%">Impose Lifetime Ban (Permanent)</button>
        </div>`;
      document.getElementById('btn-sentence-year').onclick = () => {
        applyFourthBanSentence(park, rec.profileId, 'ONE_YEAR', state.dayNumber);
        showToast(`1-Year Ban imposed on ${rec.ownerName} (365 days).`);
        saveState(true);
        if (park.pendingMonthlySummary) {
          openModal('monthlySummary');
        } else {
          resumeFromDecisionModal();
          closeModal();
          updateHud();
        }
      };
      document.getElementById('btn-sentence-life').onclick = () => {
        applyFourthBanSentence(park, rec.profileId, 'LIFETIME', state.dayNumber);
        showToast(`Lifetime Ban imposed on ${rec.ownerName}.`);
        saveState(true);
        if (park.pendingMonthlySummary) {
          openModal('monthlySummary');
        } else {
          resumeFromDecisionModal();
          closeModal();
          updateHud();
        }
      };
    } else if (kind === 'monthlySummary') {
      const sum = park.pendingMonthlySummary || (park.monthlySummaryHistory && park.monthlySummaryHistory[0]);
      if (!sum) {
        resumeFromDecisionModal();
        closeModal();
        return;
      }
      setHeader('📋', 'gold', `Month ${sum.monthNumber} Guest Feedback Summary`, `${theme.name} • Days ${Number(sum.startDay) || 1}–${Number(sum.endDay) || 30}`);
      const monthlyHist = Array.isArray(park.monthlySummaryHistory) ? park.monthlySummaryHistory : [];
      body.innerHTML = `
        ${renderMonthlySummaryCardsHtml(sum)}
        <div class="ui-row" style="gap:8px">
          ${monthlyHist.length > 0 ? '<button type="button" class="ui-btn" id="btn-open-monthly-archive" style="flex:1">View Monthly Archive</button>' : ''}
          <button type="button" class="ui-btn primary" id="btn-dismiss-monthly" style="flex:2">Continue to Month ${(Number(sum.monthNumber) || 1) + 1}</button>
        </div>`;
      const archiveBtn = document.getElementById('btn-open-monthly-archive');
      if (archiveBtn) {
        archiveBtn.onclick = () => {
          park.pendingMonthlySummary = null;
          resumeFromDecisionModal();
          saveState(true);
          uiFilters.analyticsTab = 'monthly';
          uiFilters.selectedMonthlyIdx = 0;
          openModal('analytics');
        };
      }
      document.getElementById('btn-dismiss-monthly').onclick = () => {
        park.pendingMonthlySummary = null;
        resumeFromDecisionModal();
        saveState(true);
        closeModal();
        updateHud();
      };
    }
  }

  function renderMonthlySummaryCardsHtml(sum) {
    if (!sum || typeof sum !== 'object') {
      return '<div class="ui-card"><p style="margin:0;color:#a7c4b5">Monthly report unavailable.</p></div>';
    }
    const isRecordedV2 = sum.dataSource === 'recorded_v2';
    const startDay = Math.max(1, Math.round(Number(sum.startDay) || 1));
    const endDay = Math.max(startDay, Math.round(Number(sum.endDay) || 30));
    const hasScore = typeof sum.sentimentScore === 'number' && Number.isFinite(sum.sentimentScore);
    const scoreVal = hasScore ? Math.max(0, Math.min(100, Math.round(sum.sentimentScore))) : null;
    const sentCls = scoreVal === null ? 'sky' : (scoreVal >= 75 ? 'green' : scoreVal >= 55 ? 'sky' : scoreVal >= 40 ? 'gold' : 'coral');
    const sentimentBadgeText = scoreVal === null
      ? escapeHtml(sum.overallSentiment || 'No Posts Recorded')
      : `${escapeHtml(sum.overallSentiment || 'Recorded')} (${scoreVal}/100)`;
    const netNum = Math.round(Number(sum.netProfit) || 0);
    const revNum = Math.max(0, Math.round(Number(sum.totalRevenue) || 0));

    let guestStatLabel = 'Admissions';
    let guestStatValue = 'Unavailable';
    if (isRecordedV2) {
      if (sum.admissionsCoverage === 'complete' && typeof sum.totalAdmissions === 'number') {
        guestStatValue = sum.totalAdmissions.toLocaleString();
      } else if (sum.admissionsCoverage === 'partial' && typeof sum.totalAdmissions === 'number') {
        const tracked = Math.max(0, Math.round(Number(sum.admissionsTrackedDays) || 0));
        const recorded = Math.max(tracked, Math.round(Number(sum.daysRecorded) || 0));
        guestStatValue = `${sum.totalAdmissions.toLocaleString()} (${tracked}/${recorded}d)`;
      } else {
        guestStatValue = 'Legacy N/A';
      }
    } else {
      guestStatLabel = 'Legacy Guests';
      guestStatValue = typeof sum.totalGuestsServed === 'number' && Number.isFinite(sum.totalGuestsServed)
        ? `${Math.max(0, Math.round(sum.totalGuestsServed)).toLocaleString()}*`
        : 'Legacy N/A';
    }

    const topPraise = Array.isArray(sum.topPraise) ? sum.topPraise : [];
    const recComplaints = Array.isArray(sum.recurringComplaints) ? sum.recurringComplaints : [];
    const monthEndSnapshot = Array.isArray(sum.monthEndSnapshot) ? sum.monthEndSnapshot : [];

    const formatFeedbackItem = (item) => {
      if (typeof item === 'string') {
        return `<div style="font-size:12px;margin-top:4px">• <strong>${escapeHtml(item)}</strong></div>`;
      }
      if (!item || typeof item !== 'object') return '';
      const lbl = escapeHtml(item.label || 'Park Highlight');
      const cnt = Math.max(1, Math.round(Number(item.count) || 1));
      const unit = isRecordedV2 ? `${cnt} post${cnt === 1 ? '' : 's'}` : `${cnt}×`;
      const det = item.detail ? `: ${escapeHtml(item.detail)}` : '';
      return `<div style="font-size:12px;margin-top:4px">• <strong>${lbl}</strong> (${unit})${det}</div>`;
    };

    const feedNote = isRecordedV2
      ? (Number(sum.feedSampleCount) > 0
        ? `Based on ${Number(sum.feedSampleCount)} BarkFeed post${Number(sum.feedSampleCount) === 1 ? '' : 's'} retained from Days ${startDay}–${endDay}${sum.feedSampleCapped ? ' (BarkFeed retains up to 32 most recent posts)' : ''}.`
        : `No BarkFeed posts were retained for Days ${startDay}–${endDay}.`)
      : 'Legacy report format — saved prior to recorded admission and BarkFeed window tracking; historical guest count (*) reflects an older snapshot.';

    const extraHeadcountNote = isRecordedV2 && typeof sum.avgEndOfDayGuests === 'number' && Number.isFinite(sum.avgEndOfDayGuests)
      ? ` • Avg end-of-day headcount: ${sum.avgEndOfDayGuests}`
      : '';

    return `
      <div class="ui-card">
        <div class="ui-row">
          <strong>Days ${startDay}–${endDay} Consolidated Report</strong>
          <span class="pill-badge ${sentCls}">${sentimentBadgeText}</span>
        </div>
        <div class="banned-summary-grid" style="margin-top:8px">
          <div class="banned-stat-card"><span class="banned-stat-label">Avg Rating</span><span class="banned-stat-value gold">${escapeHtml(formatBarksRating(sum.averageRating))}</span></div>
          <div class="banned-stat-card"><span class="banned-stat-label">${escapeHtml(guestStatLabel)}</span><span class="banned-stat-value sky">${escapeHtml(guestStatValue)}</span></div>
          <div class="banned-stat-card"><span class="banned-stat-label">Revenue</span><span class="banned-stat-value green">$${revNum}</span></div>
          <div class="banned-stat-card"><span class="banned-stat-label">Net Profit</span><span class="banned-stat-value ${netNum >= 0 ? 'green' : 'coral'}">${escapeHtml(formatSignedCash(netNum))}</span></div>
        </div>
        <div class="fg-meta" style="margin-top:6px">${escapeHtml(feedNote + extraHeadcountNote)}</div>
      </div>
      <div class="ui-card">
        <strong>${isRecordedV2 ? 'Recorded Guest Praise (Retained Feed)' : 'Top Guest Praise (Legacy)'}</strong>
        ${topPraise.length === 0
          ? `<div style="font-size:12px;color:#a7c4b5;margin-top:4px">${isRecordedV2 ? 'No rave posts recorded in retained BarkFeed for this window.' : 'No praise highlights recorded.'}</div>`
          : topPraise.map(formatFeedbackItem).join('')}
      </div>
      <div class="ui-card ${recComplaints.length > 0 ? 'warn' : ''}">
        <strong>${isRecordedV2 ? 'Recorded Guest Complaints (Retained Feed)' : 'Recurring Complaints (Legacy)'}</strong>
        ${recComplaints.length === 0
          ? `<div style="font-size:12px;color:#86efac;margin-top:4px">${isRecordedV2 ? 'No complaint posts recorded in retained BarkFeed for this window.' : 'Zero recurring guest complaints recorded.'}</div>`
          : recComplaints.map(formatFeedbackItem).join('')}
      </div>
      ${monthEndSnapshot.length > 0 ? `
        <div class="ui-card warn">
          <strong>Day ${endDay} Operational Snapshot</strong>
          ${monthEndSnapshot.map((line) => `<div style="font-size:12px;margin-top:4px">• ${escapeHtml(line)}</div>`).join('')}
        </div>` : ''}
      <div class="ui-card">
        <strong>Manager Next-Month Focus</strong>
        <div style="font-size:12px;color:#fde68a;margin-top:3px">${escapeHtml(sum.focusRecommendation || 'Keep building and monitoring park reports.')}</div>
      </div>`;
  }

  function closeModal() {
    if (state.activeModal === 'fourthBanEscalation' && activePark().pendingBanEscalationProfileId) {
      showToast('Please select a 1-Year Ban or Lifetime Ban to continue.');
      return;
    }
    if (state.activeModal === 'monthlySummary') {
      activePark().pendingMonthlySummary = null;
      resumeFromDecisionModal();
    }
    if (state.activeModal === 'importConfirm') {
      pendingImportCandidate = null;
      resumeFromDecisionModal();
    }
    if (state.activeModal === 'hireConfirm') {
      pendingHireCandidate = null;
      hireConfirmInFlight = false;
      resumeFromDecisionModal();
    }
    if (state.activeModal === 'staffPayRequest') {
      pendingPayRequestStaffId = null;
      resumeFromDecisionModal();
    }
    const closingModal = state.activeModal;
    if (closingModal === 'staffRoster') {
      clearRosterInteractionState();
    }
    state.activeModal = null;
    if (MENU_PAUSE_MODALS.has(closingModal)) {
      PauseManager.exitMenuPause();
    }
    document.getElementById('modal-backdrop').classList.add('hidden');
    syncAndroidGameState();
    updateHud();
  }

  function focusWorld(wx, wy) {
    const cam = activePark().camera;
    const [rx, ry] = IsoMath.rotateWorld(wx, wy, cam.rotationDegrees || 0);
    const dx = rx - 18;
    const dy = ry - 18;
    cam.centerIsoX = (dx - dy) * 0.70710678 * IsoMath.BASE_3D_SCALE;
    cam.centerIsoY = (dx + dy) * 0.70710678 * IsoMath.BASE_3D_SCALE;
  }

  // ---------- PHOTO MODE ----------
  function enterPhotoMode() {
    if (state.tool && state.tool.kind === 'rotate') {
      rotationController.cancel();
    }
    if (state.tool && state.tool.kind !== 'inspect') {
      setTool({ kind: 'inspect' });
    }
    state.isPhotoMode = true;
    state.inspector = null;
    renderInspector();
    document.getElementById('top-hud').classList.add('hidden');
    document.getElementById('bottom-dock').classList.add('hidden');
    document.getElementById('compass-cluster').classList.add('hidden');
    document.getElementById('photo-mode-hud').classList.remove('hidden');
    document.getElementById('photo-filter-layer').classList.remove('hidden');
    updatePhotoOverlay();
    updateHud();
  }

  function exitPhotoMode() {
    state.isPhotoMode = false;
    document.getElementById('top-hud').classList.remove('hidden');
    document.getElementById('bottom-dock').classList.remove('hidden');
    document.getElementById('compass-cluster').classList.remove('hidden');
    document.getElementById('photo-mode-hud').classList.add('hidden');
    document.getElementById('photo-filter-layer').classList.add('hidden');
    updateHud();
  }

  function updatePhotoOverlay() {
    const layer = document.getElementById('photo-filter-layer');
    const safeFilter = sanitizePhotoFilter(state.photoFilter);
    state.photoFilter = safeFilter;
    layer.className = `photo-filter-layer ${safeFilter !== 'none' ? 'filter-' + safeFilter : ''}`;
    document.getElementById('photo-grid-lines').classList.toggle('hidden', !state.photoGrid);
    document.getElementById('photo-stamp').classList.toggle('hidden', !state.photoStamp);
    const park = activePark();
    document.getElementById('photo-stamp-park').textContent = CATALOG.PARKS[park.parkId].name;
    document.getElementById('photo-stamp-meta').textContent = `Day ${state.dayNumber} • ${park.weather}`;

    const filters = [['none', 'Natural'], ['golden', 'Golden'], ['vivid', 'Vivid'], ['vintage', 'Vintage'], ['bw', 'B&W']];
    const row = document.getElementById('photo-filters-row');
    row.innerHTML = filters.map(([k, l]) => `<button class="photo-pill ${state.photoFilter === k ? 'active' : ''}" data-pf="${k}">${l}</button>`).join('');
    row.querySelectorAll('[data-pf]').forEach((b) => { b.onclick = () => { state.photoFilter = b.dataset.pf; updatePhotoOverlay(); }; });
  }

  function snapPhoto() {
    const skyCanvas = document.getElementById('park-sky-canvas');
    const glCanvas = document.getElementById('park-gl-canvas');
    const overlayCanvas = document.getElementById('park-canvas');
    const comp = document.createElement('canvas');
    comp.width = overlayCanvas.width;
    comp.height = overlayCanvas.height;
    const cctx = comp.getContext('2d');
    if (skyCanvas && skyCanvas.width > 0) cctx.drawImage(skyCanvas, 0, 0, comp.width, comp.height);
    if (glCanvas && glCanvas.width > 0) cctx.drawImage(glCanvas, 0, 0, comp.width, comp.height);
    cctx.drawImage(overlayCanvas, 0, 0, comp.width, comp.height);
    const dataUrl = comp.toDataURL('image/png');
    const park = activePark();
    state.savedPhotos.unshift({
      id: uid('ph'),
      day: state.dayNumber,
      caption: `${CATALOG.PARKS[park.parkId].short} • Day ${state.dayNumber}`,
      dataUrl
    });
    state.savedPhotos = state.savedPhotos.slice(0, 12);
    state.unreadPhotos++;
    const fl = document.getElementById('photo-flash');
    fl.classList.remove('hidden');
    setTimeout(() => fl.classList.add('hidden'), 140);
    showToast('BarkCam snapshot saved to Album!');
    updateHud();
    saveState(true);
  }

  // ---------- INPUT & EVENT WIRING (UNIFIED POINTER EVENTS) ----------
  function initCanvasInput(canvas) {
    const pointers = new Map();
    let downPt = null;
    let downButton = 0;
    let moved = 0;
    let pinchDist = null;
    let pinchMid = null;
    let gestureWasMulti = false;

    // Dedicated single-pointer object drag state (mouse, touch, stylus via Pointer Events)
    let activeDragPointerId = null;
    let dragGrabOffset = { dx: 0, dy: 0 };
    let dragStartScreen = { x: 0, y: 0 };
    let dragMoved = false;
    let lastDragEvalKey = '';

    function releaseCaptureSafely(pointerId) {
      if (pointerId === null || pointerId === undefined) return;
      try {
        if (typeof canvas.hasPointerCapture !== 'function' || canvas.hasPointerCapture(pointerId)) {
          if (typeof canvas.releasePointerCapture === 'function') {
            canvas.releasePointerCapture(pointerId);
          }
        }
      } catch (_) {}
    }

    function setDragVisualClasses(dragging, canGrab) {
      if (!canvas || !canvas.classList) return;
      canvas.classList.toggle('is-dragging-object', !!dragging);
      canvas.classList.toggle('can-grab-object', !dragging && !!canGrab);
      const appEl = document.getElementById('app');
      if (appEl && appEl.classList) appEl.classList.toggle('is-dragging-object', !!dragging);
    }

    function abortActiveObjectDrag(revertToLastValid) {
      if (activeDragPointerId === null && !(state.moveSession && state.moveSession.isDragging)) {
        setDragVisualClasses(false, false);
        return;
      }
      const prevId = activeDragPointerId;
      activeDragPointerId = null;
      dragMoved = false;
      lastDragEvalKey = '';
      releaseCaptureSafely(prevId);
      setDragVisualClasses(false, false);
      const session = state.moveSession;
      if (session) {
        session.isDragging = false;
        if (revertToLastValid) {
          const park = activePark();
          const fallback = session.hasStagedDrop ? session.lastValid : session.original;
          applyMovePreview(park, session, fallback.x, fallback.y, fallback.rotation);
        }
      }
      updateHud();
    }
    abortActiveObjectDragRef = abortActiveObjectDrag;

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('pointerdown', (e) => {
      if (state.isPortraitBlocked) return;

      // Strict pointerId isolation: while an object drag is active, ignore any second finger or unrelated pointer
      if (activeDragPointerId !== null) {
        return;
      }

      const rect = canvas.getBoundingClientRect();
      const park = activePark();
      const cam = park.camera;
      const isPrimaryInput = e.pointerType !== 'mouse' || e.button === 0;

      // Direct drag-and-drop initiation when pressing on the selected object (or its staged preview) in Move mode
      if (
        isPrimaryInput &&
        pointers.size === 0 &&
        state.tool &&
        state.tool.kind === 'relocate' &&
        (state.tool.structureId || state.tool.movingGate)
      ) {
        const session = ensureMoveSession(park);
        const w = IsoMath.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam, rect.width, rect.height);
        if (session && isPointerOnSelectedMoveTarget(park, session, w.x, w.y, e.pointerType)) {
          try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
          activeDragPointerId = e.pointerId;
          const anchor = (session.hasStagedDrop || session.isDragging) ? session.staged : session.original;
          dragGrabOffset = { dx: w.x - anchor.x, dy: w.y - anchor.y };
          dragStartScreen = { x: e.clientX, y: e.clientY };
          dragMoved = false;
          lastDragEvalKey = '';
          session.isDragging = true;
          applyMovePreview(park, session, anchor.x, anchor.y, anchor.rotation);
          setDragVisualClasses(true, false);
          triggerHaptic('light');
          updateHud();
          return;
        }
      }

      try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
      if (pointers.size === 1) {
        downPt = { x: e.clientX, y: e.clientY };
        downButton = e.button;
        moved = 0;
        gestureWasMulti = false;
        pinchDist = null;
        pinchMid = null;
      } else if (pointers.size >= 2) {
        const [a, b] = Array.from(pointers.values());
        pinchDist = Math.hypot(b.x - a.x, b.y - a.y);
        pinchMid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
        gestureWasMulti = true;
        moved = 999;
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (state.isPortraitBlocked) return;
      const rect = canvas.getBoundingClientRect();
      const park = activePark();
      const cam = park.camera;

      // Active single-pointer object drag tracking
      if (activeDragPointerId !== null) {
        if (e.pointerId !== activeDragPointerId) return;
        const session = state.moveSession;
        if (!session || state.tool.kind !== 'relocate') {
          abortActiveObjectDrag(false);
          return;
        }
        if (!dragMoved && Math.hypot(e.clientX - dragStartScreen.x, e.clientY - dragStartScreen.y) > 4) {
          dragMoved = true;
        }
        const w = IsoMath.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam, rect.width, rect.height);
        const tx = session.targetKind === 'entrance' ? Math.floor(w.x) : Math.round(w.x - dragGrabOffset.dx);
        const ty = session.targetKind === 'entrance' ? Math.floor(w.y) : Math.round(w.y - dragGrabOffset.dy);
        const evalKey = session.targetKind === 'entrance'
          ? `${tx},${ty},${Math.round(w.x * 8)},${Math.round(w.y * 8)}`
          : `${tx},${ty},${session.staged.rotation}`;
        if (evalKey !== lastDragEvalKey) {
          const prevValid = session.staged.valid;
          const prevCornerMulti = session.targetKind === 'entrance' && session.staged.validCandidates && session.staged.validCandidates.length > 1;
          lastDragEvalKey = evalKey;
          const check = applyMovePreview(park, session, tx, ty, session.staged.rotation, { worldX: w.x, worldY: w.y });
          const nextCornerMulti = session.targetKind === 'entrance' && session.staged.validCandidates && session.staged.validCandidates.length > 1;
          if (check.valid !== prevValid || nextCornerMulti !== prevCornerMulti) {
            updateHud();
          }
        }
        return;
      }

      if (pointers.size === 0) {
        if (state.tool.kind !== 'inspect' && state.tool.kind !== 'rotate') {
          const w = IsoMath.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam, rect.width, rect.height);
          const tile = { x: Math.floor(w.x), y: Math.floor(w.y) };
          const edge = IsoMath.nearestEdge(w.x, w.y);
          if (state.tool.kind === 'relocate') {
            const session = (state.tool.structureId || state.tool.movingGate) ? ensureMoveSession(park) : null;
            const overSelected = !!(session && isPointerOnSelectedMoveTarget(park, session, w.x, w.y, e.pointerType));
            setDragVisualClasses(false, overSelected);
            // Keep staged drop preview anchored instead of letting mouse hover overwrite it
            if (session && session.hasStagedDrop) {
              return;
            }
            if (state.tool.movingGate) {
              const prevHoverMulti = !!(state.ghost && state.ghost.validCandidates && state.ghost.validCandidates.length > 1);
              const prevRot = (state.ghost && state.ghost.tile && Number.isFinite(state.ghost.tile.rotation))
                ? state.ghost.tile.rotation
                : (park.entranceTile ? park.entranceTile.rotation : 0);
              const sameHoverTile = !!(state.ghost && state.ghost.hoverTile && state.ghost.hoverTile.x === tile.x && state.ghost.hoverTile.y === tile.y);
              if (!sameHoverTile && session) session.preferredRotation = null;
              const res = ParkNav.resolveEntrancePlacement(park, CATALOG, tile.x, tile.y, {
                width: 2,
                worldX: w.x,
                worldY: w.y,
                preferredRotation: (sameHoverTile && session && Number.isFinite(session.preferredRotation)) ? session.preferredRotation : undefined,
                previousRotation: prevRot
              });
              state.ghost = {
                tile: { x: res.x, y: res.y, rotation: res.rotation, width: res.width },
                hoverTile: res.hoverTile,
                validCandidates: res.validCandidates,
                edge,
                valid: res.valid,
                reason: res.reason
              };
              const nextHoverMulti = !!(res.validCandidates && res.validCandidates.length > 1);
              if (nextHoverMulti !== prevHoverMulti) {
                updateHud();
              }
            } else if (state.tool.structureId) {
              const orig = park.structures.find((x) => x.id === state.tool.structureId);
              const valid = orig ? canPlaceStructure(park, orig.type, tile.x, tile.y, state.itemRotation, orig.id) : false;
              state.ghost = { tile, edge, valid };
            }
            return;
          }
          setDragVisualClasses(false, false);
          let valid = ParkNav.isTileOwned(park, tile.x, tile.y);
          if (state.tool.kind === 'structure') {
            valid = canPlaceStructure(park, state.tool.type, tile.x, tile.y, state.itemRotation);
          } else if (state.tool.kind === 'fence') {
            valid = ParkNav.evaluateFenceEdgePlacement(park, CATALOG, edge, !!state.tool.isGate, state.tool.tier).valid;
          }
          state.ghost = { tile, edge, valid };
        } else {
          setDragVisualClasses(false, false);
        }
        return;
      }

      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: prev ? prev.button : e.button });

      if (pointers.size >= 2) {
        const [a, b] = Array.from(pointers.values());
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const mid = { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
        // Pinch-to-zoom works in both 1-finger Rotate and 1-finger Pan modes
        if (pinchDist && pinchDist > 10 && d > 10) {
          cam.zoom = Math.max(0.5, Math.min(3.5, cam.zoom * (d / pinchDist)));
        }
        // Two-finger drag complements 1-finger mode: Pan when 1F=ROTATE, Orbit+Tilt when 1F=PAN
        if (pinchMid) {
          const mdx = mid.x - pinchMid.x;
          const mdy = mid.y - pinchMid.y;
          if (state.oneFingerMode === 'ROTATE') {
            const sinP = Math.max(0.32, Math.sin((IsoMath.clampPitch(cam.pitchDegrees) * Math.PI) / 180));
            cam.centerIsoX -= mdx / cam.zoom;
            cam.centerIsoY -= mdy / (cam.zoom * sinP);
          } else {
            IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) + mdx * ENFORCEMENT.CAMERA_ORBIT_SENSITIVITY * (state.invertRotation ? -1 : 1));
            cam.pitchDegrees = IsoMath.clampPitch((cam.pitchDegrees ?? IsoMath.DEFAULT_PITCH) + mdy * 0.16);
          }
        }
        pinchDist = d;
        pinchMid = mid;
        gestureWasMulti = true;
        moved = 999;
        if (state.tutorialStep === 1) completeTutorialStep(1);
        updateCameraHud();
        return;
      }

      if (prev && !gestureWasMulti) {
        const dx = e.clientX - prev.x;
        const dy = e.clientY - prev.y;
        moved += Math.hypot(dx, dy);
        const isRightDrag = downButton === 2 || (e.buttons & 2) !== 0;
        if (moved > 6) {
          if (isRightDrag) {
            IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) + dx * ENFORCEMENT.CAMERA_ORBIT_SENSITIVITY * (state.invertRotation ? -1 : 1));
            cam.pitchDegrees = IsoMath.clampPitch((cam.pitchDegrees ?? IsoMath.DEFAULT_PITCH) + dy * 0.16);
            if (state.tutorialStep === 1 && moved > 24) completeTutorialStep(1);
            updateCameraHud();
          } else if (state.isPhotoMode || state.tool.kind === 'inspect' || state.tool.kind === 'relocate') {
            // Outside an active object drag (including empty ground in Move mode), camera moves normally
            if (state.oneFingerMode === 'ROTATE') {
              IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) + dx * ENFORCEMENT.CAMERA_ORBIT_SENSITIVITY * (state.invertRotation ? -1 : 1));
              cam.pitchDegrees = IsoMath.clampPitch((cam.pitchDegrees ?? IsoMath.DEFAULT_PITCH) + dy * 0.16);
              if (state.tutorialStep === 1 && moved > 24) {
                completeTutorialStep(1);
              }
            } else {
              const sinP = Math.max(0.32, Math.sin((IsoMath.clampPitch(cam.pitchDegrees) * Math.PI) / 180));
              cam.centerIsoX -= dx / cam.zoom;
              cam.centerIsoY -= dy / (cam.zoom * sinP);
              if (state.tutorialStep === 1 && moved > 24) {
                completeTutorialStep(1);
              }
            }
            updateCameraHud();
          } else if (state.tool.kind === 'path') {
            handleCanvasTap(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
          }
        }
      }
    });

    const release = (e) => {
      if (activeDragPointerId !== null) {
        if (e.pointerId !== activeDragPointerId) return;
        const rect = canvas.getBoundingClientRect();
        const park = activePark();
        const cam = park.camera;
        const session = state.moveSession;
        const wasDragged = dragMoved;
        activeDragPointerId = null;
        dragMoved = false;
        lastDragEvalKey = '';
        releaseCaptureSafely(e.pointerId);
        setDragVisualClasses(false, true);

        if (session && state.tool.kind === 'relocate') {
          const w = IsoMath.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam, rect.width, rect.height);
          const tx = session.targetKind === 'entrance' ? Math.floor(w.x) : Math.round(w.x - dragGrabOffset.dx);
          const ty = session.targetKind === 'entrance' ? Math.floor(w.y) : Math.round(w.y - dragGrabOffset.dy);
          session.isDragging = false;
          if (wasDragged || session.hasStagedDrop) {
            const check = applyMovePreview(park, session, tx, ty, session.staged.rotation, { worldX: w.x, worldY: w.y });
            session.hasStagedDrop = true;
            if (!check.valid) {
              triggerHaptic('warning');
              showToast(`${getMoveBlockedMessage(session, check.reason)} Drag to a green spot or tap Cancel.`);
            } else {
              triggerHaptic('light');
            }
          }
          updateHud();
        }
        return;
      }

      if (!pointers.has(e.pointerId)) return;
      const rect = canvas.getBoundingClientRect();
      if (pointers.size === 1 && !gestureWasMulti && downPt && moved < 12 && downButton !== 2) {
        handleCanvasTap(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height);
      }
      pointers.delete(e.pointerId);
      releaseCaptureSafely(e.pointerId);
      if (pointers.size < 2) { pinchDist = null; pinchMid = null; }
      if (pointers.size === 0) { gestureWasMulti = false; downPt = null; }
    };

    const cancelPointer = (e) => {
      if (activeDragPointerId !== null && e.pointerId === activeDragPointerId) {
        abortActiveObjectDrag(true);
        return;
      }
      pointers.delete(e.pointerId);
      releaseCaptureSafely(e.pointerId);
      if (pointers.size < 2) { pinchDist = null; pinchMid = null; }
      if (pointers.size === 0) { gestureWasMulti = false; downPt = null; moved = 0; }
    };

    const handleLostCapture = (e) => {
      if (activeDragPointerId !== null && e.pointerId === activeDragPointerId) {
        abortActiveObjectDrag(true);
        return;
      }
      if (pointers.has(e.pointerId)) {
        pointers.delete(e.pointerId);
        if (pointers.size < 2) { pinchDist = null; pinchMid = null; }
        if (pointers.size === 0) { gestureWasMulti = false; downPt = null; moved = 0; }
      }
    };

    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', cancelPointer);
    canvas.addEventListener('lostpointercapture', handleLostCapture);
    window.addEventListener('blur', () => {
      if (activeDragPointerId !== null) abortActiveObjectDrag(true);
      pointers.clear();
      pinchDist = null;
      pinchMid = null;
      gestureWasMulti = false;
      downPt = null;
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (activeDragPointerId !== null) return;
      const cam = activePark().camera;
      cam.zoom = Math.max(0.5, Math.min(3.5, cam.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateCameraHud();
    }, { passive: false });
  }

  function wireControls() {
    document.getElementById('rail-collapse-btn').onclick = () => { state.railCollapsed = true; updateHud(); };
    document.getElementById('side-rail-pull').onclick = () => { state.railCollapsed = false; updateHud(); };

    document.querySelectorAll('[data-tool]').forEach((b) => {
      b.onclick = () => {
        const k = b.dataset.tool;
        const nextTool = k === 'relocate' ? { kind: 'relocate', movingGate: false, structureId: null } : { kind: k };
        if (isTutorialActive() && !TutorialGate.isToolAllowed(nextTool)) {
          return tutorialLockNotice();
        }
        setTool(nextTool);
      };
    });

    document.querySelectorAll('#side-rail [data-tab]').forEach((b) => {
      b.onclick = () => {
        const tab = b.dataset.tab;
        if (!TutorialGate.isTabAllowed(tab)) return tutorialLockNotice();
        if (state.dockExpanded && state.activeTab === tab) {
          state.dockExpanded = false;
        } else {
          state.activeTab = tab;
          state.dockExpanded = true;
        }
        updateHud();
      };
    });

    document.querySelectorAll('[data-modal]').forEach((b) => {
      b.onclick = () => openModal(b.dataset.modal);
    });

    document.getElementById('rail-photo-mode-btn').onclick = () => {
      if (!TutorialGate.isExtraButtonAllowed()) return tutorialLockNotice();
      enterPhotoMode();
    };
    document.getElementById('rail-install-btn').onclick = () => {
      if (!TutorialGate.isExtraButtonAllowed()) return tutorialLockNotice();
      openModal('install');
    };
    document.getElementById('compact-install-btn').onclick = () => {
      if (!TutorialGate.isExtraButtonAllowed()) return tutorialLockNotice();
      openModal('install');
    };
    document.getElementById('compact-hub-btn').onclick = () => {
      openModal('settings');
    };

    document.querySelectorAll('.speed-btn').forEach((b) => {
      b.onclick = () => {
        const spd = Number(b.dataset.speed);
        if (!TutorialGate.isSpeedAllowed(spd)) {
          return tutorialLockNotice(isTutorialIntroPaused()
            ? 'Tap "Let\'s Go" on the tutorial card to start your park!'
            : 'Keep time running so guests pay gate admission!');
        }
        PauseManager.requestSpeed(spd);
        updateHud();
      };
    });

    document.getElementById('park-switcher-btn').onclick = () => {
      if (!TutorialGate.isExtraButtonAllowed()) return tutorialLockNotice();
      const dd = document.getElementById('park-dropdown');
      dd.classList.toggle('hidden');
      dd.innerHTML = Object.values(CATALOG.PARKS).map((pk) => {
        const ps = state.parks[pk.id];
        return `<button class="dropdown-item ${state.activeParkId === pk.id ? 'active' : ''}" data-pick-pk="${pk.id}">
          <div><strong>${pk.name}</strong><div style="font-size:10px;color:#a7c4b5">${ps.unlocked ? `${formatBarksRating(ps.rating)} • ${ps.structures.length} items` : `🔒 ${formatBarksRating(pk.unlockStars)} + $${pk.unlockCost}`}</div></div>
        </button>`;
      }).join('');
      dd.querySelectorAll('[data-pick-pk]').forEach((btn) => {
        btn.onclick = () => { dd.classList.add('hidden'); selectOrUnlockPark(btn.dataset.pickPk); };
      });
    };

    document.getElementById('weather-pill-btn').onclick = () => {
      if (!TutorialGate.isExtraButtonAllowed()) return tutorialLockNotice();
      const pop = document.getElementById('weather-popover');
      pop.classList.toggle('hidden');
      const park = activePark();
      const forecastRowsHtml = [park.weather, ...park.forecast].map((w, i) => {
        const info = CATALOG.WEATHER_TYPES.find((x) => x.id === w) || CATALOG.WEATHER_TYPES[0];
        return `<div class="ui-row"><span>${i === 0 ? 'Today' : `Day ${state.dayNumber + i}`}</span><strong>${info.ico} ${info.label}</strong></div>`;
      }).join('');
      const activeGuidance = getWeatherQueueGuidance(park.weather || 'SUNNY');
      document.getElementById('weather-popover-body').innerHTML = `${forecastRowsHtml}<div class="fg-meta" id="weather-queue-guidance" style="margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.12);line-height:1.35">${escapeHtml(activeGuidance)}</div>`;
    };
    document.getElementById('weather-close-btn').onclick = () => document.getElementById('weather-popover').classList.add('hidden');

    const compassExpandBtn = document.getElementById('compass-expand-btn');
    if (compassExpandBtn) {
      compassExpandBtn.onclick = (e) => {
        if (e && e.stopPropagation) e.stopPropagation();
        state.cameraControlsExpanded = !state.cameraControlsExpanded;
        if (state.cameraControlsExpanded && Barkedore && typeof Barkedore.closeAssistant === 'function') {
          Barkedore.closeAssistant();
        }
        updateHud();
      };
    }

    document.getElementById('compass-reset-btn').onclick = () => {
      const cam = activePark().camera;
      IsoMath.rotateAroundFocus(cam, 0);
      cam.pitchDegrees = IsoMath.DEFAULT_PITCH;
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateHud();
    };
    document.getElementById('cam-rot-ccw').onclick = () => {
      const cam = activePark().camera;
      IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) - 24);
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateCameraHud();
    };
    document.getElementById('cam-rot-cw').onclick = () => {
      const cam = activePark().camera;
      IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) + 24);
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateCameraHud();
    };
    document.getElementById('cam-tilt-up').onclick = () => {
      const cam = activePark().camera;
      cam.pitchDegrees = IsoMath.clampPitch((cam.pitchDegrees ?? IsoMath.DEFAULT_PITCH) + 8);
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateHud();
    };
    document.getElementById('cam-tilt-down').onclick = () => {
      const cam = activePark().camera;
      cam.pitchDegrees = IsoMath.clampPitch((cam.pitchDegrees ?? IsoMath.DEFAULT_PITCH) - 8);
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateHud();
    };
    document.getElementById('cam-eye-toggle').onclick = () => {
      const cam = activePark().camera;
      const cur = IsoMath.clampPitch(cam.pitchDegrees);
      cam.pitchDegrees = cur <= 24 ? IsoMath.DEFAULT_PITCH : IsoMath.EYE_LEVEL_PITCH;
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateHud();
    };
    const tutorialConfirmBtn = document.getElementById('tutorial-confirm-btn');
    if (tutorialConfirmBtn) {
      tutorialConfirmBtn.onclick = () => confirmTutorialIntro();
    }
    const tutorialContinueBtn = document.getElementById('tutorial-continue-btn');
    if (tutorialContinueBtn) {
      tutorialContinueBtn.onclick = () => advanceTutorialContinue();
    }
    const tutorialBackBtn = document.getElementById('tutorial-back-btn');
    if (tutorialBackBtn) {
      tutorialBackBtn.onclick = () => navigateTutorialBack();
    }
    const tutorialNextBtn = document.getElementById('tutorial-next-btn');
    if (tutorialNextBtn) {
      tutorialNextBtn.onclick = () => navigateTutorialNext();
    }
    document.getElementById('tutorial-skip-btn').onclick = () => {
      if (!isTutorialActive()) return;
      openModal('skipTutorialConfirm');
    };
    if (Barkedore) {
      if (typeof Barkedore.setActionHandlers === 'function') {
        Barkedore.setActionHandlers({
          openModal: (modalKind) => {
            if (!modalKind) return;
            if (!TutorialGate.isModalAllowed(modalKind)) {
              tutorialLockNotice();
              return;
            }
            if (modalKind === 'analytics') {
              uiFilters.analyticsTab = 'daily';
            }
            openModal(modalKind);
          },
          openMonthlyArchive: () => {
            if (!TutorialGate.isModalAllowed('analytics')) {
              tutorialLockNotice();
              return;
            }
            uiFilters.analyticsTab = 'monthly';
            uiFilters.selectedMonthlyIdx = 0;
            openModal('analytics');
          },
          closeInspector: () => {
            if (state.inspector) {
              state.inspector = null;
              renderInspector();
            }
          },
          closeCompass: () => {
            if (state.cameraControlsExpanded) {
              state.cameraControlsExpanded = false;
              const compassCluster = document.getElementById('compass-cluster');
              const compassExpandBtn = document.getElementById('compass-expand-btn');
              if (compassCluster && compassCluster.classList) compassCluster.classList.remove('is-expanded');
              if (compassExpandBtn && compassExpandBtn.setAttribute) compassExpandBtn.setAttribute('aria-expanded', 'false');
            }
          },
          getFreshContext: () => buildBarkedoreContext(activePark())
        });
      }
      Barkedore.wireDomEvents();
    }
    const importFileInput = document.getElementById('save-import-file-input');
    if (importFileInput) {
      importFileInput.addEventListener('change', (e) => {
        const file = e.target && e.target.files && e.target.files[0];
        if (!file) return;
        if (pendingImportCandidate || state.activeModal === 'importConfirm') {
          triggerHaptic('warning');
          showToast('Please confirm or cancel the active save import first.');
          return;
        }
        const maxBytes = SaveCore.MAX_IMPORT_BYTES || (12 * 1024 * 1024);
        if (typeof file.size === 'number' && file.size > maxBytes) {
          triggerHaptic('warning');
          showToast('Import failed: Save file exceeds the 12 MB safety limit.');
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          handleRawImportedSave(String(reader.result || ''), file.name);
        };
        reader.onerror = () => {
          showToast('Could not read the selected save file.');
        };
        reader.readAsText(file);
      });
    }
    document.getElementById('cam-zoom-in').onclick = () => {
      activePark().camera.zoom = Math.min(3.5, activePark().camera.zoom * 1.2);
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateHud();
    };
    document.getElementById('cam-zoom-out').onclick = () => {
      activePark().camera.zoom = Math.max(0.5, activePark().camera.zoom * 0.84);
      if (state.tutorialStep === 1) completeTutorialStep(1);
      updateHud();
    };
    const recenterBtn = document.getElementById('cam-recenter-btn');
    if (recenterBtn) {
      recenterBtn.onclick = () => {
        const cam = activePark().camera;
        focusWorld(18, 18);
        cam.zoom = 1.05;
        if (state.tutorialStep === 1) completeTutorialStep(1);
        updateCameraHud();
        showToast('Centered camera on park');
      };
    }

    const rotCcwBtn = document.getElementById('rotate-ccw-btn');
    const rotCwBtn = document.getElementById('rotate-cw-btn');
    const rotCancelBtn = document.getElementById('rotate-cancel-btn');
    const moveDoneBtn = document.getElementById('move-done-btn');
    if (rotCcwBtn) rotCcwBtn.onclick = () => tryRotateActivePlacement(-1);
    if (rotCwBtn) rotCwBtn.onclick = () => tryRotateActivePlacement(1);
    if (rotCancelBtn) {
      rotCancelBtn.onclick = () => {
        if (state.tool.kind === 'rotate') cancelRotateMode();
        else if (state.tool.kind === 'relocate') cancelMoveMode();
      };
    }
    if (moveDoneBtn) {
      moveDoneBtn.onclick = () => {
        if (state.tool.kind === 'rotate') {
          confirmRotateMode();
        } else if (state.tool.kind === 'relocate' && state.moveSession && (state.moveSession.hasStagedDrop || state.moveSession.isDragging)) {
          commitStagedMove();
        } else {
          setTool({ kind: 'inspect' });
        }
      };
    }

    document.getElementById('dock-hide-btn').onclick = () => { state.dockExpanded = false; updateHud(); };
    document.getElementById('dock-collapse-compact').onclick = () => { state.dockExpanded = false; updateHud(); };
    document.getElementById('dock-expand-pill').onclick = () => {
      const spec = currentTutorialSpec();
      if (spec) {
        if (spec.allowedTabs.length === 0) return tutorialLockNotice();
        state.activeTab = spec.allowedTabs[0];
      }
      state.dockExpanded = true;
      updateHud();
    };
    document.getElementById('insp-close-btn').onclick = () => { state.inspector = null; renderInspector(); updateTutorialUI(); };
    document.getElementById('modal-close-btn').onclick = closeModal;
    document.getElementById('modal-backdrop').onclick = (e) => { if (e.target.id === 'modal-backdrop') closeModal(); };

    // Photo Mode controls
    document.getElementById('photo-exit-btn').onclick = exitPhotoMode;
    document.getElementById('photo-shutter-btn').onclick = snapPhoto;
    document.getElementById('photo-open-gallery-btn').onclick = () => { exitPhotoMode(); openModal('gallery'); };
    document.getElementById('photo-freeze-btn').onclick = () => { state.simSpeed = state.simSpeed === 0 ? 1 : 0; updateHud(); };
    document.getElementById('photo-grid-btn').onclick = () => { state.photoGrid = !state.photoGrid; updatePhotoOverlay(); };
    document.getElementById('photo-stamp-btn').onclick = () => { state.photoStamp = !state.photoStamp; updatePhotoOverlay(); };
    document.getElementById('photo-rot-l').onclick = () => {
      const cam = activePark().camera;
      IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) - 18);
    };
    document.getElementById('photo-rot-r').onclick = () => {
      const cam = activePark().camera;
      IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) + 18);
    };

    // Keyboard shortcuts (WASD pan, Q/E rotate, R / Shift+R rotate item, Enter confirm rotate, Space pause)
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT') return;
      if (state.isPortraitBlocked) return;
      const cam = activePark().camera;
      if (e.key === 'w' || e.key === 'ArrowUp') { cam.centerIsoY -= 32 / cam.zoom; if (state.tutorialStep === 1) completeTutorialStep(1); }
      else if (e.key === 's' || e.key === 'ArrowDown') { cam.centerIsoY += 32 / cam.zoom; if (state.tutorialStep === 1) completeTutorialStep(1); }
      else if (e.key === 'a' || e.key === 'ArrowLeft') { cam.centerIsoX -= 32 / cam.zoom; if (state.tutorialStep === 1) completeTutorialStep(1); }
      else if (e.key === 'd' || e.key === 'ArrowRight') { cam.centerIsoX += 32 / cam.zoom; if (state.tutorialStep === 1) completeTutorialStep(1); }
      else if (e.key === 'q') { IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) - 18); if (state.tutorialStep === 1) completeTutorialStep(1); updateCameraHud(); }
      else if (e.key === 'e') { IsoMath.rotateAroundFocus(cam, (cam.rotationDegrees || 0) + 18); if (state.tutorialStep === 1) completeTutorialStep(1); updateCameraHud(); }
      else if (e.key === 'r' || e.key === 'R') {
        tryRotateActivePlacement(e.shiftKey ? -1 : 1);
      } else if (e.key === 'Enter' && state.tool.kind === 'rotate') {
        confirmRotateMode();
      } else if (e.key === 'Enter' && state.tool.kind === 'relocate' && state.moveSession && state.moveSession.hasStagedDrop) {
        commitStagedMove();
      } else if (e.key === ' ') {
        const baseSpd = PauseManager.isBuildTool(state.tool)
          ? (state.preBuildSpeed !== null ? state.preBuildSpeed : state.simSpeed)
          : state.simSpeed;
        const nextSpd = baseSpd === 0 ? 1 : 0;
        if (TutorialGate.isSpeedAllowed(nextSpd)) {
          PauseManager.requestSpeed(nextSpd);
          updateHud();
        }
      } else if (e.key === 'Escape') {
        if (state.activeModal) {
          closeModal();
        } else if (state.tool.kind === 'rotate') {
          cancelRotateMode();
        } else if (state.tool.kind === 'relocate') {
          cancelMoveMode();
        } else {
          setTool({ kind: 'inspect' });
        }
      }
    });

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      updateHud();
    });

    if (window.BarkitectViewport && typeof window.BarkitectViewport.onChange === 'function') {
      window.BarkitectViewport.onChange(syncViewportLayout);
    }
    window.addEventListener('resize', scheduleViewportSync);
    window.addEventListener('orientationchange', () => {
      tryLockLandscapeOrientation();
      scheduleViewportSync();
    });
    if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.addEventListener === 'function') {
      screen.orientation.addEventListener('change', () => {
        tryLockLandscapeOrientation();
        scheduleViewportSync();
      });
    }
    if (window.matchMedia) {
      try {
        const mqPortrait = window.matchMedia('(orientation: portrait)');
        if (typeof mqPortrait.addEventListener === 'function') {
          mqPortrait.addEventListener('change', scheduleViewportSync);
        } else if (typeof mqPortrait.addListener === 'function') {
          mqPortrait.addListener(scheduleViewportSync);
        }
        const mqAspect = window.matchMedia('(max-aspect-ratio: 1/1)');
        if (typeof mqAspect.addEventListener === 'function') {
          mqAspect.addEventListener('change', scheduleViewportSync);
        } else if (typeof mqAspect.addListener === 'function') {
          mqAspect.addListener(scheduleViewportSync);
        }
      } catch (_) {}
    }
    window.addEventListener('pointerdown', tryLockLandscapeOrientation, { once: true, passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', scheduleViewportSync);
      window.visualViewport.addEventListener('scroll', scheduleViewportSync);
    }
    if (typeof ResizeObserver !== 'undefined') {
      try {
        new ResizeObserver(scheduleViewportSync).observe(document.documentElement);
      } catch (_) {}
    }
    // Prevent iOS Safari page-level pinch zoom from shrinking the fixed game viewport
    document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
    document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false });
    tryLockLandscapeOrientation();
    syncViewportLayout();
  }

  // ---------- MANDATORY ORIENTATION GUARD & STABILIZATION ----------
  const STALE_ORIENTATION_GRACE_MS = 220;
  let lastVpW = 0;
  let lastVpH = 0;
  let vpTimers = [];
  let landscapeStabilizeTimer = null;
  let landscapeStabilizeCandidate = null;
  let onOrientationResumeSync = null;
  let orientationGraceUntilTs = 0;

  function getNowMs() {
    const hooks = B.__BOOT_TEST_HOOKS__;
    if (hooks && typeof hooks.nowFn === 'function') {
      return hooks.nowFn();
    }
    if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
      return performance.now();
    }
    return Date.now();
  }

  function beginOrientationGraceWindow(ms = STALE_ORIENTATION_GRACE_MS) {
    const until = getNowMs() + Math.max(0, ms);
    if (until > orientationGraceUntilTs) {
      orientationGraceUntilTs = until;
    }
  }

  function getOrientationHint() {
    if (window.BarkitectViewport && typeof window.BarkitectViewport.getOrientationHint === 'function') {
      return window.BarkitectViewport.getOrientationHint();
    }
    try {
      if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.type === 'string') {
        const t = screen.orientation.type.toLowerCase();
        if (t.startsWith('landscape')) return 'landscape';
        if (t.startsWith('portrait')) return 'portrait';
      }
    } catch (_) {}
    try {
      if (typeof window.orientation === 'number' && Number.isFinite(window.orientation)) {
        const angle = Math.abs(window.orientation) % 180;
        if (angle === 90) return 'landscape';
        if (angle === 0) return 'portrait';
      }
    } catch (_) {}
    return null;
  }

  function setRootOrientationClasses(isPortrait) {
    const root = document.documentElement;
    if (root && root.classList && typeof root.classList.toggle === 'function') {
      root.classList.toggle('vp-portrait', !!isPortrait);
      root.classList.toggle('vp-landscape', !isPortrait);
    }
  }

  function getTrueViewportSize() {
    if (window.BarkitectViewport && typeof window.BarkitectViewport.measure === 'function') {
      return window.BarkitectViewport.measure();
    }
    const vv = window.visualViewport;
    const winW = Math.round(window.innerWidth || 0);
    const winH = Math.round(window.innerHeight || 0);
    const docW = Math.round((document.documentElement && document.documentElement.clientWidth) || 0);
    const docH = Math.round((document.documentElement && document.documentElement.clientHeight) || 0);
    const vvScale = (vv && typeof vv.scale === 'number' && Number.isFinite(vv.scale) && vv.scale > 0) ? vv.scale : 1;
    const vvW = (vv && vv.width > 0) ? Math.round(vv.width * vvScale) : 0;
    const vvH = (vv && vv.height > 0) ? Math.round(vv.height * vvScale) : 0;
    let w = vvW || winW || docW || 1;
    let h = vvH || winH || docH || 1;
    if (winW > 0 && winH > 0 && vvW > 0 && vvH > 0) {
      const winPortrait = winW <= winH;
      const vvPortrait = vvW <= vvH;
      const sameHeightUnfold = Math.abs(winH - vvH) <= 24 && Math.abs(winW - vvW) > 24;
      if (sameHeightUnfold) {
        w = Math.max(winW, vvW);
        h = Math.max(winH, vvH);
      } else if (winPortrait !== vvPortrait) {
        const hint = getOrientationHint();
        if (hint === 'landscape') {
          if (!vvPortrait) {
            w = vvW;
            h = vvH;
          } else {
            w = winW;
            h = winH;
          }
        } else if (hint === 'portrait') {
          if (vvPortrait) {
            w = vvW;
            h = vvH;
          } else {
            w = winW;
            h = winH;
          }
        } else {
          const docPortrait = (docW > 0 && docH > 0) ? (docW <= docH) : null;
          if (docPortrait !== null && docPortrait === vvPortrait) {
            w = vvW;
            h = vvH;
          } else if (!vvPortrait && winPortrait && (vvW * vvH) > (winW * winH * 1.15)) {
            w = vvW;
            h = vvH;
          } else {
            w = winW;
            h = winH;
          }
        }
      } else if (vvScale <= 1.02 && Math.abs(winW - vvW) > 24) {
        w = Math.max(winW, vvW);
        h = Math.max(winH, vvH);
      }
    }
    return {
      w: Math.max(1, w),
      h: Math.max(1, h)
    };
  }

  function isMobileTouchDevice() {
    const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    const noHover = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
    const touchPts = (navigator.maxTouchPoints || 0) > 0;
    const ua = navigator.userAgent || '';
    const mobileUa = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua);
    return mobileUa || (coarse && touchPts && noHover);
  }

  // Authoritative strict portrait detection across ALL devices & viewports:
  // Measured positive viewport dimensions are authoritative (width <= height is portrait).
  // CSS max-aspect-ratio: 1/1 is consulted only when valid positive dimensions are unavailable.
  function isPortraitViewport(w, h) {
    const width = Number(w) || 0;
    const height = Number(h) || 0;
    if (width > 0 && height > 0) {
      return width <= height;
    }
    try {
      if (window.matchMedia && window.matchMedia('(max-aspect-ratio: 1/1)').matches) {
        return true;
      }
    } catch (_) {}
    return true;
  }

  function tryLockLandscapeOrientation() {
    if (!isMobileTouchDevice()) return;
    try {
      if (typeof screen !== 'undefined' && screen.orientation && typeof screen.orientation.lock === 'function') {
        const p = screen.orientation.lock('landscape');
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (_) {}
  }

  function clearLandscapeStabilizeTimer() {
    if (landscapeStabilizeTimer !== null) {
      clearTimeout(landscapeStabilizeTimer);
      landscapeStabilizeTimer = null;
    }
    landscapeStabilizeCandidate = null;
    if (state) state.orientationStabilizing = false;
  }

  function completeStabilizedLandscapeResume(curW, curH) {
    clearLandscapeStabilizeTimer();
    orientationGraceUntilTs = 0;
    state._vpW = curW;
    state._vpH = curH;
    lastVpW = curW;
    lastVpH = curH;
    if (document.documentElement && document.documentElement.style && typeof document.documentElement.style.setProperty === 'function') {
      document.documentElement.style.setProperty('--vp-w', `${curW}px`);
      document.documentElement.style.setProperty('--vp-h', `${curH}px`);
    }
    // Recalculate canvas/WebGL/DPR/camera and render a clean landscape frame BEFORE dismissing overlay & resuming
    if (typeof onOrientationResumeSync === 'function') {
      onOrientationResumeSync(curW, curH);
    }
    setRootOrientationClasses(false);
    const overlay = document.getElementById('portrait-rotate-overlay');
    if (overlay) overlay.classList.add('hidden');
    PauseManager.setPortraitBlocked(false);
    updateHud();
  }

  function syncOrientationGuard(w, h, opts) {
    const overlay = document.getElementById('portrait-rotate-overlay');
    const portraitNow = isPortraitViewport(w, h);
    const immediate = !!(opts && opts.immediate);

    if (portraitNow) {
      const canDeferStalePortrait = !state.isPortraitBlocked &&
        !immediate &&
        getOrientationHint() === 'landscape' &&
        getNowMs() < orientationGraceUntilTs;
      if (canDeferStalePortrait) {
        // Cold launch or background resume briefly delivered stale portrait dimensions while hardware
        // orientation already reports landscape — defer blocking until the settled frame or grace expiry.
        setRootOrientationClasses(false);
        if (overlay) overlay.classList.add('hidden');
        return true;
      }
      // Immediately cancel any in-flight landscape resume, abort any active object drag, & lock simulation in portrait
      if (abortActiveObjectDragRef) abortActiveObjectDragRef(true);
      if (Barkedore) Barkedore.closeAssistant();
      clearLandscapeStabilizeTimer();
      setRootOrientationClasses(true);
      if (overlay) overlay.classList.remove('hidden');
      const wasBlocked = !!state.isPortraitBlocked;
      PauseManager.setPortraitBlocked(true);
      if (!wasBlocked) updateHud();
      return true;
    }

    // Valid landscape viewport (width > height)
    orientationGraceUntilTs = 0;
    if (!state.isPortraitBlocked) {
      clearLandscapeStabilizeTimer();
      setRootOrientationClasses(false);
      if (overlay) overlay.classList.add('hidden');
      return false;
    }

    // Returning from Portrait -> Landscape: keep overlay up, vp-portrait class active, & game paused until dimensions stabilize
    if (immediate) {
      completeStabilizedLandscapeResume(w, h);
      return false;
    }

    const hooks = B.__BOOT_TEST_HOOKS__ || null;
    const stabilizeDelayMs = (hooks && typeof hooks.landscapeStabilizeMs === 'number' && hooks.landscapeStabilizeMs >= 0)
      ? hooks.landscapeStabilizeMs
      : 160;

    state.orientationStabilizing = true;
    setRootOrientationClasses(true);
    if (overlay) overlay.classList.remove('hidden');

    const alreadyTrackingSame = landscapeStabilizeTimer !== null &&
      landscapeStabilizeCandidate &&
      Math.abs(landscapeStabilizeCandidate.w - w) <= 2 &&
      Math.abs(landscapeStabilizeCandidate.h - h) <= 2;

    if (alreadyTrackingSame) {
      return true;
    }

    if (landscapeStabilizeTimer !== null) {
      clearTimeout(landscapeStabilizeTimer);
      landscapeStabilizeTimer = null;
    }
    landscapeStabilizeCandidate = { w, h };

    landscapeStabilizeTimer = setTimeout(() => {
      landscapeStabilizeTimer = null;
      const latest = getTrueViewportSize();
      if (isPortraitViewport(latest.w, latest.h)) {
        // Rotated back into portrait before stabilizing -> stay safely blocked
        syncOrientationGuard(latest.w, latest.h);
        return;
      }
      if (
        landscapeStabilizeCandidate &&
        (Math.abs(latest.w - landscapeStabilizeCandidate.w) > 2 || Math.abs(latest.h - landscapeStabilizeCandidate.h) > 2)
      ) {
        // Viewport is still animating/settling -> run one more short stability check
        syncOrientationGuard(latest.w, latest.h);
        return;
      }
      completeStabilizedLandscapeResume(latest.w, latest.h);
    }, stabilizeDelayMs);

    return true;
  }

  function syncViewportLayout() {
    if (window.scrollX !== 0 || window.scrollY !== 0) {
      try { window.scrollTo(0, 0); } catch (_) {}
    }
    const { w, h } = getTrueViewportSize();
    const blocked = syncOrientationGuard(w, h);
    // Do not push portrait dimensions into active game canvas cache while blocked (prevents visual jumping)
    if (!blocked) {
      state._vpW = w;
      state._vpH = h;
      if (w !== lastVpW || h !== lastVpH) {
        lastVpW = w;
        lastVpH = h;
        if (document.documentElement && document.documentElement.style && typeof document.documentElement.style.setProperty === 'function') {
          document.documentElement.style.setProperty('--vp-w', `${w}px`);
          document.documentElement.style.setProperty('--vp-h', `${h}px`);
        }
        updateHud();
      }
    } else if (state.isPortraitBlocked && document.documentElement && document.documentElement.style && typeof document.documentElement.style.setProperty === 'function') {
      // Keep full-viewport CSS vars updated so the portrait overlay itself always fills 100% of the screen
      document.documentElement.style.setProperty('--vp-w', `${w}px`);
      document.documentElement.style.setProperty('--vp-h', `${h}px`);
    }
    return { w, h, blocked };
  }

  function scheduleViewportSync() {
    syncViewportLayout();
    for (const tid of vpTimers) clearTimeout(tid);
    vpTimers = [
      setTimeout(syncViewportLayout, 60),
      setTimeout(syncViewportLayout, 180),
      setTimeout(syncViewportLayout, 260),
      setTimeout(syncViewportLayout, 420),
      setTimeout(syncViewportLayout, 750)
    ];
  }

  // ---------- BOOTSTRAP & PWA LIFECYCLE ----------
  let bootStarted = false;
  let bootCompleted = false;
  let systemsWired = false;
  let mainLoopStarted = false;
  let autosaveIntervalId = null;
  let swRegistered = false;
  let appBackgrounded = false;
  let lastReportedGameStateKey = '';

  function computeAndroidGameState() {
    if (state && state.isBootLoading) {
      return { isLoading: true, mode: 'none' };
    }
    if (appBackgrounded || (state && (state.isPortraitBlocked || state.activeModal))) {
      return { isLoading: false, mode: 'none' };
    }
    return { isLoading: false, mode: 'gameplay_interruptible' };
  }

  function syncAndroidGameState(force = false) {
    const next = computeAndroidGameState();
    const key = `${next.isLoading ? 1 : 0}:${next.mode}`;
    if (!force && key === lastReportedGameStateKey) return next;
    lastReportedGameStateKey = key;
    const native = typeof window !== 'undefined' ? window.BarkitectNative : null;
    if (native && typeof native.reportGameState === 'function') {
      try {
        native.reportGameState(next.isLoading, next.mode);
      } catch (_) {
        // Ignore bridge invocation failures gracefully
      }
    }
    return next;
  }
  let pendingSwUpdateNotice = false;
  let initAttemptCount = 0;

  function applyFreshLaunchSimulationSpeed() {
    if (isTutorialIntroPaused()) {
      if (state.isPortraitBlocked) state.prePortraitSpeed = 0;
      state.simSpeed = 0;
      return;
    }
    if (state.isPortraitBlocked) {
      state.prePortraitSpeed = 1;
      state.simSpeed = 0;
      return;
    }
    if (state.preDecisionSpeed !== null) {
      state.preDecisionSpeed = 1;
      state.simSpeed = 0;
      return;
    }
    // Every genuine fresh launch (other than Step 0 intro pause) starts unpaused at normal 1x speed
    state.simSpeed = 1;
  }

  function start() {
    // Guard against duplicate initialization on accidental re-entry or resume events
    if (bootStarted) return;
    bootStarted = true;

    // Claim orientation class ownership from #early-viewport-bootstrap so CSS & runtime never conflict
    if (window.BarkitectViewport && typeof window.BarkitectViewport.setOrientationClassOwner === 'function') {
      window.BarkitectViewport.setOrientationClassOwner('runtime');
    }
    // Allow a narrow cold-launch grace window only when hardware orientation already reports landscape
    beginOrientationGraceWindow();

    // Synchronize viewport CSS variables & enforce mandatory portrait guard immediately on frame 0 (even over launch splash)
    if (window.BarkitectViewport && typeof window.BarkitectViewport.sync === 'function') {
      const vp = window.BarkitectViewport.sync();
      state._vpW = vp.w;
      state._vpH = vp.h;
    } else {
      const vp = getTrueViewportSize();
      state._vpW = vp.w;
      state._vpH = vp.h;
    }
    const initialBlocked = syncOrientationGuard(state._vpW, state._vpH);
    if (initialBlocked && !state.isPortraitBlocked) {
      scheduleViewportSync();
    }

    const testHooks = B.__BOOT_TEST_HOOKS__ || null;
    const loadingOverlayEl = document.getElementById('launch-loading-screen');
    const useLoadingScreen = !!(B.LoadingScreen && loadingOverlayEl && !B.LoadingScreen.hasCompleted());

    let skyCanvas = null;
    let skyCtx = null;
    let glCanvas = null;
    let glRenderer = null;
    let canvas = null;
    let ctx = null;
    let hudCashEl = null;
    let hudRatingEl = null;
    let hudRatingFillEl = null;
    let badgeGuestsEl = null;

    let lastTs = performance.now();
    let hudAccum = 0;
    let lastSkyKey = '';
    let lastSkyDrawTs = -1000;
    let lastRenderTs = -1000;
    let renderStrideCounter = 0;
    let lastRenderStride = 1;
    let androidGameMode = 'standard';
    let androidGameModeExplicitlySet = false;
    let nativeDisplayRefreshHz = null;
    let rafIntervalSamples = [];
    const RAF_MEDIAN_WINDOW = 9;
    const MAX_SIM_SUBSTEP = 0.05;
    const MAX_FOREGROUND_CATCHUP = 0.25;

    function isNativeAndroidHost() {
      return typeof window !== 'undefined' && Boolean(window.BarkitectNative);
    }

    function normalizeAndroidGameMode(raw) {
      const m = String(raw || '').trim().toLowerCase();
      if (m === 'performance' || m === 'battery' || m === 'custom') return m;
      return 'standard';
    }

    function snapRefreshRateHz(rawHz) {
      if (!Number.isFinite(rawHz) || rawHz < 24 || rawHz > 240) return 60;
      const standardRates = [30, 48, 60, 90, 120, 144];
      for (const r of standardRates) {
        if (Math.abs(rawHz - r) <= 3.5) return r;
      }
      return Math.round(rawHz);
    }

    function recordRafInterval(deltaMs) {
      if (!Number.isFinite(deltaMs) || deltaMs < 4 || deltaMs > 45) return;
      rafIntervalSamples.push(deltaMs);
      if (rafIntervalSamples.length > RAF_MEDIAN_WINDOW) {
        rafIntervalSamples.shift();
      }
    }

    function getEstimatedRefreshHz() {
      if (rafIntervalSamples.length >= 5) {
        const sorted = rafIntervalSamples.slice().sort((a, b) => a - b);
        const medianMs = sorted[Math.floor(sorted.length / 2)];
        if (medianMs > 0) return snapRefreshRateHz(1000 / medianMs);
      }
      if (Number.isFinite(nativeDisplayRefreshHz) && nativeDisplayRefreshHz >= 24 && nativeDisplayRefreshHz <= 240) {
        return snapRefreshRateHz(nativeDisplayRefreshHz);
      }
      return 60;
    }

    function computeRenderStride(mode, estHz, pacingActive) {
      if (!pacingActive) return 1;
      if (mode === 'performance') return 1;
      if (mode === 'battery') {
        return Math.max(1, Math.round(estHz / 30));
      }
      // Standard & Custom: integer VSync divisor targeting ~60 FPS without dropping to 45 FPS on 90 Hz
      return Math.max(1, Math.floor((estHz + 2) / 60));
    }

    function getAndroidGameModeProfile() {
      const pacingActive = isNativeAndroidHost() || androidGameModeExplicitlySet;
      const estHz = getEstimatedRefreshHz();
      const stride = computeRenderStride(androidGameMode, estHz, pacingActive);
      const isBattery = pacingActive && androidGameMode === 'battery';
      return {
        mode: pacingActive ? androidGameMode : 'standard',
        pacingActive,
        estimatedRefreshHz: estHz,
        stride,
        maxDpr: isBattery ? 1 : 2,
        skyIntervalMs: isBattery ? 250 : 83
      };
    }

    function applyAndroidGameMode(rawMode) {
      androidGameModeExplicitlySet = true;
      const nextMode = normalizeAndroidGameMode(rawMode);
      const changed = nextMode !== androidGameMode;
      androidGameMode = nextMode;
      if (!changed) return getAndroidGameModeProfile();
      renderStrideCounter = 0;
      lastRenderTs = -1000;
      lastSkyKey = '';
      const cw = Math.max(1, state._vpW || Math.round(window.innerWidth || 1));
      const ch = Math.max(1, state._vpH || Math.round(window.innerHeight || 1));
      if (cw > ch && !state.isPortraitBlocked && mainLoopStarted) {
        syncCanvasAndRenderFrame(cw, ch, performance.now(), true);
      }
      return getAndroidGameModeProfile();
    }

    function applyDisplayRefreshHz(rawHz) {
      const numeric = Number(rawHz);
      if (!Number.isFinite(numeric) || numeric < 24 || numeric > 240) return getAndroidGameModeProfile();
      nativeDisplayRefreshHz = numeric;
      // Clear stale rAF samples so live refresh transitions take effect immediately while new samples verify
      rafIntervalSamples = [];
      renderStrideCounter = 0;
      return getAndroidGameModeProfile();
    }

    function resetFrameClock() {
      lastTs = performance.now();
    }

    function syncCanvasAndRenderFrame(cw, ch, ts, forceSky) {
      const rawDpr = window.devicePixelRatio || 1;
      const modeProfile = getAndroidGameModeProfile();
      // Cap DPR at 2x (or 1x in Android Battery Game Mode) while keeping DOM HUD at full native resolution
      const dpr = Math.min(rawDpr, modeProfile.maxDpr, 4096 / Math.max(1, cw, ch));
      const pw = Math.max(1, Math.round(cw * dpr));
      const ph = Math.max(1, Math.round(ch * dpr));
      if (canvas && (canvas.width !== pw || canvas.height !== ph)) {
        canvas.width = pw;
        canvas.height = ph;
        if (skyCanvas) { skyCanvas.width = pw; skyCanvas.height = ph; }
        if (glCanvas) { glCanvas.width = pw; glCanvas.height = ph; }
        lastSkyKey = '';
      }
      if (forceSky) lastSkyKey = '';

      if (ctx) {
        if (glRenderer && glRenderer.ready && skyCtx) {
          const pk = activePark();
          const cam = pk.camera;
          const skyKey = `${pk.parkId}|${pk.weather}|${state.goldenHour ? 1 : 0}|${Math.round((cam.rotationDegrees || 0) * 2)}|${Math.round((cam.pitchDegrees || 38) * 2)}|${cw}x${ch}`;
          // Redraw horizon sky immediately on camera/weather/golden-hour change, else ~12fps (or ~4fps in Battery mode)
          if (skyKey !== lastSkyKey || (ts - lastSkyDrawTs) >= modeProfile.skyIntervalMs) {
            lastSkyKey = skyKey;
            lastSkyDrawTs = ts;
            skyCtx.save();
            skyCtx.scale(dpr, dpr);
            ParkRenderer.renderHorizonSky(skyCtx, cw, ch, state, CATALOG);
            skyCtx.restore();
          }

          glRenderer.render(cw, ch, state, CATALOG);

          ctx.save();
          ctx.scale(dpr, dpr);
          ParkRenderer.renderOverlay2D(ctx, cw, ch, state, CATALOG);
          ctx.restore();
        } else {
          ctx.save();
          ctx.scale(dpr, dpr);
          ParkRenderer.render(ctx, cw, ch, state, CATALOG);
          ctx.restore();
        }
      }
    }

    onOrientationResumeSync = (cw, ch) => {
      if (cw > ch) {
        syncCanvasAndRenderFrame(cw, ch, performance.now(), true);
      }
      resetFrameClock();
    };

    function ensureRenderLoop() {
      if (mainLoopStarted) return;
      mainLoopStarted = true;
      resetFrameClock();

      function frame(ts) {
        if (state.isPortraitBlocked) {
          // Keep frame clock synced while paused in portrait so zero large dt spike accumulates on resume
          lastTs = ts;
          requestAnimationFrame(frame);
          return;
        }

        const rawDtMs = Math.max(0, ts - lastTs);
        lastTs = ts;
        recordRafInterval(rawDtMs);

        // Use cached landscape viewport dimensions from ResizeObserver/resize events (zero per-frame DOM reflow)
        const cw = Math.max(1, state._vpW || Math.round(window.innerWidth || 1));
        const ch = Math.max(1, state._vpH || Math.round(window.innerHeight || 1));

        // Guard against an unnotified transient portrait frame slipping into the render loop
        if (cw <= ch) {
          syncOrientationGuard(cw, ch);
          requestAnimationFrame(frame);
          return;
        }

        // Simulation runs on every rAF tick, strictly decoupled from render stride throttling.
        // Foreground frame hitches up to 250ms sub-step cleanly at <= 50ms so zero simulation time is lost,
        // while multi-second stalls/pauses stay safely bounded.
        const simElapsed = appBackgrounded ? 0 : Math.min(MAX_FOREGROUND_CATCHUP, rawDtMs / 1000);
        if (!appBackgrounded && simElapsed > 0) {
          const tutActiveNow = isTutorialActive();
          let remaining = simElapsed;
          while (remaining > 1e-6) {
            const step = Math.min(MAX_SIM_SUBSTEP, remaining);
            simulateTick(step);
            if (Barkedore && tutActiveNow) {
              Barkedore.tick(step, buildBarkedoreContext(activePark()));
            }
            remaining -= step;
          }
          if (Barkedore && !tutActiveNow && typeof Barkedore.shouldSampleContext === 'function') {
            if (Barkedore.shouldSampleContext(simElapsed, false)) {
              Barkedore.tick(Barkedore.ASSISTANT_REFRESH_INTERVAL_SEC || 0.75, buildBarkedoreContext(activePark()));
            }
          }
        }

        const modeProfile = getAndroidGameModeProfile();
        const stride = modeProfile.stride;
        if (stride !== lastRenderStride) {
          lastRenderStride = stride;
          renderStrideCounter = 0;
        }
        const shouldRender = stride <= 1 || rawDtMs >= 50 || renderStrideCounter === 0;
        if (shouldRender) {
          lastRenderTs = ts;
          syncCanvasAndRenderFrame(cw, ch, ts, false);
          renderStrideCounter = stride > 1 ? 1 : 0;
        } else {
          renderStrideCounter = (renderStrideCounter + 1) % stride;
        }

        hudAccum += simElapsed;
        if (hudAccum > 0.35) {
          hudAccum = 0;
          const pk = activePark();
          if (hudCashEl) {
            hudCashEl.textContent = formatHudCash(state.cash);
            hudCashEl.classList.toggle('debt', state.cash < 0);
            hudCashEl.classList.toggle('low-cash', state.cash >= 0 && state.cash < 100);
          }
          if (hudRatingEl) {
            hudRatingEl.textContent = formatCompactBarksRating(pk.rating);
            hudRatingEl.title = `Park Barks Rating: ${formatBarksRating(pk.rating)}`;
          }
          if (hudRatingFillEl) hudRatingFillEl.style.width = `${Math.min(100, Math.max(4, (pk.rating / 5) * 100)).toFixed(1)}%`;
          syncLiveHudBadges(pk);
          if (isTutorialActive()) {
            updateTutorialUI();
          }
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    }

    function wireRuntimeSystemsOnce() {
      if (systemsWired) return;
      systemsWired = true;

      initCanvasInput(canvas);
      wireControls();

      window.BarkitectSaveBridge = {
        onExportResult: (ok, cancelled, message) => {
          if (cancelled) {
            showToast(message || 'Export cancelled.');
          } else if (ok) {
            triggerHaptic('medium');
            showToast(message || 'Save exported successfully!');
          } else {
            triggerHaptic('warning');
            showToast(message || 'Save export failed.');
          }
        },
        onImportResult: (ok, cancelled, rawJson, displayName, errorMessage) => {
          if (cancelled) {
            showToast(errorMessage || 'Import cancelled.');
            return;
          }
          if (!ok) {
            triggerHaptic('warning');
            showToast(errorMessage || 'Could not read selected save file.');
            return;
          }
          handleRawImportedSave(rawJson, displayName);
        }
      };

      window.BarkitectGameModeBridge = {
        onGameModeChanged: (mode) => applyAndroidGameMode(mode),
        onDisplayRefreshChanged: (hz) => applyDisplayRefreshHz(hz),
        getGameMode: () => androidGameMode,
        getProfile: () => getAndroidGameModeProfile(),
        getGameState: () => computeAndroidGameState()
      };
      if (typeof window.BarkitectDisplayRefreshHz === 'number' && Number.isFinite(window.BarkitectDisplayRefreshHz)) {
        applyDisplayRefreshHz(window.BarkitectDisplayRefreshHz);
      }
      if (typeof window.BarkitectGameMode === 'string' && window.BarkitectGameMode) {
        applyAndroidGameMode(window.BarkitectGameMode);
      }
      syncAndroidGameState(true);

      window.BarkitectApp = {
        flushSave: () => {
          if (!state.isBootLoading) saveState(true);
        },
        setPaused: (paused) => {
          if (paused) {
            appBackgrounded = true;
            syncAndroidGameState();
            if (!state.isBootLoading) saveState(true);
          } else {
            appBackgrounded = false;
            resetFrameClock();
            syncAndroidGameState();
          }
        },
        handleAndroidBack: () => {
          if (state.isBootLoading || state.isPortraitBlocked) return true;
          if (state.activeModal) {
            if (state.activeModal === 'importConfirm') {
              pendingImportCandidate = null;
            } else if (state.activeModal === 'hireConfirm') {
              cancelPendingHire();
              return true;
            } else if (state.activeModal === 'staffPayRequest') {
              pendingPayRequestStaffId = null;
            }
            closeModal();
            return true;
          }
          if (state.isPhotoMode) {
            exitPhotoMode();
            return true;
          }
          if (state.tool && state.tool.kind === 'rotate') {
            cancelRotateMode();
            return true;
          }
          if (state.tool && state.tool.kind === 'relocate') {
            cancelMoveMode();
            return true;
          }
          if (state.tool && state.tool.kind !== 'inspect') {
            setTool({ kind: 'inspect' });
            return true;
          }
          if (state.inspector) {
            state.inspector = null;
            renderInspector();
            updateTutorialUI();
            return true;
          }
          return false;
        }
      };

      // Periodic unified autosave every 20 seconds (same pipeline as manual save & lifecycle flush)
      if (autosaveIntervalId === null) {
        autosaveIntervalId = setInterval(() => {
          if (!state.isBootLoading && !state.isPhotoMode && state.activeModal !== 'importConfirm' && state.activeModal !== 'resetConfirm') {
            saveState(true);
          }
        }, 20000);
      }

      let lastResumeTriggerTs = -1000;
      function handleBackgroundPause() {
        if (appBackgrounded) {
          if (!state.isBootLoading) saveState(true);
          return;
        }
        appBackgrounded = true;
        syncAndroidGameState();
        if (!state.isBootLoading) saveState(true);
      }
      function handleForegroundResume() {
        const now = getNowMs();
        const wasBackgrounded = appBackgrounded;
        if (!wasBackgrounded && (now - lastResumeTriggerTs) < 50) return;
        lastResumeTriggerTs = now;
        appBackgrounded = false;
        resetFrameClock();
        if (!state.isPortraitBlocked) {
          beginOrientationGraceWindow();
        }
        tryLockLandscapeOrientation();
        scheduleViewportSync();
        syncAndroidGameState();
      }

      window.addEventListener('pagehide', handleBackgroundPause);
      window.addEventListener('pageshow', handleForegroundResume);
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          handleBackgroundPause();
        } else {
          handleForegroundResume();
        }
      });

      // Register Service Worker for offline + installable PWA (skipped inside Android WebView,
      // where MainActivity registers window.BarkitectNative before loadUrl and serves APK assets offline).
      // Safe update policy: flush save and apply update on the player's next launch (no mid-session reload)
      const isAndroidWebViewHost = typeof window !== 'undefined' && Boolean(window.BarkitectNative);
      if (!isAndroidWebViewHost && 'serviceWorker' in navigator && navigator.serviceWorker && !swRegistered) {
        swRegistered = true;
        const hadController = !!navigator.serviceWorker.controller;
        let swUpdateNotified = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (!hadController || swUpdateNotified) return;
          swUpdateNotified = true;
          if (!state.isBootLoading) {
            saveState(true, { force: true });
            showToast('Update ready — new version will apply on your next launch.');
          } else {
            pendingSwUpdateNotice = true;
          }
        });
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
          .then((reg) => reg.update().catch(() => {}))
          .catch(() => {});
      }
    }

    function finishBootReveal() {
      state.isBootLoading = false;
      bootCompleted = true;
      resetFrameClock();

      // Apply fresh-launch simulation speed policy (1x unpaused unless Step 0 intro pause or blocking modal/portrait)
      applyFreshLaunchSimulationSpeed();

      // Restore any pending decision modal cleanly across reloads
      const curPark = activePark();
      if (curPark.pendingBanEscalationProfileId) {
        pauseForDecisionModal('fourthBanEscalation');
      } else if (curPark.pendingMonthlySummary) {
        pauseForDecisionModal('monthlySummary');
      }

      updateHud();
      syncAndroidGameState();

      if (initialLoadStatus) {
        if (initialLoadStatus.unsupportedSchemaVersion) {
          const verNote = initialLoadStatus.foundVersion ? ` (v${initialLoadStatus.foundVersion})` : '';
          showToast(`Newer park save${verNote} detected and preserved safely — update Barkitect Tycoon to load it. Autosave is paused.`);
        } else if (initialLoadStatus.recoveredFromBackup) {
          showToast('Recovered your park from automatic backup save!');
        } else if (initialLoadStatus.migratedFrom === 'legacy-android') {
          showToast('Imported your existing park into the unified save system!');
        }
      }
      if (pendingSwUpdateNotice) {
        pendingSwUpdateNotice = false;
        saveState(true, { force: true });
        showToast('Update ready — new version will apply on your next launch.');
      }
    }

    function runStageHook(stageKey) {
      if (testHooks && typeof testHooks.onStage === 'function') {
        testHooks.onStage(stageKey, initAttemptCount);
      }
    }

    function runInitializationPipeline() {
      initAttemptCount += 1;
      try {
        // Stage 1: Load / verify saved park data (preserves saves untouched on retries)
        runStageHook('save');
        if (initAttemptCount > 1) {
          state = loadState();
          if (useLoadingScreen) {
            state.isBootLoading = true;
            syncAndroidGameState();
          }
        }
        if (useLoadingScreen) {
          B.LoadingScreen.markStageComplete('save', 'Loading saved park data…');
        }

        // Stage 2: Rebuild park world & navigation graph
        runStageHook('world');
        rebuildNav();
        if (useLoadingScreen) {
          B.LoadingScreen.markStageComplete('world', 'Building park pathways & enclosures…');
        }

        // Stage 3: Prepare 3D WebGL & 2D overlay graphics contexts
        runStageHook('graphics');
        skyCanvas = document.getElementById('park-sky-canvas');
        skyCtx = skyCanvas ? skyCanvas.getContext('2d') : null;
        glCanvas = document.getElementById('park-gl-canvas');
        if (!glRenderer && glCanvas && B.ParkWebGLRenderer) {
          glRenderer = new B.ParkWebGLRenderer(glCanvas);
        }
        canvas = document.getElementById('park-canvas');
        ctx = canvas ? canvas.getContext('2d') : null;
        hudCashEl = document.getElementById('hud-cash');
        hudRatingEl = document.getElementById('hud-rating');
        hudRatingFillEl = document.getElementById('hud-rating-fill');
        badgeGuestsEl = document.getElementById('badge-guests');
        if (useLoadingScreen) {
          B.LoadingScreen.markStageComplete('graphics', 'Preparing 3D park graphics…');
        }

        // Stage 4: Wire controls, bridges, autosave & lifecycle listeners (strictly once)
        runStageHook('systems');
        wireRuntimeSystemsOnce();
        if (useLoadingScreen) {
          B.LoadingScreen.markStageComplete('systems', 'Starting park management systems…');
        }

        // Stage 5: Finalize HUD & begin rendering loop (simulation remains frozen while isBootLoading === true)
        runStageHook('ready');
        updateHud();
        ensureRenderLoop();

        if (useLoadingScreen) {
          if (testHooks && typeof testHooks.deferInitComplete === 'function') {
            B.LoadingScreen.markStageComplete('ready', 'Finalizing park scene…');
            testHooks.deferInitComplete(() => {
              B.LoadingScreen.markInitComplete();
            }, (err) => {
              const msg = (err && err.message) ? err.message : 'Unable to finish starting your park. Your saved data is safe.';
              B.LoadingScreen.showError(msg);
            });
          } else {
            B.LoadingScreen.markStageComplete('ready', 'Finalizing park scene…');
            B.LoadingScreen.markInitComplete();
          }
        } else {
          finishBootReveal();
        }
      } catch (err) {
        if (typeof console !== 'undefined' && console.error) {
          console.error('[Barkitect] Initialization error:', err);
        }
        if (useLoadingScreen) {
          const msg = (err && err.message)
            ? `Startup failed: ${err.message}. Your saved data is safe—tap Retry to try again.`
            : 'Something went wrong while loading your park. Your saved data is safe—tap Retry to try again.';
          B.LoadingScreen.showError(msg);
        } else {
          throw err;
        }
      }
    }

    if (useLoadingScreen) {
      // Freeze simulation immediately while the branded loading screen runs
      state.isBootLoading = true;
      B.LoadingScreen.start({
        nowFn: testHooks && testHooks.nowFn,
        rngFn: testHooks && testHooks.rngFn,
        overrideMinDurationMs: testHooks && testHooks.overrideMinDurationMs,
        onComplete: finishBootReveal,
        onRetry: runInitializationPipeline
      });
      // Kick off real initialization immediately in parallel with the loading animation
      if (typeof Promise !== 'undefined' && Promise.resolve) {
        Promise.resolve().then(runInitializationPipeline);
      } else {
        setTimeout(runInitializationPipeline, 0);
      }
    } else {
      runInitializationPipeline();
    }
  }

  B.CrowdCapacity = {
    CROWD_SIZE_PRESETS,
    CROWD_MILESTONES,
    CROWD_MIN_CAP,
    CROWD_HARD_MAX_CAP,
    resolveCrowdSizeCeiling,
    computeParkGuestCapacity,
    computeDynamicLitterCap,
    computeCrowdMilestoneTier,
    enforceCrowdCapGracefully,
    applyCrowdSeparation,
    checkCrowdRatingMilestone
  };

  B.RatingFormat = {
    formatBarksRating,
    formatCompactBarksRating,
    formatReviewBarks
  };

  window.addEventListener('DOMContentLoaded', start);
})();
