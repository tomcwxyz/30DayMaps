/* Studio browser controller; no checkout, no new database. */
(function(){
  "use strict";
  const FD=window.FootprintsData,T=window.FootprintsThemes.themes,S=window.FootprintsStudio;
  const $=id=>document.getElementById(id);
  const state={place:null,collection:null,seed:1,mode:"collection",artwork:null,generation:0,searchGeneration:0};
  const descriptions={collection:"Smallest to largest, like specimens.",constellation:"A spiral of real buildings.",pattern:"Repeated motifs from the local architecture.",heart:"A meaningful silhouette, filled with place.",fingerprint:"Shape proportions and compactness, sorted."};
  const fmt=n=>n.toLocaleString("en-GB");
  for(const mode of S.MODES){
    const b=document.createElement("button");b.type="button";b.dataset.mode=mode;b.textContent=S.MODENAME[mode];
    const small=document.createElement("span");small.textContent=descriptions[mode];b.append(small);
    b.setAttribute("aria-pressed",String(mode===state.mode));b.addEventListener("click",()=>{state.mode=mode;document.querySelectorAll("[data-mode]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));render();});
    $("modes").append(b);
  }
  for(const [key,t] of Object.entries(T)){
    let group=Array.from($("theme").children).find(x=>x.label===t.group);
    if(!group){group=document.createElement("optgroup");group.label=t.group;$("theme").append(group);}
    const o=document.createElement("option");o.value=key;o.textContent=t.label;group.append(o);
  }
  $("theme").value="garden";
  function selectPlace(h){
    state.searchGeneration++;state.generation++;
    state.place={lat:Number(h.lat),lon:Number(h.lon),name:h.name||h.display_name.split(",")[0]};
    $("place").textContent=h.display_name||state.place.name;
    $("title").value=state.place.name.slice(0,60);$("results").replaceChildren();
    state.collection=null;render();$("load").disabled=false;
    $("status").textContent="Ready to collect buildings.";
    load();
  }
  async function search(q){
    const n=++state.searchGeneration,box=$("results");box.textContent="Searching…";
    try{
      const p=new URLSearchParams({q,format:"jsonv2",limit:"5"});
      const r=await fetch("https://nominatim.openstreetmap.org/search?"+p,{headers:{"Accept-Language":"en-GB"}});
      if(!r.ok)throw Error("Search is unavailable");
      const hits=await r.json();if(n!==state.searchGeneration)return;
      box.replaceChildren();if(!hits.length){box.textContent="No matches. Try adding the town or country.";return;}
      for(const h of hits){
        const b=document.createElement("button");b.type="button";b.textContent=h.display_name;
        b.addEventListener("click",()=>selectPlace(h));box.append(b);
      }
    }catch(e){if(n===state.searchGeneration)box.textContent=e.message+". Please try again.";}
  }
  async function selectCity(slug){
    const n=++state.searchGeneration;
    $("status").textContent="Opening prepared city…";
    try{
      const r=await fetch("cities/index.json");
      if(!r.ok)throw Error("City catalogue unavailable");
      const city=(await r.json()).cities.find(c=>c.slug===slug);
      if(n!==state.searchGeneration)return;
      if(!city)throw Error("Prepared city unavailable");
      state.generation++;
      state.place={lat:city.lat,lon:city.lon,name:city.title,city};
      $("query").value=city.name;$("title").value=city.title;$("place").textContent=city.name+" · prepared city area";
      $("results").replaceChildren();$("extent").value=city.width_km;$("selection").value="largest";
      $("count").value="200";$("theme").value="garden";state.collection=null;render();load();
    }catch(e){if(n===state.searchGeneration)$("status").textContent=e.message;}
  }
  async function prepared(city){
    const r=await fetch("cities/"+city.slug+".fpk.gz");
    if(!r.ok)throw Error("Prepared buildings unavailable");
    let bytes=new Uint8Array(await r.arrayBuffer());
    if(FD.isGzip(bytes)){
      if(typeof DecompressionStream==="undefined")throw Error("This browser cannot open saved maps");
      bytes=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
    }
    return FD.decodePack(bytes);
  }
  async function load(){
    if(!state.place)return;
    const p=state.place,width=Number($("extent").value)*1000,n=++state.generation;
    state.collection=null;render();$("load").disabled=true;
    $("status").textContent="Collecting real building shapes…";
    try{
      const usePack=p.city&&width<=p.city.w&&width<=p.city.h;
      const data=usePack?await prepared(p.city):await FD.buildFromTiles(p.lat,p.lon,width,width,{isCurrent:()=>n===state.generation,onProgress:(done,total)=>{if(n===state.generation)$("status").textContent="Reading "+done+" of "+total+" map tiles…";}});

      if(n!==state.generation)return;
      const c=S.collect(data.rings,{width,height:width,lat:p.lat,lon:p.lon,tileZoom:FD.TILE_Z});
      if(!c.shapes.length)throw Error("No complete building footprints found. Try a wider area.");
      state.collection=c;
      $("status").textContent=fmt(c.shapes.length)+" complete footprints collected.";
      render();
    }catch(e){if(n===state.generation)$("status").textContent=e.message;}
    finally{if(n===state.generation)$("load").disabled=false;}
  }
  function render(){
    const theme=T[$("theme").value];
    $("swatches").replaceChildren(...[theme.bg,theme.ink,...(theme.bands||[])].map(c=>{const s=document.createElement("span");s.style.background=c;s.title=c;return s;}));
    $("countValue").textContent=$("count").value;$("extentValue").textContent=$("extent").value+" km";
    if(!state.collection){$("art").hidden=true;$("empty").hidden=false;$("stats").textContent="";$("download").disabled=true;state.artwork=null;return;}
    const title=$("title").value.trim()||state.place.name;
    const result=S.svg(state.collection.shapes,{theme,title,subtitle:$("subtitle").value.trim(),mode:state.mode,count:Number($("count").value),seed:state.seed,scale:$("scale").value,selection:$("selection").value,paper:$("paper").value,credit:FD.CREDIT});
    state.artwork=result.svg;
    // The renderer escapes all user strings; import SVG as image content, never as HTML.
    const img=document.createElement("img");img.alt=title+" — "+S.MODENAME[state.mode];img.style.cssText="display:block;width:100%;height:auto";
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(result.svg);
    $("art").replaceChildren(img);$("art").hidden=false;$("empty").hidden=true;
    $("stats").textContent=fmt(result.shown)+" distinct sampled footprints · "+fmt(result.marks)+" shapes in artwork · "+fmt(state.collection.shapes.length)+" available · "+($("selection").value==="largest"?"largest-first":$("selection").value)+" · "+fmt(state.collection.excluded)+" incomplete / edge footprints excluded";
    $("download").disabled=false;
  }
  $("search").addEventListener("submit",e=>{e.preventDefault();search($("query").value.trim());});
  document.querySelectorAll("[data-place]").forEach(b=>b.addEventListener("click",()=>{$("query").value=b.dataset.place;search(b.dataset.place);}));
  document.querySelectorAll("[data-city]").forEach(b=>b.addEventListener("click",()=>selectCity(b.dataset.city)));
  $("load").addEventListener("click",load);
  $("extent").addEventListener("input",()=>{$("extentValue").textContent=$("extent").value+" km";state.generation++;state.collection=null;render();$("load").disabled=!state.place;$("status").textContent=state.place?"Area changed. Collect buildings to update the artwork.":"Choose a place to begin.";});
  for(const id of ["count","scale","selection","theme","title","subtitle","paper"])$(id).addEventListener("input",render);
  $("shuffle").addEventListener("click",()=>{state.seed++;render();});
  $("download").addEventListener("click",()=>{
    if(!state.artwork)return;
    const blob=new Blob([state.artwork],{type:"image/svg+xml;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=(state.place.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")||"footprints")+"-"+state.mode+"-"+$("paper").value+".svg";
    a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  render();
  if(new URLSearchParams(location.search).get("city")==="barcelona")selectCity("barcelona");
})();
