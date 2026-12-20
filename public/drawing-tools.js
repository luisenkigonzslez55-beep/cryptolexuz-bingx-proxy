/* CRYPTOLEXUZ — Herramientas de dibujo V6
   Herramientas táctiles estilo TradingView, rectángulos movibles y ajustables.
   No ejecuta órdenes.
*/
"use strict";
(() => {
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
  let active = false, drawingMode = false, tool = "select", selectedId = null, draft = null, pointer = null, editDrag = null;
  let observer = null, frame = 0, lastSelection = "";
  let drawings = readDrawings();
  let toolbar, pencil, priceInput, priceStatus, deleteButton;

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
      ".cl-draw-toolbar.is-open{display:flex}",
      ".cl-draw-toolbar button{min-height:38px;padding:7px 10px;border:1px solid #394157;border-radius:9px;background:#1b2231;color:#edf0f8;font:600 12px system-ui;white-space:nowrap}",
      ".cl-draw-toolbar button.active{border-color:#d9b0ff;background:#572781;color:#fff}",
      ".cl-draw-toolbar button:disabled{opacity:.4}",
      ".cl-draw-price{display:flex;align-items:center;gap:6px;flex:1 1 260px;min-width:230px}",
      ".cl-draw-price input{width:100%;min-width:100px;height:38px;padding:0 9px;border:1px solid #525c73;border-radius:8px;background:#080b12;color:#fff;font-size:13px}",
      ".cl-draw-status{flex:1 1 100%;margin:0;color:#c6cce0;font:12px/1.4 system-ui}",
      "#clDrawingCanvas{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;z-index:18;pointer-events:none;touch-action:none}",
      "#priceChartArea.cl-drawing-active #clDrawingCanvas{pointer-events:auto;cursor:default}",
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
    tool = name;
    pointer = null;
    drawingMode = name !== "select";
    $("priceChartArea")?.classList.toggle("cl-drawing-active", drawingMode);
    toolbar.querySelectorAll("[data-draw-tool]").forEach(el => el.classList.toggle("active", el === buttonEl));
    if (priceStatus) priceStatus.textContent = name === "select" ? (draft ? "Desliza la gráfica; el punto inicial queda guardado. Luego vuelve a tocar la herramienta y marca el final." : "Desliza la gráfica para moverla y usa dos dedos para el zoom.") : name === "erase" ? "Toca la línea o el rectángulo que quieras borrar." : name === "edit" ? "Arrastra dentro de un dibujo para moverlo; arrastra una esquina para cambiar su tamaño." : name === "horizontal" ? "Toca una vez la gráfica para poner la línea horizontal. Después podrás mover la gráfica." : draft&&draft.tool===name ? "Inicio guardado. Toca ahora el punto final." : "Toca el punto inicial. Luego podrás mover la gráfica y volver a tocar esta herramienta para marcar el punto final.";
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
    const choices = [
      ["select", "↖", "Mover"],
      ["trend", "／", "Tendencia"],
      ["ray", "↗", "Rayo"],
      ["horizontal", "━", "Horizontal"],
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
      area.append(canvas);
      ctx = canvas.getContext("2d");
    }
    canvas?.addEventListener("pointerdown", onPointerDown);
    canvas?.addEventListener("pointermove", onPointerMove);
    canvas?.addEventListener("pointerup", onPointerUp);
    canvas?.addEventListener("pointercancel", onPointerCancel);
    if (window.ResizeObserver && area) {
      observer = new ResizeObserver(redraw);
      observer.observe(area);
    }
    window.addEventListener("resize", redraw);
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
    if (!active) { draft = null; pointer = null; }
    redraw();
  }

  function updateDeleteButton() {
    if (deleteButton) deleteButton.disabled = !visibleDrawings().length;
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
      try { chart.timeScale().unsubscribeVisibleLogicalRangeChange(redraw); } catch {}
    }
    chart = nextChart; candle = nextCandle;
    rows = api.getRows?.() || api.getCandles?.() || [];
    if (changed) try { chart.timeScale().subscribeVisibleLogicalRangeChange(redraw); } catch {}
    lastSelection = scopeKey();
    resizeCanvas(); redraw();
  }
  function onChartReady(event) { attach(event?.detail || window.CryptolexuzChart); }
  function onCandles(event) {
    const d = event?.detail || {};
    rows = Array.isArray(d.rows) ? d.rows : Array.isArray(d.candles) ? d.candles : $rows();
    const next = scopeKey();
    if (next !== lastSelection) { selectedId = null; lastSelection = next; updateDeleteButton(); }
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
    return a && b ? {a,b} : null;
  }
  function pointCoords(point) { return point ? {x:xForTime(point.time),y:yForPrice(point.price)} : null; }
  function rectCorners(c){
    const left=Math.min(c.a.x,c.b.x),right=Math.max(c.a.x,c.b.x),top=Math.min(c.a.y,c.b.y),bottom=Math.max(c.a.y,c.b.y);
    return {tl:{x:left,y:top},tr:{x:right,y:top},bl:{x:left,y:bottom},br:{x:right,y:bottom}};
  }

  function strokeLine(a,b,selected=false,dashed=false) {
    if (!a || !b || ![a.x,a.y,b.x,b.y].every(Number.isFinite)) return;
    ctx.save(); ctx.strokeStyle = selected ? "#bb52ff" : "#f5f5f5";
    ctx.lineWidth = selected ? 2.2 : 1.5; ctx.setLineDash(dashed ? [5,5] : []);
    ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke(); ctx.restore();
  }
  function drawItem(item) {
    const selected = item.id === selectedId, width = paneWidth(), height = canvas.clientHeight;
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
        for(const point of Object.values(rectCorners(c))){ctx.fillStyle="#c9cbd0";ctx.beginPath();ctx.arc(point.x,point.y,6,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#4b4e54";ctx.lineWidth=1.5;ctx.stroke();}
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
    if (!drawingMode || !draft || !pointer || !ctx) return;
    const end=pointAt(pointer.x,pointer.y); if (!end) return;
    const start=pointCoords(draft.point); if (!start) return;
    if (tool === "horizontal") strokeLine({x:0,y:start.y},{x:paneWidth(),y:start.y},false,true);
    else if (tool === "vertical") strokeLine({x:start.x,y:0},{x:start.x,y:canvas.clientHeight},false,true);
    else {
      const a=start, b=pointCoords(end); if(!b)return;
      if(tool === "rect") {ctx.save();ctx.fillStyle="rgba(105,108,112,.28)";ctx.fillRect(Math.min(a.x,b.x),Math.min(a.y,b.y),Math.abs(a.x-b.x),Math.abs(a.y-b.y));ctx.restore();}
      else strokeLine(a,b,false,true);
    }
  }
  function redraw() {
    if(frame)return;
    frame=requestAnimationFrame(()=>{
      frame=0; if(!canvas||!ctx||!chart||!candle)return;
      resizeCanvas(); ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
      ctx.save();ctx.beginPath();ctx.rect(0,0,paneWidth(),canvas.clientHeight);ctx.clip();
      for(const item of visibleDrawings())drawItem(item);
      drawPreview();ctx.restore();updateDeleteButton();
    });
  }
  function pointerXY(event) {
    const r=canvas.getBoundingClientRect(); return {x:event.clientX-r.left,y:event.clientY-r.top};
  }
  function distanceToSegment(point,a,b) {
    const dx=b.x-a.x,dy=b.y-a.y,den=dx*dx+dy*dy;
    const t=den?Math.max(0,Math.min(1,((point.x-a.x)*dx+(point.y-a.y)*dy)/den)):0;
    return Math.hypot(point.x-(a.x+t*dx),point.y-(a.y+t*dy));
  }
  function hitTest(p) {
    const list=visibleDrawings().slice().reverse();
    for(const item of list){
      const c=coords(item); if(!c)continue;
      if(item.type==="horizontal"&&Math.abs(p.y-c.y)<10)return item;
      if(item.type==="vertical"&&Math.abs(p.x-c.x)<10)return item;
      if((item.type==="trend"||item.type==="ray")&&c.a&&c.b&&distanceToSegment(p,c.a,c.b)<10)return item;
      if(item.type==="rect"&&c.a&&c.b&&p.x>=Math.min(c.a.x,c.b.x)-8&&p.x<=Math.max(c.a.x,c.b.x)+8&&p.y>=Math.min(c.a.y,c.b.y)-8&&p.y<=Math.max(c.a.y,c.b.y)+8)return item;
    }
    return null;
  }
  function onPointerDown(event) {
    if(!drawingMode||!chart||!candle)return;
    event.preventDefault(); event.stopPropagation();
    const p=pointerXY(event); pointer=p;
    if(p.x<0||p.x>paneWidth()||p.y<0||p.y>canvas.clientHeight)return;
    if(tool==="erase"){
      const item=hitTest(p);
      if(item){drawings=drawings.filter(drawing=>drawing.id!==item.id);if(selectedId===item.id)selectedId=null;saveDrawings();priceStatus.textContent="Dibujo borrado.";updateDeleteButton();redraw();}
      return;
    }
    if(tool==="edit"){
      const item=hitTest(p); if(!item){priceStatus.textContent="Toca un dibujo existente para seleccionarlo y ajustarlo.";return;}
      selectedId=item.id;
      const c=coords(item),start=pointAt(p.x,p.y);
      let mode="move";
      if(item.type==="rect"&&c?.a&&c?.b){
        const nearest=Object.entries(rectCorners(c)).map(([name,point])=>({name,distance:Math.hypot(p.x-point.x,p.y-point.y)})).sort((a,b)=>a.distance-b.distance)[0];
        // Las esquinas tienen prioridad cerca del asa; dentro del rectángulo se mueve entero.
        if(nearest?.distance<14)mode="corner:"+nearest.name;
      }else if(c?.a&&c?.b){const da=Math.hypot(p.x-c.a.x,p.y-c.a.y),db=Math.hypot(p.x-c.b.x,p.y-c.b.y);if(da<22||db<22)mode=da<db?"a":"b";}
      editDrag={id:item.id,mode,start,original:{...item,a:item.a?{...item.a}:undefined,b:item.b?{...item.b}:undefined},pointerId:event.pointerId};
      try{canvas.setPointerCapture(event.pointerId);}catch{}
      updateDeleteButton();redraw();return;
    }
    if(tool==="select") {selectedId=hitTest(p)?.id||null; updateDeleteButton(); redraw(); return;}
    const first=pointAt(p.x,p.y); if(!first)return;
    if(tool==="horizontal") {const item={id:makeId(),scope:scopeKey(),type:"horizontal",price:first.price};drawings.push(item);selectedId=item.id;finishPlace("Línea horizontal colocada en "+formatPrice(first.price)+". Ya puedes mover la gráfica.");return;}
    if(tool==="vertical") {const item={id:makeId(),scope:scopeKey(),type:"vertical",time:first.time};drawings.push(item);selectedId=item.id;finishPlace("Línea vertical colocada en la vela seleccionada. Ya puedes mover la gráfica.");return;}
    if(tool==="rect"||tool==="trend"||tool==="ray"){
      if(!draft||draft.tool!==tool){draft={point:first,tool};drawingMode=false;$("priceChartArea")?.classList.remove("cl-drawing-active");priceStatus.textContent="Inicio guardado. Desliza la gráfica para buscar el punto final; después toca "+(tool==="rect"?"Rectángulo":"la misma herramienta")+" y marca el final.";redraw();return;}
      const item={id:makeId(),scope:scopeKey(),type:draft.tool,a:draft.point,b:first};
      drawings.push(item);selectedId=item.id;
      finishPlace(draft.tool==="rect"?"Rectángulo gris colocado.":draft.tool==="ray"?"Rayo colocado.":"Línea de tendencia colocada.");
      return;
    }
    draft={point:first};
    redraw();
  }
  function onPointerMove(event) {
    if(!drawingMode)return;
    const p=pointerXY(event); pointer=p;
    if(editDrag&&editDrag.pointerId===event.pointerId){event.preventDefault();event.stopPropagation();p.x=Math.max(0,Math.min(paneWidth(),p.x));p.y=Math.max(0,Math.min(canvas.clientHeight,p.y));updateEdit(p);}
    redraw();
  }
  function updateEdit(p){
    if(!editDrag)return;
    const item=drawings.find(drawing=>drawing.id===editDrag.id),point=pointAt(p.x,p.y);
    if(!item||!point)return;
    const {original,mode,start}=editDrag;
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
  function onPointerUp(event){
    if(!editDrag||editDrag.pointerId!==event.pointerId)return;
    event.preventDefault();event.stopPropagation();
    editDrag=null;drawingMode=false;$("priceChartArea")?.classList.remove("cl-drawing-active");
    saveDrawings();priceStatus.textContent="Dibujo ajustado. Ya puedes mover la gráfica.";redraw();
  }
  function onPointerCancel(){
    if(editDrag){const item=drawings.find(drawing=>drawing.id===editDrag.id);if(item)Object.assign(item,editDrag.original);editDrag=null;}
    redraw();
  }
  function finishPlace(message){draft=null;drawingMode=false;$("priceChartArea")?.classList.remove("cl-drawing-active");saveDrawings();priceStatus.textContent=message;updateDeleteButton();redraw();}

  function init() {
    buildUI();
    for(const id of ["symbol","interval","exchange","market"])$(id)?.addEventListener("change",()=>{selectedId=null;rows=$rows();lastSelection=scopeKey();redraw();});
    window.addEventListener("cryptolexuz:screen-change",()=>redraw());
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true}); else init();
  window.CryptolexuzDrawings={version:"6",redraw,open:()=>{if(!active)toggleMenu();},close:()=>{if(active)toggleMenu();},getDrawings:()=>visibleDrawings().map(item=>({...item}))};
})();
