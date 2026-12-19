'use strict';
// In-memory transition functions: the runner must provide durable transactions.
const INITIAL=10000, FEE=.0004, MARGIN=100;
const newRound=(id,startedAt)=>({id,startedAt,cash:INITIAL,positions:[],history:[],alerts:[],net:0});
const sideSign=p=>p.side==='LONG'?1:-1;
const posValue=(p,price)=>p.legs.reduce((v,l)=>v+l.remaining*(price-l.price)*sideSign(p),0);
function enter(state,order){
  if(!order?.id||!order.symbol||!['LONG','SHORT'].includes(order.side)||![50,100].includes(order.leverage)||
    ![order.entry,order.stop,order.target,order.time].every(Number.isFinite)||
    Math.min(order.entry,order.stop,order.target)<=0||sideSign(order)*(order.entry-order.stop)<=0||
    sideSign(order)*(order.target-order.entry)<=0||state.alerts.some(a=>a.id===order.id))return null;
  let pos=state.positions.find(p=>p.symbol===order.symbol&&p.side===order.side);
  const primary=state.positions.find(p=>p.symbol===order.symbol&&!p.coverFor);
  const quantity=MARGIN*order.leverage/order.entry,fee=quantity*order.entry*FEE;
  if(state.cash<MARGIN+fee)return null;
  if(pos&&(!order.add||pos.legs.length>=3||pos.partial||pos.stop!==order.stop||pos.target!==order.target||pos.leverage!==order.leverage))return null;
  if(order.coverFor){
    if(primary?.id!==order.coverFor||primary.side===order.side||primary.coverUsed&&!pos)return null;
    const sum=p=>p?.legs.reduce((v,l)=>v+l.remaining,0)||0;
    if(sum(pos)+quantity>sum(primary))return null;
  }else if((!pos&&primary)||(pos?.coverFor))return null;
  const risk=(pos?-posValue(pos,order.stop):0)+Math.abs(order.entry-order.stop)*quantity;
  if(risk+fee>50)return null; // Limit for one position, not a claim about real liquidation.
  if(!pos){pos={id:order.id,symbol:order.symbol,side:order.side,stop:order.stop,target:order.target,leverage:order.leverage,coverFor:order.coverFor||null,legs:[],exits:[],net:0};state.positions.push(pos);if(order.coverFor)primary.coverUsed=true;}
  pos.legs.push({price:order.entry,quantity,remaining:quantity,time:order.time,fee});
  state.cash-=MARGIN+fee;pos.net-=fee;state.net-=fee;
  state.alerts.push({id:order.id,label:'Entrada DEMO',symbol:order.symbol,side:order.side,price:order.entry,stop:order.stop,leverage:order.leverage});
  return pos;
}
function exit(state,p,price,time,reason,fraction=1){
  if(!state.positions.includes(p)||!(price>0)||!Number.isFinite(time))return null;
  let gross=0,fee=0,released=0;
  for(const l of p.legs){const qty=l.remaining*fraction;gross+=(price-l.price)*qty*sideSign(p);fee+=qty*price*FEE;released+=MARGIN*qty/l.quantity;l.remaining-=qty;}
  const net=gross-fee;state.cash+=released+net;state.net+=net;p.net+=net;p.exits.push({price,time,reason,gross,fee,net});
  if(fraction===1){state.positions=state.positions.filter(x=>x!==p);state.history.push({...p,closedAt:time});for(const h of [...state.positions].filter(x=>x.coverFor===p.id))exit(state,h,price,time,'cerró posición protegida');}
  else p.partial=true;
  return net;
}
module.exports={newRound,enter,exit};
