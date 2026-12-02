import test from 'node:test';
import assert from 'node:assert/strict';
import {criteria,evaluate,defaults} from '../web/index-of-indices/meta-model.mjs';
test('unknown ratings are not zero, and range includes all possible outcomes',()=>{
 assert.deepEqual(evaluate({a:1,b:1},{a:2,b:null}),{coverage:50,knownScore:100,lower:50,upper:100,complete:false});
 assert.deepEqual(evaluate({a:1},{a:null}),{coverage:0,knownScore:null,lower:0,upper:100,complete:false});
 assert.deepEqual(evaluate({a:1,b:1},{a:0,b:2}),{coverage:100,knownScore:50,lower:50,upper:50,complete:true});
});
test('zero-weight criteria do not affect evidence coverage',()=>{
 assert.deepEqual(evaluate({a:0,b:3},{a:null,b:1}),{coverage:100,knownScore:50,lower:50,upper:50,complete:true});
 assert.equal(evaluate({a:0},{a:2}),null);
 assert.throws(()=>evaluate({a:-1},{a:2}));
 assert.throws(()=>evaluate({a:1},{a:3}));
});
test('TPI starter ratings are explicit and unknowns remain unknown',()=>{
 const d=defaults([{id:'tpi'}]);
 assert.equal(Object.keys(d.weights).length,criteria.length);
 assert.equal(d.ratings.tpi.access,1);assert.equal(d.ratings.tpi.participation,null);
 assert.ok(d.notes.tpi.access);
});
