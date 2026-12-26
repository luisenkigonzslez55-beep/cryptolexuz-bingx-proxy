/* node tests/chart-study-settings.test.cjs — requiere historia de main (commit de referencia). */
const assert=require("node:assert/strict"), fs=require("node:fs"), cp=require("node:child_process");
const app=fs.readFileSync("public/app.js","utf8"), win={};
new Function("window",fs.readFileSync("public/chart-study-settings.js","utf8"))(win);
const old=cp.execFileSync("git",["show","a44c20f39e95bedac5436f90d65953469193ad83:public/app.js"],{encoding:"utf8"});
const names=["BOLL","MACD","SAR","WR","CCI","KDJ","SKDJ"], nseries={BOLL:3,MACD:3,SAR:1,WR:1,CCI:1,KDJ:3,SKDJ:2};
const data=Array.from({length:300},(_,i)=>{const c=99+i*.07+Math.sin(i*.15)*8+Math.sin(i*.034)*12;return {close:c,high:c+1.1+(i%3)*.5,low:c-.8-(i%5)*.3,open:c-.4,time:i*60+1,volume:10+i%7}});
function run(src,candles,chartStudy){
 const smaema=src.slice(src.indexOf("  function sma("),src.indexOf("  function rsi("));
 const formula=src.slice(src.indexOf("  function updateExtraIndicators("),src.indexOf("  function syncExtraIndicators("));
 const source=`const C={green:"green",red:"red"}; const $=()=>null,put=()=>{},fmt=x=>String(x),drawSkdjDivergence=()=>{},skdjShowsD=()=>true,macdFillPoints=x=>x;
 const lineData=(d,v)=>d.flatMap((b,i)=>Number.isFinite(v[i])?[{time:b.time,value:v[i]}]:[]);
 const extraSeries=Object.fromEntries(names.map(n=>[n,Array.from({length:nseries[n]},(_,i)=>n+i)]));
 const extraOscillators={},results={};const setSeries=(name,v)=>results[name]=v;
 const prefs={indicators:Object.fromEntries(names.map(n=>[n,true])),options:{chartStudy}};
 ${smaema}${formula};updateExtraIndicators(candles,true);return results;`;
 return new Function("window","names","nseries","candles","chartStudy",source)(win,names,nseries,candles,chartStudy);
}
for(const count of [8,30,300]){
 const a=run(old,data.slice(0,count),{}),b=run(app,data.slice(0,count),{});
 assert.deepEqual(Object.keys(a),Object.keys(b));
 for(const key of Object.keys(a)){
  assert.equal(a[key].length,b[key].length,key);
  a[key].forEach((v,j)=>{assert.equal(v.time,b[key][j].time);assert.ok(Math.abs(v.value-b[key][j].value)<=1e-10,key);});
 }
}
const a=run(app,data,{}),b=run(app,data,{BOLL:{period:11,deviation:3},MACD:{fast:5,slow:10,signal:4},SAR:{start:.12,step:.05,max:.4},WR:{period:8},CCI:{period:7},KDJ:{period:8,k:5,d:4},SKDJ:{period:12,first:5,second:4,d:2}});
for(const n of names)assert.notDeepEqual(a[n+"0"],b[n+"0"],n);
const norm=win.CryptolexuzChartStudySettings.normalize;
assert.equal(norm("MACD",{fast:199,slow:3}).slow,200);
assert.equal(norm("SAR",{start:.9,max:.01}).max,.9);
assert.equal(norm("WR",{period:""}).period,14);
console.log("OK: 14 series con tres longitudes por defecto, 7 configuraciones no predeterminadas y límites.");
