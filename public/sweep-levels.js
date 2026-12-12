/* CRYPTOLEXUZ: confirmed 15-minute swing references; informational only. */
(function () {
  "use strict";
  const STEP = 900, W = 2, LOOKBACK = 300, SPACING_BARS = 24, RAY_BARS = 8;
  const MIN_SWING_GAP = 4 * STEP;
  function findLevels(rows, now = Math.floor(Date.now() / 1000)) {
    const data = rows.slice(-(LOOKBACK + 2 * W + 1)).filter(c =>
      [c.time, c.high, c.low].every(Number.isFinite) && c.high >= c.low && c.time + STEP <= now - 2);
    const reference = data.at(-1)?.close;
    if (!Number.isFinite(reference)) return [];
    const typical = data.slice(-SPACING_BARS).map(c=>c.high-c.low).filter(x=>x>0).sort((a,b)=>a-b);
    const k = Math.floor(typical.length / 2);
    const range = !typical.length ? 0 : typical.length % 2 ? typical[k] : (typical[k-1] + typical[k]) / 2;
    const hi = [], lo = [];
    for (let i = data.length - 1 - W; i >= W; i--) {
      const c = data[i], left = data.slice(i-W,i), right = data.slice(i+1,i+W+1);
      const window = [...left,c,...right];
      if (window.some((x,j) => j && x.time !== window[j-1].time + STEP)) continue;
      const ranges = window.map(x=>x.high-x.low).sort((a,b)=>a-b);
      const prominence = Math.max(ranges[W] * 0.65, range * 0.8);
      const confirmed = right[W-1].time + STEP;
      if (c.high > reference && left.every(x=>x.high<=c.high) && right.every(x=>x.high<c.high) &&
          c.high - Math.max(Math.min(...left.map(x=>x.low)),Math.min(...right.map(x=>x.low))) >= prominence)
        hi.push({kind:"high", price:c.high, pivot:c.time, confirmed});
      if (c.low < reference && left.every(x=>x.low>=c.low) && right.every(x=>x.low>c.low) &&
          Math.min(Math.max(...left.map(x=>x.high)),Math.max(...right.map(x=>x.high))) - c.low >= prominence)
        lo.push({kind:"low", price:c.low, pivot:c.time, confirmed});
    }
    function select(candidates, side) {
      const ordered = candidates.sort((a,b)=>side*(a.price-b.price) || b.pivot-a.pivot);
      const away = ordered.filter(x=>side*(x.price-reference)>=range*0.75);
      for (const pool of [away, ordered]) {
        for (let i=0; i<pool.length; i++) {
          const a=pool[i], b=pool.slice(i+1).find(x=>Math.abs(x.pivot-a.pivot)>=MIN_SWING_GAP &&
            side*(x.price-a.price)>0 && side*(x.price-a.price)>=3*range);
          if (b) return [a,b];
        }
      }
      return (away.length ? away : ordered).slice(0,1);
    }
    return [...select(hi,1),...select(lo,-1)];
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
    button.title = tf === "15m" ? "Hasta dos máximos arriba y dos mínimos abajo del último cierre" : "Abrir la gráfica de 15 minutos y mostrar los niveles";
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
        priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
      plotted.push(line);
      // A confirmed wick is the visual anchor; the short segment does not project through the chart.
      const cap = x.pivot + RAY_BARS * STEP;
      const last = bars.findLast(bar=>bar.time<=cap && bar.time>x.pivot);
      if (last) line.setData([{time:x.pivot,value:x.price},{time:last.time,value:x.price}]);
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
