(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");
  const stageArea = document.getElementById("stage-area");
  const canvasFrame = document.getElementById("canvas-frame");

  const startBtn = document.getElementById("start-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const restartBtn = document.getElementById("restart-btn");
  const retryBarBtn = document.getElementById("retry-bar-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const muteBtn = document.getElementById("mute-btn");
  const muteIcon = document.getElementById("mute-icon");
  const coordReadout = document.getElementById("coord-readout");

  const titleOverlay = document.getElementById("title-overlay");
  const pauseOverlay = document.getElementById("pause-overlay");
  const gameoverOverlay = document.getElementById("gameover-overlay");

  const summaryBadge = document.getElementById("summary-badge");
  const summaryTitle = document.getElementById("summary-title");
  const summaryStars = document.getElementById("summary-stars");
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
  const SHIFT_DURATION = 120; // 2-minute morning shift
  const MAX_SLOTS = 4;

  const INGREDIENT_META = {
    beans: {
      key: "beans",
      label: "Beans",
      short: "B",
      color: "#4B2B18",
      accent: "#7E4B2B",
      maxStock: 10,
      startStock: 8,
      restockCost: 6,
      prepTime: 1.05,
      restockTime: 1.15,
      stationKey: "1",
      restockKey: "Q"
    },
    milk: {
      key: "milk",
      label: "Milk",
      short: "M",
      color: "#F3EDE2",
      accent: "#C9BFB0",
      maxStock: 10,
      startStock: 8,
      restockCost: 6,
      prepTime: 1.0,
      restockTime: 1.15,
      stationKey: "2",
      restockKey: "W"
    },
    syrup: {
      key: "syrup",
      label: "Syrup",
      short: "S",
      color: "#E0952C",
      accent: "#F7C466",
      maxStock: 8,
      startStock: 6,
      restockCost: 6,
      prepTime: 0.55,
      restockTime: 1.0,
      stationKey: "3",
      restockKey: "E"
    },
    pastry: {
      key: "pastry",
      label: "Pastry",
      short: "P",
      color: "#CA7A32",
      accent: "#E8A65E",
      maxStock: 7,
      startStock: 5,
      restockCost: 7,
      prepTime: 0.95,
      restockTime: 1.25,
      stationKey: "4",
      restockKey: "T"
    }
  };

  const INGREDIENT_ORDER = ["beans", "milk", "syrup", "pastry"];

  const RECIPES = [
    { id: "espresso", name: "Espresso", ingredients: ["beans"], price: 6, unlockAt: 0, basePatience: 22 },
    { id: "latte", name: "Latte", ingredients: ["beans", "milk"], price: 9, unlockAt: 0, basePatience: 25 },
    { id: "croissant", name: "Croissant", ingredients: ["pastry"], price: 7, unlockAt: 0, basePatience: 21 },
    { id: "vanilla", name: "Sweet Shot", ingredients: ["beans", "syrup"], price: 9, unlockAt: 15, basePatience: 25 },
    { id: "caramel", name: "Caramel Latte", ingredients: ["beans", "milk", "syrup"], price: 13, unlockAt: 28, basePatience: 29 },
    { id: "combo", name: "Morning Combo", ingredients: ["beans", "milk", "pastry"], price: 15, unlockAt: 42, basePatience: 31 },
    { id: "signature", name: "House Set", ingredients: ["beans", "milk", "syrup", "pastry"], price: 19, unlockAt: 62, basePatience: 35 }
  ];

  // Native 960 x 540 playfield geometry (symmetric margins, zero overlap)
  const CUSTOMER_SLOTS = [
    { index: 0, x: 128, hitBox: { x: 40, y: 52, w: 176, h: 220 }, key: "A" },
    { index: 1, x: 362, hitBox: { x: 274, y: 52, w: 176, h: 220 }, key: "S" },
    { index: 2, x: 596, hitBox: { x: 508, y: 52, w: 176, h: 220 }, key: "D" },
    { index: 3, x: 830, hitBox: { x: 742, y: 52, w: 176, h: 220 }, key: "F" }
  ];

  const STATIONS = [
    { key: "beans", x: 18, y: 372, w: 222, h: 102, restock: { x: 130, y: 443, w: 100, h: 23 } },
    { key: "milk", x: 252, y: 372, w: 222, h: 102, restock: { x: 364, y: 443, w: 100, h: 23 } },
    { key: "syrup", x: 486, y: 372, w: 222, h: 102, restock: { x: 598, y: 443, w: 100, h: 23 } },
    { key: "pastry", x: 720, y: 372, w: 222, h: 102, restock: { x: 832, y: 443, w: 100, h: 23 } }
  ];

  const TRAY_RECT = { x: 292, y: 282, w: 356, h: 74 };
  const DUMP_BTN = { x: 662, y: 296, w: 58, h: 48 };
  const STATUS_CARD = { x: 736, y: 294, w: 206, h: 52 };

  const SKIN_TONES = ["#F6D4B8", "#E9BC98", "#D79E74", "#B87A52", "#8E5A3B"];
  const HAIR_COLORS = ["#2E1E16", "#5D3822", "#9A6234", "#C89552", "#3A3A44", "#7C3028"];
  const SHIRT_COLORS = ["#4D7C6F", "#C4634D", "#4F6D9A", "#9E6A94", "#B88A38", "#5C6D4E", "#8A4F4F"];

  // Web Audio synthesizer (no external audio assets)
  const audio = {
    ctx: null,
    muted: false,
    ensure() {
      if (this.muted) return null;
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
      this.tone(784, 784, 0.14, "triangle", 0.08, 0);
      this.tone(1046, 1046, 0.28, "triangle", 0.09, 0.09);
    },
    stationStart(key) {
      if (key === "beans") this.tone(240, 170, 0.16, "sawtooth", 0.035);
      if (key === "milk") this.tone(420, 560, 0.14, "sine", 0.04);
      if (key === "syrup") this.tone(520, 340, 0.09, "triangle", 0.06);
      if (key === "pastry") this.tone(330, 400, 0.12, "triangle", 0.05);
    },
    stationDone(key) {
      const pitch = { beans: 523, milk: 587, syrup: 659, pastry: 740 }[key] || 600;
      this.tone(pitch, pitch * 1.15, 0.12, "triangle", 0.06);
    },
    serve(fast) {
      this.tone(659, 659, 0.11, "triangle", 0.08, 0);
      this.tone(880, 880, 0.12, "triangle", 0.08, 0.07);
      if (fast) this.tone(1174, 1174, 0.22, "triangle", 0.09, 0.14);
    },
    restockStart() {
      this.tone(294, 349, 0.1, "square", 0.03, 0);
    },
    restockDone() {
      this.tone(440, 554, 0.12, "triangle", 0.06, 0);
      this.tone(659, 659, 0.14, "triangle", 0.06, 0.08);
    },
    error() {
      this.tone(200, 140, 0.16, "sawtooth", 0.05, 0);
    },
    dump() {
      this.tone(260, 110, 0.14, "triangle", 0.06, 0);
    },
    angryLeave() {
      this.tone(240, 180, 0.18, "sawtooth", 0.055, 0);
      this.tone(180, 130, 0.26, "sawtooth", 0.055, 0.12);
    },
    finish() {
      this.tone(523, 523, 0.15, "triangle", 0.08, 0);
      this.tone(659, 659, 0.15, "triangle", 0.08, 0.12);
      this.tone(784, 784, 0.18, "triangle", 0.08, 0.24);
      this.tone(1046, 1046, 0.38, "triangle", 0.1, 0.36);
    }
  };

  let mode = "title"; // "title" | "playing" | "paused" | "gameover"
  let rafId = 0;
  let lastTimestamp = 0;
  let worldTime = 0;
  let dpr = 1;

  const pointer = { x: -1, y: -1, inside: false, hoverId: null };
  const state = createFreshState();

  function createFreshState() {
    const stock = {};
    const stationState = {};
    for (const key of INGREDIENT_ORDER) {
      const m = INGREDIENT_META[key];
      stock[key] = m.startStock;
      stationState[key] = {
        mode: "idle", // "idle" | "brewing" | "restocking"
        progress: 0,
        duration: 1,
        pulse: 0,
        shake: 0
      };
    }

    return {
      elapsed: 0,
      timeLeft: SHIFT_DURATION,
      revenue: 0,
      restockSpent: 0,
      satisfaction: 100,
      served: 0,
      missed: 0,
      combo: 0,
      bestCombo: 0,
      tray: [],
      trayShake: 0,
      trayPop: 0,
      tipJarBounce: 0,
      customers: [null, null, null, null],
      spawnTimer: 0.7,
      particles: [],
      floatingTexts: [],
      sunMotes: Array.from({ length: 16 }, () => ({
        x: Math.random() * W,
        y: 54 + Math.random() * 290,
        r: 1.2 + Math.random() * 2.1,
        vx: 4 + Math.random() * 6,
        vy: -1.5 + Math.random() * 3,
        alpha: 0.14 + Math.random() * 0.25
      })),
      screenFlash: 0,
      screenFlashColor: "rgba(255, 255, 255, 0)",
      endedEarly: false,
      stock,
      stationState
    };
  }

  // Fit 960x540 logical canvas to the reserved stage container while preserving exact 16:9 ratio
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

  // Map client pointer coordinates into 960x540 logical canvas space through bounding rect
  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) {
      return { x: -1, y: -1 };
    }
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

  function hitRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  function getShiftPhase(elapsed) {
    if (elapsed < 30) return "Opening";
    if (elapsed < 65) return "Morning Rush";
    if (elapsed < 98) return "Peak Hour";
    return "Last Call";
  }

  function getAvailableRecipes(elapsed) {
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

  function spawnFloatingText(x, y, text, color = "#3b2316", size = 16) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      size,
      life: 1.0,
      maxLife: 1.0,
      vy: -36
    });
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

  function spawnSteam(x, y, count = 2, alpha = 0.42) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x: x + (Math.random() - 0.5) * 14,
        y,
        vx: (Math.random() - 0.5) * 12,
        vy: -24 - Math.random() * 18,
        size: 4.5 + Math.random() * 4.5,
        color: `rgba(255, 252, 245, ${alpha})`,
        gravity: -14,
        life: 0.7 + Math.random() * 0.4,
        maxLife: 1.1,
        shape: "steam"
      });
    }
  }

  function makeCustomer(slotIndex) {
    const pool = getAvailableRecipes(state.elapsed);
    const weighted = [];
    for (const r of pool) {
      weighted.push(r);
      if (r.unlockAt > 0 && state.elapsed - r.unlockAt < 38) weighted.push(r);
    }
    const recipe = weighted[Math.floor(Math.random() * weighted.length)];
    const rushScale = Math.max(0.76, 1 - (state.elapsed / SHIFT_DURATION) * 0.22);
    const maxPatience = Math.round(recipe.basePatience * rushScale);

    return {
      slotIndex,
      recipe,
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
    for (let i = 0; i < MAX_SLOTS; i += 1) {
      if (!state.customers[i]) emptySlots.push(i);
    }
    if (emptySlots.length === 0) return;
    const chosen = emptySlots[Math.floor(Math.random() * emptySlots.length)];
    state.customers[chosen] = makeCustomer(chosen);
  }

  function triggerStation(key) {
    if (mode !== "playing") return;
    const meta = INGREDIENT_META[key];
    const st = state.stationState[key];
    const stationRect = STATIONS.find((s) => s.key === key);
    const cx = stationRect.x + stationRect.w * 0.5;
    const cy = stationRect.y + 12;

    if (st.mode !== "idle") {
      st.shake = 0.22;
      audio.error();
      spawnFloatingText(cx, cy, st.mode === "restocking" ? "Restocking..." : "In progress", "#9C4221", 13.5);
      return;
    }

    if (state.stock[key] <= 0) {
      st.shake = 0.28;
      audio.error();
      spawnFloatingText(cx, cy, `Out of ${meta.label}!`, "#C94C44", 14.5);
      return;
    }

    if (state.tray.includes(key)) {
      st.shake = 0.22;
      audio.error();
      spawnFloatingText(cx, cy, `${meta.label} ready`, "#8C5824", 13.5);
      return;
    }

    state.stock[key] -= 1;
    st.mode = "brewing";
    st.progress = 0;
    st.duration = meta.prepTime;
    st.pulse = 1;
    audio.stationStart(key);
    spawnSteam(cx - 22, cy + 20, 2, 0.48);
  }

  function triggerRestock(key) {
    if (mode !== "playing") return;
    const meta = INGREDIENT_META[key];
    const st = state.stationState[key];
    const stationRect = STATIONS.find((s) => s.key === key);
    const cx = stationRect.x + stationRect.w * 0.5;
    const cy = stationRect.y + 12;

    if (st.mode !== "idle") {
      st.shake = 0.22;
      audio.error();
      return;
    }

    if (state.stock[key] >= meta.maxStock) {
      spawnFloatingText(cx, cy, `${meta.label} full`, "#567D5C", 13.5);
      return;
    }

    state.restockSpent += meta.restockCost;
    st.mode = "restocking";
    st.progress = 0;
    st.duration = meta.restockTime;
    st.pulse = 1;
    audio.restockStart();
    spawnFloatingText(cx, cy, `Restock -$${meta.restockCost}`, "#B45309", 14.5);
  }

  function dumpTray() {
    if (mode !== "playing" || state.tray.length === 0) return;
    state.tray = [];
    state.trayShake = 0.24;
    audio.dump();
    spawnParticles(TRAY_RECT.x + TRAY_RECT.w * 0.5, TRAY_RECT.y + 30, 8, "#B8A795", 52, 70, 5);
    spawnFloatingText(TRAY_RECT.x + TRAY_RECT.w * 0.5, TRAY_RECT.y + 8, "Tray cleared", "#6E5544", 14);
  }

  function tryServeCustomer(slotIndex) {
    if (mode !== "playing") return;
    const cust = state.customers[slotIndex];
    const slot = CUSTOMER_SLOTS[slotIndex];
    if (!cust) return;

    if (state.tray.length === 0) {
      cust.shake = 0.2;
      audio.error();
      spawnFloatingText(slot.x, 96, "Prep first!", "#9C4221", 14);
      return;
    }

    if (!arraysMatchSet(state.tray, cust.recipe.ingredients)) {
      cust.shake = 0.34;
      cust.patience = Math.max(0.5, cust.patience - 2.4);
      state.trayShake = 0.28;
      audio.error();
      spawnFloatingText(slot.x, 94, "Wrong mix!", "#C94C44", 15.5);
      return;
    }

    const ratio = cust.patience / cust.maxPatience;
    const isFast = ratio >= 0.58;
    const isOk = ratio >= 0.25;
    state.combo += 1;
    state.bestCombo = Math.max(state.bestCombo, state.combo);

    const tip = isFast ? Math.max(2, Math.round(cust.recipe.price * 0.35)) : isOk ? 1 : 0;
    const comboBonus = state.combo >= 3 ? Math.min(5, Math.floor(state.combo / 2)) : 0;
    const earned = cust.recipe.price + tip + comboBonus;
    state.revenue += earned;
    state.served += 1;

    const satGain = isFast ? 4 : isOk ? 1.5 : 0;
    state.satisfaction = Math.min(100, state.satisfaction + satGain);

    state.tray = [];
    state.trayPop = 1;
    state.tipJarBounce = 1;
    state.customers[slotIndex] = null;

    audio.serve(isFast);
    spawnParticles(slot.x, 142, isFast ? 15 : 10, isFast ? "#F5BE4F" : "#80B973", 92, 175, 4.2);
    spawnFloatingText(slot.x, 108, `+$${earned}${tip > 0 ? " tip!" : ""}`, "#2E7042", 18.5);
    if (state.combo >= 2) {
      spawnFloatingText(slot.x, 84, `${state.combo}x Streak!`, "#C47D18", 13.5);
    }

    state.spawnTimer = Math.min(state.spawnTimer, 1.35);
    state.screenFlash = 0.11;
    state.screenFlashColor = "rgba(255, 240, 195, 0.24)";
  }

  function startShift() {
    Object.assign(state, createFreshState());
    mode = "playing";
    titleOverlay.hidden = true;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    pauseBtn.disabled = false;
    retryBarBtn.disabled = false;
    pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';

    spawnCustomerIfSpace();
    state.spawnTimer = 1.6;
    audio.startBell();
    startBtn.blur();
  }

  function togglePause() {
    if (mode === "playing") {
      mode = "paused";
      pauseOverlay.hidden = false;
      pauseBtn.innerHTML = '<span>▶</span><span class="btn-label">Resume</span>';
    } else if (mode === "paused") {
      mode = "playing";
      pauseOverlay.hidden = true;
      pauseBtn.innerHTML = '<span>⏸</span><span class="btn-label">Pause</span>';
      lastTimestamp = performance.now();
    }
  }

  function finishShift(endedEarly) {
    mode = "gameover";
    state.endedEarly = endedEarly;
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

    if (endedEarly) {
      summaryBadge.textContent = "Closed Early";
      summaryBadge.classList.add("warn");
      summaryTitle.textContent = "Satisfaction Ran Dry!";
      summaryNote.textContent =
        "The morning line grew too restless. Restock early and run parallel stations.";
      audio.angryLeave();
    } else {
      summaryBadge.textContent = "Shift Complete";
      summaryBadge.classList.remove("warn");
      summaryTitle.textContent = stars >= 4 ? "Outstanding Morning Rush!" : "Morning Rush Wrapped!";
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

    for (const mote of state.sunMotes) {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt + Math.sin(worldTime * 0.9 + mote.x * 0.015) * 3 * dt;
      if (mote.x > W + 8) mote.x = -8;
      if (mote.y < 50) mote.y = 350;
      if (mote.y > 356) mote.y = 54;
    }

    if (mode === "title") {
      if (Math.random() < dt * 2.3) {
        spawnSteam(64, 386, 1, 0.34);
      }
      updateParticles(dt);
      return;
    }

    if (mode !== "playing") {
      updateParticles(dt);
      return;
    }

    state.elapsed += dt;
    state.timeLeft = Math.max(0, SHIFT_DURATION - state.elapsed);

    if (state.screenFlash > 0) state.screenFlash = Math.max(0, state.screenFlash - dt * 0.8);
    if (state.trayShake > 0) state.trayShake = Math.max(0, state.trayShake - dt);
    if (state.trayPop > 0) state.trayPop = Math.max(0, state.trayPop - dt * 2.5);
    if (state.tipJarBounce > 0) state.tipJarBounce = Math.max(0, state.tipJarBounce - dt * 3.0);

    for (const key of INGREDIENT_ORDER) {
      const st = state.stationState[key];
      const meta = INGREDIENT_META[key];
      const stationRect = STATIONS.find((s) => s.key === key);
      const cx = stationRect.x + stationRect.w * 0.5;

      if (st.pulse > 0) st.pulse = Math.max(0, st.pulse - dt * 2.5);
      if (st.shake > 0) st.shake = Math.max(0, st.shake - dt);

      if (st.mode === "brewing") {
        st.progress += dt / st.duration;
        if ((key === "beans" || key === "milk") && Math.random() < dt * 5.5) {
          spawnSteam(cx - 56, stationRect.y + 22, 1, 0.4);
        }
        if (st.progress >= 1) {
          st.mode = "idle";
          st.progress = 0;
          st.pulse = 1;
          if (!state.tray.includes(key)) {
            state.tray.push(key);
            state.trayPop = 0.85;
          }
          audio.stationDone(key);
          spawnParticles(TRAY_RECT.x + TRAY_RECT.w * 0.5, TRAY_RECT.y + 28, 6, meta.accent, 48, 90, 3.2);
        }
      } else if (st.mode === "restocking") {
        st.progress += dt / st.duration;
        if (st.progress >= 1) {
          st.mode = "idle";
          st.progress = 0;
          st.pulse = 1;
          state.stock[key] = meta.maxStock;
          audio.restockDone();
          spawnFloatingText(cx, stationRect.y + 12, `${meta.label} Full!`, "#357A49", 14);
          spawnParticles(cx, stationRect.y + 30, 7, "#88BF7E", 58, 110, 3.5);
        }
      }
    }

    state.spawnTimer -= dt;
    const occupied = state.customers.filter(Boolean).length;
    if (state.spawnTimer <= 0 && occupied < MAX_SLOTS) {
      spawnCustomerIfSpace();
      const baseInterval = Math.max(3.3, 6.2 - (state.elapsed / SHIFT_DURATION) * 2.6);
      const jitter = (Math.random() - 0.5) * 1.4;
      state.spawnTimer = Math.max(2.2, baseInterval + jitter);
    }

    for (let i = 0; i < MAX_SLOTS; i += 1) {
      const cust = state.customers[i];
      if (!cust) continue;
      const slot = CUSTOMER_SLOTS[i];

      cust.enterAnim = Math.min(1, cust.enterAnim + dt * 3.6);
      cust.bobPhase += dt * (cust.patience / cust.maxPatience < 0.3 ? 6.5 : 2.5);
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

      cust.patience -= dt;
      if (cust.patience <= 0) {
        state.customers[i] = null;
        state.missed += 1;
        state.combo = 0;
        state.satisfaction = Math.max(0, state.satisfaction - 15);
        audio.angryLeave();
        spawnFloatingText(slot.x, 102, "Walked out! -15%", "#C94C44", 16);
        spawnParticles(slot.x, 148, 10, "#D9665B", 72, 125, 4);
        state.screenFlash = 0.14;
        state.screenFlashColor = "rgba(215, 75, 65, 0.24)";
        state.spawnTimer = Math.min(state.spawnTimer, 2.2);
      }
    }

    updateParticles(dt);

    if (state.satisfaction <= 0) {
      finishShift(true);
      return;
    }

    if (state.timeLeft <= 0) {
      finishShift(false);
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
      if (p.shape === "steam") {
        p.size += dt * 7.5;
      }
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

  function drawBackground() {
    // Cream sunlit plaster wall
    const wallGrad = ctx.createLinearGradient(0, 48, 0, 290);
    wallGrad.addColorStop(0, "#F7ECDC");
    wallGrad.addColorStop(1, "#EAD4B8");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 48, W, 232);

    // Wallpaper stripes
    ctx.fillStyle = "rgba(186, 146, 102, 0.08)";
    for (let x = 0; x < W; x += 48) {
      ctx.fillRect(x, 48, 18, 224);
    }

    // Arched morning window (left wall)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(64, 226);
    ctx.lineTo(64, 126);
    ctx.arc(133, 126, 69, Math.PI, 0, false);
    ctx.lineTo(202, 226);
    ctx.closePath();
    const skyGrad = ctx.createLinearGradient(0, 57, 0, 226);
    skyGrad.addColorStop(0, "#9FD0E8");
    skyGrad.addColorStop(0.55, "#DDEFF7");
    skyGrad.addColorStop(1, "#FFF1CF");
    ctx.fillStyle = skyGrad;
    ctx.fill();
    ctx.clip();

    const cloudOffset = (worldTime * 6) % 210;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.arc(82 + cloudOffset - 60, 111, 16, 0, Math.PI * 2);
    ctx.arc(100 + cloudOffset - 60, 106, 21, 0, Math.PI * 2);
    ctx.arc(121 + cloudOffset - 60, 112, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#D4A383";
    ctx.fillRect(58, 189, 52, 42);
    ctx.fillStyle = "#BC8A72";
    ctx.fillRect(106, 178, 50, 53);
    ctx.fillStyle = "#C9A17E";
    ctx.fillRect(153, 195, 54, 36);
    ctx.restore();

    ctx.strokeStyle = "#8B6240";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(64, 226);
    ctx.lineTo(64, 126);
    ctx.arc(133, 126, 69, Math.PI, 0, false);
    ctx.lineTo(202, 226);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(133, 57);
    ctx.lineTo(133, 226);
    ctx.moveTo(64, 148);
    ctx.lineTo(202, 148);
    ctx.stroke();

    // Right wall chalkboard
    fillRoundRect(732, 68, 174, 100, 8, "#37463D", "#7A5230", 4.5);
    ctx.fillStyle = "rgba(255, 248, 232, 0.9)";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TODAY'S SPECIAL", 819, 91);
    ctx.strokeStyle = "rgba(242, 190, 92, 0.65)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(754, 98);
    ctx.lineTo(884, 98);
    ctx.stroke();
    ctx.font = "10.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#F5E2B8";
    ctx.fillText("Fresh Roasted Beans", 819, 118);
    ctx.fillText("Velvety Steamed Milk", 819, 134);
    ctx.fillText("Warm Butter Croissants", 819, 150);

    // Wall shelf + jars + plant
    fillRoundRect(316, 134, 328, 9, 3, "#8F603B", "#5E3C22", 1.5);
    fillRoundRect(342, 106, 21, 28, 4, "#D9C3A3", "#7F6248", 1.5);
    fillRoundRect(370, 102, 22, 32, 4, "#8FA893", "#4F6452", 1.5);
    fillRoundRect(568, 105, 24, 29, 4, "#DDA96B", "#8C5D2E", 1.5);
    ctx.fillStyle = "#5F8D65";
    ctx.beginPath();
    ctx.ellipse(610, 117, 7, 13, -0.35, 0, Math.PI * 2);
    ctx.ellipse(622, 115, 7, 12, 0.35, 0, Math.PI * 2);
    ctx.ellipse(616, 108, 6.5, 11.5, 0, 0, Math.PI * 2);
    ctx.fill();
    fillRoundRect(605, 119, 22, 15, 3, "#C77D52", "#874F30", 1.5);

    // Pendant lamps
    for (const lx of [266, 480, 694]) {
      ctx.strokeStyle = "#4A3222";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(lx, 48);
      ctx.lineTo(lx, 74);
      ctx.stroke();

      const glow = ctx.createRadialGradient(lx, 86, 4, lx, 86, 58);
      glow.addColorStop(0, "rgba(255, 232, 168, 0.4)");
      glow.addColorStop(1, "rgba(255, 232, 168, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, 86, 58, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#D49B42";
      ctx.beginPath();
      ctx.moveTo(lx - 19, 85);
      ctx.quadraticCurveTo(lx, 65, lx + 19, 85);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#7D531B";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#FFF5CE";
      ctx.beginPath();
      ctx.arc(lx, 86, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sage green wainscoting behind customers
    ctx.fillStyle = "#7D9882";
    ctx.fillRect(0, 225, W, 48);
    ctx.fillStyle = "#5F7864";
    ctx.fillRect(0, 223, W, 4.5);
    ctx.strokeStyle = "rgba(255, 248, 234, 0.18)";
    ctx.lineWidth = 1.5;
    for (let x = 16; x < W; x += 60) {
      ctx.strokeRect(x, 234, 44, 31);
    }

    // Sunbeam
    ctx.save();
    const beamGrad = ctx.createLinearGradient(90, 88, 420, 340);
    beamGrad.addColorStop(0, "rgba(255, 241, 198, 0.24)");
    beamGrad.addColorStop(1, "rgba(255, 241, 198, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(68, 92);
    ctx.lineTo(202, 70);
    ctx.lineTo(480, 360);
    ctx.lineTo(232, 360);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    for (const mote of state.sunMotes) {
      ctx.fillStyle = `rgba(255, 248, 214, ${mote.alpha})`;
      ctx.beginPath();
      ctx.arc(mote.x, mote.y, mote.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCustomer(slotIndex) {
    const cust = state.customers[slotIndex];
    const slot = CUSTOMER_SLOTS[slotIndex];
    if (!cust) {
      fillRoundRect(slot.x - 28, 252, 56, 12, 6, "rgba(70, 45, 26, 0.08)");
      return;
    }

    const slideY = (1 - cust.enterAnim) * 32;
    const bob = Math.sin(cust.bobPhase) * 2.5;
    const shakeX = cust.shake > 0 ? Math.sin(worldTime * 55) * 5.5 : 0;
    const cx = slot.x + shakeX;
    const baseY = 276 + slideY + bob;

    const ratio = Math.max(0, cust.patience / cust.maxPatience);
    const matchesTray = state.tray.length > 0 && arraysMatchSet(state.tray, cust.recipe.ingredients);

    if (matchesTray) {
      const pulse = 0.55 + Math.sin(worldTime * 7) * 0.25;
      ctx.save();
      ctx.fillStyle = `rgba(245, 194, 72, ${pulse * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(cx, 196, 64, 76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Shoulders & torso
    ctx.fillStyle = cust.shirt;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 18, 41, 43, 0, Math.PI, 0, false);
    ctx.lineTo(cx + 41, baseY + 8);
    ctx.lineTo(cx - 41, baseY + 8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(42, 24, 14, 0.28)";
    ctx.lineWidth = 2;
    ctx.stroke();

    if (cust.hasScarf) {
      fillRoundRect(cx - 24, baseY - 52, 48, 14, 7, "#F1DFC2", "#9F7E56", 1.5);
    }

    // Neck
    ctx.fillStyle = cust.skin;
    ctx.fillRect(cx - 9, baseY - 62, 18, 18);

    // Head
    ctx.fillStyle = cust.skin;
    ctx.beginPath();
    ctx.arc(cx, baseY - 82, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(62, 34, 18, 0.24)";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Hair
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
      ctx.fillStyle = "#B85543";
      ctx.fill();
      fillRoundRect(cx - 28, baseY - 95, 56, 11, 5.5, "#9D4233", "#6D291E", 1.5);
      ctx.fillStyle = "#F5E5C8";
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

    // Cheeks
    ctx.fillStyle = ratio < 0.3 ? "rgba(218, 72, 62, 0.35)" : "rgba(232, 138, 128, 0.28)";
    ctx.beginPath();
    ctx.ellipse(cx - 13.5, baseY - 74, 4.8, 3, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 13.5, baseY - 74, 4.8, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    const eyeY = baseY - 81;
    if (cust.blinking) {
      ctx.strokeStyle = "#2E1C12";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 12, eyeY);
      ctx.lineTo(cx - 5, eyeY);
      ctx.moveTo(cx + 5, eyeY);
      ctx.lineTo(cx + 12, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#2E1C12";
      ctx.beginPath();
      ctx.arc(cx - 9, eyeY, 2.7, 0, Math.PI * 2);
      ctx.arc(cx + 9, eyeY, 2.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx - 8.2, eyeY - 1, 0.9, 0, Math.PI * 2);
      ctx.arc(cx + 9.8, eyeY - 1, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    if (cust.hasGlasses) {
      ctx.strokeStyle = "#4A3222";
      ctx.lineWidth = 1.6;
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
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 14, eyeY - 8.5);
      ctx.lineTo(cx - 5, eyeY - 5);
      ctx.moveTo(cx + 14, eyeY - 8.5);
      ctx.lineTo(cx + 5, eyeY - 5);
      ctx.stroke();
    }

    ctx.strokeStyle = "#5C2F22";
    ctx.lineWidth = 2;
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

    // Order bubble above customer (clear of y=48 HUD)
    const hovered = pointer.hoverId === `customer-${slotIndex}`;
    const bx = cx - 80;
    const by = 66;
    const bw = 160;
    const bh = 74;
    const borderColor = matchesTray
      ? "#D99520"
      : ratio < 0.28
      ? "#C94C44"
      : hovered
      ? "#8B6138"
      : "#C8AA80";

    ctx.fillStyle = "#FFFBF2";
    ctx.beginPath();
    ctx.moveTo(cx - 8, by + bh - 1);
    ctx.lineTo(cx + 8, by + bh - 1);
    ctx.lineTo(cx, by + bh + 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = matchesTray ? 3 : 2;
    ctx.stroke();

    fillRoundRect(bx, by, bw, bh, 11, "#FFFBF2", borderColor, matchesTray ? 3 : 2);

    ctx.textAlign = "left";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#3B2316";
    ctx.fillText(cust.recipe.name, bx + 9, by + 18);

    ctx.textAlign = "right";
    ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#3D7B4A";
    ctx.fillText(`$${cust.recipe.price}`, bx + bw - 9, by + 18);

    // Ingredient pills
    const ings = cust.recipe.ingredients;
    const pillW = 31;
    const gap = 5;
    const totalW = ings.length * pillW + (ings.length - 1) * gap;
    let px = cx - totalW * 0.5;
    const py = by + 26;
    for (const ing of ings) {
      drawIngredientChip(px, py, pillW, 25, ing, state.tray.includes(ing));
      px += pillW + gap;
    }

    // Patience bar
    const barX = bx + 9;
    const barY = by + 58;
    const barW = bw - 18;
    fillRoundRect(barX, barY, barW, 8, 4, "#E7DAC6");
    const barColor = ratio >= 0.55 ? "#4C9A63" : ratio >= 0.28 ? "#E09F3E" : "#D14949";
    if (ratio > 0) {
      fillRoundRect(barX, barY, Math.max(6, barW * ratio), 8, 4, barColor);
    }

    if (matchesTray) {
      fillRoundRect(cx - 42, by - 12, 84, 17, 8.5, "#E59D2C", "#FFF6E3", 1.5);
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`SERVE [${slot.key}]`, cx, by);
    }
  }

  function drawIngredientChip(x, y, w, h, key, checked) {
    fillRoundRect(
      x,
      y,
      w,
      h,
      6,
      checked ? "#E3F2E2" : "#F5EBDC",
      checked ? "#4C9A63" : "#D1BA9A",
      checked ? 2 : 1.2
    );
    drawIngredientIcon(x + w * 0.5, y + h * 0.5, key, 7.6);
    if (checked) {
      ctx.fillStyle = "#3E8B53";
      ctx.beginPath();
      ctx.arc(x + w - 3, y + 3, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + w - 5.2, y + 3);
      ctx.lineTo(x + w - 3.3, y + 5);
      ctx.lineTo(x + w - 0.5, y + 1);
      ctx.stroke();
    }
  }

  function drawIngredientIcon(cx, cy, key, r) {
    if (key === "beans") {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.45);
      ctx.fillStyle = "#4B2B18";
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
      ctx.fillStyle = "#F7F4ED";
      ctx.strokeStyle = "#8D9AA4";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 1.05);
      ctx.quadraticCurveTo(cx + r * 0.95, cy + r * 0.05, cx, cy + r * 0.95);
      ctx.quadraticCurveTo(cx - r * 0.95, cy + r * 0.05, cx, cy - r * 1.05);
      ctx.fill();
      ctx.stroke();
    } else if (key === "syrup") {
      fillRoundRect(cx - r * 0.55, cy - r * 0.65, r * 1.1, r * 1.55, 3, "#E29527", "#9E5E10", 1.2);
      ctx.fillStyle = "#F8D17E";
      ctx.fillRect(cx - r * 0.22, cy - r * 0.4, r * 0.22, r * 1.0);
      ctx.fillStyle = "#7D480C";
      ctx.fillRect(cx - r * 0.2, cy - r * 1.0, r * 0.4, r * 0.38);
    } else if (key === "pastry") {
      ctx.fillStyle = "#D48135";
      ctx.strokeStyle = "#8D4D1A";
      ctx.lineWidth = 1.3;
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
    // Honey walnut slab
    const topGrad = ctx.createLinearGradient(0, 272, 0, 294);
    topGrad.addColorStop(0, "#B78055");
    topGrad.addColorStop(1, "#905C36");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 272, W, 18);
    ctx.fillStyle = "#6F4324";
    ctx.fillRect(0, 288, W, 4);

    // Lower barista counter
    const deskGrad = ctx.createLinearGradient(0, 292, 0, H);
    deskGrad.addColorStop(0, "#6E4427");
    deskGrad.addColorStop(0.55, "#59351E");
    deskGrad.addColorStop(1, "#452715");
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, 292, W, H - 292);

    ctx.strokeStyle = "rgba(255, 224, 184, 0.08)";
    ctx.lineWidth = 1.5;
    for (let y = 320; y < 530; y += 42) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Subtle tip jar on left side of counter
    const tipBounce = Math.sin(state.tipJarBounce * Math.PI) * 6;
    const tx = 216;
    const ty = 294 - tipBounce;
    fillRoundRect(tx - 26, ty, 52, 54, 10, "rgba(222, 240, 246, 0.36)", "rgba(255, 255, 255, 0.65)", 2);
    fillRoundRect(tx - 22, ty - 6, 44, 9, 3, "#C59B57", "#7D5B26", 1.5);
    const coinCount = Math.min(8, Math.floor(state.revenue / 12));
    for (let c = 0; c < coinCount; c += 1) {
      ctx.fillStyle = "#F3BF4B";
      ctx.strokeStyle = "#A7741A";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(tx + ((c % 3) - 1) * 10, ty + 45 - Math.floor(c / 3) * 7, 7.5, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    fillRoundRect(tx - 17, ty + 16, 34, 15, 3, "#FFF4DB", "#B99464", 1.2);
    ctx.fillStyle = "#5B3B22";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TIPS", tx, ty + 27);

    // Subtle live phase/low-stock callout card on far left
    const lowKeys = INGREDIENT_ORDER.filter((k) => state.stock[k] <= 2);
    fillRoundRect(18, 294, 154, 52, 10, "rgba(56, 33, 19, 0.62)", lowKeys.length ? "#E57A5F" : "#8D6843", 1.5);
    ctx.textAlign = "left";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#D9B98A";
    ctx.fillText("SHIFT STATUS", 30, 311);
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = lowKeys.length ? "#FFB5A5" : "#F5E2BC";
    ctx.fillText(
      lowKeys.length ? `Low: ${lowKeys.map((k) => INGREDIENT_META[k].label).join(", ")}` : `${getShiftPhase(state.elapsed)} · Stock OK`,
      30,
      331
    );

    // Center Serving Prep Tray
    const shakeX = state.trayShake > 0 ? Math.sin(worldTime * 60) * 5 : 0;
    const popScale = 1 + Math.sin(state.trayPop * Math.PI) * 0.05;
    ctx.save();
    ctx.translate(TRAY_RECT.x + TRAY_RECT.w * 0.5 + shakeX, TRAY_RECT.y + TRAY_RECT.h * 0.5);
    ctx.scale(popScale, popScale);
    ctx.translate(-(TRAY_RECT.x + TRAY_RECT.w * 0.5), -(TRAY_RECT.y + TRAY_RECT.h * 0.5));

    fillRoundRect(TRAY_RECT.x, TRAY_RECT.y, TRAY_RECT.w, TRAY_RECT.h, 14, "#EBD7B8", "#C89B62", 3);
    fillRoundRect(TRAY_RECT.x + 8, TRAY_RECT.y + 6, TRAY_RECT.w - 16, TRAY_RECT.h - 12, 9, "#FBF3E4", "#DEC6A2", 1.5);

    ctx.textAlign = "left";
    ctx.fillStyle = "#7D583B";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillText("PREP TRAY", TRAY_RECT.x + 16, TRAY_RECT.y + 20);

    const hasBeans = state.tray.includes("beans");
    const hasMilk = state.tray.includes("milk");
    const hasSyrup = state.tray.includes("syrup");
    const hasPastry = state.tray.includes("pastry");

    const cupX = TRAY_RECT.x + 68;
    const cupY = TRAY_RECT.y + 42;
    if (hasBeans || hasMilk || hasSyrup) {
      ctx.fillStyle = "#E4D9C8";
      ctx.beginPath();
      ctx.ellipse(cupX, cupY + 14, 32, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#F5EFE6";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cupX + 20, cupY + 2, 8.5, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      fillRoundRect(cupX - 21, cupY - 13, 42, 27, 8, "#FAF6F0", "#B9A994", 1.5);
      ctx.beginPath();
      ctx.ellipse(cupX, cupY - 11, 17, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = hasMilk ? "#DFC49C" : hasBeans ? "#4B2B18" : "#E69B2B";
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
      ctx.strokeStyle = "#D8C2A2";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.ellipse(cupX, cupY + 4, 24, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const plateX = TRAY_RECT.x + 140;
    const plateY = TRAY_RECT.y + 42;
    if (hasPastry) {
      ctx.fillStyle = "#ECE3D3";
      ctx.strokeStyle = "#B8A88E";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(plateX, plateY + 9, 26, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawIngredientIcon(plateX, plateY + 1, "pastry", 14.5);
    }

    const chipBaseX = TRAY_RECT.x + 190;
    for (let i = 0; i < INGREDIENT_ORDER.length; i += 1) {
      const k = INGREDIENT_ORDER[i];
      const active = state.tray.includes(k);
      const sx = chipBaseX + (i % 2) * 76;
      const sy = TRAY_RECT.y + 13 + Math.floor(i / 2) * 26;
      fillRoundRect(
        sx,
        sy,
        66,
        21,
        6,
        active ? "#E2F2E1" : "#EFE5D6",
        active ? "#4C9A63" : "#D4C2A6",
        active ? 1.8 : 1.2
      );
      drawIngredientIcon(sx + 14, sy + 10.5, k, 6.2);
      ctx.fillStyle = active ? "#2B693C" : "#9E8971";
      ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(INGREDIENT_META[k].label, sx + 26, sy + 14);
    }
    ctx.restore();

    // Clear / Dump button
    const dumpHovered = pointer.hoverId === "dump";
    const canDump = state.tray.length > 0;
    fillRoundRect(
      DUMP_BTN.x,
      DUMP_BTN.y,
      DUMP_BTN.w,
      DUMP_BTN.h,
      10,
      canDump ? (dumpHovered ? "#DC6458" : "#C44D44") : "#7C5B44",
      canDump ? "#FFE5DF" : "#9E7E66",
      1.8
    );
    ctx.fillStyle = canDump ? "#FFF9F5" : "#C7B29F";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CLEAR", DUMP_BTN.x + DUMP_BTN.w * 0.5, DUMP_BTN.y + 22);
    ctx.font = "bold 10px 'Trebuchet MS', sans-serif";
    ctx.fillText("[X]", DUMP_BTN.x + DUMP_BTN.w * 0.5, DUMP_BTN.y + 37);

    // Right-side Quick Tip / Goal card balancing counter symmetry
    const matchCount = state.customers.filter(
      (c) => c && state.tray.length > 0 && arraysMatchSet(state.tray, c.recipe.ingredients)
    ).length;
    fillRoundRect(
      STATUS_CARD.x,
      STATUS_CARD.y,
      STATUS_CARD.w,
      STATUS_CARD.h,
      10,
      matchCount > 0 ? "rgba(62, 118, 69, 0.78)" : "rgba(56, 33, 19, 0.62)",
      matchCount > 0 ? "#AEE3A8" : "#8D6843",
      1.5
    );
    ctx.textAlign = "left";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = matchCount > 0 ? "#D7F5D4" : "#D9B98A";
    ctx.fillText(matchCount > 0 ? "READY TO SERVE" : "ORDER QUEUE", STATUS_CARD.x + 12, STATUS_CARD.y + 17);
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#FFF7E8";
    const activeCustomers = state.customers.filter(Boolean).length;
    ctx.fillText(
      matchCount > 0
        ? "Click glowing customer!"
        : `${activeCustomers}/${MAX_SLOTS} seats waiting`,
      STATUS_CARD.x + 12,
      STATUS_CARD.y + 37
    );
  }

  function drawStations() {
    for (const s of STATIONS) {
      const meta = INGREDIENT_META[s.key];
      const st = state.stationState[s.key];
      const stock = state.stock[s.key];
      const stockRatio = stock / meta.maxStock;
      const hovered = pointer.hoverId === `station-${s.key}`;
      const restockHovered = pointer.hoverId === `restock-${s.key}`;
      const shakeX = st.shake > 0 ? Math.sin(worldTime * 55) * 5 : 0;
      const pulseLift = st.pulse > 0 ? Math.sin(st.pulse * Math.PI) * 4 : 0;

      const x = s.x + shakeX;
      const y = s.y - pulseLift;

      fillRoundRect(x + 2, y + 4, s.w, s.h, 13, "rgba(22, 12, 6, 0.34)");

      let border = hovered ? "#F0BC58" : "#C5A173";
      if (stock === 0 && st.mode === "idle") {
        border = Math.sin(worldTime * 7) > 0 ? "#E3534A" : "#B8352E";
      } else if (st.mode === "brewing") {
        border = "#5CB472";
      } else if (st.mode === "restocking") {
        border = "#E8A23E";
      }

      const bgGrad = ctx.createLinearGradient(x, y, x, y + s.h);
      bgGrad.addColorStop(0, hovered ? "#FFF8EB" : "#F6E8D2");
      bgGrad.addColorStop(1, "#E2C9A6");
      fillRoundRect(x, y, s.w, s.h, 13, bgGrad, border, 2.8);

      // Station icon badge
      fillRoundRect(x + 10, y + 11, 52, 52, 10, "#3F2A1E", "#8B6340", 2);
      drawStationIllustration(x + 36, y + 37, s.key, st.mode === "brewing" ? st.progress : 0);

      // Key badge
      fillRoundRect(x + s.w - 30, y + 9, 21, 18, 5, "#4C301E");
      ctx.fillStyle = "#FFF4DD";
      ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(meta.stationKey, x + s.w - 19.5, y + 21.5);

      ctx.textAlign = "left";
      ctx.fillStyle = "#3B2316";
      ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
      ctx.fillText(meta.label, x + 72, y + 25);

      const stockColor = stock === 0 ? "#C94C44" : stock <= 2 ? "#C87918" : "#3E7C4E";
      ctx.fillStyle = stockColor;
      ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(stock === 0 ? "EMPTY!" : `${stock}/${meta.maxStock} left`, x + 72, y + 43);

      // Stock bar
      fillRoundRect(x + 72, y + 50, 138, 9, 4.5, "#D3BFA4");
      if (stockRatio > 0) {
        fillRoundRect(x + 72, y + 50, Math.max(7, 138 * stockRatio), 9, 4.5, stockColor);
      }

      if (st.mode === "brewing" || st.mode === "restocking") {
        const px = x + 10;
        const py = y + 71;
        const pw = s.w - 20;
        fillRoundRect(px, py, pw, 22, 8, "#D8C3A4");
        fillRoundRect(
          px,
          py,
          Math.max(10, pw * Math.min(1, st.progress)),
          22,
          8,
          st.mode === "brewing" ? "#4C9A63" : "#DE942B"
        );
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          st.mode === "brewing" ? `Preparing ${meta.label}...` : `Restocking ${meta.label}...`,
          px + pw * 0.5,
          py + 15
        );
      } else {
        ctx.textAlign = "left";
        ctx.fillStyle = stock === 0 ? "#B8352E" : "#6D4F38";
        ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
        ctx.fillText(stock === 0 ? "Restock →" : `Prep (${meta.prepTime.toFixed(1)}s)`, x + 12, y + 86);

        const canRestock = stock < meta.maxStock;
        const rx = s.restock.x + shakeX;
        const ry = s.restock.y - pulseLift;
        fillRoundRect(
          rx,
          ry,
          s.restock.w,
          s.restock.h,
          7,
          canRestock ? (restockHovered ? "#EDA93B" : stock === 0 ? "#D65A4F" : "#CC8B2D") : "#BCA78E",
          canRestock ? "#FFF3DB" : "#D6C4AD",
          1.4
        );
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "bold 9.8px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`Restock $${meta.restockCost} [${meta.restockKey}]`, rx + s.restock.w * 0.5, ry + 15);
      }
    }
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
    const hudGrad = ctx.createLinearGradient(0, 0, 0, 48);
    hudGrad.addColorStop(0, "#3F2617");
    hudGrad.addColorStop(1, "#2F1B10");
    ctx.fillStyle = hudGrad;
    ctx.fillRect(0, 0, W, 48);
    ctx.fillStyle = "#D99B38";
    ctx.fillRect(0, 46.5, W, 2);

    // Clock
    const mins = Math.floor(state.timeLeft / 60);
    const secs = Math.floor(state.timeLeft % 60);
    const timeStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    const urgent = state.timeLeft <= 20;

    fillRoundRect(14, 7, 186, 34, 9, urgent ? "#6E231F" : "#4E3220", urgent ? "#E5655B" : "#7D5636", 1.5);
    ctx.textAlign = "left";
    ctx.fillStyle = urgent ? "#FFC5BF" : "#F3D39E";
    ctx.font = "bold 17px 'Trebuchet MS', sans-serif";
    ctx.fillText(`⏱ ${timeStr}`, 25, 30);
    ctx.fillStyle = "#E5CFB1";
    ctx.font = "bold 9.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(getShiftPhase(state.elapsed).toUpperCase(), 108, 28.5);

    // Profit / Revenue
    const net = state.revenue - state.restockSpent;
    fillRoundRect(210, 7, 188, 34, 9, "#4E3220", "#7D5636", 1.5);
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.fillText("PROFIT", 222, 19);
    ctx.fillStyle = net < 0 ? "#F29189" : "#9AE29E";
    ctx.font = "bold 16.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${net < 0 ? "-" : ""}$${Math.abs(net)}`, 222, 36);
    ctx.fillStyle = "#F5D289";
    ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`REV $${state.revenue}`, 386, 28.5);
    ctx.textAlign = "left";

    // Served / Missed / Streak
    fillRoundRect(408, 7, 204, 34, 9, "#4E3220", "#7D5636", 1.5);
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.fillText("SERVED", 420, 19);
    ctx.fillStyle = "#FFF3DC";
    ctx.font = "bold 16.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${state.served}`, 420, 36);
    ctx.fillStyle = "#E89B90";
    ctx.font = "bold 10.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(`MISS ${state.missed}`, 464, 28.5);
    if (state.combo >= 2) {
      fillRoundRect(544, 13, 56, 22, 6, "#D48C22");
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${state.combo}x 🔥`, 572, 28);
      ctx.textAlign = "left";
    }

    // Satisfaction meter (full right width since buttons live in reserved top bar)
    const sat = Math.max(0, Math.min(100, state.satisfaction));
    const satColor = sat >= 60 ? "#5DB572" : sat >= 32 ? "#E8A73A" : "#D95149";
    fillRoundRect(622, 7, 324, 34, 9, "#4E3220", "#7D5636", 1.5);
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 9px 'Trebuchet MS', sans-serif";
    ctx.fillText("SATISFACTION", 635, 20);
    ctx.textAlign = "right";
    ctx.fillStyle = "#FFF4E0";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${Math.round(sat)}%`, 933, 20);

    fillRoundRect(635, 25, 298, 9, 4.5, "#2C1A10");
    if (sat > 0) {
      fillRoundRect(635, 25, Math.max(8, 298 * (sat / 100)), 9, 4.5, satColor);
    }
  }

  function drawBottomRecipeStrip() {
    ctx.fillStyle = "#3A2315";
    ctx.fillRect(0, 484, W, 56);
    ctx.fillStyle = "#8C633D";
    ctx.fillRect(0, 484, W, 2);

    const cardW = 128;
    const gap = 7;
    const startX = (W - (RECIPES.length * cardW + (RECIPES.length - 1) * gap)) * 0.5;
    const y = 492;

    for (let i = 0; i < RECIPES.length; i += 1) {
      const r = RECIPES[i];
      const unlocked = state.elapsed >= r.unlockAt || mode === "title";
      const rx = startX + i * (cardW + gap);

      fillRoundRect(
        rx,
        y,
        cardW,
        40,
        8,
        unlocked ? "#553622" : "#301D12",
        unlocked ? "#8D6843" : "#513726",
        1.2
      );

      ctx.textAlign = "left";
      ctx.font = "bold 9.8px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = unlocked ? "#FBEAD0" : "#8F745D";
      ctx.fillText(r.name, rx + 7, y + 15);

      ctx.textAlign = "right";
      ctx.fillStyle = unlocked ? "#9DE0A0" : "#7A624E";
      ctx.fillText(unlocked ? `$${r.price}` : `${r.unlockAt}s`, rx + cardW - 7, y + 15);

      let dx = rx + 12;
      for (const ing of r.ingredients) {
        const meta = INGREDIENT_META[ing];
        ctx.fillStyle = unlocked ? meta.color : "#5B4435";
        ctx.beginPath();
        ctx.arc(dx, y + 28, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = unlocked ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.12)";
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
    // Top-left (0, 0)
    ctx.beginPath();
    ctx.moveTo(pad, pad + len);
    ctx.lineTo(pad, pad);
    ctx.lineTo(pad + len, pad);
    // Top-right (960, 0)
    ctx.moveTo(W - pad - len, pad);
    ctx.lineTo(W - pad, pad);
    ctx.lineTo(W - pad, pad + len);
    // Bottom-left (0, 540)
    ctx.moveTo(pad, H - pad - len);
    ctx.lineTo(pad, H - pad);
    ctx.lineTo(pad + len, H - pad);
    // Bottom-right (960, 540)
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

  function render() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();

    for (let i = 0; i < MAX_SLOTS; i += 1) {
      drawCustomer(i);
    }

    drawCounterAndPrepArea();
    drawStations();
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

  // Single requestAnimationFrame loop driving simulation and rendering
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

    if (mode !== "playing") {
      canvas.style.cursor = "default";
      return;
    }

    for (const s of STATIONS) {
      if (state.stationState[s.key].mode === "idle" && hitRect(px, py, s.restock)) {
        pointer.hoverId = `restock-${s.key}`;
        canvas.style.cursor = state.stock[s.key] < INGREDIENT_META[s.key].maxStock ? "pointer" : "default";
        return;
      }
      if (hitRect(px, py, s)) {
        pointer.hoverId = `station-${s.key}`;
        canvas.style.cursor = "pointer";
        return;
      }
    }

    if (hitRect(px, py, DUMP_BTN) && state.tray.length > 0) {
      pointer.hoverId = "dump";
      canvas.style.cursor = "pointer";
      return;
    }

    for (const slot of CUSTOMER_SLOTS) {
      if (!state.customers[slot.index]) continue;
      if (hitRect(px, py, slot.hitBox)) {
        pointer.hoverId = `customer-${slot.index}`;
        canvas.style.cursor = "pointer";
        return;
      }
    }

    canvas.style.cursor = "default";
  }

  function handleCanvasClick(px, py) {
    if (mode !== "playing") return;

    for (const s of STATIONS) {
      if (state.stationState[s.key].mode === "idle" && hitRect(px, py, s.restock)) {
        triggerRestock(s.key);
        return;
      }
      if (hitRect(px, py, s)) {
        triggerStation(s.key);
        return;
      }
    }

    if (hitRect(px, py, DUMP_BTN)) {
      dumpTray();
      return;
    }

    for (const slot of CUSTOMER_SLOTS) {
      if (!state.customers[slot.index]) continue;
      if (hitRect(px, py, slot.hitBox)) {
        tryServeCustomer(slot.index);
        return;
      }
    }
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
  });

  canvas.addEventListener("pointerdown", (e) => {
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    updateCoordReadout(x, y, true);
    updateHover(x, y);
    handleCanvasClick(x, y);
  });

  window.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();

    if (k === "m") {
      toggleMute();
      return;
    }

    if (mode === "title" && (k === "enter" || k === " ")) {
      e.preventDefault();
      startShift();
      return;
    }

    if (k === "p" || k === "escape") {
      if (mode === "playing" || mode === "paused") {
        e.preventDefault();
        togglePause();
      }
      return;
    }

    if (k === "r" && (mode === "playing" || mode === "paused" || mode === "gameover")) {
      startShift();
      return;
    }

    if (mode !== "playing") return;

    if (k === "1") triggerStation("beans");
    else if (k === "2") triggerStation("milk");
    else if (k === "3") triggerStation("syrup");
    else if (k === "4") triggerStation("pastry");
    else if (k === "q") triggerRestock("beans");
    else if (k === "w") triggerRestock("milk");
    else if (k === "e") triggerRestock("syrup");
    else if (k === "t") triggerRestock("pastry");
    else if (k === "a") tryServeCustomer(0);
    else if (k === "s") tryServeCustomer(1);
    else if (k === "d") tryServeCustomer(2);
    else if (k === "f") tryServeCustomer(3);
    else if (k === "x" || k === "backspace") dumpTray();
  });

  function toggleMute() {
    audio.muted = !audio.muted;
    muteIcon.textContent = audio.muted ? "🔇" : "🔊";
    muteBtn.setAttribute("aria-label", audio.muted ? "Unmute sound" : "Mute sound");
  }

  startBtn.addEventListener("click", startShift);
  resumeBtn.addEventListener("click", togglePause);
  pauseBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", startShift);
  restartBtn.addEventListener("click", startShift);
  retryBarBtn.addEventListener("click", startShift);
  muteBtn.addEventListener("click", toggleMute);

  window.addEventListener("resize", fitCanvasToWindow);

  fitCanvasToWindow();
  ensureSingleLoop();
})();
