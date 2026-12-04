/* The navigation rail animates a single content surface, never the entire app. */
let glassDrawingNavigation=false;
const glassScrollPositions=new Map();
const GlassNavigation=GlassTransitions.create({
 host:$('#app'),root:document.documentElement,active:()=>tab,
 preferences:()=>Motion.get(),reduced:()=>Motion.reduced(),
 render:next=>{glassDrawingNavigation=true;try{glassScrollPositions.set(tab,{left:window.scrollX,top:window.scrollY});tab=next;render(true);window.scrollTo({...glassScrollPositions.get(next)||{left:0,top:0},behavior:'instant'});}finally{glassDrawingNavigation=false;}}
});
// Preserve pointer/keyboard targets when a background refresh redraws the view.
drawNav=()=>{
 const nav=$('#nav'),badgeCount=todayData().count,keys=new Set(TABS.map(([key])=>key));
 for(const button of [...nav.children])if(!keys.has(button.dataset.t))button.remove();
 TABS.forEach(([key,label],index)=>{
  let button=[...nav.children].find(node=>node.dataset.t===key);
  if(!button){button=document.createElement('button');button.type='button';button.dataset.t=key;button.innerHTML=ICONS[key]+'<span></span>';}
  if(nav.children[index]!==button)nav.insertBefore(button,nav.children[index]||null);
  const name=button.querySelector('span');if(name.textContent!==label)name.textContent=label;
  button.classList.toggle('on',key===tab);if(key===tab)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
  let badge=button.querySelector('.bdg');
  if(key==='today'&&badgeCount){if(!badge){badge=document.createElement('em');badge.className='bdg';button.append(badge);}if(badge.textContent!==String(badgeCount))badge.textContent=String(badgeCount);}else badge?.remove();
 });
};
window.GlassNavigation=GlassNavigation;
const glassUnanimatedRender=render;
render=(animated=false)=>{if(!glassDrawingNavigation&&GlassNavigation.busy)GlassNavigation.cancel();return glassUnanimatedRender(animated);};
document.addEventListener('click',event=>{
 const button=event.target.closest?.('#nav button[data-t]');if(!button||!VIEWS[button.dataset.t]||LOCK.locked||!nativeReady)return;
 event.preventDefault();event.stopImmediatePropagation();
 GlassNavigation.go(button.dataset.t).catch(error=>toast('Не удалось открыть раздел: '+error.message));
},true);
const glassApplyMotion=Motion.apply;
Motion.apply=value=>{glassApplyMotion(value);if(Motion.get().effect==='none'||Motion.reduced())GlassNavigation.finish();};
window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',event=>{if(event.matches)GlassNavigation.finish();});
