export const domains = ['Opportunities','Wellbeing','Resilience','Trusted connections','Agency'];
export const publishedWeights = [25.5,22.5,22.5,16.25,13.25];
export function normalise(weights) {
  if (weights.length!==5 || weights.some(w=>!Number.isFinite(w)||w<0)) throw Error('Five non-negative weights required');
  const sum=weights.reduce((a,b)=>a+b,0);
  if (!sum) throw Error('At least one weight must be positive');
  return weights.map(w=>w/sum);
}
// Appendix G: rank 1 = weakest outcomes in the source, reverse before transform.
export function transform(rank,n) {
  if (!Number.isInteger(rank)||rank<1||rank>n) throw Error('Invalid domain rank');
  return -23*Math.log1p(-((n+1-rank)/n)*(-Math.expm1(-100/23)));
}
export function score(ranks,n,weights) {
  const w=normalise(weights);
  if (ranks.length!==5) throw Error('Five ranks required');
  return ranks.reduce((s,r,i)=>s+w[i]*transform(r,n),0);
}
export function rankRows(rows,weights) {
  const n=rows.length;
  const w=normalise(weights);
  const sorted=rows.map(r=>({...r,alternativeScore:r.scores ? r.scores.reduce((a,v,i)=>a+v*w[i],0) : score(r.domains,n,weights)})).sort((a,b)=>b.alternativeScore-a.alternativeScore||a.code.localeCompare(b.code));
  let rank=1;
  return sorted.map((r,i)=>{if(i && Math.abs(r.alternativeScore-sorted[i-1].alternativeScore)>1e-10)rank=i+1;return {...r,alternativeRank:rank,shift:r.rank-rank};});
}
export const nations = {england:{count:33755,prefix:'E',name:'England',deprivation:'IMD'},wales:{count:1917,prefix:'W',name:'Wales',deprivation:'WIMD'}};
export function validate(rows,expected=33755,prefix='E') {
  if (!Array.isArray(rows)||rows.length!==expected) throw Error('Expected '+expected+' national LSOAs; do not rank a subset');
  const seen=new Set();
  for(const r of rows) {
    if(!new RegExp('^'+prefix+'010\\d{5}$').test(r.code)||seen.has(r.code)) throw Error('Invalid or duplicate LSOA: '+r.code);
    seen.add(r.code);
    if(!Number.isInteger(r.rank)||r.rank<1||r.rank>expected) throw Error('Invalid published rank: '+r.code);
    if(!Array.isArray(r.domains)||r.domains.length!==5) throw Error('Missing domains: '+r.code);
    if(r.scores!=null && (!Array.isArray(r.scores)||r.scores.length!==5||r.scores.some(v=>!Number.isFinite(v)||v<0||v>100.00001))) throw Error("Invalid transformed scores: "+r.code);
    r.domains.forEach(v=>transform(v,expected));
    if(r.imd!=null && (!Number.isInteger(r.imd)||r.imd<1||r.imd>expected)) throw Error('Invalid IMD rank');
  }
  return rows;
}
export function compare(rows) {
  const matched=rows.filter(r=>r.imd!=null), n=matched.length;
  if(n!==rows.length) return null;
  const avg=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
  const x=avg(matched.map(r=>r.rank)),y=avg(matched.map(r=>r.imd));
  let xy=0,xx=0,yy=0,overlap=0,g=0,m=0;
  const cutoff=Math.ceil(n/10);
  for(const r of matched){const a=r.rank-x,b=r.imd-y;xy+=a*b;xx+=a*a;yy+=b*b; if(r.rank<=cutoff)g++;if(r.imd<=cutoff)m++;if(r.rank<=cutoff&&r.imd<=cutoff)overlap++;}
  return {n,correlation:xy/Math.sqrt(xx*yy),overlap,g,m};
}

