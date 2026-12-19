'use strict';
// Account value is not the available cash: reserved margin is still owned.
function accountView(round, marks={}) {
  let margin=0,openPnl=0;
  const missing=new Set();
  const assets={};
  const group=s=>assets[s]??=( {realized:0,wins:0,losses:0,net:0,closed:[],open:[]} );
  for(const p of round.positions){
    const mark=marks[p.symbol],valid=typeof mark==='number'&&Number.isFinite(mark)&&mark>0;
    const gain=valid?p.legs.reduce((n,l)=>n+(mark-l.price)*l.remaining*(p.side==='LONG'?1:-1),0):null;
    margin+=p.legs.reduce((n,l)=>n+100*l.remaining/l.quantity,0);
    if(valid)openPnl+=gain;else missing.add(p.symbol);
    group(p.symbol).open.push({id:p.id,side:p.side,leverage:p.leverage,unrealized:gain,entries:p.legs.filter(l=>l.remaining>0).map(l=>({time:l.time,price:l.price}))});
  }
  const totals={profit:0,loss:0,net:0};
  for(const p of round.history){
    const g=group(p.symbol);g.net+=p.net;g.closed.push(p);g.wins+=+(p.net>0);g.losses+=+(p.net<0);
    if(p.net>0)totals.profit+=p.net;else totals.loss+=-p.net;
    totals.net+=p.net;
  }
  return {cash:round.cash,margin,booked:round.cash+margin,openPnl:missing.size?null:openPnl,
    equity:missing.size?null:round.cash+margin+openPnl,missing:[...missing],closed:totals,assets};
}
module.exports={accountView};
