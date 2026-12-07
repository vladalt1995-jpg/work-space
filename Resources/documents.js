/* Checklists supplied by the user; review is manual, never inferred from file count. */
const ContractDocs=(()=>{
  const catalog={
    bank:['Банковские реквизиты','PDF из приложения банка'],
    patent:['Патент','Обе стороны'],green:['Зелёная карта','Обе стороны'],red:['Карта ИГ (красная)','Обе стороны'],
    migration:['Миграционная карта','Читаемая копия'],signature:['Личная подпись с расшифровкой','На белом листе'],
    snils:['СНИЛС','Читаемая копия'],inn:['ИНН','Читаемая копия'],translation:['Перевод паспорта','Включая нотариальный лист'],
    passport:['Паспорт — оригинал','Фото оригинала'],insurance:['Полис ДМС','Читаемая копия'],
    amina:['Амина','Два скриншота: основная информация и профиль с красной картой'],receipt:['Чек оплаты патента','Актуальный чек; проверьте дату оплаты'],
    residence:['ВНЖ','Основной разворот и разворот с пропиской']
  };
  const templates={
    patent:{title:'Гражданин с патентом',keys:['bank','patent','green','red','migration','signature','snils','inn','translation','passport','insurance','amina','receipt']},
    residence:{title:'Гражданин с ВНЖ',keys:['bank','residence','signature','snils','inn','translation','passport','insurance']},
    eaeu:{title:'Гражданин ЕАЭС',keys:['bank','green','red','migration','signature','snils','inn','translation','passport','insurance','amina']}
  };
  const state=c=>c.desktopContractDocs&&c.desktopContractDocs.version===1?c.desktopContractDocs:{version:1,category:'',items:{}};
  const item=(c,key)=>state(c).items?.[key]||{files:[],reviewed:false,note:''};
  const reviewed=(c,key)=>item(c,key).reviews?.[state(c).category]===true;
  const files=(c,key)=>Array.isArray(item(c,key).files)?item(c,key).files:[];
  const requirements=c=>(templates[state(c).category]?.keys||[]).map(key=>({key,title:catalog[key][0],hint:key==='insurance'&&state(c).category==='residence'?'Полис ДМС / ОМС':catalog[key][1]}));
  function edit(c,key,patch){
    if(!catalog[key])throw Error('Неизвестный документ');
    const previous=state(c);c.desktopContractDocs={...previous,items:{...(previous.items||{}),[key]:{...item(c,key),...patch}}};
  }
  function select(c,category){if(!templates[category])throw Error('Выберите список документов');c.desktopContractDocs={...state(c),category};}
  function add(c,key,newFiles){edit(c,key,{files:[...files(c,key),...newFiles],reviews:{}});}
  function summary(c,statuses={}){
    const list=requirements(c);
    const loaded=list.filter(x=>files(c,x.key).length>0).length;
    const reviewedCount=list.filter(x=>files(c,x.key).length>0&&reviewed(c,x.key)&&files(c,x.key).every(f=>statuses[f.id]?.state==='ok')).length;
    return {total:list.length,loaded,reviewed:reviewedCount};
  }
  return {templates,state,item,files,requirements,edit,select,add,summary,reviewed};
})();

