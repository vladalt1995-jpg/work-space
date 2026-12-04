// Narrow navigation adapter in the WhatsApp page world. No workspace bridge,
// message access, outgoing messages, contact changes or third-party library injection.
const target=new URL(destination);
const phone=target.searchParams.get('phone');
if(target.origin!=='https://web.whatsapp.com'||target.pathname!=='/send'||!phone||!/^[1-9][0-9]{6,14}$/.test(phone)||target.searchParams.size!==1||target.hash)return {opened:false,reason:'destination'};
globalThis.workSpaceWhatsAppRouteToken=token;
const current=()=>globalThis.workSpaceWhatsAppRouteToken===token;
const serial=id=>typeof id==='string'?id:id?._serialized||id?.$1||id?.toString?.();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded(promise){
 let timer;
 try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Navigation timeout')),10000);})]);}
 finally{clearTimeout(timer);}
}
try{
 if(typeof window.require!=='function')return {opened:false,reason:'not_ready'};
 const widFactory=window.require('WAWebWidFactory');
 const store=window.require('WAWebCollections')?.Chat;
 const command=window.require('WAWebCmd')?.Cmd;
 if(typeof widFactory?.createWid!=='function'||typeof store?.get!=='function'||typeof command?.openChatBottom!=='function')return {opened:false,reason:'unsupported'};
 const wid=widFactory.createWid(phone+'@c.us');
 let chat=store.get(wid);
 if(!chat){
  const finder=window.require('WAWebFindChatAction');
  if(typeof finder?.findOrCreateLatestChat!=='function')return {opened:false,reason:'unsupported'};
  const found=await bounded(finder.findOrCreateLatestChat(wid,'createChat'));
  if(!current())return {cancelled:true};
  if(found?.chat?.id)chat=store.get(found.chat.id);
 }
 if(!current())return {cancelled:true};
 if(!chat?.id)return {opened:false,reason:'not_found'};
 // PN chats must match exactly; LID chats are accepted only from WhatsApp's own
 // phone-to-chat resolver, never a name match or a guessed LID.
 const id=serial(chat.id);
 if(!id||(!id.endsWith('@lid')&&id!==phone+'@c.us'))return {opened:false,reason:'identity'};
 if(chat.active===true)return {opened:true,reused:true};
 await bounded(command.openChatBottom({chat,chatEntryPoint:'Chatlist'}));
 for(let attempt=0;attempt<30;attempt++){
  if(!current())return {cancelled:true};
  if(chat.active===true)return {opened:true,reused:false};
  await wait(100);
 }
 return {opened:false,reason:'not_active'};
}catch{
 return current()?{opened:false,reason:'unavailable'}:{cancelled:true};
}
