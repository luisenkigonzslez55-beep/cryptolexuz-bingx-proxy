/* CRYPTOLEXUZ — APP.JS V64 COMPLETO
   Correcciones de sintaxis, indicadores, temporalidades, gráfico y escáner.
   Compatible con Lightweight Charts 4.2.2 y signals-engine.js V2.
   La simulación ficticia local se integra desde demo-trading.js.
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
  const tradFiNames={"NCCOGOLD2USD-USDT":"Oro/USDT","NCCO1OILWTI2USD-USDT":"Petróleo WTI/USDT","NCSKTSLA2USD-USDT":"Tesla/USDT","NCSKNVDA2USD-USDT":"NVIDIA/USDT","NCSKSPCX2USD-USDT":"SpaceX/USDT","NCSKANTHROPIC2USD-USDT":"Anthropic/USDT","NCSKDELL2USD-USDT":"Dell/USDT","NCSISP5002USD-USDT":"S&P 500/USDT"};
  const assetLabel=symbol=>Object.hasOwn(tradFiNames,symbol)?tradFiNames[symbol]:symbol;
  const ALL_TF=['1m','3m','5m','15m','30m','1h','2h','4h','6h','8h','12h','1d','3d','1w','1M'];
  const SCAN_TF=['5m','15m','1h','1m'];
  const SIGNAL_TF=['5m','15m'];
  const SUMMARY_TF=['1w','1d','4h','1h','30m','15m','5m','1m'];
  const PA_LABELS=['Semanal','Diario','Cuatro horas','Una hora','Treinta minutos','Quince minutos','Cinco minutos','Un minuto'];
  const SEC={'1m':60,'3m':180,'5m':300,'15m':900,'30m':1800,'1h':3600,'2h':7200,'4h':14400,'6h':21600,'8h':28800,'12h':43200,'1d':86400,'3d':259200,'1w':604800,'1M':2592000};
  const SETTINGS_KEY='cryptolexuz-chart-settings-v1', HISTORY_KEY='cryptolexuz-v31-history', LEGACY_HISTORY_KEY='cryptolexuz-v16-history';
  const MA_DEFAULT=[{period:55,color:C.orange,width:2,enabled:true},{period:100,color:C.red,width:3,enabled:false},{period:200,color:C.blue,width:2,enabled:false}];
  const EMA_DEFAULT=[{period:21,color:C.purple,width:2,enabled:true}];
  const IND_DEFAULT={VWAP:false,LSR:false,BOLL:false,SAR:false,MACD:false,KDJ:false,WR:false,CCI:false,SKDJ:false,Squeeze:false,MA:true,EMA:true,VOL:true,RSI:true,ADX:false,AO:false,FVG:true,IFVG:false,liquidity:false,sweeps:false,sweepPlan:false,prevDay:false,support:false,resistance:false};
  const charts={}, series={}, moving=new Map(), seriesCache=new WeakMap(), timers=[], cache=new Map(), levelLines=[];
  let prefs, rows=[], zones=[], pivots=[], history=[], currentKey='', chartRequest=0, tickerRequest=0, monitorRequest=0, scanRequest=0;
  let chartBusy=false, olderExhausted=false, tickerBusy=false, monitorBusy=false, scanBusy=false, verifyBusy=false;
  let olderOwner=null;
  let chartAgain=false, tickerAgain=false, monitorAgain=false, scanAgain=false;
  let socket=null, socketToken=0, reconnectTimer=null, lastWS=0, scanLast=0, monitorLast=0;
  let resizePending=false, overlayPending=false, syncingRange=false, markerSignature='', levelSignature='', lastRSI='RSI no disponible.';
  let profileAttached=null, lastProfileRows=null, keyLevels=[], fvgMinWidth=0;
  let rsiValues=[], displayedRsiDivergence=null, rsiDivergenceSignature='', skdjDivergenceSignature='';
  let activeSpeech=null;
  let zoneMemoryInput=null,zoneMemoryMarket='',zoneMemoryResult=[],zoneRangeTimer=0;
  const dailyReferenceCache=new Map();
  const referenceLabels={'15m':'15m','30m':'30m','4h':'4H','1d':'D','1w':'S','1M':'M'};
  const referenceTf=()=>Object.hasOwn(referenceLabels,prefs.options.previousCandleTf)?prefs.options.previousCandleTf:'1d';
  const referenceKey=(s,tf)=>[s.exchange,s.market,s.symbol,tf].join('|');
  const now=()=>Math.floor(Date.now()/1000);
  const emit=(name,detail={})=>window.dispatchEvent(new CustomEvent(name,{detail}));
  const put=(id,value)=>{const el=$(id);if(el&&el.textContent!==String(value))el.textContent=String(value);};
  const fmt=(v,n=2)=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))?Number(v).toLocaleString('en-US',{minimumFractionDigits:n,maximumFractionDigits:n}):'—';
  const safeJSON=(text,fallback)=>{try{return JSON.parse(text)||fallback;}catch{return fallback;}};
  const clone=a=>a.map(x=>({...x}));
  function normalizeLines(input,defaults){
    if(!Array.isArray(input))return clone(defaults);
    return input.slice(0,12).map(x=>({period:Math.max(1,Math.min(1000,Math.round(Number(x.period)||21))),color:/^#[0-9a-f]{6}$/i.test(x.color)?x.color:(defaults.find(d=>d.period===Number(x.period))?.color||C.purple),width:Math.max(1,Math.min(5,Number(x.width)||2)),enabled:x.enabled!==false,calcTf:ALL_TF.includes(x.calcTf)?x.calcTf:''}));
  }
  function readSettings(){
    let saved={};try{saved=safeJSON(CLPanelPrefs.getItem(SETTINGS_KEY),{});}catch(e){console.warn('Ajustes:',e);}
    const legacy=Array.isArray(saved.lines)?saved.lines:[];
    return {maLines:normalizeLines(saved.maLines||(legacy.length?legacy.filter(x=>Number(x.period)!==21):null),MA_DEFAULT),emaLines:normalizeLines(saved.emaLines||(legacy.length?legacy.filter(x=>Number(x.period)===21):null),EMA_DEFAULT),height:Math.max(240,Math.min(600,Number(saved.height)||360)),options:{countdown:true,multiperiod:true,bidask:false,priceLabelSize:11,showExtremes:true,bandWidth:1,bandOpacity:65,bandPalette:"classic",bandAverage:true,fvgDisplay:'focused',fvgOutlineWidth:1,ifvgOutlineWidth:1,skdjLines:'k',skdjDivergence:false,previousCandleTf:'1d',...saved.options},indicators:{...IND_DEFAULT,...saved.indicators}};
  }
  function saveSettings(){try{CLPanelPrefs.setItem(SETTINGS_KEY,JSON.stringify(prefs));}catch(e){console.warn('Ajustes:',e);}}
  prefs=readSettings();
  function selection(){const symbol=$('symbol')?.value||'BTC-USDT',bingxPerpetual=BINGX_PERPETUALS.has(symbol);return {symbol,tf:$('interval')?.value||'15m',exchange:bingxPerpetual?'bingx':($('exchange')?.value||'bingx').toLowerCase(),market:bingxPerpetual?'perpetual':($('market')?.value||'perpetual').toLowerCase()};}
  const key=s=>[s.exchange,s.market,s.symbol,s.tf].join('|');
  function syncCommodity(){if(BINGX_PERPETUALS.has($('symbol')?.value)){if($('exchange'))$('exchange').value='bingx';if($('market'))$('market').value='perpetual';}}
  function syncTimeframes(){const s=selection();document.querySelectorAll('[data-tf],[data-cl-tf]').forEach(b=>{const active=(b.dataset.tf||b.dataset.clTf)===s.tf;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});put('chartTitle',assetLabel(s.symbol)+' · '+s.tf);}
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
  function setSeries(target,data,force=false){if(!target)return;const prev=seriesCache.get(target),first=data[0],last=data.at(-1),lastColor=last?.color??last?.topFillColor1??last?.bottomFillColor2;if(force||!prev||!data.length||prev.length>data.length||prev.first!==first?.time||prev.lastTime>last?.time||data.length>prev.length+1){target.setData(data);}else if(last&&last.time===prev.lastTime){if(last.value!==prev.lastValue||lastColor!==prev.lastColor)target.update(last);}else if(last&&last.time>prev.lastTime){target.update(last);}else target.setData(data);seriesCache.set(target,{length:data.length,first:first?.time,lastTime:last?.time,lastValue:last?.value,lastColor});}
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

  function analysisInWords(value){
    const ones=['cero','uno','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez','once','doce','trece','catorce','quince','dieciséis','diecisiete','dieciocho','diecinueve','veinte','veintiuno','veintidós','veintitrés','veinticuatro','veinticinco','veintiséis','veintisiete','veintiocho','veintinueve'];
    const tens=['','','','treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa'];
    const hundreds=['','ciento','doscientos','trescientos','cuatrocientos','quinientos','seiscientos','setecientos','ochocientos','novecientos'];
    const apocope=s=>s.replace(/veintiuno$/,'veintiún').replace(/uno$/,'un');
    function integer(n){
      if(n<30)return ones[n];
      if(n<100)return tens[Math.floor(n/10)]+(n%10?' y '+integer(n%10):'');
      if(n===100)return 'cien';
      if(n<1000)return hundreds[Math.floor(n/100)]+(n%100?' '+integer(n%100):'');
      if(n<1e6){const q=Math.floor(n/1000);return (q===1?'mil':apocope(integer(q))+' mil')+(n%1000?' '+integer(n%1000):'');}
      if(n<=1e12){const q=Math.floor(n/1e6);return (q===1?'un millón':apocope(integer(q))+' millones')+(n%1e6?' '+integer(n%1e6):'');}
      return String(n).split('').map(d=>ones[+d]).join(' ');
    }
    return expandTimeframes(value).replace(/\bBTC\b/g,'bitcóin').replace(/\bETH\b/g,'etéreo').replace(/\/?\bUSDT\b/g,' u ese de te')
      .replace(/(^|[^A-Za-z\d])([−+\-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(?=\s|[.,%:;·)]|$)/g,(_all,left,n)=>{
        const sign=/^[−-]/.test(n)?'menos ':n[0]==='+'?'más ':'';
        const [a,b]=n.replace(/[−+,\-]/g,'').split('.');
        const tail=(b||'').replace(/0+$/,'');
        return left+sign+integer(Number(a))+(tail?' punto '+tail.split('').map(d=>ones[+d]).join(' '):'');
      }).replace(/%/g,' por ciento').replace(/×/g,' veces');
  }
  function voiceButton(getText,label='Escuchar explicación',voiceOptions=false){
    const button=document.createElement('button');
    button.type='button';
    button.title=label;
    button.textContent='🔊';
    button.setAttribute('aria-label',label);
    const wrapper=document.createElement('span');
    const status=document.createElement('small');
    status.setAttribute('aria-live','polite');
    wrapper.append(button,status);
    const isSpanish=v=>/^es(?:[-_]|$)/i.test(v.lang);
    const isLatin=v=>/^es[-_](?:419|mx|us|ar|bo|cl|co|cr|cu|do|ec|gt|hn|ni|pa|pe|pr|py|sv|uy|ve)(?:$|[-_])/i.test(v.lang);
    const listVoices=()=>Array.from(window.speechSynthesis?.getVoices?.()||[]).filter(isSpanish);
    let selectedAnalysisVoice=()=>null;
    let automaticVoiceNote=()=>'';
    if(voiceOptions){
      const ui=document.createElement('details'),menu=document.createElement('summary'),kind=document.createElement('select'),picker=document.createElement('select'),preview=document.createElement('button'),hint=document.createElement('small');
      const key='cryptolexuz-analysis-voice-v1';
      let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
      const keep=()=>{try{localStorage.setItem(key,JSON.stringify(saved));}catch{}};
      menu.textContent='Voz';
      kind.setAttribute('aria-label','Tipo de voz del análisis');
      kind.add(new Option('Masculina','male'));kind.add(new Option('Femenina','female'));
      kind.value=saved.mode==='female'?'female':'male';
      picker.setAttribute('aria-label','Voz en español disponible');
      preview.type='button';preview.textContent='Probar voz';
      hint.style.display='block';hint.setAttribute('aria-live','polite');
      const spanishVoices=listVoices;
      const fallbackPattern=()=>kind.value==='male'?/\b(jorge|diego|pedro|pablo|álvaro|alvaro|alonso|javier|tomas|tomás|male)\b/i:/\b(paulina|mónica|monica|helena|sabina|elvira|dalia|lucía|lucia|female)\b/i;
      selectedAnalysisVoice=()=>spanishVoices().find(v=>(v.voiceURI||v.name)===picker.value)||null;
      const update=()=>{
        const voices=spanishVoices(),available=voices.find(v=>(v.voiceURI||v.name)===saved[kind.value])||voices.find(v=>isLatin(v)&&fallbackPattern().test(v.name));
        picker.replaceChildren(new Option('Voz predeterminada del dispositivo',''));
        for(const voice of voices)picker.add(new Option(voice.name+' · '+voice.lang,voice.voiceURI||voice.name));
        picker.value=available?.voiceURI||available?.name||'';
        automaticVoiceNote=()=>!picker.value
          ? 'El navegador no ofrece una voz '+(kind.value==='male'?'masculina':'femenina')+' latinoamericana identificada. Se usa la voz disponible, que puede sonar distinta.'
          : '';
        hint.textContent=automaticVoiceNote();
      };
      kind.addEventListener('change',()=>{saved.mode=kind.value;keep();update();});
      picker.addEventListener('change',()=>{saved[kind.value]=picker.value;keep();hint.textContent=automaticVoiceNote();});
      preview.addEventListener('click',()=>speak('Hola, esta es la voz de análisis de Cripto Lexuz.'));
      window.speechSynthesis?.addEventListener?.('voiceschanged',update);
      ui.append(menu,kind,picker,preview,hint);wrapper.append(ui);update();
    }
    function speak(sample){
      if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){
        status.textContent=' Este navegador no puede leer en voz alta. El análisis sigue disponible en texto.';
        return;
      }
      if(activeSpeech){
        const same=activeSpeech.button===button;
        activeSpeech.button.textContent='🔊';
        activeSpeech=null;
        window.speechSynthesis.cancel();
        if(same)return;
      }
      const raw=String(sample||getText()||'').trim();
      if(voiceOptions&&!sample&&(!raw||/^Cargando/i.test(raw))){
        status.textContent=' Espera a que aparezca el análisis antes de tocar la bocina.';
        return;
      }
      const words=expandTimeframes(raw||'Explicación pendiente.').replace(/\s+/g,' ').trim();
      const chunks=[];
      for(const token of words.split(' ')){
        if(token.length>140){
          for(let i=0;i<token.length;i+=140)chunks.push(token.slice(i,i+140));
          continue;
        }
        const prev=chunks.at(-1);
        if(prev&&prev.length+token.length+1<=140)chunks[chunks.length-1]=prev+' '+token;
        else chunks.push(token);
      }
      const voices=listVoices();
      const spanish=selectedAnalysisVoice()||voices.find(v=>/^es[-_]mx$/i.test(v.lang))||voices.find(isLatin)||(!voiceOptions?voices[0]:null);
      const item={utterance:null,button,index:0};
      activeSpeech=item;
      button.textContent='⏹';
      status.textContent=voiceOptions?' '+automaticVoiceNote():'';
      const finish=()=>{
        if(activeSpeech!==item)return;
        button.textContent='🔊';
        activeSpeech=null;
      };
      const audioError=(error)=>{
        if(activeSpeech!==item)return;
        const partiallyRead=item.index>0;
        finish();
        if(error==='canceled'||error==='interrupted')return;
        const noVoice=error==='voice-unavailable'||error==='language-unavailable'||error==='synthesis-unavailable';
        status.textContent=noVoice
          ? ' El navegador no pudo usar esta voz. Prueba otra voz del dispositivo.'
          : error==='not-allowed'
            ? ' El navegador bloqueó el audio. Vuelve a tocar la bocina.'
            : error==='audio-busy'||error==='audio-hardware'
              ? ' No se pudo usar la salida de audio del dispositivo.'
              : partiallyRead
                ? ' La lectura se interrumpió. El análisis completo sigue en texto.'
                : ' El navegador no pudo iniciar la lectura. Puedes consultar el análisis en texto.';
      };
      const next=()=>{
        if(activeSpeech!==item)return;
        if(item.index>=chunks.length){finish();return;}
        const utterance=new SpeechSynthesisUtterance(chunks[item.index]);
        item.utterance=utterance;
        if(spanish)utterance.voice=spanish;
        utterance.lang=spanish?.lang||'es-MX';
        utterance.rate=.95;
        utterance.onend=()=>{if(activeSpeech===item&&item.utterance===utterance){item.index++;next();}};
        utterance.onerror=event=>{if(item.utterance===utterance)audioError(event.error);};
        try{window.speechSynthesis.speak(utterance);}catch(error){audioError(error?.name==='NotAllowedError'?'not-allowed':'synthesis-failed');}
      };
      next();
    }
    button.addEventListener('click',()=>speak());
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
      ['Color de franjas','bandPalette',[['classic','Rojo y verde'],['contrast','Naranja y azul']]],
      ['Cajas FVG / IFVG','fvgDisplay',[['focused','Solo importantes'],['recent','Recientes']]]
    ]){
      const field=document.createElement('label');
      field.textContent=name+' ';
      const picker=document.createElement('select');
      for(const [value,caption] of choices)picker.add(new Option(caption,value));
      if(key==='fvgDisplay')picker.id='clFvgDisplay';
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
      const voice=voiceButton(()=>label+'. '+el.textContent,'Escuchar '+label);
      if(id==='volumeInterpretation'&&$('priceChartArea')){
        voice.id='clVolumeStudyVoice';voice.classList.add('cl-study-voice');voice.hidden=!prefs.indicators.VOL;
        $('priceChartArea').append(voice);
      }else{
        if(el.parentElement?.matches('.oscillator-section'))voice.classList.add('cl-study-voice');
        el.after(voice);
      }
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
    const voice=voiceButton(()=>window.CryptolexuzIndicatorStudy(name),'Escuchar '+name);
    if(host.classList.contains('oscillator-section'))voice.classList.add('cl-study-voice');
    host.append(why,reading,voice);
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
    if(changed){lsrHistory=[];alignLsrHistory();}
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
      lsrHistory=history;alignLsrHistory();syncRanges(range());
      put(id,'Bybit · Largos '+fmt(last.long*100,1)+'% · Cortos '+fmt(last.short*100,1)+'% · '+new Date(last.time*1000).toLocaleString('es-MX'));
    }catch{
      if(token!==lsrToken)return;
      lsrHistory=[];alignLsrHistory();
      put(id,'Referencia de Bybit no disponible en este momento.');
    }
  }

  const extraOscillators={
    MACD:['DIF','DEA','Histograma'],KDJ:['K','D','J'],WR:['Williams %R'],
    CCI:['CCI'],LSR:['Largos %','Cortos %'],SKDJ:['K lenta','D lenta'],Squeeze:['Momentum']
  };
  const extraSeries={};

  function macdFillPoints(points){
    return points.map((point,i)=>{
      const prior=points[i-1]?.value, positive=point.value>=0;
      const strengthening=!Number.isFinite(prior)||(positive?point.value>=prior:point.value<=prior);
      if(positive)return {...point,topFillColor1:strengthening?'rgba(40,239,102,.93)':'rgba(22,157,67,.76)',topFillColor2:strengthening?'rgba(31,193,76,.73)':'rgba(16,114,53,.58)'};
      return {...point,bottomFillColor1:strengthening?'rgba(202,23,52,.72)':'rgba(128,23,46,.60)',bottomFillColor2:strengthening?'rgba(245,37,65,.93)':'rgba(160,28,53,.76)'};
    });
  }

  function buildMacdSeries(chart){
    // Each series is plotted in its original units; both scales share the same zero.
    // The signal has no numeric axis and cannot flatten the histogram.
    const centered=original=>{
      const info=original(),r=info?.priceRange;
      if(!r)return info;
      const bound=Math.max(Math.abs(r.minValue),Math.abs(r.maxValue),.00000001);
      return {...info,priceRange:{minValue:-bound,maxValue:bound}};
    };
    const scaleMargins={top:.12,bottom:.12};
    chart.priceScale('right').applyOptions({autoScale:true,scaleMargins});
    chart.applyOptions({handleScale:{axisPressedMouseMove:{time:true,price:false},axisDoubleClickReset:{time:true,price:false}}});
    const area=chart.addBaselineSeries({
      baseValue:{type:'price',price:0},lineVisible:false,autoscaleInfoProvider:centered,
      topLineColor:'transparent',bottomLineColor:'transparent',
      topFillColor1:'rgba(40,239,102,.93)',topFillColor2:'rgba(31,193,76,.73)',
      bottomFillColor1:'rgba(202,23,52,.72)',bottomFillColor2:'rgba(245,37,65,.93)',
      priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false
    });
    area.createPriceLine({price:0,color:'#ffffff',lineWidth:1,lineStyle:LightweightCharts.LineStyle.Dotted,axisLabelVisible:false});
    const dif=chart.addLineSeries({visible:false,priceLineVisible:false,lastValueVisible:false});
    const signal=chart.addLineSeries({priceScaleId:'macd-dea',autoscaleInfoProvider:centered,color:'#b9c3d2',lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});
    signal.priceScale().applyOptions({autoScale:true,scaleMargins});
    return [dif,signal,area];
  }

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
        title.textContent=name;
        title.title=name+' · '+labels.join(' / ');
        if(name==='MACD'){
          const legend=document.createElement('small');
          legend.textContent=' · DEA · escala propia';
          legend.title='La línea gris usa una escala aparte, con el mismo cero. El eje derecho corresponde al relleno.';
          legend.style.cssText='display:inline-block;margin-left:8px;color:#aeb6c6;font-size:10px;font-weight:400';
          title.append(legend);
        }
        host=document.createElement('div');
        panel.append(title,host);
        previous.after(panel);
        previous=panel;
      }
      if(name==='SKDJ'){
        const label=document.createElement('label');
        label.className='chart-controls';
        label.textContent='Líneas ';
        const picker=document.createElement('select');
        picker.id='clSkdjLines';
        picker.add(new Option('K y D','both'));
        picker.add(new Option('Solo K','k'));
        picker.value=skdjShowsD()?'both':'k';
        picker.addEventListener('change',()=>{
          prefs.options.skdjLines=picker.value;
          saveSettings();
          if(rows.length)updateExtraIndicators(rows,true);
        });
        label.append(picker);
        const toggle=document.createElement('button');
        toggle.type='button';toggle.id='clSkdjDivergences';toggle.textContent='Divergencias';
        toggle.setAttribute('aria-label','Divergencias del estocástico');
        toggle.title='Compara los picos y valles del precio con la línea K';
        toggle.addEventListener('click',()=>{
          prefs.options.skdjDivergence=!prefs.options.skdjDivergence;
          saveSettings();syncSkdjDivergenceButton();
          if(rows.length)updateExtraIndicators(rows,true);
        });
        host.before(label,toggle);syncSkdjDivergenceButton();
      }
      addStudyReading(panel,name);
      host.classList.add('cl-osc-plot');
      host.style.cssText='width:100%;height:145px;min-width:0';
      const chart=LightweightCharts.createChart(host,chartOptions(145));
      charts[name]=chart;
      preparePanelTimeline(name);
      extraSeries[name]=name==='MACD'?buildMacdSeries(chart):labels.map((_,i)=>
        name==='Squeeze'?chart.addHistogramSeries({priceLineVisible:false})
          :chart.addLineSeries({color:palette[i],lineWidth:1,priceLineVisible:false})
      );
      if(name==='SKDJ'){
        const opts={lineWidth:2,lineStyle:LightweightCharts.LineStyle.Dotted,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,pointMarkersVisible:true,autoscaleInfoProvider:()=>null};
        series.skdjDivergencePrice=charts.price.addLineSeries(opts);
        series.skdjDivergenceK=chart.addLineSeries(opts);
      }
      if(window.ResizeObserver)new ResizeObserver(()=>{
        if(host.clientWidth&&host.clientHeight)chart.resize(host.clientWidth,fullscreenChartActive()?host.clientHeight:145);
      }).observe(host);
    }
  }

  function skdjShowsD(){return prefs.options.skdjLines!=='k';}
  function syncSkdjDivergenceButton(){
    const button=$('clSkdjDivergences'),active=prefs.options.skdjDivergence===true;
    if(button){button.setAttribute('aria-pressed',String(active));button.classList.toggle('active',active);}
  }
  function findSkdjDivergence(candles,kByTime){
    const swings=detectPivots(candles);
    let latest=null;
    for(const type of ['high','low']){
      const same=swings.filter(p=>p.type===type).slice(-12);
      for(let i=1;i<same.length;i++){
        const a=same[i-1],b=same[i],t1=candles[a.index].time,t2=candles[b.index].time;
        const k1=kByTime.get(t1),k2=kByTime.get(t2);
        if(!Number.isFinite(k1)||!Number.isFinite(k2)||(latest&&latest.time>=t2))continue;
        const bear=type==='high'&&b.price>a.price&&k2<k1-2;
        const bull=type==='low'&&b.price<a.price&&k2>k1+2;
        if(bear||bull)latest={time:t2,bull,price:[{time:t1,value:a.price},{time:t2,value:b.price}],k:[{time:t1,value:k1},{time:t2,value:k2}]};
      }
    }
    return latest;
  }
  function drawSkdjDivergence(finding){
    const a=series.skdjDivergencePrice,b=series.skdjDivergenceK;
    if(!a||!b)return;
    const signature=finding?JSON.stringify(finding):'';
    if(signature===skdjDivergenceSignature)return;
    skdjDivergenceSignature=signature;
    if(finding){const color=finding.bull?'#5cf4cc':'#ff9a35';a.applyOptions({color});b.applyOptions({color});}
    a.setData(finding?.price??[]);b.setData(finding?.k??[]);
  }
  function updateExtraIndicators(data,force){
    const closes=data.map(bar=>bar.close);
    const typical=data.map(bar=>(bar.high+bar.low+bar.close)/3);
    const average20=sma(closes,20);
    const opt=(name,defaults)=>window.CryptolexuzChartStudySettings?.normalize(name,prefs.options.chartStudy?.[name])??defaults;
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
        if(name==='SKDJ')drawSkdjDivergence(null);
        extraSeries[name].forEach(target=>setSeries(target,[],force));
        continue;
      }
      if(name==='VWAP')results[name]=[dailyVWAP(data,selection().tf)];
      if(name==='BOLL'){
        const {period,deviation:factor}=opt(name,{period:20,deviation:2});
        const mid=period===20?average20:sma(closes,period);
        const deviation=closes.map((_,i)=>i<period-1?null:
          factor*Math.sqrt(closes.slice(i-period+1,i+1).reduce((sum,x)=>sum+(x-mid[i])**2,0)/period));
        results[name]=[mid,mid.map((x,i)=>x===null?null:x+deviation[i]),mid.map((x,i)=>x===null?null:x-deviation[i])];
      }
      if(name==='SAR'){
        const {start,step,max}=opt(name,{start:.02,step:.02,max:.2});
        let rising=closes[1]>=closes[0], extreme=rising?data[0].high:data[0].low;
        let value=rising?data[0].low:data[0].high, factor=start;
        results[name]=[data.map((bar,i)=>{
          if(i===0)return null;
          const previous=data[i-1], before=data[Math.max(0,i-2)];
          value+=factor*(extreme-value);
          value=rising?Math.min(value,previous.low,before.low):Math.max(value,previous.high,before.high);
          if(rising?bar.low<value:bar.high>value){
            rising=!rising;value=extreme;extreme=rising?bar.high:bar.low;factor=start;
          }else if(rising?bar.high>extreme:bar.low<extreme){
            extreme=rising?bar.high:bar.low;factor=Math.min(max,factor+step);
          }
          return value;
        })];
      }
      if(name==='MACD'){
        const m=opt(name,{fast:12,slow:26,signal:9});
        const fast=ema(closes,m.fast),slow=ema(closes,m.slow);
        const dif=fast.map((value,i)=>value!==null&&slow[i]!==null?value-slow[i]:null);
        const offset=Math.min(closes.length,m.slow-1);
        const signal=Array(offset).fill(null).concat(ema(dif.slice(offset),m.signal));
        results[name]=[dif,signal,dif.map((x,i)=>signal[i]==null?null:x-signal[i])];
      }
      if(name==='WR')results[name]=[stochastic(opt(name,{period:14}).period).map(x=>x===null?null:x-100)];
      if(name==='CCI'){
        const {period}=opt(name,{period:20}),average=sma(typical,period);
        results[name]=[typical.map((x,i)=>{
          if(i<period-1)return null;
          const mean=average[i],deviation=typical.slice(i-period+1,i+1).reduce((sum,y)=>sum+Math.abs(y-mean),0)/period;
          return deviation?(x-mean)/(.015*deviation):0;
        })];
      }
      if(name==='KDJ'){
        const par=opt(name,{period:9,k:3,d:3});
        let k=50,d=50;
        const pairs=stochastic(par.period).map(x=>{
          if(x===null)return [null,null,null];
          k=((par.k-1)*k+x)/par.k;d=((par.d-1)*d+k)/par.d;
          return [k,d,3*k-2*d];
        });
        results[name]=[0,1,2].map(i=>pairs.map(pair=>pair[i]));
      }
      if(name==='SKDJ'){
        const par=opt(name,{period:9,first:3,second:3,d:3});
        const k=smooth(smooth(stochastic(par.period),par.first),par.second);
        results[name]=[k,smooth(k,par.d)];
        if(prefs.options.skdjDivergence===true){
          const confirmedCandles=closed(data,selection().tf).slice(-300);
          const kByTime=new Map(data.map((bar,i)=>[bar.time,k[i]]));
          drawSkdjDivergence(findSkdjDivergence(confirmedCandles,kByTime));
        }else drawSkdjDivergence(null);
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
      const soloK=name==='SKDJ'&&!skdjShowsD();
      const latest=(soloK?results[name].slice(0,1):results[name]).map(values=>values.at(-1)).filter(Number.isFinite);
      const readout=latest.length?latest.map((value,i)=>{
        const label=extraOscillators[name]?.[i]??(['Media','Superior','Inferior'][i]);
        return (name==='VWAP'||name==='SAR'?'Valor':label)+' '+fmt(value,4);
      }).join(' · '):name==='VWAP'?'Disponible con velas intradía y sesión UTC completa.':'Esperando historial suficiente.';
      put('clStudy'+name,name==='Squeeze'?$('squeezeValue')?.textContent||readout:readout);
      results[name].forEach((values,i)=>{
        if(soloK&&i===1){setSeries(extraSeries[name][i],[],force);return;}
        const points=lineData(data,values);
        const styled=name==='MACD'&&i===2?macdFillPoints(points)
          :name==='Squeeze'?points.map(point=>({...point,color:point.value>=0?C.green:C.red})):points;
        setSeries(extraSeries[name][i],styled,force);
      });
    }
  }

  function syncExtraIndicators(){
    for(const name of [...Object.keys(extraOscillators),'BOLL','SAR','VWAP']){
      const panel=$('clStudyPanel'+name)||$(name==='Squeeze'?'squeezeSection':'clIndicator'+name);
      if(panel)panel.hidden=!prefs.indicators[name];
    }
  }

  function comparisonStudies(data,wanted,tf){
    const close=data.map(c=>c.close), specs=[];
    for(const [group,configs,calc] of [['MA',prefs.maLines,sma],['EMA',prefs.emaLines,ema]]){
      if(!wanted[group])continue;
      for(const conf of configs.filter(x=>x.enabled!==false)){
        specs.push({id:group+conf.period,type:'line',color:conf.color,width:conf.width,data:lineData(data,calc(close,conf.period))});
      }
    }
    if(wanted.VOL)specs.push({id:'VOL',type:'histogram',pane:'volume',data:data.map(volumeBar)});
    if(wanted.RSI)specs.push({id:'RSI',type:'line',pane:'rsi',color:'#a85af4',width:1,data:lineData(data,rsi(close))});
    if(wanted.support||wanted.resistance){
      for(const z of deriveKeyLevels(closed(data,tf),data.at(-1)?.close,wanted))specs.push({id:z.title,type:'level',...z});
    }
    return specs;
  }
  function chartAppearance(){
    const light=document.documentElement.dataset.clAppearance==='light';
    const glass=!light&&!window.CLComparisonPanel;
    const grid=light?'#e6eaf2':glass?'rgba(195,205,235,0.12)':'#141414',borderColor=light?'#c6cddd':'#343434';
    return {layout:{attributionLogo:false,background:{type:'solid',color:window.CLComparisonPanel?(light?'#ffffff':'#000000'):'rgba(0,0,0,0)'},textColor:light?'#364258':'#c9d3ee',fontSize:priceLabelSize()},grid:{vertLines:{color:grid},horzLines:{color:grid}},rightPriceScale:{borderColor,minimumWidth:65},timeScale:{borderColor}};
  }
  function mainGridAppearance(){return {grid:{vertLines:{visible:false},horzLines:{visible:false}},rightPriceScale:{textColor:'transparent',ticksVisible:false}};}
  function squarePriceTicks(candle,height){
    const a=candle.coordinateToPrice(0), b=candle.coordinateToPrice(height);
    if(![a,b].every(Number.isFinite)||height<50||a===b)return {ticks:[],spacing:86};
    const high=Math.max(a,b),low=Math.min(a,b),raw=(high-low)*85/height;
    const magnitude=10**Math.floor(Math.log10(raw));
    if(!magnitude||!Number.isFinite(magnitude))return {ticks:[],spacing:86};
    const interval=([1,1.25,1.5,2,2.5,3,4,5,6,8,10].find(k=>k*magnitude>=raw)||10)*magnitude;
    const digits=Math.min(12,Math.max(0,Math.ceil(-Math.log10(magnitude))+2)),ticks=[];
    const first=Math.ceil(low/interval),end=Math.floor(high/interval);
    for(let i=first;i<=end&&i-first<32;i++){
      const value=Number((i*interval).toFixed(digits)),y=candle.priceToCoordinate(value);
      if(y!=null&&Number.isFinite(y)&&y>=11&&y<=height-11)ticks.push({y,value,digits});
    }
    return {ticks,spacing:Math.max(60,Math.min(155,height*interval/(high-low)))};
  }
  function attachMainPriceLook(chart,candle){
    const light=()=>document.documentElement.dataset.clAppearance==='light';
    const paintGrid={draw(){},drawBackground(target){target.useMediaCoordinateSpace(({context:ctx,mediaSize:{width,height}})=>{
      if(!rows.length)return;
      const {ticks,spacing}=squarePriceTicks(candle,height);
      ctx.save();ctx.strokeStyle=light()?'#e3e7ef':'rgba(170,180,205,.12)';ctx.lineWidth=1;
      ctx.beginPath();
      for(const {y} of ticks){ctx.moveTo(0,y);ctx.lineTo(width,y);}
      for(let x=width-spacing;x>0;x-=spacing){ctx.moveTo(x,0);ctx.lineTo(x,height);}
      ctx.stroke();ctx.restore();
    });}};
    const paintPrice={draw(target){target.useMediaCoordinateSpace(({context:ctx,mediaSize:{width,height}})=>{
      const last=rows.at(-1);if(!last)return;
      const x=chart.timeScale().timeToCoordinate(last.time), y=candle.priceToCoordinate(last.close);
      if(![x,y].every(Number.isFinite)||x<0||x>=width||y<0||y>height)return;
      ctx.save();ctx.strokeStyle=mainPriceLineColor();ctx.lineWidth=1;ctx.setLineDash([2,3]);
      ctx.beginPath();ctx.moveTo(x+1,y);ctx.lineTo(width,y);ctx.stroke();ctx.restore();
    });}};
    const paintScale={draw(target){target.useMediaCoordinateSpace(({context:ctx,mediaSize:{width,height}})=>{
      if(!rows.length)return;
      const current=candle.priceToCoordinate(rows.at(-1).close);
      const marked=levelLines.filter(l=>l.options().axisLabelVisible).map(l=>candle.priceToCoordinate(l.options().price));
      ctx.save();ctx.fillStyle=light()?'#536179':'#a7adb9';ctx.font=priceLabelSize()+'px sans-serif';ctx.textBaseline='middle';ctx.textAlign='right';
      for(const {y,value,digits} of squarePriceTicks(candle,height).ticks){
        if([current,...marked].some(p=>Number.isFinite(p)&&Math.abs(p-y)<priceLabelSize()+3))continue;
        ctx.fillText(value.toLocaleString('en-US',{maximumFractionDigits:digits}),width-7,y,Math.max(0,width-11));
      }
      ctx.restore();
    });}};
    const pane=[{zOrder:()=> 'bottom',renderer:()=>paintGrid},{zOrder:()=> 'normal',renderer:()=>paintPrice}];
    const axis=[{zOrder:()=> 'bottom',renderer:()=>paintScale}];
    candle.attachPrimitive({paneViews:()=>pane,priceAxisPaneViews:()=>axis});
  }
  const mainPriceLineColor=()=>document.documentElement.dataset.clAppearance==='light'?'#28354a':'#ffffff';
  const syncChartBackground=()=>{
    for(const chart of Object.values(charts))chart?.applyOptions(chartAppearance());
    if(!window.CLComparisonPanel)charts.price?.applyOptions(mainGridAppearance());
    if(!window.CLComparisonPanel)series.price?.applyOptions({priceLineColor:mainPriceLineColor()});
    scheduleOverlay();
  };
  window.addEventListener('cryptolexuz:appearance',syncChartBackground);
  window.addEventListener('cryptolexuz:chart-background-change',syncChartBackground);
  function chartOptions(height){return {width:Math.max(300,$('chart')?.clientWidth||300),height,...chartAppearance(),timeScale:{...chartAppearance().timeScale,visible:false,timeVisible:true,secondsVisible:false,rightOffset:5,barSpacing:9,minBarSpacing:.5},crosshair:{mode:LightweightCharts.CrosshairMode.Normal},handleScroll:{mouseWheel:false,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},handleScale:{mouseWheel:true,pinch:true,axisPressedMouseMove:{time:true,price:true},axisDoubleClickReset:true},kineticScroll:{touch:true,mouse:true}};}
  function range(){try{const r=charts.price?.timeScale().getVisibleLogicalRange();return Number.isFinite(r?.from)&&Number.isFinite(r?.to)?{from:r.from,to:r.to}:null;}catch{return null;}}
  function restore(r){if(!r||!charts.price)return;try{charts.price.timeScale().setVisibleLogicalRange(r);}catch{}}
  function resetView(){if(!charts.price||!rows.length)return;const visible=window.CLComparisonPanel?Math.max(12,Math.min(32,Math.floor(($('chart')?.clientWidth||300)/13))):50;restore({from:Math.max(0,rows.length-visible),to:rows.length+3});}
  function syncRanges(r){if(syncingRange||!r||!Number.isFinite(r.from)||!Number.isFinite(r.to))return;syncingRange=true;try{for(const name of ['rsi','adx','ao',...Object.keys(extraOscillators)]){if(charts[name]){const old=charts[name].timeScale().getVisibleLogicalRange();if(!old||Math.abs(old.from-r.from)>.05||Math.abs(old.to-r.to)>.05)charts[name].timeScale().setVisibleLogicalRange(r);}}}catch{}finally{syncingRange=false;}scheduleSharedTimeline();scheduleOverlay();}

  // Shared timeline: the candles own the horizontal range of every panel.
  const panelTimelines = {};
  let timelineKey='', timelineQueued=false, timelineStamp='', lsrHistory=[];
  function preparePanelTimeline(name){
    const chart=charts[name];
    if(!chart||panelTimelines[name])return;
    chart.applyOptions({handleScroll:false,handleScale:false,kineticScroll:{touch:false,mouse:false},rightPriceScale:{scaleMargins:{top:.08,bottom:.08}}});
    panelTimelines[name]=chart.addLineSeries({visible:false,priceLineVisible:false,lastValueVisible:false});
  }
  function alignLsrHistory(){
    const allowed=new Set(rows.map(row=>row.time));
    const matching=lsrHistory.filter(row=>allowed.has(row.time));
    extraSeries.LSR?.forEach((line,i)=>line.setData(matching.map(row=>({time:row.time,value:(i?row.short:row.long)*100}))));
  }
  function syncPanelTimelines(){
    const newKey=[currentKey,rows.length,rows[0]?.time,rows.at(-1)?.time].join('|');
    if(timelineKey===newKey)return;
    timelineKey=newKey;
    const data=rows.map(({time})=>({time}));
    alignLsrHistory();
    for(const line of Object.values(panelTimelines))line.setData(data);
    syncRanges(range());scheduleSharedTimeline();
  }
  const axisHour=new Intl.DateTimeFormat('es-MX',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const axisDate=new Intl.DateTimeFormat('es-MX',{day:'numeric',month:'short'});
  function scheduleSharedTimeline(){
    if(timelineQueued)return;
    timelineQueued=true;
    requestAnimationFrame(()=>{timelineQueued=false;renderSharedTimeline();});
  }
  function placePlotControls(host,axisWidth){
    if(!host||!Number.isFinite(axisWidth)||axisWidth<1)return;
    const width=axisWidth+'px';
    if(host.style.getPropertyValue('--cl-plot-gutter')!==width)host.style.setProperty('--cl-plot-gutter',width);
  }
  function renderSharedTimeline(){
    const strip=$('clChartTimeLabels'), chart=charts.price, r=range();
    if(!strip||!chart||!strip.clientWidth)return;
    const scale=chart.timeScale();
    const width=$('chart').clientWidth-Math.max(65,chart.priceScale('right').width());
    const requiredWidth=chart.priceScale('right').width();
    placePlotControls($('priceChartArea'),requiredWidth);
    // A longer indicator value must never push its candles out of alignment.
    for(const name of Object.keys(panelTimelines)){
      const panel=charts[name];
      if(panel.options().rightPriceScale.minimumWidth!==requiredWidth)panel.applyOptions({rightPriceScale:{minimumWidth:requiredWidth}});
      const host=$(name==='rsi'?'rsiSection':name==='adx'?'adxSection':name==='ao'?'aoSection':name==='Squeeze'?'squeezeSection':'clIndicator'+name);
      if(host&&!host.hidden)placePlotControls(host,Math.max(requiredWidth,panel.priceScale('right').width()));
    }
    const from=Math.max(0,Math.ceil(r?.from??0)), to=Math.min(rows.length-1,Math.floor(r?.to??-1));
    const begin=scale.logicalToCoordinate(from), next=scale.logicalToCoordinate(from+1);
    const step=next-begin;
    const days=String(selection().tf).match(/[dDwWM]/);
    const labels=[];
    let lastX=-90, lastDay='';
    if(width&&step>0){
      const jump=Math.max(1,Math.ceil(90/step));
      for(let i=from;i<=to;i+=jump){
        const x=scale.logicalToCoordinate(i);
        if(x===null||x<39||x>width-39||x-lastX<85)continue;
        const date=new Date(rows[i].time*1000), day=axisDate.format(date);
        labels.push([Math.round(x),days||lastDay&&lastDay!==day?day:axisHour.format(date)]);
        lastDay=day; lastX=x;
      }
    }
    const stamp=JSON.stringify(labels);
    if(timelineStamp===stamp)return;
    timelineStamp=stamp;
    strip.replaceChildren(...labels.map(([x,label])=>{
      const node=document.createElement('span');node.style.left=x+'px';node.textContent=label;return node;
    }));
  }
  function fullscreenChartActive(){return Boolean($('chartSection')?.classList.contains('cl-chart-fullscreen'));}
  function syncVolumeDisplay(){
    const enabled=Boolean(prefs.indicators.VOL);
    series.volume?.applyOptions({visible:enabled});
    if($('clVolumeStudyVoice'))$('clVolumeStudyVoice').hidden=!enabled;
    charts.price?.priceScale('right').applyOptions({scaleMargins:{top:.09,bottom:enabled?.23:.10}});
  }
  function resize(){
    const full=fullscreenChartActive();
    for(const [name,id,height] of [['price','chart',360],['rsi','rsiChart',145],['adx','adxChart',145],['ao','aoChart',145]]){
      const el=$(id);
      if(!charts[name]||!el||el.clientWidth<1||el.clientHeight<1)continue;
      const h=name==='price'?(window.CLComparisonPanel?el.clientHeight:Math.max(240,el.clientHeight||prefs.height)):(full?el.clientHeight:height);
      charts[name].resize(Math.round(el.clientWidth),Math.round(h));
    }
    syncRanges(range());scheduleSharedTimeline();
    resizeCanvas();scheduleOverlay();redrawModules();
  }
  function scheduleResize(){if(resizePending)return;resizePending=true;requestAnimationFrame(()=>{resizePending=false;resize();});}
  function resizeCanvas(){const c=$('zonesCanvas'),a=$('priceChartArea');if(!c||!a||!a.clientWidth||!a.clientHeight)return;const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(a.clientWidth*dpr),h=Math.round(a.clientHeight*dpr);if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;c.style.pointerEvents='none';c.getContext('2d')?.setTransform(dpr,0,0,dpr,0,0);}
  function scheduleOverlay(){if(overlayPending)return;overlayPending=true;requestAnimationFrame(()=>{overlayPending=false;drawFullWidthBands();});}
  function redrawModules(){for(const name of ['CryptolexuzFibonacci','CryptolexuzRangeBoxes','CryptolexuzVolumeProfile']){try{window[name]?.redraw?.();}catch(e){console.warn(name,e);}}}
  function announceReady(){if(!charts.price||!series.price)return;const chart=charts.price,candle=series.price;window.CryptolexuzChart={chart,chartApi:chart,candle,candleSeries:candle,applyOptions:x=>chart.applyOptions(x),timeScale:()=>chart.timeScale(),getRows:()=>rows,getCandles:()=>rows,getSelection:selection,resetView,resize};window.clChart=chart;window.chartApi=chart;emit('cryptolexuz:chart-ready',{chart,candle,candleSeries:candle,rows,candles:rows,getRows:()=>rows,getSelection:selection});}
  function attachProfile(){const p=window.CryptolexuzVolumeProfile||window.CRYPTOLEXUZ_VOLUME_PROFILE;if(!p||!charts.price||!series.price||p===profileAttached)return;try{p.attach?.(charts.price,series.price,{getRows:()=>rows,getCandles:()=>rows,getSelection:selection});profileAttached=p;}catch(e){console.warn('Volume Profile:',e);}}
  function updateModules(force=false){syncPanelTimelines();attachProfile();const p=window.CryptolexuzVolumeProfile||window.CRYPTOLEXUZ_VOLUME_PROFILE;if(p&&lastProfileRows!==rows){try{if(typeof p.setData==='function')p.setData(rows);else p.updateData?.(rows);lastProfileRows=rows;}catch(e){console.warn('Volume Profile:',e);}}emit('cryptolexuz:candles-updated',{chart:charts.price,candle:series.price,candleSeries:series.price,rows,candles:rows,selection:selection(),force});if(force)redrawModules();}
  function movingConfigurations(){return [...prefs.maLines.map(x=>({...x,method:'sma',enabled:x.enabled!==false&&prefs.indicators.MA!==false})),...prefs.emaLines.map(x=>({...x,method:'ema',enabled:x.enabled!==false&&prefs.indicators.EMA!==false}))];}
  const fixedEmaCache=new Map();
  const movingId=conf=>conf.method+':'+conf.period+(conf.method==='ema'&&conf.calcTf?':'+conf.calcTf:'');
  function rebuildMoving(){
    if(!charts.price)return;
    const wanted=new Set();
    for(const conf of movingConfigurations()){
      const id=movingId(conf);
      wanted.add(id);
      let item=moving.get(id);
      const fixed=conf.method==='ema'&&conf.calcTf;
      const opts={color:conf.color,lineWidth:conf.width,title:fixed?'EMA '+conf.period+' · '+conf.calcTf:'',lineType:fixed?LightweightCharts.LineType.WithSteps:LightweightCharts.LineType.Simple};
      if(!item){item=charts.price.addLineSeries({...opts,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false});moving.set(id,item);}
      else item.applyOptions(opts);
    }
    for(const [id,item] of moving)if(!wanted.has(id)){
      try{charts.price.removeSeries(item);}catch{}
      seriesCache.delete(item);moving.delete(id);
    }
  }
  function fixedEmaPoints(chartRows,source,tf,period,at){
    const completed=source.filter(c=>sweepCandleEnd(c.time,tf)<=at);
    const values=ema(completed.map(c=>c.close),period);
    let i=-1;
    return chartRows.flatMap(bar=>{
      while(i+1<completed.length&&sweepCandleEnd(completed[i+1].time,tf)<=bar.time)i++;
      return Number.isFinite(values[i])?[{time:bar.time,value:values[i]}]:[];
    });
  }
  function fixedEmaSource(s,tf,period,first,at){
    const id=referenceKey(s,tf);
    let slot=fixedEmaCache.get(id);
    if(!slot){
      slot={data:[],busy:false,retry:0,next:0,warm:0,first:Infinity};
      fixedEmaCache.set(id,slot);
      if(fixedEmaCache.size>32)for(const [k,other] of fixedEmaCache){
        if(k!==id&&!other.busy){fixedEmaCache.delete(k);break;}
      }
    }
    const warm=Math.min(1700,Math.max(200,period*5));
    const enough=slot.warm>=warm&&slot.first<=first;
    if(!slot.busy&&at>=slot.retry&&(!enough||at>=slot.next)){
      slot.busy=true;
      const backfill=!enough, selectionKey=key(s);
      (async()=>{
        const source={...s,tf};
        const latest=await loadCandles(source,backfill?700:Math.min(700,Math.max(6,Math.ceil((at-slot.next)/(SEC[tf]||60))+5)));
        if(!latest.length)throw Error('Sin velas para la EMA fija');
        const priorLast=slot.data.at(-1)?.time;
        const gap=priorLast!=null&&latest[0].time>sweepCandleEnd(priorLast,tf);
        const data=new Map([...(gap?[]:slot.data),...latest].map(bar=>[bar.time,bar]));
        const oldest=Math.min(gap?Infinity:(slot.data[0]?.time??Infinity),latest[0].time);
        let cursor=oldest;
        let olderCount=[...data.values()].filter(bar=>sweepCandleEnd(bar.time,tf)<=first).length;
        if(backfill||gap){
          for(let page=0;page<5&&olderCount<warm&&data.size<3000;page++){
            if(key(selection())!==selectionKey)break;
            const older=(await loadCandles(source,700,cursor)).filter(bar=>bar.time<cursor);
            if(!older.length)break;
            cursor=older[0].time;
            for(const bar of older){data.set(bar.time,bar);if(sweepCandleEnd(bar.time,tf)<=first)olderCount++;}
          }
          slot.warm=warm;slot.first=first;
        }
        slot.data=[...data.values()].sort((a,b)=>a.time-b.time).slice(-3500);
        slot.next=sweepCandleEnd(slot.data.at(-1).time,tf)+3;
        slot.retry=now()+(slot.next<=now()?12:3);
      })().catch(()=>{slot.retry=now()+30;}).finally(()=>{
        slot.busy=false;
        if(currentKey===key(selection())&&currentKey===selectionKey&&rows.length){
          updateMoving(rows.map(c=>c.close),true);
        }
      });
    }
    return slot.data;
  }
  function updateMoving(closes,force=false){
    rebuildMoving();
    const s=selection(),at=now()-2;
    for(const conf of movingConfigurations()){
      const target=moving.get(movingId(conf));
      if(!conf.enabled){setSeries(target,[],force);continue;}
      if(conf.method==='ema'&&conf.calcTf){
        if(!rows.length||currentKey!==key(s)){setSeries(target,[],force);continue;}
        const source=fixedEmaSource(s,conf.calcTf,conf.period,rows[0].time,at);
        setSeries(target,fixedEmaPoints(rows,source,conf.calcTf,conf.period,at),force);
        continue;
      }
      const values=conf.method==='ema'?ema(closes,conf.period):sma(closes,conf.period);
      setSeries(target,lineData(rows,values),force);
    }
  }
  const namedLines={ema21:['ema',21],ma55:['sma',55],ma100:['sma',100],ma200:['sma',200]};
  const indicatorMap={vwap:"VWAP",lsr:"LSR",boll:'BOLL',sar:'SAR',macd:'MACD',kdj:'KDJ',wr:'WR',cci:'CCI',skdj:'SKDJ',squeeze:'Squeeze',rsi:'RSI',adx:'ADX',ao:'AO',volume:'VOL',vol:'VOL',fvg:'FVG',ifvg:'IFVG',liquidity:'liquidity',sweeps:'sweeps',sweepplan:'sweepPlan',prevday:'prevDay',support:'support',resistance:'resistance',ma:'MA',ema:'EMA'};
  function indicatorActive(name){name=String(name||'').toLowerCase();if(namedLines[name]){const [method,period]=namedLines[name],group=method==='ema'?'EMA':'MA',list=method==='ema'?prefs.emaLines:prefs.maLines;return prefs.indicators[group]!==false&&list.some(x=>x.period===period&&x.enabled!==false);}const k=indicatorMap[name];return k?prefs.indicators[k]!==false:false;}
  function updateButtons(){document.querySelectorAll('[data-indicator],[data-osc]').forEach(b=>{const name=String(b.dataset.indicator||b.dataset.osc||'').toLowerCase(),active=indicatorActive(name);if(!indicatorMap[name]&&!namedLines[name]){b.setAttribute('aria-disabled','true');return;}b.removeAttribute('aria-disabled');b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});}
  function updatePanelVisibility(){syncExtraIndicators();void updateLongShort();for(const [id,name] of [['rsiSection','RSI'],['adxSection','ADX'],['aoSection','AO']])if($(id))$(id).hidden=!prefs.indicators[name];syncVolumeDisplay();
    scheduleResize();}
  function setIndicator(name,active){name=String(name||'').toLowerCase();if(name==='sweepplan'){if(active)window.CryptolexuzSweepResults?.open();return;}if(namedLines[name]){const [method,period]=namedLines[name],group=method==='ema'?'EMA':'MA',list=method==='ema'?prefs.emaLines:prefs.maLines;let line=list.find(x=>x.period===period);if(!line){const d=(method==='ema'?EMA_DEFAULT:MA_DEFAULT).find(x=>x.period===period);line={...(d||{period,color:C.purple,width:2,enabled:false})};list.push(line);}line.enabled=Boolean(active);if(active)prefs.indicators[group]=true;}else{const k=indicatorMap[name];if(!k)return;prefs.indicators[k]=Boolean(active);}saveSettings();updateButtons();updatePanelVisibility();if(rows.length)updateIndicators(true);else{updateLevels();}emit('cryptolexuz:indicator-state-updated',{settings:prefs});}
  function toggleIndicator(name){setIndicator(name,!indicatorActive(name));}
  function applySavedIndicators(){prefs=readSettings();refreshPreviousDay();if($('clFvgDisplay'))$('clFvgDisplay').value=prefs.options.fvgDisplay;if($('clSkdjLines'))$('clSkdjLines').value=skdjShowsD()?'both':'k';syncSkdjDivergenceButton();updateButtons();updatePanelVisibility();if($('chart'))$('chart').style.height=prefs.height+'px';if(rows.length)updateIndicators(true);scheduleResize();}
  function createCharts(){if(!window.LightweightCharts||!$('chart')){put('message','No se pudo cargar Lightweight Charts.');connection('Error de gráfica',C.red);return false;}charts.price=LightweightCharts.createChart($('chart'),{...chartOptions(prefs.height),trackingMode:{exitMode:LightweightCharts.TrackingModeExitMode.OnTouchEnd}});if(!window.CLComparisonPanel)charts.price.applyOptions(mainGridAppearance());series.price=charts.price.addCandlestickSeries({upColor:C.green,downColor:C.red,wickUpColor:C.green,wickDownColor:C.red,borderVisible:false,...(window.CLComparisonPanel?{}:{priceLineVisible:false,lastValueVisible:true,priceLineColor:mainPriceLineColor()})});if(!window.CLComparisonPanel)attachMainPriceLook(charts.price,series.price);rebuildMoving();for(const [name,id,height] of [['rsi','rsiChart',145],['adx','adxChart',145],['ao','aoChart',145]])if($(id))charts[name]=LightweightCharts.createChart($(id),chartOptions(height));series.volume=charts.price.addHistogramSeries({priceFormat:{type:'volume'},priceScaleId:'volume-overlay',priceLineVisible:false,lastValueVisible:false,base:0});series.volume.priceScale().applyOptions({scaleMargins:{top:.79,bottom:0}});updatePanelVisibility();if(charts.rsi){series.rsi=charts.rsi.addLineSeries({color:C.purple,lineWidth:2,priceLineVisible:false});series.rsiDivergence=charts.rsi.addLineSeries({lineWidth:2,lineStyle:LightweightCharts.LineStyle.Dashed,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false,pointMarkersVisible:true,autoscaleInfoProvider:()=>null});for(const level of [30,50,70])series.rsi.createPriceLine({price:level,color:'#657399',lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:true});}if(charts.adx)for(const [name,color] of [['adx',C.yellow],['plus',C.green],['minus',C.red]])series[name]=charts.adx.addLineSeries({color,lineWidth:2,priceLineVisible:false});if(charts.ao){series.ao=charts.ao.addHistogramSeries({priceFormat:{type:'price',precision:5,minMove:.00001},priceScaleId:'right'});series.ao.createPriceLine({price:0,color:'#657399',lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:true});}buildExtraIndicators();for(const name of ['rsi','adx','ao'])preparePanelTimeline(name);const speaker=$('rsiSpeak');if(speaker){const voice=document.createElement('span');voice.className='cl-study-voice';speaker.before(voice);voice.append(speaker);}updatePanelVisibility();charts.price.timeScale().subscribeVisibleLogicalRangeChange(syncRanges);charts.price.timeScale().subscribeVisibleLogicalRangeChange(scheduleZoneRangeUpdate);charts.price.timeScale().subscribeVisibleLogicalRangeChange(loadOlderWhenNeeded);$('chart').style.touchAction='pan-y';if($('zonesCanvas'))$('zonesCanvas').style.pointerEvents='none';if(window.ResizeObserver){const observer=new ResizeObserver(scheduleResize);for(const id of ['chart','rsiChart','adxChart','aoChart'])if($(id))observer.observe($(id));}window.addEventListener('resize',scheduleResize);try{window.CryptolexuzFibonacci?.attach?.(charts.price,series.price,{getRows:()=>rows,getSelection:selection});}catch(e){console.warn('Fibonacci:',e);}announceReady();attachProfile();setTimeout(scheduleResize,150);return true;}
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
        if(!filled){
          const impulse=data[i-1];
          const body=Math.max(0,bull?impulse.close-impulse.open:impulse.open-impulse.close);
          const strength=(body+(top-bottom))/((top+bottom)/2);
          result.push({start:i,top,bottom,bull,inverted:false,strength});
        }
        continue;
      }
      const invalidated=data.slice(inversion+1).some(bar=>bull?bar.close>top:bar.close<bottom);
      if(!invalidated){
        const before=data.slice(Math.max(0,inversion-14),inversion);
        const averageRange=before.reduce((sum,bar)=>sum+Math.max(0,bar.high-bar.low),0)/Math.max(1,before.length);
        const direction=!bull, edge=direction?top:bottom;
        const move=data.slice(inversion,inversion+7).reduce((best,bar)=>Math.max(best,direction?bar.close-edge:edge-bar.close),0);
        const strength=averageRange>0?move/averageRange:0;
        result.push({start:inversion,top,bottom,bull:direction,inverted:true,strength});
      }
    }
    return result;
  }
  function sweepExtremesAt(data,i){
    if(i<20||i>=data.length)return null;
    const previous=data.slice(i-20,i),bar=data[i];
    const high=Math.max(...previous.map(c=>c.high)),low=Math.min(...previous.map(c=>c.low));
    if(![high,low,bar.high,bar.low,bar.close].every(Number.isFinite))return null;
    return {high,low,above:bar.high>high,below:bar.low<low};
  }
  function detectSweeps(data){
    const result=[];
    for(let i=20;i<data.length-1;i++){
      const x=sweepExtremesAt(data,i),c=data[i];
      if(!x)continue;
      if(x.above&&c.close<x.high)result.push({time:c.time,position:'aboveBar',color:C.red,shape:'arrowDown',text:'Barrido ↑'});
      if(x.below&&c.close>x.low)result.push({time:c.time,position:'belowBar',color:C.green,shape:'arrowUp',text:'Barrido ↓'});
    }
    return result.slice(-25);
  }
  const sweepPivotSpan=4;
  function importantSweepMarks(data,pivots,next){
    if(next<2*sweepPivotSpan+1)return [];
    const recent=data.slice(Math.max(0,next-15),next),base=recent.at(-1)?.close;
    if(!Number.isFinite(base)||base<=0)return [];
    const typical=atr(recent)??0,minSpacing=Math.max(typical*.3,base*.0001);
    const result=[];
    for(const side of ['high','low']){
      const isHigh=side==='high';
      const candidates=pivots.filter(p=>p.type===side&&p.index>=next-120&&p.index+sweepPivotSpan<next
        &&(isHigh?p.price>base:p.price<base)).map(p=>{
          const left=data.slice(p.index-sweepPivotSpan,p.index),right=data.slice(p.index+1,p.index+sweepPivotSpan+1);
          const prominence=isHigh
            ? Math.min(p.price-Math.min(...left.map(c=>c.low)),p.price-Math.min(...right.map(c=>c.low)))
            : Math.min(Math.max(...left.map(c=>c.high))-p.price,Math.max(...right.map(c=>c.high))-p.price);
          return {side,price:p.price,time:data[p.index].time,prominence};
        }).filter(p=>p.prominence>=typical*.75)
          .sort((a,b)=>b.prominence-a.prominence||b.time-a.time);
      const chosen=[];
      for(const p of candidates){
        if(chosen.every(q=>Math.abs(p.price-q.price)>=minSpacing))chosen.push(p);
        if(chosen.length===2)break;
      }
      result.push(...chosen.sort((a,b)=>isHigh?b.price-a.price:a.price-b.price));
    }
    return result;
  }
  function crossedSweepMarks(refs,bar){
    return {
      up:refs.filter(p=>p.side==='high'&&bar.high>p.price),
      down:refs.filter(p=>p.side==='low'&&bar.low<p.price)
    };
  }
  function findSweepPlan(done,openBar,history=[]){
    const pivots=detectPivots(done,done.length*2);
    let plan=null;
    for(let i=Math.max(20,done.length-60);i<done.length;i++){
      const bar=done[i];
      if(plan?.state==='reference'){
        const hitStop=plan.short?bar.high>=plan.stop:bar.low<=plan.stop;
        const hitTarget=plan.objective!==null&&(plan.short?bar.low<=plan.objective:bar.high>=plan.objective);
        if(hitStop||hitTarget){plan={...plan,state:hitStop&&hitTarget?'both':hitStop?'stopped':'target',exitTime:bar.time};history.push(plan);}
        continue;
      }
      const refs=importantSweepMarks(done,pivots,i);
      if(refs.length!==4)continue;
      const {up,down}=crossedSweepMarks(refs,bar);
      if(Boolean(up.length)===Boolean(down.length))continue;
      const short=up.length>0,crossed=short?up:down;
      const swept=crossed.find(p=>short?bar.close<p.price:bar.close>p.price);
      if(!swept)continue;
      const wick=short?bar.high:bar.low;
      const buffer=Math.max(Math.abs(wick)*.00001,(atr(done.slice(Math.max(0,i-14),i+1))??0)*.05);
      const stop=short?wick+buffer:wick-buffer;
      if(!(stop>0))continue;
      const reward=bar.close+(short?-1:1)*1.5*Math.abs(bar.close-stop);
      const objective=reward>0?reward:null;
      plan={state:'reference',short,level:swept.price,levelTime:swept.time,entry:bar.close,stop,objective,time:bar.time,refs};
    }
    if(plan?.state==='reference')history.push(plan);
    const refs=importantSweepMarks(done,pivots,done.length);
    if(plan?.state!=='reference'&&openBar&&refs.length===4){
      const {up,down}=crossedSweepMarks(refs,openBar);
      if(up.length&&down.length)return {state:'ambiguous',refs};
      if(up.length||down.length){
        const ref=(up.length?up:down)[0];
        return {state:'pending',above:up.length>0,level:ref.price,levelTime:ref.time,refs};
      }
    }
    return plan??{state:'waiting',refs};
  }
  function sweepCandleEnd(open,tf){
    if(tf!=='1M')return open+(SEC[tf]||60);
    const d=new Date(open*1000),year=d.getUTCFullYear(),month=d.getUTCMonth();
    const start=Date.UTC(year,month+1,1,d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())/1000;
    return start;
  }
  function initSweepResults(){
    const host=$('clSweepResultsChart'),symbol=$('clSweepResultsSymbol'),frame=$('clSweepResultsFrame'),refreshButton=$('clSweepResultsRefresh');
    if(!host||!symbol||!frame||!refreshButton||!window.LightweightCharts)return;
    let graph=null,candles=null,priceLines=[],seq=0,initialized=false,demoBars=[],tickerBusyDemo=false,marketSeq=0;
    const timeframes=['5m','15m','30m','1h','4h','1d'];
    const products={'BTC-USDT':'Bitcoin','ETH-USDT':'Ethereum','SOL-USDT':'Solana',...tradFiNames};
    for(const id of ASSETS){
      if(!products[id])products[id]=id;
      if(!Array.from(symbol.options).some(o=>o.value===id))symbol.add(new Option(products[id],id));
    }
    const demoSelection=()=>({symbol:symbol.value,tf:frame.value,exchange:'bingx',market:'perpetual'});
    const emitManual=(details={})=>window.dispatchEvent(new CustomEvent('cryptolexuz:demo-market',{detail:{chart:graph,candle:candles,selection:demoSelection(),rows:demoBars,...details}}));
    async function fetchManualQuote(){
      if(tickerBusyDemo||document.hidden||window.CryptolexuzNavigation?.getScreen()!=='results'||!demoBars.length)return;
      const epoch=marketSeq,sel=demoSelection();tickerBusyDemo=true;
      try{
        const d=await loadTicker(sel);
        if(epoch!==marketSeq||document.hidden||window.CryptolexuzNavigation?.getScreen()!=='results')return;
        const price=Number(d.lastPrice??d.last??d.price??d.close??d.c);
        if(!(price>0))throw Error('Precio demo no disponible');
        emitManual({quote:price,observedAt:Date.now()});
      }catch(_){if(epoch===marketSeq)emitManual({quote:null});}
      finally{tickerBusyDemo=false;}
    }
    const outcomes={reference:'Sin cierre simulado',stopped:'Stop tocado',target:'Objetivo alcanzado',both:'Stop y objetivo en la misma vela; orden indeterminado'};
    const chartTime=(epoch)=>new Intl.DateTimeFormat('es-MX',{timeZone:'America/Tijuana',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(epoch*1000));
    const priceText=(value)=>Number.isFinite(value)?new Intl.NumberFormat('es-MX',{maximumFractionDigits:6}).format(value):'—';
    const style=()=>{const day=document.documentElement.dataset.clAppearance==='light';return {layout:{background:{color:'rgba(0,0,0,0)'},fontSize:10,textColor:day?'#20243a':'#c7cce0'},grid:{vertLines:{color:day?'#e4e7f0':'#1b2031'},horzLines:{color:day?'#e4e7f0':'#1b2031'}}};};
    const demoPriceLine=()=>document.documentElement.dataset.clAppearance==='light'?'#28354a':'#ffffff';
    function makeChart(){
      if(graph)return;
      graph=LightweightCharts.createChart(host,{...style(),width:host.clientWidth,height:host.clientHeight,handleScroll:{vertTouchDrag:false,horzTouchDrag:true},timeScale:{timeVisible:true,secondsVisible:false,minBarSpacing:.5},localization:{locale:'es-MX',timeFormatter:chartTime}});
      candles=graph.addCandlestickSeries({upColor:'#099e74',downColor:'#eb546a',borderVisible:false,wickUpColor:'#099e74',wickDownColor:'#eb546a',priceLineColor:demoPriceLine()});
      new ResizeObserver(()=>{if(host.clientWidth)graph.resize(host.clientWidth,host.clientHeight);}).observe(host);
    }
    function clear(){
      if(candles){for(const line of priceLines)candles.removePriceLine(line);priceLines=[];candles.setMarkers([]);candles.setData([]);}
      $('clSweepResultsHistory').replaceChildren();
    }
    function paint(bars,latest,history){
      candles.setData(bars);
      const markers=[];
      for(const x of history){
        markers.push({time:x.time,position:x.short?'aboveBar':'belowBar',color:x.short?'#ef6778':'#10b981',shape:x.short?'arrowDown':'arrowUp'});
        if(x.exitTime)markers.push({time:x.exitTime,position:(x.state==='target')===x.short?'belowBar':'aboveBar',color:x.state==='target'?'#10b981':x.state==='stopped'?'#ef6778':'#e9ad3c',shape:'circle'});
      }
      candles.setMarkers(markers.sort((a,b)=>a.time-b.time));
      const plan=history.at(-1);
      const waiting=latest.state==='pending'?'Barrido en vela abierta. Falta que cierre.':latest.state==='ambiguous'?'La vela abierta cruzó ambos extremos. Sin entrada nueva.':latest.state==='waiting'?'No hubo una entrada demo confirmada en la ventana revisada.':'';
      if(plan){
        for(const [price,color,lineStyle] of [[plan.entry,plan.short?'#ef6778':'#10b981',0],[plan.stop,'#facc15',2],[plan.objective,'#10b981',1]]){
          if(Number.isFinite(price))priceLines.push(candles.createPriceLine({price,color,title:'',lineStyle,lineWidth:1,axisLabelVisible:true}));
        }
      }
      const refs=latest.refs??[];for(const r of refs){
        if(Number.isFinite(r.price))priceLines.push(candles.createPriceLine({price:r.price,color:'#868fa6',title:'Nivel de barrido',lineStyle:2,lineWidth:1,axisLabelVisible:false}));
      }
      const tbody=$('clSweepResultsHistory');
      for(const x of history.slice().reverse()){
        const tr=document.createElement('tr');
        for(const v of [chartTime(x.time),x.short?'SHORT':'LONG',priceText(x.entry),priceText(x.stop),priceText(x.objective),outcomes[x.state]]){const td=document.createElement('td');td.textContent=v;tr.append(td);}
        tbody.append(tr);
      }
      if(!history.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=6;td.textContent='Sin entradas demo confirmadas.';tr.append(td);tbody.append(tr);}
      put('clSweepResultsStatus',(waiting||'Último plan: '+outcomes[plan?.state]+'.')+' · '+products[symbol.value]+' · '+frame.value);
      graph.timeScale().setVisibleLogicalRange({from:Math.max(0,bars.length-65),to:bars.length+1});
    }
    async function load(){
      const tag=++seq,selected=symbol.value,tf=frame.value;++marketSeq;demoBars=[];emitManual({quote:null,reset:true});
      if(!products[selected]||!timeframes.includes(tf))return;
      makeChart();clear();
      refreshButton.disabled=true;
      put('clSweepResultsStatus','Cargando velas públicas de BingX…');
      try{
        const request={symbol:selected,tf,exchange:'bingx',market:'perpetual'};
        let input;
        try{input=await loadCandles(request,900);}
        catch(error){if(tag!==seq)return;input=await loadCandles(request,300);}
        if(tag!==seq)return;
        const currentTime=now(),duration=SEC[tf],complete=input.filter(c=>sweepCandleEnd(c.time,tf)<=currentTime-2);
        let start=complete.length-1;while(start>0&&complete[start].time-complete[start-1].time===duration)start--;
        const closed=complete.slice(Math.max(0,start));
        if(closed.length<24||currentTime-sweepCandleEnd(closed.at(-1).time,tf)>Math.max(1200,duration*3)){
          put('clSweepResultsStatus','No hay velas recientes suficientes. No se calculó un plan demo.');return;
        }
        const last=input.at(-1);
        const open=last&&last.time===closed.at(-1).time+duration&&last.time<=currentTime&&sweepCandleEnd(last.time,tf)>currentTime?last:null;
        const history=[];const latest=findSweepPlan(closed.slice(open?-299:-300),open,history);
        demoBars=open?[...closed,open]:closed;paint(demoBars,latest,history);emitManual({quote:null});void fetchManualQuote();
      }catch(error){if(tag===seq)put('clSweepResultsStatus','No se pudieron cargar las velas. Vuelve a tocar Actualizar demo.');}
      finally{if(tag===seq)refreshButton.disabled=false;}
    }
    function open(fromChart=false){
      if(!initialized||fromChart){
        const chosen=selection();
        if(products[chosen.symbol])symbol.value=chosen.symbol;
        if(timeframes.includes(chosen.tf))frame.value=chosen.tf;
      }
      initialized=true;
      if(fromChart)window.CryptolexuzNavigation?.activateTab('results','clSweepResults');
      else load();
    }
    window.CryptolexuzSweepResults={open:()=>open(true)};
    window.addEventListener('cryptolexuz:screen-change',e=>{if(e.detail?.screen==='results')open();});
    window.addEventListener('cryptolexuz:appearance',()=>{graph?.applyOptions(style());candles?.applyOptions({priceLineColor:demoPriceLine()});});
    for(const control of [symbol,frame])control.addEventListener('change',load);
    refreshButton.addEventListener('click',load);
    setInterval(fetchManualQuote,12000);
    if(window.CryptolexuzNavigation?.getScreen()==='results')open();
  }
  function deriveKeyLevels(candles,current,enabled){
    if(candles.length<9||!(current>0)||(!enabled.support&&!enabled.resistance))return [];
    const typicalRange=atr(candles)??0;
    const tolerance=Math.max(current*.0005,typicalRange*.25);
    const requiredGap=Math.max(current*.00025,typicalRange*.15);
    const minReaction=Math.max(typicalRange*2,current*.005);
    const swings=detectPivots(candles,candles.length*2).map(s=>({...s,strict:true}));
    const pool=[];
    const rank=(a,b)=>b.touches-a.touches||Number(b.rejection)-Number(a.rejection)||
      Math.abs(a.price-current)-Math.abs(b.price-current);
    for(const [control,type,label,color] of [
      ['support','low','Soporte',C.green],['resistance','high','Resistencia',C.red]
    ]){
      if(!enabled[control])continue;
      const groups=[];
      const local=swings.filter(s=>s.type===type),marked=new Set(local.map(s=>s.index));
      // Equal-wick shelves are allowed, but only become a zone after distinct reactions.
      const cushion=Math.max(typicalRange*.12,current*.00025);
      const move=Math.max(typicalRange*.65,current*.002);
      for(let i=2;i<candles.length-2;i++){
        if(marked.has(i))continue;
        const c=candles[i],side=type==='low'?1:-1;
        const price=c[type],scaled=price*side;
        const neighbors=candles.slice(i-2,i+3);
        const approach=Math.max(...neighbors.slice(0,2).map(b=>b.close*side));
        const away=Math.max(...neighbors.slice(2).map(b=>b.close*side));
        if(neighbors.some(b=>b[type]*side<scaled-cushion)||approach<scaled+move||away<scaled+move)continue;
        local.push({type,price,index:i,strict:false});
      }
      for(const swing of local.sort((a,b)=>a.price-b.price)){
        let group=groups.at(-1);
        if(!group||swing.price-group.low>tolerance){
          group={low:swing.price,high:swing.price,touches:0,total:0,recentReaction:0,points:[]};
          groups.push(group);
        }
        group.high=swing.price;group.points.push(swing);
        if(swing.index>=candles.length-60){
          const closes=candles.slice(swing.index,swing.index+5).map(c=>c.close);
          const reaction=type==='high'?swing.price-Math.min(...closes):Math.max(...closes)-swing.price;
          group.recentReaction=Math.max(group.recentReaction,reaction);
        }
      }
      const candidates=groups.filter(g=>{
        const accepted=[];
        for(const point of g.points.sort((a,b)=>a.index-b.index)){
          const prev=accepted.at(-1),side=type==='low'?1:-1;
          if(prev&&(point.index-prev.index<3||!candles.slice(prev.index+1,point.index)
            .some(b=>b[type]*side>Math.max(g.low*side,g.high*side)+move*.5))){
            if(point.strict&&!prev.strict)accepted[accepted.length-1]=point;
            continue;
          }
          accepted.push(point);
        }
        g.touches=accepted.length;g.total=accepted.reduce((sum,p)=>sum+p.price,0);
        delete g.points;
        return (g.touches>=2||accepted.some(p=>p.strict))&&(type==='low'?g.high<current:g.low>current);
      });
      const strongestRejection=candidates.reduce((max,g)=>Math.max(max,g.recentReaction),0);
      pool.push(...candidates.map(g=>({...g,price:g.total/g.touches,control,label,color,
        rejection:g.recentReaction>=minReaction&&g.recentReaction===strongestRejection})));
    }
    const picked=[];
    // Reserve room for nearby levels, then keep a stronger historical reference.
    const distance=z=>z.control==='support'?current-z.high:z.low-current;
    const add=(zone,limit)=>{
      if(picked.filter(other=>other.control===zone.control).length>=limit)return;
      if(picked.some(other=>Math.max(zone.low,other.low)-Math.min(zone.high,other.high)<requiredGap))return;
      picked.push(zone);
    };
    for(const zone of pool.slice().sort((a,b)=>distance(a)-distance(b)||rank(a,b)))add(zone,2);
    for(const zone of pool.sort(rank))add(zone,3);
    return ['support','resistance'].flatMap(control=>{
      const group=picked.filter(z=>z.control===control);
      const first=group.slice().sort(rank)[0];
      const strongest=first?.touches>=2?first:null;
      return group.sort((a,b)=>Math.abs(a.price-current)-Math.abs(b.price-current)).map((zone,index)=>({
        ...zone,title:zone.label+' '+(index+1),strong:zone===strongest
      }));
    });
  }
  function advanceZoneMemory(record,c){
    const support=record.control==='support',side=support?-1:1;
    const far=support?record.low:record.high,near=support?record.high:record.low;
    const close=c.close*side,reclaimed=close<near*side;
    const extreme=(support?c.low:c.high)*side;
    const touches=c.low<=record.high&&c.high>=record.low;
    if(record.state==='restored'){
      if(close>far*side){record.state='broken';record.extreme=extreme;record.trigger=null;record.breakTime=c.time;record.recovery=0;}
      return record;
    }
    if(reclaimed){
      record.recovery++;
      if(record.recovery>=2)record.state='restored';
      else if(record.state!=='confirmed')record.state='recovering';
      return record;
    }
    if(record.recovery){
      record.recovery=0;
      if(record.state==='recovering'){
        record.state='broken';record.trigger=null;record.extreme=extreme;
        return record;
      }
    }
    if(record.state==='tested'&&close>record.trigger){record.state='confirmed';return record;}
    if(record.state==='broken'){
      if(touches&&close>far*side){record.state='tested';record.trigger=record.extreme;}
      else record.extreme=Math.max(record.extreme,extreme);
    }
    return record;
  }
  function deriveZoneMemory(bars,pick){
    const eligible=[];
    for(let i=Math.max(10,bars.length-72);i<bars.length;i++){
      const candle=bars[i],last=bars[i-1];
      for(const record of eligible)advanceZoneMemory(record,candle);
      if(candle.close===last.close)continue;
      const control=candle.close<last.close?'support':'resistance';
      const pre=bars.slice(Math.max(0,i-300),i);
      for(const zone of pick(pre,last.close,{support:control==='support',resistance:control==='resistance'})){
        if(control==='support'?candle.close>=zone.low:candle.close<=zone.high)continue;
        const overlaps=eligible.some(z=>z.control===control&&Math.max(z.low,zone.low)<=Math.min(z.high,zone.high));
        if(overlaps)continue;
        eligible.push({...zone,state:'broken',breakTime:candle.time,recovery:0,trigger:null,
          extreme:control==='support'?-candle.low:candle.high});
      }
    }
    return eligible;
  }
  function zoneMemoryFor(bars,current,s){
    const data=bars.slice(-372);
    if(zoneMemoryMarket!==key(s)||!zoneMemoryInput||zoneMemoryInput.length!==data.length||
      !data.every((bar,i)=>sameCandle(bar,zoneMemoryInput[i]))){
      zoneMemoryMarket=key(s);zoneMemoryInput=data;
      zoneMemoryResult=deriveZoneMemory(data,deriveKeyLevels);
    }
    return ['support','resistance'].flatMap(control=>{
      if(!prefs.indicators[control])return [];
      return zoneMemoryResult.filter(z=>z.control===control)
        .sort((a,b)=>Math.abs(a.price-current)-Math.abs(b.price-current)||b.breakTime-a.breakTime).slice(0,2)
        .map(z=>{
          const previous=control==='support'?'Soporte':'Resistencia',next=control==='support'?'Resistencia':'Soporte';
          const title={broken:previous+' roto: posible '+next.toLowerCase(),tested:next+' en prueba',
            recovering:'Recuperando zona',confirmed:next+' confirmada',restored:previous+' recuperado'}[z.state]
            .replace('Resistencia roto','Resistencia rota').replace('Soporte confirmada','Soporte confirmado')
            .replace('Resistencia recuperado','Resistencia recuperada');
          const color=z.state==='confirmed'?(control==='support'?C.red:C.green):z.state==='restored'?z.color:'#94a3b8';
          return {...z,title,color,strong:false,memory:true};
        });
    });
  }
  function scheduleZoneRangeUpdate(){
    if(!prefs.indicators.support&&!prefs.indicators.resistance)return;
    clearTimeout(zoneRangeTimer);zoneRangeTimer=setTimeout(updateLevels,180);
  }
  function zoneVisibleCut(data,view){
    if(!data.length||!view||!Number.isFinite(view.to)||view.to>=data.length-1)return null;
    return Math.max(0,Math.floor(view.to));
  }
  function updateLevels(){
    if(!series.price)return;
    const s=selection(),active=prefs.indicators.support||prefs.indicators.resistance,at=now()-2;
    const cut=zoneVisibleCut(rows,range());
    const available=cut===null?rows:rows.slice(0,cut+1);
    const bars=active&&currentKey===key(s)?available.filter(c=>sweepCandleEnd(c.time,s.tf)<=at):[];
    const current=(cut===null?rows:bars).at(-1)?.close;
    const memory=bars.length?zoneMemoryFor(bars,current,s):[];
    const ordinary=bars.length?deriveKeyLevels(bars,current,prefs.indicators):[];
    const levels=[...memory,...ordinary.filter(z=>!memory.some(m=>Math.max(m.low,z.low)<=Math.min(m.high,z.high)))];
    const visualLevels=[...memory,...ordinary];
    const signature=JSON.stringify(visualLevels);
    if(signature!==levelSignature){
      levelSignature=signature;
      keyLevels=visualLevels;
      for(const line of levelLines)try{series.price.removePriceLine(line);}catch{}
      levelLines.length=0;
      for(const level of visualLevels)levelLines.push(series.price.createPriceLine({
        price:level.price,color:level.color,
        lineVisible:false,lineWidth:1,lineStyle:LightweightCharts.LineStyle.Dashed,axisLabelVisible:false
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
      const group=levels.filter(level=>!level.memory&&level.control===control);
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
    for(const z of memory){
      const range=z.low===z.high?priceText(z.low):priceText(z.low)+'–'+priceText(z.high);
      const waiting=z.state==='broken'?' · Esperando regreso':'';
      lines.push(z.title+': '+range+waiting);
    }
    const stamp=cut!==null&&bars.length?' · Histórico hasta '+new Date(bars.at(-1).time*1000).toISOString().slice(0,16).replace('T',' ')+' UTC':'';
    const message=summary.hidden?'':['Soportes y resistencias · '+s.tf+stamp,...lines].join('\n');
    const reading=$('clKeyLevelReading');
    const explanation=message?message+'\nLa zona más fuerte reúne más giros confirmados. La distancia se mide hasta el borde más cercano.':'';
    if(reading&&reading.textContent!==explanation)reading.textContent=explanation;
    summary.style.whiteSpace='pre-line';
  }
  function previousClosedCandle(data,tf,asOf){
    return data.filter(c=>[c.time,c.high,c.low,c.open,c.close].every(Number.isFinite)
      && sweepCandleEnd(c.time,tf)<=asOf-2 && c.low>0
      && c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close))
      .reduce((last,c)=>!last||c.time>last.time?c:last,null);
  }
  function previousDayLevels(day){
    const upper=Math.max(day.open,day.close),lower=Math.min(day.open,day.close);
    const ordered=[
      {value:day.high,label:'Máx. anterior',color:'#aac7f7'},
      {value:upper,label:'Cuerpo sup.',color:'#aeb8cd'},
      {value:(day.high+day.low)/2,label:'Centro 50%',color:'#f5ce74',dotted:true},
      {value:lower,label:'Cuerpo inf.',color:'#aeb8cd'},
      {value:day.low,label:'Mín. anterior',color:'#aac7f7'}
    ];
    const grouped=new Map();
    for(const level of ordered){
      const prev=grouped.get(level.value);
      grouped.set(level.value,prev?{...prev,label:prev.label+' / '+level.label,dotted:prev.dotted||level.dotted}:level);
    }
    return [...grouped.values()].sort((a,b)=>b.value-a.value);
  }
  function seedReference(s,tf,data,at){
    const k=referenceKey(s,tf),slot=dailyReferenceCache.get(k)??{checked:0,busy:false,day:null};
    const day=previousClosedCandle(data,tf,at);
    if(day&&(!slot.day||day.time>=slot.day.time))slot.day=day;
    dailyReferenceCache.set(k,slot);return slot;
  }
  const usesAnchoredReference=()=>document.getElementById("clPreviousDay")?.dataset.referenceRenderer==="anchored";
  function refreshPreviousDay(){
    if(usesAnchoredReference())return;
    const button=$('clPreviousDay'),s=selection(),tf=referenceTf();
    if(button){
      button.setAttribute('aria-pressed',String(Boolean(prefs.indicators.prevDay)));
      button.title=prefs.indicators.prevDay?'Vela anterior · '+referenceLabels[tf]:'Elegir la temporalidad de la vela anterior';
      put('clPreviousDay',prefs.indicators.prevDay?'Vela anterior · '+referenceLabels[tf]:'Vela anterior');
    }
    if(!prefs.indicators.prevDay)return;
    const id=referenceKey(s,tf),at=now();
    const slot=seedReference(s,tf,currentKey===key(s)&&s.tf===tf?rows:[],at);
    if(dailyReferenceCache.size>36){
      for(const [k,v] of dailyReferenceCache)if(k!==id&&!v.busy){dailyReferenceCache.delete(k);break;}
    }
    if(slot.day&&button)button.title+=' · '+new Date(slot.day.time*1000).toISOString().slice(0,16).replace('T',' ')+' UTC';
    if(slot.busy||at-slot.checked<60)return;
    slot.busy=true;slot.checked=at;
    loadCandles({...s,tf},6).then(data=>{
      seedReference(s,tf,data,now());
      if(id===referenceKey(selection(),referenceTf())&&prefs.indicators.prevDay){
        if(button&&slot.day)button.title='Vela anterior · '+referenceLabels[tf]+' · '+new Date(slot.day.time*1000).toISOString().slice(0,16).replace('T',' ')+' UTC';
        scheduleOverlay();
      }
    }).catch(()=>{}).finally(()=>{slot.busy=false;});
  }
  function initPreviousCandleMenu(){
    if(usesAnchoredReference())return;
    const button=$('clPreviousDay'),menu=$('clPreviousCandleMenu');
    if(!button||!menu)return;
    const modes=[...menu.querySelectorAll('[data-reference-candle]')];
    const close=(focus=false)=>{
      if(menu.hidden)return;
      menu.hidden=true;button.setAttribute('aria-expanded','false');
      if(focus)button.focus({preventScroll:true});
    };
    const place=()=>{
      if(menu.hidden)return;
      const anchor=button.getBoundingClientRect(),pad=8,gap=5;
      const below=innerHeight-anchor.bottom-gap-pad,above=anchor.top-gap-pad;
      if(!anchor.width||anchor.bottom<pad||anchor.top>innerHeight-pad){close();return;}
      const opensAbove=below<175&&above>below,maxHeight=Math.max(70,opensAbove?above:below);
      menu.style.maxHeight=Math.floor(maxHeight)+'px';
      const left=Math.max(pad,Math.min(anchor.right-menu.offsetWidth,innerWidth-menu.offsetWidth-pad));
      const top=opensAbove?Math.max(pad,anchor.top-gap-menu.offsetHeight):anchor.bottom+gap;
      Object.assign(menu.style,{left:Math.floor(left)+'px',top:Math.floor(top)+'px'});
    };
    button.addEventListener('click',event=>{
      if(!menu.hidden){close(true);return;}
      for(const item of modes)item.setAttribute('aria-pressed',String(item.dataset.referenceCandle===(prefs.indicators.prevDay?referenceTf():'off')));
      menu.hidden=false;button.setAttribute('aria-expanded','true');place();
      if(event.detail===0&&!menu.hidden)(modes.find(item=>item.getAttribute('aria-pressed')==='true')||modes[0])?.focus({preventScroll:true});
    });
    for(const item of modes)item.addEventListener('click',()=>{
      const tf=item.dataset.referenceCandle;
      close(true);
      if(Object.hasOwn(referenceLabels,tf))prefs.options.previousCandleTf=tf;
      setIndicator('prevday',tf!=='off');refreshPreviousDay();scheduleOverlay();
    });
    menu.querySelector('[data-close-reference]')?.addEventListener('click',()=>close(true));
    document.addEventListener('click',event=>{
      if(!menu.hidden&&!menu.contains(event.target)&&!button.contains(event.target))close();
    },true);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!menu.hidden){event.preventDefault();close(true);}
    },true);
    window.addEventListener('resize',place,{passive:true});
    window.addEventListener('scroll',place,{passive:true});
    window.addEventListener('cryptolexuz:screen-change',()=>close());
    document.addEventListener('fullscreenchange',()=>close());
    refreshPreviousDay();
  }
  function previousLinePixels(pane,visible,referenceSeconds,chartSeconds){
    const count=Number.isFinite(visible)?visible:55;
    const zoom=Math.min(1,Math.max(0,(count-20)/100));
    const ratio=referenceSeconds>0&&chartSeconds>0?Math.max(1,referenceSeconds/chartSeconds):1;
    const crossFrame=Math.min(.10,Math.log2(ratio)*.02);
    return Math.min(260,Math.max(0,pane)*(.13+zoom*.15+crossFrame));
  }
  function arrangePreviousPriceLabels(levels,height){
    const margin=6,gap=Math.min(11,Math.max(0,(height-2*margin)/Math.max(1,levels.length-1)));
    const placed=levels.map((level,i)=>Math.max(margin,Math.min(height-margin,level.y),margin+i*gap));
    for(let i=1;i<placed.length;i++)placed[i]=Math.max(placed[i],placed[i-1]+gap);
    for(let i=placed.length-1;i>=0;i--)placed[i]=Math.min(placed[i],i+1<placed.length?placed[i+1]-gap:height-margin);
    return placed;
  }
  function drawPreviousDay(ctx,width,height){
    if(usesAnchoredReference())return;
    if(!prefs.indicators.prevDay||!rows.length||!charts.price||!series.price)return;
    const tf=referenceTf(),day=dailyReferenceCache.get(referenceKey(selection(),tf))?.day;
    if(!day)return;
    const chart=charts.price,price=series.price,pane=width-(chart.priceScale('right').width?.()||65);
    const end=sweepCandleEnd(day.time,tf);
    const firstIndex=rows.findIndex((b,i)=>b.time>=day.time||(i+1<rows.length&&rows[i+1].time>day.time));
    const initial=firstIndex<0?rows.length-1:firstIndex;
    const scale=chart.timeScale();
    if(!Number.isFinite(pane)||pane<=0)return;
    const visible=scale.getVisibleLogicalRange?.();
    const chartSeconds=sweepCandleEnd(day.time,selection().tf)-day.time;
    const maxLength=previousLinePixels(pane,visible?visible.to-visible.from:NaN,end-day.time,chartSeconds);
    const levels=previousDayLevels(day).map(level=>({...level,y:price.priceToCoordinate(level.value)}))
      .filter(level=>Number.isFinite(level.y)&&level.y>=0&&level.y<=height)
      .sort((a,b)=>a.y-b.y);
    if(!levels.length||height<12)return;
    const priceOnly=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:8});
    levels.forEach(level=>{level.text=priceOnly.format(level.value);});
    const labelY=arrangePreviousPriceLabels(levels,height);
    ctx.save();ctx.beginPath();ctx.rect(0,0,pane,height);ctx.clip();
    ctx.font='600 9px system-ui';
    const labelWidth=Math.max(...levels.map(level=>ctx.measureText(level.text).width));
    const lineEnd=Math.max(0,pane-labelWidth-14);
    for(const [i,level] of levels.entries()){
      let anchor=initial;
      if(rows[0].time<end&&(level.value===day.high||level.value===day.low)){
        const within=rows.findIndex(r=>r.time>=day.time&&r.time<end&&(level.value===day.high?r.high:r.low)===level.value);
        if(within>=0)anchor=within;
      }
      const xx=scale.logicalToCoordinate(anchor);
      const from=Math.max(0,xx,lineEnd-maxLength);
      if(!Number.isFinite(xx)||xx>=pane)continue;
      ctx.globalAlpha=.78;ctx.strokeStyle=level.color;ctx.lineWidth=level.dotted?1.2:.85;
      ctx.setLineDash(level.dotted?[2,4]:[]);ctx.beginPath();
      ctx.moveTo(Math.min(from,Math.max(0,lineEnd-9)),level.y);ctx.lineTo(lineEnd,level.y);ctx.stroke();
      if(Math.abs(labelY[i]-level.y)>1){
        ctx.setLineDash([]);ctx.globalAlpha=.45;ctx.beginPath();ctx.moveTo(lineEnd,level.y);ctx.lineTo(lineEnd+5,labelY[i]);ctx.stroke();
      }
      ctx.globalAlpha=.96;ctx.fillStyle=document.documentElement.dataset.clAppearance==='light'?'#164fbb':'#73adff';
      ctx.textAlign='left';ctx.textBaseline='middle';
      ctx.shadowColor='rgba(0,0,0,.9)';ctx.shadowBlur=2;
      ctx.fillText(level.text,lineEnd+7,labelY[i]);ctx.shadowBlur=0;
    }
    ctx.restore();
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
    
    drawPreviousDay(ctx,width,height);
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
    const weight=Number(prefs.options.bandWidth)||1;
    const visible=keyLevels.map((level,index)=>{
      const top=series.price.priceToCoordinate(level.high), bottom=series.price.priceToCoordinate(level.low);
      const average=series.price.priceToCoordinate(level.price);
      if(![top,bottom,average].every(Number.isFinite))return null;
      const thickness=Math.max(6,Math.abs(bottom-top)*weight), y=(top+bottom-thickness)/2;
      return {level,index,average,thickness,y};
    }).filter(box=>box&&box.y<height&&box.y+box.thickness>0);
    const pending=level=>Boolean(level.memory&&level.state!=='confirmed'&&level.state!=='restored');
    const role=level=>level.memory&&['broken','tested','confirmed'].includes(level.state)
      ?(level.control==='support'?'resistance':'support'):level.control;
    visible.sort((a,b)=>Number(pending(a.level))-Number(pending(b.level))||
      Number(b.level.strong)-Number(a.level.strong)||b.level.touches-a.level.touches||
      Number(b.level.rejection)-Number(a.level.rejection)||a.index-b.index);
    const drawn=[], labels=[];
    const labelGap=priceLabelSize()+7;
    for(const box of visible){
      const lo=Math.max(0,box.y),hi=Math.min(height,box.y+box.thickness);
      const nearSameRole=drawn.some(other=>role(other.level)===role(box.level)&&
        (Math.abs(other.average-box.average)<labelGap||(lo<other.hi+2&&hi>other.lo-2)));
      if(nearSameRole)continue;
      drawn.push({...box,lo,hi});
      if(box.average>=0&&box.average<height&&labels.every(other=>Math.abs(other.average-box.average)>=labelGap))labels.push(box);
    }
    const showing=new Set(labels.map(box=>box.index));
    for(const [index,line] of levelLines.entries()){
      const show=showing.has(index);
      if(line.options().axisLabelVisible!==show)line.applyOptions({axisLabelVisible:show});
    }
    for(const {level,average,thickness,y} of drawn){
      const contrast=prefs.options.bandPalette==='contrast';
      ctx.fillStyle=contrast&&level.color!== '#94a3b8'?(level.color===C.green?C.blue:C.orange):level.color;
      ctx.globalAlpha=(level.strong?.62:.43)*Math.max(.15,Math.min(1,Number(prefs.options.bandOpacity)/100||.65))*(window.CLComparisonPanel?1:.82);
      ctx.fillRect(0,y,paneWidth,thickness);
      if(prefs.options.bandAverage!==false){
        ctx.globalAlpha=level.strong?.70:.45;
        ctx.fillRect(0,average,paneWidth,1);
      }
    }
    ctx.restore();
  }
  function selectFocusedFvg(visible,price,minWidth){
    if(!Number.isFinite(price)||price<=0)return [];
    const buckets=[[],[],[],[]];
    for(const item of visible){
      const {zone}=item, size=zone.top-zone.bottom;
      if(!Number.isFinite(size)||size<minWidth)continue;
      const midpoint=(zone.top+zone.bottom)/2;
      // Keep a zone under test visible. Count it on its midpoint's side.
      const above=midpoint===price?!zone.bull:midpoint>price;
      const distance=Math.max(zone.bottom-price,price-zone.top,0);
      const bucket=(zone.inverted?2:0)+(above?0:1);
      buckets[bucket].push({item,distance,size});
    }
    const normalRanked=buckets.slice(0,2).flatMap((bucket,side)=>bucket.map(entry=>({...entry,side})))
      .sort((a,b)=>(b.item.zone.strength||0)-(a.item.zone.strength||0)
        || a.distance-b.distance || b.size-a.size || b.item.zone.start-a.item.zone.start);
    const normal=[],normalCounts=[0,0];
    for(const entry of normalRanked){
      if(normalCounts[entry.side]>=5)continue;
      const {top,bottom}=entry.item.zone;
      if(normal.some(({zone})=>top>=zone.bottom&&zone.top>=bottom))continue;
      normal.push(entry.item);normalCounts[entry.side]++;
    }
    const ranked=buckets.slice(2).flatMap((bucket,side)=>bucket.map(entry=>({...entry,side})))
      .sort((a,b)=>(b.item.zone.strength||0)-(a.item.zone.strength||0)
        || a.distance-b.distance || b.size-a.size || b.item.zone.start-a.item.zone.start);
    const kept=[], counts=[0,0], separation=Math.max(0,minWidth*.5);
    for(const entry of ranked){
      if(counts[entry.side]>=5)continue;
      const {top,bottom}=entry.item.zone;
      if(kept.some(({zone})=>top+separation>=zone.bottom&&zone.top+separation>=bottom))continue;
      kept.push(entry.item);counts[entry.side]++;
    }
    return [...normal,...kept].sort((a,b)=>a.zone.start-b.zone.start);
  }
  function fillFvgHalves(ctx,left,right,y1,y2,height,color,bull){
    const top=Math.min(y1,y2),bottom=Math.max(y1,y2),middle=(top+bottom)/2;
    const paint=(a,b,alpha)=>{
      const start=Math.max(0,a),end=Math.min(height,b);
      if(end>start&&right>left){ctx.fillStyle=color;ctx.globalAlpha=alpha;ctx.fillRect(left,start,right-left,end-start);}
    };
    paint(top,middle,bull?.12:.26);
    paint(middle,bottom,bull?.26:.12);
  }
  function ifvgLabelSpot(left,right,top,bottom,textWidth,candles){
    const half=textWidth/2+3, min=left+half, max=right-half;
    if(bottom-top<14||max<min)return null;
    const mid=(top+bottom)/2, yOptions=[mid];
    if(bottom-top>=28)yOptions.push(top+8,bottom-8);
    for(const y of yOptions){
      const free=[];
      let cursor=min;
      for(const c of candles){
        if(c.bottom<y-7||c.top>y+7)continue;
        const a=c.left-half,b=c.right+half;
        if(b<cursor||a>max)continue;
        if(a>cursor)free.push([cursor,a-.1]);
        cursor=Math.max(cursor,b+.1);
        if(cursor>max)break;
      }
      if(cursor<=max)free.push([cursor,max]);
      let x=null, distance=Infinity;
      for(const [a,b] of free){
        if(a>b)continue;
        const candidate=Math.max(a,Math.min(b,(left+right)/2));
        const d=Math.abs(candidate-(left+right)/2);
        if(d<distance){distance=d;x=candidate;}
      }
      if(x!==null)return {x,y};
    }
    return null;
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
    const selected=prefs.options.fvgDisplay==='recent'
      ? visible.slice(-25) : selectFocusedFvg(visible,rows.at(-1)?.close,fvgMinWidth);
    const occupied=[];
    if(selected.some(({zone})=>zone.inverted)){
      const range=scale.getVisibleLogicalRange?.();
      if(range){
        const pad=Math.max(2,(scale.options().barSpacing||6)/2)+2;
        const from=Math.max(0,Math.floor(range.from)-1),to=Math.min(rows.length-1,Math.ceil(range.to)+1);
        for(let i=from;i<=to;i++){
          const x=scale.logicalToCoordinate(i),c=rows[i];
          const y1=series.price.priceToCoordinate(c.high),y2=series.price.priceToCoordinate(c.low);
          if([x,y1,y2].every(Number.isFinite))
            occupied.push({left:x-pad,right:x+pad,top:Math.min(y1,y2),bottom:Math.max(y1,y2)});
        }
      }
    }
    for(const {zone,x,y1,y2} of selected){
      const left=Math.max(0,x),top=Math.max(0,Math.min(y1,y2));
      const bottom=Math.min(height,Math.max(y1,y2));
      const color=zone.inverted?(zone.bull?'#b5ff38':'#ff9838'):zone.bull?'#33dca6':'#ff628e';
      fillFvgHalves(ctx,left,paneWidth,y1,y2,height,color,zone.bull);
      const outline=Number(prefs.options[zone.inverted?'ifvgOutlineWidth':'fvgOutlineWidth']);
      const lineWidth=Number.isFinite(outline)&&outline>=0&&outline<=4?outline:1;
      if(lineWidth>0){
        ctx.strokeStyle=color;ctx.globalAlpha=.62;ctx.lineWidth=lineWidth;
        ctx.strokeRect(left,top,paneWidth-left,Math.max(2,bottom-top));
      }
      const middle=(y1+y2)/2;
      if(prefs.options[zone.inverted?'ifvgCenterLine':'fvgCenterLine']===true&&middle>=0&&middle<=height){
        ctx.save();
        const centerWidth=Number(prefs.options[zone.inverted?'ifvgCenterWidth':'fvgCenterWidth']);
        ctx.strokeStyle=color;ctx.globalAlpha=.75;
        ctx.lineWidth=Number.isFinite(centerWidth)&&centerWidth>=.25&&centerWidth<=4?centerWidth:1;
        ctx.setLineDash([4,3]);
        ctx.beginPath();ctx.moveTo(left,middle);ctx.lineTo(paneWidth,middle);ctx.stroke();
        ctx.restore();
      }
      if(bottom-top>=14&&paneWidth-left>=35){
        ctx.font='bold 9px system-ui';ctx.globalAlpha=.94;
        ctx.textAlign='center';ctx.textBaseline='middle';
        if(zone.inverted){
          const label='IFVG';
          const spot=ifvgLabelSpot(left,paneWidth,top,bottom,ctx.measureText(label).width,occupied);
          if(spot)ctx.fillText(label,spot.x,spot.y);
        }else ctx.fillText('FVG',(left+paneWidth)/2,(top+bottom)/2);
      }
    }
    ctx.restore();
  }
  function updateRsiDivergence(){
    const line=series.rsiDivergence,finding=displayedRsiDivergence;
    if(!line)return;
    const points=prefs.indicators.RSI&&finding?.points?.length===2
      ? finding.points.map(({time})=>({time,value:rsiValues[rows.findIndex(row=>row.time===time)]}))
      : [];
    const data=points.length===2&&points[0].time<points[1].time&&points.every(p=>Number.isFinite(p.value))
      ? points : [];
    const color=finding?.direction==='bull'?C.green:C.red;
    const signature=data.length?JSON.stringify([color,data]):'';
    if(signature===rsiDivergenceSignature)return;
    rsiDivergenceSignature=signature;
    if(data.length)line.applyOptions({color});
    line.setData(data);
  }
  function updateIndicators(force=false){if(!rows.length||!series.price)return;updateExtraIndicators(rows,force);void updateLongShort();const closes=rows.map(c=>c.close),e=ema(closes,21),m=sma(closes,55),rv=rsi(closes),av=adx(rows),ao=awesomeOscillator(rows);updateMoving(closes,force);setSeries(series.rsi,prefs.indicators.RSI?lineData(rows,rv):[],force);rsiValues=rv;updateRsiDivergence();for(const [name,values] of [['adx',av.adx],['plus',av.plus],['minus',av.minus]])setSeries(series[name],prefs.indicators.ADX?lineData(rows,values):[],force);setSeries(series.ao,prefs.indicators.AO?aoBars(rows,ao):[],force);const tf=selection().tf,valid=closed(rows,tf);refreshPreviousDay();const last=valid.at(-1),index=last?rows.findIndex(c=>c.time===last.time):-1;if(index>=0){for(const [id,value,digits] of [['ema21Value',e[index],2],['ma55Value',m[index],2],['rsiValue',rv[index],1],['adxValue',av.adx[index],1],['rsiChartValue',rv[index],1],['adxChartValue',av.adx[index],1],['aoValue',ao[index],5]])put(id,fmt(value,digits));const r=rv[index];lastRSI=!Number.isFinite(r)?'RSI no disponible.':r<30?'RSI en sobreventa; rebote no confirmado.':r>70?'RSI en sobrecompra; caída no confirmada.':r>=50?'RSI con predominio comprador.':'RSI con predominio vendedor.';put('rsiInterpretation',lastRSI);const strength=av.adx[index];put('adxInterpretation',Number.isFinite(strength)?'ADX '+fmt(strength,1)+(strength>=25?'. Tendencia con fuerza.':'. Tendencia débil.'):'ADX no disponible.');const a=ao[index],p=ao[index-1];put('aoInterpretation',!Number.isFinite(a)?'AO sin historial suficiente.':p<=0&&a>0?'AO: cruce alcista de cero.':p>=0&&a<0?'AO: cruce bajista de cero.':a>0&&a>p?'AO positivo y aumentando.':a>0?'AO positivo, perdiendo impulso.':a<p?'AO negativo y descendiendo.':'AO negativo, recuperando impulso.');const trend=Number.isFinite(e[index])&&Number.isFinite(m[index])?(closes[index]>e[index]&&e[index]>m[index]?'Sesgo alcista':closes[index]<e[index]&&e[index]<m[index]?'Sesgo bajista':'Mercado mixto'):'Historial insuficiente';put('indicatorReadout',trend+'. '+lastRSI);}const previous=valid.slice(-21,-1);if(last&&previous.length===20){const avg=previous.reduce((s,c)=>s+c.volume,0)/20;put('volumeInterpretation',avg?'Volumen de última vela cerrada: '+fmt(last.volume/avg,2)+' veces el promedio.':'Volumen insuficiente.');}pivots=detectPivots(rows);zones=detectFVG(valid);fvgMinWidth=(atr(valid.slice(-15))??0)*.25;const markers=prefs.indicators.sweeps?detectSweeps(rows):[],signature=JSON.stringify(markers);if(markerSignature!==signature){series.price.setMarkers(markers);markerSignature=signature;}updateLevels();scheduleOverlay();}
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
  function applyCandles(data,s){const changed=currentKey!==key(s),type=changed?'rebuild':classifyChange(rows,data);if(type==='none'){put('status','Velas actualizadas');refreshPreviousDay();updateLevels();if(prefs.emaLines.some(line=>line.enabled&&line.calcTf))updateMoving(rows.map(c=>c.close));return;}const previous=changed?null:range();if(changed)olderExhausted=false;rows=data;currentKey=key(s);const last=data.at(-1);if(type==='last'||type==='append'){series.price.update(last);series.volume?.update(volumeBar(last));}else{series.price.setData(rows);const vols=rows.map(volumeBar);series.volume?.setData(vols);if(series.volume)seriesCache.delete(series.volume);}const force=type==='rebuild'||changed;updateIndicators(force);updateModules(force);if(changed)resetView();else if(force&&previous)restore(previous);put('chartTitle',assetLabel(s.symbol)+' · '+s.tf);put('volumeLabel',assetLabel(s.symbol).split(/[-/]/)[0]);scheduleOverlay();}
  async function loadOlderWhenNeeded(){
    const visible=range(),s=selection();
    const generation=chartRequest;
    if(!visible||visible.from>18||olderOwner?.generation===generation||olderExhausted||!rows.length||currentKey!==key(s))return;
    const requestKey=key(s),oldest=rows[0].time,owner={generation};
    olderOwner=owner;
    const valid=()=>generation===chartRequest&&requestKey===key(selection())&&requestKey===currentKey;
    try{
      const older=await loadCandles(s,300,oldest-1);
      if(!valid())return;
      const prefix=older.filter(candle=>candle.time<oldest);
      if(!prefix.length){olderExhausted=true;put('status','No hay más velas anteriores disponibles para este activo y exchange.');return;}
      const prior=range()||visible,shift=prefix.length;
      rows=[...prefix,...rows];
      series.price.setData(rows);const vols=rows.map(volumeBar);series.volume?.setData(vols);
      if(series.volume)seriesCache.delete(series.volume);
      updateIndicators(true);updateModules(true);
      restore({from:prior.from+shift,to:prior.to+shift});
      put('status','Historial ampliado · '+rows.length.toLocaleString('es-MX')+' velas cargadas');
      scheduleOverlay();
    }catch(error){
      if(!valid())return;
      console.warn('Historial anterior:',error.message);
      put('status','No se pudieron cargar más velas: '+error.message);
    }finally{if(olderOwner===owner)olderOwner=null;}
  }
  async function refresh(){if(!series.price)return;if(chartBusy){chartAgain=true;return;}chartBusy=true;const id=chartRequest,s=selection();try{put('status','Cargando '+assetLabel(s.symbol)+' · '+s.tf);let data;if(s.exchange==='bingx'&&currentKey!==key(s)){try{data=await loadCandles(s,700);}catch(error){if(id!==chartRequest||key(s)!==key(selection()))return;data=await loadCandles(s);}}else data=await loadCandles(s);if(id!==chartRequest||key(s)!==key(selection()))return;if(!data.length)throw Error('Sin velas válidas: revisar formato del proxy');if(currentKey===key(s)&&rows.length>data.length){const latestTime=data[0]?.time;data=[...rows.filter(candle=>candle.time<latestTime),...data];}applyCandles(data,s);put('status','Velas actualizadas · '+rows.length.toLocaleString('es-MX')+' velas cargadas');if(s.exchange==='combined'){
      const recent=data.at(-1), missing=combinedExchanges.filter(exchange=>!recent.sources.includes(exchange));
      put('chartTitle',assetLabel(s.symbol)+' · '+s.tf+' · Combinado');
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
  function connect(){if(window.CLComparisonPanel)return;disconnect();if(selection().exchange==='binance'){connection('BINANCE · consultando precio');return;}if(selection().exchange==='combined'){connection('Combinado · esperando velas');return;}const token=socketToken,s=selection(),protocol=location.protocol==='https:'?'wss:':'ws:',url=protocol+'//'+location.host+'/ws?exchange='+encodeURIComponent(s.exchange)+'&market='+encodeURIComponent(s.market)+'&symbol='+encodeURIComponent(s.symbol);connection(s.exchange.toUpperCase()+' · conectando');try{socket=new WebSocket(url);}catch{scheduleReconnect(token);return;}socket.onopen=()=>{if(token===socketToken)connection('Esperando precios');};socket.onmessage=event=>{if(token!==socketToken)return;let data;try{data=JSON.parse(event.data);}catch{return;}if(data.type!=='price'||data.symbol!==s.symbol||data.market!==s.market||data.exchange!==s.exchange)return;const price=Number(data.price);if(!Number.isFinite(price)||price<=0)return;put('price',fmt(price));put('updated',new Date().toLocaleTimeString('es-MX'));lastWS=Date.now();applyLivePrice(price,s);connection(s.exchange.toUpperCase()+' · en vivo',C.green);};socket.onerror=()=>{if(token===socketToken)connection('Conexión interrumpida',C.red);};socket.onclose=()=>{if(token===socketToken){socket=null;scheduleReconnect(token);}};}
  function scheduleReconnect(token){clearTimeout(reconnectTimer);reconnectTimer=setTimeout(()=>{if(token===socketToken&&!document.hidden)connect();},4000);}
  function metric(data,tf){const candles=closed(data,tf);if(candles.length<60)return null;const closes=candles.map(c=>c.close),last=candles.at(-1),e=ema(closes,21).at(-1),m=sma(closes,55).at(-1),rv=rsi(closes).at(-1),ad=adx(candles),strength=ad.adx.at(-1),plus=ad.plus.at(-1),minus=ad.minus.at(-1),ao=awesomeOscillator(candles),aoNow=ao.at(-1),aoPrevious=ao.at(-2);if(![e,m,rv,strength,plus,minus].every(Number.isFinite))return null;let bull=0,bear=0;if(last.close>e)bull++;if(last.close<e)bear++;if(e>m)bull++;if(e<m)bear++;if(rv>=55)bull++;if(rv<=45)bear++;if(plus>minus)bull++;if(minus>plus)bear++;const previous=candles.slice(-7,-1),average=candles.slice(-21,-1).reduce((s,c)=>s+c.volume,0)/20;return {bull,bear,adx:strength,plus,minus,rsi:rv,ao:aoNow,aoPrevious,aoBull:Number.isFinite(aoNow)&&Number.isFinite(aoPrevious)&&aoNow>0&&aoNow>aoPrevious,aoBear:Number.isFinite(aoNow)&&Number.isFinite(aoPrevious)&&aoNow<0&&aoNow<aoPrevious,volRatio:average?last.volume/average:0,close:last.close,closedTime:last.time,atr:atr(candles),breakHigh:last.close>Math.max(...previous.map(c=>c.high)),breakLow:last.close<Math.min(...previous.map(c=>c.low))};}
  function analyze(data,tf){const m=metric(data,tf);if(!m)return {state:'SIN DATOS',direction:'neutral',detail:'Historial insuficiente.',metrics:'—',price:null};const bullish=m.bull>=3&&m.bull>m.bear,bearish=m.bear>=3&&m.bear>m.bull,opportunity=m.bull===4&&m.adx>=25&&m.rsi<70?'Posible LONG':m.bear===4&&m.adx>=25&&m.rsi>30?'Posible SHORT':'Sin entrada confirmada',aoText=m.aoBull?'AO alcista':m.aoBear?'AO bajista':'AO sin confirmación';return {state:bullish?'SESGO ALCISTA':bearish?'SESGO BAJISTA':'LATERAL / MIXTO',direction:bullish?'bullish':bearish?'bearish':'neutral',detail:opportunity+'. '+aoText+'. Requiere confirmación.',metrics:'RSI '+fmt(m.rsi,1)+' · ADX '+fmt(m.adx,1),price:m.close};}
  function updateCoinIdentity(){const s=selection(),label=$('symbol')?.selectedOptions?.[0]?.textContent||s.symbol;put('clCoinName',label);put('clCoinSymbol',assetLabel(s.symbol).replace(/-/g,' / '));put('clCoinSource',s.exchange==='combined'?'BingX · Binance · Bybit · OKX · '+s.market:s.exchange.toUpperCase()+' · '+s.market);for(const id of ['clCoinPrice','clCoinChange','clCoinHigh','clCoinLow','clCoinOpen','clCoinVolume'])put(id,'—');}
  function updateCoinData(d,s){
    if(!d||s.exchange==='combined')return;
    const price=Number(d.lastPrice??d.last??d.price??d.close??d.c),open=Number(d.openPrice??d.open24h??d.open??d.o);
    let change=Number(d.priceChangePercent??d.changePercent);if(!Number.isFinite(change)&&price>0&&open>0)change=(price/open-1)*100;
    const values={clCoinPrice:fmt(price),clCoinChange:Number.isFinite(change)?(change>=0?'+':'')+fmt(change)+'%':'—',clCoinHigh:fmt(d.highPrice??d.high24h??d.high??d.h),clCoinLow:fmt(d.lowPrice??d.low24h??d.low??d.l),clCoinOpen:fmt(open),clCoinVolume:fmt(d.volume??d.volume24h??d.vol??d.v,0)};
    for(const [id,value] of Object.entries(values))put(id,value);
    const changeEl=$('clCoinChange');if(changeEl)changeEl.classList.toggle('negative',Number.isFinite(change)&&change<0);
  }
  function priceActionReading(data,tf){
    const bars=closed(data,tf).slice(-160),last=bars.at(-1),step=SEC[tf]||60;
    if(bars.length<20||!last||now()-last.time-step>step*1.5)return {state:'SIN DATOS',direction:'neutral',detail:'No hay suficientes velas cerradas recientes.',metrics:'—'};
    const past=bars.slice(0,-1),prev=past.at(-1),pivots=detectPivots(past,40);
    const pick=type=>pivots.filter(x=>x.type===type).sort((a,b)=>a.index-b.index).slice(-2);
    const highs=pick('high'),lows=pick('low');let direction='neutral',state='Estructura mixta o no definida';
    if(highs.length===2&&lows.length===2){
      if(highs[1].price>highs[0].price&&lows[1].price>lows[0].price){state='Máximos y mínimos ascendentes';direction='bullish';}
      if(highs[1].price<highs[0].price&&lows[1].price<lows[0].price){state='Máximos y mínimos descendentes';direction='bearish';}
    }
    const zones=deriveKeyLevels(past,prev.close,{support:true,resistance:true});
    const s=zones.find(z=>z.control==='support'),r=zones.find(z=>z.control==='resistance');
    const ztext=z=>z.low===z.high?fmt(z.low):fmt(z.low)+' a '+fmt(z.high);
    const cutDown=s&&last.close<s.low,cutUp=r&&last.close>r.high;
    const sweepDown=s&&last.low<s.low&&last.close>s.high,sweepUp=r&&last.high>r.high&&last.close<r.low;
    let detail='Sin ruptura ni barrido en la última vela cerrada.';
    if(sweepDown&&sweepUp)detail='Barrió ambos lados; lectura ambigua.';
    else if(cutDown)detail='Cerró bajo el soporte. Falta ver si lo rechaza al regresar.';
    else if(cutUp)detail='Cerró sobre la resistencia. Falta ver si aguanta como soporte al regresar.';
    else if(sweepDown)detail='Posible barrido: perforó el soporte y volvió a cerrar arriba.';
    else if(sweepUp)detail='Posible barrido: superó la resistencia y volvió a cerrar abajo.';
    else if(s&&last.low<=s.high&&last.close>s.high)detail='Probó el soporte y cerró arriba.';
    else if(r&&last.high>=r.low&&last.close<r.low)detail='Probó la resistencia y cerró abajo.';
    const turn=tf==='1m'&&!cutDown&&!cutUp&&Boolean(sweepDown)!==Boolean(sweepUp)
      ?{direction:sweepDown?'bullish':'bearish',extreme:sweepDown?last.low:last.high,close:last.close,tolerance:(last.high-last.low)*.25}
      :null;
    // Keep the old reference for explaining a break, but report current zones relative to the latest close.
    const current=cutDown||cutUp?deriveKeyLevels(past,last.close,{support:true,resistance:true}):zones;
    const lower=current.filter(z=>z.control==='support'),upper=current.filter(z=>z.control==='resistance');
    const nearS=lower[0],nearR=upper[0];
    const metrics=[nearS?'Soporte inmediato: '+ztext(nearS):'Sin soporte cercano confirmado',nearR?'Resistencia inmediata: '+ztext(nearR):'Sin resistencia cercana confirmada'];
    if(lower[1])metrics.push('Siguiente soporte: '+ztext(lower[1]));
    if(upper[1])metrics.push('Siguiente resistencia: '+ztext(upper[1]));
    if(nearR&&nearS)metrics.push('Si sostiene el soporte, vigilar '+ztext(nearR)+'; si rechaza la resistencia, vigilar '+ztext(nearS));
    return {state,direction,detail,metrics:metrics.join('. ')+'.',turn,nearS,nearR};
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
  let dailyCloseRequest=0;
  async function updateDailyClose(){
    if(!$('clDailyClose')||$('clInfoContent')?.hidden)return;
    const s={...selection(),tf:'1d'},id=++dailyCloseRequest;
    put('clDailyClose','—');put('clDailyCloseDate','Consultando última vela diaria cerrada…');
    try{
      const latest=closed(await loadCandles(s,5),'1d').at(-1);
      if(id!==dailyCloseRequest||key(s)!==key({...selection(),tf:'1d'}))return;
      if(!latest||!Number.isFinite(latest.close)||latest.close<=0)throw Error('Sin cierre diario');
      put('clDailyClose',fmt(latest.close));
      put('clDailyCloseDate','Vela del '+new Date(latest.time*1000).toLocaleDateString('es-MX',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' (UTC)');
    }catch{
      if(id===dailyCloseRequest&&key(s)===key({...selection(),tf:'1d'}))put('clDailyCloseDate','Cierre diario no disponible.');
    }
  }
  function explainLocalTurn(turn,contexts){
    const up=turn.direction==='bullish';
    if(contexts.some(c=>c.direction===(up?'bearish':'bullish')))return ' El barrido va contra una estructura mayor; no hay una entrada clara.';
    const nearby=contexts.find(c=>{
      if(c.direction!==turn.direction)return false;
      const zone=up?c.nearS:c.nearR;
      if(!zone)return false;
      return Math.min(turn.extreme,turn.close)<=zone.high+turn.tolerance&&Math.max(turn.extreme,turn.close)>=zone.low-turn.tolerance;
    });
    return nearby
      ?' Posible giro '+(up?'al alza':'a la baja')+' cerca de la zona de '+nearby.label+'. Falta que sostenga esa recuperación; no es una orden de entrada.'
      :' Barrido aislado de un minuto; no coincide con el contexto de una escala mayor. No hay una entrada clara.';
  }
  let paSeq=0;
  async function updateMultiTfAnalysis(){
    if($('clPriceActionPanel')?.hidden)return;
    const run=++paSeq;
    const host=$('clMultiTfCards'),status=$('clMultiTfStatus');if(!host||!status)return;
    void updateDailyClose();
    const s=selection(),requestKey=key(s);status.textContent='Cargando velas cerradas de ocho temporalidades…';host.replaceChildren();
    const outcomes=await Promise.allSettled(SUMMARY_TF.map(tf=>loadCandles({...s,tf})));
    if(run!==paSeq||requestKey!==key(selection())||$('clPriceActionPanel')?.hidden)return;
    const readings=outcomes.map((item,i)=>item.status==='fulfilled'?priceActionReading(item.value,SUMMARY_TF[i]):{state:'SIN CONEXIÓN',direction:'neutral',detail:'No se pudieron obtener velas para esta temporalidad.',metrics:'—'});
    const fasterContext=['15m','5m'].map(tf=>{const i=SUMMARY_TF.indexOf(tf);return {...readings[i],label:PA_LABELS[i].toLowerCase()};});
    let available=0;const directions=[];
    for(let i=0;i<SUMMARY_TF.length;i++){
      const tf=SUMMARY_TF[i],result=readings[i];
      if(result.turn)result.detail+=explainLocalTurn(result.turn,fasterContext);
      const card=document.createElement('article');card.className='cl-mtf-card '+result.direction;
      const title=document.createElement('h4');title.textContent=PA_LABELS[i]||tf;
      const state=document.createElement('strong');state.textContent=result.state;
      const detail=document.createElement('p');detail.textContent=result.detail;
      const metrics=document.createElement('small');metrics.textContent=result.metrics;
      card.append(title,state,detail,metrics);host.append(card);
      if(result.state!=='SIN DATOS'&&result.state!=='SIN CONEXIÓN'){available++;directions.push(result.direction);}
    }
    if(!available)status.textContent='No hay historial suficiente o el exchange no entregó velas. Intenta actualizar más tarde.';
    else {const up=directions.filter(x=>x==='bullish').length,down=directions.filter(x=>x==='bearish').length;status.textContent=`${assetLabel(s.symbol).replace(/-/g,'/')} · Lectura multitemporal: ${up>available/2?'predominio alcista':down>available/2?'predominio bajista':'señales mixtas'} (${available} de ${SUMMARY_TF.length} temporalidades con datos). Basada en velas cerradas; no es una predicción.`;}
  }
  async function monitor(force=false){if(window.CLComparisonPanel)return;if(monitorBusy){monitorAgain=true;return;}if(!force&&Date.now()-monitorLast<60000)return;monitorBusy=true;monitorLast=Date.now();const s=selection(),id=monitorRequest;try{put('engineState','ANALIZANDO');const result=await Promise.allSettled(['5m','15m'].map(async tf=>await loadCandles({...s,tf})));if(id!==monitorRequest)return;let success=0;for(let i=0;i<2;i++){const tf=i?'15m':'5m',suffix=i?'15':'5',item=result[i],r=item.status==='fulfilled'?analyze(item.value,tf):{state:'SIN CONEXIÓN',direction:'neutral',detail:'No se pudieron cargar velas.',metrics:'—'};if(item.status==='fulfilled'&&r.state!=='SIN DATOS')success++;put('state'+suffix,r.state);put('detail'+suffix,r.detail);put('metrics'+suffix,r.metrics);const el=$('state'+suffix);if(el){el.className='state '+r.direction;const h=el.closest('.signal-card')?.querySelector('h3');if(h)h.textContent=s.symbol+' / '+tf;}}put('engineState',success?'ANALIZANDO':'SIN CONEXIÓN');}catch(e){if(id===monitorRequest)put('engineState','SIN CONEXIÓN');console.warn('Monitor:',e);}finally{monitorBusy=false;if(monitorAgain){monitorAgain=false;queueMicrotask(()=>monitor(true));}}}
  function scannerUI(){if($('clScanner'))return;const host=$('clScannerHost')||$('clScreenScanner');if(!host)return;const section=document.createElement('section');section.id='clScanner';section.className='cl-module';section.innerHTML='<h2>📡 Escáner CRYPTOLEXUZ</h2><p id="clScanStatus">Esperando análisis...</p><div class="chart-controls"><button id="clScanNow" type="button">↻ Escanear</button><button id="clNotify" type="button">🔔 Activar avisos</button></div><p class="cl-notice">Catorce activos · 5m y 15m · Confirmación de 1h · Avisos con la página abierta</p><div id="clScanBody" class="cl-scan-grid" aria-live="polite">Iniciando...</div><p id="clScanErrors" class="cl-notice"></p>';host.appendChild(section);$('clScanNow')?.addEventListener('click',()=>scan(true));if('Notification'in window&&Notification.permission==='granted')put('clNotify','🔔 Avisos activos');$('clNotify')?.addEventListener('click',async()=>{if(!('Notification'in window)){alert('Notificaciones no disponibles.');return;}try{const p=await Notification.requestPermission();put('clNotify',p==='granted'?'🔔 Avisos activos':'🔕 Sin permiso');}catch(e){console.warn('Notificaciones:',e);}});}
  let scanUniverse='';
  function marketUniverse(){return markets().map(m=>[m.exchange,m.market,m.symbol].join('|')).join(';');}
  function markets(){const s=selection();return ASSETS.map(symbol=>({symbol,exchange:BINGX_PERPETUALS.has(symbol)?'bingx':s.exchange==='combined'?'bingx':s.exchange,market:BINGX_PERPETUALS.has(symbol)?'perpetual':s.market,label:assetLabel(symbol).replace('-','/')}));}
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
    const asOf=now();
    for(const tf of ['5m','15m']){
      const expected=Math.floor((asOf-2)/SEC[tf])*SEC[tf]-SEC[tf];
      const latest=closed(dataByTf[tf]||[],tf).at(-1)?.time;
      if(latest!==expected-SEC[tf]||asOf-(expected+SEC[tf])>30)continue;
      try{
        const data=await loadCandles({...market,tf});
        if(closed(data,tf).at(-1)?.time===expected){dataByTf[tf]=data;delete errors[tf];cache.set(key({...market,tf}),{expected,data});}
      }catch(error){errors[tf]=error.message;}
    }
    return {dataByTf,errors};
  }
  const V27={cooldownSeconds:15*60,maxAlertDelay:120};
  function rank(market,data,errors,tf){
    const engine=window.CryptolexuzSignalsEngine;
    if(engine?.version!=='2.1.0'||typeof engine.evaluateSignal!=='function'){
      throw Error('Carga signals-engine.js V2.1 antes de app.js');
    }
    const asOf=now();
    const lastRequired=['5m','15m'].map(interval=>{
      const expected=Math.floor((asOf-2)/SEC[interval])*SEC[interval]-SEC[interval];
      const last=engine.closedCandles(data?.[interval],interval,asOf).at(-1)?.time;
      return {interval,expected,last};
    });
    const waiting=lastRequired.filter(frame=>frame.last!=null&&frame.last!==frame.expected);
    if(waiting.length){
      const reason='Esperando el último cierre de '+waiting.map(frame=>frame.interval).join(' y ')+'.';
      return {market,tf,score:0,direction:'NEUTRAL',state:'ESPERANDO VELA',confirmations:reason,closedTime:null,price:null,stop:null,tp1:null,tp2:null,reason,ready:false};
    }
    const r=engine.evaluateSignal({symbol:market.symbol,candlesByTf:data,triggerTf:tf,asOf});
    const expected=Math.floor((asOf-2)/SEC[tf])*SEC[tf]-SEC[tf];
    const recent=r.closedTime===expected;
    const available=Boolean(r.metrics?.['5m']&&r.metrics?.['15m']&&recent);
    const late = r.ready && asOf-(r.closedTime+SEC[tf])>V27.maxAlertDelay;
    const summary = late ? 'Cierre detectado tarde: se conserva como observación, no como entrada nueva.' : r.summary;
    const reasons=Object.entries(errors).map(([interval,message])=>interval+': '+message);
    if(r.closedTime&&!recent)reasons.push('La última vela de '+tf+' no está disponible.');
    const labels={alignment:'Alineación 5m/15m',trend1h:'Tendencia 1h',adx:'Fuerza ADX',volume:'Volumen relativo',ao:'AO',rsi:'RSI',breakout:'Ruptura al cierre',timing1m:'Confirmación 1m',atr:'ATR'};
    const flags=Object.entries(r.confirmations||{}).map(([k,v])=>(labels[k]||k)+' '+(v?'✓':'×'));
    return {
      market,tf,score:r.score,direction:r.direction,
      state:available?(late?'EN OBSERVACIÓN':r.state):'SIN DATOS',
      confirmations:[summary,...reasons,...flags].filter(Boolean).join(' · '),
      closedTime:r.closedTime,price:r.entryPrice,stop:r.stopLoss,tp1:r.tp1,tp2:r.tp2,
      reason:'Motor V2: '+summary,ready:available&&r.ready&&!late
    };
  }
  const legacyHistory=(()=>{try{return safeJSON(CLPanelPrefs.getItem(LEGACY_HISTORY_KEY),[]);}catch{return [];}})();
  history=(()=>{try{return safeJSON(CLPanelPrefs.getItem(HISTORY_KEY),[]);}catch{return [];}})();
  if(!Array.isArray(history))history=[];history=history.slice(0,300);
  function saveHistory(){try{CLPanelPrefs.setItem(HISTORY_KEY,JSON.stringify(history.slice(0,300)));}catch(e){console.warn('Historial:',e);}}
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
  function addSignal(result){if(!result.ready||result.state!=='CONFIRMADA'||!result.closedTime||now()-(result.closedTime+SEC[result.tf])>V27.maxAlertDelay||hasActiveSignal(result)||inCooldown(result))return false;const id=['V34',result.tf,result.market.exchange,result.market.market,result.market.symbol,result.direction,result.closedTime].join('|');if(history.some(x=>x.id===id||(sameSignalMarket(x,result)&&x.created===result.closedTime)))return false;const entry=result.price,stop=result.stop,target=result.tp2,side=result.direction;if(![entry,stop,target].every(x=>Number.isFinite(x)&&x>0))return false;history.unshift({id,version:'V34',engineVersion:'2.1.0',symbol:result.market.symbol,exchange:result.market.exchange,market:result.market.market,tf:result.tf,direction:side,created:result.closedTime,publishedAt:now(),entry,stop,target,tp1:result.tp1,state:'PENDIENTE',activated:null,ended:null,reason:result.reason,score:result.score,lastChecked:result.closedTime});history=history.slice(0,300);saveHistory();renderHistory();return true;}
  function evaluateSignal(signal, candles) {
    return window.CryptolexuzSignalsEngine.verifyOutcome(signal,candles);
  }
  async function verifySignals() {
    if(window.CLComparisonPanel)return;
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
          let data;
          try{data=await loadCandles(market,700);}catch(_){data=await loadCandles(market);}
          const start=Math.min(...signals.map(signal=>signal.verifiedMinute==null
            ?window.CryptolexuzSignalsEngine.activationStart(signal):signal.verifiedMinute+60));
          for(let page=0;page<3&&data.length&&data[0].time>start;page++){
            const older=await loadCandles(market,700,data[0].time-1);
            if(!older.length||older[0].time>=data[0].time)break;
            data=[...new Map([...older,...data].map(c=>[c.time,c])).values()].sort((a,b)=>a.time-b.time);
          }
          const candles=closed(data,'1m');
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
  function renderHistory(){const wins=history.filter(x=>x.state==='OBJETIVO').length,losses=history.filter(x=>x.state==='STOP').length;put('clTotalSignals',history.length);put('clTargetsHit',wins);put('clStopsHit',losses);put('clWinRate',wins+losses?fmt(wins/(wins+losses)*100,1)+'%':'—');let details=$('clV27Stats');if(!details){const host=$('historySection')||$('clScreenResults');if(host){details=document.createElement('p');details.id='clV27Stats';details.style.cssText='padding:12px;color:#b9c5df;font-size:13px;line-height:1.6';host.prepend(details);}}if(details){const firstHits=history.filter(x=>x.tp1HitAt!=null).length;const pending=history.filter(x=>x.state==='PENDIENTE').length,active=history.filter(x=>x.state==='ACTIVADA').length,uncertain=history.filter(x=>x.state==='NO VERIFICABLE').length,notActivated=history.filter(x=>x.state==='NO ACTIVADA').length;const newSignals=history.filter(x=>x.engineVersion==='2.1.0');const newWins=newSignals.filter(x=>x.state==='OBJETIVO').length,newStops=newSignals.filter(x=>x.state==='STOP').length,newPending=newSignals.filter(x=>['PENDIENTE','ACTIVADA'].includes(x.state)).length,newExpired=newSignals.filter(x=>x.state==='NO ACTIVADA').length,newUnknown=newSignals.filter(x=>x.state==='NO VERIFICABLE').length;details.textContent=`Motor 2.1 · ${newSignals.length} avisos nuevos · TP2 ${newWins} · Stops ${newStops} · Pendientes/activadas ${newPending} · No activadas ${newExpired} · No verificables ${newUnknown}. Historial total (incluidos registros anteriores): TP1 verificados ${firstHits} · Objetivos del resumen: TP2 · Pendientes ${pending} · Activadas ${active} · No activadas ${notActivated} · No verificables ${uncertain} · Historial V26 separado: ${Array.isArray(legacyHistory)?legacyHistory.length:0} registros. Estadísticas del historial V31–V34 únicamente.`;}const body=$('signalLog');if(!body)return;body.replaceChildren();if(!history.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=7;td.textContent='Sin señales V31–V34 todavía. El historial anterior se conserva por separado.';tr.append(td);body.append(tr);return;}for(const signal of history.slice(0,30)){const tr=document.createElement('tr');for(const value of [new Date((signal.publishedAt??signal.created)*1000).toLocaleString('es-MX'),signal.tf,signal.symbol,signal.direction,priceText(signal.entry),(signal.publishedAt?'Vela '+new Date(signal.created*1000).toLocaleTimeString('es-MX')+' · ':'')+signal.reason+' · TP1 '+priceText(signal.tp1)+' · TP2 '+priceText(signal.target)+' · SL '+priceText(signal.stop),signal.tp1HitAt==null?signal.state:'TP1 ALCANZADO · '+new Date(signal.tp1HitAt*1000).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'})+' · '+(signal.state==='OBJETIVO'?'TP2 ALCANZADO':signal.state==='ACTIVADA'?'TP2 PENDIENTE':signal.state)]){const td=document.createElement('td');td.textContent=value;tr.append(td);}body.append(tr);}}
  function notifySignal(result){if(result.state!=='CONFIRMADA'||!('Notification'in window)||Notification.permission!=='granted')return;try{new Notification('CRYPTOLEXUZ · Motor 2.1 · '+result.market.label+' · '+result.tf+' · '+result.direction,{body:'Señal técnica '+result.score+'/100 · Precio '+priceText(result.price),tag:[result.market.exchange,result.market.market,result.market.symbol,result.tf].join('|')+'|'+result.direction+'|'+result.closedTime});}catch(e){console.warn('Notificación:',e);}}
  function renderScanResults(results){results=[...results].sort((a,b)=>b.score-a.score);const body=$('clScanBody');if(body){body.classList.add('cl-scan-grid');body.replaceChildren();for(const r of results){const box=document.createElement('article');box.className='cl-scan-tile';if(r.ready&&r.state==='CONFIRMADA'){
      Object.assign(box.dataset,{planCandidate:'true',symbol:r.market.symbol,exchange:r.market.exchange,
        market:r.market.market,tf:r.tf,side:r.direction,score:String(r.score),label:r.market.label});
    }const direction=r.direction==='LONG'?'long':r.direction==='SHORT'?'short':'neutral',state=r.state==='CONFIRMADA'?'CONFIRMADA':r.state==='EN OBSERVACIÓN'?'EN OBSERVACIÓN':r.state==='SIN DATOS'?'SIN DATOS':r.state==='ESPERANDO VELA'?'ESPERANDO VELA':'SIN SEÑAL';box.classList.add('cl-tile-'+direction);const name=document.createElement('strong');name.className='cl-tile-symbol';name.textContent=r.market.label+' · '+r.tf;const badge=document.createElement('span');badge.className='cl-tile-status';badge.textContent=state;const dir=document.createElement('span');dir.className='cl-tile-direction';dir.textContent=r.direction;const top=document.createElement('div');top.className='cl-tile-head';top.append(name,badge);const valid=r.ready&&r.state==='CONFIRMADA'&&['LONG','SHORT'].includes(r.direction)&&[r.price,r.stop,r.tp1,r.tp2].every(x=>Number.isFinite(x)&&x>0);const levels=document.createElement('div');levels.className='cl-tile-levels';for(const [label,value,kind] of [['Entrada',valid?r.price:null,'entry'],['Stop',valid?r.stop:null,'stop'],['TP1',valid?r.tp1:null,'tp'],['TP2',valid?r.tp2:null,'tp']]){const cell=document.createElement('div');cell.className='cl-tile-level '+kind;const cap=document.createElement('small');cap.textContent=label;const price=document.createElement('b');price.textContent=value===null?'—':priceText(value);cell.append(cap,price);levels.append(cell);}const score=document.createElement('div');score.className='cl-tile-stat';score.textContent='Puntos: '+r.score+'/100';const p1=document.createElement('div');p1.className='cl-tile-stat';p1.textContent='Puntaje técnico, no probabilidad';const p2=document.createElement('div');p2.className='cl-tile-stat';p2.hidden=true;const detail=document.createElement('details');detail.className='cl-tile-details';const summary=document.createElement('summary');summary.textContent='Confirmaciones';const desc=document.createElement('p');desc.textContent=r.confirmations;detail.append(summary,desc);
      const why=document.createElement('p');
      why.className='cl-notice';
      why.textContent='Por qué. '+r.reason.replace(/^Motor V2: /,'');
      const audio=voiceButton(()=>name.textContent+'. '+state+'. '+why.textContent+' '+desc.textContent,'Escuchar '+name.textContent);
      box.append(top,dir,levels,score,p1,p2,why,audio,detail);body.append(box);}if(!results.length)body.textContent='Sin resultados disponibles.';}}
  async function scan(force=false){
    if(window.CLComparisonPanel||document.hidden)return;
    if(scanBusy){if(force)scanAgain=true;return;}
    if(!force&&Date.now()-scanLast<55000)return;
    scanBusy=true;scanLast=Date.now();scanUniverse=marketUniverse();
    const id=scanRequest,items=markets(),results=[],errors=[];let cursor=0,done=0,registered=0;
    const current=()=>id===scanRequest&&marketUniverse()===scanUniverse&&!document.hidden;
    const progress=()=>put('clScanStatus','Escáner · '+done+'/'+items.length+' activos revisados · '+registered+' avisos nuevos');
    progress();
    // Review existing entries independently; no need to wait for every market before sending a new alert.
    void verifySignals();
    async function worker(){
      while(cursor<items.length&&current()){
        const market=items[cursor++];
        try{
          const {dataByTf,errors:frameErrors}=await frames(market);
          if(!current())return;
          for(const tf of SIGNAL_TF){
            const result=rank(market,dataByTf,frameErrors,tf);results.push(result);
            if(addSignal(result)){registered++;notifySignal(result);}
            else if(result.ready&&result.state==='CONFIRMADA')result.reason+=' Sin nuevo aviso: señal ya registrada, en seguimiento o en pausa entre avisos.';
          }
        }catch(e){errors.push(market.label+': '+e.message);}
        if(!current())return;
        done++;progress();
        renderScanResults(results);
      }
    }
    try{
      await Promise.all([worker(),worker(),worker()]);
      if(!current())return;
      if(!results.length)renderScanResults(results);
      put('clScanErrors',errors.length?'Sin datos: '+errors.join(' · '):'');
      const readyAssets=new Set(results.filter(r=>!['SIN DATOS','ESPERANDO VELA'].includes(r.state)).map(r=>r.market.symbol)).size;
      put('clScanStatus','Última revisión: '+new Date().toLocaleTimeString('es-MX')+' · '+readyAssets+'/'+items.length+' activos con datos · '+registered+' avisos nuevos');
    }catch(e){put('clScanStatus','Error del escáner: '+e.message);console.warn('Escáner:',e);}
    finally{scanBusy=false;if(scanAgain){scanAgain=false;queueMicrotask(()=>scan(true));}}
  }
  function clearMarket(){chartRequest++;tickerRequest++;monitorRequest++;const universe=marketUniverse();if(scanUniverse&&universe!==scanUniverse){scanRequest++;scanLast=0;}monitorLast=0;currentKey='';olderExhausted=false;rows=[];rsiValues=[];displayedRsiDivergence=null;updateRsiDivergence();drawSkdjDivergence(null);zones=[];pivots=[];lastWS=0;levelSignature='';keyLevels=[];markerSignature='';for(const [name,list] of Object.entries(extraSeries))if(name!=='LSR')for(const target of list)setSeries(target,[],true);series.price?.setData([]);series.volume?.setData([]);if(series.volume)seriesCache.delete(series.volume);for(const line of moving.values()){line.setData([]);seriesCache.delete(line);}for(const name of ['rsi','adx','plus','minus','ao']){series[name]?.setData([]);if(series[name])seriesCache.delete(series[name]);}for(const line of levelLines)try{series.price?.removePriceLine(line);}catch{}levelLines.length=0;series.price?.setMarkers([]);for(const id of ['ema21Value','ma55Value','rsiValue','adxValue','rsiChartValue','adxChartValue','aoValue'])put(id,'—');lastProfileRows=null;updateLevels();updateModules(true);put('price','—');put('message','Cargando nuevo mercado...');scheduleOverlay();}
  function marketChanged(){syncCommodity();syncTimeframes();updateCoinIdentity();clearMarket();for(const field of ['change','high','low','open','volume','bid','ask','updated'])put(field,'—');lsrRequest='';void updateLongShort();if(!$('clPriceActionPanel')?.hidden)void updateMultiTfAnalysis();else if(!$('clInfoContent')?.hidden)void updateDailyClose();connect();refresh();refreshTicker();monitor(true);if(!scanUniverse||marketUniverse()!==scanUniverse)scan(true);scheduleResize();}
  function events(){initPreviousCandleMenu();document.addEventListener('click',event=>{const target=event.target instanceof Element?event.target:event.target?.parentElement;if(!target)return;const tf=target.closest('[data-tf],[data-cl-tf]');if(tf){setTimeframe(tf.dataset.tf||tf.dataset.clTf);return;}const indicator=target.closest('[data-indicator]');if(indicator){toggleIndicator(indicator.dataset.indicator);return;}const osc=target.closest('[data-osc]');if(osc){const name=osc.dataset.osc;if(indicatorMap[String(name).toLowerCase()]||namedLines[String(name).toLowerCase()])toggleIndicator(name);}},false);$('refresh')?.addEventListener('click',()=>{refresh();refreshTicker();monitor(true);});$('chartReset')?.addEventListener('click',resetView);document.addEventListener('click',event=>{const tab=event.target.closest?.('[data-chart-view]');if(tab?.dataset.chartView==='info')void updateDailyClose();});$('rsiSpeak')?.addEventListener('click',()=>{if(!('speechSynthesis'in window))return;speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(lastRSI);utterance.lang='es-MX';speechSynthesis.speak(utterance);});if($('rsiSpeak')&&'speechSynthesis'in window)$('rsiSpeak').disabled=false;for(const id of ['symbol','interval','exchange','market'])$(id)?.addEventListener('change',marketChanged);document.addEventListener('visibilitychange',()=>{if(document.hidden)disconnect();else{connect();refresh();refreshTicker();if(!chartStartupPending){monitor(true);scan(true);}}});window.addEventListener('cryptolexuz:screen-change',e=>{if(e.detail?.screen==='charts')setTimeout(()=>{scheduleResize();if(!rows.length)refresh();},120);if(e.detail?.screen==='results')renderHistory();});window.addEventListener('cryptolexuz:indicator-settings-change',applySavedIndicators);window.addEventListener('cryptolexuz:fvg-line-preview',event=>{
    const {prefix,center,width}=event.detail||{};
    if(!['fvg','ifvg'].includes(prefix)||!Number.isFinite(width)||width<0||width>4)return;
    if(center){prefs.options[prefix+'CenterLine']=width>0;if(width>0)prefs.options[prefix+'CenterWidth']=width;}
    else prefs.options[prefix+'OutlineWidth']=width;
    scheduleOverlay();
  });window.addEventListener('cryptolexuz:patterns-updated',e=>{displayedRsiDivergence=e.detail?.displayedDivergence??null;updateRsiDivergence();});window.addEventListener('cryptolexuz:volume-profile-ready',()=>{profileAttached=null;attachProfile();updateModules(true);});syncTimeframes();updateButtons();}
  window.CryptolexuzIndicators={getSettings:()=>readSettings(),getEnabled:()=>Object.keys(prefs.indicators).filter(k=>prefs.indicators[k]),isEnabled:indicatorActive,setIndicator,toggleIndicator,refresh:()=>{applySavedIndicators();refresh();},awesomeOscillator,sma,ema,rsi,adx};
  function startChartFirst(){
    const firstChart=refresh();
    refreshTicker();
    connect();
    if(window.CLComparisonPanel)return;
    const warmUp=()=>{chartStartupTimer=setTimeout(()=>{
      chartStartupTimer=null;
      chartStartupPending=false;
      if(!document.hidden){monitor(true);scan(true);}
    },850);};
    Promise.resolve(firstChart).then(warmUp,warmUp);
  }
  let chartStartupTimer=null,chartStartupPending=true;
  function init(){updateCoinIdentity();
    const paPanel=$('clPriceActionPanel'),paOpen=$('clPriceActionOpen'),paClose=$('clPriceActionClose'),paMore=$('clPriceActionMore'),paDetails=$('clPriceActionDetails');
    const setPaDetails=visible=>{paDetails.hidden=!visible;paMore.setAttribute('aria-expanded',String(visible));paMore.textContent=visible?'Ver menos':'Ver más';};
    paMore?.addEventListener('click',()=>setPaDetails(paDetails.hidden));
    const closePa=()=>{paPanel.hidden=true;++paSeq;paOpen.setAttribute('aria-expanded','false');if(activeSpeech&&paPanel.contains(activeSpeech.button)){activeSpeech.button.textContent='🔊';activeSpeech=null;window.speechSynthesis?.cancel();}paOpen.focus();};
    paOpen?.addEventListener('click',()=>{if(!paPanel.hidden){closePa();return;}paPanel.hidden=false;setPaDetails(false);paOpen.setAttribute('aria-expanded','true');paClose.focus();void updateMultiTfAnalysis();});
    paClose?.addEventListener('click',closePa);
    paPanel?.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closePa();}});const voiceHost=$('clAnalysisVoice');if(voiceHost&&!voiceHost.dataset.voiceAdded){voiceHost.dataset.voiceAdded='true';voiceHost.append(voiceButton(()=>analysisInWords([$('clMultiTfStatus')?.textContent,...Array.from($('clMultiTfCards')?.querySelectorAll('h4,strong,p,small')||[],n=>n.textContent)].filter(x=>x&&x!=='—').join('. ')),'Escuchar análisis multitemporal',true));}const exchange=$('exchange');if(exchange&&!Array.from(exchange.options).some(option=>option.value==='combined'))exchange.add(new Option('Combinado · 4 exchanges','combined'));populateTimeframes();syncCommodity();scannerUI();renderHistory();explanationVoices();events();applySavedIndicators();if(!createCharts())return;chartLabelControls();initSweepResults();if(!window.CryptolexuzSignalsEngine?.evaluateSignal){put('clScanStatus','Error: falta signals-engine.js');console.error('CRYPTOLEXUZ: carga signals-engine.js antes de app.js');}window.CryptolexuzApp={version:'V64',refresh,refreshTicker,scan,monitor,resize,resetView,setTimeframe,setIndicator,toggleIndicator,getRows:()=>rows,getSelection:selection,comparisonStudies,getComparisonSettings:()=>({...prefs.indicators}),loadComparisonCandles:(symbol,tf,source)=>{const base=source||selection();const special=BINGX_PERPETUALS.has(symbol);const exchange=special?'bingx':base.exchange,market=special?'perpetual':base.market;return loadCandles({symbol,tf,exchange,market},100).then(candles=>({candles,exchange,market}));}};startChartFirst();for(const [ms,fn] of (window.CLComparisonPanel?[[20000,refresh],[20000,refreshTicker]]:[[8000,refresh],[5000,refreshTicker],[60000,monitor],[60000,scan],[60000,verifySignals]]))timers.push(setInterval(()=>{if(!document.hidden)Promise.resolve(fn()).catch(console.warn);},ms));window.addEventListener('beforeunload',()=>{disconnect();clearTimeout(chartStartupTimer);for(const t of timers)clearInterval(t);});console.info('CRYPTOLEXUZ — APP.JS V64 iniciado');}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

