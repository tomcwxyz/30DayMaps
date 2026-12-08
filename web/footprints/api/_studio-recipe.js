"use strict";
// Studio recipes share the existing Footprints shop, prices and fulfilment.
const S=require("../lib/studio"),T=require("../lib/themes").themes;
const PAPERS=["A3","A2","A1"];
function validate(input){
  if(!input||typeof input!=="object")throw Error("Missing design");
  const number=(v,min,max,key,integer=false)=>{
    if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error("Invalid "+key);
    return v;
  };
  const choice=(v,values,key)=>{if(!values.includes(v))throw Error("Invalid "+key);return v;};
  const text=(v,max,key,required=false)=>{
    if(typeof v!=="string"||v.length>max||/[\u0000-\u001f\u007f]/.test(v)||(required&&!v.trim()))throw Error("Invalid "+key);
    return v.trim();
  };
  const r={v:1,kind:"studio",lat:number(input.lat,-80,80,"latitude"),lon:number(input.lon,-180,180,"longitude"),
    width_km:number(input.width_km,.5,20,"source area"),name:text(input.name,60,"place",true),title:text(input.title,60,"title",true),
    subtitle:text(input.subtitle||"",75,"subtitle"),paper:choice(input.paper,PAPERS,"paper size"),theme:choice(input.theme,Object.keys(T),"palette"),
    mode:choice(input.mode,S.MODES,"composition"),selection:choice(input.selection,["largest","balanced","random"],"selection"),
    scale:choice(input.scale,["normalised","relative"],"size weighting"),count:number(input.count,1,1500,"shape count",true),seed:number(input.seed,0,4294967295,"seed",true)};
  if(input.city!=null)r.city=text(input.city,40,"city template");
  if(typeof input.hash!=="string"||!/^[a-f0-9]{64}$/.test(input.hash))throw Error("Missing artwork fingerprint");
  r.hash=input.hash;
  return r;
}
function orderRecipe(r){
  // Snapshot is immutable and already contains all geometry and text. Keep Stripe metadata small.
  const out={v:1,kind:"studio",name:r.name,title:r.title,subtitle:r.subtitle,paper:r.paper,theme:r.theme,mode:r.mode,width_km:r.width_km,hash:r.hash};
  if(JSON.stringify(out).length>500)throw Error("Please shorten the title or subtitle");
  return out;
}
module.exports={validate,orderRecipe,PAPERS};
