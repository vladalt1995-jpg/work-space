/* Per-Mac preferences. System reduced-motion always overrides the selected effect. */
const Motion=(()=>{
 let preferences={effect:'reference',speed:'normal'};
 const reduced=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches===true;
 const durationFor=(normal,fast=normal*.5)=>preferences.speed==='slow'?normal*2:preferences.speed==='fast'?fast:normal;
 const duration=()=>durationFor(500);
 function apply(value={}){preferences={effect:value.effect==='none'?'none':'reference',speed:['slow','normal','fast'].includes(value.speed)?value.speed:'normal'};document.documentElement.dataset.motion=preferences.effect;document.documentElement.dataset.motionSpeed=preferences.speed;document.documentElement.style.setProperty('--motion-duration',duration()+'ms');document.documentElement.style.setProperty('--motion-scale',preferences.speed==='slow'?'2':preferences.speed==='fast'?'.5':'1');}
 function show(node){if(reduced()||preferences.effect==='none'||!node?.classList)return;node.classList.remove('reference-motion-preview');void node.offsetWidth;node.classList.add('reference-motion-preview');}
 function scrollIntoView(node){node?.scrollIntoView({behavior:'instant',block:'start'});}
 return {reduced,show,apply,durationFor,scrollIntoView,get:()=>({...preferences})};
})();
const motionSettings=VIEWS.settings;
VIEWS.settings=()=>{
 motionSettings();const section=document.createElement('section');section.className='card settings-card';const prefs=Motion.get();
 section.innerHTML=`<h2>Анимация интерфейса</h2><p class="mu">Анимации из исходного work-platform. Настройки сохраняются на этом Mac. «Спокойная» — вдвое медленнее «Обычной» во всём интерфейсе. Системное уменьшение движения имеет приоритет.</p><label>Эффект<select data-motion-effect>${[['reference','Как в work-platform'],['none','Без анимации']].map(([v,t])=>`<option value="${v}" ${prefs.effect===v?'selected':''}>${t}</option>`).join('')}</select></label><label>Скорость<select data-motion-speed>${[['slow','Спокойная'],['normal','Обычная'],['fast','Быстрая']].map(([v,t])=>`<option value="${v}" ${prefs.speed===v?'selected':''}>${t}</option>`).join('')}</select></label><button class="g" data-motion-preview>Посмотреть</button><p class="mu" data-motion-message></p>`;
 document.querySelector('.settings-grid').append(section);
 const message=section.querySelector('[data-motion-message]');
 section.querySelectorAll('select').forEach(input=>input.onchange=async()=>{try{const value={effect:section.querySelector('[data-motion-effect]').value,speed:section.querySelector('[data-motion-speed]').value};const result=await nativeBridge('motionSave',value);Motion.apply(result);message.textContent='Сохранено на этом Mac';Motion.show(section);}catch(error){message.textContent='Не удалось сохранить: '+error.message;}});
 section.querySelector('[data-motion-preview]').onclick=()=>Motion.show(section);
};
const motionInit=init;
init=async()=>{try{Motion.apply(await nativeBridge('motionSettings'));}catch{Motion.apply();}return motionInit();};
