/* Service counter semantics are retained: MAX reports chats, not message totals. */
const MessengerMetadata=(()=>{
 function title(value,service){
  const text=String(value||'').replace(/[\u00a0\u202f]/g,' ').trim();
  const prefix=text.match(/^\(([\d ,]+)\)\s*/);
  const max=text.match(/^(\d[\d ,]*)\s+(?:непрочитан\S*\s+чат|unread\s+chat)/i);
  const match=service===2?max||prefix:prefix;
  if(match){const n=Number(match[1].replace(/[ ,]/g,''));return Number.isSafeInteger(n)?{count:Math.min(n,999999),unit:service===2?'chats':'items'}:{count:null,unit:'items'};}
  const base=service===1?/^(?:Telegram|Saved Messages)(?:\s*Web)?$/i:service===2?/^MAX$/i:/^WhatsApp(?: Business)?$/i;
  return {count:base.test(text)?0:null,unit:service===2?'chats':'items'};
 }
 function sum(rows){let count=0;for(const row of rows){const n=Number(row.unreadCount);if(Number.isFinite(n))count+=n<0?1:Math.floor(n);}return Math.max(0,Math.min(count,999999));}
 function incoming(message){return message?.isNewMsg===true&&message.id?.fromMe===false&&!message.isStatusV3&&message.isNotification!==true&&!['gp2','notification_template','e2e_notification','ciphertext'].includes(message.type);}
 return {title,sum,incoming};
})();
