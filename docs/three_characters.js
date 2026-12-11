(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  // Realistic, muted outdoor park wardrobe palettes (replaces neon cartoon colors)
  const NATURAL_SHIRTS = [
    '#a34b3c', // Terracotta Rust
    '#385978', // Slate Denim Blue
    '#476b56', // Sage Forest
    '#665378', // Dusty Plum
    '#b8893b', // Ochre Mustard
    '#8c4a58', // Muted Berry
    '#3d6c75', // Deep Coastal Teal
    '#c7bca8', // Oatmeal Knit
    '#4d5c43', // Olive Field
    '#3e4652'  // Charcoal Fleece
  ];

  const NATURAL_JACKETS = [
    '#3e4d3a', // Olive Field Jacket
    '#2d3e52', // Navy Parka
    '#5c4333', // Waxed Canvas Brown
    '#3b4048', // Graphite Windbreaker
    '#6b3838', // Barn Red Chore Coat
    '#4c5f6b', // Slate Softshell
    '#7a684e'  // Khaki Utility Jacket
  ];

  const NATURAL_PANTS = [
    '#2f3f54', // Indigo Denim
    '#40464f', // Charcoal Chino
    '#7d6f5a', // Warm Khaki
    '#3e4a3b', // Olive Utility
    '#252e3d'  // Dark Selvedge
  ];

  const SKIN_TONES = [
    '#4e2d1d', // Deep Espresso
    '#6d3e28', // Rich Mahogany
    '#8f5830', // Warm Chestnut
    '#aa7148', // Caramel Bronze
    '#c48a54', // Golden Olive
    '#d9a67d', // Warm Sand
    '#e8bc96', // Light Peach
    '#f2cfb4'  // Fair Ivory
  ];

  const HAIR_COLORS = [
    '#1b1a1e', // Natural Black
    '#302018', // Dark Espresso
    '#563722', // Chestnut Brown
    '#7a3d22', // Auburn
    '#b89256', // Sandy Blonde
    '#8d9299'  // Salt & Pepper Silver
  ];

  const NATURAL_DOG_COATS = [
    '#b87434', // Warm Golden Amber
    '#dfd0b0', // Cream Retriever
    '#663a1e', // Chocolate Brown
    '#ebe6dc', // Warm Off-White
    '#474f59', // Blue-Gray Merle
    '#945224', // Chestnut Red
    '#c8bfb2', // Silver Fawn
    '#754725'  // Mahogany Brindle
  ];

  const NATURAL_DOG_ACCENTS = [
    '#efe7d8', // Soft Cream
    '#382214', // Dark Espresso
    '#cbbba2', // Warm Tan
    '#2e343d'  // Slate Charcoal
  ];

  function hashStr(str) {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
  }

  function hexToRgbObj(hex) {
    const h = String(hex || '#888888').replace('#', '');
    return {
      r: parseInt(h.slice(0, 2), 16) || 0,
      g: parseInt(h.slice(2, 4), 16) || 0,
      b: parseInt(h.slice(4, 6), 16) || 0
    };
  }

  function mixHex(hexA, hexB, t) {
    const a = hexToRgbObj(hexA);
    const b = hexToRgbObj(hexB);
    const f = Math.max(0, Math.min(1, t));
    const r = Math.round(a.r + (b.r - a.r) * f);
    const g = Math.round(a.g + (b.g - a.g) * f);
    const bl = Math.round(a.b + (b.b - a.b) * f);
    return '#' + [r, g, bl].map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function seededRand(seed) {
    let s = (seed | 0) || 12345;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      return ((s >>> 0) % 10000) / 10000;
    };
  }

  // ---------- PROCEDURAL PBR TEXTURES (MATTE FABRIC, FUR, HAIR, & REALISTIC HUMAN FACES) ----------
  function createSharedAssets(THREE) {
    const cache = {
      faceTextures: new Map(),
      dogCoatTextures: new Map(),
      materials: new Map(),
      geometries: {}
    };

    // 1. Matte Woven Fabric Bump Map (cotton/linen/twill grain)
    const fabCanvas = document.createElement('canvas');
    fabCanvas.width = 128;
    fabCanvas.height = 128;
    const fg = fabCanvas.getContext('2d');
    fg.fillStyle = '#808080';
    fg.fillRect(0, 0, 128, 128);
    const fr = seededRand(401);
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const weave = ((x + y) % 4 === 0) ? 14 : -12;
        const n = Math.round((fr() - 0.5) * 18);
        const v = Math.max(40, Math.min(220, 128 + weave + n));
        fg.fillStyle = `rgb(${v},${v},${v})`;
        fg.fillRect(x, y, 2, 2);
      }
    }
    const fabricBump = new THREE.CanvasTexture(fabCanvas);
    fabricBump.wrapS = fabricBump.wrapT = THREE.RepeatWrapping;
    fabricBump.repeat.set(3, 3);

    // 2. Canine Directional Fur Bump Map (fine overlapping hair strokes)
    const furCanvas = document.createElement('canvas');
    furCanvas.width = 128;
    furCanvas.height = 128;
    const cg = furCanvas.getContext('2d');
    cg.fillStyle = '#7e7e7e';
    cg.fillRect(0, 0, 128, 128);
    const cr = seededRand(808);
    for (let i = 0; i < 1400; i++) {
      const x = cr() * 128;
      const y = cr() * 128;
      const len = 5 + cr() * 9;
      const v = cr() > 0.5 ? 165 + Math.floor(cr() * 55) : 70 + Math.floor(cr() * 45);
      cg.strokeStyle = `rgba(${v},${v},${v},0.48)`;
      cg.lineWidth = 0.9 + cr() * 0.9;
      cg.beginPath();
      cg.moveTo(x, y);
      cg.lineTo(x + (cr() - 0.5) * 2.2, y + len);
      cg.stroke();
    }
    const furBump = new THREE.CanvasTexture(furCanvas);
    furBump.wrapS = furBump.wrapT = THREE.RepeatWrapping;
    furBump.repeat.set(2.5, 2.5);

    // 3. Hair Strand Bump Map
    const hairCanvas = document.createElement('canvas');
    hairCanvas.width = 128;
    hairCanvas.height = 128;
    const hg = hairCanvas.getContext('2d');
    hg.fillStyle = '#808080';
    hg.fillRect(0, 0, 128, 128);
    const hr = seededRand(909);
    for (let i = 0; i < 520; i++) {
      const x = hr() * 128;
      const v = hr() > 0.5 ? 175 : 85;
      hg.strokeStyle = `rgba(${v},${v},${v},0.42)`;
      hg.lineWidth = 1.2;
      hg.beginPath();
      hg.moveTo(x, 0);
      hg.lineTo(x + (hr() - 0.5) * 6, 128);
      hg.stroke();
    }
    const hairBump = new THREE.CanvasTexture(hairCanvas);
    hairBump.wrapS = hairBump.wrapT = THREE.RepeatWrapping;
    hairBump.repeat.set(2, 2);

    // 4. Realistic Painted Human Face Texture (ZERO bulging white eyeballs, soft natural features)
    function getFaceTexture(skinHex, hairHex, hasBeard, seed) {
      const key = `${skinHex}_${hairHex}_${hasBeard ? 1 : 0}_${seed % 3}`;
      if (cache.faceTextures.has(key)) return cache.faceTextures.get(key);

      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');

      // Base warm matte skin
      g.fillStyle = skinHex;
      g.fillRect(0, 0, 256, 256);

      // Subtle vertical skin warmth gradient (slightly warmer cheeks, cooler jaw/temple shadow)
      const grad = g.createLinearGradient(0, 40, 0, 220);
      grad.addColorStop(0, 'rgba(255,245,235,0.06)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.0)');
      grad.addColorStop(1, 'rgba(35,18,12,0.12)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);

      // Note: On Three.js SphereGeometry rotated so u=0.5 faces +Z (front of face):
      // u = 0.5 (x = 128) is exact nose centerline; y = 128 is eye/bridge midline.
      const cx = 128;
      const eyeY = 122;
      const eyeSep = 16;

      // Subtle soft orbital/brow shading (recesses eyes naturally without dark raccoon circles)
      const browShade = mixHex(skinHex, '#2b160d', 0.24);
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSep;
        const rg = g.createRadialGradient(ex, eyeY - 2, 1, ex, eyeY - 1, 12);
        rg.addColorStop(0, browShade + '44');
        rg.addColorStop(1, browShade + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(ex, eyeY - 1, 12, 0, Math.PI * 2);
        g.fill();
      }

      // Subtle warm cheek blush
      const cheekCol = mixHex(skinHex, '#c96256', 0.28);
      for (const s of [-1, 1]) {
        const chx = cx + s * 22;
        const chy = eyeY + 18;
        const rg = g.createRadialGradient(chx, chy, 1, chx, chy, 13);
        rg.addColorStop(0, cheekCol + '3d');
        rg.addColorStop(1, cheekCol + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.arc(chx, chy, 13, 0, Math.PI * 2);
        g.fill();
      }

      // Natural eyebrows (gentle arch matched to hair color)
      g.strokeStyle = mixHex(hairHex, '#211712', 0.35);
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSep;
        g.beginPath();
        g.moveTo(ex - s * 7.5, eyeY - 9.5);
        g.quadraticCurveTo(ex + s * 0.5, eyeY - 12.2, ex + s * 7.5, eyeY - 8.8);
        g.stroke();
      }

      // Natural, realistic understated eyes (soft eyelid crease + warm iris + subtle off-white corner, NO creepy staring spheres)
      const irisPalette = ['#3b2718', '#4d3a24', '#394b54'];
      const irisCol = irisPalette[seed % irisPalette.length];
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSep;

        // Soft warm off-white almond sclera (toned down so it NEVER glows stark white)
        g.fillStyle = mixHex('#e9e2d8', skinHex, 0.22);
        g.beginPath();
        g.ellipse(ex, eyeY, 5.4, 3.1, 0, 0, Math.PI * 2);
        g.fill();

        // Warm iris
        g.fillStyle = irisCol;
        g.beginPath();
        g.arc(ex, eyeY + 0.2, 2.8, 0, Math.PI * 2);
        g.fill();

        // Soft dark pupil center
        g.fillStyle = '#181414';
        g.beginPath();
        g.arc(ex, eyeY + 0.2, 1.45, 0, Math.PI * 2);
        g.fill();

        // Tiny subtle natural eye reflection
        g.fillStyle = 'rgba(255,252,245,0.68)';
        g.beginPath();
        g.arc(ex - 0.9, eyeY - 0.8, 0.75, 0, Math.PI * 2);
        g.fill();

        // Relaxed upper lash/eyelid line (gives natural warmth & prevents wide-eyed stare)
        g.strokeStyle = '#241a16';
        g.lineWidth = 1.9;
        g.beginPath();
        g.moveTo(ex - 5.8, eyeY + 0.2);
        g.quadraticCurveTo(ex, eyeY - 4.4, ex + 5.8, eyeY + 0.4);
        g.stroke();

        // Faint upper eyelid fold
        g.strokeStyle = mixHex(skinHex, '#2c170f', 0.32);
        g.lineWidth = 0.9;
        g.beginPath();
        g.moveTo(ex - 4.8, eyeY - 3.6);
        g.quadraticCurveTo(ex, eyeY - 6.0, ex + 4.8, eyeY - 3.4);
        g.stroke();
      }

      // Subtle nose underside shadow (pairs with sculpted 3D nose bridge)
      g.fillStyle = mixHex(skinHex, '#2e160d', 0.30) + '66';
      g.beginPath();
      g.ellipse(cx, eyeY + 18, 4.2, 1.9, 0, 0, Math.PI * 2);
      g.fill();

      // Groomed beard/stubble shading (if enabled)
      if (hasBeard) {
        const beardGrad = g.createRadialGradient(cx, eyeY + 38, 6, cx, eyeY + 34, 34);
        beardGrad.addColorStop(0, hairHex + 'e0');
        beardGrad.addColorStop(0.75, hairHex + 'b8');
        beardGrad.addColorStop(1, hairHex + '00');
        g.fillStyle = beardGrad;
        g.beginPath();
        g.ellipse(cx, eyeY + 36, 30, 22, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Subtle natural relaxed mouth (soft muted lip tone, gentle smile)
      const lipCol = mixHex(skinHex, '#8f4747', 0.44);
      g.strokeStyle = lipCol;
      g.lineWidth = 2.1;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - 7.5, eyeY + 29);
      g.quadraticCurveTo(cx, eyeY + 32.5, cx + 7.5, eyeY + 29);
      g.stroke();

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      cache.faceTextures.set(key, tex);
      return tex;
    }

    // 5. Realistic Matte Canine Coat Texture (subtle hair-direction mottled fur + optional saddle/belly)
    function getDogCoatTexture(coatHex, accentHex, pattern) {
      const key = `${coatHex}_${accentHex}_${pattern}`;
      if (cache.dogCoatTextures.has(key)) return cache.dogCoatTextures.get(key);

      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = coatHex;
      g.fillRect(0, 0, 256, 256);

      const coatDark = mixHex(coatHex, '#1c120b', 0.24);
      const coatLight = mixHex(coatHex, '#f8f1e5', 0.22);

      // Subtle dorsal-to-ventral realistic coat countershading (darker spine, softer pale belly)
      if (pattern === 'saddle' || pattern === 'husky' || pattern === 'cream_belly') {
        const ventralCol = pattern === 'husky' ? '#f2ece2' : accentHex;
        const grad = g.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, coatDark);
        grad.addColorStop(0.32, coatHex);
        grad.addColorStop(0.68, coatHex);
        grad.addColorStop(0.92, ventralCol);
        grad.addColorStop(1.0, ventralCol);
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 256);
      }

      if (pattern === 'saddle') {
        g.fillStyle = mixHex(coatHex, '#1e1610', 0.56);
        g.beginPath();
        g.ellipse(128, 72, 74, 48, 0, 0, Math.PI * 2);
        g.fill();
      } else if (pattern === 'spots') {
        const sr = seededRand(hashStr(key));
        g.fillStyle = mixHex(accentHex, '#2a221c', 0.55);
        for (let i = 0; i < 16; i++) {
          g.beginPath();
          g.ellipse(24 + sr() * 208, 24 + sr() * 190, 9 + sr() * 14, 7 + sr() * 12, sr() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      }

      // Fine directional fur strokes across entire coat
      const r = seededRand(hashStr(key) + 17);
      for (let i = 0; i < 1800; i++) {
        const x = r() * 256;
        const y = r() * 256;
        const len = 6 + r() * 11;
        g.strokeStyle = r() > 0.48 ? coatLight + '40' : coatDark + '38';
        g.lineWidth = 1.0 + r() * 0.9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 3, y + len);
        g.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      cache.dogCoatTextures.set(key, tex);
      return tex;
    }

    function getMat(key, factory) {
      let m = cache.materials.get(key);
      if (!m) {
        m = factory();
        cache.materials.set(key, m);
      }
      return m;
    }

    function getClothMat(hex, roughness = 0.90) {
      return getMat(`cloth_${hex}_${roughness}`, () => new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness,
        metalness: 0.0,
        bumpMap: fabricBump,
        bumpScale: 0.006
      }));
    }

    function getSkinMat(hex) {
      return getMat(`skin_${hex}`, () => new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.76,
        metalness: 0.0
      }));
    }

    function getFaceMat(skinHex, hairHex, hasBeard, seed) {
      const key = `face_${skinHex}_${hairHex}_${hasBeard ? 1 : 0}_${seed % 3}`;
      return getMat(key, () => new THREE.MeshStandardMaterial({
        map: getFaceTexture(skinHex, hairHex, hasBeard, seed),
        roughness: 0.78,
        metalness: 0.0
      }));
    }

    function getHairMat(hex) {
      return getMat(`hair_${hex}`, () => new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.84,
        metalness: 0.02,
        bumpMap: hairBump,
        bumpScale: 0.007
      }));
    }

    function getFurMat(coatHex, accentHex, pattern = 'solid') {
      const key = `fur_${coatHex}_${accentHex}_${pattern}`;
      return getMat(key, () => new THREE.MeshStandardMaterial({
        map: getDogCoatTexture(coatHex, accentHex, pattern),
        roughness: 0.92,
        metalness: 0.0,
        bumpMap: furBump,
        bumpScale: 0.011
      }));
    }

    function getLeatherMat(hex) {
      return getMat(`leather_${hex}`, () => new THREE.MeshStandardMaterial({
        color: new THREE.Color(hex),
        roughness: 0.52,
        metalness: 0.04
      }));
    }

    function getWetNoseMat() {
      return getMat('wet_nose', () => new THREE.MeshStandardMaterial({
        color: new THREE.Color('#191b1f'),
        roughness: 0.18,
        metalness: 0.06
      }));
    }

    function getDogEyeMat() {
      return getMat('dog_eye', () => new THREE.MeshStandardMaterial({
        color: new THREE.Color('#281508'),
        roughness: 0.14,
        metalness: 0.08
      }));
    }

    function getBrassMat() {
      return getMat('brass', () => new THREE.MeshStandardMaterial({
        color: new THREE.Color('#d4a843'),
        roughness: 0.34,
        metalness: 0.72
      }));
    }

    function getSunglassLensMat() {
      return getMat('sunglass_lens', () => new THREE.MeshStandardMaterial({
        color: new THREE.Color('#18202c'),
        roughness: 0.15,
        metalness: 0.35
      }));
    }

    // ---------- SCULPTED ANATOMICAL GEOMETRIES (NON-BUBBLY!) ----------

    // A. Sculpted Human Cranium (proper temples, cheek planes, tapered jawline & chin — NOT a round sphere)
    function buildHumanHeadGeo() {
      const geo = new THREE.SphereGeometry(1, 20, 16);
      // Rotate first so SphereGeometry u=0.5 (+X) faces +Z (forward in rig local space!)
      geo.rotateY(-Math.PI * 0.5);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);

        let rx = 0.072; // Left-right width (temples & cheekbones)
        let ry = 0.094; // Vertical height (crown to chin)
        let rz = 0.081; // Front-back depth (back of skull to face)

        // Taper jaw and chin cleanly below midline (y < 0)
        if (y < 0) {
          const jawT = Math.min(1, -y);
          rx *= (1.0 - jawT * 0.28);
          rz *= (1.0 - jawT * 0.16);
          // Subtle forward chin definition on front face (+Z)
          if (z > 0) {
            rz *= (1.0 + jawT * 0.07);
          }
        } else {
          // Slightly flatter brow & fuller back cranium
          rx *= (1.0 - y * 0.06);
        }

        // Flatten sides of head slightly at temples so it isn't a balloon
        if (Math.abs(x) > 0.65) {
          rx *= 0.96;
        }

        pos.setXYZ(i, x * rx, y * ry, z * rz);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // B. Sculpted Tapered Human Torso (structured shoulders -> tapered waist -> flat jacket hem, flattened front-to-back)
    function buildHumanTorsoGeo() {
      // Lofted multi-ring torso along Y from waist (0) to neck base (0.31)
      const rings = [
        { y: 0.000, wx: 0.104, dz: 0.066 }, // Flat bottom hem
        { y: 0.012, wx: 0.108, dz: 0.069 }, // Lower hem bevel
        { y: 0.085, wx: 0.102, dz: 0.066 }, // Natural waist taper
        { y: 0.185, wx: 0.124, dz: 0.076 }, // Ribcage / chest
        { y: 0.255, wx: 0.144, dz: 0.072 }, // Structured broad shoulders
        { y: 0.292, wx: 0.120, dz: 0.062 }, // Trapezius slope
        { y: 0.308, wx: 0.056, dz: 0.052 }  // Collar base
      ];
      return buildLoftedTube(rings, 14, true, true);
    }

    // C. Sculpted Human Pelvis / Hips (clean waistband transition into legs)
    function buildHumanPelvisGeo() {
      const rings = [
        { y: -0.055, wx: 0.098, dz: 0.064 },
        { y: -0.010, wx: 0.108, dz: 0.070 },
        { y:  0.040, wx: 0.104, dz: 0.067 },
        { y:  0.062, wx: 0.098, dz: 0.063 }
      ];
      return buildLoftedTube(rings, 12, true, true);
    }

    // D. Sculpted Low-Profile Sneaker (flat rubber sole + tapered vamp + ankle collar)
    function buildShoeGeo() {
      const shape = new THREE.Shape();
      // Side profile in (z=length, y=height)
      shape.moveTo(-0.044, 0.0);
      shape.lineTo(0.086, 0.0);
      shape.lineTo(0.090, 0.014);
      shape.quadraticCurveTo(0.084, 0.032, 0.046, 0.038);
      shape.lineTo(0.012, 0.048);
      shape.lineTo(-0.038, 0.046);
      shape.lineTo(-0.046, 0.018);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.056,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2
      });
      geo.translate(0, 0, -0.028);
      // Orient so +Z is forward toe and +Y is up
      geo.rotateY(-Math.PI * 0.5);
      geo.computeVertexNormals();
      return geo;
    }

    // E. Sculpted Continuous Canine Torso (deep brisket -> tucked flank/waist -> muscular croup)
    function buildCanineTorsoGeo(lenMul = 1.0, widMul = 1.0, chestDepth = 1.0) {
      // Built along Z from rump (-0.23) to forechest (+0.23), then mapped cleanly
      const rings = [
        { z: -0.235 * lenMul, yOff:  0.010, rx: 0.046 * widMul, ryTop: 0.044, ryBot: 0.036 }, // Rear croup end
        { z: -0.185 * lenMul, yOff:  0.014, rx: 0.084 * widMul, ryTop: 0.080, ryBot: 0.066 }, // Pelvis / haunches
        { z: -0.105 * lenMul, yOff:  0.018, rx: 0.074 * widMul, ryTop: 0.072, ryBot: 0.052 }, // Tucked waist / flank!
        { z: -0.015 * lenMul, yOff:  0.010, rx: 0.080 * widMul, ryTop: 0.078, ryBot: 0.074 * chestDepth }, // Mid ribcage
        { z:  0.095 * lenMul, yOff: -0.004, rx: 0.092 * widMul, ryTop: 0.088, ryBot: 0.098 * chestDepth }, // Deep athletic brisket!
        { z:  0.185 * lenMul, yOff:  0.006, rx: 0.078 * widMul, ryTop: 0.082, ryBot: 0.078 * chestDepth }, // Shoulders / forechest
        { z:  0.232 * lenMul, yOff:  0.022, rx: 0.048 * widMul, ryTop: 0.048, ryBot: 0.042 }  // Front sternum taper
      ];
      return buildAsymmetricLoftZ(rings, 14);
    }

    // F. Sculpted Canine Cranium (tapered brow & forehead stop, flatter cheeks)
    function buildCanineHeadGeo(widMul = 1.0) {
      const rings = [
        { z: -0.088, yOff:  0.004, rx: 0.042 * widMul, ryTop: 0.042, ryBot: 0.036 },
        { z: -0.045, yOff:  0.008, rx: 0.078 * widMul, ryTop: 0.074, ryBot: 0.056 },
        { z:  0.018, yOff:  0.006, rx: 0.076 * widMul, ryTop: 0.070, ryBot: 0.054 },
        { z:  0.064, yOff: -0.002, rx: 0.058 * widMul, ryTop: 0.048, ryBot: 0.042 },
        { z:  0.088, yOff: -0.008, rx: 0.036 * widMul, ryTop: 0.030, ryBot: 0.026 }
      ];
      return buildAsymmetricLoftZ(rings, 12);
    }

    // G. Sculpted Canine Tapered Wedge Muzzle (flat nasal bridge, realistic lip line — NOT a sphere)
    function buildCanineMuzzleGeo(lenMul = 1.0, widMul = 1.0) {
      const rings = [
        { z: -0.010, yOff:  0.004, rx: 0.052 * widMul, ryTop: 0.038, ryBot: 0.032 },
        { z:  0.042 * lenMul, yOff:  0.001, rx: 0.042 * widMul, ryTop: 0.030, ryBot: 0.027 },
        { z:  0.095 * lenMul, yOff: -0.002, rx: 0.032 * widMul, ryTop: 0.024, ryBot: 0.022 },
        { z:  0.116 * lenMul, yOff: -0.003, rx: 0.022 * widMul, ryTop: 0.018, ryBot: 0.016 }
      ];
      return buildAsymmetricLoftZ(rings, 10);
    }

    // H. Sculpted Flat Triangular Perked Ear Pinna (real canine ear silhouette, NOT a sausage tube!)
    function buildPerkedEarGeo() {
      const shape = new THREE.Shape();
      shape.moveTo(-0.034, 0.0);
      shape.lineTo(0.034, 0.0);
      shape.quadraticCurveTo(0.024, 0.065, 0.004, 0.118);
      shape.quadraticCurveTo(-0.004, 0.122, -0.010, 0.116);
      shape.quadraticCurveTo(-0.028, 0.065, -0.034, 0.0);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2
      });
      geo.translate(0, 0, -0.006);
      geo.computeVertexNormals();
      return geo;
    }

    // I. Sculpted Folded Drop Ear Flap (Lab/Golden/Beagle/Dachshund)
    function buildDropEarGeo() {
      const shape = new THREE.Shape();
      shape.moveTo(-0.028, 0.010);
      shape.lineTo(0.028, 0.010);
      shape.quadraticCurveTo(0.040, -0.045, 0.026, -0.105);
      shape.quadraticCurveTo(0.002, -0.126, -0.024, -0.102);
      shape.quadraticCurveTo(-0.036, -0.045, -0.028, 0.010);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.010,
        bevelEnabled: true,
        bevelThickness: 0.005,
        bevelSize: 0.004,
        bevelSegments: 2
      });
      geo.translate(0, 0, -0.005);
      geo.computeVertexNormals();
      return geo;
    }

    // J. Sculpted Flat-Bottomed Canine Paw
    function buildPawGeo() {
      const geo = new THREE.SphereGeometry(1, 8, 6);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) * 0.028;
        let y = pos.getY(i) * 0.018;
        let z = pos.getZ(i) * 0.036;
        if (y < 0) y *= 0.25; // flat bottom pad
        pos.setXYZ(i, x, y + 0.005, z + 0.012);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // Loft helper along Y (for human torso & pelvis)
    function buildLoftedTube(rings, segs, capBottom, capTop) {
      const positions = [];
      const uvs = [];
      const indices = [];
      const ringCount = rings.length;
      const stride = segs + 1;

      for (let r = 0; r < ringCount; r++) {
        const ring = rings[r];
        const v = r / Math.max(1, ringCount - 1);
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const a = u * Math.PI * 2;
          // Squircle cross-section (power 0.85) so torsos have real chest/back planes instead of balloon circles!
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const sqC = Math.sign(ca) * Math.pow(Math.abs(ca), 0.82);
          const sqS = Math.sign(sa) * Math.pow(Math.abs(sa), 0.82);
          positions.push(sqC * ring.wx, ring.y, sqS * ring.dz);
          uvs.push(u, v);
        }
      }
      for (let r = 0; r < ringCount - 1; r++) {
        for (let s = 0; s < segs; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = (r + 1) * stride + s;
          const d = c + 1;
          indices.push(a, b, d, a, d, c);
        }
      }
      if (capBottom) {
        const centerIdx = positions.length / 3;
        positions.push(0, rings[0].y, 0);
        uvs.push(0.5, 0);
        for (let s = 0; s < segs; s++) {
          indices.push(centerIdx, s + 1, s);
        }
      }
      if (capTop) {
        const centerIdx = positions.length / 3;
        const base = (ringCount - 1) * stride;
        positions.push(0, rings[ringCount - 1].y, 0);
        uvs.push(0.5, 1);
        for (let s = 0; s < segs; s++) {
          indices.push(centerIdx, base + s, base + s + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    // Loft helper along Z with asymmetric top/bottom radii (for realistic canine torsos, heads & muzzles)
    function buildAsymmetricLoftZ(rings, segs) {
      const positions = [];
      const uvs = [];
      const indices = [];
      const ringCount = rings.length;
      const stride = segs + 1;

      for (let r = 0; r < ringCount; r++) {
        const ring = rings[r];
        const u = r / Math.max(1, ringCount - 1);
        for (let s = 0; s <= segs; s++) {
          const v = s / segs;
          const a = v * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const rx = ring.rx;
          const ry = sa >= 0 ? ring.ryTop : ring.ryBot;
          // Gentle anatomical flattening along spine & sides
          const sqC = Math.sign(ca) * Math.pow(Math.abs(ca), 0.88);
          const sqS = Math.sign(sa) * Math.pow(Math.abs(sa), 0.88);
          positions.push(sqC * rx, ring.yOff + sqS * ry, ring.z);
          // Map v so 0.0 is top spine (a=PI/2) and 1.0 is belly (a=3PI/2) for clean dorsal-ventral fur shading!
          const vCoat = 0.5 - 0.5 * sa;
          uvs.push(u, vCoat);
        }
      }
      for (let r = 0; r < ringCount - 1; r++) {
        for (let s = 0; s < segs; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = (r + 1) * stride + s;
          const d = c + 1;
          indices.push(a, d, b, a, c, d);
        }
      }
      // End caps
      const backCenter = positions.length / 3;
      positions.push(0, rings[0].yOff, rings[0].z - 0.008);
      uvs.push(0, 0.5);
      for (let s = 0; s < segs; s++) {
        indices.push(backCenter, s, s + 1);
      }
      const frontCenter = positions.length / 3;
      const lastBase = (ringCount - 1) * stride;
      positions.push(0, rings[ringCount - 1].yOff, rings[ringCount - 1].z + 0.008);
      uvs.push(1, 0.5);
      for (let s = 0; s < segs; s++) {
        indices.push(frontCenter, lastBase + s + 1, lastBase + s);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      return geo;
    }

    cache.geometries.humanHead = buildHumanHeadGeo();
    cache.geometries.humanTorso = buildHumanTorsoGeo();
    cache.geometries.humanPelvis = buildHumanPelvisGeo();
    cache.geometries.shoe = buildShoeGeo();
    cache.geometries.neck = new THREE.CylinderGeometry(0.034, 0.040, 0.082, 10);
    cache.geometries.thigh = new THREE.CylinderGeometry(0.048, 0.037, 0.215, 10);
    cache.geometries.calf = new THREE.CylinderGeometry(0.036, 0.027, 0.210, 10);
    cache.geometries.upperArm = new THREE.CylinderGeometry(0.034, 0.029, 0.165, 9);
    cache.geometries.forearm = new THREE.CylinderGeometry(0.028, 0.022, 0.155, 9);
    cache.geometries.hand = new THREE.BoxGeometry(0.028, 0.048, 0.038);
    cache.geometries.noseBridge = new THREE.ConeGeometry(0.013, 0.032, 4);
    cache.geometries.earFlat = new THREE.BoxGeometry(0.012, 0.028, 0.018);

    cache.geometries.dogPerkedEar = buildPerkedEarGeo();
    cache.geometries.dogDropEar = buildDropEarGeo();
    cache.geometries.dogPaw = buildPawGeo();
    cache.geometries.dogNeck = new THREE.CylinderGeometry(0.048, 0.068, 0.145, 10);
    cache.geometries.dogCollar = new THREE.TorusGeometry(0.064, 0.013, 7, 16);
    cache.geometries.dogTag = new THREE.CylinderGeometry(0.015, 0.015, 0.005, 10);
    cache.geometries.dogUpperLeg = new THREE.CylinderGeometry(0.034, 0.024, 0.135, 8);
    cache.geometries.dogLowerLeg = new THREE.CylinderGeometry(0.023, 0.018, 0.130, 8);
    cache.geometries.dogHindThigh = new THREE.CylinderGeometry(0.046, 0.029, 0.145, 8);
    cache.geometries.dogHindHock = new THREE.CylinderGeometry(0.024, 0.018, 0.125, 8);
    cache.geometries.dogTailSeg = new THREE.CylinderGeometry(0.014, 0.022, 0.095, 7);
    cache.geometries.dogNose = new THREE.BoxGeometry(0.034, 0.024, 0.022);
    cache.geometries.dogEye = new THREE.SphereGeometry(0.0135, 8, 6);

    const torsoGeoCache = new Map();
    const headGeoCache = new Map();
    const muzzleGeoCache = new Map();

    cache.getDogTorsoGeo = (lenMul, widMul, chestDepth) => {
      const k = `${lenMul.toFixed(2)}_${widMul.toFixed(2)}_${chestDepth.toFixed(2)}`;
      if (!torsoGeoCache.has(k)) torsoGeoCache.set(k, buildCanineTorsoGeo(lenMul, widMul, chestDepth));
      return torsoGeoCache.get(k);
    };
    cache.getDogHeadGeo = (widMul) => {
      const k = widMul.toFixed(2);
      if (!headGeoCache.has(k)) headGeoCache.set(k, buildCanineHeadGeo(widMul));
      return headGeoCache.get(k);
    };
    cache.getDogMuzzleGeo = (lenMul, widMul) => {
      const k = `${lenMul.toFixed(2)}_${widMul.toFixed(2)}`;
      if (!muzzleGeoCache.has(k)) muzzleGeoCache.set(k, buildCanineMuzzleGeo(lenMul, widMul));
      return muzzleGeoCache.get(k);
    };

    cache.getClothMat = getClothMat;
    cache.getSkinMat = getSkinMat;
    cache.getFaceMat = getFaceMat;
    cache.getHairMat = getHairMat;
    cache.getFurMat = getFurMat;
    cache.getLeatherMat = getLeatherMat;
    cache.getWetNoseMat = getWetNoseMat;
    cache.getDogEyeMat = getDogEyeMat;
    cache.getBrassMat = getBrassMat;
    cache.getSunglassLensMat = getSunglassLensMat;

    return cache;
  }

  function enableShadows(obj) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }

  // ---------- REALISTIC THREE.JS ARTICULATED HUMAN RIG ----------
  function createHumanRig(THREE, assets, cfg) {
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    const seed = cfg.seed || 1;
    const skinHex = SKIN_TONES[Math.abs(cfg.skinIdx || 0) % SKIN_TONES.length];
    const hairHex = HAIR_COLORS[Math.abs(cfg.hairColIdx || 0) % HAIR_COLORS.length];
    const style = Math.abs(cfg.hairStyleIdx || 0) % 8;
    const isStaff = !!cfg.staffRole;

    const baseShirt = isStaff
      ? mixHex(cfg.staffColor || '#2f7a4d', '#2b3430', 0.16)
      : NATURAL_SHIRTS[Math.abs(cfg.shirtIdx || seed) % NATURAL_SHIRTS.length];
    const hasJacket = !isStaff && (seed % 3 !== 0);
    const shortSleeves = !isStaff && !hasJacket && (seed % 2 === 0);
    const outerCol = isStaff
      ? baseShirt
      : (hasJacket ? NATURAL_JACKETS[(seed >> 1) % NATURAL_JACKETS.length] : baseShirt);
    const pantsHex = isStaff
      ? '#2b333e'
      : NATURAL_PANTS[(seed >> 2) % NATURAL_PANTS.length];
    const hasBackpack = !isStaff && (seed % 4 === 1);
    const hasBeard = !isStaff && (style === 3 || style === 6) && (seed % 2 === 0);
    const hasSunglasses = !isStaff && (seed % 9 === 0);

    const skinMat = assets.getSkinMat(skinHex);
    const faceMat = assets.getFaceMat(skinHex, hairHex, hasBeard, seed);
    const hairMat = assets.getHairMat(hairHex);
    const outerMat = assets.getClothMat(outerCol, 0.90);
    const innerShirtMat = assets.getClothMat(hasJacket ? '#e8e2d7' : baseShirt, 0.92);
    const pantsMat = assets.getClothMat(pantsHex, 0.93);
    const beltMat = assets.getLeatherMat('#3d2b1f');
    const shoeMat = assets.getLeatherMat(seed % 2 === 0 ? '#2b313a' : '#5e4330');
    const soleMat = assets.getClothMat('#e5e0d6', 0.85);

    const G = assets.geometries;

    // 1. Pelvis + Belt
    const pelvis = new THREE.Mesh(G.humanPelvis, pantsMat);
    pelvis.position.set(0, 0.435, 0);
    bodyPivot.add(pelvis);

    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.106, 0.024, 12), beltMat);
    belt.scale.set(1.0, 1.0, 0.65);
    belt.position.set(0, 0.482, 0);
    bodyPivot.add(belt);

    // 2. Articulated Legs (Hip -> Thigh -> Knee -> Calf -> Flat-Soled Sneaker)
    const makeLeg = (sideX) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, 0.415, 0);
      bodyPivot.add(hip);

      const thigh = new THREE.Mesh(G.thigh, pantsMat);
      thigh.position.set(0, -0.102, 0);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.205, 0);
      hip.add(knee);

      const calf = new THREE.Mesh(G.calf, pantsMat);
      calf.position.set(0, -0.102, 0);
      knee.add(calf);

      const shoe = new THREE.Mesh(G.shoe, shoeMat);
      shoe.position.set(0, -0.210, 0.008);
      knee.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.012, 0.136), soleMat);
      sole.position.set(0, -0.204, 0.025);
      knee.add(sole);

      return { hip, knee };
    };
    const legL = makeLeg(-0.056);
    const legR = makeLeg(0.056);

    // 3. Upper Body Pivot (Torso + Tailored Jacket/Shirt + Backpack + Arms + Head)
    const upperPivot = new THREE.Group();
    upperPivot.position.set(0, 0.485, 0);
    bodyPivot.add(upperPivot);

    const torso = new THREE.Mesh(G.humanTorso, outerMat);
    upperPivot.add(torso);

    // Clean inner shirt V/crew placket for layered jackets (flat contoured panel, NOT a bubble)
    if (hasJacket) {
      const placket = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.255, 0.022), innerShirtMat);
      placket.position.set(0, 0.155, 0.063);
      upperPivot.add(placket);
      // Tailored lapel strips
      for (const s of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.23, 0.016), outerMat);
        lapel.position.set(s * 0.036, 0.165, 0.069);
        lapel.rotation.z = -s * 0.06;
        upperPivot.add(lapel);
      }
    }

    // Staff utility badge / safety sash
    if (isStaff) {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.024, 0.012), assets.getBrassMat());
      badge.position.set(0.052, 0.215, 0.072);
      upperPivot.add(badge);
    }

    // Structured Canvas Daypack (beveled rucksack — NOT round eggs!)
    if (hasBackpack) {
      const packCols = ['#364959', '#6e4934', '#3f5741', '#4b4e54'];
      const packMat = assets.getClothMat(packCols[seed % packCols.length], 0.92);
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.215, 0.088), packMat);
      pack.position.set(0, 0.155, -0.105);
      upperPivot.add(pack);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.168, 0.055, 0.094), assets.getLeatherMat('#4a3525'));
      flap.position.set(0, 0.245, -0.103);
      upperPivot.add(flap);
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.128, 0.082, 0.026), packMat);
      pocket.position.set(0, 0.105, -0.152);
      upperPivot.add(pocket);
    }

    // 4. Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Hand Anchor)
    const makeArm = (sideX) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(sideX, 0.258, 0);
      upperPivot.add(shoulder);

      const upperMat = outerMat;
      const lowerMat = shortSleeves ? skinMat : outerMat;

      const uArm = new THREE.Mesh(G.upperArm, upperMat);
      uArm.position.set(0, -0.080, 0);
      shoulder.add(uArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.158, 0);
      shoulder.add(elbow);

      const fArm = new THREE.Mesh(G.forearm, lowerMat);
      fArm.position.set(0, -0.074, 0);
      elbow.add(fArm);

      const hand = new THREE.Mesh(G.hand, skinMat);
      hand.position.set(0, -0.162, 0.004);
      elbow.add(hand);

      const handAnchor = new THREE.Object3D();
      handAnchor.position.set(0, -0.172, 0.016);
      elbow.add(handAnchor);

      return { shoulder, elbow, handAnchor };
    };
    const armL = makeArm(-0.152);
    const armR = makeArm(0.152);

    // 5. Neck & Sculpted Realistic Head Pivot (UV Face Texture + Sculpted Nose + Ears + Non-Bubbly Hair)
    const neck = new THREE.Mesh(G.neck, skinMat);
    neck.position.set(0, 0.328, 0);
    upperPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.422, 0.004);
    upperPivot.add(headPivot);

    const cranium = new THREE.Mesh(G.humanHead, faceMat);
    headPivot.add(cranium);

    // Subtle sculpted nose bridge (tapered ridge, NOT a clown ball)
    const nose = new THREE.Mesh(G.noseBridge, skinMat);
    nose.position.set(0, -0.004, 0.080);
    nose.rotation.x = Math.PI * 0.42;
    nose.rotation.y = Math.PI * 0.25;
    headPivot.add(nose);

    // Flat tucked anatomical ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(G.earFlat, skinMat);
      ear.position.set(s * 0.070, -0.004, -0.004);
      headPivot.add(ear);
    }

    // Optional stylish flat-lens outdoor sunglasses
    let sunglassesGroup = null;
    if (hasSunglasses) {
      sunglassesGroup = new THREE.Group();
      const frameMat = assets.getLeatherMat('#1f2329');
      const lensMat = assets.getSunglassLensMat();
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.020, 0.006), lensMat);
        lens.position.set(s * 0.024, 0.010, 0.080);
        sunglassesGroup.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.005, 0.006), frameMat);
      bridge.position.set(0, 0.012, 0.081);
      sunglassesGroup.add(bridge);
      headPivot.add(sunglassesGroup);
    }

    // 6. Staff Headwear OR 8 Contoured Non-Bubbly Hairstyles
    if (cfg.staffRole === 'CLEANER') {
      // Crisp Park Ranger campaign hat (flat wide brim + pinched crown)
      const hatMat = assets.getClothMat('#324d36', 0.90);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.150, 0.012, 16), hatMat);
      brim.position.set(0, 0.056, 0);
      headPivot.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.082, 0.072, 12), hatMat);
      crown.position.set(0, 0.094, 0);
      headPivot.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.083, 0.084, 0.014, 12), assets.getLeatherMat('#4a2e19'));
      band.position.set(0, 0.066, 0);
      headPivot.add(band);
    } else if (isStaff) {
      // Structured staff baseball cap
      const capMat = assets.getClothMat(outerCol, 0.88);
      const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.079, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
      capDome.scale.set(0.98, 1.04, 1.08);
      capDome.position.set(0, 0.026, -0.002);
      headPivot.add(capDome);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.009, 0.068), capMat);
      visor.position.set(0, 0.042, 0.082);
      visor.rotation.x = 0.14;
      headPivot.add(visor);
    } else {
      // Close-fitting hair base cap (conforms to skull rather than ballooning)
      const buildHairCap = (hScaleY = 1.06, yOff = 0.016) => {
        const cap = new THREE.Mesh(
          new THREE.SphereGeometry(0.077, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
          hairMat
        );
        cap.scale.set(0.98, hScaleY, 1.08);
        cap.position.set(0, yOff, -0.005);
        return cap;
      };

      if (style === 0) {
        // Textured short crop / side-part
        headPivot.add(buildHairCap(1.06, 0.018));
        const fringe = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.026, 0.042), hairMat);
        fringe.position.set(0.008, 0.072, 0.044);
        fringe.rotation.z = -0.08;
        headPivot.add(fringe);
      } else if (style === 1) {
        // Sleek shoulder-length layered hair (flat contoured panels, zero giant bubble spheres)
        headPivot.add(buildHairCap(1.06, 0.018));
        const backCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.185, 0.044), hairMat);
        backCurtain.position.set(0, -0.048, -0.068);
        backCurtain.rotation.x = 0.10;
        headPivot.add(backCurtain);
        for (const s of [-1, 1]) {
          const sideCurtain = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.165, 0.074), hairMat);
          sideCurtain.position.set(s * 0.070, -0.042, -0.016);
          headPivot.add(sideCurtain);
        }
      } else if (style === 2) {
        // Neat low bun / chignon
        headPivot.add(buildHairCap(1.04, 0.016));
        const bun = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.034, 10), hairMat);
        bun.rotation.x = Math.PI * 0.42;
        bun.position.set(0, 0.010, -0.092);
        headPivot.add(bun);
      } else if (style === 3) {
        // Clean tapered short fade
        headPivot.add(buildHairCap(0.98, 0.022));
      } else if (style === 4) {
        // Contoured ponytail (fitted crown + tapered tail)
        headPivot.add(buildHairCap(1.05, 0.016));
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.135, 8), hairMat);
        tail.position.set(0, -0.020, -0.104);
        tail.rotation.x = Math.PI * 0.88;
        headPivot.add(tail);
      } else if (style === 5) {
        // Draped matte headscarf / hijab
        const hijabCols = ['#8a6168', '#6b2f38', '#2f455c', '#4a6152', '#baa890'];
        const hMat = assets.getClothMat(hijabCols[seed % hijabCols.length], 0.92);
        const wrap = new THREE.Mesh(new THREE.SphereGeometry(0.083, 14, 12), hMat);
        wrap.scale.set(1.02, 1.12, 1.06);
        wrap.position.set(0, 0.008, -0.014);
        headPivot.add(wrap);
        const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.110, 0.105, 12), hMat);
        drape.scale.set(1.0, 1.0, 0.82);
        drape.position.set(0, -0.095, -0.008);
        headPivot.add(drape);
      } else if (style === 6) {
        // Knit beanie with folded cuff
        const beanieCols = ['#6e3535', '#2f4254', '#4d5c45', '#6b5c49'];
        const bMat = assets.getClothMat(beanieCols[seed % beanieCols.length], 0.94);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.080, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), bMat);
        dome.scale.set(1.0, 1.15, 1.08);
        dome.position.set(0, 0.025, -0.004);
        headPivot.add(dome);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.077, 0.015, 7, 16), bMat);
        cuff.rotation.x = Math.PI * 0.5;
        cuff.scale.set(0.98, 1.08, 1.0);
        cuff.position.set(0, 0.044, -0.004);
        headPivot.add(cuff);
      } else {
        // Casual baseball cap + hair underneath
        const capCols = ['#2f4863', '#47614c', '#7a4538', '#3c424a'];
        const capMat = assets.getClothMat(capCols[seed % capCols.length], 0.90);
        headPivot.add(buildHairCap(1.0, 0.010));
        const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.080, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
        capDome.scale.set(0.98, 1.04, 1.08);
        capDome.position.set(0, 0.026, -0.002);
        headPivot.add(capDome);
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.009, 0.068), capMat);
        visor.position.set(0, 0.042, 0.082);
        visor.rotation.x = 0.14;
        headPivot.add(visor);
      }
    }

    enableShadows(root);

    const worldHand = new THREE.Vector3();

    return {
      root,
      update(fx, fy, yaw, animPhase, elapsed, isMoving, isCheering, holdingLeash, weather) {
        // Barkitect (fx, fy, z=0) -> Three.js Y-up (X=fx, Y=0, Z=fy)
        // Barkitect yaw=0 faces +X; our rig local forward is +Z, so rotY = Math.PI/2 - yaw
        root.position.set(fx, 0, fy);
        root.rotation.y = Math.PI * 0.5 - yaw;

        if (sunglassesGroup) {
          sunglassesGroup.visible = (weather === 'SUNNY' || weather === 'BREEZY' || weather === 'HEATWAVE');
        }

        const walking = isMoving && !isCheering;
        const s = walking ? Math.sin(animPhase) : 0;
        const c = walking ? Math.cos(animPhase) : 0;
        const breath = Math.sin(elapsed * 2.1 + seed * 0.7) * 0.005;

        // Vertical stride bob (natural, subtle)
        bodyPivot.position.y = walking
          ? Math.abs(s) * 0.020
          : (isCheering ? Math.abs(Math.sin(elapsed * 4.8 + seed)) * 0.032 : breath * 0.4);

        // Subtle pelvis sway & torso counter-twist
        bodyPivot.rotation.z = walking ? s * 0.03 : 0;
        upperPivot.rotation.y = walking ? -s * 0.10 : 0;
        upperPivot.rotation.x = walking ? 0.04 : (isCheering ? 0.06 : 0.01);

        // Anatomical Leg Stride (hips pitch forward/back; knees bend ONLY backward cleanly)
        legL.hip.rotation.x = -s * 0.48;
        legR.hip.rotation.x = s * 0.48;
        legL.knee.rotation.x = walking ? Math.max(0.05, c * 0.58) : 0.04;
        legR.knee.rotation.x = walking ? Math.max(0.05, -c * 0.58) : 0.04;

        // Arms (natural swing, relaxed leash hold, or natural clapping/watching cheer)
        if (isCheering) {
          const clap = Math.sin(elapsed * 7.5 + seed) * 0.18;
          armL.shoulder.rotation.set(-0.78, 0, -0.18 + clap * 0.4);
          armL.elbow.rotation.x = -1.15;
          armR.shoulder.rotation.set(-0.85, 0, 0.18 - clap * 0.4);
          armR.elbow.rotation.x = -1.10;
        } else {
          armL.shoulder.rotation.set(s * 0.36, 0, -0.05);
          armL.elbow.rotation.x = walking ? -0.22 - Math.max(0, s) * 0.25 : -0.14;

          if (holdingLeash) {
            const lb = walking ? s * 0.08 : Math.sin(elapsed * 2.0 + seed) * 0.03;
            armR.shoulder.rotation.set(-0.34 + lb, 0, 0.08);
            armR.elbow.rotation.x = -0.68;
          } else {
            armR.shoulder.rotation.set(-s * 0.36, 0, 0.05);
            armR.elbow.rotation.x = walking ? -0.22 - Math.max(0, -s) * 0.25 : -0.14;
          }
        }

        // Gentle natural head glance
        headPivot.rotation.y = isCheering
          ? Math.sin(elapsed * 2.4 + seed) * 0.12
          : (!walking ? Math.sin(elapsed * 0.7 + seed * 1.3) * 0.20 : s * 0.04);
        headPivot.rotation.x = isCheering ? -0.06 : 0.02;

        // Compute accurate world right-hand position for leash attachment
        root.updateMatrixWorld(true);
        armR.handAnchor.getWorldPosition(worldHand);
        return worldHand;
      }
    };
  }

  // ---------- REALISTIC THREE.JS BREED-ACCURATE ANATOMICAL DOG RIG ----------
  function classifyDogBreed(breedStr, perkedFlag) {
    const b = String(breedStr || '').toUpperCase();
    const isCorgi = b.includes('CORGI');
    const isDachshund = b.includes('DACHSHUND');
    const isHusky = b.includes('HUSKY') || b.includes('SHIBA') || b.includes('POMERANIAN') || b.includes('SAMOYED');
    const isShepherd = b.includes('SHEPHERD') || b.includes('COLLIE');
    const isBulldog = b.includes('BULLDOG') || b.includes('FRENCH') || b.includes('PUG') || b.includes('BOXER');
    const isPoodle = b.includes('POODLE');
    const isBeagle = b.includes('BEAGLE') || b.includes('SPANIEL');
    const isDalmatian = b.includes('DALMATIAN') || b.includes('AUSSIE');

    const perked = perkedFlag || isCorgi || isHusky || isShepherd || b.includes('FRENCH') || b.includes('TERRIER');
    const lenMul = isDachshund ? 1.32 : isCorgi ? 1.20 : isBulldog ? 0.88 : 1.02;
    const widMul = isBulldog ? 1.24 : isCorgi ? 1.08 : isDachshund ? 0.86 : 0.98;
    const legMul = isDachshund ? 0.56 : isCorgi ? 0.64 : isBulldog ? 0.82 : 1.02;
    const chestDepth = isShepherd || isHusky ? 1.08 : isBulldog ? 1.12 : 1.0;
    const snoutMul = isBulldog ? 0.58 : (isShepherd || isHusky || isDachshund) ? 1.18 : 1.0;
    const pattern = isDalmatian ? 'spots' : isShepherd || isBeagle ? 'saddle' : isHusky ? 'husky' : 'cream_belly';

    return {
      isCorgi, isDachshund, isHusky, isShepherd, isBulldog, isPoodle, isBeagle,
      perked, lenMul, widMul, legMul, chestDepth, snoutMul, pattern
    };
  }

  function createDogRig(THREE, assets, cfg) {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const seed = cfg.seed || 1;
    const bp = classifyDogBreed(cfg.breed, cfg.perkedEars);
    const coatHex = NATURAL_DOG_COATS[Math.abs(cfg.coatIdx || 0) % NATURAL_DOG_COATS.length];
    const accentHex = NATURAL_DOG_ACCENTS[Math.abs(cfg.coatIdx || 0) % NATURAL_DOG_ACCENTS.length];
    const earHex = mixHex(coatHex, '#1c120b', 0.22);

    const furMat = assets.getFurMat(coatHex, accentHex, bp.pattern);
    const solidFurMat = assets.getFurMat(coatHex, accentHex, 'solid');
    const earMat = assets.getFurMat(earHex, accentHex, 'solid');
    const innerEarMat = assets.getClothMat(mixHex(coatHex, '#d9a49c', 0.55), 0.92);
    const muzzleMat = assets.getFurMat(bp.isHusky ? '#eee7dc' : mixHex(coatHex, accentHex, 0.22), accentHex, 'solid');
    const pawMat = assets.getFurMat(mixHex(coatHex, accentHex, 0.45), accentHex, 'solid');

    const G = assets.geometries;
    const legH = 0.245 * bp.legMul;

    // 1. Sculpted Continuous Canine Torso (deep brisket + tucked waist + muscular croup)
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, legH + 0.04, 0);
    bodyGroup.add(torsoPivot);

    const torsoGeo = assets.getDogTorsoGeo(bp.lenMul, bp.widMul, bp.chestDepth);
    const torsoMesh = new THREE.Mesh(torsoGeo, furMat);
    torsoPivot.add(torsoMesh);

    // 2. Articulated Front Legs (Shoulder -> Forearm -> Compact Paw)
    const frontZ = 0.145 * bp.lenMul;
    const rearZ = -0.155 * bp.lenMul;
    const legHalfX = 0.068 * bp.widMul;

    const makeFrontLeg = (sideX) => {
      const sh = new THREE.Group();
      sh.position.set(sideX, -0.02, frontZ);
      torsoPivot.add(sh);

      const upper = new THREE.Mesh(G.dogUpperLeg, solidFurMat);
      upper.scale.set(1, bp.legMul, 1);
      upper.position.set(0, -0.062 * bp.legMul, 0);
      sh.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.125 * bp.legMul, 0);
      sh.add(elbow);

      const lower = new THREE.Mesh(G.dogLowerLeg, solidFurMat);
      lower.scale.set(1, bp.legMul, 1);
      lower.position.set(0, -0.060 * bp.legMul, 0);
      elbow.add(lower);

      const paw = new THREE.Mesh(G.dogPaw, pawMat);
      paw.position.set(0, -0.122 * bp.legMul, 0.008);
      elbow.add(paw);

      return { sh, elbow };
    };

    // 3. Articulated Hind Legs with REAL Angled Canine Hock!
    const makeHindLeg = (sideX) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, -0.01, rearZ);
      torsoPivot.add(hip);

      // Angled muscular thigh (tilted slightly forward toward stifle)
      const thigh = new THREE.Mesh(G.dogHindThigh, solidFurMat);
      thigh.scale.set(1, bp.legMul, 1.15);
      thigh.position.set(0, -0.062 * bp.legMul, 0.016);
      thigh.rotation.x = -0.24;
      hip.add(thigh);

      // True rear-angled canine hock joint!
      const hock = new THREE.Group();
      hock.position.set(0, -0.128 * bp.legMul, -0.018);
      hip.add(hock);

      const met = new THREE.Mesh(G.dogHindHock, solidFurMat);
      met.scale.set(1, bp.legMul, 1);
      met.position.set(0, -0.058 * bp.legMul, 0.014);
      met.rotation.x = 0.20;
      hock.add(met);

      const paw = new THREE.Mesh(G.dogPaw, pawMat);
      paw.position.set(0, -0.120 * bp.legMul, 0.028);
      hock.add(paw);

      return { hip, hock };
    };

    const legFL = makeFrontLeg(-legHalfX);
    const legFR = makeFrontLeg(legHalfX);
    const legBL = makeHindLeg(-legHalfX * 1.04);
    const legBR = makeHindLeg(legHalfX * 1.04);

    // 4. Sculpted Neck + Collar + Brass ID Tag + Leash Anchor
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.045, 0.185 * bp.lenMul);
    torsoPivot.add(neckPivot);

    const neckMesh = new THREE.Mesh(G.dogNeck, solidFurMat);
    neckMesh.position.set(0, 0.055, 0.035);
    neckMesh.rotation.x = 0.42;
    neckPivot.add(neckMesh);

    const collarPalette = ['#9e3a48', '#2c6b8e', '#587842', '#9c4c2c', '#8c6e2c'];
    const collarMat = assets.getLeatherMat(collarPalette[seed % collarPalette.length]);
    const collar = new THREE.Mesh(G.dogCollar, collarMat);
    collar.position.set(0, 0.060, 0.038);
    collar.rotation.x = Math.PI * 0.5 + 0.42;
    neckPivot.add(collar);

    const tag = new THREE.Mesh(G.dogTag, assets.getBrassMat());
    tag.position.set(0, 0.022, 0.092);
    tag.rotation.x = Math.PI * 0.5;
    neckPivot.add(tag);

    const collarAnchor = new THREE.Object3D();
    collarAnchor.position.set(0, 0.095, 0.008);
    neckPivot.add(collarAnchor);

    // 5. Sculpted Canine Head (Forehead Stop + Tapered Wedge Muzzle + Wet Nose + Recessed Soulful Eyes + Sculpted Ears)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.125, 0.072);
    neckPivot.add(headPivot);

    const skull = new THREE.Mesh(assets.getDogHeadGeo(bp.widMul), solidFurMat);
    headPivot.add(skull);

    // Matte curly topknot for Poodles (textured matte, not shiny ball)
    if (bp.isPoodle) {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.062, 1), solidFurMat);
      crown.scale.set(1.05, 0.72, 1.0);
      crown.position.set(0, 0.068, -0.005);
      headPivot.add(crown);
    }

    const muzzle = new THREE.Mesh(assets.getDogMuzzleGeo(bp.snoutMul, bp.widMul), muzzleMat);
    muzzle.position.set(0, -0.016, 0.064);
    muzzle.rotation.x = 0.08;
    headPivot.add(muzzle);

    // Glossy wet nose pad (one of the ONLY intentionally shiny parts on a dog!)
    const nose = new THREE.Mesh(G.dogNose, assets.getWetNoseMat());
    nose.position.set(0, -0.012, 0.064 + 0.118 * bp.snoutMul);
    headPivot.add(nose);

    // Subtle recessed warm dark-amber dog eyes (with blink scale animation)
    const eyeMeshes = [];
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(G.dogEye, assets.getDogEyeMat());
      eye.position.set(s * 0.044 * bp.widMul, 0.024, 0.056);
      eye.scale.set(0.92, 0.96, 0.75);
      headPivot.add(eye);
      eyeMeshes.push(eye);
    }

    // Sculpted Flat Triangular Perked Ears OR Folded Hanging Drop Ears
    const earL = new THREE.Group();
    const earR = new THREE.Group();
    for (const [grp, s] of [[earL, -1], [earR, 1]]) {
      if (bp.perked) {
        grp.position.set(s * 0.052 * bp.widMul, 0.052, -0.016);
        const outer = new THREE.Mesh(G.dogPerkedEar, earMat);
        outer.scale.set(bp.isCorgi ? 1.15 : 0.96, bp.isCorgi ? 1.18 : 1.0, 1.0);
        grp.add(outer);
        const inner = new THREE.Mesh(G.dogPerkedEar, innerEarMat);
        inner.scale.set(0.60, 0.72, 0.55);
        inner.position.set(0, 0.010, 0.006);
        grp.add(inner);
        grp.rotation.z = -s * 0.18;
        grp.rotation.y = s * 0.16;
      } else {
        grp.position.set(s * 0.064 * bp.widMul, 0.044, -0.008);
        const flap = new THREE.Mesh(G.dogDropEar, earMat);
        flap.scale.set(1.0, bp.isBeagle || bp.isDachshund ? 1.15 : 0.95, 1.0);
        grp.add(flap);
        grp.rotation.y = s * (Math.PI * 0.44);
        grp.rotation.z = -s * 0.14;
      }
      headPivot.add(grp);
    }

    // 6. 3-Segment Tapered Articulated Tail
    const tailBase = new THREE.Group();
    tailBase.position.set(0, 0.036, -0.220 * bp.lenMul);
    torsoPivot.add(tailBase);

    const tailSeg1 = new THREE.Mesh(G.dogTailSeg, solidFurMat);
    const tailLen = (bp.isBulldog || bp.isCorgi) ? 0.45 : 1.0;
    tailSeg1.scale.set(1.0, tailLen, 1.0);
    tailSeg1.position.set(0, 0.045 * tailLen, -0.025 * tailLen);
    tailSeg1.rotation.x = bp.isHusky ? -0.35 : -0.68;
    tailBase.add(tailSeg1);

    const tailMid = new THREE.Group();
    tailMid.position.set(0, 0.078 * tailLen, -0.056 * tailLen);
    tailBase.add(tailMid);
    if (!bp.isBulldog && !bp.isCorgi) {
      const tailSeg2 = new THREE.Mesh(G.dogTailSeg, bp.isHusky ? muzzleMat : solidFurMat);
      tailSeg2.scale.set(0.80, 0.92, 0.80);
      tailSeg2.position.set(0, 0.040, -0.025);
      tailSeg2.rotation.x = bp.isHusky ? 0.35 : -0.52;
      tailMid.add(tailSeg2);
    }

    enableShadows(root);

    const worldCollar = new THREE.Vector3();

    return {
      root,
      update(fx, fy, zBase, yaw, scale, animPhase, elapsed, isMoving, isRiding, isDrinking, isSitting) {
        root.position.set(fx, zBase, fy);
        root.rotation.y = Math.PI * 0.5 - yaw;
        bodyGroup.scale.setScalar(scale * 0.94);

        const activeTrot = isMoving && !isSitting && !isDrinking;
        const trot = activeTrot ? animPhase * 1.45 : 0;
        const sA = activeTrot ? Math.sin(trot) : 0;
        const sB = activeTrot ? Math.sin(trot + Math.PI) : 0;

        if (isSitting) {
          // Natural upright sitting posture (riding slides, carousels, coasters, waiting)
          torsoPivot.position.y = legH * 0.72 + 0.04;
          torsoPivot.rotation.x = -0.52;
          neckPivot.rotation.x = 0.44;
          headPivot.rotation.x = 0.06;
          legFL.sh.rotation.x = 0.45;
          legFL.elbow.rotation.x = 0.06;
          legFR.sh.rotation.x = 0.45;
          legFR.elbow.rotation.x = 0.06;
          legBL.hip.rotation.x = -0.88;
          legBL.hock.rotation.x = 1.25;
          legBR.hip.rotation.x = -0.88;
          legBR.hock.rotation.x = 1.25;
        } else {
          // Standing, trotting, or drinking at a Water Bowl
          const bounce = activeTrot ? Math.abs(Math.sin(trot)) * 0.022 : Math.sin(elapsed * 2.4 + seed) * 0.004;
          torsoPivot.position.y = legH + 0.04 + bounce;
          torsoPivot.rotation.x = isDrinking ? 0.22 : (activeTrot ? Math.sin(trot * 2) * 0.03 : 0);

          // Diagonal quadruped trot: FL + BR together, FR + BL together
          legFL.sh.rotation.x = sA * 0.52;
          legFL.elbow.rotation.x = activeTrot ? Math.max(0, -Math.cos(trot)) * 0.48 : 0;
          legBR.hip.rotation.x = sA * 0.48;
          legBR.hock.rotation.x = activeTrot ? Math.max(0, Math.cos(trot)) * 0.36 : 0;

          legFR.sh.rotation.x = sB * 0.52;
          legFR.elbow.rotation.x = activeTrot ? Math.max(0, Math.cos(trot)) * 0.48 : 0;
          legBL.hip.rotation.x = sB * 0.48;
          legBL.hock.rotation.x = activeTrot ? Math.max(0, -Math.cos(trot)) * 0.36 : 0;

          if (isDrinking) {
            neckPivot.rotation.x = 0.72 + Math.sin(elapsed * 8.5 + seed) * 0.06;
            headPivot.rotation.x = 0.38;
            headPivot.rotation.y = 0;
          } else {
            neckPivot.rotation.x = 0.0;
            headPivot.rotation.x = activeTrot ? -0.04 : 0.02;
            headPivot.rotation.y = activeTrot ? 0 : Math.sin(elapsed * 1.1 + seed) * 0.22;
          }
        }

        // Lively ear twitch & trot bounce
        const earTwitch = Math.pow(Math.max(0, Math.sin(elapsed * 1.9 + seed * 0.5)), 16) * 0.18;
        const earBounce = activeTrot ? Math.sin(trot * 2) * 0.08 : 0;
        earL.rotation.z = (bp.perked ? 0.18 : 0.14) + earBounce + earTwitch;
        earR.rotation.z = -(bp.perked ? 0.18 : 0.14) - earBounce;

        // Natural blinking every ~3.8s
        const blinkT = (elapsed + (seed % 19) * 0.37) % 3.8;
        const blinkScaleY = blinkT > 3.66 ? 0.12 : 0.96;
        eyeMeshes[0].scale.y = blinkScaleY;
        eyeMeshes[1].scale.y = blinkScaleY;

        // Progressive phase-lagged tail wag
        const wagFreq = isRiding ? 15 : activeTrot ? 11.5 : 8.0;
        const w = elapsed * wagFreq + seed * 0.6;
        tailBase.rotation.z = Math.sin(w) * 0.42;
        tailMid.rotation.z = Math.sin(w - 0.65) * 0.48;

        root.updateMatrixWorld(true);
        collarAnchor.getWorldPosition(worldCollar);
        return worldCollar;
      }
    };
  }

  // ---------- 3D CATENARY LEASH POOL ----------
  function createLeashMesh(THREE, colorHex) {
    const segs = 10;
    const geom = new THREE.BufferGeometry();
    const positions = new Float32Array((segs + 1) * 2 * 3);
    const indices = [];
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setIndex(indices);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(colorHex),
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.frustumCulled = false;

    return {
      mesh,
      update(handPt, collarPt, elapsed, seed) {
        const dx = collarPt.x - handPt.x;
        const dy = collarPt.y - handPt.y;
        const dz = collarPt.z - handPt.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < 0.04 || dist > 5.0) {
          mesh.visible = false;
          return;
        }
        mesh.visible = true;
        const sag = Math.min(0.24, Math.max(0.03, (1.45 - dist) * 0.17)) + Math.sin(elapsed * 4.0 + seed) * 0.008;
        const sway = Math.sin(elapsed * 3.1 + seed * 1.4) * 0.014;
        const px = -dz / (Math.hypot(dx, dz) || 1);
        const pz = dx / (Math.hypot(dx, dz) || 1);
        const halfW = 0.009;
        const pos = geom.attributes.position.array;
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const arc = 4 * t * (1 - t);
          const cx = handPt.x + dx * t + px * sway * arc;
          const cy = Math.max(0.03, handPt.y + dy * t - sag * arc);
          const cz = handPt.z + dz * t + pz * sway * arc;
          const o = i * 6;
          pos[o]     = cx + px * halfW;
          pos[o + 1] = cy + halfW * 0.5;
          pos[o + 2] = cz + pz * halfW;
          pos[o + 3] = cx - px * halfW;
          pos[o + 4] = cy - halfW * 0.5;
          pos[o + 5] = cz - pz * halfW;
        }
        geom.attributes.position.needsUpdate = true;
        geom.computeVertexNormals();
      }
    };
  }

  // ---------- POOLED THREE.JS CHARACTER & DOG MANAGER ----------
  class ThreeCharacterSystem {
    constructor(THREE, scene) {
      this.THREE = THREE;
      this.scene = scene;
      this.group = new THREE.Group();
      this.scene.add(this.group);

      this.assets = createSharedAssets(THREE);
      this.humans = new Map();
      this.dogs = new Map();
      this.leashes = new Map();
      this.usedHumans = new Set();
      this.usedDogs = new Set();
      this.usedLeashes = new Set();
    }

    beginFrame() {
      this.usedHumans.clear();
      this.usedDogs.clear();
      this.usedLeashes.clear();
    }

    syncHuman(id, cfg, fx, fy, yaw, animPhase, elapsed, isMoving, isCheering, holdingLeash, weather) {
      let rig = this.humans.get(id);
      if (!rig) {
        rig = createHumanRig(this.THREE, this.assets, cfg);
        this.group.add(rig.root);
        this.humans.set(id, rig);
      }
      rig.root.visible = true;
      this.usedHumans.add(id);
      return rig.update(fx, fy, yaw, animPhase, elapsed, isMoving, isCheering, holdingLeash, weather);
    }

    syncDog(id, cfg, fx, fy, zBase, yaw, scale, animPhase, elapsed, isMoving, isRiding, isDrinking, isSitting) {
      let rig = this.dogs.get(id);
      if (!rig) {
        rig = createDogRig(this.THREE, this.assets, cfg);
        this.group.add(rig.root);
        this.dogs.set(id, rig);
      }
      rig.root.visible = true;
      this.usedDogs.add(id);
      return rig.update(fx, fy, zBase, yaw, scale, animPhase, elapsed, isMoving, isRiding, isDrinking, isSitting);
    }

    syncLeash(id, colorHex, handPt, collarPt, elapsed, seed) {
      let leash = this.leashes.get(id);
      if (!leash) {
        leash = createLeashMesh(this.THREE, colorHex);
        this.group.add(leash.mesh);
        this.leashes.set(id, leash);
      }
      this.usedLeashes.add(id);
      leash.update(handPt, collarPt, elapsed, seed);
    }

    endFrame() {
      for (const [id, rig] of this.humans.entries()) {
        if (!this.usedHumans.has(id)) {
          this.group.remove(rig.root);
          this.humans.delete(id);
        }
      }
      for (const [id, rig] of this.dogs.entries()) {
        if (!this.usedDogs.has(id)) {
          this.group.remove(rig.root);
          this.dogs.delete(id);
        }
      }
      for (const [id, leash] of this.leashes.entries()) {
        if (!this.usedLeashes.has(id)) {
          this.group.remove(leash.mesh);
          leash.mesh.geometry.dispose();
          this.leashes.delete(id);
        }
      }
    }
  }

  B.ThreeCharacterSystem = ThreeCharacterSystem;
})();
