'use strict';
// Pure simulator math. No account, exchange, order, credential, or network access.
const START_BALANCE = 10000, MARGIN = 100;
function evaluate({side, entry, stop, target, fee, maintenance, slippage, freeBalance}) {
  const d = side === 'LONG' ? 1 : side === 'SHORT' ? -1 : 0;
  if (!d || ![entry,stop,target,fee,maintenance,slippage,freeBalance].every(Number.isFinite) ||
      Math.min(entry,stop,target)<=0 || Math.min(fee,maintenance,slippage,freeBalance)<0 ||
      d*(entry-stop)<=0 || d*(target-entry)<=0) return {reason:'plan inválido',choices:[]};
  const choices=[50,100].map(leverage=>{
    const notional=MARGIN*leverage, quantity=notional/entry;
    const cost = exit => (entry+exit)*quantity*fee;
    const stopFill=stop*(1-d*slippage), targetFill=target*(1-d*slippage);
    // Simplified isolated maintenance model; not a BingX liquidation quote.
    const mm=maintenance+fee;
    const liquidation=entry*(1-d/leverage)/(1-d*mm);
    const risk=d*(entry-stopFill)*quantity+cost(stopFill);
    const reward=d*(targetFill-entry)*quantity-cost(targetFill);
    const clearance=d*(stopFill-liquidation)/entry;
    const minClearance=Math.max(slippage,Math.abs(entry-stop)/entry);
    const eligible=mm<1/leverage && freeBalance>=MARGIN+notional*fee &&
      clearance>minClearance && reward>=1.5*risk && risk<=MARGIN/2;
    return {leverage,notional,quantity,risk,reward,liquidation,eligible,clearance};
  });
  // 100x only if its estimated loss fits a tighter demo risk budget.
  const selected=choices[1].eligible&&choices[1].risk<=MARGIN/4?choices[1]:
    choices[0].eligible?choices[0]:null;
  return {selected,choices,reason:selected?'apto en modelo demo':'sin margen, colchón o recorrido suficiente'};
}
module.exports={START_BALANCE,MARGIN,evaluate};
