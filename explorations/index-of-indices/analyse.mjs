import fs from 'node:fs';
import {validate,rankRows,publishedWeights,compare,compareDomains,spearman,nations} from '../../web/index-of-indices/model.mjs';
const nation=nations[process.argv[4]||'england'];
const rows=validate(JSON.parse(fs.readFileSync(process.argv[2],'utf8')),nation.count,nation.prefix);
const baseline=rankRows(rows,publishedWeights);
const differences=baseline.filter(r=>r.alternativeRank!==r.rank);
const max=Math.max(...baseline.map(r=>Math.abs(r.shift)));
if(max>1)throw Error('Baseline not reproduced within one rank: '+max);
const cutoff=Math.ceil(rows.length/10);
function scenario(name,weights){
 const rs=rankRows(rows,weights), shifts=rs.map(r=>Math.abs(r.shift)).sort((a,b)=>a-b);
 return {name,weights,medianAbsoluteShift:shifts[Math.floor(shifts.length/2)],maxAbsoluteShift:shifts.at(-1),originalGroup:rs.filter(r=>r.rank<=cutoff).length,retained:rs.filter(r=>r.rank<=cutoff&&r.alternativeRank<=cutoff).length,left:rs.filter(r=>r.rank<=cutoff&&r.alternativeRank>cutoff).length,largestMoves:[...rs].sort((a,b)=>Math.abs(b.shift)-Math.abs(a.shift)).slice(0,10).map(({code,name,rank,alternativeRank,shift})=>({code,name,rank,alternativeRank,shift}))};
}
const report={nation:nation.name,n:rows.length,cutoff,baseline:{differentRanks:differences.length,maxAbsoluteShift:max},scenarios:[scenario('Equal',[20,20,20,20,20]),scenario('Agency first',[15,15,15,15,40])],imd:compare(rows),domainComparisons:compareDomains(rows)};
if(report.imd)report.imd.spearman=spearman(rows.map(r=>r.rank),rows.map(r=>r.imd));
if(report.imd)report.imd.largestDisagreements=[...rows].sort((a,b)=>Math.abs(b.rank-b.imd)-Math.abs(a.rank-a.imd)).slice(0,20).map(({code,name,rank,imd})=>({code,name,rank,imd}));
console.log(JSON.stringify(report,null,2));
if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(report,null,2));
