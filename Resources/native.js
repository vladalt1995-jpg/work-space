/* Native adapter: never persist personal data in WebKit storage. */
const nativeBridge = (action, extra = {}) => window.webkit.messageHandlers.platform.postMessage({ action, ...extra });
let nativeReady = false, nativeSaveOK = true, nativeSaveError = '';
const nativeOriginalSettings = openSettings;
const nativeOriginalRender = render;
const nativeOriginalCard = openCard;
const nativeOriginalStatus = setStatus;
const nativeInitialHash = new Map();
const taskList = () => Array.isArray(S.workTasks) ? S.workTasks : (S.workTasks = []);
const eventFor = (c, type, text) => { (c.events = Array.isArray(c.events) ? c.events : []).push({ id: uid(), at: new Date().toISOString(), type, text }); };

// No external file polling: a native process lock owns the single encrypted vault.
// syncCheck is a read-only reference callback; polling is removed at build time.
readExternal = async () => null;
drawFs = () => { $('#fsbar').innerHTML = '<span class="mu">Локальная база · защищена macOS</span>'; };
bkNote = () => setSt(nativeSaveOK ? 'Сохранено на Mac · AES-256' : 'Не сохранено: ' + nativeSaveError);
folderCopy = async () => {};
maybeSnap = async () => {};
snapList = async () => [];
snapPut = async () => nativeBridge('snapshot');
snapRaw = async () => {};
let nativeCommittedProtection=null;
const nativeProtection=()=>LOCK.on&&LOCK.key?'password:'+LOCK.salt:'plain';
saveNow = async () => {
  if (!nativeReady || LOCK.locked) return;
  if(!dirty&&nativeCommittedProtection===nativeProtection())return;
  try {
    do {
      const version=rev,protection=nativeProtection();
      const text=await ser(false);
      await nativeBridge('save',{text});
      nativeCommittedProtection=protection;
      // Acknowledging an older snapshot must never acknowledge a newer edit.
      dirty=rev!==version||nativeProtection()!==protection;
    } while(dirty);
    nativeSaveOK=true;nativeSaveError='';
    bkNote();window.nativeScheduleReminders();window.nativeSaved?.();
  } catch(error) {
    dirty=true;nativeSaveOK=false;nativeSaveError=String(error.message||error);
    setSt('⚠ Изменения не сохранены. '+nativeSaveError);
  }
};

window.nativeFlush = async () => {
  if (!nativeReady) return true;
  if (LOCK.locked) return nativeSaveOK;
  clearTimeout(saveTimer); await doSave(); return nativeSaveOK && !dirty;
};
dlFile = async (name, text, mime) => {
  try { await nativeBridge('download', { name, text: String(text), mime }); }
  catch (error) { alert('Не удалось сохранить файл: ' + error.message); }
};
async function changeNativePassword(password){
  if(!await window.nativeFlush())throw Error('Сначала устраните ошибку сохранения.');
  await nativeBridge('snapshot');
  const previous={on:LOCK.on,key:LOCK.key,pw:LOCK.pw,salt:LOCK.salt};
  if(password!==null){
    const salt=crypto.getRandomValues(new Uint8Array(16));
    const key=await deriveKey(password,salt);
    Object.assign(LOCK,{on:true,key,pw:password,salt:b64(salt)});
  }else Object.assign(LOCK,{on:false,key:null,pw:null,salt:null});
  save();
  if(!await window.nativeFlush()){
    Object.assign(LOCK,previous);dirty=true;
    throw Error('Изменение пароля не сохранено. Прежняя защита оставлена. '+nativeSaveError);
  }
  toast(password===null?'Дополнительный пароль убран':'Дополнительный пароль сохранён');
}
enablePw=password=>changeNativePassword(password);
disablePw=()=>changeNativePassword(null);
const originalLockNow = lockNow;
lockNow = async () => {
  if (!await window.nativeFlush()) { alert('Сначала устраните ошибку сохранения. Данные остаются открыты, чтобы не потерять правки.'); return; }
  return originalLockNow();
};
window.nativeImport = async base64 => {
  if (LOCK.locked) throw new Error("Сначала разблокируйте рабочее пространство.");
  if (!await window.nativeFlush()) throw new Error('Текущая версия не сохранена. Импорт отменён.');
  const bytes = Uint8Array.from(atob(base64), x => x.charCodeAt(0));
  const object = JSON.parse(new TextDecoder().decode(bytes));
  const data = await plainData(object, false);
  if (!validData(data)) throw new Error('Неподдерживаемый формат данных');
  // Preserve every unknown field. Keep the old state in memory until commit succeeds.
  const previous = S;
  try {
    setData(data); save();
    if (!await window.nativeFlush()) throw new Error('Не удалось записать импорт');
    refresh(); toast('Данные импортированы; предыдущая версия сохранена в автокопии');
    return true;
  } catch (error) { S = previous; rev++; dirty = true; refresh(); throw error; }
};
window.nativeExportJSON = () => { if (LOCK.locked) { alert("Сначала разблокируйте рабочее пространство."); return; } $("#bk").click(); };
window.nativeScheduleReminders = () => {
  const items = taskList().filter(t => !t.done && !t.suspended && !t.blocked && t.when).map(t => ({ id: t.id, when: new Date(t.when).getTime() }));
  for (const c of S.cands.filter(isOpen)) {
    if (c.nextContact) items.push({ id: 'contact-' + c.id, when: new Date(c.nextContact + 'T09:00:00').getTime() });
    if (c.planExit) items.push({ id: 'exit-' + c.id, when: new Date(c.planExit + 'T08:00:00').getTime() });
  }
  items.push(...(window.internshipReminders?.()||[]));
  const upcoming = items.filter(t => Number.isFinite(t.when) && t.when > Date.now()).sort((a,b) => a.when-b.when).slice(0,60);
  nativeBridge('reminders', { items: upcoming }).catch(() => {});
};

