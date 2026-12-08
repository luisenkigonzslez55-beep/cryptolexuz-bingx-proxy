/* CRYPTOLEXUZ — API de dominancia y capitalización global V6.1 FINAL
   FIX: USDT.D por CMC data-api keyless, no por CoinGecko (evita 429).
   FIX: Histórico sin CoinGecko Pro, por CMC data-api + CoinGecko free.
*/
const API_DEMO = 'https://api.coingecko.com/api/v3';
const API_PRO = 'https://pro-api.coingecko.com/api/v3';
const API_CMC_PUBLIC = 'https://pro-api.coinmarketcap.com/public-api';
const API_CMC = 'https://pro-api.coinmarketcap.com';
const API_CMC_DATA = 'https://api.coinmarketcap.com/data-api/v3';
const ids = ['bitcoin', 'ethereum', 'tether'];
const allowedDays = new Set(['1', '7', '30', '90', '365']);
const number = v => v === null || v === undefined || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null;
let latestCache = { expires: 0, value: null, pending: null };
const historyCache = new Map();
function apiError(message, status = 502) { const e = new Error(message); e.status = status; return e; }

async function coinGecko(path, params = {}) {
  const proKey = String(process.env.COINGECKO_PRO_API_KEY || '').trim();
  const demoKey = String(process.env.COINGECKO_DEMO_API_KEY || '').trim();
  const base = proKey ? API_PRO : API_DEMO;
  const url = new URL(String(path).replace(/^\/+/, ''), base + '/');
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const headers = { Accept: 'application/json' };
  if (proKey) headers['x-cg-pro-api-key'] = proKey;
  else if (demoKey) headers['x-cg-demo-api-key'] = demoKey;
  let r;
  try { r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) }); }
  catch (e) { throw apiError(e?.name === 'TimeoutError' ? 'CoinGecko tardó demasiado.' : 'No se pudo conectar con CoinGecko.', 502); }
  if (!r.ok) {
    if (r.status === 429) throw apiError('CoinGecko aplicó su límite de consultas. Espera un momento e inténtalo de nuevo.', 429);
    if (r.status === 401 || r.status === 403) throw apiError('CoinGecko rechazó la clave API.', 502);
    throw apiError(`CoinGecko respondió HTTP ${r.status}.`, 502);
  }
  try { return await r.json(); } catch { throw apiError('CoinGecko devolvió formato no válido.', 502); }
}

async function coinMarketCap(path, params = {}) {
  const apiKey = String(process.env.COINMARKETCAP_API_KEY || '').trim();
  const base = apiKey ? API_CMC : API_CMC_PUBLIC;
  const url = new URL(String(path).replace(/^\/+/, ''), base + '/');
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  const headers = { Accept: 'application/json' };
  if (apiKey) headers['X-CMC_PRO_API_KEY'] = apiKey;
  let r;
  try { r = await fetch(url, { headers, signal: AbortSignal.timeout(12000) }); }
  catch (e) { throw apiError(e?.name === 'TimeoutError' ? 'CoinMarketCap tardó demasiado.' : 'No se pudo conectar con CoinMarketCap.', 502); }
  if (!r.ok) throw apiError(`CoinMarketCap respondió HTTP ${r.status}.`, 502);
  let result;
  try { result = await r.json(); } catch { throw apiError('CoinMarketCap devolvió formato no válido.', 502); }
  if (Number(result?.status?.error_code || 0) !== 0) throw apiError(String(result?.status?.error_message || 'CMC no pudo entregar datos.'), 502);
  return result;
}

async function cmcDataApi(path, params = {}) {
  const url = new URL(String(path).replace(/^\/+/, ''), API_CMC_DATA + '/');
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  let r;
  try { r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) }); }
  catch (e) { throw apiError('No se pudo conectar con CMC data-api.', 502); }
  if (!r.ok) throw apiError(`CMC data-api respondió HTTP ${r.status}.`, 502);
  try { return await r.json(); } catch { throw apiError('CMC data-api formato no válido.', 502); }
}

