// Runs in WebKit's isolated client world. Reads only route links, never messages.
// Use Telegram's own link handler: its UI store may ignore a bare hash assignment.
globalThis.workSpaceRouteToken=token;
const target=new URL(destination);
const here=new URL(location.href);
if(here.origin===target.origin&&here.pathname===target.pathname&&here.hash&&here.hash===target.hash)return {opened:true};
const deadline=Date.now()+20000;
let clicked=false;
while(globalThis.workSpaceRouteToken===token){
 if(clicked&&location.hash===target.hash)return {opened:true};
 if(!clicked){
  const link=Array.from(document.links).find(link=>{
   try{const url=new URL(link.href,location.href);return url.origin===target.origin&&url.pathname===target.pathname&&url.hash===target.hash;}catch{return false;}
  });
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
