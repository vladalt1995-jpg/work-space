/* Presentation layer: reuse the existing forms and event handlers without dropping fields. */
const GlassUI=(()=>{
 const make=(html,cls='')=>{const el=document.createElement('section');el.className=cls;el.innerHTML=html;return el;};
 const summary=items=>make(items.map(([label,value,sub])=>`<div class="glass-summary-item"><span>${esc(label)}</span><b>${esc(String(value))}</b><small>${esc(sub||'')}</small></div>`).join(''),'glass-summary');
 function fold(selector,title){const field=document.querySelector(selector),card=field?.closest('.card');if(!card||card.querySelector('details'))return;const details=document.createElement('details');details.className='glass-create';const summary=document.createElement('summary');summary.innerHTML=`<span>＋ ${esc(title)}</span><small>Все поля и настройки</small>`;const body=document.createElement('div');body.className='glass-create-body';while(card.firstChild)body.append(card.firstChild);details.append(summary,body);card.append(details);}
 function rowIcons(){document.querySelectorAll('#app .sh').forEach((card,i)=>{card.dataset.tone=String(i%5);card.style.setProperty('--glass-order',Math.min(i,4));card.prepend(make(ICONS.sheets,'glass-tile-art'));});document.querySelectorAll('#app .scr').forEach((card,i)=>{card.dataset.tone=String(i%5);card.style.setProperty('--glass-order',Math.min(i,4));const art=make(`<span>${ICONS.scripts}</span><small>${esc([...card.querySelectorAll('.scr-tags .tg')].map(x=>x.textContent.trim()).join(' · ')||'Шаблон сообщения')}</small>`,'glass-script-art');card.prepend(art);});}
 function enhance(screen){
  const app=$('#app');app.dataset.screen=screen;
  if(screen==='cands'){
   const items=summary([['В работе',S.cands.filter(isOpen).length,'Активные обращения'],['Стажировки',S.cands.filter(c=>InternshipModel.list(c).some(e=>e.outcome==='scheduled')).length,'Назначенные события'],['Вышли на смену',S.cands.filter(c=>c.status===HIRED).length,'Подтверждённый выход'],['Всего',S.cands.length,'С учётом истории']]);app.prepend(items);
  }
  if(screen==='tasks')document.querySelector('.native-tasks')?.classList.add('glass-task-centre');
  if(screen==='staff'){fold('#sn','Добавить сотрудника');const contractMissing=S.staff.filter(ContractAutomation.eligible).length;app.prepend(summary([['Работают',S.staff.filter(x=>x.status==='Работает').length,'Действующий штат'],['Без договора',contractMissing,'Оформление документов'],['Проекты',new Set(S.staff.map(x=>x.project).filter(Boolean)).size,'Рабочие площадки']]));}
  if(screen==='sheets'){fold('#sn','Добавить таблицу');rowIcons();}
  if(screen==='fot')fold('#fp1','Добавить период ФОТ');
  if(screen==='scripts'){rowIcons();const library=[...app.querySelectorAll(':scope > .card')].find(c=>c.querySelector('[data-addph]'));library?.classList.add('glass-inline-library');}
  if(screen==='today'){
   app.prepend(summary([['Кандидаты в работе',S.cands.filter(isOpen).length,'Подбор и сопровождение'],['Активные задачи',taskList().filter(t=>!t.done&&!t.suspended).length,'На сегодня и далее'],['Работают',S.staff.filter(x=>x.status==='Работает').length,'Действующий штат'],['Проекты',projects().length,'В рабочем пространстве']]));
  }
 }
 for(const key of ['today','tasks','cands','staff','sheets','fot','scripts','stats']){const original=VIEWS[key];VIEWS[key]=()=>{original();enhance(key);};}
 const originalCount=countUp;countUp=node=>{if(Motion.get().effect!=='none'&&!Motion.reduced())originalCount(node,Motion.durationFor(800));};
 function initials(name){return String(name||'').split(/\s+/).slice(0,2).map(s=>s[0]||'').join('');}
 function profile(kind,id){const record=(kind==='candidate'?S.cands:S.staff).find(x=>x.id===id),dialog=$(kind==='candidate'?'#cdlg':'#sdlg'),body=dialog.querySelector('.cdb');if(!record||!body)return;
  dialog.classList.add('glass-profile');const title=body.firstElementChild;title?.classList.add('glass-profile-title');const avatar=document.createElement('span');avatar.className='glass-avatar';avatar.textContent=initials(record.name);title?.prepend(avatar);
  // Keep editable fields near the top; related sections remain fully available below.
  const related=[...body.querySelectorAll(':scope > .native-person,:scope > .contract-doc-card')];
  const history=[...body.children].find(node=>node.querySelector?.('h2')?.textContent==='История статусов');
  const boundary=history||body.querySelector(':scope > .contract-tasks');related.forEach(node=>{if(boundary)body.insertBefore(node,boundary);else body.append(node);});
  const navigation=make('','glass-profile-nav');const primary=body.querySelector('.cgrid');
  if(primary){const b=document.createElement('button');b.type='button';b.className='g s';b.textContent='Основные данные';b.onclick=()=>Motion.scrollIntoView(primary);navigation.append(b);}
  const anchors=[...body.children].filter(x=>x.querySelector?.('h2')).map(node=>({node,title:node.querySelector('h2').textContent.trim()}));
  for(const {node,title}of anchors){const b=document.createElement('button');b.type='button';b.className='g s';b.textContent=title;b.onclick=()=>Motion.scrollIntoView(node);navigation.append(b);}if(navigation.children.length)title?.after(navigation);
 }
 const candidate=openCard;openCard=id=>{candidate(id);profile('candidate',id);};const employee=openStaff;openStaff=id=>{employee(id);profile('staff',id);};
 const settings=VIEWS.settings;let settingsCategory='all';
 VIEWS.settings=()=>{
  settings();$('#app').dataset.screen='settings';const grid=document.querySelector('.settings-grid'),cards=[...grid.children];
  const category=card=>{const t=card.querySelector('h2')?.textContent||'';return /Общая база/.test(t)?'cloud':/Документы/.test(t)?'documents':/Оформление|Анимация/.test(t)?'appearance':/Уведомления/.test(t)?'notifications':/копии|Безопасность/.test(t)?'security':/Обновления/.test(t)?'updates':/Производительность/.test(t)?'performance':'tasks';};
  cards.forEach(card=>card.dataset.settingsCategory=category(card));
  const filters=make(`<div class="glass-settings-tabs" role="group" aria-label="Категории настроек">${[['all','Все настройки'],['appearance','Оформление'],['cloud','Общая база'],['documents','Документы'],['notifications','Уведомления'],['security','Безопасность и копии'],['updates','Обновления'],['performance','Производительность'],['tasks','Автоматизация']].map(([id,name])=>`<button type="button" class="g s" data-settings-category="${id}">${name}</button>`).join('')}</div><label class="glass-settings-search">Поиск настройки<input type="search" placeholder="Например: звук или копии"></label>`,'glass-settings-controls');grid.before(filters);
  const paint=()=>{const needle=filters.querySelector('input').value.toLocaleLowerCase('ru');cards.forEach(card=>card.hidden=(settingsCategory!=='all'&&card.dataset.settingsCategory!==settingsCategory)||!card.textContent.toLocaleLowerCase('ru').includes(needle));filters.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.settingsCategory===settingsCategory);b.setAttribute('aria-pressed',String(b.dataset.settingsCategory===settingsCategory));});};
  filters.querySelectorAll('button').forEach(b=>b.onclick=()=>{settingsCategory=b.dataset.settingsCategory;paint();});filters.querySelector('input').oninput=paint;paint();
 };
 return {};
})();
