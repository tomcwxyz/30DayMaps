// The recipe: everything needed to re-render a customer's print exactly.
// Kept small so it fits in one Stripe metadata value (500 characters).
"use strict";

const PAPERS = ["A4", "A3", "A2", "A1", "50x70", "square"];
const THEMES = Object.keys(require("../lib/themes").themes);
const LIMITS = { name: 60, title: 60, subtitle: 140, kicker: 40 };
const MAX_JSON = 500;
const MA = require("../lib/annotations");

function cleanText(value, max) {
  if (value == null) return "";
  if (typeof value !== "string") throw new Error("Text fields must be text");
  const text = value.normalize("NFC").replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, " ").replace(/\s+/g, " ").trim();
  if ([...text].length > max) throw new Error(`Text is too long (max ${max} characters)`);
  return text;
}

function num(value, lo, hi, what) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < lo || n > hi) throw new Error(`${what} is out of range`);
  return n;
}

// Returns a clean recipe or throws an Error with a message safe to show customers.
function validateRecipe(input) {
  if (!input || typeof input !== "object") throw new Error("Missing design");
  const boundary = input.boundary == null ? null : input.boundary;
  if (boundary !== null && (typeof boundary !== "string" || !/^[ENSW]\d{8}$/.test(boundary))) throw new Error("Unknown council boundary");
  const r = {
    v: 1,
    lat: Math.round(num(input.lat, -85, 85, "Latitude") * 1e5) / 1e5,
    lon: Math.round(num(input.lon, -180, 180, "Longitude") * 1e5) / 1e5,
    name: cleanText(input.name, LIMITS.name) || "Place",
    title: cleanText(input.title, LIMITS.title),
    subtitle: cleanText(input.subtitle, LIMITS.subtitle),
    kicker: cleanText(input.kicker, LIMITS.kicker),
    paper: String(input.paper),
    orient: input.orient === "landscape" ? "landscape" : "portrait",
    width_km: Math.round(num(input.width_km, 0.5, boundary ? 45 : 20, "Width") * 10) / 10,
    theme: String(input.theme),
    source: "osm",  // print what the customer saw: the web page uses OpenStreetMap
  };
  if (boundary) { r.boundary = boundary; r.outline = input.outline === true; if (input.context === true) r.context = true; }
  const annotations = MA.validate(input.annotations);
  if (annotations.length) {
    r.annotation_count = annotations.length;
    if(boundary && annotations.some(a=>a.style==="building"))throw Error("Building highlights are for town and street maps");
    const [w,h] = ({A4:[210,297],A3:[297,420],A2:[420,594],A1:[594,841],"50x70":[500,700],square:[300,300]})[r.paper] || [0,0];
    const [pw,ph] = r.orient==="landscape"?[h,w]:[w,h];
    const margin=(boundary ? .04 : .055)*Math.min(pw,ph), pt=Math.min(pw,ph)*.13;
    const head=(pt+pt*.42*2.2+(r.kicker?pt*.32*1.6:0))*25.4/72+margin*.6;
    const g={w:r.width_km*1000,h:r.width_km*1000*(ph-2*margin-head-margin*.9*.6)/(pw-2*margin)};
    for(const a of annotations)if(!MA.inside(...MA.offset(r.lat,r.lon,a.lat,a.lon),g))throw Error(a.label+" is outside the map");
  }
  if (!r.title) throw new Error("Add a title");
  if (!PAPERS.includes(r.paper)) throw new Error("Unknown paper size");
  if (!THEMES.includes(r.theme)) throw new Error("Unknown colours");
  if (JSON.stringify(r).length > MAX_JSON) throw new Error("Design text is too long; shorten the title or subtitle");
  return r;
}

module.exports = { validateRecipe, validateAnnotations: MA.validate, PAPERS, THEMES, LIMITS, MAX_JSON };
