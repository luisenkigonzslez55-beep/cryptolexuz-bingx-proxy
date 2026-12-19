'use strict';
const { evaluate } = require('./demo-risk.cjs');
const WINDOW=20, STEP=15*60;
const valid=c=>c&&[c.time,c.open,c.high,c.low,c.close].every(Number.isFinite)&&c.low>0&&
  c.low<=Math.min(c.open,c.close)&&c.high>=Math.max(c.open,c.close);
function propose({symbol,candles,now,freeBalance,model}) {
  if(typeof symbol!=='string'||!Array.isArray(candles)||!Number.isFinite(now))
    return {reason:'datos incompletos'};
  const rows=candles.slice(-WINDOW-2);
  if(rows.length!==WINDOW+2||!rows.every((c,i)=>valid(c)&&Number.isInteger(c.time)&&
      (!i||c.time===rows[i-1].time+STEP)))return {reason:'datos incompletos'};
  const current=rows.at(-1), signal=rows.at(-2);
  if(now<current.time||now>=current.time+STEP)return {reason:'vela de entrada no disponible'};
  const past=rows.slice(0,-2), upper=Math.max(...past.map(c=>c.high)), lower=Math.min(...past.map(c=>c.low));
  const up=signal.high>upper, down=signal.low<lower;
  if(up===down||signal.close<=lower||signal.close>=upper)return {reason:'sin barrido confirmado'};
  const side=down?'LONG':'SHORT', d=down?1:-1;
  if(!(model&&Number.isFinite(model.buffer)&&model.buffer>0)) return {reason:'falta configurar margen de la mecha'};
  const stop=(down?signal.low:signal.high)*(1-d*model.buffer);
  const target=down?upper:lower, entry=current.open*(1+d*model.slippage);
  const plan=evaluate({side,entry,stop,target,freeBalance,fee:model.fee,slippage:model.slippage,maintenance:model.maintenance});
  if(!plan.selected)return {reason:plan.reason,choices:plan.choices};
  return {id:symbol+':15m:'+signal.time+':'+side,symbol,side,entry,stop,target,
    entryAt:current.time,signalAt:signal.time,reference:down?lower:upper,margin:100,
    reason:'Barrido confirmado al cierre; entrada simulada en apertura siguiente',...plan.selected,choices:plan.choices};
}
module.exports={propose};
