/* CRYPTOLEXUZ — SERVER.JS V18 DEMO BingX VST
   API multi-exchange, operaciones demo VST, precios WS y profundidad Bybit Level 2.
   Historial de profundidad en RAM: se pierde al reiniciar Render.
   No mezcla libros de diferentes exchanges ni inventa liquidez.
*/
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocket, WebSocketServer } from 'ws';

const app=express(),server=http.createServer(app);
const PORT=Number(process.env.PORT||3000);
const origin=process.env.ALLOWED_ORIGIN||'*';
app.disable('x-powered-by');
app.use(cors({origin:origin==='*'?'*':origin.split(',').map(x=>x.trim())}));
app.use(express.json({limit:'32kb'}));
app.use(express.static(path.join(process.cwd(),'public')));
// Operaciones de práctica: host VST fijo y claves solo en variables del servidor.
const DEMO_VST='https://open-api-vst.bingx.com';
const demoSessions=new Map(),demoLoginAttempts=new Map();
const DEMO_SYMBOLS=new Set(['BTC-USDT','ETH-USDT','BNB-USDT','SOL-USDT','XRP-USDT','DOGE-USDT','NCCOGOLD2USD-USDT','NCCO1OILWTI2USD-USDT','NCSKTSLA2USD-USDT','NCSKNVDA2USD-USDT','NCSKSPCX2USD-USDT','NCSKANTHROPIC2USD-USDT','NCSKDELL2USD-USDT','NCSISP5002USD-USDT']);
const demoPin=()=>String(process.env.CRYPTOLEXUZ_DEMO_PIN||'').trim();
const demoKeysReady=()=>Boolean(String(process.env.BINGX_VST_API_KEY||'').trim()&&String(process.env.BINGX_VST_SECRET_KEY||'').trim());
const demoError=(res,status,error)=>res.status(status).json({ok:false,error});
function demoSession(req){const raw=String(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('cl_demo_session=')),token=raw?.slice('cl_demo_session='.length);if(!token)return null;const expiry=demoSessions.get(token);if(!expiry||expiry<Date.now()){demoSessions.delete(token);return null;}return token;}
function secureEqual(a,b){const aa=Buffer.from(String(a)),bb=Buffer.from(String(b));return aa.length===bb.length&&timingSafeEqual(aa,bb);}
function signedVstUrl(route,params){const values={...params,timestamp:Date.now(),recvWindow:5000},query=Object.keys(values).sort().map(k=>`${encodeURIComponent(k)}=${encodeURIComponent(String(values[k]))}`).join('&'),signature=createHmac('sha256',String(process.env.BINGX_VST_SECRET_KEY).trim()).update(query).digest('hex');return {url:`${DEMO_VST}${route}?${query}&signature=${signature}`,key:String(process.env.BINGX_VST_API_KEY).trim()};}
async function vstPositionMode(){const signed=signedVstUrl('/openApi/swap/v1/positionSide/dual',{}),response=await fetch(signed.url,{headers:{'X-BX-APIKEY':signed.key,Accept:'application/json'},signal:AbortSignal.timeout(10000)}),json=await response.json();if(!response.ok||Number(json?.code)!==0)throw new Error(String(json?.msg||`No se pudo leer el modo de posición BingX (${response.status})`));return Boolean(json?.data?.dualSidePosition);}
async function vstRequest(method,route,params={}){const signed=signedVstUrl(route,params),response=await fetch(signed.url,{method,headers:{'X-BX-APIKEY':signed.key,Accept:'application/json'},signal:AbortSignal.timeout(12000)});let json;try{json=await response.json();}catch{throw new Error('BingX VST devolvió una respuesta no válida.');}if(!response.ok||Number(json?.code)!==0)throw new Error(String(json?.msg||`BingX VST respondió HTTP ${response.status}`));return json.data;}
app.get('/api/demo/status',(req,res)=>res.json({ok:true,configured:Boolean(demoPin()&&demoKeysReady()),authenticated:Boolean(demoSession(req)),environment:'BingX VST · simulación'}));
app.post('/api/demo/auth/login',(req,res)=>{const pin=demoPin();if(!pin||!demoKeysReady())return demoError(res,503,'El modo demo no está configurado en el servidor.');const ip=String(req.ip||req.socket?.remoteAddress||'unknown'),now=Date.now(),prior=demoLoginAttempts.get(ip);if(prior&&prior.until>now&&prior.count>=8)return demoError(res,429,'Demasiados intentos. Espera quince minutos.');if(!secureEqual(req.body?.pin||'',pin)){const attempt=prior&&prior.until>now?prior:{count:0,until:now+15*60*1000};attempt.count++;demoLoginAttempts.set(ip,attempt);return demoError(res,401,'PIN incorrecto.');}demoLoginAttempts.delete(ip);const token=randomBytes(32).toString('hex');demoSessions.set(token,now+12*60*60*1000);res.setHeader('Set-Cookie',`cl_demo_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`);res.json({ok:true,environment:'BingX VST · simulación'});});
app.post('/api/demo/auth/logout',(req,res)=>{const token=demoSession(req);if(token)demoSessions.delete(token);res.setHeader('Set-Cookie','cl_demo_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');res.json({ok:true});});
app.get('/api/demo/balance',async(req,res)=>{
  if(!demoSession(req))return demoError(res,401,'Inicia sesión en el modo demo.');
  if(!demoKeysReady())return demoError(res,503,'Faltan las credenciales VST de BingX en el servidor.');
  try{const data=await vstRequest('GET','/openApi/swap/v3/user/balance',{});return res.json({ok:true,data:Array.isArray(data)?data:[]});}
  catch(error){return demoError(res,502,`No se pudo consultar el saldo VST: ${error.message}`);}
});
app.get('/api/demo/positions',async(req,res)=>{
  if(!demoSession(req))return demoError(res,401,'Inicia sesión en el modo demo.');
  if(!demoKeysReady())return demoError(res,503,'Faltan las credenciales VST de BingX en el servidor.');
  try{const data=await vstRequest('GET','/openApi/swap/v2/user/positions',req.query.symbol?{symbol:String(req.query.symbol).toUpperCase()}:{});return res.json({ok:true,data:Array.isArray(data)?data:[]});}
  catch(error){return demoError(res,502,`No se pudieron consultar las posiciones VST: ${error.message}`);}
});
app.get('/api/demo/open-orders',async(req,res)=>{
  if(!demoSession(req))return demoError(res,401,'Inicia sesión en el modo demo.');
  if(!demoKeysReady())return demoError(res,503,'Faltan las credenciales VST de BingX en el servidor.');
  try{const data=await vstRequest('GET','/openApi/swap/v2/trade/openOrders',req.query.symbol?{symbol:String(req.query.symbol).toUpperCase()}:{});return res.json({ok:true,data:Array.isArray(data)?data:[]});}
  catch(error){return demoError(res,502,`No se pudieron consultar las órdenes VST: ${error.message}`);}
});
app.get('/api/demo/order-history',async(req,res)=>{
  if(!demoSession(req))return demoError(res,401,'Inicia sesión en el modo demo.');
  if(!demoKeysReady())return demoError(res,503,'Faltan las credenciales VST de BingX en el servidor.');
  const endTime=Date.now(),startTime=endTime-7*24*60*60*1000;
  try{const data=await vstRequest('GET','/openApi/swap/v2/trade/allOrders',{...(req.query.symbol?{symbol:String(req.query.symbol).toUpperCase()}:{}),startTime,endTime});return res.json({ok:true,data:Array.isArray(data)?data:[]});}
  catch(error){return demoError(res,502,`No se pudo consultar el historial VST: ${error.message}`);}
});
app.post('/api/demo/close-position',async(req,res)=>{
  if(!demoSession(req))return demoError(res,401,'Inicia sesión en el modo demo.');
  if(!demoKeysReady())return demoError(res,503,'Faltan las credenciales VST de BingX en el servidor.');
  const positionId=String(req.body?.positionId||'').trim();
  if(!/^\d{1,30}$/.test(positionId))return demoError(res,400,'ID de posición inválido.');
  try{
    const positions=await vstRequest('GET','/openApi/swap/v2/user/positions',{});
    const position=(Array.isArray(positions)?positions:[]).find(item=>String(item.positionId)===positionId&&Number(item.positionAmt)!==0);
    if(!position)return demoError(res,404,'La posición ya no aparece abierta en BingX VST.');
    const data=await vstRequest('POST','/openApi/swap/v1/trade/closePosition',{positionId});
    return res.json({ok:true,data,environment:'BingX VST · simulación'});
  }catch(error){return demoError(res,502,`No se pudo cerrar la posición VST: ${error.message}`);}
});
app.post('/api/demo/order',async(req,res)=>{
  if(!demoSession(req))return demoError(res,401,'Inicia sesión en el modo demo.');
  if(!demoKeysReady())return demoError(res,503,'Faltan las credenciales VST de BingX en el servidor.');

  const body=req.body||{};
  const symbol=String(body.symbol||'').toUpperCase();
  const direction=String(body.direction||'').toUpperCase();
  const type=String(body.type||'').toUpperCase();
  const quantity=Number(body.quantity);
  const price=Number(body.price);
  const referencePrice=Number(body.referencePrice);
  const marginType=String(body.marginType||'ISOLATED').toUpperCase();
  const leverage=Number(body.leverage);
  const takeProfit=body.takeProfitEnabled===true?Number(body.takeProfit):null;
  const stopLoss=body.stopLossEnabled===true?Number(body.stopLoss):null;

  if(!DEMO_SYMBOLS.has(symbol))return demoError(res,400,'Activo no permitido para órdenes demo.');
  if(!['LONG','SHORT'].includes(direction))return demoError(res,400,'Dirección inválida.');
  if(!['MARKET','LIMIT'].includes(type))return demoError(res,400,'Tipo de orden inválido.');
  if(!Number.isFinite(quantity)||quantity<=0)return demoError(res,400,'La cantidad debe ser mayor que cero.');
  if(type==='LIMIT'&&(!Number.isFinite(price)||price<=0))return demoError(res,400,'El precio límite debe ser mayor que cero.');
  if(!Number.isFinite(referencePrice)||referencePrice<=0)return demoError(res,400,'Precio de referencia inválido.');
  if(!['ISOLATED','CROSSED'].includes(marginType))return demoError(res,400,'Tipo de margen inválido.');
  if(!Number.isInteger(leverage)||leverage<1||leverage>125)return demoError(res,400,'El apalancamiento debe ser un entero de 1 a 125.');
  if(takeProfit!==null&&(!Number.isFinite(takeProfit)||takeProfit<=0))return demoError(res,400,'Precio Take Profit inválido.');
  if(stopLoss!==null&&(!Number.isFinite(stopLoss)||stopLoss<=0))return demoError(res,400,'Precio Stop Loss inválido.');
  const isLong=direction==='LONG';
  if(takeProfit!==null&&(isLong?takeProfit<=referencePrice:takeProfit>=referencePrice))return demoError(res,400,'El Take Profit debe quedar del lado favorable respecto al precio de referencia.');
  if(stopLoss!==null&&(isLong?stopLoss>=referencePrice:stopLoss<=referencePrice))return demoError(res,400,'El Stop Loss debe quedar del lado de riesgo respecto al precio de referencia.');

  let dual;
  try{
    dual=await vstPositionMode();
    const currentMargin=await vstRequest('GET','/openApi/swap/v2/trade/marginType',{symbol});
    if(String(currentMargin?.marginType||'').toUpperCase()!==marginType){
      await vstRequest('POST','/openApi/swap/v2/trade/marginType',{symbol,marginType});
    }
    await vstRequest('POST','/openApi/swap/v2/trade/leverage',{
      symbol,side:dual?direction:'BOTH',leverage
    });
  }catch(error){
    return demoError(res,502,`No se envió la orden: no se pudo aplicar el margen o apalancamiento VST. ${error.message}`);
  }

  const order={
    symbol,
    side:isLong?'BUY':'SELL',
    positionSide:dual?direction:'BOTH',
    type,
    quantity,
    ...(type==='LIMIT'?{price,timeInForce:'GTC'}:{}),
    ...(stopLoss!==null?{stopLoss:JSON.stringify({type:'STOP_MARKET',stopPrice:stopLoss,workingType:'MARK_PRICE'})}:{}),
    ...(takeProfit!==null?{takeProfit:JSON.stringify({type:'TAKE_PROFIT_MARKET',stopPrice:takeProfit,workingType:'MARK_PRICE'})}:{})
  };
  try{
    const data=await vstRequest('POST','/openApi/swap/v2/trade/order',order);
    return res.json({ok:true,environment:'BingX VST · simulación',data});
  }catch(error){
    console.error('[DEMO ORDER]',error.message);
    return demoError(res,502,`BingX VST rechazó la orden: ${error.message}`);
  }
});
const EXCHANGES=['bingx','binance','bybit','okx'];
const INTERVALS=new Set(['1m','3m','5m','15m','30m','1h','2h','4h','6h','8h','12h','1d','3d','1w','1M']);
const HOSTS={bingx:'https://open-api.bingx.com',binanceSpot:'https://api.binance.com',binanceFutures:'https://fapi.binance.com',bybit:'https://api.bybit.com',okx:'https://www.okx.com'};
const now=()=>Date.now();
const n=x=>x===null||x===undefined||x===''?null:Number.isFinite(Number(x))?Number(x):null;
function fail(message,status=400){const e=new Error(message);e.status=status;return e;}
function exchangeCheck(x){x=String(x||'').toLowerCase();if(!EXCHANGES.includes(x))throw fail('Exchange inválido');return x;}
function marketCheck(x){x=String(x||'').toLowerCase();if(!['spot','perpetual'].includes(x))throw fail('Mercado inválido');return x;}
function symbolCheck(x){x=String(x||'').toUpperCase().replace(/_/g,'-');if(!/^[A-Z0-9]{2,20}-[A-Z0-9]{2,20}$/.test(x))throw fail('Símbolo inválido');return x;}
function intervalCheck(x){x=String(x||'15m');if(!INTERVALS.has(x))throw fail('Temporalidad inválida');return x;}
function limitCheck(x,max=300,fallback=100){const v=n(x??fallback);if(v===null||v<1)throw fail('Límite inválido');return Math.min(max,Math.floor(v));}
function makeURL(base,route,params={}){const u=new URL(route,base);for(const [k,v] of Object.entries(params))if(v!==null&&v!==undefined)u.searchParams.set(k,String(v));return u.toString();}
async function fetchJSON(url){let response;try{response=await fetch(url,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});}catch(e){throw fail(`No se pudo contactar al exchange: ${e.name==='TimeoutError'?'tiempo agotado':'error de red'}`,502);}if(!response.ok)throw fail(`Exchange respondió HTTP ${response.status}`,502);try{return await response.json();}catch{throw fail('El exchange devolvió una respuesta no válida',502);}}
function unwrap(exchange,result){if(exchange==='bingx'){if(Number(result?.code)!==0)throw fail(String(result?.msg||'Error de BingX'),502);return result.data;}if(exchange==='bybit'){if(Number(result?.retCode)!==0)throw fail(String(result?.retMsg||'Error de Bybit'),502);return result.result;}if(exchange==='okx'){if(String(result?.code)!=='0')throw fail(String(result?.msg||'Error de OKX'),502);return result.data;}if(result&&!Array.isArray(result)&&typeof result.code==='number'&&result.code<0)throw fail(String(result.msg||'Error de Binance'),502);return result;}
function exchangeSymbol(exchange,market,symbol){if(exchange==='bingx')return symbol;if(exchange==='okx')return market==='perpetual'?`${symbol}-SWAP`:symbol;return symbol.replace('-','');}
function exchangeInterval(exchange,tf){if(exchange==='bybit'){const map={'1m':'1','3m':'3','5m':'5','15m':'15','30m':'30','1h':'60','2h':'120','4h':'240','6h':'360','12h':'720','1d':'D','1w':'W','1M':'M'};if(!map[tf])throw fail('Temporalidad incompatible con Bybit');return map[tf];}if(exchange==='okx'){const map={'1m':'1m','3m':'3m','5m':'5m','15m':'15m','30m':'30m','1h':'1H','2h':'2H','4h':'4H','6h':'6H','12h':'12H','1d':'1Dutc','1w':'1Wutc','1M':'1Mutc'};if(!map[tf])throw fail('Temporalidad incompatible con OKX');return map[tf];}return tf;}
function supportedDepthLimit(exchange,market,requested){if(exchange==='bingx')return Math.min(requested,market==='spot'?100:100);if(exchange==='bybit'){const choices=market==='spot'?[1,50,200]:[1,50,200,500,1000];return choices.find(x=>x>=requested)||choices.at(-1);}if(exchange==='binance'){const choices=market==='spot'?[5,10,20,50,100,500,1000,5000]:[5,10,20,50,100,500,1000];return choices.find(x=>x>=requested)||choices.at(-1);}return Math.min(requested,400);}
function endpoint(exchange,market,type,symbol,tf,limit,before){const spot=market==='spot',s=exchangeSymbol(exchange,market,symbol),edge=before?Number(before)*1000:null;if(exchange==='bingx'){const routes=spot?{ticker:'/openApi/spot/v2/ticker/24hr',klines:'/openApi/spot/v2/market/kline',depth:'/openApi/spot/v1/market/depth'}:{ticker:'/openApi/swap/v2/quote/ticker',klines:'/openApi/swap/v3/quote/klines',depth:'/openApi/swap/v2/quote/depth'};return makeURL(HOSTS.bingx,routes[type],{symbol:s,...(type==='klines'?{interval:tf,limit,...(edge?{endTime:edge-1}:{})}:{}),...(type==='depth'?{limit:supportedDepthLimit(exchange,market,limit)}:{})});}if(exchange==='binance'){const base=spot?HOSTS.binanceSpot:HOSTS.binanceFutures;return makeURL(base,`${spot?'/api/v3':'/fapi/v1'}/${type==='ticker'?'ticker/24hr':type==='klines'?'klines':'depth'}`,{symbol:s,...(type==='klines'?{interval:tf,limit,...(edge?{endTime:edge-1}:{})}:{}),...(type==='depth'?{limit:supportedDepthLimit(exchange,market,limit)}:{})});}if(exchange==='bybit')return makeURL(HOSTS.bybit,`/v5/market/${type==='ticker'?'tickers':type==='klines'?'kline':'orderbook'}`,{category:spot?'spot':'linear',symbol:s,...(type==='klines'?{interval:exchangeInterval(exchange,tf),limit,...(edge?{end:edge-1}:{})}:{}),...(type==='depth'?{limit:supportedDepthLimit(exchange,market,limit)}:{})});return makeURL(HOSTS.okx,`/api/v5/market/${type==='ticker'?'ticker':type==='klines'?'candles':'books'}`,{instId:s,...(type==='klines'?{bar:exchangeInterval(exchange,tf),limit,...(edge?{after:edge}:{})}:{}),...(type==='depth'?{sz:supportedDepthLimit(exchange,market,limit)}:{})});}
async function getRaw(exchange,market,type,symbol,tf='15m',limit=100,before=null){return unwrap(exchange,await fetchJSON(endpoint(exchange,market,type,symbol,tf,limit,before)));}
function normalizeTicker(exchange,raw){const d=exchange==='bybit'?raw?.list?.[0]:Array.isArray(raw)?raw[0]:raw;if(!d||typeof d!=='object')throw fail('Ticker no disponible',502);const lastPrice=n(d.lastPrice??d.last??d.price??d.close);if(lastPrice===null||lastPrice<=0)throw fail('Precio no disponible',502);const openPrice=n(d.openPrice??d.open24h??d.open??d.openPrice24h);let priceChangePercent=n(d.priceChangePercent);if(exchange==='bybit'&&n(d.price24hPcnt)!==null)priceChangePercent=n(d.price24hPcnt)*100;if(exchange==='okx'&&n(d.sodUtc0)>0)priceChangePercent=(lastPrice/n(d.sodUtc0)-1)*100;if(priceChangePercent===null&&openPrice>0)priceChangePercent=(lastPrice/openPrice-1)*100;return {lastPrice,openPrice,highPrice:n(d.highPrice??d.high24h??d.high24hPrice??d.high),lowPrice:n(d.lowPrice??d.low24h??d.low24hPrice??d.low),volume:n(d.volume??d.volume24h??d.vol24h??d.vol24hBase??d.vol),priceChangePercent,bidPrice:n(d.bidPrice??d.bid1Price??d.bidPx),askPrice:n(d.askPrice??d.ask1Price??d.askPx)};}
function normalizeKlines(exchange,raw){const source=exchange==='bybit'?raw?.list:raw;if(!Array.isArray(source))throw fail('Velas no disponibles',502);const candles=[];for(const item of source){const a=Array.isArray(item),time=n(a?item[0]:item?.time??item?.timestamp??item?.openTime??item?.t),open=n(a?item[1]:item?.open??item?.o),high=n(a?item[2]:item?.high??item?.h),low=n(a?item[3]:item?.low??item?.l),close=n(a?item[4]:item?.close??item?.c),volume=n(a?item[5]:item?.volume??item?.vol??item?.v)??0;if([time,open,high,low,close].some(v=>v===null)||time<=0||open<=0||high<=0||low<=0||close<=0||volume<0||high<Math.max(open,close,low)||low>Math.min(open,close,high))continue;const seconds=Math.floor(time>1e12?time/1000:time);if(seconds>Math.floor(now()/1000)+86400||seconds<946684800)continue;candles.push({time:seconds,open,high,low,close,volume});}candles.sort((a,b)=>a.time-b.time);const result=[...new Map(candles.map(c=>[c.time,c])).values()];if(!result.length)throw fail('No se recibieron velas válidas',502);return result;}
function normalizeDepth(exchange,raw,limit=200){const d=exchange==='okx'?raw?.[0]:raw;if(!d)throw fail('Libro de órdenes no disponible',502);const levels=(items,desc)=>(Array.isArray(items)?items:[]).map(x=>({price:n(x[0]),quantity:n(x[1])})).filter(x=>x.price>0&&x.quantity>0).sort((a,b)=>desc?b.price-a.price:a.price-b.price).slice(0,limit);return {bids:levels(d.bids??d.b,true),asks:levels(d.asks??d.a,false),timestamp:n(d.ts)??now(),source:'rest',depthLimit:limit};}
function handleError(res,e){console.error('[API]',e.message);if(!res.headersSent)res.status(e.status||502).json({ok:false,error:e.message});}

