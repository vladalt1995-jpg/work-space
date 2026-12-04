const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');const M=require('../Resources/cloud-model.js');
const base={cands:[{id:'a',name:'A',phone:'1'}],fot:[{id:'f',sum:100}],sheets:[],cfg:{desktopAppearance:'amber'}};
const clone=x=>structuredClone(x);
async function scenario({local=base,baseline=base,remote=base,pullError,pushError,stateError,editDuringPull,editDuringPush,first=false,exists=true,accept=true,unchanged=false}={}){
 const calls=[],state={local:clone(local),revision:1,dirty:false},window={nativeFlush:async()=>true,nativeImport:async()=>{}};let savedState,pushed;
 const context=vm.createContext({CloudModel:M,S:state.local,rev:1,nativeReady:true,nativeSaveOK:true,LOCK:{locked:false},dirty:false,window,document:{querySelector:()=>null,querySelectorAll:()=>[]},validData:d=>Array.isArray(d.cands),setData:d=>{context.S=d;context.rev++},save:()=>{},refresh:()=>{},VIEWS:{settings:()=>{}},init:async()=>{},setInterval:()=>0,confirm:()=>accept,alert:()=>{},esc:x=>x,Date,JSON,console,nativeBridge:async(action,data)=>{
 calls.push(action);
 if(action==='cloudPull'){if(editDuringPull)context.rev++;if(pullError)throw Error(pullError);return {exists,version:unchanged?'r1':'r2',unchanged,text:JSON.stringify(remote)}}
 if(action==='cloudPush'){pushed=data;if(editDuringPush){context.S.cands[0].phone='new edit';context.rev++;}if(pushError)throw Error(pushError);return {version:'r3'}}
 if(action==='cloudStateSave'){if(stateError)throw Error(stateError);savedState=data;return {ok:true}}
 return {ok:true};
 }});
 vm.runInContext(fs.readFileSync(__dirname+'/../Resources/cloud-ui.js','utf8'),context);
 context.fixtureBase=clone(baseline);vm.runInContext('cloudStatus={signedIn:true};cloudBase='+ (first?'null':'{version:"r1",data:CloudModel.shared(fixtureBase)}')+';',context);
 await vm.runInContext('cloudSync(true)',context);
 return {calls,pushed,savedState,local:context.S,note:vm.runInContext('cloudNote',context),conflict:vm.runInContext('cloudConflict',context),busy:vm.runInContext('cloudBusy',context)};
}
(async()=>{
 let local=clone(base),remote=clone(base);local.cands[0].phone='2';remote.cands[0].name='B';
 let result=await scenario({local,remote});assert.equal(result.local.cands[0].name,'B');assert.equal(result.local.cands[0].phone,'2');assert.equal(result.pushed.version,'r2');assert.equal(result.savedState.version,'r3');assert.equal(result.local.cfg.desktopAppearance,'amber');
 remote.cands[0].phone='3';result=await scenario({local,remote});assert.equal(result.conflict.conflicts.length,1);assert(!result.pushed);assert(!result.savedState);assert.equal(result.local.cands[0].name,'A');
 result=await scenario({local,pullError:'offline'});assert.equal(result.local.cands[0].phone,'2');assert(!result.pushed);assert(!result.busy);
 remote=clone(base);remote.cands[0].name='B';result=await scenario({local,remote,pushError:'CAS conflict'});assert.equal(result.local.cands[0].name,'B');assert(!result.savedState);assert(result.note.includes('CAS conflict'));
 result=await scenario({local,remote,editDuringPull:true});assert(!result.pushed);assert(!result.savedState);assert.equal(result.local.cands[0].name,'A');
 result=await scenario({first:true,exists:false});assert(result.pushed);assert.equal(result.pushed.version,undefined);assert.equal(result.savedState.version,'r3');
 result=await scenario({first:true,remote,accept:false});assert(!result.pushed);assert(!result.savedState);assert.equal(result.local.cands[0].name,'A');
 result=await scenario({exists:false});assert(!result.pushed);assert(result.note.includes('удалена'));
 result=await scenario({local,remote,stateError:'disk failure'});assert.equal(result.local.cands[0].phone,'2');assert(result.note.includes('disk failure'));
 result=await scenario({unchanged:true});assert(!result.pushed);assert(!result.savedState);
 result=await scenario({local,remote:base,editDuringPush:true});assert(result.note.includes('ожидают синхронизации'));assert.equal(result.local.cands[0].phone,'new edit');
 console.log('PASS: sync integration, CAS preconditions, offline retention, conflicts, edits during fetch, first publication confirmation, missing-pointer protection, checkpoint failure');
})().catch(e=>{console.error(e);process.exitCode=1});
