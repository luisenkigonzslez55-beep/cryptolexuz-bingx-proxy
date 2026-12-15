(() => {
  'use strict';
  if(window.CLComparisonPanel)return;
  const trigger=document.getElementById('clMultiChartOpen'),root=document.getElementById('chartSection');
  if(!trigger||!root)return;
  const key='cryptolexuz-multichart-v1';
  let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
  let count=saved.count===2?2:4, base;
  const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e;};
  const button=t=>{const b=el('button',null,t);b.type='button';return b;};
  const dialog=el('dialog');dialog.id='clMultiChart';dialog.setAttribute('aria-labelledby','clmcHeading');
  const toolbar=el('div','clmc-toolbar'),grid=el('div','clmc-grid'),title=el('h2',null,'Multigráfico');
  title.id='clmcHeading';const two=button('2 cuadros'),four=button('4 cuadros'),close=button('Cerrar');
  const credit=el('p','clmc-credit');
  const creditLink=el('a',null,'Gráficas de TradingView');
  creditLink.href='https://www.tradingview.com/';creditLink.target='_blank';creditLink.rel='noopener noreferrer';
  credit.append(creditLink);
  toolbar.append(title,two,four,close);dialog.append(toolbar,grid,credit);root.append(dialog);
  const frames=[], defaults=['BTC-USDT','ETH-USDT','SOL-USDT','BNB-USDT'];
  function layout(n){
    count=n;grid.dataset.count=String(n);
    two.setAttribute('aria-pressed',String(n===2));four.setAttribute('aria-pressed',String(n===4));
    while(frames.length>n)frames.pop().remove();
    for(let i=frames.length;i<n;i++){
      const frame=el('iframe','clmc-frame'),url=new URL(location.pathname,location.origin);
      const order=[base.symbol,...defaults.filter(s=>s!==base.symbol)].filter(Boolean);
      const cell=saved.configs?.[i]||{};
      url.searchParams.set('comparePanel',String(i+1));
      url.searchParams.set('symbol',cell.symbol||order[i]||defaults[i]);
      url.searchParams.set('tf',cell.tf||base.tf||'15m');
      url.searchParams.set('exchange',base.exchange||'bingx');
      url.searchParams.set('market',base.market||'perpetual');
      frame.title='Gráfica del cuadro '+(i+1);frame.src=url.href;
      frames.push(frame);grid.append(frame);
    }
    saved={...saved,count:n};
    try{localStorage.setItem(key,JSON.stringify(saved));}catch{}
  }
  two.addEventListener('click',()=>layout(2));four.addEventListener('click',()=>layout(4));close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dialog.close();}});
  dialog.addEventListener('close',()=>{while(frames.length)frames.pop().remove();trigger.setAttribute('aria-expanded','false');if(trigger.offsetWidth)trigger.focus();});
  trigger.addEventListener('click',()=>{if(dialog.open)return;base=window.CryptolexuzApp?.getSelection?.();if(!base)return;dialog.showModal();trigger.setAttribute('aria-expanded','true');layout(count);});
})();
