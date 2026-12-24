(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  function normalizeRotation(rot) {
    const n = Number.isFinite(rot) ? Math.trunc(rot) : 0;
    return ((n % 4) + 4) % 4;
  }

  function evaluateStructurePlacement(park, catalog, parkNav, type, tx, ty, rot, ignoreId = null) {
    const normRot = normalizeRotation(rot);
    const fake = { type, x: tx, y: ty, rotation: normRot };
    const { w, h } = parkNav.structSize(fake, catalog);
    for (let dx = 0; dx < w; dx++) {
      for (let dy = 0; dy < h; dy++) {
        const cx = tx + dx;
        const cy = ty + dy;
        if (!parkNav.isTileOwned(park, cx, cy)) {
          return { valid: false, reason: 'outside_bounds', w, h };
        }
        const hitsEntrance = (parkNav && typeof parkNav.isEntranceTile === 'function')
          ? parkNav.isEntranceTile(park, cx, cy)
          : !!(park.entranceTile && cx === park.entranceTile.x && cy === park.entranceTile.y);
        if (hitsEntrance) {
          return { valid: false, reason: 'overlap', w, h };
        }
        for (const s of (park.structures || [])) {
          if (s.id === ignoreId) continue;
          const sz = parkNav.structSize(s, catalog);
          if (cx >= s.x && cx < s.x + sz.w && cy >= s.y && cy < s.y + sz.h) {
            return { valid: false, reason: 'overlap', w, h };
          }
        }
      }
    }
    // Block multi-tile footprints from cutting across existing internal fence/gate edges
    const fences = park && park.fences ? park.fences : null;
    if (fences && (w > 1 || h > 1)) {
      for (let dx = 1; dx < w; dx++) {
        for (let dy = 0; dy < h; dy++) {
          if (fences[`${tx + dx},${ty + dy},V`]) {
            return { valid: false, reason: 'fence_overlap', w, h };
          }
        }
      }
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 1; dy < h; dy++) {
          if (fences[`${tx + dx},${ty + dy},H`]) {
            return { valid: false, reason: 'fence_overlap', w, h };
          }
        }
      }
    }
    return { valid: true, reason: 'ok', w, h };
  }

  function getInvalidReasonMessage(reason) {
    if (reason === 'outside_bounds') {
      return 'Cannot rotate here — the new orientation extends outside the buildable park area.';
    }
    if (reason === 'fence_overlap') {
      return 'Cannot rotate here — the new orientation would cross an existing fence.';
    }
    return 'Cannot rotate here — the new orientation would collide with another object.';
  }

  function createSessionController(deps) {
    const {
      getPark,
      getState,
      catalog,
      parkNav,
      canStartRotation,
      onBlockedStart,
      canRotateStructure,
      onBlockedStructure,
      setTool,
      setInspector,
      rebuildNav,
      saveState,
      updateHud,
      showToast,
      triggerHaptic
    } = deps;

    let session = null;

    function checkStructureAllowed(s, park, state) {
      if (!s) return { allowed: false, reason: 'not_found' };
      if (typeof canRotateStructure === 'function') {
        const res = canRotateStructure(s, park);
        if (res === false) return { allowed: false, reason: 'refurbishing' };
        if (res && typeof res === 'object' && res.allowed === false) {
          return { allowed: false, reason: res.reason || 'refurbishing' };
        }
        return { allowed: true, reason: 'ok' };
      }
      if (
        B.AttractionLifecycle &&
        typeof B.AttractionLifecycle.isActivelyRefurbishing === 'function' &&
        state &&
        typeof state.dayNumber === 'number'
      ) {
        if (B.AttractionLifecycle.isActivelyRefurbishing(s, state.dayNumber, catalog)) {
          return { allowed: false, reason: 'refurbishing' };
        }
      }
      return { allowed: true, reason: 'ok' };
    }

    function abortBlockedSession(s, state, reason) {
      const origRot = session ? normalizeRotation(session.originalRotation) : normalizeRotation(s ? s.rotation : 0);
      session = null;
      if (state) {
        state.itemRotation = origRot;
        state.ghost = null;
      }
      if (typeof setTool === 'function') setTool({ kind: 'inspect' });
      if (typeof onBlockedStructure === 'function') {
        onBlockedStructure(s, reason);
      } else {
        if (typeof triggerHaptic === 'function') triggerHaptic('warning');
        if (typeof showToast === 'function') showToast('Cannot rotate while this structure is being refurbished.');
      }
      if (typeof updateHud === 'function') updateHud();
    }

    function findStructure(park, structureId) {
      if (!park || !Array.isArray(park.structures) || !structureId) return null;
      return park.structures.find((x) => x.id === structureId) || null;
    }

    function evaluatePlacement(park, type, tx, ty, rot, ignoreId = null) {
      return evaluateStructurePlacement(park, catalog, parkNav, type, tx, ty, rot, ignoreId);
    }

    function getSession() {
      return session ? { ...session } : null;
    }

    function isActive() {
      return !!session;
    }

    function clearSessionIfToolLeft(nextTool) {
      if (session && (!nextTool || nextTool.kind !== 'rotate')) {
        session = null;
      }
    }

    function open(structureId, returnSource = 'inspect') {
      const park = getPark();
      const state = getState();
      const s = findStructure(park, structureId);
      if (!s) return { ok: false, reason: 'not_found' };
      if (typeof canStartRotation === 'function' && !canStartRotation()) {
        if (typeof onBlockedStart === 'function') onBlockedStart();
        return { ok: false, reason: 'tutorial_locked' };
      }
      const allowedCheck = checkStructureAllowed(s, park, state);
      if (!allowedCheck.allowed) {
        if (typeof onBlockedStructure === 'function') {
          onBlockedStructure(s, allowedCheck.reason);
        } else {
          if (typeof triggerHaptic === 'function') triggerHaptic('warning');
          if (typeof showToast === 'function') showToast('Cannot rotate while this structure is being refurbished.');
        }
        return { ok: false, reason: allowedCheck.reason };
      }

      const src = returnSource === 'move' ? 'move' : 'inspect';
      const origRot = normalizeRotation(s.rotation);
      const check = evaluatePlacement(park, s.type, s.x, s.y, origRot, s.id);

      session = {
        structureId: s.id,
        originX: s.x,
        originY: s.y,
        originalRotation: origRot,
        previewRotation: origRot,
        valid: check.valid,
        reason: check.reason,
        returnSource: src
      };

      if (typeof setInspector === 'function') setInspector(null);
      state.itemRotation = origRot;
      setTool({
        kind: 'rotate',
        structureId: s.id,
        originalRotation: origRot,
        returnSource: src
      });
      state.ghost = {
        tile: { x: session.originX, y: session.originY },
        edge: null,
        valid: check.valid,
        reason: check.reason
      };
      if (typeof triggerHaptic === 'function') triggerHaptic('light');
      if (typeof updateHud === 'function') updateHud();
      return { ok: true, session: getSession() };
    }

    function step(delta = 1) {
      const park = getPark();
      const state = getState();
      const tool = state.tool;

      // Seamless entry when rotating an object selected in Move mode:
      // enters the exact same shared rotation session anchored at the object's original (x, y).
      if (!session && tool && tool.kind === 'relocate' && tool.structureId && !tool.movingGate) {
        const opened = open(tool.structureId, 'move');
        if (!opened.ok) return { ok: false, valid: false, reason: opened.reason };
      }

      if (!session || !state.tool || state.tool.kind !== 'rotate') {
        return { ok: false, valid: false, reason: 'inactive' };
      }

      const s = findStructure(park, session.structureId);
      if (!s) {
        session = null;
        return { ok: false, valid: false, reason: 'not_found' };
      }
      const allowedCheck = checkStructureAllowed(s, park, state);
      if (!allowedCheck.allowed) {
        abortBlockedSession(s, state, allowedCheck.reason);
        return { ok: false, valid: false, reason: allowedCheck.reason };
      }

      const stepDelta = typeof delta === 'number' ? delta : 1;
      const nextRot = normalizeRotation(session.previewRotation + stepDelta);
      // Strictly validate at locked (originX, originY) — rotation never moves the object.
      const check = evaluatePlacement(park, s.type, session.originX, session.originY, nextRot, s.id);

      session.previewRotation = nextRot;
      session.valid = check.valid;
      session.reason = check.reason;

      state.itemRotation = nextRot;
      state.ghost = {
        tile: { x: session.originX, y: session.originY },
        edge: null,
        valid: check.valid,
        reason: check.reason
      };

      if (!check.valid) {
        if (typeof triggerHaptic === 'function') triggerHaptic('warning');
        if (typeof showToast === 'function') showToast(getInvalidReasonMessage(check.reason));
      } else {
        if (typeof triggerHaptic === 'function') triggerHaptic('light');
      }

      if (typeof updateHud === 'function') updateHud();
      return {
        ok: true,
        valid: check.valid,
        reason: check.reason,
        previewRotation: nextRot,
        session: getSession()
      };
    }

    function confirm() {
      const park = getPark();
      const state = getState();
      if (!session || !state.tool || state.tool.kind !== 'rotate') {
        return { confirmed: false, reason: 'inactive' };
      }

      const s = findStructure(park, session.structureId);
      if (!s) {
        session = null;
        setTool({ kind: 'inspect' });
        return { confirmed: false, reason: 'not_found' };
      }
      // Final-commit safeguard: independently revalidate before mutating s.rotation / s.x / s.y.
      const allowedCheck = checkStructureAllowed(s, park, state);
      if (!allowedCheck.allowed) {
        abortBlockedSession(s, state, allowedCheck.reason);
        return { confirmed: false, reason: allowedCheck.reason };
      }

      const targetRot = normalizeRotation(session.previewRotation);
      const originX = session.originX;
      const originY = session.originY;
      const returnSource = session.returnSource;
      const check = evaluatePlacement(park, s.type, originX, originY, targetRot, s.id);

      if (!check.valid) {
        session.valid = false;
        session.reason = check.reason;
        state.ghost = {
          tile: { x: originX, y: originY },
          edge: null,
          valid: false,
          reason: check.reason
        };
        if (typeof triggerHaptic === 'function') triggerHaptic('warning');
        if (typeof showToast === 'function') showToast(getInvalidReasonMessage(check.reason));
        if (typeof updateHud === 'function') updateHud();
        return { confirmed: false, reason: check.reason };
      }

      // Permanently commit confirmed rotation while strictly preserving original (x, y) coordinates.
      s.x = originX;
      s.y = originY;
      s.rotation = targetRot;
      session = null;

      if (typeof rebuildNav === 'function') rebuildNav();
      if (typeof saveState === 'function') saveState(true);

      state.itemRotation = targetRot;
      if (returnSource === 'move') {
        setTool({ kind: 'relocate', movingGate: false, structureId: s.id });
        state.ghost = { tile: { x: s.x, y: s.y }, edge: null, valid: true, reason: 'ok' };
        if (typeof updateHud === 'function') updateHud();
      } else {
        setTool({ kind: 'inspect' });
        if (typeof setInspector === 'function') setInspector({ kind: 'structure', id: s.id });
      }

      if (typeof triggerHaptic === 'function') triggerHaptic('medium');
      if (typeof showToast === 'function') {
        const label = (catalog.STRUCTURES && catalog.STRUCTURES[s.type] && catalog.STRUCTURES[s.type].short) || s.type;
        showToast(`Rotated ${label}!`);
      }

      return {
        confirmed: true,
        rotation: targetRot,
        x: s.x,
        y: s.y,
        returnSource
      };
    }

    function cancel() {
      const park = getPark();
      const state = getState();
      if (!session && (!state.tool || state.tool.kind !== 'rotate')) {
        return { cancelled: false, reason: 'inactive' };
      }

      const activeSess = session || {
        structureId: state.tool ? state.tool.structureId : null,
        originX: null,
        originY: null,
        originalRotation: state.tool && typeof state.tool.originalRotation === 'number' ? state.tool.originalRotation : 0,
        returnSource: state.tool && state.tool.returnSource === 'move' ? 'move' : 'inspect'
      };

      const origRot = normalizeRotation(activeSess.originalRotation);
      const structId = activeSess.structureId;
      const returnSource = activeSess.returnSource;
      const s = findStructure(park, structId);
      session = null;

      state.itemRotation = origRot;
      if (returnSource === 'move' && s) {
        setTool({ kind: 'relocate', movingGate: false, structureId: s.id });
        state.ghost = { tile: { x: s.x, y: s.y }, edge: null, valid: true, reason: 'ok' };
        if (typeof updateHud === 'function') updateHud();
      } else {
        setTool({ kind: 'inspect' });
        if (s && typeof setInspector === 'function') {
          setInspector({ kind: 'structure', id: s.id });
        }
      }

      if (typeof triggerHaptic === 'function') triggerHaptic('light');
      if (typeof showToast === 'function') showToast('Rotation cancelled — original orientation kept.');
      return {
        cancelled: true,
        rotation: origRot,
        x: s ? s.x : activeSess.originX,
        y: s ? s.y : activeSess.originY,
        returnSource
      };
    }

    function getToolbarViewState() {
      const park = getPark();
      const state = getState();
      const tool = state.tool;
      if (tool && tool.kind === 'rotate' && tool.structureId) {
        const s = findStructure(park, tool.structureId);
        const rotValid = session ? !!session.valid : (state.ghost ? !!state.ghost.valid : true);
        const reason = session ? session.reason : (state.ghost ? state.ghost.reason : 'ok');
        const itemLabel = s
          ? ((catalog.STRUCTURES && catalog.STRUCTURES[s.type] && catalog.STRUCTURES[s.type].short) || s.type)
          : 'Object';
        return {
          mode: 'rotate',
          visible: true,
          blocked: !rotValid,
          text: rotValid
            ? `ROTATE: ${itemLabel} — Tap Object or Arrows`
            : (reason === 'outside_bounds'
              ? `BLOCKED: ${itemLabel} extends outside park — rotate or cancel`
              : `BLOCKED: ${itemLabel} collides — rotate to a clear spot`),
          showRotateButtons: true,
          showCancel: true,
          doneText: '✓ Done',
          donePrimary: true,
          doneDisabled: !rotValid
        };
      }
      return null;
    }

    return {
      isActive,
      getSession,
      evaluatePlacement,
      open,
      step,
      confirm,
      cancel,
      clearSessionIfToolLeft,
      getToolbarViewState
    };
  }

  B.RotationController = {
    normalizeRotation,
    evaluateStructurePlacement,
    getInvalidReasonMessage,
    createSessionController
  };
})();
