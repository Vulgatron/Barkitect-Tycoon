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

  function normalizeStructureType(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const upper = trimmed.toUpperCase();
    if (VALID_STRUCTURE_TYPES.has(upper)) return upper;
    const lower = trimmed.toLowerCase();
    if (LEGACY_STRUCT_MAP[lower]) return LEGACY_STRUCT_MAP[lower];
    return null;
  }

  function sanitizeMonthlySummary(raw) {
    if (!isPlainObject(raw)) return null;
    const mapItems = (arr) => (Array.isArray(arr)
      ? arr.filter((o) => isPlainObject(o)).map((o) => ({
        label: String(o.label || 'Park Highlight'),
        count: Math.max(1, safeInt(o.count, 1)),
        detail: String(o.detail || o.quote || o.tip || '')
      }))
      : []);
    const score = clamp(safeInt(raw.sentimentScore ?? raw.avgSat, 75), 15, 98);
    const sentiment = typeof raw.overallSentiment === 'string' && raw.overallSentiment.trim()
      ? raw.overallSentiment.trim()
      : (score >= 78 ? 'Thriving' : score >= 58 ? 'Positive' : score >= 42 ? 'Mixed' : 'Needs Care');
    const totalRevenue = safeInt(raw.totalRevenue ?? raw.revenue, 0);
    const netProfit = typeof raw.netProfit === 'number' && Number.isFinite(raw.netProfit)
      ? Math.round(raw.netProfit)
      : (totalRevenue - safeInt(raw.expense, 0));
    return {
      monthNumber: Math.max(1, safeInt(raw.monthNumber ?? raw.month, 1)),
      startDay: Math.max(1, safeInt(raw.startDay, 1)),
      endDay: Math.max(1, safeInt(raw.endDay, 30)),
      overallSentiment: sentiment,
      sentimentScore: score,
      averageRating: raw.averageRating !== undefined
        ? String(raw.averageRating)
        : (typeof raw.avgRating === 'number' ? raw.avgRating.toFixed(1) : '3.5'),
      totalGuestsServed: Math.max(0, safeInt(raw.totalGuestsServed ?? raw.visitors, 0)),
      totalRevenue,
      netProfit,
      topPraise: mapItems(raw.topPraise || raw.praises),
      recurringComplaints: mapItems(raw.recurringComplaints || raw.complaints),
      focusRecommendation: String(raw.focusRecommendation || raw.rec || raw.headline || '')
    };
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
    if (!raw.requestedWage || requestedWage <= currentWage) return null;
    return {
      id: String(raw.id || `payreq_${safeInt(raw.createdDay, 1)}`),
      currentWage,
      requestedWage,
      pctIncrease: clamp(safeInt(raw.pctIncrease, Math.round(((requestedWage - currentWage) / Math.max(1, currentWage)) * 100)), 1, 200),
      reason: String(raw.reason || 'Sustained low morale and workload pressure.').slice(0, 260),
      createdDay: Math.max(1, safeInt(raw.createdDay, 1)),
      moraleAtRequest: clamp(safeInt(raw.moraleAtRequest, 45), 0, 100)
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

  function sanitizeClaimedTutorialRewards(raw, tutorialStep) {
    const validSet = new Set(TUTORIAL_STEP_IDS);
    if (Array.isArray(raw)) {
      const seen = new Set();
      const out = [];
      for (const item of raw) {
        const id = String(item || '').trim();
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

  function sanitizeVisitor(v) {
    if (!isPlainObject(v)) return null;
    return {
      id: String(v.id || ''),
      profileId: String(v.profileId || ''),
      ownerPersona: String(v.ownerPersona || 'WEEKEND_EXPLORER'),
      permanentDoubleEntry: !!v.permanentDoubleEntry,
      dogName: String(v.dogName || 'Astro'),
      breed: String(v.breed || 'Golden Retriever'),
      ownerName: String(v.ownerName || 'Guest'),
      dogSize: v.dogSize === 'SMALL' ? 'SMALL' : 'LARGE',
      coatIdx: safeInt(v.coatIdx, 0),
      shirtIdx: safeInt(v.shirtIdx, 0),
      skinToneIndex: safeInt(v.skinToneIndex, 0),
      hairStyleIndex: safeInt(v.hairStyleIndex, 0),
      perkedEars: !!v.perkedEars,
      fx: safeNum(v.fx, 17.5),
      fy: safeNum(v.fy, 22.5),
      ownerFx: safeNum(v.ownerFx, 17.2),
      ownerFy: safeNum(v.ownerFy, 22.7),
      activity: String(v.activity || 'ROAMING'),
      targetStructId: v.targetStructId || null,
      activeRideStructureId: v.activeRideStructureId || null,
      queueStructureId: v.queueStructureId || null,
      queueSlotIndex: safeInt(v.queueSlotIndex, -1),
      returnTile: isPlainObject(v.returnTile) ? { x: safeInt(v.returnTile.x, 17), y: safeInt(v.returnTile.y, 22) } : null,
      path: Array.isArray(v.path)
        ? v.path.filter((p) => isPlainObject(p)).map((p) => ({ x: safeInt(p.x, 17), y: safeInt(p.y, 22) }))
        : [],
      actionTimer: safeNum(v.actionTimer, 0.4),
      stayTimer: safeNum(v.stayTimer, 60),
      fun: clamp(safeNum(v.fun, safeNum(v.dogFun, 65)), 0, 100),
      energy: clamp(safeNum(v.energy, 80), 0, 100),
      happiness: safeNum(v.happiness, 80),
      dogFun: safeNum(v.dogFun, safeNum(v.fun, 75)),
      thirst: safeNum(v.thirst, 20),
      dogBladder: safeNum(v.dogBladder, 20),
      unscoopedWaste: isPlainObject(v.unscoopedWaste)
        ? {
          id: String(v.unscoopedWaste.id || ''),
          fx: safeNum(v.unscoopedWaste.fx, safeNum(v.fx, 17.5)),
          fy: safeNum(v.unscoopedWaste.fy, safeNum(v.fy, 22.5))
        }
        : null,
      wallet: safeNum(v.wallet, 40),
      weeklyFineCount: safeInt(v.weeklyFineCount, 0),
      scoopDiligence: safeNum(v.scoopDiligence, 0.65),
      hasReviewed: !!v.hasReviewed,
      animPhase: safeNum(v.animPhase, 0)
    };
  }

  function sanitizeStaff(st) {
    if (!isPlainObject(st)) return null;
    const id = String(st.id || '');
    const name = String(st.name || 'Staff');
    const rawPersonality = typeof st.personality === 'string' ? st.personality.toUpperCase() : '';
    const personality = VALID_PERSONALITY_IDS.includes(rawPersonality)
      ? rawPersonality
      : fallbackPersonality(id || name);
    const rawRole = typeof st.role === 'string' ? st.role.trim() : '';
    const upperRole = rawRole.toUpperCase();
    const role = VALID_STAFF_ROLES.includes(upperRole)
      ? upperRole
      : (LEGACY_STAFF_ROLE_MAP[rawRole.toLowerCase()] || 'SCOOPER');
    const rawDuty = typeof st.duty === 'string' ? st.duty.trim().toUpperCase() : '';
    const duty = VALID_STAFF_DUTIES.includes(rawDuty)
      ? rawDuty
      : (role === 'SCOOPER' ? 'CLEANING' : 'FLOATING');
    const out = {
      id,
      name,
      role,
      level: clamp(safeInt(st.level, 1), 1, 5),
      duty,
      morale: clamp(safeNum(st.morale, 80), 0, 100),
      personality,
      hiredDay: Math.max(1, safeInt(st.hiredDay, 1)),
      lastFeedbackDay: Math.max(0, safeInt(st.lastFeedbackDay, 0)),
      lowMoraleDays: Math.max(0, safeInt(st.lowMoraleDays, 0)),
      criticalMoraleDays: Math.max(0, safeInt(st.criticalMoraleDays, 0)),
      lastPayRequestDay: Math.max(0, safeInt(st.lastPayRequestDay, 0)),
      payRequestDeclines: Math.max(0, safeInt(st.payRequestDeclines, 0)),
      resignationWarningDay: Math.max(0, safeInt(st.resignationWarningDay, 0)),
      pendingPayRequest: sanitizePendingPayRequest(st.pendingPayRequest),
      recentDialogueIds: Array.isArray(st.recentDialogueIds)
        ? st.recentDialogueIds.filter((v) => typeof v === 'string' && v.length > 0).slice(-14)
        : [],
      lastMoraleFactors: Array.isArray(st.lastMoraleFactors)
        ? st.lastMoraleFactors.filter((v) => typeof v === 'string' && v.length > 0).slice(0, 4)
        : [],
      fx: safeNum(st.fx, 17.5),
      fy: safeNum(st.fy, 21.5),
      path: Array.isArray(st.path)
        ? st.path.filter((p) => isPlainObject(p)).map((p) => ({ x: safeInt(p.x, 17), y: safeInt(p.y, 21) }))
        : [],
      animPhase: safeNum(st.animPhase, 0),
      assignedStructureId: st.assignedStructureId || null,
      skinToneIndex: safeInt(st.skinToneIndex, 0),
      hairStyleIndex: safeInt(st.hairStyleIndex, 0)
    };
    if (typeof st.customWage === 'number' && Number.isFinite(st.customWage)) {
      out.customWage = Math.max(1, Math.round(st.customWage));
    }
    return out;
  }

  function sanitizePark(park, parkId) {
    if (!isPlainObject(park)) return null;
    const pathTiles = {};
    if (isPlainObject(park.pathTiles)) {
      for (const [k, tier] of Object.entries(park.pathTiles)) {
        if (/^-?\d+,-?\d+$/.test(k)) {
          pathTiles[k] = clamp(safeInt(tier, 1), 1, 5);
        }
      }
    }

    const fences = {};
    if (isPlainObject(park.fences)) {
      for (const [k, seg] of Object.entries(park.fences)) {
        if (!isPlainObject(seg)) continue;
        fences[k] = {
          x: safeInt(seg.x, 0),
          y: safeInt(seg.y, 0),
          horizontal: !!seg.horizontal,
          tier: clamp(safeInt(seg.tier, 1), 1, 5),
          isGate: !!seg.isGate
        };
      }
    }

    const structures = Array.isArray(park.structures)
      ? park.structures
        .map((s) => {
          if (!isPlainObject(s)) return null;
          const mappedType = normalizeStructureType(s.type);
          if (!mappedType) return null;
          return {
            id: String(s.id || ''),
            type: mappedType,
            x: safeInt(s.x, 17),
            y: safeInt(s.y, 17),
            rotation: ((safeInt(s.rotation, 0) % 4) + 4) % 4,
            tier: clamp(safeInt(s.tier, 1), 1, 5),
            waitingTier: clamp(safeInt(s.waitingTier, 1), 1, 3),
            condition: clamp(safeNum(s.condition, 100), 0, 100),
            isBroken: !!s.isBroken,
            price: Math.max(0, safeInt(s.price, 0)),
            assignedAttendantId: s.assignedAttendantId || null,
            usesToday: Math.max(0, safeInt(s.usesToday, 0)),
            revToday: Math.max(0, safeInt(s.revToday, 0)),
            totalUses: Math.max(0, safeInt(s.totalUses, safeInt(s.usesToday, 0))),
            totalRevenue: Math.max(0, safeInt(s.totalRevenue, safeInt(s.revToday, 0)))
          };
        })
        .filter(Boolean)
      : [];

    const sanitizePolicyMap = (rawPolicies) => {
      const out = {};
      if (!isPlainObject(rawPolicies)) return out;
      for (const [rawKey, val] of Object.entries(rawPolicies)) {
        const mappedKey = normalizeStructureType(rawKey);
        if (mappedKey && isPlainObject(val)) {
          out[mappedKey] = JSON.parse(JSON.stringify(val));
        }
      }
      return out;
    };

    const ownedPlots = Array.isArray(park.ownedPlots) && park.ownedPlots.length > 0
      ? park.ownedPlots
        .filter((p) => isPlainObject(p))
        .map((p) => ({ px: clamp(safeInt(p.px, 1), 0, 2), py: clamp(safeInt(p.py, 1), 0, 2) }))
      : [{ px: 1, py: 1 }];

    const cam = isPlainObject(park.camera) ? park.camera : {};
    const ent = isPlainObject(park.entranceTile) ? park.entranceTile : {};

    return {
      parkId: String(park.parkId || parkId),
      unlocked: typeof park.unlocked === 'boolean' ? park.unlocked : parkId === 'NEIGHBORHOOD_MEADOW',
      admissionFee: clamp(safeInt(park.admissionFee, 8), 0, 100),
      rating: clamp(safeNum(park.rating, 1.0), 0.5, 5.0),
      entranceTile: { x: safeInt(ent.x, 17), y: safeInt(ent.y, 23) },
      ownedPlots,
      pathTiles,
      fences,
      paddocks: Array.isArray(park.paddocks)
        ? park.paddocks.filter((p) => isPlainObject(p)).map((p) => ({
          id: String(p.id || 'pad'),
          tiles: Array.isArray(p.tiles) ? p.tiles.map(String) : [],
          gateEdges: Array.isArray(p.gateEdges) ? p.gateEdges.map(String) : [],
          rule: String(p.rule || 'ALL_DOGS')
        }))
        : [],
      structures,
      ridePricePolicies: sanitizePolicyMap(park.ridePricePolicies),
      concessionPricePolicies: sanitizePolicyMap(park.concessionPricePolicies),
      staff: Array.isArray(park.staff) ? park.staff.map(sanitizeStaff).filter(Boolean) : [],
      visitors: (() => {
        const launcherIds = new Set(structures.filter((s) => s && s.type === 'BALL_LAUNCHER').map((s) => s.id));
        const list = Array.isArray(park.visitors) ? park.visitors.map(sanitizeVisitor).filter(Boolean) : [];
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
      })(),
      guestProfiles: Array.isArray(park.guestProfiles) ? JSON.parse(JSON.stringify(park.guestProfiles)) : [],
      bannedGuests: Array.isArray(park.bannedGuests) ? JSON.parse(JSON.stringify(park.bannedGuests)) : [],
      totalFinesCollected: Math.max(0, safeInt(park.totalFinesCollected, 0)),
      totalBanFeesCollected: Math.max(0, safeInt(park.totalBanFeesCollected, 0)),
      litter: Array.isArray(park.litter)
        ? park.litter.filter((l) => isPlainObject(l)).map((l) => ({
          id: String(l.id || ''),
          fx: safeNum(l.fx, 17.5),
          fy: safeNum(l.fy, 20.5)
        }))
        : [],
      popups: [],
      socialFeed: Array.isArray(park.socialFeed) ? JSON.parse(JSON.stringify(park.socialFeed)) : [],
      unreadSocial: Math.max(0, safeInt(park.unreadSocial, 0)),
      unreadStaffFeedback: Math.max(0, safeInt(park.unreadStaffFeedback, 0)),
      payrollQuartersPaidToday: clamp(safeInt(park.payrollQuartersPaidToday, 0), 0, 4),
      blockedStructureIds: Array.isArray(park.blockedStructureIds) ? park.blockedStructureIds.map(String) : [],
      todayIncome: {
        admission: safeInt(park.todayIncome && park.todayIncome.admission, 0),
        rides: safeInt(park.todayIncome && park.todayIncome.rides, 0),
        shops: safeInt(park.todayIncome && park.todayIncome.shops, 0),
        fines: safeInt(park.todayIncome && park.todayIncome.fines, 0)
      },
      todayRefunds: safeInt(park.todayRefunds, 0),
      todayGrants: safeInt(park.todayGrants, 0),
      todayExpense: {
        wages: safeInt(park.todayExpense && park.todayExpense.wages, 0),
        upkeep: safeInt(park.todayExpense && park.todayExpense.upkeep, 0),
        builds: safeInt(park.todayExpense && park.todayExpense.builds, 0)
      },
      payrollLog: Array.isArray(park.payrollLog) ? JSON.parse(JSON.stringify(park.payrollLog)) : [],
      staffFeedbackLog: Array.isArray(park.staffFeedbackLog) ? JSON.parse(JSON.stringify(park.staffFeedbackLog)) : [],
      pendingMonthlySummary: sanitizeMonthlySummary(park.pendingMonthlySummary),
      monthlySummaryHistory: Array.isArray(park.monthlySummaryHistory)
        ? park.monthlySummaryHistory.map(sanitizeMonthlySummary).filter(Boolean)
        : [],
      pendingBanEscalationProfileId: park.pendingBanEscalationProfileId || null,
      history: Array.isArray(park.history) ? JSON.parse(JSON.stringify(park.history)) : [],
      weather: String(park.weather || 'SUNNY'),
      forecast: Array.isArray(park.forecast) && park.forecast.length > 0 ? park.forecast.map(String) : ['SUNNY', 'CLOUDY', 'BREEZY'],
      activeEvent: isPlainObject(park.activeEvent) ? JSON.parse(JSON.stringify(park.activeEvent)) : null,
      spawnAccumulator: safeNum(park.spawnAccumulator, 0),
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
    const parks = {};
    for (const pid of ALL_PARK_IDS) {
      if (isPlainObject(state.parks[pid])) {
        parks[pid] = sanitizePark(state.parks[pid], pid);
      }
    }
    if (!parks.NEIGHBORHOOD_MEADOW) {
      throw new Error('Missing Neighborhood Meadow park in game state.');
    }

    const activeParkId = ALL_PARK_IDS.includes(state.activeParkId) ? state.activeParkId : 'NEIGHBORHOOD_MEADOW';
    const rawProgress = isPlainObject(state.tutorialProgress) ? state.tutorialProgress : {};
    const effectiveSimSpeed = (typeof state.preBuildSpeed === 'number')
      ? state.preBuildSpeed
      : (typeof state.preDecisionSpeed === 'number')
        ? state.preDecisionSpeed
        : (typeof state.preMenuSpeed === 'number')
          ? state.preMenuSpeed
          : (typeof state.prePortraitSpeed === 'number')
            ? state.prePortraitSpeed
            : state.simSpeed;

    return {
      cash: safeInt(state.cash, 0),
      dayNumber: Math.max(1, safeInt(state.dayNumber, 1)),
      dayProgress: clamp(safeNum(state.dayProgress, 0), 0, 1),
      simSpeed: clamp(safeInt(effectiveSimSpeed, 1), 0, 3),
      elapsedSec: Math.max(0, safeNum(state.elapsedSec, 0)),
      activeParkId,
      goldenHour: !!state.goldenHour,
      invertRotation: typeof state.invertRotation === 'boolean' ? state.invertRotation : true,
      oneFingerMode: state.oneFingerMode === 'PAN' ? 'PAN' : 'ROTATE',
      muted: !!state.muted,
      activeTab: typeof state.activeTab === 'string' ? state.activeTab : 'paths',
      dockExpanded: !!state.dockExpanded,
      railCollapsed: !!state.railCollapsed,
      tutorialStep: clamp(safeInt(state.tutorialStep, 0), 0, 12),
      tutorialV2: true,
      tutorialIntroConfirmed: typeof state.tutorialIntroConfirmed === 'boolean'
        ? state.tutorialIntroConfirmed
        : safeInt(state.tutorialStep, 0) > 0,
      tutorialAwaitingContinue: !!(state.tutorialAwaitingContinue && clamp(safeInt(state.tutorialStep, 0), 0, 12) < 12),
      tutorialCompleteNote: typeof state.tutorialCompleteNote === 'string' && state.tutorialCompleteNote.trim()
        ? state.tutorialCompleteNote.trim().slice(0, 180)
        : null,
      claimedTutorialRewards: sanitizeClaimedTutorialRewards(state.claimedTutorialRewards, state.tutorialStep),
      tutorialProgress: {
        pathsPlaced: Math.max(0, safeInt(rawProgress.pathsPlaced, 0)),
        fencesPlaced: Math.max(0, safeInt(rawProgress.fencesPlaced, 0)),
        cameraMoved: !!rawProgress.cameraMoved,
        demoBrokenId: rawProgress.demoBrokenId || null,
        priceAdjusted: !!rawProgress.priceAdjusted
      },
      itemRotation: ((safeInt(state.itemRotation, 0) % 4) + 4) % 4,
      photoFilter: typeof state.photoFilter === 'string' ? state.photoFilter : 'none',
      photoGrid: !!state.photoGrid,
      photoStamp: typeof state.photoStamp === 'boolean' ? state.photoStamp : true,
      savedPhotos: Array.isArray(state.savedPhotos) ? JSON.parse(JSON.stringify(state.savedPhotos)) : [],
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
        if (park.entranceTile && cx === park.entranceTile.x && cy === park.entranceTile.y) return false;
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

    const mapParkId = (raw) => LEGACY_PARK_MAP[raw] || LEGACY_PARK_MAP[String(raw || '').toLowerCase()] || 'NEIGHBORHOOD_MEADOW';
    const mapStructType = (raw) => {
      const key = String(raw || '').toLowerCase();
      if (LEGACY_STRUCT_MAP[key]) return LEGACY_STRUCT_MAP[key];
      const upper = String(raw || '').toUpperCase();
      return Object.values(LEGACY_STRUCT_MAP).includes(upper) ? upper : null;
    };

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
          const role = LEGACY_STAFF_ROLE_MAP[String(st.role || 'scooper').toLowerCase()] || 'SCOOPER';
          const duty = LEGACY_DUTY_MAP[String(st.duty || 'floating').toLowerCase()] || 'FLOATING';
          const empId = String(st.id || `emp_${ei}`);
          const empName = String(st.name || 'Staff');
          const emp = {
            id: empId,
            name: empName,
            role,
            level: clamp(safeInt(st.level, 1), 1, 5),
            duty,
            morale: clamp(safeNum(st.morale, 80), 0, 100),
            personality: fallbackPersonality(empId || empName),
            hiredDay: 1,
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
            hairStyleIndex: safeInt(st.hair, 0)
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
      const weather = LEGACY_WEATHER_MAP[String(wObj.current || 'sunny').toLowerCase()] || 'SUNNY';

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
          id: String(post.id || `post_leg_${idx}`),
          author: String(post.author || 'Guest & Pup'),
          handle: String(post.handle || '@barkitect_guest'),
          breed: String(post.breed || 'Golden Retriever'),
          stars: clamp(safeInt(post.stars, 5), 1, 5),
          topic: String(post.topic || 'attractions'),
          sentiment: String(post.sent || post.sentiment || 'rave'),
          text: String(post.body || post.text || ''),
          hashtags: Array.isArray(post.tags) ? post.tags.map(String) : ['#BarkitectPark'],
          hint: String(post.hint || ''),
          day: Math.max(1, safeInt(post.day, 1)),
          likes: Math.max(0, safeInt(post.likes, 0)),
          liked: !!post.liked,
          photoData: null,
          comments: Array.isArray(post.comments) ? JSON.parse(JSON.stringify(post.comments)) : []
        }))
        : [];

      const staffFeedbackLog = Array.isArray(lp.staffFeedback)
        ? lp.staffFeedback.filter((fb) => isPlainObject(fb)).map((fb, idx) => {
          const rawSent = String(fb.sent || fb.sentiment || 'NEUTRAL').toUpperCase();
          const sent = rawSent.includes('POS') || rawSent === 'HAPPY' || rawSent === 'RAVE'
            ? 'POSITIVE'
            : (rawSent.includes('NEG') || rawSent === 'CONCERN' || rawSent === 'COMPLAINT' ? 'NEGATIVE' : 'NEUTRAL');
          return {
            id: String(fb.id || `sfb_leg_${idx}`),
            staffId: String(fb.staffId || ''),
            staffName: String(fb.staffName || 'Staff'),
            role: LEGACY_STAFF_ROLE_MAP[String(fb.role || 'scooper').toLowerCase()] || 'SCOOPER',
            day: Math.max(1, safeInt(fb.day, 1)),
            sentiment: sent,
            category: String(fb.cat || fb.category || 'MORALE').toUpperCase(),
            message: String(fb.msg || fb.message || '')
          };
        })
        : [];

      parks[pid] = sanitizePark({
        parkId: pid,
        unlocked: typeof lp.unlocked === 'boolean' ? lp.unlocked : pid === 'NEIGHBORHOOD_MEADOW',
        admissionFee: safeInt(lp.admissionFee, 8),
        rating: safeNum(lp.rating, 1.0),
        entranceTile: { x: safeInt(lp.entranceX, 17), y: safeInt(lp.entranceY, 23) },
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
          ? wObj.forecast.map((f) => LEGACY_WEATHER_MAP[String(f && f.w || 'sunny').toLowerCase()] || 'SUNNY')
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
      }, pid);
    }

    if (!parks.NEIGHBORHOOD_MEADOW) return null;

    const dayNumber = Math.max(1, safeInt(root.dayNumber, 1));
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

    // Check explicit schemaVersion if provided
    if (typeof parsed.schemaVersion !== 'undefined') {
      if (typeof parsed.schemaVersion !== 'number' || !Number.isInteger(parsed.schemaVersion)) {
        return { ok: false, error: 'Save file has an invalid schema version.' };
      }
      if (parsed.schemaVersion > MAX_SUPPORTED_SCHEMA_VERSION) {
        return {
          ok: false,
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
      savedAt = typeof parsed.savedAt === 'string' ? parsed.savedAt : null;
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

    function writeBrowserWithBackup(json) {
      const st = getStorage();
      if (!st) return false;
      try {
        const prev = st.getItem(SAVE_KEY);
        if (prev && prev !== json) {
          const checkPrev = validateAndMigrateSavePayload(prev);
          if (checkPrev.ok) {
            try { st.setItem(SAVE_BACKUP_KEY, prev); } catch (_) {}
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
          if (parsed.ok) {
            currentSeq = Math.max(currentSeq, parsed.saveSeq || 1);
            // Upgrade v1/legacy to canonical v2 envelope in native + browser mirror
            if (parsed.migratedFrom || migratedFromLegacy) {
              const upgradedJson = JSON.stringify(createCanonicalEnvelope(parsed.stateData, currentSeq));
              try {
                if (typeof native.saveUnifiedJsonWithForce === 'function') {
                  native.saveUnifiedJsonWithForce(upgradedJson, true);
                } else if (typeof native.saveUnifiedJson === 'function') {
                  native.saveUnifiedJson(upgradedJson);
                }
              } catch (_) {}
              writeBrowserWithBackup(upgradedJson);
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
        if (parsed.ok) {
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
        if (parsedBak.ok) {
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
      const candidateSeq = currentSeq + 1;
      const envelope = createCanonicalEnvelope(stateObj, candidateSeq);
      const json = JSON.stringify(envelope);

      let nativeOk = false;
      let browserOk = false;
      const isNative = hasNativeBridge();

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
        // Keep browser mirror synced cleanly as secondary resilience
        browserOk = writeBrowserWithBackup(json);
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
        queuedSave = { stateObj, saveOpts };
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
      currentSeq = 1;
      const envelope = createCanonicalEnvelope(freshStateObj, currentSeq);
      const json = JSON.stringify(envelope);

      // Always clear browser primary & backup keys first
      clearBrowserStorage();

      let nativeOk = true;
      const isNative = hasNativeBridge();
      if (isNative) {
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
      }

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

      const ok = isNative ? nativeOk : browserOk;
      return {
        ok,
        saveSeq: currentSeq,
        savedAt: ok ? envelope.savedAt : null,
        target: isNative ? 'android-native' : 'browser-local'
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
    SAVE_KEY,
    SAVE_BACKUP_KEY,
    TUTORIAL_STEP_IDS,
    VALID_STRUCTURE_TYPES,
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
