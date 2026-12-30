/* CRYPTOLEXUZ: libro del activo y profundidad bajo la gráfica, independiente del mapa de calor. */
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
  const number=(v,max=4)=>new Intl.NumberFormat("en-US",{maximumFractionDigits:max}).format(v);
  const price=v=>number(v,Math.abs(v)>=100?2:Math.abs(v)>=1?4:Math.abs(v)>=.01?6:8);
  const state={book:null,key:"",view:"book",timer:null,request:null,seq:0};
  let section,bookHost,depthHost;
  const selected=()=>{const s=window.CryptolexuzChart?.getSelection?.()||{};return {symbol:s.symbol||"BTC-USDT",exchange:s.exchange==="combined"?"bingx":s.exchange||"bingx",market:s.market||"perpetual"};};
  const key=s=>[s.exchange,s.market,s.symbol].join("|");
  function normalize(raw){
    const d=raw?.data||raw;
    const side=arr=>(Array.isArray(arr)?arr:[]).map(o=>({p:Number(Array.isArray(o)?o[0]:o?.price),q:Number(Array.isArray(o)?o[1]:o?.quantity??o?.size??o?.qty)})).filter(o=>Number.isFinite(o.p)&&o.p>0&&Number.isFinite(o.q)&&o.q>0);
    const bids=side(d?.bids).sort((a,b)=>b.p-a.p),asks=side(d?.asks).sort((a,b)=>a.p-b.p);
    if(!bids.length||!asks.length||bids[0].p>=asks[0].p)throw Error("Libro no disponible");
    return {bids,asks};
  }
  function visible(){return section?.open&&!document.hidden&&section.getClientRects().length>0&&window.CryptolexuzNavigation?.getScreen?.()==="charts";}
  function formatSource(s){return s.exchange.toUpperCase()+" · "+s.symbol+" · "+new Date().toLocaleTimeString("es-MX");}
  function bookTable(book,source){
    const box=el("div",undefined,"cl-ob-grid");
    for(const [title,list,cls] of [["Ventas · ASK",book.asks,"ask"],["Compras · BID",book.bids,"bid"]]){
      const col=el("div",undefined,"cl-ob-side "+cls);col.append(el("strong",title),el("div","Precio   ·   Cantidad   ·   USDT","cl-ob-head"));
      const levels=list.slice(0,10),max=Math.max(...levels.map(x=>x.p*x.q),1);
      for(const o of levels){const row=el("div",undefined,"cl-ob-row");const bar=el("i");bar.style.width=(100*o.p*o.q/max)+"%";row.append(bar,el("span",price(o.p)),el("span",number(o.q,6)),el("span",number(o.p*o.q,2)));col.append(row);}
      box.append(col);
    }
    bookHost.replaceChildren(el("p",source,"cl-ob-note"),box,el("p","Diez niveles por lado. Son órdenes pendientes; pueden cambiar o desaparecer.","cl-ob-note"));
  }
  function depthGraph(book,source){
    const svgNS="http://www.w3.org/2000/svg",svg=document.createElementNS(svgNS,"svg");
    svg.setAttribute("viewBox","0 0 360 180");svg.setAttribute("role","img");svg.setAttribute("aria-label","Profundidad acumulada de compras y ventas por precio");
    const sum=ls=>ls.reduce((a,o)=>a+o.q,0), b=sum(book.bids), a=sum(book.asks), max=Math.max(a,b),low=book.bids.at(-1).p,high=book.asks.at(-1).p;
    const X=p=>12+(p-low)/(high-low)*336, Y=q=>150-q/max*126;
    const path=(d,color,fill)=>{const p=document.createElementNS(svgNS,"path");p.setAttribute("d",d);p.setAttribute("stroke",color);p.setAttribute("stroke-width","1.8");p.setAttribute("fill",fill);svg.append(p);};
    for(const [levels,color,fill] of [[book.bids,"#00d5a0","#00d5a033"],[book.asks,"#ff567e","#ff567e33"]]){
      let total=0;const points=levels.map(o=>[X(o.p),Y(total+=o.q)]);
      let d="M"+points[0][0]+" 150 L"+points[0].join(" ");for(const j of points.slice(1))d+=" H"+j[0]+" V"+j[1];d+=" V150 Z";path(d,color,fill);
    }
    const axis=document.createElementNS(svgNS,"path");axis.setAttribute("d","M12 150H348");axis.setAttribute("stroke","currentColor");axis.setAttribute("opacity",".6");svg.append(axis);
    for(const [p,x,anchor] of [[low,12,"start"],[high,348,"end"]]){const t=document.createElementNS(svgNS,"text");t.setAttribute("x",x);t.setAttribute("y","168");t.setAttribute("fill","currentColor");t.setAttribute("font-size","10");t.setAttribute("text-anchor",anchor);t.textContent=price(p);svg.append(t);}
    const summary=el("div",undefined,"cl-ob-grid");summary.append(el("strong","Compras: "+number(b,4),"bid"),el("strong","Ventas: "+number(a,4),"ask"));
    depthHost.replaceChildren(el("p",source,"cl-ob-note"),summary,svg,el("p",book.bids.length+" compras · "+book.asks.length+" ventas · cantidad acumulada por precio. No equivale a operaciones ejecutadas.","cl-ob-note"));
  }
  function paint(){if(!state.book)return;const s=selected();if(key(s)!==state.key)return;const src=state.book.source;bookTable(state.book,src);if(state.view==="depth")depthGraph(state.book,src);}
  function clear(reason){state.book=null;bookHost.replaceChildren(el("p",reason,"cl-ob-note"));if(state.view==="depth")depthHost.replaceChildren(el("p",reason,"cl-ob-note"));}
  function stop(){clearInterval(state.timer);state.timer=null;state.seq++;state.request?.abort();state.request=null;}
  async function refresh(){
    if(!visible())return;
    const s=selected(), k=key(s);
    if(k!==state.key){state.request?.abort();state.request=null;state.key=k;clear("Consultando órdenes de "+s.symbol+"…");}
    if(state.request)return;
    const c=new AbortController(), seq=++state.seq;state.request=c;
    const timeout=setTimeout(()=>c.abort(),12000);
    try{
      const url="/api/exchange/"+encodeURIComponent(s.exchange)+"/depth/"+encodeURIComponent(s.symbol)+"?"+new URLSearchParams({market:s.market,limit:"100"});
      const res=await fetch(url,{signal:c.signal,cache:"no-store"});if(!res.ok)throw Error("HTTP "+res.status);
      const data=normalize(await res.json());
      if(seq!==state.seq||k!==key(selected())||!visible())return;
      state.book={...data,source:formatSource(s)};paint();
    }catch(e){if(seq===state.seq&&visible()){clear("Sin datos de profundidad de "+s.exchange.toUpperCase()+". Se volverá a intentar.");}}
    finally{clearTimeout(timeout);if(state.request===c)state.request=null;}
  }
  function sync(){
    if(!visible()){stop();return;}
    if(!state.timer){refresh();state.timer=setInterval(refresh,5000);}
    else refresh();
  }
  function init(){
    section=$("orderbookSection");bookHost=$("clBookView");depthHost=$("clBookAlternate");if(!section||!bookHost||!depthHost)return;
    const style=el("style");style.textContent=`
      #orderbookSection{margin:8px 0;scroll-margin-top:10px;padding:8px 10px}
      #chartSection.cl-chart-fullscreen #clOrderBookToggle{display:none!important}
      #orderbookSection summary{cursor:pointer;font-weight:600;padding:5px 0}
      #orderbookSection #clLiquidityBook{display:none!important}
      #orderbookSection .cl-book-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}
      #orderbookSection :is(.cl-book-bar,#bid,#ask,#status,#updated){display:none!important}
      #orderbookSection>p:has(> #bid),#orderbookSection>p:has(> #ask),#orderbookSection>small:has(> #updated){display:none!important}
      #orderbookSection [hidden]{display:none!important}
      .cl-ob-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;min-width:0}
      .cl-ob-side{min-width:0}
      .cl-ob-grid .bid,.cl-ob-side.bid{color:#00d5a0}.cl-ob-grid .ask,.cl-ob-side.ask{color:#ff567e}
      .cl-ob-head,.cl-ob-note{font:11px/1.4 system-ui;opacity:.85;margin:5px 0}
      .cl-ob-row{position:relative;display:grid;grid-template-columns:1fr 1fr 1fr;gap:3px;min-height:22px;align-items:center;font:11px system-ui;font-variant-numeric:tabular-nums}
      .cl-ob-row i{position:absolute;inset:1px auto 1px 0;background:currentColor;opacity:.14;border-radius:3px}
      .cl-ob-row span{position:relative;text-align:right;white-space:nowrap}.cl-ob-row span:first-of-type{text-align:left}
      #clBookAlternate svg{display:block;width:min(100%,620px);height:auto;margin:0 auto}
      @media(max-width:540px){.cl-ob-grid:has(.cl-ob-side){grid-template-columns:1fr}}
    `;document.head.append(style);
    const button=$("clOrderBookToggle");
    function updateToggle(){button?.setAttribute("aria-pressed",String(section.open));button?.classList.toggle("active",section.open);sync();}
    section.addEventListener("toggle",updateToggle);
    button?.addEventListener("click",()=>{section.open=!section.open;updateToggle();});
    updateToggle();
    window.addEventListener("cryptolexuz:book-view",ev=>{state.view=ev.detail.view;paint();sync();});
    window.addEventListener("cryptolexuz:screen-change",sync);
    window.addEventListener("cryptolexuz:candles-updated",()=>{if(state.key!==key(selected()))sync();});
    document.addEventListener("visibilitychange",sync);
    document.querySelectorAll("[data-chart-view]").forEach(b=>b.addEventListener("click",()=>requestAnimationFrame(sync)));
    for(const id of ["symbol","market","exchange"])$(id)?.addEventListener("change",()=>requestAnimationFrame(sync));
    new MutationObserver(sync).observe($("chartSection"),{attributes:true,attributeFilter:["class"]});
    sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