let taskRow = t => {
  const c=S.cands.find(c=>c.id===t.candId),time=TaskModel.due(t),late=!t.done&&time<Date.now();
  const date=Number.isFinite(time)?new Date(time).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',year:'numeric'}):'Без срока';
  const completed=t.done&&Number.isFinite(Date.parse(t.completedAt))?' · выполнено '+new Date(t.completedAt).toLocaleDateString('ru-RU'):'';
  return `<div class="titem taskrow ${t.done?'taskdone':''}"><input type="checkbox" data-taskdone="${esc(t.id)}" ${t.done?'checked':''} aria-label="Выполнено: ${esc(t.title)}"><div class="who"><button class="nm" data-edit-task="${esc(t.id)}">${esc(t.title)}</button><div class="mu">${c?`<button class="nm" data-native-cand="${esc(c.id)}">${esc(c.name)}</button>${c.project?' · '+esc(c.project):''} · `:t.candId?'Кандидат удалён · ':''}${esc(date+completed)}</div></div>${t.done?'<span class="tg">Выполнено</span>':late?'<span class="tg r">Просрочено</span>':''}${!t.done?`<button class="g s" data-taskdelay="${esc(t.id)}">Завтра</button>`:''}<button class="g s" data-taskdelete="${esc(t.id)}" aria-label="Удалить задачу: ${esc(t.title)}">×</button></div>`;
};
const taskView={filter:'active',q:'',project:'',page:0,size:50};
const taskFilters=[['active','Активные'],['overdue','Просрочены'],['today','Сегодня'],['upcoming','Предстоящие'],['undated','Без срока'],['done','Выполненные'],['all','Все']];
const tasksBlock = () => {
  const result=TaskModel.query(taskList(),S.cands,{filter:'active',size:12,staff:S.staff});
  return `<section class="card native-tasks"><div class="row" style="justify-content:space-between"><h2>Задачи и следующие действия</h2><button class="b s" data-new-task>Добавить задачу</button></div>${result.total?result.rows.map(taskRow).join(''):'<p class="mu">Активных задач пока нет. Добавьте задачу или назначьте следующее действие из карточки кандидата.</p>'}${result.total>12?`<button class="g" data-all-tasks>Все активные задачи (${result.total})</button>`:''}</section>`;
};
function renderTaskResults(){
  const result=TaskModel.query(taskList(),S.cands,{...taskView,staff:S.staff});taskView.page=result.page;
  $('#task-results').innerHTML=`<div class="task-filters" role="group" aria-label="Сроки и состояние задач">${taskFilters.map(([key,label])=>`<button class="g s ${taskView.filter===key?'on':''}" data-task-filter="${key}" aria-pressed="${taskView.filter===key}">${label} <span>${result.counts[key]}</span></button>`).join('')}</div><div class="task-result-note mu" role="status">${result.total?'Показаны '+(result.page*taskView.size+1)+'–'+Math.min((result.page+1)*taskView.size,result.total)+' из '+result.total:'Задач по выбранным условиям нет'}</div>${result.rows.map(taskRow).join('')||'<div class="task-empty"><b>Здесь пока пусто</b><p class="mu">Выберите другой фильтр, измените поиск или добавьте задачу.</p></div>'}${result.pages>1?`<div class="task-pagination"><button class="g s" data-task-page="${result.page-1}" ${result.page===0?'disabled':''}>Назад</button><span class="mu">Страница ${result.page+1} из ${result.pages}</span><button class="g s" data-task-page="${result.page+1}" ${result.page===result.pages-1?'disabled':''}>Далее</button></div>`:''}`;
  $('#task-reset').hidden=!taskView.q&&!taskView.project&&taskView.filter==='active';
}
function renderTasks(){
  const people=new Map([...S.cands,...S.staff].map(c=>[c.id,c]));
  const projects=[...new Set(taskList().map(t=>people.get(t.staffId||t.candId)?.project).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
  if(taskView.project&&!projects.includes(taskView.project))projects.push(taskView.project);
  $('#app').innerHTML=`<section class="card native-tasks"><div class="row task-toolbar"><label class="task-search">Поиск задач<input type="search" id="task-search" placeholder="Задача, кандидат или проект" value="${esc(taskView.q)}"></label><label>Проект<select id="task-project"><option value="">Все проекты</option>${projects.map(p=>`<option value="${esc(p)}" ${p===taskView.project?'selected':''}>${esc(p)}</option>`).join('')}</select></label><button class="g" id="task-reset">Сбросить</button><button class="b" data-new-task>Добавить задачу</button></div><div id="task-results"></div></section>`;
  $('#task-search').oninput=e=>{taskView.q=e.target.value;taskView.page=0;renderTaskResults();};
  $('#task-project').onchange=e=>{taskView.project=e.target.value;taskView.page=0;renderTaskResults();};
  $('#task-reset').onclick=()=>{Object.assign(taskView,{q:'',project:'',filter:'active',page:0});refresh();$('#task-search').focus();};
  renderTaskResults();
}
TABS.splice(1,0,['tasks','Задачи']); ICONS.tasks = ICONS.today;
const originalPageHead = pageHead;
pageHead = () => tab === 'tasks' ? '<header class="phead"><div><div class="eb">Рабочее пространство</div><h2>Задачи</h2><p>Контакты, документы и выходы — с конкретным сроком</p></div></header>' : originalPageHead();
VIEWS.tasks = renderTasks;
function reactScreen(){return true;}
function todayPerson(c){
  return {id:c.id,name:c.name||'Без имени',project:c.project||'',phone:c.phone||'',status:c.status||'',hint:typeof OpsModel==='undefined'?'':OpsModel.hint(c.status),forward:typeof OpsModel!=='undefined'&&!!OpsModel.quick(c.status,'contacted').event};
}
window.workSpaceTodaySnapshot=()=>{
  const data=todayData();
  const tasks=typeof TaskModel==='undefined'?{rows:[],total:0}:TaskModel.query(taskList(),S.cands,{filter:'active',size:12,staff:S.staff});
  const internships=[];
  if(typeof InternshipModel!=='undefined'){
    for(const c of S.cands)for(const event of InternshipModel.list(c)){
      const p=InternshipModel.appointment(event);
      if(event.outcome==='scheduled'&&p)internships.push({id:c.id,name:c.name||'Без имени',project:c.project||'',day:p.day,time:p.time||'',waiting:p.day<=today()});
    }
    internships.sort((a,b)=>a.day.localeCompare(b.day)||a.name.localeCompare(b.name,'ru'));
  }
  const T=today(),perDay={};
  for(const c of S.cands)perDay[c.date]=(perDay[c.date]||0)+1;
  const flow=(typeof FLOW==='undefined'?[]:FLOW).slice(0,4);
  return {
    calls:data.calls.map(x=>({...todayPerson(x.c),k:x.k,when:x.k===0&&x.c.nextContact?tl(x.c.nextContact):''})),
    exits:data.exits.map(x=>({...todayPerson(x.c),k:x.k,when:x.k===0&&x.c.planExit?tl(x.c.planExit):''})),
    stale:data.stale.map(x=>({...todayPerson(x.c),days:x.days})),
    mig:data.mig.map(s=>({id:s.id,name:s.name||'Без имени',project:s.project||'',position:s.position||''})),
    gaps:data.gaps.map(g=>({project:g.pj,label:pl(g.a,g.b)})),
    funnel:flow.map(s=>({status:s,count:data.oc.filter(c=>c.status===s).length})),
    kpis:{calls:data.calls.length,exitsToday:data.exits.filter(x=>x.k===1).length,exitsLate:data.exits.filter(x=>x.k===0).length,mig:data.mig.length,open:data.oc.length,new14:Array.from({length:14},(_,i)=>perDay[addD(T,i-13)]||0).reduce((a,b)=>a+b,0)},
    tasks:{total:tasks.total,rows:(tasks.rows||[]).map(t=>({id:t.id,title:t.title||'',done:!!t.done,candId:t.candId||''}))},
    internships:internships.slice(0,12),
    internshipMore:Math.max(0,internships.length-12)
  };
};
window.workSpaceTodayAct=(id,act)=>{
  const c=S.cands.find(x=>x.id===id);if(!c)return;
  const T=today();
  if(act==='snooze')c.nextContact=addD(T,1);
  else if(act==='reached'){c.nextContact='';if(c.status==='Недозвон')setStatus(c,FLOW[0]);}
  else if(act==='hired'){c.planExit='';setStatus(c,HIRED);}
  else if(act==='unanswered')setStatus(c,'Недозвон');
  save();refresh();
};
window.workSpaceTodayOps=(id,action)=>{
  const c=S.cands.find(x=>x.id===id);if(!c||typeof OpsModel==='undefined')return;
  const plan=OpsModel.quick(c.status,action);
  if(!plan.event)return;
  if(plan.status)setStatus(c,plan.status);
  if(plan.clearNextContact)c.nextContact='';
  eventFor(c,'ops',plan.event);
  save();refresh();
};
window.workSpaceOpenTab=(name,status)=>{
  if(name==='cands'&&status)Object.assign(fC,{stat:status,q:'',proj:''});
  openTab(name);
};
window.workSpaceCardSnapshot=id=>{
  const c=S.cands.find(x=>x.id===id);if(!c||typeof OpsModel==='undefined')return null;
  const documents=[];
  for(const item of Object.values(c.desktopContractDocs?.items||{}))for(const file of item?.files||[])if(file?.addedAt)documents.push({at:file.addedAt,title:file.name||'Документ'});
  const links=c.desktopChats?.version===1?c.desktopChats.links||{}:{};
  const chats=Object.entries(links).filter(([,link])=>link?.confirmedAt).map(([key,link])=>({at:link.confirmedAt,service:typeof ChatLinks==='undefined'?key:(ChatLinks.services[key]?.title||key)}));
  const chronology=OpsModel.timeline({log:c.log,events:c.events,tasks:taskList().filter(t=>t.candId===id),documents,chats}).slice(-80);
  const forward=['contacted','waiting-docs'].filter(action=>OpsModel.quick(c.status,action).event);
  return {id:c.id,name:c.name||'Без имени',project:c.project||'',status:c.status||'',phone:c.phone||'',hint:OpsModel.hint(c.status),forward,chronology,tasks:taskList().filter(t=>t.candId===id&&!t.done).map(t=>({id:t.id,title:t.title||''}))};
};
window.workSpaceOpenCard=id=>{if(typeof openCard==='function')openCard(id);};
const originalToday = VIEWS.today;
VIEWS.today = () => {
  if(reactScreen()&&window.workSpaceStripeDesign?.()){$('#app').innerHTML='<div id="ws-today-root"></div>';window.workSpacePaint?.();return;}
  originalToday(); $('#app').insertAdjacentHTML('afterbegin', tasksBlock()); decorateTodayRows();
};
function decorateTodayRows(){
  if(typeof OpsModel==='undefined')return;
  for(const row of document.querySelectorAll('#app .titem')){
    const open=row.querySelector('[data-open]');if(!open||row.querySelector('[data-ops]'))continue;
    const c=S.cands.find(x=>x.id===open.dataset.open);if(!c)continue;
    const hint=document.createElement('span');hint.className='mu';hint.textContent=OpsModel.hint(c.status);row.append(hint);
    if(!OpsModel.quick(c.status,'contacted').event)continue;
    for(const [action,label] of [['contacted','Связались'],['waiting-docs','Ждём документ']]){
      const button=document.createElement('button');button.type='button';button.className='g s';button.dataset.ops=action;button.dataset.id=c.id;button.textContent=label;row.append(button);
    }
  }
}

function bindTaskDate(dialog){
  const field=dialog.querySelector('[name=when]'),button=dialog.querySelector('[data-task-undated]');
  const update=()=>{button.textContent=field.disabled?'Указать срок':'Убрать срок';};
  field.disabled=!field.value;update();
  button.onclick=()=>{if(field.disabled){field.disabled=false;field.value=TaskModel.tomorrow({});}else{field.value='';field.disabled=true;}update();};
}
function newTask(candId = '') {
  const dlg = document.createElement('dialog'); dlg.className='cdlg';
  const when = new Date(); when.setHours(when.getHours()+1,0,0,0);
  const localWhen = iso(when)+'T'+pad2(when.getHours())+':00';
  dlg.innerHTML = `<form class="cdb" id="native-task-form"><div class="row" style="justify-content:space-between"><h2>Следующее действие</h2><button type="button" class="g" data-task-cancel>Отмена</button></div><label>Что сделать<input name="title" required maxlength="300" placeholder="Например, проверить документы"></label><label>Кандидат<select name="candId"><option value="">Личная задача</option>${S.cands.map(c=>`<option value="${esc(c.id)}" ${c.id===candId?'selected':''}>${esc(c.name)} · ${esc(c.project)}</option>`).join('')}</select></label><label>Дата и время<input type="datetime-local" name="when" value="${localWhen}"></label><div class="row"><button class="g s" type="button" data-task-undated>Убрать срок</button><span class="mu">Без срока напоминание не назначается.</span></div><button class="b" type="submit">Добавить</button></form>`;
  document.body.append(dlg); dlg.querySelector('[data-task-cancel]').onclick = () => dlg.close();
  bindTaskDate(dlg);
  dlg.querySelector('form').onsubmit = e => {
    e.preventDefault(); const values = Object.fromEntries(new FormData(e.target));
    if (!values.title.trim()) return;
    const task = { id: uid(), title: values.title.trim(), candId: values.candId, when: values.when||'', done:false, createdAt: new Date().toISOString() };
    taskList().push(task); const c=S.cands.find(c=>c.id===task.candId);
    if(c)eventFor(c,'task','Назначено: '+task.title);
    save(); dlg.close(); if(tab==='today'||tab==='tasks')refresh(); toast('Задача добавлена');
  };
  dlg.onclose=()=>dlg.remove(); dlg.showModal(); dlg.querySelector('input').focus();
}
setStatus = (c,status) => {
  const before=c.status;
  nativeOriginalStatus(c,status);
  if(before===c.status)return;
  eventFor(c,'status',before+' → '+c.status);
  const task=OpsModel.stageTask({from:before,to:c.status,tasks:taskList().filter(t=>t.candId===c.id)});
  if(task){taskList().push({id:uid(),title:task.title,candId:c.id,when:'',done:false,createdAt:new Date().toISOString(),stageKey:task.stageKey});eventFor(c,'task','Назначено: '+task.title);}
};
openCard = id => {
  nativeOriginalCard(id); const c=S.cands.find(c=>c.id===id); if(!c)return;
  nativeInitialHash.clear();
  nativeInitialHash.set(id,JSON.stringify({note:c.note,project:c.project,nextContact:c.nextContact,planExit:c.planExit}));
  const tasks=taskList().filter(t=>t.candId===id&&!t.done);
  const documents=[];
  for(const item of Object.values(c.desktopContractDocs?.items||{}))for(const file of item?.files||[])if(file?.addedAt)documents.push({at:file.addedAt,title:file.name||'Документ'});
  const chats=Object.entries(c.desktopChats?.version===1?c.desktopChats.links||{}:{}).filter(([,link])=>link?.confirmedAt).map(([key,link])=>({at:link.confirmedAt,service:typeof ChatLinks!=='undefined'?ChatLinks.services[key]?.title||key:key}));
  const chronology=OpsModel.timeline({log:c.log,events:c.events,tasks:taskList().filter(t=>t.candId===id),documents,chats}).slice(-80);
  $('#cdlg .cdb').insertAdjacentHTML('beforeend',`<section><div class="row" style="justify-content:space-between"><h2>Назначенные задачи</h2><button class="g" data-candidate-task="${esc(id)}">Следующее действие</button></div>${tasks.length?tasks.map(taskRow).join(''):'<p class="mu">Нет активных задач</p>'}</section><section><h2>Хронология</h2>${chronology.length?`<div class="tl">${chronology.map(e=>`<div><b>${esc(e.text)}</b> <span class="mu">${fdt(e.at)}</span></div>`).join('')}</div>`:'<p class="mu">Новые действия появятся здесь. Исходная история статусов сохранена выше.</p>'}</section>`);
};
$('#cdlg').addEventListener('change',e=>{
  const c=S.cands.find(c=>c.id===$('#cdlg').dataset.id); if(!c)return;
  if(['note','project','nextContact','planExit'].includes(e.target.dataset.k)){
    const before=nativeInitialHash.get(c.id),after=JSON.stringify({note:c.note,project:c.project,nextContact:c.nextContact,planExit:c.planExit});
    if(before!==after){eventFor(c,'edit','Изменено поле: '+e.target.closest('label').childNodes[0].textContent.trim());nativeInitialHash.set(c.id,after);save();}
  }
});
document.addEventListener('click',e=>{
  const t=e.target.closest('button');if(!t)return;
  if(t.dataset.editTask)editTask(t.dataset.editTask);
  if(t.hasAttribute('data-new-task'))newTask();
  if(t.dataset.candidateTask)newTask(t.dataset.candidateTask);
  if(t.dataset.nativeCand){document.querySelectorAll('dialog[open]').forEach(d=>d.close());openCard(t.dataset.nativeCand);}
  if(t.dataset.ops)window.workSpaceTodayOps(t.dataset.id,t.dataset.ops);
  if(t.hasAttribute('data-all-tasks')){taskView.filter='active';taskView.q='';taskView.project='';taskView.page=0;openTab('tasks');}
  if(t.dataset.taskFilter){taskView.filter=t.dataset.taskFilter;taskView.page=0;renderTaskResults();}
  if(t.hasAttribute('data-task-page')){taskView.page=Number(t.dataset.taskPage);renderTaskResults();$('#task-results').scrollIntoView({block:'start'});}
  if(t.dataset.taskdelay){const task=taskList().find(x=>x.id===t.dataset.taskdelay);if(task){task.when=TaskModel.tomorrow(task);task.updatedAt=new Date().toISOString();const c=S.cands.find(c=>c.id===task.candId);if(c)eventFor(c,'task','Перенесено на завтра: '+task.title);save();refresh();}}
  if(t.dataset.taskdelete){const old=taskList().find(x=>x.id===t.dataset.taskdelete);if(old){S.workTasks=taskList().filter(x=>x.id!==t.dataset.taskdelete);save();refresh();undoToast('Задача удалена',()=>{taskList().push(old);save();refresh();});}}
});
document.addEventListener('change',e=>{
  if(e.target.dataset.taskdone){const t=taskList().find(x=>x.id===e.target.dataset.taskdone);if(t){t.done=e.target.checked;t.completedAt=t.done?new Date().toISOString():null;const c=S.cands.find(c=>c.id===t.candId);if(c)eventFor(c,'task',(t.done?'Выполнено: ':'Возобновлено: ')+t.title);save();if(tab==='today'||tab==='tasks')refresh();}}
});

// The security dialog keeps its existing password handlers; other preferences live in Settings.
openSettings = async () => {
  await nativeOriginalSettings();
  $('#setdlg h2').textContent='Безопасность';
  const sections=$('#setdlg').querySelectorAll('section');
  if(sections[0]){
    const note=sections[0].querySelector('p');
    if(note)note.textContent=LOCK.on&&LOCK.key?'Дополнительный пароль включён. На диске база и автокопии также защищены ключом macOS.':'На диске база и автокопии всегда зашифрованы ключом macOS. Дополнительный пароль блокирует интерфейс и защищает переносимые JSON-копии.';
  }
  for(const section of [...sections].slice(1))section.remove();
};

TABS.push(['settings','Настройки']);
ICONS.settings='<svg viewBox="0 0 24 24"><path d="M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z"/><circle cx="12" cy="12" r="3"/></svg>';
const settingsControls={};let settingsParking=null;
function setupSettings(){
  settingsParking=document.createElement('div');settingsParking.hidden=true;settingsParking.id='settings-parking';document.body.append(settingsParking);
  for(const [key,selector] of Object.entries({appearance:'.palw',density:'#dens',security:'#setb',export:'#bk',import:'#bld',legacy:'#bkw'})){
    const node=document.querySelector(selector);if(node){settingsControls[key]=node;settingsParking.append(node);}
  }
  settingsControls.density.onclick=()=>{
    const compact=document.body.classList.toggle('compact');
    if(nativeReady){S.cfg.desktopCompact=compact;save();}
    updateSettingsAppearance();
  };
  settingsControls.security.textContent='Настроить пароль и блокировку';
  settingsControls.export.textContent='Экспортировать JSON';
  settingsControls.export.title='Сохранить все данные в JSON; дополнительный пароль защищает экспорт';
  settingsControls.import.textContent='Восстановить / импортировать';
}
const settingsRender=render;
render=(animated=false)=>{
  // Keep the original nodes and listeners alive when another page replaces #app.
  if(settingsParking)for(const node of Object.values(settingsControls))settingsParking.append(node);
  settingsRender(animated);
};
const settingsPageHead=pageHead;
pageHead=()=>tab==='settings'?'<header class="phead"><div><div class="eb">Work Space</div><h2>Настройки</h2><p>Оформление, защита данных и резервные копии</p></div></header>':settingsPageHead();
VIEWS.settings=()=>{
  $('#app').innerHTML=`<div class="settings-grid"><section class="card settings-card"><div class="settings-section-head"><span class="settings-symbol">◐</span><div><h2>Оформление</h2><p class="mu">Тема и плотность рабочего пространства</p></div></div><div data-settings-slot="appearance"></div><div data-react-island="design-system"></div><div class="settings-option"><div><b>Компактный режим</b><p class="mu">Меньше отступов в таблицах и карточках</p></div><div data-settings-slot="density"></div></div></section><section class="card settings-card"><div class="settings-section-head"><span class="settings-symbol">${ICONS.settings}</span><div><h2>Безопасность</h2><p class="mu">Локальная база зашифрована ключом macOS</p></div></div><p class="settings-state">${LOCK.on?'Дополнительный пароль включён':'Дополнительный пароль не задан'}</p><p class="mu">Пароль защищает вход в рабочее пространство и экспортируемые JSON-копии. При включённом пароле действует автоблокировка после 10 минут бездействия.</p><div class="row" data-settings-slot="security"></div></section><section class="card settings-card settings-wide"><div class="settings-section-head"><span class="settings-symbol">↺</span><div><h2>Резервные копии</h2><p class="mu">Автокопии на Mac и перенос данных</p></div></div><div class="settings-copy-info"><div><b>Автоматические копии</b><p class="mu">До 30 защищённых версий. Копии создаются перед изменениями раз в 30 минут, а также перед импортом и восстановлением.</p></div><div><b>Защищённая копия .wpvault</b><p class="mu">Открывается с ключом этого Mac. Для переноса на другой компьютер используйте JSON с дополнительным паролем.</p></div></div><div class="row"><button class="g" data-settings-native="backups">Показать автокопии</button><button class="g" data-settings-native="vaultExport">Сохранить защищённую копию</button></div><div class="settings-option"><div><b>Импорт и экспорт</b><p class="mu">JSON без дополнительного пароля содержит открытые данные. Перед заменой базы при импорте создаётся защищённая копия.</p></div></div><div class="row"><span data-settings-slot="export"></span><span data-settings-slot="import"></span></div></section><section class="card settings-card settings-wide"><div class="settings-section-head"><span class="settings-symbol">◷</span><div><h2>Уведомления</h2><p class="mu">Новые сообщения и напоминания о задачах</p></div></div><p class="mu">Уведомления не содержат имён, телефонов и текста переписки. Счётчики непрочитанного видны на вкладках мессенджеров. Мессенджеры подключаются при запуске; получение сообщений работает, пока приложение открыто и вкладка не выгружена. В самом мессенджере также разрешите уведомления.</p><div class="row"><button class="g" data-settings-native="notifications">Разрешить уведомления в macOS</button><button class="g" id="messenger-test">Проверить уведомление</button></div><p class="mu" id="messenger-permission">Проверяем разрешение macOS…</p><label class="row"><input type="checkbox" id="messenger-alerts"> Оповещать о новых сообщениях</label><div class="settings-option"><div><b>Звук уведомлений</b><p class="mu">Для сообщений и напоминаний о задачах</p></div><label>Мелодия<select id="notification-sound" disabled aria-label="Звук уведомлений"></select></label></div><div class="settings-option"><label for="notification-volume">Громкость <output id="notification-volume-value">70%</output></label><input id="notification-volume" disabled type="range" min="0" max="100" step="5" value="70" aria-label="Громкость уведомлений"><button class="g" id="notification-preview" disabled>Прослушать</button></div><p class="mu" id="notification-audio-status" role="status">Настройка действует только на уведомления Work Space. Итоговая громкость зависит от системной громкости Mac; 0% — без звука.</p><p class="mu">Telegram повторяет счётчик папки «Новые»; MAX — счётчик папки «Новые сообщения». Серый счётчик означает, что подключение неактивно; 99+ — больше 99.</p><div class="row"></div></section></div>`;
  for(const [key,node] of Object.entries(settingsControls)){const slot=document.querySelector('[data-settings-slot="'+key+'"]');if(slot)slot.append(node);}
  drawPal();updateSettingsAppearance();
  const permissionNode=$('#messenger-permission'),alertsNode=$('#messenger-alerts'),testNode=$('#messenger-test');
  const soundNode=$('#notification-sound'),volumeNode=$('#notification-volume'),volumeValue=$('#notification-volume-value'),previewNode=$('#notification-preview'),audioStatus=$('#notification-audio-status');
  let audioLoaded=false,audioPending=Promise.resolve();
  const refreshPermission=()=>nativeBridge('messengerSettings').then(state=>{permissionNode.textContent='Уведомления macOS: '+state.permission;alertsNode.checked=state.enabled;testNode.disabled=state.permission!=='Разрешены'||!state.enabled;if(!audioLoaded&&state.audio){for(const item of state.audio.sounds){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;soundNode.append(option);}soundNode.value=state.audio.sound;volumeNode.value=state.audio.volume;volumeValue.textContent=state.audio.volume+'%';audioLoaded=true;soundNode.disabled=false;volumeNode.disabled=false;previewNode.disabled=false;}}).catch(e=>{permissionNode.textContent=e.message;});
  alertsNode.onchange=async()=>{try{await nativeBridge('messengerAlerts',{enabled:alertsNode.checked});await refreshPermission();}catch(e){alert(e.message);}};
  testNode.onclick=()=>audioPending.then(()=>nativeBridge('messengerTest')).then(result=>{permissionNode.textContent=result.delivered?'Проверка: уведомление доставлено в Центр уведомлений macOS.':'macOS приняла уведомление. Если баннер не виден, проверьте режим фокусирования и настройки уведомлений.';}).catch(e=>alert(e.message));
  const saveAudio=()=>{
    const sound=soundNode.value,volume=Number(volumeNode.value);
    audioPending=audioPending.catch(()=>{}).then(()=>nativeBridge('notificationAudio',{sound,volume}));
    audioPending.then(()=>{audioStatus.textContent='Настройки звука сохранены на этом Mac.';}).catch(e=>{audioStatus.textContent=e.message;});
    return audioPending;
  };
  soundNode.onchange=saveAudio;
  volumeNode.oninput=()=>{volumeValue.textContent=volumeNode.value+'%';};
  volumeNode.onchange=saveAudio;
  previewNode.onclick=async()=>{try{await audioPending;const result=await nativeBridge('notificationPreview');audioStatus.textContent=result.muted?'Звук выключен. Выберите мелодию и громкость выше 0%.':'Прослушивание выбранного звука. Громкость также зависит от настроек Mac.';}catch(e){audioStatus.textContent=e.message;}};
  refreshPermission();
  window.nativeRefreshNotificationSettings=refreshPermission;
  $('#app').querySelectorAll('[data-settings-native]').forEach(button=>button.onclick=()=>nativeBridge(button.dataset.settingsNative).catch(e=>alert(e.message)));
};
function updateSettingsAppearance(){
  const button=settingsControls.density;
  if(button){const compact=document.body.classList.contains('compact');button.textContent=compact?'Включён':'Выключен';button.setAttribute('aria-pressed',String(compact));}
  if(tab==='settings'){
    const state=document.querySelector('.settings-state');if(state)state.textContent=LOCK.on?'Дополнительный пароль включён':'Дополнительный пароль не задан';
  }
}
$('#setdlg').addEventListener('close',updateSettingsAppearance);

init = async () => {
  document.documentElement.dataset.pal='light';
  drawPal(); bindGlobal(); setupSettings();
  $('#bld').onclick=()=>nativeBridge('import').catch(e=>alert(e.message));
  document.querySelector('.ver').textContent='Mac';
  nativeBridge('updateStatus').then(state=>{const label=document.querySelector('.ver');if(label&&state.current)label.textContent='Mac · '+state.current}).catch(()=>{});
  fsState='none'; drawFs();
  try {
    const loaded=await nativeBridge('load');
    const data=await plainData(JSON.parse(loaded.text));
    setData(data);
    const schema=WorkspaceSchema.migrate(S);
    if(schema.changed){await nativeBridge('snapshot');setData(schema.data);}
    const peopleMigrated=window.preparePeopleMigration?await window.preparePeopleMigration():false;
    const migrated=schema.changed||peopleMigrated;
    nativeReady=true;nativeCommittedProtection=nativeProtection();await nativeBridge("ready");
    const appearance=S.cfg.desktopAppearance;
    if(['light','graphite','indigo','emerald','amber'].includes(appearance))document.documentElement.dataset.pal=appearance;
    document.body.classList.toggle('compact',!!S.cfg.desktopCompact);drawPal();
    await nativeBridge('appearance',{palette:chromePalette()});
    // Show a truthful readback summary, never reset/seed an existing vault on parse failure.
    render(true);
    if(migrated){save();if(!await window.nativeFlush())throw new Error('Не удалось сохранить новую структуру. Предыдущая база осталась в автокопии.');}
    bkNote();window.nativeScheduleReminders();window.nativeSaved?.();await nativeBridge('uiReady');
    if(!LOCK.locked)toast('Загружено: '+countsLine(S)+', скриптов '+S.scripts.length+', фото '+S.media.length);
  }catch(error){
    nativeReady=false;
    $('#app').innerHTML='<section class="card"><h2>Не удалось открыть данные</h2><p>'+esc(error.message||error)+'</p><p class="mu">Существующая база не заменена. Закройте приложение и проверьте доступ к Связке ключей или восстановите копию.</p></section>';
    setSt('Запись заблокирована: данные не загружены');
  }
};

/* Candidate list improvements are additive: the reference renderer stays intact. */
const nativeCandidateSelection = new Set();
const nativeCandidatesView = VIEWS.cands;
const candidateColumnNames = ['Дата','Кандидат','Проект','Откуда','Статус','Гражданство','Договор','Jump','Qugo','Удаление'];
const candidatePreferences = () => {
  if (!S.cfg.desktopCandidates || typeof S.cfg.desktopCandidates !== 'object') S.cfg.desktopCandidates = {};
  const p=S.cfg.desktopCandidates;
  if(!Array.isArray(p.views))p.views=[];
  if(!Array.isArray(p.hiddenColumns))p.hiddenColumns=[];
  return p;
};
const nativeDialog = (title, content) => {
  const dialog=document.createElement('dialog');dialog.className='cdlg';
  dialog.innerHTML=`<form class="cdb"><div class="row" style="justify-content:space-between"><h2>${esc(title)}</h2><button type="button" class="g" data-modal-cancel>Отмена</button></div>${content}</form>`;
  document.body.append(dialog);dialog.querySelector('[data-modal-cancel]').onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();return dialog;
};
function showCandidateColumns(){
  const preferences=candidatePreferences();
  const dialog=nativeDialog('Столбцы списка',`<div class="cgrid">${candidateColumnNames.map((name,index)=>`<label class="ck"><input type="checkbox" name="column" value="${index}" ${preferences.hiddenColumns.includes(index)?'':'checked'} ${index===1?'disabled':''}>${esc(name)}</label>`).join('')}</div><p class="mu">Имя кандидата всегда остаётся доступным. Скрытие столбца не удаляет его данные.</p><button class="b" type="submit">Применить</button>`);
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();preferences.hiddenColumns=[...dialog.querySelectorAll('input[name="column"]')].filter(x=>!x.checked&&+x.value!==1).map(x=>+x.value);save();dialog.close();refresh();};
}
function saveCandidateView(){
  const dialog=nativeDialog('Сохранить фильтр','<label>Название<input name="name" required maxlength="80" placeholder="Например: документы · Чехов"></label><button class="b" type="submit">Сохранить</button>');
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const name=e.target.elements.name.value.trim();if(!name)return;const p=candidatePreferences();p.views.push({id:uid(),name,q:fC.q,proj:fC.proj,stat:fC.stat,arch:!!fC.arch,view:fC.view||'list',sort:fC.sort||{k:'date',d:-1}});save();dialog.close();refresh();};
}
function bulkCandidates(){
  const chosen=S.cands.filter(c=>nativeCandidateSelection.has(c.id));if(!chosen.length)return;
  const dialog=nativeDialog('Действие для '+chosen.length+' кандидатов',`<p class="mu">Сообщения отправляться не будут. Исходная история каждого кандидата сохраняется.</p><label>Действие<select name="action"><option value="task">Назначить задачу</option><option value="project">Сменить проект</option><option value="status">Изменить статус</option></select></label><label data-bulk-field="task">Что сделать<input name="title" placeholder="Связаться и подтвердить выход"></label><label data-bulk-field="task">Когда<input type="datetime-local" name="when"></label><label data-bulk-field="project" hidden>Проект<input name="project" list="pj"></label><label data-bulk-field="status" hidden>Статус<select name="status">${stOpts(FLOW[0])}</select></label><div class="row"><button class="b" type="submit">Применить</button><span class="mu">Выбрано ${chosen.length}</span></div>`);
  const form=dialog.querySelector('form'),selector=form.elements.action;
  selector.onchange=()=>dialog.querySelectorAll('[data-bulk-field]').forEach(el=>el.hidden=el.dataset.bulkField!==selector.value);
  form.onsubmit=e=>{
    e.preventDefault();const v=Object.fromEntries(new FormData(form));
    if(v.action==='task'&&(!v.title.trim()||!v.when)){alert('Укажите задачу и время.');return;}
    if(v.action==='project'&&!v.project.trim()){alert('Укажите проект.');return;}
    if(v.action==='status'&&!confirm('Изменить статус '+chosen.length+' кандидатов на «'+v.status+'»? Выход на смену добавляет сотрудника в штат.'))return;
    chosen.forEach(c=>{
      if(v.action==='task'){taskList().push({id:uid(),title:v.title.trim(),when:v.when,candId:c.id,done:false,createdAt:new Date().toISOString()});eventFor(c,'task','Назначено: '+v.title.trim());}
      if(v.action==='project'){const before=c.project;c.project=v.project.trim();eventFor(c,'project','Проект: '+before+' → '+c.project);}
      if(v.action==='status')setStatus(c,v.status);
    });
    save();nativeCandidateSelection.clear();dialog.close();refresh();toast('Обновлено кандидатов: '+chosen.length);
  };
}
VIEWS.cands=()=>{
  nativeCandidatesView();
  const preferences=candidatePreferences();
  const createCard=$('#cn')?.closest('.card');
  if(createCard){const details=document.createElement('details');details.className='native-create';const summary=document.createElement('summary');summary.textContent='Добавить кандидата';details.append(summary);const content=document.createElement('div');content.className='native-create-content';while(createCard.firstChild)content.append(createCard.firstChild);details.append(content);createCard.append(details);}
  const tools=document.createElement('div');tools.className='row native-candidate-tools';
  tools.innerHTML=`<label>Сохранённый фильтр<select id="native-saved-view"><option value="">Выбрать…</option>${preferences.views.map(v=>`<option value="${esc(v.id)}">${esc(v.name)}</option>`).join('')}</select></label><button class="g" id="native-save-view">Сохранить фильтр</button><button class="g" id="native-remove-view" disabled>Удалить фильтр</button><button class="g" id="native-columns">Столбцы</button><button class="b" id="native-bulk" ${nativeCandidateSelection.size?'':'disabled'}>Действие для выбранных (${nativeCandidateSelection.size})</button>`;
  const chips=$('#app .fchips');if(chips)chips.before(tools);else $('#app').append(tools);
  $('#native-save-view').onclick=saveCandidateView;$('#native-columns').onclick=showCandidateColumns;$('#native-bulk').onclick=bulkCandidates;
  let activeView='';
  $('#native-saved-view').onchange=e=>{const v=preferences.views.find(v=>v.id===e.target.value);if(!v)return;activeView=v.id;Object.assign(fC,{q:v.q||'',proj:v.proj||'',stat:v.stat||'',arch:!!v.arch,view:v.view||'list',sort:v.sort});refresh();$('#native-saved-view').value=activeView;$('#native-remove-view').disabled=false;$('#native-remove-view').onclick=()=>{preferences.views=preferences.views.filter(v=>v.id!==activeView);save();refresh();};};
  const table=$('#app .card.wrap.tall table');if(!table)return;
  for(const row of table.rows){for(const index of preferences.hiddenColumns){if(row.cells[index])row.cells[index].hidden=true;}}
  const heading=table.rows[0];const head=document.createElement('th');head.innerHTML='<input type="checkbox" id="native-select-all" aria-label="Выбрать показанных кандидатов">';heading.prepend(head);
  const rendered=[];
  for(const row of [...table.rows].slice(1)){
    const button=row.querySelector('[data-open]');if(!button)continue;const id=button.dataset.open;button.closest('td').addEventListener('click',e=>{if(!e.target.closest('button,a,input,select'))openCard(id);});rendered.push(id);const cell=document.createElement('td');cell.innerHTML=`<input type="checkbox" data-native-select="${esc(id)}" ${nativeCandidateSelection.has(id)?'checked':''} aria-label="Выбрать ${esc(button.textContent)}">`;row.prepend(cell);
  }
  const update=()=>{const live=S.cands.filter(c=>nativeCandidateSelection.has(c.id)).length;$('#native-bulk').textContent='Действие для выбранных ('+live+')';$('#native-bulk').disabled=!live;};
  table.querySelectorAll('[data-native-select]').forEach(check=>check.onchange=()=>{if(check.checked)nativeCandidateSelection.add(check.dataset.nativeSelect);else nativeCandidateSelection.delete(check.dataset.nativeSelect);update();});
  $('#native-select-all').checked=rendered.length>0&&rendered.every(id=>nativeCandidateSelection.has(id));
  $('#native-select-all').onchange=e=>{rendered.forEach(id=>{if(e.target.checked)nativeCandidateSelection.add(id);else nativeCandidateSelection.delete(id);});table.querySelectorAll('[data-native-select]').forEach(check=>check.checked=e.target.checked);update();};
};
// Neutralize numeric count-up animation for fast, stable navigation.
countUp = () => {};

