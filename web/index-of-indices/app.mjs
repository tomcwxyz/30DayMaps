import {domains,publishedWeights,normalise,rankRows,validate,compare,compareDomains,nations} from './model.mjs';
const $=id=>document.getElementById(id);
const nation=nations[document.documentElement.dataset.nation||'england'];
const dep=nation.deprivation;
const view=document.documentElement.dataset.view||'workbench';
const dataRoot=document.documentElement.dataset.dataRoot||'./data/';
const reduceMotion=()=>document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches;
const validateNational=rows=>validate(rows,nation.count,nation.prefix);
let mode=view==='compare'?'overlap':'alternative', baselineStatus='', comparisonStats=null, domainStats=null, weights=[...publishedWeights], rows=[], ranked=[], lookup=new Map(), geometry=null, layers=[], maps=[], selected=null;
// Purple (weakest) to teal (strongest): readable with common colour-blindness, and no red-for-bad.
const palette=['#4f2459','#6e3f78','#8d6097','#ae88b4','#d2b9d0','#cfe0da','#a3c9c0','#74aaa1','#468a82','#1f6660'];
const colour=(r,n)=>r?palette[Math.min(9,Math.floor((r-1)*10/n))]:'#ccc';
const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
const controls=$('weights')?domains.map((d,i)=>{const label=node('label',d+' '),value=node('output',''),input=document.createElement('input');input.type='range';input.min=0;input.max=100;input.step=.25;input.value=weights[i];label.append(value,input);$('weights').append(label);input.oninput=()=>{const next=[...weights];next[i]=Number(input.value);if(next.some(Boolean)){weights=next;scheduleRefresh();}else input.value=weights[i];};return {input,value};}):[];
let pending=0; function scheduleRefresh(){clearTimeout(pending);pending=setTimeout(refresh,100);}
function preset(w){weights=[...w];controls.forEach((c,i)=>c.input.value=w[i]);refresh();}
if($('reset'))$('reset').onclick=()=>preset(publishedWeights);if($('equal'))$('equal').onclick=()=>preset([20,20,20,20,20]);if($('agency'))$('agency').onclick=()=>preset([15,15,15,15,40]);
if($('mode')){$('mode').value=mode;$('mode').onchange=e=>{mode=e.target.value;refresh();};}
function details(code){selected=code;const r=lookup.get(code);$('detail').textContent=r? (r.name||r.code)+' — published rank '+r.rank.toLocaleString()+'; experimental rank '+r.alternativeRank.toLocaleString()+'; '+dep+' '+(r.imd??'not loaded')+'. Movement towards weaker outcomes: '+r.shift.toLocaleString()+'. Domain ranks: '+domains.map((d,i)=>d+' '+r.domains[i].toLocaleString()).join('; '):'';}
function renderTable(target,rs,fields){if(!target)return;const table=document.createElement('table'),head=document.createElement('tr');fields.forEach(([label])=>head.append(node('th',label)));table.append(head);rs.forEach(r=>{const tr=document.createElement('tr');fields.forEach(([,get])=>tr.append(node('td',get(r))));table.append(tr);});target.replaceChildren(table);}
function refresh(){const w=normalise(weights);controls.forEach((c,i)=>c.value.textContent=(w[i]*100).toFixed(2)+'%');if(!rows.length)return;
 ranked=rankRows(rows,weights);lookup=new Map(ranked.map(r=>[r.code,r]));
 if(!baselineStatus){const baseline=rankRows(rows,publishedWeights), discrepancies=baseline.filter(r=>r.rank!==r.alternativeRank).length;const maxDelta=baseline.reduce((m,r)=>Math.max(m,Math.abs(r.rank-r.alternativeRank)),0);baselineStatus='Published-weight reconstruction: '+discrepancies.toLocaleString()+' rank differences; maximum '+maxDelta+'.';comparisonStats=compare(rows);domainStats=compareDomains(rows);if(domainStats)renderTable($('domain-comparison'),domainStats,[['Domain',r=>r.name],['Rank correlation',r=>r.correlation?.toFixed(3)??'Not defined'],['Weakest group',r=>r.weakest],['Also in lowest '+dep+' group',r=>r.overlap],['Overlap',r=>r.overlapPercent==null?'—':r.overlapPercent.toFixed(1)+'%']]);else if($('domain-comparison'))$('domain-comparison').textContent='Complete '+dep+' ranks not loaded.';}
 for(const o of ($('mode')?.options||[]))if(o.value!=='alternative')o.disabled=!comparisonStats;
 if(!comparisonStats&&mode!=='alternative'){mode='alternative';if($('mode'))$('mode').value=mode;}
 const cutoff=Math.ceil(rows.length/10), left=ranked.filter(r=>r.rank<=cutoff&&r.alternativeRank>cutoff).length;
 $('status').textContent=rows.length.toLocaleString()+' neighbourhoods. '+baselineStatus+' '+left.toLocaleString()+' of the original lowest '+cutoff.toLocaleString()+' leave that group under your weights.';
 if($('weight-summary')){$('weight-number').textContent=left.toLocaleString();$('weight-denominator').textContent='of the '+cutoff.toLocaleString()+' neighbourhoods in the bottom 10% drop out when you use these weights.';}
 if($('overlap-summary')&&comparisonStats){const c=comparisonStats;const union=c.g+c.m-c.overlap;const percent=100*c.overlap/c.g;$('overlap-number').textContent=percent.toFixed(1)+'%';$('overlap-description').textContent='of the bottom 10% on the Good Place Index are also in the most deprived 10% on '+dep+'.';for(const [id,value] of [['gpi-only',c.g-c.overlap],['both',c.overlap],['dep-only',c.m-c.overlap]]){const bar=$(id+'-segment');bar.style.width=(100*value/union)+'%';$(id+'-count').textContent=value.toLocaleString();} $('overlap-dep-label').textContent=dep+' only';}
 renderTable($('movements'),[...ranked].sort((a,b)=>Math.abs(b.shift)-Math.abs(a.shift)).slice(0,10),[['Area',r=>r.name||r.code],['Published',r=>r.rank],['Alternative',r=>r.alternativeRank],['Movement',r=>r.shift]]);
 const c=comparisonStats;if($('comparison'))$('comparison').textContent=c?'National rank correlation: '+c.correlation.toFixed(3)+'. Weakest decile overlap: '+c.overlap.toLocaleString()+' of '+c.g.toLocaleString()+' GPI areas ('+(100*c.overlap/c.g).toFixed(1)+'%).':'Complete '+dep+' ranks not loaded.';
 $('left-title').textContent=mode.startsWith('domain')?dep+' 2025':'Published GPI';
 $('right-title').textContent=mode.startsWith('domain')?domains[Number(mode.slice(6))]:{alternative:'Experimental GPI',imd:dep+' 2025',difference:'Rank difference',overlap:'Lowest 10% overlap'}[mode];
 $('legend').textContent=mode==='difference'?'Blue: '+dep+' ranks it worse. Orange: the Good Place Index ranks it worse. The darker the colour, the bigger the gap. Grey: no '+dep+' data.':mode==='overlap'?'Purple: in the bottom 10% on both. Blue: '+dep+' only. Orange: GPI only. Light grey: neither. Dark grey: no data.':'Each colour is a tenth of the ranking. Purple is weakest, teal is strongest.';
 if(c&&$('disagreements')&&$('disagreements').childElementCount===0)renderTable($('disagreements'),[...rows].sort((a,b)=>Math.abs(b.rank-b.imd)-Math.abs(a.rank-a.imd)).slice(0,20),[['Neighbourhood',r=>r.name||r.code],['GPI',r=>r.rank],[dep,r=>r.imd],[dep+' − GPI',r=>r.imd-r.rank]]);
 layers.forEach((l,i)=>l.setStyle(f=>style(f,i)));if(selected)details(selected);
}
function codeOf(f){return f.properties.LSOA21CD||f.properties.lsoa21cd||f.properties.code;}
function style(f,i){const r=lookup.get(codeOf(f));let fill=colour(r&&(i?r.alternativeRank:r.rank),rows.length);if(mode.startsWith('domain')){fill=colour(r&&(i?r.domains[Number(mode.slice(6))]:r.imd),rows.length);}else if(i&&mode!=='alternative'){if(!r||r.imd==null)fill='#888';else if(mode==='imd')fill=colour(r.imd,rows.length);else if(mode==='difference'){const d=r.imd-r.rank;const opacity=Math.min(1,Math.abs(d)/(rows.length*20000/33755));fill=d<0? blend('#f3f0e6','#27648b',opacity):blend('#f3f0e6','#b65b29',opacity);}else{const c=Math.ceil(rows.length/10),g=r.rank<=c,m=r.imd<=c;fill=g&&m?'#765289':g?'#b65b29':m?'#27648b':'#e5e4df';}}return {color:'#fff',weight:.15,fillColor:fill,fillOpacity:.9};}
function blend(a,b,t){const parts=[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0'));return '#'+parts.join('');}
function buildMaps(){if(!geometry||!rows.length)return;if(!window.L){$('status').textContent+=' Map library unavailable.';return;}
 const codes=new Set(geometry.features.map(codeOf));if(codes.size!==rows.length||geometry.features.length!==rows.length||rows.some(r=>!codes.has(r.code)))throw Error('Boundary coverage must match all national LSOAs exactly.');
 layers.forEach(l=>l.remove());if(!maps.length){maps=['left','right'].map(id=>L.map(id,{preferCanvas:true,zoomAnimation:!reduceMotion(),fadeAnimation:!reduceMotion(),markerZoomAnimation:!reduceMotion()}).setView([52.7,-1.6],6));let syncing=false;maps.forEach((m,i)=>m.on('moveend',()=>{if(syncing)return;syncing=true;maps[1-i].setView(m.getCenter(),m.getZoom(),{animate:false});syncing=false;}));}
 layers=maps.map((m,i)=>L.geoJSON(geometry,{style:f=>style(f,i),onEachFeature:(f,l)=>l.on('click',()=>details(codeOf(f)))}).addTo(m));
 maps[0].fitBounds(layers[0].getBounds(),{animate:!reduceMotion()});}
async function load(input,fn){try{const file=input.files[0];if(file)fn(JSON.parse(await file.text()));}catch(e){$('status').textContent=e.message;}}
$('data').onchange=e=>load(e.target,value=>{rows=validateNational(value);baselineStatus='';$('disagreements')?.replaceChildren();refresh();buildMaps();});
$('geo').onchange=e=>load(e.target,value=>{if(value.type!=='FeatureCollection'||!Array.isArray(value.features))throw Error('Expected a GeoJSON FeatureCollection');geometry=value;buildMaps();});
$('search').oninput=e=>{const term=e.target.value.trim().toLowerCase();$('matches').replaceChildren();if(term.length<3)return;ranked.filter(r=>(r.code+' '+(r.name||'')+' '+(r.authority||'')).toLowerCase().includes(term)).slice(0,8).forEach(r=>{const b=node('button',r.name||r.code);b.onclick=()=>{details(r.code);const l=layers[0]?.getLayers().find(l=>codeOf(l.feature)===r.code);if(l)maps[0].fitBounds(l.getBounds(),{animate:!reduceMotion()});};$('matches').append(b);});};
refresh();

// Load prepared release data, retaining local file fallback.
async function autoLoad(){try{const data=await fetch(dataRoot+'national-ranks.json');if(!data.ok)throw Error('National release data not available');if(!rows.length){rows=validateNational(await data.json());refresh();}const geo=await fetch(dataRoot+'boundaries.geojson');if(!geo.ok)throw Error('Map boundaries not available; national statistics are loaded');if(!geometry){geometry=await geo.json();buildMaps();}}catch(e){$('status').textContent+=' '+e.message+'. Local files can be loaded above.';}}
autoLoad();
