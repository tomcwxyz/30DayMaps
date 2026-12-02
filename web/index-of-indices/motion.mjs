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

// Count a headline number up from zero the first time it is seen.
function countUp(el){
  const target=Number(el.dataset.count);if(!Number.isFinite(target))return;
  if(reduced()){el.textContent=target.toLocaleString('en-GB');return;}
  const start=performance.now(),length=900;
  const step=now=>{const t=Math.min(1,(now-start)/length),eased=1-Math.pow(1-t,3);
    el.textContent=Math.round(target*eased).toLocaleString('en-GB');if(t<1)requestAnimationFrame(step);};
  requestAnimationFrame(step);
}

// Fade sections in as they scroll into view. Without IntersectionObserver, nothing is hidden.
const revealable='.story-stat,.nation-links,.home-about,.editorial details.depth,#lineage-graph,.overlap-bar';
if('IntersectionObserver' in window){
  root.classList.add('reveal-ready');
  const seen=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;
    entry.target.classList.add('is-visible');entry.target.querySelectorAll('[data-count]').forEach(countUp);seen.unobserve(entry.target);}},
    {rootMargin:'0px 0px -8% 0px',threshold:.12});
  const watch=()=>document.querySelectorAll(revealable).forEach(el=>{if(!el.classList.contains('is-visible'))seen.observe(el);});
  watch();
  addEventListener('beforeprint',()=>document.querySelectorAll(revealable).forEach(el=>el.classList.add('is-visible')));
}else document.querySelectorAll('[data-count]').forEach(el=>el.textContent=Number(el.dataset.count).toLocaleString('en-GB'));
