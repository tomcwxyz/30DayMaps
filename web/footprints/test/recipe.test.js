// node --test web/footprints/test
"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { validateRecipe } = require("../api/_recipe");

const good = { lat: 54.97383333, lon: -1.6132, name: "Newcastle", title: "Home", subtitle: "Where\nwe met",
  kicker: "", paper: "A3", orient: "landscape", width_km: 4.53, theme: "night", source: "os", price: 1 };

test("cleans and rounds a good design", () => {
  const r = validateRecipe(good);
  assert.deepStrictEqual(r, { v: 1, lat: 54.97383, lon: -1.6132, name: "Newcastle", title: "Home",
    subtitle: "Where we met", kicker: "", paper: "A3", orient: "landscape", width_km: 4.5, theme: "night", source: "osm" });
});
test("ignores anything extra the browser sends, like a price", () => {
  assert.ok(!("price" in validateRecipe(good)));
});
for (const [what, change] of [["bad paper", { paper: "A0" }], ["bad theme", { theme: "neon" }],
  ["no title", { title: "  " }], ["long title", { title: "x".repeat(61) }],
  ["long subtitle", { subtitle: "x".repeat(141) }], ["wide", { width_km: 25 }], ["lat", { lat: "north" }],
  ["object text", { title: { a: 1 } }]]) {
  test(`refuses ${what}`, () => assert.throws(() => validateRecipe({ ...good, ...change })));
}
test("worst case still fits Stripe's 500 character metadata", () => {
  const r = validateRecipe({ ...good, name: "n".repeat(60), title: "t".repeat(60), subtitle: "s".repeat(140), kicker: "k".repeat(40) });
  assert.ok(JSON.stringify(r).length <= 500);
});

test("district orders preserve official code, outline and wider map extent", () => {
  const r = validateRecipe({...good, name: "Bradford District", paper: "A1", boundary: "E08000032", width_km: 34.5, outline: true});
  assert.equal(r.boundary, "E08000032"); assert.equal(r.width_km, 34.5); assert.equal(r.outline, true);
  assert.throws(() => validateRecipe({...good, boundary: "invalid", width_km: 30}));
  assert.throws(() => validateRecipe({...good, boundary: "E08000032", width_km: 46}));
});
test("district fitting retains every polygon and scales for portrait or landscape", () => {
  const B = require("../lib/boundaries");
  const D = require("../lib/footprints-data");
  const geometry = {type:"MultiPolygon",coordinates:[[[[-2,53.8],[-1.8,53.8],[-1.8,53.9],[-2,53.9],[-2,53.8]]],[[[-1.75,53.9],[-1.74,53.9],[-1.74,53.91],[-1.75,53.9]]]]};
  const c = B.centre(geometry), rings = B.rings(geometry,c.lat,c.lon,D.offsetMetres);
  assert.equal(rings.length,2);
  for (const aspect of [.6,1.3]) {
    const w = B.fitWidth(rings,aspect)*1000;
    for (const ring of rings) for (const [x,y] of ring) {
      assert.ok(Math.abs(x)<w/2); assert.ok(Math.abs(y)<w*aspect/2);
    }
  }
});

test("district tiles skip empty space even when the print rectangle exceeds the city limit", async () => {
  const D = require("../lib/footprints-data");
  const lat = 53.85, lon = -1.88;
  const ring = [[-18000,-18000],[18000,18000],[18000,19000],[-18000,-17000],[-18000,-18000]];
  const range = D.tileRange(D.boxAround(lat, lon, 42000, 42000));
  assert.ok((range.x1-range.x0+1)*(range.y1-range.y0+1) > D.MAX_TILES);
  const tiles = D.districtTiles(lat,lon,[ring]);
  assert.ok(tiles.length > 0 && tiles.length < 200);
  assert.equal(new Set(tiles.map(t=>t.join("/"))).size,tiles.length);
  let requests=0;
  const result = await D.buildFromTiles(lat,lon,42000,42000,{
    boundaryRings:[ring], template:"https://example.invalid/{z}/{x}/{y}",
    fetch:async()=>{requests++;return {status:404};}
  });
  assert.equal(requests,tiles.length);
  assert.equal(result.rings.length,0);
  await assert.rejects(D.buildFromTiles(lat,lon,42000,42000,{
    template:"https://example.invalid/{z}/{x}/{y}",fetch:async()=>{throw Error("must not fetch");}
  }),/area is too big/);
});