// FIX CLAVE: Tether por CMC data-api keyless PRIMERO
async function fetchTetherMarketCap() {
  try {
    const j = await cmcDataApi('/cryptocurrency/detail', { id: '825' });
    const cap = number(j?.data?.statistics?.marketCap);
    if (cap > 0) return cap;
  } catch (e) { console.warn('[USDT] CMC detail falló:', e.message); }
  try {
    const j = await cmcDataApi('/cryptocurrency/quotes/latest', { id: '825', convert: 'USD' });
    const data = j?.data;
    const row = Array.isArray(data) ? data[0] : data?.['825'];
    const cap = number(row?.quote?.USD?.market_cap ?? row?.market_cap);
    if (cap > 0) return cap;
  } catch (e) { console.warn('[USDT] CMC quotes falló:', e.message); }
  try {
    const rows = await coinGecko('/coins/markets', { vs_currency: 'usd', ids: 'tether' });
    const cap = number(Array.isArray(rows) ? rows[0]?.market_cap : null);
    if (cap > 0) return cap;
  } catch (e) { console.warn('[USDT] CoinGecko falló:', e.message); }
  return null;
}

async function fetchCoinGeckoLatest() {
  const response = await coinGecko('/global');
  const market = response?.data;
  const total = number(market?.total_market_cap?.usd);
  const pct = market?.market_cap_percentage || {};
  const btcPct = number(pct.bitcoin), ethPct = number(pct.ethereum);
  let usdtPct = number(pct.tether ?? pct.usdt);
  if (!(total > 0) || !(btcPct > 0) || !(ethPct > 0)) throw apiError('CoinGecko sin datos globales.', 502);
  const btc = total * btcPct / 100, eth = total * ethPct / 100;
  let usdt = usdtPct > 0 ? total * usdtPct / 100 : null;
  if (!(usdt > 0)) { usdt = await fetchTetherMarketCap(); if (usdt > 0) usdtPct = usdt / total * 100; }
  return { totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt, btcDominance: btcPct, usdtDominance: usdtPct > 0 ? usdtPct : null, total2: Math.max(0, total - btc), total3: Math.max(0, total - btc - eth), source: 'CoinGecko Global', updatedAt: number(market?.updated_at) ? new Date(Number(market.updated_at) * 1000).toISOString() : null, fetchedAt: new Date().toISOString() };
}

function coinMarketCapRow(response, id, symbol = '') {
  const data = response?.data;
  const rows = Array.isArray(data) ? data : Object.values(data || {}).flatMap(v => Array.isArray(v) ? v : [v]);
  return rows.find(row => String(row?.id) === String(id) || (symbol && String(row?.symbol).toUpperCase() === symbol)) || null;
}

async function fetchCoinMarketCapLatest() {
  const globalResponse = await coinMarketCap('/v1/global-metrics/quotes/latest', { convert: 'USD' });
  let usdt = null;
  try {
    const r = await coinMarketCap('/v3/cryptocurrency/quotes/latest', { id: '825', convert: 'USD' });
    usdt = number(coinMarketCapRow(r, 825, 'USDT')?.quote?.USD?.market_cap);
  } catch {}
  if (!(usdt > 0)) usdt = await fetchTetherMarketCap();
  const global = globalResponse?.data;
  const total = number(global?.quote?.USD?.total_market_cap);
  const btcPct = number(global?.btc_dominance), ethPct = number(global?.eth_dominance);
  const btc = btcPct > 0 && total > 0 ? total * btcPct / 100 : null;
  const eth = ethPct > 0 && total > 0 ? total * ethPct / 100 : null;
  if (!(total > 0) || !(btc > 0)) throw apiError('CMC sin total y BTC.D.', 502);
  const stamp = global?.last_updated || globalResponse?.status?.timestamp || null;
  return { totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt, btcDominance: btcPct > 0 ? btcPct : btc / total * 100, usdtDominance: usdt > 0 ? usdt / total * 100 : null, total2: Math.max(0, total - btc), total3: eth > 0 ? Math.max(0, total - btc - eth) : null, source: 'CoinMarketCap', updatedAt: stamp && Number.isFinite(Date.parse(stamp)) ? new Date(stamp).toISOString() : null, fetchedAt: new Date().toISOString() };
}

async function fetchLatest() {
  try {
    const v = await fetchCoinGeckoLatest();
    if (!(v.usdtDominance > 0)) throw apiError('CoinGecko sin USDT.D, probando CMC');
    return v;
  } catch (e) {
    console.warn('[GLOBAL] CoinGecko falló, probando CMC:', e.message);
    try { return await fetchCoinMarketCapLatest(); }
    catch (e2) { throw apiError(`No se pudieron cargar métricas. CoinGecko: ${e.message} CMC: ${e2.message}`, 502); }
  }
}

