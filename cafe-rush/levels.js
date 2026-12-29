(() => {
  "use strict";

  /**
   * Per-level configuration for Morning Pour (960 x 540 logical playfield).
   * Keeps Training, Level 1 (original setup), Level 2 (escalated with moving blockers
   * and tighter timing), and Full Shift cleanly separated.
   */

  function cloneBlockerList(list) {
    return list.map((b) => {
      const opening = {
        x: b.x,
        y: b.y,
        vx: b.vx,
        phase: b.initialPhase || "telegraph",
        phaseTimer: b.telegraphSeconds
      };
      return {
        ...b,
        phase: opening.phase,
        phaseTimer: opening.phaseTimer,
        resetValue: opening
      };
    });
  }

  // Separate immutable constraint object applied ONLY to Level 2
  const LEVEL2_CONSTRAINTS = Object.freeze({
    id: "rush-pass-discipline",
    applyOnlyInLevel: 2,
    requireClearPassOnServe: true,
    requireClearShutterOnPrep: true,
    // Iteration 1: fair blocker hit penalty with brief cooldown prevents instant multi-frame wipeouts
    blockPenaltySatisfaction: 4,
    blockPenaltyCooldownSeconds: 0.9,
    trayFreshnessSeconds: 7.5,
    coldTrayPenaltySatisfaction: 8,
    minClearGapSeconds: 2.2
  });

  const LEVEL_CONFIGS = Object.freeze({
    0: Object.freeze({
      id: 0,
      name: "Training",
      shortLabel: "TRAINING",
      isTraining: true,
      hazardsActive: false,
      usesCountdown: false,
      duration: 0,
      targetOrders: 3,
      allowedStations: Object.freeze(["beans", "milk"]),
      allowedRecipes: Object.freeze(["espresso", "latte"]),
      maxSeats: 2,
      restockCost: 0,
      patienceScale: 1.0,
      prepTimeScale: 1.0,
      spawnIntervalBase: 5.0,
      positionalCheck: true,
      movingBlockers: false,
      blockers: Object.freeze([]),
      constraints: null
    }),

    // Level 1 retains its exact original setup (Beans + Milk, Espresso + Latte, 2 seats, elapsed timer, no blockers)
    1: Object.freeze({
      id: 1,
      name: "Level 1 · Morning Bar",
      shortLabel: "LVL 1",
      isTraining: false,
      hazardsActive: true,
      usesCountdown: false,
      duration: 0,
      targetOrders: 4,
      allowedStations: Object.freeze(["beans", "milk"]),
      allowedRecipes: Object.freeze(["espresso", "latte"]),
      maxSeats: 2,
      restockCost: 4,
      patienceScale: 1.0,
      prepTimeScale: 1.0,
      spawnIntervalBase: 5.0,
      positionalCheck: true,
      movingBlockers: false,
      blockers: Object.freeze([]),
      constraints: null
    }),

    // Level 2 escalates with all 4 stations, 3 seats, tighter timing/countdown, and 2 moving blockers
    2: Object.freeze({
      id: 2,
      name: "Level 2 · Rush Pass",
      shortLabel: "LVL 2",
      isTraining: false,
      hazardsActive: true,
      usesCountdown: true,
      // Iteration 2: tightened countdown from 75s -> 42s for real rush urgency
      duration: 42,
      targetOrders: 6,
      allowedStations: Object.freeze(["beans", "milk", "syrup", "pastry"]),
      allowedRecipes: Object.freeze(["espresso", "latte", "croissant", "vanilla", "caramel", "combo"]),
      maxSeats: 3,
      restockCost: 6,
      patienceScale: 0.78,
      prepTimeScale: 0.9,
      spawnIntervalBase: 3.4,
      // Iteration 3: brisker blocker sweep (1.0 -> 1.15) while preserving >=2.2s gap
      blockerSpeedScale: 1.15,
      maxActiveBlockers: 2,
      minClearGapSeconds: 2.2,
      victoryCriteria: Object.freeze({
        minOrdersServed: 6,
        minSatisfaction: 50,
        minNetProfit: 20,
        requireTimeRemaining: true
      }),
      positionalCheck: false, // Full-shift rush accepts any order of ingredients on tray
      movingBlockers: true,
      blockers: Object.freeze([
        Object.freeze({
          id: "pass-cart",
          kind: "passCart",
          label: "CART",
          x: 46,
          y: 234,
          w: 78,
          h: 36,
          minX: 46,
          maxX: 700,
          vx: 128,
          initialPhase: "telegraph",
          telegraphSeconds: 1.2,
          gapSeconds: 2.2
        }),
        Object.freeze({
          id: "station-shutter",
          kind: "shutter",
          label: "STEAM",
          x: 842,
          y: 362,
          w: 88,
          h: 14,
          minX: 30,
          maxX: 842,
          vx: -146,
          initialPhase: "telegraph",
          telegraphSeconds: 1.4,
          gapSeconds: 2.4
        })
      ]),
      constraints: LEVEL2_CONSTRAINTS
    }),

    // Full Shift (classic 2:00 morning rush, all 4 seats & all 7 recipes)
    3: Object.freeze({
      id: 3,
      name: "Full Shift",
      shortLabel: "SHIFT",
      isTraining: false,
      hazardsActive: true,
      usesCountdown: true,
      duration: 120,
      targetOrders: 0,
      allowedStations: Object.freeze(["beans", "milk", "syrup", "pastry"]),
      allowedRecipes: Object.freeze(["espresso", "latte", "croissant", "vanilla", "caramel", "combo", "signature"]),
      maxSeats: 4,
      restockCost: 6,
      patienceScale: 0.92,
      prepTimeScale: 1.0,
      spawnIntervalBase: 5.2,
      positionalCheck: false,
      movingBlockers: false,
      blockers: Object.freeze([]),
      constraints: null
    })
  });

  function getLevelConfig(levelId) {
    return LEVEL_CONFIGS[levelId] || LEVEL_CONFIGS[1];
  }

  function createLevelBlockers(levelId) {
    const cfg = getLevelConfig(levelId);
    if (!cfg.movingBlockers || !cfg.blockers.length) return [];
    const scale = cfg.blockerSpeedScale || 1.0;
    const limit = cfg.maxActiveBlockers || cfg.blockers.length;
    return cloneBlockerList(
      cfg.blockers.slice(0, limit).map((b) => ({
        ...b,
        vx: Math.round(b.vx * scale),
        gapSeconds: Math.max(cfg.minClearGapSeconds || b.gapSeconds, b.gapSeconds)
      }))
    );
  }

  function resetLevelBlockers(blockers) {
    if (!Array.isArray(blockers)) return;
    for (const b of blockers) {
      b.x = b.resetValue.x;
      b.y = b.resetValue.y;
      b.vx = b.resetValue.vx;
      b.phase = b.resetValue.phase;
      b.phaseTimer = b.resetValue.phaseTimer;
    }
  }

  function isXOverlapping(ax, aw, bx, bw) {
    return ax < bx + bw && ax + aw > bx;
  }

  function getLevelConstraints(levelId) {
    const cfg = getLevelConfig(levelId);
    return cfg.constraints && cfg.constraints.applyOnlyInLevel === levelId ? cfg.constraints : null;
  }

  window.CafeLevels = {
    LEVEL2_CONSTRAINTS,
    LEVEL_CONFIGS,
    getLevelConfig,
    getLevelConstraints,
    createLevelBlockers,
    resetLevelBlockers,
    isXOverlapping
  };
})();
