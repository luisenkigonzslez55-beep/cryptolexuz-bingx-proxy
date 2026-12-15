(() => {
  'use strict';
  const root=document.documentElement,key='cryptolexuz-appearance-v1';
  const controls=Array.from(document.querySelectorAll('[data-cl-appearance-choice]'));
  const quick=document.getElementById('clAppearanceQuick');
  const sync=()=>{
    const light=root.dataset.clAppearance==='light',mode=light?'light':'dark';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',light?'#f3f5fb':'#050716');
    if(quick){const label=light?'Cambiar a modo oscuro':'Cambiar a modo claro';quick.textContent=light?'☾':'☀';quick.setAttribute('aria-label',label);quick.title=label;}
    for(const button of controls)button.setAttribute('aria-pressed',String(button.dataset.clAppearanceChoice===mode));
    window.dispatchEvent(new Event('cryptolexuz:appearance'));
  };
  function setMode(mode){
    if(mode==='light')root.dataset.clAppearance='light';else delete root.dataset.clAppearance;
    try{localStorage.setItem(key,mode);}catch{}
    sync();
  }
  for(const button of controls)button.addEventListener('click',()=>setMode(button.dataset.clAppearanceChoice));
  quick?.addEventListener('click',()=>setMode(root.dataset.clAppearance==='light'?'dark':'light'));
  window.addEventListener('storage',e=>{if(e.key!==key)return;if(e.newValue==='light')root.dataset.clAppearance='light';else delete root.dataset.clAppearance;sync();});
  sync();
})();
