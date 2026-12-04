/* Manual archive is independent of employment/outcome status. History remains intact. */
const RecordArchive=(()=>{
 const manual=row=>row?.desktopArchive?.archived===true;
 function set(row,archived,at=new Date().toISOString()){
  if(typeof archived!=='boolean'||!Number.isFinite(Date.parse(at)))throw Error('Некорректная дата архива');
  row.desktopArchive={...(row.desktopArchive||{}),archived,at};
 }
 return {manual,set};
})();
function appendArchiveAction(record,kind){
 const dialog=document.querySelector(kind==='staff'?'#sdlg':'#cdlg');if(!dialog||dialog.querySelector('[data-record-archive]'))return;
 const refused=kind==='candidate'&&record.status==='Отказ';
 const archived=kind==='staff'?RecordArchive.manual(record):isArch(record);
 const button=document.createElement('button');button.type='button';button.className='g s';button.dataset.recordArchive='';button.textContent=refused?'В архиве':archived?'Восстановить из архива':'Переместить в архив';
 if(refused){button.disabled=true;button.title='Статус «Отказ» держит карточку в архиве. Смените статус, чтобы вернуть человека в рабочий список. Телефон и чат остаются на карточке.';dialog.querySelector('.cdb')?.prepend(button);return;}
 button.onclick=async()=>{
  if(LOCK.locked)return;
  if(!confirm((archived?'Восстановить «':'Переместить в архив «')+record.name+'»? Статус, история, документы и чаты сохранятся. Незавершённые задачи и напоминания останутся активными.'))return;
  button.disabled=true;
  const before=record.desktopArchive,events=record.events?record.events.slice():undefined;
  try{
   if(!await window.nativeFlush())throw Error('Сначала сохраните текущие изменения');
   const list=kind==='staff'?S.staff:S.cands;if(!list.includes(record))throw Error('Карточка обновилась. Откройте её заново');
   RecordArchive.set(record,!archived);eventFor(record,'archive',archived?'Восстановлено из архива':'Перемещено в архив');save();
   if(!await window.nativeFlush()){record.desktopArchive=before;record.events=events;save();throw Error('Архивирование не сохранено. Проверьте хранилище');}
   dialog.close();refresh();toast(archived?'Карточка восстановлена':'Карточка в архиве');
  }catch(error){alert(error.message)}finally{button.disabled=false}
 };
 dialog.querySelector('.cdb')?.prepend(button);
}
const archiveOpenCard=openCard;openCard=id=>{archiveOpenCard(id);const row=S.cands.find(r=>r.id===id);if(row)appendArchiveAction(row,'candidate')};
const archiveOpenStaff=openStaff;openStaff=id=>{archiveOpenStaff(id);const row=S.staff.find(r=>r.id===id);if(row)appendArchiveAction(row,'staff')};
