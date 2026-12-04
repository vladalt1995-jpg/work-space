/* One bounded import path for FileList, clipboard, AppKit file promises and the picker. */
let fileImportBusy=false,fileImportCancelled=false,fileImportPending=null;
const fileFlushBefore=window.nativeFlush;
window.nativeFlush=async()=>{if(fileImportPending)await fileImportPending;return fileFlushBefore();};
window.nativeCanReceiveFiles=()=>nativeReady&&!LOCK.locked&&!fileImportBusy&&!(typeof updateInstalling!=='undefined'&&updateInstalling);
window.nativeFileProgress=text=>{let host=$('#file-progress');if(!host&&text){host=document.createElement('aside');host.id='file-progress';host.setAttribute('role','status');document.body.append(host);}if(host)host.textContent=text||'';};
function fileTarget(node){
 const zone=node?.closest?.('[data-file-doc-kind]');if(zone)return {kind:'document',id:zone.dataset.fileCandidate,docKind:zone.dataset.fileDocKind};
 const dialog=node?.closest?.('dialog')||document.activeElement?.closest?.('dialog');
 if(dialog?.classList.contains('contract-doc-dialog'))return {kind:'documentChoice',id:dialog.dataset.fileCandidate};
 if(dialog?.id==='scdlg')return {kind:'script',id:dialog.dataset.id};
 if(dialog?.id==='sdlg')return {kind:'staff',id:dialog.dataset.id};
 if(dialog?.id==='cdlg')return {kind:'candidate',id:dialog.dataset.id};
 return {kind:'library'};
}
function fileRef(record){return record.file||{sha256:record.sha256,name:record.name,bytes:record.originalBytes||record.bytes,mime:record.originalMime||record.mime};}
async function installFiles(records,target){
 if(!records.length)return;
 if(LOCK.locked)throw Error('Разблокируйте рабочее пространство.');
 if(target.kind==='documentChoice'){
  const candidate=S.cands.find(x=>x.id===target.id);if(!candidate)throw Error('Карточка недоступна.');
  const kind=await new Promise(resolve=>{const dialog=nativeDialog('Куда добавить документы?',`<label>Пункт комплекта<select name="kind">${ContractDocs.requirements(candidate).map(item=>`<option value="${esc(item.key)}">${esc(item.title)}</option>`).join('')}</select></label><button type="submit" class="b">Добавить</button>`);let value=null;dialog.querySelector('form').onsubmit=event=>{event.preventDefault();value=event.target.elements.kind.value;dialog.close();};dialog.addEventListener('close',()=>resolve(value),{once:true});});
  if(!kind)return;target={kind:'document',id:target.id,docKind:kind};
 }
 if(target.kind==='document'){
  const candidate=S.cands.find(x=>x.id===target.id);if(!candidate)throw Error('Карточка больше недоступна.');
  const imported=await nativeBridge('documentsFromFiles',{records:records.map(fileRef),candidate:candidate.id,name:candidate.name,kind:target.docKind});
  if(LOCK.locked)throw Error('Пространство заблокировано. Файлы скопированы, повторите добавление после разблокировки.');
  ContractDocs.add(candidate,target.docKind,imported.files);save();if(!await fileFlushBefore())throw Error('Запись отметок не подтверждена. Не закрывайте приложение.');
  document.querySelectorAll('.contract-doc-dialog').forEach(d=>d.close());await openContractDocuments(candidate.id);return;
 }
 const person=target.kind==='candidate'?S.cands.find(x=>x.id===target.id):target.kind==='staff'?S.staff.find(x=>x.id===target.id):null;
 const script=target.kind==='script'?S.scripts.find(x=>x.id===target.id):null;
 if(['candidate','staff'].includes(target.kind)&&!person||target.kind==='script'&&!script)throw Error('Карточка или скрипт уже недоступны.');
 const plannedMedia=[...S.media],plannedAttachments=[...(person?.desktopAttachments||[])],plannedPhotos=[...(script?.photos||[])];
 for(const record of records){const ref=fileRef(record);
  if(person){if(!plannedAttachments.some(x=>x.sha256===ref.sha256))plannedAttachments.push({...ref,id:uid(),addedAt:new Date().toISOString()});}
  else {let media=plannedMedia.find(x=>x.file?.sha256===ref.sha256);if(!media){media={id:uid(),name:record.name||ref.name,data:record.data,mime:record.mime,w:record.w||320,h:record.h||180,bytes:record.bytes,file:ref,kind:record.kind,added:Date.now()};plannedMedia.push(media);}if(script&&!plannedPhotos.includes(media.id))plannedPhotos.push(media.id);}
 }
 const proposed={...S,media:plannedMedia,scripts:script?S.scripts.map(row=>row.id===script.id?{...row,photos:plannedPhotos}:row):S.scripts};
 if(person){const field=target.kind==='candidate'?'cands':'staff';proposed[field]=S[field].map(row=>row.id===person.id?{...row,desktopAttachments:plannedAttachments}:row);}
 const limit=S.cfg?.desktopScriptRelay===1?80:30;if(new TextEncoder().encode(JSON.stringify(proposed)).length>limit*1024*1024)throw Error('Превышен размер базы с предпросмотрами. Включите локальный обмен скриптами на обоих Mac или добавьте меньше файлов. Оригиналы сохранены, прежние записи не изменены.');
 S.media=plannedMedia;if(person)person.desktopAttachments=plannedAttachments;if(script)script.photos=plannedPhotos;
 save();if(!await fileFlushBefore())throw Error('Файлы записаны, но сохранение связей не подтверждено. Оставьте приложение открытым.');
 if(script)openScript(script.id);else if(person){(target.kind==='candidate'?openCard:openStaff)(person.id);}else if(tab==='scripts')refresh();
}
async function importDroppedFiles(selection,target=fileTarget(null)){
 const files=Array.from(selection||[]);if(!files.length)throw Error('Источник не передал файл. Перетащите его в зону «Файлы ↓» сверху или сохраните в Finder.');
 if(!window.nativeCanReceiveFiles())throw Error('Дождитесь завершения операции и разблокируйте приложение.');
 if(files.length>20||files.reduce((n,f)=>n+f.size,0)>1024*1024*1024)throw Error('За один раз — до 20 файлов и до 1 ГБ.');
 fileImportBusy=true;fileImportCancelled=false;
 const operation=(async()=>{const records=[];let job=null;
  try{for(let i=0;i<files.length;i++){
   const file=files[i];job=(await nativeBridge('fileBegin',{name:file.name||'Изображение.png',bytes:file.size})).job;
   for(let offset=0;offset<file.size;offset+=262144){if(fileImportCancelled)throw Error('Добавление отменено.');const bytes=new Uint8Array(await file.slice(offset,offset+262144).arrayBuffer());await nativeBridge('fileAppend',{job,base64:b64(bytes)});window.nativeFileProgress(`Файл ${i+1} из ${files.length} · ${Math.round(Math.min(offset+bytes.length,file.size)/file.size*100)}% · Escape — отмена`);}
   records.push(await nativeBridge('fileFinish',{job}));job=null;
  }
  if(fileImportCancelled)throw Error('Добавление отменено.');await installFiles(records,target);toast('Файлы сохранены на Mac: '+records.length);return records;
  }catch(error){if(job)await nativeBridge('fileCancel',{job}).catch(()=>{});throw error;}finally{fileImportBusy=false;window.nativeFileProgress('');}
 })();fileImportPending=operation;
 try{return await operation;}finally{if(fileImportPending===operation)fileImportPending=null;}
}
let externalFileResolve=null,externalFileTarget=null;
window.nativeBeginExternalFiles=()=>{if(!window.nativeCanReceiveFiles())return false;fileImportBusy=true;fileImportCancelled=false;externalFileTarget=fileTarget(null);fileImportPending=new Promise(resolve=>{externalFileResolve=resolve;});window.nativeFileProgress('Источник подготавливает файлы…');return true;};
window.nativeExternalFilesFailed=()=>{externalFileResolve?.();externalFileResolve=null;externalFileTarget=null;fileImportBusy=false;fileImportPending=null;window.nativeFileProgress('');};
window.nativeFilesArrived=async records=>{
 const prepared=!!externalFileResolve;if(!prepared&&!window.nativeCanReceiveFiles())throw Error('Пространство заблокировано или занято.');
 const target=externalFileTarget||fileTarget(null),resolve=externalFileResolve;externalFileResolve=null;externalFileTarget=null;fileImportBusy=true;if(!prepared)fileImportCancelled=false;
 try{if(fileImportCancelled)throw Error('Добавление отменено.');const work=installFiles(records,target);if(!prepared)fileImportPending=work;await work;if(records.length)toast('Файлы сохранены: '+records.length);}
 finally{resolve?.();fileImportBusy=false;fileImportPending=null;window.nativeFileProgress('');}
};
const legacyExportCache=new WeakMap();
async function outgoingRef(media){if(media.file)return media.file;const prior=legacyExportCache.get(media);if(prior?.data===media.data)return prior.ref;const mime=/^data:image\/(png|jpeg|webp|gif);/.exec(media.data||'')?.[1];if(!mime)throw Error('Формат старого фото не поддерживается');const ref=await nativeBridge('fileLegacy',{data:media.data,name:(media.name||'Фото')+'.'+(mime==='jpeg'?'jpg':mime)});legacyExportCache.set(media,{data:media.data,ref});return ref;}
async function fileAction(action,records){try{if(LOCK.locked)throw Error('Разблокируйте приложение.');const result=await nativeBridge(action,{records});if(result.copied)toast('Файлы скопированы');return result;}catch(error){alert(error.message);return null;}}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&fileImportBusy){fileImportCancelled=true;e.preventDefault();e.stopImmediatePropagation();}},true);
// Only file drags are intercepted. Candidate kanban drags keep their own handlers.
for(const type of ['dragover','drop'])document.addEventListener(type,event=>{
 const transfer=event.dataTransfer;if(!transfer||!Array.from(transfer.types||[]).includes('Files'))return;
 event.preventDefault();event.stopImmediatePropagation();if(type==='dragover'){transfer.dropEffect=window.nativeCanReceiveFiles()?'copy':'none';return;}
 importDroppedFiles(transfer.files,fileTarget(event.target)).catch(error=>alert(error.message));
},true);
document.addEventListener('paste',event=>{const files=event.clipboardData?.files;if(!files?.length||!$('#scdlg')?.open&&tab!=='scripts')return;event.preventDefault();event.stopImmediatePropagation();importDroppedFiles(files,fileTarget(event.target)).catch(error=>alert(error.message));},true);
document.addEventListener('dragstart',event=>{
 const mediaID=event.target.closest?.('[data-file-media]')?.dataset.fileMedia;
 const node=event.target.closest?.('[data-file-person-sha]');
 const documentNode=event.target.closest?.('[data-file-document]');
 if(!mediaID&&!node&&!documentNode)return;
 event.preventDefault();event.stopImmediatePropagation();
 if(mediaID){const media=S.media.find(x=>x.id===mediaID);if(media)outgoingRef(media).then(ref=>fileAction('fileDrag',[ref])).catch(error=>alert(error.message));}
 else if(node){fileAction('fileDrag',[JSON.parse(node.dataset.filePersonRef)]);}
 else if(documentNode){nativeBridge('fileDocument',{record:JSON.parse(documentNode.dataset.fileDocument)}).then(ref=>fileAction('fileDrag',[ref])).catch(error=>alert(error.message));}
},true);
document.addEventListener('click',event=>{
 const add=event.target.closest?.('[data-file-add]');if(add){event.preventDefault();event.stopImmediatePropagation();if(!window.nativeCanReceiveFiles())return;const target=fileTarget(add);fileImportBusy=true;const pending=nativeBridge('filePick').then(result=>installFiles(result.records||[],target)).catch(error=>alert(error.message)).finally(()=>{fileImportBusy=false;fileImportPending=null;window.nativeFileProgress('');});fileImportPending=pending;return;}
 const button=event.target.closest?.('[data-file-action]');if(button){event.preventDefault();event.stopImmediatePropagation();fileAction(button.dataset.fileAction,[JSON.parse(button.dataset.fileRef)]);}
},true);
const originalShowPhoto=showPhoto;showPhoto=id=>{const media=S.media.find(x=>x.id===id);if(media?.file&&media.kind!=='image')return fileAction('fileOpen',[media.file]);originalShowPhoto(id);if(media?.file){const dialog=$('#phdlg'),button=document.createElement('button');button.type='button';button.className='g s';button.textContent='Открыть оригинал';button.dataset.fileAction='fileOpen';button.dataset.fileRef=JSON.stringify(media.file);dialog.querySelector('.row').append(button);const image=dialog.querySelector('img');image.draggable=true;image.dataset.fileMedia=id;dialog.querySelector('.mu').textContent=media.file.name+' · предпросмотр '+media.w+'×'+media.h+' · оригинал '+mbs(media.file.bytes);}};
const originalCopyPhotos=copyPhotos;copyPhotos=async script=>{const media=mediaOf(script);if(!media.length)return {copied:false};const records=await Promise.all(media.map(outgoingRef));return fileAction('fileClipboard',records);};
const originalSharePhotos=sharePhotos;sharePhotos=async script=>{const media=mediaOf(script);if(!media.length)return {copied:false};const result=await copyPhotos(script);if(result?.copied)toast('Файлы скопированы. Вставьте их в выбранный чат.');};
const originalDownloadPhoto=downloadPhoto;downloadPhoto=async id=>{const media=S.media.find(x=>x.id===id);if(!media?.file)return originalDownloadPhoto(id);return fileAction('fileDownload',[media.file]);};
const originalCopyPhoto=copyPhoto;copyPhoto=async id=>{const media=S.media.find(x=>x.id===id);if(!media?.file)return originalCopyPhoto(id);const result=await nativeBridge('fileClipboard',{records:[media.file]});return result.copied;};
function decorateFiles(){
 document.querySelectorAll('[data-addph],#scdlg [data-addph]').forEach(button=>{button.dataset.fileAdd='true';if(button.textContent!=='Добавить файлы')button.textContent='Добавить файлы';});
 document.querySelectorAll('[data-ph],[data-prm]').forEach(node=>{const id=node.dataset.ph||node.dataset.prm;if(S.media.some(x=>x.id===id)){const card=node.closest('.pth')||node;card.draggable=true;card.dataset.fileMedia=id;card.title='Перетащите файл в Finder или другое приложение';}});
 document.querySelectorAll('.contract-doc-item').forEach(item=>{const button=item.querySelector('[data-doc-add]');if(!button)return;item.dataset.fileDocKind=button.dataset.docAdd;item.dataset.fileCandidate=item.closest('.contract-doc-dialog')?.dataset.fileCandidate||'';});
 document.querySelectorAll('.doc-file').forEach(node=>{const reveal=node.querySelector('[data-doc-reveal]');if(!reveal||node.dataset.fileDocument)return;for(const candidate of S.cands){for(const item of Object.values(ContractDocs.state(candidate).items||{})){const record=(item.files||[]).find(f=>f.id===reveal.dataset.docReveal);if(record){node.draggable=true;node.dataset.fileDocument=JSON.stringify(record);}}}});
 checkFileAvailability();
}
let fileDecorateQueued=false,fileAvailabilitySignature='',fileAvailabilityAt=0,fileAvailabilityPending=false;
window.refreshFileAvailability=()=>{fileAvailabilityAt=0;checkFileAvailability();};
function checkFileAvailability(){
 const hashes=[...new Set([...S.media.filter(m=>m.file).map(m=>m.file.sha256),...S.cands.flatMap(x=>(x.desktopAttachments||[]).map(f=>f.sha256)),...S.staff.flatMap(x=>(x.desktopAttachments||[]).map(f=>f.sha256))])].sort();const signature=hashes.join(',');
 if(!nativeReady||LOCK.locked||fileAvailabilityPending||signature===fileAvailabilitySignature&&Date.now()-fileAvailabilityAt<30000)return;
 fileAvailabilityPending=true;nativeBridge('fileAvailability',{hashes}).then(result=>{const available=new Set(result.available||[]);for(const node of document.querySelectorAll('[data-file-media],[data-file-person-sha]')){const hash=node.dataset.filePersonSha||S.media.find(x=>x.id===node.dataset.fileMedia)?.file?.sha256;if(!hash)continue;const container=node.tagName==='IMG'?node.closest('.pth')||node.parentElement:node;let label=container.querySelector('[data-file-availability]');if(!label){label=document.createElement('small');label.dataset.fileAvailability='true';label.className='mu';container.append(label);}const text=available.has(hash)?'Оригинал на этом Mac':'Оригинал недоступен на этом Mac';if(label.textContent!==text)label.textContent=text;}fileAvailabilitySignature=signature;fileAvailabilityAt=Date.now();}).catch(()=>{}).finally(()=>{fileAvailabilityPending=false;});
}
if(typeof MutationObserver!=='undefined')new MutationObserver(records=>{if(!records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1)))return;if(fileDecorateQueued)return;fileDecorateQueued=true;queueMicrotask(()=>{try{decorateFiles();}finally{fileDecorateQueued=false;}});}).observe(document.body,{childList:true,subtree:true});
