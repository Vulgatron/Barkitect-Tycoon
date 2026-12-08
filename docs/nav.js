(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  const PLOT_SIZE = 12;
  const WORLD_SIZE = 36;
  const TILE_W = 64;
  const TILE_H = 32;
  const HEIGHT_UNIT = 30;
  const PIVOT_X = 18;
  const PIVOT_Y = 18;

  const tileKey = (x, y) => `${x},${y}`;
  const edgeKey = (x, y, horiz) => `${x},${y},${horiz ? 'H' : 'V'}`;

  const IsoMath = {
    PLOT_SIZE,
    WORLD_SIZE,
    tileKey,
    edgeKey,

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

    worldToScreen(wx, wy, wz, cam, viewW, viewH) {
      const [rx, ry] = this.rotateWorld(wx, wy, cam.rotationDegrees);
      const isoX = (rx - ry) * (TILE_W * 0.5);
      const isoY = (rx + ry) * (TILE_H * 0.5) - wz * HEIGHT_UNIT;
      return {
        x: viewW * 0.5 + (isoX - cam.centerIsoX) * cam.zoom,
        y: viewH * 0.5 + (isoY - cam.centerIsoY) * cam.zoom
      };
    },

    screenToWorld(sx, sy, cam, viewW, viewH) {
      const isoX = (sx - viewW * 0.5) / cam.zoom + cam.centerIsoX;
      const isoY = (sy - viewH * 0.5) / cam.zoom + cam.centerIsoY;
      const rx = (isoX / (TILE_W * 0.5) + isoY / (TILE_H * 0.5)) * 0.5;
      const ry = (isoY / (TILE_H * 0.5) - isoX / (TILE_W * 0.5)) * 0.5;
      const [wx, wy] = this.unrotateWorld(rx, ry, cam.rotationDegrees);
      return { x: wx, y: wy };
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

  function structSize(s, catalog) {
    const def = catalog.STRUCTURES[s.type];
    const swap = s.rotation % 2 === 1;
    return {
      w: swap ? def.h : def.w,
      h: swap ? def.w : def.h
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
    const structByTile = new Map();
    for (const s of park.structures) {
      const { w, h } = structSize(s, catalog);
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 0; dy < h; dy++) {
          const k = tileKey(s.x + dx, s.y + dy);
          occupied.add(k);
          structByTile.set(k, s);
        }
      }
    }

    const blockedEdges = new Set();
    for (const [k, seg] of Object.entries(park.fences)) {
      if (!seg.isGate) blockedEdges.add(k);
    }

    const isWalkable = (x, y) => {
      const k = tileKey(x, y);
      return owned.has(k) && !occupied.has(k);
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

    // BFS reachability from entrance tile
    const reachable = new Set();
    const ex = park.entranceTile.x;
    const ey = park.entranceTile.y;
    if (isWalkable(ex, ey)) {
      const q = [[ex, ey]];
      reachable.add(tileKey(ex, ey));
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

    // Detect blocked structures (no reachable walkable adjacent tile)
    const blockedStructureIds = new Set();
    const interactionTilesByStruct = new Map();
    for (const s of park.structures) {
      const { w, h } = structSize(s, catalog);
      const tiles = [];
      const seen = new Set();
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
      interactionTilesByStruct.set(s.id, tiles);
      if (tiles.length === 0) blockedStructureIds.add(s.id);
    }

    return {
      owned,
      occupied,
      structByTile,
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
      let touchesExterior = false;
      const q = [[sx, sy]];
      visited.add(tk);
      let head = 0;
      while (head < q.length) {
        const [cx, cy] = q[head++];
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
      if (!touchesExterior && comp.length >= 4 && comp.length <= 220 && gateEdges.length > 0) {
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
          rule
        });
      }
    }
    return paddocks;
  }

  B.IsoMath = IsoMath;
  B.ParkNav = {
    isTileOwned,
    isBoundaryEdgeTile,
    structSize,
    buildNavCache,
    findPath,
    findNearestReachable,
    computePaddocks
  };
})();
