"use strict";
// What's for sale, from a site's shop.json. Prices always come from here, never the browser.

const EU_COUNTRIES = new Set(["AT","BE","BG","HR","CY","CZ","DK","EE","FI","FR","DE","GR","HU","IE","IT","LV","LT","LU","MT","NL","PL","PT","RO","SK","SI","ES","SE"]);

// Prices are independently approved in cents; no conversion from UK prices.
// Fail closed when the market is disabled or has incomplete configuration.
function euMarket(shop) {
  const eu = shop.eu || {};
  if (eu.enabled !== true || !Array.isArray(eu.countries) || !eu.countries.length ||
      eu.countries.some(c => !EU_COUNTRIES.has(c)) ||
      !Number.isInteger(eu.shipping?.price) || eu.shipping.price < 0 ||
      typeof eu.shipping.label !== "string" || !eu.shipping.label.trim()) return null;
  const markets = {};
  for (const country of [...new Set(eu.countries)]) {
    const sizes = {};
    // Never fall back to another country's prices.
    for (const [key, price] of Object.entries(eu.prices_by_country?.[country] || {})) {
      const s = shop.sizes?.[key];
      if (s?.prodigi_sku && Number.isInteger(s.price) && s.price > 0 &&
          Number.isInteger(price) && price > 0) sizes[key] = { label: s.label, price };
    }
    if (Object.keys(sizes).length) markets[country] = {
      currency: "eur", countries: [country], sizes,
      shipping: { label: eu.shipping.label, price: eu.shipping.price }
    };
  }
  const countries = Object.keys(markets);
  return countries.length ? { countries, markets } : null;
}

function printMarket(shop, country) {
  if (country == null) return { ...shop, countries: shop.countries };
  if (typeof country !== "string") return null;
  if (shop.countries.includes(country)) return { ...shop, countries: [country] };
  if (shop.eu?.countries.includes(country)) return shop.eu.markets[country];
  return null;
}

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
  const eu = euMarket(shop);
  return {
    eu,
    currency: shop.currency || "gbp",
    countries: shop.countries || ["GB"],
    sizes: printOpen ? sizes : {}, shipping: printOpen ? shipping : null, digital,
    note: shop.note || "", digitalNote: shop.digital_note || "",
    // Open for orders only with a Stripe key and something priced to sell.
    open: Boolean(env.STRIPE_SECRET_KEY) && (printOpen || eu !== null || digital !== null),
  };
}

module.exports = { shopFrom, printMarket };
