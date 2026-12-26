/* Parámetros de la gráfica solamente. El escáner no consume esta configuración. */
(() => {
  "use strict";
  const schema = {
    BOLL: {period:["Período",20,2,250,1], deviation:["Desviaciones",2,.25,8,.25]},
    MACD: {fast:["EMA rápida",12,2,199,1], slow:["EMA lenta",26,3,250,1], signal:["Período de señal",9,2,100,1]},
    SAR: {start:["Factor inicial",.02,.001,1,.001],step:["Paso",.02,.001,1,.001],max:["Factor máximo",.2,.001,1,.001]},
    WR: {period:["Período",14,2,250,1]},
    CCI: {period:["Período",20,2,250,1]},
    KDJ: {period:["Período",9,2,250,1],k:["Suavizado K",3,1,50,1],d:["Suavizado D",3,1,50,1]},
    SKDJ: {period:["Período",9,2,250,1],first:["Primer suavizado K",3,1,50,1],second:["Segundo suavizado K",3,1,50,1],d:["Suavizado D",3,1,50,1]}
  };
  function normalize(name, raw={}) {
    const out = {};
    for (const [key,[, fallback,min,max,step]] of Object.entries(schema[name]||{})) {
      const value=raw?.[key];
      const number=value==null||String(value).trim()===""?NaN:Number(value);
      out[key]=Number.isFinite(number)?Number(Math.max(min,Math.min(max,Math.round(number/step)*step)).toFixed(4)):fallback;
    }
    if(name==="MACD"&&out.fast>=out.slow)out.slow=out.fast+1;
    if(name==="SAR"&&out.max<out.start)out.max=out.start;
    return out;
  }
  window.CryptolexuzChartStudySettings={schema,normalize};
})();
