const test=require('node:test'), assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={module:{exports:{}}};
vm.runInNewContext(fs.readFileSync(new URL('../public/market-structure.js','file://'+__filename),'utf8'),ctx);
const {calculate,candleEnd}=ctx.module.exports;
const values=[10,12,15,13,11,13,17,15,13,15,19,17,15,17,21,19,17,15,12,14,16,14,12,10,12,14,12,9,8,10,12,10,8,7];
const bars=values.map((close,i)=>({close,high:close+.3,low:close-.3,time:60*i}));
const finish=bars.at(-1).time+62;
const keys=x=>Array.from(x.marks,m=>[m.type,m.side,m.time]);
test('contains ascending and descending steps, plus historical CHoCH and BOS',()=>{
 const result=calculate(bars,'1m',finish);
 const up=Array.from(result.stairs.filter(x=>x.side===1),x=>x.value);
 const down=Array.from(result.stairs.filter(x=>x.side===-1),x=>x.value);
 assert.deepEqual(up,[12.7,14.7]);assert.deepEqual(down,[16.3,14.3,12.3]);
 assert.deepEqual(keys(result).slice(0,4),[['BOS',1,600],['BOS',1,840],['CHoCH',-1,1080],['BOS',-1,1380]]);
});
test('prefix agrees with history: no provisional candle or future data used',()=>{
 const full=keys(calculate(bars,'1m',finish));
 for(const b of bars) {
   const actual=keys(calculate(bars,'1m',b.time+61));
   assert.deepEqual(actual,full.filter(m=>m[2]<b.time));
   assert.deepEqual(actual,keys(calculate(bars.filter(x=>x.time<b.time),'1m',b.time+61)));
 }
});
test('a wick through the protected level is not a CHoCH',()=>{
 const data=bars.slice(0,19).map(x=>({...x}));
 data[18].close=15;
 assert.equal(keys(calculate(data,'1m',finish)).some(m=>m[0]==='CHoCH'),false);
});
test('monthly bars respect the calendar',()=>{
 assert.equal(candleEnd(Date.UTC(2026,11,1)/1000,'1M'),Date.UTC(2027,0,1)/1000);
});
