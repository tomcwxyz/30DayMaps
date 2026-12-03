"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { shopFrom } = require("../../shop/shop");
const { makeCheckout } = require("../../shop/checkout");

const raw = {
  currency: "gbp", countries: ["GB"], shipping: {label:"Free UK delivery",price:0},
  sizes: {A3:{label:"A3 unframed",price:2600,prodigi_sku:"FAP"}},
  digital:{price:500},
  frames:{enabled:true,colours:["black","natural","white"],sizes:{A3:{label:"A3 framed",price:5500,prodigi_sku:"CFP"}}},
  eu:{enabled:true,currency:"eur",countries:["DE","FR"],shipping:{label:"EU delivery",price:600},sizes:{A3:3200},frame_prices:{A3:6500}}
};
test("launch gates hide new products without changing existing prices", () => {
  const c=shopFrom({...raw,frames:{...raw.frames,enabled:false},eu:{...raw.eu,enabled:false}}, {STRIPE_SECRET_KEY:"test"});
  assert.equal(c.sizes.A3.price,2600);
  assert.deepEqual(c.frames,{});
  assert.equal(c.eu,null);
});
test("EU cannot open without verified shipping prices and destinations", () => {
  assert.equal(shopFrom({...raw,eu:{...raw.eu,countries:[]}}, {STRIPE_SECRET_KEY:"test"}).eu,null);
  assert.equal(shopFrom({...raw,eu:{...raw.eu,shipping:{price:null}}}, {STRIPE_SECRET_KEY:"test"}).eu,null);
});
test("separate UK and EU prices; no supplier SKU exposed", () => {
  const c=shopFrom(raw,{STRIPE_SECRET_KEY:"test"});
  assert.equal(c.frames.A3.price,5500);
  assert.equal(c.eu.frames.A3.price,6500);
  assert.equal(c.eu.sizes.A3.price,3200);
  assert.equal(c.eu.currency,"eur");
  assert.equal(c.frames.A3.prodigi_sku,undefined);
});
test("checkout validates the variant and charges server-set EU prices", async t => {
  const shop=shopFrom(raw,{STRIPE_SECRET_KEY:"test"});
  const handler=makeCheckout({shop:"peaks",loadShop:()=>shop,order:()=>({recipe:{paper:"A3"},paper:"A3",place:"Dale Head"}),printName:()=>"Print",printDescription:(r,s)=>s.label});
  let params, code, body;
  const original=global.fetch;
  global.fetch=async (url,options)=>{params=options.body;return {ok:true,json:async()=>({url:"https://example.com/checkout"})}};
  t.after(()=>{global.fetch=original});
  const res={status(v){code=v;return this},json(v){body=v;return this},setHeader(){}};
  await handler({method:"POST",headers:{host:"example.com"},body:{product:"print",region:"eu",frame:"natural",price:1}},res);
  assert.equal(code,200);
  assert.equal(params.get("line_items[0][price_data][unit_amount]"),"6500");
  assert.equal(params.get("line_items[0][price_data][currency]"),"eur");
  assert.equal(params.get("shipping_options[0][shipping_rate_data][fixed_amount][amount]"),"600");
  assert.equal(params.get("shipping_address_collection[allowed_countries][0]"),"DE");
  assert.equal(params.get("metadata[frame]"),"natural");
  assert.equal(params.get("payment_intent_data[metadata][frame]"),"natural");
  params=null;
  await handler({method:"POST",headers:{host:"example.com"},body:{product:"print",region:"eu",frame:"gold"}},res);
  assert.equal(code,400);
  assert.equal(params,null);
  await handler({method:"POST",headers:{host:"example.com"},body:{product:"digital",region:"eu"}},res);
  assert.equal(code,400);
});

test("shared PrintShrimp configuration gates both shops and never enables EU frames", () => {
  const shared = require("../../shop/frames.json");
  assert.equal(shared.enabled,false);
  const c=shopFrom({...raw,frames:{...shared,enabled:true}}, {STRIPE_SECRET_KEY:"test"});
  assert.equal(c.frames.A3.price,4900);
  assert.equal(c.frameProvider,"printshrimp");
  assert.equal(c.eu.frames.A3,undefined);
  assert.equal(c.frames.A3.printshrimp_size,undefined);
});
test("both storefronts pin the supplier and ignore browser-supplied prices", async t => {
  const shared=require("../../shop/frames.json");
  const shop=shopFrom({...raw,frames:{...shared,enabled:true}}, {STRIPE_SECRET_KEY:"test"});
  const original=global.fetch; let params, code;
  global.fetch=async (url,opts)=>{params=opts.body;return {ok:true,json:async()=>({url:"https://example.com/checkout"})}};
  t.after(()=>{global.fetch=original});
  const res={status(v){code=v;return this},json(){return this},setHeader(){}};
  for(const name of ["peaks", undefined]){
    const handle=makeCheckout({shop:name,loadShop:()=>shop,order:()=>({recipe:{paper:"A3"},paper:"A3",place:"Test"}),printName:()=>"Print",printDescription:(r,s)=>s.label});
    await handle({method:"POST",headers:{host:"example.com"},body:{product:"print",frame:"natural",price:1,fulfilment_provider:"prodigi"}},res);
    assert.equal(code,200);
    assert.equal(params.get("metadata[fulfilment_provider]"),"printshrimp");
    assert.equal(params.get("payment_intent_data[metadata][fulfilment_provider]"),"printshrimp");
    assert.equal(params.get("line_items[0][price_data][unit_amount]"),"4900");
    await handle({method:"POST",headers:{host:"example.com"},body:{product:"print",frame:"natural",region:"eu"}},res);
    assert.equal(code,400);
    await handle({method:"POST",headers:{host:"example.com"},body:{product:"print"}},res);
    assert.equal(code,200);
    assert.equal(params.get("metadata[fulfilment_provider]"),null);
    assert.equal(params.get("line_items[0][price_data][unit_amount]"),"2600");
  }
});
