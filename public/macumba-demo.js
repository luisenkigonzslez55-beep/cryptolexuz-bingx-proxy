'use strict';
// CRYPTOLEXUZ · detector informativo de doble barrido. Sin ejecución.
function macumba(candles, live=null, opts={}){
 const {span=2,ttl=24,sec=900}=opts;
 let pivot=null, s=null, previous=null, ranges=[], events=[];
 const out=(state,b,extra={})=>({state,time:b.time,zone:s?.zone??null,floor:s?.floor??null,breakout:s?.breakout??null,...extra});
 for(let i=0;i<candles.length;i++){
   const b=candles[i], j=i-span;
   if(previous!==null&&b.time-previous!==sec){s=null;pivot=null;ranges=[];}
   previous=b.time;
   ranges.push(b.high-b.low);if(ranges.length>14)ranges.shift();
   const avg=ranges.reduce((x,y)=>x+y,0)/ranges.length;
   const at=j>=span?candles[j]:null;
   const neighbors=at?candles.slice(j-span,i+1):[];
   const low=at&&neighbors.every((x,k)=>x.time===at.time+(k-span)*sec&&(k===span||x.low>at.low));
   if(s&&i-s.start>ttl){events.push(out('VENCIDA',b));s=null;}
   if(s&&b.low<s.floor){events.push(out('INVALIDADA',b));s=null;continue;}
   if(s&&s.phase==='structure'&&b.close>s.breakout){
     s.phase='pullback';s.choch=i;events.push(out('CAMBIO DE CARÁCTER',b));
   }else if(s&&s.phase==='pullback'&&low&&j>s.choch&&at.low>s.floor){
     s.zone=at.low;s.phase='watch';events.push(out('NIVEL VIGILADO',b));
   }else if(s&&s.phase==='watch'){
     if(b.low<s.zone&&b.close>s.zone){
       events.push(out('CONFIRMACIÓN AL CIERRE',b,{close:b.close}));s=null;continue;
     }
     if(b.low<s.zone){events.push(out('SIN RECUPERACIÓN',b));s=null;continue;}
     if(!s.warned&&b.close>=s.zone&&b.close-s.zone<=avg*.25){s.warned=true;events.push(out('AVISO TEMPRANO',b));}
   }
   if(!s&&pivot&&i-pivot.index<=ttl&&b.low<pivot.price&&b.close>pivot.price&&i>pivot.index+span){
     const breakout=Math.max(...candles.slice(pivot.index+1,i).map(x=>x.high));
     if(Number.isFinite(breakout)&&b.close<=breakout){
       s={phase:'structure',start:i,floor:b.low,breakout,zone:null};events.push(out('PRIMER BARRIDO',b));pivot=null;
     }
   }
   if(low&&!s)pivot={index:j,price:at.low};
 }
 let state=s?({structure:'PRIMER BARRIDO',pullback:'CAMBIO DE CARÁCTER',watch:s.warned?'AVISO TEMPRANO':'NIVEL VIGILADO'}[s.phase]):'SIN PATRÓN';
 const latest=candles.at(-1);
 if(!s&&latest&&events.at(-1)?.time===latest.time)state=events.at(-1).state;
 if(s&&live&&latest&&live.time===latest.time+sec){
   if(live.low<s.floor)state='INVALIDADA EN CURSO';
   else if(s.phase==='watch'){
     const avg=ranges.reduce((x,y)=>x+y,0)/ranges.length;
     if(live.low<s.zone)state='BARRIDO EN CURSO · FALTA CIERRE';
     else if(live.close>=s.zone&&live.close-s.zone<=avg*.25)state='AVISO TEMPRANO';
   }
 }
 return {state,zone:s?.zone??(events.at(-1)?.time===latest?.time?events.at(-1)?.zone:null),floor:s?.floor??(events.at(-1)?.time===latest?.time?events.at(-1)?.floor:null),events,execution:false};
}
function macumbaTurns(candles,live){
 const flip=b=>({...b,high:-b.low,low:-b.high,close:-b.close});
 const convert=r=>({...r,zone:r.zone==null?null:-r.zone,floor:r.floor==null?null:-r.floor,
 events:r.events.map(e=>({...e,zone:e.zone==null?null:-e.zone,floor:e.floor==null?null:-e.floor,
 breakout:e.breakout==null?null:-e.breakout,...(e.close==null?{}:{close:-e.close})}))});
 return {alcista:macumba(candles,live),bajista:convert(macumba(candles.map(flip),live?flip(live):null))};
}
function mountMacumba(){
 const panel=document.getElementById('clMacumbaDemo');if(!panel)return;
 const q=s=>panel.querySelector(s), demo=q('[data-demo]'), liveBtn=q('[data-live]'), note=q('[data-note]');
 let mode='', busy=false, timer=null, generation=0;
 const render=(r,logs=false)=>{
   for(const side of ['alcista','bajista']){
     const x=r[side], show=n=>n==null?'—':Number(n).toLocaleString('es-MX',{maximumFractionDigits:2});
     q('[data-'+side+']').textContent=x.state+' · Nivel: '+show(x.zone)+' · Invalida: '+show(x.floor);
     q('[data-log-'+side+']').textContent=logs?x.events.map(e=>e.state).join(' → '):'';
   }
 };
 const blank=()=>render({alcista:{state:'—'},bajista:{state:'—'}});
 function stop(next){mode=next;generation++;clearInterval(timer);timer=null;liveBtn.textContent=next==='live'?'Pausar mercado':'Ver BTC en vivo';}
 demo.onclick=()=>{
   stop('demo');const bars=[{"time":0,"high":111,"low":107,"close":109},{"time":900,"high":109,"low":104,"close":105},{"time":1800,"high":107,"low":100,"close":102},{"time":2700,"high":105,"low":101,"close":104},{"time":3600,"high":106,"low":102,"close":104},{"time":4500,"high":104,"low":98,"close":101},{"time":5400,"high":108,"low":101,"close":107},{"time":6300,"high":110,"low":106,"close":109},{"time":7200,"high":109,"low":104,"close":105},{"time":8100,"high":106,"low":102,"close":103},{"time":9000,"high":108,"low":103,"close":106},{"time":9900,"high":108,"low":103,"close":106},{"time":10800,"high":107,"low":102.1,"close":102.4},{"time":11700,"high":106,"low":101,"close":104}];
   const index=generation;render(macumbaTurns([]),true);
   let n=0;note.textContent='Reproducción de ejemplo · precios simulados';
   timer=setInterval(()=>{
     if(index!==generation)return;
     n++;
     const x=macumbaTurns(bars.slice(0,n));
     const m=macumbaTurns(bars.slice(0,n).map(b=>({...b,high:210-b.low,low:210-b.high,close:210-b.close})));
     render({alcista:x.alcista,bajista:m.bajista},true);
     if(n>=bars.length){clearInterval(timer);timer=null;}
   },400);
 };
 async function refresh(){
   if(mode!=='live'||busy||document.hidden)return;
   busy=true;const g=generation;
   try{
     const url='/api/exchange/bingx/klines/BTC-USDT?market=perpetual&interval=15m&limit=150';
     const r=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(12000)});
     if(!r.ok)throw Error('HTTP '+r.status);
     const p=await r.json();
     const rows=[p?.data?.data,p?.data?.list,p?.data?.candles,p?.data,p?.list,p?.candles,p].find(Array.isArray)||[];
     const ts=Math.floor(Date.now()/1000), expected=Math.floor((ts-2)/900)*900-900;
     const byTime=new Map;
     for(const x of rows){
       if(!x)continue;
       let v=Number(x.time??x.timestamp??x.openTime??x.t??x[0]);
       if(v>1e11)v=Math.floor(v/1000);
       const b={time:v,high:Number(x.high??x.h??x[2]),low:Number(x.low??x.l??x[3]),close:Number(x.close??x.c??x[4])};
       if(Object.values(b).every(Number.isFinite)&&v>0&&v%900===0&&b.low>0&&b.low<=b.close&&b.high>=b.close)byTime.set(v,b);
     }
     const data=[...byTime.values()].filter(b=>b.time<=expected).sort((a,b)=>a.time-b.time);
     if(data.length<30||data.at(-1)?.time!==expected)throw Error('faltan velas recientes');
     if(mode!=='live'||g!==generation)return;
     render(macumbaTurns(data,byTime.get(expected+900)));
     note.textContent='BingX · Actualizado '+new Date().toLocaleTimeString('es-MX')+
       (byTime.has(expected+900)?' · incluye vela en curso':' · solo velas cerradas');
   }catch(e){
     if(mode==='live'&&g===generation){blank();note.textContent='Sin datos recientes de BingX: '+e.message+'. Reintentando.';}
   }finally{busy=false;}
 }
 liveBtn.onclick=()=>{
   if(mode==='live'){stop('');blank();note.textContent='Pausado.';return;}
   stop('live');blank();note.textContent='Cargando velas de BTC…';void refresh();timer=setInterval(refresh,15000);
 };
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
}
if(typeof module!=='undefined'&&module.exports)module.exports={macumba,macumbaTurns};
if(typeof document!=='undefined')mountMacumba();
