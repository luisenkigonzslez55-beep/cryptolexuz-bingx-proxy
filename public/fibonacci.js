/*
 CRYPTOLEXUZ — FIBONACCI.JS V18

 Compatible con:
 - Lightweight Charts 4.2.2
 - APP.JS V24
 - STYLES.CSS V25
 - INDEX.HTML V32

 Correcciones:
 - Primer punto visible al dibujar.
 - Dibujo táctil y arrastre de anclas.
 - Captura y liberación segura del puntero.
 - Persistencia por mercado, activo y temporalidad.
 - Migración de datos V8, V7 y V2.
 - Actualización al cambiar velas y temporalidades.
 - Desplazamiento vertical libre al desactivar dibujo.
 - Sin caja verde BitLobo.
 - Niveles configurables.
 - No duplica barras de herramientas.
*/

"use strict";

(() => {
  if (window.CryptolexuzFibonacci?.version === "18") {
    return;
  }

  const $ = id => document.getElementById(id);

  const STORE = "cryptolexuz_fibonacci_v9";

  const OLD_STORES = [
    "cryptolexuz_fibonacci_v8",
    "cryptolexuz_fibonacci_v7",
    "cryptolexuz_fibonacci_v2"
  ];

  const BASE_LEVELS = [
    0, 0.236, 0.382, 0.5,
    0.618, 0.65, 0.705,
    0.786, 0.88, 1,
    1.272, 1.618, 2,
    2.618, 3.618, 4.236
  ];

  const HIGHLIGHT = new Set([
    0.618, 0.786, 0.88, 1.618
  ]);

  const PURPLE = "#bb52ff";
  const ORANGE = "#ffb347";

  const MIN_LEVEL = -20;
  const MAX_LEVEL = 20;
  const MAX_LEVELS = 80;

  function defaults() {
    return {
      visible: true,
      showLabels: true,
      reverse: false,
      lineWidth: 1,
      color: PURPLE,
      showBox: false,
      levels: BASE_LEVELS.map(value => ({
        value,
        visible: true,
        color: HIGHLIGHT.has(value)
          ? ORANGE
          : PURPLE
      }))
    };
  }

  let settings = defaults();
  let drawings = {};

  let chart = null;
  let candle = null;
  let canvas = null;
  let panel = null;

  let getRows = () => [];
  let getSelection = null;

  let drawing = false;
  let first = null;
  let dragging = null;
  let pointerId = null;
  let dragKey = null;

  let raf = 0;
  let initialized = false;
  const AUTO_ACTIVE_KEY = "cryptolexuz_fib_auto_active_v1";
  let automatic = false;
  try { automatic = CLPanelPrefs.getItem(AUTO_ACTIVE_KEY) === "1"; } catch (_) {}
  let latestContext = null;
  const ANCHORS_KEY = "cryptolexuz_fib_adjusted_anchors_v1";
  const adjusted = new Map();
  try {
    for (const [key, pair] of Object.entries(JSON.parse(CLPanelPrefs.getItem(ANCHORS_KEY) || "{}")).slice(-120)) {
      if (validPair(pair)) adjusted.set(key, pair);
    }
  } catch (_) {}
  let anchorDrag = null;
  let resetControl = null;
  let chartArea = null;
  const anchorHandles = Object.create(null);
  let automaticButton = null;
  let automaticStatus = null;
  const AUTO_LEVELS_KEY = "cryptolexuz_fib_auto_levels_v1";
  const AUTO_DEFAULTS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 0.88, 1];
  const BOX_RATIOS = [0.618, 0.786];
  const QUICK_RATIOS = [0, ...BOX_RATIOS, 1];
  const SAVED_ZONE_KEY = "cryptolexuz_fib_saved_zone_v1";
  let savedZones = {};
  try {
    const values = JSON.parse(CLPanelPrefs.getItem(SAVED_ZONE_KEY) || "{}");
    for (const [key, zone] of Object.entries(values).slice(-120)) {
      if (zone && Array.isArray(zone.prices) && zone.prices.length === 2 &&
          zone.prices.every(Number.isFinite) && zone.prices[0] !== zone.prices[1] &&
          Number.isFinite(zone.time) && typeof zone.rising === "boolean") savedZones[key] = zone;
    }
  } catch (_) {}
  function zoneKey() {
    const s = selection();
    return [s.exchange, s.market, s.symbol].join("|");
  }
  function storeZone(zone) {
    const key = zoneKey();
    delete savedZones[key];
    if (zone) savedZones[key] = zone;
    try { CLPanelPrefs.setItem(SAVED_ZONE_KEY, JSON.stringify(Object.fromEntries(Object.entries(savedZones).slice(-120)))); } catch (_) {}
    redraw();
  }
  let levelMode = "custom";
  let showInterestZone = true;
  let labelSide = "right";
  let suppressed = new Set();
  let added = [];
  try {
    const prefs = JSON.parse(CLPanelPrefs.getItem(AUTO_LEVELS_KEY) || "{}");
    levelMode = prefs.levelMode === "quick" ? "quick" : "custom";
    showInterestZone = prefs.showInterestZone !== false;
    labelSide = prefs.labelSide === "left" ? "left" : "right";
    added = Array.isArray(prefs.added) ? [...new Set(prefs.added.filter(ratio =>
      Number.isFinite(ratio) && ratio > 0 && ratio < 1 && !AUTO_DEFAULTS.includes(ratio)
    ))].slice(0, 8) : [];
    suppressed = new Set(Array.isArray(prefs.suppressed) ? prefs.suppressed.filter(ratio =>
      AUTO_DEFAULTS.includes(ratio) || added.includes(ratio)
    ) : []);
  } catch (_) {}

  function autoRatios() {
    return [...AUTO_DEFAULTS, ...added].sort((a, b) => a - b);
  }

  function saveAutoLevels() {
    try { CLPanelPrefs.setItem(AUTO_LEVELS_KEY, JSON.stringify({ suppressed: [...suppressed], added, showInterestZone, labelSide, levelMode })); }
    catch (_) {}
    redraw();
  }

  function addAutoZoneControl(host) {
    const label = document.createElement("label");
    label.className = "cl-settings-check";
    label.style.cssText = "display:flex;align-items:center;gap:7px;margin:8px 0";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = showInterestZone;
    check.setAttribute("data-fib-interest-zone", "");
    check.addEventListener("change", () => {
      showInterestZone = check.checked;
      document.querySelectorAll("[data-fib-interest-zone]").forEach(input => {
        input.checked = showInterestZone;
      });
      saveAutoLevels();
    });
    label.append(check, document.createTextNode("Mostrar zona de interés"));
    host.appendChild(label);
  }

  function mountAutoLevelSettings(host) {
    if (!host) return;
    const body = document.createElement("div");
    body.className = "cl-fib-level-content";
    host.appendChild(body);
    function render() {
      body.replaceChildren();
      const modeLabel = document.createElement("label");
      modeLabel.className = "cl-settings-check";
      modeLabel.textContent = "Modo de niveles";
      const mode = document.createElement("select");
      mode.setAttribute("aria-label", "Modo de niveles de Fibonacci");
      for (const [value, name] of [["custom", "Personalizado"], ["quick", "Rápido · 4 niveles"]]) {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = name;
        mode.appendChild(option);
      }
      mode.value = levelMode;
      mode.addEventListener("change", () => {
        levelMode = mode.value === "quick" ? "quick" : "custom";
        saveAutoLevels();
        render();
        body.querySelector("[aria-label='Modo de niveles de Fibonacci']")?.focus({ preventScroll: true });
      });
      modeLabel.appendChild(mode);
      body.appendChild(modeLabel);
      const note = document.createElement("p");
      note.textContent = "Activa los niveles que quieres ver. La zona de interés se mantiene entre 0,618 y 0,786.";
      if (levelMode === "quick") note.textContent = "Solo se muestran 0, 0.618, 0.786 y 1. Tus niveles personalizados se conservan.";
      body.appendChild(note);
      addAutoZoneControl(body);
      const sideLabel = document.createElement("label");
      sideLabel.className = "cl-settings-check";
      sideLabel.textContent = "Lado de las etiquetas";
      const selector = document.createElement("select");
      selector.setAttribute("aria-label", "Lado de las etiquetas de Fibonacci");
      for (const [value, name] of [["right", "Derecha"], ["left", "Izquierda"]]) {
        const opt = document.createElement("option"); opt.value = value; opt.textContent = name; selector.appendChild(opt);
      }
      selector.value = labelSide;
      selector.addEventListener("change", () => {
        labelSide = selector.value === "left" ? "left" : "right";
        saveAutoLevels();
      });
      sideLabel.appendChild(selector);
      body.appendChild(sideLabel);
      if (levelMode === "quick") return;
      const list = document.createElement("div");
      list.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px";
      for (const ratio of autoRatios()) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;gap:6px;align-items:center";
        const label = document.createElement("label");
        label.className = "cl-settings-check";
        const check = document.createElement("input");
        check.type = "checkbox";
        check.checked = !suppressed.has(ratio);
        check.addEventListener("change", () => {
          if (check.checked) suppressed.delete(ratio);
          else suppressed.add(ratio);
          saveAutoLevels();
        });
        label.append(check, document.createTextNode(formatLevel(ratio)));
        row.appendChild(label);
        if (added.includes(ratio)) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "×";
          remove.setAttribute("aria-label", "Quitar nivel " + formatLevel(ratio));
          remove.addEventListener("click", () => {
            added = added.filter(value => value !== ratio);
            suppressed.delete(ratio); saveAutoLevels(); render();
          });
          row.appendChild(remove);
        }
        list.appendChild(row);
      }
      body.appendChild(list);
      const field = document.createElement("input");
      field.type = "text";
      field.inputMode = "decimal";
      field.placeholder = "Ejemplo: 0,705";
      field.setAttribute("aria-label", "Nuevo nivel de Fibonacci");
      field.style.cssText = "width:100%;max-width:160px;margin:8px 6px 8px 0";
      const add = document.createElement("button");
      add.type = "button";
      add.textContent = "Agregar nivel";
      add.className = "cl-settings-row";
      const message = document.createElement("p");
      message.setAttribute("role", "status");
      add.addEventListener("click", () => {
        const value = field.value.trim().replace(",", ".");
        const ratio = /^0?\.\d{1,4}$/.test(value) ? Number(value) : NaN;
        if (!(ratio > 0 && ratio < 1)) { message.textContent = "Escribe un nivel entre cero y uno, con hasta cuatro decimales."; return; }
        if (autoRatios().includes(ratio)) { message.textContent = "Ese nivel ya está en la lista."; return; }
        if (added.length >= 8) { message.textContent = "Puedes guardar hasta ocho niveles adicionales."; return; }
        added.push(ratio); saveAutoLevels(); render();
      });
      const reset = document.createElement("button");
      reset.type = "button";
      reset.textContent = "Restaurar los ocho niveles";
      reset.className = "cl-settings-row";
      reset.addEventListener("click", () => { suppressed.clear(); added = []; saveAutoLevels(); render(); });
      body.append(field, add, reset, message);
    }
    render();
  }
  let subscribedChart = null;
  let resizeObserver = null;

  function clone(value) {
    if (value === undefined) return null;

    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      return null;
    }
  }

  function finite(value) {
    if (
      value === null ||
      value === undefined ||
      value === ""
    ) {
      return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
      ? number
      : null;
  }

  function validColor(
    value,
    fallback = PURPLE
  ) {
    return /^#[0-9a-f]{6}$/i.test(
      String(value)
    )
      ? value
      : fallback;
  }

  function normalizeLevel(item) {
    const value = finite(item?.value);

    if (
      value === null ||
      value < MIN_LEVEL ||
      value > MAX_LEVEL
    ) {
      return null;
    }

    return {
      value,
      visible: item.visible !== false,
      color: validColor(
        item.color,
        HIGHLIGHT.has(value)
          ? ORANGE
          : PURPLE
      )
    };
  }

  function normalizeSettings(source) {
    const base = defaults();

    if (
      !source ||
      typeof source !== "object"
    ) {
      return base;
    }

    const result = {
      ...base,
      visible: source.visible !== false,
      showLabels: source.showLabels !== false,
      reverse: Boolean(source.reverse),
      showBox: false,
      color: validColor(source.color),
      lineWidth: Math.max(
        1,
        Math.min(
          5,
          finite(source.lineWidth) ?? 1
        )
      )
    };

    if (Array.isArray(source.levels)) {
      const seen = new Set();

      result.levels = source.levels
        .map(normalizeLevel)
        .filter(level => {
          if (!level) return false;

          if (seen.has(level.value)) {
            return false;
          }

          seen.add(level.value);
          return true;
        })
        .slice(0, MAX_LEVELS)
        .sort((a, b) => a.value - b.value);
    }

    return result;
  }

  function readJSON(key) {
    try {
      return JSON.parse(
        CLPanelPrefs.getItem(key) || "null"
      );
    } catch {
      return null;
    }
  }

  function load() {
    let source = readJSON(STORE);

    if (!source) {
      for (const key of OLD_STORES) {
        source = readJSON(key);

        if (source) break;
      }
    }

    settings = normalizeSettings(source);

    let saved = readJSON(
      STORE + "_drawings"
    );

    if (!saved) {
      for (const key of OLD_STORES) {
        saved = readJSON(
          key + "_drawings"
        );

        if (saved) break;
      }
    }

    if (
      saved &&
      typeof saved === "object" &&
      !Array.isArray(saved)
    ) {
      drawings = saved;
    }

    persist();
  }

  function persist() {
    try {
      CLPanelPrefs.setItem(
        STORE,
        JSON.stringify(settings)
      );

      CLPanelPrefs.setItem(
        STORE + "_drawings",
        JSON.stringify(drawings)
      );
    } catch (error) {
      console.warn(
        "Fibonacci: no se pudo guardar",
        error
      );
    }
  }

  function selection() {
    let selected = null;

    if (
      typeof getSelection === "function"
    ) {
      try {
        selected = getSelection();
      } catch (_) {}
    }

    selected =
      selected &&
      typeof selected === "object"
        ? selected
        : {};

    const symbol = String(
      selected.symbol ||
      $("symbol")?.value ||
      "BTC-USDT"
    );

    const commodity = /^NCCO/i.test(
      symbol
    );

    return {
      exchange: commodity
        ? "bingx"
        : String(
            selected.exchange ||
            $("exchange")?.value ||
            "bingx"
          ),

      market: commodity
        ? "perpetual"
        : String(
            selected.market ||
            $("market")?.value ||
            "perpetual"
          ),

      symbol,

      tf: String(
        selected.tf ||
        selected.interval ||
        $("interval")?.value ||
        "15m"
      )
    };
  }

  function currentKey() {
    const s = selection();

    return [
      s.exchange,
      s.market,
      s.symbol,
      s.tf
    ].join("|");
  }

  function rows() {
    try {
      const data = getRows();

      return Array.isArray(data)
        ? data
        : [];
    } catch {
      return [];
    }
  }

  function timeNumber(value) {
    if (typeof value === "number") {
      if (!Number.isFinite(value)) {
        return null;
      }

      return value > 1e11
        ? Math.floor(value / 1000)
        : value;
    }

    if (typeof value === "string") {
      const numeric = Number(value);

      if (Number.isFinite(numeric)) {
        return timeNumber(numeric);
      }

      const parsed = Date.parse(value);

      return Number.isFinite(parsed)
        ? Math.floor(parsed / 1000)
        : null;
    }

    if (
      value &&
      typeof value === "object" &&
      Number.isInteger(value.year) &&
      Number.isInteger(value.month) &&
      Number.isInteger(value.day)
    ) {
      return Math.floor(
        Date.UTC(
          value.year,
          value.month - 1,
          value.day
        ) / 1000
      );
    }

    return null;
  }

  function sameTime(a, b) {
    const x = timeNumber(a);
    const y = timeNumber(b);

    return (
      x !== null &&
      y !== null &&
      x === y
    );
  }

  function timeIndex(time) {
    return rows().findIndex(
      item => sameTime(
        item.time,
        time
      )
    );
  }

  function nearestIndex(logical) {
    const data = rows();

    if (
      !data.length ||
      !Number.isFinite(logical)
    ) {
      return -1;
    }

    return Math.max(
      0,
      Math.min(
        data.length - 1,
        Math.round(logical)
      )
    );
  }

  function anchorFromPoint(point) {
    if (!point) return null;

    const data = rows();
    const index = nearestIndex(
      point.logical
    );

    if (
      index < 0 ||
      !data[index] ||
      !Number.isFinite(point.price) ||
      point.price <= 0
    ) {
      return null;
    }

    return {
      time: data[index].time,
      price: point.price
    };
  }

  function migrateAnchor(anchor) {
    if (
      !anchor ||
      typeof anchor !== "object"
    ) {
      return null;
    }

    const price = finite(anchor.price);

    if (
      price === null ||
      price <= 0
    ) {
      return null;
    }

    if (
      anchor.time !== undefined &&
      anchor.time !== null
    ) {
      return {
        time: anchor.time,
        price
      };
    }

    const logical = finite(
      anchor.logical
    );

    if (logical !== null) {
      const index = nearestIndex(
        logical
      );

      const data = rows();

      if (
        index >= 0 &&
        data[index]
      ) {
        return {
          time: data[index].time,
          price
        };
      }
    }

    return null;
  }

  function active() {
    const key = currentKey();
    const saved = drawings[key];

    if (!saved) return null;

    const a = migrateAnchor(saved.a);
    const b = migrateAnchor(saved.b);

    if (!a || !b) return null;

    if (
      saved.a?.time === undefined ||
      saved.b?.time === undefined
    ) {
      drawings[key] = { a, b };
      persist();
    }

    return { a, b };
  }

  function saveDrawing(value) {
    if (
      !value?.a ||
      !value?.b
    ) {
      return;
    }

    drawings[currentKey()] = {
      a: clone(value.a),
      b: clone(value.b)
    };

    persist();
    redraw();
  }

  function priceAt(start, end, ratio) {
    return start +
      (end - start) * ratio;
  }

  function automaticLevels(start, end) {
    const ratios = levelMode === "quick" ? QUICK_RATIOS : autoRatios().filter(value => !suppressed.has(value));
    return ratios.map(value => ({
      value, price: priceAt(end, start, value),
      color: value === 0.618 ? "#f4e665" : [0.786, 0.88].includes(value) ? "#52e385" : "#bac3d5"
    }));
  }

  function closesAt(time, interval) {
    const m = /^(\d+)([mhdwM])$/.exec(interval);
    if (!m) return Infinity;
    const n = Number(m[1]);
    if (m[2] === "M") {
      const d = new Date(time * 1000);
      d.setUTCDate(1);
      d.setUTCMonth(d.getUTCMonth() + n);
      return d.getTime() / 1000;
    }
    return time + n * { m: 60, h: 3600, d: 86400, w: 604800 }[m[2]];
  }

  function findImpulse(raw, interval, now = Date.now() / 1000) {
    const bars = [];
    for (const row of raw.slice(-123)) {
      const time = timeNumber(row.time);
      const high = Number(row.high), low = Number(row.low);
      if (time === null || !Number.isFinite(high) || !Number.isFinite(low) || high < low) return null;
      if (bars.length && time <= bars.at(-1).time) return null;
      if (closesAt(time, interval) <= now) bars.push({ time, high, low });
    }
    const n = bars.length;
    if (n < 18) return null;
    const pivots = [];
    for (let i = 3; i < n - 3; i++) {
      const b = bars[i];
      const around = bars.slice(i - 3, i + 4).filter((_, j) => j !== 3);
      if (around.every(p => p.high < b.high)) pivots.push({ i, time: b.time, price: b.high, high: true });
      if (around.every(p => p.low > b.low)) pivots.push({ i, time: b.time, price: b.low, high: false });
    }
    const sample = bars.slice(-50);
    const minimum = 4 * sample.reduce((sum, b) => sum + b.high - b.low, 0) / sample.length;
    let best = null;
    for (const b of pivots) {
      if (n - 1 - b.i > 60) continue;
      const later = bars.slice(b.i + 1);
      if (later.some(p => b.high ? p.high > b.price : p.low < b.price)) continue;
      for (const a of pivots) {
        if (b.i - a.i < 5 || a.high === b.high) continue;
        const move = b.high ? b.price - a.price : a.price - b.price;
        if (!(move > minimum)) continue;
        const within = bars.slice(a.i, b.i + 1);
        if (within.some(p => b.high ? p.low < a.price || p.high > b.price : p.high > a.price || p.low < b.price)) continue;
        if (later.some(p => b.high ? p.low < a.price : p.high > a.price)) continue;
        const score = move * Math.exp(-(n - 1 - b.i) / 55);
        if (!best || score > best.score) best = { a, b, rising: b.high, score };
      }
    }
    return best;
  }

  function validPair(pair) {
    return pair && [pair.a, pair.b].every(p => p && Number.isFinite(p.time) && Number.isFinite(p.price)) &&
      pair.a.time < pair.b.time && pair.a.price !== pair.b.price;
  }

  function copyPair(a, b) {
    return { a: { time: a.time, price: a.price }, b: { time: b.time, price: b.price } };
  }

  function adjustedKey(key = currentKey()) {
    return levelMode === "quick" ? key + "|fib2" : key;
  }

  function saveAdjusted(key, pair) {
    key = adjustedKey(key);
    adjusted.delete(key);
    if (validPair(pair)) adjusted.set(key, pair);
    try {
      CLPanelPrefs.setItem(ANCHORS_KEY, JSON.stringify(Object.fromEntries([...adjusted].slice(-120))));
    } catch (_) {}
  }

  function updateAdjustedPoint(pair, side, time, price) {
    const next = { ...pair, [side]: { time, price } };
    return validPair(next) ? next : null;
  }

  const MAX_AHEAD = 120;
  let projectionView = null;
  let projectionKey = null;

  function virtualTime(index, data, interval) {
    if (!data.length || index < 0) return null;
    if (index < data.length) return timeNumber(data[index]?.time);
    const last = timeNumber(data.at(-1)?.time);
    const count = index - data.length + 1;
    const match = /^(\d+)([mhdwM])$/.exec(interval);
    if (last === null || !match || count > MAX_AHEAD) return null;
    const n = Number(match[1]);
    if (match[2] === "M") {
      const d = new Date(last * 1000);
      d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n * count);
      return d.getTime() / 1000;
    }
    return last + n * count * { m:60, h:3600, d:86400, w:604800 }[match[2]];
  }

  function logicalForTime(time, data = rows(), interval = selection().tf) {
    const at = timeIndex(time);
    if (at >= 0) return at;
    const last = timeNumber(data.at(-1)?.time);
    const firstFuture = virtualTime(data.length, data, interval);
    if (last === null || firstFuture === null || time <= last) return -1;
    let ahead;
    if (/M$/.test(interval)) {
      const parts = [time, last].map(t => new Date(t * 1000));
      const months = (parts[0].getUTCFullYear() - parts[1].getUTCFullYear()) * 12 + parts[0].getUTCMonth() - parts[1].getUTCMonth();
      ahead = months / Number(interval.slice(0, -1));
    } else ahead = (time - last) / (firstFuture - last);
    return ahead > 0 && Number.isFinite(ahead) ? data.length - 1 + ahead : -1;
  }

  function reserveProjectionSpace() {
    if (!automatic || !chartArea || !chart || !rows().length || projectionKey === currentKey()) return;
    const scale = chart.timeScale(), range = scale.getVisibleLogicalRange?.();
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to) || !scale.setVisibleLogicalRange) return;
    const last = rows().length - 1;
    if (range.to < last - 1) { projectionKey = currentKey(); return; }
    const spacing = Math.abs(scale.logicalToCoordinate(last) - scale.logicalToCoordinate(last - 1));
    if (!Number.isFinite(spacing) || spacing < 1) return;
    const width = chartArea.getBoundingClientRect().width - (Number(chart.priceScale?.("right")?.width?.()) || 0);
    if (width < 180) return;
    const margin = Math.max(95, Math.min(167, width * 0.48));
    const delta = Math.max(0, Math.ceil(margin / spacing) - (range.to - last));
    projectionKey = currentKey();
    if (delta > 0) {
      projectionView = { key: projectionKey, delta, from: range.from + delta, to: range.to + delta };
      scale.setVisibleLogicalRange({ from: range.from + delta, to: range.to + delta });
    }
  }

  function releaseProjectionSpace() {
    const view = projectionView;
    projectionView = null;
    projectionKey = null;
    if (!view || view.key !== currentKey() || !chart) return;
    const scale = chart.timeScale(), range = scale.getVisibleLogicalRange?.();
    if (range && Math.abs(range.from - view.from) < 0.6 && Math.abs(range.to - view.to) < 0.6) {
      scale.setVisibleLogicalRange?.({ from: range.from - view.delta, to: range.to - view.delta });
    }
  }

  function anchorCoordinates(event) {
    if (!chartArea || !chart || !candle) return null;
    const rect = chartArea.getBoundingClientRect();
    const scaleWidth = Number(chart.priceScale?.("right")?.width?.()) || 0;
    const x = Math.max(0, Math.min(rect.width - scaleWidth - 1, event.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height - 1, event.clientY - rect.top));
    const logical = chart.timeScale().coordinateToLogical(x);
    const data = rows();
    if (!Number.isFinite(logical) || !data.length) return null;
    const i = Math.max(0, Math.min(data.length - 1 + MAX_AHEAD, Math.round(logical)));
    const time = virtualTime(i, data, selection().tf), price = candle.coordinateToPrice(y);
    return Number.isFinite(time) && Number.isFinite(price) ? { time, price, logical } : null;
  }

  function horizontalBounds(result, maxRight, minLeft = 3, minSpan = 32) {
    const a = coordinateForTime(result.a.time), b = coordinateForTime(result.b.time);
    const span = Math.min(minSpan, maxRight - minLeft);
    const left = Math.min(maxRight - span, Math.max(minLeft, a ?? minLeft));
    return { left, right: Math.min(maxRight, Math.max(left + span, b ?? maxRight)) };
  }

  function mountAnchorHandles(area) {
    chartArea = area;
    for (const [corner, side, name] of [
      ["bottom-left", "a", "inferior izquierda"], ["top-right", "b", "superior derecha"],
      ["top-left", "a", "superior izquierda"], ["bottom-right", "b", "inferior derecha"]
    ]) {
      const upper = corner.startsWith("top");
      const handle = document.createElement("button");
      handle.type = "button";
      handle.className = "cl-fib-anchor-handle";
      handle.hidden = true;
      handle.setAttribute("aria-label", "Ajustar esquina " + name);
      handle.title = "Arrastra este extremo";
      handle.textContent = "+";
      area.appendChild(handle);
      anchorHandles[corner] = handle;
      handle.addEventListener("pointerdown", event => {
        if (!automatic || anchorDrag || (event.button !== undefined && event.button !== 0)) return;
        const result = autoResult();
        if (!result) return;
        event.stopPropagation();
        event.preventDefault();
        const timeSide = side;
        const priceSide = upper === result.rising ? "b" : "a";
        const initial = copyPair(result.a, result.b);
        const start = anchorCoordinates(event);
        anchorDrag = { corner, timeSide, priceSide, id: event.pointerId, key: currentKey(),
          initial, pair: initial, start, x: event.clientX, y: event.clientY, changed: false };
        handle.setPointerCapture?.(event.pointerId);
      });
      handle.addEventListener("pointermove", event => {
        if (anchorDrag?.id !== event.pointerId || anchorDrag.corner !== corner || anchorDrag.key !== currentKey()) return;
        event.stopPropagation();
        event.preventDefault();
        const point = anchorCoordinates(event);
        if (!point) return;
        const d = anchorDrag, data = rows();
        const candidate = copyPair(d.initial.a, d.initial.b);
        const horizontal = Math.abs(event.clientX - d.x) >= 3, vertical = Math.abs(event.clientY - d.y) >= 3;
        if (horizontal) {
          const interval = selection().tf;
          const baseIndex = logicalForTime(d.initial[d.timeSide].time, data, interval);
          const max = data.length - 1 + (d.timeSide === "b" ? MAX_AHEAD : 0);
          const target = baseIndex >= 0 && d.start ? baseIndex + point.logical - d.start.logical : point.logical;
          const idx = Math.max(0, Math.min(max, Math.round(target)));
          candidate[d.timeSide].time = virtualTime(idx, data, interval);
        }
        if (vertical) candidate[d.priceSide].price = d.start
          ? d.initial[d.priceSide].price + point.price - d.start.price : point.price;
        if (!validPair(candidate)) return;
        d.pair = candidate;
        d.changed = ["a", "b"].some(k => candidate[k].time !== d.initial[k].time || candidate[k].price !== d.initial[k].price);
        redraw();
      });
      const finish = (event, keep) => {
        if (anchorDrag?.id !== event.pointerId || anchorDrag.corner !== corner) return;
        event.stopPropagation();
        if (keep && anchorDrag.changed && anchorDrag.key === currentKey()) saveAdjusted(anchorDrag.key, anchorDrag.pair);
        anchorDrag = null;
        if (handle.hasPointerCapture?.(event.pointerId)) handle.releasePointerCapture(event.pointerId);
        redraw();
      };
      handle.addEventListener("pointerup", event => finish(event, true));
      handle.addEventListener("pointercancel", event => finish(event, false));
      handle.addEventListener("lostpointercapture", event => finish(event, false));
      handle.addEventListener("click", event => event.stopPropagation());
      handle.addEventListener("keydown", event => {
        if (!automatic || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
        const result = autoResult();
        if (!result) return;
        event.preventDefault();
        event.stopPropagation();
        const axis = /Left|Right/.test(event.key) ? side : (upper === result.rising ? "b" : "a");
        const { time, price } = result[axis];
        let nextTime = time, nextPrice = price;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          const data = rows(), interval = selection().tf;
          const i = logicalForTime(time, data, interval);
          const next = Math.round(i) + (event.key === "ArrowLeft" ? -1 : 1);
          if (i < 0 || next < 0 || (axis === "a" && next >= data.length)) return;
          nextTime = virtualTime(next, data, interval);
          if (nextTime === null) return;
        } else {
          const y = candle.priceToCoordinate(price);
          if (!Number.isFinite(y)) return;
          nextPrice = candle.coordinateToPrice(y + (event.key === "ArrowUp" ? -5 : 5));
        }
        const pair = updateAdjustedPoint(copyPair(result.a, result.b), axis, nextTime, nextPrice);
        if (pair) { saveAdjusted(currentKey(), pair); redraw(); }
      });
    }
  }

  function renderAnchorHandles(result, width, height, plot) {
    if (resetControl) resetControl.hidden = !automatic || !adjusted.has(adjustedKey());
    const right = width - (Number(chart.priceScale?.("right")?.width?.()) || 0);
    for (const [corner, node] of Object.entries(anchorHandles)) {
      node.hidden = !automatic || !result || !plot || right < 60 || height < 64;
      if (node.hidden) continue;
      const upper = corner.startsWith("top");
      const point = result[upper === result.rising ? "b" : "a"];
      const onLeft = corner.endsWith("left");
      const x = (onLeft ? plot.left : plot.right) + (onLeft ? -7 : 7);
      const y = candle.priceToCoordinate(point.price);
      const visualY = (Number.isFinite(y) ? y : height / 2) + (upper ? -8 : 8);
      node.style.left = Math.min(right - 16, Math.max(16, x)) + "px";
      node.style.top = Math.min(height - 24, Math.max(16, visualY)) + "px";
    }
  }

  function autoResult() {
    if (!automatic || latestContext !== currentKey()) return null;
    const key = currentKey();
    const manual = anchorDrag?.key === key ? anchorDrag.pair : adjusted.get(adjustedKey(key));
    const result = manual || findImpulse(rows(), selection().tf);
    return result && { ...result, manual: Boolean(manual), rising: result.b.price > result.a.price, levels: automaticLevels(result.a.price, result.b.price), box: BOX_RATIOS.map(ratio => priceAt(result.b.price, result.a.price, ratio)) };
  }

  const BOX_PRICE_FORMAT = new Map();
  function compactBoxPrice(value, other) {
    const size = Math.abs(value);
    const digits = size > 0 && size < 1 ? Math.min(8, Math.max(2, 2 - Math.floor(Math.log10(size)))) : 2;
    const separation = Math.abs(value - other);
    const distinct = separation > 0 && separation < 0.01 ? Math.min(8, Math.max(2, 1 - Math.floor(Math.log10(separation)))) : 2;
    const precision = Math.max(digits, distinct);
    if (!BOX_PRICE_FORMAT.has(precision)) {
      BOX_PRICE_FORMAT.set(precision, new Intl.NumberFormat("es-MX", { maximumFractionDigits: precision }));
    }
    return BOX_PRICE_FORMAT.get(precision).format(value);
  }

  function drawInnerBoxLabels(ctx, entries, box, chartHeight, rising, onLeft) {
    const yTop = Math.max(0, box.top), yBottom = Math.min(chartHeight, box.bottom);
    const maxWidth = box.right - box.left - 6, room = yBottom - yTop - 2;
    if (!(maxWidth > 6 && room >= 9)) return;
    const labels = entries.filter(entry => entry.y >= 0 && entry.y <= chartHeight).sort((a,b) => a.y-b.y);
    if (!labels.length) return;

    for (const size of [11, 10, 9, 8]) {
      ctx.font = "bold " + size + "px system-ui";
      const badgeHeight = size + 1;
      const widths = labels.map(label => Math.ceil(ctx.measureText(label.text).width) + 8);
      if (widths.some(w => w > maxWidth) || badgeHeight > room) continue;
      const stacked = labels.length === 1 || room >= labels.length * badgeHeight + 1;
      const sideBySide = labels.length === 2 && !stacked && widths[0] + widths[1] + 3 <= maxWidth;
      if (!stacked && !sideBySide) continue;
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      labels.forEach(({ text, y }, i) => {
        const atTop = Math.abs(y - box.top) < Math.abs(y - box.bottom);
        const w = widths[i];
        const x = onLeft
          ? box.left + 3 + (sideBySide && i === 1 ? widths[0] + 3 : 0)
          : box.right - 3 - w - (sideBySide && i === 0 ? widths[1] + 3 : 0);
        const top = sideBySide ? yTop + (yBottom - yTop - badgeHeight) / 2
          : atTop ? yTop + 1 : yBottom - badgeHeight - 1;
        ctx.strokeStyle = rising ? "#99e9bc" : "#ffabc1";
        const leadX = x + 3, leadY = atTop ? top : top + badgeHeight;
        ctx.beginPath(); ctx.moveTo(leadX, y); ctx.lineTo(leadX + 3, leadY); ctx.stroke();
        ctx.fillStyle = rising ? "#23704a" : "#9b2246";
        ctx.fillRect(x, top, w, badgeHeight);
        ctx.strokeRect(x + 0.5, top + 0.5, w - 1, badgeHeight - 1);
        ctx.fillStyle = "#fff";
        ctx.fillText(text, x + 4, top + badgeHeight / 2);
      });
      return;
    }
  }

  function paintSavedZone(ctx, zone, width, height) {
    const data = rows();
    if (!zone || !data.length || latestContext !== currentKey()) return;
    const scale = chart.timeScale();
    const edge = width - (Number(chart.priceScale?.("right")?.width?.()) || 0) - 7;
    const last = data.length - 1;
    const i = Math.max(0, data.findLastIndex(row => timeNumber(row.time) <= zone.time));
    const origin = scale.logicalToCoordinate(i);
    const projected = scale.logicalToCoordinate(last + 4);
    const coords = zone.prices.map(price => candle.priceToCoordinate(price));
    if (![origin, projected, ...coords].every(Number.isFinite)) return;
    const right = Math.min(edge, projected);
    const left = Math.max(3, origin);
    if (right <= left || Math.min(...coords) > height || Math.max(...coords) < 0) return;
    const box = {left, right, top:Math.min(...coords), bottom:Math.max(...coords)};
    ctx.save();
    ctx.fillStyle = zone.rising ? "rgba(28, 196, 82, .34)" : "rgba(232, 39, 87, .38)";
    ctx.fillRect(box.left,box.top,box.right-box.left,box.bottom-box.top);
    drawInnerBoxLabels(ctx, zone.prices.map((price,i)=>({y:coords[i],text:compactBoxPrice(price,zone.prices[1-i])})), box, height, zone.rising, labelSide==="left");
    ctx.restore();
  }

  function paintAutomatic(ctx, result, width, height) {
    const scaleWidth = Number(chart.priceScale?.("right")?.width?.()) || 0;
    const edge = width - scaleWidth - 7;
    if (edge < 100) return null;
    const isBoxLevel = value => showInterestZone && BOX_RATIOS.includes(value);
    const textOf = l => formatLevel(l.value);
    ctx.save();
    ctx.font = "bold 11px system-ui";
    const labelWidth = Math.max(0, ...result.levels.map(level => ctx.measureText(textOf(level)).width + 8));
    const onLeft = labelSide === "left";
    const bound = onLeft ? edge : edge - labelWidth - 9;
    const start = onLeft ? labelWidth + 9 : 3;
    if (bound - start < 45) { ctx.restore(); return null; }
    const { left, right: anchorRight } = horizontalBounds(result, bound, start, onLeft && showInterestZone ? 64 : 32);
    // Project the drawing four bar slots beyond the last candle, independently of the editable anchors.
    const last = rows().length - 1;
    const projected = last >= 0 ? chart.timeScale().logicalToCoordinate(last + 4) : null;
    const right = Number.isFinite(projected) ? Math.max(anchorRight, Math.min(edge, projected)) : anchorRight;
    const axisX = onLeft ? left : Math.min(bound, right), labelX = axisX + (onLeft ? -5 : 5);
    const boxY = result.box.map(price => candle.priceToCoordinate(price));
    let box = null, badges = [];
    if (showInterestZone && boxY.every(Number.isFinite)) {
      badges = result.box.map((price, i) => ({ y: boxY[i], text: compactBoxPrice(price, result.box[1 - i]) }));
      const span = right - left;
      const anchorX = coordinateForTime(result.b.time);
      const ideal = Math.min(left + span * 0.78, Math.max(left + span * 0.55, anchorX ?? left + span * 0.55));
      const widths = badges.map(b => ctx.measureText(b.text).width);
      let needed = Math.max(...widths) + 14;
      if (Math.abs(boxY[1] - boxY[0]) < 23 && span >= widths[0] + widths[1] + 25) {
        needed = widths[0] + widths[1] + 25;
      }
      const zoneX = Math.max(left, Math.min(ideal, right - needed));
      box = { left: zoneX, right, top: Math.min(...boxY), bottom: Math.max(...boxY) };
      ctx.fillStyle = result.rising ? "rgba(28, 196, 82, .34)" : "rgba(232, 39, 87, .38)";
      ctx.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
    }

    ctx.textAlign = onLeft ? "right" : "left"; ctx.textBaseline = "middle"; ctx.lineWidth = 1;
    const visible = result.levels.map(l => ({ l, pos: candle.priceToCoordinate(l.price) }))
      .filter(item => Number.isFinite(item.pos) && item.pos >= 0 && item.pos <= height)
      .sort((a, b) => a.pos - b.pos);
    const step = Math.min(13, (height - 16) / Math.max(1, visible.length - 1));
    let previous = 8 - step, index = 0;
    visible.forEach(({ l, pos }) => {
      ctx.strokeStyle = l.color; ctx.fillStyle = l.color;
      ctx.lineWidth = isBoxLevel(l.value) ? 1.35 : 1;
      ctx.beginPath(); ctx.moveTo(left, pos); ctx.lineTo(right, pos); ctx.stroke();
      ctx.lineWidth = 1;
      const nextY = Math.min(height - 8 - step * (visible.length - 1 - index), Math.max(pos, previous + step, 8));
      if (Math.abs(nextY - pos) > 2) {
        ctx.beginPath(); ctx.moveTo(axisX, pos); ctx.lineTo(axisX + (onLeft ? -4 : 4), nextY); ctx.stroke();
      }
      if (!onLeft && right > labelX) {
        ctx.fillStyle = "rgba(12, 10, 20, .84)";
        ctx.fillRect(labelX - 1, nextY - 6, ctx.measureText(textOf(l)).width + 3, 12);
        ctx.fillStyle = l.color;
      }
      ctx.fillText(textOf(l), labelX, nextY);
      previous = nextY;
      index++;
    });
    if (box) drawInnerBoxLabels(ctx, badges, box, height, result.rising, onLeft);
    ctx.restore();
    return { left, right: anchorRight };
  }

  function calculate() {
    const saved = active();

    if (!saved) return null;

    const start = settings.reverse
      ? saved.b.price
      : saved.a.price;

    const end = settings.reverse
      ? saved.a.price
      : saved.b.price;

    return {
      anchors: saved,

      levels: settings.levels
        .filter(level => level.visible)
        .map(level => ({
          ...level,
          price: priceAt(
            start,
            end,
            level.value
          )
        })),

      box: null
    };
  }

  function coordinateForTime(time) {
    if (!chart) return null;

    const scale = chart.timeScale();

    try {
      const x = scale.timeToCoordinate(
        time
      );

      if (Number.isFinite(x)) {
        return x;
      }
    } catch (_) {}

    const index = logicalForTime(time);

    if (index < 0) return null;

    try {
      const x = scale.logicalToCoordinate(
        index
      );

      return Number.isFinite(x)
        ? x
        : null;
    } catch {
      return null;
    }
  }

  function coordinateForAnchor(anchor) {
    if (
      !anchor ||
      !chart ||
      !candle
    ) {
      return null;
    }

    const x = coordinateForTime(
      anchor.time
    );

    let y = null;

    try {
      y = candle.priceToCoordinate(
        anchor.price
      );
    } catch (_) {}

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    ) {
      return null;
    }

    return { x, y };
  }

  function redraw() {
    if (raf) return;

    raf = requestAnimationFrame(() => {
      raf = 0;
      paint();
    });
  }

  function formatLevel(value) {
    return Number(value)
      .toFixed(4)
      .replace(/0+$/, "")
      .replace(/\.$/, "");
  }

  function formatPrice(value) {
    const number = Number(value);

    if (!Number.isFinite(number)) {
      return "—";
    }

    return number.toLocaleString(
      "en-US",
      {
        maximumFractionDigits:
          Math.abs(number) < 1
            ? 8
            : 6
      }
    );
  }

  function drawHandle(ctx, point, color) {
    if (!point) return;

    ctx.beginPath();

    ctx.arc(
      point.x,
      point.y,
      7,
      0,
      Math.PI * 2
    );

    ctx.fillStyle = "#171327";
    ctx.fill();

    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function paint() {
    if (!canvas) return;

    const rect =
      canvas.getBoundingClientRect();

    const width = rect.width;
    const height = rect.height;

    if (
      width <= 0 ||
      height <= 0
    ) {
      return;
    }

    const ratio = Math.min(
      window.devicePixelRatio || 1,
      2
    );

    const pixelWidth = Math.round(
      width * ratio
    );

    const pixelHeight = Math.round(
      height * ratio
    );

    if (
      canvas.width !== pixelWidth ||
      canvas.height !== pixelHeight
    ) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }

    const ctx = canvas.getContext("2d");

    if (!ctx) return;

    ctx.setTransform(
      ratio, 0, 0, ratio, 0, 0
    );

    ctx.clearRect(
      0, 0, width, height
    );

    if (
      !chart ||
      !candle
    ) {
      return;
    }

    ctx.save();

    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.clip();

    const result = autoResult();
    const zone = savedZones[zoneKey()];
    if (zone && !(showInterestZone && result && zone.prices.every((p,i)=>p===result.box[i]))) paintSavedZone(ctx, zone, width, height);
    const plot = result ? paintAutomatic(ctx, result, width, height) : null;
    renderAnchorHandles(result, width, height, plot);
    const message = !automatic ? "Pulsa para mostrar el retroceso automático."
      : result?.manual ? (result.rising ? "Fibonacci alcista ajustado." : "Fibonacci bajista ajustado.")
      : result ? (result.rising ? "Zona de interés alcista. Arrastra una cruz si quieres ajustarla." : "Zona de interés bajista. Arrastra una cruz si quieres ajustarla.")
      : "Esperando un impulso confirmado en las velas cerradas.";
    if (automaticStatus && automaticStatus.textContent !== message) automaticStatus.textContent = message;
    ctx.restore();
  }

  function pointerPoint(event) {
    if (
      !canvas ||
      !chart ||
      !candle
    ) {
      return null;
    }

    const rect =
      canvas.getBoundingClientRect();

    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    let logical = null;
    let price = null;

    try {
      logical = chart.timeScale()
        .coordinateToLogical(x);

      price = candle.coordinateToPrice(y);
    } catch {
      return null;
    }

    if (
      !Number.isFinite(logical) ||
      !Number.isFinite(price) ||
      price <= 0
    ) {
      return null;
    }

    return {
      x,
      y,
      logical,
      price
    };
  }

  function status(message) {
    const element = $("fibStatus");

    if (element) {
      element.textContent = message;
    }
  }

  function capturePointer(event) {
    pointerId = event.pointerId;

    try {
      canvas?.setPointerCapture(
        pointerId
      );
    } catch (_) {}
  }

  function releasePointer() {
    if (
      canvas &&
      pointerId !== null
    ) {
      try {
        if (
          canvas.hasPointerCapture(
            pointerId
          )
        ) {
          canvas.releasePointerCapture(
            pointerId
          );
        }
      } catch (_) {}
    }

    pointerId = null;
  }

  function begin(event) {
    if (
      !drawing ||
      !chart ||
      !candle ||
      !canvas
    ) {
      return;
    }

    if (
      pointerId !== null ||
      event.isPrimary === false
    ) {
      return;
    }

    if (
      event.pointerType === "mouse" &&
      event.button !== 0
    ) {
      return;
    }

    const point = pointerPoint(event);

    if (!point) return;

    const saved = active();

    dragging = null;
    dragKey = null;

    if (saved) {
      for (const key of ["a", "b"]) {
        const handle = coordinateForAnchor(
          saved[key]
        );

        if (
          handle &&
          Math.hypot(
            point.x - handle.x,
            point.y - handle.y
          ) <= 26
        ) {
          dragging = key;
          dragKey = currentKey();
          break;
        }
      }
    }

    if (dragging) {
      capturePointer(event);

      status(
        "Moviendo extremo del Fibonacci..."
      );
    } else {
      const anchor = anchorFromPoint(
        point
      );

      if (!anchor) return;

      if (!first) {
        first = anchor;

        status(
          "Primer punto colocado. Selecciona el segundo extremo."
        );
      } else {
        saveDrawing({
          a: first,
          b: anchor
        });

        first = null;

        status(
          "Fibonacci guardado. Arrastra los extremos para ajustarlo."
        );
      }
    }

    event.preventDefault();
    redraw();
  }

  function move(event) {
    if (
      !drawing ||
      !dragging ||
      pointerId === null ||
      event.pointerId !== pointerId
    ) {
      return;
    }

    if (
      dragKey !== currentKey()
    ) {
      end();
      return;
    }

    const point = pointerPoint(event);

    if (!point) return;

    const saved = active();

    if (!saved) return;

    const anchor = anchorFromPoint(
      point
    );

    if (!anchor) return;

    saved[dragging] = anchor;

    drawings[currentKey()] = saved;

    redraw();
    event.preventDefault();
  }

  function end(event) {
    if (
      event &&
      pointerId !== null &&
      event.pointerId !== pointerId
    ) {
      return;
    }

    if (dragging) {
      persist();
    }

    dragging = null;
    dragKey = null;

    releasePointer();
    redraw();
  }

  function setDrawingMode(enabled) {
    drawing = Boolean(enabled);

    first = null;
    end();

    if (canvas) {
      canvas.style.setProperty(
        "pointer-events",
        drawing ? "auto" : "none",
        "important"
      );

      canvas.style.setProperty(
        "touch-action",
        drawing ? "none" : "pan-y",
        "important"
      );
    }

    const button = $("fibDraw");

    if (button) {
      button.textContent = drawing
        ? "✓ Terminar dibujo"
        : "✏️ Dibujar / mover";

      button.setAttribute(
        "aria-pressed",
        String(drawing)
      );

      button.classList.toggle(
        "active",
        drawing
      );
    }

    status(
      drawing
        ? "Selecciona dos velas. Arrastra los extremos para ajustar."
        : "Dibujo desactivado. La gráfica está libre."
    );

    redraw();
  }

  function toggleDraw() {
    setDrawingMode(!drawing);
  }

  function makeButton(
    label,
    id,
    parent,
    callback
  ) {
    let button = $(id);

    if (button) return button;

    button = document.createElement(
      "button"
    );

    button.type = "button";
    button.id = id;
    button.textContent = label;

    button.style.cssText = [
      "background:#292039",
      "color:#f2e5ff",
      "border:1px solid #68448c",
      "border-radius:8px",
      "padding:9px 10px",
      "font:inherit",
      "cursor:pointer",
      "touch-action:manipulation"
    ].join(";");

    button.addEventListener(
      "click",
      callback
    );

    parent.appendChild(button);

    return button;
  }

  function addCheckbox(
    parent,
    label,
    key
  ) {
    const line = document.createElement(
      "label"
    );

    line.style.cssText = [
      "display:flex",
      "gap:8px",
      "align-items:center",
      "margin:9px 0"
    ].join(";");

    const input = document.createElement(
      "input"
    );

    input.type = "checkbox";
    input.checked = Boolean(
      settings[key]
    );

    input.addEventListener(
      "change",
      () => {
        settings[key] = input.checked;

        persist();
        redraw();
      }
    );

    line.append(
      input,
      document.createTextNode(label)
    );

    parent.appendChild(line);
  }

  function addNumber(
    parent,
    label,
    key
  ) {
    const line = document.createElement(
      "label"
    );

    line.style.cssText = [
      "display:flex",
      "justify-content:space-between",
      "gap:8px",
      "align-items:center",
      "margin:9px 0"
    ].join(";");

    const input = document.createElement(
      "input"
    );

    input.type = "number";
    input.min = "1";
    input.max = "5";
    input.step = "1";
    input.value = settings[key];

    input.style.cssText = [
      "width:90px",
      "padding:8px",
      "background:#202332",
      "border:1px solid #45405b",
      "border-radius:7px",
      "color:#fff"
    ].join(";");

    input.addEventListener(
      "change",
      () => {
        const number = finite(
          input.value
        );

        if (number === null) {
          input.value = settings[key];
          return;
        }

        settings[key] = Math.max(
          1,
          Math.min(5, number)
        );

        input.value = settings[key];

        persist();
        redraw();
      }
    );

    line.append(
      document.createTextNode(label),
      input
    );

    parent.appendChild(line);
  }

  function renderLevels() {
    const host = $("fibLevels");

    if (!host) return;

    host.replaceChildren();

    for (const level of settings.levels) {
      const row = document.createElement(
        "div"
      );

      row.style.cssText = [
        "display:flex",
        "gap:7px",
        "align-items:center",
        "margin:7px 0"
      ].join(";");

      const check = document.createElement(
        "input"
      );

      check.type = "checkbox";
      check.checked = level.visible;

      check.addEventListener(
        "change",
        () => {
          level.visible = check.checked;

          persist();
          redraw();
        }
      );

      const input = document.createElement(
        "input"
      );

      input.type = "number";
      input.step = "any";
      input.value = level.value;

      input.style.cssText = [
        "width:85px",
        "min-width:0",
        "padding:7px",
        "border:1px solid #45405b",
        "border-radius:6px",
        "background:#202332",
        "color:#fff"
      ].join(";");

      input.addEventListener(
        "change",
        () => {
          const number = finite(
            input.value
          );

          if (
            number === null ||
            number < MIN_LEVEL ||
            number > MAX_LEVEL
          ) {
            input.value = level.value;
            return;
          }

          const duplicate =
            settings.levels.some(
              item =>
                item !== level &&
                item.value === number
            );

          if (duplicate) {
            input.value = level.value;
            return;
          }

          level.value = number;

          settings.levels.sort(
            (a, b) => a.value - b.value
          );

          persist();
          renderLevels();
          redraw();
        }
      );

      const color = document.createElement(
        "input"
      );

      color.type = "color";

      color.value = validColor(
        level.color,
        settings.color
      );

      color.style.cssText = [
        "width:37px",
        "height:35px",
        "padding:2px",
        "border:0",
        "background:transparent"
      ].join(";");

      color.addEventListener(
        "input",
        () => {
          level.color = color.value;

          persist();
          redraw();
        }
      );

      const remove = document.createElement(
        "button"
      );

      remove.type = "button";
      remove.textContent = "✕";

      remove.style.cssText = [
        "padding:7px 10px",
        "border:1px solid #573748",
        "border-radius:6px",
        "background:#34202d",
        "color:#ff9aa9"
      ].join(";");

      remove.addEventListener(
        "click",
        () => {
          settings.levels =
            settings.levels.filter(
              item => item !== level
            );

          persist();
          renderLevels();
          redraw();
        }
      );

      row.append(
        check,
        input,
        color,
        remove
      );

      host.appendChild(row);
    }
  }

  function setAutomatic(value) {
    automatic = Boolean(value);
    try { CLPanelPrefs.setItem(AUTO_ACTIVE_KEY, automatic ? "1" : "0"); } catch (_) {}
    if (!automatic) { anchorDrag = null; releaseProjectionSpace(); }
    else requestAnimationFrame(reserveProjectionSpace);
    automaticButton?.setAttribute("aria-pressed", String(automatic));
    automaticButton?.classList.toggle("active", automatic);
    if (automaticStatus) automaticStatus.hidden = !automatic;
    redraw();
  }

  function buildUI() {
    if (initialized) return;

    const area = $("priceChartArea");

    automaticButton = $("fibAuto");
    automaticStatus = $("fibAutoStatus");
    resetControl = $("fibReset");

    if (!area || !automaticButton) {
      return;
    }

    initialized = true;

    area.style.position = "relative";

    canvas =
      $("fibonacciCanvas") ||
      document.createElement("canvas");

    canvas.id = "fibonacciCanvas";

    canvas.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "z-index:50",
      "pointer-events:none!important",
      "touch-action:pan-y!important"
    ].join(";");

    if (canvas.parentElement !== area) {
      area.appendChild(canvas);
    }

    mountAnchorHandles(area);
    const menu = $("fibModeDialog");
    const modes = [...(menu?.querySelectorAll("[data-fib-mode]") || [])];
    const off = $("fibOff");
    const saveZone = $("fibSaveZone"), removeZone = $("fibRemoveZone");
    saveZone?.addEventListener("click", () => {
      const result = autoResult();
      if (!result || !showInterestZone) return;
      storeZone({prices:[...result.box],time:result.b.time,rising:result.rising});
      menu?.close();
    });
    removeZone?.addEventListener("click", () => {storeZone(null);menu?.close();});
    resetControl?.addEventListener("click", () => {
      saveAdjusted(currentKey(), null);
      anchorDrag = null;
      menu?.close();
      redraw();
    });
    off?.addEventListener("click", () => { setAutomatic(false); menu?.close(); });
    $("fibModeClose")?.addEventListener("click", () => menu?.close());
    menu?.addEventListener("close", () => automaticButton.setAttribute("aria-expanded", "false"));
    menu?.addEventListener("click", event => {
      if (event.target !== menu) return;
      const r = menu.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) menu.close();
    });
    for (const option of modes) {
      option.addEventListener("click", () => {
        anchorDrag = null;
        levelMode = option.dataset.fibMode;
        saveAutoLevels();
        setAutomatic(true);
        menu.close();
      });
    }
    automaticButton.disabled = false;
    automaticButton.setAttribute("aria-pressed", String(automatic));
    automaticButton.classList.toggle("active", automatic);
    if (automaticStatus) automaticStatus.hidden = !automatic;
    if (automatic) requestAnimationFrame(reserveProjectionSpace);
    automaticButton.addEventListener("click", () => {
      if (!menu || menu.open) return;
      for (const option of modes) option.setAttribute("aria-pressed", String(automatic && option.dataset.fibMode === levelMode));
      if (resetControl) resetControl.hidden = !automatic || !adjusted.has(adjustedKey());
      if (off) off.hidden = !automatic;
      if (saveZone) {
        saveZone.hidden = !showInterestZone || !autoResult();
        saveZone.textContent = savedZones[zoneKey()] ? "Actualizar zona guardada" : "Guardar zona de interés";
      }
      if (removeZone) removeZone.hidden = !savedZones[zoneKey()];
      menu.showModal();
      automaticButton.setAttribute("aria-expanded", "true");
    });
    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(redraw);
      resizeObserver.observe(area);
    }

    window.addEventListener(
      "resize",
      redraw
    );

    for (const id of [
      "symbol",
      "interval",
      "market",
      "exchange"
    ]) {
      $(id)?.addEventListener(
        "change",
        () => {
          if (latestContext !== currentKey()) {
            latestContext = null;
            anchorDrag = null;
            projectionView = null;
            projectionKey = null;
          }
          redraw();
        }
      );
    }

    redraw();
  }

  function attach(
    newChart,
    newCandle,
    options = {}
  ) {
    if (
      !newChart ||
      !newCandle
    ) {
      return;
    }

    if (
      subscribedChart &&
      subscribedChart !== newChart
    ) {
      try {
        subscribedChart.timeScale()
          .unsubscribeVisibleLogicalRangeChange(
            redraw
          );
      } catch (_) {}

      subscribedChart = null;
    }

    chart = newChart;
    candle = newCandle;

    if (
      typeof options.getRows ===
      "function"
    ) {
      getRows = options.getRows;
    }

    if (
      typeof options.getSelection ===
      "function"
    ) {
      getSelection = options.getSelection;
    }

    if (subscribedChart !== newChart) {
      try {
        chart.timeScale()
          .subscribeVisibleLogicalRangeChange(
            redraw
          );

        subscribedChart = newChart;
      } catch (error) {
        console.warn(
          "Fibonacci: suscripción al gráfico",
          error
        );
      }
    }

    if (
      document.readyState ===
      "loading"
    ) {
      document.addEventListener(
        "DOMContentLoaded",
        buildUI,
        { once: true }
      );
    } else {
      buildUI();
    }

    redraw();
  }

  function attachFromGlobal() {
    const api = window.CryptolexuzChart;

    if (!api) return false;

    const newChart =
      api.chart ||
      api.chartApi ||
      window.chartApi;

    const newCandle =
      api.candle ||
      api.candleSeries;

    if (
      !newChart ||
      !newCandle
    ) {
      return false;
    }

    attach(
      newChart,
      newCandle,
      {
        getRows:
          typeof api.getRows === "function"
            ? api.getRows
            : typeof api.getCandles ===
              "function"
              ? api.getCandles
              : undefined,

        getSelection:
          typeof api.getSelection ===
          "function"
            ? api.getSelection
            : undefined
      }
    );

    return true;
  }

  function resetSettings() {
    settings = defaults();

    persist();
    renderLevels();
    redraw();
  }

  function setLevel(
    value,
    changes = {}
  ) {
    const number = finite(value);

    if (
      number === null ||
      number < MIN_LEVEL ||
      number > MAX_LEVEL
    ) {
      return false;
    }

    let level = settings.levels.find(
      item => item.value === number
    );

    if (!level) {
      if (
        settings.levels.length >=
        MAX_LEVELS
      ) {
        return false;
      }

      level = {
        value: number,
        visible: true,
        color: settings.color
      };

      settings.levels.push(level);
    }

    if (
      changes.visible !== undefined
    ) {
      level.visible = Boolean(
        changes.visible
      );
    }

    if (
      changes.color !== undefined
    ) {
      level.color = validColor(
        changes.color,
        settings.color
      );
    }

    settings.levels.sort(
      (a, b) => a.value - b.value
    );

    persist();
    renderLevels();
    redraw();

    return true;
  }

  function removeLevel(value) {
    const number = finite(value);

    if (number === null) {
      return;
    }

    settings.levels =
      settings.levels.filter(
        item => item.value !== number
      );

    persist();
    renderLevels();
    redraw();
  }

  function clearDrawing() {
    delete drawings[currentKey()];

    first = null;
    end();

    persist();
    redraw();
  }

  load();

  window.CryptolexuzFibonacci = {
    version: "18",

    attach,
    redraw,
    mountAutoLevelSettings,
    setAutomatic,
    calculate,
    priceAt,

    getSettings: () =>
      clone(settings),

    updateSettings: changes => {
      settings = normalizeSettings({
        ...settings,
        ...changes,
        showBox: false
      });

      persist();
      renderLevels();
      redraw();
    },

    reset: resetSettings,
    setLevel,
    removeLevel,

    getDrawing: () =>
      clone(active()),

    clearDrawing,

    startDrawing: () => false,

    stopDrawing: () =>
      setDrawingMode(false),

    isDrawing: () => drawing,

    getSelection: () =>
      clone(selection())
  };

  window.addEventListener(
    "cryptolexuz:chart-ready",
    event => {
      const detail =
        event.detail || {};

      const newChart =
        detail.chart ||
        detail.chartApi;

      const newCandle =
        detail.candle ||
        detail.candleSeries;

      if (
        newChart &&
        newCandle
      ) {
        attach(
          newChart,
          newCandle,
          {
            getRows: detail.getRows,
            getSelection:
              detail.getSelection
          }
        );
      } else {
        attachFromGlobal();
      }
    }
  );

  window.addEventListener(
    "cryptolexuz:candles-updated",
    event => {
      const detail =
        event.detail || {};

      if (
        Array.isArray(detail.rows)
      ) {
        const selected = detail.selection;
        const key = selected && [selected.exchange, selected.market, selected.symbol, selected.tf].join("|");
        if (key && key !== currentKey()) return;
        getRows = () => detail.rows;
        latestContext = key || currentKey();
        if (automatic && projectionKey !== latestContext) requestAnimationFrame(reserveProjectionSpace);
      }

      redraw();
    }
  );

  window.addEventListener(
    "cryptolexuz:screen-change",
    event => {
      const screen =
        event.detail?.screen;

      if (
        screen === "charts" ||
        screen === "graficas" ||
        screen === "chart"
      ) {
        requestAnimationFrame(
          redraw
        );
      }
    }
  );

  if (
    document.readyState ===
    "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        buildUI();
        attachFromGlobal();
      },
      { once: true }
    );
  } else {
    buildUI();
    attachFromGlobal();
  }

  console.info(
    "CRYPTOLEXUZ — Fibonacci V18 cargado"
  );
})();
