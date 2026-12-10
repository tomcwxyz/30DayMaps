"use strict";
// node --test web/peaks/test/*.test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const shopFile = path.join(os.tmpdir(), `peaks-shop-test-${process.pid}.json`);
fs.writeFileSync(shopFile, JSON.stringify({
  currency: "gbp", countries: ["GB"],
  sizes: { A3: { label: "A3 print", price: 2600 }, pano90: { label: "90 × 30 cm", price: 3000 }, pano75: { label: "75 × 25 cm", price: null } },
  shipping: { label: "Free UK delivery", price: 0 },
  digital: { label: "Digital file by email", price: 500, link_days: 30 },
}));
process.env.SHOP_JSON = shopFile;
process.env.STRIPE_SECRET_KEY = "sk_test_x";
process.env.SITE_URL = "https://peaks.example";

const P = require("../lib/polyline.js");
const { validateRecipe, routeMetadata, ROUTE_CHUNK } = require("../api/_recipe");
const checkout = require("../api/checkout");
const config = require("../api/config");
const download = require("../api/download");

const base = { place: "helvellyn", lat: 54.527, lon: -3.0164, name: "Helvellyn", region: "Lake District", style: "poster",
  theme: "paper", labels: true, details: true, title: "Helvellyn", subtitle: "54.5270° N", paper: "A3", orient: "portrait",
  width: 7, detail: 90, rows: 64, seen: "view:helvellyn-from-place-fell", dist: 10, facing: 262, fov: 130, reach: 32, route: 0 };

function res() {
  const r = { statusCode: 0, headers: {} };
  r.setHeader = (k, v) => { r.headers[k] = v; };
  r.status = c => { r.statusCode = c; return r; };
  r.json = b => { r.body = b; return r; };
  return r;
}
function stripe() {
  const sent = [];
  global.fetch = async (url, opts) => { sent.push(Object.fromEntries(new URLSearchParams(opts.body))); return { ok: true, json: async () => ({ url: "https://checkout.stripe.test/x" }) }; };
  return sent;
}
const round = Array.from({ length: 400 }, (_, i) => [54.53 + 0.01 * Math.sin(i / 60), -3.0 + 0.015 * Math.cos(i / 60) + i * 1e-5]);

test("polyline round-trips to about a metre", () => {
  const back = P.decode(P.encode(round));
  assert.strictEqual(back.length, round.length);
  for (let i = 0; i < round.length; i++) { assert.ok(Math.abs(back[i][0] - round[i][0]) < 1e-5); assert.ok(Math.abs(back[i][1] - round[i][1]) < 1e-5); }
});

test("recipe: the run's details ride along only with a route", () => {
  const withRoute = { ...base, route: 400, round: "bob-graham-round", runner: "Jo Bloggs", date: "2026-06-21", time: "23:41:07", stops: true };
  const r = validateRecipe(withRoute);
  assert.deepStrictEqual([r.runner, r.date, r.time, r.stops], ["Jo Bloggs", "2026-06-21", "23:41:07", 1]);
  const own = validateRecipe({ ...withRoute, round: "" });
  assert.strictEqual(own.stops, undefined);
  const none = validateRecipe({ ...base, runner: "Jo", date: "2026-06-21" });
  assert.strictEqual(none.runner, undefined); assert.strictEqual(none.date, undefined);
  assert.throws(() => validateRecipe({ ...withRoute, date: "21/06/2026" }), /date/);
  assert.throws(() => validateRecipe({ ...withRoute, time: "<b>" }), /time/);
  assert.throws(() => validateRecipe({ ...withRoute, runner: "x".repeat(41) }), /too long/);
});

test("recipe: every drawing theme can be ordered, and contrast is kept", () => {
  require("../lib/terrain.js"); require("../lib/draw.js");
  for (const theme of Object.keys(globalThis.PeaksDraw.THEMES)) assert.strictEqual(validateRecipe({ ...base, theme }).theme, theme);
  assert.strictEqual(validateRecipe({ ...base, contrast: "bold" }).contrast, "bold");
  assert.strictEqual(validateRecipe({ ...base, contrast: "loud" }).contrast, undefined);
});

test("fit thins a route until it fits", () => {
  const long = Array.from({ length: 20000 }, (_, i) => [54 + i * 1e-5 + 1e-4 * Math.sin(i), -3 + i * 2e-5]);
  const f = P.fit(long, 19200);
  assert.ok(f.encoded.length <= 19200 && f.points.length < long.length);
});

