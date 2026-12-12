/* CRYPTOLEXUZ: confirmed 15-minute swing references; informational only. */
(function () {
  "use strict";
  const STEP = 900, W = 2, LOOKBACK = 96, SPACING_BARS = 24, SPACING_FACTOR = 2, MIN_SWING_GAP = 4 * STEP;
  function zoneDistance(data, through) {
    // Lock spacing to the newest confirmed swing, not to subsequent volatility.
    const ranges = data.slice(Math.max(0, through + 1 - SPACING_BARS), through + 1)
      .map(c=>c.high-c.low).filter(x=>x>0).sort((a,b)=>a-b);
    if (!ranges.length) return 0;
    const middle = Math.floor(ranges.length / 2);
    return SPACING_FACTOR * (ranges.length % 2 ? ranges[middle] : (ranges[middle-1] + ranges[middle]) / 2);
  }
  function findLevels(rows, now = Math.floor(Date.now() / 1000)) {
    const data = rows.slice(-(LOOKBACK + 2 * W + 1)).filter(c =>
      [c.time, c.high, c.low].every(Number.isFinite) && c.high >= c.low && c.time + STEP <= now - 2);
    const hi = [], lo = [];
    let highSpacing = 0, lowSpacing = 0;
    const apart = (levels, price, time, spacing) => !levels.length ||
      (levels[0].pivot - time >= MIN_SWING_GAP && price !== levels[0].price &&
        Math.abs(levels[0].price-price) >= spacing);
    for (let i = data.length - 1 - W; i >= W && (hi.length < 2 || lo.length < 2); i--) {
      const c = data[i], left = data.slice(i-W,i), right = data.slice(i+1,i+W+1);
      const window = [...left,c,...right];
      if (window.some((x,j) => j && x.time !== window[j-1].time + STEP)) continue;
      const ranges = window.map(x => x.high-x.low).sort((a,b)=>a-b);
      const prominence = ranges[W] / 2;
      const confirmed = right[W-1].time + STEP;
      if (hi.length < 2 && apart(hi,c.high,c.time,highSpacing) &&
          left.every(x=>x.high<=c.high) && right.every(x=>x.high<c.high) &&
          c.high - Math.max(Math.min(...left.map(x=>x.low)),Math.min(...right.map(x=>x.low))) >= prominence) {
        if (!hi.length) highSpacing = zoneDistance(data,i+W);
        hi.push({kind:"high", price:c.high, pivot:c.time, confirmed});
      }
      if (lo.length < 2 && apart(lo,c.low,c.time,lowSpacing) &&
          left.every(x=>x.low>=c.low) && right.every(x=>x.low>c.low) &&
          Math.min(Math.max(...left.map(x=>x.high)),Math.max(...right.map(x=>x.high))) - c.low >= prominence) {
        if (!lo.length) lowSpacing = zoneDistance(data,i+W);
        lo.push({kind:"low", price:c.low, pivot:c.time, confirmed});
      }
    }
    return [...hi,...lo];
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
    button.title = tf === "15m" ? "Hasta dos máximos y dos mínimos de zonas distintas" : "Abrir la gráfica de 15 minutos y mostrar los niveles";
    button.setAttribute("aria-pressed", String(on && tf === "15m"));
    if (owner !== chart) { clear(); owner = chart; }
    if (!on || !chart || tf !== "15m" || !bars.length) { clear(); return; }
    const end = bars.at(-1).time;
    const levels = findLevels(bars).filter(x=>x.confirmed<=end);
    const next = JSON.stringify([end,levels]);
    if (next === key) return;
    clear(); key = next;
    for (const x of levels) {
      const line = owner.addLineSeries({color:x.kind==="high"?"#e7b66d":"#72c8c1",lineWidth:1,
        priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,autoscaleInfoProvider:()=>null});
      plotted.push(line);
      line.setData(x.confirmed===end?[{time:end,value:x.price}]:[{time:x.confirmed,value:x.price},{time:end,value:x.price}]);
    }
  }
  button.addEventListener("click", () => {
    const interval = document.getElementById("interval");
    if (interval && interval.value !== "15m") {
      on = true;
      interval.value = "15m";
      interval.dispatchEvent(new Event("change", {bubbles:true}));
    } else {
      on = !on;
      update(window.CryptolexuzChart);
    }
  });
  for (const name of ["cryptolexuz:chart-ready","cryptolexuz:candles-updated"])
    window.addEventListener(name,e=>update(e.detail));
  update(window.CryptolexuzChart);
})();
