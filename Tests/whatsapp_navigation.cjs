const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(__dirname+'/../Resources/whatsapp-navigation.js','utf8');
const run=c=>vm.runInContext('(async()=>{'+script+'})()',c);
function setup({active=false,missing=false,lid=false,wrong=false,unsupported=false,navigate=true}={}){
 const c=vm.createContext({URL,token:'one',destination:'https://web.whatsapp.com/send?phone=79991234567',setTimeout:(fn,ms)=>{if(ms<10000)fn();return 0;},clearTimeout(){},calls:[],location:{reload(){throw Error('Reload forbidden')},assign(){throw Error('Navigation forbidden')}}});
 const chat={id:{_serialized:wrong?'79997654321@c.us':lid?'123456789@lid':'79991234567@c.us'},active};
 const store={get(wid){c.calls.push('get:'+String(wid));return missing&&String(wid)==='79991234567@c.us'?undefined:chat;}};
 const modules={WAWebWidFactory:{createWid:id=>id},WAWebCollections:{Chat:store},WAWebCmd:{Cmd:{openChatBottom:async({chat})=>{c.calls.push('open');if(navigate)chat.active=true;}}},WAWebFindChatAction:{findOrCreateLatestChat:async(wid,origin)=>{c.calls.push('find:'+wid+':'+origin);return {chat:{id:'resolved'}};}}};
 c.window={require(name){if(unsupported)throw Error('Unsupported module');assert(name in modules,'only navigation modules may be loaded');return modules[name];}};
 return {c,chat,modules};
}
(async()=>{
 let {c}=setup();assert.equal((await run(c)).opened,true);assert.equal(c.calls.filter(x=>x==='open').length,1);
 ({c}=setup({active:true}));assert.equal((await run(c)).reused,true);assert(!c.calls.includes('open'),'an already selected chat must preserve its draft and scroll');
 ({c}=setup({missing:true,lid:true}));assert.equal((await run(c)).opened,true);assert(c.calls.includes('find:79991234567@c.us:createChat'));
 ({c}=setup({wrong:true}));assert.equal((await run(c)).reason,'identity');assert(!c.calls.includes('open'));
 ({c}=setup({unsupported:true}));assert.equal((await run(c)).opened,false);assert(!c.calls.includes('open'));
 ({c}=setup());c.destination='https://evil.test/send?phone=79991234567';assert.equal((await run(c)).reason,'destination');assert.equal(c.calls.length,0);
 ({c}=setup());c.destination+='&text=must-not-send';assert.equal((await run(c)).reason,'destination');assert.equal(c.calls.length,0);
 let s=setup({missing:true});s.modules.WAWebFindChatAction.findOrCreateLatestChat=async()=>{s.c.workSpaceWhatsAppRouteToken='newer';return {chat:{id:'resolved'}}};assert.equal((await run(s.c)).cancelled,true);assert(!s.c.calls.includes('open'));
 ({c}=setup({navigate:false}));assert.equal((await run(c)).reason,'not_active');assert.equal(c.calls.filter(x=>x==='open').length,1);
 s=setup({missing:true});s.modules.WAWebFindChatAction.findOrCreateLatestChat=()=>new Promise(()=>{});s.c.setTimeout=fn=>{fn();return 0};assert.equal((await run(s.c)).reason,'unavailable');assert(!s.c.calls.includes('open'));
 ({c}=setup());c.window={};assert.equal((await run(c)).reason,'not_ready');
 const source=fs.readFileSync(__dirname+'/../Sources/main.swift','utf8');const warm=source.split('func navigatePortal(')[1].split('guard index==1')[0];assert(warm.includes('runWhatsAppNavigation'));assert(!warm.includes('web.load('),'warm WhatsApp branch must not reload');
 console.log('PASS: WhatsApp warm navigation without reload, already-active reuse, exact phone / LID resolver, stale requests, no send/draft payload, unavailable adapter and missing active-state failure.');
})().catch(e=>{console.error(e);process.exitCode=1});
