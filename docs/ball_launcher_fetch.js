(function () {
  const rootGlobal = typeof window !== 'undefined' ? window : globalThis;
  const B = (rootGlobal.Barkitect = rootGlobal.Barkitect || {});

  // Authoritative Ball Launcher Fetch configuration
  const CONFIG = {
    // Existing baseline horizontal launch distance (tiles) from original BALL_LAUNCHER throw
    BASE_LAUNCH_DISTANCE: 1.65,
    // Randomized horizontal launch distance multiplier range: strictly 2.0x to 3.5x
    MIN_DISTANCE_MULTIPLIER: 2.0,
    MAX_DISTANCE_MULTIPLIER: 3.5,
    // Configurable airborne catch probability target (~30%, aggregate target 25%–35%)
    AIRBORNE_CATCH_CHANCE: 0.30,
    // Independent vertical flight height bounds (tiles above ground) — decoupled from horizontal distance
    MIN_ARC_APEX: 1.35,
    MAX_ARC_APEX: 1.85,
    // Cannon muzzle geometry (matches 3D cannon barrel tip height & radial offset)
    MUZZLE_HEIGHT: 0.74,
    MUZZLE_OFFSET: 0.34,
    // Ball resting height above ground so it never clips below Z=0
    BALL_GROUND_RADIUS: 0.085,
    // Flight pacing (tiles/sec horizontal reference, clamped to readable ballistic hang time)
    FLIGHT_REF_SPEED: 2.25,
    MIN_FLIGHT_DURATION: 1.45,
    MAX_FLIGHT_DURATION: 2.65,
    // Ground settle micro-bounce duration after landing
    BOUNCE_DURATION: 0.42,
    // Launcher cooldown between throws (prevents rapid firing)
    LAUNCHER_COOLDOWN: 0.55,
    // Dog wait duration before launcher activates
    PRE_LAUNCH_WAIT: 0.42,
    // Interception & pickup thresholds (world tiles)
    INTERCEPT_RADIUS: 0.72,
    INTERCEPT_MIN_PROGRESS: 0.72,
    INTERCEPT_MAX_BALL_Z: 0.78,
    GROUND_COLLECT_RADIUS: 0.44,
    RETURN_DELIVER_RADIUS: 0.62,
    // Dog sprint / return base speeds (tiles/sec)
    INTERCEPT_BASE_SPEED: 3.35,
    CHASE_BASE_SPEED: 2.95,
    RETURN_BASE_SPEED: 2.25,
    // Celebration / collection reaction durations (seconds)
    CATCH_CELEBRATE_DURATION: 0.68,
    GROUND_COLLECT_DURATION: 0.44,
    // Safety timeout per movement phase so no dog can ever stay stuck
    MAX_PHASE_DURATION: 11.0,
    // Trail sampling for glowing flight arc
    TRAIL_SAMPLE_INTERVAL: 0.045,
    TRAIL_MAX_POINTS: 14,
    TRAIL_MAX_AGE: 0.62,
    // Energy threshold for enjoying a 2nd launch in one visit (1 to 2 launches per visit)
    SECOND_LAUNCH_ENERGY_THRESHOLD: 52
  };

  // Explicit per-dog fetch state machine phases
  const FETCH_PHASES = Object.freeze({
    WAITING_NEAR_LAUNCHER: 'WAITING_NEAR_LAUNCHER',
    REACTING_TO_LAUNCH: 'REACTING_TO_LAUNCH',
    INTERCEPTING_AIRBORNE: 'INTERCEPTING_AIRBORNE',
    CHASING_GROUND_BALL: 'CHASING_GROUND_BALL',
    CATCH_CELEBRATION: 'CATCH_CELEBRATION',
    COLLECTING_BALL: 'COLLECTING_BALL',
    RETURNING_BALL: 'RETURNING_BALL',
    FETCH_COMPLETE: 'FETCH_COMPLETE'
  });

  // Explicit ball lifecycle states
  const BALL_STATES = Object.freeze({
    IN_FLIGHT: 'IN_FLIGHT',
    LANDED: 'LANDED',
    CAUGHT_AIRBORNE: 'CAUGHT_AIRBORNE',
    CARRIED: 'CARRIED',
    RETURNED: 'RETURNED'
  });

  // Balanced breed-to-temperament mapping (4 equal groups of 3 breeds, zero-sum catchMod so aggregate mean stays ~30%)
  const TEMPERAMENT_PROFILES = Object.freeze({
    ATHLETIC: {
      id: 'ATHLETIC',
      label: 'Athletic Sprinter',
      reactionDelay: 0.16,
      chaseSpeedMult: 1.18,
      turnRate: 13.0,
      hopScale: 1.22,
      catchMod: 0.03
    },
    EAGER: {
      id: 'EAGER',
      label: 'Eager Retriever',
      reactionDelay: 0.22,
      chaseSpeedMult: 1.08,
      turnRate: 11.5,
      hopScale: 1.12,
      catchMod: 0.01
    },
    PLAYFUL: {
      id: 'PLAYFUL',
      label: 'Playful Explorer',
      reactionDelay: 0.27,
      chaseSpeedMult: 1.00,
      turnRate: 10.5,
      hopScale: 1.04,
      catchMod: -0.01
    },
    CHILL: {
      id: 'CHILL',
      label: 'Relaxed Stroller',
      reactionDelay: 0.34,
      chaseSpeedMult: 0.92,
      turnRate: 9.0,
      hopScale: 0.88,
      catchMod: -0.03
    }
  });

  const BREED_TEMPERAMENT = Object.freeze({
    'Border Collie': 'ATHLETIC',
    'Australian Shepherd': 'ATHLETIC',
    'Siberian Husky': 'ATHLETIC',
    'Golden Retriever': 'EAGER',
    'Labrador': 'EAGER',
    'Beagle': 'EAGER',
    'Pembroke Corgi': 'PLAYFUL',
    'Shiba Inu': 'PLAYFUL',
    'Pomeranian': 'PLAYFUL',
    'French Bulldog': 'CHILL',
    'Mini Dachshund': 'CHILL',
    'Bernese Mountain': 'CHILL'
  });

  let ballSeq = 1;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerpAngle(current, target, t) {
    if (typeof current !== 'number' || !Number.isFinite(current)) return target;
    let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return current + diff * clamp(t, 0, 1);
  }

  function tileKey(x, y) {
    return `${x},${y}`;
  }

  // Matches render3d.js rotateLocalOffset(1, 0, rot) so barrel fires cleanly perpendicular to the S waiting strip
  function launcherBarrelDir(rotation) {
    const r = ((Math.round(rotation || 0) % 4) + 4) % 4;
    if (r === 1) return [0, 1];
    if (r === 2) return [-1, 0];
    if (r === 3) return [0, -1];
    return [1, 0];
  }

  function getDogTemperament(visitor) {
    if (visitor && visitor.dogTemperament && TEMPERAMENT_PROFILES[visitor.dogTemperament]) {
      return TEMPERAMENT_PROFILES[visitor.dogTemperament];
    }
    const breed = visitor && visitor.breed ? String(visitor.breed) : '';
    const key = BREED_TEMPERAMENT[breed] || 'EAGER';
    return TEMPERAMENT_PROFILES[key];
  }

  function getLauncherEquipCenter(launcher, catalog) {
    const ParkNav = B.ParkNav;
    if (ParkNav && typeof ParkNav.getWaitingAreaLayout === 'function') {
      const layout = ParkNav.getWaitingAreaLayout(launcher, catalog);
      if (layout && layout.equipBox) {
        return {
          cx: layout.equipBox.x + layout.equipBox.w * 0.5,
          cy: layout.equipBox.y + layout.equipBox.h * 0.5,
          layout
        };
      }
    }
    return {
      cx: launcher.x + 0.5,
      cy: launcher.y + 0.5,
      layout: null
    };
  }

  function ensureParkFetchRuntime(park) {
    if (!park) return null;
    if (!Array.isArray(park.activeFetchBalls)) park.activeFetchBalls = [];
    if (!park._ballLauncherStates || typeof park._ballLauncherStates !== 'object') {
      park._ballLauncherStates = {};
    }
    if (!park._fetchMetrics || typeof park._fetchMetrics !== 'object') {
      park._fetchMetrics = {
        launches: 0,
        completed: 0,
        airborneCatches: 0,
        groundChases: 0,
        airborneFallbacks: 0
      };
    }
    return park._ballLauncherStates;
  }

  function getOrCreateLauncherState(park, launcher) {
    const map = ensureParkFetchRuntime(park);
    if (!map[launcher.id]) {
      const [dx, dy] = launcherBarrelDir(launcher.rotation);
      map[launcher.id] = {
        launcherId: launcher.id,
        activeDogId: null,
        activeBallId: null,
        cooldownTimer: 0,
        aimYaw: Math.atan2(dy, dx),
        muzzleFlashTimer: 0
      };
    }
    return map[launcher.id];
  }

  function getLauncherState(park, launcherId) {
    if (!park || !park._ballLauncherStates) return null;
    return park._ballLauncherStates[launcherId] || null;
  }

  // Pick a clean walkable staging tile beside the launcher where the dog waits and returns
  function pickReadyTile(park, launcher, navCache, catalog, fallbackTile) {
    const ParkNav = B.ParkNav;
    const { cx, cy, layout } = getLauncherEquipCenter(launcher, catalog);
    const [bx, by] = launcherBarrelDir(launcher.rotation);

    // Prefer an open walkable tile right in front of the muzzle (clear of waiting guests) if reachable
    const frontTx = Math.floor(cx + bx);
    const frontTy = Math.floor(cy + by);
    if (
      navCache &&
      navCache.isWalkable(frontTx, frontTy) &&
      navCache.reachable &&
      navCache.reachable.has(tileKey(frontTx, frontTy))
    ) {
      const eqTx = Math.floor(cx);
      const eqTy = Math.floor(cy);
      const ek = navCache.edgeBetween ? navCache.edgeBetween(eqTx, eqTy, frontTx, frontTy) : null;
      if (!ek || !navCache.blockedEdges.has(ek)) {
        return { x: frontTx, y: frontTy, fx: frontTx + 0.5, fy: frontTy + 0.5 };
      }
    }

    // Otherwise use the launcher's reachable exit/waiting tile
    if (layout) {
      const candidates = [];
      if (layout.exitTile) candidates.push(layout.exitTile);
      if (Array.isArray(layout.waitTiles)) {
        for (const wt of layout.waitTiles) candidates.push(wt);
      }
      for (const t of candidates) {
        if (navCache && navCache.isWalkable(t.x, t.y) && navCache.reachable.has(tileKey(t.x, t.y))) {
          return { x: t.x, y: t.y, fx: t.x + 0.5, fy: t.y + 0.5 };
        }
      }
    }

    // Fallback to nearest reachable tile from fallbackTile or equipment center
    if (fallbackTile && navCache && navCache.isWalkable(fallbackTile.x, fallbackTile.y)) {
      return { x: fallbackTile.x, y: fallbackTile.y, fx: fallbackTile.x + 0.5, fy: fallbackTile.y + 0.5 };
    }
    if (ParkNav && navCache && typeof ParkNav.findNearestReachable === 'function') {
      const near = ParkNav.findNearestReachable(navCache, cx, cy);
      if (near) return { x: near.x, y: near.y, fx: near.x + 0.5, fy: near.y + 0.5 };
    }
    return { x: Math.floor(cx), y: Math.floor(cy + 1), fx: Math.floor(cx) + 0.5, fy: Math.floor(cy + 1) + 0.5 };
  }

  // Independent ballistic trajectory height function (decoupled from horizontal launch distance)
  function evaluateBallArcPosition(ball, progress) {
    const u = clamp(progress, 0, 1);
    const x = ball.startX + (ball.targetX - ball.startX) * u;
    const y = ball.startY + (ball.targetY - ball.startY) * u;
    const zBase = ball.startZ * (1 - u) + ball.targetZ * u;
    const hArc = Math.max(0.45, ball.peakHeight - Math.max(ball.startZ, ball.targetZ) * 0.65);
    const z = Math.max(ball.targetZ, zBase + 4 * hArc * u * (1 - u));
    return { x, y, z };
  }

  /**
   * Forward-facing cone targeting with smart angular deflection & reachability validation.
   * Ensures every ball lands inside owned, walkable, dog-reachable park space (respecting fences,
   * buildings, other attractions, waiting strips, and park boundaries).
   */
  function selectValidLandingPoint(park, launcher, navCache, catalog, dogStartTile, rng) {
    const rand = typeof rng === 'function' ? rng : Math.random;
    const ParkNav = B.ParkNav;
    const { cx, cy, layout } = getLauncherEquipCenter(launcher, catalog);
    const [baseDx, baseDy] = launcherBarrelDir(launcher.rotation);
    const baseAngle = Math.atan2(baseDy, baseDx);

    const minDist = CONFIG.BASE_LAUNCH_DISTANCE * CONFIG.MIN_DISTANCE_MULTIPLIER;
    const maxDist = CONFIG.BASE_LAUNCH_DISTANCE * CONFIG.MAX_DISTANCE_MULTIPLIER;
    const rolledMult = CONFIG.MIN_DISTANCE_MULTIPLIER +
      rand() * (CONFIG.MAX_DISTANCE_MULTIPLIER - CONFIG.MIN_DISTANCE_MULTIPLIER);
    const idealDist = CONFIG.BASE_LAUNCH_DISTANCE * rolledMult;

    const ent = park.entranceTile || { x: 17, y: 23 };
    const ownTileKeys = new Set();
    if (layout) {
      for (const t of layout.waitTiles || []) ownTileKeys.add(tileKey(t.x, t.y));
      for (let dx = 0; dx < layout.equipBox.w; dx++) {
        for (let dy = 0; dy < layout.equipBox.h; dy++) {
          ownTileKeys.add(tileKey(layout.equipBox.x + dx, layout.equipBox.y + dy));
        }
      }
    } else {
      ownTileKeys.add(tileKey(launcher.x, launcher.y));
    }

    const startTx = dogStartTile ? dogStartTile.x : Math.floor(cx);
    const startTy = dogStartTile ? dogStartTile.y : Math.floor(cy);
    const pathMemo = new Map();

    const checkTileCandidate = (tx, ty, allowWaitingArea) => {
      const tk = tileKey(tx, ty);
      if (!navCache || !navCache.owned.has(tk)) return null;
      if (!navCache.isWalkable(tx, ty)) return null;
      if (ownTileKeys.has(tk)) return null;
      const hitsEntrance = (ParkNav && typeof ParkNav.isEntranceTile === 'function')
        ? ParkNav.isEntranceTile(park, tx, ty)
        : (tx === ent.x && ty === ent.y);
      if (hitsEntrance) return null;
      if (!allowWaitingArea && navCache.waitingAreaByTile && navCache.waitingAreaByTile.has(tk)) {
        return null;
      }
      if (navCache.reachable && !navCache.reachable.has(tk)) return null;

      let path = pathMemo.get(tk);
      if (path === undefined) {
        path = ParkNav && typeof ParkNav.findPath === 'function'
          ? ParkNav.findPath(navCache, park, startTx, startTy, [{ x: tx, y: ty }])
          : [{ x: startTx, y: startTy }, { x: tx, y: ty }];
        pathMemo.set(tk, path || null);
      }
      if (!path || path.length === 0) return null;
      return { tx, ty, path };
    };

    const buildLaunchResult = (tx, ty, path, targetDist, requireFullRange) => {
      // Choose an inner point inside the validated walkable tile that honors the target distance cleanly
      const tileCenterX = tx + 0.5;
      const tileCenterY = ty + 0.5;
      const rawAngle = Math.atan2(tileCenterY - cy, tileCenterX - cx);
      const startX = cx + Math.cos(rawAngle) * CONFIG.MUZZLE_OFFSET;
      const startY = cy + Math.sin(rawAngle) * CONFIG.MUZZLE_OFFSET;

      let targetX = tx + 0.28 + rand() * 0.44;
      let targetY = ty + 0.28 + rand() * 0.44;

      if (requireFullRange) {
        // Project desired radial point along ray from muzzle and clamp cleanly inside [tx+0.18, tx+0.82]
        const desiredX = startX + Math.cos(rawAngle) * targetDist;
        const desiredY = startY + Math.sin(rawAngle) * targetDist;
        targetX = clamp(desiredX, tx + 0.18, tx + 0.82);
        targetY = clamp(desiredY, ty + 0.18, ty + 0.82);
        const hDist = Math.hypot(targetX - startX, targetY - startY);
        if (hDist < minDist - 0.02 || hDist > maxDist + 0.02) {
          return null;
        }
      }

      const aimYaw = Math.atan2(targetY - startY, targetX - startX);
      const finalStartX = cx + Math.cos(aimYaw) * CONFIG.MUZZLE_OFFSET;
      const finalStartY = cy + Math.sin(aimYaw) * CONFIG.MUZZLE_OFFSET;
      const horizontalDist = Math.hypot(targetX - finalStartX, targetY - finalStartY);

      if (requireFullRange && (horizontalDist < minDist - 0.02 || horizontalDist > maxDist + 0.02)) {
        return null;
      }

      return {
        startX: finalStartX,
        startY: finalStartY,
        startZ: CONFIG.MUZZLE_HEIGHT,
        targetX,
        targetY,
        targetZ: CONFIG.BALL_GROUND_RADIUS,
        targetTile: { x: tx, y: ty },
        aimYaw,
        horizontalDist,
        distanceMultiplier: horizontalDist / CONFIG.BASE_LAUNCH_DISTANCE,
        path,
        wasShortened: !requireFullRange
      };
    };

    // Pass 1: Preferred forward-facing cone (±22°) at rolled 2.0x–3.5x distance
    const coneOffsetsDeg = [
      (rand() - 0.5) * 32,
      (rand() < 0.5 ? 1 : -1) * (10 + rand() * 12),
      0,
      18,
      -18
    ];
    for (const deg of coneOffsetsDeg) {
      const ang = baseAngle + (deg * Math.PI) / 180;
      const probeX = cx + Math.cos(ang) * (idealDist + CONFIG.MUZZLE_OFFSET);
      const probeY = cy + Math.sin(ang) * (idealDist + CONFIG.MUZZLE_OFFSET);
      const tx = Math.floor(probeX);
      const ty = Math.floor(probeY);
      const valid = checkTileCandidate(tx, ty, false);
      if (valid && valid.path.length <= Math.ceil(idealDist * 2.2) + 6) {
        const res = buildLaunchResult(tx, ty, valid.path, idealDist, true);
        if (res) return res;
      }
    }

    // Pass 2: Smart angular deflection fan keeping horizontal distance strictly within [2.0x, 3.5x]
    const signFlip = rand() < 0.5 ? 1 : -1;
    const deflectAnglesDeg = [
      0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75,
      90, -90, 110, -110, 130, -130, 150, -150, 170, -170, 180
    ].map((d) => d * signFlip);
    const distPool = [
      idealDist,
      CONFIG.BASE_LAUNCH_DISTANCE * clamp(rolledMult - 0.45, CONFIG.MIN_DISTANCE_MULTIPLIER, CONFIG.MAX_DISTANCE_MULTIPLIER),
      CONFIG.BASE_LAUNCH_DISTANCE * clamp(rolledMult + 0.45, CONFIG.MIN_DISTANCE_MULTIPLIER, CONFIG.MAX_DISTANCE_MULTIPLIER),
      minDist + 0.15,
      maxDist - 0.15
    ];

    let bestDeflected = null;
    let bestScore = Infinity;
    for (const deg of deflectAnglesDeg) {
      const ang = baseAngle + (deg * Math.PI) / 180;
      for (const dist of distPool) {
        const tx = Math.floor(cx + Math.cos(ang) * (dist + CONFIG.MUZZLE_OFFSET));
        const ty = Math.floor(cy + Math.sin(ang) * (dist + CONFIG.MUZZLE_OFFSET));
        const valid = checkTileCandidate(tx, ty, false);
        if (!valid) continue;
        const res = buildLaunchResult(tx, ty, valid.path, dist, true);
        if (!res) continue;
        const anglePenalty = Math.abs(deg) * 0.045;
        const detourPenalty = Math.max(0, valid.path.length - dist - 2) * 0.65;
        const pathTilePenalty = park.pathTiles && park.pathTiles[tileKey(tx, ty)] ? 0.35 : 0;
        const score = anglePenalty + detourPenalty + pathTilePenalty;
        if (score < bestScore) {
          bestScore = score;
          bestDeflected = res;
        }
        // Early exit if we found an unobstructed near-forward match
        if (Math.abs(deg) <= 45 && detourPenalty < 1.0) {
          return res;
        }
      }
    }
    if (bestDeflected) return bestDeflected;

    // Pass 3: Tightly enclosed / boxed-in fallback — search all reachable tiles nearby,
    // picking the farthest valid reachable tile inside the playable park (never out of bounds or blocked!)
    let bestFallback = null;
    let bestFallbackDist = -1;
    for (let dx = -6; dx <= 6; dx++) {
      for (let dy = -6; dy <= 6; dy++) {
        if (dx === 0 && dy === 0) continue;
        const tx = Math.floor(cx) + dx;
        const ty = Math.floor(cy) + dy;
        const valid = checkTileCandidate(tx, ty, true);
        if (!valid) continue;
        const d = Math.hypot(tx + 0.5 - cx, ty + 0.5 - cy);
        if (d > maxDist + 0.5) continue;
        if (d > bestFallbackDist) {
          const res = buildLaunchResult(tx, ty, valid.path, Math.min(d, maxDist), false);
          if (res) {
            bestFallbackDist = d;
            bestFallback = res;
          }
        }
      }
    }
    if (bestFallback) return bestFallback;

    // Absolute last-resort: dog's own starting walkable tile so nothing can ever throw or go OOB
    return buildLaunchResult(startTx, startTy, [{ x: startTx, y: startTy }], 0.8, false);
  }

  /**
   * Starts a new fetch session for a visitor dog entering a BALL_LAUNCHER.
   */
  function startFetchSession(park, visitor, launcher, navCache, catalog, opts) {
    if (!park || !visitor || !launcher) return false;
    const rng = opts && typeof opts.rng === 'function' ? opts.rng : Math.random;
    ensureParkFetchRuntime(park);

    // Prevent simultaneous fetch sequences for the same dog
    if (visitor.fetchState && visitor.fetchState.phase !== FETCH_PHASES.FETCH_COMPLETE) {
      return false;
    }

    const lState = getOrCreateLauncherState(park, launcher);
    const trait = getDogTemperament(visitor);
    const ready = pickReadyTile(park, launcher, navCache, catalog, visitor.returnTile);

    // 1 to 2 launches per visit based on dog energy and temperament
    const energyVal = typeof visitor.energy === 'number' ? visitor.energy : 80;
    const energyThreshold = CONFIG.SECOND_LAUNCH_ENERGY_THRESHOLD - (trait.id === 'ATHLETIC' ? 10 : trait.id === 'CHILL' ? -10 : 0);
    const plannedThrows = energyVal >= energyThreshold ? 2 : 1;

    // Place dog cleanly on the walkable ready spot beside the launcher (never inside solid equipment)
    visitor.fx = ready.fx;
    visitor.fy = ready.fy;
    visitor.isMovingNow = false;
    visitor.path = [];
    const { cx, cy } = getLauncherEquipCenter(launcher, catalog);
    visitor.yaw = Math.atan2(cy - visitor.fy, cx - visitor.fx);

    visitor.fetchState = {
      launcherId: launcher.id,
      ballId: null,
      phase: FETCH_PHASES.WAITING_NEAR_LAUNCHER,
      phaseTimer: 0,
      waitDuration: CONFIG.PRE_LAUNCH_WAIT,
      plannedThrows,
      throwsCompleted: 0,
      plannedAirborneCatch: false,
      traitId: trait.id,
      readyTile: { x: ready.x, y: ready.y },
      readyFx: ready.fx,
      readyFy: ready.fy,
      leapZ: 0,
      carryingBall: false,
      lastOutcome: null,
      catchCelebrated: false,
      repathCooldown: 0
    };

    if (!lState.activeDogId) {
      lState.activeDogId = visitor.id;
    }
    return true;
  }

  /**
   * Fires a single authoritative ball from a launcher for a bound dog.
   */
  function fireBallForDog(park, visitor, launcher, navCache, catalog, opts) {
    const rng = opts && typeof opts.rng === 'function' ? opts.rng : Math.random;
    const lState = getOrCreateLauncherState(park, launcher);

    // Guard: never fire if launcher already has an active ball or cooldown active
    if (lState.activeBallId) {
      const existing = park.activeFetchBalls.find((b) => b.id === lState.activeBallId && b.state !== BALL_STATES.RETURNED);
      if (existing) return null;
      lState.activeBallId = null;
    }

    const dogTile = { x: Math.floor(visitor.fx), y: Math.floor(visitor.fy) };
    const plan = selectValidLandingPoint(park, launcher, navCache, catalog, dogTile, rng);
    if (!plan) return null;

    // Independently roll vertical peak height (decoupled from horizontal launch distance)
    const peakHeight = CONFIG.MIN_ARC_APEX + rng() * (CONFIG.MAX_ARC_APEX - CONFIG.MIN_ARC_APEX);

    // Compute readable ballistic flight duration
    const flightDuration = clamp(
      plan.horizontalDist / CONFIG.FLIGHT_REF_SPEED,
      CONFIG.MIN_FLIGHT_DURATION,
      CONFIG.MAX_FLIGHT_DURATION
    );

    const trait = getDogTemperament(visitor);
    const catchChance = clamp(
      ((opts && typeof opts.catchChance === 'number') ? opts.catchChance : CONFIG.AIRBORNE_CATCH_CHANCE) + trait.catchMod,
      0.15,
      0.45
    );
    const plannedAirborneCatch = rng() < catchChance;

    const ballId = `fball_${ballSeq++}`;
    const ball = {
      id: ballId,
      launcherId: launcher.id,
      dogId: visitor.id,
      state: BALL_STATES.IN_FLIGHT,
      startX: plan.startX,
      startY: plan.startY,
      startZ: plan.startZ,
      targetX: plan.targetX,
      targetY: plan.targetY,
      targetZ: plan.targetZ,
      targetTile: { x: plan.targetTile.x, y: plan.targetTile.y },
      x: plan.startX,
      y: plan.startY,
      z: plan.startZ,
      horizontalDist: plan.horizontalDist,
      distanceMultiplier: plan.distanceMultiplier,
      wasShortened: !!plan.wasShortened,
      peakHeight,
      aimYaw: plan.aimYaw,
      flightTime: 0,
      flightDuration,
      bounceTime: 0,
      trail: [{ x: plan.startX, y: plan.startY, z: plan.startZ, age: 0 }],
      trailSampleAccum: 0,
      plannedAirborneCatch
    };

    park.activeFetchBalls.push(ball);
    lState.activeDogId = visitor.id;
    lState.activeBallId = ballId;
    lState.aimYaw = plan.aimYaw;
    lState.muzzleFlashTimer = 0.34;
    lState.cooldownTimer = CONFIG.LAUNCHER_COOLDOWN;

    const fs = visitor.fetchState;
    fs.ballId = ballId;
    fs.phase = FETCH_PHASES.REACTING_TO_LAUNCH;
    fs.phaseTimer = 0;
    fs.plannedAirborneCatch = plannedAirborneCatch;
    fs.carryingBall = false;
    fs.leapZ = 0;
    fs.repathCooldown = 0;

    // Seed dog's path toward authoritative landing tile
    visitor.path = plan.path && plan.path.length > 1 ? plan.path.slice(1) : [];

    park._fetchMetrics.launches++;
    if (opts && typeof opts.onLaunch === 'function') {
      opts.onLaunch(visitor, launcher, ball);
    }
    return ball;
  }

  function removeBallById(park, ballId) {
    if (!park || !Array.isArray(park.activeFetchBalls) || !ballId) return;
    park.activeFetchBalls = park.activeFetchBalls.filter((b) => b.id !== ballId);
  }

  function releaseLauncherForDog(park, launcherId, dogId, ballId) {
    if (ballId) removeBallById(park, ballId);
    const lState = getLauncherState(park, launcherId);
    if (lState) {
      if (lState.activeDogId === dogId) lState.activeDogId = null;
      if (!ballId || lState.activeBallId === ballId) lState.activeBallId = null;
      lState.cooldownTimer = Math.max(lState.cooldownTimer, CONFIG.LAUNCHER_COOLDOWN * 0.65);
    }
  }

  /**
   * Cancels and cleans up any active fetch tied to a specific structure (on demolish, move, rotate, or break).
   */
  function cancelFetchForStructure(park, structId, navCache) {
    if (!park || !structId) return;
    ensureParkFetchRuntime(park);

    // Remove all active balls owned by this launcher
    park.activeFetchBalls = park.activeFetchBalls.filter((b) => b.launcherId !== structId);
    if (park._ballLauncherStates && park._ballLauncherStates[structId]) {
      delete park._ballLauncherStates[structId];
    }

    for (const v of park.visitors || []) {
      const fs = v.fetchState;
      if (fs && fs.launcherId === structId) {
        v.fetchState = null;
        v.activeRideStructureId = null;
        if (v.returnTile && navCache && navCache.isWalkable(v.returnTile.x, v.returnTile.y)) {
          v.fx = v.returnTile.x + 0.5;
          v.fy = v.returnTile.y + 0.5;
        }
        v.returnTile = null;
        v.path = [];
        v.isMovingNow = false;
        if (v.activity === 'PLAYING') {
          v.activity = 'ROAMING';
          v.actionTimer = 0.25;
        }
      }
    }
  }

  /**
   * Cancels fetch state for a single visitor (e.g., visitor leaves or gets banned mid-fetch).
   */
  function cancelFetchForVisitor(park, visitor) {
    if (!park || !visitor || !visitor.fetchState) return;
    const fs = visitor.fetchState;
    releaseLauncherForDog(park, fs.launcherId, visitor.id, fs.ballId);
    visitor.fetchState = null;
    visitor.isMovingNow = false;
  }

  // Smooth obstacle-respecting movement step along path or toward final sub-tile coordinate
  function stepDogTowardTarget(visitor, targetX, targetY, speed, dt, park, navCache, turnRate) {
    const ParkNav = B.ParkNav;
    const stepBudget = Math.max(0, speed * dt);
    if (stepBudget <= 0) return Math.hypot(targetX - visitor.fx, targetY - visitor.fy);

    const curTx = Math.floor(visitor.fx);
    const curTy = Math.floor(visitor.fy);
    const tgtTx = Math.floor(targetX);
    const tgtTy = Math.floor(targetY);

    // Pop waypoints we've already reached
    while (visitor.path && visitor.path.length > 0) {
      const wp = visitor.path[0];
      const wx = wp.x + 0.5;
      const wy = wp.y + 0.5;
      if (Math.hypot(wx - visitor.fx, wy - visitor.fy) < 0.16) {
        visitor.path.shift();
      } else {
        break;
      }
    }

    let aimX = targetX;
    let aimY = targetY;
    if (visitor.path && visitor.path.length > 0 && !(curTx === tgtTx && curTy === tgtTy)) {
      aimX = visitor.path[0].x + 0.5;
      aimY = visitor.path[0].y + 0.5;
    }

    const dx = aimX - visitor.fx;
    const dy = aimY - visitor.fy;
    const dist = Math.hypot(dx, dy);
    if (dist > 1e-4) {
      const step = Math.min(dist, stepBudget);
      const vx = (dx / dist) * step;
      const vy = (dy / dist) * step;
      if (ParkNav && navCache && typeof ParkNav.tryNudgeWalkable === 'function') {
        const [nx, ny] = ParkNav.tryNudgeWalkable(navCache, visitor.fx, visitor.fy, vx, vy);
        const moved = Math.hypot(nx - visitor.fx, ny - visitor.fy);
        visitor.fx = nx;
        visitor.fy = ny;
        // If blocked unexpectedly (e.g., newly placed fence), request immediate repath
        if (moved < step * 0.2 && visitor.fetchState) {
          visitor.fetchState.repathCooldown = 0;
        }
      } else {
        visitor.fx += vx;
        visitor.fy += vy;
      }
      visitor.yaw = lerpAngle(visitor.yaw, Math.atan2(dy, dx), clamp(dt * (turnRate || 10), 0.12, 1));
      visitor.isMovingNow = true;
      visitor.animPhase = (visitor.animPhase || 0) + dt * (6.5 + speed * 2.2);
    } else {
      visitor.isMovingNow = false;
    }

    return Math.hypot(targetX - visitor.fx, targetY - visitor.fy);
  }

  function computeMouthBallPosition(visitor) {
    const yaw = typeof visitor.yaw === 'number' ? visitor.yaw : 0;
    const scale = visitor.dogSize === 'SMALL' ? 0.84 : 1.14;
    const snoutForward = 0.34 * scale;
    const mouthZ = (0.30 * scale) + (visitor.fetchState ? (visitor.fetchState.leapZ || 0) : 0);
    return {
      x: visitor.fx + Math.cos(yaw) * snoutForward,
      y: visitor.fy + Math.sin(yaw) * snoutForward,
      z: Math.max(CONFIG.BALL_GROUND_RADIUS, mouthZ)
    };
  }

  function repathDogToTile(visitor, destTile, park, navCache) {
    const ParkNav = B.ParkNav;
    if (!ParkNav || !navCache || !destTile) return false;
    const path = ParkNav.findPath(
      navCache,
      park,
      Math.floor(visitor.fx),
      Math.floor(visitor.fy),
      [destTile]
    );
    if (path && path.length > 0) {
      visitor.path = path.length > 1 ? path.slice(1) : [];
      return true;
    }
    return false;
  }

  function finishFetchVisit(park, visitor, opts) {
    const fs = visitor.fetchState;
    if (!fs) return;
    releaseLauncherForDog(park, fs.launcherId, visitor.id, fs.ballId);
    fs.phase = FETCH_PHASES.FETCH_COMPLETE;
    fs.ballId = null;
    fs.carryingBall = false;
    fs.leapZ = 0;
    visitor.fetchState = null;
    visitor.activeRideStructureId = null;
    visitor.targetStructId = null;
    visitor.isMovingNow = false;
    visitor.path = [];
    visitor.activity = 'ROAMING';
    visitor.actionTimer = 0.2;
    if (opts && typeof opts.onVisitComplete === 'function') {
      opts.onVisitComplete(visitor);
    }
  }

  /**
   * Main delta-time tick for all active ball launchers, fetch balls, and fetching dogs.
   * Fully simulation-speed agnostic (1x, 2x, 3x).
   */
  function tickFetchSystem(park, dt, navCache, catalog, opts) {
    if (!park || dt <= 0) return;
    ensureParkFetchRuntime(park);

    const rng = opts && typeof opts.rng === 'function' ? opts.rng : Math.random;
    const structById = new Map();
    for (const s of park.structures || []) {
      structById.set(s.id, s);
    }
    const visitorById = new Map();
    for (const v of park.visitors || []) {
      visitorById.set(v.id, v);
    }

    // 1. Update per-launcher cooldowns & clean up removed/broken launchers
    for (const launcherId of Object.keys(park._ballLauncherStates)) {
      const s = structById.get(launcherId);
      const lState = park._ballLauncherStates[launcherId];
      if (!s || s.type !== 'BALL_LAUNCHER' || s.isBroken) {
        cancelFetchForStructure(park, launcherId, navCache);
        continue;
      }
      if (lState.cooldownTimer > 0) lState.cooldownTimer = Math.max(0, lState.cooldownTimer - dt);
      if (lState.muzzleFlashTimer > 0) lState.muzzleFlashTimer = Math.max(0, lState.muzzleFlashTimer - dt);
      // Clear stale activeDogId if visitor left or stopped fetching
      if (lState.activeDogId) {
        const activeV = visitorById.get(lState.activeDogId);
        if (!activeV || !activeV.fetchState || activeV.fetchState.launcherId !== launcherId) {
          if (lState.activeBallId) removeBallById(park, lState.activeBallId);
          lState.activeDogId = null;
          lState.activeBallId = null;
        }
      }
    }

    // 2. Advance physics of all active balls using delta time
    for (let i = park.activeFetchBalls.length - 1; i >= 0; i--) {
      const ball = park.activeFetchBalls[i];
      const ownerDog = visitorById.get(ball.dogId);
      const launcher = structById.get(ball.launcherId);
      if (!ownerDog || !ownerDog.fetchState || ownerDog.fetchState.ballId !== ball.id || !launcher || launcher.isBroken) {
        park.activeFetchBalls.splice(i, 1);
        continue;
      }

      // Age trail samples smoothly
      if (Array.isArray(ball.trail)) {
        for (const pt of ball.trail) pt.age += dt;
        while (ball.trail.length > 0 && ball.trail[0].age > CONFIG.TRAIL_MAX_AGE) {
          ball.trail.shift();
        }
      }

      if (ball.state === BALL_STATES.IN_FLIGHT) {
        ball.flightTime += dt;
        const progress = clamp(ball.flightTime / Math.max(0.05, ball.flightDuration), 0, 1);
        const pos = evaluateBallArcPosition(ball, progress);
        ball.x = pos.x;
        ball.y = pos.y;
        ball.z = pos.z;

        ball.trailSampleAccum += dt;
        if (ball.trailSampleAccum >= CONFIG.TRAIL_SAMPLE_INTERVAL) {
          ball.trailSampleAccum = 0;
          ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, age: 0 });
          if (ball.trail.length > CONFIG.TRAIL_MAX_POINTS) ball.trail.shift();
        }

        if (progress >= 1) {
          ball.state = BALL_STATES.LANDED;
          ball.x = ball.targetX;
          ball.y = ball.targetY;
          ball.z = ball.targetZ;
          ball.bounceTime = 0;
          ball.trail.push({ x: ball.x, y: ball.y, z: ball.z, age: 0 });
          if (ball.trail.length > CONFIG.TRAIL_MAX_POINTS) ball.trail.shift();
        }
      } else if (ball.state === BALL_STATES.LANDED) {
        if (ball.bounceTime < CONFIG.BOUNCE_DURATION) {
          ball.bounceTime = Math.min(CONFIG.BOUNCE_DURATION, ball.bounceTime + dt);
          const bf = ball.bounceTime / CONFIG.BOUNCE_DURATION;
          const damp = 1 - bf;
          ball.z = ball.targetZ + Math.abs(Math.sin(bf * Math.PI * 2)) * 0.22 * damp;
        } else {
          ball.z = ball.targetZ;
        }
      } else if (ball.state === BALL_STATES.CAUGHT_AIRBORNE || ball.state === BALL_STATES.CARRIED) {
        const mouth = computeMouthBallPosition(ownerDog);
        ball.x = mouth.x;
        ball.y = mouth.y;
        ball.z = mouth.z;
      } else if (ball.state === BALL_STATES.RETURNED) {
        park.activeFetchBalls.splice(i, 1);
      }
    }

    // 3. Advance explicit fetch state machine for each dog actively using a BALL_LAUNCHER
    for (const v of park.visitors || []) {
      const fs = v.fetchState;
      if (!fs) continue;

      const launcher = structById.get(fs.launcherId);
      if (!launcher || launcher.type !== 'BALL_LAUNCHER' || launcher.isBroken || v.activity !== 'PLAYING') {
        cancelFetchForVisitor(park, v);
        if (v.activity === 'PLAYING' && v.activeRideStructureId === fs.launcherId) {
          v.activeRideStructureId = null;
          v.activity = 'ROAMING';
          v.actionTimer = 0.2;
        }
        continue;
      }

      const lState = getOrCreateLauncherState(park, launcher);
      const trait = getDogTemperament(v);
      const { cx, cy } = getLauncherEquipCenter(launcher, catalog);
      fs.phaseTimer += dt;
      v.fun = Math.min(100, (v.fun ?? 60) + dt * 11.5);
      v.dogFun = Math.min(100, (v.dogFun ?? 70) + dt * 11.5);

      // Keep watching owner turned toward their dog / ball on the waiting strip
      v.ownerYaw = lerpAngle(v.ownerYaw, Math.atan2(v.fy - v.ownerFy, v.fx - v.ownerFx), clamp(dt * 5.0, 0.08, 1));
      v.ownerMovingNow = false;

      const ball = fs.ballId ? park.activeFetchBalls.find((b) => b.id === fs.ballId) : null;

      switch (fs.phase) {
        case FETCH_PHASES.WAITING_NEAR_LAUNCHER: {
          // Turn eagerly toward launcher muzzle and bounce slightly in anticipation
          v.yaw = lerpAngle(v.yaw, Math.atan2(cy - v.fy, cx - v.fx), clamp(dt * trait.turnRate, 0.15, 1));
          v.isMovingNow = false;
          v.animPhase = (v.animPhase || 0) + dt * 6.5;
          fs.leapZ = Math.abs(Math.sin(fs.phaseTimer * 7.5)) * 0.08 * trait.hopScale;

          if (!lState.activeDogId) lState.activeDogId = v.id;
          if (
            lState.activeDogId === v.id &&
            !lState.activeBallId &&
            lState.cooldownTimer <= 0 &&
            fs.phaseTimer >= fs.waitDuration
          ) {
            const fired = fireBallForDog(park, v, launcher, navCache, catalog, opts);
            if (!fired) {
              // Could not launch safely — finish cleanly rather than hanging
              finishFetchVisit(park, v, opts);
            }
          } else if (fs.phaseTimer > CONFIG.MAX_PHASE_DURATION) {
            finishFetchVisit(park, v, opts);
          }
          break;
        }

        case FETCH_PHASES.REACTING_TO_LAUNCH: {
          if (!ball) {
            fs.phase = FETCH_PHASES.WAITING_NEAR_LAUNCHER;
            fs.phaseTimer = 0;
            break;
          }
          // Dog visibly turns toward launched ball and does an excited alert hop!
          const toBallYaw = Math.atan2(ball.y - v.fy, ball.x - v.fx);
          v.yaw = lerpAngle(v.yaw, toBallYaw, clamp(dt * (trait.turnRate + 4), 0.25, 1));
          v.isMovingNow = false;
          v.animPhase = (v.animPhase || 0) + dt * 11.5;
          fs.leapZ = Math.sin(clamp(fs.phaseTimer / Math.max(0.08, trait.reactionDelay), 0, 1) * Math.PI) * 0.19 * trait.hopScale;

          if (fs.phaseTimer >= trait.reactionDelay) {
            fs.leapZ = 0;
            fs.phaseTimer = 0;
            repathDogToTile(v, ball.targetTile, park, navCache);
            if (fs.plannedAirborneCatch && ball.state === BALL_STATES.IN_FLIGHT) {
              fs.phase = FETCH_PHASES.INTERCEPTING_AIRBORNE;
            } else {
              fs.phase = FETCH_PHASES.CHASING_GROUND_BALL;
            }
          }
          break;
        }

        case FETCH_PHASES.INTERCEPTING_AIRBORNE: {
          if (!ball) {
            finishFetchVisit(park, v, opts);
            break;
          }

          // If the ball already landed before dog reached catch window, cleanly fall back to ground chase!
          if (ball.state === BALL_STATES.LANDED) {
            park._fetchMetrics.airborneFallbacks++;
            fs.phase = FETCH_PHASES.CHASING_GROUND_BALL;
            fs.phaseTimer = 0;
            fs.leapZ = 0;
            repathDogToTile(v, ball.targetTile, park, navCache);
            break;
          }

          // Compute athletic sprint speed so the dog visibly races to the interception point
          // (naturally capped so it never teleports, and fails gracefully if obstructed by a long detour)
          const remainingFlight = Math.max(0.12, ball.flightDuration - ball.flightTime);
          const distDirect = Math.hypot(ball.targetX - v.fx, ball.targetY - v.fy);
          const idealSprint = clamp((distDirect / remainingFlight) * 1.12, CONFIG.INTERCEPT_BASE_SPEED * 0.9, CONFIG.INTERCEPT_BASE_SPEED * 1.32);
          const sprintSpeed = Math.min(4.65, idealSprint * trait.chaseSpeedMult);

          fs.repathCooldown -= dt;
          if (fs.repathCooldown <= 0 && (!v.path || v.path.length === 0) && distDirect > 1.1) {
            repathDogToTile(v, ball.targetTile, park, navCache);
            fs.repathCooldown = 0.55;
          }

          stepDogTowardTarget(v, ball.targetX, ball.targetY, sprintSpeed, dt, park, navCache, trait.turnRate + 2);

          const progress = clamp(ball.flightTime / Math.max(0.05, ball.flightDuration), 0, 1);
          const distToBall = Math.hypot(ball.x - v.fx, ball.y - v.fy);
          const distToLanding = Math.hypot(ball.targetX - v.fx, ball.targetY - v.fy);

          // Anticipation leap as ball descends toward the dog!
          if (progress >= 0.65 && Math.min(distToBall, distToLanding) < 1.15) {
            const leapPhase = clamp((progress - 0.65) / 0.30, 0, 1);
            fs.leapZ = Math.sin(leapPhase * Math.PI) * 0.36 * trait.hopScale;
          } else {
            fs.leapZ = 0;
          }

          // Airborne Catch check: ball visibly reaches dog's mouth height within catch radius!
          if (
            ball.state === BALL_STATES.IN_FLIGHT &&
            progress >= CONFIG.INTERCEPT_MIN_PROGRESS &&
            ball.z <= CONFIG.INTERCEPT_MAX_BALL_Z &&
            distToBall <= CONFIG.INTERCEPT_RADIUS
          ) {
            ball.state = BALL_STATES.CAUGHT_AIRBORNE;
            fs.carryingBall = true;
            fs.lastOutcome = 'AIRBORNE_CATCH';
            fs.phase = FETCH_PHASES.CATCH_CELEBRATION;
            fs.phaseTimer = 0;
            fs.leapZ = 0.28 * trait.hopScale;
            v.yaw = Math.atan2(ball.y - v.fy, ball.x - v.fx);
            v.isMovingNow = false;
            v.path = [];
            const mouth = computeMouthBallPosition(v);
            ball.x = mouth.x;
            ball.y = mouth.y;
            ball.z = mouth.z;
            park._fetchMetrics.airborneCatches++;
            if (opts && typeof opts.onCatchAirborne === 'function') {
              opts.onCatchAirborne(v, launcher, ball);
            }
          } else if (fs.phaseTimer > CONFIG.MAX_PHASE_DURATION) {
            // Safety recovery: never hang
            fs.phase = FETCH_PHASES.CHASING_GROUND_BALL;
            fs.phaseTimer = 0;
          }
          break;
        }

        case FETCH_PHASES.CHASING_GROUND_BALL: {
          if (!ball) {
            finishFetchVisit(park, v, opts);
            break;
          }

          const distToBall = Math.hypot(ball.x - v.fx, ball.y - v.fy);
          const distToTarget = Math.hypot(ball.targetX - v.fx, ball.targetY - v.fy);

          fs.repathCooldown -= dt;
          if (fs.repathCooldown <= 0 && (!v.path || v.path.length === 0) && distToTarget > 1.0) {
            repathDogToTile(v, ball.targetTile, park, navCache);
            fs.repathCooldown = 0.6;
          }

          if (ball.state === BALL_STATES.IN_FLIGHT) {
            // While ball is still airborne on a ground-chase outcome, dog tracks trajectory enthusiastically
            // and runs partway toward the arc so it naturally arrives right after landing (no accidental mid-air catch)
            const leadSpeed = CONFIG.CHASE_BASE_SPEED * 0.58 * trait.chaseSpeedMult;
            if (distToTarget > 1.35) {
              stepDogTowardTarget(v, ball.targetX, ball.targetY, leadSpeed, dt, park, navCache, trait.turnRate);
            } else {
              v.yaw = lerpAngle(v.yaw, Math.atan2(ball.y - v.fy, ball.x - v.fx), clamp(dt * trait.turnRate, 0.2, 1));
              v.isMovingNow = false;
              v.animPhase = (v.animPhase || 0) + dt * 9.0;
            }
            fs.leapZ = 0;
          } else {
            // Ball has landed! Accelerate into full obstacle-aware ground chase toward authoritative ball position
            const chaseSpeed = CONFIG.CHASE_BASE_SPEED * trait.chaseSpeedMult;
            const remaining = stepDogTowardTarget(v, ball.x, ball.y, chaseSpeed, dt, park, navCache, trait.turnRate + 1);
            fs.leapZ = 0;

            if (remaining <= CONFIG.GROUND_COLLECT_RADIUS || distToBall <= CONFIG.GROUND_COLLECT_RADIUS) {
              ball.state = BALL_STATES.CARRIED;
              fs.carryingBall = true;
              fs.lastOutcome = 'GROUND_CHASE';
              fs.phase = FETCH_PHASES.COLLECTING_BALL;
              fs.phaseTimer = 0;
              v.isMovingNow = false;
              v.path = [];
              const mouth = computeMouthBallPosition(v);
              ball.x = mouth.x;
              ball.y = mouth.y;
              ball.z = mouth.z;
              park._fetchMetrics.groundChases++;
              if (opts && typeof opts.onCollectGround === 'function') {
                opts.onCollectGround(v, launcher, ball);
              }
            } else if (fs.phaseTimer > CONFIG.MAX_PHASE_DURATION) {
              // Stuck safety recovery (e.g., player walled off dog mid-chase): cleanly release & finish
              finishFetchVisit(park, v, opts);
            }
          }
          break;
        }

        case FETCH_PHASES.CATCH_CELEBRATION: {
          // Excited joyful bounce showing off the mid-air catch with ball visibly in mouth!
          v.isMovingNow = false;
          v.animPhase = (v.animPhase || 0) + dt * 13.0;
          const p = clamp(fs.phaseTimer / CONFIG.CATCH_CELEBRATE_DURATION, 0, 1);
          fs.leapZ = Math.abs(Math.sin(p * Math.PI * 2)) * 0.24 * trait.hopScale * (1 - p * 0.35);
          if (ball) {
            const mouth = computeMouthBallPosition(v);
            ball.x = mouth.x;
            ball.y = mouth.y;
            ball.z = mouth.z;
          }
          if (fs.phaseTimer >= CONFIG.CATCH_CELEBRATE_DURATION) {
            fs.leapZ = 0;
            fs.phase = FETCH_PHASES.RETURNING_BALL;
            fs.phaseTimer = 0;
            fs.repathCooldown = 0;
            if (ball) ball.state = BALL_STATES.CARRIED;
            repathDogToTile(v, fs.readyTile, park, navCache);
          }
          break;
        }

        case FETCH_PHASES.COLLECTING_BALL: {
          // Brief pickup reaction before trotting back with the ball in mouth
          v.isMovingNow = false;
          v.animPhase = (v.animPhase || 0) + dt * 10.0;
          const p = clamp(fs.phaseTimer / CONFIG.GROUND_COLLECT_DURATION, 0, 1);
          fs.leapZ = Math.sin(p * Math.PI) * 0.11 * trait.hopScale;
          if (ball) {
            const mouth = computeMouthBallPosition(v);
            ball.x = mouth.x;
            ball.y = mouth.y;
            ball.z = mouth.z;
          }
          if (fs.phaseTimer >= CONFIG.GROUND_COLLECT_DURATION) {
            fs.leapZ = 0;
            fs.phase = FETCH_PHASES.RETURNING_BALL;
            fs.phaseTimer = 0;
            fs.repathCooldown = 0;
            repathDogToTile(v, fs.readyTile, park, navCache);
          }
          break;
        }

        case FETCH_PHASES.RETURNING_BALL: {
          const retX = fs.readyFx;
          const retY = fs.readyFy;
          const distHome = Math.hypot(retX - v.fx, retY - v.fy);

          fs.repathCooldown -= dt;
          if (fs.repathCooldown <= 0 && (!v.path || v.path.length === 0) && distHome > 0.9) {
            repathDogToTile(v, fs.readyTile, park, navCache);
            fs.repathCooldown = 0.65;
          }

          const returnSpeed = CONFIG.RETURN_BASE_SPEED * (0.85 + trait.chaseSpeedMult * 0.18);
          const rem = stepDogTowardTarget(v, retX, retY, returnSpeed, dt, park, navCache, trait.turnRate);
          fs.leapZ = 0;

          if (ball) {
            const mouth = computeMouthBallPosition(v);
            ball.x = mouth.x;
            ball.y = mouth.y;
            ball.z = mouth.z;
          }

          if (rem <= CONFIG.RETURN_DELIVER_RADIUS || fs.phaseTimer > CONFIG.MAX_PHASE_DURATION) {
            // Completed full retrieval round!
            if (ball) {
              ball.state = BALL_STATES.RETURNED;
              removeBallById(park, ball.id);
            }
            if (lState.activeBallId === fs.ballId) lState.activeBallId = null;
            lState.cooldownTimer = Math.max(lState.cooldownTimer, CONFIG.LAUNCHER_COOLDOWN);

            fs.ballId = null;
            fs.carryingBall = false;
            fs.throwsCompleted++;
            park._fetchMetrics.completed++;
            v.energy = Math.max(10, (v.energy ?? 80) - 6);
            v.fun = Math.min(100, (v.fun ?? 70) + (fs.lastOutcome === 'AIRBORNE_CATCH' ? 16 : 11));
            v.happiness = Math.min(100, (v.happiness ?? 75) + (fs.lastOutcome === 'AIRBORNE_CATCH' ? 10 : 7));

            if (opts && typeof opts.onFetchComplete === 'function') {
              opts.onFetchComplete(v, launcher, fs.lastOutcome, fs.throwsCompleted);
            }

            if (fs.throwsCompleted < fs.plannedThrows && !launcher.isBroken && v.energy >= 24) {
              // Ready for throw #2!
              fs.phase = FETCH_PHASES.WAITING_NEAR_LAUNCHER;
              fs.phaseTimer = 0;
              fs.waitDuration = CONFIG.PRE_LAUNCH_WAIT + 0.15;
              v.path = [];
              v.isMovingNow = false;
            } else {
              // Session complete — smoothly return dog beside owner
              finishFetchVisit(park, v, opts);
            }
          }
          break;
        }

        default: {
          finishFetchVisit(park, v, opts);
          break;
        }
      }
    }
  }

  /**
   * Clean transient fetch runtime data when saving or loading a park so saves remain 100% compatible.
   */
  function sanitizeParkFetchStateOnLoad(park) {
    if (!park) return;
    park.activeFetchBalls = [];
    park._ballLauncherStates = {};
    const launcherIds = new Set(
      (park.structures || []).filter((s) => s && s.type === 'BALL_LAUNCHER').map((s) => s.id)
    );
    for (const v of park.visitors || []) {
      if (v.fetchState) delete v.fetchState;
      // If a dog was saved mid-fetch at a BALL_LAUNCHER, safely reset to ROAMING near its returnTile/owner
      if (v.activity === 'PLAYING' && v.activeRideStructureId && launcherIds.has(v.activeRideStructureId)) {
        if (v.returnTile && Number.isFinite(v.returnTile.x) && Number.isFinite(v.returnTile.y)) {
          v.fx = v.returnTile.x + 0.5;
          v.fy = v.returnTile.y + 0.5;
        } else if (Number.isFinite(v.ownerFx) && Number.isFinite(v.ownerFy)) {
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
  }

  B.BallLauncherFetch = {
    CONFIG,
    FETCH_PHASES,
    BALL_STATES,
    TEMPERAMENT_PROFILES,
    BREED_TEMPERAMENT,
    launcherBarrelDir,
    getDogTemperament,
    getLauncherEquipCenter,
    getLauncherState,
    ensureParkFetchRuntime,
    evaluateBallArcPosition,
    selectValidLandingPoint,
    pickReadyTile,
    startFetchSession,
    fireBallForDog,
    tickFetchSystem,
    cancelFetchForStructure,
    cancelFetchForVisitor,
    sanitizeParkFetchStateOnLoad
  };
})();
