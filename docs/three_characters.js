(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  // Warm storybook park wardrobe palettes inspired by the Barkitect Blueprint app icon
  const NATURAL_SHIRTS = [
    '#2c67a8', // Blueprint Cobalt
    '#d95f47', // Warm Terracotta
    '#3e8c5e', // Meadow Emerald
    '#efb738', // Hardhat Gold
    '#82548e', // Storybook Plum
    '#2d878f', // Coastal Teal
    '#c95367', // Berry Rose
    '#f2e5ce', // Warm Cream Knit
    '#5e8048', // Park Olive
    '#3b5170'  // Blueprint Navy
  ];

  const NATURAL_JACKETS = [
    '#28568c', // Blueprint Parka
    '#3c7550', // Ranger Forest Jacket
    '#8c5534', // Warm Canvas Caramel
    '#3c4a5e', // Slate Windbreaker
    '#b3473d', // Barn Red Chore Coat
    '#337480', // Harbor Softshell
    '#c78c38'  // Ochre Field Jacket
  ];

  const NATURAL_PANTS = [
    '#2f4868', // Blueprint Denim
    '#434d5c', // Charcoal Chino
    '#9a835e', // Warm Khaki
    '#3f5c45', // Park Utility Green
    '#28364a'  // Deep Indigo
  ];

  const SKIN_TONES = [
    '#56311f', // Deep Espresso
    '#75442b', // Rich Mahogany
    '#995e36', // Warm Chestnut
    '#b87a4e', // Caramel Bronze
    '#d1945c', // Golden Olive
    '#e3af82', // Warm Sand
    '#f0c39b', // Soft Peach
    '#f8d8bc'  // Warm Ivory
  ];

  const HAIR_COLORS = [
    '#241a18', // Espresso Black
    '#3c2519', // Warm Dark Brown
    '#6b3f22', // Rich Chestnut
    '#9c4724', // Warm Auburn
    '#d4a254', // Golden Blonde
    '#9ba3ad'  // Silver Mist
  ];

  const NATURAL_DOG_COATS = [
    '#ea9d38', // App Icon Golden Retriever Honey
    '#f5e1b8', // Warm Cream Retriever
    '#8c4f28', // Storybook Cocoa
    '#f7f1e3', // Warm Cloud White
    '#61748a', // Blueprint Blue-Gray Merle
    '#c96432', // Warm Copper Chestnut
    '#dec094', // Honey Biscuit Fawn
    '#a35c2a'  // Toasted Caramel
  ];

  const NATURAL_DOG_ACCENTS = [
    '#fcefd4', // Soft Buttercream
    '#472816', // Warm Espresso
    '#ebd2aa', // Golden Cream
    '#333c4a'  // Blueprint Slate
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

  // Weld radial seam normals on a closed loft so there is zero vertical lighting crease
  function weldLoftSeamNormals(geo, ringCount, segs) {
    const nrm = geo.attributes.normal;
    if (!nrm) return;
    const stride = segs + 1;
    for (let r = 0; r < ringCount; r++) {
      const i0 = r * stride;
      const i1 = i0 + segs;
      let nx = nrm.getX(i0) + nrm.getX(i1);
      let ny = nrm.getY(i0) + nrm.getY(i1);
      let nz = nrm.getZ(i0) + nrm.getZ(i1);
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      nrm.setXYZ(i0, nx, ny, nz);
      nrm.setXYZ(i1, nx, ny, nz);
    }
    nrm.needsUpdate = true;
  }

  // ---------- PROCEDURAL TOON TEXTURES, CEL GRADIENT MAP & CARTOON INK OUTLINES ----------
  function createSharedAssets(THREE) {
    const cache = {
      faceTextures: new Map(),
      torsoTextures: new Map(),
      dogCoatTextures: new Map(),
      materials: new Map(),
      geometries: {}
    };

    // High-resolution 256x1 anti-aliased 4-band RGB cel-shading gradient map
    // Matches the world cel shader for seamless storybook cohesion between characters, dogs & architecture
    const toonGradient = (B.CelShading && B.CelShading.createGradientMap)
      ? B.CelShading.createGradientMap(THREE, {
          deep: [142, 146, 172],
          midS: [192, 196, 210],
          mid:  [240, 240, 236],
          high: [255, 250, 236]
        })
      : (() => {
          const width = 256;
          const gradData = new Uint8Array(width * 4);
          const smooth = (e0, e1, x) => {
            const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
            return t * t * (3 - 2 * t);
          };
          const deep = [142, 146, 172], midS = [192, 196, 210], mid = [240, 240, 236], high = [255, 250, 236];
          for (let i = 0; i < width; i++) {
            const u = i / (width - 1);
            const b1 = smooth(0.24, 0.30, u);
            const b2 = smooth(0.48, 0.54, u);
            const b3 = smooth(0.75, 0.81, u);
            for (let c = 0; c < 3; c++) {
              let v = deep[c] + (midS[c] - deep[c]) * b1;
              v = v + (mid[c] - v) * b2;
              v = v + (high[c] - v) * b3;
              gradData[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v)));
            }
            gradData[i * 4 + 3] = 255;
          }
          const tex = new THREE.DataTexture(gradData, width, 1, THREE.RGBAFormat);
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          tex.generateMipmaps = false;
          tex.needsUpdate = true;
          return tex;
        })();

    // Live shared cel-shader uniforms (synced every frame to Daylight / Golden Hour / Rainy / Heatwave)
    const sharedCelUniforms = {
      uCelRimColor: { value: new THREE.Color('#fff2cc') },
      uCelRimStrength: { value: 0.11 },
      uCelShadowTint: { value: new THREE.Color('#5c7299') },
      uCelShadowLift: { value: 0.05 }
    };
    cache.sharedCelUniforms = sharedCelUniforms;

    function enhanceCharToonMat(mat, specStrength = 0.06, specThreshold = 0.84, rimMul = 1.0) {
      if (B.CelShading && B.CelShading.applyToonShader) {
        return B.CelShading.applyToonShader(mat, THREE, null, {
          cacheKey: `barkitect_char_cel_${Math.round(specStrength * 100)}_${Math.round(rimMul * 100)}_v4`,
          sharedUniforms: sharedCelUniforms,
          rimMultiplier: rimMul,
          specStrength,
          specThreshold
        });
      }
      mat.customProgramCacheKey = () => `barkitect_char_cel_fb_${Math.round(specStrength * 100)}_v4`;
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uCelRimColor = sharedCelUniforms.uCelRimColor;
        shader.uniforms.uCelRimStrength = sharedCelUniforms.uCelRimStrength;
        shader.uniforms.uCelShadowTint = sharedCelUniforms.uCelShadowTint;
        shader.uniforms.uCelShadowLift = sharedCelUniforms.uCelShadowLift;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <gradientmap_pars_fragment>',
            `#ifdef USE_GRADIENTMAP
              uniform sampler2D gradientMap;
            #endif
            uniform vec3 uCelRimColor;
            uniform float uCelRimStrength;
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
              reflectedLight.directDiffuse += gradRgb * directLight.color * BRDF_Lambert( material.diffuseColor );
              vec3 normLight = directLight.color * RECIPROCAL_PI;
              float lightWeight = clamp( max( normLight.r, max( normLight.g, normLight.b ) ), 0.0, 1.0 );
              vec3 viewDir = normalize( geometry.viewDir );
              vec3 halfVec = normalize( directLight.direction + viewDir );
              float ndh = max( dot( geometry.normal, halfVec ), 0.0 );
              float specBand = smoothstep( ${specThreshold.toFixed(3)}, ${(specThreshold + 0.045).toFixed(3)}, ndh );
              float ndlSun = smoothstep( 0.10, 0.46, dot( geometry.normal, directLight.direction ) );
              reflectedLight.directSpecular += normLight * ( specBand * ${specStrength.toFixed(3)} * ndlSun );
              float fresnel = 1.0 - max( dot( geometry.normal, viewDir ), 0.0 );
              float rimBand = smoothstep( 0.58, 0.78, fresnel ) * smoothstep( 0.00, 0.42, dot( geometry.normal, directLight.direction ) );
              reflectedLight.directSpecular += uCelRimColor * ( rimBand * uCelRimStrength * ${rimMul.toFixed(2)} * lightWeight );
            }
            void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in GeometricContext geometry, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
              vec3 tintedIrr = mix( irradiance, irradiance * uCelShadowTint + uCelShadowTint * uCelShadowLift, 0.22 );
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

    // Shared warm dark-espresso cartoon ink outline material (inverted hull, fog-aware & weather-synced)
    const inkOutlineMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#2b170b'),
      side: THREE.BackSide
    });
    cache.inkOutlineMat = inkOutlineMat;
    cache.toonGradient = toonGradient;
    cache.enhanceCharToonMat = enhanceCharToonMat;

    // 1. Matte Woven Fabric Bump Map (fine cotton/linen/twill grain)
    const fabCanvas = document.createElement('canvas');
    fabCanvas.width = 128;
    fabCanvas.height = 128;
    const fg = fabCanvas.getContext('2d');
    fg.fillStyle = '#808080';
    fg.fillRect(0, 0, 128, 128);
    const fr = seededRand(401);
    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const weave = ((x + y) % 4 === 0) ? 12 : -10;
        const n = Math.round((fr() - 0.5) * 14);
        const v = Math.max(48, Math.min(212, 128 + weave + n));
        fg.fillStyle = `rgb(${v},${v},${v})`;
        fg.fillRect(x, y, 2, 2);
      }
    }
    const fabricBump = new THREE.CanvasTexture(fabCanvas);
    fabricBump.wrapS = fabricBump.wrapT = THREE.RepeatWrapping;
    fabricBump.repeat.set(3, 3);

    // 2. Canine Directional Fur Bump Map (soft layered hair strokes)
    const furCanvas = document.createElement('canvas');
    furCanvas.width = 128;
    furCanvas.height = 128;
    const cg = furCanvas.getContext('2d');
    cg.fillStyle = '#7e7e7e';
    cg.fillRect(0, 0, 128, 128);
    const cr = seededRand(808);
    for (let i = 0; i < 1600; i++) {
      const x = cr() * 128;
      const y = cr() * 128;
      const len = 6 + cr() * 10;
      const v = cr() > 0.5 ? 162 + Math.floor(cr() * 48) : 76 + Math.floor(cr() * 42);
      cg.strokeStyle = `rgba(${v},${v},${v},0.42)`;
      cg.lineWidth = 0.8 + cr() * 0.8;
      cg.beginPath();
      cg.moveTo(x, y);
      cg.lineTo(x + (cr() - 0.5) * 2.0, y + len);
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
    for (let i = 0; i < 580; i++) {
      const x = hr() * 128;
      const v = hr() > 0.5 ? 172 : 88;
      hg.strokeStyle = `rgba(${v},${v},${v},0.40)`;
      hg.lineWidth = 1.1;
      hg.beginPath();
      hg.moveTo(x, 0);
      hg.lineTo(x + (hr() - 0.5) * 5, 128);
      hg.stroke();
    }
    const hairBump = new THREE.CanvasTexture(hairCanvas);
    hairBump.wrapS = hairBump.wrapT = THREE.RepeatWrapping;
    hairBump.repeat.set(2, 2);

    // 4. Procedural Layered Torso Textile Texture (natural jacket placket, V-collar, subtle fabric folds — ZERO floating boxes!)
    function getTorsoTexture(outerHex, innerHex, hasJacket, isStaff) {
      const key = `${outerHex}_${innerHex}_${hasJacket ? 1 : 0}_${isStaff ? 1 : 0}`;
      if (cache.torsoTextures.has(key)) return cache.torsoTextures.get(key);

      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');

      // Base woven fabric color with gentle top-to-bottom ambient shading
      const grad = g.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0.0, mixHex(outerHex, '#ffffff', 0.06));
      grad.addColorStop(0.55, outerHex);
      grad.addColorStop(1.0, mixHex(outerHex, '#181410', 0.14));
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);

      // Subtle vertical seam & fold shading
      const darkSeam = mixHex(outerHex, '#14100d', 0.28);
      const lightEdge = mixHex(outerHex, '#ffffff', 0.14);

      // Note: On buildLoftedTube, u=0.25 (x=64) is +Z (exact front center of chest)!
      // u=0.75 (x=192) is -Z (back center), v=0 (y=256) is hem, v=1 (y=0) is collar!
      const frontX = 64;

      if (hasJacket) {
        // Open casual jacket over soft crewneck/henley shirt (curved organically on the mesh!)
        const shirtW = 24;
        g.fillStyle = innerHex;
        g.fillRect(frontX - shirtW * 0.5, 0, shirtW, 256);

        // Subtle inner shadow along jacket opening edges
        g.fillStyle = 'rgba(20,16,14,0.22)';
        g.fillRect(frontX - shirtW * 0.5, 0, 3, 256);
        g.fillRect(frontX + shirtW * 0.5 - 3, 0, 3, 256);

        // Crisp jacket lapel/zipper trim lines
        g.strokeStyle = darkSeam;
        g.lineWidth = 2.2;
        g.beginPath();
        g.moveTo(frontX - shirtW * 0.5 - 1, 0);
        g.lineTo(frontX - shirtW * 0.5 - 1, 256);
        g.moveTo(frontX + shirtW * 0.5 + 1, 0);
        g.lineTo(frontX + shirtW * 0.5 + 1, 256);
        g.stroke();

        // Subtle chest pocket stitch
        g.strokeStyle = darkSeam;
        g.lineWidth = 1.4;
        g.strokeRect(frontX + 20, 74, 16, 18);
        g.strokeStyle = lightEdge;
        g.beginPath();
        g.moveTo(frontX + 20, 76);
        g.lineTo(frontX + 36, 76);
        g.stroke();
      } else {
        // Clean crew/polo collar & subtle hem stitching
        g.strokeStyle = darkSeam;
        g.lineWidth = 2.0;
        g.beginPath();
        g.arc(frontX, 14, 15, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();

        if (isStaff) {
          // Staff polo placket + subtle chest stripe
          g.fillStyle = mixHex(outerHex, '#ffffff', 0.16);
          g.fillRect(frontX - 3, 18, 6, 42);
          g.fillStyle = mixHex(outerHex, '#ffffff', 0.22);
          g.fillRect(0, 224, 256, 8);
        }
      }

      // Soft bottom hem fold line
      g.fillStyle = 'rgba(15,12,10,0.16)';
      g.fillRect(0, 244, 256, 12);

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.anisotropy = 4;
      cache.torsoTextures.set(key, tex);
      return tex;
    }

    // 5. Expressive Storybook Cartoon Human Face Texture (2:1 equirectangular UV ratio -> crisp, undistorted eyes, brows & mood smiles)
    function getFaceTexture(skinHex, hairHex, hasBeard, seed, mood = 'happy') {
      const m = (mood === 'upset' || mood === 'neutral') ? mood : 'happy';
      const key = `${skinHex}_${hairHex}_${hasBeard ? 1 : 0}_${seed % 3}_${m}`;
      if (cache.faceTextures.has(key)) return cache.faceTextures.get(key);

      // 512x256 matches SphereGeometry's 360deg x 180deg UV span 1:1 so eyes, cheeks & smiles have zero horizontal distortion!
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 256;
      const g = c.getContext('2d');

      // Warm cel-friendly base skin
      g.fillStyle = skinHex;
      g.fillRect(0, 0, 512, 256);

      // Soft sunlit forehead lift + subtle chin depth
      const grad = g.createLinearGradient(0, 44, 0, 224);
      grad.addColorStop(0, 'rgba(255,248,236,0.12)');
      grad.addColorStop(0.58, 'rgba(0,0,0,0.0)');
      grad.addColorStop(1, 'rgba(43,23,11,0.12)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 512, 256);

      // Verified SphereGeometry mapping after rotateY(-PI/2): u=0.5 (x=256) is exact front (+Z), v=0.525 (y=122) is eye midline
      const cx = 256;
      const eyeY = 122;
      const eyeSep = 30;

      // Rosy storybook cartoon cheeks (brightest when happy, softer when neutral/upset)
      const cheekCol = mixHex(skinHex, '#e86660', 0.48);
      const cheekAlpha = m === 'happy' ? '96' : (m === 'neutral' ? '58' : '30');
      const cheekMidAlpha = m === 'happy' ? '4a' : (m === 'neutral' ? '26' : '12');
      for (const s of [-1, 1]) {
        const chx = cx + s * 46;
        const chy = eyeY + 18;
        const rg = g.createRadialGradient(chx, chy, 2, chx, chy, 18);
        rg.addColorStop(0, cheekCol + cheekAlpha);
        rg.addColorStop(0.62, cheekCol + cheekMidAlpha);
        rg.addColorStop(1, cheekCol + '00');
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(chx, chy, 18, 10.5, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Expressive illustrated eyebrows (mood-driven arch & angle)
      g.strokeStyle = mixHex(hairHex, '#2b170b', 0.42);
      g.lineWidth = 4.8;
      g.lineCap = 'round';
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSep;
        g.beginPath();
        if (m === 'happy') {
          g.moveTo(ex - s * 11, eyeY - 15.5);
          g.quadraticCurveTo(ex + s * 1, eyeY - 22.5, ex + s * 12, eyeY - 15.0);
        } else if (m === 'upset') {
          // Furrowed inward brow angle toward nose bridge
          g.moveTo(ex - s * 12, eyeY - 10.5);
          g.quadraticCurveTo(ex, eyeY - 14.5, ex + s * 11, eyeY - 19.5);
        } else {
          g.moveTo(ex - s * 11, eyeY - 15.0);
          g.quadraticCurveTo(ex, eyeY - 18.0, ex + s * 11, eyeY - 15.0);
        }
        g.stroke();
      }

      // Expressive illustrated storybook cartoon eyes (warm dark-espresso irises + crisp white catchlights)
      const irisPalette = ['#382012', '#523218', '#294c5c'];
      const irisCol = irisPalette[seed % irisPalette.length];
      for (const s of [-1, 1]) {
        const ex = cx + s * eyeSep;
        const eyeRy = m === 'upset' ? 7.6 : 9.4;

        // Clean warm cream sclera
        g.fillStyle = '#fffaf2';
        g.beginPath();
        g.ellipse(ex, eyeY, 11.2, eyeRy, 0, 0, Math.PI * 2);
        g.fill();

        // Rich cartoon iris
        g.fillStyle = irisCol;
        g.beginPath();
        g.ellipse(ex, eyeY + 0.4, 7.6, Math.min(eyeRy - 1.0, 7.8), 0, 0, Math.PI * 2);
        g.fill();

        // Deep espresso pupil
        g.fillStyle = '#211108';
        g.beginPath();
        g.arc(ex, eyeY + 0.6, 4.4, 0, Math.PI * 2);
        g.fill();

        // Sparkling app-icon style catchlight + subtle secondary twinkle
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(ex - 2.8, eyeY - 2.6, 2.7, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.arc(ex + 2.5, eyeY + 2.4, 1.25, 0, Math.PI * 2);
        g.fill();

        // Upper cartoon lash / mood eyelid contour
        if (m === 'upset') {
          // Slightly lowered skin eyelid angled inward
          g.fillStyle = skinHex;
          g.beginPath();
          g.moveTo(ex - s * 13, eyeY - 3.0);
          g.lineTo(ex + s * 13, eyeY - 9.0);
          g.lineTo(ex + s * 13, eyeY - 14.0);
          g.lineTo(ex - s * 13, eyeY - 14.0);
          g.closePath();
          g.fill();

          g.strokeStyle = '#2b170b';
          g.lineWidth = 3.8;
          g.beginPath();
          g.moveTo(ex - s * 12, eyeY - 2.6);
          g.lineTo(ex + s * 12, eyeY - 8.4);
          g.stroke();
        } else {
          g.strokeStyle = '#2b170b';
          g.lineWidth = 3.8;
          g.beginPath();
          g.moveTo(ex - 11.8, eyeY - 0.8);
          g.quadraticCurveTo(ex, eyeY - (m === 'happy' ? 12.2 : 11.0), ex + 11.8, eyeY - 0.6);
          g.stroke();
        }

        // Subtle joyful lower lid crinkle when happy
        if (m === 'happy') {
          g.strokeStyle = mixHex(skinHex, '#3b1e10', 0.30) + '99';
          g.lineWidth = 1.8;
          g.beginPath();
          g.moveTo(ex - 8.5, eyeY + 8.8);
          g.quadraticCurveTo(ex, eyeY + 11.0, ex + 8.5, eyeY + 8.8);
          g.stroke();
        }
      }

      // Soft warm nose underside shadow matching 3D cartoon nose tip
      g.fillStyle = mixHex(skinHex, '#3b1e10', 0.32) + '75';
      g.beginPath();
      g.ellipse(cx, eyeY + 17.5, 6.8, 2.8, 0, 0, Math.PI * 2);
      g.fill();

      // Friendly cartoon groomed beard (frames jawline cleanly below mouth!)
      if (hasBeard) {
        const beardCol = mixHex(hairHex, '#2b170b', 0.16);
        g.fillStyle = beardCol + 'd4';
        g.beginPath();
        g.ellipse(cx, eyeY + 41, 34, 17, 0, 0, Math.PI * 2);
        g.fill();
        // Keep clean mouth cutout on beard so smile/frown stays crystal clear
        g.fillStyle = skinHex;
        g.beginPath();
        g.ellipse(cx, eyeY + 30.5, 19, 8.5, 0, 0, Math.PI * 2);
        g.fill();
      }

      // Expressive storybook mouth driven by live mood (Happy / Neutral / Upset)
      g.strokeStyle = '#2f160d';
      g.lineCap = 'round';
      if (m === 'happy') {
        // Warm cheerful open storybook smile with subtle rosy tongue/grin warmth
        g.fillStyle = '#cf5a5a';
        g.beginPath();
        g.moveTo(cx - 16.5, eyeY + 26.5);
        g.quadraticCurveTo(cx, eyeY + 39.5, cx + 16.5, eyeY + 26.5);
        g.quadraticCurveTo(cx, eyeY + 29.0, cx - 16.5, eyeY + 26.5);
        g.closePath();
        g.fill();

        g.lineWidth = 3.4;
        g.beginPath();
        g.moveTo(cx - 17.5, eyeY + 26.2);
        g.quadraticCurveTo(cx, eyeY + 39.5, cx + 17.5, eyeY + 26.2);
        g.stroke();
      } else if (m === 'upset') {
        // Clear downturned frown
        g.lineWidth = 3.6;
        g.beginPath();
        g.moveTo(cx - 14.5, eyeY + 34.5);
        g.quadraticCurveTo(cx, eyeY + 24.5, cx + 14.5, eyeY + 34.5);
        g.stroke();
      } else {
        // Calm friendly neutral smile
        g.lineWidth = 3.2;
        g.beginPath();
        g.moveTo(cx - 12.5, eyeY + 29.5);
        g.quadraticCurveTo(cx, eyeY + 33.8, cx + 12.5, eyeY + 29.5);
        g.stroke();
      }

      const tex = new THREE.CanvasTexture(c);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = 4;
      cache.faceTextures.set(key, tex);
      return tex;
    }

    // 6. Mottled & Dorsal-Ventral Canine Fur Coat Texture
    function getDogCoatTexture(coatHex, accentHex, pattern) {
      const key = `${coatHex}_${accentHex}_${pattern}`;
      if (cache.dogCoatTextures.has(key)) return cache.dogCoatTextures.get(key);

      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = coatHex;
      g.fillRect(0, 0, 256, 256);

      const coatDark = mixHex(coatHex, '#1c120b', 0.22);
      const coatLight = mixHex(coatHex, '#f8f1e5', 0.20);

      // Smooth dorsal-to-ventral coat countershading (v=0 is top spine, v=1 is pale belly!)
      if (pattern === 'saddle' || pattern === 'husky' || pattern === 'cream_belly') {
        const ventralCol = pattern === 'husky' ? '#f0eae0' : mixHex(coatHex, accentHex, 0.65);
        const grad = g.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, coatDark);
        grad.addColorStop(0.30, coatHex);
        grad.addColorStop(0.66, coatHex);
        grad.addColorStop(0.90, ventralCol);
        grad.addColorStop(1.0, ventralCol);
        g.fillStyle = grad;
        g.fillRect(0, 0, 256, 256);
      }

      if (pattern === 'saddle') {
        const saddleGrad = g.createRadialGradient(128, 64, 16, 128, 68, 86);
        const saddleCol = mixHex(coatHex, '#1e1610', 0.54);
        saddleGrad.addColorStop(0, saddleCol + 'dd');
        saddleGrad.addColorStop(0.75, saddleCol + '99');
        saddleGrad.addColorStop(1, saddleCol + '00');
        g.fillStyle = saddleGrad;
        g.beginPath();
        g.ellipse(128, 68, 86, 56, 0, 0, Math.PI * 2);
        g.fill();
      } else if (pattern === 'spots') {
        const sr = seededRand(hashStr(key));
        g.fillStyle = mixHex(accentHex, '#2a221c', 0.55);
        for (let i = 0; i < 16; i++) {
          g.beginPath();
          g.ellipse(24 + sr() * 208, 24 + sr() * 190, 9 + sr() * 13, 7 + sr() * 11, sr() * Math.PI, 0, Math.PI * 2);
          g.fill();
        }
      }

      // Fine directional fur strokes across entire coat
      const r = seededRand(hashStr(key) + 17);
      for (let i = 0; i < 2000; i++) {
        const x = r() * 256;
        const y = r() * 256;
        const len = 6 + r() * 11;
        g.strokeStyle = r() > 0.48 ? coatLight + '36' : coatDark + '30';
        g.lineWidth = 0.9 + r() * 0.8;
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

    function getClothMat(hex) {
      return getMat(`cloth_${hex}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color(hex),
        gradientMap: toonGradient
      }), 0.0, 0.90, 0.95));
    }

    function getTorsoMat(outerHex, innerHex, hasJacket, isStaff) {
      return getMat(`torso_${outerHex}_${innerHex}_${hasJacket ? 1 : 0}_${isStaff ? 1 : 0}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        map: getTorsoTexture(outerHex, innerHex, hasJacket, isStaff),
        gradientMap: toonGradient
      }), 0.0, 0.90, 1.0));
    }

    function getSkinMat(hex) {
      return getMat(`skin_${hex}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color(hex),
        gradientMap: toonGradient
      }), 0.04, 0.88, 1.05));
    }

    function getFaceMat(skinHex, hairHex, hasBeard, seed, mood = 'happy') {
      const m = (mood === 'upset' || mood === 'neutral') ? mood : 'happy';
      return getMat(`face_${skinHex}_${hairHex}_${hasBeard ? 1 : 0}_${seed % 3}_${m}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        map: getFaceTexture(skinHex, hairHex, hasBeard, seed, m),
        gradientMap: toonGradient
      }), 0.03, 0.88, 0.90));
    }

    function getHairMat(hex) {
      return getMat(`hair_${hex}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color(hex),
        gradientMap: toonGradient
      }), 0.16, 0.82, 1.15));
    }

    function getFurMat(coatHex, accentHex, pattern) {
      return getMat(`fur_${coatHex}_${accentHex}_${pattern}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        map: getDogCoatTexture(coatHex, accentHex, pattern),
        gradientMap: toonGradient
      }), 0.06, 0.85, 1.25));
    }

    function getLeatherMat(hex) {
      return getMat(`leather_${hex}`, () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color(hex),
        gradientMap: toonGradient
      }), 0.18, 0.82, 1.0));
    }

    function getWetNoseMat() {
      return getMat('wet_nose', () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color('#2b170b'),
        gradientMap: toonGradient
      }), 0.44, 0.74, 0.85));
    }

    function getDogEyeMat() {
      return getMat('dog_eye', () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color('#231208'),
        gradientMap: toonGradient
      }), 0.40, 0.76, 0.55));
    }

    function getCatchlightMat() {
      return getMat('catchlight_white', () => new THREE.MeshBasicMaterial({
        color: new THREE.Color('#ffffff')
      }));
    }

    function getTongueMat() {
      return getMat('dog_tongue', () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color('#f07d8b'),
        gradientMap: toonGradient
      }), 0.18, 0.80, 0.8));
    }

    function getMouthDarkMat() {
      return getMat('dog_mouth_dark', () => new THREE.MeshBasicMaterial({
        color: new THREE.Color('#2b140c')
      }));
    }

    function getBrassMat() {
      return getMat('brass_tag', () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color('#f7c531'),
        gradientMap: toonGradient
      }), 0.34, 0.74, 1.3));
    }

    function getSunglassLensMat() {
      return getMat('sunglass_lens', () => enhanceCharToonMat(new THREE.MeshToonMaterial({
        color: new THREE.Color('#17202b'),
        gradientMap: toonGradient
      }), 0.48, 0.70, 1.1));
    }

    // Inverted-hull dark-espresso toon ink outline helper
    function addToonOutline(mesh, sx = 1.07, sy = sx, sz = sx) {
      const outline = new THREE.Mesh(mesh.geometry, inkOutlineMat);
      outline.scale.set(sx, sy, sz);
      outline.castShadow = false;
      outline.receiveShadow = false;
      outline.userData.isToonOutline = true;
      mesh.add(outline);
      return outline;
    }

    // ---------- OUTWARD-WINDING LOFT BUILDERS (VERIFIED CCW OUTWARD NORMALS!) ----------

    // Loft helper along Y (for human torso, pelvis, tapered limbs & rounded caps)
    // Angle a goes 0 -> 2*PI around Y: pos = (cos(a)*wx, y, sin(a)*dz).
    // Note: as a increases, point moves clockwise viewed from +Y, so outward CCW quad is (a, d, b) & (a, c, d)!
    function buildLoftedTube(rings, segs, capBottom, capTop, squirclePower = 0.84) {
      const positions = [];
      const uvs = [];
      const indices = [];
      const ringCount = rings.length;
      const stride = segs + 1;

      for (let r = 0; r < ringCount; r++) {
        const ring = rings[r];
        const v = r / Math.max(1, ringCount - 1);
        const zOff = ring.zOff || 0;
        const xOff = ring.xOff || 0;
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const a = u * Math.PI * 2;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          const sqC = Math.sign(ca) * Math.pow(Math.abs(ca), squirclePower);
          const sqS = Math.sign(sa) * Math.pow(Math.abs(sa), squirclePower);
          positions.push(xOff + sqC * ring.wx, ring.y, zOff + sqS * ring.dz);
          uvs.push(u, v);
        }
      }
      for (let r = 0; r < ringCount - 1; r++) {
        for (let s = 0; s < segs; s++) {
          const a = r * stride + s;
          const b = a + 1;
          const c = (r + 1) * stride + s;
          const d = c + 1;
          // Outward CCW winding!
          indices.push(a, d, b, a, c, d);
        }
      }
      if (capBottom) {
        const centerIdx = positions.length / 3;
        const r0 = rings[0];
        positions.push(r0.xOff || 0, r0.y, r0.zOff || 0);
        uvs.push(0.5, 0);
        for (let s = 0; s < segs; s++) {
          // Bottom cap outward normal = (0, -1, 0)
          indices.push(centerIdx, s, s + 1);
        }
      }
      if (capTop) {
        const centerIdx = positions.length / 3;
        const base = (ringCount - 1) * stride;
        const rLast = rings[ringCount - 1];
        positions.push(rLast.xOff || 0, rLast.y, rLast.zOff || 0);
        uvs.push(0.5, 1);
        for (let s = 0; s < segs; s++) {
          // Top cap outward normal = (0, +1, 0)
          indices.push(centerIdx, base + s + 1, base + s);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      weldLoftSeamNormals(geo, ringCount, segs);
      return geo;
    }

    // Smooth tapered capsule-limb builder along Y (rounded spherical caps at BOTH ends -> ZERO flat cylinder lids or gaps!)
    function buildTaperedLimbGeo(topR, botR, bodyLen, segs = 12, squircle = 0.96) {
      const half = bodyLen * 0.5;
      const rings = [
        { y: -half - botR * 0.92, wx: botR * 0.20, dz: botR * 0.20 },
        { y: -half - botR * 0.62, wx: botR * 0.74, dz: botR * 0.74 },
        { y: -half,               wx: botR,        dz: botR },
        { y: 0,                   wx: (topR + botR) * 0.51, dz: (topR + botR) * 0.51 },
        { y: half,                wx: topR,        dz: topR },
        { y: half + topR * 0.62,  wx: topR * 0.74, dz: topR * 0.74 },
        { y: half + topR * 0.92,  wx: topR * 0.20, dz: topR * 0.20 }
      ];
      return buildLoftedTube(rings, segs, true, true, squircle);
    }

    // Loft helper along Z with asymmetric top/bottom radii (for realistic canine torsos, heads, necks & muzzles)
    // Angle a goes 0 -> 2*PI around +Z: pos = (cos(a)*rx, yOff + sin(a)*ry, z).
    // As a increases (b-a = +Y) and r increases (c-a = +Z), outward normal is +X = (b-a) x (c-a), so outward CCW quad is (a, b, d) & (a, d, c)!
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
          const sqC = Math.sign(ca) * Math.pow(Math.abs(ca), 0.90);
          const sqS = Math.sign(sa) * Math.pow(Math.abs(sa), 0.90);
          positions.push(sqC * rx, ring.yOff + sqS * ry, ring.z);
          // Map vCoat so 0.0 is top spine (a=PI/2) and 1.0 is belly (a=3PI/2)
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
          // Outward CCW winding!
          indices.push(a, b, d, a, d, c);
        }
      }
      // Back end cap (normal points -Z)
      const backCenter = positions.length / 3;
      positions.push(0, rings[0].yOff, rings[0].z - 0.010);
      uvs.push(0, 0.5);
      for (let s = 0; s < segs; s++) {
        indices.push(backCenter, s + 1, s);
      }
      // Front end cap (normal points +Z)
      const frontCenter = positions.length / 3;
      const lastBase = (ringCount - 1) * stride;
      positions.push(0, rings[ringCount - 1].yOff, rings[ringCount - 1].z + 0.010);
      uvs.push(1, 0.5);
      for (let s = 0; s < segs; s++) {
        indices.push(frontCenter, lastBase + s, lastBase + s + 1);
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      weldLoftSeamNormals(geo, ringCount, segs);
      return geo;
    }

    // ---------- SCULPTED ANATOMICAL GEOMETRIES (SOLID OUTWARD NORMALS, SEAMLESS JOINTS) ----------

    // A. Sculpted Human Cranium (proper temples, cheekbones, tapered jawline & chin)
    function buildHumanHeadGeo() {
      const geo = new THREE.SphereGeometry(1, 22, 16);
      // Rotate first so SphereGeometry u=0.5 (+X) faces +Z (forward in rig local space!)
      geo.rotateY(-Math.PI * 0.5);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);

        let rx = 0.072; // Left-right width (temples & cheekbones)
        let ry = 0.094; // Vertical height (crown to chin)
        let rz = 0.081; // Front-back depth (occiput to face)

        if (y < 0) {
          const jawT = Math.min(1, -y);
          rx *= (1.0 - jawT * 0.28);
          rz *= (1.0 - jawT * 0.16);
          if (z > 0) {
            rz *= (1.0 + jawT * 0.07);
          }
        } else {
          rx *= (1.0 - y * 0.06);
        }

        if (Math.abs(x) > 0.65) {
          rx *= 0.96;
        }

        pos.setXYZ(i, x * rx, y * ry, z * rz);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // B. Sculpted Tapered Human Torso (structured rounded shoulders -> chest -> natural waist -> smooth shirt/jacket hem)
    function buildHumanTorsoGeo() {
      const rings = [
        { y: -0.015, wx: 0.106, dz: 0.068 }, // Soft hem overlap over waistband
        { y:  0.008, wx: 0.110, dz: 0.072 }, // Hem fullness
        { y:  0.075, wx: 0.104, dz: 0.068 }, // Natural waist taper
        { y:  0.175, wx: 0.125, dz: 0.078 }, // Chest / ribcage
        { y:  0.250, wx: 0.142, dz: 0.075 }, // Broad natural shoulders
        { y:  0.288, wx: 0.116, dz: 0.064 }, // Trapezius slope into neck
        { y:  0.308, wx: 0.056, dz: 0.052 }  // Collar base
      ];
      return buildLoftedTube(rings, 18, true, true, 0.84);
    }

    // C. Sculpted Human Pelvis / Hips (smooth waistband + full hip/seat volume)
    function buildHumanPelvisGeo() {
      const rings = [
        { y: -0.068, wx: 0.100, dz: 0.066 },
        { y: -0.018, wx: 0.108, dz: 0.072 },
        { y:  0.036, wx: 0.105, dz: 0.069 },
        { y:  0.066, wx: 0.098, dz: 0.064 }
      ];
      return buildLoftedTube(rings, 16, true, true, 0.86);
    }

    // D. Sculpted Low-Profile Sneaker (rounded toe box + ankle collar + flat sole)
    function buildShoeGeo() {
      const shape = new THREE.Shape();
      shape.moveTo(-0.044, 0.0);
      shape.lineTo(0.084, 0.0);
      shape.lineTo(0.090, 0.014);
      shape.quadraticCurveTo(0.084, 0.032, 0.046, 0.038);
      shape.lineTo(0.014, 0.050);
      shape.lineTo(-0.036, 0.048);
      shape.lineTo(-0.046, 0.018);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.052,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.006,
        bevelSegments: 3
      });
      geo.translate(0, 0, -0.026);
      // Orient so +Z is forward toe and +Y is up
      geo.rotateY(-Math.PI * 0.5);
      geo.computeVertexNormals();
      return geo;
    }

    // E. Sculpted Continuous Canine Torso (deep athletic brisket -> tucked flank/waist -> muscular rounded croup)
    function buildCanineTorsoGeo(lenMul = 1.0, widMul = 1.0, chestDepth = 1.0) {
      const rings = [
        { z: -0.238 * lenMul, yOff:  0.012, rx: 0.044 * widMul, ryTop: 0.044, ryBot: 0.036 },
        { z: -0.190 * lenMul, yOff:  0.016, rx: 0.086 * widMul, ryTop: 0.082, ryBot: 0.068 }, // Muscular haunches
        { z: -0.105 * lenMul, yOff:  0.020, rx: 0.074 * widMul, ryTop: 0.074, ryBot: 0.054 }, // Tucked waist / flank
        { z: -0.010 * lenMul, yOff:  0.012, rx: 0.084 * widMul, ryTop: 0.082, ryBot: 0.078 * chestDepth }, // Ribcage
        { z:  0.098 * lenMul, yOff:  0.000, rx: 0.094 * widMul, ryTop: 0.090, ryBot: 0.098 * chestDepth }, // Deep brisket
        { z:  0.188 * lenMul, yOff:  0.012, rx: 0.080 * widMul, ryTop: 0.084, ryBot: 0.078 * chestDepth }, // Shoulders / forechest
        { z:  0.235 * lenMul, yOff:  0.026, rx: 0.046 * widMul, ryTop: 0.048, ryBot: 0.042 }  // Sternum taper
      ];
      return buildAsymmetricLoftZ(rings, 16);
    }

    // F. Sculpted Canine Cranium (broad brow, gentle forehead stop, softly rounded cheeks)
    function buildCanineHeadGeo(widMul = 1.0) {
      const rings = [
        { z: -0.090, yOff:  0.004, rx: 0.044 * widMul, ryTop: 0.044, ryBot: 0.036 },
        { z: -0.048, yOff:  0.010, rx: 0.080 * widMul, ryTop: 0.076, ryBot: 0.058 },
        { z:  0.018, yOff:  0.008, rx: 0.078 * widMul, ryTop: 0.072, ryBot: 0.056 },
        { z:  0.066, yOff:  0.000, rx: 0.060 * widMul, ryTop: 0.052, ryBot: 0.044 },
        { z:  0.090, yOff: -0.008, rx: 0.038 * widMul, ryTop: 0.032, ryBot: 0.028 }
      ];
      return buildAsymmetricLoftZ(rings, 14);
    }

    // G. Sculpted Canine Tapered Wedge Muzzle (broad cheek transition -> tapered nasal bridge -> gentle chin)
    function buildCanineMuzzleGeo(lenMul = 1.0, widMul = 1.0) {
      const rings = [
        { z: -0.024,          yOff:  0.004, rx: 0.058 * widMul, ryTop: 0.042, ryBot: 0.036 },
        { z:  0.036 * lenMul, yOff:  0.001, rx: 0.044 * widMul, ryTop: 0.032, ryBot: 0.028 },
        { z:  0.088 * lenMul, yOff: -0.002, rx: 0.032 * widMul, ryTop: 0.024, ryBot: 0.021 },
        { z:  0.112 * lenMul, yOff: -0.003, rx: 0.022 * widMul, ryTop: 0.018, ryBot: 0.015 }
      ];
      return buildAsymmetricLoftZ(rings, 12);
    }

    // H. Sculpted Muscular Canine Neck (smoothly tapered from chest/withers up to skull base)
    function buildCanineNeckGeo() {
      const rings = [
        { y: -0.025, wx: 0.076, dz: 0.082 }, // Broad chest/withers collar base
        { y:  0.030, wx: 0.066, dz: 0.072 },
        { y:  0.090, wx: 0.056, dz: 0.062 },
        { y:  0.135, wx: 0.048, dz: 0.054 }  // Skull base
      ];
      return buildLoftedTube(rings, 14, true, true, 0.94);
    }

    // I. Sculpted Natural Perked Ear Pinna (well-proportioned curved triangular canine ear)
    function buildPerkedEarGeo() {
      const shape = new THREE.Shape();
      shape.moveTo(-0.028, -0.008);
      shape.lineTo(0.028, -0.008);
      shape.quadraticCurveTo(0.024, 0.044, 0.005, 0.086);
      shape.quadraticCurveTo(-0.002, 0.092, -0.008, 0.085);
      shape.quadraticCurveTo(-0.024, 0.044, -0.028, -0.008);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.011,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2
      });
      geo.translate(0, 0, -0.0055);
      geo.computeVertexNormals();
      return geo;
    }

    // J. Sculpted Soft Folded Drop Ear Flap (Lab/Golden/Beagle/Dachshund)
    function buildDropEarGeo() {
      const shape = new THREE.Shape();
      shape.moveTo(-0.026, 0.012);
      shape.lineTo(0.026, 0.012);
      shape.quadraticCurveTo(0.038, -0.042, 0.025, -0.094);
      shape.quadraticCurveTo(0.002, -0.114, -0.023, -0.092);
      shape.quadraticCurveTo(-0.034, -0.042, -0.026, 0.012);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.005,
        bevelSegments: 2
      });
      geo.translate(0, 0, -0.006);
      geo.computeVertexNormals();
      return geo;
    }

    // K. Sculpted Flat-Bottomed Canine Paw
    function buildPawGeo() {
      const geo = new THREE.SphereGeometry(1, 10, 8);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) * 0.030;
        let y = pos.getY(i) * 0.018;
        let z = pos.getZ(i) * 0.038;
        if (y < 0) y *= 0.25;
        pos.setXYZ(i, x, y + 0.005, z + 0.012);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // L. Rounded Soft Hand (replaces boxy square paddle!)
    function buildHandGeo() {
      const geo = new THREE.SphereGeometry(1, 10, 8);
      geo.scale(0.019, 0.032, 0.024);
      geo.computeVertexNormals();
      return geo;
    }

    // M. Softly Rounded Canine Nose Pad
    function buildDogNoseGeo() {
      const geo = new THREE.SphereGeometry(1, 10, 8);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i) * 0.020;
        let y = pos.getY(i) * 0.014;
        const z = pos.getZ(i) * 0.014;
        if (y < 0) y *= 0.85;
        pos.setXYZ(i, x, y, z);
      }
      geo.computeVertexNormals();
      return geo;
    }

    // N. Open-Face Sculpted Hair & Headscarf Shell Builder
    // Angle-dependent hemline keeps the entire front face (eyebrows, eyes, nose, cheeks, mouth) 100% open
    // while giving generous radial clearance (+14mm..+18mm) over crown, temples & nape -> ZERO bald spots!
    function buildOpenFaceShellGeo(opts = {}) {
      const rx = opts.rx || 0.088;
      const ry = opts.ry || 0.109;
      const rz = opts.rz || 0.094;
      const yOff = opts.yOff !== undefined ? opts.yOff : 0.002;
      const zOff = opts.zOff !== undefined ? opts.zOff : -0.005;
      const frontTheta = opts.frontTheta || (Math.PI * 0.29); // ~52 deg -> front hairline cleanly above brows (y >= +0.056)
      const backTheta = opts.backTheta || (Math.PI * 0.72);   // ~130 deg -> full rear nape coverage (y <= -0.064)
      const curvePow = opts.curvePow || 0.92;
      const faceSideFrame = !!opts.faceSideFrame;
      const azSegs = 24;
      const latSegs = 12;

      const positions = [];
      const uvs = [];
      const indices = [];
      const stride = azSegs + 1;

      for (let r = 0; r <= latSegs; r++) {
        const t = r / latSegs; // 0 = crown north pole, 1 = hairline/nape hemline
        // Gently tuck the final rim ring toward the cranium so hairline & nape hug naturally without floating
        const rimTuck = t > 0.86 ? (1.0 - ((t - 0.86) / 0.14) * 0.11) : 1.0;

        for (let s = 0; s <= azSegs; s++) {
          const u = s / azSegs;
          const a = u * Math.PI * 2; // 0 = +Z (front center), PI/2 = +X (left temple), PI = -Z (back nape)
          const sinA = Math.sin(a);
          const cosA = Math.cos(a);
          const backT = 0.5 * (1.0 - cosA); // 0 at front forehead, 0.5 at ears/temples, 1 at back nape

          let maxTheta;
          if (faceSideFrame) {
            // Headscarf framing: high over forehead (|a| < 45 deg), then sweeping gracefully behind outer cheeks & around neck
            const cheekT = Math.max(0, Math.min(1, (backT - 0.14) / 0.36));
            const smoothCheek = cheekT * cheekT * (3 - 2 * cheekT);
            maxTheta = frontTheta + (backTheta - frontTheta) * smoothCheek;
          } else {
            maxTheta = frontTheta + (backTheta - frontTheta) * Math.pow(backT, curvePow);
          }

          const theta = Math.max(0.002, t * maxTheta);
          const sinT = Math.sin(theta);
          const cosT = Math.cos(theta);

          const x = sinA * sinT * rx * rimTuck;
          const y = yOff + cosT * ry * (t > 0.86 ? (1.0 - ((t - 0.86) / 0.14) * 0.03) : 1.0);
          const z = zOff + cosA * sinT * rz * rimTuck;

          positions.push(x, y, z);
          uvs.push(u, 1.0 - t);
        }
      }

      for (let r = 0; r < latSegs; r++) {
        for (let s = 0; s < azSegs; s++) {
          const i0 = r * stride + s;
          const i1 = i0 + 1;
          const i2 = (r + 1) * stride + s;
          const i3 = i2 + 1;
          // Outward CCW winding: (i2 - i0) points south (-Y), (i1 - i0) points +X at +Z -> cross = +Z (outward!)
          indices.push(i0, i2, i1, i1, i2, i3);
        }
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      weldLoftSeamNormals(geo, latSegs + 1, azSegs);
      return geo;
    }

    // N2. Smooth Volumetric Long Hair Drape (frames behind cheeks & shoulders -> ZERO face overlap & ZERO bald-spot clipping!)
    function buildLongHairBackGeo() {
      const rings = [
        { y: -0.142, wx: 0.098, dz: 0.042, zOff: -0.068 }, // Soft tapered ends
        { y: -0.065, wx: 0.104, dz: 0.058, zOff: -0.050 }, // Mid shoulder drape
        { y:  0.008, wx: 0.096, dz: 0.066, zOff: -0.034 }, // Rear/side framing strictly behind face plane (front Z <= +0.032)
        { y:  0.068, wx: 0.088, dz: 0.072, zOff: -0.018 }, // High crown blend inside open-face hair cap
        { y:  0.106, wx: 0.044, dz: 0.046, zOff: -0.008 }  // Crown top
      ];
      return buildLoftedTube(rings, 16, true, true, 0.90);
    }

    // O. Sculpted Curved Ponytail
    function buildPonytailGeo() {
      const rings = [
        { y: -0.115, wx: 0.010, dz: 0.010, zOff: -0.042 },
        { y: -0.065, wx: 0.024, dz: 0.026, zOff: -0.032 },
        { y: -0.015, wx: 0.028, dz: 0.030, zOff: -0.016 },
        { y:  0.020, wx: 0.018, dz: 0.018, zOff:  0.000 }
      ];
      return buildLoftedTube(rings, 10, true, true, 0.95);
    }

    // P. Sculpted Curved Cap Visor (replaces flat plank!)
    function buildCapVisorGeo() {
      const shape = new THREE.Shape();
      shape.moveTo(-0.060, 0.0);
      shape.quadraticCurveTo(-0.054, 0.056, 0.0, 0.066);
      shape.quadraticCurveTo(0.054, 0.056, 0.060, 0.0);
      shape.quadraticCurveTo(0.0, 0.014, -0.060, 0.0);
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.006,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 2
      });
      geo.rotateX(Math.PI * 0.5);
      // Slight natural visor curve across X
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        pos.setY(i, y - x * x * 1.2 - z * 0.06);
      }
      geo.computeVertexNormals();
      return geo;
    }

    cache.geometries.humanHead = buildHumanHeadGeo();
    cache.geometries.humanTorso = buildHumanTorsoGeo();
    cache.geometries.humanPelvis = buildHumanPelvisGeo();
    cache.geometries.shoe = buildShoeGeo();
    cache.geometries.neck = buildTaperedLimbGeo(0.034, 0.042, 0.070, 12);
    // Seamless rounded-end limbs (ZERO gaps or flat cylinder caps at shoulders, elbows, hips, or knees!)
    cache.geometries.thigh = buildTaperedLimbGeo(0.054, 0.041, 0.178, 12);
    cache.geometries.calf = buildTaperedLimbGeo(0.040, 0.030, 0.184, 12);
    cache.geometries.upperArm = buildTaperedLimbGeo(0.039, 0.031, 0.132, 12);
    cache.geometries.forearm = buildTaperedLimbGeo(0.030, 0.023, 0.130, 12);
    cache.geometries.hand = buildHandGeo();
    cache.geometries.noseBridge = new THREE.ConeGeometry(0.0095, 0.022, 6);
    cache.geometries.earFlat = new THREE.SphereGeometry(0.015, 8, 6);
    cache.geometries.earFlat.scale(0.45, 1.0, 0.72);
    cache.geometries.hairCrownFull = buildOpenFaceShellGeo({
      rx: 0.088, ry: 0.110, rz: 0.094, yOff: 0.002, zOff: -0.005,
      frontTheta: Math.PI * 0.28, backTheta: Math.PI * 0.73, curvePow: 0.90
    });
    cache.geometries.hairCrownShort = buildOpenFaceShellGeo({
      rx: 0.086, ry: 0.108, rz: 0.092, yOff: 0.002, zOff: -0.005,
      frontTheta: Math.PI * 0.27, backTheta: Math.PI * 0.67, curvePow: 0.92
    });
    cache.geometries.hairCrownUnderHat = buildOpenFaceShellGeo({
      rx: 0.083, ry: 0.104, rz: 0.089, yOff: 0.001, zOff: -0.006,
      frontTheta: Math.PI * 0.24, backTheta: Math.PI * 0.71, curvePow: 0.96
    });
    cache.geometries.hijabWrap = buildOpenFaceShellGeo({
      rx: 0.094, ry: 0.113, rz: 0.099, yOff: 0.002, zOff: -0.008,
      frontTheta: Math.PI * 0.29, backTheta: Math.PI * 0.88, faceSideFrame: true
    });
    cache.geometries.longHairBack = buildLongHairBackGeo();
    cache.geometries.ponytail = buildPonytailGeo();
    cache.geometries.capVisor = buildCapVisorGeo();

    // Dog sculpted anatomical parts
    cache.geometries.dogNeck = buildCanineNeckGeo();
    cache.geometries.dogPerkedEar = buildPerkedEarGeo();
    cache.geometries.dogDropEar = buildDropEarGeo();
    cache.geometries.dogPaw = buildPawGeo();
    cache.geometries.dogCollar = new THREE.TorusGeometry(0.066, 0.013, 8, 18);
    cache.geometries.dogTag = new THREE.CylinderGeometry(0.017, 0.017, 0.005, 12);
    // Seamless muscular canine limbs with rounded shoulder/hip/knee caps!
    cache.geometries.dogUpperLeg = buildTaperedLimbGeo(0.042, 0.027, 0.100, 10);
    cache.geometries.dogLowerLeg = buildTaperedLimbGeo(0.025, 0.019, 0.106, 10);
    cache.geometries.dogHindThigh = buildTaperedLimbGeo(0.054, 0.032, 0.108, 10);
    cache.geometries.dogHindHock = buildTaperedLimbGeo(0.026, 0.019, 0.104, 10);
    cache.geometries.dogTailSeg = buildTaperedLimbGeo(0.020, 0.030, 0.086, 10);
    cache.geometries.dogTailTip = buildTaperedLimbGeo(0.011, 0.024, 0.088, 10);
    cache.geometries.dogNose = buildDogNoseGeo();
    cache.geometries.dogEye = new THREE.SphereGeometry(0.0155, 12, 10);
    cache.geometries.dogEyeCatchlight = new THREE.SphereGeometry(0.0048, 8, 6);
    cache.geometries.dogTongue = new THREE.SphereGeometry(0.016, 10, 8);
    cache.geometries.dogRuff = new THREE.SphereGeometry(0.064, 12, 10);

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
    cache.getTorsoMat = getTorsoMat;
    cache.getSkinMat = getSkinMat;
    cache.getFaceMat = getFaceMat;
    cache.getHairMat = getHairMat;
    cache.getFurMat = getFurMat;
    cache.getLeatherMat = getLeatherMat;
    cache.getWetNoseMat = getWetNoseMat;
    cache.getDogEyeMat = getDogEyeMat;
    cache.getCatchlightMat = getCatchlightMat;
    cache.getTongueMat = getTongueMat;
    cache.getMouthDarkMat = getMouthDarkMat;
    cache.getBrassMat = getBrassMat;
    cache.getSunglassLensMat = getSunglassLensMat;
    cache.addToonOutline = addToonOutline;
    cache.inkOutlineMat = inkOutlineMat;
    cache.toonGradient = toonGradient;

    return cache;
  }

  function enableShadows(obj) {
    obj.traverse((child) => {
      if (child.isMesh && !child.userData.isToonOutline) {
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
      ? mixHex(cfg.staffColor || '#2f7a4d', '#2b3430', 0.14)
      : NATURAL_SHIRTS[Math.abs(cfg.shirtIdx || seed) % NATURAL_SHIRTS.length];
    const hasJacket = !isStaff && (seed % 3 !== 0);
    const shortSleeves = !isStaff && !hasJacket && (seed % 2 === 0);
    const outerCol = isStaff
      ? baseShirt
      : (hasJacket ? NATURAL_JACKETS[(seed >> 1) % NATURAL_JACKETS.length] : baseShirt);
    const innerShirtCol = hasJacket ? '#e8e2d6' : baseShirt;
    const pantsHex = isStaff
      ? '#2b333e'
      : NATURAL_PANTS[(seed >> 2) % NATURAL_PANTS.length];
    const hasBackpack = !isStaff && (seed % 4 === 1);
    const hasBeard = !isStaff && (style === 3 || style === 6) && (seed % 2 === 0);
    const hasSunglasses = !isStaff && (seed % 9 === 0);

    const skinMat = assets.getSkinMat(skinHex);
    const faceMat = assets.getFaceMat(skinHex, hairHex, hasBeard, seed);
    const hairMat = assets.getHairMat(hairHex);
    const torsoMat = assets.getTorsoMat(outerCol, innerShirtCol, hasJacket, isStaff);
    const outerMat = assets.getClothMat(outerCol, 0.90);
    const pantsMat = assets.getClothMat(pantsHex, 0.93);
    const beltMat = assets.getLeatherMat('#3a291e');
    const shoeMat = assets.getLeatherMat(seed % 2 === 0 ? '#2f353f' : '#5e4431');
    const soleMat = assets.getClothMat('#e5e0d6', 0.85);

    const G = assets.geometries;

    // 1. Pelvis + Flush Fitted Waistband (tucked cleanly under torso hem)
    const pelvis = new THREE.Mesh(G.humanPelvis, pantsMat);
    pelvis.position.set(0, 0.435, 0);
    assets.addToonOutline(pelvis, 1.06, 1.04, 1.08);
    bodyPivot.add(pelvis);

    if (!hasJacket) {
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.100, 0.102, 0.020, 16), beltMat);
      belt.scale.set(1.0, 1.0, 0.65);
      belt.position.set(0, 0.478, 0);
      bodyPivot.add(belt);
    }

    // 2. Seamless Articulated Legs (Hip -> Tapered Rounded Thigh -> Knee -> Calf -> Flat-Soled Sneaker)
    const makeLeg = (sideX) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, 0.415, 0);
      bodyPivot.add(hip);

      const thigh = new THREE.Mesh(G.thigh, pantsMat);
      thigh.position.set(0, -0.095, 0);
      assets.addToonOutline(thigh, 1.08, 1.02, 1.08);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.198, 0);
      hip.add(knee);

      const calf = new THREE.Mesh(G.calf, pantsMat);
      calf.position.set(0, -0.098, 0);
      assets.addToonOutline(calf, 1.09, 1.02, 1.09);
      knee.add(calf);

      const shoe = new THREE.Mesh(G.shoe, shoeMat);
      shoe.position.set(0, -0.214, 0.008);
      assets.addToonOutline(shoe, 1.08, 1.08, 1.06);
      knee.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.011, 0.132), soleMat);
      sole.position.set(0, -0.212, 0.024);
      knee.add(sole);

      return { hip, knee };
    };
    const legL = makeLeg(-0.052);
    const legR = makeLeg(0.052);

    // 3. Upper Body Pivot (Cel-Shaded Sculpted Torso + Dark Ink Outline + Optional Rucksack)
    const upperPivot = new THREE.Group();
    upperPivot.position.set(0, 0.482, 0);
    bodyPivot.add(upperPivot);

    const torso = new THREE.Mesh(G.humanTorso, torsoMat);
    assets.addToonOutline(torso, 1.055, 1.03, 1.08);
    upperPivot.add(torso);

    // Subtle sculpted collar ring at top of shirt/jacket
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.011, 8, 16), outerMat);
    collarRing.rotation.x = Math.PI * 0.5;
    collarRing.position.set(0, 0.304, 0.002);
    upperPivot.add(collarRing);

    // Staff brass utility badge
    if (isStaff) {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.020, 0.008), assets.getBrassMat());
      badge.position.set(0.048, 0.215, 0.076);
      upperPivot.add(badge);
    }

    // Structured Soft-Cornered Canvas Daypack
    if (hasBackpack) {
      const packCols = ['#364959', '#6e4934', '#3f5741', '#4b4e54'];
      const packMat = assets.getClothMat(packCols[seed % packCols.length], 0.92);
      const packGeo = buildLoftedTubeHelper(THREE, [
        { y: 0.055, wx: 0.078, dz: 0.044 },
        { y: 0.085, wx: 0.084, dz: 0.048 },
        { y: 0.225, wx: 0.080, dz: 0.045 },
        { y: 0.258, wx: 0.064, dz: 0.036 }
      ], 14, 0.72);
      const pack = new THREE.Mesh(packGeo, packMat);
      pack.position.set(0, 0, -0.104);
      upperPivot.add(pack);
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.036, 0.072), assets.getLeatherMat('#4a3525'));
      flap.position.set(0, 0.244, -0.105);
      upperPivot.add(flap);
    }

    // 4. Seamless Articulated Arms (Tucked Rounded Shoulder Deltoid -> Upper Arm -> Elbow -> Forearm -> Rounded Hand)
    const makeArm = (sideX) => {
      const shoulder = new THREE.Group();
      // Tucked smoothly into the sculpted torso shoulder slope (ZERO detached stick gap!)
      shoulder.position.set(sideX, 0.252, 0);
      upperPivot.add(shoulder);

      const upperMat = outerMat;
      const lowerMat = shortSleeves ? skinMat : outerMat;

      // Soft rounded deltoid shoulder cap blending arm into torso
      const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), upperMat);
      deltoid.scale.set(0.95, 1.05, 0.95);
      shoulder.add(deltoid);

      const uArm = new THREE.Mesh(G.upperArm, upperMat);
      uArm.position.set(0, -0.076, 0);
      assets.addToonOutline(uArm, 1.10, 1.03, 1.10);
      shoulder.add(uArm);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.150, 0);
      shoulder.add(elbow);

      const fArm = new THREE.Mesh(G.forearm, lowerMat);
      fArm.position.set(0, -0.074, 0);
      assets.addToonOutline(fArm, 1.11, 1.03, 1.11);
      elbow.add(fArm);

      const hand = new THREE.Mesh(G.hand, skinMat);
      hand.position.set(0, -0.156, 0.004);
      elbow.add(hand);

      const handAnchor = new THREE.Object3D();
      handAnchor.position.set(0, -0.166, 0.014);
      elbow.add(handAnchor);

      return { shoulder, elbow, handAnchor };
    };
    const armL = makeArm(-0.132);
    const armR = makeArm(0.132);

    // 5. Neck & Expressive Cartoon Head Pivot (Slightly Larger Charismatic Proportions + Non-Clipping Hair + Ink Outlines)
    const neck = new THREE.Mesh(G.neck, skinMat);
    neck.position.set(0, 0.330, 0);
    upperPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.428, 0.004);
    headPivot.scale.setScalar(1.10);
    upperPivot.add(headPivot);

    // Cached mood-driven face materials (zero allocations per frame when mood switches)
    const faceMatByMood = {
      happy: faceMat,
      neutral: assets.getFaceMat(skinHex, hairHex, hasBeard, seed, 'neutral'),
      upset: assets.getFaceMat(skinHex, hairHex, hasBeard, seed, 'upset')
    };
    let activeMood = 'happy';

    const cranium = new THREE.Mesh(G.humanHead, faceMatByMood.happy);
    assets.addToonOutline(cranium, 1.055, 1.045, 1.055);
    headPivot.add(cranium);

    // Subtle sculpted cartoon nose tip positioned cleanly below eye line & above smile
    const nose = new THREE.Mesh(G.noseBridge, skinMat);
    nose.position.set(0, -0.008, 0.080);
    nose.rotation.x = Math.PI * 0.44;
    nose.rotation.y = Math.PI * 0.25;
    headPivot.add(nose);

    // Subtle anatomical ears
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(G.earFlat, skinMat);
      ear.position.set(s * 0.072, -0.004, -0.004);
      headPivot.add(ear);
    }

    // Optional stylish flat-lens outdoor sunglasses (neatly centered on eye line)
    let sunglassesGroup = null;
    if (hasSunglasses) {
      sunglassesGroup = new THREE.Group();
      const frameMat = assets.getLeatherMat('#2b170b');
      const lensMat = assets.getSunglassLensMat();
      for (const s of [-1, 1]) {
        const lens = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.004), lensMat);
        lens.position.set(s * 0.024, 0.008, 0.082);
        sunglassesGroup.add(lens);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.004, 0.004), frameMat);
      bridge.position.set(0, 0.010, 0.083);
      sunglassesGroup.add(bridge);
      headPivot.add(sunglassesGroup);
    }

    // 6. Open-Face Cartoon Hair Crown & Tilted-Back Headwear (100% unobstructed face + ZERO bald spots!)
    const buildHairCrown = (variant = 'full') => {
      const grp = new THREE.Group();
      const geo = variant === 'underHat'
        ? G.hairCrownUnderHat
        : (variant === 'short' ? G.hairCrownShort : G.hairCrownFull);
      const cap = new THREE.Mesh(geo, hairMat);
      assets.addToonOutline(cap, 1.05, 1.04, 1.05);
      grp.add(cap);
      return grp;
    };

    const buildTiltedCap = (capMat) => {
      const hatGrp = new THREE.Group();
      // Tilt slightly back (-0.21 rad ≈ -12 deg) so visor & brim stay high above brows from overhead camera!
      hatGrp.position.set(0, 0.028, -0.008);
      hatGrp.rotation.x = -0.21;

      const capDome = new THREE.Mesh(new THREE.SphereGeometry(0.090, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46), capMat);
      capDome.scale.set(1.01, 1.04, 1.08);
      assets.addToonOutline(capDome, 1.05, 1.05, 1.05);
      hatGrp.add(capDome);

      const visor = new THREE.Mesh(G.capVisor, capMat);
      visor.position.set(0, 0.016, 0.068);
      assets.addToonOutline(visor, 1.06, 1.25, 1.06);
      hatGrp.add(visor);
      return hatGrp;
    };

    if (cfg.staffRole === 'CLEANER') {
      // Hair peeks naturally at temples & nape under tilted-back Park Ranger campaign hat
      headPivot.add(buildHairCrown('underHat'));
      const rangerHat = new THREE.Group();
      rangerHat.position.set(0, 0.020, -0.008);
      rangerHat.rotation.x = -0.17;
      const hatMat = assets.getClothMat('#346842');
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.136, 0.142, 0.012, 18), hatMat);
      brim.position.set(0, 0.056, 0);
      assets.addToonOutline(brim, 1.04, 1.25, 1.04);
      rangerHat.add(brim);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.086, 0.072, 14), hatMat);
      crown.position.set(0, 0.092, 0);
      assets.addToonOutline(crown, 1.06, 1.05, 1.06);
      rangerHat.add(crown);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.087, 0.088, 0.014, 14), assets.getLeatherMat('#4f2e17'));
      band.position.set(0, 0.064, 0);
      rangerHat.add(band);
      headPivot.add(rangerHat);
    } else if (isStaff) {
      // Tilted-back cartoon staff cap with clean open-face under-hair
      headPivot.add(buildHairCrown('underHat'));
      headPivot.add(buildTiltedCap(assets.getClothMat(outerCol)));
    } else {
      if (style === 0) {
        // Textured storybook side-parted crop (styled tuft high on forehead, eyes 100% open)
        headPivot.add(buildHairCrown('full'));
        const sweep = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 8), hairMat);
        sweep.scale.set(1.24, 0.44, 0.72);
        sweep.position.set(0.012, 0.088, 0.026);
        sweep.rotation.z = -0.14;
        assets.addToonOutline(sweep, 1.06, 1.10, 1.06);
        headPivot.add(sweep);
      } else if (style === 1) {
        // Full shoulder-length layered cartoon hair (open face + volumetric rear/side drape)
        headPivot.add(buildHairCrown('full'));
        const drape = new THREE.Mesh(G.longHairBack, hairMat);
        assets.addToonOutline(drape, 1.05, 1.03, 1.06);
        headPivot.add(drape);
      } else if (style === 2) {
        // Neat plush bun / chignon
        headPivot.add(buildHairCrown('full'));
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), hairMat);
        bun.scale.set(1.06, 0.94, 0.90);
        bun.position.set(0, 0.012, -0.104);
        assets.addToonOutline(bun, 1.08, 1.08, 1.08);
        headPivot.add(bun);
      } else if (style === 3) {
        // Clean full tapered short crop (open face + full back/crown coverage)
        headPivot.add(buildHairCrown('short'));
      } else if (style === 4) {
        // Full cartoon crown + bouncy curved ponytail
        headPivot.add(buildHairCrown('full'));
        const tail = new THREE.Mesh(G.ponytail, hairMat);
        tail.position.set(0, 0.014, -0.098);
        assets.addToonOutline(tail, 1.08, 1.03, 1.08);
        headPivot.add(tail);
      } else if (style === 5) {
        // Open-face draped storybook headscarf / hijab (frames face cleanly with zero obstruction & zero skull clipping)
        const hijabCols = ['#b06578', '#873848', '#2f5e8c', '#3d7a5c', '#d4b483'];
        const hMat = assets.getClothMat(hijabCols[seed % hijabCols.length]);
        const wrap = new THREE.Mesh(G.hijabWrap, hMat);
        assets.addToonOutline(wrap, 1.05, 1.04, 1.05);
        headPivot.add(wrap);
        const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.112, 0.092, 14), hMat);
        drape.scale.set(1.0, 1.0, 0.80);
        drape.position.set(0, -0.096, -0.012);
        assets.addToonOutline(drape, 1.05, 1.04, 1.05);
        headPivot.add(drape);
      } else if (style === 6) {
        // Slouchy tilted-back knit beanie with folded cuff (brows & eyes 100% visible)
        headPivot.add(buildHairCrown('underHat'));
        const beanieCols = ['#c24b44', '#2c67a8', '#3e8c5e', '#d99838'];
        const bMat = assets.getClothMat(beanieCols[seed % beanieCols.length]);
        const beanieGrp = new THREE.Group();
        beanieGrp.position.set(0, 0.022, -0.008);
        beanieGrp.rotation.x = -0.22;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.092, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), bMat);
        dome.scale.set(1.01, 1.14, 1.08);
        assets.addToonOutline(dome, 1.05, 1.04, 1.05);
        beanieGrp.add(dome);
        const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.015, 10, 20), bMat);
        cuff.rotation.x = Math.PI * 0.5;
        cuff.scale.set(1.0, 1.07, 1.0);
        cuff.position.set(0, 0.012, 0);
        assets.addToonOutline(cuff, 1.05, 1.05, 1.08);
        beanieGrp.add(cuff);
        headPivot.add(beanieGrp);
      } else {
        // Casual tilted-back storybook baseball cap with curved visor + clean open-face under-hair
        const capCols = ['#2c67a8', '#3e8c5e', '#d95f47', '#efb738'];
        headPivot.add(buildHairCrown('underHat'));
        headPivot.add(buildTiltedCap(assets.getClothMat(capCols[seed % capCols.length])));
      }
    }

    enableShadows(root);

    const worldHand = new THREE.Vector3();

    return {
      root,
      update(fx, fy, yaw, animPhase, elapsed, isMoving, isCheering, holdingLeash, weather, mood = 'happy', lodReduced = false, needWorldAnchor = true) {
        // Barkitect (fx, fy, z=0) -> Three.js Y-up (X=fx, Y=0, Z=fy)
        root.position.set(fx, 0, fy);
        root.rotation.y = Math.PI * 0.5 - yaw;

        if (!lodReduced) {
          // Swap cached facial expression material only when mood tier changes
          const nextMood = (mood === 'upset' || mood === 'neutral') ? mood : 'happy';
          if (nextMood !== activeMood) {
            activeMood = nextMood;
            cranium.material = faceMatByMood[nextMood];
          }

          if (sunglassesGroup) {
            sunglassesGroup.visible = (weather === 'SUNNY' || weather === 'BREEZY' || weather === 'HEATWAVE');
          }

          const walking = isMoving && !isCheering;
          const s = walking ? Math.sin(animPhase) : 0;
          const c = walking ? Math.cos(animPhase) : 0;
          const breath = Math.sin(elapsed * 2.1 + seed * 0.7) * 0.004;

          // Vertical stride bob
          bodyPivot.position.y = walking
            ? Math.abs(s) * 0.018
            : (isCheering ? Math.abs(Math.sin(elapsed * 4.2 + seed)) * 0.014 : breath * 0.4);

          // Subtle pelvis sway & torso counter-twist
          bodyPivot.rotation.z = walking ? s * 0.025 : 0;
          upperPivot.rotation.y = walking ? -s * 0.09 : 0;
          upperPivot.rotation.x = walking ? 0.035 : (isCheering ? 0.04 : 0.01);

          // Anatomical Leg Stride (knees bend cleanly backward only)
          legL.hip.rotation.x = -s * 0.44;
          legR.hip.rotation.x = s * 0.44;
          legL.knee.rotation.x = walking ? Math.max(0.04, c * 0.52) : 0.03;
          legR.knee.rotation.x = walking ? Math.max(0.04, -c * 0.52) : 0.03;

          // Natural, relaxed arm poses (ZERO zombie arms!)
          if (isCheering) {
            // Warm relaxed applause tucked naturally near lower chest, or casual one-hand wave
            if (seed % 3 === 0) {
              // Casual friendly wave with right hand, left arm relaxed at side
              const wave = Math.sin(elapsed * 6.5 + seed) * 0.16;
              armL.shoulder.rotation.set(-0.06, 0, -0.06);
              armL.elbow.rotation.x = -0.18;
              armR.shoulder.rotation.set(-0.55, 0, 0.24 + wave);
              armR.elbow.rotation.x = -1.45;
            } else {
              // Natural gentle clapping tucked close to the chest (elbows down & inward!)
              const clap = Math.sin(elapsed * 7.2 + seed) * 0.12;
              armL.shoulder.rotation.set(-0.26, 0.22 + clap, -0.14);
              armL.elbow.rotation.x = -1.18;
              armR.shoulder.rotation.set(-0.26, -0.22 - clap, 0.14);
              armR.elbow.rotation.x = -1.18;
            }
          } else {
            armL.shoulder.rotation.set(s * 0.32, 0, -0.06);
            armL.elbow.rotation.x = walking ? -0.18 - Math.max(0, s) * 0.20 : -0.12;

            if (holdingLeash) {
              // Relaxed natural leash grip at waist/hip height
              const lb = walking ? s * 0.07 : Math.sin(elapsed * 2.0 + seed) * 0.025;
              armR.shoulder.rotation.set(-0.18 + lb, 0, 0.06);
              armR.elbow.rotation.x = -0.44;
            } else {
              armR.shoulder.rotation.set(-s * 0.32, 0, 0.06);
              armR.elbow.rotation.x = walking ? -0.18 - Math.max(0, -s) * 0.20 : -0.12;
            }
          }

          // Gentle natural head glance + subtle upward tilt so smiles read clearly from angled camera
          headPivot.rotation.y = isCheering
            ? Math.sin(elapsed * 2.2 + seed) * 0.12
            : (!walking ? Math.sin(elapsed * 0.7 + seed * 1.3) * 0.18 : s * 0.04);
          headPivot.rotation.x = isCheering
            ? -0.07
            : (nextMood === 'upset' ? 0.05 : (nextMood === 'happy' ? -0.04 : -0.01));
        }

        // Compute accurate world right-hand position only when needed (e.g. leashed guests)
        if (needWorldAnchor) {
          root.updateMatrixWorld(true);
          armR.handAnchor.getWorldPosition(worldHand);
        }
        return worldHand;
      }
    };
  }

  // Small standalone loft helper for backpack (uses same outward CCW winding)
  function buildLoftedTubeHelper(THREE, rings, segs, sqPow) {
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
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        positions.push(
          Math.sign(ca) * Math.pow(Math.abs(ca), sqPow) * ring.wx,
          ring.y,
          Math.sign(sa) * Math.pow(Math.abs(sa), sqPow) * ring.dz
        );
        uvs.push(u, v);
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
    const botIdx = positions.length / 3;
    positions.push(0, rings[0].y, 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < segs; s++) indices.push(botIdx, s, s + 1);
    const topIdx = positions.length / 3;
    const base = (ringCount - 1) * stride;
    positions.push(0, rings[ringCount - 1].y, 0);
    uvs.push(0.5, 1);
    for (let s = 0; s < segs; s++) indices.push(topIdx, base + s + 1, base + s);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    weldLoftSeamNormals(geo, ringCount, segs);
    return geo;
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
    const lenMul = isDachshund ? 1.32 : isCorgi ? 1.18 : isBulldog ? 0.88 : 1.02;
    const widMul = isBulldog ? 1.22 : isCorgi ? 1.08 : isDachshund ? 0.88 : 0.98;
    const legMul = isDachshund ? 0.56 : isCorgi ? 0.64 : isBulldog ? 0.82 : 1.00;
    const chestDepth = isShepherd || isHusky ? 1.08 : isBulldog ? 1.12 : 1.0;
    const snoutMul = isBulldog ? 0.58 : (isShepherd || isHusky || isDachshund) ? 1.16 : 1.0;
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
    const innerEarMat = assets.getClothMat(mixHex(coatHex, '#d9a49c', 0.52), 0.92);
    const muzzleMat = assets.getFurMat(bp.isHusky ? '#eee7dc' : mixHex(coatHex, accentHex, 0.24), accentHex, 'solid');
    const pawMat = assets.getFurMat(mixHex(coatHex, accentHex, 0.45), accentHex, 'solid');

    const G = assets.geometries;
    const legH = 0.238 * bp.legMul;

    // 1. Solid Outward-Normal Sculpted Canine Torso (deep brisket + tucked flank + muscular croup)
    const torsoPivot = new THREE.Group();
    torsoPivot.position.set(0, legH + 0.036, 0);
    bodyGroup.add(torsoPivot);

    const torsoGeo = assets.getDogTorsoGeo(bp.lenMul, bp.widMul, bp.chestDepth);
    const torsoMesh = new THREE.Mesh(torsoGeo, furMat);
    assets.addToonOutline(torsoMesh, 1.075, 1.075, 1.045);
    torsoPivot.add(torsoMesh);

    // Fluffy storybook chest fur ruff (matching the golden retriever icon's plush chest!)
    const ruffMat = assets.getFurMat(mixHex(coatHex, '#fcefd4', 0.52), accentHex, 'solid');
    const chestRuff = new THREE.Mesh(G.dogRuff, ruffMat);
    chestRuff.scale.set(1.18 * bp.widMul, 1.06, 1.05);
    chestRuff.position.set(0, -0.004, 0.192 * bp.lenMul);
    assets.addToonOutline(chestRuff, 1.07, 1.07, 1.07);
    torsoPivot.add(chestRuff);

    // 2. Seamless Muscular Front Legs (cel-shaded with dark ink outlines)
    const frontZ = 0.135 * bp.lenMul;
    const rearZ = -0.148 * bp.lenMul;
    const legHalfX = 0.060 * bp.widMul;

    const makeFrontLeg = (sideX) => {
      const sh = new THREE.Group();
      sh.position.set(sideX, -0.015, frontZ);
      torsoPivot.add(sh);

      const upper = new THREE.Mesh(G.dogUpperLeg, solidFurMat);
      upper.scale.set(1, bp.legMul, 1);
      upper.position.set(0, -0.056 * bp.legMul, 0);
      assets.addToonOutline(upper, 1.11, 1.04, 1.11);
      sh.add(upper);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.118 * bp.legMul, 0);
      sh.add(elbow);

      const lower = new THREE.Mesh(G.dogLowerLeg, solidFurMat);
      lower.scale.set(1, bp.legMul, 1);
      lower.position.set(0, -0.058 * bp.legMul, 0);
      assets.addToonOutline(lower, 1.12, 1.04, 1.12);
      elbow.add(lower);

      const paw = new THREE.Mesh(G.dogPaw, pawMat);
      paw.position.set(0, -0.122 * bp.legMul, 0.008);
      assets.addToonOutline(paw, 1.10, 1.14, 1.09);
      elbow.add(paw);

      return { sh, elbow };
    };

    // 3. Seamless Muscular Hind Legs with True Angled Canine Hock
    const makeHindLeg = (sideX) => {
      const hip = new THREE.Group();
      hip.position.set(sideX, -0.008, rearZ);
      torsoPivot.add(hip);

      const thigh = new THREE.Mesh(G.dogHindThigh, solidFurMat);
      thigh.scale.set(1, bp.legMul, 1.12);
      thigh.position.set(0, -0.056 * bp.legMul, 0.014);
      thigh.rotation.x = -0.22;
      assets.addToonOutline(thigh, 1.09, 1.04, 1.09);
      hip.add(thigh);

      const hock = new THREE.Group();
      hock.position.set(0, -0.120 * bp.legMul, -0.016);
      hip.add(hock);

      const met = new THREE.Mesh(G.dogHindHock, solidFurMat);
      met.scale.set(1, bp.legMul, 1);
      met.position.set(0, -0.058 * bp.legMul, 0.014);
      met.rotation.x = 0.18;
      assets.addToonOutline(met, 1.12, 1.04, 1.12);
      hock.add(met);

      const paw = new THREE.Mesh(G.dogPaw, pawMat);
      paw.position.set(0, -0.120 * bp.legMul, 0.026);
      assets.addToonOutline(paw, 1.10, 1.14, 1.09);
      hock.add(paw);

      return { hip, hock };
    };

    const legFL = makeFrontLeg(-legHalfX);
    const legFR = makeFrontLeg(legHalfX);
    const legBL = makeHindLeg(-legHalfX * 1.02);
    const legBR = makeHindLeg(legHalfX * 1.02);

    // 4. Sculpted Canine Neck + Vibrant Icon-Matched Collar + Bright Gold Medallion Tag + Leash Anchor
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.036, 0.176 * bp.lenMul);
    torsoPivot.add(neckPivot);

    const neckMesh = new THREE.Mesh(G.dogNeck, solidFurMat);
    neckMesh.position.set(0, 0.005, 0.005);
    neckMesh.rotation.x = 0.42;
    assets.addToonOutline(neckMesh, 1.08, 1.04, 1.08);
    neckPivot.add(neckMesh);

    // Blueprint cobalt blue featured first to match the iconic collar + gold tag!
    const collarPalette = ['#265fa3', '#d4464b', '#3a8c56', '#d6782d', '#7c4c94'];
    const collarMat = assets.getLeatherMat(collarPalette[seed % collarPalette.length]);
    const collar = new THREE.Mesh(G.dogCollar, collarMat);
    collar.position.set(0, 0.054, 0.032);
    collar.rotation.x = Math.PI * 0.5 + 0.42;
    collar.scale.set(0.98, 1.04, 1.0);
    assets.addToonOutline(collar, 1.08, 1.08, 1.12);
    neckPivot.add(collar);

    const tag = new THREE.Mesh(G.dogTag, assets.getBrassMat());
    tag.position.set(0, 0.016, 0.094);
    tag.rotation.x = Math.PI * 0.5;
    assets.addToonOutline(tag, 1.14, 1.40, 1.14);
    neckPivot.add(tag);

    const collarAnchor = new THREE.Object3D();
    collarAnchor.position.set(0, 0.088, 0.006);
    neckPivot.add(collarAnchor);

    // 5. Expressive Storybook Cartoon Canine Head (Slightly Larger Friendly Head + Catchlight Eyes + Happy Smile & Pink Tongue)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.122, 0.064);
    headPivot.scale.setScalar(1.16);
    neckPivot.add(headPivot);

    const skull = new THREE.Mesh(assets.getDogHeadGeo(bp.widMul), solidFurMat);
    assets.addToonOutline(skull, 1.075, 1.075, 1.065);
    headPivot.add(skull);

    // Fluffy curly topknot for Poodles
    if (bp.isPoodle) {
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(0.062, 1), solidFurMat);
      crown.scale.set(1.04, 0.74, 1.0);
      crown.position.set(0, 0.064, -0.005);
      assets.addToonOutline(crown, 1.07, 1.08, 1.07);
      headPivot.add(crown);
    }

    const muzzle = new THREE.Mesh(assets.getDogMuzzleGeo(bp.snoutMul, bp.widMul), muzzleMat);
    muzzle.position.set(0, -0.012, 0.060);
    muzzle.rotation.x = 0.06;
    assets.addToonOutline(muzzle, 1.08, 1.08, 1.06);
    headPivot.add(muzzle);

    // Happy cartoon open-mouth smile + cheerful pink tongue (signature golden retriever expression!)
    const mouthBack = new THREE.Mesh(G.dogTongue, assets.getMouthDarkMat());
    mouthBack.scale.set(1.48 * bp.widMul, 0.62, 1.05);
    mouthBack.position.set(0, -0.036, 0.066 + 0.038 * bp.snoutMul);
    headPivot.add(mouthBack);

    const tongue = new THREE.Mesh(G.dogTongue, assets.getTongueMat());
    tongue.scale.set(0.94, 0.42, 1.24);
    tongue.position.set(0, -0.044, 0.072 + 0.052 * bp.snoutMul);
    tongue.rotation.x = 0.45;
    assets.addToonOutline(tongue, 1.09, 1.15, 1.08);
    headPivot.add(tongue);

    // Glossy cartoon wet nose pad + subtle highlight
    const nose = new THREE.Mesh(G.dogNose, assets.getWetNoseMat());
    nose.position.set(0, -0.008, 0.062 + 0.112 * bp.snoutMul);
    headPivot.add(nose);

    const noseShine = new THREE.Mesh(G.dogEyeCatchlight, assets.getCatchlightMat());
    noseShine.scale.set(0.95, 0.65, 0.65);
    noseShine.position.set(-0.006, 0.000, 0.072 + 0.114 * bp.snoutMul);
    headPivot.add(noseShine);

    // Expressive sparkling cartoon dog eyes with bright white catchlight dots
    const eyeMeshes = [];
    for (const s of [-1, 1]) {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(s * 0.042 * bp.widMul, 0.025, 0.058);

      const eye = new THREE.Mesh(G.dogEye, assets.getDogEyeMat());
      eye.scale.set(0.96, 1.02, 0.78);
      eyeGroup.add(eye);

      const catchlight = new THREE.Mesh(G.dogEyeCatchlight, assets.getCatchlightMat());
      catchlight.position.set(-0.0045, 0.0048, 0.0098);
      eyeGroup.add(catchlight);

      headPivot.add(eyeGroup);
      eyeMeshes.push(eyeGroup);
    }

    // Well-proportioned Cartoon Perked Ears OR Soft Folded Drop Ears with dark ink outlines
    const earL = new THREE.Group();
    const earR = new THREE.Group();
    for (const [grp, s] of [[earL, -1], [earR, 1]]) {
      if (bp.perked) {
        grp.position.set(s * 0.048 * bp.widMul, 0.050, -0.014);
        const outer = new THREE.Mesh(G.dogPerkedEar, earMat);
        outer.scale.set(bp.isCorgi ? 1.14 : 1.00, bp.isCorgi ? 1.16 : 1.00, 1.0);
        assets.addToonOutline(outer, 1.09, 1.06, 1.18);
        grp.add(outer);
        const inner = new THREE.Mesh(G.dogPerkedEar, innerEarMat);
        inner.scale.set(0.56, 0.68, 0.50);
        inner.position.set(0, 0.008, 0.006);
        grp.add(inner);
        grp.rotation.z = -s * 0.22;
        grp.rotation.y = s * 0.18;
      } else {
        grp.position.set(s * 0.060 * bp.widMul, 0.044, -0.008);
        const flap = new THREE.Mesh(G.dogDropEar, earMat);
        flap.scale.set(1.06, bp.isBeagle || bp.isDachshund ? 1.14 : 1.00, 1.0);
        assets.addToonOutline(flap, 1.09, 1.06, 1.18);
        grp.add(flap);
        grp.rotation.y = s * (Math.PI * 0.44);
        grp.rotation.z = -s * 0.14;
      }
      headPivot.add(grp);
    }

    // 6. Plush Curved Bushy Cartoon Tail with dark ink outlines
    const tailBase = new THREE.Group();
    tailBase.position.set(0, 0.036, -0.214 * bp.lenMul);
    torsoPivot.add(tailBase);

    const tailLen = (bp.isBulldog || bp.isCorgi) ? 0.46 : 1.04;
    const tailSeg1 = new THREE.Mesh(G.dogTailSeg, solidFurMat);
    tailSeg1.scale.set(bp.isHusky ? 1.24 : 1.08, tailLen, bp.isHusky ? 1.24 : 1.08);
    tailSeg1.position.set(0, 0.044 * tailLen, -0.024 * tailLen);
    tailSeg1.rotation.x = bp.isHusky ? -0.35 : -0.62;
    assets.addToonOutline(tailSeg1, 1.11, 1.05, 1.11);
    tailBase.add(tailSeg1);

    const tailMid = new THREE.Group();
    tailMid.position.set(0, 0.076 * tailLen, -0.052 * tailLen);
    tailBase.add(tailMid);
    if (!bp.isBulldog && !bp.isCorgi) {
      const tailSeg2 = new THREE.Mesh(G.dogTailTip, bp.isHusky ? muzzleMat : ruffMat);
      tailSeg2.scale.set(bp.isHusky ? 1.18 : 1.02, 1.02, bp.isHusky ? 1.18 : 1.02);
      tailSeg2.position.set(0, 0.040, -0.022);
      tailSeg2.rotation.x = bp.isHusky ? 0.34 : -0.36;
      assets.addToonOutline(tailSeg2, 1.12, 1.06, 1.12);
      tailMid.add(tailSeg2);
    }

    enableShadows(root);

    const worldCollar = new THREE.Vector3();

    return {
      root,
      update(fx, fy, zBase, yaw, scale, animPhase, elapsed, isMoving, isRiding, isDrinking, isSitting, lodReduced = false, needWorldAnchor = true) {
        root.position.set(fx, zBase, fy);
        root.rotation.y = Math.PI * 0.5 - yaw;
        bodyGroup.scale.setScalar(scale * 0.96);

        if (!lodReduced) {
          const activeTrot = isMoving && !isSitting && !isDrinking;
          const trot = activeTrot ? animPhase * 1.45 : 0;
          const sA = activeTrot ? Math.sin(trot) : 0;
          const sB = activeTrot ? Math.sin(trot + Math.PI) : 0;

          if (isSitting) {
            torsoPivot.position.y = legH * 0.72 + 0.036;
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
            const bounce = activeTrot ? Math.abs(Math.sin(trot)) * 0.020 : Math.sin(elapsed * 2.4 + seed) * 0.004;
            torsoPivot.position.y = legH + 0.036 + bounce;
            torsoPivot.rotation.x = isDrinking ? 0.22 : (activeTrot ? Math.sin(trot * 2) * 0.028 : 0);

            // Diagonal quadruped trot: FL + BR together, FR + BL together
            legFL.sh.rotation.x = sA * 0.48;
            legFL.elbow.rotation.x = activeTrot ? Math.max(0, -Math.cos(trot)) * 0.44 : 0;
            legBR.hip.rotation.x = sA * 0.44;
            legBR.hock.rotation.x = activeTrot ? Math.max(0, Math.cos(trot)) * 0.34 : 0;

            legFR.sh.rotation.x = sB * 0.48;
            legFR.elbow.rotation.x = activeTrot ? Math.max(0, Math.cos(trot)) * 0.44 : 0;
            legBL.hip.rotation.x = sB * 0.44;
            legBL.hock.rotation.x = activeTrot ? Math.max(0, -Math.cos(trot)) * 0.34 : 0;

            if (isDrinking) {
              neckPivot.rotation.x = 0.70 + Math.sin(elapsed * 8.5 + seed) * 0.06;
              headPivot.rotation.x = 0.36;
              headPivot.rotation.y = 0;
            } else {
              neckPivot.rotation.x = 0.0;
              headPivot.rotation.x = activeTrot ? -0.04 : 0.02;
              headPivot.rotation.y = activeTrot ? 0 : Math.sin(elapsed * 1.1 + seed) * 0.20;
            }
          }

          // Lively ear twitch & trot bounce
          const earTwitch = Math.pow(Math.max(0, Math.sin(elapsed * 1.9 + seed * 0.5)), 16) * 0.16;
          const earBounce = activeTrot ? Math.sin(trot * 2) * 0.07 : 0;
          earL.rotation.z = (bp.perked ? 0.22 : 0.14) + earBounce + earTwitch;
          earR.rotation.z = -(bp.perked ? 0.22 : 0.14) - earBounce;

          // Natural blinking every ~3.8s
          const blinkT = (elapsed + (seed % 19) * 0.37) % 3.8;
          const blinkScaleY = blinkT > 3.66 ? 0.12 : 1.0;
          eyeMeshes[0].scale.y = blinkScaleY;
          eyeMeshes[1].scale.y = blinkScaleY;

          // Progressive phase-lagged tail wag
          const wagFreq = isRiding ? 15 : activeTrot ? 11.5 : 8.0;
          const w = elapsed * wagFreq + seed * 0.6;
          tailBase.rotation.z = Math.sin(w) * 0.40;
          tailMid.rotation.z = Math.sin(w - 0.65) * 0.45;
        }

        if (needWorldAnchor) {
          root.updateMatrixWorld(true);
          collarAnchor.getWorldPosition(worldCollar);
        }
        return worldCollar;
      }
    };
  }

  // ---------- 3D CATENARY LEASH POOL ----------
  function createLeashMesh(THREE, colorHex, toonGradient) {
    const segs = 10;
    const geom = new THREE.BufferGeometry();
    const vertCount = (segs + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const normals = new Float32Array(vertCount * 3);
    for (let i = 0; i < vertCount; i++) {
      normals[i * 3 + 1] = 1;
    }
    const indices = [];
    for (let i = 0; i < segs; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geom.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geom.setIndex(indices);
    const mat = new THREE.MeshToonMaterial({
      color: new THREE.Color(colorHex),
      gradientMap: toonGradient || null,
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
        const halfW = 0.008;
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

    cullVisitor(humanId, dogId, leashId) {
      const hRig = this.humans.get(humanId);
      if (hRig) {
        hRig.root.visible = false;
        this.usedHumans.add(humanId);
      }
      const dRig = this.dogs.get(dogId);
      if (dRig) {
        dRig.root.visible = false;
        this.usedDogs.add(dogId);
      }
      const lMesh = this.leashes.get(leashId);
      if (lMesh) {
        lMesh.mesh.visible = false;
        this.usedLeashes.add(leashId);
      }
    }

    hideLeash(leashId) {
      const lMesh = this.leashes.get(leashId);
      if (lMesh) {
        lMesh.mesh.visible = false;
        this.usedLeashes.add(leashId);
      }
    }

    syncHuman(id, cfg, fx, fy, yaw, animPhase, elapsed, isMoving, isCheering, holdingLeash, weather, mood = 'happy', lodReduced = false, needWorldAnchor = true) {
      let rig = this.humans.get(id);
      let isNew = false;
      if (!rig) {
        rig = createHumanRig(this.THREE, this.assets, cfg);
        this.group.add(rig.root);
        this.humans.set(id, rig);
        isNew = true;
      }
      rig.root.visible = true;
      this.usedHumans.add(id);
      return rig.update(fx, fy, yaw, animPhase, elapsed, isMoving, isCheering, holdingLeash, weather, mood, isNew ? false : lodReduced, needWorldAnchor);
    }

    syncDog(id, cfg, fx, fy, zBase, yaw, scale, animPhase, elapsed, isMoving, isRiding, isDrinking, isSitting, lodReduced = false, needWorldAnchor = true) {
      let rig = this.dogs.get(id);
      let isNew = false;
      if (!rig) {
        rig = createDogRig(this.THREE, this.assets, cfg);
        this.group.add(rig.root);
        this.dogs.set(id, rig);
        isNew = true;
      }
      rig.root.visible = true;
      this.usedDogs.add(id);
      return rig.update(fx, fy, zBase, yaw, scale, animPhase, elapsed, isMoving, isRiding, isDrinking, isSitting, isNew ? false : lodReduced, needWorldAnchor);
    }

    setCelLightingMood(rimColorHex, rimStrength, shadowTintHex, inkColorHex) {
      const u = this.assets && this.assets.sharedCelUniforms;
      if (u) {
        if (rimColorHex) u.uCelRimColor.value.set(rimColorHex);
        if (typeof rimStrength === 'number') u.uCelRimStrength.value = rimStrength;
        if (shadowTintHex) u.uCelShadowTint.value.set(shadowTintHex);
      }
      if (inkColorHex && this.assets && this.assets.inkOutlineMat) {
        this.assets.inkOutlineMat.color.set(inkColorHex);
      }
    }

    syncLeash(id, colorHex, handPt, collarPt, elapsed, seed) {
      let leash = this.leashes.get(id);
      if (!leash) {
        leash = createLeashMesh(this.THREE, colorHex, this.assets.toonGradient);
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
