(function () {
  const rootGlobal = typeof window !== 'undefined' ? window : globalThis;
  const B = (rootGlobal.Barkitect = rootGlobal.Barkitect || {});

  // ---------- 1. ELIGIBLE STRUCTURE DEFINITIONS ----------
  // Approved Stage 8 eligibility: all 8 attractions + 3 staffed concessions.
  // Passive amenities (WATER_BOWL, BENCH, WASTE_STATION) are explicitly excluded.
  const ATTRACTION_TYPES = Object.freeze([
    'AGILITY_RAMP',
    'WEAVE_POLES',
    'BALL_LAUNCHER',
    'SPLASH_PAD',
    'PUPPY_SLIDE',
    'BARK_CAROUSEL',
    'SPLASH_FLUME',
    'PAW_COASTER'
  ]);

  const STAFFED_CONCESSION_TYPES = Object.freeze([
    'TREAT_STAND',
    'COFFEE_CART',
    'DOG_WASH'
  ]);

  const ELIGIBLE_STRUCTURE_TYPES = Object.freeze([
    ...ATTRACTION_TYPES,
    ...STAFFED_CONCESSION_TYPES
  ]);

  const EXCLUDED_AMENITY_TYPES = Object.freeze([
    'WATER_BOWL',
    'BENCH',
    'WASTE_STATION'
  ]);

  const ELIGIBLE_STRUCTURE_TYPE_SET = new Set(ELIGIBLE_STRUCTURE_TYPES);

  // ---------- 2. DESCRIPTIVE AGE BANDS ----------
  // Descriptive only — never used as sudden gameplay penalty thresholds.
  const AGE_BANDS = Object.freeze([
    Object.freeze({ id: 'NEW', label: 'New', minDays: 0, maxDays: 14, cls: 'green' }),
    Object.freeze({ id: 'ESTABLISHED', label: 'Established', minDays: 15, maxDays: 34, cls: 'sky' }),
    Object.freeze({ id: 'AGEING', label: 'Ageing', minDays: 35, maxDays: 59, cls: 'gold' }),
    Object.freeze({ id: 'OLD', label: 'Old', minDays: 60, maxDays: 89, cls: 'amber' }),
    Object.freeze({ id: 'VERY_OLD', label: 'Very Old', minDays: 90, maxDays: Infinity, cls: 'coral' })
  ]);

  // Refurbishment data bounds used strictly for safe persistence sanitization.
  const MIN_REFURB_DURATION_DAYS = 1;
  const MAX_REFURB_DURATION_DAYS = 5;
  const MAX_REFURB_COST = 5000;
  const MAX_REFURB_COUNT = 9999;

  // Stage 8B: Calendar wear & independent daily breakdown constants.
  const CALENDAR_WEAR_HORIZON_DAYS = 180;
  const CALENDAR_WEAR_MAX_PER_DAY = 1.80;
  const CALENDAR_WEAR_EXPONENT = 1.35;
  const CALENDAR_WEAR_CONDITION_FLOOR = 15;

  const MIN_BREAKDOWN_AGE_DAYS = 15;
  const BREAKDOWN_AGE_SPAN_DAYS = 165;
  const BREAKDOWN_SAFE_CONDITION = 75;
  const BREAKDOWN_BASE_MAX = 0.004;
  const BREAKDOWN_WEAR_MAX = 0.096;
  const BREAKDOWN_HARD_CAP = 0.10;
  const BREAKDOWN_CONDITION_CAP = 25;

  // Stage 8C: Paid refurbishment quote & duration constants.
  const REFURB_COST_BASE_RATE = 0.14;
  const REFURB_COST_AGE_RATE = 0.22;
  const REFURB_COST_AGE_HORIZON = 120;
  const REFURB_BROKEN_MULTIPLIER = 1.10;
  const MIN_REFURB_COST = 60;
  const REFURB_DURATION_TIER_STEP = 0.45;
  const REFURB_DURATION_AGE_SPAN = 2.20;
  const MIN_REFURB_DAYS = MIN_REFURB_DURATION_DAYS;
  const MAX_REFURB_DAYS = MAX_REFURB_DURATION_DAYS;
  const TIER_COST_MULTIPLIERS = Object.freeze([1.0, 2.1, 4.2, 8.5, 16.5]);

  // ---------- 3. INTERNAL HELPERS ----------
  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function round2(v) {
    return Math.round(v * 100) / 100;
  }

  function isPositiveIntDay(v) {
    return typeof v === 'number' && Number.isFinite(v) && Number.isInteger(v) && v >= 1;
  }

  function normalizeDayNumber(day, fallback) {
    const fb = isPositiveIntDay(fallback) ? fallback : 1;
    if (typeof day !== 'number' || !Number.isFinite(day)) return fb;
    const floored = Math.floor(day);
    return floored >= 1 ? floored : fb;
  }

  function resolveCatalogDef(structureOrType, catalog) {
    if (!structureOrType) return { type: '', def: null };
    if (typeof structureOrType === 'string') {
      const type = structureOrType.trim().toUpperCase();
      if (!type) return { type: '', def: null };
      const structs = catalog && isPlainObject(catalog.STRUCTURES) ? catalog.STRUCTURES : (isPlainObject(catalog) ? catalog : null);
      const def = structs && isPlainObject(structs[type]) ? structs[type] : null;
      return { type, def };
    }
    if (typeof structureOrType === 'object' && !Array.isArray(structureOrType)) {
      const type = typeof structureOrType.type === 'string' ? structureOrType.type.trim().toUpperCase() : '';
      const structs = catalog && isPlainObject(catalog.STRUCTURES) ? catalog.STRUCTURES : (isPlainObject(catalog) ? catalog : null);
      let def = type && structs && isPlainObject(structs[type]) ? structs[type] : null;
      if (!def && (typeof structureOrType.cat === 'string' || typeof structureOrType.isConcession === 'boolean')) {
        def = structureOrType;
      }
      return { type, def };
    }
    return { type: '', def: null };
  }

  // ---------- 4. ELIGIBILITY & AGE CALCULATIONS ----------
  /**
   * Determines whether a structure (or catalog type/definition) participates in
   * calendar-based ageing and refurbishment lifecycle tracking.
   * Includes all 8 attractions (`cat === 'attractions'`) and all 3 staffed
   * concessions (`isConcession === true`); excludes passive amenities.
   */
  function isEligibleStructure(structureOrType, catalog) {
    const { type, def } = resolveCatalogDef(structureOrType, catalog);
    if (def) {
      return def.cat === 'attractions' || def.isConcession === true;
    }
    if (!type) return false;
    return ELIGIBLE_STRUCTURE_TYPE_SET.has(type);
  }

  /**
   * Classifies an effective age (in in-game days) into its descriptive age band.
   * Exact boundaries:
   * - 0..14   -> New
   * - 15..34  -> Established
   * - 35..59  -> Ageing
   * - 60..89  -> Old
   * - 90+     -> Very Old
   */
  function getAgeBand(effectiveAgeDays) {
    const age = (typeof effectiveAgeDays === 'number' && Number.isFinite(effectiveAgeDays))
      ? Math.max(0, Math.floor(effectiveAgeDays))
      : 0;
    for (let i = 0; i < AGE_BANDS.length; i++) {
      const band = AGE_BANDS[i];
      if (age >= band.minDays && age <= band.maxDays) {
        return {
          id: band.id,
          label: band.label,
          minDays: band.minDays,
          maxDays: band.maxDays,
          cls: band.cls
        };
      }
    }
    const last = AGE_BANDS[AGE_BANDS.length - 1];
    return {
      id: last.id,
      label: last.label,
      minDays: last.minDays,
      maxDays: last.maxDays,
      cls: last.cls
    };
  }

  /**
   * Returns true chronological age in in-game days (`currentDay - builtDay`),
   * or `null` when the structure is ineligible or its construction date is unknown.
   */
  function getChronologicalAgeDays(structure, currentDay, catalog) {
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) return null;
    if (structure.ageUnknown === true || !isPositiveIntDay(structure.builtDay)) return null;
    const day = normalizeDayNumber(currentDay, structure.builtDay);
    return Math.max(0, day - structure.builtDay);
  }

  /**
   * Returns effective operational age in in-game days (`currentDay - effectiveAgeOriginDay`).
   * Ineligible structures and legacy structures without an origin safely return 0.
   */
  function getEffectiveAgeDays(structure, currentDay, catalog) {
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) return 0;
    const day = normalizeDayNumber(currentDay, 1);
    let origin = day;
    if (isPositiveIntDay(structure.effectiveAgeOriginDay)) {
      origin = structure.effectiveAgeOriginDay;
    } else if (structure.ageUnknown !== true && isPositiveIntDay(structure.builtDay)) {
      origin = structure.builtDay;
    }
    return Math.max(0, day - origin);
  }

  // ---------- 5. LIFECYCLE INITIALIZATION & SAFE SANITIZATION ----------
  /**
   * Validates structural and logical integrity of a persisted refurbishment record.
   * Returns a clean refurbishment object for structurally valid records (both
   * in-progress `completionDay > currentDay` and overdue `completionDay <= currentDay`),
   * or `null` for malformed, out-of-bounds, future-started, pre-construction, or
   * otherwise impossible records.
   */
  function sanitizeRefurbishmentState(raw, currentDay, opts) {
    if (!isPlainObject(raw)) return null;
    const day = normalizeDayNumber(currentDay, 1);
    const startedDay = raw.startedDay;
    const durationDays = raw.durationDays;
    const completionDay = raw.completionDay;
    const costPaid = raw.costPaid;
    const effectiveAgeAtStart = raw.effectiveAgeAtStart;

    if (!isPositiveIntDay(startedDay) || startedDay > day) return null;
    if (opts && isPositiveIntDay(opts.builtDay) && startedDay < opts.builtDay) return null;
    if (!isPositiveIntDay(durationDays) || durationDays < MIN_REFURB_DURATION_DAYS || durationDays > MAX_REFURB_DURATION_DAYS) {
      return null;
    }
    if (!isPositiveIntDay(completionDay) || completionDay !== startedDay + durationDays) return null;
    if (typeof costPaid !== 'number' || !Number.isFinite(costPaid) || costPaid < 0 || costPaid > MAX_REFURB_COST) {
      return null;
    }
    let cleanEffAge = 0;
    if (typeof effectiveAgeAtStart !== 'undefined') {
      if (typeof effectiveAgeAtStart !== 'number' || !Number.isFinite(effectiveAgeAtStart) || effectiveAgeAtStart < 0) {
        return null;
      }
      cleanEffAge = Math.min(100000, Math.floor(effectiveAgeAtStart));
    }

    return {
      startedDay,
      durationDays,
      completionDay,
      costPaid: Math.round(costPaid),
      effectiveAgeAtStart: cleanEffAge
    };
  }

  /**
   * Initializes lifecycle fields for a newly constructed eligible structure.
   * Leaves ineligible passive amenities untouched.
   */
  function initializeNewStructureLifecycle(structure, currentDay, catalog) {
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) {
      return structure;
    }
    const day = normalizeDayNumber(currentDay, 1);
    structure.builtDay = day;
    structure.ageUnknown = false;
    structure.effectiveAgeOriginDay = day;
    structure.refurbishmentCount = 0;
    structure.lastRefurbishedDay = null;
    structure.refurbishment = null;
    return structure;
  }

  /**
   * Computes clean, additive lifecycle fields for a loaded/saved eligible structure.
   * Returns `null` for ineligible passive amenities.
   *
   * Legacy compatibility guarantee:
   * - Structures lacking a trustworthy `builtDay` migrate with `builtDay: null`,
   *   `ageUnknown: true`, and `effectiveAgeOriginDay: currentDay` (zero retroactive age).
   * - Already-migrated legacy structures retain their persisted `effectiveAgeOriginDay`
   *   without inventing a historical construction date.
   */
  function extractSanitizedLifecycleFields(rawStructure, currentDay, catalog) {
    if (!isPlainObject(rawStructure) || !isEligibleStructure(rawStructure, catalog)) {
      return null;
    }
    const day = normalizeDayNumber(currentDay, 1);

    const hasTrustworthyBuiltDay = rawStructure.ageUnknown !== true &&
      isPositiveIntDay(rawStructure.builtDay) &&
      rawStructure.builtDay <= day;

    const builtDay = hasTrustworthyBuiltDay ? rawStructure.builtDay : null;
    const ageUnknown = !hasTrustworthyBuiltDay;

    let effectiveAgeOriginDay;
    if (isPositiveIntDay(rawStructure.effectiveAgeOriginDay) && rawStructure.effectiveAgeOriginDay <= day) {
      effectiveAgeOriginDay = (!ageUnknown && builtDay !== null)
        ? Math.max(builtDay, rawStructure.effectiveAgeOriginDay)
        : rawStructure.effectiveAgeOriginDay;
    } else if (!ageUnknown && builtDay !== null) {
      effectiveAgeOriginDay = builtDay;
    } else {
      effectiveAgeOriginDay = day;
    }

    const rawCount = rawStructure.refurbishmentCount;
    let refurbishmentCount = (
      typeof rawCount === 'number' &&
      Number.isFinite(rawCount) &&
      Number.isInteger(rawCount) &&
      rawCount >= 0
    )
      ? Math.min(MAX_REFURB_COUNT, rawCount)
      : 0;

    const rawLastRefurb = rawStructure.lastRefurbishedDay;
    let lastRefurbishedDay = (
      refurbishmentCount > 0 &&
      isPositiveIntDay(rawLastRefurb) &&
      rawLastRefurb <= day &&
      (builtDay === null || rawLastRefurb >= builtDay)
    )
      ? rawLastRefurb
      : null;

    const validRefurb = sanitizeRefurbishmentState(rawStructure.refurbishment, day, { builtDay });
    let refurbishment = null;
    let completedOverdueRefurbishment = false;

    if (validRefurb) {
      const overlapsRecordedHistory = lastRefurbishedDay !== null &&
        (validRefurb.startedDay < lastRefurbishedDay || validRefurb.completionDay <= lastRefurbishedDay);
      if (overlapsRecordedHistory) {
        // Impossible overlap with already-recorded refurbishment history: clear conservatively without double-counting
        refurbishment = null;
      } else if (validRefurb.completionDay > day) {
        // Valid active refurbishment scheduled to finish on a future day remains active
        refurbishment = validRefurb;
      } else {
        // Valid overdue refurbishment (completionDay <= day): finalize completion exactly once
        // Option A: preserve scheduled completionDay as effectiveAgeOriginDay so delayed recovery never grants extra age-free days
        completedOverdueRefurbishment = true;
        effectiveAgeOriginDay = validRefurb.completionDay;
        refurbishmentCount = Math.min(MAX_REFURB_COUNT, refurbishmentCount + 1);
        lastRefurbishedDay = validRefurb.completionDay;
        refurbishment = null;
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

  /**
   * Sanitizes lifecycle fields in-place on a loaded eligible structure,
   * including idempotent completion of valid overdue refurbishments.
   * Leaves ineligible passive amenities untouched.
   */
  function sanitizeStructureLifecycle(structure, currentDay, catalog) {
    const fields = extractSanitizedLifecycleFields(structure, currentDay, catalog);
    if (!fields) return structure;
    structure.builtDay = fields.builtDay;
    structure.ageUnknown = fields.ageUnknown;
    structure.effectiveAgeOriginDay = fields.effectiveAgeOriginDay;
    structure.refurbishmentCount = fields.refurbishmentCount;
    structure.lastRefurbishedDay = fields.lastRefurbishedDay;
    structure.refurbishment = fields.refurbishment;
    if (fields.completedOverdueRefurbishment) {
      structure.condition = 100;
      structure.isBroken = false;
    }
    return structure;
  }

  /**
   * Returns true if an eligible structure holds a valid active refurbishment
   * record whose scheduled completion day is still in the future.
   */
  function isActivelyRefurbishing(structure, currentDay, catalog) {
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) return false;
    const day = normalizeDayNumber(currentDay, 1);
    const knownBuiltDay = isPositiveIntDay(structure.builtDay) && structure.ageUnknown !== true ? structure.builtDay : null;
    const validRefurb = sanitizeRefurbishmentState(structure.refurbishment, day, { builtDay: knownBuiltDay });
    return validRefurb !== null && validRefurb.completionDay > day;
  }

  // ---------- 6. STAGE 8B: DAILY CALENDAR WEAR & RELIABILITY ----------
  /**
   * Computes daily potential calendar wear for a given effective age (in days),
   * rounded to two decimal places.
   */
  function computeDailyCalendarWear(effectiveAgeDays) {
    if (typeof effectiveAgeDays !== 'number' || !Number.isFinite(effectiveAgeDays) || effectiveAgeDays <= 0) {
      return 0;
    }
    const ageRatio = Math.min(effectiveAgeDays / CALENDAR_WEAR_HORIZON_DAYS, 1);
    return round2(CALENDAR_WEAR_MAX_PER_DAY * Math.pow(ageRatio, CALENDAR_WEAR_EXPONENT));
  }

  /**
   * Evaluates one day's calendar wear against a starting condition, honoring
   * the 15% floor and exact two-decimal rounding at each step.
   */
  function computeCalendarWearStep(condition, effectiveAgeDays) {
    const startCondition = (typeof condition === 'number' && Number.isFinite(condition)) ? condition : 100;
    const potentialWear = computeDailyCalendarWear(effectiveAgeDays);
    const appliedWear = startCondition > CALENDAR_WEAR_CONDITION_FLOOR
      ? round2(Math.min(potentialWear, startCondition - CALENDAR_WEAR_CONDITION_FLOOR))
      : 0;
    const preventedByFloor = round2(potentialWear - appliedWear);
    const nextCondition = round2(startCondition - appliedWear);
    return {
      potentialWear,
      appliedWear,
      preventedByFloor,
      nextCondition
    };
  }

  /**
   * Computes the independent daily breakdown probability (bounded in [0, 0.10])
   * from effective age and post-calendar-wear condition.
   */
  function computeDailyBreakdownProbability(effectiveAgeDays, conditionAfterCalendarWear, opts) {
    if (opts && (opts.isBroken || opts.isRefurbishing)) return 0;
    if (typeof effectiveAgeDays !== 'number' || !Number.isFinite(effectiveAgeDays) || effectiveAgeDays < MIN_BREAKDOWN_AGE_DAYS) {
      return 0;
    }
    const cond = (typeof conditionAfterCalendarWear === 'number' && Number.isFinite(conditionAfterCalendarWear))
      ? conditionAfterCalendarWear
      : 100;
    const ageNorm = clamp((effectiveAgeDays - MIN_BREAKDOWN_AGE_DAYS) / BREAKDOWN_AGE_SPAN_DAYS, 0, 1);
    const condDeficit = clamp((BREAKDOWN_SAFE_CONDITION - cond) / BREAKDOWN_SAFE_CONDITION, 0, 1);
    return clamp(
      BREAKDOWN_BASE_MAX * ageNorm +
      BREAKDOWN_WEAR_MAX * Math.pow(ageNorm, 1.25) * Math.pow(condDeficit, 1.2),
      0,
      BREAKDOWN_HARD_CAP
    );
  }

  /**
   * Processes a single eligible structure for one in-game day rollover:
   * 1. Skips ineligible, actively refurbishing, or already-broken structures.
   * 2. Computes effective age for `currentDay` and applies daily calendar wear (15% floor).
   * 3. Computes independent breakdown probability on post-wear condition and rolls at most
   *    once using the local injectable `opts.rng` (defaulting to `Math.random`).
   * 4. On breakdown, marks `isBroken = true`, caps `condition` at 25 without raising lower
   *    values, and invokes `opts.onBreakdown(structure, result)` for queue release.
   */
  function processDailyStructureLifecycle(structure, currentDay, opts) {
    const options = isPlainObject(opts) ? opts : {};
    const catalog = options.catalog;
    const rngFn = typeof options.rng === 'function' ? options.rng : Math.random;
    const conditionBefore = (isPlainObject(structure) && typeof structure.condition === 'number' && Number.isFinite(structure.condition))
      ? structure.condition
      : 100;

    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) {
      return {
        structureId: isPlainObject(structure) ? structure.id : null,
        eligible: false,
        skipped: true,
        skipReason: 'ineligible',
        effectiveAgeDays: 0,
        potentialCalendarWear: 0,
        appliedCalendarWear: 0,
        preventedByFloor: 0,
        conditionBefore,
        conditionAfter: conditionBefore,
        breakdownProbability: 0,
        breakdownRolled: false,
        breakdownRoll: null,
        brokeDown: false
      };
    }

    const day = normalizeDayNumber(currentDay, 1);

    // Stage 8C: Check and finalize any due refurbishment before wear/breakdown processing.
    const completion = completeRefurbishmentIfDue(structure, day, {
      catalog,
      onRefurbishmentComplete: options.onRefurbishmentComplete
    });
    const effectiveAgeDays = getEffectiveAgeDays(structure, day, catalog);

    if (completion.completed) {
      return {
        structureId: structure.id || null,
        eligible: true,
        skipped: true,
        skipReason: 'refurbishment_completed',
        refurbishmentCompleted: true,
        completion,
        effectiveAgeDays,
        potentialCalendarWear: 0,
        appliedCalendarWear: 0,
        preventedByFloor: 0,
        conditionBefore,
        conditionAfter: structure.condition,
        breakdownProbability: 0,
        breakdownRolled: false,
        breakdownRoll: null,
        brokeDown: false
      };
    }

    if (isActivelyRefurbishing(structure, day, catalog)) {
      return {
        structureId: structure.id || null,
        eligible: true,
        skipped: true,
        skipReason: 'refurbishing',
        effectiveAgeDays,
        potentialCalendarWear: 0,
        appliedCalendarWear: 0,
        preventedByFloor: 0,
        conditionBefore,
        conditionAfter: conditionBefore,
        breakdownProbability: 0,
        breakdownRolled: false,
        breakdownRoll: null,
        brokeDown: false
      };
    }

    if (structure.isBroken) {
      return {
        structureId: structure.id || null,
        eligible: true,
        skipped: true,
        skipReason: 'broken',
        effectiveAgeDays,
        potentialCalendarWear: 0,
        appliedCalendarWear: 0,
        preventedByFloor: 0,
        conditionBefore,
        conditionAfter: conditionBefore,
        breakdownProbability: 0,
        breakdownRolled: false,
        breakdownRoll: null,
        brokeDown: false
      };
    }

    const wear = computeCalendarWearStep(conditionBefore, effectiveAgeDays);
    structure.condition = wear.nextCondition;

    const breakdownProbability = computeDailyBreakdownProbability(
      effectiveAgeDays,
      wear.nextCondition,
      { isBroken: false, isRefurbishing: false }
    );

    let breakdownRolled = false;
    let breakdownRoll = null;
    let brokeDown = false;
    if (effectiveAgeDays >= MIN_BREAKDOWN_AGE_DAYS) {
      breakdownRolled = true;
      breakdownRoll = rngFn();
      if (typeof breakdownRoll === 'number' && Number.isFinite(breakdownRoll) && breakdownRoll < breakdownProbability) {
        brokeDown = true;
        structure.isBroken = true;
        structure.condition = Math.min(structure.condition, BREAKDOWN_CONDITION_CAP);
      }
    }

    const result = {
      structureId: structure.id || null,
      eligible: true,
      skipped: false,
      skipReason: null,
      effectiveAgeDays,
      potentialCalendarWear: wear.potentialWear,
      appliedCalendarWear: wear.appliedWear,
      preventedByFloor: wear.preventedByFloor,
      conditionBefore,
      conditionAfter: structure.condition,
      breakdownProbability,
      breakdownRolled,
      breakdownRoll,
      brokeDown
    };

    if (brokeDown && typeof options.onBreakdown === 'function') {
      options.onBreakdown(structure, result);
    }

    return result;
  }

  /**
   * Processes daily lifecycle updates across all structures in a park once per day rollover.
   */
  function processDailyParkLifecycle(park, currentDay, opts) {
    const structures = (park && Array.isArray(park.structures)) ? park.structures : [];
    const results = [];
    const brokenIds = [];
    let potentialCalendarWear = 0;
    let appliedCalendarWear = 0;
    let preventedByFloor = 0;
    let processedCount = 0;
    let completedRefurbishmentCount = 0;

    for (let i = 0; i < structures.length; i++) {
      const res = processDailyStructureLifecycle(structures[i], currentDay, opts);
      results.push(res);
      if (res.refurbishmentCompleted) {
        completedRefurbishmentCount += 1;
      }
      if (res.eligible && !res.skipped) {
        processedCount += 1;
        potentialCalendarWear = round2(potentialCalendarWear + res.potentialCalendarWear);
        appliedCalendarWear = round2(appliedCalendarWear + res.appliedCalendarWear);
        preventedByFloor = round2(preventedByFloor + res.preventedByFloor);
      }
      if (res.brokeDown && res.structureId) {
        brokenIds.push(res.structureId);
      }
    }

    return {
      processedCount,
      completedRefurbishmentCount,
      potentialCalendarWear,
      appliedCalendarWear,
      preventedByFloor,
      brokenIds,
      results
    };
  }

  // ---------- 7. STAGE 8C: PAID REFURBISHMENT QUOTE, PROGRESS & COMPLETION ----------
  /**
   * Pure, side-effect-free refurbishment quote calculation.
   * Reuses structureTierCost(type, tier) via `opts.tierCostFn` (with exact catalog fallback)
   * and Stage 8A effective age. Returns `null` for ineligible structures (including passive amenities).
   */
  function computeRefurbishmentQuote(structure, currentDay, opts) {
    const options = isPlainObject(opts) ? opts : {};
    const catalog = options.catalog || (isPlainObject(options.STRUCTURES) ? options : null);
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) {
      return null;
    }
    const { type, def } = resolveCatalogDef(structure, catalog);
    const resolvedType = type || (typeof structure.type === 'string' ? structure.type.trim().toUpperCase() : '');
    if (!resolvedType) return null;

    const rawTier = Number(structure.tier);
    const tier = Number.isFinite(rawTier) ? clamp(Math.floor(rawTier), 1, 5) : 1;

    let tierBasis = null;
    if (typeof options.tierCostFn === 'function') {
      const computed = options.tierCostFn(resolvedType, tier);
      if (typeof computed === 'number' && Number.isFinite(computed) && computed > 0) {
        tierBasis = computed;
      }
    }
    if (tierBasis === null && def && typeof def.cost === 'number' && Number.isFinite(def.cost) && def.cost > 0) {
      tierBasis = Math.floor(def.cost * TIER_COST_MULTIPLIERS[tier - 1]);
    }
    if (tierBasis === null) return null;

    const day = normalizeDayNumber(currentDay, 1);
    const effectiveAgeDays = getEffectiveAgeDays(structure, day, catalog);
    const ageFactor = clamp(effectiveAgeDays / REFURB_COST_AGE_HORIZON, 0, 1);
    const isBroken = Boolean(structure.isBroken);
    const brokenMultiplier = isBroken ? REFURB_BROKEN_MULTIPLIER : 1.0;

    const rawCost = tierBasis * (REFURB_COST_BASE_RATE + REFURB_COST_AGE_RATE * ageFactor) * brokenMultiplier;
    const cost = clamp(Math.round(rawCost / 5) * 5, MIN_REFURB_COST, MAX_REFURB_COST);

    const rawDuration = 1 + (tier - 1) * REFURB_DURATION_TIER_STEP + ageFactor * REFURB_DURATION_AGE_SPAN;
    const durationDays = clamp(Math.round(rawDuration), MIN_REFURB_DAYS, MAX_REFURB_DAYS);
    const completionDay = day + durationDays;

    return {
      structureId: structure.id || null,
      type: resolvedType,
      tier,
      tierBasis,
      startedDay: day,
      effectiveAgeDays,
      ageFactor,
      isBroken,
      brokenMultiplier,
      cost,
      durationDays,
      completionDay
    };
  }

  /**
   * Pure read-only progress snapshot for an actively refurbishing eligible structure.
   * Returns `null` when the structure is not actively refurbishing.
   */
  function getRefurbishmentProgress(structure, currentDay, catalog) {
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) return null;
    const day = normalizeDayNumber(currentDay, 1);
    const knownBuiltDay = isPositiveIntDay(structure.builtDay) && structure.ageUnknown !== true ? structure.builtDay : null;
    const validRefurb = sanitizeRefurbishmentState(structure.refurbishment, day, { builtDay: knownBuiltDay });
    if (!validRefurb || validRefurb.completionDay <= day) return null;
    return {
      active: true,
      startedDay: validRefurb.startedDay,
      durationDays: validRefurb.durationDays,
      completionDay: validRefurb.completionDay,
      daysElapsed: Math.max(0, day - validRefurb.startedDay),
      daysRemaining: Math.max(0, validRefurb.completionDay - day),
      costPaid: validRefurb.costPaid,
      effectiveAgeAtStart: validRefurb.effectiveAgeAtStart
    };
  }

  /**
   * Pure builder for a validated refurbishment record ready to attach on start.
   * Does not mutate the structure.
   */
  function createRefurbishmentRecord(structure, currentDay, opts) {
    const options = isPlainObject(opts) ? opts : {};
    const catalog = options.catalog || (isPlainObject(options.STRUCTURES) ? options : null);
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) {
      return { ok: false, reason: 'ineligible', quote: null, record: null };
    }
    const day = normalizeDayNumber(currentDay, 1);
    if (isActivelyRefurbishing(structure, day, catalog)) {
      return { ok: false, reason: 'already_refurbishing', quote: null, record: null };
    }
    const quote = computeRefurbishmentQuote(structure, day, options);
    if (!quote) {
      return { ok: false, reason: 'invalid_quote', quote: null, record: null };
    }
    const knownBuiltDay = isPositiveIntDay(structure.builtDay) && structure.ageUnknown !== true ? structure.builtDay : null;
    const rawRecord = {
      startedDay: quote.startedDay,
      durationDays: quote.durationDays,
      completionDay: quote.completionDay,
      costPaid: quote.cost,
      effectiveAgeAtStart: quote.effectiveAgeDays
    };
    const record = sanitizeRefurbishmentState(rawRecord, day, { builtDay: knownBuiltDay });
    if (!record || record.completionDay <= day) {
      return { ok: false, reason: 'invalid_lifecycle_state', quote, record: null };
    }
    return { ok: true, reason: 'ok', quote, record };
  }

  /**
   * Idempotently finalizes a due refurbishment (`currentDay >= completionDay`) on a structure.
   * Uses only the approved structure fields (no extra persisted completion-ID lists):
   * - Restores condition to 100 and clears isBroken
   * - Sets effectiveAgeOriginDay to the scheduled completionDay (never a later recovery day)
   * - Preserves builtDay, ageUnknown, totalUses, totalRevenue
   * - Increments refurbishmentCount exactly once and records lastRefurbishedDay = completionDay
   * - Clears structure.refurbishment = null
   */
  function completeRefurbishmentIfDue(structure, currentDay, opts) {
    const options = isPlainObject(opts) ? opts : {};
    const catalog = options.catalog || (isPlainObject(options.STRUCTURES) ? options : null);
    if (!isPlainObject(structure) || !isEligibleStructure(structure, catalog)) {
      return { completed: false, reason: 'ineligible' };
    }
    if (!structure.refurbishment) {
      return { completed: false, reason: 'none' };
    }
    const day = normalizeDayNumber(currentDay, 1);
    const knownBuiltDay = isPositiveIntDay(structure.builtDay) && structure.ageUnknown !== true ? structure.builtDay : null;
    const validRefurb = sanitizeRefurbishmentState(structure.refurbishment, day, { builtDay: knownBuiltDay });
    if (!validRefurb) {
      // Conservative cleanup of corrupt/invalid record without completing refurbishment
      structure.refurbishment = null;
      return { completed: false, reason: 'invalid_cleared' };
    }

    const prevLastRefurb = isPositiveIntDay(structure.lastRefurbishedDay) ? structure.lastRefurbishedDay : null;
    const overlapsRecordedHistory = prevLastRefurb !== null &&
      (validRefurb.startedDay < prevLastRefurb || validRefurb.completionDay <= prevLastRefurb);
    if (overlapsRecordedHistory) {
      structure.refurbishment = null;
      return { completed: false, reason: 'history_overlap_cleared' };
    }

    if (validRefurb.completionDay > day) {
      return {
        completed: false,
        reason: 'in_progress',
        daysRemaining: validRefurb.completionDay - day
      };
    }

    const prevCount = (
      typeof structure.refurbishmentCount === 'number' &&
      Number.isFinite(structure.refurbishmentCount) &&
      Number.isInteger(structure.refurbishmentCount) &&
      structure.refurbishmentCount >= 0
    )
      ? structure.refurbishmentCount
      : 0;

    structure.condition = 100;
    structure.isBroken = false;
    structure.effectiveAgeOriginDay = validRefurb.completionDay;
    structure.refurbishmentCount = Math.min(MAX_REFURB_COUNT, prevCount + 1);
    structure.lastRefurbishedDay = validRefurb.completionDay;
    structure.refurbishment = null;

    const result = {
      completed: true,
      structureId: structure.id || null,
      startedDay: validRefurb.startedDay,
      durationDays: validRefurb.durationDays,
      completionDay: validRefurb.completionDay,
      completedOnDay: day,
      costPaid: validRefurb.costPaid,
      refurbishmentCount: structure.refurbishmentCount,
      effectiveAgeOriginDay: structure.effectiveAgeOriginDay,
      lastRefurbishedDay: structure.lastRefurbishedDay
    };

    if (typeof options.onRefurbishmentComplete === 'function') {
      options.onRefurbishmentComplete(structure, result);
    }

    return result;
  }

  /**
   * Pure read-only lifecycle snapshot for an eligible (or ineligible) structure.
   */
  function getLifecycleSummary(structure, currentDay, catalog) {
    const eligible = isEligibleStructure(structure, catalog);
    if (!eligible || !isPlainObject(structure)) {
      return {
        eligible: false,
        chronologicalAgeDays: null,
        effectiveAgeDays: 0,
        ageUnknown: false,
        builtDay: null,
        effectiveAgeOriginDay: null,
        ageBand: null,
        refurbishmentCount: 0,
        lastRefurbishedDay: null,
        hasActiveRefurbishment: false
      };
    }
    const day = normalizeDayNumber(currentDay, 1);
    const effectiveAgeDays = getEffectiveAgeDays(structure, day, catalog);
    const chronologicalAgeDays = getChronologicalAgeDays(structure, day, catalog);
    const ageBand = getAgeBand(effectiveAgeDays);
    const knownBuiltDay = isPositiveIntDay(structure.builtDay) && structure.ageUnknown !== true ? structure.builtDay : null;
    const validRefurb = sanitizeRefurbishmentState(structure.refurbishment, day, { builtDay: knownBuiltDay });
    return {
      eligible: true,
      chronologicalAgeDays,
      effectiveAgeDays,
      ageUnknown: structure.ageUnknown === true || !isPositiveIntDay(structure.builtDay),
      builtDay: knownBuiltDay,
      effectiveAgeOriginDay: isPositiveIntDay(structure.effectiveAgeOriginDay) ? structure.effectiveAgeOriginDay : day,
      ageBand,
      refurbishmentCount: (typeof structure.refurbishmentCount === 'number' && Number.isFinite(structure.refurbishmentCount) && structure.refurbishmentCount > 0)
        ? Math.floor(structure.refurbishmentCount)
        : 0,
      lastRefurbishedDay: isPositiveIntDay(structure.lastRefurbishedDay) ? structure.lastRefurbishedDay : null,
      hasActiveRefurbishment: validRefurb !== null && validRefurb.completionDay > day
    };
  }

  B.AttractionLifecycle = {
    ATTRACTION_TYPES,
    STAFFED_CONCESSION_TYPES,
    ELIGIBLE_STRUCTURE_TYPES,
    EXCLUDED_AMENITY_TYPES,
    AGE_BANDS,
    MIN_REFURB_DURATION_DAYS,
    MAX_REFURB_DURATION_DAYS,
    MIN_REFURB_DAYS,
    MAX_REFURB_DAYS,
    MIN_REFURB_COST,
    MAX_REFURB_COST,
    REFURB_COST_BASE_RATE,
    REFURB_COST_AGE_RATE,
    REFURB_COST_AGE_HORIZON,
    REFURB_BROKEN_MULTIPLIER,
    REFURB_DURATION_TIER_STEP,
    REFURB_DURATION_AGE_SPAN,
    CALENDAR_WEAR_HORIZON_DAYS,
    CALENDAR_WEAR_MAX_PER_DAY,
    CALENDAR_WEAR_EXPONENT,
    CALENDAR_WEAR_CONDITION_FLOOR,
    MIN_BREAKDOWN_AGE_DAYS,
    BREAKDOWN_AGE_SPAN_DAYS,
    BREAKDOWN_SAFE_CONDITION,
    BREAKDOWN_BASE_MAX,
    BREAKDOWN_WEAR_MAX,
    BREAKDOWN_HARD_CAP,
    BREAKDOWN_CONDITION_CAP,
    isEligibleStructure,
    getAgeBand,
    getChronologicalAgeDays,
    getEffectiveAgeDays,
    sanitizeRefurbishmentState,
    initializeNewStructureLifecycle,
    extractSanitizedLifecycleFields,
    sanitizeStructureLifecycle,
    isActivelyRefurbishing,
    computeDailyCalendarWear,
    computeCalendarWearStep,
    computeDailyBreakdownProbability,
    processDailyStructureLifecycle,
    processDailyParkLifecycle,
    computeRefurbishmentQuote,
    getRefurbishmentProgress,
    createRefurbishmentRecord,
    completeRefurbishmentIfDue,
    getLifecycleSummary
  };
})();
