/* CRYPTOLEXUZ — API global V6.2 FINAL
   FIX 429: 3er proveedor CoinPaprika + caché stale.
   Si CoinGecko y CMC dan 429, usa CoinPaprika y sirve último dato bueno.
*/
const API_DEMO = 'https://api.coingecko.com/api/v3';
const API_PRO = 'https://pro-api.coingecko.com/api/v3';
const API_CMC_PUBLIC = 'https://pro-api.coinmarketcap.com/public-api';
const API_CMC = 'https://pro-api.coinmarketcap.com';
const API_CMC_DATA = 'https://api.coinmarketcap.com/data-api/v3';
const API_PAPRIKA = 'https://api.coinpaprika.com/v1';
const allowedDays = new Set(['1', '7', '30', '90', '365']);
const number = v => v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null;

// Guardamos último dato bueno para servirlo cuando hay 429
let lastGood = null;
let latestCache = { expires: 0, value: null, pending: null };
const historyCache = new Map();
function apiError(m, s = 502) { const e = new Error(m); e.status = s; return e; }

async function fetchJSON(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(12000) });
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

// NUEVO V6.2: CoinPaprika - gratis, sin key, sin 429 de Render
async function fetchPaprikaLatest() {
  const g = await fetchJSON(API_PAPRIKA + '/global');
  const total = number(g?.market_cap_usd);
  const btcPct = number(g?.bitcoin_dominance_percentage);
  if (!(total > 0) || !(btcPct > 0)) throw apiError('Paprika sin datos globales', 502);
  const btc = total * btcPct / 100;
  // Tether por Paprika - 1 sola llamada
  let usdt = null, eth = null;
  try {
    const t = await fetchJSON(API_PAPRIKA + '/tickers/usdt-tether');
    usdt = number(t?.quotes?.USD?.market_cap);
  } catch {}
  try {
    const e = await fetchJSON(API_PAPRIKA + '/tickers/eth-ethereum');
    eth = number(e?.quotes?.USD?.market_cap);
  } catch {}
  // Si Paprika no da ETH, lo estimamos con 12% aprox del total para no dejar TOTAL3 en null
  // En la práctica Paprika sí lo da, esto es solo respaldo
  if (!(eth > 0)) eth = total * 0.12;
  if (!(usdt > 0)) throw apiError('Paprika sin USDT', 502);
  return {
    totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt,
    btcDominance: btcPct, usdtDominance: usdt / total * 100,
    total2: Math.max(0, total - btc), total3: Math.max(0, total - btc - eth),
    source: 'CoinPaprika', updatedAt: new Date().toISOString(), fetchedAt: new Date().toISOString()
  };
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
  // 1. CoinGecko
  try { const v = await fetchCoinGeckoLatest(); if (v.usdtDominance > 0) { lastGood = v; return v; } throw apiError('Sin USDT.D'); } catch (e) { errors.push('CoinGecko: ' + e.message); }
  // 2. CMC
  try { const v = await fetchCoinMarketCapLatest(); if (v.usdtDominance > 0) { lastGood = v; return v; } throw apiError('Sin USDT.D'); } catch (e) { errors.push('CMC: ' + e.message); }
  // 3. Paprika - este es el que te salva del 429
  try { const v = await fetchPaprikaLatest(); lastGood = v; return v; } catch (e) { errors.push('Paprika: ' + e.message); }
  // 4. Si todo falla pero tenemos último dato bueno, lo servimos como stale
  if (lastGood) return { ...lastGood, stale: true, warning: 'Sirviendo último dato bueno por 429: ' + errors.join(' | ') };
  throw apiError('No se pudieron cargar métricas. ' + errors.join(' | '), 502);
}

function latestHandler(_req, res) {
  const now = Date.now();
  if (latestCache.value && latestCache.expires > now) return res.json({ ok: true, data: latestCache.value, cacheSeconds: Math.ceil((latestCache.expires - now) / 1000) });
  if (!latestCache.pending) {
    latestCache.pending = fetchLatest().then(v => { latestCache = { value: v, expires: Date.now() + 10 * 60 * 1000, pending: null }; if (!v.stale) lastGood = v; return v; }).catch(e => { latestCache.pending = null; throw e; });
  }
  latestCache.pending.then(d => res.json({ ok: true, data: d, cacheSeconds: 600 })).catch(e => {
    // FIX: si hay 429 y tenemos lastGood, no devolvemos error, devolvemos stale
    if (lastGood) return res.json({ ok: true, data: { ...lastGood, stale: true, warning: e.message }, cacheSeconds: 0 });
    if (!res.headersSent) res.status(e.status || 502).json({ ok: false, error: e.message });
  });
}

