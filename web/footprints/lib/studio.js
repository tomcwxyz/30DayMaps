/* Footprints Studio: deterministic compositions using real polygon rings.
 * CommonJS for tests, browser global for the studio. Geometry is never invented.
 * Input: rings in local east/north metres, outer rings negative by the tile reader's convention.
 */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.FootprintsStudio=factory();
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  const MODES=["collection","constellation","pattern","heart","fingerprint"];
  const MODENAME={collection:"A place, rearranged",constellation:"Urban constellations",pattern:"The urban fabric",heart:"Made of home",fingerprint:"Architectural fingerprint"};
  const EARTH=2*Math.PI*6378137;
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const rnd=(seed)=>{let s=seed>>>0;return ()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;};};
  function signed(r){let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]-r[i][0])*(r[j][1]+r[i][1]);return a/2;}
  function collect(rings,{width,height=width,lat,lon,tileZoom=14}={}){
    if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)throw Error("Invalid source extent");
    const shapes=[];let group=[],excluded=0;
    // Tile fragments are excluded instead of presenting cut-up footprints as whole buildings.
    const k=Math.cos(lat*Math.PI/180), size=EARTH/(2**tileZoom)*k;
    const e0=(lon/360+.5)*EARTH*k;
    const n0=(Math.asinh(Math.tan(lat*Math.PI/180))/(2*Math.PI)+.5)*EARTH*k;
    const onGrid=(min,max,origin)=>Math.floor((min+origin-.5)/size)!==Math.floor((max+origin+.5)/size);
    function flush(){
      if(!group.length)return;
      const outer=group[0];let xmin=Infinity,ymin=Infinity,xmax=-Infinity,ymax=-Infinity;
      for(const [x,y] of outer){xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);}
      const w=xmax-xmin,h=ymax-ymin,area=Math.abs(group.reduce((s,r)=>s+signed(r),0));
      if(!(w>0&&h>0&&area>0)||xmin<=-width/2||xmax>=width/2||ymin<=-height/2||ymax>=height/2||
          (Number.isFinite(size)&&Number.isFinite(e0)&&Number.isFinite(n0)&&(onGrid(xmin,xmax,e0)||onGrid(ymin,ymax,n0)))){
        excluded++;return;
      }
      const cx=(xmin+xmax)/2,cy=(ymin+ymax)/2;
      const paths=group.map(r=>r.map(([x,y])=>[x-cx,cy-y]));
      const edge=outer.reduce((s,p,i)=>s+Math.hypot(p[0]-outer[(i+1)%outer.length][0],p[1]-outer[(i+1)%outer.length][1]),0);
      shapes.push({paths,w,h,area,cx,cy,aspect:Math.max(w,h)/Math.min(w,h),compactness:edge?4*Math.PI*area/(edge*edge):0});
    }
    for(const r of rings||[]){
      if(!Array.isArray(r)||r.length<3||r.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(p[0])||!Number.isFinite(p[1])))continue;
      if(signed(r)<0){flush();group=[r];}
      else if(group.length)group.push(r);
    }
    flush();
    // Worker completion order is not stable. Sort by location before seeded sampling.
    shapes.sort((a,b)=>a.cx-b.cx||a.cy-b.cy||a.area-b.area||a.w-b.w||a.h-b.h);
    return {shapes,excluded};
  }
  function sample(shapes,count,seed){
    const a=shapes.slice(),random=rnd(seed);
    for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
    return a.slice(0,count);
  }
  // Rank before applying the artwork count. Never truncate the tile stream first.
  function select(shapes,count,seed,selection="largest"){
    const ranked=shapes.slice().sort((a,b)=>b.area-a.area||a.cx-b.cx||a.cy-b.cy);
    if(selection==="random")return sample(ranked,count,seed);
    if(selection==="balanced"){
      const n=Math.min(count,ranked.length),top=Math.ceil(n/2);
      return ranked.slice(0,top).concat(sample(ranked.slice(top),n-top,seed));
    }
    return ranked.slice(0,count);
  }
  function normalScale(s,max,median,relative){
    const dimension=Math.max(s.w,s.h);
    return max/dimension*(relative?clamp(Math.sqrt(dimension/median),.2,1):1);
  }
  function grid(n,box){
    const cols=Math.max(1,Math.ceil(Math.sqrt(n*box.w/box.h))),rows=Math.ceil(n/cols);
    const dx=box.w/cols,dy=box.h/rows;
    return {dx,dy,points:Array.from({length:n},(_,i)=>[box.x+(i%cols+.5)*dx,box.y+(Math.floor(i/cols)+.5)*dy])};
  }
  function heartGrid(n,box){
    // A heart-shaped field of evenly spaced slots, not a geographic map.
    const W=Math.min(box.w,box.h)*.94,cx=box.x+box.w/2,cy=box.y+box.h/2;
    let cols=Math.max(8,Math.ceil(Math.sqrt(n*2.2))),points=[],step;
    for(;cols<140;cols++){
      step=W/cols;points=[];
      for(let j=0;j<cols;j++)for(let i=0;i<cols;i++){
        const x=(i+.5)/cols*2.6-1.3,y=1.3-(j+.5)/cols*2.6;
        if((x*x+y*y-1)**3-x*x*y*y*y<=0)points.push([cx+(i+.5-cols/2)*step,cy+(j+.5-cols/2)*step]);
      }
      if(points.length>=n)break;
    }
    // Spread a partial last population across the silhouette, rather than cutting off its tip.
    return {points:Array.from({length:Math.min(n,points.length)},(_,i)=>points[Math.floor(i*points.length/n)]),step};
  }
  function compose(shapes,options={}){
    if(!shapes.length)return {items:[],shown:0};
    const mode=MODES.includes(options.mode)?options.mode:"collection";
    const count=clamp(Math.floor(Number(options.count)||300),1,1500);
    const seed=(Number(options.seed)||1)>>>0,random=rnd(seed);
    const box=options.box||{x:50,y:60,w:500,h:640};
    const relative=options.scale==="relative";
    const selection=options.selection||"largest";
    const chosen=select(shapes,count,seed,selection);
    const lengths=chosen.map(s=>Math.max(s.w,s.h)).sort((a,b)=>a-b);
    const median=lengths[Math.floor(lengths.length/2)]||1;
    const items=[];
    function add(shape,x,y,max,angle=0){
      items.push({shape,x,y,angle,scale:normalScale(shape,max,median,relative)});
    }
    if(mode==="collection"||mode==="fingerprint"){
      chosen.sort(mode==="collection"?(a,b)=>a.area-b.area||a.aspect-b.aspect:(a,b)=>a.aspect-b.aspect||a.compactness-b.compactness||a.area-b.area);
      const g=grid(chosen.length,box);
      chosen.forEach((s,i)=>add(s,...g.points[i],Math.min(g.dx,g.dy)*.72));
    }else if(mode==="constellation"){
      const radius=Math.min(box.w,box.h)*.47,step=radius/Math.sqrt(chosen.length);
      sample(chosen,chosen.length,seed).forEach((s,i)=>{const a=i*2.399963229728653,r=radius*Math.sqrt((i+.5)/chosen.length);
        add(s,box.x+box.w/2+Math.cos(a)*r,box.y+box.h/2+Math.sin(a)*r,step*.9,a*180/Math.PI);});
    }else if(mode==="pattern"){
      const motifs=sample(chosen.slice(0,Math.min(16,chosen.length)),Math.min(16,chosen.length),seed),g=grid(count,box);
      g.points.forEach(([x,y],i)=>add(motifs[i%motifs.length],x,y,Math.min(g.dx,g.dy)*.69,90*(Math.floor(i/2)%4)));
    }else{
      const h=heartGrid(chosen.length,box);
      const ordered=sample(chosen,chosen.length,seed);
      h.points.forEach(([x,y],i)=>add(ordered[i],x,y,h.step*.76,90*Math.floor(random()*4)));
    }
    return {items,shown:mode==="pattern"?Math.min(16,chosen.length):items.length};
  }
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
  const f=n=>Number(n.toFixed(3));
  function pathData(paths){
    return paths.map(r=>r.map(([x,y],i)=>(i?"L":"M")+f(x)+" "+f(y)).join(" ")+" Z").join(" ");
  }
  function svg(shapes,{theme,title="A place",subtitle="",mode="collection",count=300,seed=1,scale="normalised",selection="largest",width=600,height=850,credit="",paper="A3"}={}){
    if(!theme||!shapes.length)throw Error("Load building footprints first");
    if(!MODES.includes(mode))throw Error("Unknown composition");
    const margin=Math.min(width,height)*.075,box={x:margin,y:margin+5,w:width-margin*2,h:height-margin*2-102};
    const {items,shown}=compose(shapes,{mode,count,seed,scale,selection,box});
    const band=a=>a<75?0:a<250?1:2;
    const titleSize=Math.min(43,(width-2*margin)/(Math.max(1,[...title].length)*.66));
    const paths=items.map(({shape,x,y,angle,scale:s})=>'<path d="'+pathData(shape.paths)+'" transform="translate('+f(x)+' '+f(y)+') rotate('+f(angle)+') scale('+f(s)+')" fill="'+esc(theme.bands?.[band(shape.area)]||theme.ink)+'" fill-rule="evenodd"/>').join("");
    const out='<svg xmlns="http://www.w3.org/2000/svg" width="'+(paper==="A1"?"594mm":paper==="A2"?"420mm":"297mm")+'" height="'+(paper==="A1"?"841mm":paper==="A2"?"594mm":"420mm")+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+esc(title+' — '+MODENAME[mode])+'"><rect width="100%" height="100%" fill="'+esc(theme.bg)+'"/><defs><clipPath id="art"><rect x="'+box.x+'" y="'+box.y+'" width="'+box.w+'" height="'+box.h+'"/></clipPath></defs><g clip-path="url(#art)">'+paths+'</g><g fill="'+esc(theme.ink)+'" font-family="Georgia,serif" text-anchor="middle"><text x="'+width/2+'" y="'+(height-margin-51)+'" font-size="'+f(titleSize)+'">'+esc(title)+'</text><text x="'+width/2+'" y="'+(height-margin-28)+'" font-size="13" font-family="Arial,sans-serif" letter-spacing="1.7">'+esc((subtitle||MODENAME[mode]).slice(0,75).toUpperCase())+'</text></g><text x="'+margin+'" y="'+(height-margin+8)+'" font-family="Arial,sans-serif" font-size="7.5" fill="'+esc(theme.muted)+'">'+esc(credit)+'</text></svg>';
    return {svg:out,shown,marks:items.length};
  }
  return {MODES,MODENAME,collect,select,compose,svg,signed,pathData};
});
