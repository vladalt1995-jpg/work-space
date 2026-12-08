const fs=require('node:fs');const vm=require('node:vm');const assert=require('node:assert/strict');const crypto=require('node:crypto');const path=require('node:path');
const app=path.resolve(__dirname,'..');const html=fs.readFileSync(path.join(app,'Resources/workspace.html'),'utf8');const source=JSON.parse(fs.readFileSync(path.join(app,'../sources/work-platform-data.json'),'utf8'));
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);const policy=html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
for(const script of scripts)assert(policy.includes("'sha256-"+crypto.createHash('sha256').update(script).digest('base64')+"'"));
assert(!policy.includes("script-src 'unsafe-inline'"));
const nodes=new Map();const node=selector=>{if(!nodes.has(selector))nodes.set(selector,{textContent:'',innerHTML:'',hidden:false,addEventListener(){},dataset:{},classList:{add(){},remove(){},toggle(){}},querySelector(){return node(selector+' child')}});return nodes.get(selector)};
let saved='',fail=false,downloads=0,alerts=0,writes=0,writeHook=null,lastMessenger=null;
const postMessage=async body=>{if(body.action==='save'){if(fail)throw Error('Simulated write failure');writes++;if(writeHook)await writeHook();saved=body.text;return {saved:true}}if(body.action==='download')downloads++;if(body.action==='openMessenger')lastMessenger=body;return {ok:true}};
const fakeWindow={addEventListener(){},webkit:{messageHandlers:{platform:{postMessage}}}};
const context=vm.createContext({window:fakeWindow,document:{getElementById:id=>node("#"+id),querySelector:node,querySelectorAll:()=>[],addEventListener(){},documentElement:{dataset:{}}},localStorage:{getItem(){return null},setItem(){throw Error('Unexpected browser persistence')}},addEventListener(){},setTimeout,clearTimeout,setInterval:()=>0,Date,console,TextEncoder,TextDecoder,crypto:crypto.webcrypto,atob,btoa,URL,Blob,alert(){alerts++},confirm:()=>false,sourceData:structuredClone(source)});
// Execute declarations and adapters without starting the native bridge load/render.
const runtime=scripts.filter(script=>!script.includes('/*work-space-react*/')).map(script=>script.replace(/init\(\);\s*$/,'')).join('\n');vm.runInContext(runtime,context);
function subset(original,actual,at='root'){if(Array.isArray(original)){assert.equal(actual.length,original.length,at);original.forEach((x,i)=>subset(x,actual[i],at+'.'+i))}else if(original&&typeof original==='object'){for(const [k,v]of Object.entries(original))subset(v,actual[k],at+'.'+k)}else assert.deepEqual(actual,original,at)}
(async()=>{
 assert.equal(vm.runInContext('fFot.ym',context),'','FOT must open all months after calendar rollover');
 vm.runInContext('setData(sourceData); nativeReady=true; dirty=true;',context);
 assert.equal(vm.runInContext('nativeFotSelection().length',context),source.fot.length);
 vm.runInContext("fFot.ym='2026-11';",context);
 assert.equal(vm.runInContext('nativeFotSelection().length',context),0);
 assert.equal(vm.runInContext('S.fot.length',context),source.fot.length,'empty month must not remove stored records');
 vm.runInContext("fFot.ym='';fFot.proj='Магнит РЦ';",context);
 assert.equal(vm.runInContext('nativeFotSelection().length',context),4);
 vm.runInContext("fFot.proj='';",context);
 assert.equal(vm.runInContext('Math.round(sumFact(nativeFotSelection())*100)',context),639253392);

 assert.equal(await vm.runInContext('window.nativeFlush()',context),true);subset(source,JSON.parse(saved));
 vm.runInContext("ContractDocs.select(S.cands[0],'patent');ContractDocs.add(S.cands[0],'bank',[{id:'test-file',rootId:'test-root',relativePath:'Test/bank/file.pdf',sha256:'hash',name:'file.pdf',bytes:10}]);dirty=true;",context);
 assert.equal(await vm.runInContext('window.nativeFlush()',context),true);
 assert.equal(JSON.parse(saved).cands[0].desktopContractDocs.items.bank.files[0].relativePath,'Test/bank/file.pdf');
 // Quit/reload must wait for an in-flight attachment operation to finish committing metadata.
 vm.runInContext('documentPending=new Promise(resolve=>setTimeout(()=>{dirty=true;resolve();},25));',context);
 assert.equal(await vm.runInContext('window.nativeFlush()',context),true);
 vm.runInContext('documentPending=null;',context);
 fail=true;vm.runInContext('dirty=true;',context);assert.equal(await vm.runInContext('window.nativeFlush()',context),false);assert.equal(vm.runInContext('dirty',context),true);
 fail=false;assert.equal(await vm.runInContext('window.nativeFlush()',context),true);
 // Reproduce an edit arriving while the native disk write is still awaiting acknowledgement.
 writeHook=async()=>{writeHook=null;vm.runInContext("S.cfg.concurrentEdit='latest';rev++;dirty=true;",context);};
 vm.runInContext("S.cfg.concurrentEdit='first';rev++;dirty=true;",context);
 assert.equal(await vm.runInContext('window.nativeFlush()',context),true);
 assert.equal(JSON.parse(saved).cfg.concurrentEdit,'latest','an older save acknowledgement must not clear newer edits');
 const cleanWrites=writes;await vm.runInContext('window.nativeFlush()',context);await vm.runInContext('window.nativeFlush()',context);
 assert.equal(writes,cleanWrites,'clean reload/export/quit must not rewrite the complete vault');
 await vm.runInContext("enablePw('local-test-password')",context);
 assert.equal(JSON.parse(saved).enc,1,'enabling a password must commit encrypted data even without a field edit');
 const oldSalt=vm.runInContext('LOCK.salt',context);
 fail=true;await assert.rejects(vm.runInContext('disablePw()',context));
 assert.equal(vm.runInContext('LOCK.on',context),true);assert.equal(vm.runInContext('LOCK.salt',context),oldSalt,'failed protection change must retain previous key');
 fail=false;await vm.runInContext('window.nativeFlush()',context);
 await vm.runInContext('disablePw()',context);assert.equal(JSON.parse(saved).enc,undefined);
 // A linked candidate opens the saved destination, never just the service tab.
 vm.runInContext("ChatLinks.put(S.cands[0],'telegram','https://web.telegram.org/a/#12345','Synthetic test',true);save();",context);
 await vm.runInContext("openCandidateChat(S.cands[0],'telegram')",context);
 assert.equal(lastMessenger.index,1);assert.equal(lastMessenger.url,'https://web.telegram.org/a/#12345');
 assert.equal(JSON.parse(saved).cands[0].desktopChats.links.telegram.url,lastMessenger.url);
 assert.equal(JSON.parse(saved).cands[1].desktopChats,undefined,'bindings do not leak to other candidates');
 // A failed mutation must retain the previous binding and stay retryable.
 fail=true;await assert.rejects(vm.runInContext("commitCandidateChat(S.cands[0],()=>ChatLinks.put(S.cands[0],'telegram','https://web.telegram.org/a/#54321','Wrong retry',true),'Test')",context));
 assert.equal(vm.runInContext("ChatLinks.get(S.cands[0],'telegram').url",context),'https://web.telegram.org/a/#12345');
 fail=false;await vm.runInContext('window.nativeFlush()',context);
 assert.equal(JSON.parse(saved).cands[0].desktopChats.links.telegram.url,'https://web.telegram.org/a/#12345');
 // Staff uses the same secure bridge, independent persistence and stale-record guard.
 vm.runInContext("ChatLinks.put(S.staff[0],'max','https://web.max.ru/12345','Staff test',true);save();",context);
 await vm.runInContext("openCandidateChat(S.staff[0],'max')",context);
 assert.equal(lastMessenger.index,2);assert.equal(lastMessenger.url,'https://web.max.ru/12345');
 assert.equal(JSON.parse(saved).staff[0].desktopChats.links.max.url,lastMessenger.url);
 assert.equal(vm.runInContext("ChatLinks.get(S.cands[0],'max')",context),undefined);
 fail=true;await assert.rejects(vm.runInContext("commitCandidateChat(S.staff[0],()=>ChatLinks.remove(S.staff[0],'max'),'Unlink test')",context));
 assert.equal(vm.runInContext("ChatLinks.get(S.staff[0],'max').url",context),'https://web.max.ru/12345');
 fail=false;await vm.runInContext('window.nativeFlush()',context);
 assert.equal(JSON.parse(saved).staff[0].desktopChats.links.max.url,'https://web.max.ru/12345');
 await assert.rejects(vm.runInContext("openCandidateChat({id:'deleted-staff'},'max')",context));
 vm.runInContext("globalThis.hiredForTest=staffFromCand(S.cands[0],false);",context);
 assert.equal(vm.runInContext("ChatLinks.get(hiredForTest,'telegram').url",context),'https://web.telegram.org/a/#12345');
 assert.equal(vm.runInContext("hiredForTest.desktopChats===S.cands[0].desktopChats",context),false);
 // Clock refresh must not replace a form being edited or an open dialog.
 const priorQuery=context.document.querySelector;context.document.querySelector=s=>s==='dialog[open]'?null:node(s);
 vm.runInContext("globalThis.clockRenders=0;globalThis.priorRender=render;render=()=>clockRenders++;tab='today';nativeMinute=0;window.nativeClockTick(60000);window.nativeClockTick(60001);",context);
 assert.equal(vm.runInContext('clockRenders',context),1);
 context.document.activeElement={tagName:'INPUT'};
 vm.runInContext('window.nativeClockTick(120000)',context);assert.equal(vm.runInContext('clockRenders',context),1);
 context.document.activeElement=null;context.document.querySelector=s=>s==='dialog[open]'?{}:node(s);
 vm.runInContext('window.nativeClockTick(120000)',context);assert.equal(vm.runInContext('clockRenders',context),1);
 context.document.querySelector=s=>s==='dialog[open]'?null:node(s);
 vm.runInContext('window.nativeClockTick(120000);render=priorRender;',context);assert.equal(vm.runInContext('clockRenders',context),2);
 context.document.querySelector=priorQuery;
 vm.runInContext('clearTimeout(saveTimer);clearTimeout($("#toast")._t);',context);
 vm.runInContext('LOCK.locked=true;window.nativeExportJSON();',context);assert.equal(downloads,0);assert.equal(alerts,1);
 console.log('PASS: runtime adapter initialization, all original fields preserved, native save acknowledgement, failed-write retention, locked export protection, CSP hashes');
})().catch(error=>{console.error(error);process.exitCode=1});
