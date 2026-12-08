/* UK local authority boundaries, ONS May 2026 BGC (20 m generalised). */
(function(root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.FootprintsBoundaries = factory();
})(typeof self !== "undefined" ? self : this, function() {
  const CREDIT = "Contains OS data © Crown copyright and database right 2026; ONS 2026";
  function polygons(geometry) {
    if (geometry.type === "Polygon") return [geometry.coordinates];
    if (geometry.type === "MultiPolygon") return geometry.coordinates;
    throw new Error("No polygon boundary found");
  }
  function centre(geometry) {
    let west=Infinity, east=-Infinity, south=Infinity, north=-Infinity;
    for (const p of polygons(geometry)) for (const ring of p) for (const [x,y] of ring) {
      west=Math.min(west,x); east=Math.max(east,x); south=Math.min(south,y); north=Math.max(north,y);
    }
    if (!Number.isFinite(west)) throw new Error("Empty boundary");
    return {lat: Math.round((north+south)/2*1e5)/1e5, lon: Math.round((west+east)/2*1e5)/1e5};
  }
  function rings(geometry, lat, lon, offset) {
    return polygons(geometry).flatMap(p => p.map(r => r.map(([x,y]) => offset(lat,lon,y,x))));
  }
  function fitWidth(rings, aspect) {
    let x=0, y=0;
    for (const r of rings) for (const [a,b] of r) { x=Math.max(x,Math.abs(a)); y=Math.max(y,Math.abs(b)); }
    return Math.max(.5, Math.ceil(2*Math.max(x,y/aspect)*1.035/100)/10);
  }
  function path(rings) {
    const p = new Path2D();
    for (const r of rings) {
      p.moveTo(r[0][0],-r[0][1]);
      for (let i=1;i<r.length;i++) p.lineTo(r[i][0],-r[i][1]);
      p.closePath();
    }
    return p;
  }
  return { CREDIT, centre, rings, fitWidth, path };
});
