/* Network and credentials stay native; only shared business data crosses this trusted local bridge. */
const WorkSpaceFirebaseDefaults=Object.freeze({projectId:'work-space-c0455',apiKey:'AIzaSyCq6lHu9YKRF9AvUStsnrZkoN301ezVo8U'});
let cloudStatus={configured:false,signedIn:false},cloudBase=null,cloudBusy=false,cloudNote='Облако не подключено',cloudConflict=null;
let cloudJournal=[];
const cloudPending=()=>cloudBase?CloudModel.diffCount(cloudBase.data,cloudJSON()):0;
const cloudLog=kind=>{nativeBridge('syncJournalAdd',{kind,count:cloudPending()}).then(x=>{if(Array.isArray(x))cloudJournal=x;}).catch(()=>{});};
let cloudErrors=0,cloudNext=0,cloudTimer=null;
const cloudJSON=()=>CloudModel.shared(S);
const cloudClean=()=>nativeReady&&!(typeof updateInstalling!=='undefined'&&updateInstalling)&&!LOCK.locked&&!document.querySelector('dialog[open]');
const cloudTyping=()=>['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName)||document.activeElement?.isContentEditable;
function cloudPaint(){
  const status=document.querySelector('#cloud-status');if(status)status.textContent=!nativeSaveOK?'Изменения ещё не сохранены на Mac':!cloudBusy&&!cloudConflict&&cloudBase&&cloudPending()?'Сохранено на Mac · ожидают синхронизации: '+cloudPending()+' записей':cloudNote;
  const journal=document.querySelector('#sync-journal');if(journal)journal.textContent=cloudJournal.slice().reverse().map(x=>new Date(x.at).toLocaleString('ru-RU')+' · '+({success:'Синхронизация завершена',error:'Сбой синхронизации',conflict:'Обнаружены спорные изменения'}[x.kind]||'Проверка')+' · ожидают: '+x.count).join('\n')||'Событий пока нет';
  const who=document.querySelector('#cloud-account');if(who)who.textContent=cloudStatus.signedIn?cloudStatus.email+' · '+cloudStatus.projectId+' / '+cloudStatus.workspace:cloudStatus.configured?'Firebase настроен · требуется вход':'Firebase пока не настроен';
  document.querySelectorAll('[data-cloud-action]').forEach(b=>{b.disabled=cloudBusy;});
  const conflict=document.querySelector('[data-cloud-action="conflicts"]');if(conflict)conflict.hidden=!cloudConflict;
  const fs=document.querySelector('#fsbar');if(fs&&!LOCK.locked){fs.textContent=cloudBusy?'Синхронизация…':status?.textContent||(!nativeSaveOK?'Изменения ещё не сохранены на Mac':cloudBase&&cloudPending()?'Сохранено на Mac · ожидают синхронизации: '+cloudPending()+' записей':cloudNote);fs.classList.add('mu');}
}
async function cloudReadSettings(){
  cloudStatus=await nativeBridge('cloudStatus');
  try{const journal=await nativeBridge('syncJournal');if(Array.isArray(journal))cloudJournal=journal;}catch{}
  const state=await nativeBridge('cloudState');
  cloudBase=state.version&&state.text?{version:state.version,data:CloudModel.shared(JSON.parse(state.text))}:null;
  cloudNote=cloudStatus.signedIn?(cloudBase?'Общая база · ожидает синхронизации':'Выберите синхронизацию для первого подключения'):cloudStatus.configured?'Войдите в общую базу':'Облако не подключено · данные на Mac';cloudPaint();
}
async function cloudRemember(version,data){await nativeBridge('cloudStateSave',{version,text:JSON.stringify(data)});cloudBase={version,data};}
async function cloudInstall(data,expectedRevision){
  if(rev!==expectedRevision||!cloudClean()||cloudTyping())throw Error('Данные изменились во время синхронизации. Повторим с учётом новых правок.');
  if(CloudModel.same(cloudJSON(),data))return;
  if(typeof ScriptRelayModel!=='undefined'&&ScriptRelayModel.enabled(data)&&window.hydrateScriptRelay)data=window.hydrateScriptRelay(data);
  if(!validData(data))throw Error('Облачная база не прошла проверку. Локальная база сохранена.');
  await nativeBridge('cloudValidate',{text:JSON.stringify(data)});
  const previous=S;
  await nativeBridge('snapshot');
  if(rev!==expectedRevision||!cloudClean()||cloudTyping())throw Error('Появились новые правки. Повторите синхронизацию.');
  try {
    setData(CloudModel.withLocal(data,S));save();
    if(!await window.nativeFlush())throw Error('Не удалось сохранить изменения из облака.');
    refresh();
  }catch(error){S=previous;rev++;dirty=true;refresh();throw error;}
}
async function cloudSync(manual=false,choices=null){
  if(cloudBusy)return;
  if(manual)window.forceScriptRelayPoll?.();
  if(!cloudClean()){if(manual)alert('Сначала закройте карточки и разблокируйте пространство.');return;}
  if(!cloudStatus.signedIn){if(manual)alert('Настройте Firebase и войдите в разделе «Настройки».');return;}
  cloudBusy=true;cloudNote='Проверяем общую базу…';cloudPaint();
  try {
    if(!await window.nativeFlush())throw Error('Сначала устраните ошибку локального сохранения.');
    const revision=rev;let local=cloudJSON();const remote=await nativeBridge('cloudPull',cloudBase?{version:cloudBase.version}:{});
    if(revision!==rev||!cloudClean())throw Error('Есть новые правки. Синхронизация повторится.');
    if(!remote.exists){
      if(cloudBase)throw Error('Общая база недоступна или удалена. Повторная публикация заблокирована; обратитесь к владельцу.');
      if(!manual){cloudNote='Нажмите «Синхронизировать» для создания общей базы';return;}
      if(!confirm('Общая база пока пуста. Опубликовать в ней все текущие данные этого Mac? Доступ получат участники, добавленные владельцем Firebase.')){cloudNote='Публикация отменена · данные на Mac';return;}
      if(typeof ScriptRelayModel!=='undefined'&&ScriptRelayModel.enabled(local)&&window.prepareScriptRelay)await window.prepareScriptRelay(local,local,local);
      const pushed=await nativeBridge('cloudPush',{text:JSON.stringify(local)});await cloudRemember(pushed.version,local);
    }else if(!cloudBase){
      if(!manual){cloudNote='Нажмите «Синхронизировать» для подключения общей базы';return;}
      let data=CloudModel.shared(JSON.parse(remote.text));
      const count=['cands','staff','fot'].map(k=>(data[k]||[]).length).join(' / ');
      if(!confirm('Подключить существующую общую базу? Кандидаты / штат / ФОТ: '+count+'. Текущие данные версии 1.0 будут заменены после создания локальной копии. Для объединения разных баз сначала отмените подключение.')){cloudNote='Подключение отменено · данные на Mac';return;}
      if(typeof ScriptRelayModel!=='undefined'&&ScriptRelayModel.enabled(data)&&window.prepareScriptRelay){const prepared=await window.prepareScriptRelay(local,data,local);data=prepared.remote;}
      await cloudInstall(data,revision);await cloudRemember(remote.version,data);
    }else {
      let remoteData=remote.unchanged?cloudBase.data:CloudModel.shared(JSON.parse(remote.text)),mergeBase=cloudBase.data;const publishedRemote=remoteData;
      if(typeof ScriptRelayModel!=='undefined'&&(ScriptRelayModel.enabled(local)||ScriptRelayModel.enabled(remoteData))&&window.prepareScriptRelay){const prepared=await window.prepareScriptRelay(local,remoteData,mergeBase);local=prepared.local;remoteData=prepared.remote;mergeBase=prepared.base;}
      // Resolutions are valid only for the exact three versions shown in the conflict dialog.
      if(choices&&(!cloudConflict||!CloudModel.same(local,cloudConflict.local)||!CloudModel.same(remoteData,cloudConflict.remote)||!CloudModel.same(mergeBase,cloudConflict.base)))choices=null;
      const result=CloudModel.merge(mergeBase,local,remoteData,choices||{});
      if(result.conflicts.length){cloudLog('conflict');cloudConflict={...result,base:mergeBase,local,remote:remoteData};cloudNote='Нужно выбрать версии спорных изменений: '+result.conflicts.length;cloudPaint();return;}
      cloudConflict=null;
      await cloudInstall(result.data,revision);
      if(!CloudModel.same(result.data,publishedRemote)){
        const pushed=await nativeBridge('cloudPush',{text:JSON.stringify(result.data),version:remote.version});await cloudRemember(pushed.version,result.data);
      }else if(remote.version!==cloudBase.version||!CloudModel.same(result.data,cloudBase.data))await cloudRemember(remote.version,result.data);
    }
    if(LOCK.locked){cloudBase=null;cloudConflict=null;}
    if(window.finishScriptRelay)await window.finishScriptRelay();
    cloudLog('success');cloudErrors=0;cloudNext=0;cloudNote=cloudPending()?'Сохранено на Mac · ожидают синхронизации: '+cloudPending()+' записей':'Синхронизировано · '+new Date().toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
  }catch(error){cloudLog('error');cloudErrors++;cloudNext=Date.now()+Math.min(300000,30000*2**Math.min(cloudErrors-1,4));cloudNote='Изменения на Mac · '+(error.message||String(error));}
  finally{cloudBusy=false;cloudPaint();}
}
function cloudResolve(){
  if(!cloudConflict)return;
  const shown=cloudConflict,dialog=document.createElement('dialog');dialog.className='cloud-conflicts';
  const preview=value=>value.deleted?'Запись удалена':typeof value.value==='string'?(typeof relayValues!=='undefined'&&relayValues[value.value]!==undefined?relayValues[value.value]:value.value):JSON.stringify(value.value);
  dialog.innerHTML='<form method="dialog"><h2>Одновременные изменения</h2><p class="mu">Независимые изменения объединяются автоматически. Выберите вариант для каждого спорного поля. Обновление на другом Mac потребует повторной проверки.</p><div class="cloud-conflict-list">'+shown.conflicts.map((c,i)=>'<section class="card"><b>'+esc(c.path.join(' → '))+'</b><label><input required type="radio" name="choice-'+i+'" value="local"> Этот Mac<pre>'+esc(preview(c.local))+'</pre></label><label><input required type="radio" name="choice-'+i+'" value="remote"> Общая база<pre>'+esc(preview(c.remote))+'</pre></label></section>').join('')+'</div><div class="row"><button type="button" class="g" data-cancel>Позже</button><button class="b" type="submit">Применить выбранное</button></div></form>';
  document.body.append(dialog);dialog.querySelector('[data-cancel]').onclick=()=>dialog.close();
  dialog.querySelector('form').onsubmit=e=>{e.preventDefault();const choices=Object.create(null);shown.conflicts.forEach((c,i)=>choices[c.key]=dialog.querySelector('input[name="choice-'+i+'"]:checked').value);dialog.close();cloudSync(true,choices);};
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();
}
async function cloudAction(action){
  if(cloudBusy)return;
  if(action==='sync')return cloudSync(true);
  if(action==='conflicts')return cloudResolve();
  if(!cloudClean())throw Error('Сначала закройте открытые карточки.');
  if(!await window.nativeFlush())throw Error('Сначала сохраните локальные изменения.');
  cloudBusy=true;cloudPaint();
  try {
    if(action==='diagnose'){
      const result=await nativeBridge('cloudDiagnose');
      const dialog=document.createElement('dialog');dialog.className='cloud-conflicts';
      dialog.innerHTML='<h2>Проверка доступа к базе</h2><pre class="cloud-diagnostic"></pre><div class="row"><button class="g" data-copy>Скопировать результат</button><button class="b" data-close>Закрыть</button></div>';
      dialog.querySelector('pre').textContent=result.report;
      dialog.querySelector('[data-copy]').onclick=async()=>{if(await copyText(result.report))toast('Диагностика скопирована');};
      dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
    }else if(action==='configure'){
      const raw=document.querySelector('#cloud-config').value;let config;try{config=JSON.parse(raw)}catch{throw Error('Вставьте firebaseConfig как JSON: {"projectId":"…","apiKey":"…"}.')}
      const workspace=document.querySelector('#cloud-workspace').value.trim();
      if(!confirm('Применить настройки пространства? Локальные данные сохранятся. Для нового пространства потребуется отдельное подтверждение первого подключения.'))return;
      await nativeBridge('cloudConfigure',{projectId:config.projectId,apiKey:config.apiKey,workspace});cloudConflict=null;cloudBase=null;await cloudReadSettings();
    }else if(action==='login'){await nativeBridge('cloudLogin');await cloudReadSettings();}
    else if(action==='logout'){
      if(!confirm('Выйти из облака на этом Mac? Локальная база останется доступна. Несинхронизированные правки останутся только здесь.'))return;
      await nativeBridge('cloudLogout');cloudConflict=null;await cloudReadSettings();
    }else if(action==='legacy'){
      if(cloudStatus.configured)throw Error('Перенесите локальные данные до настройки облака. Для последующего переноса используйте импорт с проверкой.');
      if(!confirm('Скопировать актуальную базу из локальной версии 0.5.13 в Work Space 1.0? Текущая база 1.0 будет сохранена в автокопии и заменена. Исходная версия останется без изменений. Перед переносом сохраните правки в старой версии.'))return;
      const data=await nativeBridge('legacyRead');await nativeBridge('snapshot');await window.nativeImport(data.base64);
      try{await nativeBridge('legacyDocuments');}catch(error){alert('База перенесена. Настройки папок: '+error.message);}
      cloudNote='Локальные данные скопированы в версию 1.0';
    }
  }finally{cloudBusy=false;cloudPaint();}
}
const cloudSettings=VIEWS.settings;
VIEWS.settings=()=>{
  cloudSettings();
  const section=document.createElement('section');section.className='card settings-card settings-wide';
  section.innerHTML='<div class="settings-section-head"><span class="settings-symbol">☁</span><div><h2>Общая база · Work Space 1.0</h2><p class="mu" id="cloud-account"></p></div></div><p id="cloud-status" role="status"></p><p class="mu">Изменения проверяются раз в 30 секунд, пока пространство открыто. Без интернета правки сохраняются на Mac; после подключения независимые изменения объединяются. Спорные поля требуют выбора.</p><div class="row"><button class="b" data-cloud-action="sync">Синхронизировать</button><button class="g" data-cloud-action="conflicts" hidden>Разобрать изменения</button><button class="g" data-cloud-action="diagnose">Проверить доступ</button><button class="g" data-cloud-action="login">Войти</button><button class="g" data-cloud-action="logout">Выйти</button></div><details class="cloud-setup"><summary>Подключение Firebase</summary><p class="mu">Создайте Firebase Authentication (Email/Password), базу Firestore Standard и опубликуйте правила доступа из комплекта релиза. Добавьте участников по UID в консоли. Пароль вводится отдельно в защищённом поле.</p><label>firebaseConfig в JSON<textarea id="cloud-config" rows="3" spellcheck="false" placeholder=\'{"projectId":"your-project","apiKey":"your-web-api-key"}\'></textarea></label><label>Код общего пространства<input id="cloud-workspace" value="team" pattern="[A-Za-z0-9_-]{1,64}" maxlength="64"></label><button class="g" data-cloud-action="configure">Сохранить настройки</button></details><p class="mu">В облако передаются рабочие записи, ФОТ, задачи, скрипты и изображения библиотеки. Файлы документов остаются на Mac: на другом компьютере ссылки на них могут быть недоступны. Аккаунты и переписка мессенджеров не переносятся. Облако защищено входом и правилами доступа; локальный дополнительный пароль не шифрует облачную базу.</p><details class="cloud-setup"><summary>Журнал синхронизации</summary><p class="mu">Только события и количество записей; содержимое базы в журнал не попадает.</p><pre id="sync-journal"></pre></details><details class="cloud-setup"><summary>Перенос из локальной версии</summary><p class="mu">Версия 1.0 использует отдельную базу. Переносите актуальные данные владельца до первой публикации; помощница подключается к уже заполненному пространству. Данные не включены в установочный архив.</p><button class="g" data-cloud-action="legacy">Скопировать базу из локальной версии</button></details>';
  document.querySelector('.settings-grid').prepend(section);
  if(typeof reactScreen==='function'&&reactScreen()){const row=section.querySelector(':scope > .row');if(row){const host=document.createElement('div');host.dataset.reactIsland='cloud';row.replaceWith(host);}}
  section.querySelector('#cloud-config').value=JSON.stringify(cloudStatus.firebaseConfig||WorkSpaceFirebaseDefaults,null,2);
  if(cloudStatus.workspace)section.querySelector('#cloud-workspace').value=cloudStatus.workspace;
  section.querySelectorAll('[data-cloud-action]').forEach(b=>b.onclick=()=>cloudAction(b.dataset.cloudAction).catch(e=>alert(e.message)));
  window.workSpaceCloudAction=action=>cloudAction(action).catch(e=>alert(e.message));
  window.workSpaceCloudSnapshot=()=>({conflict:!!cloudConflict});
  cloudPaint();
};
const cloudInit=init;
init=async()=>{
  await cloudInit();if(!nativeReady)return;
  try{await cloudReadSettings()}catch(error){cloudNote='Облако не подключено: '+error.message;cloudPaint();}
  cloudTimer=setInterval(()=>{if(Date.now()>=cloudNext&&cloudStatus.signedIn&&cloudBase&&cloudClean()&&!cloudTyping()&&!cloudConflict)cloudSync(false);},30000);
};

window.nativeSaved=()=>{if(!LOCK.locked)cloudPaint();};
