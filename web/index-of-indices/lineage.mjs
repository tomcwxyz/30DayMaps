import {buildLineage,connected,sharedSources,relationshipKinds,defaultKinds} from './lineage-model.mjs';
const NS='http://www.w3.org/2000/svg';
const html=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el;};
const svg=(tag,attrs={})=>{const el=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));return el;};
function wrap(label,limit=25){
 const lines=[];let line='';
 for(const word of label.split(' ')){if(line&&(line+' '+word).length>limit){lines.push(line);line=word;}else line+=(line?' ':'')+word;}
 if(line)lines.push(line);return lines;
}
// Reorder each column by the average position of its neighbours (barycentre method) to cut line crossings.
// Deterministic: ties keep catalogue order.
function order(graph,columns){
 const neighbours=new Map(graph.nodes.map(n=>[n.id,[]]));
 for(const e of graph.edges){neighbours.get(e.from).push(e.to);neighbours.get(e.to).push(e.from);}
 const rank=new Map();const index=()=>columns.forEach(c=>c.forEach((n,i)=>rank.set(n.id,i/Math.max(c.length-1,1))));
 const sortBy=col=>{const start=new Map(col.map((n,i)=>[n.id,i]));
   const score=n=>{const ns=neighbours.get(n.id);return ns.length?ns.reduce((s,id)=>s+rank.get(id),0)/ns.length:rank.get(n.id);};
   const scores=new Map(col.map(n=>[n.id,score(n)]));
   col.sort((a,b)=>scores.get(a.id)-scores.get(b.id)||start.get(a.id)-start.get(b.id));};
 index();
 for(let pass=0;pass<4;pass++){sortBy(columns[0]);sortBy(columns[2]);index();sortBy(columns[1]);index();}
 return columns;
}
export function mountLineage(catalogue,root){
 const controls=root.querySelector('#lineage-filters'), graphRoot=root.querySelector('#lineage-graph'), detail=root.querySelector('#lineage-detail'), select=root.querySelector('#lineage-select'), status=root.querySelector('#lineage-status');
 let kinds=[...defaultKinds], selected='',graph;
 const clear=root.querySelector('#lineage-clear');
 for(const [key,kind] of Object.entries(relationshipKinds)){
   const label=html('label',null,'lineage-filter');
   const check=html('input');check.type='checkbox';check.value=key;check.checked=kinds.includes(key);
   const sample=html('span',null,'lineage-line');sample.style.borderTopColor=kind.colour;sample.style.borderTopStyle=key==='concept'?'dotted':key==='family'||key==='method'?'dashed':'solid';
   label.append(check,sample,document.createTextNode(kind.label));controls.append(label);
   check.addEventListener('change',()=>{kinds=[...controls.querySelectorAll('input:checked')].map(c=>c.value);draw();});
 }
 function choose(id){selected=id;select.value=id;highlight();renderDetail();}
 clear.addEventListener('click',()=>choose(''));select.addEventListener('change',()=>choose(select.value));
 function renderDetail(){
   detail.replaceChildren();
   const n=graph.nodes.find(n=>n.id===selected);
   if(!n){detail.append(html('h3','Pick a box'),html('p','Click any index, organisation or source to see what it connects to, and the evidence for each line. No line doesn\'t mean no connection. It means we haven\'t found and checked one yet.'));return;}
   detail.append(html('h3',n.label+(n.edition?' · '+n.edition:'')));
   if(n.index){detail.append(html('p',n.index.geography+' · '+n.index.unit),html('p',n.index.purpose),html('p',n.index.caveat));}
   const list=html('ul',null,'lineage-evidence');
   const links=graph.edges.filter(e=>e.from===n.id||e.to===n.id);
   if(!links.length)detail.append(html('p','No relationships in the selected filters.'));
   for(const e of links){
     const other=graph.nodes.find(x=>x.id===(e.from===n.id?e.to:e.from));
     const item=html('li');const b=html('button',other.label,'lineage-jump');b.type='button';b.onclick=()=>choose(other.id);
     const a=html('a','Evidence source');a.href=e.source;a.target='_blank';a.rel='noopener noreferrer';
     item.append(b,html('strong',e.type,'lineage-type'),html('p',e.note),a);list.append(item);
   }
   detail.append(list);
   if(n.kind==='index'){
     const related=sharedSources(graph,n.id);
     if(related.size){detail.append(html('h4','Shares something with '+related.size+' other '+(related.size===1?'index':'indices')));
       const relatedList=html('ul',null,'lineage-related');
       for(const [id,shared] of related){const other=graph.nodes.find(x=>x.id===id);const item=html('li');const b=html('button',other.label,'lineage-jump');b.type='button';b.onclick=()=>choose(id);item.append(b,html('span',shared.map(s=>s.source+' ('+s.type+')').join('; ')));relatedList.append(item);}
       detail.append(relatedList,html('p','Sharing a maker, a source or a method doesn\'t make two indices the same. It does mean they may not be independent of each other. Read the notes.'));
     }
   }
 }
 function highlight(){
   const c=connected(graph,selected);
   graphRoot.querySelectorAll('[data-node]').forEach(el=>{el.classList.toggle('is-muted',!c.nodes.has(el.dataset.node));el.classList.toggle('is-selected',el.dataset.node===selected);el.setAttribute('aria-pressed',String(el.dataset.node===selected));});
   graphRoot.querySelectorAll('[data-edge]').forEach(el=>{el.classList.toggle('is-muted',!c.edges.has(el.dataset.edge));el.classList.toggle('is-active',!!selected&&c.edges.has(el.dataset.edge));});
   status.textContent=graph.edges.length+' relationships shown'+(selected?' · '+c.edges.size+' selected':'')+'.';
 }
 function draw(){
   graph=buildLineage(catalogue,kinds);
   if(!graph.nodes.some(n=>n.id===selected))selected='';
   select.replaceChildren(new Option('Choose a node',''));
   for(const n of graph.nodes.slice().sort((a,b)=>a.column-b.column||a.label.localeCompare(b.label)))select.add(new Option(n.label+(n.edition?' · '+n.edition:''),n.id));
   select.value=selected;
   const width=1040,columns=order(graph,[0,1,2].map(c=>graph.nodes.filter(n=>n.column===c)));
   const height=Math.max(540,Math.max(...columns.map(c=>c.length))*76+70), x=[20,385,750], w=[270,270,270], nodeHeight=60;
   const pos=new Map();
   const canvas=svg('svg',{viewBox:'0 0 '+width+' '+height,role:'group','aria-label':'Interactive lineage network','class':'lineage-svg'});
   const headings=['Organisations','Indices','Evidence and themes'];
   for(let c=0;c<3;c++){
     const head=svg('text',{x:x[c]+w[c]/2,y:26,'text-anchor':'middle','class':'lineage-column'});head.textContent=headings[c];canvas.append(head);
     const items=columns[c], gap=Math.max(70,(height-70)/Math.max(items.length,1));
     const start=48+(height-70-gap*items.length)/2;
     items.forEach((n,i)=>pos.set(n.id,{x:x[c],y:start+i*gap,w:w[c],h:nodeHeight,column:c}));
   }
   for(const e of graph.edges){
     const a=pos.get(e.from),b=pos.get(e.to),left=a.column===0;
     const x1=left?a.x+a.w:a.x,y1=a.y+a.h/2,x2=left?b.x:b.x+b.w,y2=b.y+b.h/2,mid=(x1+x2)/2;
     const style=relationshipKinds[e.kind];
     const p=svg('path',{d:'M '+x1+' '+y1+' C '+mid+' '+y1+', '+mid+' '+y2+', '+x2+' '+y2,fill:'none',stroke:style.colour,'stroke-dasharray':style.dash,'class':'lineage-edge','data-edge':e.id,'data-kind':e.kind});
     const title=svg('title');title.textContent=e.sourceLabel+' — '+e.type+' — '+graph.nodes.find(n=>n.id===e.to).label; p.append(title);canvas.append(p);
   }
   for(const n of graph.nodes){
     const p=pos.get(n.id),g=svg('g',{'class':'lineage-node lineage-'+n.kind,'data-node':n.id,role:'button',tabindex:0,'aria-label':n.label+(n.edition?' '+n.edition:''),'aria-pressed':false});
     g.append(svg('rect',{x:p.x,y:p.y,width:p.w,height:p.h,rx:5}));
     const lines=wrap(n.label,31), all=[...lines,...(n.edition?[n.edition]:[])];
     const label=svg('text',{x:p.x+p.w/2,y:p.y+p.h/2-(all.length-1)*8+4,'text-anchor':'middle'});
     all.forEach((line,i)=>{const t=svg('tspan',{x:p.x+p.w/2,dy:i===0?0:16,'class':i>=lines.length?'lineage-edition':''});t.textContent=line;label.append(t);});
     g.append(label);const title=svg('title');title.textContent=n.label;g.append(title);
     g.addEventListener('click',()=>choose(selected===n.id?'':n.id));g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();choose(selected===n.id?'':n.id);}});canvas.append(g);
   }
   graphRoot.replaceChildren(canvas);highlight();renderDetail();
 }
 draw();
}
