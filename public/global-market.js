/* CRYPTOLEXUZ — Dominancia y capitalización global V1
   Panel independiente para BTC.D, USDT.D, TOTAL2 y TOTAL3.
   No ejecuta órdenes ni genera señales.
*/
(() => {
  'use strict';
  if (window.__CL_GLOBAL_MARKET_V1__) return;
  window.__CL_GLOBAL_MARKET_V1__ = true;

  const METRICS = {
    btcDominance: { label: 'BTC.D', short: 'Dominancia BTC', color: '#f3a712', unit: 'percent' },
    usdtDominance: { label: 'USDT.D', short: 'Dominancia USDT', color: '#26a17b', unit: 'percent' },
    total2: { label: 'TOTAL2', short: 'Mercado sin BTC', color: '#36c5ff', unit: 'usd' },
    total3: { label: 'TOTAL3', short: 'Mercado sin BTC y ETH', color: '#bb52ff', unit: 'usd' }
  };
  const KEY = 'cryptolexuz-global-market-ui-v1';
  const $ = id => document.getElementById(id);
  let panel, chartHost, status, metricSelect, daysSelect, chart, series, resizeObserver;
  let latestBusy = false, historyBusy = false, lastHistoryKey = '';

  function styles() {
    if ($('clGlobalMarketStyles')) return;
    const style = document.createElement('style');
    style.id = 'clGlobalMarketStyles';
    style.textContent = `
      .cl-global-market{margin:10px 0 14px;border:1px solid #34394a;border-radius:14px;background:rgba(12,15,25,.9);overflow:hidden;color:#e8eaf3}
      .cl-global-market>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 15px;font:600 14px system-ui}
      .cl-global-market>summary::-webkit-details-marker{display:none}
      .cl-global-market>summary:after{content:'＋';color:#bb52ff;font-size:18px}
      .cl-global-market[open]>summary:after{content:'−'}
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
    if (!Number.isFinite(Number(value))) return '—';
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
      const values = { btcDominance: data.btcDominance, usdtDominance: data.usdtDominance, total2: data.total2, total3: data.total3 };
      panel.querySelectorAll('[data-global-metric]').forEach(card => {
        const key = card.dataset.globalMetric;
        card.querySelector('strong').textContent = formatMetric(values[key], METRICS[key].unit);
      });
      const stamp = data.updatedAt ? new Date(data.updatedAt) : null;
      setStatus('Actualizado: ' + (stamp && Number.isFinite(stamp.getTime()) ? stamp.toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : 'hora no disponible') + ' · métricas de mercado informativas.');
    } catch (error) {
      setStatus(error.message || 'No se pudieron cargar los datos globales.', true);
    } finally { latestBusy = false; }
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
  async function loadHistory(force = false) {
    if (!panel?.open || historyBusy) return;
    const metric = metricSelect.value, days = daysSelect.value, requestKey = `${metric}:${days}`;
    if (!force && lastHistoryKey === requestKey && series) return;
    historyBusy = true;
      setStatus('Cargando histórico…', false, 'clGlobalHistoryStatus');
    try {
      const data = await json(`/api/global-market/history?days=${encodeURIComponent(days)}`);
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
        <p id="clGlobalMarketStatus" class="cl-global-status" role="status" aria-live="polite">Consultando CoinGecko…</p>
        <div class="cl-global-controls">
          <label>Métrica<select id="clGlobalMetricSelect"><option value="btcDominance">BTC.D</option><option value="usdtDominance">USDT.D</option><option value="total2">TOTAL2</option><option value="total3">TOTAL3</option></select></label>
          <label>Período<select id="clGlobalDaysSelect"><option value="1">1 día</option><option value="7">7 días</option><option value="30">30 días</option><option value="90">90 días</option><option value="365">365 días</option></select></label>
        </div>
        <div id="clGlobalMetricChart" class="cl-global-chart" aria-label="Gráfica histórica de dominancia o capitalización" role="img"></div>
        <p id="clGlobalHistoryStatus" class="cl-global-status" role="status" aria-live="polite">Elige el período para consultar el histórico.</p>
        <small class="cl-global-credit">Fuente: <a href="https://www.coingecko.com/" target="_blank" rel="noopener noreferrer">CoinGecko</a>. Contenido informativo; no es asesoramiento financiero.</small>
      </div>`;
    host.append(panel);
    chartHost = $('clGlobalMetricChart');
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', createPanel, { once: true });
  else createPanel();
  window.addEventListener('cryptolexuz:screen-change', () => { if (panel?.open) resizeChart(); });
  window.CryptolexuzGlobalMarket = { version: '1', refresh: loadLatest, loadHistory: () => loadHistory(true) };
})();
