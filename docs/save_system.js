(function () {
  const rootGlobal = typeof window !== 'undefined' ? window : globalThis;
  const B = (rootGlobal.Barkitect = rootGlobal.Barkitect || {});

  const FORMAT_ID = 'barkitect-tycoon-save';
  const SCHEMA_VERSION = 2;
  const MAX_SUPPORTED_SCHEMA_VERSION = 2;
  const AFRAME_FOOTPRINT_VERSION = 2;
  const WAITING_AREA_VERSION = 1;
  const MAX_IMPORT_BYTES = 12 * 1024 * 1024;
  const PLOT_SIZE = 12;
  const WORLD_SIZE = 36;
  const WAITING_AREA_RIDE_TYPES = new Set([
    'AGILITY_RAMP',
    'WEAVE_POLES',
    'BALL_LAUNCHER',
    'SPLASH_PAD',
    'PUPPY_SLIDE',
    'BARK_CAROUSEL',
    'SPLASH_FLUME',
    'PAW_COASTER'
  ]);
  const STRUCTURE_FOOTPRINTS = {
    WATER_BOWL: { w: 1, h: 1 },
    BENCH: { w: 1, h: 1 },
    WASTE_STATION: { w: 1, h: 1 },
    TREAT_STAND: { w: 1, h: 1 },
    COFFEE_CART: { w: 2, h: 1 },
    DOG_WASH: { w: 2, h: 1 },
    AGILITY_RAMP: { w: 2, h: 3 },
    WEAVE_POLES: { w: 2, h: 2 },
    BALL_LAUNCHER: { w: 1, h: 2 },
    SPLASH_PAD: { w: 2, h: 3 },
    PUPPY_SLIDE: { w: 3, h: 3 },
    BARK_CAROUSEL: { w: 3, h: 4 },
    SPLASH_FLUME: { w: 3, h: 3 },
    PAW_COASTER: { w: 4, h: 4 }
  };
  const SAVE_KEY = 'barkitect_tycoon_pwa_v1';
  const SAVE_BACKUP_KEY = 'barkitect_tycoon_pwa_v1_bak';
  const ALL_PARK_IDS = ['NEIGHBORHOOD_MEADOW', 'LAKESIDE_RETREAT', 'DOWNTOWN_ROOFTOP'];
  const TUTORIAL_STEP_IDS = [
    'gate_income',
    'camera_3d',
    'paths',
    'fences',
    'amenities',
    'attractions',
    'concessions',
    'rides',
    'staff',
    'pricing',
    'repairs',
    'land'
  ];

  const PARK_NAMES = {
    NEIGHBORHOOD_MEADOW: 'Neighborhood Meadow',
    LAKESIDE_RETREAT: 'Lakeside Retreat',
    DOWNTOWN_ROOFTOP: 'Downtown Rooftop Run'
  };

  const LEGACY_PARK_MAP = {
    meadow: 'NEIGHBORHOOD_MEADOW',
    NEIGHBORHOOD_MEADOW: 'NEIGHBORHOOD_MEADOW',
    lakeside: 'LAKESIDE_RETREAT',
    LAKESIDE_RETREAT: 'LAKESIDE_RETREAT',
    rooftop: 'DOWNTOWN_ROOFTOP',
    DOWNTOWN_ROOFTOP: 'DOWNTOWN_ROOFTOP'
  };

  const LEGACY_STRUCT_MAP = {
    water_bowl: 'WATER_BOWL',
    waste_station: 'WASTE_STATION',
    bench: 'BENCH',
    puppuccino_stand: 'TREAT_STAND',
    treat_bakery: 'TREAT_STAND',
    treat_stand: 'TREAT_STAND',
    coffee_cart: 'COFFEE_CART',
    collar_shop: 'COFFEE_CART',
    dog_wash: 'DOG_WASH',
    grooming_spa: 'DOG_WASH',
    ball_pit: 'BALL_LAUNCHER',
    ball_launcher: 'BALL_LAUNCHER',
    agility_ramp: 'AGILITY_RAMP',
    weave_poles: 'WEAVE_POLES',
    tunnel_run: 'AGILITY_RAMP',
    splash_pad: 'SPLASH_PAD',
    puppy_slide: 'PUPPY_SLIDE',
    bark_carousel: 'BARK_CAROUSEL',
    splash_flume: 'SPLASH_FLUME',
    doggie_coaster: 'PAW_COASTER',
    paw_coaster: 'PAW_COASTER'
  };

  const VALID_STRUCTURE_TYPES = new Set([
    'WATER_BOWL',
    'BENCH',
    'WASTE_STATION',
    'TREAT_STAND',
    'COFFEE_CART',
    'DOG_WASH',
    'AGILITY_RAMP',
    'WEAVE_POLES',
    'BALL_LAUNCHER',
    'SPLASH_PAD',
    'PUPPY_SLIDE',
    'BARK_CAROUSEL',
    'SPLASH_FLUME',
    'PAW_COASTER'
  ]);

  // Fallback eligibility list matching B.AttractionLifecycle (8 attractions + 3 staffed concessions)
  const LIFECYCLE_ELIGIBLE_STRUCTURE_TYPES = new Set([
    'AGILITY_RAMP',
    'WEAVE_POLES',
    'BALL_LAUNCHER',
    'SPLASH_PAD',
    'PUPPY_SLIDE',
    'BARK_CAROUSEL',
    'SPLASH_FLUME',
    'PAW_COASTER',
    'TREAT_STAND',
    'COFFEE_CART',
    'DOG_WASH'
  ]);

  const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
  const MAX_OBJECT_DEPTH = 32;
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;
  const PHOTO_FILTER_PATTERN = /^[a-z0-9_-]{1,24}$/i;
  const TILE_KEY_PATTERN = /^-?\d+,-?\d+$/;
  const FENCE_KEY_PATTERN = /^-?\d+,-?\d+,[HV]$/;

  const VALID_WEATHER_IDS = new Set(['SUNNY', 'CLOUDY', 'BREEZY', 'RAINY', 'HEATWAVE']);
  const VALID_ACTIVE_TABS = new Set(['paths', 'fences', 'amenities', 'attractions', 'staff', 'land', 'rides', 'concessions']);
  const VALID_PADDOCK_RULES = new Set(['ALL_DOGS', 'SMALL_ONLY', 'LARGE_ONLY']);
  const VALID_VISITOR_ACTIVITIES = new Set(['ROAMING', 'WALKING_TO', 'QUEUING', 'PLAYING', 'DRINKING', 'RESTING', 'LEAVING']);
  const VALID_DEPARTURE_REASONS = new Set(['NORMAL', 'QUEUE_ABANDONED', 'BANNED', 'CROWD_CAP']);
  const LIVE_OWNER_PERSONAS = [
    'VIP_PAMPERER',
    'COFFEE_CONNOISSEUR',
    'AGILITY_ENTHUSIAST',
    'WEEKEND_EXPLORER',
    'BUDGET_NEIGHBOR'
  ];
  // Legacy Android short persona keys -> canonical legacy IDs matching LegacyAndroidSaveMigrator.kt
  const LEGACY_ANDROID_PERSONA_SHORT_MAP = {
    PLANNER: 'METICULOUS_PLANNER',
    EXPLORER: 'WEEKEND_EXPLORER',
    RUSHED: 'RUSHED_COMMUTER',
    FORGETFUL: 'FORGETFUL_DREAMER'
  };
  // Ambiguous legacy Android & historical persona IDs preserved safely without arbitrary remapping
  const LEGACY_OWNER_PERSONAS = [
    'METICULOUS_PLANNER',
    'RUSHED_COMMUTER',
    'FORGETFUL_DREAMER',
    'DEVOTED_DOG_PARENT',
    'BUDGET_CONSCIOUS',
    'BUSY_COMMUTER',
    'NEIGHBORHOOD_REGULAR',
    'LUXURY_SPOILER'
  ];
  const VALID_OWNER_PERSONAS = new Set([
    ...LIVE_OWNER_PERSONAS,
    ...LEGACY_OWNER_PERSONAS
  ]);
  const VALID_SOCIAL_TOPICS = new Set(['attractions', 'pricing', 'cleanliness', 'amenities']);
  const VALID_SOCIAL_SENTIMENTS = new Set(['rave', 'mixed', 'complaint']);
  const VALID_BAN_SENTENCES = new Set(['STANDARD', 'ONE_YEAR', 'LIFETIME']);
  const VALID_REJECTION_REASONS = new Set(['COUNTER_OFFER', 'DOUBLE_ENTRY', 'DECLINED']);

  const HTML_ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  /**
   * Centralized HTML escaper strictly for HTML text nodes and double-quoted HTML attribute values.
   * Never rely on this for JavaScript, CSS, URL, or selector contexts.
   */
  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
  }

  /**
   * Normalizes untrusted text while preserving raw user characters (<, >, &, quotes, Unicode).
   * Strips NUL/control characters, normalizes whitespace, rejects non-string objects, and enforces length limits.
   */
  function sanitizeText(value, fallback, maxLen) {
    const fb = typeof fallback === 'string' ? fallback : '';
    if (typeof value !== 'string') return fb;
    const cleaned = value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g, '')
      .replace(/[\r\n\t]+/g, ' ')
      .trim();
    if (!cleaned) return fb;
    const limit = typeof maxLen === 'number' && maxLen > 0 ? maxLen : 240;
    return cleaned.length > limit ? cleaned.slice(0, limit).trim() || fb : cleaned;
  }

  function isValidId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value) && !FORBIDDEN_KEYS.has(value);
  }

  const VALID_CROWD_SIZE_PRESETS = new Set(['AUTO', 'COZY', 'BUSY', 'MEGA']);

  function sanitizeCrowdSizePreset(raw) {
    if (typeof raw !== 'string') return 'AUTO';
    const upper = raw.trim().toUpperCase();
    return VALID_CROWD_SIZE_PRESETS.has(upper) ? upper : 'AUTO';
  }

  function sanitizePhotoFilter(raw) {
    if (typeof raw !== 'string') return 'none';
    const trimmed = raw.trim();
    if (!PHOTO_FILTER_PATTERN.test(trimmed)) return 'none';
    return trimmed.toLowerCase();
  }

  function decodeBase64ToBytes(b64) {
    if (typeof b64 !== 'string' || b64.length === 0 || b64.length % 4 !== 0) return null;
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return null;
    try {
      if (typeof atob === 'function') {
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
      }
      if (typeof Buffer !== 'undefined') {
        const buf = Buffer.from(b64, 'base64');
        // Verify canonical round-trip to reject non-canonical base64 padding/characters
        if (buf.toString('base64') !== b64) return null;
        return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function hasValidRasterSignature(mimeSubtype, bytes) {
    if (!bytes || bytes.length < 12) return false;
    if (mimeSubtype === 'png') {
      return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47 &&
        bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A;
    }
    if (mimeSubtype === 'jpeg') {
      return bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
    }
    if (mimeSubtype === 'webp') {
      return bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    }
    return false;
  }

  /**
   * Validates a BarkCam or BarkFeed photo URL:
   * - Allows ONLY base64-encoded raster PNG, JPEG, or WebP data URLs
   * - Validates strict base64 encoding, decoded byte size (<= 2 MB), and exact raster magic bytes
   * - Rejects SVG, HTML, javascript:, external URLs, malformed data URLs, oversized or forged payloads
   */
  function sanitizePhotoDataUrl(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    const maxEncodedLen = Math.ceil((MAX_PHOTO_BYTES * 4) / 3) + 64;
    if (trimmed.length < 36 || trimmed.length > maxEncodedLen) return null;
    const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(trimmed);
    if (!match) return null;
    const subtype = match[1];
    const b64 = match[2];
    const bytes = decodeBase64ToBytes(b64);
    if (!bytes || bytes.length < 12 || bytes.length > MAX_PHOTO_BYTES) return null;
    if (!hasValidRasterSignature(subtype, bytes)) return null;
    return trimmed;
  }

  /**
   * Detects prototype-pollution keys (__proto__, constructor, prototype) or pathological nesting
   * anywhere in an imported JSON structure.
   */
  function hasDangerousKeys(root) {
    if (!root || typeof root !== 'object') return false;
    const stack = [{ node: root, depth: 0 }];
    const visited = new Set();
    while (stack.length > 0) {
      const { node, depth } = stack.pop();
      if (depth > MAX_OBJECT_DEPTH) return true;
      if (!node || typeof node !== 'object') continue;
      if (visited.has(node)) continue;
      visited.add(node);
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          const item = node[i];
          if (item && typeof item === 'object') stack.push({ node: item, depth: depth + 1 });
        }
      } else {
        const keys = Object.getOwnPropertyNames(node);
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          if (FORBIDDEN_KEYS.has(k)) return true;
          const val = node[k];
          if (val && typeof val === 'object') stack.push({ node: val, depth: depth + 1 });
        }
      }
    }
    return false;
  }

  function createIdAllocator(prefix) {
    const used = new Set();
    const remap = new Map();
    let seq = 1;
    function nextUnique() {
      let cand = `${prefix}_${seq++}`;
      while (used.has(cand)) cand = `${prefix}_${seq++}`;
      used.add(cand);
      return cand;
    }
    function register(rawId) {
      const rawStr = typeof rawId === 'string' ? rawId : '';
      if (isValidId(rawStr) && !used.has(rawStr)) {
        used.add(rawStr);
        return rawStr;
      }
      const fresh = nextUnique();
      if (rawStr && !used.has(rawStr) && !remap.has(rawStr)) {
        remap.set(rawStr, fresh);
      }
      return fresh;
    }
    function resolveRef(rawRef, allowUnregisteredValid) {
      if (typeof rawRef !== 'string' || !rawRef) return null;
      if (remap.has(rawRef)) return remap.get(rawRef);
      if (used.has(rawRef)) return rawRef;
      if (allowUnregisteredValid && isValidId(rawRef)) return rawRef;
      return null;
    }
    return { register, resolveRef, used, remap };
  }

  function normalizeStructureType(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();
    if (VALID_STRUCTURE_TYPES.has(upper)) return upper;
    const lower = trimmed.toLowerCase();
    if (Object.prototype.hasOwnProperty.call(LEGACY_STRUCT_MAP, lower)) return LEGACY_STRUCT_MAP[lower];
    return null;
  }

  function sanitizeMonthlySummary(raw) {
    if (!isPlainObject(raw)) return null;
    const mapItems = (arr) => (Array.isArray(arr)
      ? arr.slice(0, 12).map((o) => {
        if (typeof o === 'string') {
          const lbl = sanitizeText(o, '', 80);
          return lbl ? { label: lbl, count: 1, detail: '' } : null;
        }
        if (!isPlainObject(o)) return null;
        return {
          label: sanitizeText(o.label, 'Park Highlight', 80),
          count: clamp(safeInt(o.count, 1), 1, 99999),
          detail: sanitizeText(o.detail ?? o.quote ?? o.tip, '', 240)
        };
      }).filter(Boolean)
      : []);
    const isRecordedV2 = raw.dataSource === 'recorded_v2';
    let score;
    if (isRecordedV2) {
      score = (typeof raw.sentimentScore === 'number' && Number.isFinite(raw.sentimentScore))
        ? clamp(Math.round(raw.sentimentScore), 0, 100)
        : null;
    } else {
      score = clamp(safeInt(raw.sentimentScore ?? raw.avgSat, 75), 15, 98);
    }
    const defaultSentiment = score == null
      ? 'No Posts Logged'
      : (score >= 78 ? 'Thriving' : score >= 58 ? 'Positive' : score >= 42 ? 'Mixed' : 'Needs Care');
    const sentiment = sanitizeText(raw.overallSentiment, defaultSentiment, 40);
    const totalRevenue = safeInt(raw.totalRevenue ?? raw.revenue, 0);
    const netProfit = typeof raw.netProfit === 'number' && Number.isFinite(raw.netProfit)
      ? Math.round(raw.netProfit)
      : (totalRevenue - safeInt(raw.totalOperatingExpense ?? raw.expense, 0));
    let avgRatingStr = '3.5';
    if (typeof raw.averageRating === 'number' && Number.isFinite(raw.averageRating)) {
      avgRatingStr = clamp(raw.averageRating, 0, 5).toFixed(1);
    } else if (typeof raw.averageRating === 'string') {
      const parsedRating = Number(raw.averageRating.trim());
      if (Number.isFinite(parsedRating)) avgRatingStr = clamp(parsedRating, 0, 5).toFixed(1);
    } else if (typeof raw.avgRating === 'number' && Number.isFinite(raw.avgRating)) {
      avgRatingStr = clamp(raw.avgRating, 0, 5).toFixed(1);
    }
    const base = {
      dataSource: isRecordedV2 ? 'recorded_v2' : 'legacy',
      monthNumber: Math.max(1, safeInt(raw.monthNumber ?? raw.month, 1)),
      startDay: Math.max(1, safeInt(raw.startDay, 1)),
      endDay: Math.max(1, safeInt(raw.endDay, 30)),
      overallSentiment: sentiment,
      sentimentScore: score,
      averageRating: avgRatingStr,
      totalGuestsServed: Math.max(0, safeInt(raw.totalGuestsServed ?? raw.totalVisitors ?? raw.visitors, 0)),
      totalRevenue,
      netProfit,
      topPraise: mapItems(raw.topPraise || raw.praises),
      recurringComplaints: mapItems(raw.recurringComplaints || raw.complaints),
      focusRecommendation: sanitizeText(raw.focusRecommendation ?? raw.rec ?? raw.headline, '', 280)
    };
    if (isRecordedV2) {
      const validCoverage = ['complete', 'partial', 'unavailable'];
      const admissionsCoverage = validCoverage.includes(raw.admissionsCoverage) ? raw.admissionsCoverage : 'unavailable';
      const totalAdmissions = (typeof raw.totalAdmissions === 'number' && Number.isFinite(raw.totalAdmissions))
        ? Math.max(0, Math.round(raw.totalAdmissions))
        : null;
      base.daysRecorded = clamp(safeInt(raw.daysRecorded, 0), 0, 31);
      base.totalAdmissions = totalAdmissions;
      base.admissionsCoverage = admissionsCoverage;
      base.admissionsTrackedDays = clamp(safeInt(raw.admissionsTrackedDays, 0), 0, 31);
      base.avgEndOfDayGuests = (typeof raw.avgEndOfDayGuests === 'number' && Number.isFinite(raw.avgEndOfDayGuests))
        ? Number(clamp(raw.avgEndOfDayGuests, 0, 9999).toFixed(1))
        : 0;
      base.totalGuestsServed = totalAdmissions;
      base.totalOperatingExpense = Math.max(
        0,
        safeInt(raw.totalOperatingExpense ?? raw.expense, Math.max(0, totalRevenue - netProfit))
      );
      base.feedSampleCount = clamp(safeInt(raw.feedSampleCount, 0), 0, 1000);
      base.feedSampleCapped = !!raw.feedSampleCapped;
      base.raveCount = clamp(safeInt(raw.raveCount, 0), 0, 1000);
      base.mixedCount = clamp(safeInt(raw.mixedCount, 0), 0, 1000);
      base.complaintCount = clamp(safeInt(raw.complaintCount, 0), 0, 1000);
      base.monthEndSnapshot = Array.isArray(raw.monthEndSnapshot)
        ? raw.monthEndSnapshot.slice(0, 8).map((s) => sanitizeText(s, '', 180)).filter(Boolean)
        : [];
    }
    return base;
  }

  const LEGACY_STAFF_ROLE_MAP = {
    cleaner: 'CLEANER',
    ranger: 'CLEANER',
    scooper: 'SCOOPER',
    attendant: 'ATTENDANT',
    trainer: 'TRAINER'
  };

  const VALID_STAFF_ROLES = ['CLEANER', 'SCOOPER', 'ATTENDANT', 'TRAINER'];
  const VALID_STAFF_DUTIES = ['FLOATING', 'REPAIRS', 'CLEANING'];

  const LEGACY_DUTY_MAP = {
    floating: 'FLOATING',
    repairs: 'REPAIRS',
    cleaning: 'CLEANING'
  };

  const LEGACY_WEATHER_MAP = {
    sunny: 'SUNNY',
    cloudy: 'CLOUDY',
    breezy: 'BREEZY',
    rainy: 'RAINY',
    heatwave: 'HEATWAVE'
  };

  const VALID_PERSONALITY_IDS = [
    'CHEERFUL',
    'HARDWORKING',
    'RESERVED',
    'AMBITIOUS',
    'EASILY_FRUSTRATED',
    'OPTIMISTIC',
    'PRACTICAL',
    'SOCIABLE'
  ];

  function fallbackPersonality(seedOrId) {
    if (B.StaffSystem && typeof B.StaffSystem.assignPersonality === 'function') {
      return B.StaffSystem.assignPersonality(seedOrId);
    }
    const raw = String(seedOrId || 'staff');
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return VALID_PERSONALITY_IDS[Math.abs(h) % VALID_PERSONALITY_IDS.length];
  }

  function sanitizePendingPayRequest(raw) {
    if (!isPlainObject(raw)) return null;
    const currentWage = Math.max(1, safeInt(raw.currentWage, 0));
    const requestedWage = Math.max(currentWage + 1, safeInt(raw.requestedWage, 0));
    if (typeof raw.requestedWage !== 'number' || !Number.isFinite(raw.requestedWage) || requestedWage <= currentWage) return null;
    const createdDay = Math.max(1, safeInt(raw.createdDay, 1));
    const reqId = isValidId(raw.id) ? raw.id : `payreq_${createdDay}`;
    return {
      id: reqId,
      currentWage,
      requestedWage,
      pctIncrease: clamp(safeInt(raw.pctIncrease, Math.round(((requestedWage - currentWage) / Math.max(1, currentWage)) * 100)), 1, 200),
      reason: sanitizeText(raw.reason, 'Sustained low morale and workload pressure.', 260),
      createdDay,
      moraleAtRequest: clamp(safeInt(raw.moraleAtRequest, 45), 0, 100)
    };
  }

  function isPositiveIntDay(v) {
    return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 1;
  }

  function sanitizeStructureLifecycleForSave(rawStruct, mappedType, stateDay) {
    const day = Math.max(1, safeInt(stateDay, 1));
    if (B.AttractionLifecycle && typeof B.AttractionLifecycle.extractSanitizedLifecycleFields === 'function') {
      const candidate = isPlainObject(rawStruct) ? Object.assign({}, rawStruct, { type: mappedType }) : { type: mappedType };
      return B.AttractionLifecycle.extractSanitizedLifecycleFields(candidate, day);
    }
    if (!LIFECYCLE_ELIGIBLE_STRUCTURE_TYPES.has(mappedType)) return null;
    const raw = isPlainObject(rawStruct) ? rawStruct : {};
    const hasTrustworthyBuiltDay = raw.ageUnknown !== true &&
      isPositiveIntDay(raw.builtDay) &&
      raw.builtDay <= day;
    const builtDay = hasTrustworthyBuiltDay ? raw.builtDay : null;
    const ageUnknown = !hasTrustworthyBuiltDay;

    let effectiveAgeOriginDay;
    if (isPositiveIntDay(raw.effectiveAgeOriginDay) && raw.effectiveAgeOriginDay <= day) {
      effectiveAgeOriginDay = (!ageUnknown && builtDay !== null)
        ? Math.max(builtDay, raw.effectiveAgeOriginDay)
        : raw.effectiveAgeOriginDay;
    } else if (!ageUnknown && builtDay !== null) {
      effectiveAgeOriginDay = builtDay;
    } else {
      effectiveAgeOriginDay = day;
    }

    let refurbishmentCount = (
      typeof raw.refurbishmentCount === 'number' &&
      Number.isFinite(raw.refurbishmentCount) &&
      Number.isInteger(raw.refurbishmentCount) &&
      raw.refurbishmentCount >= 0
    )
      ? Math.min(9999, raw.refurbishmentCount)
      : 0;

    let lastRefurbishedDay = (
      refurbishmentCount > 0 &&
      isPositiveIntDay(raw.lastRefurbishedDay) &&
      raw.lastRefurbishedDay <= day &&
      (builtDay === null || raw.lastRefurbishedDay >= builtDay)
    )
      ? raw.lastRefurbishedDay
      : null;

    let refurbishment = null;
    let completedOverdueRefurbishment = false;
    if (isPlainObject(raw.refurbishment)) {
      const r = raw.refurbishment;
      const validStarted = isPositiveIntDay(r.startedDay) && r.startedDay <= day && (builtDay === null || r.startedDay >= builtDay);
      const validDuration = isPositiveIntDay(r.durationDays) && r.durationDays >= 1 && r.durationDays <= 5;
      const validCompletion = validStarted && validDuration &&
        isPositiveIntDay(r.completionDay) &&
        r.completionDay === r.startedDay + r.durationDays;
      const validCost = typeof r.costPaid === 'number' && Number.isFinite(r.costPaid) && r.costPaid >= 0 && r.costPaid <= 5000;
      const validEffAge = typeof r.effectiveAgeAtStart === 'undefined' ||
        (typeof r.effectiveAgeAtStart === 'number' && Number.isFinite(r.effectiveAgeAtStart) && r.effectiveAgeAtStart >= 0);
      if (validCompletion && validCost && validEffAge) {
        const overlapsRecordedHistory = lastRefurbishedDay !== null &&
          (r.startedDay < lastRefurbishedDay || r.completionDay <= lastRefurbishedDay);
        if (overlapsRecordedHistory) {
          refurbishment = null;
        } else if (r.completionDay > day) {
          refurbishment = {
            startedDay: r.startedDay,
            durationDays: r.durationDays,
            completionDay: r.completionDay,
            costPaid: Math.round(r.costPaid),
            effectiveAgeAtStart: typeof r.effectiveAgeAtStart === 'undefined'
              ? 0
              : Math.min(100000, Math.floor(r.effectiveAgeAtStart))
          };
        } else {
          completedOverdueRefurbishment = true;
          effectiveAgeOriginDay = r.completionDay;
          refurbishmentCount = Math.min(9999, refurbishmentCount + 1);
          lastRefurbishedDay = r.completionDay;
          refurbishment = null;
        }
      }
    }

    return {
      builtDay,
      ageUnknown,
      effectiveAgeOriginDay,
      refurbishmentCount,
      lastRefurbishedDay,
      refurbishment,
      completedOverdueRefurbishment
    };
  }

  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function safeNum(v, fallback) {
    return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  }

  function safeInt(v, fallback) {
    const n = safeNum(v, fallback);
    return Math.round(n);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function sanitizeOwnerPersona(raw) {
    if (typeof raw === 'string') {
      const upper = raw.trim().toUpperCase();
      if (VALID_OWNER_PERSONAS.has(upper)) return upper;
      if (Object.prototype.hasOwnProperty.call(LEGACY_ANDROID_PERSONA_SHORT_MAP, upper)) {
        const mapped = LEGACY_ANDROID_PERSONA_SHORT_MAP[upper];
        if (mapped && VALID_OWNER_PERSONAS.has(mapped)) return mapped;
      }
    }
    return 'WEEKEND_EXPLORER';
  }

  function sanitizeDayArray(raw, maxLen) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    for (let i = 0; i < raw.length && out.length < (maxLen || 32); i++) {
      if (typeof raw[i] === 'number' && Number.isFinite(raw[i]) && raw[i] >= 1) {
        out.push(Math.round(raw[i]));
      }
    }
    return out;
  }

  function sanitizeClaimedTutorialRewards(raw, tutorialStep) {
    const validSet = new Set(TUTORIAL_STEP_IDS);
    if (Array.isArray(raw)) {
      const seen = new Set();
      const out = [];
      for (const item of raw) {
        const id = typeof item === 'string' ? item.trim() : '';
        if (id && validSet.has(id) && !seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    }
    const stepIdx = clamp(safeInt(tutorialStep, 0), 0, TUTORIAL_STEP_IDS.length);
    return TUTORIAL_STEP_IDS.slice(0, stepIdx);
  }

  function buildExportFilename(date) {
    const d = date instanceof Date ? date : new Date();
    const yyyy = String(d.getFullYear());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `BarkitectTycoon_Save_${yyyy}-${mm}-${dd}.json`;
  }

  function sanitizeVisitor(v, visitorIds, profileIds, structIds) {
    if (!isPlainObject(v)) return null;
    const id = visitorIds ? visitorIds.register(v.id) : (isValidId(v.id) ? v.id : '');
    const profileId = profileIds
      ? (profileIds.resolveRef(v.profileId, true) || '')
      : (isValidId(v.profileId) ? v.profileId : '');
    const rawActivity = typeof v.activity === 'string' ? v.activity.trim().toUpperCase() : '';
    const parsedActivity = VALID_VISITOR_ACTIVITIES.has(rawActivity) ? rawActivity : 'ROAMING';
    const resolveStruct = (ref) => (structIds ? structIds.resolveRef(ref, false) : (isValidId(ref) ? ref : null));
    const resolvedTargetStructId = resolveStruct(v.targetStructId);
    const resolvedActiveRideStructId = resolveStruct(v.activeRideStructureId);
    const resolvedQueueStructId = resolveStruct(v.queueStructureId);
    const resolvedLastAbandonedStructId = resolveStruct(v.lastAbandonedStructId);
    // Stage 6 B4: repair orphaned QUEUING visitors whose referenced structure no longer exists
    const activity = (parsedActivity === 'QUEUING' && !resolvedQueueStructId) ? 'ROAMING' : parsedActivity;
    const isQueuing = activity === 'QUEUING';
    const rawDepReason = typeof v.departureReason === 'string' ? v.departureReason.trim().toUpperCase() : '';
    const departureReason = VALID_DEPARTURE_REASONS.has(rawDepReason) ? rawDepReason : null;
    return {
      id,
      profileId,
      ownerPersona: sanitizeOwnerPersona(v.ownerPersona),
      permanentDoubleEntry: !!v.permanentDoubleEntry,
      dogName: sanitizeText(v.dogName, 'Astro', 60),
      breed: sanitizeText(v.breed, 'Golden Retriever', 60),
      ownerName: sanitizeText(v.ownerName, 'Guest', 60),
      dogSize: v.dogSize === 'SMALL' ? 'SMALL' : 'LARGE',
      coatIdx: clamp(safeInt(v.coatIdx, 0), 0, 32),
      shirtIdx: clamp(safeInt(v.shirtIdx, 0), 0, 32),
      skinToneIndex: clamp(safeInt(v.skinToneIndex, 0), 0, 32),
      hairStyleIndex: clamp(safeInt(v.hairStyleIndex, 0), 0, 32),
      perkedEars: !!v.perkedEars,
      fx: clamp(safeNum(v.fx, 17.5), 0, WORLD_SIZE),
      fy: clamp(safeNum(v.fy, 22.5), 0, WORLD_SIZE),
      ownerFx: clamp(safeNum(v.ownerFx, 17.2), 0, WORLD_SIZE),
      ownerFy: clamp(safeNum(v.ownerFy, 22.7), 0, WORLD_SIZE),
      activity,
      targetStructId: resolvedTargetStructId,
      activeRideStructureId: resolvedActiveRideStructId,
      queueStructureId: resolvedQueueStructId,
      queueSlotIndex: isQueuing ? clamp(safeInt(v.queueSlotIndex, -1), -1, 64) : -1,
      queueWaitSec: isQueuing ? clamp(safeNum(v.queueWaitSec, 0), 0, 3600) : 0,
      queueStallSec: isQueuing ? clamp(safeNum(v.queueStallSec, 0), 0, 600) : 0,
      queueAbandonCount: clamp(safeInt(v.queueAbandonCount, 0), 0, 1000),
      lastAbandonedStructId: resolvedLastAbandonedStructId,
      departureReason,
      earlyExitRecorded: !!v.earlyExitRecorded,
      returnTile: isPlainObject(v.returnTile)
        ? { x: clamp(safeInt(v.returnTile.x, 17), 0, WORLD_SIZE - 1), y: clamp(safeInt(v.returnTile.y, 22), 0, WORLD_SIZE - 1) }
        : null,
      path: Array.isArray(v.path)
        ? v.path.filter((p) => isPlainObject(p)).slice(0, 128).map((p) => ({
          x: clamp(safeInt(p.x, 17), 0, WORLD_SIZE - 1),
          y: clamp(safeInt(p.y, 22), 0, WORLD_SIZE - 1)
        }))
        : [],
      actionTimer: clamp(safeNum(v.actionTimer, 0.4), 0, 600),
      stayTimer: clamp(safeNum(v.stayTimer, 60), 0, 3600),
      fun: clamp(safeNum(v.fun, safeNum(v.dogFun, 65)), 0, 100),
      energy: clamp(safeNum(v.energy, 80), 0, 100),
      happiness: clamp(safeNum(v.happiness, 75), 0, 100),
      dogFun: clamp(safeNum(v.dogFun, safeNum(v.fun, 75)), 0, 100),
      thirst: clamp(safeNum(v.thirst, 20), 0, 100),
      dogBladder: clamp(safeNum(v.dogBladder, 20), 0, 100),
      unscoopedWaste: isPlainObject(v.unscoopedWaste)
        ? {
          id: isValidId(v.unscoopedWaste.id) ? v.unscoopedWaste.id : '',
          fx: clamp(safeNum(v.unscoopedWaste.fx, safeNum(v.fx, 17.5)), 0, WORLD_SIZE),
          fy: clamp(safeNum(v.unscoopedWaste.fy, safeNum(v.fy, 22.5)), 0, WORLD_SIZE)
        }
        : null,
      wallet: clamp(safeNum(v.wallet, 40), 0, 100000),
      weeklyFineCount: clamp(safeInt(v.weeklyFineCount, 0), 0, 100),
      scoopDiligence: clamp(safeNum(v.scoopDiligence, 0.65), 0, 1),
      hasReviewed: !!v.hasReviewed,
      animPhase: safeNum(v.animPhase, 0)
    };
  }

  function sanitizeStaff(st, staffIds, structIds) {
    if (!isPlainObject(st)) return null;
    const id = staffIds ? staffIds.register(st.id) : (isValidId(st.id) ? st.id : '');
    const name = sanitizeText(st.name, 'Staff', 60);
    const rawPersonality = typeof st.personality === 'string' ? st.personality.trim().toUpperCase() : '';
    const personality = VALID_PERSONALITY_IDS.includes(rawPersonality)
      ? rawPersonality
      : fallbackPersonality(id || name);
    const rawRole = typeof st.role === 'string' ? st.role.trim() : '';
    const upperRole = rawRole.toUpperCase();
    const role = VALID_STAFF_ROLES.includes(upperRole)
      ? upperRole
      : (Object.prototype.hasOwnProperty.call(LEGACY_STAFF_ROLE_MAP, rawRole.toLowerCase())
        ? LEGACY_STAFF_ROLE_MAP[rawRole.toLowerCase()]
        : 'SCOOPER');
    const rawDuty = typeof st.duty === 'string' ? st.duty.trim().toUpperCase() : '';
    const duty = VALID_STAFF_DUTIES.includes(rawDuty)
      ? rawDuty
      : (role === 'SCOOPER' ? 'CLEANING' : 'FLOATING');
    const assignedStructureId = structIds
      ? structIds.resolveRef(st.assignedStructureId, false)
      : (isValidId(st.assignedStructureId) ? st.assignedStructureId : null);
    const hasValidExplicitHiredDay = typeof st.hiredDay === 'number' &&
      Number.isFinite(st.hiredDay) &&
      Number.isInteger(st.hiredDay) &&
      st.hiredDay >= 1;
    const hiredDay = hasValidExplicitHiredDay ? st.hiredDay : 1;
    const hiredDayUncertain = !hasValidExplicitHiredDay
      ? true
      : (typeof st.hiredDayUncertain === 'boolean'
        ? st.hiredDayUncertain
        : hiredDay <= 1);
    const moraleHistoryMap = new Map();
    if (Array.isArray(st.moraleHistory)) {
      for (const entry of st.moraleHistory) {
        if (!isPlainObject(entry)) continue;
        const d = Number(entry.day);
        const m = Number(entry.morale);
        if (!Number.isFinite(d) || !Number.isInteger(d) || d < 1) continue;
        if (!Number.isFinite(m)) continue;
        moraleHistoryMap.set(d, { day: d, morale: clamp(Math.round(m), 0, 100) });
      }
    }
    const moraleHistory = Array.from(moraleHistoryMap.values())
      .sort((a, b) => a.day - b.day)
      .slice(-7);
    const out = {
      id,
      name,
      role,
      level: clamp(safeInt(st.level, 1), 1, 5),
      duty,
      morale: clamp(safeNum(st.morale, 80), 0, 100),
      personality,
      hiredDay,
      hiredDayUncertain,
      moraleHistory,
      lastFeedbackDay: Math.max(0, safeInt(st.lastFeedbackDay, 0)),
      lowMoraleDays: Math.max(0, safeInt(st.lowMoraleDays, 0)),
      criticalMoraleDays: Math.max(0, safeInt(st.criticalMoraleDays, 0)),
      lastPayRequestDay: Math.max(0, safeInt(st.lastPayRequestDay, 0)),
      payRequestDeclines: Math.max(0, safeInt(st.payRequestDeclines, 0)),
      resignationWarningDay: Math.max(0, safeInt(st.resignationWarningDay, 0)),
      pendingPayRequest: sanitizePendingPayRequest(st.pendingPayRequest),
      recentDialogueIds: Array.isArray(st.recentDialogueIds)
        ? st.recentDialogueIds
          .map((v) => sanitizeText(v, '', 64))
          .filter((v) => v.length > 0)
          .slice(-14)
        : [],
      lastMoraleFactors: Array.isArray(st.lastMoraleFactors)
        ? st.lastMoraleFactors
          .map((v) => sanitizeText(v, '', 80))
          .filter((v) => v.length > 0)
          .slice(0, 6)
        : [],
      fx: clamp(safeNum(st.fx, 17.5), 0, WORLD_SIZE),
      fy: clamp(safeNum(st.fy, 21.5), 0, WORLD_SIZE),
      path: Array.isArray(st.path)
        ? st.path.filter((p) => isPlainObject(p)).slice(0, 128).map((p) => ({
          x: clamp(safeInt(p.x, 17), 0, WORLD_SIZE - 1),
          y: clamp(safeInt(p.y, 21), 0, WORLD_SIZE - 1)
        }))
        : [],
      animPhase: safeNum(st.animPhase, 0),
      assignedStructureId,
      skinToneIndex: clamp(safeInt(st.skinToneIndex, 0), 0, 32),
      hairStyleIndex: clamp(safeInt(st.hairStyleIndex, 0), 0, 32),
      xp: typeof st.xp === 'number' && Number.isFinite(st.xp) && st.xp >= 0
        ? clamp(Math.floor(st.xp), 0, 700)
        : 0,
      jobsToday: typeof st.jobsToday === 'number' && Number.isFinite(st.jobsToday) && st.jobsToday >= 0
        ? clamp(Math.floor(st.jobsToday), 0, 9999999)
        : 0,
      totalJobs: typeof st.totalJobs === 'number' && Number.isFinite(st.totalJobs) && st.totalJobs >= 0
        ? clamp(Math.floor(st.totalJobs), 0, 99999999)
        : 0,
      lastLevelUpDay: typeof st.lastLevelUpDay === 'number' && Number.isFinite(st.lastLevelUpDay) && Number.isInteger(st.lastLevelUpDay) && st.lastLevelUpDay >= 1
        ? st.lastLevelUpDay
        : null
    };
    if (typeof st.customWage === 'number' && Number.isFinite(st.customWage)) {
      out.customWage = clamp(Math.round(st.customWage), 1, 5000);
    }
    return out;
  }

  function sanitizeGuestProfile(raw, profileIds) {
    if (!isPlainObject(raw)) return null;
    const rawId = raw.profileId !== undefined ? raw.profileId : raw.id;
    const profileId = profileIds.register(rawId);
    const fineDays = sanitizeDayArray(raw.fineDays, 32);
    const offenseDays = Array.isArray(raw.offenseDays)
      ? sanitizeDayArray(raw.offenseDays, 32)
      : [...fineDays];
    const dogSize = raw.dogSize === 'SMALL' || raw.small === true ? 'SMALL' : 'LARGE';
    return {
      profileId,
      ownerName: sanitizeText(raw.ownerName ?? raw.owner, 'Guest', 60),
      dogName: sanitizeText(raw.dogName ?? raw.dog, 'Astro', 60),
      breed: sanitizeText(raw.breed, 'Golden Retriever', 60),
      dogSize,
      ownerPersona: sanitizeOwnerPersona(raw.ownerPersona ?? raw.persona),
      coatIdx: clamp(safeInt(raw.coatIdx ?? raw.coat, 0), 0, 32),
      shirtIdx: clamp(safeInt(raw.shirtIdx ?? raw.shirt, 0), 0, 32),
      skinToneIndex: clamp(safeInt(raw.skinToneIndex ?? raw.skin, 0), 0, 32),
      hairStyleIndex: clamp(safeInt(raw.hairStyleIndex ?? raw.hair, 0), 0, 32),
      perkedEars: !!raw.perkedEars,
      scoopDiligence: clamp(safeNum(raw.scoopDiligence ?? raw.diligence, 0.5), 0, 1),
      fineDays,
      offenseDays,
      totalFinesCount: Math.max(0, safeInt(raw.totalFinesCount ?? raw.finesCount, offenseDays.length)),
      totalFinesPaid: Math.max(0, safeInt(raw.totalFinesPaid ?? raw.finesPaid, 0)),
      timesBanned: Math.max(0, safeInt(raw.timesBanned, 0)),
      dailyOffenseDay: Math.max(0, safeInt(raw.dailyOffenseDay, 0)),
      dailyOffenseCount: Math.max(0, safeInt(raw.dailyOffenseCount, 0)),
      permanentDoubleEntry: !!raw.permanentDoubleEntry
    };
  }

  function sanitizeAppeal(raw, appealIds) {
    if (!isPlainObject(raw)) return null;
    const rawId = raw.appealId !== undefined ? raw.appealId : raw.id;
    const appealId = appealIds.register(rawId);
    const baseOffer = clamp(safeInt(raw.baseOffer ?? raw.offer, 35), 5, 5000);
    return {
      appealId,
      baseOffer,
      message: sanitizeText(raw.message ?? raw.msg, 'I promise to clean up every time from now on!', 280),
      submittedDay: Math.max(1, safeInt(raw.submittedDay ?? raw.day, 1))
    };
  }

  function sanitizeBannedGuest(raw, profileIds, seenBannedIds, appealIds) {
    if (!isPlainObject(raw)) return null;
    const rawId = raw.profileId !== undefined ? raw.profileId : raw.id;
    let profileId = profileIds.resolveRef(rawId, false);
    if (!profileId) {
      profileId = profileIds.register(rawId);
    }
    if (seenBannedIds.has(profileId)) return null;
    seenBannedIds.add(profileId);

    const bannedDay = Math.max(1, safeInt(raw.bannedDay, 1));
    const offensesCount = clamp(safeInt(raw.offensesCount ?? raw.offenses, 4), 1, 999);
    const lifetimeOffensesCount = Math.max(offensesCount, safeInt(raw.lifetimeOffensesCount ?? raw.lifetimeOffenses, offensesCount));
    const rawSentence = typeof (raw.sentenceType ?? raw.sentence) === 'string'
      ? String(raw.sentenceType ?? raw.sentence).trim().toUpperCase()
      : 'STANDARD';
    const sentenceType = VALID_BAN_SENTENCES.has(rawSentence) ? rawSentence : 'STANDARD';
    const rawExp = raw.banExpiresDay !== undefined ? raw.banExpiresDay : raw.expiresDay;
    const banExpiresDay = typeof rawExp === 'number' && Number.isFinite(rawExp) && rawExp >= 1
      ? Math.round(rawExp)
      : null;
    const rawRej = typeof raw.lastRejectionReason === 'string' ? raw.lastRejectionReason.trim().toUpperCase() : null;
    const lastRejectionReason = rawRej && VALID_REJECTION_REASONS.has(rawRej) ? rawRej : null;
    const dogSize = raw.dogSize === 'SMALL' || raw.small === true ? 'SMALL' : 'LARGE';

    const out = {
      profileId,
      ownerName: sanitizeText(raw.ownerName ?? raw.owner, 'Guest', 60),
      dogName: sanitizeText(raw.dogName ?? raw.dog, 'Astro', 60),
      breed: sanitizeText(raw.breed, 'Golden Retriever', 60),
      dogSize,
      ownerPersona: sanitizeOwnerPersona(raw.ownerPersona ?? raw.persona),
      coatIdx: clamp(safeInt(raw.coatIdx ?? raw.coat, 0), 0, 32),
      shirtIdx: clamp(safeInt(raw.shirtIdx ?? raw.shirt, 0), 0, 32),
      bannedDay,
      offensesCount,
      lifetimeOffensesCount,
      offenseDays: sanitizeDayArray(raw.offenseDays, 32),
      timesBanned: Math.max(1, safeInt(raw.timesBanned, 1)),
      totalFinesPaid: Math.max(0, safeInt(raw.totalFinesPaid ?? raw.finesPaid, 0)),
      appealCooldownSec: clamp(safeNum(raw.appealCooldownSec ?? raw.cooldown, 60), 0, 999999),
      activeAppeal: sanitizeAppeal(raw.activeAppeal ?? raw.appeal, appealIds),
      minAppealEligibleDay: Math.max(1, safeInt(raw.minAppealEligibleDay ?? raw.minEligibleDay, bannedDay + 7)),
      sentenceType,
      banExpiresDay,
      needsEscalationDecision: !!(raw.needsEscalationDecision ?? raw.needsEscalation)
    };
    if (lastRejectionReason) out.lastRejectionReason = lastRejectionReason;
    return out;
  }

  function sanitizeSocialPost(raw, postIds, visitorIds) {
    if (!isPlainObject(raw)) return null;
    const id = postIds.register(raw.id);
    const stars = clamp(safeInt(raw.stars, 5), 1, 5);
    const rawTopic = typeof raw.topic === 'string' ? raw.topic.trim().toLowerCase() : '';
    const topic = VALID_SOCIAL_TOPICS.has(rawTopic) ? rawTopic : 'attractions';
    const rawSent = typeof (raw.sentiment ?? raw.sent) === 'string'
      ? String(raw.sentiment ?? raw.sent).trim().toLowerCase()
      : '';
    const sentiment = VALID_SOCIAL_SENTIMENTS.has(rawSent)
      ? rawSent
      : (stars >= 4 ? 'rave' : stars === 3 ? 'mixed' : 'complaint');
    const rawTags = Array.isArray(raw.hashtags) ? raw.hashtags : (Array.isArray(raw.tags) ? raw.tags : []);
    const hashtags = rawTags
      .map((t) => sanitizeText(t, '', 40))
      .filter((t) => t.length > 0)
      .slice(0, 8);
    const comments = Array.isArray(raw.comments)
      ? raw.comments
        .filter((c) => isPlainObject(c))
        .slice(0, 20)
        .map((c, idx) => ({
          id: isValidId(c.id) ? c.id : `cmt_${idx + 1}`,
          author: sanitizeText(c.author, 'Guest', 60),
          text: sanitizeText(c.text, '', 240),
          day: Math.max(1, safeInt(c.day, 1))
        }))
        .filter((c) => c.text.length > 0)
      : [];
    const author = sanitizeText(raw.author, 'Guest & Pup', 60);
    const handle = sanitizeText(raw.handle, '@barkitect_guest', 40);
    const visitorId = visitorIds ? visitorIds.resolveRef(raw.visitorId, false) : (isValidId(raw.visitorId) ? raw.visitorId : null);
    const out = {
      id,
      author,
      handle,
      breed: sanitizeText(raw.breed, 'Golden Retriever', 60),
      stars,
      topic,
      sentiment,
      text: sanitizeText(raw.text ?? raw.body, '', 400),
      hashtags,
      hint: sanitizeText(raw.hint, '', 240),
      day: Math.max(1, safeInt(raw.day, 1)),
      likes: Math.max(0, safeInt(raw.likes, 0)),
      liked: !!raw.liked,
      photoData: sanitizePhotoDataUrl(raw.photoData),
      comments
    };
    if (visitorId) out.visitorId = visitorId;
    return out;
  }

  function sanitizeStaffFeedback(raw, fbIds, staffIds) {
    if (!isPlainObject(raw)) return null;
    const id = fbIds.register(raw.id);
    const rawRole = typeof raw.role === 'string' ? raw.role.trim() : '';
    const upperRole = rawRole.toUpperCase();
    const role = VALID_STAFF_ROLES.includes(upperRole)
      ? upperRole
      : (Object.prototype.hasOwnProperty.call(LEGACY_STAFF_ROLE_MAP, rawRole.toLowerCase())
        ? LEGACY_STAFF_ROLE_MAP[rawRole.toLowerCase()]
        : 'SCOOPER');
    const rawSent = typeof (raw.sentiment ?? raw.sent) === 'string'
      ? String(raw.sentiment ?? raw.sent).trim().toUpperCase()
      : 'NEUTRAL';
    const sentiment = rawSent.includes('POS') || rawSent === 'HAPPY' || rawSent === 'RAVE'
      ? 'POSITIVE'
      : (rawSent.includes('NEG') || rawSent === 'CONCERN' || rawSent === 'COMPLAINT' ? 'NEGATIVE' : 'NEUTRAL');
    const rawPersonality = typeof raw.personality === 'string' ? raw.personality.trim().toUpperCase() : '';
    const staffId = staffIds.resolveRef(raw.staffId, true) || '';
    const out = {
      id,
      staffId,
      staffName: sanitizeText(raw.staffName, 'Staff', 60),
      role,
      day: Math.max(1, safeInt(raw.day, 1)),
      sentiment,
      category: sanitizeText(raw.category ?? raw.cat, 'MORALE', 32).toUpperCase(),
      message: sanitizeText(raw.message ?? raw.msg, '', 360),
      urgent: !!raw.urgent
    };
    if (VALID_PERSONALITY_IDS.includes(rawPersonality)) {
      out.personality = rawPersonality;
    }
    return out;
  }

  function sanitizePayrollLogEntry(raw) {
    if (!isPlainObject(raw)) return null;
    const out = {
      day: Math.max(1, safeInt(raw.day, 1)),
      wages: safeInt(raw.wages, 0),
      upkeep: safeInt(raw.upkeep, 0),
      revenue: safeInt(raw.revenue, 0),
      net: safeInt(raw.net, safeInt(raw.revenue, 0) - safeInt(raw.wages, 0) - safeInt(raw.upkeep, 0)),
      builds: Math.max(0, safeInt(raw.builds, 0)),
      refunds: Math.max(0, safeInt(raw.refunds, 0)),
      grants: Math.max(0, safeInt(raw.grants, 0)),
      note: sanitizeText(raw.note, '', 200)
    };
    if (typeof raw.quarter === 'number' && Number.isFinite(raw.quarter)) {
      out.quarter = clamp(Math.round(raw.quarter), 1, 4);
    }
    if (typeof raw.amount === 'number' && Number.isFinite(raw.amount)) {
      out.amount = Math.round(raw.amount);
    }
    if (typeof raw.staffCount === 'number' && Number.isFinite(raw.staffCount)) {
      out.staffCount = Math.max(0, Math.round(raw.staffCount));
    }
    return out;
  }

  function sanitizeHistoryEntry(raw) {
    if (!isPlainObject(raw)) return null;
    const expense = Math.max(0, safeInt(raw.expense, 0));
    const opExpense = typeof raw.opExpense === 'number' && Number.isFinite(raw.opExpense)
      ? Math.max(0, Math.round(raw.opExpense))
      : expense;
    const out = {
      day: Math.max(1, safeInt(raw.day, 1)),
      revenue: Math.max(0, safeInt(raw.revenue, 0)),
      expense,
      opExpense,
      guests: Math.max(0, safeInt(raw.guests, 0)),
      rating: Number(clamp(safeNum(raw.rating, 1.0), 0.5, 5.0).toFixed(2))
    };
    if (typeof raw.builds === 'number' && Number.isFinite(raw.builds)) {
      out.builds = Math.max(0, Math.round(raw.builds));
    }
    if (typeof raw.refunds === 'number' && Number.isFinite(raw.refunds)) {
      out.refunds = Math.max(0, Math.round(raw.refunds));
    }
    if (typeof raw.grants === 'number' && Number.isFinite(raw.grants)) {
      out.grants = Math.max(0, Math.round(raw.grants));
    }
    if (typeof raw.admissions === 'number' && Number.isFinite(raw.admissions)) {
      out.admissions = Math.max(0, Math.round(raw.admissions));
    }
    if (typeof raw.queueAbandonments === 'number' && Number.isFinite(raw.queueAbandonments)) {
      out.queueAbandonments = Math.max(0, Math.round(raw.queueAbandonments));
    }
    if (typeof raw.earlyExits === 'number' && Number.isFinite(raw.earlyExits)) {
      out.earlyExits = Math.max(0, Math.round(raw.earlyExits));
    }
    return out;
  }

  function sanitizeActiveEvent(raw) {
    if (!isPlainObject(raw)) return null;
    const id = isValidId(raw.id) ? raw.id : 'evt_park_event';
    const out = {
      id,
      name: sanitizeText(raw.name, 'Park Event', 80),
      remainingDays: clamp(safeInt(raw.remainingDays, 1), 0, 365),
      bonusMultiplier: clamp(safeNum(raw.bonusMultiplier, 1.0), 0.1, 10.0)
    };
    if (typeof raw.description === 'string') {
      const desc = sanitizeText(raw.description, '', 200);
      if (desc) out.description = desc;
    }
    return out;
  }

  function sanitizeSavedPhoto(raw, photoIds) {
    if (!isPlainObject(raw)) return null;
    const id = photoIds.register(raw.id);
    const parkId = ALL_PARK_IDS.includes(raw.parkId) ? raw.parkId : 'NEIGHBORHOOD_MEADOW';
    return {
      id,
      caption: sanitizeText(raw.caption, 'BarkCam Snapshot', 120),
      day: Math.max(1, safeInt(raw.day, 1)),
      parkId,
      filter: sanitizePhotoFilter(raw.filter),
      dataUrl: sanitizePhotoDataUrl(raw.dataUrl)
    };
  }

  function sanitizePark(park, parkId, externalStructRemap, stateDay) {
    if (!isPlainObject(park)) return null;
    const effectiveStateDay = Math.max(1, safeInt(stateDay, 1));
    const pathTiles = {};
    if (isPlainObject(park.pathTiles)) {
      for (const [k, tier] of Object.entries(park.pathTiles)) {
        if (TILE_KEY_PATTERN.test(k)) {
          pathTiles[k] = clamp(safeInt(tier, 1), 1, 5);
        }
      }
    }

    const fences = {};
    if (isPlainObject(park.fences)) {
      for (const [k, seg] of Object.entries(park.fences)) {
        if (!FENCE_KEY_PATTERN.test(k) || !isPlainObject(seg)) continue;
        fences[k] = {
          x: clamp(safeInt(seg.x, 0), 0, WORLD_SIZE),
          y: clamp(safeInt(seg.y, 0), 0, WORLD_SIZE),
          horizontal: !!seg.horizontal,
          tier: clamp(safeInt(seg.tier, 1), 1, 5),
          isGate: !!seg.isGate
        };
      }
    }

    const structIds = createIdAllocator('st_norm');
    const staffIds = createIdAllocator('emp_norm');
    const profileIds = createIdAllocator('gp_norm');
    const appealIds = createIdAllocator('app_norm');
    const visitorIds = createIdAllocator('vis_norm');
    const postIds = createIdAllocator('post_norm');
    const fbIds = createIdAllocator('sfb_norm');
    const litIds = createIdAllocator('lit_norm');
    const padIds = createIdAllocator('pad_norm');

    // First pass: sanitize structures and allocate unique validated structure IDs
    const rawStructureEntries = [];
    const structures = [];
    if (Array.isArray(park.structures)) {
      for (let i = 0; i < park.structures.length && structures.length < 500; i++) {
        const s = park.structures[i];
        if (!isPlainObject(s)) continue;
        const mappedType = normalizeStructureType(s.type);
        if (!mappedType) continue;
        const safeId = structIds.register(s.id);
        const item = {
          id: safeId,
          type: mappedType,
          x: clamp(safeInt(s.x, 17), 0, WORLD_SIZE - 1),
          y: clamp(safeInt(s.y, 17), 0, WORLD_SIZE - 1),
          rotation: ((safeInt(s.rotation, 0) % 4) + 4) % 4,
          tier: clamp(safeInt(s.tier, 1), 1, 5),
          waitingTier: clamp(safeInt(s.waitingTier, 1), 1, 3),
          condition: clamp(safeNum(s.condition, 100), 0, 100),
          isBroken: !!s.isBroken,
          price: Math.max(0, safeInt(s.price, 0)),
          assignedAttendantId: null,
          usesToday: Math.max(0, safeInt(s.usesToday, 0)),
          revToday: Math.max(0, safeInt(s.revToday, 0)),
          queueAbandonmentsToday: Math.max(0, safeInt(s.queueAbandonmentsToday, 0)),
          totalUses: Math.max(0, safeInt(s.totalUses, safeInt(s.usesToday, 0))),
          totalRevenue: Math.max(0, safeInt(s.totalRevenue, safeInt(s.revToday, 0)))
        };
        const lifecycleFields = sanitizeStructureLifecycleForSave(s, mappedType, effectiveStateDay);
        if (lifecycleFields) {
          item.builtDay = lifecycleFields.builtDay;
          item.ageUnknown = lifecycleFields.ageUnknown;
          item.effectiveAgeOriginDay = lifecycleFields.effectiveAgeOriginDay;
          item.refurbishmentCount = lifecycleFields.refurbishmentCount;
          item.lastRefurbishedDay = lifecycleFields.lastRefurbishedDay;
          item.refurbishment = lifecycleFields.refurbishment;
          if (lifecycleFields.completedOverdueRefurbishment) {
            item.condition = 100;
            item.isBroken = false;
          }
        }
        rawStructureEntries.push({ item, rawAttendantId: s.assignedAttendantId });
        structures.push(item);
      }
    }

    if (externalStructRemap) {
      for (const [oldId, newId] of structIds.remap.entries()) {
        if (!externalStructRemap.has(oldId)) externalStructRemap.set(oldId, newId);
      }
      for (const validId of structIds.used) {
        if (!externalStructRemap.has(validId)) externalStructRemap.set(validId, validId);
      }
    }

    // Second pass: sanitize staff (resolving assignedStructureId against structIds)
    const staff = Array.isArray(park.staff)
      ? park.staff.slice(0, 100).map((st) => sanitizeStaff(st, staffIds, structIds)).filter(Boolean)
      : [];

    // Resolve structure -> assignedAttendantId against validated staffIds
    for (const entry of rawStructureEntries) {
      entry.item.assignedAttendantId = staffIds.resolveRef(entry.rawAttendantId, false);
    }

    // Sanitize guest profiles and banned guests with consistent profileId mapping
    const guestProfiles = Array.isArray(park.guestProfiles)
      ? park.guestProfiles.slice(0, 300).map((gp) => sanitizeGuestProfile(gp, profileIds)).filter(Boolean)
      : [];

    const seenBannedIds = new Set();
    const bannedGuests = Array.isArray(park.bannedGuests)
      ? park.bannedGuests.slice(0, 300).map((b) => sanitizeBannedGuest(b, profileIds, seenBannedIds, appealIds)).filter(Boolean)
      : [];

    const pendingBanEscalationProfileId = (() => {
      const resolved = profileIds.resolveRef(park.pendingBanEscalationProfileId, false);
      return resolved && seenBannedIds.has(resolved) ? resolved : null;
    })();

    const sanitizePolicyMap = (rawPolicies) => {
      const out = {};
      if (!isPlainObject(rawPolicies)) return out;
      for (const [rawKey, val] of Object.entries(rawPolicies)) {
        const mappedKey = normalizeStructureType(rawKey);
        if (mappedKey && isPlainObject(val)) {
          out[mappedKey] = {
            referencePrice: clamp(safeInt(val.referencePrice ?? val.ref, 4), 1, 200),
            anchorTier: clamp(safeInt(val.anchorTier ?? val.anchor, 1), 1, 5),
            explicitTier5: !!(val.explicitTier5 ?? val.t5)
          };
        }
      }
      return out;
    };

    const ownedPlots = Array.isArray(park.ownedPlots) && park.ownedPlots.length > 0
      ? park.ownedPlots
        .filter((p) => isPlainObject(p))
        .slice(0, 9)
        .map((p) => ({ px: clamp(safeInt(p.px, 1), 0, 2), py: clamp(safeInt(p.py, 1), 0, 2) }))
      : [{ px: 1, py: 1 }];
    if (ownedPlots.length === 0) ownedPlots.push({ px: 1, py: 1 });

    const visitors = (() => {
      const launcherIds = new Set(structures.filter((s) => s && s.type === 'BALL_LAUNCHER').map((s) => s.id));
      const list = Array.isArray(park.visitors)
        ? park.visitors.slice(0, 200).map((v) => sanitizeVisitor(v, visitorIds, profileIds, structIds)).filter(Boolean)
        : [];
      for (const v of list) {
        if (v.activity === 'PLAYING' && v.activeRideStructureId && launcherIds.has(v.activeRideStructureId)) {
          if (v.returnTile) {
            v.fx = v.returnTile.x + 0.5;
            v.fy = v.returnTile.y + 0.5;
          } else {
            v.fx = v.ownerFx;
            v.fy = v.ownerFy;
          }
          v.activeRideStructureId = null;
          v.targetStructId = null;
          v.returnTile = null;
          v.path = [];
          v.activity = 'ROAMING';
          v.actionTimer = 0.35;
        }
      }
      return list;
    })();

    const socialFeed = Array.isArray(park.socialFeed)
      ? park.socialFeed.slice(0, 100).map((p) => sanitizeSocialPost(p, postIds, visitorIds)).filter(Boolean)
      : [];

    const staffFeedbackLog = Array.isArray(park.staffFeedbackLog)
      ? park.staffFeedbackLog.slice(0, 120).map((f) => sanitizeStaffFeedback(f, fbIds, staffIds)).filter(Boolean)
      : [];

    const payrollLog = Array.isArray(park.payrollLog)
      ? park.payrollLog.slice(0, 90).map(sanitizePayrollLogEntry).filter(Boolean)
      : [];

    const history = Array.isArray(park.history)
      ? park.history.slice(0, 120).map(sanitizeHistoryEntry).filter(Boolean)
      : [];

    const blockedStructureIds = Array.isArray(park.blockedStructureIds)
      ? Array.from(new Set(park.blockedStructureIds.map((id) => structIds.resolveRef(id, false)).filter(Boolean)))
      : [];

    const rawWeather = typeof park.weather === 'string' ? park.weather.trim().toUpperCase() : '';
    const weather = VALID_WEATHER_IDS.has(rawWeather) ? rawWeather : 'SUNNY';
    const rawForecast = Array.isArray(park.forecast)
      ? park.forecast
        .map((w) => (typeof w === 'string' ? w.trim().toUpperCase() : ''))
        .filter((w) => VALID_WEATHER_IDS.has(w))
        .slice(0, 7)
      : [];
    const forecast = rawForecast.length > 0 ? rawForecast : ['SUNNY', 'CLOUDY', 'BREEZY'];

    const cam = isPlainObject(park.camera) ? park.camera : {};
    const ent = isPlainObject(park.entranceTile) ? park.entranceTile : {};
    const entRot = ((safeInt(ent.rotation, 0) % 4) + 4) % 4;
    const entWidth = ent.width === 2 ? 2 : 1;
    const entIsVert = entRot === 1 || entRot === 3;
    const maxEntX = (entWidth === 2 && !entIsVert) ? (WORLD_SIZE - 2) : (WORLD_SIZE - 1);
    const maxEntY = (entWidth === 2 && entIsVert) ? (WORLD_SIZE - 2) : (WORLD_SIZE - 1);
    const canonicalParkId = ALL_PARK_IDS.includes(park.parkId) ? park.parkId : parkId;

    return {
      parkId: canonicalParkId,
      unlocked: typeof park.unlocked === 'boolean' ? park.unlocked : parkId === 'NEIGHBORHOOD_MEADOW',
      admissionFee: clamp(safeInt(park.admissionFee, 8), 0, 100),
      rating: clamp(safeNum(park.rating, 1.0), 0.5, 5.0),
      highestCrowdMilestone: (() => {
        const sanitizedRating = clamp(safeNum(park.rating, 1.0), 0.5, 5.0);
        const fallbackTier = sanitizedRating >= 5.0 ? 4 : sanitizedRating >= 4.0 ? 3 : sanitizedRating >= 3.0 ? 2 : sanitizedRating >= 2.0 ? 1 : 0;
        return typeof park.highestCrowdMilestone === 'number' && Number.isFinite(park.highestCrowdMilestone)
          ? clamp(Math.trunc(park.highestCrowdMilestone), 0, 4)
          : fallbackTier;
      })(),
      entranceTile: {
        x: clamp(safeInt(ent.x, 17), 0, maxEntX),
        y: clamp(safeInt(ent.y, 23), 0, maxEntY),
        rotation: entRot,
        width: entWidth
      },
      ownedPlots,
      pathTiles,
      fences,
      paddocks: Array.isArray(park.paddocks)
        ? park.paddocks.filter((p) => isPlainObject(p)).slice(0, 100).map((p) => {
          const rawRule = typeof p.rule === 'string' ? p.rule.trim().toUpperCase() : '';
          return {
            id: padIds.register(p.id),
            tiles: Array.isArray(p.tiles) ? p.tiles.filter((t) => typeof t === 'string' && TILE_KEY_PATTERN.test(t)).slice(0, 400) : [],
            gateEdges: Array.isArray(p.gateEdges) ? p.gateEdges.filter((g) => typeof g === 'string' && FENCE_KEY_PATTERN.test(g)).slice(0, 64) : [],
            rule: VALID_PADDOCK_RULES.has(rawRule) ? rawRule : 'ALL_DOGS'
          };
        })
        : [],
      structures,
      ridePricePolicies: sanitizePolicyMap(park.ridePricePolicies),
      concessionPricePolicies: sanitizePolicyMap(park.concessionPricePolicies),
      staff,
      visitors,
      guestProfiles,
      bannedGuests,
      totalFinesCollected: Math.max(0, safeInt(park.totalFinesCollected, 0)),
      totalBanFeesCollected: Math.max(0, safeInt(park.totalBanFeesCollected, 0)),
      litter: Array.isArray(park.litter)
        ? park.litter.filter((l) => isPlainObject(l)).slice(0, 200).map((l) => ({
          id: litIds.register(l.id),
          fx: clamp(safeNum(l.fx, 17.5), 0, WORLD_SIZE),
          fy: clamp(safeNum(l.fy, 20.5), 0, WORLD_SIZE)
        }))
        : [],
      popups: [],
      socialFeed,
      unreadSocial: Math.max(0, safeInt(park.unreadSocial, 0)),
      unreadStaffFeedback: Math.max(0, safeInt(park.unreadStaffFeedback, 0)),
      payrollQuartersPaidToday: clamp(safeInt(park.payrollQuartersPaidToday, 0), 0, 4),
      blockedStructureIds,
      todayIncome: {
        admission: safeInt(park.todayIncome && park.todayIncome.admission, 0),
        rides: safeInt(park.todayIncome && park.todayIncome.rides, 0),
        shops: safeInt(park.todayIncome && park.todayIncome.shops, 0),
        fines: safeInt(park.todayIncome && park.todayIncome.fines, 0)
      },
      todayAdmissions: Math.max(0, safeInt(park.todayAdmissions, 0)),
      todayQueueAbandonments: Math.max(0, safeInt(park.todayQueueAbandonments, 0)),
      todayEarlyExits: Math.max(0, safeInt(park.todayEarlyExits, 0)),
      todayRefunds: safeInt(park.todayRefunds, 0),
      todayGrants: safeInt(park.todayGrants, 0),
      todayExpense: {
        wages: safeInt(park.todayExpense && park.todayExpense.wages, 0),
        upkeep: safeInt(park.todayExpense && park.todayExpense.upkeep, 0),
        builds: safeInt(park.todayExpense && park.todayExpense.builds, 0)
      },
      payrollLog,
      staffFeedbackLog,
      pendingMonthlySummary: sanitizeMonthlySummary(park.pendingMonthlySummary),
      monthlySummaryHistory: Array.isArray(park.monthlySummaryHistory)
        ? park.monthlySummaryHistory.slice(0, 60).map(sanitizeMonthlySummary).filter(Boolean)
        : [],
      pendingBanEscalationProfileId,
      history,
      weather,
      forecast,
      activeEvent: sanitizeActiveEvent(park.activeEvent),
      spawnAccumulator: clamp(safeNum(park.spawnAccumulator, 0), 0, 60),
      camera: {
        centerIsoX: safeNum(cam.centerIsoX, 0),
        centerIsoY: safeNum(cam.centerIsoY, 0),
        zoom: clamp(safeNum(cam.zoom, 1.05), 0.5, 3.5),
        rotationDegrees: safeNum(cam.rotationDegrees, 0),
        pitchDegrees: clamp(safeNum(cam.pitchDegrees, 38), 14, 58)
      }
    };
  }

  /**
   * Produces a clean, deterministic, portable snapshot of gameplay state with all
   * transient rendering, modal, hover-ghost, and viewport runtime fields stripped.
   */
  function sanitizeGameState(state) {
    if (!isPlainObject(state) || !isPlainObject(state.parks)) {
      throw new Error('Cannot serialize invalid game state.');
    }
    const stateDay = Math.max(1, safeInt(state.dayNumber, 1));
    const parks = {};
    const allStructRemap = new Map();
    for (const pid of ALL_PARK_IDS) {
      if (isPlainObject(state.parks[pid])) {
        parks[pid] = sanitizePark(state.parks[pid], pid, allStructRemap, stateDay);
      }
    }
    if (!parks.NEIGHBORHOOD_MEADOW) {
      throw new Error('Missing Neighborhood Meadow park in game state.');
    }

    const activeParkId = ALL_PARK_IDS.includes(state.activeParkId) ? state.activeParkId : 'NEIGHBORHOOD_MEADOW';
    const rawProgress = isPlainObject(state.tutorialProgress) ? state.tutorialProgress : {};
    const rawDemoBrokenId = typeof rawProgress.demoBrokenId === 'string' ? rawProgress.demoBrokenId : null;
    const demoBrokenId = rawDemoBrokenId
      ? (allStructRemap.has(rawDemoBrokenId) ? allStructRemap.get(rawDemoBrokenId) : (isValidId(rawDemoBrokenId) ? rawDemoBrokenId : null))
      : null;

    const effectiveSimSpeed = (typeof state.preBuildSpeed === 'number')
      ? state.preBuildSpeed
      : (typeof state.preDecisionSpeed === 'number')
        ? state.preDecisionSpeed
        : (typeof state.preMenuSpeed === 'number')
          ? state.preMenuSpeed
          : (typeof state.prePortraitSpeed === 'number')
            ? state.prePortraitSpeed
            : state.simSpeed;

    const rawTab = typeof state.activeTab === 'string' ? state.activeTab.trim() : '';
    const activeTab = VALID_ACTIVE_TABS.has(rawTab) ? rawTab : 'paths';
    const photoIds = createIdAllocator('ph_norm');
    const savedPhotos = Array.isArray(state.savedPhotos)
      ? state.savedPhotos.slice(0, 60).map((ph) => sanitizeSavedPhoto(ph, photoIds)).filter(Boolean)
      : [];

    const tutCompleteNote = sanitizeText(state.tutorialCompleteNote, '', 180) || null;

    return {
      cash: safeInt(state.cash, 0),
      dayNumber: stateDay,
      dayProgress: clamp(safeNum(state.dayProgress, 0), 0, 1),
      simSpeed: clamp(safeInt(effectiveSimSpeed, 1), 0, 3),
      elapsedSec: Math.max(0, safeNum(state.elapsedSec, 0)),
      activeParkId,
      goldenHour: !!state.goldenHour,
      invertRotation: typeof state.invertRotation === 'boolean' ? state.invertRotation : true,
      oneFingerMode: state.oneFingerMode === 'PAN' ? 'PAN' : 'ROTATE',
      muted: !!state.muted,
      crowdSizePreset: sanitizeCrowdSizePreset(state.crowdSizePreset),
      activeTab,
      dockExpanded: !!state.dockExpanded,
      railCollapsed: !!state.railCollapsed,
      tutorialStep: clamp(safeInt(state.tutorialStep, 0), 0, 12),
      tutorialV2: true,
      tutorialIntroConfirmed: typeof state.tutorialIntroConfirmed === 'boolean'
        ? state.tutorialIntroConfirmed
        : safeInt(state.tutorialStep, 0) > 0,
      tutorialAwaitingContinue: !!(state.tutorialAwaitingContinue && clamp(safeInt(state.tutorialStep, 0), 0, 12) < 12),
      tutorialCompleteNote: tutCompleteNote,
      claimedTutorialRewards: sanitizeClaimedTutorialRewards(state.claimedTutorialRewards, state.tutorialStep),
      tutorialProgress: {
        pathsPlaced: Math.max(0, safeInt(rawProgress.pathsPlaced, 0)),
        fencesPlaced: Math.max(0, safeInt(rawProgress.fencesPlaced, 0)),
        cameraMoved: !!rawProgress.cameraMoved,
        demoBrokenId,
        priceAdjusted: !!rawProgress.priceAdjusted
      },
      itemRotation: ((safeInt(state.itemRotation, 0) % 4) + 4) % 4,
      photoFilter: sanitizePhotoFilter(state.photoFilter),
      photoGrid: !!state.photoGrid,
      photoStamp: typeof state.photoStamp === 'boolean' ? state.photoStamp : true,
      savedPhotos,
      unreadPhotos: Math.max(0, safeInt(state.unreadPhotos, 0)),
      migratedFromLegacyAndroid: !!state.migratedFromLegacyAndroid,
      aframeFootprintVersion: AFRAME_FOOTPRINT_VERSION,
      waitingAreaVersion: WAITING_AREA_VERSION,
      parks
    };
  }

  function footprintSizeForSave(type, rotation) {
    const def = STRUCTURE_FOOTPRINTS[type] || { w: 1, h: 1 };
    const r = ((safeInt(rotation, 0) % 4) + 4) % 4;
    return (r % 2 === 1) ? { w: def.h, h: def.w } : { w: def.w, h: def.h };
  }

  function isTileOwnedInPark(park, x, y) {
    if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) return false;
    const px = Math.floor(x / PLOT_SIZE);
    const py = Math.floor(y / PLOT_SIZE);
    return Array.isArray(park.ownedPlots) && park.ownedPlots.some((p) => p.px === px && p.py === py);
  }

  function canPlaceStructureInPark(park, type, tx, ty, rot, ignoreId) {
    const { w, h } = footprintSizeForSave(type, rot);
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        const cx = tx + dx;
        const cy = ty + dy;
        if (!isTileOwnedInPark(park, cx, cy)) return false;
        if (park.entranceTile) {
          if (B.ParkNav && typeof B.ParkNav.isEntranceTile === 'function') {
            if (B.ParkNav.isEntranceTile(park, cx, cy)) return false;
          } else {
            const e = park.entranceTile;
            const eRot = ((safeInt(e.rotation, 0) % 4) + 4) % 4;
            const eW = e.width === 2 ? 2 : 1;
            const eVert = eRot === 1 || eRot === 3;
            const ew = (eW === 2 && !eVert) ? 2 : 1;
            const eh = (eW === 2 && eVert) ? 2 : 1;
            if (cx >= e.x && cx < e.x + ew && cy >= e.y && cy < e.y + eh) return false;
          }
        }
        for (const other of (park.structures || [])) {
          if (!other || other.id === ignoreId) continue;
          const sz = footprintSizeForSave(other.type, other.rotation);
          if (cx >= other.x && cx < other.x + sz.w && cy >= other.y && cy < other.y + sz.h) {
            return false;
          }
        }
      }
    }
    const fences = park && park.fences ? park.fences : null;
    if (fences && (w > 1 || h > 1)) {
      for (let dx = 1; dx < w; dx++) {
        for (let dy = 0; dy < h; dy++) {
          if (fences[`${tx + dx},${ty + dy},V`]) return false;
        }
      }
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 1; dy < h; dy++) {
          if (fences[`${tx + dx},${ty + dy},H`]) return false;
        }
      }
    }
    return true;
  }

  /**
   * Migrates pre-1x3 saved AGILITY_RAMP structures cleanly:
   * - Preserves each A-Frame's original park axis by rotating +90 deg once
   *   (old 2x1 horizontal at rot=0/2 becomes 3x1 horizontal at rot=1/3;
   *    old 1x2 vertical at rot=1/3 becomes 1x3 vertical at rot=2/0).
   * - If the new 3rd tile hits a plot boundary, entrance, fence, or neighboring
   *   structure, smoothly shifts to the nearest valid tile (checking 1 tile back
   *   along its own axis first) so existing parks load without overlaps or loss.
   */
  function reconcileLegacyAFramesInState(stateData) {
    if (!isPlainObject(stateData) || !isPlainObject(stateData.parks)) return 0;
    let migratedCount = 0;
    for (const pid of ALL_PARK_IDS) {
      const park = stateData.parks[pid];
      if (!park || !Array.isArray(park.structures)) continue;
      for (const s of park.structures) {
        if (!s || s.type !== 'AGILITY_RAMP') continue;
        const origRot = ((safeInt(s.rotation, 0) % 4) + 4) % 4;
        const preservedRot = (origRot + 1) % 4;
        const isHorizontal = preservedRot % 2 === 1;
        let placed = null;

        if (canPlaceStructureInPark(park, 'AGILITY_RAMP', s.x, s.y, preservedRot, s.id)) {
          placed = { x: s.x, y: s.y, rotation: preservedRot };
        } else {
          // 1. Prefer minimal shift along its own axis (e.g., shifting 1 tile back from border/neighbor)
          const axisOffsets = isHorizontal
            ? [[-1, 0], [-2, 0], [1, 0]]
            : [[0, -1], [0, -2], [0, 1]];
          for (const [dx, dy] of axisOffsets) {
            if (canPlaceStructureInPark(park, 'AGILITY_RAMP', s.x + dx, s.y + dy, preservedRot, s.id)) {
              placed = { x: s.x + dx, y: s.y + dy, rotation: preservedRot };
              break;
            }
          }
          // 2. Fallback: nearest valid tile in owned plots (same axis first, then perpendicular)
          if (!placed) {
            const tryRots = [preservedRot, origRot];
            for (const candRot of tryRots) {
              for (let dist = 1; dist <= 6 && !placed; dist++) {
                for (let dx = -dist; dx <= dist && !placed; dx++) {
                  const rem = dist - Math.abs(dx);
                  const dys = rem === 0 ? [0] : [-rem, rem];
                  for (const dy of dys) {
                    if (canPlaceStructureInPark(park, 'AGILITY_RAMP', s.x + dx, s.y + dy, candRot, s.id)) {
                      placed = { x: s.x + dx, y: s.y + dy, rotation: candRot };
                      break;
                    }
                  }
                }
              }
              if (placed) break;
            }
          }
        }

        if (placed) {
          s.x = placed.x;
          s.y = placed.y;
          s.rotation = placed.rotation;
        } else {
          // Never delete a player's building even in an ultra-packed park
          s.rotation = preservedRot;
        }
        migratedCount += 1;
      }
    }
    return migratedCount;
  }

  /**
   * Migrates pre-waiting-area saved rides smoothly when their combined footprint expands
   * by +1 tile for the built-in waiting strip. Keeps valid rides strictly in-place; if
   * the new waiting tile hits a plot border, entrance, fence, or neighbor, shifts/rotates
   * minimally within owned plots so existing parks load without overlaps or lost rides.
   */
  function reconcileLegacyWaitingAreasInState(stateData) {
    if (!isPlainObject(stateData) || !isPlainObject(stateData.parks)) return 0;
    let adjustedCount = 0;
    for (const pid of ALL_PARK_IDS) {
      const park = stateData.parks[pid];
      if (!park || !Array.isArray(park.structures)) continue;
      for (const s of park.structures) {
        if (!s || !WAITING_AREA_RIDE_TYPES.has(s.type)) continue;
        const origRot = ((safeInt(s.rotation, 0) % 4) + 4) % 4;
        if (canPlaceStructureInPark(park, s.type, s.x, s.y, origRot, s.id)) continue;

        let placed = null;
        // 1. Prefer minimal 1-tile shift preserving exact orientation
        const nearOffsets = [[-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];
        for (const [dx, dy] of nearOffsets) {
          if (canPlaceStructureInPark(park, s.type, s.x + dx, s.y + dy, origRot, s.id)) {
            placed = { x: s.x + dx, y: s.y + dy, rotation: origRot };
            break;
          }
        }
        // 2. Try rotating in-place (opposite waiting side first, then 90-deg turns)
        if (!placed) {
          const altRots = [(origRot + 2) % 4, (origRot + 1) % 4, (origRot + 3) % 4];
          for (const candRot of altRots) {
            if (canPlaceStructureInPark(park, s.type, s.x, s.y, candRot, s.id)) {
              placed = { x: s.x, y: s.y, rotation: candRot };
              break;
            }
          }
        }
        // 3. Nearest valid tile spiral across owned plots (preserving orientation first)
        if (!placed) {
          const allRots = [origRot, (origRot + 2) % 4, (origRot + 1) % 4, (origRot + 3) % 4];
          for (const candRot of allRots) {
            for (let dist = 1; dist <= 8 && !placed; dist++) {
              for (let dx = -dist; dx <= dist && !placed; dx++) {
                const rem = dist - Math.abs(dx);
                const dys = rem === 0 ? [0] : [-rem, rem];
                for (const dy of dys) {
                  if (canPlaceStructureInPark(park, s.type, s.x + dx, s.y + dy, candRot, s.id)) {
                    placed = { x: s.x + dx, y: s.y + dy, rotation: candRot };
                    break;
                  }
                }
              }
            }
            if (placed) break;
          }
        }

        if (placed) {
          s.x = placed.x;
          s.y = placed.y;
          s.rotation = placed.rotation;
          adjustedCount += 1;
        }
      }
    }
    return adjustedCount;
  }

  function createCanonicalEnvelope(state, saveSeq, savedAtIso) {
    const sanitized = sanitizeGameState(state);
    return {
      format: FORMAT_ID,
      schemaVersion: SCHEMA_VERSION,
      app: 'Barkitect Tycoon',
      saveSeq: Math.max(1, safeInt(saveSeq, 1)),
      savedAt: typeof savedAtIso === 'string' && savedAtIso ? savedAtIso : new Date().toISOString(),
      data: sanitized
    };
  }

  function migrateLegacyAndroidArraySave(root) {
    const legacyParks = root.parks;
    if (!Array.isArray(legacyParks) || legacyParks.length === 0) return null;

    const ownLookup = (map, key) => (typeof key === 'string' && Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null);
    const mapParkId = (raw) => ownLookup(LEGACY_PARK_MAP, raw) || ownLookup(LEGACY_PARK_MAP, String(raw || '').toLowerCase()) || 'NEIGHBORHOOD_MEADOW';
    const mapStructType = (raw) => normalizeStructureType(raw);
    const dayNumber = Math.max(1, safeInt(root.dayNumber, 1));

    const parks = {};
    let anyStructures = false;
    for (let i = 0; i < legacyParks.length; i++) {
      const lp = legacyParks[i];
      if (!isPlainObject(lp)) continue;
      const pid = mapParkId(lp.parkId || 'meadow');
      const pathTiles = {};
      if (Array.isArray(lp.paths)) {
        for (const p of lp.paths) {
          if (isPlainObject(p)) {
            pathTiles[`${safeInt(p.x, 0)},${safeInt(p.y, 0)}`] = clamp(safeInt(p.t, 1), 1, 5);
          }
        }
      }
      const fences = {};
      if (Array.isArray(lp.fences)) {
        for (const f of lp.fences) {
          if (!isPlainObject(f)) continue;
          const x = safeInt(f.x, 0);
          const y = safeInt(f.y, 0);
          const horizontal = String(f.a || 'H').toUpperCase() === 'H';
          fences[`${x},${y},${horizontal ? 'H' : 'V'}`] = {
            x,
            y,
            horizontal,
            tier: clamp(safeInt(f.t, 1), 1, 5),
            isGate: !!f.g
          };
        }
      }
      const structures = [];
      if (Array.isArray(lp.structures)) {
        for (let si = 0; si < lp.structures.length; si++) {
          const s = lp.structures[si];
          if (!isPlainObject(s)) continue;
          const mappedType = mapStructType(s.type);
          if (!mappedType) continue;
          anyStructures = true;
          structures.push({
            id: String(s.id || `st_${si}`),
            type: mappedType,
            x: safeInt(s.x, 17),
            y: safeInt(s.y, 17),
            rotation: ((safeInt(s.rot, 0) % 4) + 4) % 4,
            tier: clamp(safeInt(s.tier, 1), 1, 5),
            condition: clamp(safeNum(s.cond, 100), 0, 100),
            isBroken: !!s.broken,
            price: Math.max(0, safeInt(s.price, 0)),
            assignedAttendantId: null,
            usesToday: 0,
            revToday: 0,
            totalUses: Math.max(0, safeInt(s.uses, 0)),
            totalRevenue: Math.max(0, safeInt(s.rev, 0))
          });
        }
      }
      const staff = [];
      if (Array.isArray(lp.staff)) {
        for (let ei = 0; ei < lp.staff.length; ei++) {
          const st = lp.staff[ei];
          if (!isPlainObject(st)) continue;
          const role = ownLookup(LEGACY_STAFF_ROLE_MAP, String(st.role || 'scooper').toLowerCase()) || 'SCOOPER';
          const duty = ownLookup(LEGACY_DUTY_MAP, String(st.duty || 'floating').toLowerCase()) || 'FLOATING';
          const empId = typeof st.id === 'string' && st.id ? st.id : `emp_${ei}`;
          const empName = sanitizeText(st.name, 'Staff', 60);
          const emp = {
            id: empId,
            name: empName,
            role,
            level: clamp(safeInt(st.level, 1), 1, 5),
            duty,
            morale: clamp(safeNum(st.morale, 80), 0, 100),
            personality: fallbackPersonality(empId || empName),
            hiredDay: 1,
            hiredDayUncertain: true,
            moraleHistory: [],
            lastFeedbackDay: Math.max(0, safeInt(st.lastFbDay, 0)),
            lowMoraleDays: 0,
            criticalMoraleDays: 0,
            lastPayRequestDay: 0,
            payRequestDeclines: 0,
            resignationWarningDay: 0,
            pendingPayRequest: null,
            recentDialogueIds: [],
            lastMoraleFactors: [],
            fx: safeNum(st.fx, 17.5),
            fy: safeNum(st.fy, 20.5),
            path: [],
            animPhase: 0,
            assignedStructureId: null,
            skinToneIndex: safeInt(st.skin, 0),
            hairStyleIndex: safeInt(st.hair, 0),
            xp: 0,
            jobsToday: 0,
            totalJobs: 0,
            lastLevelUpDay: null
          };
          if (typeof st.customWage === 'number' && Number.isFinite(st.customWage)) {
            emp.customWage = Math.round(st.customWage);
          }
          staff.push(emp);
        }
      }
      const cam = isPlainObject(lp.camera) ? lp.camera : {};
      const rotDeg = typeof cam.rotationDeg === 'number'
        ? cam.rotationDeg
        : (((safeInt(cam.rotation, 0) % 4) + 4) % 4) * 90;
      const fin = isPlainObject(lp.finances) ? lp.finances : {};
      const wObj = isPlainObject(lp.weather) ? lp.weather : {};
      const weather = ownLookup(LEGACY_WEATHER_MAP, String(wObj.current || 'sunny').toLowerCase()) || 'SUNNY';

      const convertLegacyPolicies = (rawPol) => {
        const outPol = {};
        if (!isPlainObject(rawPol)) return outPol;
        for (const [k, p] of Object.entries(rawPol)) {
          const mapped = normalizeStructureType(k);
          if (!mapped || !isPlainObject(p)) continue;
          outPol[mapped] = {
            referencePrice: Math.max(1, safeInt(p.ref ?? p.referencePrice, 4)),
            anchorTier: clamp(safeInt(p.anchor ?? p.anchorTier, 1), 1, 5),
            explicitTier5: !!(p.t5 ?? p.explicitTier5)
          };
        }
        return outPol;
      };

      const analyticsByDay = {};
      if (Array.isArray(lp.analyticsHistory)) {
        for (const a of lp.analyticsHistory) {
          if (isPlainObject(a)) analyticsByDay[safeInt(a.d, 0)] = safeInt(a.v, 0);
        }
      }
      const history = Array.isArray(fin.hist)
        ? fin.hist.filter((h) => isPlainObject(h)).map((h) => {
          const d = Math.max(1, safeInt(h.d, 1));
          const rev = safeInt(h.a, 0) + safeInt(h.rt, 0) + safeInt(h.c, 0) + safeInt(h.fn, 0);
          const exp = safeInt(h.w, 0) + safeInt(h.m, 0) + safeInt(h.cs, 0);
          return {
            day: d,
            revenue: rev,
            expense: exp,
            guests: analyticsByDay[d] || 0,
            rating: clamp(safeNum(lp.rating, 1.0), 0.5, 5.0)
          };
        })
        : [];

      const socialFeed = Array.isArray(lp.socialFeed)
        ? lp.socialFeed.filter((post) => isPlainObject(post)).map((post, idx) => ({
          id: typeof post.id === 'string' && post.id ? post.id : `post_leg_${idx}`,
          author: sanitizeText(post.author, 'Guest & Pup', 60),
          handle: sanitizeText(post.handle, '@barkitect_guest', 40),
          breed: sanitizeText(post.breed, 'Golden Retriever', 60),
          stars: clamp(safeInt(post.stars, 5), 1, 5),
          topic: sanitizeText(post.topic, 'attractions', 32).toLowerCase(),
          sentiment: sanitizeText(post.sent ?? post.sentiment, 'rave', 24).toLowerCase(),
          text: sanitizeText(post.body ?? post.text, '', 400),
          hashtags: Array.isArray(post.tags) ? post.tags.map((t) => sanitizeText(t, '', 40)).filter(Boolean) : ['#BarkitectPark'],
          hint: sanitizeText(post.hint, '', 240),
          day: Math.max(1, safeInt(post.day, 1)),
          likes: Math.max(0, safeInt(post.likes, 0)),
          liked: !!post.liked,
          photoData: null,
          comments: Array.isArray(post.comments) ? post.comments : []
        }))
        : [];

      const staffFeedbackLog = Array.isArray(lp.staffFeedback)
        ? lp.staffFeedback.filter((fb) => isPlainObject(fb)).map((fb, idx) => {
          const rawSent = sanitizeText(fb.sent ?? fb.sentiment, 'NEUTRAL', 24).toUpperCase();
          const sent = rawSent.includes('POS') || rawSent === 'HAPPY' || rawSent === 'RAVE'
            ? 'POSITIVE'
            : (rawSent.includes('NEG') || rawSent === 'CONCERN' || rawSent === 'COMPLAINT' ? 'NEGATIVE' : 'NEUTRAL');
          return {
            id: typeof fb.id === 'string' && fb.id ? fb.id : `sfb_leg_${idx}`,
            staffId: typeof fb.staffId === 'string' ? fb.staffId : '',
            staffName: sanitizeText(fb.staffName, 'Staff', 60),
            role: ownLookup(LEGACY_STAFF_ROLE_MAP, String(fb.role || 'scooper').toLowerCase()) || 'SCOOPER',
            day: Math.max(1, safeInt(fb.day, 1)),
            sentiment: sent,
            category: sanitizeText(fb.cat ?? fb.category, 'MORALE', 32).toUpperCase(),
            message: sanitizeText(fb.msg ?? fb.message, '', 360)
          };
        })
        : [];

      parks[pid] = sanitizePark({
        parkId: pid,
        unlocked: typeof lp.unlocked === 'boolean' ? lp.unlocked : pid === 'NEIGHBORHOOD_MEADOW',
        admissionFee: safeInt(lp.admissionFee, 8),
        rating: safeNum(lp.rating, 1.0),
        entranceTile: { x: safeInt(lp.entranceX, 17), y: safeInt(lp.entranceY, 23), rotation: 0, width: 1 },
        ownedPlots: Array.isArray(lp.ownedPlots) && lp.ownedPlots.length > 0 ? lp.ownedPlots : [{ px: 1, py: 1 }],
        pathTiles,
        fences,
        paddocks: Array.isArray(lp.paddockRules)
          ? lp.paddockRules.map((p, idx) => ({
            id: String(p.id || `pad_${idx}`),
            tiles: [`${safeInt(p.cx, 15)},${safeInt(p.cy, 15)}`],
            gateEdges: [],
            rule: String(p.rule || 'ALL_DOGS').toUpperCase()
          }))
          : [],
        structures,
        ridePricePolicies: convertLegacyPolicies(lp.ridePricePolicies),
        concessionPricePolicies: convertLegacyPolicies(lp.concessionPricePolicies),
        staff,
        guestProfiles: Array.isArray(lp.guestProfiles) ? lp.guestProfiles : [],
        bannedGuests: Array.isArray(lp.bannedGuests) ? lp.bannedGuests : [],
        litter: Array.isArray(lp.litter) ? lp.litter : [],
        socialFeed,
        unreadSocial: Math.max(0, safeInt(lp.unreadSocial, 0)),
        unreadStaffFeedback: Math.max(0, safeInt(lp.unreadStaffFeedback, 0)),
        staffFeedbackLog,
        pendingMonthlySummary: isPlainObject(lp.pendingMonthlySummary) ? sanitizeMonthlySummary(lp.pendingMonthlySummary) : null,
        monthlySummaryHistory: Array.isArray(lp.monthlySummaryHistory)
          ? lp.monthlySummaryHistory.map(sanitizeMonthlySummary).filter(Boolean)
          : [],
        history,
        weather,
        forecast: Array.isArray(wObj.forecast) && wObj.forecast.length > 0
          ? wObj.forecast.map((f) => ownLookup(LEGACY_WEATHER_MAP, String(f && f.w || 'sunny').toLowerCase()) || 'SUNNY')
          : ['SUNNY', 'CLOUDY', 'BREEZY'],
        todayIncome: {
          admission: safeInt(fin.tAdm, 0),
          rides: safeInt(fin.tRide, 0),
          shops: safeInt(fin.tCon, 0),
          fines: safeInt(fin.tFin, 0)
        },
        todayRefunds: safeInt(fin.tRef, 0),
        todayGrants: safeInt(fin.tGr, 0),
        todayExpense: {
          wages: safeInt(fin.tWag, 0),
          upkeep: safeInt(fin.tMnt, 0),
          builds: safeInt(fin.tCns, 0)
        },
        payrollQuartersPaidToday: safeInt(lp.payrollQuartersPaidToday, 0),
        totalFinesCollected: safeInt(lp.totalFinesCollected, 0),
        totalBanFeesCollected: safeInt(lp.totalBanFeesCollected, 0),
        camera: {
          centerIsoX: safeNum(cam.panX, 0),
          centerIsoY: safeNum(cam.panY, 0),
          zoom: clamp(safeNum(cam.zoom, 1.05), 0.5, 3.5),
          rotationDegrees: ((rotDeg % 360) + 360) % 360,
          pitchDegrees: clamp(safeNum(cam.pitchDeg, 38), 14, 58)
        }
      }, pid, null, dayNumber);
    }

    if (!parks.NEIGHBORHOOD_MEADOW) return null;

    const onboardingStep = safeInt(root.onboardingStep, 0);
    const tutorialStep = (onboardingStep >= 6 || dayNumber > 1 || anyStructures) ? 12 : clamp(onboardingStep, 0, 12);

    return {
      cash: safeInt(root.cash, 0),
      dayNumber,
      dayProgress: clamp(safeNum(root.dayProgress, 0.25), 0, 1),
      simSpeed: clamp(safeInt(root.simSpeed, 1), 0, 3),
      elapsedSec: Math.max(0, safeNum(root.totalElapsedSec, 0)),
      activeParkId: mapParkId(root.activeParkId || 'meadow'),
      goldenHour: !!root.goldenHour,
      muted: !!root.muted,
      invertRotation: typeof root.invertRotation === 'boolean' ? root.invertRotation : true,
      oneFingerMode: String(root.oneFingerMode || 'rotate').toLowerCase() === 'pan' ? 'PAN' : 'ROTATE',
      tutorialStep,
      tutorialV2: true,
      tutorialIntroConfirmed: tutorialStep > 0 || dayNumber > 1 || anyStructures,
      claimedTutorialRewards: sanitizeClaimedTutorialRewards(null, tutorialStep),
      migratedFromLegacyAndroid: true,
      parks
    };
  }

  function summarizeStateData(data, meta) {
    const activeId = ALL_PARK_IDS.includes(data.activeParkId) ? data.activeParkId : 'NEIGHBORHOOD_MEADOW';
    const active = data.parks[activeId] || data.parks.NEIGHBORHOOD_MEADOW;
    let totalStructures = 0;
    let totalStaff = 0;
    let unlockedParks = 0;
    for (const pid of ALL_PARK_IDS) {
      const p = data.parks[pid];
      if (!p) continue;
      if (p.unlocked) unlockedParks += 1;
      totalStructures += Array.isArray(p.structures) ? p.structures.length : 0;
      totalStaff += Array.isArray(p.staff) ? p.staff.length : 0;
    }
    const tutDone = data.tutorialStep >= 12;
    return {
      activeParkId: activeId,
      activeParkName: PARK_NAMES[activeId] || activeId,
      dayNumber: data.dayNumber,
      cash: data.cash,
      rating: active ? Number(active.rating || 1).toFixed(1) : '1.0',
      structureCount: totalStructures,
      staffCount: totalStaff,
      visitorCount: active && Array.isArray(active.visitors) ? active.visitors.length : 0,
      unlockedParks,
      tutorialLabel: tutDone ? 'Completed' : `Step ${data.tutorialStep + 1}/12`,
      savedAt: meta && meta.savedAt ? meta.savedAt : null,
      migratedFrom: meta && meta.migratedFrom ? meta.migratedFrom : null
    };
  }

  /**
   * Strictly parses, migrates (if v1 or legacy Android), and validates a save payload
   * WITHOUT touching live gameplay state.
   */
  function validateAndMigrateSavePayload(rawOrObj) {
    let parsed = rawOrObj;
    if (typeof rawOrObj === 'string') {
      if (rawOrObj.length > MAX_IMPORT_BYTES) {
        return { ok: false, error: 'Save file exceeds the 12 MB safety limit.' };
      }
      const trimmed = rawOrObj.trim();
      if (!trimmed) {
        return { ok: false, error: 'Save file is empty.' };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (_) {
        return { ok: false, error: 'File is not valid JSON (possibly corrupted or truncated).' };
      }
    }

    if (!isPlainObject(parsed)) {
      return { ok: false, error: 'Save file root must be a JSON object.' };
    }

    if (hasDangerousKeys(parsed)) {
      return { ok: false, error: 'Save file contains forbidden property keys.' };
    }

    // Check explicit schemaVersion if provided
    if (typeof parsed.schemaVersion !== 'undefined') {
      if (typeof parsed.schemaVersion !== 'number' || !Number.isInteger(parsed.schemaVersion)) {
        return { ok: false, error: 'Save file has an invalid schema version.' };
      }
      if (parsed.schemaVersion > MAX_SUPPORTED_SCHEMA_VERSION) {
        return {
          ok: false,
          unsupportedSchemaVersion: true,
          foundVersion: parsed.schemaVersion,
          maxSupportedVersion: MAX_SUPPORTED_SCHEMA_VERSION,
          error: `Save file uses a newer version (v${parsed.schemaVersion}) not supported by this build.`
        };
      }
      if (parsed.schemaVersion < 1) {
        return { ok: false, error: 'Save file schema version is invalid.' };
      }
    }

    // Check explicit format tag if provided
    if (typeof parsed.format !== 'undefined' && parsed.format !== FORMAT_ID) {
      return { ok: false, error: 'Selected file is not a Barkitect Tycoon save.' };
    }

    let rawData = null;
    let migratedFrom = null;
    let saveSeq = 0;
    let savedAt = null;

    if (isPlainObject(parsed.data)) {
      // Canonical v2 envelope
      rawData = parsed.data;
      saveSeq = typeof parsed.saveSeq === 'number' && Number.isFinite(parsed.saveSeq) && parsed.saveSeq >= 0
        ? Math.floor(parsed.saveSeq)
        : 0;
      savedAt = typeof parsed.savedAt === 'string' && !Number.isNaN(Date.parse(parsed.savedAt))
        ? parsed.savedAt.slice(0, 64)
        : null;
    } else if (Array.isArray(parsed.parks)) {
      // Legacy native Android franchise array save
      rawData = migrateLegacyAndroidArraySave(parsed);
      if (!rawData) {
        return { ok: false, error: 'Legacy Android save could not be migrated (missing Meadow park).' };
      }
      migratedFrom = 'legacy-android';
    } else if (isPlainObject(parsed.parks)) {
      // Schema v1 flat unified JS save
      rawData = parsed;
      migratedFrom = 'v1-unified';
    } else {
      return { ok: false, error: 'Save file is missing required park data.' };
    }

    if (!isPlainObject(rawData.parks) || !isPlainObject(rawData.parks.NEIGHBORHOOD_MEADOW)) {
      return { ok: false, error: 'Save file is missing Neighborhood Meadow park data.' };
    }

    // Strict structural checks on core fields
    if (typeof rawData.cash !== 'undefined' && (typeof rawData.cash !== 'number' || !Number.isFinite(rawData.cash))) {
      return { ok: false, error: 'Save file has corrupted cash data.' };
    }
    if (typeof rawData.dayNumber !== 'undefined' && (typeof rawData.dayNumber !== 'number' || !Number.isFinite(rawData.dayNumber) || rawData.dayNumber < 1)) {
      return { ok: false, error: 'Save file has an invalid game day.' };
    }
    const meadow = rawData.parks.NEIGHBORHOOD_MEADOW;
    for (const pid of ALL_PARK_IDS) {
      const pk = rawData.parks[pid];
      if (typeof pk === 'undefined' || pk === null) continue;
      if (!isPlainObject(pk)) {
        return { ok: false, error: `Save file has corrupted park data (${pid}).` };
      }
      if (typeof pk.structures !== 'undefined' && !Array.isArray(pk.structures)) {
        return { ok: false, error: `Save file has corrupted structure list (${pid}).` };
      }
      if (typeof pk.staff !== 'undefined' && !Array.isArray(pk.staff)) {
        return { ok: false, error: `Save file has corrupted staff list (${pid}).` };
      }
      if (typeof pk.fences !== 'undefined' && !isPlainObject(pk.fences)) {
        return { ok: false, error: `Save file has corrupted fence data (${pid}).` };
      }
      if (typeof pk.pathTiles !== 'undefined' && !isPlainObject(pk.pathTiles)) {
        return { ok: false, error: `Save file has corrupted path data (${pid}).` };
      }
    }

    // Infer tutorialIntroConfirmed for older v1 saves cleanly
    const clone = Object.assign({}, rawData);
    if (typeof clone.tutorialIntroConfirmed !== 'boolean') {
      const hasProgress = safeInt(clone.dayNumber, 1) > 1 ||
        safeInt(clone.cash, 0) > 0 ||
        (Array.isArray(meadow.structures) && meadow.structures.length > 0) ||
        safeInt(clone.tutorialStep, 0) > 0;
      clone.tutorialIntroConfirmed = hasProgress;
    }

    // Preserve v1 completed tutorial migration (old 7-step completed -> 12-step completed)
    if (typeof clone.tutorialStep !== 'number') {
      clone.tutorialStep = 12;
      clone.tutorialV2 = true;
      clone.tutorialIntroConfirmed = true;
    } else if (!clone.tutorialV2 && clone.tutorialStep >= 7) {
      clone.tutorialStep = 12;
      clone.tutorialV2 = true;
      clone.tutorialIntroConfirmed = true;
    } else {
      clone.tutorialV2 = true;
    }

    const rawAframeVer = safeInt(rawData.aframeFootprintVersion, 0);
    const rawWaitingVer = safeInt(rawData.waitingAreaVersion, 0);

    let sanitizedData;
    try {
      sanitizedData = sanitizeGameState(clone);
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : 'Save data failed integrity validation.' };
    }

    if (rawAframeVer < AFRAME_FOOTPRINT_VERSION) {
      reconcileLegacyAFramesInState(sanitizedData);
    }
    if (rawWaitingVer < WAITING_AREA_VERSION) {
      reconcileLegacyWaitingAreasInState(sanitizedData);
    }

    const envelope = {
      format: FORMAT_ID,
      schemaVersion: SCHEMA_VERSION,
      app: 'Barkitect Tycoon',
      saveSeq: Math.max(1, saveSeq),
      savedAt: savedAt || new Date().toISOString(),
      data: sanitizedData
    };

    return {
      ok: true,
      envelope,
      stateData: sanitizedData,
      saveSeq,
      savedAt,
      migratedFrom,
      summary: summarizeStateData(sanitizedData, { savedAt, migratedFrom })
    };
  }

  /**
   * Creates the single authoritative persistence controller coordinating:
   * - Android native bridge (`window.BarkitectNative`) when present
   * - Browser `localStorage` primary + backup fallback
   * - Monotonic save sequence numbers & serialized write lock
   */
  function createPersistenceController(opts) {
    const options = opts || {};
    const getNative = () => (options.nativeBridge !== undefined
      ? options.nativeBridge
      : (typeof window !== 'undefined' ? window.BarkitectNative : null));
    const getStorage = () => (options.storage !== undefined
      ? options.storage
      : (typeof localStorage !== 'undefined' ? localStorage : null));

    let currentSeq = 0;
    let writeInFlight = false;
    let queuedSave = null;
    let protectedFutureSchema = null;

    function hasNativeBridge() {
      const n = getNative();
      return !!(n && typeof n.saveUnifiedJson === 'function');
    }

    function readStorageKey(key) {
      const st = getStorage();
      if (!st) return null;
      try {
        return st.getItem(key);
      } catch (_) {
        return null;
      }
    }

    function makeUnsupportedFutureLoadResult(protectedSource, foundVersion) {
      const versionNum = typeof foundVersion === 'number' && Number.isInteger(foundVersion) && foundVersion > MAX_SUPPORTED_SCHEMA_VERSION
        ? foundVersion
        : null;
      protectedFutureSchema = {
        source: protectedSource,
        foundVersion: versionNum
      };
      return {
        found: false,
        source: 'unsupported-future-schema',
        protectedSource,
        unsupportedSchemaVersion: true,
        foundVersion: versionNum,
        maxSupportedVersion: MAX_SUPPORTED_SCHEMA_VERSION,
        stateData: null,
        migratedFrom: null,
        recoveredFromBackup: false,
        summary: null
      };
    }

    function inspectBrowserFutureSchema() {
      const pri = readStorageKey(SAVE_KEY);
      if (pri) {
        const parsedPri = validateAndMigrateSavePayload(pri);
        if (parsedPri && parsedPri.unsupportedSchemaVersion) {
          return { source: 'browser-primary', foundVersion: parsedPri.foundVersion || null };
        }
      }
      const bak = readStorageKey(SAVE_BACKUP_KEY);
      if (bak) {
        const parsedBak = validateAndMigrateSavePayload(bak);
        if (parsedBak && parsedBak.unsupportedSchemaVersion) {
          return { source: 'browser-backup', foundVersion: parsedBak.foundVersion || null };
        }
      }
      return null;
    }

    function writeBrowserWithBackup(json) {
      const st = getStorage();
      if (!st) return false;
      try {
        const prev = st.getItem(SAVE_KEY);
        if (prev) {
          const checkPrev = validateAndMigrateSavePayload(prev);
          if (checkPrev && checkPrev.unsupportedSchemaVersion) {
            protectedFutureSchema = {
              source: 'browser-primary',
              foundVersion: checkPrev.foundVersion || null
            };
            return false;
          }
          if (prev !== json && checkPrev.ok) {
            const existingBak = st.getItem(SAVE_BACKUP_KEY);
            const existingBakCheck = existingBak ? validateAndMigrateSavePayload(existingBak) : null;
            if (!existingBakCheck || !existingBakCheck.unsupportedSchemaVersion) {
              try { st.setItem(SAVE_BACKUP_KEY, prev); } catch (_) {}
            }
          }
        }
        st.setItem(SAVE_KEY, json);
        return true;
      } catch (_) {
        return false;
      }
    }

    function clearBrowserStorage() {
      const st = getStorage();
      if (!st) return;
      try { st.removeItem(SAVE_KEY); } catch (_) {}
      try { st.removeItem(SAVE_BACKUP_KEY); } catch (_) {}
    }

    function loadInitial() {
      const native = getNative();

      // 1. Prefer Android native store when running inside Android app
      if (native) {
        let nativeJson = null;
        let migratedFromLegacy = false;
        let recoveredFromBackup = false;

        if (typeof native.loadInitialSaveEnvelope === 'function') {
          try {
            const envRaw = native.loadInitialSaveEnvelope();
            const env = envRaw ? JSON.parse(envRaw) : null;
            if (env && env.unsupportedSchemaVersion) {
              return makeUnsupportedFutureLoadResult('android-native', env.foundVersion);
            }
            if (env && env.hasSave && env.json) {
              nativeJson = env.json;
              migratedFromLegacy = !!env.migratedFromLegacy;
              recoveredFromBackup = !!env.recoveredFromBackup;
            }
          } catch (_) {}
        } else if (typeof native.loadInitialSaveJson === 'function') {
          try {
            const raw = native.loadInitialSaveJson();
            if (raw && raw.trim()) nativeJson = raw;
          } catch (_) {}
        }

        if (nativeJson) {
          const parsed = validateAndMigrateSavePayload(nativeJson);
          if (parsed.unsupportedSchemaVersion) {
            return makeUnsupportedFutureLoadResult('android-native', parsed.foundVersion);
          }
          if (parsed.ok) {
            protectedFutureSchema = null;
            currentSeq = Math.max(currentSeq, parsed.saveSeq || 1);
            // Upgrade v1/legacy to canonical v2 envelope in native + browser mirror
            if (parsed.migratedFrom || migratedFromLegacy) {
              const upgradedJson = JSON.stringify(createCanonicalEnvelope(parsed.stateData, currentSeq));
              let nativeUpgraded = false;
              try {
                if (typeof native.saveUnifiedJsonWithForce === 'function') {
                  nativeUpgraded = !!native.saveUnifiedJsonWithForce(upgradedJson, true);
                } else if (typeof native.saveUnifiedJson === 'function') {
                  nativeUpgraded = !!native.saveUnifiedJson(upgradedJson);
                }
              } catch (_) {
                nativeUpgraded = false;
              }
              if (nativeUpgraded) {
                writeBrowserWithBackup(upgradedJson);
              }
            }
            return {
              found: true,
              source: 'android-native',
              stateData: parsed.stateData,
              migratedFrom: migratedFromLegacy ? 'legacy-android' : parsed.migratedFrom,
              recoveredFromBackup,
              summary: parsed.summary
            };
          }
        }
      }

      // 2. Browser primary storage (also upgrades legacy WebView localStorage into Android native store)
      const primaryRaw = readStorageKey(SAVE_KEY);
      if (primaryRaw) {
        const parsed = validateAndMigrateSavePayload(primaryRaw);
        if (parsed.unsupportedSchemaVersion) {
          return makeUnsupportedFutureLoadResult('browser-primary', parsed.foundVersion);
        }
        if (parsed.ok) {
          protectedFutureSchema = null;
          currentSeq = Math.max(currentSeq, parsed.saveSeq || 1);
          if (hasNativeBridge()) {
            // Promote existing WebView localStorage save to Android native disk automatically
            const upgradedJson = JSON.stringify(createCanonicalEnvelope(parsed.stateData, currentSeq));
            try {
              const n = getNative();
              if (typeof n.saveUnifiedJsonWithForce === 'function') {
                n.saveUnifiedJsonWithForce(upgradedJson, true);
              } else {
                n.saveUnifiedJson(upgradedJson);
              }
            } catch (_) {}
          }
          return {
            found: true,
            source: 'browser-primary',
            stateData: parsed.stateData,
            migratedFrom: parsed.migratedFrom,
            recoveredFromBackup: false,
            summary: parsed.summary
          };
        }
      }

      // 3. Browser backup recovery if primary was corrupt or truncated
      const backupRaw = readStorageKey(SAVE_BACKUP_KEY);
      if (backupRaw) {
        const parsedBak = validateAndMigrateSavePayload(backupRaw);
        if (parsedBak.unsupportedSchemaVersion) {
          return makeUnsupportedFutureLoadResult('browser-backup', parsedBak.foundVersion);
        }
        if (parsedBak.ok) {
          protectedFutureSchema = null;
          currentSeq = Math.max(currentSeq, parsedBak.saveSeq || 1);
          const repairedJson = JSON.stringify(createCanonicalEnvelope(parsedBak.stateData, currentSeq));
          writeBrowserWithBackup(repairedJson);
          if (hasNativeBridge()) {
            try {
              const n = getNative();
              if (typeof n.saveUnifiedJsonWithForce === 'function') {
                n.saveUnifiedJsonWithForce(repairedJson, true);
              } else {
                n.saveUnifiedJson(repairedJson);
              }
            } catch (_) {}
          }
          return {
            found: true,
            source: 'browser-backup',
            stateData: parsedBak.stateData,
            migratedFrom: parsedBak.migratedFrom,
            recoveredFromBackup: true,
            summary: parsedBak.summary
          };
        }
      }

      protectedFutureSchema = null;
      return {
        found: false,
        source: 'fresh',
        stateData: null,
        migratedFrom: null,
        recoveredFromBackup: false,
        summary: null
      };
    }

    function performSaveNow(stateObj, saveOpts) {
      const cfg = saveOpts || {};
      const force = !!cfg.force;
      const isNative = hasNativeBridge();

      // Never overwrite or hammer storage while a newer unsupported save schema is protected
      if (protectedFutureSchema) {
        const verNote = protectedFutureSchema.foundVersion ? ` (v${protectedFutureSchema.foundVersion})` : '';
        return {
          ok: false,
          blockedByFutureSchema: true,
          unsupportedSchemaVersion: true,
          foundVersion: protectedFutureSchema.foundVersion,
          saveSeq: currentSeq,
          savedAt: null,
          target: isNative ? 'android-native' : 'browser-local',
          error: `A newer save${verNote} is protected on this device. Update Barkitect Tycoon to load and save your park.`
        };
      }
      if (!isNative) {
        const browserFuture = inspectBrowserFutureSchema();
        if (browserFuture) {
          protectedFutureSchema = browserFuture;
          const verNote = browserFuture.foundVersion ? ` (v${browserFuture.foundVersion})` : '';
          return {
            ok: false,
            blockedByFutureSchema: true,
            unsupportedSchemaVersion: true,
            foundVersion: browserFuture.foundVersion,
            saveSeq: currentSeq,
            savedAt: null,
            target: 'browser-local',
            error: `A newer save${verNote} is protected in browser storage. Update Barkitect Tycoon to load and save your park.`
          };
        }
      }

      const candidateSeq = currentSeq + 1;
      const envelope = createCanonicalEnvelope(stateObj, candidateSeq);
      const json = JSON.stringify(envelope);

      let nativeOk = false;
      let browserOk = false;

      if (isNative) {
        try {
          const n = getNative();
          if (typeof n.saveUnifiedJsonWithForce === 'function') {
            nativeOk = !!n.saveUnifiedJsonWithForce(json, force);
          } else {
            nativeOk = !!n.saveUnifiedJson(json);
          }
        } catch (_) {
          nativeOk = false;
        }
        // Only mirror to browser localStorage when the authoritative Android native save succeeded
        if (nativeOk) {
          browserOk = writeBrowserWithBackup(json);
        }
      } else {
        browserOk = writeBrowserWithBackup(json);
      }

      const ok = isNative ? nativeOk : browserOk;
      if (ok) {
        currentSeq = candidateSeq;
      }
      return {
        ok,
        saveSeq: currentSeq,
        savedAt: ok ? envelope.savedAt : null,
        target: isNative ? 'android-native' : 'browser-local',
        error: ok ? null : (isNative ? 'Failed to write save to Android storage.' : 'Failed to write save to browser storage (storage may be full or restricted).')
      };
    }

    function save(stateObj, saveOpts) {
      if (writeInFlight) {
        const mergedForce = Boolean(
          (saveOpts && saveOpts.force) ||
          (queuedSave && queuedSave.saveOpts && queuedSave.saveOpts.force)
        );
        const mergedOpts = Object.assign(
          {},
          queuedSave && queuedSave.saveOpts ? queuedSave.saveOpts : null,
          saveOpts || null,
          { force: mergedForce }
        );
        queuedSave = { stateObj, saveOpts: mergedOpts };
        return {
          ok: false,
          queued: true,
          saveSeq: currentSeq,
          savedAt: null,
          error: 'Another save is currently in progress; latest snapshot queued.'
        };
      }
      writeInFlight = true;
      let result;
      try {
        result = performSaveNow(stateObj, saveOpts);
      } catch (e) {
        result = { ok: false, error: e && e.message ? e.message : 'Unexpected save error.' };
      } finally {
        writeInFlight = false;
      }

      // Flush latest queued state if another save arrived mid-write
      if (queuedSave) {
        const next = queuedSave;
        queuedSave = null;
        return save(next.stateObj, next.saveOpts);
      }
      return result;
    }

    function resetAllAndSaveFresh(freshStateObj) {
      const prevSeq = currentSeq;
      const nextSeq = 1;
      const envelope = createCanonicalEnvelope(freshStateObj, nextSeq);
      const json = JSON.stringify(envelope);

      const isNative = hasNativeBridge();
      if (isNative) {
        let nativeOk = false;
        try {
          const n = getNative();
          if (typeof n.resetUnifiedSave === 'function') {
            nativeOk = !!n.resetUnifiedSave(json);
          } else if (typeof n.saveUnifiedJsonWithForce === 'function') {
            nativeOk = !!n.saveUnifiedJsonWithForce(json, true);
          } else {
            nativeOk = !!n.saveUnifiedJson(json);
          }
        } catch (_) {
          nativeOk = false;
        }

        if (!nativeOk) {
          // Authoritative native reset failed: leave browser localStorage mirror untouched
          return {
            ok: false,
            saveSeq: prevSeq,
            savedAt: null,
            target: 'android-native',
            error: 'Failed to reset save in Android storage.'
          };
        }

        currentSeq = nextSeq;
        protectedFutureSchema = null;
        clearBrowserStorage();
        const st = getStorage();
        if (st) {
          try { st.setItem(SAVE_KEY, json); } catch (_) {}
        }
        return {
          ok: true,
          saveSeq: currentSeq,
          savedAt: envelope.savedAt,
          target: 'android-native'
        };
      }

      // Browser-only PWA reset
      clearBrowserStorage();
      const st = getStorage();
      let browserOk = false;
      if (st) {
        try {
          st.setItem(SAVE_KEY, json);
          browserOk = true;
        } catch (_) {
          browserOk = false;
        }
      }
      if (browserOk) {
        currentSeq = nextSeq;
        protectedFutureSchema = null;
      }
      return {
        ok: browserOk,
        saveSeq: browserOk ? currentSeq : prevSeq,
        savedAt: browserOk ? envelope.savedAt : null,
        target: 'browser-local'
      };
    }

    function buildPortableExport(stateObj) {
      // Does NOT mutate stateObj or bump persisted saveSeq
      const exportSeq = Math.max(1, currentSeq);
      const envelope = createCanonicalEnvelope(stateObj, exportSeq);
      return {
        filename: buildExportFilename(new Date()),
        json: JSON.stringify(envelope, null, 2),
        envelope
      };
    }

    return {
      hasNativeBridge,
      getCurrentSeq: () => currentSeq,
      isFutureSchemaProtected: () => !!protectedFutureSchema,
      getProtectedFutureSchema: () => (protectedFutureSchema ? Object.assign({}, protectedFutureSchema) : null),
      loadInitial,
      save,
      resetAllAndSaveFresh,
      buildPortableExport
    };
  }

  B.SaveCore = {
    FORMAT_ID,
    SCHEMA_VERSION,
    MAX_SUPPORTED_SCHEMA_VERSION,
    AFRAME_FOOTPRINT_VERSION,
    WAITING_AREA_VERSION,
    MAX_IMPORT_BYTES,
    MAX_PHOTO_BYTES,
    SAVE_KEY,
    SAVE_BACKUP_KEY,
    TUTORIAL_STEP_IDS,
    VALID_STRUCTURE_TYPES,
    escapeHtml,
    sanitizeText,
    isValidId,
    sanitizePhotoDataUrl,
    sanitizePhotoFilter,
    hasDangerousKeys,
    normalizeStructureType,
    buildExportFilename,
    sanitizeClaimedTutorialRewards,
    sanitizeGameState,
    reconcileLegacyAFramesInState,
    reconcileLegacyWaitingAreasInState,
    createCanonicalEnvelope,
    validateAndMigrateSavePayload,
    summarizeStateData,
    createPersistenceController
  };
})();
