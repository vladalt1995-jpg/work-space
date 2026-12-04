/* Read only folder-navigation metadata, never chats, message bodies or account data. */
const TelegramUnread=(()=>{
 const normalize=text=>String(text||'').replace(/[\u200b-\u200f\ufeff]/g,'').replace(/\s+/g,' ').trim().toLocaleLowerCase('ru');
 function badge(text){
  const cleaned=String(text||'').replace(/[\s,\u00a0\u202f]/g,'');
  if(!/^\d+$/.test(cleaned))return null;
  const count=Number(cleaned);return Number.isSafeInteger(count)?Math.min(count,999999):null;
 }
 let discoveredSidebar;
 function findSidebar(document){
  if(discoveredSidebar?.isConnected&&discoveredSidebar.ownerDocument===document)return discoveredSidebar;
  // Some deployed builds minify every CSS class. Locate only labels in the
  // narrow, left navigation rail, excluding the wider chat/message panels.
  for(const node of document.querySelectorAll('span,div,button')){
   const box=node.getBoundingClientRect();
   if(box.width<=0||box.left<0||box.right>150||box.height>80)continue;
   if(normalize(node.textContent)!=='новые')continue;
   for(let parent=node.parentElement;parent&&parent!==document.body;parent=parent.parentElement){
    const bounds=parent.getBoundingClientRect();if(bounds.width>150)break;
    if(parent.querySelector('svg,i')){discoveredSidebar=parent.parentElement;return discoveredSidebar;}
   }
  }
 }
 function read(document){
  const sidebar=document.getElementById('FoldersSidebar')||document.querySelector('#folder-sidebar,#folders-sidebar,#FoldersColumn,.FoldersSidebar,.folders-sidebar,[class*="FoldersSidebar"]')||Array.from(document.querySelectorAll('[id]')).find(node=>/folder.*(?:sidebar|column)|(?:sidebar|column).*folder/i.test(node.id))||findSidebar(document);
  const left=document.getElementById('LeftColumn');
  const roots=sidebar?[sidebar]:left?Array.from(left.querySelectorAll('.TabList')):[];
  const candidates=sidebar?Array.from(sidebar.querySelectorAll('div,button,a,[role="tab"]')).filter(item=>item.querySelector('svg,i,[class*="icon"],[class*="Icon"]')):roots.flatMap(root=>Array.from(root.querySelectorAll('.Tab')));
  for(const item of candidates.reverse()){
   const copy=item.cloneNode(true);
   copy.querySelectorAll('.badge,[class*="badge"],[class*="Badge"]').forEach(node=>node.remove());
   const title=copy.querySelector('[class*="title"],[class*="Title"]');
   const matches=normalize(title?.textContent??copy.textContent)==='новые'||Array.from(item.querySelectorAll('span,div')).some(node=>normalize(node.textContent)==='новые');
   if(!matches)continue;
   const node=item.querySelector('.badge,[class*="badge"],[class*="Badge"]')||Array.from(item.querySelectorAll('span,div')).find(node=>!node.children.length&&badge(node.textContent)!==null);
   return {count:node?badge(node.textContent):0,unit:'chats',roots};
  }
  return {count:null,unit:'chats',roots};
 }
 return {read,badge};
})();
