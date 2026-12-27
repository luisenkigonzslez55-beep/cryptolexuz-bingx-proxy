/*
 CRYPTOLEXUZ — PATTERNS.JS V10 COMPLETO

 Compatible con Lightweight Charts 4.2.2.

 - Análisis con velas cerradas.
 - Cuñas descendentes y ascendentes.
 - Doble techo y doble suelo.
 - Triple techo y triple suelo.
 - HCH y HCH invertido.
 - Divergencias RSI.
 - Ondas 1-2-3, ABC, Zig-Zag y Flat.
 - Triángulos ABCDE.
 - Squeeze y posibles Order Blocks.
 - Panel separado de resultados.
 - Sin duplicación de listeners.
 - Sin señales inventadas.
 - No ejecuta operaciones.
*/

"use strict";

(() => {
  if (window.CryptolexuzPatterns?.version === "10") {
    return;
  }

  const $ = id => document.getElementById(id);

  const STORE = "cryptolexuz_patterns_v1";
  const TREND_LIMIT_STORE = "cryptolexuz_trendline_limit_v1";
  const normalizeTrendLimit = value => Number.isFinite(Number(value)) && String(value ?? "").trim()
    ? Math.min(10, Math.max(1, Math.round(Number(value)))) : 2;
  const OB_STORE="cryptolexuz_orderblocks_display_v1";
  function obCount(value) {
    return value == null || value === "" || !Number.isFinite(Number(value))
      ? 5 : Math.max(0, Math.min(20, Math.round(Number(value))));
  }
  function obPrefs(saved = {}) {
    const hex=(value,fallback)=>/^#[0-9a-f]{6}$/i.test(value||"")?value:fallback;
    const val=saved.opacity==null||saved.opacity===""?NaN:Number(saved.opacity);
    const opacity=Number.isFinite(val)?Math.max(0,Math.min(100,Math.round(val))):36;
    return {above:obCount(saved.above),below:obCount(saved.below),broken:saved.broken==="gray"?"gray":"hide",
      bullColor:hex(saved.bullColor,"#00f5a0"),bearColor:hex(saved.bearColor,"#ff343f"),opacity};
  }
  let obDisplay=obPrefs();
  try { obDisplay=obPrefs(JSON.parse(CLPanelPrefs.getItem(OB_STORE)||"{}")||{}); } catch {}
  let obWindow=null;
  function orderBlockWindow(closed) {
    const recent=closed.slice(-72);
    if(!recent.length)return null;
    const extended=closed.slice(-144);
    return {
      price:Number(recent.at(-1).close),
      low:Math.min(...recent.map(x=>x.low)), high:Math.max(...recent.map(x=>x.high)),
      extendedLow:Math.min(...extended.map(x=>x.low)), extendedHigh:Math.max(...extended.map(x=>x.high))
    };
  }
  function selectOrderBlocks(items, range, prefs) {
    if(!range)return [];
    const {price,low,high,extendedLow=low,extendedHigh=high}=range;
    const pools={above:[],below:[],broken:[]}, reserve={above:[],below:[]};
    for (const item of items) {
      const z=item.points[0];
      if(z.bottom<extendedLow||z.top>extendedHigh)continue;
      const inside=z.bottom>=low&&z.top<=high;
      if (z.broken) {if(inside&&prefs.broken==="gray") pools.broken.push(item);continue;}
      const side=price<z.bottom?"above":price>z.top?"below":item.direction==="bear"?"above":"below";
      if (inside) pools[side].push(item);
      else if (z.structureBreak) reserve[side].push(item);
    }
    const important=(a,b)=>{
      const x=a.points[0],y=b.points[0];
      const distance=z=>Math.max(z.bottom-price,price-z.top,0);
      return Number(y.structureBreak)-Number(x.structureBreak) ||
        y.impulseRatio-x.impulseRatio || y.volumeRatio-x.volumeRatio ||
        distance(x)-distance(y) || y.index-x.index;
    };
    const pick=side=>[...pools[side].sort(important),...reserve[side].sort(important)].slice(0,prefs[side]);
    return [...pick("above"),...pick("below"),
      ...pools.broken.slice(0,Math.max(prefs.above,prefs.below))];
  }
  let trendLimit = 2;
  try { trendLimit = normalizeTrendLimit(CLPanelPrefs.getItem(TREND_LIMIT_STORE)); } catch {}

  const COLORS = {
    bull: "#00f5a0",
    bear: "#ff476c",
    neutral: "#ffe15a"
  };

  const NAMES = {
    trendlines: "Directrices",
    risingchannel: "Canal ascendente",
    fallingchannel: "Canal descendente",
    divergences: "Divergencias RSI",
    squeeze: "Squeeze Momentum",
    orderblocks: "Order Blocks",
    fallingwedge: "Cuña descendente",
    impulses: "Ondas 1 · 2 · 3",
    abc: "Corrección ABC",
    abcde: "Triángulo ABCDE",
    zigzag: "Zig-Zag",
    flat: "Plana / Flat",
    diagonal: "Diagonal",
    doubletop: "Doble techo",
    doublebottom: "Doble suelo",
    headshoulders: "HCH",
    inversehs: "HCH invertido",
    risingwedge: "Cuña ascendente",
    triple: "Triple techo / suelo",
    accumulation: "Zonas de acumulación"
  };

  const enabled = new Set();

  let chart = null;
  let candle = null;
  let getRows = () => [];
  let getSelection = () => ({});
  let canvas = null;
  let findings = [];
  let trendlines = [];
  let channels = [];
  let frame = 0;
  let initialized = false;
  let subscribedChart = null;
  let resizeObserver = null;

  function load() {
    try {
      const saved = JSON.parse(
        CLPanelPrefs.getItem(STORE) || "[]"
      );

      if (Array.isArray(saved)) {
        saved.forEach(key => {
          if (key==="triangleprojection") enabled.add("abcde");
          else if (NAMES[key]) enabled.add(key);
        });
      }
    } catch (error) {
      console.warn("Patrones: memoria", error);
    }
  }

  function save() {
    try {
      CLPanelPrefs.setItem(
        STORE,
        JSON.stringify([...enabled])
      );
    } catch (error) {
      console.warn("Patrones: guardado", error);
    }
  }

  function rows() {
    try {
      const data = getRows();

      return Array.isArray(data)
        ? data.filter(bar =>
            Number.isFinite(Number(bar.open)) &&
            Number.isFinite(Number(bar.high)) &&
            Number.isFinite(Number(bar.low)) &&
            Number.isFinite(Number(bar.close))
          )
        : [];
    } catch {
      return [];
    }
  }

  function seconds(tf) {
    const match = /^(\d+)(m|h|d|w|M)$/.exec(
      String(tf || "15m")
    );

    if (!match) return 900;

    const n = Number(match[1]);

    const unit = {
      m: 60,
      h: 3600,
      d: 86400,
      w: 604800,
      M: 2592000
    }[match[2]];

    return n * unit;
  }

  function unixTime(time) {
    if (typeof time === "number") {
      return time > 1e11
        ? time / 1000
        : time;
    }

    if (typeof time === "string") {
      const numeric = Number(time);

      if (Number.isFinite(numeric)) {
        return unixTime(numeric);
      }

      const parsed = Date.parse(time);

      return Number.isFinite(parsed)
        ? parsed / 1000
        : null;
    }

    if (
      time &&
      typeof time === "object" &&
      Number.isInteger(time.year)
    ) {
      return Date.UTC(
        time.year,
        time.month - 1,
        time.day
      ) / 1000;
    }

    return null;
  }

  function selection() {
    try {
      return getSelection() || {};
    } catch {
      return {};
    }
  }

  function closedRows() {
    const data = rows();

    if (!data.length) return [];

    const selected = selection();

    const tf =
      selected.tf ||
      selected.interval ||
      $("interval")?.value ||
      "15m";

    const last = data[data.length - 1];
    const time = unixTime(last.time);

    if (time === null) {
      return data.slice(0, -1);
    }

    const duration = seconds(tf);

    if (time + duration > Date.now() / 1000) {
      return data.slice(0, -1);
    }

    return data;
  }

  function sma(values, period) {
    const result = Array(values.length).fill(null);

    let sum = 0;

    for (let i = 0; i < values.length; i++) {
      sum += Number(values[i]);

      if (i >= period) {
        sum -= Number(values[i - period]);
      }

      if (i >= period - 1) {
        result[i] = sum / period;
      }
    }

    return result;
  }

  function rsi(values, period = 14) {
    const result = Array(values.length).fill(null);

    if (values.length <= period) return result;

    let gain = 0;
    let loss = 0;

    for (let i = 1; i <= period; i++) {
      const change = values[i] - values[i - 1];

      gain += Math.max(0, change);
      loss += Math.max(0, -change);
    }

    gain /= period;
    loss /= period;

    function value() {
      if (loss === 0) {
        return gain === 0 ? 50 : 100;
      }

      return 100 - 100 / (1 + gain / loss);
    }

    result[period] = value();

    for (let i = period + 1; i < values.length; i++) {
      const change = values[i] - values[i - 1];

      gain = (
        gain * (period - 1) +
        Math.max(0, change)
      ) / period;

      loss = (
        loss * (period - 1) +
        Math.max(0, -change)
      ) / period;

      result[i] = value();
    }

    return result;
  }

  function pivots(data, span = 3) {
    const result = [];

    for (let i = span; i < data.length - span; i++) {
      let high = true;
      let low = true;

      for (let j = i - span; j <= i + span; j++) {
        if (i === j) continue;

        if (data[j].high >= data[i].high) high = false;
        if (data[j].low <= data[i].low) low = false;
      }

      if (high) {
        result.push({
          index: i,
          time: data[i].time,
          price: Number(data[i].high),
          type: "H"
        });
      }

      if (low) {
        result.push({
          index: i,
          time: data[i].time,
          price: Number(data[i].low),
          type: "L"
        });
      }
    }

    return result.sort((a, b) => a.index - b.index);
  }

  function automaticTrendlines(points, data, limit) {
    const last = data.length - 1;
    const recent = points.filter(point => point.index >= last - 119);
    if (!recent.length) return [];
    const meanRange=data.slice(-24).reduce((sum,c)=>sum+c.high-c.low,0)/Math.min(data.length,24);
    const tolerance=Math.max(meanRange*.55,Math.abs(data[last].close)*1e-6);
    const pool=[];
    for(const type of ["L","H"]){
      const rising=type==="L";
      const anchors=recent.filter(p=>p.type===type).slice(-10);
      for(let j=1;j<anchors.length;j++)for(let i=0;i<j;i++){
        const [a,b]=[anchors[i],anchors[j]];
        const span=b.index-a.index;
        if(span<5 || last-b.index>45)continue;
        const slope=(b.price-a.price)/span;
        if((rising?slope:-slope)*span<tolerance*.45)continue;
        const value=index=>a.price+slope*(index-a.index);
        const violations=data.slice(a.index,last+1).filter((bar,k)=>rising?bar.close<value(a.index+k)-tolerance:bar.close>value(a.index+k)+tolerance).length;
        if(violations>Math.min(2,Math.floor((last-a.index)*.08)))continue;
        const hits=anchors.filter(p=>p.index>=a.index&&Math.abs(p.price-value(p.index))<=tolerance).length;
        pool.push({a,b,type,slope,value,score:hits*10+span*.15-(last-b.index)*.3,color:rising?COLORS.bull:COLORS.bear});
      }
    }
    pool.sort((a,b)=>b.score-a.score||b.b.index-a.b.index);
    const unique=[];
    for(const line of pool){
      if(unique.some(other=>other.type===line.type&&Math.abs(other.value(last)-line.value(last))<=tolerance&&Math.abs(other.value(Math.max(other.a.index,line.a.index))-line.value(Math.max(other.a.index,line.a.index)))<=tolerance))continue;
      unique.push(line);
    }
    if(limit>1 && unique.length>1){
      const opposite=unique.findIndex(line=>line.type!==unique[0].type);
      if(opposite>1)unique.splice(1,0,unique.splice(opposite,1)[0]);
    }
    return unique.slice(0,limit).map(({a,b,color})=>({a,b,color}));
  }

  function automaticChannels(points, data) {
    const last = data.length - 1;
    const recent = points.filter(p => p.index >= last - 119);
    const averageRange = data.slice(-24).reduce((sum, bar) => sum + bar.high - bar.low, 0) / Math.min(data.length, 24);
    if (!(averageRange > 0)) return [];
    const result = [];
    for (const [key, rising] of [["risingchannel", true], ["fallingchannel", false]]) {
      if (!enabled.has(key)) continue;
      const anchors = recent.filter(p => p.type === (rising ? "L" : "H")).slice(-8);
      const opposite = recent.filter(p => p.type === (rising ? "H" : "L"));
      let best = null;
      for (let j=1; j<anchors.length; j++) for (let i=0; i<j; i++) {
        const [a,b] = [anchors[i],anchors[j]];
        const span = b.index-a.index;
        if (span < 8 || last-b.index > 40) continue;
        const slope = (b.price-a.price)/span;
        if ((rising ? slope : -slope)*span < averageRange * .45) continue;
        const level = index => a.price + slope*(index-a.index);
        const direction = rising ? 1 : -1;
        const residuals = opposite.filter(p=>p.index>=a.index).map(p=>({
          index:p.index, distance:direction*(p.price-level(p.index))
        })).filter(p=>p.distance>0);
        if (residuals.length < 2) continue;
        const maxOffset = Math.max(...residuals.map(p=>p.distance));
        const tolerance=Math.max(averageRange*.65,maxOffset*.10);
        const hits = residuals.filter(p=>p.distance>=maxOffset-tolerance);
        if (maxOffset < averageRange || hits.length<2 || hits.at(-1).index-hits[0].index<5) continue;
        const width = direction*maxOffset;
        const inChannel=data.slice(a.index).filter((bar,k)=>{
          const baseline=level(a.index+k), other=baseline+width;
          return bar.close>=Math.min(baseline,other)-tolerance && bar.close<=Math.max(baseline,other)+tolerance;
        }).length;
        if (inChannel/(last-a.index+1)<.88) continue;
        const score = hits.length*10+(last-a.index)*.2-(last-b.index)*.2;
        if (!best || score>best.score) {
          const end={time:data[last].time,index:last,price:level(last)};
          best={key,a,end,otherA:{...a,price:a.price+width},otherEnd:{...end,price:end.price+width},color:rising?COLORS.bull:COLORS.bear,score};
        }
      }
      if (best) result.push(best);
    }
    return result;
  }

  function alternate(points) {
    const result = [];

    for (const point of points) {
      const last = result[result.length - 1];

      if (!last || last.type !== point.type) {
        result.push(point);
        continue;
      }

      const moreExtreme =
        point.type === "H"
          ? point.price > last.price
          : point.price < last.price;

      if (moreExtreme) {
        result[result.length - 1] = point;
      }
    }

    return result;
  }

  function add(
    key,
    label,
    points,
    direction,
    confirmed = false
  ) {
    if (!enabled.has(key) || !points.length) return;

    const id = [
      key,
      label,
      ...points.map(p => String(p.time))
    ].join("|");

    if (findings.some(item => item.id === id)) return;

    findings.push({
      id,
      key,
      label,
      points,
      direction,
      confirmed: Boolean(confirmed)
    });
  }

  function detectDouble(points, data) {
    for (const type of ["H", "L"]) {
      const list = points.filter(p => p.type === type).slice(-10);

      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1];
        const b = list[i];

        const distance = b.index - a.index;

        if (distance < 5 || distance > 75) continue;

        const difference =
          Math.abs(a.price - b.price) /
          Math.max((a.price + b.price) / 2, 1e-12);

        if (difference > 0.008) continue;

        const between = data.slice(a.index + 1, b.index);

        if (!between.length) continue;

        const bearish = type === "H";

        const neckline = bearish
          ? Math.min(...between.map(x => x.low))
          : Math.max(...between.map(x => x.high));

        const depth =
          Math.abs(a.price - neckline) /
          Math.max(a.price, 1e-12);

        if (depth < 0.003) continue;

        // Confirmación solamente si existe ruptura
        // posterior al segundo extremo.
        const after = data.slice(b.index + 1);

        const confirmed = after.some(bar =>
          bearish
            ? bar.close < neckline
            : bar.close > neckline
        );

        add(
          bearish ? "doubletop" : "doublebottom",
          bearish ? "Doble techo" : "Doble suelo",
          [a, b],
          bearish ? "bear" : "bull",
          confirmed
        );
      }
    }
  }

  function detectWedges(points, data) {
    const ordered = alternate(points);
    for (let end = 6; end <= ordered.length; end++) {
      detectWedgeWindow(ordered.slice(end - 6, end), data);
    }
  }

  function detectWedgeWindow(points, data) {
    const highs = points.filter(p => p.type === "H");
    const lows = points.filter(p => p.type === "L");

    if (highs.length !== 3 || lows.length !== 3) return;

    const h = highs.slice(-3);
    const l = lows.slice(-3);

    const slopeH =
      (h[2].price - h[0].price) /
      Math.max(1, h[2].index - h[0].index);

    const slopeL =
      (l[2].price - l[0].price) /
      Math.max(1, l[2].index - l[0].index);

    const startIndex = Math.max(h[0].index, l[0].index);
    const endIndex = Math.max(h[2].index, l[2].index);
    function upperAt(index) {
      return h[2].price + slopeH * (index - h[2].index);
    }

    function lowerAt(index) {
      return l[2].price + slopeL * (index - l[2].index);
    }

    const firstWidth =
      upperAt(startIndex) - lowerAt(startIndex);

    const lastWidth =
      upperAt(endIndex) - lowerAt(endIndex);

    if (
      firstWidth <= 0 ||
      lastWidth <= 0 ||
      lastWidth >= firstWidth
    ) {
      return;
    }

    const descending =
      h[0].price > h[1].price &&
      h[1].price > h[2].price &&
      l[0].price > l[1].price &&
      l[1].price > l[2].price &&
      slopeH < slopeL &&
      slopeL < 0;

    const ascending =
      h[0].price < h[1].price &&
      h[1].price < h[2].price &&
      l[0].price < l[1].price &&
      l[1].price < l[2].price &&
      slopeH > 0 &&
      slopeL > slopeH;

    const used = [...h, ...l].sort(
      (a, b) => a.index - b.index
    );

    let breakout = 0;
    for(let index=endIndex+1;index<data.length;index++){
      const upper=upperAt(index), lower=lowerAt(index);
      if(upper<=lower)break;
      if(data[index].close>upper){breakout=1;break;}
      if(data[index].close<lower){breakout=-1;break;}
    }

    if (descending) {
      const confirmed = breakout===1;

      add(
        "fallingwedge",
        "Cuña descendente",
        used,
        "bull",
        confirmed
      );
    }

    if (ascending) {
      const confirmed = breakout===-1;

      add(
        "risingwedge",
        "Cuña ascendente",
        used,
        "bear",
        confirmed
      );
    }
  }

  function detectWaves(points) {
    const p = alternate(points).slice(-14);

    for (let i = 0; i <= p.length - 4; i++) {
      const q = p.slice(i, i + 4);

      const swings = [
        q[1].price - q[0].price,
        q[2].price - q[1].price,
        q[3].price - q[2].price
      ];

      const up =
        q[0].type === "L" &&
        q[1].type === "H" &&
        q[2].type === "L" &&
        q[3].type === "H" &&
        q[2].price > q[0].price &&
        q[3].price > q[1].price;

      const down =
        q[0].type === "H" &&
        q[1].type === "L" &&
        q[2].type === "H" &&
        q[3].type === "L" &&
        q[2].price < q[0].price &&
        q[3].price < q[1].price;

      if (up || down) {
        add(
          "impulses",
          "Posibles ondas 1 · 2 · 3",
          q,
          up ? "bull" : "bear",
          false
        );
      }

      const valid =
        Math.sign(swings[0]) === Math.sign(swings[2]) &&
        Math.sign(swings[0]) !== Math.sign(swings[1]) &&
        Math.abs(swings[1]) >= Math.abs(swings[0]) * 0.25;

      if (!valid || swings[0] === 0) continue;

      const direction = swings[2] > 0 ? "bull" : "bear";

      add(
        "abc",
        "Posible corrección ABC",
        q,
        direction,
        false
      );

      add(
        "zigzag",
        "Posible Zig-Zag",
        q,
        direction,
        false
      );

      const ratio = Math.abs(swings[1] / swings[0]);

      if (ratio >= 0.8 && ratio <= 1.2) {
        add(
          "flat",
          "Posible plana / Flat",
          q,
          direction,
          false
        );
      }
    }
  }

  function detectTriangles(points) {
    const p = alternate(points).slice(-12);

    for (let i = 0; i <= p.length - 6; i++) {
      const q = p.slice(i, i + 6);

      const h = q.filter(x => x.type === "H");
      const l = q.filter(x => x.type === "L");

      if (h.length !== 3 || l.length !== 3) continue;

      const upperDescending =
        h[0].price > h[1].price &&
        h[1].price > h[2].price;

      const lowerAscending =
        l[0].price < l[1].price &&
        l[1].price < l[2].price;

      if (!upperDescending || !lowerAscending) continue;

      const firstWidth = h[0].price - l[0].price;
      const lastWidth = h[2].price - l[2].price;

      if (
        firstWidth <= 0 ||
        lastWidth <= 0 ||
        lastWidth >= firstWidth
      ) {
        continue;
      }

      add(
        "abcde",
        "Posible triángulo ABCDE",
        q.slice(1),
        "neutral",
        false
      );
    }
  }


  // Educational scenario only. Never add projected anchors to findings/signals.
  function estimateTriangle(points, data) {
    const p = alternate(points);
    const last = data.length - 1;
    function model(prefix) {
      const [o,a,b,c] = prefix;
      if (!c || o.type !== b.type || a.type !== c.type || o.type === a.type) return null;
      if (!(o.index < a.index && a.index < b.index && b.index < c.index)) return null;
      const h = o.type === "H" ? [o,b] : [a,c];
      const l = o.type === "L" ? [o,b] : [a,c];
      const hs = (h[1].price-h[0].price)/(h[1].index-h[0].index);
      const ls = (l[1].price-l[0].price)/(l[1].index-l[0].index);
      if (!(hs < 0 && ls > 0)) return null;
      const high = x => h[1].price + hs*(x-h[1].index);
      const low = x => l[1].price + ls*(x-l[1].index);
      const width = x => high(x)-low(x);
      const apex = c.index + width(c.index)/(ls-hs);
      if (!(width(c.index)>0 && apex>last+1)) return null;
      return {high,low,width,apex};
    }
    // Prefer four fresh pivots; use an existing D only if it touched its boundary.
    for (const count of [5,4]) {
      const q = p.slice(-count);
      if (q.length !== count) continue;
      const [o,a,b,c,d] = q;
      const m = model(q);
      if (!m) continue;
      const onD = c.type==="L" ? m.high : m.low;
      if (d && (d.type===c.type || Math.abs(d.price-onD(d.index))>m.width(d.index)*.25)) continue;
      const gap = Math.min(10,Math.max(2,Math.round((c.index-o.index)/3)));
      const end = Math.min(Math.ceil(m.apex)-1,c.index+gap*3,last+18);
      const first = Math.max(last+1,(d||c).index+Math.ceil(gap/2));
      const second = Math.min(end,first+gap);
      if (first>end || (!d && second<=first)) continue;
      let broken=false;
      for(let i=c.index+1;i<=last;i++){
        const close=Number(data[i].close), tol=m.width(i)*.05;
        if (close>m.high(i)+tol || close<m.low(i)-tol) { broken=true; break; }
      }
      if(broken) continue;
      function zone(name,index,type){
        const edge=type==="H"?m.high(index):m.low(index);
        const inside=edge+(type==="H"?-1:1)*m.width(index)*.15;
        return {name,index,type,price:(edge+inside)/2,low:Math.min(edge,inside),high:Math.max(edge,inside)};
      }
      return { observed:d?[a,b,c,d]:[a,b,c], targets:d?[zone("E",first,c.type)]:[zone("D",first,o.type),zone("E",second,c.type)] };
    }
    return null;
  }

  let projection = null;
  let shownProjection = null;
  function revealProjection(force) {
    if(!projection||!chart||document.documentElement?.dataset?.clComparePanel)return;
    const ts=chart.timeScale(), range=ts.getVisibleLogicalRange?.();
    const data=rows(), last=data.length-1;
    const target=data.findIndex(x=>unixTime(x.time)===unixTime(projection.observed.at(-1).time));
    if(!range||last<1||target<0||(!force&&range.to<last-1))return;
    const key=projection.observed.map(x=>x.time).join("|");
    if(!force&&shownProjection===key)return;
    // Include the whole scenario on narrow screens; preserve history when there is room.
    const right=projection.targets.at(-1).index+3;
    const left=Math.max(-1,Math.min(target-5,right-(range.to-range.from)));
    if (right>range.to || target<range.from) ts.setVisibleLogicalRange?.({from:left,to:right});
    shownProjection=key;
  }

  function paintProjection(ctx,indexByTime){
    if(!projection)return;
    const color="#c7a3ff", past=projection.observed;
    const observed=past.map(p=>coordinate(p,indexByTime));
    // Map a projected logical slot beyond the last real candle without fabricating candle data.
    const base=indexByTime.get(String(unixTime(past.at(-1).time)));
    if(base===undefined||observed.some(p=>!p))return;
    for(let i=1;i<observed.length;i++)line(ctx,observed[i-1],observed[i],color,false,1.5);
    observed.forEach((p,i)=>label(ctx,"ABCD"[i],p,color,past[i].type==="H"));
    let prev=observed.at(-1);
    for(const z of projection.targets){
      const x=chart.timeScale().logicalToCoordinate(base+z.index-past.at(-1).index);
      const y=candle.priceToCoordinate(z.price), y1=candle.priceToCoordinate(z.high), y2=candle.priceToCoordinate(z.low);
      if(![x,y,y1,y2].every(Number.isFinite))break;
      const point={x,y};
      line(ctx,prev,point,color,true,1.8);
      ctx.save();
      ctx.fillStyle=color;ctx.globalAlpha=.25;
      ctx.fillRect(x-5,Math.min(y1,y2)-2,10,Math.max(4,Math.abs(y2-y1)+4));
      ctx.restore();
      label(ctx,z.name,point,color,z.type==="H");
      prev=point;
    }
  }

  function detectDivergences(points, data) {
    const values = rsi(data.map(x => Number(x.close)));

    for (const type of ["H", "L"]) {
      const list = points.filter(p => p.type === type).slice(-12);

      for (let i = 1; i < list.length; i++) {
        const a = list[i - 1];
        const b = list[i];

        const ra = values[a.index];
        const rb = values[b.index];

        if (!Number.isFinite(ra) || !Number.isFinite(rb)) {
          continue;
        }

        const bearish =
          type === "H" &&
          b.price > a.price &&
          rb < ra - 2;

        const bullish =
          type === "L" &&
          b.price < a.price &&
          rb > ra + 2;

        if (!bearish && !bullish) continue;

        add(
          "divergences",
          bullish
            ? "Divergencia alcista RSI"
            : "Divergencia bajista RSI",
          [a, b],
          bullish ? "bull" : "bear",
          false
        );
      }
    }
  }

  function detectHeadShoulders(points) {
    const p = alternate(points).slice(-16);

    for (let i = 0; i <= p.length - 5; i++) {
      const q = p.slice(i, i + 5);

      for (const inverse of [false, true]) {
        const outer = inverse ? "L" : "H";
        const inner = inverse ? "H" : "L";

        if (
          q[0].type !== outer ||
          q[1].type !== inner ||
          q[2].type !== outer ||
          q[3].type !== inner ||
          q[4].type !== outer
        ) {
          continue;
        }

        const head = inverse
          ? q[2].price < Math.min(q[0].price, q[4].price)
          : q[2].price > Math.max(q[0].price, q[4].price);

        const shoulders =
          Math.abs(q[0].price - q[4].price) /
          Math.max(Math.abs(q[2].price), 1e-12) < 0.025;

        if (!head || !shoulders) continue;

        add(
          inverse ? "inversehs" : "headshoulders",
          inverse ? "Posible HCH invertido" : "Posible HCH",
          q,
          inverse ? "bull" : "bear",
          false
        );
      }
    }
  }

  function detectTriple(points) {
    for (const type of ["H", "L"]) {
      const p = points.filter(x => x.type === type).slice(-12);

      for (let i = 2; i < p.length; i++) {
        const q = p.slice(i - 2, i + 1);

        const max = Math.max(...q.map(x => x.price));
        const min = Math.min(...q.map(x => x.price));

        if ((max - min) / Math.max(max, 1e-12) > 0.008) {
          continue;
        }

        add(
          "triple",
          type === "H"
            ? "Posible triple techo"
            : "Posible triple suelo",
          q,
          type === "H" ? "bear" : "bull",
          false
        );
      }
    }
  }

  function detectAccumulation(data) {
    if (data.length < 24) return;

    const quantile = (values, fraction) => {
      const sorted = values.slice().sort((a, b) => a - b);
      return sorted[Math.floor((sorted.length - 1) * fraction)];
    };
    const spaced = touches => touches.some((point, index) =>
      touches.slice(index + 1).some(other => other.index - point.index >= 4)
    );
    let best = null;

    // Revisa varios tamaños para no perder una base por una sola mecha extrema.
    for (const length of [24, 30, 36, 42, 48]) {
      if (length > data.length) continue;
      const first = data.length - length;
      const sample = data.slice(first);
      const floor = quantile(sample.map(bar => bar.low), 0.15);
      const ceiling = quantile(sample.map(bar => bar.high), 0.85);
      const width = ceiling - floor;
      const middle = (ceiling + floor) / 2;
      if (!(middle > 0) || width <= 0 || width / middle > 0.055) continue;

      const tolerance = width * 0.20;
      const floorTouches = sample
        .map((bar, offset) => ({bar, index:first + offset}))
        .filter(({bar}) => bar.low <= floor + tolerance);
      const ceilingTouches = sample
        .map((bar, offset) => ({bar, index:first + offset}))
        .filter(({bar}) => bar.high >= ceiling - tolerance);
      if (floorTouches.length < 3 || ceilingTouches.length < 3 ||
          !spaced(floorTouches) || !spaced(ceilingTouches)) continue;

      const score = Math.min(floorTouches.length, ceilingTouches.length) * 10 +
        floorTouches.length + ceilingTouches.length - length * 0.01;
      if (!best || score > best.score) {
        best = {first, sample, floor, ceiling, score};
      }
    }

    if (!best) return;
    const end = best.sample.at(-1);
    add("accumulation", "Posible zona de acumulación", [
      {index:best.first, time:best.sample[0].time, price:best.ceiling,
        top:best.ceiling, bottom:best.floor, endTime:end.time},
      {index:data.length - 1, time:end.time, price:best.floor}
    ], "neutral", false);
  }

  function detectSqueeze(data) {
    if (data.length < 45) return;

    const closes = data.map(x => Number(x.close));
    const basis = sma(closes, 20);

    const i = data.length - 1;
    const mean = basis[i];

    if (!Number.isFinite(mean)) return;

    const sample = closes.slice(i - 19, i + 1);

    const variance = sample.reduce(
      (sum, value) => sum + (value - mean) ** 2,
      0
    ) / 20;

    const deviation = Math.sqrt(variance);

    const trueRanges = data.map((bar, j) => {
      if (j === 0) return bar.high - bar.low;

      return Math.max(
        bar.high - bar.low,
        Math.abs(bar.high - data[j - 1].close),
        Math.abs(bar.low - data[j - 1].close)
      );
    });

    const atr = sma(trueRanges, 20)[i];

    if (!Number.isFinite(atr) || atr <= 0) return;

    // Aproximación simplificada; no equivale
    // al Squeeze Momentum completo de TradingView.
    if (4 * deviation >= 3 * atr) return;

    add(
      "squeeze",
      "Compresión Squeeze · sin ruptura",
      [{
        index: i,
        time: data[i].time,
        price: data[i].close
      }],
      "neutral",
      false
    );
  }

  function detectOrderBlocks(data) {
    if (data.length < 25) return;

    for (
      let i = 20;
      i < data.length - 1;
      i++
    ) {
      const previous = data.slice(i - 15, i);
      const bar = data[i];
      const next = data[i + 1];

      const average = previous.reduce(
        (sum, x) => sum + (Number(x.volume) || 0),
        0
      ) / previous.length;

      if (
        average <= 0 ||
        (Number(next.volume) || 0) < average * 1.5
      ) {
        continue;
      }

      const bullish =
        bar.close < bar.open &&
        next.close > next.open &&
        next.close > bar.high;

      const bearish =
        bar.close > bar.open &&
        next.close < next.open &&
        next.close < bar.low;

      if (!bullish && !bearish) continue;

      const brokenAt=data.slice(i+2).find(x=>bullish?x.close<bar.low:x.close>bar.high);
      const structureBreak=bullish
        ? next.close>Math.max(...previous.map(x=>x.high))
        : next.close<Math.min(...previous.map(x=>x.low));
      const typicalRange=previous.reduce((sum,x)=>sum+(x.high-x.low),0)/previous.length;
      const impulseRatio=typicalRange>0?Math.abs(next.close-next.open)/typicalRange:0;
      const volumeRatio=Number(next.volume)/average;
      add(
        "orderblocks",
        bullish
          ? "Posible bloque comprador"
          : "Posible bloque vendedor",
        [{
          index: i,
          time: bar.time,
          price: (bar.high + bar.low) / 2,
          top:bar.high,bottom:bar.low,
          endTime:brokenAt?.time??data.at(-1).time,broken:Boolean(brokenAt),structureBreak,impulseRatio,volumeRatio
        }],
        bullish ? "bull" : "bear",
        false
      );
    }
  }

  function updateStatus(message) {
    const element = $("patternStatus");

    if (element) element.textContent = message;
  }

  function analyze() {
    findings = [];
    projection = null;

    const data = closedRows();
    obWindow=orderBlockWindow(data);
    const trendPoints = (enabled.has("trendlines") || enabled.has("risingchannel") || enabled.has("fallingchannel")) && data.length >= 7
      ? pivots(data.slice(-127)).map(point => ({
          ...point,
          index: point.index + Math.max(0, data.length - 127)
        }))
      : [];
    trendlines = enabled.has("trendlines") ? automaticTrendlines(trendPoints, data, trendLimit) : [];
    channels = automaticChannels(trendPoints, data);

    if (data.length < 65) {
      updateStatus(
        "Esperando al menos sesenta y cinco velas cerradas."
      );

      renderPanel();
      redraw();
      publish();
      return [];
    }

    const points = pivots(data);
    if(enabled.has('abcde')) projection=estimateTriangle(points,data);
    else shownProjection=null;

    detectDouble(points, data);
    detectWedges(points, data);
    detectWaves(points);
    detectTriangles(points);
    detectDivergences(points, data);
    detectHeadShoulders(points);
    detectTriple(points);
    detectSqueeze(data);
    detectAccumulation(data);
    detectOrderBlocks(data);

    findings.sort((a, b) => {
      const aIndex = a.points.at(-1)?.index ?? -1;
      const bIndex = b.points.at(-1)?.index ?? -1;

      return bIndex - aIndex;
    });

    let otherCount=0;
    findings=findings.filter(item=>item.key==="fallingwedge"||item.key==="risingwedge"||item.key==="orderblocks"||item.key==="accumulation"||otherCount++<35);

    const confirmed = findings.filter(
      finding => finding.confirmed
    ).length;

    const trendCount = (enabled.has("trendlines") ? trendlines.length : 0) + channels.length;
    updateStatus(
      findings.length || trendCount
        ? `${findings.length + trendCount} estructuras detectadas · ${confirmed} con confirmación básica.`
        : "Sin estructuras detectadas con los filtros actuales."
    );

    renderPanel();
    revealProjection(false);
    redraw();
    publish();

    return getFindings();
  }

  function getFindings() {
    return findings.map(finding => ({
      key: finding.key,
      label: finding.label,
      direction: finding.direction,
      confirmed: finding.confirmed,
      points: finding.points.map(point => ({ ...point }))
    }));
  }

  function displayedFindings() {
    const displayed = [];
    const used = new Set();

    for (const finding of findings) {
      if(finding.key==="orderblocks")continue;
      if(finding.key==="fallingwedge"||finding.key==="risingwedge"||finding.key==="accumulation"){
        displayed.push(finding);
        continue;
      }
      if(used.size>=4)continue;
      const group = ["abc", "zigzag", "flat"].includes(
        finding.key
      )
        ? "correction"
        : finding.key;

      if (used.has(group)) continue;

      used.add(group);
      displayed.push(finding);
    }
    displayed.push(...selectOrderBlocks(findings.filter(x=>x.key==="orderblocks"),obWindow,obDisplay));
    return displayed;
  }

  function publish() {
    window.dispatchEvent(
      new CustomEvent(
        "cryptolexuz:patterns-updated",
        {
          detail: {
            findings: getFindings(),
            displayedDivergence: displayedFindings().find(finding => finding.key === 'divergences') ?? null
          }
        }
      )
    );
  }

  function redraw() {
    if (frame) return;

    frame = requestAnimationFrame(() => {
      frame = 0;
      paint();
    });
  }

  function coordinate(point, indexByTime) {
    if (!chart || !candle) return null;

    const index = indexByTime.get(
      String(unixTime(point.time))
    );

    if (index === undefined) return null;

    let x = null;
    let y = null;

    try {
      x = chart.timeScale().logicalToCoordinate(index);
      y = candle.priceToCoordinate(point.price);
    } catch {
      return null;
    }

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }

    return { x, y };
  }

  function line(ctx, a, b, color, dashed = false, width = 1.5) {
    if (!a || !b) return;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dashed ? [5, 4] : []);

    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.restore();
  }

  function label(ctx, text, point, color, above = true) {
    if (!point) return;

    ctx.save();
    ctx.font = "bold 11px system-ui";

    const textWidth = ctx.measureText(text).width;

    const x = Math.max(
      4,
      Math.min(
        ctx.canvas.clientWidth - textWidth - 8,
        point.x - textWidth / 2
      )
    );

    const y = above ? point.y - 12 : point.y + 18;

    ctx.fillStyle = "rgba(0,0,0,.9)";
    ctx.fillRect(x - 3, y - 12, textWidth + 6, 16);

    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawWedge(ctx, finding, indexByTime) {
    const highs = finding.points.filter(p => p.type === "H");
    const lows = finding.points.filter(p => p.type === "L");

    if (highs.length < 2 || lows.length < 2) return;

    const descending=finding.key==="fallingwedge";
    const color=descending?"#54e9ca":"#ffad61";
    const upper=highs.map(point=>coordinate(point,indexByTime));
    const lower=lows.map(point=>coordinate(point,indexByTime));
    const polygon=[upper[0],upper.at(-1),lower.at(-1),lower[0]];
    if(polygon.some(point=>!point))return;

    ctx.save();
    ctx.fillStyle=color;
    ctx.globalAlpha=.10;
    ctx.beginPath();
    polygon.forEach((point,index)=>index?ctx.lineTo(point.x,point.y):ctx.moveTo(point.x,point.y));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha=1;
    line(ctx,polygon[0],polygon[1],color,!finding.confirmed,2);
    line(ctx,polygon[3],polygon[2],color,!finding.confirmed,2);
    ctx.globalAlpha=.78;
    ctx.fillStyle=color;
    ctx.font="bold 11px system-ui";
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    const x=polygon.reduce((total,point)=>total+point.x,0)/4;
    const y=polygon.reduce((total,point)=>total+point.y,0)/4;
    const width=Math.min(polygon[1].x,polygon[2].x)-Math.max(polygon[0].x,polygon[3].x);
    if(width>30)ctx.fillText(descending?"Descendente":"Ascendente",x,y,width);
    ctx.restore();
  }

  function drawFinding(ctx, finding, indexByTime) {
    const color = COLORS[finding.direction] || COLORS.neutral;

    if (
      finding.key === "fallingwedge" ||
      finding.key === "risingwedge"
    ) {
      drawWedge(ctx, finding, indexByTime);
      return;
    }

    if(finding.key==="accumulation"){
      const zone=finding.points[0];
      const start=coordinate({time:zone.time,price:zone.top},indexByTime);
      const end=coordinate({time:zone.endTime,price:zone.bottom},indexByTime);
      if(!start||!end)return;
      const left=Math.min(start.x,end.x),top=Math.min(start.y,end.y);
      const width=Math.max(2,Math.abs(end.x-start.x)),height=Math.max(2,Math.abs(end.y-start.y));
      ctx.save();
      ctx.fillStyle="#bb52ff";ctx.globalAlpha=.14;ctx.fillRect(left,top,width,height);
      ctx.strokeStyle="#bb52ff";ctx.globalAlpha=.7;ctx.strokeRect(left,top,width,height);
      if(width>50&&height>16){ctx.font="bold 10px system-ui";ctx.fillStyle="#ead2ff";ctx.globalAlpha=.9;ctx.fillText("ACUMULACIÓN",left+5,top+12);}
      ctx.restore();
      return;
    }

    if(finding.key==="orderblocks"){
      const zone=finding.points[0];
      const start=coordinate({time:zone.time,price:zone.top},indexByTime);
      const end=coordinate({time:zone.endTime,price:zone.bottom},indexByTime);
      if(!start||!end)return;
      const width=Math.max(2,end.x-start.x),height=Math.max(2,end.y-start.y);
      ctx.save();
      const bull=finding.direction==="bull";
      const obColor=zone.broken?"#b6bac5":bull?obDisplay.bullColor:obDisplay.bearColor;
      const center=coordinate({time:zone.time,price:(zone.top+zone.bottom)/2},indexByTime);
      const strong=obDisplay.opacity/100;
      const light=strong*.48;
      const half=Math.max(0,Math.min(height,center?center.y-start.y:height/2));
      ctx.fillStyle=obColor;
      ctx.globalAlpha=bull?light:strong;
      ctx.fillRect(start.x,start.y,width,half);
      ctx.globalAlpha=bull?strong:light;
      ctx.fillRect(start.x,start.y+half,width,height-half);
      ctx.strokeStyle=obColor;
      ctx.globalAlpha=Math.min(1,strong*1.65);
      ctx.strokeRect(start.x,start.y,width,height);
      if(width>=35&&height>=13){
        ctx.font="bold 10px system-ui";
        ctx.fillText("OB",start.x+4,start.y+10);
      }
      ctx.restore();
      return;
    }
    if(finding.key==="squeeze")return;

    const points = finding.points.map(
      point => coordinate(point, indexByTime)
    );

    if (points.some(point => !point)) return;

    const wave = [
      "impulses",
      "abc",
      "zigzag",
      "flat",
      "abcde"
    ].includes(finding.key);

    for (let i = 1; i < points.length; i++) {
      line(
        ctx,
        points[i - 1],
        points[i],
        color,
        !finding.confirmed,
        wave ? 1.6 : 1.3
      );
    }

    if (!wave) return;

    const labels =
      finding.key === "impulses"
        ? ["", "1", "2", "3"]
        : finding.key === "abcde"
          ? ["A", "B", "C", "D", "E"]
          : ["", "A", "B", "C"];

    points.forEach((point, i) => {
      if (!labels[i]) return;

      label(
        ctx,
        labels[i],
        point,
        color,
        finding.points[i].type === "H"
      );
    });
  }

  function paint() {
    if (!canvas || !chart || !candle) return;

    const rect = canvas.getBoundingClientRect();

    if (!rect.width || !rect.height) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);

    const width = Math.round(rect.width * ratio);
    const height = Math.round(rect.height * ratio);

    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext("2d");

    if (!ctx) return;

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const data = rows();

    if (!data.length) return;

    const indexByTime = new Map(
      data.map((bar, index) => [
        String(unixTime(bar.time)),
        index
      ])
    );

    const displayed = displayedFindings();

    ctx.save();
    ctx.beginPath();
    const paneWidth=Math.max(0,rect.width-(chart.priceScale("right").width?.()||65));
    ctx.rect(0, 0, paneWidth, rect.height);
    ctx.clip();

    if (enabled.has("trendlines")) {
      for (const { a, b, color } of trendlines) {
        const from = coordinate(a, indexByTime);
        const anchor = coordinate(b, indexByTime);
        if (!from || !anchor || anchor.x <= from.x) continue;
        const endX = Math.max(anchor.x, Math.min(paneWidth, chart.timeScale().logicalToCoordinate(data.length - 1) ?? anchor.x));
        const endY = anchor.y + (anchor.y - from.y) * (endX - anchor.x) / (anchor.x - from.x);
        line(ctx, from, { x: endX, y: endY }, color, false, 2);
      }
    }

    for (const channel of channels) {
      if (!enabled.has(channel.key)) continue;
      const [a,b,c,d]=[channel.a,channel.end,channel.otherEnd,channel.otherA].map(p=>coordinate(p,indexByTime));
      if (!a||!b||!c||!d||b.x<=a.x) continue;
      ctx.save();
      ctx.globalAlpha=.10;
      ctx.fillStyle=channel.color;
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.fill();
      ctx.restore();
      line(ctx,a,b,channel.color,false,2);
      line(ctx,d,c,channel.color,false,2);
    }

    displayed.reverse().forEach(finding => {
      drawFinding(ctx, finding, indexByTime);
    });

    paintProjection(ctx,indexByTime);
    ctx.restore();
  }

  function renderPanel() {
    const area = $("chartSection");

    if (!area) return;

    let panel = $("clPatternResults");

    if (!panel) {
      panel = document.createElement("section");
      panel.id = "clPatternResults";

      panel.style.cssText = [
        "margin:14px 0",
        "padding:13px",
        "background:#101a32",
        "border:1px solid #35416e",
        "border-radius:12px",
        "color:#dce6ff"
      ].join(";");

      const title = document.createElement("h3");
      title.textContent = "Patrones detectados";
      title.style.cssText = "font-size:15px;margin:0 0 9px";

      const body = document.createElement("div");
      body.id = "clPatternResultsBody";

      panel.append(title, body);
      area.appendChild(panel);
    }

    const body = $("clPatternResultsBody");

    if (!body) return;

    body.replaceChildren();
    if(enabled.has("abcde")){
      const note=document.createElement("p");
      note.style.cssText="font-size:12px;color:#c7a3ff;margin:0 0 9px";
      note.textContent=projection
        ? "Proyección Macumba · escenario, no señal. El tramo punteado todavía no ocurrió."
        : "Proyección Macumba activa · sin triángulo en formación que cumpla el filtro.";
      body.appendChild(note);
      if(!findings.length)return;
    }

    if (!findings.length) {
      const note = document.createElement("p");

      note.textContent =
        "Sin patrones activos detectados. Activa los filtros desde el menú.";

      note.style.cssText = "font-size:12px;color:#aebcdd";

      body.appendChild(note);
      return;
    }

    for (const finding of findings.slice(0, 8)) {
      const item = document.createElement("div");

      item.style.cssText = [
        "padding:9px 0",
        "border-bottom:1px solid #293754",
        "font-size:12px",
        "line-height:1.5"
      ].join(";");

      const direction =
        finding.direction === "bull"
          ? "Alcista"
          : finding.direction === "bear"
            ? "Bajista"
            : "Neutral";

      item.textContent = [
        finding.label,
        direction,
        finding.confirmed
          ? "Confirmación básica"
          : "En observación"
      ].join(" · ");

      body.appendChild(item);
    }
  }

  function setupButtons() {
    const menu=$("clWedgeMode");
    if(menu){
      const falling=enabled.has("fallingwedge"),rising=enabled.has("risingwedge");
      menu.value=falling&&rising?"both":falling?"fallingwedge":rising?"risingwedge":"";
      menu.disabled=false;
    }
    document.querySelectorAll("[data-pattern]").forEach(
      button => {
        const key = button.dataset.pattern;

        if (!NAMES[key]) return;

        const available = key !== "diagonal";

        button.disabled = !available;

        button.classList.toggle("active", enabled.has(key));

        button.setAttribute(
          "aria-pressed",
          String(enabled.has(key))
        );
      }
    );
  }

  function mountOrderBlockSettings(target) {
    const template=$("clObSettingsTemplate");
    if(!target||!template?.content)return false;
    const obControls=template.content.firstElementChild.cloneNode(true);
    target.append(obControls);
    const field=id=>obControls.querySelector("#"+id);
    {
      const above=field("clObAbove"),below=field("clObBelow"),broken=field("clObBroken");
      const bullColor=field("clObBullColor"),bearColor=field("clObBearColor"),opacity=field("clObOpacity"),opacityValue=field("clObOpacityValue");
      const sync=()=>{
        above.value=obDisplay.above;below.value=obDisplay.below;broken.value=obDisplay.broken;
        bullColor.value=obDisplay.bullColor;bearColor.value=obDisplay.bearColor;opacity.value=obDisplay.opacity;
        opacityValue.textContent=obDisplay.opacity+"%";
      };
      sync();
      const apply=()=>{
        obDisplay=obPrefs({above:above.value,below:below.value,broken:broken.value,bullColor:bullColor.value,bearColor:bearColor.value,opacity:opacity.value});
        sync();
        try{CLPanelPrefs.setItem(OB_STORE,JSON.stringify(obDisplay));}catch{}
        redraw();
      };
      obControls.addEventListener("change",apply);
      opacity.addEventListener("input",apply);
      bullColor.addEventListener("input",apply);
      bearColor.addEventListener("input",apply);
    }
    return true;
  }

  function buildUI() {
    if (initialized) return;

    const area = $("priceChartArea");

    if (!area) return;

    initialized = true;
    area.style.position = "relative";

    canvas =
      $("patternsCanvas") ||
      document.createElement("canvas");

    canvas.id = "patternsCanvas";

    canvas.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "z-index:7",
      "pointer-events:none"
    ].join(";");

    if (canvas.parentElement !== area) {
      area.appendChild(canvas);
    }

    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(redraw);
      resizeObserver.observe(area);
    }

    $("clWedgeMode")?.addEventListener("change",event=>{
      const mode=event.target.value;
      for(const type of ["fallingwedge","risingwedge"]){
        if(mode==="both"||mode===type)enabled.add(type);
        else enabled.delete(type);
      }
      save();
      setupButtons();
      analyze();
    });
    window.addEventListener("resize", redraw);

    document.addEventListener("click", event => {
      const button = event.target.closest?.("[data-pattern]");

      if (!button || button.disabled) return;

      const key = button.dataset.pattern;

      if (!NAMES[key] || key === "diagonal") return;

      if (enabled.has(key)) {
        enabled.delete(key);
      } else {
        enabled.add(key);
      }

      save();
      setupButtons();
      analyze();
      if(key==='abcde'&&enabled.has(key))revealProjection(true);
    });

    for (const id of [
      "symbol",
      "interval",
      "exchange",
      "market"
    ]) {
      $(id)?.addEventListener("change", () => {
        findings = [];
        trendlines = [];
        channels = [];
        redraw();
        renderPanel();

        updateStatus(
          "Cambiando mercado. Esperando velas cerradas."
        );
      });
    }

    setupButtons();

    updateStatus(
      "Motor preparado. Esperando conexión con las velas."
    );
  }

  function attach(newChart, newCandle, options = {}) {
    if (!newChart || !newCandle) return;

    if (
      subscribedChart &&
      subscribedChart !== newChart
    ) {
      try {
        subscribedChart.timeScale()
          .unsubscribeVisibleLogicalRangeChange(redraw);
      } catch (_) {}

      subscribedChart = null;
    }

    chart = newChart;
    candle = newCandle;

    if (typeof options.getRows === "function") {
      getRows = options.getRows;
    }

    if (typeof options.getSelection === "function") {
      getSelection = options.getSelection;
    }

    buildUI();

    if (subscribedChart !== newChart) {
      try {
        chart.timeScale()
          .subscribeVisibleLogicalRangeChange(redraw);

        subscribedChart = newChart;
      } catch (error) {
        console.warn("Patrones: suscripción", error);
      }
    }

    analyze();
  }

  function attachFromGlobal() {
    const api = window.CryptolexuzChart;

    if (!api) return false;

    const newChart = api.chart || api.chartApi;
    const newCandle = api.candle || api.candleSeries;

    if (!newChart || !newCandle) return false;

    attach(newChart, newCandle, {
      getRows:
        typeof api.getRows === "function"
          ? api.getRows
          : api.getCandles,

      getSelection: api.getSelection
    });

    return true;
  }

  load();

  window.CryptolexuzPatterns = {
    version: "11",
    mountOrderBlockSettings,
    getProjection: () => projection && JSON.parse(JSON.stringify(projection)),
    attach,
    analyze,
    redraw,
    getFindings,
    getTrendStructures: () => ({directrices:trendlines.map(x=>({...x,a:{...x.a},b:{...x.b}})),canales:channels.map(x=>({...x,a:{...x.a},end:{...x.end},otherA:{...x.otherA},otherEnd:{...x.otherEnd}}))}),
    getEnabled: () => [...enabled],
    getTrendLimit: () => trendLimit,
    setTrendLimit(value) {
      const next=normalizeTrendLimit(value);
      if(next===trendLimit)return trendLimit;
      trendLimit=next;
      try { CLPanelPrefs.setItem(TREND_LIMIT_STORE,String(trendLimit)); } catch {}
      analyze();
      return trendLimit;
    },

    setEnabled(key, value) {
      if (!NAMES[key] || key === "diagonal") {
        return false;
      }

      if (value) enabled.add(key);
      else enabled.delete(key);

      save();
      setupButtons();
      analyze();

      return true;
    }
  };

  window.addEventListener(
    "cryptolexuz:chart-ready",
    event => {
      const detail = event.detail || {};

      const newChart = detail.chart || detail.chartApi;
      const newCandle = detail.candle || detail.candleSeries;

      if (newChart && newCandle) {
        attach(newChart, newCandle, {
          getRows: detail.getRows,
          getSelection: detail.getSelection
        });
      } else {
        attachFromGlobal();
      }
    }
  );

  window.addEventListener(
    "cryptolexuz:candles-updated",
    event => {
      if (Array.isArray(event.detail?.rows)) {
        const data = event.detail.rows;
        getRows = () => data;
      }

      analyze();
    }
  );

  window.addEventListener(
    "cryptolexuz:screen-change",
    redraw
  );

  if (document.readyState === "loading") {
    document.addEventListener(
      "DOMContentLoaded",
      () => {
        buildUI();
        attachFromGlobal();
      },
      { once: true }
    );
  } else {
    buildUI();
    attachFromGlobal();
  }

  console.info(
    "CRYPTOLEXUZ PRO — Patterns V3 cargado"
  );
})();
