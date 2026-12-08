"use strict";
const {loadShop}=require("./_shop"),{enabled}=require("./studio-checkout"),{PAPERS}=require("./_studio-recipe");
module.exports=(req,res)=>{
  const s=loadShop();
  res.setHeader("Cache-Control","no-store");
  return res.status(200).json({open:s.open&&enabled(),currency:s.currency,sizes:Object.fromEntries(Object.entries(s.sizes).filter(([p])=>PAPERS.includes(p))),shipping:s.shipping,digital:s.digital});
};
