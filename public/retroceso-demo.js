/* CRYPTOLEXUZ: prueba informativa, independiente del escáner principal. */
(() => {
  'use strict';
  const sec = {'1m':60,'5m':300,'15m':900,'1h':3600,'4h':14400,'1d':86400,'1w':604800};
  const assets = ['BTC-USDT','ETH-USDT'];
  const tail = (data, tf, at) => {
    const rows = data[tf] || [];
    let a = 0, b = rows.length;
    while (a < b) {
      const m = (a+b) >>> 1;
      if (rows[m].time + sec[tf] <= at) a = m+1; else b = m;
    }
    return a;
  };
  const before = (data, tf, at, n) => {
    const i = tail(data,tf,at);
    return (data[tf] || []).slice(Math.max(0,i-n),i);
  };
  const band = (rows, key, fn) => fn(...rows.map(c=>c[key]));
  const mean = rows => rows.reduce((sum,c)=>sum+c.close,0)/rows.length;
  const bias = rows => Math.sign(mean(rows.slice(3))-mean(rows.slice(0,3)));
  const fresh = (c,tf,at) => Boolean(c && c.time+sec[tf]<=at && at-c.time-sec[tf]<sec[tf]);
  const consecutive = (rows,tf) => rows.every((c,i)=>!i || c.time-rows[i-1].time===sec[tf]);

  // at = instant of the M5 candle close. Never use a forming candle.
  function evaluate(data, at) {
    const five = before(data,'5m',at,3);
    const fifteen = before(data,'15m',at,13);
    const last = five.at(-1);
    if (five.length<3 || fifteen.length<13 || !fresh(last,'5m',at) || !fresh(fifteen.at(-1),'15m',at) ||
        !consecutive(five,'5m') || !consecutive(fifteen,'15m')) return {state:'Esperando velas completas'};
    let near = false, swept = false, retested = false, context = false;
    for (let i=fifteen.length-1; i>=8; i--) {
      const probe = fifteen[i], t = probe.time;
      const hour = before(data,'1h',t,6), four = before(data,'4h',t,6);
      const daily = before(data,'1d',t,5), weekly = before(data,'1w',t,4);
      if (hour.length<6 || four.length<6 || daily.length<5 || weekly.length<4 ||
          !fresh(hour.at(-1),'1h',t) || !fresh(four.at(-1),'4h',t) ||
          !fresh(daily.at(-1),'1d',t) || !fresh(weekly.at(-1),'1w',t) ||
          !consecutive(hour,'1h') || !consecutive(four,'4h')) continue;
      context = true;
      const side = bias(hour);
      if (!side || side!==bias(four)) continue;
      const prior = fifteen.slice(i-8,i);
      const edge = side===1?'low':'high', swing = side===1?Math.min:Math.max;
      const level = band(prior,edge,swing);
      const typical = prior.reduce((sum,c)=>sum+c.high-c.low,0)/prior.length;
      if (!(typical>0)) continue;
      const levels = [band(daily,edge,swing),band(weekly,edge,swing)];
      if (!levels.some(p=>Math.abs(level-p)<=typical && Math.abs(probe[edge]-p)<=2*typical)) continue;
      near = true;
      if (side*(probe[edge]-level)>=0 || side*(probe.close-level)<=0) continue;
      swept = true;
      const after = before(data,'5m',at,20).filter(c=>c.time>=t+900);
      if (!after.length || after[0].time!==t+900 || !consecutive(after,'5m')) continue;
      if (after.some(c=>side*(c[edge]-probe[edge])<=0)) continue;
      const j = after.findIndex(c=>side*(c[edge]-level)<=typical*0.25 && side*(c.close-level)>0);
      if (j<0) continue;
      retested = true;
      const k=after.findIndex((c,index)=>index>j && side*(c.close-after[index-1][side===1?'high':'low'])>0);
      if (k<0 || after[k].time!==last.time || at-last.time!==300) continue;
      const stopLoss = probe[edge]-side*typical*0.1, risk=side*(last.close-stopLoss);
      if (!(risk>0 && risk<=3*typical && stopLoss>0)) continue;
      return {state:'Entrada demo confirmada',direction:side===1?'LONG':'SHORT',time:at,
        entryPrice:last.close,stopLoss,level,sweepTime:t+900,
        retestTime:after[j].time+300,tp1:last.close+side*risk*1.5};
    }
    return {state:retested?'Esperando gatillo de cinco minutos':swept?'Esperando regreso a la zona':
      near?'Esperando cierre de barrido':context?'Esperando retroceso a una zona con contexto alineado':'Esperando contexto completo'};
  }

  function proximity(data, asOf) {
    const five=before(data,'5m',asOf,1), m15=before(data,'15m',asOf,8);
    const hour=before(data,'1h',asOf,6), four=before(data,'4h',asOf,6);
    const daily=before(data,'1d',asOf,5), week=before(data,'1w',asOf,4);
    if ([['5m',five,1],['15m',m15,8],['1h',hour,6],['4h',four,6],['1d',daily,5],['1w',week,4]].some(([tf,rows,n])=>rows.length<n || !fresh(rows.at(-1),tf,asOf) || !consecutive(rows,tf))) return null;
    const side=bias(hour);
    if (!side || side!==bias(four)) return null;
    const edge=side===1?'low':'high', swing=side===1?Math.min:Math.max;
    const level=band(m15,edge,swing), typical=m15.reduce((a,c)=>a+c.high-c.low,0)/m15.length;
    const last=five[0], distance=side*(last.close-level);
    if (!(typical>0 && distance>=0 && distance<=typical) ||
        ![band(daily,edge,swing),band(week,edge,swing)].some(p=>Math.abs(level-p)<=typical)) return null;
    return {level, price:last.close,time:last.time+300,side:side===1?'soporte':'resistencia'};
  }

  function settle(signal, candles, index, fee) {
    const start=candles[index+1];
    if (!start) return {status:'open',until:Infinity};
    const side=signal.direction==='LONG'?1:-1, entry=start.open, stop=signal.stopLoss;
    const risk=side*(entry-stop), target=entry+side*risk*1.5;
    if (start.time!==candles[index].time+300 || !(risk>0 && target>0) ||
        side*(signal.tp1-entry)<=0) return {status:'skipped',until:index+1};
    function close(exit, i) {
      const net=side*(exit-entry)-fee*(exit+entry);
      return {status:'closed',netR:net/risk,until:i};
    }
    for (let i=index+1;i<=index+36;i++) {
      const c=candles[i];
      if (!c) return {status:'open',until:Infinity};
      if (c.time!==candles[i-1].time+300) return {status:'skipped',until:i};
      if (side*(c.open-stop)<=0) return close(c.open,i);
      if (side*(c.open-target)>=0) return close(target,i);
      if (side*((side===1?c.low:c.high)-stop)<=0) return close(stop,i);
      if (side*((side===1?c.high:c.low)-target)>=0) return close(target,i);
      if (i===index+36) return close(c.close,i);
    }
  }

  function replay(data, engine, {asOf=Math.floor(Date.now()/1000),from=asOf-43200, fee=0.0006}={}) {
    const five=before(data,'5m',asOf,2000);
    const stats=()=>({signals:0,closed:0,wins:0,netR:0,skipped:0,open:0,until:0});
    const demo=stats(), base=stats(), alerts=[];
    let demoComparableSignals=0;
    let comparable=0;
    const record=(s,r,i)=>{
      if (i<=s.until) return;
      const o=settle(r,five,i,fee);
      s[o.status]++;
      s.until=o.until;
      if (o.status==='closed') { s.netR+=o.netR; if(o.netR>0)s.wins++; }
    };
    for (let i=0;i<five.length;i++) {
      const at=five[i].time+300;
      if (at<from) continue;
      const r=evaluate(data,at);
      if(r.direction) { alerts.push(r); demo.signals++; }
      const slices=Object.fromEntries(['1m','5m','15m','1h'].map(tf=>[tf,before(data,tf,at,120)]));
      if (!engine || Object.entries(slices).some(([tf,cs])=>cs.length<60 || !consecutive(cs,tf) || !fresh(cs.at(-1),tf,at))) continue;
      comparable++;
      const b=engine.evaluateSignal({candlesByTf:slices,triggerTf:'5m',asOf:at+2});
      if(r.direction) {demoComparableSignals++;record(demo,r,i);}
      if(b.ready && b.closedTime===five[i].time) {base.signals++;record(base,b,i);}
    }
    return {demo,base,alerts,comparable,demoComparableSignals,latest:evaluate(data,Math.floor(asOf/300)*300)};
  }

  async function load(symbol, request=globalThis.fetch) {
    if(!assets.includes(symbol)) throw Error('Activo no disponible en la prueba');
    const counts={'1m':1000,'5m':500,'15m':280,'1h':140,'4h':32,'1d':20,'1w':10};
    return Object.fromEntries(await Promise.all(Object.entries(counts).map(async ([tf,limit])=>{
      const r=await request('/api/exchange/bingx/klines/'+symbol+'?market=perpetual&interval='+tf+'&limit='+limit);
      if(!r.ok) throw Error('Datos no disponibles en '+tf);
      const json=await r.json();
      if(!json.ok || !Array.isArray(json.data) || !json.data.length) throw Error('Datos no disponibles en '+tf);
      return [tf,json.data];
    })));
  }
  globalThis.CLRetrocesoDemo=Object.freeze({evaluate,replay,proximity,load,assets});
})();
