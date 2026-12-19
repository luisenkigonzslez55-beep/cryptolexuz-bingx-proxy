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
    const bars=data.slice(-260).filter(c=>closedBy(c,tf,now));
    const out=[];
    function add(family,dir,name,start,end){
      const c=bars[end];
      const first=bars[start],anchor=family==='stars'?(dir===1?Math.min(...bars.slice(start,end+1).map(x=>x.low)):Math.max(...bars.slice(start,end+1).map(x=>x.high))):dir===1?c.low:c.high;
      let state=bars.length-1-end>=3?'expired':'pending';
      for(const b of bars.slice(end+1,end+4)){
        if(dir===1?b.close<c.low:b.close>c.high){state='invalid';break;}
        if(dir===1?b.close>c.high:b.close<c.low){state='confirmed';break;}
      }
      out.push({family,dir,name,startTime:first.time,time:c.time,anchor,state});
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
  const labels={harami:'Harami',upperWick:'Estrella fugaz / martillo invertido',stars:'Estrellas de tres velas',lowerWick:'Hombre colgado / martillo',piercing:'Línea penetrante / Nube oscura',engulfing:'Envolvente'};
  const palettes={night:{harami:'#2dd4bf',upperWick:'#7dd3fc',stars:'#ffad87',lowerWick:'#c4a5ff',piercing:'#c5e982',engulfing:'#d4d9e2'},day:{harami:'#087f73',upperWick:'#066b99',stars:'#ac4d2a',lowerWick:'#65419f',piercing:'#557921',engulfing:'#5e6878'}};
  const enabled={};try{Object.assign(enabled,JSON.parse(CLPanelPrefs.getItem(key)||'{}'));}catch{}
  const items=[...menu.querySelectorAll('[data-candle-family]')];
  let chart=null,canvas,lastBars,lastStamp='',findings=[],paintPending=false;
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
  function refresh(force=false){
    const api=window.CryptolexuzChart,data=api?.getRows?.(),tf=api?.getSelection?.().tf;
    if(!data?.length||!tf){findings=[];schedulePaint();return;}
    const now=Math.floor(Date.now()/1000),last=data.at(-1);
    const tag=[tf,data[0].time,data.length,last.time,last.open,last.close,last.high,last.low,closedBy(last,tf,now)].join('|');
    if(force||lastBars!==data||tag!==lastStamp){lastStamp=tag;lastBars=data;findings=findCandles(data,tf,now,enabled);}
    schedulePaint();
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
    const stack=new Map(),colors=familyColors();
    ctx.save();ctx.beginPath();ctx.rect(0,0,pane,h);ctx.clip();
    for(const x of findings){
      if(x.state==='invalid'||x.state==='expired')continue;
      const xx=api.chart.timeScale().timeToCoordinate(x.time),yy=api.candle.priceToCoordinate(x.anchor);
      if(!Number.isFinite(xx)||!Number.isFinite(yy)||xx<0||xx>pane)continue;
      const slot=Math.round(xx/10)+'|'+x.dir,layer=(stack.get(slot)||0)+1;
      stack.set(slot,layer);
      const y=yy+x.dir*(5+layer*8),r=4;
      ctx.beginPath();ctx.moveTo(xx,y-r);ctx.lineTo(xx+r,y);ctx.lineTo(xx,y+r);ctx.lineTo(xx-r,y);ctx.closePath();
      ctx.fillStyle=colors[x.family];
      ctx.globalAlpha=x.state==='confirmed'?.62:.34;
      ctx.fill();
      ctx.globalAlpha=1;
    }
    ctx.restore();
  }
  function bind(){
    const next=window.CryptolexuzChart?.chart;
    if(next&&next!==chart){chart=next;chart.timeScale().subscribeVisibleLogicalRangeChange(schedulePaint);}
    refresh(true);
  }
  button.addEventListener('click',()=>{sync();if(!menu.open)menu.showModal();});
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
