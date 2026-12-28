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
    host.innerHTML='<style>#clBtcCostBasis [hidden],#clBtcCostBasis[hidden]{display:none!important}#clBtcCostBasis button{font:inherit;color:inherit;background:none;border:0;cursor:pointer;min-height:44px}#clBtcCostBasis h3{margin:0;font-size:1rem}#clBtcCostBasis header,#clBtcCostBasis footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}#clBtcCostBasis iframe{display:block;width:100%;height:clamp(350px,65vh,630px);border:0;border-radius:8px;background:#101217}#clBtcCostBasis a{color:inherit;text-decoration:underline}#clBtcCostBasis [data-map-close]{min-width:44px;font-size:1.45rem}</style><button type="button" data-map-open aria-expanded="false" aria-controls="clBtcCostBasisPanel">Mapa de costo base de BTC</button><div id="clBtcCostBasisPanel" hidden><header><h3>Mapa de costo base de BTC</h3><button type="button" data-map-close aria-label="Cerrar mapa de costo base">×</button></header><div data-map-frame></div><footer><small>Fuente: <a data-map-source target="_blank" rel="noopener noreferrer">BGeometrics</a></small><a data-map-full target="_blank" rel="noopener noreferrer">Abrir mapa completo</a></footer></div>';
    (info.firstElementChild||info).insertAdjacentElement(info.firstElementChild?"afterend":"afterbegin",host);
    const open=host.querySelector("[data-map-open]"), close=host.querySelector("[data-map-close]"),panel=host.querySelector("#clBtcCostBasisPanel"),holder=host.querySelector("[data-map-frame]");
    for(const link of host.querySelectorAll("a"))link.href=sourceUrl;
    function dismiss(restore){
      panel.hidden=true;open.hidden=false;open.setAttribute("aria-expanded","false");
      holder.replaceChildren();
      if(restore)open.focus({preventScroll:true});
    }
    function sync(){
      const value=window.CryptolexuzChart?.getSelection?.()?.symbol||symbol.value;
      host.hidden=!/^BTC(?:[-/])?(?:USD|USDT|USDC)(?:[-.]?(?:PERP|P))?$/i.test(value);
      if(host.hidden||info.hidden)dismiss(false);
    }
    open.addEventListener("click",()=>{
      const frame=document.createElement("iframe");
      frame.title="Distribución del precio realizado de Bitcoin (BGeometrics)";
      frame.referrerPolicy="no-referrer";
      frame.setAttribute("sandbox","allow-scripts allow-same-origin");
      frame.allowFullscreen=true;frame.src=chartUrl;
      panel.hidden=false;open.setAttribute("aria-expanded","true");open.hidden=true;
      holder.replaceChildren(frame);close.focus({preventScroll:true});
    });
    close.addEventListener("click",()=>dismiss(true));
    host.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){e.preventDefault();dismiss(true);}});
    symbol.addEventListener("change",sync);
    window.addEventListener("cryptolexuz:candles-updated",sync);
    new MutationObserver(sync).observe(info,{attributes:true,attributeFilter:["hidden"]});
    sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
