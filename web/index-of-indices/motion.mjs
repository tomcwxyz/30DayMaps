const button=document.getElementById('motion-toggle');
const preference=matchMedia('(prefers-reduced-motion: reduce)');
let local=false;
try{local=localStorage.getItem('index-of-indices-reduce-motion')==='1'}catch{}
function update(){
  const reduced=preference.matches||local;
  document.documentElement.dataset.motion=reduced?'off':'on';
  if(button){button.setAttribute('aria-pressed',String(reduced));button.textContent=reduced?'Motion reduced':'Reduce motion';button.disabled=preference.matches;}
}
button?.addEventListener('click',()=>{local=!local;try{localStorage.setItem('index-of-indices-reduce-motion',local?'1':'0')}catch{}update()});
preference.addEventListener?.('change',update);update();
