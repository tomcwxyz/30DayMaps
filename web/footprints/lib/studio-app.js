/* Studio browser controller: shared city catalogue, artwork and checkout. */
(function(){
  "use strict";
  const FD=window.FootprintsData,T=window.FootprintsThemes.themes,S=window.FootprintsStudio,P=window.StudioPresets;
  const $=id=>document.getElementById(id);
  const state={place:null,collection:null,seed:1,mode:"collection",artwork:null,generation:0,searchGeneration:0,shop:null,busy:false,cityIndex:null};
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
    state.place={lat:Number(h.lat),lon:Number(h.lon),name:(h.name||h.display_name.split(",")[0]).slice(0,60)};
    $("extent").value="2";updateCitySelection();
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
      const city=(await getCities()).find(c=>c.slug===slug);
      if(n!==state.searchGeneration)return;
      if(!city)throw Error("Prepared city unavailable");
      state.generation++;
      state.place={lat:city.lat,lon:city.lon,name:city.title,city};
      const preset=P.forCity(city);
      $("query").value=city.name;$("title").value=preset.title;$("place").textContent=city.name+" · prepared city area";
      $("results").replaceChildren();$("extent").value=preset.width_km;$("selection").value=preset.selection;
      $("count").value=preset.count;$("theme").value=preset.theme;$("scale").value=preset.scale;
      $("paper").value=preset.paper;$("subtitle").value=preset.subtitle;state.seed=preset.seed;state.mode=preset.mode;
      document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.mode===state.mode)));
      state.collection=null;updateCitySelection();render();load();
    }catch(e){if(n===state.searchGeneration)$("status").textContent=e.message;}
  }
  async function getCities(){
    if(!state.cityIndex)state.cityIndex=fetch("cities/index.json").then(r=>{if(!r.ok)throw Error("City catalogue unavailable");return r.json();}).then(data=>data.cities).catch(e=>{state.cityIndex=null;throw e;});
    return state.cityIndex;
  }
  function updateCitySelection(){
    document.querySelectorAll("[data-city]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.city===state.place?.city?.slug)));
  }
  async function gallery(){
    try{
      const cities=await getCities();
      for(const city of cities){
        const b=document.createElement("button");b.type="button";b.dataset.city=city.slug;b.setAttribute("aria-pressed","false");
        const preset=P.forCity(city);
        const img=document.createElement("img");img.src="api/studio-thumbnail?city="+encodeURIComponent(city.slug);img.alt=city.name+" — "+S.MODENAME[preset.mode];img.loading="lazy";img.decoding="async";
        img.addEventListener("error",()=>{const unavailable=document.createElement("span");unavailable.className="thumbnail-unavailable";unavailable.textContent="Preview unavailable";img.replaceWith(unavailable);},{once:true});
        const name=document.createElement("span");name.textContent=city.name;const style=document.createElement("small");style.textContent=S.MODENAME[preset.mode];name.append(style);b.append(img,name);b.addEventListener("click",()=>selectCity(city.slug));$("cities").append(b);
      }
      updateCitySelection();
    }catch(e){$("cities").textContent="City templates unavailable. You can still search for any place.";}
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
    if(!state.collection){$("art").hidden=true;$("empty").hidden=false;$("stats").textContent="";$("download").disabled=true;state.artwork=null;updateOrder();return;}
    const title=$("title").value.trim()||state.place.name;
    const result=S.svg(state.collection.shapes,{theme,title,subtitle:$("subtitle").value.trim(),mode:state.mode,count:Number($("count").value),seed:state.seed,scale:$("scale").value,selection:$("selection").value,paper:$("paper").value,credit:FD.CREDIT});
    state.artwork=result.svg;
    // The renderer escapes all user strings; import SVG as image content, never as HTML.
    const img=document.createElement("img");img.alt=title+" — "+S.MODENAME[state.mode];img.style.cssText="display:block;width:100%;height:auto";
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(result.svg);
    $("art").replaceChildren(img);$("art").hidden=false;$("empty").hidden=true;
    $("stats").textContent=fmt(result.shown)+" distinct sampled footprints · "+fmt(result.marks)+" shapes in artwork · "+fmt(state.collection.shapes.length)+" available · "+($("selection").value==="largest"?"largest-first":$("selection").value)+" · "+fmt(state.collection.excluded)+" incomplete / edge footprints excluded";
    $("download").disabled=false;updateOrder();
  }
  $("search").addEventListener("submit",e=>{e.preventDefault();search($("query").value.trim());});
  document.querySelectorAll("[data-place]").forEach(b=>b.addEventListener("click",()=>{$("query").value=b.dataset.place;search(b.dataset.place);}));
  gallery();
  $("load").addEventListener("click",load);
  $("extent").addEventListener("input",()=>{$("extentValue").textContent=$("extent").value+" km";state.generation++;state.collection=null;render();$("load").disabled=!state.place;$("status").textContent=state.place?"Area changed. Collect buildings to update the artwork.":"Choose a place to begin.";});
  for(const id of ["count","scale","selection","theme","title","subtitle","paper"])$(id).addEventListener("input",render);
  $("shuffle").addEventListener("click",()=>{state.seed++;render();});
  const product=()=>document.querySelector('input[name="product"]:checked')?.value||"print";
  function price(p){return Number.isInteger(p)?new Intl.NumberFormat("en-GB",{style:"currency",currency:(state.shop?.currency||"gbp").toUpperCase()}).format(p/100):"—";}
  function updateOrder(){
    const s=state.shop,print=s?.sizes?.[$("paper").value],digital=s?.digital;
    $("print-price").textContent=price(print?.price);$("digital-price").textContent=price(digital?.price);
    $("delivery").textContent=product()==="print"?(s?.shipping?.label||""):"High-resolution PNG and vector PDF by email.";
    $("order").disabled=!state.artwork||!s?.open||state.busy||!(product()==="print"?print:digital);
    if(!state.busy)$("order-status").textContent=!s?"Checking availability…":!s.open?"Studio ordering is not open yet. You can explore and save a preview.":!state.artwork?"Choose a place and collect buildings first.":!(product()==="print"?print:digital)?"This option is not available.":"";
  }
  async function shop(){
    try{const r=await fetch("api/studio-config",{cache:"no-store"});if(!r.ok)throw Error();state.shop=await r.json();updateOrder();}
    catch(e){$("order-status").textContent="Could not load prices. Try refreshing the page.";}
  }
  document.querySelectorAll('input[name="product"]').forEach(b=>b.addEventListener("change",updateOrder));
  $("order").addEventListener("click",async()=>{
    if(!state.artwork||!state.shop?.open||state.busy)return;
    const svg=state.artwork,p=state.place,width=Number($("extent").value),kind=product();
    const recipe={lat:p.lat,lon:p.lon,width_km:width,name:p.name,title:$("title").value.trim()||p.name,subtitle:$("subtitle").value.trim(),
      paper:$("paper").value,theme:$("theme").value,mode:state.mode,selection:$("selection").value,scale:$("scale").value,count:Number($("count").value),seed:state.seed};
    if(p.city&&width*1000<=p.city.w&&width*1000<=p.city.h)recipe.city=p.city.slug;
    state.busy=true;updateOrder();$("order-status").textContent="Verifying your artwork before payment…";
    let error="";
    try{
      recipe.hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(svg))),b=>b.toString(16).padStart(2,"0")).join("");
      const r=await fetch("api/studio-checkout",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({recipe,product:kind})});
      const data=await r.json();if(!r.ok||!data.url)throw Error(data.error||"Could not open payment.");
      location.assign(data.url);
    }catch(e){error=e.message;}
    finally{state.busy=false;updateOrder();if(error)$("order-status").textContent=error;}
  });
  $("download").addEventListener("click",async()=>{
    if(!state.artwork)return;
    const img=new Image();img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(state.artwork);
    try{await img.decode();const canvas=document.createElement("canvas");canvas.width=600;canvas.height=850;canvas.getContext("2d").drawImage(img,0,0,600,850);
      canvas.toBlob(blob=>{if(!blob)return;const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="footprints-studio-preview.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);},"image/png");
    }catch(e){$("status").textContent="Could not save preview.";}
  });
  render();shop();
  const cityParam=new URLSearchParams(location.search).get("city");
  if(cityParam&&/^[a-z0-9-]+$/.test(cityParam))selectCity(cityParam);
})();
