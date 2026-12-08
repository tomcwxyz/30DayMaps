"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),zlib=require("node:zlib"),crypto=require("node:crypto");
const {loadShop}=require("./_shop"),{makeCheckout}=require("../../shop/checkout");
const {validate,orderRecipe}=require("./_studio-recipe");
const S=require("../lib/studio"),FD=require("../lib/footprints-data"),T=require("../lib/themes").themes;
const cityDir=path.join(__dirname,"../cities");
const digest=svg=>crypto.createHash("sha256").update(svg,"utf8").digest("hex");
function enabled(env=process.env){
  return env.STUDIO_CHECKOUT_ENABLED==="1" && env.VERCEL_ENV==="production" && Boolean(env.BLOB_READ_WRITE_TOKEN||env.BLOB_STORE_ID);
}
async function artwork(r){
  const width=r.width_km*1000;
  let data;
  if(r.city){
    const index=JSON.parse(await fs.readFile(path.join(cityDir,"index.json"),"utf8"));
    const city=index.cities.find(c=>c.slug===r.city);
    if(!city||r.lat!==city.lat||r.lon!==city.lon||width>city.w||width>city.h)throw Error("Invalid prepared city");
    data=FD.decodePack(zlib.gunzipSync(await fs.readFile(path.join(cityDir,city.slug+".fpk.gz"))));
  }else{
    data=await FD.buildFromTiles(r.lat,r.lon,width,width,{headers:{"User-Agent":"30DayMaps-footprints-studio/1.0"}});
  }
  const c=S.collect(data.rings,{width,height:width,lat:r.lat,lon:r.lon,tileZoom:FD.TILE_Z});
  if(!c.shapes.length)throw Error("No complete footprints found");
  return S.svg(c.shapes,{theme:T[r.theme],title:r.title,subtitle:r.subtitle,mode:r.mode,count:r.count,seed:r.seed,
    scale:r.scale,selection:r.selection,paper:r.paper,credit:FD.CREDIT}).svg;
}
async function snapshot(r,svg){
  if(digest(svg)!==r.hash)throw Error("The source artwork has changed. Collect buildings again before ordering.");
  if(Buffer.byteLength(svg)>3*1024*1024)throw Error("Artwork is too complex; reduce the number of shapes.");
  // Only server-generated artwork enters private storage. Client-supplied SVG is never accepted.
  const blob=require("@vercel/blob");
  const pathname="studio/v1/"+r.hash+".svg";
  try{await blob.put(pathname,svg,{access:"private",addRandomSuffix:false,allowOverwrite:false,contentType:"image/svg+xml"});}
  catch(e){
    // Content-addressed deduplication: only accept existing content after checking its bytes.
    const got=await blob.get(pathname,{access:"private"});
    if(!got||!got.stream||digest(await new Response(got.stream).text())!==r.hash)throw e;
  }
}
function handler(deps={}){
  return async(req,res)=>{
    if(req.method!=="POST"){res.setHeader("Allow","POST");return res.status(405).json({error:"Use POST"});}
    const shop=(deps.loadShop||loadShop)();
    if(!shop.open||!(deps.enabled||enabled)())return res.status(503).json({error:"Studio ordering is not open yet."});
    let r,recipe,body;
    try{
      body=typeof req.body==="string"?JSON.parse(req.body):req.body;
      r=validate(body?.recipe);recipe=orderRecipe(r);
      if(!["print","digital"].includes(body.product))throw Error("Choose a printed copy or digital file");
      if(body.product==="print"&&!shop.sizes[r.paper])throw Error("This print size is not for sale");
      if(body.product==="digital"&&!shop.digital)throw Error("Digital files are not for sale");
    }catch(e){return res.status(400).json({error:e.message});}
    try{
      const svg=await (deps.artwork||artwork)(r);
      if(digest(svg)!==r.hash)return res.status(409).json({error:"The source artwork has changed. Collect buildings again before ordering."});
      await (deps.snapshot||snapshot)(r,svg);
    }catch(e){return res.status(502).json({error:"Could not prepare the artwork for printing. Please try again or reduce the area."});}
    return makeCheckout({
      loadShop:()=>shop,cancelPath:"/studio.html",order:()=>({recipe,place:r.name,paper:r.paper}),
      printName:x=>"Footprints Studio print: "+x.title,
      printDescription:(x,size)=>size.label+" · "+S.MODENAME[x.mode]+" · "+x.name,
      digitalName:x=>"Footprints Studio digital print: "+x.title,
      digitalDescription:x=>"High-resolution PNG and vector PDF, by email · "+x.name
    })(req,res);
  };
}
module.exports=handler();
module.exports.handler=handler;
module.exports.enabled=enabled;
module.exports.artwork=artwork;
module.exports.digest=digest;