/** Re-rank with average ties for Spearman correlation. */
export function midranks(values) {
  const order=values.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v);
  const result=Array(values.length);
  for(let i=0;i<order.length;){
    let j=i+1;while(j<order.length&&order[j].v===order[i].v)j++;
    for(let k=i;k<j;k++)result[order[k].i]=(i+1+j)/2;
    i=j;
  }
  return result;
}
export function spearman(a,b){
  if(a.length!==b.length||a.length<2||a.some(v=>!Number.isFinite(v))||b.some(v=>!Number.isFinite(v)))return null;
  const x=midranks(a),y=midranks(b),mean=(x.length+1)/2;
  let xy=0,xx=0,yy=0;
  for(let i=0;i<x.length;i++){const dx=x[i]-mean,dy=y[i]-mean;xy+=dx*dy;xx+=dx*dx;yy+=dy*dy;}
  return xx&&yy?xy/Math.sqrt(xx*yy):null;
}
export function compareDomains(rows){
  if(!rows.length||rows.some(r=>r.imd==null))return null;
  const imd=rows.map(r=>r.imd),cutoff=Math.ceil(rows.length/10);
  return domains.map((name,i)=>{
    const ranks=rows.map(r=>r.domains[i]);
    const weakest=ranks.filter(r=>r<=cutoff).length;
    const overlap=rows.filter(r=>r.domains[i]<=cutoff&&r.imd<=cutoff).length;
    return {name,correlation:spearman(ranks,imd),weakest,overlap,overlapPercent:weakest?100*overlap/weakest:null};
  });
}
    if(!new RegExp('^'+prefix+'010\\d{5}$').test(r.code)||seen.has(r.code)) throw Error('Invalid or duplicate LSOA: '+r.code);
    seen.add(r.code);
    if(!Number.isInteger(r.rank)||r.rank<1||r.rank>expected) throw Error('Invalid published rank: '+r.code);
    if(!Array.isArray(r.domains)||r.domains.length!==5) throw Error('Missing domains: '+r.code);
    if(r.scores!=null && (!Array.isArray(r.scores)||r.scores.length!==5||r.scores.some(v=>!Number.isFinite(v)||v<0||v>100.00001))) throw Error("Invalid transformed scores: "+r.code);
    r.domains.forEach(v=>transform(v,expected));
    if(r.imd!=null && (!Number.isInteger(r.imd)||r.imd<1||r.imd>expected)) throw Error('Invalid IMD rank');
  }
  return rows;
}
export function compare(rows) {
  const matched=rows.filter(r=>r.imd!=null), n=matched.length;
  if(n!==rows.length) return null;
  const avg=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
  const x=avg(matched.map(r=>r.rank)),y=avg(matched.map(r=>r.imd));
  let xy=0,xx=0,yy=0,overlap=0,g=0,m=0;
  const cutoff=Math.ceil(n/10);
  for(const r of matched){const a=r.rank-x,b=r.imd-y;xy+=a*b;xx+=a*a;yy+=b*b; if(r.rank<=cutoff)g++;if(r.imd<=cutoff)m++;if(r.rank<=cutoff&&r.imd<=cutoff)overlap++;}
  return {n,correlation:xy/Math.sqrt(xx*yy),overlap,g,m};
}

/** Re-rank with average ties for Spearman correlation. */
export function midranks(values) {
  const order=values.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v);
  const result=Array(values.length);
  for(let i=0;i<order.length;){
    let j=i+1;while(j<order.length&&order[j].v===order[i].v)j++;
    for(let k=i;k<j;k++)result[order[k].i]=(i+1+j)/2;
    i=j;
  }
  return result;
}
export function spearman(a,b){
  if(a.length!==b.length||a.length<2||a.some(v=>!Number.isFinite(v))||b.some(v=>!Number.isFinite(v)))return null;
  const x=midranks(a),y=midranks(b),mean=(x.length+1)/2;
  let xy=0,xx=0,yy=0;
  for(let i=0;i<x.length;i++){const dx=x[i]-mean,dy=y[i]-mean;xy+=dx*dy;xx+=dx*dx;yy+=dy*dy;}
  return xx&&yy?xy/Math.sqrt(xx*yy):null;
}
export function compareDomains(rows){
  if(!rows.length||rows.some(r=>r.imd==null))return null;
  const imd=rows.map(r=>r.imd),cutoff=Math.ceil(rows.length/10);
  return domains.map((name,i)=>{
    const ranks=rows.map(r=>r.domains[i]);
    const weakest=ranks.filter(r=>r<=cutoff).length;
    const overlap=rows.filter(r=>r.domains[i]<=cutoff&&r.imd<=cutoff).length;
    return {name,correlation:spearman(ranks,imd),weakest,overlap,overlapPercent:weakest?100*overlap/weakest:null};
  });
}
