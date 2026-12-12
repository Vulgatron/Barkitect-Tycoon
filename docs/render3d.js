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

  const TEX_BASE = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src)
    ? new URL('./textures/', document.currentScript.src).href
    : './textures/';

  // 4x4 High-Resolution Material Atlas indices (each cell = 512x512 in a 2048x2048 WebGL texture)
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
    const pad = 0.004;
    const u0 = col * 0.25 + pad;
    const v0 = row * 0.25 + pad;
    const u1 = (col + 1) * 0.25 - pad;
    const v1 = (row + 1) * 0.25 - pad;
    return [u0, v0, u1, v1];
  }

  function createMaterialAtlasCanvas(atlasSize = 2048) {
    const size = atlasSize;
    const cell = size / 4;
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
      g.scale(cell / 256, cell / 256);
      drawFn(g, 256);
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

    // 1: GRASS_A (seamless natural sunlit lawn with fine directional grass blades & subtle organic moss mottling — zero tile borders!)
    fillCell(MAT.GRASS_A, (ctx, S) => {
      ctx.fillStyle = '#eff7e6';
      ctx.fillRect(0, 0, S, S);
      const r = rng(101);
      // Soft organic sunlight & shade dappling (wrapped smoothly across cell edges)
      for (let i = 0; i < 360; i++) {
        const x = r() * S, y = r() * S, rad = 6 + r() * 18;
        ctx.fillStyle = r() > 0.48 ? 'rgba(255,254,232,0.13)' : 'rgba(34,88,36,0.075)';
        for (const ox of [-S, 0, S]) {
          for (const oy of [-S, 0, S]) {
            if (x + ox + rad >= 0 && x + ox - rad <= S && y + oy + rad >= 0 && y + oy - rad <= S) {
              ctx.beginPath();
              ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      // Fine dense real-life grass blades
      for (let i = 0; i < 420; i++) {
        const x = r() * S, y = r() * S;
        const lean = (r() - 0.5) * 6;
        const h = 5 + r() * 9;
        ctx.strokeStyle = r() > 0.42 ? 'rgba(32,90,34,0.20)' : 'rgba(182,226,120,0.22)';
        ctx.lineWidth = 1.15 + r() * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + lean, y - h);
        ctx.stroke();
      }
    });

    // 2: GRASS_B (lush seamless meadow grass with rich fine blades, clover clusters & scattered tiny white/yellow blossoms)
    fillCell(MAT.GRASS_B, (ctx, S) => {
      ctx.fillStyle = '#eaf4df';
      ctx.fillRect(0, 0, S, S);
      const r = rng(202);
      for (let i = 0; i < 340; i++) {
        const x = r() * S, y = r() * S, rad = 7 + r() * 17;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,236,0.11)' : 'rgba(28,82,32,0.08)';
        for (const ox of [-S, 0, S]) {
          for (const oy of [-S, 0, S]) {
            if (x + ox + rad >= 0 && x + ox - rad <= S && y + oy + rad >= 0 && y + oy - rad <= S) {
              ctx.beginPath();
              ctx.arc(x + ox, y + oy, rad, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      for (let i = 0; i < 460; i++) {
        const x = r() * S, y = r() * S;
        const lean = (r() - 0.5) * 6.5;
        const h = 5 + r() * 10;
        ctx.strokeStyle = r() > 0.38 ? 'rgba(28,82,30,0.22)' : 'rgba(176,222,112,0.20)';
        ctx.lineWidth = 1.1 + r() * 0.85;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + lean, y - h);
        ctx.stroke();
      }
      // Subtle scattered clover & daisy blossoms
      for (let i = 0; i < 7; i++) {
        const x = 18 + r() * (S - 36), y = 18 + r() * (S - 36);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.82)' : 'rgba(254,240,138,0.82)';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(245,158,11,0.88)';
        ctx.beginPath();
        ctx.arc(x, y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 3: DIRT TRAIL (compacted earth + warm pebbles + natural bark mulch flecks)
    fillCell(MAT.DIRT, (ctx, S) => {
      ctx.fillStyle = '#f2e8da';
      ctx.fillRect(0, 0, S, S);
      const r = rng(303);
      for (let i = 0; i < 520; i++) {
        const x = r() * S, y = r() * S, rad = 1.4 + r() * 4.8;
        ctx.fillStyle = r() > 0.48 ? 'rgba(115,76,40,0.22)' : 'rgba(255,246,228,0.28)';
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle woodchip/bark flecks for natural park trails
      for (let i = 0; i < 85; i++) {
        const x = r() * S, y = r() * S, ang = r() * Math.PI;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = r() > 0.5 ? 'rgba(98,62,30,0.26)' : 'rgba(168,124,78,0.24)';
        ctx.fillRect(-4, -1.3, 8, 2.6);
        ctx.restore();
      }
      ctx.strokeStyle = 'rgba(105,72,38,0.20)';
      ctx.lineWidth = 3;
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

    // 7: MARBLE PLAZA (warm cream stone slab + inlaid gold-trimmed border — Tier 5)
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

    // 8: WATER (layered turquoise depth + crisp sunlit caustic web & ripple glints)
    fillCell(MAT.WATER, (ctx, S) => {
      const grad = ctx.createLinearGradient(0, 0, S, S);
      grad.addColorStop(0, '#c8f0ff');
      grad.addColorStop(0.5, '#dff6ff');
      grad.addColorStop(1, '#bce8fb');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, S, S);
      const r = rng(808);
      // Soft underwater caustic light pools
      for (let i = 0; i < 28; i++) {
        const x = r() * S, y = r() * S, rad = 16 + r() * 32;
        ctx.strokeStyle = 'rgba(255,255,255,0.44)';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * 0.56, r() * 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(14,116,144,0.12)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.ellipse(x + 3, y + 3, rad * 0.85, rad * 0.48, r() * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Crisp sunlit wave specular ribbons
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      for (let i = 0; i < 10; i++) {
        const rx = r() * (S - 50), ry = r() * (S - 12);
        ctx.fillRect(rx, ry, 28 + r() * 54, 4 + r() * 5);
      }
    });

    // 9: WOOD (weathered natural cedar planks with fine grain fibers, plank bevel highlights & subtle knots)
    fillCell(MAT.WOOD, (ctx, S) => {
      ctx.fillStyle = '#f5e7d5';
      ctx.fillRect(0, 0, S, S);
      const planks = 6;
      const ph = S / planks;
      const r = rng(909);
      for (let i = 0; i < planks; i++) {
        const shade = 220 + Math.floor(r() * 32);
        ctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.94)},${Math.round(shade * 0.85)})`;
        ctx.fillRect(0, i * ph + 2, S, ph - 3);
        // Subtle top plank bevel sunlight catch
        ctx.fillStyle = 'rgba(255,250,240,0.22)';
        ctx.fillRect(0, i * ph + 2.5, S, 3);
        ctx.strokeStyle = 'rgba(92,52,20,0.19)';
        ctx.lineWidth = 1.35;
        for (let k = 0; k < 6; k++) {
          const gy = i * ph + 5 + k * (ph / 6.1);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(S * 0.33, gy + (r() - 0.5) * 5, S * 0.66, gy + (r() - 0.5) * 5, S, gy);
          ctx.stroke();
        }
        if (i % 2 === 1) {
          ctx.strokeStyle = 'rgba(82,45,16,0.30)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(45 + r() * (S - 90), i * ph + ph * 0.5, 9, 4.5, 0.1, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(65,36,12,0.34)';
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
  function loadPhotorealisticTextures(atlasCanvas, onUpdated) {
    if (typeof Image === 'undefined' || !atlasCanvas) return;
    const g = atlasCanvas.getContext('2d');
    const cell = atlasCanvas.width / 4;

    const blitToCell = (idx, img, tintCss = null, alpha = 1) => {
      const ox = (idx % 4) * cell;
      const oy = Math.floor(idx / 4) * cell;
      g.save();
      g.beginPath();
      g.rect(ox, oy, cell, cell);
      g.clip();
      // Neutralize-lift slightly toward white so vertex shading/tinting keeps rich natural photographic color
      g.fillStyle = '#ffffff';
      g.fillRect(ox, oy, cell, cell);
      g.globalAlpha = alpha;
      g.drawImage(img, ox, oy, cell, cell);
      g.globalAlpha = 1;
      if (tintCss) {
        g.fillStyle = tintCss;
        g.fillRect(ox, oy, cell, cell);
      }
      g.restore();
    };

    const mapping = [
      {
        file: 'tex_park_grass.jpg',
        apply: (img) => {
          blitToCell(MAT.GRASS_A, img, 'rgba(255,255,255,0.08)', 0.98);
          blitToCell(MAT.GRASS_B, img, 'rgba(232,248,220,0.06)', 0.98);
        }
      },
      {
        file: 'tex_park_brick.jpg',
        apply: (img) => {
          blitToCell(MAT.BRICK, img, 'rgba(255,255,255,0.09)', 0.98);
        }
      },
      {
        file: 'tex_park_wood.jpg',
        apply: (img) => {
          blitToCell(MAT.WOOD, img, 'rgba(255,255,255,0.10)', 0.97);
          blitToCell(MAT.ROOF, img, 'rgba(255,255,255,0.08)', 0.95);
        }
      },
      {
        file: 'tex_park_water.jpg',
        apply: (img) => {
          blitToCell(MAT.WATER, img, 'rgba(255,255,255,0.08)', 0.98);
        }
      },
      {
        file: 'tex_park_stone.jpg',
        apply: (img) => {
          blitToCell(MAT.STONE, img, 'rgba(255,255,255,0.10)', 0.97);
          blitToCell(MAT.COBBLE, img, 'rgba(225,234,244,0.08)', 0.98);
          blitToCell(MAT.GRAVEL, img, 'rgba(238,242,248,0.16)', 0.93);
          blitToCell(MAT.DIRT, img, 'rgba(176,122,68,0.20)', 0.92);
        }
      }
    ];

    for (const entry of mapping) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          entry.apply(img);
          if (onUpdated) onUpdated();
        } catch (_) {}
      };
      img.src = TEX_BASE + entry.file;
    }
  }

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

    pushSmoothTri(p0, p1, p2, n0, n1, n2, uv0, uv1, uv2, rgb, alpha = 1) {
      this.ensure(3);
      const d = this.data;
      let o = this.vertCount * FLOATS_PER_VERT;
      const r = rgb[0], g = rgb[1], b = rgb[2];
      const pts = [p0, p1, p2];
      const nrm = [n0, n1, n2];
      const uvs = [uv0, uv1, uv2];
      for (let i = 0; i < 3; i++) {
        d[o++] = pts[i][0]; d[o++] = pts[i][1]; d[o++] = pts[i][2];
        d[o++] = nrm[i][0]; d[o++] = nrm[i][1]; d[o++] = nrm[i][2];
        d[o++] = uvs[i][0]; d[o++] = uvs[i][1];
        d[o++] = r;         d[o++] = g;         d[o++] = b;         d[o++] = alpha;
      }
      this.vertCount += 3;
    }

    pushSmoothQuad(p0, p1, p2, p3, n0, n1, n2, n3, rgb, alpha = 1, matIdx = MAT.PLAIN) {
      const [u0, v0, u1, v1] = matUV(matIdx);
      this.pushSmoothTri(p0, p1, p2, n0, n1, n2, [u0, v0], [u1, v0], [u1, v1], rgb, alpha);
      this.pushSmoothTri(p0, p2, p3, n0, n2, n3, [u0, v0], [u1, v1], [u0, v1], rgb, alpha);
    }

    pushSmoothQuadUV(p0, p1, p2, p3, n0, n1, n2, n3, uv0, uv1, uv2, uv3, rgb, alpha = 1) {
      this.pushSmoothTri(p0, p1, p2, n0, n1, n2, uv0, uv1, uv2, rgb, alpha);
      this.pushSmoothTri(p0, p2, p3, n0, n2, n3, uv0, uv2, uv3, rgb, alpha);
    }

    pushQuadSubUV(p0, p1, p2, p3, rgb, alpha = 1, matIdx = MAT.PLAIN, su0 = 0, sv0 = 0, su1 = 1, sv1 = 1) {
      const [u0, v0, u1, v1] = matUV(matIdx);
      const du = u1 - u0, dv = v1 - v0;
      const a0 = u0 + du * su0, b0 = v0 + dv * sv0;
      const a1 = u0 + du * su1, b1 = v0 + dv * sv1;
      this.pushTriUV(p0, p1, p2, [a0, b0], [a1, b0], [a1, b1], rgb, alpha);
      this.pushTriUV(p0, p2, p3, [a0, b0], [a1, b1], [a0, b1], rgb, alpha);
    }

    pushQuad(p0, p1, p2, p3, rgb, alpha = 1, matIdx = MAT.PLAIN) {
      const [u0, v0, u1, v1] = matUV(matIdx);
      this.pushTriUV(p0, p1, p2, [u0, v0], [u1, v0], [u1, v1], rgb, alpha);
      this.pushTriUV(p0, p2, p3, [u0, v0], [u1, v1], [u0, v1], rgb, alpha);
    }

    addCastShadow(cx, cy, rx, ry, alpha = 0.34, z = 0.062) {
      // Soft feathered ground contact + directional afternoon shadow (visible cleanly over BOTH grass & paved paths!)
      const sx = cx + 0.11;
      const sy = cy + 0.09;
      const segs = 14;
      const [u0, v0] = matUV(MAT.PLAIN);
      const uv = [u0 + 0.02, v0 + 0.02];
      const rgb = [0.03, 0.07, 0.05];
      const nUp = [0, 0, 1];
      const center = [sx, sy, z];
      this.ensure(segs * 3);
      const d = this.data;
      let o = this.vertCount * FLOATS_PER_VERT;
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const p0 = [sx + Math.cos(a0) * rx * 1.18, sy + Math.sin(a0) * ry * 1.18, z];
        const p1 = [sx + Math.cos(a1) * rx * 1.18, sy + Math.sin(a1) * ry * 1.18, z];
        // Center vertex opaque shadow, outer ring fades smoothly to 0 alpha!
        d[o++] = center[0]; d[o++] = center[1]; d[o++] = center[2];
        d[o++] = nUp[0]; d[o++] = nUp[1]; d[o++] = nUp[2];
        d[o++] = uv[0]; d[o++] = uv[1];
        d[o++] = rgb[0]; d[o++] = rgb[1]; d[o++] = rgb[2]; d[o++] = alpha;

        d[o++] = p0[0]; d[o++] = p0[1]; d[o++] = p0[2];
        d[o++] = nUp[0]; d[o++] = nUp[1]; d[o++] = nUp[2];
        d[o++] = uv[0]; d[o++] = uv[1];
        d[o++] = rgb[0]; d[o++] = rgb[1]; d[o++] = rgb[2]; d[o++] = 0.0;

        d[o++] = p1[0]; d[o++] = p1[1]; d[o++] = p1[2];
        d[o++] = nUp[0]; d[o++] = nUp[1]; d[o++] = nUp[2];
        d[o++] = uv[0]; d[o++] = uv[1];
        d[o++] = rgb[0]; d[o++] = rgb[1]; d[o++] = rgb[2]; d[o++] = 0.0;
      }
      this.vertCount += segs * 3;
    }

    /**
     * Smooth-normal UV Ellipsoid / Sphere for lifelike organic anatomy, heads, dog bodies, fur puffs & rounded canopies.
     */
    addEllipsoid(cx, cy, cz, rx, ry, rz, latSegs, lonSegs, colorHex, opts = {}) {
      const yaw = opts.yaw || 0;
      const tilt = opts.tilt || 0;
      const alpha = opts.alpha ?? 1;
      const mat = opts.mat ?? MAT.PLAIN;
      const baseRgb = hexToRgb(colorHex);
      const topRgb = opts.topColor ? hexToRgb(opts.topColor) : baseRgb;
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const [u0, v0, u1, v1] = matUV(mat);
      const uMid = (u0 + u1) * 0.5, vMid = (v0 + v1) * 0.5;

      const xformPos = (lx, ly, lz) => {
        const tx = lx * ct - lz * st;
        const tz = lx * st + lz * ct;
        return [cx + tx * cyw - ly * syw, cy + tx * syw + ly * cyw, cz + tz];
      };
      const xformNorm = (nx, ny, nz) => {
        const tx = nx * ct - nz * st;
        const tz = nx * st + nz * ct;
        const wx = tx * cyw - ny * syw;
        const wy = tx * syw + ny * cyw;
        const len = Math.hypot(wx, wy, tz) || 1;
        return [wx / len, wy / len, tz / len];
      };

      const invRx = 1 / Math.max(0.001, rx);
      const invRy = 1 / Math.max(0.001, ry);
      const invRz = 1 / Math.max(0.001, rz);

      const ringPts = [];
      const ringNrm = [];
      for (let lat = 0; lat <= latSegs; lat++) {
        const theta = -Math.PI * 0.5 + (lat / latSegs) * Math.PI;
        const cTh = Math.cos(theta), sTh = Math.sin(theta);
        const pts = [];
        const nrm = [];
        for (let lon = 0; lon <= lonSegs; lon++) {
          const phi = (lon / lonSegs) * Math.PI * 2;
          const cPh = Math.cos(phi), sPh = Math.sin(phi);
          const lx = rx * cTh * cPh;
          const ly = ry * cTh * sPh;
          const lz = rz * sTh;
          pts.push(xformPos(lx, ly, lz));
          nrm.push(xformNorm(cTh * cPh * invRx, cTh * sPh * invRy, sTh * invRz));
        }
        ringPts.push(pts);
        ringNrm.push(nrm);
      }

      const uvC = [uMid, vMid];
      for (let lat = 0; lat < latSegs; lat++) {
        const tBlend = (lat + 0.5) / latSegs;
        const rgb = opts.topColor
          ? [
              baseRgb[0] + (topRgb[0] - baseRgb[0]) * tBlend,
              baseRgb[1] + (topRgb[1] - baseRgb[1]) * tBlend,
              baseRgb[2] + (topRgb[2] - baseRgb[2]) * tBlend
            ]
          : baseRgb;
        for (let lon = 0; lon < lonSegs; lon++) {
          const p00 = ringPts[lat][lon],     p10 = ringPts[lat][lon + 1];
          const p01 = ringPts[lat + 1][lon], p11 = ringPts[lat + 1][lon + 1];
          const n00 = ringNrm[lat][lon],     n10 = ringNrm[lat][lon + 1];
          const n01 = ringNrm[lat + 1][lon], n11 = ringNrm[lat + 1][lon + 1];
          if (lat > 0) {
            this.pushSmoothTri(p00, p10, p11, n00, n10, n11, uvC, uvC, uvC, rgb, alpha);
          }
          if (lat < latSegs - 1) {
            this.pushSmoothTri(p00, p11, p01, n00, n11, n01, uvC, uvC, uvC, rgb, alpha);
          }
        }
      }
    }

    /**
     * Smooth tapered 3D Capsule / Limb connecting arbitrary 3D points (x0,y0,z0) -> (x1,y1,z1)
     * with smooth radial normals and rounded hemispherical caps.
     */
    addCapsule(x0, y0, z0, x1, y1, z1, r0, r1, sides, colorHex, opts = {}) {
      const alpha = opts.alpha ?? 1;
      const mat = opts.mat ?? MAT.PLAIN;
      const capEnds = opts.capEnds !== false;
      const rgb = hexToRgb(colorHex);
      const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
      const len = Math.hypot(dx, dy, dz);
      if (len < 0.0005) return;
      const ax = dx / len, ay = dy / len, az = dz / len;

      // Build orthonormal basis (u, v, axis)
      let ux, uy, uz;
      if (Math.abs(az) < 0.92) {
        ux = -ay; uy = ax; uz = 0;
      } else {
        ux = 1; uy = 0; uz = 0;
      }
      const uLen = Math.hypot(ux, uy, uz) || 1;
      ux /= uLen; uy /= uLen; uz /= uLen;
      const vx = ay * uz - az * uy;
      const vy = az * ux - ax * uz;
      const vz = ax * uy - ay * ux;

      const [u0, v0, u1, v1] = matUV(mat);
      const uvC = [(u0 + u1) * 0.5, (v0 + v1) * 0.5];
      const ring0 = [], ring1 = [], norms = [];
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const nx = ux * ca + vx * sa;
        const ny = uy * ca + vy * sa;
        const nz = uz * ca + vz * sa;
        norms.push([nx, ny, nz]);
        ring0.push([x0 + nx * r0, y0 + ny * r0, z0 + nz * r0]);
        ring1.push([x1 + nx * r1, y1 + ny * r1, z1 + nz * r1]);
      }

      for (let i = 0; i < sides; i++) {
        this.pushSmoothQuad(ring0[i], ring0[i + 1], ring1[i + 1], ring1[i], norms[i], norms[i + 1], norms[i + 1], norms[i], rgb, alpha, mat);
      }

      if (capEnds) {
        const tip0 = [x0 - ax * r0 * 0.72, y0 - ay * r0 * 0.72, z0 - az * r0 * 0.72];
        const tip1 = [x1 + ax * r1 * 0.72, y1 + ay * r1 * 0.72, z1 + az * r1 * 0.72];
        const nTip0 = [-ax, -ay, -az];
        const nTip1 = [ax, ay, az];
        for (let i = 0; i < sides; i++) {
          this.pushSmoothTri(tip0, ring0[i + 1], ring0[i], nTip0, norms[i + 1], norms[i], uvC, uvC, uvC, rgb, alpha);
          this.pushSmoothTri(tip1, ring1[i], ring1[i + 1], nTip1, norms[i], norms[i + 1], uvC, uvC, uvC, rgb, alpha);
        }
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
      const nUp = [0, 0, 1];

      for (let i = 0; i < sides; i++) {
        const a0 = yaw + (i / sides) * Math.PI * 2;
        const a1 = yaw + ((i + 1) / sides) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const b0 = [cx + c0 * rBot, cy + s0 * rBot, zBase];
        const b1 = [cx + c1 * rBot, cy + s1 * rBot, zBase];
        const t0 = [cx + c0 * rTop, cy + s0 * rTop, zBase + height];
        const t1 = [cx + c1 * rTop, cy + s1 * rTop, zBase + height];
        const n0 = [c0, s0, 0.12];
        const n1 = [c1, s1, 0.12];
        this.pushSmoothQuad(b0, b1, t1, t0, n0, n1, n1, n0, sRgb, alpha, mat);
        if (rTop > 0.002) {
          this.pushSmoothTri(topC, t0, t1, nUp, nUp, nUp, [uMid, vMid], [u0, v0], [u1, v0], tRgb, alpha);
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

    /**
     * Smooth 3D Torus / Ring for inner-tube water rafts, sculpted stone fountain rims,
     * padded carousel bolsters, and rounded park architecture.
     */
    addTorus(cx, cy, cz, majorR, minorR, majorSegs, minorSegs, colorHex, opts = {}) {
      const alpha = opts.alpha ?? 1;
      const mat = opts.mat ?? MAT.PLAIN;
      const rgb = hexToRgb(colorHex);
      const topRgb = opts.topColor ? hexToRgb(opts.topColor) : rgb;
      const [u0, v0, u1, v1] = matUV(mat);
      const rings = [];
      const norms = [];
      for (let i = 0; i <= majorSegs; i++) {
        const u = (i / majorSegs) * Math.PI * 2;
        const cu = Math.cos(u), su = Math.sin(u);
        const rPts = [];
        const rNrm = [];
        for (let j = 0; j <= minorSegs; j++) {
          const v = (j / minorSegs) * Math.PI * 2;
          const cv = Math.cos(v), sv = Math.sin(v);
          const rad = majorR + minorR * cv;
          rPts.push([cx + rad * cu, cy + rad * su, cz + minorR * sv]);
          rNrm.push([cv * cu, cv * su, sv]);
        }
        rings.push(rPts);
        norms.push(rNrm);
      }
      for (let i = 0; i < majorSegs; i++) {
        const ua = u0 + (u1 - u0) * (i / majorSegs);
        const ub = u0 + (u1 - u0) * ((i + 1) / majorSegs);
        for (let j = 0; j < minorSegs; j++) {
          const va = v0 + (v1 - v0) * (j / minorSegs);
          const vb = v0 + (v1 - v0) * ((j + 1) / minorSegs);
          const blend = Math.max(0, Math.sin(((j + 0.5) / minorSegs) * Math.PI * 2));
          const col = opts.topColor
            ? [
                rgb[0] + (topRgb[0] - rgb[0]) * blend,
                rgb[1] + (topRgb[1] - rgb[1]) * blend,
                rgb[2] + (topRgb[2] - rgb[2]) * blend
              ]
            : rgb;
          this.pushSmoothQuadUV(
            rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1],
            norms[i][j], norms[i + 1][j], norms[i + 1][j + 1], norms[i][j + 1],
            [ua, va], [ub, va], [ub, vb], [ua, vb],
            col, alpha
          );
        }
      }
    }

    /**
     * Continuous smooth swept 3D tube along any parametric 3D curve (coaster steel rails,
     * arched entrance trusses, curved handrails, overhead spa arches).
     */
    addSweptTube(samplePtFn, steps, radius, radialSegs, colorHex, opts = {}) {
      const alpha = opts.alpha ?? 1;
      const mat = opts.mat ?? MAT.PLAIN;
      const closed = !!opts.closed;
      const rgb = hexToRgb(colorHex);
      const [u0, v0, u1, v1] = matUV(mat);
      const rings = [];
      const norms = [];
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const p = samplePtFn(f);
        const fPrev = closed ? ((f - 0.015 + 1) % 1) : Math.max(0, f - 0.015);
        const fNext = closed ? ((f + 0.015) % 1) : Math.min(1, f + 0.015);
        const pPrev = samplePtFn(fPrev);
        const pNext = samplePtFn(fNext);
        let tx = pNext[0] - pPrev[0];
        let ty = pNext[1] - pPrev[1];
        let tz = pNext[2] - pPrev[2];
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen; ty /= tLen; tz /= tLen;
        // Stable world-up frame perpendicular to tangent
        let ux = -ty, uy = tx, uz = 0;
        const uLen = Math.hypot(ux, uy);
        if (uLen > 0.05) {
          ux /= uLen; uy /= uLen;
        } else {
          ux = 1; uy = 0; uz = 0;
        }
        const vx = ty * uz - tz * uy;
        const vy = tz * ux - tx * uz;
        const vz = tx * uy - ty * ux;
        const rPts = [];
        const rNrm = [];
        for (let k = 0; k <= radialSegs; k++) {
          const a = (k / radialSegs) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const nx = ux * ca + vx * sa;
          const ny = uy * ca + vy * sa;
          const nz = uz * ca + vz * sa;
          rNrm.push([nx, ny, nz]);
          rPts.push([p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius]);
        }
        rings.push(rPts);
        norms.push(rNrm);
      }
      for (let i = 0; i < steps; i++) {
        const ua = u0 + (u1 - u0) * (i / steps);
        const ub = u0 + (u1 - u0) * ((i + 1) / steps);
        for (let k = 0; k < radialSegs; k++) {
          const va = v0 + (v1 - v0) * (k / radialSegs);
          const vb = v0 + (v1 - v0) * ((k + 1) / radialSegs);
          this.pushSmoothQuadUV(
            rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1],
            norms[i][k], norms[i + 1][k], norms[i + 1][k + 1], norms[i][k + 1],
            [ua, va], [ub, va], [ub, vb], [ua, vb],
            rgb, alpha
          );
        }
      }
    }

    addTree(cx, cy, scale, foliageHex, sway, transBatch, deciduous = true) {
      const sw = sway * 0.048 * scale;
      if (deciduous) {
        if (transBatch) transBatch.addCastShadow(cx + 0.16 * scale, cy + 0.12 * scale, 0.74 * scale, 0.62 * scale, 0.28);
        // Tapered organic bark trunk & diverging woody boughs
        this.addCylinder(cx, cy, 0, 0.16 * scale, 0.10 * scale, 0.30 * scale, 8, '#693d1f', '#5c341a', 0, 1, MAT.WOOD);
        this.addCylinder(cx, cy, 0.28 * scale, 0.10 * scale, 0.072 * scale, 0.48 * scale, 8, '#784826', '#6b3e1f', 0, 1, MAT.WOOD);
        this.addCapsule(cx, cy, 0.62 * scale, cx + 0.24 * scale, cy - 0.14 * scale, 0.90 * scale, 0.055 * scale, 0.028 * scale, 6, '#6b3e1f', { mat: MAT.WOOD });
        this.addCapsule(cx, cy, 0.65 * scale, cx - 0.22 * scale, cy + 0.16 * scale, 0.92 * scale, 0.052 * scale, 0.026 * scale, 6, '#6b3e1f', { mat: MAT.WOOD });
        // Lush rounded multi-cloud deciduous oak/maple foliage (smooth organic ellipsoids!)
        this.addEllipsoid(cx - 0.28 * scale + sw * 0.7, cy + 0.18 * scale, 0.94 * scale, 0.38 * scale, 0.34 * scale, 0.28 * scale, 5, 9, '#215c34', { topColor: foliageHex });
        this.addEllipsoid(cx + 0.28 * scale + sw * 0.85, cy - 0.16 * scale, 0.98 * scale, 0.36 * scale, 0.34 * scale, 0.28 * scale, 5, 9, foliageHex, { topColor: '#58bd6d' });
        this.addEllipsoid(cx - 0.14 * scale + sw * 0.9, cy - 0.24 * scale, 1.04 * scale, 0.34 * scale, 0.32 * scale, 0.26 * scale, 5, 9, '#2c7742', { topColor: '#52b068' });
        this.addEllipsoid(cx + 0.12 * scale + sw, cy + 0.22 * scale, 1.06 * scale, 0.34 * scale, 0.32 * scale, 0.26 * scale, 5, 9, foliageHex, { topColor: '#66cc78' });
        this.addEllipsoid(cx + sw * 1.15, cy, 1.24 * scale, 0.44 * scale, 0.42 * scale, 0.34 * scale, 6, 10, foliageHex, { topColor: '#76d684' });
      } else {
        if (transBatch) transBatch.addCastShadow(cx + 0.18 * scale, cy + 0.14 * scale, 0.62 * scale, 0.52 * scale, 0.28);
        const trunkH = 0.56 * scale;
        this.addCylinder(cx, cy, 0, 0.14 * scale, 0.085 * scale, trunkH, 8, '#6b3e1f', '#5c341a', 0, 1, MAT.WOOD);
        this.addCone(cx + sw * 0.4, cy, trunkH * 0.78, 0.64 * scale, 0.74 * scale, 9, '#185436', foliageHex, 0.2);
        this.addCone(cx + sw * 0.8, cy, trunkH + 0.34 * scale, 0.50 * scale, 0.64 * scale, 9, foliageHex, '#2b8a54', 0.7);
        this.addCone(cx + sw * 1.15, cy, trunkH + 0.72 * scale, 0.36 * scale, 0.54 * scale, 8, '#3da166', foliageHex, 1.1);
        this.addCone(cx + sw * 1.45, cy, trunkH + 1.06 * scale, 0.22 * scale, 0.40 * scale, 7, '#56bd7c', '#3da166', 1.5);
      }
    }

    addShrub(cx, cy, scale, flowerHex, transBatch) {
      const s = scale || 1;
      if (transBatch) transBatch.addCastShadow(cx, cy, 0.34 * s, 0.28 * s, 0.24);
      this.addEllipsoid(cx, cy, 0.14 * s, 0.28 * s, 0.25 * s, 0.18 * s, 5, 8, '#236636', { topColor: '#48ab5c' });
      this.addEllipsoid(cx + 0.14 * s, cy - 0.08 * s, 0.13 * s, 0.20 * s, 0.18 * s, 0.15 * s, 4, 7, '#2f8245', { topColor: '#5ec271' });
      this.addEllipsoid(cx - 0.13 * s, cy + 0.09 * s, 0.11 * s, 0.18 * s, 0.16 * s, 0.13 * s, 4, 7, '#1f5e32', { topColor: '#43a056' });
      if (flowerHex) {
        this.addEllipsoid(cx - 0.10 * s, cy + 0.07 * s, 0.25 * s, 0.042 * s, 0.042 * s, 0.032 * s, 3, 6, flowerHex);
        this.addEllipsoid(cx + 0.12 * s, cy - 0.04 * s, 0.24 * s, 0.038 * s, 0.038 * s, 0.030 * s, 3, 6, flowerHex);
        this.addEllipsoid(cx, cy - 0.10 * s, 0.23 * s, 0.038 * s, 0.038 * s, 0.030 * s, 3, 6, flowerHex);
      }
    }

    /**
     * Sculpted Anatomical Real-Life 3D Dog (ZERO Minecraft boxes!):
     * True diagonal canine trot with elliptical paw lift, ribcage breathing, curious idle head glance,
     * drinking head-dip pose, 3-segment progressive whip wagging tail, soulful amber eyes with catchlights,
     * breed-matched ears, and colorful nylon collar. Returns exact world 3D collar ring anchor [x, y, z].
     */
    addDog(fx, fy, zBase, yaw, coatHex, accentHex, scale, animPhase, elapsed, isMoving, isRiding, perkedEars, transBatch, breed = '', isDrinking = false, isSitting = isRiding, entitySeed = 0) {
      const s = scale;
      const bUp = String(breed || '').toUpperCase();
      const isLongLow = bUp.includes('CORGI') || bUp.includes('DACHSHUND');
      const isSpitz = bUp.includes('HUSKY') || bUp.includes('SHIBA') || bUp.includes('SAMOYED') || bUp.includes('POMERANIAN');
      const isPoodle = bUp.includes('POODLE') || bUp.includes('DOODLE') || bUp.includes('BICHON');
      const isBulldog = bUp.includes('FRENCH') || bUp.includes('BULLDOG') || bUp.includes('PUG');
      const isShepherd = bUp.includes('SHEPHERD') || bUp.includes('COLLIE');
      const isBeagle = bUp.includes('BEAGLE') || bUp.includes('SPANIEL');
      const usePerked =
        (bUp.includes('CORGI') || isSpitz || isShepherd || bUp.includes('FRENCH') || bUp.includes('TERRIER'))
          ? true
          : (bUp.includes('DACHSHUND') || bUp.includes('RETRIEVER') || bUp.includes('LABRADOR') || isBeagle || isPoodle)
            ? false
            : !!perkedEars;

      const bodyLenMul = isLongLow ? 1.24 : isBulldog ? 0.86 : 1.02;
      const bodyWidMul = isBulldog ? 1.18 : isPoodle ? 0.94 : 1.0;
      const legHMul = isLongLow ? 0.64 : isPoodle ? 1.16 : isBulldog ? 0.82 : 1.0;
      const snoutLenMul = isBulldog ? 0.54 : (isPoodle || isShepherd) ? 1.16 : 1.0;

      if (!isRiding && transBatch) {
        transBatch.addCastShadow(fx, fy, 0.28 * s * bodyLenMul, 0.19 * s * bodyWidMul, 0.34);
      }

      const sittingPose = !!isSitting && !isDrinking;
      const activeTrot = isMoving && !sittingPose && !isDrinking;
      const trotPhase = animPhase * 2.15;
      const bounce = activeTrot ? Math.abs(Math.sin(trotPhase)) * 0.038 * s : 0;
      const hipSway = activeTrot ? Math.sin(trotPhase) * 0.014 * s : 0;
      const pitchShift = activeTrot ? Math.sin(trotPhase * 2.0) * 0.012 * s : 0;
      const breath = !activeTrot ? Math.sin(elapsed * 2.5 + fx * 3.1 + fy * 1.7) * 0.007 * s : 0;
      const z = zBase + bounce;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly) => [fx + lx * cy - ly * sy, fy + lx * sy + ly * cy];

      // Subtle lighter sunlit back tint, warm belly & expressive breed coat markings
      const coatRgb = hexToRgb(coatHex);
      const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join('');
      const coatSun = toHex(coatRgb[0] * 1.12 + 0.03, coatRgb[1] * 1.10 + 0.02, coatRgb[2] * 1.06 + 0.01);
      const coatDark = toHex(coatRgb[0] * 0.76, coatRgb[1] * 0.75, coatRgb[2] * 0.74);
      const chestFur = isPoodle ? coatSun : accentHex;
      const earCol = isPoodle ? coatSun : coatDark;
      const seed = Math.abs((entitySeed | 0) + Math.round(coatRgb[0] * 37 + coatRgb[1] * 53));
      const hasSaddlePatch = isShepherd || isBeagle || bUp.includes('CORGI') || (seed % 3 === 0);
      const saddleCol = isShepherd ? coatDark : (isBeagle ? '#451a03' : accentHex);
      const hasAccentPaws = isSpitz || bUp.includes('CORGI') || isBeagle || (seed % 4 === 1);
      const pawCol = hasAccentPaws ? accentHex : coatDark;
      const hasBlaze = isSpitz || isShepherd || bUp.includes('CORGI') || isBeagle || (seed % 5 === 2);
      const hasBandana = (seed % 11) < 4; // ~36% of dogs wear a playful park bandana

      const legH = 0.185 * s * legHMul;
      let chestZ, chX, chY, neckB_X, neckB_Y, hdX, hdY, headZ, tailZ0, t0X, t0Y;

      if (sittingPose) {
        // NATURAL ANATOMICAL SITTING POSE (for rides, slides, carousel seats, flume rafts & coaster cars!)
        const seatZ = zBase;
        const rumpZ = seatZ + 0.088 * s;
        const midZ = seatZ + 0.172 * s + breath * 0.4;
        chestZ = seatZ + 0.258 * s + breath * 0.6;
        const legY = 0.072 * s * bodyWidMul;
        const upperR = 0.044 * s * (isPoodle ? 1.15 : 1.0);
        const midR = 0.031 * s * (isPoodle ? 1.18 : 1.0);
        const ankR = 0.024 * s * (isPoodle ? 1.15 : 1.0);

        // Seated haunches & upright angled spine (pitched ~34 degrees upward from grounded rump to proud chest)
        const [rumpX, rumpY] = pt(-0.115 * s * bodyLenMul, 0);
        const [midX, midY] = pt(-0.025 * s * bodyLenMul, 0);
        [chX, chY] = pt(0.068 * s * bodyLenMul, 0);
        this.addEllipsoid(rumpX, rumpY, rumpZ, 0.115 * s * bodyLenMul, 0.106 * s * bodyWidMul, 0.095 * s, 5, 9, coatHex, { yaw, topColor: coatSun });
        this.addEllipsoid(midX, midY, midZ, 0.125 * s * bodyLenMul, 0.092 * s * bodyWidMul, 0.092 * s, 5, 9, coatHex, { yaw, tilt: -0.58, topColor: coatSun });
        if (hasSaddlePatch) {
          this.addEllipsoid(midX - cy * 0.02 * s, midY - sy * 0.02 * s, midZ + 0.024 * s, 0.096 * s * bodyLenMul, 0.086 * s * bodyWidMul, 0.074 * s, 4, 8, saddleCol, { yaw, tilt: -0.58 });
        }
        this.addEllipsoid(chX, chY, chestZ, 0.132 * s * bodyLenMul, (0.104 * bodyWidMul + breath * 0.4) * s, (0.110 + breath * 0.6) * s, 6, 10, coatHex, { yaw, tilt: -0.42, topColor: coatSun });
        const [ruffX, ruffY] = pt(0.125 * s * bodyLenMul, 0);
        this.addEllipsoid(ruffX, ruffY, chestZ + 0.008 * s, (isSpitz || isShepherd ? 0.092 : 0.072) * s, 0.088 * s * bodyWidMul, 0.088 * s, 5, 8, chestFur, { yaw });

        // Folded hind legs tucked snugly forward beside seated haunches
        for (const side of [-1, 1]) {
          const [hipX, hipY] = pt(-0.105 * s * bodyLenMul, side * (legY + 0.024 * s));
          const [knX, knY] = pt(-0.005 * s * bodyLenMul, side * (legY + 0.036 * s));
          const [pawX, pawY] = pt(0.035 * s * bodyLenMul, side * (legY + 0.028 * s));
          this.addCapsule(hipX, hipY, rumpZ + 0.015 * s, knX, knY, seatZ + 0.062 * s, 0.052 * s, 0.034 * s, 7, coatHex);
          this.addCapsule(knX, knY, seatZ + 0.062 * s, pawX, pawY, seatZ + 0.024 * s, 0.032 * s, 0.025 * s, 7, coatHex);
          this.addEllipsoid(pawX + cy * 0.016 * s, pawY + sy * 0.016 * s, seatZ + 0.022 * s, 0.040 * s, 0.030 * s, 0.022 * s, 4, 7, pawCol, { yaw });
        }

        // Straight braced front legs planted neatly on the ride seat / chute floor
        for (const side of [-1, 1]) {
          const [shX, shY] = pt(0.088 * s * bodyLenMul, side * (legY * 0.92));
          const [elX, elY] = pt(0.118 * s * bodyLenMul, side * (legY * 0.88));
          const [pawX, pawY] = pt(0.138 * s * bodyLenMul, side * (legY * 0.84));
          this.addCapsule(shX, shY, chestZ - 0.025 * s, elX, elY, seatZ + 0.125 * s, upperR, midR, 7, coatHex);
          this.addCapsule(elX, elY, seatZ + 0.125 * s, pawX, pawY, seatZ + 0.022 * s, midR, ankR, 7, coatHex);
          this.addEllipsoid(pawX + cy * 0.016 * s, pawY + sy * 0.016 * s, seatZ + 0.022 * s, 0.038 * s, 0.028 * s, 0.022 * s, 4, 7, pawCol, { yaw });
        }

        [neckB_X, neckB_Y] = pt(0.095 * s * bodyLenMul, 0);
        [hdX, hdY] = pt(0.145 * s * bodyLenMul, 0);
        headZ = chestZ + 0.155 * s + breath * 0.6;
        [t0X, t0Y] = pt(-0.20 * s * bodyLenMul, 0);
        tailZ0 = seatZ + 0.068 * s;
      } else {
        // 1. Articulated 4-Legged Canine Diagonal Trot / Agility Bound with Elliptical Paw-Lift Arc
        const hipZ = z + legH;
        const legX = 0.145 * s * bodyLenMul;
        const legY = 0.072 * s * bodyWidMul;
        const legSpecs = [
          [ legX, -legY, trotPhase,                 true],  // Front-Left
          [ legX,  legY, trotPhase + Math.PI,       true],  // Front-Right
          [-legX, -legY, trotPhase + Math.PI + 0.34, false], // Hind-Left
          [-legX,  legY, trotPhase + 0.34,          false]  // Hind-Right
        ];
        for (const [lx, ly, phase, isFront] of legSpecs) {
          const dStep = activeTrot ? Math.sin(phase) * 0.078 * s : 0;
          const lift = activeTrot ? Math.max(0, Math.cos(phase)) : 0;
          const topZ = hipZ + (isFront ? pitchShift : -pitchShift);
          const [topX, topY] = pt(lx, ly + (isFront ? hipSway * 0.4 : -hipSway * 0.6));
          const kneeOff = isFront ? (0.016 * s + lift * 0.022 * s) : (-0.028 * s + lift * 0.018 * s);
          const [knX, knY] = pt(lx + dStep * 0.48 + kneeOff, ly);
          const [pawX, pawY] = pt(lx + dStep, ly);
          const kneeZ = z + legH * 0.46 + lift * 0.036 * s;
          const pawZ = zBase + 0.022 * s + lift * 0.056 * s;
          const upperR = (isFront ? 0.044 : 0.052) * s * (isPoodle ? 1.15 : 1.0);
          const midR = 0.031 * s * (isPoodle ? 1.18 : 1.0);
          const ankR = 0.024 * s * (isPoodle ? 1.15 : 1.0);
          this.addCapsule(topX, topY, topZ, knX, knY, kneeZ, upperR, midR, 7, coatHex);
          this.addCapsule(knX, knY, kneeZ, pawX, pawY, pawZ, midR, ankR, 7, coatHex);
          this.addEllipsoid(pawX + cy * 0.014 * s, pawY + sy * 0.014 * s, pawZ, 0.038 * s, 0.030 * s, 0.022 * s, 4, 7, pawCol, { yaw });
        }

        // 2. Sculpted Anatomical Torso (deep muscular chest + breathing + breed saddle/flank markings + rounded haunches)
        chestZ = hipZ + 0.045 * s + pitchShift;
        [chX, chY] = pt(0.11 * s * bodyLenMul, hipSway * 0.45);
        this.addEllipsoid(chX, chY, chestZ, 0.145 * s * bodyLenMul, (0.105 * bodyWidMul + breath * 0.5) * s, (0.112 + breath * 0.8) * s, 6, 10, coatHex, { yaw, topColor: coatSun });
        const [midX, midY] = pt(-0.02 * s * bodyLenMul, 0);
        this.addEllipsoid(midX, midY, chestZ + 0.012 * s - pitchShift * 0.5, 0.135 * s * bodyLenMul, 0.088 * s * bodyWidMul, 0.092 * s, 5, 9, coatHex, { yaw, topColor: coatSun });
        if (hasSaddlePatch) {
          // Dorsal saddle & flank coat patch
          this.addEllipsoid(midX, midY, chestZ + 0.042 * s - pitchShift * 0.5, 0.108 * s * bodyLenMul, 0.086 * s * bodyWidMul, 0.072 * s, 4, 8, saddleCol, { yaw });
        }
        const [rumpX, rumpY] = pt(-0.14 * s * bodyLenMul, -hipSway * 0.7);
        this.addEllipsoid(rumpX, rumpY, chestZ + 0.005 * s - pitchShift, 0.115 * s * bodyLenMul, 0.096 * s * bodyWidMul, 0.098 * s, 5, 9, coatHex, { yaw, topColor: coatSun });
        const [ruffX, ruffY] = pt(0.185 * s * bodyLenMul, hipSway * 0.35);
        this.addEllipsoid(ruffX, ruffY, chestZ + 0.01 * s, (isSpitz || isShepherd ? 0.095 : 0.072) * s, 0.088 * s * bodyWidMul, 0.092 * s, 5, 8, chestFur, { yaw });

        const drinkDipZ = isDrinking ? (-0.155 * s + Math.sin(elapsed * 10.5 + fx) * 0.016 * s) : 0;
        const drinkDipFwd = isDrinking ? 0.072 * s : 0;
        const headBobZ = activeTrot ? -Math.abs(Math.sin(trotPhase)) * 0.016 * s : breath * 0.6;
        [neckB_X, neckB_Y] = pt(0.16 * s * bodyLenMul, hipSway * 0.3);
        const headFwd = 0.245 * s * bodyLenMul + drinkDipFwd;
        [hdX, hdY] = pt(headFwd, hipSway * 0.25);
        headZ = chestZ + 0.145 * s + headBobZ + drinkDipZ;
        [t0X, t0Y] = pt(-0.22 * s * bodyLenMul, -hipSway * 0.75);
        tailZ0 = chestZ + 0.025 * s - pitchShift;
      }

      // 3. Smooth Sloped Canine Neck, Curious Head Glance / Drinking Dip, Collar + Metal ID Tag
      const headTurn = isDrinking ? 0 : (activeTrot ? Math.sin(trotPhase * 0.5 + fx) * 0.08 : Math.sin(elapsed * (sittingPose ? 1.55 : 0.95) + fx * 2.3 + fy) * (sittingPose ? 0.18 : 0.26));
      const headYaw = yaw + headTurn;
      const hcy = Math.cos(headYaw), hsy = Math.sin(headYaw);
      const hpt = (lx, ly) => [hdX + lx * hcy - ly * hsy, hdY + lx * hsy + ly * hcy];

      this.addCapsule(neckB_X, neckB_Y, chestZ + 0.03 * s, hdX, hdY, headZ - 0.02 * s, 0.072 * s, 0.058 * s, 8, coatHex);

      // Vibrant real-world park collar + round gleaming metal ID tag + optional playful bandana
      const collarPalette = ['#ec4899', '#0ea5e9', '#84cc16', '#ef4444', '#f59e0b'];
      const collarCol = collarPalette[seed % collarPalette.length];
      const colFracB = 0.38, colFracT = 0.62;
      const colB_X = neckB_X + (hdX - neckB_X) * colFracB;
      const colB_Y = neckB_Y + (hdY - neckB_Y) * colFracB;
      const colB_Z = (chestZ + 0.03 * s) + ((headZ - 0.02 * s) - (chestZ + 0.03 * s)) * colFracB;
      const colT_X = neckB_X + (hdX - neckB_X) * colFracT;
      const colT_Y = neckB_Y + (hdY - neckB_Y) * colFracT;
      const colT_Z = (chestZ + 0.03 * s) + ((headZ - 0.02 * s) - (chestZ + 0.03 * s)) * colFracT;
      this.addCapsule(colB_X, colB_Y, colB_Z, colT_X, colT_Y, colT_Z, 0.073 * s, 0.069 * s, 9, collarCol, { capEnds: false });
      if (hasBandana) {
        const bandanaCols = ['#ef4444', '#38bdf8', '#f59e0b', '#22c55e', '#a855f7', '#ec4899'];
        const bandCol = bandanaCols[(seed >> 2) % bandanaCols.length];
        const [bnX, bnY] = hpt(0.024 * s, 0);
        this.addEllipsoid(bnX, bnY, colB_Z - 0.034 * s, 0.034 * s, 0.056 * s, 0.044 * s, 4, 7, bandCol, { yaw: headYaw, tilt: 0.35 });
      }
      const [tgX, tgY] = hpt(0.028 * s, 0);
      this.addEllipsoid(tgX, tgY, colB_Z - 0.022 * s, 0.018 * s, 0.024 * s, 0.026 * s, 4, 7, '#facc15', { yaw: headYaw, topColor: '#fef9c3' });
      const collarAnchor = [colB_X - cy * 0.035 * s, colB_Y - sy * 0.035 * s, colT_Z + 0.038 * s];

      // 4. Sculpted Canine Cranium, Forehead Blaze, Tapered Muzzle, Wet Black Nose, Blinking Eyes & Eyebrow Pips
      const headWid = (isBulldog ? 0.108 : 0.092) * s;
      const snoutTilt = isDrinking ? 0.55 : (sittingPose ? -0.06 : 0.14);
      this.addEllipsoid(hdX, hdY, headZ, 0.105 * s, headWid, 0.094 * s, 6, 10, coatHex, { yaw: headYaw, topColor: coatSun });
      if (hasBlaze && !isPoodle) {
        const [blX, blY] = hpt(0.052 * s, 0);
        this.addEllipsoid(blX, blY, headZ + 0.032 * s, 0.060 * s, 0.022 * s, 0.056 * s, 4, 6, '#fbf7ee', { yaw: headYaw, tilt: 0.35 });
      }

      if (isPoodle) {
        this.addEllipsoid(hdX, hdY, headZ + 0.075 * s, 0.088 * s, 0.088 * s, 0.062 * s, 5, 8, coatSun);
        this.addEllipsoid(chX, chY, chestZ + 0.04 * s, 0.15 * s, 0.115 * s, 0.11 * s, 5, 8, coatSun);
      }

      const snoutOff = (0.095 * snoutLenMul) * s;
      const [snX, snY] = hpt(snoutOff, 0);
      const snoutZ = headZ - (isDrinking ? 0.044 : 0.018) * s;
      const snoutCol = isPoodle ? coatSun : (isSpitz ? accentHex : coatHex);
      this.addEllipsoid(snX, snY, snoutZ, 0.076 * s * snoutLenMul, (isBulldog ? 0.072 : 0.052) * s, 0.046 * s, 5, 9, snoutCol, { yaw: headYaw, tilt: snoutTilt });
      for (const side of [-0.036, 0.036]) {
        const [chkX, chkY] = hpt(0.062 * s, side * s);
        this.addEllipsoid(chkX, chkY, snoutZ - 0.010 * s, 0.036 * s, 0.034 * s, 0.032 * s, 4, 7, snoutCol, { yaw: headYaw });
      }
      const [nsX, nsY] = hpt(snoutOff + 0.066 * s * snoutLenMul, 0);
      this.addEllipsoid(nsX, nsY, snoutZ + (isDrinking ? -0.022 : 0.014) * s, 0.026 * s, 0.032 * s, 0.024 * s, 4, 8, '#14171c', { yaw: headYaw, topColor: '#334155' });
      const pantBob = Math.sin(elapsed * (isDrinking ? 15 : 8.5) + fx * 2) * (isDrinking ? 0.018 : 0.006) * s;
      const [jawX, jawY] = hpt(snoutOff + 0.025 * s * snoutLenMul, 0);
      this.addEllipsoid(jawX, jawY, snoutZ - 0.038 * s, 0.048 * s * snoutLenMul, 0.034 * s, 0.018 * s, 4, 7, '#261818', { yaw: headYaw, tilt: -0.25 });
      const [tnX, tnY] = hpt(snoutOff + 0.045 * s * snoutLenMul, 0);
      this.addEllipsoid(tnX, tnY, snoutZ - 0.048 * s + pantBob, 0.034 * s, 0.024 * s, 0.015 * s, 4, 7, '#f472b6', { yaw: headYaw, tilt: -0.35, topColor: '#fda4af' });

      // Expressive soulful warm amber-brown eyes with natural ~3.8s blinking + warm eyebrow pips
      const blinkCycle = (elapsed + (seed % 17) * 0.43) % 3.8;
      const isBlinking = blinkCycle > 3.66;
      const browCol = isShepherd || isSpitz ? '#f5deb3' : coatSun;
      for (const side of [-0.052, 0.052]) {
        const [ex, ey] = hpt(0.068 * s, side * s);
        if (isBlinking) {
          this.addEllipsoid(ex, ey, headZ + 0.023 * s, 0.018 * s, 0.022 * s, 0.006 * s, 3, 6, coatDark, { yaw: headYaw });
        } else {
          this.addEllipsoid(ex, ey, headZ + 0.024 * s, 0.022 * s, 0.021 * s, 0.023 * s, 4, 8, '#3b1f0b', { yaw: headYaw, topColor: '#111827' });
          const [gx, gy] = hpt(0.086 * s, side * 1.06 * s);
          this.addEllipsoid(gx, gy, headZ + 0.034 * s, 0.008 * s, 0.008 * s, 0.008 * s, 3, 5, '#ffffff');
        }
        // Expressive eyebrow pip
        const [brX, brY] = hpt(0.066 * s, side * 0.94 * s);
        this.addEllipsoid(brX, brY, headZ + 0.052 * s, 0.014 * s, 0.018 * s, 0.009 * s, 3, 5, browCol, { yaw: headYaw });
      }

      // 5. Organic Sculpted Breed-Matched Ears with lively trot bounce, twitch & soft pink inner-ear tint
      const earTwitch = Math.pow(Math.max(0, Math.sin(elapsed * 2.1 + fx * 3.7)), 14) * 0.026 * s;
      const earBob = (activeTrot ? Math.sin(trotPhase * 2.0 + 0.6) * 0.018 * s : 0) + earTwitch;
      for (const side of [-1, 1]) {
        const [ebX, ebY] = hpt(-0.022 * s, side * headWid * 0.78);
        if (usePerked) {
          const earH = (bUp.includes('CORGI') || bUp.includes('FRENCH')) ? 0.135 * s : 0.115 * s;
          const tiltOut = (isShepherd && side < 0) ? 0.075 * s : 0.032 * s;
          const tipZ = (isShepherd && side < 0) ? (headZ + 0.095 * s) : (headZ + 0.065 * s + earH);
          const [etX, etY] = hpt(-0.01 * s, side * (headWid * 0.78 + tiltOut));
          this.addCapsule(ebX, ebY, headZ + 0.055 * s, etX, etY, tipZ + earBob * (side > 0 ? 1 : 0.4), 0.038 * s, 0.011 * s, 7, earCol);
          // Soft pink inner-ear lining on forward face of perked ears
          const [inB_X, inB_Y] = hpt(0.006 * s, side * headWid * 0.76);
          const [inT_X, inT_Y] = hpt(0.010 * s, side * (headWid * 0.76 + tiltOut * 0.85));
          this.addCapsule(inB_X, inB_Y, headZ + 0.062 * s, inT_X, inT_Y, tipZ - 0.018 * s + earBob * (side > 0 ? 1 : 0.4), 0.022 * s, 0.006 * s, 5, '#f9a8d4');
        } else {
          const earDrop = (bUp.includes('DACHSHUND') || isBeagle || isPoodle) ? 0.14 * s : 0.115 * s;
          const flapOut = activeTrot ? Math.abs(Math.sin(trotPhase)) * 0.024 * s : 0;
          const [etX, etY] = hpt(-0.015 * s, side * (headWid * 1.05 + flapOut));
          this.addCapsule(ebX, ebY, headZ + 0.048 * s, etX, etY, headZ + 0.048 * s - earDrop + earBob, 0.038 * s, 0.028 * s, 7, earCol);
        }
      }

      // 6. 3-Segment Progressive Phase-Lagged Whip Wagging Tail
      const wagFreq = isRiding ? 18 : activeTrot ? 12.5 : 8.5;
      const wagBase = elapsed * wagFreq + fy * 2.7 + fx * 1.3;
      const wag1 = Math.sin(wagBase) * 0.068 * s;
      const wag2 = Math.sin(wagBase - 0.65) * 0.118 * s;
      const wag3 = Math.sin(wagBase - 1.30) * 0.155 * s;
      const tailRise = sittingPose ? 0.042 * s : 0.062 * s;
      if (isSpitz) {
        const [t1X, t1Y] = pt(-0.27 * s * bodyLenMul, wag1 * 0.85);
        const [t2X, t2Y] = pt(-0.18 * s * bodyLenMul, wag2 * 0.95);
        this.addCapsule(t0X, t0Y, tailZ0, t1X, t1Y, tailZ0 + 0.135 * s, 0.038 * s, 0.044 * s, 7, accentHex);
        this.addCapsule(t1X, t1Y, tailZ0 + 0.135 * s, t2X, t2Y, tailZ0 + 0.195 * s, 0.044 * s, 0.032 * s, 7, accentHex);
      } else if (isBulldog || bUp.includes('CORGI')) {
        const [t1X, t1Y] = pt(-0.25 * s * bodyLenMul, wag1 * 0.8);
        this.addCapsule(t0X, t0Y, tailZ0, t1X, t1Y, tailZ0 + 0.04 * s, 0.034 * s, 0.024 * s, 6, accentHex);
      } else {
        const [t1X, t1Y] = pt(-0.27 * s * bodyLenMul, wag1);
        const [t2X, t2Y] = pt(-0.33 * s * bodyLenMul, wag2);
        const [t3X, t3Y] = pt(-0.38 * s * bodyLenMul, wag3);
        this.addCapsule(t0X, t0Y, tailZ0, t1X, t1Y, tailZ0 + tailRise, 0.032 * s, 0.027 * s, 7, coatHex);
        this.addCapsule(t1X, t1Y, tailZ0 + tailRise, t2X, t2Y, tailZ0 + tailRise * 2.0, 0.027 * s, 0.020 * s, 7, isPoodle ? coatSun : coatHex);
        this.addCapsule(t2X, t2Y, tailZ0 + tailRise * 2.0, t3X, t3Y, tailZ0 + tailRise * 2.9, 0.020 * s, 0.013 * s, 6, isPoodle ? coatSun : coatHex);
        if (isPoodle) {
          this.addEllipsoid(t3X, t3Y, tailZ0 + tailRise * 3.1, 0.052 * s, 0.052 * s, 0.052 * s, 5, 8, coatSun);
        }
      }
      return collarAnchor;
    }

    /**
     * Sculpted Lifelike Real-World 3D Human (ZERO Minecraft boxes!):
     * Natural elliptical stride with heel lift, pelvis weight shift, shoulder counter-twist,
     * realistic leash-holding posture, idle breathing & glance, 8 diverse hairstyles & cultural headwear.
     * Returns exact world 3D right-hand anchor [x, y, z] for attaching 3D catenary leashes.
     */
    addPerson(fx, fy, yaw, shirtHex, pantsHex, skinIdx, hairColIdx, hairStyleIdx, animPhase, elapsed, isCheering, staffRole, transBatch, isMoving = true, holdingLeash = false, weather = 'SUNNY') {
      if (transBatch) transBatch.addCastShadow(fx, fy, 0.24, 0.19, 0.34);

      const skinHex = SKIN_TONES[Math.abs(skinIdx) % SKIN_TONES.length];
      const hairHex = HAIR_COLORS[Math.abs(hairColIdx) % HAIR_COLORS.length];
      const skinRgb = hexToRgb(skinHex);
      const toHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0')).join('');
      const skinWarm = toHex(skinRgb[0] * 0.90, skinRgb[1] * 0.84, skinRgb[2] * 0.82);
      const shirtRgb = hexToRgb(shirtHex);
      const jacketHex = toHex(shirtRgb[0] * 0.72, shirtRgb[1] * 0.74, shirtRgb[2] * 0.78);

      const walking = isMoving && !isCheering;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const pt = (lx, ly) => [fx + lx * cy - ly * sy, fy + lx * sy + ly * cy];

      const strideSin = walking ? Math.sin(animPhase) : 0;
      const hipSway = walking ? strideSin * 0.015 : 0;
      const breath = !walking ? Math.sin(elapsed * 2.1 + fx * 2.7 + fy * 1.9) * 0.008 : 0;
      const hop = isCheering
        ? Math.abs(Math.sin(elapsed * 5.2 + fx)) * 0.075
        : walking
          ? Math.abs(Math.sin(animPhase)) * 0.024
          : breath * 0.5;
      const swing = strideSin * 0.095;
      // Subtle human shoulder counter-rotation opposite to pelvis stride
      const torsoYaw = yaw - (walking ? strideSin * 0.13 : 0);
      const tcy = Math.cos(torsoYaw), tsy = Math.sin(torsoYaw);
      const tpt = (lx, ly) => [fx + lx * tcy - (ly + hipSway) * tsy, fy + lx * tsy + (ly + hipSway) * tcy];

      const styleSeed = Math.abs(hairStyleIdx * 7 + skinIdx * 3 + hairColIdx);
      const style = styleSeed % 8;
      const hasScarf = !staffRole && (styleSeed % 3 === 1);
      const hasJacket = !staffRole && (styleSeed % 2 === 0);
      const hasBeard = !staffRole && (style === 6 || (style === 3 && (styleSeed % 2 === 0)));
      const hasBackpack = !staffRole && (styleSeed % 4 === 2);
      const hasSunglasses = !staffRole && (styleSeed % 10) < 3 && (weather === 'SUNNY' || weather === 'BREEZY' || weather === 'HEATWAVE');

      // 1. Sculpted Sneakers + Articulated Thighs & Calves with Elliptical Foot Lift
      const hipZ = hop + 0.38;
      const legSpecs = [
        [-0.068,  swing, walking ? Math.max(0,  Math.cos(animPhase)) : 0],
        [ 0.068, -swing, walking ? Math.max(0, -Math.cos(animPhase)) : 0]
      ];
      for (const [side, d, lift] of legSpecs) {
        const [hipX, hipY] = pt(0, side + hipSway);
        const [knX, knY] = pt(d * 0.55 + 0.020 + lift * 0.024, side + hipSway * 0.5);
        const [ankX, ankY] = pt(d, side);
        const kneeZ = hop + 0.21 + lift * 0.032;
        const footZ = 0.036 + lift * 0.044;
        this.addCapsule(hipX, hipY, hipZ, knX, knY, kneeZ, 0.056, 0.044, 7, pantsHex);
        this.addCapsule(knX, knY, kneeZ, ankX, ankY, footZ, 0.043, 0.034, 7, pantsHex);
        this.addEllipsoid(ankX + cy * 0.028, ankY + sy * 0.028, footZ - 0.012, 0.068, 0.040, 0.028, 4, 7, '#1f2937', { yaw, tilt: -lift * 0.22 });
        this.addEllipsoid(ankX + cy * 0.028, ankY + sy * 0.028, footZ - 0.026, 0.070, 0.042, 0.012, 3, 7, '#f8fafc', { yaw, tilt: -lift * 0.22 });
      }

      // 2. Contoured Natural Pelvis, Waist, Chest (with breathing & counter-twist) & Layered Jacket / Cozy Scarf / Daypack
      const [pelX, pelY] = pt(0, hipSway);
      this.addEllipsoid(pelX, pelY, hipZ + 0.02, 0.095, 0.125, 0.075, 5, 9, pantsHex, { yaw });
      const torsoCol = hasJacket ? jacketHex : shirtHex;
      this.addEllipsoid(pelX, pelY, hop + 0.53 + breath * 0.4, 0.102 + breath * 0.3, 0.145 + breath * 0.4, 0.175, 6, 10, torsoCol, { yaw: torsoYaw });
      for (const side of [-0.125, 0.125]) {
        const [shX, shY] = tpt(0, side);
        this.addEllipsoid(shX, shY, hop + 0.645 + breath * 0.5, 0.058, 0.058, 0.054, 4, 7, torsoCol);
      }
      if (staffRole) {
        this.addEllipsoid(pelX, pelY, hop + 0.51, 0.108, 0.150, 0.036, 4, 9, staffRole === 'CLEANER' ? '#78350f' : '#fde047', { yaw: torsoYaw });
      } else if (hasJacket) {
        const [inX, inY] = tpt(0.055, 0);
        this.addEllipsoid(inX, inY, hop + 0.54, 0.058, 0.068, 0.155, 5, 8, '#f8fafc', { yaw: torsoYaw });
      }
      if (hasScarf) {
        const scarfCols = ['#9f1239', '#b45309', '#0f766e', '#e7e5e4', '#4338ca'];
        const scarfHex = scarfCols[styleSeed % scarfCols.length];
        this.addEllipsoid(pelX, pelY, hop + 0.69, 0.088, 0.102, 0.046, 5, 9, scarfHex, { yaw: torsoYaw });
      }
      if (hasBackpack) {
        const packCols = ['#1e3a5f', '#9a3412', '#166534', '#475569', '#7c2d12'];
        const packHex = packCols[styleSeed % packCols.length];
        const [bpX, bpY] = tpt(-0.118, 0);
        this.addEllipsoid(bpX, bpY, hop + 0.545 + breath * 0.3, 0.062, 0.098, 0.118, 5, 8, packHex, { yaw: torsoYaw });
        const [pkX, pkY] = tpt(-0.156, 0);
        this.addEllipsoid(pkX, pkY, hop + 0.495 + breath * 0.3, 0.032, 0.072, 0.054, 4, 7, '#f4b942', { yaw: torsoYaw });
      }

      // 3. Articulated Arms (natural walking counter-swing OR realistic forward leash-holding grip + gold wristwatch!)
      const shZ = hop + 0.64 + breath * 0.5;
      const [lShX, lShY] = tpt(0, -0.145);
      const [lElX, lElY] = tpt(-swing * 0.65 - 0.015, -0.165);
      const [lHaX, lHaY] = tpt(-swing * 1.15 + 0.045, -0.155);
      this.addCapsule(lShX, lShY, shZ, lElX, lElY, hop + 0.50, 0.042, 0.035, 7, torsoCol);
      this.addCapsule(lElX, lElY, hop + 0.50, lHaX, lHaY, hop + 0.39, 0.034, 0.028, 7, torsoCol);
      if (!isCheering) {
        // Subtle gold wristwatch glint on left wrist
        this.addEllipsoid(lHaX, lHaY, hop + 0.402, 0.031, 0.031, 0.012, 3, 6, '#facc15', { topColor: '#fef08a' });
      }
      this.addEllipsoid(lHaX, lHaY, hop + 0.375, 0.032, 0.028, 0.034, 4, 6, skinHex);

      const [rShX, rShY] = tpt(0, 0.145);
      let rightHandAnchor;
      if (isCheering) {
        const wave = Math.sin(elapsed * 9 + fy) * 0.08;
        const [rElX, rElY] = tpt(0.03, 0.195);
        const [rHaX, rHaY] = tpt(0.05 + wave, 0.215);
        this.addCapsule(rShX, rShY, shZ, rElX, rElY, hop + 0.77, 0.042, 0.035, 7, torsoCol);
        this.addCapsule(rElX, rElY, hop + 0.77, rHaX, rHaY, hop + 0.90, 0.034, 0.028, 7, torsoCol);
        this.addEllipsoid(rHaX, rHaY, hop + 0.92, 0.034, 0.030, 0.036, 4, 6, skinHex);
        rightHandAnchor = [rHaX, rHaY, hop + 0.92];
      } else if (holdingLeash) {
        // Natural relaxed dog-walking grip slightly ahead of waist with subtle stride bob
        const leashBob = walking ? Math.sin(animPhase) * 0.018 : Math.sin(elapsed * 2.2 + fx) * 0.008;
        const [rElX, rElY] = tpt(0.055 + leashBob * 0.5, 0.165);
        const [rHaX, rHaY] = tpt(0.165 + leashBob, 0.132);
        const rHaZ = hop + 0.435 + leashBob * 0.4;
        this.addCapsule(rShX, rShY, shZ, rElX, rElY, hop + 0.51, 0.042, 0.035, 7, torsoCol);
        this.addCapsule(rElX, rElY, hop + 0.51, rHaX, rHaY, rHaZ, 0.034, 0.028, 7, torsoCol);
        this.addEllipsoid(rHaX, rHaY, rHaZ - 0.008, 0.032, 0.028, 0.034, 4, 6, skinHex);
        rightHandAnchor = [rHaX, rHaY, rHaZ - 0.008];
      } else {
        const [rElX, rElY] = tpt(swing * 0.65 - 0.015, 0.165);
        const [rHaX, rHaY] = tpt(swing * 1.15 + 0.045, 0.155);
        this.addCapsule(rShX, rShY, shZ, rElX, rElY, hop + 0.50, 0.042, 0.035, 7, torsoCol);
        this.addCapsule(rElX, rElY, hop + 0.50, rHaX, rHaY, hop + 0.39, 0.034, 0.028, 7, torsoCol);
        this.addEllipsoid(rHaX, rHaY, hop + 0.375, 0.032, 0.028, 0.034, 4, 6, skinHex);
        rightHandAnchor = [rHaX, rHaY, hop + 0.375];
      }

      // 4. Smooth Neck & Sculpted Realistic Oval Head + Subtle Natural Glance
      const headLook = isCheering ? Math.sin(elapsed * 3.0 + fx) * 0.12 : (!walking ? Math.sin(elapsed * 0.75 + fy * 2.1 + fx) * 0.22 : Math.sin(animPhase * 0.5) * 0.05);
      const headYaw = yaw + headLook;
      const hcy = Math.cos(headYaw), hsy = Math.sin(headYaw);
      const hpt = (lx, ly) => [pelX + lx * hcy - ly * hsy, pelY + lx * hsy + ly * hcy];

      const headCz = hop + 0.815 + breath * 0.5;
      this.addCapsule(pelX, pelY, hop + 0.675, pelX, pelY, hop + 0.755, 0.044, 0.040, 8, skinHex, { capEnds: false });
      this.addEllipsoid(pelX, pelY, headCz, 0.095, 0.086, 0.112, 6, 10, skinHex, { yaw: headYaw });
      for (const side of [-0.086, 0.086]) {
        const [erX, erY] = hpt(-0.008, side);
        this.addEllipsoid(erX, erY, headCz - 0.004, 0.016, 0.014, 0.026, 3, 6, skinWarm, { yaw: headYaw });
      }
      const [nsX, nsY] = hpt(0.094, 0);
      this.addEllipsoid(nsX, nsY, headCz - 0.008, 0.018, 0.014, 0.020, 4, 6, skinWarm, { yaw: headYaw });
      if (hasSunglasses) {
        // Stylish outdoor sunglasses (dark lenses + metallic bridge + subtle lens glint)
        for (const side of [-0.034, 0.034]) {
          const [sgX, sgY] = hpt(0.094, side);
          this.addEllipsoid(sgX, sgY, headCz + 0.018, 0.012, 0.024, 0.018, 4, 7, '#0f172a', { yaw: headYaw, topColor: '#38bdf8' });
        }
        const [sbX, sbY] = hpt(0.096, 0);
        this.addEllipsoid(sbX, sbY, headCz + 0.020, 0.008, 0.018, 0.005, 3, 5, '#cbd5e1', { yaw: headYaw });
      } else {
        for (const side of [-0.032, 0.032]) {
          const [ewX, ewY] = hpt(0.084, side);
          this.addEllipsoid(ewX, ewY, headCz + 0.018, 0.011, 0.016, 0.012, 3, 6, '#f8fafc', { yaw: headYaw });
          const [epX, epY] = hpt(0.091, side);
          this.addEllipsoid(epX, epY, headCz + 0.018, 0.009, 0.009, 0.010, 3, 6, '#14171c', { yaw: headYaw });
          const [brX, brY] = hpt(0.084, side);
          this.addEllipsoid(brX, brY, headCz + 0.036, 0.010, 0.022, 0.006, 3, 5, hairHex, { yaw: headYaw });
        }
      }
      const [smX, smY] = hpt(0.083, 0);
      this.addEllipsoid(smX, smY, headCz - 0.044, 0.012, 0.026, 0.009, 3, 6, '#be4b5a', { yaw: headYaw });
      if (hasBeard) {
        const [bdX, bdY] = hpt(0.032, 0);
        this.addEllipsoid(bdX, bdY, headCz - 0.056, 0.072, 0.074, 0.058, 5, 8, hairHex, { yaw: headYaw });
      }

      // 5. Staff Uniform Hats OR 8 Realistic Sculpted Hairstyles & Cultural Headwear
      if (staffRole === 'CLEANER') {
        this.addCylinder(pelX, pelY, headCz + 0.075, 0.165, 0.155, 0.024, 10, '#1b5e20', '#2e7d32');
        this.addEllipsoid(pelX, pelY, headCz + 0.115, 0.098, 0.092, 0.062, 5, 8, '#1b5e20', { topColor: '#2e7d32' });
      } else if (staffRole) {
        this.addEllipsoid(pelX, pelY, headCz + 0.068, 0.104, 0.096, 0.065, 5, 9, shirtHex);
        const [bx, by] = hpt(0.092, 0);
        this.addEllipsoid(bx, by, headCz + 0.058, 0.065, 0.078, 0.012, 3, 7, shirtHex, { yaw: headYaw, tilt: 0.15 });
      } else if (style === 0) {
        this.addEllipsoid(pelX - hcy * 0.015, pelY - hsy * 0.015, headCz + 0.055, 0.125, 0.128, 0.115, 6, 10, hairHex);
        this.addEllipsoid(pelX - hcy * 0.045, pelY - hsy * 0.045, headCz + 0.02, 0.105, 0.118, 0.095, 5, 8, hairHex);
      } else if (style === 1) {
        this.addEllipsoid(pelX - hcy * 0.015, pelY - hsy * 0.015, headCz + 0.042, 0.106, 0.104, 0.088, 5, 9, hairHex, { yaw: headYaw });
        const [bkX, bkY] = hpt(-0.058, 0);
        this.addEllipsoid(bkX, bkY, headCz - 0.065, 0.072, 0.112, 0.145, 5, 9, hairHex, { yaw: headYaw });
        for (const side of [-0.088, 0.088]) {
          const [sdX, sdY] = hpt(0.005, side);
          this.addCapsule(sdX, sdY, headCz + 0.04, sdX, sdY, headCz - 0.14, 0.036, 0.028, 6, hairHex);
        }
      } else if (style === 2) {
        this.addEllipsoid(pelX - hcy * 0.012, pelY - hsy * 0.012, headCz + 0.048, 0.100, 0.094, 0.076, 5, 9, hairHex, { yaw: headYaw });
        const [bnX, bnY] = hpt(-0.045, 0);
        this.addEllipsoid(bnX, bnY, headCz + 0.135, 0.052, 0.052, 0.048, 4, 8, hairHex);
      } else if (style === 3) {
        this.addEllipsoid(pelX - hcy * 0.012, pelY - hsy * 0.012, headCz + 0.056, 0.099, 0.092, 0.068, 5, 9, hairHex, { yaw: headYaw });
      } else if (style === 4) {
        this.addEllipsoid(pelX - hcy * 0.012, pelY - hsy * 0.012, headCz + 0.048, 0.100, 0.094, 0.076, 5, 9, hairHex, { yaw: headYaw });
        const [p0X, p0Y] = hpt(-0.095, 0);
        const [p1X, p1Y] = hpt(-0.145, 0);
        this.addCapsule(p0X, p0Y, headCz + 0.05, p1X, p1Y, headCz - 0.09, 0.038, 0.020, 6, hairHex);
      } else if (style === 5) {
        const hijabCols = ['#d8a7b1', '#7f1d1d', '#1e3a5f', '#4d6b57', '#d6c2a5'];
        const hijabHex = hijabCols[styleSeed % hijabCols.length];
        this.addEllipsoid(pelX - hcy * 0.016, pelY - hsy * 0.016, headCz + 0.012, 0.106, 0.105, 0.118, 6, 10, hijabHex, { yaw: headYaw });
        this.addEllipsoid(pelX, pelY, hop + 0.675, 0.108, 0.132, 0.062, 5, 9, hijabHex, { yaw: torsoYaw });
      } else if (style === 6) {
        const turbCols = ['#7f1d1d', '#1e293b', '#1e3a5f', '#b45309'];
        const turbHex = turbCols[styleSeed % turbCols.length];
        this.addEllipsoid(pelX, pelY, headCz + 0.078, 0.115, 0.112, 0.088, 6, 10, turbHex, { yaw: headYaw });
        this.addEllipsoid(pelX + hcy * 0.025, pelY + hsy * 0.025, headCz + 0.065, 0.105, 0.108, 0.052, 5, 9, turbHex, { yaw: headYaw, tilt: 0.22 });
      } else {
        this.addEllipsoid(pelX - hcy * 0.018, pelY - hsy * 0.018, headCz + 0.048, 0.112, 0.114, 0.092, 5, 9, hairHex, { yaw: headYaw });
        for (const side of [-0.096, 0.096]) {
          const [clX, clY] = hpt(-0.025, side);
          this.addEllipsoid(clX, clY, headCz - 0.022, 0.058, 0.048, 0.088, 5, 8, hairHex, { yaw: headYaw });
        }
        const [bkX, bkY] = hpt(-0.065, 0);
        this.addEllipsoid(bkX, bkY, headCz - 0.025, 0.068, 0.108, 0.098, 5, 8, hairHex, { yaw: headYaw });
      }

      return rightHandAnchor;
    }

    /**
     * True 3D Catenary Dog Leash connecting owner's animated right hand directly to dog's animated collar,
     * complete with natural gravity sag, walking bounce sway, and brass snap clasp.
     */
    addLeash(handPt, collarPt, elapsed, seed = 0, colorHex = '#5a3a22') {
      if (!handPt || !collarPt) return;
      const dx = collarPt[0] - handPt[0];
      const dy = collarPt[1] - handPt[1];
      const dz = collarPt[2] - handPt[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 0.04 || dist > 2.8) return;

      const sag = Math.max(0.022, Math.min(0.18, 0.21 - dist * 0.085));
      const sway = Math.sin(elapsed * 5.0 + seed) * 0.014;
      const perpLen = Math.hypot(dx, dy) || 1;
      const px = -dy / perpLen;
      const py = dx / perpLen;
      const segs = 6;
      let prev = handPt;
      for (let i = 1; i <= segs; i++) {
        const t = i / segs;
        const arch = 4 * t * (1 - t); // Parabolic catenary weight curve (0 at ends, 1 at midpoint)
        const cur = [
          handPt[0] + dx * t + px * sway * arch,
          handPt[1] + dy * t + py * sway * arch,
          Math.max(0.03, handPt[2] + dz * t - sag * arch)
        ];
        this.addCapsule(prev[0], prev[1], prev[2], cur[0], cur[1], cur[2], 0.011, 0.011, 5, colorHex, { capEnds: false });
        prev = cur;
      }
      // Small brass snap clasp right at the dog's collar D-ring
      this.addEllipsoid(collarPt[0], collarPt[1], collarPt[2], 0.016, 0.016, 0.016, 3, 5, '#eab308', { topColor: '#fef08a' });
    }

    // Continuous swept 3D molded fiberglass U-trough playground slide chute (smooth per-vertex normals,
    // rolled outer lips, flared exit scoop, and closed underside shell — zero blocky disconnected boxes!)
    addSculptedSlideChute(samplePtFn, steps, baseHalfW, baseWallH, colorHex, alpha = 1, matIdx = MAT.PLAIN, floorColorHex = null, floorMatIdx = matIdx) {
      const rgb = hexToRgb(colorHex);
      const underRgb = rgb.map((c) => c * 0.82);
      const floorRgb = floorColorHex ? hexToRgb(floorColorHex) : rgb;
      const rings = [];
      const norms = [];
      const uvs = [];
      const [u0, v0, u1, v1] = matUV(matIdx);
      const [fu0, fv0, fu1, fv1] = matUV(floorMatIdx);

      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        const p = samplePtFn(f);
        const pPrev = samplePtFn(Math.max(0, f - 0.02));
        const pNext = samplePtFn(Math.min(1, f + 0.02));
        let tx = pNext[0] - pPrev[0];
        let ty = pNext[1] - pPrev[1];
        const tLen = Math.hypot(tx, ty) || 1;
        tx /= tLen;
        ty /= tLen;
        const rx = ty;
        const ry = -tx;

        const flare = f > 0.76 ? Math.pow((f - 0.76) / 0.24, 1.45) : 0;
        const hw = baseHalfW * (1 + flare * 0.44);
        const wh = baseWallH * (1 + flare * 0.14);

        const profile = [
          [-hw - 0.055, wh * 0.52, -0.92, -0.38],
          [-hw - 0.020, wh, -0.52, 0.85],
          [-hw + 0.048, wh * 0.26, 0.76, 0.65],
          [0, 0, 0, 1.0],
          [hw - 0.048, wh * 0.26, -0.76, 0.65],
          [hw + 0.020, wh, 0.52, 0.85],
          [hw + 0.055, wh * 0.52, 0.92, -0.38],
          [0, -0.105, 0, -1.0]
        ];

        const rPts = [];
        const rNrms = [];
        for (const [lat, up, nl, nu] of profile) {
          rPts.push([p[0] + rx * lat, p[1] + ry * lat, p[2] + up]);
          const nx = rx * nl;
          const ny = ry * nl;
          const nz = nu;
          const nLen = Math.hypot(nx, ny, nz) || 1;
          rNrms.push([nx / nLen, ny / nLen, nz / nLen]);
        }
        rings.push(rPts);
        norms.push(rNrms);
        uvs.push([u0 + (u1 - u0) * f, fu0 + (fu1 - fu0) * f]);
      }

      const nProf = 8;
      for (let i = 0; i < steps; i++) {
        const r0 = rings[i], r1 = rings[i + 1];
        const n0 = norms[i], n1 = norms[i + 1];
        const ua = uvs[i][0], ub = uvs[i + 1][0];
        const fua = uvs[i][1], fub = uvs[i + 1][1];
        for (let k = 0; k < nProf; k++) {
          const nk = (k + 1) % nProf;
          const isFloor = (k === 2 || k === 3);
          const col = isFloor ? floorRgb : ((k === 6 || k === 7) ? underRgb : rgb);
          const qa = isFloor ? fua : ua;
          const qb = isFloor ? fub : ub;
          const qv0 = isFloor ? fv0 : v0;
          const qv1 = isFloor ? fv1 : v1;
          this.pushSmoothQuadUV(
            r0[k], r0[nk], r1[nk], r1[k],
            n0[k], n0[nk], n1[nk], n1[k],
            [qa, qv0], [qa, qv1], [qb, qv1], [qb, qv0],
            col, alpha
          );
        }
      }

      // Close sculpted exit lip cap smoothly
      const endR = rings[steps];
      const endP = samplePtFn(1);
      const endPrev = samplePtFn(0.96);
      const etx = endP[0] - endPrev[0], ety = endP[1] - endPrev[1];
      const etLen = Math.hypot(etx, ety) || 1;
      const capN = [etx / etLen, ety / etLen, 0.15];
      const tipCenter = [endP[0] + (etx / etLen) * 0.04, endP[1] + (ety / etLen) * 0.04, endP[2] + 0.02];
      const cUv = [u1, (v0 + v1) * 0.5];
      for (let k = 0; k < nProf; k++) {
        const nk = (k + 1) % nProf;
        this.pushSmoothTri(endR[k], endR[nk], tipCenter, capN, capN, capN, cUv, cUv, cUv, rgb, alpha);
      }
    }
  }

  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec2 aUv;
    attribute vec4 aCol;
    uniform mat4 uViewProj;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec2 vUv;
    varying vec4 vCol;
    void main() {
      vNormal = aNorm;
      vWorldPos = aPos;
      vUv = aUv;
      vCol = aCol;
      gl_Position = uViewProj * vec4(aPos, 1.0);
    }
  `;

  const FS_SRC = `
    precision mediump float;
    uniform sampler2D uAtlas;
    uniform vec3 uSunDir;
    uniform vec3 uViewDir;
    uniform vec3 uWarmTint;
    uniform vec2 uFocusPos;
    uniform vec3 uFogColor;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec2 vUv;
    varying vec4 vCol;
    void main() {
      vec4 tex = texture2D(uAtlas, vUv);
      vec3 n = normalize(vNormal);
      // Natural sunlit wrap diffuse (warm realistic skin/fur/foliage/fiberglass falloff)
      float rawNdotL = dot(n, uSunDir);
      float ndotl = max(rawNdotL, 0.0);
      float wrapDiff = clamp((rawNdotL + 0.30) / 1.30, 0.0, 1.0);
      // Sky-to-earth hemisphere bounce lighting
      float hemi = clamp(n.z * 0.5 + 0.5, 0.0, 1.0);
      vec3 hemiCol = mix(vec3(0.95, 0.91, 0.82), vec3(0.96, 1.00, 1.07), hemi);
      // Subtle ground-contact ambient occlusion
      float groundAo = mix(0.86, 1.0, clamp((vWorldPos.z + 0.02) * 1.7, 0.0, 1.0));
      float light = (0.36 + hemi * 0.24 + mix(wrapDiff, ndotl, 0.55) * 0.52) * groundAo;
      // Per-fragment Blinn-Phong specular gloss + sunlit Fresnel rim light
      vec3 halfVec = normalize(uSunDir + uViewDir);
      float spec = pow(max(dot(n, halfVec), 0.0), 34.0) * 0.24;
      float fresnel = pow(1.0 - max(dot(n, uViewDir), 0.0), 3.0) * 0.13 * (0.4 + 0.6 * hemi);
      vec3 lit = (tex.rgb * vCol.rgb) * light * hemiCol * uWarmTint;
      vec3 rgb = clamp(lit + vec3(spec * uWarmTint.r, spec * uWarmTint.g, spec * uWarmTint.b) + vec3(fresnel * 0.95, fresnel * 0.98, fresnel * 1.02), 0.0, 1.0);
      // Natural sunlit aerial perspective haze on distant surrounding hills, cottages, lake & towers
      float distFromFocus = length(vWorldPos.xy - uFocusPos);
      float fogAmt = smoothstep(24.0, 68.0, distFromFocus) * 0.42;
      rgb = mix(rgb, uFogColor, fogAmt);
      gl_FragColor = vec4(rgb, vCol.a * tex.a);
    }
  `;

  // Fast 256-entry sRGB -> Linear LUT for Three.js vertex colors under sRGBEncoding + ACESFilmic
  const SRGB_TO_LIN = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    SRGB_TO_LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function srgbToLin(c) {
    const idx = c <= 0 ? 0 : c >= 1 ? 255 : (c * 255 + 0.5) | 0;
    return SRGB_TO_LIN[idx];
  }

  class ParkWebGLRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ready = false;
      this.useThree = false;
      // Split geometry into cached static VBOs (rebuilt only on park layout/weather change) and fast dynamic VBOs
      this.staticOpaque = new MeshBatch(75000);
      this.staticTrans = new MeshBatch(10000);
      this.opaque = new MeshBatch(48000);
      this.translucent = new MeshBatch(10000);
      this.lastStaticKey = '';
      this.staticOpaqueCount = 0;
      this.staticTransCount = 0;
      this.cachedGrassTufts = [];
      this.initGL();
    }

    initGL() {
      if (typeof window !== 'undefined' && window.THREE && B.ThreeCharacterSystem) {
        if (this.initThree(window.THREE)) return;
      }
      this.initRawGL();
    }

    initThree(THREE) {
      try {
        const renderer = new THREE.WebGLRenderer({
          canvas: this.canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
          preserveDrawingBuffer: true
        });
        renderer.setPixelRatio(1);
        renderer.setClearColor(0x000000, 0);
        renderer.outputEncoding = THREE.sRGBEncoding;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.04;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 1.0, 140.0);
        camera.up.set(0, 1, 0);

        // Realistic Daylight PBR Lighting Rig (soft sky/earth hemisphere + shadow-casting sun + cool fill)
        const hemiLight = new THREE.HemisphereLight(0xdcedff, 0x6f6650, 0.78);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xfff5e4, 1.32);
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.width = 2048;
        sunLight.shadow.mapSize.height = 2048;
        sunLight.shadow.camera.near = 2.0;
        sunLight.shadow.camera.far = 68.0;
        const sc = 17.5;
        sunLight.shadow.camera.left = -sc;
        sunLight.shadow.camera.right = sc;
        sunLight.shadow.camera.top = sc;
        sunLight.shadow.camera.bottom = -sc;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.025;
        scene.add(sunLight);
        scene.add(sunLight.target);

        const fillLight = new THREE.DirectionalLight(0xbcd8f5, 0.28);
        fillLight.position.set(16, 14, 18);
        scene.add(fillLight);

        const fog = new THREE.Fog(0xc9e5db, 28, 78);
        scene.fog = fog;

        // Upload high-res park material atlas into a Three.js CanvasTexture (flipY=false matches our UVs 1:1)
        const maxTex = renderer.capabilities.maxTextureSize || 2048;
        const atlasCanvas = createMaterialAtlasCanvas(maxTex >= 4096 ? 4096 : 2048);
        this.atlasCanvas = atlasCanvas;
        const atlasTex = new THREE.CanvasTexture(atlasCanvas);
        atlasTex.flipY = false;
        atlasTex.encoding = THREE.sRGBEncoding;
        atlasTex.minFilter = THREE.LinearMipmapLinearFilter;
        atlasTex.magFilter = THREE.LinearFilter;
        atlasTex.wrapS = THREE.ClampToEdgeWrapping;
        atlasTex.wrapT = THREE.ClampToEdgeWrapping;
        atlasTex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 4);
        loadPhotorealisticTextures(atlasCanvas, () => {
          atlasTex.needsUpdate = true;
        });

        // Matte PBR World Material (strips plastic vinyl shine from grass, dirt, wood, brick, trees & cottages!)
        const worldOpaqueMat = new THREE.MeshStandardMaterial({
          map: atlasTex,
          vertexColors: true,
          roughness: 0.88,
          metalness: 0.02,
          side: THREE.DoubleSide
        });

        // Translucent Water / Smart Glass / Spray Material
        const worldTransMat = new THREE.MeshStandardMaterial({
          map: atlasTex,
          vertexColors: true,
          transparent: true,
          depthWrite: false,
          roughness: 0.18,
          metalness: 0.06,
          side: THREE.DoubleSide
        });

        const makeBatchMesh = (initialCap, mat, isOpaque, hasAlpha) => {
          const geo = new THREE.BufferGeometry();
          const pos = new Float32Array(initialCap * 3);
          const nrm = new Float32Array(initialCap * 3);
          const uv = new Float32Array(initialCap * 2);
          const col = new Float32Array(initialCap * (hasAlpha ? 4 : 3));
          geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
          geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
          geo.setAttribute('color', new THREE.BufferAttribute(col, hasAlpha ? 4 : 3));
          geo.setDrawRange(0, 0);
          const mesh = new THREE.Mesh(geo, mat);
          mesh.frustumCulled = false;
          mesh.castShadow = isOpaque;
          mesh.receiveShadow = isOpaque;
          scene.add(mesh);
          return { mesh, geo, cap: initialCap, hasAlpha };
        };

        this.THREE = THREE;
        this.threeRenderer = renderer;
        this.scene = scene;
        this.camera = camera;
        this.hemiLight = hemiLight;
        this.sunLight = sunLight;
        this.fillLight = fillLight;
        this.fog = fog;
        this.atlasTex = atlasTex;
        this.staticOpaqueSlot = makeBatchMesh(75000, worldOpaqueMat, true, false);
        this.staticTransSlot = makeBatchMesh(10000, worldTransMat, false, true);
        this.dynOpaqueSlot = makeBatchMesh(32000, worldOpaqueMat, true, false);
        this.dynTransSlot = makeBatchMesh(10000, worldTransMat, false, true);
        this.charSys = new B.ThreeCharacterSystem(THREE, scene);
        this._lastPw = 0;
        this._lastPh = 0;
        this.useThree = true;
        this.ready = true;
        return true;
      } catch (err) {
        console.warn('Three.js init fallback:', err);
        this.useThree = false;
        return false;
      }
    }

    syncBatchToThreeSlot(batch, slot) {
      const n = batch.vertCount;
      const geo = slot.geo;
      if (n === 0) {
        geo.setDrawRange(0, 0);
        slot.mesh.visible = false;
        return;
      }
      slot.mesh.visible = true;
      const THREE = this.THREE;
      const colStride = slot.hasAlpha ? 4 : 3;
      if (n > slot.cap) {
        let nextCap = slot.cap * 2;
        while (nextCap < n) nextCap *= 2;
        slot.cap = nextCap;
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nextCap * 3), 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nextCap * 3), 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nextCap * 2), 2));
        geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nextCap * colStride), colStride));
      }
      const src = batch.data;
      const posAttr = geo.attributes.position;
      const nrmAttr = geo.attributes.normal;
      const uvAttr = geo.attributes.uv;
      const colAttr = geo.attributes.color;
      const pos = posAttr.array;
      const nrm = nrmAttr.array;
      const uv = uvAttr.array;
      const col = colAttr.array;

      // Convert Barkitect Z-up (wx, wy, wz) -> Three.js Y-up (X=wx, Y=wz, Z=wy) + sRGB->Linear vertex colors.
      // Swapping Y and Z is a reflection (det = -1), so swap vertices 1 & 2 of every triangle (v0, v2, v1)
      // to restore outward CCW front-facing winding for PBR normals and shadow bias!
      const triVerts = Math.floor(n / 3) * 3;
      const copyVert = (srcIdx, dstIdx) => {
        const s = srcIdx * FLOATS_PER_VERT;
        const p3 = dstIdx * 3;
        const p2 = dstIdx * 2;
        pos[p3]     = src[s];     pos[p3 + 1] = src[s + 2]; pos[p3 + 2] = src[s + 1];
        nrm[p3]     = src[s + 3]; nrm[p3 + 1] = src[s + 5]; nrm[p3 + 2] = src[s + 4];
        uv[p2]      = src[s + 6]; uv[p2 + 1]  = src[s + 7];
        if (slot.hasAlpha) {
          const pc = dstIdx * 4;
          col[pc]     = srgbToLin(src[s + 8]);
          col[pc + 1] = srgbToLin(src[s + 9]);
          col[pc + 2] = srgbToLin(src[s + 10]);
          col[pc + 3] = src[s + 11];
        } else {
          const pc = dstIdx * 3;
          col[pc]     = srgbToLin(src[s + 8]);
          col[pc + 1] = srgbToLin(src[s + 9]);
          col[pc + 2] = srgbToLin(src[s + 10]);
        }
      };
      for (let i = 0; i < triVerts; i += 3) {
        copyVert(i, i);
        copyVert(i + 2, i + 1);
        copyVert(i + 1, i + 2);
      }
      posAttr.needsUpdate = true;
      nrmAttr.needsUpdate = true;
      uvAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      geo.setDrawRange(0, triVerts);
    }

    syncThreeCamera(cam, W, H) {
      const yawRad = ((cam.rotationDegrees || 0) * Math.PI) / 180;
      const cy = Math.cos(yawRad);
      const sy = Math.sin(yawRad);
      const pitchRad = (IsoMath.clampPitch(cam.pitchDegrees) * Math.PI) / 180;
      const sinP = Math.sin(pitchRad);
      const cosP = Math.cos(pitchRad);
      const SQRT1_2 = 0.70710678;
      const vx = (cy + sy) * SQRT1_2;
      const vy = (cy - sy) * SQRT1_2;

      const [focusX, focusY] = IsoMath.cameraFocusWorld(cam);
      const dist = IsoMath.CAMERA_DIST;
      const focal = dist * IsoMath.BASE_3D_SCALE * (cam.zoom || 1);

      const camera = this.camera;
      camera.fov = (2 * Math.atan((H * 0.5) / focal) * 180) / Math.PI;
      camera.aspect = W / Math.max(1, H);
      camera.near = 1.0;
      camera.far = 140.0;
      camera.position.set(
        focusX + dist * cosP * vx,
        dist * sinP,
        focusY + dist * cosP * vy
      );
      camera.lookAt(focusX, 0, focusY);
      camera.updateProjectionMatrix();
      return [focusX, focusY];
    }

    initRawGL() {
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
        this.uViewDir = gl.getUniformLocation(prog, 'uViewDir');
        this.uWarmTint = gl.getUniformLocation(prog, 'uWarmTint');
        this.uFocusPos = gl.getUniformLocation(prog, 'uFocusPos');
        this.uFogColor = gl.getUniformLocation(prog, 'uFogColor');
        this.uAtlas = gl.getUniformLocation(prog, 'uAtlas');

        const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048;
        const atlasCanvas = createMaterialAtlasCanvas(maxTex >= 4096 ? 4096 : 2048);
        this.atlasCanvas = atlasCanvas;
        const tex = gl.createTexture();
        this.atlasTex = tex;
        this.anisoExt = gl.getExtension('EXT_texture_filter_anisotropic') ||
          gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
          gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
        this.uploadAtlasTexture();
        loadPhotorealisticTextures(atlasCanvas, () => this.uploadAtlasTexture());

        this.staticOpaqueVbo = gl.createBuffer();
        this.staticTransVbo = gl.createBuffer();
        this.dynOpaqueVbo = gl.createBuffer();
        this.dynTransVbo = gl.createBuffer();
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        this.ready = true;
      } catch (_) {
        this.ready = false;
      }
    }

    uploadAtlasTexture() {
      const gl = this.gl;
      if (!gl || !this.atlasTex || !this.atlasCanvas) return;
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.atlasCanvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (this.anisoExt) {
        const maxAniso = gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 4;
        gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, maxAniso));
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
      const rot = normalizeStructureRotation(s.rotation);
      const w = (rot % 2 === 0) ? def.w : def.h;
      const h = (rot % 2 === 0) ? def.h : def.w;
      const x0 = s.x, y0 = s.y;
      const cx = x0 + w * 0.5, cy = y0 + h * 0.5;
      const tier = s.tier || 1;
      const tAcc = TIER_ACCENTS[(tier - 1) % TIER_ACCENTS.length];
      const prim = def.swatch || '#4ade80';
      const rotYaw = rot * Math.PI * 0.5;
      const rotLocal = (lx, ly) => {
        const [rx, ry] = rotateLocalOffset(lx, ly, rot);
        return [cx + rx, cy + ry];
      };

      // Soft ambient occlusion under every structure (lighter when Three.js real shadow map is active)
      if (alpha > 0.9) {
        trans.addCastShadow(cx + 0.06, cy + 0.06, w * 0.50, h * 0.50, this.useThree ? 0.10 : 0.20, 0.034);
      }

      const addRider = (rider, fx, fy, zBase, yaw, scaleMul = 1.14, isSitting = true, isMoving = false) => {
        const sc = (rider.dogSize === 'SMALL' ? 0.84 : 1.14) * scaleMul;
        if (this.useThree && this.charSys) {
          this.charSys.syncDog(
            `dog_${rider.id}`,
            {
              seed: hashStr(rider.id),
              coatIdx: rider.coatIdx || 0,
              breed: rider.breed || rider.dogBreed || '',
              perkedEars: !!rider.perkedEars
            },
            fx, fy, zBase, yaw, sc,
            rider.animPhase || 0, elapsed, isMoving, true, false, isSitting
          );
          return;
        }
        const coat = DOG_COATS[rider.coatIdx % DOG_COATS.length];
        const accent = DOG_ACCENTS[rider.coatIdx % DOG_ACCENTS.length];
        batch.addDog(
          fx, fy, zBase, yaw, coat, accent, sc,
          rider.animPhase || 0, elapsed, isMoving, true,
          !!rider.perkedEars, null, rider.breed || rider.dogBreed || '',
          false, isSitting, hashStr(rider.id)
        );
      };

      switch (s.type) {
        case 'WATER_BOWL': {
          // Sculpted round dressed-stone park fountain with smooth torus rim, shimmering water pool & arched bronze spout
          const rimCol = tier >= 4 ? '#f5efe6' : '#cbd5e1';
          batch.addCylinder(cx, cy, 0, 0.46, 0.44, 0.09, 14, rimCol, '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.08, 0.36, 0.38, 0.16, 14, rimCol, '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addTorus(cx, cy, 0.24, 0.35, 0.048, 16, 8, '#f1f5f9', { mat: MAT.STONE, alpha });
          batch.addCylinder(cx, cy, 0.19, 0.31, 0.31, 0.05, 14, '#0284c7', '#38bdf8', elapsed * 0.2, alpha, MAT.WATER);
          batch.addCylinder(cx, cy, 0.22, 0.075, 0.055, 0.18 + (tier >= 2 ? 0.10 : 0), 10, '#92400e', '#d97706', 0, alpha);
          batch.addEllipsoid(cx, cy, 0.40 + (tier >= 2 ? 0.10 : 0), 0.065, 0.065, 0.045, 5, 8, '#eab308', { topColor: '#fef08a', alpha });
          if (tier >= 2) {
            const jetH = 0.16 + Math.abs(Math.sin(elapsed * 4.2 + s.x)) * 0.10;
            trans.addCylinder(cx, cy, 0.48, 0.025, 0.065, jetH, 8, '#7dd3fc', '#ffffff', 0, 0.72 * alpha);
          }
          break;
        }
        case 'BENCH': {
          // Sculpted wrought-iron curved legs/armrests + rounded slatted cedar bench + octagonal umbrella canopy at tier 2+ (4-way rotated)
          for (const side of [-0.30, 0.30]) {
            const [bx, by] = rotLocal(side, -0.14);
            const [fx, fy] = rotLocal(side, 0.14);
            batch.addCapsule(bx, by, 0, bx, by, 0.36, 0.026, 0.024, 6, '#1e293b', { alpha });
            batch.addCapsule(fx, fy, 0, fx, fy, 0.34, 0.026, 0.024, 6, '#1e293b', { alpha });
            batch.addCapsule(bx, by, 0.35, fx, fy, 0.33, 0.024, 0.022, 6, '#334155', { alpha });
          }
          for (const slY of [-0.08, 0.0, 0.08]) {
            const [s0x, s0y] = rotLocal(-0.34, slY);
            const [s1x, s1y] = rotLocal(0.34, slY);
            batch.addCapsule(s0x, s0y, 0.22, s1x, s1y, 0.22, 0.036, 0.036, 6, '#b45309', { mat: MAT.WOOD, alpha });
          }
          const [b0x, b0y] = rotLocal(-0.34, -0.15);
          const [b1x, b1y] = rotLocal(0.34, -0.15);
          for (const slZ of [0.32, 0.42, 0.51]) {
            batch.addCapsule(b0x, b0y, slZ, b1x, b1y, slZ, 0.034, 0.034, 6, '#92400e', { mat: MAT.WOOD, alpha });
          }
          if (tier >= 2) {
            const rh = tier >= 4 ? 1.28 : 1.12;
            const umbBase = tier >= 4 ? '#f9a8d4' : '#fde68a';
            const umbTop = tier >= 4 ? '#fef08a' : '#fbf7ee';
            const [px, py] = rotLocal(0, -0.06);
            batch.addCylinder(px, py, 0.22, 0.036, 0.030, rh - 0.20, 8, '#475569', '#64748b', 0, alpha);
            batch.addCone(cx, cy, rh, 0.64, 0.27, 10, umbBase, umbTop, 0.2 + rotYaw, alpha, MAT.AWNING_RED);
            batch.addEllipsoid(cx, cy, rh + 0.28, 0.055, 0.055, 0.055, 4, 7, '#f4b942', { alpha });
          }
          break;
        }
        case 'WASTE_STATION':
        case 'POOP_STATION': {
          // Cylindrical emerald steel park waste kiosk + tier-colored domed cap (lavender at T5) + 4-way rotated bag dispenser
          const capCol = tier >= 5 ? '#c084fc' : tier === 4 ? '#38bdf8' : tier === 3 ? '#f4b942' : '#cbd5e1';
          const capTop = tier >= 5 ? '#e9d5ff' : '#fef08a';
          batch.addCylinder(cx, cy, 0, 0.32, 0.30, 0.08, 12, '#64748b', '#94a3b8', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.08, 0.23, 0.23, 0.64, 12, '#166534', '#15803d', 0, alpha);
          batch.addTorus(cx, cy, 0.72, 0.23, 0.035, 12, 6, capCol, { alpha });
          batch.addEllipsoid(cx, cy, 0.75, 0.24, 0.24, 0.13, 5, 10, capCol, { topColor: capTop, alpha });
          const [d0x, d0y] = rotLocal(0.23, -0.08);
          const [d1x, d1y] = rotLocal(0.23, 0.08);
          batch.addCapsule(d0x, d0y, 0.46, d1x, d1y, 0.46, 0.04, 0.04, 6, '#e2e8f0', { alpha });
          break;
        }
        case 'TREAT_STAND': {
          // Octagonal cedar Barkery Kiosk + turned timber posts + scalloped red/cream dome canopy + 4-way rotated glass treat jars
          batch.addCylinder(cx, cy, 0, 0.50, 0.48, 0.10, 12, '#94a3b8', '#cbd5e1', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.10, 0.42, 0.44, 0.66, 10, '#92400e', '#f5deb3', rotYaw, alpha, MAT.WOOD);
          batch.addTorus(cx, cy, 0.76, 0.44, 0.038, 12, 6, '#fde68a', { mat: MAT.WOOD, alpha });
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25 + rotYaw;
            batch.addCylinder(cx + Math.cos(a) * 0.34, cy + Math.sin(a) * 0.34, 0.76, 0.032, 0.028, 0.48, 7, '#78350f', '#92400e', 0, alpha, MAT.WOOD);
          }
          // Treat jars on counter front
          const [j0x, j0y] = rotLocal(-0.12, 0.12);
          const [j1x, j1y] = rotLocal(0.12, 0.12);
          trans.addCylinder(j0x, j0y, 0.78, 0.055, 0.055, 0.14, 8, '#fef3c7', '#ffffff', 0, 0.72 * alpha);
          trans.addCylinder(j1x, j1y, 0.78, 0.055, 0.055, 0.14, 8, '#fde68a', '#ffffff', 0, 0.72 * alpha);
          batch.addCylinder(cx, cy, 1.20, 0.56, 0.54, 0.12, 12, '#ffffff', '#ef4444', rotYaw, alpha, MAT.AWNING_RED);
          batch.addCone(cx, cy, 1.32, 0.56, 0.34, 12, '#ef4444', '#fbf7ee', rotYaw, alpha);
          batch.addEllipsoid(cx, cy, 1.67, 0.06, 0.06, 0.06, 4, 7, '#f4b942', { alpha });
          break;
        }
        case 'COFFEE_CART': {
          // Sculpted artisan espresso cart with spoked wood wheels, rounded cedar bar, arched cafe awning & steaming Puppuccino cup
          const longSpan = Math.max(w, h);
          const shortSpan = Math.min(w, h);
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.09, '#94a3b8', { topColor: '#cbd5e1', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.16, w - 0.30, h - 0.24, 0.64, '#78350f', { topColor: '#e5d5c0', mat: MAT.WOOD, alpha });
          // Spoked wooden cart wheels along the long side (aligned with rotation)
          for (const lu of [-(longSpan * 0.5 - 0.34), (longSpan * 0.5 - 0.34)]) {
            const [w0x, w0y] = rotLocal(lu, shortSpan * 0.5 - 0.10);
            const [w1x, w1y] = rotLocal(lu, -(shortSpan * 0.5 - 0.10));
            batch.addTorus(w0x, w0y, 0.22, 0.16, 0.028, 12, 6, '#451a03', { mat: MAT.WOOD, alpha });
            batch.addTorus(w1x, w1y, 0.22, 0.16, 0.028, 12, 6, '#451a03', { mat: MAT.WOOD, alpha });
          }
          for (const [px, py] of [[0.22, 0.18], [w - 0.22, 0.18], [0.22, h - 0.18], [w - 0.22, h - 0.18]]) {
            batch.addCylinder(x0 + px, y0 + py, 0.80, 0.032, 0.028, 0.50, 7, '#451a03', '#78350f', 0, alpha, MAT.WOOD);
          }
          // Curved arched canopy over cart
          batch.addEllipsoid(cx, cy, 1.32, w * 0.50, h * 0.52, 0.22, 6, 12, '#15803d', { topColor: '#22c55e', mat: MAT.AWNING_GREEN, alpha });
          batch.addCylinder(cx, cy, 1.52, 0.14, 0.17, 0.26, 12, '#fbf7ee', '#78350f', 0, alpha);
          const [hx, hy] = rotLocal(0.15, 0);
          batch.addTorus(hx, hy, 1.65, 0.06, 0.018, 10, 5, '#fbf7ee', { alpha });
          if (!s.isBroken && alpha > 0.9) {
            for (let k = 0; k < 2; k++) {
              const st = (elapsed * 0.75 + k * 0.5) % 1;
              trans.addEllipsoid(cx + Math.sin(elapsed * 2 + k) * 0.06, cy, 1.82 + st * 0.45, 0.07 + st * 0.06, 0.06 + st * 0.05, 0.05, 4, 7, '#ffffff', { alpha: (1 - st) * 0.48 });
            }
          }
          break;
        }
        case 'DOG_WASH': {
          // Curved glass-and-stone Dog Wash Spa Pavilion with rounded soaking tub, chrome shower arch & floating iridescent bubbles
          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.12, '#cbd5e1', { topColor: '#f1f5f9', mat: MAT.STONE, alpha });
          // Sculpted rounded tub + soapy water
          batch.addCylinder(cx, cy, 0.12, Math.min(w, h) * 0.40, Math.min(w, h) * 0.42, 0.38, 14, '#e0f2fe', '#bae6fd', 0, alpha);
          batch.addTorus(cx, cy, 0.50, Math.min(w, h) * 0.41, 0.045, 16, 8, '#f8fafc', { alpha });
          batch.addCylinder(cx, cy, 0.42, Math.min(w, h) * 0.36, Math.min(w, h) * 0.36, 0.06, 14, '#0284c7', '#38bdf8', elapsed * 0.25, alpha, MAT.WATER);
          // Translucent curved architectural glass enclosure + chrome shower arch
          trans.addCylinder(cx, cy, 0.50, Math.min(w, h) * 0.44, Math.min(w, h) * 0.44, 0.68, 14, '#7dd3fc', '#bae6fd', 0, 0.42 * alpha, MAT.GLASS);
          const archRad = Math.max(w, h) * 0.36;
          batch.addSweptTube((f) => {
            const a = f * Math.PI;
            const [ax, ay] = rotLocal(-Math.cos(a) * archRad, 0);
            return [ax, ay, 0.14 + Math.sin(a) * 1.12];
          }, 12, 0.036, 7, '#cbd5e1', { alpha });
          batch.addEllipsoid(cx, cy, 1.24, w * 0.48, h * 0.48, 0.22, 6, 12, '#0284c7', { topColor: '#38bdf8', mat: MAT.ROOF, alpha });
          if (!s.isBroken && alpha > 0.9) {
            for (let b = 0; b < 4; b++) {
              const bp = (elapsed * 0.65 + b * 0.25) % 1;
              const bx = cx + Math.cos(elapsed * 2 + b * 1.8) * 0.34;
              const by = cy + Math.sin(elapsed * 1.8 + b * 1.5) * 0.20;
              trans.addEllipsoid(bx, by, 1.40 + bp * 0.55, 0.075, 0.075, 0.075, 4, 8, '#e0f2fe', { topColor: '#ffffff', alpha: (1 - bp) * 0.72 });
            }
          }
          break;
        }
        case 'AGILITY_RAMP': {
          // Curved arched cedar & rubber-grip dogwalk bridge with tubular steel guardrails & sprinting dogs (isSitting=false, isMoving=true)
          const rotSwap = h > w;
          const L = Math.max(w, h);
          const peak = 0.72 + tier * 0.06;
          const pt = (u, v) => (rotSwap ? [cx + v, y0 + u] : [x0 + u, cy + v]);
          const archZ = (f) => 0.10 + Math.sin(f * Math.PI) * peak;

          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.08, '#94a3b8', { topColor: '#cbd5e1', mat: MAT.STONE, alpha });
          // Smooth curved deck built from overlapping rounded slats + colored grip zones
          const segs = 14;
          for (let i = 0; i < segs; i++) {
            const f0 = i / segs, f1 = (i + 1) / segs;
            const fm = (f0 + f1) * 0.5;
            const u0 = 0.14 + f0 * (L - 0.28), u1 = 0.14 + f1 * (L - 0.28);
            const [p0x, p0y] = pt(u0, 0);
            const [p1x, p1y] = pt(u1, 0);
            const z0 = archZ(f0), z1 = archZ(f1);
            const segCol = (fm < 0.24 || fm > 0.76) ? '#f59e0b' : prim;
            batch.addBox((p0x + p1x) * 0.5, (p0y + p1y) * 0.5, (z0 + z1) * 0.5 - 0.04,
              rotSwap ? 0.54 : (L - 0.28) / segs + 0.03,
              rotSwap ? (L - 0.28) / segs + 0.03 : 0.54,
              0.08, segCol, { topColor: '#fde68a', mat: MAT.WOOD, alpha });
          }
          // Tubular steel curved side rails + support posts
          for (const sv of [-0.27, 0.27]) {
            batch.addSweptTube((f) => {
              const [rx, ry] = pt(0.14 + f * (L - 0.28), sv);
              return [rx, ry, archZ(f) + 0.14];
            }, 14, 0.022, 6, '#334155', { alpha });
            for (const pf of [0.25, 0.5, 0.75]) {
              const [px, py] = pt(0.14 + pf * (L - 0.28), sv);
              batch.addCylinder(px, py, 0.08, 0.024, 0.024, archZ(pf) + 0.06, 6, '#475569', '#64748b', 0, alpha);
            }
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.72 + idx * 0.5) % 1;
              const [rx, ry] = pt(0.18 + ph * (L - 0.36), 0);
              const rz = archZ(ph) + 0.04;
              addRider(r, rx, ry, rz, rotSwap ? Math.PI * 0.5 : 0, 1.06, false, true);
            });
          }
          break;
        }
        case 'WEAVE_POLES': {
          // Sculpted stone agility runway with domed chrome pole bases, striped flexible weave poles & weaving dogs (running!)
          const rotSwap = h > w;
          const L = Math.max(w, h);
          const pt = (u, v) => (rotSwap ? [cx + v, y0 + u] : [x0 + u, cy + v]);
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.07, '#94a3b8', { topColor: '#e2e8f0', mat: MAT.STONE, alpha });
          const count = 4 + Math.min(2, tier);
          for (let i = 0; i < count; i++) {
            const f = (i + 0.5) / count;
            const [px, py] = pt(0.16 + f * (L - 0.32), 0);
            const sway = Math.sin(elapsed * 3.5 + i * 1.1) * 0.02;
            batch.addEllipsoid(px, py, 0.09, 0.085, 0.085, 0.04, 4, 8, '#334155', { alpha });
            batch.addCapsule(px, py, 0.09, px + sway, py + sway, 0.94, 0.032, 0.026, 8, i % 2 === 0 ? tAcc : '#f8fafc', { alpha });
            batch.addEllipsoid(px + sway, py + sway, 0.95, 0.036, 0.036, 0.036, 4, 7, '#f4b942', { alpha });
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.85 + idx * 0.5) % 1;
              const u = 0.18 + ph * (L - 0.36);
              const v = Math.sin(ph * Math.PI * count) * 0.24;
              const [rx, ry] = pt(u, v);
              const dv = Math.cos(ph * Math.PI * count) * 0.55;
              const yaw = rotSwap ? Math.atan2(1, dv) : Math.atan2(dv, 1);
              addRider(r, rx, ry, 0.08, yaw, 1.04, false, true);
            });
          }
          break;
        }
        case 'BALL_LAUNCHER': {
          // Sculpted cylindrical tennis-ball turret with 4-way rotated barrel, parabolic ball arc & bounding chasing dog!
          batch.addCylinder(cx, cy, 0, 0.42, 0.38, 0.10, 12, '#94a3b8', '#cbd5e1', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.10, 0.28, 0.25, 0.32, 12, '#334155', '#475569', 0, alpha);
          batch.addTorus(cx, cy, 0.42, 0.24, 0.035, 12, 6, tAcc, { alpha });
          batch.addCylinder(cx, cy, 0.42, 0.14, 0.22, 0.34, 12, prim, '#fde047', elapsed * 0.5, alpha);
          const [tipX, tipY] = rotLocal(0.32, 0);
          batch.addCapsule(cx, cy, 0.52, tipX, tipY, 0.72, 0.075, 0.068, 8, '#1e293b', { alpha });
          if (!s.isBroken && alpha > 0.9) {
            const bp = (elapsed * 1.55) % 1;
            const [ballX, ballY] = rotLocal(0.28 + bp * 0.60, 0);
            batch.addEllipsoid(ballX, ballY, 0.72 + Math.sin(bp * Math.PI) * 0.78, 0.065, 0.065, 0.065, 5, 8, '#bef264', { topColor: '#ecfccb' });
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            const leap = Math.abs(Math.sin(elapsed * 4.5)) * 0.24;
            const [dogX, dogY] = rotLocal(0.38, 0.22);
            addRider(activeRiders[0], dogX, dogY, 0.06 + leap, Math.PI + rotYaw, 1.06, false, true);
          }
          break;
        }
        case 'SPLASH_PAD': {
          // Circular tiered stone splash plaza + concentric torus curbing + glistening water + sculpted floral fountain + bounding dogs!
          const rim = tier >= 4 ? '#f5efe6' : '#cbd5e1';
          const rad = Math.min(w, h) * 0.48;
          batch.addCylinder(cx, cy, 0, rad, rad * 0.98, 0.14, 20, rim, '#f1f5f9', 0, alpha, MAT.STONE);
          batch.addTorus(cx, cy, 0.14, rad * 0.92, 0.065, 22, 8, '#e2e8f0', { mat: MAT.STONE, alpha });
          batch.addCylinder(cx, cy, 0.12, rad * 0.86, rad * 0.86, 0.05, 20, '#0284c7', '#38bdf8', elapsed * 0.25, alpha, MAT.WATER);
          // Central sculpted lotus spray pillar
          batch.addCylinder(cx, cy, 0.16, 0.16, 0.11, 0.62, 12, '#64748b', '#94a3b8', 0, alpha, MAT.STONE);
          batch.addTorus(cx, cy, 0.76, 0.15, 0.04, 14, 6, tAcc, { alpha });
          batch.addEllipsoid(cx, cy, 0.82, 0.14, 0.14, 0.09, 5, 10, '#38bdf8', { topColor: '#e0f2fe', alpha });
          if (!s.isBroken) {
            const topJet = 0.28 + Math.abs(Math.sin(elapsed * 5.2)) * 0.20;
            trans.addCylinder(cx, cy, 0.86, 0.035, 0.12, topJet, 8, '#bae6fd', '#ffffff', 0, 0.72 * alpha);
            for (let j = 0; j < 4; j++) {
              const a = (j / 4) * Math.PI * 2 + Math.PI * 0.25;
              const nx = cx + Math.cos(a) * (rad * 0.62);
              const ny = cy + Math.sin(a) * (rad * 0.62);
              const jetH = 0.40 + Math.abs(Math.sin(elapsed * 5 + j * 1.4)) * 0.28;
              trans.addCylinder(nx, ny, 0.17, 0.03, 0.08, jetH, 7, '#7dd3fc', '#ffffff', 0, 0.70 * alpha);
            }
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 3).forEach((r, idx) => {
              const a = elapsed * 1.35 + idx * 2.1;
              const rx = cx + Math.cos(a) * (rad * 0.56);
              const ry = cy + Math.sin(a) * (rad * 0.56);
              addRider(r, rx, ry, 0.18 + Math.abs(Math.sin(elapsed * 5.5 + idx)) * 0.14, a + 1.5, 1.08, false, true);
            });
          }
          break;
        }
        case 'PUPPY_SLIDE': {
          // Real-Life Molded Fiberglass Playground Slide (3x2 / 2x3, all 4 rotations) with SITTING dogs gliding smoothly down the U-trough!
          const rotSwap = rot % 2 === 1;
          const L = Math.max(w, h);
          const S = Math.min(w, h);
          const pt = (u, v) => rotLocal(u - L * 0.5, v - S * 0.5);
          const platH = 1.38 + (tier - 1) * 0.06;
          const chuteCols = ['#ef4444', '#f43f5e', '#f97316', '#0ea5e9', '#c026d3'];
          const railCols = ['#0284c7', '#0ea5e9', '#1d4ed8', '#eab308', '#38bdf8'];
          const chuteCol = chuteCols[(tier - 1) % chuteCols.length];
          const railCol = railCols[(tier - 1) % railCols.length];
          const steelDark = '#1f1c1a';
          const steelTop = '#322d29';

          // 1. Dark rubber mulch / woodchip safety bed + rounded timber landscape edging
          batch.addBox(cx, cy, 0, w - 0.06, h - 0.06, 0.085, '#3b271b', { topColor: '#4a3122', mat: MAT.DIRT, alpha });
          const [cN0, cN1] = [pt(L * 0.5, 0.06), pt(L * 0.5, S - 0.06)];
          const [cW0, cE0] = [pt(0.06, S * 0.5), pt(L - 0.06, S * 0.5)];
          batch.addBox(cN0[0], cN0[1], 0, rotSwap ? 0.08 : L - 0.04, rotSwap ? L - 0.04 : 0.08, 0.11, '#6b4423', { mat: MAT.WOOD, alpha });
          batch.addBox(cN1[0], cN1[1], 0, rotSwap ? 0.08 : L - 0.04, rotSwap ? L - 0.04 : 0.08, 0.11, '#6b4423', { mat: MAT.WOOD, alpha });
          batch.addBox(cW0[0], cW0[1], 0, rotSwap ? S - 0.04 : 0.08, rotSwap ? 0.08 : S - 0.04, 0.11, '#6b4423', { mat: MAT.WOOD, alpha });
          batch.addBox(cE0[0], cE0[1], 0, rotSwap ? S - 0.04 : 0.08, rotSwap ? 0.08 : S - 0.04, 0.11, '#6b4423', { mat: MAT.WOOD, alpha });

          // 2. Dark perforated steel staircase (8 treads + sloped side stringer beams)
          const stairV0 = 0.28, stairV1 = 0.84, stairVc = 0.56;
          const stairU0 = 0.20, stairU1 = 1.08;
          for (let st = 0; st < 8; st++) {
            const frac = (st + 0.5) / 8;
            const su = stairU0 + frac * (stairU1 - stairU0);
            const sz = 0.10 + frac * (platH - 0.16);
            const [tx, ty] = pt(su, stairVc);
            batch.addBox(tx, ty, sz, rotSwap ? 0.54 : 0.13, rotSwap ? 0.13 : 0.54, 0.042, steelDark, { topColor: steelTop, alpha });
          }
          for (const sv of [stairV0, stairV1]) {
            const [s0x, s0y] = pt(stairU0 - 0.03, sv);
            const [s1x, s1y] = pt(stairU1 + 0.02, sv);
            batch.addCapsule(s0x, s0y, 0.10, s1x, s1y, platH - 0.04, 0.042, 0.042, 6, steelDark, { alpha });
          }

          // 3. Elevated dark perforated steel top platform
          const [plX, plY] = pt(1.31, stairVc);
          batch.addBox(plX, plY, platH - 0.085, rotSwap ? 0.62 : 0.54, rotSwap ? 0.54 : 0.62, 0.085, steelDark, { topColor: steelTop, alpha });

          // 4. Tall cobalt-blue powder-coated cylindrical steel support posts
          const postCoords = [[1.08, stairV0], [1.52, stairV0], [1.08, stairV1], [1.52, stairV1]];
          for (const [pu, pv] of postCoords) {
            const [px, py] = pt(pu, pv);
            batch.addCylinder(px, py, 0.07, 0.044, 0.044, platH + 0.48, 8, railCol, '#38bdf8', 0, alpha);
          }

          // 5. Tubular steel stair & deck handrails with vertical pickets
          for (const sv of [stairV0, stairV1]) {
            const [b0x, b0y] = pt(stairU0, sv);
            const [b1x, b1y] = pt(stairU1, sv);
            const [p2x, p2y] = pt(1.52, sv);
            batch.addCapsule(b0x, b0y, 0.08, b0x, b0y, 0.68, 0.026, 0.026, 7, railCol, { alpha });
            batch.addCapsule(b0x, b0y, 0.22, b1x, b1y, platH + 0.04, 0.026, 0.026, 7, railCol, { alpha });
            batch.addCapsule(b0x, b0y, 0.68, b1x, b1y, platH + 0.54, 0.028, 0.028, 7, railCol, { alpha });
            for (let pk = 1; pk <= 6; pk++) {
              const f = pk / 7;
              const [pkX, pkY] = pt(stairU0 + f * (stairU1 - stairU0), sv);
              const zLo = 0.22 + f * (platH - 0.18);
              batch.addCapsule(pkX, pkY, zLo, pkX, pkY, zLo + 0.46, 0.017, 0.017, 6, railCol, { alpha });
            }
            batch.addCapsule(b1x, b1y, platH + 0.04, p2x, p2y, platH + 0.04, 0.024, 0.024, 6, railCol, { alpha });
            batch.addCapsule(b1x, b1y, platH + 0.54, p2x, p2y, platH + 0.54, 0.028, 0.028, 7, railCol, { alpha });
            for (let pk = 1; pk <= 3; pk++) {
              const [pkX, pkY] = pt(1.08 + pk * 0.11, sv);
              batch.addCapsule(pkX, pkY, platH + 0.04, pkX, pkY, platH + 0.54, 0.017, 0.017, 6, railCol, { alpha });
            }
          }

          // 6. Glossy molded fiberglass arched entry hood
          const hoodU = 1.54;
          for (const sv of [stairV0 + 0.04, stairV1 - 0.04]) {
            const [hx, hy] = pt(hoodU, sv);
            batch.addCapsule(hx, hy, platH - 0.02, hx, hy, platH + 0.56, 0.072, 0.068, 8, chuteCol, { alpha });
          }
          batch.addSweptTube((f) => {
            const a = f * Math.PI;
            const [ax, ay] = pt(hoodU + 0.02, stairVc - Math.cos(a) * 0.24);
            return [ax, ay, platH + 0.48 + Math.sin(a) * 0.22];
          }, 10, 0.088, 8, chuteCol, { alpha });

          // 7. Continuous Swept 3D S-Wave Molded Fiberglass U-Trough Chute!
          const slidePt = (f) => {
            const u = 1.55 + f * 0.96 + Math.sin(f * Math.PI * 1.85) * 0.27;
            const v = stairVc + Math.pow(f, 1.15) * 0.94 - Math.sin(f * Math.PI * 2.0) * 0.25;
            const z = 0.40 + (platH - 0.40) * Math.pow(1 - f, 1.28) + Math.sin(f * Math.PI) * 0.07;
            const [wx, wy] = pt(u, v);
            return [wx, wy, z];
          };
          batch.addSculptedSlideChute(slidePt, 24, 0.23, 0.23, chuteCol, alpha);

          // 8. Dark steel mid-chute support strut + Cylindrical Molded Red Exit Pedestal Base
          const [midX, midY, midZ] = slidePt(0.46);
          batch.addCapsule(midX, midY, 0.08, midX, midY, midZ - 0.06, 0.042, 0.036, 7, steelDark, { alpha });
          const [pedX, pedY, pedZ] = slidePt(0.94);
          if (alpha > 0.9) {
            trans.addCastShadow(pedX + 0.06, pedY + 0.06, 0.34, 0.30, 0.30, 0.095);
          }
          batch.addCylinder(pedX, pedY, 0.08, 0.24, 0.21, Math.max(0.24, pedZ - 0.08), 14, chuteCol, chuteCol, 0, alpha);

          // 9. Active 3D visiting dogs SITTING cleanly while sliding down the curved U-trough!
          if (!s.isBroken && alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 4).forEach((rider, idx) => {
              const f = (elapsed * 0.42 + idx / Math.min(4, activeRiders.length) + s.x * 0.17) % 1;
              const [rx, ry, rz] = slidePt(f);
              const [nx, ny] = slidePt(Math.min(1, f + 0.04));
              addRider(rider, rx, ry, rz + 0.03, Math.atan2(ny - ry, nx - rx), 1.10, true, false);
            });
          }
          break;
        }
        case 'BARK_CAROUSEL': {
          // Sculpted 3x3 Ornate Bark Carousel: circular cedar/stone deck + brass torus trims + contoured dog saddle seats + spherical festoon bulbs + SITTING dogs!
          const deckH = 0.30;
          const canopyBottom = 1.98;
          const canopyTop = 2.82 + tier * 0.08;
          const rad = Math.min(w, h) * 0.48;
          const orbitR = Math.min(w, h) * 0.34;
          const spin = s.isBroken ? 0 : elapsed * 1.15 + s.x;

          batch.addCylinder(cx, cy, 0, rad + 0.05, rad + 0.03, 0.09, 20, '#cbd5e1', '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.08, rad, rad * 0.98, deckH - 0.08, 20, '#b45309', '#f5deb3', spin * 0.4, alpha, MAT.WOOD);
          batch.addTorus(cx, cy, deckH, rad * 0.96, 0.038, 22, 6, '#f4b942', { alpha });
          batch.addCylinder(cx, cy, deckH, rad * 0.74, rad * 0.74, 0.03, 18, '#dc2626', '#ef4444', spin * 0.4, alpha);
          batch.addCylinder(cx, cy, deckH, 0.25, 0.21, canopyBottom - deckH, 12, '#d97706', '#f4b942', spin, alpha);
          batch.addTorus(cx, cy, deckH + 0.14, 0.26, 0.045, 14, 6, '#fef08a', { alpha });

          const seatCols = ['#ef4444', '#38bdf8', '#4ade80', '#a855f7', '#f97316', '#ec4899'];
          for (let i = 0; i < 6; i++) {
            const ang = spin + (i * Math.PI * 2) / 6;
            const sx = cx + Math.cos(ang) * orbitR;
            const sy = cy + Math.sin(ang) * orbitR;
            const bob = s.isBroken ? 0 : 0.16 * Math.sin(elapsed * 3.6 + i * 1.1);
            const seatZ = deckH + 0.38 + bob;
            const faceYaw = ang + Math.PI * 0.5;
            batch.addCylinder(sx, sy, deckH, 0.034, 0.034, canopyBottom - deckH, 8, '#f4b942', '#fde047', 0, alpha);
            // Sculpted contoured dog saddle seat + cushioned torus bolster (zero blocky boxes!)
            batch.addEllipsoid(sx, sy, seatZ + 0.04, 0.26, 0.20, 0.085, 5, 10, seatCols[i], { yaw: faceYaw, topColor: '#fbf7ee', alpha });
            batch.addTorus(sx, sy, seatZ + 0.09, 0.21, 0.042, 12, 6, seatCols[i], { alpha });
            if (alpha > 0.9 && activeRiders[i]) {
              addRider(activeRiders[i], sx, sy, seatZ + 0.10, faceYaw, 1.12, true, false);
            }
          }

          // Ornate scalloped circus canopy + glowing spherical festoon bulbs
          const canopyR = Math.min(w, h) * 0.51;
          batch.addCylinder(cx, cy, canopyBottom, canopyR, canopyR, 0.15, 18, '#ffffff', '#fef3c7', spin * 0.25, alpha, MAT.AWNING_RED);
          batch.addTorus(cx, cy, canopyBottom, canopyR, 0.048, 22, 6, '#f4b942', { alpha });
          batch.addCone(cx, cy, canopyBottom + 0.15, canopyR, canopyTop - canopyBottom - 0.15, 18, '#ef4444', '#fbf7ee', spin * 0.25, alpha);
          batch.addCylinder(cx, cy, canopyTop, 0.055, 0.02, 0.38, 8, '#f4b942', '#fef08a', 0, alpha);
          batch.addEllipsoid(cx, cy, canopyTop + 0.40, 0.075, 0.075, 0.075, 5, 8, '#fef08a', { topColor: '#ffffff', alpha });
          for (let i = 0; i < 12; i++) {
            const ba = spin * 0.25 + (i / 12) * Math.PI * 2;
            const bx = cx + Math.cos(ba) * (canopyR + 0.03);
            const by = cy + Math.sin(ba) * (canopyR + 0.03);
            const pulse = 0.78 + 0.22 * Math.sin(elapsed * 4 + i * 0.8);
            batch.addEllipsoid(bx, by, canopyBottom - 0.04, 0.046, 0.046, 0.046, 4, 7, pulse > 0.88 ? '#ffffff' : '#fef08a', { alpha });
          }
          break;
        }
        case 'SPLASH_FLUME': {
          // Sculpted 3x2 Timber Splash Flume (4-way rotated): curved stone lagoon + round timber lift tower + swept U-trough water chute + torus inner-tube rafts + SITTING dogs!
          const flumeH = 1.48 + tier * 0.09;
          const L = Math.max(w, h);
          const S = Math.min(w, h);
          const flumeLocal = (u, v) => rotLocal(u - L * 0.5, v - S * 0.5);
          const radX = w * 0.48, radY = h * 0.47;
          batch.addEllipsoid(cx, cy, 0.06, radX, radY, 0.18, 5, 18, '#cbd5e1', { topColor: '#f1f5f9', mat: MAT.STONE, alpha });
          batch.addCylinder(cx, cy, 0.16, Math.min(w, h) * 0.44, Math.min(w, h) * 0.44, 0.06, 18, '#0284c7', '#38bdf8', elapsed * 0.25, alpha, MAT.WATER);
          // Cylindrical rustic timber lift tower with conical shingle roof
          const [twX, twY] = flumeLocal(0.56, 0.54);
          batch.addCylinder(twX, twY, 0.16, 0.42, 0.38, flumeH - 0.16, 12, '#78350f', '#a16207', 0, alpha, MAT.WOOD);
          for (let p = 0; p < 4; p++) {
            const a = (p / 4) * Math.PI * 2 + Math.PI * 0.25 + rotYaw;
            batch.addCylinder(twX + Math.cos(a) * 0.32, twY + Math.sin(a) * 0.32, flumeH, 0.038, 0.034, 0.44, 7, '#5c280b', '#78350f', 0, alpha, MAT.WOOD);
          }
          batch.addCone(twX, twY, flumeH + 0.42, 0.56, 0.44, 12, '#0284c7', '#38bdf8', 0, alpha, MAT.ROOF);

          const flumePt = (f) => {
            const [wx, wy] = flumeLocal(
              0.62 + f * (L - 1.18) + Math.sin(f * Math.PI) * 0.38,
              0.52 + f * (S - 1.00) - Math.sin(f * Math.PI) * 0.24
            );
            return [wx, wy, flumeH * (1 - f * f) + 0.26];
          };
          // Continuous sculpted U-trough timber flume with sparkling rushing water interior!
          batch.addSculptedSlideChute(flumePt, 20, 0.26, 0.22, '#78350f', alpha, MAT.WOOD, '#38bdf8', MAT.WATER);
          // Timber trestle A-frame supports along the flume
          for (const tf of [0.28, 0.52, 0.76]) {
            const [mx, my, mz] = flumePt(tf);
            batch.addCapsule(mx - 0.16, my - 0.12, 0.16, mx - 0.06, my, mz - 0.06, 0.038, 0.032, 6, '#5c280b', { mat: MAT.WOOD, alpha });
            batch.addCapsule(mx + 0.16, my + 0.12, 0.16, mx + 0.06, my, mz - 0.06, 0.038, 0.032, 6, '#5c280b', { mat: MAT.WOOD, alpha });
          }

          if (!s.isBroken && alpha > 0.9) {
            if (activeRiders.length > 0) {
              activeRiders.slice(0, 3).forEach((rider, idx) => {
                const f = (elapsed * 0.48 + idx / Math.min(3, activeRiders.length) + s.y * 0.19) % 1;
                const [rx, ry, rz] = flumePt(f);
                const [nx, ny] = flumePt(Math.min(1, f + 0.05));
                // Rounded torus inner-tube raft with SITTING dog nestled inside!
                batch.addTorus(rx, ry, rz + 0.09, 0.22, 0.085, 14, 8, '#eab308', { topColor: '#fde047', alpha });
                batch.addCylinder(rx, ry, rz + 0.02, 0.16, 0.16, 0.04, 10, '#ca8a04', '#facc15', 0, alpha);
                addRider(rider, rx, ry, rz + 0.06, Math.atan2(ny - ry, nx - rx), 1.10, true, false);
              });
            } else {
              const [endX, endY] = flumePt(1);
              const bob = Math.sin(elapsed * 2.5) * 0.04;
              batch.addTorus(endX, endY, 0.27 + bob, 0.21, 0.08, 14, 8, '#eab308', { topColor: '#fde047', alpha });
            }
          }
          break;
        }
        case 'PAW_COASTER': {
          // Sculpted 4x3 Grand Paw-Coaster: oval stone plaza + rounded brick boarding station + twin continuous swept tubular steel rails + contoured coaster cars + SITTING dogs!
          const rx = w * 0.40, ry = h * 0.37;
          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.12, '#475569', { topColor: '#64748b', mat: MAT.STONE, alpha });
          // Rounded brick boarding station with scalloped canopy (4-way rotated)
          const [stX, stY] = rotLocal(0.62 - Math.max(w, h) * 0.5, 0.54 - Math.min(w, h) * 0.5);
          batch.addCylinder(stX, stY, 0.12, 0.48, 0.46, 0.64, 12, '#b91c1c', '#fde68a', 0, alpha, MAT.BRICK);
          batch.addCone(stX, stY, 0.76, 0.58, 0.38, 12, tAcc, '#fbf7ee', 0, alpha, MAT.AWNING_RED);

          const trackPt = (ang) => [
            cx + Math.cos(ang) * rx,
            cy + Math.sin(ang) * ry,
            0.58 + 0.68 * ((Math.sin(ang * 2) + 1) * 0.5) + tier * 0.07
          ];
          const offsetTrackPt = (f, lateral) => {
            const ang = f * Math.PI * 2;
            const p = trackPt(ang);
            const pN = trackPt(ang + 0.03);
            let tx = pN[0] - p[0], ty = pN[1] - p[1];
            const len = Math.hypot(tx, ty) || 1;
            tx /= len; ty /= len;
            return [p[0] + ty * lateral, p[1] - tx * lateral, p[2]];
          };

          const railCols = ['#ef4444', '#f97316', '#0ea5e9', '#a855f7', '#f4b942'];
          const railCol = railCols[(tier - 1) % railCols.length];
          // Twin continuous smooth tubular steel rails + central spine tube!
          batch.addSweptTube((f) => offsetTrackPt(f, -0.11), 40, 0.032, 7, railCol, { closed: true, alpha });
          batch.addSweptTube((f) => offsetTrackPt(f,  0.11), 40, 0.032, 7, railCol, { closed: true, alpha });
          batch.addSweptTube((f) => {
            const p = trackPt(f * Math.PI * 2);
            return [p[0], p[1], p[2] - 0.09];
          }, 40, 0.044, 7, '#e2e8f0', { closed: true, alpha });

          // Tubular steel support columns & sleek cross-ties
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2;
            const [ax, ay, az] = trackPt(a);
            const [lx, ly, lz] = offsetTrackPt(i / 24, -0.11);
            const [rx2, ry2, rz2] = offsetTrackPt(i / 24, 0.11);
            batch.addCapsule(lx, ly, lz - 0.02, rx2, ry2, rz2 - 0.02, 0.020, 0.020, 5, '#cbd5e1', { alpha });
            if (i % 2 === 0) {
              batch.addCylinder(ax, ay, 0.12, 0.052, 0.042, Math.max(0.1, az - 0.21), 8, '#94a3b8', '#cbd5e1', 0, alpha);
              batch.addTorus(ax, ay, 0.14, 0.068, 0.024, 8, 5, '#475569', { alpha });
            }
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
                // Sleek sculpted oval open-cockpit coaster car (zero blocky boxes!)
                batch.addEllipsoid(tx, ty, tz + 0.10, cIdx === 0 ? 0.30 : 0.25, 0.20, 0.11, 5, 10, carCols[cIdx], { yaw, topColor: '#f8fafc', alpha });
                batch.addTorus(tx, ty, tz + 0.15, 0.18, 0.036, 12, 6, '#1e293b', { alpha });
                const rider = activeRiders[t * 3 + cIdx];
                if (rider) addRider(rider, tx, ty, tz + 0.13, yaw, 1.08, true, false);
              }
            }
          }
          break;
        }
        default: {
          batch.addCylinder(cx, cy, 0, Math.min(w, h) * 0.45, Math.min(w, h) * 0.44, 0.14, 14, '#64748b', '#cbd5e1', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.14, Math.min(w, h) * 0.38, Math.min(w, h) * 0.38, 0.76, 12, prim, '#fbf7ee', 0, alpha, MAT.WOOD);
          batch.addCone(cx, cy, 0.90, Math.min(w, h) * 0.56, 0.44, 12, tAcc, '#fbf7ee', 0, alpha, MAT.ROOF);
          break;
        }
      }
    }

    isStaticStructureType(type) {
      return type === 'BENCH' || type === 'WASTE_STATION' || type === 'POOP_STATION' || type === 'TREAT_STAND';
    }

    computeStaticKey(park, state, goldenHour, showExpand) {
      const plotsKey = (park.ownedPlots || []).map((p) => `${p.px},${p.py}`).join(';');
      const pathEntries = Object.entries(park.pathTiles || {});
      let pathHash = pathEntries.length;
      for (let i = 0; i < pathEntries.length; i++) {
        const [k, v] = pathEntries[i];
        pathHash = (Math.imul(pathHash, 31) + hashStr(k) + v) | 0;
      }
      const fenceEntries = Object.entries(park.fences || {});
      let fenceHash = fenceEntries.length;
      for (let i = 0; i < fenceEntries.length; i++) {
        const [k, seg] = fenceEntries[i];
        fenceHash = (Math.imul(fenceHash, 31) + hashStr(k) + seg.tier * 7 + (seg.isGate ? 13 : 0)) | 0;
      }
      const padKey = (park.paddocks || []).map((p) => `${p.rule}:${p.tiles.length}`).join(';');
      const movingId = (state.tool && (state.tool.kind === 'relocate' || state.tool.kind === 'rotate')) ? (state.tool.structureId || '') : '';
      let structHash = park.structures.length;
      for (const s of park.structures) {
        structHash = (Math.imul(structHash, 31) + hashStr(s.id) + s.x * 17 + s.y * 31 + s.rotation * 7 + s.tier * 11 + (s.isBroken ? 1 : 0)) | 0;
      }
      const ent = park.entranceTile || { x: 0, y: 0 };
      return `${park.parkId}|${goldenHour ? 1 : 0}|${park.weather === 'RAINY' ? 1 : 0}|${showExpand ? 1 : 0}|${plotsKey}|p${pathHash}|f${fenceHash}|d${padKey}|e${ent.x},${ent.y}|m${movingId}|s${structHash}`;
    }

    addParkSurroundingWorldStatic(batch, trans, parkId, goldenHour) {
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

        // Cedar wooden lakeside pier / dock jutting north into the lake
        batch.addBox(17.5, -4.6, -0.05, 3.0, 8.8, 0.18, '#9c6b3b', { topColor: '#b5824e', mat: MAT.WOOD });
        batch.addBox(17.5, -9.2, -0.05, 5.2, 2.2, 0.18, '#9c6b3b', { topColor: '#b5824e', mat: MAT.WOOD });
        for (const py of [-1.5, -4.5, -7.5, -9.8]) {
          batch.addCylinder(16.2, py, -0.35, 0.14, 0.13, 0.85, 6, '#6b4423', '#9c6b3b', 0, 1, MAT.WOOD);
          batch.addCylinder(18.8, py, -0.35, 0.14, 0.13, 0.85, 6, '#6b4423', '#9c6b3b', 0, 1, MAT.WOOD);
        }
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
        // NEIGHBORHOOD_MEADOW: extended sunlit suburban meadow, neighborhood street (zero Z-fighting!), cottages
        const meadowOuter = goldenHour ? '#567343' : '#5b9949';
        const meadowBorder = goldenHour ? '#65854d' : '#6ba857';
        groundQuad(-24, -24, 60, 58, -0.24, meadowOuter, MAT.GRASS_B);
        // Clip meadowBorder strictly at y = 38.2 so it NEVER overlaps or Z-fights with the south sidewalk/asphalt road!
        groundQuad(-6, -6, 42, 38.2, -0.18, meadowBorder, MAT.GRASS_A);

        // Quiet neighborhood concrete sidewalk + asphalt street + lane stripes with clean non-overlapping Z elevations
        groundQuad(-22, 38.2, 58, 40.0, -0.11, '#cbd5e1', MAT.STONE);
        groundQuad(-22, 40.0, 58, 44.6, -0.12, '#475569', MAT.ASPHALT);
        for (let dx = -18; dx <= 54; dx += 5) {
          groundQuad(dx, 42.1, dx + 2.4, 42.45, -0.10, '#fde68a', MAT.PLAIN);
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
      }
    }

    addParkSurroundingWorldDynamic(batch, trans, parkId, goldenHour, elapsed) {
      if (parkId === 'LAKESIDE_RETREAT') {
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
      } else if (parkId !== 'DOWNTOWN_ROOFTOP') {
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

    rebuildStaticGeometry(park, state, theme, catalog, goldenHour, showExpand) {
      const gl = this.gl;
      const sBatch = this.staticOpaque;
      const sTrans = this.staticTrans;
      sBatch.reset();
      sTrans.reset();
      this.cachedGrassTufts = [];

      // 0. Static Surrounding World (lake bed/pier, meadow ground/road/cottages, downtown towers/parapets)
      this.addParkSurroundingWorldStatic(sBatch, sTrans, park.parkId, goldenHour);

      const paddockLookup = new Map();
      for (const pad of park.paddocks || []) {
        for (const tk of pad.tiles) paddockLookup.set(tk, pad.rule);
      }

      // 1. Owned Plot Foundations, Seamless Multi-Tile Natural Lawn & Rainy Wet-Stone Walkways
      const isRoof = park.parkId === 'DOWNTOWN_ROOFTOP';
      const isRainy = park.weather === 'RAINY';
      const pathMats = [MAT.DIRT, MAT.GRAVEL, MAT.BRICK, MAT.COBBLE, MAT.MARBLE];
      const pathTints = ['#c7a372', '#d7dde5', '#c85e47', '#a6aeb8', '#faf5ea'];
      const occupiedTiles = new Set();
      for (const s of park.structures) {
        const sDef = catalog.STRUCTURES[s.type];
        if (!sDef) continue;
        const sw = (s.rotation % 2 === 0) ? sDef.w : sDef.h;
        const sh = (s.rotation % 2 === 0) ? sDef.h : sDef.w;
        for (let ox = s.x; ox < s.x + sw; ox++) {
          for (let oy = s.y; oy < s.y + sh; oy++) occupiedTiles.add(`${ox},${oy}`);
        }
      }
      occupiedTiles.add(`${park.entranceTile.x},${park.entranceTile.y}`);
      const baseGrassRgb = hexToRgb(theme.grassLight || '#6db95b');

      for (const plot of park.ownedPlots) {
        const x0 = plot.px * 12, y0 = plot.py * 12;
        sBatch.addBox(x0 + 6, y0 + 6, -1.35, 12, 12, 1.33, isRoof ? '#475569' : '#6b4f35', {
          topColor: isRoof ? '#64748b' : '#533c27',
          mat: isRoof ? MAT.STONE : MAT.DIRT
        });
        sBatch.addBox(x0 + 6, y0 + 6, -1.85, 11.4, 11.4, 0.50, isRoof ? '#334155' : '#4a3525', { mat: MAT.STONE });

        for (let tx = x0; tx < x0 + 12; tx++) {
          for (let ty = y0; ty < y0 + 12; ty++) {
            const tk = `${tx},${ty}`;
            const pathTier = park.pathTiles[tk];
            const padRule = paddockLookup.get(tk);
            if (pathTier) {
              const tileMat = pathMats[(pathTier - 1) % pathMats.length];
              const baseRgb = hexToRgb(pathTints[(pathTier - 1) % pathTints.length]);
              // Subtle cool wet-stone sheen during rainy weather
              const tRgb = isRainy
                ? [baseRgb[0] * 0.84, baseRgb[1] * 0.88, Math.min(1, baseRgb[2] * 0.96 + 0.04)]
                : baseRgb;
              sBatch.pushQuad([tx, ty, 0.055], [tx + 1, ty, 0.055], [tx + 1, ty + 1, 0.055], [tx, ty + 1, 0.055], tRgb, 1, tileMat);
              if (isRainy && ((tx * 17 + ty * 31) % 5 === 0)) {
                sTrans.pushQuad([tx + 0.14, ty + 0.18, 0.060], [tx + 0.86, ty + 0.18, 0.060], [tx + 0.86, ty + 0.82, 0.060], [tx + 0.14, ty + 0.82, 0.060], [0.72, 0.88, 0.98], 0.18, MAT.PLAIN);
              }
            } else {
              const su0 = (tx & 1) * 0.5;
              const sv0 = (ty & 1) * 0.5;
              const su1 = su0 + 0.5;
              const sv1 = sv0 + 0.5;
              const organicWave = 0.96 + 0.045 * Math.sin(tx * 0.36 + ty * 0.24) + 0.03 * Math.cos(tx * 0.19 - ty * 0.41);
              let tRgb;
              if (padRule) {
                const pr = hexToRgb(padRule === 'SMALL_ONLY' ? '#6eb883' : padRule === 'LARGE_ONLY' ? '#81ad68' : '#5fa876');
                tRgb = [Math.min(1, pr[0] * organicWave), Math.min(1, pr[1] * organicWave), Math.min(1, pr[2] * organicWave)];
              } else {
                tRgb = [
                  Math.min(1, baseGrassRgb[0] * organicWave),
                  Math.min(1, baseGrassRgb[1] * organicWave),
                  Math.min(1, baseGrassRgb[2] * organicWave)
                ];
              }
              sBatch.pushQuadSubUV([tx, ty, 0.03], [tx + 1, ty, 0.03], [tx + 1, ty + 1, 0.03], [tx, ty + 1, 0.03], tRgb, 1, MAT.GRASS_A, su0, sv0, su1, sv1);

              // Cache open-lawn tuft coordinates once per layout change (zero per-frame tile hashing!)
              if (!isRoof && !occupiedTiles.has(tk)) {
                const th = ((tx * 73856093) ^ (ty * 19349663)) >>> 0;
                if ((th % 7) === 0) {
                  const gx = tx + 0.22 + ((th >> 3) & 15) * 0.036;
                  const gy = ty + 0.22 + ((th >> 7) & 15) * 0.036;
                  const flowerIdx = (th % 21) === 0 ? ((th >> 11) & 3) : -1;
                  this.cachedGrassTufts.push([tx, ty, gx, gy, flowerIdx]);
                }
              }
            }
          }
        }
      }

      // 2. Adjacent Locked Expansion Plots & Static Flowering Shrubs
      for (let px = 0; px < 3; px++) {
        for (let py = 0; py < 3; py++) {
          if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
          const adj = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
          const x0 = px * 12, y0 = py * 12;
          const colHex = showExpand && adj ? '#f4b942' : adj ? '#1a3829' : '#10241b';
          const alpha = showExpand && adj ? 0.36 : adj ? 0.45 : 0.22;
          sTrans.pushQuad([x0, y0, -0.04], [x0 + 12, y0, -0.04], [x0 + 12, y0 + 12, -0.04], [x0, y0 + 12, -0.04], hexToRgb(colHex), alpha, MAT.PLAIN);
          if (adj && !isRoof) {
            sBatch.addShrub(x0 + 3.8, y0 + 3.4, 0.95, '#fde047', sTrans);
            sBatch.addShrub(x0 + 7.6, y0 + 7.9, 0.85, '#f9a8d4', sTrans);
          }
        }
      }

      // 3. Sculpted Red-Brick Park Entrance Archway with Swept Timber Arch & Glowing Golden Lanterns
      const ent = park.entranceTile;
      sTrans.addCastShadow(ent.x + 0.55, ent.y + 0.68, 0.68, 0.38, 0.28);
      sBatch.addCylinder(ent.x + 0.50, ent.y + 0.64, 0.02, 0.50, 0.48, 0.05, 16, '#9e8c76', '#b5a48e', 0, 1, MAT.STONE);
      for (const lx of [ent.x + 0.14, ent.x + 0.86]) {
        sBatch.addBox(lx, ent.y + 0.68, 0.04, 0.26, 0.26, 1.24, '#b8543d', { topColor: '#d97757', mat: MAT.BRICK });
        sBatch.addBox(lx, ent.y + 0.68, 1.26, 0.30, 0.30, 0.07, '#e2d5c3', { topColor: '#f5efe6', mat: MAT.STONE });
        sBatch.addEllipsoid(lx, ent.y + 0.68, 1.41, 0.088, 0.088, 0.105, 6, 8, '#fef08a', { topColor: '#ffffff' });
        sTrans.addEllipsoid(lx, ent.y + 0.68, 1.41, 0.17, 0.17, 0.17, 5, 8, '#facc15', { alpha: 0.28 });
      }
      sBatch.addSweptTube((f) => {
        const a = f * Math.PI;
        return [ent.x + 0.50 - Math.cos(a) * 0.38, ent.y + 0.68, 1.26 + Math.sin(a) * 0.42];
      }, 14, 0.088, 8, '#1d4c33', { mat: MAT.WOOD });
      sBatch.addSweptTube((f) => {
        const a = f * Math.PI;
        return [ent.x + 0.50 - Math.cos(a) * 0.38, ent.y + 0.68, 1.35 + Math.sin(a) * 0.42];
      }, 14, 0.032, 6, '#f4b942');

      // 4. Realistic Tier 1–5 Fences & Translucent Smart Glass Walls
      const fenceCols = ['#94a3b8', '#f5efe6', '#8d5524', '#334155', '#0ea5e9'];
      for (const seg of Object.values(park.fences || {})) {
        const col = fenceCols[(seg.tier - 1) % fenceCols.length];
        const h = 0.54 + (seg.tier - 1) * 0.06;
        const isGlass = seg.tier === 5;
        const postCol = isGlass ? '#0ea5e9' : col;
        const postTop = isGlass ? '#38bdf8' : undefined;
        const mat = seg.tier === 2 || seg.tier === 3 ? MAT.WOOD : MAT.PLAIN;
        if (seg.horizontal) {
          sBatch.addBox(seg.x, seg.y, 0, 0.10, 0.10, h, postCol, { topColor: postTop, mat });
          sBatch.addBox(seg.x + 1, seg.y, 0, 0.10, 0.10, h, postCol, { topColor: postTop, mat });
          if (seg.isGate) {
            sBatch.addBox(seg.x + 0.5, seg.y, h * 0.88, 0.96, 0.09, 0.10, '#f4b942', { topColor: '#fde68a' });
          } else if (isGlass) {
            sTrans.addBox(seg.x + 0.5, seg.y, 0.06, 0.92, 0.05, h - 0.10, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.56 });
            sBatch.addBox(seg.x + 0.5, seg.y, h - 0.05, 0.96, 0.07, 0.055, '#38bdf8', { topColor: '#e0f2fe' });
          } else {
            sBatch.addBox(seg.x + 0.5, seg.y, h * 0.26, 0.94, 0.06, 0.075, col, { mat });
            sBatch.addBox(seg.x + 0.5, seg.y, h * 0.72, 0.94, 0.06, 0.075, col, { mat });
            if (seg.tier === 2) {
              for (let pk = 0.2; pk <= 0.82; pk += 0.2) {
                sBatch.addBox(seg.x + pk, seg.y, 0.04, 0.07, 0.05, h * 0.92, '#fbf7ee', { mat: MAT.WOOD });
              }
            }
          }
        } else {
          sBatch.addBox(seg.x, seg.y, 0, 0.10, 0.10, h, postCol, { topColor: postTop, mat });
          sBatch.addBox(seg.x, seg.y + 1, 0, 0.10, 0.10, h, postCol, { topColor: postTop, mat });
          if (seg.isGate) {
            sBatch.addBox(seg.x, seg.y + 0.5, h * 0.88, 0.09, 0.96, 0.10, '#f4b942', { topColor: '#fde68a' });
          } else if (isGlass) {
            sTrans.addBox(seg.x, seg.y + 0.5, 0.06, 0.05, 0.92, h - 0.10, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.56 });
            sBatch.addBox(seg.x, seg.y + 0.5, h - 0.05, 0.07, 0.96, 0.055, '#38bdf8', { topColor: '#e0f2fe' });
          } else {
            sBatch.addBox(seg.x, seg.y + 0.5, h * 0.26, 0.06, 0.94, 0.075, col, { mat });
            sBatch.addBox(seg.x, seg.y + 0.5, h * 0.72, 0.06, 0.94, 0.075, col, { mat });
            if (seg.tier === 2) {
              for (let pk = 0.2; pk <= 0.82; pk += 0.2) {
                sBatch.addBox(seg.x, seg.y + pk, 0.04, 0.05, 0.07, h * 0.92, '#fbf7ee', { mat: MAT.WOOD });
              }
            }
          }
        }
      }

      // 5. Static Non-Animated Amenities (BENCH, WASTE_STATION, TREAT_STAND when not relocating or rotating)
      for (const s of park.structures) {
        if (!this.isStaticStructureType(s.type)) continue;
        if ((state.tool.kind === 'relocate' || state.tool.kind === 'rotate') && state.tool.structureId === s.id) continue;
        const def = catalog.STRUCTURES[s.type];
        if (!def) continue;
        this.addStructure3D(sBatch, sTrans, s, def, 0, [], 1);
      }

      // Upload static geometry once to GPU memory (Three.js BufferGeometry or raw GL VBO)
      this.staticOpaqueCount = sBatch.vertCount;
      this.staticTransCount = sTrans.vertCount;
      if (this.useThree) {
        this.syncBatchToThreeSlot(sBatch, this.staticOpaqueSlot);
        this.syncBatchToThreeSlot(sTrans, this.staticTransSlot);
      } else {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.staticOpaqueVbo);
        gl.bufferData(gl.ARRAY_BUFFER, sBatch.data.subarray(0, sBatch.vertCount * FLOATS_PER_VERT), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.staticTransVbo);
        gl.bufferData(gl.ARRAY_BUFFER, sTrans.data.subarray(0, sTrans.vertCount * FLOATS_PER_VERT), gl.STATIC_DRAW);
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
      const showExpand = state.activeTab === 'land' && state.dockExpanded && !state.isPhotoMode;
      const isRoof = park.parkId === 'DOWNTOWN_ROOFTOP';

      if (this.useThree) {
        const pw = this.canvas.width;
        const ph = this.canvas.height;
        if (pw !== this._lastPw || ph !== this._lastPh) {
          this._lastPw = pw;
          this._lastPh = ph;
          this.threeRenderer.setSize(pw, ph, false);
        }
        this.charSys.beginFrame();
      } else {
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      }

      // Rebuild GPU-cached static terrain/fences/cottages/towers/amenities ONLY when layout or lighting changes
      const staticKey = this.computeStaticKey(park, state, goldenHour, showExpand);
      if (staticKey !== this.lastStaticKey) {
        this.lastStaticKey = staticKey;
        this.rebuildStaticGeometry(park, state, theme, catalog, goldenHour, showExpand);
      }

      const batch = this.opaque;
      const trans = this.translucent;
      batch.reset();
      trans.reset();

      // 0. Animated Surrounding World (lake wave glints, bobbing sailboats, swaying shoreline trees)
      this.addParkSurroundingWorldDynamic(batch, trans, park.parkId, goldenHour, elapsed);

      // 1. Gently swaying cached meadow grass tufts & wildflowers
      const flCols = ['#fef08a', '#ffffff', '#fbcfe8', '#bae6fd'];
      for (let i = 0; i < this.cachedGrassTufts.length; i++) {
        const [tx, ty, gx, gy, flowerIdx] = this.cachedGrassTufts[i];
        const sway = Math.sin(elapsed * 2.1 + tx * 0.65 + ty * 0.55) * 0.035;
        batch.addCapsule(gx, gy, 0.03, gx - 0.04 + sway, gy - 0.02, 0.15, 0.015, 0.004, 4, '#3a8436', { capEnds: false });
        batch.addCapsule(gx + 0.025, gy + 0.015, 0.03, gx + 0.06 + sway, gy + 0.03, 0.13, 0.014, 0.004, 4, '#4c9c44', { capEnds: false });
        if (flowerIdx >= 0) {
          batch.addEllipsoid(gx + 0.04 + sway * 0.7, gy + 0.01, 0.145, 0.028, 0.028, 0.016, 3, 5, flCols[flowerIdx]);
        }
      }

      // 2. Swaying Perimeter Trees on Adjacent Locked Expansion Plots
      if (!isRoof) {
        const isPine = park.parkId === 'LAKESIDE_RETREAT';
        const treeCol = isPine ? '#1a6f46' : '#2f8046';
        const altCol = isPine ? '#238252' : '#47964a';
        for (let px = 0; px < 3; px++) {
          for (let py = 0; py < 3; py++) {
            if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
            const adj = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
            if (!adj) continue;
            const x0 = px * 12, y0 = py * 12;
            const sway = Math.sin(elapsed * 1.3 + px * 1.7 + py * 2.3);
            batch.addTree(x0 + 2.4, y0 + 2.6, 1.08, treeCol, sway, trans, !isPine);
            batch.addTree(x0 + 9.4, y0 + 3.2, 0.92, altCol, -sway, trans, !isPine);
            batch.addTree(x0 + 5.8, y0 + 8.8, 1.15, treeCol, sway * 0.6, trans, !isPine);
          }
        }
      }

      // 3. Group Active Riding Dogs by Structure
      const structIds = new Set(park.structures.map((s) => s.id));
      const ridersByStruct = new Map();
      for (const v of park.visitors) {
        if (v.activity === 'PLAYING' && v.activeRideStructureId && structIds.has(v.activeRideStructureId)) {
          if (!ridersByStruct.has(v.activeRideStructureId)) ridersByStruct.set(v.activeRideStructureId, []);
          ridersByStruct.get(v.activeRideStructureId).push(v);
        }
      }

      // 4. Dynamic / Animated 3D Structures, Relocating/Rotating Previews & New Placement Ghosts
      for (const s of park.structures) {
        const moving = state.tool.kind === 'relocate' && state.tool.structureId === s.id;
        const rotating = state.tool.kind === 'rotate' && state.tool.structureId === s.id;
        if (!moving && !rotating && this.isStaticStructureType(s.type)) continue;
        const def = catalog.STRUCTURES[s.type];
        if (!def) continue;
        if (rotating) {
          const previewStruct = { ...s, rotation: state.itemRotation };
          this.addStructure3D(trans, trans, previewStruct, def, elapsed, [], 0.86);
        } else if (moving) {
          const previewTile = (state.ghost && state.ghost.tile) ? state.ghost.tile : { x: s.x, y: s.y };
          const previewStruct = { ...s, x: previewTile.x, y: previewTile.y, rotation: state.itemRotation };
          this.addStructure3D(trans, trans, previewStruct, def, elapsed, [], 0.72);
        } else {
          this.addStructure3D(batch, trans, s, def, elapsed, ridersByStruct.get(s.id) || [], 1);
        }
      }
      if (!state.isPhotoMode && state.tool && state.tool.kind === 'structure' && state.ghost && state.ghost.tile) {
        const ghostDef = catalog.STRUCTURES[state.tool.type];
        if (ghostDef) {
          const ghostStruct = {
            id: 'ghost_preview',
            type: state.tool.type,
            x: state.ghost.tile.x,
            y: state.ghost.tile.y,
            rotation: state.itemRotation,
            tier: 1,
            condition: 100
          };
          this.addStructure3D(trans, trans, ghostStruct, ghostDef, elapsed, [], 0.66);
        }
      }

      // 5. 3D Litter Items
      for (const l of park.litter || []) {
        batch.addCylinder(l.fx, l.fy, 0.035, 0.11, 0.05, 0.12, 6, '#6b4423', '#78350f');
      }

      // 6. Lifelike Articulated 3D Visitors (Three.js PBR Rigs + Breed-Accurate Dogs + 3D Catenary Leashes)
      const leashCols = ['#5a3a22', '#3f2e21', '#7c2d12', '#263a4d'];
      for (const v of park.visitors) {
        const isRiding = v.activity === 'PLAYING' && v.activeRideStructureId && structIds.has(v.activeRideStructureId);
        const isDrinking = v.activity === 'DRINKING';
        const isLeashed = !isRiding && v.activity !== 'PLAYING';
        const h = hashStr(v.id);
        const skinIdx = typeof v.skinToneIndex === 'number' ? v.skinToneIndex : (h % SKIN_TONES.length);
        const hairStyleIdx = typeof v.hairStyleIndex === 'number' ? v.hairStyleIndex : (Math.floor(h / 11) % 8);
        const hairColorIdx = hashStr(v.ownerName) % HAIR_COLORS.length;
        const shirtHex = SHIRT_COLORS[(v.shirtIdx || 0) % SHIRT_COLORS.length];
        const pantsHex = PANTS_COLORS[h % PANTS_COLORS.length];
        const ownerYaw = typeof v.ownerYaw === 'number' ? v.ownerYaw : Math.atan2(v.fy - v.ownerFy, v.fx - v.ownerFx);
        const wp = v.path && v.path.length > 0 ? v.path[0] : null;
        const dogMoving = typeof v.isMovingNow === 'boolean'
          ? v.isMovingNow
          : (v.activity !== 'DRINKING' && v.activity !== 'RESTING' && !!wp);
        const ownerMoving = typeof v.ownerMovingNow === 'boolean' ? v.ownerMovingNow : dogMoving;

        if (this.useThree && this.charSys) {
          const handPt = this.charSys.syncHuman(
            `vis_${v.id}`,
            { seed: h, skinIdx, hairColIdx: hairColorIdx, hairStyleIdx, shirtIdx: v.shirtIdx || 0, staffRole: null },
            v.ownerFx, v.ownerFy, ownerYaw,
            v.animPhase || 0, elapsed, ownerMoving, isRiding, isLeashed, park.weather || 'SUNNY'
          );
          if (!isRiding) {
            const dogScale = v.dogSize === 'SMALL' ? 0.84 : 1.14;
            const dogYaw = typeof v.yaw === 'number'
              ? v.yaw
              : (wp ? Math.atan2(wp.y + 0.5 - v.fy, wp.x + 0.5 - v.fx) : ownerYaw);
            const leapZ = v.activity === 'PLAYING' ? Math.abs(Math.sin((v.animPhase || 0) * 1.4)) * 0.22 : 0;
            const collarPt = this.charSys.syncDog(
              `dog_${v.id}`,
              { seed: h, coatIdx: v.coatIdx || 0, breed: v.breed || v.dogBreed || '', perkedEars: !!v.perkedEars },
              v.fx, v.fy, leapZ, dogYaw, dogScale,
              v.animPhase || 0, elapsed, dogMoving, false, isDrinking, false
            );
            if (isLeashed) {
              this.charSys.syncLeash(`leash_${v.id}`, leashCols[h % leashCols.length], handPt, collarPt, elapsed, h * 0.13);
            }
          }
        } else {
          const handPt = batch.addPerson(
            v.ownerFx, v.ownerFy, ownerYaw,
            shirtHex, pantsHex, skinIdx, hairColorIdx, hairStyleIdx,
            v.animPhase || 0, elapsed, isRiding, null, trans,
            ownerMoving, isLeashed, park.weather || 'SUNNY'
          );
          if (!isRiding) {
            const coat = DOG_COATS[(v.coatIdx || 0) % DOG_COATS.length];
            const accent = DOG_ACCENTS[(v.coatIdx || 0) % DOG_ACCENTS.length];
            const dogScale = v.dogSize === 'SMALL' ? 0.84 : 1.16;
            const dogYaw = typeof v.yaw === 'number'
              ? v.yaw
              : (wp ? Math.atan2(wp.y + 0.5 - v.fy, wp.x + 0.5 - v.fx) : ownerYaw);
            const leapZ = v.activity === 'PLAYING' ? Math.abs(Math.sin((v.animPhase || 0) * 1.4)) * 0.22 : 0;
            const collarPt = batch.addDog(
              v.fx, v.fy, leapZ, dogYaw, coat, accent, dogScale,
              v.animPhase || 0, elapsed, dogMoving, false, !!v.perkedEars,
              trans, v.breed || v.dogBreed || '', isDrinking, false, h
            );
            if (isLeashed) {
              batch.addLeash(handPt, collarPt, elapsed, h * 0.13, leashCols[h % leashCols.length]);
            }
          }
        }
      }

      // 7. Diverse Articulated 3D Staff
      for (const st of park.staff) {
        const roleDef = (catalog.STAFF_ROLES || {})[st.role];
        const h = hashStr(st.id);
        const skinIdx = typeof st.skinToneIndex === 'number' ? st.skinToneIndex : (h % SKIN_TONES.length);
        const hairStyleIdx = typeof st.hairStyleIndex === 'number' ? st.hairStyleIndex : (Math.floor(h / 13) % 8);
        const hairColorIdx = hashStr(st.name) % HAIR_COLORS.length;
        const wp = st.path && st.path.length > 0 ? st.path[0] : null;
        const yaw = typeof st.yaw === 'number' ? st.yaw : (wp ? Math.atan2(wp.y + 0.5 - st.fy, wp.x + 0.5 - st.fx) : 0.4);
        const staffMoving = typeof st.isMovingNow === 'boolean' ? st.isMovingNow : !!wp;
        if (this.useThree && this.charSys) {
          this.charSys.syncHuman(
            `staff_${st.id}`,
            { seed: h, skinIdx, hairColIdx: hairColorIdx, hairStyleIdx, staffRole: st.role, staffColor: roleDef ? roleDef.color : '#22c55e' },
            st.fx, st.fy, yaw,
            st.animPhase || 0, elapsed, staffMoving, false, false, park.weather || 'SUNNY'
          );
        } else {
          batch.addPerson(
            st.fx, st.fy, yaw,
            roleDef ? roleDef.color : '#22c55e', '#1e293b',
            skinIdx, hairColorIdx, hairStyleIdx,
            st.animPhase || 0, elapsed, false, st.role, trans,
            staffMoving, false, park.weather || 'SUNNY'
          );
        }
      }

      // 8. Animated Sunlit Butterflies & Golden Pollen Motes (fixed string weather check!)
      if (!park.weather || park.weather === 'SUNNY' || park.weather === 'BREEZY') {
        const bColors = ['#fbbf24', '#fb923c', '#38bdf8', '#f472b6', '#fef08a'];
        const plotSz = catalog.PLOT_SIZE || 12;
        const firstPlot = park.ownedPlots && park.ownedPlots[0] ? park.ownedPlots[0] : { px: 1, py: 1 };
        const baseX = (firstPlot.px + 0.5) * plotSz;
        const baseY = (firstPlot.py + 0.5) * plotSz;
        for (let bi = 0; bi < 6; bi++) {
          const t = elapsed * (0.42 + (bi % 3) * 0.11) + bi * 2.1;
          const bx = baseX + Math.cos(t) * (2.6 + (bi % 3) * 1.1) + Math.sin(t * 2.3) * 0.6;
          const by = baseY + Math.sin(t * 0.85) * (2.4 + (bi % 2) * 1.2) + Math.cos(t * 1.9) * 0.5;
          const bz = 0.55 + Math.sin(elapsed * 2.6 + bi * 1.7) * 0.22 + (bi % 2) * 0.18;
          const flap = Math.sin(elapsed * 16.0 + bi * 3.1) * 0.055;
          const col = bColors[bi % bColors.length];
          const dir = Math.atan2(Math.cos(t * 0.85), -Math.sin(t));
          const bc = Math.cos(dir), bs = Math.sin(dir);
          const wLx = bx - bs * 0.055, wLy = by + bc * 0.055;
          const wRx = bx + bs * 0.055, wRy = by - bc * 0.055;
          batch.addEllipsoid(wLx, wLy, bz + flap, 0.042, 0.028, 0.010, 2, 5, col, { yaw: dir });
          batch.addEllipsoid(wRx, wRy, bz + flap, 0.042, 0.028, 0.010, 2, 5, col, { yaw: dir });
        }
      }

      if (this.useThree) {
        this.charSys.endFrame();
        this.syncBatchToThreeSlot(batch, this.dynOpaqueSlot);
        this.syncBatchToThreeSlot(trans, this.dynTransSlot);

        const [focusX, focusY] = this.syncThreeCamera(cam, W, H);

        // Update PBR sun lighting, shadow frustum center & atmospheric fog for weather / Golden Hour
        if (goldenHour) {
          this.fog.color.setRGB(0.96, 0.78, 0.60);
          this.sunLight.color.setHex(0xffc98b);
          this.sunLight.intensity = 1.48;
          this.hemiLight.color.setHex(0xffdec2);
          this.hemiLight.groundColor.setHex(0x69503d);
          this.hemiLight.intensity = 0.72;
          this.sunLight.position.set(focusX - 18, 13, focusY - 11);
        } else if (park.weather === 'RAINY') {
          this.fog.color.setRGB(0.66, 0.75, 0.80);
          this.sunLight.color.setHex(0xd6e6f5);
          this.sunLight.intensity = 0.88;
          this.hemiLight.color.setHex(0xbfd3e6);
          this.hemiLight.groundColor.setHex(0x4b574f);
          this.hemiLight.intensity = 0.85;
          this.sunLight.position.set(focusX - 12, 22, focusY - 10);
        } else if (park.weather === 'HEATWAVE') {
          this.fog.color.setRGB(0.92, 0.88, 0.76);
          this.sunLight.color.setHex(0xfff1cf);
          this.sunLight.intensity = 1.45;
          this.hemiLight.color.setHex(0xfff3d9);
          this.hemiLight.groundColor.setHex(0x7d6c52);
          this.hemiLight.intensity = 0.76;
          this.sunLight.position.set(focusX - 12, 24, focusY - 10);
        } else {
          if (park.parkId === 'LAKESIDE_RETREAT') this.fog.color.setRGB(0.76, 0.89, 0.96);
          else if (park.parkId === 'DOWNTOWN_ROOFTOP') this.fog.color.setRGB(0.80, 0.87, 0.94);
          else this.fog.color.setRGB(0.79, 0.90, 0.86);
          this.sunLight.color.setHex(0xfff7ea);
          this.sunLight.intensity = 1.32;
          this.hemiLight.color.setHex(0xdcedff);
          this.hemiLight.groundColor.setHex(0x6f6650);
          this.hemiLight.intensity = 0.78;
          this.sunLight.position.set(focusX - 13, 22, focusY - 10);
        }
        this.sunLight.target.position.set(focusX, 0, focusY);
        this.sunLight.target.updateMatrixWorld();

        this.threeRenderer.render(this.scene, this.camera);
        return true;
      }

      // Raw WebGL fallback path (when THREE is unavailable)
      gl.useProgram(this.prog);
      const vpMat = IsoMath.getGLViewProjMatrix(cam, W, H);
      gl.uniformMatrix4fv(this.uViewProj, false, vpMat);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
      gl.uniform1i(this.uAtlas, 0);

      const focusW = IsoMath.cameraFocusWorld ? IsoMath.cameraFocusWorld(cam) : { x: 18, y: 18 };
      gl.uniform2f(this.uFocusPos, focusW.x, focusW.y);
      if (goldenHour) {
        gl.uniform3f(this.uFogColor, 0.96, 0.78, 0.60);
      } else if (park.parkId === 'LAKESIDE_RETREAT') {
        gl.uniform3f(this.uFogColor, 0.76, 0.89, 0.96);
      } else if (park.parkId === 'DOWNTOWN_ROOFTOP') {
        gl.uniform3f(this.uFogColor, 0.80, 0.87, 0.94);
      } else {
        gl.uniform3f(this.uFogColor, 0.79, 0.90, 0.86);
      }

      const yawR = ((cam.rotationDegrees || 45) * Math.PI) / 180;
      const pitchR = ((cam.pitchDegrees || 38) * Math.PI) / 180;
      const vx = Math.cos(pitchR) * Math.sin(yawR);
      const vy = Math.cos(pitchR) * Math.cos(yawR);
      const vz = Math.sin(pitchR);
      const vLen = Math.hypot(vx, vy, vz) || 1;
      gl.uniform3f(this.uViewDir, vx / vLen, vy / vLen, vz / vLen);

      if (goldenHour) {
        const sl = Math.hypot(-0.74, -0.42, 0.52);
        gl.uniform3f(this.uSunDir, -0.74 / sl, -0.42 / sl, 0.52 / sl);
        gl.uniform3f(this.uWarmTint, 1.10, 0.98, 0.80);
      } else if (park.weather === 'HEATWAVE') {
        const sl = Math.hypot(-0.48, -0.36, 0.80);
        gl.uniform3f(this.uSunDir, -0.48 / sl, -0.36 / sl, 0.80 / sl);
        gl.uniform3f(this.uWarmTint, 1.07, 1.01, 0.92);
      } else if (park.weather === 'RAINY') {
        const sl = Math.hypot(-0.48, -0.36, 0.80);
        gl.uniform3f(this.uSunDir, -0.48 / sl, -0.36 / sl, 0.80 / sl);
        gl.uniform3f(this.uWarmTint, 0.92, 0.96, 1.03);
      } else {
        const sl = Math.hypot(-0.48, -0.36, 0.80);
        gl.uniform3f(this.uSunDir, -0.48 / sl, -0.36 / sl, 0.80 / sl);
        gl.uniform3f(this.uWarmTint, 1.02, 1.01, 0.99);
      }

      const stride = FLOATS_PER_VERT * 4;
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

      // Pass 1A: Cached Static Opaque VBO
      gl.depthMask(true);
      if (this.staticOpaqueCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.staticOpaqueVbo);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, this.staticOpaqueCount);
      }

      // Pass 1B: Dynamic Opaque VBO
      if (batch.vertCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynOpaqueVbo);
        gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, batch.vertCount);
      }

      // Pass 2A & 2B: Translucent Shadows, Smart Glass, Water Jets, Steam & Bubbles (depth write OFF)
      gl.depthMask(false);
      if (this.staticTransCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.staticTransVbo);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, this.staticTransCount);
      }
      if (trans.vertCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynTransVbo);
        gl.bufferData(gl.ARRAY_BUFFER, trans.data.subarray(0, trans.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, trans.vertCount);
      }
      gl.depthMask(true);

      return true;
    }
  }

  function normalizeStructureRotation(rot) {
    const n = Number.isFinite(Number(rot)) ? Math.trunc(Number(rot)) : 0;
    return ((n % 4) + 4) % 4;
  }

  function rotateLocalOffset(lx, ly, rot) {
    const r = normalizeStructureRotation(rot);
    if (r === 1) return [(-ly) || 0, lx || 0];
    if (r === 2) return [(-lx) || 0, (-ly) || 0];
    if (r === 3) return [ly || 0, (-lx) || 0];
    return [lx || 0, ly || 0];
  }

  B.SKIN_TONES = SKIN_TONES;
  B.HAIR_COLORS = HAIR_COLORS;
  B.StructureRotation = { normalizeStructureRotation, rotateLocalOffset };
  B.ParkWebGLRenderer = ParkWebGLRenderer;
})();
