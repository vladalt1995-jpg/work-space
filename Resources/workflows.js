/* Identity migration: additive, reversible, and backed up before its first commit. */
let peopleMigrationPending=false;
const peopleSetData=setData;
setData=data=>{peopleSetData(data);peopleMigrationPending=PeopleModel.ensure(S,uid).changed;};
const peopleRender=render;
render=(animated=false)=>{
  if(!LOCK.locked){const result=PeopleModel.ensure(S,uid);if(result.changed&&nativeReady)save();}
  peopleRender(animated);
};
window.preparePeopleMigration=async()=>{if(peopleMigrationPending){await nativeBridge('snapshot');return true;}return false;};
const peopleStatus=setStatus;
setStatus=(c,status)=>{peopleStatus(c,status);PeopleModel.ensure(S,uid);};

function relatedSummary(id){
  const group=PeopleModel.related(S,id);
  return `<div class="row" style="justify-content:space-between"><div><h2>Профиль человека</h2><p class="mu">Обращений: ${group.candidates.length} · записей в штате: ${group.staff.length}. Данные каждого обращения хранятся отдельно.</p></div></div><div class="chips">${group.candidates.map(c=>`<button class="g s" data-person-application="${esc(c.id)}">${esc(c.project||'Проект не указан')} · ${esc(c.status)} · ${esc(c.date)}</button>`).join('')}</div>${group.staff.length?`<p class="mu">Штат: ${group.staff.map(s=>esc(s.project)+' · '+esc(s.status)).join('; ')}</p>`:''}<div class="row"><button class="g" data-repeat-application>Новое обращение</button><button class="g" data-review-matches>Проверить совпадения</button><button class="g" data-person-history>История по всем обращениям</button><button class="b" data-candidate-script>Подготовить сообщение</button><button class="b" data-grok-draft>Черновик в Telegram</button></div>`;
}
const workflowsCard=openCard;
openCard=id=>{
  workflowsCard(id);const c=S.cands.find(c=>c.id===id);if(!c)return;PeopleModel.ensure(S,uid);
  const section=document.createElement('section');section.className='native-person';section.innerHTML=relatedSummary(c.desktopPersonId);
  const statusArea=$('#cdlg .cdb').children[1];statusArea.after(section);
  section.querySelectorAll('[data-person-application]').forEach(b=>b.onclick=()=>openCard(b.dataset.personApplication));
  section.querySelector('[data-repeat-application]').onclick=()=>repeatApplication(c);
  section.querySelector('[data-review-matches]').onclick=()=>reviewMatches(c);
  section.querySelector('[data-person-history]').onclick=()=>showPersonHistory(c.desktopPersonId);
  section.querySelector('[data-candidate-script]').onclick=()=>composeForCandidate(c);
  section.querySelector('[data-grok-draft]').onclick=()=>openGrokTelegramDraft(c);
};

function repeatApplication(c){
  const dialog=nativeDialog('Новое обращение этого человека',`<p class="mu">ФИО, контакты и документы будут перенесены. Текущая карточка и история останутся без изменений.</p><label>Проект<input name="project" list="pj" required placeholder="Выберите склад"></label><label>Статус<select name="status">${stOpts(FLOW[0])}</select></label><label>Плановый выход<input name="planExit" type="date"></label><button class="b" type="submit">Создать обращение</button>`);
  dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault();const v=Object.fromEntries(new FormData(e.target));if(!v.project.trim())return;
    const next={id:uid(),name:c.name,phone:c.phone||'',messenger:c.messenger||'',messengerContact:c.messengerContact||'',inn:c.inn||'',snils:c.snils||'',preferredName:c.preferredName||'',citizen:c.citizen||'РФ',contract:'Нет',contractDate:'',jump:!!c.jump,kugo:!!c.kugo,jumpNo:c.jumpNo||'',kugoNo:c.kugoNo||'',date:today(),project:v.project.trim(),source:'Повторное обращение',status:v.status,reason:'',note:'',nextContact:'',planExit:v.planExit,log:[{t:new Date().toISOString(),s:v.status}],msgs:[],desktopPersonId:c.desktopPersonId};
    const same=S.cands.some(x=>x.desktopPersonId===c.desktopPersonId&&x.project===next.project&&isOpen(x));
    if(same&&!confirm('У этого человека уже есть активное обращение на проект «'+next.project+'». Создать ещё одно?'))return;
    await nativeBridge('snapshot');S.cands.push(next);eventFor(next,'application','Повторное обращение создано из карточки '+c.id);if(next.status===HIRED)ensureStaff(next);PeopleModel.ensure(S,uid);save();dialog.close();openCard(next.id);toast('Создано отдельное обращение; предыдущая история сохранена');
  };
}

