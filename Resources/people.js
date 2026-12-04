/* Pure identity model. Application/staff records are never deleted or flattened. */
const PeopleModel = (() => {
  const records = data => [...(data.cands || []).map(row => ({kind:'candidate',row})), ...(data.staff || []).map(row => ({kind:'staff',row}))];
  const state = data => {
    if (!data.desktopPeople || data.desktopPeople.version !== 1 || !Array.isArray(data.desktopPeople.people) || !Array.isArray(data.desktopPeople.merges)) throw new Error('Неподдерживаемый формат профилей людей. Данные не изменены.');
    return data.desktopPeople;
  };
  function resolveFrom(people,id){
    const seen=new Set();let current=id;
    while(people.get(current)?.mergedInto){if(seen.has(current))throw new Error('Цикл связей профилей');seen.add(current);current=people.get(current).mergedInto;}
    if(!people.has(current))throw new Error('Профиль человека не найден');return current;
  }
  const canonical=(data,id)=>resolveFrom(new Map(state(data).people.map(p=>[p.id,p])),id);
  function ensure(data,makeID,at=new Date().toISOString()){
    let changed=false;
    if(data.desktopPeople===undefined){data.desktopPeople={version:1,people:[],merges:[]};changed=true;}
    const model=state(data),people=new Map(model.people.map(p=>[p.id,p]));
    if(people.size!==model.people.length||model.people.some(p=>!p.id||typeof p.name!=='string'))throw new Error('Повреждены профили людей');
    // Existing links must validate before anything new is added.
    for(const p of model.people)if(p.mergedInto)resolveFrom(people,p.id);
    const all=records(data);
    for(const {row} of all)if(row.desktopPersonId){const id=resolveFrom(people,row.desktopPersonId);if(row.desktopPersonId!==id){row.desktopPersonId=id;changed=true;}}
    const candidates=new Map((data.cands||[]).map(c=>[c.id,c]));
    const linkedStaff=new Map();for(const c of data.cands||[])if(c.staffId)linkedStaff.set(c.staffId,c);
    // No matching by name/phone is automatic. Only explicit reference links are inherited.
    const assign=row=>{if(row.desktopPersonId)return row.desktopPersonId;const id=makeID();if(people.has(id))throw new Error('Повтор идентификатора профиля');const person={id,name:String(row.name||''),createdAt:at};model.people.push(person);people.set(id,person);row.desktopPersonId=id;changed=true;return id;};
    for(const c of data.cands||[])assign(c);
    for(const s of data.staff||[]){
      const c=candidates.get(s.candId)||linkedStaff.get(s.id);
      if(!s.desktopPersonId&&c){s.desktopPersonId=assign(c);changed=true;}
      assign(s);
    }
    return {changed,count:model.people.filter(p=>!p.mergedInto).length};
  }
  function related(data,id){const index=new Map(state(data).people.map(p=>[p.id,p]));const target=resolveFrom(index,id);return {person:state(data).people.find(p=>p.id===target),candidates:(data.cands||[]).filter(c=>c.desktopPersonId&&resolveFrom(index,c.desktopPersonId)===target),staff:(data.staff||[]).filter(s=>s.desktopPersonId&&resolveFrom(index,s.desktopPersonId)===target)};}
  function merge(data,fromID,toID,makeID,at=new Date().toISOString()){
    const from=canonical(data,fromID),to=canonical(data,toID);if(from===to)throw new Error('Эти обращения уже связаны с одним человеком');
    const model=state(data),associations=records(data).filter(x=>x.row.desktopPersonId===from).map(x=>({kind:x.kind,id:x.row.id}));
    const entry={id:makeID(),from,to,at,associations,undone:false};
    for(const {row}of records(data))if(row.desktopPersonId===from)row.desktopPersonId=to;
    model.people.find(p=>p.id===from).mergedInto=to;model.merges.push(entry);return entry;
  }
  function undoMerge(data,mergeID){
    const model=state(data),entry=model.merges.find(m=>m.id===mergeID);
    if(!entry||entry.undone)throw new Error('Объединение уже отменено или не найдено');
    if(canonical(data,entry.to)!==entry.to||model.people.find(p=>p.id===entry.from)?.mergedInto!==entry.to)throw new Error('После объединения связи изменились. Сначала отмените более поздние объединения.');
    const all=records(data),matches=entry.associations.map(ref=>all.find(x=>x.kind===ref.kind&&x.row.id===ref.id)).filter(Boolean);
    if(matches.some(x=>x.row.desktopPersonId!==entry.to))throw new Error('Связи записей изменились; автоматическая отмена остановлена.');
    matches.forEach(x=>x.row.desktopPersonId=entry.from);delete model.people.find(p=>p.id===entry.from).mergedInto;entry.undone=true;entry.undoneAt=new Date().toISOString();return entry;
  }
  function timeline(data,id){
    const group=related(data,id),result=[];
    for(const c of group.candidates){
      for(const l of Array.isArray(c.log)?c.log:[])if(typeof l.t==='string')result.push({at:l.t,type:'status',text:String(l.s||''),project:c.project||'',recordId:c.id});
      for(const e of Array.isArray(c.events)?c.events:[])if(e.type!=='status')result.push({...e,project:c.project||'',recordId:c.id});
    }
    for(const s of group.staff){for(const e of Array.isArray(s.events)?s.events:[])result.push({...e,project:s.project||'',staffId:s.id});if(s.start)result.push({at:s.start+'T00:00:00',type:'staff',text:'Начало работы · '+(s.position||'должность не указана'),project:s.project||'',staffId:s.id});if(s.status==='Уволен'&&s.end)result.push({at:s.end+'T00:00:00',type:'staff',text:'Увольнение',project:s.project||'',staffId:s.id});}
    return result.filter(e=>e.at&&Number.isFinite(Date.parse(e.at))).sort((a,b)=>b.at.localeCompare(a.at));
  }
  return {ensure,canonical,related,merge,undoMerge,timeline};
})();

const ScriptValues = {
  render(text,candidate,overrides={}){
    const values={фио:candidate.name||'',имя:overrides.name||'',проект:candidate.project||'',склад:candidate.project||'',дата:candidate.planExit?candidate.planExit.split('-').reverse().join('.'):'',телефон:candidate.phone||'',менеджер:overrides.manager||''};
    return String(text||'').replace(/\{([^{}\n]+)\}|\[([^\[\]\n]+)\]/g,(token,a,b)=>{const key=(a||b).trim().toLowerCase();return values[key]||token;});
  },
  unresolved:text=>[...new Set(String(text).match(/\{[^{}\n]+\}|\[[^\[\]\n]+\]/g)||[])]
};
