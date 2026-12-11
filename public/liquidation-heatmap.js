(() => {
  'use strict';
  const ranges = {'15m':900,'1h':3600,'4h':14400,'24h':86400,'7d':604800,'30d':2592000};
  const labels = {'15m':'15 min','1h':'1 hora','4h':'4 horas','24h':'24 horas','7d':'1 semana','30d':'1 mes'};
  const colors=['#332052','#333d7b','#237c9c','#199e96','#4cb64b','#bbcb37','#ffd323'];
  const number=new Intl.NumberFormat('es-MX',{notation:'compact',maximumFractionDigits:1});
  const byId=id=>document.getElementById(id);
  let live,enabled=false,range='24h',grid=null,request=null,generation=0,readyUpdate,attached,market='';
  const button=byId('clLiquidationHeatmap'),box=byId('clLiqHeatOptions'),picker=byId('clLiqHeatRange'),status=byId('clLiqHeatStatus'),legend=byId('clLiqHeatLegend');
  if(!button||!box||!picker||!status||!legend)return;
  Object.entries(labels).forEach(([key,label])=>picker.add(new Option(label,key)));
  picker.value=range;
  const setStatus=(note,scale='')=>{status.textContent=note;legend.hidden=!scale;legend.title=scale;legend.firstElementChild.textContent=scale;};
  const currentMarket=()=>{
    const s=live?.getSelection?.();
    return s?.symbol==='BTC-USDT'&&s.market==='perpetual'?'BTC-USDT':'';
  };
  function normalize(payload){
    const d=payload.data??payload,bucket=Number(d.bucketSize),prices=d.prices,times=d.times,cells=d.cells;
    if(!(bucket>0)||!Array.isArray(prices)||!Array.isArray(times)||!Array.isArray(cells)||
       prices.length>600||times.length>800||times.length!==cells.length||
       prices.some((p,i)=>typeof p!=='number'||!Number.isFinite(p)||(i&&p<=prices[i-1])))throw Error('Formato no válido');
    const ts=times.map(t=>typeof t==='number'?t:Date.parse(t)/1000);
    if(ts.some((t,i)=>!Number.isFinite(t)||(i&&t<=ts[i-1]))||cells.some(c=>!Array.isArray(c)||c.length!==prices.length))throw Error('Ejes no válidos');
    if(payload.symbol!=='BTC-USDT'||!['BingX','Hyperliquid'].includes(payload.source))throw Error('Fuente no identificada');
    const end=typeof payload.asOf==='number'?payload.asOf:Date.parse(payload.asOf)/1000;
    const step=Number(payload.stepSeconds);
    if(!Number.isFinite(end)||!Number.isFinite(step)||step<=0||end<=0||end>Date.now()/1000+60||ts.at(-1)>end+1)throw Error('Fecha no válida');
    const start=end-ranges[range],values=[],nonempty=[];
    for(let i=0;i<ts.length;i++){
      if(ts[i]+step<=start||ts[i]>=end||d.hasSnapshot?.[i]===false)continue;
      const bin=[];
      for(let j=0;j<prices.length;j++){
        const v=cells[i][j];
        if(typeof v==='number'&&Number.isFinite(v)&&v>0){values.push(v);bin.push([j,v]);}
      }
      if(bin.length)nonempty.push({from:Math.max(start,ts[i]),to:Math.min(end,ts[i]+step),bin});
    }
    if(!values.length)return null;
    values.sort((a,b)=>a-b);
    const limit=values[Math.floor((values.length-1)*.98)]||1,denom=Math.log1p(limit);
    for(const col of nonempty){col.bin=col.bin.map(([j,v])=>[j,Math.min(colors.length-1,Math.floor(Math.pow(Math.log1p(v)/denom,1.8)*colors.length))]);}
    return {prices,bucket,columns:nonempty,limit,source:payload.source,end};
  }
  function xAt(t,rows,time){
    let lo=0,hi=rows.length;
    while(lo<hi){const mid=(lo+hi)>>>1;if(rows[mid].time<t)lo=mid+1;else hi=mid;}
    if(lo<rows.length&&rows[lo].time===t)return time.timeToCoordinate(t);
    const a=rows[lo===0?0:lo-1],b=rows[lo===0?1:Math.min(lo,rows.length-1)];
    const left=a===b?rows.at(-2):a,right=b;
    const x=time.timeToCoordinate(left.time),y=time.timeToCoordinate(right.time);
    return x===null||y===null?null:x+(y-x)*(t-left.time)/(right.time-left.time);
  }
  const renderer={draw(){},drawBackground(target){
    const rows=live?.getRows?.(),data=grid;
    if(!enabled||!data||!rows||rows.length<2||!currentMarket())return;
    const ts=live.chart.timeScale();
    target.useMediaCoordinateSpace(({context:ctx,mediaSize:{width,height}})=>{
      const y=data.prices.map(p=>[live.candle.priceToCoordinate(p+data.bucket),live.candle.priceToCoordinate(p)]);
      const paths=colors.map(()=>new Path2D());
      for(const col of data.columns){
        if(col.to<=rows[0].time)continue;
        const x1=xAt(col.from,rows,ts),x2=xAt(col.to,rows,ts);
        if(!Number.isFinite(x1)||!Number.isFinite(x2)||x2<=0||x1>=width||x2<=x1)continue;
        for(const [p,color] of col.bin){
          const [top,bottom]=y[p];
          if(Number.isFinite(top)&&Number.isFinite(bottom)&&bottom>0&&top<height)paths[color].rect(x1,top,x2-x1,Math.max(1,bottom-top));
        }
      }
      ctx.save();ctx.globalAlpha=.74;
      paths.forEach((path,i)=>{ctx.fillStyle=colors[i];ctx.fill(path);});ctx.restore();
    });
  }};
  const view={zOrder:()=> 'bottom',renderer:()=>renderer};
  const primitive={attached:p=>{readyUpdate=p.requestUpdate;},detached:()=>{readyUpdate=null;},paneViews:()=>[view]};
  function cancel(){generation++;request?.abort();request=null;}
  function clear(){grid=null;readyUpdate?.();}
  async function load({replace=false}={}){
    if(!enabled||!market||document.hidden||(!replace&&request))return;
    cancel();
    const token=generation,chosen=range,controller=new AbortController();request=controller;
    if(replace){clear();setStatus('Cargando el mapa de liquidaciones…');}
    const timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch('/api/liquidation-heatmap?symbol=BTC-USDT&range='+encodeURIComponent(chosen),{signal:controller.signal,cache:'no-store'});
      if(!response.ok)throw Error('Datos no disponibles');
      const data=await response.json();
      if(generation!==token||!enabled||chosen!==range||!currentMarket())return;
      if(data.range!==chosen)throw Error('Rango no disponible');
      const next=normalize(data);
      grid=next;readyUpdate?.();
      if(!next){setStatus('No hay datos para este rango');return;}
      const date=new Date(next.end*1000);
      setStatus(next.source+' · '+date.toLocaleDateString('es-MX')+' '+date.toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})+' · intensidad estimada','≥ '+number.format(next.limit));
    }catch{
      if(generation===token&&enabled){
        if(!grid)setStatus('Fuente del mapa no disponible');
        else setStatus(grid.source+' · Últimos datos guardados en esta sesión · Sin actualización','≥ '+number.format(grid.limit));
      }
    }finally{clearTimeout(timeout);if(generation===token)request=null;}
  }
  function sync(){
    live=window.CryptolexuzChart??live;
    if(live?.candle!==attached&&typeof live?.candle?.attachPrimitive==='function'){
      attached?.detachPrimitive?.(primitive);attached=live.candle;attached.attachPrimitive(primitive);
    }
    const next=currentMarket();
    button.hidden=!next;
    box.hidden=!enabled||!next;
    if(next!==market){
      market=next;cancel();clear();
      if(box.hidden)setStatus('');
      else void load({replace:true});
    }
  }
  button.addEventListener('click',()=>{
    if(!market||!attached)return;
    enabled=!enabled;
    button.setAttribute('aria-pressed',String(enabled));
    box.hidden=!enabled;
    if(enabled)void load({replace:true});else{cancel();clear();setStatus('');}
  });
  picker.addEventListener('change',()=>{if(picker.value in ranges){range=picker.value;void load({replace:true});}});
  document.addEventListener('change',e=>{if(['symbol','market','exchange'].includes(e.target.id))sync();});
  window.addEventListener('cryptolexuz:chart-ready',sync);
  window.addEventListener('cryptolexuz:candles-updated',sync);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&enabled)void load();});
  setInterval(()=>{if(enabled)void load();},120000);
  const section=byId('chartSection');
  const placeControl=()=>{
    const anchor=byId(section?.classList.contains('cl-chart-fullscreen')?'clFullscreenIndicators':'clFullscreenIndicatorRow') ;
    const reference=anchor?.id==='clFullscreenIndicatorRow'?anchor.querySelector('.cl-control-label'):anchor;
    if(reference&&reference.nextElementSibling!==button)reference.after(button);
  };
  if(section&&window.MutationObserver)new MutationObserver(placeControl).observe(section,{attributes:true,attributeFilter:['class']});
  placeControl();
  sync();
})();
