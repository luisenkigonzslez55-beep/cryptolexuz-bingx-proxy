/*
 CRYPTOLEXUZ — FIBONACCI.JS V10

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
  if (window.CryptolexuzFibonacci?.version === "10") {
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
  let automatic = false;
  let latestContext = null;
  let automaticButton = null;
  let automaticStatus = null;
  const INTEREST_LEVELS = [
    { value: 0.618, color: "#f4e665" },
    { value: 0.786, color: "#52e385" },
    { value: 0.88, color: "#52e385" }
  ];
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
        localStorage.getItem(key) || "null"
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
      localStorage.setItem(
        STORE,
        JSON.stringify(settings)
      );

      localStorage.setItem(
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
    return INTEREST_LEVELS.map(level => ({
      ...level, price: priceAt(end, start, level.value)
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

  function autoResult() {
    if (!automatic || latestContext !== currentKey()) return null;
    const result = findImpulse(rows(), selection().tf);
    return result && { ...result, levels: automaticLevels(result.a.price, result.b.price) };
  }

  function paintAutomatic(ctx, result, width, height) {
    const scaleWidth = Number(chart.priceScale?.("right")?.width?.()) || 0;
    const edge = width - scaleWidth - 7;
    if (edge < 100) return;
    const textOf = level => formatLevel(level.value) + " · " + formatPrice(level.price);
    ctx.save();
    ctx.font = "bold 11px system-ui";
    const labelWidth = Math.max(...result.levels.map(l => ctx.measureText(textOf(l)).width));
    const right = edge - labelWidth - 9;
    if (right < 50) { ctx.restore(); return; }
    const left = Math.min(right * 0.30, Math.max(3, coordinateForTime(result.a.time) ?? 3));
    const y = result.levels.map(l => candle.priceToCoordinate(l.price));
    if (y.every(Number.isFinite)) {
      const anchorX = coordinateForTime(result.b.time);
      const zoneX = Math.min(right * 0.78, Math.max(right * 0.55, anchorX ?? right * 0.55));
      const y1 = Math.min(y[0], y[1]), y2 = Math.max(y[0], y[1]);
      ctx.fillStyle = result.rising ? "rgba(28, 196, 82, .34)" : "rgba(232, 39, 87, .38)";
      ctx.fillRect(zoneX, y1, right - zoneX, y2 - y1);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 1;
      let labelY = -100;
      for (const item of result.levels.map((l, i) => ({ l, pos: y[i] })).sort((a, b) => a.pos - b.pos)) {
        const { l, pos } = item;
        if (pos < 0 || pos > height) continue;
        ctx.strokeStyle = l.color;
        ctx.fillStyle = l.color;
        ctx.beginPath(); ctx.moveTo(left, pos); ctx.lineTo(right, pos); ctx.stroke();
        const nextY = Math.max(8, Math.min(height - 8, Math.max(pos, labelY + 13)));
        if (nextY >= labelY + 10) {
          ctx.fillText(textOf(l), right + 5, nextY);
          labelY = nextY;
        }
      }
    }
    ctx.restore();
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

    const index = timeIndex(time);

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
    if (result) paintAutomatic(ctx, result, width, height);
    const message = !automatic ? "Pulsa para mostrar el retroceso automático."
      : result ? (result.rising ? "Zona de interés alcista." : "Zona de interés bajista.")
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

  function buildUI() {
    if (initialized) return;

    const area = $("priceChartArea");

    const host =
      $("clFibonacciHost") ||
      $("chartSection");

    if (!area || !host) {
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

    $("fibFallback")?.remove();
    automaticButton = makeButton("Retroceso automático", "fibAuto", host, () => {
      automatic = !automatic;
      automaticButton.setAttribute("aria-pressed", String(automatic));
      automaticButton.classList.toggle("active", automatic);
      redraw();
    });
    automaticButton.setAttribute("aria-pressed", "false");
    automaticStatus = document.createElement("p");
    automaticStatus.style.cssText = "font:12px system-ui;color:#b9a5d1";
    automaticStatus.setAttribute("role", "status");
    automaticStatus.textContent = "Pulsa para mostrar el retroceso automático.";
    host.appendChild(automaticStatus);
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
          if (latestContext !== currentKey()) latestContext = null;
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
    version: "10",

    attach,
    redraw,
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
    "CRYPTOLEXUZ — Fibonacci V10 cargado"
  );
})();
