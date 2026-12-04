/* Additive schema: 1.0.1 preserves this unknown field; no existing record is rewritten. */
const WorkspaceSchema=(()=>{
  const current=3;
  function migrate(data){
    const version=data.desktopSchemaVersion??0;
    if(!Number.isInteger(version)||version<0||version>current)throw Error('Эта база создана более новой версией Work Space. Обновите приложение; данные не заменены.');
    if(version>=2)return {data,changed:false};
    return {data:{...data,desktopSchemaVersion:2},changed:true};
  }
  return {current,migrate};
})();
if(typeof module!=='undefined')module.exports=WorkspaceSchema;
