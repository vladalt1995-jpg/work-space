const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),{performance}=require('node:perf_hooks');
const base=path.resolve(__dirname,'..'),context=vm.createContext({Date});
for(const f of ['people','tasks'])vm.runInContext(fs.readFileSync(path.join(base,'Resources',f+'.js'),'utf8'),context);
vm.runInContext('globalThis.models={people:PeopleModel,tasks:TaskModel};',context);
const candidates=Array.from({length:10000},(_,i)=>({id:'c'+i,name:'Candidate '+i,project:'Project '+i%20,status:'В работе',date:'2026-11-01',phone:'+700'+String(i).padStart(8,'0')}));
const tasks=candidates.map((c,i)=>({id:'t'+i,candId:c.id,title:'Task '+i,when:'2026-11-'+String(1+i%28).padStart(2,'0')+'T09:00',done:i%5===0}));
const data={cands:structuredClone(candidates),staff:[]};let next=0;context.models.people.ensure(data,()=> 'p'+next++);
function bench(name,fn,rounds=25){for(let i=0;i<3;i++)fn();const values=[];for(let i=0;i<rounds;i++){const at=performance.now();fn();values.push(performance.now()-at)}values.sort((a,b)=>a-b);return {name,p50_ms:+values[Math.floor(values.length*.5)].toFixed(2),p95_ms:+values[Math.floor(values.length*.95)].toFixed(2),rounds};}
const source=JSON.parse(fs.readFileSync(path.join(base,'../sources/work-platform-data.json'),'utf8'));
const report={runtime:process.version,scope:'Node model/serialization benchmark; excludes WebKit rendering, native UI and disk I/O',rows:10000,benchmarks:[bench('tasks.active.10k',()=>context.models.tasks.query(tasks,candidates,{now:new Date(2026,10,1,12)})),bench('tasks.search.10k',()=>context.models.tasks.query(tasks,candidates,{q:'Candidate 42',now:new Date(2026,10,1,12)})),bench('people.ensure.10k',()=>context.models.people.ensure(data,()=> 'p'+next++)),bench('source.stringify',()=>JSON.stringify(source)),bench('candidate.search.10k',()=>candidates.filter(c=>[c.name,c.phone,c.project].join(' ').toLowerCase().includes('candidate 42')))]};
console.log(JSON.stringify(report,null,2));
