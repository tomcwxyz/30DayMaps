/* Footprints colour palettes. Bands are decorative footprint area classes, not building use. */
(function(root,factory){
  if(typeof module==="object" && module.exports) module.exports=factory();
  else root.FootprintsThemes=factory();
})(typeof self!=="undefined"?self:this,function(){
  const themes = {
  "paper": {
    "ink": "#1E353B",
    "bg": "#F7F6F0",
    "muted": "#8A9B9B",
    "label": "Paper",
    "group": "Classic"
  },
  "night": {
    "ink": "#EDE6D6",
    "bg": "#17252B",
    "muted": "#7F9399",
    "label": "Night",
    "group": "Classic"
  },
  "blue": {
    "ink": "#F1F5F7",
    "bg": "#1F4A66",
    "muted": "#9DB5C4",
    "label": "Blueprint",
    "group": "Classic"
  },
  "teal": {
    "ink": "#EAF4F1",
    "bg": "#145C5E",
    "muted": "#8EBDB9",
    "label": "Teal",
    "group": "Classic"
  },
  "red": {
    "ink": "#FCEFE6",
    "bg": "#9A2C25",
    "muted": "#E2A497",
    "label": "Red",
    "group": "Classic"
  },
  "ink": {
    "ink": "#111111",
    "bg": "#FFFFFF",
    "muted": "#888888",
    "label": "Ink",
    "group": "Classic"
  },
  "sage": {
    "ink": "#3E6654",
    "bg": "#F2F1E4",
    "muted": "#637B69",
    "label": "Sage",
    "group": "Coloured ink"
  },
  "clay": {
    "ink": "#A44330",
    "bg": "#F7EBDD",
    "muted": "#916F60",
    "label": "Terracotta",
    "group": "Coloured ink"
  },
  "cobalt": {
    "ink": "#244ABA",
    "bg": "#F7F4E8",
    "muted": "#62739E",
    "label": "Cobalt",
    "group": "Coloured ink"
  },
  "plum": {
    "ink": "#673858",
    "bg": "#F4E9E9",
    "muted": "#907080",
    "label": "Plum",
    "group": "Coloured ink"
  },
  "ochre": {
    "ink": "#795014",
    "bg": "#F7F0D8",
    "muted": "#8B774D",
    "label": "Ochre",
    "group": "Coloured ink"
  },
  "mint": {
    "ink": "#9BE5CD",
    "bg": "#163F3D",
    "muted": "#89B5AC",
    "label": "Mint",
    "group": "Coloured ink"
  },
  "coral": {
    "ink": "#FF9A83",
    "bg": "#222C46",
    "muted": "#A4ACC0",
    "label": "Coral",
    "group": "Coloured ink"
  },
  "gold": {
    "ink": "#E7BC67",
    "bg": "#282B30",
    "muted": "#A8A39B",
    "label": "Gold",
    "group": "Coloured ink"
  },
  "lavender": {
    "ink": "#D5B8F0",
    "bg": "#292338",
    "muted": "#A99CB9",
    "label": "Lavender",
    "group": "Coloured ink"
  },
  "rose": {
    "ink": "#F6C3D5",
    "bg": "#522E43",
    "muted": "#B99AAE",
    "label": "Rose",
    "group": "Coloured ink"
  },
  "coast": {
    "ink": "#224F60",
    "bg": "#F4F0E4",
    "muted": "#637B81",
    "label": "Coast",
    "group": "Multicolour",
    "bands": [
      "#518F91",
      "#326778",
      "#B4553C"
    ]
  },
  "dusk": {
    "ink": "#F5E4D8",
    "bg": "#22283B",
    "muted": "#A4A6BA",
    "label": "Dusk",
    "group": "Multicolour",
    "bands": [
      "#E9B6AA",
      "#F1D8AE",
      "#99C9CA"
    ]
  },
  "garden": {
    "ink": "#304A35",
    "bg": "#F4F0E2",
    "muted": "#71806D",
    "label": "Garden",
    "group": "Multicolour",
    "bands": [
      "#769771",
      "#46765D",
      "#A75439"
    ]
  },
  "festival": {
    "ink": "#F6F0DD",
    "bg": "#25304B",
    "muted": "#A9AEC1",
    "label": "Festival",
    "group": "Multicolour",
    "bands": [
      "#E6B85E",
      "#ED907B",
      "#87CAD0"
    ]
  },
  "gingerbread": {
    "ink": "#8D512D",
    "bg": "#FFF6E7",
    "muted": "#815B3D",
    "label": "Gingerbread & Icing",
    "group": "Seasonal",
    "bands": [
      "#C99157",
      "#B77943",
      "#8D512D"
    ]
  },
  "icing": {
    "ink": "#FFFCF5",
    "bg": "#8D512D",
    "muted": "#F0D8B9",
    "label": "Icing on Gingerbread",
    "group": "Seasonal"
  },
  "christmas": {
    "ink": "#234B37",
    "bg": "#FFF6E4",
    "muted": "#74644E",
    "label": "Christmas",
    "group": "Seasonal",
    "bands": [
      "#487454",
      "#A52E38",
      "#B38336"
    ]
  },
  "holly": {
    "ink": "#F9EFDA",
    "bg": "#163D30",
    "muted": "#C1C9A5",
    "label": "Holly & Berries",
    "group": "Seasonal",
    "bands": [
      "#F4E6C5",
      "#D3A24E",
      "#DE676A"
    ]
  },
  "winter": {
    "ink": "#EAF4F8",
    "bg": "#233B58",
    "muted": "#A9BED0",
    "label": "Winter Wonderland",
    "group": "Seasonal",
    "bands": [
      "#B1CBDD",
      "#EAF4F8",
      "#D5B77B"
    ]
  },
  "candycane": {
    "ink": "#A52736",
    "bg": "#FFFAF0",
    "muted": "#8B5C5F",
    "label": "Candy Cane",
    "group": "Seasonal",
    "bands": [
      "#D9858B",
      "#C64A55",
      "#A52736"
    ]
  }
};
  const thresholds = [75,250]; // square metres, net polygon area
  function band(area){return area < thresholds[0] ? 0 : area < thresholds[1] ? 1 : 2;}
  return {themes,thresholds,band};
});
