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

  function escapeHtml(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCompactSignedCash(amount) {
    const n = Math.round(Number(amount) || 0);
    if (n < 0) return `-$${Math.abs(n).toLocaleString()}`;
    return `$${n.toLocaleString()}`;
  }

  // ---------- POST-TUTORIAL ASSISTANT TOPICS (STRICTLY REAL IMPLEMENTED FEATURES) ----------
  const ASSISTANT_TOPICS = [
    {
      id: 'pulse',
      label: 'Park Pulse',
      mood: 'welcome',
      getTip: ({ park, state, catalog, extras }) => buildLiveParkPulseTip(park, catalog, { state, ...(extras || {}) })
    },
    {
      id: 'building',
      label: 'Building & Fences',
      mood: 'instruct',
      quickLinks: [
        { modal: 'inventory', label: 'Items' },
        { modal: 'analytics', label: 'Stats' }
      ],
      getTip: () =>
        "Lay Paths from the Entrance Gate so visitors reach attractions smoothly. For an off-leash Dog Paddock, enclose at least a 2×3 (or 3×2) yard with Fences, then add 1 Fence Gate on an edge."
    },
    {
      id: 'moving',
      label: 'Move & Rotate',
      mood: 'instruct',
      quickLinks: [
        { modal: 'inventory', label: 'Items' }
      ],
      getTip: () =>
        "Tap Move on the side rail (or Move inside the Inspector) to auto-pause and reposition items. Touch or click and drag any selected structure—or the Park Entrance Gate along the border—rotate with Left/Right, and tap Done to confirm!"
    },
    {
      id: 'dogs',
      label: 'Dogs & Play',
      mood: 'celebrate',
      quickLinks: [
        { modal: 'visitors', label: 'Guests' },
        { modal: 'social', label: 'BarkFeed' }
      ],
      getTip: () =>
        "Balance hydration (Water Bowls and Splash Pads), play attractions (Agility Ramps, Weave Poles, Ball Launchers where dogs chase launched balls!), and paid rides like the Puppy Slide to maximize Dog Fun and Barks Rating."
    },
    {
      id: 'staff',
      label: 'Staff & Morale',
      mood: 'welcome',
      quickLinks: [
        { modal: 'staffRoster', label: 'Staff Roster' },
        { modal: 'ledger', label: 'Payroll Ledger' }
      ],
      getTip: () =>
        "Park Attendants staff Treat Stands and paid rides, Poop Scoopers clear messes, and Park Rangers clean & maintain attractions. Check the Staff Roster modal to monitor morale and pay requests."
    },
    {
      id: 'finances',
      label: 'Prices & Cash',
      mood: 'instruct',
      quickLinks: [
        { modal: 'prices', label: 'Prices' },
        { modal: 'ledger', label: 'Ledger' },
        { modal: 'analytics', label: 'Stats' }
      ],
      getTip: () =>
        "Open Prices to tune Gate Admission, Ride Tickets, and Concession prices using the Fair Value helper. Watch daily profit and grants in Ledger, and unlock adjacent +144-tile parcels in Land when cash grows."
    },
    {
      id: 'repairs',
      label: 'Repairs & Controls',
      mood: 'hint',
      quickLinks: [
        { modal: 'inventory', label: 'Items & Repair' },
        { modal: 'settings', label: 'Controls & Save' }
      ],
      getTip: () =>
        "Heavy play wears down attractions—tap any worn structure (or open Items) for Emergency Repair. Use the Compass cluster to rotate 360°, tilt to dog eye-level, zoom, or switch 1-finger Pan/Orbit in Menu."
    }
  ];

  function analyzeParkPulse(park, catalog, opts = {}) {
    if (!park) {
      return {
        summaryText: "Your park is ready for paw-some builds! Pick a topic below whenever you want a quick refresher.",
        mood: 'welcome',
        issues: [],
        urgentCount: 0,
        metrics: {
          rating: '1.0',
          cash: 0,
          guests: 0,
          guestCap: null,
          structures: 0,
          staff: 0,
          litter: 0,
          monthlyCount: 0,
          hasPendingMonthly: false
        }
      };
    }

    const st = opts.state || null;
    const structures = Array.isArray(park.structures) ? park.structures : [];
    const staff = Array.isArray(park.staff) ? park.staff : [];
    const visitors = Array.isArray(park.visitors) ? park.visitors : [];
    const litterCount = Array.isArray(park.litter) ? park.litter.length : 0;
    const blockedCount = Array.isArray(park.blockedStructureIds) ? park.blockedStructureIds.length : 0;
    const paddocksCount = Array.isArray(park.paddocks) ? park.paddocks.length : 0;
    const monthlyCount = Array.isArray(park.monthlySummaryHistory) ? park.monthlySummaryHistory.length : 0;
    const hasPendingMonthly = !!park.pendingMonthlySummary;
    const cash = st && typeof st.cash === 'number' && Number.isFinite(st.cash)
      ? st.cash
      : (typeof opts.cash === 'number' && Number.isFinite(opts.cash) ? opts.cash : null);
    const admEval = opts.admissionEval || null;
    const crowdCap = opts.crowdCap || null;
    const rating = typeof park.rating === 'number' && Number.isFinite(park.rating) ? park.rating.toFixed(1) : '1.0';

    const issues = [];

    // 1. Cash Deficit
    if (typeof cash === 'number' && cash < 0) {
      issues.push({
        id: 'cash_deficit',
        severity: 'critical',
        priority: 100,
        badge: 'Cash',
        text: `Cash deficit (${formatCompactSignedCash(cash)})! Review Payroll & Upkeep in Ledger or adjust park prices.`,
        modal: 'ledger',
        actionLabel: 'Ledger'
      });
    }

    // 2. Broken / Worn Structures
    const wornStructures = structures
      .filter((s) => s.isBroken || (typeof s.condition === 'number' && s.condition < 45))
      .sort((a, b) => (a.isBroken === b.isBroken ? (a.condition || 0) - (b.condition || 0) : (a.isBroken ? -1 : 1)));
    if (wornStructures.length > 0) {
      const worst = wornStructures[0];
      const def = catalog && catalog.STRUCTURES && catalog.STRUCTURES[worst.type];
      const name = def ? def.short : 'attraction';
      const extraNote = wornStructures.length > 1 ? ` (+${wornStructures.length - 1} more worn)` : '';
      issues.push({
        id: 'broken_structures',
        severity: 'critical',
        priority: 95,
        badge: 'Repair',
        text: `Heads up! Your ${name} is worn down (${Math.round(worst.condition || 0)}%)${extraNote}. Open Items for Emergency Repair before guests grumble!`,
        modal: 'inventory',
        actionLabel: 'Items'
      });
    }

    // 3. Staff Resignation Warnings, Pay Requests, Critical (<20) or Low (<30) Morale
    const resigningStaff = staff.filter((e) => !!e.resignationWarningDay);
    const criticalMoraleStaff = staff.filter((e) => typeof e.morale === 'number' && e.morale < 20);
    const payReqStaff = staff.filter((e) => !!e.pendingPayRequest);
    const lowMoraleStaff = staff.filter((e) => typeof e.morale === 'number' && e.morale < 30);
    const staffAttentionSet = new Set([...resigningStaff, ...criticalMoraleStaff, ...payReqStaff, ...lowMoraleStaff]);
    if (staffAttentionSet.size > 0) {
      const hasCritical = resigningStaff.length > 0 || criticalMoraleStaff.length > 0;
      const lead = resigningStaff[0] || criticalMoraleStaff[0] || payReqStaff[0] || lowMoraleStaff[0];
      const staffName = lead && lead.name ? lead.name : 'a staff member';
      let detail = `${staffName} needs attention`;
      if (resigningStaff.length > 0) {
        detail = `${staffName} has a resignation warning (${Math.round(lead.morale ?? 0)}% morale)`;
      } else if (criticalMoraleStaff.length > 0) {
        detail = `${staffName} has critical morale (${Math.round(lead.morale ?? 0)}%)`;
      } else if (payReqStaff.length > 0) {
        detail = `${staffName} submitted a pay request`;
      } else {
        detail = `${staffName} has low morale (${Math.round(lead.morale ?? 0)}%)`;
      }
      const moreStaff = staffAttentionSet.size > 1 ? ` (+${staffAttentionSet.size - 1} more crew)` : '';
      issues.push({
        id: 'staff_alerts',
        severity: hasCritical ? 'critical' : 'warn',
        priority: hasCritical ? 92 : 88,
        badge: 'Staff',
        text: `Team pulse check: ${detail}${moreStaff}. Open Staff Roster to review morale and wages.`,
        modal: 'staffRoster',
        actionLabel: 'Staff'
      });
    }

    // 4. Unstaffed Paid Rides & Concessions (authoritative catalog flags + actual attendant assignment)
    const attendantRequiredStructs = structures.filter((s) => {
      const def = catalog && catalog.STRUCTURES && catalog.STRUCTURES[s.type];
      return !!(def && (def.requiresAttendant || def.isConcession || def.isPaidRide));
    });
    const unstaffedStructs = attendantRequiredStructs.filter((s) => !s.assignedAttendantId);
    if (unstaffedStructs.length > 0) {
      const firstDef = catalog && catalog.STRUCTURES && catalog.STRUCTURES[unstaffedStructs[0].type];
      const firstName = firstDef ? firstDef.short : 'ride or stand';
      const attendantCount = staff.filter((e) => e.role === 'ATTENDANT').length;
      const countText = unstaffedStructs.length === 1
        ? `${firstName} needs a Park Attendant`
        : `${unstaffedStructs.length} rides/stands (${firstName} & more) need Park Attendants`;
      const crewHint = attendantCount === 0
        ? 'Recruit a Park Attendant so it can open and serve guests.'
        : `You have ${attendantCount} Attendant${attendantCount === 1 ? '' : 's'} for ${attendantRequiredStructs.length} staffed attractions—hire more in Staff Roster.`;
      issues.push({
        id: 'unstaffed_attractions',
        severity: 'critical',
        priority: 85,
        badge: 'Staffing',
        text: `${countText}. ${crewHint}`,
        modal: 'staffRoster',
        actionLabel: 'Hire / Staff'
      });
    }

    // 5. Blocked / Unreachable Structures
    if (blockedCount > 0) {
      issues.push({
        id: 'blocked_structures',
        severity: 'warn',
        priority: 80,
        badge: 'Paths',
        text: `Sniff test: ${blockedCount} structure${blockedCount === 1 ? ' is' : 's are'} unreachable! Connect a clear Path from the Entrance Gate (or move the object) so pups can reach it.`,
        modal: 'inventory',
        actionLabel: 'Items'
      });
    }

    // 6. Unscooped Waste / Litter (actual park.litter array)
    if (litterCount >= 4) {
      const hasCleanupCrew = staff.some((e) => e.role === 'SCOOPER' || e.role === 'CLEANER');
      const cleanupAdvice = hasCleanupCrew
        ? 'Your cleanup crew is stretched thin—consider adding another Poop Scooper or Waste Station.'
        : 'Recruit a Poop Scooper or Park Ranger to keep cleanliness and Barks Rating high.';
      issues.push({
        id: 'litter_messes',
        severity: litterCount >= 8 ? 'critical' : 'warn',
        priority: litterCount >= 8 ? 82 : 74,
        badge: 'Cleanliness',
        text: `Whew—${litterCount} messes spotted on the grounds! ${cleanupAdvice}`,
        modal: 'staffRoster',
        actionLabel: 'Staff'
      });
    }

    // 7. Overpriced Admission Gate
    if (admEval && admEval.isOverpriced) {
      const curFee = Number(park.admissionFee) || 0;
      const fairFee = Number(admEval.fairPrice ?? admEval.fairFee) || 0;
      issues.push({
        id: 'overpriced_admission',
        severity: 'warn',
        priority: 70,
        badge: 'Pricing',
        text: `Gate admission ($${curFee}) is overpriced (fair ~ $${fairFee}) and may turn away visitors. Open Prices to rebalance.`,
        modal: 'prices',
        actionLabel: 'Prices'
      });
    }

    // 8. Pending Monthly Consolidated Report
    if (hasPendingMonthly) {
      issues.push({
        id: 'pending_monthly',
        severity: 'info',
        priority: 55,
        badge: 'Report',
        text: `Month ${Number(park.pendingMonthlySummary.monthNumber) || 1} consolidated park report is ready to review.`,
        modal: 'monthlySummary',
        actionLabel: 'View Report'
      });
    }

    // 7b. Queue Abandonment & Early Exits
    const todayQueueAbandonments = Math.max(0, Math.round(Number(park.todayQueueAbandonments) || 0));
    const todayEarlyExits = Math.max(0, Math.round(Number(park.todayEarlyExits) || 0));
    if (todayQueueAbandonments >= 2 || todayEarlyExits >= 1) {
      const exitSuffix = todayEarlyExits > 0
        ? ` (${todayEarlyExits} left the park early)`
        : '';
      issues.push({
        id: 'queue_abandonment',
        severity: todayEarlyExits > 0 ? 'critical' : 'warn',
        priority: todayEarlyExits > 0 ? 79 : 76,
        badge: 'Queues',
        text: `${todayQueueAbandonments} guest${todayQueueAbandonments === 1 ? '' : 's'} left long queues today${exitSuffix}. Upgrade Waiting Areas or add attractions to keep lines moving.`,
        modal: 'visitors',
        actionLabel: 'Guests'
      });
    }

    // 7c. Long Live Queues
    const queuingVisitors = visitors.filter((v) => v && v.activity === 'QUEUING');
    let maxQueueWaitSec = 0;
    let worstQueueStructId = null;
    for (const v of queuingVisitors) {
      const w = Math.max(0, Number(v.queueWaitSec) || 0);
      if (w > maxQueueWaitSec) {
        maxQueueWaitSec = w;
        worstQueueStructId = v.queueStructureId || null;
      }
    }
    if (maxQueueWaitSec >= 20) {
      const worstStruct = worstQueueStructId ? structures.find((s) => s.id === worstQueueStructId) : null;
      const worstDef = worstStruct && catalog && catalog.STRUCTURES && catalog.STRUCTURES[worstStruct.type];
      const rideLabel = worstDef ? worstDef.short : 'an attraction';
      issues.push({
        id: 'long_queues',
        severity: 'warn',
        priority: 73,
        badge: 'Queues',
        text: `Long wait at ${rideLabel} (${Math.round(maxQueueWaitSec)}s max wait). Upgrade its Waiting Area for higher comfort and patience, or add another ride nearby.`,
        modal: 'visitors',
        actionLabel: 'Guests'
      });
    }

    // 7d. Weather Shelter Advisory (Rainy or Heatwave with Basic Tier 1 waiting areas)
    const curWeather = typeof park.weather === 'string' ? park.weather.trim().toUpperCase() : 'SUNNY';
    const unshelteredWaStructs = structures.filter((s) => {
      const def = catalog && catalog.STRUCTURES && catalog.STRUCTURES[s.type];
      return !!(def && def.waitingArea && (Number(s.waitingTier) || 1) < 2);
    });
    if ((curWeather === 'RAINY' || curWeather === 'HEATWAVE') && unshelteredWaStructs.length > 0) {
      const weatherNote = curWeather === 'RAINY'
        ? `Rainy weather lowers Basic queue comfort (−18). Upgrade ${unshelteredWaStructs.length} Basic waiting area${unshelteredWaStructs.length === 1 ? '' : 's'} to Shaded Viewing Deck (−6) or Deluxe Comfort Lounge (full rain shelter).`
        : `Heatwave lowers Basic queue comfort (−20) and increases outdoor queue thirst (+35%). Upgrade ${unshelteredWaStructs.length} Basic waiting area${unshelteredWaStructs.length === 1 ? '' : 's'} to Shaded Viewing Deck (−8) or Deluxe Comfort Lounge (−2), or place Water Bowls (+8 mitigation).`;
      issues.push({
        id: 'weather_shelter',
        severity: 'warn',
        priority: 64,
        badge: 'Weather',
        text: weatherNote,
        modal: 'inventory',
        actionLabel: 'Items'
      });
    }

    // 9. Hydration / Splash Attractions (real catalog IDs: WATER_BOWL, SPLASH_PAD, SPLASH_FLUME)
    const hasWater = structures.some((s) => s.type === 'WATER_BOWL' || s.type === 'SPLASH_PAD' || s.type === 'SPLASH_FLUME');
    if (!hasWater) {
      issues.push({
        id: 'missing_water',
        severity: 'tip',
        priority: 40,
        badge: 'Hydration',
        text: "Pups get thirsty fast! Place a Water Bowl or Splash Pad so dogs stay hydrated and stick around longer.",
        modal: null,
        actionLabel: null
      });
    }

    // 10. Off-Leash Dog Paddock
    if (paddocksCount === 0) {
      issues.push({
        id: 'missing_paddock',
        severity: 'tip',
        priority: 30,
        badge: 'Play',
        text: "Want happy off-leash zoomies? Enclose at least a 2×3 yard with Fences and place 1 Fence Gate to open a Dog Paddock!",
        modal: null,
        actionLabel: null
      });
    }

    issues.sort((a, b) => b.priority - a.priority);

    const urgentCount = issues.filter((it) => it.severity === 'critical' || it.severity === 'warn').length;
    let summaryText = '';
    let mood = 'welcome';

    if (issues.length > 0) {
      const top = issues[0];
      const extraCount = issues.length - 1;
      summaryText = extraCount > 0
        ? `${top.text} (+${extraCount} more ${extraCount === 1 ? 'item' : 'items'} below)`
        : top.text;
      mood = top.severity === 'critical' ? 'encourage' : (top.severity === 'warn' ? 'hint' : 'welcome');
    } else {
      summaryText = `Tail-wagging shape! Your park is humming at ${rating} Barks with ${structures.length} structure${structures.length === 1 ? '' : 's'} and ${staff.length} crew. Try dragging objects in Move mode or expanding Land next!`;
      mood = 'celebrate';
    }

    return {
      summaryText,
      mood,
      issues,
      urgentCount,
      metrics: {
        rating,
        cash,
        guests: visitors.length,
        guestCap: crowdCap && typeof crowdCap.effectiveCap === 'number' ? crowdCap.effectiveCap : null,
        structures: structures.length,
        staff: staff.length,
        litter: litterCount,
        monthlyCount,
        hasPendingMonthly,
        maxQueueWaitSec: Math.round(maxQueueWaitSec),
        todayQueueAbandonments,
        todayEarlyExits,
        weather: curWeather
      }
    };
  }

  function buildLiveParkPulseTip(park, catalog, opts) {
    return analyzeParkPulse(park, catalog, opts).summaryText;
  }

  // ---------- CONTROLLER ----------
  function createController() {
    const ASSISTANT_REFRESH_INTERVAL_SEC = 0.75;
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
    let assistantRefreshAccum = 0;
    let postTutorialSampleAccum = 0;
    let lastAlertSig = '';
    let assistantRefreshCount = 0;
    let contextSampleCount = 0;
    let actionHandlers = {
      openModal: null,
      openMonthlyArchive: null,
      closeInspector: null,
      closeCompass: null,
      getFreshContext: null
    };

    function setActionHandlers(handlers) {
      if (!handlers || typeof handlers !== 'object') return;
      actionHandlers = {
        ...actionHandlers,
        ...handlers
      };
    }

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

    function computeAssistantSignature(pulse) {
      if (!pulse) return '';
      const ids = pulse.issues.map((it) => `${it.id}:${it.text}`).join('|');
      const m = pulse.metrics || {};
      return `${pulse.urgentCount}|${m.rating}|${m.cash}|${m.guests}|${m.litter}|${m.monthlyCount}|${m.hasPendingMonthly ? 1 : 0}|${m.todayQueueAbandonments || 0}|${m.todayEarlyExits || 0}|${m.weather || ''}|${ids}`;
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

    function handleQuickAction(modalKind, subTab) {
      closeAssistant();
      if (modalKind === 'monthlyArchive' && typeof actionHandlers.openMonthlyArchive === 'function') {
        actionHandlers.openMonthlyArchive();
        return;
      }
      if (modalKind && typeof actionHandlers.openModal === 'function') {
        actionHandlers.openModal(modalKind, subTab);
      }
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

    function renderAssistantReport(reportEl, topic, pulse) {
      if (!reportEl) return;
      if (topic.id === 'pulse' && pulse) {
        const m = pulse.metrics || {};
        const guestText = m.guestCap ? `${m.guests}/${m.guestCap}` : String(m.guests || 0);
        const cashText = typeof m.cash === 'number' ? formatCompactSignedCash(m.cash) : '$0';
        const alertCls = pulse.urgentCount > 0 ? 'coral' : 'green';
        const visibleIssues = pulse.issues.slice(0, 4);
        const hiddenIssueCount = Math.max(0, pulse.issues.length - visibleIssues.length);

        const issuesHtml = visibleIssues.length > 0
          ? `<div class="bd-issue-list">${visibleIssues.map((it) => `
              <div class="bd-issue-row sev-${escapeHtml(it.severity)}">
                <div class="bd-issue-copy">
                  <span class="bd-sev-pill sev-${escapeHtml(it.severity)}">${escapeHtml(it.badge)}</span>
                  <span class="bd-issue-text">${escapeHtml(it.text)}</span>
                </div>
                ${it.modal ? `<button type="button" class="bd-quick-btn compact" data-bd-open-modal="${escapeHtml(it.modal)}">${escapeHtml(it.actionLabel || 'Open')}</button>` : ''}
              </div>`).join('')}
              ${hiddenIssueCount > 0 ? `<div class="bd-issue-more">+${hiddenIssueCount} more park item${hiddenIssueCount === 1 ? '' : 's'}</div>` : ''}
            </div>`
          : '';

        const quickLinks = [
          { modal: 'ledger', label: 'Ledger' },
          { modal: 'analytics', label: 'Stats' },
          { modal: 'monthlyArchive', label: m.monthlyCount > 0 ? `Monthly (${m.monthlyCount})` : 'Monthly' },
          { modal: 'social', label: 'Feed' },
          { modal: 'staffRoster', label: 'Staff' },
          { modal: 'prices', label: 'Prices' }
        ];

        reportEl.innerHTML = `
          <div class="bd-kpi-strip" aria-label="Live park snapshot">
            <span class="bd-kpi-pill"><strong>${escapeHtml(m.rating)} B</strong></span>
            <span class="bd-kpi-pill ${typeof m.cash === 'number' && m.cash < 0 ? 'coral' : ''}"><strong>${escapeHtml(cashText)}</strong></span>
            <span class="bd-kpi-pill"><strong>${escapeHtml(guestText)}</strong> guests</span>
            <span class="bd-kpi-pill ${alertCls}"><strong>${pulse.urgentCount}</strong> alert${pulse.urgentCount === 1 ? '' : 's'}</span>
          </div>
          ${issuesHtml}
          <div class="bd-quick-row" role="group" aria-label="Open park reports">
            ${quickLinks.map((ql) => `<button type="button" class="bd-quick-btn" data-bd-open-modal="${escapeHtml(ql.modal)}">${escapeHtml(ql.label)}</button>`).join('')}
          </div>`;
        reportEl.classList.remove('hidden');
      } else if (Array.isArray(topic.quickLinks) && topic.quickLinks.length > 0) {
        reportEl.innerHTML = `
          <div class="bd-quick-row" role="group" aria-label="Related park screens">
            ${topic.quickLinks.map((ql) => `<button type="button" class="bd-quick-btn" data-bd-open-modal="${escapeHtml(ql.modal)}">${escapeHtml(ql.label)}</button>`).join('')}
          </div>`;
        reportEl.classList.remove('hidden');
      } else {
        reportEl.innerHTML = '';
        reportEl.classList.add('hidden');
      }

      if (typeof reportEl.querySelectorAll === 'function') {
        reportEl.querySelectorAll('[data-bd-open-modal]').forEach((btn) => {
          btn.onclick = (e) => {
            if (e && e.stopPropagation) e.stopPropagation();
            const targetModal = btn.dataset && btn.dataset.bdOpenModal;
            if (targetModal) handleQuickAction(targetModal);
          };
        });
      }
    }

    function syncAssistantPresentation(ctx) {
      if (ctx) lastContext = ctx;
      const cur = ctx || lastContext;
      const fabBtn = document.getElementById('barkedore-assistant-fab');
      const fabBadge = document.getElementById('barkedore-fab-badge');
      const panel = document.getElementById('barkedore-assistant-panel');
      const topicsRow = document.getElementById('barkedore-assistant-topics');
      const tipEl = document.getElementById('barkedore-assistant-tip');
      const reportEl = document.getElementById('barkedore-assistant-report');
      const avatarEl = document.getElementById('barkedore-assistant-avatar');

      const showAssistantFab = !!(
        cur &&
        !cur.isTutorialActive &&
        !cur.state.isPhotoMode &&
        !cur.state.isPortraitBlocked
      );

      if (!showAssistantFab && assistantOpen) {
        assistantOpen = false;
      }

      const pulse = showAssistantFab
        ? analyzeParkPulse(cur.park, cur.catalog, {
            state: cur.state,
            admissionEval: cur.admissionEval,
            crowdCap: cur.crowdCap
          })
        : null;

      if (pulse) {
        lastAlertSig = computeAssistantSignature(pulse);
      }

      if (fabBtn) {
        const urgentCount = pulse ? pulse.urgentCount : 0;
        fabBtn.classList.toggle('hidden', !showAssistantFab);
        fabBtn.classList.toggle('is-open', assistantOpen);
        fabBtn.classList.toggle('is-waving', graduationWaveRemaining > 0);
        fabBtn.classList.toggle('has-alerts', urgentCount > 0);
        fabBtn.classList.toggle('dock-raised', !!(cur && cur.state && cur.state.dockExpanded));
        if (fabBtn.setAttribute) {
          fabBtn.setAttribute('aria-expanded', assistantOpen ? 'true' : 'false');
          const baseLabel = 'Ask Barkedore for Park Tips and Live Report';
          fabBtn.setAttribute('aria-label', urgentCount > 0 ? `${baseLabel} (${urgentCount} park alert${urgentCount === 1 ? '' : 's'})` : baseLabel);
        }
      }

      if (fabBadge) {
        const urgentCount = pulse ? pulse.urgentCount : 0;
        fabBadge.textContent = urgentCount > 9 ? '9+' : String(urgentCount);
        fabBadge.classList.toggle('hidden', !(showAssistantFab && urgentCount > 0));
      }

      if (panel) {
        panel.classList.toggle('hidden', !(showAssistantFab && assistantOpen));
        panel.classList.toggle('dock-raised', !!(cur && cur.state && cur.state.dockExpanded));
      }

      if (showAssistantFab && assistantOpen) {
        const topic = ASSISTANT_TOPICS.find((t) => t.id === activeTopicId) || ASSISTANT_TOPICS[0];
        if (topicsRow) {
          topicsRow.innerHTML = ASSISTANT_TOPICS.map((t) => {
            const isActive = t.id === topic.id;
            return `<button type="button" class="bd-topic-chip ${isActive ? 'active' : ''}" role="tab" aria-selected="${isActive ? 'true' : 'false'}" aria-controls="barkedore-assistant-tip" data-bd-topic="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`;
          }).join('');
          topicsRow.querySelectorAll('[data-bd-topic]').forEach((btn) => {
            btn.onclick = () => {
              activeTopicId = btn.dataset.bdTopic || 'pulse';
              syncAssistantPresentation(lastContext);
            };
          });
        }
        if (tipEl) {
          tipEl.textContent = topic.id === 'pulse' && pulse
            ? pulse.summaryText
            : topic.getTip({
                park: cur.park,
                state: cur.state,
                catalog: cur.catalog,
                extras: { admissionEval: cur.admissionEval, crowdCap: cur.crowdCap }
              });
        }
        renderAssistantReport(reportEl, topic, pulse);
        applyMoodClass(avatarEl, (topic.id === 'pulse' && pulse) ? pulse.mood : (topic.mood || 'welcome'));
        assistantRefreshCount++;
      }
    }

    function shouldSampleContext(dt, isTutorial) {
      if (isTutorial) {
        contextSampleCount++;
        return true;
      }
      if (!(dt > 0)) return false;
      postTutorialSampleAccum += dt;
      if (flashMoodRemaining > 0) flashMoodRemaining = Math.max(0, flashMoodRemaining - dt);
      if (reactionRemaining > 0) reactionRemaining = Math.max(0, reactionRemaining - dt);
      if (graduationWaveRemaining > 0) {
        graduationWaveRemaining = Math.max(0, graduationWaveRemaining - dt);
        if (graduationWaveRemaining === 0) {
          postTutorialSampleAccum = 0;
          contextSampleCount++;
          return true;
        }
      }
      if (postTutorialSampleAccum >= ASSISTANT_REFRESH_INTERVAL_SEC) {
        postTutorialSampleAccum = 0;
        contextSampleCount++;
        return true;
      }
      return false;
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

      // Post-tutorial throttled live refresh when panel is open OR alert state changes
      if (!cur.isTutorialActive && !cur.state.isPhotoMode) {
        assistantRefreshAccum += dt;
        if (assistantRefreshAccum >= ASSISTANT_REFRESH_INTERVAL_SEC || needsSync) {
          assistantRefreshAccum = 0;
          const pulse = analyzeParkPulse(cur.park, cur.catalog, {
            state: cur.state,
            admissionEval: cur.admissionEval,
            crowdCap: cur.crowdCap
          });
          const nextSig = computeAssistantSignature(pulse);
          if (needsSync || nextSig !== lastAlertSig) {
            syncAssistantPresentation(cur);
            return;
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
      if (typeof actionHandlers.getFreshContext === 'function') {
        const fresh = actionHandlers.getFreshContext();
        if (fresh) lastContext = fresh;
      }
      if (!lastContext || lastContext.isTutorialActive || lastContext.state.isPortraitBlocked) return false;
      if (typeof actionHandlers.closeInspector === 'function') {
        actionHandlers.closeInspector();
      }
      if (typeof actionHandlers.closeCompass === 'function') {
        actionHandlers.closeCompass();
      }
      if (topicId && ASSISTANT_TOPICS.some((t) => t.id === topicId)) {
        activeTopicId = topicId;
      } else {
        activeTopicId = 'pulse';
      }
      assistantOpen = true;
      graduationWaveRemaining = 0;
      assistantRefreshAccum = 0;
      syncAssistantPresentation(lastContext);
      return true;
    }

    function closeAssistant(opts = {}) {
      if (!assistantOpen) return false;
      assistantOpen = false;
      if (lastContext) syncAssistantPresentation(lastContext);
      if (opts && opts.restoreFocus) {
        const fabBtn = document.getElementById('barkedore-assistant-fab');
        if (fabBtn && typeof fabBtn.focus === 'function' && !fabBtn.classList.contains('hidden')) {
          fabBtn.focus();
        }
      }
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
          closeAssistant({ restoreFocus: true });
        };
      }

      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('keydown', (e) => {
          if (!e) return;
          if ((e.key === 'Escape' || e.key === 'Esc') && assistantOpen) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            closeAssistant({ restoreFocus: true });
          }
        });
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
        stuckHintDelaySec: STUCK_HINT_DELAY_SEC,
        assistantRefreshIntervalSec: ASSISTANT_REFRESH_INTERVAL_SEC,
        assistantRefreshCount,
        contextSampleCount,
        lastAlertSig
      };
    }

    return {
      MASCOT_NAME,
      WELCOME_INTRO_LINE,
      STUCK_HINT_DELAY_SEC,
      ASSISTANT_REFRESH_INTERVAL_SEC,
      ASSISTANT_TOPICS,
      renderMascotSvg,
      analyzeParkPulse,
      buildLiveParkPulseTip,
      setActionHandlers,
      shouldSampleContext,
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
