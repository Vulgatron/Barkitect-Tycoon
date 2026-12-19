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
   * Resolves the icon asset directory cleanly whether loaded from /docs/index.html
   * (Android WebView / GitHub Pages) or root /index.html.
   */
  function resolveAssetBase() {
    try {
      if (typeof document !== 'undefined' && document.querySelector) {
        const scriptEl = document.querySelector('script[src*="barkedore.js"]');
        const src = scriptEl && scriptEl.getAttribute ? (scriptEl.getAttribute('src') || '') : '';
        if (src.includes('./docs/') || src.includes('/docs/')) {
          return './docs/icons/';
        }
      }
    } catch (_) {}
    return './icons/';
  }

  /**
   * Builds the fully articulated, icon-exact Barkedore puppet rig using the
   * 3 precision-extracted transparent PNG layers from the official app icon
   * (barkedore_tail.png, barkedore_body.png, barkedore_head.png) plus
   * pixel-aligned eyelid blink and happy squinted eye overlays.
   *
   * Unified rig coordinate space: 376 x 488
   *   Tail pivot: (276, 339)
   *   Body breathing pivot: (150, 476)
   *   Head tilt pivot: (132, 232)
   *   Left eye center: (95.3, 120.3)  |  Right eye center: (155.5, 128.5)
   *
   * @param {'full'|'portrait'} variant
   * @param {string} idPrefix
   */
  function renderMascotSvg(variant = 'full', idPrefix = 'bd') {
    const isPortrait = variant === 'portrait';
    const base = resolveAssetBase();
    const viewBox = isPortrait ? '10 2 258 258' : '0 0 376 488';
    const ariaLabel = isPortrait
      ? `${MASCOT_NAME} portrait icon`
      : `${MASCOT_NAME}, your dog park companion`;

    const tailAndBodyMarkup = isPortrait
      ? ''
      : `
        <g class="bd-tail" data-layer="tail">
          <image class="bd-layer-img" href="${base}barkedore_tail.png" x="0" y="0" width="376" height="488" preserveAspectRatio="xMidYMid meet"/>
        </g>
        <g class="bd-body" data-layer="body">
          <image class="bd-layer-img" href="${base}barkedore_body.png" x="0" y="0" width="376" height="488" preserveAspectRatio="xMidYMid meet"/>
        </g>`;

    return `<svg class="barkedore-svg barkedore-svg-${variant}" data-mascot="barkedore" data-art-source="icon-cutout-rig" viewBox="${viewBox}" role="img" aria-label="${ariaLabel}">
      <g id="${idPrefix}-rig" class="bd-rig">
        <g class="bd-sparkles" aria-hidden="true">
          <path d="M 42 26 L 47 40 L 61 45 L 47 50 L 42 64 L 37 50 L 23 45 L 37 40 Z" fill="#fff2a6" stroke="#3a190a" stroke-width="2.2"/>
          <path d="M 244 30 L 248 41 L 259 45 L 248 49 L 244 60 L 240 49 L 229 45 L 240 41 Z" fill="#4ade80" stroke="#3a190a" stroke-width="2.0"/>
          <path d="M 272 86 L 275 93 L 282 96 L 275 99 L 272 106 L 269 99 L 262 96 L 269 93 Z" fill="#fde047" stroke="#3a190a" stroke-width="1.8"/>
        </g>
        ${tailAndBodyMarkup}
        <g class="bd-head" data-layer="head">
          <image class="bd-layer-img" href="${base}barkedore_head.png" x="0" y="0" width="376" height="488" preserveAspectRatio="xMidYMid meet"/>
          <!-- Pixel-aligned natural periodic blinking eyelids (matched to icon golden fur) -->
          <g class="bd-eyelids-blink" aria-hidden="true">
            <ellipse cx="95.3" cy="120.3" rx="12.5" ry="12.2" fill="#f7bd57"/>
            <path d="M 84.5 121.5 Q 95.3 128.5 106.0 120.0" fill="none" stroke="#3a190a" stroke-width="3.6" stroke-linecap="round"/>
            <ellipse cx="155.5" cy="128.5" rx="15.0" ry="12.5" fill="#f1a240"/>
            <path d="M 142.5 128.8 Q 155.5 136.5 168.0 129.0" fill="none" stroke="#3a190a" stroke-width="3.6" stroke-linecap="round"/>
          </g>
          <!-- Pixel-aligned joyful squinted smile eyes for Celebrate & Proud moods -->
          <g class="bd-eyes-happy" aria-hidden="true">
            <ellipse cx="95.3" cy="120.3" rx="12.8" ry="12.4" fill="#f7bd57"/>
            <path d="M 84.5 123.0 Q 95.3 111.5 106.0 122.0" fill="none" stroke="#3a190a" stroke-width="4.2" stroke-linecap="round"/>
            <ellipse cx="155.5" cy="128.5" rx="15.2" ry="12.6" fill="#f1a240"/>
            <path d="M 142.5 131.5 Q 155.5 119.5 168.2 131.0" fill="none" stroke="#3a190a" stroke-width="4.2" stroke-linecap="round"/>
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
        return `Now let's give those paws a challenge! Open Rides & Play and build an ${ramp.short} ($${ramp.cost}) or ${weave.short} ($${weave.cost}) to boost Dog Fun and Barks Rating!`;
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
        customNote || "Good as new! Quick repairs keep rides safe and Barks Ratings shining.",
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
        "Balance hydration (Water Bowls), play attractions (Agility Ramps, Weave Poles, Ball Launchers where dogs chase launched balls!), and paid rides like the Puppy Slide to maximize Dog Fun and Barks Rating."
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
      return `Whew—${poops} messes spotted on the lawn! Open Hire and recruit a Poop Scooper or Park Ranger to keep cleanliness and Barks Rating high.`;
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
    return `Tail-wagging shape! Your park is humming at ${rating} Barks with ${structures.length} structure${structures.length === 1 ? '' : 's'} and ${staff.length} crew. Try dragging objects in Move mode or expanding Land next!`;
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
