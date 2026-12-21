const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(new URL('../public/drawing-tools.js','file://'+__filename),'utf8');
const ctx={module:{exports:{}}};vm.runInNewContext(source,ctx);
const {aim,riskReward,percentChange}=ctx.module.exports;
const plain=x=>JSON.parse(JSON.stringify(x));
test('aim is offset above a touch and stays within the chart',()=>{
 assert.deepEqual(plain(aim(120,180,500,300,true)),{x:120,y:138});
 assert.deepEqual(plain(aim(-5,26,500,300,true)),{x:0,y:0});
 assert.deepEqual(plain(aim(120,180,500,300,false)),{x:120,y:180});
});
test('long and short percentages both refer to the entry',()=>{
 assert.deepEqual(plain(riskReward(100,104,98)),{side:'Long',reward:4,risk:2});
 assert.deepEqual(plain(riskReward(100,94,103)),{side:'Short',reward:6,risk:3});
 assert.equal(riskReward(100,94,97),null);assert.equal(riskReward(100,100,98),null);
});
test('measures from the chosen start, for positive and negative moves',()=>{
 assert.equal(percentChange(100,105),5);assert.equal(percentChange(100,94),-6);
 assert.equal(percentChange(0,105),null);assert.equal(percentChange(100,100),0);
});
test('three touch marks commit only with plus buttons and unblock the chart',()=>{
 const nodes={},events={},queue=[];
 const ctx2d=new Proxy({measureText:()=>({width:50})},{get:(o,k)=>o[k]||(()=>{}),set(o,k,v){o[k]=v;return true}});
 const node=()=>{ const n={children:[],events:{},dataset:{},style:{},classList:{values:new Set(),toggle(k,on){this[on?'add':'remove'](k)},add(k){this.values.add(k)},remove(k){this.values.delete(k);}},clientWidth:500,clientHeight:300,
  addEventListener(k,f){this.events[k]=f;},setAttribute(){},append(...els){this.children.push(...els);for(const e of els){if(e.id)nodes[e.id]=e;e.parentElement=this;}},prepend(el){this.append(el)},after(el){nodes.chartSection.append(el)},querySelector(q){if(q.includes('select'))return this.children.find(e=>e.dataset.drawTool==='select');return null;},
  querySelectorAll(){return this.children.filter(e=>e.dataset.drawTool)},getContext:()=>ctx2d,getBoundingClientRect:()=>({left:0,top:0}),setPointerCapture(id){this.capture=id},hasPointerCapture(id){return this.capture===id},releasePointerCapture(){delete this.capture}
 };return n;};
 for(const name of ['chartSection','priceChartArea','clChartSettings','clChartCornerTools','chart'])nodes[name]=node();
 const rows=Array.from({length:100},(_,i)=>({time:i,close:95}));
 let currentMode=0;
 const chart={options:()=>({crosshair:{mode:currentMode}}),applyOptions(o){currentMode=o.crosshair.mode;},clearCrosshairPosition(){},priceScale:()=>({width:()=>65}),timeScale:()=>({coordinateToLogical:x=>x/3,timeToCoordinate:x=>x*3,subscribeVisibleLogicalRangeChange(){}})};
 const candle={coordinateToPrice:y=>300-y,priceToCoordinate:p=>300-p};
 const window={CryptolexuzChart:{chart,candle,getRows:()=>rows,getSelection:()=>({symbol:'BTC-USDT'})},addEventListener(k,f){events[k]=f}};
 const document={getElementById:id=>nodes[id],createElement:node,head:node(),readyState:'complete',addEventListener(){}};
 const writes=[];let time=0;
 vm.runInNewContext(source,{window,document,CLPanelPrefs:{getItem:()=>null,setItem(k,v){writes.push(JSON.parse(v));}},requestAnimationFrame:f=>queue.push(f),setTimeout:()=>1,clearTimeout:()=>{},performance:{now:()=>time}});
 window.CryptolexuzDrawings.open();
 const toolbar=nodes.chartSection.children.find(x=>x.className?.includes('cl-draw-toolbar'));
 const selectRisk=()=>toolbar.children.find(x=>x.dataset.drawTool==='risk').events.click();
 const canvas=nodes.clDrawingCanvas,plus=nodes.clDrawAimPlus;
 const event=(y,id=4)=>({clientX:120,clientY:y,button:0,pointerType:'touch',pointerId:id,isPrimary:true,preventDefault(){},stopPropagation(){}});
 const area=nodes.priceChartArea,normalChart=nodes.chart;
 const moving=(y,x=120)=>({touches:[{clientY:y,clientX:x}],cancelable:true,blocked:false,preventDefault(){this.blocked=true;},stopPropagation(){}});
 normalChart.events.pointerdown(event(242));const swipe=moving(265);normalChart.events.touchmove(swipe);normalChart.events.pointerup(event(265));
 assert.equal(swipe.blocked,false);assert.equal(plus.hidden,true);assert.equal(area.classList.values.has('cl-drawing-active'),false);
 normalChart.events.pointerdown(event(242));time+=250;const horizontal=moving(242,146);normalChart.events.touchmove(horizontal);normalChart.events.pointerup(event(242));
 assert.equal(horizontal.blocked,false);assert.equal(plus.hidden,true);
 normalChart.events.pointerdown(event(225));time+=250;const aiming=moving(242);normalChart.events.touchmove(aiming);normalChart.events.pointerup(event(242));
 assert.equal(aiming.blocked,true);assert.equal(currentMode,2);
 normalChart.events.pointerleave();
 const grip=nodes.clDrawAimGrip;
 assert.equal(grip.hidden,false);assert.equal(plus.hidden,false);
 assert.equal(nodes.clDrawAimBadge.hidden,false);
 assert.equal(nodes.clDrawAimPrice.textContent,"100");
 assert.equal(nodes.clDrawAimPercent.textContent,"+5.26%");
 grip.events.pointerdown(event(242));assert.equal(grip.capture,4);
 grip.events.pointermove(event(244));grip.events.pointerup(event(242));
 assert.equal(grip.capture,undefined);
 assert.equal(writes.length,0);assert.equal(plus.hidden,false);assert.equal(canvas.capture,undefined);plus.events.click();
 assert.equal(grip.hidden,true);assert.equal(currentMode,0);
 assert.equal(plus.hidden,true);
 canvas.events.pointerdown(event(247));canvas.events.pointerup(event(247));plus.events.click(); // Short target 95
 canvas.events.pointerdown(event(239));canvas.events.pointerup(event(239));plus.events.click(); // stop 103
 const box=writes.at(-1).at(-1);
 assert.deepEqual([box.type,box.a.price,box.b.price,box.stop.price],['risk',100,95,103]);
 assert.equal(area.classList.values.has('cl-drawing-active'),false);assert.equal(plus.hidden,true);
 selectRisk();
 canvas.events.pointerdown(event(250));canvas.events.pointercancel(event(250));
 assert.equal(area.classList.values.has('cl-drawing-active'),false);
 assert.equal(writes.length,1);assert.equal(canvas.capture,undefined);
 toolbar.children.find(x=>x.dataset.drawTool==='measure').events.click();
 canvas.events.pointerdown(event(242));canvas.events.pointerup(event(242));plus.events.click();
 assert.equal(writes.length,1);
 canvas.events.pointerdown(event(236));canvas.events.pointerup(event(236));plus.events.click();
 const measured=writes.at(-1).at(-1);
 assert.deepEqual([measured.type,measured.a.price,measured.b.price],['measure',100,106]);
 assert.equal(area.classList.values.has('cl-drawing-active'),false);
 for (const f of queue.splice(0))f();
});
