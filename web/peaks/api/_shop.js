"use strict";
const fs = require("fs");
const path = require("path");
const { shopFrom } = require("../../shop/shop");

function loadShop() {
  const file = process.env.SHOP_JSON || path.join(__dirname, "..", "shop.json");  // override for local tests
  const config = JSON.parse(fs.readFileSync(file, "utf8"));
  const frames = require("../../shop/frames.json");
  return shopFrom({ ...config, frames: { ...frames, enabled: frames.enabled && !process.env.SHOP_JSON } });
}

module.exports = { loadShop };
