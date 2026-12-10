/* CRYPTOLEXUZ · Operaciones ficticias locales. No usa API ni envía órdenes. */
(() => {
  'use strict';
  if (window.__cryptolexuzPaperTradingV3) return;
  window.__cryptolexuzPaperTradingV3 = true;

  const $ = id => document.getElementById(id);
  const STORAGE_KEY = 'cryptolexuz-paper-account-v1';
  const ORDER_PREF_KEY = 'cryptolexuz-paper-order-prefs-v1';
  const START_BALANCE = 10000;
  const money = (value, digits = 2) => Number.isFinite(Number(value))
    ? Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—';
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  function readOrderPrefs() {
    try {
      const p = JSON.parse(localStorage.getItem(ORDER_PREF_KEY)) || {};
      const saved = p.applyAll ? p.global : (p.bySymbol?.[currentSymbol()] || p);
      return { leverage: clamp(Number(saved?.leverage) || 10, 1, 150), marginMode: saved?.marginMode === 'CROSSED' ? 'CROSSED' : 'ISOLATED', applyAll: Boolean(p.applyAll) };
    }
    catch { return { leverage: 10, marginMode: 'ISOLATED', applyAll: false }; }
  }
  const loadAccount = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.positions) && Array.isArray(saved.pending) && Array.isArray(saved.history)) {
        return { balance: Number(saved.balance) || START_BALANCE, realized: Number(saved.realized) || 0,
          positions: saved.positions.map(p => ({ ...p, liquidation: p.liquidation ?? liquidationPrice(p.entry, p.side, p.leverage) })),
          pending: saved.pending.map(o => ({ ...o, margin: o.margin ?? (Number(o.quantity) * Number(o.entry) / Math.max(1, Number(o.leverage) || 1)) })), history: saved.history };
      }
    } catch {}
    return { balance: START_BALANCE, realized: 0, positions: [], pending: [], history: [] };
  };

  const source = $('clDemoTrading'), chart = $('chart'), nav = document.querySelector('.cl-bottom-nav');
  if (!source || !chart || !nav) return;
  const state = { side: 'LONG', orderPrefs: readOrderPrefs(), action: 'open', uiTab: 'trade', chartApi: null, candle: null, point: null, markMode: false, screen: 'markets', account: loadAccount(), lastBarTime: 0 };

  const dock = document.createElement('div');
  dock.id = 'clTradeDock'; dock.className = 'cl-trade-dock'; dock.hidden = true;
  dock.setAttribute('aria-label', 'Operaciones ficticias');
  dock.innerHTML = '<button class="cl-trade-long" data-trade-side="LONG" type="button">Long</button><button class="cl-trade-size" id="clTradeDockCost" type="button"><strong id="clTradeDockCostValue">1</strong><small>USDT</small></button><button class="cl-trade-short" data-trade-side="SHORT" type="button">Short</button>';
  const sheet = document.createElement('div');
  sheet.id = 'clTradeSheet'; sheet.className = 'cl-trade-sheet'; sheet.hidden = true;
  sheet.innerHTML = '<section class="cl-trade-sheet__panel" role="dialog" aria-modal="true" aria-labelledby="clTradeSheetTitle"><div class="cl-trade-sheet__handle"></div><header class="cl-trade-sheet__head"><h2 id="clTradeSheetTitle">Trade</h2><button class="cl-trade-sheet__close" type="button" aria-label="Cerrar">×</button></header><nav class="cl-trade-sheet__tabs" role="tablist"><button type="button" role="tab" data-trade-tab="trade" aria-selected="true">Trade</button><button type="button" role="tab" data-trade-tab="positions" data-demo-account-tab="positions" aria-selected="false">Posiciones <b id="clTradePositionCount">0</b></button><button type="button" role="tab" data-trade-tab="orders" data-demo-account-tab="orders" aria-selected="false">Órdenes activas <b id="clTradeOrderCount">0</b></button><button type="button" role="tab" data-trade-tab="history" data-demo-account-tab="history" aria-selected="false">Historial</button></nav><p class="cl-trade-sheet__context" id="clTradeContext">Simulación ficticia local · sin conexión de órdenes.</p><div id="clTradeSheetMount" class="cl-trade-sheet__mount"></div><div id="clLeverageModal" class="cl-leverage-modal" hidden><section class="cl-leverage-modal__panel" role="dialog" aria-modal="true" aria-labelledby="clLeverageTitle"><div class="cl-trade-sheet__handle"></div><h2 id="clLeverageTitle">Ajustar apalancamiento</h2><div class="cl-leverage-control"><button type="button" data-leverage-step="-1" aria-label="Reducir">−</button><strong><span id="clLeverageValue">10</span>×</strong><button type="button" data-leverage-step="1" aria-label="Aumentar">＋</button></div><input id="clLeverageRange" type="range" min="1" max="150" step="1" value="10"><div class="cl-leverage-ticks"><button type="button" data-leverage-preset="1">1×</button><button type="button" data-leverage-preset="30">30×</button><button type="button" data-leverage-preset="60">60×</button><button type="button" data-leverage-preset="90">90×</button><button type="button" data-leverage-preset="100">100×</button><button type="button" data-leverage-preset="120">120×</button><button type="button" data-leverage-preset="150">150×</button></div><p id="clLeverageWarning" class="cl-leverage-warning" hidden>El apalancamiento alto aumenta mucho el riesgo en esta simulación.</p><p id="clLeverageMarginText" class="cl-leverage-margin"></p><label class="cl-leverage-apply"><span>Aplicar a todos los activos</span><input id="clLeverageApplyAll" type="checkbox"></label><button id="clLeverageConfirm" class="cl-leverage-confirm" type="button">OK</button></section></div></section>';
  document.body.append(dock, sheet); nav.before(dock);

  const mount = $('clTradeSheetMount'), form = $('clDemoOrderForm'), accountPanel = $('clDemoAccountPanel');
  const accountStatus = $('clDemoAccountStatus'), result = $('clDemoResult');
  mount.append($('clDemoStatus'), form, accountPanel, result);
  source.hidden = true; accountPanel.hidden = false;
  const chartMark = document.createElement('button');
  chartMark.type = 'button'; chartMark.id = 'clChartMarkEntry'; chartMark.className = 'cl-chart-mark-toggle';
  chartMark.textContent = '＋ Marcar entrada'; chartMark.setAttribute('aria-pressed', 'false');
  chartMark.setAttribute('aria-label', 'Activar marcado de precio en la gráfica');
  chart.append(chartMark);

  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.account)); } catch { $('clDemoStatus').textContent = 'No se pudo guardar el simulador en este dispositivo.'; } }
  function currentSymbol() { return $('symbol')?.value || 'BTC-USDT'; }
  function rows() { return state.chartApi?.getRows?.() || window.CryptolexuzChart?.getRows?.() || []; }
  function currentPrice() {
    const value = rows().at(-1)?.close;
    if (Number.isFinite(value) && value > 0) return value;
    const text = ($('price')?.textContent || '').replace(/,/g, '');
    const parsed = Number(text); return parsed > 0 ? parsed : null;
  }
  function priceAt(y) {
    try { const value = state.candle?.coordinateToPrice?.(y); if (Number.isFinite(value) && value > 0) return value; } catch {}
    return currentPrice();
  }
  function formatPrice(value) { const n = Math.abs(Number(value)); return money(value, n < .01 ? 8 : n < 1 ? 6 : n < 100 ? 4 : 2); }
  function sideSign(side) { return side === 'LONG' ? 1 : -1; }
  function liquidationPrice(entry, side, leverage) {
    // Estimación ficticia con una reserva fija de 0.5% por mantenimiento.
    const distance = 1 / Math.max(1, Number(leverage) || 1) - 0.005;
    return entry * (side === 'LONG' ? Math.max(0.005, 1 - distance) : 1 + distance);
  }
  function usedMargin() { return state.account.positions.reduce((sum, p) => sum + Number(p.margin || 0), 0) + state.account.pending.reduce((sum, o) => sum + Number(o.margin || 0), 0); }
  function availableBalance() { return state.account.balance + state.account.realized - usedMargin(); }
  function saveOrderPrefs() {
    try {
      const stored = JSON.parse(localStorage.getItem(ORDER_PREF_KEY)) || {};
      if (state.orderPrefs.applyAll) stored.global = { leverage: state.orderPrefs.leverage, marginMode: state.orderPrefs.marginMode };
      else { stored.bySymbol ||= {}; stored.bySymbol[currentSymbol()] = { leverage: state.orderPrefs.leverage, marginMode: state.orderPrefs.marginMode }; }
      stored.applyAll = state.orderPrefs.applyAll;
      localStorage.setItem(ORDER_PREF_KEY, JSON.stringify(stored));
    } catch {}
  }
  function syncTradeSettings() {
    const leverageSelect = $('clDemoLeverage');
    const leverageValue = String(state.orderPrefs.leverage);
    if (![...leverageSelect.options].some(option => option.value === leverageValue)) {
      leverageSelect.add(new Option(`${leverageValue}×`, leverageValue));
    }
    leverageSelect.value = leverageValue;
    $('clDemoMarginMode').value = state.orderPrefs.marginMode;
    $('clDemoLeverageOpen').textContent = `${state.orderPrefs.leverage}×⌄`;
    $('clDemoMarginToggle').textContent = `${state.orderPrefs.marginMode === 'ISOLATED' ? 'Aislado' : 'Cruzado'}⌄`;
    $('clLeverageValue').textContent = state.orderPrefs.leverage;
    $('clLeverageRange').value = state.orderPrefs.leverage;
    $('clLeverageApplyAll').checked = state.orderPrefs.applyAll;
  }
  function showTab(tab) {
    state.uiTab = tab;
    form.hidden = tab !== 'trade'; accountPanel.hidden = tab === 'trade';
    sheet.querySelectorAll('[data-trade-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.tradeTab === tab)));
    sheet.querySelectorAll('[data-demo-account-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.demoAccountTab === tab)));
    if (tab !== 'trade') renderAccount();
  }
  function updateLeverageModal() {
    $('clLeverageValue').textContent = state.orderPrefs.leverage;
    $('clLeverageRange').value = state.orderPrefs.leverage;
    $('clLeverageWarning').hidden = state.orderPrefs.leverage < 50;
    const symbol = currentSymbol(), lev = state.orderPrefs.leverage;
    const exposure = side => {
      const open = state.account.positions.filter(p => p.symbol === symbol && p.side === side).reduce((sum, p) => sum + p.quantity * Number(p.mark || p.entry), 0);
      const pending = state.account.pending.filter(o => o.symbol === symbol && o.side === side).reduce((sum, o) => sum + o.quantity * o.entry, 0);
      return (open + pending) / lev;
    };
    $('clLeverageMarginText').innerHTML = `Margen estimado para ${symbol}:<br>Long: ${money(exposure('LONG'), 4)} USDT · Short: ${money(exposure('SHORT'), 4)} USDT<br>Disponible ficticio: ${money(Math.max(0, availableBalance()), 4)} USDT`;
  }
  function openSheet(side = state.side) {
    setSide(side);
    const symbol = currentSymbol(), selector = $('clDemoSymbol');
    selector.value = symbol;
    $('clTradeContext').textContent = `${symbol} · Precio ${formatPrice(currentPrice())} · operación ficticia local`;
    state.action = 'open'; state.uiTab = 'trade';
    form.querySelectorAll('[data-demo-action]').forEach(button => button.classList.toggle('active', button.dataset.demoAction === 'open'));
    showTab('trade'); syncTradeSettings();
    sheet.hidden = false; document.body.classList.add('cl-trade-sheet-open');
    renderAccount(); updateEstimate();
  }
  function closeSheet() { sheet.hidden = true; document.body.classList.remove('cl-trade-sheet-open'); }
  function setSide(side) {
    state.side = side === 'SHORT' ? 'SHORT' : 'LONG';
    $('clDemoDirection').value = state.side;
    $('clTradeSheetTitle').textContent = 'Trade';
    updateEstimate(); drawTradeLines();
  }
  dock.addEventListener('click', event => { const button = event.target.closest('[data-trade-side]'); if (button) openSheet(button.dataset.tradeSide); if (event.target.closest('#clTradeDockCost')) { openSheet(); setTimeout(() => $('clDemoCost').focus(), 150); } });
  sheet.querySelector('.cl-trade-sheet__close').addEventListener('click', closeSheet);
  sheet.addEventListener('click', event => { if (event.target === sheet) closeSheet(); });
  const sheetPanel = sheet.querySelector('.cl-trade-sheet__panel'), sheetHandle = sheet.querySelector('.cl-trade-sheet__handle');
  let sheetTouchY = null;
  sheetHandle.addEventListener('pointerdown', event => { sheetTouchY = event.clientY; sheetHandle.setPointerCapture?.(event.pointerId); });
  sheetHandle.addEventListener('pointerup', event => {
    if (sheetTouchY === null) return;
    const delta = event.clientY - sheetTouchY; sheetTouchY = null;
    if (delta < -35) sheetPanel.classList.add('is-expanded');
    else if (delta > 45) { if (sheetPanel.classList.contains('is-expanded')) sheetPanel.classList.remove('is-expanded'); else closeSheet(); }
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !sheet.hidden) closeSheet(); });
  sheet.querySelectorAll('[data-trade-tab]').forEach(button => button.addEventListener('click', () => showTab(button.dataset.tradeTab)));
  form.querySelectorAll('[data-demo-action]').forEach(button => button.addEventListener('click', () => {
    state.action = button.dataset.demoAction;
    form.querySelectorAll('[data-demo-action]').forEach(item => item.classList.toggle('active', item === button));
    if (state.action === 'close') showTab('positions'); else showTab('trade');
  }));
  $('clDemoTypeToggle').addEventListener('click', () => {
    const limit = $('clDemoType').value !== 'LIMIT'; $('clDemoType').value = limit ? 'LIMIT' : 'MARKET';
    $('clDemoTypeToggle').textContent = limit ? 'Límite' : 'Mercado';
    $('clDemoPriceWrap').hidden = !limit; $('clDemoMarketPrice').hidden = limit;
    $('clDemoPrice').required = limit; $('clDemoPrice').disabled = !limit;
    if (limit && !Number($('clDemoPrice').value)) $('clDemoPrice').value = String(currentPrice() || '');
    updateEstimate();
  });
  $('clDemoMarginToggle').addEventListener('click', () => {
    state.orderPrefs.marginMode = state.orderPrefs.marginMode === 'ISOLATED' ? 'CROSSED' : 'ISOLATED';
    saveOrderPrefs(); syncTradeSettings();
  });
  $('clDemoLeverageOpen').addEventListener('click', () => { updateLeverageModal(); $('clLeverageModal').hidden = false; });
  $('clLeverageRange').addEventListener('input', () => { state.orderPrefs.leverage = Number($('clLeverageRange').value); updateLeverageModal(); });
  sheet.querySelectorAll('[data-leverage-preset]').forEach(button => button.addEventListener('click', () => { state.orderPrefs.leverage = Number(button.dataset.leveragePreset); updateLeverageModal(); }));
  sheet.querySelectorAll('[data-leverage-step]').forEach(button => button.addEventListener('click', () => { state.orderPrefs.leverage = clamp(state.orderPrefs.leverage + Number(button.dataset.leverageStep), 1, 150); updateLeverageModal(); }));
  $('clLeverageApplyAll').addEventListener('change', () => { state.orderPrefs.applyAll = $('clLeverageApplyAll').checked; saveOrderPrefs(); });
  $('clLeverageConfirm').addEventListener('click', () => { state.orderPrefs.leverage = clamp(Number($('clLeverageRange').value), 1, 150); saveOrderPrefs(); syncTradeSettings(); $('clLeverageModal').hidden = true; updateEstimate(); });
  $('symbol')?.addEventListener('change', () => {
    const saved = readOrderPrefs(); state.orderPrefs = saved; syncTradeSettings(); updateEstimate(); drawTradeLines();
  });
  $('clDemoAddFunds').addEventListener('click', () => {
    const amount = Number(prompt('Agregar saldo ficticio en USDT:'));
    if (!(amount > 0 && amount <= 10000000)) return;
    state.account.balance += amount; save(); renderAccount(); updateEstimate();
  });
  $('clDemoAllocation').addEventListener('input', () => {
    $('clDemoCost').value = (availableBalance() * Number($('clDemoAllocation').value) / 100).toFixed(2);
    updateEstimate();
  });
  $('clDemoCost').addEventListener('input', () => {
    const available = availableBalance();
    $('clDemoAllocation').value = available > 0 ? String(clamp(Number($('clDemoCost').value) / available * 100, 0, 100)) : '0';
    updateEstimate();
  });
  function updateScreen(screen) { state.screen = screen || 'markets'; dock.hidden = state.screen !== 'charts'; chartMark.hidden = state.screen !== 'charts'; if (dock.hidden) { closeSheet(); state.markMode = false; chartMark.setAttribute('aria-pressed', 'false'); } }
  window.addEventListener('cryptolexuz:screen-change', event => updateScreen(event.detail?.screen));
  updateScreen(document.querySelector('[data-cl-screen].cl-active')?.dataset.clScreen || 'markets');

  let crosshair = null, markTimer = 0;
  function ensureCrosshair() {
    if (crosshair?.isConnected) return crosshair;
    crosshair = document.createElement('div'); crosshair.className = 'cl-chart-crosshair'; crosshair.hidden = true;
    crosshair.innerHTML = '<i class="cl-chart-crosshair__h"></i><i class="cl-chart-crosshair__v"></i><span class="cl-chart-crosshair__price"></span><button class="cl-chart-crosshair__plus" type="button" aria-label="Abrir operación ficticia en este precio">+</button>';
    chart.append(crosshair);
    const plus = crosshair.querySelector('button');
    plus.addEventListener('pointerdown', event => event.stopPropagation());
    plus.addEventListener('click', event => {
      event.stopPropagation();
      if (!state.point) return;
      $('clDemoType').value = 'LIMIT'; $('clDemoType').dispatchEvent(new Event('change', { bubbles: true }));
      $('clDemoPrice').value = String(Number(state.point.price.toPrecision(10)));
      $('clDemoPrice').dispatchEvent(new Event('input', { bubbles: true }));
      openSheet(state.side);
    });
    return crosshair;
  }
  function showMarkedPoint(x, y) {
    const layer = ensureCrosshair(), width = chart.clientWidth, height = chart.clientHeight;
    if (!width || !height) return;
    x = clamp(x, 0, width); y = clamp(y, 0, height);
    const price = priceAt(y); if (!(Number.isFinite(price) && price > 0)) return;
    state.point = { x, y, price }; layer.hidden = false;
    layer.querySelector('.cl-chart-crosshair__h').style.top = `${y}px`;
    layer.querySelector('.cl-chart-crosshair__v').style.left = `${x}px`;
    layer.querySelector('.cl-chart-crosshair__price').style.top = `${y}px`;
    layer.querySelector('.cl-chart-crosshair__price').textContent = formatPrice(price);
    const plus = layer.querySelector('.cl-chart-crosshair__plus'); plus.style.left = `${x}px`; plus.style.top = `${y}px`;
    $('clDemoType').value = 'LIMIT'; $('clDemoType').dispatchEvent(new Event('change', { bubbles: true }));
    $('clDemoPrice').value = String(Number(price.toPrecision(10)));
    $('clDemoPrice').dispatchEvent(new Event('input', { bubbles: true }));
    chartMark.textContent = '✓ Precio marcado'; chartMark.setAttribute('aria-pressed', 'false');
    $('clDemoStatus').textContent = `Entrada ficticia marcada en ${formatPrice(price)}. Pulsa el «+» pequeño para preparar la orden.`;
    clearTimeout(markTimer); markTimer = setTimeout(() => { if (crosshair) crosshair.hidden = true; state.point = null; chartMark.textContent = '＋ Marcar entrada'; }, 12000);
  }
  chartMark.hidden = true;
  chartMark.addEventListener('click', () => {
    state.markMode = !state.markMode; chartMark.setAttribute('aria-pressed', String(state.markMode));
    chartMark.textContent = state.markMode ? 'Toca el gráfico…' : '＋ Marcar entrada';
    if (!state.markMode) $('clDemoStatus').textContent = 'Marcado cancelado. Puedes mover la gráfica normalmente.';
  });
  chart.addEventListener('pointerdown', event => {
    if (event.target.closest?.('.cl-chart-crosshair__plus')) return;
    if (state.markMode) {
      const rect = chart.getBoundingClientRect();
      state.markMode = false;
      showMarkedPoint(event.clientX - rect.left, event.clientY - rect.top);
      event.preventDefault(); event.stopPropagation(); event.stopImmediatePropagation();
      return;
    }
    if (crosshair && !crosshair.hidden) { crosshair.hidden = true; state.point = null; clearTimeout(markTimer); chartMark.textContent = '＋ Marcar entrada'; }
  }, true);

  function clearTradeLines() { chart.querySelectorAll('.cl-chart-trade-line,.cl-chart-current-price').forEach(line => line.remove()); }
  function addTradeLine(kind, label, price, leftMeta = null) {
    if (!(Number.isFinite(price) && price > 0)) return;
    let y; try { y = state.candle?.priceToCoordinate?.(price); } catch {}
    if (!Number.isFinite(y)) return;
    const line = document.createElement('div'); line.className = `cl-chart-trade-line cl-chart-trade-line--${kind}`; line.style.top = `${y}px`;
    if (leftMeta) {
      const pnl = document.createElement('span'); pnl.className = `cl-chart-line-pnl ${leftMeta.positive ? 'positive' : 'negative'}`; pnl.textContent = leftMeta.pnl;
      const qty = document.createElement('span'); qty.className = `cl-chart-line-qty cl-chart-line-qty--${leftMeta.side.toLowerCase()}`; qty.textContent = leftMeta.quantity;
      const left = document.createElement('span'); left.className = 'cl-chart-line-left'; left.append(pnl, qty); line.append(left);
    }
    const tag = document.createElement('span'); tag.className = 'cl-chart-line-right'; tag.textContent = `${label} · ${formatPrice(price)}`; line.append(tag); chart.append(line);
  }
  const nativePriceLabels = new WeakMap();
  function syncNativePriceLabel(series, customVisible) {
    if (!series?.applyOptions) return;
    try {
      let pref = nativePriceLabels.get(series);
      if (!pref) {
        const original = series.options?.().lastValueVisible !== false;
        pref = {original, applied:original};
        nativePriceLabels.set(series, pref);
      }
      const show = customVisible ? false : pref.original;
      if (show !== pref.applied) {
        series.applyOptions({lastValueVisible:show});
        pref.applied = show;
      }
    } catch {}
  }
  function addCurrentPriceLine(price) {
    if (!(Number.isFinite(price) && price > 0)) return false;
    let y; try { y = state.candle?.priceToCoordinate?.(price); } catch {}
    if (!Number.isFinite(y)) return false;
    const line = document.createElement('div'); line.className = 'cl-chart-current-price'; line.style.top = `${y}px`;
    const paneHeight = chart.clientHeight - (state.chartApi?.timeScale?.().height?.() || 0);
    const showTag = y >= 13 && y <= paneHeight - 6;
    if (showTag) {
      const tag = document.createElement('span'); tag.textContent = formatPrice(price); line.append(tag);
    }
    chart.append(line);
    return showTag;
  }
  // Las líneas de liquidación pertenecen a la serie y siguen su escala al mover el gráfico.
  const liquidationLines = new Map();
  let scaleSeries = null;
  const fitLiquidation = document.createElement('button');
  fitLiquidation.type = 'button';
  fitLiquidation.className = 'cl-fit-liquidation';
  fitLiquidation.hidden = true;
  chart.append(fitLiquidation);
  fitLiquidation.addEventListener('click', () => {
    state.candle?.priceScale().applyOptions({autoScale: true});
  });
  function syncLiquidations(symbol) {
    const series = state.candle;
    if (!series) return;
    if (series !== scaleSeries) {
      if (scaleSeries) for (const item of liquidationLines.values()) scaleSeries.removePriceLine(item.line);
      liquidationLines.clear();
      scaleSeries = series;
      series.applyOptions({autoscaleInfoProvider: original => {
        const base = original();
        if (!base?.priceRange) return base;
        let {minValue, maxValue} = base.priceRange;
        for (const item of liquidationLines.values()) {
          minValue = Math.min(minValue, item.price);
          maxValue = Math.max(maxValue, item.price);
        }
        return {...base, priceRange: {minValue, maxValue}};
      }});
    }
    const active = new Set();
    for (const pos of state.account.positions) {
      const price = Number(pos.liquidation);
      if (pos.symbol !== symbol || !Number.isFinite(price) || price <= 0) continue;
      active.add(pos.id);
      const previous = liquidationLines.get(pos.id);
      if (previous?.price === price) continue;
      if (previous) series.removePriceLine(previous.line);
      const line = series.createPriceLine({price, color:'#ffe15a', lineWidth:2, lineStyle:2,
        axisLabelVisible:true, title:pos.side === 'SHORT' ? 'Short Liq.' : 'Long Liq.'});
      liquidationLines.set(pos.id, {price, line});
    }
    for (const [id, item] of liquidationLines) if (!active.has(id)) {
      series.removePriceLine(item.line);
      liquidationLines.delete(id);
    }
    fitLiquidation.hidden = active.size === 0;
    fitLiquidation.textContent = 'Ver liquidación';
  }
  function drawTradeLines() {
    clearTradeLines();
    const symbol = currentSymbol();
    syncLiquidations(symbol);
    state.account.positions.filter(p => p.symbol === symbol).forEach(p => {
      const pnlPercent = p.margin ? p.unrealized / p.margin * 100 : 0;
      const pnlText = `${pnlPercent >= 0 ? '+' : ''}${money(pnlPercent, 2)}%`;
      addTradeLine(p.side === 'LONG' ? 'long' : 'short', `${p.side} ENTRADA`, p.entry,
        { pnl: pnlText, quantity: p.quantity, positive: pnlPercent >= 0, side: p.side });
      if (p.tp) addTradeLine('tp', 'TP', p.tp);
      if (p.sl) addTradeLine('sl', 'SL', p.sl);
    });
    syncNativePriceLabel(state.candle, addCurrentPriceLine(currentPrice()));
  }
  function updateEstimate() {
    const entry = Number($('clDemoType')?.value === 'LIMIT' ? $('clDemoPrice')?.value : currentPrice());
    const leverage = Number($('clDemoLeverage')?.value) || 1;
    const cost = Math.max(0, Number($('clDemoCost')?.value) || 0);
    const margin = cost, notional = cost * leverage, qty = entry > 0 ? notional / entry : 0;
    $('clDemoQuantity').value = String(qty);
    const tpPct = Number($('clDemoTpPercent')?.value) || 0, slPct = Number($('clDemoSlPercent')?.value) || 0;
    const output = $('clDemoEstimate'); if (!output) return;
    const up = state.side === 'LONG' ? '↑' : '↓', down = state.side === 'LONG' ? '↓' : '↑';
    output.innerHTML = `<div><small>Exposición ficticia · ${leverage}×</small><strong>${money(notional)} USDT</strong></div><div><small>Cantidad estimada</small><strong>${money(qty, 6)}</strong></div><div><small>Subida favorable a TP</small><strong>${up} ${money(tpPct, 2)}% · +${money(notional * tpPct / 100)} USDT</strong></div><div><small>Movimiento adverso a SL</small><strong>${down} ${money(slPct, 2)}% · −${money(notional * slPct / 100)} USDT</strong></div>`;
    $('clDemoAvailable').textContent = `${money(availableBalance(), 4)} USDT`;
    $('clTradeDockCostValue').textContent = money(cost, 2);
    const remaining = availableBalance();
    $('clDemoAllocation').value = remaining > 0 ? String(clamp(cost / remaining * 100, 0, 100)) : '0';
  }
  form.addEventListener('input', () => { updateEstimate(); drawTradeLines(); });
  form.addEventListener('change', () => { updateEstimate(); drawTradeLines(); });
  $('clDemoType').addEventListener('change', () => {
    const limit = $('clDemoType').value === 'LIMIT';
    $('clDemoTypeToggle').textContent = limit ? 'Límite' : 'Mercado';
    $('clDemoPriceWrap').hidden = !limit; $('clDemoMarketPrice').hidden = limit;
    $('clDemoPrice').required = limit; $('clDemoPrice').disabled = !limit;
    updateEstimate();
  });

  function pushHistory(entry) { state.account.history.unshift({ id: entry.id || `paper-${Date.now()}`, ...entry, time: Date.now() }); state.account.history = state.account.history.slice(0, 500); }
  function createPosition(order, entry, openedAt = Date.now()) {
    const sign = sideSign(order.side), notional = order.quantity * entry;
    return { id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, symbol: order.symbol, side: order.side,
      entry, mark: entry, quantity: order.quantity, leverage: order.leverage, margin: notional / order.leverage,
      liquidation: liquidationPrice(entry, order.side, order.leverage),
      tp: order.tpPercent ? entry * (1 + sign * order.tpPercent / 100) : null,
      sl: order.slPercent ? entry * (1 - sign * order.slPercent / 100) : null,
      openedAt, unrealized: 0, marginMode: order.marginMode };
  }
  function renderAccount() {
    const balance = $('clDemoBalance'), status = accountStatus, list = $('clDemoAccountList');
    if (!balance || !list) return;
    balance.textContent = `${money(availableBalance(), 4)} USDT disponibles · ${money(usedMargin(), 4)} USDT de margen ficticio`;
    const openPnl = state.account.positions.reduce((sum, p) => sum + Number(p.unrealized || 0), 0);
    const totalPnl = openPnl + state.account.realized;
    $('clDemoRealized').textContent = `${totalPnl >= 0 ? '+' : ''}${money(totalPnl, 4)} USDT`;
    $('clTradePositionCount').textContent = state.account.positions.length;
    $('clTradeOrderCount').textContent = state.account.pending.length;
    $('clDemoCloseAll').hidden = state.account.positions.length === 0;
    const tab = document.querySelector('[data-demo-account-tab][aria-selected="true"]')?.dataset.demoAccountTab || 'positions';
    list.replaceChildren();
    const rowsToShow = tab === 'positions' ? state.account.positions : tab === 'orders' ? state.account.pending : state.account.history;
    if (!rowsToShow.length) list.textContent = tab === 'positions' ? 'No hay posiciones abiertas en esta simulación.' : tab === 'orders' ? 'No hay órdenes de activación pendientes.' : 'Todavía no hay operaciones en el historial.';
    for (const item of rowsToShow.slice(0, 50)) {
      const card = document.createElement('article'); card.className = 'cl-demo-record';
      const head = document.createElement('div'); head.className = 'cl-demo-record__head';
      const title = document.createElement('span'); title.textContent = `${item.symbol} · ${item.side || item.direction || ''}`;
      const badge = document.createElement('span'); badge.textContent = tab === 'positions' ? (item.side === 'LONG' ? 'Long' : 'Short') : tab === 'orders' ? 'ACTIVA' : item.outcome || 'CERRADA';
      head.append(title, badge); card.append(head);
      const metrics = document.createElement('div'); metrics.className = 'cl-demo-record__metrics';
      let fields;
      if (tab === 'positions') fields = [['Posición', item.quantity], ['Margen', `${money(item.margin, 4)} USDT`], ['Precio de entrada', item.entry], ['Precio de marca', item.mark], ['Precio de liq. estimado', item.liquidation], ['Apalancamiento', `${item.leverage}×`], ['TP', item.tp], ['SL', item.sl]];
      else if (tab === 'orders') fields = [['Precio de activación', item.entry], ['Cantidad', item.quantity], ['Margen reservado', `${money(item.margin, 4)} USDT`], ['Apalancamiento', `${item.leverage}×`], ['Creada', new Date(item.createdAt).toLocaleString('es-MX')]];
      else fields = [['Entrada', item.entry], ['Salida', item.exit], ['Cantidad', item.quantity], ['PnL ficticio', item.pnl], ['Cierre', new Date(item.time).toLocaleString('es-MX')]];
      for (const [label, value] of fields) { const cell = document.createElement('span'); cell.textContent = `${label}: ${value == null ? '—' : typeof value === 'string' && value.endsWith('×') ? value : typeof value === 'string' && value.endsWith('USDT') ? value : money(value)}`; metrics.append(cell); }
      card.append(metrics);
      if (tab === 'positions') {
        const pnl = document.createElement('strong'); pnl.className = `cl-demo-record__pnl ${item.unrealized >= 0 ? 'positive' : 'negative'}`;
        const pct = item.margin ? item.unrealized / item.margin * 100 : 0;
        pnl.textContent = `PnL (USDT) ${item.unrealized >= 0 ? '+' : ''}${money(item.unrealized, 4)} (${money(pct, 2)}%)`; card.append(pnl);
        const close = document.createElement('button'); close.type = 'button'; close.dataset.paperClose = item.id; close.textContent = 'Cerrar'; card.append(close);
      }
      if (tab === 'orders') { const cancel = document.createElement('button'); cancel.type = 'button'; cancel.dataset.paperCancel = item.id; cancel.textContent = 'Cancelar'; card.append(cancel); }
      list.append(card);
    }
    if (status) status.textContent = 'Simulación local · las operaciones no salen de este dispositivo.';
    save(); updateEstimate(); drawTradeLines();
  }
  document.querySelectorAll('[data-demo-account-tab]').forEach(button => button.addEventListener('click', () => {
    document.querySelectorAll('[data-demo-account-tab]').forEach(tab => tab.setAttribute('aria-selected', String(tab === button)));
    state.uiTab = button.dataset.demoAccountTab;
    form.hidden = true; accountPanel.hidden = false;
    sheet.querySelectorAll('[data-trade-tab]').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.tradeTab === state.uiTab)));
    renderAccount();
  }));
  $('clDemoAccountReset').addEventListener('click', () => {
    if (!confirm('¿Reiniciar el saldo, las posiciones y el historial ficticios?')) return;
    state.account = { balance: START_BALANCE, realized: 0, positions: [], pending: [], history: [] };
    save(); renderAccount(); if (result) result.textContent = 'Simulación ficticia reiniciada con 10,000 USDT.';
  });
  accountPanel.addEventListener('click', event => {
    const close = event.target.closest('[data-paper-close]'), cancel = event.target.closest('[data-paper-cancel]');
    if (close) {
      const position = state.account.positions.find(item => item.id === close.dataset.paperClose); if (!position) return;
      const exit = Number(position.mark || currentPrice() || position.entry);
      finishPosition(position, exit, 'Cierre manual ficticio'); renderAccount();
    }
    if (cancel) {
      const index = state.account.pending.findIndex(item => item.id === cancel.dataset.paperCancel); if (index < 0) return;
      const order = state.account.pending.splice(index, 1)[0]; pushHistory({ ...order, entry: order.entry, exit: null, pnl: 0, outcome: 'CANCELADA' }); renderAccount();
    }
  });
  $('clDemoCloseAll').addEventListener('click', () => {
    const positions = state.account.positions.filter(p => p.symbol === currentSymbol());
    if (!positions.length || !confirm(`¿Cerrar ${positions.length} posición(es) ficticia(s) de ${currentSymbol()}?`)) return;
    for (const position of [...positions]) finishPosition(position, Number(position.mark || currentPrice() || position.entry), 'Cierre total ficticio');
    renderAccount();
  });
  function finishPosition(position, exit, outcome) {
    const index = state.account.positions.findIndex(item => item.id === position.id); if (index < 0) return;
    const pnl = position.quantity * (exit - position.entry) * sideSign(position.side);
    state.account.realized += pnl; state.account.positions.splice(index, 1);
    pushHistory({ symbol: position.symbol, side: position.side, quantity: position.quantity, entry: position.entry, exit, pnl, outcome, leverage: position.leverage });
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const submittedSide = event.submitter?.dataset.demoSide;
    if (submittedSide) setSide(submittedSide);
    const type = $('clDemoType').value, symbol = $('clDemoSymbol').value;
    const entry = Number(type === 'LIMIT' ? $('clDemoPrice').value : currentPrice());
    const cost = Number($('clDemoCost').value), leverage = Number($('clDemoLeverage').value);
    const order = { symbol, side: state.side, type, quantity: entry > 0 ? cost * leverage / entry : 0, leverage, cost,
      marginMode: $('clDemoMarginMode').value, tpPercent: $('clDemoTpEnabled').checked ? Number($('clDemoTpPercent').value) : 0,
      slPercent: $('clDemoSlEnabled').checked ? Number($('clDemoSlPercent').value) : 0 };
    if (!(cost > 0 && order.quantity > 0 && entry > 0 && order.leverage >= 1 && order.leverage <= 150)) { result.textContent = 'Revisa costo, apalancamiento y precio de entrada.'; return; }
    if ((order.tpPercent && !(order.tpPercent >= .1 && order.tpPercent <= 100)) || (order.slPercent && !(order.slPercent >= .1 && order.slPercent <= 100))) { result.textContent = 'TP y SL deben estar entre 0.1% y 100%.'; return; }
    const neededMargin = cost; order.margin = neededMargin;
    if (neededMargin > availableBalance()) { result.textContent = 'Saldo ficticio insuficiente para ese margen.'; return; }
    const description = `${order.type === 'MARKET' ? 'Mercado' : 'Límite'} ${order.side} · ${order.symbol} · exposición ${money(order.quantity * entry)} USDT · entrada ${formatPrice(entry)} · costo/margen ${money(neededMargin)} USDT · ${order.leverage}× · TP ${order.tpPercent || 0}% · SL ${order.slPercent || 0}%. Solo simulación local. ¿Continuar?`;
    if (!confirm(description)) return;
    if (type === 'LIMIT') {
      state.account.pending.unshift({ ...order, id: `o-${Date.now()}`, entry, createdAt: Date.now() });
      result.textContent = 'Orden límite ficticia guardada. Se activará si el precio de la gráfica alcanza la entrada.';
    } else {
      const position = createPosition(order, entry); state.account.positions.unshift(position);
      pushHistory({ symbol, side: order.side, quantity: order.quantity, entry, exit: null, pnl: 0, outcome: 'ABIERTA', leverage: order.leverage });
      result.textContent = `Operación ficticia ${order.side} abierta a ${formatPrice(entry)}. No se envió ninguna orden.`;
    }
    save(); renderAccount();
  });

  function updateFromCandles(event) {
    const selection = event.detail?.selection || window.CryptolexuzChart?.getSelection?.();
    const symbol = selection?.symbol || currentSymbol(), data = event.detail?.rows || rows();
    const bar = data.at(-1); if (!bar || !(bar.close > 0)) return;
    for (const order of [...state.account.pending]) {
      if (order.symbol !== symbol || bar.low > order.entry || bar.high < order.entry) continue;
      const index = state.account.pending.findIndex(item => item.id === order.id); if (index >= 0) state.account.pending.splice(index, 1);
      const position = createPosition(order, order.entry, bar.time * 1000); state.account.positions.unshift(position);
      pushHistory({ symbol: order.symbol, side: order.side, quantity: order.quantity, entry: order.entry, exit: null, pnl: 0, outcome: 'LÍMITE ACTIVADA', leverage: order.leverage });
    }
    let changed = false;
    for (const position of [...state.account.positions]) {
      if (position.symbol !== symbol) continue;
      position.mark = bar.close; position.unrealized = position.quantity * (bar.close - position.entry) * sideSign(position.side); changed = true;
      const hitSL = position.sl && (position.side === 'LONG' ? bar.low <= position.sl : bar.high >= position.sl);
      const hitTP = position.tp && (position.side === 'LONG' ? bar.high >= position.tp : bar.low <= position.tp);
      const hitLiquidation = position.side === 'LONG' ? bar.low <= position.liquidation : bar.high >= position.liquidation;
      if (hitLiquidation) finishPosition(position, position.liquidation, 'LIQUIDACIÓN ficticia estimada');
      else if (hitSL && hitTP) finishPosition(position, position.sl, 'TP y SL tocaron la misma vela; cierre ficticio conservador por SL');
      else if (hitSL) finishPosition(position, position.sl, 'STOP ficticio');
      else if (hitTP) finishPosition(position, position.tp, 'TP ficticio');
    }
    if (changed || state.account.pending.length) renderAccount(); else drawTradeLines();
  }
  window.addEventListener('cryptolexuz:chart-ready', event => attachChart(event.detail));
  window.addEventListener('cryptolexuz:candles-updated', event => { if (event.detail?.chart) attachChart(event.detail); updateFromCandles(event); });
  function attachChart(api) {
    state.chartApi = api?.chart || api?.chartApi || window.CryptolexuzChart?.chart;
    const nextCandle = api?.candle || api?.candleSeries || window.CryptolexuzChart?.candle;
    if (state.candle !== nextCandle) syncNativePriceLabel(state.candle, false);
    state.candle = nextCandle;
    updateEstimate(); drawTradeLines();
  }
  if (window.CryptolexuzChart) attachChart(window.CryptolexuzChart);
  form.addEventListener('change', () => {
    const symbol = $('clDemoSymbol').value;
    if ([...$('symbol').options].some(option => option.value === symbol) && $('symbol').value !== symbol) {
      $('symbol').value = symbol; $('symbol').dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  window.addEventListener('resize', drawTradeLines);
  window.CryptolexuzDemoTrading = { open: openSheet, close: closeSheet, getMarkedPrice: () => state.point?.price ?? null, mode: 'local-paper', version: '3.0.0' };
  renderAccount(); updateEstimate();
})();