// Los feeds de precio y de profundidad se mantienen independientes.
const feeds=new Map(),depthFeeds=new Map();
app.get('/health',(_req,res)=>res.json({ok:true,service:'CRYPTOLEXUZ',version:'16.0',websocket:true,depthWebsocket:true,globalMarketMetrics:true,exchanges:EXCHANGES,activeFeeds:feeds.size,activeDepthFeeds:depthFeeds.size,uptimeSeconds:Math.floor(process.uptime())}));
app.get('/api/exchanges',(_req,res)=>res.json({ok:true,exchanges:EXCHANGES,markets:['spot','perpetual'],features:['ticker','klines','depth','websocket','bybit-depth-websocket']}));
app.get('/api/market/:market/:type/:symbol',async(req,res)=>{try{const market=marketCheck(req.params.market),symbol=symbolCheck(req.params.symbol),type=req.params.type;if(!['ticker','klines'].includes(type))throw fail('Consulta inválida');const interval=intervalCheck(req.query.interval),limit=limitCheck(req.query.limit,500,100);const data=await getRaw('bingx',market,type,symbol,interval,limit);res.json({source:'BingX',market,symbol,interval,data,fetchedAt:new Date().toISOString()});}catch(e){handleError(res,e);}});
app.get('/api/exchange/:exchange/:type/:symbol',async(req,res)=>{try{const exchange=exchangeCheck(req.params.exchange),market=marketCheck(req.query.market||'perpetual'),symbol=symbolCheck(req.params.symbol),type=req.params.type;if(!['ticker','klines','depth'].includes(type))throw fail('Consulta inválida');const tf=type==='klines'?intervalCheck(req.query.interval):'15m',max=type==='depth'?1000:exchange==='okx'?300:1000,limit=limitCheck(req.query.limit,max,type==='depth'?200:300),before=type==='klines'&&req.query.before?limitCheck(req.query.before,8640000000000,0):null,raw=await getRaw(exchange,market,type,symbol,tf,limit,before),data=type==='ticker'?normalizeTicker(exchange,raw):type==='klines'?normalizeKlines(exchange,raw):normalizeDepth(exchange,raw,limit);res.json({ok:true,exchange,market,symbol,type,data,fetchedAt:new Date().toISOString()});}catch(e){handleError(res,e);}});
app.get('/api/depth/history/:symbol',(req,res)=>{try{const symbol=symbolCheck(req.params.symbol),market=marketCheck(req.query.market||'perpetual'),key=`bybit|${market}|${symbol}`,feed=depthFeeds.get(key),limit=limitCheck(req.query.limit,180,60);res.json({ok:true,exchange:'bybit',market,symbol,persistent:false,history:feed?.history.slice(-limit)||[],status:feed?.synced?'synced':'not-connected'});}catch(e){handleError(res,e);}});
const wss=new WebSocketServer({noServer:true,perMessageDeflate:false});
function send(client,payload){if(client.readyState===WebSocket.OPEN&&client.bufferedAmount<1000000){try{client.send(JSON.stringify(payload));}catch(e){console.warn('[CLIENT WS]',e.message);}}}
function feedKey(c){return `${c.exchange}|${c.market}|${c.symbol}`;}
function upstreamAddress(exchange,market,symbol){const s=exchangeSymbol(exchange,market,symbol);if(exchange==='bingx')return market==='spot'?'wss://open-api-ws.bingx.com/market':'wss://open-api-swap.bingx.com/swap-market';if(exchange==='binance')return market==='spot'?`wss://stream.binance.com:9443/ws/${s.toLowerCase()}@aggTrade`:`wss://fstream.binance.com/ws/${s.toLowerCase()}@aggTrade`;if(exchange==='bybit')return market==='spot'?'wss://stream.bybit.com/v5/public/spot':'wss://stream.bybit.com/v5/public/linear';return 'wss://ws.okx.com:8443/ws/v5/public';}
function decodeBingX(data){const b=Buffer.isBuffer(data)?data:Buffer.from(data);try{return gunzipSync(b).toString('utf8');}catch{return b.toString('utf8');}}
function extractPrice(exchange,msg){if(exchange==='binance')return msg.e==='aggTrade'?n(msg.p):null;if(exchange==='bybit'){if(!String(msg.topic||'').startsWith('tickers.'))return null;const d=Array.isArray(msg.data)?msg.data[0]:msg.data;return n(d?.lastPrice);}if(exchange==='okx')return msg.arg?.channel==='tickers'?n(msg.data?.[0]?.last):null;const channel=String(msg.dataType||'');if(!channel.includes('@ticker')&&!channel.includes('@trade'))return null;const d=Array.isArray(msg.data)?msg.data.at(-1):msg.data;return n(d?.lastPrice??d?.last??d?.price??d?.p??d?.c);}
function createFeed(config){const key=feedKey(config),feed={key,...config,clients:new Set(),upstream:null,retryTimer:null,heartbeatTimer:null,fallbackTimer:null,idleTimer:null,staleTimer:null,retryCount:0,lastReceived:0,lastSent:0,lastPrice:null,fallbackBusy:false,stopped:false};feeds.set(key,feed);const broadcast=p=>{for(const c of feed.clients)send(c,p);};const publish=(price,source='websocket')=>{if(!Number.isFinite(price)||price<=0)return;if(feed.lastPrice&&Math.abs(price/feed.lastPrice-1)>.20)return;feed.lastPrice=price;const time=now();if(time-feed.lastSent<100)return;feed.lastSent=time;broadcast({type:'price',exchange:feed.exchange,market:feed.market,symbol:feed.symbol,price,source,timestamp:time});};const stopUpstream=()=>{clearInterval(feed.heartbeatTimer);feed.heartbeatTimer=null;if(feed.upstream){const old=feed.upstream;feed.upstream=null;old.removeAllListeners();try{old.terminate();}catch{}}};const reconnect=()=>{if(feed.stopped||!feed.clients.size)return;stopUpstream();clearTimeout(feed.retryTimer);const delay=Math.min(30000,1000*2**Math.min(feed.retryCount++,5));broadcast({type:'status',status:'reconnecting',retryInMs:delay});feed.retryTimer=setTimeout(connect,delay);};async function fallbackPrice(){if(feed.stopped||!feed.clients.size||feed.fallbackBusy||now()-feed.lastReceived<5000)return;feed.fallbackBusy=true;try{const ticker=normalizeTicker(feed.exchange,await getRaw(feed.exchange,feed.market,'ticker',feed.symbol));publish(ticker.lastPrice,'rest-fallback');}catch(e){console.warn('[FALLBACK]',key,e.message);}finally{feed.fallbackBusy=false;}}
function connect(){if(feed.stopped||!feed.clients.size)return;clearTimeout(feed.retryTimer);let ws;try{ws=new WebSocket(upstreamAddress(feed.exchange,feed.market,feed.symbol),{handshakeTimeout:10000,perMessageDeflate:false});}catch(e){console.warn('[WS CONNECT]',key,e.message);reconnect();return;}feed.upstream=ws;ws.on('open',()=>{if(feed.stopped||feed.upstream!==ws)return;feed.retryCount=0;feed.lastReceived=now();broadcast({type:'status',status:'connected',...config});const s=exchangeSymbol(feed.exchange,feed.market,feed.symbol);if(feed.exchange==='bingx'){ws.send(JSON.stringify({id:'cryptolexuz-ticker',reqType:'sub',dataType:`${s}@ticker`}));ws.send(JSON.stringify({id:'cryptolexuz-trade',reqType:'sub',dataType:`${s}@trade`}));}else if(feed.exchange==='bybit'){ws.send(JSON.stringify({op:'subscribe',args:[`tickers.${s}`]}));feed.heartbeatTimer=setInterval(()=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({op:'ping'}));},20000);}else if(feed.exchange==='okx'){ws.send(JSON.stringify({op:'subscribe',args:[{channel:'tickers',instId:s}]}));feed.heartbeatTimer=setInterval(()=>{if(ws.readyState===WebSocket.OPEN)ws.send('ping');},20000);}});ws.on('message',buffer=>{try{const text=feed.exchange==='bingx'?decodeBingX(buffer):buffer.toString('utf8');if(feed.exchange==='bingx'&&(text==='Ping'||text==='ping')){ws.send(text==='Ping'?'Pong':'pong');return;}if(text==='pong'||text==='Pong')return;const msg=JSON.parse(text);if(feed.exchange==='bingx'&&msg.ping!==undefined){ws.send(JSON.stringify({pong:msg.ping}));return;}const price=extractPrice(feed.exchange,msg);if(price!==null&&price>0){feed.lastReceived=now();publish(price);}}catch(e){console.warn('[WS MESSAGE]',key,e.message);}});ws.on('error',e=>console.warn('[UPSTREAM WS]',key,e.message));ws.on('close',()=>{if(feed.upstream===ws)reconnect();});}
feed.stop=()=>{if(feed.stopped)return;feed.stopped=true;clearTimeout(feed.retryTimer);clearTimeout(feed.idleTimer);clearInterval(feed.fallbackTimer);clearInterval(feed.staleTimer);stopUpstream();feeds.delete(key);};feed.start=()=>{connect();feed.fallbackTimer=setInterval(fallbackPrice,5000);feed.staleTimer=setInterval(()=>{if(!feed.stopped&&feed.clients.size&&feed.upstream?.readyState===WebSocket.OPEN&&now()-feed.lastReceived>60000)reconnect();},15000);fallbackPrice();};return feed;}

