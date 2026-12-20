(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  const PLOT_SIZE = 12;
  const WORLD_SIZE = 36;
  const TILE_W = 64;
  const TILE_H = 32;
  const BASE_3D_SCALE = 48.0;
  const CAMERA_DIST = 26.0;
  const MIN_PITCH = 14;
  const MAX_PITCH = 72;
  const DEFAULT_PITCH = 38;
  const EYE_LEVEL_PITCH = 18;
  const PIVOT_X = 18;
  const PIVOT_Y = 18;
  const SQRT1_2 = 0.70710678;

  const tileKey = (x, y) => `${x},${y}`;
  const edgeKey = (x, y, horiz) => `${x},${y},${horiz ? 'H' : 'V'}`;

  const IsoMath = {
    PLOT_SIZE,
    WORLD_SIZE,
    BASE_3D_SCALE,
    CAMERA_DIST,
    MIN_PITCH,
    MAX_PITCH,
    DEFAULT_PITCH,
    EYE_LEVEL_PITCH,
    tileKey,
    edgeKey,

    clampPitch(p) {
      const val = typeof p === 'number' && !Number.isNaN(p) ? p : DEFAULT_PITCH;
      return Math.max(MIN_PITCH, Math.min(MAX_PITCH, val));
    },

    rotateWorld(wx, wy, deg) {
      const rad = (deg * Math.PI) / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const dx = wx - PIVOT_X;
      const dy = wy - PIVOT_Y;
      return [PIVOT_X + dx * c - dy * s, PIVOT_Y + dx * s + dy * c];
    },

    unrotateWorld(rx, ry, deg) {
      return this.rotateWorld(rx, ry, -deg);
    },

    worldToEye(wx, wy, wz, cam) {
      const [rx, ry] = this.rotateWorld(wx, wy, cam.rotationDegrees || 0);
      const dx = rx - PIVOT_X;
      const dy = ry - PIVOT_Y;
      const pitchRad = (this.clampPitch(cam.pitchDegrees) * Math.PI) / 180;
      const sinP = Math.sin(pitchRad);
      const cosP = Math.cos(pitchRad);
      const u = (dx - dy) * SQRT1_2;
      const v = (dx + dy) * SQRT1_2;
      const pu = u - (cam.centerIsoX || 0) / BASE_3D_SCALE;
      const pv = v - (cam.centerIsoY || 0) / BASE_3D_SCALE;
      const eyeX = pu;
      const eyeY = -pv * sinP + wz * cosP;
      const eyeDepth = CAMERA_DIST - pv * cosP - wz * sinP;
      return [eyeX, eyeY, eyeDepth];
    },

    worldToScreen(wx, wy, wz, cam, viewW, viewH) {
      const [eyeX, eyeY, eyeDepth] = this.worldToEye(wx, wy, wz, cam);
      const focal = CAMERA_DIST * BASE_3D_SCALE * (cam.zoom || 1);
      const safeDepth = Math.max(2.6, eyeDepth);
      const persp = focal / safeDepth;
      return {
        x: viewW * 0.5 + eyeX * persp,
        y: viewH * 0.5 - eyeY * persp,
        depth: eyeDepth
      };
    },

    perspectiveScale(wx, wy, wz, cam) {
      const [, , eyeDepth] = this.worldToEye(wx, wy, wz, cam);
      return (CAMERA_DIST / Math.max(2.6, eyeDepth)) * (cam.zoom || 1);
    },

    horizonY(cam, viewH) {
      const pitchRad = (this.clampPitch(cam.pitchDegrees) * Math.PI) / 180;
      const focal = CAMERA_DIST * BASE_3D_SCALE * (cam.zoom || 1);
      return viewH * 0.5 - focal * Math.tan(pitchRad);
    },

    screenToWorld(sx, sy, cam, viewW, viewH) {
      const pitchRad = (this.clampPitch(cam.pitchDegrees) * Math.PI) / 180;
      const sinP = Math.sin(pitchRad);
      const cosP = Math.cos(pitchRad);
      const focal = CAMERA_DIST * BASE_3D_SCALE * (cam.zoom || 1);

      const nx = (sx - viewW * 0.5) / focal;
      const ny = (viewH * 0.5 - sy) / focal;
      const denom = Math.min(-0.04, ny * cosP - sinP);
      const pv = (ny * CAMERA_DIST) / denom;
      const pu = nx * (CAMERA_DIST - pv * cosP);

      const u = pu + (cam.centerIsoX || 0) / BASE_3D_SCALE;
      const v = pv + (cam.centerIsoY || 0) / BASE_3D_SCALE;
      const rx = (u + v) * SQRT1_2 + PIVOT_X;
      const ry = (v - u) * SQRT1_2 + PIVOT_Y;
      const [wx, wy] = this.unrotateWorld(rx, ry, cam.rotationDegrees || 0);
      return { x: wx, y: wy };
    },

    cameraFocusWorld(cam) {
      const u = (cam.centerIsoX || 0) / BASE_3D_SCALE;
      const v = (cam.centerIsoY || 0) / BASE_3D_SCALE;
      const rx = (u + v) * SQRT1_2 + PIVOT_X;
      const ry = (v - u) * SQRT1_2 + PIVOT_Y;
      return this.unrotateWorld(rx, ry, cam.rotationDegrees || 0);
    },

    setCameraFocusWorld(cam, wx, wy) {
      const [rx, ry] = this.rotateWorld(wx, wy, cam.rotationDegrees || 0);
      const dx = rx - PIVOT_X;
      const dy = ry - PIVOT_Y;
      cam.centerIsoX = (dx - dy) * SQRT1_2 * BASE_3D_SCALE;
      cam.centerIsoY = (dx + dy) * SQRT1_2 * BASE_3D_SCALE;
    },

    rotateAroundFocus(cam, nextRotationDegrees) {
      const [fx, fy] = this.cameraFocusWorld(cam);
      cam.rotationDegrees = ((nextRotationDegrees % 360) + 360) % 360;
      this.setCameraFocusWorld(cam, fx, fy);
    },

    /**
     * Produces a column-major 4x4 WebGL View-Projection matrix that matches worldToScreen()
     * pixel-for-pixel so hardware WebGL 3D meshes and 2D HUD overlays stay 100% locked together.
     */
    getGLViewProjMatrix(cam, viewW, viewH) {
      const yawRad = ((cam.rotationDegrees || 0) * Math.PI) / 180;
      const cy = Math.cos(yawRad);
      const sy = Math.sin(yawRad);
      const pitchRad = (this.clampPitch(cam.pitchDegrees) * Math.PI) / 180;
      const sinP = Math.sin(pitchRad);
      const cosP = Math.cos(pitchRad);

      const tx = (cam.centerIsoX || 0) / BASE_3D_SCALE;
      const ty = (cam.centerIsoY || 0) / BASE_3D_SCALE;
      const focal = CAMERA_DIST * BASE_3D_SCALE * (cam.zoom || 1);
      const sx = focal / (viewW * 0.5);
      const syScale = focal / (viewH * 0.5);

      // u = (dx*(cy - sy) - dy*(sy + cy)) * SQRT1_2
      // v = (dx*(cy + sy) + dy*(cy - sy)) * SQRT1_2
      const ux = (cy - sy) * SQRT1_2;
      const uy = -(cy + sy) * SQRT1_2;
      const vx = (cy + sy) * SQRT1_2;
      const vy = (cy - sy) * SQRT1_2;

      const u0 = -PIVOT_X * ux - PIVOT_Y * uy - tx;
      const v0 = -PIVOT_X * vx - PIVOT_Y * vy - ty;

      // eyeX = ux*wx + uy*wy + u0
      // eyeY = -sinP*vx*wx - sinP*vy*wy + cosP*wz - sinP*v0
      // eyeD = -cosP*vx*wx - cosP*vy*wy - sinP*wz + (CAMERA_DIST - cosP*v0)
      const exX = ux, exY = uy, exZ = 0, exW = u0;
      const eyX = -sinP * vx, eyY = -sinP * vy, eyZ = cosP, eyW = -sinP * v0;
      const edX = -cosP * vx, edY = -cosP * vy, edZ = -sinP, edW = CAMERA_DIST - cosP * v0;

      const near = 1.0;
      const far = 140.0;
      const zA = (far + near) / (far - near);
      const zB = (-2.0 * far * near) / (far - near);

      // clipX = sx * eyeX
      // clipY = syScale * eyeY
      // clipZ = zA * eyeD + zB
      // clipW = eyeD
      return new Float32Array([
        // Column 0 (wx)
        sx * exX, syScale * eyX, zA * edX, edX,
        // Column 1 (wy)
        sx * exY, syScale * eyY, zA * edY, edY,
        // Column 2 (wz)
        sx * exZ, syScale * eyZ, zA * edZ, edZ,
        // Column 3 (1)
        sx * exW, syScale * eyW, zA * edW + zB, edW
      ]);
    },

    depthKey(wx, wy, deg) {
      const [rx, ry] = this.rotateWorld(wx, wy, deg);
      return rx + ry;
    },

    facingVector(rot) {
      const r = ((rot % 4) + 4) % 4;
      if (r === 0) return [0, 1];
      if (r === 1) return [1, 0];
      if (r === 2) return [0, -1];
      return [-1, 0];
    },

    edgeEndpoints(edge) {
      if (edge.horizontal) {
        return [[edge.x, edge.y], [edge.x + 1, edge.y]];
      }
      return [[edge.x, edge.y], [edge.x, edge.y + 1]];
    },

    nearestEdge(wx, wy) {
      const tx = Math.floor(wx);
      const ty = Math.floor(wy);
      const fx = wx - tx;
      const fy = wy - ty;
      const dTop = fy;
      const dBot = 1 - fy;
      const dLeft = fx;
      const dRight = 1 - fx;
      const m = Math.min(dTop, dBot, dLeft, dRight);
      if (m === dTop) return { x: tx, y: ty, horizontal: true };
      if (m === dBot) return { x: tx, y: ty + 1, horizontal: true };
      if (m === dLeft) return { x: tx, y: ty, horizontal: false };
      return { x: tx + 1, y: ty, horizontal: false };
    }
  };

  function isTileOwned(park, x, y) {
    if (x < 0 || y < 0 || x >= WORLD_SIZE || y >= WORLD_SIZE) return false;
    const px = Math.floor(x / PLOT_SIZE);
    const py = Math.floor(y / PLOT_SIZE);
    return park.ownedPlots.some((p) => p.px === px && p.py === py);
  }

  function isBoundaryEdgeTile(park, x, y) {
    if (!isTileOwned(park, x, y)) return false;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    return dirs.some(([dx, dy]) => !isTileOwned(park, x + dx, y + dy));
  }

  const ENTRANCE_OUTWARD_DIRS = [
    [0, 1],   // 0 = South (+Y), spans 2x1 along X
    [-1, 0],  // 1 = West (-X), spans 1x2 along Y
    [0, -1],  // 2 = North (-Y), spans 2x1 along X
    [1, 0]    // 3 = East (+X), spans 1x2 along Y
  ];

  function normalizeEntranceRotation(rot) {
    const n = Number.isFinite(rot) ? Math.trunc(rot) : 0;
    return ((n % 4) + 4) % 4;
  }

  function entranceFootprint(entranceTile) {
    if (!entranceTile || !Number.isFinite(entranceTile.x) || !Number.isFinite(entranceTile.y)) {
      return {
        x: 17,
        y: 23,
        rotation: 0,
        width: 1,
        w: 1,
        h: 1,
        tiles: [{ x: 17, y: 23 }],
        centerX: 17.5,
        centerY: 23.5,
        outward: [0, 1],
        inward: [0, -1]
      };
    }
    const x = Math.trunc(entranceTile.x);
    const y = Math.trunc(entranceTile.y);
    const rotation = normalizeEntranceRotation(entranceTile.rotation);
    const width = entranceTile.width === 2 ? 2 : 1;
    const isVert = rotation === 1 || rotation === 3;
    const w = (width === 2 && !isVert) ? 2 : 1;
    const h = (width === 2 && isVert) ? 2 : 1;
    const tiles = [{ x, y }];
    if (width === 2) {
      tiles.push(isVert ? { x, y: y + 1 } : { x: x + 1, y });
    }
    const [outDx, outDy] = ENTRANCE_OUTWARD_DIRS[rotation];
    return {
      x,
      y,
      rotation,
      width,
      w,
      h,
      tiles,
      centerX: x + w * 0.5,
      centerY: y + h * 0.5,
      outward: [outDx, outDy],
      inward: [-outDx || 0, -outDy || 0]
    };
  }

  function isEntranceTile(park, tx, ty, entranceOverride) {
    const ent = entranceOverride !== undefined ? entranceOverride : (park && park.entranceTile);
    if (!ent) return false;
    const fp = entranceFootprint(ent);
    for (let i = 0; i < fp.tiles.length; i++) {
      if (fp.tiles[i].x === tx && fp.tiles[i].y === ty) return true;
    }
    return false;
  }

  function _edgeBetweenTiles(x1, y1, x2, y2) {
    if (x2 === x1 && y2 === y1 + 1) return edgeKey(x1, y1 + 1, true);
    if (x2 === x1 && y2 === y1 - 1) return edgeKey(x1, y1, true);
    if (x2 === x1 + 1 && y2 === y1) return edgeKey(x1 + 1, y1, false);
    if (x2 === x1 - 1 && y2 === y1) return edgeKey(x1, y1, false);
    return null;
  }

  function validateEntrancePlacement(park, catalog, x, y, rotation, width = 2) {
    const rot = normalizeEntranceRotation(rotation);
    const wVal = width === 1 ? 1 : 2;
    const fp = entranceFootprint({ x, y, rotation: rot, width: wVal });
    const [outDx, outDy] = fp.outward;

    // 1. Every tile must be owned and lie on the same outer boundary facing outward
    for (let i = 0; i < fp.tiles.length; i++) {
      const t = fp.tiles[i];
      if (!isTileOwned(park, t.x, t.y)) {
        return { valid: false, reason: 'outside_bounds', ...fp };
      }
      if (isTileOwned(park, t.x + outDx, t.y + outDy)) {
        return { valid: false, reason: 'outside_bounds', ...fp };
      }
    }

    // 2. Neither tile may overlap any placed structure footprint
    const structures = (park && Array.isArray(park.structures)) ? park.structures : [];
    const blockedEquipTiles = new Set();
    for (let si = 0; si < structures.length; si++) {
      const s = structures[si];
      if (!s || !catalog || !catalog.STRUCTURES || !catalog.STRUCTURES[s.type]) continue;
      const sz = structSize(s, catalog);
      const layout = getWaitingAreaLayout(s, catalog);
      for (let i = 0; i < fp.tiles.length; i++) {
        const t = fp.tiles[i];
        if (t.x >= s.x && t.x < s.x + sz.w && t.y >= s.y && t.y < s.y + sz.h) {
          return { valid: false, reason: 'overlap', ...fp };
        }
      }
      for (let dx = 0; dx < sz.w; dx++) {
        for (let dy = 0; dy < sz.h; dy++) {
          const tk = tileKey(s.x + dx, s.y + dy);
          if (!layout || !layout.waitKeySet.has(tk)) {
            blockedEquipTiles.add(tk);
          }
        }
      }
    }

    // 3. Shared internal edge between the two entrance tiles must not have a solid fence
    const fences = (park && park.fences) ? park.fences : null;
    if (fences && fp.tiles.length === 2) {
      const sharedEk = _edgeBetweenTiles(fp.tiles[0].x, fp.tiles[0].y, fp.tiles[1].x, fp.tiles[1].y);
      if (sharedEk && fences[sharedEk] && !fences[sharedEk].isGate) {
        return { valid: false, reason: 'fence_overlap', ...fp };
      }
    }

    // 4. Entrance must remain accessible into owned park space (at least one unblocked walkable step)
    const fpSet = new Set(fp.tiles.map((t) => tileKey(t.x, t.y)));
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let hasAccessibleExit = false;
    for (let i = 0; i < fp.tiles.length && !hasAccessibleExit; i++) {
      const t = fp.tiles[i];
      for (let d = 0; d < dirs.length; d++) {
        const nx = t.x + dirs[d][0];
        const ny = t.y + dirs[d][1];
        const nk = tileKey(nx, ny);
        if (fpSet.has(nk)) continue;
        if (!isTileOwned(park, nx, ny)) continue;
        if (blockedEquipTiles.has(nk)) continue;
        const ek = _edgeBetweenTiles(t.x, t.y, nx, ny);
        if (fences && ek && fences[ek] && !fences[ek].isGate) continue;
        hasAccessibleExit = true;
        break;
      }
    }
    if (!hasAccessibleExit) {
      return { valid: false, reason: 'inaccessible', ...fp };
    }

    return { valid: true, reason: 'ok', ...fp };
  }

  function resolveEntrancePlacement(park, catalog, tx, ty, opts = {}) {
    const ix = Math.trunc(tx);
    const iy = Math.trunc(ty);
    const width = opts.width === 1 ? 1 : 2;
    const prevRot = Number.isFinite(opts.previousRotation) ? normalizeEntranceRotation(opts.previousRotation) : null;
    const prefRot = Number.isFinite(opts.preferredRotation) ? normalizeEntranceRotation(opts.preferredRotation) : null;

    if (!park || !isTileOwned(park, ix, iy)) {
      const fallbackRot = prefRot !== null ? prefRot : (prevRot !== null ? prevRot : 0);
      const fp = entranceFootprint({ x: ix, y: iy, rotation: fallbackRot, width });
      return {
        valid: false,
        reason: 'outside_bounds',
        clamped: false,
        hoverTile: { x: ix, y: iy },
        validCandidates: [],
        ...fp
      };
    }

    const exposedRots = [];
    for (let r = 0; r < 4; r++) {
      const [outDx, outDy] = ENTRANCE_OUTWARD_DIRS[r];
      if (!isTileOwned(park, ix + outDx, iy + outDy)) {
        exposedRots.push(r);
      }
    }

    if (exposedRots.length === 0) {
      const fallbackRot = prefRot !== null ? prefRot : (prevRot !== null ? prevRot : 0);
      const fp = entranceFootprint({ x: ix, y: iy, rotation: fallbackRot, width });
      return {
        valid: false,
        reason: 'outside_bounds',
        clamped: false,
        hoverTile: { x: ix, y: iy },
        validCandidates: [],
        ...fp
      };
    }

    const candidates = [];
    for (let i = 0; i < exposedRots.length; i++) {
      const rot = exposedRots[i];
      const [outDx, outDy] = ENTRANCE_OUTWARD_DIRS[rot];
      const isVert = rot === 1 || rot === 3;
      const spanDx = isVert ? 0 : 1;
      const spanDy = isVert ? 1 : 0;

      let ax = ix;
      let ay = iy;
      let clamped = false;

      if (width === 2) {
        const secondX = ix + spanDx;
        const secondY = iy + spanDy;
        const secondOnSameBoundary = isTileOwned(park, secondX, secondY) && !isTileOwned(park, secondX + outDx, secondY + outDy);
        if (!secondOnSameBoundary) {
          const clampX = ix - spanDx;
          const clampY = iy - spanDy;
          const clampOnSameBoundary = isTileOwned(park, clampX, clampY) && !isTileOwned(park, clampX + outDx, clampY + outDy);
          if (clampOnSameBoundary) {
            ax = clampX;
            ay = clampY;
            clamped = true;
          }
        }
      }

      const check = validateEntrancePlacement(park, catalog, ax, ay, rot, width);
      candidates.push({ ...check, clamped });
    }

    const validCandidates = candidates.filter((c) => c.valid);
    let chosen = null;

    if (validCandidates.length > 0) {
      if (prefRot !== null) {
        chosen = validCandidates.find((c) => c.rotation === prefRot) || null;
      }
      if (!chosen && validCandidates.length === 1) {
        chosen = validCandidates[0];
      }
      if (!chosen) {
        // Priority 1: Strongest adjacent path connection (inward path tiles weighted highest)
        const pathTiles = (park && park.pathTiles) ? park.pathTiles : {};
        const scored = validCandidates.map((c) => {
          const [inDx, inDy] = c.inward;
          const isVert = c.rotation === 1 || c.rotation === 3;
          const spanDx = isVert ? 0 : 1;
          const spanDy = isVert ? 1 : 0;
          let pathScore = 0;
          for (let ti = 0; ti < c.tiles.length; ti++) {
            const t = c.tiles[ti];
            if (pathTiles[tileKey(t.x + inDx, t.y + inDy)]) pathScore += 2;
            if (pathTiles[tileKey(t.x, t.y)]) pathScore += 1;
          }
          const first = c.tiles[0];
          const last = c.tiles[c.tiles.length - 1];
          if (pathTiles[tileKey(first.x - spanDx, first.y - spanDy)]) pathScore += 0.5;
          if (pathTiles[tileKey(last.x + spanDx, last.y + spanDy)]) pathScore += 0.5;
          return { c, pathScore };
        });
        const maxPath = Math.max(...scored.map((s) => s.pathScore));
        let tied = scored.filter((s) => s.pathScore === maxPath).map((s) => s.c);

        // Priority 2: Pointer approach direction inside tile (only when clearly closer to one exposed edge)
        if (tied.length > 1 && Number.isFinite(opts.worldX) && Number.isFinite(opts.worldY)) {
          const fx = opts.worldX - ix;
          const fy = opts.worldY - iy;
          if (fx >= -0.25 && fx <= 1.25 && fy >= -0.25 && fy <= 1.25) {
            const withDist = tied.map((c) => {
              const dist = c.rotation === 0
                ? Math.abs(1 - fy)
                : c.rotation === 1
                  ? Math.abs(fx)
                  : c.rotation === 2
                    ? Math.abs(fy)
                    : Math.abs(1 - fx);
              return { c, dist };
            }).sort((a, b) => a.dist - b.dist);
            if (withDist.length >= 2 && (withDist[1].dist - withDist[0].dist) > 0.08) {
              tied = [withDist[0].c];
            }
          }
        }

        // Priority 3: Preserve previous preview orientation to prevent flickering
        if (tied.length > 1 && prevRot !== null) {
          const prevMatch = tied.find((c) => c.rotation === prevRot);
          if (prevMatch) tied = [prevMatch];
        }

        // Priority 4: Deterministic canonical order (S, W, N, E)
        chosen = tied[0];
      }
    } else {
      chosen = (prefRot !== null && candidates.find((c) => c.rotation === prefRot))
        || (prevRot !== null && candidates.find((c) => c.rotation === prevRot))
        || candidates[0];
    }

    return {
      ...chosen,
      hoverTile: { x: ix, y: iy },
      validCandidates: validCandidates.map((c) => ({
        x: c.x,
        y: c.y,
        rotation: c.rotation,
        width: c.width,
        w: c.w,
        h: c.h,
        tiles: c.tiles,
        clamped: c.clamped
      }))
    };
  }

  function structSize(s, catalog) {
    const def = catalog.STRUCTURES[s.type];
    const swap = s.rotation % 2 === 1;
    return {
      w: swap ? def.h : def.w,
      h: swap ? def.w : def.h
    };
  }

  function rotateLocalTile(lx, ly, baseW, baseH, rot) {
    const r = ((rot % 4) + 4) % 4;
    if (r === 1) return [baseH - 1 - ly, lx];
    if (r === 2) return [baseW - 1 - lx, baseH - 1 - ly];
    if (r === 3) return [ly, baseW - 1 - lx];
    return [lx, ly];
  }

  function rotateDirVec(dx, dy, rot) {
    const r = ((rot % 4) + 4) % 4;
    if (r === 1) return [-dy || 0, dx || 0];
    if (r === 2) return [-dx || 0, -dy || 0];
    if (r === 3) return [dy || 0, -dx || 0];
    return [dx || 0, dy || 0];
  }

  /**
   * Computes exact rotated tile layout for any attraction with a built-in waiting area.
   * Returns null for non-ride structures (amenities/concessions) so their behavior stays unchanged.
   */
  function getWaitingAreaLayout(s, catalog) {
    if (!s || !catalog || !catalog.STRUCTURES) return null;
    const def = catalog.STRUCTURES[s.type];
    if (!def || !def.waitingArea) return null;
    const wa = def.waitingArea;
    const rot = (((typeof s.rotation === 'number' ? Math.trunc(s.rotation) : 0) % 4) + 4) % 4;
    const baseW = def.w;
    const baseH = def.h;
    const equipTiles = [];
    const waitTiles = [];
    const waitKeySet = new Set();

    const isWaitLocal = (lx, ly) => {
      if (wa.side === 'E') return lx === baseW - 1;
      return ly === baseH - 1;
    };

    // Enumerate waiting tiles in canonical entry -> exit order
    if (wa.side === 'E') {
      for (let ly = 0; ly < baseH; ly++) {
        const [rx, ry] = rotateLocalTile(baseW - 1, ly, baseW, baseH, rot);
        const wx = s.x + rx;
        const wy = s.y + ry;
        waitTiles.push({ x: wx, y: wy, lx: baseW - 1, ly });
        waitKeySet.add(tileKey(wx, wy));
      }
    } else {
      for (let lx = 0; lx < baseW; lx++) {
        const [rx, ry] = rotateLocalTile(lx, baseH - 1, baseW, baseH, rot);
        const wx = s.x + rx;
        const wy = s.y + ry;
        waitTiles.push({ x: wx, y: wy, lx, ly: baseH - 1 });
        waitKeySet.add(tileKey(wx, wy));
      }
    }

    for (let lx = 0; lx < baseW; lx++) {
      for (let ly = 0; ly < baseH; ly++) {
        if (isWaitLocal(lx, ly)) continue;
        const [rx, ry] = rotateLocalTile(lx, ly, baseW, baseH, rot);
        equipTiles.push({ x: s.x + rx, y: s.y + ry, lx, ly });
      }
    }

    const boundsOf = (tiles) => {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const t of tiles) {
        if (t.x < minX) minX = t.x;
        if (t.y < minY) minY = t.y;
        if (t.x > maxX) maxX = t.x;
        if (t.y > maxY) maxY = t.y;
      }
      return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    };

    const equipBox = boundsOf(equipTiles);
    const waitBox = boundsOf(waitTiles);
    const outDir = wa.side === 'E' ? rotateDirVec(1, 0, rot) : rotateDirVec(0, 1, rot);
    const entryTile = waitTiles[0];
    const exitTile = waitTiles[waitTiles.length - 1];

    // Viewing spot where an owner stands inside the waiting strip while their dog rides
    const viewIdx = waitTiles.length >= 3 ? Math.floor(waitTiles.length / 2) : 0;
    const viewTile = waitTiles[viewIdx];

    return {
      rot,
      side: wa.side,
      style: wa.style || 'compact',
      baseQueueCap: wa.baseQueueCap || 4,
      upgradeCosts: wa.upgradeCosts || [140, 260],
      equipTiles,
      waitTiles,
      waitKeySet,
      equipBox,
      waitBox,
      outDir,
      entryTile,
      exitTile,
      viewTile
    };
  }

  function buildNavCache(park, catalog) {
    const owned = new Set();
    for (const p of park.ownedPlots) {
      const bx = p.px * PLOT_SIZE;
      const by = p.py * PLOT_SIZE;
      for (let dx = 0; dx < PLOT_SIZE; dx++) {
        for (let dy = 0; dy < PLOT_SIZE; dy++) {
          owned.add(tileKey(bx + dx, by + dy));
        }
      }
    }

    const occupied = new Set();
    const blockedWalkTiles = new Set();
    const structByTile = new Map();
    const waitingAreaByTile = new Map();
    const waitingLayoutByStruct = new Map();

    for (const s of park.structures) {
      const { w, h } = structSize(s, catalog);
      const layout = getWaitingAreaLayout(s, catalog);
      if (layout) waitingLayoutByStruct.set(s.id, layout);
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 0; dy < h; dy++) {
          const tx = s.x + dx;
          const ty = s.y + dy;
          const k = tileKey(tx, ty);
          occupied.add(k);
          structByTile.set(k, s);
          if (layout && layout.waitKeySet.has(k)) {
            waitingAreaByTile.set(k, s.id);
          } else {
            blockedWalkTiles.add(k);
          }
        }
      }
    }

    const blockedEdges = new Set();
    for (const [k, seg] of Object.entries(park.fences)) {
      if (!seg.isGate) blockedEdges.add(k);
    }

    const isWalkable = (x, y) => {
      const k = tileKey(x, y);
      return owned.has(k) && !blockedWalkTiles.has(k);
    };

    const edgeBetween = (x1, y1, x2, y2) => {
      if (x2 === x1 && y2 === y1 + 1) return edgeKey(x1, y1 + 1, true);
      if (x2 === x1 && y2 === y1 - 1) return edgeKey(x1, y1, true);
      if (x2 === x1 + 1 && y2 === y1) return edgeKey(x1 + 1, y1, false);
      if (x2 === x1 - 1 && y2 === y1) return edgeKey(x1, y1, false);
      return null;
    };

    const canStep = (x1, y1, x2, y2) => {
      if (!isWalkable(x2, y2)) return false;
      const ek = edgeBetween(x1, y1, x2, y2);
      return !ek || !blockedEdges.has(ek);
    };

    // BFS reachability from all entrance footprint tiles
    const reachable = new Set();
    const entFp = entranceFootprint(park.entranceTile);
    const q = [];
    for (let i = 0; i < entFp.tiles.length; i++) {
      const et = entFp.tiles[i];
      if (isWalkable(et.x, et.y)) {
        const etk = tileKey(et.x, et.y);
        if (!reachable.has(etk)) {
          reachable.add(etk);
          q.push([et.x, et.y]);
        }
      }
    }
    if (q.length > 0) {
      let head = 0;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (head < q.length) {
        const [cx, cy] = q[head++];
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          const nk = tileKey(nx, ny);
          if (!reachable.has(nk) && canStep(cx, cy, nx, ny)) {
            reachable.add(nk);
            q.push([nx, ny]);
          }
        }
      }
    }

    // Detect blocked structures (no reachable walkable waiting/interaction tile)
    const blockedStructureIds = new Set();
    const interactionTilesByStruct = new Map();
    for (const s of park.structures) {
      const layout = waitingLayoutByStruct.get(s.id);
      const tiles = [];
      const seen = new Set();

      if (layout) {
        // Attractions with a built-in walkable waiting area use reachable waiting-strip tiles directly!
        for (const wt of layout.waitTiles) {
          const tk = tileKey(wt.x, wt.y);
          if (reachable.has(tk) && !seen.has(tk)) {
            seen.add(tk);
            tiles.push({ x: wt.x, y: wt.y });
          }
        }
      } else {
        const { w, h } = structSize(s, catalog);
        for (let dx = -1; dx <= w; dx++) {
          for (let dy = -1; dy <= h; dy++) {
            if (dx >= 0 && dx < w && dy >= 0 && dy < h) continue;
            if ((dx === -1 || dx === w) && (dy === -1 || dy === h)) continue; // 4-way edges only
            const tx = s.x + dx;
            const ty = s.y + dy;
            const tk = tileKey(tx, ty);
            if (seen.has(tk)) continue;
            // Ensure no solid fence directly separates this interaction tile from the structure tile it touches
            const adjX = Math.max(s.x, Math.min(s.x + w - 1, tx));
            const adjY = Math.max(s.y, Math.min(s.y + h - 1, ty));
            const ek = edgeBetween(tx, ty, adjX, adjY);
            if (ek && blockedEdges.has(ek)) continue;
            if (reachable.has(tk)) {
              seen.add(tk);
              tiles.push({ x: tx, y: ty });
            }
          }
        }
      }
      interactionTilesByStruct.set(s.id, tiles);
      if (tiles.length === 0) blockedStructureIds.add(s.id);
    }

    return {
      owned,
      occupied,
      blockedWalkTiles,
      structByTile,
      waitingAreaByTile,
      waitingLayoutByStruct,
      blockedEdges,
      reachable,
      blockedStructureIds,
      interactionTilesByStruct,
      isWalkable,
      canStep,
      edgeBetween
    };
  }

  function findPath(cache, park, startX, startY, goals) {
    if (!goals || goals.length === 0) return null;
    const goalSet = new Set(goals.map((g) => tileKey(g.x, g.y)));
    const startK = tileKey(startX, startY);
    if (goalSet.has(startK)) return [{ x: startX, y: startY }];
    if (!cache.isWalkable(startX, startY)) return null;

    const hEst = (x, y) => {
      let best = 9999;
      for (const g of goals) {
        const d = Math.abs(x - g.x) + Math.abs(y - g.y);
        if (d < best) best = d;
      }
      return best * 0.55;
    };

    const gScore = new Map([[startK, 0]]);
    const cameFrom = new Map();
    const open = [{ x: startX, y: startY, k: startK, f: hEst(startX, startY) }];
    const closed = new Set();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    let iterations = 0;

    while (open.length > 0 && iterations++ < 750) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const cur = open.splice(bestIdx, 1)[0];
      if (goalSet.has(cur.k)) {
        const out = [{ x: cur.x, y: cur.y }];
        let k = cur.k;
        while (cameFrom.has(k)) {
          const prev = cameFrom.get(k);
          out.push({ x: prev.x, y: prev.y });
          k = prev.k;
        }
        out.reverse();
        return out;
      }
      if (closed.has(cur.k)) continue;
      closed.add(cur.k);
      const curG = gScore.get(cur.k) || 0;

      for (const [dx, dy] of dirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const nk = tileKey(nx, ny);
        if (closed.has(nk) || !cache.canStep(cur.x, cur.y, nx, ny)) continue;
        const pathTier = park.pathTiles[nk] || 0;
        const stepCost = pathTier > 0 ? Math.max(0.5, 0.72 - pathTier * 0.04) : 1.0;
        const ng = curG + stepCost;
        if (!gScore.has(nk) || ng < gScore.get(nk)) {
          gScore.set(nk, ng);
          cameFrom.set(nk, cur);
          open.push({ x: nx, y: ny, k: nk, f: ng + hEst(nx, ny) });
        }
      }
    }
    return null;
  }

  function findNearestReachable(cache, fx, fy) {
    let best = null;
    let bestDist = Infinity;
    for (const tk of cache.reachable) {
      const [xs, ys] = tk.split(',');
      const x = parseInt(xs, 10);
      const y = parseInt(ys, 10);
      const d = Math.hypot(x + 0.5 - fx, y + 0.5 - fy);
      if (d < bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
    return best;
  }

  function computePaddocks(park) {
    // Flood-fill regions separated by ALL fences/gates; any region strictly enclosed within owned plots & not containing entrance is a paddock
    const owned = new Set();
    for (const p of park.ownedPlots) {
      const bx = p.px * PLOT_SIZE;
      const by = p.py * PLOT_SIZE;
      for (let dx = 0; dx < PLOT_SIZE; dx++) {
        for (let dy = 0; dy < PLOT_SIZE; dy++) {
          owned.add(tileKey(bx + dx, by + dy));
        }
      }
    }
    const fenceKeys = new Set(Object.keys(park.fences));
    const edgeBetween = (x1, y1, x2, y2) => {
      if (x2 === x1 && y2 === y1 + 1) return edgeKey(x1, y1 + 1, true);
      if (x2 === x1 && y2 === y1 - 1) return edgeKey(x1, y1, true);
      if (x2 === x1 + 1 && y2 === y1) return edgeKey(x1 + 1, y1, false);
      if (x2 === x1 - 1 && y2 === y1) return edgeKey(x1, y1, false);
      return null;
    };

    const visited = new Set();
    const paddocks = [];
    const oldRules = new Map();
    for (const old of park.paddocks || []) {
      if (old.tiles && old.tiles[0]) oldRules.set(old.tiles[0], old.rule);
    }

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const tk of owned) {
      if (visited.has(tk)) continue;
      const [sx, sy] = tk.split(',').map(Number);
      const comp = [];
      const gateEdges = [];
      let minX = sx, maxX = sx, minY = sy, maxY = sy;
      let touchesExterior = false;
      let containsEntrance = false;
      const q = [[sx, sy]];
      visited.add(tk);
      let head = 0;
      while (head < q.length) {
        const [cx, cy] = q[head++];
        if (isEntranceTile(park, cx, cy)) containsEntrance = true;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        const ck = tileKey(cx, cy);
        comp.push(ck);
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          const ek = edgeBetween(cx, cy, nx, ny);
          if (fenceKeys.has(ek)) {
            if (park.fences[ek].isGate) gateEdges.push(ek);
            continue;
          }
          const nk = tileKey(nx, ny);
          if (!owned.has(nk)) {
            touchesExterior = true;
            continue;
          }
          if (!visited.has(nk)) {
            visited.add(nk);
            q.push([nx, ny]);
          }
        }
      }
      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const meetsMin2x3 = comp.length >= 6 && comp.length <= 220 && ((bw >= 2 && bh >= 3) || (bw >= 3 && bh >= 2));
      if (!touchesExterior && !containsEntrance && meetsMin2x3 && gateEdges.length > 0) {
        let rule = 'ALL_DOGS';
        for (const ct of comp) {
          if (oldRules.has(ct)) {
            rule = oldRules.get(ct);
            break;
          }
        }
        paddocks.push({
          id: 'pad_' + comp[0],
          tiles: comp,
          gateEdges: Array.from(new Set(gateEdges)),
          bounds: { width: bw, height: bh },
          rule
        });
      }
    }
    return paddocks;
  }

  function meetsMinEnclosureDims(tileCount, width, height) {
    return tileCount >= 6 && tileCount <= 220 && ((width >= 2 && height >= 3) || (width >= 3 && height >= 2));
  }

  /**
   * Evaluates whether a park satisfies the Fence-Before-Gate prerequisite:
   * - Already has at least one active enclosed paddock, OR
   * - Has a complete closed loop of solid fences enclosing a connected area >= 2x3 (or 3x2) tiles (>= 6 tiles), OR
   * - Has a 1-gap solid fence perimeter where placing a single gate closes a connected area >= 2x3 (or 3x2) tiles.
   * Also detects undersized closed/1-gap enclosures so the UI can give immediate corrective guidance.
   */
  function evaluateGatePrerequisite(park) {
    const defaultMsg = 'Build a connected fenced enclosure at least 2×3 tiles before placing an entrance gate.';
    if (!park || !park.ownedPlots) {
      return { unlocked: false, reason: 'no_park', solidFenceCount: 0, bestBounds: null, suggestedGateEdges: [], feedbackMessage: defaultMsg };
    }
    const fences = park.fences || {};
    const solidFenceKeys = new Set();
    for (const [ek, seg] of Object.entries(fences)) {
      if (seg && !seg.isGate) solidFenceKeys.add(ek);
    }
    const solidFenceCount = solidFenceKeys.size;

    if (Array.isArray(park.paddocks) && park.paddocks.length > 0) {
      return { unlocked: true, reason: 'existing_paddock', solidFenceCount, bestBounds: null, suggestedGateEdges: [], feedbackMessage: '' };
    }

    if (solidFenceCount < 3) {
      return { unlocked: false, reason: 'insufficient_fences', solidFenceCount, bestBounds: null, suggestedGateEdges: [], feedbackMessage: defaultMsg };
    }

    const owned = new Set();
    for (const p of park.ownedPlots) {
      const bx = p.px * PLOT_SIZE;
      const by = p.py * PLOT_SIZE;
      for (let dx = 0; dx < PLOT_SIZE; dx++) {
        for (let dy = 0; dy < PLOT_SIZE; dy++) {
          owned.add(tileKey(bx + dx, by + dy));
        }
      }
    }

    const edgeBetween = (x1, y1, x2, y2) => {
      if (x2 === x1 && y2 === y1 + 1) return edgeKey(x1, y1 + 1, true);
      if (x2 === x1 && y2 === y1 - 1) return edgeKey(x1, y1, true);
      if (x2 === x1 + 1 && y2 === y1) return edgeKey(x1 + 1, y1, false);
      if (x2 === x1 - 1 && y2 === y1) return edgeKey(x1, y1, false);
      return null;
    };

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const inspectRegions = (wallSet, extraWallKey) => {
      const visited = new Set();
      let validBounds = null;
      let largestSmall = null;
      for (const tk of owned) {
        if (visited.has(tk)) continue;
        const [sx, sy] = tk.split(',').map(Number);
        let compSize = 0;
        let minX = sx, maxX = sx, minY = sy, maxY = sy;
        let touchesExterior = false;
        let containsEntrance = false;
        const q = [[sx, sy]];
        visited.add(tk);
        let head = 0;
        while (head < q.length) {
          const [cx, cy] = q[head++];
          if (isEntranceTile(park, cx, cy)) containsEntrance = true;
          compSize += 1;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          for (const [dx, dy] of dirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            const ek = edgeBetween(cx, cy, nx, ny);
            if (wallSet.has(ek) || (extraWallKey && ek === extraWallKey)) {
              continue;
            }
            const nk = tileKey(nx, ny);
            if (!owned.has(nk)) {
              touchesExterior = true;
              continue;
            }
            if (!visited.has(nk)) {
              visited.add(nk);
              q.push([nx, ny]);
            }
          }
        }
        if (!touchesExterior && !containsEntrance && compSize > 0 && compSize <= 220) {
          const width = maxX - minX + 1;
          const height = maxY - minY + 1;
          const info = { width, height, count: compSize };
          if (meetsMinEnclosureDims(compSize, width, height)) {
            if (!validBounds || compSize > validBounds.count) {
              validBounds = info;
            }
          } else if (!largestSmall || compSize > largestSmall.count) {
            largestSmall = info;
          }
        }
      }
      return { validBounds, largestSmall };
    };

    // 1. Complete enclosed loop of solid fences
    const closedRes = inspectRegions(solidFenceKeys, null);
    if (closedRes.validBounds) {
      return {
        unlocked: true,
        reason: 'closed_loop',
        solidFenceCount,
        bestBounds: closedRes.validBounds,
        suggestedGateEdges: [],
        feedbackMessage: ''
      };
    }

    // 2. 1-gap perimeter: any open edge bridging two vertices already touched by solid fences
    const touchedVertices = new Set();
    for (const ek of solidFenceKeys) {
      const seg = fences[ek];
      if (!seg) continue;
      const x = seg.x;
      const y = seg.y;
      touchedVertices.add(`${x},${y}`);
      if (seg.horizontal) {
        touchedVertices.add(`${x + 1},${y}`);
      } else {
        touchedVertices.add(`${x},${y + 1}`);
      }
    }

    const candidateEdges = new Set();
    for (const vk of touchedVertices) {
      const [vx, vy] = vk.split(',').map(Number);
      if (touchedVertices.has(`${vx + 1},${vy}`)) {
        const hk = edgeKey(vx, vy, true);
        if (!solidFenceKeys.has(hk)) candidateEdges.add(hk);
      }
      if (touchedVertices.has(`${vx},${vy + 1}`)) {
        const vkEdge = edgeKey(vx, vy, false);
        if (!solidFenceKeys.has(vkEdge)) candidateEdges.add(vkEdge);
      }
    }

    const suggestedGateEdges = [];
    let bestValidBounds = null;
    let bestSmallBounds = closedRes.largestSmall;
    for (const cand of candidateEdges) {
      const candRes = inspectRegions(solidFenceKeys, cand);
      if (candRes.validBounds) {
        suggestedGateEdges.push(cand);
        if (!bestValidBounds || candRes.validBounds.count > bestValidBounds.count) {
          bestValidBounds = candRes.validBounds;
        }
      } else if (candRes.largestSmall && (!bestSmallBounds || candRes.largestSmall.count > bestSmallBounds.count)) {
        bestSmallBounds = candRes.largestSmall;
      }
    }

    if (suggestedGateEdges.length > 0) {
      return {
        unlocked: true,
        reason: 'one_gap_perimeter',
        solidFenceCount,
        bestBounds: bestValidBounds,
        suggestedGateEdges,
        feedbackMessage: ''
      };
    }

    if (bestSmallBounds) {
      return {
        unlocked: false,
        reason: 'too_small',
        solidFenceCount,
        bestBounds: bestSmallBounds,
        suggestedGateEdges: [],
        feedbackMessage: `Enclosure is ${bestSmallBounds.width}×${bestSmallBounds.height} — expand your connected fence to at least 2×3 tiles before placing a gate.`
      };
    }

    return {
      unlocked: false,
      reason: solidFenceCount < 9 ? 'insufficient_fences' : 'incomplete_enclosure',
      solidFenceCount,
      bestBounds: null,
      suggestedGateEdges: [],
      feedbackMessage: defaultMsg
    };
  }

  /**
   * Validates whether a fence or gate edge can be placed at `edge`:
   * 1. Must lie within world bounds and border at least one owned tile.
   * 2. Rejects duplicate same-tier/same-type edges (no double-charge).
   * 3. Rejects edges cutting through the interior of any multi-tile structure.
   * 4. For gates, requires gate prerequisite unlocked AND that the target edge
   *    belongs to or closes a valid >= 2x3 enclosed paddock.
   */
  function evaluateFenceEdgePlacement(park, catalog, edge, isGate, tier) {
    if (!park || !edge || !Number.isFinite(edge.x) || !Number.isFinite(edge.y)) {
      return { valid: false, reason: 'outside_bounds' };
    }
    const ex = Math.trunc(edge.x);
    const ey = Math.trunc(edge.y);
    const horiz = !!edge.horizontal;
    if (ex < 0 || ey < 0 || ex > WORLD_SIZE || ey > WORLD_SIZE) {
      return { valid: false, reason: 'outside_bounds' };
    }
    const adjA = horiz ? { x: ex, y: ey - 1 } : { x: ex - 1, y: ey };
    const adjB = { x: ex, y: ey };
    const ownsA = isTileOwned(park, adjA.x, adjA.y);
    const ownsB = isTileOwned(park, adjB.x, adjB.y);
    if (!ownsA && !ownsB) {
      return { valid: false, reason: 'outside_bounds' };
    }

    const ek = edgeKey(ex, ey, horiz);
    const fences = park.fences || {};
    const existing = fences[ek];
    if (existing && existing.tier === tier && !!existing.isGate === !!isGate) {
      return { valid: false, reason: 'already_same' };
    }

    // Reject cutting across interior edges of any multi-tile structure
    if (catalog && catalog.STRUCTURES) {
      for (const s of (park.structures || [])) {
        const sz = structSize(s, catalog);
        const insideA = adjA.x >= s.x && adjA.x < s.x + sz.w && adjA.y >= s.y && adjA.y < s.y + sz.h;
        const insideB = adjB.x >= s.x && adjB.x < s.x + sz.w && adjB.y >= s.y && adjB.y < s.y + sz.h;
        if (insideA && insideB) {
          return { valid: false, reason: 'cuts_structure' };
        }
      }
    }

    if (isGate) {
      const gateStatus = evaluateGatePrerequisite(park);
      if (!gateStatus.unlocked) {
        return { valid: false, reason: 'gate_locked', feedbackMessage: gateStatus.feedbackMessage };
      }
      // Verify placing a gate on THIS specific edge belongs to or closes a valid >= 2x3 paddock
      const testPark = {
        ...park,
        fences: {
          ...fences,
          [ek]: { x: ex, y: ey, horizontal: horiz, tier: tier || 1, isGate: true }
        }
      };
      const resultingPaddocks = computePaddocks(testPark);
      const touchesValidPaddock = resultingPaddocks.some(
        (p) => Array.isArray(p.gateEdges) && p.gateEdges.includes(ek)
      );
      if (!touchesValidPaddock) {
        return { valid: false, reason: 'off_enclosure' };
      }
    }

    return { valid: true, reason: 'ok', edgeKey: ek };
  }

  const SEATED_RIDES = new Set(['PUPPY_SLIDE', 'BARK_CAROUSEL', 'SPLASH_FLUME', 'PAW_COASTER']);
  const AGILITY_ATTRACTIONS = new Set(['AGILITY_RAMP', 'WEAVE_POLES', 'BALL_LAUNCHER', 'SPLASH_PAD']);

  function isSeatedRide(type) {
    return SEATED_RIDES.has(type);
  }

  function isAgilityAttraction(type) {
    return AGILITY_ATTRACTIONS.has(type);
  }

  function structureCapacity(s, catalog) {
    if (!s) return 1;
    const def = catalog && catalog.STRUCTURES ? catalog.STRUCTURES[s.type] : null;
    if (!def) return 3;
    const base = typeof def.cap === 'number' && def.cap > 0 ? def.cap : 3;
    return Math.max(1, base + Math.max(0, (s.tier || 1) - 1));
  }

  function tryNudgeWalkable(cache, curX, curY, dx, dy) {
    if (!cache || (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6)) return [curX, curY];
    const fromTx = Math.floor(curX);
    const fromTy = Math.floor(curY);
    const canMoveTo = (nx, ny) => {
      const ntx = Math.floor(nx);
      const nty = Math.floor(ny);
      if (!cache.isWalkable(ntx, nty)) return false;
      if (ntx === fromTx && nty === fromTy) return true;
      if (Math.abs(ntx - fromTx) + Math.abs(nty - fromTy) === 1) {
        return cache.canStep(fromTx, fromTy, ntx, nty);
      }
      // Diagonal corner check: require at least one orthogonal L-path open so nobody clips fence corners
      return (
        (cache.canStep(fromTx, fromTy, ntx, fromTy) && cache.canStep(ntx, fromTy, ntx, nty)) ||
        (cache.canStep(fromTx, fromTy, fromTx, nty) && cache.canStep(fromTx, nty, ntx, nty))
      );
    };
    const tx = curX + dx;
    const ty = curY + dy;
    if (canMoveTo(tx, ty)) return [tx, ty];
    if (Math.abs(dx) >= 1e-5 && canMoveTo(tx, curY)) return [tx, curY];
    if (Math.abs(dy) >= 1e-5 && canMoveTo(curX, ty)) return [curX, ty];
    return [curX, curY];
  }

  function computeQueueSlots(cache, park, structure, catalog, maxSlots = 8) {
    if (!cache || !structure) return [];
    const tiles = cache.interactionTilesByStruct.get(structure.id);
    if (!tiles || tiles.length === 0) return [];

    const layout = (cache.waitingLayoutByStruct && cache.waitingLayoutByStruct.get(structure.id)) ||
      getWaitingAreaLayout(structure, catalog);
    const { w, h } = structSize(structure, catalog);
    const structCx = layout ? (layout.equipBox.x + layout.equipBox.w * 0.5) : (structure.x + w * 0.5);
    const structCy = layout ? (layout.equipBox.y + layout.equipBox.h * 0.5) : (structure.y + h * 0.5);
    const entFp = entranceFootprint(park.entranceTile || { x: 17, y: 23 });

    const usedTileKeys = new Set();
    const chainTiles = [];
    let prefDir;

    if (layout) {
      // Built-in waiting area: fill reachable waiting-strip tiles FIRST (entry -> exit order)
      // keeping the exit tile clear for dog dismount whenever >= 3 waiting tiles exist!
      const reachableWaits = layout.waitTiles.filter((wt) => cache.reachable.has(tileKey(wt.x, wt.y)));
      if (reachableWaits.length === 0) return [];
      const queueWaits = reachableWaits.length >= 3
        ? reachableWaits.slice(0, reachableWaits.length - 1)
        : reachableWaits;
      for (const wt of queueWaits) {
        const tk = tileKey(wt.x, wt.y);
        if (!usedTileKeys.has(tk)) {
          usedTileKeys.add(tk);
          chainTiles.push({ x: wt.x, y: wt.y, inWaitingArea: true });
        }
      }
      // Reserve exit tile from overflow queueing when there are multiple waiting tiles so dogs exit unobstructed
      if (reachableWaits.length >= 3 && layout.exitTile) {
        usedTileKeys.add(tileKey(layout.exitTile.x, layout.exitTile.y));
      }
      prefDir = [layout.outDir[0], layout.outDir[1]];
    } else {
      // Standard non-ride structures: choose entrance-facing (preferably paved) interaction tile
      let anchor = tiles[0];
      let bestScore = Infinity;
      for (const t of tiles) {
        const hasPath = park.pathTiles && park.pathTiles[tileKey(t.x, t.y)] ? -1.8 : 0;
        const dEnt = Math.hypot((t.x + 0.5) - entFp.centerX, (t.y + 0.5) - entFp.centerY);
        const sc = dEnt + hasPath;
        if (sc < bestScore) {
          bestScore = sc;
          anchor = t;
        }
      }
      usedTileKeys.add(tileKey(anchor.x, anchor.y));
      chainTiles.push(anchor);
      const outDx = anchor.x + 0.5 - structCx;
      const outDy = anchor.y + 0.5 - structCy;
      prefDir = Math.abs(outDx) >= Math.abs(outDy)
        ? [outDx >= 0 ? 1 : -1, 0]
        : [0, outDy >= 0 ? 1 : -1];
    }

    const allDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (chainTiles.length < maxSlots) {
      const cur = chainTiles[chainTiles.length - 1];
      let bestNext = null;
      let bestNextScore = -Infinity;
      for (const [dx, dy] of allDirs) {
        const nx = cur.x + dx;
        const ny = cur.y + dy;
        const nk = tileKey(nx, ny);
        if (usedTileKeys.has(nk)) continue;
        if (!cache.canStep(cur.x, cur.y, nx, ny)) continue;
        // Avoid spilling into a different ride's waiting deck
        if (cache.waitingAreaByTile && cache.waitingAreaByTile.has(nk) && cache.waitingAreaByTile.get(nk) !== structure.id) continue;
        const dotPref = dx * prefDir[0] + dy * prefDir[1];
        const pathBonus = (park.pathTiles && park.pathTiles[nk]) ? 1.6 : 0;
        const distFromStruct = Math.hypot(nx + 0.5 - structCx, ny + 0.5 - structCy);
        const score = dotPref * 3.0 + pathBonus + distFromStruct * 0.25;
        if (score > bestNextScore) {
          bestNextScore = score;
          bestNext = { x: nx, y: ny, dx, dy };
        }
      }
      if (!bestNext) break;
      usedTileKeys.add(tileKey(bestNext.x, bestNext.y));
      chainTiles.push({ x: bestNext.x, y: bestNext.y, inWaitingArea: false });
      prefDir = [bestNext.dx, bestNext.dy];
    }

    // Convert tile chain into evenly spaced single-file queue slots facing forward
    const slots = [];
    for (let i = 0; i < chainTiles.length && i < maxSlots; i++) {
      const t = chainTiles[i];
      const fx = t.x + 0.5;
      const fy = t.y + 0.5;
      const targetX = i === 0 ? structCx : chainTiles[i - 1].x + 0.5;
      const targetY = i === 0 ? structCy : chainTiles[i - 1].y + 0.5;
      const faceYaw = Math.atan2(targetY - fy, targetX - fx);
      slots.push({
        slotIndex: i,
        tileX: t.x,
        tileY: t.y,
        fx,
        fy,
        faceYaw,
        inWaitingArea: !!t.inWaitingArea
      });
    }
    return slots;
  }

  B.IsoMath = IsoMath;
  B.ParkNav = {
    isTileOwned,
    isBoundaryEdgeTile,
    ENTRANCE_OUTWARD_DIRS,
    normalizeEntranceRotation,
    entranceFootprint,
    isEntranceTile,
    validateEntrancePlacement,
    resolveEntrancePlacement,
    structSize,
    getWaitingAreaLayout,
    isSeatedRide,
    isAgilityAttraction,
    structureCapacity,
    tryNudgeWalkable,
    computeQueueSlots,
    buildNavCache,
    findPath,
    findNearestReachable,
    computePaddocks,
    evaluateGatePrerequisite,
    evaluateFenceEdgePlacement
  };
})();
