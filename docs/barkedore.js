/* ============================================================================
 * Barkitect Tycoon — Barkedore: Official Park Mascot, Tutorial Guide & Companion
 * Reuses the exact cel-shaded Golden Retriever puppy in a yellow hard hat from
 * the launch splash screen (#loading-dog-mascot) with articulated animations,
 * expressive reactions, non-intrusive 20s stuck-player hints, and an optional
 * post-tutorial park assistant covering strictly real implemented features.
 * ============================================================================ */
(() => {
  const B = (window.Barkitect = window.Barkitect || {});

  const MASCOT_NAME = 'Barkedore';
  const STUCK_HINT_DELAY_SEC = 20;
  const MOOD_FLASH_DEFAULT_SEC = 3.2;

  const WELCOME_INTRO_LINE =
    "Well, hello there! I'm Barkedore, your official park companion! I'll help you build the best dog park in town. Ready to get our paws dirty?";

  /**
   * Builds the exact cel-shaded Barkedore SVG rig (1:1 artwork parity with
   * #loading-dog-mascot on the splash screen) with scoped sub-group class hooks
   * for lightweight GPU-accelerated CSS animations and facial expressions.
   *
   * @param {'full'|'portrait'} variant
   * @param {string} idPrefix
   */
  function renderMascotSvg(variant = 'full', idPrefix = 'bd') {
    const isPortrait = variant === 'portrait';
    const viewBox = isPortrait ? '-40 -84 82 86' : '-48 -84 120 142';
    const ariaLabel = isPortrait
      ? `${MASCOT_NAME} portrait icon`
      : `${MASCOT_NAME}, your dog park companion`;

    const bodyAndTailMarkup = isPortrait
      ? ''
      : `
      <ellipse class="bd-shadow" cx="4" cy="48" rx="44" ry="8.5" fill="rgba(6, 18, 28, 0.36)"/>
      <g class="bd-tail" stroke="#3a190a" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 28 24 C 46 25 60 15 62 -1 C 62 -10 55 -16 51 -12 C 50 -19 42 -24 31 -22 C 39 -14 40 -2 36 8 C 34 14 31 18 26 20 Z" fill="#f5b64c"/>
        <path d="M 35 -18 C 44 -19 50 -11 51 1 C 47 -4 43 -8 37 -9 C 40 -13 38 -16 35 -18 Z" fill="#fff1b4" stroke="none"/>
        <path d="M 30 22 C 47 22 58 13 60 1 C 55 9 45 14 32 16 Z" fill="#d47f26" stroke="none"/>
        <path d="M 28 24 C 46 25 60 15 62 -1 C 62 -10 55 -16 51 -12 C 50 -19 42 -24 31 -22 C 39 -14 40 -2 36 8 C 34 14 31 18 26 20 Z" fill="none"/>
      </g>
      <g class="bd-leg-br" stroke="#3a190a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M -8 34 C -8 40 -3 44 6 43 C 12 42 15 39 14 34 Z" fill="#d47f26"/>
      </g>
      <g class="bd-body" stroke="#3a190a" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
        <path d="M -25 -6 C -30 8 -26 26 -14 36 L 26 36 C 36 30 39 16 34 4 C 29 -8 18 -14 10 -22 L -18 -20 Z" fill="#f5b64c"/>
        <path d="M -14 26 L 20 26 L 20 35 L -12 35 Z" fill="#d47f26" stroke="none"/>
        <g class="bd-leg-bl">
          <path d="M 15 16 C 24 10 37 16 36 30 C 35 38 26 42 14 41 C 8 41 6 36 10 33 C 16 31 19 29 19 25 C 14 26 11 22 15 16 Z" fill="#f5b64c"/>
          <path d="M 18 17 C 25 14 33 18 33 26 C 29 22 23 21 17 22 Z" fill="#fff0b0" stroke="none"/>
          <path d="M 11 36 C 20 38 30 37 35 30 C 34 37 26 41 14 40 C 10 40 8 38 11 36 Z" fill="#d47f26" stroke="none"/>
          <path d="M 15 16 C 24 10 37 16 36 30 C 35 38 26 42 14 41 C 8 41 6 36 10 33 C 16 31 19 29 19 25" fill="none"/>
        </g>
        <g class="bd-leg-fl">
          <path d="M -24 10 L -21 36 C -26 38 -27 44 -20 46 C -13 47 -8 45 -8 40 L -9 14 Z" fill="#f5b64c"/>
          <path d="M -22 14 L -19 37 C -23 39 -24 43 -20 44 L -16 44 L -17 16 Z" fill="#fff0b0" stroke="none"/>
          <path d="M -12 16 L -10 42 C -11 45 -14 45 -15 44 L -14 18 Z" fill="#d47f26" stroke="none"/>
          <path d="M -24 10 L -21 36 C -26 38 -27 44 -20 46 C -13 47 -8 45 -8 40 L -9 14" fill="none"/>
          <path d="M -20 41 L -20 45 M -15 41 L -15 45" stroke-width="2.1"/>
        </g>
        <g class="bd-leg-fr">
          <path d="M -2 12 L -2 40 C -7 42 -7 48 0 49 C 8 50 13 47 12 41 L 11 12 Z" fill="#f5b64c"/>
          <path d="M 0 15 L 0 41 C -4 43 -4 46 0 47 L 4 47 L 4 16 Z" fill="#fff0b0" stroke="none"/>
          <path d="M 8 15 L 10 44 C 9 47 6 48 5 47 L 6 16 Z" fill="#d47f26" stroke="none"/>
          <path d="M -2 12 L -2 40 C -7 42 -7 48 0 49 C 8 50 13 47 12 41 L 11 12" fill="none"/>
          <path d="M 0 44 L 0 48 M 5 44 L 5 48" stroke-width="2.1"/>
        </g>
        <path d="M -23 -8 C -29 2 -25 14 -17 20 L -15 14 C -11 22 -4 25 2 24 L 0 17 C 6 22 14 20 17 12 L 13 9 C 19 6 22 -3 16 -12 Z" fill="#fce8a6"/>
        <path d="M -22 6 C -19 14 -14 17 -11 12 C -7 19 0 21 4 18 L 2 14 C 8 17 14 14 16 8 C 12 13 6 13 1 11 C -4 16 -11 14 -15 9 C -18 11 -20 9 -22 6 Z" fill="#e59c38" stroke="none"/>
        <path d="M -23 -8 C -29 2 -25 14 -17 20 L -15 14 C -11 22 -4 25 2 24 L 0 17 C 6 22 14 20 17 12 L 13 9 C 19 6 22 -3 16 -12" fill="none"/>
        <path d="M -20 -13 Q -4 -3 13 -14 L 14 -7 Q -4 4 -21 -6 Z" fill="#2668b3"/>
        <path d="M -18 -11 Q -4 -3 10 -12 L 11 -9 Q -4 0 -19 -8 Z" fill="#4f95de" stroke="none"/>
        <path d="M -20 -13 Q -4 -3 13 -14 L 14 -7 Q -4 4 -21 -6 Z" fill="none"/>
        <circle cx="-6" cy="2" r="6.8" fill="#ffd23f"/>
        <path d="M -10 -1 A 4.8 4.8 0 0 1 -3 -3" fill="none" stroke="#fff7c2" stroke-width="2.1"/>
        <path d="M -10 5 A 5.8 5.8 0 0 0 -1 4" fill="none" stroke="#d48414" stroke-width="2.1"/>
        <circle cx="-6" cy="2" r="6.8" fill="none"/>
      </g>`;

    const collarPeekMarkup = isPortrait
      ? `
      <g class="bd-collar-peek" stroke="#3a190a" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <path d="M -20 -13 Q -4 -3 13 -14 L 14 -7 Q -4 4 -21 -6 Z" fill="#2668b3"/>
        <path d="M -18 -11 Q -4 -3 10 -12 L 11 -9 Q -4 0 -19 -8 Z" fill="#4f95de" stroke="none"/>
        <path d="M -20 -13 Q -4 -3 13 -14 L 14 -7 Q -4 4 -21 -6 Z" fill="none"/>
        <circle cx="-6" cy="0" r="5.6" fill="#ffd23f"/>
        <circle cx="-6" cy="0" r="5.6" fill="none"/>
      </g>`
      : '';

    return `<svg class="barkedore-svg barkedore-svg-${variant}" data-mascot="barkedore" viewBox="${viewBox}" role="img" aria-label="${ariaLabel}">
      <g id="${idPrefix}-rig" class="bd-rig">
        <g class="bd-sparkles" aria-hidden="true">
          <path d="M -38 -66 L -35 -58 L -27 -55 L -35 -52 L -38 -44 L -41 -52 L -49 -55 L -41 -58 Z" fill="#fff2a6" stroke="#3a190a" stroke-width="1.3"/>
          <path d="M 38 -62 L 40.5 -56 L 46.5 -53.5 L 40.5 -51 L 38 -45 L 35.5 -51 L 29.5 -53.5 L 35.5 -56 Z" fill="#4ade80" stroke="#3a190a" stroke-width="1.2"/>
        </g>
        ${bodyAndTailMarkup}
        ${collarPeekMarkup}
        <g class="bd-head" stroke="#3a190a" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">
          <g transform="translate(2 -46) rotate(22)">
            <rect x="-34" y="-4" width="66" height="8" rx="1.5" fill="#e6a93c"/>
            <rect x="-34" y="0.5" width="66" height="3.2" fill="#c07b1e" stroke="none"/>
            <rect x="-34" y="-4" width="66" height="8" rx="1.5" fill="none"/>
            <polygon points="-34,-4 -49,0 -34,4" fill="#f5d59c"/>
            <polygon points="-43,-1.6 -49,0 -43,1.6" fill="#3a2315"/>
            <rect x="32" y="-4" width="7" height="8" fill="#9eaab8"/>
            <line x1="35.5" y1="-3.5" x2="35.5" y2="3.5" stroke="#e2e8f0" stroke-width="1.6"/>
            <rect x="32" y="-4" width="7" height="8" fill="none"/>
            <rect x="39" y="-4" width="8.5" height="8" rx="2.5" fill="#e57b88"/>
            <rect x="39" y="0.5" width="8.2" height="3.2" rx="1.5" fill="#c05465" stroke="none"/>
            <rect x="39" y="-4" width="8.5" height="8" rx="2.5" fill="none"/>
          </g>
          <path d="M -21 -52 C -31 -46 -34 -31 -27 -24 C -24 -22 -21 -26 -21 -31 Z" fill="#f5b64c"/>
          <path d="M -29 -40 C -31 -32 -29 -26 -25 -25 C -23 -27 -23 -32 -24 -38 Z" fill="#d47f26" stroke="none"/>
          <path d="M -21 -52 C -31 -46 -34 -31 -27 -24 C -24 -22 -21 -26 -21 -31" fill="none"/>
          <path d="M -24 -49 C -26 -62 -14 -71 2 -69 C 17 -68 25 -57 24 -43 L 22 -26 C 25 -23 22 -18 16 -17 C 14 -12 7 -8 -3 -8 C -15 -8 -23 -14 -24 -21 C -29 -22 -30 -27 -25 -30 L -27 -35 C -27 -41 -25 -45 -24 -49 Z" fill="#f5b64c"/>
          <path d="M -18 -49 C -14 -59 -2 -62 11 -58 C 16 -52 16 -41 12 -32 C 6 -23 -8 -22 -16 -30 C -20 -36 -21 -43 -18 -49 Z" fill="#fff0b0" stroke="none"/>
          <path d="M -22 -20 C -16 -11 6 -10 15 -18 C 14 -12 7 -9 -3 -9 C -14 -9 -21 -14 -22 -20 Z" fill="#d47f26" stroke="none"/>
          <path d="M -24 -49 C -26 -62 -14 -71 2 -69 C 17 -68 25 -57 24 -43 L 22 -26 C 25 -23 22 -18 16 -17 C 14 -12 7 -8 -3 -8 C -15 -8 -23 -14 -24 -21 C -29 -22 -30 -27 -25 -30" fill="none"/>
          <path d="M 19 -51 C 30 -47 36 -33 30 -22 C 26 -16 19 -17 17 -26 L 17 -44 Z" fill="#f5b64c"/>
          <path d="M 22 -46 C 29 -42 32 -32 28 -23 C 25 -19 21 -21 20 -29 Z" fill="#d47f26" stroke="none"/>
          <path d="M 19 -51 C 30 -47 36 -33 30 -22 C 26 -16 19 -17 17 -26" fill="none"/>
          <g class="bd-eyes-normal">
            <path d="M -16 -53 Q -12 -56 -8 -53" fill="none" stroke-width="2.1"/>
            <path d="M 3 -51 Q 8 -54 12 -50" fill="none" stroke-width="2.1"/>
            <ellipse cx="-11.5" cy="-45.5" rx="4" ry="4.5" fill="#35180a" stroke="none"/>
            <path d="M -14 -43.5 A 3.4 3.4 0 0 0 -9 -43.5" fill="none" stroke="#99521e" stroke-width="1.6"/>
            <circle cx="-13" cy="-47.3" r="1.5" fill="#ffffff" stroke="none"/>
            <ellipse cx="7" cy="-43.5" rx="4.2" ry="4.7" fill="#35180a" stroke="none"/>
            <path d="M 4.5 -41.5 A 3.5 3.5 0 0 0 9.5 -41.5" fill="none" stroke="#99521e" stroke-width="1.6"/>
            <circle cx="5.5" cy="-45.3" r="1.6" fill="#ffffff" stroke="none"/>
          </g>
          <g class="bd-eyes-happy">
            <path d="M -16 -46 Q -11.5 -52 -7 -46" fill="none" stroke="#35180a" stroke-width="2.7"/>
            <path d="M 2.5 -44 Q 7 -50 11.5 -44" fill="none" stroke="#35180a" stroke-width="2.7"/>
          </g>
          <ellipse cx="-4.5" cy="-32" rx="13.5" ry="9.5" fill="#fde9ad" stroke="none"/>
          <path d="M -12 -36.5 C -12 -40.5 -1 -40.5 -1 -36.5 C -1 -33.2 -4.5 -30.5 -6.5 -30.5 C -8.5 -30.5 -12 -33.2 -12 -36.5 Z" fill="#3c1c0d"/>
          <ellipse cx="-8.2" cy="-37.5" rx="2.7" ry="1.3" fill="#825034" stroke="none"/>
          <path d="M -15 -31 C -14 -24 -6 -24 -6.5 -30.5 C -5 -23 5 -23 9 -29" fill="none" stroke-width="2.3"/>
          <path d="M -13 -26 C -11 -16 2 -16 7 -27 C 1 -22 -7 -22 -13 -26 Z" fill="#3a150e"/>
          <path d="M -11 -24.5 C -12 -16.5 -4 -15 -1 -21.5 C -4 -23 -8 -23.5 -11 -24.5 Z" fill="#ef8696"/>
          <path d="M -9.5 -22.5 C -9 -19.5 -6 -18.5 -4 -21" fill="none" stroke="#fab3be" stroke-width="1.5"/>
          <path d="M -11 -24.5 C -12 -16.5 -4 -15 -1 -21.5" fill="none" stroke-width="2.2"/>
          <g class="bd-hardhat" transform="translate(2 -62) rotate(11)">
            <path d="M -27 6 C -27 -17 27 -17 27 6 Z" fill="#ffd038"/>
            <path d="M -22 3 C -21 -12 -6 -16 3 -14 C -8 -10 -14 -1 -15 4 Z" fill="#fff49c" stroke="none"/>
            <path d="M 10 -12 C 20 -9 25 -2 25 5 L 15 5 C 16 -2 14 -8 10 -12 Z" fill="#e49b1b" stroke="none"/>
            <path d="M -6 -13 C -6 -17 6 -17 6 -13 L 8 4 L -8 4 Z" fill="#ffe159"/>
            <path d="M -4 -13 L 0 -13 L 0 3 L -5 3 Z" fill="#fff5a8" stroke="none"/>
            <path d="M -6 -13 C -6 -17 6 -17 6 -13 L 8 4 L -8 4 Z" fill="none"/>
            <rect x="-21" y="-1" width="7" height="6" rx="1.5" fill="#f7be24"/>
            <rect x="13" y="-1" width="7" height="6" rx="1.5" fill="#e49b1b"/>
            <path d="M -27 6 C -27 -17 27 -17 27 6 Z" fill="none"/>
            <path d="M -31 5 Q 0 1 31 5 Q 32 10 27 11 Q 0 6 -27 11 Q -32 10 -31 5 Z" fill="#f5bc22"/>
            <path d="M -26 9 Q 0 5 26 9 L 25 11 Q 0 7 -25 11 Z" fill="#c27412" stroke="none"/>
            <path d="M -31 5 Q 0 1 31 5 Q 32 10 27 11 Q 0 6 -27 11 Q -32 10 -31 5 Z" fill="none"/>
          </g>
        </g>
      </g>
    </svg>`;
  }

  // ---------- TUTORIAL STEP DIALOGUE & CONTEXTUAL HINTS ----------
  // Preserves every objective, cost, progress rule, and key phrase verbatim
  // while wrapping it in Barkedore's warm, playful, concise companion voice.
  const STEP_SCRIPTS = {
    gate_income: {
      introPaused: ({ park, catalog }) => {
        const pathCost = catalog.PATH_TIERS[0].cost;
        return `${WELCOME_INTRO_LINE} Time is paused while you look around—tap Let's Go to open the gates and earn $${park.admissionFee} per visitor toward your first $${pathCost} Dirt Trail!`;
      },
      active: ({ park, catalog }) => {
        const pathCost = catalog.PATH_TIERS[0].cost;
        return `Gates are open! Visiting dog owners pay $${park.admissionFee} on arrival. Tap 2x or 3x speed up top until we earn $${pathCost} for our first Dirt Trail!`;
      },
      complete: ({ customNote }) =>
        customNote || "Woof-hoo! Look at those first paws strolling in—and fresh cash in the till!",
      hint: () =>
        "Pssst! Tap 2x or 3x on the top-right speed bar to welcome visitors faster until you hit the Dirt Trail goal."
    },
    camera_3d: {
      active: ({ state }) =>
        state.oneFingerMode === 'ROTATE'
          ? `Let's sniff out a better view! Drag with 1 finger to orbit 360° (invert rotation ${state.invertRotation ? 'ON' : 'OFF'}), 2 fingers to pan, pinch to zoom, or tap the glowing 3D Compass controls.`
          : "Let's sniff out a better view! Drag with 1 finger to pan, 2 fingers to orbit 360°, pinch to zoom, or tap the glowing 3D Compass controls.",
      complete: ({ customNote }) =>
        customNote || "Fetching camera skills! Now you can inspect every wagging tail from any angle.",
      hint: () =>
        "Give the glowing Compass buttons on the side a quick tap (Zoom, Rotate, or Tilt) or drag on the park to finish this step!"
    },
    paths: {
      active: ({ catalog }) => {
        const p = catalog.PATH_TIERS[0];
        return `Pups love clean paws! Open the glowing Paths tab, pick T1 ${p.name} ($${p.cost}/tile), and tap or drag 3 walkway tiles from the park entrance.`;
      },
      complete: ({ customNote }) =>
        customNote || "Paws-itively tidy! Guests and pups will cruise right down those walkways.",
      hint: ({ state }) =>
        state.dockExpanded && state.activeTab === 'paths'
          ? "Tap the glowing Dirt Trail card in the bottom dock, then tap 3 grass tiles inside your park!"
          : "Tap the glowing Paths button on the side rail (or bottom dock) to pick Dirt Trail."
    },
    fences: {
      active: ({ park, catalog, gateStatus }) => {
        const f = catalog.FENCE_TIERS[0];
        if (!gateStatus.unlocked) {
          if (gateStatus.reason === 'too_small' && gateStatus.bestBounds) {
            const b = gateStatus.bestBounds;
            return `Ruff draft alert—that enclosure is ${b.width}×${b.height}, which is too small for zoomies! Expand your connected ${f.name} ($${f.cost}/edge) to at least 2 tiles wide by 3 tiles long (or 3×2) before placing the entrance gate.`;
          }
          return `Time for off-leash zoomies! Build a secure enclosure at least 2 tiles wide and 3 tiles long using ${f.name} ($${f.cost}/edge). Connect your fences around the yard (or leave 1 edge open) before placing the entrance gate.`;
        }
        const b = gateStatus.bestBounds;
        const dimTxt = b ? `${b.width}×${b.height} ` : '';
        return `Tail-wagging work! Your ${dimTxt}fence enclosure unlocked Fence Gates—pick ${f.name} Gate ($${f.gateCost}) and place it on one fence edge to finish your Dog Paddock!`;
      },
      complete: ({ customNote }) =>
        customNote || "Bow-wow! That fenced Dog Paddock is officially zoomie-approved!",
      hint: ({ state, gateStatus }) => {
        if (gateStatus && gateStatus.unlocked) {
          return "Your fence loop is big enough! Select Fence Gate in the Fences tab and tap one edge of your enclosure.";
        }
        if (gateStatus && gateStatus.reason === 'too_small') {
          return "Almost there! Extend one side of your fence so the enclosed yard is at least 2×3 (or 3×2) grid squares.";
        }
        return state.dockExpanded && state.activeTab === 'fences'
          ? "Tap Wood Fence in the dock, then tap grass tile edges to box in a 2×3 (or 3×2) rectangle."
          : "Open the glowing Fences tab, pick Wood Fence, and enclose a 2×3 (or 3×2) yard before placing the Gate.";
      }
    },
    amenities: {
      active: ({ catalog }) => {
        const wb = catalog.STRUCTURES.WATER_BOWL;
        return `Zoomies are thirsty work! Open the Shops/Amenities tab, choose ${wb.short} ($${wb.cost}), and set it on owned grass so visiting pups stay hydrated!`;
      },
      complete: ({ customNote }) =>
        customNote || "Slurp, slurp—refreshing! Happy, hydrated dogs stay longer and boost ratings.",
      hint: ({ state }) =>
        state.dockExpanded && state.activeTab === 'amenities'
          ? "Select the glowing Water Bowl card, then tap any open grass tile inside your park."
          : "Open the glowing Shops tab on the side rail (or bottom dock) to find the Water Bowl."
    },
    attractions: {
      active: ({ catalog }) => {
        const ramp = catalog.STRUCTURES.AGILITY_RAMP;
        const weave = catalog.STRUCTURES.WEAVE_POLES;
        return `Now let's give those paws a challenge! Open Rides & Play and build an ${ramp.short} ($${ramp.cost}) or ${weave.short} ($${weave.cost}) to boost Dog Fun and Star Rating!`;
      },
      complete: ({ customNote }) =>
        customNote || "10 out of 10—goodest agility setup! Watch the dogs line up to show off!",
      hint: ({ state }) =>
        state.dockExpanded && state.activeTab === 'attractions'
          ? "Pick Agility Ramp or Weave Poles from the dock and tap an open owned grass spot."
          : "Tap the glowing Rides tab to choose an Agility Ramp or Weave Poles."
    },
    concessions: {
      active: ({ catalog }) => {
        const ts = catalog.STRUCTURES.TREAT_STAND;
        return `Did someone say snacks?! Open Shops & Amenities and place a ${ts.short} ($${ts.cost}) to sell pup treats! (Concessions earn extra income once staffed.)`;
      },
      complete: ({ customNote }) =>
        customNote || "Mmm, peanut butter biscuits! Just wait till we hire an Attendant to run it!",
      hint: ({ state }) =>
        state.dockExpanded && state.activeTab === 'amenities'
          ? "Tap the glowing Treat Stand card and place it on clear grass near your paths."
          : "Open the glowing Shops tab to pick the Treat Stand."
    },
    rides: {
      active: ({ catalog }) => {
        const slide = catalog.STRUCTURES.PUPPY_SLIDE;
        return `Ready for our first headline thrill? Open Rides & Play and build a paid ${slide.name} ($${slide.cost}, Ticket $${slide.defaultPrice})!`;
      },
      complete: ({ customNote }) =>
        customNote || "Wheee! The Puppy Slide is up—wait until you see the pups zip down it!",
      hint: ({ state }) =>
        state.dockExpanded && state.activeTab === 'attractions'
          ? "Select the glowing Puppy Slide card and place it on a clear 2×2 grass patch."
          : "Open the glowing Rides tab and pick the Puppy Slide."
    },
    staff: {
      active: ({ park, catalog }) => {
        const att = catalog.STAFF_ROLES.ATTENDANT;
        const scp = catalog.STAFF_ROLES.SCOOPER;
        const rng = catalog.STAFF_ROLES.CLEANER;
        const hasAtt = (park.staff || []).some((e) => e.role === 'ATTENDANT');
        if (!hasAtt) {
          return `Even I only have four paws! Open Hire Staff and recruit a ${att.name} ($${att.hire}) to run your Treat Stand & Puppy Slide, plus a ${scp.name} ($${scp.hire}) or ${rng.name} ($${rng.hire})!`;
        }
        return `One helper down! Now hire a ${scp.name} ($${scp.hire}) or ${rng.name} ($${rng.hire}) to keep the grass spotless and attractions repaired.`;
      },
      complete: ({ customNote }) =>
        customNote || "Dream team assembled! Your crew will keep treats flowing and lawns squeaky clean.",
      hint: ({ park, state }) => {
        const hasAtt = (park.staff || []).some((e) => e.role === 'ATTENDANT');
        if (state.dockExpanded && state.activeTab === 'staff') {
          return hasAtt
            ? "Tap Poop Scooper or Park Ranger in the dock, then confirm the hire!"
            : "Tap Park Attendant in the dock and confirm the hire to staff your stand and slide.";
        }
        return "Open the glowing Hire tab to recruit your Park Attendant and Care crew.";
      }
    },
    pricing: {
      active: () =>
        "Time to sharpen my pencil! Open the glowing Prices panel (or Cash tab → Park Prices) and adjust Gate Admission, Ride Ticket, or Treat Stand pricing with the Fair Value guide!",
      complete: ({ customNote }) =>
        customNote || "Smart Barkitect budgeting! Fair prices keep wallets happy and tails wagging.",
      hint: ({ state }) =>
        state.activeModal === 'prices'
          ? "Tap any glowing +, −, or Fair Value button inside Park Prices to finish this step!"
          : "Tap the glowing Prices button on the left side rail (or Cash tab) to tune your prices."
    },
    repairs: {
      active: ({ park, catalog, state, emergencyRepairCost }) => {
        const broken = park.structures.find((s) => s.id === state.tutorialProgress.demoBrokenId)
          || park.structures.find((s) => s.isBroken || s.condition < 95);
        const repCost = emergencyRepairCost ? emergencyRepairCost(broken || 1) : 25;
        const name = broken && catalog.STRUCTURES[broken.type] ? catalog.STRUCTURES[broken.type].short : 'attraction';
        return `Uh-oh—enthusiastic pup play wore down your ${name}! Tap the glowing Repair ($${repCost}) button in the Inspector (or open Items) to patch it back to 100%!`;
      },
      complete: ({ customNote }) =>
        customNote || "Good as new! Quick repairs keep rides safe and Star Ratings shining.",
      hint: ({ state }) =>
        state.activeModal === 'inventory'
          ? "Tap the glowing Repair button beside the damaged structure in the Items list!"
          : "Tap the glowing Repair button in the right-hand Inspector card, or open Items on the side rail."
    },
    land: {
      active: ({ park, nextPlotCost }) => {
        const cost = nextPlotCost ? nextPlotCost(park) : 1200;
        return `Final paw-step! You earned an Expansion Grant—open the glowing Land tab and buy an adjacent Expand Parcel ($${cost.toLocaleString()}) for +144 buildable tiles!`;
      },
      complete: ({ customNote }) =>
        customNote || "Woof-hoo! Look at all that fresh green grass! You're a certified master Barkitect!",
      hint: ({ state }) =>
        state.dockExpanded && state.activeTab === 'land'
          ? "Tap any glowing adjacent Expand Parcel card in the Land dock to grow your park!"
          : "Open the glowing Land tab to unlock an adjacent parcel with your Expansion Grant."
    }
  };

  const ENCOURAGING_MISTAKE_LINES = [
    "Ruff spot—no worries! Try placing that on open grass inside your owned park.",
    "Good instincts! Let's tweak that spot slightly—Barkedore believes in you!",
    "Oopsie-paws! Check the glowing guide and give it another go.",
    "Almost got it! Follow the glowing highlight—or tap Skip anytime if you want free play."
  ];

  // ---------- POST-TUTORIAL ASSISTANT TOPICS (STRICTLY REAL IMPLEMENTED FEATURES) ----------
  const ASSISTANT_TOPICS = [
    {
      id: 'pulse',
      label: 'Park Pulse',
      mood: 'welcome',
      getTip: ({ park, catalog }) => buildLiveParkPulseTip(park, catalog)
    },
    {
      id: 'building',
      label: 'Building & Fences',
      mood: 'instruct',
      getTip: () =>
        "Lay Paths from the Entrance Gate so visitors reach attractions smoothly. For an off-leash Dog Paddock, enclose at least a 2×3 (or 3×2) yard with Fences, then add 1 Fence Gate on an edge."
    },
    {
      id: 'moving',
      label: 'Move & Rotate',
      mood: 'instruct',
      getTip: () =>
        "Tap Move on the side rail (or Move inside the Inspector) to auto-pause and reposition items. Touch or click and drag any selected structure—or the Park Entrance Gate along the border—rotate with Left/Right, and tap Done to confirm!"
    },
    {
      id: 'dogs',
      label: 'Dogs & Play',
      mood: 'celebrate',
      getTip: () =>
        "Balance hydration (Water Bowls), play attractions (Agility Ramps, Weave Poles, Ball Launchers where dogs chase launched balls!), and paid rides like the Puppy Slide to maximize Dog Fun and Star Rating."
    },
    {
      id: 'staff',
      label: 'Staff & Morale',
      mood: 'welcome',
      getTip: () =>
        "Park Attendants staff Treat Stands and paid rides, Poop Scoopers clear messes, and Park Rangers clean & maintain attractions. Check the Staff Roster modal to monitor morale and pay requests."
    },
    {
      id: 'finances',
      label: 'Prices & Cash',
      mood: 'instruct',
      getTip: () =>
        "Open Prices to tune Gate Admission, Ride Tickets, and Concession prices using the Fair Value helper. Watch daily profit and grants in Ledger, and unlock adjacent +144-tile parcels in Land when cash grows."
    },
    {
      id: 'repairs',
      label: 'Repairs & Controls',
      mood: 'hint',
      getTip: () =>
        "Heavy play wears down attractions—tap any worn structure (or open Items) for Emergency Repair. Use the Compass cluster to rotate 360°, tilt to dog eye-level, zoom, or switch 1-finger Pan/Orbit in Menu."
    }
  ];

  function buildLiveParkPulseTip(park, catalog) {
    if (!park) {
      return "Your park is ready for paw-some builds! Pick a topic below whenever you want a quick refresher.";
    }
    const structures = Array.isArray(park.structures) ? park.structures : [];
    const staff = Array.isArray(park.staff) ? park.staff : [];
    const broken = structures.find((s) => s.isBroken || (typeof s.condition === 'number' && s.condition < 45));
    if (broken) {
      const def = catalog && catalog.STRUCTURES && catalog.STRUCTURES[broken.type];
      const name = def ? def.short : 'attraction';
      return `Heads up! Your ${name} is worn down (${Math.round(broken.condition || 0)}%). Tap it or open Items on the side rail to run an Emergency Repair before guests grumble!`;
    }

    const blockedCount = Array.isArray(park.blockedStructureIds) ? park.blockedStructureIds.length : 0;
    if (blockedCount > 0) {
      return `Sniff test: ${blockedCount} structure${blockedCount === 1 ? ' is' : 's are'} unreachable! Connect a clear Path from the Entrance Gate (or drag-move the object in Move mode) so pups can get there.`;
    }

    const needsAttendant = structures.some((s) => {
      const def = catalog && catalog.STRUCTURES && catalog.STRUCTURES[s.type];
      return def && (def.isConcession || def.isRide || def.needsStaff);
    });
    const hasAttendant = staff.some((e) => e.role === 'ATTENDANT');
    if (needsAttendant && !hasAttendant) {
      return "You have a Treat Stand or Ride waiting for a friendly face! Open Hire and recruit a Park Attendant so it can serve guests and earn cash.";
    }

    const lowMoraleStaff = staff.find((e) => !!e.pendingPayRequest || !!e.resignationWarningDay || (typeof e.morale === 'number' && e.morale < 30));
    if (lowMoraleStaff) {
      return `Team pulse check: ${lowMoraleStaff.name || 'a staff member'} needs attention! Open the Staff Roster modal to check morale or pay requests.`;
    }

    const poops = Array.isArray(park.poops) ? park.poops.length : 0;
    if (poops >= 4 && !staff.some((e) => e.role === 'SCOOPER' || e.role === 'CLEANER')) {
      return `Whew—${poops} messes spotted on the lawn! Open Hire and recruit a Poop Scooper or Park Ranger to keep cleanliness and Star Rating high.`;
    }

    const hasWater = structures.some((s) => s.type === 'WATER_BOWL' || s.type === 'SPLASH_FOUNTAIN');
    if (!hasWater) {
      return "Pups get thirsty fast! Place a Water Bowl from the Shops tab so dogs stay hydrated and stick around longer.";
    }

    const paddocks = Array.isArray(park.paddocks) ? park.paddocks.length : 0;
    if (paddocks === 0) {
      return "Want happy off-leash zoomies? Enclose at least a 2×3 yard with Fences and place 1 Fence Gate to open a Dog Paddock!";
    }

    const rating = typeof park.rating === 'number' ? park.rating.toFixed(1) : '1.0';
    return `Tail-wagging shape! Your park is humming at ★ ${rating} with ${structures.length} structure${structures.length === 1 ? '' : 's'} and ${staff.length} crew. Try dragging objects in Move mode or expanding Land next!`;
  }

  // ---------- CONTROLLER ----------
  function createController() {
    let initialized = false;
    let currentMood = 'idle';
    let flashMood = null;
    let flashMoodRemaining = 0;
    let reactionNote = null;
    let reactionRemaining = 0;
    let mistakeIndex = 0;

    // 20-second contextual stuck-player hint state
    let trackedStep = -1;
    let trackedProgressSig = '';
    let idleElapsedSec = 0;
    let hintShownSteps = new Set();
    let activeHintText = null;

    // Post-tutorial assistant drawer state
    let assistantOpen = false;
    let activeTopicId = 'pulse';
    let lastContext = null;
    let graduationWaveRemaining = 0;

    function mountMascotArt() {
      const tutHost = document.getElementById('barkedore-tutorial-avatar');
      if (tutHost && !tutHost.dataset.mounted) {
        tutHost.innerHTML = renderMascotSvg('full', 'bd-tut');
        tutHost.dataset.mounted = '1';
      }
      const fabHost = document.getElementById('barkedore-fab-avatar');
      if (fabHost && !fabHost.dataset.mounted) {
        fabHost.innerHTML = renderMascotSvg('portrait', 'bd-fab');
        fabHost.dataset.mounted = '1';
      }
      const panelHost = document.getElementById('barkedore-assistant-avatar');
      if (panelHost && !panelHost.dataset.mounted) {
        panelHost.innerHTML = renderMascotSvg('portrait', 'bd-panel');
        panelHost.dataset.mounted = '1';
      }
    }

    function applyMoodClass(el, mood) {
      if (!el || !el.classList) return;
      const moods = ['idle', 'welcome', 'instruct', 'celebrate', 'encourage', 'hint', 'proud'];
      for (const m of moods) {
        el.classList.toggle(`barkedore-mood-${m}`, m === mood);
      }
      if (el.dataset) el.dataset.mood = mood;
    }

    function computeProgressSignature(ctx) {
      if (!ctx || !ctx.state || !ctx.park) return '';
      const st = ctx.state;
      const pk = ctx.park;
      const tp = st.tutorialProgress || {};
      const gateStatus = ctx.gateStatus || { unlocked: false, solidFenceCount: 0, reason: '' };
      return [
        st.tutorialStep,
        st.tutorialIntroConfirmed ? 1 : 0,
        st.tutorialAwaitingContinue ? 1 : 0,
        st.tutorialStep === 0 ? Math.min(20, Math.floor(st.cash || 0)) : 0,
        tp.pathsPlaced || 0,
        tp.cameraMoved ? 1 : 0,
        tp.priceAdjusted ? 1 : 0,
        gateStatus.solidFenceCount || 0,
        gateStatus.unlocked ? 1 : 0,
        (pk.paddocks || []).length,
        (pk.structures || []).length,
        (pk.staff || []).length,
        (pk.ownedPlots || []).length,
        st.activeTab || '',
        st.dockExpanded ? 1 : 0
      ].join('|');
    }

    function getStepDialogue(ctx) {
      const { spec, state, park, catalog, gateStatus, isAwaiting, isReviewing, activeStep, totalSteps, emergencyRepairCost, nextPlotCost } = ctx;
      const entry = (spec && STEP_SCRIPTS[spec.id]) || null;

      if (isAwaiting) {
        const nextSpec = ctx.nextSpec;
        const praise = entry && typeof entry.complete === 'function'
          ? entry.complete({ customNote: state.tutorialCompleteNote, park, state, catalog })
          : (state.tutorialCompleteNote || `${spec.title} complete!`);
        const follow = nextSpec
          ? `Next up: ${nextSpec.title}. Tap Continue when you're ready!`
          : "All 12 guided steps finished! Tap Finish Tutorial to unlock full park controls—I'll be right in the corner whenever you need a paw!";
        return `${praise} ${follow}`;
      }

      if (spec && spec.id === 'gate_income' && !isReviewing && ctx.isIntroPaused) {
        return entry.introPaused({ park, state, catalog });
      }

      if (entry && typeof entry.active === 'function') {
        return entry.active({ park, state, catalog, gateStatus, emergencyRepairCost, nextPlotCost });
      }

      return typeof spec.body === 'function' ? spec.body(park) : (spec.body || '');
    }

    function getStepHint(ctx) {
      if (!ctx || !ctx.spec) return '';
      const entry = STEP_SCRIPTS[ctx.spec.id];
      if (!entry || typeof entry.hint !== 'function') return '';
      return entry.hint(ctx);
    }

    function resolveTutorialMood(ctx) {
      if (flashMood && flashMoodRemaining > 0) return flashMood;
      if (ctx.isIntroPaused) return 'welcome';
      if (ctx.isAwaiting) {
        return ctx.activeStep >= ctx.totalSteps - 1 ? 'proud' : 'celebrate';
      }
      if (activeHintText) return 'hint';
      return 'instruct';
    }

    function pulseSpotlightTargets() {
      if (typeof document === 'undefined' || !document.querySelectorAll) return;
      document.querySelectorAll('.tutorial-spotlight').forEach((el) => {
        el.classList.remove('barkedore-hint-pulse');
        el.classList.add('barkedore-hint-pulse');
      });
    }

    function syncTutorialPresentation(ctx) {
      lastContext = ctx;
      mountMascotArt();

      const companionWrap = document.getElementById('barkedore-tutorial-wrap');
      const card = document.getElementById('tutorial-card');
      const speakerEl = document.getElementById('barkedore-speaker-name');
      const hintStrip = document.getElementById('barkedore-hint-strip');
      const hintTextEl = document.getElementById('barkedore-hint-text');
      const bodyEl = document.getElementById('tutorial-body');
      const dockAvatar = document.getElementById('barkedore-tutorial-avatar');

      const tutorialVisible = !!(ctx.isTutorialActive && !ctx.state.isPhotoMode);

      if (companionWrap) {
        companionWrap.classList.toggle('hidden', !tutorialVisible);
        companionWrap.classList.toggle('is-intro', !!(tutorialVisible && ctx.isIntroPaused));
        companionWrap.classList.toggle('is-celebrating', !!(tutorialVisible && ctx.isAwaiting));
      }

      if (tutorialVisible) {
        // Track step transitions & progress changes so the 20s hint timer stays accurate
        const progSig = computeProgressSignature(ctx);
        if (trackedStep !== ctx.activeStep) {
          trackedStep = ctx.activeStep;
          trackedProgressSig = progSig;
          idleElapsedSec = 0;
          activeHintText = null;
          reactionNote = null;
          reactionRemaining = 0;
        } else if (progSig !== trackedProgressSig) {
          trackedProgressSig = progSig;
          idleElapsedSec = 0;
        }
        if (ctx.isAwaiting || ctx.isReviewing || ctx.isIntroPaused) {
          activeHintText = null;
          idleElapsedSec = 0;
        }

        if (speakerEl) {
          speakerEl.textContent = ctx.isIntroPaused
            ? `${MASCOT_NAME} • Official Park Companion`
            : `${MASCOT_NAME}`;
        }

        if (bodyEl && ctx.spec) {
          bodyEl.textContent = getStepDialogue(ctx);
        }

        currentMood = resolveTutorialMood(ctx);
        applyMoodClass(companionWrap, currentMood);
        applyMoodClass(dockAvatar, currentMood);
        applyMoodClass(card, currentMood);

        // Display either an encouraging mistake line or the contextual 20s stuck hint
        const stripMsg = (reactionRemaining > 0 && reactionNote)
          ? reactionNote
          : activeHintText;
        if (hintStrip && hintTextEl) {
          if (stripMsg && !ctx.isAwaiting && !ctx.isIntroPaused) {
            hintTextEl.textContent = stripMsg;
            hintStrip.classList.remove('hidden');
            hintStrip.classList.toggle('is-encourage', !!(reactionRemaining > 0 && reactionNote));
          } else {
            hintStrip.classList.add('hidden');
          }
        }
      } else {
        activeHintText = null;
        idleElapsedSec = 0;
      }

      syncAssistantPresentation(ctx);
    }

    function syncAssistantPresentation(ctx) {
      const fabBtn = document.getElementById('barkedore-assistant-fab');
      const panel = document.getElementById('barkedore-assistant-panel');
      const topicsRow = document.getElementById('barkedore-assistant-topics');
      const tipEl = document.getElementById('barkedore-assistant-tip');
      const avatarEl = document.getElementById('barkedore-assistant-avatar');

      const showAssistantFab = !!(
        ctx &&
        !ctx.isTutorialActive &&
        !ctx.state.isPhotoMode &&
        !ctx.state.isPortraitBlocked
      );

      if (!showAssistantFab && assistantOpen) {
        assistantOpen = false;
      }

      if (fabBtn) {
        fabBtn.classList.toggle('hidden', !showAssistantFab);
        fabBtn.classList.toggle('is-open', assistantOpen);
        fabBtn.classList.toggle('is-waving', graduationWaveRemaining > 0);
        fabBtn.classList.toggle('dock-raised', !!(ctx && ctx.state && ctx.state.dockExpanded));
        if (fabBtn.setAttribute) {
          fabBtn.setAttribute('aria-expanded', assistantOpen ? 'true' : 'false');
        }
      }

      if (panel) {
        panel.classList.toggle('hidden', !(showAssistantFab && assistantOpen));
        panel.classList.toggle('dock-raised', !!(ctx && ctx.state && ctx.state.dockExpanded));
      }

      if (showAssistantFab && assistantOpen) {
        const topic = ASSISTANT_TOPICS.find((t) => t.id === activeTopicId) || ASSISTANT_TOPICS[0];
        if (topicsRow) {
          topicsRow.innerHTML = ASSISTANT_TOPICS.map((t) =>
            `<button type="button" class="bd-topic-chip ${t.id === topic.id ? 'active' : ''}" data-bd-topic="${t.id}">${t.label}</button>`
          ).join('');
          topicsRow.querySelectorAll('[data-bd-topic]').forEach((btn) => {
            btn.onclick = () => {
              activeTopicId = btn.dataset.bdTopic || 'pulse';
              syncAssistantPresentation(lastContext);
            };
          });
        }
        if (tipEl) {
          tipEl.textContent = topic.getTip({
            park: ctx.park,
            state: ctx.state,
            catalog: ctx.catalog
          });
        }
        applyMoodClass(avatarEl, topic.mood || 'welcome');
      }
    }

    function tick(dt, ctx) {
      if (!(dt > 0)) return;
      if (ctx) lastContext = ctx;
      const cur = lastContext;
      if (!cur || !cur.state) return;

      // Freeze all Barkedore timers during mandatory portrait pause
      if (cur.state.isPortraitBlocked) return;

      let needsSync = false;

      if (flashMoodRemaining > 0) {
        flashMoodRemaining = Math.max(0, flashMoodRemaining - dt);
        if (flashMoodRemaining === 0) {
          flashMood = null;
          needsSync = true;
        }
      }

      if (reactionRemaining > 0) {
        reactionRemaining = Math.max(0, reactionRemaining - dt);
        if (reactionRemaining === 0) {
          reactionNote = null;
          needsSync = true;
        }
      }

      if (graduationWaveRemaining > 0) {
        graduationWaveRemaining = Math.max(0, graduationWaveRemaining - dt);
        if (graduationWaveRemaining === 0) needsSync = true;
      }

      // 20-second contextual stuck-player hint watchdog (active tutorial only)
      if (cur.isTutorialActive && !cur.isIntroPaused && !cur.isAwaiting && !cur.isReviewing && !cur.state.isPhotoMode) {
        const stepId = cur.spec ? cur.spec.id : String(cur.activeStep);
        const modalBlocksTimer = !!(
          cur.state.activeModal &&
          !(cur.activeStep === 9 && cur.state.activeModal === 'prices') &&
          !(cur.activeStep === 10 && cur.state.activeModal === 'inventory')
        );
        const toolKind = cur.state.tool && cur.state.tool.kind;
        const inBuildTool = toolKind === 'path' || toolKind === 'fence' || toolKind === 'structure';
        const manuallyPaused = cur.state.simSpeed === 0 && !inBuildTool && cur.activeStep !== 9 && cur.activeStep !== 10;

        if (!modalBlocksTimer && !manuallyPaused && !hintShownSteps.has(stepId)) {
          idleElapsedSec += dt;
          if (idleElapsedSec >= STUCK_HINT_DELAY_SEC) {
            const hint = getStepHint(cur);
            if (hint) {
              hintShownSteps.add(stepId);
              activeHintText = `Hint: ${hint}`;
              flashMood = 'hint';
              flashMoodRemaining = 6;
              pulseSpotlightTargets();
              needsSync = true;
            }
          }
        }
      }

      if (needsSync && lastContext) {
        syncTutorialPresentation(lastContext);
      }
    }

    function onIntroConfirmed() {
      flashMood = 'celebrate';
      flashMoodRemaining = 2.2;
      idleElapsedSec = 0;
      activeHintText = null;
      reactionNote = null;
      reactionRemaining = 0;
    }

    function onStepCompleted(stepIndex, isFinalStep) {
      flashMood = isFinalStep ? 'proud' : 'celebrate';
      flashMoodRemaining = isFinalStep ? 5.0 : 3.5;
      activeHintText = null;
      reactionNote = null;
      reactionRemaining = 0;
      idleElapsedSec = 0;
    }

    function onTutorialFinished() {
      flashMood = 'proud';
      flashMoodRemaining = 4.0;
      graduationWaveRemaining = 8.0;
      activeHintText = null;
      reactionNote = null;
      reactionRemaining = 0;
      assistantOpen = false;
      activeTopicId = 'pulse';
    }

    function onTutorialSkipped() {
      // Stop all tutorial dialogue immediately and stay quiet until player opts in
      flashMood = null;
      flashMoodRemaining = 0;
      graduationWaveRemaining = 0;
      activeHintText = null;
      reactionNote = null;
      reactionRemaining = 0;
      idleElapsedSec = 0;
      assistantOpen = false;
      activeTopicId = 'pulse';
    }

    function onTutorialReplayed() {
      trackedStep = -1;
      trackedProgressSig = '';
      idleElapsedSec = 0;
      hintShownSteps = new Set();
      activeHintText = null;
      reactionNote = null;
      reactionRemaining = 0;
      flashMood = 'welcome';
      flashMoodRemaining = 3.0;
      assistantOpen = false;
    }

    function onPlayerMistake(customHint) {
      if (!lastContext || !lastContext.isTutorialActive || lastContext.isIntroPaused || lastContext.isAwaiting) {
        return;
      }
      flashMood = 'encourage';
      flashMoodRemaining = MOOD_FLASH_DEFAULT_SEC;
      reactionNote = customHint || ENCOURAGING_MISTAKE_LINES[mistakeIndex % ENCOURAGING_MISTAKE_LINES.length];
      mistakeIndex++;
      reactionRemaining = 5.0;
      syncTutorialPresentation(lastContext);
    }

    function toggleOnDemandHint() {
      if (!lastContext || !lastContext.isTutorialActive || lastContext.isIntroPaused || lastContext.isAwaiting) {
        return false;
      }
      const hint = getStepHint(lastContext);
      if (!hint) return false;
      const stepId = lastContext.spec ? lastContext.spec.id : String(lastContext.activeStep);
      hintShownSteps.add(stepId);
      activeHintText = `Hint: ${hint}`;
      flashMood = 'hint';
      flashMoodRemaining = 4.0;
      pulseSpotlightTargets();
      syncTutorialPresentation(lastContext);
      return true;
    }

    function openAssistant(topicId) {
      if (!lastContext || lastContext.isTutorialActive || lastContext.state.isPortraitBlocked) return false;
      if (topicId && ASSISTANT_TOPICS.some((t) => t.id === topicId)) {
        activeTopicId = topicId;
      } else {
        activeTopicId = 'pulse';
      }
      assistantOpen = true;
      graduationWaveRemaining = 0;
      syncAssistantPresentation(lastContext);
      return true;
    }

    function closeAssistant() {
      if (!assistantOpen) return false;
      assistantOpen = false;
      if (lastContext) syncAssistantPresentation(lastContext);
      return true;
    }

    function toggleAssistant() {
      return assistantOpen ? closeAssistant() : openAssistant();
    }

    function wireDomEvents() {
      if (initialized) return;
      initialized = true;
      mountMascotArt();

      const mascotBtn = document.getElementById('barkedore-tutorial-avatar');
      if (mascotBtn) {
        mascotBtn.onclick = (e) => {
          if (e && e.stopPropagation) e.stopPropagation();
          toggleOnDemandHint();
        };
      }

      const fabBtn = document.getElementById('barkedore-assistant-fab');
      if (fabBtn) {
        fabBtn.onclick = (e) => {
          if (e && e.stopPropagation) e.stopPropagation();
          toggleAssistant();
        };
      }

      const closeBtn = document.getElementById('barkedore-assistant-close');
      if (closeBtn) {
        closeBtn.onclick = (e) => {
          if (e && e.stopPropagation) e.stopPropagation();
          closeAssistant();
        };
      }
    }

    function getDebugState() {
      return {
        name: MASCOT_NAME,
        mood: currentMood,
        flashMood,
        idleElapsedSec,
        hintShownSteps: Array.from(hintShownSteps),
        activeHintText,
        reactionNote,
        assistantOpen,
        activeTopicId,
        stuckHintDelaySec: STUCK_HINT_DELAY_SEC
      };
    }

    return {
      MASCOT_NAME,
      WELCOME_INTRO_LINE,
      STUCK_HINT_DELAY_SEC,
      ASSISTANT_TOPICS,
      renderMascotSvg,
      buildLiveParkPulseTip,
      wireDomEvents,
      syncTutorialPresentation,
      syncAssistantPresentation,
      tick,
      onIntroConfirmed,
      onStepCompleted,
      onTutorialFinished,
      onTutorialSkipped,
      onTutorialReplayed,
      onPlayerMistake,
      toggleOnDemandHint,
      openAssistant,
      closeAssistant,
      toggleAssistant,
      getDebugState
    };
  }

  B.Barkedore = createController();
  B.createBarkedoreController = createController;
})();