const nativeOriginalPalette=setPal;
setPal=key=>{nativeOriginalPalette(key);if(nativeReady){S.cfg.desktopAppearance=key;save();nativeBridge('appearance',{palette:chromePalette()}).catch(e=>toast('Не удалось обновить верхнюю панель: '+e.message));}};


/* FOT opens all records; a new calendar month must never look like an empty database. */
fFot.ym='';
const nativeFotView=VIEWS.fot;
const nativeFotSelection=()=>S.fot.filter(f=>(!fFot.proj||f.project===fFot.proj)&&(!fFot.ym||fotMonth(f)===fFot.ym));
const fotExact=value=>Number(value).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' ₽';
window.workSpaceFotSnapshot=()=>{
  const shown=nativeFotSelection(),month=fFot.ym||'';
  const names=typeof MF!=='undefined'?MF:['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const report=month&&typeof OpsModel!=='undefined'?OpsModel.forecast({entries:shown,month,staff:S.staff,candidates:S.cands}):null;
  const rows=(report?report.rows:shown).map(row=>({project:row.project||'',from:row.from||'',to:row.to||'',fact:Number(row.fact)||0}));
  return {month,choices:fotMonthChoices(month,S.fot.map(fotMonth),new Date().getFullYear(),names),count:shown.length,total:sumFact(shown),all:S.fot.length,rows,staff:report?report.staff:[],estimate:report?report.estimate:null,fact:report?report.fact:sumFact(shown),covered:report?report.covered:0,monthDays:report?report.monthDays:0,pipeline:report?report.pipeline:0};
};
window.workSpaceFotMonth=ym=>{fFot.ym=String(ym||'');fFot.proj='';refresh();};
window.workSpaceFotDownload=kind=>{
  const snap=workSpaceFotSnapshot();
  if(typeof OpsModel==='undefined'||typeof dlFile!=='function')return;
  if(kind==='csv')dlFile('fot-'+(snap.month||'all')+'.csv',OpsModel.csv(snap.rows),'text/csv');
  else dlFile('fot-'+(snap.month||'all')+'.html',OpsModel.printable({month:snap.month,rows:snap.rows,estimate:snap.estimate}),'text/html');
};
VIEWS.fot=()=>{
  nativeFotView();
  const monthNames=typeof MF!=='undefined'?MF:['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
  const monthInput=document.getElementById('fym');
  if(monthInput){
    const select=document.createElement('select');
    select.id='fym';
    const choices=fotMonthChoices(fFot.ym,S.fot.map(fotMonth),new Date().getFullYear(),monthNames);
    select.innerHTML=choices.map(choice=>`<option value="${choice.value}"${choice.value===fFot.ym?' selected':''}>${esc(choice.label)}</option>`).join('');
    monthInput.replaceWith(select);
    select.onchange=e=>{fFot.ym=e.target.value;refresh();};
  }
  const from=document.getElementById('ff'),to=document.getElementById('ft');
  if(from&&to&&!document.getElementById('fot-entry-month')){
    const now=new Date(),current=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
    const bounds=fotMonthBounds(current);
    if(bounds){from.value=bounds.from;to.value=bounds.to;from.oninput?.();}
    const label=document.createElement('label');
    label.append('Календарный месяц');
    const entry=document.createElement('select');
    entry.id='fot-entry-month';
    entry.innerHTML=fotMonthChoices(current,S.fot.map(fotMonth),now.getFullYear(),monthNames).filter(choice=>choice.value).map(choice=>`<option value="${choice.value}"${choice.value===current?' selected':''}>${esc(choice.label)}</option>`).join('');
    entry.onchange=()=>{const next=fotMonthBounds(entry.value);if(!next)return;from.value=next.from;to.value=next.to;from.oninput?.();};
    label.append(entry);
    from.closest('label')?.before(label);
  }
  const shown=nativeFotSelection();
  const active=!!fFot.ym||!!fFot.proj;
  $('#app').insertAdjacentHTML('afterbegin',`<section class="card fot-scope"><div><b>В базе: ${S.fot.length} записей ФОТ · периодов: ${groupPeriods(S.fot).length} · ${fotExact(sumFact(S.fot))}</b><p class="mu">Показано ${shown.length} из ${S.fot.length} записей.${active?' Действуют фильтры'+(fFot.ym?': '+esc(mlabel(fFot.ym)):'')+(fFot.proj?' · '+esc(fFot.proj):'')+'.':' Открыты все месяцы и проекты.'}${shown.length<S.fot.length?' Остальные записи скрыты фильтрами.':''}</p></div><div class="row">${active?'<button class="g" id="fot-show-everything">Сбросить фильтры</button>':''}<button class="g" id="fot-audit">Сверить данные</button></div><div id="fot-audit-result" role="status" hidden></div></section>`);
  const reset=$('#fot-show-everything');if(reset)reset.onclick=()=>{fFot.ym='';fFot.proj='';fFot.cm='f';refresh();};
  $('#fot-audit').onclick=async e=>{
    const button=e.currentTarget;button.disabled=true;button.textContent='Сверяем…';
    const result=$('#fot-audit-result');result.hidden=false;
    try{
      const report=await nativeBridge('auditFot'),r=report.current,copies=report.backups;
      const identical=copies.filter(x=>!x.error&&x.missing===0&&x.changed===0).length;
      result.textContent='На диске: '+r.count+' записей · '+fotExact(r.total)+'. '+(report.sourceAvailable?'Сверка с исходным файлом ('+report.sourceCount+' записей): отсутствует '+r.missing+', изменено '+r.changed+', добавлено '+r.added+'. Автокопий проверено: '+copies.length+'; исходные записи полностью совпадают в '+identical+'; ошибок чтения: '+copies.filter(x=>x.error).length+'.':'Исходный файл недоступен для сравнения. Автокопий прочитано: '+copies.filter(x=>!x.error).length+'.')+' Проверка не изменяет базу.';
    }catch(error){result.textContent='Сверка не выполнена: '+error.message;}
    finally{button.disabled=false;button.textContent='Сверить данные';}
  };
  renderFotForecast(shown);
  collapseFotPeriods();
  applyFotChart();
  loadFotUi();
  if(!document.getElementById('ws-fot-root'))$('#app').insertAdjacentHTML('afterbegin','<div id="ws-fot-root"></div>');
  window.workSpacePaint?.();
};
function renderFotForecast(shown){
  if(!fFot.ym||typeof OpsModel==='undefined')return;
  const report=OpsModel.forecast({entries:shown,month:fFot.ym,staff:S.staff,candidates:S.cands});
  if(!report)return;
  const closed=report.covered>=report.monthDays;
  const estimate=report.estimate==null?'недостаточно внесённых дней':fotExact(report.estimate);
  const note=closed?'Месяц покрыт внесёнными периодами.':'Оценка продлевает уже внесённый ФОТ на оставшиеся дни этого месяца. Люди в подборе в рубли не переводятся.';
  const section=document.createElement('section');
  section.className='card fot-scope';
  section.innerHTML=`<div><b>Оценка до конца месяца</b><p class="mu">${esc(note)} Внесено ${fotExact(report.fact)} за ${report.covered} из ${report.monthDays} дн. Оценка: ${estimate}. В штате по этим проектам: ${report.staff.length}. В подборе: ${report.pipeline}.</p></div><div class="row"><button class="g" type="button" id="fot-drill">Состав</button><button class="g" type="button" id="fot-export">Скачать CSV</button><button class="g" type="button" id="fot-print">Страница для печати</button></div>`;
  document.querySelector('.fot-scope')?.after(section);
  section.querySelector('#fot-drill').onclick=()=>{
    const money=report.rows.map(row=>`<div class="titem"><div class="who"><b>${esc(row.project)}</b><div class="mu">${esc(row.from)} — ${esc(row.to)}</div></div><span>${fotExact(row.fact)}</span></div>`).join('')||'<p class="mu">Нет сумм за месяц</p>';
    const people=report.staff.map(person=>`<div class="titem"><div class="who"><b>${esc(person.name||'Без имени')}</b><div class="mu">${esc(person.project)} · ${esc(person.status)}</div></div><button class="g s" type="button" data-fot-staff="${esc(person.id)}">Карточка</button></div>`).join('')||'<p class="mu">В штате по этим проектам никого нет</p>';
    const dialog=nativeDialog('Состав месяца',`<p class="mu">Суммы — внесённый ФОТ проекта, не личная выплата. Оценка в базу не записывается.</p><h2>Периоды</h2>${money}<h2>Сотрудники</h2>${people}`);
    dialog.querySelectorAll('[data-fot-staff]').forEach(button=>button.onclick=()=>{dialog.close();openStaff(button.dataset.fotStaff);});
  };
  section.querySelector('#fot-export').onclick=()=>dlFile('fot-'+fFot.ym+'.csv',OpsModel.csv(report.rows),'text/csv');
  section.querySelector('#fot-print').onclick=()=>dlFile('fot-'+fFot.ym+'.html',OpsModel.printable({month:fFot.ym,rows:report.rows,estimate:report.estimate}),'text/html');
}
let fotUiState={periods:{},chart:'period'},fotUiDirty=false,fotUiLoaded=false;
function saveFotUi(){
  fotUiDirty=true;
  if(typeof nativeBridge==='function')nativeBridge('fotUi',{periods:fotUiState.periods,chart:fotUiState.chart}).catch(()=>{});
}
function loadFotUi(){
  if(fotUiLoaded||typeof nativeBridge!=='function')return;
  fotUiLoaded=true;
  nativeBridge('fotUi').then(prefs=>{
    if(fotUiDirty||!prefs)return;
    if(prefs.periods&&typeof prefs.periods==='object')fotUiState.periods={...prefs.periods};
    if(prefs.chart==='month'||prefs.chart==='period')fotUiState.chart=prefs.chart;
    if(typeof tab!=='undefined'&&tab==='fot'){collapseFotPeriods();applyFotChart();}
  }).catch(()=>{});
}
function collapseFotPeriods(){
  const heading=[...document.querySelectorAll('#app h2')].find(node=>node.textContent.trim()==='Внесённые периоды');
  const table=heading?.closest('.card')?.querySelector('table');
  if(!table)return;
  let key='';
  for(const tr of table.querySelectorAll('tr')){
    if(tr.textContent.includes('Итого за период')){
      if(!tr.dataset.periodHead)tr.dataset.periodHead=(tr.cells[0]?.innerText||'').replace(/Проекты|Скрыть/g,'').trim();
      key=tr.dataset.periodHead;
      let button=tr.querySelector('[data-period-toggle]');
      if(!button){
        button=document.createElement('button');
        button.type='button';button.className='g s';button.dataset.periodToggle=key;
        tr.cells[0]?.append(document.createTextNode(' '),button);
        button.onclick=event=>{
          event.preventDefault();event.stopPropagation();
          const id=button.dataset.periodToggle;
          fotUiState.periods={...fotUiState.periods,[id]:!fotUiState.periods[id]};
          saveFotUi();collapseFotPeriods();
        };
      }
      button.textContent=fotUiState.periods[key]?'Скрыть':'Проекты';
    }else if(key&&tr.querySelector('input.w,[data-del]'))tr.hidden=!fotUiState.periods[key];
  }
}
function applyFotChart(){
  const heading=[...document.querySelectorAll('#app h2')].find(node=>node.textContent.trim()==='Динамика ФОТ');
  const card=heading?.closest('.card'),row=card?.querySelector('.row');
  if(!card||!row)return;
  let select=row.querySelector('#fchart-mode');
  if(!select){
    const label=document.createElement('label');
    label.append('Вид');
    select=document.createElement('select');
    select.id='fchart-mode';
    select.innerHTML='<option value="period">По периодам</option><option value="month">По месяцам</option>';
    select.onchange=()=>{fotUiState.chart=select.value==='month'?'month':'period';saveFotUi();refresh();};
    label.append(select);row.append(label);
  }
  select.value=fotUiState.chart==='month'?'month':'period';
  if(fotUiState.chart!=='month'||card.dataset.monthChart==='1'||typeof fotMonthSeries!=='function'||typeof fotChart!=='function')return;
  const points=fotMonthSeries(S.fot,typeof fotMonth==='function'?fotMonth:()=>'').map(point=>{
    const bounds=typeof fotMonthBounds==='function'?fotMonthBounds(point.month):null;
    return {w:bounds?bounds.from:point.month+'-01',t:bounds?bounds.to:point.month+'-01',f:point.total};
  });
  const html=fotChart(points).replace('График ФОТ по периодам','График ФОТ по месяцам').replace('Каждая точка — один внесённый период, подпись по оси — дата его начала. Наведите на точку, чтобы увидеть сумму ФОТ за период.','Каждая точка — один месяц: сумма ФОТ по всем проектам. Суммы только показываются.');
  let node=row.nextSibling;
  while(node){const next=node.nextSibling;node.remove();node=next;}
  row.insertAdjacentHTML('afterend',html);
  card.dataset.monthChart='1';
}
window.workSpaceAcceptedGrids=()=>({grids:[],month:''});
function renderOnecGrids(){}
function openOnecPaste(){}
function openOnecGrid(){}

// Reuse the existing 30-second inactivity tick; do not add a second polling loop.
let nativeMinute=Math.floor(Date.now()/60000);
window.nativeClockTick=(stamp=Date.now())=>{
  const minute=Math.floor(stamp/60000);
  if(!nativeReady||LOCK.locked||minute===nativeMinute)return;
  const active=document.activeElement;
  if(document.querySelector('dialog[open]')||active&&(/^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)||active.isContentEditable))return;
  nativeMinute=minute;
  if(tab==='today'||tab==='tasks')refresh();
};
