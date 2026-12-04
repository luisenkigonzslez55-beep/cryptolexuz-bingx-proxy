/* CRYPTOLEXUZ — API de dominancia y capitalización global V4
   Actual: CoinGecko con respaldo CoinMarketCap keyless.
   Histórico: CoinGecko Pro. Las claves se leen solo del entorno de Render.
   No ejecuta operaciones ni genera señales.
*/
const API_DEMO = 'https://api.coingecko.com/api/v3';
const API_PRO = 'https://pro-api.coingecko.com/api/v3';
const API_CMC_PUBLIC = 'https://pro-api.coinmarketcap.com/public-api';
const API_CMC = 'https://pro-api.coinmarketcap.com';
const ids = ['bitcoin', 'ethereum', 'tether'];
const allowedDays = new Set(['1', '7', '30', '90', '365']);
const number = value => value === null || value === undefined || value === '' ? null : Number.isFinite(Number(value)) ? Number(value) : null;

let latestCache = { expires: 0, value: null, pending: null };
const historyCache = new Map();

function apiError(message, status = 502) {
  const error = new Error(message);
  error.status = status;
  return error;
}

async function coinGecko(path, params = {}, historical = false) {
  const proKey = String(process.env.COINGECKO_PRO_API_KEY || '').trim();
  const demoKey = String(process.env.COINGECKO_DEMO_API_KEY || '').trim();
  if (historical && !proKey) {
    throw apiError('El histórico de capitalización global requiere COINGECKO_PRO_API_KEY (plan de pago de CoinGecko). Los valores actuales sí funcionan sin esa clave.', 501);
  }
  const base = proKey ? API_PRO : API_DEMO;
  const url = new URL(String(path).replace(/^\/+/, ''), base + '/');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const headers = { Accept: 'application/json' };
  if (proKey) headers['x-cg-pro-api-key'] = proKey;
  else if (demoKey) headers['x-cg-demo-api-key'] = demoKey;
  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  } catch (error) {
    throw apiError(error?.name === 'TimeoutError' ? 'CoinGecko tardó demasiado en responder.' : 'No se pudo conectar con CoinGecko.', 502);
  }
  if (!response.ok) {
    if (response.status === 429) throw apiError('CoinGecko aplicó su límite de consultas. Espera un momento e inténtalo de nuevo.', 429);
    if (response.status === 401 || response.status === 403) throw apiError('CoinGecko rechazó la clave API o el acceso a este endpoint.', 502);
    throw apiError(`CoinGecko respondió HTTP ${response.status}.`, 502);
  }
  try { return await response.json(); }
  catch { throw apiError('CoinGecko devolvió datos con formato no válido.', 502); }
}

async function coinMarketCap(path, params = {}) {
  const apiKey = String(process.env.COINMARKETCAP_API_KEY || '').trim();
  const base = apiKey ? API_CMC : API_CMC_PUBLIC;
  const url = new URL(String(path).replace(/^\/+/, ''), base + '/');
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }
  const headers = { Accept: 'application/json' };
  if (apiKey) headers['X-CMC_PRO_API_KEY'] = apiKey;
  let response;
  try {
    response = await fetch(url, { headers, signal: AbortSignal.timeout(12000) });
  } catch (error) {
    throw apiError(error?.name === 'TimeoutError' ? 'CoinMarketCap tardó demasiado en responder.' : 'No se pudo conectar con CoinMarketCap.', 502);
  }
  if (!response.ok) {
    if (response.status === 429) throw apiError('CoinMarketCap limitó temporalmente las consultas públicas. Inténtalo más tarde.', 429);
    throw apiError(`CoinMarketCap respondió HTTP ${response.status}.`, 502);
  }
  let result;
  try { result = await response.json(); }
  catch { throw apiError('CoinMarketCap devolvió datos con formato no válido.', 502); }
  if (Number(result?.status?.error_code || 0) !== 0) {
    throw apiError(String(result?.status?.error_message || 'CoinMarketCap no pudo entregar datos actuales.'), 502);
  }
  return result;
}

function buildMetrics(globalResponse, marketRows, source = 'CoinGecko') {
  const total = number(globalResponse?.data?.total_market_cap?.usd);
  const byId = new Map((Array.isArray(marketRows) ? marketRows : []).map(row => [row.id, number(row.market_cap)]));
  const btc = byId.get('bitcoin'), eth = byId.get('ethereum'), usdt = byId.get('tether');
  if (!(total > 0) || !(btc > 0) || !(eth > 0) || !(usdt > 0)) {
    throw apiError('Faltan datos de capitalización para calcular las métricas globales.', 502);
  }
  return {
    totalMarketCap: total,
    btcMarketCap: btc,
    ethMarketCap: eth,
    usdtMarketCap: usdt,
    btcDominance: btc / total * 100,
    usdtDominance: usdt / total * 100,
    total2: Math.max(0, total - btc),
    total3: Math.max(0, total - btc - eth),
    source,
    updatedAt: number(globalResponse?.data?.updated_at) ? new Date(Number(globalResponse.data.updated_at) * 1000).toISOString() : null,
    fetchedAt: new Date().toISOString()
  };
}

