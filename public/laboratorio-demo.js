(()=>{'use strict';
const results=document.getElementById('clScreenResults');
const header=results?.querySelector('.cl-screen-title');
if(!header||document.getElementById('clLaboratorio'))return;
const el=document.createElement('section');
el.id='clLaboratorio';el.className='cl-module';
el.innerHTML=`<h2>Laboratorio demo</h2><button type="button" id="clLabToggle" aria-expanded="false" aria-controls="clLabPanel">Simulación</button>
<div id="clLabPanel" hidden>
<p><strong>Vista previa:</strong> velas y marcas de ejemplo. No hay operaciones activas ni avisos.</p>
<p>Saldo inicial: <strong>10,000 USDT ficticios</strong> · <strong>50× / 100×</strong></p>
<div class="cl-lab-chart" role="img" aria-label="Ejemplo: caída por debajo de la zona de entrada long y apertura de cobertura short"></div>
<p class="cl-lab-legend"><span>Zona long</span><span>Cobertura short</span><span>Stop del long</span></p>
</div>
<style>
#clLaboratorio {margin-block:12px}
#clLabToggle {min-height:44px;padding:6px 16px;border:1px solid #818da0;border-radius:9px;background:transparent;color:inherit;font:inherit;font-weight:700}
#clLabPanel[hidden]{display:none!important}
#clLabPanel {padding-top:8px}
#clLabPanel p {margin:6px 0;font-size:.88rem}
.cl-lab-chart {max-width:560px;overflow:hidden;border-radius:9px;background:#101827}
.cl-lab-chart svg {width:100%;height:auto;display:block}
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
el.querySelector('.cl-lab-chart').innerHTML=`<svg viewBox="0 0 320 184" aria-hidden="true"><path d="M14 44H306M14 77H306M14 114H306M14 151H306" stroke="#233245"/><rect x="${x(2)}" y="${y(102)}" width="${306-x(2)}" height="${y(100.5)-y(102)}" fill="#32cc922e"/><line x1="${x(5)}" y1="${y(100.5)}" x2="306" y2="${y(100.5)}" stroke="#fb7897" stroke-dasharray="4 3"/><line x1="${x(2)}" y1="${y(97)}" x2="306" y2="${y(97)}" stroke="#f2b84b" stroke-dasharray="4 3"/>${candles}<circle cx="${x(5)}" cy="${y(100.5)}" r="4" fill="#fb7897"/></svg>`;
})();