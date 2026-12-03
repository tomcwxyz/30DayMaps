export const relationshipKinds = {
  organisation: {label:'Organisation', colour:'#697985', dash:''},
  input: {label:'Named input or source family', colour:'#267769', dash:''},
  family: {label:'Index family', colour:'#9b642d', dash:'8 4'},
  method: {label:'Shared or adapted method', colour:'#3f6f9a', dash:'12 4 2 4'},
  concept: {label:'Similar theme only', colour:'#876f98', dash:'2 5'}
};

export const defaultKinds = ['organisation','input','family','method'];

export function buildLineage(catalogue, kinds = defaultKinds) {
  const indices = catalogue.indices.map(i=>({id:i.id,label:i.name,edition:i.edition,kind:'index',column:1,index:i}));
  const ids = new Set(indices.map(i=>i.id));
  if(ids.size!==indices.length) throw Error('Duplicate index identifier');
  const sources = new Map(), edges = [], seen = new Set();
  for(const [n,l] of catalogue.links.entries()){
    if(!ids.has(l.to)||!relationshipKinds[l.kind]||!l.from||!l.note||!/^https:\/\//.test(l.source))throw Error('Invalid lineage relationship '+n);
    const sourceId='source:'+l.from;
    const key=[sourceId,l.to,l.kind].join('|');
    if(seen.has(key))throw Error('Duplicate lineage relationship '+key);
    seen.add(key);
    if(!kinds.includes(l.kind))continue;
    const column=l.kind==='organisation'?0:2;
    if(sources.has(sourceId)&&sources.get(sourceId).column!==column)throw Error('Ambiguous source node: '+l.from);
    sources.set(sourceId,{id:sourceId,label:l.from,kind:column===0?'organisation':'evidence',column});
    edges.push({...l,id:'edge:'+n,from:sourceId,sourceLabel:l.from});
  }
  return {nodes:[...sources.values(),...indices],edges};
}

export function connected(graph, selected){
  if(!selected)return {nodes:new Set(graph.nodes.map(n=>n.id)),edges:new Set(graph.edges.map(e=>e.id))};
  const links=graph.edges.filter(e=>e.from===selected||e.to===selected);
  return {nodes:new Set([selected,...links.flatMap(e=>[e.from,e.to])]),edges:new Set(links.map(e=>e.id))};
}

export function sharedSources(graph,selected){
  const related=new Map();
  const own=graph.edges.filter(e=>e.to===selected);
  for(const e of own)for(const other of graph.edges.filter(x=>x.from===e.from&&x.to!==selected)){
    if(!related.has(other.to))related.set(other.to,[]);
    related.get(other.to).push({source:e.sourceLabel,kinds:[e.kind,other.kind],type:e.type+' / '+other.type});
  }
  return related;
}