function reviewMatches(c){
  const suggestions=dupFind(c,c.id).map(hit=>({hit,row:(hit.kind==='кандидат'?S.cands:S.staff).find(r=>r.id===hit.id)})).filter(x=>x.row&&x.row.desktopPersonId!==c.desktopPersonId);
  const all=PeopleModel.related(S,c.desktopPersonId);
  const candidates=S.desktopPeople.people.filter(p=>!p.mergedInto&&p.id!==c.desktopPersonId);
  const dialog=nativeDialog('Связать записи одного человека',`<p class="mu">Совпадение имени или телефона — только подсказка. Объединение не удаляет обращения, сотрудников, документы или историю.</p>${suggestions.length?`<div class="native-matchlist">${suggestions.map(({hit,row})=>`<div><b>${esc(row.name)}</b><p class="mu">${esc(row.project)} · ${esc(hit.kind)} · совпадает: ${esc(hit.by)}</p><button type="button" class="g s" data-match-person="${esc(row.desktopPersonId)}">Проверить объединение</button></div>`).join('')}</div>`:'<p class="mu">Новых совпадений по документам и контактам не найдено.</p>'}<label>Или выбрать профиль вручную<select name="target"><option value="">Выбрать человека…</option>${candidates.map(p=>`<option value="${esc(p.id)}">${esc(p.name)} · ${esc(p.id.slice(0,6))}</option>`).join('')}</select></label><button class="b" type="submit">Проверить объединение</button><p class="mu">Текущий профиль: ${all.candidates.length} обращений и ${all.staff.length} записей в штате.</p>`);
  const preview=id=>{if(!id)return;dialog.close();confirmPersonMerge(c,id);};
  dialog.querySelectorAll('[data-match-person]').forEach(b=>b.onclick=()=>preview(b.dataset.matchPerson));
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();preview(e.target.elements.target.value);};
}
function confirmPersonMerge(c,target){
  const from=PeopleModel.related(S,c.desktopPersonId),to=PeopleModel.related(S,target);
  const summary=g=>`<div class="native-profile-summary"><b>${esc(g.person.name)}</b><p class="mu">${g.candidates.length} обращений · ${g.staff.length} записей в штате</p>${g.candidates.map(x=>`<p>${esc(x.project)} · ${esc(x.status)}</p>`).join('')}</div>`;
  const dialog=nativeDialog('Подтвердите: это один человек',`<div class="cgrid">${summary(from)}${summary(to)}</div><p class="mu">Свяжем историю этих профилей. Значения полей в исходных карточках не перезаписываются. Отменить объединение можно в общей истории.</p><button class="b" type="submit">Да, это один человек — объединить</button>`);
  dialog.querySelector('form').onsubmit=async e=>{e.preventDefault();try{if(!await window.nativeFlush())throw Error('Сначала сохраните изменения');await nativeBridge('snapshot');PeopleModel.merge(S,from.person.id,to.person.id,uid);save();dialog.close();openCard(c.id);toast('Профили связаны; все исходные записи сохранены');}catch(error){alert(error.message);}};
}
function showPersonHistory(personId){
  const group=PeopleModel.related(S,personId),events=PeopleModel.timeline(S,personId);
  const merges=S.desktopPeople.merges.filter(m=>!m.undone&&PeopleModel.canonical(S,m.to)===group.person.id).slice().reverse();
  const dialog=nativeDialog('Общая история человека',`<p class="mu">${esc(group.person.name)} · ${group.candidates.length} обращений · ${group.staff.length} записей в штате</p><div class="tl">${events.slice(0,150).map(e=>`<div><b>${esc(e.text)}</b><div class="mu">${fdt(e.at)} · ${esc(e.project||'Без проекта')}</div></div>`).join('')||'<p class="mu">Событий пока нет</p>'}</div>${events.length>150?`<p class="mu">Показаны последние 150 из ${events.length}. Полная история остаётся в базе.</p>`:''}${merges.length?`<section><h2>Объединения профилей</h2>${merges.map(m=>`<div class="row"><span class="mu">${fdt(m.at)} · связаны записи: ${m.associations.length}</span><button type="button" class="g s" data-undo-merge="${esc(m.id)}">Отменить объединение</button></div>`).join('')}</section>`:''}`);
  dialog.querySelector('form').onsubmit=e=>e.preventDefault();
  dialog.querySelectorAll('[data-undo-merge]').forEach(b=>b.onclick=async()=>{if(!confirm('Разделить профили обратно? Обращения и записи сотрудников останутся в базе.'))return;try{await nativeBridge('snapshot');PeopleModel.undoMerge(S,b.dataset.undoMerge);save();dialog.close();if($('#cdlg').open)openCard($('#cdlg').dataset.id);toast('Объединение отменено');}catch(error){alert(error.message);}});
}

