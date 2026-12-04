const check=(ok,message)=>{if(!ok)throw Error(message)};
for(let i=0;i<100&&(!nativeReady||S.desktopSchemaVersion!==2);i++)await new Promise(r=>setTimeout(r,30));
check(nativeReady,'workspace failed to initialize');check(S.desktopSchemaVersion===2,'schema migration');check(S.unknown.must==='remain','unknown field lost');
check(JSON.stringify(CandidateContact.numbers('8 (999) 123-45-67; +44 7700 900123; 79991234567'))===JSON.stringify(['+79991234567','+447700900123']),'phone parsing/deduplication');
check(!CandidateContact.numbers('123; javascript:alert(1); +0000000').length,'invalid phone accepted');
window.alert=message=>{window.lastTestAlert=message;};
openCard('c-test');check(document.querySelectorAll('[data-candidate-contact] button').length===2,'candidate contact buttons missing');check(document.querySelector('#cdlg input[data-k="inn"]').value==='123456789012','candidate INN not visible');check(!document.querySelector('#cdlg [data-eye]'),'candidate reveal buttons');document.querySelector('#cdlg').close();
openStaff('s-test');check(document.querySelector('#sdlg input[data-k="snils"]').value==='123-456-789 00','staff SNILS not visible');check(!document.querySelector('#sdlg [data-eye]'),'staff reveal buttons');document.querySelector('#sdlg').close();

