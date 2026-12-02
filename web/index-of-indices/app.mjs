import {domains,publishedWeights,normalise,rankRows,validate,compare} from './model.mjs';
const $=id=>document.getElementById(id);
let weights=[...publishedWeights], rows=[], ranked=[], lookup=new Map(), geometry=null, layers=[], maps=[], selected=null;
const palette=['#952f45','#b24d58','#c86e68','#dc967e','#e4b598','#e6d4b4','#c6cda9','#9eb696','#72977d','#37634e'];
const colour=(r,n)=>r?palette[Math.min(9,Math.floor((r-1)*10/n))]:'#ccc';
const node=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
const controls=domains.map((d,i)=>{const label=node('label',d+' '),value=node('output',''),input=document.createElement('input');input.type='range';input.min=0;input.max=100;input.step=.25;input.value=weights[i];label.append(value,input);$('weights').append(label);input.oninput=()=>{const next=[...weights];next[i]=Number(input.value);if(next.some(Boolean)){weights=next;refresh();}else input.value=weights[i];};return {input,value};});
function preset(w){weights=[...w];controls.forEach((c,i)=>c.input.value=w[i]);refresh();}
$('reset').onclick=()=>preset(publishedWeights);$('equal').onclick=()=>preset([20,20,20,20,20]);$('agency').onclick=()=>preset([15,15,15,15,40]);
function details(code){selected=code;const r=lookup.get(code);$('detail').textContent=r? (r.name||r.code)+' — published rank '+r.rank.toLocaleString()+'; experimental rank '+r.alternativeRank.toLocaleString()+'; IMD '+(r.imd??'not loaded')+'. Movement towards weaker outcomes: '+r.shift.toLocaleString():'';}
function renderTable(target,rs,fields){const table=document.createElement('table'),head=document.createElement('tr');fields.forEach(([label])=>head.append(node('th',label)));table.append(head);rs.forEach(r=>{const tr=document.createElement('tr');fields.forEach(([,get])=>tr.append(node('td',get(r))));table.append(tr);});target.replaceChildren(table);}
function refresh(){const w=normalise(weights);controls.forEach((c,i)=>c.value.textContent=(w[i]*100).toFixed(2)+'%');if(!rows.length)return;
 ranked=rankRows(rows,weights);lookup=new Map(ranked.map(r=>[r.code,r]));
 const baseline=rankRows(rows,publishedWeights), discrepancies=baseline.filter(r=>r.rank!==r.alternativeRank).length; const maxDelta=baseline.reduce((m,r)=>Math.max(m,Math.abs(r.rank-r.alternativeRank)),0);
 $('status').textContent=rows.length.toLocaleString()+' LSOAs loaded. Published-weight reconstruction: '+discrepancies.toLocaleString()+' rank differences (including possible ties/rounding). '+(discrepancies?'Maximum baseline difference: '+maxDelta+' rank(s). Small differences can result from rounded scores and ties.':'Published ranks reproduced.');
 renderTable($('movements'),[...ranked].sort((a,b)=>Math.abs(b.shift)-Math.abs(a.shift)).slice(0,10),[['Area',r=>r.name||r.code],['Published',r=>r.rank],['Alternative',r=>r.alternativeRank],['Movement',r=>r.shift]]);
 const c=compare(rows);$('comparison').textContent=c?'National rank correlation: '+c.correlation.toFixed(3)+'. Weakest decile overlap: '+c.overlap.toLocaleString()+' of '+c.g.toLocaleString()+' GPI areas ('+(100*c.overlap/c.g).toFixed(1)+'%).':'Complete IMD ranks not loaded.';
 layers.forEach((l,i)=>l.setStyle(f=>style(f,i)));if(selected)details(selected);
}
function codeOf(f){return f.properties.LSOA21CD||f.properties.lsoa21cd||f.properties.code;}
function style(f,i){const r=lookup.get(codeOf(f));return {color:'#ffffff',weight:.15,fillColor:colour(r&&(i?r.alternativeRank:r.rank),rows.length),fillOpacity:.85};}
function buildMaps(){if(!geometry||!rows.length)return;if(!window.L){$('status').textContent+=' Map library unavailable.';return;}
 const codes=new Set(geometry.features.map(codeOf));if(codes.size!==rows.length||geometry.features.length!==rows.length||rows.some(r=>!codes.has(r.code)))throw Error('Boundary coverage must match all national LSOAs exactly.');
 layers.forEach(l=>l.remove());if(!maps.length){maps=['left','right'].map(id=>L.map(id,{preferCanvas:true}).setView([52.7,-1.6],6));let syncing=false;maps.forEach((m,i)=>m.on('moveend',()=>{if(syncing)return;syncing=true;maps[1-i].setView(m.getCenter(),m.getZoom(),{animate:false});syncing=false;}));}
 layers=maps.map((m,i)=>L.geoJSON(geometry,{style:f=>style(f,i),onEachFeature:(f,l)=>l.on('click',()=>details(codeOf(f)))}).addTo(m));
 maps[0].fitBounds(layers[0].getBounds());}
async function load(input,fn){try{const file=input.files[0];if(file)fn(JSON.parse(await file.text()));}catch(e){$('status').textContent=e.message;}}
$('data').onchange=e=>load(e.target,value=>{rows=validate(value);refresh();buildMaps();});
$('geo').onchange=e=>load(e.target,value=>{if(value.type!=='FeatureCollection'||!Array.isArray(value.features))throw Error('Expected a GeoJSON FeatureCollection');geometry=value;buildMaps();});
$('search').oninput=e=>{const term=e.target.value.trim().toLowerCase();$('matches').replaceChildren();if(term.length<3)return;ranked.filter(r=>(r.code+' '+(r.name||'')+' '+(r.authority||'')).toLowerCase().includes(term)).slice(0,8).forEach(r=>{const b=node('button',r.name||r.code);b.onclick=()=>{details(r.code);const l=layers[0]?.getLayers().find(l=>codeOf(l.feature)===r.code);if(l)maps[0].fitBounds(l.getBounds());};$('matches').append(b);});};
refresh();

// Optional prepared release data; local file selection remains available.
fetch('./data/national-ranks.json').then(r=>r.ok?r.json():null).then(data=>{if(data&&!rows.length){rows=validate(data);refresh();buildMaps();}}).catch(()=>{});
