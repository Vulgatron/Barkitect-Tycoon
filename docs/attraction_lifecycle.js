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
  const MAX_REFURB_COST = 50000;
  const MAX_REFURB_COUNT = 9999;

  // ---------- 3. INTERNAL HELPERS ----------
  function isPlainObject(v) {
    return !!v && typeof v === 'object' && !Array.isArray(v);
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
        completedOverdueRefurbishment = true;
        effectiveAgeOriginDay = day;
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
    isEligibleStructure,
    getAgeBand,
    getChronologicalAgeDays,
    getEffectiveAgeDays,
    sanitizeRefurbishmentState,
    initializeNewStructureLifecycle,
    extractSanitizedLifecycleFields,
    sanitizeStructureLifecycle,
    getLifecycleSummary
  };
})();
