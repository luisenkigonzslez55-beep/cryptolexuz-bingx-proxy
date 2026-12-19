(() => {
  'use strict';

  const stamp=c=>Number(c.time);
  function closedBy(c,tf,now){
    const spans={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'6h':21600,'8h':28800,'12h':43200,'1d':86400,'3d':259200,'1w':604800};
    const t=stamp(c),d=new Date(t*1000);
    const end=tf==='1M'?Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1,d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())/1000:t+spans[tf];
    return end<=now-2;
  }
  const body=c=>Math.abs(c.close-c.open),upper=c=>Math.max(c.open,c.close),lower=c=>Math.min(c.open,c.close);
  const side=c=>Math.sign(c.close-c.open);
  function trend(bars,start){
    const b=bars.slice(start-5,start);
    if(b.length!==5)return 0;
    const drift=b[4].close-b[0].close,average=b.reduce((a,c)=>a+c.high-c.low,0)/5;
    if(!(average>0)||Math.abs(drift)<average*.7)return 0;
    const dir=Math.sign(drift);
    return b.slice(1).filter((c,i)=>(c.close-b[i].close)*dir>0).length>=3?dir:0;
  }
  function findCandles(data,tf,now,enabled){
    const bars=data.filter(c=>closedBy(c,tf,now));
    const out=[];
    function add(family,dir,name,start,end){
      const c=bars[end];
      const candles=bars.slice(start,end+1).map(({time,high,low})=>({time,high,low}));
      let state=bars.length-1-end>=3?'expired':'pending';
      for(const b of bars.slice(end+1,end+4)){
        if(dir===1?b.close<c.low:b.close>c.high){state='invalid';break;}
        if(dir===1?b.close>c.high:b.close<c.low){state='confirmed';break;}
      }
      out.push({family,dir,name,time:c.time,candles,state});
    }
    for(let i=5;i<bars.length;i++){
      const c=bars[i],p=bars[i-1],q=bars[i-2],span=c.high-c.low;
      if(!(span>0))continue;
      if(enabled.harami&&i>=6&&side(p)&&side(c)===-side(p)&&trend(bars,i-1)===side(p)&&
          body(p)>=(p.high-p.low)*.55&&body(c)<=body(p)*.55&&body(c)>0&&
          lower(c)>=lower(p)&&upper(c)<=upper(p))
        add('harami',side(c),side(c)>0?'Harami alcista':'Harami bajista',i-1,i);
      if(enabled.engulfing&&i>=6&&side(p)&&side(c)===-side(p)&&trend(bars,i-1)===side(p)&&
        lower(c)<=lower(p)&&upper(c)>=upper(p)&&body(c)>body(p))
        add('engulfing',side(c),side(c)>0?'Envolvente alcista':'Envolvente bajista',i-1,i);
      if(enabled.piercing&&i>=6&&side(p)&&side(c)===-side(p)&&trend(bars,i-1)===side(p)&&
        body(p)>=(p.high-p.low)*.55&&body(c)>=body(p)*.5){
        const midpoint=(p.open+p.close)/2,up=side(c)>0;
        // Continuous markets allow a matching open at the previous close (no gap).
        if(up?c.open<=p.close&&c.close>midpoint&&c.close<p.open:c.open>=p.close&&c.close<midpoint&&c.close>p.open)
          add('piercing',side(c),up?'Línea penetrante':'Nube oscura',i-1,i);
      }
      if(enabled.tweezers&&i>=6&&side(p)&&side(c)===-side(p)&&trend(bars,i-1)===side(p)){
        const up=side(c)>0,spanP=p.high-p.low,spanC=c.high-c.low;
        const a=up?p.low:p.high,b=up?c.low:c.high;
        const wickA=up?lower(p)-p.low:p.high-upper(p),wickB=up?lower(c)-c.low:c.high-upper(c);
        const tolerance=Math.min(spanP,spanC)*.12;
        if(spanP>0&&spanC>0&&Math.abs(a-b)<=tolerance&&wickA>=spanP*.12&&wickB>=spanC*.12&&
          (up?c.close>c.low+spanC*.55:c.close<c.high-spanC*.55))
          add('tweezers',side(c),up?'Pinza de suelo':'Pinza de techo',i-1,i);
      }
      if(enabled.methods&&i>=9){
        const start=i-4,first=bars[start],pulse=side(first),size=body(first),spanFirst=first.high-first.low;
        const rest=bars.slice(start+1,i),recent=bars.slice(start-5,start);
        const avg=recent.reduce((sum,b)=>sum+body(b),0)/recent.length;
        const pauseMax=Math.max(...rest.map(body));
        if(pulse&&side(c)===pulse&&trend(bars,start)===pulse&&spanFirst>0&&size>=spanFirst*.56&&size>=avg*1.25&&
          rest.every(b=>body(b)<=size*.50&&b.high<=first.high&&b.low>=first.low)&&
          body(c)>=size*.40&&body(c)>pauseMax&&body(c)>=span*.52&&(c.close-first.close)*pulse>0)
          add('methods',pulse,pulse>0?'Tres métodos alcistas':'Tres métodos bajistas',start,i);
      }
      if(enabled.march&&i>=7&&side(c)&&side(q)===side(c)&&side(p)===side(c)&&trend(bars,i-2)===-side(c)){
        const d=side(c);
        const strong=b=>{
          const span=b.high-b.low,far=d>0?b.high-b.close:b.close-b.low;
          return span>0&&body(b)>=span*.55&&far<=span*.28;
        };
        const inside=(a,b)=>a.open>=lower(b)&&a.open<=upper(b);
        if([q,p,c].every(strong)&&inside(p,q)&&inside(c,p)&&p.close*d>q.close*d&&c.close*d>p.close*d)
          add('march',d,d>0?'Tres soldados blancos':'Tres cuervos negros',i-2,i);
      }
      const dir=trend(bars,i),longUp=c.high-upper(c),longDn=lower(c)-c.low;
      if(dir&&body(c)>=span*.07&&body(c)<=span*.35){
        if(enabled.upperWick&&longUp>=body(c)*2&&longDn<=span*.15)
          add('upperWick',-dir,dir>0?'Estrella fugaz':'Martillo invertido',i,i);
        if(enabled.lowerWick&&longDn>=body(c)*2&&longUp<=span*.15)
          add('lowerWick',-dir,dir>0?'Hombre colgado':'Martillo',i,i);
      }
      if(enabled.stars&&i>=7&&side(q)&&trend(bars,i-2)===side(q)&&side(c)===-side(q)&&
        body(q)>=(q.high-q.low)*.55&&body(p)<=body(q)*.38&&body(c)>=body(q)*.45){
        const mid=(q.open+q.close)/2,smallMid=(p.open+p.close)/2;
        if(side(c)>0?c.close>mid&&smallMid<=q.close+body(q)*.22:c.close<mid&&smallMid>=q.close-body(q)*.22)
          add('stars',side(c),side(c)>0?'Estrella de la mañana':'Estrella de la tarde',i-2,i);
      }
    }
    return out;
  }

  const button=document.getElementById('clCandlePatterns'),menu=document.getElementById('clCandlePatternMenu'),host=document.getElementById('chart');
  if(!button||!menu||!host)return;
  const key='cryptolexuz-candle-families-v1';
  const labels={harami:'Harami',upperWick:'Estrella fugaz / martillo invertido',stars:'Estrellas de tres velas',lowerWick:'Hombre colgado / martillo',piercing:'Línea penetrante / Nube oscura',engulfing:'Envolvente',march:'Tres soldados / Tres cuervos',tweezers:'Pinzas',methods:'Tres métodos'};
  const palettes={night:{harami:'#2dd4bf',upperWick:'#7dd3fc',stars:'#ffad87',lowerWick:'#c4a5ff',piercing:'#c5e982',engulfing:'#d4d9e2',march:'#f879d4',tweezers:'#f4d467',methods:'#36d381'},day:{harami:'#087f73',upperWick:'#066b99',stars:'#ac4d2a',lowerWick:'#65419f',piercing:'#557921',engulfing:'#5e6878',march:'#96206f',tweezers:'#836000',methods:'#08633a'}};
  const enabled={};try{Object.assign(enabled,JSON.parse(CLPanelPrefs.getItem(key)||'{}'));}catch{}
  const items=[...menu.querySelectorAll('[data-candle-family]')];
  let chart=null,canvas,lastBars,lastStamp='',findings=[],paintPending=false,refreshPending=false;
  function familyColors(){return document.documentElement.dataset.clAppearance==='light'?palettes.day:palettes.night;}
  function sync(){
    const count=items.filter(item=>Boolean(enabled[item.dataset.candleFamily])).length;
    button.setAttribute('aria-pressed',String(count>0));
    button.textContent=count?'Patrones de velas · '+count:'Patrones de velas';
    const colors=familyColors();
    for(const item of items){
      const family=item.dataset.candleFamily;
      item.setAttribute('aria-pressed',String(Boolean(enabled[family])));
      const swatch=item.querySelector('.cl-candle-family-swatch');
      if(swatch)swatch.style.backgroundColor=colors[family];
    }
  }
  function windowFor(data,range){
    const last=data.length-1;
    if(!range||!Number.isFinite(range.to)||!Number.isFinite(range.from)||last<0)
      return {left:Math.max(0,last-259),right:last};
    const right=Math.min(last,Math.max(0,Math.floor(range.to)));
    const left=Math.max(0,Math.min(right,Math.floor(range.from))-10);
    return {left,right};
  }
  function refresh(force=false){
    const api=window.CryptolexuzChart,data=api?.getRows?.(),s=api?.getSelection?.();
    if(!items.some(item=>enabled[item.dataset.candleFamily])||!data?.length||!s?.tf){
      findings=[];lastStamp='';schedulePaint();return;
    }
    const tf=s.tf,now=Math.floor(Date.now()/1000),last=data.at(-1);
    const {left,right}=windowFor(data,api.chart?.timeScale().getVisibleLogicalRange());
    const tag=[s.exchange,s.market,s.symbol,tf,data[0].time,data.length,left,right,last.time,last.open,last.close,last.high,last.low,closedBy(last,tf,now)].join('|');
    if(force||lastBars!==data||tag!==lastStamp){
      lastStamp=tag;lastBars=data;
      findings=findCandles(data.slice(left,right+1),tf,now,enabled);
    }
    schedulePaint();
  }
  function rangeChanged(){
    if(refreshPending)return;
    refreshPending=true;
    requestAnimationFrame(()=>{refreshPending=false;refresh();});
  }
  function schedulePaint(){if(!paintPending){paintPending=true;requestAnimationFrame(()=>{paintPending=false;paint();});}}
  function paint(){
    const api=window.CryptolexuzChart;
    if(!api?.chart||!api?.candle)return;
    if(!canvas){
      canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');
      canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:6;pointer-events:none';
      if(getComputedStyle(host).position==='static')host.style.position='relative';
      host.append(canvas);
    }
    const w=host.clientWidth,h=host.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
    if(w<1||h<1)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
    const ctx=canvas.getContext('2d');if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
    const pane=w-(api.chart.priceScale('right').width?.()||65);
    const colors=familyColors(),scale=api.chart.timeScale();
    const barWidth=Number(scale.options?.().barSpacing)||8;
    const width=Math.max(2,Math.min(38,barWidth*.84));
    const groups=new Map();
    for(const finding of findings){
      for(const candle of finding.candles){
        let group=groups.get(candle.time);
        if(!group){group={candle,families:new Map()};groups.set(candle.time,group);}
        const confirmed=finding.state==='confirmed'||group.families.get(finding.family)===true;
        group.families.set(finding.family,confirmed);
      }
    }
    ctx.save();ctx.beginPath();ctx.rect(0,0,pane,h);ctx.clip();
    for(const {candle,families} of groups.values()){
      const xx=scale.timeToCoordinate(candle.time),high=api.candle.priceToCoordinate(candle.high),low=api.candle.priceToCoordinate(candle.low);
      if(![xx,high,low].every(Number.isFinite)||xx+width/2<0||xx-width/2>pane||low+4<0||high-4>h)continue;
      const top=high-3,bottom=low+3,step=width/families.size;
      let i=0;
      for(const [family,confirmed] of families.entries()){
        ctx.fillStyle=colors[family];
        ctx.globalAlpha=confirmed?.48:.30;
        const left=xx-width/2+i++*step;
        const radius=Math.min(4,step/3,(bottom-top)/3);
        if(families.size===1&&typeof ctx.roundRect==='function'){
          ctx.beginPath();ctx.roundRect(left,top,step,bottom-top,radius);ctx.fill();
        }else ctx.fillRect(left,top,step,bottom-top);
      }
    }
    ctx.restore();
  }
  function bind(){
    const next=window.CryptolexuzChart?.chart;
    if(next&&next!==chart){chart=next;chart.timeScale().subscribeVisibleLogicalRangeChange(rangeChanged);}
    refresh(true);
  }
  function menuPlacement(rect,w,h,width){
    const gap=8,top=Math.max(gap,Math.min(rect.bottom+6,h-148));
    const left=Math.max(gap,Math.min(rect.left,w-width-gap));
    return {left,top,maxHeight:Math.min(224,Math.max(80,h-top-gap))};
  }
  function placeMenu(){
    const pos=menuPlacement(button.getBoundingClientRect(),document.documentElement.clientWidth,window.innerHeight,menu.offsetWidth||Math.min(248,window.innerWidth-16));
    Object.assign(menu.style,{left:pos.left+'px',top:pos.top+'px',maxHeight:pos.maxHeight+'px'});
  }
  button.addEventListener('click',()=>{
    sync();if(menu.open)return;
    menu.showModal();placeMenu();button.setAttribute('aria-expanded','true');
  });
  menu.addEventListener('close',()=>button.setAttribute('aria-expanded','false'));
  menu.addEventListener('click',e=>{
    if(e.target!==menu)return;
    const r=menu.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)menu.close();
  });
  window.addEventListener('resize',()=>{if(menu.open)placeMenu();},{passive:true});
  menu.querySelector('[data-candle-menu-close]')?.addEventListener('click',()=>menu.close());
  for(const item of items)item.addEventListener('click',()=>{
    const family=item.dataset.candleFamily;if(!Object.hasOwn(labels,family))return;
    enabled[family]=!enabled[family];
    try{CLPanelPrefs.setItem(key,JSON.stringify(enabled));}catch{}
    sync();refresh(true);
  });
  window.addEventListener('cryptolexuz:chart-ready',bind);
  window.addEventListener('cryptolexuz:candles-updated',()=>refresh());
  window.addEventListener('cryptolexuz:appearance',()=>{sync();schedulePaint();});
  for(const id of ['symbol','interval','exchange','market'])document.getElementById(id)?.addEventListener('change',()=>{findings=[];lastStamp='';schedulePaint();});
  if(window.ResizeObserver)new ResizeObserver(schedulePaint).observe(host);
  setInterval(()=>{if(items.some(x=>enabled[x.dataset.candleFamily]))refresh();},5000);
  sync();bind();
})();
