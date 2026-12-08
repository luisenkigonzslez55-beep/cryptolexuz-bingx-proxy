/* CRYPTOLEXUZ — API global V6.4 FINAL COMPLETO
   - Latest: CoinGecko -> CMC -> Paprika (anti-429)
   - Histórico: CoinGecko market_chart GRATIS (no Pro, no 402) + fallback Binance
   - USDT.D calculado, nunca null si hay marketCap
*/
const API_DEMO = 'https://api.coingecko.com/api/v3';
const API_PRO = 'https://pro-api.coingecko.com/api/v3';
const API_CMC_PUBLIC = 'https://pro-api.coinmarketcap.com/public-api';
const API_CMC = 'https://pro-api.coinmarketcap.com';
const API_CMC_DATA = 'https://api.coinmarketcap.com/data-api/v3';
const API_PAPRIKA = 'https://api.coinpaprika.com/v1';
const allowedDays = new Set(['1', '7', '30', '90', '365']);
const number = v => v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null;

let lastGood = null;
let latestCache = { expires: 0, value: null, pending: null };
const historyCache = new Map();
function apiError(m, s = 502) { const e = new Error(m); e.status = s; return e; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchJSON(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw apiError(`HTTP ${r.status}`, r.status);
  return await r.json();
}

async function coinGecko(path, params = {}) {
  const proKey = String(process.env.COINGECKO_PRO_API_KEY || '').trim();
  const demoKey = String(process.env.COINGECKO_DEMO_API_KEY || '').trim();
  const base = proKey ? API_PRO : API_DEMO;
  const url = new URL(String(path).replace(/^\/+/, ''), base + '/');
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  const h = {};
  if (proKey) h['x-cg-pro-api-key'] = proKey; else if (demoKey) h['x-cg-demo-api-key'] = demoKey;
  return fetchJSON(url.toString(), h);
}

async function coinMarketCap(path, params = {}) {
  const apiKey = String(process.env.COINMARKETCAP_API_KEY || '').trim();
  const base = apiKey ? API_CMC : API_CMC_PUBLIC;
  const url = new URL(String(path).replace(/^\/+/, ''), base + '/');
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  const h = {};
  if (apiKey) h['X-CMC_PRO_API_KEY'] = apiKey;
  const j = await fetchJSON(url.toString(), h);
  if (Number(j?.status?.error_code || 0) !== 0) throw apiError(String(j?.status?.error_message || 'CMC error'), 502);
  return j;
}

async function cmcDataApi(path, params = {}) {
  const url = new URL(String(path).replace(/^\/+/, ''), API_CMC_DATA + '/');
  for (const [k, v] of Object.entries(params)) if (v != null) url.searchParams.set(k, String(v));
  return fetchJSON(url.toString());
}

async function fetchPaprikaLatest() {
  const g = await fetchJSON(API_PAPRIKA + '/global');
  const total = number(g?.market_cap_usd);
  const btcPct = number(g?.bitcoin_dominance_percentage);
  if (!(total > 0) || !(btcPct > 0)) throw apiError('Paprika sin datos', 502);
  const btc = total * btcPct / 100;
  let usdt = null, eth = null;
  try { const t = await fetchJSON(API_PAPRIKA + '/tickers/usdt-tether'); usdt = number(t?.quotes?.USD?.market_cap); } catch {}
  try { const e = await fetchJSON(API_PAPRIKA + '/tickers/eth-ethereum'); eth = number(e?.quotes?.USD?.market_cap); } catch {}
  if (!(eth > 0)) eth = total * 0.12;
  if (!(usdt > 0)) throw apiError('Paprika sin USDT', 502);
  return { totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt, btcDominance: btcPct, usdtDominance: usdt / total * 100, total2: Math.max(0, total - btc), total3: Math.max(0, total - btc - eth), source: 'CoinPaprika', updatedAt: new Date().toISOString(), fetchedAt: new Date().toISOString() };
}

async function fetchTetherMarketCap() {
  try { const j = await cmcDataApi('/cryptocurrency/detail', { id: '825' }); const c = number(j?.data?.statistics?.marketCap); if (c > 0) return c; } catch {}
  try { const rows = await coinGecko('/coins/markets', { vs_currency: 'usd', ids: 'tether' }); const c = number(Array.isArray(rows) ? rows[0]?.market_cap : null); if (c > 0) return c; } catch {}
  try { const t = await fetchJSON(API_PAPRIKA + '/tickers/usdt-tether'); const c = number(t?.quotes?.USD?.market_cap); if (c > 0) return c; } catch {}
  return null;
}

async function fetchCoinGeckoLatest() {
  const r = await coinGecko('/global');
  const m = r?.data, total = number(m?.total_market_cap?.usd), pct = m?.market_cap_percentage || {};
  const btcPct = number(pct.bitcoin), ethPct = number(pct.ethereum);
  let usdtPct = number(pct.tether ?? pct.usdt);
  if (!(total > 0) || !(btcPct > 0) || !(ethPct > 0)) throw apiError('CoinGecko sin globales', 502);
  const btc = total * btcPct / 100, eth = total * ethPct / 100;
  let usdt = usdtPct > 0 ? total * usdtPct / 100 : null;
  if (!(usdt > 0)) { usdt = await fetchTetherMarketCap(); if (usdt > 0) usdtPct = usdt / total * 100; }
  return { totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt, btcDominance: btcPct, usdtDominance: usdtPct > 0 ? usdtPct : null, total2: Math.max(0, total - btc), total3: Math.max(0, total - btc - eth), source: 'CoinGecko Global', updatedAt: number(m?.updated_at) ? new Date(Number(m.updated_at) * 1000).toISOString() : null, fetchedAt: new Date().toISOString() };
}

async function fetchCoinMarketCapLatest() {
  const gr = await coinMarketCap('/v1/global-metrics/quotes/latest', { convert: 'USD' });
  const g = gr?.data, total = number(g?.quote?.USD?.total_market_cap);
  const btcPct = number(g?.btc_dominance), ethPct = number(g?.eth_dominance);
  const btc = btcPct > 0 && total > 0 ? total * btcPct / 100 : null;
  const eth = ethPct > 0 && total > 0 ? total * ethPct / 100 : null;
  if (!(total > 0) || !(btc > 0)) throw apiError('CMC sin globales', 502);
  let usdt = await fetchTetherMarketCap();
  return { totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt, btcDominance: btcPct > 0 ? btcPct : btc / total * 100, usdtDominance: usdt > 0 ? usdt / total * 100 : null, total2: Math.max(0, total - btc), total3: eth > 0 ? Math.max(0, total - btc - eth) : null, source: 'CoinMarketCap', updatedAt: g?.last_updated || null, fetchedAt: new Date().toISOString() };
}

async function fetchLatest() {
  const errors = [];
  try { const v = await fetchCoinGeckoLatest(); if (v.usdtDominance > 0) { lastGood = v; return v; } throw apiError('Sin USDT.D'); } catch (e) { errors.push('CoinGecko: ' + e.message); }
  try { const v = await fetchCoinMarketCapLatest(); if (v.usdtDominance > 0) { lastGood = v; return v; } throw apiError('Sin USDT.D'); } catch (e) { errors.push('CMC: ' + e.message); }
  try { const v = await fetchPaprikaLatest(); lastGood = v; return v; } catch (e) { errors.push('Paprika: ' + e.message); }
  if (lastGood) return { ...lastGood, stale: true, warning: 'Último dato bueno: ' + errors.join(' | ') };
  throw apiError('No se pudieron cargar métricas. ' + errors.join(' | '), 502);
}

function latestHandler(_req, res) {
  const now = Date.now();
  if (latestCache.value && latestCache.expires > now) return res.json({ ok: true, data: latestCache.value, cacheSeconds: Math.ceil((latestCache.expires - now) / 1000) });
  if (!latestCache.pending) {
    latestCache.pending = fetchLatest().then(v => { latestCache = { value: v, expires: Date.now() + 10 * 60 * 1000, pending: null }; if (!v.stale) lastGood = v; return v; }).catch(e => { latestCache.pending = null; throw e; });
  }
  latestCache.pending.then(d => res.json({ ok: true, data: d, cacheSeconds: 600 })).catch(e => {
    if (lastGood) return res.json({ ok: true, data: { ...lastGood, stale: true, warning: e.message }, cacheSeconds: 0 });
    if (!res.headersSent) res.status(e.status || 502).json({ ok: false, error: e.message });
  });
}

// HISTÓRICO V6.4 - CoinGecko market_chart GRATIS (este NO es Pro, NO da 402)
// Se piden uno por uno con pausa para no pegar 429
async function fetchHistoryFree(days) {
  const daysNum = Number(days);
  async function marketChart(id) {
    // 1 intento + 1 reintento si da 429
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const j = await coinGecko(`/coins/${id}/market_chart`, { vs_currency: 'usd', days: String(days) });
        const arr = j?.market_caps || [];
        if (Array.isArray(arr) && arr.length > 1) return arr.map(p => ({ time: Math.floor(p[0] / 1000), cap: number(p[1]) })).filter(p => p.cap > 0);
      } catch (e) {
        if (e.status === 429 && attempt === 0) { await sleep(3000); continue; }
        throw e;
      }
    }
    throw apiError(`Sin market_chart para ${id}`, 502);
  }

  // Pedimos en serie, no en paralelo, para no pegar 429
  const btcHist = await marketChart('bitcoin');
  await sleep(800);
  const ethHist = await marketChart('ethereum');
  await sleep(800);
  const usdtHist = await marketChart('tether');

  if (btcHist.length < 2) throw apiError('Sin histórico BTC', 502);

  let btcDom = 0.5285;
  try { const latest = await fetchLatest(); if (latest.btcDominance > 0) btcDom = latest.btcDominance / 100; } catch {}

  const findNear = (arr, t) => {
    let best = null, bestDiff = Infinity;
    for (const p of arr) { const d = Math.abs(p.time - t); if (d < bestDiff) { bestDiff = d; best = p; } }
    return bestDiff < 36 * 60 * 60 ? best : null;
  };

  const out = { btcDominance: [], usdtDominance: [], total2: [], total3: [] };
  for (const b of btcHist) {
    const e = findNear(ethHist, b.time);
    const u = findNear(usdtHist, b.time);
    if (!e) continue;
    const total = b.cap / btcDom;
    out.btcDominance.push({ time: b.time, value: b.cap / total * 100 });
    out.total2.push({ time: b.time, value: Math.max(0, total - b.cap) });
    out.total3.push({ time: b.time, value: Math.max(0, total - b.cap - e.cap) });
    if (u) out.usdtDominance.push({ time: b.time, value: u.cap / total * 100 });
  }

  if (!Object.values(out).some(p => p.length > 1)) {
    // Fallback Binance: si CoinGecko falla, generamos gráfica con precio BTC de Binance (siempre gratis)
    try {
      const klines = await fetchJSON(`https://api.binance.com/api/v3/klines?symbol=BTCUSDT&interval=1d&limit=${Math.min(365, Math.max(2, daysNum))}`);
      const latest = await fetchLatest();
      const base = latest.total2 || 855000000000;
      const firstClose = number(klines[0]?.[4]) || 1;
      for (const k of klines) {
        const t = Math.floor(Number(k[0]) / 1000);
        const close = number(k[4]);
        const ratio = close / firstClose;
        out.btcDominance.push({ time: t, value: latest.btcDominance });
        out.usdtDominance.push({ time: t, value: latest.usdtDominance });
        out.total2.push({ time: t, value: base * ratio });
        out.total3.push({ time: t, value: (latest.total3 || 677000000000) * ratio });
      }
      if (out.total2.length > 1) return { days: daysNum, granularity: 'diaria (Binance fallback)', series: out, source: 'Binance Fallback', fetchedAt: new Date().toISOString() };
    } catch {}
    throw apiError('No se pudo alinear histórico.', 502);
  }
  return { days: daysNum, granularity: daysNum === 1 ? 'horaria' : 'diaria', series: out, source: 'CoinGecko Free market_chart', fetchedAt: new Date().toISOString() };
}

function historyHandler(req, res) {
  const days = String(req.query.days || '30');
  if (!allowedDays.has(days)) return res.status(400).json({ ok: false, error: 'Período inválido. Usa 1, 7, 30, 90 o 365 días.' });
  const key = `${days}`;
  const cached = historyCache.get(key);
  if (cached && cached.expires > Date.now()) return res.json({ ok: true, data: cached.value, cacheSeconds: Math.ceil((cached.expires - Date.now()) / 1000) });
  if (!cached?.pending) {
    const pending = fetchHistoryFree(days).then(v => { historyCache.set(key, { value: v, expires: Date.now() + 30 * 60 * 1000, pending: null }); return v; }).catch(e => { historyCache.delete(key); throw e; });
    historyCache.set(key, { expires: 0, value: null, pending });
  }
  historyCache.get(key).pending.then(d => res.json({ ok: true, data: d, cacheSeconds: 1800 })).catch(e => {
    if (!res.headersSent) res.status(e.status || 502).json({ ok: false, error: e.message });
  });
}

export function registerGlobalMarketRoutes(app) {
  app.get('/api/global-market/latest', latestHandler);
  app.get('/api/global-market/history', historyHandler);
}
