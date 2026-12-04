/* Keep user choices independent from a live FileList; publish links and images together. */
let nativeMediaPending=null;
const mediaFlushBefore=window.nativeFlush;
window.nativeFlush=async()=>{if(nativeMediaPending)await nativeMediaPending;return mediaFlushBefore();};
async function importLibraryPhotos(selection,target=null){
  if(nativeMediaPending)throw Error('Дождитесь добавления выбранных фото.');
  const files=Array.from(selection||[]);if(!files.length)return [];
  if(files.length>12)throw Error('Выберите не больше 12 изображений за один раз.');
  if(files.reduce((n,f)=>n+f.size,0)>50*1024*1024)throw Error('Общий размер выбранных файлов — до 50 МБ.');
  if(files.some(f=>!f.size||f.size>20*1024*1024))throw Error('Каждое изображение должно быть размером до 20 МБ.');
  const operation=(async()=>{
    if(LOCK.locked)throw Error('Разблокируйте рабочее пространство.');
    const staged=[];
    toast('Подготавливаем изображения…');
    for(const file of files){
      const bytes=new Uint8Array(await file.arrayBuffer());
      const result=await nativeBridge('mediaDecode',{base64:b64(bytes),name:file.name||'Фото'});
      staged.push({id:uid(),name:(file.name||'Фото').replace(/\.[^.]+$/,''),...result,added:Date.now()});
    }
    if(LOCK.locked)throw Error('Пространство заблокировано; изображения не добавлены.');
    const script=target?S.scripts.find(s=>s.id===target):null;
    if(target&&!script)throw Error('Скрипт уже закрыт или удалён. Изображения не добавлены.');
    const additions=[],ids=[];
    for(const item of staged){const found=[...S.media,...additions].find(m=>m.data===item.data);if(found)ids.push(found.id);else {additions.push(item);ids.push(item.id);}}
    const photos=script?[...new Set([...(script.photos||[]),...ids])]:null;
    const estimate={...S,media:[...S.media,...additions],scripts:script?S.scripts.map(s=>s.id===target?{...s,photos}:s):S.scripts};
    if(new TextEncoder().encode(JSON.stringify(estimate)).length>30*1024*1024)throw Error('Библиотека превысит лимит облачной базы 30 МБ. Выберите меньше фото.');
    S.media.push(...additions);if(script)script.photos=photos;save();
    // Use the previous flush to avoid awaiting our own pending operation.
    if(!await mediaFlushBefore())throw Error('Фото добавлены в память, но запись на Mac не подтверждена. Оставьте приложение открытым и повторите сохранение.');
    if(script&&$('#scdlg').open&&$('#scdlg').dataset.id===target)openScript(target);
    else if(tab==='scripts'&&!$('#scdlg').open)refresh();
    toast('Фото сохранены: '+new Set(ids).size);return ids;
  })();
  nativeMediaPending=operation;
  try{return await operation;}finally{if(nativeMediaPending===operation)nativeMediaPending=null;}
}
$('#phf').onchange=async e=>{
  const files=Array.from(e.target.files||[]),target=phTarget;e.target.value='';
  try{await importLibraryPhotos(files,target);}catch(error){alert(error.message||String(error));}
};
