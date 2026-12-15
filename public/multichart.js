(() => {
  'use strict';
  const openButton=document.getElementById('clMultiChartOpen');
  const root=document.getElementById('chartSection');
  if(!root||!openButton)return;
  const prefsKey='cryptolexuz-multichart-v1';
  const frames=['1m','3m','5m','15m','30m','1h','2h','4h','6h','8h','12h','1d','3d','1w','1M'];
  const el=(tag,cls,text)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text)node.textContent=text;return node;};
  const dialog=el('dialog');
  dialog.id='clMultiChart';dialog.setAttribute('aria-labelledby','clmcHeading');
  const toolbar=el('div','clmc-toolbar'),grid=el('div','clmc-grid');
  const title=el('h2',null,'Multigráfico');title.id='clmcHeading';
  const btn=label=>{const b=el('button',null,label);b.type='button';return b;};
  const layouts=[2,4].map(n=>({n,b:btn(n+' cuadros')}));
  const close=btn('Cerrar');
  const credit=el('p','clmc-credit'),link=el('a',null,'Gráficas de TradingView');
  link.href='https://www.tradingview.com/';link.target='_blank';link.rel='noopener noreferrer';credit.append(link);
  toolbar.append(title,...layouts.map(x=>x.b),close);dialog.append(toolbar,grid,credit);root.append(dialog);
  let state={},source={},panels=[],timer=0;
  try{state=JSON.parse(localStorage.getItem(prefsKey)||'{}')||{};}catch{}
  if(typeof state!=='object'||Array.isArray(state))state={};
  state.count=state.count===2?2:4;
  state.configs=Array.isArray(state.configs)?state.configs.slice(0,4):[];
  const save=()=>{try{localStorage.setItem(prefsKey,JSON.stringify(state));}catch{}};
  const assets=()=>Array.from(document.getElementById('symbol')?.options||[],x=>[x.value,x.textContent.trim()]).filter(x=>x[0]);
  function config(i,options){
    const stored=state.configs[i]||{};
    const defaults=[source.symbol,'BTC-USDT','ETH-USDT','SOL-USDT','BNB-USDT',...options.map(x=>x[0])];
    const used=state.configs.slice(0,i).map(x=>x?.symbol);
    const valid=s=>options.some(x=>x[0]===s);
    const symbol=valid(stored.symbol)?stored.symbol:(defaults.find(s=>valid(s)&&!used.includes(s))||options[i%options.length][0]);
    const tf=frames.includes(stored.tf)?stored.tf:frames.includes(source.tf)?source.tf:'15m';
    return state.configs[i]={symbol,tf};
  }
  function select(items,value,label){
    const s=el('select');s.setAttribute('aria-label',label);
    for(const [v,t] of items){const o=el('option',null,t);o.value=v;s.add(o);}s.value=value;return s;
  }
  const formatter=new Intl.NumberFormat('es-MX',{maximumSignificantDigits:8});
  async function refresh(p,reset=false){
    if(!dialog.open||p.dead||(!reset&&p.pending))return;
    const seq=++p.seq, {symbol,tf}=p.cfg; p.pending=true;
    if(reset){p.series.setData([]);p.initial=true;p.label.textContent='Cargando…';p.price.textContent='';}
    try{
      const {candles,exchange}=await window.CryptolexuzApp.loadComparisonCandles(symbol,tf,source);
      if(p.dead||seq!==p.seq||!dialog.open)return;
      if(!candles?.length)throw Error('Sin velas');
      p.series.setData(candles);
      if(p.initial){p.chart.timeScale().fitContent();p.initial=false;}
      p.label.textContent=exchange==='combined'?'Combinado':exchange;
      p.price.textContent=formatter.format(candles.at(-1).close);
    }catch{
      if(!p.dead&&seq===p.seq&&dialog.open)p.label.textContent=p.initial?'Sin datos · reintentando':'Sin actualizar';
    }finally{if(seq===p.seq)p.pending=false;}
  }
  function removePanels(){
    for(const p of panels){p.dead=true;p.observer?.disconnect();p.chart.remove();p.card.remove();}
    panels=[];
  }
  function mount(i,options){
    const cfg=config(i,options), card=el('section','clmc-panel');
    const controls=el('div','clmc-controls');
    const symbol=select(options,cfg.symbol,'Activo del cuadro '+(i+1));
    const tf=select(frames.map(x=>[x,x]),cfg.tf,'Temporalidad del cuadro '+(i+1));
    const meta=el('div','clmc-meta'),label=el('span'),price=el('strong');
    const plot=el('div','clmc-plot');
    controls.append(symbol,tf);meta.append(label,price);card.append(controls,meta,plot);grid.append(card);
    const chart=window.LightweightCharts.createChart(plot,{
      width:Math.max(1,plot.clientWidth),height:Math.max(1,plot.clientHeight),
      layout:{background:{color:'#101426'},textColor:'#d1cee0',fontSize:10,attributionLogo:false},
      grid:{vertLines:{color:'#1e2336'},horzLines:{color:'#1e2336'}},
      rightPriceScale:{borderColor:'#363b50',scaleMargins:{top:.13,bottom:.12}},
      timeScale:{borderColor:'#363b50',timeVisible:true,secondsVisible:false},
      handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:true},
      handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false}
    });
    const series=chart.addCandlestickSeries({upColor:'#10dbaa',downColor:'#ff577d',wickUpColor:'#10dbaa',wickDownColor:'#ff577d',borderVisible:false,lastValueVisible:false,priceLineVisible:false});
    const p={cfg,card,chart,series,label,price,seq:0,initial:true};
    if(window.ResizeObserver){p.observer=new ResizeObserver(()=>{if(!p.dead&&plot.clientWidth&&plot.clientHeight)chart.resize(plot.clientWidth,plot.clientHeight);});p.observer.observe(plot);}
    const changed=()=>{cfg.symbol=symbol.value;cfg.tf=tf.value;save();refresh(p,true);};
    symbol.addEventListener('change',changed);tf.addEventListener('change',changed);
    panels.push(p);refresh(p,true);
  }
  function layout(n){
    const options=assets();
    if(!options.length)return;
    state.count=n;grid.dataset.count=String(n);
    for(const x of layouts)x.b.setAttribute('aria-pressed',String(x.n===n));
    while(panels.length>n){
      const p=panels.pop();p.dead=true;p.observer?.disconnect();p.chart.remove();p.card.remove();
    }
    for(let i=panels.length;i<n;i++)mount(i,options);
    save();
  }
  for(const {n,b} of layouts)b.addEventListener('click',()=>layout(n));
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();dialog.close();}});
  dialog.addEventListener('close',()=>{clearInterval(timer);removePanels();openButton.setAttribute('aria-expanded','false');if(openButton.offsetWidth)openButton.focus();});
  openButton.addEventListener('click',()=>{
    if(dialog.open||!window.LightweightCharts||!window.CryptolexuzApp?.loadComparisonCandles)return;
    source=window.CryptolexuzApp.getSelection();
    dialog.showModal();openButton.setAttribute('aria-expanded','true');layout(state.count);
    timer=setInterval(()=>{if(dialog.open&&!document.hidden)panels.forEach(p=>refresh(p));},15000);
  });
})();