// Bybit: snapshot inicial WS + deltas incrementales, sin combinar otros exchanges.
// Un snapshot WS reinicia el libro; un delta con cantidad cero elimina ese precio.
// Las muestras históricas guardan niveles reales, no interpolaciones inventadas.
function createDepthFeed(config){const key=feedKey(config),depth=200,feed={key,...config,clients:new Set(),upstream:null,heartbeat:null,retryTimer:null,idleTimer:null,sampleTimer:null,staleTimer:null,retryCount:0,lastReceived:0,lastUpdate:0,seq:null,synced:false,stopped:false,bids:new Map(),asks:new Map(),history:[]};depthFeeds.set(key,feed);
const broadcast=p=>{for(const c of feed.clients)send(c,p);};
const levels=(map,desc)=>[...map.entries()].map(([price,quantity])=>({price:Number(price),quantity})).sort((a,b)=>desc?b.price-a.price:a.price-b.price).slice(0,depth);
const snapshot=()=>({type:'depth',exchange:'bybit',market:feed.market,symbol:feed.symbol,source:'bybit-websocket',synced:feed.synced,timestamp:feed.lastUpdate,bids:levels(feed.bids,true),asks:levels(feed.asks,false)});
const capture=()=>{if(!feed.synced||!feed.bids.size||!feed.asks.size)return;const book=snapshot();feed.history.push(book);if(feed.history.length>180)feed.history.shift();broadcast(book);};
const reset=()=>{feed.synced=false;feed.seq=null;feed.bids.clear();feed.asks.clear();};
const stopUpstream=()=>{clearInterval(feed.heartbeat);feed.heartbeat=null;if(feed.upstream){const old=feed.upstream;feed.upstream=null;old.removeAllListeners();try{old.terminate();}catch{}}};
const reconnect=()=>{if(feed.stopped||!feed.clients.size)return;stopUpstream();reset();clearTimeout(feed.retryTimer);const delay=Math.min(30000,1000*2**Math.min(feed.retryCount++,5));broadcast({type:'depth-status',status:'reconnecting',retryInMs:delay,...config});feed.retryTimer=setTimeout(connect,delay);};
function apply(map,items,replace){if(replace)map.clear();for(const item of Array.isArray(items)?items:[]){const price=n(item?.[0]),quantity=n(item?.[1]);if(price===null||price<=0||quantity===null||quantity<0)continue;const k=String(price);if(quantity===0)map.delete(k);else map.set(k,quantity);}}
function connect(){if(feed.stopped||!feed.clients.size)return;clearTimeout(feed.retryTimer);reset();const address=upstreamAddress('bybit',feed.market,feed.symbol);let ws;try{ws=new WebSocket(address,{handshakeTimeout:10000,perMessageDeflate:false});}catch(e){console.warn('[DEPTH CONNECT]',key,e.message);reconnect();return;}feed.upstream=ws;ws.on('open',()=>{if(feed.upstream!==ws||feed.stopped)return;feed.retryCount=0;feed.lastReceived=now();ws.send(JSON.stringify({op:'subscribe',args:[`orderbook.${depth}.${exchangeSymbol('bybit',feed.market,feed.symbol)}`]}));feed.heartbeat=setInterval(()=>{if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({op:'ping'}));},20000);broadcast({type:'depth-status',status:'waiting-snapshot',...config});});ws.on('message',buffer=>{if(feed.upstream!==ws)return;try{const msg=JSON.parse(buffer.toString('utf8'));if(!String(msg.topic||'').startsWith(`orderbook.${depth}.`))return;const d=msg.data;if(!d||!Array.isArray(d.b)||!Array.isArray(d.a))return;feed.lastReceived=now();const isSnapshot=msg.type==='snapshot'||Number(d.u)===1;if(!isSnapshot&&!feed.synced)return;const sequence=n(d.seq);if(!isSnapshot&&sequence!==null&&feed.seq!==null&&sequence<feed.seq)return;if(isSnapshot){apply(feed.bids,d.b,true);apply(feed.asks,d.a,true);}else{apply(feed.bids,d.b,false);apply(feed.asks,d.a,false);}feed.seq=sequence??feed.seq;feed.lastUpdate=n(msg.ts)??now();feed.synced=feed.bids.size>0&&feed.asks.size>0;if(isSnapshot&&feed.synced)capture();}catch(e){console.warn('[DEPTH MESSAGE]',key,e.message);}});ws.on('error',e=>console.warn('[DEPTH WS]',key,e.message));ws.on('close',()=>{if(feed.upstream===ws)reconnect();});}
feed.start=()=>{connect();feed.sampleTimer=setInterval(capture,2000);feed.staleTimer=setInterval(()=>{if(!feed.stopped&&feed.clients.size&&feed.upstream?.readyState===WebSocket.OPEN&&now()-feed.lastReceived>45000)reconnect();},15000);};
feed.stop=()=>{if(feed.stopped)return;feed.stopped=true;clearTimeout(feed.retryTimer);clearTimeout(feed.idleTimer);clearInterval(feed.sampleTimer);clearInterval(feed.staleTimer);stopUpstream();depthFeeds.delete(key);};
feed.snapshot=snapshot;return feed;}

