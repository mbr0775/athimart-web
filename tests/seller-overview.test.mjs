import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const compiled = ts.transpileModule(fs.readFileSync("lib/orders/seller-overview.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function overview({ products = [], orders = [], error = "", denied = false } = {}) {
  const module = {exports: {}};
  let queries = 0;
  const client = {from(table) {
    queries++;
    assert.equal(table, "products");
    const query = {select() {return query;}, eq(column,id) {
      assert.equal(column,"vendor_id"); assert.equal(id,"verified-seller"); return query;
    }, order() {return query;}, async range(start,end) {return {data: products.slice(start,end+1), error: null};}};
    return query;
  }};
  vm.runInNewContext(compiled, {module, exports: module.exports, Map, Number, Boolean,
    require(name) {
      if (name === "server-only") return {};
      if (name === "react") return {cache: fn=>fn};
      if (name.includes("auth/seller")) return {getCurrentSeller: async()=>{if(denied) throw new Error("Access denied"); return {user:{id:"verified-seller"}};}};
      if (name.includes("supabase/server")) return {createClient: async()=>client};
      if (name.includes("seller-order-service")) return {getSellerInbox: async(_,page)=>({error, inbox:error?null:{orders:orders.slice((page-1)*20,page*20),total:orders.length}})};
      throw new Error(name);
    }});
  return {load:module.exports.getSellerOverview, queries:()=>queries};
}
const order = (status, quantity, amount, currency="LKR") => ({order_status:status,currency_code:currency,seller_order_lines:[{quantity,line_total:amount}]});

test("seller stock and delivered sales are distinct; cancelled and refunded units are not sold", async()=>{
  const data = await overview({products:[{id:"a",stock:3,is_active:true},{id:"b",stock:0,is_active:false}],
    orders:[order("delivered",2,"150"),order("completed",1,20,"USD"),order("cancelled",10,500),order("refunded",4,100),order("pending",7,99)]}).load();
  assert.equal(data.stockUnits,3); assert.equal(data.lowStock,1); assert.equal(data.outOfStock,1);
  assert.equal(data.ordersReceived,5); assert.equal(data.unitsSold,3);
  assert.deepEqual(JSON.parse(JSON.stringify(data.earnings)),[{currency:"LKR",amount:150},{currency:"USD",amount:20}]);
  assert.equal(data.complete,true);
});
test("an order service failure is unavailable, never a fabricated zero sales figure", async()=>{
  const data=await overview({products:[{stock:8}],error:"Inbox unavailable"}).load();
  assert.equal(data.stockUnits,8); assert.equal(data.unitsSold,null); assert.equal(data.ordersReceived,null);
  assert.equal(data.orderError,"Inbox unavailable");
});
test("order history is paged beyond the first twenty orders",async()=>{
  const data=await overview({orders:Array.from({length:42},()=>order("delivered",1,10))}).load();
  assert.equal(data.unitsSold,42); assert.equal(data.earnings[0].amount,420); assert.equal(data.complete,true);
});
test("missing price remains disclosed while delivered units still count",async()=>{
  const data=await overview({orders:[order("delivered",2,null)]}).load();
  assert.equal(data.unitsSold,2); assert.equal(data.hasUnpricedDeliveredItems,true); assert.equal(data.earnings.length,0);
});
test("seller verification happens before inventory queries",async()=>{
  const run=overview({denied:true}); await assert.rejects(run.load,/Access denied/); assert.equal(run.queries(),0);
});
