"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {thumbnail}=require("../api/studio-thumbnail"),{artwork}=require("../api/studio-checkout");
const P=require("../lib/studio-presets"),S=require("../lib/studio");
const {cities}=JSON.parse(fs.readFileSync(path.join(__dirname,"../cities/index.json"),"utf8"));
test("each prepared city has a valid Studio composition preset",()=>{
  const modes=new Set();
  for(const city of cities){
    const r=P.forCity(city);assert.ok(S.MODES.includes(r.mode));assert.equal(r.city,city.slug);assert.equal(r.selection,"largest");modes.add(r.mode);
  }
  assert.equal(modes.size,5);
});
test("Barcelona thumbnail is the exact composition opened in Studio",async()=>{
  const city=cities.find(c=>c.slug==="barcelona"),r=P.forCity(city);
  const svg=await thumbnail(city.slug);
  assert.equal(svg,await artwork(r));assert.match(svg,/Barcelona/);assert.match(svg,/fill-rule="evenodd"/);
  assert.equal(await thumbnail("../barcelona"),null);assert.equal(await thumbnail("not-a-city"),null);
});
