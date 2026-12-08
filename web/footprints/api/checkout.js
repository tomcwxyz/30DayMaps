"use strict";
// POST /api/checkout {recipe, product}: see web/shop/checkout.js.
const { loadShop } = require("./_shop");
const { validateRecipe, validateAnnotations } = require("./_recipe");
const { makeCheckout } = require("../../shop/checkout");

module.exports = makeCheckout({
  loadShop,
  order(body) {
    const recipe = validateRecipe(body.recipe);
    const annotations = validateAnnotations(body.recipe.annotations);
    const sessionMetadata = {};
    if (annotations.length) {
      const json = JSON.stringify(annotations);
      if (json.length <= 500) sessionMetadata.annotations = json;
      else annotations.forEach((a,i)=>{sessionMetadata["annotation_"+i] = JSON.stringify(a);});
    }
    return { recipe, place: recipe.name, paper: recipe.paper, sessionMetadata };
  },
  printName: r => `Footprints print: ${r.title}`,
  printDescription: (r, size) => `${size.label}, ${r.orient} · ${r.theme} colours · ${r.width_km} km across · ${r.name}`,
  digitalName: r => `Footprints digital print: ${r.title}`,
  digitalDescription: r => `High-resolution PNG (sharp printed up to A2) and a PDF that scales to any size, by email · ${r.name}`,
});
