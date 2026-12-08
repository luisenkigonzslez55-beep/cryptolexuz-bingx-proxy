/* CRYPTOLEXUZ — APP.JS V64 COMPLETO
   Correcciones de sintaxis, indicadores, temporalidades, gráfico y escáner.
   Compatible con Lightweight Charts 4.2.2 y signals-engine.js V2.
  Operaciones opcionales solo en BingX VST demo; nunca en cuenta real.
*/
'use strict';
(() => {
  if (window.__cryptolexuzAppV64) return;
  window.__cryptolexuzAppV64 = true;
  const $ = id => document.getElementById(id);
  const C = { green:'#00f5a0', red:'#ff476c', purple:'#bb52ff', orange:'#ff9a35', blue:'#36c5ff', yellow:'#ffe15a' };
  const GOLD='NCCOGOLD2USD-USDT', OIL='NCCO1OILWTI2USD-USDT';
  const TSLA='NCSKTSLA2USD-USDT', NVDA='NCSKNVDA2USD-USDT', SPCX='NCSKSPCX2USD-USDT', ANT='NCSKANTHROPIC2USD-USDT', DELL='NCSKDELL2USD-USDT', SP500='NCSISP5002USD-USDT';
  const BINGX_PERPETUALS=new Set([GOLD,OIL,TSLA,NVDA,SPCX,ANT,DELL,SP500]);
  const ASSETS=['BTC-USDT','ETH-USDT','BNB-USDT','SOL-USDT','XRP-USDT','DOGE-USDT',GOLD,OIL,TSLA,NVDA,SPCX,ANT,DELL,SP500];
  const ALL_TF=['1m','3m','5m','15m','30m','1h','2h','4h','6h','8h','12h','1d','3d','1w','1M'];
  const SCAN_TF=['5m','15m','1h','1m'];
  const SIGNAL_TF=['5m','15m'];
  const SUMMARY_TF=['5m','15m','30m','1h','4h'];
  const SEC={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'6h':21600,'8h':28800,'12h':43200,'1d':86400,'3d':259200,'1w':604800,'1M':2592000};
  const SETTINGS_KEY='cryptolexuz-chart-settings-v1', HISTORY_KEY='cryptolexuz-v31-history', LEGACY_HISTORY_KEY='cryptolexuz-v16-history';
  const MA_DEFAULT=[{period:55,color:C.orange,width:2,enabled:true},{period:100,color:C.red,width:3,enabled:false},{period:200,color:C.blue,width:2,enabled:false}];
  const EMA_DEFAULT=[{period:21,color:C.purple,width:2,enabled:true}];
  const IND_DEFAULT={VWAP:false,LSR:false,BOLL:false,SAR:false,MACD:false,KDJ:false,WR:false,CCI:false,SKDJ:false,Squeeze:false,MA:true,EMA:true,VOL:true,RSI:true,ADX:false,AO:false,FVG:true,IFVG:false,liquidity:false,sweeps:false,support:false,resistance:false};
  const charts={}, series={}, moving=new Map(), seriesCache=new WeakMap(), timers=[], cache=new Map(), levelLines=[];
  let prefs, rows=[], zones=[], pivots=[], history=[], currentKey='', chartRequest=0, tickerRequest=0, monitorRequest=0, scanRequest=0;
  let chartBusy=false, olderBusy=false, olderExhausted=false, tickerBusy=false, monitorBusy=false, scanBusy=false, verifyBusy=false;
  let chartAgain=false, tickerAgain=false, monitorAgain=false, scanAgain=false;
  let socket=null, socketToken=0, reconnectTimer=null, lastWS=0, scanLast=0, monitorLast=0;
  let resizePending=false, overlayPending=false, syncingRange=false, markerSignature='', levelSignature='', lastRSI='RSI no disponible.';
  let profileAttached=null, lastProfileRows=null, keyLevels=[];
  let activeSpeech=null;
  const now=()=>Math.floor(Date.now()/1000);
  const emit=(name,detail={})=>window.dispatchEvent(new CustomEvent(name,{detail}));
  const put=(id,value)=>{const el=$(id);if(el&&el.textContent!==String(value))el.textContent=String(value);};
  const fmt=(v,n=2)=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
  const safeJSON=(text,fallback)=>{try{return JSON.parse(text)||fallback;}catch{return fallback;}};
  const clone=a=>a.map(x=>({...x}));
  function normalizeLines(input,defaults){
    if(!Array.isArray(input))return clone(defaults);
    return input.slice(0,12).map(x=>({period:Math.max(1,Math.min(1000,Math.round(Number(x.period)||21))),color:/^#[0-9a-f]{6}$/i.test(x.color)?x.color:(defaults.find(d=>d.period===Number(x.period))?.color||C.purple),width:Math.max(1,Math.min(5,Number(x.width)||2)),enabled:x.enabled!==false}));
  }
  function readSettings(){
    let saved={};try{saved=safeJSON(localStorage.getItem(SETTINGS_KEY),{});}catch(e){console.warn('Ajustes:',e);}
    const legacy=Array.isArray(saved.lines)?saved.lines:[];
    return {maLines:normalizeLines(saved.maLines||(legacy.length?legacy.filter(x=>Number(x.period)!==21):null),MA_DEFAULT),emaLines:normalizeLines(saved.emaLines||(legacy.length?legacy.filter(x=>Number(x.period)===21):null),EMA_DEFAULT),height:Math.max(240,Math.min(600,Number(saved.height)||360)),options:{countdown:true,multiperiod:true,bidask:false,priceLabelSize:11,showExtremes:true,bandWidth:1,bandOpacity:65,bandPalette:"classic",bandAverage:true,...saved.options},indicators:{...IND_DEFAULT,...saved.indicators}};
  }
  function saveSettings(){try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(prefs));}catch(e){console.warn('Ajustes:',e);}}
  prefs=readSettings();
  function selection(){const symbol=$('symbol')?.value||'BTC-USDT',bingxPerpetual=BINGX_PERPETUALS.has(symbol);return {symbol,tf:$('interval')?.value||'15m',exchange:bingxPerpetual?'bingx':($('exchange')?.value||'bingx').toLowerCase(),market:bingxPerpetual?'perpetual':($('market')?.value||'perpetual').toLowerCase()};}
  const key=s=>[s.exchange,s.market,s.symbol,s.tf].join('|');
  function syncCommodity(){if(BINGX_PERPETUALS.has($('symbol')?.value)){if($('exchange'))$('exchange').value='bingx';if($('market'))$('market').value='perpetual';}}
  function syncTimeframes(){const s=selection();document.querySelectorAll('[data-tf],[data-cl-tf]').forEach(b=>{const active=(b.dataset.tf||b.dataset.clTf)===s.tf;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});put('chartTitle',s.symbol+' · '+s.tf);}
  function populateTimeframes(){const select=$('interval');if(!select)return;const previous=select.value||'15m',existing=new Map([...select.options].map(o=>[o.value,o])),fragment=document.createDocumentFragment();for(const tf of ALL_TF){const option=existing.get(tf)||document.createElement('option');option.value=tf;option.textContent=tf;fragment.append(option);}select.replaceChildren(fragment);select.value=Object.prototype.hasOwnProperty.call(SEC,previous)?previous:'15m';syncTimeframes();}
  function setTimeframe(tf){if(!Object.prototype.hasOwnProperty.call(SEC,tf)||!$('interval'))return;const select=$('interval');if(select.value!==tf){select.value=tf;select.dispatchEvent(new Event('change',{bubbles:true}));}else syncTimeframes();}
  function connection(label,color=C.yellow){put('connection','● '+label);if($('connection'))$('connection').style.color=color;}
  function timestamp(value){const v=typeof value==='string'&&!/^\d+$/.test(value)?Date.parse(value):Number(value);return Number.isFinite(v)?Math.floor(v>1e12?v/1000:v):NaN;}
  function normalize(payload){
    const source=[payload?.data?.data,payload?.data?.list,payload?.data?.candles,payload?.data,payload?.list,payload?.candles,payload].find(Array.isArray)||[],out=[];
    for(const item of source){if(!item)continue;const a=Array.isArray(item),c={time:timestamp(a?item[0]:item.time??item.timestamp??item.openTime??item.t),open:Number(a?item[1]:item.open??item.o),high:Number(a?item[2]:item.high??item.h),low:Number(a?item[3]:item.low??item.l),close:Number(a?item[4]:item.close??item.c),volume:Number(a?item[5]:item.volume??item.vol??item.v??0)};
      if(Object.values(c).every(Number.isFinite)&&c.time>0&&c.time<=now()+60&&c.low>0&&c.volume>=0&&c.high>=Math.max(c.open,c.close,c.low)&&c.low<=Math.min(c.open,c.close))out.push(c);
    }
    out.sort((a,b)=>a.time-b.time);return [...new Map(out.map(c=>[c.time,c])).values()];
  }
  function closed(data,tf){const seconds=SEC[tf]||60;return data.filter(c=>c.time+seconds<=now()-2);}
  function sma(values,period){const out=Array(values.length).fill(null);period=Math.floor(Number(period));if(period<1||!Number.isFinite(period))return out;let sum=0;for(let i=0;i<values.length;i++){sum+=values[i];if(i>=period)sum-=values[i-period];if(i>=period-1)out[i]=sum/period;}return out;}
  function ema(values,period){const out=Array(values.length).fill(null);period=Math.floor(Number(period));if(period<1||values.length<period)return out;let value=values.slice(0,period).reduce((a,b)=>a+b,0)/period;out[period-1]=value;for(let i=period;i<values.length;i++){value+=(values[i]-value)*2/(period+1);out[i]=value;}return out;}
  function rsi(values,period=14){const out=Array(values.length).fill(null);if(values.length<=period)return out;let gain=0,loss=0;for(let i=1;i<=period;i++){const d=values[i]-values[i-1];gain+=Math.max(0,d);loss+=Math.max(0,-d);}gain/=period;loss/=period;const calc=()=>loss===0?(gain===0?50:100):100-100/(1+gain/loss);out[period]=calc();for(let i=period+1;i<values.length;i++){const d=values[i]-values[i-1];gain=(gain*(period-1)+Math.max(0,d))/period;loss=(loss*(period-1)+Math.max(0,-d))/period;out[i]=calc();}return out;}
  function adx(data,period=14){const n=data.length,ax=Array(n).fill(null),plus=Array(n).fill(null),minus=Array(n).fill(null);if(n<2*period)return {adx:ax,plus,minus};const tr=[],up=[],down=[],dx=[];for(let i=1;i<n;i++){const h=data[i].high-data[i-1].high,l=data[i-1].low-data[i].low;tr[i]=Math.max(data[i].high-data[i].low,Math.abs(data[i].high-data[i-1].close),Math.abs(data[i].low-data[i-1].close));up[i]=h>l&&h>0?h:0;down[i]=l>h&&l>0?l:0;}let t=0,p=0,m=0;for(let i=1;i<=period;i++){t+=tr[i];p+=up[i];m+=down[i];}for(let i=period;i<n;i++){if(i>period){t=t-t/period+tr[i];p=p-p/period+up[i];m=m-m/period+down[i];}plus[i]=t?100*p/t:0;minus[i]=t?100*m/t:0;const sum=plus[i]+minus[i];dx[i]=sum?100*Math.abs(plus[i]-minus[i])/sum:0;}let total=0;for(let i=period;i<2*period;i++)total+=dx[i];ax[2*period-1]=total/period;for(let i=2*period;i<n;i++)ax[i]=(ax[i-1]*(period-1)+dx[i])/period;return {adx:ax,plus,minus};}
  function atr(data,period=14){if(data.length<period+1)return null;const r=[];for(let i=1;i<data.length;i++)r.push(Math.max(data[i].high-data[i].low,Math.abs(data[i].high-data[i-1].close),Math.abs(data[i].low-data[i-1].close)));let v=r.slice(0,period).reduce((a,b)=>a+b,0)/period;for(let i=period;i<r.length;i++)v=(v*(period-1)+r[i])/period;return v;}
  function awesomeOscillator(data){const middle=data.map(c=>(c.high+c.low)/2),fast=sma(middle,5),slow=sma(middle,34);return middle.map((_,i)=>Number.isFinite(fast[i])&&Number.isFinite(slow[i])?fast[i]-slow[i]:null);}
  function lineData(data,values){return data.flatMap((c,i)=>Number.isFinite(values[i])?[{time:c.time,value:values[i]}]:[]);}
  function volumeBar(c){return {time:c.time,value:c.volume,color:c.close>=c.open?'rgba(0,245,160,.7)':'rgba(255,71,108,.7)'};}
  function aoBars(data,values){return data.flatMap((c,i)=>Number.isFinite(values[i])?[{time:c.time,value:values[i],color:!Number.isFinite(values[i-1])||values[i]>=values[i-1]?C.green:C.red}]:[]);}
  function setSeries(target,data,force=false){if(!target)return;const prev=seriesCache.get(target),first=data[0],last=data.at(-1);if(force||!prev||!data.length||prev.length>data.length||prev.first!==first?.time||prev.lastTime>last?.time||data.length>prev.length+1){target.setData(data);}else if(last&&last.time===prev.lastTime){if(last.value!==prev.lastValue||last.color!==prev.lastColor)target.update(last);}else if(last&&last.time>prev.lastTime){target.update(last);}else target.setData(data);seriesCache.set(target,{length:data.length,first:first?.time,lastTime:last?.time,lastValue:last?.value,lastColor:last?.color});}
  function priceLabelSize(){
    return [11,13,16].includes(Number(prefs.options.priceLabelSize))
      ? Number(prefs.options.priceLabelSize) : 11;
  }

  function expandTimeframes(text){
    const words={'1':'un','2':'dos','3':'tres','4':'cuatro','5':'cinco','6':'seis','8':'ocho','12':'doce','15':'quince','30':'treinta'};
    const units={m:['minuto','minutos'],h:['hora','horas'],d:['día','días'],w:['semana','semanas'],M:['mes','meses']};
    return text.replace(/\b(1|2|3|4|5|6|8|12|15|30)\s?([mhdwM])\b/g,(match,count,unit)=>{
      if(!Object.hasOwn(SEC,count+unit))return match;
      const word=count==='1'&&['h','w'].includes(unit)?'una':words[count];
      return word+' '+units[unit][count==='1'?0:1];
    });
  }

  function voiceButton(getText,label='Escuchar explicación'){
    const button=document.createElement('button');
    button.type='button';
    button.textContent='🔊';
    button.setAttribute('aria-label',label);
    const wrapper=document.createElement('span');
    const status=document.createElement('small');
    status.setAttribute('aria-live','polite');
    wrapper.append(button,status);
    button.addEventListener('click',()=>{
      if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){
        status.textContent=' Audio no disponible.';
        return;
      }
      if(activeSpeech){
        const same=activeSpeech.button===button;
        activeSpeech.button.textContent='🔊';
        activeSpeech=null;
        window.speechSynthesis.cancel();
        if(same)return;
      }
      const words=String(getText()||'Explicación pendiente.').trim();
      const utterance=new SpeechSynthesisUtterance(expandTimeframes(words));
      const item={utterance,button};
      utterance.lang='es-MX';
      utterance.rate=.95;
      activeSpeech=item;
      button.textContent='⏹';
      status.textContent='';
      const finish=()=>{
        if(activeSpeech!==item)return;
        button.textContent='🔊';
        activeSpeech=null;
      };
      utterance.onend=finish;
      utterance.onerror=()=>{finish();status.textContent=' Audio no disponible.';};
      window.speechSynthesis.speak(utterance);
    });
    return wrapper;
  }

  function chartLabelControls(){
    const host=$('priceChartArea')||$('chart');
    if(!host||$('clChartLabelControls'))return;
    const bar=document.createElement('div');
    bar.id='clChartLabelControls';
    bar.className='chart-controls';
    const label=document.createElement('label');
    label.textContent='Tamaño de precios ';
    const select=document.createElement('select');
    for(const [size,name] of [[11,'Pequeño'],[13,'Mediano'],[16,'Grande']]){
      select.add(new Option(name,String(size)));
    }
    select.value=String(priceLabelSize());
    label.append(select);
    const extremes=document.createElement('label');
    const checkbox=document.createElement('input');
    checkbox.type='checkbox';
    checkbox.checked=Boolean(prefs.options.showExtremes);
    extremes.append(checkbox,' Máximo y mínimo');
    bar.append(label,extremes);
    for(const [name,key,choices] of [
      ['Grosor de franjas','bandWidth',[['0.55','Delgado'],['1','Medio'],['1.45','Ancho']]],
      ['Color de franjas','bandPalette',[['classic','Rojo y verde'],['contrast','Naranja y azul']]]
    ]){
      const field=document.createElement('label');
      field.textContent=name+' ';
      const picker=document.createElement('select');
      for(const [value,caption] of choices)picker.add(new Option(caption,value));
      picker.value=String(prefs.options[key]);
      picker.addEventListener('change',()=>{
        prefs.options[key]=picker.value;
        saveSettings();
        scheduleOverlay();
      });
      field.append(picker);bar.append(field);
    }
    const opacity=document.createElement('label');
    opacity.textContent='Opacidad ';
    const slider=document.createElement('input');
    slider.type='range';slider.min='15';slider.max='100';
    slider.value=String(prefs.options.bandOpacity);
    slider.addEventListener('input',()=>{
      prefs.options.bandOpacity=Number(slider.value);
      saveSettings();scheduleOverlay();
    });
    opacity.append(slider);bar.append(opacity);
    const average=document.createElement('label');
    const toggle=document.createElement('input');
    toggle.type='checkbox';toggle.checked=prefs.options.bandAverage!==false;
    toggle.addEventListener('change',()=>{
      prefs.options.bandAverage=toggle.checked;
      saveSettings();scheduleOverlay();
    });
    average.append(toggle,' Línea del promedio');bar.append(average);
    host.before(bar);
    select.addEventListener('change',()=>{
      prefs.options.priceLabelSize=Number(select.value);
      saveSettings();
      for(const chart of Object.values(charts))chart.applyOptions({layout:{fontSize:priceLabelSize()}});
      scheduleResize();
    });
    checkbox.addEventListener('change',()=>{
      prefs.options.showExtremes=checkbox.checked;
      saveSettings();
      requestAnimationFrame(()=>requestAnimationFrame(()=>{scheduleResize();scheduleOverlay();}));
    });
  }

  function explanationVoices(){
    for(const [id,label] of [
      ['indicatorReadout','Lectura de medias'],['rsiInterpretation','RSI'],
      ['adxInterpretation','ADX'],['aoInterpretation','AO'],
      ['volumeInterpretation','Volumen'],['detail5','Monitor de cinco minutos'],
      ['detail15','Monitor de quince minutos'],['clV27Stats','Resultados']
    ]){
      const el=$(id);
      if(!el||el.dataset.voiceAdded||(id==='rsiInterpretation'&&$('rsiSpeak')))continue;
      el.dataset.voiceAdded='true';
      el.after(voiceButton(()=>label+'. '+el.textContent,'Escuchar '+label));
    }
  }

  const studyText={
    MA:'Media simple de los cierres. Úsala para comparar el precio con su promedio.',
    EMA:'Media de cierres que da mayor peso a las velas recientes.',
    VOL:'Volumen negociado en cada vela, visible en la parte inferior de la gráfica.',
    RSI:'Mide el impulso de los cambios del cierre.',
    ADX:'Mide la fuerza de la tendencia. La dirección se lee con los indicadores direccionales.',
    AO:'Compara dos medias del precio medio para mostrar cambios de impulso.',
    FVG:'Marca un hueco entre las mechas de la primera y la tercera vela de una secuencia.',
    IFVG:'Marca una zona FVG que el precio atravesó e invalidó en su dirección original.',
    BOLL:'Bandas alrededor de la media de veinte cierres. Se amplían cuando aumenta la dispersión del precio.',
    SAR:'Los puntos del SAR parabólico cambian de lado al detectar una posible reversión.',
    VWAP:'Precio típico ponderado por volumen desde el inicio del día UTC, estimado con las velas intradía cargadas.',
    LSR:'Indicador de referencia de Bybit. Compara la cantidad de cuentas largas con la cantidad de cuentas cortas.',
    MACD:'La diferencia entre las medias exponenciales y su señal ayudan a leer cambios de impulso.',
    KDJ:'Compara el cierre con su rango reciente y suaviza la lectura. La línea J amplifica la diferencia.',
    WR:'Williams compara el cierre con el máximo y mínimo recientes en una escala de menos cien a cero.',
    CCI:'Compara el precio típico con su media y con la desviación reciente.',
    SKDJ:'Estocástico suavizado que compara el cierre con su rango reciente.',
    Squeeze:'Muestra el impulso y marca compresión cuando las bandas de Bollinger quedan dentro del canal de Keltner.'
  };
  const studyValues={
    MA:()=>['ma55Value'],EMA:()=>['ema21Value'],VOL:()=>['volumeInterpretation'],
    RSI:()=>['rsiInterpretation'],ADX:()=>['adxInterpretation'],AO:()=>['aoInterpretation']
  };
  window.CryptolexuzVoiceButton=voiceButton;
  window.CryptolexuzIndicatorStudy=(name)=>{
    const ids=studyValues[name]?.()||['clStudy'+name];
    const value=ids.map(id=>$(id)?.textContent).filter(Boolean).join(' ');
    return [studyText[name],value].filter(Boolean).join(' ');
  };

  function addStudyReading(host,name){
    const reading=document.createElement('p');
    reading.id='clStudy'+name;
    const why=document.createElement('p');
    why.textContent=studyText[name];
    host.append(why,reading,voiceButton(()=>window.CryptolexuzIndicatorStudy(name),'Escuchar '+name));
  }

  function dailyVWAP(data,tf){
    if(!/^[0-9]+[mh]$/.test(tf))return [];
    let day,volume=0,total=0,complete=false;
    return data.map(bar=>{
      const current=Math.floor(bar.time/86400);
      if(current!==day){
        complete=day!==undefined||bar.time%86400===0;
        day=current;volume=0;total=0;
      }
      volume+=bar.volume;
      total+=(bar.high+bar.low+bar.close)/3*bar.volume;
      return complete&&volume>0?total/volume:null;
    });
  }

  const ratioPeriods={'5m':'5min','15m':'15min','30m':'30min','1h':'1h','4h':'4h','1d':'1d'};
  let lsrRequest='',lsrAt=0,lsrToken=0;
  async function updateLongShort(){
    if(!extraSeries.LSR)return;
    const {symbol,market,tf}=selection(), period=ratioPeriods[tf];
    const request=[symbol,market,tf,Boolean(prefs.indicators.LSR)].join('|');
    if(request===lsrRequest&&Date.now()-lsrAt<60000)return;
    const changed=request!==lsrRequest;
    lsrRequest=request;lsrAt=Date.now();
    const token=++lsrToken;
    if(changed)extraSeries.LSR.forEach(series=>series.setData([]));
    if(!prefs.indicators.LSR)return;
    const id='clStudyLSR';
    if(market!=='perpetual'||!period||!symbol.endsWith('-USDT')){
      put(id,'Disponible en perpetuos USDT con intervalos de cinco, quince o treinta minutos, una o cuatro horas, o un día.');
      return;
    }
    if(changed)put(id,'Consultando referencia de Bybit…');
    const url=new URL('https://api.bytick.com/v5/market/account-ratio');
    url.search=new URLSearchParams({category:'linear',symbol:symbol.replace('-',''),period,limit:'100'});
    try{
      const payload=await getJSON(url.href,8000);
      if(token!==lsrToken)return;
      if(payload.retCode!==0||!Array.isArray(payload.result?.list))throw Error('Sin datos');
      const values=new Map();
      for(const row of payload.result.list){
        const time=Math.floor(Number(row.timestamp)/1000),long=Number(row.buyRatio),short=Number(row.sellRatio);
        if(time>0&&row.symbol===symbol.replace('-','')&&long>=0&&short>=0&&Math.abs(long+short-1)<.02){
          values.set(time,{time,long,short});
        }
      }
      const history=[...values.values()].sort((a,b)=>a.time-b.time);
      const last=history.at(-1);
      if(!last)throw Error('Sin datos');
      extraSeries.LSR.forEach((series,i)=>series.setData(history.map(row=>({time:row.time,value:(i?row.short:row.long)*100}))));
      if(changed)charts.LSR.timeScale().fitContent();
      put(id,'Bybit · Largos '+fmt(last.long*100,1)+'% · Cortos '+fmt(last.short*100,1)+'% · '+new Date(last.time*1000).toLocaleString('es-MX'));
    }catch{
      if(token!==lsrToken)return;
      extraSeries.LSR.forEach(series=>series.setData([]));
      put(id,'Referencia de Bybit no disponible en este momento.');
    }
  }

  const extraOscillators={
    MACD:['DIF','DEA','Histograma'],KDJ:['K','D','J'],WR:['Williams %R'],
    CCI:['CCI'],LSR:['Largos %','Cortos %'],SKDJ:['K lenta','D lenta'],Squeeze:['Momentum']
  };
  const extraSeries={};

  function buildExtraIndicators(){
    const palette=[C.blue,C.orange,C.purple];
    for(const [name,count] of [['BOLL',3],['SAR',1],['VWAP',1]]){
      extraSeries[name]=Array.from({length:count},(_,i)=>charts.price.addLineSeries({
        color:palette[i],lineWidth:1,priceLineVisible:false,lastValueVisible:false,
        lineVisible:name!=='SAR',pointMarkersVisible:name==='SAR'
      }));
    }
    const priceHost=$('priceChartArea')||$('chart');
    for(const name of ['BOLL','SAR','VWAP']){
      const panel=document.createElement('section');
      panel.id='clStudyPanel'+name;
      const title=document.createElement('strong');title.textContent=name;
      panel.append(title);
      addStudyReading(panel,name);
      priceHost.after(panel);
    }
    const anchor=$('aoSection')||$('priceChartArea');
    let previous=anchor;
    for(const [name,labels] of Object.entries(extraOscillators)){
      let panel=$(name==='Squeeze'?'squeezeSection':'clIndicator'+name);
      let host=panel?.querySelector('#squeezeChart');
      if(!panel){
        panel=document.createElement('div');
        panel.id='clIndicator'+name;
        panel.className='oscillator-section';
        const title=document.createElement('strong');
        title.textContent=name+' · '+labels.join(' / ');
        host=document.createElement('div');
        panel.append(title,host);
        previous.after(panel);
        previous=panel;
      }
      addStudyReading(panel,name);
      host.style.cssText='width:100%;height:145px;min-width:0';
      const chart=LightweightCharts.createChart(host,chartOptions(145));
      charts[name]=chart;
      extraSeries[name]=labels.map((_,i)=>
        name==='Squeeze'||(name==='MACD'&&i===2)
          ?chart.addHistogramSeries({priceLineVisible:false})
          :chart.addLineSeries({color:palette[i],lineWidth:1,priceLineVisible:false})
      );
      if(window.ResizeObserver)new ResizeObserver(()=>{
        if(host.clientWidth)chart.resize(host.clientWidth,145);
      }).observe(host);
    }
  }

  function updateExtraIndicators(data,force){
    const closes=data.map(bar=>bar.close);
    const typical=data.map(bar=>(bar.high+bar.low+bar.close)/3);
    const average20=sma(closes,20), typical20=sma(typical,20);
    const fast=ema(closes,12), slow=ema(closes,26);
    const dif=fast.map((value,i)=>value!==null&&slow[i]!==null?value-slow[i]:null);
    const signal=Array(25).fill(null).concat(ema(dif.slice(25),9));
    const trueRanges=data.map((bar,i)=>{
      const previous=data[i-1]?.close??bar.close;
      return Math.max(bar.high-bar.low,Math.abs(bar.high-previous),Math.abs(bar.low-previous));
    });
    const averageRange=sma(trueRanges,20);
    const results={};
    const range=(i,period)=>data.slice(i-period+1,i+1);
    const bounds=bars=>[Math.min(...bars.map(bar=>bar.low)),Math.max(...bars.map(bar=>bar.high))];
    const stochastic=period=>closes.map((close,i)=>{
      if(i<period-1)return null;
      const [low,high]=bounds(range(i,period));
      return high===low?50:100*(close-low)/(high-low);
    });
    const smooth=(values,period)=>{
      const start=values.findIndex(Number.isFinite);
      return start<0?values.slice():Array(start).fill(null).concat(sma(values.slice(start),period));
    };
    for(const name of Object.keys(extraSeries)){
      if(name==="LSR")continue;
      if(!prefs.indicators[name]){
        extraSeries[name].forEach(target=>setSeries(target,[],force));
        continue;
      }
      if(name==='VWAP')results[name]=[dailyVWAP(data,selection().tf)];
      if(name==='BOLL'){
        const deviation=closes.map((_,i)=>i<19?null:
          2*Math.sqrt(closes.slice(i-19,i+1).reduce((sum,x)=>sum+(x-average20[i])**2,0)/20));
        results[name]=[average20,average20.map((x,i)=>x===null?null:x+deviation[i]),average20.map((x,i)=>x===null?null:x-deviation[i])];
      }
      if(name==='SAR'){
        let rising=closes[1]>=closes[0], extreme=rising?data[0].high:data[0].low;
        let value=rising?data[0].low:data[0].high, factor=.02;
        results[name]=[data.map((bar,i)=>{
          if(i===0)return null;
          const previous=data[i-1], before=data[Math.max(0,i-2)];
          value+=factor*(extreme-value);
          value=rising?Math.min(value,previous.low,before.low):Math.max(value,previous.high,before.high);
          if(rising?bar.low<value:bar.high>value){
            rising=!rising;value=extreme;extreme=rising?bar.high:bar.low;factor=.02;
          }else if(rising?bar.high>extreme:bar.low<extreme){
            extreme=rising?bar.high:bar.low;factor=Math.min(.2,factor+.02);
          }
          return value;
        })];
      }
      if(name==='MACD')results[name]=[dif,signal,dif.map((x,i)=>signal[i]==null?null:x-signal[i])];
      if(name==='WR')results[name]=[stochastic(14).map(x=>x===null?null:x-100)];
      if(name==='CCI')results[name]=[typical.map((x,i)=>{
        if(i<19)return null;
        const mean=typical20[i],deviation=typical.slice(i-19,i+1).reduce((sum,y)=>sum+Math.abs(y-mean),0)/20;
        return deviation?(x-mean)/(.015*deviation):0;
      })];
      if(name==='KDJ'){
        let k=50,d=50;
        const pairs=stochastic(9).map(x=>{
          if(x===null)return [null,null,null];
          k=(2*k+x)/3;d=(2*d+k)/3;
          return [k,d,3*k-2*d];
        });
        results[name]=[0,1,2].map(i=>pairs.map(pair=>pair[i]));
      }
      if(name==='SKDJ'){
        const k=smooth(smooth(stochastic(9),3),3);
        results[name]=[k,smooth(k,3)];
      }
      if(name==='Squeeze'){
        const raw=closes.map((x,i)=>{
          if(i<19)return null;
          const [low,high]=bounds(range(i,20));
          return x-((low+high)/2+average20[i])/2;
        });
        const squeezed=closes.map((_,i)=>{
          if(i<19||!averageRange[i])return false;
          const variance=closes.slice(i-19,i+1).reduce((sum,x)=>sum+(x-average20[i])**2,0)/20;
          return 2*Math.sqrt(variance)<1.5*averageRange[i];
        });
        const momentum=raw.map((_,i)=>{
          if(i<38)return null;
          const center=9.5,window=raw.slice(i-19,i+1);
          const mean=window.reduce((sum,x)=>sum+x,0)/20;
          const slope=window.reduce((sum,x,j)=>sum+(j-center)*(x-mean),0)/665;
          return mean+slope*center;
        });
        results[name]=[momentum];
        const latest=momentum.at(-1);
        put('squeezeValue',latest==null?'—':
          fmt(latest,2)+(squeezed.at(-1)?' · Compresión':' · Sin compresión'));
      }
      const latest=results[name].map(values=>values.at(-1)).filter(Number.isFinite);
      const readout=latest.length?latest.map((value,i)=>{
        const label=extraOscillators[name]?.[i]??(['Media','Superior','Inferior'][i]);
        return (name==='VWAP'||name==='SAR'?'Valor':label)+' '+fmt(value,4);
      }).join(' · '):name==='VWAP'?'Disponible con velas intradía y sesión UTC completa.':'Esperando historial suficiente.';
      put('clStudy'+name,name==='Squeeze'?$('squeezeValue')?.textContent||readout:readout);
      results[name].forEach((values,i)=>{
        const bars=name==='Squeeze'||(name==='MACD'&&i===2);
        const points=lineData(data,values);
        setSeries(extraSeries[name][i],bars?points.map(point=>({...point,color:point.value>=0?C.green:C.red})):points,force);
      });
    }
  }

  function syncExtraIndicators(){
    for(const name of [...Object.keys(extraOscillators),'BOLL','SAR','VWAP']){
      const panel=$('clStudyPanel'+name)||$(name==='Squeeze'?'squeezeSection':'clIndicator'+name);
      if(panel)panel.hidden=!prefs.indicators[name];
    }
  }

  function chartOptions(height){return {width:Math.max(300,$('chart')?.clientWidth||300),height,layout:{background:{type:'solid',color:'#000000'},textColor:'#c9d3ee',fontSize:priceLabelSize()},grid:{vertLines:{color:'#141414'},horzLines:{color:'#141414'}},rightPriceScale:{borderColor:'#343434',minimumWidth:65},timeScale:{borderColor:'#343434',timeVisible:true,secondsVisible:false,rightOffset:5,barSpacing:9,minBarSpacing:2},crosshair:{mode:LightweightCharts.CrosshairMode.Normal},handleScroll:{mouseWheel:false,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:true},kineticScroll:{touch:true,mouse:true}};}
  function range(){try{const r=charts.price?.timeScale().getVisibleLogicalRange();return Number.isFinite(r?.from)&&Number.isFinite(r?.to)?{from:r.from,to:r.to}:null;}catch{return null;}}
  function restore(r){if(!r||!charts.price)return;try{charts.price.timeScale().setVisibleLogicalRange(r);}catch{}}
  function resetView(){if(!charts.price||!rows.length)return;restore({from:Math.max(0,rows.length-50),to:rows.length+3});}
  function syncRanges(r){if(syncingRange||!r||!Number.isFinite(r.from)||!Number.isFinite(r.to))return;syncingRange=true;try{for(const name of ['rsi','adx','ao',...Object.keys(extraOscillators).filter(name=>name!=='LSR')]){if(charts[name]){const old=charts[name].timeScale().getVisibleLogicalRange();if(!old||Math.abs(old.from-r.from)>.05||Math.abs(old.to-r.to)>.05)charts[name].timeScale().setVisibleLogicalRange(r);}}}catch{}finally{syncingRange=false;}scheduleOverlay();}
  function resize(){for(const [name,id,height] of [['price','chart',360],['rsi','rsiChart',145],['adx','adxChart',145],['ao','aoChart',145]]){const el=$(id);if(!charts[name]||!el||el.clientWidth<1)continue;const h=name==='price'?Math.max(240,el.clientHeight||prefs.height):height;charts[name].resize(Math.round(el.clientWidth),Math.round(h));}resizeCanvas();scheduleOverlay();redrawModules();}
  function scheduleResize(){if(resizePending)return;resizePending=true;requestAnimationFrame(()=>{resizePending=false;resize();});}
  function resizeCanvas(){const c=$('zonesCanvas'),a=$('priceChartArea');if(!c||!a||!a.clientWidth||!a.clientHeight)return;const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(a.clientWidth*dpr),h=Math.round(a.clientHeight*dpr);if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;c.style.pointerEvents='none';c.getContext('2d')?.setTransform(dpr,0,0,dpr,0,0);}
  function scheduleOverlay(){if(overlayPending)return;overlayPending=true;requestAnimationFrame(()=>{overlayPending=false;drawFullWidthBands();});}
  function redrawModules(){for(const name of ['CryptolexuzFibonacci','CryptolexuzRangeBoxes','CryptolexuzVolumeProfile']){try{window[name]?.redraw?.();}catch(e){console.warn(name,e);}}}
  function announceReady(){if(!charts.price||!series.price)return;const chart=charts.price,candle=series.price;window.CryptolexuzChart={chart,chartApi:chart,candle,candleSeries:candle,applyOptions:x=>chart.applyOptions(x),timeScale:()=>chart.timeScale(),getRows:()=>rows,getCandles:()=>rows,getSelection:selection,resetView,resize};window.clChart=chart;window.chartApi=chart;emit('cryptolexuz:chart-ready',{chart,candle,candleSeries:candle,rows,candles:rows,getRows:()=>rows,getSelection:selection});}
  function attachProfile(){const p=window.CryptolexuzVolumeProfile||window.CRYPTOLEXUZ_VOLUME_PROFILE;if(!p||!charts.price||!series.price||p===profileAttached)return;try{p.attach?.(charts.price,series.price,{getRows:()=>rows,getCandles:()=>rows,getSelection:selection});profileAttached=p;}catch(e){console.warn('Volume Profile:',e);}}
  function updateModules(force=false){attachProfile();const p=window.CryptolexuzVolumeProfile||window.CRYPTOLEXUZ_VOLUME_PROFILE;if(p&&lastProfileRows!==rows){try{if(typeof p.setData==='function')p.setData(rows);else p.updateData?.(rows);lastProfileRows=rows;}catch(e){console.warn('Volume Profile:',e);}}emit('cryptolexuz:candles-updated',{chart:charts.price,candle:series.price,candleSeries:series.price,rows,candles:rows,selection:selection(),force});if(force)redrawModules();}
  function movingConfigurations(){return [...prefs.maLines.map(x=>({...x,method:'sma',enabled:x.enabled!==false&&prefs.indicators.MA!==false})),...prefs.emaLines.map(x=>({...x,method:'ema',enabled:x.enabled!==false&&prefs.indicators.EMA!==false}))];}
  function rebuildMoving(){if(!charts.price)return;const wanted=new Set();for(const conf of movingConfigurations()){const id=conf.method+':'+conf.period;wanted.add(id);let item=moving.get(id);if(!item){item=charts.price.addLineSeries({color:conf.color,lineWidth:conf.width,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});moving.set(id,item);}else item.applyOptions({color:conf.color,lineWidth:conf.width});}for(const [id,item] of moving){if(!wanted.has(id)){try{charts.price.removeSeries(item);}catch{}seriesCache.delete(item);moving.delete(id);}}}
  function updateMoving(closes,force=false){rebuildMoving();for(const conf of movingConfigurations()){const target=moving.get(conf.method+':'+conf.period),values=conf.enabled?(conf.method==='ema'?ema(closes,conf.period):sma(closes,conf.period)):[];setSeries(target,conf.enabled?lineData(rows,values):[],force);}}
  const namedLines={ema21:['ema',21],ma55:['sma',55],ma100:['sma',100],ma200:['sma',200]};
  const indicatorMap={vwap:"VWAP",lsr:"LSR",boll:'BOLL',sar:'SAR',macd:'MACD',kdj:'KDJ',wr:'WR',cci:'CCI',skdj:'SKDJ',squeeze:'Squeeze',rsi:'RSI',adx:'ADX',ao:'AO',volume:'VOL',vol:'VOL',fvg:'FVG',ifvg:'IFVG',liquidity:'liquidity',sweeps:'sweeps',support:'support',resistance:'resistance',ma:'MA',ema:'EMA'};
  function indicatorActive(name){name=String(name||'').toLowerCase();if(namedLines[name]){const [method,period]=namedLines[name],group=method==='ema'?'EMA':'MA',list=method==='ema'?prefs.emaLines:prefs.maLines;return prefs.indicators[group]!==false&&list.some(x=>x.period===period&&x.enabled!==false);}const k=indicatorMap[name];return k?prefs.indicators[k]!==false:false;}
  function updateButtons(){document.querySelectorAll('[data-indicator],[data-osc]').forEach(b=>{const name=String(b.dataset.indicator||b.dataset.osc||'').toLowerCase(),active=indicatorActive(name);if(!indicatorMap[name]&&!namedLines[name]){b.setAttribute('aria-disabled','true');return;}b.removeAttribute('aria-disabled');b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}
  function updatePanelVisibility(){syncExtraIndicators();void updateLongShort();for(const [id,name] of [['rsiSection','RSI'],['adxSection','ADX'],['aoSection','AO']])if($(id))$(id).hidden=!prefs.indicators[name];const volumeHost=$('volumeChart');
    if(volumeHost){volumeHost.hidden=true;volumeHost.style.display='none';}
    const volumeEnabled=Boolean(prefs.indicators.VOL);
    series.volume?.applyOptions({visible:volumeEnabled});
    charts.price?.priceScale('right').applyOptions({scaleMargins:{top:.09,bottom:volumeEnabled?.23:.10}});scheduleResize();}
  function setIndicator(name,active){name=String(name||'').toLowerCase();if(namedLines[name]){const [method,period]=namedLines[name],group=method==='ema'?'EMA':'MA',list=method==='ema'?prefs.emaLines:prefs.maLines;let line=list.find(x=>x.period===period);if(!line){const d=(method==='ema'?EMA_DEFAULT:MA_DEFAULT).find(x=>x.period===period);line={...(d||{period,color:C.purple,width:2,enabled:false})};list.push(line);}line.enabled=Boolean(active);if(active)prefs.indicators[group]=true;}else{const k=indicatorMap[name];if(!k)return;prefs.indicators[k]=Boolean(active);}saveSettings();updateButtons();updatePanelVisibility();if(rows.length)updateIndicators(true);else updateLevels();emit('cryptolexuz:indicator-state-updated',{settings:prefs});}
  function toggleIndicator(name){setIndicator(name,!indicatorActive(name));}
  function applySavedIndicators(){prefs=readSettings();updateButtons();updatePanelVisibility();if($('chart'))$('chart').style.height=prefs.height+'px';if(rows.length)updateIndicators(true);scheduleResize();}
  function createCharts(){if(!window.LightweightCharts||!$('chart')){put('message','No se pudo cargar Lightweight Charts.');connection('Error de gráfica',C.red);return false;}charts.price=LightweightCharts.createChart($('chart'),chartOptions(prefs.height));series.price=charts.price.addCandlestickSeries({upColor:C.green,downColor:C.red,wickUpColor:C.green,wickDownColor:C.red,borderVisible:false});rebuildMoving();for(const [name,id,height] of [['rsi','rsiChart',145],['adx','adxChart',145],['ao','aoChart',145]])if($(id))charts[name]=LightweightCharts.createChart($(id),chartOptions(height));series.volume=charts.price.addHistogramSeries({priceFormat:{type:'volume'},priceScaleId:'volume-overlay',priceLineVisible:false,lastValueVisible:false,base:0});series.volume.priceScale().applyOptions({scaleMargins:{top:.79,bottom:0}});updatePanelVisibility();if(charts.rsi){series.rsi=charts.rsi.addLineSeries({color:C.purple,lineWidth:2,priceLineVisible:false});for(const level of [30,50,70])series.rsi.createPriceLine({price:level,color:'#657399',lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:true});}if(charts.adx)for(const [name,color] of [['adx',C.yellow],['plus',C.green],['minus',C.red]])series[name]=charts.adx.addLineSeries({color,lineWidth:2,priceLineVisible:false});if(charts.ao){series.ao=charts.ao.addHistogramSeries({priceFormat:{type:'price',precision:5,minMove:.00001},priceScaleId:''});series.ao.createPriceLine({price:0,color:'#657399',lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:true});}buildExtraIndicators();updatePanelVisibility();charts.price.timeScale().subscribeVisibleLogicalRangeChange(syncRanges);charts.price.timeScale().subscribeVisibleLogicalRangeChange(loadOlderWhenNeeded);$('chart').style.touchAction='pan-y';if($('zonesCanvas'))$('zonesCanvas').style.pointerEvents='none';if(window.ResizeObserver){const observer=new ResizeObserver(scheduleResize);for(const id of ['chart','rsiChart','adxChart','aoChart'])if($(id))observer.observe($(id));}window.addEventListener('resize',scheduleResize);try{window.CryptolexuzFibonacci?.attach?.(charts.price,series.price,{getRows:()=>rows,getSelection:selection});}catch(e){console.warn('Fibonacci:',e);}announceReady();attachProfile();setTimeout(scheduleResize,150);return true;}
  function detectPivots(data,limit=40){const result=[];for(let i=4;i<data.length-4;i++){const neighbors=data.slice(i-4,i+5);if(neighbors.every((c,j)=>j===4||c.high<data[i].high))result.push({index:i,price:data[i].high,type:'high'});if(neighbors.every((c,j)=>j===4||c.low>data[i].low))result.push({index:i,price:data[i].low,type:'low'});}return result.slice(-limit);}
  function detectFVG(data){
    const result=[];
    for(let i=2;i<data.length;i++){
      const first=data[i-2],last=data[i];
      const bull=last.low>first.high;
      if(!bull&&last.high>=first.low)continue;
      const top=bull?last.low:first.low;
      const bottom=bull?first.high:last.high;
      if((top-bottom)/((top+bottom)/2)<.00035)continue;
      let inversion=-1, filled=false;
      for(let j=i+1;j<data.length;j++){
        const bar=data[j];
        if(bull?bar.low<=bottom:bar.high>=top)filled=true;
        if(bull?bar.close<bottom:bar.close>top){inversion=j;break;}
      }
      if(inversion<0){
        if(!filled)result.push({start:i,top,bottom,bull,inverted:false});
        continue;
      }
      const invalidated=data.slice(inversion+1).some(bar=>bull?bar.close>top:bar.close<bottom);
      if(!invalidated)result.push({start:inversion,top,bottom,bull:!bull,inverted:true});
    }
    return result;
  }
  function detectSweeps(data){const result=[];for(let i=20;i<data.length-1;i++){const previous=data.slice(i-20,i),high=Math.max(...previous.map(c=>c.high)),low=Math.min(...previous.map(c=>c.low));if(data[i].high>high&&data[i].close<high)result.push({time:data[i].time,position:'aboveBar',color:C.red,shape:'arrowDown',text:'Barrido ↑'});if(data[i].low<low&&data[i].close>low)result.push({time:data[i].time,position:'belowBar',color:C.green,shape:'arrowUp',text:'Barrido ↓'});}return result.slice(-25);}
  function updateLevels(){
    if(!series.price)return;
    const candles=closed(rows,selection().tf);
    const current=rows.at(-1)?.close;
    const levels=[];
    if(candles.length>=9&&current>0){
      const typicalRange=atr(candles)??0;
      const tolerance=Math.max(current*0.0005,typicalRange*0.25);
      const swings=detectPivots(candles,candles.length*2);
      for(const [control,type,label,color] of [
        ['support','low','Soporte',C.green],
        ['resistance','high','Resistencia',C.red]
      ]){
        if(!prefs.indicators[control])continue;
        const groups=[];
        for(const swing of swings.filter(item=>item.type===type).sort((a,b)=>a.price-b.price)){
          let group=groups.at(-1);
          if(!group||swing.price-group.low>tolerance){
            group={low:swing.price,high:swing.price,touches:0,total:0,recentReaction:0};
            groups.push(group);
          }
          group.high=swing.price;
          group.touches++;
          group.total+=swing.price;
          if(swing.index>=candles.length-60){
            const closes=candles.slice(swing.index,swing.index+5).map(candle=>candle.close);
            const reaction=type==='high'
              ? swing.price-Math.min(...closes)
              : Math.max(...closes)-swing.price;
            group.recentReaction=Math.max(group.recentReaction,reaction);
          }
        }
        const candidates=groups
          .filter(group=>type==='low'?group.high<current:group.low>current)
          .map(group=>({...group,price:group.total/group.touches}));
        candidates.sort((a,b)=>b.touches-a.touches||Math.abs(a.price-current)-Math.abs(b.price-current));
        const selected=candidates.slice(0,3);
        const strongest=selected[0]?.touches>=2?selected[0]:null;
        const recentRejection=candidates.reduce((best,group)=>
          !best||group.recentReaction>best.recentReaction?group:best,null);
        if(recentRejection&&recentRejection.recentReaction>=Math.max(typicalRange*2,current*.005)&&!selected.includes(recentRejection)){
          selected.splice(2,1,recentRejection);
        }
        selected.sort((a,b)=>Math.abs(a.price-current)-Math.abs(b.price-current));
        selected.forEach((group,index)=>levels.push({
          ...group,title:label+' '+(index+1),color,strong:group===strongest,rejection:group===recentRejection&&group.recentReaction>=Math.max(typicalRange*2,current*.005)
        }));
      }
    }
    const signature=JSON.stringify(levels);
    if(signature!==levelSignature){
      levelSignature=signature;
      keyLevels=levels;
      for(const line of levelLines)try{series.price.removePriceLine(line);}catch{}
      levelLines.length=0;
      for(const level of levels)levelLines.push(series.price.createPriceLine({
        price:level.price,color:level.color,
        lineVisible:false,lineWidth:1,lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:true
      }));
      scheduleOverlay();
    }
    const host=$('priceChartArea')||$('chart');
    if(!host)return;
    let summary=$('clKeyLevelSummary');
    if(!summary){
      summary=document.createElement('section');
      summary.id='clKeyLevelSummary';
      summary.style.cssText='padding:10px 12px;font-size:13px;line-height:1.5';
      const reading=document.createElement('div');
      reading.id='clKeyLevelReading';
      reading.hidden=true;
      const toggle=document.createElement('button');
      toggle.type='button';
      toggle.className='cl-readout-toggle';
      toggle.textContent='Ver más';
      toggle.setAttribute('aria-expanded','false');
      toggle.setAttribute('aria-controls','clKeyLevelReading');
      toggle.addEventListener('click',()=>{
        const expanded=toggle.getAttribute('aria-expanded')!=='true';
        toggle.setAttribute('aria-expanded',String(expanded));
        toggle.textContent=expanded?'Ver menos':'Ver más';
        reading.hidden=!expanded;
      });
      summary.append(voiceButton(()=>reading.textContent,'Escuchar resumen de zonas'),toggle,reading);
      host.after(summary);
    }
    summary.hidden=!prefs.indicators.support&&!prefs.indicators.resistance;
    const lines=[];
    for(const [control,label] of [['support','Soporte'],['resistance','Resistencia']]){
      if(!prefs.indicators[control])continue;
      const group=levels.filter(level=>level.title.startsWith(label));
      if(!group.length)lines.push(label+': sin nivel detectado de este lado del precio.');
      for(const [index,level] of group.entries()){
        const edge=control==='support'?level.high:level.low;
        const distance=Math.abs(edge-current)/current*100;
        const price=level.low===level.high?priceText(level.low):priceText(level.low)+'–'+priceText(level.high);
        lines.push(level.title+': '+price+' · Promedio '+priceText(level.price)+' · '+(control==='support'?'Bajada':'Subida')+' de '+fmt(distance,2)+'% hasta la zona'+
          ' · '+level.touches+(level.touches===1?' giro':' giros')+(level.strong?' · Más fuerte por giros':'')+(level.rejection?' · Mayor rechazo reciente':'')+
          (index===0?' · Más cercano':''));
      }
    }
    const message=summary.hidden?'':['Soportes y resistencias · '+selection().tf,...lines].join('\n');
    const reading=$('clKeyLevelReading');
    const explanation=message?message+'\nLa zona más fuerte reúne más giros confirmados. La distancia se mide hasta el borde más cercano.':'';
    if(reading&&reading.textContent!==explanation)reading.textContent=explanation;
    summary.style.whiteSpace='pre-line';
  }
  function drawFullWidthBands(){
    const chart=$('chart');
    if(!chart||!charts.price||!series.price||!chart.clientWidth||!chart.clientHeight)return;
    let canvas=$('clKeyBandsCanvas');
    if(!canvas){
      canvas=document.createElement('canvas');
      canvas.id='clKeyBandsCanvas';
      canvas.setAttribute('aria-hidden','true');
      canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none';
      if(getComputedStyle(chart).position==='static')chart.style.position='relative';
      chart.append(canvas);
    }
    const width=chart.clientWidth,height=chart.clientHeight;
    const dpr=Math.min(window.devicePixelRatio||1,2);
    if(canvas.width!==Math.round(width*dpr))canvas.width=Math.round(width*dpr);
    if(canvas.height!==Math.round(height*dpr))canvas.height=Math.round(height*dpr);
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,width,height);
    drawZones(ctx,width,height);
    drawKeyBands(ctx,width,height);
    drawVisibleExtremes(ctx,width,height);
  }

  function drawVisibleExtremes(ctx, width, height){
    if(!prefs.options.showExtremes)return;
    const scale=charts.price.timeScale();
    const paneWidth=width-charts.price.priceScale('right').width();
    const paneHeight=height-scale.height();
    const visible=scale.getVisibleLogicalRange();
    if(!visible||paneWidth<=0||paneHeight<=0)return;
    let highest, lowest;
    for(const candle of rows){
      const x=scale.timeToCoordinate(candle.time);
      if(!Number.isFinite(x)||x<0||x>=paneWidth)continue;
      if(!highest||candle.high>highest.price)highest={x,price:candle.high};
      if(!lowest||candle.low<lowest.price)lowest={x,price:candle.low};
    }
    ctx.save();
    ctx.beginPath();ctx.rect(0,0,paneWidth,paneHeight);ctx.clip();
    const fontSize=Math.max(10,Math.min(13,priceLabelSize())),gap=6,leader=9;
    ctx.font=fontSize+'px system-ui, sans-serif';ctx.textBaseline='middle';
    ctx.fillStyle='#b8bfce';ctx.strokeStyle='#8992a2';ctx.lineWidth=1;
    for(const [point,direction] of [[highest,-1],[lowest,1]]){
      if(!point)continue;
      const y=series.price.priceToCoordinate(point.price);
      if(!Number.isFinite(y)||y<0||y>=paneHeight)continue;
      const label=priceText(point.price),textWidth=ctx.measureText(label).width;
      const rightFits=point.x+leader+gap+textWidth+3<=paneWidth;
      const leftFits=point.x-leader-gap-textWidth>=2;
      const right=rightFits||!leftFits;
      const elbowX=point.x+(right?leader:-leader);
      const labelX=right?elbowX+gap:elbowX-gap-textWidth;
      const labelY=Math.max(fontSize/2+1,Math.min(paneHeight-fontSize/2-1,y+direction*8));
      const verticalY=y+direction*6;
      ctx.beginPath();ctx.moveTo(point.x,y);ctx.lineTo(point.x,verticalY);ctx.lineTo(elbowX,verticalY);ctx.stroke();
      ctx.fillText(label,labelX,labelY);
    }
    ctx.restore();
  }

  function drawKeyBands(ctx,width,height){
    const paneWidth=Math.max(0,width-(charts.price.priceScale('right').width?.()||65));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,0,paneWidth,height);
    ctx.clip();
    for(const level of keyLevels){
      const top=series.price.priceToCoordinate(level.high);
      const bottom=series.price.priceToCoordinate(level.low);
      const average=series.price.priceToCoordinate(level.price);
      if(![top,bottom,average].every(Number.isFinite))continue;
      const width=Number(prefs.options.bandWidth)||1;
      const thickness=Math.max(6,Math.abs(bottom-top)*width);
      const y=(top+bottom-thickness)/2;
      const contrast=prefs.options.bandPalette==='contrast';
      ctx.fillStyle=contrast?(level.color===C.green?C.blue:C.orange):level.color;
      ctx.globalAlpha=(level.strong?.62:.43)*Math.max(.15,Math.min(1,Number(prefs.options.bandOpacity)/100||.65));
      ctx.fillRect(0,y,paneWidth,thickness);
      if(prefs.options.bandAverage!==false){
        ctx.globalAlpha=level.strong?.70:.45;
        ctx.fillRect(0,average,paneWidth,1);
      }
    }
    ctx.restore();
  }
  function drawZones(ctx,width,height){
    const paneWidth=width-(charts.price.priceScale('right').width?.()||65);
    const scale=charts.price.timeScale();
    ctx.save();
    ctx.beginPath();
    ctx.rect(0,0,paneWidth,height);
    ctx.clip();
    const visible=[];
    for(const zone of zones){
      if(!prefs.indicators[zone.inverted?'IFVG':'FVG'])continue;
      const x=scale.logicalToCoordinate(zone.start);
      const y1=series.price.priceToCoordinate(zone.top);
      const y2=series.price.priceToCoordinate(zone.bottom);
      if(![x,y1,y2].every(Number.isFinite)||x>=paneWidth||y2<0||y1>height)continue;
      visible.push({zone,x,y1,y2});
    }
    for(const {zone,x,y1,y2} of visible.slice(-25)){
      const left=Math.max(0,x),top=Math.max(0,Math.min(y1,y2));
      const bottom=Math.min(height,Math.max(y1,y2));
      const color=zone.inverted?'#ffd96a':zone.bull?'#33dca6':'#ff628e';
      ctx.fillStyle=color;ctx.globalAlpha=.18;
      ctx.fillRect(left,top,paneWidth-left,Math.max(2,bottom-top));
      ctx.strokeStyle=color;ctx.globalAlpha=.62;
      ctx.strokeRect(left,top,paneWidth-left,Math.max(2,bottom-top));
      if(bottom-top>=14&&paneWidth-left>=35){
        ctx.font='bold 10px system-ui';ctx.globalAlpha=.94;
        ctx.fillText(zone.inverted?'IFVG':'FVG',left+4,top+11);
      }
    }
    ctx.restore();
  }
  function updateIndicators(force=false){if(!rows.length||!series.price)return;updateExtraIndicators(rows,force);void updateLongShort();const closes=rows.map(c=>c.close),e=ema(closes,21),m=sma(closes,55),rv=rsi(closes),av=adx(rows),ao=awesomeOscillator(rows);updateMoving(closes,force);setSeries(series.rsi,prefs.indicators.RSI?lineData(rows,rv):[],force);for(const [name,values] of [['adx',av.adx],['plus',av.plus],['minus',av.minus]])setSeries(series[name],prefs.indicators.ADX?lineData(rows,values):[],force);setSeries(series.ao,prefs.indicators.AO?aoBars(rows,ao):[],force);const valid=closed(rows,selection().tf),last=valid.at(-1),index=last?rows.findIndex(c=>c.time===last.time):-1;if(index>=0){for(const [id,value,digits] of [['ema21Value',e[index],2],['ma55Value',m[index],2],['rsiValue',rv[index],1],['adxValue',av.adx[index],1],['rsiChartValue',rv[index],1],['adxChartValue',av.adx[index],1],['aoValue',ao[index],5]])put(id,fmt(value,digits));const r=rv[index];lastRSI=!Number.isFinite(r)?'RSI no disponible.':r<30?'RSI en sobreventa; rebote no confirmado.':r>70?'RSI en sobrecompra; caída no confirmada.':r>=50?'RSI con predominio comprador.':'RSI con predominio vendedor.';put('rsiInterpretation',lastRSI);const strength=av.adx[index];put('adxInterpretation',Number.isFinite(strength)?'ADX '+fmt(strength,1)+(strength>=25?'. Tendencia con fuerza.':'. Tendencia débil.'):'ADX no disponible.');const a=ao[index],p=ao[index-1];put('aoInterpretation',!Number.isFinite(a)?'AO sin historial suficiente.':p<=0&&a>0?'AO: cruce alcista de cero.':p>=0&&a<0?'AO: cruce bajista de cero.':a>0&&a>p?'AO positivo y aumentando.':a>0?'AO positivo, perdiendo impulso.':a<p?'AO negativo y descendiendo.':'AO negativo, recuperando impulso.');const trend=Number.isFinite(e[index])&&Number.isFinite(m[index])?(closes[index]>e[index]&&e[index]>m[index]?'Sesgo alcista':closes[index]<e[index]&&e[index]<m[index]?'Sesgo bajista':'Mercado mixto'):'Historial insuficiente';put('indicatorReadout',trend+'. '+lastRSI);}const previous=valid.slice(-21,-1);if(last&&previous.length===20){const avg=previous.reduce((s,c)=>s+c.volume,0)/20;put('volumeInterpretation',avg?'Volumen de última vela cerrada: '+fmt(last.volume/avg,2)+' veces el promedio.':'Volumen insuficiente.');}pivots=detectPivots(rows);zones=detectFVG(valid);const markers=prefs.indicators.sweeps?detectSweeps(rows):[],signature=JSON.stringify(markers);if(markerSignature!==signature){series.price.setMarkers(markers);markerSignature=signature;}updateLevels();scheduleOverlay();}
  async function getJSON(url,timeout=12000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{const response=await fetch(url,{signal:controller.signal,cache:'no-store'});if(!response.ok)throw Error('HTTP '+response.status);const data=await response.json();if(data?.code!==undefined&&![0,'0'].includes(data.code))throw Error(data.msg||data.message||'Error del exchange');return data;}finally{clearTimeout(timer);}}
  const candleURL=(s,limit=300,before=null)=>'/api/exchange/'+encodeURIComponent(s.exchange)+'/klines/'+encodeURIComponent(s.symbol)+'?market='+encodeURIComponent(s.market)+'&interval='+encodeURIComponent(s.tf)+'&limit='+limit+(before?'&before='+encodeURIComponent(before):'');
  const bybitCandlePeriods={
    '1m':'1','3m':'3','5m':'5','15m':'15','30m':'30','1h':'60',
    '2h':'120','4h':'240','6h':'360','12h':'720','1d':'D','1w':'W','1M':'M'
  };
  let bybitCandleFallbackUntil=0;

  async function loadBinanceCandles(s,limit,before=null){
    const url=new URL(s.market==='spot'
      ?'https://data-api.binance.vision/api/v3/klines'
      :'https://fapi.binance.com/fapi/v1/klines');
    const params={symbol:s.symbol.replace(/-/g,''),interval:s.tf,limit:String(limit)};
    if(before)params.endTime=String(before*1000-1);
    url.search=new URLSearchParams(params);
    try{
      const payload=await getJSON(url.href,8000);
      if(!Array.isArray(payload))throw Error('Binance: respuesta de velas no válida');
      return normalize(payload);
    }catch(error){
      if(error.message==='HTTP 451')throw Error('Binance no ofrece acceso a estas velas desde tu conexión (HTTP 451)');
      throw error;
    }
  }

  const combinedExchanges=['bingx','binance','bybit','okx'];
  const combinedIntervals=new Set(['1m','3m','5m','15m','30m','1h','2h','4h','6h','12h','1d','1w','1M']);
  function median(values){
    const sorted=values.slice().sort((a,b)=>a-b), middle=Math.floor(sorted.length/2);
    return sorted.length%2?sorted[middle]:(sorted[middle-1]+sorted[middle])/2;
  }
  function combineCandles(feeds,limit){
    const byTime=new Map();
    for(const {exchange,data} of feeds){
      for(const bar of data){
        if(!byTime.has(bar.time))byTime.set(bar.time,new Map());
        byTime.get(bar.time).set(exchange,bar);
      }
    }
    return [...byTime.entries()].filter(([,bars])=>bars.size>=3).sort((a,b)=>a[0]-b[0]).slice(-limit)
      .map(([time,bars])=>{
        const candles=[...bars.values()];
        const price=field=>median(candles.map(bar=>bar[field]));
        const reference=bars.get('bingx');
        return {time,open:price('open'),high:price('high'),low:price('low'),close:price('close'),
          volume:reference?.volume??0,sources:[...bars.keys()]};
      });
  }
  async function loadCombinedCandles(s,limit,before=null){
    if(!combinedIntervals.has(s.tf))throw Error('Combinado: este intervalo no está disponible en al menos tres exchanges');
    const feeds=await Promise.all(combinedExchanges.map(async exchange=>{
      try{return {exchange,data:await loadCandles({...s,exchange},limit,before)};}
      catch{return {exchange,data:[]};}
    }));
    const data=combineCandles(feeds,limit);
    const latest=data.at(-1);
    const newest=Math.max(...feeds.map(feed=>feed.data.at(-1)?.time??0));
    if(!latest||(!before&&newest-latest.time>SEC[s.tf]))throw Error('Combinado: esperando velas del mismo intervalo de al menos tres exchanges');
    return data;
  }

  async function loadCandles(s,limit=300,before=null){
    if(s.exchange==='combined')return loadCombinedCandles(s,limit,before);
    if(s.exchange==='binance')return loadBinanceCandles(s,limit,before);

    const interval=s.exchange==='bybit'?bybitCandlePeriods[s.tf]:null;
    if(!interval||Date.now()>=bybitCandleFallbackUntil){
      try{
        const data=normalize(await getJSON(candleURL(s,limit,before)));
        if(data.length||!interval)return data;
      }catch(error){
        if(!interval||!/^(HTTP (?:403|429|5\d\d)|Failed to fetch)/.test(error.message)
          && !['AbortError','TimeoutError'].includes(error.name))throw error;
      }
      bybitCandleFallbackUntil=Date.now()+60000;
    }

    const symbol=s.symbol.replace(/-/g,'');
    const category=s.market==='spot'?'spot':s.symbol.endsWith('-USD')?'inverse':'linear';
    const url=new URL('https://api.bytick.com/v5/market/kline');
    const params={category,symbol,interval,limit:String(limit)};
    if(before)params.end=String(before*1000-1);
    url.search=new URLSearchParams(params);
    const response=await getJSON(url.href,8000);
    if(response.retCode!==0||response.result?.symbol!==symbol||
       response.result?.category!==category||!Array.isArray(response.result?.list)){
      throw Error('Bybit: no se pudo cargar el historial de velas');
    }
    return normalize(response.result.list);
  }

  const tickerURL=s=>'/api/exchange/'+encodeURIComponent(s.exchange)+'/ticker/'+encodeURIComponent(s.symbol)+'?market='+encodeURIComponent(s.market);
  function sameCandle(a,b){return Boolean(a&&b&&a.time===b.time&&a.open===b.open&&a.high===b.high&&a.low===b.low&&a.close===b.close&&a.volume===b.volume);}
  function classifyChange(oldData,newData){if(!oldData.length||!newData.length)return'rebuild';if(oldData.length===newData.length&&oldData.slice(0,-1).every((c,i)=>sameCandle(c,newData[i])))return sameCandle(oldData.at(-1),newData.at(-1))?'none':'last';if(newData.length===oldData.length+1&&oldData.every((c,i)=>sameCandle(c,newData[i])))return'append';return'rebuild';}
  function applyCandles(data,s){const changed=currentKey!==key(s),type=changed?'rebuild':classifyChange(rows,data);if(type==='none'){put('status','Velas actualizadas');return;}const previous=changed?null:range();if(changed)olderExhausted=false;rows=data;currentKey=key(s);const last=data.at(-1);if(type==='last'||type==='append'){series.price.update(last);series.volume?.update(volumeBar(last));}else{series.price.setData(rows);series.volume?.setData(rows.map(volumeBar));if(series.volume)seriesCache.delete(series.volume);}const force=type==='rebuild'||changed;updateIndicators(force);updateModules(force);if(changed)resetView();else if(force&&previous)restore(previous);put('chartTitle',s.symbol+' · '+s.tf);put('volumeLabel',s.symbol===GOLD?'GOLD':s.symbol===OIL?'OIL WTI':s.symbol.split('-')[0]);scheduleOverlay();}
  async function loadOlderWhenNeeded(){
    const visible=range(),s=selection();
    if(!visible||visible.from>18||olderBusy||olderExhausted||!rows.length||currentKey!==key(s))return;
    olderBusy=true;
    const requestKey=key(s),oldest=rows[0].time;
    try{
      const older=await loadCandles(s,300,oldest-1);
      if(requestKey!==key(selection())||requestKey!==currentKey)return;
      const prefix=older.filter(candle=>candle.time<oldest);
      if(!prefix.length){olderExhausted=true;put('status','No hay más velas anteriores disponibles para este activo y exchange.');return;}
      const prior=range()||visible,shift=prefix.length;
      rows=[...prefix,...rows];
      series.price.setData(rows);series.volume?.setData(rows.map(volumeBar));
      if(series.volume)seriesCache.delete(series.volume);
      updateIndicators(true);updateModules(true);
      restore({from:prior.from+shift,to:prior.to+shift});
      put('status','Historial ampliado · '+rows.length.toLocaleString('es-MX')+' velas cargadas');
      scheduleOverlay();
    }catch(error){
      console.warn('Historial anterior:',error.message);
      put('status','No se pudieron cargar más velas: '+error.message);
    }finally{olderBusy=false;}
  }
  async function refresh(){if(!series.price)return;if(chartBusy){chartAgain=true;return;}chartBusy=true;const id=chartRequest,s=selection();try{put('status','Cargando '+s.symbol+' · '+s.tf);let data=await loadCandles(s);if(id!==chartRequest||key(s)!==key(selection()))return;if(!data.length)throw Error('Sin velas válidas: revisar formato del proxy');if(currentKey===key(s)&&rows.length>data.length){const latestTime=data[0]?.time;data=[...rows.filter(candle=>candle.time<latestTime),...data];}applyCandles(data,s);put('status','Velas actualizadas · '+rows.length.toLocaleString('es-MX')+' velas cargadas');if(s.exchange==='combined'){
      const recent=data.at(-1), missing=combinedExchanges.filter(exchange=>!recent.sources.includes(exchange));
      put('chartTitle',s.symbol+' · '+s.tf+' · Combinado');
      put('price',fmt(recent.close));
      put('updated',new Date().toLocaleTimeString('es-MX'));
      connection(recent.sources.length+' de 4 exchanges'+(missing.length?' · Falta '+missing.map(x=>x.toUpperCase()).join(', '):''),C.green);
      put('message','Velas de precio combinado. Volumen de referencia: BingX.');
    }else put('message','');}catch(e){if(id===chartRequest){if(s.exchange==='combined'){connection('Combinado · sin datos suficientes',C.red);put('price','—');}put('status','Error: '+e.message);put('message','No se pudieron cargar las velas: '+e.message);console.error('CRYPTOLEXUZ V34 velas:',candleURL(s),e);}}finally{chartBusy=false;if(chartAgain){chartAgain=false;queueMicrotask(refresh);}}}
  async function loadTicker(s){
    if(s.exchange!=='binance')return tickerData(await getJSON(tickerURL(s),8000));
    const url=new URL(s.market==='spot'
      ?'https://data-api.binance.vision/api/v3/ticker/24hr'
      :'https://fapi.binance.com/fapi/v1/ticker/24hr');
    const symbol=s.symbol.replace(/-/g,'');
    url.searchParams.set('symbol',symbol);
    const ticker=await getJSON(url.href,8000);
    if(ticker?.symbol!==symbol||!(Number(ticker.lastPrice)>0)){
      throw Error('Binance: precio no disponible');
    }
    return ticker;
  }

  function tickerData(payload){let data=payload?.data??payload;if(Array.isArray(data))data=data[0];if(data?.data)data=data.data;if(Array.isArray(data))data=data[0];return data||{};}
  async function refreshTicker(){if(tickerBusy){tickerAgain=true;return;}tickerBusy=true;const s=selection(),id=tickerRequest;try{if(s.exchange==='combined')return;const d=await loadTicker(s);if(id!==tickerRequest||key(s)!==key(selection()))return;const price=Number(d.lastPrice??d.last??d.price??d.close??d.c),open=Number(d.openPrice??d.open24h??d.open??d.o);let change=Number(d.priceChangePercent??d.changePercent);if(!Number.isFinite(change)&&price>0&&open>0)change=(price/open-1)*100;if(price>0&&Date.now()-lastWS>7000){put('price',fmt(price));connection(s.exchange==='binance'?'BINANCE · actualización REST':s.exchange.toUpperCase()+' · REST',C.green);}for(const [field,value,n] of [['high',d.highPrice??d.high24h??d.high??d.h,2],['low',d.lowPrice??d.low24h??d.low??d.l,2],['open',open,2],['volume',d.volume??d.volume24h??d.vol??d.v,0],['bid',d.bidPrice??d.bid??d.bestBid,2],['ask',d.askPrice??d.ask??d.bestAsk,2]])put(field,fmt(value,n));put('change',Number.isFinite(change)?(change>=0?'+':'')+fmt(change)+'%':'—');$('change')?.classList.toggle('negative',change<0);put('updated',new Date().toLocaleTimeString('es-MX'));updateCoinData(d,s);}catch(e){if(s.exchange==='binance'&&id===tickerRequest)connection('BINANCE · precio sin actualizar',C.yellow);console.warn('Ticker:',tickerURL(s),e.message);put('tickerStatus','Ticker sin conexión: '+e.message);}finally{tickerBusy=false;if(tickerAgain){tickerAgain=false;queueMicrotask(refreshTicker);}}}
  function disconnect(){socketToken++;clearTimeout(reconnectTimer);if(socket){const old=socket;socket=null;old.onopen=old.onmessage=old.onclose=old.onerror=null;try{old.close();}catch{}}}
  // Actualiza la vela abierta con el último precio del WebSocket, sin alterar volumen.
  // La vela definitiva y sus OHLCV siguen sincronizándose desde el proxy REST.
  function applyLivePrice(price,s){
    if(!Number.isFinite(price)||price<=0||!rows.length||currentKey!==key(s)||!series.price)return;
    const seconds=SEC[s.tf]||60,slot=Math.floor(now()/seconds)*seconds,last=rows.at(-1);
    if(!last||slot<last.time||slot>last.time+seconds)return;
    const candle=slot===last.time?{...last,high:Math.max(last.high,price),low:Math.min(last.low,price),close:price}:{time:slot,open:last.close,high:Math.max(last.close,price),low:Math.min(last.close,price),close:price,volume:0};
    if(slot===last.time&&sameCandle(last,candle))return;
    rows=slot===last.time?[...rows.slice(0,-1),candle]:[...rows,candle];
    try{series.price.update(candle);series.volume?.update(volumeBar(candle));}catch(e){console.warn('Vela en vivo:',e);return;}
    updateIndicators(false);updateModules(false);
    put('status','Velas en vivo · '+new Date().toLocaleTimeString('es-MX'));
  }
  function connect(){disconnect();if(selection().exchange==='binance'){connection('BINANCE · consultando precio');return;}if(selection().exchange==='combined'){connection('Combinado · esperando velas');return;}const token=socketToken,s=selection(),protocol=location.protocol==='https:'?'wss:':'ws:',url=protocol+'//'+location.host+'/ws?exchange='+encodeURIComponent(s.exchange)+'&market='+encodeURIComponent(s.market)+'&symbol='+encodeURIComponent(s.symbol);connection(s.exchange.toUpperCase()+' · conectando');try{socket=new WebSocket(url);}catch{scheduleReconnect(token);return;}socket.onopen=()=>{if(token===socketToken)connection('Esperando precios');};socket.onmessage=event=>{if(token!==socketToken)return;let data;try{data=JSON.parse(event.data);}catch{return;}if(data.type!=='price'||data.symbol!==s.symbol||data.market!==s.market||data.exchange!==s.exchange)return;const price=Number(data.price);if(!Number.isFinite(price)||price<=0)return;put('price',fmt(price));put('updated',new Date().toLocaleTimeString('es-MX'));lastWS=Date.now();applyLivePrice(price,s);connection(s.exchange.toUpperCase()+' · en vivo',C.green);};socket.onerror=()=>{if(token===socketToken)connection('Conexión interrumpida',C.red);};socket.onclose=()=>{if(token===socketToken){socket=null;scheduleReconnect(token);}};}
  function scheduleReconnect(token){clearTimeout(reconnectTimer);reconnectTimer=setTimeout(()=>{if(token===socketToken&&!document.hidden)connect();},4000);}
  function metric(data,tf){const candles=closed(data,tf);if(candles.length<60)return null;const closes=candles.map(c=>c.close),last=candles.at(-1),e=ema(closes,21).at(-1),m=sma(closes,55).at(-1),rv=rsi(closes).at(-1),ad=adx(candles),strength=ad.adx.at(-1),plus=ad.plus.at(-1),minus=ad.minus.at(-1),ao=awesomeOscillator(candles),aoNow=ao.at(-1),aoPrevious=ao.at(-2);if(![e,m,rv,strength,plus,minus].every(Number.isFinite))return null;let bull=0,bear=0;if(last.close>e)bull++;if(last.close<e)bear++;if(e>m)bull++;if(e<m)bear++;if(rv>=55)bull++;if(rv<=45)bear++;if(plus>minus)bull++;if(minus>plus)bear++;const previous=candles.slice(-7,-1),average=candles.slice(-21,-1).reduce((s,c)=>s+c.volume,0)/20;return {bull,bear,adx:strength,plus,minus,rsi:rv,ao:aoNow,aoPrevious,aoBull:Number.isFinite(aoNow)&&Number.isFinite(aoPrevious)&&aoNow>0&&aoNow>aoPrevious,aoBear:Number.isFinite(aoNow)&&Number.isFinite(aoPrevious)&&aoNow<0&&aoNow<aoPrevious,volRatio:average?last.volume/average:0,close:last.close,closedTime:last.time,atr:atr(candles),breakHigh:last.close>Math.max(...previous.map(c=>c.high)),breakLow:last.close<Math.min(...previous.map(c=>c.low))};}
  function analyze(data,tf){const m=metric(data,tf);if(!m)return {state:'SIN DATOS',direction:'neutral',detail:'Historial insuficiente.',metrics:'—',price:null};const bullish=m.bull>=3&&m.bull>m.bear,bearish=m.bear>=3&&m.bear>m.bull,opportunity=m.bull===4&&m.adx>=25&&m.rsi<70?'Posible LONG':m.bear===4&&m.adx>=25&&m.rsi>30?'Posible SHORT':'Sin entrada confirmada',aoText=m.aoBull?'AO alcista':m.aoBear?'AO bajista':'AO sin confirmación';return {state:bullish?'SESGO ALCISTA':bearish?'SESGO BAJISTA':'LATERAL / MIXTO',direction:bullish?'bullish':bearish?'bearish':'neutral',detail:opportunity+'. '+aoText+'. Requiere confirmación.',metrics:'RSI '+fmt(m.rsi,1)+' · ADX '+fmt(m.adx,1),price:m.close};}
  function updateCoinIdentity(){const s=selection(),label=$('symbol')?.selectedOptions?.[0]?.textContent||s.symbol;put('clCoinName',label);put('clCoinSymbol',s.symbol.replace(/-/g,' / '));put('clCoinSource',s.exchange==='combined'?'BingX · Binance · Bybit · OKX · '+s.market:s.exchange.toUpperCase()+' · '+s.market);for(const id of ['clCoinPrice','clCoinChange','clCoinHigh','clCoinLow','clCoinOpen','clCoinVolume'])put(id,'—');}
  function updateCoinData(d,s){
    if(!d||s.exchange==='combined')return;
    const price=Number(d.lastPrice??d.last??d.price??d.close??d.c),open=Number(d.openPrice??d.open24h??d.open??d.o);
    let change=Number(d.priceChangePercent??d.changePercent);if(!Number.isFinite(change)&&price>0&&open>0)change=(price/open-1)*100;
    const values={clCoinPrice:fmt(price),clCoinChange:Number.isFinite(change)?(change>=0?'+':'')+fmt(change)+'%':'—',clCoinHigh:fmt(d.highPrice??d.high24h??d.high??d.h),clCoinLow:fmt(d.lowPrice??d.low24h??d.low??d.l),clCoinOpen:fmt(open),clCoinVolume:fmt(d.volume??d.volume24h??d.vol??d.v,0)};
    for(const [id,value] of Object.entries(values))put(id,value);
    const changeEl=$('clCoinChange');if(changeEl)changeEl.classList.toggle('negative',Number.isFinite(change)&&change<0);
  }
  function describeTimeframe(data,tf){
    const m=metric(data,tf);if(!m)return {state:'SIN DATOS',direction:'neutral',detail:'Historial insuficiente: se necesitan al menos 60 velas cerradas.',metrics:'—'};
    const bullish=m.bull>=3&&m.bull>m.bear,bearish=m.bear>=3&&m.bear>m.bull;
    const direction=bullish?'bullish':bearish?'bearish':'neutral';
    const candles=closed(data,tf),last=candles.at(-1),prev=candles.at(-2);
    const action=last.close>last.open?'última vela cerrada alcista':last.close<last.open?'última vela cerrada bajista':'última vela cerrada neutral';
    const volume=m.volRatio>=1.2?'volumen por encima del promedio':m.volRatio>0?'volumen sin aumento destacado':'volumen no disponible';
    const strength=Number.isFinite(m.adx)?(m.adx>=25?'tendencia con fuerza (ADX ≥ 25)':'fuerza de tendencia baja (ADX < 25)'):'ADX no disponible';
    const priceAction=m.breakHigh?'cierre rompió el máximo de las seis velas previas':m.breakLow?'cierre rompió el mínimo de las seis velas previas':prev&&last.close>prev.close?'cierre por encima de la vela anterior':prev&&last.close<prev.close?'cierre por debajo de la vela anterior':'sin cambio frente a la vela anterior';
    const closes=candles.map(c=>c.close),ema21=ema(closes,21).at(-1),ma55=sma(closes,55).at(-1);
    const emaVsMa=ema21>ma55?'EMA 21 sobre MA 55':ema21<ma55?'EMA 21 bajo MA 55':'EMA 21 igual a MA 55';
    const rsiState=m.rsi>=55?'RSI comprador':m.rsi<=45?'RSI vendedor':'RSI neutral';
    return {state:bullish?'SESGO ALCISTA':bearish?'SESGO BAJISTA':'MIXTO / LATERAL',direction,detail:`${action}; ${priceAction}; ${volume}; ${strength}.`,metrics:`Precio ${last.close>ema21?'sobre':'bajo'} EMA 21 · ${emaVsMa} · ${rsiState} ${fmt(m.rsi,1)} · Volumen ${fmt(m.volRatio,2)}× promedio`};
  }
  async function updateMultiTfAnalysis(){
    const host=$('clMultiTfCards'),status=$('clMultiTfStatus');if(!host||!status)return;
    const s=selection(),requestKey=key(s);status.textContent='Cargando velas cerradas de cinco temporalidades…';host.replaceChildren();
    const outcomes=await Promise.allSettled(SUMMARY_TF.map(tf=>loadCandles({...s,tf})));
    if(requestKey!==key(selection())||$('clInfoContent')?.hidden)return;
    let available=0;const directions=[];
    for(let i=0;i<SUMMARY_TF.length;i++){
      const tf=SUMMARY_TF[i],item=outcomes[i],result=item.status==='fulfilled'?describeTimeframe(item.value,tf):{state:'SIN CONEXIÓN',direction:'neutral',detail:'No se pudieron obtener velas para esta temporalidad.',metrics:'—'};
      const card=document.createElement('article');card.className='cl-mtf-card '+result.direction;
      const title=document.createElement('h4');title.textContent=tf;
      const state=document.createElement('strong');state.textContent=result.state;
      const detail=document.createElement('p');detail.textContent=result.detail;
      const metrics=document.createElement('small');metrics.textContent=result.metrics;
      card.append(title,state,detail,metrics);host.append(card);
      if(result.state!=='SIN DATOS'&&result.state!=='SIN CONEXIÓN'){available++;directions.push(result.direction);}
    }
    if(!available)status.textContent='No hay historial suficiente o el exchange no entregó velas. Intenta actualizar más tarde.';
    else {const up=directions.filter(x=>x==='bullish').length,down=directions.filter(x=>x==='bearish').length;status.textContent=`${s.symbol.replace(/-/g,'/')} · Lectura multitemporal: ${up>=3?'predominio alcista':down>=3?'predominio bajista':'señales mixtas'} (${available} de 5 temporalidades con datos). Basada en velas cerradas; no es una predicción.`;}
  }
  async function monitor(force=false){if(monitorBusy){monitorAgain=true;return;}if(!force&&Date.now()-monitorLast<60000)return;monitorBusy=true;monitorLast=Date.now();const s=selection(),id=monitorRequest;try{put('engineState','ANALIZANDO');const result=await Promise.allSettled(['5m','15m'].map(async tf=>await loadCandles({...s,tf})));if(id!==monitorRequest)return;let success=0;for(let i=0;i<2;i++){const tf=i?'15m':'5m',suffix=i?'15':'5',item=result[i],r=item.status==='fulfilled'?analyze(item.value,tf):{state:'SIN CONEXIÓN',direction:'neutral',detail:'No se pudieron cargar velas.',metrics:'—'};if(item.status==='fulfilled'&&r.state!=='SIN DATOS')success++;put('state'+suffix,r.state);put('detail'+suffix,r.detail);put('metrics'+suffix,r.metrics);const el=$('state'+suffix);if(el){el.className='state '+r.direction;const h=el.closest('.signal-card')?.querySelector('h3');if(h)h.textContent=s.symbol+' / '+tf;}}put('engineState',success?'ANALIZANDO':'SIN CONEXIÓN');}catch(e){if(id===monitorRequest)put('engineState','SIN CONEXIÓN');console.warn('Monitor:',e);}finally{monitorBusy=false;if(monitorAgain){monitorAgain=false;queueMicrotask(()=>monitor(true));}}}
  function scannerUI(){if($('clScanner'))return;const host=$('clScannerHost')||$('clScreenScanner');if(!host)return;const section=document.createElement('section');section.id='clScanner';section.className='cl-module';section.innerHTML='<h2>📡 Escáner CRYPTOLEXUZ</h2><p id="clScanStatus">Esperando análisis...</p><div class="chart-controls"><button id="clScanNow" type="button">↻ Escanear</button><button id="clNotify" type="button">🔔 Activar avisos</button></div><p class="cl-notice">Catorce activos · Señales en 5m y 15m · LONG / SHORT</p><div id="clScanBody" class="cl-scan-grid" aria-live="polite">Iniciando...</div><p id="clScanErrors" class="cl-notice"></p>';host.appendChild(section);$('clScanNow')?.addEventListener('click',()=>scan(true));$('clNotify')?.addEventListener('click',async()=>{if(!('Notification'in window)){alert('Notificaciones no disponibles.');return;}try{const p=await Notification.requestPermission();put('clNotify',p==='granted'?'🔔 Avisos activos':'🔕 Sin permiso');}catch(e){console.warn('Notificaciones:',e);}});}
  function markets(){const s=selection(),names={[GOLD]:'GOLD (XAU)',[OIL]:'OIL WTI',[TSLA]:'TSLA · Tesla',[NVDA]:'NVDA · NVIDIA',[SPCX]:'SPCX · SpaceX',[ANT]:'ANTUS · Anthropic',[DELL]:'DELL · Dell',[SP500]:'SP500 · S&P 500'};return ASSETS.map(symbol=>({symbol,exchange:BINGX_PERPETUALS.has(symbol)?'bingx':s.exchange==='combined'?'bingx':s.exchange,market:BINGX_PERPETUALS.has(symbol)?'perpetual':s.market,label:names[symbol]||symbol.replace('-','/')}));}
  async function frames(market){
    const dataByTf={}, errors={};
    for(const tf of SCAN_TF){
      const selection={...market,tf}, cacheKey=key(selection), stored=cache.get(cacheKey);
      const expected=Math.floor((now()-2)/SEC[tf])*SEC[tf]-SEC[tf];
      if(stored?.expected===expected){dataByTf[tf]=stored.data;continue;}
      try{
        const data=await loadCandles(selection);
        const candles=closed(data,tf);
        if(candles.length<60)throw Error('Historial insuficiente');
        dataByTf[tf]=data;
        if(candles.at(-1).time===expected)cache.set(cacheKey,{expected,data});
      }catch(error){errors[tf]=error.message;}
    }
    return {dataByTf,errors};
  }
  const V27={minScore:85,minADX:25,minVolume:1.35,cooldownSeconds:15*60,maxPendingSeconds:30*60,minimumRR:1.8};
  function rank(market,data,errors,tf){
    const engine=window.CryptolexuzSignalsEngine;
    if(engine?.version!=='2.0.0'||typeof engine.evaluateSignal!=='function'){
      throw Error('Carga signals-engine.js V2 antes de app.js');
    }
    const asOf=now();
    const r=engine.evaluateSignal({symbol:market.symbol,candlesByTf:data,triggerTf:tf,asOf});
    const expected=Math.floor((asOf-2)/SEC[tf])*SEC[tf]-SEC[tf];
    const recent=r.closedTime===expected;
    const available=Boolean(r.metrics?.['5m']&&r.metrics?.['15m']&&recent);
    const reasons=Object.entries(errors).map(([interval,message])=>interval+': '+message);
    if(r.closedTime&&!recent)reasons.push('La última vela de '+tf+' no está disponible.');
    const flags=Object.entries(r.confirmations||{}).map(([k,v])=>k+' '+(v?'✓':'×'));
    return {
      market,tf,score:r.score,direction:r.direction,
      state:available?r.state:'SIN DATOS',
      confirmations:[r.summary,...reasons,...flags].filter(Boolean).join(' · '),
      closedTime:r.closedTime,price:r.entryPrice,stop:r.stopLoss,tp1:r.tp1,tp2:r.tp2,
      reason:'Motor V2: '+r.summary,ready:available&&r.ready
    };
  }
  const legacyHistory=(()=>{try{return safeJSON(localStorage.getItem(LEGACY_HISTORY_KEY),[]);}catch{return [];}})();
  history=(()=>{try{return safeJSON(localStorage.getItem(HISTORY_KEY),[]);}catch{return [];}})();
  if(!Array.isArray(history))history=[];history=history.slice(0,300);
  function saveHistory(){try{localStorage.setItem(HISTORY_KEY,JSON.stringify(history.slice(0,300)));}catch(e){console.warn('Historial:',e);}}
  function sameSignalMarket(signal,result){
    return signal.symbol===result.market.symbol&&signal.exchange===result.market.exchange&&
      signal.market===result.market.market&&(signal.tf||'5m')===result.tf&&
      signal.direction===result.direction;
  }
  function hasActiveSignal(result){
    return history.some(signal=>sameSignalMarket(signal,result)&&
      ['PENDIENTE','ACTIVADA'].includes(signal.state));
  }
  function inCooldown(result){
    return history.some(signal=>sameSignalMarket(signal,result)&&
      signal.ended&&now()-signal.ended<V27.cooldownSeconds);
  }
  function addSignal(result){if(!result.ready||result.state!=='CONFIRMADA'||!result.closedTime||hasActiveSignal(result)||inCooldown(result))return false;const id=['V34',result.tf,result.market.exchange,result.market.market,result.market.symbol,result.direction,result.closedTime].join('|');if(history.some(x=>x.id===id||(sameSignalMarket(x,result)&&x.created===result.closedTime)))return false;const entry=result.price,stop=result.stop,target=result.tp2,side=result.direction;if(![entry,stop,target].every(x=>Number.isFinite(x)&&x>0))return false;history.unshift({id,version:'V34',symbol:result.market.symbol,exchange:result.market.exchange,market:result.market.market,tf:result.tf,direction:side,created:result.closedTime,entry,stop,target,tp1:result.tp1,state:'PENDIENTE',activated:null,ended:null,reason:result.reason,score:result.score,lastChecked:result.closedTime});history=history.slice(0,300);saveHistory();renderHistory();return true;}
  function evaluateSignal(signal, candles) {
    const start = signal.created + (SEC[signal.tf] || 300);
    const previous = signal.verifiedMinute ?? start - 60;
    let changed = false;
    let expected = previous + 60;
    for (const candle of candles) {
      if (candle.time < expected) continue;
      if (candle.time !== expected) {
        signal.state = 'NO VERIFICABLE';
        signal.ended = expected;
        return true;
      }
      if (signal.verifiedMinute == null) {
        signal.state = 'PENDIENTE';
        signal.activated = null;
      }
      signal.verifiedMinute = candle.time;
      expected += 60;
      changed = true;
      let entering = false;
      if (signal.state === 'PENDIENTE') {
        if (candle.time >= start + V27.maxPendingSeconds) {
          signal.state = 'NO ACTIVADA';
          signal.ended = candle.time;
          break;
        }
        if (candle.low > signal.entry || candle.high < signal.entry) continue;
        signal.state = 'ACTIVADA';
        signal.activated = candle.time;
        entering = candle.open !== signal.entry;
      }
      const long = signal.direction === 'LONG';
      const reaches = price => Number.isFinite(price) && price > 0 &&
        (long ? candle.high >= price : candle.low <= price);
      const stop = long ? candle.low <= signal.stop : candle.high >= signal.stop;
      const second = reaches(signal.target);
      const targetAfterEntry = !entering || (long ? candle.open < signal.entry : candle.open > signal.entry);
      const first = reaches(signal.tp1) &&
        (long ? signal.tp1 > signal.entry && signal.tp1 < signal.target
              : signal.tp1 < signal.entry && signal.tp1 > signal.target);
      if ((stop && (entering || second || (first && signal.tp1HitAt == null))) ||
          (second && !targetAfterEntry)) {
        signal.state = 'NO VERIFICABLE';
        signal.ended = candle.time;
        break;
      }
      if (first && targetAfterEntry && signal.tp1HitAt == null) signal.tp1HitAt = candle.time;
      if (stop || second) {
        signal.state = second ? 'OBJETIVO' : 'STOP';
        signal.ended = candle.time;
        break;
      }
    }
    return changed;
  }

  async function verifySignals() {
    if (verifyBusy) return;
    verifyBusy = true;
    try {
      const groups = new Map();
      for (const signal of history) {
        if (!['PENDIENTE', 'ACTIVADA'].includes(signal.state)) continue;
        const market = {...signal, tf:'1m'};
        const id = key(market);
        if (!groups.has(id)) groups.set(id, {market, signals:[]});
        groups.get(id).signals.push(signal);
      }
      let dirty = false;
      for (const {market, signals} of groups.values()) {
        try {
          const candles = closed(await loadCandles(market), '1m');
          for (const signal of signals) {
            if (evaluateSignal(signal, candles)) dirty = true;
          }
        } catch (error) {
          console.warn('Verificación:', error.message);
        }
      }
      if (dirty) {
        saveHistory();
        renderHistory();
      }
    } finally {
      verifyBusy = false;
    }
  }
  function priceText(value){if(value===null||value===undefined||!Number.isFinite(Number(value)))return '—';const v=Math.abs(Number(value));return fmt(value,v<0.01?8:v<1?6:v<10?5:v<100?4:2);}
  function renderHistory(){const wins=history.filter(x=>x.state==='OBJETIVO').length,losses=history.filter(x=>x.state==='STOP').length;put('clTotalSignals',history.length);put('clTargetsHit',wins);put('clStopsHit',losses);put('clWinRate',wins+losses?fmt(wins/(wins+losses)*100,1)+'%':'—');let details=$('clV27Stats');if(!details){const host=$('historySection')||$('clScreenResults');if(host){details=document.createElement('p');details.id='clV27Stats';details.style.cssText='padding:12px;color:#b9c5df;font-size:13px;line-height:1.6';host.prepend(details);}}if(details){const firstHits=history.filter(x=>x.tp1HitAt!=null).length;const pending=history.filter(x=>x.state==='PENDIENTE').length,active=history.filter(x=>x.state==='ACTIVADA').length,uncertain=history.filter(x=>x.state==='NO VERIFICABLE').length,notActivated=history.filter(x=>x.state==='NO ACTIVADA').length;details.textContent=`Motor V34 · TP1 verificados ${firstHits} · Objetivos del resumen: TP2 · Pendientes ${pending} · Activadas ${active} · No activadas ${notActivated} · No verificables ${uncertain} · Historial V26 separado: ${Array.isArray(legacyHistory)?legacyHistory.length:0} registros. Estadísticas del historial V31–V34 únicamente.`;}const body=$('signalLog');if(!body)return;body.replaceChildren();if(!history.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.textContent='Sin señales V31–V34 todavía. El historial anterior se conserva por separado.';tr.append(td);body.append(tr);return;}for(const signal of history.slice(0,30)){const tr=document.createElement('tr');for(const value of [new Date(signal.created*1000).toLocaleString('es-MX'),signal.tf,signal.symbol,signal.direction,priceText(signal.entry),signal.reason+' · TP1 '+priceText(signal.tp1)+' · TP2 '+priceText(signal.target)+' · SL '+priceText(signal.stop),signal.tp1HitAt==null?signal.state:'TP1 ALCANZADO · '+new Date(signal.tp1HitAt*1000).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})+' · '+(signal.state==='OBJETIVO'?'TP2 ALCANZADO':signal.state==='ACTIVADA'?'TP2 PENDIENTE':signal.state)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}body.append(tr);}}
  function notifySignal(result){if(result.state!=='CONFIRMADA'||!('Notification'in window)||Notification.permission!=='granted')return;try{new Notification('CRYPTOLEXUZ V34 · '+result.market.label+' · '+result.tf+' · '+result.direction,{body:'Señal técnica '+result.score+'/100 · Precio '+priceText(result.price),tag:[result.market.exchange,result.market.market,result.market.symbol,result.tf].join('|')+'|'+result.direction+'|'+result.closedTime});}catch(e){console.warn('Notificación:',e);}}
  async function scan(force=false){if(document.hidden)return;if(scanBusy){if(force)scanAgain=true;return;}if(!force&&Date.now()-scanLast<55000)return;scanBusy=true;const id=scanRequest,items=markets(),results=[],errors=[];put('clScanStatus',selection().exchange==='combined'?'Escáner · BingX de referencia':'V53 · Analizando ocho activos...');let cursor=0;async function worker(){while(cursor<items.length){const market=items[cursor++];try{const {dataByTf,errors:frameErrors}=await frames(market);for(const tf of SIGNAL_TF)results.push(rank(market,dataByTf,frameErrors,tf));}catch(e){errors.push(market.label+': '+e.message);}}}try{await Promise.all([worker(),worker()]);if(id!==scanRequest)return;results.sort((a,b)=>b.score-a.score);const body=$('clScanBody');if(body){body.classList.add('cl-scan-grid');body.replaceChildren();for(const r of results){const box=document.createElement('article');box.className='cl-scan-tile';if(r.ready&&r.state==='CONFIRMADA'){
      Object.assign(box.dataset,{planCandidate:'true',symbol:r.market.symbol,exchange:r.market.exchange,
        market:r.market.market,tf:r.tf,side:r.direction,score:String(r.score),label:r.market.label});
    }const direction=r.direction==='LONG'?'long':r.direction==='SHORT'?'short':'neutral',state=r.state==='CONFIRMADA'?'CONFIRMADA':r.state==='EN OBSERVACIÓN'?'EN OBSERVACIÓN':r.state==='SIN DATOS'?'SIN DATOS':'SIN SEÑAL';box.classList.add('cl-tile-'+direction);const name=document.createElement('strong');name.className='cl-tile-symbol';name.textContent=r.market.label+' · '+r.tf;const badge=document.createElement('span');badge.className='cl-tile-status';badge.textContent=state;const dir=document.createElement('span');dir.className='cl-tile-direction';dir.textContent=r.direction;const top=document.createElement('div');top.className='cl-tile-head';top.append(name,badge);const valid=r.ready&&r.state==='CONFIRMADA'&&['LONG','SHORT'].includes(r.direction)&&[r.price,r.stop,r.tp1,r.tp2].every(x=>Number.isFinite(x)&&x>0);const levels=document.createElement('div');levels.className='cl-tile-levels';for(const [label,value,kind] of [['Entrada',valid?r.price:null,'entry'],['Stop',valid?r.stop:null,'stop'],['TP1',valid?r.tp1:null,'tp'],['TP2',valid?r.tp2:null,'tp']]){const cell=document.createElement('div');cell.className='cl-tile-level '+kind;const cap=document.createElement('small');cap.textContent=label;const price=document.createElement('b');price.textContent=value===null?'—':priceText(value);cell.append(cap,price);levels.append(cell);}const score=document.createElement('div');score.className='cl-tile-stat';score.textContent='Puntos: '+r.score+'/100';const p1=document.createElement('div');p1.className='cl-tile-stat';p1.textContent='Prob. TP1: —';const p2=document.createElement('div');p2.className='cl-tile-stat';p2.textContent='Prob. TP2: —';const detail=document.createElement('details');detail.className='cl-tile-details';const summary=document.createElement('summary');summary.textContent='Confirmaciones';const desc=document.createElement('p');desc.textContent=r.confirmations;detail.append(summary,desc);
      const why=document.createElement('p');
      why.className='cl-notice';
      why.textContent='Por qué. '+r.reason.replace(/^Motor V2: /,'');
      const audio=voiceButton(()=>name.textContent+'. '+state+'. '+why.textContent+' '+desc.textContent,'Escuchar '+name.textContent);
      box.append(top,dir,levels,score,p1,p2,why,audio,detail);body.append(box);}if(!results.length)body.textContent='Sin resultados disponibles.';}put('clScanErrors',errors.length?'Sin datos: '+errors.join(' · '):'');put('clScanStatus',(selection().exchange==='combined'?'Escáner BingX · ':'V53 · ')+'Última revisión: '+new Date().toLocaleTimeString('es-MX')+' · '+new Set(results.filter(r=>r.state!=='SIN DATOS').map(r=>r.market.symbol)).size+'/'+items.length+' activos');scanLast=Date.now();await verifySignals();if(id!==scanRequest)return;for(const r of results)if(addSignal(r))notifySignal(r);}catch(e){put('clScanStatus','Error del escáner: '+e.message);console.warn('Escáner:',e);}finally{scanBusy=false;if(scanAgain){scanAgain=false;queueMicrotask(()=>scan(true));}}}
  function clearMarket(){chartRequest++;tickerRequest++;monitorRequest++;scanRequest++;scanLast=0;monitorLast=0;currentKey='';olderExhausted=false;rows=[];zones=[];pivots=[];lastWS=0;levelSignature='';keyLevels=[];markerSignature='';for(const [name,list] of Object.entries(extraSeries))if(name!=='LSR')for(const target of list)setSeries(target,[],true);series.price?.setData([]);series.volume?.setData([]);if(series.volume)seriesCache.delete(series.volume);for(const line of moving.values()){line.setData([]);seriesCache.delete(line);}for(const name of ['rsi','adx','plus','minus','ao']){series[name]?.setData([]);if(series[name])seriesCache.delete(series[name]);}for(const line of levelLines)try{series.price?.removePriceLine(line);}catch{}levelLines.length=0;series.price?.setMarkers([]);for(const id of ['ema21Value','ma55Value','rsiValue','adxValue','rsiChartValue','adxChartValue','aoValue'])put(id,'—');lastProfileRows=null;updateLevels();updateModules(true);put('price','—');put('message','Cargando nuevo mercado...');scheduleOverlay();}
  function marketChanged(){syncCommodity();syncTimeframes();updateCoinIdentity();clearMarket();for(const field of ['change','high','low','open','volume','bid','ask','updated'])put(field,'—');lsrRequest='';void updateLongShort();connect();refresh();refreshTicker();monitor(true);scan(true);scheduleResize();}
  function events(){document.addEventListener('click',event=>{const target=event.target instanceof Element?event.target:event.target?.parentElement;if(!target)return;const tf=target.closest('[data-tf],[data-cl-tf]');if(tf){setTimeframe(tf.dataset.tf||tf.dataset.clTf);return;}const indicator=target.closest('[data-indicator]');if(indicator){toggleIndicator(indicator.dataset.indicator);return;}const osc=target.closest('[data-osc]');if(osc){const name=osc.dataset.osc;if(indicatorMap[String(name).toLowerCase()]||namedLines[String(name).toLowerCase()])toggleIndicator(name);}},false);$('refresh')?.addEventListener('click',()=>{refresh();refreshTicker();monitor(true);});$('chartReset')?.addEventListener('click',resetView);document.addEventListener('click',event=>{const tab=event.target.closest?.('[data-chart-view]');if(tab?.dataset.chartView==='info')void updateMultiTfAnalysis();});$('rsiSpeak')?.addEventListener('click',()=>{if(!('speechSynthesis'in window))return;speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(lastRSI);utterance.lang='es-MX';speechSynthesis.speak(utterance);});if($('rsiSpeak')&&'speechSynthesis'in window)$('rsiSpeak').disabled=false;for(const id of ['symbol','interval','exchange','market'])$(id)?.addEventListener('change',marketChanged);document.addEventListener('visibilitychange',()=>{if(document.hidden)disconnect();else{connect();refresh();refreshTicker();monitor(true);scan(true);}});window.addEventListener('cryptolexuz:screen-change',e=>{if(e.detail?.screen==='charts')setTimeout(()=>{scheduleResize();if(!rows.length)refresh();},120);if(e.detail?.screen==='results')renderHistory();});window.addEventListener('cryptolexuz:indicator-settings-change',applySavedIndicators);window.addEventListener('cryptolexuz:volume-profile-ready',()=>{profileAttached=null;attachProfile();updateModules(true);});syncTimeframes();updateButtons();}
  window.CryptolexuzIndicators={getSettings:()=>readSettings(),getEnabled:()=>Object.keys(prefs.indicators).filter(k=>prefs.indicators[k]),isEnabled:indicatorActive,setIndicator,toggleIndicator,refresh:()=>{applySavedIndicators();refresh();},awesomeOscillator,sma,ema,rsi,adx};
  function init(){updateCoinIdentity();const voiceHost=$('clAnalysisVoice');if(voiceHost&&!voiceHost.dataset.voiceAdded){voiceHost.dataset.voiceAdded='true';voiceHost.append(voiceButton(()=>`${$('clMultiTfStatus')?.textContent||''}. ${$('clMultiTfCards')?.innerText||''}`,'Escuchar análisis multitemporal'));}const exchange=$('exchange');if(exchange&&!Array.from(exchange.options).some(option=>option.value==='combined'))exchange.add(new Option('Combinado · 4 exchanges','combined'));populateTimeframes();syncCommodity();scannerUI();renderHistory();explanationVoices();events();applySavedIndicators();if(!createCharts())return;chartLabelControls();if(!window.CryptolexuzSignalsEngine?.evaluateSignal){put('clScanStatus','Error: falta signals-engine.js');console.error('CRYPTOLEXUZ: carga signals-engine.js antes de app.js');}window.CryptolexuzApp={version:'V64',refresh,refreshTicker,scan,monitor,resize,resetView,setTimeframe,setIndicator,toggleIndicator,getRows:()=>rows,getSelection:selection};connect();refresh();refreshTicker();monitor(true);scan(true);for(const [ms,fn] of [[8000,refresh],[5000,refreshTicker],[60000,monitor],[60000,scan],[60000,verifySignals]])timers.push(setInterval(()=>{if(!document.hidden)Promise.resolve(fn()).catch(console.warn);},ms));window.addEventListener('beforeunload',()=>{disconnect();for(const t of timers)clearInterval(t);});console.info('CRYPTOLEXUZ — APP.JS V64 iniciado');}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

// Acceso demo y envío limitado al entorno BingX VST; claves y firma solo en servidor.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const status = $('clDemoStatus'), login = $('clDemoLogin');
  const form = $('clDemoOrderForm'), result = $('clDemoResult');
  const accountPanel = $('clDemoAccountPanel');
  const accountStatus = $('clDemoAccountStatus');
  const accountList = $('clDemoAccountList');
  const balanceBox = $('clDemoBalance');
  if (!status || !login || !form) return;

  function setStatus(text) { status.textContent = text; }
  async function request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    let data;
    try { data = await response.json(); }
    catch { data = { ok: false, error: 'Respuesta no válida del servidor.' }; }
    if (!response.ok || !data.ok) {
      const error = new Error(data.error || `Error HTTP ${response.status}`);
      error.data = data;
      throw error;
    }
    return data;
  }
  function setAuthenticated() {
    login.hidden = true;
    form.hidden = false;
    if (accountPanel) accountPanel.hidden = false;
    setStatus('Sesión activa · BingX VST · simulación.');
    $('clDemoResult').textContent = '';
    void refreshAccount();
  }
  let accountTab = 'positions';
  const accountRoutes = { positions: '/api/demo/positions', orders: '/api/demo/open-orders', history: '/api/demo/order-history' };
  const amount = value => Number.isFinite(Number(value))
    ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 6 }) : '—';
  function renderAccount(records, tab) {
    if (!accountList) return;
    accountList.replaceChildren();
    if (!records.length) { accountList.textContent = tab === 'positions' ? 'No hay posiciones demo abiertas.' : tab === 'orders' ? 'No hay órdenes abiertas.' : 'Sin órdenes en los últimos siete días.'; return; }
    for (const item of records.slice(0, 50)) {
      const card = document.createElement('article'); card.className = 'cl-demo-record';
      const head = document.createElement('div'); head.className = 'cl-demo-record__head';
      const title = document.createElement('span');
      const direction = String(item.positionSide || item.side || '').toUpperCase();
      title.textContent = `${item.symbol || '—'} · ${direction || item.type || 'Orden'}`;
      const state = document.createElement('span'); state.textContent = String(item.status || (tab === 'positions' ? 'ABIERTA' : '—'));
      head.append(title, state); card.append(head);
      const metrics = document.createElement('div'); metrics.className = 'cl-demo-record__metrics';
      const fields = tab === 'positions'
        ? [['Entrada', item.avgPrice], ['Cantidad', item.positionAmt], ['Margen', item.initialMargin], ['Apalancamiento', item.leverage ? `${item.leverage}×` : '—'], ['Liquidación est.', item.liquidationPrice], ['PnL no realizado', item.unrealizedProfit]]
        : [['Tipo', item.type], ['Precio', item.price || item.avgPrice], ['Cantidad', item.origQty], ['Ejecutada', item.executedQty], ['ID', item.orderId], ['Actualización', item.updateTime ? new Date(Number(item.updateTime)).toLocaleString('es-MX') : '—']];
      for (const [label, value] of fields) { const line = document.createElement('span'); const formatted = value == null || value === '' ? '—' : label === 'ID' || String(value).endsWith('×') ? String(value) : amount(value); line.textContent = `${label}: ${formatted}`; metrics.append(line); }
      card.append(metrics);
      if (tab === 'positions') {
        const pnl = document.createElement('strong'); pnl.className = `cl-demo-record__pnl ${Number(item.unrealizedProfit) >= 0 ? 'positive' : 'negative'}`;
        pnl.textContent = `PnL VST: ${amount(item.unrealizedProfit)} USDT`;
        card.append(pnl);
        const close = document.createElement('button'); close.type = 'button'; close.dataset.demoClosePosition = String(item.positionId || ''); close.textContent = 'Cerrar posición demo'; card.append(close);
      }
      accountList.append(card);
    }
  }
  async function refreshAccount(tab = accountTab) {
    if (!accountList || !accountStatus || !accountRoutes[tab]) return;
    accountTab = tab;
    document.querySelectorAll('[data-demo-account-tab]').forEach(button => button.setAttribute('aria-selected', String(button.dataset.demoAccountTab === tab)));
    accountStatus.textContent = 'Consultando cuenta BingX VST…';
    accountList.replaceChildren();
    try {
      const [response, balanceResponse] = await Promise.all([
        request(accountRoutes[tab], { headers: {} }),
        request('/api/demo/balance', { headers: {} }).catch(() => null)
      ]);
      const records = Array.isArray(response.data) ? response.data : [];
      renderAccount(records, tab);
      if (balanceBox) {
        const balance = Array.isArray(balanceResponse?.data) ? balanceResponse.data.find(item => item.asset === 'USDT') : null;
        balanceBox.textContent = balance
          ? `VST USDT · Equity ${amount(balance.equity)} · Disponible ${amount(balance.availableMargin)} · En margen ${amount(balance.usedMargin)} · PnL ${amount(balance.unrealizedProfit)}`
          : 'Saldo VST · no disponible';
      }
      accountStatus.textContent = `${tab === 'history' ? 'Últimos siete días' : 'Datos actuales'} · BingX VST · ${new Date().toLocaleTimeString('es-MX')}`;
    } catch (error) {
      accountStatus.textContent = `No se pudo cargar ${tab === 'positions' ? 'las posiciones' : tab === 'orders' ? 'las órdenes abiertas' : 'el historial'}: ${error.message}`;
      if (error.data?.error?.includes('Inicia sesión')) { form.hidden = true; login.hidden = false; if (accountPanel) accountPanel.hidden = true; }
    }
  }
  document.querySelectorAll('[data-demo-account-tab]').forEach(button => button.addEventListener('click', () => refreshAccount(button.dataset.demoAccountTab)));
  $('clDemoAccountRefresh')?.addEventListener('click', () => void refreshAccount());
  window.addEventListener('cryptolexuz:demo-panel-open', () => { if (login.hidden && !form.hidden) void refreshAccount(); });
  accountPanel?.addEventListener('click', async event => {
    const button = event.target.closest('[data-demo-close-position]');
    if (!button || !button.dataset.demoClosePosition) return;
    const positionId = button.dataset.demoClosePosition;
    if (!window.confirm(`¿Cerrar la posición ${positionId} en BingX VST demo al precio de mercado?`)) return;
    button.disabled = true;
    accountStatus.textContent = 'Enviando cierre a BingX VST…';
    try {
      await request('/api/demo/close-position', { method: 'POST', body: JSON.stringify({ positionId }) });
      accountStatus.textContent = 'Cierre VST enviado. Actualizando posiciones…';
      await refreshAccount('positions');
    } catch (error) { accountStatus.textContent = `No se pudo cerrar: ${error.message}`; button.disabled = false; }
  });
  async function refreshStatus() {
    try {
      const data = await request('/api/demo/status', { headers: {} });
      if (!data.configured) {
        login.hidden = true;
        form.hidden = true;
        if (accountPanel) accountPanel.hidden = true;
        setStatus('Modo demo pendiente: el servidor necesita configurar PIN y credenciales VST.');
      } else if (data.authenticated) {
        setAuthenticated();
      } else {
        login.hidden = false;
        form.hidden = true;
        if (accountPanel) accountPanel.hidden = true;
        setStatus('Modo demo listo. Ingresa el PIN de acceso.');
      }
    } catch (error) {
      setStatus(`No se pudo consultar el modo demo: ${error.message}`);
    }
  }
  login.addEventListener('submit', async event => {
    event.preventDefault();
    const button = login.querySelector('button[type="submit"]');
    button.disabled = true;
    setStatus('Validando acceso…');
    try {
      await request('/api/demo/auth/login', {
        method: 'POST', body: JSON.stringify({ pin: $('clDemoPin').value })
      });
      $('clDemoPin').value = '';
      setAuthenticated();
    } catch (error) {
      setStatus(error.message);
    } finally {
      button.disabled = false;
    }
  });
  $('clDemoType').addEventListener('change', () => {
    const limit = $('clDemoType').value === 'LIMIT';
    $('clDemoPriceWrap').hidden = !limit;
    $('clDemoPrice').required = limit;
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const payload = {
      symbol: $('clDemoSymbol').value,
      direction: $('clDemoDirection').value,
      type: $('clDemoType').value,
      quantity: Number($('clDemoQuantity').value),
      marginType: $('clDemoMarginMode').value,
      leverage: Number($('clDemoLeverage').value),
      takeProfitEnabled: $('clDemoTpEnabled').checked,
      takeProfitPercent: Number($('clDemoTpPercent').value),
      stopLossEnabled: $('clDemoSlEnabled').checked,
      stopLossPercent: Number($('clDemoSlPercent').value)
    };
    const currentText = ($('price')?.textContent || '').replace(/,/g, '');
    payload.referencePrice = payload.type === 'LIMIT'
      ? Number($('clDemoPrice').value) : Number(currentText);
    if (payload.type === 'LIMIT') payload.price = payload.referencePrice;
    if (!Number.isFinite(payload.quantity) || payload.quantity <= 0) {
      result.textContent = 'Ingresa una cantidad mayor que cero.'; return;
    }
    if (!Number.isInteger(payload.leverage) || payload.leverage < 1 || payload.leverage > 125) {
      result.textContent = 'El apalancamiento debe ser un entero entre 1× y 125×.'; return;
    }
    if (!['ISOLATED', 'CROSSED'].includes(payload.marginType)) {
      result.textContent = 'Selecciona margen aislado o cruzado.'; return;
    }
    if (!Number.isFinite(payload.referencePrice) || payload.referencePrice <= 0) {
      result.textContent = 'No se pudo leer el precio de referencia. Espera a que cargue la gráfica.'; return;
    }
    for (const [enabled, percent, name] of [
      [payload.takeProfitEnabled, payload.takeProfitPercent, 'Take Profit'],
      [payload.stopLossEnabled, payload.stopLossPercent, 'Stop Loss']
    ]) {
      if (enabled && (!Number.isFinite(percent) || percent < 0.1 || percent > 100)) {
        result.textContent = `${name}: usa un porcentaje entre 0.1% y 100%.`; return;
      }
    }
    const sign = payload.direction === 'LONG' ? 1 : -1;
    if (payload.takeProfitEnabled) payload.takeProfit = payload.referencePrice * (1 + sign * payload.takeProfitPercent / 100);
    if (payload.stopLossEnabled) payload.stopLoss = payload.referencePrice * (1 - sign * payload.stopLossPercent / 100);
    const summary = [
      `Orden BingX VST ${payload.type} ${payload.direction}`,
      `${payload.quantity} unidades de ${payload.symbol}`,
      payload.type === 'LIMIT' ? `Entrada ${payload.price}` : `Referencia ${payload.referencePrice}`,
      `${payload.marginType === 'ISOLATED' ? 'Aislado' : 'Cruzado'} · ${payload.leverage}×`,
      payload.takeProfitEnabled ? `TP ${payload.takeProfit}` : 'TP desactivado',
      payload.stopLossEnabled ? `SL ${payload.stopLoss}` : 'SL desactivado',
      'El envío usa únicamente credenciales VST. ¿Confirmas?'
    ].join('\n');
    if (!window.confirm(summary)) return;

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    result.textContent = 'Configurando margen y apalancamiento demo…';
    try {
      const data = await request('/api/demo/order', {
        method: 'POST', body: JSON.stringify(payload)
      });
      const id = data.data?.order?.orderId ?? data.data?.orderId ?? data.data?.id ?? 'confirmada por BingX';
      result.textContent = `Orden VST aceptada. ID: ${id}. Confirma el estado en BingX Demo.`;
      void refreshAccount(payload.type === 'LIMIT' ? 'orders' : 'positions');
    } catch (error) {
      result.textContent = error.data?.outcomeUnknown
        ? `${error.message} No la reenvíes hasta comprobar las órdenes en BingX VST.`
        : error.message;
      if (error.data?.error?.includes('Inicia sesión')) {
        form.hidden = true;
        login.hidden = false;
        setStatus('La sesión terminó. Ingresa de nuevo.');
      }
    } finally {
      button.disabled = false;
    }
  });
  $('clDemoLogout').addEventListener('click', async () => {
    try { await request('/api/demo/auth/logout', { method: 'POST', body: '{}' }); }
    catch {}
    form.hidden = true;
    login.hidden = false;
    if (accountPanel) accountPanel.hidden = true;
    result.textContent = '';
    setStatus('Sesión demo cerrada.');
  });
  refreshStatus();
})();
