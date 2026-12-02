// Motion is decoration only: every element is readable before, during and without it.
const button=document.getElementById('motion-toggle');
const preference=matchMedia('(prefers-reduced-motion: reduce)');
const root=document.documentElement;
let local=false;
try{local=localStorage.getItem('index-of-indices-reduce-motion')==='1'}catch{}
const reduced=()=>preference.matches||local;
function update(){
  root.dataset.motion=reduced()?'off':'on';
  // The label stays fixed; aria-pressed carries the state.
  if(button){button.setAttribute('aria-pressed',String(reduced()));button.textContent='Reduce motion';button.disabled=preference.matches;}
}
button?.addEventListener('click',()=>{local=!local;try{localStorage.setItem('index-of-indices-reduce-motion',local?'1':'0')}catch{}update()});
preference.addEventListener?.('change',update);update();

// Keep content visible, even when scripts fail or keyboard focus precedes scrolling.
if('IntersectionObserver' in window){
 const seen=new IntersectionObserver(entries=>{for(const entry of entries){
   if(!entry.isIntersecting)continue;
   entry.target.classList.add('is-visible');seen.unobserve(entry.target);
 }},{threshold:.05});
 root.classList.add('reveal-ready');
 document.querySelectorAll('.story-stat,.home-about,#lineage-graph,.overlap-bar').forEach(el=>seen.observe(el));
}
