const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const context=vm.createContext({Date});vm.runInContext(fs.readFileSync(path.join(__dirname,'../Resources/tasks.js'),'utf8')+';globalThis.model=TaskModel;',context);const model=context.model;
const now=new Date(2026,10,1,12,30),people=[{id:'a',name:'Кирилл',project:'Север'},{id:'b',name:'Анна',project:'Юг'}];
const tasks=[
 {id:'past',title:'Проверить документы',candId:'a',when:'2026-10-20T15:45',done:false},
 {id:'today',title:'Звонок',candId:'b',when:'2026-11-01T08:00'},
 {id:'edge',title:'Утро',when:'2026-11-02T00:00'},
 {id:'none',title:'Без срока',when:''},
 {id:'broken',title:'Старый импорт',when:'invalid',candId:'removed'},
 {id:'done',title:'Готово',done:true,when:'2026-10-19T09:00',completedAt:'2026-10-31T09:00'},
 {id:'done-new',title:'Готово сегодня',done:true,completedAt:'2026-11-01T10:00'},
];
const snapshot=JSON.stringify({tasks,people});const query=opts=>model.query(tasks,people,{now,...opts});
assert.equal(query().total,5);assert.equal(query({filter:'all'}).total,7);
assert.equal(query({filter:'overdue'}).total,2);assert.equal(query({filter:'today'}).rows[0].id,'today');
assert.equal(query({filter:'upcoming'}).rows[0].id,'edge');assert.equal(query({filter:'undated'}).total,2);
assert.equal(query({filter:'done'}).rows[0].id,'done-new');
assert.equal(query({q:'КИРИЛЛ'}).rows[0].id,'past');assert.equal(query({project:'Юг'}).total,1);
assert.equal(query({q:'Север',filter:'done'}).total,0);assert.equal(query({q:'Север',filter:'done'}).counts.active,1);
assert.equal(model.tomorrow(tasks[0],now),'2026-11-02T15:45');assert.equal(model.tomorrow(tasks[3],now),'2026-11-02T09:00');
assert.equal(model.tomorrow({},new Date(2026,11,31,23,55)),'2027-01-01T09:00');
assert.equal(model.matches({when:'2026-11-01T00:00'},'today',now),true);
assert.equal(model.matches({when:'2026-11-02T00:00'},'today',now),false);
assert.equal(model.matches({when:'2026-11-01T12:30'},'overdue',now),false);
assert.equal(model.matches({done:true,when:'2026-10-01T09:00'},'overdue',now),false);
assert.equal(JSON.stringify({tasks,people}),snapshot,'queries must not change original data');
const large=Array.from({length:237},(_,i)=>({id:String(i),title:'Задача '+i,when:'2026-11-01T15:00'}));
const ids=[];for(let page=0;page<5;page++)ids.push(...model.query(large,[],{page}).rows.map(t=>t.id));
assert.equal(new Set(ids).size,237,'every task must be reachable beyond 200 records');
assert.equal(model.query(large,[],{page:99}).page,4);assert.equal(model.query([],[],{page:99}).page,0);
// Compare optimized classification to the independent public date predicate.
for(const filter of ['active','overdue','today','upcoming','undated','done','all']){
 const expected=tasks.filter(t=>model.matches(t,filter,now)).map(t=>t.id).sort();
 const actual=query({filter,size:100}).rows.map(t=>t.id).sort();
 assert.deepEqual([...actual],expected,'optimized query must preserve '+filter+' semantics');
}
console.log('PASS: local date boundaries, overdue/today/completed filters, search/project isolation, missing links, exact preservation, all 237 tasks reachable, tomorrow from current date and year rollover.');
