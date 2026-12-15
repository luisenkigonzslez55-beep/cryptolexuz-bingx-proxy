// Read-only checker: obtains public candles and prints observations, never orders.
const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path');
const {promisify}=require('node:util'), exec=promisify(require('node:child_process').execFile);
const origin='https://cryptolexuz-bingx-proxy.onrender.com';
global.window={dispatchEvent(){}};
global.CustomEvent=class {};
for (const file of ['signals-engine.js','retroceso-demo.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../public',file),'utf8'),{filename:file});
}
const core=global.CLRetrocesoDemo;
const request=async url=>{
  const {stdout}=await exec('curl',['-fsS','--max-time','35','--retry','1','--retry-max-time','50',origin+url]);
  return {ok:true,json:()=>JSON.parse(stdout)};
};
(async()=>{
  const symbols={};
  for(const symbol of core.assets){
    try {
      const data=await core.load(symbol,request);
      const asOf=Math.floor(Date.now()/1000)-2;
      const r=core.replay(data,window.CryptolexuzSignalsEngine,{asOf});
      symbols[symbol]={asOf,...r,near:core.proximity(data,asOf),
        fresh:['5m','15m'].every(tf=>{
          const n=tf==='5m'?300:900;
          return data[tf].some(c=>c.time===Math.floor(asOf/n)*n-n);
        })};
    } catch(e){symbols[symbol]={error:'No fue posible verificar las velas públicas: '+e.message.slice(0,260)};}
  }
  console.log(JSON.stringify(symbols));
})();
