/* Only the named folder in MAX's navigation rail; no chat/message content. */
const MAXUnread=(()=>{
 const normalize=value=>String(value||'').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,' ').trim().toLocaleLowerCase('ru');
 const isName=value=>/^новые\s+сообщения(?:\s*(?:[,;:(]|\d|$))/.test(normalize(value));
 let cached;
 function labels(node){return [node.getAttribute('aria-label'),node.getAttribute('title'),node.textContent].filter(Boolean);}
 function named(node){return labels(node).some(isName);}
 function navigation(node){
  if(node.closest('nav,[role="navigation"],aside'))return true;
  const box=node.getBoundingClientRect();return box.width>0&&box.left>=0&&box.right<=220&&box.width<=220;
 }
 function count(node){
  const known=node.querySelector('.badge,[class*="badge"],[class*="Badge"],[class*="counter"],[class*="Counter"],[data-testid*="badge"]');
  if(known)return TelegramUnread.badge(known.textContent);
  for(const text of labels(node)){
   const match=text.match(/(?:непрочитан\S*\s+чат\S*|unread\s+chats?)\s*[:,—-]?\s*(\d[\d\s\u00a0\u202f]*)/i);
   if(match)return TelegramUnread.badge(match[1]);
  }
  const leaves=Array.from(node.querySelectorAll('span,div')).filter(child=>!child.children.length);
  const number=leaves.find(child=>TelegramUnread.badge(child.textContent)!==null);
  if(number)return TelegramUnread.badge(number.textContent);
  for(const text of labels(node)){
   const match=normalize(text).match(/^новые\s+сообщения\s*\(?(\d[\d\s]*)\)?$/);
   if(match)return TelegramUnread.badge(match[1]);
  }
  return 0;
 }
 function read(document){
  if(!cached?.isConnected||cached.ownerDocument!==document||!named(cached))cached=Array.from(document.querySelectorAll('button,[role="button"],[role="tab"]')).find(node=>navigation(node)&&named(node));
  if(!cached)return {count:null,unit:'chats',roots:[]};
  const parent=cached.parentElement;
  const root=cached.closest('nav,[role="navigation"],aside')||(parent&&parent.getBoundingClientRect().width<=240?parent:cached);
  return {count:count(cached),unit:'chats',roots:[root]};
 }
 return {read};
})();
