"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {handler,digest,artwork,enabled}=require("../api/studio-checkout"),{validate,orderRecipe}=require("../api/_studio-recipe");
const base={lat:41.393,lon:2.165,width_km:6,name:"Barcelona",title:"Barcelona",subtitle:"",paper:"A1",theme:"garden",mode:"collection",selection:"largest",scale:"normalised",count:200,seed:1,city:"barcelona",hash:"a".repeat(64)};
const shop={open:true,currency:"gbp",countries:["GB"],sizes:{A1:{price:3500,label:"A1 print"}},shipping:{price:0,label:"Free UK delivery"},digital:{price:500},note:"",digitalNote:""};
const res=()=>{const r={};r.status=c=>(r.code=c,r);r.json=b=>(r.body=b,r);r.setHeader=()=>{};return r;};
test("Studio is not open on previews or without deliberate activation",()=>{
  assert.equal(enabled({STUDIO_CHECKOUT_ENABLED:"1",VERCEL_ENV:"preview",BLOB_STORE_ID:"x"}),false);
  assert.equal(enabled({VERCEL_ENV:"production",BLOB_STORE_ID:"x"}),false);
  assert.equal(enabled({STUDIO_CHECKOUT_ENABLED:"1",VERCEL_ENV:"production",BLOB_STORE_ID:"x"}),true);
});
test("validates bounded artwork recipes and excludes arbitrary SVG and prices",()=>{
  const r=validate({...base,svg:"<script>",price:1});
  assert.equal(r.svg,undefined);assert.equal(r.price,undefined);
  assert.throws(()=>validate({...base,count:1501}));
  assert.throws(()=>validate({...base,hash:"../x"}));
  assert.throws(()=>validate({...base,mode:"map"}));
  assert.equal(orderRecipe(r).kind,"studio");assert.ok(JSON.stringify(orderRecipe(r)).length<=500);
});
test("regenerates actual Barcelona art reproducibly from the city pack",async()=>{
  const r=validate(base),a=await artwork(r),b=await artwork(r);
  assert.equal(digest(a),digest(b));
  assert.match(a,/Barcelona/);assert.match(a,/594mm/);
  await assert.rejects(()=>artwork({...r,city:"../barcelona"}));
});
test("mismatched art never reaches Stripe or snapshot storage",async()=>{
  const r=res();
  await handler({loadShop:()=>shop,enabled:()=>true,artwork:async()=>"<svg/>",snapshot:async()=>assert.fail("must not store")})({method:"POST",body:{recipe:base,product:"print"},headers:{host:"shop.example"}},r);
  assert.equal(r.code,409);
});
test("verified art uses existing Stripe price and tagged recipe for both products",async()=>{
  const svg="<svg/>",hash=digest(svg),calls=[],old=global.fetch;
  global.fetch=async(url,opts)=>{calls.push(Object.fromEntries(opts.body));return {ok:true,json:async()=>({url:"https://checkout.stripe.test/x"})};};
  try{
    for(const product of ["print","digital"]){
      const r=res();let saved=false;
      await handler({loadShop:()=>shop,enabled:()=>true,artwork:async()=>svg,snapshot:async(a,b)=>{assert.equal(a.hash,hash);assert.equal(b,svg);saved=true;}})({method:"POST",body:{recipe:{...base,hash,price:1},product},headers:{host:"shop.example"}},r);
      assert.equal(r.code,200);assert.ok(saved);
      const p=calls.at(-1),recipe=JSON.parse(p["metadata[recipe]"]);
      assert.equal(recipe.kind,"studio");assert.equal(recipe.hash,hash);assert.equal(p["line_items[0][price_data][unit_amount]"],product==="print"?"3500":"500");
      assert.match(p.cancel_url,/studio.html$/);
      assert.equal(Boolean(p["shipping_address_collection[allowed_countries][0]"]),product==="print");
    }
  }finally{global.fetch=old;}
});