function composeForCandidate(c){
  const scripts=S.scripts.filter(s=>!s.project||s.project===c.project).sort((a,b)=>Number(b.stage===c.status)-Number(a.stage===c.status)||Number(b.pinned)-Number(a.pinned));
  if(!scripts.length){toast('Для этого проекта пока нет скриптов. Добавьте скрипт в разделе «Скрипты».');return;}
  let selected=scripts[0],generated='',edited=false;
  const recruiterToken=s=>/(?:рекрутер[а-я]*|меня зовут)\s*[\{\[]имя[\}\]]/i.test(s.text||'');
  const oneWord=String(c.name||'').trim().split(/\s+/).length===1?c.name:'';
  const dialog=nativeDialog('Сообщение кандидату',`<p class="mu">${esc(c.name)} · ${esc(c.project)} · ${esc(c.messenger||'Мессенджер не выбран')}</p><label>Скрипт<select name="script">${scripts.map(s=>`<option value="${esc(s.id)}">${esc(s.title)}${s.stage===c.status?' · текущий этап':''}</option>`).join('')}</select></label><div class="cgrid"><label>Значение {имя} / [имя] в этом шаблоне<input name="preferred" value="${esc(recruiterToken(selected)?'':c.preferredName||oneWord)}" placeholder="Проверьте: имя кандидата, рекрутера или менеджера"></label><label>Имя менеджера<input name="manager" value="${esc(S.cfg.managerName||'')}" placeholder="Для подстановки {менеджер}"></label></div><button type="button" class="g s" data-regenerate>Обновить подстановки</button><label>Текст перед копированием<textarea name="message" rows="8"></textarea></label><p class="mu" data-leftovers></p><div data-script-photos></div><div class="row"><button type="button" class="b" data-copy-composed>Скопировать текст</button><button type="button" class="g" data-open-composed>Скопировать и открыть мессенджер</button></div><p class="mu">Сообщение не отправляется автоматически. После перехода вставьте текст в нужный диалог и проверьте его перед отправкой.</p>`);
  const form=dialog.querySelector('form'),message=form.elements.message;
  const updateUnresolved=()=>{const missing=ScriptValues.unresolved(message.value);dialog.querySelector('[data-leftovers]').textContent=missing.length?'Осталось заполнить: '+missing.join(', '):'Все подстановки заполнены. Проверьте смысл и обращение.';};
  const photos=()=>{const list=mediaOf(selected);dialog.querySelector('[data-script-photos]').innerHTML=list.length?`<div class="native-compose-photos"><span class="mu">Фотографии из шаблона · ${list.length}</span><div class="pgrid">${list.map(m=>`<div class="pth"><img src="${/^data:image\/(png|jpeg|webp);base64,/.test(m.data||'')?esc(m.data):''}" alt="${esc(m.name)}"><span class="pn">${esc(m.name)}</span></div>`).join('')}</div><div class="row"><button type="button" class="g s" data-composed-photos>Скопировать фото</button><button type="button" class="g s" data-composed-download>Скачать фото</button></div></div>`:'';const copy=dialog.querySelector('[data-composed-photos]'),download=dialog.querySelector('[data-composed-download]');if(copy)copy.onclick=()=>copyPhotos(selected);if(download)download.onclick=()=>downloadAll(selected);};
  const generate=()=>{generated=ScriptValues.render(selected.text,c,{name:form.elements.preferred.value.trim(),manager:form.elements.manager.value.trim()});message.value=generated;edited=false;updateUnresolved();photos();};
  form.elements.script.onchange=e=>{if(edited&&!confirm('Заменить изменённый текст выбранным скриптом?')){e.target.value=selected.id;return;}selected=scripts.find(s=>s.id===e.target.value);form.elements.preferred.value=recruiterToken(selected)?'':c.preferredName||oneWord;generate();};
  message.oninput=()=>{edited=message.value!==generated;updateUnresolved();};
  dialog.querySelector('[data-regenerate]').onclick=()=>{if(edited&&!confirm('Заменить ручные правки текстом с обновлёнными подстановками?'))return;generate();};
  const copy=async()=>{if(!message.value.trim())return false;if(ScriptValues.unresolved(message.value).length){alert('Сначала заполните все поля в фигурных или квадратных скобках.');return false;}const ok=await copyText(message.value);if(!ok)return false;S.cfg.managerName=form.elements.manager.value.trim();selected.lastUsed=Date.now();eventFor(c,'script','Скопирован текст по шаблону «'+selected.title+'»; отправка не подтверждена');save();toast('Текст скопирован. Вставьте в нужный диалог (⌘V).');return true;};
  dialog.querySelector('[data-copy-composed]').onclick=copy;
  dialog.querySelector('[data-open-composed]').onclick=async()=>{const channel={Telegram:1,Max:2,MAX:2,WhatsApp:3}[c.messenger];if(!channel){alert('Выберите мессенджер в карточке кандидата.');return;}const key=ChatLinks.keyFor(c.messenger);if(!ChatLinks.get(c,key)){editCandidateChat(c,key);return;}try{if(await copy())await openCandidateChat(c,key);}catch(error){alert(error.message);}};
  form.onsubmit=e=>e.preventDefault();generate();
}

