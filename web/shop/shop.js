"use strict";
// What's for sale, from a site's shop.json. Prices always come from here, never the browser.

function shopFrom(shop, env = process.env) {
  const sizes = {};
  for (const [key, s] of Object.entries(shop.sizes || {})) {
    if (Number.isInteger(s.price) && s.price > 0) sizes[key] = { label: s.label, price: s.price };
  }
  const shipping = Number.isInteger(shop.shipping?.price) && shop.shipping.price >= 0 ? shop.shipping : null;
  const d = shop.digital || {};
  const digital = Number.isInteger(d.price) && d.price > 0
    ? { label: d.label || "Digital file by email", price: d.price, linkDays: d.link_days || 30 } : null;
  // Printed copies need at least one priced size and a delivery price.
  const printOpen = Object.keys(sizes).length > 0 && shipping !== null;
  const frames = shop.frames || {};
  const colours = Array.isArray(frames.colours) ? frames.colours.filter(c => ["black", "natural", "white"].includes(c)) : [];
  const frameSizes = {};
  if (frames.enabled && colours.length && printOpen) {
    for (const [key, s] of Object.entries(frames.sizes || {})) {
      if (sizes[key] && (frames.provider === "printshrimp" ? s.printshrimp_size : s.prodigi_sku) && Number.isInteger(s.price) && s.price > 0)
        frameSizes[key] = { label: s.label, price: s.price };
    }
  }
  const eu = shop.eu || {};
  const euShipping = Number.isInteger(eu.shipping?.price) && eu.shipping.price >= 0 ? eu.shipping : null;
  const euSizes = {}, euFrames = {};
  if (eu.enabled && euShipping && eu.currency === "eur" && eu.countries?.length) {
    for (const [key, price] of Object.entries(eu.sizes || {})) {
      if (sizes[key] && Number.isInteger(price) && price > 0) euSizes[key] = { label: sizes[key].label, price };
    }
    for (const [key, price] of Object.entries(eu.frame_prices || {})) {
      if (frames.provider !== "printshrimp" && frameSizes[key] && Number.isInteger(price) && price > 0) euFrames[key] = { label: frameSizes[key].label, price };
    }
  }
  const euMarket = Object.keys(euSizes).length || Object.keys(euFrames).length
    ? { currency: "eur", countries: eu.countries, shipping: euShipping, sizes: euSizes, frames: euFrames }
    : null;
  return {
    ...(shop.frames || shop.eu ? { frames: frameSizes, frameColours: Object.keys(frameSizes).length ? colours : [], frameProvider: frames.provider || "prodigi", eu: euMarket } : {}),
    currency: shop.currency || "gbp",
    countries: shop.countries || ["GB"],
    sizes: printOpen ? sizes : {}, shipping: printOpen ? shipping : null, digital,
    note: shop.note || "", digitalNote: shop.digital_note || "",
    // Open for orders only with a Stripe key and something priced to sell.
    open: Boolean(env.STRIPE_SECRET_KEY) && (printOpen || digital !== null),
  };
}

module.exports = { shopFrom };
