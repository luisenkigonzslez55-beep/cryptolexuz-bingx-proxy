/* CRYPTOLEXUZ: segundo control de vela cerrada, independiente del original. */
(() => {
  "use strict";
  const periods={"15m":["15m",900],"30m":["30m",1800],"4h":["4H",14400],"1d":["D",86400],"1w":["S",604800],"1M":["M",0]};
  const storeKey="cryptolexuz-reference-v2";
  const prefs={tf:"1d",lines:true,labels:false,enabled:false};
  const byId=id=>document.getElementById(id);
  let b,menu,caption,canvas,host,chartApi,scale,resize,frame=0,request=null,ref=null,loadedKey="",lastCheck=0;
  const fmt=new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:8});
  const periodEnd=(time,tf)=>{
    if(tf!=="1M")return time+(periods[tf]?.[1]||60);
    const d=new Date(time*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1,d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())/1000;
  };
  const lastClosed=(rows,tf,now)=>rows.reduce((best,r)=>{
    const c=Object.fromEntries(["time","open","high","low","close"].map(key=>[key,Number(r[key])]));
    return Object.values(c).every(Number.isFinite)&&c.time>0&&c.low>0&&c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close)&&
      periodEnd(c.time,tf)<=now-2&&(!best||c.time>best.time)?c:best;
  },null);
  const values=c=>[...new Map([[c.high,"#adc9ff"],[Math.max(c.open,c.close),"#b4bfd9"],[(c.high+c.low)/2,"#f2ce75"],[Math.min(c.open,c.close),"#b4bfd9"],[c.low,"#adc9ff"]]).entries()];
  function stateLoad(){try{const s=JSON.parse((window.CLPanelPrefs||localStorage).getItem(storeKey)||"{}");
    if(Object.hasOwn(periods,s.tf))prefs.tf=s.tf;
    for(const k of ["lines","labels","enabled"])if(typeof s[k]==="boolean")prefs[k]=s[k];
  }catch{}}
  function save(){try{(window.CLPanelPrefs||localStorage).setItem(storeKey,JSON.stringify(prefs));}catch{}}
  function button(label,fn){const el=document.createElement("button");el.type="button";el.textContent=label;el.addEventListener("click",fn);return el;}
  function sync(){
    if(!b)return;
    b.textContent=prefs.enabled?"Vela ant. + · "+periods[prefs.tf][0]:"Vela ant. +";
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
  function mount(){
    const original=byId("clPreviousDay"), next=window.CryptolexuzChart;
    if(!original||!next?.chart||!next?.candle)return;
    if(!b){
      menu=document.createElement("section");menu.id="clReferenceV2Menu";menu.hidden=true;menu.setAttribute("aria-label","Ajustes de vela anterior nueva");
      const heading=document.createElement("strong");heading.textContent="Vela anterior nueva";menu.append(heading);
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
      b=button("Vela ant. +",()=>{if(!menu.hidden){close();return;}menu.hidden=false;b.setAttribute("aria-expanded","true");sync();layout();refresh();});
      b.id="clReferenceV2Button";b.className="cl-chart-layer-toggle";b.setAttribute("aria-controls",menu.id);b.setAttribute("aria-expanded","false");b.setAttribute("aria-label","Vela anterior nueva");
      const style=document.createElement("style");style.textContent=`
        #clReferenceV2Button[aria-pressed="true"],#clReferenceV2Menu button[aria-pressed="true"]{background:var(--cl-accent-soft,#603394);border-color:var(--cl-accent,#ba69ff);color:var(--cl-accent-contrast,#fff)}
        #clReferenceV2Menu{position:fixed;z-index:151;width:min(232px,calc(100vw - 16px));padding:9px;max-height:calc(100dvh - 16px);overflow:auto;border:1px solid var(--cl-accent-border,#76658c);border-radius:12px;background:#141625;color:#f8f3ff;box-shadow:0 8px 22px #0009}
        #clReferenceV2Menu[hidden]{display:none!important}
        #clReferenceV2Menu div{display:grid;gap:4px;margin:6px 0}#clReferenceV2Menu .cl-reference-grid{grid-template-columns:repeat(3,minmax(0,1fr))}#clReferenceV2Menu .cl-reference-toggles{grid-template-columns:repeat(2,minmax(0,1fr))}
        #clReferenceV2Menu button{min-height:36px;color:#f5f0ff;background:#343745;border:1px solid #535767;border-radius:7px;font:600 12px system-ui}#clReferenceV2Menu>button{width:100%}#clReferenceV2Menu p{font:11px/1.4 system-ui;margin:6px 0;min-height:16px}
        html[data-cl-appearance="light"] #clReferenceV2Menu{background:#fff;color:#172033}html[data-cl-appearance="light"] #clReferenceV2Menu button[aria-pressed="true"]{color:#172033}
        #clReferenceV2Canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
      `;
      document.head.append(style);document.body.append(menu);
      document.addEventListener("click",ev=>{if(!menu.hidden&&!menu.contains(ev.target)&&!b.contains(ev.target))close();});
      document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&!menu.hidden){close();b.focus({preventScroll:true});}});
      window.addEventListener("resize",()=>{layout();drawSoon();});window.addEventListener("scroll",layout,{passive:true});
    }
    if(b.parentElement!==original.parentElement)original.after(b);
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
    if(s.tf===tf){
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
    const end=periodEnd(ref.time,prefs.tf);
    let ix=rows.findIndex((c,i)=>c.time>=ref.time||(i+1<rows.length&&rows[i+1].time>ref.time));
    if(ix<0)return;
    const count=scale.getVisibleLogicalRange?.(),zoom=Math.min(1,Math.max(0,((count?count.to-count.from:55)-20)/100));
    const reach=Math.min(235,pane*(.15+.14*zoom+(sel.tf !== prefs.tf ? .06 : 0)));
    const marker=values(ref).map(([val,color])=>{
      const exact=val===ref.high||val===ref.low?rows.findIndex((c,i)=>i>=ix&&c.time>=ref.time&&c.time<end&&(val===ref.high?Number(c.high):Number(c.low))===val):-1;
      return {y:chartApi.candle.priceToCoordinate(val),x:scale.logicalToCoordinate(exact<0?ix:exact),text:fmt.format(val),color,val};
    }).filter(a=>Number.isFinite(a.y)&&a.y>=5&&a.y<=h-5&&Number.isFinite(a.x)&&a.x>=0&&a.x<pane).sort((a,b)=>a.y-b.y);
    g.save();g.beginPath();g.rect(0,0,pane,h);g.clip();g.font="600 9px system-ui";g.textBaseline="middle";
    const wh=prefs.labels&&marker.length?Math.max(...marker.map(m=>g.measureText(m.text).width))+5:0;
    const gap=Math.min(11,Math.max(0,(h-12)/Math.max(1,marker.length-1)));
    const yy=marker.map((m,i)=>Math.max(m.y,6+i*gap));for(let i=1;i<yy.length;i++)yy[i]=Math.max(yy[i],yy[i-1]+gap);
    for(let i=yy.length-1;i>=0;i--)yy[i]=Math.min(yy[i],i+1<yy.length?yy[i+1]-gap:h-6);
    for(const [i,m] of marker.entries()){
      const to=Math.max(3,Math.min(pane-wh-4,m.x>=wh+15?m.x-wh-7:m.x+6)),from=Math.max(0,to-reach);
      if(prefs.lines){g.strokeStyle=m.color;g.setLineDash(m.val===(ref.high+ref.low)/2?[3,4]:[]);g.beginPath();g.moveTo(from,m.y);g.lineTo(to,m.y);g.stroke();}
      if(prefs.labels){g.fillStyle=document.documentElement.dataset.clAppearance==="light"?"#164fbb":"#80b5ff";g.fillText(m.text,to+4,yy[i]);}
    }
    g.restore();
  }
  stateLoad();
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",mount,{once:true});else mount();
  for(const event of ["cryptolexuz:chart-ready","cryptolexuz:candles-updated","cryptolexuz:screen-change"])window.addEventListener(event,mount);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden){lastCheck=0;mount();}});
})();
