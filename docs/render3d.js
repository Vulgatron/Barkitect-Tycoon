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

  const hexCache = new Map();
  function hexToRgb(hex) {
    let rgb = hexCache.get(hex);
    if (rgb) return rgb;
    const h = (hex || '#94a3b8').replace('#', '');
    rgb = [
      parseInt(h.slice(0, 2), 16) / 255,
      parseInt(h.slice(2, 4), 16) / 255,
      parseInt(h.slice(4, 6), 16) / 255
    ];
    hexCache.set(hex, rgb);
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

  // Dynamic growable interleaved float buffer: [x, y, z, nx, ny, nz, r, g, b, a] = 10 floats/vert
  const FLOATS_PER_VERT = 10;
  class MeshBatch {
    constructor(initialVerts = 24000) {
      this.data = new Float32Array(initialVerts * FLOATS_PER_VERT);
      this.vertCount = 0;
    }

    reset() {
      this.vertCount = 0;
    }

    ensure(extraVerts) {
      const needed = (this.vertCount + extraVerts) * FLOATS_PER_VERT;
      if (needed <= this.data.length) return;
      const next = new Float32Array(Math.max(needed * 2, this.data.length * 2));
      next.set(this.data);
      this.data = next;
    }

    pushTri(p0, p1, p2, rgb, alpha = 1) {
      this.ensure(3);
      const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
      const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      let o = this.vertCount * FLOATS_PER_VERT;
      const d = this.data;
      const pts = [p0, p1, p2];
      for (let i = 0; i < 3; i++) {
        const p = pts[i];
        d[o++] = p[0]; d[o++] = p[1]; d[o++] = p[2];
        d[o++] = nx; d[o++] = ny; d[o++] = nz;
        d[o++] = rgb[0]; d[o++] = rgb[1]; d[o++] = rgb[2]; d[o++] = alpha;
      }
      this.vertCount += 3;
    }

    pushQuad(p0, p1, p2, p3, rgb, alpha = 1) {
      this.pushTri(p0, p1, p2, rgb, alpha);
      this.pushTri(p0, p2, p3, rgb, alpha);
    }

    addBox(cx, cy, zBot, wx, dy, hz, colorHex, opts = {}) {
      const rgb = hexToRgb(colorHex);
      const topRgb = opts.topColor ? hexToRgb(opts.topColor) : rgb;
      const alpha = opts.alpha !== undefined ? opts.alpha : 1;
      const yaw = opts.yaw || 0;
      const tilt = opts.tilt || 0;

      const hx = wx * 0.5, hy = dy * 0.5, hzz = hz * 0.5;
      const cz = zBot + hzz;
      const cyaw = Math.cos(yaw), syaw = Math.sin(yaw);
      const cp = Math.cos(tilt), sp = Math.sin(tilt);

      const xf = (lx, ly, lz) => {
        const py = ly * cp - lz * sp;
        const pz = ly * sp + lz * cp;
        return [
          cx + lx * cyaw - py * syaw,
          cy + lx * syaw + py * cyaw,
          cz + pz
        ];
      };

      const b0 = xf(-hx, -hy, -hzz);
      const b1 = xf(hx, -hy, -hzz);
      const b2 = xf(hx, hy, -hzz);
      const b3 = xf(-hx, hy, -hzz);
      const t0 = xf(-hx, -hy, hzz);
      const t1 = xf(hx, -hy, hzz);
      const t2 = xf(hx, hy, hzz);
      const t3 = xf(-hx, hy, hzz);

      // Outward CCW faces
      this.pushQuad(t0, t1, t2, t3, topRgb, alpha); // Top (+Z)
      this.pushQuad(b0, b1, t1, t0, rgb, alpha);    // North (-Y)
      this.pushQuad(b1, b2, t2, t1, rgb, alpha);    // East (+X)
      this.pushQuad(b2, b3, t3, t2, rgb, alpha);    // South (+Y)
      this.pushQuad(b3, b0, t0, t3, rgb, alpha);    // West (-X)
    }

    addCylinder(cx, cy, zBot, rBot, rTop, hz, sides, sideHex, topHex, yawOff = 0, alpha = 1) {
      const sRgb = hexToRgb(sideHex);
      const tRgb = hexToRgb(topHex || sideHex);
      const zTop = zBot + hz;
      const bot = [];
      const top = [];
      for (let i = 0; i < sides; i++) {
        const a = yawOff + (i / sides) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        bot.push([cx + ca * rBot, cy + sa * rBot, zBot]);
        top.push([cx + ca * rTop, cy + sa * rTop, zTop]);
      }
      for (let i = 0; i < sides; i++) {
        const ni = (i + 1) % sides;
        this.pushQuad(bot[i], bot[ni], top[ni], top[i], sRgb, alpha);
      }
      if (rTop > 0.008) {
        const centerTop = [cx, cy, zTop];
        for (let i = 0; i < sides; i++) {
          const ni = (i + 1) % sides;
          this.pushTri(centerTop, top[i], top[ni], tRgb, alpha);
        }
      }
    }

    addCone(cx, cy, zBot, radius, hz, sides, primaryHex, stripeHex = null, yawOff = 0, alpha = 1) {
      const pRgb = hexToRgb(primaryHex);
      const sRgb = stripeHex ? hexToRgb(stripeHex) : pRgb;
      const apex = [cx, cy, zBot + hz];
      const base = [];
      for (let i = 0; i < sides; i++) {
        const a = yawOff + (i / sides) * Math.PI * 2;
        base.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, zBot]);
      }
      for (let i = 0; i < sides; i++) {
        const ni = (i + 1) % sides;
        this.pushTri(base[i], base[ni], apex, i % 2 === 1 ? sRgb : pRgb, alpha);
      }
    }

    addGroundShadow(cx, cy, rx, ry, goldenHour = false) {
      const sx = goldenHour ? 0.20 : 0.10;
      const sy = goldenHour ? 0.14 : 0.07;
      const rgb = [0.04, 0.10, 0.07];
      const segs = 8;
      const center = [cx + sx, cy + sy, 0.018];
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        this.pushTri(
          center,
          [cx + sx + Math.cos(a0) * rx, cy + sy + Math.sin(a0) * ry, 0.018],
          [cx + sx + Math.cos(a1) * rx, cy + sy + Math.sin(a1) * ry, 0.018],
          rgb,
          0.26
        );
      }
    }

    addTree(cx, cy, scale, foliageHex, sway = 0, goldenHour = false) {
      this.addGroundShadow(cx, cy, 0.36 * scale, 0.30 * scale, goldenHour);
      this.addCylinder(cx, cy, 0, 0.09 * scale, 0.06 * scale, 0.34 * scale, 5, '#6b4423', '#52341a');
      this.addCone(cx + sway * 0.03, cy, 0.26 * scale, 0.40 * scale, 0.60 * scale, 6, foliageHex);
      this.addCone(cx + sway * 0.05, cy, 0.60 * scale, 0.30 * scale, 0.50 * scale, 6, '#3fa368', null, 0.52);
    }

    addDog(fx, fy, zBase, yaw, coatHex, accentHex, scale, animPhase, elapsed, isMoving, isRiding, goldenHour) {
      const s = scale;
      const c = Math.cos(yaw), si = Math.sin(yaw);
      const lp = (lx, ly) => [fx + lx * c - ly * si, fy + lx * si + ly * c];

      if (zBase <= 0.08) {
        this.addGroundShadow(fx, fy, 0.22 * s, 0.16 * s, goldenHour);
      }

      const legSwing = isMoving && !isRiding ? Math.sin(animPhase * 1.6) * 0.07 * s : 0;
      const bodyZ = zBase + 0.14 * s + (isMoving && !isRiding ? Math.abs(Math.sin(animPhase * 1.6)) * 0.03 * s : 0);

      const legs = [
        [0.11 * s + legSwing, 0.07 * s, accentHex],
        [0.11 * s - legSwing, -0.07 * s, coatHex],
        [-0.11 * s - legSwing, 0.07 * s, coatHex],
        [-0.11 * s + legSwing, -0.07 * s, accentHex]
      ];
      for (const [lx, ly, col] of legs) {
        const [wx, wy] = lp(lx, ly);
        this.addBox(wx, wy, zBase, 0.06 * s, 0.06 * s, 0.16 * s, col, { yaw });
      }

      // Body + chest accent + collar
      this.addBox(fx, fy, bodyZ, 0.35 * s, 0.19 * s, 0.17 * s, coatHex, { yaw });
      const [chX, chY] = lp(0.10 * s, 0);
      this.addBox(chX, chY, bodyZ + 0.02 * s, 0.12 * s, 0.20 * s, 0.12 * s, accentHex, { yaw });
      const [colX, colY] = lp(0.15 * s, 0);
      this.addBox(colX, colY, bodyZ + 0.11 * s, 0.07 * s, 0.17 * s, 0.06 * s, '#ef4444', { yaw });

      // Head + snout + nose + perky ears
      const [hdX, hdY] = lp(0.20 * s, 0);
      const headZ = bodyZ + 0.12 * s;
      this.addBox(hdX, hdY, headZ, 0.18 * s, 0.17 * s, 0.17 * s, coatHex, { yaw });
      const [snX, snY] = lp(0.30 * s, 0);
      this.addBox(snX, snY, headZ + 0.01 * s, 0.10 * s, 0.10 * s, 0.09 * s, accentHex, { yaw });
      const [nsX, nsY] = lp(0.35 * s, 0);
      this.addBox(nsX, nsY, headZ + 0.055 * s, 0.045 * s, 0.055 * s, 0.04 * s, '#18181b', { yaw });

      const [eLX, eLY] = lp(0.18 * s, 0.075 * s);
      const [eRX, eRY] = lp(0.18 * s, -0.075 * s);
      this.addBox(eLX, eLY, headZ + 0.14 * s, 0.05 * s, 0.05 * s, 0.09 * s, accentHex, { yaw });
      this.addBox(eRX, eRY, headZ + 0.14 * s, 0.05 * s, 0.05 * s, 0.09 * s, accentHex, { yaw });

      // Fast wagging 3D tail
      const wag = Math.sin(elapsed * (isRiding ? 17 : 11) + fx * 3) * 0.55;
      const [tlX, tlY] = lp(-0.20 * s, 0);
      this.addBox(tlX, tlY, bodyZ + 0.11 * s, 0.055 * s, 0.055 * s, 0.17 * s, coatHex, { yaw: yaw + wag, tilt: -0.35 });
    }

    addPerson(fx, fy, yaw, shirtHex, pantsHex, skinIdx, hairColorIdx, hairStyleIdx, animPhase, elapsed, isCheering, staffRole, goldenHour) {
      const skinHex = SKIN_TONES[Math.abs(skinIdx) % SKIN_TONES.length];
      const hairHex = HAIR_COLORS[Math.abs(hairColorIdx) % HAIR_COLORS.length];
      const c = Math.cos(yaw), si = Math.sin(yaw);
      const lp = (lx, ly) => [fx + lx * c - ly * si, fy + lx * si + ly * c];

      this.addGroundShadow(fx, fy, 0.22, 0.18, goldenHour);

      const hop = isCheering ? Math.abs(Math.sin(elapsed * 5.2 + fx)) * 0.07 : Math.abs(Math.sin(animPhase)) * 0.025;
      const stride = isCheering ? 0 : Math.sin(animPhase) * 0.06;

      // Legs
      const [llX, llY] = lp(stride, 0.065);
      const [rlX, rlY] = lp(-stride, -0.065);
      this.addBox(llX, llY, 0, 0.085, 0.085, 0.28, pantsHex, { yaw });
      this.addBox(rlX, rlY, 0, 0.085, 0.085, 0.28, pantsHex, { yaw });

      // Torso
      const torsoZ = 0.26 + hop;
      this.addBox(fx, fy, torsoZ, 0.19, 0.26, 0.30, shirtHex, { yaw });

      if (staffRole === 'SCOOPER') {
        this.addBox(fx, fy, torsoZ + 0.09, 0.205, 0.275, 0.06, '#d9f99d', { yaw });
      } else if (staffRole === 'CLEANER') {
        this.addBox(fx, fy, torsoZ + 0.03, 0.205, 0.275, 0.05, '#78350f', { yaw });
      } else if (staffRole === 'ATTENDANT') {
        const [apX, apY] = lp(0.06, 0);
        this.addBox(apX, apY, torsoZ + 0.02, 0.10, 0.20, 0.20, '#fbf7ee', { yaw });
      }

      // Arms + matching skin-tone hands
      const [laX, laY] = lp(-stride * 0.6, 0.165);
      this.addBox(laX, laY, torsoZ + 0.04, 0.07, 0.07, 0.23, shirtHex, { yaw });
      this.addBox(laX, laY, torsoZ - 0.01, 0.065, 0.065, 0.065, skinHex, { yaw });

      if (isCheering) {
        const wave = Math.sin(elapsed * 8.5 + fy) * 0.28;
        const [raX, raY] = lp(0.03, -0.18);
        this.addBox(raX, raY, torsoZ + 0.20, 0.07, 0.07, 0.24, shirtHex, { yaw, tilt: wave });
        this.addBox(raX, raY, torsoZ + 0.43, 0.07, 0.07, 0.07, skinHex, { yaw });
      } else {
        const [raX, raY] = lp(stride * 0.6, -0.165);
        this.addBox(raX, raY, torsoZ + 0.04, 0.07, 0.07, 0.23, shirtHex, { yaw });
        this.addBox(raX, raY, torsoZ - 0.01, 0.065, 0.065, 0.065, skinHex, { yaw });
      }

      // Head with assigned skin tone
      const headZ = torsoZ + 0.30;
      this.addBox(fx, fy, headZ, 0.19, 0.19, 0.19, skinHex, { yaw });

      if (staffRole) {
        const hatCol = staffRole === 'CLEANER' ? '#1b5e20' : staffRole === 'SCOOPER' ? '#15803d' : staffRole === 'ATTENDANT' ? '#d97706' : '#6d28d9';
        if (staffRole === 'CLEANER') {
          this.addCylinder(fx, fy, headZ + 0.16, 0.19, 0.19, 0.03, 6, hatCol, hatCol);
          this.addCylinder(fx, fy, headZ + 0.18, 0.11, 0.09, 0.09, 6, hatCol, hatCol);
        } else {
          this.addBox(fx, fy, headZ + 0.15, 0.21, 0.21, 0.08, hatCol, { yaw });
          const [visX, visY] = lp(0.11, 0);
          this.addBox(visX, visY, headZ + 0.15, 0.10, 0.18, 0.03, hatCol, { yaw });
        }
      } else {
        const style = Math.abs(hairStyleIdx) % 5;
        if (style === 0) {
          // Curly afro / coils puff
          this.addCylinder(fx, fy, headZ + 0.09, 0.165, 0.15, 0.18, 7, hairHex, hairHex);
        } else if (style === 1) {
          // Hair cap + high bun
          this.addBox(fx, fy, headZ + 0.13, 0.21, 0.21, 0.09, hairHex, { yaw });
          this.addCylinder(fx, fy, headZ + 0.21, 0.075, 0.065, 0.09, 6, hairHex, hairHex);
        } else if (style === 2) {
          // Short tapered fade / crop
          this.addBox(fx, fy, headZ + 0.14, 0.20, 0.20, 0.075, hairHex, { yaw });
        } else if (style === 3) {
          // Shoulder-length bob
          this.addBox(fx, fy, headZ + 0.13, 0.21, 0.22, 0.09, hairHex, { yaw });
          const [bkX, bkY] = lp(-0.07, 0);
          this.addBox(bkX, bkY, headZ - 0.02, 0.10, 0.22, 0.20, hairHex, { yaw });
        } else {
          // Sporty ponytail
          this.addBox(fx, fy, headZ + 0.13, 0.205, 0.205, 0.085, hairHex, { yaw });
          const [pnX, pnY] = lp(-0.14, 0);
          this.addBox(pnX, pnY, headZ + 0.04, 0.08, 0.08, 0.16, hairHex, { yaw, tilt: 0.25 });
        }
      }
    }
  }

  const VS_SRC = `
    attribute vec3 aPos;
    attribute vec3 aNorm;
    attribute vec4 aCol;
    uniform mat4 uViewProj;
    uniform vec3 uSunDir;
    uniform vec3 uWarmTint;
    varying vec4 vCol;
    void main() {
      vec3 n = normalize(aNorm);
      float ndotl = max(dot(n, uSunDir), 0.0);
      float hemi = clamp(n.z * 0.5 + 0.5, 0.0, 1.0);
      float light = 0.44 + hemi * 0.22 + ndotl * 0.48;
      vCol = vec4(clamp(aCol.rgb * light * uWarmTint, 0.0, 1.0), aCol.a);
      gl_Position = uViewProj * vec4(aPos, 1.0);
    }
  `;

  const FS_SRC = `
    precision mediump float;
    varying vec4 vCol;
    void main() {
      gl_FragColor = vCol;
    }
  `;

  class ParkWebGLRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.ready = false;
      this.opaque = new MeshBatch(32000);
      this.translucent = new MeshBatch(4000);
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
        this.locCol = gl.getAttribLocation(prog, 'aCol');
        this.uViewProj = gl.getUniformLocation(prog, 'uViewProj');
        this.uSunDir = gl.getUniformLocation(prog, 'uSunDir');
        this.uWarmTint = gl.getUniformLocation(prog, 'uWarmTint');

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

    addStructure3D(batch, s, def, elapsed, activeRiders, goldenHour, alpha = 1) {
      const w = (s.rotation % 2 === 0) ? def.w : def.h;
      const h = (s.rotation % 2 === 0) ? def.h : def.w;
      const x0 = s.x, y0 = s.y;
      const cx = x0 + w * 0.5, cy = y0 + h * 0.5;
      const tier = s.tier || 1;
      const tAcc = TIER_ACCENTS[(tier - 1) % TIER_ACCENTS.length];
      const prim = def.swatch || def.color || '#4ade80';

      const addRider = (rider, fx, fy, zBase, yaw, scaleMul = 1.14) => {
        const coat = DOG_COATS[rider.coatIdx % DOG_COATS.length];
        const accent = DOG_ACCENTS[rider.coatIdx % DOG_ACCENTS.length];
        const sc = (rider.dogSize === 'SMALL' ? 0.84 : 1.14) * scaleMul;
        batch.addDog(fx, fy, zBase, yaw, coat, accent, sc, rider.animPhase || 0, elapsed, false, true, goldenHour);
      };

      switch (s.type) {
        case 'WATER_BOWL': {
          batch.addBox(cx, cy, 0, w - 0.14, h - 0.14, 0.05, '#94a3b8', { topColor: '#cbd5e1', alpha });
          batch.addCylinder(cx, cy, 0.04, 0.28, 0.30, 0.16, 8, '#cbd5e1', '#e2e8f0', 0, alpha);
          batch.addCylinder(cx, cy, 0.16, 0.22, 0.22, 0.05, 8, '#0284c7', '#38bdf8', 0, alpha);
          break;
        }
        case 'BENCH': {
          batch.addBox(cx, cy, 0.08, w * 0.78, h * 0.42, 0.14, '#78350f', { topColor: '#a16207', alpha });
          batch.addBox(cx, cy - h * 0.16, 0.20, w * 0.78, 0.10, 0.26, '#92400e', { topColor: '#b45309', alpha });
          break;
        }
        case 'WASTE_STATION':
        case 'POOP_STATION': {
          batch.addBox(cx, cy, 0, 0.42, 0.42, 0.56, '#15803d', { topColor: '#22c55e', alpha });
          batch.addBox(cx, cy, 0.56, 0.22, 0.18, 0.32, '#ef4444', { topColor: '#f87171', alpha });
          break;
        }
        case 'SHADE_GAZEBO': {
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.14, '#92400e', { topColor: '#d97706', alpha });
          for (const [px, py] of [[0.2, 0.2], [w - 0.2, 0.2], [0.2, h - 0.2], [w - 0.2, h - 0.2]]) {
            batch.addCylinder(x0 + px, y0 + py, 0.14, 0.05, 0.05, 1.05, 5, '#78350f', '#78350f', 0, alpha);
          }
          batch.addCone(cx, cy, 1.16, Math.min(w, h) * 0.62, 0.62, 4, '#22c55e', '#4ade80', Math.PI * 0.25, alpha);
          break;
        }
        case 'AGILITY_RAMP': {
          const peak = 0.78 + tier * 0.08;
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.10, '#64748b', { topColor: '#cbd5e1', alpha });
          batch.addBox(x0 + w * 0.28, cy, 0.12, w * 0.44, h * 0.54, 0.14, '#d97706', { topColor: '#fde68a', tilt: 0.42, alpha });
          batch.addBox(x0 + w * 0.72, cy, 0.12, w * 0.44, h * 0.54, 0.14, '#b45309', { topColor: '#fde68a', tilt: -0.42, alpha });
          batch.addBox(cx, cy, peak - 0.10, 0.46, h * 0.56, 0.14, prim, { topColor: '#fde68a', alpha });
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.75 + idx * 0.5) % 1;
              const rx = x0 + 0.24 + ph * (w - 0.48);
              const rz = 0.20 + Math.sin(ph * Math.PI) * (peak - 0.14);
              addRider(r, rx, cy, rz, 0, 1.06);
            });
          }
          break;
        }
        case 'WEAVE_POLES': {
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.08, '#0284c7', { topColor: '#bae6fd', alpha });
          const count = 4;
          for (let i = 0; i < count; i++) {
            const f = (i + 0.5) / count;
            const px = w >= h ? x0 + 0.2 + f * (w - 0.4) : cx;
            const py = w >= h ? cy : y0 + 0.2 + f * (h - 0.4);
            batch.addCylinder(px, py, 0.08, 0.045, 0.045, 0.88, 5, i % 2 === 0 ? '#0284c7' : '#f4b942', '#ffffff', 0, alpha);
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 2).forEach((r, idx) => {
              const ph = (elapsed * 0.85 + idx * 0.5) % 1;
              const rx = x0 + 0.24 + ph * (w - 0.48);
              const ry = cy + Math.sin(ph * Math.PI * 4) * 0.22;
              addRider(r, rx, ry, 0.10, Math.cos(ph * Math.PI * 4) * 0.6, 1.04);
            });
          }
          break;
        }
        case 'BALL_LAUNCHER': {
          batch.addBox(cx, cy, 0, 0.68, 0.68, 0.36, '#334155', { topColor: '#64748b', alpha });
          batch.addCylinder(cx, cy, 0.36, 0.18, 0.26, 0.42, 6, prim, '#fde047', elapsed * 0.6, alpha);
          const bp = (elapsed * 1.6) % 1;
          batch.addCylinder(cx + bp * 0.55, cy, 0.68 + Math.sin(bp * Math.PI) * 0.72, 0.08, 0.08, 0.10, 6, '#a3e635', '#bef264');
          if (alpha > 0.9 && activeRiders.length > 0) {
            const leap = Math.abs(Math.sin(elapsed * 4.2)) * 0.24;
            addRider(activeRiders[0], cx + 0.35, cy + 0.22, 0.06 + leap, Math.PI, 1.06);
          }
          break;
        }
        case 'SPLASH_PAD': {
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.12, '#0369a1', { topColor: '#38bdf8', alpha });
          for (const [nx, ny] of [[0.3, 0.3], [w - 0.3, 0.3], [0.3, h - 0.3], [w - 0.3, h - 0.3]]) {
            const jetH = 0.45 + Math.abs(Math.sin(elapsed * 5 + nx)) * 0.35;
            batch.addCylinder(x0 + nx, y0 + ny, 0.12, 0.05, 0.09, jetH, 6, '#7dd3fc', '#e0f2fe', 0, 0.85 * alpha);
          }
          if (alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 3).forEach((r, idx) => {
              const a = elapsed * 1.4 + idx * 2.1;
              const rx = cx + Math.cos(a) * (w * 0.24);
              const ry = cy + Math.sin(a) * (h * 0.24);
              addRider(r, rx, ry, 0.14 + Math.abs(Math.sin(elapsed * 5 + idx)) * 0.12, a + 1.5, 1.06);
            });
          }
          break;
        }
        case 'PUPPY_SLIDE': {
          const towerH = 1.48 + tier * 0.10;
          const chuteCols = ['#f97316', '#ec4899', '#38bdf8', '#a855f7', '#f4b942'];
          const chuteCol = chuteCols[(tier - 1) % chuteCols.length];
          batch.addBox(cx, cy, 0, w - 0.14, h - 0.14, 0.14, '#94a3b8', { topColor: '#e2e8f0', alpha });
          batch.addBox(x0 + 0.54, y0 + 0.52, 0.14, 0.80, 0.78, towerH - 0.14, '#d97706', { topColor: '#fde68a', alpha });
          batch.addCone(x0 + 0.54, y0 + 0.52, towerH + 0.38, 0.64, 0.46, 4, '#ef4444', '#fbf7ee', Math.PI * 0.25, alpha);
          for (const [px, py] of [[0.22, 0.22], [0.84, 0.22], [0.22, 0.82], [0.84, 0.82]]) {
            batch.addCylinder(x0 + px, y0 + py, towerH, 0.045, 0.045, 0.40, 5, '#78350f', '#78350f', 0, alpha);
          }
          const slidePt = (f) => {
            const ang = -0.85 + f * 4.15;
            return [
              x0 + w * 0.56 + Math.cos(ang) * (w * 0.28),
              y0 + h * 0.52 + Math.sin(ang) * (h * 0.34),
              towerH * (1 - f) + 0.20
            ];
          };
          const steps = 16;
          for (let i = 0; i < steps; i++) {
            const [ax, ay, az] = slidePt(i / steps);
            const [bx, by, bz] = slidePt((i + 1) / steps);
            const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
            const yaw = Math.atan2(by - ay, bx - ax);
            const segLen = Math.hypot(bx - ax, by - ay) + 0.08;
            batch.addBox(mx, my, mz - 0.08, segLen, 0.42, 0.14, chuteCol, { yaw, topColor: '#fde047', alpha });
            if (i % 4 === 2) {
              batch.addCylinder(mx, my, 0.14, 0.045, 0.045, Math.max(0.08, mz - 0.18), 5, '#64748b', '#94a3b8', 0, alpha);
            }
          }
          const [exX, exY] = slidePt(1);
          batch.addBox(exX, exY, 0.14, 0.68, 0.68, 0.06, '#22c55e', { topColor: '#4ade80', alpha });
          if (!s.isBroken && alpha > 0.9 && activeRiders.length > 0) {
            activeRiders.slice(0, 4).forEach((rider, idx) => {
              const f = (elapsed * 0.42 + idx / Math.min(4, activeRiders.length) + s.x * 0.17) % 1;
              const [rx, ry, rz] = slidePt(f);
              const [nx, ny] = slidePt(Math.min(1, f + 0.05));
              addRider(rider, rx, ry, rz + 0.08, Math.atan2(ny - ry, nx - rx), 1.15);
            });
          }
          break;
        }
        case 'BARK_CAROUSEL': {
          const deckH = 0.28;
          const canopyBottom = 1.96;
          const canopyTop = 2.72 + tier * 0.08;
          const orbitR = Math.min(w, h) * 0.34;
          const spin = s.isBroken ? 0 : elapsed * 1.15 + s.x;

          batch.addCylinder(cx, cy, 0, Math.min(w, h) * 0.48, Math.min(w, h) * 0.47, deckH, 10, '#d97706', '#fde68a', spin * 0.5, alpha);
          batch.addCylinder(cx, cy, deckH, Math.min(w, h) * 0.36, Math.min(w, h) * 0.36, 0.03, 10, '#dc2626', '#ef4444', spin * 0.5, alpha);
          batch.addCylinder(cx, cy, deckH, 0.24, 0.20, canopyBottom - deckH, 8, '#d97706', '#f4b942', spin, alpha);

          const seatCols = ['#ef4444', '#38bdf8', '#4ade80', '#a855f7', '#f97316', '#ec4899'];
          for (let i = 0; i < 6; i++) {
            const ang = spin + (i * Math.PI * 2) / 6;
            const sx = cx + Math.cos(ang) * orbitR;
            const sy = cy + Math.sin(ang) * orbitR;
            const bob = s.isBroken ? 0 : 0.16 * Math.sin(elapsed * 3.6 + i * 1.1);
            const seatZ = deckH + 0.38 + bob;
            batch.addCylinder(sx, sy, deckH, 0.035, 0.035, canopyBottom - deckH, 5, '#f4b942', '#fde047', 0, alpha);
            batch.addBox(sx, sy, seatZ, 0.44, 0.24, 0.14, seatCols[i], { yaw: ang + Math.PI * 0.5, topColor: '#fbf7ee', alpha });
            if (alpha > 0.9 && activeRiders[i]) {
              addRider(activeRiders[i], sx, sy, seatZ + 0.14, ang + Math.PI * 0.5, 1.15);
            }
          }

          batch.addCylinder(cx, cy, canopyBottom, Math.min(w, h) * 0.49, Math.min(w, h) * 0.49, 0.14, 12, '#dc2626', '#fef3c7', spin * 0.25, alpha);
          batch.addCone(cx, cy, canopyBottom + 0.14, Math.min(w, h) * 0.49, canopyTop - canopyBottom - 0.14, 12, '#ef4444', '#fbf7ee', spin * 0.25, alpha);
          batch.addCylinder(cx, cy, canopyTop, 0.055, 0.02, 0.36, 6, '#f4b942', '#fef08a', 0, alpha);
          break;
        }
        case 'SPLASH_FLUME': {
          const flumeH = 1.48 + tier * 0.09;
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.24, '#94a3b8', { topColor: '#cbd5e1', alpha });
          batch.addBox(cx, cy, 0.22, w - 0.32, h - 0.32, 0.06, '#0284c7', { topColor: '#38bdf8', alpha });
          batch.addBox(x0 + 0.54, y0 + 0.52, 0.24, 0.78, 0.74, flumeH - 0.24, '#78350f', { topColor: '#92400e', alpha });
          batch.addCone(x0 + 0.54, y0 + 0.52, flumeH + 0.38, 0.62, 0.44, 4, '#0ea5e9', '#38bdf8', Math.PI * 0.25, alpha);
          for (const [px, py] of [[0.22, 0.22], [0.84, 0.22], [0.22, 0.82], [0.84, 0.82]]) {
            batch.addCylinder(x0 + px, y0 + py, flumeH, 0.04, 0.04, 0.40, 5, '#5c280b', '#5c280b', 0, alpha);
          }
          const flumePt = (f) => [
            x0 + 0.62 + f * (w - 1.18) + Math.sin(f * Math.PI) * 0.38,
            y0 + 0.52 + f * (h - 1.00) - Math.sin(f * Math.PI) * 0.24,
            flumeH * (1 - f * f) + 0.28
          ];
          const segs = 14;
          for (let i = 0; i < segs; i++) {
            const [ax, ay, az] = flumePt(i / segs);
            const [bx, by, bz] = flumePt((i + 1) / segs);
            const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
            const yaw = Math.atan2(by - ay, bx - ax);
            const segLen = Math.hypot(bx - ax, by - ay) + 0.08;
            batch.addBox(mx, my, mz - 0.08, segLen, 0.46, 0.14, '#0369a1', { yaw, topColor: '#38bdf8', alpha });
          }
          if (!s.isBroken && alpha > 0.9) {
            if (activeRiders.length > 0) {
              activeRiders.slice(0, 3).forEach((rider, idx) => {
                const f = (elapsed * 0.50 + idx / Math.min(3, activeRiders.length) + s.y * 0.19) % 1;
                const [rx, ry, rz] = flumePt(f);
                const [nx, ny] = flumePt(Math.min(1, f + 0.05));
                batch.addCylinder(rx, ry, rz + 0.04, 0.26, 0.26, 0.11, 8, '#eab308', '#fde047', 0, alpha);
                addRider(rider, rx, ry, rz + 0.14, Math.atan2(ny - ry, nx - rx), 1.12);
              });
            } else {
              const [endX, endY] = flumePt(1);
              batch.addCylinder(endX, endY, 0.26 + Math.sin(elapsed * 2.5) * 0.04, 0.25, 0.25, 0.10, 8, '#eab308', '#fde047', 0, alpha);
            }
          }
          break;
        }
        case 'PAW_COASTER': {
          const rx = w * 0.40, ry = h * 0.37;
          batch.addBox(cx, cy, 0, w - 0.12, h - 0.12, 0.16, '#334155', { topColor: '#475569', alpha });
          batch.addBox(x0 + 0.56, y0 + 0.48, 0.16, 0.82, 0.64, 0.64, '#ef4444', { topColor: '#fde68a', alpha });
          batch.addCone(x0 + 0.56, y0 + 0.48, 0.80, 0.62, 0.36, 4, tAcc, '#fbf7ee', Math.PI * 0.25, alpha);

          const trackPt = (ang) => [
            cx + Math.cos(ang) * rx,
            cy + Math.sin(ang) * ry,
            0.56 + 0.64 * ((Math.sin(ang * 2) + 1) * 0.5) + tier * 0.07
          ];
          const railCols = ['#ef4444', '#f97316', '#0ea5e9', '#a855f7', '#f4b942'];
          const railCol = railCols[(tier - 1) % railCols.length];
          const steps = 28;
          for (let i = 0; i < steps; i++) {
            const a0 = (i / steps) * Math.PI * 2;
            const a1 = ((i + 1) / steps) * Math.PI * 2;
            const [ax, ay, az] = trackPt(a0);
            const [bx, by, bz] = trackPt(a1);
            if (i % 3 === 0) {
              batch.addCylinder(ax, ay, 0.16, 0.055, 0.045, Math.max(0.1, az - 0.18), 5, '#94a3b8', '#cbd5e1', 0, alpha);
            }
            const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5, mz = (az + bz) * 0.5;
            const yaw = Math.atan2(by - ay, bx - ax);
            const segLen = Math.hypot(bx - ax, by - ay) + 0.06;
            batch.addBox(mx, my, mz - 0.06, segLen, 0.26, 0.10, railCol, { yaw, topColor: '#f8fafc', alpha });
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
                batch.addBox(tx, ty, tz + 0.04, cIdx === 0 ? 0.52 : 0.44, 0.34, 0.20, carCols[cIdx], { yaw, topColor: '#1e293b', alpha });
                const rider = activeRiders[t * 3 + cIdx];
                if (rider) addRider(rider, tx, ty, tz + 0.20, yaw, 1.12);
              }
            }
          }
          break;
        }
        default: {
          // Shops & Cafes (Treat Stand, Coffee Cart, Wash Spa)
          batch.addBox(cx, cy, 0, w - 0.14, h - 0.14, 0.14, '#64748b', { topColor: '#cbd5e1', alpha });
          batch.addBox(cx, cy, 0.14, w - 0.28, h - 0.28, 0.78, prim, { topColor: '#fbf7ee', alpha });
          batch.addCone(cx, cy, 0.92, Math.min(w, h) * 0.58, 0.44, 4, tAcc, '#fbf7ee', Math.PI * 0.25, alpha);
          break;
        }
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

      const paddockLookup = new Map();
      for (const pad of park.paddocks || []) {
        for (const tk of pad.tiles) paddockLookup.set(tk, pad.rule);
      }

      // 1. Floating Sculpted 3D Diorama Island Earth Cliffs & Owned Grass/Path Tiles
      const isRoof = park.parkId === 'DOWNTOWN_ROOFTOP';
      for (const plot of park.ownedPlots) {
        const x0 = plot.px * 12, y0 = plot.py * 12;
        // Deep sculpted earth / concrete cliff slab underneath each owned plot
        batch.addBox(x0 + 6, y0 + 6, -1.35, 12, 12, 1.33, isRoof ? '#475569' : '#6b4f35', {
          topColor: isRoof ? '#64748b' : '#533c27'
        });
        // Lower tapered rocky skirt layer
        batch.addBox(x0 + 6, y0 + 6, -1.85, 11.4, 11.4, 0.50, isRoof ? '#334155' : '#4a3525');

        for (let tx = x0; tx < x0 + 12; tx++) {
          for (let ty = y0; ty < y0 + 12; ty++) {
            const tk = `${tx},${ty}`;
            const pathTier = park.pathTiles[tk];
            const padRule = paddockLookup.get(tk);
            const checker = (tx + ty) % 2 === 0;
            let topCol = checker ? (theme.grassLight || theme.grassA) : (theme.grassDark || theme.grassB);
            let height = 0.03;
            if (pathTier) {
              const pCols = ['#c2a173', '#d1d5db', '#b45309', '#94a3b8', '#f1ece1'];
              topCol = pCols[(pathTier - 1) % pCols.length];
              height = 0.06;
            } else if (padRule) {
              topCol = padRule === 'SMALL_ONLY' ? '#6eb883' : padRule === 'LARGE_ONLY' ? '#81ad68' : '#5fa876';
            }
            const tRgb = hexToRgb(topCol);
            const z = height;
            batch.pushQuad([tx, ty, z], [tx + 1, ty, z], [tx + 1, ty + 1, z], [tx, ty + 1, z], tRgb, 1);
          }
        }
      }

      // 2. Adjacent Locked Expansion Plots & Decorative Low-Poly 3D Perimeter Trees
      const showExpand = state.activeTab === 'land' && state.dockExpanded && !state.isPhotoMode;
      for (let px = 0; px < 3; px++) {
        for (let py = 0; py < 3; py++) {
          if (park.ownedPlots.some((p) => p.px === px && p.py === py)) continue;
          const adj = park.ownedPlots.some((p) => Math.abs(p.px - px) + Math.abs(p.py - py) === 1);
          const x0 = px * 12, y0 = py * 12;
          const colHex = showExpand && adj ? '#f4b942' : adj ? '#1a3829' : '#10241b';
          const alpha = showExpand && adj ? 0.36 : adj ? 0.45 : 0.22;
          trans.pushQuad([x0, y0, -0.04], [x0 + 12, y0, -0.04], [x0 + 12, y0 + 12, -0.04], [x0, y0 + 12, -0.04], hexToRgb(colHex), alpha);

          if (adj && !isRoof) {
            const sway = Math.sin(elapsed * 1.4 + px * 1.7 + py * 2.3);
            const treeCol = park.parkId === 'LAKESIDE_RETREAT' ? '#15803d' : '#2d7a4d';
            batch.addTree(x0 + 2.4, y0 + 2.6, 1.08, treeCol, sway, goldenHour);
            batch.addTree(x0 + 9.4, y0 + 3.2, 0.90, '#3a8f5c', -sway, goldenHour);
            batch.addTree(x0 + 5.8, y0 + 8.8, 1.15, treeCol, sway * 0.6, goldenHour);
          }
        }
      }

      // 3. Entrance Gate Archway (Full 3D)
      const ent = park.entranceTile;
      batch.addBox(ent.x + 0.14, ent.y + 0.5, 0, 0.18, 0.18, 1.05, '#78350f', { topColor: '#b45309' });
      batch.addBox(ent.x + 0.86, ent.y + 0.5, 0, 0.18, 0.18, 1.05, '#78350f', { topColor: '#b45309' });
      batch.addBox(ent.x + 0.5, ent.y + 0.5, 0.96, 1.02, 0.24, 0.24, '#f4b942', { topColor: '#fde68a' });

      // 4. 3D Fences & Gates
      const fenceCols = ['#a16207', '#78350f', '#cbd5e1', '#475569', '#f4b942'];
      for (const seg of Object.values(park.fences || {})) {
        const col = fenceCols[(seg.tier - 1) % fenceCols.length];
        const h = 0.52 + (seg.tier - 1) * 0.05;
        if (seg.horizontal) {
          batch.addBox(seg.x, seg.y, 0, 0.10, 0.10, h, col);
          batch.addBox(seg.x + 1, seg.y, 0, 0.10, 0.10, h, col);
          if (!seg.isGate) {
            batch.addBox(seg.x + 0.5, seg.y, h * 0.28, 0.96, 0.06, 0.08, col);
            batch.addBox(seg.x + 0.5, seg.y, h * 0.70, 0.96, 0.06, 0.08, col);
          } else {
            batch.addBox(seg.x + 0.5, seg.y, h * 0.88, 0.96, 0.09, 0.10, '#f4b942', { topColor: '#fde68a' });
          }
        } else {
          batch.addBox(seg.x, seg.y, 0, 0.10, 0.10, h, col);
          batch.addBox(seg.x, seg.y + 1, 0, 0.10, 0.10, h, col);
          if (!seg.isGate) {
            batch.addBox(seg.x, seg.y + 0.5, h * 0.28, 0.06, 0.96, 0.08, col);
            batch.addBox(seg.x, seg.y + 0.5, h * 0.70, 0.06, 0.96, 0.08, col);
          } else {
            batch.addBox(seg.x, seg.y + 0.5, h * 0.88, 0.09, 0.96, 0.10, '#f4b942', { topColor: '#fde68a' });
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

      // 6. All 3D Structures (with Visible Riding 3D Dogs!)
      for (const s of park.structures) {
        const def = catalog.STRUCTURES[s.type];
        if (!def) continue;
        const moving = state.tool.kind === 'relocate' && state.tool.structureId === s.id;
        this.addStructure3D(moving ? trans : batch, s, def, elapsed, ridersByStruct.get(s.id) || [], goldenHour, moving ? 0.65 : 1);
      }

      // 7. 3D Litter Items
      for (const l of park.litter || []) {
        batch.addCylinder(l.fx, l.fy, 0.03, 0.12, 0.05, 0.12, 6, l.isPoop ? '#6b4423' : '#e2e8f0', l.isPoop ? '#78350f' : '#ffffff');
      }

      // 8. Articulated 3D Visitors (Diverse Owners + 3D Dogs)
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
          v.animPhase || 0, elapsed, isRiding, null, goldenHour
        );

        if (!isRiding) {
          const coat = DOG_COATS[(v.coatIdx || 0) % DOG_COATS.length];
          const accent = DOG_ACCENTS[(v.coatIdx || 0) % DOG_ACCENTS.length];
          const dogScale = v.dogSize === 'SMALL' ? 0.82 : 1.15;
          const wp = v.path && v.path.length > 0 ? v.path[0] : null;
          const dogYaw = wp ? Math.atan2(wp.y + 0.5 - v.fy, wp.x + 0.5 - v.fx) : ownerYaw;
          const leapZ = v.activity === 'PLAYING' ? Math.abs(Math.sin((v.animPhase || 0) * 1.4)) * 0.22 : 0;
          const moving = v.activity !== 'DRINKING' && v.activity !== 'RESTING' && !!wp;
          batch.addDog(v.fx, v.fy, leapZ, dogYaw, coat, accent, dogScale, v.animPhase || 0, elapsed, moving, false, goldenHour);
        }
      }

      // 9. Diverse Articulated 3D Staff
      for (const st of park.staff) {
        const roleDef = (catalog.STAFF_ROLES || catalog.STAFF || {})[st.role];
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
          st.animPhase || 0, elapsed, false, st.role, goldenHour
        );
      }

      // Upload and draw WebGL batches
      gl.useProgram(this.prog);
      const vpMat = IsoMath.getGLViewProjMatrix(cam, W, H);
      gl.uniformMatrix4fv(this.uViewProj, false, vpMat);

      if (goldenHour) {
        const sl = Math.hypot(-0.74, -0.42, 0.52);
        gl.uniform3f(this.uSunDir, -0.74 / sl, -0.42 / sl, 0.52 / sl);
        gl.uniform3f(this.uWarmTint, 1.09, 0.98, 0.82);
      } else {
        const sl = Math.hypot(-0.48, -0.36, 0.80);
        gl.uniform3f(this.uSunDir, -0.48 / sl, -0.36 / sl, 0.80 / sl);
        gl.uniform3f(this.uWarmTint, 1.0, 1.0, 1.02);
      }

      const stride = FLOATS_PER_VERT * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
      gl.enableVertexAttribArray(this.locPos);
      gl.enableVertexAttribArray(this.locNorm);
      gl.enableVertexAttribArray(this.locCol);

      // Pass 1: Opaque 3D geometry with depth write ON
      if (batch.vertCount > 0) {
        gl.depthMask(true);
        gl.bufferData(gl.ARRAY_BUFFER, batch.data.subarray(0, batch.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(this.locPos, 3, gl.FLOAT, false, stride, 0);
        gl.vertexAttribPointer(this.locNorm, 3, gl.FLOAT, false, stride, 12);
        gl.vertexAttribPointer(this.locCol, 4, gl.FLOAT, false, stride, 24);
        gl.drawArrays(gl.TRIANGLES, 0, batch.vertCount);
      }

      // Pass 2: Translucent overlays with depth write OFF
      if (trans.vertCount > 0) {
        gl.depthMask(false);
        gl.bufferData(gl.ARRAY_BUFFER, trans.data.subarray(0, trans.vertCount * FLOATS_PER_VERT), gl.DYNAMIC_DRAW);
        gl.vertexAttribPointer(this.locPos, 3, gl.FLOAT, false, stride, 0);
        gl.vertexAttribPointer(this.locNorm, 3, gl.FLOAT, false, stride, 12);
        gl.vertexAttribPointer(this.locCol, 4, gl.FLOAT, false, stride, 24);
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
