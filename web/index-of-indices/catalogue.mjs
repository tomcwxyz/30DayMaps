import {mountLineage} from './lineage.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
function link(label,url){const a=el('a',label);a.href=url;a.rel='noopener noreferrer';return a;}
function table(target,headers,rows){const t=el('table'),head=el('tr');headers.forEach(h=>{const th=el('th',h);th.scope='col';head.append(th)});const thead=el('thead');thead.append(head);t.append(thead);const body=el('tbody');for(const row of rows){const tr=el('tr');for(const cell of row){const td=el('td');td.append(cell instanceof Node?cell:document.createTextNode(cell??'Not assessed'));tr.append(td)}body.append(tr)}t.append(body);target.replaceChildren(t);}
export async function loadCatalogue(){
 const status=document.getElementById('catalogue-status'),root=document.getElementById('catalogue-results');
 try{
  const res=await fetch(new URL('./catalogue.json',import.meta.url));if(!res.ok)throw Error('Catalogue could not be downloaded');
  const data=await res.json(),indices=data.indices;
  mountLineage(data,document.getElementById('lineage'));
  const query=document.getElementById('catalogue-search'),unit=document.getElementById('catalogue-unit');
  function render(){
   const q=query.value.trim().toLowerCase();
   const filtered=indices.filter(i=>(!unit.value||(unit.value==='small'?i.unit.includes('LSOA'):unit.value==='ward'?i.unit==='Ward':unit.value==='uk-small'?/Data Zone|SOA\b/.test(i.unit)&&i.unit.includes(' / '):i.unit==='Local authority'))&&JSON.stringify(i).toLowerCase().includes(q));
   status.textContent=filtered.length+' of '+indices.length+' reviewed editions · reviewed '+data.reviewed;
   root.replaceChildren();
   for(const i of filtered){
    const article=el('article',null,'index-entry');
    article.append(el('h3',i.name+' · '+i.edition),el('p',i.publisher+' | '+i.geography+' | '+i.unit,'index-meta'),el('p',i.purpose));
    const dl=el('dl');for(const [k,v] of [['Domains',i.domains.join(' · ')],['Construction',i.method],['Data access',i.access],['Licence',i.licence],['Questions and limitations',i.caveat]]){dl.append(el('dt',k),el('dd',v))}article.append(dl);
    const sources=el('p',null,'source-links');for(const [label,url] of i.sources)sources.append(link(label,url));article.append(sources);root.append(article);
   }
   table(document.getElementById('catalogue-audit'),['Index','Method','Data access','Reproduction','Participation','Uncertainty'],filtered.map(i=>[i.name,...['method','output','reproduction','participation','uncertainty'].map(k=>i.audit[k])]));
   table(document.getElementById('catalogue-lineage'),['Source or contributor','Relationship','Index','Evidence note','Source'],data.links.filter(l=>filtered.some(i=>i.id===l.to)).map(l=>[l.from,l.type,indices.find(i=>i.id===l.to).name,l.note,link('Source',l.source)]));
  }
  query.addEventListener('input',render);unit.addEventListener('change',render);render();
 }catch(e){status.textContent=e.message;}
}
