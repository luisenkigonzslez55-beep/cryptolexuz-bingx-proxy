import test from "node:test";
import assert from "node:assert/strict";
import {createHeatmapHandler,normalizeHeatmap} from "../bingx-liquidation.js";
const payload=symbol=>({symbol,interval:"1d",intensityUnit:"modelIntensity",timeAxis:[1700000000000,1700003600000],priceAxis:["10","11"],points:[[0,0,"2"]],klines:[],maxIntensity:"2",updateTime:1700003600000});
test("normalizes only the requested symbol",()=>{
  assert.equal(normalizeHeatmap(payload("ETH-USDT"),"1d","ETH-USDT").symbol,"ETH-USDT");
  assert.throws(()=>normalizeHeatmap(payload("BTC-USDT"),"1d","ETH-USDT"));
});
test("lists supported pairs, serves ETH and rejects unsupported and invalid pairs",async()=>{
  let time=1700000000000, calls=[];
  const handler=createHeatmapHandler({env:{BINGX_HEATMAP_API_KEY:"test",BINGX_HEATMAP_API_SECRET:"test"},
    now:()=>time,sleep:async ms=>{time+=ms},fetcher:async url=>{
      const u=new URL(url);calls.push(u);
      return {ok:true,json:async()=>({code:0,data:u.pathname.endsWith("chartSymbols")?
        [{symbol:"ETH-USDT",chartSupport:{liquidationHeatmap:true}},{symbol:"SOL-USDT",chartSupport:{liquidationHeatmap:false}}]:
        payload(u.searchParams.get("symbol"))})};
    }});
  async function run(path,query){let code=200,body;const res={set(){},status(c){code=c;return this},json(b){body=b;return this}};await handler({path,query},res);return {code,body}}
  assert.deepEqual((await run("/symbols",{})).body.symbols,["ETH-USDT"]);
  assert.equal((await run("/",{symbol:"ETH-USDT",interval:"1d"})).body.symbol,"ETH-USDT");
  assert.equal((await run("/",{symbol:"SOL-USDT"})).code,404);
  assert.equal((await run("/",{symbol:"../../"})).code,400);
  assert.equal(calls.length,2);
});
