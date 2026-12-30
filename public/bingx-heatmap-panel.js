(() => {
  "use strict";
  const OPEN = "Mapa de calor de liquidaciones";
  const styles = `
    #clHeatmap[hidden],#clHeatmap [hidden]{display:none!important}
    #clHeatmap button,#clHeatmap select{min-height:44px;color:inherit;border:1px solid #68708b66;border-radius:8px;background:transparent;font:inherit;padding:0 10px;cursor:pointer}
    #clHeatmap button[data-open]{border:0;padding:0}
    #clHeatmap header,#clHeatmap footer{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
    #clHeatmap h3{margin:0;font-size:1rem}#clHeatmap header [data-space]{flex:1}
    #clHeatmap svg{width:20px;height:20px;vertical-align:middle}
    #clHeatmap [data-expand][aria-pressed=false] .cl-expand-off,#clHeatmap [data-expand][aria-pressed=true] .cl-expand-on{display:none}
    #clHeatmapView{background:#101019;color:#f1f1f6;padding:8px;border-radius:8px}
    #clHeatmapView[data-expanded]{position:fixed;inset:0;width:100%;height:100dvh;box-sizing:border-box;max-width:none;max-height:none;z-index:10002;margin:0;border:0;border-radius:0;display:flex;flex-direction:column}
    #clHeatmap [data-figure]{position:relative;min-height:300px;height:clamp(320px,61vh,640px)}
    #clHeatmapView[data-expanded] [data-figure]{flex:1;height:auto;min-height:0}
    #clHeatmap canvas{width:100%;height:100%;display:block}
    #clHeatmap footer a{color:#c2b8ff}
    #clHeatmap select option{background:#161628;color:#fff}
  `;
  function init(){
    const info=document.getElementById("clInfoContent"), symbol=document.getElementById("symbol");
    if(!info||!symbol||document.getElementById("clHeatmap"))return;
    const box=document.createElement("section");box.id="clHeatmap";box.className="cl-module";box.hidden=true;
    box.innerHTML=`<style>${styles}</style><button type="button" data-open aria-expanded="false" aria-controls="clHeatmapView">${OPEN}</button><section id="clHeatmapView" hidden><header><h3>${OPEN}</h3><span data-space></span><label>Periodo <select aria-label="Periodo del mapa"><option>12h</option><option>1d</option><option>1w</option><option selected>1M</option><option>3M</option><option>1y</option></select></label><button type="button" data-expand aria-pressed="false" aria-label="Ampliar mapa"></button><button type="button" data-close aria-label="Cerrar mapa de liquidaciones">×</button></header><p data-status role="status"></p><div data-figure hidden><canvas aria-label="Mapa de calor por precio y tiempo"></canvas></div><footer><small>Fuente: BingX · Intensidad relativa, no dólares ni liquidaciones ejecutadas.</small> <a data-source href="https://bingx.com/en/perpetual/BTC-USDT" target="_blank" rel="noopener noreferrer">Ver en BingX</a></footer></section>`;
    const anchor=document.getElementById("clBtcCostBasis")||info.firstElementChild;
    anchor?anchor.after(box):info.append(box);
    const open=box.querySelector("[data-open]"), panel=box.querySelector("#clHeatmapView"), expand=box.querySelector("[data-expand]"),
      close=box.querySelector("[data-close]"), status=box.querySelector("[data-status]"), figure=box.querySelector("[data-figure]"),
      chart=box.querySelector("canvas"), period=box.querySelector("select"), g=chart.getContext("2d");
    const icon=document.querySelector("#clChartFullscreen svg");if(icon)expand.append(icon.cloneNode(true));else expand.textContent="⛶";
    let data=null, request=null, map=null, selected=null, supported=null, listing=null;
    const priceFmt=new Intl.NumberFormat("es-MX",{maximumFractionDigits:2});
    const stamp=t=>new Date(t).toLocaleString("es-MX",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
    const candidate=()=>/^[A-Z0-9]{2,20}-USDT$/.test(symbol.value) && !symbol.value.startsWith("NCC") && !symbol.value.startsWith("NCS");
    function setExpanded(on){
      panel.toggleAttribute("data-expanded",on);
      if(on&&typeof panel.showPopover==="function"){
        panel.setAttribute("popover","manual");try{panel.showPopover();}catch{panel.removeAttribute("popover");}
      }else if(!on&&panel.hasAttribute("popover")){
        try{panel.hidePopover();}catch{}panel.removeAttribute("popover");
      }
      expand.setAttribute("aria-pressed",String(on));
      expand.setAttribute("aria-label",on?"Volver a vista normal":"Ampliar mapa");requestAnimationFrame(render);
    }
    function dismiss(restore=false){
      request?.abort();request=null;setExpanded(false);panel.hidden=true;open.hidden=false;open.setAttribute("aria-expanded","false");
      if(restore)open.focus({preventScroll:true});
    }
    function sync(){
      box.hidden=!candidate() || (supported!==null && !supported.includes(symbol.value));
      if(box.hidden||info.hidden)dismiss();
      if(!box.hidden && !info.hidden && supported===null && !listing){
        listing=fetch("/api/bingx/liquidation-heatmap/symbols").then(async r=>{
          const body=await r.json();if(!r.ok||!Array.isArray(body.symbols))return;
          supported=body.symbols;sync();
        }).catch(()=>{}).finally(()=>{listing=null;});
      }
    }
    async function load(){
      request?.abort();const active=new AbortController();request=active;
      const pair=symbol.value;box.querySelector("[data-source]").href="https://bingx.com/en/perpetual/"+encodeURIComponent(pair);
      data=null;selected=null;map=null;figure.hidden=true;status.textContent="Cargando mapa de BingX…";
      try{
        const r=await fetch("/api/bingx/liquidation-heatmap?interval="+encodeURIComponent(period.value)+"&symbol="+encodeURIComponent(pair),{signal:active.signal});
        const result=await r.json();
        if(request!==active)return;
        if(!r.ok)throw Error(result.error||"Mapa no disponible.");
        data=result;figure.hidden=false;status.textContent="Actualizado: "+stamp(data.updateTime);render();
      }catch(e){if(request===active)status.textContent=e.name==="AbortError"?"":"Mapa no disponible. "+e.message;}
    }
    const gradient=[[65,39,119],[48,102,152],[24,158,140],[112,200,94],[246,220,72]];
    function color(v){
      const i=Math.max(0,Math.min(4,v*4)),a=gradient[Math.floor(i)],b=gradient[Math.min(4,Math.ceil(i))],f=i%1;
      return "rgb("+a.map((x,j)=>Math.round(x+(b[j]-x)*f)).join(",")+")";
    }
    function render(){
      if(!data||figure.hidden||panel.hidden)return;
      const w=chart.clientWidth,h=chart.clientHeight,d=Math.min(2,devicePixelRatio||1);if(w<100||h<100)return;
      const pad=8,right=w-65,top=8,bottom=h-27;
      const {timeAxis:t,priceAxis:p,points,klines,maxIntensity}=data;
      const dx=(right-pad)/t.length,dy=(bottom-top)/p.length;
      chart.width=Math.round(w*d);chart.height=Math.round(h*d);g.setTransform(d,0,0,d,0,0);
      g.fillStyle="#101019";g.fillRect(0,0,w,h);
      const xp=i=>pad+(i+.5)*dx, yp=i=>bottom-(i+.5)*dy;
      function indexAt(axis,value){
        let l=0,r=axis.length-1;
        while(r-l>1){const m=(l+r)>>1;if(axis[m]<=value)l=m;else r=m;}
        return l+(value-axis[l])/(axis[r]-axis[l]);
      }
      const xTime=v=>xp(indexAt(t,v));
      const yPrice=v=>yp(indexAt(p,v));
      const cell=new Map();
      for(const [i,j,value] of points){
        cell.set(i*p.length+j,value);g.fillStyle=color(Math.sqrt(value/maxIntensity));
        g.fillRect(xp(i)-dx/2,yp(j)-dy/2,dx+.2,dy+.2);
      }
      g.save();g.beginPath();g.rect(pad,top,right-pad,bottom-top);g.clip();
      for(const c of klines){
        const x=xTime(c.time);g.strokeStyle=g.fillStyle=c.close>=c.open?"#2be0a1":"#ff5775";
        g.beginPath();g.moveTo(x,yPrice(c.high));g.lineTo(x,yPrice(c.low));g.stroke();
        g.fillRect(x-Math.max(1,dx*.25),Math.min(yPrice(c.open),yPrice(c.close)),Math.max(2,dx*.5),Math.max(1,Math.abs(yPrice(c.open)-yPrice(c.close))));
      }
      if(selected){const [i,j]=selected;g.strokeStyle="#ffffff";g.setLineDash([3,4]);g.beginPath();g.moveTo(xp(i),top);g.lineTo(xp(i),bottom);g.moveTo(pad,yp(j));g.lineTo(right,yp(j));g.stroke();}g.restore();
      g.fillStyle="#d7d6e5";g.font="10px system-ui";g.textBaseline="middle";
      for(let k=0;k<=4;k++){const j=Math.round((p.length-1)*k/4);g.fillText(priceFmt.format(p[j]),right+4,yp(j));}
      const nx=w<550?2:4;
      for(let k=0;k<=nx;k++){const i=Math.round((t.length-1)*k/nx);const label=stamp(t[i]);g.fillText(label,Math.min(right-g.measureText(label).width,Math.max(pad,xp(i)-28)),h-12);}
      map={pad,top,right,bottom,dx,dy,cell};
    }
    chart.addEventListener("pointerdown",e=>{
      if(!map||!data)return;
      const r=chart.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      if(x<map.pad||x>=map.right||y<map.top||y>=map.bottom)return;
      const i=Math.floor((x-map.pad)/map.dx),j=Math.floor((map.bottom-y)/map.dy);
      const intensity=map.cell.get(i*data.priceAxis.length+j);selected=[i,j];
      status.textContent=stamp(data.timeAxis[i])+" · "+priceFmt.format(data.priceAxis[j])+" USDT · "+(intensity==null?"Sin lectura":"Intensidad "+priceFmt.format(intensity));
      render();
    });
    open.addEventListener("click",()=>{panel.hidden=false;open.hidden=true;open.setAttribute("aria-expanded","true");close.focus();load();});
    close.addEventListener("click",()=>dismiss(true)); expand.addEventListener("click",()=>setExpanded(!panel.hasAttribute("data-expanded")));
    period.addEventListener("change",load);symbol.addEventListener("change",()=>{dismiss();sync();});
    box.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden){e.preventDefault();if(panel.hasAttribute("data-expanded"))setExpanded(false);else dismiss(true);}});
    new ResizeObserver(render).observe(figure);
    new MutationObserver(sync).observe(info,{attributes:true,attributeFilter:["hidden"]});
    sync();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
