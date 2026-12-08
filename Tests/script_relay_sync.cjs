const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),R=require('../Resources/script-relay-model.js'),C=require('../Resources/cloud-model.js');
const clone=x=>structuredClone(x);
const initial={desktopSchemaVersion:2,cands:[{id:'c',name:'C'}],staff:[],fot:[{id:'f',fact:6392533.92}],sheets:[],scripts:[{id:'s',title:'T',text:'Original',photos:['m']}],media:[{id:'m',name:'P',data:'data:image/jpeg;base64,eA=='}],cfg:{}};
const world={data:clone(initial),version:1,packets:new Map(),receipts:new Map(),pushes:0};
function client(id){let baseline=clone(initial);const calls=[],cache=new Map(),window={dispatchEvent(){return true}},context=vm.createContext({CustomEvent:class{constructor(type){this.type=type}},ScriptRelayModel:R,CloudModel:C,TextEncoder,JSON,Date,console,S:clone(initial),rev:1,nativeReady:true,nativeSaveOK:true,dirty:false,LOCK:{locked:false},window,document:{querySelector:()=>null,querySelectorAll:()=>[],activeElement:null},$:()=>null,VIEWS:{settings(){}},init:async()=>{},validData:d=>Array.isArray(d.cands),save(){},refresh(){},setInterval:()=>0,confirm:()=>true,alert(){},esc:x=>x});
 window.nativeFlush=async()=>{calls.push('durable');return true};context.setData=data=>{context.S=data;context.rev++};context.nativeBridge=async(action,args={})=>{
 calls.push(action);
 if(action==='snapshot')return {ok:true};
 if(action==='cloudPull')return {exists:true,version:String(world.version),unchanged:args.version===String(world.version),text:JSON.stringify(world.data)};
 if(action==='cloudPush'){assert.equal(args.version,String(world.version));world.data=JSON.parse(args.text);world.version++;world.pushes++;if(R.enabled(world.data)){assert(!JSON.stringify(world.data).includes('base64,'));assert.equal(world.data.scripts[0].text,'');}return {version:String(world.version)}}
 if(action==='cloudStateSave'){baseline=JSON.parse(args.text);return {ok:true}}
 if(action==='cloudValidate')return {ok:true};
 if(action==='relayRegister')return {compatible:true,clients:2};
 if(action==='relayExchange'){
  for(const p of args.payloads){assert.equal(R.hash(p.text),p.hash);cache.set(p.hash,p.text);if(!world.receipts.get(p.hash)?.has('a')||!world.receipts.get(p.hash)?.has('b'))world.packets.set(p.hash,p.text)}
  const missing=[],values={};for(const need of args.needs){if(!cache.has(need.hash)&&world.packets.has(need.hash))cache.set(need.hash,world.packets.get(need.hash));if(cache.has(need.hash))values[need.hash]=cache.get(need.hash);else missing.push(need.hash)}
  return {values,missing,ackHashes:[...cache.keys()]};
 }
 if(action==='relayAcknowledge'){
  assert(calls.lastIndexOf('durable')>calls.lastIndexOf('cloudPull'),'Receipt preceded a confirmed local write');
  assert.equal(context.S.scripts[0].text,cache.get(R.hash(context.S.scripts[0].text)),'Ack while body still missing');
  let pending=0;for(const hash of args.hashes){let receipt=world.receipts.get(hash);if(!receipt){receipt=new Set();world.receipts.set(hash,receipt)}receipt.add(id);if(receipt.has('a')&&receipt.has('b'))world.packets.delete(hash);else pending++}return {pending,fingerprint:'test'};
 }
 return {ok:true};};
 for(const name of ['cloud-ui','script-relay-ui'])vm.runInContext(fs.readFileSync(__dirname+'/../Resources/'+name+'.js','utf8'),context);
 vm.runInContext('cloudStatus={signedIn:true};',context);context.baseline=baseline;vm.runInContext('cloudBase={version:"1",data:baseline};',context);
 return {context,calls,sync:()=>vm.runInContext('cloudSync(true)',context),note:()=>vm.runInContext('cloudNote',context)};
}
(async()=>{
 const a=client('a'),b=client('b');a.context.S.cfg.desktopScriptRelay=1;a.context.S.desktopSchemaVersion=3;
 await a.sync();assert.equal(world.data.desktopSchemaVersion,3,'Activation did not publish the lightweight snapshot');assert.equal(world.pushes,1);assert(world.packets.size>0,'Sender deleted the only cloud copy');assert.equal(a.context.S.scripts[0].text,'Original');
 await b.sync();assert.equal(b.context.S.scripts[0].text,'Original');assert.equal(b.context.S.media[0].data,initial.media[0].data);assert.equal(b.context.S.desktopSchemaVersion,3);assert.equal(world.packets.size,0,'Packets survived both durable receipts');assert.equal(b.context.S.fot[0].fact,6392533.92);
 a.context.S.scripts[0].text='A edit';await a.sync();assert.equal(world.data.scripts[0].desktopTextHash,R.hash('A edit'));await b.sync();assert.equal(b.context.S.scripts[0].text,'A edit');
 a.context.S.scripts[0].text='Concurrent A';b.context.S.scripts[0].text='Concurrent B';await a.sync();await b.sync();assert(vm.runInContext('!!cloudConflict',b.context),'Concurrent text silently overwritten');assert.equal(b.context.S.scripts[0].text,'Concurrent B');
 console.log('PASS: actual sync orchestration, mandatory activation publication, legacy baseline migration, durable-write-before-receipt, body-free snapshot, photo hydration, deferred deletion and concurrent-edit protection');
})().catch(error=>{console.error(error);process.exitCode=1});