function latestHandler(_req, res) {
  const now = Date.now();
  if (latestCache.value && latestCache.expires > now) return res.json({ ok: true, data: latestCache.value, cacheSeconds: Math.ceil((latestCache.expires - now) / 1000) });
  if (!latestCache.pending) {
    latestCache.pending = fetchLatest().then(v => { latestCache = { value: v, expires: Date.now() + 10 * 60 * 1000, pending: null }; return v; }).catch(e => { latestCache.pending = null; throw e; });
  }
  latestCache.pending.then(d => res.json({ ok: true, data: d, cacheSeconds: 600 })).catch(e => {
    console.error('[GLOBAL]', e.message);
    if (!res.headersSent) {
      if (latestCache.value) return res.json({ ok: true, data: { ...latestCache.value, stale: true, warning: e.message }, cacheSeconds: 0 });
      res.status(e.status || 502).json({ ok: false, error: e.message });
    }
  });
}

function nearestAtOrBefore(points, ts) {
  let lo = 0, hi = points.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (points[mid][0] <= ts) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  return found >= 0 ? points[found] : null;
}

async function fetchHistoryFree(days) {
  const daysNum = Number(days);
  const end = Date.now(), start = end - daysNum * 24 * 60 * 60 * 1000;
  const interval = daysNum === 1 ? '1h' : '1d';
  const cmc = await cmcDataApi('/global-metrics/quotes/historical', { timeStart: new Date(start).toISOString(), timeEnd: new Date(end).toISOString(), interval });
  const quotes = cmc?.data?.quotes || cmc?.data || [];
  if (!Array.isArray(quotes) || quotes.length < 2) throw apiError('CMC no devolvió histórico suficiente.', 502);
  let usdtPoints = [];
  try { const t = await coinGecko('/coins/tether/market_chart', { vs_currency: 'usd', days: String(days) }); usdtPoints = t?.market_caps || []; } catch {}
  const output = { btcDominance: [], usdtDominance: [], total2: [], total3: [] };
  for (const q of quotes) {
    const ts = Date.parse(q?.timestamp || q?.time || '');
    const usd = q?.quote?.USD || q?.USD || {};
    const total = number(usd.total_market_cap);
    const btcPct = number(usd.btc_dominance ?? q?.btc_dominance);
    const ethPct = number(usd.eth_dominance ?? q?.eth_dominance);
    if (!(total > 0) || !(btcPct > 0) || !(ethPct > 0) || !Number.isFinite(ts)) continue;
    const btcCap = total * btcPct / 100, ethCap = total * ethPct / 100;
    const sec = Math.floor(ts / 1000);
    output.btcDominance.push({ time: sec, value: btcPct });
    output.total2.push({ time: sec, value: Math.max(0, total - btcCap) });
    output.total3.push({ time: sec, value: Math.max(0, total - btcCap - ethCap) });
    const near = nearestAtOrBefore(usdtPoints, ts);
    if (near) { const c = number(near[1]); if (c > 0) output.usdtDominance.push({ time: sec, value: c / total * 100 }); }
  }
  if (!Object.values(output).some(p => p.length > 1)) throw apiError('No se pudo alinear histórico.', 502);
  return { days: daysNum, granularity: daysNum === 1 ? 'aproximadamente horaria' : 'diaria', series: output, source: 'CoinMarketCap Public + CoinGecko Free', fetchedAt: new Date().toISOString() };
}

async function fetchHistory(days) { return fetchHistoryFree(days); }

function historyHandler(req, res) {
  const days = String(req.query.days || '30');
  if (!allowedDays.has(days)) return res.status(400).json({ ok: false, error: 'Período inválido. Usa 1, 7, 30, 90 o 365 días.' });
  const key = `${days}`;
  const cached = historyCache.get(key);
  if (cached && cached.expires > Date.now()) return res.json({ ok: true, data: cached.value, cacheSeconds: Math.ceil((cached.expires - Date.now()) / 1000) });
  if (!cached?.pending) {
    const pending = fetchHistory(days).then(v => { historyCache.set(key, { value: v, expires: Date.now() + 30 * 60 * 1000, pending: null }); return v; }).catch(e => { historyCache.delete(key); throw e; });
    historyCache.set(key, { expires: 0, value: null, pending });
  }
  historyCache.get(key).pending.then(d => res.json({ ok: true, data: d, cacheSeconds: 1800 })).catch(e => {
    console.error('[GLOBAL HISTORY]', e.message);
    if (!res.headersSent) res.status(e.status || 502).json({ ok: false, error: e.message });
  });
}

export function registerGlobalMarketRoutes(app) {
  app.get('/api/global-market/latest', latestHandler);
  app.get('/api/global-market/history', historyHandler);
}