window.confirm=()=>true;
const archiveCandidate=S.cands.find(c=>c.id==='c-test'),archiveStaff=S.staff.find(c=>c.id==='s-test');
const originalCandidateStatus=archiveCandidate.status,originalStaffStatus=archiveStaff.status;
openCard('c-test');document.querySelector('#cdlg [data-record-archive]').click();await new Promise(r=>setTimeout(r,100));
check(isArch(archiveCandidate)&&archiveCandidate.status===originalCandidateStatus,'candidate archive changed stage');
openCard('c-test');document.querySelector('#cdlg [data-record-archive]').click();await new Promise(r=>setTimeout(r,100));check(!isArch(archiveCandidate),'candidate restore failed');
const phoneBefore=archiveCandidate.phone||'',chatsBefore=JSON.stringify(archiveCandidate.desktopChats||{});
setStatus(archiveCandidate,'Отказ');
check(isArch(archiveCandidate)&&archiveCandidate.status==='Отказ'&&(archiveCandidate.phone||'')===phoneBefore&&JSON.stringify(archiveCandidate.desktopChats||{})===chatsBefore,'refusal changed the card, phone, or chat');
openTab('cands');fC.q='';fC.stat='';fC.arch=false;refresh();
check(!document.querySelector('#app [data-open="c-test"]'),'refused candidate stayed in the working list');
fC.arch=true;refresh();
const archivedOpener=document.querySelector('#app [data-open="c-test"]');
check(archivedOpener,'archive did not list the refused candidate');
archivedOpener.click();
check(document.querySelector('#cdlg').open,'archive did not open the card');
check(![...document.querySelectorAll('#cdlg h2')].some(node=>['Документы для трудового договора','Готовность к выходу','Файлы'].includes(node.textContent.trim())),'removed block is on the archived card');
check(!JSON.stringify(archiveCandidate.events||[]).includes(phoneBefore)||phoneBefore==='','phone was copied into the card history');
setStatus(archiveCandidate,originalCandidateStatus);fC.arch=false;document.querySelector('#cdlg').close();
check(!isArch(archiveCandidate),'changing the refusal status did not return the candidate');
openStaff('s-test');document.querySelector('#sdlg [data-record-archive]').click();await new Promise(r=>setTimeout(r,100));check(RecordArchive.manual(archiveStaff)&&archiveStaff.status===originalStaffStatus,'staff archive changed employment');
openTab('staff');fSt.stat='Архив';refresh();check(document.querySelector('[data-sfst="Архив"]'),'staff archive filter missing');check(document.querySelector('#app').textContent.includes('Тест штат'),'archived employee missing');
openStaff('s-test');document.querySelector('#sdlg [data-record-archive]').click();await new Promise(r=>setTimeout(r,100));check(!RecordArchive.manual(archiveStaff),'staff restore failed');fSt.stat='Работает';
openTab('settings');await new Promise(r=>setTimeout(r,40));
const config=JSON.parse(document.querySelector('#cloud-config').value);check(config.projectId==='work-space-c0455'&&config.apiKey.length>20,'default Firebase config missing');check(document.querySelector('#cloud-workspace').value==='team','default workspace');check(document.querySelector('[data-update="check"]'),'update control missing');
check(!document.querySelector('[data-ai-open]'),'Retired AI settings remain');
check(typeof window.toggleAssistantChat==='undefined','Retired AI chat remains');
openCard('c-test');check(!document.querySelector('#cdlg [data-open-assistant]'),'Retired candidate AI remains');document.querySelector('#cdlg').close();
openStaff('s-test');check(!document.querySelector('#sdlg [data-open-assistant]'),'Retired staff AI remains');document.querySelector('#sdlg').close();
openTab('scripts');
const canvas=document.createElement('canvas');canvas.width=4;canvas.height=4;const context=canvas.getContext('2d');context.fillStyle='#f00';context.fillRect(0,0,4,4);
const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));const file=new File([blob],'test.png',{type:'image/png'});
const dt=new DataTransfer();dt.items.add(file);const input=document.querySelector('#phf');input.files=dt.files;phTarget=null;
await input.onchange({target:input});check(S.media.length===1,'library import failed');check(input.files.length===0,'file input not cleared');check(await window.nativeFlush(),'save not acknowledged');
const id=S.media[0].id;openScript('script-test');
const dt2=new DataTransfer();dt2.items.add(file);input.files=dt2.files;phTarget='script-test';await input.onchange({target:input});
check(S.scripts.find(s=>s.id==='script-test').photos.includes(id),'script attachment lost');check(S.media.length===1,'duplicate image created');
const before=JSON.stringify(S.media);const bad=new DataTransfer();bad.items.add(new File(['broken'],'bad.png',{type:'image/png'}));input.files=bad.files;await input.onchange({target:input});check(JSON.stringify(S.media)===before,'bad file changed library');check(!!window.lastTestAlert,'bad file not reported');
check(!nativeMediaPending,'import pending not released');check(await window.nativeFlush(),'final flush failed');
let animations=0;const originalMatch=window.matchMedia;window.matchMedia=()=>({matches:true});Motion.show({animate(){animations++;}});window.matchMedia=originalMatch;check(animations===0,'reduced motion not respected');
// Business UI scenarios use only this synthetic nonpersistent profile.
check(!STAGES.includes(LOST)&&STAGES.includes('Стажировка')&&isOpen({status:'Недозвон'}),'stage semantics');
check(stOpts(LOST).includes(LOST),'legacy stage not accessible');
document.querySelectorAll('dialog[open]').forEach(d=>d.close());openCard('c-test');
check(document.querySelector('.internship-card'),'internship section missing');
internshipForm(S.cands[0]);let dialog=[...document.querySelectorAll('dialog[open]')].at(-1);dialog.querySelector('[name=day]').value='2026-11-03';
await dialog.querySelector('form').onsubmit({preventDefault(){},target:dialog.querySelector('form')});
check(S.cands[0].status==='Стажировка'&&S.cands[0].desktopInternships.length===1,'schedule form failed');
check(InternshipModel.analytics(S.cands).attended===0,'scheduled became attended');
document.querySelectorAll('dialog[open]').forEach(d=>d.close());
openTab('stats');check(document.querySelector('#app').textContent.includes('Стажировки ·'),'internship analytics missing');
openTab('settings');check(document.querySelector('[data-motion-effect]'),'motion settings missing');
Motion.apply({effect:'none',speed:'fast'});Motion.show({animate(){throw Error('none animates')}});check(document.documentElement.dataset.motion==='none','motion preference not applied');
S.staff[0].status='Работает';S.staff[0].contract='Нет';contractPreview();dialog=[...document.querySelectorAll('dialog[open]')].at(-1);await dialog.querySelector('form').onsubmit({preventDefault(){}});
check(S.workTasks.filter(t=>t.autoContract).length===2,'contract preview enable failed');
openStaff('s-test');check(document.querySelectorAll('#sdlg [data-taskdone]').length===2,'staff task links missing');document.querySelector('#sdlg').close();openTab('tasks');check(document.querySelector('[data-native-staff="s-test"]'),'staff tasks missing in task centre');
check(await window.nativeFlush(),'business save failed');
// Older imported/shared snapshots must acquire the new schema before any write.
S.desktopSchemaVersion=1;save();check(await window.nativeFlush(),'older import flush');check(S.desktopSchemaVersion===2,'schema downgraded after import');
const legacy={...S.cands[0],id:'legacy',status:LOST};S.cands.push(legacy);check(board(S.cands).includes(LOST+' (история)')&&!board(S.cands).includes('data-col="'+LOST+'"'),'legacy board must remain visible without accepting new drops');
openTab('settings');check(document.querySelector('#sync-journal'),'sync journal missing');


