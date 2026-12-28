import { createHmac } from "node:crypto";

const RANGES = new Set(["12h", "1d", "1w", "1M", "3M", "1y"]);
const PATH = "/openApi/swap/v1/liquidation/heatmap";
const error = (status, message) => Object.assign(new Error(message), { status });
const finite = v => v !== "" && v != null && Number.isFinite(Number(v));

export function normalizeHeatmap(data, interval) {
  const { timeAxis, priceAxis, points, klines, maxIntensity, updateTime, intensityUnit } = data || {};
  const ordered = values => Array.isArray(values) && values.length >= 2 && values.length <= 5000 &&
    values.every((v, i) => finite(v) && +v > 0 && (!i || +v > +values[i - 1]));
  if (data?.symbol !== "BTC-USDT" || data?.interval !== interval || intensityUnit !== "modelIntensity" ||
      !ordered(timeAxis) || !ordered(priceAxis) || !Array.isArray(points) || points.length > 500000 ||
      !Array.isArray(klines) || klines.length > 5000 ||
      !finite(maxIntensity) || +maxIntensity <= 0 || !finite(updateTime) || +updateTime < 1e12 || +updateTime > 1e14 ||
      !points.every(p => Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < timeAxis.length &&
        Number.isInteger(p[1]) && p[1] >= 0 && p[1] < priceAxis.length && finite(p[2]) && +p[2] >= 0 && +p[2] <= +maxIntensity))
    throw error(502, "BingX no devolvió un mapa válido.");
  const candles = klines.flatMap(c => c && [c.time,c.open,c.high,c.low,c.close].every(finite) &&
    +c.high >= Math.max(+c.open,+c.close) && +c.low <= Math.min(+c.open,+c.close) && +c.low > 0
    ? [{time:+c.time,open:+c.open,high:+c.high,low:+c.low,close:+c.close}] : []);
  return {source:"BingX",symbol:"BTC-USDT",interval,timeAxis:timeAxis.map(Number),priceAxis:priceAxis.map(Number),
    points:points.map(([t,p,i])=>[t,p,+i]),klines:candles,maxIntensity:+maxIntensity,updateTime:+updateTime,intensityUnit};
}

export function createHeatmapHandler({ env = process.env, fetcher = fetch, now = Date.now } = {}) {
  const cache = new Map(), pending = new Map();
  let lastRequest = -Infinity;
  async function request(interval, key, secret) {
    const query = new URLSearchParams({ interval, symbol:"BTC-USDT", timestamp:String(now()) }).toString();
    const signature = createHmac("sha256", secret).update(query).digest("hex");
    const response = await fetcher("https://open-api.bingx.com"+PATH+"?"+query+"&signature="+signature,
      { headers:{"X-BX-APIKEY":key,Accept:"application/json"},signal:AbortSignal.timeout(9000),redirect:"error" });
    if (!response.ok) throw error(502,"BingX no respondió al mapa de liquidaciones.");
    const body = await response.json();
    if (body?.code !== 0) throw error(502,"BingX no autorizó la consulta o no hay datos para este periodo.");
    return normalizeHeatmap(body.data, interval);
  }
  return async (req,res) => {
    res.set("Cache-Control","no-store");
    const interval = req.query.interval ?? "1M";
    if (!RANGES.has(interval)) return res.status(400).json({error:"Periodo inválido."});
    const key = env.BINGX_HEATMAP_API_KEY, secret = env.BINGX_HEATMAP_API_SECRET;
    if (!key || !secret) return res.status(503).json({error:"El mapa de BingX aún no tiene acceso configurado."});
    const saved = cache.get(interval);
    if (saved && saved.until > now()) return res.json(saved.data);
    try {
      if (!pending.has(interval)) {
        if (now() - lastRequest < 1100) return res.status(429).json({error:"Espera un momento y vuelve a intentarlo."});
        lastRequest = now();
        pending.set(interval,request(interval,key,secret).then(data=>{
          cache.set(interval,{data,until:now()+60000});
          return data;
        }).finally(()=>pending.delete(interval)));
      }
      return res.json(await pending.get(interval));
    } catch (e) {
      return res.status(e.status||502).json({error:e.status?e.message:"No se pudo consultar el mapa de BingX."});
    }
  };
}
