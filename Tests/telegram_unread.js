const assert=(value,label)=>{if(!value)throw Error(label)};
const folder=(name,count)=>`<div class="Folder_folder__HASH"><div class="Folder_icon__HASH">${count==null?'':`<span class="Folder_badge__HASH">${count}</span>`}</div><span class="Folder_inner__HASH"><div class="Folder_title__HASH">${name}</div></span></div>`;
const vertical=(name,count)=>`<div id="LeftColumn"></div><div id="FoldersSidebar"><div class="tabs custom-scroll">${folder('Все',120)}${folder(name,count)}</div></div>`;
const parse=html=>new DOMParser().parseFromString(html,'text/html');
assert(TelegramUnread.read(parse('<aside id="folder-sidebar"><div class="hashed-row"><svg></svg><span class="badge">7</span><span>Новые</span></div></aside>')).count===7,'alternate sidebar classes');
assert(TelegramUnread.read(parse(vertical('Новые',5))).count===5,'exact requested sidebar folder');
assert(TelegramUnread.read(parse(vertical('Новые',null))).count===0,'missing badge is zero');
assert(TelegramUnread.read(parse(vertical('Новые группы',5))).count===null,'no partial folder matches');
assert(TelegramUnread.read(parse('<div id="LeftColumn"><div class="TabList"><div class="Tab"><span class="Tab_inner">Новые<span class="badge">12</span></span></div></div></div>')).count===12,'horizontal folders');
const horizontal=`<div id="LeftColumn"><div class="ChatFolders"><div class="TabList">
 <div data-file-hover-open="true">Все<span>20</span></div>
 <div data-file-hover-open="true"><span>📥</span>Новые<span class="xYz">9</span></div>
 <div aria-hidden="true"><div data-file-hover-open="true">Новые<span>99</span></div></div>
</div></div></div>`;
assert(TelegramUnread.read(parse(horizontal)).count===9,'hashed Web A tabs, ignore duplicate indicator');
const emojiFolder='<div id="FoldersSidebar"><div class="custom-scroll"><div data-file-hover-open="true"><div>🗂<span>4</span></div><span><div>Новые</div></span></div></div></div>';
assert(TelegramUnread.read(parse(emojiFolder)).count===4,'Web A sidebar with emoji and no icon class');
assert(TelegramUnread.read(parse('<div id="LeftColumn">Новые<span class="badge">55</span></div>')).count===null,'chat content is never a folder');
assert(TelegramUnread.badge('1 234')===1234,'formatted count');assert(TelegramUnread.badge('99+')===null,'unknown counts not guessed');
document.body.innerHTML='<div style="width:90px"><div><svg width="14" height="14"></svg><span class="minified-counter">8</span><div>Новые</div></div></div>';
assert(TelegramUnread.read(document).count===8,'minified deployed rail fallback and unlabelled counter');
document.body.innerHTML=vertical('Новые',5);
const events=[];window.webkit={messageHandlers:{messengerEvents:{postMessage:data=>events.push(data)}}};
let timeOffset=0;const originalNow=Date.now;Date.now=()=>originalNow()+timeOffset;
if(!crypto.randomUUID)crypto.randomUUID=()=>'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const workSpaceMessengerConfig={service:1,enabled:true,permission:'granted'};
// Run the production observer in the same lexical scope as its production helpers.
eval(observerSource);
timeOffset=4000;window.__workSpaceMessenger.setOptions({enabled:true,permission:'granted'});
assert(events.at(-1).source==='folder'&&events.at(-1).count===5&&events.at(-1).ready,'folder is authoritative while title is Telegram');
const delay=()=>new Promise(resolve=>setTimeout(resolve,350));
const badges=document.querySelectorAll('#FoldersSidebar [class*="badge"]');badges[1].textContent='6';await delay();assert(events.at(-1).count===6,'background increase event');
badges[1].textContent='5';await delay();assert(events.at(-1).count===5,'read decrease event');
badges[1].remove();await delay();assert(events.at(-1).count===0,'all read zero event');
const before=events.length;document.getElementById('LeftColumn').textContent='private chat text new incoming';await delay();assert(events.length===before,'no full chat-list observation');
assert(!JSON.stringify(events).includes('private'),'no message content crosses bridge');
window.dispatchEvent(new Event('pagehide'));Date.now=originalNow;
return 'PASS: real WebKit DOM, exact Новые folder, vertical/horizontal layouts, absent vs zero, live 5→6→5→0 mutations without focus/title change, privacy';
