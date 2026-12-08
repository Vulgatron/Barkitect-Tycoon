(function () {
  const B = (window.Barkitect = window.Barkitect || {});
  const { IsoMath } = B;

  const DOG_COATS = ['#d97706', '#f5deb3', '#78350f', '#f8fafc', '#475569', '#b45309', '#e2e8f0', '#92400e'];
  const DOG_ACCENTS = ['#fbf7ee', '#451a03', '#d6c7b2', '#334155'];
  const SHIRT_COLORS = ['#ef4444', '#3b82f6', '#10b981', '#a855f7', '#f59e0b', '#ec4899', '#06b6d4'];
  const PANTS_COLORS = ['#334155', '#1e3a5f', '#475569', '#57534e'];
  const TIER_ACCENTS = ['#94a3b8', '#4ade80', '#38bdf8', '#f59e0b', '#c084fc'];

  // Balanced 8-tone inclusive skin palette spanning deep espresso to fair ivory
  const SKIN_TONES = [
    '#4a2918', // Deep Espresso
    '#6b3a24', // Rich Mahogany
    '#8d5524', // Warm Chestnut
    '#a96e42', // Caramel Bronze
    '#c68642', // Golden Olive
    '#dfaa7b', // Warm Sand
    '#f1c27d', // Light Peach
    '#fad7b8'  // Fair Ivory
  ];

  const HAIR_COLORS = [
    '#141418', // Jet Black
    '#2a1b14', // Deep Espresso
    '#54331d', // Chestnut Brown
    '#7c3418', // Warm Auburn
    '#d6a548', // Honey Blonde
    '#9ca3af'  // Silver Gray
  ];

  // 4x4 Procedural Material Atlas indices (each cell = 256x256 in a 1024x1024 WebGL texture)
  const MAT = {
    PLAIN: 0,
    GRASS_A: 1,
    GRASS_B: 2,
    DIRT: 3,
    GRAVEL: 4,
    BRICK: 5,
    COBBLE: 6,
    MARBLE: 7,
    WATER: 8,
    WOOD: 9,
    AWNING_RED: 10,
    AWNING_GREEN: 11,
    GLASS: 12,
    STONE: 13,
    ASPHALT: 14,
    ROOF: 15
  };

  function matUV(matIdx) {
    const col = matIdx % 4;
    const row = Math.floor(matIdx / 4);
    const pad = 0.008;
    const u0 = col * 0.25 + pad;
    const v0 = row * 0.25 + pad;
    const u1 = (col + 1) * 0.25 - pad;
    const v1 = (row + 1) * 0.25 - pad;
    return [u0, v0, u1, v1];
  }

  function createMaterialAtlasCanvas() {
    const size = 1024;
    const cell = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const g = c.getContext('2d');

    const fillCell = (idx, drawFn) => {
      const ox = (idx % 4) * cell;
      const oy = Math.floor(idx / 4) * cell;
      g.save();
      g.beginPath();
      g.rect(ox, oy, cell, cell);
      g.clip();
      g.translate(ox, oy);
      drawFn(g, cell);
      g.restore();
    };

    // Deterministic pseudo-random helper for crisp repeatable textures
    const rng = (seed) => {
      let s = seed | 0;
      return () => {
        s = (Math.imul(s, 1664525) + 1013904223) | 0;
        return ((s >>> 0) % 10000) / 10000;
      };
    };

    // 0: PLAIN white (pure vertex color)
    fillCell(MAT.PLAIN, (ctx, S) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, S, S);
    });

    // 1: GRASS_A (natural sunlit organic turf with fine grass blades & soft clover variation)
    fillCell(MAT.GRASS_A, (ctx, S) => {
      ctx.fillStyle = '#f3f8ed';
      ctx.fillRect(0, 0, S, S);
      const r = rng(101);
      for (let i = 0; i < 480; i++) {
        const x = r() * S, y = r() * S, rad = 3 + r() * 13;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,232,0.16)' : 'rgba(38,94,42,0.09)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(32,86,36,0.22)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 72; i++) {
        const x = 8 + r() * (S - 16), y = 14 + r() * (S - 20);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 3, y - 9);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3.2, y - 8);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(20,55,25,0.05)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, S - 2, S - 2);
    });

    // 2: GRASS_B (lush meadow turf with swaying blades, clover & delicate wildflowers)
    fillCell(MAT.GRASS_B, (ctx, S) => {
      ctx.fillStyle = '#ebf4e3';
      ctx.fillRect(0, 0, S, S);
      const r = rng(202);
      for (let i = 0; i < 440; i++) {
        const x = r() * S, y = r() * S, rad = 4 + r() * 14;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,238,0.13)' : 'rgba(28,78,34,0.10)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(28,80,32,0.24)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 82; i++) {
        const x = 8 + r() * (S - 16), y = 14 + r() * (S - 20);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 2.6, y - 10);
        ctx.moveTo(x, y);
        ctx.lineTo(x + 3, y - 8);
        ctx.stroke();
      }
      // Delicate meadow daisy & buttercup blossoms
      for (let i = 0; i < 6; i++) {
        const x = 24 + r() * (S - 48), y = 24 + r() * (S - 48);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(254,240,138,0.85)';
        ctx.beginPath();
        ctx.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(245,158,11,0.9)';
        ctx.beginPath();
        ctx.arc(x, y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(20,55,25,0.05)';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, S - 2, S - 2);
    });

    // 3: DIRT TRAIL (compacted earth + warm pebbles)
    fillCell(MAT.DIRT, (ctx, S) => {
      ctx.fillStyle = '#f5eee4';
      ctx.fillRect(0, 0, S, S);
      const r = rng(303);
      for (let i = 0; i < 480; i++) {
        const x = r() * S, y = r() * S, rad = 1.5 + r() * 5;
        ctx.fillStyle = r() > 0.5 ? 'rgba(120,82,45,0.20)' : 'rgba(255,245,225,0.26)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(105,72,38,0.24)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, S - 4, S - 4);
    });

    // 4: PEA GRAVEL (speckled stone aggregate + stone curb)
    fillCell(MAT.GRAVEL, (ctx, S) => {
      ctx.fillStyle = '#eef2f6';
      ctx.fillRect(0, 0, S, S);
      const r = rng(404);
      for (let i = 0; i < 650; i++) {
        const x = r() * S, y = r() * S, rad = 1.5 + r() * 3.8;
        ctx.fillStyle = r() > 0.5 ? 'rgba(71,85,105,0.22)' : 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(100,116,139,0.42)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, S - 8, S - 8);
    });

    // 5: PARK BRICK (running-bond terracotta brick courses + mortar lines)
    fillCell(MAT.BRICK, (ctx, S) => {
      ctx.fillStyle = '#d9c5b2'; // Mortar base
      ctx.fillRect(0, 0, S, S);
      const rows = 6, cols = 3;
      const rh = S / rows, cw = S / cols;
      const r = rng(505);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const shade = 228 + Math.floor(r() * 27);
          ctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.91)},${Math.round(shade * 0.86)})`;
          ctx.fillRect(col * cw + off + 3, row * rh + 3, cw - 6, rh - 6);
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(col * cw + off + 3, row * rh + 3, cw - 6, 4);
        }
      }
    });

    // 6: COBBLESTONE (rounded pavers + shaded stone joints)
    fillCell(MAT.COBBLE, (ctx, S) => {
      const rrect = (x, y, w, h, rad) => {
        const rr = Math.min(rad, w * 0.5, h * 0.5);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.lineTo(x + w - rr, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
        ctx.lineTo(x + w, y + h - rr);
        ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
        ctx.lineTo(x + rr, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
        ctx.lineTo(x, y + rr);
        ctx.quadraticCurveTo(x, y, x + rr, y);
        ctx.closePath();
      };
      ctx.fillStyle = '#6b7280';
      ctx.fillRect(0, 0, S, S);
      const rows = 5, cols = 4;
      const rh = S / rows, cw = S / cols;
      const r = rng(606);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.45);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off + 4, y = row * rh + 4, w = cw - 8, h = rh - 8;
          const v = 212 + Math.floor(r() * 40);
          ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 4)})`;
          rrect(x, y, w, h, 10);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          rrect(x + 3, y + 3, w - 6, h * 0.35, 6);
          ctx.fill();
        }
      }
    });

    // 7: MARBLE PLAZA (warm cream stone slab + inlaid gold-trimmed border — 1-to-1 with Android Tier 5!)
    fillCell(MAT.MARBLE, (ctx, S) => {
      ctx.fillStyle = '#faf6ee';
      ctx.fillRect(0, 0, S, S);
      // Subtle warm marble veining
      ctx.strokeStyle = 'rgba(180,165,140,0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(18, 42); ctx.bezierCurveTo(90, 75, 145, 25, 238, 108);
      ctx.moveTo(30, 195); ctx.bezierCurveTo(115, 160, 170, 225, 240, 182);
      ctx.stroke();
      // Outer stone grout border
      ctx.strokeStyle = 'rgba(160,145,120,0.42)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, S - 8, S - 8);
      // Signature inlaid gold plaza square
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 7;
      ctx.strokeRect(20, 20, S - 40, S - 40);
      ctx.strokeStyle = 'rgba(212,175,55,0.45)';
      ctx.lineWidth = 2;
      ctx.strokeRect(32, 32, S - 64, S - 64);
    });

    // 8: WATER (shimmering caustics & pool reflections)
    fillCell(MAT.WATER, (ctx, S) => {
      ctx.fillStyle = '#d9f4ff';
      ctx.fillRect(0, 0, S, S);
      const r = rng(808);
      for (let i = 0; i < 24; i++) {
        const x = r() * S, y = r() * S, rad = 18 + r() * 34;
        ctx.strokeStyle = 'rgba(255,255,255,0.48)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * 0.58, r() * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(18, 22, 76, 12);
      ctx.fillRect(140, 165, 84, 10);
    });

    // 9: WOOD (weathered natural cedar planks with grain fibers & subtle knots)
    fillCell(MAT.WOOD, (ctx, S) => {
      ctx.fillStyle = '#f5e7d5';
      ctx.fillRect(0, 0, S, S);
      const planks = 6;
      const ph = S / planks;
      const r = rng(909);
      for (let i = 0; i < planks; i++) {
        const shade = 222 + Math.floor(r() * 30);
        ctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.94)},${Math.round(shade * 0.86)})`;
        ctx.fillRect(0, i * ph + 2, S, ph - 3);
        ctx.strokeStyle = 'rgba(92,52,20,0.18)';
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 5; k++) {
          const gy = i * ph + 5 + k * (ph / 5.2);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(S * 0.33, gy + (r() - 0.5) * 5, S * 0.66, gy + (r() - 0.5) * 5, S, gy);
          ctx.stroke();
        }
        if (i % 2 === 1) {
          ctx.strokeStyle = 'rgba(82,45,16,0.28)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(45 + r() * (S - 90), i * ph + ph * 0.5, 9, 4.5, 0.1, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(65,36,12,0.32)';
        ctx.fillRect(0, i * ph, S, 2.5);
      }
    });

    // 10: AWNING RED (crisp red & cream vertical carnival/cafe stripes)
    fillCell(MAT.AWNING_RED, (ctx, S) => {
      const stripes = 8;
      const sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#e53e3e' : '#fbf7ee';
        ctx.fillRect(i * sw, 0, sw, S);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(0, S - 18, S, 18);
    });

    // 11: AWNING GREEN (forest emerald & cream striped coffee awning)
    fillCell(MAT.AWNING_GREEN, (ctx, S) => {
      const stripes = 8;
      const sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#1b6e46' : '#f8f3e6';
        ctx.fillRect(i * sw, 0, sw, S);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(0, S - 18, S, 18);
    });

    // 12: GLASS (translucent sky glass with metallic frame & diagonal glint)
    fillCell(MAT.GLASS, (ctx, S) => {
      ctx.fillStyle = '#c8f0ff';
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.moveTo(20, 0); ctx.lineTo(85, 0); ctx.lineTo(0, 120); ctx.lineTo(0, 50);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(155, 0); ctx.lineTo(190, 0); ctx.lineTo(45, S); ctx.lineTo(15, S);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, S - 10, S - 10);
    });

    // 13: STONE (dressed limestone masonry blocks)
    fillCell(MAT.STONE, (ctx, S) => {
      ctx.fillStyle = '#d6d0c4';
      ctx.fillRect(0, 0, S, S);
      const rows = 4, cols = 2;
      const rh = S / rows, cw = S / cols;
      const r = rng(1313);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const v = 230 + Math.floor(r() * 22);
          ctx.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
          ctx.fillRect(col * cw + off + 3, row * rh + 3, cw - 6, rh - 6);
        }
      }
    });

    // 14: ASPHALT (speckled dark slate coaster pad)
    fillCell(MAT.ASPHALT, (ctx, S) => {
      ctx.fillStyle = '#dde3ea';
      ctx.fillRect(0, 0, S, S);
      const r = rng(1414);
      for (let i = 0; i < 700; i++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(30,41,59,0.20)' : 'rgba(255,255,255,0.22)';
        ctx.fillRect(r() * S, r() * S, 3, 3);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, S - 8, S - 8);
    });

    // 15: ROOF (architectural shingled roof tiles)
    fillCell(MAT.ROOF, (ctx, S) => {
      ctx.fillStyle = '#e5dcd2';
      ctx.fillRect(0, 0, S, S);
      const rows = 8, cols = 6;
      const rh = S / rows, cw = S / cols;
      const r = rng(1515);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const v = 218 + Math.floor(r() * 34);
          ctx.fillStyle = `rgb(${v},${Math.round(v * 0.96)},${Math.round(v * 0.93)})`;
          ctx.fillRect(col * cw + off + 2, row * rh + 2, cw - 4, rh - 4);
          ctx.fillStyle = 'rgba(0,0,0,0.16)';
          ctx.fillRect(col * cw + off + 2, (row + 1) * rh - 5, cw - 4, 3);
        }
      }
    });

    return c;
  }

  const hexCache = new Map();
  function hexToRgb(hex) {
    const key = hex || '#94a3b8';
    let rgb = hexCache.get(key);
    if (rgb) return rgb;
    const h = key.replace('#', '');
    rgb = [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
    hexCache.set(key, rgb);
    return rgb;
  }

  function hashStr(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  // Interleaved vertex format: [x, y, z, nx, ny, nz, u, v, r, g, b, a] = 12 floats/vert
  const FLOATS_PER_VERT = 12;
  class MeshBatch {
    constructor(initialVerts = 28000) {
      this.data = new Float32Array(initialVerts * FLOATS_PER_VERT);
      this.vertCount = 0;
    }

    reset() {
      this.vertCount = 0;
    }

    ensure(addVerts) {
      const need = (this.vertCount + addVerts) * FLOATS_PER_VERT;
      if (need <= this.data.length) return;
      let nextLen = this.data.length * 2;
      while (nextLen < need) nextLen *= 2;
      const grown = new Float32Array(nextLen);
      grown.set(this.data);
      this.data = grown;
    }

    pushTriUV(p0, p1, p2, uv0, uv1, uv2, rgb, alpha = 1) {
      this.ensure(3);
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
      const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      const d = this.data;
      let o = this.vertCount * FLOATS_PER_VERT;
      const r = rgb[0], g = rgb[1], b = rgb[2];
      const pts = [p0, p1, p2];
      const uvs = [uv0, uv1, uv2];
      for (let i = 0; i < 3; i++) {
        d[o++] = pts[i][0]; d[o++] = pts[i][1]; d[o++] = pts[i][2];
        d[o++] = nx;        d[o++] = ny;        d[o++] = nz;
        d[o++] = uvs[i][0]; d[o++] = uvs[i][1];
        d[o++] = r;         d[o++] = g;         d[o++] = b;         d[o++] = alpha;
      }
      this.vertCount += 3;
    }

    pushQuad(p0, p1, p2, p3, rgb, alpha = 1, matIdx = MAT.PLAIN) {
      const [u0, v0, u1, v1] = matUV(matIdx);
      this.pushTriUV(p0, p1, p2, [u0, v0], [u1, v0], [u1, v1], rgb, alpha);
      this.pushTriUV(p0, p2, p3, [u0, v0], [u1, v1], [u0, v1], rgb, alpha);
    }

    addCastShadow(cx, cy, rx, ry, alpha = 0.24, z = 0.036) {
      // Soft directional afternoon shadow offset along sun direction
      const sx = cx + 0.14;
      const sy = cy + 0.11;
      const segs = 10;
      const [u0, v0] = matUV(MAT.PLAIN);
      const uv = [u0 + 0.02, v0 + 0.02];
      const rgb = [0.05, 0.12, 0.08];
      const center = [sx, sy, z];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = [sx + Math.cos(a0) * rx, sy + Math.sin(a0) * ry, z];
        const p1 = [sx + Math.cos(a1) * rx, sy + Math.sin(a1) * ry, z];
        this.pushTriUV(center, p0, p1, uv, uv, uv, rgb, alpha);
      }
    }

    addBox(cx, cy, zBase, sx, sy, sz, colorHex, opts = {}) {
      const yaw = opts.yaw || 0;
      const tilt = opts.tilt || 0;
      const alpha = opts.alpha ?? 1;
      const mat = opts.mat ?? MAT.PLAIN;
      const topMat = opts.topMat ?? mat;
      const sideRgb = hexToRgb(colorHex);
      const topRgb = opts.topColor ? hexToRgb(opts.topColor) : sideRgb;
      const hx = sx * 0.5, hy = sy * 0.5;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const ct = Math.cos(tilt), st = Math.sin(tilt);

      const xf = (lx, ly, lz) => {
        const tx = lx * ct - lz * st;
        const tz = lx * st + lz * ct;
        return [cx + tx * cyw - ly * syw, cy + tx * syw + ly * cyw, zBase + tz];
      };

      const b0 = xf(-hx, -hy, 0), b1 = xf(hx, -hy, 0), b2 = xf(hx, hy, 0), b3 = xf(-hx, hy, 0);
      const t0 = xf(-hx, -hy, sz), t1 = xf(hx, -hy, sz), t2 = xf(hx, hy, sz), t3 = xf(-hx, hy, sz);

      this.pushQuad(t0, t1, t2, t3, topRgb, alpha, topMat);
      this.pushQuad(b0, b1, t1, t0, sideRgb, alpha, mat);
      this.pushQuad(b1, b2, t2, t1, sideRgb, alpha, mat);
      this.pushQuad(b2, b3, t3, t2, sideRgb, alpha, mat);
      this.pushQuad(b3, b0, t0, t3, sideRgb, alpha, mat);
    }

    addCylinder(cx, cy, zBase, rBot, rTop, height, sides, sideHex, topHex, yaw = 0, alpha = 1, mat = MAT.PLAIN) {
      const sRgb = hexToRgb(sideHex);
      const tRgb = hexToRgb(topHex || sideHex);
      const topC = [cx, cy, zBase + height];
      const [u0, v0, u1, v1] = matUV(mat);
      const uMid = (u0 + u1) * 0.5, vMid = (v0 + v1) * 0.5;

      for (let i = 0; i < sides; i++) {
        const a0 = yaw + (i / sides) * Math.PI * 2;
        const a1 = yaw + ((i + 1) / sides) * Math.PI * 2;
        const b0 = [cx + Math.cos(a0) * rBot, cy + Math.sin(a0) * rBot, zBase];
        const b1 = [cx + Math.cos(a1) * rBot, cy + Math.sin(a1) * rBot, zBase];
        const t0 = [cx + Math.cos(a0) * rTop, cy + Math.sin(a0) * rTop, zBase + height];
        const t1 = [cx + Math.cos(a1) * rTop, cy + Math.sin(a1) * rTop, zBase + height];
        this.pushQuad(b0, b1, t1, t0, sRgb, alpha, mat);
        if (rTop > 0.002) {
          this.pushTriUV(topC, t0, t1, [uMid, vMid], [u0, v0], [u1, v0], tRgb, alpha);
        }
      }
    }

    addCone(cx, cy, zBase, radius, height, sides, sideHex, altHex = null, yaw = 0, alpha = 1, mat = MAT.PLAIN) {
      const apex = [cx, cy, zBase + height];
      const cA = hexToRgb(sideHex);
      const cB = altHex ? hexToRgb(altHex) : cA;
      const [u0, v0, u1, v1] = matUV(mat);
      const uMid = (u0 + u1) * 0.5;
      for (let i = 0; i < sides; i++) {
        const a0 = yaw + (i / sides) * Math.PI * 2;
        const a1 = yaw + ((i + 1) / sides) * Math.PI * 2;
        const p0 = [cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius, zBase];
        const p1 = [cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius, zBase];
        this.pushTriUV(p0, p1, apex, [u0, v1], [u1, v1], [uMid, v0], i % 2 === 0 ? cA : cB, alpha);
      }
    }

    addTree(cx, cy, scale, foliageHex, sway, transBatch, deciduous = true) {
      const sw = sway * 0.048 * scale;
      if (deciduous) {
        if (transBatch) transBatch.addCastShadow(cx + 0.16 * scale, cy + 0.12 * scale, 0.66 * scale, 0.54 * scale, 0.23);
        // Flared root collar, textured bark trunk & branching boughs
        this.addCylinder(cx, cy, 0, 0.17 * scale, 0.11 * scale, 0.28 * scale, 6, '#693d1f', '#5c341a', 0, 1, MAT.WOOD);
        this.addCylinder(cx, cy, 0.26 * scale, 0.11 * scale, 0.08 * scale, 0.50 * scale, 6, '#784826', '#6b3e1f', 0, 1, MAT.WOOD);
        this.addBox(cx + 0.10 * scale, cy - 0.04 * scale, 0.62 * scale, 0.24 * scale, 0.06 * scale, 0.07 * scale, '#6b3e1f', { yaw: 0.45, tilt: -0.35, mat: MAT.WOOD });
        this.addBox(cx - 0.09 * scale, cy + 0.06 * scale, 0.64 * scale, 0.22 * scale, 0.06 * scale, 0.07 * scale, '#6b3e1f', { yaw: -0.65, tilt: 0.35, mat: MAT.WOOD });
        // Layered deciduous oak/maple foliage clusters swaying softly in the breeze
        this.addCylinder(cx - 0.24 * scale + sw * 0.7, cy + 0.16 * scale, 0.62 * scale, 0.34 * scale, 0.26 * scale, 0.40 * scale, 7, '#225e37', foliageHex, 0.2);
        this.addCylinder(cx + 0.25 * scale + sw * 0.85, cy - 0.14 * scale, 0.65 * scale, 0.32 * scale, 0.24 * scale, 0.38 * scale, 7, foliageHex, '#52b068', 0.6);
        this.addCylinder(cx + sw, cy, 0.70 * scale, 0.44 * scale, 0.34 * scale, 0.46 * scale, 8, foliageHex, '#5cc272', 0.4);
        this.addCone(cx + sw * 1.2, cy - 0.04 * scale, 1.06 * scale, 0.38 * scale, 0.38 * scale, 7, '#64c978', foliageHex, 0.9);
      } else {
        if (transBatch) transBatch.addCastShadow(cx + 0.18 * scale, cy + 0.14 * scale, 0.58 * scale, 0.48 * scale, 0.23);
        const trunkH = 0.56 * scale;
        this.addCylinder(cx, cy, 0, 0.14 * scale, 0.09 * scale, trunkH, 6, '#6b3e1f', '#5c341a', 0, 1, MAT.WOOD);
        this.addCone(cx + sw * 0.4, cy, trunkH * 0.78, 0.64 * scale, 0.72 * scale, 7, '#185436', foliageHex, 0.2);
        this.addCone(cx + sw * 0.8, cy, trunkH + 0.34 * scale, 0.50 * scale, 0.64 * scale, 7, foliageHex, '#2b8a54', 0.7);
        this.addCone(cx + sw * 1.15, cy, trunkH + 0.72 * scale, 0.36 * scale, 0.54 * scale, 7, '#3da166', foliageHex, 1.1);
        this.addCone(cx + sw * 1.45, cy, trunkH + 1.06 * scale, 0.22 * scale, 0.40 * scale, 6, '#56bd7c', '#3da166', 1.5);
      }
    }

    addShrub(cx, cy, scale, flowerHex, transBatch) {
      const s = scale || 1;
      if (transBatch) transBatch.addCastShadow(cx, cy, 0.30 * s, 0.25 * s, 0.18);
      this.addCylinder(cx, cy, 0, 0.26 * s, 0.20 * s, 0.24 * s, 7, '#276e3c', '#3d9952');
      this.addCylinder(cx + 0.11 * s, cy - 0.07 * s, 0.04 * s, 0.17 * s, 0.12 * s, 0.22 * s, 6, '#388e4c', '#4fb364');
      if (flowerHex) {
        this.addBox(cx - 0.09 * s, cy + 0.06 * s, 0.23 * s, 0.075 * s, 0.075 * s, 0.055 * s, flowerHex);
        this.addBox(cx + 0.10 * s, cy - 0.03 * s, 0.24 * s, 0.065 * s, 0.065 * s, 0.055 * s, flowerHex);
        this.addBox(cx, cy - 0.09 * s, 0.21 * s, 0.065 * s, 0.065 * s, 0.055 * s, flowerHex);
      }
    }

    addDog(fx, fy, zBase, yaw, coatHex, accentHex, scale, animPhase, elapsed, isMoving, isRiding, perkedEars, transBatch, breed = '') {
      const s = scale;
      const bUp = String(breed || '').toUpperCase();
      const isLongLow = bUp.includes('CORGI') || bUp.includes('DACHSHUND');
      const isSpitz = bUp.includes('HUSKY') || bUp.includes('SHIBA') || bUp.includes('SAMOYED') || bUp.includes('POMERANIAN');
      const isPoodle = bUp.includes('POODLE') || bUp.includes('BICHON');
      const isBulldog = bUp.includes('FRENCH') || bUp.includes('BULLDOG') || bUp.includes('PUG');
      const usePerked =
        (bUp.includes('CORGI') || isSpitz || bUp.includes('SHEPHERD') || bUp.includes('FRENCH') || bUp.includes('TERRIER'))
          ? true
          : (bUp.includes('DACHSHUND') || bUp.includes('RETRIEVER') || bUp.includes('LABRADOR') || bUp.includes('BEAGLE') || isPoodle || bUp.includes('SPANIEL'))
            ? false
            : !!perkedEars;

      const bodyLenMul = isLongLow ? 1.28 : isBulldog ? 0.85 : 1.0;
      const bodyWidMul = isBulldog ? 1.18 : isPoodle ? 0.90 : 1.0;
      const legHMul = isLongLow ? 0.65 : isPoodle ? 1.18 : isBulldog ? 0.82 : 1.0;
      const snoutLenMul = isBulldog ? 0.56 : (isPoodle || bUp.includes('SHEPHERD') || bUp.includes('COLLIE')) ? 1.16 : 1.0;

      if (!isRiding && transBatch) {
        transBatch.addCastShadow(fx, fy, 0.25 * s * bodyLenMul, 0.17 * s * bodyWidMul, 0.25);
      }
      const stride = isMoving ? Math.sin(animPhase * 1.8) : 0;
      const bounce = isMoving ? Math.abs(Math.sin(animPhase * 1.8)) * 0.05 * s : 0;
      const z = zBase + bounce;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly) => [fx + lx * cy - ly * sy, fy + lx * sy + ly * cy];

      // 4 articulated trotting legs + darker paws
      const legH = 0.16 * s * legHMul;
      const legW = 0.056 * s;
      const legX = 0.14 * s * bodyLenMul;
      const legY = 0.075 * s * bodyWidMul;
      const legs = [
        [legX, -legY, stride * 0.045 * s],
        [legX,  legY, -stride * 0.045 * s],
        [-legX, -legY, -stride * 0.045 * s],
        [-legX,  legY, stride * 0.045 * s]
      ];
      for (const [lx, ly, dStep] of legs) {
        const [wx, wy] = pt(lx + dStep, ly);
        this.addBox(wx, wy, z, legW * 1.1, legW * 1.1, 0.036 * s, '#2f241c', { yaw });
        this.addBox(wx, wy, z + 0.032 * s, legW, legW, Math.max(0.05 * s, legH - 0.025 * s), coatHex, { yaw });
      }

      // Sculpted torso, sunlit fur ridge, chest ruff & saddle patch
      const bodyLen = 0.42 * s * bodyLenMul;
      const bodyWid = 0.21 * s * bodyWidMul;
      this.addBox(fx, fy, z + legH * 0.84, bodyLen, bodyWid, 0.19 * s, coatHex, { yaw });
      const [px, py] = pt(-0.02 * s * bodyLenMul, 0);
      this.addBox(px, py, z + legH * 0.88 + 0.16 * s, 0.21 * s * bodyLenMul, bodyWid * 0.85, 0.042 * s, accentHex, { yaw });
      const [chx, chy] = pt(0.16 * s * bodyLenMul, 0);
      this.addBox(chx, chy, z + legH * 0.86, (isSpitz ? 0.15 : 0.12) * s, bodyWid * 0.92, 0.16 * s, accentHex, { yaw });

      // Collar + brass ID tag
      const [clx, cly] = pt(0.18 * s * bodyLenMul, 0);
      this.addBox(clx, cly, z + legH + 0.11 * s, 0.07 * s, bodyWid * 1.02, 0.065 * s, s < 0.95 ? '#0ea5e9' : '#ef4444', { yaw });
      const [tgx, tgy] = pt(0.22 * s * bodyLenMul, 0);
      this.addBox(tgx, tgy, z + legH + 0.08 * s, 0.04 * s, 0.04 * s, 0.04 * s, '#f4b942', { yaw });

      // Head, breed-proportioned snout, black nose, glossy eyes with catchlights & happy tongue
      const headFwd = 0.24 * s * bodyLenMul;
      const [hx, hy] = pt(headFwd, 0);
      const headZ = z + legH + 0.15 * s;
      const headWid = (isBulldog ? 0.215 : 0.19) * s;
      this.addBox(hx, hy, headZ, 0.20 * s, headWid, 0.19 * s, coatHex, { yaw });
      if (isPoodle) {
        this.addCylinder(hx, hy, headZ + 0.17 * s, 0.105 * s, 0.09 * s, 0.09 * s, 7, coatHex, coatHex);
      }

      const snoutFwd = headFwd + (0.11 * snoutLenMul) * s;
      const [sx, sy2] = pt(snoutFwd, 0);
      this.addBox(sx, sy2, headZ + 0.025 * s, 0.11 * s * snoutLenMul, (isBulldog ? 0.14 : 0.11) * s, 0.095 * s, accentHex, { yaw });
      const [nx, ny] = pt(snoutFwd + 0.055 * s * snoutLenMul, 0);
      this.addBox(nx, ny, headZ + 0.08 * s, 0.045 * s, 0.055 * s, 0.045 * s, '#1f2937', { yaw });
      if (isRiding || isMoving) {
        const [tnx, tny] = pt(snoutFwd + 0.03 * s * snoutLenMul, 0);
        this.addBox(tnx, tny, headZ + 0.005 * s, 0.05 * s, 0.04 * s, 0.03 * s, '#fb7185', { yaw });
      }
      // Glossy dark eyes + crisp white catchlight specks
      for (const side of [-0.065, 0.065]) {
        const [ex, ey] = pt(headFwd + 0.09 * s, side * s);
        this.addBox(ex, ey, headZ + 0.11 * s, 0.032 * s, 0.032 * s, 0.035 * s, '#111827', { yaw });
        const [gx, gy] = pt(headFwd + 0.105 * s, side * 1.08 * s);
        this.addBox(gx, gy, headZ + 0.132 * s, 0.013 * s, 0.013 * s, 0.013 * s, '#ffffff', { yaw });
      }

      // Breed-matched Perked Triangular, Bat, or Floppy/Curly ears
      const earBob = Math.sin(elapsed * 12 + fx) * 0.015 * s;
      for (const side of [-0.085, 0.085]) {
        const [ex, ey] = pt(headFwd - 0.04 * s, side * (isBulldog ? 1.12 : 1.0) * s);
        if (usePerked) {
          const earH = (bUp.includes('CORGI') || bUp.includes('FRENCH')) ? 0.135 * s : 0.11 * s;
          this.addCone(ex, ey, headZ + 0.18 * s + earBob, 0.048 * s, earH, 4, accentHex, coatHex, yaw);
        } else {
          const earDrop = (bUp.includes('DACHSHUND') || bUp.includes('BEAGLE') || isPoodle) ? 0.155 * s : 0.13 * s;
          this.addBox(ex, ey, headZ + 0.03 * s + earBob, 0.068 * s, 0.048 * s, earDrop, accentHex, { yaw });
        }
      }

      // Breed-matched Tail (curled Spitz tail, stubby Corgi/Frenchie nub, Poodle pom-pom, or wagging feathered tail)
      const wag = Math.sin(elapsed * (isRiding ? 18 : 11) + fy) * 0.45;
      const [tx, ty] = pt(-0.24 * s * bodyLenMul, 0);
      if (isSpitz) {
        this.addBox(tx, ty, z + legH + 0.15 * s, 0.072 * s, 0.072 * s, 0.18 * s, accentHex, { yaw: yaw + wag * 0.45, tilt: 0.48 });
        const [tipX, tipY] = pt(-0.17 * s * bodyLenMul, 0);
        this.addBox(tipX, tipY, z + legH + 0.28 * s, 0.082 * s, 0.082 * s, 0.075 * s, accentHex, { yaw });
      } else if (isBulldog || bUp.includes('CORGI')) {
        this.addBox(tx, ty, z + legH + 0.12 * s, 0.068 * s, 0.068 * s, 0.075 * s, accentHex, { yaw: yaw + wag * 0.5 });
      } else {
        this.addBox(tx, ty, z + legH + 0.14 * s, 0.055 * s, 0.055 * s, 0.18 * s, coatHex, { yaw: yaw + wag, tilt: -0.58 });
        if (isPoodle) {
          const [pomX, pomY] = pt(-0.29 * s * bodyLenMul, 0);
          this.addCylinder(pomX, pomY, z + legH + 0.27 * s, 0.056 * s, 0.056 * s, 0.065 * s, 6, coatHex, coatHex);
        }
      }
    }

    addPerson(fx, fy, yaw, shirtHex, pantsHex, skinIdx, hairColIdx, hairStyleIdx, animPhase, elapsed, isCheering, staffRole, transBatch) {
      if (transBatch) transBatch.addCastShadow(fx, fy, 0.22, 0.18, 0.25);

      const skinHex = SKIN_TONES[Math.abs(skinIdx) % SKIN_TONES.length];
      const hairHex = HAIR_COLORS[Math.abs(hairColIdx) % HAIR_COLORS.length];
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly) => [fx + lx * cy - ly * sy, fy + lx * sy + ly * cy];

      const hop = isCheering ? Math.abs(Math.sin(elapsed * 5.2 + fx)) * 0.09 : Math.abs(Math.sin(animPhase)) * 0.025;
      const swing = isCheering ? 0 : Math.sin(animPhase) * 0.06;

      // Shoes + Legs
      for (const [side, d] of [[-0.068, swing], [0.068, -swing]]) {
        const [lx, ly] = pt(d, side);
        this.addBox(lx, ly, hop, 0.11, 0.085, 0.055, '#1e293b', { yaw });
        this.addBox(lx, ly, hop + 0.055, 0.085, 0.085, 0.27, pantsHex, { yaw });
      }

      // Layered Torso (shirt + subtle collar / staff high-vis vest accent)
      this.addBox(fx, fy, hop + 0.32, 0.21, 0.27, 0.36, shirtHex, { yaw });
      if (staffRole) {
        this.addBox(fx, fy, hop + 0.42, 0.225, 0.285, 0.06, '#fde047', { yaw });
      }

      // Arms (shirt sleeve + skin hand)
      const [lax, lay] = pt(0, -0.17);
      this.addBox(lax, lay, hop + 0.42, 0.078, 0.072, 0.23, shirtHex, { yaw, tilt: -swing * 2.2 });
      this.addBox(lax, lay, hop + 0.35, 0.068, 0.065, 0.08, skinHex, { yaw });
      const [rax, ray] = pt(0, 0.17);
      if (isCheering) {
        this.addBox(rax, ray, hop + 0.62, 0.075, 0.075, 0.25, shirtHex, { yaw, tilt: 0.3 + Math.sin(elapsed * 9 + fy) * 0.28 });
        this.addBox(rax, ray, hop + 0.85, 0.065, 0.065, 0.075, skinHex, { yaw });
      } else {
        this.addBox(rax, ray, hop + 0.42, 0.078, 0.072, 0.23, shirtHex, { yaw, tilt: swing * 2.2 });
        this.addBox(rax, ray, hop + 0.35, 0.068, 0.065, 0.08, skinHex, { yaw });
      }

      // Neck & Head with inclusive 8-tone skin
      const headZ = hop + 0.70;
      this.addCylinder(fx, fy, hop + 0.67, 0.048, 0.048, 0.04, 6, skinHex, skinHex);
      this.addBox(fx, fy, headZ, 0.21, 0.21, 0.22, skinHex, { yaw });

      // Staff headwear or 5 realistic sculpted hairstyles
      if (staffRole === 'CLEANER') {
        this.addCylinder(fx, fy, headZ + 0.20, 0.21, 0.20, 0.045, 8, '#1b5e20', '#2e7d32');
        this.addCylinder(fx, fy, headZ + 0.24, 0.13, 0.10, 0.09, 6, '#1b5e20', '#2e7d32');
      } else if (staffRole) {
        this.addCylinder(fx, fy, headZ + 0.20, 0.145, 0.125, 0.085, 8, shirtHex, '#fbf7ee');
        const [bx, by] = pt(0.11, 0);
        this.addBox(bx, by, headZ + 0.20, 0.12, 0.16, 0.03, shirtHex, { yaw });
      } else {
        const style = Math.abs(hairStyleIdx) % 5;
        if (style === 0) {
          // Natural full afro / textured coils
          this.addCylinder(fx, fy, headZ + 0.12, 0.17, 0.175, 0.19, 8, hairHex, hairHex);
        } else if (style === 1) {
          // Top-knot bun + smooth crown
          this.addBox(fx, fy, headZ + 0.17, 0.22, 0.22, 0.075, hairHex, { yaw });
          this.addCylinder(fx, fy, headZ + 0.24, 0.08, 0.07, 0.10, 6, hairHex, hairHex);
        } else if (style === 2) {
          // Short tapered crop / fade
          this.addBox(fx, fy, headZ + 0.18, 0.215, 0.215, 0.065, hairHex, { yaw });
        } else if (style === 3) {
          // Chin-length bob
          this.addBox(fx, fy, headZ + 0.17, 0.23, 0.24, 0.08, hairHex, { yaw });
          const [bx, by] = pt(-0.075, 0);
          this.addBox(bx, by, headZ + 0.01, 0.10, 0.24, 0.18, hairHex, { yaw });
        } else {
          // High ponytail
          this.addBox(fx, fy, headZ + 0.17, 0.22, 0.22, 0.075, hairHex, { yaw });
          const [px, py] = pt(-0.14, 0);
          this.addBox(px, py, headZ + 0.04, 0.085, 0.095, 0.18, hairHex, { yaw, tilt: -0.25 });
        }
      }
    }
  }

  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    attribute vec4 aCol;
    uniform mat4 uViewProj;
    uniform vec3 uSunDir;
    uniform vec3 uWarmTint;
    varying vec2 vUv;
    varying vec4 vCol;
    varying float vSpec;
    void main() {
      vec3 n = normalize(aNorm);
      float ndotl = max(dot(n, uSunDir), 0.0);
      float hemi = clamp(n.z * 0.5 + 0.5, 0.0, 1.0);
      // Natural sky-to-ground hemisphere color bounce + subtle ground-contact AO
      vec3 hemiCol = mix(vec3(1.02, 0.97, 0.88), vec3(0.95, 0.99, 1.06), hemi);
      float rim = pow(max(0.0, 1.0 - abs(n.z)), 2.0) * 0.08;
      float groundAo = mix(0.92, 1.0, clamp((aPos.z + 0.02) * 1.8, 0.0, 1.0));
      float light = (0.45 + hemi * 0.22 + ndotl * 0.47 + rim) * groundAo;
      // Sunlit specular sheen on top/angled surfaces
      vec3 halfVec = normalize(uSunDir + vec3(0.0, 0.45, 0.89));
      vSpec = pow(max(dot(n, halfVec), 0.0), 24.0) * 0.17;
      vUv = aUv;
      vCol = vec4(clamp(aCol.rgb * light * hemiCol * uWarmTint, 0.0, 1.0), aCol.a);
      gl_Position = uViewProj * vec4(aPos, 1.0);
    }
  `;

  const FS_SRC = `
    precision mediump float;
    uniform sampler2D uAtlas;
    varying vec2 vUv;
    varying vec4 vCol;
    varying float vSpec;
    void main() {
      vec4 tex = texture2D(uAtlas, vUv);
      vec3 rgb = clamp(tex.rgb * vCol.rgb + vec3(vSpec), 0.0, 1.0);
      gl_FragColor = vec4(rgb, vCol.a * tex.a);
    }
  `;

  class ParkWebGLRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ready = false;
      this.opaque = new MeshBatch(42000);
      this.translucent = new MeshBatch(8000);
      this.initGL();
    }

    initGL() {
      try {
        const gl = this.canvas.getContext('webgl', {
          alpha: true,
          antialias: true,
          depth: true,
          preserveDrawingBuffer: true
        }) || this.canvas.getContext('experimental-webgl', {
          alpha: true,
          antialias: true,
          depth: true,
          preserveDrawingBuffer: true
        });
        if (!gl) return;
        this.gl = gl;

        const vs = this.compileShader(gl.VERTEX_SHADER, VS_SRC);
        const fs = this.compileShader(gl.FRAGMENT_SHADER, FS_SRC);
        if (!vs || !fs) return;

        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

        this.prog = prog;
        this.locPos = gl.getAttribLocation(prog, 'aPos');
        this.locNorm = gl.getAttribLocation(prog, 'aNorm');
        this.locUv = gl.getAttribLocation(prog, 'aUv');
        this.locCol = gl.getAttribLocation(prog, 'aCol');
        this.uViewProj = gl.getUniformLocation(prog, 'uViewProj');
        this.uSunDir = gl.getUniformLocation(prog, 'uSunDir');
        this.uWarmTint = gl.getUniformLocation(prog, 'uWarmTint');
        this.uAtlas = gl.getUniformLocation(prog, 'uAtlas');

        // Upload procedural 1024x1024 PBR-inspired material atlas
        const atlasCanvas = createMaterialAtlasCanvas();
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlasCanvas);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        this.atlasTex = tex;

        this.vbo = gl.createBuffer();
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        this.ready = true;
      } catch (_) {
        this.ready = false;
      }
    }

    compileShader(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
      return sh;
    }

    addStructure3D(batch, trans, s, def, elapsed, activeRiders, alpha = 1) {
      const w = (s.rotation % 2 === 0) ? def.w : def.h;
      const h = (s.rotation % 2 === 0) ? def.h : def.w;
      const x0 = s.x, y0 = s.y;
      const cx = x0 + w * 0.5, cy = y0 + h * 0.5;
      const tier = s.tier || 1;
      const tAcc = TIER_ACCENTS[(tier - 1) % TIER_ACCENTS.length];
      const prim = def.swatch || '#4ade80';

      // Soft ambient occlusion & directional cast shadow under every structure
      if (alpha > 0.9) {
        trans.addCastShadow(cx + 0.08, cy + 0.08, w * 0.52, h * 0.52, 0.20, 0.034);
      }

      const addRider = (rider, fx, fy, zBase, yaw, scaleMul = 1.14) => {
        const coat = DOG_COATS[rider.coatIdx % DOG_COATS.length];
        const accent = DOG_ACCENTS[rider.coatIdx % DOG_ACCENTS.length];
        const sc = (rider.dogSize === 'SMALL' ? 0.84 : 1.14) * scaleMul;
        batch.addDog(fx, fy, zBase, yaw, coat, accent, sc, rider.animPhase || 0, elapsed, false, true, !!rider.perkedEars, null, rider.dogBreed || '');
      };

      switch (s.type) {
        case 'WATER_BOWL': {
          // Dressed stone stepped fountain basin + animated water + brass spout
          const rimCol = tier >= 4 ? '#f5efe6' : '#cbd5e1';
          batch.addBox(cx, cy, 0, 0.84, 0.84, 0.12, rimCol, { topColor: '#f1f5f9', mat: MAT.STONE, alpha });
          batch.addCylinder(cx, cy, 0.10, 0.34, 0.36, 0.16, 10, rimCol, '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.21, 0.28, 0.28, 0.05, 10, '#0284c7', '#38bdf8', elapsed * 0.2, alpha, MAT.WATER);
          if (tier >= 2) {
            batch.addCylinder(cx, cy, 0.24, 0.06, 0.04, 0.24, 6, '#94a3b8', tAcc, 0, alpha);
            const jetH = 0.16 + Math.abs(Math.sin(elapsed * 4.2 + s.x)) * 0.10;
            trans.addCylinder(cx, cy, 0.46, 0.03, 0.065, jetH, 6, '#7dd3fc', '#ffffff', 0, 0.72 * alpha);
          }
          break;
        }
        case 'BENCH': {
          // Cast-iron legs + slatted cedar wood bench + tier-2+ overhead sun canopy with glowing bulb
          for (const [lx, ly] of [[-0.30, -0.14], [0.30, -0.14], [-0.30, 0.14], [0.30, 0.14]]) {
            batch.addBox(cx + lx, cy + ly, 0, 0.06, 0.06, 0.24, '#1e293b', { alpha });
          }
          batch.addBox(cx, cy, 0.20, 0.74, 0.36, 0.09, '#92400e', { topColor: '#c26921', mat: MAT.WOOD, alpha });
          batch.addBox(cx, cy - 0.15, 0.29, 0.74, 0.08, 0.26, '#78350f', { topColor: '#b45309', mat: MAT.WOOD, alpha });
          if (tier >= 2) {
            const rh = tier >= 4 ? 1.24 : 1.06;
            batch.addCylinder(cx, cy - 0.06, 0.24, 0.038, 0.032, rh - 0.22, 6, '#475569', '#64748b', 0, alpha);
            batch.addBox(cx, cy, rh, 0.90, 0.90, 0.10, tAcc, { topColor: tAcc, mat: MAT.ROOF, alpha });
            trans.addCylinder(cx, cy, rh - 0.06, 0.08, 0.08, 0.05, 6, '#fef08a', '#ffffff', 0, 0.85 * alpha);
          }
          break;
        }
        case 'WASTE_STATION':
        case 'POOP_STATION': {
          // Dark emerald steel housing + bag dispenser + accent cap
          batch.addBox(cx, cy, 0, 0.52, 0.52, 0.10, '#334155', { mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.10, 0.46, 0.46, 0.64, '#166534', { topColor: '#15803d', alpha });
          batch.addBox(cx, cy, 0.74, 0.50, 0.50, 0.12, tAcc, { topColor: tAcc, alpha });
          batch.addBox(cx + 0.24, cy, 0.44, 0.04, 0.18, 0.14, '#e2e8f0', { alpha });
          break;
        }
        case 'TREAT_STAND': {
          // Barkery wood counter + red-and-cream striped fabric awning + treat jars
          batch.addBox(cx, cy, 0, 0.86, 0.86, 0.10, '#64748b', { mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.10, 0.78, 0.78, 0.68, '#b45309', { topColor: '#f5deb3', mat: MAT.WOOD, alpha });
          for (const [px, py] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) {
            batch.addCylinder(cx + px, cy + py, 0.78, 0.032, 0.032, 0.44, 5, '#78350f', '#78350f', 0, alpha);
          }
          // Striped red/cream awning roof
          batch.addBox(cx, cy, 1.18, 0.94, 0.94, 0.14, '#ffffff', { mat: MAT.AWNING_RED, topMat: MAT.AWNING_RED, alpha });
          batch.addCone(cx, cy, 1.32, 0.62, 0.28, 4, '#ef4444', '#fbf7ee', Math.PI * 0.25, alpha, MAT.AWNING_RED);
          break;
        }
        case 'COFFEE_CART': {
          // Puppuccino Cart: cedar counter + forest-green striped cafe awning + ceramic cup + rising steam
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.10, '#64748b', { mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.10, w - 0.22, h - 0.20, 0.72, '#78350f', { topColor: '#d6c7b2', mat: MAT.WOOD, alpha });
          for (const [px, py] of [[0.18, 0.18], [w - 0.18, 0.18], [0.18, h - 0.18], [w - 0.18, h - 0.18]]) {
            batch.addCylinder(x0 + px, y0 + py, 0.82, 0.034, 0.034, 0.48, 5, '#451a03', '#451a03', 0, alpha);
          }
          batch.addBox(cx, cy, 1.24, w - 0.06, h - 0.06, 0.18, '#ffffff', { mat: MAT.AWNING_GREEN, topMat: MAT.AWNING_GREEN, alpha });
          batch.addBox(cx, cy, 1.42, w - 0.22, h - 0.22, 0.10, '#14532d', { alpha });
          // Oversized Puppuccino cup sign + animated rising steam wisps
          batch.addCylinder(cx, cy, 1.52, 0.13, 0.16, 0.24, 8, '#fbf7ee', '#78350f', 0, alpha);
          if (!s.isBroken && alpha > 0.9) {
            for (let k = 0; k < 2; k++) {
              const st = (elapsed * 0.75 + k * 0.5) % 1;
              trans.addCylinder(cx + Math.sin(elapsed * 2 + k) * 0.05, cy, 1.78 + st * 0.45, 0.07 + st * 0.06, 0.06 + st * 0.05, 0.08, 6, '#ffffff', '#ffffff', 0, (1 - st) * 0.45);
            }
          }
          break;
        }
        case 'DOG_WASH': {
          // Tiled Dog Wash Spa with translucent sky-blue architectural glass walls & rising soap bubbles
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.14, '#cbd5e1', { mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.14, w - 0.22, h - 0.22, 0.42, '#e0f2fe', { topColor: '#38bdf8', mat: MAT.WATER, alpha });
          // Translucent glass enclosure walls
          trans.addBox(cx, cy, 0.56, w - 0.24, h - 0.24, 0.64, '#7dd3fc', { mat: MAT.GLASS, topMat: MAT.GLASS, alpha: 0.52 * alpha });
          for (const [px, py] of [[0.14, 0.14], [w - 0.14, 0.14], [0.14, h - 0.14], [w - 0.14, h - 0.14]]) {
            batch.addCylinder(x0 + px, y0 + py, 0.14, 0.036, 0.036, 1.08, 6, '#94a3b8', '#e2e8f0', 0, alpha);
          }
          batch.addBox(cx, cy, 1.20, w - 0.06, h - 0.06, 0.22, '#0284c7', { topColor: '#38bdf8', mat: MAT.ROOF, alpha });
          if (!s.isBroken && alpha > 0.9) {
            for (let b = 0; b < 3; b++) {
              const bp = (elapsed * 0.65 + b * 0.33) % 1;
              const bx = cx + Math.cos(elapsed * 2 + b * 2.1) * 0.32;
              const by = cy + Math.sin(elapsed * 1.8 + b * 1.7) * 0.18;
              trans.addCylinder(bx, by, 1.38 + bp * 0.55, 0.08, 0.08, 0.08, 6, '#e0f2fe', '#ffffff', 0, (1 - bp) * 0.72);
            }
          }
          break;
        }
        case 'AGILITY_RAMP': {
          const peak = 0.80 + tier * 0.08;
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.10, '#cbd5e1', { mat: MAT.STONE, alpha });
          batch.addBox(x0 + w * 0.27, cy, 0.14, w * 0.46, h * 0.56, 0.14, '#c26921', { topColor: '#fde68a', mat: MAT.WOOD, tilt: 0.44, alpha });
          batch.addBox(x0 + w * 0.73, cy, 0.14, w * 0.46, h * 0.56, 0.14, '#a15319', { topColor: '#fde68a', mat: MAT.WOOD, tilt: -0.44, alpha });
          batch.addBox(cx, cy, peak - 0.10, 0.48, h * 0.58, 0.14, prim, { topColor: '#fde68a', alpha });
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.75 + idx * 0.5) % 1;
              const rx = x0 + 0.24 + ph * (w - 0.48);
              const rz = 0.22 + Math.sin(ph * Math.PI) * (peak - 0.14);
              addRider(r, rx, cy, rz, 0, 1.06);
            });
          }
          break;
        }
        case 'WEAVE_POLES': {
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.08, '#94a3b8', { topColor: '#e2e8f0', mat: MAT.STONE, alpha });
          const count = 4 + Math.min(2, tier);
          for (let i = 0; i < count; i++) {
            const f = (i + 0.5) / count;
            const px = w >= h ? x0 + 0.18 + f * (w - 0.36) : cx;
            const py = w >= h ? cy : y0 + 0.18 + f * (h - 0.36);
            batch.addCylinder(px, py, 0.08, 0.045, 0.04, 0.88, 6, i % 2 === 0 ? tAcc : '#f8fafc', '#f4b942', 0, alpha);
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.85 + idx * 0.5) % 1;
              const rx = x0 + 0.22 + ph * (w - 0.44);
              const ry = cy + Math.sin(ph * Math.PI * 4) * 0.22;
              addRider(r, rx, ry, 0.10, Math.cos(ph * Math.PI * 4) * 0.6, 1.04);
            });
          }
          break;
        }
        case 'BALL_LAUNCHER': {
          batch.addBox(cx, cy, 0, 0.72, 0.72, 0.12, '#94a3b8', { mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.12, 0.58, 0.58, 0.32, '#334155', { topColor: '#64748b', alpha });
          batch.addCylinder(cx, cy, 0.44, 0.16, 0.24, 0.36, 8, prim, '#fde047', elapsed * 0.5, alpha);
          if (!s.isBroken && alpha > 0.9) {
            const bp = (elapsed * 1.55) % 1;
            batch.addCylinder(cx + bp * 0.65, cy, 0.72 + Math.sin(bp * Math.PI) * 0.78, 0.075, 0.075, 0.09, 6, '#bef264', '#ecfccb');
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            const leap = Math.abs(Math.sin(elapsed * 4.5)) * 0.24;
            addRider(activeRiders[0], cx + 0.36, cy + 0.22, 0.06 + leap, Math.PI, 1.06);
          }
          break;
        }
        case 'SPLASH_PAD': {
          // Dressed stone rim + caustic animated water pool + central stainless fountain obelisk + 4 water jets
          const rim = tier >= 4 ? '#f5efe6' : '#cbd5e1';
          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.18, rim, { topColor: '#f1f5f9', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.15, w - 0.34, h - 0.34, 0.06, '#0284c7', { topColor: '#38bdf8', mat: MAT.WATER, alpha });
          batch.addBox(cx, cy, 0.18, 0.26, 0.26, 0.72, '#64748b', { topColor: tAcc, mat: MAT.STONE, alpha });
          if (!s.isBroken) {
            const topJet = 0.26 + Math.abs(Math.sin(elapsed * 5.2)) * 0.20;
            trans.addCylinder(cx, cy, 0.88, 0.04, 0.11, topJet, 6, '#bae6fd', '#ffffff', 0, 0.75 * alpha);
            for (const [nx, ny] of [[0.32, 0.32], [w - 0.32, 0.32], [0.32, h - 0.32], [w - 0.32, h - 0.32]]) {
              const jetH = 0.42 + Math.abs(Math.sin(elapsed * 5 + nx + ny)) * 0.30;
              trans.addCylinder(x0 + nx, y0 + ny, 0.19, 0.035, 0.08, jetH, 6, '#7dd3fc', '#ffffff', 0, 0.72 * alpha);
            }
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 3).forEach((r, idx) => {
              const a = elapsed * 1.35 + idx * 2.1;
              const rx = cx + Math.cos(a) * (w * 0.26);
              const ry = cy + Math.sin(a) * (h * 0.26);
              addRider(r, rx, ry, 0.20 + Math.abs(Math.sin(elapsed * 5.5 + idx)) * 0.14, a + 1.5, 1.08);
            });
          }
          break;
        }
        case 'PUPPY_SLIDE': {
          // Enlarged 3x2 Architectural Spiral Puppy Slide: wood tower + shingled roof + glossy chute + splash mat
          const towerH = 1.52 + tier * 0.10;
          const chuteCols = ['#f97316', '#ec4899', '#38bdf8', '#a855f7', '#f4b942'];
          const chuteCol = chuteCols[(tier - 1) % chuteCols.length];
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.14, '#cbd5e1', { topColor: '#86efac', mat: MAT.STONE, topMat: MAT.GRASS_A, alpha });
          batch.addBox(x0 + 0.56, y0 + 0.54, 0.14, 0.84, 0.80, towerH - 0.14, '#d97706', { topColor: '#fde68a', mat: MAT.WOOD, alpha });
          batch.addCone(x0 + 0.56, y0 + 0.54, towerH + 0.42, 0.68, 0.48, 4, '#dc2626', '#ef4444', Math.PI * 0.25, alpha, MAT.ROOF);
          for (const [px, py] of [[0.22, 0.22], [0.88, 0.22], [0.22, 0.84], [0.88, 0.84]]) {
            batch.addCylinder(x0 + px, y0 + py, towerH, 0.045, 0.045, 0.44, 6, '#78350f', '#78350f', 0, alpha, MAT.WOOD);
          }
          const slidePt = (f) => {
            const ang = -0.85 + f * 4.15;
            return [
              x0 + w * 0.56 + Math.cos(ang) * (w * 0.28),
              y0 + h * 0.52 + Math.sin(ang) * (h * 0.34),
              towerH * (1 - f) + 0.22
            ];
          };
          const steps = 18;
          for (let i = 0; i < steps; i++) {
            const [ax, ay, az] = slidePt(i / steps);
            const [bx, by, bz] = slidePt((i + 1) / steps);
            const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
            const yaw = Math.atan2(by - ay, bx - ax);
            const segLen = Math.hypot(bx - ax, by - ay) + 0.08;
            batch.addBox(mx, my, mz - 0.08, segLen, 0.46, 0.14, chuteCol, { yaw, topColor: '#fde68a', alpha });
            if (i % 4 === 2) {
              batch.addCylinder(mx, my, 0.14, 0.048, 0.044, Math.max(0.08, mz - 0.18), 6, '#64748b', '#94a3b8', 0, alpha);
            }
          }
          const [exX, exY] = slidePt(1);
          batch.addBox(exX, exY, 0.14, 0.78, 0.72, 0.08, '#0284c7', { topColor: '#38bdf8', mat: MAT.WATER, alpha });
          if (!s.isBroken && alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 4).forEach((rider, idx) => {
              const f = (elapsed * 0.42 + idx / Math.min(4, activeRiders.length) + s.x * 0.17) % 1;
              const [rx, ry, rz] = slidePt(f);
              const [nx, ny] = slidePt(Math.min(1, f + 0.05));
              addRider(rider, rx, ry, rz + 0.08, Math.atan2(ny - ry, nx - rx), 1.16);
            });
          }
          break;
        }
        case 'BARK_CAROUSEL': {
          // Enlarged 3x3 Ornate Bark Carousel: stone/timber deck + golden poles + striped canopy + warm festoon string lights!
          const deckH = 0.30;
          const canopyBottom = 1.98;
          const canopyTop = 2.78 + tier * 0.08;
          const orbitR = Math.min(w, h) * 0.34;
          const spin = s.isBroken ? 0 : elapsed * 1.15 + s.x;

          batch.addCylinder(cx, cy, 0, Math.min(w, h) * 0.49, Math.min(w, h) * 0.48, deckH, 12, '#b45309', '#f5deb3', spin * 0.4, alpha, MAT.WOOD);
          batch.addCylinder(cx, cy, deckH, Math.min(w, h) * 0.37, Math.min(w, h) * 0.37, 0.035, 12, '#dc2626', '#ef4444', spin * 0.4, alpha);
          batch.addCylinder(cx, cy, deckH, 0.25, 0.21, canopyBottom - deckH, 8, '#d97706', '#f4b942', spin, alpha);

          const seatCols = ['#ef4444', '#38bdf8', '#4ade80', '#a855f7', '#f97316', '#ec4899'];
          for (let i = 0; i < 6; i++) {
            const ang = spin + (i * Math.PI * 2) / 6;
            const sx = cx + Math.cos(ang) * orbitR;
            const sy = cy + Math.sin(ang) * orbitR;
            const bob = s.isBroken ? 0 : 0.16 * Math.sin(elapsed * 3.6 + i * 1.1);
            const seatZ = deckH + 0.38 + bob;
            batch.addCylinder(sx, sy, deckH, 0.036, 0.036, canopyBottom - deckH, 6, '#f4b942', '#fde047', 0, alpha);
            batch.addBox(sx, sy, seatZ, 0.46, 0.26, 0.15, seatCols[i], { yaw: ang + Math.PI * 0.5, topColor: '#fbf7ee', alpha });
            if (alpha > 0.9 && activeRiders[i]) {
              addRider(activeRiders[i], sx, sy, seatZ + 0.15, ang + Math.PI * 0.5, 1.16);
            }
          }

          // Ornate striped circus canopy + glowing golden festoon string lights around the rim
          const canopyR = Math.min(w, h) * 0.50;
          batch.addCylinder(cx, cy, canopyBottom, canopyR, canopyR, 0.16, 12, '#ffffff', '#fef3c7', spin * 0.25, alpha, MAT.AWNING_RED);
          batch.addCone(cx, cy, canopyBottom + 0.16, canopyR, canopyTop - canopyBottom - 0.16, 12, '#ef4444', '#fbf7ee', spin * 0.25, alpha);
          batch.addCylinder(cx, cy, canopyTop, 0.06, 0.02, 0.38, 6, '#f4b942', '#fef08a', 0, alpha);
          // Warm festoon bulbs along rim
          for (let i = 0; i < 12; i++) {
            const ba = spin * 0.25 + (i / 12) * Math.PI * 2;
            const bx = cx + Math.cos(ba) * (canopyR + 0.03);
            const by = cy + Math.sin(ba) * (canopyR + 0.03);
            const pulse = 0.78 + 0.22 * Math.sin(elapsed * 4 + i * 0.8);
            batch.addBox(bx, by, canopyBottom - 0.04, 0.08, 0.08, 0.08, pulse > 0.88 ? '#ffffff' : '#fef08a', { alpha });
          }
          break;
        }
        case 'SPLASH_FLUME': {
          // Enlarged 3x2 Timber Trestle Splash Flume + stone splash pool + foaming trough + paw-rafts
          const flumeH = 1.52 + tier * 0.09;
          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.24, '#cbd5e1', { topColor: '#f1f5f9', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.22, w - 0.32, h - 0.32, 0.06, '#0284c7', { topColor: '#38bdf8', mat: MAT.WATER, alpha });
          batch.addBox(x0 + 0.54, y0 + 0.52, 0.24, 0.80, 0.76, flumeH - 0.24, '#78350f', { topColor: '#a16207', mat: MAT.WOOD, alpha });
          batch.addCone(x0 + 0.54, y0 + 0.52, flumeH + 0.40, 0.64, 0.44, 4, '#0284c7', '#38bdf8', Math.PI * 0.25, alpha, MAT.ROOF);
          for (const [px, py] of [[0.22, 0.22], [0.84, 0.22], [0.22, 0.82], [0.84, 0.82]]) {
            batch.addCylinder(x0 + px, y0 + py, flumeH, 0.042, 0.042, 0.42, 6, '#5c280b', '#5c280b', 0, alpha, MAT.WOOD);
          }
          const flumePt = (f) => [
            x0 + 0.62 + f * (w - 1.18) + Math.sin(f * Math.PI) * 0.38,
            y0 + 0.52 + f * (h - 1.00) - Math.sin(f * Math.PI) * 0.24,
            flumeH * (1 - f * f) + 0.28
          ];
          const segs = 16;
          for (let i = 0; i < segs; i++) {
            const [ax, ay, az] = flumePt(i / segs);
            const [bx, by, bz] = flumePt((i + 1) / segs);
            const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
            const yaw = Math.atan2(by - ay, bx - ax);
            const segLen = Math.hypot(bx - ax, by - ay) + 0.08;
            batch.addBox(mx, my, mz - 0.09, segLen, 0.48, 0.16, '#78350f', { yaw, topColor: '#38bdf8', mat: MAT.WOOD, topMat: MAT.WATER, alpha });
            if (i % 4 === 2) {
              batch.addBox(mx, my, 0.24, 0.10, 0.42, Math.max(0.1, mz - 0.30), '#5c280b', { yaw, mat: MAT.WOOD, alpha });
            }
          }
          if (!s.isBroken && alpha > 0.9) {
            if (activeRiders.length > 0) {
              activeRiders.slice(0, 3).forEach((rider, idx) => {
                const f = (elapsed * 0.50 + idx / Math.min(3, activeRiders.length) + s.y * 0.19) % 1;
                const [rx, ry, rz] = flumePt(f);
                const [nx, ny] = flumePt(Math.min(1, f + 0.05));
                batch.addCylinder(rx, ry, rz + 0.04, 0.28, 0.28, 0.12, 8, '#eab308', '#fde047', 0, alpha);
                addRider(rider, rx, ry, rz + 0.15, Math.atan2(ny - ry, nx - rx), 1.14);
              });
            } else {
              const [endX, endY] = flumePt(1);
              batch.addCylinder(endX, endY, 0.27 + Math.sin(elapsed * 2.5) * 0.04, 0.26, 0.26, 0.11, 8, '#eab308', '#fde047', 0, alpha);
            }
          }
          break;
        }
        case 'PAW_COASTER': {
          // Enlarged 4x3 Grand Paw-Coaster: speckled slate pad + brick station + wooden crossties + steel rails + trains
          const rx = w * 0.40, ry = h * 0.37;
          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.16, '#334155', { topColor: '#475569', mat: MAT.ASPHALT, alpha });
          batch.addBox(x0 + 0.58, y0 + 0.50, 0.16, 0.88, 0.68, 0.66, '#b91c1c', { topColor: '#fde68a', mat: MAT.BRICK, alpha });
          batch.addCone(x0 + 0.58, y0 + 0.50, 0.82, 0.66, 0.38, 4, tAcc, '#fbf7ee', Math.PI * 0.25, alpha, MAT.AWNING_RED);

          const trackPt = (ang) => [
            cx + Math.cos(ang) * rx,
            cy + Math.sin(ang) * ry,
            0.58 + 0.68 * ((Math.sin(ang * 2) + 1) * 0.5) + tier * 0.07
          ];
          const railCols = ['#ef4444', '#f97316', '#0ea5e9', '#a855f7', '#f4b942'];
          const railCol = railCols[(tier - 1) % railCols.length];
          const steps = 32;
          for (let i = 0; i < steps; i++) {
            const a0 = (i / steps) * Math.PI * 2;
            const a1 = ((i + 1) / steps) * Math.PI * 2;
            const [ax, ay, az] = trackPt(a0);
            const [bx, by, bz] = trackPt(a1);
            if (i % 3 === 0) {
              batch.addCylinder(ax, ay, 0.16, 0.055, 0.045, Math.max(0.1, az - 0.18), 6, '#94a3b8', '#cbd5e1', 0, alpha);
            }
            const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
            const yaw = Math.atan2(by - ay, bx - ax);
            const segLen = Math.hypot(bx - ax, by - ay) + 0.06;
            // Wooden crosstie + steel tubular rail
            batch.addBox(mx, my, mz - 0.09, 0.10, 0.34, 0.05, '#78350f', { yaw, mat: MAT.WOOD, alpha });
            batch.addBox(mx, my, mz - 0.05, segLen, 0.24, 0.09, railCol, { yaw, topColor: '#f8fafc', alpha });
          }

          if (!s.isBroken && alpha > 0.9) {
            const baseAng = (elapsed * 1.85 + s.x) % (Math.PI * 2);
            const carCols = ['#f4b942', '#ef4444', '#38bdf8'];
            const trains = activeRiders.length > 3 ? 2 : 1;
            for (let t = 0; t < trains; t++) {
              const tAng = baseAng + t * Math.PI;
              for (let cIdx = 0; cIdx < 3; cIdx++) {
                const ang = tAng - cIdx * 0.28;
                const [tx, ty, tz] = trackPt(ang);
                const [nx, ny] = trackPt(ang + 0.12);
                const yaw = Math.atan2(ny - ty, nx - tx);
                batch.addBox(tx, ty, tz + 0.04, cIdx === 0 ? 0.54 : 0.46, 0.36, 0.20, carCols[cIdx], { yaw, topColor: '#1e293b', alpha });
                const rider = activeRiders[t * 3 + cIdx];
                if (rider) addRider(rider, tx, ty, tz + 0.20, yaw, 1.14);
              }
            }
          }
          break;
        }
        default: {
          batch.addBox(cx, cy, 0, w - 0.14, h - 0.14, 0.14, '#64748b', { topColor: '#cbd5e1', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.14, w - 0.28, h - 0.28, 0.78, prim, { topColor: '#fbf7ee', mat: MAT.WOOD, alpha });
          batch.addCone(cx, cy, 0.92, Math.min(w, h) * 0.58, 0.44, 4, tAcc, '#fbf7ee', Math.PI * 0.25, alpha, MAT.ROOF);
          break;
        }
      }
    }

    addParkSurroundingWorld(batch, trans, parkId, goldenHour, elapsed) {
      const groundQuad = (x0, y0, x1, y1, z, hex, matIdx = MAT.PLAIN, alpha = 1) => {
        const rgb = hexToRgb(hex);
        const target = alpha < 0.99 ? trans : batch;
        target.pushQuad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], rgb, alpha, matIdx);
      };

      if (parkId === 'LAKESIDE_RETREAT') {
        const waterDeep = goldenHour ? '#1f5d78' : '#1a7fa6';
        const waterMid = goldenHour ? '#2c7591' : '#2896be';
        const waterShore = goldenHour ? '#4794ab' : '#45b3d4';
        const sandCol = goldenHour ? '#d6b588' : '#e3cea8';

        // Vast shimmering textured alpine lake wrapping North, West, and East around the peninsula
        for (let gx = -24; gx < 60; gx += 12) {
          for (let gy = -24; gy < 2; gy += 12) {
            groundQuad(gx, gy, gx + 12, Math.min(1.5, gy + 12), -0.18, waterDeep, MAT.WATER);
          }
        }
        for (let gx = -24; gx < 2; gx += 12) {
          for (let gy = 1.5; gy < 44; gy += 12) {
            groundQuad(gx, gy, Math.min(1.2, gx + 12), gy + 12, -0.18, waterDeep, MAT.WATER);
          }
        }
        for (let gx = 34.8; gx < 60; gx += 12) {
          for (let gy = 1.5; gy < 44; gy += 12) {
            groundQuad(gx, gy, gx + 12, gy + 12, -0.18, waterMid, MAT.WATER);
          }
        }
        groundQuad(-24, 35, 60, 54, -0.22, '#3e6b47', MAT.GRASS_B);

        // Shallow turquoise water + warm sandy shore rim
        groundQuad(-4.5, -4.5, 40.5, 0.2, -0.15, waterShore, MAT.WATER);
        groundQuad(-4.5, 0.2, 0.2, 36.2, -0.15, waterShore, MAT.WATER);
        groundQuad(35.8, 0.2, 40.5, 36.2, -0.15, waterShore, MAT.WATER);
        groundQuad(-1.8, -1.8, 37.8, 0.4, -0.12, sandCol, MAT.DIRT);
        groundQuad(-1.8, 0.4, 0.4, 36.2, -0.12, sandCol, MAT.DIRT);
        groundQuad(35.6, 0.4, 37.8, 36.2, -0.12, sandCol, MAT.DIRT);

        // Animated sunlit wave glints across the lake
        const glintRgb = hexToRgb(goldenHour ? '#fde68a' : '#e0f7ff');
        const waves = [
          [4, -7], [14, -12], [26, -8], [33, -14],
          [-9, 6], [-12, 19], [-7, 29],
          [43, 8], [46, 22], [42, 31]
        ];
        waves.forEach(([wx0, wy], idx) => {
          const wx = wx0 + Math.sin(elapsed * 1.4 + idx * 1.2) * 0.65;
          trans.pushQuad([wx - 1.5, wy - 0.16, -0.13], [wx + 1.5, wy - 0.16, -0.13], [wx + 1.5, wy + 0.16, -0.13], [wx - 1.5, wy + 0.16, -0.13], glintRgb, 0.56, MAT.PLAIN);
        });

        // Cedar wooden lakeside pier / dock jutting north into the lake
        batch.addBox(17.5, -4.6, -0.05, 3.0, 8.8, 0.18, '#9c6b3b', { topColor: '#b5824e', mat: MAT.WOOD });
        batch.addBox(17.5, -9.2, -0.05, 5.2, 2.2, 0.18, '#9c6b3b', { topColor: '#b5824e', mat: MAT.WOOD });
        for (const py of [-1.5, -4.5, -7.5, -9.8]) {
          batch.addCylinder(16.2, py, -0.35, 0.14, 0.13, 0.85, 6, '#6b4423', '#9c6b3b', 0, 1, MAT.WOOD);
          batch.addCylinder(18.8, py, -0.35, 0.14, 0.13, 0.85, 6, '#6b4423', '#9c6b3b', 0, 1, MAT.WOOD);
        }

        // Gently bobbing 3D sailboats on the lake!
        const boats = [
          [7.5, -9.5, '#ef4444'],
          [27.5, -11.0, '#2563eb'],
          [-9.5, 14.0, '#f59e0b'],
          [44.0, 15.5, '#0ea5e9']
        ];
        const sailWhite = hexToRgb('#faf8f5');
        const uvPlain = matUV(MAT.PLAIN);
        const uv0 = [uvPlain[0], uvPlain[1]], uv1 = [uvPlain[2], uvPlain[1]], uv2 = [uvPlain[0], uvPlain[3]];
        boats.forEach(([bx0, by, accent], idx) => {
          const bob = Math.sin(elapsed * 1.8 + idx * 1.7) * 0.08;
          const bx = bx0 + Math.sin(elapsed * 0.25 + idx) * 0.6;
          const yaw = idx * 0.7 - 0.3;
          batch.addBox(bx, by, -0.12 + bob, 2.2, 0.86, 0.34, '#f8fafc', { yaw, topColor: accent });
          batch.addCylinder(bx, by, 0.20 + bob, 0.05, 0.04, 2.35, 5, '#78350f', '#78350f', 0, 1, MAT.WOOD);
          // Double-sided triangular mainsail & accent jib
          const m0 = [bx - 0.1, by, 0.45 + bob], m1 = [bx + 1.25, by + 0.18, 0.48 + bob], m2 = [bx, by, 2.48 + bob];
          batch.pushTriUV(m0, m1, m2, uv0, uv1, uv2, sailWhite, 1);
          batch.pushTriUV(m0, m2, m1, uv0, uv2, uv1, sailWhite, 1);
          const jRgb = hexToRgb(accent);
          const j0 = [bx - 0.12, by, 0.52 + bob], j1 = [bx - 0.95, by - 0.14, 0.48 + bob], j2 = [bx, by, 2.18 + bob];
          batch.pushTriUV(j0, j1, j2, uv0, uv1, uv2, jRgb, 1);
          batch.pushTriUV(j0, j2, j1, uv0, uv2, uv1, jRgb, 1);
        });

        // Shoreline Evergreen Pine Groves framing the headland
        const pines = [
          [-3.5, 38.5], [4.5, 39.5], [11.5, 40.5], [24.5, 39.8],
          [31.5, 39.0], [38.5, 38.2], [-3.2, 34.0], [38.2, 33.5]
        ];
        pines.forEach(([px, py], i) => {
          const sw = Math.sin(elapsed * 1.2 + i * 1.4);
          batch.addTree(px, py, 1.25 + (i % 3) * 0.18, '#156b45', sw, trans, false);
        });
      } else if (parkId === 'DOWNTOWN_ROOFTOP') {
        // Deep city street canyon below + concrete rooftop parapet + sky-reflecting safety glass balustrade
        groundQuad(-26, -26, 62, 62, -7.2, '#1e293b', MAT.ASPHALT);
        groundQuad(-1.8, -1.8, 37.8, 37.8, -0.14, '#64748b', MAT.STONE);

        batch.addBox(18, -1.5, -0.14, 39.4, 0.55, 0.52, '#94a3b8', { topColor: '#cbd5e1', mat: MAT.STONE });
        batch.addBox(18, 37.5, -0.14, 39.4, 0.55, 0.52, '#94a3b8', { topColor: '#cbd5e1', mat: MAT.STONE });
        batch.addBox(-1.5, 18, -0.14, 0.55, 39.4, 0.52, '#94a3b8', { topColor: '#cbd5e1', mat: MAT.STONE });
        batch.addBox(37.5, 18, -0.14, 0.55, 39.4, 0.52, '#94a3b8', { topColor: '#cbd5e1', mat: MAT.STONE });

        trans.addBox(18, -1.5, 0.38, 39.0, 0.12, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.52 });
        trans.addBox(18, 37.5, 0.38, 39.0, 0.12, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.52 });
        trans.addBox(-1.5, 18, 0.38, 0.12, 39.0, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.52 });
        trans.addBox(37.5, 18, 0.38, 0.12, 39.0, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.52 });

        // Towering neighboring 3D glass & brick skyscrapers + classic rooftop water towers
        const glassBlue = goldenHour ? '#4c5f7a' : '#4e7896';
        const glassTeal = goldenHour ? '#475569' : '#3e6b84';
        const brickWarm = goldenHour ? '#8c4a3b' : '#9c5544';
        const stoneGray = goldenHour ? '#6b6570' : '#7b8591';
        const winSun = goldenHour ? '#fde68a' : '#b8e2f8';
        const towers = [
          [3, -10.5, 7.5, 6.8, 7.8, glassBlue, MAT.GLASS, false],
          [14, -12.0, 8.2, 7.2, 10.6, glassTeal, MAT.GLASS, false],
          [25.5, -10.0, 6.8, 6.4, 5.4, brickWarm, MAT.BRICK, true],
          [35.5, -11.5, 7.8, 7.0, 8.8, stoneGray, MAT.STONE, false],
          [-10.5, 5.5, 6.6, 8.0, 6.4, brickWarm, MAT.BRICK, true],
          [-11.5, 19.5, 7.4, 8.8, 9.4, glassBlue, MAT.GLASS, false],
          [-9.5, 32.5, 6.4, 7.2, 4.6, stoneGray, MAT.STONE, true],
          [46.0, 6.5, 7.2, 8.2, 8.2, glassTeal, MAT.GLASS, false],
          [47.0, 20.5, 6.8, 7.8, 5.8, brickWarm, MAT.BRICK, true],
          [45.5, 33.5, 7.6, 7.4, 7.0, glassBlue, MAT.GLASS, false]
        ];
        for (const [tx, ty, tw, td, topZ, col, mat, hasWT] of towers) {
          const baseZ = -7.0;
          batch.addBox(tx, ty, baseZ, tw, td, topZ - baseZ, col, { topColor: '#475569', mat });
          for (let wz = 0.6; wz < topZ - 0.8; wz += 1.45) {
            batch.addBox(tx, ty, wz, tw + 0.08, td + 0.08, 0.34, winSun, { mat: MAT.GLASS });
          }
          if (hasWT) {
            batch.addCylinder(tx + 1.2, ty - 0.8, topZ, 0.12, 0.12, 0.95, 4, '#334155', '#334155');
            batch.addCylinder(tx + 1.2, ty - 0.8, topZ + 0.90, 0.82, 0.78, 1.35, 8, '#8c5a34', '#784a28', 0, 1, MAT.WOOD);
            batch.addCone(tx + 1.2, ty - 0.8, topZ + 2.25, 0.92, 0.68, 8, '#5a371e', '#6b4423', 0, 1, MAT.ROOF);
          } else {
            batch.addBox(tx, ty, topZ, tw * 0.55, td * 0.52, 1.1, '#334155', { topColor: '#64748b', mat: MAT.STONE });
            if (topZ > 8.5) {
              batch.addCylinder(tx, ty, topZ + 1.1, 0.08, 0.03, 2.4, 5, '#cbd5e1', '#f8fafc');
            }
          }
        }
      } else {
        // NEIGHBORHOOD_MEADOW: extended sunlit suburban meadow, neighborhood street, cottages & oak groves
        const meadowOuter = goldenHour ? '#567343' : '#5b9949';
        const meadowBorder = goldenHour ? '#65854d' : '#6ba857';
        groundQuad(-24, -24, 60, 58, -0.22, meadowOuter, MAT.GRASS_B);
        groundQuad(-6, -6, 42, 42, -0.18, meadowBorder, MAT.GRASS_A);

        // Quiet neighborhood asphalt street + concrete sidewalk along south approach
        groundQuad(-22, 38.2, 58, 40.0, -0.15, '#cbd5e1', MAT.STONE);
        groundQuad(-22, 40.0, 58, 44.6, -0.16, '#475569', MAT.ASPHALT);
        for (let dx = -18; dx <= 54; dx += 5) {
          groundQuad(dx, 42.1, dx + 2.4, 42.45, -0.14, '#fde68a', MAT.PLAIN);
        }

        // Charming 3D Suburban Cottages with pitched shingled roofs, brick chimneys & sunlit windows
        const houses = [
          [6, -6.5, 4.2, 3.4, '#f5efe6', '#9a3412'],
          [18, -7.2, 4.6, 3.6, '#e0ecde', '#475569'],
          [30, -6.4, 4.0, 3.3, '#fef3c7', '#7c2d12'],
          [-7.2, 7.5, 3.6, 4.4, '#e2e8f0', '#6b3e26'],
          [-7.5, 23.0, 3.8, 4.2, '#fde8d7', '#334155'],
          [43.2, 8.5, 3.8, 4.4, '#f5efe6', '#883c2c'],
          [43.5, 25.0, 3.6, 4.2, '#dbeafe', '#475569']
        ];
        const winCol = goldenHour ? '#fde047' : '#93c5fd';
        for (const [hx, hy, hw, hd, wall, roof] of houses) {
          trans.addCastShadow(hx, hy, hw * 0.62, hd * 0.62, 0.22, -0.15);
          batch.addBox(hx, hy, -0.16, hw, hd, 2.05, wall, { mat: MAT.WOOD });
          batch.addCone(hx, hy, 1.88, Math.max(hw, hd) * 0.72, 1.45, 4, roof, roof, Math.PI * 0.25, 1, MAT.ROOF);
          batch.addBox(hx + hw * 0.24, hy - hd * 0.16, 2.1, 0.55, 0.55, 1.25, '#991b1b', { mat: MAT.BRICK });
          batch.addBox(hx - hw * 0.24, hy + hd * 0.50, 0.65, 0.72, 0.08, 0.72, winCol, { mat: MAT.GLASS });
          batch.addBox(hx + hw * 0.24, hy + hd * 0.50, 0.65, 0.72, 0.08, 0.72, winCol, { mat: MAT.GLASS });
          batch.addBox(hx, hy + hd * 0.50, -0.14, 0.68, 0.09, 1.22, '#78350f', { mat: MAT.WOOD });
        }

        // Lush deciduous oak & maple trees framing the neighborhood yards
        const oaks = [
          [-3.5, -3.8], [12.2, -4.8], [24.0, -4.6], [38.8, -3.5],
          [-4.2, 15.2], [-4.4, 31.0], [39.6, 16.5], [39.4, 32.0],
          [5.5, 36.8], [30.5, 36.8]
        ];
        oaks.forEach(([ox, oy], i) => {
          const sw = Math.sin(elapsed * 1.15 + i * 1.3);
          const fol = i % 3 === 0 ? '#3e8948' : i % 3 === 1 ? '#2d7a43' : '#569c44';
          batch.addTree(ox, oy, 1.18 + (i % 3) * 0.16, fol, sw, trans, true);
        });
      }
    }

    render(W, H, state, catalog) {
      if (!this.ready) return false;
      const gl = this.gl;
      const park = state.parks[state.activeParkId];
      const theme = catalog.PARKS[park.parkId];
      const cam = park.camera;
      const elapsed = state.elapsedSec;
      const goldenHour = !!state.goldenHour;

      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const batch = this.opaque;
      const trans = this.translucent;
      batch.reset();
      trans.reset();

      // 0. Park-Specific 3D Surrounding World (Lake + Sailboats / Suburban Cottages / Downtown Skyscrapers)
      this.addParkSurroundingWorld(batch, trans, park.parkId, goldenHour, elapsed);

      const paddockLookup = new Map();
      for (const pad of park.paddocks || []) {
        for (const tk of pad.tiles) paddockLookup.set(tk, pad.rule);
      }

      // 1. Sculpted 3D Park Earth Foundation & Textured Grass / Walkway Tiles
      const isRoof = park.parkId === 'DOWNTOWN_ROOFTOP';
      const pathMats = [MAT.DIRT, MAT.GRAVEL, MAT.BRICK, MAT.COBBLE, MAT.MARBLE];
      const pathTints = ['#c7a372', '#d7dde5', '#c85e47', '#a6aeb8', '#faf5ea'];

      for (const plot of park.ownedPlots) {
        const x0 = plot.px * 12, y0 = plot.py * 12;
        batch.addBox(x0 + 6, y0 + 6, -1.35, 12, 12, 1.33, isRoof ? '#475569' : '#6b4f35', {
          topColor: isRoof ? '#64748b' : '#533c27',
          mat: isRoof ? MAT.STONE : MAT.DIRT
        });
        batch.addBox(x0 + 6, y0 + 6, -1.85, 11.4, 11.4, 0.50, isRoof ? '#334155' : '#4a3525', { mat: MAT.STONE });

        for (let tx = x0; tx < x0 + 12; tx++) {
          for (let ty = y0; ty < y0 + 12; ty++) {
            const tk = `${tx},${ty}`;
            const pathTier = park.pathTiles[tk];
            const padRule = paddockLookup.get(tk);
            const mowedBand = isRoof ? ((tx + ty) % 2 === 0) : (Math.floor(tx / 2) % 2 === 0);
            let topCol = mowedBand ? (theme.grassLight || '#6db95b') : (theme.grassDark || '#63ae52');
            let tileMat = ((tx * 7 + ty * 13) % 3 === 0) ? MAT.GRASS_B : MAT.GRASS_A;
            let z = 0.03;
            if (pathTier) {
              tileMat = pathMats[(pathTier - 1) % pathMats.length];
              topCol = pathTints[(pathTier - 1) % pathTints.length];
              z = 0.055;
            } else if (padRule) {
              topCol = padRule === 'SMALL_ONLY' ? '#6eb883' : padRule === 'LARGE_ONLY' ? '#81ad68' : '#5fa876';
            }
            const tRgb = hexToRgb(topCol);
            batch.pushQuad([tx, ty, z], [tx + 1, ty, z], [tx + 1, ty + 1, z], [tx, ty + 1, z], tRgb, 1, tileMat);
          }
        }
      }

      // 2. Adjacent Locked Expansion Plots & Lifelike Swaying 3D Perimeter Trees & Flowering Shrubs
      const showExpand = state.activeTab === 'land' && state.dockExpanded && !state.isPhotoMode;
      for (let px = 0; px < 3; px++) {
        for (let py = 0; py < 3; py++) {
          if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
          const adj = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
          const x0 = px * 12, y0 = py * 12;
          const colHex = showExpand && adj ? '#f4b942' : adj ? '#1a3829' : '#10241b';
          const alpha = showExpand && adj ? 0.36 : adj ? 0.45 : 0.22;
          trans.pushQuad([x0, y0, -0.04], [x0 + 12, y0, -0.04], [x0 + 12, y0 + 12, -0.04], [x0, y0 + 12, -0.04], hexToRgb(colHex), alpha, MAT.PLAIN);

          if (adj && !isRoof) {
            const sway = Math.sin(elapsed * 1.3 + px * 1.7 + py * 2.3);
            const isPine = park.parkId === 'LAKESIDE_RETREAT';
            const treeCol = isPine ? '#1a6f46' : '#2f8046';
            const altCol = isPine ? '#238252' : '#47964a';
            batch.addTree(x0 + 2.4, y0 + 2.6, 1.08, treeCol, sway, trans, !isPine);
            batch.addTree(x0 + 9.4, y0 + 3.2, 0.92, altCol, -sway, trans, !isPine);
            batch.addTree(x0 + 5.8, y0 + 8.8, 1.15, treeCol, sway * 0.6, trans, !isPine);
            batch.addShrub(x0 + 3.8, y0 + 3.4, 0.95, '#fde047', trans);
            batch.addShrub(x0 + 7.6, y0 + 7.9, 0.85, '#f9a8d4', trans);
          }
        }
      }

      // 3. Dressed Stone Park Entrance Archway with Glowing Lanterns
      const ent = park.entranceTile;
      trans.addCastShadow(ent.x + 0.55, ent.y + 0.68, 0.62, 0.34, 0.25);
      batch.addBox(ent.x + 0.5, ent.y + 0.64, 0.03, 0.84, 0.62, 0.04, '#9e8c76', { mat: MAT.STONE });
      batch.addBox(ent.x + 0.16, ent.y + 0.68, 0.04, 0.26, 0.28, 1.24, '#d6c7b2', { topColor: '#ede4d5', mat: MAT.STONE });
      batch.addBox(ent.x + 0.84, ent.y + 0.68, 0.04, 0.26, 0.28, 1.24, '#d6c7b2', { topColor: '#ede4d5', mat: MAT.STONE });
      batch.addBox(ent.x + 0.50, ent.y + 0.68, 1.26, 1.02, 0.34, 0.32, '#1d4c33', { topColor: '#24573b', mat: MAT.WOOD });
      batch.addBox(ent.x + 0.50, ent.y + 0.68, 1.58, 0.94, 0.30, 0.09, '#f4b942', { topColor: '#fef08a' });
      // Warm entrance lanterns
      for (const lx of [ent.x + 0.16, ent.x + 0.84]) {
        batch.addBox(lx, ent.y + 0.68, 1.30, 0.11, 0.11, 0.14, '#fef08a', { topColor: '#ffffff' });
      }

      // 4. Realistic Tier 1–5 Fences & Translucent Smart Glass Walls
      const fenceCols = ['#94a3b8', '#f5efe6', '#8d5524', '#334155', '#38bdf8'];
      for (const seg of Object.values(park.fences || {})) {
        const col = fenceCols[(seg.tier - 1) % fenceCols.length];
        const h = 0.54 + (seg.tier - 1) * 0.06;
        const isGlass = seg.tier === 5;
        const postCol = isGlass ? '#94a3b8' : col;
        const mat = seg.tier === 2 || seg.tier === 3 ? MAT.WOOD : MAT.PLAIN;
        if (seg.horizontal) {
          batch.addBox(seg.x, seg.y, 0, 0.10, 0.10, h, postCol, { mat });
          batch.addBox(seg.x + 1, seg.y, 0, 0.10, 0.10, h, postCol, { mat });
          if (seg.isGate) {
            batch.addBox(seg.x + 0.5, seg.y, h * 0.88, 0.96, 0.09, 0.10, '#f4b942', { topColor: '#fde68a' });
          } else if (isGlass) {
            trans.addBox(seg.x + 0.5, seg.y, 0.06, 0.92, 0.05, h - 0.10, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.54 });
            batch.addBox(seg.x + 0.5, seg.y, h - 0.05, 0.96, 0.07, 0.05, '#67e8f9', { topColor: '#e0f2fe' });
          } else {
            batch.addBox(seg.x + 0.5, seg.y, h * 0.26, 0.94, 0.06, 0.075, col, { mat });
            batch.addBox(seg.x + 0.5, seg.y, h * 0.72, 0.94, 0.06, 0.075, col, { mat });
            if (seg.tier === 2) {
              for (let pk = 0.2; pk <= 0.82; pk += 0.2) {
                batch.addBox(seg.x + pk, seg.y, 0.04, 0.07, 0.05, h * 0.92, '#fbf7ee', { mat: MAT.WOOD });
              }
            }
          }
        } else {
          batch.addBox(seg.x, seg.y, 0, 0.10, 0.10, h, postCol, { mat });
          batch.addBox(seg.x, seg.y + 1, 0, 0.10, 0.10, h, postCol, { mat });
          if (seg.isGate) {
            batch.addBox(seg.x, seg.y + 0.5, h * 0.88, 0.09, 0.96, 0.10, '#f4b942', { topColor: '#fde68a' });
          } else if (isGlass) {
            trans.addBox(seg.x, seg.y + 0.5, 0.06, 0.05, 0.92, h - 0.10, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.54 });
            batch.addBox(seg.x, seg.y + 0.5, h - 0.05, 0.07, 0.96, 0.05, '#67e8f9', { topColor: '#e0f2fe' });
          } else {
            batch.addBox(seg.x, seg.y + 0.5, h * 0.26, 0.06, 0.94, 0.075, col, { mat });
            batch.addBox(seg.x, seg.y + 0.5, h * 0.72, 0.06, 0.94, 0.075, col, { mat });
            if (seg.tier === 2) {
              for (let pk = 0.2; pk <= 0.82; pk += 0.2) {
                batch.addBox(seg.x, seg.y + pk, 0.04, 0.05, 0.07, h * 0.92, '#fbf7ee', { mat: MAT.WOOD });
              }
            }
          }
        }
      }

      // 5. Group Active Riding Dogs by Structure
      const structIds = new Set(park.structures.map((s) => s.id));
      const ridersByStruct = new Map();
      for (const v of park.visitors) {
        if (v.activity === 'PLAYING' && v.activeRideStructureId && structIds.has(v.activeRideStructureId)) {
          if (!ridersByStruct.has(v.activeRideStructureId)) ridersByStruct.set(v.activeRideStructureId, []);
          ridersByStruct.get(v.activeRideStructureId).push(v);
        }
      }

      // 6. All Realistic Architectural 3D Structures (with Visible Riding 3D Dogs!)
      for (const s of park.structures) {
        const def = catalog.STRUCTURES[s.type];
        if (!def) continue;
        const moving = state.tool.kind === 'relocate' && state.tool.structureId === s.id;
        this.addStructure3D(moving ? trans : batch, trans, s, def, elapsed, ridersByStruct.get(s.id) || [], moving ? 0.65 : 1);
      }

      // 7. 3D Litter Items
      for (const l of park.litter || []) {
        batch.addCylinder(l.fx, l.fy, 0.035, 0.11, 0.05, 0.12, 6, '#6b4423', '#78350f');
      }

      // 8. Lifelike Articulated 3D Visitors (Diverse 8-Tone Owners + Lifelike 3D Dogs)
      for (const v of park.visitors) {
        const isRiding = v.activity === 'PLAYING' && v.activeRideStructureId && structIds.has(v.activeRideStructureId);
        const h = hashStr(v.id);
        const skinIdx = typeof v.skinToneIndex === 'number' ? v.skinToneIndex : (h % SKIN_TONES.length);
        const hairStyleIdx = typeof v.hairStyleIndex === 'number' ? v.hairStyleIndex : (Math.floor(h / 11) % 5);
        const hairColorIdx = hashStr(v.ownerName) % HAIR_COLORS.length;
        const shirtHex = SHIRT_COLORS[(v.shirtIdx || 0) % SHIRT_COLORS.length];
        const pantsHex = PANTS_COLORS[h % PANTS_COLORS.length];
        const ownerYaw = Math.atan2(v.fy - v.ownerFy, v.fx - v.ownerFx);

        batch.addPerson(
          v.ownerFx, v.ownerFy, ownerYaw,
          shirtHex, pantsHex, skinIdx, hairColorIdx, hairStyleIdx,
          v.animPhase || 0, elapsed, isRiding, null, trans
        );

        if (!isRiding) {
          const coat = DOG_COATS[(v.coatIdx || 0) % DOG_COATS.length];
          const accent = DOG_ACCENTS[(v.coatIdx || 0) % DOG_ACCENTS.length];
          const dogScale = v.dogSize === 'SMALL' ? 0.84 : 1.16;
          const wp = v.path && v.path.length > 0 ? v.path[0] : null;
          const dogYaw = wp ? Math.atan2(wp.y + 0.5 - v.fy, wp.x + 0.5 - v.fx) : ownerYaw;
          const leapZ = v.activity === 'PLAYING' ? Math.abs(Math.sin((v.animPhase || 0) * 1.4)) * 0.22 : 0;
          const moving = v.activity !== 'DRINKING' && v.activity !== 'RESTING' && !!wp;
          batch.addDog(v.fx, v.fy, leapZ, dogYaw, coat, accent, dogScale, v.animPhase || 0, elapsed, moving, false, !!v.perkedEars, trans, v.dogBreed || '');
        }
      }

      // 9. Diverse Articulated 3D Staff
      for (const st of park.staff) {
        const roleDef = (catalog.STAFF_ROLES || {})[st.role];
        const h = hashStr(st.id);
        const skinIdx = typeof st.skinToneIndex === 'number' ? st.skinToneIndex : (h % SKIN_TONES.length);
        const hairStyleIdx = typeof st.hairStyleIndex === 'number' ? st.hairStyleIndex : (Math.floor(h / 13) % 5);
        const hairColorIdx = hashStr(st.name) % HAIR_COLORS.length;
        const wp = st.path && st.path.length > 0 ? st.path[0] : null;
        const yaw = wp ? Math.atan2(wp.y + 0.5 - st.fy, wp.x + 0.5 - st.fx) : 0.4;
        batch.addPerson(
          st.fx, st.fy, yaw,
          roleDef ? roleDef.color : '#22c55e', '#1e293b',
          skinIdx, hairColorIdx, hairStyleIdx,
          st.animPhase || 0, elapsed, false, st.role, trans
        );
      }

      // Upload and draw textured WebGL batches
      gl.useProgram(this.prog);
      const vpMat = IsoMath.getGLViewProjMatrix(cam, W, H);
      gl.uniformMatrix4fv(this.uViewProj, false, vpMat);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.uniform1i(this.uAtlas, 0);

      if (goldenHour) {
        const sl = Math.hypot(-0.74, -0.42, 0.52);
        gl.uniform3f(this.uSunDir, -0.74 / sl, -0.42 / sl, 0.52 / sl);
        gl.uniform3f(this.uWarmTint, 1.10, 0.98, 0.80);
      } else {
        const sl = Math.hypot(-0.48, -0.36, 0.80);
        gl.uniform3f(this.uSunDir, -0.48 / sl, -0.36 / sl, 0.80 / sl);
        gl.uniform3f(this.uWarmTint, 1.02, 1.01, 0.99);
      }

      const stride = FLOATS_PER_VERT * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.enableVertexAttribArray(this.locPos);
      gl.enableVertexAttribArray(this.locNorm);
      gl.enableVertexAttribArray(this.locUv);
      gl.enableVertexAttribArray(this.locCol);

      const bindAttribs = () => {
        gl.vertexAttribPointer(this.locPos, 3, gl.FLOAT, false, stride, 0);
        gl.vertexAttribPointer(this.locNorm, 3, gl.FLOAT, false, stride, 12);
        gl.vertexAttribPointer(this.locUv, 2, gl.FLOAT, false, stride, 24);
        gl.vertexAttribPointer(this.locCol, 4, gl.FLOAT, false, stride, 32);
      };

      // Pass 1: Opaque textured 3D geometry with depth write ON
      if (batch.vertCount > 0) {
        gl.depthMask(true);
        gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, batch.vertCount);
      }

      // Pass 2: Translucent cast shadows, Smart Glass walls, water jets, bubbles & steam with depth write OFF
      if (trans.vertCount > 0) {
        gl.depthMask(false);
        gl.bufferData(gl.ARRAY_BUFFER, trans.data.subarray(0, trans.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, trans.vertCount);
        gl.depthMask(true);
      }

      return true;
    }
  }

  B.SKIN_TONES = SKIN_TONES;
  B.HAIR_COLORS = HAIR_COLORS;
  B.ParkWebGLRenderer = ParkWebGLRenderer;
})();
