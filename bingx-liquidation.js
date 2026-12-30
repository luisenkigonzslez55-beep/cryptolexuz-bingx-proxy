import { createHmac } from "node:crypto";

const RANGES = new Set(["12h", "1d", "1w", "1M", "3M", "1y"]);
const SYMBOL = /^[A-Z0-9]{2,20}-USDT$/;
const error = (status, message) => Object.assign(new Error(message), { status });
const finite = v => v !== "" && v != null && Number.isFinite(Number(v));

export function normalizeHeatmap(data, interval, symbol = "BTC-USDT") {
  const { timeAxis, priceAxis, points, klines, maxIntensity, updateTime, intensityUnit } = data || {};
  const ordered = values => Array.isArray(values) && values.length >= 2 && values.length <= 5000 &&
    values.every((v, i) => finite(v) && +v > 0 && (!i || +v > +values[i - 1]));
  if (!SYMBOL.test(symbol) || data?.symbol !== symbol || data?.interval !== interval || intensityUnit !== "modelIntensity" ||
      !ordered(timeAxis) || !ordered(priceAxis) || !Array.isArray(points) || points.length > 500000 ||
      !Array.isArray(klines) || klines.length > 5000 ||
      !finite(maxIntensity) || +maxIntensity <= 0 || !finite(updateTime) || +updateTime < 1e12 || +updateTime > 1e14 ||
      !points.every(p => Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 0 && p[0] < timeAxis.length &&
        Number.isInteger(p[1]) && p[1] >= 0 && p[1] < priceAxis.length && finite(p[2]) && +p[2] >= 0 && +p[2] <= +maxIntensity))
    throw error(502, "BingX no devolvió un mapa válido.");
  const candles = klines.flatMap(c => c && [c.time,c.open,c.high,c.low,c.close].every(finite) &&
    +c.high >= Math.max(+c.open,+c.close) && +c.low <= Math.min(+c.open,+c.close) && +c.low > 0
    ? [{time:+c.time,open:+c.open,high:+c.high,low:+c.low,close:+c.close}] : []);
  return {source:"BingX",symbol,interval,timeAxis:timeAxis.map(Number),priceAxis:priceAxis.map(Number),
    points:points.map(([t,p,i])=>[t,p,+i]),klines:candles,maxIntensity:+maxIntensity,updateTime:+updateTime,intensityUnit};
}

export function createHeatmapHandler({ env = process.env, fetcher = fetch, now = Date.now, sleep = ms=>new Promise(r=>setTimeout(r,ms)) } = {}) {
  const cache = new Map(), pending = new Map();
  let queue = Promise.resolve(), lastRequest = -Infinity;
  function signed(path, params, key, secret) {
    // Serialize requests across both endpoints to respect BingX's 1/s heatmap limit.
    const task = queue.then(async()=>{
      const wait = 1100 - (now()-lastRequest);
      if(wait>0) await sleep(wait);
      lastRequest=now();
      const query=new URLSearchParams({...params,timestamp:String(now())}).toString();
      const signature=createHmac("sha256",secret).update(query).digest("hex");
      const response=await fetcher("https://open-api.bingx.com"+path+"?"+query+"&signature="+signature,
        {headers:{"X-BX-APIKEY":key,Accept:"application/json"},signal:AbortSignal.timeout(9000),redirect:"error"});
      if(!response.ok) throw error(502,"BingX no respondió a la consulta.");
      const body=await response.json();
      if(body?.code!==0) throw error(502,"BingX no autorizó la consulta o no hay datos.");
      return body.data;
    });
    queue=task.then(()=>{},()=>{});
    return task;
  }
  function memo(id,ttl,fn){
    const saved=cache.get(id);
    if(saved && saved.until>now()) return Promise.resolve(saved.data);
    if(!pending.has(id)) pending.set(id,fn().then(data=>{
      if(cache.size>=200) cache.delete(cache.keys().next().value);
      cache.set(id,{data,until:now()+ttl});return data;
    }).finally(()=>pending.delete(id)));
    return pending.get(id);
  }
  async function symbols(key,secret){
    return memo("symbols",300000,async()=>{
      const rows=await signed("/openApi/swap/v1/quote/chartSymbols",{},key,secret);
      if(!Array.isArray(rows)) throw error(502,"BingX no devolvió la lista de pares.");
      return [...new Set(rows.filter(r=>r?.chartSupport?.liquidationHeatmap===true && SYMBOL.test(r.symbol)).map(r=>r.symbol))];
    });
  }
  return async (req,res)=>{
    res.set("Cache-Control","no-store");
    const interval=req.query.interval??"1M", symbol=req.query.symbol??"BTC-USDT";
    const list=req.path?.endsWith("/symbols");
    if(!list && (!RANGES.has(interval)||typeof symbol!=="string"||!SYMBOL.test(symbol)))
      return res.status(400).json({error:"Par o periodo inválido."});
    const key=env.BINGX_HEATMAP_API_KEY,secret=env.BINGX_HEATMAP_API_SECRET;
    if(!key||!secret) return res.status(503).json({error:"El mapa de BingX aún no tiene acceso configurado."});
    try{
      const supported=await symbols(key,secret);
      if(list) return res.json({symbols:supported});
      if(!supported.includes(symbol)) return res.status(404).json({error:"BingX no ofrece mapa para este par."});
      const data=await memo(symbol+":"+interval,60000,async()=>normalizeHeatmap(
        await signed("/openApi/swap/v1/liquidation/heatmap",{interval,symbol},key,secret),interval,symbol));
      return res.json(data);
    }catch(e){return res.status(e.status||502).json({error:e.status?e.message:"No se pudo consultar el mapa de BingX."});}
  };
}
