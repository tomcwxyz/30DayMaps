"use strict";
// GET /api/config: what the page may offer for sale. Never exposes the Stripe key.
const { loadShop } = require("./_shop");
const { LIMITS } = require("./_recipe");
const { makeConfig } = require("../../shop/config");

const base = makeConfig({ loadShop, limits: LIMITS });
module.exports = base;
