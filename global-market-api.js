/* CRYPTOLEXUZ — API global V6.9 VELAS + TEMPORALIDAD
   ?days=1&interval=15m | 1h | 4h | 1d
*/
const API_DEMO = 'https://api.coingecko.com/api/v3';
const API_PRO = 'https://pro-api.coingecko.com/api/v3';
const API_CMC_PUBLIC = 'https://pro-api.coinmarketcap.com/public-api';
const API_CMC = 'https://pro-api.coinmarketcap.com';
const API_CMC_DATA = 'https://api.coinmarketcap.com/data-api/v3';
const API_PAPRIKA = 'https://api.coinpaprika.com/v1';
const allowedDays = new Set(['1', '7', '30', '90', '365']);
const allowedIntervals = new Set(['15m', '1h', '4h', '1d']);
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
  const urlFor = (base) => {
    const u = new URL(String(path).replace(/^\/+/, ''), base + '/');
    for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, String(v));
    return u.toString();
  };
  if (proKey) {
    try { return await fetchJSON(urlFor(API_PRO), { 'x-cg-pro-api-key': proKey }); }
    catch (e) { if (e.status !== 402 && e.status !== 401) throw e; }
  }
  const h = {};
  if (demoKey) h['x-cg-demo-api-key'] = demoKey;
  return fetchJSON(urlFor(API_DEMO), h);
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
async function paprikaHistory(daysNum, interval) {
  const latest = await fetchLatest();
  const start = new Date(Date.now() - daysNum * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const paprikaInterval = interval === '15m' ? '15m' : interval === '1h' ? '1h' : interval === '4h' ? '4h' : '1d';
  async function hist(id) {
    const j = await fetchJSON(`${API_PAPRIKA}/tickers/${id}/historical?start=${start}&interval=${paprikaInterval}`);
    if (!Array.isArray(j) || j.length < 2) throw apiError(`Paprika sin hist ${id}`, 502);
    return j.map(p => ({ time: Math.floor(new Date(p.timestamp).getTime() / 1000), cap: number(p.market_cap) })).filter(p => p.cap > 0);
  }
  const btcH = await hist('btc-bitcoin');
  await sleep(300);
  const ethH = await hist('eth-ethereum');
  await sleep(300);
  const usdtH = await hist('usdt-tether');
  const findNear = (arr, t) => { let best = null, bd = Infinity; for (const p of arr) { const d = Math.abs(p.time - t); if (d < bd) { bd = d; best = p; } } return bd < 36 * 60 * 60 ? best : null; };
  const out = { btcDominance: [], usdtDominance: [], total2: [], total3: [] };
  const btcDom = latest.btcDominance / 100;
  for (const b of btcH) {
    const e = findNear(ethH, b.time);
    const u = findNear(usdtH, b.time);
    if (!e) continue;
    const ratio = (b.cap / (e.cap + (u ? u.cap : 0) + 1)) / (latest.btcMarketCap / (latest.ethMarketCap + latest.usdtMarketCap + 1));
    const estBtcDom = Math.min(0.
