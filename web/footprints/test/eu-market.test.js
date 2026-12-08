"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { shopFrom, printMarket } = require("../../shop/shop");
const { makeCheckout } = require("../../shop/checkout");
const cfg = {
  currency:"gbp", countries:["GB"], sizes:{A4:{price:2200,label:"A4",prodigi_sku:"GLOBAL-FAP-A4"}, A3:{price:2600,label:"A3",prodigi_sku:"GLOBAL-FAP-A3"}},
  shipping:{label:"Free UK delivery",price:0}, digital:{price:500},
  eu:{enabled:true,countries:["FR","DE"],prices_by_country:{FR:{A4:2900},DE:{A4:3600,A3:3900}},shipping:{label:"EU delivery",price:400}}
};
const env = {STRIPE_SECRET_KEY:"test"};
test("EU is opt-in and only configured sizes and destinations are sold",()=>{
  assert.equal(shopFrom({...cfg,eu:{...cfg.eu,enabled:false}},env).eu,null);
  assert.equal(shopFrom({...cfg,eu:{...cfg.eu,countries:["US"]}},env).eu,null);
  assert.equal(shopFrom({...cfg,eu:{...cfg.eu,shipping:{label:"EU",price:null}}},env).eu,null);
  const s=shopFrom(cfg,env);
  assert.equal(printMarket(s,"GB").sizes.A4.price,2200);
  assert.equal(printMarket(s,"FR").sizes.A4.price,2900);
  assert.equal(printMarket(s,"FR").sizes.A3,undefined);
  assert.equal(printMarket(s,"DE").sizes.A4.price,3600);
  assert.equal(printMarket(s,"DE").sizes.A3.price,3900);
  assert.equal(shopFrom({...cfg,eu:{...cfg.eu,prices_by_country:{}}},env).eu,null);
  assert.equal(printMarket(s,"FR").currency,"eur");
  assert.deepEqual(printMarket(s,"FR").countries,["FR"]);
  assert.equal(printMarket(s,"ES"),null);
  assert.equal(printMarket(s,["FR"]),null);
});
test("shared checkout pins currency, price and shipping country; digital stays GBP",async()=>{
  const before=global.fetch;
  const calls=[];
  global.fetch=async (url,opt)=>{calls.push(Object.fromEntries(opt.body));return {ok:true,json:async()=>({url:"https://example.test"})}};
  try {
    const handler=makeCheckout({loadShop:()=>shopFrom(cfg,env),order:b=>({recipe:b.recipe,paper:b.recipe.paper,place:"Test"}),printName:()=>"Print",printDescription:()=>"Print",digitalName:()=>"File",digitalDescription:()=>"File"});
    async function call(country,product="print",paper="A4"){
      const res={code:0,status(n){this.code=n;return this},json(v){this.body=v;return this},setHeader(){}};
      await handler({method:"POST",headers:{host:"example.test"},body:{recipe:{paper},product,country,price:1,currency:"usd"}},res);
      return res.code;
    }
    assert.equal(await call("FR"),200);
    assert.equal(calls[0]["line_items[0][price_data][currency]"],"eur");
    assert.equal(calls[0]["line_items[0][price_data][unit_amount]"],"2900");
    assert.equal(calls[0]["shipping_address_collection[allowed_countries][0]"],"FR");
    assert.equal(calls[0]["shipping_options[0][shipping_rate_data][fixed_amount][amount]"],"400");
    assert.equal(await call("FR","print","A3"),400);
    assert.equal(await call("US"),400);
    assert.equal(await call(undefined),200);
    assert.equal(calls[1]["line_items[0][price_data][currency]"],"gbp");
    assert.equal(await call("FR","digital"),200);
    assert.equal(calls[2]["line_items[0][price_data][currency]"],"gbp");
    assert.equal(calls[2]["line_items[0][price_data][unit_amount]"],"500");
    assert.equal(calls[2]["shipping_address_collection[allowed_countries][0]"],undefined);
  } finally {global.fetch=before;}
});
