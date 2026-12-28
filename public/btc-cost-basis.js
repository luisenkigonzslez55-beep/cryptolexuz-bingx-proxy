/* CRYPTOLEXUZ · Mapa URPD de BGeometrics, bajo demanda en Información de BTC. */
(() => {
  "use strict";
  const chartUrl="https://charts.bgeometrics.com/graphics/distribution_realized_price_dark.html";
  const sourceUrl="https://charts.bgeometrics.com/distribution_realized_price_dark.html";
  function init(){
    const info=document.getElementById("clInfoContent"), symbol=document.getElementById("symbol");
    if(!info||!symbol||document.getElementById("clBtcCostBasis"))return;
    const host=document.createElement("section");
    host.id="clBtcCostBasis";host.className="cl-module";host.hidden=true;
    host.innerHTML='<style>#clBtcCostBasis [hidden],#clBtcCostBasis[hidden]{display:none!important}#clBtcCostBasis button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;min-height:44px}#clBtcCostBasis h3{margin:0;font-size:1rem}#clBtcCostBasis header,#clBtcCostBasis footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}#clBtcCostBasis [data-map-frame]{background:#101217;border-radius:8px;overflow:hidden}#clBtcCostBasis iframe{display:block;clip-path:inset(8px 12px max(0px,calc(100% - 608px)) 8px);width:100%;height:clamp(350px,65vh,630px);border:0;border-radius:8px;background:#101217}#clBtcCostBasis a{color:inherit;text-decoration:underline}#clBtcCostBasis [data-map-close]{min-width:44px;font-size:1.45rem}#clBtcCostBasis header .cl-map-actions{display:flex;gap:4px;margin-left:auto;align-items:center}#clBtcCostBasis [data-map-expand]{width:44px;display:grid;place-items:center}#clBtcCostBasis [data-map-expand] svg{width:20px;height:20px}#clBtcCostBasis [data-map-expand][aria-pressed=false] .cl-expand-off,#clBtcCostBasis [data-map-expand][aria-pressed=true] .cl-expand-on{display:none}#clBtcCostBasisPanel[data-map-expanded]{position:fixed;inset:0;z-index:10000;box-sizing:border-box;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;border:0;padding:max(8px,env(safe-area-inset-top)) max(8px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left));background:#101217;color:#f0f4ff;display:flex;flex-direction:column;overflow:hidden}#clBtcCostBasisPanel[data-map-expanded] [data-map-frame]{flex:1;min-height:0}#clBtcCostBasisPanel[data-map-expanded] iframe{height:100%;border-radius:0}#clBtcCostBasisPanel[data-map-expanded] footer{padding-top:6px}@media(orientation:landscape) and (max-height:520px) and (pointer:coarse){#clBtcCostBasis [data-map-frame]{position:relative}#clBtcCostBasisPanel:not([data-map-expanded]) [data-map-frame]{height:clamp(120px,calc(100dvh - 108px),430px)}#clBtcCostBasis #clBtcCostBasisPanel iframe{position:absolute;inset:0;height:616px;transform-origin:top left;transform:scaleY(var(--cl-urpd-fit,1))}}</style><button type="button" data-map-open aria-expanded="false" aria-controls="clBtcCostBasisPanel">Mapa de costo base de BTC</button><div id="clBtcCostBasisPanel" hidden><header><h3>Mapa de costo base de BTC</h3><div class="cl-map-actions"><button type="button" data-map-expand aria-label="Ampliar mapa" title="Ampliar mapa" aria-pressed="false"></button><button type="button" data-map-close aria-label="Cerrar mapa de costo base">×</button></div></header><div data-map-frame></div><footer><small>Fuente: <a data-map-source target="_blank" rel="noopener noreferrer">BGeometrics</a></small><a data-map-full target="_blank" rel="noopener noreferrer">Abrir mapa completo</a></footer></div>';
    (info.firstElementChild||info).insertAdjacentElement(info.firstElementChild?"afterend":"afterbegin",host);
    const open=host.querySelector("[data-map-open]"), close=host.querySelector("[data-map-close]"),panel=host.querySelector("#clBtcCostBasisPanel"),holder=host.querySelector("[data-map-frame]");
    const fit=()=>{if(holder.clientHeight)holder.style.setProperty("--cl-urpd-fit",String(Math.min(1,holder.clientHeight/616)));};
    new ResizeObserver(fit).observe(holder);
    const expand=host.querySelector("[data-map-expand]");
    const icon=document.querySelector("#clChartFullscreen svg");
    if(icon)expand.append(icon.cloneNode(true));
    else expand.textContent="⛶";
    function setExpanded(active){
      if(active){
        panel.setAttribute("data-map-expanded","");
        if(typeof panel.showPopover==="function"){
          panel.setAttribute("popover","manual");
          try{panel.showPopover();}catch{panel.removeAttribute("popover");}
        }
      }else{
        if(panel.hasAttribute("popover")){
          try{panel.hidePopover();}catch{}
          panel.removeAttribute("popover");
        }
        panel.removeAttribute("data-map-expanded");
      }
      const name=active?"Volver a vista normal":"Ampliar mapa";
      expand.setAttribute("aria-label",name);expand.title=name;
      expand.setAttribute("aria-pressed",String(active));
    }
    expand.addEventListener("click",()=>{setExpanded(!panel.hasAttribute("data-map-expanded"));expand.focus({preventScroll:true});});
    for(const link of host.querySelectorAll("a"))link.href=sourceUrl;
    const historyKey="clBtcCostBasisOpen";
    let closingHistory=false;
    function dismiss(restore, unwind=true){
      const wasOpen=!panel.hidden;
      setExpanded(false);
      panel.hidden=true;open.hidden=false;open.setAttribute("aria-expanded","false");
      holder.replaceChildren();
      if(restore)open.focus({preventScroll:true});
      if(wasOpen&&unwind&&history.state?.[historyKey]===true){
        closingHistory=true;
        history.back();
      }
    }
    function sync(){
      const value=window.CryptolexuzChart?.getSelection?.()?.symbol||symbol.value;
      host.hidden=!/^BTC(?:[-/])?(?:USD|USDT|USDC)(?:[-.]?(?:PERP|P))?$/i.test(value);
      if(host.hidden||info.hidden)dismiss(false);
    }
    function showMap(){
      if(!panel.hidden||host.hidden||info.hidden)return;
      const frame=document.createElement("iframe");
      frame.title="Distribución del precio realizado de Bitcoin (BGeometrics)";
      frame.referrerPolicy="no-referrer";
      frame.setAttribute("sandbox","allow-scripts allow-same-origin");
      frame.allowFullscreen=true;frame.src=chartUrl;
      panel.hidden=false;open.setAttribute("aria-expanded","true");open.hidden=true;
      holder.replaceChildren(frame);fit();close.focus({preventScroll:true});
    }
    open.addEventListener("click",()=>{
      if(closingHistory||!panel.hidden)return;
      if(history.state?.[historyKey]!==true){
        const previous=history.state;
        try{history.pushState({...previous,[historyKey]:true},"");}catch{}
      }
      showMap();
    });
    window.addEventListener("popstate",event=>{
      closingHistory=false;
      if(event.state?.[historyKey]===true){
        if(host.hidden)return;
        if(info.hidden)document.querySelector("#chartSection [data-chart-view=info]")?.click();
        showMap();
      }else if(!panel.hidden){
        dismiss(false,false);
        const graph=document.querySelector("#chartSection [data-chart-view=graph]");
        graph?.click();
        graph?.focus({preventScroll:true});
      }
    });
    close.addEventListener("click",()=>dismiss(true));
    host.addEventListener("keydown",e=>{
      if(e.key!=="Escape"||panel.hidden)return;
      e.preventDefault();
      if(panel.hasAttribute("data-map-expanded")){setExpanded(false);expand.focus({preventScroll:true});}
      else dismiss(true);
    });
    symbol.addEventListener("change",sync);
    window.addEventListener("cryptolexuz:candles-updated",sync);
    new MutationObserver(sync).observe(info,{attributes:true,attributeFilter:["hidden"]});
    sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