async function fetchCoinGeckoLatest() {
  const response = await coinGecko('/global');
  const market = response?.data;
  const total = number(market?.total_market_cap?.usd);
  const percentages = market?.market_cap_percentage || {};
  const btcPct = number(percentages.bitcoin), ethPct = number(percentages.ethereum);
  const usdtPct = number(percentages.tether ?? percentages.usdt);
  if (!(total > 0) || !(btcPct > 0) || !(ethPct > 0)) {
    throw apiError('CoinGecko no incluyó capitalización total y porcentajes de BTC y ETH en la respuesta global.', 502);
  }
  const btc = total * btcPct / 100, eth = total * ethPct / 100, usdt = usdtPct > 0 ? total * usdtPct / 100 : null;
  return {
    totalMarketCap: total, btcMarketCap: btc, ethMarketCap: eth, usdtMarketCap: usdt,
    btcDominance: btcPct, usdtDominance: usdtPct > 0 ? usdtPct : null,
    total2: Math.max(0, total - btc), total3: Math.max(0, total - btc - eth),
    source: 'CoinGecko Global',
    updatedAt: number(market?.updated_at) ? new Date(Number(market.updated_at) * 1000).toISOString() : null,
    fetchedAt: new Date().toISOString()
  };
}

function coinMarketCapRow(response, id) {
  const data = response?.data;
  if (Array.isArray(data)) return data.find(row => String(row?.id) === String(id));
  return data?.[String(id)] || null;
}

async function fetchCoinMarketCapLatest() {
  const globalResponse = await coinMarketCap('/v1/global-metrics/quotes/latest', { convert: 'USD' });
  let quotesResponse = null;
  try {
    quotesResponse = await coinMarketCap('/v3/cryptocurrency/quotes/latest', { id: '1,1027,825', convert: 'USD' });
  } catch (error) {
    console.warn('[GLOBAL MARKET] CoinMarketCap global metrics sí respondió; faltó la cotización individual:', error.message);
  }
  const global = globalResponse?.data;
  const total = number(global?.quote?.USD?.total_market_cap);
  const btcRow = coinMarketCapRow(quotesResponse, 1), ethRow = coinMarketCapRow(quotesResponse, 1027);
  const btcPct = number(global?.btc_dominance), ethPct = number(global?.eth_dominance);
  const btc = number(btcRow?.quote?.USD?.market_cap) ?? (btcPct > 0 && total > 0 ? total * btcPct / 100 : null);
  const eth = number(ethRow?.quote?.USD?.market_cap) ?? (ethPct > 0 && total > 0 ? total * ethPct / 100 : null);
  const usdt = number(coinMarketCapRow(quotesResponse, 825)?.quote?.USD?.market_cap);
  if (!(total > 0) || !(btc > 0)) {
    throw apiError('CoinMarketCap no entregó la capitalización total y la dominancia de BTC.', 502);
  }
  const stamp = global?.last_updated || globalResponse?.status?.timestamp || null;
  return {
    totalMarketCap: total,
    btcMarketCap: btc,
    ethMarketCap: eth,
    usdtMarketCap: usdt,
    btcDominance: btcPct > 0 ? btcPct : btc / total * 100,
    usdtDominance: usdt > 0 ? usdt / total * 100 : null,
    total2: Math.max(0, total - btc),
    total3: eth > 0 ? Math.max(0, total - btc - eth) : null,
    source: 'CoinMarketCap',
    updatedAt: stamp && Number.isFinite(Date.parse(stamp)) ? new Date(stamp).toISOString() : null,
    fetchedAt: new Date().toISOString()
  };
}

async function fetchLatest() {
  try { return await fetchCoinGeckoLatest(); }
  catch (primaryError) {
    console.warn('[GLOBAL MARKET] CoinGecko falló; probando CoinMarketCap:', primaryError.message);
    try { return await fetchCoinMarketCapLatest(); }
    catch (fallbackError) {
      throw apiError(`No se pudieron cargar las métricas actuales. CoinGecko: ${primaryError.message} CoinMarketCap: ${fallbackError.message}`, fallbackError.status || primaryError.status || 502);
    }
  }
}

function latestHandler(_req, res) {
  const now = Date.now();
  if (latestCache.value && latestCache.expires > now) return res.json({ ok: true, data: latestCache.value, cacheSeconds: Math.ceil((latestCache.expires - now) / 1000) });
  if (!latestCache.pending) {
    latestCache.pending = fetchLatest().then(value => {
      latestCache = { value, expires: Date.now() + 10 * 60 * 1000, pending: null };
      return value;
    }).catch(error => {
      latestCache.pending = null;
      throw error;
    });
  }
  latestCache.pending.then(data => res.json({ ok: true, data, cacheSeconds: 600 })).catch(error => {
    console.error('[GLOBAL MARKET]', error.message);
    if (!res.headersSent) {
      if (latestCache.value) return res.json({ ok: true, data: { ...latestCache.value, stale: true, warning: error.message }, cacheSeconds: 0 });
      res.status(error.status || 502).json({ ok: false, error: error.message });
    }
  });
}

