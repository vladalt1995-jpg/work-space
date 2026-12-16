// Runs in WebKit's isolated client world. Read only the chat list, never messages.
// Use Telegram's own link handler: its UI store may ignore a bare hash assignment.
globalThis.workSpaceRouteToken=token;
const target=new URL(destination);
const samePage=url=>url.origin===target.origin&&url.pathname===target.pathname&&url.search===target.search&&!url.username&&!url.password;
if(target.origin!=='https://web.telegram.org'||!['/a/','/k/'].includes(target.pathname)||target.search||!/^#(?:-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/.test(target.hash))return {opened:false};
const matches=link=>{
 try{const url=new URL(link.href,location.href);return samePage(url)&&url.hash===target.hash;}catch{return false;}
};
function chatControl(){
 const list=document.getElementById(target.pathname==='/a/'?'LeftColumn':'column-left');
 if(!list)return null;
 // Web A also renders non-anchor ListItem buttons (e.g. community rows).
 if(target.pathname==='/a/'&&/^#-?\d+$/.test(target.hash)){
  // Production strips data-testid; only accept the row's own primary avatar.
  const avatar=list.querySelector(`.Chat > .ListItem-button > .status > .avatar-wrapper > [data-peer-id="${target.hash.slice(1)}"]`);
  const row=avatar?.closest('.ListItem-button');
  if(row)return row.getAttribute('aria-disabled')!=='true'&&(!row.hasAttribute('href')||matches(row))?row:null;
 }
 return Array.from(list.querySelectorAll('a[href]')).find(matches);
}
const deadline=Date.now()+20000;
let clicked=false;
while(globalThis.workSpaceRouteToken===token){
 if(!samePage(new URL(location.href)))return {opened:false};
 if(location.hash===target.hash)return {opened:true};
 if(!clicked){
  const link=chatControl();
  if(link){
   // Telegram desktop opens rows on mousedown; click alone is prevented.
   link.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:0,buttons:1,view:window}));
   link.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true,button:0,buttons:0,view:window}));
   link.click();clicked=true;
  }
 }
 if(Date.now()>=deadline)return {opened:false};
 await new Promise(resolve=>setTimeout(resolve,200));
}
return {cancelled:true};
