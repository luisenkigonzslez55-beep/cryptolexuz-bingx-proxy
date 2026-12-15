(() => {
  'use strict';
  const core=window.CLRetrocesoDemo, engine=window.CryptolexuzSignalsEngine;
  const form=document.getElementById('clRetrocesoForm');
  if (!core || !engine || !form) return;
  const output=document.getElementById('clRetrocesoOutput');
  const button=form.querySelector('button');
  const asset=form.querySelector('select');
  const num=new Intl.NumberFormat('es-MX',{maximumFractionDigits:4});
  form.addEventListener('submit',async e=>{
    e.preventDefault();
    button.disabled=true;
    const symbol=asset.value;
    output.textContent='Cargando velas cerradas de '+symbol+'…';
    try {
      const data=await core.load(symbol,(url)=>fetch(url,{signal:AbortSignal.timeout(25000)}));
      const asOf=Math.floor(Date.now()/1000)-2;
      const result=core.replay(data,engine,{asOf});
      const near=core.proximity(data,asOf);
      const row=(label,s,n)=>label+': '+n+' señales, '+s.closed+' cerradas, '+s.wins+' positivas y '+num.format(s.netR)+' R netas.';
      const list=[symbol+' · '+result.latest.state+(near?' (nivel cercano: '+num.format(near.level)+')':'')];
      const last=result.alerts.at(-1);
      if(last) list.push('Última demo '+last.direction+' · '+new Date(last.time*1000).toLocaleString('es-MX')+' · referencia '+num.format(last.entryPrice)+' · stop '+num.format(last.stopLoss)+' · objetivo '+num.format(last.tp1)+'.');
      list.push(row('Retroceso',result.demo,result.demoComparableSignals));
      list.push(row('Motor actual (5m)',result.base,result.base.signals));
      list.push('Resultados en '+result.comparable+' cierres comparables; solo se comparan puntos con datos completos. R = riesgo inicial de cada operación demo. No incluye deslizamiento.');
      output.replaceChildren(...list.map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));
    } catch(error) { output.textContent='No se pudo completar la prueba: '+error.message+'. Inténtalo de nuevo.'; }
    finally { button.disabled=false; }
  });
})();