copyText=async text=>{try{const result=await nativeBridge('clipboard',{text:String(text)});return !!result.copied;}catch{return false;}};
const clipboardImage=async blob=>{try{const result=await nativeBridge('clipboardImage',{base64:b64(await blob.arrayBuffer())});return !!result.copied;}catch{return false;}};
copyPhotos=async s=>{const ms=mediaOf(s);if(!ms.length){toast('В шаблоне нет фото');return;}try{const blob=ms.length===1?await pngBlob(ms[0].data):await collageBlob(ms);const ok=await clipboardImage(blob);toast(ok?'Фото скопированы. Вставьте их в нужный диалог (⌘V).':'Не удалось скопировать фото. Используйте скачивание.');}catch{toast('Не удалось подготовить фото');}};
copyPhoto=async id=>{const m=S.media.find(m=>m.id===id);return m?clipboardImage(await pngBlob(m.data)):false;};

const workflowFieldNames={name:'имя',phone:'телефон',messenger:'мессенджер',messengerContact:'контакт в мессенджере',inn:'ИНН',snils:'СНИЛС',date:'дата обращения',source:'источник',citizen:'гражданство',contract:'договор',jump:'установка Jump',jumpNo:'номер Jump',kugo:'установка Qugo',kugoNo:'номер Qugo',reason:'причина отказа',position:'должность',start:'дата начала',end:'дата окончания',contractDate:'дата договора'};
$('#cdlg').addEventListener('change',e=>{const key=e.target.dataset.k;if(!key||['note','project','nextContact','planExit'].includes(key))return;const c=S.cands.find(c=>c.id===$('#cdlg').dataset.id);if(c){if(key==='contract'){c.readiness={...(c.readiness||{}),contract:c.contract==='Есть'};const box=$('#cdlg [data-readiness=contract]');if(box)box.checked=c.contract==='Есть';}eventFor(c,'edit','Изменено поле: '+(workflowFieldNames[key]||key));save();}});
$('#sdlg').addEventListener('change',e=>{const key=e.target.dataset.k;if(!key)return;const s=S.staff.find(s=>s.id===$('#sdlg').dataset.id);if(s){eventFor(s,'edit','Изменено поле сотрудника: '+(workflowFieldNames[key]||key));save();}});
$('#sdlg').addEventListener('click',e=>{const target=e.target.closest('[data-ss]');if(!target)return;const s=S.staff.find(s=>s.id===$('#sdlg').dataset.id);if(s&&s.status!==target.dataset.ss)eventFor(s,'status','Статус сотрудника: '+s.status+' → '+target.dataset.ss);},true);
const workflowStaff=openStaff;
openStaff=id=>{workflowStaff(id);const s=S.staff.find(s=>s.id===id);if(!s)return;PeopleModel.ensure(S,uid);const group=PeopleModel.related(S,s.desktopPersonId);const block=document.createElement('section');block.className='native-person';block.innerHTML=`<h2>История человека</h2><p class="mu">Обращений: ${group.candidates.length} · записей в штате: ${group.staff.length}</p><div class="chips">${group.candidates.map(c=>`<button class="g s" data-linked-candidate="${esc(c.id)}">${esc(c.project)} · ${esc(c.status)}</button>`).join('')}</div><button class="g" data-staff-person-history>Открыть общую историю</button>`;$('#sdlg .cdb').append(block);block.querySelector('[data-staff-person-history]').onclick=()=>showPersonHistory(s.desktopPersonId);block.querySelectorAll('[data-linked-candidate]').forEach(b=>b.onclick=()=>{$('#sdlg').close();openCard(b.dataset.linkedCandidate);});};

