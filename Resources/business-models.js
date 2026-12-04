/* Business events are explicit. Dates and contract paperwork never imply attendance or employment. */
const InternshipModel=(()=>{
 const outcomes=['scheduled','attended','missed','cancelled'];
 const labels={scheduled:'Назначена',attended:'Присутствовал',missed:'Не явился',cancelled:'Отменена'};
 function validDay(day){if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;const d=new Date(day+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===day;}
 function slot(day,time='',zone='UTC',when=''){
  if(!validDay(day)||time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))throw Error('Укажите корректную дату и время стажировки.');
  try{new Intl.DateTimeFormat('en',{timeZone:zone}).format(new Date())}catch{throw Error('Некорректный часовой пояс.');}
  if(time&&(!when||!Number.isFinite(Date.parse(when))))throw Error('Не удалось определить время стажировки.');
  return JSON.stringify({day,time,zone,when:time?new Date(when).toISOString():''});
 }
 function appointment(event){try{const x=JSON.parse(event.appointment);return validDay(x.day)?x:null}catch{return null}}
 const list=c=>Array.isArray(c.desktopInternships)?c.desktopInternships:[];
 function schedule(c,{day,time='',zone='UTC',when='',id,at,eventId}){
  const value=slot(day,time,zone,when);if(!id||list(c).some(x=>x.id===id))throw Error('Повторный идентификатор стажировки.');
  const event={id,project:c.project||'',appointment:value,outcome:'scheduled',createdAt:at,history:[{id:eventId||id,at,kind:'scheduled',appointment:value}]};
  c.desktopInternships=[...list(c),event];return event;
 }
 function reschedule(c,id,values,at,eventId){
  const event=list(c).find(x=>x.id===id);if(!event||event.outcome!=='scheduled')throw Error('Перенос доступен для назначенной стажировки.');
  const next=slot(values.day,values.time,values.zone,values.when);
  if(event.appointment===next)return false;
  event.history=[...(event.history||[]),{id:eventId,at,kind:'rescheduled',before:event.appointment,appointment:next}];event.appointment=next;return true;
 }
 function result(c,id,value,at,eventId){
  const event=list(c).find(x=>x.id===id);if(!event||!outcomes.includes(value))throw Error('Некорректный результат стажировки.');
  if(value===event.outcome)return false;
  event.history=[...(event.history||[]),{id:eventId,at,kind:'result',before:event.outcome,outcome:value}];event.outcome=value;event.resultAt=at;return true;
 }
 function after(stamp,p){
  const time=Date.parse(stamp);if(!Number.isFinite(time))return false;
  if(p.time&&p.when)return time>=Date.parse(p.when);
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en',{timeZone:p.zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(time)).map(x=>[x.type,x.value]));
  return `${parts.year}-${parts.month}-${parts.day}`>=p.day;
 }
 function analytics(candidates,{month='',project=''}={}){
  const rows=[];for(const c of candidates){for(const event of list(c)){if(project&&(event.project??c.project)!==project)continue;const p=appointment(event);if(p&&(!month||p.day.startsWith(month)))rows.push({c,event,p});}}
  const people=new Set(rows.map(x=>x.c.id)),attendedPeople=new Set(rows.filter(x=>x.event.outcome==='attended').map(x=>x.c.id));
  const converted=new Set(rows.filter(x=>x.event.outcome==='attended'&&(x.c.log||[]).some(e=>e.s==='Вышел на смену'&&typeof e.t==='string'&&after(e.t,x.p))).map(x=>x.c.id));
  return {events:rows.length,people:people.size,scheduled:rows.filter(x=>x.event.outcome==='scheduled').length,attended:rows.filter(x=>x.event.outcome==='attended').length,missed:rows.filter(x=>x.event.outcome==='missed').length,cancelled:rows.filter(x=>x.event.outcome==='cancelled').length,rescheduled:rows.reduce((n,x)=>n+(x.event.history||[]).filter(e=>e.kind==='rescheduled').length,0),attendedPeople:attendedPeople.size,converted:converted.size};
 }
 return {outcomes,labels,validDay,appointment,list,schedule,reschedule,result,analytics};
})();
const ContractAutomation=(()=>{
 const version=1,labels={collect:'Собрать документы для трудового договора',submit:'Подать документы на трудовой договор'};
 const state=s=>s.contract==='Нет'?'missing':s.contract==='Есть'?'present':'unknown';
 const eligible=s=>s.status==='Работает'&&state(s)==='missing';
 function hash(value){return [0x811c9dc5,0x9e3779b9,0x85ebca6b,0xc2b2ae35].map(seed=>{let h=seed;for(let i=0;i<value.length;i++){h=Math.imul(h^value.charCodeAt(i),16777619);h^=h>>>13;}return (h>>>0).toString(16).padStart(8,'0');}).join('');}
 const id=(staffId,cycle,kind)=>'contract-'+hash(staffId+'|'+cycle+'|'+kind);
 function preview(data){return (data.staff||[]).filter(eligible).map(s=>({staffId:s.id,name:s.name||'Без имени',project:s.project||'',tasks:Object.values(labels)}));}
 function reconcile(data){
  if(!data.cfg?.desktopContractAutomation?.enabled)return false;
  data.workTasks=Array.isArray(data.workTasks)?data.workTasks:[];
  let changed=false;const stamp=data.cfg.desktopContractAutomation.activatedAt;
  const assign=(obj,key,value)=>{if(obj[key]!==value){obj[key]=value;changed=true;}};
  for(const s of data.staff||[]){
   const current=state(s);let flow=s.desktopContractWorkflow;
   if(!flow&&!eligible(s))continue;
   if(!flow){flow=s.desktopContractWorkflow={version,cycle:0,lastContract:'missing',packetConfirmedAt:'',manualLinks:{}};changed=true;}
   if(flow.version!==1||!Number.isInteger(flow.cycle)||flow.cycle<0)throw Error('Не поддерживается цикл оформления договора.');
   if(current==='missing'&&flow.lastContract==='present'){flow.cycle++;flow.packetConfirmedAt='';flow.manualLinks={};changed=true;}
   if(current!=='unknown')assign(flow,'lastContract',current);
   const related=data.workTasks.filter(t=>t.autoContract?.staffId===s.id&&t.autoContract?.cycle===flow.cycle);
   if(current==='missing'&&s.status==='Работает'){
    for(const kind of ['collect','submit']){
     let task=related.find(t=>t.autoContract.kind===kind&&!t.autoContract.superseded);
     const linked=flow.manualLinks?.[kind];
     if(linked){const manual=data.workTasks.find(t=>t.id===linked);if(manual){
       if(manual.autoContract&&(manual.autoContract.staffId!==s.id||manual.autoContract.cycle!==flow.cycle||manual.autoContract.kind!==kind))throw Error('Ручная задача уже связана с другим оформлением.');
       if(!manual.autoContract){manual.autoContract={version,staffId:s.id,cycle:flow.cycle,kind};assign(manual,'staffId',s.id);changed=true;}
       if(task&&task!==manual){assign(task,'suspended',true);assign(task,'suspendReason','Заменена выбранной ручной задачей');if(!task.autoContract.superseded){task.autoContract.superseded=true;changed=true;}}
       task=manual;
     }}
     if(!task){const key=id(s.id,flow.cycle,kind);const collision=data.workTasks.find(t=>t.id===key);if(collision)throw Error('Конфликт идентификатора автоматической задачи; данные сохранены.');
       task={id:key,title:labels[kind],staffId:s.id,candId:s.candId||'',when:'',done:false,createdAt:stamp,autoContract:{version,staffId:s.id,cycle:flow.cycle,kind}};data.workTasks.push(task);changed=true;
     }
     assign(task,'suspended',false);assign(task,'suspendReason','');assign(task,'blocked',kind==='submit'&&!flow.packetConfirmedAt);
    }
   }else for(const task of related){if(task.autoContract.superseded)continue;
    if(current==='present'&&!task.done){assign(task,'done',true);assign(task,'resolution','contract');assign(task,'blocked',false);}
    assign(task,'suspended',current!=='present');assign(task,'suspendReason',current==='unknown'?'Уточните наличие договора':s.status!=='Работает'?'Сотрудник не работает':'');
   }
  }
  // Keep old tasks/history when an employee record has been removed.
  const ids=new Set((data.staff||[]).map(s=>s.id));
  for(const t of data.workTasks)if(t.autoContract&&!ids.has(t.autoContract.staffId)){assign(t,'suspended',true);assign(t,'suspendReason','Сотрудник удалён');}
  return changed;
 }
 function complete(data,taskId,done,at){
  const t=(data.workTasks||[]).find(t=>t.id===taskId);if(!t?.autoContract)throw Error('Автоматическая задача не найдена.');
  const s=(data.staff||[]).find(s=>s.id===t.staffId),flow=s?.desktopContractWorkflow;
  if(!flow||flow.cycle!==t.autoContract.cycle||!eligible(s)||t.suspended)throw Error('Эта задача сейчас не активна.');
  if(t.autoContract.kind==='submit'&&done&&!flow.packetConfirmedAt)throw Error('Сначала подтвердите сбор и проверку комплекта документов.');
  t.done=!!done;t.completedAt=done?at:null;t.resolution=done?'completed':'';
  if(t.autoContract.kind==='collect')flow.packetConfirmedAt=done?at:'';
  reconcile(data);return t;
 }
 function dismiss(data,taskId,at){const task=(data.workTasks||[]).find(t=>t.id===taskId);if(!task?.autoContract)throw Error('Задача не найдена.');task.done=true;task.completedAt=at;task.resolution='dismissed';reconcile(data);}
 return {version,labels,state,eligible,id,preview,reconcile,complete,dismiss};
})();
if(typeof module!=='undefined')module.exports={InternshipModel,ContractAutomation};
