(() => {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const startBtn = document.getElementById("start-btn");
  const resumeBtn = document.getElementById("resume-btn");
  const pauseRestartBtn = document.getElementById("pause-restart-btn");
  const restartBtn = document.getElementById("restart-btn");
  const restartCornerBtn = document.getElementById("restart-corner-btn");
  const pauseBtn = document.getElementById("pause-btn");
  const muteBtn = document.getElementById("mute-btn");
  const muteIcon = document.getElementById("mute-icon");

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

  // Logical coordinate system (16:9)
  const W = 1280;
  const H = 720;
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

  // Interactive geometry (logical coordinates)
  const CUSTOMER_SLOTS = [
    { index: 0, x: 185, y: 292, w: 230, h: 255, key: "A" },
    { index: 1, x: 475, y: 292, w: 230, h: 255, key: "S" },
    { index: 2, x: 765, y: 292, w: 230, h: 255, key: "D" },
    { index: 3, x: 1055, y: 292, w: 230, h: 255, key: "F" }
  ];

  const STATIONS = [
    { key: "beans", x: 52, y: 492, w: 266, h: 128, restock: { x: 188, y: 584, w: 118, h: 28 } },
    { key: "milk", x: 354, y: 492, w: 266, h: 128, restock: { x: 490, y: 584, w: 118, h: 28 } },
    { key: "syrup", x: 656, y: 492, w: 266, h: 128, restock: { x: 792, y: 584, w: 118, h: 28 } },
    { key: "pastry", x: 958, y: 492, w: 266, h: 128, restock: { x: 1094, y: 584, w: 118, h: 28 } }
  ];

  const TRAY_RECT = { x: 446, y: 368, w: 388, h: 98 };
  const DUMP_BTN = { x: 848, y: 390, w: 68, h: 56 };

  // Character styling palettes
  const SKIN_TONES = ["#F6D4B8", "#E9BC98", "#D79E74", "#B87A52", "#8E5A3B"];
  const HAIR_COLORS = ["#2E1E16", "#5D3822", "#9A6234", "#C89552", "#3A3A44", "#7C3028"];
  const SHIRT_COLORS = ["#4D7C6F", "#C4634D", "#4F6D9A", "#9E6A94", "#B88A38", "#5C6D4E", "#8A4F4F"];

  // Audio synthesizer (Web Audio API, no external files)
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

  // Game state
  let mode = "title"; // "title" | "playing" | "paused" | "gameover"
  let rafId = 0;
  let lastTimestamp = 0;
  let worldTime = 0;
  let dpr = 1;

  const pointer = { x: -100, y: -100, inside: false, hoverId: null };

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
      tray: [], // list of ingredient keys currently assembled
      trayShake: 0,
      trayPop: 0,
      tipJarBounce: 0,
      customers: [null, null, null, null],
      spawnTimer: 0.7,
      particles: [],
      floatingTexts: [],
      sunMotes: Array.from({ length: 18 }, () => ({
        x: Math.random() * W,
        y: 70 + Math.random() * 400,
        r: 1.5 + Math.random() * 2.5,
        vx: 4 + Math.random() * 8,
        vy: -2 + Math.random() * 4,
        alpha: 0.15 + Math.random() * 0.28
      })),
      screenFlash: 0,
      screenFlashColor: "rgba(255, 255, 255, 0)",
      endedEarly: false,
      stock,
      stationState
    };
  }

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toLogicalCoords(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H
    };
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

  function spawnFloatingText(x, y, text, color = "#3b2316", size = 22) {
    state.floatingTexts.push({
      x,
      y,
      text,
      color,
      size,
      life: 1.05,
      maxLife: 1.05,
      vy: -48
    });
  }

  function spawnParticles(x, y, count, color, speed = 85, gravity = 160, size = 5, shape = "circle") {
    for (let i = 0; i < count; i += 1) {
      const ang = -Math.PI * Math.random();
      const mag = (0.35 + Math.random() * 0.65) * speed;
      state.particles.push({
        x,
        y,
        vx: Math.cos(ang) * mag + (Math.random() - 0.5) * 35,
        vy: Math.sin(ang) * mag - 25,
        size: size * (0.65 + Math.random() * 0.7),
        color,
        gravity,
        life: 0.45 + Math.random() * 0.4,
        maxLife: 0.85,
        shape
      });
    }
  }

  function spawnSteam(x, y, count = 2, alpha = 0.45) {
    for (let i = 0; i < count; i += 1) {
      state.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y,
        vx: (Math.random() - 0.5) * 16,
        vy: -32 - Math.random() * 24,
        size: 6 + Math.random() * 6,
        color: `rgba(255, 252, 245, ${alpha})`,
        gravity: -18,
        life: 0.75 + Math.random() * 0.45,
        maxLife: 1.2,
        shape: "steam"
      });
    }
  }

  function makeCustomer(slotIndex) {
    const pool = getAvailableRecipes(state.elapsed);
    // Slight preference for newer recipes once unlocked while keeping variety
    const weighted = [];
    for (const r of pool) {
      weighted.push(r);
      if (r.unlockAt > 0 && state.elapsed - r.unlockAt < 38) weighted.push(r);
    }
    const recipe = weighted[Math.floor(Math.random() * weighted.length)];
    // Patience tightens modestly during peak hour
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
      shake: 0,
      moodBoost: 0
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
    const cy = stationRect.y + 18;

    if (st.mode !== "idle") {
      st.shake = 0.22;
      audio.error();
      spawnFloatingText(cx, cy, st.mode === "restocking" ? "Restocking..." : "In progress", "#9C4221", 17);
      return;
    }

    if (state.stock[key] <= 0) {
      st.shake = 0.28;
      audio.error();
      spawnFloatingText(cx, cy, `Out of ${meta.label}! Restock`, "#C94C44", 18);
      return;
    }

    if (state.tray.includes(key)) {
      st.shake = 0.22;
      audio.error();
      spawnFloatingText(cx, cy, `${meta.label} already on tray`, "#8C5824", 17);
      return;
    }

    // Check if another station is already brewing this ingredient (redundant guard)
    state.stock[key] -= 1;
    st.mode = "brewing";
    st.progress = 0;
    st.duration = meta.prepTime;
    st.pulse = 1;
    audio.stationStart(key);
    spawnSteam(cx - 28, cy + 28, 2, 0.5);
  }

  function triggerRestock(key) {
    if (mode !== "playing") return;
    const meta = INGREDIENT_META[key];
    const st = state.stationState[key];
    const stationRect = STATIONS.find((s) => s.key === key);
    const cx = stationRect.x + stationRect.w * 0.5;
    const cy = stationRect.y + 18;

    if (st.mode !== "idle") {
      st.shake = 0.22;
      audio.error();
      return;
    }

    if (state.stock[key] >= meta.maxStock) {
      spawnFloatingText(cx, cy, `${meta.label} full`, "#567D5C", 17);
      return;
    }

    // Allow restocking even if cash is temporarily 0 at shift start (small tab/debt reflected in net profit)
    state.restockSpent += meta.restockCost;
    st.mode = "restocking";
    st.progress = 0;
    st.duration = meta.restockTime;
    st.pulse = 1;
    audio.restockStart();
    spawnFloatingText(cx, cy, `Restock -$${meta.restockCost}`, "#B45309", 18);
  }

  function dumpTray() {
    if (mode !== "playing") return;
    if (state.tray.length === 0) return;
    state.tray = [];
    state.trayShake = 0.24;
    audio.dump();
    spawnParticles(TRAY_RECT.x + TRAY_RECT.w * 0.5, TRAY_RECT.y + 40, 10, "#B8A795", 70, 90, 6, "steam");
    spawnFloatingText(TRAY_RECT.x + TRAY_RECT.w * 0.5, TRAY_RECT.y + 14, "Tray cleared", "#6E5544", 18);
  }

  function tryServeCustomer(slotIndex) {
    if (mode !== "playing") return;
    const cust = state.customers[slotIndex];
    const slot = CUSTOMER_SLOTS[slotIndex];
    if (!cust) return;

    if (state.tray.length === 0) {
      cust.shake = 0.2;
      audio.error();
      spawnFloatingText(slot.x, 120, "Prep the order first!", "#9C4221", 18);
      return;
    }

    if (!arraysMatchSet(state.tray, cust.recipe.ingredients)) {
      cust.shake = 0.34;
      cust.patience = Math.max(0.5, cust.patience - 2.4);
      state.trayShake = 0.28;
      audio.error();
      spawnFloatingText(slot.x, 118, "Wrong mix!", "#C94C44", 20);
      return;
    }

    // Successful serve!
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
    spawnParticles(slot.x, 185, isFast ? 18 : 12, isFast ? "#F5BE4F" : "#80B973", 120, 220, 5.5, "spark");
    spawnFloatingText(slot.x, 138, `+$${earned}${tip > 0 ? " tip!" : ""}`, "#2E7042", 25);
    if (state.combo >= 2) {
      spawnFloatingText(slot.x, 108, `${state.combo}x Streak!`, "#C47D18", 18);
    }

    // Gently keep queue lively after clearing
    state.spawnTimer = Math.min(state.spawnTimer, 1.35);
    state.screenFlash = 0.12;
    state.screenFlashColor = "rgba(255, 240, 195, 0.26)";
  }

  function startShift() {
    Object.assign(state, createFreshState());
    mode = "playing";
    titleOverlay.hidden = true;
    pauseOverlay.hidden = true;
    gameoverOverlay.hidden = true;
    pauseBtn.hidden = false;
    restartCornerBtn.hidden = false;

    // Immediate opening customers so gameplay pops from second 1
    spawnCustomerIfSpace();
    state.spawnTimer = 1.6;
    audio.startBell();
    startBtn.blur();
  }

  function togglePause() {
    if (mode === "playing") {
      mode = "paused";
      pauseOverlay.hidden = false;
      pauseBtn.textContent = "▶";
    } else if (mode === "paused") {
      mode = "playing";
      pauseOverlay.hidden = true;
      pauseBtn.textContent = "⏸";
      lastTimestamp = performance.now();
    }
  }

  function finishShift(endedEarly) {
    mode = "gameover";
    state.endedEarly = endedEarly;
    pauseBtn.hidden = true;
    restartCornerBtn.hidden = true;
    pauseOverlay.hidden = true;
    pauseBtn.textContent = "⏸";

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
        "The morning line grew too restless. Keep an eye on restocking early and run parallel stations.";
      audio.angryLeave();
    } else {
      summaryBadge.textContent = "Shift Complete";
      summaryBadge.classList.remove("warn");
      summaryTitle.textContent = stars >= 4 ? "Outstanding Morning Rush!" : "Morning Rush Wrapped!";
      summaryNote.textContent =
        stars >= 4
          ? "Regulars are already raving about your pour speed and warm croissants."
          : "Solid shift! Try starting Espresso and Milk together to rack up fast-serve tips.";
      audio.finish();
    }

    gameoverOverlay.hidden = false;
  }

  function update(dt) {
    worldTime += dt;

    // Gentle floating sunbeam dust motes always animate (including title screen)
    for (const mote of state.sunMotes) {
      mote.x += mote.vx * dt;
      mote.y += mote.vy * dt + Math.sin(worldTime * 0.9 + mote.x * 0.01) * 4 * dt;
      if (mote.x > W + 10) mote.x = -10;
      if (mote.y < 60) mote.y = 460;
      if (mote.y > 470) mote.y = 65;
    }

    // Idle espresso steam on title screen for living atmosphere
    if (mode === "title") {
      if (Math.random() < dt * 2.5) {
        spawnSteam(138, 502, 1, 0.35);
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

    // Update stations
    for (const key of INGREDIENT_ORDER) {
      const st = state.stationState[key];
      const meta = INGREDIENT_META[key];
      const stationRect = STATIONS.find((s) => s.key === key);
      const cx = stationRect.x + stationRect.w * 0.5;

      if (st.pulse > 0) st.pulse = Math.max(0, st.pulse - dt * 2.5);
      if (st.shake > 0) st.shake = Math.max(0, st.shake - dt);

      if (st.mode === "brewing") {
        st.progress += dt / st.duration;
        if ((key === "beans" || key === "milk") && Math.random() < dt * 6) {
          spawnSteam(cx - 28, stationRect.y + 38, 1, 0.42);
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
          spawnParticles(TRAY_RECT.x + TRAY_RECT.w * 0.5, TRAY_RECT.y + 36, 7, meta.accent, 65, 110, 4, "spark");
        }
      } else if (st.mode === "restocking") {
        st.progress += dt / st.duration;
        if (st.progress >= 1) {
          st.mode = "idle";
          st.progress = 0;
          st.pulse = 1;
          state.stock[key] = meta.maxStock;
          audio.restockDone();
          spawnFloatingText(cx, stationRect.y + 18, `${meta.label} Full!`, "#357A49", 18);
          spawnParticles(cx, stationRect.y + 42, 8, "#88BF7E", 75, 140, 4.5, "spark");
        }
      }
    }

    // Spawn pacing tightens gently across the shift
    state.spawnTimer -= dt;
    const occupied = state.customers.filter(Boolean).length;
    if (state.spawnTimer <= 0 && occupied < MAX_SLOTS) {
      spawnCustomerIfSpace();
      const baseInterval = Math.max(3.3, 6.2 - (state.elapsed / SHIFT_DURATION) * 2.6);
      const jitter = (Math.random() - 0.5) * 1.4;
      state.spawnTimer = Math.max(2.2, baseInterval + jitter);
    }

    // Update customers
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
        spawnFloatingText(slot.x, 128, "Walked out! -15%", "#C94C44", 21);
        spawnParticles(slot.x, 190, 12, "#D9665B", 90, 160, 5, "circle");
        state.screenFlash = 0.16;
        state.screenFlashColor = "rgba(215, 75, 65, 0.25)";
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
        p.size += dt * 10;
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

  function fillRoundRect(x, y, w, h, r, fill, stroke = null, lineWidth = 2) {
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
    const wallGrad = ctx.createLinearGradient(0, 62, 0, 380);
    wallGrad.addColorStop(0, "#F7ECDC");
    wallGrad.addColorStop(1, "#EAD4B8");
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 62, W, 330);

    // Subtle vertical wallpaper stripes
    ctx.fillStyle = "rgba(186, 146, 102, 0.08)";
    for (let x = 0; x < W; x += 64) {
      ctx.fillRect(x, 62, 24, 300);
    }

    // Morning arched window on left-center wall
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(86, 302);
    ctx.lineTo(86, 168);
    ctx.arc(178, 168, 92, Math.PI, 0, false);
    ctx.lineTo(270, 302);
    ctx.closePath();
    const skyGrad = ctx.createLinearGradient(0, 76, 0, 302);
    skyGrad.addColorStop(0, "#9FD0E8");
    skyGrad.addColorStop(0.55, "#DDEFF7");
    skyGrad.addColorStop(1, "#FFF1CF");
    ctx.fillStyle = skyGrad;
    ctx.fill();
    ctx.clip();

    // Soft clouds
    const cloudOffset = (worldTime * 8) % 280;
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.beginPath();
    ctx.arc(110 + cloudOffset - 80, 148, 22, 0, Math.PI * 2);
    ctx.arc(134 + cloudOffset - 80, 142, 28, 0, Math.PI * 2);
    ctx.arc(162 + cloudOffset - 80, 150, 20, 0, Math.PI * 2);
    ctx.fill();

    // Distant warm rooftops
    ctx.fillStyle = "#D4A383";
    ctx.fillRect(76, 252, 70, 56);
    ctx.fillStyle = "#BC8A72";
    ctx.fillRect(142, 238, 66, 70);
    ctx.fillStyle = "#C9A17E";
    ctx.fillRect(204, 260, 72, 48);
    ctx.restore();

    // Window frame & mullions
    ctx.strokeStyle = "#8B6240";
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(86, 302);
    ctx.lineTo(86, 168);
    ctx.arc(178, 168, 92, Math.PI, 0, false);
    ctx.lineTo(270, 302);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(178, 76);
    ctx.lineTo(178, 302);
    ctx.moveTo(86, 198);
    ctx.lineTo(270, 198);
    ctx.stroke();

    // Wall chalkboard art on right wall
    fillRoundRect(972, 92, 234, 134, 10, "#37463D", "#7A5230", 6);
    ctx.fillStyle = "rgba(255, 248, 232, 0.88)";
    ctx.font = "bold 17px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TODAY'S SPECIAL", 1089, 122);
    ctx.strokeStyle = "rgba(242, 190, 92, 0.65)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(1002, 131);
    ctx.lineTo(1176, 131);
    ctx.stroke();
    ctx.font = "14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#F5E2B8";
    ctx.fillText("Fresh Roasted Beans", 1089, 158);
    ctx.fillText("Velvety Oat & Whole Milk", 1089, 180);
    ctx.fillText("Warm Butter Croissants", 1089, 202);

    // Floating shelf with tiny plant + jars behind counter
    fillRoundRect(420, 178, 440, 12, 4, "#8F603B", "#5E3C22", 2);
    // Cute ceramic jars
    fillRoundRect(455, 142, 28, 36, 5, "#D9C3A3", "#7F6248", 2);
    fillRoundRect(492, 136, 30, 42, 5, "#8FA893", "#4F6452", 2);
    fillRoundRect(756, 140, 32, 38, 6, "#DDA96B", "#8C5D2E", 2);
    // Little hanging leaves on shelf
    ctx.fillStyle = "#5F8D65";
    ctx.beginPath();
    ctx.ellipse(814, 156, 10, 18, -0.35, 0, Math.PI * 2);
    ctx.ellipse(830, 154, 10, 17, 0.35, 0, Math.PI * 2);
    ctx.ellipse(822, 144, 9, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    fillRoundRect(807, 158, 30, 20, 4, "#C77D52", "#874F30", 2);

    // Pendant lamps glowing warmly
    const lampXs = [360, 640, 920];
    for (const lx of lampXs) {
      ctx.strokeStyle = "#4A3222";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lx, 62);
      ctx.lineTo(lx, 96);
      ctx.stroke();

      const glow = ctx.createRadialGradient(lx, 114, 6, lx, 114, 78);
      glow.addColorStop(0, "rgba(255, 232, 168, 0.42)");
      glow.addColorStop(1, "rgba(255, 232, 168, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, 114, 78, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#D49B42";
      ctx.beginPath();
      ctx.moveTo(lx - 26, 112);
      ctx.quadraticCurveTo(lx, 86, lx + 26, 112);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "#7D531B";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#FFF5CE";
      ctx.beginPath();
      ctx.arc(lx, 114, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sage green wainscoting behind customers
    ctx.fillStyle = "#7D9882";
    ctx.fillRect(0, 300, W, 62);
    ctx.fillStyle = "#5F7864";
    ctx.fillRect(0, 298, W, 6);
    ctx.strokeStyle = "rgba(255, 248, 234, 0.18)";
    ctx.lineWidth = 2;
    for (let x = 20; x < W; x += 80) {
      ctx.strokeRect(x, 312, 60, 42);
    }

    // Diagonal golden morning sunbeam
    ctx.save();
    const beamGrad = ctx.createLinearGradient(120, 90, 560, 450);
    beamGrad.addColorStop(0, "rgba(255, 241, 198, 0.25)");
    beamGrad.addColorStop(1, "rgba(255, 241, 198, 0)");
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(90, 120);
    ctx.lineTo(270, 92);
    ctx.lineTo(640, 480);
    ctx.lineTo(310, 480);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Floating sun motes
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
      // Subtle empty stool marker on counter wall
      ctx.fillStyle = "rgba(92, 62, 38, 0.08)";
      fillRoundRect(slot.x - 36, 336, 72, 16, 8, "rgba(70, 45, 26, 0.08)");
      return;
    }

    const slideY = (1 - cust.enterAnim) * 44;
    const bob = Math.sin(cust.bobPhase) * 3.5;
    const shakeX = cust.shake > 0 ? Math.sin(worldTime * 55) * 7 : 0;
    const cx = slot.x + shakeX;
    const baseY = 362 + slideY + bob;

    const ratio = Math.max(0, cust.patience / cust.maxPatience);
    const matchesTray = state.tray.length > 0 && arraysMatchSet(state.tray, cust.recipe.ingredients);

    // Subtle glowing arch behind customer when order is ready to serve!
    if (matchesTray) {
      const pulse = 0.55 + Math.sin(worldTime * 7) * 0.25;
      ctx.save();
      ctx.fillStyle = `rgba(245, 194, 72, ${pulse * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(cx, 250, 86, 108, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Shoulders & torso
    ctx.fillStyle = cust.shirt;
    ctx.beginPath();
    ctx.ellipse(cx, baseY - 22, 54, 56, 0, Math.PI, 0, false);
    ctx.lineTo(cx + 54, baseY + 12);
    ctx.lineTo(cx - 54, baseY + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(42, 24, 14, 0.28)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Optional scarf
    if (cust.hasScarf) {
      fillRoundRect(cx - 32, baseY - 68, 64, 18, 9, "#F1DFC2", "#9F7E56", 2);
    }

    // Neck
    ctx.fillStyle = cust.skin;
    ctx.fillRect(cx - 12, baseY - 82, 24, 24);

    // Head
    ctx.fillStyle = cust.skin;
    ctx.beginPath();
    ctx.arc(cx, baseY - 108, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(62, 34, 18, 0.24)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Hair styles
    ctx.fillStyle = cust.hair;
    if (cust.hairStyle === 0) {
      // Classic bob
      ctx.beginPath();
      ctx.arc(cx, baseY - 114, 38, Math.PI * 0.9, Math.PI * 2.1);
      ctx.lineTo(cx + 42, baseY - 86);
      ctx.lineTo(cx - 42, baseY - 86);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = cust.skin;
      ctx.beginPath();
      ctx.ellipse(cx, baseY - 102, 30, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (cust.hairStyle === 1) {
      // Fluffy top puff
      ctx.beginPath();
      ctx.arc(cx, baseY - 118, 35, Math.PI, 0, false);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - 14, baseY - 134, 16, 0, Math.PI * 2);
      ctx.arc(cx + 8, baseY - 138, 17, 0, Math.PI * 2);
      ctx.arc(cx + 22, baseY - 128, 13, 0, Math.PI * 2);
      ctx.fill();
    } else if (cust.hairStyle === 2) {
      // Cozy beanie
      ctx.beginPath();
      ctx.arc(cx, baseY - 118, 36, Math.PI, 0, false);
      ctx.fillStyle = "#B85543";
      ctx.fill();
      fillRoundRect(cx - 38, baseY - 126, 76, 15, 7, "#9D4233", "#6D291E", 2);
      ctx.fillStyle = "#F5E5C8";
      ctx.beginPath();
      ctx.arc(cx, baseY - 154, 9, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Side sweep + bun
      ctx.beginPath();
      ctx.arc(cx, baseY - 144, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, baseY - 116, 36, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
    }

    // Soft blush cheeks
    ctx.fillStyle = ratio < 0.3 ? "rgba(218, 72, 62, 0.35)" : "rgba(232, 138, 128, 0.28)";
    ctx.beginPath();
    ctx.ellipse(cx - 18, baseY - 98, 6.5, 4, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 18, baseY - 98, 6.5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    const eyeY = baseY - 107;
    if (cust.blinking) {
      ctx.strokeStyle = "#2E1C12";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 16, eyeY);
      ctx.lineTo(cx - 7, eyeY);
      ctx.moveTo(cx + 7, eyeY);
      ctx.lineTo(cx + 16, eyeY);
      ctx.stroke();
    } else {
      ctx.fillStyle = "#2E1C12";
      ctx.beginPath();
      ctx.arc(cx - 12, eyeY, 3.6, 0, Math.PI * 2);
      ctx.arc(cx + 12, eyeY, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(cx - 11, eyeY - 1.2, 1.2, 0, Math.PI * 2);
      ctx.arc(cx + 13, eyeY - 1.2, 1.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glasses
    if (cust.hasGlasses) {
      ctx.strokeStyle = "#4A3222";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx - 12, eyeY, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 12, eyeY, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 3, eyeY);
      ctx.lineTo(cx + 3, eyeY);
      ctx.stroke();
    }

    // Eyebrows when impatient
    if (ratio < 0.36) {
      ctx.strokeStyle = "#3E2314";
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx - 19, eyeY - 11);
      ctx.lineTo(cx - 7, eyeY - 7);
      ctx.moveTo(cx + 19, eyeY - 11);
      ctx.lineTo(cx + 7, eyeY - 7);
      ctx.stroke();
    }

    // Expressive mouth
    ctx.strokeStyle = "#5C2F22";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (ratio >= 0.55) {
      ctx.arc(cx, baseY - 96, 8, 0.15 * Math.PI, 0.85 * Math.PI);
    } else if (ratio >= 0.28) {
      ctx.moveTo(cx - 7, baseY - 92);
      ctx.lineTo(cx + 7, baseY - 92);
    } else {
      ctx.arc(cx, baseY - 84, 8, 1.15 * Math.PI, 1.85 * Math.PI);
    }
    ctx.stroke();

    // Order bubble above customer
    const hovered = pointer.hoverId === `customer-${slotIndex}`;
    const bx = cx - 96;
    const by = 86;
    const bw = 192;
    const bh = 98;
    const borderColor = matchesTray
      ? "#D99520"
      : ratio < 0.28
      ? "#C94C44"
      : hovered
      ? "#8B6138"
      : "#C8AA80";

    // Bubble tail
    ctx.fillStyle = "#FFFBF2";
    ctx.beginPath();
    ctx.moveTo(cx - 10, by + bh - 2);
    ctx.lineTo(cx + 10, by + bh - 2);
    ctx.lineTo(cx, by + bh + 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = matchesTray ? 3.5 : 2.5;
    ctx.stroke();

    // Bubble card
    fillRoundRect(bx, by, bw, bh, 14, "#FFFBF2", borderColor, matchesTray ? 4 : 2.5);

    // Recipe name & price
    ctx.textAlign = "left";
    ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#3B2316";
    ctx.fillText(cust.recipe.name, bx + 12, by + 23);

    ctx.textAlign = "right";
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    ctx.fillStyle = "#3D7B4A";
    ctx.fillText(`$${cust.recipe.price}`, bx + bw - 12, by + 23);

    // Ingredient pills inside bubble
    const ings = cust.recipe.ingredients;
    const totalPillW = ings.length * 40 + (ings.length - 1) * 6;
    let px = cx - totalPillW * 0.5;
    const py = by + 35;

    for (const ing of ings) {
      const hasIt = state.tray.includes(ing);
      drawIngredientChip(px, py, 40, 32, ing, hasIt);
      px += 46;
    }

    // Patience bar
    const barX = bx + 12;
    const barY = by + 76;
    const barW = bw - 24;
    const barH = 10;
    fillRoundRect(barX, barY, barW, barH, 5, "#E7DAC6");
    const barColor = ratio >= 0.55 ? "#4C9A63" : ratio >= 0.28 ? "#E09F3E" : "#D14949";
    if (ratio > 0) {
      fillRoundRect(barX, barY, Math.max(8, barW * ratio), barH, 5, barColor);
    }

    // Key hint chip when ready to serve
    if (matchesTray) {
      const serveText = `SERVE [${slot.key}]`;
      fillRoundRect(cx - 50, by - 14, 100, 22, 11, "#E59D2C", "#FFF6E3", 2);
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(serveText, cx, by + 1);
    }
  }

  function drawIngredientChip(x, y, w, h, key, checked) {
    const meta = INGREDIENT_META[key];
    fillRoundRect(
      x,
      y,
      w,
      h,
      8,
      checked ? "#E3F2E2" : "#F5EBDC",
      checked ? "#4C9A63" : "#D1BA9A",
      checked ? 2.5 : 1.5
    );
    drawIngredientIcon(x + w * 0.5, y + h * 0.5, key, 10);
    if (checked) {
      ctx.fillStyle = "#3E8B53";
      ctx.beginPath();
      ctx.arc(x + w - 4, y + 4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + w - 7, y + 4);
      ctx.lineTo(x + w - 4.5, y + 6.5);
      ctx.lineTo(x + w - 0.5, y + 1.5);
      ctx.stroke();
    }
    // subtle unused tooltip reference safeguard
    void meta;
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
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.bezierCurveTo(-r * 0.35, -r * 0.2, r * 0.35, r * 0.2, 0, r * 0.9);
      ctx.stroke();
      ctx.restore();
    } else if (key === "milk") {
      ctx.fillStyle = "#F7F4ED";
      ctx.strokeStyle = "#8D9AA4";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 1.05);
      ctx.quadraticCurveTo(cx + r * 0.95, cy + r * 0.05, cx, cy + r * 0.95);
      ctx.quadraticCurveTo(cx - r * 0.95, cy + r * 0.05, cx, cy - r * 1.05);
      ctx.fill();
      ctx.stroke();
    } else if (key === "syrup") {
      fillRoundRect(cx - r * 0.55, cy - r * 0.65, r * 1.1, r * 1.55, 4, "#E29527", "#9E5E10", 1.5);
      ctx.fillStyle = "#F8D17E";
      ctx.fillRect(cx - r * 0.22, cy - r * 0.4, r * 0.22, r * 1.0);
      ctx.fillStyle = "#7D480C";
      ctx.fillRect(cx - r * 0.2, cy - r * 1.0, r * 0.4, r * 0.38);
    } else if (key === "pastry") {
      ctx.fillStyle = "#D48135";
      ctx.strokeStyle = "#8D4D1A";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 1, r * 1.2, r * 0.72, 0, Math.PI, 0, false);
      ctx.quadraticCurveTo(cx, cy + r * 0.55, cx - r * 1.2, cy + 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#F4BF77";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.45, cy - r * 0.42);
      ctx.lineTo(cx - r * 0.3, cy + r * 0.15);
      ctx.moveTo(cx + r * 0.45, cy - r * 0.42);
      ctx.lineTo(cx + r * 0.3, cy + r * 0.15);
      ctx.stroke();
    }
  }

  function drawCounterAndPrepArea() {
    // Top walnut counter slab
    const topGrad = ctx.createLinearGradient(0, 358, 0, 400);
    topGrad.addColorStop(0, "#B78055");
    topGrad.addColorStop(1, "#905C36");
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 358, W, 24);
    ctx.fillStyle = "#6F4324";
    ctx.fillRect(0, 380, W, 5);

    // Lower barista work surface
    const deskGrad = ctx.createLinearGradient(0, 385, 0, 720);
    deskGrad.addColorStop(0, "#6E4427");
    deskGrad.addColorStop(0.55, "#59351E");
    deskGrad.addColorStop(1, "#452715");
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, 385, W, H - 385);

    // Decorative wood trim lines
    ctx.strokeStyle = "rgba(255, 224, 184, 0.08)";
    ctx.lineWidth = 2;
    for (let y = 415; y < 710; y += 54) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Left Tip Jar (live visual feedback)
    const tipBounce = Math.sin(state.tipJarBounce * Math.PI) * 8;
    const tx = 310;
    const ty = 382 - tipBounce;
    fillRoundRect(tx - 34, ty, 68, 72, 14, "rgba(222, 240, 246, 0.36)", "rgba(255, 255, 255, 0.65)", 2.5);
    fillRoundRect(tx - 28, ty - 8, 56, 12, 4, "#C59B57", "#7D5B26", 2);
    // Coins piling in jar
    const coinCount = Math.min(8, Math.floor(state.revenue / 12));
    for (let c = 0; c < coinCount; c += 1) {
      ctx.fillStyle = "#F3BF4B";
      ctx.strokeStyle = "#A7741A";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(tx + ((c % 3) - 1) * 14, ty + 60 - Math.floor(c / 3) * 9, 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    fillRoundRect(tx - 22, ty + 20, 44, 20, 4, "#FFF4DB", "#B99464", 1.5);
    ctx.fillStyle = "#5B3B22";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("TIPS", tx, ty + 34);

    // Center Serving Prep Mat
    const shakeX = state.trayShake > 0 ? Math.sin(worldTime * 60) * 6 : 0;
    const popScale = 1 + Math.sin(state.trayPop * Math.PI) * 0.05;
    ctx.save();
    ctx.translate(TRAY_RECT.x + TRAY_RECT.w * 0.5 + shakeX, TRAY_RECT.y + TRAY_RECT.h * 0.5);
    ctx.scale(popScale, popScale);
    ctx.translate(-(TRAY_RECT.x + TRAY_RECT.w * 0.5), -(TRAY_RECT.y + TRAY_RECT.h * 0.5));

    fillRoundRect(TRAY_RECT.x, TRAY_RECT.y, TRAY_RECT.w, TRAY_RECT.h, 18, "#EBD7B8", "#C89B62", 4);
    fillRoundRect(TRAY_RECT.x + 10, TRAY_RECT.y + 8, TRAY_RECT.w - 20, TRAY_RECT.h - 16, 12, "#FBF3E4", "#DEC6A2", 2);

    ctx.textAlign = "left";
    ctx.fillStyle = "#7D583B";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText("PREP TRAY", TRAY_RECT.x + 22, TRAY_RECT.y + 26);

    // Draw live ceramic mug assembly on left half of tray
    const hasBeans = state.tray.includes("beans");
    const hasMilk = state.tray.includes("milk");
    const hasSyrup = state.tray.includes("syrup");
    const hasPastry = state.tray.includes("pastry");

    const cupX = TRAY_RECT.x + 92;
    const cupY = TRAY_RECT.y + 56;
    if (hasBeans || hasMilk || hasSyrup) {
      // Saucer
      ctx.fillStyle = "#E4D9C8";
      ctx.beginPath();
      ctx.ellipse(cupX, cupY + 18, 42, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cup handle
      ctx.strokeStyle = "#F5EFE6";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cupX + 26, cupY + 2, 11, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      // Cup body
      fillRoundRect(cupX - 28, cupY - 18, 56, 36, 10, "#FAF6F0", "#B9A994", 2);
      // Drink fill layers inside rim
      ctx.beginPath();
      ctx.ellipse(cupX, cupY - 15, 23, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = hasMilk ? "#DFC49C" : hasBeans ? "#4B2B18" : "#E69B2B";
      ctx.fill();
      if (hasBeans && hasMilk) {
        // Simple latte art heart
        ctx.fillStyle = "#FFF8EC";
        ctx.beginPath();
        ctx.arc(cupX - 4, cupY - 15, 4, 0, Math.PI * 2);
        ctx.arc(cupX + 4, cupY - 15, 4, 0, Math.PI * 2);
        ctx.moveTo(cupX - 8, cupY - 14);
        ctx.lineTo(cupX, cupY - 9);
        ctx.lineTo(cupX + 8, cupY - 14);
        ctx.fill();
      }
      if (hasSyrup) {
        ctx.strokeStyle = "#C97512";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cupX - 12, cupY - 15);
        ctx.quadraticCurveTo(cupX, cupY - 21, cupX + 12, cupY - 15);
        ctx.stroke();
      }
    } else {
      ctx.strokeStyle = "#D8C2A2";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(cupX, cupY + 4, 30, 14, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Pastry side plate
    const plateX = TRAY_RECT.x + 178;
    const plateY = TRAY_RECT.y + 56;
    if (hasPastry) {
      ctx.fillStyle = "#ECE3D3";
      ctx.strokeStyle = "#B8A88E";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(plateX, plateY + 12, 34, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawIngredientIcon(plateX, plateY + 2, "pastry", 19);
    }

    // Live ingredient slot chips on right side of tray
    let cx = TRAY_RECT.x + 226;
    for (let i = 0; i < INGREDIENT_ORDER.length; i += 1) {
      const k = INGREDIENT_ORDER[i];
      const active = state.tray.includes(k);
      const sx = cx + (i % 2) * 70;
      const sy = TRAY_RECT.y + 20 + Math.floor(i / 2) * 32;
      fillRoundRect(
        sx,
        sy,
        62,
        26,
        8,
        active ? "#E2F2E1" : "#EFE5D6",
        active ? "#4C9A63" : "#D4C2A6",
        active ? 2 : 1.5
      );
      drawIngredientIcon(sx + 16, sy + 13, k, 7.5);
      ctx.fillStyle = active ? "#2B693C" : "#9E8971";
      ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "left";
      ctx.fillText(INGREDIENT_META[k].short, sx + 32, sy + 17);
    }

    ctx.restore();

    // Clear / Dump button next to tray
    const dumpHovered = pointer.hoverId === "dump";
    const canDump = state.tray.length > 0;
    fillRoundRect(
      DUMP_BTN.x,
      DUMP_BTN.y,
      DUMP_BTN.w,
      DUMP_BTN.h,
      12,
      canDump ? (dumpHovered ? "#DC6458" : "#C44D44") : "#7C5B44",
      canDump ? "#FFE5DF" : "#9E7E66",
      2
    );
    ctx.fillStyle = canDump ? "#FFF9F5" : "#C7B29F";
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("CLEAR", DUMP_BTN.x + DUMP_BTN.w * 0.5, DUMP_BTN.y + 27);
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("[X]", DUMP_BTN.x + DUMP_BTN.w * 0.5, DUMP_BTN.y + 44);
  }

  function drawStations() {
    for (const s of STATIONS) {
      const meta = INGREDIENT_META[s.key];
      const st = state.stationState[s.key];
      const stock = state.stock[s.key];
      const stockRatio = stock / meta.maxStock;
      const hovered = pointer.hoverId === `station-${s.key}`;
      const restockHovered = pointer.hoverId === `restock-${s.key}`;
      const shakeX = st.shake > 0 ? Math.sin(worldTime * 55) * 6 : 0;
      const pulseLift = st.pulse > 0 ? Math.sin(st.pulse * Math.PI) * 5 : 0;

      const x = s.x + shakeX;
      const y = s.y - pulseLift;

      // Shadow
      fillRoundRect(x + 2, y + 6, s.w, s.h, 16, "rgba(22, 12, 6, 0.34)");

      // Station panel body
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
      fillRoundRect(x, y, s.w, s.h, 16, bgGrad, border, 3.5);

      // Station artwork badge on left
      fillRoundRect(x + 14, y + 16, 68, 68, 14, "#3F2A1E", "#8B6340", 2.5);
      drawStationIllustration(x + 48, y + 50, s.key, st.mode === "brewing" ? st.progress : 0);

      // Keybind badge
      fillRoundRect(x + s.w - 38, y + 10, 26, 22, 6, "#4C301E");
      ctx.fillStyle = "#FFF4DD";
      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(meta.stationKey, x + s.w - 25, y + 25);

      // Title & stock count
      ctx.textAlign = "left";
      ctx.fillStyle = "#3B2316";
      ctx.font = "bold 18px 'Trebuchet MS', sans-serif";
      ctx.fillText(meta.label, x + 94, y + 32);

      const stockColor = stock === 0 ? "#C94C44" : stock <= 2 ? "#C87918" : "#3E7C4E";
      ctx.fillStyle = stockColor;
      ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
      ctx.fillText(stock === 0 ? "EMPTY!" : `${stock}/${meta.maxStock} left`, x + 94, y + 54);

      // Stock bar
      const sbX = x + 94;
      const sbY = y + 63;
      const sbW = 152;
      fillRoundRect(sbX, sbY, sbW, 12, 6, "#D3BFA4");
      if (stockRatio > 0) {
        fillRoundRect(sbX, sbY, Math.max(8, sbW * stockRatio), 12, 6, stockColor);
      }

      // Bottom action row: status pill / progress on left, Restock button on right
      if (st.mode === "brewing" || st.mode === "restocking") {
        const px = x + 14;
        const py = y + 92;
        const pw = s.w - 28;
        fillRoundRect(px, py, pw, 24, 9, "#D8C3A4");
        fillRoundRect(
          px,
          py,
          Math.max(12, pw * Math.min(1, st.progress)),
          24,
          9,
          st.mode === "brewing" ? "#4C9A63" : "#DE942B"
        );
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          st.mode === "brewing" ? `Preparing ${meta.label}...` : `Restocking ${meta.label}...`,
          px + pw * 0.5,
          py + 16
        );
      } else {
        // Clickable hint left
        ctx.textAlign = "left";
        ctx.fillStyle = stock === 0 ? "#B8352E" : "#6D4F38";
        ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
        ctx.fillText(
          stock === 0 ? "Restock →" : `Prep (${meta.prepTime.toFixed(1)}s)`,
          x + 16,
          y + 109
        );

        // Restock button
        const canRestock = stock < meta.maxStock;
        const rx = s.restock.x + shakeX;
        const ry = s.restock.y - pulseLift;
        fillRoundRect(
          rx,
          ry,
          s.restock.w,
          s.restock.h,
          8,
          canRestock ? (restockHovered ? "#EDA93B" : stock === 0 ? "#D65A4F" : "#CC8B2D") : "#BCA78E",
          canRestock ? "#FFF3DB" : "#D6C4AD",
          1.8
        );
        ctx.fillStyle = "#FFFDF8";
        ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`Restock $${meta.restockCost} [${meta.restockKey}]`, rx + s.restock.w * 0.5, ry + 18);
      }
    }
  }

  function drawStationIllustration(cx, cy, key, brewProgress) {
    if (key === "beans") {
      // Compact copper espresso machine
      fillRoundRect(cx - 22, cy - 22, 44, 44, 6, "#C9854B", "#7A4820", 2);
      fillRoundRect(cx - 14, cy - 10, 28, 12, 3, "#3D2A1F");
      fillRoundRect(cx - 10, cy + 7, 20, 13, 3, "#F5EFE6");
      if (brewProgress > 0) {
        ctx.strokeStyle = "#4B2B18";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx, cy + 2);
        ctx.lineTo(cx, cy + 12);
        ctx.stroke();
      }
    } else if (key === "milk") {
      // Stainless steaming pitcher
      ctx.fillStyle = "#DCE3E8";
      ctx.strokeStyle = "#7D8B96";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 16);
      ctx.lineTo(cx + 12, cy - 16);
      ctx.lineTo(cx + 17, cy + 18);
      ctx.lineTo(cx - 17, cy + 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + 16, cy, 8, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(cx, cy - 14, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (key === "syrup") {
      drawIngredientIcon(cx, cy + 3, "syrup", 19);
    } else if (key === "pastry") {
      // Warm glass bakery dome
      ctx.fillStyle = "rgba(255, 212, 136, 0.3)";
      ctx.strokeStyle = "#E8B774";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy + 8, 22, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawIngredientIcon(cx, cy + 4, "pastry", 14);
      fillRoundRect(cx - 24, cy + 8, 48, 7, 3, "#C8955A");
    }
  }

  function drawTopHUD() {
    // Warm top wood bar
    const hudGrad = ctx.createLinearGradient(0, 0, 0, 62);
    hudGrad.addColorStop(0, "#3F2617");
    hudGrad.addColorStop(1, "#2F1B10");
    ctx.fillStyle = hudGrad;
    ctx.fillRect(0, 0, W, 62);
    ctx.fillStyle = "#D99B38";
    ctx.fillRect(0, 60, W, 2.5);

    // 1. Shift Clock
    const mins = Math.floor(state.timeLeft / 60);
    const secs = Math.floor(state.timeLeft % 60);
    const timeStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
    const urgent = state.timeLeft <= 20;

    fillRoundRect(20, 11, 218, 40, 11, urgent ? "#6E231F" : "#4E3220", urgent ? "#E5655B" : "#7D5636", 2);
    ctx.textAlign = "left";
    ctx.fillStyle = urgent ? "#FFC5BF" : "#F3D39E";
    ctx.font = "bold 21px 'Trebuchet MS', sans-serif";
    ctx.fillText(`⏱ ${timeStr}`, 34, 38);
    ctx.fillStyle = "#E5CFB1";
    ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
    ctx.fillText(getShiftPhase(state.elapsed).toUpperCase(), 134, 36);

    // 2. Revenue & Profit
    const net = state.revenue - state.restockSpent;
    fillRoundRect(256, 11, 214, 40, 11, "#4E3220", "#7D5636", 2);
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("PROFIT", 272, 26);
    ctx.fillStyle = net < 0 ? "#F29189" : "#9AE29E";
    ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${net < 0 ? "-" : ""}$${Math.abs(net)}`, 272, 45);
    ctx.fillStyle = "#F5D289";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(`REV $${state.revenue}`, 368, 36);

    // 3. Orders Served & Combo
    fillRoundRect(488, 11, 224, 40, 11, "#4E3220", "#7D5636", 2);
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("SERVED", 504, 26);
    ctx.fillStyle = "#FFF3DC";
    ctx.font = "bold 20px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${state.served}`, 504, 45);
    ctx.fillStyle = "#E89B90";
    ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
    ctx.fillText(`MISS ${state.missed}`, 558, 36);
    if (state.combo >= 2) {
      fillRoundRect(634, 18, 66, 26, 8, "#D48C22");
      ctx.fillStyle = "#FFFDF7";
      ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${state.combo}x 🔥`, 667, 36);
      ctx.textAlign = "left";
    }

    // 4. Customer Satisfaction meter
    const sat = Math.max(0, Math.min(100, state.satisfaction));
    const satColor = sat >= 60 ? "#5DB572" : sat >= 32 ? "#E8A73A" : "#D95149";
    fillRoundRect(732, 11, 384, 40, 11, "#4E3220", "#7D5636", 2);
    ctx.fillStyle = "#D9B98A";
    ctx.font = "bold 11px 'Trebuchet MS', sans-serif";
    ctx.fillText("SATISFACTION", 748, 27);
    ctx.textAlign = "right";
    ctx.fillStyle = "#FFF4E0";
    ctx.font = "bold 15px 'Trebuchet MS', sans-serif";
    ctx.fillText(`${Math.round(sat)}%`, 1098, 27);

    fillRoundRect(748, 33, 350, 11, 5, "#2C1A10");
    if (sat > 0) {
      fillRoundRect(748, 33, Math.max(10, 350 * (sat / 100)), 11, 5, satColor);
    }
  }

  function drawBottomRecipeStrip() {
    fillRoundRect(0, 636, W, 84, 0, "#3A2315");
    ctx.fillStyle = "#8C633D";
    ctx.fillRect(0, 636, W, 2.5);

    const cardW = 166;
    const gap = 10;
    const startX = (W - (RECIPES.length * cardW + (RECIPES.length - 1) * gap)) * 0.5;
    const y = 646;

    for (let i = 0; i < RECIPES.length; i += 1) {
      const r = RECIPES[i];
      const unlocked = state.elapsed >= r.unlockAt || mode === "title";
      const rx = startX + i * (cardW + gap);

      fillRoundRect(
        rx,
        y,
        cardW,
        44,
        10,
        unlocked ? "#553622" : "#301D12",
        unlocked ? "#8D6843" : "#513726",
        1.5
      );

      ctx.textAlign = "left";
      ctx.font = "bold 11.5px 'Trebuchet MS', sans-serif";
      ctx.fillStyle = unlocked ? "#FBEAD0" : "#8F745D";
      ctx.fillText(r.name, rx + 9, y + 17);

      ctx.textAlign = "right";
      ctx.fillStyle = unlocked ? "#9DE0A0" : "#7A624E";
      ctx.fillText(unlocked ? `$${r.price}` : `${r.unlockAt}s`, rx + cardW - 9, y + 17);

      let dx = rx + 14;
      for (const ing of r.ingredients) {
        const meta = INGREDIENT_META[ing];
        ctx.fillStyle = unlocked ? meta.color : "#5B4435";
        ctx.beginPath();
        ctx.arc(dx, y + 31, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = unlocked ? "rgba(255,255,255,0.45)" : "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        dx += 18;
      }
    }

    ctx.textAlign = "center";
    ctx.fillStyle = "#D4B998";
    ctx.font = "12px 'Trebuchet MS', sans-serif";
    ctx.fillText(
      "Prep: Click Stations or 1–4   ·   Restock: Q / W / E / T   ·   Serve: Click Customer or A / S / D / F   ·   Clear Tray: X   ·   Pause: P",
      W * 0.5,
      708
    );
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
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    drawBackground();

    // Draw customers behind the front counter
    for (let i = 0; i < MAX_SLOTS; i += 1) {
      drawCustomer(i);
    }

    drawCounterAndPrepArea();
    drawStations();
    drawTopHUD();
    drawBottomRecipeStrip();
    drawParticlesAndPopups();

    if (state.screenFlash > 0) {
      ctx.fillStyle = state.screenFlashColor;
      ctx.globalAlpha = state.screenFlash;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  // Single requestAnimationFrame loop driving simulation + rendering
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
      const cust = state.customers[slot.index];
      if (!cust) continue;
      const hitBox = { x: slot.x - 102, y: 70, w: 204, h: 292 };
      if (hitRect(px, py, hitBox)) {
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
      const hitBox = { x: slot.x - 102, y: 70, w: 204, h: 292 };
      if (hitRect(px, py, hitBox)) {
        tryServeCustomer(slot.index);
        return;
      }
    }
  }

  // Pointer events
  canvas.addEventListener("pointermove", (e) => {
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    pointer.inside = true;
    updateHover(x, y);
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.inside = false;
    pointer.hoverId = null;
    canvas.style.cursor = "default";
  });

  canvas.addEventListener("pointerdown", (e) => {
    const { x, y } = toLogicalCoords(e.clientX, e.clientY);
    updateHover(x, y);
    handleCanvasClick(x, y);
  });

  // Keyboard shortcuts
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

  // UI Button bindings
  startBtn.addEventListener("click", startShift);
  resumeBtn.addEventListener("click", togglePause);
  pauseBtn.addEventListener("click", togglePause);
  pauseRestartBtn.addEventListener("click", startShift);
  restartBtn.addEventListener("click", startShift);
  restartCornerBtn.addEventListener("click", startShift);
  muteBtn.addEventListener("click", toggleMute);

  window.addEventListener("resize", resizeCanvas);

  // Boot
  resizeCanvas();
  ensureSingleLoop();
})();