function editTask(id){
  const task=taskList().find(t=>t.id===id);if(!task)return;
  const dialog=nativeDialog('Изменить задачу',`<label>Что сделать<input name="title" value="${esc(task.title)}" required maxlength="300"></label><label>Кандидат<select name="candId"><option value="">Личная задача</option>${task.candId&&!S.cands.some(c=>c.id===task.candId)?`<option value="${esc(task.candId)}" selected>Кандидат удалён · связь сохранена</option>`:''}${S.cands.map(c=>`<option value="${esc(c.id)}" ${task.candId===c.id?'selected':''}>${esc(c.name)} · ${esc(c.project)}</option>`).join('')}</select></label><label>Дата и время<input type="datetime-local" name="when" value="${esc(task.when||'')}"></label><div class="row"><button class="g s" type="button" data-task-undated>Убрать срок</button><span class="mu">Без даты задача сохраняется в списке «Без срока», без напоминания.</span></div><button type="submit" class="b">Сохранить</button>`);
  bindTaskDate(dialog);
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const v=Object.fromEntries(new FormData(e.target));if(!v.title.trim())return;Object.assign(task,{title:v.title.trim(),when:v.when||'',candId:v.candId,updatedAt:new Date().toISOString()});const c=S.cands.find(c=>c.id===task.candId);if(c)eventFor(c,'task','Задача изменена: '+task.title);save();dialog.close();if(tab==='tasks'||tab==='today')refresh();toast('Задача обновлена');};
}
window.nativeOpenReminder=id=>{
  if(!nativeReady||LOCK.locked)return false;
  document.querySelectorAll('dialog[open]').forEach(d=>d.close());
  if(id.startsWith('contact-')||id.startsWith('exit-')){const cand=id.replace(/^(contact|exit)-/,'');if(S.cands.some(c=>c.id===cand)){openTab('today');openCard(cand);return true;}}
  openTab('tasks');const task=taskList().find(t=>t.id===id);if(task)editTask(id);return true;
};
