// Config contains only service number and native notification permission.
// The only remote-to-native messages are bounded counters and event sequences.
(()=>{
 if(globalThis.__workSpaceMessenger)return;
 const cfg=workSpaceMessengerConfig,doc=crypto.randomUUID();
 let permission=cfg.permission,enabled=cfg.enabled,ready=false,sequence=0,store=null,msgs=null;
 let folderObservers=[],folderRoots=[],folderFound=false;
 let stopped=false,reportTimer=null,readyTimer=null,attempts=0,lastSnapshot='',firstReadyAt=null;
 const post=data=>{try{window.webkit.messageHandlers.messengerEvents.postMessage({doc,...data});}catch{}};
 post({kind:'begin'});
 const signal=(kind='message')=>{if(enabled&&permission==='granted'&&ready)post({kind,sequence:++sequence});};
 // Native permission is authoritative; the adapter never grants itself access.
 class AppNotification extends EventTarget {
  static get permission(){return permission;}
  static get maxActions(){return 0;}
  static requestPermission(callback){if(typeof callback==='function')callback(permission);return Promise.resolve(permission);}
  constructor(title,options={}){
   super();if(permission!=='granted')throw new DOMException('Enable notifications in Work Space settings','NotAllowedError');
   // These values remain solely in this remote page; native never receives them.
   this.title=String(title||'');this.body=String(options.body||'');this.tag=String(options.tag||'');this.data=options.data;
   if(!/^call[_:-]/i.test(this.tag))signal();
   else if(cfg.service===1&&/^call_/.test(this.tag))signal('call');
   queueMicrotask(()=>this.dispatchEvent(new Event('show')));
  }
  close(){this.dispatchEvent(new Event('close'));if(typeof this.onclose==='function')this.onclose();}
 }
 try{Object.defineProperty(window,'Notification',{configurable:true,writable:true,value:AppNotification});}catch{}
 // Some web clients use a service-worker registration from the visible page.
 // Forward that path too; no message text crosses the native bridge.
 try{if(globalThis.ServiceWorkerRegistration)ServiceWorkerRegistration.prototype.showNotification=function(title,options){try{new AppNotification(title,options);return Promise.resolve();}catch(error){return Promise.reject(error);}};}catch{}
 function isReady(){
  if(cfg.service===1)return !!document.getElementById('LeftColumn');
  if(cfg.service===3)return !!document.getElementById('pane-side')||!!document.getElementById('side');
  if(/непрочитан|unread/i.test(document.title)&&MessengerMetadata.title(document.title,2).count!==null)return true;
  const labels=Array.from(document.querySelectorAll('button,[role="button"],input,[role="textbox"]')).map(n=>[n.getAttribute('aria-label'),n.getAttribute('title'),n.getAttribute('placeholder'),n.textContent?.slice(0,100)].filter(Boolean).join(' ').toLowerCase());
  return labels.some(x=>/настройки|settings/.test(x))&&labels.some(x=>/начать общение|новый чат|new chat|найти/.test(x));
 }
 function emit(){
  if(stopped)return;
  const folder=cfg.service===1?TelegramUnread.read(document):cfg.service===2?MAXUnread.read(document):null;
  // Telegram can issue Notification events even if the account has no
  // «Новые» folder. Keep the badge unknown rather than using a chat title.
  const hydrated=folder?folder.count!==null||(cfg.service===1&&isReady()):isReady();
  if(!hydrated)firstReadyAt=null;else if(firstReadyAt===null)firstReadyAt=Date.now();
  ready=hydrated&&Date.now()-firstReadyAt>=3000;let meta=MessengerMetadata.title(document.title,cfg.service),source='title';
  if(folder){
   folderFound=folder.count!==null;
   meta={count:folder.count,unit:folder.unit};source='folder';
   if(folder.roots.length!==folderRoots.length||folder.roots.some((root,i)=>root!==folderRoots[i])){
    folderObservers.forEach(observer=>observer.disconnect());folderRoots=folder.roots;
    folderObservers=folderRoots.map(root=>{const observer=new MutationObserver(schedule);observer.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['aria-label','title']});return observer;});
   }
  }
  if(ready&&store){try{meta={count:MessengerMetadata.sum(store.getModelsArray()),unit:'messages'};source='store';}catch{store=null;}}
  const data={kind:'snapshot',count:meta.count,unit:meta.unit,source,ready};
  const key=JSON.stringify(data);if(key!==lastSnapshot){lastSnapshot=key;post(data);}
 }
 function schedule(){if(!reportTimer)reportTimer=setTimeout(()=>{reportTimer=null;emit();},200);}
 const onMessage=message=>{if(MessengerMetadata.incoming(message))signal();schedule();};
 function connectStore(){
  if(cfg.service!==3||store||!ready||typeof window.require!=='function')return;
  try{
   const collections=window.require('WAWebCollections');
   if(typeof collections.Chat?.getModelsArray!=='function'||typeof collections.Chat?.on!=='function')return;
   store=collections.Chat;store.on('change:unreadCount add remove reset',schedule);
   if(typeof collections.Msg?.on==='function'){msgs=collections.Msg;msgs.on('add',onMessage);}
   emit();
  }catch{}
 }
 function check(){emit();connectStore();if((!ready||((cfg.service===1||cfg.service===2)&&!folderFound)||(cfg.service===3&&!store))&&++attempts<300&&!stopped)readyTimer=setTimeout(check,2000);}
 let titleObserver,headObserver;
 function watchTitle(){titleObserver?.disconnect();const title=document.querySelector('title');if(title){titleObserver=new MutationObserver(schedule);titleObserver.observe(title,{subtree:true,characterData:true,childList:true});}}
 function start(){
  watchTitle();if(document.head){headObserver=new MutationObserver(records=>{if(records.some(r=>Array.from(r.addedNodes).some(n=>n.nodeName==='TITLE'))){watchTitle();schedule();}});headObserver.observe(document.head,{childList:true});}
  check();
 }
 const focus=()=>{attempts=0;clearTimeout(readyTimer);check();};
 document.addEventListener('visibilitychange',focus);window.addEventListener('focus',focus);
 window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(readyTimer);clearTimeout(reportTimer);titleObserver?.disconnect();headObserver?.disconnect();folderObservers.forEach(observer=>observer.disconnect());store?.off?.('change:unreadCount add remove reset',schedule);msgs?.off?.('add',onMessage);});
 globalThis.__workSpaceMessenger={setOptions(next){permission=next.permission;enabled=next.enabled;focus();}};
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
