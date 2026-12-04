/* Explicit per-record chat links for candidates and staff. Never infer a match from a name. */
const ChatLinks=(()=>{
 const services={telegram:{title:'Telegram',index:1,host:'web.telegram.org'},max:{title:'MAX',index:2,host:'web.max.ru'},whatsapp:{title:'WhatsApp',index:3,host:'web.whatsapp.com'}};
 const keyFor=name=>({Telegram:'telegram',Max:'max',MAX:'max',WhatsApp:'whatsapp'}[name]||'');
 function normalize(key,input){
  const service=services[key];if(!service)throw Error('Неизвестный мессенджер');
  let value=String(input||'').trim();
  if(key==='whatsapp'&&/^\+?[1-9][0-9 ()-]{6,24}$/.test(value)){
   const phone=value.replace(/[^0-9]/g,'');if(!/^[1-9][0-9]{6,14}$/.test(phone))throw Error('Укажите международный номер, включая код страны');
   value='https://web.whatsapp.com/send?phone='+phone;
  }
  if(value.length>2048||/[\s\\\x00-\x1f]/.test(value))throw Error('Некорректная ссылка');
  let url;try{url=new URL(value);}catch{throw Error('Вставьте полный адрес чата из веб-версии');}
  if(url.protocol!=='https:'||url.hostname!==service.host||url.port||url.username||url.password)throw Error('Нужна ссылка на '+service.host);
  if(key==='telegram'){
   if(!/^\/(a|k)\/$/.test(url.pathname)||url.search||!/^#(?:-?[0-9]{1,20}|@[A-Za-z0-9_]{5,32})$/.test(url.hash))throw Error('Откройте диалог в Telegram Web и возьмите его адрес с идентификатором после #');
  }else if(key==='whatsapp'){
   const phone=url.searchParams.get('phone');
   if(url.pathname!=='/send'||url.hash||!phone||!/^[1-9][0-9]{6,14}$/.test(phone)||[...url.searchParams.keys()].some(k=>k!=='phone')||url.searchParams.getAll('phone').length!==1)throw Error('Для WhatsApp укажите международный номер или https://web.whatsapp.com/send?phone=номер');
  }else{
   // Store opaque MAX web routes, never invent a route from a phone number.
   if(url.search||!/^\/[A-Za-z0-9_/-]*$/.test(url.pathname)||!/^#?[A-Za-z0-9_/@:-]*$/.test(url.hash)||/\/(?:login|auth|settings|profile|qr)(?:\/|$)/i.test(url.pathname+url.hash)||!/[0-9]/.test(url.pathname+url.hash))throw Error('Нужен адрес конкретного диалога MAX Web с идентификатором. Главная страница и адрес входа не подходят');
  }
  return url.href;
 }
 const get=(c,key)=>c.desktopChats?.version===1?c.desktopChats.links?.[key]:undefined;
 function put(c,key,input,label,confirmed,at=new Date().toISOString()){
  if(!confirmed)throw Error('Сначала проверьте получателя и подтвердите связь');
  const url=normalize(key,input);const old=c.desktopChats||{version:1,links:{}};
  if(old.version!==1||!old.links||typeof old.links!=='object')throw Error('Неподдерживаемый формат связей чатов');
  c.desktopChats={...old,links:{...old.links,[key]:{url,label:String(label||c.name||'').trim().slice(0,200),confirmedAt:at}}};return get(c,key);
 }
 function remove(c,key){const old=c.desktopChats;if(!old)return;const links={...old.links};delete links[key];c.desktopChats={...old,links};}
 function inherit(source,target){
  if(target.desktopChats!==undefined||!source.desktopChats)return false;
  const links={};
  for(const [key,link] of Object.entries(source.desktopChats.links||{})){
   if(link.confirmedAt){normalize(key,link.url);links[key]={...link};}
  }
  if(!Object.keys(links).length)return false;
  target.desktopChats={version:1,links};return true;
 }
 return {services,keyFor,normalize,get,put,remove,inherit};
})();

function chatRecordKind(c){
 if(S.cands.includes(c))return 'candidate';
 if(S.staff.includes(c))return 'staff';
 throw Error('Карточка изменилась. Откройте её заново.');
}
function reopenChatRecord(c){if(chatRecordKind(c)==='staff')openStaff(c.id);else openCard(c.id);}
const chatsCard=openCard;
openCard=id=>{chatsCard(id);const c=S.cands.find(x=>x.id===id);if(c)appendChatSection(c,'candidate');};
const chatsStaffCard=openStaff;
openStaff=id=>{chatsStaffCard(id);const s=S.staff.find(x=>x.id===id);if(s)appendChatSection(s,'staff');};
const chatsStaffFromCand=staffFromCand;
staffFromCand=(c,...args)=>{const s=chatsStaffFromCand(c,...args);ChatLinks.inherit(c,s);return s;};
function appendChatSection(c,kind){
 if(typeof reactScreen==='function'&&reactScreen()){
  const host=document.createElement('div');host.dataset.reactIsland='chat-column';host.dataset.person=c.id;host.dataset.kind=kind;
  $(kind==='staff'?'#sdlg .cdb':'#cdlg .cdb').children[1].after(host);
  window.workSpacePaint?.();return;
 }
 const section=document.createElement('section');section.className='native-person native-chats';
 section.innerHTML='<h2>'+ (kind==='staff'?'Чаты сотрудника':'Чаты кандидата')+'</h2><p class="mu">Сохранённые диалоги открываются в ваших аккаунтах. Переписка и вложения пока не загружаются в карточку.</p>'+Object.entries(ChatLinks.services).map(([key,service])=>{
  const link=ChatLinks.get(c,key);
  const state=typeof OpsModel==='undefined'?(link?'current':'missing'):OpsModel.linkState(key,link?.url,ChatLinks.normalize);
  const stale=state==='stale';
  return `<div class="native-chat-row"><div><b>${service.title}</b><p class="mu">${link?(stale?'Связь устарела — привяжите диалог заново':'Связь подтверждена вами · '+esc(link.label)):'Диалог не привязан'}</p></div><div class="row">${link&&!stale?`<button class="b s" data-chat-open="${key}">Открыть чат</button>`:''}<button class="g s" data-chat-edit="${key}">${stale?'Привязать заново':link?'Изменить связь':'Привязать чат'}</button>${link?`<button class="g s" data-chat-remove="${key}">Отвязать</button>`:''}</div></div>`;
 }).join('');
 $(kind==='staff'?'#sdlg .cdb':'#cdlg .cdb').children[1].after(section);
 section.querySelectorAll('[data-chat-open]').forEach(b=>b.onclick=()=>openCandidateChat(c,b.dataset.chatOpen).catch(e=>alert(e.message)));
 section.querySelectorAll('[data-chat-edit]').forEach(b=>b.onclick=()=>editCandidateChat(c,b.dataset.chatEdit));
 section.querySelectorAll('[data-chat-remove]').forEach(b=>b.onclick=async()=>{const key=b.dataset.chatRemove;if(!confirm('Убрать связь с '+ChatLinks.services[key].title+'? Сам диалог и переписка останутся в мессенджере.'))return;await commitCandidateChat(c,()=>ChatLinks.remove(c,key),'Связь с '+ChatLinks.services[key].title+' удалена').then(()=>reopenChatRecord(c)).catch(e=>alert(e.message));});
};
async function commitCandidateChat(c,change,text){
 chatRecordKind(c);
 const before=c.desktopChats;change();save();
 if(!await window.nativeFlush()){c.desktopChats=before;save();throw Error('Связь не сохранена. Проверьте доступность хранилища.');}
 eventFor(c,'chat',text);save();
}
window.workSpaceChatColumn=(id,kind)=>{
 const list=kind==='staff'?S.staff:S.cands,c=list.find(x=>x.id===id);if(!c||typeof OpsModel==='undefined')return null;
 return {services:Object.entries(ChatLinks.services).map(([key,service])=>{
  const link=ChatLinks.get(c,key),state=OpsModel.linkState(key,link?.url,ChatLinks.normalize);
  return {key,title:service.title,linked:!!link&&state!=='stale',stale:state==='stale'};
 })};
};
window.workSpaceChatCommand=(id,kind,key,command)=>{
 const list=kind==='staff'?S.staff:S.cands,c=list.find(x=>x.id===id);if(!c)return;
 if(command==='open')openCandidateChat(c,key).catch(e=>alert(e.message));
 else if(command==='edit')editCandidateChat(c,key);
 else if(command==='remove'){if(!confirm('Убрать связь с '+ChatLinks.services[key].title+'? Сам диалог и переписка останутся в мессенджере.'))return;commitCandidateChat(c,()=>ChatLinks.remove(c,key),'Связь с '+ChatLinks.services[key].title+' удалена').then(()=>reopenChatRecord(c)).catch(e=>alert(e.message));}
};
async function openCandidateChat(c,key){
 chatRecordKind(c);
 const link=ChatLinks.get(c,key);if(!link){editCandidateChat(c,key);return false;}
 const url=ChatLinks.normalize(key,link.url);
 if(!await window.nativeFlush())throw Error('Сначала устраните ошибку сохранения');
 await nativeBridge('openMessenger',{index:ChatLinks.services[key].index,url});return true;
}
function editCandidateChat(c,key){
 const kind=chatRecordKind(c),service=ChatLinks.services[key],existing=ChatLinks.get(c,key);if(!service)return;
 const dialog=nativeDialog('Привязать чат · '+service.title,`<p class="mu">${kind==='staff'?'Сотрудник':'Кандидат'}: <b>${esc(c.name)}</b>. Откройте нужный диалог, проверьте имя и контакт, затем сохраните связь. Для разных аккаунтов ссылки могут отличаться.</p><label>Адрес диалога${key==='whatsapp'?' или международный номер':''}<input name="chatURL" maxlength="2048" required value="${esc(existing?.url||'')}" placeholder="${key==='whatsapp'?'+7…':'https://'+service.host+'/…'}"></label><div class="row"><button class="g s" type="button" data-chat-capture>Взять адрес из открытой вкладки</button><button class="g s" type="button" data-chat-test>Открыть для проверки</button></div><p class="mu" data-chat-help>${key==='whatsapp'?'WhatsApp не всегда меняет адрес при выборе чата. В этом случае укажите номер получателя с кодом страны.':key==='max'?'Для MAX нужен адрес конкретного диалога из веб-версии. Если адрес остаётся web.max.ru без идентификатора, такую вкладку привязать нельзя.':'Для Telegram используйте полный адрес Telegram Web с идентификатором диалога после #.'}</p><label>Название для себя<input name="chatLabel" maxlength="200" value="${esc(existing?.label||c.name)}"></label><label class="ck"><input name="chatConfirmed" type="checkbox" required>Я проверил(а), что этот диалог принадлежит ${kind==='staff'?'сотруднику':'кандидату'}</label><p class="mu" data-chat-error role="status"></p><button class="b" type="submit">Сохранить связь</button>`);
 const form=dialog.querySelector('form'),input=form.elements.chatURL,status=dialog.querySelector('[data-chat-error]');
 let busy=false;const run=async job=>{if(busy)return;busy=true;form.querySelectorAll('button').forEach(b=>b.disabled=true);try{status.textContent='';await job();}catch(e){status.textContent=e.message;}finally{busy=false;if(dialog.isConnected)form.querySelectorAll('button').forEach(b=>b.disabled=false);}};
 input.oninput=()=>form.elements.chatConfirmed.checked=false;
 dialog.querySelector('[data-chat-capture]').onclick=()=>run(async()=>{const result=await nativeBridge('messengerLocation',{index:service.index});input.value=ChatLinks.normalize(key,result.url);form.elements.chatConfirmed.checked=false;status.textContent='Адрес получен. Проверьте получателя перед сохранением.';});
 dialog.querySelector('[data-chat-test]').onclick=()=>run(async()=>{const url=ChatLinks.normalize(key,input.value);if(!await window.nativeFlush())throw Error('Сначала сохраните изменения');await nativeBridge('openMessenger',{index:service.index,url});status.textContent='Вернитесь в Work Space и подтвердите получателя после проверки.';});
 form.onsubmit=e=>{e.preventDefault();run(async()=>{
  const url=ChatLinks.normalize(key,input.value);if(!form.elements.chatConfirmed.checked)throw Error('Подтвердите получателя');
  const other=[...S.cands,...S.staff].filter(x=>x!==c&&ChatLinks.get(x,key)?.url===url);
  if(other.length&&!confirm('Этот диалог уже связан с '+other.length+' карточкой(ами). Сохранить связь также с этой карточкой?'))return;
  await commitCandidateChat(c,()=>ChatLinks.put(c,key,url,form.elements.chatLabel.value,true),'Привязан диалог '+service.title+'; получатель проверен вручную');
  dialog.close();reopenChatRecord(c);toast('Связь с диалогом сохранена');
 });};
}

const CandidateContact=(()=>{
 function numbers(raw){return [...new Set(String(raw||'').split(/[;,\n\/]+/).map(value=>{const text=value.trim();if(!text)return null;let digits=text.replace(/\D/g,'');if(!digits)return null;if(digits.length===11&&digits.startsWith('8'))digits='7'+digits.slice(1);if(digits.length===11&&digits.startsWith('7'))return '+'+digits;if(text.startsWith('+')&&/^\+[1-9][0-9]{6,14}$/.test('+'+digits))return '+'+digits;return null}).filter(Boolean))]}
 return {numbers};
})();
async function writeCandidate(c){
 const keys=Object.keys(ChatLinks.services).filter(key=>ChatLinks.get(c,key));
 if(keys.length===1)return openCandidateChat(c,keys[0]);
 const d=nativeDialog(keys.length?'Выберите чат':'Привязать чат','<p class="mu">'+esc(c.name)+'</p><div data-contact-options></div>');
 for(const key of keys.length?keys:Object.keys(ChatLinks.services)){const b=document.createElement('button');b.type='button';b.className='b';b.textContent=ChatLinks.services[key].title;b.onclick=()=>{d.close();if(keys.length)openCandidateChat(c,key).catch(e=>alert(e.message));else editCandidateChat(c,key)};d.querySelector('[data-contact-options]').append(b)}
}
function phoneForCall(record, openId, fieldValue){
 if(openId && record && openId===record.id) return String(fieldValue??'');
 return String(record && record.phone || '');
}
function phoneOnCard(c){
 const dialog=chatRecordKind(c)==='staff'?$('#sdlg'):$('#cdlg');
 const field=dialog?.querySelector('input[data-k="phone"]');
 return phoneForCall(c, dialog&&dialog.dataset.id, field?field.value:'');
}
async function callCandidate(c){
 chatRecordKind(c);const numbers=CandidateContact.numbers(phoneOnCard(c));
 if(!numbers.length){alert('Укажите телефон с кодом страны, например +7… Несколько номеров разделяйте точкой с запятой.');return}
 const dial=async number=>{if(!await window.nativeFlush())throw Error('Не удалось сохранить карточку');const result=await nativeBridge('candidateCall',{number});toast(result.message)};
 if(numbers.length===1)return dial(numbers[0]);
 const d=nativeDialog('Выберите номер','<p>'+esc(c.name)+'</p><div data-numbers></div>');
 for(const number of numbers){const b=document.createElement('button');b.type='button';b.className='b';b.textContent=number;b.onclick=()=>{d.close();dial(number).catch(e=>alert(e.message))};d.querySelector('[data-numbers]').append(b)}
}
function addCallButton(record, selector){
 const host=$(selector+' .cdb');if(!host||host.querySelector('[data-candidate-contact]'))return;
 const row=document.createElement('div');row.className='row';row.dataset.candidateContact='';
 for(const [label,action] of [['Позвонить',callCandidate],['Написать',writeCandidate]]){const b=document.createElement('button');b.type='button';b.className='b s';b.textContent=label;b.onclick=async()=>{b.disabled=true;try{const dialog=$(selector);const id=dialog?.dataset.id;const list=selector==='#sdlg'?S.staff:S.cands;await action((id&&list.find(x=>x.id===id))||record)}catch(e){alert(e.message)}finally{b.disabled=false}};row.append(b)}
 host.prepend(row);
}
const contactOpenCard=openCard;openCard=id=>{contactOpenCard(id);const c=S.cands.find(x=>x.id===id);if(c)addCallButton(c,'#cdlg');};
const contactOpenStaff=openStaff;openStaff=id=>{contactOpenStaff(id);const s=S.staff.find(x=>x.id===id);if(s)addCallButton(s,'#sdlg');};
const contactCandidatesView=VIEWS.cands;
VIEWS.cands=()=>{contactCandidatesView();for(const opener of document.querySelectorAll('#app [data-open],#app [data-kid] > .nm')){const id=opener.dataset.open||opener.closest('[data-kid]')?.dataset.kid,c=S.cands.find(c=>c.id===id);if(!c)continue;const host=opener.closest('td')||opener.parentElement;if(host.querySelector('[data-quick-contact]'))continue;const row=document.createElement('span');row.dataset.quickContact='';row.className='row';for(const [title,action] of [['Позвонить',callCandidate],['Написать',writeCandidate]]){const b=document.createElement('button');b.type='button';b.className='g s';b.textContent=title;b.onclick=async e=>{e.stopPropagation();b.disabled=true;try{await action(c)}catch(error){alert(error.message)}finally{b.disabled=false}};row.append(b)}host.append(row)}};
