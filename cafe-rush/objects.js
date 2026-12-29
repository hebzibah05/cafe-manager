(() => {
  "use strict";

  /**
   * Interactive object definitions for Morning Pour (960 x 540 logical canvas).
   * Every interactive part declares:
   *   - id
   *   - kind
   *   - position: { x, y }
   *   - shape: { type: "roundRect", w, h, r }
   *   - state: "idle" | "selected" | "completed"
   *   - resetValue: immutable opening baseline restored on reset
   */

  const INGREDIENT_META = {
    beans: {
      key: "beans",
      label: "Beans",
      short: "B",
      color: "#4A2916",
      accent: "#8A522C",
      maxStock: 10,
      startStock: 8,
      trainingStock: 3,
      restockCost: 6,
      prepTime: 1.0,
      restockTime: 1.05,
      stationKey: "1",
      restockKey: "Q"
    },
    milk: {
      key: "milk",
      label: "Milk",
      short: "M",
      color: "#F3EDE2",
      accent: "#C8BDB0",
      maxStock: 10,
      startStock: 8,
      trainingStock: 8,
      restockCost: 6,
      prepTime: 0.95,
      restockTime: 1.05,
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
      trainingStock: 6,
      restockCost: 6,
      prepTime: 0.55,
      restockTime: 0.95,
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
      trainingStock: 5,
      restockCost: 7,
      prepTime: 0.9,
      restockTime: 1.15,
      stationKey: "4",
      restockKey: "T"
    }
  };

  const INGREDIENT_ORDER = ["beans", "milk", "syrup", "pastry"];

  const SERVE_KEYS = ["A", "S", "D", "F"];
  const CUSTOMER_CENTER_XS = [128, 362, 596, 830];
  const STATION_XS = [18, 252, 486, 720];

  function cloneValue(val) {
    if (Array.isArray(val)) return val.map(cloneValue);
    if (val && typeof val === "object") {
      const out = {};
      for (const k of Object.keys(val)) {
        out[k] = cloneValue(val[k]);
      }
      return out;
    }
    return val;
  }

  function makeInteractiveObject(config) {
    const resetValue = {
      position: cloneValue(config.position),
      shape: cloneValue(config.shape),
      state: "idle",
      ...(config.resetExtra ? cloneValue(config.resetExtra) : {})
    };

    const obj = {
      id: config.id,
      kind: config.kind,
      meta: config.meta ? cloneValue(config.meta) : {},
      position: cloneValue(resetValue.position),
      shape: cloneValue(resetValue.shape),
      state: resetValue.state,
      resetValue
    };

    // Apply initial dynamic fields from resetValue
    applyResetExtra(obj);
    return obj;
  }

  function applyResetExtra(obj) {
    obj.position = cloneValue(obj.resetValue.position);
    obj.shape = cloneValue(obj.resetValue.shape);
    obj.state = obj.resetValue.state;
    for (const k of Object.keys(obj.resetValue)) {
      if (k === "position" || k === "shape" || k === "state") continue;
      obj[k] = cloneValue(obj.resetValue[k]);
    }
  }

  function createInteractiveRegistry(isTraining) {
    const stations = INGREDIENT_ORDER.map((key, idx) => {
      const meta = INGREDIENT_META[key];
      const startStock = isTraining ? meta.trainingStock : meta.startStock;
      return makeInteractiveObject({
        id: `station-${key}`,
        kind: "station",
        meta: { key, label: meta.label, stationKey: meta.stationKey, restockKey: meta.restockKey },
        position: { x: STATION_XS[idx], y: 372 },
        shape: { type: "roundRect", w: 222, h: 102, r: 13 },
        resetExtra: {
          stock: startStock,
          actionMode: "none", // "none" | "brewing" | "restocking"
          progress: 0,
          duration: 1,
          pulse: 0,
          shake: 0,
          completedTimer: 0
        }
      });
    });

    const restockButtons = INGREDIENT_ORDER.map((key, idx) => {
      const meta = INGREDIENT_META[key];
      return makeInteractiveObject({
        id: `restock-${key}`,
        kind: "restock",
        meta: { key, label: meta.label, restockKey: meta.restockKey, restockCost: meta.restockCost },
        position: { x: STATION_XS[idx] + 112, y: 443 },
        shape: { type: "roundRect", w: 100, h: 23, r: 7 },
        resetExtra: {
          progress: 0,
          completedTimer: 0
        }
      });
    });

    const customers = CUSTOMER_CENTER_XS.map((cx, idx) =>
      makeInteractiveObject({
        id: `customer-${idx}`,
        kind: "customer",
        meta: { index: idx, centerX: cx, key: SERVE_KEYS[idx] },
        position: { x: cx - 88, y: 52 },
        shape: { type: "roundRect", w: 176, h: 220, r: 12 },
        resetExtra: {
          occupied: false,
          completedTimer: 0,
          lastEarned: 0
        }
      })
    );

    const prepTray = makeInteractiveObject({
      id: "prep-tray",
      kind: "tray",
      meta: { label: "Prep Tray" },
      position: { x: 292, y: 282 },
      shape: { type: "roundRect", w: 356, h: 74, r: 14 },
      resetExtra: {
        items: [],
        shake: 0,
        pop: 0,
        completedTimer: 0
      }
    });

    const clearButton = makeInteractiveObject({
      id: "clear-tray",
      kind: "clear",
      meta: { label: "Clear", key: "X" },
      position: { x: 662, y: 296 },
      shape: { type: "roundRect", w: 58, h: 48, r: 10 },
      resetExtra: {
        completedTimer: 0
      }
    });

    const tipJar = makeInteractiveObject({
      id: "tip-jar",
      kind: "tipJar",
      meta: { label: "Tips" },
      position: { x: 190, y: 294 },
      shape: { type: "roundRect", w: 52, h: 54, r: 10 },
      resetExtra: {
        coins: 0,
        bounce: 0,
        completedTimer: 0
      }
    });

    const all = [
      ...stations,
      ...restockButtons,
      ...customers,
      prepTray,
      clearButton,
      tipJar
    ];

    const byId = {};
    for (const obj of all) {
      byId[obj.id] = obj;
    }

    return {
      isTraining: Boolean(isTraining),
      stations,
      restockButtons,
      customers,
      prepTray,
      clearButton,
      tipJar,
      all,
      byId
    };
  }

  function resetObject(obj) {
    applyResetExtra(obj);
    return obj;
  }

  function resetRegistry(registry) {
    for (const obj of registry.all) {
      applyResetExtra(obj);
    }
    return registry;
  }

  function getRect(obj) {
    return {
      x: obj.position.x,
      y: obj.position.y,
      w: obj.shape.w,
      h: obj.shape.h,
      r: obj.shape.r
    };
  }

  function hitTest(obj, px, py) {
    return (
      px >= obj.position.x &&
      px <= obj.position.x + obj.shape.w &&
      py >= obj.position.y &&
      py <= obj.position.y + obj.shape.h
    );
  }

  function snapshotObject(obj) {
    const snap = {
      id: obj.id,
      kind: obj.kind,
      position: cloneValue(obj.position),
      shape: cloneValue(obj.shape),
      state: obj.state
    };
    if ("stock" in obj) snap.stock = obj.stock;
    if ("actionMode" in obj) snap.actionMode = obj.actionMode;
    if ("progress" in obj) snap.progress = Number(obj.progress.toFixed(4));
    if ("items" in obj) snap.items = [...obj.items];
    if ("occupied" in obj) snap.occupied = obj.occupied;
    if ("coins" in obj) snap.coins = obj.coins;
    if ("completedTimer" in obj) snap.completedTimer = Number(obj.completedTimer.toFixed(4));
    return snap;
  }

  function snapshotRegistry(registry) {
    return registry.all.map(snapshotObject);
  }

  // Shared high-contrast state style lookup for idle, selected, and completed
  function getStatePalette(state) {
    if (state === "selected") {
      return {
        label: "SELECTED",
        border: "#F5B82E",
        borderWidth: 3.6,
        halo: "rgba(246, 195, 74, 0.34)",
        badgeBg: "#D98A14",
        badgeText: "#FFFDF6"
      };
    }
    if (state === "completed") {
      return {
        label: "DONE",
        border: "#2E8547",
        borderWidth: 3.2,
        halo: "rgba(76, 169, 98, 0.28)",
        badgeBg: "#2E8547",
        badgeText: "#F4FFF2"
      };
    }
    return {
      label: "IDLE",
      border: "#BFA278",
      borderWidth: 2.2,
      halo: null,
      badgeBg: null,
      badgeText: null
    };
  }

  // Pure comparison keeping expected order strictly separate from player attempt
  function evaluateAttempt(expectedOrder, attemptItems) {
    const expected = Array.isArray(expectedOrder) ? expectedOrder : [];
    const attempt = Array.isArray(attemptItems) ? attemptItems : [];
    const missing = expected.filter((item) => !attempt.includes(item));
    const extra = attempt.filter((item) => !expected.includes(item));
    return {
      exactMatch: expected.length > 0 && missing.length === 0 && extra.length === 0,
      missing,
      extra,
      matchedCount: expected.length - missing.length
    };
  }

  // Compares one incoming input against the exact required position in expectedOrder
  function checkStepPosition(expectedOrder, attemptItems, nextItem) {
    const expected = Array.isArray(expectedOrder) ? expectedOrder : [];
    const attempt = Array.isArray(attemptItems) ? attemptItems : [];
    const index = attempt.length;
    const requiredItem = index < expected.length ? expected[index] : null;
    return {
      index,
      expected: requiredItem,
      actual: nextItem,
      ok: requiredItem !== null && requiredItem === nextItem,
      completeAfter: requiredItem === nextItem && index + 1 === expected.length
    };
  }

  // Exact drawn composite sprite bounds for a customer (no loose invisible air box)
  function getCustomerSpriteBounds(custObj, showServeChip = false) {
    const cx = custObj.meta.centerX;
    const parts = [
      // Order bubble (bx=cx-80, by=66, w=160, h=74)
      { x: cx - 80, y: 66, w: 160, h: 74 },
      // Customer head + shoulders (cx±41, y=167..276)
      { x: cx - 41, y: 167, w: 82, h: 109 }
    ];
    if (showServeChip) {
      parts.push({ x: cx - 42, y: 54, w: 84, h: 17 });
    }
    return parts;
  }

  function hitTestCustomerSprite(custObj, px, py, showServeChip = false) {
    const parts = getCustomerSpriteBounds(custObj, showServeChip);
    for (const r of parts) {
      if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
        return true;
      }
    }
    return false;
  }

  window.CafeObjects = {
    INGREDIENT_META,
    INGREDIENT_ORDER,
    createInteractiveRegistry,
    resetObject,
    resetRegistry,
    getRect,
    hitTest,
    getCustomerSpriteBounds,
    hitTestCustomerSprite,
    snapshotObject,
    snapshotRegistry,
    getStatePalette,
    evaluateAttempt,
    checkStepPosition
  };
})();
