import test from 'node:test';
import assert from 'node:assert/strict';
import {transform,normalise,score,rankRows,compare,publishedWeights,validate,midranks,spearman,compareDomains,nations} from '../web/index-of-indices/model.mjs';
test('appendix G endpoints and orientation',()=>{assert.ok(Math.abs(transform(1,33755)-100)<1e-9);assert.ok(transform(33755,33755)<.001);assert.ok(transform(2,10)>transform(9,10));});
test('weights normalise and reject zero',()=>{assert.deepEqual(normalise([2,2,2,2,2]),[.2,.2,.2,.2,.2]);assert.throws(()=>normalise([0,0,0,0,0]));});
test('weight changes alter rankings and published ranks stay untouched',()=>{const rows=[{code:'E01000001',rank:1,domains:[1,2,2,2,2]},{code:'E01000002',rank:2,domains:[2,1,1,1,1]}];assert.equal(rankRows(rows,[1,0,0,0,0])[0].code,rows[0].code);assert.equal(rankRows(rows,[0,0,0,0,1])[0].code,rows[1].code);assert.equal(rows[0].rank,1);assert.ok(Number.isFinite(score(rows[0].domains,2,publishedWeights)));});
test('partial national data rejected; no misleading partial comparison',()=>{assert.throws(()=>validate([]));assert.equal(compare([{rank:1}]),null);assert.equal(compare([{rank:1,imd:1},{rank:2,imd:2}]).correlation,1);});

test('Spearman uses average ties and handles constant or incomplete series',()=>{
 assert.deepEqual(midranks([5,1,1,3]),[4,1.5,1.5,3]);
 assert.equal(spearman([1,1,3,4],[4,4,2,1]),-1);
 assert.equal(spearman([1,2,3],[1,2,3]),1);
 assert.equal(spearman([1,1,1],[1,2,3]),null);
 assert.equal(spearman([1,2],[1,null]),null);
});
test('domain comparisons use domain ranks and report overlap denominators',()=>{
 const rows=[{imd:1,domains:[1,2,1,2,1]},{imd:2,domains:[2,1,1,2,2]}];
 const d=compareDomains(rows);
 assert.equal(d[0].correlation,1);assert.equal(d[1].correlation,-1);
 assert.equal(d[2].correlation,null);assert.equal(d[2].weakest,2);assert.equal(d[2].overlapPercent,50);
 assert.equal(compareDomains([{domains:[1,1,1,1,1]}]),null);
});

test('nation validation rejects mixed geography even with matching counts',()=>{
 const rows=[{code:'W01000001',rank:1,domains:[1,1,1,1,1]}];
 assert.equal(validate(rows,1,'W'),rows);
 assert.throws(()=>validate(rows,1,'E'));
 assert.equal(nations.wales.count,1917);
 assert.throws(()=>validate(rows,nations.wales.count,nations.wales.prefix));
});
