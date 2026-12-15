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
  const close=btn('Cerrar'), studyButton=btn('Indicadores'),studyBar=el('div','clmc-studies');
  studyBar.id='clmcStudies';studyBar.hidden=true;studyButton.setAttribute('aria-controls',studyBar.id);studyButton.setAttribute('aria-expanded','false');
  studyBar.setAttribute('role','group');studyBar.setAttribute('aria-label','Indicadores del multigráfico');
  const credit=el('p','clmc-credit'),link=el('a',null,'Gráficas de TradingView');
  link.href='https://www.tradingview.com/';link.target='_blank';link.rel='noopener noreferrer';credit.append(link);
  toolbar.append(title,...layouts.map(x=>x.b),studyButton,close);dialog.append(toolbar,studyBar,grid,credit);root.append(dialog);
  let state={},source={},panels=[],timer=0;
  try{state=JSON.parse(localStorage.getItem(prefsKey)||'{}')||{};}catch{}
  if(typeof state!=='object'||Array.isArray(state))state={};
  state.count=state.count===2?2:4;
  state.configs=Array.isArray(state.configs)?state.configs.slice(0,4):[];
  state.studies={EMA:true,MA:true,VOL:true,RSI:false,...state.studies};
  for(const [key,name] of [['EMA','EMA'],['MA','Medias (MA)'],['VOL','Volumen'],['RSI','RSI']]){
    const control=btn(name);control.setAttribute('aria-pressed',String(Boolean(state.studies[key])));studyBar.append(control);
    control.addEventListener('click',()=>{state.studies[key]=!state.studies[key];control.setAttribute('aria-pressed',String(state.studies[key]));save();panels.forEach(renderStudies);});
  }
  studyButton.addEventListener('click',()=>{closeMenu();studyBar.hidden=!studyBar.hidden;studyButton.setAttribute('aria-expanded',String(!studyBar.hidden));});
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
  const menu=el('div','clmc-options');menu.id='clmcOptions';menu.hidden=true;menu.setAttribute('role','listbox');dialog.append(menu);
  let menuAnchor=null;
  function closeMenu(focus=false){
    const previous=menuAnchor;if(previous)previous.setAttribute('aria-expanded','false');
    menuAnchor=null;menu.hidden=true;menu.replaceChildren();if(focus)previous?.focus();
  }
  function positionMenu(){
    if(!menuAnchor)return;
    const a=menuAnchor.getBoundingClientRect(),d=dialog.getBoundingClientRect(),gap=5;
    const below=d.bottom-a.bottom-12,above=a.top-d.top-12;
    const up=below<156&&above>below;
    const width=Math.min(Math.max(126,a.width),d.width-20);
    menu.style.width=width+'px';menu.style.left=Math.max(d.left+8,Math.min(a.left,d.right-width-8))+'px';
    menu.style.maxHeight=Math.min(270,Math.max(45,(up?above:below)-gap))+'px';
    menu.style.top=(up?a.top-menu.offsetHeight-gap:a.bottom+gap)+'px';
  }
  function select(items,value,label){
    const s=btn('');s.className='clmc-select';s.setAttribute('aria-haspopup','listbox');s.setAttribute('aria-controls',menu.id);s.setAttribute('aria-expanded','false');
    function set(v){s.value=v;const name=items.find(x=>x[0]===v)?.[1]||v;s.textContent=name;s.setAttribute('aria-label',label+': '+name);}
    set(value);
    function show(){
      if(menuAnchor===s){closeMenu();return;}
      closeMenu();menuAnchor=s;s.setAttribute('aria-expanded','true');menu.setAttribute('aria-label',label);
      for(const [v,t] of items){
        const o=btn(t);o.tabIndex=-1;o.setAttribute('role','option');o.setAttribute('aria-selected',String(v===s.value));
        o.addEventListener('click',()=>{const changed=v!==s.value;set(v);closeMenu(true);if(changed)s.dispatchEvent(new Event('change'));});menu.append(o);
      }
      menu.hidden=false;positionMenu();const focused=menu.querySelector('[aria-selected="true"]')||menu.firstElementChild;
      focused?.focus({preventScroll:true});if(focused)menu.scrollTop=Math.max(0,focused.offsetTop-menu.clientHeight/2);
    }
    s.addEventListener('click',show);
    s.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();show();}});
    return s;
  }
  menu.addEventListener('keydown',e=>{
    const options=Array.from(menu.children),i=options.indexOf(document.activeElement);
    if(e.key==='Tab'){closeMenu(true);return;}
    const at={ArrowDown:Math.min(options.length-1,i+1),ArrowUp:Math.max(0,i-1),Home:0,End:options.length-1}[e.key];
    if(at!==undefined){e.preventDefault();options[at]?.focus();}
  });
  dialog.addEventListener('pointerdown',e=>{if(menuAnchor&&!menu.contains(e.target)&&!menuAnchor.contains(e.target))closeMenu();});
  window.addEventListener('resize',positionMenu);
  function chartPalette(){
    const light=document.documentElement.dataset.clAppearance==='light';
    const grid=light?'#e5e9f2':'#1e2336',borderColor=light?'#c1cadd':'#363b50';
    return {layout:{background:{color:light?'#ffffff':'#101426'},textColor:light?'#364258':'#d1cee0',fontSize:10,attributionLogo:false},
      grid:{vertLines:{color:grid},horzLines:{color:grid}},rightPriceScale:{borderColor},timeScale:{borderColor}};
  }
  window.addEventListener('cryptolexuz:appearance',()=>panels.forEach(p=>p.chart.applyOptions(chartPalette())));
  const formatter=new Intl.NumberFormat('es-MX',{maximumSignificantDigits:8});
  function renderStudies(p){
    if(p.dead||!p.rows)return;
    const wanted=state.studies;
    const specs=window.CryptolexuzApp.comparisonStudies?.(p.rows,wanted)||[];
    const ids=new Set(specs.map(x=>x.id));
    for(const [id,series] of p.studies)if(!ids.has(id)){p.chart.removeSeries(series);p.studies.delete(id);}
    p.chart.priceScale('right').applyOptions({scaleMargins:{top:.1,bottom:wanted.VOL||wanted.RSI?(wanted.VOL&&wanted.RSI ? .42 : .26):.12}});
    for(const spec of specs){
      let series=p.studies.get(spec.id);
      if(!series){
        const style={priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false};
        if(spec.pane)style.priceScaleId='clmc-'+spec.pane;
        series=spec.type==='histogram'?p.chart.addHistogramSeries({...style,priceFormat:{type:'volume'}}):p.chart.addLineSeries({...style,color:spec.color,lineWidth:spec.width});
        p.studies.set(spec.id,series);
      }
      if(spec.pane==='volume')series.priceScale().applyOptions({scaleMargins:wanted.RSI?{top:.60,bottom:.23}:{top:.76,bottom:.02}});
      if(spec.pane==='rsi')series.priceScale().applyOptions({scaleMargins:{top:.79,bottom:.02}});
      series.setData(spec.data);
    }
  }
  async function refresh(p,reset=false){
    if(!dialog.open||p.dead||(!reset&&p.pending))return;
    const seq=++p.seq, {symbol,tf}=p.cfg; p.pending=true;
    if(reset){p.series.setData([]);p.rows=[];renderStudies(p);p.initial=true;p.label.textContent='Cargando…';p.price.textContent='';}
    try{
      const {candles,exchange}=await window.CryptolexuzApp.loadComparisonCandles(symbol,tf,source);
      if(p.dead||seq!==p.seq||!dialog.open)return;
      if(!candles?.length)throw Error('Sin velas');
      p.series.setData(candles);p.rows=candles;renderStudies(p);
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
      ...chartPalette(),rightPriceScale:{...chartPalette().rightPriceScale,scaleMargins:{top:.13,bottom:.12}},
      timeScale:{...chartPalette().timeScale,timeVisible:true,secondsVisible:false},
      handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:true},
      handleScroll:{mouseWheel:true,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false}
    });
    const series=chart.addCandlestickSeries({upColor:'#10dbaa',downColor:'#ff577d',wickUpColor:'#10dbaa',wickDownColor:'#ff577d',borderVisible:false,lastValueVisible:false,priceLineVisible:false});
    const p={cfg,card,chart,series,label,price,seq:0,initial:true,studies:new Map()};
    if(window.ResizeObserver){p.observer=new ResizeObserver(()=>{if(!p.dead&&plot.clientWidth&&plot.clientHeight)chart.resize(plot.clientWidth,plot.clientHeight);});p.observer.observe(plot);}
    const changed=()=>{cfg.symbol=symbol.value;cfg.tf=tf.value;save();refresh(p,true);};
    symbol.addEventListener('change',changed);tf.addEventListener('change',changed);
    panels.push(p);refresh(p,true);
  }
  function layout(n){
    const options=assets();
    if(!options.length)return;
    closeMenu();state.count=n;grid.dataset.count=String(n);
    for(const x of layouts)x.b.setAttribute('aria-pressed',String(x.n===n));
    while(panels.length>n){
      const p=panels.pop();p.dead=true;p.observer?.disconnect();p.chart.remove();p.card.remove();
    }
    for(let i=panels.length;i<n;i++)mount(i,options);
    save();
  }
  for(const {n,b} of layouts)b.addEventListener('click',()=>layout(n));
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();if(menuAnchor)closeMenu(true);else dialog.close();}});
  dialog.addEventListener('close',()=>{clearInterval(timer);closeMenu();removePanels();openButton.setAttribute('aria-expanded','false');if(openButton.offsetWidth)openButton.focus();});
  openButton.addEventListener('click',()=>{
    if(dialog.open||!window.LightweightCharts||!window.CryptolexuzApp?.loadComparisonCandles)return;
    source=window.CryptolexuzApp.getSelection();
    dialog.showModal();openButton.setAttribute('aria-expanded','true');layout(state.count);
    timer=setInterval(()=>{if(dialog.open&&!document.hidden)panels.forEach(p=>refresh(p));},15000);
  });
})();
