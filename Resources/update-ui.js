let updateInstalling=false,updatePoll=null;
const updateSettings=VIEWS.settings;
function drawUpdateState(state){
  const note=document.querySelector('#update-status');if(note)note.textContent=state.message;
  const current=document.querySelector('#update-current');if(current)current.textContent='Установлена версия '+state.current;
  const progress=document.querySelector('#update-progress');if(progress){progress.hidden=!state.busy;progress.value=state.percent||0;}
  const notes=document.querySelector('#update-notes');if(notes){notes.textContent=state.notes||'';notes.hidden=!state.notes;}
  document.querySelectorAll('[data-update]').forEach(b=>{const a=b.dataset.update;b.disabled=a==='cancel'?!state.busy:!!state.busy;if(a==='download')b.hidden=!state.available;if(a==='install')b.hidden=!state.ready;if(a==='cancel')b.hidden=!state.busy;});
}
function reactUpdates(){return true;}
async function updateRead(){try{drawUpdateState(await nativeBridge('updateStatus'));}catch(error){const node=document.querySelector('#update-status');if(node)node.textContent=error.message;}}
VIEWS.settings=()=>{
  updateSettings();
  if(reactUpdates()){window.workSpacePaint?.();return;}
  const section=document.createElement('section');section.className='card settings-card settings-wide';
  section.innerHTML='<div class="settings-section-head"><span class="settings-symbol">↓</span><div><h2>Обновления приложения</h2><p class="mu" id="update-current">Work Space</p></div></div><p id="update-status" role="status">Проверяем состояние…</p><progress id="update-progress" max="100" value="0" hidden></progress><p id="update-notes" class="mu" hidden></p><div class="row"><button class="b" data-update="check">Проверить обновления</button><button class="g" data-update="download" hidden>Загрузить обновление</button><button class="b" data-update="install" hidden>Установить и перезапустить</button><button class="g" data-update="cancel" hidden>Отменить загрузку</button><button class="g" data-update="file">Установить из ZIP</button></div><p class="mu">Обновляется только приложение. База, входы и настройки сохраняются. Перед установкой проверяются подпись и совместимость и создаётся копия базы. Если обновление нельзя установить, прежняя версия остаётся на месте.</p>';
  document.querySelector('.settings-grid').prepend(section);
  section.querySelectorAll('[data-update]').forEach(button=>button.onclick=async()=>{
    const action=button.dataset.update;
    try {
      if(action==='install'&&!confirm('Установить проверенную версию и перезапустить Work Space? Локальные изменения будут сохранены; копия базы создастся перед установкой.'))return;
      if(['check','download','file'].includes(action)){button.disabled=true;const node=document.querySelector('#update-status');if(node)node.textContent=action==='download'?'Загружаем обновление…':'Проверяем…';}
      const state=await nativeBridge('update'+action[0].toUpperCase()+action.slice(1));if(state)drawUpdateState(state);
    }catch(error){const node=document.querySelector('#update-status');if(node)node.textContent=error.message;await updateRead();alert(error.message);}
  });
  updateRead();
};
window.nativePrepareUpdate=async()=>{
  if(LOCK.locked)throw Error('Сначала разблокируйте рабочее пространство.');
  updateInstalling=true;
  try {
    const deadline=Date.now()+90000;
    while(cloudBusy){if(Date.now()>deadline)throw Error('Дождитесь завершения синхронизации и повторите установку.');await new Promise(resolve=>setTimeout(resolve,100));}
    if(!await window.nativeFlush())throw Error('Не удалось подтвердить сохранение локальных изменений.');
    return true;
  }catch(error){updateInstalling=false;throw error;}
};
window.nativeUpdateAborted=()=>{updateInstalling=false;window.dispatchEvent(new CustomEvent('work-space-update'));};
const updateInit=init;
init=async()=>{await updateInit();};
