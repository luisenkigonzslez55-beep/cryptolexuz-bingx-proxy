/* CRYPTOLEXUZ: control de vela cerrada en el botón original. */
(() => {
  "use strict";
  const periods={"15m":["15m",900],"30m":["30m",1800],"4h":["4H",14400],"1d":["D",86400],"1w":["S",604800],"1M":["M",0]};
  const storeKey="cryptolexuz-reference-v2";
  const prefs={tf:"1d",lines:true,labels:false,enabled:false};
  const byId=id=>document.getElementById(id);
  const selectionKey=s=>[s?.exchange,s?.market,s?.symbol,s?.tf].join("|");
  let displayedKey=null;
  let b,menu,caption,canvas,host,chartApi,scale,resize,frame=0,request=null,ref=null,loadedKey="",lastCheck=0;
  const fmt=new Intl.NumberFormat("en-US",{minimumFractionDigits:1,maximumFractionDigits:2});
  const periodEnd=(time,tf)=>{
    if(tf!=="1M")return time+(periods[tf]?.[1]||60);
    const d=new Date(time*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1,d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())/1000;
  };
  const lastClosed=(rows,tf,now)=>rows.reduce((best,r)=>{
    const c=Object.fromEntries(["time","open","high","low","close"].map(key=>[key,Number(r[key])]));
    return Object.values(c).every(Number.isFinite)&&c.time>0&&c.low>0&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&
      periodEnd(c.time,tf)<=now-2&&(!best||c.time>best.time)?c:best;
  },null);
  const intraday={"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1h":3600,"2h":7200,"4h":14400,"6h":21600,"8h":28800,"12h":43200};
  // Only the selected session supplies anchors; equal prices on other days do not count.
  function anchors(rows,c,referenceTf,chartTf){
    const start=c.time,end=periodEnd(start,referenceTf);
    const steps=intraday[chartTf];
    if(referenceTf!=="1d"||!steps){
      const origin=rows.find(row=>row.time===start)||
        (chartTf!==referenceTf?rows.find((row,i)=>row.time<start&&rows[i+1]?.time>start):null);
      if(!origin)return [];
      return [[c.high,"#adc9ff"],[c.open,"#b4bfd9"],[(c.high+c.low)/2,"#f2ce75"],
        [c.close,"#b4bfd9"],[c.low,"#adc9ff"]].map(([price,color],i)=>({price,color,time:origin.time,mid:i===2}));
    }
    const session=rows.filter(row=>row.time>=start&&row.time+steps<=end);
    const high=session.find(row=>Number(row.high)===c.high);
    const low=session.find(row=>Number(row.low)===c.low);
    const first=session.find(row=>row.time===start);
    const last=session.find(row=>row.time+steps===end);
    return [
      [c.high,"#adc9ff",high],
      [c.open,"#b4bfd9",Number(first?.open)===c.open?first:null],
      [(c.high+c.low)/2,"#f2ce75",first],
      [c.close,"#b4bfd9",Number(last?.close)===c.close?last:null],
      [c.low,"#adc9ff",low]
    ].flatMap(([price,color,row],i)=>row?[{price,color,time:row.time,mid:i===2}]:[]);
  }
  if(typeof module==="object"&&module.exports){module.exports={anchors,intraday};return;}
  function stateLoad(){try{const s=JSON.parse((window.CLPanelPrefs||localStorage).getItem(storeKey)||"{}");
    if(Object.hasOwn(periods,s.tf))prefs.tf=s.tf;
    for(const k of ["lines","labels","enabled"])if(typeof s[k]==="boolean")prefs[k]=s[k];
  }catch{}}
  function save(){try{(window.CLPanelPrefs||localStorage).setItem(storeKey,JSON.stringify(prefs));}catch{}}
  function button(label,fn){const el=document.createElement("button");el.type="button";el.textContent=label;el.addEventListener("click",fn);return el;}
  function sync(){
    if(!b)return;
    b.textContent=prefs.enabled?"Vela anterior · "+periods[prefs.tf][0]:"Vela anterior";
    b.setAttribute("aria-pressed",String(prefs.enabled));
    menu.querySelectorAll("[data-period]").forEach(el=>el.setAttribute("aria-pressed",String(el.dataset.period===prefs.tf&&prefs.enabled)));
    menu.querySelectorAll("[data-show]").forEach(el=>el.setAttribute("aria-pressed",String(prefs.enabled&&prefs[el.dataset.show])));
  }
  function close(){menu.hidden=true;b.setAttribute("aria-expanded","false");}
  function layout(){
    if(menu.hidden)return;
    const r=b.getBoundingClientRect();if(!r.width||r.bottom<0||r.top>innerHeight){close();return;}
    menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+"px";
    menu.style.top=(r.bottom+menu.offsetHeight+8<innerHeight?r.bottom+5:Math.max(8,r.top-menu.offsetHeight-5))+"px";
  }
  function mount(event){
    if(event?.type==="cryptolexuz:candles-updated")displayedKey=selectionKey(event.detail?.selection);
    const original=byId("clPreviousDay"), next=window.CryptolexuzChart;
    if(!original||original.dataset.referenceRenderer!=="anchored"||!next?.chart||!next?.candle)return;
    if(!b){
      menu=document.createElement("section");menu.id="clReferenceV2Menu";menu.hidden=true;menu.setAttribute("aria-label","Ajustes de vela anterior");
      const heading=document.createElement("strong");heading.textContent="Vela anterior";menu.append(heading);
      const grid=document.createElement("div");grid.className="cl-reference-grid";
      for(const [id,[short]] of Object.entries(periods)){
        const x=button(short,()=>{prefs.tf=id;prefs.enabled=true;if(!prefs.lines&&!prefs.labels)prefs.lines=true;change();});x.dataset.period=id;grid.append(x);
      }
      const toggles=document.createElement("div");toggles.className="cl-reference-toggles";
      for(const [key,name] of [["lines","Líneas"],["labels","Etiquetas"]]){
        const x=button(name,()=>{if(!prefs.enabled){prefs.lines=false;prefs.labels=false;}prefs[key]=!prefs[key];prefs.enabled=prefs.lines||prefs.labels;change();});
        x.dataset.show=key;toggles.append(x);
      }
      caption=document.createElement("p");caption.setAttribute("role","status");
      menu.append(grid,toggles,caption,button("Cerrar",()=>{close();b.focus({preventScroll:true});}));
      b=original;b.addEventListener("click",()=>{if(!menu.hidden){close();return;}menu.hidden=false;b.setAttribute("aria-expanded","true");sync();layout();refresh();});
      b.setAttribute("aria-controls",menu.id);b.setAttribute("aria-expanded","false");b.setAttribute("aria-label","Vela anterior");
      const style=document.createElement("style");style.textContent=`
        #clPreviousDay[data-reference-renderer="anchored"][aria-pressed="true"],#clReferenceV2Menu button[aria-pressed="true"]{background:var(--cl-accent-soft,#603394);border-color:var(--cl-accent,#ba69ff);color:var(--cl-accent-contrast,#fff)}
        #clReferenceV2Menu{position:fixed;z-index:151;width:min(232px,calc(100vw - 16px));padding:9px;max-height:calc(100dvh - 16px);overflow:auto;border:1px solid var(--cl-accent-border,#76658c);border-radius:12px;background:#141625;color:#f8f3ff;box-shadow:0 8px 22px #0009}
        #clReferenceV2Menu[hidden]{display:none!important}
        #clReferenceV2Menu div{display:grid;gap:4px;margin:6px 0}#clReferenceV2Menu .cl-reference-grid{grid-template-columns:repeat(3,minmax(0,1fr))}#clReferenceV2Menu .cl-reference-toggles{grid-template-columns:repeat(2,minmax(0,1fr))}
        #clReferenceV2Menu button{min-height:36px;color:#f5f0ff;background:#343745;border:1px solid #535767;border-radius:7px;font:600 12px system-ui}#clReferenceV2Menu>button{width:100%}#clReferenceV2Menu p{font:11px/1.4 system-ui;margin:6px 0;min-height:16px}
        html[data-cl-appearance="light"] #clReferenceV2Menu{background:#fff;color:#172033}html[data-cl-appearance="light"] #clReferenceV2Menu button[aria-pressed="true"]{color:#172033}
        #clReferenceV2Canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
      `;
      document.head.append(style);(byId("chartSection")||document.body).append(menu);
      document.addEventListener("click",ev=>{if(!menu.hidden&&!menu.contains(ev.target)&&!b.contains(ev.target))close();});
      document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&!menu.hidden){close();b.focus({preventScroll:true});}});
      document.addEventListener("fullscreenchange",()=>{close();drawSoon();});window.addEventListener("resize",()=>{layout();drawSoon();});window.addEventListener("scroll",layout,{passive:true});
    }
    const node=byId("chart");
    if(node&&host!==node){
      host=node;resize?.disconnect();canvas?.remove();canvas=document.createElement("canvas");canvas.id="clReferenceV2Canvas";canvas.setAttribute("aria-hidden","true");
      if(getComputedStyle(host).position==="static")host.style.position="relative";
      host.append(canvas);if(window.ResizeObserver){resize=new ResizeObserver(drawSoon);resize.observe(host);}
    }
    const newScale=next.chart.timeScale();
    if(scale!==newScale){scale?.unsubscribeVisibleLogicalRangeChange?.(drawSoon);scale=newScale;scale.subscribeVisibleLogicalRangeChange?.(drawSoon);}
    chartApi=next;sync();refresh();drawSoon();
  }
  function change(){save();sync();refresh();drawSoon();}
  function refresh(){
    if(!chartApi||!prefs.enabled||document.hidden)return;
    const s=chartApi.getSelection(),tf=prefs.tf,now=Date.now()/1000;
    if(!s?.symbol||!s?.exchange||!s?.market)return;
    const key=[s.exchange,s.market,s.symbol,tf].join("|");
    if(key!==loadedKey){loadedKey=key;ref=null;lastCheck=0;request?.abort();request=null;}
    if(s.tf===tf&&(displayedKey===null||displayedKey===selectionKey(s))){
      const local=lastClosed(chartApi.getRows(),tf,now);
      if(local){ref=local;caption.textContent="Vela cerrada del periodo "+periods[tf][0];drawSoon();return;}
    }
    if(request||now-lastCheck<30)return;
    lastCheck=now;request=new AbortController();const active=request;
    caption.textContent=ref?"Vela cerrada del periodo "+periods[tf][0]:"Buscando la vela cerrada…";
    const url="/api/exchange/"+encodeURIComponent(s.exchange)+"/klines/"+encodeURIComponent(s.symbol)+"?"+new URLSearchParams({market:s.market,interval:tf,limit:"8"});
    fetch(url,{signal:active.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(result=>{
      if(key!==loadedKey||request!==active)return;
      const rows=Array.isArray(result)?result:result?.data;
      if(!Array.isArray(rows))throw Error();
      ref=lastClosed(rows,tf,Date.now()/1000);
      caption.textContent=ref?"Vela cerrada del periodo "+periods[tf][0]:"No hay una vela cerrada disponible.";drawSoon();
    }).catch(()=>{if(request===active)caption.textContent=ref?"Mostrando la última vela confirmada.":"Sin datos para este periodo.";}
    ).finally(()=>{if(request===active)request=null;});
  }
  function drawSoon(){if(!frame)frame=requestAnimationFrame(draw);}
  function draw(){
    frame=0;if(!host||!canvas||!chartApi)return;
    const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;
    const dpr=Math.min(2,devicePixelRatio||1),pw=Math.round(w*dpr),ph=Math.round(h*dpr);
    if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
    const g=canvas.getContext("2d");g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);
    if(!prefs.enabled||!ref||(!prefs.lines&&!prefs.labels))return;
    const rows=chartApi.getRows(),pane=w-(chartApi.chart.priceScale("right").width?.()||0);
    if(!rows?.length||pane<20)return;
    const sel=chartApi.getSelection();
    if(displayedKey!==null&&displayedKey!==selectionKey(sel))return;
    const count=scale.getVisibleLogicalRange?.(),zoom=Math.min(1,Math.max(0,((count?count.to-count.from:55)-20)/100));
    const reach=Math.min(112,pane*(.11+.08*zoom+(sel.tf!==prefs.tf ? .035 : 0)));
    const followOpen=prefs.tf==="1d"&&Object.hasOwn(intraday,sel.tf);
    const currentX=followOpen?scale.timeToCoordinate(rows.at(-1).time):null;
    if(followOpen&&!Number.isFinite(currentX))return;
    const levels=anchors(rows,ref,prefs.tf,sel.tf);
    g.font="600 9px system-ui";
    const labelGap=7;
    const labelWidth=prefs.labels?Math.max(0,...levels.map(a=>g.measureText(fmt.format(a.price)).width))+labelGap+2:0;
    const spacing=scale.options().barSpacing;
    const ahead=followOpen?currentX+4*(Number.isFinite(spacing)&&spacing>0?spacing:0):null;
    const safeRight=pane-labelWidth;
    const followEnd=followOpen?Math.min(ahead,Math.max(1,safeRight)):null;
    const dedupe=new Set();
    const marker=levels.flatMap(a=>{
      const key=a.time+"|"+a.price;
      if(dedupe.has(key))return [];
      dedupe.add(key);
      const y=chartApi.candle.priceToCoordinate(a.price),x=scale.timeToCoordinate(a.time);
      const end=followOpen?followEnd:x+reach;
      return Number.isFinite(y)&&y>=5&&y<=h-5&&Number.isFinite(x)&&end>0&&end>x&&x<pane
        ?[{...a,x,y,end,text:fmt.format(a.price)}]:[];
    }).sort((a,b)=>a.y-b.y);
    g.save();g.beginPath();g.rect(0,0,pane,h);g.clip();g.font="600 9px system-ui";g.textBaseline="middle";
    const labels=[];
    for(const m of marker){
      const to=Math.min(prefs.labels?Math.max(1,safeRight):pane,m.end);
      if(prefs.lines){g.strokeStyle=m.color;g.setLineDash(m.mid?[3,4]:[]);g.beginPath();g.moveTo(m.x,m.y);g.lineTo(to,m.y);g.stroke();}
      const width=g.measureText(m.text).width;
      const left=to+labelGap;
      if(prefs.labels&&left+width<=pane&&
        !labels.some(prev=>Math.abs(prev.y-m.y)<10&&left<prev.left+prev.width+3&&left+width+3>prev.left)){
        g.fillStyle=document.documentElement.dataset.clAppearance==="light"?"#164fbb":"#80b5ff";
        g.fillText(m.text,left,m.y);
        labels.push({left,width,y:m.y});
      }
    }
    g.restore();
  }
  stateLoad();
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
  for(const event of ["cryptolexuz:chart-ready","cryptolexuz:candles-updated","cryptolexuz:screen-change"])window.addEventListener(event,mount);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){lastCheck=0;mount();}});
})();