test("UTMB: a renamed long preset fits both limits and can open checkout", async () => {
  const gpx = fs.readFileSync(path.join(__dirname, "../routes/utmb.gpx"), "utf8");
  const points = Array.from(gpx.matchAll(/<trkpt\s+lat="([^"]+)"\s+lon="([^"]+)"/g), m => [Number(m[1]), Number(m[2])]);
  assert.ok(points.length > P.ROUTE_MAX_POINTS);
  const old = P.fit(points, 19200, Infinity);
  assert.ok(old.points.length > P.ROUTE_MAX_POINTS, "fixture reproduces the former checkout failure");
  const fitted = P.fit(points, 19200);
  assert.ok(fitted.points.length <= P.ROUTE_MAX_POINTS);
  assert.ok(fitted.encoded.length <= 19200);
  assert.deepStrictEqual(P.decode(fitted.encoded).length, fitted.points.length);
  const sent = stripe(), r = res();
  const recipe = { ...base, place: "", name: "UTMB", region: "", title: "Tour du Mont Blanc",
    subtitle: "Around Mont Blanc from Chamonix", lat: 45.875, lon: 6.91, round: "utmb", route: fitted.points.length };
  await checkout({ method: "POST", body: { recipe, route: fitted.encoded, product: "print" }, headers: {} }, r);
  assert.strictEqual(r.statusCode, 200, JSON.stringify(r.body));
  assert.match(sent[0]["line_items[0][price_data][product_data][name]"], /Tour du Mont Blanc/);
  const chunks = Object.keys(sent[0]).filter(k => /^metadata\[route_\d+\]$/.test(k)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
  assert.strictEqual(chunks.map(k => sent[0][k]).join(""), fitted.encoded);
});

test("Tour du Mont Blanc: distinct walking preset, closed route and checkout", async () => {
  const places = JSON.parse(fs.readFileSync(path.join(__dirname, "../places.json"), "utf8"));
  const preset = places.routes.find(x => x.slug === "tour-du-mont-blanc");
  assert.ok(preset);
  assert.strictEqual(preset.title, "Tour du Mont Blanc");
  const gpx = fs.readFileSync(path.join(__dirname, "../routes/tour-du-mont-blanc.gpx"), "utf8");
  const points = Array.from(gpx.matchAll(/<trkpt\s+lat="([^"]+)"\s+lon="([^"]+)"/g), m => [Number(m[1]), Number(m[2])]);
  assert.ok(points.length > P.ROUTE_MAX_POINTS);
  assert.deepStrictEqual(points[0], points.at(-1));
  assert.notStrictEqual(gpx, fs.readFileSync(path.join(__dirname, "../routes/utmb.gpx"), "utf8"));
  const fitted = P.fit(points, 19200);
  assert.ok(fitted.points.length <= P.ROUTE_MAX_POINTS);
  assert.ok(fitted.encoded.length <= 19200);
  const recipe = { ...base, place: "", name: preset.name, region: "", title: preset.title, subtitle: preset.subtitle,
    lat: 45.875, lon: 6.91, round: preset.slug, route: fitted.points.length };
  for (const product of ["print", "digital"]) {
    const sent = stripe(), r = res();
    await checkout({ method: "POST", body: { recipe, route: fitted.encoded, product }, headers: {} }, r);
    assert.strictEqual(r.statusCode, 200, JSON.stringify(r.body));
    assert.match(sent[0]["line_items[0][price_data][product_data][name]"], /Tour du Mont Blanc/);
    const chunks = Object.keys(sent[0]).filter(k => /^metadata\[route_\d+\]$/.test(k)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
    assert.strictEqual(chunks.map(k => sent[0][k]).join(""), fitted.encoded);
  }
});

test("recipe: clean, bounded, and checked for the style", () => {
  const r = validateRecipe(base);
  assert.strictEqual(r.labels, 1); assert.strictEqual(r.place, "helvellyn");
  assert.ok(JSON.stringify(r).length <= 500);
  assert.throws(() => validateRecipe({ ...base, style: "cubist" }), /style/);
  assert.throws(() => validateRecipe({ ...base, paper: "pano90" }), /paper/);
  assert.throws(() => validateRecipe({ ...base, style: "panorama", paper: "A3" }), /paper/);
  assert.doesNotThrow(() => validateRecipe({ ...base, style: "panorama", paper: "pano90" }));
  assert.throws(() => validateRecipe({ ...base, title: "" }), /title/);
  assert.throws(() => validateRecipe({ ...base, width: 500 }), /range/);
  assert.throws(() => validateRecipe({ ...base, style: "skyline", route: 10 }), /skyline/);
  assert.strictEqual(validateRecipe({ ...base, place: "../../etc" }).place, "");
  assert.strictEqual(validateRecipe({ ...base, seen: "<script>" }).seen, "S");
});

test("route: must match the recipe, stay on the map and fit in Stripe", () => {
  const enc = P.encode(round);
  const r = validateRecipe({ ...base, route: round.length });
  const meta = routeMetadata(enc, r);
  assert.strictEqual(Object.values(meta).join(""), enc);
  assert.ok(Object.values(meta).every(v => v.length <= ROUTE_CHUNK));
  assert.throws(() => routeMetadata(enc, { ...r, route: 5 }), /damaged/);
  assert.throws(() => routeMetadata("", r), /missing/);
  assert.throws(() => routeMetadata(P.encode([[54, -3], [56, -3]]), { ...r, route: 2 }), /across/);
  assert.deepStrictEqual(routeMetadata(undefined, validateRecipe(base)), {});
});

test("checkout: print order carries recipe, shop and route; prices from shop.json", async () => {
  const sent = stripe(); const r = res();
  const enc = P.encode(round);
  await checkout({ method: "POST", body: { recipe: { ...base, route: round.length }, route: enc, product: "print" }, headers: {} }, r);
  assert.strictEqual(r.statusCode, 200);
  const p = sent[0];
  assert.strictEqual(p["metadata[shop]"], "peaks");
  assert.strictEqual(p["payment_intent_data[metadata][shop]"], "peaks");
  assert.strictEqual(p["line_items[0][price_data][unit_amount]"], "2600");
  assert.match(p["line_items[0][price_data][product_data][name]"], /^Peaks print: Helvellyn/);
  assert.match(p["line_items[0][price_data][product_data][description]"], /your route/);
  const chunks = Object.keys(p).filter(k => /^metadata\[route_\d+\]$/.test(k)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0]);
  assert.strictEqual(chunks.map(k => p[k]).join(""), enc);
  assert.ok(!Object.keys(p).some(k => k.startsWith("payment_intent_data[metadata][route")));  // the payment keeps room for progress notes
  assert.ok(Object.keys(p).filter(k => k.startsWith("metadata[")).length <= 50);
});

test("checkout: a panorama sheet sells as a print when it has a price, else digital only", async () => {
  const sent = stripe();
  const pano = { ...base, style: "panorama", paper: "pano90" };
  let r = res(); await checkout({ method: "POST", body: { recipe: pano, product: "print" }, headers: {} }, r);
  assert.strictEqual(r.statusCode, 200);
  assert.strictEqual(sent[0]["line_items[0][price_data][unit_amount]"], "3000");
  assert.match(sent[0]["line_items[0][price_data][product_data][description]"], /panoramic/);
  r = res(); await checkout({ method: "POST", body: { recipe: { ...pano, paper: "pano75" }, product: "print" }, headers: {} }, r);
  assert.strictEqual(r.statusCode, 400);
  r = res(); await checkout({ method: "POST", body: { recipe: { ...pano, paper: "pano75" }, product: "digital" }, headers: {} }, r);
  assert.strictEqual(r.statusCode, 200);
  assert.throws(() => validateRecipe({ ...pano, paper: "pano60" }), /paper/);
});

test("config lists what's on sale and never the key", () => {
  const r = res(); config({}, r);
  assert.deepStrictEqual(Object.keys(r.body.sizes), ["A3", "pano90"]);
  assert.ok(!JSON.stringify(r.body).includes("sk_test"));
});

test("download links are checked the same way as footprints", async () => {
  process.env.DOWNLOAD_SECRET = "s3cret";
  const out = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } };
  await download({ url: "/api/download?f=digital/pi_1-print.png&x=1&s=nope" }, out);
  assert.strictEqual(out.statusCode, 403);
  assert.match(out.body, /Peaks download/);
});

test("a loop that ends where it starts keeps its shape when thinned", () => {
  const loop = [];
  for (let i = 0; i <= 400; i++) { const a = i / 400 * 2 * Math.PI; loop.push([54.5 + 0.05 * Math.sin(a), -3.1 + 0.08 * (1 - Math.cos(a))]); }
  const s = P.simplify(loop, 5);
  assert.ok(s.length > 20, `kept ${s.length} points`);
  const f = P.fit(loop, 19200);
  assert.ok(f.points.length > 20);
});

test("a ready-made round is kept only with its route", () => {
  assert.strictEqual(validateRecipe({ ...base, route: 120, round: "bob-graham-round" }).round, "bob-graham-round");
  assert.strictEqual(validateRecipe({ ...base, round: "bob-graham-round" }).round, "");
  assert.strictEqual(validateRecipe({ ...base, route: 120, round: "<script>" }).round, "");
});
