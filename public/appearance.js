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
    for(const control of host?.querySelectorAll('[data-cl-candle-color]')||[]){
      const color=colors[control.dataset.clCandleColor];
      control.textContent=color.toUpperCase();
      control.style.setProperty('--candle-swatch',color);
      const editor=document.getElementById(control.getAttribute('aria-controls'));
      const field=editor?.querySelector('input');
      if(field){field.value=color.toUpperCase();field.setCustomValidity('');}
      for(const swatch of editor?.querySelectorAll('[data-color-value]')||[])
        swatch.setAttribute('aria-pressed',String(swatch.dataset.colorValue===color));
    }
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
    const css=document.createElement('style');
    css.textContent=`
      #clCandleColorControls .cl-candle-row{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px}
      #clCandleColorControls .cl-candle-row button{min-height:40px;white-space:nowrap}
      #clCandleColorControls .cl-candle-row button::before{content:'';display:inline-block;width:16px;height:16px;margin-right:8px;vertical-align:middle;border-radius:4px;background:var(--candle-swatch);border:1px solid #7d879a}
      #clCandleColorControls .cl-candle-picker{color-scheme:dark;background:#111525;color:#edf0fb;border:1px solid #535e77;border-radius:10px;padding:10px;margin:5px 0 8px}
      #clCandleColorControls .cl-candle-picker[hidden]{display:none}
      #clCandleColorControls .cl-candle-palette{display:grid;grid-template-columns:repeat(auto-fit,minmax(40px,1fr));gap:5px;margin-bottom:10px}
      #clCandleColorControls .cl-candle-palette button{height:40px;min-width:0;padding:0;border:1px solid #798298;border-radius:8px;background:var(--candle-choice)}
      #clCandleColorControls .cl-candle-palette button[aria-pressed=true]{outline:2px solid #ebf1ff;outline-offset:1px}
      #clCandleColorControls .cl-candle-picker form{display:flex;gap:8px;align-items:end;flex-wrap:wrap}
      #clCandleColorControls .cl-candle-picker label{flex:1 1 112px;min-width:0}
      #clCandleColorControls .cl-candle-picker input{display:block;width:100%;max-width:100%;box-sizing:border-box;min-height:40px;background:#191f31;color:#fff;border:1px solid #78849f;border-radius:7px;padding:6px}
      #clCandleColorControls .cl-candle-picker form button{min-height:40px;background:#232d49;color:#fff;border:1px solid #78849f}
    `;
    section.append(css);
    const palette=[
      ['Verde original',defaults.up],['Rojo original',defaults.down],['Verde','#22c55e'],
      ['Esmeralda','#059669'],['Turquesa','#22d3ee'],['Azul cielo','#55bbff'],
      ['Azul eléctrico','#3975ff'],['Azul marino','#2854c2'],['Morado','#a855f7'],
      ['Lila','#c4b5fd'],['Rosa','#f472b6'],['Rojo vivo','#ef4444'],
      ['Naranja','#ff9900'],['Amarillo','#facc15'],['Gris','#94a3b8'],['Blanco','#ffffff']
    ];
    for(const [side,name] of [['up','Velas alcistas'],['down','Velas bajistas']]){
      const row=document.createElement('div');
      row.className='cl-candle-row';
      const label=document.createElement('span');
      label.textContent=name;
      const control=document.createElement('button');
      control.type='button';
      control.dataset.clCandleColor=side;
      control.setAttribute('aria-label',name);
      control.setAttribute('aria-expanded','false');
      const editor=document.createElement('div');
      editor.id='clCandlePicker-'+side;
      editor.className='cl-candle-picker';
      editor.hidden=true;
      control.setAttribute('aria-controls',editor.id);
      const close=()=>{editor.hidden=true;control.setAttribute('aria-expanded','false');};
      control.addEventListener('click',()=>{
        const open=editor.hidden;
        for(const other of section.querySelectorAll('.cl-candle-picker'))other.hidden=true;
        for(const other of section.querySelectorAll('[data-cl-candle-color]'))other.setAttribute('aria-expanded','false');
        editor.hidden=!open;
        control.setAttribute('aria-expanded',String(open));
      });
      editor.addEventListener('keydown',event=>{
        if(event.key!=='Escape')return;
        event.stopPropagation();
        close();control.focus();
      });
      const swatches=document.createElement('div');
      swatches.className='cl-candle-palette';
      for(const [title,color] of palette){
        const swatch=document.createElement('button');
        swatch.type='button';
        swatch.title=title;
        swatch.setAttribute('aria-label',title);
        swatch.dataset.colorValue=color;
        swatch.style.setProperty('--candle-choice',color);
        swatch.addEventListener('click',()=>{update({...colors,[side]:color});close();control.focus();});
        swatches.append(swatch);
      }
      const form=document.createElement('form');
      const hexLabel=document.createElement('label');
      hexLabel.textContent='Color hexadecimal';
      const input=document.createElement('input');
      input.type='text';input.maxLength=7;input.autocomplete='off';input.spellcheck=false;
      input.addEventListener('input',()=>input.setCustomValidity(''));
      const confirm=document.createElement('button');
      confirm.type='submit';confirm.textContent='Aplicar';
      form.addEventListener('submit',event=>{
        event.preventDefault();
        const raw=input.value.trim();
        const hex=safe(raw.startsWith('#')?raw:'#'+raw,'');
        if(!hex){input.setCustomValidity('Escribe seis dígitos hexadecimales; por ejemplo, #55BBFF.');input.reportValidity();return;}
        update({...colors,[side]:hex});close();control.focus();
      });
      hexLabel.append(input);
      form.append(hexLabel,confirm);
      editor.append(swatches,form);
      row.append(label,control);
      section.append(row,editor);
    }
    const reset=document.createElement('button');
    reset.type='button';
    reset.textContent='Restaurar verde y rojo';
    reset.addEventListener('click',()=>update({...defaults}));
    section.append(reset);
    const previous=[...host.children].find(node=>node.tagName==='P'&&node.textContent.includes('colores de velas verde y rojo'));
    if(previous)previous.replaceWith(section);
    else title.after(section);
    syncInputs();
    const themeHelp=document.querySelector('#clThemeOverlay .cl-theme-help');
    if(themeHelp?.textContent.includes('las velas verde/rojo'))
      themeHelp.textContent='Elige el color de botones, bordes y títulos. Las velas se personalizan por separado en Configuración del gráfico → Interfaz.';
  };
  new MutationObserver(mount).observe(host,{childList:true});
  mount();
})();
