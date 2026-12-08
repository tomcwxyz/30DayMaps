"use strict";
// Real Studio artwork, generated from the prepared city packs. No live tile calls or payments.
const fs=require("node:fs/promises"),path=require("node:path");
const P=require("../lib/studio-presets");
const {artwork}=require("./studio-checkout");
const cityDir=path.join(__dirname,"../cities");
async function thumbnail(slug){
  if(typeof slug!=="string"||! /^[a-z0-9-]+$/.test(slug))return null;
  const {cities}=JSON.parse(await fs.readFile(path.join(cityDir,"index.json"),"utf8"));
  const city=cities.find(c=>c.slug===slug);
  return city?artwork(P.forCity(city)):null;
}
module.exports=async(req,res)=>{
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).end();}
  try{
    const slug=new URL(req.url,"http://local").searchParams.get("city");
    const svg=await thumbnail(slug);
    if(!svg){res.setHeader("Cache-Control","no-store");return res.status(404).end();}
    res.setHeader("Content-Type","image/svg+xml; charset=utf-8");
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Cache-Control","public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400");
    return res.status(200).end(svg);
  }catch(e){res.setHeader("Cache-Control","no-store");return res.status(503).end();}
};
module.exports.thumbnail=thumbnail;
