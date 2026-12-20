(function () {
  const B = (window.Barkitect = window.Barkitect || {});
  const { IsoMath, ParkNav } = B;

  const DOG_COATS = ['#d97706', '#f5deb3', '#78350f', '#f8fafc', '#475569', '#b45309', '#e2e8f0', '#92400e'];
  const SHIRT_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#a855f7', '#f59e0b', '#ec4899', '#06b6d4'];
  const TIER_ACCENTS = ['#94a3b8', '#4ade80', '#38bdf8', '#f59e0b', '#c084fc'];
  const DEFAULT_SKIN_TONES = ['#4a2918', '#6b3a24', '#8d5524', '#a96e42', '#c68642', '#dfaa7b', '#f1c27d', '#fad7b8'];
  const DEFAULT_HAIR_COLORS = ['#141418', '#2a1b14', '#54331d', '#7c3418', '#d6a548', '#9ca3af'];

  function hashIdx(str, mod) {
    let h = 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
    return Math.abs(h) % mod;
  }

  function skinFor(entity) {
    const pal = B.SKIN_TONES || DEFAULT_SKIN_TONES;
    const idx = typeof entity.skinToneIndex === 'number' ? entity.skinToneIndex : hashIdx(entity.id, pal.length);
    return pal[Math.abs(idx) % pal.length];
  }

  function hairFor(name) {
    const pal = B.HAIR_COLORS || DEFAULT_HAIR_COLORS;
    return pal[hashIdx(name, pal.length)];
  }

  function shadeHex(hex, factor) {
    const h = hex.replace('#', '');
    const r = Math.min(255, Math.max(0, Math.round(parseInt(h.slice(0, 2), 16) * factor)));
    const g = Math.min(255, Math.max(0, Math.round(parseInt(h.slice(2, 4), 16) * factor)));
    const b = Math.min(255, Math.max(0, Math.round(parseInt(h.slice(4, 6), 16) * factor)));
    return `rgb(${r},${g},${b})`;
  }

  function drawPoly(ctx, pts, fill, stroke, lineW) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW || 1;
      ctx.stroke();
    }
  }

  function drawLine(ctx, a, b, color, width) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function drawCircle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0.5, r), 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1;
      ctx.stroke();
    }
  }

  function drawOval(ctx, cx, cy, rx, ry, fill, stroke, lw) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(0.5, rx), Math.max(0.5, ry), 0, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1;
      ctx.stroke();
    }
  }

  function drawIsoBox(ctx, x0, y0, x1, y1, zb, zt, topC, leftC, rightC, cam, W, H, alpha = 1) {
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const topPts = corners.map(([cx, cy]) => IsoMath.worldToScreen(cx, cy, zt, cam, W, H));
    const botPts = corners.map(([cx, cy]) => IsoMath.worldToScreen(cx, cy, zb, cam, W, H));

    let frontIdx = 0;
    for (let i = 1; i < 4; i++) {
      if (botPts[i].y > botPts[frontIdx].y) frontIdx = i;
    }
    const prevIdx = (frontIdx + 3) % 4;
    const nextIdx = (frontIdx + 1) % 4;
    const sideAIsLeft = botPts[prevIdx].x < botPts[nextIdx].x;
    const lCol = sideAIsLeft ? leftC : rightC;
    const rCol = sideAIsLeft ? rightC : leftC;

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawPoly(ctx, [topPts[frontIdx], topPts[prevIdx], botPts[prevIdx], botPts[frontIdx]], lCol, 'rgba(0,0,0,0.22)', 0.9);
    drawPoly(ctx, [topPts[frontIdx], topPts[nextIdx], botPts[nextIdx], botPts[frontIdx]], rCol, 'rgba(0,0,0,0.22)', 0.9);
    drawPoly(ctx, topPts, topC, 'rgba(0,0,0,0.22)', 0.9);
    if (alpha > 0.85) {
      drawLine(ctx, topPts[prevIdx], topPts[frontIdx], 'rgba(255,255,255,0.25)', 1.1);
      drawLine(ctx, topPts[frontIdx], topPts[nextIdx], 'rgba(255,255,255,0.16)', 1.0);
    }
    ctx.restore();
  }

  function drawRidingDog(ctx, v, pos, z, elapsed, selected, scaleMul = 1.18, faceLeft = false) {
    const dir = faceLeft ? -1 : 1;
    const coat = DOG_COATS[v.coatIdx % DOG_COATS.length];
    const accents = ['#fbf7ee', '#451a03', '#d6c7b2', '#334155'];
    const accent = accents[v.coatIdx % accents.length];
    const s = (v.dogSize === 'SMALL' ? 0.84 : 1.16) * scaleMul;
    const dY = pos.y;

    if (selected) {
      drawCircle(ctx, pos.x, dY - 6 * s * z, 14.5 * s * z, null, '#f4b942', 2.4 * z);
    }

    // Contrast outline halo behind riding dog
    drawOval(ctx, pos.x, dY - 6 * s * z, 8.4 * s * z, 4.8 * s * z, 'rgba(11,31,22,0.42)');

    // Fast wagging tail
    const wag = Math.sin(elapsed * 16 + v.fx) * 4.2 * s * z;
    drawLine(
      ctx,
      { x: pos.x - dir * 5.8 * s * z, y: dY - 6.2 * s * z },
      { x: pos.x - dir * 10.4 * s * z + wag * 0.4, y: dY - 12.2 * s * z + wag * 0.25 },
      coat,
      2.8 * s * z
    );

    // Gripping paws
    drawLine(ctx, { x: pos.x - dir * 3.8 * s * z, y: dY - 3.6 * s * z }, { x: pos.x - dir * 4.4 * s * z, y: dY + 0.5 * s * z }, coat, 2.2 * s * z);
    drawLine(ctx, { x: pos.x + dir * 3.8 * s * z, y: dY - 3.6 * s * z }, { x: pos.x + dir * 4.8 * s * z, y: dY + 0.5 * s * z }, coat, 2.2 * s * z);

    // Body + patch
    drawOval(ctx, pos.x, dY - 5.9 * s * z, 7.2 * s * z, 3.9 * s * z, coat);
    drawOval(ctx, pos.x, dY - 6.5 * s * z, 3.2 * s * z, 2.2 * s * z, accent);

    // Collar
    const collar = v.dogSize === 'SMALL' ? '#38bdf8' : '#f59e0b';
    drawLine(ctx, { x: pos.x + dir * 3.2 * s * z, y: dY - 8.8 * s * z }, { x: pos.x + dir * 5.4 * s * z, y: dY - 5.2 * s * z }, collar, 2.4 * z);

    // Head + flying ears
    const hx = pos.x + dir * 6.6 * s * z;
    const hy = dY - 10.8 * s * z;
    drawCircle(ctx, hx, hy, 5.4 * s * z, 'rgba(11,31,22,0.34)');
    drawCircle(ctx, hx, hy, 4.8 * s * z, coat);
    const earFlut = Math.sin(elapsed * 14 + v.fy) * 1.1 * s * z;
    if (v.perkedEars) {
      drawPoly(ctx, [
        { x: hx - dir * 2.6 * s * z, y: hy - 2.6 * s * z },
        { x: hx - dir * 4.8 * s * z, y: hy - 7.4 * s * z + earFlut },
        { x: hx - dir * 0.4 * s * z, y: hy - 3.6 * s * z }
      ], accent);
    } else {
      drawOval(ctx, hx - dir * 3.2 * s * z, hy + 0.4 * s * z + earFlut * 0.6, 1.7 * s * z, 2.7 * s * z, accent);
    }

    // Snout, nose, happy tongue & eye
    drawCircle(ctx, hx + dir * 3.2 * s * z, hy + 0.8 * s * z, 2.2 * s * z, accent);
    drawCircle(ctx, hx + dir * 4.4 * s * z, hy + 0.2 * s * z, 1.3 * s * z, '#1f2937');
    drawCircle(ctx, hx + dir * 3.4 * s * z, hy + 2.4 * s * z, 1.1 * s * z, '#fb7185');
    drawCircle(ctx, hx + dir * 1.8 * s * z, hy - 1.2 * s * z, 1.15 * s * z, '#111827');
    drawCircle(ctx, hx + dir * 2.1 * s * z, hy - 1.5 * s * z, 0.48 * s * z, '#ffffff');

    // Joyful floating heart sparkle
    const floatUp = ((elapsed * 1.4 + v.fx) % 1) * 11 * z;
    const spAlpha = (1 - ((elapsed * 1.4 + v.fx) % 1)) * 0.92;
    drawCircle(ctx, hx, hy - 8.5 * z - floatUp, 2.4 * z, `rgba(251,113,133,${spAlpha.toFixed(2)})`);
  }

  function drawFence(ctx, seg, cam, W, H, catalog, rule, alpha = 1) {
    const spec = catalog.FENCE_TIERS[(seg.tier - 1) % 5];
    const [[ax, ay], [bx, by]] = IsoMath.edgeEndpoints(seg);
    const h = 0.55 + (seg.tier - 1) * 0.06;
    const p0b = IsoMath.worldToScreen(ax, ay, 0, cam, W, H);
    const p1b = IsoMath.worldToScreen(bx, by, 0, cam, W, H);
    const p0t = IsoMath.worldToScreen(ax, ay, h, cam, W, H);
    const p1t = IsoMath.worldToScreen(bx, by, h, cam, W, H);
    const z = cam.zoom;

    ctx.save();
    ctx.globalAlpha *= alpha;
    if (seg.isGate) {
      const g0 = IsoMath.worldToScreen(ax, ay, h + 0.36, cam, W, H);
      const g1 = IsoMath.worldToScreen(bx, by, h + 0.36, cam, W, H);
      drawLine(ctx, p0b, g0, spec.post, 4.4 * z);
      drawLine(ctx, p1b, g1, spec.post, 4.4 * z);
      drawLine(ctx, g0, g1, spec.rail, 3.6 * z);
      const doorCol = rule === 'SMALL_ONLY' ? '#38bdf8' : rule === 'LARGE_ONLY' ? '#f59e0b' : '#4ade80';
      const mid = { x: (g0.x + g1.x) * 0.5, y: (g0.y + g1.y) * 0.5 - 2 * z };
      drawCircle(ctx, mid.x, mid.y, 5.2 * z, doorCol);
      drawCircle(ctx, mid.x, mid.y, 2.8 * z, '#13261c');
    } else {
      if (seg.tier === 5) {
        drawPoly(ctx, [p0b, p1b, p1t, p0t], 'rgba(56,189,248,0.34)');
        drawLine(ctx, p0t, p1t, '#67e8f9', 3.2 * z);
      } else {
        drawPoly(ctx, [p0b, p1b, p1t, p0t], 'rgba(148,163,184,0.22)');
        for (let r of [0.35, 0.72]) {
          drawLine(
            ctx,
            { x: p0b.x + (p0t.x - p0b.x) * r, y: p0b.y + (p0t.y - p0b.y) * r },
            { x: p1b.x + (p1t.x - p1b.x) * r, y: p1b.y + (p1t.y - p1b.y) * r },
            spec.rail,
            2.4 * z
          );
        }
        drawLine(ctx, p0t, p1t, spec.post, 2.4 * z);
      }
      drawLine(ctx, p0b, p0t, spec.post, 3.2 * z);
      drawLine(ctx, p1b, p1t, spec.post, 3.2 * z);
    }
    ctx.restore();
  }

  function drawEntranceGate(ctx, tile, cam, W, H, goldenHour, alpha = 1) {
    const fp = ParkNav.entranceFootprint(tile);
    const cx = fp.centerX;
    const cy = fp.centerY;
    const [outX, outY] = fp.outward;
    const alongX = outY;
    const alongY = -outX || 0;
    const isWide = fp.width === 2;
    const z = cam.zoom;

    const toWorld = (u, v) => [cx + alongX * u + outX * v, cy + alongY * u + outY * v];
    const drawLocalBox = (u0, v0, u1, v1, z0, z1, topC, leftC, rightC) => {
      const [ax, ay] = toWorld(u0, v0);
      const [bx, by] = toWorld(u1, v1);
      drawIsoBox(
        ctx,
        Math.min(ax, bx),
        Math.min(ay, by),
        Math.max(ax, bx),
        Math.max(ay, by),
        z0,
        z1,
        topC,
        leftC,
        rightC,
        cam,
        W,
        H,
        alpha
      );
    };

    const matHalfU = isWide ? 0.94 : 0.36;
    const matCorners = [
      toWorld(-matHalfU, -0.15),
      toWorld(matHalfU, -0.15),
      toWorld(matHalfU, 0.44),
      toWorld(-matHalfU, 0.44)
    ].map(([wx, wy]) => IsoMath.worldToScreen(wx, wy, 0.01, cam, W, H));

    const pOutU = isWide ? 0.94 : 0.46;
    const pInU = isWide ? 0.62 : 0.20;
    const pMidU = (pOutU + pInU) * 0.5;
    const pillarH = isWide ? 1.44 : 1.32;
    const beamHalfU = isWide ? 0.98 : 0.49;
    const trimHalfU = isWide ? 0.95 : 0.46;

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawPoly(ctx, matCorners, '#8c7b68');
    drawLocalBox(-pOutU, 0.04, -pInU, 0.36, 0, pillarH, '#d6c7b2', '#b5a48c', '#91806a');
    drawLocalBox(pInU, 0.04, pOutU, 0.36, 0, pillarH, '#d6c7b2', '#b5a48c', '#91806a');
    drawLocalBox(-beamHalfU, 0.00, beamHalfU, 0.40, pillarH, pillarH + 0.38, '#24573b', '#173626', '#1d432e');
    drawLocalBox(-trimHalfU, 0.03, trimHalfU, 0.37, pillarH + 0.38, pillarH + 0.46, '#f4b942', '#c5891b', '#9a670e');
    const [emX, emY] = toWorld(0, 0.22);
    const em = IsoMath.worldToScreen(emX, emY, pillarH + 0.56, cam, W, H);
    drawCircle(ctx, em.x, em.y, (isWide ? 7 : 6) * z, '#f4b942');
    drawCircle(ctx, em.x, em.y, (isWide ? 3.5 : 3) * z, '#173626');
    for (const lu of [-pMidU, pMidU]) {
      const [lx, ly] = toWorld(lu, 0.20);
      const lp = IsoMath.worldToScreen(lx, ly, pillarH + 0.04, cam, W, H);
      if (goldenHour) drawCircle(ctx, lp.x, lp.y, 13 * z, 'rgba(251,191,36,0.28)');
      drawCircle(ctx, lp.x, lp.y, 3 * z, '#fef08a');
    }
    ctx.restore();
  }

  function drawWaitingArea2D(ctx, s, layout, cam, W, H, alpha, goldenHour) {
    const wb = layout.waitBox;
    const wt = Math.max(1, Math.min(3, Math.trunc(Number(s.waitingTier) || 1)));
    const isBoardwalk = layout.style === 'deck' || layout.style === 'boardwalk';
    const topCol = isBoardwalk
      ? (wt >= 3 ? '#e7b97c' : '#d5a162')
      : (wt >= 3 ? '#fffbf0' : '#ece3d0');
    const sideL = shadeHex(topCol, 0.84);
    const sideR = shadeHex(topCol, 0.72);
    drawIsoBox(ctx, wb.x + 0.04, wb.y + 0.04, wb.x + wb.w - 0.04, wb.y + wb.h - 0.04, 0, 0.06, topCol, sideL, sideR, cam, W, H, alpha);

    // Distinct IN (green) and OUT (coral) markers
    const z = Math.max(0.75, Math.min(1.6, cam.zoom));
    const [outX, outY] = layout.outDir;
    const alongX = -outY;
    const alongY = outX;
    const single = layout.waitTiles.length === 1;
    const inPt = IsoMath.worldToScreen(
      layout.entryTile.x + 0.5 + outX * 0.34 - (single ? alongX * 0.25 : 0),
      layout.entryTile.y + 0.5 + outY * 0.34 - (single ? alongY * 0.25 : 0),
      0.34, cam, W, H
    );
    const outPt = IsoMath.worldToScreen(
      layout.exitTile.x + 0.5 + outX * 0.34 + (single ? alongX * 0.25 : 0),
      layout.exitTile.y + 0.5 + outY * 0.34 + (single ? alongY * 0.25 : 0),
      0.32, cam, W, H
    );
    drawCircle(ctx, inPt.x, inPt.y, 4.2 * z, '#16a34a', '#ffffff', 1.1);
    drawCircle(ctx, outPt.x, outPt.y, 3.8 * z, '#e85d56', '#fef08a', 1.1);

    if (wt >= 2) {
      const vt = layout.viewTile || layout.waitTiles[0];
      const uPt = IsoMath.worldToScreen(vt.x + 0.5 + outX * 0.22, vt.y + 0.5 + outY * 0.22, wt >= 3 ? 1.18 : 0.96, cam, W, H);
      drawOval(ctx, uPt.x, uPt.y, (wt >= 3 ? 18 : 13) * z, (wt >= 3 ? 9 : 6.5) * z, wt >= 3 ? 'rgba(212,160,36,0.72)' : 'rgba(56,189,248,0.68)', '#fffaf0', 1.1);
      if (wt >= 3 && goldenHour) {
        drawCircle(ctx, uPt.x, uPt.y + 4 * z, 9 * z, 'rgba(250,204,21,0.32)');
      }
    }
  }

  function drawStructure(ctx, s, cam, W, H, elapsed, catalog, alpha, goldenHour, activeRiders, selectedVisitorId) {
    const waitLayout = ParkNav.getWaitingAreaLayout ? ParkNav.getWaitingAreaLayout(s, catalog) : null;
    const fullSz = ParkNav.structSize(s, catalog);
    const w = waitLayout ? waitLayout.equipBox.w : fullSz.w;
    const h = waitLayout ? waitLayout.equipBox.h : fullSz.h;
    const x0 = waitLayout ? waitLayout.equipBox.x : s.x;
    const y0 = waitLayout ? waitLayout.equipBox.y : s.y;
    const tier = s.tier;
    const z = cam.zoom;
    const accent = TIER_ACCENTS[(tier - 1) % 5];

    ctx.save();
    ctx.globalAlpha *= alpha;

    if (waitLayout) {
      drawWaitingArea2D(ctx, s, waitLayout, cam, W, H, alpha, goldenHour);
    }

    // Ground AO shadow under ride equipment
    const sh = [
      IsoMath.worldToScreen(x0 + 0.04, y0 + 0.04, 0, cam, W, H),
      IsoMath.worldToScreen(x0 + w - 0.04, y0 + 0.04, 0, cam, W, H),
      IsoMath.worldToScreen(x0 + w - 0.04, y0 + h - 0.04, 0, cam, W, H),
      IsoMath.worldToScreen(x0 + 0.04, y0 + h - 0.04, 0, cam, W, H)
    ];
    drawPoly(ctx, sh, 'rgba(0,0,0,0.26)');

    switch (s.type) {
      case 'WATER_BOWL': {
        const baseH = 0.13 + tier * 0.02;
        const rim = tier >= 4 ? '#f1ece1' : '#cbd5e1';
        drawIsoBox(ctx, x0 + 0.12, y0 + 0.12, x0 + 0.88, y0 + 0.88, 0, baseH, rim, shadeHex(rim, 0.85), shadeHex(rim, 0.72), cam, W, H, alpha);
        const wc = IsoMath.worldToScreen(x0 + 0.5, y0 + 0.5, baseH + 0.015, cam, W, H);
        drawOval(ctx, wc.x, wc.y, 16 * z, 8.2 * z, '#0284c7');
        drawOval(ctx, wc.x, wc.y, 13 * z, 6.4 * z, '#38bdf8');
        if (!s.isBroken && alpha > 0.9) {
          const rp = (elapsed * 1.15 + s.x * 0.4) % 1;
          drawOval(ctx, wc.x, wc.y, (4.5 + rp * 10) * z, (2.2 + rp * 5) * z, null, `rgba(224,242,254,${(1 - rp) * 0.78})`, 1.2 * z);
        }
        if (tier >= 3) {
          const spH = baseH + 0.16;
          drawIsoBox(ctx, x0 + 0.22, y0 + 0.22, x0 + 0.36, y0 + 0.36, baseH, spH, accent, '#64748b', '#475569', cam, W, H, alpha);
        }
        break;
      }

      case 'AGILITY_RAMP': {
        const peakH = 1.02 + tier * 0.08;
        const prim = ['#2e9e5b', '#d97706', '#df5b43', '#2c67a8', '#0ea5e9'][(tier - 1) % 5];
        const alongX = w >= h;
        // Full 3-tile plinth + outer gold contact zones + stepped peaked A-frame center
        drawIsoBox(ctx, x0 + 0.06, y0 + 0.06, x0 + w - 0.06, y0 + h - 0.06, 0, 0.12, '#efe7d8', '#c7baa6', '#a89a84', cam, W, H, alpha);
        if (alongX) {
          drawIsoBox(ctx, x0 + 0.12, y0 + 0.18, x0 + w - 0.12, y0 + h - 0.18, 0.12, 0.42, '#f4c038', '#d99b18', '#b0780c', cam, W, H, alpha);
          drawIsoBox(ctx, x0 + 0.72, y0 + 0.18, x0 + w - 0.72, y0 + h - 0.18, 0.42, peakH * 0.78, prim, shadeHex(prim, 0.85), shadeHex(prim, 0.70), cam, W, H, alpha);
          drawIsoBox(ctx, x0 + w * 0.5 - 0.34, y0 + 0.18, x0 + w * 0.5 + 0.34, y0 + h - 0.18, peakH * 0.78, peakH, '#fef3a0', '#f4c038', '#d99b18', cam, W, H, alpha);
        } else {
          drawIsoBox(ctx, x0 + 0.18, y0 + 0.12, x0 + w - 0.18, y0 + h - 0.12, 0.12, 0.42, '#f4c038', '#d99b18', '#b0780c', cam, W, H, alpha);
          drawIsoBox(ctx, x0 + 0.18, y0 + 0.72, x0 + w - 0.18, y0 + h - 0.72, 0.42, peakH * 0.78, prim, shadeHex(prim, 0.85), shadeHex(prim, 0.70), cam, W, H, alpha);
          drawIsoBox(ctx, x0 + 0.18, y0 + h * 0.5 - 0.34, x0 + w - 0.18, y0 + h * 0.5 + 0.34, peakH * 0.78, peakH, '#fef3a0', '#f4c038', '#d99b18', cam, W, H, alpha);
        }
        if (alpha > 0.9 && activeRiders.length > 0) {
          activeRiders.slice(0, 3).forEach((rider, idx) => {
            const ph = (elapsed * 0.58 + idx * 0.34) % 1;
            const prog = ph < 0.5 ? ph * 2 : (1 - ph) * 2;
            const rx = alongX ? x0 + 0.20 + prog * (w - 0.40) : x0 + w * 0.5;
            const ry = alongX ? y0 + h * 0.5 : y0 + 0.20 + prog * (h - 0.40);
            const tri = 1 - Math.abs(prog - 0.5) * 2;
            const rz = 0.16 + tri * (peakH - 0.12) + Math.abs(Math.sin(elapsed * 9 + idx)) * 0.06;
            const pt = IsoMath.worldToScreen(rx, ry, rz + 0.06, cam, W, H);
            drawRidingDog(ctx, rider, pt, z, elapsed, rider.id === selectedVisitorId, 1.08, ph >= 0.5);
          });
        }
        break;
      }

      case 'WEAVE_POLES': {
        drawIsoBox(ctx, x0 + 0.08, y0 + 0.32, x0 + w - 0.08, y0 + h - 0.32, 0, 0.11, '#e2e8f0', '#94a3b8', '#64748b', cam, W, H, alpha);
        const count = 4 + Math.min(2, tier);
        for (let i = 0; i < count; i++) {
          const f = (i + 0.5) / count;
          const px = w >= h ? x0 + 0.12 + f * (w - 0.24) : x0 + 0.5;
          const py = w >= h ? y0 + 0.5 : y0 + 0.12 + f * (h - 0.24);
          const pb = IsoMath.worldToScreen(px, py, 0.11, cam, W, H);
          const pt = IsoMath.worldToScreen(px, py, 0.92 + tier * 0.06, cam, W, H);
          drawLine(ctx, pb, pt, i % 2 === 0 ? accent : '#f8fafc', 3.6 * z);
          drawCircle(ctx, pt.x, pt.y, 2.2 * z, '#f4b942');
        }
        if (alpha > 0.9 && activeRiders.length > 0) {
          activeRiders.slice(0, 3).forEach((rider, idx) => {
            const ph = (elapsed * 0.65 + idx * 0.35) % 1;
            const prog = ph < 0.5 ? ph * 2 : (1 - ph) * 2;
            const weave = Math.sin(prog * count * Math.PI) * 0.24;
            const rx = w >= h ? x0 + 0.16 + prog * (w - 0.32) : x0 + 0.5 + weave;
            const ry = w >= h ? y0 + 0.5 + weave : y0 + 0.16 + prog * (h - 0.32);
            const pt = IsoMath.worldToScreen(rx, ry, 0.14 + Math.abs(Math.sin(elapsed * 10 + idx)) * 0.07, cam, W, H);
            drawRidingDog(ctx, rider, pt, z, elapsed, rider.id === selectedVisitorId, 1.06, ph >= 0.5);
          });
        }
        break;
      }

      case 'BALL_LAUNCHER': {
        drawIsoBox(ctx, x0 + 0.20, y0 + 0.20, x0 + 0.80, y0 + 0.80, 0, 0.56 + tier * 0.08, accent, '#334155', '#1e293b', cam, W, H, alpha);
        const hop = IsoMath.worldToScreen(x0 + 0.5, y0 + 0.5, 0.60 + tier * 0.08, cam, W, H);
        drawCircle(ctx, hop.x, hop.y, 6.2 * z, '#1e293b');
        drawCircle(ctx, hop.x - 2 * z, hop.y - 1 * z, 2.5 * z, '#bef264');
        drawCircle(ctx, hop.x + 2 * z, hop.y + 0.5 * z, 2.5 * z, '#d9f99d');
        break;
      }

      case 'SPLASH_PAD': {
        drawIsoBox(ctx, x0 + 0.06, y0 + 0.06, x0 + w - 0.06, y0 + h - 0.06, 0, 0.22, tier >= 4 ? '#f1ece1' : '#cbd5e1', '#94a3b8', '#64748b', cam, W, H, alpha);
        const wp = [
          IsoMath.worldToScreen(x0 + 0.18, y0 + 0.18, 0.23, cam, W, H),
          IsoMath.worldToScreen(x0 + w - 0.18, y0 + 0.18, 0.23, cam, W, H),
          IsoMath.worldToScreen(x0 + w - 0.18, y0 + h - 0.18, 0.23, cam, W, H),
          IsoMath.worldToScreen(x0 + 0.18, y0 + h - 0.18, 0.23, cam, W, H)
        ];
        drawPoly(ctx, wp, 'rgba(14,165,233,0.9)');
        const ctr = IsoMath.worldToScreen(x0 + w * 0.5, y0 + h * 0.5, 0.24, cam, W, H);
        const rw = (elapsed * 0.85) % 1;
        drawOval(ctx, ctr.x, ctr.y, (9 + rw * 26) * z, (4.5 + rw * 13) * z, null, `rgba(186,230,253,${(1 - rw) * 0.75})`, 1.7 * z);
        if (alpha > 0.9 && activeRiders.length > 0) {
          const list = activeRiders.slice(0, 4);
          list.forEach((rider, idx) => {
            const ang = elapsed * 1.2 + idx * (Math.PI * 2 / list.length);
            const pt = IsoMath.worldToScreen(x0 + w * 0.5 + Math.cos(ang) * w * 0.28, y0 + h * 0.5 + Math.sin(ang) * h * 0.28, 0.26 + Math.abs(Math.sin(elapsed * 7 + idx)) * 0.18, cam, W, H);
            drawRidingDog(ctx, rider, pt, z, elapsed, rider.id === selectedVisitorId, 1.08, Math.sin(ang) < 0);
          });
        }
        break;
      }

      case 'PUPPY_SLIDE': {
        // Enlarged 3x2 Spiral Puppy Slide with real dogs gliding visibly down the open spiral chute!
        drawIsoBox(ctx, x0 + 0.06, y0 + 0.06, x0 + w - 0.06, y0 + h - 0.06, 0, 0.16, '#86efac', '#4ade80', '#22c55e', cam, W, H, alpha);
        const towerH = 1.48 + tier * 0.10;
        drawIsoBox(ctx, x0 + 0.14, y0 + 0.14, x0 + 0.96, y0 + 0.94, 0.16, towerH, '#fde68a', '#f59e0b', '#d97706', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.08, y0 + 0.08, x0 + 1.02, y0 + 1.00, towerH + 0.48, towerH + 0.64, '#ec4899', '#db2777', '#be185d', cam, W, H, alpha);
        for (const [px, py] of [[0.18, 0.18], [0.92, 0.18], [0.18, 0.90], [0.92, 0.90]]) {
          drawLine(ctx, IsoMath.worldToScreen(x0 + px, y0 + py, towerH, cam, W, H), IsoMath.worldToScreen(x0 + px, y0 + py, towerH + 0.48, cam, W, H), '#92400e', 2.2 * z);
        }
        drawIsoBox(ctx, x0 + w - 1.06, y0 + h - 0.94, x0 + w - 0.14, y0 + h - 0.14, 0.16, 0.28, '#38bdf8', '#0284c7', '#0369a1', cam, W, H, alpha);

        const chuteCol = ['#f97316', '#ec4899', '#38bdf8', '#a855f7', '#f4b942'][(tier - 1) % 5];
        const slidePt = (f) => {
          const ang = -0.85 + f * 4.15;
          return [
            x0 + w * 0.56 + Math.cos(ang) * (w * 0.28),
            y0 + h * 0.52 + Math.sin(ang) * (h * 0.34),
            towerH * (1 - f) + 0.22
          ];
        };
        let prev = null;
        for (let i = 0; i <= 16; i++) {
          const [sx, sy, sz] = slidePt(i / 16);
          const pt = IsoMath.worldToScreen(sx, sy, sz, cam, W, H);
          if (prev) {
            drawLine(ctx, prev, pt, shadeHex(chuteCol, 0.7), 14 * z);
            drawLine(ctx, prev, pt, chuteCol, 10.2 * z);
            drawLine(ctx, prev, pt, 'rgba(255,255,255,0.6)', 2 * z);
          }
          prev = pt;
        }
        if (!s.isBroken && alpha > 0.9 && activeRiders.length > 0) {
          const list = activeRiders.slice(0, 4).map((rider, idx) => {
            const f = (elapsed * 0.42 + idx / Math.min(4, activeRiders.length) + s.x * 0.17) % 1;
            const [rx, ry, rz] = slidePt(f);
            const [nx, ny] = slidePt(Math.min(1, f + 0.04));
            const cur = IsoMath.worldToScreen(rx, ry, rz + 0.14, cam, W, H);
            const nxt = IsoMath.worldToScreen(nx, ny, rz + 0.14, cam, W, H);
            return { rider, cur, faceLeft: nxt.x < cur.x };
          }).sort((a, b) => a.cur.y - b.cur.y);
          for (const r of list) {
            drawRidingDog(ctx, r.rider, r.cur, z, elapsed, r.rider.id === selectedVisitorId, 1.18, r.faceLeft);
          }
        }
        break;
      }

      case 'BARK_CAROUSEL': {
        // Enlarged 3x3 Bark Carousel with high-clearance lifted canopy so all 6 orbiting seats & riding dogs shine clearly!
        const deckH = 0.28;
        const canopyBot = 1.98;
        const canopyTop = 2.38 + tier * 0.06;
        const cx = x0 + w * 0.5;
        const cy = y0 + h * 0.5;
        const orbitR = Math.min(w, h) * 0.34;
        drawIsoBox(ctx, x0 + 0.08, y0 + 0.08, x0 + w - 0.08, y0 + h - 0.08, 0, deckH, '#fde68a', '#d97706', '#b45309', cam, W, H, alpha);
        const carpet = [
          IsoMath.worldToScreen(x0 + 0.32, y0 + 0.32, deckH + 0.01, cam, W, H),
          IsoMath.worldToScreen(x0 + w - 0.32, y0 + 0.32, deckH + 0.01, cam, W, H),
          IsoMath.worldToScreen(x0 + w - 0.32, y0 + h - 0.32, deckH + 0.01, cam, W, H),
          IsoMath.worldToScreen(x0 + 0.32, y0 + h - 0.32, deckH + 0.01, cam, W, H)
        ];
        drawPoly(ctx, carpet, 'rgba(220,38,38,0.42)');

        const spin = !s.isBroken ? elapsed * 1.15 + s.x : 0;
        const seatCols = ['#ef4444', '#38bdf8', '#4ade80', '#a855f7', '#f97316', '#ec4899'];
        const pillarY = IsoMath.worldToScreen(cx, cy, deckH, cam, W, H).y;
        const seats = [];
        for (let i = 0; i < 6; i++) {
          const ang = spin + i * (Math.PI * 2 / 6);
          const sx = cx + Math.cos(ang) * orbitR;
          const sy = cy + Math.sin(ang) * orbitR;
          const bob = !s.isBroken ? 0.16 * Math.sin(elapsed * 3.6 + i * 1.1) : 0;
          const seatZ = deckH + 0.42 + bob;
          const poleBot = IsoMath.worldToScreen(sx, sy, deckH, cam, W, H);
          const poleTop = IsoMath.worldToScreen(sx, sy, canopyBot, cam, W, H);
          const seatPt = IsoMath.worldToScreen(sx, sy, seatZ, cam, W, H);
          const dogPt = IsoMath.worldToScreen(sx, sy, seatZ + 0.10, cam, W, H);
          const nextPt = IsoMath.worldToScreen(cx + Math.cos(ang + 0.15) * orbitR, cy + Math.sin(ang + 0.15) * orbitR, seatZ, cam, W, H);
          seats.push({ i, screenY: poleBot.y, poleBot, poleTop, seatPt, dogPt, faceLeft: nextPt.x < seatPt.x, rider: activeRiders[i] || null });
        }
        seats.sort((a, b) => a.screenY - b.screenY);

        const drawSeat = (sd) => {
          drawLine(ctx, sd.poleBot, sd.poleTop, '#f4b942', 2.2 * z);
          drawOval(ctx, sd.seatPt.x, sd.seatPt.y, 8.5 * z, 4.5 * z, seatCols[sd.i % 6]);
          drawOval(ctx, sd.seatPt.x, sd.seatPt.y, 5.2 * z, 2.6 * z, 'rgba(251,247,238,0.8)');
          if (alpha > 0.9 && sd.rider) {
            drawRidingDog(ctx, sd.rider, sd.dogPt, z, elapsed, sd.rider.id === selectedVisitorId, 1.16, sd.faceLeft);
          }
        };

        seats.filter((sd) => sd.screenY <= pillarY).forEach(drawSeat);
        drawIsoBox(ctx, cx - 0.20, cy - 0.20, cx + 0.20, cy + 0.20, deckH, canopyBot, '#f4b942', '#d97706', '#b45309', cam, W, H, alpha);
        seats.filter((sd) => sd.screenY > pillarY).forEach(drawSeat);

        // Lifted striped canopy
        drawIsoBox(ctx, x0 + 0.04, y0 + 0.04, x0 + w - 0.04, y0 + h - 0.04, canopyBot, canopyBot + 0.16, '#fef3c7', '#ef4444', '#dc2626', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.34, y0 + 0.34, x0 + w - 0.34, y0 + h - 0.34, canopyBot + 0.16, canopyTop, '#ef4444', '#fbf7ee', '#dc2626', cam, W, H, alpha);
        const fin = IsoMath.worldToScreen(cx, cy, canopyTop + 0.32, cam, W, H);
        const pk = IsoMath.worldToScreen(cx, cy, canopyTop, cam, W, H);
        drawLine(ctx, pk, fin, '#f4b942', 3 * z);
        drawCircle(ctx, fin.x, fin.y, 4.6 * z, '#f4b942');
        break;
      }

      case 'SPLASH_FLUME': {
        // Enlarged 3x2 Splash Flume with yellow paw-rafts carrying real riding dogs!
        drawIsoBox(ctx, x0 + 0.06, y0 + 0.06, x0 + w - 0.06, y0 + h - 0.06, 0, 0.24, tier >= 4 ? '#f1ece1' : '#cbd5e1', '#94a3b8', '#64748b', cam, W, H, alpha);
        const wp = [
          IsoMath.worldToScreen(x0 + 0.16, y0 + 0.16, 0.25, cam, W, H),
          IsoMath.worldToScreen(x0 + w - 0.16, y0 + 0.16, 0.25, cam, W, H),
          IsoMath.worldToScreen(x0 + w - 0.16, y0 + h - 0.16, 0.25, cam, W, H),
          IsoMath.worldToScreen(x0 + 0.16, y0 + h - 0.16, 0.25, cam, W, H)
        ];
        drawPoly(ctx, wp, 'rgba(2,132,199,0.92)');
        const flumeH = 1.48 + tier * 0.09;
        drawIsoBox(ctx, x0 + 0.16, y0 + 0.16, x0 + 0.92, y0 + 0.88, 0.24, flumeH, '#92400e', '#78350f', '#5c280b', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.12, y0 + 0.12, x0 + 0.96, y0 + 0.92, flumeH + 0.44, flumeH + 0.58, '#0ea5e9', '#0284c7', '#0369a1', cam, W, H, alpha);

        const flumePt = (f) => [
          x0 + 0.62 + f * (w - 1.18) + Math.sin(f * Math.PI) * 0.38,
          y0 + 0.52 + f * (h - 1.00) - Math.sin(f * Math.PI) * 0.24,
          flumeH * (1 - f * f) + 0.28
        ];
        let prev = null;
        for (let i = 0; i <= 14; i++) {
          const [fx, fy, fz] = flumePt(i / 14);
          const pt = IsoMath.worldToScreen(fx, fy, fz, cam, W, H);
          if (prev) {
            drawLine(ctx, prev, pt, '#0369a1', 15 * z);
            drawLine(ctx, prev, pt, '#38bdf8', 10.6 * z);
            drawLine(ctx, prev, pt, 'rgba(255,255,255,0.72)', 2.2 * z);
          }
          prev = pt;
        }
        if (!s.isBroken && alpha > 0.9) {
          const [ex, ey] = flumePt(1);
          const sp = IsoMath.worldToScreen(ex, ey, 0.26, cam, W, H);
          const rp = (elapsed * 1.3 + s.y) % 1;
          drawOval(ctx, sp.x, sp.y, (6 + rp * 22) * z, (3 + rp * 11) * z, null, `rgba(224,242,254,${(1 - rp) * 0.88})`, 2 * z);
          if (activeRiders.length > 0) {
            const list = activeRiders.slice(0, 3);
            list.forEach((rider, idx) => {
              const f = (elapsed * 0.5 + idx / list.length + s.y * 0.19) % 1;
              const [rx, ry, rz] = flumePt(f);
              const [nx, ny] = flumePt(Math.min(1, f + 0.04));
              const pt = IsoMath.worldToScreen(rx, ry, rz + 0.06, cam, W, H);
              const nxt = IsoMath.worldToScreen(nx, ny, rz + 0.06, cam, W, H);
              drawOval(ctx, pt.x, pt.y, 10.5 * z, 5.8 * z, '#eab308');
              drawOval(ctx, pt.x, pt.y, 8.5 * z, 4.6 * z, '#fde047');
              drawOval(ctx, pt.x, pt.y, 5.2 * z, 2.6 * z, '#0284c7');
              drawRidingDog(ctx, rider, { x: pt.x, y: pt.y + 1 * z }, z, elapsed, rider.id === selectedVisitorId, 1.15, nxt.x < pt.x);
            });
          } else {
            const bob = Math.sin(elapsed * 2.5) * 2 * z;
            drawOval(ctx, sp.x, sp.y + bob, 9.5 * z, 5 * z, '#eab308');
            drawOval(ctx, sp.x, sp.y + bob, 7.5 * z, 3.8 * z, '#fde047');
            drawOval(ctx, sp.x, sp.y + bob, 4.5 * z, 2.2 * z, '#0284c7');
          }
        }
        break;
      }

      case 'PAW_COASTER': {
        // Enlarged 4x3 Grand Paw-Coaster with open coaster trains carrying real riding dogs!
        const cx = x0 + w * 0.5;
        const cy = y0 + h * 0.5;
        const rx = w * 0.40;
        const ry = h * 0.37;
        drawIsoBox(ctx, x0 + 0.06, y0 + 0.06, x0 + w - 0.06, y0 + h - 0.06, 0, 0.16, '#475569', '#334155', '#1e293b', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.16, y0 + 0.16, x0 + 0.96, y0 + 0.78, 0.16, 0.78, '#fde68a', '#ef4444', '#b91c1c', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.10, y0 + 0.10, x0 + 1.02, y0 + 0.84, 0.78, 0.98, accent, shadeHex(accent, 0.8), shadeHex(accent, 0.65), cam, W, H, alpha);

        const trackPt = (ang) => [
          cx + Math.cos(ang) * rx,
          cy + Math.sin(ang) * ry,
          0.56 + 0.58 * ((Math.sin(ang * 2) + 1) * 0.5) + tier * 0.07
        ];
        const steps = 32;
        for (let i = 0; i < steps; i += 4) {
          const [tx, ty, tz] = trackPt((i / steps) * Math.PI * 2);
          drawLine(ctx, IsoMath.worldToScreen(tx, ty, 0.16, cam, W, H), IsoMath.worldToScreen(tx, ty, tz, cam, W, H), '#94a3b8', 2.4 * z);
        }
        const railCol = ['#ef4444', '#f97316', '#0ea5e9', '#a855f7', '#f4b942'][(tier - 1) % 5];
        for (let i = 0; i < steps; i++) {
          const [ax, ay, az] = trackPt((i / steps) * Math.PI * 2);
          const [bx, by, bz] = trackPt((((i + 1) % steps) / steps) * Math.PI * 2);
          const pa = IsoMath.worldToScreen(ax, ay, az, cam, W, H);
          const pb = IsoMath.worldToScreen(bx, by, bz, cam, W, H);
          drawLine(ctx, pa, pb, shadeHex(railCol, 0.68), 6.8 * z);
          drawLine(ctx, pa, pb, railCol, 3.8 * z);
        }

        if (!s.isBroken && alpha > 0.9) {
          const baseAng = (elapsed * 1.85 + s.x) % (Math.PI * 2);
          const carCols = ['#f4b942', '#ef4444', '#38bdf8'];
          const trainCount = activeRiders.length > 3 ? 2 : 1;
          const cars = [];
          for (let t = 0; t < trainCount; t++) {
            const tAng = baseAng + t * Math.PI;
            for (let c = 0; c < 3; c++) {
              const ang = tAng - c * 0.28;
              const [tx, ty, tz] = trackPt(ang);
              const [nx, ny, nz] = trackPt(ang + 0.12);
              const pt = IsoMath.worldToScreen(tx, ty, tz + 0.16, cam, W, H);
              const nxt = IsoMath.worldToScreen(nx, ny, nz + 0.16, cam, W, H);
              cars.push({ y: pt.y, pt, faceLeft: nxt.x < pt.x, col: carCols[c], lead: c === 0, rider: activeRiders[t * 3 + c] || null });
            }
          }
          cars.sort((a, b) => a.y - b.y);
          for (const car of cars) {
            const rxC = (car.lead ? 9.2 : 8.0) * z;
            const ryC = (car.lead ? 5.6 : 4.9) * z;
            drawOval(ctx, car.pt.x, car.pt.y, rxC * 1.08, ryC * 1.08, '#1e293b');
            drawOval(ctx, car.pt.x, car.pt.y, rxC, ryC, car.col);
            drawOval(ctx, car.pt.x, car.pt.y, rxC * 0.6, ryC * 0.54, '#0f172a');
            if (car.rider) {
              drawRidingDog(ctx, car.rider, { x: car.pt.x, y: car.pt.y + 0.5 * z }, z, elapsed, car.rider.id === selectedVisitorId, 1.15, car.faceLeft);
            }
          }
        }
        break;
      }

      case 'BENCH': {
        const rot = (((s.rotation || 0) % 4) + 4) % 4;
        const boxLocal = (lx0, ly0, lx1, ly1, z0, z1, cTop, cLeft, cRight) => {
          const corners = [
            [lx0, ly0], [lx1, ly0], [lx1, ly1], [lx0, ly1]
          ].map(([lx, ly]) => {
            if (rot === 1) return [x0 + 0.5 - ly, y0 + 0.5 + lx];
            if (rot === 2) return [x0 + 0.5 - lx, y0 + 0.5 - ly];
            if (rot === 3) return [x0 + 0.5 + ly, y0 + 0.5 - lx];
            return [x0 + 0.5 + lx, y0 + 0.5 + ly];
          });
          const minX = Math.min(...corners.map((p) => p[0]));
          const maxX = Math.max(...corners.map((p) => p[0]));
          const minY = Math.min(...corners.map((p) => p[1]));
          const maxY = Math.max(...corners.map((p) => p[1]));
          drawIsoBox(ctx, minX, minY, maxX, maxY, z0, z1, cTop, cLeft, cRight, cam, W, H, alpha);
        };
        boxLocal(-0.34, -0.22, 0.34, 0.22, 0.08, 0.28, '#b45309', '#92400e', '#78350f');
        boxLocal(-0.34, -0.28, 0.34, -0.15, 0.28, 0.58, '#d97706', '#92400e', '#78350f');
        if (tier >= 2) {
          const rh = tier >= 4 ? 1.24 : 1.05;
          drawLine(ctx, IsoMath.worldToScreen(x0 + 0.5, y0 + 0.5, 0.28, cam, W, H), IsoMath.worldToScreen(x0 + 0.5, y0 + 0.5, rh, cam, W, H), '#78350f', 2.8 * z);
          drawIsoBox(ctx, x0 + 0.06, y0 + 0.06, x0 + 0.94, y0 + 0.94, rh, rh + 0.20, accent, shadeHex(accent, 0.82), shadeHex(accent, 0.68), cam, W, H, alpha);
        }
        break;
      }

      case 'WASTE_STATION': {
        drawIsoBox(ctx, x0 + 0.26, y0 + 0.26, x0 + 0.74, y0 + 0.74, 0, 0.68 + tier * 0.06, '#15803d', '#166534', '#14532d', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.22, y0 + 0.22, x0 + 0.78, y0 + 0.78, 0.68 + tier * 0.06, 0.82 + tier * 0.06, accent, '#14532d', '#0f3d21', cam, W, H, alpha);
        break;
      }

      case 'TREAT_STAND': {
        drawIsoBox(ctx, x0 + 0.10, y0 + 0.10, x0 + 0.90, y0 + 0.90, 0, 0.74, '#fde68a', '#d97706', '#b45309', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.04, y0 + 0.04, x0 + 0.96, y0 + 0.96, 1.06, 1.34 + tier * 0.06, '#ef4444', '#dc2626', '#b91c1c', cam, W, H, alpha);
        break;
      }

      case 'COFFEE_CART': {
        drawIsoBox(ctx, x0 + 0.08, y0 + 0.12, x0 + w - 0.08, y0 + h - 0.12, 0, 0.78, '#92400e', '#78350f', '#5c280b', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.04, y0 + 0.08, x0 + w - 0.04, y0 + h - 0.08, 1.16, 1.44 + tier * 0.06, '#1f6f4a', '#155236', '#0e3b26', cam, W, H, alpha);
        const cup = IsoMath.worldToScreen(x0 + w * 0.5, y0 + h * 0.5, 1.56 + tier * 0.06, cam, W, H);
        drawCircle(ctx, cup.x, cup.y, 5.8 * z, '#fbf7ee');
        drawCircle(ctx, cup.x, cup.y, 3.4 * z, '#78350f');
        break;
      }

      case 'DOG_WASH': {
        drawIsoBox(ctx, x0 + 0.08, y0 + 0.10, x0 + w - 0.08, y0 + h - 0.10, 0, 0.65, '#e0f2fe', '#7dd3fc', '#38bdf8', cam, W, H, alpha);
        drawIsoBox(ctx, x0 + 0.04, y0 + 0.06, x0 + w - 0.04, y0 + h - 0.06, 1.18, 1.46 + tier * 0.06, '#0284c7', '#0369a1', '#075985', cam, W, H, alpha);
        break;
      }
    }

    if (alpha >= 0.9) {
      const def = catalog.STRUCTURES[s.type];
      const pipZ = s.type === 'WATER_BOWL' ? 0.85 : s.type === 'BARK_CAROUSEL' ? 2.75 : def.isPaidRide ? 2.38 : 1.78;
      const bp = IsoMath.worldToScreen(x0 + w * 0.5, y0 + h * 0.5, pipZ, cam, W, H);
      for (let t = 0; t < tier; t++) {
        const px = bp.x - ((tier - 1) * 4 * z) + t * 8 * z;
        drawCircle(ctx, px, bp.y, 3.2 * z, '#13261c');
        drawCircle(ctx, px, bp.y, 2.3 * z, '#f4b942');
      }
      if (s.isBroken) {
        const warn = IsoMath.worldToScreen(x0 + w * 0.5, y0 + h * 0.5, 1.5, cam, W, H);
        drawCircle(ctx, warn.x, warn.y, 9.2 * z, '#e85d56');
        drawCircle(ctx, warn.x, warn.y, 3.2 * z, '#ffffff');
      } else if (def.requiresAttendant && !s.assignedAttendantId) {
        const warn = IsoMath.worldToScreen(x0 + w * 0.5, y0 + h * 0.5, 1.5, cam, W, H);
        drawCircle(ctx, warn.x, warn.y, 8 * z, '#f59e0b');
        drawCircle(ctx, warn.x, warn.y, 2.8 * z, '#13261c');
      }
    }
    ctx.restore();
  }

  function drawFetchBall2D(ctx, ball, cam, W, H, elapsed) {
    if (!ball || ball.state === 'RETURNED') return;
    const z = cam.zoom;
    const isAirborne = ball.state === 'IN_FLIGHT';
    const isLanded = ball.state === 'LANDED';

    // Subtle pulsing landing ring on validated ground target
    if (isAirborne || isLanded) {
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.5 + (ball.targetX || 0) * 1.3);
      const lp = IsoMath.worldToScreen(ball.targetX, ball.targetY, 0.03, cam, W, H);
      const rx = (9.5 + pulse * 3.0) * z;
      const ry = rx * 0.48;
      const ringAlpha = isAirborne ? (0.48 + pulse * 0.26) : (0.38 + pulse * 0.20);
      drawOval(ctx, lp.x, lp.y, rx, ry, null, `rgba(190,242,100,${ringAlpha.toFixed(2)})`, 1.8 * z);
      drawOval(ctx, lp.x, lp.y, rx * 0.52, ry * 0.52, null, `rgba(254,240,138,${(ringAlpha * 0.85).toFixed(2)})`, 1.2 * z);

      // Synced ground shadow directly underneath authoritative (ball.x, ball.y)
      const shPt = IsoMath.worldToScreen(ball.x, ball.y, 0.02, cam, W, H);
      const hFrac = Math.max(0, Math.min(1, (ball.z - 0.08) / 1.85));
      const shR = (4.8 + hFrac * 3.2) * z;
      const shAlpha = Math.max(0.14, 0.42 - hFrac * 0.22);
      drawOval(ctx, shPt.x, shPt.y, shR, shR * 0.48, `rgba(15,23,42,${shAlpha.toFixed(2)})`);
    }

    // Glowing flight trail
    if ((isAirborne || isLanded) && Array.isArray(ball.trail) && ball.trail.length > 1) {
      const n = ball.trail.length;
      for (let i = 0; i < n; i++) {
        const tp = ball.trail[i];
        const frac = (i + 1) / n;
        const ageFade = Math.max(0, 1 - (tp.age || 0) / 0.62);
        const alpha = frac * ageFade * (isAirborne ? 0.62 : 0.30);
        if (alpha < 0.05) continue;
        const sp = IsoMath.worldToScreen(tp.x, tp.y, tp.z, cam, W, H);
        drawCircle(ctx, sp.x, sp.y, (1.8 + frac * 2.5) * z, `rgba(217,249,157,${alpha.toFixed(2)})`);
      }
    }

    // High-contrast tennis ball at exact authoritative (ball.x, ball.y, ball.z)
    const bp = IsoMath.worldToScreen(ball.x, ball.y, ball.z, cam, W, H);
    const r = (isAirborne ? 4.8 : isLanded ? 4.4 : 3.9) * z;
    if (isAirborne) {
      drawCircle(ctx, bp.x, bp.y, r * 1.55, 'rgba(217,249,157,0.34)');
    }
    drawCircle(ctx, bp.x, bp.y, r, '#bef264', '#1a2e05', 1.25 * z);
    drawCircle(ctx, bp.x - r * 0.25, bp.y - r * 0.25, r * 0.36, '#f7fee7');
  }

  function drawVisitor(ctx, v, cam, W, H, selected, elapsed, ownerOnly, dogOnly) {
    const z = cam.zoom;
    const ownerPos = IsoMath.worldToScreen(v.ownerFx, v.ownerFy, 0, cam, W, H);
    const leapZ = v.fetchState ? (v.fetchState.leapZ || 0) : 0;
    const dogPos = IsoMath.worldToScreen(v.fx, v.fy, leapZ, cam, W, H);
    const dogGroundPos = IsoMath.worldToScreen(v.fx, v.fy, 0, cam, W, H);
    const bounce = Math.abs(Math.sin(v.animPhase)) * 3.5 * z;
    const cheerHop = ownerOnly ? Math.abs(Math.sin(elapsed * 5.2 + v.ownerFx)) * 2.2 * z : 0;

    if (!ownerOnly && !dogOnly && (v.activity === 'ENTERING' || v.activity === 'LEAVING')) {
      drawLine(ctx, { x: ownerPos.x, y: ownerPos.y - 11 * z }, { x: dogPos.x, y: dogPos.y - 5.5 * z }, 'rgba(71,85,105,0.75)', 1.2 * z);
    }

    if (selected && !dogOnly) {
      const p = ownerOnly ? ownerPos : dogPos;
      drawCircle(ctx, p.x, p.y, 15 * z, null, '#f4b942', 2.2 * z);
    }

    if (!dogOnly) {
      // Owner
      const shirt = SHIRT_COLORS[v.shirtIdx % SHIRT_COLORS.length];
      drawOval(ctx, ownerPos.x, ownerPos.y, 6.5 * z, 2.6 * z, 'rgba(0,0,0,0.25)');
      const legSwing = ownerOnly ? 0 : Math.sin(v.animPhase) * 2.5 * z;
      drawLine(ctx, { x: ownerPos.x - 2 * z, y: ownerPos.y - 8 * z }, { x: ownerPos.x - 2 * z + legSwing, y: ownerPos.y }, '#334155', 2.3 * z);
      drawLine(ctx, { x: ownerPos.x + 2 * z, y: ownerPos.y - 8 * z }, { x: ownerPos.x + 2 * z - legSwing, y: ownerPos.y }, '#334155', 2.3 * z);
      ctx.fillStyle = shirt;
      ctx.fillRect(ownerPos.x - 5 * z, ownerPos.y - 17.2 * z - bounce * 0.4 - cheerHop, 10 * z, 10.2 * z);
      if (ownerOnly) {
        const wave = Math.sin(elapsed * 8 + v.ownerFy) * 2.2 * z;
        drawLine(ctx, { x: ownerPos.x + 4.5 * z, y: ownerPos.y - 15.2 * z - cheerHop }, { x: ownerPos.x + 8 * z + wave, y: ownerPos.y - 22.5 * z - cheerHop }, shirt, 2.2 * z);
      }
      const skin = skinFor(v);
      const hair = hairFor(v.ownerName || v.id);
      const headY = ownerPos.y - 21.2 * z - bounce * 0.4 - cheerHop;
      drawCircle(ctx, ownerPos.x, headY, 4.3 * z, skin);
      drawOval(ctx, ownerPos.x, headY - 2.4 * z, 4.4 * z, 2.3 * z, hair);
      if (ownerOnly) return;
    }

    // Ground Dog
    const coat = DOG_COATS[v.coatIdx % DOG_COATS.length];
    const accents = ['#fbf7ee', '#451a03', '#d6c7b2', '#334155'];
    const accent = accents[v.coatIdx % accents.length];
    const s = v.dogSize === 'SMALL' ? 0.80 : 1.16;
    const dY = dogPos.y - bounce * 0.65;
    drawOval(ctx, dogGroundPos.x, dogGroundPos.y, 7.5 * s * z, 3 * s * z, 'rgba(0,0,0,0.26)');

    const pawStep = Math.sin(v.animPhase * 1.4) * 2.6 * s * z;
    drawLine(ctx, { x: dogPos.x - 4.2 * s * z, y: dY - 4 * s * z }, { x: dogPos.x - 4.2 * s * z + pawStep, y: dY }, coat, 2 * s * z);
    drawLine(ctx, { x: dogPos.x + 3.5 * s * z, y: dY - 4 * s * z }, { x: dogPos.x + 3.5 * s * z - pawStep, y: dY }, coat, 2 * s * z);

    const wag = Math.sin(v.animPhase * 3.8) * 3.8 * s * z;
    drawLine(ctx, { x: dogPos.x - 6.2 * s * z, y: dY - 6.5 * s * z }, { x: dogPos.x - 10 * s * z + wag * 0.4, y: dY - 11.5 * s * z }, coat, 2.5 * s * z);
    drawOval(ctx, dogPos.x, dY - 5.9 * s * z, 7.2 * s * z, 3.9 * s * z, coat);
    drawOval(ctx, dogPos.x, dY - 6.5 * s * z, 3.2 * s * z, 2.2 * s * z, accent);

    const isDrinking = v.activity === 'DRINKING';
    const drinkBob = isDrinking ? 4.4 * s * z + Math.sin(elapsed * 12 + v.fx) * 1.1 * s * z : 0;
    const hx = dogPos.x + (isDrinking ? 8.0 : 6.8) * s * z;
    const hy = dY - 10.6 * s * z + drinkBob;
    drawCircle(ctx, hx, hy, 4.6 * s * z, coat);
    drawCircle(ctx, hx + 3.2 * s * z, hy + 0.8 * s * z, 2.1 * s * z, accent);
    drawCircle(ctx, hx + 4.3 * s * z, hy + 0.3 * s * z, 1.2 * s * z, '#1f2937');
    drawCircle(ctx, hx + 1.8 * s * z, hy - 1.2 * s * z, 1.0 * s * z, '#111827');

    if (isDrinking) {
      const tongueLen = (1.8 + ((Math.sin(elapsed * 14 + v.fx) + 1) * 0.5) * 2.2) * s * z;
      drawLine(ctx, { x: hx + 3.6 * s * z, y: hy + 1.7 * s * z }, { x: hx + 4.4 * s * z, y: hy + 1.7 * s * z + tongueLen }, '#fb7185', 1.9 * s * z);
      const rp = (elapsed * 2.2 + v.fy) % 1;
      drawOval(ctx, hx + 4.6 * s * z, hy + 4.8 * s * z, (2.8 + rp * 6.5) * z, (1.4 + rp * 3.2) * z, null, `rgba(125,211,252,${(1 - rp) * 0.85})`, 1.2 * z);
    }
  }

  function drawStaff(ctx, st, cam, W, H, selected, elapsed, catalog) {
    const z = cam.zoom;
    const pos = IsoMath.worldToScreen(st.fx, st.fy, 0, cam, W, H);
    const bounce = Math.abs(Math.sin(st.animPhase)) * 2.5 * z;
    const roleDef = catalog.STAFF_ROLES[st.role];
    if (selected) drawCircle(ctx, pos.x, pos.y, 16 * z, null, '#38bdf8', 2.4 * z);
    drawOval(ctx, pos.x, pos.y, 6.8 * z, 2.8 * z, 'rgba(0,0,0,0.25)');
    const leg = Math.sin(st.animPhase) * 2.4 * z;
    drawLine(ctx, { x: pos.x - 2 * z, y: pos.y - 7 * z }, { x: pos.x - 2 * z + leg, y: pos.y }, '#1e293b', 2.3 * z);
    drawLine(ctx, { x: pos.x + 2 * z, y: pos.y - 7 * z }, { x: pos.x + 2 * z - leg, y: pos.y }, '#1e293b', 2.3 * z);
    ctx.fillStyle = roleDef.color;
    ctx.fillRect(pos.x - 5.4 * z, pos.y - 18 * z - bounce, 10.8 * z, 11.4 * z);
    drawCircle(ctx, pos.x, pos.y - 22 * z - bounce, 4.4 * z, skinFor(st));
    if (st.role === 'CLEANER') {
      drawLine(ctx, { x: pos.x - 7.5 * z, y: pos.y - 25 * z - bounce }, { x: pos.x + 7.5 * z, y: pos.y - 25 * z - bounce }, '#1b5e20', 2.4 * z);
    } else {
      drawCircle(ctx, pos.x, pos.y - 25.5 * z - bounce, 4.2 * z, roleDef.color);
    }
  }

  function drawSelectionDiamond(ctx, x, y, w, h, cam, W, H, color) {
    const pts = [
      IsoMath.worldToScreen(x, y, 0.03, cam, W, H),
      IsoMath.worldToScreen(x + w, y, 0.03, cam, W, H),
      IsoMath.worldToScreen(x + w, y + h, 0.03, cam, W, H),
      IsoMath.worldToScreen(x, y + h, 0.03, cam, W, H)
    ];
    drawPoly(ctx, pts, color.replace(')', ',0.24)').replace('rgb(', 'rgba('), color, 2.4 * Math.min(2, cam.zoom));
  }

  function drawPlacementFootprint(ctx, x, y, w, h, cam, W, H, valid) {
    const z = Math.max(0.8, Math.min(1.8, cam.zoom));
    const pts = [
      IsoMath.worldToScreen(x, y, 0.045, cam, W, H),
      IsoMath.worldToScreen(x + w, y, 0.045, cam, W, H),
      IsoMath.worldToScreen(x + w, y + h, 0.045, cam, W, H),
      IsoMath.worldToScreen(x, y + h, 0.045, cam, W, H)
    ];
    const fill = valid ? 'rgba(74, 222, 128, 0.30)' : 'rgba(239, 68, 68, 0.34)';
    const innerStroke = valid ? '#4ade80' : '#f87171';
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(7, 24, 16, 0.88)';
    ctx.lineWidth = 4.2 * z;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = innerStroke;
    ctx.lineWidth = 2.2 * z;
    ctx.stroke();
    // Draw per-tile interior cell dividers on multi-tile footprints so every occupied tile is unmistakable
    if (w > 1 || h > 1) {
      ctx.beginPath();
      for (let dx = 1; dx < w; dx++) {
        const a = IsoMath.worldToScreen(x + dx, y, 0.045, cam, W, H);
        const b = IsoMath.worldToScreen(x + dx, y + h, 0.045, cam, W, H);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      for (let dy = 1; dy < h; dy++) {
        const a = IsoMath.worldToScreen(x, y + dy, 0.045, cam, W, H);
        const b = IsoMath.worldToScreen(x + w, y + dy, 0.045, cam, W, H);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = valid ? 'rgba(220, 252, 231, 0.72)' : 'rgba(254, 202, 202, 0.76)';
      ctx.lineWidth = 1.4 * z;
      ctx.stroke();
    }
    if (!valid) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[2].x, pts[2].y);
      ctx.moveTo(pts[1].x, pts[1].y);
      ctx.lineTo(pts[3].x, pts[3].y);
      ctx.strokeStyle = 'rgba(254, 202, 202, 0.90)';
      ctx.lineWidth = 1.8 * z;
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Renders a dual-zone placement/rotation preview for attractions with built-in waiting areas:
   * - Equipment zone in bright green (or red when invalid)
   * - Built-in waiting strip in distinct sky-blue (or red when invalid) with crisp IN / OUT badges
   * Falls back to standard drawPlacementFootprint for non-ride structures.
   */
  function drawStructurePlacementPreview(ctx, structLike, catalog, cam, W, H, valid) {
    const layout = (ParkNav && ParkNav.getWaitingAreaLayout) ? ParkNav.getWaitingAreaLayout(structLike, catalog) : null;
    if (!layout) {
      const { w, h } = ParkNav.structSize(structLike, catalog);
      drawPlacementFootprint(ctx, structLike.x, structLike.y, w, h, cam, W, H, valid);
      return;
    }

    const eb = layout.equipBox;
    const wb = layout.waitBox;
    drawPlacementFootprint(ctx, eb.x, eb.y, eb.w, eb.h, cam, W, H, valid);

    // Distinct sky-blue highlight for the built-in waiting area (turns red if combined placement is invalid)
    const z = Math.max(0.8, Math.min(1.8, cam.zoom));
    const wPts = [
      IsoMath.worldToScreen(wb.x, wb.y, 0.048, cam, W, H),
      IsoMath.worldToScreen(wb.x + wb.w, wb.y, 0.048, cam, W, H),
      IsoMath.worldToScreen(wb.x + wb.w, wb.y + wb.h, 0.048, cam, W, H),
      IsoMath.worldToScreen(wb.x, wb.y + wb.h, 0.048, cam, W, H)
    ];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(wPts[0].x, wPts[0].y);
    for (let i = 1; i < wPts.length; i++) ctx.lineTo(wPts[i].x, wPts[i].y);
    ctx.closePath();
    ctx.fillStyle = valid ? 'rgba(56, 189, 248, 0.34)' : 'rgba(239, 68, 68, 0.34)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(7, 24, 34, 0.88)';
    ctx.lineWidth = 4.0 * z;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = valid ? '#38bdf8' : '#f87171';
    ctx.lineWidth = 2.2 * z;
    ctx.stroke();

    if (wb.w > 1 || wb.h > 1) {
      ctx.beginPath();
      for (let dx = 1; dx < wb.w; dx++) {
        const a = IsoMath.worldToScreen(wb.x + dx, wb.y, 0.048, cam, W, H);
        const b = IsoMath.worldToScreen(wb.x + dx, wb.y + wb.h, 0.048, cam, W, H);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      for (let dy = 1; dy < wb.h; dy++) {
        const a = IsoMath.worldToScreen(wb.x, wb.y + dy, 0.048, cam, W, H);
        const b = IsoMath.worldToScreen(wb.x + wb.w, wb.y + dy, 0.048, cam, W, H);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.strokeStyle = valid ? 'rgba(224, 242, 254, 0.78)' : 'rgba(254, 202, 202, 0.76)';
      ctx.lineWidth = 1.4 * z;
      ctx.stroke();
    }

    // Crisp IN / OUT badge pills on entry and exit waiting tiles
    const drawBadge = (wx, wy, text, bg, border) => {
      const p = IsoMath.worldToScreen(wx, wy, 0.22, cam, W, H);
      const bw = text.length > 2 ? 28 : 22;
      const bh = 14;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(p.x - bw / 2, p.y - bh / 2, bw, bh, 4);
      else ctx.rect(p.x - bw / 2, p.y - bh / 2, bw, bh);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.font = '800 8.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, p.x, p.y + 0.5);
    };

    const [outX, outY] = layout.outDir;
    const alongX = -outY;
    const alongY = outX;
    if (layout.waitTiles.length === 1) {
      const t0 = layout.entryTile;
      drawBadge(t0.x + 0.5 + outX * 0.22 - alongX * 0.24, t0.y + 0.5 + outY * 0.22 - alongY * 0.24, 'IN', 'rgba(22,163,74,0.92)', '#bbf7d0');
      drawBadge(t0.x + 0.5 + outX * 0.22 + alongX * 0.24, t0.y + 0.5 + outY * 0.22 + alongY * 0.24, 'OUT', 'rgba(232,93,86,0.92)', '#fde68a');
    } else {
      drawBadge(layout.entryTile.x + 0.5 + outX * 0.20, layout.entryTile.y + 0.5 + outY * 0.20, 'IN', 'rgba(22,163,74,0.92)', '#bbf7d0');
      drawBadge(layout.exitTile.x + 0.5 + outX * 0.20, layout.exitTile.y + 0.5 + outY * 0.20, 'OUT', 'rgba(232,93,86,0.92)', '#fde68a');
    }
    ctx.restore();
  }

  function isConstructionGridActive(state) {
    if (!state || state.isPhotoMode || !state.tool) return false;
    return state.tool.kind === 'structure' ||
      state.tool.kind === 'relocate' ||
      state.tool.kind === 'rotate' ||
      state.tool.kind === 'fence' ||
      state.tool.kind === 'path' ||
      state.tool.kind === 'bulldoze';
  }

  function drawConstructionGridOverlay(ctx, W, H, park, state, catalog) {
    if (!isConstructionGridActive(state)) return;
    const cam = park.camera;
    const z = cam.zoom;
    const cull = 140 * Math.max(1, z);

    const ownedTiles = new Set();
    for (const plot of park.ownedPlots || []) {
      const bx = plot.px * IsoMath.PLOT_SIZE;
      const by = plot.py * IsoMath.PLOT_SIZE;
      for (let dx = 0; dx < IsoMath.PLOT_SIZE; dx++) {
        for (let dy = 0; dy < IsoMath.PLOT_SIZE; dy++) {
          ownedTiles.add(IsoMath.tileKey(bx + dx, by + dy));
        }
      }
    }

    const movingId = (state.tool.kind === 'relocate' || state.tool.kind === 'rotate') ? state.tool.structureId : null;
    const movingGate = state.tool.kind === 'relocate' && !!state.tool.movingGate;
    const occupiedTiles = new Set();
    if (!movingGate && park.entranceTile) {
      const entFp = ParkNav.entranceFootprint(park.entranceTile);
      for (const et of entFp.tiles) {
        occupiedTiles.add(IsoMath.tileKey(et.x, et.y));
      }
    }
    for (const s of park.structures || []) {
      if (movingId && s.id === movingId) continue;
      const { w, h } = ParkNav.structSize(s, catalog);
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 0; dy < h; dy++) {
          occupiedTiles.add(IsoMath.tileKey(s.x + dx, s.y + dy));
        }
      }
    }

    const boundaryEdges = [];
    const tileQuads = [];
    const occupiedQuads = [];
    const zLift = 0.036;

    for (const plot of park.ownedPlots || []) {
      const bx = plot.px * IsoMath.PLOT_SIZE;
      const by = plot.py * IsoMath.PLOT_SIZE;
      for (let dx = 0; dx < IsoMath.PLOT_SIZE; dx++) {
        for (let dy = 0; dy < IsoMath.PLOT_SIZE; dy++) {
          const tx = bx + dx;
          const ty = by + dy;
          const p0 = IsoMath.worldToScreen(tx, ty, zLift, cam, W, H);
          const p1 = IsoMath.worldToScreen(tx + 1, ty, zLift, cam, W, H);
          const p2 = IsoMath.worldToScreen(tx + 1, ty + 1, zLift, cam, W, H);
          const p3 = IsoMath.worldToScreen(tx, ty + 1, zLift, cam, W, H);
          if (Math.max(p0.x, p1.x, p2.x, p3.x) < -cull || Math.min(p0.x, p1.x, p2.x, p3.x) > W + cull) continue;
          if (Math.max(p0.y, p1.y, p2.y, p3.y) < -cull || Math.min(p0.y, p1.y, p2.y, p3.y) > H + cull) continue;

          const quad = [p0, p1, p2, p3];
          tileQuads.push(quad);
          const tk = IsoMath.tileKey(tx, ty);
          if (occupiedTiles.has(tk)) occupiedQuads.push(quad);

          if (!ownedTiles.has(IsoMath.tileKey(tx, ty - 1))) boundaryEdges.push([p0, p1]);
          if (!ownedTiles.has(IsoMath.tileKey(tx + 1, ty))) boundaryEdges.push([p1, p2]);
          if (!ownedTiles.has(IsoMath.tileKey(tx, ty + 1))) boundaryEdges.push([p2, p3]);
          if (!ownedTiles.has(IsoMath.tileKey(tx - 1, ty))) boundaryEdges.push([p3, p0]);
        }
      }
    }

    ctx.save();
    // 1. Occupied-tile amber tint so players immediately distinguish free vs occupied tiles
    if (occupiedQuads.length > 0) {
      ctx.beginPath();
      for (const q of occupiedQuads) {
        ctx.moveTo(q[0].x, q[0].y);
        ctx.lineTo(q[1].x, q[1].y);
        ctx.lineTo(q[2].x, q[2].y);
        ctx.lineTo(q[3].x, q[3].y);
        ctx.closePath();
      }
      ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
      ctx.fill();
    }

    // 2. High-contrast buildable grid lines (dark shadow pass + crisp light inner pass)
    if (tileQuads.length > 0) {
      ctx.beginPath();
      for (const q of tileQuads) {
        ctx.moveTo(q[0].x, q[0].y);
        ctx.lineTo(q[1].x, q[1].y);
        ctx.lineTo(q[2].x, q[2].y);
        ctx.lineTo(q[3].x, q[3].y);
        ctx.closePath();
      }
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(6, 24, 16, 0.44)';
      ctx.lineWidth = Math.max(1.3, Math.min(2.6, 1.65 * z));
      ctx.stroke();

      ctx.strokeStyle = 'rgba(236, 253, 245, 0.56)';
      ctx.lineWidth = Math.max(0.75, Math.min(1.5, 0.95 * z));
      ctx.stroke();
    }

    // 3. Bold outer park boundary framing the owned playable area
    if (boundaryEdges.length > 0) {
      ctx.beginPath();
      for (const [a, b] of boundaryEdges) {
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(5, 22, 15, 0.92)';
      ctx.lineWidth = Math.max(4.4, Math.min(7.5, 5.2 * z));
      ctx.stroke();

      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = Math.max(2.2, Math.min(3.8, 2.6 * z));
      ctx.stroke();
    }
    ctx.restore();
  }

  function render(ctx, W, H, state, catalog) {
    const park = state.parks[state.activeParkId];
    const theme = catalog.PARKS[park.parkId];
    const cam = park.camera;
    const elapsed = state.elapsedSec;
    const rotDeg = cam.rotationDegrees;
    const z = cam.zoom;

    // 1. Sky backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, state.goldenHour ? theme.skyGoldenTop : theme.skyDayTop);
    grad.addColorStop(1, state.goldenHour ? theme.skyGoldenBottom : theme.skyDayBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Weather sky tint
    if (park.weather === 'RAINY') {
      ctx.fillStyle = 'rgba(30, 58, 95, 0.25)';
      ctx.fillRect(0, 0, W, H);
    } else if (park.weather === 'CLOUDY') {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.14)';
      ctx.fillRect(0, 0, W, H);
    }

    // 2. Locked Expansion Parcels
    const showExpand = state.activeTab === 'land' && state.dockExpanded && !state.isPhotoMode;
    for (let px = 0; px < 3; px++) {
      for (let py = 0; py < 3; py++) {
        if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
        const adj = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
        const x0 = px * IsoMath.PLOT_SIZE;
        const y0 = py * IsoMath.PLOT_SIZE;
        const pts = [
          IsoMath.worldToScreen(x0, y0, -0.06, cam, W, H),
          IsoMath.worldToScreen(x0 + 12, y0, -0.06, cam, W, H),
          IsoMath.worldToScreen(x0 + 12, y0 + 12, -0.06, cam, W, H),
          IsoMath.worldToScreen(x0, y0 + 12, -0.06, cam, W, H)
        ];
        drawPoly(
          ctx,
          pts,
          showExpand && adj ? 'rgba(244,185,66,0.22)' : adj ? 'rgba(15,37,27,0.34)' : 'rgba(15,37,27,0.16)',
          showExpand && adj ? '#f4b942' : 'rgba(255,255,255,0.22)',
          showExpand && adj ? 2.4 : 1
        );
      }
    }

    // 3. Owned Terrain + Earth Slab Skirts + Paths + Paddocks
    for (const plot of park.ownedPlots) {
      const x0 = plot.px * 12;
      const y0 = plot.py * 12;
      const corners = [[x0, y0], [x0 + 12, y0], [x0 + 12, y0 + 12], [x0, y0 + 12]];
      const topPts = corners.map(([cx, cy]) => IsoMath.worldToScreen(cx, cy, 0, cam, W, H));
      const botPts = corners.map(([cx, cy]) => IsoMath.worldToScreen(cx, cy, -0.38, cam, W, H));
      let fi = 0;
      for (let i = 1; i < 4; i++) if (botPts[i].y > botPts[fi].y) fi = i;
      const pi = (fi + 3) % 4;
      const ni = (fi + 1) % 4;
      drawPoly(ctx, [topPts[fi], topPts[pi], botPts[pi], botPts[fi]], park.parkId === 'DOWNTOWN_ROOFTOP' ? '#475569' : '#6b4f35');
      drawPoly(ctx, [topPts[fi], topPts[ni], botPts[ni], botPts[fi]], park.parkId === 'DOWNTOWN_ROOFTOP' ? '#334155' : '#533c27');
    }

    const paddockLookup = new Map();
    for (const pad of park.paddocks || []) {
      for (const tk of pad.tiles) paddockLookup.set(tk, pad.rule);
    }

    const cull = 120 * Math.max(1, z);
    for (const plot of park.ownedPlots) {
      const bx = plot.px * 12;
      const by = plot.py * 12;
      for (let dx = 0; dx < 12; dx++) {
        for (let dy = 0; dy < 12; dy++) {
          const tx = bx + dx;
          const ty = by + dy;
          const c0 = IsoMath.worldToScreen(tx, ty, 0, cam, W, H);
          const c1 = IsoMath.worldToScreen(tx + 1, ty, 0, cam, W, H);
          const c2 = IsoMath.worldToScreen(tx + 1, ty + 1, 0, cam, W, H);
          const c3 = IsoMath.worldToScreen(tx, ty + 1, 0, cam, W, H);
          if (Math.max(c0.x, c1.x, c2.x, c3.x) < -cull || Math.min(c0.x, c1.x, c2.x, c3.x) > W + cull) continue;
          if (Math.max(c0.y, c1.y, c2.y, c3.y) < -cull || Math.min(c0.y, c1.y, c2.y, c3.y) > H + cull) continue;

          const tk = IsoMath.tileKey(tx, ty);
          const pTier = park.pathTiles[tk];
          const fill = pTier
            ? catalog.PATH_TIERS[pTier - 1].top
            : (tx + ty) % 2 === 0 ? theme.grassLight : theme.grassDark;
          const stroke = pTier ? catalog.PATH_TIERS[pTier - 1].accent : 'rgba(20,50,30,0.18)';
          drawPoly(ctx, [c0, c1, c2, c3], fill, stroke, pTier === 5 ? 1.8 : 0.8);

          const rule = paddockLookup.get(tk);
          if (rule) {
            drawPoly(
              ctx,
              [c0, c1, c2, c3],
              rule === 'SMALL_ONLY' ? 'rgba(56,189,248,0.16)' : rule === 'LARGE_ONLY' ? 'rgba(245,158,11,0.16)' : 'rgba(74,222,128,0.13)'
            );
          }
        }
      }
    }

    // 3b. High-Contrast Construction Grid & Outer Park Boundary during active build/move modes
    drawConstructionGridOverlay(ctx, W, H, park, state, catalog);

    // 4. Depth-Sorted Painter Queue
    const queue = [];
    const entQueueFp = ParkNav.entranceFootprint(park.entranceTile);
    queue.push({
      kind: 'entrance',
      depth: IsoMath.depthKey(entQueueFp.centerX + entQueueFp.outward[0] * 0.2, entQueueFp.centerY + entQueueFp.outward[1] * 0.2, rotDeg),
      tile: park.entranceTile
    });

    const gateRules = new Map();
    for (const pad of park.paddocks || []) {
      for (const ge of pad.gateEdges) gateRules.set(ge, pad.rule);
    }
    for (const [ek, seg] of Object.entries(park.fences)) {
      const [[ax, ay], [bx, by]] = IsoMath.edgeEndpoints(seg);
      queue.push({
        kind: 'fence',
        depth: IsoMath.depthKey((ax + bx) * 0.5, (ay + by) * 0.5, rotDeg) - 0.05,
        seg,
        rule: gateRules.get(ek)
      });
    }

    const structIdSet = new Set();
    for (const s of park.structures) {
      structIdSet.add(s.id);
      const { w, h } = ParkNav.structSize(s, catalog);
      queue.push({
        kind: 'struct',
        depth: IsoMath.depthKey(s.x + w * 0.5, s.y + h * 0.5, rotDeg) + 0.12,
        s
      });
    }

    const ridersByStruct = new Map();
    for (const v of park.visitors) {
      if (v.activity === 'PLAYING' && v.activeRideStructureId && structIdSet.has(v.activeRideStructureId)) {
        if (!v.fetchState) {
          if (!ridersByStruct.has(v.activeRideStructureId)) ridersByStruct.set(v.activeRideStructureId, []);
          ridersByStruct.get(v.activeRideStructureId).push(v);
        } else {
          // Fetching dog moves freely in world space while owner watches from waiting area
          queue.push({
            kind: 'visitor',
            depth: IsoMath.depthKey(v.fx, v.fy, rotDeg) + 0.19,
            v,
            ownerOnly: false,
            dogOnly: true
          });
        }
        queue.push({
          kind: 'visitor',
          depth: IsoMath.depthKey(v.ownerFx, v.ownerFy, rotDeg) + 0.18,
          v,
          ownerOnly: true,
          dogOnly: false
        });
      } else {
        queue.push({
          kind: 'visitor',
          depth: IsoMath.depthKey(v.fx, v.fy, rotDeg) + 0.18,
          v,
          ownerOnly: false,
          dogOnly: false
        });
      }
    }

    for (const ball of park.activeFetchBalls || []) {
      if (!ball || ball.state === 'RETURNED') continue;
      queue.push({
        kind: 'fetch_ball',
        depth: IsoMath.depthKey(ball.x, ball.y, rotDeg) + (ball.state === 'IN_FLIGHT' ? 0.35 : 0.22),
        ball
      });
    }

    for (const l of park.litter) {
      queue.push({ kind: 'litter', depth: IsoMath.depthKey(l.fx, l.fy, rotDeg), l });
    }
    for (const st of park.staff) {
      queue.push({ kind: 'staff', depth: IsoMath.depthKey(st.fx, st.fy, rotDeg) + 0.2, st });
    }

    queue.sort((a, b) => a.depth - b.depth);

    const sel = state.inspector;
    const selectedVisitorId = sel && sel.kind === 'visitor' ? sel.id : null;

    for (const item of queue) {
      if (item.kind === 'entrance') {
        const movingGateAtGhost = state.tool.kind === 'relocate' && state.tool.movingGate && state.ghost && state.ghost.tile;
        if (!movingGateAtGhost) {
          drawEntranceGate(ctx, item.tile, cam, W, H, state.goldenHour, 1);
        }
        if ((sel && sel.kind === 'entrance') || (state.tool.kind === 'relocate' && state.tool.movingGate)) {
          const entSelFp = ParkNav.entranceFootprint(item.tile);
          drawSelectionDiamond(ctx, entSelFp.x, entSelFp.y, entSelFp.w, entSelFp.h, cam, W, H, 'rgb(250,204,21)');
        }
      } else if (item.kind === 'fence') {
        drawFence(ctx, item.seg, cam, W, H, catalog, item.rule, 1);
      } else if (item.kind === 'struct') {
        const isMoving = state.tool.kind === 'relocate' && state.tool.structureId === item.s.id;
        const isRotating = state.tool.kind === 'rotate' && state.tool.structureId === item.s.id;
        const movingPreviewAtGhost = isMoving && state.ghost && state.ghost.tile;
        if (!movingPreviewAtGhost) {
          const renderedStruct = (isMoving || isRotating) ? { ...item.s, rotation: state.itemRotation } : item.s;
          drawStructure(
            ctx,
            renderedStruct,
            cam,
            W,
            H,
            elapsed,
            catalog,
            isRotating ? 0.86 : isMoving ? 0.68 : 1,
            state.goldenHour,
            ridersByStruct.get(item.s.id) || [],
            selectedVisitorId
          );
        }
        if (isRotating) {
          const rotPreview = { ...item.s, rotation: state.itemRotation };
          const rotValid = state.ghost ? !!state.ghost.valid : true;
          drawStructurePlacementPreview(ctx, rotPreview, catalog, cam, W, H, rotValid);
        } else if (isMoving || (sel && sel.kind === 'structure' && sel.id === item.s.id)) {
          const { w, h } = ParkNav.structSize(isMoving ? { ...item.s, rotation: state.itemRotation } : item.s, catalog);
          drawSelectionDiamond(ctx, item.s.x, item.s.y, w, h, cam, W, H, isMoving ? 'rgb(250,204,21)' : 'rgb(244,185,66)');
        }
      } else if (item.kind === 'litter') {
        const p = IsoMath.worldToScreen(item.l.fx, item.l.fy, 0.04, cam, W, H);
        drawOval(ctx, p.x, p.y, 5 * z, 2.2 * z, 'rgba(0,0,0,0.3)');
        drawCircle(ctx, p.x, p.y, 3.6 * z, '#5d3a1a');
        drawCircle(ctx, p.x, p.y - 2 * z, 2.2 * z, '#7b4d25');
      } else if (item.kind === 'visitor') {
        drawVisitor(ctx, item.v, cam, W, H, selectedVisitorId === item.v.id, elapsed, item.ownerOnly, item.dogOnly);
      } else if (item.kind === 'fetch_ball') {
        drawFetchBall2D(ctx, item.ball, cam, W, H, elapsed);
      } else if (item.kind === 'staff') {
        drawStaff(ctx, item.st, cam, W, H, sel && sel.kind === 'staff' && sel.id === item.st.id, elapsed, catalog);
      }
    }

    // 5. Move / Placement Ghost Preview
    if (!state.isPhotoMode && state.ghost) {
      const g = state.ghost;
      if (state.tool.kind === 'path' && g.tile) {
        drawPlacementFootprint(ctx, g.tile.x, g.tile.y, 1, 1, cam, W, H, g.valid);
      } else if (state.tool.kind === 'fence' && g.edge) {
        drawFence(ctx, { ...g.edge, tier: state.tool.tier, isGate: state.tool.isGate }, cam, W, H, catalog, null, 0.72);
      } else if (state.tool.kind === 'structure' && g.tile) {
        const fake = { id: 'ghost', type: state.tool.type, x: g.tile.x, y: g.tile.y, rotation: state.itemRotation, tier: 1, waitingTier: 1, condition: 100 };
        drawStructurePlacementPreview(ctx, fake, catalog, cam, W, H, g.valid);
        drawStructure(ctx, fake, cam, W, H, elapsed, catalog, 0.66, false, [], null);
      } else if (state.tool.kind === 'relocate') {
        if (state.tool.movingGate) {
          for (const plot of park.ownedPlots) {
            const bx = plot.px * 12;
            const by = plot.py * 12;
            for (let dx = 0; dx < 12; dx++) {
              for (let dy = 0; dy < 12; dy++) {
                if (ParkNav.isBoundaryEdgeTile(park, bx + dx, by + dy)) {
                  drawSelectionDiamond(ctx, bx + dx, by + dy, 1, 1, cam, W, H, 'rgb(74,222,128)');
                }
              }
            }
          }
          if (g.tile) {
            const ghostFp = ParkNav.entranceFootprint(g.tile);
            drawPlacementFootprint(ctx, ghostFp.x, ghostFp.y, ghostFp.w, ghostFp.h, cam, W, H, g.valid);
            drawEntranceGate(ctx, g.tile, cam, W, H, false, 0.65);
          }
        } else if (state.tool.structureId && g.tile) {
          const orig = park.structures.find((x) => x.id === state.tool.structureId);
          if (orig) {
            const fake = { ...orig, x: g.tile.x, y: g.tile.y, rotation: state.itemRotation };
            drawStructurePlacementPreview(ctx, fake, catalog, cam, W, H, g.valid);
            drawStructure(ctx, fake, cam, W, H, elapsed, catalog, 0.68, false, [], null);
          }
        }
      } else if (state.tool.kind === 'bulldoze' && g.tile) {
        drawPlacementFootprint(ctx, g.tile.x, g.tile.y, 1, 1, cam, W, H, false);
      }
    }

    // 6. Upgraded 5-Weather Atmospheric Effects & Golden Hour Glow
    drawWeatherAtmosphere(ctx, W, H, park, state, elapsed);

    // 7. Floating White Pill Visitor Thought Bubbles
    drawVisitorThoughtBubbles(ctx, W, H, park, cam, z);

    // 8. Floating Cash & Happiness Popups
    ctx.font = `700 ${Math.round(13 * Math.min(1.25, Math.max(0.85, z)))}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    for (const pop of park.popups) {
      const prog = pop.age / pop.maxAge;
      const p = IsoMath.worldToScreen(pop.fx, pop.fy, 1.0 + prog * 1.1, cam, W, H);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - prog);
      ctx.fillStyle = 'rgba(11,31,22,0.75)';
      ctx.fillText(pop.text, p.x + 1, p.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, p.x, p.y);
      ctx.restore();
    }
  }

  function drawRoundedRectPath(ctx, x, y, w, h, rad) {
    const r = Math.min(rad, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function drawVisitorThoughtBubbles(ctx, W, H, park, cam, z) {
    const fontSize = Math.round(11.5 * Math.min(1.18, Math.max(0.9, z * 0.95)));
    ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    let shown = 0;
    for (const v of park.visitors) {
      if (!v.thoughtBubble || v.thoughtBubble.timer <= 0 || shown >= 2) continue;
      const tb = v.thoughtBubble;
      const maxT = tb.maxTimer || 4.2;
      const fadeIn = Math.min(1, (maxT - tb.timer) / 0.25);
      const fadeOut = Math.min(1, tb.timer / 0.45);
      const alpha = Math.max(0, Math.min(fadeIn, fadeOut));
      if (alpha <= 0.02) continue;

      const anchorZ = v.activity === 'PLAYING' ? 1.55 : 1.15;
      const p = IsoMath.worldToScreen(v.fx, v.fy, anchorZ, cam, W, H);
      if (p.x < -80 || p.x > W + 80 || p.y < 40 || p.y > H + 40) continue;

      const padX = 11;
      const textW = ctx.measureText(tb.text).width;
      const pillW = textW + padX * 2;
      const pillH = fontSize + 10;
      const bx = Math.max(12, Math.min(W - pillW - 12, p.x - pillW * 0.5));
      const by = Math.max(54, p.y - pillH - 8);

      ctx.save();
      ctx.globalAlpha = alpha;
      // Soft ambient drop shadow
      ctx.fillStyle = 'rgba(11,31,22,0.22)';
      drawRoundedRectPath(ctx, bx, by + 2.5, pillW, pillH, 7);
      ctx.fill();
      // Crisp white pill thought bubble
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      drawRoundedRectPath(ctx, bx, by, pillW, pillH, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.14)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Crisp dark typography
      ctx.fillStyle = '#0f172a';
      ctx.fillText(tb.text, bx + pillW * 0.5, by + pillH * 0.5 + 0.5);
      ctx.restore();
      shown++;
    }
    ctx.textBaseline = 'alphabetic';
  }

  function renderHorizonSky(ctx, W, H, state, catalog) {
    const park = state.parks[state.activeParkId];
    const cam = park.camera;
    const elapsed = state.elapsedSec;
    const golden = !!state.goldenHour;
    const parkId = park.parkId || 'NEIGHBORHOOD_MEADOW';
    const rawHz = IsoMath.horizonY ? IsoMath.horizonY(cam, H) : H * 0.22;
    const hY = Math.max(H * 0.08, Math.min(H * 0.78, rawHz));
    const hzFrac = Math.max(0.10, Math.min(0.78, hY / Math.max(1, H)));

    // 1. Storybook Cel-Shaded Sky Gradient tracking park & golden hour (matches app icon blueprint sky & warm sunlit cream horizon)
    const topCol = golden
      ? '#312352'
      : parkId === 'LAKESIDE_RETREAT'
        ? '#1d62a8'
        : parkId === 'DOWNTOWN_ROOFTOP'
          ? '#2665a6'
          : '#2975c4';
    const midCol = golden
      ? '#df7b54'
      : parkId === 'LAKESIDE_RETREAT'
        ? '#6fc0ea'
        : parkId === 'DOWNTOWN_ROOFTOP'
          ? '#82bfe6'
          : '#7cc8ec';
    const hzCol = golden
      ? '#fef0a8'
      : parkId === 'LAKESIDE_RETREAT'
        ? '#def5fc'
        : parkId === 'DOWNTOWN_ROOFTOP'
          ? '#e8f1f8'
          : '#e8f7ea';
    const groundCol = golden
      ? (parkId === 'LAKESIDE_RETREAT' ? '#1d3e53' : parkId === 'DOWNTOWN_ROOFTOP' ? '#1e1b30' : '#263829')
      : (parkId === 'LAKESIDE_RETREAT' ? '#1b6482' : parkId === 'DOWNTOWN_ROOFTOP' ? '#33445c' : '#3a7342');

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, topCol);
    grad.addColorStop(Math.max(0.05, Math.min(0.50, hzFrac * 0.55)), midCol);
    grad.addColorStop(hzFrac, hzCol);
    grad.addColorStop(Math.min(1, hzFrac + 0.24), groundCol);
    grad.addColorStop(1, groundCol);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const yawFrac = (((cam.rotationDegrees % 360) + 360) % 360) / 360;
    const yawOffset = -yawFrac * W * 1.6;

    // 2. Visible Sun Disc + Stepped Cel Corona + Diagonal Sunbeams
    const sunX = W * 0.82 + Math.sin(yawFrac * Math.PI * 2) * W * 0.14;
    const sunY = Math.max(H * 0.06, Math.min(H * 0.34, hY - H * 0.14));
    const coronaR = W * 0.30;
    const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, coronaR);
    if (golden) {
      sg.addColorStop(0, 'rgba(255,247,204,0.65)');
      sg.addColorStop(0.35, 'rgba(251,191,36,0.30)');
      sg.addColorStop(0.68, 'rgba(249,115,22,0.10)');
      sg.addColorStop(1, 'rgba(249,115,22,0)');
    } else {
      sg.addColorStop(0, 'rgba(255,253,240,0.58)');
      sg.addColorStop(0.35, 'rgba(254,240,138,0.24)');
      sg.addColorStop(0.68, 'rgba(255,255,255,0.08)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
    }
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sunX, sunY, coronaR, 0, Math.PI * 2);
    ctx.fill();
    drawCircle(ctx, sunX, sunY, golden ? 25 : 19, golden ? 'rgba(254,215,102,0.30)' : 'rgba(254,249,195,0.28)');
    drawCircle(ctx, sunX, sunY, golden ? 19 : 14, golden ? 'rgba(255,248,214,0.95)' : 'rgba(255,253,240,0.92)');

    // Volumetric sunbeam shafts
    const beamCol = golden ? 'rgba(252,211,77,0.12)' : 'rgba(255,251,235,0.08)';
    for (let b = 0; b < 3; b++) {
      const bx0 = sunX + (b - 1) * 12;
      const bx1 = sunX - W * (0.28 + b * 0.14);
      const by1 = Math.min(H, hY + 95);
      drawPoly(ctx, [
        { x: bx0 - 14, y: sunY },
        { x: bx0 + 20, y: sunY },
        { x: bx1 + 66, y: by1 },
        { x: bx1 - 24, y: by1 }
      ], beamCol);
    }

    // 3. Cel-Shaded Storybook Cumulus Clouds (crisp sunlit cream crown, cool shaded belly & soft ink underside rim)
    const cloudCrown = golden ? 'rgba(255,244,214,0.92)' : 'rgba(255,255,252,0.92)';
    const cloudMid = golden ? 'rgba(252,214,174,0.84)' : 'rgba(232,243,252,0.84)';
    const cloudShade = golden ? 'rgba(196,120,114,0.58)' : 'rgba(154,186,214,0.54)';
    const cloudInk = golden ? 'rgba(92,50,58,0.28)' : 'rgba(54,84,116,0.24)';
    const span = W + 280;
    for (let i = 0; i < 6; i++) {
      const rawX = i * 230 + elapsed * (5.5 + (i % 3) * 1.8) + yawOffset * 0.45;
      const cx = ((rawX % span) + span) % span - 140;
      const cy = Math.max(22, Math.min(Math.max(22, hY - 14), hY - 38 - (i % 3) * 34));
      const sc = 0.85 + (i % 3) * 0.24;
      // Soft cel ink shadow rim along cloud underside
      drawOval(ctx, cx, cy + 7.2 * sc, 47.5 * sc, 9.8 * sc, cloudInk);
      // Cool shaded cloud belly
      drawOval(ctx, cx, cy + 5.0 * sc, 45.5 * sc, 9.2 * sc, cloudShade);
      // Midtone puffs
      drawCircle(ctx, cx - 23 * sc, cy - 1 * sc, 17.5 * sc, cloudMid);
      drawCircle(ctx, cx + 2 * sc, cy - 9 * sc, 23.5 * sc, cloudMid);
      drawCircle(ctx, cx + 26 * sc, cy, 16.5 * sc, cloudMid);
      drawCircle(ctx, cx - 34 * sc, cy + 3 * sc, 13 * sc, cloudMid);
      // Bright sunlit cel highlight caps shifted toward top-right sun
      drawCircle(ctx, cx - 20 * sc, cy - 4.5 * sc, 13.5 * sc, cloudCrown);
      drawCircle(ctx, cx + 4.5 * sc, cy - 13 * sc, 18.5 * sc, cloudCrown);
      drawCircle(ctx, cx + 28 * sc, cy - 3 * sc, 12.2 * sc, cloudCrown);
    }

    // 4. Park-Specific 360-Degree Cel-Shaded Distant Horizon Vista with crisp ridge contours
    const ridgeInk = golden ? 'rgba(66,34,44,0.34)' : 'rgba(34,62,84,0.28)';
    if (parkId === 'LAKESIDE_RETREAT') {
      const farMtn = golden ? 'rgba(116,82,118,0.62)' : 'rgba(84,132,168,0.58)';
      const nearMtn = golden ? 'rgba(80,58,88,0.78)' : 'rgba(42,98,118,0.74)';
      ctx.beginPath();
      ctx.moveTo(0, hY + 26);
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const a = (u + yawFrac * 0.8) * Math.PI * 2;
        const peak = Math.abs(Math.sin(a * 2)) * 44 + Math.abs(Math.cos(a * 3 + 0.9)) * 28 + 14;
        ctx.lineTo(u * W, hY + 6 - peak);
      }
      ctx.lineTo(W, hY + 26);
      ctx.closePath();
      ctx.fillStyle = farMtn;
      ctx.fill();
      ctx.strokeStyle = ridgeInk;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, hY + 28);
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const a = (u + yawFrac * 1.15) * Math.PI * 2;
        const peak = Math.abs(Math.sin(a * 3 + 1.4)) * 26 + Math.abs(Math.cos(a * 5)) * 12 + 8;
        ctx.lineTo(u * W, hY + 12 - peak);
      }
      ctx.lineTo(W, hY + 28);
      ctx.closePath();
      ctx.fillStyle = nearMtn;
      ctx.fill();
      ctx.strokeStyle = ridgeInk;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Shimmering wide distant cel mountain lake band
      const lakeGrad = ctx.createLinearGradient(0, hY + 8, 0, Math.min(H, hY + 185));
      lakeGrad.addColorStop(0, golden ? '#42728f' : '#2c92ba');
      lakeGrad.addColorStop(1, golden ? '#1d3e53' : '#16607d');
      ctx.fillStyle = lakeGrad;
      ctx.fillRect(0, hY + 8, W, Math.max(0, H - (hY + 8)));

      // Crisp cel sun-glint lake sparkles
      ctx.strokeStyle = golden ? 'rgba(254,240,164,0.48)' : 'rgba(232,250,255,0.44)';
      ctx.lineWidth = 1.8;
      for (let r = 0; r < 14; r++) {
        const ry = hY + 16 + r * 9.5;
        if (ry > H) break;
        const drift = Math.sin(elapsed * 1.8 + r * 1.3) * 14;
        const rx = Math.max(20, Math.min(W - 20, sunX + ((r % 5) - 2) * 38 + drift));
        const halfLen = (16 + (r % 4) * 10) * (1 - r * 0.03);
        ctx.beginPath();
        ctx.moveTo(rx - halfLen, ry);
        ctx.lineTo(rx + halfLen, ry);
        ctx.stroke();
      }
    } else if (parkId === 'DOWNTOWN_ROOFTOP') {
      const farSky = golden ? 'rgba(74,53,92,0.68)' : 'rgba(92,120,148,0.60)';
      const nearSky = golden ? 'rgba(46,35,64,0.85)' : 'rgba(48,70,94,0.82)';
      const winGlow = golden ? 'rgba(253,230,138,0.58)' : 'rgba(208,236,255,0.34)';
      const roofRim = golden ? 'rgba(254,215,130,0.42)' : 'rgba(226,242,255,0.34)';
      const count = 18;
      const slotW = W / (count - 2);
      for (let layer = 0; layer < 2; layer++) {
        const col = layer === 0 ? farSky : nearSky;
        const parallax = layer === 0 ? 0.75 : 1.25;
        const baseY = hY + 26 + layer * 10;
        const wrap = W + slotW * 2;
        for (let i = 0; i < count; i++) {
          const rawIdx = i + layer * 37;
          const sx = (((i * slotW + yawOffset * parallax * 0.55) % wrap) + wrap) % wrap - slotW;
          const bw = slotW * (0.58 + ((rawIdx * 17) % 5) * 0.09);
          const bh = (layer === 0 ? 32 : 22) + ((rawIdx * 29) % 7) * (layer === 0 ? 11 : 9);
          ctx.fillStyle = col;
          ctx.fillRect(sx, baseY - bh, bw, bh + 120);
          ctx.strokeStyle = ridgeInk;
          ctx.lineWidth = 1.2;
          ctx.strokeRect(sx, baseY - bh, bw, bh + 120);
          ctx.fillStyle = roofRim;
          ctx.fillRect(sx + 1, baseY - bh + 1, bw - 2, 2.2);
          ctx.strokeStyle = winGlow;
          ctx.lineWidth = 1.4;
          for (let wy = baseY - bh + 8; wy < baseY - 6; wy += 8.5) {
            ctx.beginPath();
            ctx.moveTo(sx + 4, wy);
            ctx.lineTo(sx + bw - 4, wy);
            ctx.stroke();
          }
        }
      }
    } else {
      // NEIGHBORHOOD_MEADOW: rolling cel-shaded sunlit hills & distant storybook gabled cottages
      const farHill = golden ? 'rgba(112,86,70,0.54)' : 'rgba(78,150,96,0.52)';
      const nearHill = golden ? 'rgba(72,58,44,0.74)' : 'rgba(46,118,70,0.70)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const a = (u + yawFrac * 0.75) * Math.PI * 2;
        const h = Math.sin(a * 2) * 18 + Math.cos(a * 3 + 0.8) * 11 + 24;
        ctx.lineTo(u * W, hY + 14 - h);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = farHill;
      ctx.fill();
      ctx.strokeStyle = ridgeInk;
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const a = (u + yawFrac * 1.1) * Math.PI * 2;
        const h = Math.cos(a * 2 + 0.5) * 14 + Math.sin(a * 4) * 7 + 16;
        ctx.lineTo(u * W, hY + 24 - h);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fillStyle = nearHill;
      ctx.fill();
      ctx.strokeStyle = ridgeInk;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      const cottageWall = golden ? 'rgba(154,108,82,0.72)' : 'rgba(245,238,220,0.74)';
      const cottageRoof = golden ? 'rgba(110,56,44,0.78)' : 'rgba(198,84,58,0.78)';
      const cSpan = W + 160;
      for (let i = 0; i < 7; i++) {
        const hx = (((i * 185 + yawOffset * 0.85) % cSpan) + cSpan) % cSpan - 80;
        const hy = hY + 8 + (i % 3) * 4;
        ctx.fillStyle = cottageWall;
        ctx.fillRect(hx - 10, hy - 9, 20, 11);
        ctx.strokeStyle = ridgeInk;
        ctx.lineWidth = 1.0;
        ctx.strokeRect(hx - 10, hy - 9, 20, 11);
        drawPoly(ctx, [
          { x: hx - 13, y: hy - 9 },
          { x: hx, y: hy - 18 },
          { x: hx + 13, y: hy - 9 }
        ], cottageRoof, ridgeInk, 1.1);
      }
    }

    // 5. Weather sky tint (all 5 weather states)
    if (park.weather === 'RAINY') {
      ctx.fillStyle = 'rgba(30, 58, 95, 0.28)';
      ctx.fillRect(0, 0, W, H);
    } else if (park.weather === 'CLOUDY') {
      ctx.fillStyle = 'rgba(100, 116, 139, 0.16)';
      ctx.fillRect(0, 0, W, H);
    } else if (park.weather === 'HEATWAVE') {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.14)';
      ctx.fillRect(0, 0, W, H);
    } else if (park.weather === 'BREEZY') {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.08)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawWeatherAtmosphere(ctx, W, H, park, state, elapsed) {
    const weather = park.weather || 'SUNNY';
    const golden = !!state.goldenHour;

    if (weather === 'RAINY') {
      // Subtle cool slate overcast wash
      ctx.fillStyle = 'rgba(20, 42, 72, 0.10)';
      ctx.fillRect(0, 0, W, H);

      // Layer 1: Distant fine mist rain streaks (parallax slower)
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let i = 0; i < 42; i++) {
        const rx = (((i * 61 + elapsed * 115) % (W + 90)) + (W + 90)) % (W + 90) - 45;
        const ry = (((i * 97 + elapsed * 310) % (H + 90)) + (H + 90)) % (H + 90) - 45;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4.5, ry + 13);
      }
      ctx.stroke();

      // Layer 2: Foreground crisp angled raindrops (batched into one path)
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.52)';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      for (let i = 0; i < 48; i++) {
        const rx = (((i * 83 + elapsed * 165) % (W + 100)) + (W + 100)) % (W + 100) - 50;
        const ry = (((i * 131 + elapsed * 510) % (H + 100)) + (H + 100)) % (H + 100) - 50;
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 7, ry + 22);
      }
      ctx.stroke();

      // Layer 3: Expanding double-ring puddle splash ripples across the ground plane
      for (let i = 0; i < 12; i++) {
        const ph = (elapsed * 1.35 + i * 0.27) % 1;
        const sx = ((i * 197 + Math.floor(elapsed * 1.35 + i * 0.27) * 89) % Math.max(1, W - 80)) + 40;
        const sy = H * 0.34 + ((i * 137 + Math.floor(elapsed * 1.35 + i * 0.27) * 53) % Math.max(1, Math.round(H * 0.58)));
        const aOuter = (1 - ph) * 0.44;
        const rOuter = 3 + ph * 14;
        drawOval(ctx, sx, sy, rOuter, rOuter * 0.46, null, `rgba(224,242,254,${aOuter.toFixed(2)})`, 1.1);
        if (ph > 0.25) {
          const ph2 = (ph - 0.25) / 0.75;
          const rInner = 2 + ph2 * 8.5;
          drawOval(ctx, sx, sy, rInner, rInner * 0.46, null, `rgba(186,230,253,${((1 - ph2) * 0.30).toFixed(2)})`, 0.9);
        }
      }
      ctx.restore();
    } else if (weather === 'CLOUDY') {
      // Drifting layered volumetric cloud shadows moving smoothly across the park
      ctx.fillStyle = 'rgba(51, 65, 85, 0.08)';
      ctx.fillRect(0, 0, W, H);
      const span = W + 340;
      for (let i = 0; i < 4; i++) {
        const cx = (((i * 310 + elapsed * (18 + i * 4)) % span) + span) % span - 170;
        const cy = H * (0.28 + (i % 3) * 0.22);
        const rx = 125 + (i % 2) * 55;
        const ry = 44 + (i % 3) * 14;
        drawOval(ctx, cx, cy, rx, ry, 'rgba(30, 41, 59, 0.085)');
        drawOval(ctx, cx + rx * 0.34, cy - ry * 0.22, rx * 0.68, ry * 0.72, 'rgba(30, 41, 59, 0.06)');
      }
    } else if (weather === 'BREEZY') {
      // Curved translucent sinusoidal wind ribbons + spinning dual-tone meadow leaves
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const prog = (elapsed * (0.34 + i * 0.04) + i * 0.21) % 1;
        const x0 = -120 + prog * (W + 240);
        const yBase = H * (0.18 + i * 0.15);
        const ribLen = 110 + (i % 3) * 32;
        const alpha = Math.sin(prog * Math.PI) * 0.28;
        ctx.strokeStyle = `rgba(240, 249, 255, ${alpha.toFixed(2)})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let s = 0; s <= 12; s++) {
          const f = s / 12;
          const px = x0 + f * ribLen;
          const py = yBase + Math.sin(f * Math.PI * 2 + elapsed * 3.5 + i) * 10;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      // Spinning dual-tone meadow leaves riding the breeze
      const leafCols = ['#4ade80', '#22c55e', '#facc15', '#86efac', '#fb923c'];
      for (let i = 0; i < 12; i++) {
        const lx = (((i * 113 + elapsed * (85 + (i % 4) * 24)) % (W + 80)) + (W + 80)) % (W + 80) - 40;
        const ly = (((i * 89 + elapsed * (24 + (i % 3) * 10) + Math.sin(elapsed * 2.4 + i) * 24) % (H + 60)) + (H + 60)) % (H + 60) - 30;
        const rot = elapsed * (3.2 + (i % 3)) + i * 1.4;
        ctx.save();
        ctx.translate(lx, ly);
        ctx.rotate(rot);
        ctx.fillStyle = leafCols[i % leafCols.length];
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5.2, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(-4.2, 0);
        ctx.lineTo(4.2, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (weather === 'HEATWAVE') {
      // Warm amber atmospheric wash + shimmering horizon heat mirage lines
      const hg = ctx.createLinearGradient(0, 0, 0, H);
      hg.addColorStop(0, 'rgba(251, 146, 60, 0.14)');
      hg.addColorStop(0.55, 'rgba(253, 186, 116, 0.08)');
      hg.addColorStop(1, 'rgba(234, 88, 12, 0.11)');
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, W, H);

      ctx.save();
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const yLine = H * (0.24 + i * 0.11);
        const shimmerA = 0.09 + 0.05 * Math.sin(elapsed * 3.1 + i * 1.3);
        ctx.strokeStyle = `rgba(254, 243, 199, ${shimmerA.toFixed(2)})`;
        ctx.beginPath();
        const segW = W * 0.34;
        const xStart = ((i * 190 + elapsed * 24) % (W + segW)) - segW * 0.5;
        for (let s = 0; s <= 14; s++) {
          const f = s / 14;
          const px = xStart + f * segW;
          const py = yLine + Math.sin(f * Math.PI * 4 + elapsed * 6.5 + i) * 3.2;
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    } else if (!golden) {
      // SUNNY: diagonal golden god-rays + drifting sunlit dust motes + soft top-right bloom
      const sg = ctx.createRadialGradient(W * 0.86, H * 0.08, 12, W * 0.86, H * 0.08, W * 0.72);
      sg.addColorStop(0, 'rgba(255,248,220,0.13)');
      sg.addColorStop(0.5, 'rgba(255,243,199,0.04)');
      sg.addColorStop(1, 'rgba(255,243,199,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, W, H);

      // Gentle diagonal golden sunbeams from top-right
      const rayPulse = 0.045 + 0.015 * Math.sin(elapsed * 0.8);
      ctx.fillStyle = `rgba(254, 243, 199, ${rayPulse.toFixed(3)})`;
      for (let r = 0; r < 3; r++) {
        const rx = W * (0.68 + r * 0.11);
        drawPoly(ctx, [
          { x: rx, y: 0 },
          { x: rx + 36, y: 0 },
          { x: rx - W * 0.24 + 88, y: H * 0.78 },
          { x: rx - W * 0.24, y: H * 0.78 }
        ], `rgba(254, 243, 199, ${rayPulse.toFixed(3)})`);
      }

      // Floating warm sunlit pollen / dust motes
      for (let i = 0; i < 16; i++) {
        const mx = (((i * 127 + elapsed * (8 + (i % 3) * 4)) % W) + W) % W;
        const my = (((i * 83 + Math.sin(elapsed * 0.9 + i * 1.7) * 28) % H) + H) % H;
        const ma = 0.22 + 0.22 * Math.sin(elapsed * 2.2 + i * 2.1);
        drawCircle(ctx, mx, my, 1.4 + (i % 3) * 0.6, `rgba(254, 249, 195, ${ma.toFixed(2)})`);
      }
    }

    if (golden) {
      const rg = ctx.createRadialGradient(W * 0.85, H * 0.12, 10, W * 0.85, H * 0.12, W * 0.9);
      rg.addColorStop(0, 'rgba(255,183,77,0.24)');
      rg.addColorStop(0.5, 'rgba(249,115,22,0.09)');
      rg.addColorStop(1, 'rgba(49,27,71,0.14)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function renderOverlay2D(ctx, W, H, state, catalog) {
    ctx.clearRect(0, 0, W, H);
    const park = state.parks[state.activeParkId];
    const cam = park.camera;
    const elapsed = state.elapsedSec;
    const z = cam.zoom;
    const sel = state.inspector;

    // 0. High-Contrast Construction Grid & Outer Park Boundary (pixel-locked to 3D WebGL scene!)
    drawConstructionGridOverlay(ctx, W, H, park, state, catalog);

    // 1. Selection & Move Beacons (pixel-locked to 3D WebGL scene!)
    if ((sel && sel.kind === 'entrance') || (state.tool.kind === 'relocate' && state.tool.movingGate)) {
      const entSelFp = ParkNav.entranceFootprint(park.entranceTile);
      drawSelectionDiamond(ctx, entSelFp.x, entSelFp.y, entSelFp.w, entSelFp.h, cam, W, H, 'rgb(250,204,21)');
    }
    for (const s of park.structures) {
      const isMoving = state.tool.kind === 'relocate' && state.tool.structureId === s.id;
      const isRotating = state.tool.kind === 'rotate' && state.tool.structureId === s.id;
      const previewStruct = (isMoving || isRotating) ? { ...s, rotation: state.itemRotation } : s;
      const { w, h } = ParkNav.structSize(previewStruct, catalog);
      const waitLayout = ParkNav.getWaitingAreaLayout ? ParkNav.getWaitingAreaLayout(previewStruct, catalog) : null;
      const eqCx = waitLayout ? (waitLayout.equipBox.x + waitLayout.equipBox.w * 0.5) : (s.x + w * 0.5);
      const eqCy = waitLayout ? (waitLayout.equipBox.y + waitLayout.equipBox.h * 0.5) : (s.y + h * 0.5);
      if (isRotating) {
        const rotValid = state.ghost ? !!state.ghost.valid : true;
        drawStructurePlacementPreview(ctx, previewStruct, catalog, cam, W, H, rotValid);
      } else if (isMoving || (sel && sel.kind === 'structure' && sel.id === s.id)) {
        drawSelectionDiamond(ctx, s.x, s.y, w, h, cam, W, H, isMoving ? 'rgb(250,204,21)' : 'rgb(244,185,66)');
      }
      // Animated water ripples for Water Bowls & Splash Pads (centered on equipment!)
      if (!s.isBroken && (s.type === 'SPLASH_PAD' || s.type === 'WATER_BOWL')) {
        const wc = IsoMath.worldToScreen(eqCx, eqCy, s.type === 'SPLASH_PAD' ? 0.25 : 0.16, cam, W, H);
        const rp = (elapsed * (s.type === 'SPLASH_PAD' ? 0.9 : 1.15) + s.x * 0.37) % 1;
        const radX = (s.type === 'SPLASH_PAD' ? 10 + rp * 24 : 4 + rp * 9) * z;
        drawOval(ctx, wc.x, wc.y, radX, radX * 0.5, null, `rgba(224,242,254,${((1 - rp) * 0.72).toFixed(2)})`, 1.4);
      }
      // Tier pips & alert badges floating above 3D structures
      const def = catalog.STRUCTURES[s.type];
      if (def) {
        const pipZ = s.type === 'WATER_BOWL' ? 0.82 : s.type === 'BARK_CAROUSEL' ? 3.15 : def.isPaidRide ? 2.45 : 1.65;
        const bp = IsoMath.worldToScreen(eqCx, eqCy, pipZ, cam, W, H);
        const sc = Math.max(0.65, Math.min(1.4, bp.scale || z));
        for (let t = 0; t < s.tier; t++) {
          const px = bp.x - ((s.tier - 1) * 4 * sc) + t * 8 * sc;
          drawCircle(ctx, px, bp.y, 3.1 * sc, '#13261c');
          drawCircle(ctx, px, bp.y, 2.2 * sc, '#f4b942');
        }
        if (s.isBroken) {
          const warn = IsoMath.worldToScreen(eqCx, eqCy, 1.5, cam, W, H);
          drawCircle(ctx, warn.x, warn.y, 9 * sc, '#e85d56');
          drawCircle(ctx, warn.x, warn.y, 3 * sc, '#ffffff');
        } else if (def.requiresAttendant && !s.assignedAttendantId) {
          const warn = IsoMath.worldToScreen(eqCx, eqCy, 1.5, cam, W, H);
          drawCircle(ctx, warn.x, warn.y, 7.8 * sc, '#f59e0b');
          drawCircle(ctx, warn.x, warn.y, 2.6 * sc, '#13261c');
        }
      }
    }

    // 1b. Paddock Size Rule Badges (SM / LG)
    for (const p of park.paddocks || []) {
      if (!p || !p.rule || p.rule === 'ALL_DOGS') continue;
      let anchorX = NaN;
      let anchorY = NaN;
      if (p.gateEdges && p.gateEdges.length > 0) {
        const g0 = p.gateEdges[0];
        if (typeof g0 === 'string') {
          const parts = g0.split(',');
          const gx = Number(parts[0]);
          const gy = Number(parts[1]);
          const horiz = parts[2] === 'H';
          anchorX = horiz ? gx + 0.5 : gx;
          anchorY = horiz ? gy : gy + 0.5;
        } else if (g0 && typeof g0 === 'object') {
          anchorX = g0.horizontal ? g0.x + 0.5 : g0.x;
          anchorY = g0.horizontal ? g0.y : g0.y + 0.5;
        }
      } else if (p.center && Number.isFinite(p.center.x) && Number.isFinite(p.center.y)) {
        anchorX = p.center.x + 0.5;
        anchorY = p.center.y + 0.5;
      } else if (p.tiles && p.tiles.length > 0) {
        const t0 = p.tiles[0];
        if (typeof t0 === 'string') {
          const parts = t0.split(',');
          anchorX = Number(parts[0]) + 0.5;
          anchorY = Number(parts[1]) + 0.5;
        } else if (t0 && typeof t0 === 'object') {
          anchorX = t0.x + 0.5;
          anchorY = t0.y + 0.5;
        }
      }
      if (!Number.isFinite(anchorX) || !Number.isFinite(anchorY)) continue;
      const sp = IsoMath.worldToScreen(anchorX, anchorY, 0.95, cam, W, H);
      const isSmall = p.rule === 'SMALL_ONLY';
      const label = isSmall ? 'SM' : 'LG';
      const bw = 26;
      const bh = 16;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(sp.x - bw / 2, sp.y - bh / 2, bw, bh, 5);
      ctx.fillStyle = isSmall ? 'rgba(29, 78, 216, 0.92)' : 'rgba(180, 83, 9, 0.92)';
      ctx.fill();
      ctx.strokeStyle = isSmall ? '#93c5fd' : '#fde68a';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.font = '800 9.5px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, sp.x, sp.y + 0.5);
      ctx.restore();
    }

    // Selected visitor highlight ring & drinking water ripples (leashes are rendered in true 3D by WebGL!)
    for (const v of park.visitors) {
      if (sel && sel.kind === 'visitor' && sel.id === v.id) {
        const p = IsoMath.worldToScreen(v.fx, v.fy, 0.08, cam, W, H);
        drawCircle(ctx, p.x, p.y, 15 * Math.min(1.6, z), null, '#f4b942', 2.4);
      }
      if (v.activity === 'DRINKING') {
        const p = IsoMath.worldToScreen(v.fx, v.fy, 0.14, cam, W, H);
        const rp = (elapsed * 2.1 + v.fy) % 1;
        drawOval(ctx, p.x, p.y, (3 + rp * 9) * z, (1.5 + rp * 4.5) * z, null, `rgba(125,211,252,${(1 - rp) * 0.85})`, 1.4);
      }
    }
    if (sel && sel.kind === 'staff') {
      const st = park.staff.find((x) => x.id === sel.id);
      if (st) {
        const p = IsoMath.worldToScreen(st.fx, st.fy, 0.08, cam, W, H);
        drawCircle(ctx, p.x, p.y, 16 * Math.min(1.6, z), null, '#38bdf8', 2.4);
      }
    }

    // 2. Move / Placement Ghost Preview
    if (!state.isPhotoMode && state.ghost) {
      const g = state.ghost;
      if (state.tool.kind === 'path' && g.tile) {
        drawPlacementFootprint(ctx, g.tile.x, g.tile.y, 1, 1, cam, W, H, g.valid);
      } else if (state.tool.kind === 'fence' && g.edge) {
        if (g.valid === false) {
          const [[ax, ay], [bx, by]] = IsoMath.edgeEndpoints(g.edge);
          const p0b = IsoMath.worldToScreen(ax, ay, 0, cam, W, H);
          const p1b = IsoMath.worldToScreen(bx, by, 0, cam, W, H);
          const p0t = IsoMath.worldToScreen(ax, ay, 0.62, cam, W, H);
          const p1t = IsoMath.worldToScreen(bx, by, 0.62, cam, W, H);
          drawPoly(ctx, [p0b, p1b, p1t, p0t], 'rgba(239,68,68,0.34)', '#ef4444', 2.2);
          drawLine(ctx, p0b, p1t, '#ef4444', 2.4);
          drawLine(ctx, p1b, p0t, '#ef4444', 2.4);
        } else {
          drawFence(ctx, { ...g.edge, tier: state.tool.tier, isGate: state.tool.isGate }, cam, W, H, catalog, null, 0.72);
        }
      } else if (state.tool.kind === 'structure' && g.tile) {
        const fake = { id: 'ghost', type: state.tool.type, x: g.tile.x, y: g.tile.y, rotation: state.itemRotation, tier: 1, waitingTier: 1, condition: 100 };
        drawStructurePlacementPreview(ctx, fake, catalog, cam, W, H, g.valid);
      } else if (state.tool.kind === 'relocate') {
        if (state.tool.movingGate) {
          for (const plot of park.ownedPlots) {
            const bx = plot.px * 12;
            const by = plot.py * 12;
            for (let dx = 0; dx < 12; dx++) {
              for (let dy = 0; dy < 12; dy++) {
                if (ParkNav.isBoundaryEdgeTile(park, bx + dx, by + dy)) {
                  drawSelectionDiamond(ctx, bx + dx, by + dy, 1, 1, cam, W, H, 'rgb(74,222,128)');
                }
              }
            }
          }
          if (g.tile) {
            const ghostFp = ParkNav.entranceFootprint(g.tile);
            drawPlacementFootprint(ctx, ghostFp.x, ghostFp.y, ghostFp.w, ghostFp.h, cam, W, H, g.valid);
          }
        } else if (state.tool.structureId && g.tile) {
          const orig = park.structures.find((x) => x.id === state.tool.structureId);
          if (orig) {
            const fake = { ...orig, x: g.tile.x, y: g.tile.y, rotation: state.itemRotation };
            drawStructurePlacementPreview(ctx, fake, catalog, cam, W, H, g.valid);
          }
        }
      } else if (state.tool.kind === 'bulldoze' && g.tile) {
        drawPlacementFootprint(ctx, g.tile.x, g.tile.y, 1, 1, cam, W, H, false);
      }
    }

    // 3. Upgraded 5-Weather Atmospheric Effects & Golden Hour Wash
    drawWeatherAtmosphere(ctx, W, H, park, state, elapsed);

    // 4. Floating White Pill Visitor Thought Bubbles
    drawVisitorThoughtBubbles(ctx, W, H, park, cam, z);

    // 5. Floating Cash & Happiness Popups
    ctx.font = `700 ${Math.round(13 * Math.min(1.25, Math.max(0.85, z)))}px -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textAlign = 'center';
    for (const pop of park.popups) {
      const prog = pop.age / pop.maxAge;
      const p = IsoMath.worldToScreen(pop.fx, pop.fy, 1.0 + prog * 1.1, cam, W, H);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - prog);
      ctx.fillStyle = 'rgba(11,31,22,0.78)';
      ctx.fillText(pop.text, p.x + 1, p.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, p.x, p.y);
      ctx.restore();
    }
  }

  B.ParkRenderer = { render, renderHorizonSky, renderOverlay2D, isConstructionGridActive };
})();
