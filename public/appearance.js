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
      editor?.syncWheel?.(color);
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
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const wrapHue=value=>(value%360+360)%360;
  function toHsl(hex){
    const [r,g,b]=hex.slice(1).match(/../g).map(part=>parseInt(part,16)/255);
    const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo,l=(hi+lo)/2;
    if(!d)return {h:0,s:0,l:100*l};
    const h=hi===r?(g-b)/d:hi===g?(b-r)/d+2:(r-g)/d+4;
    return {h:wrapHue(h*60),s:100*d/(1-Math.abs(2*l-1)),l:100*l};
  }
  function toHex({h,s,l}){
    const light=l/100,a=s/100*Math.min(light,1-light);
    return '#'+[0,8,4].map(n=>{
      const k=(n+h/30)%12;
      return Math.round(255*(light-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');
    }).join('');
  }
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
      #clCandleColorControls .cl-candle-picker{color-scheme:dark;background:#111525;color:#edf0fb;border:1px solid #535e77;border-radius:10px;padding:7px;width:min(142px,100%);box-sizing:border-box;margin:3px 0 8px auto;display:grid;gap:4px;justify-items:center}
      #clCandleColorControls .cl-candle-picker[hidden]{display:none}
      #clCandleColorControls .cl-candle-wheel{width:100%;max-width:124px;aspect-ratio:1;box-sizing:border-box;border-radius:50%;position:relative;touch-action:none;cursor:crosshair;background:radial-gradient(circle closest-side,#808080,transparent),conic-gradient(red,#ff0,#0f0,#0ff,#00f,#f0f,red)}
      #clCandleColorControls .cl-candle-wheel:focus-visible{outline:2px solid white;outline-offset:3px}
      #clCandleColorControls .cl-candle-wheel-dot{position:absolute;box-sizing:border-box;width:12px;height:12px;border:2px solid #fff;box-shadow:0 0 0 1px #141414;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none}
      #clCandleColorControls .cl-candle-tone{appearance:none;display:block;box-sizing:border-box;padding:0;max-width:124px;margin:0;width:100%;height:34px;border:0;background:transparent;touch-action:none}
      #clCandleColorControls .cl-candle-tone::-webkit-slider-runnable-track{height:12px;background:var(--tone-track);border:1px solid #8994ad;border-radius:20px}
      #clCandleColorControls .cl-candle-tone::-webkit-slider-thumb{appearance:none;width:15px;height:15px;border-radius:50%;border:2px solid #fff;background:var(--tone-selected);box-shadow:0 0 0 1px #111;margin-top:-2.5px}
      #clCandleColorControls .cl-candle-tone::-moz-range-track{height:12px;background:var(--tone-track);border:1px solid #8994ad;border-radius:20px}
      #clCandleColorControls .cl-candle-tone::-moz-range-thumb{width:12px;height:12px;border-radius:50%;border:2px solid #fff;background:var(--tone-selected)}
    `;
    section.append(css);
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
      const wheel=document.createElement('div');
      wheel.className='cl-candle-wheel';
      wheel.tabIndex=0;
      wheel.setAttribute('role','slider');
      wheel.setAttribute('aria-label','Rueda de color');
      wheel.setAttribute('aria-valuemin','0');
      wheel.setAttribute('aria-valuemax','359');
      const dot=document.createElement('span');
      dot.className='cl-candle-wheel-dot';
      wheel.append(dot);
      const tone=document.createElement('input');
      tone.className='cl-candle-tone';
      tone.type='range';tone.min='0';tone.max='100';
      tone.setAttribute('aria-label','Claridad del color');
      let state=toHsl(colors[side]), rendered=colors[side], pointer=null;
      editor.syncWheel=color=>{
        if(color!==rendered){state=toHsl(color);rendered=color;}
        const angle=state.h*Math.PI/180,radius=state.s*.47;
        dot.style.left=(50+Math.sin(angle)*radius)+'%';
        dot.style.top=(50-Math.cos(angle)*radius)+'%';
        dot.style.background=color;
        wheel.setAttribute('aria-valuenow',String(Math.round(state.h)%360));
        tone.value=String(Math.round(state.l));
        tone.style.setProperty('--tone-track','linear-gradient(to right,#000,'+toHex({...state,l:50})+',#fff)');
        tone.style.setProperty('--tone-selected',color);
      };
      const commit=next=>{
        state=next;rendered=toHex(next);
        update({...colors,[side]:rendered});
      };
      const point=event=>{
        const rect=wheel.getBoundingClientRect();
        const x=event.clientX-rect.left-rect.width/2,y=event.clientY-rect.top-rect.height/2;
        const s=clamp(Math.hypot(x,y)/(.47*rect.width)*100,0,100);
        commit({...state,h:s<1?state.h:wrapHue(Math.atan2(x,-y)*180/Math.PI),s});
      };
      wheel.addEventListener('pointerdown',event=>{
        if(pointer!==null||event.button!==0)return;
        pointer=event.pointerId;wheel.setPointerCapture(pointer);point(event);
      });
      wheel.addEventListener('pointermove',event=>{if(event.pointerId===pointer)point(event);});
      for(const type of ['pointerup','pointercancel','lostpointercapture'])
        wheel.addEventListener(type,event=>{if(event.pointerId===pointer)pointer=null;});
      wheel.addEventListener('keydown',event=>{
        const dir={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[event.key];
        if(!dir)return;
        event.preventDefault();
        commit({...state,h:wrapHue(state.h+dir*(event.shiftKey?15:3)),s:state.s||100});
      });
      tone.addEventListener('input',()=>commit({...state,l:Number(tone.value)}));
      editor.append(wheel,tone);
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
