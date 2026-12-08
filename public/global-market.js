/* CRYPTOLEXUZ — Global Market V9 VELAS + TEMPORALIDAD
   Periodo: 1D 7D 30D 90D 365D | Temporalidad: 15m 1h 4h 1D
*/
let gmCharts = {};
let gmSeries = {};
let gmCurrentDays = '30';
let gmCurrentInterval = '1h';
let gmCurrentMetric = 'btcDominance';

function fmtMoney(v) {
  if (!v) return '$0';
  if (v >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B';
  return '$' + v.toFixed(0);
}
function toCandles(points) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const open = points[i - 1].value;
    const close = points[i].value;
    out.push({ time: points[i].time, open, high: Math.max(open, close), low: Math.min(open, close), close });
  }
  return out;
}
function createCandleChart(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return null;
  el.innerHTML = '';
  const chart = LightweightCharts.createChart(el, {
    width: el.clientWidth || 340,
    height: 220,
    layout: { background: { color: 'transparent' }, textColor: '#94a3b8', fontSize: 11 },
    grid: { vertLines: { color: 'rgba(148,163,184,0.08)' }, horzLines: { color: 'rgba(148,163,184,0.08)' } },
    timeScale: { timeVisible: true, secondsVisible: false, borderColor: 'rgba(148,163,184,0.2)' },
    rightPriceScale: { borderColor: 'rgba(148,163,184,0.2)' },
  });
  const series = chart.addCandlestickSeries({ upColor: '#22c55e', downColor: '#ef4444', wickUpColor: '#22c55e', wickDownColor: '#ef4444', borderVisible: false, wickVisible: true });
  gmCharts[containerId] = chart;
  gmSeries[containerId] = series;
  return series;
}
function renderCards(data) {
  const set = (id, val) => { const e = document.getElementById(id); if (e) e.textContent = val; };
  set('gm-btc-dom', data.btcDominance ? data.btcDominance.toFixed(2) + '%' : '--');
  set('gm-usdt-dom', data.usdtDominance ? data.usdtDominance.toFixed(2) + '%' : '--');
  set('gm-total2', fmtMoney(data.total2));
  set('gm-total3', fmtMoney(data.total3));
  set('gm-total', fmtMoney(data.totalMarketCap));
  set('gm-source', data.source || '');
}
async function loadGlobalMarket(days, interval) {
  if (days) gmCurrentDays = String(days);
  if (interval) gmCurrentInterval = String(interval);
  // Si es 30D+ con 15m, lo forzamos a 1D porque serían demasiadas velas
  if ((gmCurrentDays === '30' || gmCurrentDays === '90' || gmCurrentDays === '365') && gmCurrentInterval !== '1d') {
    gmCurrentInterval = '1d';
    document.querySelectorAll('[data-gm-interval]').forEach(b => b.classList.toggle('active', b.dataset.gmInterval === '1d'));
  }
  try {
    const [latestRes, histRes] = await Promise.all([
      fetch('/api/global-market/latest'),
      fetch(`/api/global-market/history?days=${gmCurrentDays}&interval=${gmCurrentInterval}`)
    ]);
    const latestJson = await latestRes.json();
    const histJson = await histRes.json();
    if (!latestJson.ok) throw new Error(latestJson.error || 'Error latest');
    if (!histJson.ok) throw new Error(histJson.error || 'Error history');
    renderCards(latestJson.data);
    const seriesData = histJson.data.series;
    const map = { btcDominance: 'gm-chart-btc', usdtDominance: 'gm-chart-usdt', total2: 'gm-chart-total2', total3: 'gm-chart-total3' };
    for (const [metric, containerId] of Object.entries(map)) {
      let el = document.getElementById(containerId);
      if (!el) el = document.querySelector(`[data-chart="${metric}"]`);
      if (!el) continue;
      if (!gmSeries[el.id]) createCandleChart(el.id);
      const candles = toCandles(seriesData[metric] || []);
      if (candles.length) gmSeries[el.id].setData(candles);
      if (gmCharts[el.id]) gmCharts[el.id].timeScale().fitContent();
    }
    const mainEl = document.getElementById('gm-main-chart');
    if (mainEl) {
      if (!gmSeries['gm-main-chart']) createCandleChart('gm-main-chart');
      gmSeries['gm-main-chart'].setData(toCandles(seriesData[gmCurrentMetric] || []));
      gmCharts['gm-main-chart'].timeScale().fitContent();
    }
  } catch (e) {
    console.error('[GlobalMarket]', e);
    const errEl = document.getElementById('gm-error');
    if (errEl) { errEl.textContent = e.message; errEl.style.display = 'block'; }
  }
}
function initGlobalMarket() {
  document.querySelectorAll('[data-gm-days]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-gm-days]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadGlobalMarket(btn.dataset.gmDays);
    });
  });
  document.querySelectorAll('[data-gm-interval]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-gm-interval]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadGlobalMarket(null, btn.dataset.gmInterval);
    });
  });
  document.querySelectorAll('[data-gm-metric]').forEach(btn => {
    btn.addEventListener('click', () => {
      gmCurrentMetric = btn.dataset.gmMetric;
      document.querySelectorAll('[data-gm-metric]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      loadGlobalMarket();
    });
  });
  loadGlobalMarket('30', '1d');
}
document.addEventListener('DOMContentLoaded', initGlobalMarket);
window.addEventListener('resize', () => {
  Object.entries(gmCharts).forEach(([id, chart]) => {
    const el = document.getElementById(id);
    if (el && chart) chart.applyOptions({ width: el.clientWidth });
  });
});
