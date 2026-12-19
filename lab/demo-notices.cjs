'use strict';
// Worker adapter: enqueue entry and outbox record in the same durable transaction.
// The transport must honor the message ID (or reconcile delivery before retry).
const money=new Intl.NumberFormat('es-MX',{maximumFractionDigits:8});
function render(a){
  if(!a?.id||!a.symbol||!['LONG','SHORT'].includes(a.side)||![50,100].includes(a.leverage)||
    ![a.price,a.stop].every(v=>Number.isFinite(v)&&v>0))throw new TypeError('Entrada demo inválida');
  return 'Entrada DEMO · '+a.symbol+' · '+a.side+' '+a.leverage+'×\nEntrada: '+money.format(a.price)+' USDT · Stop: '+money.format(a.stop)+' USDT'+
    (a.reason?'\nMotivo: '+a.reason:'')+'\nSimulación. No se envió ninguna orden real.';
}
async function deliverNext({outbox,transport,privateRoom,clock=Date.now}){
  if(!privateRoom)throw Error('Sin destino privado configurado');
  const record=await outbox.claim(clock());
  if(!record)return {state:'empty'};
  const id='cl-demo:'+record.id;
  try{
    const receipt=await transport.send({room:privateRoom,idempotencyKey:id,text:render(record.entry)});
    if(!receipt?.id)throw Error('Entrega no confirmada');
    await outbox.markSent(record.id,receipt.id);
    return {state:'sent',id:record.id};
  }catch(error){
    await outbox.markForReconciliation(record.id,String(error.message||error));
    return {state:'reconcile',id:record.id};
  }
}
module.exports={deliverNext,render};
