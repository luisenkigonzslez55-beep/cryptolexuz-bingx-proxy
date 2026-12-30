const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,'../public/signals-engine.js'),'utf8');
const scope={window:{dispatchEvent(){}},CustomEvent:function(){}};
vm.createContext(scope);vm.runInContext(source,scope);
const e=scope.window.CryptolexuzSignalsEngine;
const end=1800000000; // integral 15-minute and hourly boundary
function bars(tf,dir=1){
 const sec=e.TF[tf], n=100;
 return Array.from({length:n},(_,i)=>{
   const open=100+dir*i*.18,close=open+dir*(i===n-1?1.5:.12);
   return {time:end-(n-i)*sec,open,high:Math.max(open,close)+.04,low:Math.min(open,close)-.04,close,volume:i===n-1?300:100};
 });
}
const input=Object.fromEntries(['1h','15m','5m','1m'].map(tf=>[tf,bars(tf)]));
const calc=(data,tf='5m',asOf=end+2)=>e.evaluateSignal({candlesByTf:data,triggerTf:tf,asOf});
for(const tf of ['5m','15m']){
 let r=calc(input,tf);assert.equal(r.state,'CONFIRMADA',JSON.stringify(r.confirmations));assert.equal(r.direction,'LONG');assert.equal(r.execution,false);
 const down=Object.fromEntries(['1h','15m','5m','1m'].map(tf=>[tf,bars(tf,-1)]));
 r=calc(down,tf);assert.equal(r.state,'CONFIRMADA');assert.equal(r.direction,'SHORT');
 assert.ok(r.stopLoss>r.entryPrice&&r.tp2<r.entryPrice);
}
const opposite={...input,'1h':bars('1h',-1)};
let r=calc(opposite);assert.equal(r.ready,false);assert.equal(r.confirmations.trend1h,false);
const stale={...input,'1h':input['1h'].slice(0,-1)};
r=calc(stale);assert.equal(r.ready,false);assert.equal(r.metrics['1h'],null);
r=calc({...input,'5m':input['5m'].slice(0,58)});assert.equal(r.ready,false);
const base=calc(input,'15m');
const future={...input,'1m':[...input['1m'],{time:end,open:10,high:10,low:2,close:2,volume:99999}], '5m':[...input['5m'],{time:end,open:10,high:10,low:2,close:2,volume:99999}]};
const later=calc(future,'15m',end+302);assert.equal(later.score,base.score);assert.equal(later.entryPrice,base.entryPrice);assert.equal(later.state,base.state);
const legacy={tf:'5m',created:end-300,direction:'LONG',entry:100,stop:95,target:110,tp1:106,state:'PENDIENTE'};
const published={...legacy,publishedAt:end+65};
assert.equal(e.activationStart(legacy),end);
assert.equal(e.activationStart(published),end+120);
const bar=(time,open,high,low,close)=>({time,open,high,low,close,volume:1});
let s={...published};e.verifyOutcome(s,[bar(end,100,100,94,96),bar(end+60,100,100,94,96)]);assert.equal(s.state,'PENDIENTE');assert.equal(s.verifiedMinute,undefined);
e.verifyOutcome(s,[bar(end+120,100,101,99,100),bar(end+180,100,101,94,95)]);assert.equal(s.state,'STOP');
s={...published};e.verifyOutcome(s,[bar(end+120,100,101,99,100),bar(end+180,100,111,99,110)]);assert.equal(s.state,'OBJETIVO');assert.equal(s.tp1HitAt,end+180);
s={...published};e.verifyOutcome(s,Array.from({length:31},(_,i)=>bar(end+120+i*60,105,106,104,105)));assert.equal(s.state,'NO ACTIVADA');assert.equal(s.activated,null);
s={...published};e.verifyOutcome(s,[bar(end+180,100,110,94,100)]);assert.equal(s.state,'NO VERIFICABLE');
s={...published};e.verifyOutcome(s,[bar(end+120,100,111,94,100)]);assert.equal(s.state,'NO VERIFICABLE');
s={...legacy};e.verifyOutcome(s,[bar(end,100,101,99,100),bar(end+60,100,101,94,95)]);assert.equal(s.state,'STOP');
console.log('PASS: long/short 5m/15m, contexto de 1h, velas frescas, no lookahead, activación al publicar, stop, TP1/TP2, no activada, ambigüedad, huecos, compatibilidad histórica.');
