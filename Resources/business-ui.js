/* 1.0.3: explicit appointments and contract tasks. No migration of historical outcomes. */
const businessSave=saveNow;
saveNow=async()=>{
 try {
  if(nativeReady&&!LOCK.locked){
   const migrated=WorkspaceSchema.migrate(S);if(migrated.changed){await nativeBridge('snapshot');S=migrated.data;rev++;dirty=true;}
   if(ContractAutomation.reconcile(S)){rev++;dirty=true;}
   for(const candidate of S.cands||[]){if(candidate.status==='Взять в работу'&&!candidate.desktopIntakeReminderCreated){ensureIntakeReminder(candidate);rev++;dirty=true;}}
  }
 }catch(error){dirty=true;nativeSaveOK=false;nativeSaveError=error.message||String(error);bkNote();return;}
 return businessSave();
};
function internshipForm(c,event=null){
 const existing=event?InternshipModel.appointment(event):null;
 const dialog=nativeDialog(event?'Перенести стажировку':'Назначить стажировку',`<p class="mu">${esc(c.name)} · ${esc(c.project||'Проект не указан')}</p><label>Дата<input required name="day" type="date" value="${esc(existing?.day||'')}"></label><label>Время (необязательно)<input name="time" type="time" value="${esc(existing?.time||'')}"></label><p class="mu">Время задаётся в часовом поясе этого Mac. Уведомление создаётся, если указано время. Факт явки отмечается отдельно.</p><button type="submit" class="b">Сохранить назначение</button>`);
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault();try{
   const day=e.target.elements.day.value,time=e.target.elements.time.value,zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
   const values={day,time,zone,when:time?new Date(day+'T'+time).toISOString():''},at=new Date().toISOString();
   // Browser may normalize a nonexistent local DST time; do not silently schedule another time.
   if(time){const d=new Date(values.when),pad=n=>String(n).padStart(2,'0');if(`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`!==day||`${pad(d.getHours())}:${pad(d.getMinutes())}`!==time)throw Error('Это время отсутствует в местном календаре. Выберите другое.');}
   if(event)InternshipModel.reschedule(c,event.id,values,at,uid());else {InternshipModel.schedule(c,{...values,id:uid(),eventId:uid(),at});setStatus(c,'Стажировка');}
   eventFor(c,'internship',event?'Стажировка перенесена':'Назначена стажировка');save();
   if(!await window.nativeFlush())throw Error('Назначение пока не сохранено на Mac. Оставьте приложение открытым.');
   dialog.close();openCard(c.id);toast('Стажировка сохранена');
  }catch(error){alert(error.message);}
 };
}
function internshipSection(c){
 const events=[...InternshipModel.list(c)].sort((a,b)=>(InternshipModel.appointment(b)?.day||'').localeCompare(InternshipModel.appointment(a)?.day||''));
 const section=document.createElement('section');section.className='card internship-card';
 section.innerHTML=`<div class="row" style="justify-content:space-between"><h2>Стажировки</h2><button class="b s" data-assign>Назначить дату</button></div>${c.status===LOST?'<p class="mu">Историческая стадия «Не дошёл» сохранена. Новую стадию можно выбрать в карточке; старая история останется.</p>':''}${events.length?events.map(event=>{
  const p=InternshipModel.appointment(event);return `<div class="internship-row"><div><b>${esc(p?.day||'Некорректная дата')}${p?.time?' · '+esc(p.time):''}</b><p class="mu">${esc(InternshipModel.labels[event.outcome]||event.outcome)}${p?.time?' · '+esc(p.zone):''} · переносов: ${(event.history||[]).filter(x=>x.kind==='rescheduled').length}</p></div><div class="row">${event.outcome==='scheduled'?`<button class="g s" data-internship-move="${esc(event.id)}">Перенести</button><button class="g s" data-internship-result="attended" data-event="${esc(event.id)}">Присутствовал</button><button class="g s" data-internship-result="missed" data-event="${esc(event.id)}">Не явился</button><button class="g s" data-internship-result="cancelled" data-event="${esc(event.id)}">Отменить</button>`:`<button class="g s" data-internship-result="scheduled" data-event="${esc(event.id)}">Исправить отметку</button>`}</div></div>`;
 }).join(''):'<p class="mu">Стажировка ещё не назначена. Наступление даты не меняет результат автоматически.</p>'}`;
 section.querySelector('[data-assign]').onclick=()=>internshipForm(c);
 section.querySelectorAll('[data-internship-move]').forEach(b=>b.onclick=()=>internshipForm(c,events.find(x=>x.id===b.dataset.internshipMove)));
 section.querySelectorAll('[data-internship-result]').forEach(b=>b.onclick=async()=>{
  if(!confirm('Отметить результат: «'+InternshipModel.labels[b.dataset.internshipResult]+'»? Выход на смену отмечается отдельно.'))return;
  InternshipModel.result(c,b.dataset.event,b.dataset.internshipResult,new Date().toISOString(),uid());eventFor(c,'internship','Результат стажировки: '+InternshipModel.labels[b.dataset.internshipResult]);save();
  if(await window.nativeFlush())openCard(c.id);else alert('Изменение результата ещё не сохранено.');
 });return section;
}
const businessCard=openCard;
openCard=id=>{businessCard(id);const c=S.cands.find(x=>x.id===id);if(c)$('#cdlg .cdb').append(internshipSection(c));};
const businessTaskRow=taskRow;
taskRow=t=>{
 if(!t.staffId)return businessTaskRow(t);
 const s=S.staff.find(s=>s.id===t.staffId),time=TaskModel.due(t),date=Number.isFinite(time)?new Date(time).toLocaleString('ru-RU'):'Без срока';
 const state=t.resolution==='contract'?'Договор оформлен':t.resolution==='dismissed'?'Задача отклонена':t.suspended?t.suspendReason:t.done?'Выполнено':t.blocked?'Ожидает подтверждения комплекта':'Активна';
 return `<div class="titem taskrow ${t.done?'taskdone':''}"><input type="checkbox" data-taskdone="${esc(t.id)}" ${t.done?'checked':''} ${t.suspended||t.blocked?'disabled':''} aria-label="Выполнено: ${esc(t.title)}"><div class="who"><button class="nm" data-edit-task="${esc(t.id)}">${esc(t.title)}</button><div class="mu">${s?`<button class="nm" data-native-staff="${esc(s.id)}">${esc(s.name)}</button> · ${esc(s.project||'')}`:'Сотрудник удалён'} · ${esc(date)}</div><div class="mu">${esc(state)}</div></div>${!t.done&&!t.suspended?`<button class="g s" data-taskdelay="${esc(t.id)}">Завтра</button>`:''}<button class="g s" data-taskdelete="${esc(t.id)}">${t.autoContract?'Отклонить':'×'}</button></div>`;
};
const businessTaskEdit=editTask;
editTask=id=>{
 const task=taskList().find(t=>t.id===id);if(!task?.autoContract)return businessTaskEdit(id);
 const s=S.staff.find(s=>s.id===task.staffId);
 const dialog=nativeDialog('Задача по трудовому договору',`<p class="mu">${esc(s?.name||'Сотрудник удалён')} · ${esc(s?.project||'')}</p><label>Название<input required name="title" maxlength="300" value="${esc(task.title)}"></label><label>Срок<input type="datetime-local" name="when" value="${esc(task.when||'')}"></label><label>Комментарий<textarea name="note">${esc(task.note||'')}</textarea></label><p class="mu">Срок задаётся вручную. Подача документов не подтверждает заключение договора.</p><button type="submit" class="b">Сохранить</button>`);
 dialog.querySelector('form').onsubmit=e=>{e.preventDefault();task.title=e.target.elements.title.value.trim();task.when=e.target.elements.when.value;task.note=e.target.elements.note.value;task.updatedAt=new Date().toISOString();save();dialog.close();if(tab==='tasks'||tab==='today')refresh();};
};
document.addEventListener('change',e=>{
 const id=e.target.dataset?.taskdone,task=taskList().find(t=>t.id===id);if(!task?.autoContract)return;
 e.stopImmediatePropagation();
 try {
  if(e.target.checked&&task.autoContract.kind==='collect'&&!confirm('Подтверждаете, что комплект документов собран и проверен?')){e.target.checked=false;return;}
  ContractAutomation.complete(S,id,e.target.checked,new Date().toISOString());save();if(tab==='tasks'||tab==='today')refresh();
 }catch(error){e.target.checked=!!task.done;alert(error.message);}
},true);
document.addEventListener('click',e=>{
 const button=e.target.closest?.('button');if(!button)return;
 if(button.dataset.nativeStaff){e.stopImmediatePropagation();document.querySelectorAll('dialog[open]').forEach(d=>d.close());openStaff(button.dataset.nativeStaff);return;}
 const task=taskList().find(t=>t.id===button.dataset.taskdelete);if(!task?.autoContract)return;
 e.stopImmediatePropagation();if(!confirm('Отклонить автоматическую задачу в этом цикле оформления? Она останется в истории и не появится повторно.'))return;
 ContractAutomation.dismiss(S,task.id,new Date().toISOString());save();refresh();
},true);
const businessStaff=openStaff;
openStaff=id=>{
 businessStaff(id);const s=S.staff.find(x=>x.id===id);if(!s)return;
 const section=document.createElement('section');section.className='card contract-tasks';
 const tasks=taskList().filter(t=>t.staffId===id&&t.autoContract&&!t.autoContract.superseded&&t.autoContract.cycle===s.desktopContractWorkflow?.cycle);
 section.innerHTML=`<h2>Оформление трудового договора</h2><p class="mu">${S.cfg.desktopContractAutomation?.enabled?'Автоматические задачи включены': 'Автоматические задачи можно включить в настройках после проверки списка сотрудников.'}</p>${tasks.map(taskRow).join('')||'<p class="mu">Нет задач текущего цикла оформления.</p>'}${s.candId&&S.cands.some(c=>c.id===s.candId)?`<button class="g" data-doc-candidate>Открыть комплект документов кандидата</button>`:''}`;
 section.querySelector('[data-doc-candidate]')?.addEventListener('click',()=>{$('#sdlg').close();openCard(s.candId);});$('#sdlg .cdb').append(section);
};
function contractPreview(){
 const preview=ContractAutomation.preview(S),manual=taskList().filter(t=>!t.autoContract&&!t.done);
 const dialog=nativeDialog('Автоматические задачи по договорам',`<p class="mu">Сотрудников без договора: ${preview.length}. Для каждого создаются две задачи без произвольного срока. Можно явно связать подходящие ручные задачи; совпадение текста или ФИО ничего не объединяет автоматически.</p><div class="contract-preview">${preview.map(row=>`<section class="card"><b>${esc(row.name)}</b><p class="mu">${esc(row.project)}</p>${['collect','submit'].map(kind=>`<label>${esc(ContractAutomation.labels[kind])}<select data-link-staff="${esc(row.staffId)}" data-link-kind="${kind}"><option value="">Создать новую задачу</option>${manual.filter(t=>t.staffId===row.staffId||t.candId&&t.candId===S.staff.find(s=>s.id===row.staffId)?.candId||/документ|договор/i.test(t.title)).map(t=>`<option value="${esc(t.id)}">${esc(t.title)}</option>`).join('')}</select></label>`).join('')}</section>`).join('')||'<p>Сотрудников с подтверждённым отсутствием договора сейчас нет. Новые подходящие сотрудники будут обработаны автоматически.</p>'}</div><button type="submit" class="b">Включить автоматические задачи</button>`);
 dialog.querySelector('form').onsubmit=async e=>{
  e.preventDefault();try{
   const links=[...dialog.querySelectorAll('[data-link-staff]')].filter(s=>s.value),selected=new Set();
   for(const input of links){if(selected.has(input.value))throw Error('Одну ручную задачу нельзя связать с двумя этапами или сотрудниками.');selected.add(input.value);}
   await nativeBridge('snapshot');
   S.cfg.desktopContractAutomation={version:1,enabled:true,activatedAt:new Date().toISOString()};ContractAutomation.reconcile(S);
   for(const input of links){const s=S.staff.find(s=>s.id===input.dataset.linkStaff);s.desktopContractWorkflow.manualLinks[input.dataset.linkKind]=input.value;}
   ContractAutomation.reconcile(S);save();if(!await window.nativeFlush())throw Error('Не удалось подтвердить сохранение.');dialog.close();refresh();toast('Автоматические задачи включены');
  }catch(error){alert(error.message);}
 };
}
const businessSettings=VIEWS.settings;
VIEWS.settings=()=>{
 businessSettings();const section=document.createElement('section');section.className='card settings-card settings-wide';
 section.innerHTML=`<h2>Автоматические задачи по договорам</h2><p class="mu">Для работающих сотрудников с отметкой «Нет договора»: сбор документов и подача. Статус «Есть договор» закрывает активные задачи, сохраняя историю.</p><p>${S.cfg.desktopContractAutomation?.enabled?'Включены':'Пока не включены'}</p><button class="g" data-contract-settings>${S.cfg.desktopContractAutomation?.enabled?'Проверить текущие задачи':'Проверить список и включить'}</button>`;
 document.querySelector('.settings-grid').append(section);section.querySelector('button').onclick=()=>{if(S.cfg.desktopContractAutomation?.enabled){taskView.filter='all';openTab('tasks');}else contractPreview();};
};
const businessToday=VIEWS.today;
VIEWS.today=()=>{
 if(typeof reactScreen==='function'&&reactScreen()&&window.workSpaceStripeDesign?.()){businessToday();return;}
 businessToday();const rows=[];for(const c of S.cands)for(const event of InternshipModel.list(c)){const p=InternshipModel.appointment(event);if(event.outcome==='scheduled'&&p)rows.push({c,event,p});}
 if(!rows.length)return;rows.sort((a,b)=>a.p.day.localeCompare(b.p.day));const section=document.createElement('section');section.className='card';
 section.innerHTML='<h2>Стажировки и ожидающие отметки</h2>'+rows.slice(0,12).map(x=>`<div class="titem"><div><button class="nm" data-internship-card="${esc(x.c.id)}">${esc(x.c.name)}</button><p class="mu">${esc(x.p.day)} ${esc(x.p.time||'Без времени')} · ${esc(x.c.project||'')}</p></div><span class="tg">${x.p.day<=today()?'Ожидает результата':'Назначена'}</span></div>`).join('')+(rows.length>12?`<p class="mu">Всего ожидают отметки: ${rows.length}. Остальные доступны в карточках кандидатов.</p>`:'');
 section.querySelectorAll('[data-internship-card]').forEach(b=>b.onclick=()=>openCard(b.dataset.internshipCard));$('#app').prepend(section);
};
const businessStats=VIEWS.stats;
VIEWS.stats=()=>{
 businessStats();const stats=InternshipModel.analytics(S.cands,{month:fStat.month,project:fStat.proj}),section=document.createElement('section');section.className='card';
 section.innerHTML=`<h2>Стажировки · по дате назначения</h2><p class="mu">Период и проект задаются фильтрами выше. События учитываются отдельно от количества кандидатов; наступление даты не подтверждает явку.</p><div class="kpis">${[['Событий',stats.events],['Кандидатов',stats.people],['Ожидаются',stats.scheduled],['Присутствовали',stats.attended],['Не явились',stats.missed],['Отменены',stats.cancelled],['Переносов',stats.rescheduled],['Вышли после стажировки',stats.converted],['Конверсия в выход',stats.attendedPeople?Math.round(stats.converted/stats.attendedPeople*100)+'%':'—']].map(([title,value])=>`<div class="kpi"><span>${title}</span><div>${value}</div></div>`).join('')}</div>`;
 $('#app').append(section);
};
window.internshipReminders=()=>S.cands.flatMap(c=>InternshipModel.list(c).filter(e=>e.outcome==='scheduled').map(e=>({id:'internship-'+e.id,when:Date.parse(InternshipModel.appointment(e)?.when||'')})));
const businessReminderOpen=window.nativeOpenReminder;
window.nativeOpenReminder=id=>{
 if(!nativeReady||LOCK.locked)return false;
 const c=id.startsWith('internship-')?S.cands.find(c=>InternshipModel.list(c).some(e=>e.id===id.slice(11))):null;
 const t=taskList().find(t=>t.id===id);if(c){document.querySelectorAll('dialog[open]').forEach(d=>d.close());openCard(c.id);return true;}
 if(t?.staffId&&S.staff.some(s=>s.id===t.staffId)){document.querySelectorAll('dialog[open]').forEach(d=>d.close());openStaff(t.staffId);return true;}
 return businessReminderOpen(id);
};

// One reminder per intake transition; existing pending tasks retain their chosen time.
function ensureIntakeReminder(candidate){
 const pending=taskList().find(t=>t.candId===candidate.id&&t.intakeReminder&&!t.done);
 if(!pending){const when=new Date(Date.now()+60*60*1000);taskList().push({id:uid(),candId:candidate.id,title:'Взять кандидата в работу',when:iso(when)+'T'+pad2(when.getHours())+':'+pad2(when.getMinutes()),done:false,intakeReminder:true,createdAt:new Date().toISOString()});}
 candidate.desktopIntakeReminderCreated=true;
}
const intakeStatus=setStatus;
setStatus=(candidate,status)=>{
 const changed=candidate.status!==status;intakeStatus(candidate,status);
 if(changed){candidate.desktopIntakeReminderCreated=false;if(status==='Взять в работу'){ensureIntakeReminder(candidate);save();toast('Напоминание через час. Время можно изменить в задачах.');}if(status==='Отказ'){if(typeof refresh==='function')refresh();toast('Карточка в архиве');}}
};
