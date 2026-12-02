import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildLineage,connected,sharedSources,relationshipKinds} from '../web/index-of-indices/lineage-model.mjs';
const data=JSON.parse(readFileSync(new URL('../web/index-of-indices/catalogue.json',import.meta.url),'utf8'));
test('documented links shown by default; thematic connections explicitly opt-in',()=>{
 const g=buildLineage(data);
 assert.equal(g.nodes.filter(n=>n.kind==='index').length,11);
 assert.equal(g.edges.length,42);
 assert.equal(g.edges.filter(e=>e.kind==='method').length,3);
 assert.ok(!g.edges.some(e=>e.kind==='concept'));
 const all=buildLineage(data,Object.keys(relationshipKinds));
 assert.equal(all.edges.length,47);
 assert.equal(all.edges.filter(e=>e.kind==='concept').length,5);
 assert.ok(all.edges.every(e=>e.note&&e.source.startsWith('https://')));
});
test('index focus selects only directly connected nodes and links',()=>{
 const g=buildLineage(data),c=connected(g,'tpi');
 assert.equal(c.edges.size,2);
 assert.ok(c.nodes.has('source:English Indices of Deprivation series'));
 assert.ok(!c.nodes.has('imd'));
 const related=sharedSources(g,'tpi');
 assert.ok(related.has('imd'));
 assert.ok(related.has('idaci'));
 assert.match(g.edges.find(e=>e.to==='tpi'&&e.kind==='input').note,/before IMD 2025/);
});
test('shared method links indices that share no data',()=>{
 const g=buildLineage(data),related=sharedSources(g,'gpi');
 assert.ok(related.has('ahah'));
 assert.ok(related.get('ahah').every(s=>s.kinds.includes('method')));
 assert.ok(sharedSources(g,'lbn').has('cni'));
});
test('unknown index, evidence-free links and duplicated edges rejected',()=>{
 for(const edit of [l=>({...l,to:'missing'}),l=>({...l,note:''}),l=>({...l,source:'not-a-url'})]){
  assert.throws(()=>buildLineage({...data,links:[edit(data.links[0])]}));
 }
 assert.throws(()=>buildLineage({...data,links:[...data.links,data.links[0]]}));
});
