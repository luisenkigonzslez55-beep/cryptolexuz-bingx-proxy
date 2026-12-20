/* CRYPTOLEXUZ: confirmed 15-minute swing references; informational only. */
(function () {
  "use strict";
  const STEP = 900, ASIA_START = 20 * 60, NY_END = 11 * 60, ASIA_BARS = 16;
  const format = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York", year:"numeric", month:"2-digit", day:"2-digit",
    hour:"2-digit", minute:"2-digit", hourCycle:"h23"
  });
  const stamps = new Map();
  function stamp(time) {
    if (stamps.has(time)) return stamps.get(time);
    const parts = Object.fromEntries(format.formatToParts(time*1000).map(x=>[x.type,x.value]));
    const result = {day:parts.year+"-"+parts.month+"-"+parts.day, minute:Number(parts.hour)*60+Number(parts.minute)};
    if (stamps.size >= 640) stamps.delete(stamps.keys().next().value);
    stamps.set(time,result);
    return result;
  }
  function findLevels(rows, now = Math.floor(Date.now() / 1000)) {
    const closed = rows.slice(-300).filter(c=>[c.time,c.high,c.low].every(Number.isFinite) &&
      c.high>=c.low && c.time+STEP<=now-2);
    const data = closed.map(c=>({...c,...stamp(c.time)}));
    const days = new Map();
    for (const c of data) if (c.minute >= ASIA_START) {
      if (!days.has(c.day)) days.set(c.day,new Map());
      days.get(c.day).set(c.minute,c);
    }
    let asia=[], asiaDay;
    for (const [day, group] of [...days].reverse()) {
      if (group.size !== ASIA_BARS) continue;
      const complete=Array.from({length:ASIA_BARS},(_,i)=>group.get(ASIA_START+i*15));
      if (complete.some((c,i)=>!c || (i&&c.time!==complete[i-1].time+STEP))) continue;
      asia=complete; asiaDay=day; break;
    }
    if (!asia.length) return [];
    const prior=data.filter(c=>c.day===asiaDay && c.minute<ASIA_START);
    const start=asia[ASIA_BARS-1].time+STEP, tradeDay=stamp(start).day;
    // The latest completed Asia range remains fixed for the same trading cycle.
    const after=data.filter(c=>c.day===tradeDay && c.time>=start && c.minute<NY_END);
    function pivot(set,side) {
      if (!set.length) return null;
      const field=side==="high"?"high":"low";
      return set.reduce((a,b)=>(side==="high"?b[field]>a[field]:b[field]<a[field])?b:a);
    }
    function level(c,side,group) {
      const price=c[side], retest=after.find(b=>side==="high"?b.high>=price:b.low<=price);
      const end=(retest || after.at(-1) || asia.at(-1)).time;
      return {kind:side,group,price,pivot:c.time,end,confirmed:start};
    }
    const innerHigh=pivot(asia,"high"), innerLow=pivot(asia,"low");
    const out=[level(innerHigh,"high","asia"),level(innerLow,"low","asia")];
    // Do not draw an exterior reference inside the Asia range or from pre-Asia fragments.
    if (prior.length>=8) {
      const outerHigh=pivot(prior,"high"), outerLow=pivot(prior,"low");
      if (outerHigh.high>innerHigh.high) out.push(level(outerHigh,"high","prior"));
      if (outerLow.low<innerLow.low) out.push(level(outerLow,"low","prior"));
    }
    return out;
  }
  if (typeof module === "object" && module.exports) module.exports = {findLevels};
  if (typeof document === "undefined") return;
  const button = document.getElementById("clSweepLevels");
  if (!button) return;
  let on = false, owner, key = "", plotted = [];
  function clear() {
    for (const line of plotted) owner.removeSeries(line);
    plotted = []; key = "";
  }
  function update(d) {
    const tf = (d?.selection || d?.getSelection?.())?.tf || document.getElementById("interval")?.value;
    const chart = d?.chart, bars = d?.rows || d?.getRows?.() || [];
    button.title = on && tf === "15m" ? "Niveles de Asia activos" : "Elegir niveles de Asia o plan de barrido demo";
    button.setAttribute("aria-pressed", String(on && tf === "15m"));
    if (owner !== chart) { clear(); owner = chart; }
    if (!on || !chart || tf !== "15m" || !bars.length) { clear(); return; }
    const end = bars.at(-1).time;
    const levels = findLevels(bars).filter(x=>x.confirmed<=end && x.pivot<x.end);
    const next = JSON.stringify([end,levels]);
    if (next === key) return;
    clear(); key = next;
    for (const x of levels) {
      const line = owner.addLineSeries({color:x.group==="asia"?"#c9cbd3":"#9197a8",lineWidth:1,
        priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
      plotted.push(line);
      line.setData([{time:x.pivot,value:x.price},{time:x.end,value:x.price}]);
    }
  }
  const menu=document.createElement("dialog");
  menu.id="clSweepModes";
  menu.setAttribute("aria-labelledby","clSweepModesTitle");
  menu.style.cssText="width:min(92vw,340px);max-width:calc(100% - 20px);padding:15px;border:1px solid #43516b;border-radius:12px;background:#121b2a;color:#edf4ff;box-sizing:border-box";
  const title=document.createElement("strong");title.id="clSweepModesTitle";title.textContent="Niveles de barrido";
  menu.append(title);
  const modeButtons={};
  for(const [mode,label] of [["asia","Líneas de Asia · quince minutos"],["plan","Ver plan demo en Resultados"],["off","Apagar niveles"]]){
    const item=document.createElement("button");
    item.type="button";item.textContent=label;
    item.style.cssText="display:block;width:100%;min-height:36px;margin-top:8px;border-radius:8px;text-align:left;padding:6px 10px";
    modeButtons[mode]=item;menu.append(item);
    item.addEventListener("click",()=>choose(mode));
  }
  const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Cerrar";cancel.style.marginTop="10px";
  cancel.addEventListener("click",()=>menu.close());menu.append(cancel);document.body.append(menu);
  function choose(mode){
    if(mode==="plan"){
      menu.close();
      const fullscreen=document.getElementById("clChartFullscreen");
      if(fullscreen?.getAttribute("aria-pressed")==="true")fullscreen.click();
      if(window.CryptolexuzSweepResults)window.CryptolexuzSweepResults.open();
      else window.CryptolexuzNavigation?.activateTab("results","clSweepResults");
      return;
    }
    on=mode==="asia";
    const interval=document.getElementById("interval");
    if(on&&interval&&interval.value!=="15m"){
      interval.value="15m";
      interval.dispatchEvent(new Event("change",{bubbles:true}));
    }
    update(window.CryptolexuzChart);
    menu.close();
  }
  button.addEventListener("click",()=>{
    const mode=on?"asia":"off";
    for(const [id,item] of Object.entries(modeButtons))item.setAttribute("aria-pressed",String(id===mode));
    if(!menu.open)menu.showModal();
  });
  for(const name of ["cryptolexuz:chart-ready","cryptolexuz:candles-updated"])
    window.addEventListener(name,e=>update(e.detail));
  window.addEventListener("cryptolexuz:indicator-state-updated",()=>update(window.CryptolexuzChart));
  update(window.CryptolexuzChart);
})();
