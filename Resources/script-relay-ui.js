window.forceScriptRelayPoll=()=>{relayNextPoll=0};
/* Activation is explicit: schema 3 prevents an older client from republishing full bodies. */
let relayValues=Object.create(null),relayAvailable=[],relayMissing=0,relayOutstanding=0,relayDeferred=0,relayCleanupPending=false,relayNextPoll=0,relaySignature='',relayStatus=null,relayFingerprint='',relayProbeAt=0,relayIdentity='',relayNeedsAck=false,relayNote='Режим ещё не включён';
window.prepareScriptRelay=async(local,remote,base)=>{
 const projected={local:ScriptRelayModel.project(local,true),remote:ScriptRelayModel.project(remote,true),base:ScriptRelayModel.project(base,true)};
 const all=[...ScriptRelayModel.descriptors(projected.local),...ScriptRelayModel.descriptors(projected.remote),...ScriptRelayModel.descriptors(projected.base)];
 const needs=[...new Map(all.map(x=>[x.hash,x])).values()],signature=JSON.stringify(needs.map(x=>x.hash).sort());
 relayNeedsAck=false;
 if(signature===relaySignature&&Date.now()<relayNextPoll&&needs.filter(x=>x.kind!=='file').every(x=>typeof relayValues[x.hash]==='string')){
  if(Date.now()<relayProbeAt)return projected;const probe=await nativeBridge('relayProbe');relayProbeAt=Date.now()+60000;if(probe.fingerprint===relayFingerprint)return projected;relayFingerprint=probe.fingerprint;
 }
 relayNote='Сравниваем скрипты и файлы…';paintRelay();
 const payloads=[...new Map([...ScriptRelayModel.payloads(S),...ScriptRelayModel.payloads(base)].map(x=>[x.hash,x])).values()];
 const result=await nativeBridge('relayExchange',{needs,payloads});relayValues=Object.assign(Object.create(null),relayValues,result.values||{});
 const missing=new Set(result.missing||[]),required=needs.filter(x=>x.kind!=='file'&&missing.has(x.hash));
 window.refreshFileAvailability?.();relayNeedsAck=true;relayAvailable=result.ackHashes||needs.filter(x=>!missing.has(x.hash)).map(x=>x.hash);relayMissing=missing.size;relayOutstanding=result.outstanding||0;relayDeferred=result.deferred||0;
 if(required.length){relayNote='Ожидаем скрипты со второго Mac: '+required.length;paintRelay();throw Error(relayNote+'. Оставьте приложение открытым на обоих устройствах.');}
 relaySignature=signature;relayNextPoll=0;return projected;
};
window.hydrateScriptRelay=data=>ScriptRelayModel.hydrate(data,relayValues);
window.finishScriptRelay=async()=>{
 if(!ScriptRelayModel.enabled(S))return;
 if(!relayNeedsAck){if(relayCleanupPending){const cleanup=await nativeBridge('relayCleanup');relayCleanupPending=(cleanup.removedSnapshotParts||0)>=50;paintRelay();}return;}
 if(!await window.nativeFlush())throw Error('Не удалось подтвердить локальное сохранение скриптов.');
 const result=await nativeBridge('relayAcknowledge',{hashes:relayAvailable});
 relayCleanupPending=(result.removedSnapshotParts||0)>=50;relayFingerprint=result.fingerprint||'';const pending=Math.max(result.pending||0,relayDeferred);
 relayNote=relayMissing?'Сохранено на Mac · ожидают оригиналы: '+relayMissing:pending?'Сохранено на Mac · ожидают получения вторым Mac: '+pending:'Получено обоими Mac · временные пакеты удалены';
 const keep=new Set(ScriptRelayModel.descriptors(cloudJSON()).map(item=>item.hash));relayValues=Object.assign(Object.create(null),Object.fromEntries(Object.entries(relayValues).filter(([hash])=>keep.has(hash))));
 relayNeedsAck=false;relayNextPoll=Date.now()+3600000;paintRelay();
};
function paintRelay(){const host=$('#script-relay-note');if(host)host.textContent=relayNote+(relayCleanupPending?' · очищаем прежние облачные копии':'');const button=$('[data-relay-enable]');if(button){button.hidden=ScriptRelayModel.enabled(S);button.disabled=cloudBusy||!cloudStatus.signedIn;}window.dispatchEvent(new CustomEvent('work-space-screen'));}
window.workSpaceRelaySnapshot=()=>({note:relayNote+(relayCleanupPending?' · очищаем прежние облачные копии':''),enabled:!!ScriptRelayModel.enabled(S)});
window.workSpaceRelayEnable=async()=>{
 try{
  if(cloudBusy||!cloudStatus.signedIn)throw Error('Войдите в общую базу и дождитесь завершения синхронизации.');
  const status=await nativeBridge('relayRegister');if(!status.compatible)throw Error('Обновите оба Mac до 1.3.5, откройте приложение под отдельными аккаунтами и повторите.');
  await cloudSync(true);if(cloudConflict||cloudPending())throw Error('Сначала завершите синхронизацию и разрешите конфликты.');
  if(!cloudBase)throw Error('Сначала подключите общую базу.');
  if(!confirm('Включить обмен скриптами? Оба Mac должны использовать 1.3.5 или новее. Старые версии больше не смогут записывать эту общую базу. На каждом Mac будет создана защищённая локальная копия; облачное содержимое удалится только после подтверждения получения.'))return;
  await nativeBridge('snapshot');S.cfg.desktopScriptRelay=1;S.desktopSchemaVersion=3;save();if(!await window.nativeFlush())throw Error('Не удалось сохранить переход на новый режим.');relayNextPoll=0;await cloudSync(true);paintRelay();
 }catch(error){alert(error.message);}
};
const relayReadSettings=cloudReadSettings;
cloudReadSettings=async()=>{await relayReadSettings();const identity=[cloudStatus.projectId,cloudStatus.workspace,cloudStatus.email].join(':');if(identity!==relayIdentity){relayIdentity=identity;relaySignature='';relayNextPoll=0;relayValues=Object.create(null);relayAvailable=[];relayNeedsAck=false;}if(cloudStatus.signedIn){try{relayStatus=await nativeBridge('relayRegister');relayNote=ScriptRelayModel.enabled(S)?'Обмен скриптами включён · проверяем при синхронизации':relayStatus.compatible?'Оба клиента готовы к включению обмена':'Откройте 1.3.5 на обоих Mac под отдельными аккаунтами';}catch(error){relayNote=error.message;}}paintRelay();};
const relaySettingsView=VIEWS.settings;
VIEWS.settings=()=>{relaySettingsView();const cloud=$('#cloud-status')?.closest('.settings-card');if(!cloud)return;if(typeof reactScreen==='function'&&reactScreen()){const host=document.createElement('div');host.dataset.reactIsland='scripts';cloud.append(host);window.workSpacePaint?.();return;}const section=document.createElement('section');section.className='script-relay-settings';section.innerHTML='<h3>Скрипты и файлы на Mac</h3><p class="mu">Текст и фото хранятся локально. Firebase сравнивает версии и временно передаёт недостающее. Пакет удаляется после подтверждённого сохранения обоими клиентами.</p><p id="script-relay-note" role="status"></p><button type="button" class="g" data-relay-enable>Включить локальное хранение и обмен</button>';cloud.append(section);paintRelay();section.querySelector('button').onclick=()=>window.workSpaceRelayEnable();};
