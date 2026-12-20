/* CRYPTOLEXUZ: confirmed 15-minute swing references; informational only. */
(function () {
  "use strict";
  const STEP = 900, ASIA_START = 20 * 60, NY_END = 11 * 60, ASIA_BARS = 16;
  const NY_CORE_START = 9 * 60 + 30, NY_CORE_END = 16 * 60, NY_CORE_BARS = 26;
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
  function findNewYorkLevels(rows, now = Math.floor(Date.now() / 1000)) {
    const data=rows.slice(-300).filter(c=>[c.time,c.high,c.low].every(Number.isFinite)&&c.high>=c.low&&c.time+STEP<=now-2);
    const byDay=new Map();
    for(const c of data){
      const {day,minute}=stamp(c.time);
      const weekday=new Date(day+"T12:00:00Z").getUTCDay();
      if(!weekday||weekday===6||minute<NY_CORE_START||minute>=NY_CORE_END)continue;
      if(!byDay.has(day))byDay.set(day,new Map());
      byDay.get(day).set(minute,c);
    }
    for(const group of [...byDay.values()].reverse()){
      const session=Array.from({length:NY_CORE_BARS},(_,i)=>group.get(NY_CORE_START+i*15));
      if(session.some((c,i)=>!c||(i&&c.time!==session[i-1].time+STEP)))continue;
      const end=session.at(-1).time+STEP;
      if(end>now-2)continue;
      const after=data.filter(c=>c.time>=end);
      return ["high","low"].map(side=>{
        const pivot=session.reduce((a,b)=>side==="high"?(b.high>a.high?b:a):(b.low<a.low?b:a));
        const price=pivot[side];
        const touch=after.find(c=>side==="high"?c.high>=price:c.low<=price);
        return {kind:side,group:"newyork",price,pivot:pivot.time,end:(touch||after.at(-1)||session.at(-1)).time,confirmed:end};
      });
    }
    return [];
  }
  if (typeof module === "object" && module.exports) module.exports = {findLevels,findNewYorkLevels};
  if (typeof document === "undefined") return;
  const button = document.getElementById("clSweepLevels");
  if (!button) return;
  let mode = "off", owner, key = "", plotted = [];
  function clear() {
    for (const line of plotted) owner.removeSeries(line);
    plotted = []; key = "";
  }
  function update(d) {
    const tf = (d?.selection || d?.getSelection?.())?.tf || document.getElementById("interval")?.value;
    const chart = d?.chart, bars = d?.rows || d?.getRows?.() || [];
    button.title = mode !== "off" && tf === "15m" ? (mode==="asia"?"Líneas de Asia activas":"Líneas de Nueva York activas") : "Elegir líneas de Asia o Nueva York";
    button.setAttribute("aria-pressed", String(mode !== "off" && tf === "15m"));
    if (owner !== chart) { clear(); owner = chart; }
    if (mode === "off" || !chart || tf !== "15m" || !bars.length) { clear(); return; }
    const end = bars.at(-1).time;
    const levels = (mode==="asia"?findLevels(bars):findNewYorkLevels(bars)).filter(x=>x.confirmed<=end && x.pivot<x.end);
    const next = JSON.stringify([mode,end,levels]);
    if (next === key) return;
    clear(); key = next;
    for (const x of levels) {
      const line = owner.addLineSeries({color:x.group==="newyork"?"#8ec5ff":x.group==="asia"?"#c9cbd3":"#9197a8",lineWidth:1,
        priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
      plotted.push(line);
      line.setData([{time:x.pivot,value:x.price},{time:x.end,value:x.price}]);
    }
  }
  const menu=document.createElement("div");
  menu.id="clSweepModes";
  menu.className="cl-selector-dialog";
  menu.hidden=true;
  menu.setAttribute("role","group");
  menu.setAttribute("aria-labelledby","clSweepModesTitle");
  const title=document.createElement("strong");title.id="clSweepModesTitle";title.textContent="Niveles de barrido";
  menu.append(title);
  const modes={};
  const close=(focus=false)=>{
    if(menu.hidden)return;
    menu.hidden=true;button.setAttribute("aria-expanded","false");
    if(focus)button.focus({preventScroll:true});
  };
  function place(){
    if(menu.hidden)return;
    const r=button.getBoundingClientRect(),pad=8,gap=5;
    if(!r.width||r.bottom<pad||r.top>innerHeight-pad){close();return;}
    const below=innerHeight-r.bottom-gap-pad,above=r.top-gap-pad,up=below<150&&above>below;
    menu.style.maxHeight=Math.floor(Math.max(70,up?above:below))+"px";
    menu.style.left=Math.floor(Math.max(pad,Math.min(r.right-menu.offsetWidth,innerWidth-menu.offsetWidth-pad)))+"px";
    menu.style.top=Math.floor(up?Math.max(pad,r.top-gap-menu.offsetHeight):r.bottom+gap)+"px";
  }
  for(const [id,label] of [["asia","Líneas de Asia · 15 min"],["newyork","Líneas de Nueva York · 15 min"],["off","Apagar niveles"]]){
    const item=document.createElement("button");
    item.type="button";item.textContent=label;
    if(id==="newyork")item.title="Rango completo reciente: 9:30 a 16:00, hora de Nueva York";
    modes[id]=item;menu.append(item);
    item.addEventListener("click",()=>{
      mode=id;close(true);
      const interval=document.getElementById("interval");
      if(mode!=="off"&&interval&&interval.value!=="15m"){
        interval.value="15m";interval.dispatchEvent(new Event("change",{bubbles:true}));
      }
      update(window.CryptolexuzChart);
    });
  }
  document.getElementById("chartSection")?.append(menu);
  button.addEventListener("click",event=>{
    if(!menu.hidden){close(true);return;}
    for(const [id,item] of Object.entries(modes))item.setAttribute("aria-pressed",String(id===mode));
    menu.hidden=false;button.setAttribute("aria-expanded","true");place();
    if(event.detail===0&&!menu.hidden)modes[mode]?.focus({preventScroll:true});
  });
  document.addEventListener("click",event=>{
    if(!menu.hidden&&!menu.contains(event.target)&&!button.contains(event.target))close();
  },true);
  document.addEventListener("keydown",event=>{
    if(event.key==="Escape"&&!menu.hidden){event.preventDefault();close(true);}
  },true);
  window.addEventListener("resize",place,{passive:true});
  window.addEventListener("scroll",place,{passive:true});
  window.addEventListener("cryptolexuz:screen-change",()=>close());
  document.addEventListener("fullscreenchange",()=>close());
  for(const name of ["cryptolexuz:chart-ready","cryptolexuz:candles-updated"])
    window.addEventListener(name,e=>update(e.detail));
  window.addEventListener("cryptolexuz:indicator-state-updated",()=>update(window.CryptolexuzChart));
  update(window.CryptolexuzChart);
})();
