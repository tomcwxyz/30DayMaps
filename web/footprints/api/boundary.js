"use strict";
// Pinned ONS release: do not change without introducing a new recipe version.
const BASE = "https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/Local_Authority_Districts_May_2026_Boundaries_UK_BGC/FeatureServer/0/query";
const CODE = /^[ENSW]\d{8}$/;
module.exports = async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  const send = (status, body) => { res.statusCode = status; res.end(JSON.stringify(body)); };
  if (req.method !== "GET") return send(405, { error: "Use GET" });
  const p = new URL(req.url, "http://localhost").searchParams;
  const code = p.get("code"), q = (p.get("q") || "").trim().replace(/\s+(district|council|borough)$/i, "");
  if (code ? !CODE.test(code) : !q || q.length > 80 || !/^[\p{L}\p{N} .’'&()-]+$/u.test(q)) return send(400, { error: "Enter a council name or valid district code" });
  const where = code ? "LAD26CD = '" + code + "'" : "UPPER(LAD26NM) LIKE '%" + q.toUpperCase().replace(/'/g, "''") + "%'";
  const params = new URLSearchParams({ where, outFields: "LAD26CD,LAD26NM", returnGeometry: code ? "true" : "false", outSR: "4326", f: code ? "geojson" : "json", resultRecordCount: code ? "1" : "25", orderByFields: "LAD26NM" });
  try {
    const response = await fetch(BASE + "?" + params, { signal: AbortSignal.timeout(15000) });
    const data = await response.json();
    if (!response.ok || data.error || !Array.isArray(data.features)) throw new Error("ONS unavailable");
    if (code && (data.features.length !== 1 || !["Polygon","MultiPolygon"].includes(data.features[0].geometry?.type))) return send(404, { error: "Boundary not found" });
    res.setHeader("Cache-Control", "public, max-age=3600, s-maxage=86400");
    return send(200, code ? data.features[0] : data.features.map(f => ({ code: f.attributes.LAD26CD, name: f.attributes.LAD26NM })));
  } catch { return send(502, { error: "Council boundaries are unavailable. Please try again." }); }
};
