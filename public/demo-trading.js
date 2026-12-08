/* CRYPTOLEXUZ · Panel de trading demo inspirado en el flujo de BingX.
 * La autenticación, firma y envío permanecen en el servidor.
 */
(() => {
  'use strict';
  if (window.__cryptolexuzDemoTradingV2) return;
  window.__cryptolexuzDemoTradingV2 = true;

  const $ = id => document.getElementById(id);
  const money = (value, digits = 2) => Number.isFinite(value)
    ? value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const source = $('clDemoTrading');
  const chart = $('chart');
  const nav = document.querySelector('.cl-bottom-nav');
  if (!source || !chart || !nav) return;

  const state = { side: 'LONG', chartApi: null, candle: null, point: null, pinned: false, screen: 'markets' };
  const dock = document.createElement('div');
  dock.id = 'clTradeDock';
  dock.className = 'cl-trade-dock';
  dock.hidden = true;
  dock.setAttribute('role', 'group');
  dock.setAttribute('aria-label', 'Operar en BingX VST demo');
  dock.innerHTML = '<button class="cl-trade-long" data-trade-side="LONG" type="button">▲ COMPRAR · LONG</button><button class="cl-trade-short" data-trade-side="SHORT" type="button">▼ VENDER · SHORT</button>';

  const sheet = document.createElement('div');
  sheet.id = 'clTradeSheet';
  sheet.className = 'cl-trade-sheet';
  sheet.hidden = true;
  sheet.innerHTML = '<section class="cl-trade-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="clTradeSheetTitle"><div class="cl-trade-sheet__handle" aria-hidden="true"></div><header class="cl-trade-sheet__head"><div><h2 id="clTradeSheetTitle">Operación demo</h2><div class="cl-demo-side-switch"><button data-demo-direction="LONG" type="button" aria-pressed="true">▲ Long</button><button data-demo-direction="SHORT" type="button" aria-pressed="false">▼ Short</button></div></div><button class="cl-trade-sheet__close" type="button" aria-label="Cerrar panel">×</button></header><p class="cl-trade-sheet__context" id="clTradeContext">BingX VST · simulación demo.</p><div class="cl-trade-sheet__mount" id="clTradeSheetMount"></div></section>';
  document.body.append(dock, sheet);

  const mount = $('clTradeSheetMount');
  const status = $('clDemoStatus');
  const login = $('clDemoLogin');
  const orderForm = $('clDemoOrderForm');
  const result = $('clDemoResult');
  const accountPanel = $('clDemoAccountPanel');
  const directionButtons = [...sheet.querySelectorAll('[data-demo-direction]')];
  const originalDirectionButtons = [...source.querySelectorAll('[data-demo-direction]')];
  if (status) mount.append(status);
  if (login) mount.append(login);
  if (orderForm) mount.append(orderForm);
  if (accountPanel) mount.append(accountPanel);
  if (result) mount.append(result);
  source.hidden = true;
  $('clDemoSymbol')?.addEventListener('change', event => {
    const chartSymbol = $('symbol');
    const next = event.target.value;
    if (chartSymbol && [...chartSymbol.options].some(option => option.value === next) && chartSymbol.value !== next) {
      chartSymbol.value = next;
      chartSymbol.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  nav.before(dock);

  const extraControls = document.createElement('div');
  extraControls.className = 'cl-demo-guard';
  extraControls.innerHTML = 'Las ganancias y pérdidas mostradas son estimaciones. El envío de órdenes solo utiliza el entorno BingX VST configurado en el servidor.';
  orderForm?.append(extraControls);

  function currentAsset() {
    return $('symbol')?.value || $('clDemoSymbol')?.value || 'BTC-USDT';
  }
  function currentPrice() {
    const latest = state.chartApi?.getRows?.()?.at(-1)?.close;
    if (Number.isFinite(latest) && latest > 0) return latest;
    const text = ($('price')?.textContent || '').replace(/,/g, '');
    const value = Number(text);
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  function priceAt(y) {
    try {
      const value = state.candle?.coordinateToPrice?.(y);
      if (Number.isFinite(value) && value > 0) return value;
    } catch {}
    return currentPrice();
  }
  function formatPrice(value) { return money(value, value < 1 ? 6 : 2); }

  function syncSide(side) {
    state.side = side === 'SHORT' ? 'SHORT' : 'LONG';
    directionButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.demoDirection === state.side)));
    originalDirectionButtons.find(button => button.dataset.demoDirection === state.side)?.click();
    const input = $('clDemoDirection');
    if (input) input.value = state.side;
    const title = $('clTradeSheetTitle');
    if (title) title.textContent = state.side === 'LONG' ? 'Abrir Long · demo' : 'Abrir Short · demo';
    drawTradeLines();
    updateEstimate();
  }

  function openSheet(side = state.side) {
    syncSide(side);
    const activeSymbol = currentAsset();
    const demoSymbol = $('clDemoSymbol');
    if (demoSymbol && [...demoSymbol.options].some(option => option.value === activeSymbol)) demoSymbol.value = activeSymbol;
    const reference = currentPrice();
    const context = $('clTradeContext');
    if (context && reference) context.textContent = `${activeSymbol} · Precio ${formatPrice(reference)} · BingX VST demo`;
    sheet.hidden = false;
    document.body.classList.add('cl-trade-sheet-open');
    window.dispatchEvent(new CustomEvent('cryptolexuz:demo-panel-open'));
    const dialog = sheet.querySelector('.cl-trade-sheet__panel');
    dialog?.focus?.();
  }
  function closeSheet() {
    sheet.hidden = true;
    document.body.classList.remove('cl-trade-sheet-open');
  }
  dock.addEventListener('click', event => {
    const button = event.target.closest('[data-trade-side]');
    if (button) openSheet(button.dataset.tradeSide);
  });
  sheet.querySelector('.cl-trade-sheet__close')?.addEventListener('click', closeSheet);
  sheet.addEventListener('click', event => { if (event.target === sheet) closeSheet(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !sheet.hidden) closeSheet(); });
  directionButtons.forEach(button => button.addEventListener('click', () => syncSide(button.dataset.demoDirection)));

  function updateScreen(screen) {
    state.screen = screen || 'markets';
    dock.hidden = state.screen !== 'charts';
    if (dock.hidden) closeSheet();
  }
  window.addEventListener('cryptolexuz:screen-change', event => updateScreen(event.detail?.screen));
  const activeScreen = document.querySelector('[data-cl-screen].cl-active');
  updateScreen(activeScreen?.dataset.clScreen || 'markets');

  let crosshair = null;
  function ensureCrosshair() {
    if (crosshair?.isConnected) return crosshair;
    crosshair = document.createElement('div');
    crosshair.className = 'cl-chart-crosshair';
    crosshair.hidden = true;
    crosshair.innerHTML = '<i class="cl-chart-crosshair__h" aria-hidden="true"></i><i class="cl-chart-crosshair__v" aria-hidden="true"></i><span class="cl-chart-crosshair__price" aria-live="polite"></span><button class="cl-chart-crosshair__plus" type="button" aria-label="Agregar orden demo en este precio">+</button>';
    chart.append(crosshair);
    crosshair.querySelector('button')?.addEventListener('pointerdown', event => event.stopPropagation());
    crosshair.querySelector('button')?.addEventListener('click', event => {
      event.stopPropagation();
      if (!state.point) return;
      const symbol = $('symbol')?.value;
      const demoSymbol = $('clDemoSymbol');
      if (demoSymbol && symbol && [...demoSymbol.options].some(option => option.value === symbol)) demoSymbol.value = symbol;
      const type = $('clDemoType');
      if (type) { type.value = 'LIMIT'; type.dispatchEvent(new Event('change', { bubbles: true })); }
      const price = $('clDemoPrice');
      if (price) price.value = String(Number(state.point.price.toPrecision(10)));
      $('clDemoPrice')?.dispatchEvent(new Event('input', { bubbles: true }));
      $('clTradeContext').textContent = `${symbol || currentAsset()} · Entrada marcada ${formatPrice(state.point.price)} · BingX VST demo`;
      openSheet(state.side);
    });
    return crosshair;
  }

  function showCrosshair(x, y) {
    const layer = ensureCrosshair();
    const width = chart.clientWidth, height = chart.clientHeight;
    if (!width || !height) return;
    x = clamp(x, 0, width); y = clamp(y, 0, height);
    const value = priceAt(y);
    if (!Number.isFinite(value) || value <= 0) return;
    state.point = { x, y, price: value };
    layer.hidden = false;
    layer.querySelector('.cl-chart-crosshair__h').style.top = `${y}px`;
    layer.querySelector('.cl-chart-crosshair__v').style.left = `${x}px`;
    layer.querySelector('.cl-chart-crosshair__price').style.top = `${y}px`;
    layer.querySelector('.cl-chart-crosshair__price').textContent = formatPrice(value);
    const plus = layer.querySelector('.cl-chart-crosshair__plus');
    plus.style.left = `${x}px`; plus.style.top = `${y}px`;
  }
  chart.addEventListener('pointermove', event => {
    if (event.target.closest?.('.cl-chart-crosshair')) return;
    const rect = chart.getBoundingClientRect();
    showCrosshair(event.clientX - rect.left, event.clientY - rect.top);
  });
  chart.addEventListener('pointerdown', event => {
    const rect = chart.getBoundingClientRect();
    state.pinned = true;
    showCrosshair(event.clientX - rect.left, event.clientY - rect.top);
  });
  chart.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && !state.pinned && crosshair) crosshair.hidden = true;
  });
  chart.addEventListener('pointerup', () => { state.pinned = true; });
  document.addEventListener('pointerdown', event => {
    if (!chart.contains(event.target) && !crosshair?.contains(event.target)) state.pinned = false;
  });

  function clearTradeLines() {
    chart.querySelectorAll('.cl-chart-trade-line').forEach(line => line.remove());
  }
  function addTradeLine(kind, label, value) {
    if (!Number.isFinite(value) || value <= 0) return;
    let y;
    try { y = state.candle?.priceToCoordinate?.(value); } catch {}
    if (Number.isFinite(y)) {
      const line = document.createElement('div');
      line.className = `cl-chart-trade-line cl-chart-trade-line--${kind}`;
      line.style.top = `${y}px`;
      const tag = document.createElement('span'); tag.textContent = `${label} · ${formatPrice(value)}`;
      line.append(tag); chart.append(line); return;
    }
    const rows = state.chartApi?.getRows?.() || [];
    const values = rows.slice(-120).flatMap(row => [row.high, row.low]);
    if (!values.length) return;
    const high = Math.max(...values), low = Math.min(...values), span = high - low;
    if (!(span > 0)) return;
    const line = document.createElement('div');
    line.className = `cl-chart-trade-line cl-chart-trade-line--${kind}`;
    line.style.top = `${clamp((high - value) / span * 100, 0, 100)}%`;
    const tag = document.createElement('span'); tag.textContent = `${label} · ${formatPrice(value)}`;
    line.append(tag); chart.append(line);
  }
  function drawTradeLines() {
    clearTradeLines();
    const entry = Number($('clDemoType')?.value === 'LIMIT' ? $('clDemoPrice')?.value : currentPrice());
    if (!(entry > 0)) return;
    const sign = state.side === 'LONG' ? 1 : -1;
    const tpPercent = Number($('clDemoTpPercent')?.value) || 0;
    const slPercent = Number($('clDemoSlPercent')?.value) || 0;
    addTradeLine('entry', 'ENTRADA', entry);
    if ($('clDemoTpEnabled')?.checked && tpPercent > 0) addTradeLine('tp', 'TP', entry * (1 + sign * tpPercent / 100));
    if ($('clDemoSlEnabled')?.checked && slPercent > 0) addTradeLine('sl', 'SL', entry * (1 - sign * slPercent / 100));
  }
  function updateEstimate() {
    const quantity = Number($('clDemoQuantity')?.value) || 0;
    const entry = Number($('clDemoType')?.value === 'LIMIT' ? $('clDemoPrice')?.value : currentPrice());
    const leverage = Number($('clDemoLeverage')?.value) || 1;
    const tpPercent = Number($('clDemoTpPercent')?.value) || 0;
    const slPercent = Number($('clDemoSlPercent')?.value) || 0;
    const sign = state.side === 'LONG' ? 1 : -1;
    const notional = quantity * entry;
    const margin = notional / leverage;
    const tpPnl = quantity * entry * tpPercent / 100;
    const slPnl = quantity * entry * slPercent / 100;
    const output = $('clDemoEstimate');
    if (!output) return;
    output.innerHTML = `<div><small>Valor nocional aprox.</small><strong>${money(notional)} USDT</strong></div><div><small>Margen aprox. · ${leverage}×</small><strong>${money(margin)} USDT</strong></div><div><small>Subida/bajada a TP</small><strong>${state.side === 'LONG' ? '↑' : '↓'} ${money(tpPercent, 2)}% · +${money(tpPnl)} USDT</strong></div><div><small>Movimiento a SL</small><strong>${state.side === 'LONG' ? '↓' : '↑'} ${money(slPercent, 2)}% · −${money(slPnl)} USDT</strong></div>`;
  }
  orderForm?.addEventListener('input', () => { drawTradeLines(); updateEstimate(); });
  orderForm?.addEventListener('change', () => { drawTradeLines(); updateEstimate(); });

  function attachChart(api) {
    state.chartApi = api?.chart || api?.chartApi || window.CryptolexuzChart?.chart;
    state.candle = api?.candle || api?.candleSeries || window.CryptolexuzChart?.candle;
    updateEstimate(); drawTradeLines();
    if (state.chartApi && !state.chartApi.__clDemoCrosshairAttached) {
      state.chartApi.__clDemoCrosshairAttached = true;
      state.chartApi.subscribeCrosshairMove?.(param => {
        if (!param?.point || !Number.isFinite(param.point.x) || !Number.isFinite(param.point.y)) return;
        showCrosshair(param.point.x, param.point.y);
      });
    }
  }
  window.addEventListener('cryptolexuz:chart-ready', event => attachChart(event.detail));
  if (window.CryptolexuzChart) attachChart(window.CryptolexuzChart);
  window.addEventListener('cryptolexuz:candles-updated', event => {
    if (event.detail?.chart) attachChart(event.detail);
    drawTradeLines(); updateEstimate();
  });
  window.addEventListener('resize', drawTradeLines);

  window.CryptolexuzDemoTrading = {
    open: openSheet,
    close: closeSheet,
    setDirection: syncSide,
    getMarkedPrice: () => state.point?.price ?? null,
    version: '2.0.0'
  };
})();
