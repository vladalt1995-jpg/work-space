const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const script=fs.readFileSync(__dirname+'/../Resources/portal-navigation.js','utf8');
const run=ctx=>vm.runInContext('(async()=>{'+script+'})()',ctx);
function context(){
 let clock=0;
 const document={links:[],getElementById(id){
  assert.equal(id,'LeftColumn');
  return {
   querySelector:selector=>selector.includes('[data-peer-id="12345"]')&&this.row?{closest:()=>this.row}:null,
   querySelectorAll:selector=>selector==='a[href]'?this.links:[]
  };
 }};
 return vm.createContext({window:{},MouseEvent:class{constructor(type,options){this.type=type;Object.assign(this,options)}},URL,token:'one',destination:'https://web.telegram.org/a/#12345',location:new URL('https://web.telegram.org/a/#99999'),document,Date:{now:()=>clock},setTimeout(fn){clock+=200;fn();}});
}
const link=(c,href='https://web.telegram.org/a/#12345',navigate=true)=>({href,dispatchEvent(event){if(event.type==='mousedown'&&event.button===0&&navigate)c.location.hash=new URL(href).hash;},click(){c.clicks=(c.clicks||0)+1;}});
(async()=>{
 let c=context();c.document.links=[link(c)];assert.equal((await run(c)).opened,true);assert.equal(c.location.hash,'#12345');assert.equal(c.clicks,1);
 c=context();assert.equal((await run(c)).opened,false);assert.equal(c.location.hash,'#99999','missing destination must not report opening another chat');
 c=context();c.setTimeout=fn=>{c.workSpaceRouteToken='newer';fn();};assert.equal((await run(c)).cancelled,true);assert.equal(c.location.hash,'#99999');
 c=context();c.document.links=[link(c,'https://evil.test/a/#12345')];assert.equal((await run(c)).opened,false);assert.equal(c.clicks,undefined);
 c=context();c.document.links=[link(c,'https://web.telegram.org/a/?account=2#12345')];assert.equal((await run(c)).opened,false);assert.equal(c.clicks,undefined);
 c=context();c.document.row={...link(c),getAttribute:()=>null,hasAttribute:()=>false};assert.equal((await run(c)).opened,true);assert.equal(c.clicks,1);
 c=context();c.document.row={...link(c,'https://web.telegram.org/a/#54321'),getAttribute:()=>null,hasAttribute:()=>true};assert.equal((await run(c)).opened,false);assert.equal(c.clicks,undefined);
 c=context();c.document.getElementById=()=>null;c.document.links=[link(c)];assert.equal((await run(c)).opened,false);assert.equal(c.clicks,undefined,'message links must not be clicked');
 c=context();c.location=new URL('https://evil.test/a/#12345');assert.equal((await run(c)).opened,false);
 c=context();c.setTimeout=fn=>{c.document.links=[link(c)];fn();};assert.equal((await run(c)).opened,true);assert.equal(c.location.hash,'#12345');
 c=context();c.document.links=[link(c,'https://web.telegram.org/a/#77777')];assert.equal((await run(c)).opened,false);assert.equal(c.clicks,undefined,'another chat must never be clicked');
 c=context();c.document.links=[link(c,undefined,false)];assert.equal((await run(c)).opened,false,'a click without navigation must not report success');assert.equal(c.clicks,1);
 c=context();c.location={href:'https://web.telegram.org/a/#12345',hash:'#12345'};c.document.links=[];assert.equal((await run(c)).opened,true);assert.equal(c.clicks,undefined,'an already open chat is ready without clicking another row');
 console.log('PASS: Telegram exact link handler, cold readiness, route result verification, bounded timeout, cancelled stale command, wrong-chat and foreign-origin rejection.');
})().catch(e=>{console.error(e);process.exitCode=1});