const intakeCandidate=S.cands[0];setStatus(intakeCandidate,'Взять в работу');
check(taskList().filter(t=>t.candId===intakeCandidate.id&&t.intakeReminder).length===1,'Intake reminder missing');
setStatus(intakeCandidate,'Взять в работу');check(taskList().filter(t=>t.candId===intakeCandidate.id&&t.intakeReminder).length===1,'Duplicate intake reminder');
check(FLOW.includes('Взять в работу')&&Number.isFinite(Date.parse(taskList().find(t=>t.intakeReminder).when)),'Intake stage/time invalid');
const eightPhotoIDs=[];for(let i=0;i<8;i++){const id='legacy-copy-'+i;eightPhotoIDs.push(id);S.media.push({id,name:'Фото '+i,data:canvas.toDataURL('image/png'),w:2,h:2});}
await copyPhotos({photos:eightPhotoIDs});const eightCopied=await nativeBridge('fileTestLastAction');check(eightCopied.records.length===8&&eightCopied.records.every(x=>x.sha256&&x.name.endsWith('.png')),'Eight legacy photos were not copied separately');
S.media=S.media.filter(x=>!eightPhotoIDs.includes(x.id));
// New drag/drop path writes exact originals through the real native encrypted file store.
openTab('scripts');const filePDF=new File(['%PDF-1.7\nfile transfer test\n'],'Документ.pdf',{type:'application/pdf'});
const originalMediaCount=S.media.length;await importDroppedFiles([filePDF],{kind:'library'});
const documentMedia=S.media.at(-1);check(S.media.length===originalMediaCount+1&&documentMedia.file?.name==='Документ.pdf','Document library import failed');
check(documentMedia.file.bytes===filePDF.size&&documentMedia.kind==='document','Original metadata lost');
const scriptRecord=S.scripts.find(x=>x.id==='script-test');await importDroppedFiles([filePDF],{kind:'script',id:scriptRecord.id});check(S.media.length===originalMediaCount+1&&scriptRecord.photos.includes(documentMedia.id),'Deduplication/script attachment failed');$('#scdlg').close();
await importDroppedFiles([filePDF],{kind:'staff',id:'s-test'});check(S.staff[0].desktopAttachments[0].sha256===documentMedia.file.sha256,'Staff file link failed');$('#sdlg').close();
const beforeBadImport=JSON.stringify(S.media);try{await importDroppedFiles([new File(['bad'],'invalid.pdf',{type:'application/pdf'})],{kind:'library'});throw Error('Invalid PDF accepted');}catch(error){check(!error.message.includes('Invalid PDF accepted'),'Invalid PDF not rejected');}check(JSON.stringify(S.media)===beforeBadImport,'Invalid drop changed existing attachments');
const transferFiles=new DataTransfer();transferFiles.items.add(filePDF);document.body.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transferFiles}));if(fileImportPending)await fileImportPending;check(!fileImportBusy,'Drop stayed busy');
await nativeFilesArrived([{...documentMedia,...documentMedia.file,originalBytes:documentMedia.file.bytes}]);check(!fileImportBusy,'Native promised file delivery stayed busy');
openTab('scripts');await new Promise(r=>setTimeout(r,20));check(document.querySelector('[data-file-media="'+documentMedia.id+'"]')?.draggable,'Outgoing drag target missing');
await fileAction('fileClipboard',[documentMedia.file]);const copied=await nativeBridge('fileTestLastAction');check(copied.records[0].sha256===documentMedia.file.sha256&&!copied.records[0].data,'Export passed a preview instead of the original');
Motion.apply({effect:'none',speed:'normal'});check(await window.nativeFlush(),'New file links not durably saved');
// 1.3.1 uses the real adapter with exactly the existing navigation routes.
check(TABS.map(x=>x[0]).join(',')==='today,tasks,sheets,cands,scripts,staff,stats,fot,leads,settings','Unexpected sections added');
check(!VIEWS.library&&!VIEWS.documents,'Preview-only routes leaked into shipping app');
for(const section of TABS.map(x=>x[0])){openTab(section);check($('#app').textContent.trim(),'Empty section '+section);}
openTab('scripts');check(document.querySelector('.glass-inline-library [data-addph]'),'Library missing from scripts');
openCard('c-test');for(const field of ['phone','inn','snils','project','contract','messengerContact','jumpNo','kugoNo'])check($('#cdlg [data-k="'+field+'"]'),'Card field lost: '+field);check($('#cdlg [data-chat-edit]'),'Real chat binding action removed');check(!$('#cdlg [data-contract-documents]'),'contract document block remains');check(![...document.querySelectorAll('#cdlg h2')].some(node=>['Документы для трудового договора','Готовность к выходу','Файлы'].includes(node.textContent.trim())),'removed card block remains');check($('#cdlg [data-candidate-contact]')&&$('#cdlg [data-record-archive]')&&$('#cdlg select'),'status, call, or archive missing');check(getComputedStyle($('#cdlg .glass-profile-nav')).flexDirection==='row','Card navigation should remain compact');$('#cdlg').close();
openStaff('s-test');check(![...document.querySelectorAll('#sdlg h2')].some(node=>['Документы для трудового договора','Готовность к выходу','Файлы'].includes(node.textContent.trim())),'removed employee block remains');check($('#sdlg [data-candidate-contact]'),'employee call missing');$('#sdlg').close();
const fotBefore=S.fot.map(row=>JSON.stringify(row));
S.fot.push({id:'fot-a',project:'Склад А',from:'2026-03-02',to:'2026-03-08',fact:100},{id:'fot-b',project:'Склад Б',from:'2026-03-02',to:'2026-03-08',fact:40},{id:'fot-c',project:'Склад А',from:'2026-04-06',to:'2026-04-12',fact:10});
fFot.ym='';fFot.proj='';fFot.cm='f';openTab('fot');refresh();
check(!document.querySelector('#onec-paste')&&!document.querySelector('#onec-search'),'1C payout UI remains');
const periodHeads=[...document.querySelectorAll('#app tr')].filter(row=>row.textContent.includes('Итого за период'));
check(periodHeads.length>=1,'period totals missing');
check(periodHeads.every(row=>row.nextElementSibling?.hidden),'period projects are open by default');
periodHeads[0].querySelector('[data-period-toggle]').click();
check(!periodHeads[0].nextElementSibling.hidden&&periodHeads[0].nextElementSibling.querySelector('input.w')&&periodHeads[0].nextElementSibling.querySelector('[data-del]'),'period edit or delete disappeared');
const chartMode=document.querySelector('#fchart-mode');
check(chartMode&&chartMode.value==='period','period chart is not the default');
const factsBefore=S.fot.map(row=>row.fact);
chartMode.value='month';chartMode.dispatchEvent(new Event('change'));
check(S.fot.every((row,index)=>row.fact===factsBefore[index]),'month chart wrote payroll amounts');
check(document.querySelector('#app svg[aria-label="График ФОТ по месяцам"]'),'month chart missing');
S.fot=S.fot.filter(row=>!['fot-a','fot-b','fot-c'].includes(row.id));
check(S.fot.map(row=>JSON.stringify(row)).join('\n')===fotBefore.join('\n'),'payroll rows were rewritten');
fotUiState.chart='period';fotUiState.periods={};fFot.cm='f';refresh();
openTab('settings');await new Promise(r=>setTimeout(r,40));document.querySelector('[data-settings-category="cloud"]').click();check(document.querySelector('#cloud-config')?.value.includes('work-space-c0455'),'Firebase configuration lost');document.querySelector('[data-settings-category="all"]').click();
Motion.apply({effect:'slide',speed:'fast'});await GlassNavigation.go('tasks');check(tab==='tasks','Smooth navigation failed');$('#nav [data-t="cands"]').click();$('#nav [data-t="fot"]').click();await GlassNavigation.go('fot');check(tab==='fot'&&!GlassNavigation.busy,'Rapid click cancellation failed');
const cancelled=GlassNavigation.go('staff');openTab('scripts');await cancelled;check(tab==='scripts','Stale transition replaced current section');
const disabled=GlassNavigation.go('tasks');Motion.apply({effect:'none',speed:'fast'});await disabled;check(tab==='tasks'&&!GlassNavigation.busy,'Disabling animations failed');check(!document.documentElement.classList.contains('glass-changing'),'Transition state stuck');
check(await window.nativeFlush(),'Final shipping flush failed');
openTab('cands');document.documentElement.dataset.pal='light';check(getComputedStyle(document.querySelector('select.pill')).backgroundRepeat==='no-repeat','Repeated select arrows');document.documentElement.dataset.pal='amber';check(getComputedStyle(document.querySelector('.card')).backdropFilter!=='none','Missing glass blur');
// A real refresh between press and release must not replace the clicked button.
for(const speed of ['slow','normal','fast'])for(const effect of ['reference','none']){
 Motion.apply({effect,speed});
 for(const [route] of TABS){
  const button=$('#nav [data-t="'+route+'"]'),icon=button.querySelector('svg'),label=button.querySelector('span');
  button.dispatchEvent(new MouseEvent('mousedown',{bubbles:true}));refresh();
  check(button.isConnected&&button===$('#nav [data-t="'+route+'"]'),'Refresh detached pressed navigation button');
  check(icon===button.querySelector('svg')&&label===button.querySelector('span'),'Refresh replaced clickable icon/label');
  button.dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));(label||button).click();
  check(tab===route&&$('#app').dataset.screen===route,'Single click did not open '+route+' at '+speed+'/'+effect);
  check(button.getAttribute('aria-current')==='page','Selected navigation not updated synchronously');
  refresh();check(tab===route&&!GlassNavigation.busy,'Background refresh cancelled requested route');
 }
}
Motion.apply({effect:'slide',speed:'slow'});
$('#nav [data-t="staff"]').click();check(tab==='staff','First fast click ignored');
$('#nav [data-t="fot"]').click();check(tab==='fot','Second fast click ignored');
$('#nav [data-t="cands"]').click();check(tab==='cands','Third fast click ignored');
await GlassNavigation.go('cands');check(tab==='cands'&&!GlassNavigation.busy,'Animation restored stale route');
// Compare the shipping effects against the READ-ONLY work-platform stylesheet,
// rendered independently in a shadow tree so application overrides cannot reach it.
Motion.apply({effect:'reference',speed:'normal'});
const motionMarkup=`<main class="anim"><section data-ref="page" style="--i:2">Page</section><section><nav><button class="on">Navigation</button></nav><button class="b">Primary</button><button class="g">Secondary</button><input><select><option>Option</option></select><button class="fc">Filter</button><button class="chipb">Chip</button><button class="step">Stage</button><button class="nm">Name</button><button class="pw">Palette</button><div class="sh"><a class="open">Sheet</a></div><div class="col"><div class="kc">Candidate</div></div><table><thead><tr><th class="sortable">Sort</th></tr></thead></table><div class="lkb shake">Password</div><div id="utoast" class="show"><i></i></div><div class="bar"><i></i></div><div class="sbt"><i></i></div><svg class="spk"><path></path></svg><svg><circle class="seg"></circle><path class="ln"></path><path class="ar"></path><circle class="dt"></circle><circle class="pl"></circle></svg><div id="toast"></div><div id="tip"></div></section><dialog class="cdlg" open>Dialog</dialog></main>`;
const shippingFixture=document.createElement('div'),referenceFixture=document.createElement('div');
for(const host of [shippingFixture,referenceFixture]){host.style.cssText='position:absolute;left:-10000px;top:0;width:1200px;';document.body.append(host);}
shippingFixture.innerHTML=motionMarkup;const referenceRoot=referenceFixture.attachShadow({mode:'open'});
referenceRoot.innerHTML='<style>'+referenceMotionCSS+'</style>'+motionMarkup;
const selectors=['[data-ref="page"]','nav button','button.b','button.g','.nm','.pw','.sh','.sh a.open','.col','.kc','th.sortable','.lkb.shake','#utoast','#utoast i','input','select','.fc','.chipb','.step','.bar i','.sbt i','.spk path','.seg','.ln','.ar','.dt','.pl','#toast','#tip','dialog'];
const timingKeys=['animationName','animationDuration','animationDelay','animationTimingFunction','animationFillMode','animationIterationCount','transitionProperty','transitionDuration','transitionTimingFunction','transitionDelay'];
const readTimings=(root,selector,pseudo=null)=>{const style=getComputedStyle(root.querySelector(selector),pseudo);return Object.fromEntries(timingKeys.map(key=>[key,style[key]]));};
await new Promise(r=>setTimeout(r,30));
for(const selector of selectors)for(const pseudo of [null,...(selector==='nav button'?['::before']:[])]){
 const actual=readTimings(shippingFixture,selector,pseudo),expected=readTimings(referenceRoot,selector,pseudo);
 for(const key of timingKeys)check(actual[key]===expected[key],'Reference mismatch '+selector+' '+(pseudo||'')+' '+key+': '+actual[key]+' vs '+expected[key]);
}
const baseline=selectors.map(selector=>readTimings(shippingFixture,selector));
Motion.apply({effect:'reference',speed:'slow'});await new Promise(r=>setTimeout(r,30));
selectors.forEach((selector,i)=>{const slow=readTimings(shippingFixture,selector);for(const key of ['animationDuration','animationDelay','transitionDuration','transitionDelay']){const normal=baseline[i][key].split(',').map(parseFloat),values=slow[key].split(',').map(parseFloat);check(normal.every((n,j)=>Math.abs(values[j]-n*(selector==='#utoast i'?1:2))<.00001),'Slow timing is not doubled: '+selector+' '+key);}});
check(Motion.durationFor(800)===1600,'Numeric counter speed ratio');
Motion.apply({effect:'none',speed:'slow'});check(getComputedStyle(shippingFixture.querySelector('.ln')).strokeDashoffset==='0px','Disabled chart line invisible');check(getComputedStyle(shippingFixture.querySelector('.dt')).opacity==='1','Disabled chart point invisible');
shippingFixture.remove();referenceFixture.remove();
check(getComputedStyle($('#nav button')).transitionDuration==='0s','Disabled CSS transitions remain active');
return 'PASS: actual WebKit startup, additive schema and older-import guard, historical board, internship form and analytics, contract preview/enable and staff tasks, motion and sync journal, default Firebase/update controls, native media imports and failure retention; shipping glass layout, nine unchanged sections, inline library, live-bridge controls, settings filters, immediate single-click navigation and exact source-reference animation/timing comparison';
