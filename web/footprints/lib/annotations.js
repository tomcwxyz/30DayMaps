/* Geographic annotations. Shared browser / checkout validation and projection. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.MapAnnotations=factory();
})(typeof self!=="undefined"?self:this,function(){
  "use strict";
  const R=6378137, RAD=Math.PI/180, MAX=3;
  function validate(input){
    if(input==null)return [];
    if(!Array.isArray(input)||input.length>MAX)throw Error("Add up to three landmarks");
    return input.map(a=>{
      if(!a||typeof a!=="object"||typeof a.lat!=="number"||typeof a.lon!=="number"||
         !Number.isFinite(a.lat)||!Number.isFinite(a.lon)||Math.abs(a.lat)>85||Math.abs(a.lon)>180)throw Error("Invalid landmark location");
      if(typeof a.label!=="string")throw Error("Add a landmark label");
      const label=a.label.normalize("NFC").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g," ").replace(/\s+/g," ").trim();
      if(!label||[...label].length>40)throw Error("Landmark labels must be 1–40 characters");
      if(!["label","building","heart"].includes(a.style))throw Error("Unknown landmark style");
      if(!["auto","left","right","above"].includes(a.position))throw Error("Unknown label position");
      const colours={};
      for(const key of ["text_colour","icon_colour"]){
        if(a[key]==null || a[key]==="")continue;
        if(typeof a[key]!=="string" || !/^#[0-9a-f]{6}$/i.test(a[key]))throw Error("Invalid landmark colour");
        colours[key]=a[key].toUpperCase();
      }
      return {lat:Math.round(a.lat*1e6)/1e6,lon:Math.round(a.lon*1e6)/1e6,label,style:a.style,position:a.position,...colours};
    });
  }
  function offset(lat0,lon0,lat,lon){
    const k=Math.cos(lat0*RAD);
    return [(lon-lon0)*RAD*R*k,(Math.asinh(Math.tan(lat*RAD))-Math.asinh(Math.tan(lat0*RAD)))*R*k];
  }
  function inverse(lat0,lon0,x,y){
    const k=Math.cos(lat0*RAD);
    return {lat:Math.atan(Math.sinh(Math.asinh(Math.tan(lat0*RAD))+y/(R*k)))/RAD,lon:lon0+x/(R*k*RAD)};
  }
  function contains(r,x,y){
    let inside=false;
    for(let i=0,j=r.length-1;i<r.length;j=i++){
      const [xi,yi]=r[i],[xj,yj]=r[j];
      if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
    }
    return inside;
  }
  function buildingAt(rings,x,y){
    let group=[],best=null,bestArea=Infinity;
    function flush(){
      if(!group.length||!contains(group[0],x,y)||group.slice(1).some(r=>contains(r,x,y)))return;
      const area=Math.abs(signed(group[0]));
      if(area<bestArea){bestArea=area;best=group;}
    }
    function signed(r){let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=(r[j][0]-r[i][0])*(r[j][1]+r[i][1]);return a;}
    for(const r of rings||[]){if(signed(r)<0){flush();group=[];}group.push(r);}flush();
    return best;
  }
  function inside(x,y,g){return Math.abs(x)<=g.w/2&&Math.abs(y)<=g.h/2;}
  function labelLayout(a,x,y,m,pt){
    const f=Math.max(8,pt*.28)*25.4/72, pad=f*.6, w=Math.min(m.w-2*pad,[...a.label].length*f*.7+2*pad);
    const direction=a.position==="auto"?(x<m.x+m.w/2?"right":"left"):a.position;
    let tx=x+(direction==="right"?w/2+f*1.4:direction==="left"?-w/2-f*1.4:0);
    let ty=y-(direction==="above"?f*2.1:f*1.2);
    tx=Math.max(m.x+w/2+pad,Math.min(m.x+m.w-w/2-pad,tx));
    ty=Math.max(m.y+f/2+pad,Math.min(m.y+m.h-f/2-pad,ty));
    return {tx,ty,f,w,pad};
  }
  function draw(ctx,annotations,m,g,pt,theme,lat,lon,rings){
    const s=m.w/g.w;
    ctx.save();ctx.beginPath();ctx.rect(m.x,m.y,m.w,m.h);ctx.clip();
    for(const a of annotations){
      const [dx,dy]=offset(lat,lon,a.lat,a.lon);
      if(!inside(dx,dy,g))continue;
      const x=m.x+m.w/2+dx*s,y=m.y+m.h/2-dy*s;
      const {tx,ty,f,pad}=labelLayout(a,x,y,m,pt);
      const icon=a.icon_colour||theme.ink, text=a.text_colour||theme.ink;
      if(a.style==="building"){
        const b=buildingAt(rings,dx,dy);
        if(b){ctx.beginPath();for(const r of b){r.forEach(([rx,ry],i)=>ctx[i?"lineTo":"moveTo"](m.x+m.w/2+rx*s,m.y+m.h/2-ry*s));ctx.closePath();}
          ctx.fillStyle=theme.bg;ctx.fill("evenodd");ctx.strokeStyle=icon;ctx.lineWidth=f*.22;ctx.stroke();}
      }
      ctx.strokeStyle=theme.bg;ctx.lineWidth=f*.36;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(tx,ty);ctx.stroke();
      ctx.strokeStyle=icon;ctx.lineWidth=f*.13;ctx.stroke();
      ctx.fillStyle=icon;ctx.strokeStyle=theme.bg;
      if(a.style==="heart"){
        ctx.font="bold "+(f*1.7)+"px Arial, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.lineWidth=f*.25;ctx.strokeText("♥",x,y);ctx.fillText("♥",x,y);
      }else{ctx.beginPath();ctx.arc(x,y,f*.32,0,Math.PI*2);ctx.lineWidth=f*.16;ctx.fill();ctx.stroke();}
      ctx.font="600 "+f+"px Arial, sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
      const tw=ctx.measureText(a.label).width;
      ctx.fillStyle=theme.bg;ctx.fillRect(tx-tw/2-pad/2,ty-f*.75,tw+pad,f*1.5);
      ctx.fillStyle=text;ctx.fillText(a.label,tx,ty);
    }
    ctx.restore();
  }
  return {MAX,validate,offset,inverse,inside,buildingAt,labelLayout,draw};
});
