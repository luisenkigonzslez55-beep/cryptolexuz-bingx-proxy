// Run against a new temporary directory: entry, send, verify, in separate Node processes.
const assert=require('node:assert/strict');
const {fileStore}=require('./demo-store.cjs');
const {newRound,enter}=require('./demo-ledger.cjs');
const {deliverNext}=require('./demo-notices.cjs');
const box=fileStore(process.argv[2]),action=process.argv[3];
(async()=>{
 if(action==='entry'){await box.transact(state=>{state??=newRound('test-only',Date.now());assert(enter(state,{id:'fixture-BTC-1',symbol:'BTC-USDT',side:'LONG',entry:100,stop:99.8,target:102,leverage:50,time:Date.now()}));return state});return;}
 let sends=0;
 const outbox={
   claim:async()=>{let entry;await box.transact(state=>{assert(state);assert.equal(state.positions.length,1);entry=state.alerts.find(a=>!a.dispatch);if(!entry)return;entry.dispatch='processing';return state;});return entry&&{id:entry.id,entry};},
   markSent:async(id,receipt)=>box.transact(state=>{const alert=state.alerts.find(a=>a.id===id);alert.dispatch='sent';alert.receipt=receipt;return state;}),
   markForReconciliation:async()=>{throw Error('no test receipt');}
 };
 const r=await deliverNext({outbox,privateRoom:'mock-only',transport:{send:async m=>{assert.match(m.idempotencyKey,/fixture-BTC-1/);assert.match(m.text,/Entrada DEMO/);sends++;return {id:'fixture-private-receipt'};}}});
 assert.equal(r.state,action==='send'?'sent':'empty');assert.equal(sends,action==='send'?1:0);
 console.log(action==='send'?'Entrada persistió tras reinicio. El destino simulado registró un aviso.':'Segundo reinicio: ningún aviso duplicado.');
})().catch(e=>{console.error(e);process.exitCode=1;});
