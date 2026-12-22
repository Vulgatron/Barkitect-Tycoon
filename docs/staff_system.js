(function () {
  const rootGlobal = typeof window !== 'undefined' ? window : globalThis;
  const B = (rootGlobal.Barkitect = rootGlobal.Barkitect || {});

  // ---------- 1. MORALE THRESHOLDS ----------
  const MORALE_TIERS = [
    { id: 'VERY_HAPPY', min: 80, max: 100, label: 'Very Happy', cls: 'green', short: 'Thriving' },
    { id: 'SATISFIED', min: 60, max: 79, label: 'Satisfied', cls: 'sky', short: 'Steady' },
    { id: 'UNHAPPY', min: 40, max: 59, label: 'Unhappy', cls: 'gold', short: 'Strained' },
    { id: 'VERY_UNHAPPY', min: 20, max: 39, label: 'Very Unhappy', cls: 'coral', short: 'At Risk' },
    { id: 'CRITICAL', min: 0, max: 19, label: 'Critical Morale', cls: 'coral', short: 'Quit Risk!' }
  ];

  function getMoraleState(morale) {
    const m = Math.max(0, Math.min(100, Math.round(typeof morale === 'number' && Number.isFinite(morale) ? morale : 78)));
    for (const t of MORALE_TIERS) {
      if (m >= t.min && m <= t.max) return { ...t, morale: m };
    }
    return { ...MORALE_TIERS[1], morale: m };
  }

  // ---------- 2. LIGHTWEIGHT PERSONALITY TRAITS ----------
  const PERSONALITIES = {
    CHEERFUL: {
      id: 'CHEERFUL',
      label: 'Cheerful',
      color: '#4ade80',
      desc: 'Upbeat with guests and resilient during minor slowdowns.',
      negScale: 0.85,
      posScale: 1.15,
      wageSensitivity: 0.9,
      toneTags: ['warm', 'upbeat']
    },
    HARDWORKING: {
      id: 'HARDWORKING',
      label: 'Hardworking',
      color: '#38bdf8',
      desc: 'Handles heavy shifts well, but expects fair pay for effort.',
      negScale: 0.88,
      posScale: 1.05,
      wageSensitivity: 1.1,
      toneTags: ['diligent', 'steady']
    },
    RESERVED: {
      id: 'RESERVED',
      label: 'Reserved',
      color: '#94a3b8',
      desc: 'Quiet and observant; speaks up when issues genuinely pile up.',
      negScale: 0.95,
      posScale: 0.95,
      wageSensitivity: 1.0,
      toneTags: ['calm', 'matter_of_fact']
    },
    AMBITIOUS: {
      id: 'AMBITIOUS',
      label: 'Ambitious',
      color: '#f4b942',
      desc: 'Driven to grow and quicker to negotiate for better pay.',
      negScale: 1.05,
      posScale: 1.1,
      wageSensitivity: 1.3,
      toneTags: ['career', 'direct']
    },
    EASILY_FRUSTRATED: {
      id: 'EASILY_FRUSTRATED',
      label: 'Easily Frustrated',
      color: '#fb7185',
      desc: 'Loses patience faster when underpaid or facing messy conditions.',
      negScale: 1.25,
      posScale: 0.95,
      wageSensitivity: 1.2,
      toneTags: ['blunt', 'impatient']
    },
    OPTIMISTIC: {
      id: 'OPTIMISTIC',
      label: 'Optimistic',
      color: '#a3e635',
      desc: 'Sees the bright side and bounces back quickly when conditions improve.',
      negScale: 0.82,
      posScale: 1.2,
      wageSensitivity: 0.9,
      toneTags: ['hopeful', 'upbeat']
    },
    PRACTICAL: {
      id: 'PRACTICAL',
      label: 'Practical',
      color: '#fbbf24',
      desc: 'Focused on logistics, staffing ratios, and reliable equipment.',
      negScale: 1.0,
      posScale: 1.0,
      wageSensitivity: 1.05,
      toneTags: ['operational', 'matter_of_fact']
    },
    SOCIABLE: {
      id: 'SOCIABLE',
      label: 'Sociable',
      color: '#c084fc',
      desc: 'Energized by busy crowds, happy owners, and playful dogs.',
      negScale: 1.0,
      posScale: 1.15,
      wageSensitivity: 0.95,
      toneTags: ['warm', 'social']
    }
  };

  const PERSONALITY_IDS = Object.keys(PERSONALITIES);

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || 'staff');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function assignPersonality(seedOrId) {
    const idx = seedOrId
      ? hashString(seedOrId) % PERSONALITY_IDS.length
      : Math.floor(Math.random() * PERSONALITY_IDS.length);
    return PERSONALITY_IDS[idx];
  }

  function getPersonality(idOrStaff) {
    const key = typeof idOrStaff === 'string'
      ? idOrStaff
      : (idOrStaff && idOrStaff.personality);
    if (key && PERSONALITIES[key]) return PERSONALITIES[key];
    return PERSONALITIES[assignPersonality(idOrStaff && idOrStaff.id ? idOrStaff.id : 'default')];
  }

  // ---------- 3. CONTEXTUAL ROLE-SPECIFIC DIALOGUE LIBRARY ----------
  // Roles present in Barkitect Tycoon: CLEANER (Park Ranger), SCOOPER (Scoop Crew),
  // ATTENDANT (Ride & Stall Attendant), TRAINER (Dog Trainer).
  // Every role has 12 distinct contextual lines in POSITIVE, NEGATIVE, NEUTRAL, URGENT, and CAREER.

  function mkLines(role, category, defs) {
    return defs.map((d, idx) => ({
      id: `${role.toLowerCase()}_${category.toLowerCase()}_${idx + 1}`,
      role,
      category,
      text: typeof d === 'string' ? d : d.text,
      tags: typeof d === 'string' ? [] : (d.tags || []),
      sub: typeof d === 'string' ? null : (d.sub || null)
    }));
  }

  const DIALOGUE_LIBRARY = {
    CLEANER: {
      POSITIVE: mkLines('CLEANER', 'POSITIVE', [
        { text: 'Every attraction passed morning inspection — nothing beats a well-maintained park!', tags: ['operational', 'upbeat'] },
        { text: 'All fences, benches, and rides are in great shape today. Proud of what we built at {park}.', tags: ['warm', 'steady'] },
        { text: 'Guests thanked me twice on patrol for how clean and safe the grounds feel.', tags: ['warm', 'social'] },
        { text: 'At ${wage}/day I feel genuinely respected for keeping the equipment humming.', tags: ['career', 'warm'], sub: 'good_pay' },
        { text: 'Smooth shift so far — zero emergency breakdowns and plenty of happy pups.', tags: ['operational', 'calm'] },
        { text: 'Our maintenance schedule is dialed in; I actually have time to polish the woodwork!', tags: ['diligent', 'operational'] },
        { text: 'Seeing a park rated {rating} Barks stay spotless makes every lap around the yard worth it.', tags: ['hopeful', 'upbeat'] },
        { text: 'Tools are stocked, paths are clear, and the crew is working like clockwork.', tags: ['steady', 'matter_of_fact'] },
        { text: 'Management has been backing the Ranger crew properly — morale is high out here.', tags: ['warm', 'career'] },
        { text: 'Even during busy afternoons, the workload feels completely manageable today.', tags: ['diligent', 'calm'] },
        { text: 'Tightened every gate latch on my round — not a single squeaky hinge left.', tags: ['operational', 'diligent'] },
        { text: 'Love patrolling {park} when the lawns look crisp and the rides run quietly.', tags: ['upbeat', 'warm'] }
      ]),
      NEGATIVE: mkLines('CLEANER', 'NEGATIVE', [
        { text: 'My ${wage}/day pay is falling behind the ${fair}/day Ranger market rate.', tags: ['career', 'direct'], sub: 'underpaid' },
        { text: 'Running back and forth fixing wear-and-tear solo is wearing me down fast.', tags: ['blunt', 'diligent'], sub: 'workload' },
        { text: 'With {broken} worn attractions waiting on wrenches, I cannot keep up alone.', tags: ['operational', 'blunt'], sub: 'repairs' },
        { text: 'The paths are littered ({litter} messes) and I am stretched thin between cleaning and repairs.', tags: ['operational', 'impatient'], sub: 'litter' },
        { text: 'Guests keep pointing out scuffed equipment — we need more maintenance backup.', tags: ['social', 'blunt'], sub: 'repairs' },
        { text: 'Pulling long shifts at ${wage}/day while fixing half the park is rough on morale.', tags: ['career', 'impatient'], sub: 'underpaid' },
        { text: 'We are understaffed for the size of {park}; every time I fix one thing, another wears down.', tags: ['operational', 'matter_of_fact'], sub: 'staffing' },
        { text: 'Unkempt lawns are dragging down the whole vibe — another Ranger or Scooper would help.', tags: ['matter_of_fact', 'operational'], sub: 'litter' },
        { text: 'My knees are aching from sprinting across the park to patch rides all day.', tags: ['blunt', 'diligent'], sub: 'workload' },
        { text: 'Working through {weather} weather with low pay makes these repair shifts tough.', tags: ['impatient', 'career'], sub: 'weather' },
        { text: 'Visitors looked frustrated near the damaged rides — I hate seeing our reputation slip.', tags: ['diligent', 'warm'], sub: 'guests' },
        { text: 'Honestly, keeping everything running takes real skill and ${wage}/day does not match it.', tags: ['direct', 'career'], sub: 'underpaid' }
      ]),
      NEUTRAL: mkLines('CLEANER', 'NEUTRAL', [
        { text: 'Completed my perimeter fence check — posts and gate latches are holding steady.', tags: ['operational', 'calm'] },
        { text: 'Keeping an eye on ride bearings today; heavy dog traffic speeds up wear.', tags: ['operational', 'matter_of_fact'] },
        { text: 'Weather is {weather} today, so I adjusted my patrol loop around the water zones.', tags: ['calm', 'operational'], sub: 'weather' },
        { text: 'Around {guests} guests are out on the lawn right now — steady afternoon pace.', tags: ['matter_of_fact', 'social'] },
        { text: 'Restocked bolts and lubricating oil in the Ranger shed between rounds.', tags: ['diligent', 'operational'] },
        { text: 'Pavement near the entrance gets the most foot traffic; sweeping it twice a shift.', tags: ['matter_of_fact', 'diligent'] },
        { text: 'Noticed a few dogs digging near the fence corners — tamped the turf back down.', tags: ['calm', 'warm'] },
        { text: 'Standard maintenance round finished; logging tool usage for tomorrow.', tags: ['matter_of_fact', 'calm'] },
        { text: 'If we expand into another parcel soon, a second Ranger will keep response times snappy.', tags: ['operational', 'direct'] },
        { text: 'Checking water bowl drains and bench bolts before the evening rush.', tags: ['diligent', 'operational'] },
        { text: 'Busy weekend energy out on the trails today — keeping my wrench belt handy.', tags: ['upbeat', 'operational'] },
        { text: 'Quiet stretch by the north paddock; good time for preventive maintenance.', tags: ['calm', 'operational'] }
      ]),
      URGENT: mkLines('CLEANER', 'URGENT', [
        { text: 'Urgent: {broken} attractions are down or failing! Guests are walking away from closed rides.', tags: ['operational', 'blunt'], sub: 'repairs' },
        { text: 'Emergency maintenance backlog — multiple rides need immediate repair attention!', tags: ['operational', 'direct'], sub: 'repairs' },
        { text: 'Park hygiene is slipping fast ({litter} messes on the lawn). Need cleanup backup immediately!', tags: ['blunt', 'operational'], sub: 'litter' },
        { text: 'Too many simultaneous breakdowns for one Ranger — please hire backup or trigger emergency repair!', tags: ['direct', 'impatient'], sub: 'repairs' },
        { text: 'Safety alert: ride wear is critical and visitors are starting to complain loudly.', tags: ['operational', 'blunt'], sub: 'repairs' },
        { text: 'Stalls and rides are sitting unstaffed while equipment wears down — operations need help now.', tags: ['operational', 'direct'], sub: 'staffing' },
        { text: 'Heat and heavy traffic are hammering our attractions during {weather} conditions!', tags: ['operational', 'impatient'], sub: 'weather' },
        { text: 'Guest satisfaction is tanking from broken equipment — we need wrenches on deck fast.', tags: ['blunt', 'social'], sub: 'guests' },
        { text: 'Litter and breakdown alerts are piling up across every path — I cannot cover both alone!', tags: ['impatient', 'operational'], sub: 'workload' },
        { text: 'Urgent staffing warning: {park} has outgrown a single-person maintenance crew.', tags: ['direct', 'operational'], sub: 'staffing' },
        { text: 'Multiple ride mechanisms jammed within the hour — immediate support requested!', tags: ['operational', 'blunt'], sub: 'repairs' },
        { text: 'Visitors are leaving bad reviews about park upkeep — we have to turn conditions around today.', tags: ['direct', 'warm'], sub: 'guests' }
      ]),
      CAREER: mkLines('CLEANER', 'CAREER', [
        { text: 'I keep {park} running every day — I need a raise above ${wage}/day to match the workload.', tags: ['direct', 'career'], sub: 'pay_request' },
        { text: 'Between repairs and patrols, my current ${wage}/day wage is not sustainable. Can we discuss a raise?', tags: ['operational', 'career'], sub: 'pay_request' },
        { text: 'Thanks for approving the raise to ${wage}/day! Makes me proud to keep every ride spotless.', tags: ['warm', 'upbeat'], sub: 'raise_accepted' },
        { text: 'Really appreciate the bump to ${wage}/day — you can count on faster repairs from me.', tags: ['diligent', 'career'], sub: 'raise_accepted' },
        { text: 'Declining that raise hurts when I am patching equipment nonstop, but I will finish my shifts for now.', tags: ['blunt', 'impatient'], sub: 'raise_declined' },
        { text: 'I hear you on the budget, though working below market rate is really wearing on me.', tags: ['calm', 'career'], sub: 'raise_declined' },
        { text: 'Honestly, if pay and conditions do not improve soon, I am going to start looking elsewhere.', tags: ['blunt', 'direct'], sub: 'resignation_warning' },
        { text: 'Final warning: my morale is at rock bottom. I may have to resign from {park} if nothing changes.', tags: ['impatient', 'career'], sub: 'resignation_warning' },
        { text: 'Things have genuinely turned around — glad I stuck with the Ranger team!', tags: ['hopeful', 'warm'], sub: 'morale_improved' },
        { text: 'Much better balance around the park lately. My spirits are right back up.', tags: ['upbeat', 'calm'], sub: 'morale_improved' },
        { text: 'I have put in {days} days keeping this park safe and running — fair compensation matters.', tags: ['diligent', 'career'], sub: 'dissatisfaction' },
        { text: 'I am turning in my Ranger badge. Wishing the pups the best, but I had to move on.', tags: ['matter_of_fact', 'blunt'], sub: 'resigned' }
      ])
    },

    SCOOPER: {
      POSITIVE: mkLines('SCOOPER', 'POSITIVE', [
        { text: 'Every lawn and walkway is gleaming — not a single stray mess in sight!', tags: ['upbeat', 'diligent'] },
        { text: 'Dog owners keep complimenting how fresh and clean {park} smells today.', tags: ['warm', 'social'] },
        { text: 'With plenty of Waste Stations nearby, my scoop route flows like a breeze!', tags: ['operational', 'upbeat'] },
        { text: 'Getting paid ${wage}/day for keeping the grass spotless feels great — thank you!', tags: ['warm', 'career'], sub: 'good_pay' },
        { text: 'Zero complaints, clean boots, and wagging tails everywhere I walk.', tags: ['upbeat', 'hopeful'] },
        { text: 'A {rating} Barks park starts with clean grass, and our Scoop Crew is nailing it.', tags: ['diligent', 'warm'] },
        { text: 'Love when owners actually use the bag posts — makes my rounds twice as smooth.', tags: ['social', 'upbeat'] },
        { text: 'Workload feels super fair today; I can keep ahead of even the busiest puppy rushes.', tags: ['steady', 'calm'] },
        { text: 'Proud to keep {park} fresh enough for picnics and belly rubs.', tags: ['warm', 'hopeful'] },
        { text: 'Best management I have worked for — fair wages and smart bin placement!', tags: ['career', 'warm'] },
        { text: 'Just wrapped a full lap in record time; the whole meadow looks crisp.', tags: ['diligent', 'upbeat'] },
        { text: 'Happy dogs, clean turf, and zero odor alerts — textbook shift!', tags: ['operational', 'upbeat'] }
      ]),
      NEGATIVE: mkLines('SCOOPER', 'NEGATIVE', [
        { text: 'Doing the toughest job in {park} for ${wage}/day when market rate is ${fair}/day stings.', tags: ['career', 'blunt'], sub: 'underpaid' },
        { text: 'There are {litter} messes scattered across the park — I am sprinting nonstop!', tags: ['impatient', 'operational'], sub: 'litter' },
        { text: 'Owners keep ignoring the grass without enough Waste Stations nearby.', tags: ['blunt', 'operational'], sub: 'litter' },
        { text: 'My scoop bucket never gets a break today — we clearly need another Scooper.', tags: ['diligent', 'operational'], sub: 'staffing' },
        { text: 'Guests were wrinkling their noses by the main path, and I am only one person!', tags: ['social', 'impatient'], sub: 'guests' },
        { text: 'Cleaning up in {weather} weather for ${wage}/day is draining my energy fast.', tags: ['impatient', 'career'], sub: 'weather' },
        { text: 'It feels like nobody notices how hard sanitation works until a path gets messy.', tags: ['calm', 'career'], sub: 'underpaid' },
        { text: 'Too many dogs per bin right now — every time I clear one corner, three more pop up.', tags: ['operational', 'blunt'], sub: 'workload' },
        { text: 'My arms are tired from nonstop scooping with zero relief shifts.', tags: ['diligent', 'impatient'], sub: 'workload' },
        { text: 'Underpaid and knee-deep in cleanup duty is a quick recipe for burnout.', tags: ['direct', 'blunt'], sub: 'underpaid' },
        { text: 'Even friendly guests are losing patience with the messy lawns today.', tags: ['social', 'matter_of_fact'], sub: 'guests' },
        { text: 'A fair wage or a second pair of gloves would make a huge difference out here.', tags: ['operational', 'career'], sub: 'staffing' }
      ]),
      NEUTRAL: mkLines('SCOOPER', 'NEUTRAL', [
        { text: 'Refilled fresh compostable bags at the Waste Stations along the main path.', tags: ['diligent', 'operational'] },
        { text: 'Morning rush always brings the busiest scoop window right after breakfast.', tags: ['matter_of_fact', 'calm'] },
        { text: 'Weather is {weather} today — keeping an eye on muddy spots near the gates.', tags: ['operational', 'calm'], sub: 'weather' },
        { text: 'Saw {guests} visitors strolling through; pacing my patrol loop near the paddocks.', tags: ['matter_of_fact', 'social'] },
        { text: 'Small dogs love the shady corners, so I always double-check behind the benches.', tags: ['warm', 'diligent'] },
        { text: 'Standard sanitation sweep complete; bins are emptied and sanitized.', tags: ['operational', 'calm'] },
        { text: 'Placing Waste Stations near paddock gates really cuts down my walking distance.', tags: ['operational', 'matter_of_fact'] },
        { text: 'Quiet lull between play sessions — rinsing my scooper and grabbing water.', tags: ['calm', 'steady'] },
        { text: 'Just handed a spare bag to a forgetful owner before a fine had to happen.', tags: ['warm', 'social'] },
        { text: 'Checking both sides of the play zone before the afternoon wave arrives.', tags: ['diligent', 'calm'] },
        { text: 'Steady day on the turf — nothing I cannot handle with a good pair of boots.', tags: ['steady', 'matter_of_fact'] },
        { text: 'Logged today’s bin levels; the central walkway fills fastest.', tags: ['operational', 'matter_of_fact'] }
      ]),
      URGENT: mkLines('SCOOPER', 'URGENT', [
        { text: 'Hygiene emergency! {litter} messes are piling up faster than I can scoop them!', tags: ['blunt', 'operational'], sub: 'litter' },
        { text: 'Urgent: visitors are stepping around messes on the main walkways — add Waste Stations or Scoopers!', tags: ['direct', 'operational'], sub: 'litter' },
        { text: 'Sanitation alert: {park} is overwhelmed with unscooped waste right now!', tags: ['impatient', 'operational'], sub: 'litter' },
        { text: 'Guests are threatening to leave over the smell — I desperately need cleanup backup!', tags: ['blunt', 'social'], sub: 'guests' },
        { text: 'Zero chance one Scooper can keep up with {guests} guests and {litter} active messes!', tags: ['direct', 'impatient'], sub: 'staffing' },
        { text: 'Paddock hygiene is critical — please hire another Scoop Crew member ASAP!', tags: ['operational', 'direct'], sub: 'staffing' },
        { text: 'During {weather} conditions, left-behind messes are tanking park ratings twice as fast!', tags: ['operational', 'blunt'], sub: 'weather' },
        { text: 'Our cleanliness score is crashing — drop a few more Waste Stations near the rides!', tags: ['operational', 'direct'], sub: 'litter' },
        { text: 'Nonstop cleanup alarms all afternoon — my shift is completely overloaded!', tags: ['impatient', 'diligent'], sub: 'workload' },
        { text: 'BarkFeed complaints about messy grass are about to spike if we do not clear this now!', tags: ['social', 'direct'], sub: 'guests' },
        { text: 'Immediate help needed near the entrance — messes are greeting guests as they walk in!', tags: ['blunt', 'operational'], sub: 'litter' },
        { text: 'Sanitation crew is maxed out; we need reinforcement before hygiene ruins our Barks rating.', tags: ['operational', 'matter_of_fact'], sub: 'staffing' }
      ]),
      CAREER: mkLines('SCOOPER', 'CAREER', [
        { text: 'Keeping {park} clean is essential work — I am asking for a raise above ${wage}/day.', tags: ['direct', 'career'], sub: 'pay_request' },
        { text: 'With the cleanup pace lately, ${wage}/day is not cutting it. Could you bump my daily wage?', tags: ['operational', 'career'], sub: 'pay_request' },
        { text: 'Thank you for raising my pay to ${wage}/day! I will keep every blade of grass sparkling.', tags: ['warm', 'upbeat'], sub: 'raise_accepted' },
        { text: 'Awesome — ${wage}/day feels truly fair! Best Scoop Crew gig in town.', tags: ['upbeat', 'career'], sub: 'raise_accepted' },
        { text: 'I get that money is tight, but turning down my raise while I scoop all day stings.', tags: ['blunt', 'career'], sub: 'raise_declined' },
        { text: 'No raise this time, huh? Hard to stay motivated with this much cleanup on my plate.', tags: ['impatient', 'blunt'], sub: 'raise_declined' },
        { text: 'I need to be honest — my morale is crashing and I am seriously considering quitting.', tags: ['direct', 'blunt'], sub: 'resignation_warning' },
        { text: 'Warning: if wages or sanitation workload do not improve soon, I will have to resign.', tags: ['impatient', 'career'], sub: 'resignation_warning' },
        { text: 'The park feels so much cleaner and fairer lately — really glad I stayed on!', tags: ['hopeful', 'warm'], sub: 'morale_improved' },
        { text: 'Morale is way up! Thanks for listening and taking care of the sanitation team.', tags: ['upbeat', 'warm'], sub: 'morale_improved' },
        { text: 'After {days} days keeping these lawns spotless, I expect a little more support.', tags: ['diligent', 'career'], sub: 'dissatisfaction' },
        { text: 'I am hanging up my scooper and resigning today. Take care of the pups.', tags: ['calm', 'matter_of_fact'], sub: 'resigned' }
      ])
    },

    ATTENDANT: {
      POSITIVE: mkLines('ATTENDANT', 'POSITIVE', [
        { text: 'Guests are lined up smiling and dogs cannot wait for their turn — love working this booth!', tags: ['social', 'upbeat'] },
        { text: 'The register is ringing steadily and owners are raving about our rides and treats!', tags: ['upbeat', 'career'] },
        { text: 'At ${wage}/day I am thrilled to bring top hospitality to every guest at {park}.', tags: ['warm', 'career'], sub: 'good_pay' },
        { text: 'Watching pups bounce onto the rides makes this the happiest shift in town!', tags: ['warm', 'upbeat'] },
        { text: 'Queue flow is super smooth today — zero impatient owners and lots of repeat riders.', tags: ['operational', 'social'] },
        { text: 'Our {rating} Barks buzz is bringing in the friendliest dog owners all day long.', tags: ['social', 'hopeful'] },
        { text: 'Great staffing balance — every ride and stall is humming without feeling frantic.', tags: ['steady', 'operational'] },
        { text: 'Customers complimented our fair prices and speedy service three times this hour!', tags: ['warm', 'social'] },
        { text: 'Love chatting with regulars about their dogs while pouring Puppuccinos.', tags: ['social', 'warm'] },
        { text: 'Smooth equipment, happy guests, and solid pay — could not ask for a better workday.', tags: ['upbeat', 'steady'] },
        { text: 'My station is stocked, spotless, and ready for the afternoon crowd!', tags: ['diligent', 'operational'] },
        { text: 'Management has made {park} a place people genuinely love visiting and working at.', tags: ['warm', 'hopeful'] }
      ]),
      NEGATIVE: mkLines('ATTENDANT', 'NEGATIVE', [
        { text: 'Running a busy counter for ${wage}/day when fair pay is ${fair}/day is really demoralizing.', tags: ['career', 'direct'], sub: 'underpaid' },
        { text: 'The lines are packed with {guests} guests and we do not have enough Attendants covering booths!', tags: ['social', 'impatient'], sub: 'staffing' },
        { text: 'Owners keep venting to me about broken rides — hard to keep smiling when attractions are down.', tags: ['social', 'blunt'], sub: 'repairs' },
        { text: 'Guests are grumbling about messy grounds right in front of my booth ({litter} spots).', tags: ['social', 'blunt'], sub: 'litter' },
        { text: 'Standing on my feet through nonstop rushes at ${wage}/day is exhausting.', tags: ['diligent', 'impatient'], sub: 'workload' },
        { text: 'Tough dealing with grumpy visitors when park conditions are slipping.', tags: ['social', 'calm'], sub: 'guests' },
        { text: 'Working the stall during {weather} weather with low pay makes shifts feel twice as long.', tags: ['impatient', 'career'], sub: 'weather' },
        { text: 'Unstaffed rides nearby mean everyone crowds my station instead!', tags: ['operational', 'impatient'], sub: 'staffing' },
        { text: 'I bring in real revenue at this booth — ${wage}/day is way below what I earn for {park}.', tags: ['career', 'direct'], sub: 'underpaid' },
        { text: 'Half my shift was spent apologizing to owners for maintenance delays.', tags: ['blunt', 'social'], sub: 'repairs' },
        { text: 'Long hours without wage recognition are starting to catch up with me.', tags: ['career', 'calm'], sub: 'workload' },
        { text: 'Guests are walking off unhappy and taking it out at the counter — we need better support.', tags: ['social', 'blunt'], sub: 'guests' }
      ]),
      NEUTRAL: mkLines('ATTENDANT', 'NEUTRAL', [
        { text: 'Wiped down the counter and tested the safety latches before opening the queue.', tags: ['diligent', 'operational'] },
        { text: 'About {guests} guests in the park right now — steady trickle at the booth.', tags: ['matter_of_fact', 'social'] },
        { text: 'Forecast is {weather} today; guests tend to buy more warm drinks when clouds roll in.', tags: ['operational', 'calm'], sub: 'weather' },
        { text: 'Always cute seeing tiny Corgis and giant Bernese Mountain Dogs waiting in the same line.', tags: ['warm', 'social'] },
        { text: 'Counted the till and restocked treat jars for the next rush.', tags: ['diligent', 'matter_of_fact'] },
        { text: 'Ride boarding is pacing nicely; dogs are getting plenty of playtime.', tags: ['calm', 'operational'] },
        { text: 'Checked ticket signage — pricing looks clear from the main walkway.', tags: ['operational', 'matter_of_fact'] },
        { text: 'Quiet five minutes between waves; organizing leashes and cups.', tags: ['calm', 'diligent'] },
        { text: 'Regulars recognize me by name now — always fun catching up on their pups.', tags: ['social', 'warm'] },
        { text: 'If we open another ride or coffee cart, remember to hire an Attendant to staff it.', tags: ['operational', 'direct'] },
        { text: 'Afternoon sun is hitting the awning nicely; cozy spot to run the station.', tags: ['calm', 'upbeat'] },
        { text: 'Shift is rolling smoothly; logging daily ridership counts.', tags: ['matter_of_fact', 'steady'] }
      ]),
      URGENT: mkLines('ATTENDANT', 'URGENT', [
        { text: 'Urgent: rides or stalls are sitting closed with no Attendant! Guests are turning away!', tags: ['direct', 'operational'], sub: 'staffing' },
        { text: 'My queue is overflowing with {guests} guests — we urgently need more Attendants on duty!', tags: ['impatient', 'social'], sub: 'staffing' },
        { text: 'Attraction breakdown right in front of a full line ({broken} down)! Need a Ranger immediately!', tags: ['blunt', 'operational'], sub: 'repairs' },
        { text: 'Visitors are seriously unhappy at the counter — park conditions need immediate attention!', tags: ['social', 'direct'], sub: 'guests' },
        { text: 'Litter near the food and ride queues ({litter} spots) is driving customers straight out!', tags: ['blunt', 'social'], sub: 'litter' },
        { text: 'Overcrowding alert! Too many owners waiting and not enough open stations!', tags: ['operational', 'impatient'], sub: 'workload' },
        { text: 'Guests are demanding refunds because attractions are broken — get maintenance here fast!', tags: ['blunt', 'direct'], sub: 'repairs' },
        { text: 'Extreme {weather} weather is stressing guests in line — we need shade and fast queues!', tags: ['social', 'operational'], sub: 'weather' },
        { text: 'Staffing shortage alert: open booths are carrying double the normal crowd right now!', tags: ['direct', 'operational'], sub: 'staffing' },
        { text: 'Angry owners are leaving 1/5 Barks reviews from the queue — fix park upkeep immediately!', tags: ['blunt', 'social'], sub: 'guests' },
        { text: 'Revenue is stalling because unattended rides cannot open — hire another Attendant!', tags: ['career', 'operational'], sub: 'staffing' },
        { text: 'Queue chaos at my booth — I need backup before guests start walking out!', tags: ['impatient', 'social'], sub: 'workload' }
      ]),
      CAREER: mkLines('ATTENDANT', 'CAREER', [
        { text: 'I handle guests and revenue all day — could we raise my pay above ${wage}/day?', tags: ['direct', 'career'], sub: 'pay_request' },
        { text: 'With how busy the booths are, ${wage}/day is too low. I am requesting a wage increase.', tags: ['career', 'operational'], sub: 'pay_request' },
        { text: 'Thank you so much for bumping me to ${wage}/day! Guests are going to get 5/5 Barks service!', tags: ['warm', 'social'], sub: 'raise_accepted' },
        { text: 'Thrilled with ${wage}/day — really makes me feel valued on the front line!', tags: ['upbeat', 'career'], sub: 'raise_accepted' },
        { text: 'Disappointed my raise was turned down when I am keeping the booths moving nonstop.', tags: ['blunt', 'career'], sub: 'raise_declined' },
        { text: 'Okay, no raise today… just know morale is definitely feeling the squeeze.', tags: ['calm', 'career'], sub: 'raise_declined' },
        { text: 'I have to be upfront: my morale is critically low and I am thinking about quitting.', tags: ['direct', 'blunt'], sub: 'resignation_warning' },
        { text: 'Please do not ignore this — if pay and booth support do not improve, I will resign soon.', tags: ['impatient', 'direct'], sub: 'resignation_warning' },
        { text: 'Huge improvement lately! So glad I stayed — the energy with guests is awesome again.', tags: ['social', 'upbeat'], sub: 'morale_improved' },
        { text: 'Things feel way more balanced now. Happy to keep running the booths!', tags: ['hopeful', 'warm'], sub: 'morale_improved' },
        { text: 'I have served guests here for {days} days and my morale has been rough lately.', tags: ['career', 'calm'], sub: 'dissatisfaction' },
        { text: 'I am resigning from my Attendant position today. Good luck with the park.', tags: ['matter_of_fact', 'direct'], sub: 'resigned' }
      ])
    },

    TRAINER: {
      POSITIVE: mkLines('TRAINER', 'POSITIVE', [
        { text: 'Three dogs nailed their agility tricks today — owners were cheering nonstop!', tags: ['upbeat', 'social'] },
        { text: 'The pups at {park} are energized, social, and clearly loving the attractions!', tags: ['warm', 'upbeat'] },
        { text: 'Being paid ${wage}/day to coach happy dogs in a {rating} Barks park is a dream job.', tags: ['warm', 'career'], sub: 'good_pay' },
        { text: 'Guests told me the trick clinics are their favorite part of visiting {park}!', tags: ['social', 'hopeful'] },
        { text: 'Calm, happy pack energy across the entire yard — spotless work by the whole team.', tags: ['calm', 'warm'] },
        { text: 'Even shy puppies warmed right up during today’s training circle!', tags: ['warm', 'hopeful'] },
        { text: 'Great park layout and clean turf make running obedience drills effortless.', tags: ['operational', 'upbeat'] },
        { text: 'Our Barks rating momentum is electric — owners are telling their friends about us.', tags: ['career', 'social'] },
        { text: 'Workload feels super balanced; every dog gets personal coaching and praise.', tags: ['diligent', 'warm'] },
        { text: 'Thank you for backing the training program — you can see the joy in every wagging tail.', tags: ['warm', 'career'] },
        { text: 'Taught a stubborn Husky to weave cleanly on the first try — highlight of my week!', tags: ['upbeat', 'social'] },
        { text: 'Everything in {park} is clicking together today. Proud to wear the Trainer whistle!', tags: ['hopeful', 'upbeat'] }
      ]),
      NEGATIVE: mkLines('TRAINER', 'NEGATIVE', [
        { text: 'Specialized dog training deserves fair pay — ${wage}/day is well under the ${fair}/day rate.', tags: ['career', 'direct'], sub: 'underpaid' },
        { text: 'Hard to run trick sessions when {litter} messes are distracting the dogs on the grass.', tags: ['operational', 'blunt'], sub: 'litter' },
        { text: 'Broken play gear ({broken} down) leaves dogs restless and frustrated during classes.', tags: ['operational', 'blunt'], sub: 'repairs' },
        { text: 'With {guests} guests crowding the yard, dogs are getting overstimulated without enough staff.', tags: ['social', 'operational'], sub: 'staffing' },
        { text: 'Unhappy owners make anxious dogs — park conditions are dragging my classes down.', tags: ['warm', 'blunt'], sub: 'guests' },
        { text: 'Coaching nonstop in {weather} weather for ${wage}/day is taking a real toll on me.', tags: ['impatient', 'career'], sub: 'weather' },
        { text: 'I put heart into boosting our Barks rating, so feeling underpaid really hurts morale.', tags: ['warm', 'career'], sub: 'underpaid' },
        { text: 'Dogs are pacing because attractions need repair or attendants — tough to keep spirits high.', tags: ['diligent', 'matter_of_fact'], sub: 'workload' },
        { text: 'Too many restless pups at once for a single Trainer to coach properly.', tags: ['operational', 'diligent'], sub: 'workload' },
        { text: 'Guests have been grumbling during workshops lately; we need to polish park upkeep.', tags: ['social', 'matter_of_fact'], sub: 'guests' },
        { text: 'I have years of canine coaching experience and ${wage}/day feels like a step backward.', tags: ['direct', 'career'], sub: 'underpaid' },
        { text: 'When the park feels neglected, even the happiest dogs pick up on the stress.', tags: ['calm', 'warm'], sub: 'guests' }
      ]),
      NEUTRAL: mkLines('TRAINER', 'NEUTRAL', [
        { text: 'Warming up a group of retrievers with recall drills near the main lawn.', tags: ['warm', 'calm'] },
        { text: 'Today’s {weather} weather has the huskies extra playful and energetic.', tags: ['upbeat', 'social'], sub: 'weather' },
        { text: 'Around {guests} guests are mingling — good mix of small and large breeds today.', tags: ['matter_of_fact', 'social'] },
        { text: 'Reminding owners to hydrate their pups between agility runs.', tags: ['warm', 'diligent'] },
        { text: 'Prepping training treats and agility cues for the afternoon showcase.', tags: ['diligent', 'operational'] },
        { text: 'Watching how dogs interact in the paddocks helps me tailor each session.', tags: ['calm', 'operational'] },
        { text: 'Quiet training block right now — focusing on gentle socialization for puppies.', tags: ['calm', 'warm'] },
        { text: 'Upgrading agility attractions gives dogs fresh challenges to master.', tags: ['operational', 'matter_of_fact'] },
        { text: 'Rotating whistle signals so dogs stay focused even near busy rides.', tags: ['diligent', 'operational'] },
        { text: 'Steady afternoon pace; logged a handful of new regular pups.', tags: ['matter_of_fact', 'social'] },
        { text: 'Benches near the play area give owners a great view of our trick circles.', tags: ['warm', 'operational'] },
        { text: 'Wrapping up midday drills and checking water bowls along my loop.', tags: ['diligent', 'calm'] }
      ]),
      URGENT: mkLines('TRAINER', 'URGENT', [
        { text: 'Urgent: dog and owner morale is plummeting — park conditions need immediate fixes!', tags: ['direct', 'warm'], sub: 'guests' },
        { text: 'Sanitation crisis ({litter} messes)! Dogs cannot safely train on fouled grass!', tags: ['blunt', 'operational'], sub: 'litter' },
        { text: 'Multiple broken attractions ({broken} down) are leaving dogs bored and restless!', tags: ['operational', 'direct'], sub: 'repairs' },
        { text: 'Overcrowding alert: {guests} visitors and not enough staff to keep the pack calm!', tags: ['impatient', 'social'], sub: 'staffing' },
        { text: 'Rough {weather} conditions are stressing the dogs — keep water stations working and clean!', tags: ['warm', 'operational'], sub: 'weather' },
        { text: 'Park rating is in danger if we do not address visitor complaints today!', tags: ['direct', 'career'], sub: 'guests' },
        { text: 'Unattended rides are causing frustrated bottlenecks right next to my training circle!', tags: ['operational', 'impatient'], sub: 'staffing' },
        { text: 'Pups are picking up on crowd tension — please get maintenance and cleanup out here ASAP!', tags: ['warm', 'direct'], sub: 'workload' },
        { text: 'Hygiene warning: owners are pulling their dogs out of class because of messy lawns!', tags: ['blunt', 'social'], sub: 'litter' },
        { text: 'Severe wear on play attractions is risking safety — repair equipment immediately!', tags: ['operational', 'direct'], sub: 'repairs' },
        { text: 'We are critically short-handed for a crowd this size — hire support staff now!', tags: ['direct', 'operational'], sub: 'staffing' },
        { text: 'Urgent guest sentiment drop — let us turn park care around before regulars stop returning!', tags: ['social', 'direct'], sub: 'guests' }
      ]),
      CAREER: mkLines('TRAINER', 'CAREER', [
        { text: 'My training sessions directly lift {park}’s Barks rating — I am requesting a raise above ${wage}/day.', tags: ['career', 'direct'], sub: 'pay_request' },
        { text: 'At ${wage}/day I am earning less than trainers elsewhere. Can we agree on a fair raise?', tags: ['career', 'operational'], sub: 'pay_request' },
        { text: 'Thank you for the raise to ${wage}/day! Excited to elevate our training program even higher!', tags: ['upbeat', 'warm'], sub: 'raise_accepted' },
        { text: 'I really appreciate ${wage}/day — feeling energized to coach every pup in {park}!', tags: ['hopeful', 'career'], sub: 'raise_accepted' },
        { text: 'Hearing no on the raise is discouraging when I pour so much into these classes.', tags: ['calm', 'career'], sub: 'raise_declined' },
        { text: 'Declining a fair trainer wage makes it tough to stay upbeat, honestly.', tags: ['blunt', 'career'], sub: 'raise_declined' },
        { text: 'I love these dogs, but my morale is critically low — I am close to resigning.', tags: ['warm', 'direct'], sub: 'resignation_warning' },
        { text: 'Warning: if compensation and park conditions do not improve soon, I will have to leave {park}.', tags: ['direct', 'impatient'], sub: 'resignation_warning' },
        { text: 'So glad conditions turned around — the pack energy and my morale are thriving again!', tags: ['upbeat', 'warm'], sub: 'morale_improved' },
        { text: 'Thank you for stepping up for the crew. I am genuinely happy to stay here!', tags: ['hopeful', 'warm'], sub: 'morale_improved' },
        { text: 'After {days} days coaching here, I need to see stronger support for staff.', tags: ['career', 'diligent'], sub: 'dissatisfaction' },
        { text: 'With a heavy heart, I am resigning as Dog Trainer today. Give the pups extra belly rubs.', tags: ['warm', 'calm'], sub: 'resigned' }
      ])
    }
  };

  function formatDialogue(template, ctx) {
    return String(template || '')
      .replace(/\{wage\}/g, String(ctx.wage ?? 40))
      .replace(/\{fair\}/g, String(ctx.fair ?? 40))
      .replace(/\{litter\}/g, String(ctx.litter ?? 0))
      .replace(/\{broken\}/g, String(ctx.broken ?? 0))
      .replace(/\{guests\}/g, String(ctx.guests ?? 0))
      .replace(/\{weather\}/g, String(ctx.weatherLabel || 'current'))
      .replace(/\{park\}/g, String(ctx.parkName || 'the park'))
      .replace(/\{rating\}/g, Number.isFinite(Number(ctx.rating)) ? Number(ctx.rating).toFixed(1) : '3.0')
      .replace(/\{days\}/g, String(Math.max(1, ctx.daysEmployed || 1)))
      .replace(/\{name\}/g, String(ctx.staffName || 'Staff'));
  }

  function selectDialogueLine(st, category, ctx, options = {}) {
    const role = DIALOGUE_LIBRARY[st.role] ? st.role : 'CLEANER';
    const roleLib = DIALOGUE_LIBRARY[role];
    const pool = roleLib[category] || roleLib.NEUTRAL || [];
    if (pool.length === 0) {
      return { id: `${role}_${category}_fallback`, text: 'Checking in from my shift at the park.', category };
    }

    const recent = Array.isArray(st.recentDialogueIds) ? st.recentDialogueIds : [];
    const personality = getPersonality(st);
    const preferredSub = options.sub || null;
    const allowUrgentOverride = !!options.urgent || category === 'URGENT';
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;

    // Filter by sub-context if matching lines exist
    let candidates = pool;
    if (preferredSub) {
      const subMatches = pool.filter((l) => l.sub === preferredSub);
      if (subMatches.length > 0) candidates = subMatches;
    }

    // Score each candidate: strongly prefer unused or least-recently-used + personality tone match
    const scored = candidates.map((line) => {
      const recIdx = recent.lastIndexOf(line.id); // higher index = more recent
      let weight = 10;
      if (recIdx === -1) {
        weight += 14; // never used recently
      } else {
        const ageFromEnd = recent.length - 1 - recIdx; // 0 = very last line spoken
        if (ageFromEnd === 0 && !allowUrgentOverride && candidates.length > 1) {
          weight = 0.05; // virtually never repeat exact last line back-to-back
        } else if (ageFromEnd <= 2 && !allowUrgentOverride) {
          weight = 1 + ageFromEnd * 1.5;
        } else {
          weight = 4 + Math.min(8, ageFromEnd);
        }
      }
      if (line.tags && personality.toneTags) {
        for (const t of line.tags) {
          if (personality.toneTags.includes(t)) weight *= 1.45;
        }
      }
      if (preferredSub && line.sub === preferredSub) {
        weight *= 2.0;
      }
      return { line, weight };
    });

    // Prefer strictly non-recent lines whenever available and not urgent-only
    const freshOnes = scored.filter((s) => !recent.includes(s.line.id));
    const activeSet = freshOnes.length > 0 ? freshOnes : scored;

    const totalWeight = activeSet.reduce((sum, s) => sum + s.weight, 0);
    let pick = rng() * totalWeight;
    let chosen = activeSet[0].line;
    for (const item of activeSet) {
      pick -= item.weight;
      if (pick <= 0) {
        chosen = item.line;
        break;
      }
    }

    // Record in recent dialogue history (keep last 14 per employee)
    if (!Array.isArray(st.recentDialogueIds)) st.recentDialogueIds = [];
    st.recentDialogueIds.push(chosen.id);
    if (st.recentDialogueIds.length > 14) {
      st.recentDialogueIds = st.recentDialogueIds.slice(-14);
    }

    return {
      id: chosen.id,
      category,
      text: formatDialogue(chosen.text, ctx)
    };
  }

  // ---------- 4. WORKPLACE MORALE, PAY REQUESTS & RETENTION ENGINE ----------
  function computeParkSnapshot(park, catalog, completedDay) {
    const structures = Array.isArray(park.structures) ? park.structures : [];
    const visitors = Array.isArray(park.visitors) ? park.visitors : [];
    const staff = Array.isArray(park.staff) ? park.staff : [];
    const litterCount = Array.isArray(park.litter) ? park.litter.length : 0;
    const brokenCount = structures.filter((s) => s.isBroken || (typeof s.condition === 'number' && s.condition < 45)).length;
    const unstaffedCount = structures.filter((s) => {
      const def = catalog && catalog.STRUCTURES ? catalog.STRUCTURES[s.type] : null;
      return def && def.requiresAttendant && !s.assignedAttendantId;
    }).length;
    const avgVisitorHappiness = visitors.length > 0
      ? visitors.reduce((acc, v) => acc + (typeof v.happiness === 'number' ? v.happiness : 75), 0) / visitors.length
      : 78;
    const rangerCount = staff.filter((e) => e.role === 'CLEANER').length;
    const scooperCount = staff.filter((e) => e.role === 'SCOOPER').length;
    const attendantCount = staff.filter((e) => e.role === 'ATTENDANT').length;
    const trainerCount = staff.filter((e) => e.role === 'TRAINER').length;
    const weather = park.weather || 'SUNNY';
    const weatherLabels = { SUNNY: 'sunny', CLOUDY: 'cloudy', RAINY: 'rainy', BREEZY: 'breezy', HEATWAVE: 'heatwave' };
    const parkMeta = catalog && catalog.PARKS ? catalog.PARKS[park.parkId] : null;
    return {
      completedDay,
      litterCount,
      brokenCount,
      unstaffedCount,
      guestCount: visitors.length,
      avgVisitorHappiness,
      rangerCount,
      scooperCount,
      attendantCount,
      trainerCount,
      staffCount: staff.length,
      structureCount: structures.length,
      weather,
      weatherLabel: weatherLabels[weather] || 'current',
      rating: Number((park.rating || 1).toFixed(1)),
      parkName: parkMeta ? parkMeta.name : 'the park'
    };
  }

  function evaluateEmployeeMoraleFactors(st, snap, helpers) {
    const market = helpers.staffMarketWage(st);
    const actual = helpers.staffEffectiveWage(st);
    const ratio = actual / Math.max(1, market);
    const personality = getPersonality(st);
    const daysEmployed = Math.max(1, (snap.completedDay || 1) - (st.hiredDay || 1) + 1);

    let delta = 0;
    const factors = []; // { code, label, delta, severity }

    // 1. Wage fairness (scaled by personality wageSensitivity)
    if (ratio < 0.72) {
      const d = -9 * personality.wageSensitivity;
      delta += d;
      factors.push({ code: 'underpaid', label: `Severely underpaid ($${actual} vs $${market}/day)`, delta: d, severity: 3 });
    } else if (ratio < 0.85) {
      const d = -5.5 * personality.wageSensitivity;
      delta += d;
      factors.push({ code: 'underpaid', label: `Below market pay ($${actual} vs $${market}/day)`, delta: d, severity: 2 });
    } else if (ratio > 1.15) {
      const d = 5.5;
      delta += d;
      factors.push({ code: 'good_pay', label: `Generous pay ($${actual}/day)`, delta: d, severity: 0 });
    } else if (ratio >= 0.98) {
      delta += 1.5;
    }

    // 2. Role-specific workload & staffing pressure
    if (st.role === 'SCOOPER' || st.role === 'CLEANER') {
      const cleanerCrew = Math.max(1, snap.scooperCount + snap.rangerCount);
      const litterPerCleaner = snap.litterCount / cleanerCrew;
      if (snap.litterCount >= 8 || litterPerCleaner >= 5) {
        const d = -5.5;
        delta += d;
        factors.push({ code: 'litter', label: `Heavy park cleanup (${snap.litterCount} messes)`, delta: d, severity: 2 });
      } else if (snap.litterCount >= 5) {
        const d = -2.5;
        delta += d;
        factors.push({ code: 'litter', label: `Messy paths (${snap.litterCount} spots)`, delta: d, severity: 1 });
      } else if (snap.litterCount <= 1) {
        delta += 1.5;
      }
      if (snap.guestCount >= 40) {
        const guestsPerCleaner = snap.guestCount / cleanerCrew;
        if (guestsPerCleaner >= 42) {
          const d = -4.5;
          delta += d;
          factors.push({ code: 'workload', label: `Mega-park crowd (${snap.guestCount} guests for ${cleanerCrew} cleanup staff)`, delta: d, severity: 2 });
        } else if (guestsPerCleaner >= 28) {
          const d = -2.5;
          delta += d;
          factors.push({ code: 'workload', label: `Bustling crowd (${snap.guestCount} guests) keeping cleanup crew busy`, delta: d, severity: 1 });
        }
      }
    }

    if (st.role === 'CLEANER') {
      if (snap.brokenCount >= 3) {
        const d = -6;
        delta += d;
        factors.push({ code: 'repairs', label: `Major repair backlog (${snap.brokenCount} broken)`, delta: d, severity: 3 });
      } else if (snap.brokenCount >= 2) {
        const d = -3.5;
        delta += d;
        factors.push({ code: 'repairs', label: `${snap.brokenCount} attractions need maintenance`, delta: d, severity: 2 });
      }
    }

    if (st.role === 'ATTENDANT') {
      const attCrew = Math.max(1, snap.attendantCount);
      const guestsPerAttendant = snap.guestCount / attCrew;
      if (snap.unstaffedCount >= 2) {
        const d = -4.5;
        delta += d;
        factors.push({ code: 'staffing', label: `${snap.unstaffedCount} unstaffed rides/stalls adding crowd strain`, delta: d, severity: 2 });
      } else if (snap.guestCount >= 36 && guestsPerAttendant >= 36) {
        const d = -4.5;
        delta += d;
        factors.push({ code: 'workload', label: `Overwhelmed queues (${snap.guestCount} guests across ${attCrew} attendants)`, delta: d, severity: 2 });
      } else if (snap.guestCount >= 36 && guestsPerAttendant >= 24) {
        const d = -2.5;
        delta += d;
        factors.push({ code: 'workload', label: `Heavy queue volume (${snap.guestCount} guests)`, delta: d, severity: 1 });
      } else if (snap.guestCount >= 16 && snap.attendantCount <= 1) {
        const d = -3.5;
        delta += d;
        factors.push({ code: 'workload', label: `Heavy booth crowd (${snap.guestCount} guests)`, delta: d, severity: 2 });
      }
    }

    if (st.role === 'TRAINER') {
      if (snap.brokenCount >= 2) {
        const d = -3;
        delta += d;
        factors.push({ code: 'repairs', label: `Broken play gear disrupting classes`, delta: d, severity: 1 });
      }
      if (snap.litterCount >= 7) {
        const d = -3.5;
        delta += d;
        factors.push({ code: 'litter', label: `Messy turf interfering with training`, delta: d, severity: 2 });
      }
      if (snap.guestCount >= 45) {
        const trainerCrew = Math.max(1, snap.trainerCount || 1);
        if (snap.guestCount / trainerCrew >= 45) {
          const d = -3.0;
          delta += d;
          factors.push({ code: 'workload', label: `Huge dog crowd (${snap.guestCount} guests) stretching trainer coverage`, delta: d, severity: 1 });
        }
      }
    }

    // 3. Visitor mood & overall park conditions
    if (snap.guestCount >= 4 && snap.avgVisitorHappiness < 45) {
      const d = personality.id === 'SOCIABLE' ? -4.5 : -3;
      delta += d;
      factors.push({ code: 'guests', label: 'Unhappy visitors straining staff', delta: d, severity: 2 });
    } else if (snap.guestCount >= 4 && snap.avgVisitorHappiness >= 80) {
      delta += personality.id === 'SOCIABLE' ? 3 : 1.5;
      if (snap.guestCount >= 45 && snap.litterCount <= 6 && snap.brokenCount === 0) {
        const d = 1.5;
        delta += d;
        factors.push({ code: 'crowd_pride', label: `Thriving mega-park crowd energy (${snap.guestCount} happy guests)`, delta: d, severity: 0 });
      }
    }

    // 4. Harsh weather minor strain
    if (snap.weather === 'HEATWAVE' || snap.weather === 'RAINY') {
      const d = -1.5;
      delta += d;
      factors.push({ code: 'weather', label: `Tough ${snap.weatherLabel} shift weather`, delta: d, severity: 1 });
    }

    // 5. Tenure expectation (after 10+ days without a raise while paid below fair)
    if (daysEmployed >= 10 && ratio < 0.95) {
      const d = -2;
      delta += d;
      factors.push({ code: 'workload', label: `Long tenure (${daysEmployed}d) without competitive pay`, delta: d, severity: 1 });
    }

    // Apply personality scaling cleanly (positive vs negative)
    if (delta < 0) delta = delta * personality.negScale;
    else if (delta > 0) delta = delta * personality.posScale;

    // Gentle natural stabilization if neutral/well-run
    if (factors.filter((f) => f.delta < 0).length === 0 && delta === 0) {
      delta = 1.5;
    }

    // Cap single-day morale swing so changes never feel arbitrary or sudden
    delta = Math.max(-14, Math.min(12, Math.round(delta)));

    factors.sort((a, b) => a.delta - b.delta);
    return { delta, factors, market, actual, ratio, daysEmployed, personality };
  }

  function buildPayRequest(st, evalInfo, helpers, completedDay, uidFn) {
    const currentWage = evalInfo.actual;
    const market = evalInfo.market;
    const maxW = helpers.staffMaxWage(st);
    const personality = evalInfo.personality;

    // Target raise: bring underpaid staff up toward market + modest bump, or +10%..+18% for workload strain
    const basePct = evalInfo.ratio < 0.85
      ? 0.16
      : personality.id === 'AMBITIOUS'
        ? 0.15
        : 0.12;
    let targetWage = Math.max(
      currentWage + 4,
      Math.round(Math.max(currentWage * (1 + basePct), evalInfo.ratio < 0.92 ? market : currentWage + 6))
    );
    // Round to even $2 step to match existing wage slider step
    targetWage = Math.ceil(targetWage / 2) * 2;
    targetWage = Math.min(maxW, Math.max(currentWage + 2, targetWage));
    if (targetWage <= currentWage) return null;

    const pctIncrease = Math.max(1, Math.round(((targetWage - currentWage) / Math.max(1, currentWage)) * 100));
    const topNeg = evalInfo.factors.find((f) => f.delta < 0);
    const reason = topNeg
      ? `${topNeg.label}. Raising daily pay to $${targetWage}/day would restore confidence and performance.`
      : `Sustained low morale (${Math.round(st.morale)}%) over recent shifts. A raise to $${targetWage}/day reflects their ongoing contribution.`;

    return {
      id: typeof uidFn === 'function' ? uidFn('payreq') : `payreq_${st.id}_${completedDay}`,
      currentWage,
      requestedWage: targetWage,
      pctIncrease,
      reason,
      createdDay: completedDay,
      moraleAtRequest: Math.round(st.morale)
    };
  }

  function processDailyStaffUpdate(park, completedDay, deps) {
    if (!park || !Array.isArray(park.staff)) {
      return { payRequests: [], warnings: [], resignations: [], feedbackAdded: 0 };
    }
    if (!Array.isArray(park.staffFeedbackLog)) park.staffFeedbackLog = [];

    const catalog = deps.catalog;
    const helpers = deps.helpers;
    const uidFn = deps.uid || ((p) => `${p}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
    const rng = deps.rng || Math.random;
    const feedbackInterval = deps.feedbackIntervalDays || 4;
    const snap = computeParkSnapshot(park, catalog, completedDay);

    const results = { payRequests: [], warnings: [], resignations: [], feedbackAdded: 0 };
    const resignedIds = new Set();

    const pushFeedback = (st, sentiment, category, message, urgency = false) => {
      park.staffFeedbackLog.unshift({
        id: uidFn('sfb'),
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        personality: getPersonality(st).id,
        day: completedDay,
        sentiment,
        category,
        urgent: !!urgency,
        message
      });
      park.unreadStaffFeedback = (park.unreadStaffFeedback || 0) + 1;
      results.feedbackAdded++;
    };

    for (const st of park.staff) {
      if (!st.personality || !PERSONALITIES[st.personality]) {
        st.personality = assignPersonality(st.id || st.name);
      }
      const hasValidHiredDay = typeof st.hiredDay === 'number' && Number.isFinite(st.hiredDay) && Number.isInteger(st.hiredDay) && st.hiredDay >= 1;
      if (!hasValidHiredDay) {
        st.hiredDay = Math.max(1, completedDay - 1);
        st.hiredDayUncertain = true;
      } else if (typeof st.hiredDayUncertain !== 'boolean') {
        st.hiredDayUncertain = st.hiredDay <= 1;
      }
      if (typeof st.lowMoraleDays !== 'number') st.lowMoraleDays = 0;
      if (typeof st.criticalMoraleDays !== 'number') st.criticalMoraleDays = 0;
      if (typeof st.lastPayRequestDay !== 'number') st.lastPayRequestDay = 0;
      if (typeof st.payRequestDeclines !== 'number') st.payRequestDeclines = 0;
      if (typeof st.resignationWarningDay !== 'number') st.resignationWarningDay = 0;
      if (!Array.isArray(st.recentDialogueIds)) st.recentDialogueIds = [];

      const prevMorale = typeof st.morale === 'number' ? st.morale : 80;
      const evalInfo = evaluateEmployeeMoraleFactors(st, snap, helpers);
      const nextMorale = Math.max(0, Math.min(100, Math.round(prevMorale + evalInfo.delta)));
      st.morale = nextMorale;
      st.lastMoraleFactors = evalInfo.factors.slice(0, 3).map((f) => f.label);
      recordMoraleHistorySample(st, completedDay, nextMorale);

      const dialogueCtx = {
        wage: evalInfo.actual,
        fair: evalInfo.market,
        litter: snap.litterCount,
        broken: snap.brokenCount,
        guests: snap.guestCount,
        weatherLabel: snap.weatherLabel,
        parkName: snap.parkName,
        rating: snap.rating,
        daysEmployed: evalInfo.daysEmployed,
        staffName: st.name
      };

      // Update sustained low / critical morale counters
      if (nextMorale < 55) {
        st.lowMoraleDays += 1;
      } else {
        st.lowMoraleDays = Math.max(0, st.lowMoraleDays - 1);
      }

      if (nextMorale < 20) {
        st.criticalMoraleDays += 1;
      } else if (nextMorale >= 30) {
        st.criticalMoraleDays = 0;
        if (st.resignationWarningDay > 0) {
          // Employee recovered from resignation warning!
          st.resignationWarningDay = 0;
          const line = selectDialogueLine(st, 'CAREER', dialogueCtx, { sub: 'morale_improved', rng });
          pushFeedback(st, 'POSITIVE', 'CAREER', line.text, false);
          st.lastFeedbackDay = completedDay;
        }
      } else {
        // 20..29% fragile recovery buffer: only decay critical streak when morale is actually improving,
        // and keep floor at 1 while a resignation warning remains active (< 30% recovery threshold)
        if (evalInfo.delta > 0) {
          const floor = st.resignationWarningDay > 0 ? 1 : 0;
          st.criticalMoraleDays = Math.max(floor, st.criticalMoraleDays - 1);
        }
      }

      // A. Sustained Critical Morale -> Warning first, then Resignation if unaddressed >= 2 full days
      if (nextMorale < 20 && st.criticalMoraleDays >= 2) {
        if (!st.resignationWarningDay) {
          st.resignationWarningDay = completedDay;
          const warnLine = selectDialogueLine(st, 'CAREER', dialogueCtx, { sub: 'resignation_warning', urgent: true, rng });
          pushFeedback(st, 'NEGATIVE', 'CAREER', warnLine.text, true);
          st.lastFeedbackDay = completedDay;
          results.warnings.push({
            staffId: st.id,
            staffName: st.name,
            role: st.role,
            morale: nextMorale,
            message: warnLine.text
          });
          continue;
        } else if ((completedDay - st.resignationWarningDay) >= 2 && st.criticalMoraleDays >= 2) {
          const quitLine = selectDialogueLine(st, 'CAREER', dialogueCtx, { sub: 'resigned', urgent: true, rng });
          pushFeedback(st, 'NEGATIVE', 'CAREER', quitLine.text, true);
          resignedIds.add(st.id);
          results.resignations.push({
            staffId: st.id,
            staffName: st.name,
            role: st.role,
            daysEmployed: evalInfo.daysEmployed,
            message: quitLine.text
          });
          continue;
        }
      }

      // B. Sustained Unhappy Morale -> Pay Increase Request (spaced out with 5-day cooldown)
      const cooldownDays = evalInfo.personality.id === 'AMBITIOUS' ? 4 : 5;
      const cooldownOk = st.lastPayRequestDay === 0 || (completedDay - st.lastPayRequestDay) >= cooldownDays;
      const eligibleForPayReq = !st.pendingPayRequest &&
        cooldownOk &&
        st.lowMoraleDays >= 2 &&
        nextMorale < 58 &&
        evalInfo.actual < helpers.staffMaxWage(st);

      if (eligibleForPayReq) {
        const chance = nextMorale < 35 ? 0.85 : (evalInfo.ratio < 0.85 ? 0.75 : 0.45);
        if (rng() < chance || st.lowMoraleDays >= 4) {
          const req = buildPayRequest(st, evalInfo, helpers, completedDay, uidFn);
          if (req) {
            st.pendingPayRequest = req;
            st.lastPayRequestDay = completedDay;
            const reqLine = selectDialogueLine(st, 'CAREER', dialogueCtx, { sub: 'pay_request', urgent: true, rng });
            pushFeedback(st, 'NEGATIVE', 'CAREER', reqLine.text, true);
            st.lastFeedbackDay = completedDay;
            results.payRequests.push({
              staffId: st.id,
              staffName: st.name,
              role: st.role,
              request: req,
              message: reqLine.text
            });
            continue;
          }
        }
      }

      // C. Regular Contextual Feedback (Urgent can override interval; normal respects interval)
      const topNeg = evalInfo.factors.find((f) => f.delta < 0);
      const isUrgentCondition =
        (topNeg && topNeg.severity >= 3) ||
        (st.role === 'SCOOPER' && snap.litterCount >= 9) ||
        (st.role === 'CLEANER' && snap.brokenCount >= 3) ||
        (st.role === 'ATTENDANT' && snap.unstaffedCount >= 2);

      const daysSinceLast = completedDay - (st.lastFeedbackDay || 0);
      const canSpeakNormal = (st.lastFeedbackDay || 0) === 0 || daysSinceLast >= feedbackInterval;
      const canSpeakUrgent = isUrgentCondition && daysSinceLast >= 2;

      if (canSpeakUrgent) {
        const sub = topNeg ? topNeg.code : 'workload';
        const line = selectDialogueLine(st, 'URGENT', dialogueCtx, { sub, urgent: true, rng });
        pushFeedback(st, 'NEGATIVE', 'URGENT', line.text, true);
        st.lastFeedbackDay = completedDay;
      } else if (canSpeakNormal) {
        let cat = 'NEUTRAL';
        let sentiment = 'NEUTRAL';
        let sub = null;
        if (nextMorale < 55 || (topNeg && topNeg.severity >= 2)) {
          cat = 'NEGATIVE';
          sentiment = 'NEGATIVE';
          sub = topNeg ? topNeg.code : 'workload';
        } else if (nextMorale >= 75 && !topNeg) {
          // Mix positive and occasional neutral observations for realism
          if (rng() < 0.72) {
            cat = 'POSITIVE';
            sentiment = 'POSITIVE';
            sub = evalInfo.ratio > 1.15 ? 'good_pay' : null;
          } else {
            cat = 'NEUTRAL';
            sentiment = 'NEUTRAL';
          }
        } else {
          cat = rng() < 0.65 ? 'NEUTRAL' : 'POSITIVE';
          sentiment = cat === 'POSITIVE' ? 'POSITIVE' : 'NEUTRAL';
        }
        const line = selectDialogueLine(st, cat, dialogueCtx, { sub, rng });
        pushFeedback(st, sentiment, cat, line.text, false);
        st.lastFeedbackDay = completedDay;
      }
    }

    // Safely remove resigned staff from roster & any structure assignments
    if (resignedIds.size > 0) {
      park.staff = park.staff.filter((st) => !resignedIds.has(st.id));
      for (const s of park.structures || []) {
        if (s.assignedAttendantId && resignedIds.has(s.assignedAttendantId)) {
          s.assignedAttendantId = null;
        }
      }
    }

    park.staffFeedbackLog = park.staffFeedbackLog.slice(0, 48);
    return results;
  }

  function resolvePayRequest(park, staffId, accepted, completedDay, deps) {
    if (!park || !Array.isArray(park.staff)) return { ok: false, reason: 'no_park' };
    const st = park.staff.find((e) => e.id === staffId);
    if (!st || !st.pendingPayRequest) return { ok: false, reason: 'no_request' };

    const req = st.pendingPayRequest;
    const helpers = deps.helpers;
    const uidFn = deps.uid || ((p) => `${p}_${Date.now()}`);
    const catalog = deps.catalog;
    const snap = computeParkSnapshot(park, catalog, completedDay);
    const rng = deps.rng || Math.random;

    st.pendingPayRequest = null;
    st.lastPayRequestDay = completedDay;

    if (accepted) {
      const currentEffective = helpers.staffEffectiveWage(st);
      const requestedClamped = Math.max(helpers.staffMinWage(st), Math.min(helpers.staffMaxWage(st), req.requestedWage));
      const nextWage = Math.max(currentEffective, requestedClamped);
      st.customWage = nextWage;
      const moraleGain = Math.min(22, Math.max(12, Math.round(12 + req.pctIncrease * 0.4)));
      st.morale = Math.min(100, Math.round((st.morale ?? 50) + moraleGain));
      st.lowMoraleDays = 0;
      st.criticalMoraleDays = 0;
      st.resignationWarningDay = 0;

      const ctx = {
        wage: nextWage,
        fair: helpers.staffMarketWage(st),
        parkName: snap.parkName,
        rating: snap.rating,
        daysEmployed: Math.max(1, completedDay - (st.hiredDay || 1) + 1),
        staffName: st.name
      };
      const line = selectDialogueLine(st, 'CAREER', ctx, { sub: 'raise_accepted', urgent: true, rng });
      if (!Array.isArray(park.staffFeedbackLog)) park.staffFeedbackLog = [];
      park.staffFeedbackLog.unshift({
        id: uidFn('sfb'),
        staffId: st.id,
        staffName: st.name,
        role: st.role,
        personality: getPersonality(st).id,
        day: completedDay,
        sentiment: 'POSITIVE',
        category: 'CAREER',
        urgent: false,
        message: line.text
      });
      park.staffFeedbackLog = park.staffFeedbackLog.slice(0, 48);
      return {
        ok: true,
        accepted: true,
        newWage: nextWage,
        newMorale: st.morale,
        message: line.text
      };
    }

    // Declined: natural morale dip, never instant resignation
    st.payRequestDeclines = (st.payRequestDeclines || 0) + 1;
    const personality = getPersonality(st);
    const dip = Math.round(7 * personality.negScale);
    st.morale = Math.max(10, Math.round((st.morale ?? 50) - dip));

    const ctx = {
      wage: helpers.staffEffectiveWage(st),
      fair: helpers.staffMarketWage(st),
      parkName: snap.parkName,
      rating: snap.rating,
      daysEmployed: Math.max(1, completedDay - (st.hiredDay || 1) + 1),
      staffName: st.name
    };
    const line = selectDialogueLine(st, 'CAREER', ctx, { sub: 'raise_declined', urgent: true, rng });
    if (!Array.isArray(park.staffFeedbackLog)) park.staffFeedbackLog = [];
    park.staffFeedbackLog.unshift({
      id: uidFn('sfb'),
      staffId: st.id,
      staffName: st.name,
      role: st.role,
      personality: getPersonality(st).id,
      day: completedDay,
      sentiment: 'NEGATIVE',
      category: 'CAREER',
      urgent: false,
      message: line.text
    });
    park.staffFeedbackLog = park.staffFeedbackLog.slice(0, 48);
    return {
      ok: true,
      accepted: false,
      newWage: helpers.staffEffectiveWage(st),
      newMorale: st.morale,
      message: line.text
    };
  }

  // ---------- 5. STAGE 7B: WORK-EARNED XP, JOB STATS & TRAINING PREVIEW ----------
  const STAFF_XP_THRESHOLDS = [0, 100, 250, 450, 700];
  const STAFF_MAX_LEVEL = 5;
  const STAFF_MAX_XP = 700;
  const STAFF_JOB_XP = {
    LITTER: 5,
    REPAIR: 15,
    GUEST_SERVICE: 5,
    TRAINER: 0
  };

  function sanitizeXpValue(raw) {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
    return Math.min(STAFF_MAX_XP, Math.floor(raw));
  }

  function sanitizeJobCount(raw) {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
    return Math.floor(raw);
  }

  function sanitizeLastLevelUpDay(raw) {
    if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw) || raw < 1) return null;
    return raw;
  }

  function getLevelForXp(xp) {
    const safeXp = sanitizeXpValue(xp);
    let lvl = 1;
    for (let i = STAFF_XP_THRESHOLDS.length - 1; i >= 0; i--) {
      if (safeXp >= STAFF_XP_THRESHOLDS[i]) {
        lvl = i + 1;
        break;
      }
    }
    return lvl;
  }

  function getXpForJob(role, jobType) {
    if (role === 'TRAINER') return 0;
    if (jobType === 'LITTER' && (role === 'SCOOPER' || role === 'CLEANER')) return STAFF_JOB_XP.LITTER;
    if (jobType === 'REPAIR' && role === 'CLEANER') return STAFF_JOB_XP.REPAIR;
    if (jobType === 'GUEST_SERVICE' && role === 'ATTENDANT') return STAFF_JOB_XP.GUEST_SERVICE;
    return 0;
  }

  function getXpProgress(st) {
    const rawLevel = st && typeof st.level === 'number' && Number.isFinite(st.level) ? st.level : 1;
    const level = Math.max(1, Math.min(STAFF_MAX_LEVEL, Math.floor(rawLevel)));
    const xp = sanitizeXpValue(st ? st.xp : 0);
    const isMaxLevel = level >= STAFF_MAX_LEVEL;
    const currentFloor = STAFF_XP_THRESHOLDS[level - 1] ?? 0;
    const nextThreshold = isMaxLevel ? STAFF_MAX_XP : (STAFF_XP_THRESHOLDS[level] ?? STAFF_MAX_XP);
    const span = Math.max(1, nextThreshold - currentFloor);
    const pct = isMaxLevel
      ? 100
      : Math.max(0, Math.min(100, Math.round(((xp - currentFloor) / span) * 100)));
    return {
      level,
      xp,
      currentFloor,
      nextThreshold,
      remainingXp: isMaxLevel ? 0 : Math.max(0, nextThreshold - xp),
      pct,
      isMaxLevel
    };
  }

  function awardWorkXp(st, jobType, currentDay) {
    if (!st || typeof st !== 'object') {
      return { awarded: false, xpAdded: 0, leveledUp: false, prevLevel: 1, nextLevel: 1 };
    }
    const xpGrant = getXpForJob(st.role, jobType);
    if (xpGrant <= 0) {
      return {
        awarded: false,
        xpAdded: 0,
        leveledUp: false,
        prevLevel: st.level || 1,
        nextLevel: st.level || 1
      };
    }

    const rawLevel = typeof st.level === 'number' && Number.isFinite(st.level) ? st.level : 1;
    const prevLevel = Math.max(1, Math.min(STAFF_MAX_LEVEL, Math.floor(rawLevel)));
    const prevXp = sanitizeXpValue(st.xp);

    st.jobsToday = sanitizeJobCount(st.jobsToday) + 1;
    st.totalJobs = sanitizeJobCount(st.totalJobs) + 1;
    if (st.lastLevelUpDay === undefined) st.lastLevelUpDay = null;

    if (prevLevel >= STAFF_MAX_LEVEL) {
      st.level = STAFF_MAX_LEVEL;
      st.xp = prevXp;
      return {
        awarded: true,
        xpAdded: 0,
        leveledUp: false,
        prevLevel: STAFF_MAX_LEVEL,
        nextLevel: STAFF_MAX_LEVEL
      };
    }

    const nextXp = Math.min(STAFF_MAX_XP, prevXp + xpGrant);
    const xpAdded = nextXp - prevXp;
    st.xp = nextXp;

    // Preserve paid-trained level (never downgrade if cumulative XP is below current level threshold)
    const xpLevel = getLevelForXp(nextXp);
    const nextLevel = Math.max(prevLevel, Math.min(STAFF_MAX_LEVEL, xpLevel));
    const leveledUp = nextLevel > prevLevel;
    st.level = nextLevel;

    if (leveledUp) {
      const validDay = typeof currentDay === 'number' && Number.isFinite(currentDay) && currentDay >= 1
        ? Math.floor(currentDay)
        : 1;
      st.lastLevelUpDay = validDay;
    }

    return { awarded: true, xpAdded, leveledUp, prevLevel, nextLevel };
  }

  function buildTrainingPreview(st, helpers) {
    if (!st || !helpers) return null;
    const rawLevel = typeof st.level === 'number' && Number.isFinite(st.level) ? st.level : 1;
    const currentLevel = Math.max(1, Math.min(STAFF_MAX_LEVEL, Math.floor(rawLevel)));
    if (currentLevel >= STAFF_MAX_LEVEL) return null;
    const nextLevel = currentLevel + 1;
    const trainingCost = helpers.staffUpgradeCost(st.role, currentLevel);
    const currentMarketWage = helpers.staffMarketWage(st);
    const nextMarketWage = helpers.staffMarketWage({ ...st, level: nextLevel });
    const hasCustomWage = typeof st.customWage === 'number' && Number.isFinite(st.customWage) && st.customWage > 0;
    const currentEffectiveWage = helpers.staffEffectiveWage(st);
    const customWagePreservedValue = hasCustomWage ? Math.round(st.customWage) : null;
    return {
      currentLevel,
      nextLevel,
      trainingCost,
      currentMarketWage,
      nextMarketWage,
      marketWageDelta: nextMarketWage - currentMarketWage,
      hasCustomWage,
      currentEffectiveWage,
      customWagePreservedValue
    };
  }

  // ---------- 6. STAGE 7C: MORALE HISTORY, TENURE MILESTONES, PAY & RETENTION CLARITY ----------
  const MAX_MORALE_HISTORY = 7;
  const TENURE_MILESTONES = [7, 14, 30];

  function sanitizeMoraleHistory(raw) {
    if (!Array.isArray(raw)) return [];
    const byDay = new Map();
    for (const item of raw) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const dayNum = Number(item.day);
      const moraleNum = Number(item.morale);
      if (!Number.isFinite(dayNum) || !Number.isInteger(dayNum) || dayNum < 1) continue;
      if (!Number.isFinite(moraleNum)) continue;
      const clampedMorale = Math.max(0, Math.min(100, Math.round(moraleNum)));
      byDay.set(dayNum, { day: dayNum, morale: clampedMorale });
    }
    const sorted = Array.from(byDay.values()).sort((a, b) => a.day - b.day);
    return sorted.length > MAX_MORALE_HISTORY ? sorted.slice(-MAX_MORALE_HISTORY) : sorted;
  }

  function recordMoraleHistorySample(st, completedDay, moraleValue) {
    if (!st || typeof st !== 'object') return [];
    const safeDay = typeof completedDay === 'number' && Number.isFinite(completedDay) && completedDay >= 1
      ? Math.floor(completedDay)
      : 1;
    const safeMorale = typeof moraleValue === 'number' && Number.isFinite(moraleValue)
      ? Math.max(0, Math.min(100, Math.round(moraleValue)))
      : 80;
    const existing = sanitizeMoraleHistory(st.moraleHistory);
    const byDay = new Map(existing.map((e) => [e.day, e]));
    byDay.set(safeDay, { day: safeDay, morale: safeMorale });
    const next = Array.from(byDay.values()).sort((a, b) => a.day - b.day).slice(-MAX_MORALE_HISTORY);
    st.moraleHistory = next;
    return next;
  }

  function getMoraleTrend(st) {
    const samples = sanitizeMoraleHistory(st && st.moraleHistory);
    const bars = samples.map((s) => ({
      day: s.day,
      morale: s.morale,
      cls: getMoraleState(s.morale).cls
    }));
    if (samples.length < 2) {
      return {
        direction: 'TRACKING',
        label: samples.length === 1 ? '1d Logged' : 'Tracking',
        arrow: '•',
        cls: 'sky',
        delta: 0,
        sampleCount: samples.length,
        samples,
        bars,
        summary: samples.length === 1
          ? `Day ${samples[0].day}: ${samples[0].morale}% (trend builds after 2+ days)`
          : 'Daily morale trend starts after the next day rollover'
      };
    }
    const first = samples[0];
    const last = samples[samples.length - 1];
    const prev = samples[samples.length - 2];
    const delta = last.morale - first.morale;
    const recentDelta = last.morale - prev.morale;
    const signedDelta = `${delta >= 0 ? '+' : ''}${delta}`;
    if (delta >= 4 || (delta >= 2 && recentDelta >= 3)) {
      return {
        direction: 'IMPROVING',
        label: `Improving (${signedDelta})`,
        arrow: '↗',
        cls: 'green',
        delta,
        sampleCount: samples.length,
        samples,
        bars,
        summary: `Improving ${signedDelta} pts over ${samples.length}d (${first.morale}% → ${last.morale}%)`
      };
    }
    if (delta <= -4 || (delta <= -2 && recentDelta <= -3)) {
      return {
        direction: 'DECLINING',
        label: `Declining (${signedDelta})`,
        arrow: '↘',
        cls: 'coral',
        delta,
        sampleCount: samples.length,
        samples,
        bars,
        summary: `Declining ${signedDelta} pts over ${samples.length}d (${first.morale}% → ${last.morale}%)`
      };
    }
    return {
      direction: 'STABLE',
      label: 'Stable',
      arrow: '→',
      cls: 'sky',
      delta,
      sampleCount: samples.length,
      samples,
      bars,
      summary: `Stable (${signedDelta} pts over ${samples.length}d)`
    };
  }

  function getTenureInfo(st, currentDay) {
    const safeDay = typeof currentDay === 'number' && Number.isFinite(currentDay) && currentDay >= 1
      ? Math.floor(currentDay)
      : 1;
    const rawHired = st && typeof st.hiredDay === 'number' && Number.isFinite(st.hiredDay) && Number.isInteger(st.hiredDay) && st.hiredDay >= 1
      ? st.hiredDay
      : null;
    const uncertain = rawHired === null
      ? true
      : (typeof st.hiredDayUncertain === 'boolean'
        ? st.hiredDayUncertain
        : rawHired <= 1);
    if (uncertain) {
      return {
        uncertain: true,
        hiredDay: rawHired,
        completedDays: null,
        achievedMilestones: [],
        highestMilestone: null,
        nextMilestone: null,
        daysUntilNext: null,
        justReachedMilestone: null,
        durationLabel: 'Hire date unverified (legacy)',
        milestoneBadge: 'Legacy record',
        milestoneCls: 'sky',
        nextLabel: 'Milestones require a verified hire date'
      };
    }
    const completedDays = Math.max(0, safeDay - rawHired);
    const achievedMilestones = TENURE_MILESTONES.filter((m) => completedDays >= m);
    const highestMilestone = achievedMilestones.length > 0 ? achievedMilestones[achievedMilestones.length - 1] : null;
    const nextMilestone = TENURE_MILESTONES.find((m) => m > completedDays) ?? null;
    const daysUntilNext = nextMilestone !== null ? (nextMilestone - completedDays) : 0;
    const justReachedMilestone = TENURE_MILESTONES.includes(completedDays) ? completedDays : null;

    const durationLabel = completedDays === 0
      ? 'Hired today (0d completed)'
      : completedDays === 1
        ? '1 completed day'
        : `${completedDays} completed days`;

    let milestoneBadge;
    let milestoneCls;
    if (justReachedMilestone !== null) {
      milestoneBadge = `Reached ${justReachedMilestone}-Day Milestone`;
      milestoneCls = 'gold';
    } else if (highestMilestone !== null) {
      milestoneBadge = `${highestMilestone}-Day Milestone`;
      milestoneCls = 'green';
    } else {
      milestoneBadge = `Next: ${nextMilestone}-Day (${daysUntilNext}d left)`;
      milestoneCls = 'sky';
    }

    const nextLabel = nextMilestone !== null
      ? `Next: ${nextMilestone}d (${daysUntilNext}d left)`
      : '30d milestone achieved';

    return {
      uncertain: false,
      hiredDay: rawHired,
      completedDays,
      achievedMilestones,
      highestMilestone,
      nextMilestone,
      daysUntilNext,
      justReachedMilestone,
      durationLabel,
      milestoneBadge,
      milestoneCls,
      nextLabel
    };
  }

  function getPaySatisfactionSummary(st, helpers) {
    if (!st || !helpers) return null;
    const market = helpers.staffMarketWage(st);
    const effective = helpers.staffEffectiveWage(st);
    const hasCustomWage = typeof st.customWage === 'number' && Number.isFinite(st.customWage) && st.customWage > 0;
    const diff = effective - market;
    const ratio = effective / Math.max(1, market);

    let band;
    let shortLabel;
    let cls;
    let moraleNote;
    if (ratio < 0.72) {
      band = 'SEVERELY_BELOW';
      shortLabel = 'Well Below Market';
      cls = 'coral';
      moraleNote = 'Severely below market pay is strongly reducing daily morale.';
    } else if (ratio < 0.85) {
      band = 'BELOW';
      shortLabel = 'Below Market';
      cls = 'coral';
      moraleNote = 'Below-market pay is lowering daily morale.';
    } else if (ratio < 0.98) {
      band = 'NEAR_BELOW';
      shortLabel = 'Near Market';
      cls = 'sky';
      moraleNote = 'Slightly under market reference; pay impact is mild.';
    } else if (ratio <= 1.15) {
      band = 'AT_MARKET';
      shortLabel = 'At Market';
      cls = 'green';
      moraleNote = 'Near market reference — supports steady morale.';
    } else {
      band = 'ABOVE';
      shortLabel = 'Above Market';
      cls = 'gold';
      moraleNote = 'Above-market pay is boosting daily morale.';
    }

    const wageKind = hasCustomWage ? 'Custom' : 'Market';
    let comparisonText;
    if (diff === 0) {
      comparisonText = hasCustomWage
        ? `Custom $${effective}/day • Matches $${market}/day market`
        : `Standard $${effective}/day • Matches market`;
    } else if (diff < 0) {
      comparisonText = `${wageKind} $${effective}/day • $${Math.abs(diff)} below $${market}/day market`;
    } else {
      comparisonText = `${wageKind} $${effective}/day • +$${diff} above $${market}/day market`;
    }

    const declinesCount = Math.max(0, Math.floor(Number(st.payRequestDeclines) || 0));
    const pendingReq = st.pendingPayRequest && typeof st.pendingPayRequest === 'object'
      ? {
        currentWage: effective,
        requestedWage: Math.max(effective + 1, Math.round(Number(st.pendingPayRequest.requestedWage) || (effective + 1))),
        marketWage: market,
        createdDay: Math.max(1, Math.floor(Number(st.pendingPayRequest.createdDay) || 1)),
        reason: String(st.pendingPayRequest.reason || '')
      }
      : null;

    const declinedNote = !pendingReq && declinesCount > 0
      ? (declinesCount === 1 ? '1 prior raise request declined' : `${declinesCount} prior raise requests declined`)
      : null;

    return {
      effective,
      market,
      diff,
      ratio,
      hasCustomWage,
      band,
      shortLabel,
      cls,
      moraleNote,
      comparisonText,
      pendingRequest: pendingReq,
      declinesCount,
      declinedNote
    };
  }

  function getResignationGuidance(st, currentDay, helpers) {
    if (!st || typeof st !== 'object') {
      return { state: 'NONE', active: false, cls: '', title: '', drivers: [], actions: [], recoveryNote: '', lastMeasuredDay: null, factorsStale: false };
    }
    const morale = Math.max(0, Math.min(100, Math.round(typeof st.morale === 'number' && Number.isFinite(st.morale) ? st.morale : 78)));
    const warningDay = Math.max(0, Math.floor(Number(st.resignationWarningDay) || 0));
    const safeDay = typeof currentDay === 'number' && Number.isFinite(currentDay) && currentDay >= 1 ? Math.floor(currentDay) : 1;
    const paySummary = helpers ? getPaySatisfactionSummary(st, helpers) : null;
    const history = sanitizeMoraleHistory(st.moraleHistory);
    const lastMeasuredDay = history.length > 0 ? history[history.length - 1].day : null;
    const factorsStale = lastMeasuredDay !== null && (safeDay - lastMeasuredDay) > 1;

    let state = 'NONE';
    let cls = '';
    let title = '';
    let recoveryNote = '';

    if (warningDay > 0 && morale < 20) {
      state = 'WARNING_CRITICAL';
      cls = 'warning';
      title = `⚠ Resignation Warning (Day ${warningDay}) • Critical (${morale}%)`;
      recoveryNote = 'Recovering morale to 30%+ (or approving a raise request) prevents resignation.';
    } else if (warningDay > 0 && morale < 30) {
      state = 'WARNING_RECOVERING';
      cls = 'recovery';
      title = `⏳ Fragile Recovery (Day ${warningDay} Warning Active • ${morale}%)`;
      recoveryNote = 'Morale is improving but remains fragile below 30%. Reach 30%+ to clear resignation risk.';
    } else if (warningDay > 0) {
      state = 'WARNING_RECOVERING';
      cls = 'recovery';
      title = `⏳ Recovering (Day ${warningDay} Warning • ${morale}%)`;
      recoveryNote = 'Morale reached 30%+ — warning will clear automatically on the next day rollover.';
    } else if (morale < 20) {
      state = 'AT_RISK';
      cls = 'warning';
      title = `⚠ Critical Morale (${morale}%) • Warning Risk`;
      recoveryNote = 'Sustained critical morale triggers a resignation warning. Raising morale to 30%+ keeps retention safe.';
    }

    const drivers = [];
    const actions = [];
    const pushAction = (a) => { if (a && !actions.includes(a)) actions.push(a); };

    if (paySummary && (paySummary.band === 'SEVERELY_BELOW' || paySummary.band === 'BELOW')) {
      drivers.push(paySummary.comparisonText);
      pushAction(`Raise daily wage toward market ($${paySummary.market}/day)`);
    }

    const rawFactors = Array.isArray(st.lastMoraleFactors) ? st.lastMoraleFactors : [];
    for (const rawLabel of rawFactors) {
      if (typeof rawLabel !== 'string' || !rawLabel.trim()) continue;
      const lower = rawLabel.toLowerCase();
      // Skip positive factors
      if (lower.includes('generous pay') || lower.includes('thriving mega-park')) continue;
      // Suppress stale pay complaints if live wage has already been raised near/at market
      const isPayFactor = lower.includes('underpaid') || lower.includes('below market pay') || lower.includes('without competitive pay');
      if (isPayFactor && paySummary && paySummary.ratio >= 0.95) continue;
      if (isPayFactor && drivers.length > 0 && paySummary && (paySummary.band === 'SEVERELY_BELOW' || paySummary.band === 'BELOW')) continue;

      if (!drivers.includes(rawLabel)) drivers.push(rawLabel);

      if (isPayFactor) {
        pushAction(paySummary ? `Raise daily wage toward market ($${paySummary.market}/day)` : 'Adjust daily wage');
      } else if (lower.includes('litter') || lower.includes('messy') || lower.includes('cleanup')) {
        pushAction('Reduce park litter or hire cleanup backup');
      } else if (lower.includes('repair') || lower.includes('maintenance') || lower.includes('broken')) {
        pushAction('Repair damaged attractions or assign a Ranger to Repairs');
      } else if (lower.includes('crowd') || lower.includes('queue') || lower.includes('unstaffed') || lower.includes('workload') || lower.includes('staffing')) {
        pushAction('Hire additional staff to reduce shift workload');
      } else if (lower.includes('unhappy visitors')) {
        pushAction('Improve park upkeep and guest satisfaction');
      } else if (lower.includes('weather')) {
        pushAction('Offset harsh weather strain with fair pay or lighter workload');
      }
    }

    if (state !== 'NONE' && actions.length === 0) {
      pushAction('Improve park conditions, ease workload, or raise daily pay');
    }

    return {
      state,
      active: state !== 'NONE',
      cls,
      title,
      drivers: drivers.slice(0, 2),
      actions: actions.slice(0, 2),
      recoveryNote,
      lastMeasuredDay,
      factorsStale
    };
  }

  B.StaffSystem = {
    MORALE_TIERS,
    PERSONALITIES,
    PERSONALITY_IDS,
    DIALOGUE_LIBRARY,
    STAFF_XP_THRESHOLDS,
    STAFF_MAX_LEVEL,
    STAFF_MAX_XP,
    STAFF_JOB_XP,
    MAX_MORALE_HISTORY,
    TENURE_MILESTONES,
    getMoraleState,
    assignPersonality,
    getPersonality,
    selectDialogueLine,
    computeParkSnapshot,
    evaluateEmployeeMoraleFactors,
    processDailyStaffUpdate,
    resolvePayRequest,
    sanitizeXpValue,
    sanitizeJobCount,
    sanitizeLastLevelUpDay,
    getLevelForXp,
    getXpForJob,
    getXpProgress,
    awardWorkXp,
    buildTrainingPreview,
    sanitizeMoraleHistory,
    recordMoraleHistorySample,
    getMoraleTrend,
    getTenureInfo,
    getPaySatisfactionSummary,
    getResignationGuidance
  };
})();