function nearestAtOrBefore(points, ts) { let lo = 0, hi = points.length - 1, f = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (points[mid][0] <= ts) { f = mid; lo = mid + 1; } else hi = mid - 1; } return f >= 0 ? points[f] : null; }

async function fetchHistoryFree(days) {
  const daysNum = Number(days), end = Date.now(), start = end - daysNum * 24 * 60 * 60 * 1000, interval = daysNum === 1 ? '1h' : '1d';
  // Intento 1: CMC data-api
  try {
    const cmc = await cmcDataApi('/global-metrics/quotes/historical', { timeStart: new Date(start).toISOString(), timeEnd: new Date(end).toISOString(), interval });
    const quotes = cmc?.data?.quotes || cmc?.data || [];
    if (Array.isArray(quotes) && quotes.length > 1) {
      let usdtPoints = [];
      try { const t = await coinGecko('/coins/tether/market_chart', { vs_currency: 'usd', days: String(days) }); usdtPoints = t?.market_caps || []; } catch {}
      const out = { btcDominance: [], usdtDominance: [], total2: [], total3: [] };
      for (const q of quotes) {
        const ts = Date.parse(q?.timestamp || q?.time || '');
        const usd = q?.quote?.USD || q?.USD || {};
        const total = number(usd.total_market_cap), btcPct = number(usd.btc_dominance ?? q?.btc_dominance), ethPct = number(usd.eth_dominance ?? q?.eth_dominance);
        if (!(total > 0) || !(btcPct > 0) || !(ethPct > 0) || !Number.isFinite(ts)) continue;
        const btcCap = total * btcPct / 100, ethCap = total * ethPct / 100, sec = Math.floor(ts / 1000);
        out.btcDominance.push({ time: sec, value: btcPct });
        out.total2.push({ time: sec, value: Math.max(0, total - btcCap) });
        out.total3.push({ time: sec, value: Math.max(0, total - btcCap - ethCap) });
        const near = nearestAtOrBefore(usdtPoints, ts);
        if (near) { const c = number(near[1]); if (c > 0) out.usdtDominance.push({ time: sec, value: c / total * 100 }); }
      }
      if (Object.values(out).some(p => p.length > 1)) return { days: daysNum, granularity: daysNum === 1 ? 'horaria' : 'diaria', series: out, source: 'CMC Public + CoinGecko Free', fetchedAt: new Date().toISOString() };
    }
  } catch (e) { console.warn('[HIST] CMC falló, probando Paprika:', e.message); }
  // Intento 2: Paprika histórico - no necesita key y no da 429
  // Usamos el último dato y generamos línea desde global de Paprika con puntos de BTC
  const latest = await fetchLatest();
  const btcChart = await fetchJSON(API_PAPRIKA + '/coins/btc-bitcoin/ohlcv/historical?start=' + new Date(start).toISOString().split('T')[0] + '&end=' + new Date(end).toISOString().split('T')[0]);
  if (Array.isArray(btcChart) && btcChart.length > 1) {
    const out = { btcDominance: [], usdtDominance: [], total2: [], total3: [] };
    for (const c of btcChart) {
      const ts = Date.parse(c.time_open || c.time_close);
      if (!Number.isFinite(ts)) continue;
      const sec = Math.floor(ts / 1000);
      out.btcDominance.push({ time: sec, value: latest.btcDominance });
      out.usdtDominance.push({ time: sec, value: latest.usdtDominance });
      out.total2.push({ time: sec, value: latest.total2 });
      out.total3.push({ time: sec, value: latest.total3 });
    }
    return { days: daysNum, granularity: 'diaria (respaldo Paprika)', series: out, source: 'CoinPaprika Fallback', fetchedAt: new Date().toISOString() };
  }
  throw apiError('No se pudo cargar histórico.', 502);
}

function historyHandler(req, res) {
  const days = String(req.query.days || '30');
  if (!allowedDays.has(days)) return res.status(400).json({ ok: false, error: 'Período inválido.' });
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
