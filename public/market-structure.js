(() => {
  'use strict';
  const span = {'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'6h':21600,'8h':28800,'12h':43200,'1d':86400,'3d':259200,'1w':604800};
  function candleEnd(time, tf) {
    if (tf !== '1M') return time + (span[tf] || Infinity);
    const d = new Date(time * 1000);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 1)/1000;
  }

  // Process only known pivots. A pivot two bars back becomes usable after this bar closes.
  function calculate(rows, tf, now) {
    const bars = rows.filter(c => candleEnd(c.time, tf) <= now-2);
    const stairs = [], marks = [];
    let high = null, low = null, previousHigh, previousLow;
    let direction = 0, step = null, changedAt = -Infinity;
    for (let i=4; i<bars.length; i++) {
      const c = bars[i], p = bars[i-2], last = bars[i-1];
      const neighbors = [bars[i-4],bars[i-3],last,c];
      const ph = neighbors.every(b=>p.high>b.high);
      const pl = neighbors.every(b=>p.low<b.low);
      if (ph && !pl) { previousHigh = high?.value ?? previousHigh; high = {value:p.high,time:p.time,used:false}; }
      if (pl && !ph) { previousLow = low?.value ?? previousLow; low = {value:p.low,time:p.time,used:false}; }
      if (!direction && high && low && previousHigh != null && previousLow != null) {
        if (high.value>previousHigh && low.value>previousLow) direction=1;
        if (high.value<previousHigh && low.value<previousLow) direction=-1;
      }

      // The protected step takes precedence over newer, unconfirmed shifts in structure.
      const floor = direction===1 && step ? step : low;
      const ceiling = direction===-1 && step ? step : high;
      const up = ceiling && !ceiling.used && last.close<=ceiling.value && c.close>ceiling.value;
      const down = floor && !floor.used && last.close>=floor.value && c.close<floor.value;
      const eventSide = up && !down ? 1 : down && !up ? -1 : 0;
      if (direction && eventSide) {
        const broken = eventSide>0 ? ceiling : floor;
        const reversal = eventSide!==direction;
        if (reversal || broken.time>=changedAt) {
          marks.push({time:c.time,side:eventSide,type:reversal?'CHoCH':'BOS',
            level:broken.value, barPrice:eventSide>0?c.high:c.low});
          broken.used=true;
          if (reversal) {
            if (step) stairs.at(-1).to=c.time;
            step=null;
            direction=eventSide;
            changedAt=c.time;
          }
        }
      }

      const candidate = direction>0 ? low : high;
      const remainsIntact = candidate && (direction>0 ? c.close>=candidate.value : c.close<=candidate.value);
      if (direction && remainsIntact && !candidate.used && candidate.time>=changedAt &&
          (!step || (candidate.value-step.value)*direction>0)) {
        if(step) stairs.at(-1).to=c.time;
        step=candidate;
        stairs.push({from:c.time,to:null,side:direction,value:step.value});
      }
    }
    if(step) stairs.at(-1).to=rows.at(-1).time;
    return {stairs,marks};
  }

  if (typeof module==='object' && module.exports) { module.exports={calculate,candleEnd}; return; }
  const button=document.getElementById('clMarketStructure');
  if(!button)return;
  const pref='cryptolexuz-chart-structure-v1';
  const storage=()=>window.CLPanelPrefs || window.localStorage;
  let active=false, api=null, repaint=null, lastKey='', result={stairs:[],marks:[]};
  try { active=storage().getItem(pref)==='1'; } catch {}
  function draw({context:ctx,mediaSize:{width,height}}) {
    if(!active || !api) return;
    const scale=api.chart.timeScale(), series=api.candle;
    const x=t=>scale.timeToCoordinate(t), y=p=>series.priceToCoordinate(p);
    const day=document.documentElement.dataset.clAppearance==='light';
    const color=side=>side>0?(day?'#067950':'#35e2a5'):(day?'#a8185b':'#ff63ab');
    ctx.save();ctx.beginPath();ctx.rect(0,0,width,height);ctx.clip();ctx.lineWidth=1.35;
    let before=null;
    for(const s of result.stairs) {
      const a=x(s.from),b=x(s.to),v=y(s.value);
      if([a,b,v].every(Number.isFinite) && b>=0 && a<=width) {
        ctx.strokeStyle=color(s.side);ctx.globalAlpha=.8;ctx.beginPath();
        if(before?.side===s.side&&before.to===s.from){const prevY=y(before.value);if(Number.isFinite(prevY)){ctx.moveTo(a,prevY);ctx.lineTo(a,v);}else ctx.moveTo(a,v);}
        else ctx.moveTo(a,v);
        ctx.lineTo(b,v);ctx.stroke();
      }
      before=s;
    }
    const spacing=Number(scale.options().barSpacing)||0;
    const zoomedIn=spacing>=8;
    const gap=zoomedIn?42:88;
    ctx.font='500 8px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';
    const occupied=[];
    // Draw all marks. Reserve text space for the most recent visible changes first.
    for(let i=result.marks.length-1;i>=0;i--) {
      const event=result.marks[i];
      const px=x(event.time), py=y(event.level), anchor=y(event.barPrice);
      if(![px,py,anchor].every(Number.isFinite)||px<0||px>width||py<0||py>height)continue;
      const isChange=event.type==='CHoCH';
      ctx.fillStyle=color(event.side);ctx.globalAlpha=isChange?.9:.64;ctx.beginPath();
      if(isChange){
        const n=2.6;ctx.moveTo(px,py-n);ctx.lineTo(px+n,py);ctx.lineTo(px,py+n);ctx.lineTo(px-n,py);ctx.closePath();
      } else ctx.arc(px,py,1.55,0,Math.PI*2);
      ctx.fill();
      if(!isChange&&!zoomedIn)continue;
      const tx=Math.max(18,Math.min(width-18,px));
      const ty=anchor-(event.side>0?8:-8);
      if(ty<5||ty>height-5||
          occupied.some(q=>Math.abs(q.x-tx)<gap&&(!zoomedIn||Math.abs(q.y-ty)<13)))continue;
      occupied.push({x:tx,y:ty});
      ctx.globalAlpha=isChange?.94:.75;
      ctx.lineWidth=1.8;ctx.strokeStyle=day?'#fff':'#111322';ctx.strokeText(event.type,tx,ty);ctx.fillText(event.type,tx,ty);
    }
    ctx.restore();
  }
  const renderer={draw(target){target.useMediaCoordinateSpace(draw);}};
  const primitive={
    attached(p){repaint=p.requestUpdate;},
    detached(){repaint=null;},
    paneViews(){return [{renderer:()=>renderer}];}
  };
  function refresh(force=false){
    const rows=api?.getRows?.()||[], s=api?.getSelection?.();
    if(!active||!rows.length||!s?.tf) {lastKey='';result={stairs:[],marks:[]};repaint?.();return;}
    const now=Math.floor(Date.now()/1000),tail=rows.at(-1);
    const key=[s.exchange,s.market,s.symbol,s.tf,rows[0].time,rows.length,tail.time,candleEnd(tail.time,s.tf)<=now-2].join('|');
    if(force||key!==lastKey){lastKey=key;result=calculate(rows,s.tf,now);repaint?.();}
  }
  function attach(){
    const next=window.CryptolexuzChart;
    if(!next?.candle?.attachPrimitive)return;
    if(api?.candle!==next.candle) {api?.candle?.detachPrimitive?.(primitive);api=next;api.candle.attachPrimitive(primitive);}
    refresh(true);
  }
  function sync(){button.setAttribute('aria-pressed',String(active));button.classList.toggle('active',active);}
  button.addEventListener('click',()=>{active=!active;try{storage().setItem(pref,active?'1':'0');}catch{}sync();refresh(true);});
  window.addEventListener('cryptolexuz:chart-ready',attach);
  window.addEventListener('cryptolexuz:candles-updated',e=>refresh(Boolean(e.detail?.force)));
  window.addEventListener('cryptolexuz:appearance',()=>repaint?.());
  setInterval(()=>{if(active)refresh();},3000);
  sync();attach();
})();