function nearestAtOrBefore(points, timestamp) {
  let low = 0, high = points.length - 1, found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (points[mid][0] <= timestamp) { found = mid; low = mid + 1; }
    else high = mid - 1;
  }
  return found >= 0 ? points[found] : null;
}

function makeHistorySeries(globalRows, coinRows, days) {
  const totalPoints = Array.isArray(globalRows) ? globalRows : [];
  const btcPoints = coinRows.bitcoin?.market_caps || [];
  const ethPoints = coinRows.ethereum?.market_caps || [];
  const usdtPoints = coinRows.tether?.market_caps || [];
  const maxGap = Number(days) === 1 ? 3 * 60 * 60 * 1000 : 36 * 60 * 60 * 1000;
  const output = { btcDominance: [], usdtDominance: [], total2: [], total3: [] };
  for (const [time, rawTotal] of totalPoints) {
    const total = number(rawTotal), btc = nearestAtOrBefore(btcPoints, time), eth = nearestAtOrBefore(ethPoints, time), usdt = nearestAtOrBefore(usdtPoints, time);
    if (!(total > 0) || !btc || !eth || !usdt || time - btc[0] > maxGap || time - eth[0] > maxGap || time - usdt[0] > maxGap) continue;
    const btcCap = number(btc[1]), ethCap = number(eth[1]), usdtCap = number(usdt[1]);
    if (!(btcCap > 0) || !(ethCap > 0) || !(usdtCap > 0)) continue;
    const seconds = Math.floor(time / 1000);
    output.btcDominance.push({ time: seconds, value: btcCap / total * 100 });
    output.usdtDominance.push({ time: seconds, value: usdtCap / total * 100 });
    output.total2.push({ time: seconds, value: Math.max(0, total - btcCap) });
    output.total3.push({ time: seconds, value: Math.max(0, total - btcCap - ethCap) });
  }
  return output;
}

async function fetchHistory(days) {
  const [globalResponse, ...coinResponses] = await Promise.all([
    coinGecko('/global/market_cap_chart', { vs_currency: 'usd', days }, true),
    ...ids.map(id => coinGecko(`/coins/${id}/market_chart`, { vs_currency: 'usd', days }, true))
  ]);
  let globalRows = globalResponse?.market_cap_chart;
  if (!Array.isArray(globalRows)) globalRows = globalRows?.market_cap || globalResponse?.total_market_cap || [];
  const coinRows = Object.fromEntries(ids.map((id, index) => [id, coinResponses[index]]));
  const series = makeHistorySeries(globalRows, coinRows, days);
  if (!Object.values(series).some(points => points.length > 1)) throw apiError('CoinGecko no devolvió suficientes puntos históricos alineados para este período.', 502);
  return { days: Number(days), granularity: Number(days) === 1 ? 'aproximadamente horaria' : 'diaria', series, source: 'CoinGecko', fetchedAt: new Date().toISOString() };
}

function historyHandler(req, res) {
  const days = String(req.query.days || '30');
  if (!allowedDays.has(days)) return res.status(400).json({ ok: false, error: 'Período inválido. Usa 1, 7, 30, 90 o 365 días.' });
  if (!process.env.COINGECKO_PRO_API_KEY) return res.status(501).json({ ok: false, error: 'El histórico de capitalización global requiere una clave CoinGecko de plan de pago. Las métricas actuales están disponibles sin ella.' });
  const key = `${days}`;
  const cached = historyCache.get(key);
  if (cached && cached.expires > Date.now()) return res.json({ ok: true, data: cached.value, cacheSeconds: Math.ceil((cached.expires - Date.now()) / 1000) });
  if (!cached?.pending) {
    const pending = fetchHistory(days).then(value => {
      historyCache.set(key, { value, expires: Date.now() + 30 * 60 * 1000, pending: null });
      return value;
    }).catch(error => {
      historyCache.delete(key);
      throw error;
    });
    historyCache.set(key, { expires: 0, value: null, pending });
  }
  historyCache.get(key).pending.then(data => res.json({ ok: true, data, cacheSeconds: 1800 })).catch(error => {
    console.error('[GLOBAL MARKET HISTORY]', error.message);
    if (!res.headersSent) res.status(error.status || 502).json({ ok: false, error: error.message });
  });
}

export function registerGlobalMarketRoutes(app) {
  app.get('/api/global-market/latest', latestHandler);
  app.get('/api/global-market/history', historyHandler);
}