wss.on('connection',(client,_req,config,mode='price')=>{const isDepth=mode==='depth',registry=isDepth?depthFeeds:feeds,key=feedKey(config);let feed=registry.get(key);const fresh=!feed;if(!feed)feed=isDepth?createDepthFeed(config):createFeed(config);clearTimeout(feed.idleTimer);feed.idleTimer=null;feed.clients.add(client);send(client,{type:isDepth?'depth-status':'status',status:'connecting',...config});if(isDepth){if(feed.synced)send(client,feed.snapshot());}else if(feed.lastPrice)send(client,{type:'price',...config,price:feed.lastPrice,source:'cached',timestamp:now()});if(fresh)feed.start();let cleaned=false;const cleanup=()=>{if(cleaned)return;cleaned=true;feed.clients.delete(client);if(!feed.clients.size&&!feed.stopped)feed.idleTimer=setTimeout(()=>{if(!feed.clients.size)feed.stop();},15000);};client.on('close',cleanup);client.on('error',cleanup);});
server.on('upgrade',(req,socket,head)=>{try{const u=new URL(req.url,'http://localhost'),mode=u.pathname==='/ws'?'price':u.pathname==='/ws/depth'?'depth':null;if(!mode){socket.destroy();return;}const config={exchange:exchangeCheck(u.searchParams.get('exchange')||'bingx'),market:marketCheck(u.searchParams.get('market')||'perpetual'),symbol:symbolCheck(u.searchParams.get('symbol')||'BTC-USDT')};if(mode==='depth'&&config.exchange!=='bybit')throw fail('El WebSocket de profundidad V14 solo admite Bybit');wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req,config,mode));}catch(e){console.warn('[WS UPGRADE]',e.message);socket.destroy();}});
server.on('error',e=>{console.error('[SERVER]',e);process.exitCode=1;});
server.listen(PORT,'0.0.0.0',()=>console.log(`CRYPTOLEXUZ V16 escuchando en puerto ${PORT}`));
