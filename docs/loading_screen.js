(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  const MIN_DURATION_MS = 6000;
  const MAX_DURATION_MS = 8000;
  const MESSAGE_INTERVAL_MS = 2000;
  const MESSAGE_FADE_MS = 190;
  const FADE_OUT_MS = 320;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const LOADING_MESSAGES = Object.freeze([
    'Fluffing the lawn for zoomies…',
    'Testing tennis ball bounce physics…',
    'Checking fence posts for sniff-worthiness…',
    'Refilling the complimentary water bowls…',
    'Negotiating treat budgets with the squirrels…',
    'Sweeping stray paw prints off the walkways…',
    'Calibrating tail-wag aerodynamics…',
    'Polishing the brass fire hydrants…',
    'Briefing park staff on belly-rub etiquette…',
    'Unknotting leashes at the front gate…',
    'Inspecting agility tunnels for hidden naps…',
    'Measuring optimal frisbee launch angles…',
    'Counting squeakers in the toy bin…',
    'Checking splash pad water temperature…',
    'Waking up the sleepy golden retrievers…',
    'Stocking pup-cup napkins at the cafe…',
    'Double-checking every paddock gate latch…',
    'Teaching pigeons to stay off the slide…',
    'Arranging benches for maximum sunshine…',
    'Flattening freshly dug mystery holes…',
    'Sorting biscuits by crunchiness…',
    'Testing puppy carousel top speed…',
    'Checking weather forecast for mud puddles…',
    'Polishing BarkCam lenses for good-boy closeups…',
    'Updating the VIP (Very Important Pup) guest list…',
    'Reviewing blueprints with the head Barkitect…',
    'Straightening the welcome sign at the entrance…',
    'Verifying grass softness on a 5-paw scale…',
    'Training squirrels to respect park boundaries…',
    'Balancing park finances and treat expenses…',
    'Warming up the sunny meadow breeze…',
    'Making sure every pup gets a warm welcome…'
  ]);

  const INIT_STAGE_WEIGHTS = Object.freeze({
    save: 0.22,
    world: 0.20,
    graphics: 0.26,
    systems: 0.18,
    ready: 0.14
  });

  const STAGE_LABEL_MILESTONES = Object.freeze([
    { minPct: 0, key: 'save', label: 'Loading saved park data…' },
    { minPct: 22, key: 'world', label: 'Building park pathways & enclosures…' },
    { minPct: 44, key: 'graphics', label: 'Preparing 3D park graphics…' },
    { minPct: 68, key: 'systems', label: 'Starting park management systems…' },
    { minPct: 86, key: 'ready', label: 'Finalizing park scene…' }
  ]);

  // Title screen displays only BARKITECT (single heroic centered row)
  const TITLE_ROWS = Object.freeze(['BARKITECT']);

  function buildLetterSlots() {
    const slots = [];
    const tileW = 64;
    const tileGap = 11;
    const step = tileW + tileGap;
    const centerX = 468;

    const row1 = TITLE_ROWS[0];
    const r1StartX = centerX - ((row1.length - 1) * step) / 2;
    for (let i = 0; i < row1.length; i++) {
      slots.push({
        index: slots.length,
        row: 0,
        col: i,
        char: row1[i],
        x: Math.round(r1StartX + i * step),
        y: 112,
        accent: i % 2 === 0 ? 'gold' : 'cream'
      });
    }
    return slots;
  }

  function easeInOutCubic(t) {
    const c = Math.max(0, Math.min(1, t));
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }

  function easeOutBack(t) {
    const c = Math.max(0, Math.min(1, t));
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
  }

  function pickRandomMinDurationMs(rng) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    const r = Math.max(0, Math.min(0.999999, Number(fn()) || 0));
    return Math.round(MIN_DURATION_MS + r * (MAX_DURATION_MS - MIN_DURATION_MS));
  }

  function createMessageDeck(rng) {
    const fn = typeof rng === 'function' ? rng : Math.random;
    let queue = [];
    let lastMsg = null;

    function refill() {
      const copy = LOADING_MESSAGES.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.max(0, Math.min(0.999999, Number(fn()) || 0)) * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      if (lastMsg && copy.length > 1 && copy[0] === lastMsg) {
        const swapIdx = 1 + Math.floor(Math.max(0, Math.min(0.999999, Number(fn()) || 0)) * (copy.length - 1));
        const tmp = copy[0];
        copy[0] = copy[swapIdx];
        copy[swapIdx] = tmp;
      }
      queue = copy;
    }

    return {
      next() {
        if (queue.length === 0) refill();
        const msg = queue.shift();
        lastMsg = msg;
        return msg;
      },
      reset() {
        queue = [];
        lastMsg = null;
      }
    };
  }

  function createSvgEl(tag, attrs) {
    if (typeof document.createElementNS !== 'function') return null;
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs && el && typeof el.setAttribute === 'function') {
      for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, String(v));
      }
    }
    return el;
  }

  function setAttr(el, name, val) {
    if (el && typeof el.setAttribute === 'function') {
      el.setAttribute(name, String(val));
    }
  }

  function createController() {
    const slots = buildLetterSlots();

    // Runtime state (single-instance per page load)
    let active = false;
    let hasCompletedFreshLaunch = false;
    let startedAt = 0;
    let minDurationMs = 7000;
    let buildDurationMs = 5040;
    let celebrationDurationMs = 1960;
    let initComplete = false;
    let initFailed = false;
    let dismissalScheduled = false;
    let completedStages = new Set();
    let lastProgressPct = 0;

    // Timers / RAF / listeners to guarantee zero leaks on cleanup
    let rafId = null;
    let messageIntervalId = null;
    let messageFadeTimerId = null;
    let fadeOutTimerId = null;
    let retryClickHandler = null;
    let onRetryCallback = null;
    let onFinishCallback = null;

    // Injectable helpers for deterministic testing
    let nowFn = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    let rngFn = () => Math.random();

    // DOM handles
    let overlayEl = null;
    let progressBarFillEl = null;
    let progressTrackEl = null;
    let progressPctEl = null;
    let stageLabelEl = null;
    let messageEl = null;
    let errorPanelEl = null;
    let errorTextEl = null;
    let retryBtnEl = null;
    let lettersLayerEl = null;
    let dogGroupEl = null;
    let dogBodyEl = null;
    let dogHeadEl = null;
    let dogTailEl = null;
    let dogLegFL = null;
    let dogLegFR = null;
    let dogLegBL = null;
    let dogLegBR = null;
    let dogCarryGroupEl = null;
    let dogCarryLetterEl = null;
    let dogHappyEyesEl = null;
    let dogBlinkEyelidsEl = null;
    let dogShadowEl = null;
    let sparklesGroupEl = null;
    let letterEls = [];

    // Observable animation & message state for diagnostics and QA
    let messageDeck = null;
    let shownMessages = [];
    let currentMessage = '';
    const animState = {
      phase: 'idle', // 'building' | 'celebrating' | 'idle'
      placedCount: 0,
      placedRow1: '',
      placedTitle: '',
      carryingChar: null,
      dogX: 118,
      dogY: 224,
      dogFacing: 1,
      tailAngle: 0,
      legSwingDeg: 0,
      sparklesVisible: false,
      letterPositions: slots.map((s) => ({
        char: s.char,
        row: s.row,
        x: 118,
        y: 224,
        targetX: s.x,
        targetY: s.y,
        status: 'waiting'
      }))
    };

    function bindDom() {
      overlayEl = document.getElementById('launch-loading-screen');
      progressBarFillEl = document.getElementById('loading-progress-fill');
      progressTrackEl = document.getElementById('loading-progress-track');
      progressPctEl = document.getElementById('loading-progress-pct');
      stageLabelEl = document.getElementById('loading-stage-label');
      messageEl = document.getElementById('loading-humor-message');
      errorPanelEl = document.getElementById('loading-error-panel');
      errorTextEl = document.getElementById('loading-error-text');
      retryBtnEl = document.getElementById('loading-retry-btn');
      lettersLayerEl = document.getElementById('loading-letters-layer');
      dogGroupEl = document.getElementById('loading-dog-mascot');
      dogBodyEl = document.getElementById('loading-dog-body');
      dogHeadEl = document.getElementById('loading-dog-head');
      dogTailEl = document.getElementById('loading-dog-tail');
      dogLegFL = document.getElementById('loading-dog-leg-fl');
      dogLegFR = document.getElementById('loading-dog-leg-fr');
      dogLegBL = document.getElementById('loading-dog-leg-bl');
      dogLegBR = document.getElementById('loading-dog-leg-br');
      dogCarryGroupEl = document.getElementById('loading-dog-carry');
      dogCarryLetterEl = document.getElementById('loading-dog-carry-char');
      dogHappyEyesEl = document.getElementById('loading-dog-eyes-happy');
      dogBlinkEyelidsEl = document.getElementById('loading-dog-eyelids-blink');
      dogShadowEl = document.getElementById('loading-dog-shadow');
      sparklesGroupEl = document.getElementById('loading-celebration-sparkles');
    }

    function buildLetterDomNodes() {
      letterEls = [];
      if (!lettersLayerEl) return;
      while (lettersLayerEl.firstChild) {
        lettersLayerEl.removeChild(lettersLayerEl.firstChild);
      }

      for (const slot of slots) {
        const g = createSvgEl('g', {
          class: `loading-letter-tile tile-${slot.accent}`,
          'data-letter': slot.char,
          'data-row': slot.row,
          opacity: '0',
          transform: `translate(${slot.x}, ${slot.y}) scale(0.4)`
        });
        if (!g) {
          letterEls.push(null);
          continue;
        }

        // Crisp cel-shaded wooden/gold architectural tile matching the icon's bold #3a190a ink style
        const shadow = createSvgEl('rect', {
          x: '-30',
          y: '-28',
          width: '60',
          height: '62',
          rx: '13',
          fill: 'rgba(12, 24, 38, 0.52)',
          transform: 'translate(2, 6)'
        });
        const card = createSvgEl('rect', {
          x: '-31',
          y: '-31',
          width: '62',
          height: '62',
          rx: '13',
          fill: slot.accent === 'gold' ? '#ffd038' : '#f8c34c',
          stroke: '#3a190a',
          'stroke-width': '3'
        });
        // Hard-edged cel-shading top highlight band
        const topHighlight = createSvgEl('path', {
          d: 'M -23 -27 L 23 -27 Q 27 -27 27 -21 L 27 -13 Q 0 -17 -27 -13 L -27 -21 Q -27 -27 -23 -27 Z',
          fill: '#fff3a1'
        });
        // Hard-edged cel-shading bottom shadow lip
        const bottomShadow = createSvgEl('path', {
          d: 'M -28 16 Q 0 21 28 16 L 28 22 Q 28 28 22 28 L -22 28 Q -28 28 -28 22 Z',
          fill: '#d9881a'
        });
        const text = createSvgEl('text', {
          x: '0',
          y: '13',
          'text-anchor': 'middle',
          class: 'loading-tile-char',
          fill: '#3a190a'
        });
        if (text) text.textContent = slot.char;

        if (shadow) g.appendChild(shadow);
        if (card) g.appendChild(card);
        if (topHighlight) g.appendChild(topHighlight);
        if (bottomShadow) g.appendChild(bottomShadow);
        if (text) g.appendChild(text);

        lettersLayerEl.appendChild(g);
        letterEls.push(g);
      }
    }

    function clearAllTimersAndRaf() {
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      rafId = null;
      if (messageIntervalId !== null) {
        clearInterval(messageIntervalId);
        messageIntervalId = null;
      }
      if (messageFadeTimerId !== null) {
        clearTimeout(messageFadeTimerId);
        messageFadeTimerId = null;
      }
      if (fadeOutTimerId !== null) {
        clearTimeout(fadeOutTimerId);
        fadeOutTimerId = null;
      }
      if (retryBtnEl && retryClickHandler) {
        retryBtnEl.removeEventListener('click', retryClickHandler);
        retryClickHandler = null;
      }
    }

    function showNextMessage(immediate) {
      if (!messageDeck) messageDeck = createMessageDeck(rngFn);
      const nextMsg = messageDeck.next();
      currentMessage = nextMsg;
      shownMessages.push(nextMsg);
      if (!messageEl) return;

      if (immediate) {
        messageEl.textContent = nextMsg;
        messageEl.classList.remove('is-fading');
        return;
      }
      messageEl.classList.add('is-fading');
      if (messageFadeTimerId !== null) clearTimeout(messageFadeTimerId);
      messageFadeTimerId = setTimeout(() => {
        messageFadeTimerId = null;
        if (!active || !messageEl) return;
        messageEl.textContent = nextMsg;
        messageEl.classList.remove('is-fading');
      }, MESSAGE_FADE_MS);
    }

    function computeInitRatio() {
      let sum = 0;
      for (const key of completedStages) {
        sum += INIT_STAGE_WEIGHTS[key] || 0;
      }
      return Math.max(0, Math.min(1, sum));
    }

    function computeVisualProgressPct(elapsedMs) {
      if (initFailed) return Math.min(92, lastProgressPct);
      const safeMinMs = Math.max(1, minDurationMs);
      const timeRatio = Math.max(0, Math.min(1, elapsedMs / safeMinMs));
      const initRatio = computeInitRatio();

      // Smooth visual pacing envelope tied to elapsed launch time and letter-building progress
      // so fast initialization never jumps abruptly from 4% straight to 68% on frame 1.
      const easedTime = 1 - Math.pow(1 - timeRatio, 1.35);
      const letterProgress = Math.max(0, Math.min(1, elapsedMs / Math.max(1, buildDurationMs)));
      const pacedRatio = 0.05 + (easedTime * 0.65 + letterProgress * 0.35) * 0.93;

      // Strictly never reach 100% until BOTH initialization is complete AND minimum display time elapsed
      if (!initComplete) {
        // Real initialization ceiling: stay honest when startup is slow or waiting on a stage
        const initCeiling = Math.min(0.92, 0.14 + initRatio * 0.78);
        const raw = Math.round(Math.min(pacedRatio, initCeiling) * 100);
        return Math.max(lastProgressPct, Math.min(92, raw));
      }
      if (elapsedMs < minDurationMs) {
        const raw = Math.round(pacedRatio * 100);
        return Math.max(lastProgressPct, Math.min(98, raw));
      }
      return 100;
    }

    function resolvePacedStageLabel(pct) {
      if (pct >= 100) return 'Park ready!';
      let chosen = STAGE_LABEL_MILESTONES[0].label;
      for (let i = 0; i < STAGE_LABEL_MILESTONES.length; i++) {
        const m = STAGE_LABEL_MILESTONES[i];
        if (pct >= m.minPct && (completedStages.has(m.key) || initComplete)) {
          chosen = m.label;
        }
      }
      return chosen;
    }

    function updateProgressUi(pct, label) {
      lastProgressPct = pct;
      if (progressBarFillEl && progressBarFillEl.style) {
        progressBarFillEl.style.width = `${pct}%`;
      }
      if (progressTrackEl) {
        setAttr(progressTrackEl, 'aria-valuenow', pct);
      }
      if (progressPctEl) {
        progressPctEl.textContent = `${pct}%`;
      }
      if (label && stageLabelEl) {
        stageLabelEl.textContent = label;
      }
    }

    function updateDogAndTitleFrame(elapsedMs) {
      const totalLetters = slots.length;
      const perLetterMs = buildDurationMs / totalLetters;
      const dockX = 118;
      const dockY = 232;
      const celebrateX = 468;
      const celebrateY = 232;

      if (elapsedMs < buildDurationMs) {
        animState.phase = 'building';
        animState.sparklesVisible = false;
        const activeIdx = Math.min(totalLetters - 1, Math.floor(elapsedMs / perLetterMs));
        const localT = (elapsedMs - activeIdx * perLetterMs) / perLetterMs;
        const activeSlot = slots[activeIdx];

        // Sub-phases per letter:
        // 0.00 - 0.64: dog trots cheerfully carrying tile from supply dock -> slot
        // 0.64 - 0.80: dog pops tile cleanly into place
        // 0.80 - 1.00: dog trots back to supply dock (or trots to center celebration spot on final letter)
        let dogX = dockX;
        let dogY = dockY;
        let facing = 1;
        let carrying = false;
        let trotSpeed = 1;

        let strideAmp = 1;
        if (localT < 0.64) {
          const moveT = easeInOutCubic(localT / 0.64);
          dogX = dockX + (activeSlot.x - 10 - dockX) * moveT;
          dogY = dockY - Math.sin(moveT * Math.PI) * 8;
          facing = 1;
          carrying = true;
          trotSpeed = 1.15;
          // Gently ramp stride in/out at dock pickup and slot arrival
          strideAmp = Math.sin(Math.min(1, localT / 0.64) * Math.PI * 0.85 + 0.15);
        } else if (localT < 0.80) {
          const placeT = (localT - 0.64) / 0.16;
          dogX = activeSlot.x - 10;
          dogY = dockY - Math.sin(placeT * Math.PI) * 12;
          facing = 1;
          carrying = false;
          trotSpeed = 0.25;
          strideAmp = 0.18;
        } else {
          const retT = easeInOutCubic((localT - 0.80) / 0.20);
          if (activeIdx === totalLetters - 1) {
            dogX = (activeSlot.x - 10) + (celebrateX - (activeSlot.x - 10)) * retT;
            dogY = dockY + (celebrateY - dockY) * retT;
            // Face travel direction while walking back to center, easing smoothly into seated pose
            facing = (celebrateX >= activeSlot.x - 10) ? 1 : -1;
            strideAmp = Math.max(0, 1 - retT);
          } else {
            dogX = (activeSlot.x - 10) + (dockX - (activeSlot.x - 10)) * retT;
            dogY = dockY;
            facing = -1;
            strideAmp = Math.sin(retT * Math.PI * 0.85 + 0.15);
          }
          carrying = false;
          trotSpeed = 1.3;
        }

        const walkPhase = (elapsedMs / 1000) * 14.5 * Math.max(0.85, trotSpeed);
        const stride = Math.sin(walkPhase) * strideAmp;
        const bob = Math.abs(Math.cos(walkPhase)) * (strideAmp > 0.3 ? 5.5 * strideAmp : 1.2);
        const tailAngle = Math.sin((elapsedMs / 1000) * 13) * 15;

        animState.dogX = Math.round(dogX);
        animState.dogY = Math.round(dogY - bob);
        animState.dogFacing = facing;
        animState.tailAngle = Math.round(tailAngle);
        animState.carryingChar = carrying ? activeSlot.char : null;

        let placedCount = 0;
        let r1 = '';

        for (let i = 0; i < totalLetters; i++) {
          const s = slots[i];
          const lp = animState.letterPositions[i];
          const el = letterEls[i];
          if (i < activeIdx) {
            lp.x = s.x;
            lp.y = s.y;
            lp.status = 'placed';
            placedCount++;
            r1 += s.char;
            if (el) {
              setAttr(el, 'opacity', '1');
              setAttr(el, 'transform', `translate(${s.x}, ${s.y}) scale(1)`);
            }
          } else if (i === activeIdx) {
            if (localT < 0.64) {
              const carryT = easeInOutCubic(localT / 0.64);
              const curX = dockX + 20 + (s.x - (dockX + 20)) * carryT;
              const curY = dockY - 56 + (s.y - (dockY - 56)) * carryT - Math.sin(carryT * Math.PI) * 26;
              lp.x = Math.round(curX);
              lp.y = Math.round(curY);
              lp.status = 'carrying';
              if (el) {
                setAttr(el, 'opacity', '1');
                setAttr(el, 'transform', `translate(${lp.x}, ${lp.y}) scale(0.84) rotate(${((1 - carryT) * -7).toFixed(1)})`);
              }
            } else {
              const settleT = Math.min(1, (localT - 0.64) / 0.24);
              const popScale = 0.84 + 0.16 * easeOutBack(settleT);
              lp.x = s.x;
              lp.y = s.y;
              lp.status = 'placed';
              placedCount++;
              r1 += s.char;
              if (el) {
                setAttr(el, 'opacity', '1');
                setAttr(el, 'transform', `translate(${s.x}, ${s.y}) scale(${popScale.toFixed(3)})`);
              }
            }
          } else {
            lp.x = dockX;
            lp.y = dockY;
            lp.status = 'waiting';
            if (el) {
              setAttr(el, 'opacity', '0');
            }
          }
        }

        animState.placedCount = placedCount;
        animState.placedRow1 = r1;
        animState.placedTitle = r1;

        applyDogTransform(dogX, dogY - bob, facing, stride, tailAngle, false, carrying ? activeSlot.char : null, strideAmp, bob);
      } else {
        // All 9 letters of BARKITECT placed! Proud seated icon pose + tail wag + sparkles, then calm idle
        const postMs = elapsedMs - buildDurationMs;
        const isCelebrating = postMs < celebrationDurationMs;
        animState.phase = isCelebrating ? 'celebrating' : 'idle';
        animState.placedCount = totalLetters;
        animState.placedRow1 = TITLE_ROWS[0];
        animState.placedTitle = TITLE_ROWS[0];
        animState.carryingChar = null;
        animState.sparklesVisible = isCelebrating;

        for (let i = 0; i < totalLetters; i++) {
          const s = slots[i];
          const lp = animState.letterPositions[i];
          lp.x = s.x;
          lp.y = s.y;
          lp.status = 'placed';
          const el = letterEls[i];
          if (el) {
            const wave = isCelebrating
              ? Math.sin((postMs / 1000) * 10 - i * 0.45) * 4 * (1 - postMs / celebrationDurationMs)
              : 0;
            setAttr(el, 'opacity', '1');
            setAttr(el, 'transform', `translate(${s.x}, ${(s.y + wave).toFixed(1)}) scale(1)`);
          }
        }

        const hop = isCelebrating
          ? Math.abs(Math.sin((postMs / 1000) * 10)) * 11 * (1 - (postMs / celebrationDurationMs) * 0.45)
          : Math.sin((postMs / 1000) * 2.6) * 1.4;
        const tailAngle = isCelebrating
          ? Math.sin((postMs / 1000) * 24) * 24
          : Math.sin((postMs / 1000) * 7.2) * 13;

        animState.dogX = celebrateX;
        animState.dogY = Math.round(celebrateY - hop);
        animState.dogFacing = 1; // Exact iconic seated front-3/4 orientation from the uploaded app icon
        animState.tailAngle = Math.round(tailAngle);

        applyDogTransform(celebrateX, celebrateY - hop, 1, 0, tailAngle, true, null, 0, hop);
      }

      if (sparklesGroupEl) {
        setAttr(sparklesGroupEl, 'opacity', animState.sparklesVisible ? '1' : '0');
      }
    }

    function applyDogTransform(x, y, facing, stride, tailAngle, proudSit, carryChar, strideAmp = 0, bobPx = 0) {
      // Official icon faces 3/4 LEFT (nose on left, tail on right):
      // - When walking RIGHT (facing > 0): flip horizontally (scaleX = -1) so nose leads forward toward the letter slot!
      // - When walking LEFT (facing < 0): scaleX = 1 so nose leads back toward the supply dock!
      // - When sitting proudly (proudSit): scaleX = 1 for the exact pixel-identical official icon pose!
      const scaleX = proudSit ? 1 : (facing > 0 ? -1 : 1);
      if (dogGroupEl) {
        setAttr(dogGroupEl, 'transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${scaleX}, 1)`);
      }
      if (dogTailEl) {
        setAttr(dogTailEl, 'transform', `rotate(${tailAngle.toFixed(1)} 36.3 8.9)`);
      }
      if (dogHeadEl) {
        const tilt = proudSit ? Math.sin(tailAngle * 0.08) * 3.2 : stride * 3.4;
        setAttr(dogHeadEl, 'transform', `rotate(${tilt.toFixed(1)} -4.0 -21.0)`);
      }
      if (dogBodyEl) {
        // Gentle forward walking lean toward Barkedore's nose (-deg in unflipped space); exact 0 deg when seated
        const lean = proudSit ? 0 : (-4.5 * strideAmp);
        setAttr(dogBodyEl, 'transform', `rotate(${lean.toFixed(1)} 1.0 47.3)`);
      }

      // Articulated icon-cutout stepping legs: opposite-phase front paws with vertical paw lift + hind push;
      // returns cleanly to exact 0 deg in proudSit so seated silhouette matches the official icon pixel-for-pixel!
      const legSwing = proudSit ? 0 : (stride * 22);
      const liftFL = proudSit ? 0 : Math.max(0, stride) * 3.6;
      const liftFR = proudSit ? 0 : Math.max(0, -stride) * 3.6;
      const hindSwing = proudSit ? 0 : (stride * 14);
      animState.legSwingDeg = Math.round(legSwing);

      if (dogLegFL) {
        setAttr(dogLegFL, 'transform', `translate(0, ${(-liftFL).toFixed(1)}) rotate(${legSwing.toFixed(1)} -14.1 12.6)`);
      }
      if (dogLegFR) {
        setAttr(dogLegFR, 'transform', `translate(0, ${(-liftFR).toFixed(1)}) rotate(${(-legSwing).toFixed(1)} 6.0 9.8)`);
      }
      if (dogLegBL) {
        setAttr(dogLegBL, 'transform', `rotate(${hindSwing.toFixed(1)} 26.8 15.9)`);
      }
      if (dogLegBR) {
        setAttr(dogLegBR, 'transform', `rotate(${(-hindSwing * 0.5).toFixed(1)} 16 26)`);
      }
      if (dogShadowEl) {
        const shadowRx = Math.max(30, 42 - Math.abs(bobPx) * 0.65);
        setAttr(dogShadowEl, 'rx', shadowRx.toFixed(1));
      }
      if (dogHappyEyesEl) {
        const showHappy = !!(proudSit && animState.sparklesVisible);
        setAttr(dogHappyEyesEl, 'opacity', showHappy ? '1' : '0');
        if (dogBlinkEyelidsEl) {
          setAttr(dogBlinkEyelidsEl, 'opacity', showHappy ? '0' : '1');
        }
      }
      if (dogCarryGroupEl) {
        setAttr(dogCarryGroupEl, 'opacity', carryChar ? '0.95' : '0');
      }
      if (dogCarryLetterEl && carryChar) {
        dogCarryLetterEl.textContent = carryChar;
      }
    }

    function maybeComplete(elapsedMs) {
      if (!active || initFailed || dismissalScheduled) return false;
      if (!initComplete || elapsedMs < minDurationMs) return false;

      dismissalScheduled = true;
      updateProgressUi(100, 'Park ready!');
      // Snap completed logo before reveal
      updateDogAndTitleFrame(Math.max(elapsedMs, buildDurationMs + 120));

      // Cancel active loading animation & message timers immediately before fade out
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (messageIntervalId !== null) {
        clearInterval(messageIntervalId);
        messageIntervalId = null;
      }
      if (messageFadeTimerId !== null) {
        clearTimeout(messageFadeTimerId);
        messageFadeTimerId = null;
      }

      if (overlayEl) {
        overlayEl.classList.add('is-exiting');
      }

      const finalizeReveal = () => {
        fadeOutTimerId = null;
        active = false;
        hasCompletedFreshLaunch = true;
        clearAllTimersAndRaf();
        if (overlayEl) {
          overlayEl.classList.add('hidden');
          overlayEl.classList.remove('is-exiting');
          setAttr(overlayEl, 'aria-hidden', 'true');
        }
        const cb = onFinishCallback;
        onFinishCallback = null;
        if (typeof cb === 'function') cb();
      };

      if (FADE_OUT_MS <= 0) {
        finalizeReveal();
      } else {
        fadeOutTimerId = setTimeout(finalizeReveal, FADE_OUT_MS);
      }
      return true;
    }

    function tickFrame() {
      if (!active || initFailed || dismissalScheduled) {
        rafId = null;
        return;
      }
      const elapsedMs = Math.max(0, nowFn() - startedAt);
      updateDogAndTitleFrame(elapsedMs);
      const pct = computeVisualProgressPct(elapsedMs);
      updateProgressUi(pct, resolvePacedStageLabel(pct));
      if (maybeComplete(elapsedMs)) return;

      if (typeof requestAnimationFrame === 'function') {
        rafId = requestAnimationFrame(tickFrame);
      }
    }

    return {
      MIN_DURATION_MS,
      MAX_DURATION_MS,
      MESSAGE_INTERVAL_MS,
      MESSAGES: LOADING_MESSAGES,
      TITLE_ROWS,
      pickRandomMinDurationMs,
      createMessageDeck,

      isActive() {
        return active;
      },

      hasCompleted() {
        return hasCompletedFreshLaunch;
      },

      getDiagnostics() {
        return {
          active,
          hasCompletedFreshLaunch,
          minDurationMs,
          buildDurationMs,
          celebrationDurationMs,
          initComplete,
          initFailed,
          dismissalScheduled,
          lastProgressPct,
          completedStages: Array.from(completedStages),
          currentMessage,
          shownMessages: shownMessages.slice(),
          hasActiveRaf: rafId !== null,
          hasMessageInterval: messageIntervalId !== null,
          hasFadeTimer: fadeOutTimerId !== null,
          animState: {
            phase: animState.phase,
            placedCount: animState.placedCount,
            placedRow1: animState.placedRow1,
            placedTitle: animState.placedTitle,
            carryingChar: animState.carryingChar,
            dogX: animState.dogX,
            dogY: animState.dogY,
            legSwingDeg: animState.legSwingDeg,
            sparklesVisible: animState.sparklesVisible,
            letterPositions: animState.letterPositions.map((p) => Object.assign({}, p))
          }
        };
      },

      start(options = {}) {
        // Never replay loading screen after fresh launch has already completed
        if (hasCompletedFreshLaunch && !options.forceRestartForTest) {
          return false;
        }
        if (active) {
          return false;
        }

        if (typeof options.nowFn === 'function') nowFn = options.nowFn;
        if (typeof options.rngFn === 'function') rngFn = options.rngFn;
        onFinishCallback = typeof options.onComplete === 'function' ? options.onComplete : null;
        onRetryCallback = typeof options.onRetry === 'function' ? options.onRetry : null;

        bindDom();
        clearAllTimersAndRaf();

        active = true;
        initComplete = false;
        initFailed = false;
        dismissalScheduled = false;
        completedStages = new Set();
        lastProgressPct = 0;
        shownMessages = [];
        messageDeck = createMessageDeck(rngFn);

        minDurationMs = typeof options.overrideMinDurationMs === 'number'
          ? Math.max(MIN_DURATION_MS, Math.min(MAX_DURATION_MS, Math.round(options.overrideMinDurationMs)))
          : pickRandomMinDurationMs(rngFn);

        // Scale Barkedore's letter-building choreography cleanly across the 6-8s launch window:
        // relaxed 4.5-5.5s letter build followed by a 1.5-2.2s proud celebration beat
        buildDurationMs = Math.max(4500, Math.min(5500, Math.round(minDurationMs * 0.72)));
        celebrationDurationMs = Math.min(2200, Math.max(1500, minDurationMs - buildDurationMs));
        startedAt = nowFn();

        buildLetterDomNodes();
        if (window.BarkitectViewport && typeof window.BarkitectViewport.scheduleSync === 'function') {
          window.BarkitectViewport.scheduleSync();
        }
        if (overlayEl) {
          overlayEl.classList.remove('hidden', 'is-exiting', 'has-error');
          setAttr(overlayEl, 'aria-hidden', 'false');
        }
        if (errorPanelEl) errorPanelEl.classList.add('hidden');
        updateProgressUi(4, 'Preparing Barkitect…');
        showNextMessage(true);
        updateDogAndTitleFrame(0);

        if (retryBtnEl) {
          retryClickHandler = () => {
            if (!initFailed) return;
            initFailed = false;
            initComplete = false;
            dismissalScheduled = false;
            completedStages = new Set();
            lastProgressPct = 4;
            startedAt = nowFn();
            if (overlayEl) overlayEl.classList.remove('has-error');
            if (errorPanelEl) errorPanelEl.classList.add('hidden');
            updateProgressUi(4, 'Retrying park startup…');
            showNextMessage(true);
            if (messageIntervalId === null) {
              messageIntervalId = setInterval(() => {
                if (active && !initFailed && !dismissalScheduled) showNextMessage(false);
              }, MESSAGE_INTERVAL_MS);
            }
            if (rafId === null && typeof requestAnimationFrame === 'function') {
              rafId = requestAnimationFrame(tickFrame);
            }
            if (typeof onRetryCallback === 'function') {
              onRetryCallback();
            }
          };
          retryBtnEl.addEventListener('click', retryClickHandler);
        }

        messageIntervalId = setInterval(() => {
          if (active && !initFailed && !dismissalScheduled) {
            showNextMessage(false);
          }
        }, MESSAGE_INTERVAL_MS);

        if (typeof requestAnimationFrame === 'function') {
          rafId = requestAnimationFrame(tickFrame);
        }
        return true;
      },

      markStageComplete(stageKey, stageLabel) {
        if (!active || initFailed) return;
        completedStages.add(stageKey);
        const elapsedMs = Math.max(0, nowFn() - startedAt);
        const pct = computeVisualProgressPct(elapsedMs);
        updateProgressUi(pct, elapsedMs > 250 ? (stageLabel || resolvePacedStageLabel(pct)) : resolvePacedStageLabel(pct));
      },

      markInitComplete() {
        if (!active || initFailed) return;
        for (const k of Object.keys(INIT_STAGE_WEIGHTS)) completedStages.add(k);
        initComplete = true;
        const elapsedMs = Math.max(0, nowFn() - startedAt);
        const pct = computeVisualProgressPct(elapsedMs);
        updateProgressUi(pct, elapsedMs >= minDurationMs ? 'Park ready!' : resolvePacedStageLabel(pct));
        maybeComplete(elapsedMs);
      },

      showError(errorMessage) {
        if (!active) return;
        initFailed = true;
        dismissalScheduled = false;
        if (rafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (messageIntervalId !== null) {
          clearInterval(messageIntervalId);
          messageIntervalId = null;
        }
        if (overlayEl) overlayEl.classList.add('has-error');
        if (errorPanelEl) errorPanelEl.classList.remove('hidden');
        if (errorTextEl) {
          errorTextEl.textContent = errorMessage || 'Something went wrong while preparing your park. Your saved data is safe—tap Retry to try again.';
        }
        if (stageLabelEl) {
          stageLabelEl.textContent = 'Startup paused — ready to retry';
        }
      },

      // Advance simulation frame manually (for headless/deterministic testing)
      stepForTest(elapsedMs) {
        if (!active || initFailed || dismissalScheduled) return;
        updateDogAndTitleFrame(elapsedMs);
        const pct = computeVisualProgressPct(elapsedMs);
        updateProgressUi(pct);
        maybeComplete(elapsedMs);
      },

      destroy() {
        active = false;
        dismissalScheduled = false;
        clearAllTimersAndRaf();
        if (overlayEl) {
          overlayEl.classList.add('hidden');
          overlayEl.classList.remove('is-exiting', 'has-error');
          setAttr(overlayEl, 'aria-hidden', 'true');
        }
      }
    };
  }

  B.LoadingScreen = createController();
})();
