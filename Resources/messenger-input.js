// Runs in an isolated content world before the web client's keyboard listeners.
(()=>{
 const host=location.hostname;
 const selectors={
  'web.telegram.org':'.input-message-input[contenteditable="true"],#MiddleColumn [contenteditable="true"][role="textbox"],.modal-dialog textarea',
  'web.max.ru':'[contenteditable="true"][role="textbox"],[contenteditable="true"][data-placeholder],textarea:not([type="search"])',
  'web.whatsapp.com':'footer [contenteditable="true"][role="textbox"],[contenteditable="true"][data-lexical-editor="true"][role="textbox"]'
 };
 const selector=selectors[host];if(!selector)return;
 window.addEventListener('keydown',event=>{
  if(!event.isTrusted||event.key!=='Enter'||!event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||event.isComposing||event.repeat)return;
  const editor=event.target instanceof Element?event.target.closest(selector):null;
  if(!editor||editor.closest('[role="search"],header,[data-testid="chat-list-search"]')||editor.getAttribute('aria-label')?.match(/поиск|search/i))return;
  event.preventDefault();event.stopImmediatePropagation();
  if(editor instanceof HTMLTextAreaElement){
   editor.setRangeText('\n',editor.selectionStart,editor.selectionEnd,'end');editor.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertLineBreak',data:null}));
  }else{
   // Let WebKit produce a real editable transaction (including beforeinput/input and undo).
   document.execCommand('insertLineBreak',false);
  }
 },true);
})();
