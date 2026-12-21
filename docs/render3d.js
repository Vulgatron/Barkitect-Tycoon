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

    const INK = '#2b170b';
    const INK_SOFT = 'rgba(43,23,11,0.46)';
    const INK_MED = 'rgba(43,23,11,0.68)';

    // 0: PLAIN white (pure vertex color)
    fillCell(MAT.PLAIN, (ctx, S) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, S, S);
    });

    // 1: GRASS_A (rich illustrated storybook sunlit meadow with painterly patches & crisp blade clusters)
    fillCell(MAT.GRASS_A, (ctx, S) => {
      ctx.fillStyle = '#e2f0d2';
      ctx.fillRect(0, 0, S, S);
      const r = rng(101);
      // Clean stepped painterly cel patches (seamless wrap)
      for (let i = 0; i < 64; i++) {
        const x = r() * S, y = r() * S, rad = 14 + r() * 24;
        ctx.fillStyle = r() > 0.48 ? 'rgba(248,252,210,0.20)' : 'rgba(34,104,40,0.14)';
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
      // Hand-illustrated stylized grass tuft pairs (clean, readable cel strokes)
      ctx.lineCap = 'round';
      for (let i = 0; i < 120; i++) {
        const x = r() * S, y = r() * S;
        const h = 6 + r() * 8;
        ctx.strokeStyle = r() > 0.40 ? 'rgba(26,90,34,0.34)' : 'rgba(156,216,88,0.34)';
        ctx.lineWidth = 2.1 + r() * 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - 3, y - h * 0.6, x - 5, y - h);
        ctx.moveTo(x + 2, y);
        ctx.quadraticCurveTo(x + 5, y - h * 0.5, x + 7, y - h * 0.85);
        ctx.stroke();
      }
    });

    // 2: GRASS_B (lush illustrated meadow with clover clusters & inked storybook daisies)
    fillCell(MAT.GRASS_B, (ctx, S) => {
      ctx.fillStyle = '#d9eac4';
      ctx.fillRect(0, 0, S, S);
      const r = rng(202);
      for (let i = 0; i < 58; i++) {
        const x = r() * S, y = r() * S, rad = 14 + r() * 24;
        ctx.fillStyle = r() > 0.50 ? 'rgba(246,250,206,0.18)' : 'rgba(28,94,36,0.15)';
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
      ctx.lineCap = 'round';
      for (let i = 0; i < 115; i++) {
        const x = r() * S, y = r() * S;
        const h = 6 + r() * 9;
        ctx.strokeStyle = r() > 0.38 ? 'rgba(24,86,32,0.35)' : 'rgba(148,208,82,0.32)';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x - 2.5, y - h * 0.55, x - 5, y - h);
        ctx.moveTo(x + 2, y);
        ctx.quadraticCurveTo(x + 4, y - h * 0.55, x + 6, y - h * 0.85);
        ctx.stroke();
      }
      // Crisp hand-inked clover & daisy blossoms
      for (let i = 0; i < 9; i++) {
        const x = 22 + r() * (S - 44), y = 22 + r() * (S - 44);
        ctx.fillStyle = i % 2 === 0 ? '#fffdf5' : '#fde047';
        ctx.strokeStyle = 'rgba(43,23,11,0.42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ea8a12';
        ctx.beginPath();
        ctx.arc(x, y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 3: DIRT TRAIL (illustrated warm sandy park path with rounded inked pebbles & clean border)
    fillCell(MAT.DIRT, (ctx, S) => {
      ctx.fillStyle = '#ead6b8';
      ctx.fillRect(0, 0, S, S);
      const r = rng(303);
      for (let i = 0; i < 28; i++) {
        const x = r() * S, y = r() * S, rad = 10 + r() * 20;
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,246,222,0.28)' : 'rgba(132,84,38,0.16)';
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * 0.68, r() * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 42; i++) {
        const x = 10 + r() * (S - 20), y = 10 + r() * (S - 20);
        const rx = 3.2 + r() * 4.5, ry = 2.2 + r() * 3.0;
        ctx.fillStyle = r() > 0.45 ? '#dcc29b' : '#c9a676';
        ctx.strokeStyle = 'rgba(72,44,20,0.44)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, r() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(92,56,26,0.40)';
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, S - 5, S - 5);
    });

    // 4: PEA GRAVEL (storybook cream-stone gravel pavers with crisp inked curb frame)
    fillCell(MAT.GRAVEL, (ctx, S) => {
      ctx.fillStyle = '#e0e6ee';
      ctx.fillRect(0, 0, S, S);
      const r = rng(404);
      for (let i = 0; i < 95; i++) {
        const x = 14 + r() * (S - 28), y = 14 + r() * (S - 28);
        const rad = 2.5 + r() * 4.2;
        ctx.fillStyle = r() > 0.5 ? '#c6d1de' : '#f2f5f9';
        ctx.strokeStyle = 'rgba(51,65,85,0.38)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, S - 4, S - 4);
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 3;
      ctx.strokeRect(7, 7, S - 14, S - 14);
    });

    // 5: PARK BRICK (hand-inked storybook running-bond terracotta bricks with warm mortar & cel top highlights)
    fillCell(MAT.BRICK, (ctx, S) => {
      ctx.fillStyle = '#ad937a';
      ctx.fillRect(0, 0, S, S);
      const rows = 6, cols = 3;
      const rh = S / rows, cw = S / cols;
      const r = rng(505);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const bx = col * cw + off + 3.5;
          const by = row * rh + 3.5;
          const bw = cw - 7;
          const bh = rh - 7;
          const shade = 212 + Math.floor(r() * 24);
          ctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.90)},${Math.round(shade * 0.84)})`;
          ctx.fillRect(bx, by, bw, bh);
          // Crisp cel top-edge highlight + bottom warm shadow strip
          ctx.fillStyle = 'rgba(255,248,232,0.28)';
          ctx.fillRect(bx + 1.5, by + 1.5, bw - 3, 4.5);
          ctx.fillStyle = 'rgba(72,28,16,0.18)';
          ctx.fillRect(bx + 1.5, by + bh - 5, bw - 3, 4);
          // Warm dark-espresso comic ink brick outline
          ctx.strokeStyle = INK_SOFT;
          ctx.lineWidth = 2.3;
          ctx.strokeRect(bx, by, bw, bh);
        }
      }
    });

    // 6: COBBLESTONE (charming storybook rounded European pavers with dark ink joints & sunlit bevels)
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
      ctx.fillStyle = '#4c433e';
      ctx.fillRect(0, 0, S, S);
      const rows = 4, cols = 4;
      const rh = S / rows, cw = S / cols;
      const r = rng(606);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.48);
        for (let col = -1; col <= cols; col++) {
          const x = col * cw + off + 4, y = row * rh + 4, w = cw - 8, h = rh - 8;
          const v = 198 + Math.floor(r() * 34);
          ctx.fillStyle = `rgb(${v},${v},${Math.min(255, v + 6)})`;
          rrect(x, y, w, h, 12);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,254,246,0.34)';
          rrect(x + 4, y + 4, w - 8, h * 0.32, 7);
          ctx.fill();
          ctx.strokeStyle = INK_MED;
          ctx.lineWidth = 2.5;
          rrect(x, y, w, h, 12);
          ctx.stroke();
        }
      }
    });

    // 7: MARBLE PLAZA (warm ivory royal stone slab with inked border, blueprint-gold inlay & corner diamonds)
    fillCell(MAT.MARBLE, (ctx, S) => {
      ctx.fillStyle = '#f0e7d6';
      ctx.fillRect(0, 0, S, S);
      // Soft stylized cel marble ribbons
      ctx.strokeStyle = 'rgba(176,154,122,0.34)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(22, 48); ctx.bezierCurveTo(92, 78, 150, 26, 234, 108);
      ctx.moveTo(28, 198); ctx.bezierCurveTo(114, 162, 168, 224, 236, 180);
      ctx.stroke();
      // Crisp warm-espresso stone slab joint
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 5;
      ctx.strokeRect(2.5, 2.5, S - 5, S - 5);
      // Sunlit bevel inside border
      ctx.strokeStyle = 'rgba(255,252,244,0.68)';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, S - 16, S - 16);
      // Signature hardhat-gold inlaid plaza frame
      ctx.strokeStyle = '#d69c1c';
      ctx.lineWidth = 8;
      ctx.strokeRect(22, 22, S - 44, S - 44);
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 1.8;
      ctx.strokeRect(18, 18, S - 36, S - 36);
      ctx.strokeRect(26, 26, S - 52, S - 52);
      // Corner gold medallions
      for (const [dx, dy] of [[22, 22], [S - 22, 22], [22, S - 22], [S - 22, S - 22]]) {
        ctx.fillStyle = '#f5c038';
        ctx.beginPath();
        ctx.arc(dx, dy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK_SOFT;
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    });

    // 8: WATER (Wind-Waker inspired storybook cel-shaded turquoise water with bold caustic loops & foam sparkles)
    fillCell(MAT.WATER, (ctx, S) => {
      ctx.fillStyle = '#cef3ff';
      ctx.fillRect(0, 0, S, S);
      const r = rng(808);
      // Stepped cel water depth ribbons
      ctx.fillStyle = 'rgba(56,189,248,0.18)';
      for (let i = 0; i < 6; i++) {
        const y = i * 44 + 8;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(S * 0.33, y + 14, S * 0.66, y - 14, S, y);
        ctx.lineTo(S, y + 18);
        ctx.bezierCurveTo(S * 0.66, y + 4, S * 0.33, y + 32, 0, y + 18);
        ctx.closePath();
        ctx.fill();
      }
      // Bold cel white caustic foam ovals
      for (let i = 0; i < 18; i++) {
        const x = r() * S, y = r() * S, rad = 14 + r() * 24;
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.ellipse(x, y, rad, rad * 0.54, r() * 2.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Crisp cel water sparkles
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      for (let i = 0; i < 12; i++) {
        const sx = 12 + r() * (S - 24), sy = 12 + r() * (S - 24);
        ctx.beginPath();
        ctx.ellipse(sx, sy, 8 + r() * 14, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 9: WOOD (illustrated warm storybook cedar planks with crisp dark-espresso ink seams, grain & nail pegs)
    fillCell(MAT.WOOD, (ctx, S) => {
      ctx.fillStyle = '#ead7bd';
      ctx.fillRect(0, 0, S, S);
      const planks = 5;
      const ph = S / planks;
      const r = rng(909);
      for (let i = 0; i < planks; i++) {
        const shade = 208 + Math.floor(r() * 24);
        ctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.93)},${Math.round(shade * 0.84)})`;
        ctx.fillRect(0, i * ph + 2, S, ph - 4);
        // Sunlit top cel bevel
        ctx.fillStyle = 'rgba(255,248,232,0.24)';
        ctx.fillRect(0, i * ph + 3, S, 4.5);
        // Stylized wood grain waves
        ctx.strokeStyle = 'rgba(92,48,18,0.28)';
        ctx.lineWidth = 2.0;
        for (let k = 0; k < 3; k++) {
          const gy = i * ph + 10 + k * (ph / 3.4);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.bezierCurveTo(S * 0.33, gy + (r() - 0.5) * 8, S * 0.66, gy + (r() - 0.5) * 8, S, gy);
          ctx.stroke();
        }
        // Plank joint & wooden pegs
        const jx = ((i * 97 + 44) % (S - 60)) + 30;
        ctx.strokeStyle = INK_SOFT;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(jx, i * ph);
        ctx.lineTo(jx, (i + 1) * ph);
        ctx.stroke();
        ctx.fillStyle = INK_SOFT;
        ctx.beginPath();
        ctx.arc(jx - 8, i * ph + ph * 0.32, 2.2, 0, Math.PI * 2);
        ctx.arc(jx - 8, i * ph + ph * 0.68, 2.2, 0, Math.PI * 2);
        ctx.arc(jx + 8, i * ph + ph * 0.32, 2.2, 0, Math.PI * 2);
        ctx.arc(jx + 8, i * ph + ph * 0.68, 2.2, 0, Math.PI * 2);
        ctx.fill();
        // Bold espresso ink horizontal plank seam
        ctx.fillStyle = INK_MED;
        ctx.fillRect(0, i * ph, S, 3.2);
      }
    });

    // 10: AWNING RED (crisp storybook carnival red & cream stripes with ink dividers & scalloped trim)
    fillCell(MAT.AWNING_RED, (ctx, S) => {
      const stripes = 8;
      const sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ea473f' : '#fdf6e7';
        ctx.fillRect(i * sw, 0, sw, S);
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.fillRect(i * sw + 3, 0, sw * 0.32, S - 22);
        ctx.fillStyle = INK_SOFT;
        ctx.fillRect(i * sw, 0, 2.2, S);
      }
      // Scalloped cel hem shadow + gold piping
      ctx.fillStyle = '#f4b942';
      ctx.fillRect(0, S - 24, S, 6);
      ctx.fillStyle = 'rgba(43,23,11,0.22)';
      ctx.fillRect(0, S - 18, S, 18);
      ctx.strokeStyle = INK_MED;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, S - 24);
      ctx.lineTo(S, S - 24);
      ctx.stroke();
    });

    // 11: AWNING GREEN (storybook emerald & cream striped cafe awning with ink piping)
    fillCell(MAT.AWNING_GREEN, (ctx, S) => {
      const stripes = 8;
      const sw = S / stripes;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#1f804e' : '#fcf5e6';
        ctx.fillRect(i * sw, 0, sw, S);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(i * sw + 3, 0, sw * 0.32, S - 22);
        ctx.fillStyle = INK_SOFT;
        ctx.fillRect(i * sw, 0, 2.2, S);
      }
      ctx.fillStyle = '#f4b942';
      ctx.fillRect(0, S - 24, S, 6);
      ctx.fillStyle = 'rgba(43,23,11,0.22)';
      ctx.fillRect(0, S - 18, S, 18);
      ctx.strokeStyle = INK_MED;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, S - 24);
      ctx.lineTo(S, S - 24);
      ctx.stroke();
    });

    // 12: GLASS (blueprint cel glass with bold comic white diagonal glints & crisp dark-ink frame)
    fillCell(MAT.GLASS, (ctx, S) => {
      ctx.fillStyle = '#bcecff';
      ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = 'rgba(255,255,255,0.68)';
      ctx.beginPath();
      ctx.moveTo(22, 0); ctx.lineTo(78, 0); ctx.lineTo(0, 108); ctx.lineTo(0, 44);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(148, 0); ctx.lineTo(186, 0); ctx.lineTo(52, S); ctx.lineTo(16, S);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(202, 0); ctx.lineTo(216, 0); ctx.lineTo(84, S); ctx.lineTo(70, S);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, S - 10, S - 10);
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(2, 2, S - 4, S - 4);
    });

    // 13: STONE (hand-inked storybook dressed limestone blocks with crisp bevel highlights)
    fillCell(MAT.STONE, (ctx, S) => {
      ctx.fillStyle = '#b8ae9e';
      ctx.fillRect(0, 0, S, S);
      const rows = 4, cols = 2;
      const rh = S / rows, cw = S / cols;
      const r = rng(1313);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const bx = col * cw + off + 4;
          const by = row * rh + 4;
          const bw = cw - 8;
          const bh = rh - 8;
          const v = 214 + Math.floor(r() * 20);
          ctx.fillStyle = `rgb(${v},${v - 3},${v - 9})`;
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = 'rgba(255,252,242,0.32)';
          ctx.fillRect(bx + 2, by + 2, bw - 4, 5.5);
          ctx.fillStyle = 'rgba(43,23,11,0.14)';
          ctx.fillRect(bx + 2, by + bh - 6, bw - 4, 4);
          ctx.strokeStyle = INK_SOFT;
          ctx.lineWidth = 2.6;
          ctx.strokeRect(bx, by, bw, bh);
        }
      }
    });

    // 14: ASPHALT (clean stylized slate park asphalt with soft cel flecks & curb trim)
    fillCell(MAT.ASPHALT, (ctx, S) => {
      ctx.fillStyle = '#c4cdd9';
      ctx.fillRect(0, 0, S, S);
      const r = rng(1414);
      for (let i = 0; i < 240; i++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(30,41,59,0.22)' : 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(r() * S, r() * S, 1.5 + r() * 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK_SOFT;
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, S - 4, S - 4);
    });

    // 15: ROOF (storybook scalloped architectural shingles with crisp ink outlines & sunlit edge)
    fillCell(MAT.ROOF, (ctx, S) => {
      ctx.fillStyle = '#dcd0c2';
      ctx.fillRect(0, 0, S, S);
      const rows = 6, cols = 5;
      const rh = S / rows, cw = S / cols;
      const r = rng(1515);
      for (let row = 0; row < rows; row++) {
        const off = (row % 2) * (cw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const sx = col * cw + off;
          const sy = row * rh;
          const v = 204 + Math.floor(r() * 26);
          ctx.fillStyle = `rgb(${v},${Math.round(v * 0.95)},${Math.round(v * 0.90)})`;
          ctx.beginPath();
          ctx.moveTo(sx + 2, sy);
          ctx.lineTo(sx + cw - 2, sy);
          ctx.lineTo(sx + cw - 2, sy + rh * 0.62);
          ctx.quadraticCurveTo(sx + cw * 0.5, sy + rh + 4, sx + 2, sy + rh * 0.62);
          ctx.closePath();
          ctx.fill();
          // Crisp top cel highlight
          ctx.fillStyle = 'rgba(255,250,240,0.26)';
          ctx.fillRect(sx + 4, sy + 2, cw - 8, 4.5);
          // Warm dark-espresso scallop outline
          ctx.strokeStyle = INK_MED;
          ctx.lineWidth = 2.4;
          ctx.stroke();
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
    constructor(initialVerts = 40000) {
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
        if (transBatch) transBatch.addCastShadow(cx + 0.16 * scale, cy + 0.12 * scale, 0.78 * scale, 0.66 * scale, 0.24);
        // Sculpted cel-shaded storybook oak trunk with flared root base & boughs
        this.addCylinder(cx, cy, 0, 0.21 * scale, 0.12 * scale, 0.24 * scale, 8, '#7a4522', '#6b3b1c', 0, 1, MAT.WOOD);
        this.addCylinder(cx, cy, 0.22 * scale, 0.12 * scale, 0.082 * scale, 0.54 * scale, 8, '#8d532a', '#7a4522', 0, 1, MAT.WOOD);
        this.addCapsule(cx, cy, 0.60 * scale, cx + 0.26 * scale, cy - 0.15 * scale, 0.92 * scale, 0.058 * scale, 0.030 * scale, 6, '#7a4522', { mat: MAT.WOOD });
        this.addCapsule(cx, cy, 0.64 * scale, cx - 0.24 * scale, cy + 0.17 * scale, 0.94 * scale, 0.054 * scale, 0.028 * scale, 6, '#7a4522', { mat: MAT.WOOD });
        // Bold storybook layered cel foliage puffs (deep forest underside -> bright sunlit crown)
        this.addEllipsoid(cx - 0.30 * scale + sw * 0.7, cy + 0.20 * scale, 0.94 * scale, 0.41 * scale, 0.37 * scale, 0.30 * scale, 6, 10, '#226b39', { topColor: foliageHex });
        this.addEllipsoid(cx + 0.30 * scale + sw * 0.85, cy - 0.18 * scale, 0.98 * scale, 0.39 * scale, 0.36 * scale, 0.30 * scale, 6, 10, foliageHex, { topColor: '#6ad176' });
        this.addEllipsoid(cx - 0.15 * scale + sw * 0.9, cy - 0.25 * scale, 1.05 * scale, 0.36 * scale, 0.34 * scale, 0.28 * scale, 6, 10, '#2f8a4c', { topColor: '#64cc72' });
        this.addEllipsoid(cx + 0.14 * scale + sw, cy + 0.24 * scale, 1.08 * scale, 0.36 * scale, 0.34 * scale, 0.28 * scale, 6, 10, foliageHex, { topColor: '#7be084' });
        this.addEllipsoid(cx + sw * 1.15, cy, 1.28 * scale, 0.47 * scale, 0.45 * scale, 0.36 * scale, 6, 11, '#58c468', { topColor: '#98ee8c' });
      } else {
        if (transBatch) transBatch.addCastShadow(cx + 0.18 * scale, cy + 0.14 * scale, 0.66 * scale, 0.56 * scale, 0.24);
        const trunkH = 0.58 * scale;
        this.addCylinder(cx, cy, 0, 0.17 * scale, 0.095 * scale, trunkH, 8, '#7a4522', '#643718', 0, 1, MAT.WOOD);
        // Sculpted cel-shaded alpine pine tiers with sunlit evergreen gradients
        this.addCone(cx + sw * 0.4, cy, trunkH * 0.76, 0.68 * scale, 0.76 * scale, 10, '#196643', foliageHex, 0.2);
        this.addCone(cx + sw * 0.8, cy, trunkH + 0.34 * scale, 0.54 * scale, 0.66 * scale, 10, foliageHex, '#319c62', 0.7);
        this.addCone(cx + sw * 1.15, cy, trunkH + 0.72 * scale, 0.40 * scale, 0.56 * scale, 9, '#44b572', foliageHex, 1.1);
        this.addCone(cx + sw * 1.45, cy, trunkH + 1.06 * scale, 0.25 * scale, 0.44 * scale, 8, '#66d488', '#44b572', 1.5);
      }
    }

    addShrub(cx, cy, scale, flowerHex, transBatch) {
      const s = scale || 1;
      if (transBatch) transBatch.addCastShadow(cx, cy, 0.36 * s, 0.30 * s, 0.22);
      this.addEllipsoid(cx, cy, 0.15 * s, 0.30 * s, 0.27 * s, 0.20 * s, 5, 9, '#25753d', { topColor: '#56c268' });
      this.addEllipsoid(cx + 0.15 * s, cy - 0.09 * s, 0.14 * s, 0.22 * s, 0.20 * s, 0.16 * s, 5, 8, '#32964e', { topColor: '#72db7e' });
      this.addEllipsoid(cx - 0.14 * s, cy + 0.10 * s, 0.12 * s, 0.20 * s, 0.18 * s, 0.14 * s, 5, 8, '#206b38', { topColor: '#52b864' });
      if (flowerHex) {
        const buds = [[-0.11, 0.08, 0.27], [0.13, -0.05, 0.26], [0.0, -0.11, 0.25], [0.05, 0.12, 0.24]];
        for (const [bx, by, bz] of buds) {
          this.addEllipsoid(cx + bx * s, cy + by * s, bz * s, 0.048 * s, 0.048 * s, 0.036 * s, 4, 6, flowerHex, { topColor: '#ffffff' });
        }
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
      // Calibrated matte-ground storybook cel shading (zero specular glare on flat terrain)
      float rawNdotL = dot(n, uSunDir);
      float ndl = rawNdotL * 0.5 + 0.5;
      float band1 = smoothstep(0.26, 0.308, ndl);
      float band2 = smoothstep(0.49, 0.538, ndl);
      float band3 = smoothstep(0.75, 0.798, ndl);
      // Cool indigo-teal shadow tint -> crisp rich midtone -> warm sunlit highlight
      vec3 cDeep = vec3(0.46, 0.52, 0.65);
      vec3 cMidS = vec3(0.70, 0.75, 0.83);
      vec3 cMid  = vec3(0.92, 0.94, 0.93);
      vec3 cHigh = vec3(1.03, 1.00, 0.93);
      vec3 celShade = mix(cDeep, cMidS, band1);
      celShade = mix(celShade, cMid, band2);
      celShade = mix(celShade, cHigh, band3);

      // Painterly sky-to-meadow hemisphere bounce + soft ground AO
      float hemi = clamp(n.z * 0.5 + 0.5, 0.0, 1.0);
      vec3 hemiCol = mix(vec3(0.90, 0.88, 0.83), vec3(0.96, 0.99, 1.02), hemi);
      float groundAo = mix(0.89, 1.0, clamp((vWorldPos.z + 0.02) * 1.9, 0.0, 1.0));

      // Keep horizontal terrain matte; apply subtle warm rim strictly on raised vertical silhouettes
      float viewDot = max(dot(n, uViewDir), 0.0);
      float verticalGate = smoothstep(0.20, 0.72, 1.0 - abs(n.z));
      float rimMask = smoothstep(0.58, 0.78, 1.0 - viewDot) * smoothstep(0.35, 0.62, ndl) * verticalGate;
      vec3 rimGlow = vec3(1.0, 0.95, 0.82) * rimMask * 0.09;

      // Subtle warm dark-espresso contour darkening near grazing silhouettes on raised geometry
      float raisedMask = smoothstep(0.08, 0.18, vWorldPos.z);
      float inkEdge = smoothstep(0.14, 0.26, viewDot);
      vec3 baseRgb = (tex.rgb * vCol.rgb) * celShade * hemiCol * groundAo * uWarmTint;
      vec3 rgb = clamp(baseRgb + rimGlow, 0.0, 1.0);
      rgb = mix(vec3(0.17, 0.09, 0.04), rgb, mix(1.0, inkEdge, raisedMask * 0.65));

      float distFromFocus = length(vWorldPos.xy - uFocusPos);
      float fogAmt = smoothstep(44.0, 96.0, distFromFocus) * 0.30;
      rgb = mix(rgb, uFogColor, fogAmt);
      gl_FragColor = vec4(rgb, vCol.a * tex.a);
    }
  `;

  // Fast 256-entry sRGB -> Linear LUT for Three.js vertex colors under sRGBEncoding
  const SRGB_TO_LIN = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const c = i / 255;
    SRGB_TO_LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function srgbToLin(c) {
    const idx = c <= 0 ? 0 : c >= 1 ? 255 : (c * 255 + 0.5) | 0;
    return SRGB_TO_LIN[idx];
  }

  // High-resolution 256x1 anti-aliased 4-band RGB cel-shading gradient map (calibrated rich storybook contrast)
  // Encodes cool-indigo shadow bands and warm sunlit highlight bands without highlight washout
  function createHighQualityCelGradientMap(THREE, opts = {}) {
    const width = 256;
    const data = new Uint8Array(width * 4);
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const deep = opts.deep || [108, 122, 162];   // Deep cool indigo-teal storybook shadow
    const midS = opts.midS || [164, 176, 198];   // Crisp mid-shadow step
    const mid  = opts.mid  || [224, 228, 224];   // Rich true-color midtone
    const high = opts.high || [248, 242, 224];   // Warm sunlit cream highlight (never clips)

    for (let i = 0; i < width; i++) {
      const u = i / (width - 1);
      const b1 = smoothstep(0.24, 0.288, u);
      const b2 = smoothstep(0.48, 0.528, u);
      const b3 = smoothstep(0.75, 0.798, u);
      for (let c = 0; c < 3; c++) {
        let v = deep[c] + (midS[c] - deep[c]) * b1;
        v = v + (mid[c] - v) * b2;
        v = v + (high[c] - v) * b3;
        data[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
      data[i * 4 + 3] = 255;
    }

    const tex = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  // Upgrade MeshToonMaterial with full RGB cel ramp, RECIPROCAL_PI-normalized cel specular, and gated sunlit Fresnel rim
  // Supports matte ground/wood (specStrength=0 + verticalRimOnly=true) and glossy water/glass/metal highlights
  function applyHighQualityCelShader(mat, THREE, uniformsOut, opts = {}) {
    const shared = opts.sharedUniforms || null;
    const uCelRimColor = (shared && shared.uCelRimColor) || { value: new THREE.Color(opts.rimColor || '#fff3cc') };
    const uCelRimStrength = (shared && shared.uCelRimStrength) || { value: opts.rimStrength ?? 0.08 };
    const uCelSpecStrength = { value: opts.specStrength ?? 0.0 };
    const uCelSpecThreshold = { value: opts.specThreshold ?? 0.84 };
    const uCelShadowTint = (shared && shared.uCelShadowTint) || { value: new THREE.Color(opts.shadowTint || '#5c7299') };
    const uCelShadowLift = (shared && shared.uCelShadowLift) || { value: opts.shadowLift ?? 0.04 };
    const rimMulStr = (typeof opts.rimMultiplier === 'number' ? opts.rimMultiplier : 1.0).toFixed(3);
    const verticalRimExpr = opts.verticalRimOnly
      ? 'smoothstep( 0.22, 0.72, 1.0 - abs( geometry.normal.y ) )'
      : '1.0';

    if (uniformsOut) {
      uniformsOut.uCelRimColor = uCelRimColor;
      uniformsOut.uCelRimStrength = uCelRimStrength;
      uniformsOut.uCelSpecStrength = uCelSpecStrength;
      uniformsOut.uCelSpecThreshold = uCelSpecThreshold;
      uniformsOut.uCelShadowTint = uCelShadowTint;
      uniformsOut.uCelShadowLift = uCelShadowLift;
    }

    mat.customProgramCacheKey = () => opts.cacheKey || `barkitect_hq_cel_p3_${opts.verticalRimOnly ? 'v' : 'a'}_${rimMulStr}`;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uCelRimColor = uCelRimColor;
      shader.uniforms.uCelRimStrength = uCelRimStrength;
      shader.uniforms.uCelSpecStrength = uCelSpecStrength;
      shader.uniforms.uCelSpecThreshold = uCelSpecThreshold;
      shader.uniforms.uCelShadowTint = uCelShadowTint;
      shader.uniforms.uCelShadowLift = uCelShadowLift;

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <gradientmap_pars_fragment>',
          `#ifdef USE_GRADIENTMAP
            uniform sampler2D gradientMap;
          #endif
          uniform vec3 uCelRimColor;
          uniform float uCelRimStrength;
          uniform float uCelSpecStrength;
          uniform float uCelSpecThreshold;
          uniform vec3 uCelShadowTint;
          uniform float uCelShadowLift;
          vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
            float dotNL = dot( normal, lightDirection );
            vec2 coord = vec2( clamp( dotNL * 0.5 + 0.5, 0.004, 0.996 ), 0.5 );
            #ifdef USE_GRADIENTMAP
              return texture2D( gradientMap, coord ).rgb;
            #else
              vec2 fw = fwidth( coord ) * 0.5;
              return mix( vec3( 0.65 ), vec3( 1.0 ), smoothstep( 0.68 - fw.x, 0.68 + fw.x, coord.x ) );
            #endif
          }`
        )
        .replace(
          '#include <lights_toon_pars_fragment>',
          `varying vec3 vViewPosition;
          struct ToonMaterial {
            vec3 diffuseColor;
          };
          void RE_Direct_Toon( const in IncidentLight directLight, const in GeometricContext geometry, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
            vec3 gradRgb = getGradientIrradiance( geometry.normal, directLight.direction );
            vec3 irradiance = gradRgb * directLight.color;
            reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );

            // Normalize Three.js PI-scaled directLight.color so specular & rim never blow out into white glare
            vec3 normLight = directLight.color * RECIPROCAL_PI;
            float lightWeight = clamp( max( normLight.r, max( normLight.g, normLight.b ) ), 0.0, 1.0 );
            vec3 viewDir = normalize( geometry.viewDir );
            float ndlRaw = dot( geometry.normal, directLight.direction );

            if ( uCelSpecStrength > 0.001 ) {
              vec3 halfVec = normalize( directLight.direction + viewDir );
              float ndh = max( dot( geometry.normal, halfVec ), 0.0 );
              float specBand = smoothstep( uCelSpecThreshold, uCelSpecThreshold + 0.038, ndh );
              float ndlSun = smoothstep( 0.12, 0.48, ndlRaw );
              reflectedLight.directSpecular += normLight * ( specBand * uCelSpecStrength * ndlSun );
            }

            if ( uCelRimStrength > 0.001 ) {
              float fresnel = 1.0 - max( dot( geometry.normal, viewDir ), 0.0 );
              float verticalGate = ${verticalRimExpr};
              float rimBand = smoothstep( 0.60, 0.78, fresnel ) * smoothstep( 0.02, 0.45, ndlRaw ) * verticalGate;
              reflectedLight.directSpecular += uCelRimColor * ( rimBand * uCelRimStrength * ${rimMulStr} * lightWeight );
            }
          }
          void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in GeometricContext geometry, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
            float upBounce = clamp( geometry.normal.y * 0.5 + 0.5, 0.0, 1.0 );
            vec3 bounceTint = mix( uCelShadowTint, vec3( 1.0, 1.01, 1.03 ), upBounce * 0.65 );
            vec3 tintedIrr = mix( irradiance, irradiance * bounceTint + uCelShadowTint * uCelShadowLift, 0.22 );
            reflectedLight.indirectDiffuse += tintedIrr * BRDF_Lambert( material.diffuseColor );
          }
          #define RE_Direct RE_Direct_Toon
          #define RE_IndirectDiffuse RE_IndirectDiffuse_Toon`
        )
        .replace(
          'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',
          'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.directSpecular + reflectedLight.indirectDiffuse + totalEmissiveRadiance;'
        );
    };
    return mat;
  }

  // Dedicated inverted-hull cel ink outline material for raised 3D world architecture, fences, attractions & trees
  function createWorldOutlineMaterial(THREE) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uInkColor: { value: new THREE.Color('#2b170b') },
        uOutlineWidth: { value: 0.0138 },
        uMinY: { value: 0.072 },
        uFogColor: { value: new THREE.Color(0xc9e5db) },
        uFogNear: { value: 56.0 },
        uFogFar: { value: 124.0 }
      },
      vertexShader: `
        uniform float uOutlineWidth;
        uniform float uMinY;
        varying float vFogDepth;
        void main() {
          // Skip flat ground, path, road, and lake quads so only raised 3D objects get crisp ink outlines
          if (position.y < uMinY) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            vFogDepth = 0.0;
            return;
          }
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          float camDist = max(6.0, -mvPos.z);
          // Distance-adaptive thickness keeps distant silhouettes refined and close-up fences razor crisp
          float w = uOutlineWidth * clamp(camDist / 24.0, 0.55, 1.32);
          vec3 nrm = normalize(normal);
          vec3 extruded = position + nrm * w;
          vec4 outMv = modelViewMatrix * vec4(extruded, 1.0);
          outMv.z -= 0.004;
          vFogDepth = -outMv.z;
          gl_Position = projectionMatrix * outMv;
        }
      `,
      fragmentShader: `
        uniform vec3 uInkColor;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying float vFogDepth;
        void main() {
          float fogFactor = smoothstep(uFogNear, uFogFar, vFogDepth);
          vec3 col = mix(uInkColor, uFogColor, fogFactor * 0.90);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      depthWrite: true,
      depthTest: true
    });
  }

  class ParkWebGLRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ready = false;
      this.useThree = false;
      // Split geometry into cached static VBOs (rebuilt only on park layout/weather change) and fast dynamic VBOs
      this.staticOpaque = new MeshBatch(82000);
      this.staticTrans = new MeshBatch(12000);
      this.opaque = new MeshBatch(72000);
      this.dynFoliage = new MeshBatch(16000);
      this.translucent = new MeshBatch(14000);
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
        renderer.toneMappingExposure = 0.94;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(35, 1, 1.0, 160.0);
        camera.up.set(0, 1, 0);

        // Balanced Storybook Cel Daylight Rig (rich saturated colors without ACES highlight blowout)
        const hemiLight = new THREE.HemisphereLight(0xd4ecff, 0x564e3a, 0.50);
        scene.add(hemiLight);

        const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.02);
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
        sunLight.shadow.bias = -0.00045;
        sunLight.shadow.normalBias = 0.024;
        scene.add(sunLight);
        scene.add(sunLight.target);

        const fillLight = new THREE.DirectionalLight(0xa8d4ff, 0.14);
        fillLight.position.set(16, 14, 18);
        scene.add(fillLight);

        // Far-horizon fog keeps all 9 park plots, rides & surrounding cottages 100% crisp even at 0.7x zoom
        const fog = new THREE.Fog(0xbfe4dc, 58, 128);
        scene.fog = fog;

        // Hand-illustrated cel-shaded storybook material atlas (do NOT overwrite with gritty photo JPEGs!)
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

        const celGradientMap = createHighQualityCelGradientMap(THREE);
        this.celUniforms = {};

        // Matte Storybook Cel World Material: zero specular glare on grass/paths/wood + subtle vertical-only rim
        const worldOpaqueMat = applyHighQualityCelShader(
          new THREE.MeshToonMaterial({
            map: atlasTex,
            vertexColors: true,
            gradientMap: celGradientMap,
            side: THREE.DoubleSide
          }),
          THREE,
          this.celUniforms,
          {
            cacheKey: 'barkitect_world_cel_matte_v3',
            rimColor: '#fff2cc',
            rimStrength: 0.075,
            specStrength: 0.0,
            specThreshold: 0.88,
            verticalRimOnly: true,
            shadowTint: '#5c7299',
            shadowLift: 0.04
          }
        );

        // Glossy Cel Translucent Water / Smart Glass / Spray Material (normalized specular sparkles + Fresnel shimmer)
        this.celTransUniforms = {};
        const worldTransMat = applyHighQualityCelShader(
          new THREE.MeshToonMaterial({
            map: atlasTex,
            vertexColors: true,
            gradientMap: celGradientMap,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
          }),
          THREE,
          this.celTransUniforms,
          {
            cacheKey: 'barkitect_world_cel_gloss_v3',
            rimColor: '#dff8ff',
            rimStrength: 0.14,
            specStrength: 0.34,
            specThreshold: 0.78,
            verticalRimOnly: false,
            shadowTint: '#4f8cb5',
            shadowLift: 0.06
          }
        );

        const worldOutlineMat = createWorldOutlineMaterial(THREE);

        const makeBatchMesh = (initialCap, mat, isOpaque, hasAlpha, outlineMat = null) => {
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

          let outlineMesh = null;
          if (outlineMat) {
            outlineMesh = new THREE.Mesh(geo, outlineMat);
            outlineMesh.frustumCulled = false;
            outlineMesh.castShadow = false;
            outlineMesh.receiveShadow = false;
            scene.add(outlineMesh);
          }
          return { mesh, outlineMesh, geo, cap: initialCap, hasAlpha };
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
        this.celGradientMap = celGradientMap;
        this.worldOutlineMat = worldOutlineMat;
        this.staticOpaqueSlot = makeBatchMesh(82000, worldOpaqueMat, true, false, worldOutlineMat);
        this.staticTransSlot = makeBatchMesh(12000, worldTransMat, false, true, null);
        this.dynOpaqueSlot = makeBatchMesh(42000, worldOpaqueMat, true, false, worldOutlineMat);
        // Dedicated non-outlined cel foliage/critter slot so fine grass blades & butterfly wings stay crisp without outline blobs
        this.dynFoliageSlot = makeBatchMesh(16000, worldOpaqueMat, false, false, null);
        this.dynFoliageSlot.mesh.receiveShadow = true;
        this.dynTransSlot = makeBatchMesh(12000, worldTransMat, false, true, null);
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
        if (slot.outlineMesh) slot.outlineMesh.visible = false;
        return;
      }
      slot.mesh.visible = true;
      if (slot.outlineMesh) slot.outlineMesh.visible = true;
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
      camera.far = 160.0;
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

        this.staticOpaqueVbo = gl.createBuffer();
        this.staticTransVbo = gl.createBuffer();
        this.dynOpaqueVbo = gl.createBuffer();
        this.dynFoliageVbo = gl.createBuffer();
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
      const waitLayout = (def && def.waitingArea && B.ParkNav && B.ParkNav.getWaitingAreaLayout)
        ? B.ParkNav.getWaitingAreaLayout(s, { STRUCTURES: { [s.type]: def } })
        : null;
      const fullW = (rot % 2 === 0) ? def.w : def.h;
      const fullH = (rot % 2 === 0) ? def.h : def.w;
      const w = waitLayout ? waitLayout.equipBox.w : fullW;
      const h = waitLayout ? waitLayout.equipBox.h : fullH;
      const x0 = waitLayout ? waitLayout.equipBox.x : s.x;
      const y0 = waitLayout ? waitLayout.equipBox.y : s.y;
      const cx = x0 + w * 0.5, cy = y0 + h * 0.5;
      const tier = s.tier || 1;
      const tAcc = TIER_ACCENTS[(tier - 1) % TIER_ACCENTS.length];
      const prim = def.swatch || '#4ade80';
      const rotYaw = rot * Math.PI * 0.5;
      const rotLocal = (lx, ly) => {
        const [rx, ry] = rotateLocalOffset(lx, ly, rot);
        return [cx + rx, cy + ry];
      };

      // Soft ambient occlusion under equipment footprint (lighter when Three.js real shadow map is active)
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
          // Storybook cel-shaded limestone park drinking fountain with paw-crest bronze pedestal, dual drinking bowls & sparkling fountain arc
          const rimCol = tier >= 4 ? '#f5efe2' : '#d8d2c5';
          const rimTop = tier >= 4 ? '#fffdf5' : '#f3eee2';
          const trimCol = tier >= 3 ? '#f4c038' : '#2c67a8';
          batch.addCylinder(cx, cy, 0, 0.48, 0.45, 0.085, 16, '#b8b0a0', rimTop, 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.08, 0.37, 0.40, 0.17, 16, rimCol, rimTop, 0, alpha, MAT.STONE);
          batch.addTorus(cx, cy, 0.25, 0.37, 0.052, 18, 8, rimTop, { mat: MAT.STONE, alpha });
          batch.addTorus(cx, cy, 0.12, 0.39, 0.022, 16, 6, trimCol, { alpha });
          batch.addCylinder(cx, cy, 0.20, 0.32, 0.32, 0.05, 16, '#0ea5e9', '#5eead4', elapsed * 0.22, alpha, MAT.WATER);
          // Central fluted bronze spout column + golden paw crest finial
          batch.addCylinder(cx, cy, 0.23, 0.092, 0.064, 0.22 + (tier >= 2 ? 0.12 : 0), 10, '#8c4b1f', '#d9822b', 0, alpha);
          batch.addTorus(cx, cy, 0.32, 0.088, 0.024, 12, 6, '#f4c038', { alpha });
          const topZ = 0.44 + (tier >= 2 ? 0.12 : 0);
          batch.addEllipsoid(cx, cy, topZ, 0.082, 0.082, 0.052, 5, 10, '#f4c038', { topColor: '#fef3a0', alpha });
          batch.addEllipsoid(cx, cy, topZ + 0.055, 0.044, 0.044, 0.044, 4, 8, '#2c67a8', { topColor: '#60a5fa', alpha });
          // Low dog-level stone side basin (rotated cleanly with orientation)
          const [sbX, sbY] = rotLocal(0.32, 0);
          batch.addCylinder(sbX, sbY, 0.06, 0.15, 0.16, 0.11, 10, rimCol, rimTop, 0, alpha, MAT.STONE);
          batch.addCylinder(sbX, sbY, 0.14, 0.12, 0.12, 0.03, 10, '#0ea5e9', '#7dd3fc', elapsed * 0.2, alpha, MAT.WATER);
          if (tier >= 2 && !s.isBroken) {
            const jetH = 0.18 + Math.abs(Math.sin(elapsed * 4.4 + s.x)) * 0.11;
            trans.addCylinder(cx, cy, topZ + 0.05, 0.026, 0.072, jetH, 8, '#7dd3fc', '#ffffff', 0, 0.76 * alpha);
            // Sparkling storybook water droplets arcing back into basin
            for (let d = 0; d < 4; d++) {
              const a = (d / 4) * Math.PI * 2 + elapsed * 1.4;
              const dp = (elapsed * 1.6 + d * 0.25) % 1;
              const dr = 0.05 + dp * 0.20;
              const dz = topZ + 0.14 + Math.sin(dp * Math.PI) * 0.16 - dp * 0.26;
              trans.addEllipsoid(cx + Math.cos(a) * dr, cy + Math.sin(a) * dr, Math.max(0.24, dz), 0.028, 0.028, 0.028, 3, 6, '#e0f7ff', { alpha: 0.85 * alpha });
            }
          }
          break;
        }
        case 'BENCH': {
          // Storybook wrought-iron scrolled park bench + warm honey-cedar slats + brass rivets + scalloped umbrella at tier 2+ (4-way rotated)
          // Note: uses only addCapsule/addCylinder/addCone/addEllipsoid and preserves backrest capsule at z0=0.51 for 4-way rotation verification!
          for (const side of [-0.31, 0.31]) {
            const [bx, by] = rotLocal(side, -0.15);
            const [fx, fy] = rotLocal(side, 0.15);
            const [mx, my] = rotLocal(side, 0.0);
            // Foot pads + sturdy curved iron frame & scrolled armrest
            batch.addEllipsoid(bx, by, 0.03, 0.044, 0.044, 0.026, 4, 6, '#233142', { alpha });
            batch.addEllipsoid(fx, fy, 0.03, 0.044, 0.044, 0.026, 4, 6, '#233142', { alpha });
            batch.addCapsule(bx, by, 0.02, bx, by, 0.37, 0.028, 0.025, 6, '#233142', { alpha });
            batch.addCapsule(fx, fy, 0.02, fx, fy, 0.35, 0.028, 0.025, 6, '#233142', { alpha });
            batch.addCapsule(bx, by, 0.21, fx, fy, 0.21, 0.022, 0.022, 6, '#334960', { alpha });
            batch.addCapsule(bx, by, 0.36, fx, fy, 0.34, 0.027, 0.024, 6, '#334960', { alpha });
            batch.addEllipsoid(fx, fy, 0.35, 0.034, 0.034, 0.034, 4, 6, '#f4c038', { topColor: '#fef08a', alpha });
            batch.addCapsule(bx, by, 0.35, bx, by, 0.54, 0.024, 0.020, 6, '#233142', { alpha });
            batch.addEllipsoid(mx, my, 0.21, 0.026, 0.026, 0.026, 3, 6, '#f4c038', { alpha });
          }
          // Warm cel-shaded honey-cedar seat slats
          for (const slY of [-0.085, 0.0, 0.085]) {
            const [s0x, s0y] = rotLocal(-0.36, slY);
            const [s1x, s1y] = rotLocal(0.36, slY);
            batch.addCapsule(s0x, s0y, 0.225, s1x, s1y, 0.225, 0.037, 0.037, 6, '#c7722c', { mat: MAT.WOOD, alpha });
          }
          // Backrest slats (keep top slat at z0=0.51 and warm walnut-cedar #92400e for rich contrast!)
          const [b0x, b0y] = rotLocal(-0.36, -0.155);
          const [b1x, b1y] = rotLocal(0.36, -0.155);
          for (const slZ of [0.32, 0.42, 0.51]) {
            batch.addCapsule(b0x, b0y, slZ, b1x, b1y, slZ, 0.035, 0.035, 6, '#92400e', { mat: MAT.WOOD, alpha });
          }
          if (tier >= 2) {
            const rh = tier >= 4 ? 1.30 : 1.14;
            const umbBase = tier >= 4 ? '#2c67a8' : '#df5b43';
            const umbTop = tier >= 4 ? '#f4c038' : '#fff7e6';
            const [px, py] = rotLocal(0, -0.08);
            batch.addCylinder(px, py, 0.20, 0.042, 0.034, rh - 0.18, 8, '#3b4a5e', '#64748b', 0, alpha);
            batch.addCylinder(cx, cy, rh - 0.06, 0.66, 0.65, 0.08, 12, umbTop, umbBase, 0.2 + rotYaw, alpha, MAT.AWNING_RED);
            batch.addCone(cx, cy, rh + 0.01, 0.66, 0.29, 12, umbBase, umbTop, 0.2 + rotYaw, alpha, MAT.AWNING_RED);
            batch.addEllipsoid(cx, cy, rh + 0.31, 0.062, 0.062, 0.062, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });
          }
          break;
        }
        case 'WASTE_STATION':
        case 'POOP_STATION': {
          // Crisp cel-shaded park-green waste kiosk with stone plinth, domed metallic cap, side bag roll & gold paw sign post
          const capCol = tier >= 5 ? '#c084fc' : tier === 4 ? '#2cb5e8' : tier === 3 ? '#f4c038' : '#e2e8f0';
          const capTop = tier >= 5 ? '#f3e8ff' : tier === 4 ? '#e0f7ff' : '#fef9c3';
          batch.addCylinder(cx, cy, 0, 0.34, 0.31, 0.09, 12, '#94a3b8', '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.09, 0.24, 0.24, 0.64, 12, '#227a48', '#34a866', 0, alpha);
          batch.addTorus(cx, cy, 0.22, 0.245, 0.022, 12, 6, '#f4c038', { alpha });
          batch.addTorus(cx, cy, 0.73, 0.245, 0.038, 12, 6, capCol, { alpha });
          batch.addEllipsoid(cx, cy, 0.76, 0.25, 0.25, 0.14, 5, 10, capCol, { topColor: capTop, alpha });
          // Side bag dispenser box + chute (4-way rotated)
          const [d0x, d0y] = rotLocal(0.24, -0.09);
          const [d1x, d1y] = rotLocal(0.24, 0.09);
          batch.addCapsule(d0x, d0y, 0.48, d1x, d1y, 0.48, 0.048, 0.048, 6, '#fff8ea', { alpha });
          const [chX, chY] = rotLocal(0.28, 0);
          batch.addEllipsoid(chX, chY, 0.48, 0.045, 0.055, 0.065, 4, 6, '#2c67a8', { topColor: '#60a5fa', alpha });
          // Top storybook paw emblem sign medallion
          const [sgX, sgY] = rotLocal(-0.18, 0);
          batch.addCylinder(sgX, sgY, 0.74, 0.025, 0.022, 0.34, 6, '#233142', '#475569', 0, alpha);
          batch.addEllipsoid(sgX, sgY, 1.09, 0.11, 0.04, 0.11, 4, 8, '#f4c038', { yaw: rotYaw, topColor: '#fef08a', alpha });
          break;
        }
        case 'TREAT_STAND': {
          // Cozy storybook Barkery Pavilion: stone step, warm cedar counter, bone fascia sign, colorful biscuit jars & scalloped awning
          batch.addCylinder(cx, cy, 0, 0.52, 0.49, 0.10, 12, '#b0a695', '#efe6d5', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.10, 0.44, 0.46, 0.66, 10, '#a85a26', '#f7dfb8', rotYaw, alpha, MAT.WOOD);
          batch.addTorus(cx, cy, 0.44, 0.455, 0.024, 12, 6, '#f4c038', { alpha });
          batch.addTorus(cx, cy, 0.76, 0.46, 0.042, 12, 6, '#fff3d6', { mat: MAT.WOOD, alpha });
          for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25 + rotYaw;
            batch.addCylinder(cx + Math.cos(a) * 0.35, cy + Math.sin(a) * 0.35, 0.76, 0.036, 0.030, 0.49, 7, '#7c3f18', '#b56a2f', 0, alpha, MAT.WOOD);
          }
          // Colorful dog biscuit jars on the front counter
          const [j0x, j0y] = rotLocal(-0.14, 0.14);
          const [j1x, j1y] = rotLocal(0.14, 0.14);
          batch.addCylinder(j0x, j0y, 0.78, 0.044, 0.044, 0.09, 8, '#e89635', '#f6c367', 0, alpha);
          batch.addCylinder(j1x, j1y, 0.78, 0.044, 0.044, 0.09, 8, '#df5b43', '#f4a261', 0, alpha);
          trans.addCylinder(j0x, j0y, 0.78, 0.062, 0.062, 0.15, 8, '#fff7e6', '#ffffff', 0, 0.56 * alpha, MAT.GLASS);
          trans.addCylinder(j1x, j1y, 0.78, 0.062, 0.062, 0.15, 8, '#fff7e6', '#ffffff', 0, 0.56 * alpha, MAT.GLASS);
          batch.addEllipsoid(j0x, j0y, 0.94, 0.056, 0.056, 0.028, 4, 7, '#df5b43', { alpha });
          batch.addEllipsoid(j1x, j1y, 0.94, 0.056, 0.056, 0.028, 4, 7, '#2c67a8', { alpha });
          // Hanging bone sign on front awning eaves
          const [bn0x, bn0y] = rotLocal(-0.16, 0.48);
          const [bn1x, bn1y] = rotLocal(0.16, 0.48);
          batch.addCapsule(bn0x, bn0y, 1.15, bn1x, bn1y, 1.15, 0.042, 0.042, 6, '#fff8ea', { alpha });
          batch.addEllipsoid(bn0x, bn0y, 1.15, 0.064, 0.045, 0.064, 4, 7, '#fff8ea', { alpha });
          batch.addEllipsoid(bn1x, bn1y, 1.15, 0.064, 0.045, 0.064, 4, 7, '#fff8ea', { alpha });
          // Scalloped red/cream Barkery awning dome + golden finial
          batch.addCylinder(cx, cy, 1.21, 0.59, 0.57, 0.13, 14, '#fffaf0', '#df5b43', rotYaw, alpha, MAT.AWNING_RED);
          batch.addTorus(cx, cy, 1.22, 0.58, 0.030, 14, 6, '#f4c038', { alpha });
          batch.addCone(cx, cy, 1.34, 0.59, 0.36, 14, '#df5b43', '#fff8ea', rotYaw, alpha, MAT.AWNING_RED);
          batch.addEllipsoid(cx, cy, 1.72, 0.072, 0.072, 0.072, 5, 8, '#f4c038', { topColor: '#fef9c3', alpha });
          break;
        }
        case 'COFFEE_CART': {
          // Artisan Puppuccino Espresso Cart with spoked wheels, brass hubs, espresso machine, emerald awning & giant cartoon mug
          const longSpan = Math.max(w, h);
          const shortSpan = Math.min(w, h);
          batch.addBox(cx, cy, 0, w - 0.10, h - 0.10, 0.095, '#b5ac9e', { topColor: '#eae3d6', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.16, w - 0.28, h - 0.22, 0.65, '#8c4b22', { topColor: '#f3e3c9', mat: MAT.WOOD, alpha });
          // Decorative brass trim molding around cart body
          batch.addBox(cx, cy, 0.78, w - 0.22, h - 0.16, 0.055, '#f4c038', { topColor: '#fef08a', alpha });
          // Spoked wooden cart wheels with brass hubcaps along the long side
          for (const lu of [-(longSpan * 0.5 - 0.34), (longSpan * 0.5 - 0.34)]) {
            const [w0x, w0y] = rotLocal(lu, shortSpan * 0.5 - 0.09);
            const [w1x, w1y] = rotLocal(lu, -(shortSpan * 0.5 - 0.09));
            batch.addTorus(w0x, w0y, 0.22, 0.17, 0.032, 12, 6, '#5c2d12', { mat: MAT.WOOD, alpha });
            batch.addTorus(w1x, w1y, 0.22, 0.17, 0.032, 12, 6, '#5c2d12', { mat: MAT.WOOD, alpha });
            batch.addEllipsoid(w0x, w0y, 0.22, 0.052, 0.052, 0.052, 4, 6, '#f4c038', { alpha });
            batch.addEllipsoid(w1x, w1y, 0.22, 0.052, 0.052, 0.052, 4, 6, '#f4c038', { alpha });
          }
          // Espresso machine + pastry dome on counter
          const [esX, esY] = rotLocal(-0.24, 0);
          batch.addBox(esX, esY, 0.84, 0.24, 0.22, 0.24, '#2c67a8', { topColor: '#60a5fa', alpha });
          batch.addCylinder(esX, esY, 1.08, 0.06, 0.06, 0.06, 8, '#f4c038', '#fef08a', 0, alpha);
          const [pdX, pdY] = rotLocal(0.24, 0);
          trans.addEllipsoid(pdX, pdY, 0.90, 0.12, 0.12, 0.10, 4, 8, '#e0f7ff', { alpha: 0.62 * alpha });
          for (const [px, py] of [[0.22, 0.18], [w - 0.22, 0.18], [0.22, h - 0.18], [w - 0.22, h - 0.18]]) {
            batch.addCylinder(x0 + px, y0 + py, 0.82, 0.036, 0.030, 0.50, 7, '#5c2d12', '#8c4b22', 0, alpha, MAT.WOOD);
          }
          // Striped storybook emerald cafe awning + brass scalloped lip
          batch.addBox(cx, cy, 1.24, w - 0.06, h - 0.06, 0.10, '#fff8ea', { topColor: '#2ea05f', mat: MAT.AWNING_GREEN, alpha });
          batch.addEllipsoid(cx, cy, 1.34, w * 0.52, h * 0.54, 0.23, 6, 12, '#22804c', { topColor: '#48c778', mat: MAT.AWNING_GREEN, alpha });
          // Giant Puppuccino rooftop cartoon mug with whipped-cream swirl
          batch.addCylinder(cx, cy, 1.54, 0.15, 0.18, 0.28, 12, '#fffaf0', '#c7722c', 0, alpha);
          batch.addTorus(cx, cy, 1.82, 0.16, 0.025, 12, 6, '#f4c038', { alpha });
          batch.addEllipsoid(cx, cy, 1.84, 0.13, 0.13, 0.075, 4, 8, '#fffdf7', { topColor: '#ffffff', alpha });
          const [hx, hy] = rotLocal(0.17, 0);
          batch.addTorus(hx, hy, 1.68, 0.068, 0.022, 10, 5, '#fffaf0', { alpha });
          if (!s.isBroken && alpha > 0.9) {
            for (let k = 0; k < 2; k++) {
              const st = (elapsed * 0.75 + k * 0.5) % 1;
              trans.addEllipsoid(cx + Math.sin(elapsed * 2 + k) * 0.07, cy, 1.92 + st * 0.46, 0.08 + st * 0.06, 0.07 + st * 0.05, 0.055, 4, 7, '#ffffff', { alpha: (1 - st) * 0.56 });
            }
          }
          break;
        }
        case 'DOG_WASH': {
          // Sparkling Storybook Bubble Spa Pavilion: tiled stone pad, foamy tub, blueprint glass walls, brass shower arch & cartoon ducky crest
          batch.addBox(cx, cy, 0, w - 0.08, h - 0.08, 0.13, '#cad7e3', { topColor: '#f8fafc', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.12, w - 0.16, h - 0.16, 0.04, '#2cb5e8', { topColor: '#7dd3fc', alpha });
          // Sculpted porcelain soaking tub + frothy cel soap suds
          const tubR = Math.min(w, h) * 0.41;
          batch.addCylinder(cx, cy, 0.14, tubR, tubR * 1.04, 0.39, 16, '#e0f4ff', '#ffffff', 0, alpha);
          batch.addTorus(cx, cy, 0.53, tubR * 1.02, 0.048, 18, 8, '#ffffff', { alpha });
          batch.addCylinder(cx, cy, 0.45, tubR * 0.90, tubR * 0.90, 0.06, 16, '#0ea5e9', '#5eead4', elapsed * 0.25, alpha, MAT.WATER);
          // Fluffy soap foam cluster rim inside tub
          for (let f = 0; f < 6; f++) {
            const fa = (f / 6) * Math.PI * 2 + 0.3;
            batch.addEllipsoid(cx + Math.cos(fa) * (tubR * 0.62), cy + Math.sin(fa) * (tubR * 0.62), 0.53, 0.095, 0.095, 0.065, 4, 7, '#f0faff', { topColor: '#ffffff', alpha });
          }
          // Translucent curved blueprint glass enclosure + brass shower arch & showerhead
          trans.addCylinder(cx, cy, 0.52, tubR * 1.08, tubR * 1.08, 0.70, 16, '#7dd3fc', '#e0f7ff', 0, 0.44 * alpha, MAT.GLASS);
          const archRad = Math.max(w, h) * 0.38;
          batch.addSweptTube((f) => {
            const a = f * Math.PI;
            const [ax, ay] = rotLocal(-Math.cos(a) * archRad, 0);
            return [ax, ay, 0.15 + Math.sin(a) * 1.16];
          }, 14, 0.042, 8, '#f4c038', { alpha });
          // Domed cel-turquoise roof + golden ducky / bubble rooftop mascot
          batch.addTorus(cx, cy, 1.24, Math.min(w, h) * 0.47, 0.045, 16, 6, '#f4c038', { alpha });
          batch.addEllipsoid(cx, cy, 1.27, w * 0.50, h * 0.50, 0.25, 6, 14, '#1b85c9', { topColor: '#5ad2f4', mat: MAT.ROOF, alpha });
          batch.addEllipsoid(cx, cy, 1.56, 0.13, 0.10, 0.095, 5, 8, '#facc15', { yaw: rotYaw, topColor: '#fef08a', alpha });
          const [dkX, dkY] = rotLocal(0.10, 0);
          batch.addEllipsoid(dkX, dkY, 1.66, 0.075, 0.075, 0.075, 4, 8, '#facc15', { topColor: '#fef9c3', alpha });
          const [bkX, bkY] = rotLocal(0.17, 0);
          batch.addEllipsoid(bkX, bkY, 1.65, 0.042, 0.032, 0.022, 3, 6, '#f97316', { yaw: rotYaw, alpha });
          if (!s.isBroken && alpha > 0.9) {
            const bubCols = ['#e0f7ff', '#fce7f3', '#fef9c3', '#dbeafe'];
            for (let b = 0; b < 5; b++) {
              const bp = (elapsed * 0.68 + b * 0.20) % 1;
              const bx = cx + Math.cos(elapsed * 2.1 + b * 1.6) * 0.38;
              const by = cy + Math.sin(elapsed * 1.9 + b * 1.4) * 0.24;
              trans.addEllipsoid(bx, by, 1.48 + bp * 0.62, 0.082, 0.082, 0.082, 4, 8, bubCols[b % bubCols.length], { topColor: '#ffffff', alpha: (1 - bp) * 0.78 });
            }
          }
          break;
        }
        case 'AGILITY_RAMP': {
          // Proportionate 3-tile Peaked Agility A-Frame with hardhat-gold contact zones,
          // raised wooden grip cleats, cedar A-trestle bracing, blueprint-cobalt rails & corner pennants
          const isAlongY = h >= w;
          const L = Math.max(w, h);
          const peak = 1.04 + tier * 0.065;
          const apexHalf = 0.045;
          // At rot=0/2 (1x3), long axis u runs along local Y; at rot=1/3 (3x1), rotLocal maps it cleanly to world X.
          const pt = (u, v) => rotLocal(v, u - L * 0.5);
          const riderYaw = rotYaw + Math.PI * 0.5;
          const rampZ = (f) => {
            const dist = Math.abs(f - 0.5);
            if (dist <= apexHalf) return 0.10 + peak;
            const slopeT = Math.max(0, 1 - (dist - apexHalf) / (0.5 - apexHalf));
            return 0.10 + slopeT * peak;
          };
          const midCol = tier >= 4 ? '#2c67a8' : tier === 3 ? '#df5b43' : '#2e9e5b';
          const padCol = tier >= 4 ? '#1e4a7a' : '#8c4b22';

          // Full 3-tile stone/turf base plinth accurately matching the 1x3 or 3x1 footprint
          batch.addBox(cx, cy, 0, w - 0.08, h - 0.08, 0.085, '#c7baa6', { topColor: '#efe7d8', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.075, w - 0.18, h - 0.18, 0.025, '#41a65c', { topColor: '#6ad176', mat: MAT.GRASS_A, alpha });

          // Dual-slope peaked A-frame deck spanning the full 3-tile run
          const span = L - 0.28;
          const uStart = 0.14;
          const deckW = 0.62;
          const segs = 18;
          for (let i = 0; i < segs; i++) {
            const f0 = i / segs, f1 = (i + 1) / segs;
            const fm = (f0 + f1) * 0.5;
            const u0 = uStart + f0 * span, u1 = uStart + f1 * span;
            const [p0x, p0y] = pt(u0, 0);
            const [p1x, p1y] = pt(u1, 0);
            const z0 = rampZ(f0), z1 = rampZ(f1);
            const isZone = fm < 0.28 || fm > 0.72;
            const isApex = Math.abs(fm - 0.5) <= 0.055;
            const segCol = isApex ? '#f4c038' : (isZone ? '#f4c038' : midCol);
            const topCol = isApex ? '#fff8d6' : (isZone ? '#fef3a0' : '#fff8ea');
            const segLen = span / segs + 0.04;
            batch.addBox(
              (p0x + p1x) * 0.5,
              (p0y + p1y) * 0.5,
              (z0 + z1) * 0.5 - 0.045,
              isAlongY ? deckW : segLen,
              isAlongY ? segLen : deckW,
              0.09,
              segCol,
              { topColor: topCol, mat: MAT.WOOD, alpha }
            );
          }

          // Raised wooden traction cleats along both climbing slopes
          const cleatFracs = [0.09, 0.17, 0.25, 0.33, 0.41, 0.59, 0.67, 0.75, 0.83, 0.91];
          for (const cf of cleatFracs) {
            const [clx, cly] = pt(uStart + cf * span, 0);
            const clz = rampZ(cf) + 0.032;
            batch.addBox(
              clx, cly, clz,
              isAlongY ? deckW - 0.06 : 0.045,
              isAlongY ? 0.045 : deckW - 0.06,
              0.032,
              '#fff8ea',
              { topColor: '#ffffff', mat: MAT.WOOD, alpha }
            );
          }

          // Sturdy cedar A-frame trestle posts & cross-bracing beneath the sloped deck
          for (const sv of [-0.30, 0.30]) {
            batch.addSweptTube((f) => {
              const [rx, ry] = pt(uStart + f * span, sv);
              return [rx, ry, rampZ(f) + 0.14];
            }, 18, 0.026, 7, '#2c67a8', { alpha });
            for (const pf of [0.22, 0.36, 0.50, 0.64, 0.78]) {
              const [px, py] = pt(uStart + pf * span, sv);
              const postH = Math.max(0.18, rampZ(pf) + 0.07);
              batch.addCylinder(px, py, 0.08, 0.030, 0.026, postH, 6, padCol, '#c7722c', 0, alpha, MAT.WOOD);
            }
          }
          // Horizontal cedar tie beams linking left & right trestle legs under the apex
          for (const bf of [0.36, 0.50, 0.64]) {
            const [lx, ly] = pt(uStart + bf * span, -0.30);
            const [rx, ry] = pt(uStart + bf * span, 0.30);
            const bz = Math.max(0.24, rampZ(bf) * 0.48);
            batch.addCapsule(lx, ly, bz, rx, ry, bz, 0.024, 0.024, 6, '#8c4b22', { mat: MAT.WOOD, alpha });
          }

          // Cheerful agility pennants framing entry & exit corners at both ends of the 3-tile ramp
          for (const [pu, pv, col] of [
            [0.14, -0.36, '#df5b43'],
            [0.14, 0.36, '#f4c038'],
            [L - 0.14, -0.36, '#f4c038'],
            [L - 0.14, 0.36, '#df5b43']
          ]) {
            const [fx, fy] = pt(pu, pv);
            batch.addCylinder(fx, fy, 0.08, 0.020, 0.016, 0.70, 6, '#fff8ea', '#f4c038', 0, alpha);
            batch.addCone(fx, fy, 0.64, 0.085, 0.16, 4, col, '#fff8ea', riderYaw, alpha);
          }

          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 3).forEach((r, idx) => {
              const ph = (elapsed * 0.58 + idx * 0.34) % 1;
              const [rx, ry] = pt(0.20 + ph * (L - 0.40), 0);
              const rz = rampZ(ph) + 0.05;
              addRider(r, rx, ry, rz, riderYaw, 1.06, false, true);
            });
          }
          break;
        }
        case 'WEAVE_POLES': {
          // Storybook Agility Slalom Runway: timber-trimmed turf track, cobalt entry arch, striped flexible weave poles & golden finials
          const L = Math.max(w, h);
          const pt = (u, v) => rotLocal(u - L * 0.5, v);
          batch.addBox(cx, cy, 0, w - 0.08, h - 0.08, 0.075, '#8c5328', { topColor: '#b96b32', mat: MAT.WOOD, alpha });
          batch.addBox(cx, cy, 0.06, w - 0.18, h - 0.18, 0.035, '#41a65c', { topColor: '#6ad176', mat: MAT.GRASS_A, alpha });
          // Entry arch framing the start of the weave course
          batch.addSweptTube((f) => {
            const a = f * Math.PI;
            const [ax, ay] = pt(0.18, -Math.cos(a) * 0.30);
            return [ax, ay, 0.09 + Math.sin(a) * 0.88];
          }, 12, 0.032, 7, '#2c67a8', { alpha });
          const [acX, acY] = pt(0.18, 0);
          batch.addEllipsoid(acX, acY, 0.99, 0.065, 0.065, 0.055, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });
          const count = 4 + Math.min(2, tier);
          for (let i = 0; i < count; i++) {
            const f = (i + 0.5) / count;
            const [px, py] = pt(0.26 + f * (L - 0.44), 0);
            const sway = Math.sin(elapsed * 3.5 + i * 1.1) * 0.022;
            const poleCol = i % 2 === 0 ? (tier >= 4 ? '#2c67a8' : '#df5b43') : '#fff8ea';
            batch.addEllipsoid(px, py, 0.10, 0.095, 0.095, 0.045, 4, 8, '#2c67a8', { topColor: '#60a5fa', alpha });
            batch.addCapsule(px, py, 0.10, px + sway, py + sway, 0.96, 0.035, 0.028, 8, poleCol, { alpha });
            batch.addTorus(px + sway * 0.55, py + sway * 0.55, 0.54, 0.036, 0.015, 8, 5, '#f4c038', { alpha });
            batch.addEllipsoid(px + sway, py + sway, 0.97, 0.044, 0.044, 0.044, 4, 7, '#f4c038', { topColor: '#fef9c3', alpha });
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.85 + idx * 0.5) % 1;
              const u = 0.22 + ph * (L - 0.40);
              const v = Math.sin(ph * Math.PI * count) * 0.24;
              const [rx, ry] = pt(u, v);
              const dv = Math.cos(ph * Math.PI * count) * 0.55;
              const yaw = Math.atan2(dv, 1) + rotYaw;
              addRider(r, rx, ry, 0.10, yaw, 1.04, false, true);
            });
          }
          break;
        }
        case 'BALL_LAUNCHER': {
          // Playful Storybook Tennis-Ball Cannon: stone pad, cobalt-and-brass geared turret, lime tennis ball hopper & dynamic aim barrel!
          batch.addCylinder(cx, cy, 0, 0.45, 0.41, 0.10, 14, '#b8b0a0', '#efe7d8', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.10, 0.30, 0.26, 0.32, 12, '#2c67a8', '#4888cf', 0, alpha);
          batch.addTorus(cx, cy, 0.42, 0.26, 0.042, 14, 6, '#f4c038', { alpha });
          // Oversized translucent hopper filled with neon-lime cel tennis balls
          batch.addCylinder(cx, cy, 0.42, 0.15, 0.24, 0.35, 12, '#df5b43', '#f4c038', elapsed * 0.45, alpha);
          batch.addTorus(cx, cy, 0.77, 0.23, 0.032, 12, 6, '#fff8ea', { alpha });
          for (let tb = 0; tb < 3; tb++) {
            const a = tb * 2.1 + elapsed * 0.4;
            batch.addEllipsoid(cx + Math.cos(a) * 0.09, cy + Math.sin(a) * 0.09, 0.79, 0.058, 0.058, 0.058, 4, 7, '#a3e635', { topColor: '#ecfccb', alpha });
          }
          // Chunky cartoon cannon barrel with brass muzzle ring (swivels smoothly to authoritative launch aimYaw when active!)
          const lState = (alpha > 0.9 && this._currentPark && B.BallLauncherFetch)
            ? B.BallLauncherFetch.getLauncherState(this._currentPark, s.id)
            : null;
          const [tipX, tipY] = (lState && typeof lState.aimYaw === 'number')
            ? [cx + Math.cos(lState.aimYaw) * 0.34, cy + Math.sin(lState.aimYaw) * 0.34]
            : rotLocal(0.34, 0);
          batch.addCapsule(cx, cy, 0.52, tipX, tipY, 0.74, 0.082, 0.075, 8, '#233142', { alpha });
          batch.addEllipsoid(tipX, tipY, 0.74, 0.088, 0.088, 0.088, 4, 8, '#f4c038', { topColor: '#fef08a', alpha });
          // Crisp launch muzzle puff triggered ONLY on an authoritative ball launch
          if (!s.isBroken && alpha > 0.9 && lState && lState.muzzleFlashTimer > 0) {
            const puffP = 1 - Math.max(0, Math.min(1, lState.muzzleFlashTimer / 0.34));
            const rPuff = 0.11 + puffP * 0.26;
            trans.addEllipsoid(tipX, tipY, 0.76, rPuff, rPuff, 0.11, 4, 7, '#ffffff', { alpha: (1 - puffP) * 0.72 });
          }
          break;
        }
        case 'SPLASH_PAD': {
          // Storybook Mosaic Splash Plaza with cobalt/cream scalloped stone curbing, bright turquoise pool, sculpted Fire Hydrant fountain & spraying arches!
          const rim = tier >= 4 ? '#f5efe2' : '#d8d2c5';
          const rad = Math.min(w, h) * 0.49;
          batch.addCylinder(cx, cy, 0, rad, rad * 0.98, 0.14, 22, rim, '#fffaf0', 0, alpha, MAT.STONE);
          batch.addTorus(cx, cy, 0.14, rad * 0.94, 0.068, 24, 8, '#2c67a8', { alpha });
          batch.addTorus(cx, cy, 0.17, rad * 0.88, 0.032, 22, 6, '#f4c038', { alpha });
          batch.addCylinder(cx, cy, 0.13, rad * 0.86, rad * 0.86, 0.05, 22, '#0ea5e9', '#5eead4', elapsed * 0.25, alpha, MAT.WATER);
          // Iconic Storybook Red-and-Gold Dog-Park Fire Hydrant Fountain Centerpiece!
          batch.addCylinder(cx, cy, 0.17, 0.22, 0.19, 0.10, 12, '#e2e8f0', '#fffaf0', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.26, 0.16, 0.14, 0.50, 12, '#df5b43', '#f2785e', 0, alpha);
          batch.addTorus(cx, cy, 0.76, 0.17, 0.042, 14, 6, '#f4c038', { alpha });
          batch.addEllipsoid(cx, cy, 0.80, 0.16, 0.16, 0.11, 5, 12, '#df5b43', { topColor: '#f88c74', alpha });
          batch.addEllipsoid(cx, cy, 0.92, 0.062, 0.062, 0.048, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });
          // Side hydrant nozzles
          for (const side of [-0.17, 0.17]) {
            const [nx, ny] = rotLocal(side, 0);
            batch.addEllipsoid(nx, ny, 0.58, 0.06, 0.055, 0.055, 4, 7, '#f4c038', { topColor: '#fef08a', alpha });
          }
          if (!s.isBroken) {
            const topJet = 0.34 + Math.abs(Math.sin(elapsed * 5.2)) * 0.22;
            trans.addCylinder(cx, cy, 0.94, 0.038, 0.14, topJet, 8, '#7dd3fc', '#ffffff', 0, 0.76 * alpha);
            // Animated splash foam ring
            const ringR = 0.28 + ((elapsed * 0.65) % 1) * (rad * 0.50);
            trans.addTorus(cx, cy, 0.185, ringR, 0.025, 16, 5, '#e0f7ff', { alpha: (1 - ((elapsed * 0.65) % 1)) * 0.62 * alpha });
            for (let j = 0; j < 4; j++) {
              const a = (j / 4) * Math.PI * 2 + Math.PI * 0.25;
              const nx = cx + Math.cos(a) * (rad * 0.62);
              const ny = cy + Math.sin(a) * (rad * 0.62);
              const jetH = 0.44 + Math.abs(Math.sin(elapsed * 5 + j * 1.4)) * 0.28;
              batch.addEllipsoid(nx, ny, 0.18, 0.065, 0.065, 0.035, 4, 7, '#f4c038', { alpha });
              trans.addCylinder(nx, ny, 0.19, 0.032, 0.088, jetH, 7, '#7dd3fc', '#ffffff', 0, 0.74 * alpha);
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
          // Storybook Cel-Shaded Playground S-Wave Slide (3x2 / 2x3, all 4 rotations) with colorful flag posts, paw-crest hood & sitting dogs!
          const rotSwap = rot % 2 === 1;
          const L = Math.max(w, h);
          const S = Math.min(w, h);
          const pt = (u, v) => rotLocal(u - L * 0.5, v - S * 0.5);
          const platH = 1.40 + (tier - 1) * 0.06;
          const chuteCols = ['#e6533e', '#f0526c', '#f58426', '#22a7e5', '#b94be0'];
          const railCols = ['#2c67a8', '#2292d6', '#1f5494', '#f4c038', '#38bdf8'];
          const chuteCol = chuteCols[(tier - 1) % chuteCols.length];
          const railCol = railCols[(tier - 1) % railCols.length];
          const steelDark = '#2b394a';
          const steelTop = '#445870';

          // 1. Warm cedar-framed woodchip safety bed
          batch.addBox(cx, cy, 0, w - 0.06, h - 0.06, 0.085, '#6b472b', { topColor: '#875b38', mat: MAT.DIRT, alpha });
          const [cN0, cN1] = [pt(L * 0.5, 0.06), pt(L * 0.5, S - 0.06)];
          const [cW0, cE0] = [pt(0.06, S * 0.5), pt(L - 0.06, S * 0.5)];
          batch.addBox(cN0[0], cN0[1], 0, rotSwap ? 0.09 : L - 0.04, rotSwap ? L - 0.04 : 0.09, 0.12, '#a6622d', { topColor: '#d48a46', mat: MAT.WOOD, alpha });
          batch.addBox(cN1[0], cN1[1], 0, rotSwap ? 0.09 : L - 0.04, rotSwap ? L - 0.04 : 0.09, 0.12, '#a6622d', { topColor: '#d48a46', mat: MAT.WOOD, alpha });
          batch.addBox(cW0[0], cW0[1], 0, rotSwap ? S - 0.04 : 0.09, rotSwap ? 0.09 : S - 0.04, 0.12, '#a6622d', { topColor: '#d48a46', mat: MAT.WOOD, alpha });
          batch.addBox(cE0[0], cE0[1], 0, rotSwap ? S - 0.04 : 0.09, rotSwap ? 0.09 : S - 0.04, 0.12, '#a6622d', { topColor: '#d48a46', mat: MAT.WOOD, alpha });

          // 2. Non-slip steel staircase (8 treads + sloped stringers)
          const stairV0 = 0.28, stairV1 = 0.84, stairVc = 0.56;
          const stairU0 = 0.20, stairU1 = 1.08;
          for (let st = 0; st < 8; st++) {
            const frac = (st + 0.5) / 8;
            const su = stairU0 + frac * (stairU1 - stairU0);
            const sz = 0.10 + frac * (platH - 0.16);
            const [tx, ty] = pt(su, stairVc);
            batch.addBox(tx, ty, sz, rotSwap ? 0.54 : 0.135, rotSwap ? 0.135 : 0.54, 0.045, steelDark, { topColor: steelTop, alpha });
          }
          for (const sv of [stairV0, stairV1]) {
            const [s0x, s0y] = pt(stairU0 - 0.03, sv);
            const [s1x, s1y] = pt(stairU1 + 0.02, sv);
            batch.addCapsule(s0x, s0y, 0.10, s1x, s1y, platH - 0.04, 0.044, 0.044, 6, steelDark, { alpha });
          }

          // 3. Elevated platform deck
          const [plX, plY] = pt(1.31, stairVc);
          batch.addBox(plX, plY, platH - 0.085, rotSwap ? 0.64 : 0.56, rotSwap ? 0.56 : 0.64, 0.09, steelDark, { topColor: steelTop, alpha });

          // 4. Tall blueprint-cobalt support posts with golden cap finials + playful canopy flags
          const postCoords = [[1.08, stairV0], [1.52, stairV0], [1.08, stairV1], [1.52, stairV1]];
          for (let pi = 0; pi < postCoords.length; pi++) {
            const [pu, pv] = postCoords[pi];
            const [px, py] = pt(pu, pv);
            const postTop = 0.07 + platH + 0.54;
            batch.addCylinder(px, py, 0.07, 0.048, 0.046, platH + 0.54, 8, railCol, '#60a5fa', 0, alpha);
            batch.addEllipsoid(px, py, postTop + 0.03, 0.062, 0.062, 0.055, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });
            if (pi < 2) {
              batch.addCone(px, py, postTop + 0.06, 0.085, 0.22, 4, pi === 0 ? '#f4c038' : chuteCol, '#fff8ea', rotYaw, alpha);
            }
          }

          // 5. Tubular stair & deck handrails
          for (const sv of [stairV0, stairV1]) {
            const [b0x, b0y] = pt(stairU0, sv);
            const [b1x, b1y] = pt(stairU1, sv);
            const [p2x, p2y] = pt(1.52, sv);
            batch.addCapsule(b0x, b0y, 0.08, b0x, b0y, 0.68, 0.028, 0.028, 7, railCol, { alpha });
            batch.addCapsule(b0x, b0y, 0.22, b1x, b1y, platH + 0.04, 0.026, 0.026, 7, railCol, { alpha });
            batch.addCapsule(b0x, b0y, 0.68, b1x, b1y, platH + 0.54, 0.030, 0.030, 7, railCol, { alpha });
            for (let pk = 1; pk <= 6; pk++) {
              const f = pk / 7;
              const [pkX, pkY] = pt(stairU0 + f * (stairU1 - stairU0), sv);
              const zLo = 0.22 + f * (platH - 0.18);
              batch.addCapsule(pkX, pkY, zLo, pkX, pkY, zLo + 0.46, 0.018, 0.018, 6, railCol, { alpha });
            }
            batch.addCapsule(b1x, b1y, platH + 0.04, p2x, p2y, platH + 0.04, 0.024, 0.024, 6, railCol, { alpha });
            batch.addCapsule(b1x, b1y, platH + 0.54, p2x, p2y, platH + 0.54, 0.030, 0.030, 7, railCol, { alpha });
            for (let pk = 1; pk <= 3; pk++) {
              const [pkX, pkY] = pt(1.08 + pk * 0.11, sv);
              batch.addCapsule(pkX, pkY, platH + 0.04, pkX, pkY, platH + 0.54, 0.018, 0.018, 6, railCol, { alpha });
            }
          }

          // 6. Molded fiberglass arched entry hood + golden paw crest
          const hoodU = 1.54;
          for (const sv of [stairV0 + 0.04, stairV1 - 0.04]) {
            const [hx, hy] = pt(hoodU, sv);
            batch.addCapsule(hx, hy, platH - 0.02, hx, hy, platH + 0.56, 0.075, 0.070, 8, chuteCol, { alpha });
          }
          batch.addSweptTube((f) => {
            const a = f * Math.PI;
            const [ax, ay] = pt(hoodU + 0.02, stairVc - Math.cos(a) * 0.24);
            return [ax, ay, platH + 0.48 + Math.sin(a) * 0.23];
          }, 12, 0.092, 8, chuteCol, { alpha });
          const [hcX, hcY] = pt(hoodU + 0.05, stairVc);
          batch.addEllipsoid(hcX, hcY, platH + 0.74, 0.075, 0.095, 0.085, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });

          // 7. Continuous Swept 3D S-Wave Molded Fiberglass U-Trough Chute!
          const slidePt = (f) => {
            const u = 1.55 + f * 0.96 + Math.sin(f * Math.PI * 1.85) * 0.27;
            const v = stairVc + Math.pow(f, 1.15) * 0.94 - Math.sin(f * Math.PI * 2.0) * 0.25;
            const z = 0.40 + (platH - 0.40) * Math.pow(1 - f, 1.28) + Math.sin(f * Math.PI) * 0.07;
            const [wx, wy] = pt(u, v);
            return [wx, wy, z];
          };
          batch.addSculptedSlideChute(slidePt, 24, 0.235, 0.235, chuteCol, alpha);

          // 8. Mid-chute strut + rounded exit pedestal & soft landing cushion mat
          const [midX, midY, midZ] = slidePt(0.46);
          batch.addCapsule(midX, midY, 0.08, midX, midY, midZ - 0.06, 0.044, 0.038, 7, steelDark, { alpha });
          const [pedX, pedY, pedZ] = slidePt(0.94);
          if (alpha > 0.9) {
            trans.addCastShadow(pedX + 0.06, pedY + 0.06, 0.36, 0.32, 0.26, 0.095);
          }
          batch.addCylinder(pedX, pedY, 0.08, 0.25, 0.22, Math.max(0.24, pedZ - 0.08), 14, chuteCol, chuteCol, 0, alpha);
          batch.addTorus(pedX, pedY, 0.11, 0.27, 0.036, 14, 6, '#f4c038', { alpha });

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
          // Grand Storybook Bark Carousel: tiered stone/cedar deck, fluted gold center organ, scalloped circus canopy, festoon bulbs & bone carriages
          const deckH = 0.32;
          const canopyBottom = 2.02;
          const canopyTop = 2.88 + tier * 0.08;
          const rad = Math.min(w, h) * 0.49;
          const orbitR = Math.min(w, h) * 0.34;
          const spin = s.isBroken ? 0 : elapsed * 1.15 + s.x;

          batch.addCylinder(cx, cy, 0, rad + 0.05, rad + 0.03, 0.10, 22, '#cfc6b8', '#f5efe2', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.09, rad, rad * 0.98, deckH - 0.09, 22, '#b96b32', '#f7dfb8', spin * 0.4, alpha, MAT.WOOD);
          batch.addTorus(cx, cy, deckH, rad * 0.97, 0.042, 24, 6, '#f4c038', { alpha });
          batch.addCylinder(cx, cy, deckH, rad * 0.74, rad * 0.74, 0.035, 20, '#df5b43', '#f47b60', spin * 0.4, alpha);
          // Ornate brass-and-cobalt center band organ column
          batch.addCylinder(cx, cy, deckH, 0.30, 0.24, canopyBottom - deckH, 14, '#2c67a8', '#f4c038', spin, alpha);
          batch.addTorus(cx, cy, deckH + 0.16, 0.30, 0.048, 16, 6, '#f4c038', { alpha });
          batch.addTorus(cx, cy, deckH + 0.88, 0.27, 0.040, 16, 6, '#fef08a', { alpha });
          batch.addTorus(cx, cy, canopyBottom - 0.14, 0.26, 0.044, 16, 6, '#f4c038', { alpha });

          const seatCols = ['#e6533e', '#2cb5e8', '#34a866', '#a855f7', '#f58426', '#ec4899'];
          for (let i = 0; i < 6; i++) {
            const ang = spin + (i * Math.PI * 2) / 6;
            const sx = cx + Math.cos(ang) * orbitR;
            const sy = cy + Math.sin(ang) * orbitR;
            const bob = s.isBroken ? 0 : 0.16 * Math.sin(elapsed * 3.6 + i * 1.1);
            const seatZ = deckH + 0.38 + bob;
            const faceYaw = ang + Math.PI * 0.5;
            batch.addCylinder(sx, sy, deckH, 0.036, 0.036, canopyBottom - deckH, 8, '#f4c038', '#fef08a', 0, alpha);
            // Sculpted colorful carousel carriage with cream bolster & front paw bumper
            batch.addEllipsoid(sx, sy, seatZ + 0.04, 0.28, 0.21, 0.09, 5, 10, seatCols[i], { yaw: faceYaw, topColor: '#fffaf0', alpha });
            batch.addTorus(sx, sy, seatZ + 0.10, 0.22, 0.044, 12, 6, seatCols[i], { alpha });
            if (alpha > 0.9 && activeRiders[i]) {
              addRider(activeRiders[i], sx, sy, seatZ + 0.11, faceYaw, 1.12, true, false);
            }
          }

          // Scalloped red/cream/gold storybook tent canopy + glowing festoon bulbs + fluttering pennant
          const canopyR = Math.min(w, h) * 0.52;
          batch.addCylinder(cx, cy, canopyBottom, canopyR, canopyR, 0.17, 20, '#fffaf0', '#df5b43', spin * 0.25, alpha, MAT.AWNING_RED);
          batch.addTorus(cx, cy, canopyBottom, canopyR, 0.052, 24, 6, '#f4c038', { alpha });
          batch.addTorus(cx, cy, canopyBottom + 0.17, canopyR * 0.99, 0.036, 22, 6, '#2c67a8', { alpha });
          batch.addCone(cx, cy, canopyBottom + 0.17, canopyR, canopyTop - canopyBottom - 0.17, 20, '#df5b43', '#fff8ea', spin * 0.25, alpha, MAT.AWNING_RED);
          batch.addCylinder(cx, cy, canopyTop, 0.06, 0.022, 0.44, 8, '#f4c038', '#fef08a', 0, alpha);
          batch.addEllipsoid(cx, cy, canopyTop + 0.46, 0.082, 0.082, 0.082, 5, 8, '#fef08a', { topColor: '#ffffff', alpha });
          batch.addCone(cx + Math.cos(spin * 0.5) * 0.08, cy + Math.sin(spin * 0.5) * 0.08, canopyTop + 0.30, 0.075, 0.22, 4, '#2c67a8', '#60a5fa', spin * 0.5, alpha);
          for (let i = 0; i < 12; i++) {
            const ba = spin * 0.25 + (i / 12) * Math.PI * 2;
            const bx = cx + Math.cos(ba) * (canopyR + 0.035);
            const by = cy + Math.sin(ba) * (canopyR + 0.035);
            const pulse = 0.78 + 0.22 * Math.sin(elapsed * 4 + i * 0.8);
            batch.addEllipsoid(bx, by, canopyBottom - 0.04, 0.052, 0.052, 0.052, 4, 7, pulse > 0.88 ? '#ffffff' : '#fef08a', { alpha });
          }
          break;
        }
        case 'SPLASH_FLUME': {
          // Storybook Alpine Timber Splash Flume (3x2, 4-way rotated): limestone lagoon, rotating waterwheel mill tower, foaming turquoise U-trough & inner-tube rafts!
          const flumeH = 1.52 + tier * 0.09;
          const L = Math.max(w, h);
          const S = Math.min(w, h);
          const flumeLocal = (u, v) => rotLocal(u - L * 0.5, v - S * 0.5);
          const radX = w * 0.49, radY = h * 0.48;
          batch.addEllipsoid(cx, cy, 0.06, radX, radY, 0.19, 5, 20, '#c7bfb0', { topColor: '#f5efe2', mat: MAT.STONE, alpha });
          batch.addCylinder(cx, cy, 0.17, Math.min(w, h) * 0.45, Math.min(w, h) * 0.45, 0.06, 20, '#0ea5e9', '#5eead4', elapsed * 0.25, alpha, MAT.WATER);
          // Rustic alpine timber lift tower with stone base, shingled roof & spinning mill waterwheel
          const [twX, twY] = flumeLocal(0.56, 0.54);
          batch.addCylinder(twX, twY, 0.16, 0.46, 0.44, 0.24, 12, '#94a3b8', '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addCylinder(twX, twY, 0.36, 0.42, 0.38, flumeH - 0.36, 12, '#9a5828', '#c77c3b', 0, alpha, MAT.WOOD);
          batch.addTorus(twX, twY, flumeH, 0.41, 0.036, 12, 6, '#f4c038', { alpha });
          for (let p = 0; p < 4; p++) {
            const a = (p / 4) * Math.PI * 2 + Math.PI * 0.25 + rotYaw;
            batch.addCylinder(twX + Math.cos(a) * 0.33, twY + Math.sin(a) * 0.33, flumeH, 0.040, 0.035, 0.46, 7, '#6b3b18', '#9a5828', 0, alpha, MAT.WOOD);
          }
          batch.addCone(twX, twY, flumeH + 0.44, 0.59, 0.48, 12, '#2c67a8', '#5ad2f4', 0, alpha, MAT.ROOF);
          batch.addEllipsoid(twX, twY, flumeH + 0.94, 0.065, 0.065, 0.065, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });
          // Decorative spinning mill waterwheel attached to tower side
          const [wwX, wwY] = flumeLocal(0.56, 0.08);
          batch.addTorus(wwX, wwY, 0.72, 0.24, 0.038, 12, 6, '#8c4b22', { mat: MAT.WOOD, alpha });
          const wheelSpin = s.isBroken ? 0 : elapsed * 2.4;
          for (let sp = 0; sp < 4; sp++) {
            const wa = wheelSpin + (sp / 4) * Math.PI * 2;
            const [p0x, p0y] = flumeLocal(0.56 + Math.cos(wa) * 0.22, 0.08);
            const [p1x, p1y] = flumeLocal(0.56 - Math.cos(wa) * 0.22, 0.08);
            batch.addCapsule(p0x, p0y, 0.72 + Math.sin(wa) * 0.22, p1x, p1y, 0.72 - Math.sin(wa) * 0.22, 0.022, 0.022, 5, '#c77c3b', { mat: MAT.WOOD, alpha });
          }

          const flumePt = (f) => {
            const [wx, wy] = flumeLocal(
              0.62 + f * (L - 1.18) + Math.sin(f * Math.PI) * 0.38,
              0.52 + f * (S - 1.00) - Math.sin(f * Math.PI) * 0.24
            );
            return [wx, wy, flumeH * (1 - f * f) + 0.26];
          };
          // Continuous sculpted U-trough cedar flume with sparkling cel turquoise rapids!
          batch.addSculptedSlideChute(flumePt, 20, 0.265, 0.225, '#9a5828', alpha, MAT.WOOD, '#38bdf8', MAT.WATER);
          // Sturdy cedar A-frame trestle supports
          for (const tf of [0.28, 0.52, 0.76]) {
            const [mx, my, mz] = flumePt(tf);
            batch.addCapsule(mx - 0.16, my - 0.12, 0.16, mx - 0.06, my, mz - 0.06, 0.040, 0.034, 6, '#703d1a', { mat: MAT.WOOD, alpha });
            batch.addCapsule(mx + 0.16, my + 0.12, 0.16, mx + 0.06, my, mz - 0.06, 0.040, 0.034, 6, '#703d1a', { mat: MAT.WOOD, alpha });
          }

          if (!s.isBroken && alpha > 0.9) {
            // Splashdown foam burst at the bottom of the flume
            const [spX, spY] = flumePt(0.98);
            const spPulse = (elapsed * 1.4) % 1;
            trans.addTorus(spX, spY, 0.24, 0.18 + spPulse * 0.24, 0.032, 14, 6, '#ffffff', { alpha: (1 - spPulse) * 0.72 * alpha });
            if (activeRiders.length > 0) {
              activeRiders.slice(0, 3).forEach((rider, idx) => {
                const f = (elapsed * 0.48 + idx / Math.min(3, activeRiders.length) + s.y * 0.19) % 1;
                const [rx, ry, rz] = flumePt(f);
                const [nx, ny] = flumePt(Math.min(1, f + 0.05));
                const tubeCol = idx % 2 === 0 ? '#f4c038' : '#df5b43';
                batch.addTorus(rx, ry, rz + 0.09, 0.23, 0.088, 14, 8, tubeCol, { topColor: '#fef3a0', alpha });
                batch.addCylinder(rx, ry, rz + 0.02, 0.16, 0.16, 0.04, 10, '#ca8a04', '#facc15', 0, alpha);
                addRider(rider, rx, ry, rz + 0.06, Math.atan2(ny - ry, nx - rx), 1.10, true, false);
              });
            } else {
              const [endX, endY] = flumePt(1);
              const bob = Math.sin(elapsed * 2.5) * 0.04;
              batch.addTorus(endX, endY, 0.27 + bob, 0.22, 0.084, 14, 8, '#f4c038', { topColor: '#fef3a0', alpha });
            }
          }
          break;
        }
        case 'PAW_COASTER': {
          // Iconic 4x3 Storybook Grand Paw-Coaster: dressed-stone plaza, brick boarding depot with gold crest, bold swept twin rails, flags & dog-nose coaster train!
          const rx = w * 0.40, ry = h * 0.37;
          batch.addBox(cx, cy, 0, w - 0.08, h - 0.08, 0.12, '#64748b', { topColor: '#94a3b8', mat: MAT.STONE, alpha });
          batch.addBox(cx, cy, 0.11, w - 0.24, h - 0.24, 0.025, '#e8dfcf', { topColor: '#f7f1e3', mat: MAT.MARBLE, alpha });
          // Charming brick & cedar boarding station with scalloped red awning + golden bone finial
          const [stX, stY] = rotLocal(0.62 - Math.max(w, h) * 0.5, 0.54 - Math.min(w, h) * 0.5);
          batch.addCylinder(stX, stY, 0.12, 0.52, 0.50, 0.12, 12, '#cbd5e1', '#f8fafc', 0, alpha, MAT.STONE);
          batch.addCylinder(stX, stY, 0.22, 0.48, 0.46, 0.58, 12, '#d45f42', '#f7dfb8', 0, alpha, MAT.BRICK);
          batch.addTorus(stX, stY, 0.80, 0.52, 0.036, 14, 6, '#f4c038', { alpha });
          batch.addCone(stX, stY, 0.80, 0.62, 0.42, 14, '#df5b43', '#fff8ea', 0, alpha, MAT.AWNING_RED);
          batch.addEllipsoid(stX, stY, 1.24, 0.085, 0.085, 0.085, 4, 8, '#f4c038', { topColor: '#fef9c3', alpha });

          const trackPt = (ang) => [
            cx + Math.cos(ang) * rx,
            cy + Math.sin(ang) * ry,
            0.58 + 0.72 * ((Math.sin(ang * 2) + 1) * 0.5) + tier * 0.07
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

          const railCols = ['#e6533e', '#f58426', '#22a7e5', '#a855f7', '#f4c038'];
          const railCol = railCols[(tier - 1) % railCols.length];
          // Twin bold cel-shaded tubular steel rails + cream-white backbone spine
          batch.addSweptTube((f) => offsetTrackPt(f, -0.115), 40, 0.036, 7, railCol, { closed: true, alpha });
          batch.addSweptTube((f) => offsetTrackPt(f,  0.115), 40, 0.036, 7, railCol, { closed: true, alpha });
          batch.addSweptTube((f) => {
            const p = trackPt(f * Math.PI * 2);
            return [p[0], p[1], p[2] - 0.095];
          }, 40, 0.048, 7, '#fff8ea', { closed: true, alpha });

          // Cobalt support columns with gold base collars & festive summit pennants
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * Math.PI * 2;
            const [ax, ay, az] = trackPt(a);
            const [lx, ly, lz] = offsetTrackPt(i / 24, -0.115);
            const [rx2, ry2, rz2] = offsetTrackPt(i / 24, 0.115);
            batch.addCapsule(lx, ly, lz - 0.02, rx2, ry2, rz2 - 0.02, 0.022, 0.022, 5, '#e2e8f0', { alpha });
            if (i % 2 === 0) {
              batch.addCylinder(ax, ay, 0.12, 0.056, 0.045, Math.max(0.1, az - 0.21), 8, '#2c67a8', '#60a5fa', 0, alpha);
              batch.addTorus(ax, ay, 0.15, 0.072, 0.026, 8, 5, '#f4c038', { alpha });
            }
            if (i === 3 || i === 15) {
              batch.addCylinder(ax, ay, az + 0.02, 0.018, 0.015, 0.42, 5, '#fff8ea', '#f4c038', 0, alpha);
              batch.addCone(ax, ay, az + 0.34, 0.085, 0.18, 4, '#f4c038', '#fef9c3', a, alpha);
            }
          }

          if (!s.isBroken && alpha > 0.9) {
            const baseAng = (elapsed * 1.85 + s.x) % (Math.PI * 2);
            const carCols = ['#f4c038', '#e6533e', '#2cb5e8'];
            const trains = activeRiders.length > 3 ? 2 : 1;
            for (let t = 0; t < trains; t++) {
              const tAng = baseAng + t * Math.PI;
              for (let cIdx = 0; cIdx < 3; cIdx++) {
                const ang = tAng - cIdx * 0.28;
                const [tx, ty, tz] = trackPt(ang);
                const [nx, ny] = trackPt(ang + 0.12);
                const yaw = Math.atan2(ny - ty, nx - tx);
                // Sculpted storybook coaster car (lead car sports playful puppy nose & ears!)
                batch.addEllipsoid(tx, ty, tz + 0.10, cIdx === 0 ? 0.32 : 0.26, 0.21, 0.115, 5, 10, carCols[cIdx], { yaw, topColor: '#fffaf0', alpha });
                batch.addTorus(tx, ty, tz + 0.155, 0.19, 0.038, 12, 6, '#233142', { alpha });
                if (cIdx === 0) {
                  const noseX = tx + Math.cos(yaw) * 0.30;
                  const noseY = ty + Math.sin(yaw) * 0.30;
                  batch.addEllipsoid(noseX, noseY, tz + 0.13, 0.055, 0.055, 0.045, 4, 7, '#2b170b', { alpha });
                }
                const rider = activeRiders[t * 3 + cIdx];
                if (rider) addRider(rider, tx, ty, tz + 0.13, yaw, 1.08, true, false);
              }
            }
          }
          break;
        }
        default: {
          batch.addCylinder(cx, cy, 0, Math.min(w, h) * 0.46, Math.min(w, h) * 0.44, 0.14, 14, '#94a3b8', '#e2e8f0', 0, alpha, MAT.STONE);
          batch.addCylinder(cx, cy, 0.14, Math.min(w, h) * 0.39, Math.min(w, h) * 0.39, 0.76, 12, prim, '#fffaf0', 0, alpha, MAT.WOOD);
          batch.addCone(cx, cy, 0.90, Math.min(w, h) * 0.58, 0.46, 12, tAcc, '#fffaf0', 0, alpha, MAT.ROOF);
          break;
        }
      }

      if (waitLayout) {
        this.addWaitingArea3D(batch, trans, s, def, waitLayout, elapsed, alpha);
      }
    }

    /**
     * Renders the cel-shaded built-in waiting deck, entrance/exit markers, scale-matched queue
     * stanchions, and Tier 2/3 shade/seating/planter upgrades strictly inside layout.waitBox.
     */
    addWaitingArea3D(batch, trans, s, def, layout, elapsed, alpha = 1) {
      const wb = layout.waitBox;
      const wcx = wb.x + wb.w * 0.5;
      const wcy = wb.y + wb.h * 0.5;
      const wt = Math.max(1, Math.min(3, Math.trunc(Number(s.waitingTier) || 1)));
      const style = layout.style || 'compact';
      const [outX, outY] = layout.outDir;
      const alongX = -outY;
      const alongY = outX;
      const tileCount = layout.waitTiles.length;
      const isBoardwalk = style === 'deck' || style === 'boardwalk';
      const isPlaza = style === 'plaza' || style === 'promenade' || style === 'station';

      // Palette tailored to ride theme & upgraded tier, clearly distinct from ride equipment & grass
      const deckBase = isBoardwalk
        ? (wt >= 3 ? '#c6894a' : '#b2773e')
        : isPlaza
          ? (wt >= 3 ? '#f3ead8' : '#dfd5c3')
          : (wt >= 3 ? '#e8dec9' : '#d2c7b2');
      const deckTop = isBoardwalk
        ? (wt >= 3 ? '#e7b97c' : '#d5a162')
        : isPlaza
          ? (wt >= 3 ? '#fffbf0' : '#f1e8d6')
          : (wt >= 3 ? '#f7f1e3' : '#e6dcc8');
      const trimCol = wt >= 3 ? '#d4a024' : wt === 2 ? '#2c67a8' : (def.swatch || '#4ade80');
      const deckMat = isBoardwalk ? MAT.WOOD : MAT.STONE;

      // 1. Low walkable waiting pad + crisp contrasting border trim strip
      const padW = Math.max(0.78, wb.w - 0.08);
      const padH = Math.max(0.78, wb.h - 0.08);
      batch.addBox(wcx, wcy, 0, padW, padH, 0.055, deckBase, { topColor: deckTop, mat: deckMat, alpha });

      // Subtle equipment-facing curb separating waiting deck from the attraction
      const innerX = wcx - outX * 0.41;
      const innerY = wcy - outY * 0.41;
      const curbW = Math.abs(outX) > 0.5 ? 0.065 : Math.max(0.68, wb.w - 0.16);
      const curbH = Math.abs(outY) > 0.5 ? 0.065 : Math.max(0.68, wb.h - 0.16);
      batch.addBox(innerX, innerY, 0.055, curbW, curbH, 0.045, trimCol, { topColor: '#fff7e6', alpha });

      // Per-tile paver seams / boardwalk accent inlays so guests read clear queue spacing
      for (let i = 0; i < tileCount; i++) {
        const t = layout.waitTiles[i];
        const tcx = t.x + 0.5;
        const tcy = t.y + 0.5;
        batch.addBox(tcx, tcy, 0.056, 0.68, 0.68, 0.012, deckTop, { topColor: wt >= 3 ? '#ffffff' : deckTop, mat: deckMat, alpha });
      }

      // 2. Identifiable Entrance (IN - emerald/gold) & Exit (OUT - coral/gold) markers
      const entryT = layout.entryTile;
      const exitT = layout.exitTile;
      let inX, inY, outMarkX, outMarkY;
      if (tileCount === 1) {
        inX = entryT.x + 0.5 + outX * 0.36 - alongX * 0.28;
        inY = entryT.y + 0.5 + outY * 0.36 - alongY * 0.28;
        outMarkX = exitT.x + 0.5 + outX * 0.36 + alongX * 0.28;
        outMarkY = exitT.y + 0.5 + outY * 0.36 + alongY * 0.28;
      } else {
        const dirEx = Math.sign(exitT.x - entryT.x);
        const dirEy = Math.sign(exitT.y - entryT.y);
        inX = entryT.x + 0.5 + outX * 0.37 - dirEx * 0.30;
        inY = entryT.y + 0.5 + outY * 0.37 - dirEy * 0.30;
        outMarkX = exitT.x + 0.5 + outX * 0.37 + dirEx * 0.30;
        outMarkY = exitT.y + 0.5 + outY * 0.37 + dirEy * 0.30;
      }

      const postCol = wt >= 3 ? '#c8911a' : '#2e3f52';
      const postTop = wt >= 3 ? '#fef08a' : '#64748b';
      const entryPostH = isPlaza ? 0.68 : 0.52;
      const exitPostH = isPlaza ? 0.56 : 0.44;

      // Entry bollard + bright emerald IN beacon cap
      batch.addCylinder(inX, inY, 0.055, 0.068, 0.056, 0.07, 8, '#94a3b8', '#e2e8f0', 0, alpha, MAT.STONE);
      batch.addCylinder(inX, inY, 0.12, 0.044, 0.038, entryPostH, 8, postCol, postTop, 0, alpha);
      batch.addEllipsoid(inX, inY, 0.12 + entryPostH + 0.04, 0.088, 0.088, 0.078, 5, 8, '#16a34a', { topColor: '#86efac', alpha });

      // Exit bollard + warm coral/amber OUT beacon cap
      batch.addCylinder(outMarkX, outMarkY, 0.055, 0.062, 0.052, 0.07, 8, '#94a3b8', '#e2e8f0', 0, alpha, MAT.STONE);
      batch.addCylinder(outMarkX, outMarkY, 0.12, 0.040, 0.036, exitPostH, 8, postCol, postTop, 0, alpha);
      batch.addEllipsoid(outMarkX, outMarkY, 0.12 + exitPostH + 0.035, 0.080, 0.080, 0.070, 5, 8, '#e85d56', { topColor: '#fde68a', alpha });

      // 3. Scale-matched queue markers / stanchions along the outer edge (never blocking walk lane!)
      if (tileCount >= 2) {
        const ropeCol = isPlaza ? '#d9483b' : isBoardwalk ? '#0284c7' : '#f4b942';
        for (let i = 0; i < tileCount - 1; i++) {
          const tA = layout.waitTiles[i];
          const tB = layout.waitTiles[i + 1];
          const mx = (tA.x + tB.x) * 0.5 + 0.5 + outX * 0.37;
          const my = (tA.y + tB.y) * 0.5 + 0.5 + outY * 0.37;
          batch.addCylinder(mx, my, 0.055, 0.034, 0.028, 0.36, 7, postCol, postTop, 0, alpha);
          batch.addEllipsoid(mx, my, 0.43, 0.046, 0.046, 0.046, 4, 6, '#f4c038', { topColor: '#fef9c3', alpha });
          // Queue stanchion rope segment connecting entry/mid posts while leaving the exit tile opening clear
          if (i === 0) {
            batch.addCapsule(inX, inY, 0.36, mx, my, 0.34, 0.022, 0.022, 5, ropeCol, { alpha });
          } else {
            const prevT = layout.waitTiles[i - 1];
            const pmx = (prevT.x + tA.x) * 0.5 + 0.5 + outX * 0.37;
            const pmy = (prevT.y + tA.y) * 0.5 + 0.5 + outY * 0.37;
            batch.addCapsule(pmx, pmy, 0.34, mx, my, 0.34, 0.022, 0.022, 5, ropeCol, { alpha });
          }
        }
      }

      // 4. Tier 2 Upgrade Visuals: compact viewing bench, wood planters & striped shade umbrella
      if (wt >= 2) {
        const midT = layout.viewTile || layout.waitTiles[Math.floor(tileCount / 2)];
        const bx = midT.x + 0.5 + outX * 0.28;
        const by = midT.y + 0.5 + outY * 0.28;
        const seatSpan = tileCount >= 2 ? 0.58 : 0.42;
        const bW = Math.abs(outX) > 0.5 ? 0.18 : seatSpan;
        const bH = Math.abs(outY) > 0.5 ? 0.18 : seatSpan;
        // Built-in viewing bench along outer waiting edge
        batch.addBox(bx, by, 0.06, bW, bH, 0.16, '#8d5324', { topColor: '#c97c38', mat: MAT.WOOD, alpha });
        batch.addBox(bx + outX * 0.06, by + outY * 0.06, 0.22, Math.abs(outX) > 0.5 ? 0.06 : seatSpan, Math.abs(outY) > 0.5 ? 0.06 : seatSpan, 0.18, '#6e3d18', { topColor: '#a6622b', mat: MAT.WOOD, alpha });

        // Striped shade umbrella centered over viewing spot (T2 only; T3 upgrades to full pergola!)
        if (wt === 2) {
          const ux = midT.x + 0.5 + outX * 0.14;
          const uy = midT.y + 0.5 + outY * 0.14;
          batch.addCylinder(ux, uy, 0.06, 0.032, 0.026, 1.06, 7, '#334155', '#64748b', 0, alpha);
          batch.addCone(ux, uy, 1.06, 0.35, 0.20, 10, trimCol, '#fff7e6', 0.25, alpha, MAT.AWNING_RED);
          batch.addEllipsoid(ux, uy, 1.27, 0.044, 0.044, 0.044, 4, 6, '#f4c038', { topColor: '#fef9c3', alpha });
        }

        // Decorative cedar corner planter near entry post
        const px = entryT.x + 0.5 - outX * 0.26;
        const py = entryT.y + 0.5 - outY * 0.26;
        batch.addBox(px, py, 0.06, 0.22, 0.22, 0.18, '#8d5324', { topColor: '#b56c32', mat: MAT.WOOD, alpha });
        batch.addEllipsoid(px, py, 0.29, 0.14, 0.14, 0.11, 4, 7, '#2f8f4e', { topColor: '#6ad176', alpha });
      }

      // 5. Tier 3 Upgrade Visuals: overhead shade pergola, warm glowing lanterns & floral planters
      if (wt >= 3) {
        const canopyH = 1.26;
        const cW = Math.max(0.72, wb.w - 0.16);
        const cH = Math.max(0.72, wb.h - 0.16);
        const halfX = cW * 0.5 - 0.06;
        const halfY = cH * 0.5 - 0.06;
        const corners = [
          [wcx - halfX, wcy - halfY],
          [wcx + halfX, wcy - halfY],
          [wcx + halfX, wcy + halfY],
          [wcx - halfX, wcy + halfY]
        ];
        for (const [cxp, cyp] of corners) {
          batch.addCylinder(cxp, cyp, 0.06, 0.042, 0.036, canopyH, 7, '#7c431d', '#b86b32', 0, alpha, MAT.WOOD);
          batch.addTorus(cxp, cyp, canopyH - 0.04, 0.048, 0.016, 8, 5, '#f4c038', { alpha });
        }
        // Pergola roof frame + warm striped fabric shade awning
        batch.addBox(wcx, wcy, canopyH, cW, cH, 0.075, '#8d5324', { topColor: '#d98f46', mat: MAT.WOOD, alpha });
        batch.addBox(wcx, wcy, canopyH + 0.075, cW * 0.88, cH * 0.88, 0.055, trimCol, { topColor: '#fffaf0', mat: MAT.AWNING_RED, alpha });

        // Warm hanging golden lanterns + gentle translucent glow
        const lanternCount = Math.min(3, tileCount);
        for (let li = 0; li < lanternCount; li++) {
          const lt = layout.waitTiles[Math.floor((li * tileCount) / lanternCount)];
          const lx = lt.x + 0.5 + outX * 0.10;
          const ly = lt.y + 0.5 + outY * 0.10;
          const bob = Math.sin(elapsed * 2.2 + li * 1.4) * 0.015;
          batch.addEllipsoid(lx, ly, canopyH - 0.11 + bob, 0.068, 0.068, 0.085, 4, 8, '#fde047', { topColor: '#ffffff', alpha });
          trans.addEllipsoid(lx, ly, canopyH - 0.11 + bob, 0.16, 0.16, 0.16, 4, 8, '#facc15', { alpha: 0.24 * alpha });
        }

        // Second flowering planter on exit side for balanced symmetry
        if (tileCount >= 2) {
          const fx = exitT.x + 0.5 - outX * 0.26;
          const fy = exitT.y + 0.5 - outY * 0.26;
          batch.addBox(fx, fy, 0.06, 0.22, 0.22, 0.18, '#8d5324', { topColor: '#b56c32', mat: MAT.WOOD, alpha });
          batch.addEllipsoid(fx, fy, 0.29, 0.14, 0.14, 0.11, 4, 7, '#2f8f4e', { topColor: '#86efac', alpha });
          batch.addEllipsoid(fx, fy, 0.38, 0.065, 0.065, 0.048, 4, 6, '#f472b6', { topColor: '#fbcfe8', alpha });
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
      const movingGateFlag = (state.tool && state.tool.kind === 'relocate' && state.tool.movingGate) ? 1 : 0;
      let structHash = park.structures.length;
      for (const s of park.structures) {
        structHash = (Math.imul(structHash, 31) + hashStr(s.id) + s.x * 17 + s.y * 31 + s.rotation * 7 + s.tier * 11 + (s.waitingTier || 1) * 19 + (s.isBroken ? 1 : 0)) | 0;
      }
      const entFp = B.ParkNav.entranceFootprint(park.entranceTile || { x: 0, y: 0, rotation: 0, width: 1 });
      return `${park.parkId}|${goldenHour ? 1 : 0}|${park.weather === 'RAINY' ? 1 : 0}|${showExpand ? 1 : 0}|${plotsKey}|p${pathHash}|f${fenceHash}|d${padKey}|e${entFp.x},${entFp.y},${entFp.rotation},${entFp.width}|g${movingGateFlag}|m${movingId}|s${structHash}`;
    }

    addEntranceGate3D(targetBatch, targetTrans, ent, alpha = 1) {
      if (!ent) return;
      const fp = B.ParkNav.entranceFootprint(ent);
      const cx = fp.centerX;
      const cy = fp.centerY;
      const [outX, outY] = fp.outward;
      const alongX = outY;
      const alongY = -outX || 0;
      const isVert = fp.rotation === 1 || fp.rotation === 3;
      const isWide = fp.width === 2;
      const aOpt = alpha < 0.99 ? { alpha } : {};

      const toWorld = (u, v) => [cx + alongX * u + outX * v, cy + alongY * u + outY * v];
      const addLocalBox = (u, v, z, su, sv, sz, color, opts) => {
        const [wx, wy] = toWorld(u, v);
        targetBatch.addBox(wx, wy, z, isVert ? sv : su, isVert ? su : sv, sz, color, opts);
      };
      const addLocalEllipsoid = (batch, u, v, z, ru, rv, rz, lat, lon, color, opts) => {
        const [wx, wy] = toWorld(u, v);
        batch.addEllipsoid(wx, wy, z, isVert ? rv : ru, isVert ? ru : rv, rz, lat, lon, color, opts);
      };

      const [shBaseX, shBaseY] = toWorld(0, 0.06);
      const shRu = isWide ? 0.80 : 0.40;
      const shRv = 0.30;
      // Compensate MeshBatch.addCastShadow's (+0.11, +0.09) world sun shift to a contained (+0.02, +0.02) net offset
      targetTrans.addCastShadow(shBaseX - 0.09, shBaseY - 0.07, isVert ? shRv : shRu, isVert ? shRu : shRv, 0.24 * alpha);

      // Cel-shaded cobblestone welcome threshold apron + brass border inlay beneath archway
      addLocalBox(0, 0.06, 0.02, isWide ? 1.96 : 0.96, isWide ? 0.82 : 0.76, 0.045, '#b8a996', { topColor: '#e5dac8', mat: MAT.COBBLE, ...aOpt });
      const [inlayX, inlayY] = toWorld(0, 0.06);
      targetBatch.addCylinder(inlayX, inlayY, 0.028, isWide ? 0.38 : 0.36, isWide ? 0.36 : 0.34, 0.056, 16, '#b5a28c', '#f5c045', 0, alpha, MAT.STONE);

      const pillarU = isWide ? 0.74 : 0.34;
      const planterU = isWide ? 0.90 : 0.41;
      const archSpanU = isWide ? 0.76 : 0.36;
      const archRise = isWide ? 0.56 : 0.44;
      const crestZ = 1.28 + archRise + 0.08;
      const pillarBaseW = isWide ? 0.32 : 0.28;
      const pillarShaftW = isWide ? 0.25 : 0.22;
      const glowR = isWide ? 0.19 : 0.15;
      const planterW = isWide ? 0.16 : 0.14;
      const bushR = isWide ? 0.10 : 0.085;
      const flowerR = isWide ? 0.042 : 0.038;

      for (const side of [-1, 1]) {
        const lu = side * pillarU;
        const [px, py] = toWorld(lu, 0.18);
        addLocalBox(lu, 0.18, 0.04, pillarBaseW, pillarBaseW, 0.18, '#dcd2c2', { topColor: '#f5efe6', mat: MAT.STONE, ...aOpt });
        addLocalBox(lu, 0.18, 0.22, pillarShaftW, pillarShaftW, 1.06, '#d45f42', { topColor: '#e67859', mat: MAT.BRICK, ...aOpt });
        addLocalBox(lu, 0.18, 1.28, pillarBaseW, pillarBaseW, 0.08, '#e8dece', { topColor: '#fffaf0', mat: MAT.STONE, ...aOpt });
        targetBatch.addEllipsoid(px, py, 1.44, 0.092, 0.092, 0.11, 6, 9, '#fef08a', { topColor: '#ffffff', ...aOpt });
        targetBatch.addCone(px, py, 1.53, 0.125, 0.095, 6, '#285e42', '#387d58', 0, alpha);
        targetTrans.addEllipsoid(px, py, 1.44, glowR, glowR, glowR, 5, 8, '#facc15', { alpha: 0.26 * alpha });

        const fu = side * planterU;
        const [fx, fy] = toWorld(fu, 0.32);
        addLocalBox(fu, 0.32, 0.04, planterW, planterW, 0.16, '#a85a32', { topColor: '#7c4122', mat: MAT.WOOD, ...aOpt });
        targetBatch.addEllipsoid(fx, fy, 0.22, bushR, bushR, 0.08, 4, 7, '#2d8c4c', { topColor: '#6ad176', ...aOpt });
        targetBatch.addEllipsoid(fx, fy, 0.28, flowerR, flowerR, 0.032, 4, 6, '#facc15', { topColor: '#fef9c3', ...aOpt });
      }

      targetBatch.addSweptTube((f) => {
        const a = f * Math.PI;
        const [wx, wy] = toWorld(-Math.cos(a) * archSpanU, 0.18);
        return [wx, wy, 1.28 + Math.sin(a) * archRise];
      }, isWide ? 20 : 16, isWide ? 0.105 : 0.092, 8, '#236342', { mat: MAT.WOOD, ...aOpt });
      targetBatch.addSweptTube((f) => {
        const a = f * Math.PI;
        const [wx, wy] = toWorld(-Math.cos(a) * archSpanU, 0.18);
        return [wx, wy, 1.38 + Math.sin(a) * archRise];
      }, isWide ? 20 : 16, isWide ? 0.042 : 0.036, 7, '#f5c045', aOpt);
      addLocalEllipsoid(targetBatch, 0, 0.18, crestZ, isWide ? 0.16 : 0.13, 0.06, isWide ? 0.15 : 0.13, 5, 10, '#f5c045', { topColor: '#fef08a', ...aOpt });
      addLocalEllipsoid(targetBatch, 0, 0.22, crestZ, isWide ? 0.092 : 0.075, 0.03, isWide ? 0.092 : 0.075, 4, 8, '#2864a8', { topColor: '#60a5fa', ...aOpt });
    }

    addParkSurroundingWorldStatic(batch, trans, parkId, goldenHour) {
      const groundQuad = (x0, y0, x1, y1, z, hex, matIdx = MAT.PLAIN, alpha = 1) => {
        const rgb = hexToRgb(hex);
        const target = alpha < 0.99 ? trans : batch;
        target.pushQuad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], rgb, alpha, matIdx);
      };

      if (parkId === 'LAKESIDE_RETREAT') {
        const waterDeep = goldenHour ? '#1e6485' : '#1888b8';
        const waterMid = goldenHour ? '#2c80a0' : '#26a5d4';
        const waterShore = goldenHour ? '#52aec2' : '#58d0ec';
        const foamCol = goldenHour ? '#fde8c2' : '#e6faff';
        const sandCol = goldenHour ? '#e2c08d' : '#f0dcb2';

        // Vast cel-shaded alpine lake wrapping North, West, and East around the peninsula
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
        // Lush alpine headland meadow south of the park
        groundQuad(-24, 35, 60, 56, -0.22, goldenHour ? '#4a7346' : '#4a9155', MAT.GRASS_B);

        // Stepped cel-shaded shallow turquoise water + sunlit foam ribbon + warm sandy shoreline cove
        groundQuad(-4.8, -4.8, 40.8, 0.2, -0.15, waterShore, MAT.WATER);
        groundQuad(-4.8, 0.2, 0.2, 36.2, -0.15, waterShore, MAT.WATER);
        groundQuad(35.8, 0.2, 40.8, 36.2, -0.15, waterShore, MAT.WATER);
        groundQuad(-2.3, -2.3, 38.3, 0.3, -0.135, foamCol, MAT.PLAIN, 0.72);
        groundQuad(-2.3, 0.3, 0.3, 36.2, -0.135, foamCol, MAT.PLAIN, 0.72);
        groundQuad(35.7, 0.3, 38.3, 36.2, -0.135, foamCol, MAT.PLAIN, 0.72);
        groundQuad(-1.8, -1.8, 37.8, 0.4, -0.12, sandCol, MAT.DIRT);
        groundQuad(-1.8, 0.4, 0.4, 36.2, -0.12, sandCol, MAT.DIRT);
        groundQuad(35.6, 0.4, 37.8, 36.2, -0.12, sandCol, MAT.DIRT);

        // Sculpted cel-shaded shoreline boulders & reed clusters around the rocky peninsula corners
        const boulders = [
          [-1.2, -1.0, 0.95, 0.75, 0.55], [5.8, -1.3, 0.78, 0.62, 0.44],
          [29.4, -1.2, 0.92, 0.72, 0.52], [36.8, -0.9, 1.05, 0.85, 0.62],
          [-1.3, 14.5, 0.86, 0.95, 0.50], [-1.1, 28.4, 0.78, 0.80, 0.46],
          [36.9, 12.8, 0.88, 0.92, 0.54], [36.7, 27.6, 0.96, 0.84, 0.58]
        ];
        for (const [rx, ry, rw, rd, rh] of boulders) {
          batch.addEllipsoid(rx, ry, -0.02, rw, rd, rh, 5, 9, '#9ba8b5', { topColor: '#d8e0e8', mat: MAT.STONE });
          batch.addEllipsoid(rx + rw * 0.65, ry + rd * 0.35, -0.05, rw * 0.55, rd * 0.52, rh * 0.58, 4, 8, '#8795a3', { topColor: '#cbd5e1', mat: MAT.STONE });
        }
        // Lakeside shoreline cattail reed tufts
        const reedSpots = [[2.2, -1.6], [11.4, -1.8], [23.8, -1.7], [33.2, -1.5], [-1.6, 6.2], [-1.6, 21.8], [37.4, 7.8], [37.4, 21.4]];
        for (const [rx, ry] of reedSpots) {
          for (let k = -1; k <= 1; k++) {
            batch.addCapsule(rx + k * 0.14, ry, -0.14, rx + k * 0.18, ry + 0.06, 0.72 + Math.abs(k) * 0.12, 0.025, 0.014, 5, '#3b8c4e');
            batch.addEllipsoid(rx + k * 0.18, ry + 0.06, 0.68 + Math.abs(k) * 0.12, 0.042, 0.042, 0.10, 4, 6, '#7c4120');
          }
        }

        // Cedar wooden lakeside pier / dock with golden dock lanterns, timber cleats & bench
        batch.addBox(17.5, -4.6, -0.05, 3.1, 8.8, 0.19, '#a66832', { topColor: '#cf8e4e', mat: MAT.WOOD });
        batch.addBox(17.5, -9.2, -0.05, 5.4, 2.3, 0.19, '#a66832', { topColor: '#cf8e4e', mat: MAT.WOOD });
        for (const py of [-1.5, -4.5, -7.5, -9.8]) {
          batch.addCylinder(16.1, py, -0.35, 0.15, 0.135, 0.96, 8, '#734520', '#b57438', 0, 1, MAT.WOOD);
          batch.addCylinder(18.9, py, -0.35, 0.15, 0.135, 0.96, 8, '#734520', '#b57438', 0, 1, MAT.WOOD);
          if (py === -1.5 || py === -9.8) {
            for (const lx of [16.1, 18.9]) {
              batch.addEllipsoid(lx, py, 0.68, 0.11, 0.11, 0.13, 5, 8, '#fef08a', { topColor: '#ffffff' });
              batch.addCone(lx, py, 0.78, 0.15, 0.11, 6, '#2c67a8', '#60a5fa');
              trans.addEllipsoid(lx, py, 0.68, 0.22, 0.22, 0.22, 4, 7, '#facc15', { alpha: 0.26 });
            }
          }
        }
        // Rope railing along the pier
        for (const lx of [16.1, 18.9]) {
          batch.addSweptTube((f) => [lx, -1.5 - f * 8.3, 0.44 - Math.sin((f * 3) % 1 * Math.PI) * 0.10], 18, 0.028, 6, '#e3c48e');
        }
        // Distant cel-shaded alpine island ridges framing the far lake horizon
        const farIslands = [[-16, -18, 7.5, 5.5, 3.6], [12, -21, 9.2, 5.8, 4.4], [46, -17, 8.0, 6.2, 3.9]];
        for (const [ix, iy, irx, iry, iz] of farIslands) {
          batch.addEllipsoid(ix, iy, -0.4, irx, iry, iz, 6, 12, '#3c8062', { topColor: '#69b87a' });
          batch.addCone(ix - 1.2, iy, iz * 0.65, 1.3, 2.2, 8, '#1f6e49', '#38a369');
          batch.addCone(ix + 1.4, iy + 0.5, iz * 0.58, 1.1, 1.9, 8, '#1b6140', '#2f915b');
        }
      } else if (parkId === 'DOWNTOWN_ROOFTOP') {
        // Deep city street canyon below + cel-shaded rooftop plaza + architectural limestone parapet & blueprint glass railing
        groundQuad(-26, -26, 62, 62, -7.2, '#223044', MAT.ASPHALT);
        groundQuad(-1.8, -1.8, 37.8, 37.8, -0.14, '#7c8ca1', MAT.STONE);

        // Stepped limestone parapet walls with bright coping trim
        batch.addBox(18, -1.5, -0.14, 39.6, 0.62, 0.54, '#a6b4c4', { topColor: '#edf2f7', mat: MAT.STONE });
        batch.addBox(18, 37.5, -0.14, 39.6, 0.62, 0.54, '#a6b4c4', { topColor: '#edf2f7', mat: MAT.STONE });
        batch.addBox(-1.5, 18, -0.14, 0.62, 39.6, 0.54, '#a6b4c4', { topColor: '#edf2f7', mat: MAT.STONE });
        batch.addBox(37.5, 18, -0.14, 0.62, 39.6, 0.54, '#a6b4c4', { topColor: '#edf2f7', mat: MAT.STONE });

        // Blueprint-glass rooftop balustrade with top chrome handrail + golden corner bollards
        trans.addBox(18, -1.5, 0.40, 39.0, 0.12, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.54 });
        trans.addBox(18, 37.5, 0.40, 39.0, 0.12, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.54 });
        trans.addBox(-1.5, 18, 0.40, 0.12, 39.0, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.54 });
        trans.addBox(37.5, 18, 0.40, 0.12, 39.0, 0.52, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.54 });
        batch.addBox(18, -1.5, 0.90, 39.2, 0.10, 0.06, '#2c67a8', { topColor: '#7dd3fc' });
        batch.addBox(18, 37.5, 0.90, 39.2, 0.10, 0.06, '#2c67a8', { topColor: '#7dd3fc' });
        batch.addBox(-1.5, 18, 0.90, 0.10, 39.2, 0.06, '#2c67a8', { topColor: '#7dd3fc' });
        batch.addBox(37.5, 18, 0.90, 0.10, 39.2, 0.06, '#2c67a8', { topColor: '#7dd3fc' });
        for (const [bx, by] of [[-1.5, -1.5], [37.5, -1.5], [-1.5, 37.5], [37.5, 37.5], [18, -1.5], [18, 37.5], [-1.5, 18], [37.5, 18]]) {
          batch.addBox(bx, by, 0.36, 0.38, 0.38, 0.66, '#cbd5e1', { topColor: '#fffaf0', mat: MAT.STONE });
          batch.addEllipsoid(bx, by, 1.09, 0.13, 0.13, 0.11, 5, 8, '#f4c038', { topColor: '#fef9c3' });
        }
        // Rooftop planter beds along the edge
        for (const px of [5, 12, 24, 31]) {
          batch.addBox(px, -0.75, -0.10, 2.2, 0.65, 0.42, '#9a5828', { topColor: '#c77c3b', mat: MAT.WOOD });
          batch.addEllipsoid(px - 0.5, -0.75, 0.42, 0.42, 0.28, 0.24, 4, 8, '#2e8f52', { topColor: '#6ad176' });
          batch.addEllipsoid(px + 0.5, -0.75, 0.42, 0.42, 0.28, 0.24, 4, 8, '#38a35c', { topColor: '#86efac' });
        }

        // Vibrant cel-shaded neighboring skyscrapers with setback crowns, glowing window bands & braced water towers
        const glassBlue = goldenHour ? '#567094' : '#4a85b8';
        const glassTeal = goldenHour ? '#4d677c' : '#3a849e';
        const brickWarm = goldenHour ? '#a8543f' : '#c46247';
        const stoneCream = goldenHour ? '#8e848f' : '#9ca9b8';
        const winSun = goldenHour ? '#fde68a' : '#cdeeff';
        const towers = [
          [3, -10.5, 7.5, 6.8, 7.8, glassBlue, MAT.GLASS, false],
          [14, -12.0, 8.2, 7.2, 10.6, glassTeal, MAT.GLASS, false],
          [25.5, -10.0, 6.8, 6.4, 5.4, brickWarm, MAT.BRICK, true],
          [35.5, -11.5, 7.8, 7.0, 8.8, stoneCream, MAT.STONE, false],
          [-10.5, 5.5, 6.6, 8.0, 6.4, brickWarm, MAT.BRICK, true],
          [-11.5, 19.5, 7.4, 8.8, 9.4, glassBlue, MAT.GLASS, false],
          [-9.5, 32.5, 6.4, 7.2, 4.6, stoneCream, MAT.STONE, true],
          [46.0, 6.5, 7.2, 8.2, 8.2, glassTeal, MAT.GLASS, false],
          [47.0, 20.5, 6.8, 7.8, 5.8, brickWarm, MAT.BRICK, true],
          [45.5, 33.5, 7.6, 7.4, 7.0, glassBlue, MAT.GLASS, false]
        ];
        for (const [tx, ty, tw, td, topZ, col, mat, hasWT] of towers) {
          const baseZ = -7.0;
          batch.addBox(tx, ty, baseZ, tw, td, topZ - baseZ, col, { topColor: '#cbd5e1', mat });
          // Architectural cornice molding at roofline
          batch.addBox(tx, ty, topZ - 0.25, tw + 0.30, td + 0.30, 0.28, '#e2e8f0', { topColor: '#fffaf0', mat: MAT.STONE });
          for (let wz = 0.6; wz < topZ - 0.8; wz += 1.45) {
            batch.addBox(tx, ty, wz, tw + 0.08, td + 0.08, 0.38, winSun, { mat: MAT.GLASS });
          }
          if (hasWT) {
            // Classic braced wooden city water tower
            for (const [lx, ly] of [[-0.45, -0.45], [0.45, -0.45], [-0.45, 0.45], [0.45, 0.45]]) {
              batch.addCylinder(tx + 1.2 + lx, ty - 0.8 + ly, topZ, 0.09, 0.08, 1.05, 5, '#334155', '#475569');
            }
            batch.addCylinder(tx + 1.2, ty - 0.8, topZ + 0.96, 0.86, 0.80, 1.40, 10, '#a66832', '#cf8e4e', 0, 1, MAT.WOOD);
            batch.addTorus(tx + 1.2, ty - 0.8, topZ + 1.35, 0.85, 0.04, 12, 5, '#334155');
            batch.addTorus(tx + 1.2, ty - 0.8, topZ + 1.95, 0.83, 0.04, 12, 5, '#334155');
            batch.addCone(tx + 1.2, ty - 0.8, topZ + 2.34, 0.96, 0.72, 10, '#6e4220', '#9a5828', 0, 1, MAT.ROOF);
            // Rooftop skylight greenhouse box
            batch.addBox(tx - 1.4, ty + 0.8, topZ, 2.0, 1.5, 0.55, '#7dd3fc', { topColor: '#e0f7ff', mat: MAT.GLASS });
          } else {
            // Stepped mechanical penthouse + spire with glowing beacon
            batch.addBox(tx, ty, topZ, tw * 0.58, td * 0.54, 1.15, '#475569', { topColor: '#94a3b8', mat: MAT.STONE });
            batch.addBox(tx, ty, topZ + 1.15, tw * 0.34, td * 0.32, 0.65, '#64748b', { topColor: '#cbd5e1', mat: MAT.STONE });
            if (topZ > 8.0) {
              batch.addCylinder(tx, ty, topZ + 1.80, 0.10, 0.035, 2.6, 6, '#e2e8f0', '#ffffff');
              batch.addEllipsoid(tx, ty, topZ + 4.44, 0.16, 0.16, 0.16, 4, 8, '#df5b43', { topColor: '#fef08a' });
            }
          }
        }
      } else {
        // NEIGHBORHOOD_MEADOW: vibrant storybook suburban hills, sidewalk + curb + streetlamps, cozy cottages with porches & picket yards
        const meadowOuter = goldenHour ? '#4d7339' : '#458f40';
        const meadowBorder = goldenHour ? '#5c8744' : '#53a349';
        groundQuad(-24, -24, 60, 58, -0.24, meadowOuter, MAT.GRASS_B);
        // Clip meadowBorder strictly at y = 38.2 so it NEVER overlaps or Z-fights with the south sidewalk/asphalt road!
        groundQuad(-6, -6, 42, 38.2, -0.18, meadowBorder, MAT.GRASS_A);

        // Soft rolling storybook cel meadow hills on the distant northern/flanking horizon
        const hills = [
          [-16, -15, 11.5, 7.5, 3.0], [10, -17, 13.0, 8.0, 3.4], [36, -16, 12.0, 7.8, 3.2],
          [-18, 12, 8.5, 12.5, 2.8], [54, 14, 8.8, 13.0, 2.9]
        ];
        for (const [hx, hy, hrx, hry, hrz] of hills) {
          batch.addEllipsoid(hx, hy, -0.6, hrx, hry, hrz, 6, 12, goldenHour ? '#4d7339' : '#44913f', { topColor: goldenHour ? '#759c4e' : '#65ba52' });
        }

        // Crisp concrete sidewalk + raised stone curb + asphalt neighborhood lane + crosswalk & centerline stripes
        groundQuad(-22, 38.2, 58, 40.0, -0.11, '#e6dfd3', MAT.STONE);
        batch.addBox(18, 39.92, -0.14, 80, 0.18, 0.10, '#cbd5e1', { topColor: '#f8fafc', mat: MAT.STONE });
        groundQuad(-22, 40.0, 58, 44.6, -0.12, '#48566a', MAT.ASPHALT);
        for (let dx = -18; dx <= 54; dx += 5) {
          groundQuad(dx, 42.1, dx + 2.4, 42.45, -0.10, '#f4c038', MAT.PLAIN);
        }
        // Pedestrian crosswalk leading up to the park entrance!
        for (let cw = 0; cw < 5; cw++) {
          const cyw = 40.35 + cw * 0.80;
          groundQuad(16.2, cyw, 19.6, cyw + 0.42, -0.095, '#fffaf0', MAT.PLAIN);
        }
        // Charming vintage storybook brass streetlamps along the neighborhood sidewalk
        for (const lx of [-2, 10, 26, 38]) {
          batch.addCylinder(lx, 39.2, -0.11, 0.12, 0.09, 0.24, 7, '#233142', '#3b4e63');
          batch.addCylinder(lx, 39.2, 0.10, 0.065, 0.052, 2.15, 7, '#2b3d52', '#475f7a');
          batch.addEllipsoid(lx, 39.2, 2.32, 0.16, 0.16, 0.19, 5, 8, '#fef08a', { topColor: '#ffffff' });
          batch.addCone(lx, 39.2, 2.48, 0.22, 0.16, 6, '#233142', '#3b4e63');
          trans.addEllipsoid(lx, 39.2, 2.32, 0.34, 0.34, 0.34, 4, 8, '#facc15', { alpha: 0.22 });
        }

        // Cozy 3D Storybook Cottages with timber trim, shingled roofs, front porches, shuttered windows, brick chimneys & picket fences
        const houses = [
          [6, -6.5, 4.2, 3.4, '#fff8ea', '#c94c38', '#2c67a8'],
          [18, -7.2, 4.6, 3.6, '#e7f2e4', '#3d5a73', '#df5b43'],
          [30, -6.4, 4.0, 3.3, '#fef3c7', '#b4532a', '#2e8f52'],
          [-7.2, 7.5, 3.6, 4.4, '#eef4f8', '#8c4b27', '#2c67a8'],
          [-7.5, 23.0, 3.8, 4.2, '#fde8d7', '#3b4e63', '#df5b43'],
          [43.2, 8.5, 3.8, 4.4, '#fff8ea', '#b84a39', '#34945c'],
          [43.5, 25.0, 3.6, 4.2, '#e2eefc', '#475569', '#f4c038']
        ];
        const winCol = goldenHour ? '#fde047' : '#9edbff';
        for (const [hx, hy, hw, hd, wall, roof, shutter] of houses) {
          trans.addCastShadow(hx, hy, hw * 0.64, hd * 0.64, 0.20, -0.15);
          // Stone foundation + cottage walls + timber corner posts
          batch.addBox(hx, hy, -0.18, hw + 0.18, hd + 0.18, 0.26, '#cbd5e1', { topColor: '#e2e8f0', mat: MAT.STONE });
          batch.addBox(hx, hy, 0.06, hw, hd, 1.98, wall, { mat: MAT.WOOD });
          // Steep storybook roof + warm ridge trim + brick chimney
          batch.addCone(hx, hy, 2.00, Math.max(hw, hd) * 0.76, 1.56, 4, roof, roof, Math.PI * 0.25, 1, MAT.ROOF);
          batch.addBox(hx + hw * 0.25, hy - hd * 0.16, 2.18, 0.58, 0.58, 1.32, '#c44d38', { topColor: '#e2e8f0', mat: MAT.BRICK });
          batch.addBox(hx + hw * 0.25, hy - hd * 0.16, 3.48, 0.72, 0.72, 0.12, '#cbd5e1', { topColor: '#fffaf0', mat: MAT.STONE });
          // Cozy front porch awning + front door + framed windows with colorful shutters
          batch.addBox(hx, hy + hd * 0.50, 0.06, 0.74, 0.12, 1.24, '#8c4b22', { mat: MAT.WOOD });
          batch.addBox(hx, hy + hd * 0.62, 1.36, 1.35, 0.62, 0.16, roof, { mat: MAT.ROOF });
          batch.addBox(hx, hy + hd * 0.64, -0.14, 1.48, 0.72, 0.22, '#cbd5e1', { topColor: '#f8fafc', mat: MAT.STONE });
          for (const wx of [hx - hw * 0.27, hx + hw * 0.27]) {
            batch.addBox(wx, hy + hd * 0.50, 0.72, 0.76, 0.10, 0.74, winCol, { mat: MAT.GLASS });
            batch.addBox(wx - 0.44, hy + hd * 0.51, 0.72, 0.18, 0.10, 0.76, shutter);
            batch.addBox(wx + 0.44, hy + hd * 0.51, 0.72, 0.18, 0.10, 0.76, shutter);
          }
          // Blooming storybook garden shrubs flanking the porch
          batch.addShrub(hx - hw * 0.42, hy + hd * 0.72, 0.78, '#f4c038', trans);
          batch.addShrub(hx + hw * 0.42, hy + hd * 0.72, 0.78, '#f9a8d4', trans);
        }
      }
    }

    addParkSurroundingWorldDynamic(batch, trans, parkId, goldenHour, elapsed) {
      if (parkId === 'LAKESIDE_RETREAT') {
        // Animated sunlit cel wave glints across the lake
        const glintRgb = hexToRgb(goldenHour ? '#fde68a' : '#e6faff');
        const waves = [
          [4, -7], [14, -12], [26, -8], [33, -14],
          [-9, 6], [-12, 19], [-7, 29],
          [43, 8], [46, 22], [42, 31]
        ];
        waves.forEach(([wx0, wy], idx) => {
          const wx = wx0 + Math.sin(elapsed * 1.4 + idx * 1.2) * 0.65;
          trans.pushQuad([wx - 1.6, wy - 0.17, -0.13], [wx + 1.6, wy - 0.17, -0.13], [wx + 1.6, wy + 0.17, -0.13], [wx - 1.6, wy + 0.17, -0.13], glintRgb, 0.64, MAT.PLAIN);
        });

        // Gently bobbing cel-shaded 3D sailboats with foam wake rings & pennant flags!
        const boats = [
          [7.5, -9.5, '#df5b43'],
          [27.5, -11.0, '#2c67a8'],
          [-9.5, 14.0, '#f4c038'],
          [44.0, 15.5, '#2cb5e8']
        ];
        const sailWhite = hexToRgb('#fffdf7');
        const uvPlain = matUV(MAT.PLAIN);
        const uv0 = [uvPlain[0], uvPlain[1]], uv1 = [uvPlain[2], uvPlain[1]], uv2 = [uvPlain[0], uvPlain[3]];
        boats.forEach(([bx0, by, accent], idx) => {
          const bob = Math.sin(elapsed * 1.8 + idx * 1.7) * 0.08;
          const bx = bx0 + Math.sin(elapsed * 0.25 + idx) * 0.65;
          const yaw = idx * 0.7 - 0.3;
          // Crisp cel foam wake ring around sailboat hull
          const wakeScale = 1.0 + Math.sin(elapsed * 2.2 + idx) * 0.08;
          trans.addTorus(bx, by, -0.13, 1.05 * wakeScale, 0.06, 14, 5, '#e6faff', { alpha: 0.56 });
          batch.addBox(bx, by, -0.12 + bob, 2.3, 0.90, 0.36, '#fffaf0', { yaw, topColor: accent });
          batch.addCylinder(bx, by, 0.22 + bob, 0.055, 0.042, 2.45, 6, '#8c4b22', '#b57438', 0, 1, MAT.WOOD);
          const m0 = [bx - 0.1, by, 0.45 + bob], m1 = [bx + 1.28, by + 0.18, 0.48 + bob], m2 = [bx, by, 2.55 + bob];
          batch.pushTriUV(m0, m1, m2, uv0, uv1, uv2, sailWhite, 1);
          batch.pushTriUV(m0, m2, m1, uv0, uv2, uv1, sailWhite, 1);
          const jRgb = hexToRgb(accent);
          const j0 = [bx - 0.12, by, 0.52 + bob], j1 = [bx - 0.98, by - 0.14, 0.48 + bob], j2 = [bx, by, 2.24 + bob];
          batch.pushTriUV(j0, j1, j2, uv0, uv1, uv2, jRgb, 1);
          batch.pushTriUV(j0, j2, j1, uv0, uv2, uv1, jRgb, 1);
          // Masthead pennant
          batch.addCone(bx + 0.14, by, 2.62 + bob, 0.08, 0.24, 4, '#f4c038', '#fef9c3', yaw);
        });

        // Shoreline Evergreen Pine Groves framing the headland
        const pines = [
          [-3.5, 38.5], [4.5, 39.5], [11.5, 40.5], [24.5, 39.8],
          [31.5, 39.0], [38.5, 38.2], [-3.2, 34.0], [38.2, 33.5]
        ];
        pines.forEach(([px, py], i) => {
          const sw = Math.sin(elapsed * 1.2 + i * 1.4);
          batch.addTree(px, py, 1.25 + (i % 3) * 0.18, '#1f7c4e', sw, trans, false);
        });
      } else if (parkId !== 'DOWNTOWN_ROOFTOP') {
        // Lush storybook oak & maple trees framing the neighborhood yards + gentle cottage chimney smoke puffs!
        const oaks = [
          [-3.5, -3.8], [12.2, -4.8], [24.0, -4.6], [38.8, -3.5],
          [-4.2, 15.2], [-4.4, 31.0], [39.6, 16.5], [39.4, 32.0],
          [5.5, 36.8], [30.5, 36.8]
        ];
        oaks.forEach(([ox, oy], i) => {
          const sw = Math.sin(elapsed * 1.15 + i * 1.3);
          const fol = i % 3 === 0 ? '#42a354' : i % 3 === 1 ? '#328c4b' : '#61b84d';
          batch.addTree(ox, oy, 1.18 + (i % 3) * 0.16, fol, sw, trans, true);
        });
        // Gentle stylized cel smoke puffs rising from the 3 north cottage chimneys
        const chimneys = [[7.05, -7.04], [19.15, -7.78], [31.0, -6.93]];
        chimneys.forEach(([cx, cy], ci) => {
          for (let p = 0; p < 2; p++) {
            const prog = (elapsed * 0.28 + ci * 0.31 + p * 0.5) % 1;
            const r = 0.14 + prog * 0.26;
            trans.addEllipsoid(cx + prog * 0.65, cy - prog * 0.25, 3.65 + prog * 1.65, r, r, r * 0.8, 4, 7, '#fffdf7', { alpha: (1 - prog) * 0.52 });
          }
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

      // 1. Owned Plot Foundations, Illustrated Storybook Lawn & Tier 1-5 Cel-Shaded Walkways with Raised Curb Trim
      const isRoof = park.parkId === 'DOWNTOWN_ROOFTOP';
      const isRainy = park.weather === 'RAINY';
      const pathMats = [MAT.DIRT, MAT.GRAVEL, MAT.BRICK, MAT.COBBLE, MAT.MARBLE];
      const pathTints = ['#cfa062', '#cfdbe8', '#c85038', '#98a7b8', '#f4ebd8'];
      const pathCurbCols = ['#8f6232', '#7c8fa3', '#8f3622', '#647282', '#d49a1a'];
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
      for (const et of B.ParkNav.entranceFootprint(park.entranceTile).tiles) {
        occupiedTiles.add(`${et.x},${et.y}`);
      }
      const baseGrassRgb = hexToRgb(theme.grassLight || '#75c45e');

      for (const plot of park.ownedPlots) {
        const x0 = plot.px * 12, y0 = plot.py * 12;
        sBatch.addBox(x0 + 6, y0 + 6, -1.35, 12, 12, 1.33, isRoof ? '#526278' : '#7b5a3c', {
          topColor: isRoof ? '#71839c' : '#63462c',
          mat: isRoof ? MAT.STONE : MAT.DIRT
        });
        sBatch.addBox(x0 + 6, y0 + 6, -1.85, 11.4, 11.4, 0.50, isRoof ? '#3b4a5e' : '#573d28', { mat: MAT.STONE });

        for (let tx = x0; tx < x0 + 12; tx++) {
          for (let ty = y0; ty < y0 + 12; ty++) {
            const tk = `${tx},${ty}`;
            const pathTier = park.pathTiles[tk];
            const padRule = paddockLookup.get(tk);
            if (pathTier) {
              const idx = (pathTier - 1) % pathMats.length;
              const tileMat = pathMats[idx];
              const baseRgb = hexToRgb(pathTints[idx]);
              const tRgb = isRainy
                ? [baseRgb[0] * 0.85, baseRgb[1] * 0.90, Math.min(1, baseRgb[2] * 0.98 + 0.04)]
                : baseRgb;
              sBatch.pushQuad([tx, ty, 0.058], [tx + 1, ty, 0.058], [tx + 1, ty + 1, 0.058], [tx, ty + 1, 0.058], tRgb, 1, tileMat);
              // Pass 2 cel-shaded walkway borders: natural timber/pebble edging for Tier 1-2, architectural stone/gold curbs + corner cap studs for Tier 3-5
              const nUp = !park.pathTiles[`${tx},${ty - 1}`];
              const nDn = !park.pathTiles[`${tx},${ty + 1}`];
              const nLt = !park.pathTiles[`${tx - 1},${ty}`];
              const nRt = !park.pathTiles[`${tx + 1},${ty}`];
              const curbCol = pathCurbCols[idx];
              if (pathTier >= 3) {
                const curbTop = pathTier === 5 ? '#fef08a' : '#f5efe6';
                if (nUp) sBatch.addBox(tx + 0.5, ty + 0.045, 0.03, 0.98, 0.085, 0.048, curbCol, { topColor: curbTop, mat: MAT.STONE });
                if (nDn) sBatch.addBox(tx + 0.5, ty + 0.955, 0.03, 0.98, 0.085, 0.048, curbCol, { topColor: curbTop, mat: MAT.STONE });
                if (nLt) sBatch.addBox(tx + 0.045, ty + 0.5, 0.03, 0.085, 0.98, 0.048, curbCol, { topColor: curbTop, mat: MAT.STONE });
                if (nRt) sBatch.addBox(tx + 0.955, ty + 0.5, 0.03, 0.085, 0.98, 0.048, curbCol, { topColor: curbTop, mat: MAT.STONE });
                // Outer corner cap studs for crisp cel silhouette on paved corners
                const studTop = pathTier === 5 ? '#fef9c3' : '#fffaf0';
                if (nUp && nLt) sBatch.addBox(tx + 0.055, ty + 0.055, 0.03, 0.11, 0.11, 0.064, curbCol, { topColor: studTop, mat: MAT.STONE });
                if (nUp && nRt) sBatch.addBox(tx + 0.945, ty + 0.055, 0.03, 0.11, 0.11, 0.064, curbCol, { topColor: studTop, mat: MAT.STONE });
                if (nDn && nLt) sBatch.addBox(tx + 0.055, ty + 0.945, 0.03, 0.11, 0.11, 0.064, curbCol, { topColor: studTop, mat: MAT.STONE });
                if (nDn && nRt) sBatch.addBox(tx + 0.945, ty + 0.945, 0.03, 0.11, 0.11, 0.064, curbCol, { topColor: studTop, mat: MAT.STONE });
              } else {
                const edgeMat = pathTier === 1 ? MAT.WOOD : MAT.STONE;
                const edgeTop = pathTier === 1 ? '#c69358' : '#d5e0ec';
                if (nUp) sBatch.addBox(tx + 0.5, ty + 0.038, 0.025, 0.94, 0.065, 0.038, curbCol, { topColor: edgeTop, mat: edgeMat });
                if (nDn) sBatch.addBox(tx + 0.5, ty + 0.962, 0.025, 0.94, 0.065, 0.038, curbCol, { topColor: edgeTop, mat: edgeMat });
                if (nLt) sBatch.addBox(tx + 0.038, ty + 0.5, 0.025, 0.065, 0.94, 0.038, curbCol, { topColor: edgeTop, mat: edgeMat });
                if (nRt) sBatch.addBox(tx + 0.962, ty + 0.5, 0.025, 0.065, 0.94, 0.038, curbCol, { topColor: edgeTop, mat: edgeMat });
              }
              if (isRainy && ((tx * 17 + ty * 31) % 5 === 0)) {
                sTrans.pushQuad([tx + 0.14, ty + 0.18, 0.064], [tx + 0.86, ty + 0.18, 0.064], [tx + 0.86, ty + 0.82, 0.064], [tx + 0.14, ty + 0.82, 0.064], [0.76, 0.92, 1.0], 0.24, MAT.WATER);
              }
            } else {
              const su0 = (tx & 1) * 0.5;
              const sv0 = (ty & 1) * 0.5;
              const su1 = su0 + 0.5;
              const sv1 = sv0 + 0.5;
              const organicWave = 0.965 + 0.045 * Math.sin(tx * 0.36 + ty * 0.24) + 0.025 * Math.cos(tx * 0.19 - ty * 0.41);
              let tRgb;
              if (padRule) {
                const pr = hexToRgb(padRule === 'SMALL_ONLY' ? '#6bc48c' : padRule === 'LARGE_ONLY' ? '#8abf67' : '#62b880');
                tRgb = [Math.min(1, pr[0] * organicWave), Math.min(1, pr[1] * organicWave), Math.min(1, pr[2] * organicWave)];
              } else {
                tRgb = [
                  Math.min(1, baseGrassRgb[0] * organicWave),
                  Math.min(1, baseGrassRgb[1] * organicWave),
                  Math.min(1, baseGrassRgb[2] * organicWave)
                ];
              }
              const grassMat = ((tx * 7 + ty * 13) & 3) === 0 ? MAT.GRASS_B : MAT.GRASS_A;
              sBatch.pushQuadSubUV([tx, ty, 0.03], [tx + 1, ty, 0.03], [tx + 1, ty + 1, 0.03], [tx, ty + 1, 0.03], tRgb, 1, grassMat, su0, sv0, su1, sv1);

              // Cache open-lawn tuft coordinates once per layout change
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

      // 2. Adjacent Locked Expansion Plots (bright cel-shaded unowned meadow + wooden surveyor stakes & golden expand highlight!)
      for (let px = 0; px < 3; px++) {
        for (let py = 0; py < 3; py++) {
          if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
          const adj = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
          const x0 = px * 12, y0 = py * 12;
          if (showExpand && adj) {
            sTrans.pushQuad([x0 + 0.15, y0 + 0.15, -0.02], [x0 + 11.85, y0 + 0.15, -0.02], [x0 + 11.85, y0 + 11.85, -0.02], [x0 + 0.15, y0 + 11.85, -0.02], hexToRgb('#f5c045'), 0.40, MAT.PLAIN);
            // Crisp golden blueprint surveyor corner stakes
            for (const [sx, sy] of [[x0 + 0.35, y0 + 0.35], [x0 + 11.65, y0 + 0.35], [x0 + 0.35, y0 + 11.65], [x0 + 11.65, y0 + 11.65]]) {
              sBatch.addCylinder(sx, sy, -0.06, 0.09, 0.08, 0.62, 6, '#9a5828', '#f5c045', 0, 1, MAT.WOOD);
              sBatch.addEllipsoid(sx, sy, 0.60, 0.11, 0.11, 0.11, 4, 7, '#facc15', { topColor: '#fef9c3' });
            }
          } else if (adj) {
            // Subtle storybook meadow-shade tint instead of muddy dark rectangles
            sTrans.pushQuad([x0, y0, -0.04], [x0 + 12, y0, -0.04], [x0 + 12, y0 + 12, -0.04], [x0, y0 + 12, -0.04], hexToRgb(isRoof ? '#485a73' : '#2d6342'), 0.24, MAT.PLAIN);
            if (!isRoof) {
              // Charming wooden plot boundary posts & wildflowers
              for (const [sx, sy] of [[x0 + 0.4, y0 + 0.4], [x0 + 11.6, y0 + 0.4], [x0 + 0.4, y0 + 11.6], [x0 + 11.6, y0 + 11.6]]) {
                sBatch.addCylinder(sx, sy, -0.06, 0.075, 0.065, 0.42, 6, '#8b542b', '#c78b4b', 0, 1, MAT.WOOD);
              }
              sBatch.addShrub(x0 + 3.8, y0 + 3.4, 0.98, '#fde047', sTrans);
              sBatch.addShrub(x0 + 7.6, y0 + 7.9, 0.88, '#f9a8d4', sTrans);
              sBatch.addShrub(x0 + 9.4, y0 + 2.8, 0.78, '#bae6fd', sTrans);
            }
          } else {
            sTrans.pushQuad([x0, y0, -0.04], [x0 + 12, y0, -0.04], [x0 + 12, y0 + 12, -0.04], [x0, y0 + 12, -0.04], hexToRgb(isRoof ? '#334155' : '#1f4d35'), 0.16, MAT.PLAIN);
          }
        }
      }

      // 3. Revamped Storybook Brick-and-Timber Park Entrance Archway with Planters, Glowing Lanterns & Gold Paw Crest
      const isMovingGate = !!(state.tool && state.tool.kind === 'relocate' && state.tool.movingGate);
      if (!isMovingGate && park.entranceTile) {
        this.addEntranceGate3D(sBatch, sTrans, park.entranceTile, 1);
      }

      // 4. Revamped Cel-Shaded Tier 1–5 Fences & Storybook Gates
      const fenceCols = ['#b58250', '#fffaf0', '#9a5828', '#334155', '#2563eb'];
      const postCaps = ['#d9a870', '#f5c045', '#d99148', '#f5c045', '#67e8f9'];
      for (const seg of Object.values(park.fences || {})) {
        const idx = (seg.tier - 1) % fenceCols.length;
        const col = fenceCols[idx];
        const capCol = postCaps[idx];
        const h = 0.56 + (seg.tier - 1) * 0.065;
        const isGlass = seg.tier === 5;
        const mat = seg.tier <= 3 ? MAT.WOOD : MAT.PLAIN;

        const addPost = (px, py, ph) => {
          if (seg.tier >= 3) {
            sBatch.addBox(px, py, 0, 0.145, 0.145, 0.11, seg.tier === 5 ? '#cbd5e1' : '#dfd6c8', { topColor: '#f8fafc', mat: MAT.STONE });
          }
          sBatch.addBox(px, py, 0, 0.105, 0.105, ph, col, { topColor: capCol, mat });
          if (seg.tier === 2 || seg.tier === 4) {
            sBatch.addEllipsoid(px, py, ph + 0.045, 0.056, 0.056, 0.056, 4, 7, capCol, { topColor: '#fef9c3' });
          } else if (seg.tier === 5) {
            sBatch.addBox(px, py, ph, 0.125, 0.125, 0.045, '#38bdf8', { topColor: '#e0f2fe' });
          } else {
            sBatch.addBox(px, py, ph, 0.125, 0.125, 0.04, capCol, { topColor: '#fde68a', mat: MAT.WOOD });
          }
        };

        const ax = seg.x, ay = seg.y;
        const bx = seg.horizontal ? seg.x + 1 : seg.x;
        const by = seg.horizontal ? seg.y : seg.y + 1;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        const postH = seg.isGate ? h + 0.24 : h;
        addPost(ax, ay, postH);
        addPost(bx, by, postH);

        if (seg.isGate) {
          // Elevated golden storybook gate arch beam + central crest emblem
          sBatch.addBox(mx, my, postH - 0.06, seg.horizontal ? 1.02 : 0.11, seg.horizontal ? 0.11 : 1.02, 0.11, '#f5c045', { topColor: '#fef08a' });
          sBatch.addEllipsoid(mx, my, postH + 0.09, 0.085, 0.085, 0.065, 4, 8, '#2864a8', { topColor: '#60a5fa' });
        } else if (isGlass) {
          // Tier 5: Blueprint cobalt-framed smart glass with cel shine + bottom & top chrome rails
          sBatch.addBox(mx, my, 0.04, seg.horizontal ? 0.96 : 0.075, seg.horizontal ? 0.075 : 0.96, 0.06, '#2563eb', { topColor: '#60a5fa' });
          sTrans.addBox(mx, my, 0.09, seg.horizontal ? 0.90 : 0.045, seg.horizontal ? 0.045 : 0.90, h - 0.14, '#7dd3fc', { mat: MAT.GLASS, alpha: 0.58 });
          sBatch.addBox(mx, my, h - 0.055, seg.horizontal ? 0.98 : 0.08, seg.horizontal ? 0.08 : 0.98, 0.06, '#38bdf8', { topColor: '#e0f2fe' });
        } else if (seg.tier === 4) {
          // Tier 4: Ornate wrought-iron estate fence with spear pickets & brass finial tips
          sBatch.addBox(mx, my, h * 0.20, seg.horizontal ? 0.94 : 0.055, seg.horizontal ? 0.055 : 0.94, 0.055, '#273142');
          sBatch.addBox(mx, my, h * 0.78, seg.horizontal ? 0.94 : 0.055, seg.horizontal ? 0.055 : 0.94, 0.055, '#273142');
          for (let pk = 0.2; pk <= 0.82; pk += 0.2) {
            const px = seg.horizontal ? seg.x + pk : seg.x;
            const py = seg.horizontal ? seg.y : seg.y + pk;
            sBatch.addCylinder(px, py, 0.05, 0.018, 0.016, h * 0.90, 5, '#334155', '#475569', 0, 1);
            sBatch.addCone(px, py, h * 0.94, 0.028, 0.07, 5, '#f5c045', '#fef08a', 0, 1);
          }
        } else if (seg.tier === 2) {
          // Tier 2: Charming cream-white storybook picket fence with pointed finial pickets
          sBatch.addBox(mx, my, h * 0.25, seg.horizontal ? 0.94 : 0.055, seg.horizontal ? 0.055 : 0.94, 0.065, '#f5ebd6', { mat: MAT.WOOD });
          sBatch.addBox(mx, my, h * 0.72, seg.horizontal ? 0.94 : 0.055, seg.horizontal ? 0.055 : 0.94, 0.065, '#f5ebd6', { mat: MAT.WOOD });
          for (let pk = 0.18; pk <= 0.84; pk += 0.165) {
            const px = seg.horizontal ? seg.x + pk : seg.x;
            const py = seg.horizontal ? seg.y : seg.y + pk;
            sBatch.addBox(px, py, 0.04, seg.horizontal ? 0.072 : 0.048, seg.horizontal ? 0.048 : 0.072, h * 0.88, '#fffaf0', { mat: MAT.WOOD });
            sBatch.addCone(px, py, h * 0.92, 0.042, 0.065, 4, '#fffaf0', '#fde68a', Math.PI * 0.25, 1);
          }
        } else {
          // Tier 1 (Rustic Split Rail) & Tier 3 (Cedar Estate Ranch Rail) with sturdy double rails + cross brace
          sBatch.addBox(mx, my, h * 0.28, seg.horizontal ? 0.94 : 0.065, seg.horizontal ? 0.065 : 0.94, 0.08, col, { topColor: capCol, mat: MAT.WOOD });
          sBatch.addBox(mx, my, h * 0.74, seg.horizontal ? 0.94 : 0.065, seg.horizontal ? 0.065 : 0.94, 0.08, col, { topColor: capCol, mat: MAT.WOOD });
          if (seg.tier === 3) {
            // Ranch X-brace & warm brass center medallion
            sBatch.addCapsule(ax + (seg.horizontal ? 0.08 : 0), ay + (seg.horizontal ? 0 : 0.08), h * 0.28, bx - (seg.horizontal ? 0.08 : 0), by - (seg.horizontal ? 0 : 0.08), h * 0.76, 0.028, 0.028, 5, '#b86f34', { mat: MAT.WOOD });
            sBatch.addCapsule(ax + (seg.horizontal ? 0.08 : 0), ay + (seg.horizontal ? 0 : 0.08), h * 0.76, bx - (seg.horizontal ? 0.08 : 0), by - (seg.horizontal ? 0 : 0.08), h * 0.28, 0.028, 0.028, 5, '#b86f34', { mat: MAT.WOOD });
          } else {
            sBatch.addCapsule(ax + (seg.horizontal ? 0.08 : 0), ay + (seg.horizontal ? 0 : 0.08), h * 0.28, bx - (seg.horizontal ? 0.08 : 0), by - (seg.horizontal ? 0 : 0.08), h * 0.74, 0.024, 0.024, 5, '#c7925b', { mat: MAT.WOOD });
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
      this._frameCounter = (this._frameCounter || 0) + 1;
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
      const foliage = this.dynFoliage;
      const trans = this.translucent;
      batch.reset();
      foliage.reset();
      trans.reset();

      // 0. Animated Surrounding World (lake wave glints, bobbing sailboats, swaying shoreline trees)
      this.addParkSurroundingWorldDynamic(batch, trans, park.parkId, goldenHour, elapsed);

      // 1. Gently swaying cached meadow grass tufts & wildflowers (routed to non-outlined foliage batch for crisp cel silhouettes)
      const flCols = ['#fef08a', '#ffffff', '#fbcfe8', '#bae6fd'];
      for (let i = 0; i < this.cachedGrassTufts.length; i++) {
        const [tx, ty, gx, gy, flowerIdx] = this.cachedGrassTufts[i];
        const sway = Math.sin(elapsed * 2.1 + tx * 0.65 + ty * 0.55) * 0.035;
        foliage.addCapsule(gx, gy, 0.03, gx - 0.04 + sway, gy - 0.02, 0.15, 0.015, 0.004, 4, '#3a8436', { capEnds: false });
        foliage.addCapsule(gx + 0.025, gy + 0.015, 0.03, gx + 0.06 + sway, gy + 0.03, 0.13, 0.014, 0.004, 4, '#4c9c44', { capEnds: false });
        if (flowerIdx >= 0) {
          foliage.addEllipsoid(gx + 0.04 + sway * 0.7, gy + 0.01, 0.145, 0.028, 0.028, 0.016, 3, 5, flCols[flowerIdx]);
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

      this._currentPark = park;

      // 3. Group Active Riding Dogs by Structure (fetching dogs stay grounded in world space!)
      const structIds = new Set(park.structures.map((s) => s.id));
      const ridersByStruct = new Map();
      for (const v of park.visitors) {
        if (v.activity === 'PLAYING' && v.activeRideStructureId && structIds.has(v.activeRideStructureId) && !v.fetchState) {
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
      if (!state.isPhotoMode && state.tool && state.tool.kind === 'relocate' && state.tool.movingGate) {
        const previewGateTile = (state.ghost && state.ghost.tile) ? state.ghost.tile : park.entranceTile;
        if (previewGateTile) {
          this.addEntranceGate3D(trans, trans, previewGateTile, 0.74);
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

      // 5b. Authoritative Live Fetch Tennis Balls (Glowing Flight Trail, Ground Shadow & Subtle Landing Ring)
      if (Array.isArray(park.activeFetchBalls) && park.activeFetchBalls.length > 0) {
        for (const ball of park.activeFetchBalls) {
          if (!ball || ball.state === 'RETURNED') continue;
          const isAirborne = ball.state === 'IN_FLIGHT';
          const isLanded = ball.state === 'LANDED';
          const isCarried = ball.state === 'CAUGHT_AIRBORNE' || ball.state === 'CARRIED';

          // Subtle pulsing landing ring on validated ground target while ball is airborne or waiting to be collected
          if (isAirborne || isLanded) {
            const pulse = 0.5 + 0.5 * Math.sin(elapsed * 6.5 + (ball.targetX || 0) * 1.3);
            const ringR = (isAirborne ? 0.24 : 0.20) + pulse * 0.06;
            const ringAlpha = isAirborne ? (0.34 + pulse * 0.22) : (0.28 + pulse * 0.16);
            trans.addTorus(ball.targetX, ball.targetY, 0.048, ringR, 0.022, 16, 6, '#bef264', { alpha: ringAlpha });
            trans.addTorus(ball.targetX, ball.targetY, 0.050, ringR * 0.52, 0.014, 12, 5, '#fef08a', { alpha: ringAlpha * 0.85 });

            // Synced ground shadow directly underneath authoritative (ball.x, ball.y)
            const heightRatio = Math.max(0, Math.min(1, (ball.z - 0.08) / 1.85));
            const shRad = 0.13 + heightRatio * 0.12;
            const shAlpha = Math.max(0.14, 0.42 - heightRatio * 0.24);
            trans.addCastShadow(ball.x, ball.y, shRad, shRad * 0.85, shAlpha, 0.036);
          }

          // Glowing motion trail tracing authoritative ballistic arc
          if ((isAirborne || isLanded) && Array.isArray(ball.trail) && ball.trail.length > 1) {
            const tLen = ball.trail.length;
            for (let ti = 0; ti < tLen; ti++) {
              const pt = ball.trail[ti];
              const frac = (ti + 1) / tLen;
              const ageFade = Math.max(0, 1 - (pt.age || 0) / 0.62);
              const tAlpha = frac * ageFade * (isAirborne ? 0.52 : 0.26);
              if (tAlpha < 0.04) continue;
              const rTrail = 0.032 + frac * 0.044;
              trans.addEllipsoid(pt.x, pt.y, pt.z, rTrail, rTrail, rTrail, 4, 6, '#d9f99d', { topColor: '#fef9c3', alpha: tAlpha });
            }
          }

          // High-contrast tennis ball rendered at exact authoritative world coordinates (ball.x, ball.y, ball.z)
          const bRad = isAirborne ? 0.096 : (isLanded ? 0.090 : 0.082);
          batch.addEllipsoid(ball.x, ball.y, ball.z, bRad, bRad, bRad, 6, 10, '#a3e635', { topColor: '#f7fee7' });
          // Crisp white tennis-ball seam accent for clear contrast against grass & paths
          batch.addTorus(ball.x, ball.y, ball.z, bRad * 0.92, 0.015, 10, 5, '#ffffff', {});
          if (isAirborne) {
            trans.addEllipsoid(ball.x, ball.y, ball.z, bRad * 1.48, bRad * 1.48, bRad * 1.48, 4, 7, '#ecfccb', { alpha: 0.28 });
          } else if (isCarried) {
            trans.addEllipsoid(ball.x, ball.y, ball.z, bRad * 1.25, bRad * 1.25, bRad * 1.25, 4, 7, '#fef08a', { alpha: 0.22 });
          }
        }
      }

      // 6. Lifelike Articulated 3D Visitors (Three.js PBR Rigs + Breed-Accurate Dogs + 3D Catenary Leashes)
      const leashCols = ['#5a3a22', '#3f2e21', '#7c2d12', '#263a4d'];
      const visitorCount = park.visitors.length;
      const canProjectCull = !!(B.IsoMath && typeof B.IsoMath.worldToScreen === 'function' && W > 0 && H > 0);
      const cullMargin = 180;
      const lodZoomedOut = visitorCount > 50 && cam.zoom < 0.92;
      const skipLeashForLod = visitorCount > 60 && cam.zoom < 0.78;
      const lodEdgeRadius = Math.min(W, H) * 0.42;
      const halfW = W * 0.5;
      const halfH = H * 0.5;

      for (const v of park.visitors) {
        const h = hashStr(v.id);
        let distFromCenter = 0;
        if (canProjectCull) {
          const sp = B.IsoMath.worldToScreen(v.fx, v.fy, 0, cam, W, H);
          const dogOff = sp.x < -cullMargin || sp.x > W + cullMargin || sp.y < -cullMargin || sp.y > H + cullMargin;
          let offScreen = dogOff;
          if (dogOff) {
            const osp = B.IsoMath.worldToScreen(v.ownerFx, v.ownerFy, 0, cam, W, H);
            offScreen = osp.x < -cullMargin || osp.x > W + cullMargin || osp.y < -cullMargin || osp.y > H + cullMargin;
          }
          if (offScreen) {
            if (this.useThree && this.charSys) {
              this.charSys.cullVisitor(`vis_${v.id}`, `dog_${v.id}`, `leash_${v.id}`);
            }
            continue;
          }
          distFromCenter = Math.hypot(sp.x - halfW, sp.y - halfH);
        }

        const isFetching = !!v.fetchState;
        const isRiding = v.activity === 'PLAYING' && v.activeRideStructureId && structIds.has(v.activeRideStructureId);
        const dogMountedOnRide = isRiding && !isFetching;
        const isDrinking = v.activity === 'DRINKING';
        const isLeashed = !isRiding && v.activity !== 'PLAYING';
        const drawLeash = isLeashed && !skipLeashForLod && !dogMountedOnRide;
        const lodReduced = visitorCount > 50
          && (((this._frameCounter + h) & 1) === 1)
          && (lodZoomedOut || distFromCenter > lodEdgeRadius);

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
          const vFun = typeof v.fun === 'number' ? v.fun : 60;
          const vHappy = typeof v.happiness === 'number' ? v.happiness : 75;
          const vThirst = typeof v.thirst === 'number' ? v.thirst : 30;
          const vEnergy = typeof v.energy === 'number' ? v.energy : 80;
          const upsetThought = !!(v.thoughtBubble && /fine|banned|steep|too long|heading home|soaked|so hot/i.test(String(v.thoughtBubble.text || '')));
          const guestMood = isRiding
            ? 'happy'
            : ((upsetThought || vHappy < 40 || vFun < 34 || vThirst >= 78 || vEnergy <= 22)
              ? 'upset'
              : ((vHappy >= 68 && vFun >= 62 && vThirst < 70 && vEnergy > 28) ? 'happy' : 'neutral'));
          const handPt = this.charSys.syncHuman(
            `vis_${v.id}`,
            { seed: h, skinIdx, hairColIdx: hairColorIdx, hairStyleIdx, shirtIdx: v.shirtIdx || 0, staffRole: null },
            v.ownerFx, v.ownerFy, ownerYaw,
            v.animPhase || 0, elapsed, ownerMoving, isRiding, isLeashed, park.weather || 'SUNNY', guestMood,
            lodReduced, drawLeash
          );
          if (!dogMountedOnRide) {
            const dogScale = v.dogSize === 'SMALL' ? 0.84 : 1.14;
            const dogYaw = typeof v.yaw === 'number'
              ? v.yaw
              : (wp ? Math.atan2(wp.y + 0.5 - v.fy, wp.x + 0.5 - v.fx) : ownerYaw);
            const leapZ = isFetching
              ? (v.fetchState.leapZ || 0)
              : (v.activity === 'PLAYING' ? Math.abs(Math.sin((v.animPhase || 0) * 1.4)) * 0.22 : 0);
            const collarPt = this.charSys.syncDog(
              `dog_${v.id}`,
              { seed: h, coatIdx: v.coatIdx || 0, breed: v.breed || v.dogBreed || '', perkedEars: !!v.perkedEars || isFetching },
              v.fx, v.fy, leapZ, dogYaw, dogScale,
              v.animPhase || 0, elapsed, dogMoving, isFetching, isDrinking, false,
              lodReduced, drawLeash
            );
            if (drawLeash) {
              this.charSys.syncLeash(`leash_${v.id}`, leashCols[h % leashCols.length], handPt, collarPt, elapsed, h * 0.13);
            } else if (isLeashed) {
              this.charSys.hideLeash(`leash_${v.id}`);
            }
          }
        } else {
          const handPt = batch.addPerson(
            v.ownerFx, v.ownerFy, ownerYaw,
            shirtHex, pantsHex, skinIdx, hairColorIdx, hairStyleIdx,
            v.animPhase || 0, elapsed, isRiding, null, trans,
            ownerMoving, isLeashed, park.weather || 'SUNNY'
          );
          if (!dogMountedOnRide) {
            const coat = DOG_COATS[(v.coatIdx || 0) % DOG_COATS.length];
            const accent = DOG_ACCENTS[(v.coatIdx || 0) % DOG_ACCENTS.length];
            const dogScale = v.dogSize === 'SMALL' ? 0.84 : 1.16;
            const dogYaw = typeof v.yaw === 'number'
              ? v.yaw
              : (wp ? Math.atan2(wp.y + 0.5 - v.fy, wp.x + 0.5 - v.fx) : ownerYaw);
            const leapZ = isFetching
              ? (v.fetchState.leapZ || 0)
              : (v.activity === 'PLAYING' ? Math.abs(Math.sin((v.animPhase || 0) * 1.4)) * 0.22 : 0);
            const collarPt = batch.addDog(
              v.fx, v.fy, leapZ, dogYaw, coat, accent, dogScale,
              v.animPhase || 0, elapsed, dogMoving, isFetching, !!v.perkedEars || isFetching,
              trans, v.breed || v.dogBreed || '', isDrinking, false, h
            );
            if (drawLeash) {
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
          const stMorale = typeof st.morale === 'number' ? st.morale : 80;
          const staffMood = stMorale < 35 ? 'upset' : (stMorale >= 65 ? 'happy' : 'neutral');
          this.charSys.syncHuman(
            `staff_${st.id}`,
            { seed: h, skinIdx, hairColIdx: hairColorIdx, hairStyleIdx, staffRole: st.role, staffColor: roleDef ? roleDef.color : '#22c55e' },
            st.fx, st.fy, yaw,
            st.animPhase || 0, elapsed, staffMoving, false, false, park.weather || 'SUNNY', staffMood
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
          foliage.addEllipsoid(wLx, wLy, bz + flap, 0.042, 0.028, 0.010, 2, 5, col, { yaw: dir });
          foliage.addEllipsoid(wRx, wRy, bz + flap, 0.042, 0.028, 0.010, 2, 5, col, { yaw: dir });
        }
      }

      if (this.useThree) {
        this.charSys.endFrame();
        this.syncBatchToThreeSlot(batch, this.dynOpaqueSlot);
        this.syncBatchToThreeSlot(foliage, this.dynFoliageSlot);
        this.syncBatchToThreeSlot(trans, this.dynTransSlot);

        const [focusX, focusY] = this.syncThreeCamera(cam, W, H);

        // Calibrated cel-shaded lighting, shadow tint, Fresnel rim & far fog across world, water & characters
        let celRimHex = '#fff2cc';
        let celRimStr = 0.075;
        let celShadowHex = '#5c7299';
        let celInkHex = '#2b170b';
        if (goldenHour) {
          this.fog.color.setRGB(0.94, 0.74, 0.54);
          this.sunLight.color.setHex(0xffc882);
          this.sunLight.intensity = 1.12;
          this.hemiLight.color.setHex(0xffd8b5);
          this.hemiLight.groundColor.setHex(0x523b2c);
          this.hemiLight.intensity = 0.48;
          this.sunLight.position.set(focusX - 18, 13, focusY - 11);
          celRimHex = '#ffcb7a';
          celRimStr = 0.11;
          celShadowHex = '#755373';
          celInkHex = '#34190c';
        } else if (park.weather === 'RAINY') {
          this.fog.color.setRGB(0.62, 0.73, 0.82);
          this.sunLight.color.setHex(0xcce4ff);
          this.sunLight.intensity = 0.78;
          this.hemiLight.color.setHex(0xb4cde6);
          this.hemiLight.groundColor.setHex(0x3b4a46);
          this.hemiLight.intensity = 0.58;
          this.sunLight.position.set(focusX - 12, 22, focusY - 10);
          celRimHex = '#b8e0ff';
          celRimStr = 0.06;
          celShadowHex = '#4f6585';
          celInkHex = '#1f2633';
        } else if (park.weather === 'HEATWAVE') {
          this.fog.color.setRGB(0.94, 0.86, 0.68);
          this.sunLight.color.setHex(0xffecb8);
          this.sunLight.intensity = 1.14;
          this.hemiLight.color.setHex(0xffefc8);
          this.hemiLight.groundColor.setHex(0x665238);
          this.hemiLight.intensity = 0.48;
          this.sunLight.position.set(focusX - 12, 24, focusY - 10);
          celRimHex = '#ffe294';
          celRimStr = 0.10;
          celShadowHex = '#7d644a';
          celInkHex = '#2e1a0c';
        } else {
          if (park.parkId === 'LAKESIDE_RETREAT') this.fog.color.setRGB(0.70, 0.88, 0.96);
          else if (park.parkId === 'DOWNTOWN_ROOFTOP') this.fog.color.setRGB(0.75, 0.85, 0.94);
          else this.fog.color.setRGB(0.75, 0.90, 0.86);
          this.sunLight.color.setHex(0xfff5e0);
          this.sunLight.intensity = 1.02;
          this.hemiLight.color.setHex(0xd4ecff);
          this.hemiLight.groundColor.setHex(0x564e3a);
          this.hemiLight.intensity = 0.50;
          this.sunLight.position.set(focusX - 13, 22, focusY - 10);
        }
        if (this.celUniforms && this.celUniforms.uCelRimColor) {
          this.celUniforms.uCelRimColor.value.set(celRimHex);
          this.celUniforms.uCelRimStrength.value = celRimStr;
          this.celUniforms.uCelShadowTint.value.set(celShadowHex);
        }
        if (this.celTransUniforms && this.celTransUniforms.uCelRimColor) {
          this.celTransUniforms.uCelRimColor.value.set(goldenHour ? '#ffe2ad' : '#dff8ff');
          this.celTransUniforms.uCelRimStrength.value = celRimStr + 0.065;
          this.celTransUniforms.uCelShadowTint.value.set(goldenHour ? '#85657d' : '#4f8cb5');
        }
        if (this.charSys && this.charSys.setCelLightingMood) {
          this.charSys.setCelLightingMood(celRimHex, celRimStr + 0.035, celShadowHex, celInkHex);
        }
        if (this.worldOutlineMat && this.worldOutlineMat.uniforms) {
          this.worldOutlineMat.uniforms.uFogColor.value.copy(this.fog.color);
          this.worldOutlineMat.uniforms.uInkColor.value.set(celInkHex);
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

      // Pass 1B: Dynamic Opaque VBO + Non-outlined Foliage VBO
      if (batch.vertCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynOpaqueVbo);
        gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, batch.vertCount);
      }
      if (foliage.vertCount > 0) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynFoliageVbo);
        gl.bufferData(gl.ARRAY_BUFFER, foliage.data.subarray(0, foliage.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        bindAttribs();
        gl.drawArrays(gl.TRIANGLES, 0, foliage.vertCount);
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
  B.CelShading = {
    createGradientMap: createHighQualityCelGradientMap,
    applyToonShader: applyHighQualityCelShader
  };
  B.StructureRotation = { normalizeStructureRotation, rotateLocalOffset };
  B.ParkWebGLRenderer = ParkWebGLRenderer;
})();
