(() => {
  "use strict";

  const CafeObjects = window.CafeObjects;
  if (!CafeObjects) {
    throw new Error("Morning Pour requires objects.js to load before game.js");
  }

  const {
    INGREDIENT_META,
    INGREDIENT_ORDER,
    createInteractiveRegistry,
    resetRegistry,
    hitTest,
    hitTestCustomerSprite,
    getStatePalette,
    evaluateAttempt,
    checkStepPosition
  } = CafeObjects;

  const CafeLevels = window.CafeLevels;
  if (!CafeLevels) {
    throw new Error("Morning Pour requires levels.js to load before game.js");
  }
  const { getLevelConfig, getLevelConstraints, createLevelBlockers, resetLevelBlockers, isXOverlapping } = CafeLevels;

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const stageArea = document.getElementById("stage-area");
  const canvasFrame = document.getElementById("canvas-frame");

  const startBtn = document.getElementById("start-btn");
  const level1Btn = document.getElementById("level1-btn");
  const skipShiftBtn = document.getElementById("skip-shift-btn");
  const beginShiftBtn = document.getElementById("begin-shift-btn");
  const jumpLevel2Btn = document.getElementById("jump-level2-btn");
  const practiceAgainBtn = document.getElementById("practice-again-btn");
  const shiftBarBtn = document.getElementById("shift-bar-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const restartBtn = document.getElementById("restart-btn");
  const summaryNextBtn = document.getElementById("summary-next-btn");
  const playAgainBtn = document.getElementById("play-again-btn");
  const retryBarBtn = document.getElementById("retry-bar-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const muteBtn = document.getElementById("mute-btn");
  const muteIcon = document.getElementById("mute-icon");
  const cueIndicator = document.getElementById("cue-indicator");
  const coordReadout = document.getElementById("coord-readout");
  const instructionsText = document.getElementById("instructions-text");

  const titleOverlay = document.getElementById("title-overlay");
  const trainingDoneOverlay = document.getElementById("training-done-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");

  const summaryBadge = document.getElementById("summary-badge");
  const summaryTitle = document.getElementById("summary-title");
  const summaryStars = document.getElementById("summary-stars");
  const summaryReason = document.getElementById("summary-reason");
  const summaryNote = document.getElementById("summary-note");
  const statProfit = document.getElementById("stat-profit");
  const statRevenue = document.getElementById("stat-revenue");
  const statOrders = document.getElementById("stat-orders");
  const statSatisfaction = document.getElementById("stat-satisfaction");
  const statRestock = document.getElementById("stat-restock");
  const statCombo = document.getElementById("stat-combo");

  // Logical coordinate system (exact 960 x 540, 16:9)
  const W = 960;
  const H = 540;
  const ASPECT = W / H;
  const SHIFT_DURATION = 120;
  const MAX_SLOTS = 4;

  const RECIPES = [
    { id: "espresso", name: "Espresso", ingredients: ["beans"], price: 6, unlockAt: 0, basePatience: 22, trainingAllowed: true },
    { id: "latte", name: "Latte", ingredients: ["beans", "milk"], price: 9, unlockAt: 0, basePatience: 25, trainingAllowed: true },
    { id: "croissant", name: "Croissant", ingredients: ["pastry"], price: 7, unlockAt: 0, basePatience: 21, trainingAllowed: false },
    { id: "vanilla", name: "Sweet Shot", ingredients: ["beans", "syrup"], price: 9, unlockAt: 15, basePatience: 25, trainingAllowed: false },
    { id: "caramel", name: "Caramel Latte", ingredients: ["beans", "milk", "syrup"], price: 13, unlockAt: 28, basePatience: 29, trainingAllowed: false },
    { id: "combo", name: "Morning Combo", ingredients: ["beans", "milk", "pastry"], price: 15, unlockAt: 42, basePatience: 31, trainingAllowed: false },
    { id: "signature", name: "House Set", ingredients: ["beans", "milk", "syrup", "pastry"], price: 19, unlockAt: 62, basePatience: 35, trainingAllowed: false }
  ];

  const STATUS_CARD = { x: 736, y: 294, w: 206, h: 52 };
  const LEVEL1_DURATION = 75;
  const LEVEL1_TARGET = 4;
  const LEVEL1_STATIONS = Object.freeze(["beans", "milk"]);
  const LEVEL1_MAX_SLOTS = 2;
  const LEVEL1_RESTOCK_COST = 4;

  const SKIN_TONES = ["#F3CEB0", "#E3B48D", "#D19468", "#B3744C", "#8A5638"];
  const HAIR_COLORS = ["#2B1B13", "#58341E", "#8F582D", "#BF8A47", "#34343E", "#752B23"];
  const SHIRT_COLORS = ["#3D7868", "#BE563F", "#3F6296", "#8E5B86", "#B3802E", "#4E6A42", "#874242"];

  // Web Audio synthesizer: strictly unlocked after user input, with always-on visual equivalents
  let cueTimer = 0;
  function emitCueVisual(kind, label) {
    if (!cueIndicator) return;
    cueIndicator.classList.remove("cue-valid", "cue-warning", "cue-completion");
    if (kind === "valid") {
      cueIndicator.classList.add("cue-valid");
      cueIndicator.textContent = label || "✓ Valid";
      cueTimer = 0.85;
    } else if (kind === "warning") {
      cueIndicator.classList.add("cue-warning");
      cueIndicator.textContent = label || "⚠ Warn";
      cueTimer = 1.05;
    } else if (kind === "completion") {
      cueIndicator.classList.add("cue-completion");
      cueIndicator.textContent = label || "★ Done";
      cueTimer = 1.35;
    } else {
      cueIndicator.textContent = audio.muted ? "🔇 Muted" : "♪ Ready";
    }
  }

  const audio = {
    ctx: null,
    muted: false,
    unlocked: false,
    unlock() {
      this.unlocked = true;
      if (this.muted) return null;
      return this.ensure();
    },
    ensure() {
      if (this.muted || !this.unlocked) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    tone(freq, endFreq, duration, type = "sine", gainVal = 0.08, delay = 0) {
      const ctxA = this.ensure();
      if (!ctxA) return;
      const now = ctxA.currentTime + delay;
      const osc = ctxA.createOscillator();
      const gain = ctxA.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq && endFreq !== freq) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctxA.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },
    startBell() {
      this.unlock();
      emitCueVisual("valid", "✓ Start");
      this.tone(587, 587, 0.12, "triangle", 0.075, 0);
      this.tone(880, 880, 0.22, "triangle", 0.085, 0.08);
    },
    // Short warm ascending fifth (distinguishable positive action cue)
    stationStart(key) {
      const base = { beans: 440, milk: 494, syrup: 523, pastry: 392 }[key] || 440;
      emitCueVisual("valid", `✓ ${key[0].toUpperCase() + key.slice(1)}`);
      this.tone(base, base * 1.5, 0.11, "triangle", 0.06, 0);
    },
    stationDone(key) {
      const pitch = { beans: 523, milk: 587, syrup: 659, pastry: 740 }[key] || 600;
      emitCueVisual("valid", "✓ Ready");
      this.tone(pitch, pitch * 1.25, 0.12, "sine", 0.065, 0);
    },
    serve(fast) {
      emitCueVisual("completion", fast ? "★ Fast!" : "★ Served");
      this.tone(659, 659, 0.1, "triangle", 0.075, 0);
      this.tone(880, 880, 0.11, "triangle", 0.08, 0.07);
      if (fast) this.tone(1175, 1175, 0.2, "triangle", 0.085, 0.14);
    },
    restockStart() {
      emitCueVisual("valid", "✓ Restock");
      this.tone(330, 440, 0.1, "triangle", 0.05, 0);
    },
    restockDone() {
      emitCueVisual("valid", "✓ Full");
      this.tone(523, 659, 0.11, "triangle", 0.06, 0);
      this.tone(784, 784, 0.14, "triangle", 0.065, 0.08);
    },
    // Distinct double low sawtooth warning pulse
    error() {
      emitCueVisual("warning", "⚠ Warn");
      this.tone(220, 175, 0.09, "sawtooth", 0.05, 0);
      this.tone(196, 155, 0.1, "sawtooth", 0.05, 0.1);
    },
    dump() {
      emitCueVisual("warning", "⚠ Cleared");
      this.tone(280, 140, 0.12, "sawtooth", 0.04, 0);
    },
    angryLeave() {
      emitCueVisual("warning", "⚠ Left!");
      this.tone(220, 170, 0.14, "sawtooth", 0.055, 0);
      this.tone(175, 120, 0.22, "sawtooth", 0.055, 0.14);
    },
    // Distinct 4-note ascending completion arpeggio (C5 E5 G5 C6)
    finish() {
      emitCueVisual("completion", "★ Complete");
      this.tone(523, 523, 0.13, "triangle", 0.075, 0);
      this.tone(659, 659, 0.13, "triangle", 0.08, 0.1);
      this.tone(784, 784, 0.15, "triangle", 0.085, 0.2);
      this.tone(1047, 1047, 0.34, "triangle", 0.095, 0.3);
    }
  };

  let mode = "title"; // "title" | "training" | "training_done" | "level1" | "level2" | "playing" | "paused" | "gameover"
  let rafId = 0;
  let lastTimestamp = 0;
  let worldTime = 0;
  let dpr = 1;

  // Respect OS/browser prefers-reduced-motion setting (safe fallback if matchMedia absent)
  const motionQuery = typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
  let motionReduced = Boolean(motionQuery && motionQuery.matches);
  if (motionQuery && typeof motionQuery.addEventListener === "function") {
    motionQuery.addEventListener("change", (ev) => {
      motionReduced = Boolean(ev.matches);
    });
  }

  const pointer = { x: -1, y: -1, inside: false, hoverId: null };
  const heldKeys = new Set();
  const heldPointers = new Set();

  // Single canonical action map shared by keyboard and pointer inputs
  const KEY_TO_ACTION = Object.freeze({
    "1": { type: "PREP", key: "beans" },
    "2": { type: "PREP", key: "milk" },
    "3": { type: "PREP", key: "syrup" },
    "4": { type: "PREP", key: "pastry" },
    q: { type: "RESTOCK", key: "beans" },
    w: { type: "RESTOCK", key: "milk" },
    e: { type: "RESTOCK", key: "syrup" },
    t: { type: "RESTOCK", key: "pastry" },
    a: { type: "SERVE", index: 0 },
    s: { type: "SERVE", index: 1 },
    d: { type: "SERVE", index: 2 },
    f: { type: "SERVE", index: 3 },
    x: { type: "CLEAR_TRAY" },
    backspace: { type: "CLEAR_TRAY" },
    p: { type: "PAUSE_TOGGLE" },
    escape: { type: "PAUSE_TOGGLE" },
    r: { type: "RETRY" },
    m: { type: "MUTE_TOGGLE" }
  });

  const state = createFreshState(false);

  function createFreshState(isTraining, level = isTraining ? 0 : 3) {
    const cfg = getLevelConfig(level);
    const objects = createInteractiveRegistry(cfg.isTraining);
    return {
      objects,
      level: cfg.id,
      levelCfg: cfg,
      levelConstraints: getLevelConstraints(cfg.id),
      levelTarget: cfg.targetOrders,
      allowedStations: [...cfg.allowedStations],
      maxSeats: cfg.maxSeats,
      blockers: createLevelBlockers(cfg.id),
      blockerWarningTimer: 0,
      blockerPenaltyCooldown: 0,
      pausedFromMode: null,
      playerAttempt: {
        items: [],
        trayAgeSeconds: 0,
        constraintViolations: 0,
        pendingInput: null,
        lastCheck: null,
        wrongEntries: 0,
        lastAction: null,
        lastSource: null
      },
      isTraining: cfg.isTraining,
      hazardsActive: cfg.hazardsActive,
      trainingStep: 0,
      firstHintActive: cfg.isTraining,
      firstHintCleared: false,
      elapsed: 0,
      timeLeft: cfg.usesCountdown ? cfg.duration : SHIFT_DURATION,
      revenue: 0,
      restockSpent: 0,
      satisfaction: 100,
      displaySatisfaction: 100,
      served: 0,
      missed: 0,
      combo: 0,
      bestCombo: 0,
      nextOrderId: 1,
      creditedOrderIds: new Set(),
      customers: [null, null, null, null],
      spawnTimer: 0.7,
      particles: [],
      floatingTexts: [],
      sunMotes: Array.from({ length: 14 }, () => ({
        x: Math.random() * W,
        y: 54 + Math.random() * 270,
        r: 1.2 + Math.random() * 1.9,
        vx: 3.5 + Math.random() * 5,
        vy: -1.2 + Math.random() * 2.4,
        alpha: 0.12 + Math.random() * 0.2
      })),
      screenFlash: 0,
      screenFlashColor: "rgba(255, 255, 255, 0)",
      endedEarly: false,
      levelWon: false,
      resultLocked: false,
      resultCount: 0,
      finishReason: "",
      frozenHudSnapshot: null
    };
  }

  function getCustomerBlocker(slotIndex) {
    if (!state.levelCfg || !state.levelCfg.movingBlockers) return null;
    const custObj = getCustomerObj(slotIndex);
    const cx = custObj.meta.centerX;
    for (const b of state.blockers) {
      if (b.kind === "passCart" && b.phase === "moving" && isXOverlapping(b.x, b.w, cx - 41, 82)) return b;
    }
    return null;
  }

  function getStationBlocker(key) {
    if (!state.levelCfg || !state.levelCfg.movingBlockers) return null;
    const st = getStation(key);
    for (const b of state.blockers) {
      if (b.kind === "shutter" && b.phase === "moving" && isXOverlapping(b.x, b.w, st.position.x + 18, st.shape.w - 36)) return b;
    }
    return null;
  }

  function buildHudSnapshot() {
    const net = state.revenue - state.restockSpent;
    if (state.level === 0) {
      const doneSteps = state.trainingStep >= 3 && mode === "training_done" ? 3 : Math.min(3, state.trainingStep);
      return {
        level: 0,
        frozen: Boolean(state.frozenHudSnapshot),
        label: "TRAINING",
        progressText: `${doneSteps}/3`,
        progressRatio: doneSteps / 3,
        elapsedSec: state.elapsed,
        timeLeftSec: 0,
        usesCountdown: false,
        netProfit: net,
        revenue: state.revenue,
        served: state.served,
        missed: state.missed,
        errors: state.playerAttempt.wrongEntries,
        combo: state.combo,
        satisfaction: Math.max(0, Math.min(100, state.satisfaction))
      };
    }
    if (state.level === 1) {
      return {
        level: 1,
        frozen: Boolean(state.frozenHudSnapshot),
        label: "LVL 1",
        progressText: `${state.served}/${state.levelTarget}`,
        progressRatio: state.levelTarget > 0 ? Math.min(1, state.served / state.levelTarget) : 0,
        elapsedSec: state.elapsed,
        timeLeftSec: 0,
        usesCountdown: false,
        netProfit: net,
        revenue: state.revenue,
        served: state.served,
        missed: state.missed,
        errors: state.playerAttempt.wrongEntries,
        combo: state.combo,
        satisfaction: Math.max(0, Math.min(100, state.satisfaction))
      };
    }
    if (state.level === 2) {
      return {
        level: 2,
        frozen: Boolean(state.frozenHudSnapshot),
        label: "LVL 2",
        progressText: `${state.served}/${state.levelTarget}`,
        progressRatio: state.levelTarget > 0 ? Math.min(1, state.served / state.levelTarget) : 0,
        elapsedSec: state.elapsed,
        timeLeftSec: state.timeLeft,
        usesCountdown: true,
        netProfit: net,
        revenue: state.revenue,
        served: state.served,
        missed: state.missed,
        errors: state.playerAttempt.wrongEntries,
        combo: state.combo,
        satisfaction: Math.max(0, Math.min(100, state.satisfaction))
      };
    }
    return {
      level: 3,
      frozen: Boolean(state.frozenHudSnapshot),
      label: getShiftPhase(state.elapsed).toUpperCase(),
      progressText: `${state.served}`,
      progressRatio: Math.max(0, Math.min(1, state.timeLeft / SHIFT_DURATION)),
      elapsedSec: state.elapsed,
      timeLeftSec: state.timeLeft,
      usesCountdown: true,
      netProfit: net,
      revenue: state.revenue,
      served: state.served,
      missed: state.missed,
      errors: state.playerAttempt.wrongEntries,
      combo: state.combo,
      satisfaction: Math.max(0, Math.min(100, state.satisfaction))
    };
  }

  // Evaluates every mandatory Level 2 victory condition without mutating state
  function evaluateFinalVictory() {
    const criteria = state.levelCfg && state.levelCfg.victoryCriteria;
    const netProfit = state.revenue - state.restockSpent;
    const satRounded = Math.round(state.satisfaction);
    if (!criteria) {
      const won = state.served >= state.levelTarget && satRounded > 0;
      return {
        won,
        isNearWin: false,
        failedReasons: won ? [] : [satRounded <= 0 ? `Satisfaction hit 0%` : `Orders ${state.served}/${state.levelTarget}`]
      };
    }

    const failedReasons = [];
    const ordersOk = state.served >= criteria.minOrdersServed;
    const satOk = satRounded >= criteria.minSatisfaction;
    const profitOk = netProfit >= criteria.minNetProfit;
    const timeOk = !criteria.requireTimeRemaining || state.timeLeft > 0;

    if (!ordersOk) failedReasons.push(`Orders ${state.served}/${criteria.minOrdersServed} (need ${criteria.minOrdersServed})`);
    if (!satOk) failedReasons.push(`Satisfaction ${satRounded}% (need ${criteria.minSatisfaction}%+)`);
    if (!profitOk) failedReasons.push(`Net profit ${netProfit < 0 ? "-" : ""}$${Math.abs(netProfit)} (need $${criteria.minNetProfit}+)`);
    if (!timeOk) failedReasons.push(`Time expired (00:00 left)`);

    const won = ordersOk && satOk && profitOk && timeOk;
    // Near win: hit orders target (or only 1 short) while missing another mandatory bar
    const isNearWin = !won && state.served >= criteria.minOrdersServed - 1;
    return {
      won,
      isNearWin,
      checks: { ordersOk, satOk, profitOk, timeOk },
      failedReasons
    };
  }
  function freezeHudReadout() {
    if (!state.frozenHudSnapshot) {
      const snap = buildHudSnapshot();
      snap.frozen = true;
      state.frozenHudSnapshot = Object.freeze(snap);
    }
  }

  function formatClock(totalSeconds) {
    const clamped = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(clamped / 60);
    const secs = clamped % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function isStationAllowed(key) {
    return state.allowedStations.includes(key);
  }

  function getActiveTargetCustomer() {
    const attempt = state.playerAttempt.items;
    let fallback = null;
    for (let i = 0; i < state.maxSeats; i += 1) {
      const cust = state.customers[i];
      if (!cust) continue;
      if (!fallback) fallback = cust;
      if (attempt.length < cust.expectedOrder.length) {
        let prefixOk = true;
        for (let j = 0; j < attempt.length; j += 1) {
          if (cust.expectedOrder[j] !== attempt[j]) {
            prefixOk = false;
            break;
          }
        }
        if (prefixOk) return cust;
      }
    }
    return fallback;
  }

  function syncTrayFromAttempt() {
    state.objects.prepTray.items = [...state.playerAttempt.items];
  }

  function getStation(key) {
    return state.objects.byId[`station-${key}`];
  }

  function getRestockBtn(key) {
    return state.objects.byId[`restock-${key}`];
  }

  function getCustomerObj(index) {
    return state.objects.customers[index];
  }

  function trayItems() {
    return state.playerAttempt.items;
  }

  function isActiveInteractionMode() {
    return mode === "training" || mode === "level1" || mode === "level2" || mode === "playing";
  }

  // Recomputes every interactive object's idle / selected / completed state consistently
  function syncObjectStates() {
    syncTrayFromAttempt();
    const items = trayItems();
    const matchCount = state.customers.filter(
      (c) => c && items.length > 0 && evaluateAttempt(c.expectedOrder, items).exactMatch
    ).length;

    // 1. Stations & Restock buttons
    for (const key of INGREDIENT_ORDER) {
      const meta = INGREDIENT_META[key];
      const st = getStation(key);
      const rb = getRestockBtn(key);
      const isHovered = pointer.hoverId === st.id;
      const isRestockHovered = pointer.hoverId === rb.id;
      const onTray = items.includes(key);

      if (st.actionMode === "brewing" || st.actionMode === "restocking") {
        st.state = "selected";
      } else if (onTray || st.completedTimer > 0) {
        st.state = "completed";
      } else if (isHovered || (state.isTraining && state.firstHintActive && key === "beans")) {
        st.state = "selected";
      } else {
        st.state = "idle";
      }

      if (st.actionMode === "restocking") {
        rb.state = "selected";
        rb.progress = st.progress;
      } else if (rb.completedTimer > 0 || st.stock >= meta.maxStock) {
        rb.state = "completed";
        rb.progress = 0;
      } else if (isRestockHovered || (state.isTraining && state.trainingStep === 3 && key === "beans")) {
        rb.state = "selected";
        rb.progress = 0;
      } else {
        rb.state = "idle";
        rb.progress = 0;
      }
    }

    // 2. Prep Tray
    const tray = state.objects.prepTray;
    if (matchCount > 0 || tray.completedTimer > 0) {
      tray.state = "completed";
    } else if (items.length > 0) {
      tray.state = "selected";
    } else {
      tray.state = "idle";
    }

    // 3. Clear Button
    const clearBtn = state.objects.clearButton;
    if (clearBtn.completedTimer > 0) {
      clearBtn.state = "completed";
    } else if (items.length > 0 || pointer.hoverId === clearBtn.id) {
      clearBtn.state = "selected";
    } else {
      clearBtn.state = "idle";
    }

    // 4. Customer Slots
    for (let i = 0; i < MAX_SLOTS; i += 1) {
      const custObj = getCustomerObj(i);
      const cust = state.customers[i];
      custObj.occupied = Boolean(cust);
      if (custObj.completedTimer > 0) {
        custObj.state = "completed";
      } else if (cust && ((items.length > 0 && evaluateAttempt(cust.expectedOrder, items).exactMatch) || pointer.hoverId === custObj.id)) {
        custObj.state = "selected";
      } else {
        custObj.state = "idle";
      }
    }

    // 5. Tip Jar
    const jar = state.objects.tipJar;
    jar.coins = Math.min(8, Math.floor(state.revenue / 12));
    if (jar.completedTimer > 0) {
      jar.state = "completed";
    } else if (pointer.hoverId === jar.id || (state.hazardsActive && state.combo >= 2)) {
      jar.state = "selected";
    } else {
      jar.state = "idle";
    }
  }

  function syncInstructionsBar() {
    if (!instructionsText) return;
    const prefix = mode === "training"
      ? '<span><strong>Training (No Timer)</strong></span><span class="sep">·</span>'
      : "";
    instructionsText.innerHTML =
      prefix +
      '<span><kbd class="kbd">1–4</kbd> Prep</span>' +
      '<span class="sep">·</span>' +
      '<span><kbd class="kbd">Q/W/E/T</kbd> Restock</span>' +
      '<span class="sep">·</span>' +
      '<span><kbd class="kbd">A/S/D/F</kbd> Serve</span>' +
      '<span class="sep">·</span>' +
      '<span><kbd class="kbd">X</kbd> Clear</span>' +
      '<span class="sep">·</span>' +
      '<span><kbd class="kbd">P</kbd> Pause</span>' +
      '<span class="sep">·</span>' +
      '<span><kbd class="kbd">R</kbd> Retry</span>' +
      '<span class="sep">·</span>' +
      '<span><kbd class="kbd">M</kbd> Sound</span>';
  }

  function fitCanvasToWindow() {
    const style = window.getComputedStyle(stageArea);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const availW = Math.max(240, stageArea.clientWidth - padX);
    const availH = Math.max(135, stageArea.clientHeight - padY);

    let displayW = availW;
    let displayH = displayW / ASPECT;
    if (displayH > availH) {
      displayH = availH;
      displayW = displayH * ASPECT;
    }

    canvasFrame.style.width = `${Math.floor(displayW)}px`;
    canvasFrame.style.height = `${Math.floor(displayH)}px`;

    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: -1, y: -1 };
    return {
      x: (clientX - rect.left) * (W / rect.width),
      y: (clientY - rect.top) * (H / rect.height)
    };
  }

  function updateCoordReadout(x, y, inside) {
    if (!coordReadout) return;
    if (!inside) {
      coordReadout.textContent = "Canvas 960×540 · (—, —)";
      return;
    }
    const rx = Math.round(Math.max(0, Math.min(W, x)));
    const ry = Math.round(Math.max(0, Math.min(H, y)));
    coordReadout.textContent = `Canvas 960×540 · (${rx}, ${ry})`;
  }

  function getShiftPhase(elapsed) {
    if (!state.hazardsActive) return "Training";
    if (state.level === 1) return `Lvl 1 · ${state.served}/${state.levelTarget}`;
    if (state.level === 2) return `Lvl 2 · ${state.served}/${state.levelTarget}`;
    if (elapsed < 30) return "Opening";
    if (elapsed < 65) return "Morning Rush";
    if (elapsed < 98) return "Peak Hour";
    return "Last Call";
  }

  function getAvailableRecipes(elapsed) {
    const cfg = state.levelCfg || getLevelConfig(state.level);
    if (!state.hazardsActive || state.level === 1 || state.level === 2) {
      return RECIPES.filter((r) => cfg.allowedRecipes.includes(r.id));
    }
    return RECIPES.filter((r) => elapsed >= r.unlockAt);
  }

  function arraysMatchSet(a, b) {
    if (a.length !== b.length) return false;
    const sa = [...a].sort();
    const sb = [...b].sort();
    for (let i = 0; i < sa.length; i += 1) {
      if (sa[i] !== sb[i]) return false;
    }
    return true;
  }

  function spawnFloatingText(x, y, text, color = "#3b2316", size = 15) {
    state.floatingTexts.push({ x, y, text, color, size, life: 1.0, maxLife: 1.0, vy: -34 });
  }

  function spawnParticles(x, y, count, color, speed = 64, gravity = 125, size = 4) {
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * Math.random();
      const mag = (0.35 + Math.random() * 0.65) * speed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * mag + (Math.random() - 0.5) * 26,
        vy: Math.sin(ang) * mag - 18,
        size: size * (0.65 + Math.random() * 0.7),
        color,
        gravity,
        life: 0.42 + Math.random() * 0.36,
        maxLife: 0.78,
        shape: "circle"
      });
    }
  }

  function spawnSteam(x, y, count = 2, alpha = 0.36) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y,
        vx: (Math.random() - 0.5) * 12,
        vy: -22 - Math.random() * 16,
        size: 4.5 + Math.random() * 4.5,
        color: `rgba(255, 252, 245, ${alpha})`,
        gravity: -14,
        life: 0.7 + Math.random() * 0.4,
        maxLife: 1.1,
        shape: "steam"
      });
    }
  }

  function makeCustomer(slotIndex, forcedRecipeId = null) {
    let recipe;
    if (forcedRecipeId) {
      recipe = RECIPES.find((r) => r.id === forcedRecipeId);
    } else {
      const pool = getAvailableRecipes(state.elapsed);
      const weighted = [];
      for (const r of pool) {
        weighted.push(r);
        if (r.unlockAt > 0 && state.elapsed - r.unlockAt < 38) weighted.push(r);
      }
      recipe = weighted[Math.floor(Math.random() * weighted.length)];
    }

    const cfg = state.levelCfg || getLevelConfig(state.level);
    const rushScale = state.hazardsActive
      ? Math.max(0.68, cfg.patienceScale - (state.elapsed / Math.max(SHIFT_DURATION, cfg.duration || SHIFT_DURATION)) * 0.14)
      : 1;
    const maxPatience = Math.round(recipe.basePatience * rushScale);

    return {
      orderId: state.nextOrderId++,
      slotIndex,
      recipe,
      served: false,
      // Immutable expected sequence — never aliased or mutated by playerAttempt
      expectedOrder: Object.freeze([...recipe.ingredients]),
      patience: maxPatience,
      maxPatience,
      skin: SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)],
      hair: HAIR_COLORS[Math.floor(Math.random() * HAIR_COLORS.length)],
      shirt: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)],
      hairStyle: Math.floor(Math.random() * 4),
      hasGlasses: Math.random() < 0.3,
      hasScarf: Math.random() < 0.35,
      bobPhase: Math.random() * Math.PI * 2,
      blinkTimer: 1.5 + Math.random() * 3,
      blinking: false,
      enterAnim: 0,
      shake: 0
    };
  }

  function spawnCustomerIfSpace() {
    const emptySlots = [];
    for (let i = 0; i < state.maxSeats; i += 1) {
      if (!state.customers[i]) emptySlots.push(i);
    }
    if (emptySlots.length === 0) return;
    const chosen = emptySlots[Math.floor(Math.random() * emptySlots.length)];
    // Level 1 opens with a Latte so multi-step sequence order (1: Beans, 2: Milk) is immediately testable
    const forced = state.level === 1 && state.served === 0 && !state.customers.some(Boolean) ? "latte" : null;
    state.customers[chosen] = makeCustomer(chosen, forced);
    getCustomerObj(chosen).occupied = true;
  }

  function triggerStation(key, source = "pointer") {
    if (!isActiveInteractionMode()) return;
    const meta = INGREDIENT_META[key];
    const st = getStation(key);
    const cx = st.position.x + st.shape.w * 0.5;
    const cy = st.position.y + 12;

    if (!isStationAllowed(key)) {
      st.shake = 0.24;
      audio.error();
      spawnFloatingText(cx, cy, "Level 2+ item", "#8C5824", 13);
      return;
    }

    if (st.actionMode !== "none") {
      st.shake = 0.22;
      audio.error();
      spawnFloatingText(cx, cy, st.actionMode === "restocking" ? "Restocking..." : "In progress", "#9C4221", 13);
      return;
    }

    if (st.stock <= 0) {
      st.shake = 0.28;
      audio.error();
      spawnFloatingText(cx, cy, `Out of ${meta.label}!`, "#C94C44", 14);
      return;
    }

    if (trayItems().includes(key)) {
      st.shake = 0.22;
      audio.error();
      spawnFloatingText(cx, cy, `${meta.label} ready`, "#8C5824", 13);
      return;
    }

    if (state.levelCfg && state.levelCfg.positionalCheck) {
      if (state.playerAttempt.pendingInput) return;
      state.playerAttempt.pendingInput = { key, source };
      return;
    }

    const blocker = getStationBlocker(key);
    if (blocker) {
      st.shake = 0.26;
      state.blockerWarningTimer = 0.45;
      if (state.levelConstraints && state.levelConstraints.requireClearShutterOnPrep) {
        if (state.blockerPenaltyCooldown <= 0) {
          state.playerAttempt.constraintViolations += 1;
          state.satisfaction = Math.max(0, state.satisfaction - state.levelConstraints.blockPenaltySatisfaction);
          state.blockerPenaltyCooldown = state.levelConstraints.blockPenaltyCooldownSeconds || 0;
          spawnFloatingText(cx, cy - 8, `Shutter hit! -${state.levelConstraints.blockPenaltySatisfaction}%`, "#C94C44", 13);
        } else {
          spawnFloatingText(cx, cy - 8, "Shutter passing! Wait", "#B45309", 13);
        }
        audio.error();
      } else {
        audio.error();
        spawnFloatingText(cx, cy - 8, "Shutter passing! Wait", "#B45309", 13);
      }
      return;
    }

    st.stock -= 1;
    st.actionMode = "brewing";
    st.state = "selected";
    st.progress = 0;
    st.duration = meta.prepTime * (state.levelCfg ? state.levelCfg.prepTimeScale : 1);
    st.pulse = 1;
    audio.stationStart(key);
    spawnSteam(cx - 56, cy + 20, 2, 0.44);
  }

  function triggerRestock(key) {
    if (!isActiveInteractionMode()) return;
    const meta = INGREDIENT_META[key];
    const st = getStation(key);
    const rb = getRestockBtn(key);
    const cx = st.position.x + st.shape.w * 0.5;
    const cy = st.position.y + 12;

    if (!isStationAllowed(key)) {
      st.shake = 0.2;
      audio.error();
      spawnFloatingText(cx, cy, "Level 2+ item", "#8C5824", 13);
      return;
    }

    if (st.actionMode !== "none") {
      st.shake = 0.22;
      audio.error();
      return;
    }

    if (st.stock >= meta.maxStock) {
      rb.completedTimer = 0.65;
      rb.state = "completed";
      spawnFloatingText(cx, cy, `${meta.label} full`, "#2E7D45", 13);
      return;
    }

    const cost = state.isTraining ? 0 : state.levelCfg ? state.levelCfg.restockCost : meta.restockCost;
    state.restockSpent += cost;
    st.actionMode = "restocking";
    st.state = "selected";
    rb.state = "selected";
    st.progress = 0;
    st.duration = meta.restockTime;
    st.pulse = 1;
    audio.restockStart();
    spawnFloatingText(
      cx,
      cy,
      state.isTraining ? "Practice refill" : `Restock -$${cost}`,
      state.isTraining ? "#2E7D45" : "#B45309",
      14
    );
  }

  function dumpTray() {
    const tray = state.objects.prepTray;
    const clearBtn = state.objects.clearButton;
    if (!isActiveInteractionMode() || state.playerAttempt.items.length === 0) return;
    state.playerAttempt.pendingInput = null;
    state.playerAttempt.items = [];
    state.playerAttempt.trayAgeSeconds = 0;
    syncTrayFromAttempt();
    tray.shake = 0.24;
    tray.state = "idle";
    clearBtn.completedTimer = 0.85;
    clearBtn.state = "completed";
    audio.dump();
    spawnParticles(tray.position.x + tray.shape.w * 0.5, tray.position.y + 30, 8, "#B8A795", 52, 70, 5);
    spawnFloatingText(tray.position.x + tray.shape.w * 0.5, tray.position.y + 8, "Tray cleared", "#5C4535", 13.5);
  }

  function tryServeCustomer(slotIndex) {
    if (!isActiveInteractionMode()) return;
    const cust = state.customers[slotIndex];
    const custObj = getCustomerObj(slotIndex);
    const tray = state.objects.prepTray;
    const jar = state.objects.tipJar;
    const cx = custObj.meta.centerX;
    if (!cust || cust.served || custObj.state === "completed") return;
    if (state.creditedOrderIds.has(cust.orderId)) return;

    const passBlocker = getCustomerBlocker(slotIndex);
    if (passBlocker) {
      cust.shake = 0.24;
      state.blockerWarningTimer = 0.45;
      if (state.levelConstraints && state.levelConstraints.requireClearPassOnServe) {
        if (state.blockerPenaltyCooldown <= 0) {
          state.playerAttempt.constraintViolations += 1;
          state.satisfaction = Math.max(0, state.satisfaction - state.levelConstraints.blockPenaltySatisfaction);
          state.blockerPenaltyCooldown = state.levelConstraints.blockPenaltyCooldownSeconds || 0;
          spawnFloatingText(cx, 128, `Cart blocked! -${state.levelConstraints.blockPenaltySatisfaction}%`, "#C94C44", 13.5);
        } else {
          spawnFloatingText(cx, 128, "Cart passing! Wait", "#B45309", 13.5);
        }
        audio.error();
      } else {
        audio.error();
        spawnFloatingText(cx, 128, "Cart passing! Wait", "#B45309", 13.5);
      }
      return;
    }

    const attempt = state.playerAttempt.items;
    if (attempt.length === 0) {
      cust.shake = 0.2;
      audio.error();
      spawnFloatingText(cx, 96, "Prep first!", "#9C4221", 13.5);
      return;
    }

    const evaluation = evaluateAttempt(cust.expectedOrder, attempt);
    if (!evaluation.exactMatch) {
      cust.shake = 0.3;
      if (state.hazardsActive) {
        cust.patience = Math.max(0.5, cust.patience - 2.4);
      }
      tray.shake = 0.28;
      audio.error();
      spawnFloatingText(cx, 94, state.isTraining ? "Check recipe!" : "Wrong mix!", "#C94C44", 15);
      return;
    }

    // Lock order BEFORE awarding any revenue, tip, combo, or served increment
    cust.served = true;
    state.creditedOrderIds.add(cust.orderId);
    state.playerAttempt.pendingInput = null;
    state.customers[slotIndex] = null;

    const ratio = state.hazardsActive ? cust.patience / cust.maxPatience : 1;
    const isFast = ratio >= 0.58;
    const isOk = ratio >= 0.25;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);

    const tip = state.isTraining ? 2 : isFast ? Math.max(2, Math.round(cust.recipe.price * 0.35)) : isOk ? 1 : 0;
    const comboBonus = state.hazardsActive && state.combo >= 3 ? Math.min(5, Math.floor(state.combo / 2)) : 0;
    const earned = cust.recipe.price + tip + comboBonus;
    state.revenue += earned;
    state.served += 1;

    if (state.hazardsActive) {
      const satGain = isFast ? 4 : isOk ? 1.5 : 0;
      state.satisfaction = Math.min(100, state.satisfaction + satGain);
    } else {
      state.satisfaction = 100;
    }

    state.playerAttempt.items = [];
    state.playerAttempt.trayAgeSeconds = 0;
    syncTrayFromAttempt();
    tray.pop = 1;
    tray.completedTimer = 0.7;
    tray.state = "completed";

    jar.bounce = 1;
    jar.completedTimer = 0.9;
    jar.state = "completed";

    custObj.occupied = false;
    custObj.completedTimer = 0.95;
    custObj.lastEarned = earned;
    custObj.state = "completed";

    audio.serve(isFast);
    spawnParticles(cx, 142, isFast ? 15 : 10, isFast ? "#F5BE4F" : "#80B973", 92, 175, 4.2);
    spawnFloatingText(cx, 108, `+$${earned}${tip > 0 ? " tip!" : ""}`, "#2E7042", 18);

    if (state.isTraining) {
      if (state.trainingStep === 1) {
        state.trainingStep = 2;
        state.customers[1] = makeCustomer(1, "latte");
        getCustomerObj(1).occupied = true;
        spawnFloatingText(getCustomerObj(1).meta.centerX, 82, "Nice! Try a Latte", "#2E7042", 13.5);
      } else if (state.trainingStep === 2) {
        state.trainingStep = 3;
        const beansSt = getStation("beans");
        spawnFloatingText(beansSt.position.x + beansSt.shape.w * 0.5, beansSt.position.y - 12, "Restock Beans [Q]", "#9A5812", 13.5);
      }
      return;
    }

    if (state.combo >= 2) {
      spawnFloatingText(cx, 84, `${state.combo}x Streak!`, "#C47D18", 13.5);
    }

    const remainingOccupied = state.customers.filter(Boolean).length;
    if ((state.level === 1 || state.level === 2) && state.served < state.levelTarget && remainingOccupied === 0) {
      state.spawnTimer = Math.min(state.spawnTimer, state.level === 2 ? 0.5 : 0.65);
    } else {
      state.spawnTimer = Math.min(state.spawnTimer, 1.35);
    }
    state.screenFlash = 0.1;
    state.screenFlashColor = "rgba(255, 240, 195, 0.22)";
  }

  function clearTransientState() {
    clearHeldInput();
    state.playerAttempt.pendingInput = null;
    state.playerAttempt.lastCheck = null;
    state.playerAttempt.items = [];
    state.playerAttempt.trayAgeSeconds = 0;
    state.playerAttempt.constraintViolations = 0;
    state.playerAttempt.wrongEntries = 0;
    state.creditedOrderIds.clear();
    state.particles = [];
    state.floatingTexts = [];
    state.screenFlash = 0;
    state.blockerWarningTimer = 0;
    state.blockerPenaltyCooldown = 0;
    state.resultLocked = false;
    state.resultCount = 0;
    state.frozenHudSnapshot = null;
    resetLevelBlockers(state.blockers);
  }

  function resetPlayfield(isTraining, level = isTraining ? 0 : 3) {
    Object.assign(state, createFreshState(isTraining, level));
    resetRegistry(state.objects);
    clearTransientState();
    syncObjectStates();
  }

  function startTraining() {
    resetPlayfield(true, 0);
    mode = "training";
    titleOverlay.hidden = true;
    trainingDoneOverlay.hidden = true;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    shiftBarBtn.hidden = false;
    shiftBarBtn.innerHTML = '<span>▶</span><span class="btn-label">Next: Level 1</span>';
    pauseBtn.disabled = true;
    retryBarBtn.disabled = false;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';
    state.customers[0] = makeCustomer(0, "espresso");
    getCustomerObj(0).occupied = true;
    syncObjectStates();
    syncInstructionsBar();
    audio.startBell();
    startBtn.blur();
  }

  function startLevel1() {
    resetPlayfield(false, 1);
    mode = "level1";
    titleOverlay.hidden = true;
    trainingDoneOverlay.hidden = true;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    shiftBarBtn.hidden = true;
    pauseBtn.disabled = false;
    retryBarBtn.disabled = false;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';
    spawnCustomerIfSpace();
    state.spawnTimer = 4.2;
    syncObjectStates();
    syncInstructionsBar();
    audio.startBell();
    startBtn.blur();
  }

  function startLevel2() {
    resetPlayfield(false, 2);
    mode = "level2";
    titleOverlay.hidden = true;
    trainingDoneOverlay.hidden = true;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    shiftBarBtn.hidden = true;
    pauseBtn.disabled = false;
    retryBarBtn.disabled = false;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';
    spawnCustomerIfSpace();
    spawnCustomerIfSpace();
    state.spawnTimer = 2.8;
    syncObjectStates();
    syncInstructionsBar();
    audio.startBell();
    startBtn.blur();
  }

  function startShift() {
    resetPlayfield(false, 3);
    mode = "playing";
    titleOverlay.hidden = true;
    trainingDoneOverlay.hidden = true;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    shiftBarBtn.hidden = true;
    pauseBtn.disabled = false;
    retryBarBtn.disabled = false;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';
    spawnCustomerIfSpace();
    state.spawnTimer = 1.6;
    syncObjectStates();
    syncInstructionsBar();
    audio.startBell();
    startBtn.blur();
  }

  function retryCurrentMode() {
    if (mode === "training" || mode === "training_done") startTraining();
    else if (mode === "level1" || (mode === "gameover" && state.level === 1)) startLevel1();
    else if (mode === "level2" || (mode === "gameover" && state.level === 2)) startLevel2();
    else startShift();
  }

  function completeTraining() {
    state.trainingStep = 3;
    mode = "training_done";
    freezeHudReadout();
    shiftBarBtn.hidden = false;
    pauseBtn.disabled = true;
    trainingDoneOverlay.hidden = false;
    audio.finish();
  }

  function togglePause() {
    if (mode === "playing" || mode === "level1" || mode === "level2") {
      state.pausedFromMode = mode;
      mode = "paused";
      pauseOverlay.hidden = false;
      pauseBtn.innerHTML = '<span>▶</span><span class="btn-label">Resume</span>';
    } else if (mode === "paused") {
      mode = state.pausedFromMode || "playing";
      pauseOverlay.hidden = true;
      pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';
      lastTimestamp = performance.now();
    }
  }

  function finishLevel2(won, reasonCode, victoryReport = null) {
    // Hard single-result lock: guarantees exactly one result overlay ever appears
    if (state.resultLocked || mode === "gameover") return;
    state.resultLocked = true;
    state.resultCount += 1;
    mode = "gameover";
    state.levelWon = won;
    state.endedEarly = !won;
    state.finishReason = reasonCode;
    freezeHudReadout();
    pauseBtn.disabled = true;
    retryBarBtn.disabled = false;
    shiftBarBtn.hidden = false;
    shiftBarBtn.innerHTML = '<span>▶</span><span class="btn-label">Full Shift</span>';
    pauseOverlay.hidden = true;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';

    const netProfit = state.revenue - state.restockSpent;
    const satRounded = Math.round(state.satisfaction);
    let stars = 1;
    if (won) {
      if (satRounded >= 80 && state.missed === 0) stars = 5;
      else if (satRounded >= 65) stars = 4;
      else if (satRounded >= 50) stars = 3;
      else stars = 2;
    }

    summaryStars.textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
    statProfit.textContent = `${netProfit < 0 ? "-" : ""}$${Math.abs(netProfit)}`;
    statRevenue.textContent = `$${state.revenue}`;
    statOrders.textContent = `${state.served} / ${state.levelTarget}`;
    statSatisfaction.textContent = `${satRounded}%`;
    statRestock.textContent = `$${state.restockSpent}`;
    statCombo.textContent = `x${state.bestCombo}`;

    restartBtn.textContent = "Retry Level 2 (R)";
    if (summaryNextBtn) {
      summaryNextBtn.textContent = "Next: Full Shift";
      summaryNextBtn.hidden = !won;
    }

    if (won) {
      summaryBadge.textContent = "Level 2 Complete";
      summaryBadge.classList.remove("warn");
      summaryTitle.textContent = "Rush Pass Cleared!";
      if (summaryReason) {
        summaryReason.textContent = `Reason: All mandatory criteria met — ${state.served}/${state.levelTarget} orders, ${satRounded}% sat, $${netProfit} profit, ${formatClock(state.frozenHudSnapshot.timeLeftSec)} left.`;
        summaryReason.classList.remove("loss");
      }
      summaryNote.textContent = "Great timing around the pass cart and steam shutter! Try the 02:00 Full Shift next.";
      audio.finish();
    } else {
      const report = victoryReport || evaluateFinalVictory();
      summaryBadge.textContent = report.isNearWin ? "Near Win — Missed Goal" : "Level 2 Failed";
      summaryBadge.classList.add("warn");
      summaryTitle.textContent = report.isNearWin
        ? "So Close!"
        : reasonCode === "time_up"
        ? "Rush Clock Expired!"
        : "Satisfaction Ran Dry!";
      if (summaryReason) {
        const prefix = report.isNearWin ? "Reason (Near win): " : "Reason: ";
        summaryReason.textContent = prefix + report.failedReasons.join(" · ");
        summaryReason.classList.add("loss");
      }
      summaryNote.textContent = "Level 2 requires: 6/6 orders, 50%+ satisfaction, $20+ net profit, and time left. Press Retry or R.";
      audio.angryLeave();
    }

    gameoverOverlay.hidden = false;
  }

  function finishLevel1(won, reasonCode = won ? "goal_reached" : "satisfaction_depleted") {
    if (state.resultLocked || mode === "gameover") return;
    state.resultLocked = true;
    state.resultCount += 1;
    mode = "gameover";
    state.levelWon = won;
    state.endedEarly = !won;
    state.finishReason = reasonCode;
    freezeHudReadout();
    pauseBtn.disabled = true;
    retryBarBtn.disabled = false;
    shiftBarBtn.hidden = false;
    shiftBarBtn.innerHTML = '<span>▶</span><span class="btn-label">Next: Level 2</span>';
    pauseOverlay.hidden = true;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';

    const netProfit = state.revenue - state.restockSpent;
    const satRounded = Math.round(state.satisfaction);
    let stars = 1;
    if (won) {
      if (state.playerAttempt.wrongEntries === 0 && satRounded >= 90) stars = 5;
      else if (state.playerAttempt.wrongEntries <= 1 && satRounded >= 75) stars = 4;
      else if (satRounded >= 55) stars = 3;
      else stars = 2;
    }

    summaryStars.textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
    statProfit.textContent = `${netProfit < 0 ? "-" : ""}$${Math.abs(netProfit)}`;
    statRevenue.textContent = `$${state.revenue}`;
    statOrders.textContent = `${state.served} / ${state.levelTarget}`;
    statSatisfaction.textContent = `${satRounded}%`;
    statRestock.textContent = `$${state.restockSpent}`;
    statCombo.textContent = `${state.playerAttempt.wrongEntries} err`;

    restartBtn.textContent = "Retry Level 1 (R)";
    if (summaryNextBtn) {
      summaryNextBtn.textContent = "Next: Level 2";
      summaryNextBtn.hidden = !won;
    }

    if (won) {
      summaryBadge.textContent = "Level 1 Complete";
      summaryBadge.classList.remove("warn");
      summaryTitle.textContent = "Espresso Bar Mastered!";
      if (summaryReason) {
        summaryReason.textContent = `Reason: Served all ${state.levelTarget} orders in ${formatClock(state.frozenHudSnapshot.elapsedSec)} with ${satRounded}% satisfaction.`;
        summaryReason.classList.remove("loss");
      }
      summaryNote.textContent =
        "Clean sequencing using Beans and Milk. Retry Level 1 to beat your time, or advance to Full Shift!";
      audio.finish();
    } else {
      summaryBadge.textContent = "Level 1 Failed";
      summaryBadge.classList.add("warn");
      summaryTitle.textContent = "Satisfaction Ran Dry!";
      if (summaryReason) {
        summaryReason.textContent = `Reason: Customer satisfaction hit 0% (${state.missed} walkouts, ${state.playerAttempt.wrongEntries} wrong steps).`;
        summaryReason.classList.add("loss");
      }
      summaryNote.textContent =
        "Follow each ticket order (1: Beans, 2: Milk) and restock early. Press Retry or R for a clean reset.";
      audio.angryLeave();
    }

    gameoverOverlay.hidden = false;
  }

  function finishShift(endedEarly) {
    if (state.resultLocked || mode === "gameover") return;
    state.resultLocked = true;
    state.resultCount += 1;
    mode = "gameover";
    state.endedEarly = endedEarly;
    state.finishReason = endedEarly ? "satisfaction_depleted" : "shift_complete";
    freezeHudReadout();
    pauseBtn.disabled = true;
    retryBarBtn.disabled = false;
    pauseOverlay.hidden = true;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';

    const netProfit = state.revenue - state.restockSpent;
    const satRounded = Math.round(state.satisfaction);

    let stars = 1;
    if (!endedEarly) {
      if (netProfit >= 115 && satRounded >= 82) stars = 5;
      else if (netProfit >= 85 && satRounded >= 68) stars = 4;
      else if (netProfit >= 55 && satRounded >= 50) stars = 3;
      else if (netProfit >= 28) stars = 2;
    }

    summaryStars.textContent = "★".repeat(stars) + "☆".repeat(5 - stars);
    statProfit.textContent = `${netProfit < 0 ? "-" : ""}$${Math.abs(netProfit)}`;
    statRevenue.textContent = `$${state.revenue}`;
    statOrders.textContent = `${state.served} / ${state.missed}`;
    statSatisfaction.textContent = `${satRounded}%`;
    statRestock.textContent = `$${state.restockSpent}`;
    statCombo.textContent = `x${state.bestCombo}`;

    restartBtn.textContent = "Retry Shift (R)";
    if (summaryNextBtn) summaryNextBtn.hidden = true;

    if (endedEarly) {
      summaryBadge.textContent = "Closed Early";
      summaryBadge.classList.add("warn");
      summaryTitle.textContent = "Satisfaction Ran Dry!";
      if (summaryReason) {
        summaryReason.textContent = `Reason: Customer satisfaction hit 0% before the 02:00 shift ended (${state.missed} walkouts).`;
        summaryReason.classList.add("loss");
      }
      summaryNote.textContent = "Restock early and run parallel stations. Press Retry or R for a clean reset.";
      audio.angryLeave();
    } else {
      summaryBadge.textContent = "Shift Complete";
      summaryBadge.classList.remove("warn");
      summaryTitle.textContent = stars >= 4 ? "Outstanding Morning Rush!" : "Morning Rush Wrapped!";
      if (summaryReason) {
        summaryReason.textContent = `Reason: Completed the 02:00 morning rush with ${satRounded}% satisfaction and ${state.served} orders served.`;
        summaryReason.classList.remove("loss");
      }
      summaryNote.textContent =
        stars >= 4
          ? "Regulars are already raving about your pour speed and warm croissants."
          : "Solid shift! Try starting Espresso and Milk together for fast-serve tips.";
      audio.finish();
    }

    gameoverOverlay.hidden = false;
  }

  function update(dt) {
    worldTime += dt;

    if (cueTimer > 0) {
      cueTimer = Math.max(0, cueTimer - dt);
      if (cueTimer === 0) emitCueVisual("idle");
    }

    for (const mote of state.sunMotes) {
      if (!motionReduced) {
        mote.x += mote.vx * dt;
        mote.y += mote.vy * dt + Math.sin(worldTime * 0.9 + mote.x * 0.015) * 3 * dt;
        if (mote.x > W + 8) mote.x = -8;
        if (mote.y < 50) mote.y = 330;
        if (mote.y > 336) mote.y = 54;
      }
    }

    // Smoothly ease displayed satisfaction meter toward authoritative game state
    if (motionReduced) {
      state.displaySatisfaction = state.satisfaction;
    } else {
      state.displaySatisfaction += (state.satisfaction - state.displaySatisfaction) * Math.min(1, dt * 8);
    }

    if (mode === "title" || mode === "training_done") {
      if (Math.random() < dt * 1.8) spawnSteam(64, 386, 1, 0.28);
      updateParticles(dt);
      return;
    }

    if (!isActiveInteractionMode()) {
      updateParticles(dt);
      return;
    }

    if (state.hazardsActive) {
      state.elapsed += dt;
      if (state.levelCfg && state.levelCfg.usesCountdown) {
        state.timeLeft = Math.max(0, state.levelCfg.duration - state.elapsed);
      }
    }

    if (state.blockerWarningTimer > 0) {
      state.blockerWarningTimer = Math.max(0, state.blockerWarningTimer - dt);
    }
    if (state.blockerPenaltyCooldown > 0) {
      state.blockerPenaltyCooldown = Math.max(0, state.blockerPenaltyCooldown - dt);
    }
    if (state.levelCfg && state.levelCfg.movingBlockers) {
      for (const b of state.blockers) {
        if (b.phase === "telegraph") {
          // Hold stationary while lane is clearly marked before moving
          b.phaseTimer -= dt;
          if (b.phaseTimer <= 0) {
            b.phase = "moving";
            b.phaseTimer = 0;
          }
        } else if (b.phase === "moving") {
          b.x += b.vx * dt;
          if (b.x <= b.minX) {
            b.x = b.minX;
            b.vx = Math.abs(b.vx);
            b.phase = "gap";
            b.phaseTimer = b.gapSeconds;
          } else if (b.x >= b.maxX) {
            b.x = b.maxX;
            b.vx = -Math.abs(b.vx);
            b.phase = "gap";
            b.phaseTimer = b.gapSeconds;
          }
        } else if (b.phase === "gap") {
          // Generous clear window long enough for at least one clean prep/serve action
          b.phaseTimer -= dt;
          if (b.phaseTimer <= 0) {
            b.phase = "telegraph";
            b.phaseTimer = b.telegraphSeconds;
          }
        }
      }
    }

    if (state.screenFlash > 0) state.screenFlash = Math.max(0, state.screenFlash - dt * 0.8);

    // Decay last positional check badge
    if (state.playerAttempt.lastCheck && state.playerAttempt.lastCheck.timer > 0) {
      state.playerAttempt.lastCheck.timer = Math.max(0, state.playerAttempt.lastCheck.timer - dt);
      if (state.playerAttempt.lastCheck.timer === 0) {
        state.playerAttempt.lastCheck = null;
      }
    }

    // Level 1 & Training positional sequence check inside existing update(dt)
    if (state.playerAttempt.pendingInput) {
      const pending = state.playerAttempt.pendingInput;
      state.playerAttempt.pendingInput = null;
      const st = getStation(pending.key);
      const meta = INGREDIENT_META[pending.key];
      const cx = st.position.x + st.shape.w * 0.5;
      const target = getActiveTargetCustomer();

      if (target) {
        const check = checkStepPosition(target.expectedOrder, state.playerAttempt.items, pending.key);
        if (!check.ok) {
          state.playerAttempt.lastCheck = { ...check, timer: 1.4 };
          state.playerAttempt.wrongEntries += 1;
          st.shake = 0.28;
          state.objects.prepTray.shake = 0.28;
          if (state.hazardsActive) {
            state.satisfaction = Math.max(0, state.satisfaction - 4);
          }
          audio.error();
          const needLabel = check.expected ? INGREDIENT_META[check.expected].label : "Serve";
          spawnFloatingText(cx, st.position.y - 8, `Step ${check.index + 1} needs ${needLabel}!`, "#C94C44", 13.5);
        } else {
          state.playerAttempt.lastCheck = { ...check, timer: 1.1 };
          st.stock -= 1;
          st.actionMode = "brewing";
          st.state = "selected";
          st.progress = 0;
          st.duration = meta.prepTime;
          st.pulse = 1;
          audio.stationStart(pending.key);
          spawnSteam(cx - 56, st.position.y + 32, 2, 0.44);
        }
      } else {
        st.shake = 0.2;
        spawnFloatingText(cx, st.position.y - 8, "No order waiting", "#8C5824", 13);
      }
    }

    // Decay transient object feedback timers
    for (const obj of state.objects.all) {
      if (typeof obj.completedTimer === "number" && obj.completedTimer > 0) {
        obj.completedTimer = Math.max(0, obj.completedTimer - dt);
      }
      if (typeof obj.pulse === "number" && obj.pulse > 0) {
        obj.pulse = Math.max(0, obj.pulse - dt * 2.5);
      }
      if (typeof obj.shake === "number" && obj.shake > 0) {
        obj.shake = Math.max(0, obj.shake - dt);
      }
      if (typeof obj.pop === "number" && obj.pop > 0) {
        obj.pop = Math.max(0, obj.pop - dt * 2.5);
      }
      if (typeof obj.bounce === "number" && obj.bounce > 0) {
        obj.bounce = Math.max(0, obj.bounce - dt * 3.0);
      }
    }

    // Update stations
    for (const key of INGREDIENT_ORDER) {
      const meta = INGREDIENT_META[key];
      const st = getStation(key);
      const rb = getRestockBtn(key);
      const cx = st.position.x + st.shape.w * 0.5;

      if (st.actionMode === "brewing") {
        st.progress += dt / st.duration;
        if ((key === "beans" || key === "milk") && Math.random() < dt * 5) {
          spawnSteam(cx - 56, st.position.y + 22, 1, 0.36);
        }
        if (st.progress >= 1) {
          st.actionMode = "none";
          st.progress = 0;
          st.pulse = 1;
          st.completedTimer = 1.0;
          if (!state.playerAttempt.items.includes(key)) {
            state.playerAttempt.items.push(key);
            syncTrayFromAttempt();
            state.objects.prepTray.pop = 0.85;
          }
          audio.stationDone(key);
          spawnParticles(
            state.objects.prepTray.position.x + state.objects.prepTray.shape.w * 0.5,
            state.objects.prepTray.position.y + 28,
            6,
            meta.accent,
            48,
            90,
            3.2
          );

          if (state.isTraining && key === "beans" && state.firstHintActive) {
            state.firstHintActive = false;
            state.firstHintCleared = true;
            if (state.trainingStep === 0) state.trainingStep = 1;
            spawnFloatingText(cx, st.position.y - 8, "Espresso ready!", "#2E7042", 14.5);
          }
        }
      } else if (st.actionMode === "restocking") {
        st.progress += dt / st.duration;
        if (st.progress >= 1) {
          st.actionMode = "none";
          st.progress = 0;
          st.pulse = 1;
          st.stock = meta.maxStock;
          rb.completedTimer = 1.0;
          audio.restockDone();
          spawnFloatingText(cx, st.position.y + 12, `${meta.label} Full!`, "#2E7D45", 14);
          spawnParticles(cx, st.position.y + 30, 7, "#88BF7E", 58, 110, 3.5);

          if (state.isTraining && state.trainingStep === 3 && key === "beans") {
            syncObjectStates();
            completeTraining();
            return;
          }
        }
      }
    }

    if (state.hazardsActive) {
      state.spawnTimer -= dt;
      const occupied = state.customers.filter(Boolean).length;
      if (state.spawnTimer <= 0 && occupied < state.maxSeats) {
        spawnCustomerIfSpace();
        const cfg = state.levelCfg || getLevelConfig(state.level);
        const baseInterval = state.level === 1
          ? 5.0
          : state.level === 2
          ? cfg.spawnIntervalBase
          : Math.max(3.3, 6.2 - (state.elapsed / SHIFT_DURATION) * 2.6);
        const jitter = (Math.random() - 0.5) * (state.level === 2 ? 0.9 : 1.4);
        state.spawnTimer = Math.max(2.0, baseInterval + jitter);
      }
    }

    for (let i = 0; i < MAX_SLOTS; i += 1) {
      const cust = state.customers[i];
      if (!cust) continue;
      const custObj = getCustomerObj(i);

      cust.enterAnim = Math.min(1, cust.enterAnim + dt * 3.6);
      const lowPatience = state.hazardsActive && cust.patience / cust.maxPatience < 0.3;
      cust.bobPhase += dt * (lowPatience ? 6.5 : 2.3);
      if (cust.shake > 0) cust.shake = Math.max(0, cust.shake - dt);

      cust.blinkTimer -= dt;
      if (cust.blinkTimer <= 0) {
        if (cust.blinking) {
          cust.blinking = false;
          cust.blinkTimer = 2.0 + Math.random() * 3.2;
        } else {
          cust.blinking = true;
          cust.blinkTimer = 0.13;
        }
      }

      if (state.hazardsActive) {
        cust.patience -= dt;
        if (cust.patience <= 0) {
          state.customers[i] = null;
          custObj.occupied = false;
          state.missed += 1;
          state.combo = 0;
          state.satisfaction = Math.max(0, state.satisfaction - 15);
          audio.angryLeave();
          spawnFloatingText(custObj.meta.centerX, 102, "Walked out! -15%", "#C94C44", 16);
          spawnParticles(custObj.meta.centerX, 148, 10, "#D9665B", 72, 125, 4);
          state.screenFlash = 0.14;
          state.screenFlashColor = "rgba(215, 75, 65, 0.24)";
          state.spawnTimer = Math.min(state.spawnTimer, 2.2);
        }
      }
    }

    syncObjectStates();
    updateParticles(dt);

    // Level 2-only constraint: tray freshness timer (old hold-forever Level 1 tactic fails here)
    const constraints = state.levelConstraints;
    if (constraints && state.playerAttempt.items.length > 0 && constraints.trayFreshnessSeconds > 0) {
      state.playerAttempt.trayAgeSeconds += dt;
      if (state.playerAttempt.trayAgeSeconds >= constraints.trayFreshnessSeconds) {
        const tray = state.objects.prepTray;
        state.playerAttempt.items = [];
        state.playerAttempt.trayAgeSeconds = 0;
        state.playerAttempt.constraintViolations += 1;
        syncTrayFromAttempt();
        tray.shake = 0.34;
        state.satisfaction = Math.max(0, state.satisfaction - constraints.coldTrayPenaltySatisfaction);
        audio.dump();
        spawnFloatingText(
          tray.position.x + tray.shape.w * 0.5,
          tray.position.y + 8,
          `Went cold! -${constraints.coldTrayPenaltySatisfaction}% sat`,
          "#C94C44",
          14
        );
      }
    } else if (state.playerAttempt.items.length === 0) {
      state.playerAttempt.trayAgeSeconds = 0;
    }

    if (state.hazardsActive && !state.resultLocked) {
      if (state.level === 1 && state.served >= state.levelTarget) {
        finishLevel1(true, "goal_reached");
        return;
      }
      if (state.level === 2 && state.served >= state.levelTarget) {
        const report = evaluateFinalVictory();
        finishLevel2(report.won, report.won ? "all_criteria_met" : "criteria_missed", report);
        return;
      }
      if (state.satisfaction <= 0) {
        if (state.level === 1) finishLevel1(false, "satisfaction_depleted");
        else if (state.level === 2) finishLevel2(false, "satisfaction_depleted", evaluateFinalVictory());
        else finishShift(true);
        return;
      }
      if (state.levelCfg && state.levelCfg.usesCountdown && state.timeLeft <= 0) {
        if (state.level === 2) finishLevel2(false, "time_up", evaluateFinalVictory());
        else finishShift(false);
      }
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.shape === "steam") p.size += dt * 7.5;
    }

    for (let i = state.floatingTexts.length - 1; i >= 0; i -= 1) {
      const ft = state.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        state.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
    }
  }

  // Drawing helpers
  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillRoundRect(x, y, w, h, r, fill, stroke = null, lineWidth = 1.5) {
    roundRectPath(x, y, w, h, r);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
  }

  function drawStateHalo(x, y, w, h, r, stateName) {
    const pal = getStatePalette(stateName);
    if (!pal.halo) return;
    fillRoundRect(x - 4, y - 4, w + 8, h + 8, r + 4, pal.halo);
  }

  function drawCheckBadge(cx, cy, r = 8.5, bg = "#2E8547") {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.45, cy + r * 0.05);
    ctx.lineTo(cx - r * 0.1, cy + r * 0.38);
    ctx.lineTo(cx + r * 0.48, cy - r * 0.32);
    ctx.stroke();
  }

  function drawCrossBadge(cx, cy, r = 8.5, bg = "#C93B32") {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.38, cy - r * 0.38);
    ctx.lineTo(cx + r * 0.38, cy + r * 0.38);
    ctx.moveTo(cx + r * 0.38, cy - r * 0.38);
    ctx.lineTo(cx - r * 0.38, cy + r * 0.38);
    ctx.stroke();
  }

  // Distinct dashed coral-red outline + X badge for invalid actions (respects reduced motion)
  function drawInvalidCue(x, y, w, h, r) {
    ctx.save();
    roundRectPath(x - 2, y - 2, w + 4, h + 4, r + 2);
    ctx.fillStyle = "rgba(217, 56, 50, 0.14)";
    ctx.fill();
    ctx.strokeStyle = "#D93832";
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    drawCrossBadge(x + w - 4, y + 4, 8.5, "#C93B32");
  }

  // Crisp glowing emerald outline for valid/completed state
  function drawSuccessOutline(x, y, w, h, r) {
    ctx.save();
    roundRectPath(x - 2, y - 2, w + 4, h + 4, r + 2);
    ctx.strokeStyle = "#2E9E4D";
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.restore();
  }

  function drawBackground() {
    const isRushLayout = state.level === 2;
    const wallGrad = ctx.createLinearGradient(0, 48, 0, 272);
    wallGrad.addColorStop(0, isRushLayout ? "#EBD8C2" : "#EFE6DA");
    wallGrad.addColorStop(1, isRushLayout ? "#DEC5A7" : "#E3D6C6");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 48, W, 224);

    ctx.fillStyle = "rgba(155, 134, 112, 0.055)";
    for (let x = 0; x < W; x += 48) {
      ctx.fillRect(x, 48, 18, 180);
    }

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(62, 222);
    ctx.lineTo(62, 128);
    ctx.arc(131, 128, 69, Math.PI, 0, false);
    ctx.lineTo(200, 222);
    ctx.closePath();
    const skyGrad = ctx.createLinearGradient(0, 58, 0, 222);
    skyGrad.addColorStop(0, "#C7DCE3");
    skyGrad.addColorStop(0.58, "#E3EDEE");
    skyGrad.addColorStop(1, "#F3EAD7");
    ctx.fillStyle = skyGrad;
    ctx.fill();
    ctx.clip();

    const cloudOffset = (worldTime * 4.5) % 210;
    ctx.fillStyle = "rgba(255, 255, 255, 0.52)";
    ctx.beginPath();
    ctx.arc(82 + cloudOffset - 60, 110, 15, 0, Math.PI * 2);
    ctx.arc(100 + cloudOffset - 60, 105, 20, 0, Math.PI * 2);
    ctx.arc(121 + cloudOffset - 60, 112, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#D4C2B3";
    ctx.fillRect(58, 188, 52, 40);
    ctx.fillStyle = "#C6B4A6";
    ctx.fillRect(106, 178, 50, 50);
    ctx.fillStyle = "#CFC0B2";
    ctx.fillRect(154, 194, 52, 34);
    ctx.fillStyle = "#BAC8B6";
    ctx.beginPath();
    ctx.arc(76, 184, 16, 0, Math.PI * 2);
    ctx.arc(92, 188, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "#BBA590";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(62, 222);
    ctx.lineTo(62, 128);
    ctx.arc(131, 128, 69, Math.PI, 0, false);
    ctx.lineTo(200, 222);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(131, 59);
    ctx.lineTo(131, 222);
    ctx.moveTo(62, 148);
    ctx.lineTo(200, 148);
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 250, 242, 0.28)";
    ctx.fillRect(0, 198, W, 27);
    ctx.strokeStyle = "rgba(155, 138, 118, 0.14)";
    ctx.lineWidth = 1;
    for (let y = 198; y <= 225; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    for (let row = 0; row < 3; row += 1) {
      const offset = row % 2 === 0 ? 0 : 16;
      for (let x = offset; x < W; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 198 + row * 9);
        ctx.lineTo(x, 207 + row * 9);
        ctx.stroke();
      }
    }

    fillRoundRect(318, 138, 324, 8, 3, "#C6B19C");
    fillRoundRect(344, 114, 20, 24, 4, "#DACAB8");
    fillRoundRect(370, 110, 22, 28, 4, "#BCC8BC");
    fillRoundRect(566, 113, 24, 25, 4, "#DCC2A0");
    fillRoundRect(410, 126, 16, 12, 3, "#E8DFD3");
    fillRoundRect(412, 115, 12, 11, 3, "#EDE5DB");
    ctx.fillStyle = "#A4B8A5";
    ctx.beginPath();
    ctx.ellipse(610, 121, 7, 13, -0.35, 0, Math.PI * 2);
    ctx.ellipse(622, 119, 7, 12, 0.35, 0, Math.PI * 2);
    ctx.ellipse(616, 112, 6.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    fillRoundRect(605, 123, 22, 15, 3, "#CCA58C");

    fillRoundRect(738, 72, 166, 94, 8, isRushLayout ? "#5B4A3D" : "#6E7B73", isRushLayout ? "#D49E48" : "#BDA994", 3);
    ctx.fillStyle = isRushLayout ? "rgba(255, 226, 152, 0.85)" : "rgba(248, 242, 232, 0.62)";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(isRushLayout ? "LEVEL 2 · RUSH" : "CAFE ROASTERY", 821, 95);
    ctx.font = "9.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "rgba(248, 242, 232, 0.48)";
    ctx.fillText(isRushLayout ? "Watch Pass Cart!" : "Small-Batch Beans", 821, 115);
    ctx.fillText(isRushLayout ? "Watch Steam Hood!" : "Steamed Milk", 821, 131);
    ctx.fillText(isRushLayout ? `6 Orders · ${formatClock(state.levelCfg.duration)}` : "Fresh Croissants", 821, 147);

    for (const lx of [266, 480, 694]) {
      ctx.strokeStyle = "rgba(128, 108, 90, 0.45)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(lx, 48);
      ctx.lineTo(lx, 74);
      ctx.stroke();

      const glow = ctx.createRadialGradient(lx, 86, 4, lx, 86, 56);
      glow.addColorStop(0, "rgba(255, 238, 194, 0.28)");
      glow.addColorStop(1, "rgba(255, 238, 194, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, 86, 56, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#CFAF7E";
      ctx.beginPath();
      ctx.moveTo(lx - 18, 84);
      ctx.quadraticCurveTo(lx, 65, lx + 18, 84);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#AAB9AC";
    ctx.fillRect(0, 225, W, 48);
    ctx.fillStyle = "#95A697";
    ctx.fillRect(0, 223, W, 4);
    ctx.strokeStyle = "rgba(255, 250, 240, 0.18)";
    ctx.lineWidth = 1.2;
    for (let x = 16; x < W; x += 60) {
      ctx.strokeRect(x, 234, 44, 31);
    }

    ctx.save();
    const beamGrad = ctx.createLinearGradient(86, 86, 420, 320);
    beamGrad.addColorStop(0, "rgba(255, 244, 214, 0.2)");
    beamGrad.addColorStop(1, "rgba(255, 244, 214, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(64, 92);
    ctx.lineTo(200, 72);
    ctx.lineTo(470, 340);
    ctx.lineTo(232, 340);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = "rgba(244, 236, 224, 0.18)";
    ctx.fillRect(0, 48, W, 224);

    for (const mote of state.sunMotes) {
      ctx.fillStyle = `rgba(255, 250, 230, ${mote.alpha})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCustomer(slotIndex) {
    const cust = state.customers[slotIndex];
    const custObj = getCustomerObj(slotIndex);
    const cxCenter = custObj.meta.centerX;

    // Draw completed state celebration card briefly after serving
    if (!cust && custObj.state === "completed") {
      const bx = cxCenter - 68;
      const by = 112;
      drawStateHalo(bx, by, 136, 54, 12, "completed");
      fillRoundRect(bx, by, 136, 54, 12, "#E4F6E2", "#2E8547", 2.8);
      drawCheckBadge(cxCenter - 40, by + 27, 10, "#2E8547");
      ctx.textAlign = "left";
      ctx.fillStyle = "#1E5B2F";
      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      ctx.fillText("SERVED!", cxCenter - 22, by + 24);
      ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = "#2E7D45";
      ctx.fillText(`+$${custObj.lastEarned} earned`, cxCenter - 22, by + 40);
      return;
    }

    if (!cust) {
      fillRoundRect(cxCenter - 24, 254, 48, 10, 5, "rgba(95, 78, 62, 0.1)");
      return;
    }

    const slideY = motionReduced ? 0 : (1 - cust.enterAnim) * 30;
    const bob = motionReduced ? 0 : Math.sin(cust.bobPhase) * 2.2;
    const shakeX = motionReduced || cust.shake <= 0 ? 0 : Math.sin(worldTime * 55) * 5.5;
    const cx = cxCenter + shakeX;
    const baseY = 276 + slideY + bob;

    const ratio = state.hazardsActive ? Math.max(0, cust.patience / cust.maxPatience) : 1;
    const matchesTray = trayItems().length > 0 && evaluateAttempt(cust.expectedOrder, trayItems()).exactMatch;

    if (custObj.state === "selected") {
      const pulse = 0.55 + Math.sin(worldTime * 7) * 0.25;
      ctx.save();
      ctx.fillStyle = `rgba(246, 195, 74, ${pulse * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(cx, 194, 66, 78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = cust.shirt;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 18, 41, 43, 0, Math.PI, 0, false);
    ctx.lineTo(cx + 41, baseY + 8);
    ctx.lineTo(cx - 41, baseY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#3A2215";
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (cust.hasScarf) {
      fillRoundRect(cx - 24, baseY - 52, 48, 14, 7, "#FFF3DC", "#5C3D26", 1.8);
    }

    ctx.fillStyle = cust.skin;
    ctx.fillRect(cx - 9, baseY - 62, 18, 18);

    ctx.fillStyle = cust.skin;
    ctx.beginPath();
    ctx.arc(cx, baseY - 82, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#3A2215";
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.fillStyle = cust.hair;
    if (cust.hairStyle === 0) {
      ctx.beginPath();
      ctx.arc(cx, baseY - 86, 28.5, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(cx + 31, baseY - 65);
      ctx.lineTo(cx - 31, baseY - 65);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cust.skin;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 77, 22, 19, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (cust.hairStyle === 1) {
      ctx.beginPath();
      ctx.arc(cx, baseY - 89, 26, Math.PI, 0, false);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - 10, baseY - 101, 12, 0, Math.PI * 2);
      ctx.arc(cx + 6, baseY - 104, 13, 0, Math.PI * 2);
      ctx.arc(cx + 16, baseY - 96, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (cust.hairStyle === 2) {
      ctx.beginPath();
      ctx.arc(cx, baseY - 89, 27, Math.PI, 0, false);
      ctx.fillStyle = "#B84D3D";
      ctx.fill();
      fillRoundRect(cx - 28, baseY - 95, 56, 11, 5.5, "#943A2C", "#4E1D16", 1.8);
      ctx.fillStyle = "#FFF4DD";
      ctx.beginPath();
      ctx.arc(cx, baseY - 116, 6.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx, baseY - 109, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, baseY - 88, 27, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
    }

    ctx.fillStyle = ratio < 0.3 ? "rgba(218, 72, 62, 0.38)" : "rgba(232, 138, 128, 0.3)";
    ctx.beginPath();
    ctx.ellipse(cx - 13.5, baseY - 74, 4.8, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 13.5, baseY - 74, 4.8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    const eyeY = baseY - 81;
    if (cust.blinking) {
      ctx.strokeStyle = "#24150D";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 12, eyeY);
      ctx.lineTo(cx - 5, eyeY);
      ctx.moveTo(cx + 5, eyeY);
      ctx.lineTo(cx + 12, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#24150D";
      ctx.beginPath();
      ctx.arc(cx - 9, eyeY, 2.8, 0, Math.PI * 2);
      ctx.arc(cx + 9, eyeY, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx - 8.2, eyeY - 1, 0.95, 0, Math.PI * 2);
      ctx.arc(cx + 9.8, eyeY - 1, 0.95, 0, Math.PI * 2);
      ctx.fill();
    }

    if (cust.hasGlasses) {
      ctx.strokeStyle = "#3B2316";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(cx - 9, eyeY, 6.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 9, eyeY, 6.8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 2.2, eyeY);
      ctx.lineTo(cx + 2.2, eyeY);
      ctx.stroke();
    }

    if (ratio < 0.36) {
      ctx.strokeStyle = "#3E2314";
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(cx - 14, eyeY - 8.5);
      ctx.lineTo(cx - 5, eyeY - 5);
      ctx.moveTo(cx + 14, eyeY - 8.5);
      ctx.lineTo(cx + 5, eyeY - 5);
      ctx.stroke();
    }

    ctx.strokeStyle = "#4A2418";
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (ratio >= 0.55) {
      ctx.arc(cx, baseY - 73, 6, 0.15 * Math.PI, 0.85 * Math.PI);
    } else if (ratio >= 0.28) {
      ctx.moveTo(cx - 5.5, baseY - 70);
      ctx.lineTo(cx + 5.5, baseY - 70);
    } else {
      ctx.arc(cx, baseY - 64, 6, 1.15 * Math.PI, 1.85 * Math.PI);
    }
    ctx.stroke();

    // Order bubble reflecting idle vs selected state
    const bx = cx - 80;
    const by = 66;
    const bw = 160;
    const bh = 74;
    const pal = getStatePalette(custObj.state);
    const borderColor = ratio < 0.28 && custObj.state === "idle" ? "#C94C44" : custObj.state === "selected" ? pal.border : "#5A3822";
    const borderW = custObj.state === "selected" ? pal.borderWidth : 2.3;

    if (custObj.state === "selected") drawStateHalo(bx, by, bw, bh, 11, "selected");
    fillRoundRect(bx + 2, by + 4, bw, bh, 11, "rgba(42, 26, 16, 0.18)");

    ctx.fillStyle = custObj.state === "selected" ? "#FFFDF4" : "#FFFDF8";
    ctx.beginPath();
    ctx.moveTo(cx - 8, by + bh - 1);
    ctx.lineTo(cx + 8, by + bh - 1);
    ctx.lineTo(cx, by + bh + 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderW;
    ctx.stroke();

    fillRoundRect(bx, by, bw, bh, 11, "#FFFDF8", borderColor, borderW);

    ctx.textAlign = "left";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#2F1A0F";
    ctx.fillText(cust.recipe.name, bx + 9, by + 18);

    ctx.textAlign = "right";
    ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#2D7A41";
    ctx.fillText(`$${cust.recipe.price}`, bx + bw - 9, by + 18);

    const ings = cust.expectedOrder;
    const pillW = 31;
    const gap = 5;
    const totalW = ings.length * pillW + (ings.length - 1) * gap;
    let px = cx - totalW * 0.5;
    const py = by + 26;
    for (let idx = 0; idx < ings.length; idx += 1) {
      const ing = ings[idx];
      const matchedAtPos = trayItems()[idx] === ing;
      drawIngredientChip(px, py, pillW, 25, ing, matchedAtPos);
      ctx.fillStyle = matchedAtPos ? "#266B38" : "#6B4E35";
      ctx.font = "bold 8px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${idx + 1}`, px + 6, py + 9);
      px += pillW + gap;
    }

    const barX = bx + 9;
    const barY = by + 58;
    const barW = bw - 18;
    fillRoundRect(barX, barY, barW, 8, 4, "#E6DAC8");
    const barColor = !state.hazardsActive ? "#4C9A63" : ratio >= 0.55 ? "#4C9A63" : ratio >= 0.28 ? "#E09F3E" : "#D14949";
    if (ratio > 0) fillRoundRect(barX, barY, Math.max(6, barW * ratio), 8, 4, barColor);

    // Always display customer serve binding chip (emphasized when ready to serve)
    if (matchesTray) {
      fillRoundRect(cx - 42, by - 12, 84, 17, 8.5, "#E0961E", "#3B2316", 1.8);
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`SERVE [${custObj.meta.key}]`, cx, by);
    } else {
      fillRoundRect(cx - 18, by - 10, 36, 15, 7.5, "#4E3220", "#D9B98A", 1.2);
      ctx.fillStyle = "#FFF4DC";
      ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`[${custObj.meta.key}]`, cx, by + 1);
    }
  }

  function drawIngredientChip(x, y, w, h, key, checked) {
    fillRoundRect(x, y, w, h, 6, checked ? "#DFF2DE" : "#F3E8D6", checked ? "#2E7D45" : "#B89A74", checked ? 2 : 1.4);
    drawIngredientIcon(x + w * 0.5, y + h * 0.5, key, 7.6);
    if (checked) drawCheckBadge(x + w - 3, y + 3, 5.5, "#2E8547");
  }

  function drawIngredientIcon(cx, cy, key, r) {
    if (key === "beans") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.45);
      ctx.fillStyle = "#4A2916";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.85, r * 1.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#9C6B43";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.bezierCurveTo(-r * 0.35, -r * 0.2, r * 0.35, r * 0.2, 0, r * 0.9);
      ctx.stroke();
      ctx.restore();
    } else if (key === "milk") {
      ctx.fillStyle = "#FAF7F2";
      ctx.strokeStyle = "#6F7E88";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 1.05);
      ctx.quadraticCurveTo(cx + r * 0.95, cy + r * 0.05, cx, cy + r * 0.95);
      ctx.quadraticCurveTo(cx - r * 0.95, cy + r * 0.05, cx, cy - r * 1.05);
      ctx.fill();
      ctx.stroke();
    } else if (key === "syrup") {
      fillRoundRect(cx - r * 0.55, cy - r * 0.65, r * 1.1, r * 1.55, 3, "#E29527", "#7F4B0C", 1.3);
      ctx.fillStyle = "#FAD78A";
      ctx.fillRect(cx - r * 0.22, cy - r * 0.4, r * 0.22, r * 1.0);
      ctx.fillStyle = "#6E3E09";
      ctx.fillRect(cx - r * 0.2, cy - r * 1.0, r * 0.4, r * 0.38);
    } else if (key === "pastry") {
      ctx.fillStyle = "#D48135";
      ctx.strokeStyle = "#743E12";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, r * 1.2, r * 0.72, 0, Math.PI, 0, false);
      ctx.quadraticCurveTo(cx, cy + r * 0.55, cx - r * 1.2, cy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#F4BF77";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy - r * 0.42);
      ctx.lineTo(cx - r * 0.3, cy + r * 0.15);
      ctx.moveTo(cx + r * 0.45, cy - r * 0.42);
      ctx.lineTo(cx + r * 0.3, cy + r * 0.15);
      ctx.stroke();
    }
  }

  function drawCounterAndPrepArea() {
    const topGrad = ctx.createLinearGradient(0, 272, 0, 294);
    topGrad.addColorStop(0, "#7E5132");
    topGrad.addColorStop(1, "#5C3921");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 272, W, 18);
    ctx.fillStyle = "#3E2413";
    ctx.fillRect(0, 288, W, 4);

    const deskGrad = ctx.createLinearGradient(0, 292, 0, H);
    deskGrad.addColorStop(0, "#4F301C");
    deskGrad.addColorStop(0.6, "#3F2515");
    deskGrad.addColorStop(1, "#311C10");
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, 292, W, H - 292);

    ctx.strokeStyle = "rgba(255, 224, 184, 0.05)";
    ctx.lineWidth = 1.2;
    for (let y = 320; y < 530; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 1. Tip Jar object (distinct idle / selected / completed states)
    const jar = state.objects.tipJar;
    const jarPal = getStatePalette(jar.state);
    const tipBounce = Math.sin(jar.bounce * Math.PI) * 6;
    const jx = jar.position.x;
    const jy = jar.position.y - tipBounce;
    if (jar.state !== "idle") drawStateHalo(jx, jy, jar.shape.w, jar.shape.h, jar.shape.r, jar.state);
    fillRoundRect(
      jx,
      jy,
      jar.shape.w,
      jar.shape.h,
      jar.shape.r,
      jar.state === "completed" ? "rgba(216, 246, 214, 0.56)" : jar.state === "selected" ? "rgba(255, 240, 198, 0.5)" : "rgba(226, 244, 248, 0.36)",
      jar.state === "idle" ? "rgba(255, 255, 255, 0.68)" : jarPal.border,
      jar.state === "idle" ? 1.8 : 2.8
    );
    fillRoundRect(jx + 4, jy - 6, 44, 9, 3, "#C59B57", "#6B4D1E", 1.5);
    const tx = jx + jar.shape.w * 0.5;
    for (let c = 0; c < jar.coins; c += 1) {
      ctx.fillStyle = "#F3BF4B";
      ctx.strokeStyle = "#9C6B14";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(tx + ((c % 3) - 1) * 10, jy + 45 - Math.floor(c / 3) * 7, 7.5, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    fillRoundRect(tx - 17, jy + 16, 34, 15, 3, "#FFF7E4", "#9F7B4E", 1.2);
    ctx.fillStyle = "#3D2514";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TIPS", tx, jy + 27);
    if (jar.state === "completed") drawCheckBadge(jx + jar.shape.w - 4, jy + 4, 7.5, "#2E8547");

    // Left counter status card
    const lowKeys = INGREDIENT_ORDER.filter((k) => getStation(k).stock <= 2);
    fillRoundRect(
      18,
      294,
      154,
      52,
      10,
      state.isTraining ? "#2D4B34" : "rgba(40, 23, 13, 0.78)",
      state.isTraining ? "#7CC485" : lowKeys.length ? "#E57A5F" : "#A17C54",
      1.8
    );
    ctx.textAlign = "left";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = state.isTraining ? "#B6E8B8" : "#D9B98A";
    ctx.fillText(state.isTraining ? "TRAINING MODE" : "SHIFT STATUS", 30, 311);
    ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = lowKeys.length && !state.isTraining ? "#FFB5A5" : "#FFF6E5";
    ctx.fillText(
      state.isTraining
        ? mode === "training_done"
          ? "All 3 Done ✓"
          : state.trainingStep === 0
          ? "1. Brew Espresso"
          : state.trainingStep === 1
          ? "1. Serve Espresso"
          : state.trainingStep === 2
          ? "2. Make a Latte"
          : "3. Restock Beans"
        : lowKeys.length
        ? `Low: ${lowKeys.map((k) => INGREDIENT_META[k].label).join(", ")}`
        : `${getShiftPhase(state.elapsed)} · Stock OK`,
      30,
      331
    );

    // 2. Prep Tray object (distinct idle / selected / completed states)
    const tray = state.objects.prepTray;
    const trayPal = getStatePalette(tray.state);
    const items = tray.items;
    const shakeX = motionReduced || tray.shake <= 0 ? 0 : Math.sin(worldTime * 60) * 5;
    const popScale = motionReduced ? 1 : 1 + Math.sin(tray.pop * Math.PI) * 0.05;
    ctx.save();
    ctx.translate(tray.position.x + tray.shape.w * 0.5 + shakeX, tray.position.y + tray.shape.h * 0.5);
    ctx.scale(popScale, popScale);
    ctx.translate(-(tray.position.x + tray.shape.w * 0.5), -(tray.position.y + tray.shape.h * 0.5));

    if (tray.state !== "idle") drawStateHalo(tray.position.x, tray.position.y, tray.shape.w, tray.shape.h, tray.shape.r, tray.state);
    fillRoundRect(tray.position.x + 2, tray.position.y + 4, tray.shape.w, tray.shape.h, tray.shape.r, "rgba(14, 7, 3, 0.35)");
    fillRoundRect(
      tray.position.x,
      tray.position.y,
      tray.shape.w,
      tray.shape.h,
      tray.shape.r,
      tray.state === "completed" ? "#D5EED3" : tray.state === "selected" ? "#F7E2B6" : "#E9D2AD",
      tray.state === "idle" ? "#C8A46E" : trayPal.border,
      tray.state === "idle" ? 2.5 : trayPal.borderWidth
    );
    fillRoundRect(
      tray.position.x + 8,
      tray.position.y + 6,
      tray.shape.w - 16,
      tray.shape.h - 12,
      9,
      tray.state === "completed" ? "#F1FBF0" : "#FFFBF2",
      tray.state === "completed" ? "#8AC78E" : "#D4BA94",
      1.5
    );

    ctx.textAlign = "left";
    const lastCheck = state.playerAttempt.lastCheck;
    const hasWrongFlash = Boolean(lastCheck && !lastCheck.ok);
    ctx.fillStyle = hasWrongFlash ? "#B8352E" : tray.state === "completed" ? "#266B38" : tray.state === "selected" ? "#9C610C" : "#5F3E24";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      hasWrongFlash
        ? `✗ STEP ${lastCheck.index + 1}: ${INGREDIENT_META[lastCheck.expected].label.toUpperCase()}`
        : tray.state === "completed"
        ? "TRAY · READY ✓"
        : tray.state === "selected"
        ? "TRAY · MIXING"
        : "PREP TRAY",
      tray.position.x + 16,
      tray.position.y + 20
    );

    const hasBeans = items.includes("beans");
    const hasMilk = items.includes("milk");
    const hasSyrup = items.includes("syrup");
    const hasPastry = items.includes("pastry");

    const cupX = tray.position.x + 68;
    const cupY = tray.position.y + 42;
    if (hasBeans || hasMilk || hasSyrup) {
      ctx.fillStyle = "#DFD2BE";
      ctx.beginPath();
      ctx.ellipse(cupX, cupY + 14, 32, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F5EFE6";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cupX + 20, cupY + 2, 8.5, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      fillRoundRect(cupX - 21, cupY - 13, 42, 27, 8, "#FFFFFF", "#8C7B65", 1.8);
      ctx.beginPath();
      ctx.ellipse(cupX, cupY - 11, 17, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = hasMilk ? "#DEC096" : hasBeans ? "#4A2916" : "#E69B2B";
      ctx.fill();
      if (hasBeans && hasMilk) {
        ctx.fillStyle = "#FFF8EC";
        ctx.beginPath();
        ctx.arc(cupX - 3, cupY - 11, 3, 0, Math.PI * 2);
        ctx.arc(cupX + 3, cupY - 11, 3, 0, Math.PI * 2);
        ctx.moveTo(cupX - 6, cupY - 10);
        ctx.lineTo(cupX, cupY - 6);
        ctx.lineTo(cupX + 6, cupY - 10);
        ctx.fill();
      }
      if (hasSyrup) {
        ctx.strokeStyle = "#C97512";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cupX - 9, cupY - 11);
        ctx.quadraticCurveTo(cupX, cupY - 16, cupX + 9, cupY - 11);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = "#C9B08E";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(cupX, cupY + 4, 24, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const plateX = tray.position.x + 140;
    const plateY = tray.position.y + 42;
    if (hasPastry) {
      ctx.fillStyle = "#EAE0CF";
      ctx.strokeStyle = "#9F8F76";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(plateX, plateY + 9, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawIngredientIcon(plateX, plateY + 1, "pastry", 14.5);
    }

    const chipBaseX = tray.position.x + 190;
    for (let i = 0; i < INGREDIENT_ORDER.length; i += 1) {
      const k = INGREDIENT_ORDER[i];
      const active = items.includes(k);
      const sx = chipBaseX + (i % 2) * 76;
      const sy = tray.position.y + 13 + Math.floor(i / 2) * 26;
      fillRoundRect(sx, sy, 66, 21, 6, active ? "#DFF2DE" : "#F2E9DB", active ? "#2E7D45" : "#CEB99C", active ? 1.8 : 1.2);
      drawIngredientIcon(sx + 14, sy + 10.5, k, 6.2);
      ctx.fillStyle = active ? "#245F36" : "#8F7A62";
      ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(INGREDIENT_META[k].label, sx + 26, sy + 14);
    }

    if (hasWrongFlash) {
      drawInvalidCue(tray.position.x, tray.position.y, tray.shape.w, tray.shape.h, tray.shape.r);
    } else if (tray.state === "completed") {
      drawSuccessOutline(tray.position.x, tray.position.y, tray.shape.w, tray.shape.h, tray.shape.r);
      drawCheckBadge(tray.position.x + tray.shape.w - 4, tray.position.y + 4, 8.5, "#2E8547");
    }

    // Level 2-only freshness bar along bottom rim of Prep Tray
    if (state.levelConstraints && items.length > 0 && state.levelConstraints.trayFreshnessSeconds > 0) {
      const freshRatio = Math.max(0, 1 - state.playerAttempt.trayAgeSeconds / state.levelConstraints.trayFreshnessSeconds);
      const fx = tray.position.x + 14;
      const fy = tray.position.y + tray.shape.h - 10;
      const fw = tray.shape.w - 28;
      fillRoundRect(fx, fy, fw, 5, 2.5, "#E0D1B8");
      fillRoundRect(fx, fy, Math.max(4, fw * freshRatio), 5, 2.5, freshRatio > 0.45 ? "#4C9A63" : freshRatio > 0.22 ? "#E09F3E" : "#D14949");
    }
    ctx.restore();

    // 3. Clear Button object (distinct idle / selected / completed states)
    const clearBtn = state.objects.clearButton;
    const clearPal = getStatePalette(clearBtn.state);
    if (clearBtn.state !== "idle") drawStateHalo(clearBtn.position.x, clearBtn.position.y, clearBtn.shape.w, clearBtn.shape.h, clearBtn.shape.r, clearBtn.state);
    fillRoundRect(
      clearBtn.position.x,
      clearBtn.position.y,
      clearBtn.shape.w,
      clearBtn.shape.h,
      clearBtn.shape.r,
      clearBtn.state === "completed" ? "#2E8547" : clearBtn.state === "selected" ? "#D64E43" : "#654733",
      clearBtn.state === "idle" ? "#8F6E56" : clearBtn.state === "completed" ? "#C5F2C6" : clearPal.border,
      clearBtn.state === "idle" ? 1.8 : 2.8
    );
    ctx.fillStyle = clearBtn.state === "idle" ? "#C1AC9A" : "#FFFFFF";
    ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(clearBtn.state === "completed" ? "DONE" : "CLEAR", clearBtn.position.x + clearBtn.shape.w * 0.5, clearBtn.position.y + 22);
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(clearBtn.state === "completed" ? "✓" : "[X]", clearBtn.position.x + clearBtn.shape.w * 0.5, clearBtn.position.y + 37);

    // Right status guidance card
    const matchCount = state.customers.filter((c) => c && items.length > 0 && arraysMatchSet(items, c.recipe.ingredients)).length;
    fillRoundRect(
      STATUS_CARD.x,
      STATUS_CARD.y,
      STATUS_CARD.w,
      STATUS_CARD.h,
      10,
      matchCount > 0 ? "#387442" : "rgba(40, 23, 13, 0.78)",
      matchCount > 0 ? "#B8EBB3" : "#A17C54",
      1.8
    );
    ctx.textAlign = "left";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = matchCount > 0 ? "#D8F6D5" : "#D9B98A";
    ctx.fillText(matchCount > 0 ? "READY TO SERVE" : state.isTraining ? "PRACTICE GOAL" : "ORDER QUEUE", STATUS_CARD.x + 12, STATUS_CARD.y + 17);
    ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#FFF7E8";
    const activeCustomers = state.customers.filter(Boolean).length;
    let statusMsg = `${activeCustomers}/${MAX_SLOTS} seats waiting`;
    if (matchCount > 0) statusMsg = "Click glowing customer!";
    else if (state.isTraining) {
      if (state.trainingStep === 0) statusMsg = "Brew Espresso with Beans";
      else if (state.trainingStep === 2) statusMsg = "Brew Beans + Steam Milk";
      else if (state.trainingStep === 3) statusMsg = "Click Restock on Beans [Q]";
    } else if (state.level === 1) {
      statusMsg = `Win: 4 orders · Fail: 0% sat`;
    } else if (state.level === 2) {
      statusMsg = state.blockerWarningTimer > 0 ? "Blocked! Wait a beat" : "6 orders · Watch carts!";
    }
    ctx.fillText(statusMsg, STATUS_CARD.x + 12, STATUS_CARD.y + 37);
  }

  function drawStations() {
    for (const key of INGREDIENT_ORDER) {
      const meta = INGREDIENT_META[key];
      const st = getStation(key);
      const rb = getRestockBtn(key);
      const stPal = getStatePalette(st.state);
      const rbPal = getStatePalette(rb.state);

      const stockRatio = st.stock / meta.maxStock;
      const lockedForLevel = !isStationAllowed(key);
      const shakeX = motionReduced || st.shake <= 0 ? 0 : Math.sin(worldTime * 55) * 5;
      const pulseLift = motionReduced
        ? 0
        : st.pulse > 0
        ? Math.sin(st.pulse * Math.PI) * 4
        : st.state === "selected" && !lockedForLevel
        ? 2
        : 0;

      const x = st.position.x + shakeX;
      const y = st.position.y - pulseLift;

      if (st.state !== "idle" && !lockedForLevel) drawStateHalo(x, y, st.shape.w, st.shape.h, st.shape.r, st.state);
      fillRoundRect(x + 2, y + 5, st.shape.w, st.shape.h, st.shape.r, "rgba(12, 6, 3, 0.42)");

      let bgTop = lockedForLevel ? "#C7B5A1" : "#FFF8EC";
      let bgBot = lockedForLevel ? "#AD9A85" : "#ECD7B8";
      if (!lockedForLevel && st.state === "selected") {
        bgTop = "#FFFFFF";
        bgBot = "#FBE9C0";
      } else if (!lockedForLevel && st.state === "completed") {
        bgTop = "#F1FBF0";
        bgBot = "#D2ECD0";
      }

      const bgGrad = ctx.createLinearGradient(x, y, x, y + st.shape.h);
      bgGrad.addColorStop(0, bgTop);
      bgGrad.addColorStop(1, bgBot);

      const border = lockedForLevel
        ? "#84705C"
        : st.stock === 0 && st.actionMode === "none" && st.state === "idle"
        ? (Math.sin(worldTime * 7) > 0 ? "#E3534A" : "#B8352E")
        : stPal.border;
      fillRoundRect(x, y, st.shape.w, st.shape.h, st.shape.r, bgGrad, border, lockedForLevel ? 1.8 : stPal.borderWidth);

      fillRoundRect(x + 10, y + 11, 52, 52, 10, lockedForLevel ? "#5E4F42" : st.state === "completed" ? "#265232" : "#382216", "#8C6340", 2);
      drawStationIllustration(x + 36, y + 37, key, st.actionMode === "brewing" ? st.progress : 0);

      fillRoundRect(x + st.shape.w - 30, y + 9, 21, 18, 5, lockedForLevel ? "#6D5C4E" : st.state === "selected" ? "#C27C10" : st.state === "completed" ? "#2E8547" : "#3E2414");
      ctx.fillStyle = "#FFF5E0";
      ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(meta.stationKey, x + st.shape.w - 19.5, y + 21.5);

      ctx.textAlign = "left";
      ctx.fillStyle = lockedForLevel ? "#594A3D" : "#2E1A0E";
      ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
      ctx.fillText(meta.label, x + 72, y + 25);

      const stockColor = lockedForLevel ? "#6B5A4C" : st.stock === 0 ? "#C94C44" : st.stock <= 2 ? "#C87918" : "#2E7A42";
      ctx.fillStyle = stockColor;
      ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(lockedForLevel ? "LEVEL 2+" : st.stock === 0 ? "EMPTY!" : `${st.stock}/${meta.maxStock} left`, x + 72, y + 43);

      fillRoundRect(x + 72, y + 50, 138, 9, 4.5, "#D9C6AB");
      if (stockRatio > 0) fillRoundRect(x + 72, y + 50, Math.max(7, 138 * stockRatio), 9, 4.5, stockColor);

      if (st.actionMode === "brewing" || st.actionMode === "restocking") {
        const px = x + 10;
        const py = y + 71;
        const pw = st.shape.w - 20;
        fillRoundRect(px, py, pw, 22, 8, "#D8C3A4");
        fillRoundRect(px, py, Math.max(10, pw * Math.min(1, st.progress)), 22, 8, st.actionMode === "brewing" ? "#3D9154" : "#DE942B");
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(st.actionMode === "brewing" ? `Preparing ${meta.label}...` : `Restocking ${meta.label}...`, px + pw * 0.5, py + 15);
      } else {
        ctx.textAlign = "left";
        ctx.fillStyle = st.state === "completed" ? "#266B38" : st.stock === 0 ? "#B8352E" : "#5D4029";
        ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
        ctx.fillText(
          st.state === "completed" ? "Ready ✓" : st.stock === 0 ? "Restock →" : `Prep (${meta.prepTime.toFixed(1)}s)`,
          x + 12,
          y + 86
        );

        // Restock button object with distinct idle / selected / completed styling
        const rx = rb.position.x + shakeX;
        const ry = rb.position.y - pulseLift;
        const fillCol = rb.state === "completed"
          ? "#2E8547"
          : rb.state === "selected"
          ? "#E99B24"
          : st.stock === 0
          ? "#D9564A"
          : "#C98524";
        fillRoundRect(rx, ry, rb.shape.w, rb.shape.h, rb.shape.r, fillCol, rb.state === "idle" ? "#FFF5DE" : rbPal.border, rb.state === "idle" ? 1.4 : 2.2);
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "bold 9.4px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        const rbLabel = lockedForLevel
          ? "Locked"
          : rb.state === "completed"
          ? "Full ✓"
          : state.isTraining
          ? `Restock Free [${meta.restockKey}]`
          : `Restock $${state.level === 1 ? LEVEL1_RESTOCK_COST : meta.restockCost} [${meta.restockKey}]`;
        ctx.fillText(rbLabel, rx + rb.shape.w * 0.5, ry + 15);
      }

      const lastCheck = state.playerAttempt.lastCheck;
      const isInvalidTarget = Boolean(lastCheck && !lastCheck.ok && lastCheck.actual === key);
      if (isInvalidTarget) {
        drawInvalidCue(x, y, st.shape.w, st.shape.h, st.shape.r);
      } else if (st.state === "completed" && !lockedForLevel) {
        drawSuccessOutline(x, y, st.shape.w, st.shape.h, st.shape.r);
        drawCheckBadge(x + st.shape.w - 4, y + 4, 8.5, "#2E8547");
      }
    }
  }

  function drawFirstInteractionHint() {
    if (!state.isTraining || !state.firstHintActive) return;
    const s = getStation("beans");
    const bounce = Math.sin(worldTime * 6) * 4;
    const cx = s.position.x + s.shape.w * 0.5;
    const bw = 152;
    const bh = 28;
    const bx = cx - bw * 0.5;
    const by = s.position.y - 40 + bounce;

    fillRoundRect(bx + 1, by + 3, bw, bh, 14, "rgba(18, 9, 4, 0.36)");
    fillRoundRect(bx, by, bw, bh, 14, "#311C10", "#FFD166", 2.4);

    ctx.fillStyle = "#FFD166";
    ctx.beginPath();
    ctx.moveTo(cx - 7, by + bh - 1);
    ctx.lineTo(cx + 7, by + bh - 1);
    ctx.lineTo(cx, by + bh + 9);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#FFF6DC";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("Click Beans [1]", cx, by + 18);
  }

  function drawStationIllustration(cx, cy, key, brewProgress) {
    if (key === "beans") {
      fillRoundRect(cx - 17, cy - 17, 34, 34, 5, "#C9854B", "#7A4820", 1.5);
      fillRoundRect(cx - 11, cy - 8, 22, 9, 2, "#3D2A1F");
      fillRoundRect(cx - 8, cy + 5, 16, 10, 2, "#F5EFE6");
      if (brewProgress > 0) {
        ctx.strokeStyle = "#4B2B18";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 1);
        ctx.lineTo(cx, cy + 9);
        ctx.stroke();
      }
    } else if (key === "milk") {
      ctx.fillStyle = "#DCE3E8";
      ctx.strokeStyle = "#7D8B96";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 10, cy - 12);
      ctx.lineTo(cx + 9, cy - 12);
      ctx.lineTo(cx + 13, cy + 14);
      ctx.lineTo(cx - 13, cy + 14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 12, cy, 6, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 10, 8.5, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (key === "syrup") {
      drawIngredientIcon(cx, cy + 2, "syrup", 14.5);
    } else if (key === "pastry") {
      ctx.fillStyle = "rgba(255, 212, 136, 0.3)";
      ctx.strokeStyle = "#E8B774";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy + 6, 17, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawIngredientIcon(cx, cy + 3, "pastry", 11);
      fillRoundRect(cx - 18, cy + 6, 36, 5, 2.5, "#C8955A");
    }
  }

  function drawTopHUD() {
    const hud = state.frozenHudSnapshot || buildHudSnapshot();

    const hudGrad = ctx.createLinearGradient(0, 0, 0, 48);
    hudGrad.addColorStop(0, "#3A2214");
    hudGrad.addColorStop(1, "#2A180D");
    ctx.fillStyle = hudGrad;
    ctx.fillRect(0, 0, W, 48);
    ctx.fillStyle = hud.frozen ? "#7FC488" : "#D99B38";
    ctx.fillRect(0, 46.5, W, 2);

    // 1. Progress / Clock slot (no countdown in Training or Level 1; countdown only in Full Shift)
    if (hud.level === 0) {
      fillRoundRect(14, 7, 206, 34, 9, "#2D4F35", hud.frozen ? "#A8F0AE" : "#7FC488", hud.frozen ? 2.2 : 1.8);
      ctx.textAlign = "left";
      ctx.fillStyle = "#D7F6D5";
      ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.frozen ? "TRAINING · DONE ✓" : "TRAINING · NO TIMER", 26, 20);
      fillRoundRect(26, 25, 146, 9, 4.5, "#1E3824");
      if (hud.progressRatio > 0) {
        fillRoundRect(26, 25, Math.max(8, 146 * hud.progressRatio), 9, 4.5, "#8BE08F");
      }
      ctx.textAlign = "right";
      ctx.fillStyle = "#FFF8E6";
      ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.progressText, 208, 33);
    } else if (hud.level === 1) {
      // Compact Level 1 HUD: Goal progress bar + elapsed time (counts UP, no forced countdown)
      fillRoundRect(14, 7, 224, 34, 9, hud.frozen ? "#2D4F35" : "#433120", hud.frozen ? "#A8F0AE" : "#C99A4E", hud.frozen ? 2.2 : 1.6);
      ctx.textAlign = "left";
      ctx.fillStyle = hud.frozen ? "#D7F6D5" : "#F3D39E";
      ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.frozen ? `LVL 1 · DONE` : `LVL 1 GOAL`, 26, 20);
      ctx.textAlign = "right";
      ctx.fillStyle = "#FFF6E3";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.fillText(`⏱ ${formatClock(hud.elapsedSec)}`, 226, 20);

      fillRoundRect(26, 25, 162, 9, 4.5, "#281A10");
      if (hud.progressRatio > 0) {
        fillRoundRect(26, 25, Math.max(8, 162 * hud.progressRatio), 9, 4.5, "#67C875");
      }
      ctx.textAlign = "right";
      ctx.fillStyle = "#DDF8DC";
      ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.progressText, 226, 33);
    } else if (hud.level === 2) {
      const urgent = hud.timeLeftSec <= 18;
      fillRoundRect(14, 7, 224, 34, 9, hud.frozen ? "#2D4F35" : urgent ? "#6E231F" : "#4E2F1B", hud.frozen ? "#A8F0AE" : urgent ? "#E5655B" : "#E0A23A", hud.frozen ? 2.2 : 1.8);
      ctx.textAlign = "left";
      ctx.fillStyle = hud.frozen ? "#D7F6D5" : urgent ? "#FFC5BF" : "#F5D082";
      ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.frozen ? "LVL 2 · DONE" : "LVL 2 GOAL", 26, 20);
      ctx.textAlign = "right";
      ctx.fillStyle = urgent ? "#FFD1CC" : "#FFF6E3";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.fillText(`⏱ ${formatClock(hud.timeLeftSec)}`, 226, 20);

      fillRoundRect(26, 25, 162, 9, 4.5, "#281A10");
      if (hud.progressRatio > 0) {
        fillRoundRect(26, 25, Math.max(8, 162 * hud.progressRatio), 9, 4.5, "#E0A23A");
      }
      ctx.textAlign = "right";
      ctx.fillStyle = "#FFF1CF";
      ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.progressText, 226, 33);
    } else {
      const urgent = hud.timeLeftSec <= 20;
      fillRoundRect(14, 7, 186, 34, 9, urgent ? "#6E231F" : "#4E3220", hud.frozen ? "#A8F0AE" : urgent ? "#E5655B" : "#7D5636", hud.frozen ? 2 : 1.5);
      ctx.textAlign = "left";
      ctx.fillStyle = urgent ? "#FFC5BF" : "#F3D39E";
      ctx.font = "bold 17px 'Trebuchet MS', sans-serif";
      ctx.fillText(`⏱ ${formatClock(hud.timeLeftSec)}`, 25, 30);
      ctx.fillStyle = "#E5CFB1";
      ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(hud.frozen ? "DONE" : hud.label, 108, 28.5);
    }

    const scoreX = hud.level === 1 || hud.level === 2 ? 248 : hud.level === 0 ? 230 : 210;
    const scoreW = hud.level === 1 || hud.level === 2 ? 174 : 184;
    fillRoundRect(scoreX, 7, scoreW, 34, 9, "#4A2F1E", "#7D5636", 1.5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.fillText(hud.level === 1 || hud.level === 2 ? "SCORE / PROFIT" : "PROFIT", scoreX + 11, 19);
    ctx.fillStyle = hud.netProfit < 0 ? "#F29189" : "#9AE29E";
    ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${hud.netProfit < 0 ? "-" : ""}$${Math.abs(hud.netProfit)}`, scoreX + 11, 36);
    ctx.fillStyle = "#F5D289";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`REV $${hud.revenue}`, scoreX + scoreW - 10, 28.5);

    const servedX = scoreX + scoreW + 10;
    const servedW = hud.level === 1 ? 196 : 196;
    fillRoundRect(servedX, 7, servedW, 34, 9, "#4A2F1E", "#7D5636", 1.5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.fillText("SERVED", servedX + 11, 19);
    ctx.fillStyle = "#FFF3DC";
    ctx.font = "bold 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${hud.served}`, servedX + 11, 36);
    ctx.fillStyle = hud.level === 0 ? "#B5CDB7" : hud.level === 1 ? "#F4C187" : "#E89B90";
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      hud.level === 0 ? "HAZARDS OFF" : hud.level === 1 ? `ERR ${hud.errors}` : `MISS ${hud.missed}`,
      servedX + 54,
      28.5
    );
    if ((hud.level === 2 || hud.level === 3) && hud.combo >= 2) {
      fillRoundRect(servedX + 130, 13, 56, 22, 6, "#D48C22");
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${hud.combo}x 🔥`, servedX + 158, 28);
    }

    const satX = servedX + servedW + 10;
    const satW = W - 14 - satX;
    const sat = hud.satisfaction;
    const displaySat = hud.frozen ? sat : Math.max(0, Math.min(100, state.displaySatisfaction));
    const satColor = sat >= 60 ? "#5DB572" : sat >= 32 ? "#E8A73A" : "#D95149";
    fillRoundRect(satX, 7, satW, 34, 9, "#4A2F1E", hud.frozen ? "#A8F0AE" : "#7D5636", 1.5);
    ctx.textAlign = "left";
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.fillText(hud.level === 0 ? "SATISFACTION (SAFE)" : hud.frozen ? "SATISFACTION (FINAL)" : "SATISFACTION", satX + 12, 20);
    ctx.textAlign = "right";
    ctx.fillStyle = "#FFF4E0";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${Math.round(sat)}%`, satX + satW - 12, 20);

    fillRoundRect(satX + 12, 25, satW - 24, 9, 4.5, "#2C1A10");
    if (displaySat > 0) fillRoundRect(satX + 12, 25, Math.max(8, (satW - 24) * (displaySat / 100)), 9, 4.5, satColor);
  }

  function drawBottomRecipeStrip() {
    ctx.fillStyle = "#2E1B10";
    ctx.fillRect(0, 484, W, 56);
    ctx.fillStyle = "#8C633D";
    ctx.fillRect(0, 484, W, 2);

    const cardW = 128;
    const gap = 7;
    const startX = (W - (RECIPES.length * cardW + (RECIPES.length - 1) * gap)) * 0.5;
    const y = 492;

    for (let i = 0; i < RECIPES.length; i += 1) {
      const r = RECIPES[i];
      const cfg = state.levelCfg || getLevelConfig(state.level);
      const unlocked = !state.hazardsActive
        ? mode === "title" || r.trainingAllowed
        : state.level === 1 || state.level === 2
        ? cfg.allowedRecipes.includes(r.id)
        : state.elapsed >= r.unlockAt;
      const rx = startX + i * (cardW + gap);

      fillRoundRect(rx, y, cardW, 40, 8, unlocked ? "#553622" : "#27170E", unlocked ? "#A37B4E" : "#442D1E", 1.2);

      ctx.textAlign = "left";
      ctx.font = "bold 9.8px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = unlocked ? "#FBEAD0" : "#7F6753";
      ctx.fillText(r.name, rx + 7, y + 15);

      ctx.textAlign = "right";
      ctx.fillStyle = unlocked ? "#9DE0A0" : "#6E5846";
      ctx.fillText(unlocked ? `$${r.price}` : state.level === 3 ? `${r.unlockAt}s` : "Later", rx + cardW - 7, y + 15);

      let dx = rx + 12;
      for (const ing of r.ingredients) {
        const meta = INGREDIENT_META[ing];
        ctx.fillStyle = unlocked ? meta.color : "#4A362A";
        ctx.beginPath();
        ctx.arc(dx, y + 28, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = unlocked ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.1)";
        ctx.lineWidth = 1;
        ctx.stroke();
        dx += 14;
      }
    }
  }

  function drawCornerBrackets() {
    ctx.strokeStyle = "rgba(242, 190, 92, 0.55)";
    ctx.lineWidth = 2;
    const len = 10;
    const pad = 2;
    ctx.beginPath();
    ctx.moveTo(pad, pad + len);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + len, pad);
    ctx.moveTo(W - pad - len, pad);
    ctx.lineTo(W - pad, pad);
    ctx.lineTo(W - pad, pad + len);
    ctx.moveTo(pad, H - pad - len);
    ctx.lineTo(pad, H - pad);
    ctx.lineTo(pad + len, H - pad);
    ctx.moveTo(W - pad - len, H - pad);
    ctx.lineTo(W - pad, H - pad);
    ctx.lineTo(W - pad, H - pad - len);
    ctx.stroke();
  }

  function drawParticlesAndPopups() {
    for (const p of state.particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = p.shape === "steam" ? a * 0.6 : a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of state.floatingTexts) {
      const a = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = `bold ${ft.size}px 'Trebuchet MS', sans-serif`;
      ctx.textAlign = "center";
      ctx.strokeStyle = "rgba(255, 250, 240, 0.9)";
      ctx.lineWidth = 3;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function drawLaneMarker(b, trackY, trackW) {
    const startX = b.minX;
    const isRight = b.vx > 0;
    const pulse = 0.55 + Math.sin(worldTime * 12) * 0.3;

    if (b.phase === "telegraph") {
      // High-visibility dashed warning lane BEFORE the blocker moves
      ctx.save();
      ctx.fillStyle = `rgba(229, 138, 36, ${0.14 + pulse * 0.14})`;
      ctx.fillRect(startX, trackY - 3, trackW, 10);
      ctx.strokeStyle = `rgba(235, 112, 38, ${0.65 + pulse * 0.3})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.moveTo(startX, trackY + 2);
      ctx.lineTo(startX + trackW, trackY + 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Directional chevrons & incoming badge
      ctx.fillStyle = "#B84718";
      ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      const midX = startX + trackW * 0.5;
      fillRoundRect(midX - 58, trackY - 12, 116, 15, 7.5, "#3E1F12", "#F5A63A", 1.4);
      ctx.fillStyle = "#FFE2A6";
      ctx.fillText(isRight ? ">>> LANE INCOMING" : "LANE INCOMING <<<", midX, trackY - 1.5);
    } else if (b.phase === "gap") {
      // Calm emerald lane cue showing clear safe window for passing
      ctx.fillStyle = "rgba(76, 175, 98, 0.22)";
      ctx.fillRect(startX, trackY - 2, trackW, 8);
      const midX = startX + trackW * 0.5;
      fillRoundRect(midX - 42, trackY - 12, 84, 15, 7.5, "#234A2D", "#7ED987", 1.3);
      ctx.fillStyle = "#D7F8D6";
      ctx.font = "bold 8.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`GAP ${b.phaseTimer.toFixed(1)}s · GO`, midX, trackY - 1.5);
    } else {
      // Subtle active track during movement
      ctx.fillStyle = "rgba(214, 166, 78, 0.42)";
      ctx.fillRect(startX, trackY, trackW, 4);
      ctx.fillStyle = "rgba(255, 224, 150, 0.75)";
      ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      const arrow = isRight ? "›" : "‹";
      for (let ax = startX + 36; ax < startX + trackW - 24; ax += 90) {
        ctx.fillText(arrow, ax, trackY + 5);
      }
    }
  }

  function drawMovingBlockers() {
    if (!state.levelCfg || !state.levelCfg.movingBlockers || !state.blockers.length) return;

    for (const b of state.blockers) {
      if (b.kind === "passCart") {
        drawLaneMarker(b, 267, b.maxX - b.minX + b.w);
        fillRoundRect(b.x + 2, b.y + 4, b.w, b.h, 8, "rgba(20, 10, 4, 0.38)");
        fillRoundRect(
          b.x,
          b.y,
          b.w,
          b.h,
          8,
          b.phase === "gap" ? "#4F6B4E" : "#6E4323",
          b.phase === "telegraph" ? "#FF8A3D" : b.phase === "gap" ? "#8CE093" : "#F0B94A",
          2.4
        );
        fillRoundRect(b.x + 5, b.y + 6, b.w - 10, 8, 3, b.phase === "gap" ? "#489957" : "#D9662B");
        ctx.fillStyle = "#FFF5DF";
        ctx.font = "bold 9.2px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.phase === "telegraph" ? "CART READY" : b.phase === "gap" ? "PARKED" : "PASS CART", b.x + b.w * 0.5, b.y + 27);
        ctx.fillStyle = "#2E1C12";
        ctx.beginPath();
        ctx.arc(b.x + 16, b.y + b.h + 1, 5, 0, Math.PI * 2);
        ctx.arc(b.x + b.w - 16, b.y + b.h + 1, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === "shutter") {
        drawLaneMarker(b, 366, b.maxX - b.minX + b.w);
        if (b.phase === "moving") {
          ctx.fillStyle = "rgba(224, 152, 42, 0.18)";
          ctx.fillRect(b.x, b.y + b.h, b.w, 104);
        }
        fillRoundRect(
          b.x,
          b.y,
          b.w,
          b.h,
          5,
          b.phase === "gap" ? "#489957" : b.phase === "telegraph" ? "#E06A28" : "#D97B29",
          "#3B2316",
          1.8
        );
        ctx.fillStyle = "#FFF9EC";
        ctx.font = "bold 8.5px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(b.phase === "gap" ? "OPEN" : "STEAM HOOD", b.x + b.w * 0.5, b.y + 10);
      }
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();

    for (let i = 0; i < MAX_SLOTS; i += 1) {
      drawCustomer(i);
    }

    drawCounterAndPrepArea();
    drawStations();
    drawMovingBlockers();
    drawFirstInteractionHint();
    drawTopHUD();
    drawBottomRecipeStrip();
    drawParticlesAndPopups();
    drawCornerBrackets();

    if (state.screenFlash > 0) {
      ctx.fillStyle = state.screenFlashColor;
      ctx.globalAlpha = state.screenFlash;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  function loop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(rawDt, 0.05);

    update(dt);
    render();

    rafId = window.requestAnimationFrame(loop);
  }

  function ensureSingleLoop() {
    if (!rafId) {
      lastTimestamp = 0;
      rafId = window.requestAnimationFrame(loop);
    }
  }

  function updateHover(px, py) {
    pointer.x = px;
    pointer.y = py;
    pointer.hoverId = null;

    if (!isActiveInteractionMode()) {
      canvas.style.cursor = "default";
      syncObjectStates();
      return;
    }

    for (const key of INGREDIENT_ORDER) {
      const st = getStation(key);
      const rb = getRestockBtn(key);
      if (st.actionMode === "none" && hitTest(rb, px, py)) {
        pointer.hoverId = rb.id;
        canvas.style.cursor = st.stock < INGREDIENT_META[key].maxStock ? "pointer" : "default";
        syncObjectStates();
        return;
      }
      if (hitTest(st, px, py)) {
        pointer.hoverId = st.id;
        canvas.style.cursor = "pointer";
        syncObjectStates();
        return;
      }
    }

    if (hitTest(state.objects.clearButton, px, py) && trayItems().length > 0) {
      pointer.hoverId = state.objects.clearButton.id;
      canvas.style.cursor = "pointer";
      syncObjectStates();
      return;
    }

    if (hitTest(state.objects.tipJar, px, py)) {
      pointer.hoverId = state.objects.tipJar.id;
      canvas.style.cursor = "default";
      syncObjectStates();
      return;
    }

    for (let i = 0; i < MAX_SLOTS; i += 1) {
      const cust = state.customers[i];
      if (!cust) continue;
      const custObj = getCustomerObj(i);
      const readyMatch = trayItems().length > 0 && evaluateAttempt(cust.expectedOrder, trayItems()).exactMatch;
      if (hitTestCustomerSprite(custObj, px, py, readyMatch)) {
        pointer.hoverId = custObj.id;
        canvas.style.cursor = "pointer";
        syncObjectStates();
        return;
      }
    }

    canvas.style.cursor = "default";
    syncObjectStates();
  }

  // Both keyboard and pointer map to the exact same action dispatcher
  function dispatchAction(action, source) {
    if (!action) return false;
    state.playerAttempt.lastAction = action.type;
    state.playerAttempt.lastSource = source;

    switch (action.type) {
      case "MUTE_TOGGLE":
        toggleMute();
        return true;
      case "PAUSE_TOGGLE":
        if (mode === "playing" || mode === "level1" || mode === "level2" || mode === "paused") togglePause();
        return true;
      case "RETRY":
        if (mode === "training" || mode === "training_done" || mode === "level1" || mode === "level2" || mode === "playing" || mode === "paused" || mode === "gameover") {
          retryCurrentMode();
        }
        return true;
      case "START":
        if (mode === "title") startTraining();
        else if (mode === "training_done") startLevel1();
        return true;
      case "PREP":
        if (isActiveInteractionMode()) triggerStation(action.key, source);
        return true;
      case "RESTOCK":
        if (isActiveInteractionMode()) triggerRestock(action.key);
        return true;
      case "SERVE":
        if (isActiveInteractionMode()) tryServeCustomer(action.index);
        return true;
      case "CLEAR_TRAY":
        if (isActiveInteractionMode()) dumpTray();
        return true;
      default:
        return false;
    }
  }

  function resolvePointerAction(px, py) {
    if (!isActiveInteractionMode()) return null;

    for (const key of INGREDIENT_ORDER) {
      const st = getStation(key);
      const rb = getRestockBtn(key);
      if (st.actionMode === "none" && hitTest(rb, px, py)) {
        return { type: "RESTOCK", key };
      }
      if (hitTest(st, px, py)) {
        return { type: "PREP", key };
      }
    }

    if (hitTest(state.objects.clearButton, px, py)) {
      return { type: "CLEAR_TRAY" };
    }

    for (let i = 0; i < MAX_SLOTS; i += 1) {
      const cust = state.customers[i];
      if (!cust) continue;
      const custObj = getCustomerObj(i);
      const readyMatch = trayItems().length > 0 && evaluateAttempt(cust.expectedOrder, trayItems()).exactMatch;
      if (hitTestCustomerSprite(custObj, px, py, readyMatch)) {
        return { type: "SERVE", index: i };
      }
    }

    return null;
  }

  function clearHeldInput() {
    heldKeys.clear();
    heldPointers.clear();
    pointer.inside = false;
    pointer.hoverId = null;
    updateCoordReadout(-1, -1, false);
    canvas.style.cursor = "default";
    syncObjectStates();
  }

  function handleCanvasClick(px, py) {
    const action = resolvePointerAction(px, py);
    if (action) dispatchAction(action, "pointer");
  }

  canvas.addEventListener("pointermove", (e) => {
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    pointer.inside = true;
    updateCoordReadout(x, y, true);
    updateHover(x, y);
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.inside = false;
    pointer.hoverId = null;
    updateCoordReadout(-1, -1, false);
    canvas.style.cursor = "default";
    syncObjectStates();
  });

  canvas.addEventListener("pointerdown", (e) => {
    const pid = e.pointerId !== undefined ? e.pointerId : 0;
    if (heldPointers.has(pid)) return;
    heldPointers.add(pid);
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    updateCoordReadout(x, y, true);
    updateHover(x, y);
    handleCanvasClick(x, y);
  });

  window.addEventListener("pointerup", (e) => {
    const pid = e.pointerId !== undefined ? e.pointerId : 0;
    heldPointers.delete(pid);
  });

  window.addEventListener("pointercancel", (e) => {
    const pid = e.pointerId !== undefined ? e.pointerId : 0;
    heldPointers.delete(pid);
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    // Ignore auto-repeat / already-held key so one press equals one action
    if (e.repeat || heldKeys.has(k)) return;

    if ((mode === "title" || mode === "training_done") && (k === "enter" || k === " ")) {
      e.preventDefault();
      heldKeys.add(k);
      dispatchAction({ type: "START" }, "keyboard");
      return;
    }

    const action = KEY_TO_ACTION[k];
    if (!action) return;

    if (k === "p" || k === "escape" || k === "backspace") {
      e.preventDefault();
    }
    heldKeys.add(k);
    dispatchAction(action, "keyboard");
  });

  window.addEventListener("keyup", (e) => {
    heldKeys.delete(e.key.toLowerCase());
  });

  window.addEventListener("blur", clearHeldInput);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearHeldInput();
  });

  function toggleMute() {
    audio.muted = !audio.muted;
    if (!audio.muted) audio.unlock();
    muteIcon.textContent = audio.muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", audio.muted ? "Unmute sound" : "Mute sound");
    emitCueVisual("idle");
  }

  startBtn.addEventListener("click", startTraining);
  if (level1Btn) level1Btn.addEventListener("click", startLevel1);
  skipShiftBtn.addEventListener("click", startShift);
  beginShiftBtn.addEventListener("click", startLevel1);
  if (jumpLevel2Btn) jumpLevel2Btn.addEventListener("click", startLevel2);
  practiceAgainBtn.addEventListener("click", startTraining);
  shiftBarBtn.addEventListener("click", () => {
    if (mode === "training" || mode === "training_done") startLevel1();
    else if (state.level === 1 && state.levelWon) startLevel2();
    else startShift();
  });
  resumeBtn.addEventListener("click", togglePause);
  pauseBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", retryCurrentMode);
  restartBtn.addEventListener("click", retryCurrentMode);
  if (summaryNextBtn) {
    summaryNextBtn.addEventListener("click", () => {
      if (state.level === 1) startLevel2();
      else startShift();
    });
  }
  // Play Again always restores the Tutorial (Training) cleanly
  if (playAgainBtn) {
    playAgainBtn.addEventListener("click", startTraining);
  }
  retryBarBtn.addEventListener("click", retryCurrentMode);
  muteBtn.addEventListener("click", toggleMute);

  window.addEventListener("resize", fitCanvasToWindow);

  // Enforce clean title-screen button state on fresh load
  pauseBtn.disabled = true;
  retryBarBtn.disabled = true;
  shiftBarBtn.hidden = true;

  fitCanvasToWindow();
  ensureSingleLoop();
})();