let docStorageState=null,documentPending=null;
const documentNativeFlush=window.nativeFlush;
window.nativeFlush=async()=>{if(documentPending)await documentPending;return documentNativeFlush();};
window.workSpaceDocumentsCard=id=>{
 const c=S.cands.find(x=>x.id===id);if(!c)return null;
 const req=ContractDocs.requirements(c),state=ContractDocs.state(c);
 return {title:state.category?ContractDocs.templates[state.category].title:'',loaded:req.filter(x=>ContractDocs.files(c,x.key).length).length,total:req.length,items:req.map(x=>({title:x.title,count:ContractDocs.files(c,x.key).length}))};
};
window.workSpaceDocumentsOpen=id=>{if(typeof openContractDocuments==='function')openContractDocuments(id);};
async function refreshDocumentStorage(){
  const host=document.querySelector('#document-storage-status');if(!host)return;
  try {docStorageState=await nativeBridge('documentsStatus');host.textContent=docStorageState.path||docStorageState.message||'Папка ещё не выбрана';}
  catch(e){host.textContent='Не удалось прочитать настройки папки: '+e.message;}
}
const documentSettings=VIEWS.settings;
VIEWS.settings=()=>{
  documentSettings();
  if(typeof reactScreen==='function'&&reactScreen()){const host=document.createElement('div');host.dataset.reactIsland='documents';document.querySelector('.settings-grid').prepend(host);window.workSpacePaint?.();return;}
  const section=document.createElement('section');section.className='card settings-card settings-wide';
  section.innerHTML='<div class="settings-section-head"><span class="settings-symbol">▤</span><div><h2>Документы кандидатов</h2><p class="mu">Папка хранения на этом Mac</p></div></div><p id="document-storage-status" class="doc-storage-path">Проверяем папку…</p><p class="mu">Для каждого обращения создаётся папка с ФИО и уникальным номером. При смене папки уже сохранённые файлы остаются на прежнем месте; ссылки на них сохраняются на этом Mac.</p><p class="mu">Документы хранятся обычными файлами вне зашифрованной базы. Копии .wpvault и JSON содержат только ссылки и отметки — сами файлы нужно копировать отдельно.</p><div class="row"><button class="g" data-choose-doc-root>Выбрать папку документов</button></div>';
  document.querySelector('.settings-grid').prepend(section);
  section.querySelector('button').onclick=async e=>{const button=e.currentTarget;button.disabled=true;try{await nativeBridge('documentsChooseRoot');await refreshDocumentStorage();}catch(error){alert(error.message);}finally{button.disabled=false;}};
  refreshDocumentStorage();
};

