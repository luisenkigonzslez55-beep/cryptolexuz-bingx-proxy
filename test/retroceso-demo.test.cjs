const assert=require('node:assert/strict');
require('../public/retroceso-demo.js');
const m=global.CLRetrocesoDemo, t=604800*3000;
const bar=(time,p={})=>({time,open:101,high:103,low:99,close:102,volume:1,...p});
const rows=(sec,n,fn)=>Array.from({length:n},(_,i)=>bar(t-(n-i)*sec,fn?.(i)));
const build=()=>({
  '1w':rows(604800,6),
  '1d':rows(86400,7),
  '4h':rows(14400,10,i=>({close:100+i*0.1})),
  '1h':rows(3600,90,i=>({close:100+i*0.01})),
  '15m':[...rows(900,110),bar(t,{low:98}),bar(t+900,{low:100})],
  '5m':[...rows(300,280),bar(t),bar(t+300),bar(t+600),
    bar(t+900,{low:99.2,high:102,close:101}),bar(t+1200,{high:104,close:103}),bar(t+1500,{high:105,close:104})],
  '1m':rows(60,730)
});
const d=build(), at=t+1500;
assert.match(m.evaluate(d,t+900).state,/regreso/);
assert.match(m.evaluate(d,t+1200).state,/gatillo/);
const r=m.evaluate(d,at);
assert.equal(r.direction,'LONG');
assert.equal(r.sweepTime,t+900);
assert.equal(r.retestTime,t+1200);
assert.equal(r.stopLoss,97.6);
assert.equal(m.evaluate(d,at+300).direction,undefined,'no duplicate');
const mirror=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,v.map(c=>({...c,open:200-c.open,close:200-c.close,high:200-c.low,low:200-c.high}))]));
assert.equal(m.evaluate(mirror,at).direction,'SHORT');
const noSweep=build();noSweep['15m'].find(c=>c.time===t).close=98.5;
assert.equal(m.evaluate(noSweep,at).direction,undefined);
const broken=build();broken['5m']=broken['5m'].filter(c=>c.time!==t+900);
assert.equal(m.evaluate(broken,at).direction,undefined);
const stale=build();stale['4h'].pop();
assert.equal(m.evaluate(stale,at).direction,undefined);
assert.equal(m.proximity(d,t).level,99);
const actual=m.replay(d,null,{asOf:at+117,from:t});
assert.equal(actual.alerts.length,1);
assert.equal(actual.latest.direction,'LONG');
console.log('Secuencia, LONG/SHORT, solo velas cerradas, frescura, proximidad y aviso único: OK');
