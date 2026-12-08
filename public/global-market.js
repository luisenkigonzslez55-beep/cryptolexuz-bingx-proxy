/* CRYPTOLEXUZ — Dominancia y capitalización global V8
   Panel independiente para BTC.D, USDT.D, TOTAL2 y TOTAL3.
   No ejecuta órdenes ni genera señales.
*/
(() => {
  'use strict';
  if (window.__CL_GLOBAL_MARKET_V8__) return;
  window.__CL_GLOBAL_MARKET_V8__ = true;

  const METRICS = {
    btcDominance: { label: 'BTC.D', short: 'Dominancia BTC', color: '#f3a712', unit: 'percent' },
    usdtDominance: { label: 'USDT.D', short: 'Dominancia USDT', color: '#26a17b', unit: 'percent' },
    total2: { label: 'TOTAL2', short: 'Mercado sin BTC', color: '#36c5ff', unit: 'usd' },
    total3: { label: 'TOTAL3', short: 'Mercado sin BTC y ETH', color: '#bb52ff', unit: 'usd' }
  };
  const KEY = 'cryptolexuz-global-market-ui-v1';
  const $ = id => document.getElementById(id);
  let panel, chartHost, status, metricSelect, daysSelect, chart, series, resizeObserver, marketList;
  let latestBusy = false, historyBusy = false, lastHistoryKey = '';

  function styles() {
    if ($('clGlobalMarketStyles')) return;
    const style = document.createElement('style');
    style.id = 'clGlobalMarketStyles';
    style.textContent = `
      .cl-global-market{margin:10px 0 14px;border:1px solid #34394a;border-radius:14px;background:rgba(12,15,25,.9);overflow:hidden;color:#e8eaf3}
      .cl-global-market>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 15px;font:600 14px system-ui}
      .cl-global-market>summary::-webkit-details-marker{display:none}
      .cl-global-market>summary:after{content:'Ver más';color:#d7b4ff;font:600 11px system-ui;white-space:nowrap}
      .cl-global-market[open]>summary:after{content:'Ver menos'}
      .cl-global-source{font:11px system-ui;color:#a8afc2;margin-left:auto}
      .cl-global-body{padding:0 12px 13px}
      .cl-global-note{margin:2px 2px 11px;color:#aeb5c7;font:12px/1.45 system-ui}
      .cl-global-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 12px}
      .cl-global-card{min-width:0;padding:10px 11px;border:1px solid #292f40;border-radius:10px;background:#151b29}
      .cl-global-card small{display:block;color:#929aad;font:11px system-ui;margin-bottom:5px}
      .cl-global-card strong{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#f2f3f7;font:600 15px system-ui}
      .cl-global-controls{display:flex;gap:8px;margin:0 0 8px}
      .cl-global-controls label{flex:1;min-width:0;color:#9fa8bb;font:11px system-ui}
      .cl-global-controls select{display:block;width:100%;height:38px;margin-top:4px;padding:0 8px;border:1px solid #394158;border-radius:8px;background:#111725;color:#edf0f8;font-size:12px}
      .cl-global-chart{width:100%;height:230px;min-height:190px;background:#05070b;border-radius:9px;overflow:hidden}
      .cl-global-status{min-height:18px;margin:7px 2px 0;color:#aeb5c7;font:11px/1.4 system-ui}
      .cl-global-status.is-error{color:#ff8197}
      .cl-global-credit{display:block;margin:5px 2px 0;color:#8e97aa;font:10px system-ui}
      .cl-global-credit a{color:#c99aff}
      .cl-global-list{margin:20px 0 8px;border-top:1px solid #303443;padding-top:14px}
      .cl-global-list h2{margin:0 0 4px;color:#edf0f7;font:650 16px system-ui}
      .cl-global-list>p{margin:0 0 8px;color:#929aad;font:11px/1.4 system-ui}
      .cl-global-list-head,.cl-global-market-row{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(0,1fr) 82px;align-items:center;gap:7px}
      .cl-global-list-head{padding:8px 4px;color:#858995;font:10px system-ui}
      .cl-global-market-row{width:100%;min-height:62px;padding:9px 4px;border:0;border-bottom:1px solid rgba(37,38,48,.8);background:transparent;color:#fff;text-align:left;cursor:pointer}
      .cl-global-market-row:active{background:rgba(29,29,39,.55)}
      .cl-global-market-name{display:flex;align-items:center;gap:8px;min-width:0}
      .cl-global-market-icon{flex:none;display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:rgba(41,43,53,.75);color:#d5adff;font-size:12px;font-weight:700}
      .cl-global-market-label{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis}
      .cl-global-market-label strong{display:block;overflow:hidden;font-size:12px;text-overflow:ellipsis;white-space:nowrap}
      .cl-global-market-label small{display:block;margin-top:4px;overflow:hidden;color:#929aad;font-size:10px;text-overflow:ellipsis;white-space:nowrap}
      .cl-global-market-value{min-width:0;text-align:right;font-size:13px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      .cl-global-market-kind{padding:7px 2px;border-radius:7px;background:#262035;color:#d8baff;text-align:center;font-size:10px}
      @media(max-width:390px){.cl-global-body{padding-right:9px;padding-left:9px}.cl-global-card{padding:8px}.cl-global-card strong{font-size:13px}.cl-global-chart{height:210px}}
    `;
    document.head.append(style);
  }

  function readPrefs() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; }
    catch { return {}; }
  }
  function savePrefs() {
    try { localStorage.setItem(KEY, JSON.stringify({ metric: metricSelect.value, days: daysSelect.value })); }
    catch { /* El panel sigue funcionando aunque el navegador bloquee el almacenamiento. */ }
  }
  function compactUSD(value) {
    if (!Number.isFinite(Number(value))) return '—';
    const n = Number(value), abs = Math.abs(n);
    if (abs >= 1e12) return '$' + (n / 1e12).toFixed(2) + ' T';
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + ' B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(2) + ' M';
    return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
  }
  function formatMetric(value, unit) {
    if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) return '—';
    return unit === 'percent' ? Number(value).toFixed(2) + '%' : compactUSD(value);
  }
  function setStatus(message, isError = false, id = 'clGlobalMarketStatus') {
    const target = $(id);
    if (!target) return;
    target.textContent = message || '';
    target.classList.toggle('is-error', isError);
  }
  async function json(url) {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
    let body;
    try { body = await response.json(); } catch { throw new Error('El servidor devolvió una respuesta no válida.'); }
    if (!response.ok || body?.ok === false) throw new Error(body?.error || `Error HTTP ${response.status}`);
    return body.data;
  }
  async function loadLatest() {
    if (latestBusy || !panel?.isConnected) return;
    latestBusy = true;
    try {
      const data = await json('/api/global-market/latest');
      try { localStorage.setItem(KEY + ':latest', JSON.stringify(data)); } catch {}
      showLatest(data, data.stale ? ' · dato guardado; proveedor temporalmente limitado' : '');
    } catch (error) {
      let cached = null;
      try { cached = JSON.parse(localStorage.getItem(KEY + ':latest') || 'null'); } catch {}
      if (cached && Number.isFinite(Number(cached.btcDominance)) && Number.isFinite(Number(cached.total2))) {
        showLatest(cached, ' · mostrando último dato guardado; no es una cotización en vivo');
      } else {
        setStatus(error.message || 'No se pudieron cargar los datos globales.', true);
        setStatus(error.message || 'No se pudieron cargar los datos globales.', true, 'clGlobalMarketListStatus');
      }
    } finally { latestBusy = false; }
  }
  function showLatest(data, notice = '') {
    const values = { btcDominance: data.btcDominance, usdtDominance: data.usdtDominance, total2: data.total2, total3: data.total3 };
    panel.querySelectorAll('[data-global-metric]').forEach(card => {
      const key = card.dataset.globalMetric;
      card.querySelector('strong').textContent = formatMetric(values[key], METRICS[key].unit);
    });
    marketList?.querySelectorAll('[data-global-market-key]').forEach(row => {
      const key = row.dataset.globalMarketKey, value = row.querySelector('.cl-global-market-value');
      if (value) value.textContent = formatMetric(values[key], METRICS[key].unit);
    });
    const stamp = data.updatedAt ? new Date(data.updatedAt) : null;
    const missing = [];
    if (data.usdtDominance == null || !Number.isFinite(Number(data.usdtDominance))) missing.push('USDT.D');
    if (data.total3 == null || !Number.isFinite(Number(data.total3))) missing.push('TOTAL3');
    const missingText = missing.length ? ' · proveedor sin dato para ' + missing.join(' y ') : '';
    const sourceText = 'Fuente: ' + (data.source || 'proveedor actual') + ' · actualizado: ' + (stamp && Number.isFinite(stamp.getTime()) ? stamp.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'hora no disponible') + ' · métricas informativas.' + notice + missingText;
    setStatus(sourceText, Boolean(notice));
    setStatus(sourceText, Boolean(notice), 'clGlobalMarketListStatus');
  }
  function ensureChart() {
    if (chart || !chartHost || !window.LightweightCharts?.createChart) return;
    const width = Math.max(260, chartHost.clientWidth || 320);
    chart = LightweightCharts.createChart(chartHost, {
      width, height: chartHost.clientHeight || 230,
      layout: { background: { type: 'solid', color: '#05070b' }, textColor: '#aeb5c7', fontFamily: 'system-ui' },
      grid: { vertLines: { color: '#171b24' }, horzLines: { color: '#171b24' } },
      rightPriceScale: { borderColor: '#303543', scaleMargins: { top: 0.12, bottom: 0.12 } },
      timeScale: { borderColor: '#303543', timeVisible: true, secondsVisible: false },
      crosshair: { mode: LightweightCharts.CrosshairMode?.Normal ?? 0 },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
    });
    resizeObserver = window.ResizeObserver ? new ResizeObserver(() => {
      if (chart && chartHost?.clientWidth) chart.applyOptions({ width: chartHost.clientWidth, height: chartHost.clientHeight || 230 });
    }) : null;
    resizeObserver?.observe(chartHost);
    window.addEventListener('resize', resizeChart, { passive: true });
  }
  function resizeChart() {
    if (chart && chartHost?.clientWidth) chart.applyOptions({ width: chartHost.clientWidth, height: chartHost.clientHeight || 230 });
  }
  function createMarketList() {
    const screen = $('clScreenMarkets'), anchor = $('clMarketListStatus');
    if (!screen || !anchor || $('clGlobalMarketList')) return;
    marketList = document.createElement('section');
    marketList.id = 'clGlobalMarketList';
    marketList.className = 'cl-global-list';
    marketList.innerHTML = `
      <h2>Dominancia y capitalización global</h2>
      <p>Datos informativos del mercado cripto; no son pares negociables de BingX. Toca una fila para abrir su gráfica.</p>
      <div class="cl-global-list-head"><span>Indicador</span><span style="text-align:right">Valor actual</span><span style="text-align:center">Tipo</span></div>
      <div id="clGlobalMarketRows"></div>
      <p id="clGlobalMarketListStatus" class="cl-global-status" role="status" aria-live="polite">Consultando fuentes actuales…</p>`;
    const rowsHost = marketList.querySelector('#clGlobalMarketRows');
    for (const [key, metric] of Object.entries(METRICS)) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'cl-global-market-row';
      row.dataset.globalMarketKey = key;
      const name = document.createElement('span'); name.className = 'cl-global-market-name';
      const icon = document.createElement('span'); icon.className = 'cl-global-market-icon'; icon.textContent = key.endsWith('Dominance') ? '%' : 'Σ';
      const label = document.createElement('span'); label.className = 'cl-global-market-label';
      const title = document.createElement('strong'); title.textContent = metric.label;
      const detail = document.createElement('small'); detail.textContent = metric.short;
      label.append(title, detail); name.append(icon, label);
      const value = document.createElement('span'); value.className = 'cl-global-market-value'; value.textContent = '—';
      const kind = document.createElement('span'); kind.className = 'cl-global-market-kind'; kind.textContent = metric.unit === 'percent' ? 'Dominancia' : 'Capitalización';
      row.append(name, value, kind);
      row.setAttribute('aria-label', `Abrir gráfica ${metric.label}`);
      row.addEventListener('click', () => openMetric(key));
      rowsHost.append(row);
    }
    anchor.after(marketList);
    filterMarketList();
    window.addEventListener('cryptolexuz:markets-rendered', event => {
      const filter = event.detail?.filter || 'all';
      marketList.hidden = filter !== 'all';
      filterMarketList();
    });
    $('clMarketSearch')?.addEventListener('input', filterMarketList);
  }
  function filterMarketList() {
    if (!marketList) return;
    const search = ($('clMarketSearch')?.value || '').trim().toLowerCase();
    marketList.querySelectorAll('[data-global-market-key]').forEach(row => {
      const text = `${row.dataset.globalMarketKey} ${row.textContent}`.toLowerCase();
      row.hidden = Boolean(search) && !text.includes(search);
    });
    const hasRows = [...marketList.querySelectorAll('[data-global-market-key]')].some(row => !row.hidden);
    if (marketList.querySelector('.cl-global-list-empty')) marketList.querySelector('.cl-global-list-empty').remove();
    if (search && !hasRows) {
      const empty = document.createElement('p'); empty.className = 'cl-global-list-empty'; empty.textContent = 'No hay métricas globales que coincidan con la búsqueda.';
      marketList.append(empty);
    }
  }
  function openMetric(key) {
    if (!METRICS[key] || !metricSelect || !panel) return;
    metricSelect.value = key;
    savePrefs();
    lastHistoryKey = '';
    if (!panel.open) panel.open = true;
    window.CryptolexuzNavigation?.activateTab('charts');
    setTimeout(() => {
      loadLatest();
      loadHistory(true);
      panel.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 220);
  }
  async function loadHistory(force = false) {
    if (!panel?.open || historyBusy) return;
    const metric = metricSelect.value, days = daysSelect.value, requestKey = `${metric}:${days}`;
    if (!force && lastHistoryKey === requestKey && series) return;
    historyBusy = true;
    setStatus('Cargando histórico…', false, 'clGlobalHistoryStatus');
    try {
      const data = await json(`/api/global-market/history?days=${encodeURIComponent(days)}`);
      if (chartHost) chartHost.hidden = false;
      ensureChart();
      if (!chart) throw new Error('No está disponible el motor de gráficas.');
      if (series) { chart.removeSeries(series); series = null; }
      const config = METRICS[metric];
      series = chart.addLineSeries({
        color: config.color, lineWidth: 2,
        priceFormat: { type: 'custom', minMove: config.unit === 'percent' ? 0.01 : 1, formatter: value => formatMetric(value, config.unit) },
        lastValueVisible: true, priceLineVisible: true
      });
      const points = data.series?.[metric] || [];
      series.setData(points.filter(point => Number.isFinite(point.time) && Number.isFinite(point.value)).map(point => ({ time: point.time, value: point.value })));
      chart.timeScale().fitContent();
      lastHistoryKey = requestKey;
      setStatus(`${config.label} · ${data.days} días · resolución ${data.granularity}. CoinGecko no entrega velas para estas métricas; se muestran como línea.`, false, 'clGlobalHistoryStatus');
    } catch (error) {
      if (chartHost) chartHost.hidden = true;
      setStatus(error.message || 'No se pudo cargar el histórico.', true, 'clGlobalHistoryStatus');
    } finally { historyBusy = false; }
  }
  function createPanel() {
    const host = $('clGraphContent');
    if (!host || $('clGlobalMarketPanel')) return;
    styles();
    const prefs = readPrefs();
    panel = document.createElement('details');
    panel.id = 'clGlobalMarketPanel';
    panel.className = 'cl-global-market';
    panel.innerHTML = `
      <summary><span>Dominancia y capitalización</span><small class="cl-global-source">BTC.D · USDT.D · TOTAL2 · TOTAL3</small></summary>
      <div class="cl-global-body">
        <p class="cl-global-note">Vista global del mercado cripto. Las dominancias son porcentajes; TOTAL2 y TOTAL3 son capitalizaciones aproximadas, no pares negociables.</p>
        <div class="cl-global-cards">
          <div class="cl-global-card" data-global-metric="btcDominance"><small>BTC.D · Dominancia BTC</small><strong>—</strong></div>
          <div class="cl-global-card" data-global-metric="usdtDominance"><small>USDT.D · Dominancia USDT</small><strong>—</strong></div>
          <div class="cl-global-card" data-global-metric="total2"><small>TOTAL2 · Mercado sin BTC</small><strong>—</strong></div>
          <div class="cl-global-card" data-global-metric="total3"><small>TOTAL3 · Sin BTC ni ETH</small><strong>—</strong></div>
        </div>
        <p id="clGlobalMarketStatus" class="cl-global-status" role="status" aria-live="polite">Consultando fuentes actuales…</p>
        <div class="cl-global-controls">
          <label>Métrica<select id="clGlobalMetricSelect"><option value="btcDominance">BTC.D</option><option value="usdtDominance">USDT.D</option><option value="total2">TOTAL2</option><option value="total3">TOTAL3</option></select></label>
          <label>Período<select id="clGlobalDaysSelect"><option value="1">1 día</option><option value="7">7 días</option><option value="30">30 días</option><option value="90">90 días</option><option value="365">365 días</option></select></label>
        </div>
        <div id="clGlobalMetricChart" class="cl-global-chart" aria-label="Gráfica histórica de dominancia o capitalización" role="img"></div>
        <p id="clGlobalHistoryStatus" class="cl-global-status" role="status" aria-live="polite">Elige el período para consultar el histórico.</p>
        <small class="cl-global-credit">Datos actuales: <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer">CoinGecko</a> con respaldo de <a href="https://coinmarketcap.com/" target="_blank" rel="noopener noreferrer">CoinMarketCap</a>. El histórico depende de CoinGecko Pro. Contenido informativo; no es asesoramiento financiero.</small>
      </div>`;
    host.append(panel);
    createMarketList();
    chartHost = $('clGlobalMetricChart');
    if (chartHost) chartHost.hidden = true;
    status = $('clGlobalMarketStatus');
    metricSelect = $('clGlobalMetricSelect');
    daysSelect = $('clGlobalDaysSelect');
    if (METRICS[prefs.metric]) metricSelect.value = prefs.metric;
    if (['1', '7', '30', '90', '365'].includes(String(prefs.days))) daysSelect.value = String(prefs.days);
    metricSelect.addEventListener('change', () => { savePrefs(); lastHistoryKey = ''; loadHistory(true); });
    daysSelect.addEventListener('change', () => { savePrefs(); lastHistoryKey = ''; loadHistory(true); });
    panel.addEventListener('toggle', () => { if (panel.open) { loadLatest(); loadHistory(); } });
    loadLatest();
    setInterval(() => { if (!document.hidden && panel?.isConnected) loadLatest(); }, 10 * 60 * 1000);
  }
  function createStaticGlobalMarket() {
    const root = $('global-market');
    if (!root) return false;
    const chartHosts = {
      btcDominance: 'gm-chart-btc', usdtDominance: 'gm-chart-usdt',
      total2: 'gm-chart-total2', total3: 'gm-chart-total3'
    };
    const valueHosts = {
      btcDominance: 'gm-btc-dom', usdtDominance: 'gm-usdt-dom',
      total2: 'gm-total2', total3: 'gm-total3'
    };
    const charts = new Map();
    let selectedDays = '30', historyRequest = 0;
    const compactAxis = (value, unit) => {
      const n = Number(value);
      if (!Number.isFinite(n)) return '—';
      if (unit === 'percent') return n.toFixed(2) + '%';
      const abs = Math.abs(n);
      if (abs >= 1e12) return '$' + (n / 1e12).toFixed(2) + 'T';
      if (abs >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
      if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
      return '$' + n.toLocaleString('en-US', { maximumFractionDigits: 0 });
    };
    const palette = {
      btcDominance: '#bb52ff', usdtDominance: '#26a17b',
      total2: '#36c5ff', total3: '#ff9a35'
    };
    function styleStaticPanel() {
      if ($('clGlobalMarketV9Styles')) return;
      const style = document.createElement('style');
      style.id = 'clGlobalMarketV9Styles';
      style.textContent = `
        #global-market{width:min(100%,1100px);box-sizing:border-box;margin:18px auto 24px;padding:16px!important;color:#edf0f8}
        #global-market .gm-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0 0 12px}
        #global-market .gm-card{min-width:0;padding:11px;border:1px solid #292f40;border-radius:12px;background:#101522}
        #global-market .gm-card small{display:block;color:#9ba5bb;font-size:11px}
        #global-market .gm-card strong{display:block;margin-top:3px;color:#fff;font-size:clamp(15px,4.2vw,21px);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
        #global-market .gm-periods{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:10px 0}
        #global-market .gm-periods span,#global-market .gm-meta{color:#aeb5c7;font-size:11px}
        #global-market .gm-periods button{min-height:34px;padding:6px 10px;border:1px solid #394158;border-radius:8px;background:#171d2b;color:#e8eaf3;font-size:12px}
        #global-market .gm-periods button.active{border-color:#bd73ff;background:#48216c;color:#fff}
        #global-market .gm-charts{display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
        #global-market .gm-chart-card{min-width:0;padding:10px;border:1px solid #293044;border-radius:14px;background:#0b0e17}
        #global-market .gm-chart-title{margin:0 0 6px;color:#f2f3fa;font-size:14px}
        #global-market .gm-chart{width:100%;height:230px;min-width:0;overflow:hidden;background:#000;border-radius:8px}
        #global-market #gm-error{min-height:18px;color:#ff8197;font-size:12px}
        @media(min-width:760px){#global-market .gm-cards{grid-template-columns:repeat(4,minmax(0,1fr))}#global-market .gm-charts{grid-template-columns:repeat(2,minmax(0,1fr))}}
      `;
      document.head.append(style);
    }
    function chartFor(key) {
      if (charts.has(key)) return charts.get(key);
      const host = $(chartHosts[key]);
      if (!host || !window.LightweightCharts?.createChart) return null;
      const unit = METRICS[key].unit;
      const chart = LightweightCharts.createChart(host, {
        width: Math.max(260, host.clientWidth || 320), height: host.clientHeight || 230,
        layout: { background: { type: 'solid', color: '#000000' }, textColor: '#aeb5c7', fontFamily: 'system-ui' },
        grid: { vertLines: { color: '#171b24' }, horzLines: { color: '#171b24' } },
        rightPriceScale: { borderColor: '#303543', scaleMargins: { top: .12, bottom: .12 } },
        timeScale: { borderColor: '#303543', timeVisible: true, secondsVisible: false },
        crosshair: { mode: LightweightCharts.CrosshairMode?.Normal ?? 0 },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
      });
      const line = chart.addLineSeries({
        color: palette[key], lineWidth: 2,
        priceFormat: { type: 'custom', minMove: unit === 'percent' ? .01 : 1, formatter: value => compactAxis(value, unit) },
        lastValueVisible: true, priceLineVisible: true
      });
      charts.set(key, { chart, line, host });
      if (window.ResizeObserver) {
        const observer = new ResizeObserver(() => {
          if (host.clientWidth) chart.applyOptions({ width: host.clientWidth, height: host.clientHeight || 230 });
        });
        observer.observe(host);
      }
      return charts.get(key);
    }
    async function loadStaticLatest() {
      try {
        const data = await json('/api/global-market/latest');
        for (const [key, id] of Object.entries(valueHosts)) {
          const value = $(id);
          if (value) value.textContent = formatMetric(data[key], METRICS[key].unit);
        }
        const missing = Object.entries(valueHosts).filter(([key]) => data[key] == null || !Number.isFinite(Number(data[key]))).map(([key]) => METRICS[key].label);
        if ($('gm-source')) $('gm-source').textContent = (data.source || 'Fuente actual') + (missing.length ? ' · sin dato actual para ' + missing.join(', ') : '');
        if ($('gm-total')) $('gm-total').textContent = compactAxis(data.totalMarketCap, 'usd');
      } catch (error) {
        if ($('gm-error')) $('gm-error').textContent = error.message || 'No se pudieron consultar las métricas.';
      }
    }
    async function loadStaticHistory(days = selectedDays) {
      const requestId = ++historyRequest;
      selectedDays = String(days);
      if ($('gm-error')) $('gm-error').textContent = 'Cargando histórico…';
      try {
        const data = await json(`/api/global-market/history?days=${encodeURIComponent(selectedDays)}`);
        if (requestId !== historyRequest) return;
        const missing = [];
        for (const key of Object.keys(chartHosts)) {
          const target = chartFor(key);
          if (!target) throw new Error('No está disponible el motor de gráficas.');
          const points = data.series?.[key] || [];
          if (points.length < 2) missing.push(METRICS[key].label);
          target.line.setData(points.filter(point => Number.isFinite(point.time) && Number.isFinite(point.value)).map(point => ({ time: point.time, value: point.value })));
          target.chart.timeScale().fitContent();
        }
        if ($('gm-error')) $('gm-error').textContent = `Histórico ${data.days} días · resolución ${data.granularity}. Fuente: ${data.source}. Se muestra como línea porque son métricas globales, no velas OHLC.${missing.length ? ' Sin histórico suficiente para: ' + missing.join(', ') + '.' : ''}`;
      } catch (error) {
        if (requestId === historyRequest && $('gm-error')) $('gm-error').textContent = error.message || 'No se pudo cargar el histórico.';
      }
    }
    styleStaticPanel();
    const cards = root.querySelectorAll(':scope > div[style*="repeat(4,1fr)"] > div');
    cards.forEach(card => card.classList.add('gm-card'));
    const cardsGrid = cards[0]?.parentElement;
    if (cardsGrid) cardsGrid.classList.add('gm-cards');
    root.querySelectorAll('[data-gm-days]').forEach(button => button.addEventListener('click', () => {
      root.querySelectorAll('[data-gm-days]').forEach(item => item.classList.toggle('active', item === button));
      loadStaticHistory(button.dataset.gmDays);
    }));
    root.querySelectorAll('[data-gm-interval]').forEach(button => button.disabled = true);
    const intervalRow = [...root.children].find(child => child.textContent.trim().startsWith('Velas:'));
    if (intervalRow) {
      intervalRow.classList.add('gm-periods');
      intervalRow.replaceChildren();
      const resolution = document.createElement('span');
      resolution.className = 'gm-meta';
      resolution.textContent = 'Resolución automática: horaria para 1 día; diaria para períodos mayores.';
      intervalRow.append(resolution);
    }
    const chartGrid = root.querySelector('div[style*="grid-template-columns:1fr 1fr"]');
    if (chartGrid) {
      chartGrid.classList.add('gm-charts');
      for (const [key, hostId] of Object.entries(chartHosts)) {
        const host = $(hostId), card = host?.parentElement;
        if (card) card.classList.add('gm-chart-card');
        const title = card?.querySelector('div');
        if (title) title.classList.add('gm-chart-title');
        if (host) host.classList.add('gm-chart');
      }
    }
    loadStaticLatest();
    loadStaticHistory(root.querySelector('[data-gm-days].active')?.dataset.gmDays || '30');
    setInterval(() => { if (!document.hidden) loadStaticLatest(); }, 10 * 60 * 1000);
    window.CryptolexuzGlobalMarket = {
    version: '8', refresh: loadStaticLatest,
      loadHistory: () => loadStaticHistory(selectedDays),
      openMetric: key => {
        const host = $(chartHosts[key]);
        host?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    };
    return true;
  }
  function initialize() {
    if (!createStaticGlobalMarket()) createPanel();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize, { once: true });
  else initialize();
  window.addEventListener('cryptolexuz:screen-change', () => { if (panel?.open) resizeChart(); });
  if (!window.CryptolexuzGlobalMarket) window.CryptolexuzGlobalMarket = { version: '8', refresh: loadLatest, loadHistory: () => loadHistory(true), openMetric };
})();