async function openContractDocuments(id){
  const c=S.cands.find(c=>c.id===id);if(!c)return;
  const dialog=document.createElement('dialog');dialog.className='cdlg contract-doc-dialog';dialog.dataset.fileCandidate=id;
  dialog.innerHTML='<div class="cdb"></div>';document.body.append(dialog);
  let statuses={},busy=false,closed=false;
  dialog.onclose=()=>{closed=true;dialog.remove();if($('#cdlg').open&&$('#cdlg').dataset.id===c.id){const parent=$('#cdlg .cdb'),scroll=parent?.scrollTop||0;openCard(c.id);if($('#cdlg .cdb'))$('#cdlg .cdb').scrollTop=scroll;}};
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  function allFiles(){return Object.values(ContractDocs.state(c).items||{}).flatMap(x=>Array.isArray(x.files)?x.files:[]);}
  async function inspect(){
    const records=allFiles();
    if(records.length)statuses=Object.fromEntries((await nativeBridge('documentsInspect',{records})).map(x=>[x.id,x]));
  }
  function ensureCurrent(){if(S.cands.find(x=>x.id===id)!==c)throw Error('Рабочие данные изменились. Закройте окно и заново откройте карточку.');}
  async function persist(message){ensureCurrent();save();if(!await documentNativeFlush())throw Error('Файлы на диске сохранены, но отметки ещё не записаны в базу. Не закрывайте приложение: '+nativeSaveError);if(message)toast(message);}
  function draw(){
    if(closed)return;
    const body=dialog.querySelector('.cdb'),scroll=body.scrollTop;
    const chosen=ContractDocs.state(c).category,summary=ContractDocs.summary(c,statuses);
    if(typeof reactScreen==='function'&&reactScreen()&&window.workSpaceStripeDesign?.()){
      const enabled=!!docStorageState?.configured&&!docStorageState?.unavailable;
      window.workSpaceContractDocsSnapshot=()=>({
        name:c.name||'',project:c.project||'Без проекта',category:chosen||'',busy,
        storage:docStorageState?.path||docStorageState?.message||'Сначала выберите папку хранения в настройках.',
        enabled,loaded:summary.loaded,reviewed:summary.reviewed,total:summary.total,
        templates:Object.entries(ContractDocs.templates).map(([key,item])=>({key,title:item.title})),
        items:chosen?ContractDocs.requirements(c).map(({key,title,hint})=>{
          const files=ContractDocs.files(c,key),valid=!!files.length&&files.every(file=>statuses[file.id]?.state==='ok');
          return {key,title,hint,checked:ContractDocs.reviewed(c,key)&&valid,canReview:valid&&!busy,note:ContractDocs.item(c,key).note||'',files:files.map(file=>{
            const status=statuses[file.id];
            const label=status?.state==='ok'?'файл проверен':status?.state==='changed'?'файл изменён на диске':status?.state==='unavailable'?'файл недоступен':'проверяем файл…';
            return {id:file.id,name:file.name,meta:Math.ceil(file.bytes/1024)+' КБ · '+label,bad:!!(status&&status.state!=='ok')};
          })};
        }):[]
      });
      body.innerHTML='<div id="ws-docs-root"></div>';
      window.workSpacePaint?.();
      // The list exists only after the island is painted; an earlier restore is clamped to 0.
      body.scrollTop=scroll;
      return;
    }
    const enabled=!!docStorageState?.configured&&!docStorageState?.unavailable;
    body.innerHTML=`<div class="row doc-title"><div><h2>Документы для трудового договора</h2><p class="mu">${esc(c.name)} · ${esc(c.project||'Без проекта')}</p></div><button type="button" class="g" data-doc-close ${busy?'disabled':''}>Закрыть</button></div><label>Список документов<select data-doc-category ${busy?'disabled':''}><option value="">Выберите основание…</option>${Object.entries(ContractDocs.templates).map(([key,t])=>`<option value="${key}" ${key===chosen?'selected':''}>${esc(t.title)}</option>`).join('')}</select></label><div class="doc-storage-note"><p class="mu">${esc(docStorageState?.path||docStorageState?.message||'Сначала выберите папку хранения в настройках.')}</p><div class="row"><button type="button" class="g s" data-doc-root ${busy?'disabled':''}>Выбрать папку</button><button type="button" class="g s" data-doc-folder ${!enabled||busy?'disabled':''}>Папка кандидата</button><button type="button" class="g s" data-doc-inspect ${busy?'disabled':''}>Проверить файлы</button></div></div>${chosen?`<div class="doc-progress"><b>Загружено ${summary.loaded} из ${summary.total} · проверено ${summary.reviewed} из ${summary.total}</b><progress max="${summary.total}" value="${summary.reviewed}" aria-label="Проверенные пункты"></progress><p class="mu">Для документа с несколькими страницами можно приложить один PDF или несколько фото. Отметьте проверку вручную после просмотра всех сторон и актуальности. Проверка комплекта не меняет статус кандидата или договора.</p></div><div class="contract-doc-list">${ContractDocs.requirements(c).map(({key,title,hint})=>{
      const item=ContractDocs.item(c,key),files=ContractDocs.files(c,key),valid=files.length&&files.every(f=>statuses[f.id]?.state==='ok');
      return `<section class="contract-doc-item"><div class="row"><div class="doc-item-title"><b>${esc(title)}</b><p class="mu">${esc(hint)}</p></div><button type="button" class="g s" data-doc-add="${key}" ${!enabled||busy?'disabled':''}>Добавить файлы</button></div><div class="doc-files">${files.map(f=>{const status=statuses[f.id],bad=status&&status.state!=='ok';return `<div class="doc-file"><div><span>${esc(f.name)}</span><small class="${bad?'neg':'mu'}">${Math.ceil(f.bytes/1024)} КБ · ${status?.state==='ok'?'файл проверен':status?.state==='changed'?'файл изменён на диске':status?.state==='unavailable'?'файл недоступен':'проверяем файл…'}</small></div><button type="button" class="g s" data-doc-reveal="${esc(f.id)}" ${busy?'disabled':''}>Показать</button><button type="button" class="g s" data-doc-unlink="${esc(f.id)}" data-doc-kind="${key}" ${busy?'disabled':''} aria-label="Убрать из списка ${esc(f.name)}">×</button></div>`;}).join('')||'<p class="mu">Файлы ещё не добавлены</p>'}</div><div class="doc-item-footer"><label class="ck"><input type="checkbox" data-doc-reviewed="${key}" ${ContractDocs.reviewed(c,key)&&valid?'checked':''} ${!valid||busy?'disabled':''}>Комплект проверен</label><label>Комментарий${key==='receipt'?' / дата оплаты':''}<input data-doc-note="${key}" maxlength="500" value="${esc(item.note||'')}" ${busy?'disabled':''} placeholder="Что нужно проверить или дослать"></label></div></section>`;
    }).join('')}</div>`:'<div class="task-empty"><b>Выберите список документов</b><p class="mu">Основание задаётся вручную. Гражданство в карточке при этом не меняется.</p></div>'}<p class="mu">Файлы находятся вне зашифрованной базы. Не забудьте отдельную резервную копию папки документов. При смене списка файлы сохраняются; проверка отмечается отдельно для каждого основания.</p>`;
    body.scrollTop=scroll;
  }
  function perform(action){
    if(busy)return;busy=true;draw();
    const job=Promise.resolve().then(()=>{ensureCurrent();return action();}).catch(error=>alert(error.message)).finally(()=>{busy=false;draw();});
    documentPending=job;
    return job.finally(()=>{if(documentPending===job)documentPending=null;});
  }
  dialog.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button||button.disabled)return;
    if(button.hasAttribute('data-doc-close')){dialog.close();return;}
    if(button.hasAttribute('data-doc-root'))perform(async()=>{await nativeBridge('documentsChooseRoot');docStorageState=await nativeBridge('documentsStatus');});
    if(button.hasAttribute('data-doc-inspect'))perform(inspect);
    if(button.hasAttribute('data-doc-folder'))perform(()=>nativeBridge('documentsFolder',{candidate:c.id,name:c.name}));
    if(button.dataset.docAdd)perform(async()=>{
      const result=await nativeBridge('documentsImport',{candidate:c.id,name:c.name,kind:button.dataset.docAdd});
      if(!result.files?.length)return;
      ContractDocs.add(c,button.dataset.docAdd,result.files);for(const file of result.files)statuses[file.id]={state:'ok'};
      eventFor(c,'documents','Добавлены документы: '+ContractDocs.requirements(c).find(x=>x.key===button.dataset.docAdd).title);
      await persist('Файлы скопированы в папку кандидата');
    });
    if(button.dataset.docReveal)perform(async()=>{const record=allFiles().find(x=>x.id===button.dataset.docReveal);if(record)await nativeBridge('documentsReveal',{record});});
    if(button.dataset.docUnlink)perform(async()=>{
      const key=button.dataset.docKind,previous=ContractDocs.item(c,key),file=ContractDocs.files(c,key).find(f=>f.id===button.dataset.docUnlink);
      if(!file||!confirm('Убрать файл из списка? Сам файл останется в папке на Mac.'))return;
      ContractDocs.edit(c,key,{files:ContractDocs.files(c,key).filter(f=>f.id!==file.id),reviews:{}});await persist();
      undoToast('Файл убран из списка; на диске сохранён',()=>{ContractDocs.edit(c,key,previous);save();draw();});
    });
  });
  dialog.addEventListener('change',e=>{
    const target=e.target;if(busy)return;
    if(target.hasAttribute('data-doc-category'))perform(async()=>{
      if(!target.value){draw();return;}
      ContractDocs.select(c,target.value);await persist();
    });
    if(target.dataset.docReviewed)perform(async()=>{ContractDocs.edit(c,target.dataset.docReviewed,{reviews:{...(ContractDocs.item(c,target.dataset.docReviewed).reviews||{}),[ContractDocs.state(c).category]:target.checked}});await persist();});
    if(target.dataset.docNote){ContractDocs.edit(c,target.dataset.docNote,{note:target.value.trim()});persist().catch(error=>alert(error.message));}
  });
  draw();dialog.showModal();
  await perform(async()=>{docStorageState=await nativeBridge('documentsStatus');await inspect();});
}
