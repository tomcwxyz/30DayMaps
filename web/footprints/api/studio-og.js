"use strict";
const fs=require("node:fs/promises");
const {thumbnail}=require("./studio-thumbnail");
const {initWasm,Resvg}=require("@resvg/resvg-wasm");
let init, cached;
function compose(art){
  const cards=art.map((svg,i)=>{
    if(!svg)throw Error("Missing city art");
    const x=100+i*345;
    const nested=svg.replace(/^<svg[^>]*viewBox="([^"]+)"[^>]*>/,(_,box)=>'<svg x="'+x+'" y="50" width="310" height="438" viewBox="'+box+'">').replaceAll('id="art"','id="art'+i+'"').replaceAll('url(#art)','url(#art'+i+')');
    return '<rect x="'+(x-8)+'" y="42" width="326" height="454" fill="#fff"/> '+nested;
  }).join("");
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="#e6e9df"/>'+cards+'<text x="600" y="552" text-anchor="middle" font-family="Georgia,serif" font-size="38" fill="#243c34">Footprints Studio</text><text x="600" y="592" text-anchor="middle" font-family="Arial,sans-serif" font-size="20" fill="#305746">ART MADE OF PLACE</text></svg>';
}
async function render(){
  if(!init)init=fs.readFile(require.resolve("@resvg/resvg-wasm/index_bg.wasm")).then(bytes=>initWasm(bytes)).catch(e=>{init=null;throw e;});
  await init;
  const art=await Promise.all(["venice","paris","amsterdam"].map(thumbnail));
  const image=new Resvg(compose(art),{fitTo:{mode:"width",value:1200}}).render();
  return Buffer.from(image.asPng());
}
module.exports=async(req,res)=>{
  if(!["GET","HEAD"].includes(req.method)){res.setHeader("Allow","GET, HEAD");return res.status(405).end();}
  try{
    if(!cached)cached=render().catch(e=>{cached=null;throw e;});
    const png=await cached;
    res.setHeader("Content-Type","image/png");
    res.setHeader("Cache-Control","public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
    return res.status(200).end(req.method==="HEAD"?undefined:png);
  }catch(e){console.error("Studio social preview:",e.message);res.setHeader("Cache-Control","no-store");return res.status(503).end();}
};
module.exports.compose=compose;
module.exports.render=render;
