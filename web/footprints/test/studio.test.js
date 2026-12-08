"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const S=require("../lib/studio"),{themes}=require("../lib/themes");
const square=(x,y,w,h)=>[[x,y],[x,y+h],[x+w,y+h],[x+w,y]];
const rings=[square(-150,-120,20,10),square(-50,-30,35,28),[[ -40,-20],[-30,-20],[-30,-10],[-40,-10]],square(100,100,50,70),square(490,0,20,20)];
test("collects intact shapes, retains holes and drops clipped buildings",()=>{
  const c=S.collect(rings,{width:1000});
  assert.equal(c.shapes.length,3);assert.equal(c.excluded,1);
  const h=c.shapes.find(s=>s.paths.length===2);
  assert.equal(h.area,35*28-100);
  assert.equal(h.paths.length,2);
  assert.match(S.pathData(h.paths),/Z M/);
});
test("all compositions use real shapes and are deterministic",()=>{
  const {shapes}=S.collect(rings,{width:1000});
  for(const mode of S.MODES){
    const a=S.compose(shapes,{mode,count:25,seed:12}),b=S.compose(shapes,{mode,count:25,seed:12});
    assert.deepEqual(a,b);
    assert.ok(a.items.length>0);
    for(const i of a.items){assert.ok(shapes.includes(i.shape));assert.ok(i.scale>0);}
  }
  assert.equal(S.compose(shapes,{mode:"pattern",count:25}).items.length,25);
  assert.equal(S.compose(shapes,{mode:"collection",count:25}).items.length,3);
});
test("source order does not change the collection",()=>{
  const a=S.collect([rings[0],rings[3]],{width:1000}),b=S.collect([rings[3],rings[0]],{width:1000});
  assert.deepEqual(a,b);
});
test("SVG artwork has physical dimensions, preserves courtyard holes and escapes user text",()=>{
  const {shapes}=S.collect(rings,{width:1000});
  for(const mode of S.MODES){
    const a=S.svg(shapes,{theme:themes.holly,mode,count:25,title:'<script>&"',paper:"A1",credit:"© OpenStreetMap"});
    assert.match(a.svg,/width="594mm" height="841mm"/);
    assert.match(a.svg,/fill-rule="evenodd"/);
    assert.match(a.svg,/&lt;script&gt;&amp;&quot;/);
    assert.doesNotMatch(a.svg,/<script>/);
    assert.match(a.svg,/OpenStreetMap/);
  }
});

test("largest selection ranks all candidates by true footprint area before applying count",()=>{
  const {shapes}=S.collect(rings,{width:1000});
  const ranked=shapes.slice().sort((a,b)=>b.area-a.area);
  assert.deepEqual(S.select(shapes,2,1),ranked.slice(0,2));
  assert.deepEqual(S.select(shapes,2,99),ranked.slice(0,2));
  assert.deepEqual(S.select(shapes,2,1,"balanced").slice(0,1),ranked.slice(0,1));
  assert.equal(S.select(shapes,2,1,"random").length,2);
  assert.deepEqual(S.compose(shapes,{count:2}).items.map(i=>i.shape.area).sort((a,b)=>b-a),ranked.slice(0,2).map(s=>s.area));
});
test("Barcelona prepared city: select top 200 full footprints across a 6 km square",()=>{
  const fs=require("node:fs"), zlib=require("node:zlib"), path=require("node:path");
  const FD=require("../lib/footprints-data");
  const city=JSON.parse(fs.readFileSync(path.join(__dirname,"../cities/index.json"),"utf8")).cities.find(c=>c.slug==="barcelona");
  const data=FD.decodePack(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,"../cities/barcelona.fpk.gz"))));
  const {shapes,excluded}=S.collect(data.rings,{width:6000,height:6000,lat:city.lat,lon:city.lon,tileZoom:FD.TILE_Z});
  assert.ok(shapes.length>200);
  const top=S.select(shapes,200,1),random=S.select(shapes,200,1,"random");
  const total=ss=>ss.reduce((a,s)=>a+s.area,0);
  assert.equal(top.length,200);
  assert.ok(total(top)>total(random));
  assert.ok(top.every((s,i)=>i===0||s.area<=top[i-1].area));
  const unchosen=shapes.filter(s=>!top.includes(s));
  assert.ok(unchosen.every(s=>s.area<=top[199].area));
  const result=S.svg(shapes,{theme:themes.garden,title:"Barcelona",mode:"collection",count:200,selection:"largest"});
  assert.equal(result.shown,200);
  console.log("Barcelona actual pack: "+JSON.stringify({complete:shapes.length,excluded,largestM2:Math.round(top[0].area),cutoffM2:Math.round(top[199].area),topMeanM2:Math.round(total(top)/200),randomMeanM2:Math.round(total(random)/200)}));
});