test("new colours and context survive checkout, older recipes stay clipped",()=>{
  const T = require("../lib/themes");
  assert.equal(Object.keys(T.themes).length,26);
  assert.deepStrictEqual([T.band(74),T.band(75),T.band(249),T.band(250)],[0,1,1,2]);
  for(const theme of Object.keys(T.themes)){
    const r=validateRecipe({...good,theme,boundary:"E08000032",context:true,outline:true,width_km:32});
    assert.equal(r.theme,theme); assert.equal(r.context,true);
  }
  assert.ok(!("context" in validateRecipe({...good,context:true})));
  assert.ok(!("context" in validateRecipe({...good,boundary:"E08000032"})));
});
test("district context requests surrounding full-resolution tiles beyond the old limit",async()=>{
  const D=require("../lib/footprints-data");
  const lat=53.85,lon=-1.88,ring=[[-1000,-1000],[1000,-1000],[1000,1000],[-1000,1000],[-1000,-1000]];
  let requests=0;
  await D.buildFromTiles(lat,lon,40000,40000,{
    boundaryRings:[ring],context:true,template:"https://example.invalid/{z}/{x}/{y}",
    fetch:async()=>{requests++;return {status:404};}
  });
  assert.ok(requests>600 && requests<=1600);
});

test("seasonal gingerbread palettes remain selectable and checkout-safe",()=>{
  const {themes}=require("../lib/themes");
  assert.deepStrictEqual(themes.gingerbread.bands,["#C99157","#B77943","#8D512D"]);
  assert.equal(themes.icing.bg,"#8D512D");
  assert.equal(themes.icing.ink,"#FFFCF5");
  for(const theme of ["gingerbread","icing"]){
    assert.equal(themes[theme].group,"Seasonal");
    const r=validateRecipe({...good,theme,name:"n".repeat(60),title:"t".repeat(60),subtitle:"s".repeat(140),kicker:"k".repeat(40)});
    assert.equal(r.theme,theme);
    assert.ok(JSON.stringify(r).length<=500);
  }
});

test("landmarks keep WGS84 position, survive size changes and reject off-map or malformed designs",()=>{
  const MA=require("../lib/annotations");
  const a={lat:53.793,lon:-1.751,label:"City Hall",style:"building",position:"auto"};
  const design={...good,lat:53.793,lon:-1.751,paper:"A1",orient:"portrait",theme:"gingerbread",annotations:[a]};
  assert.equal(validateRecipe(design).annotation_count,1);
  assert.equal(validateRecipe({...design,paper:"A3"}).annotation_count,1);
  assert.throws(()=>validateRecipe({...design,annotations:[{...a,lat:55}]}),/outside/);
  assert.throws(()=>validateRecipe({...design,annotations:[a,a,a,a]}),/three/);
  assert.throws(()=>MA.validate([{...a,lat:null}]),/location/);
  assert.throws(()=>MA.validate([{...a,label:" "}]),/characters/);
  const p=MA.inverse(53.793,-1.751,120,-90);
  const [x,y]=MA.offset(53.793,-1.751,p.lat,p.lon);
  assert.ok(Math.abs(x-120)<1e-6 && Math.abs(y+90)<1e-6);
});
test("building selection respects courtyard holes and chooses the smallest containing footprint",()=>{
  const MA=require("../lib/annotations");
  const outer=[[0,0],[0,10],[10,10],[10,0],[0,0]];
  const hole=[[3,3],[7,3],[7,7],[3,7],[3,3]];
  const small=[[0,0],[0,2],[2,2],[2,0],[0,0]];
  assert.equal(MA.buildingAt([outer,hole],5,5),null);
  assert.deepEqual(MA.buildingAt([outer,hole,small],1,1),[small]);
});
test("Christmas palettes and separate annotation colours validate",()=>{
  const MA=require("../lib/annotations"), {themes}=require("../lib/themes");
  const a={lat:good.lat,lon:good.lon,label:"Home",style:"heart",position:"above",text_colour:"#a52736",icon_colour:"#234b37"};
  assert.equal(MA.validate([a])[0].text_colour,"#A52736");
  assert.equal(MA.validate([a])[0].icon_colour,"#234B37");
  assert.throws(()=>MA.validate([{...a,text_colour:"red"}]),/colour/);
  assert.throws(()=>MA.validate([{...a,icon_colour:123}]),/colour/);
  for(const theme of ["christmas","holly","winter","candycane"]){
    assert.equal(themes[theme].group,"Seasonal");
    assert.equal(themes[theme].bands.length,3);
    assert.equal(validateRecipe({...good,theme,annotations:[a]}).theme,theme);
  }
});
