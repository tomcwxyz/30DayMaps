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
