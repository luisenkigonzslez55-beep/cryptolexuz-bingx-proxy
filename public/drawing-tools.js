/* CRYPTOLEXUZ — Herramientas de dibujo V6
   Herramientas táctiles estilo TradingView, rectángulos movibles y ajustables.
   No ejecuta órdenes.
*/
"use strict";
(() => {
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function aim(x,y,width,height,touch) {
    return {x:clamp(x,0,width),y:clamp(y-(touch?42:0),0,height)};
  }
  function riskReward(entry,target,stop) {
    if (![entry,target,stop].every(p=>Number.isFinite(p)&&p>0))return null;
    const move=target-entry, adverse=stop-entry;
    if(!move||!adverse||Math.sign(move)===Math.sign(adverse))return null;
    return {side:move>0?'Long':'Short',reward:Math.abs(move/entry)*100,risk:Math.abs(adverse/entry)*100};
  }
  function sampleRisk(entry,side="Long"){
    const dir=side==="Short"?-1:1;
    return {a:{...entry},b:{...entry,price:entry.price*(1+.02*dir)},stop:{...entry,price:entry.price*(1-.01*dir)}};
  }
  function translateRisk(item,deltaTime,deltaPrice){
    const entry=item.a.price+deltaPrice;
    if(!Number.isFinite(entry)||entry<=0||!Number.isFinite(deltaTime))return null;
    const ratio=entry/item.a.price;
    const move=p=>({time:p.time+deltaTime,price:p.price*ratio});
    return {a:{time:item.a.time+deltaTime,price:entry},b:move(item.b),stop:move(item.stop)};
  }
  function adjustRiskLevel(item,field,price){
    const entry=item.a.price, delta=price-entry;
    if(!Number.isFinite(price)||price<=0||Math.abs(delta)<entry*.00001)return null;
    if(field==="stop"){
      return riskReward(entry,item.b.price,price)?{b:{...item.b},stop:{...item.stop,price}}:null;
    }
    if(field!=="target")return null;
    const stopPrice=entry-Math.sign(delta)*Math.abs(item.stop.price-entry);
    return riskReward(entry,price,stopPrice)?{b:{...item.b,price},stop:{...item.stop,price:stopPrice}}:null;
  }
  const frameSeconds={"1m":60,"3m":180,"5m":300,"15m":900,"30m":1800,"1h":3600,"2h":7200,"4h":14400,"6h":21600,"8h":28800,"12h":43200,"1d":86400,"3d":259200,"1w":604800};
  function closedBy(time,tf,now){
    if(tf==="1M"){const d=new Date(time*1000);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)/1000<=now-2;}
    return Number.isFinite(frameSeconds[tf])&&time+frameSeconds[tf]<=now-2;
  }
  function entryBias(candles,point,tf,now){
    const unknown={side:null,reason:"Sin datos suficientes: recuadro de ejemplo"};
    if(!point||!(point.price>0)||!Number.isFinite(point.time))return unknown;
    const bars=candles.filter(c=>c.time<=point.time&&closedBy(c.time,tf,now)&&
      [c.high,c.low,c.close].every(Number.isFinite)).slice(-30);
    if(bars.length<12)return unknown;
    const last=bars.at(-1),prev=bars.at(-2),n=bars.length;
    // Reject missing/repeated candles in continuous streams rather than inferring a break from a gap.
    if(frameSeconds[tf]&&bars.some((c,i)=>i&&c.time-bars[i-1].time!==frameSeconds[tf]))return unknown;
    const ranges=bars.slice(-11,-1).map((c,i,all)=>Math.max(c.high-c.low,i?Math.abs(c.high-all[i-1].close):0,i?Math.abs(c.low-all[i-1].close):0));
    const atr=ranges.reduce((a,b)=>a+b,0)/ranges.length;
    if(!(atr>0))return unknown;
    const near=Math.min(.75*atr,point.price*.006), edge=Math.max(atr*.06,point.price*.00008);
    const pulse=bars.slice(-4).reduce((sum,b)=>sum+b.close,0)/4-
      bars.slice(-8,-4).reduce((sum,b)=>sum+b.close,0)/4;
    const side=Math.abs(pulse)>edge?(pulse>0?"Long":"Short"):null;
    const fallback=side?{side,reason:"Dirección de los cierres recientes; referencia visual"}:unknown;
    if(Math.abs(point.price-last.close)>near*1.5)return fallback;
    const candidates=[];
    for(let i=2;i<=n-5;i++){
      const p=bars[i],level=p.low;
      if(Math.abs(point.price-level)>near||![i-2,i-1,i+1,i+2].every(j=>bars[j].low>level))continue;
      const swept=prev.close>=level-edge&&last.low<level-edge&&last.close>level+edge;
      const recovered=n-3>i+2&&bars[n-3].close>=level-edge&&prev.close<level-edge&&last.close>level+edge;
      if(swept||recovered)candidates.push({side:"Long",level,reason:"Recuperó soporte al cierre"});
      if(prev.close>=level-edge||last.close>=level-edge||last.high<level-edge||last.high>level+near)continue;
      for(let j=Math.max(i+3,n-8);j<=n-2;j++){
        if(bars[j-1].close<level-edge||bars[j].close>=level-edge||
            bars.slice(j,n-1).some(b=>b.close>=level-edge))continue;
        candidates.push({side:"Short",level,reason:"Rompió soporte y rechazó al volver"});break;
      }
    }
    if(new Set(candidates.map(c=>c.side)).size!==1)return fallback;
    return candidates.sort((a,b)=>Math.abs(a.level-point.price)-Math.abs(b.level-point.price))[0];
  }
  function projectPullback(candles,point,side,tf,now){
    if(!point||!(point.price>0)||!Number.isFinite(point.time)||!["Long","Short"].includes(side))return null;
    const bars=candles.filter(c=>c.time<=point.time&&closedBy(c.time,tf,now)&&
      [c.low,c.high,c.close].every(Number.isFinite)).slice(-64);
    if(bars.length<7)return null;
    if(frameSeconds[tf]&&bars.some((c,i)=>i&&c.time-bars[i-1].time!==frameSeconds[tf]))return null;
    const dir=side==="Long"?-1:1,field=dir===-1?"low":"high",n=bars.length;
    const recent=bars.slice(-14);
    const range=recent.reduce((sum,b)=>sum+b.high-b.low,0)/recent.length;
    if(!(range>0))return null;
    const last=bars.at(-1), levels=[];
    const margin=Math.max(range*.12,point.price*.0001);
    for(let i=2;i<n-2;i++){
      const level=bars[i][field];
      const gap=(level-point.price)*dir;
      if(gap<=margin||!([i-2,i-1,i+1,i+2].every(j=>(level-bars[j][field])*dir>0)))continue;
      // An already-cleared level is not the next reference along the adverse side.
      if((last.close-level)*dir>margin)continue;
      levels.push({level,gap});
    }
    levels.sort((a,b)=>a.gap-b.gap);
    const best=levels[0];if(!best)return null;
    const half=Math.min(margin,best.gap/3);
    return {level:best.level,lo:best.level-half,hi:best.level+half,
      percent:best.gap/point.price*100,arrow:dir===-1?"↓":"↑"};
  }
  function percentChange(start,end){
    return [start,end].every(p=>Number.isFinite(p)&&p>0)?(end-start)*100/start:null;
  }
  if(typeof module==='object'&&module.exports){module.exports={aim,riskReward,percentChange,sampleRisk,translateRisk,adjustRiskLevel,entryBias,projectPullback};return;}
  if (window.__CL_DRAWING_TOOLS_V6__) return;
  window.__CL_DRAWING_TOOLS_V6__ = true;

  const $ = id => document.getElementById(id);
  const STORE = "cryptolexuz-drawings-v1";
  const $chart = () => window.CryptolexuzChart?.chart || window.CryptolexuzChart?.chartApi || null;
  const $candle = () => window.CryptolexuzChart?.candle || window.CryptolexuzChart?.candleSeries || null;
  const $rows = () => {
    try { return window.CryptolexuzChart?.getRows?.() || window.CryptolexuzChart?.getCandles?.() || []; }
    catch { return []; }
  };
  const $selection = () => {
    try { return window.CryptolexuzChart?.getSelection?.() || {}; }
    catch { return {}; }
  };

  let chart = null, candle = null, rows = [], canvas = null, ctx = null;
  let active = false, drawingMode = false, tool = "select", selectedId = null, draft = null, pointer = null, editDrag = null, placementId = null;
  let observer = null, frame = 0, lastSelection = "";
  let drawings = readDrawings();
  let toolbar, pencil, priceInput, priceStatus, deleteButton, aimButton, aimBadge, aimPrice, aimPercent, pendingAim=null, directAim=null, directTouch=null, directTimer=0, holdTimer=0, managedCrosshair=null, riskControls, riskText, riskId=null, riskBoxDrag=null;
  const riskGrips={},pullbackCache=new WeakMap();
  let directScrollGuard=null;
  let touchCursor=window.matchMedia?.("(pointer: coarse)")?.matches===true,lastTouchInput=-Infinity;

  function readDrawings() {
    try {
      const value = JSON.parse(CLPanelPrefs.getItem(STORE) || "[]");
      return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && typeof item.scope === "string") : [];
    } catch { return []; }
  }
  function saveDrawings() {
    try { CLPanelPrefs.setItem(STORE, JSON.stringify(drawings.slice(-500))); }
    catch (error) { console.warn("Dibujos: no se pudieron guardar", error); }
  }
  function scopeKey() {
    const s = $selection();
    return [s.exchange || "bingx", s.market || "perpetual", s.symbol || "BTC-USDT", s.tf || s.interval || "15m"].join("|");
  }
  function visibleDrawings() { return drawings.filter(item => item.scope === scopeKey()); }
  function makeId() { return "draw-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8); }

  function styles() {
    if ($("clDrawingToolsCSS")) return;
    const style = document.createElement("style");
    style.id = "clDrawingToolsCSS";
    style.textContent = [
      ".cl-draw-open{border-color:#e4b9ff!important;background:#48216c!important;color:#fff!important}",
      ".cl-draw-toolbar{display:none;align-items:center;gap:7px;flex-wrap:wrap;padding:9px;margin:7px 0 10px;border:1px solid #4c3b63;border-radius:12px;background:rgba(15,18,29,.96);box-shadow:0 5px 20px #0008;position:relative;z-index:30}",
      ".cl-draw-toolbar.is-open{display:flex;padding-inline-end:56px}",
      ".cl-draw-toolbar button.cl-draw-close{position:absolute;inset-block-start:7px;inset-inline-end:7px;width:44px;min-height:44px;padding:0;font-size:23px;line-height:1}",
      ".cl-draw-toolbar.is-open .cl-draw-price{min-width:0}",
      ".cl-draw-toolbar button{min-height:38px;padding:7px 10px;border:1px solid #394157;border-radius:9px;background:#1b2231;color:#edf0f8;font:600 12px system-ui;white-space:nowrap}",
      ".cl-draw-toolbar button.active{border-color:#d9b0ff;background:#572781;color:#fff}",
      ".cl-draw-toolbar button:disabled{opacity:.4}",
      ".cl-draw-price{display:flex;align-items:center;gap:6px;flex:1 1 260px;min-width:230px}",
      ".cl-draw-price input{width:100%;min-width:100px;height:38px;padding:0 9px;border:1px solid #525c73;border-radius:8px;background:#080b12;color:#fff;font-size:13px}",
      ".cl-risk-controls[hidden],.cl-risk-grip[hidden]{display:none!important}",
      ".cl-risk-grip{position:absolute;z-index:18;touch-action:none;cursor:ns-resize;background:transparent}",
      ".cl-risk-grip[data-risk-grip=move]{z-index:19;cursor:move}",
      ".cl-risk-controls{width:100%;display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:5px 0;color:#edf0f8}",
      ".cl-risk-controls output{font:600 12px system-ui;margin-right:4px}",
      ".cl-draw-status{flex:1 1 100%;margin:0;color:#c6cce0;font:12px/1.4 system-ui}",
      "#clDrawingCanvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;z-index:18;pointer-events:none;touch-action:none}",
      "#priceChartArea.cl-drawing-active #clDrawingCanvas{pointer-events:auto;cursor:default}",
      "#clDrawAimPlus[hidden],#clDrawAimBadge[hidden],#clDrawAimPercent[hidden]{display:none!important}",
      "#clDrawAimBadge{position:absolute;right:3px;z-index:20;transform:translateY(-50%);display:flex;gap:2px;align-items:stretch;pointer-events:none}",
      "#clDrawAimPlus,#clDrawAimQuote{box-sizing:border-box;background:#f6f7fa;color:#13151c;border:1px solid #d5d8e1;border-radius:4px}",
      "#clDrawAimPlus{width:30px;min-height:34px;display:grid;place-items:center;pointer-events:auto;touch-action:manipulation;padding:0}",
      "#clDrawAimPlus .cl-draw-aim-icon{width:18px;height:18px;display:grid;place-items:center;border:1px solid currentColor;border-radius:50%;font:700 14px/1 system-ui}",
      "#clDrawAimQuote{display:grid;align-content:center;justify-items:end;min-height:34px;min-width:65px;padding:2px 5px;font:500 11px/1.15 system-ui;font-variant-numeric:tabular-nums;white-space:nowrap}",
      "#clDrawAimQuote small{font-size:10px;color:#303540}",
      "@media(max-width:430px){.cl-draw-toolbar{gap:5px;padding:7px}.cl-draw-toolbar button{min-height:36px;padding:6px 8px;font-size:11px}.cl-draw-price{flex-basis:100%}}"
    ].join("\n");
    document.head.append(style);
  }

  function button(label, title, action, cls = "") {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.title = title;
    if (cls) b.className = cls;
    b.addEventListener("click", action);
    return b;
  }
  function chooseTool(name, buttonEl) {
    if (draft && name !== "select" && name !== draft.tool) draft = null;
    releasePlacement();hideAim();cancelDirectTouch();
    tool = name;
    pointer = null;
    drawingMode = name !== "select";
    $("priceChartArea")?.classList.toggle("cl-drawing-active", drawingMode);
    toolbar.querySelectorAll("[data-draw-tool]").forEach(el => el.classList.toggle("active", el === buttonEl));
    if (priceStatus) priceStatus.textContent = name === "rect" ? "Apunta a una vela y suelta para crear el rectángulo." : name === "select" ? (draft ? "Desliza la gráfica; el punto inicial queda guardado. Luego vuelve a tocar la herramienta y marca el final." : "Desliza la gráfica para moverla y usa dos dedos para el zoom.") : name === "erase" ? "Toca la línea o el rectángulo que quieras borrar." : name === "risk" ? "Arrastra la mira y suelta en la entrada." : name === "measure" ? "Arrastra la mira y suelta en el inicio del movimiento." : name === "edit" ? "Arrastra dentro de un dibujo para moverlo; arrastra una esquina para cambiar su tamaño." : name === "horizontal" ? "Toca una vez la gráfica para poner la línea horizontal. Después podrás mover la gráfica." : draft&&draft.tool===name ? "Inicio guardado. Toca ahora el punto final." : "Toca el punto inicial. Luego podrás mover la gráfica y volver a tocar esta herramienta para marcar el punto final.";
    redraw();
  }
  function buildUI() {
    if (pencil || !$("chartSection")) return;
    styles();
    const actions = (!window.CLComparisonPanel && $("clChartCornerTools")) || $("clChartActionsLeft");
    const settingsButton = $("clChartSettings");
    if (!actions || !settingsButton) return;

    pencil = button("✎", "Abrir herramientas de dibujo", toggleMenu, "cl-chart-gear cl-draw-pencil");
    pencil.setAttribute("aria-expanded", "false");
    pencil.setAttribute("aria-label", "Herramientas de dibujo");
    actions.append(pencil);

    toolbar = document.createElement("div");
    toolbar.className = "cl-draw-toolbar";
    toolbar.setAttribute("aria-label", "Herramientas de dibujo");
    const closeMenu = button("×", "Cerrar herramientas de dibujo", () => {
      if (!active) return;
      toggleMenu();
      pencil.focus({preventScroll:true});
    }, "cl-draw-close");
    closeMenu.setAttribute("aria-label", "Cerrar herramientas de dibujo");
    toolbar.append(closeMenu);
    const choices = [
      ["select", "↖", "Mover"],
      ["trend", "／", "Tendencia"],
      ["ray", "↗", "Rayo"],
      ["horizontal", "━", "Horizontal"],
      ["risk", "▤", "Riesgo/beneficio"],
      ["measure", "↕", "Medir %"],
      ["vertical", "┃", "Vertical"],
      ["rect", "▱", "Rectángulo"],
      ["edit", "✥", "Ajustar"],
      ["erase", "⌫", "Borrar al tocar"]
    ];
    for (const [name, icon, label] of choices) {
      const b = button(icon + " " + label, label, () => chooseTool(name, b));
      b.dataset.drawTool = name;
      if (name === "select") b.classList.add("active");
      toolbar.append(b);
    }

    const priceWrap = document.createElement("div");
    priceWrap.className = "cl-draw-price";
    priceInput = document.createElement("input");
    priceInput.type = "text"; priceInput.inputMode = "decimal";
    priceInput.placeholder = "Escribe el precio exacto";
    priceInput.setAttribute("aria-label", "Precio exacto para la línea horizontal");
    const addPrice = button("＋ Línea por precio", "Crear línea horizontal en el precio escrito", createPriceLine);
    priceWrap.append(priceInput, addPrice);
    toolbar.append(priceWrap);

    deleteButton = button("▤ Borrar", "Borrar el dibujo seleccionado", deleteSelected);
    deleteButton.disabled = true;
    toolbar.append(deleteButton);
    riskControls=document.createElement("div");riskControls.className="cl-risk-controls";riskControls.hidden=true;
    riskText=document.createElement("output");riskText.setAttribute("aria-live","polite");
    riskControls.append(riskText,
      button("Objetivo","Ajustar precio objetivo",()=>beginRiskEdit("riskTarget")),
      button("Stop","Ajustar precio del stop",()=>beginRiskEdit("riskStop")),
      button("× Quitar recuadro","Quitar este recuadro",removeRisk));
    toolbar.append(riskControls);

    priceStatus = document.createElement("p");
    priceStatus.className = "cl-draw-status";
    priceStatus.setAttribute("aria-live", "polite");
    priceStatus.textContent = "Elige una herramienta o escribe un precio exacto.";
    toolbar.append(priceStatus);

    const graphContent = $("clGraphContent");
    const chartTabs = $("chartSection").querySelector(".cl-chart-tabs");
    if (graphContent && chartTabs) ($("clChartActionBar") || chartTabs).after(toolbar);
    else $("chartSection").prepend(toolbar);

    canvas = document.createElement("canvas");
    canvas.id = "clDrawingCanvas";
    canvas.setAttribute("aria-label", "Lienzo para líneas y rectángulos del gráfico");
    const area = $("priceChartArea");
    if (area) {
      area.style.position = "relative";
      aimButton=button("+","Confirmar punto",()=>{
        if(directAim&&!drawingMode){
          const point=directAim.point;
          clearDirectAim();
          if(!active)toggleMenu();
          createRisk(point);return;
        }
        if(!pendingAim||!["risk","riskTarget","riskStop","measure"].includes(tool)||!drawingMode)return;
        const p=pendingAim;
        hideAim();pointer=null;place(p);redraw();
      });
      aimButton.id="clDrawAimPlus";aimButton.hidden=true;
      aimButton.textContent="";
      const aimIcon=document.createElement("span");aimIcon.className="cl-draw-aim-icon";aimIcon.textContent="+";aimIcon.setAttribute("aria-hidden","true");aimButton.append(aimIcon);
      aimBadge=document.createElement("div");aimBadge.id="clDrawAimBadge";aimBadge.hidden=true;
      const quote=document.createElement("span");quote.id="clDrawAimQuote";
      aimPrice=document.createElement("span");aimPrice.id="clDrawAimPrice";
      aimPercent=document.createElement("small");aimPercent.id="clDrawAimPercent";quote.append(aimPrice,aimPercent);
      aimBadge.append(aimButton,quote);
      area.append(canvas,aimBadge);
      for(const kind of ["target","stop","move"]){
        const grip=document.createElement("span");grip.id="clRiskGrip-"+kind;grip.className="cl-risk-grip";
        grip.dataset.riskGrip=kind;grip.hidden=true;grip.setAttribute("aria-hidden","true");
        area.append(grip);riskGrips[kind]=grip;bindRiskGrip(grip,kind);
      }
      ctx = canvas.getContext("2d");
    }
    canvas?.addEventListener("pointerdown", onPointerDown);
    canvas?.addEventListener("pointermove", onPointerMove);
    canvas?.addEventListener("pointerup", onPointerUp);
    canvas?.addEventListener("pointercancel", onPointerCancel);
    canvas?.addEventListener("lostpointercapture", onPointerCancel);
    window.addEventListener("blur",()=>{if(placementId!==null)cancelPlacement();endRiskGrip(false);});
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&drawingMode&&(placementId!==null||pendingAim||["risk","riskTarget","riskStop","measure"].includes(tool)))cancelPlacement();});
    if (window.ResizeObserver && area) {
      observer = new ResizeObserver(redraw);
      observer.observe(area);
    }
    window.addEventListener("resize", redraw);
    bindDirectAim($("chart"));
    updateDeleteButton();
    attach(window.CryptolexuzChart);
  }

  function toggleMenu() {
    active = !active;
    toolbar.classList.toggle("is-open", active);
    if (!active) drawingMode = false;
    $("priceChartArea")?.classList.toggle("cl-drawing-active", drawingMode);
    pencil.classList.toggle("cl-draw-open", active);
    pencil.setAttribute("aria-expanded", String(active));
    if (!active) { releasePlacement(); hideAim(); clearDirectAim(); draft = null; pointer = null; }
    redraw();
  }

  function updateDeleteButton() {
    if (deleteButton) deleteButton.disabled = !visibleDrawings().length;
    syncRiskControls();
  }
  function currentRisk(){
    const list=visibleDrawings();
    return list.find(x=>x.id===riskId&&x.type==="risk")||list.findLast(x=>x.type==="risk")||null;
  }
  function syncRiskControls(){
    if(!riskControls)return;
    const item=currentRisk();
    const calc=item&&riskReward(item.a.price,item.b.price,item.stop.price);
    riskControls.hidden=!calc;
    if(!calc)return;
    const pullback=riskPullback(item,calc.side);
    riskText.textContent="Objetivo "+calc.reward.toFixed(2)+"% · Stop "+calc.risk.toFixed(2)+"% · B/R "+(calc.reward/calc.risk).toFixed(2)+":1"+
      (pullback?" · Zona de retroceso "+pullback.arrow+" "+pullback.percent.toFixed(2)+"%":"");
    riskText.title=item.bias?.reason||"Orientación manual";

  }
  function createRisk(point){
    const selected=$selection(),tf=selected.tf||selected.interval||"15m";
    const bias=entryBias($rows(),point,tf,Math.floor(Date.now()/1000));
    const item={id:makeId(),scope:scopeKey(),type:"risk",...sampleRisk(point,bias.side||"Long"),bias};
    drawings.push(item);selectedId=riskId=item.id;
    finishPlace("Niveles de ejemplo ajustables; no es una señal de entrada.");
  }
  function removeRisk(){
    const item=currentRisk();if(!item)return;
    drawings=drawings.filter(x=>x.id!==item.id);
    if(selectedId===item.id)selectedId=null;
    riskId=null;chooseTool("select",toolbar.querySelector('[data-draw-tool="select"]'));
    finishPlace("Recuadro quitado. No se modificó ninguna operación.");
  }
  function beginRiskEdit(name){
    const item=currentRisk();if(!item)return;
    chooseTool(name,null);riskId=selectedId=item.id;
    priceStatus.textContent="Mueve la mira y confirma el nuevo "+(name==="riskTarget"?"objetivo.":"stop.");
  }
  function deleteSelected() {
    const visible = visibleDrawings();
    if (!visible.length) return;
    const target = visible.find(item => item.id === selectedId) || visible.at(-1);
    drawings = drawings.filter(item => item.id !== target.id);
    selectedId = null; saveDrawings(); updateDeleteButton();
    priceStatus.textContent = "Dibujo eliminado.";
    redraw();
  }
  function parsePrice(raw) {
    let text = String(raw || "").trim().replace(/\s/g, "");
    if (!text) return NaN;
    if (text.includes(".") && text.includes(",")) text = text.replace(/,/g, "");
    else if (text.includes(",")) {
      const pieces = text.split(",");
      if (pieces.length === 2 && pieces[1].length !== 3) text = pieces[0] + "." + pieces[1];
      else text = text.replace(/,/g, "");
    }
    return Number(text);
  }
  function createPriceLine() {
    const price = parsePrice(priceInput.value);
    if (!Number.isFinite(price) || price <= 0) {
      priceStatus.textContent = "Escribe un precio válido mayor que cero.";
      priceInput.focus(); return;
    }
    const item = {id:makeId(),scope:scopeKey(),type:"horizontal",price};
    drawings.push(item); selectedId = item.id; saveDrawings(); updateDeleteButton();
    tool = "select";
    drawingMode = false;
    $("priceChartArea")?.classList.remove("cl-drawing-active");
    toolbar.querySelectorAll("[data-draw-tool]").forEach(el => el.classList.toggle("active", el.dataset.drawTool === "select"));
    priceStatus.textContent = "Línea horizontal creada en " + formatPrice(price) + ".";
    redraw();
  }
  function formatPrice(price) {
    const n = Number(price);
    const decimals = n >= 100 ? 2 : n >= 1 ? 4 : 6;
    return n.toLocaleString("en-US", {maximumFractionDigits:decimals});
  }

  function attach(api) {
    const nextChart = api?.chart || api?.chartApi;
    const nextCandle = api?.candle || api?.candleSeries;
    if (!nextChart || !nextCandle) return;
    const changed = chart !== nextChart;
    if (chart && changed) {
      cancelDirectTouch();
      restoreChartCursor(true);
      try { chart.timeScale().unsubscribeVisibleLogicalRangeChange(onChartRange); } catch {}
    }
    chart = nextChart; candle = nextCandle;
    if(touchCursor)hideChartCursor();
    rows = api.getRows?.() || api.getCandles?.() || [];
    if (changed) try { chart.timeScale().subscribeVisibleLogicalRangeChange(onChartRange); } catch {}
    lastSelection = scopeKey();
    resizeCanvas(); redraw();
  }
  function onChartRange(){if(directAim&&!directTouch)clearDirectAim();redraw();}
  function onChartReady(event) { attach(event?.detail || window.CryptolexuzChart); }
  function onCandles(event) {
    const d = event?.detail || {};
    rows = Array.isArray(d.rows) ? d.rows : Array.isArray(d.candles) ? d.candles : $rows();
    const next = scopeKey();
    if (next !== lastSelection) { if(draft||pendingAim||placementId!==null)cancelPlacement(); selectedId = null; lastSelection = next; updateDeleteButton(); }
    if (d.chart && d.candle) attach({chart:d.chart,candle:d.candle,getRows:()=>rows});
    redraw();
  }
  window.addEventListener("cryptolexuz:chart-ready", onChartReady);
  window.addEventListener("cryptolexuz:candles-updated", onCandles);

  function resizeCanvas() {
    if (!canvas || !canvas.parentElement) return;
    const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
    if (!w || !h) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
    canvas.style.width = w + "px"; canvas.style.height = h + "px";
    ctx = canvas.getContext("2d");
    ctx?.setTransform(ratio,0,0,ratio,0,0);
  }
  function paneWidth() {
    const width = canvas?.clientWidth || 0;
    try { return Math.max(0, width - (chart.priceScale("right").width() || 65)); }
    catch { return Math.max(0, width - 65); }
  }
  function xForTime(time) {
    try { return chart?.timeScale().timeToCoordinate(time); } catch { return null; }
  }
  function yForPrice(price) {
    try { return candle?.priceToCoordinate(price); } catch { return null; }
  }
  function pointAt(x,y) {
    if (!chart || !candle || !rows.length) return null;
    let logical;
    try { logical = chart.timeScale().coordinateToLogical(x); } catch { return null; }
    if (!Number.isFinite(logical)) return null;
    const index = Math.max(0,Math.min(rows.length-1,Math.round(logical)));
    let price;
    try { price = candle.coordinateToPrice(y); } catch { return null; }
    if (!Number.isFinite(price) || price <= 0) return null;
    return {time:Number(rows[index].time),price};
  }
  function coords(item) {
    if (item.type === "horizontal") return {y:yForPrice(item.price)};
    if (item.type === "vertical") return {x:xForTime(item.time)};
    const a = pointCoords(item.a), b = pointCoords(item.b);
    if (item.type==="rect" && item.a?.time===item.b?.time && a && b && Number.isFinite(a.x)) {
      const index=rows.findIndex(row=>Number(row.time)===item.a.time);
      const neighbor=index<0 ? null : rows[index+1] || rows[index-1];
      const neighborX=neighbor ? xForTime(Number(neighbor.time)) : null;
      const half=Number.isFinite(neighborX) ? Math.max(1,Math.abs(neighborX-a.x)*.44) : 3;
      return {a:{...a,x:a.x-half},b:{...b,x:b.x+half}};
    }
    return a && b ? {a,b} : null;
  }
  function pointCoords(point) { return point ? {x:xForTime(point.time),y:yForPrice(point.price)} : null; }
  function rectCorners(c){
    const left=Math.min(c.a.x,c.b.x),right=Math.max(c.a.x,c.b.x),top=Math.min(c.a.y,c.b.y),bottom=Math.max(c.a.y,c.b.y);
    return {tl:{x:left,y:top},tr:{x:right,y:top},bl:{x:left,y:bottom},br:{x:right,y:bottom}};
  }

  function rectHandlePoints(c,width,height) {
    const inset=5,offset=8;
    return Object.entries(rectCorners(c)).flatMap(([name,p])=>{
      if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.x>width||p.y<0||p.y>height)return [];
      return [{name,point:{
        x:clamp(p.x+(name.endsWith("l")?-offset:offset),inset,Math.max(inset,width-inset)),
        y:clamp(p.y+(name.startsWith("t")?-offset:offset),inset,Math.max(inset,height-inset))
      }}];
    });
  }
  function rectHandleAt(c,p){
    return rectHandlePoints(c,paneWidth(),canvas.clientHeight)
      .map(h=>({...h,distance:Math.hypot(p.x-h.point.x,p.y-h.point.y)}))
      .filter(h=>h.distance<14)
      .sort((a,b)=>a.distance-b.distance)[0];
  }

  function strokeLine(a,b,selected=false,dashed=false) {
    if (!a || !b || ![a.x,a.y,b.x,b.y].every(Number.isFinite)) return;
    ctx.save(); ctx.strokeStyle = selected ? "#bb52ff" : "#f5f5f5";
    ctx.lineWidth = selected ? 2.2 : 1.5; ctx.setLineDash(dashed ? [5,5] : []);
    ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); ctx.restore();
  }
  function riskGeometry(entry,target,stop) {
    const a=pointCoords(entry), b=pointCoords(target), c=pointCoords(stop);
    if(!a||![a.x,a.y].every(Number.isFinite)) return null;
    const width=paneWidth();
    const end=b&&Number.isFinite(b.x)?b.x:a.x;
    const stopX=c&&Number.isFinite(c.x)?c.x:a.x;
    const lo=Math.min(a.x,end,stopX),hi=Math.max(a.x,end,stopX);
    const grow=Math.max(0,152-(hi-lo));
    const left=hi+grow<=width?lo:lo-grow;
    return {a,b,c,left,right:left+(hi-lo)+grow};
  }
  function riskPullback(item,side){
    const s=$selection(),tf=s.tf||s.interval||"15m",data=$rows(),tail=data.at(-1),now=Math.floor(Date.now()/1000);
    const key=[scopeKey(),item.a.time,item.a.price,side,data.length,data[0]?.time,tail?.time,tail&&closedBy(tail.time,tf,now)].join("|");
    const cached=pullbackCache.get(item);if(cached?.key===key&&cached.rows===data)return cached.result;
    const result=projectPullback(data,item.a,side,tf,now);
    pullbackCache.set(item,{key,rows:data,result});
    return result;
  }
  function renderRisk(entry,target,stop,preview=false,pullback=null) {
    const g=riskGeometry(entry,target,stop);
    if(!g)return;
    const {a,b,c,left,right}=g, width=paneWidth(), height=canvas.clientHeight;
    const levels=riskReward(entry?.price,target?.price,stop?.price);
    const x1=Math.max(0,left),x2=Math.min(width,right);
    if(x1>=x2)return;
    ctx.save();ctx.font="600 11px system-ui";ctx.textBaseline="middle";
    const pct=n=>(n>0&&n<.01?"<0.01":n.toFixed(2))+" %";
    function band(v,color,fill,label){
      if(!Number.isFinite(v))return;
      const top=Math.min(a.y,v), bottom=Math.max(a.y,v);
      ctx.fillStyle=fill;ctx.fillRect(x1,top,x2-x1,bottom-top);
      ctx.strokeStyle=color;ctx.lineWidth=1;ctx.strokeRect(x1,top,x2-x1,bottom-top);
      ctx.fillStyle=color;
      const labelY=bottom-top>=30?(top+bottom)/2:v+(v<a.y?-8:8);
      ctx.fillText(label,x1+5,clamp(labelY,7,height-7),Math.max(0,x2-x1-10));
    }
    if(b&&target.price!==entry.price) {
      const n=levels?.reward??Math.abs((target.price-entry.price)/entry.price)*100;
      band(b.y,"#41e4a5","rgba(30,191,125,.20)",(target.price>entry.price?"Objetivo ↑ ":"Objetivo ↓ ")+pct(n));
    }
    if(c&&levels&&Number.isFinite(c.y)){
      const top=Math.min(a.y,c.y),bottom=Math.max(a.y,c.y);
      ctx.fillStyle="rgba(237,70,98,.14)";ctx.fillRect(x1,top,x2-x1,bottom-top);
      ctx.save();ctx.strokeStyle="rgba(255,126,146,.58)";ctx.lineWidth=1;ctx.setLineDash([4,4]);
      ctx.beginPath();ctx.moveTo(x1,c.y);ctx.lineTo(x2,c.y);ctx.stroke();ctx.restore();
      ctx.fillStyle="#ff95a3";
      const textY=bottom-top>=28?(top+bottom)/2:c.y+(c.y<a.y?-8:8);
      ctx.fillText((stop.price>entry.price?"Stop ↑ ":"Stop ↓ ")+pct(levels.risk),x1+5,clamp(textY,7,height-7),Math.max(0,x2-x1-10));
    }
    if(pullback){
      const aY=yForPrice(pullback.lo),bY=yForPrice(pullback.hi),y=yForPrice(pullback.level);
      if([aY,bY,y].every(Number.isFinite)&&y>=0&&y<=height){
        const top=Math.min(aY,bY),h=Math.max(3,Math.abs(aY-bY));
        ctx.fillStyle="rgba(255,188,100,.20)";ctx.fillRect(x1,top,x2-x1,h);
        ctx.fillStyle="#ffc778";
        ctx.fillText("Retroceso "+pullback.arrow+" "+pct(pullback.percent),x1+5,clamp(y+(pullback.arrow==="↓"?12:-12),7,height-7),Math.max(0,x2-x1-10));
      }
    }
    if(preview&&!levels){
      if(!b)band(a.y-27,"#41e4a5","rgba(30,191,125,.13)","Marca el objetivo");
      band(a.y+(b&&b.y>a.y?-27:27),"#ff7386","rgba(237,70,98,.13)","Marca el stop");
    }
    ctx.strokeStyle="#c2c7d8";ctx.beginPath();ctx.moveTo(x1,a.y);ctx.lineTo(x2,a.y);ctx.stroke();
    ctx.fillStyle="#e5e8f4";if(!preview||!target)ctx.fillText("Entrada",x1+5,clamp(a.y-8,7,height-7),Math.max(0,x2-x1-10));
    ctx.restore();
  }
  function renderMeasure(start,end,preview=false){
    const change=percentChange(start?.price,end?.price), g=riskGeometry(start,end,null);
    if(!g||!g.b||!Number.isFinite(g.b.y)||change===null)return;
    const x1=Math.max(0,g.left),x2=Math.min(paneWidth(),g.right);
    if(x1>=x2)return;
    const y1=Math.min(g.a.y,g.b.y), y2=Math.max(g.a.y,g.b.y), height=canvas.clientHeight;
    const color=change>0?"#41e4a5":change<0?"#ff7386":"#d9ddeb";
    const fill=change>0?"rgba(30,191,125,.20)":change<0?"rgba(237,70,98,.20)":"rgba(190,198,220,.16)";
    ctx.save();ctx.fillStyle=fill;ctx.fillRect(x1,y1,x2-x1,Math.max(1,y2-y1));
    ctx.strokeStyle=color;ctx.lineWidth=1;if(preview)ctx.setLineDash([4,3]);
    ctx.strokeRect(x1,y1,x2-x1,Math.max(1,y2-y1));
    ctx.fillStyle=color;ctx.font="600 11px system-ui";ctx.textBaseline="middle";
    const sign=change>0?"+":change<0?"−":"";
    const number=Math.abs(change)>0&&Math.abs(change)<.01?"<0.01":Math.abs(change).toFixed(2);
    ctx.fillText(sign+number+" %",x1+5,clamp(y2-y1>=22?(y1+y2)/2:y1-8,7,height-7),Math.max(0,x2-x1-10));
    ctx.restore();
  }
  function drawItem(item) {
    const selected = item.id === selectedId, width = paneWidth(), height = canvas.clientHeight;
    if(item.type==="risk"){
      const pt=drawingMode&&pointer&&riskId===item.id&&["riskTarget","riskStop"].includes(tool)?pointAt(pointer.x,pointer.y):null;
      const preview=pt&&adjustRiskLevel(item,tool==="riskTarget"?"target":"stop",pt.price);
      if(preview)renderRisk(item.a,preview.b,preview.stop);
      else {
        const side=riskReward(item.a.price,item.b.price,item.stop.price)?.side;
        renderRisk(item.a,item.b,item.stop,false,side&&riskPullback(item,side));
      }
      if(selected&&tool==="edit"){
        const g=riskGeometry(item.a,item.b,item.stop);
        if(g){
          const x=clamp(g.right-10,0,width),p=[g.b?.y,g.a?.y,g.c?.y];
          // In a compact box keep its interior clear for moving the entire drawing.
          // Per-level editing stays available from the existing Objetivo and Stop controls.
          if(p.every(Number.isFinite)){
            ctx.save();ctx.fillStyle="#f2efff";ctx.strokeStyle="#51428a";ctx.lineWidth=1.1;
            ctx.beginPath();ctx.arc(x,g.a.y,4,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
          }
        }
      }
      return;
    }
    if(item.type==="measure"){renderMeasure(item.a,item.b);return;}
    const c = coords(item); if (!c) return;
    if (item.type === "horizontal" && Number.isFinite(c.y)) {
      strokeLine({x:0,y:c.y},{x:width,y:c.y},selected,true);
      const label = formatPrice(item.price), boxW = Math.min(86,ctx.measureText(label).width + 10);
      ctx.fillStyle = selected ? "#6b2a94" : "#e8eaf0"; ctx.fillRect(width-boxW,Math.max(0,c.y-9),boxW,18);
      ctx.fillStyle = selected ? "#fff" : "#11131a"; ctx.font = "10px system-ui"; ctx.fillText(label,width-boxW+5,Math.max(12,c.y+4),boxW-8);
      return;
    }
    if (item.type === "vertical" && Number.isFinite(c.x)) {
      strokeLine({x:c.x,y:0},{x:c.x,y:height},selected,true); return;
    }
    if (!c.a || !c.b || ![c.a.x,c.a.y,c.b.x,c.b.y].every(Number.isFinite)) return;
    if (item.type === "rect") {
      const left=Math.min(c.a.x,c.b.x), top=Math.min(c.a.y,c.b.y), w=Math.abs(c.b.x-c.a.x), h=Math.abs(c.b.y-c.a.y);
      ctx.save(); ctx.fillStyle="rgba(105,108,112,.38)"; ctx.fillRect(left,top,w,h);
      if(selected&&tool==="edit"){
        for(const {point} of rectHandlePoints(c,paneWidth(),canvas.clientHeight)){
          ctx.beginPath();ctx.arc(point.x,point.y,3.5,0,Math.PI*2);
          ctx.strokeStyle="#41434a";ctx.lineWidth=2.5;ctx.stroke();
          ctx.strokeStyle="#e4e6ed";ctx.lineWidth=1.2;ctx.stroke();
        }
      }
      ctx.restore(); return;
    }
    if (item.type === "ray") {
      const dx=c.b.x-c.a.x, dy=c.b.y-c.a.y;
      const endX=width;
      const endY=Math.abs(dx)<.001?c.b.y:c.a.y+(endX-c.a.x)*dy/dx;
      strokeLine(c.a,{x:endX,y:endY},selected,false); return;
    }
    strokeLine(c.a,c.b,selected,false);
  }
  function drawPreview() {
    if (!drawingMode || !pointer || !ctx) return;
    if(placementId!==null||pendingAim){
      const pt=pointAt(pointer.x,pointer.y),cursor=pointCoords(pt);
      if(cursor&&[cursor.x,cursor.y].every(Number.isFinite))drawReferenceAim(cursor,pt);
    }
    if(tool==="rect"){
      const rect=candleRectangleAt(pointer.x), c=rect&&coords(rect);
      if(c?.a&&c?.b&&[c.a.x,c.a.y,c.b.x,c.b.y].every(Number.isFinite)){
        ctx.save();ctx.fillStyle="rgba(105,108,112,.28)";
        ctx.fillRect(c.a.x,Math.min(c.a.y,c.b.y),c.b.x-c.a.x,Math.abs(c.a.y-c.b.y));
        ctx.restore();
      }
      return;
    }
    if(!draft)return;
    if(tool==="risk"){
      const end=pointAt(pointer.x,pointer.y);
      renderRisk(draft.point,draft.target||end,draft.target?end:null,true);return;
    }
    const end=pointAt(pointer.x,pointer.y); if (!end) return;
    if(tool==="measure"){renderMeasure(draft.point,end,true);return;}
    const start=pointCoords(draft.point); if (!start) return;
    if (tool === "horizontal") strokeLine({x:0,y:start.y},{x:paneWidth(),y:start.y},false,true);
    else if (tool === "vertical") strokeLine({x:start.x,y:0},{x:start.x,y:canvas.clientHeight},false,true);
    else {
      const a=start, b=pointCoords(end); if(!b)return;
      strokeLine(a,b,false,true);
    }
  }
  function redraw() {
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0; if(!canvas||!ctx||!chart||!candle)return;
      resizeCanvas(); ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
      ctx.save();ctx.beginPath();ctx.rect(0,0,paneWidth(),canvas.clientHeight);ctx.clip();
      for(const item of visibleDrawings())drawItem(item);
      if(directAim&&!drawingMode)drawDirectAim();
      else if(!pendingAim&&placementId===null&&aimBadge)aimBadge.hidden=true;
      if(draft?.tool==="risk"&&!pointer)renderRisk(draft.point,draft.target,null,true);
      drawPreview();ctx.restore();syncRiskGrips();updateDeleteButton();
    });
  }
  function syncRiskGrips(){
    const item=currentRisk(),g=item&&riskGeometry(item.a,item.b,item.stop);
    const w=paneWidth(),h=canvas.clientHeight,enabled=g?.b&&g?.c&&(!drawingMode||Boolean(riskBoxDrag));
    if(!enabled){for(const e of Object.values(riskGrips))e.hidden=true;return;}
    const left=clamp(g.left,0,w),right=clamp(g.right,0,w),y=g.a.y;
    if(![left,right,y,g.b.y,g.c.y].every(Number.isFinite)||right-left<12){
      for(const e of Object.values(riskGrips))e.hidden=true;return;
    }
    function placeGrip(kind,y1,y2){
      const e=riskGrips[kind];if(!e)return;
      const top=clamp(Math.min(y1,y2),0,h),bottom=clamp(Math.max(y1,y2),0,h);
      e.hidden=bottom-top<5;
      Object.assign(e.style,{left:left+"px",width:(right-left)+"px",top:top+"px",height:(bottom-top)+"px"});
    }
    // Keep different hit areas on each side even at a far zoom or when the bands are thin.
    const targetSign=Math.sign(g.b.y-y)||-1,stopSign=-targetSign;
    placeGrip("target",y+7*targetSign,y+Math.max(26,Math.abs(g.b.y-y))*targetSign);
    placeGrip("stop",y+7*stopSign,y+Math.max(26,Math.abs(g.c.y-y))*stopSign);
    placeGrip("move",y-7,y+7);
  }
  function endRiskGrip(save){
    if(!riskBoxDrag)return;
    const {id,pointerId,grip,original,changed}=riskBoxDrag;
    riskBoxDrag=null;
    try{if(grip.hasPointerCapture(pointerId))grip.releasePointerCapture(pointerId);}catch{}
    const item=drawings.find(d=>d.id===id);
    if(item&&changed){
      if(save){saveDrawings();priceStatus.textContent="Recuadro ajustado.";}
      else Object.assign(item,original);
    }
    redraw();
  }
  function bindRiskGrip(grip,kind){
    function move(event){
      const drag=riskBoxDrag;
      if(!drag||drag.pointerId!==event.pointerId)return;
      event.preventDefault();event.stopPropagation();
      const raw=pointerXY(event),point=pointAt(clamp(raw.x,0,paneWidth()),clamp(raw.y,0,canvas.clientHeight));
      if(!point)return;
      const {original,start}=drag,dp=point.price-start.price,dt=point.time-start.time;
      const item=drawings.find(d=>d.id===drag.id);
      if(!item||(!drag.changed&&Math.hypot(raw.x-drag.raw.x,raw.y-drag.raw.y)<3))return;
      const next=kind==="move"?translateRisk(original,dt,dp):
        adjustRiskLevel(original,kind,(kind==="stop"?original.stop:original.b).price+dp);
      if(next){drag.changed=true;Object.assign(item,next);if(kind!=="stop")item.bias={manual:true};redraw();}
    }
    grip.addEventListener("pointerdown",event=>{
      if(riskBoxDrag||event.isPrimary===false||event.button!==0)return;
      const item=currentRisk(),raw=pointerXY(event),start=pointAt(raw.x,raw.y);
      if(!item||!start)return;
      event.preventDefault();event.stopPropagation();clearDirectAim();
      riskId=selectedId=item.id;
      riskBoxDrag={id:item.id,grip,pointerId:event.pointerId,raw,start,changed:false,original:{a:{...item.a},b:{...item.b},stop:{...item.stop},bias:item.bias}};
      try{grip.setPointerCapture(event.pointerId);}catch{}
    });
    grip.addEventListener("pointermove",move);
    grip.addEventListener("pointerup",event=>{if(riskBoxDrag?.pointerId===event.pointerId){move(event);endRiskGrip(true);}});
    for(const name of ["pointercancel","lostpointercapture"])
      grip.addEventListener(name,event=>{if(riskBoxDrag?.pointerId===event.pointerId)endRiskGrip(false);});
  }
  function drawReferenceAim({x,y},point){
    if(x<0||x>paneWidth()||y<0||y>canvas.clientHeight){aimBadge.hidden=true;return;}
    const day=document.documentElement?.dataset?.clAppearance==="light";
    const color=day?"#444d60":"#f2f3f8";
    ctx.save();ctx.lineWidth=1;ctx.strokeStyle=day?"rgba(36,46,66,.72)":"rgba(242,243,248,.74)";
    ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(paneWidth(),y);
    ctx.moveTo(x,0);ctx.lineTo(x,canvas.clientHeight);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,3.2,0,Math.PI*2);ctx.fill();ctx.restore();
    updateAimQuote({x,y},point);
  }
  function updateAimQuote(q,point){
    if(!aimBadge||!point)return;
    aimBadge.style.top=clamp(q.y,17,canvas.clientHeight-17)+"px";
    aimPrice.textContent=formatPrice(point.price);
    // This is relative to the current last plotted price, not the candle return.
    const change=percentChange(Number($rows().at(-1)?.close),point.price);
    aimPercent.hidden=change===null;
    if(change!==null)aimPercent.textContent=(change>0?"+":change<0?"−":"")+Math.abs(change).toFixed(2)+"%";
    aimBadge.hidden=false;
  }
  function drawDirectAim(){
    const q=pointCoords(directAim?.point);
    if(q&&[q.x,q.y].every(Number.isFinite))drawReferenceAim(q,directAim.point);
  }
  function hideChartCursor(){
    if(managedCrosshair||!chart?.applyOptions)return;
    const value=chart.options?.()?.crosshair?.mode;
    if(!Number.isFinite(value))return;
    managedCrosshair={chart,mode:value};
    chart.clearCrosshairPosition?.();
    chart.applyOptions({crosshair:{mode:window.LightweightCharts?.CrosshairMode?.Hidden??2}});
  }
  function restoreChartCursor(force=false){
    if(!managedCrosshair||(!force&&(touchCursor||directAim||placementId!==null||pendingAim)))return;
    const saved=managedCrosshair;managedCrosshair=null;
    saved.chart.clearCrosshairPosition?.();
    saved.chart.applyOptions({crosshair:{mode:saved.mode}});
  }
  function clearDirectAim(){
    clearTimeout(directTimer);directTimer=0;
    if(!directAim)return;
    directAim=null;if(aimButton&&!pendingAim){aimButton.hidden=true;aimBadge.hidden=true;}
    try{chart?.clearCrosshairPosition?.();}catch{}
    restoreChartCursor();redraw();
  }
  function leaveDirectControls(){
    const q=pointCoords(directAim?.point);
    if(!q||![q.x,q.y].every(Number.isFinite)){clearDirectAim();return;}
    positionAimButton(q,"Marcar entrada y abrir Riesgo/beneficio");
    clearTimeout(directTimer);directTimer=setTimeout(clearDirectAim,4000);
  }
  function pauseDirectChartDrag(){
    if(directScrollGuard||!chart?.applyOptions)return;
    const options=chart.options?.()?.handleScroll;
    if(!options||typeof options!=="object")return;
    const previous={horzTouchDrag:options.horzTouchDrag,vertTouchDrag:options.vertTouchDrag};
    if(!Object.values(previous).every(value=>typeof value==="boolean"))return;
    directScrollGuard={chart,previous};
    chart.applyOptions({handleScroll:{horzTouchDrag:false,vertTouchDrag:false}});
  }
  function resumeDirectChartDrag(){
    if(!directScrollGuard)return;
    const saved=directScrollGuard;
    directScrollGuard=null;
    saved.chart.applyOptions({handleScroll:saved.previous});
  }
  function cancelDirectTouch(){
    clearTimeout(holdTimer);holdTimer=0;directTouch=null;
    resumeDirectChartDrag();
    clearDirectAim();
  }
  function bindDirectAim(host){
    if(!host)return;
    const passive={capture:true,passive:true};
    function noteInput(event){
      if(event.pointerType==="touch"||event.pointerType==="pen"){
        touchCursor=true;lastTouchInput=performance.now();hideChartCursor();
      }else if(event.pointerType==="mouse"&&touchCursor&&performance.now()-lastTouchInput>900){
        touchCursor=false;clearDirectAim();restoreChartCursor();
      }
    }
    host.addEventListener("pointermove",noteInput,passive);
    host.addEventListener("pointerdown",noteInput,passive);
    host.addEventListener("contextmenu",event=>{
      if(directTouch&&!drawingMode)event.preventDefault();
    });
    host.addEventListener("touchstart",event=>{
      if(drawingMode||event.touches.length!==1){if(directTouch)cancelDirectTouch();return;}
      const finger=event.touches[0],raw=pointerXY(finger),width=paneWidth(),height=canvas.clientHeight;
      if(raw.x<0||raw.x>width||raw.y<0||raw.y>height)return;
      const current=pointCoords(directAim?.point);
      const regrab=current&&[current.x,current.y].every(Number.isFinite)
        &&Math.abs(raw.x-current.x)<=30&&Math.min(Math.abs(raw.y-current.y),Math.abs(raw.y-current.y-42))<=24;
      if(regrab){
        clearTimeout(directTimer);directTimer=0;
        const offset=Math.abs(raw.y-current.y)<=24?0:42;
        directTouch={id:finger.identifier,x:finger.clientX,y:finger.clientY,offset,holding:true};
        pauseDirectChartDrag();
        if(event.cancelable)event.preventDefault();
        return;
      }
      cancelDirectTouch();
      const gesture={id:finger.identifier,x:finger.clientX,y:finger.clientY,offset:42,holding:false};
      directTouch=gesture;
      holdTimer=setTimeout(()=>{
        holdTimer=0;
        if(directTouch!==gesture||drawingMode)return;
        const p=aim(raw.x,raw.y,paneWidth(),canvas.clientHeight,true),point=pointAt(p.x,p.y);
        const q=point&&pointCoords(point);
        if(!q||![q.x,q.y].every(Number.isFinite)){cancelDirectTouch();return;}
        gesture.holding=true;directAim={point};pauseDirectChartDrag();hideChartCursor();redraw();
      },350);
    },{capture:true,passive:false});
    document.addEventListener("touchmove",event=>{
      if(drawingMode||!directTouch)return;
      if(event.touches.length!==1||event.touches[0].identifier!==directTouch.id){cancelDirectTouch();return;}
      const finger=event.touches[0];
      if(!directTouch.holding){
        if(Math.hypot(finger.clientX-directTouch.x,finger.clientY-directTouch.y)>8)cancelDirectTouch();
        return;
      }
      if(event.cancelable){event.preventDefault();event.stopPropagation();}
      const raw=pointerXY(finger),p=aim(raw.x,raw.y,paneWidth(),canvas.clientHeight,directTouch.offset===42);
      const point=pointAt(p.x,p.y);
      if(point){directAim={point};redraw();}
    },{capture:true,passive:false});
    document.addEventListener("touchend",event=>{
      if(!directTouch||!Array.from(event.changedTouches).some(finger=>finger.identifier===directTouch.id))return;
      clearTimeout(holdTimer);holdTimer=0;directTouch=null;resumeDirectChartDrag();
      if(directAim)leaveDirectControls();
      requestAnimationFrame(()=>{try{chart?.clearCrosshairPosition?.();}catch{}});
    },passive);
    document.addEventListener("touchcancel",event=>{
      if(directTouch&&Array.from(event.changedTouches).some(finger=>finger.identifier===directTouch.id))cancelDirectTouch();
    },passive);
    host.addEventListener("wheel",cancelDirectTouch,passive);
    document.addEventListener("pointerdown",e=>{
      if((directTouch||directAim)&&!host.contains(e.target)&&!aimButton.contains(e.target))cancelDirectTouch();
    },passive);
    window.addEventListener("blur",cancelDirectTouch);
  }
  function pointerXY(event) {
    const r=canvas.getBoundingClientRect(); return {x:event.clientX-r.left,y:event.clientY-r.top};
  }
  function distanceToSegment(point,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
    const t=den?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/den)):0;
    return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
  }
  function hitTest(p, includeRectHandles=false) {
    const list=visibleDrawings().slice().reverse();
    for(const item of list){
      if(item.type==="risk"||item.type==="measure"){
        const g=riskGeometry(item.a,item.b,item.stop);
        if(g?.b&&p.x>=g.left-6&&p.x<=g.right+6){
          const y=g.c?.y??g.a.y;
          if(p.y>=Math.min(g.a.y,g.b.y,y)-6&&p.y<=Math.max(g.a.y,g.b.y,y)+6)return item;
        }
        continue;
      }
      const c=coords(item); if(!c)continue;
      if(item.type==="horizontal"&&Math.abs(p.y-c.y)<10)return item;
      if(item.type==="vertical"&&Math.abs(p.x-c.x)<10)return item;
      if((item.type==="trend"||item.type==="ray")&&c.a&&c.b&&distanceToSegment(p,c.a,c.b)<10)return item;
      if(item.type==="rect"&&c.a&&c.b){
        if(includeRectHandles&&item.id===selectedId&&rectHandleAt(c,p))return item;
        if(p.x>=Math.min(c.a.x,c.b.x)-8&&p.x<=Math.max(c.a.x,c.b.x)+8&&p.y>=Math.min(c.a.y,c.b.y)-8&&p.y<=Math.max(c.a.y,c.b.y)+8)return item;
      }
    }
    return null;
  }
  function onPointerDown(event) {
    if(!drawingMode||!chart||!candle)return;
    event.preventDefault(); event.stopPropagation();
    if(event.isPrimary===false||event.button!==0||placementId!==null)return;
    const p=pointerXY(event); pointer=p;
    if(p.x<0||p.x>paneWidth()||p.y<0||p.y>canvas.clientHeight)return;
    if(tool==="erase"){
      const item=hitTest(p);
      if(item){drawings=drawings.filter(drawing=>drawing.id!==item.id);if(selectedId===item.id)selectedId=null;saveDrawings();priceStatus.textContent="Dibujo borrado.";updateDeleteButton();redraw();}
      return;
    }
    if(tool==="edit"){
      const item=hitTest(p,true); if(!item){priceStatus.textContent="Toca un dibujo existente para seleccionarlo y ajustarlo.";return;}
      if(item.type==="risk"){
        const start=pointAt(p.x,p.y);if(!start)return;
        riskId=selectedId=item.id;
        editDrag={id:item.id,mode:"riskMove",start,pointerId:event.pointerId,original:{...item,a:{...item.a},b:{...item.b},stop:{...item.stop}}};
        try{canvas.setPointerCapture(event.pointerId);}catch{}
        priceStatus.textContent="Arrastra el recuadro completo; suelta para fijarlo.";
        redraw();return;
      }
      if(item.type==="measure"){priceStatus.textContent="Para cambiar la medición, borra este recuadro y marca uno nuevo.";return;}
      selectedId=item.id;
      const c=coords(item),start=pointAt(p.x,p.y);
      let mode="move", cornerOffset=null;
      if(item.type==="rect"&&c?.a&&c?.b){
        const nearest=rectHandleAt(c,p);
        if(nearest){
          mode="corner:"+nearest.name;
          const vertex=rectCorners(c)[nearest.name];
          cornerOffset={x:p.x-vertex.x,y:p.y-vertex.y};
        }
      }else if(c?.a&&c?.b){const da=Math.hypot(p.x-c.a.x,p.y-c.a.y),db=Math.hypot(p.x-c.b.x,p.y-c.b.y);if(da<22||db<22)mode=da<db?"a":"b";}
      editDrag={id:item.id,mode,start,cornerOffset,original:{...item,a:item.a?{...item.a}:undefined,b:item.b?{...item.b}:undefined},pointerId:event.pointerId};
      try{canvas.setPointerCapture(event.pointerId);}catch{}
      updateDeleteButton();redraw();return;
    }
    if(tool==="select") {selectedId=hitTest(p)?.id||null; updateDeleteButton(); redraw(); return;}
    if(event.pointerType==="touch"||event.pointerType==="pen"){
      hideAim();
      placementId=event.pointerId;
      touchCursor=true;lastTouchInput=performance.now();hideChartCursor();
      pointer=aim(p.x,p.y,paneWidth(),canvas.clientHeight,true);
      try{canvas.setPointerCapture(event.pointerId);}catch{}
      redraw();return;
    }
    if(["risk","riskTarget","riskStop","measure"].includes(tool)){showAim(p);redraw();return;}
    place(p);
  }
  function candleRectangleAt(x){
    let logical;
    try {logical=chart?.timeScale().coordinateToLogical(x);} catch {return null;}
    if(!Number.isFinite(logical))return null;
    const row=rows[Math.round(logical)];
    if(!row)return null;
    const [time,high,low]=[row.time,row.high,row.low].map(Number);
    if(![time,high,low].every(Number.isFinite)||high<=low||low<=0)return null;
    return {type:"rect",a:{time,price:high},b:{time,price:low}};
  }
  function place(p){
    if(tool==="rect"){
      const rect=candleRectangleAt(p.x);
      if(!rect){priceStatus.textContent="Apunta sobre una vela para colocar el rectángulo.";return false;}
      const item={...rect,id:makeId(),scope:scopeKey()};
      drawings.push(item);selectedId=item.id;
      finishPlace("Rectángulo colocado de mecha a mecha. Toca Ajustar para retocarlo.");
      return true;
    }
    const first=pointAt(p.x,p.y); if(!first)return false;
    if(tool==="measure"){
      if(draft?.tool!=="measure"){
        draft={tool:"measure",point:first};priceStatus.textContent="Inicio guardado. Marca el final del movimiento.";
      }else{
        const item={id:makeId(),scope:scopeKey(),type:"measure",a:draft.point,b:first};
        drawings.push(item);selectedId=item.id;
        const n=percentChange(item.a.price,item.b.price);
        finishPlace("Variación: "+(n>0?"+":"")+n.toFixed(2)+" %. Ya puedes mover la gráfica.");
      }
      redraw();return true;
    }
    if(tool==="risk"){createRisk(first);return true;}
    if(tool==="riskTarget"||tool==="riskStop"){
      const item=currentRisk();if(!item||riskId!==item.id)return false;
      const next=adjustRiskLevel(item,tool==="riskTarget"?"target":"stop",first.price);
      if(!next){priceStatus.textContent="El stop debe quedar del lado contrario al objetivo.";return false;}
      Object.assign(item,next);
      if(tool==="riskTarget")item.bias={manual:true};
      finishPlace("Nivel actualizado. Ya puedes mover la gráfica.");
      return true;
    }
    if(tool==="horizontal") {const item={id:makeId(),scope:scopeKey(),type:"horizontal",price:first.price};drawings.push(item);selectedId=item.id;finishPlace("Línea horizontal colocada en "+formatPrice(first.price)+". Ya puedes mover la gráfica.");return;}
    if(tool==="vertical") {const item={id:makeId(),scope:scopeKey(),type:"vertical",time:first.time};drawings.push(item);selectedId=item.id;finishPlace("Línea vertical colocada en la vela seleccionada. Ya puedes mover la gráfica.");return;}
    if(tool==="trend"||tool==="ray"){
      if(!draft||draft.tool!==tool){draft={point:first,tool};drawingMode=false;$("priceChartArea")?.classList.remove("cl-drawing-active");priceStatus.textContent="Inicio guardado. Desliza la gráfica para buscar el punto final; después toca la misma herramienta y marca el final.";redraw();return;}
      const item={id:makeId(),scope:scopeKey(),type:draft.tool,a:draft.point,b:first};
      drawings.push(item);selectedId=item.id;
      finishPlace(draft.tool==="ray"?"Rayo colocado.":"Línea de tendencia colocada.");
      return;
    }
    draft={point:first};
    redraw();
  }
  function onPointerMove(event) {
    if(!drawingMode)return;
    const p=pointerXY(event);
    if(placementId!==null){
      if(placementId!==event.pointerId)return;
      event.preventDefault();event.stopPropagation();
      pointer=aim(p.x,p.y,paneWidth(),canvas.clientHeight,true);redraw();return;
    }
    if((event.pointerType==="touch"&&!editDrag)||(["risk","riskTarget","riskStop","measure"].includes(tool)&&pendingAim))return;
    pointer=p;
    if(editDrag&&editDrag.pointerId===event.pointerId){event.preventDefault();event.stopPropagation();p.x=Math.max(0,Math.min(paneWidth(),p.x));p.y=Math.max(0,Math.min(canvas.clientHeight,p.y));updateEdit(p);}
    redraw();
  }
  function updateEdit(p){
    if(!editDrag)return;
    const offset=editDrag.cornerOffset;
    const item=drawings.find(drawing=>drawing.id===editDrag.id);
    const point=offset
      ? pointAt(clamp(p.x-offset.x,0,paneWidth()),clamp(p.y-offset.y,0,canvas.clientHeight))
      : pointAt(p.x,p.y);
    if(!item||!point)return;
    const {original,mode,start}=editDrag;
    if(mode==="riskMove"){
      const moved=translateRisk(original,point.time-start.time,point.price-start.price);
      if(moved)Object.assign(item,moved,{bias:{manual:true}});
      return;
    }
    if(item.type==="horizontal"){item.price=point.price;return;}
    if(item.type==="vertical"){item.time=point.time;return;}
    if(mode.startsWith("corner:")&&item.type==="rect"){
      const ca=pointCoords(original.a),cb=pointCoords(original.b);if(!ca||!cb)return;
      const leftTime=ca.x<=cb.x?"a":"b",rightTime=leftTime==="a"?"b":"a";
      const topPrice=ca.y<=cb.y?"a":"b",bottomPrice=topPrice==="a"?"b":"a";
      const corner=mode.slice(7),timeField=corner.endsWith("l")?leftTime:rightTime,priceField=corner.startsWith("t")?topPrice:bottomPrice;
      item[timeField].time=point.time;item[priceField].price=point.price;return;
    }
    if(mode==="a"||mode==="b"){item[mode]=point;return;}
    if(!start||!original.a||!original.b)return;
    const dt=point.time-start.time,dp=point.price-start.price;
    item.a={time:original.a.time+dt,price:original.a.price+dp};
    item.b={time:original.b.time+dt,price:original.b.price+dp};
  }
  function releasePlacement(){
    const id=placementId;placementId=null;pointer=null;
    if(id!==null)try{if(canvas?.hasPointerCapture(id))canvas.releasePointerCapture(id);}catch{}
    restoreChartCursor();
  }
  function hideAim(){pendingAim=null;if(aimButton){aimButton.hidden=true;if(!directAim)aimBadge.hidden=true;}restoreChartCursor();}
  function showAim(p){
    const q=pointCoords(pointAt(p.x,p.y));
    if(!q||![q.x,q.y].every(Number.isFinite))return;
    pendingAim=p;pointer=p;hideChartCursor();
    const stage=tool==="measure"?(draft?"final":"inicio"):tool==="riskTarget"?"objetivo":tool==="riskStop"?"stop":"entrada";
    positionAimButton(q,"Confirmar "+stage);
    priceStatus.textContent="Pulsa + para confirmar "+stage+", o arrastra para ajustar.";
  }
  function positionAimButton(q,label){
    aimButton.setAttribute("aria-label",label);aimButton.title=label;
    updateAimQuote(q,directAim?.point||(pendingAim&&pointAt(pendingAim.x,pendingAim.y)));
    aimButton.hidden=false;
  }
  function cancelPlacement(){
    releasePlacement();draft=null;
    chooseTool("select",toolbar.querySelector('[data-draw-tool="select"]'));
    priceStatus.textContent="Marcado cancelado. Ya puedes mover la gráfica.";
  }
  function onPointerUp(event){
    if(placementId===event.pointerId){
      event.preventDefault();event.stopPropagation();
      const raw=pointerXY(event),p=aim(raw.x,raw.y,paneWidth(),canvas.clientHeight,true);
      releasePlacement();if(["risk","riskTarget","riskStop","measure"].includes(tool))showAim(p);else place(p);redraw();return;
    }
    if(!editDrag||editDrag.pointerId!==event.pointerId)return;
    event.preventDefault();event.stopPropagation();
    const movedRisk=editDrag.mode==="riskMove";
    if(movedRisk){const raw=pointerXY(event);updateEdit(aim(raw.x,raw.y,paneWidth(),canvas.clientHeight,false));}
    editDrag=null;drawingMode=false;$("priceChartArea")?.classList.remove("cl-drawing-active");
    saveDrawings();priceStatus.textContent=movedRisk?"Recuadro movido. Conserva tus porcentajes.":"Dibujo ajustado. Ya puedes mover la gráfica.";redraw();
  }
  function onPointerCancel(event){
    if(placementId===event.pointerId){cancelPlacement();return;}
    if(editDrag?.pointerId===event.pointerId){const item=drawings.find(drawing=>drawing.id===editDrag.id);if(item)Object.assign(item,editDrag.original);editDrag=null;drawingMode=false;pointer=null;$("priceChartArea")?.classList.remove("cl-drawing-active");}
    redraw();
  }
  function finishPlace(message){releasePlacement();hideAim();draft=null;drawingMode=false;$("priceChartArea")?.classList.remove("cl-drawing-active");saveDrawings();priceStatus.textContent=message;updateDeleteButton();redraw();}

  function init() {
    buildUI();
    for(const id of ["symbol","interval","exchange","market"])$(id)?.addEventListener("change",()=>{clearDirectAim();if(draft||pendingAim||placementId!==null)cancelPlacement();selectedId=null;rows=$rows();lastSelection=scopeKey();redraw();});
    window.addEventListener("cryptolexuz:screen-change",e=>{clearDirectAim();endRiskGrip(false);if(e.detail?.screen!=="charts"&&(draft||pendingAim||placementId!==null))cancelPlacement();redraw();});
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true}); else init();
  window.CryptolexuzDrawings={version:"6",redraw,open:()=>{if(!active)toggleMenu();},close:()=>{if(active)toggleMenu();},getDrawings:()=>visibleDrawings().map(item=>({...item}))};
})();
