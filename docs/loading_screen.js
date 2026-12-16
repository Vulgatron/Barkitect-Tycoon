(function () {
  const B = (window.Barkitect = window.Barkitect || {});

  const MIN_DURATION_MS = 2000;
  const MAX_DURATION_MS = 6000;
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

  const TITLE_ROWS = Object.freeze(['BARKITECT', 'TYCOON']);

  function buildLetterSlots() {
    const slots = [];
    const tileW = 56;
    const tileGap = 10;
    const step = tileW + tileGap;
    const centerX = 475;

    // Row 1: BARKITECT (9 letters)
    const row1 = TITLE_ROWS[0];
    const r1StartX = centerX - ((row1.length - 1) * step) / 2;
    for (let i = 0; i < row1.length; i++) {
      slots.push({
        index: slots.length,
        row: 0,
        col: i,
        char: row1[i],
        x: Math.round(r1StartX + i * step),
        y: 106,
        accent: i % 2 === 0 ? 'gold' : 'meadow'
      });
    }

    // Row 2: TYCOON (6 letters)
    const row2 = TITLE_ROWS[1];
    const r2StartX = centerX - ((row2.length - 1) * step) / 2;
    for (let i = 0; i < row2.length; i++) {
      slots.push({
        index: slots.length,
        row: 1,
        col: i,
        char: row2[i],
        x: Math.round(r2StartX + i * step),
        y: 184,
        accent: 'sky'
      });
    }
    return slots;
  }

  function easeOutCubic(t) {
    const c = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - c, 3);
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
    let minDurationMs = 3500;
    let buildDurationMs = 2400;
    let celebrationDurationMs = 780;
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
      placedRow2: '',
      carryingChar: null,
      dogX: 112,
      dogY: 238,
      dogFacing: 1,
      tailAngle: 0,
      sparklesVisible: false,
      letterPositions: slots.map((s) => ({
        char: s.char,
        row: s.row,
        x: 112,
        y: 238,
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

        // Blueprint drafting guide box (faint dashed slot waiting for letter)
        const shadow = createSvgEl('rect', {
          x: '-25',
          y: '-25',
          width: '50',
          height: '52',
          rx: '11',
          fill: 'rgba(5, 16, 11, 0.48)',
          transform: 'translate(0, 5)'
        });
        const card = createSvgEl('rect', {
          x: '-26',
          y: '-26',
          width: '52',
          height: '52',
          rx: '11',
          fill: slot.row === 0 ? 'url(#loadingTileGoldGrad)' : 'url(#loadingTileSkyGrad)',
          stroke: slot.row === 0 ? '#fde68a' : '#7dd3fc',
          'stroke-width': '2'
        });
        const innerTrim = createSvgEl('rect', {
          x: '-21',
          y: '-21',
          width: '42',
          height: '42',
          rx: '7',
          fill: 'none',
          stroke: 'rgba(255, 255, 255, 0.24)',
          'stroke-width': '1',
          'stroke-dasharray': '3 3'
        });
        const text = createSvgEl('text', {
          x: '0',
          y: '10',
          'text-anchor': 'middle',
          class: 'loading-tile-char',
          fill: slot.row === 0 ? '#1b2b1e' : '#082032'
        });
        if (text) text.textContent = slot.char;

        if (shadow) g.appendChild(shadow);
        if (card) g.appendChild(card);
        if (innerTrim) g.appendChild(innerTrim);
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
      const timeRatio = Math.max(0, Math.min(1, elapsedMs / Math.max(1, minDurationMs)));
      const initRatio = computeInitRatio();

      // Strictly never reach 100% until BOTH initialization is complete AND minimum display time elapsed
      if (!initComplete) {
        const raw = Math.round((initRatio * 0.76 + timeRatio * 0.16) * 100);
        return Math.max(lastProgressPct, Math.min(92, raw));
      }
      if (elapsedMs < minDurationMs) {
        const raw = Math.round((0.68 + timeRatio * 0.30) * 100);
        return Math.max(lastProgressPct, Math.min(98, raw));
      }
      return 100;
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
      const dockX = 104;
      const dockY = 236;
      const celebrateX = 768;
      const celebrateY = 228;

      if (elapsedMs < buildDurationMs) {
        animState.phase = 'building';
        animState.sparklesVisible = false;
        const activeIdx = Math.min(totalLetters - 1, Math.floor(elapsedMs / perLetterMs));
        const localT = (elapsedMs - activeIdx * perLetterMs) / perLetterMs; // 0..1 for current letter
        const activeSlot = slots[activeIdx];

        // Sub-phases per letter:
        // 0.00 - 0.66: dog trots carrying tile from dock -> slot
        // 0.66 - 0.80: dog places tile cleanly with settle pop
        // 0.80 - 1.00: dog trots briskly back to dock for next tile (or stays near end on last letter)
        let dogX = dockX;
        let dogY = dockY;
        let facing = 1;
        let carrying = false;
        let trotSpeed = 1;

        if (localT < 0.66) {
          const moveT = easeInOutCubic(localT / 0.66);
          dogX = dockX + (activeSlot.x - 16 - dockX) * moveT;
          dogY = dockY + (activeSlot.y + 44 - dockY) * moveT;
          facing = dogX <= activeSlot.x ? 1 : -1;
          carrying = true;
          trotSpeed = 1.15;
        } else if (localT < 0.80) {
          const placeT = (localT - 0.66) / 0.14;
          dogX = activeSlot.x - 16;
          dogY = activeSlot.y + 44 - Math.sin(placeT * Math.PI) * 7;
          facing = 1;
          carrying = false;
          trotSpeed = 0.25;
        } else {
          const retT = easeInOutCubic((localT - 0.80) / 0.20);
          if (activeIdx === totalLetters - 1) {
            dogX = (activeSlot.x - 16) + (celebrateX - (activeSlot.x - 16)) * retT;
            dogY = (activeSlot.y + 44) + (celebrateY - (activeSlot.y + 44)) * retT;
            facing = 1;
          } else {
            dogX = (activeSlot.x - 16) + (dockX - (activeSlot.x - 16)) * retT;
            dogY = (activeSlot.y + 44) + (dockY - (activeSlot.y + 44)) * retT;
            facing = -1;
          }
          carrying = false;
          trotSpeed = 1.4;
        }

        const stride = Math.sin((elapsedMs / 1000) * 18 * trotSpeed);
        const bob = Math.abs(Math.cos((elapsedMs / 1000) * 18 * trotSpeed)) * (trotSpeed > 0.4 ? 5.5 : 1.5);
        const tailAngle = Math.sin((elapsedMs / 1000) * 12) * 18;

        animState.dogX = Math.round(dogX);
        animState.dogY = Math.round(dogY - bob);
        animState.dogFacing = facing;
        animState.tailAngle = Math.round(tailAngle);
        animState.carryingChar = carrying ? activeSlot.char : null;

        let placedCount = 0;
        let r1 = '';
        let r2 = '';

        for (let i = 0; i < totalLetters; i++) {
          const s = slots[i];
          const lp = animState.letterPositions[i];
          const el = letterEls[i];
          if (i < activeIdx) {
            lp.x = s.x;
            lp.y = s.y;
            lp.status = 'placed';
            placedCount++;
            if (s.row === 0) r1 += s.char; else r2 += s.char;
            if (el) {
              setAttr(el, 'opacity', '1');
              setAttr(el, 'transform', `translate(${s.x}, ${s.y}) scale(1)`);
            }
          } else if (i === activeIdx) {
            if (localT < 0.66) {
              // Moving visibly with the dog toward its destination slot
              const carryT = easeInOutCubic(localT / 0.66);
              const curX = dockX + 36 + (s.x - (dockX + 36)) * carryT;
              const curY = dockY - 14 + (s.y - (dockY - 14)) * carryT - Math.sin(carryT * Math.PI) * 18;
              lp.x = Math.round(curX);
              lp.y = Math.round(curY);
              lp.status = 'carrying';
              if (el) {
                setAttr(el, 'opacity', '1');
                setAttr(el, 'transform', `translate(${lp.x}, ${lp.y}) scale(0.86) rotate(${((1 - carryT) * -8).toFixed(1)})`);
              }
            } else {
              // Settling smoothly into its final title slot
              const settleT = Math.min(1, (localT - 0.66) / 0.22);
              const popScale = 0.86 + 0.14 * easeOutBack(settleT);
              lp.x = s.x;
              lp.y = s.y;
              lp.status = 'placed';
              placedCount++;
              if (s.row === 0) r1 += s.char; else r2 += s.char;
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
        animState.placedRow2 = r2;

        applyDogTransform(dogX, dogY - bob, facing, stride, tailAngle, false, carrying ? activeSlot.char : null);
      } else {
        // All 15 letters placed! Celebrate first, then subtle happy idle loop
        const postMs = elapsedMs - buildDurationMs;
        const isCelebrating = postMs < celebrationDurationMs;
        animState.phase = isCelebrating ? 'celebrating' : 'idle';
        animState.placedCount = totalLetters;
        animState.placedRow1 = TITLE_ROWS[0];
        animState.placedRow2 = TITLE_ROWS[1];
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
              ? Math.sin((postMs / 1000) * 10 - i * 0.4) * 3.5 * (1 - postMs / celebrationDurationMs)
              : 0;
            setAttr(el, 'opacity', '1');
            setAttr(el, 'transform', `translate(${s.x}, ${(s.y + wave).toFixed(1)}) scale(1)`);
          }
        }

        const hop = isCelebrating
          ? Math.abs(Math.sin((postMs / 1000) * 10.5)) * 14 * (1 - (postMs / celebrationDurationMs) * 0.4)
          : Math.sin((postMs / 1000) * 2.8) * 1.8;
        const tailAngle = isCelebrating
          ? Math.sin((postMs / 1000) * 26) * 30
          : Math.sin((postMs / 1000) * 7.5) * 16;

        animState.dogX = celebrateX;
        animState.dogY = Math.round(celebrateY - hop);
        animState.dogFacing = -1; // Facing proudly toward the completed title
        animState.tailAngle = Math.round(tailAngle);

        applyDogTransform(celebrateX, celebrateY - hop, -1, 0, tailAngle, true, null);
      }

      if (sparklesGroupEl) {
        setAttr(sparklesGroupEl, 'opacity', animState.sparklesVisible ? '1' : '0');
      }
    }

    function applyDogTransform(x, y, facing, stride, tailAngle, proudSit, carryChar) {
      if (dogGroupEl) {
        setAttr(dogGroupEl, 'transform', `translate(${x.toFixed(1)}, ${y.toFixed(1)}) scale(${facing}, 1)`);
      }
      if (dogTailEl) {
        setAttr(dogTailEl, 'transform', `rotate(${tailAngle.toFixed(1)} -26 -8)`);
      }
      if (dogHeadEl) {
        const nod = proudSit ? -4 + Math.sin(tailAngle * 0.08) * 2.5 : stride * 2.2;
        setAttr(dogHeadEl, 'transform', `rotate(${nod.toFixed(1)} 16 -22)`);
      }
      if (dogBodyEl) {
        const tilt = proudSit ? -9 : 0;
        setAttr(dogBodyEl, 'transform', `rotate(${tilt} 0 0)`);
      }
      const legSwing = proudSit ? 0 : stride * 18;
      if (dogLegFL) setAttr(dogLegFL, 'transform', `rotate(${legSwing.toFixed(1)} 14 14)`);
      if (dogLegFR) setAttr(dogLegFR, 'transform', `rotate(${(-legSwing * 0.85).toFixed(1)} 6 14)`);
      if (dogLegBL) setAttr(dogLegBL, 'transform', `rotate(${(-legSwing).toFixed(1)} -12 14)`);
      if (dogLegBR) setAttr(dogLegBR, 'transform', `rotate(${(legSwing * 0.85).toFixed(1)} -20 14)`);
      if (dogCarryGroupEl) {
        setAttr(dogCarryGroupEl, 'opacity', carryChar ? '0.92' : '0');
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
      updateProgressUi(pct);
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
            placedRow2: animState.placedRow2,
            carryingChar: animState.carryingChar,
            dogX: animState.dogX,
            dogY: animState.dogY,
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

        // Scale dog build choreography gracefully within the chosen 2-6s launch window
        buildDurationMs = Math.max(1450, Math.min(3400, Math.round(minDurationMs * 0.70)));
        celebrationDurationMs = Math.min(820, Math.max(420, minDurationMs - buildDurationMs));
        startedAt = nowFn();

        buildLetterDomNodes();
        if (overlayEl) {
          overlayEl.classList.remove('hidden', 'is-exiting', 'has-error');
          setAttr(overlayEl, 'aria-hidden', 'false');
        }
        if (errorPanelEl) errorPanelEl.classList.add('hidden');
        updateProgressUi(4, 'Preparing Barkitect Tycoon…');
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
        updateProgressUi(pct, stageLabel);
      },

      markInitComplete() {
        if (!active || initFailed) return;
        for (const k of Object.keys(INIT_STAGE_WEIGHTS)) completedStages.add(k);
        initComplete = true;
        const elapsedMs = Math.max(0, nowFn() - startedAt);
        const pct = computeVisualProgressPct(elapsedMs);
        updateProgressUi(pct, elapsedMs >= minDurationMs ? 'Park ready!' : 'Finishing park preparations…');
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
