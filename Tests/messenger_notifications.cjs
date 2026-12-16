const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const metadata=fs.readFileSync(path.join(root,'Resources/messenger-metadata.js'),'utf8');
const context=vm.createContext({});vm.runInContext(metadata+';globalThis.meta=MessengerMetadata;',context);const m=context.meta;
assert.equal(m.title('(25) Telegram',1).count,25);
assert.equal(m.title('12 непрочитанных чатов',2).count,12);
assert.equal(m.title('(1,234) WhatsApp',3).count,1234);
assert.equal(m.title('Login',3).count,null);
assert.equal(m.title('WhatsApp',3).count,0);
assert.equal(m.title('(9999999) Telegram',1).count,999999);
assert.equal(m.sum([{unreadCount:3},{unreadCount:-1},{unreadCount:undefined}]),4);
assert(m.incoming({isNewMsg:true,id:{fromMe:false},type:'chat'}));
for(const msg of [{isNewMsg:false,id:{fromMe:false}},{isNewMsg:true,id:{fromMe:true}},{isNewMsg:true,id:{fromMe:false},isStatusV3:true},{isNewMsg:true,id:{fromMe:false},type:'gp2'}])assert(!m.incoming(msg));
const observer=fs.readFileSync(path.join(root,'Resources/messenger-observer.js'),'utf8');
const posts=[],callbacks=[],timers=[];let now=1000;
const title={};let unread=8;const handlers={};
const store={getModelsArray:()=>[{unreadCount:unread}],on:(key,cb)=>handlers[key]=cb,off:()=>{}};
const ctx=vm.createContext({Date:class extends Date{static now(){return now}},ServiceWorkerRegistration:class{},workSpaceMessengerConfig:{service:3,enabled:true,permission:'default'},crypto:{randomUUID:()=> 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'},EventTarget,Event,DOMException,queueMicrotask,
 setTimeout:cb=>{timers.push(cb);return timers.length},clearTimeout:()=>{},MutationObserver:class{constructor(cb){callbacks.push(cb)}observe(){}disconnect(){}},location:{pathname:'/'},document:{title:'(8) WhatsApp',readyState:'complete',head:{},getElementById:id=>id==='pane-side'?{}:null,querySelector:()=>title,addEventListener:()=>{},querySelectorAll:()=>[]}});
ctx.window=ctx;ctx.addEventListener=()=>{};ctx.webkit={messageHandlers:{messengerEvents:{postMessage:data=>posts.push(data)}}};ctx.require=()=>({Chat:store,Msg:{on:(key,cb)=>handlers[key]=cb,off:()=>{}}});
vm.runInContext(metadata+'\n'+observer,ctx);
assert.equal(posts[0].kind,'begin');assert.equal(posts.at(-1).ready,false);now=5000;while(timers.length)timers.shift()();assert.equal(posts.at(-1).source,'store');assert.equal(posts.at(-1).count,8);
assert.equal(vm.runInContext('Notification.permission',ctx),'default');
assert.throws(()=>vm.runInContext('new Notification("private name",{body:"private body"})',ctx));
vm.runInContext('__workSpaceMessenger.setOptions({permission:"granted",enabled:true});new Notification("private name",{body:"private body"})',ctx);
assert.equal(posts.at(-1).kind,'message');
const n=posts.length;handlers.add({isNewMsg:false,id:{fromMe:false}});assert.equal(posts.length,n);
handlers.add({isNewMsg:true,id:{fromMe:false},type:'chat'});assert.equal(posts.at(-1).kind,'message');
unread=9;handlers['change:unreadCount add remove reset']();while(timers.length)timers.shift()();assert.equal(posts.at(-1).count,9);
assert(!JSON.stringify(posts).includes('private'));assert(posts.every(x=>Object.keys(x).every(k=>['doc','kind','count','unit','source','ready','sequence'].includes(k))));
vm.runInContext('__workSpaceMessenger.setOptions({permission:"granted",enabled:false})',ctx);const beforeMuted=posts.length;vm.runInContext('new Notification("test")',ctx);assert.equal(posts.length,beforeMuted);
// Web A can signal an incoming call/message even without a «Новые» folder.
const tgPosts=[];
const tg=vm.createContext({
 ...ctx,workSpaceMessengerConfig:{service:1,enabled:true,permission:'default'},
 TelegramUnread:{read:()=>({roots:[],count:null,unit:'chats'})},
 document:{...ctx.document,title:'(7) private title',getElementById:id=>id==='LeftColumn'?{}:null},
 webkit:{messageHandlers:{messengerEvents:{postMessage:data=>tgPosts.push(data)}}},
 __workSpaceMessenger:undefined,ServiceWorkerRegistration:class{}
});
tg.window=tg;
vm.runInContext(metadata+'\n'+observer,tg);
assert.equal(tgPosts.at(-1).ready,false);
now+=4000;
vm.runInContext('__workSpaceMessenger.setOptions({permission:"default",enabled:true})',tg);
assert.equal(tgPosts.at(-1).ready,true);
assert.equal(tgPosts.at(-1).count,null);
assert.throws(()=>vm.runInContext('new Notification("private",{tag:"call_private"})',tg));
vm.runInContext('__workSpaceMessenger.setOptions({permission:"granted",enabled:true});new Notification("private",{tag:"call_private"});new Notification("private")',tg);
assert.deepEqual(tgPosts.slice(-2).map(e=>e.kind),['call','message']);
assert(!JSON.stringify(tgPosts).includes('private'));
const beforeCall=tgPosts.length;
vm.runInContext('__workSpaceMessenger.setOptions({permission:"granted",enabled:false});new Notification("private",{tag:"call_private"})',tg);
assert.equal(tgPosts.length,beforeCall);
console.log('PASS: service title counts, WA unread totals, own/history/system message filters, truthful permission, opt-out, content-free bridge, event-driven unread updates');
