(() => {
  'use strict';
  const root=document.documentElement,key='cryptolexuz-appearance-v1';
  const controls=Array.from(document.querySelectorAll('[data-cl-appearance-choice]'));
  const quickButtons=['clAppearanceQuick','clChartAppearanceQuick'].map(id=>document.getElementById(id)).filter(Boolean);
  const sync=()=>{
    const light=root.dataset.clAppearance==='light',mode=light?'light':'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',light?'#f3f5fb':'#050716');
    for(const quick of quickButtons){const label=light?'Cambiar a modo noche':'Cambiar a modo día';quick.textContent=light?'☾':'☀';quick.setAttribute('aria-label',label);quick.title=label;}
    for(const button of controls)button.setAttribute('aria-pressed',String(button.dataset.clAppearanceChoice===mode));
    window.dispatchEvent(new Event('cryptolexuz:appearance'));
  };
  function setMode(mode){
    if(mode==='light')root.dataset.clAppearance='light';else delete root.dataset.clAppearance;
    try{localStorage.setItem(key,mode);}catch{}
    sync();
  }
  for(const button of controls)button.addEventListener('click',()=>setMode(button.dataset.clAppearanceChoice));
  for(const quick of quickButtons)quick.addEventListener('click',()=>setMode(root.dataset.clAppearance==='light'?'dark':'light'));
  window.addEventListener('storage',e=>{if(e.key!==key)return;if(e.newValue==='light')root.dataset.clAppearance='light';else delete root.dataset.clAppearance;sync();});
  sync();
})();

// Candle appearance is independent of theme, overlays, and market data.
(() => {
  'use strict';
  const key='cryptolexuz-candle-colors-v1';
  const defaults={up:'#00f5a0',down:'#ff476c'};
  const safe=(value, fallback)=>/^#[0-9a-f]{6}$/i.test(value||'')?value.toLowerCase():fallback;
  const read=()=>{
    try {
      const saved=JSON.parse(localStorage.getItem(key));
      return {up:safe(saved?.up,defaults.up),down:safe(saved?.down,defaults.down)};
    } catch { return {...defaults}; }
  };
  let colors=read();
  let candle=window.CryptolexuzChart?.candleSeries;
  const apply=()=>candle?.applyOptions({upColor:colors.up,wickUpColor:colors.up,downColor:colors.down,wickDownColor:colors.down});
  window.addEventListener('cryptolexuz:chart-ready',event=>{
    candle=event.detail?.candleSeries||window.CryptolexuzChart?.candleSeries;
    apply();
  });
  const host=document.getElementById('clSettingsContent');
  const syncInputs=()=>{
    for(const input of host?.querySelectorAll('[data-cl-candle-color]')||[])
      input.value=colors[input.dataset.clCandleColor];
  };
  const update=next=>{
    colors=next;
    try {localStorage.setItem(key,JSON.stringify(colors));} catch {}
    apply();
    syncInputs();
  };
  window.addEventListener('storage',event=>{
    if(event.key!==key&&event.key!==null)return;
    colors=read();
    apply();
    syncInputs();
  });
  apply();
  if(!host)return;
  const mount=()=>{
    const title=host.querySelector(':scope > h2');
    if(title?.textContent!=='Interfaz'||host.querySelector('#clCandleColorControls'))return;
    const section=document.createElement('fieldset');
    section.id='clCandleColorControls';
    section.style.cssText='border:1px solid currentColor;border-radius:8px;padding:8px 12px;margin:10px 0;min-width:0';
    const legend=document.createElement('legend');
    legend.textContent='Colores de velas';
    section.append(legend);
    for(const [side,name] of [['up','Velas alcistas'],['down','Velas bajistas']]){
      const label=document.createElement('label');
      label.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px';
      label.textContent=name;
      const input=document.createElement('input');
      input.type='color';
      input.style.cssText='width:52px;height:40px;cursor:pointer';
      input.dataset.clCandleColor=side;
      input.value=colors[side];
      input.addEventListener('input',()=>update({...colors,[side]:safe(input.value,defaults[side])}));
      label.append(input);
      section.append(label);
    }
    const reset=document.createElement('button');
    reset.type='button';
    reset.textContent='Restaurar verde y rojo';
    reset.addEventListener('click',()=>update({...defaults}));
    section.append(reset);
    const previous=[...host.children].find(node=>node.tagName==='P'&&node.textContent.includes('colores de velas verde y rojo'));
    if(previous)previous.replaceWith(section);
    else title.after(section);
    const themeHelp=document.querySelector('#clThemeOverlay .cl-theme-help');
    if(themeHelp?.textContent.includes('las velas verde/rojo'))
      themeHelp.textContent='Elige el color de botones, bordes y títulos. Las velas se personalizan por separado en Configuración del gráfico → Interfaz.';
  };
  new MutationObserver(mount).observe(host,{childList:true});
  mount();
})();
