// Isolated-world drag adapter. Only an actual drag can reach the native file bridge.
(()=>{
 const allowed=['web.telegram.org','web.max.ru','web.whatsapp.com'];if(!allowed.includes(location.hostname))return;
 const send=value=>window.webkit.messageHandlers.messengerFiles.postMessage(value);
 const viewer='[role="dialog"],#MediaViewer,.MediaViewer,.media-viewer,[data-testid="media-viewer"]';
 window.addEventListener('dragstart',event=>{
  if(!event.isTrusted||!(event.target instanceof Element))return;
  const anchor=event.target.closest('a[download][href]');
  const image=event.target.closest('img');
  let items=[];
  if(anchor){
   const selected=anchor.closest('[aria-selected="true"],[data-selected="true"]');
   const anchors=selected?[...document.querySelectorAll('[aria-selected="true"] a[download][href],[data-selected="true"] a[download][href],a[download][aria-selected="true"]')]:[anchor];
   items=anchors.slice(0,20).map(a=>({url:a.href,name:a.download||a.textContent.trim()||'Вложение'}));
  }else{
   const value=event.dataTransfer?.getData('DownloadURL')||'';
   const match=value.match(/^([^:]+):([^:]+):(https?:.*|blob:.*)$/);
   if(match)items=[{url:match[3],name:match[2]}];
  }
  if(items.length){event.preventDefault();send({kind:'drag',items});return;}
  // Export the actual loaded image URL. Viewer class names vary across messenger releases.
  if(image&&/^(blob:|https:)/.test(image.currentSrc||image.src)){
   event.preventDefault();const url=image.currentSrc||image.src;
   fetch(url,{method:'HEAD',credentials:'same-origin'}).then(response=>{
    const mime=(response.headers.get('Content-Type')||'').split(';')[0].toLowerCase();
    const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif','image/heic':'heic','image/avif':'avif'})[mime];
    if(!response.ok||!ext)throw Error('Unknown image');
    send({kind:'drag',items:[{url,name:'Фото.'+ext}]});
   }).catch(()=>send({kind:'unsupported'}));return;
  }
  // Unknown formats retain WebKit's native drag instead of cancelling the user's gesture.
 },false);
})();
