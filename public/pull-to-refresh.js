/* CRYPTOLEXUZ — actualización de velas desde la cabecera en pantalla completa */
"use strict";
(() => {
  const chart=document.getElementById("chartSection");
  const header=chart?.querySelector(".chart-heading");
  if(!header)return;
  const hint=document.createElement("div");
  hint.className="cl-page-pull-hint";
  hint.setAttribute("role","status");
  hint.hidden=true;
  header.append(hint);
  const threshold=85;
  let gesture=null;
  const reset=()=>{gesture=null;hint.hidden=true;};
  const enabled=()=>chart.classList.contains("cl-chart-fullscreen")&&!chart.classList.contains("cl-chart-tools-open");
  header.addEventListener("touchstart",event=>{
    reset();
    if(!enabled()||event.touches.length!==1||
      event.target.closest?.("button,a,input,textarea,select,[contenteditable=true],[role=button]"))return;
    const touch=event.touches[0];
    gesture={x:touch.clientX,y:touch.clientY,id:touch.identifier,engaged:false,ready:false};
  },{passive:true});
  header.addEventListener("touchmove",event=>{
    if(!gesture)return;
    if(!event.cancelable||!enabled()||event.touches.length!==1||event.touches[0].identifier!==gesture.id){reset();return;}
    const finger=event.touches[0],dy=finger.clientY-gesture.y,dx=finger.clientX-gesture.x;
    if(!gesture.engaged&&(dy<-8||Math.abs(dx)>Math.max(10,dy*.8))){reset();return;}
    if(dy<10&&!gesture.engaged)return;
    event.preventDefault();
    gesture.engaged=true;
    gesture.ready=dy>=threshold&&dy>Math.abs(dx)*1.25;
    hint.hidden=dy<10;
    const message=gesture.ready?"Suelta para actualizar":"Desliza hacia abajo para actualizar";
    if(hint.textContent!==message)hint.textContent=message;
  },{passive:false});
  header.addEventListener("touchend",event=>{
    if(!gesture||!gesture.ready||event.touches.length||!enabled()||
      !Array.from(event.changedTouches).some(touch=>touch.identifier===gesture.id)){reset();return;}
    if(event.cancelable)event.preventDefault();
    reset();
    document.getElementById("refresh")?.click();
  },{passive:false});
  header.addEventListener("touchcancel",reset,{passive:true});
  window.addEventListener("pageshow",reset);
})();
