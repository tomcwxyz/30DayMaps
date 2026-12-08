/* City gallery compositions: the thumbnail and selected artwork use exactly the same preset. */
(function(root,factory){
  if(typeof module==="object"&&module.exports)module.exports=factory();
  else root.StudioPresets=factory();
})(typeof self!=="undefined"?self:this,function(){
  const styles={
    london:["fingerprint","paper",150],
    newcastle:["collection","coast",100],
    edinburgh:["constellation","gold",150],
    paris:["pattern","rose",120],
    amsterdam:["heart","clay",150],
    venice:["constellation","teal",150],
    barcelona:["collection","garden",200],
    rome:["fingerprint","ochre",100],
    munich:["pattern","sage",120],
    berlin:["collection","blue",100],
    copenhagen:["heart","dusk",150],
    "new-york":["constellation","night",200],
    sydney:["pattern","coral",120],
    tokyo:["fingerprint","cobalt",150]
  };
  function forCity(city){
    const [mode,theme,count]=styles[city.slug]||["collection","garden",150];
    return {lat:city.lat,lon:city.lon,width_km:city.width_km,name:city.title,title:city.title,subtitle:"",paper:"A3",mode,theme,count,selection:"largest",scale:"normalised",seed:1,city:city.slug};
  }
  return {forCity};
});
