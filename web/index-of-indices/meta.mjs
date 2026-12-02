import {criteria,evaluate,defaults} from './meta-model.mjs';
const e=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const $=id=>document.getElementById(id);
const percent=v=>v==null?'Not assessed':v.toFixed(1)+'%';
export async function loadMeta(){
 const status=$('meta-status');
 try{
  const response=await fetch(new URL('./catalogue.json',import.meta.url));if(!response.ok)throw Error('Catalogue unavailable');
  const {indices,reviewed}=await response.json();
  let state=defaults(indices);
  const controls=$('meta-weights'),matrix=$('meta-matrix'),results=$('meta-results');
  const weightControls=new Map(), resultRows=new Map();
  function renderResults(){
   const total=Object.values(state.weights).reduce((a,b)=>a+b,0);
   for(const c of criteria){const {input,out}=weightControls.get(c.id);input.value=state.weights[c.id];out.textContent=total?(100*state.weights[c.id]/total).toFixed(1)+'%':'0%';}
   results.hidden=!total;
   if(!total){status.textContent='Choose at least one non-zero weight.';return}
   status.textContent='Weights normalised to 100%. '+indices.length+' indices. Ratings and weights are your choices; unknowns are not failures.';
   // Keep catalogue order; never rank incomplete evidence as though it were complete.
   for(const i of indices){
    const r=evaluate(state.weights,state.ratings[i.id]);
    if(!resultRows.has(i.id)){
     const row=e('article');row.className='meta-result';row.append(e('h4',i.name+' · '+i.edition));
     const bar=e('div');bar.className='meta-bar';bar.setAttribute('role','img');
     const confirmed=e('span');confirmed.className='meta-confirmed';
     const uncertain=e('span');uncertain.className='meta-unknown';bar.append(confirmed,uncertain);
     const description=e('p');row.append(bar,description);results.append(row);
     resultRows.set(i.id,{bar,confirmed,uncertain,description});
    }
    const {bar,confirmed,uncertain,description}=resultRows.get(i.id);
    bar.setAttribute('aria-label','Possible score '+percent(r.lower)+' to '+percent(r.upper));
    confirmed.style.width=r.lower+'%';uncertain.style.width=(r.upper-r.lower)+'%';
    description.textContent='Possible overall score: '+percent(r.lower)+' – '+percent(r.upper)+' · Evidence coverage: '+percent(r.coverage)+' · Score on rated criteria only: '+percent(r.knownScore);
   }
  }
  function renderMatrix(){
   matrix.replaceChildren();const table=e('table'),head=e('tr');head.append(e('th','Index'));
   for(const c of criteria){const h=e('th',c.name);h.scope='col';head.append(h)}table.append(head);
   for(const i of indices){
    const tr=e('tr');const h=e('th',i.name);h.scope='row';tr.append(h);
    for(const c of criteria){
     const td=e('td'),sel=e('select');sel.setAttribute('aria-label',i.name+' — '+c.name);
     for(const [value,label] of [['','Unknown'],['0','0 — '+c.rubric[0]],['1','1 — '+c.rubric[1]],['2','2 — '+c.rubric[2]]]){const o=e('option',label);o.value=value;sel.append(o)}
     sel.value=state.ratings[i.id][c.id]??'';
     const note=e('textarea');note.rows=2;note.placeholder='Evidence / rationale';note.value=state.notes[i.id][c.id];note.setAttribute('aria-label',i.name+' — '+c.name+' rationale');
     sel.onchange=()=>{state.ratings[i.id][c.id]=sel.value===''?null:Number(sel.value);renderResults()};
     note.oninput=()=>{state.notes[i.id][c.id]=note.value};
     td.append(sel,note);tr.append(td);
    }table.append(tr);
   }matrix.append(table);
  }
  for(const c of criteria){
   const label=e('label',c.name+' '),out=e('output'),input=e('input');input.type='range';input.min=0;input.max=10;input.step=1;input.value=1;
   label.append(out,input);controls.append(label);weightControls.set(c.id,{input,out});
   input.oninput=()=>{state.weights[c.id]=Number(input.value);renderResults()};
   const detail=e('details');detail.append(e('summary',c.name),e('p',c.rubric.map((r,n)=>n+' — '+r).join(' | ')));$('meta-rubric').append(detail);
  }
  function preset(ids){for(const c of criteria)state.weights[c.id]=ids.includes(c.id)?5:1;renderResults()}
  $('meta-equal').onclick=()=>{for(const c of criteria)state.weights[c.id]=1;renderResults()};
  $('meta-open').onclick=()=>preset(['access','licence','method','repro']);
  $('meta-community').onclick=()=>preset(['participation','geography','uncertainty']);
  $('meta-reset').onclick=()=>{state=defaults(indices);renderMatrix();renderResults()};
  $('meta-blank').onclick=()=>{for(const i of indices)for(const c of criteria){state.ratings[i.id][c.id]=null;state.notes[i.id][c.id]=''}renderMatrix();renderResults()};
  $('meta-export').onclick=()=>{const output={version:1,catalogueReviewed:reviewed,criteria,indices:indices.map(({id,name,edition,sources})=>({id,name,edition,sources})),...state,results:indices.map(i=>({id:i.id,...evaluate(state.weights,state.ratings[i.id])}))};const blob=new Blob([JSON.stringify(output,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=e('a');a.href=url;a.download='my-meta-index.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  renderMatrix();renderResults();
 }catch(err){status.textContent=err.message}
}
