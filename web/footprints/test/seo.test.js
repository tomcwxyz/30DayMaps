"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
test("print collections have one canonical, one title, social cards and reciprocal links",()=>{
 for(const [p,url] of [["index.html","https://footprints.tomcw.xyz/"],["studio.html","https://footprints.studio.tomcw.xyz/"],["../peaks/index.html","https://peaks.tomcw.xyz/"]]){
  const html=read(p);
  assert.equal((html.match(/<link rel="canonical"/g)||[]).length,1);
  assert.equal((html.match(/<title>/g)||[]).length,1);
  assert.equal((html.match(/<meta name="description"/g)||[]).length,1);
  assert.ok(html.includes('rel="canonical" href="'+url+'"'));
  assert.ok(html.includes('property="og:url" content="'+url+'"'));
  assert.match(html,/name="twitter:card" content="summary_large_image"/);
  const graph=JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.equal(graph["@graph"][1].relatedLink.length,2);
  for(const other of ["https://footprints.tomcw.xyz/","https://footprints.studio.tomcw.xyz/","https://peaks.tomcw.xyz/"].filter(x=>x!==url))assert.ok(html.includes('href="'+other+'"'));
 }
});
test("Studio host-specific routes precede filesystem and sitemaps match their hosts",()=>{
 const cfg=JSON.parse(read("vercel.json"));const i=cfg.routes.findIndex(r=>r.handle==="filesystem");
 assert.ok(i>0);for(const p of ["/studio.html","/studio-robots.txt","/studio-sitemap.xml"])assert.ok(cfg.routes.slice(0,i).some(r=>r.dest===p&&r.has[0].type==="host"));
 for(const [prefix,url] of [["","https://footprints.tomcw.xyz/"],["studio-","https://footprints.studio.tomcw.xyz/"]]){
  assert.ok(read(prefix+"robots.txt").includes("Sitemap: "+url+"sitemap.xml"));
  assert.ok(read(prefix+"sitemap.xml").includes("<loc>"+url+"</loc>"));
 }
});
test("Studio social preview is a real 1200 x 630 PNG",async()=>{
 const png=await require("../api/studio-og").render();
 assert.equal(png.subarray(1,4).toString(),"PNG");
 assert.equal(png.readUInt32BE(16),1200);assert.equal(png.readUInt32BE(20),630);
});

test("collection pages are static, canonical, indexed and linked from their home pages",()=>{
const pages=[{"path":"collections/london-map-prints.html","url":"https://footprints.tomcw.xyz/collections/london-map-prints.html","home":"index.html","sitemap":"sitemap.xml","target":"https://footprints.tomcw.xyz/?city=london"},{"path":"studio-collections/barcelona-architectural-art.html","url":"https://footprints.studio.tomcw.xyz/studio-collections/barcelona-architectural-art.html","home":"studio.html","sitemap":"studio-sitemap.xml","target":"https://footprints.studio.tomcw.xyz/?city=barcelona"},{"path":"../peaks/collections/bob-graham-round-prints.html","url":"https://peaks.tomcw.xyz/collections/bob-graham-round-prints.html","home":"../peaks/index.html","sitemap":"../peaks/sitemap.xml","target":"https://peaks.tomcw.xyz/?route=bob-graham-round"},{"path":"../peaks/collections/tour-du-mont-blanc-prints.html","url":"https://peaks.tomcw.xyz/collections/tour-du-mont-blanc-prints.html","home":"../peaks/index.html","sitemap":"../peaks/sitemap.xml","target":"https://peaks.tomcw.xyz/?route=tour-du-mont-blanc"},{"path":"../peaks/collections/lake-district-mountain-art.html","url":"https://peaks.tomcw.xyz/collections/lake-district-mountain-art.html","home":"../peaks/index.html","sitemap":"../peaks/sitemap.xml","target":"https://peaks.tomcw.xyz/?place=helvellyn&amp;style=contours"},{"path":"../peaks/collections/personalised-ultramarathon-gifts.html","url":"https://peaks.tomcw.xyz/collections/personalised-ultramarathon-gifts.html","home":"../peaks/index.html","sitemap":"../peaks/sitemap.xml","target":"https://peaks.tomcw.xyz/#gpxFile"}];
for(const p of pages){const html=read(p.path);assert.ok(html.includes('rel="canonical" href="'+p.url+'"'));assert.ok(html.includes('href="'+p.target+'"'));assert.ok(read(p.home).includes(p.url));assert.ok(read(p.sitemap).includes("<loc>"+p.url+"</loc>"));assert.match(html,/<img [^>]*alt="/);}
});
