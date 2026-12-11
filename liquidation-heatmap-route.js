const WINDOW = Object.freeze({
  '15m': {tf:'5m',hours:1,seconds:300},
  '1h': {tf:'5m',hours:1,seconds:300},
  '4h': {tf:'5m',hours:4,seconds:300},
  '24h': {tf:'15m',hours:24,seconds:900},
  '7d': {tf:'1h',hours:168,seconds:3600},
  '30d': {tf:'4h',hours:720,seconds:14400},
});
const PROVIDER='https://api.blockmetric.io/v1/heatmap/BTC';
const CREDIT={name:'Data by Blockmetric',url:'https://blockmetric.io/'};
const apiError=(message,status)=>Object.assign(new Error(message),{status});

async function download(config,{token,fetcher,now}){
  const url=new URL(PROVIDER);
  for(const [k,v] of Object.entries({tf:config.tf,hours:config.hours,cells:'total',venue:'hyperliquid'}))url.searchParams.set(k,String(v));
  const res=await fetcher(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)throw apiError('Fuente temporalmente no disponible.',502);
  const b=await res.json(),d=b?.data,m=b?.meta;
  if(!['display','enterprise'].includes(m?.license?.id))throw apiError('La fuente no está habilitada para mostrar datos en esta aplicación.',503);
  if(m?.warnings?.some?.(w=>w?.code==='clamped'))throw apiError('La fuente no cubre este rango.',503);
  const updated=Date.parse(d?.updatedAt??m?.updatedAt)/1000,clock=now()/1000;
  if(d?.coin!=='BTC'||String(d.source??m?.source).toLowerCase()!=='hyperliquid'||d.tf!==config.tf||
     !Number.isFinite(updated)||updated>clock+60||clock-updated>Math.max(1800,config.seconds*2))throw apiError('La fuente no entregó una actualización vigente.',502);
  if(!Number.isFinite(d.bucketSize)||d.bucketSize<=0||
     !Array.isArray(d.times)||!Array.isArray(d.prices)||!Array.isArray(d.cells)||
     !d.times.length||!d.prices.length||d.times.length>320||d.prices.length>600||d.times.length!==d.cells.length)throw apiError('Datos del mapa no válidos.',502);
  const columns=d.times.map(s=>Date.parse(s)/1000);
  if(columns.some((s,i)=>!Number.isFinite(s)||(i&&s<=columns[i-1]))||
     d.prices.some((p,i)=>!Number.isFinite(p)||(i&&p<=d.prices[i-1]))||
     d.cells.some(row=>!Array.isArray(row)||row.length!==d.prices.length||row.some(v=>!Number.isFinite(v)||v<0)))throw apiError('Datos del mapa no válidos.',502);
  return {asOf:updated,source:'Hyperliquid',symbol:'BTC-USDT',stepSeconds:config.seconds,credit:CREDIT,data:{
    prices:d.prices,times:columns,cells:d.cells,bucketSize:d.bucketSize,hasSnapshot:d.hasSnapshot
  }};
}

export function registerLiquidationHeatmap(app,{token=process.env.BLOCKMETRIC_HEATMAP_KEY,fetcher=fetch,now=Date.now}={}){
  const cache=new Map(),pending=new Map();let retryAfter=0;
  app.get('/api/liquidation-heatmap',async(req,res)=>{
    const {symbol,range}=req.query;
    if(symbol!=='BTC-USDT'||typeof range!=='string'||!Object.hasOwn(WINDOW,range))return res.status(400).json({error:'Activo o rango no disponible.'});
    if(!token)return res.status(503).json({error:'La fuente del mapa todavía no está conectada.'});
    const cfg=WINDOW[range],id=cfg.tf+':'+cfg.hours,item=cache.get(id);
    try{
      let value=item?.expires>now()?item.data:null;
      if(!value){
        if(retryAfter>now()&&!pending.has(id))throw apiError('Fuente temporalmente no disponible.',503);
        if(!pending.has(id)){
          const task=download(cfg,{token,fetcher,now}).then(data=>{
            cache.set(id,{data,expires:now()+100000});return data;
          }).catch(error=>{retryAfter=now()+15000;throw error;}).finally(()=>pending.delete(id));
          pending.set(id,task);
        }
        value=await pending.get(id);
      }
      res.set('Cache-Control','public, max-age=60').json({...value,range});
    }catch(error){res.status(error.status||502).json({error:error.status?error.message:'Fuente temporalmente no disponible.'});}
  });
}
