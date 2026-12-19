(()=>{'use strict';
const results=document.getElementById('clScreenResults');
const header=results?.querySelector('.cl-screen-title');
if(!header||document.getElementById('clLaboratorio'))return;
const el=document.createElement('section');
el.id='clLaboratorio';el.className='cl-module';
el.innerHTML=`<h2>Laboratorio demo</h2><button type="button" id="clLabToggle" aria-expanded="true" aria-controls="clLabPanel">Simulación</button>
<div id="clLabPanel">
<p><strong>Vista previa:</strong> velas y marcas de ejemplo. No hay operaciones activas ni avisos.</p>
<p>Saldo inicial: <strong>10,000 USDT ficticios</strong> · <strong>50× / 100×</strong></p>
<div id="clLabChartView" tabindex="-1" aria-label="Gráfica del laboratorio demo"><button type="button" id="clLabFull" aria-pressed="false">Pantalla completa</button><label>Activo de la muestra <select id="clLabAsset"><option value="BTC">Bitcoin</option><option value="ETH">Ethereum</option><option value="GOLD">Oro</option><option value="WTI">Petróleo WTI</option></select></label>
<div class="cl-lab-chart" role="img" aria-label="Ejemplo: caída por debajo de la zona de entrada long y apertura de cobertura short"></div>
<p class="cl-lab-legend"><span>Entrada long</span><span>Entrada short de cobertura</span></p>
</div><h3>Historial por activo · muestra</h3><div id="clLabHistory"></div>
</div>
<style>
#clLaboratorio {margin-block:12px}
#clLabToggle {min-height:44px;padding:6px 16px;border:1px solid #818da0;border-radius:9px;background:transparent;color:inherit;font:inherit;font-weight:700}
#clLabPanel[hidden]{display:none!important}
#clLabPanel {padding-top:8px}
#clLabPanel p {margin:6px 0;font-size:.88rem}
#clLabAsset {font:inherit;color:inherit;background:transparent;padding:6px 9px;margin:5px;border:1px solid #818da0;border-radius:8px;min-height:36px}
#clLabChartView {background:#101827;color:#e9eef7;padding:8px;border-radius:9px}
#clLabFull{min-height:44px;margin-right:10px;background:transparent;border:1px solid #818da0;color:inherit;border-radius:8px;padding:6px 10px}
#clLabChartView.is-full {position:fixed;inset:0;z-index:2147483000;overflow:auto;padding:max(10px,env(safe-area-inset-top)) 10px 10px}
#clLabHistory details {padding:8px;border-bottom:1px solid #818da044}
#clLabHistory summary {cursor:pointer;min-height:34px}
.cl-lab-chart {width:100%;overflow:hidden;border-radius:9px;background:#101827}
.cl-lab-chart svg {width:100%;height:clamp(295px,55vh,540px);display:block} #clLabChartView.is-full svg{height:calc(100dvh - 106px)}
.cl-lab-legend {display:flex;flex-wrap:wrap;gap:8px 14px}
.cl-lab-legend span::before {content:"";width:10px;height:10px;display:inline-block;border-radius:2px;background:#249f78;margin-right:5px}
.cl-lab-legend span:nth-child(2)::before {background:#da4369}
.cl-lab-legend span:nth-child(3)::before {background:#b98324}
</style>`;
header.after(el);
const toggle=el.querySelector('#clLabToggle'),panel=el.querySelector('#clLabPanel');
toggle.addEventListener('click',()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));});
const data=[[105,107,104,106],[106,107,103,104],[104,105,101,102],[102,104,101,103],[103,104,100.5,101.2],[101.2,102,98.9,99.6],[99.6,100.7,98.7,100.2],[100.2,100.5,97.6,98.1],[98.1,99,96.5,97.4],[97.4,98.6,96,96.9]];
const y=n=>14+(108-n)*12,x=i=>27+i*26;
const candles=data.map(([o,h,l,c],i)=>{const color=c>=o?'#62e5b3':'#fb7897';
return `<line x1="${x(i)}" y1="${y(h)}" x2="${x(i)}" y2="${y(l)}" stroke="${color}"/><rect x="${x(i)-4}" y="${Math.min(y(o),y(c))}" width="8" height="${Math.max(2,Math.abs(y(o)-y(c)))}" fill="${color}"/>`;}).join('');
const asset=el.querySelector('#clLabAsset'),chart=el.querySelector('.cl-lab-chart');
const samples={BTC:[47000,480,2,5],ETH:[2500,25,2,6],GOLD:[3650,36,3,6],WTI:[65,.65,3,7]};
const money=new Intl.NumberFormat('es-MX',{maximumFractionDigits:2});
const history=el.querySelector('#clLabHistory'),viewer=el.querySelector('#clLabChartView'),full=el.querySelector('#clLabFull');
function setFull(enabled){viewer.classList.toggle('is-full',enabled);full.setAttribute('aria-pressed',String(enabled));full.textContent=enabled?'Salir de pantalla completa':'Pantalla completa';}
full.addEventListener('click',()=>setFull(!viewer.classList.contains('is-full')));
viewer.addEventListener('keydown',event=>{if(event.key==='Escape'&&viewer.classList.contains('is-full')){event.preventDefault();setFull(false);full.focus();}});
const closedExamples=[
  {asset:'BTC',side:'LONG',entry:46700,exit:46655,net:-8.81},
  {asset:'ETH',side:'SHORT',entry:2510,exit:2504,net:7.96},
  {asset:'GOLD',side:'LONG',entry:3652,exit:3660,net:6.94},
  {asset:'WTI',side:'SHORT',entry:65.05,exit:65.11,net:-8.61}
];
const names={BTC:'Bitcoin',ETH:'Ethereum',GOLD:'Oro',WTI:'Petróleo WTI'};
for(const [symbol,name] of Object.entries(names)){
  const rows=closedExamples.filter(row=>row.asset===symbol),details=document.createElement('details');
  const summary=document.createElement('summary'),list=document.createElement('ul'),net=rows.reduce((n,row)=>n+row.net,0);
  summary.textContent=name+' · '+rows.length+' · Neto: '+(net>0?'+':'')+money.format(net)+' USDT ficticios';
  for(const row of rows){const item=document.createElement('li');item.textContent=row.side+' · Entrada '+money.format(row.entry)+' · Salida '+money.format(row.exit)+' · Neto '+money.format(row.net);list.append(item);}
  details.append(summary,list);history.append(details);
}
function render(){
const [p,m,longIndex,shortIndex]=samples[asset.value]||samples.BTC;
const longY=y(data[longIndex][3]),shortY=y(data[shortIndex][3]);
const longPrice=money.format(p+(data[longIndex][3]-102)*m/12);
const shortPrice=money.format(p+(data[shortIndex][3]-102)*m/12);
chart.setAttribute('aria-label',asset.value+' en ejemplo demo. Entrada long '+longPrice+' y entrada short '+shortPrice);
chart.innerHTML=`<svg viewBox="0 0 320 184" aria-hidden="true"><path d="M14 44H306M14 77H306M14 114H306M14 151H306" stroke="#233245"/><line x1="${x(longIndex)}" y1="${longY}" x2="306" y2="${longY}" stroke="#62e5b3" stroke-width="1.5"/><line x1="${x(shortIndex)}" y1="${shortY}" x2="306" y2="${shortY}" stroke="#fb7897" stroke-width="1.5"/><text x="303" y="${longY-3}" text-anchor="end" font-size="9" fill="#62e5b3">LONG ${longPrice}</text><text x="303" y="${shortY-3}" text-anchor="end" font-size="9" fill="#fb7897">SHORT ${shortPrice}</text>${candles}<circle cx="${x(longIndex)}" cy="${longY}" r="3" fill="#62e5b3"/><circle cx="${x(shortIndex)}" cy="${shortY}" r="3" fill="#fb7897"/></svg>`;
}
asset.addEventListener("change", render);render();
})();