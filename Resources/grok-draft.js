/* Local Telegram draft. Substitutions stay on this Mac. Status changes never call this. */
function rejectPrivateFields(text, candidate) {
  const digits = String(text || '').replace(/\D/g, '');
  const phone = String(candidate.phone || '').replace(/\D/g, '');
  const inn = String(candidate.inn || '').replace(/\D/g, '');
  const snils = String(candidate.snils || '').replace(/\D/g, '');
  const fot = candidate.fot == null ? '' : String(candidate.fot);
  if (phone.length >= 7 && digits.includes(phone)) throw Error('Телефон не включается в сообщение и никуда не отправляется.');
  if (inn.length >= 10 && digits.includes(inn)) throw Error('ИНН не включается в сообщение и никуда не отправляется.');
  if (snils.length >= 11 && digits.includes(snils)) throw Error('СНИЛС не включается в сообщение и никуда не отправляется.');
  if (/^\d{3,}$/.test(fot) && digits.includes(fot)) throw Error('ФОТ не включается в сообщение и никуда не отправляется.');
}
function localTelegramText(script, candidate, overrides) {
  if (!script || typeof script.text !== 'string') throw Error('Выберите скрипт.');
  const local = {name: candidate.name || '', project: candidate.project || '', planExit: candidate.planExit || ''};
  const text = ScriptValues.render(script.text, local, overrides || {}).trim();
  const missing = ScriptValues.unresolved(text);
  if (missing.length) throw Error('Сначала заполните все поля в фигурных или квадратных скобках.');
  if (!text || text.length > 4000) throw Error('Текст пустой или длиннее 4000 символов.');
  rejectPrivateFields(text, candidate);
  return text;
}
function grokDraftPayload(script, candidate, overrides, photoNames) {
  const text = localTelegramText(script, candidate, overrides);
  const names = (photoNames || []).map(name => String(name || '').trim()).filter(Boolean).slice(0, 8);
  return {
    scriptTitle: String(script.title || 'Скрипт').slice(0, 200),
    scriptText: text.slice(0, 4000),
    candidateName: String(candidate.name || '').slice(0, 200),
    project: String(candidate.project || '').slice(0, 200),
    status: String(candidate.status || '').slice(0, 80),
    photoNames: names
  };
}
function scriptPhotoPayload(script) {
  const photos = [];
  for (const item of mediaOf(script)) {
    const match = String(item.data || '').match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=\s]+)$/);
    if (!match) throw Error('Фото «' + (item.name || 'без имени') + '» не готово на этом Mac. Сообщение не отправлено.');
    photos.push({name: item.name || 'photo', mime: match[1], base64: match[2].replace(/\s/g, '')});
  }
  if (photos.length > 4) throw Error('В одном сообщении — до 4 фото из скрипта.');
  return photos;
}
function openGrokTelegramDraft(c) {
  const link = ChatLinks.get(c, 'telegram');
  if (!link) { editCandidateChat(c, 'telegram'); return; }
  const scripts = S.scripts.filter(s => !s.project || s.project === c.project).sort((a, b) => Number(b.stage === c.status) - Number(a.stage === c.status) || Number(b.pinned) - Number(a.pinned));
  if (!scripts.length) { toast('Для этого проекта пока нет скриптов. Добавьте скрипт в разделе «Скрипты».'); return; }
  let selected = scripts[0], draftedFor = '', busy = false, generation = 0;
  const recruiterToken = s => /(?:рекрутер[а-я]*|меня зовут)\s*[\{\[]имя[\}\]]/i.test(s.text || '');
  const oneWord = String(c.name || '').trim().split(/\s+/).length === 1 ? c.name : '';
  const dialog = nativeDialog('Черновик в Telegram', `<p class="mu">${esc(c.name)} · ${esc(c.project || 'Проект не указан')} · привязанный веб-Telegram</p><label>Скрипт<select name="script">${scripts.map(s => `<option value="${esc(s.id)}">${esc(s.title)}${s.stage === c.status ? ' · текущий этап' : ''}</option>`).join('')}</select></label><div class="cgrid"><label>Значение {имя} / [имя]<input name="preferred" value="${esc(recruiterToken(selected) ? '' : c.preferredName || oneWord)}"></label><label>Имя менеджера<input name="manager" value="${esc(S.cfg.managerName || '')}"></label></div><button type="button" class="g" data-grok-request>Составить черновик</button><label>Текст сообщения<textarea name="message" rows="8"></textarea></label><p class="mu" data-grok-status>Текст собирается на этом Mac из скрипта. Телефон, ИНН и ФОТ в него не входят. Ничего не уходит, пока вы не поставите галочку и не нажмёте «Отправить в Telegram».</p><div data-script-photos></div><label class="ck"><input name="confirmed" type="checkbox" disabled>Я проверил(а) текст, фото и что привязанный чат принадлежит этому кандидату</label><button type="button" class="b" data-grok-send disabled>Отправить в Telegram</button><p class="mu">Смена статуса, ФОТ и облачная синхронизация эту отправку не запускают.</p>`);
  const form = dialog.querySelector('form'), message = form.elements.message, status = dialog.querySelector('[data-grok-status]'), sendButton = dialog.querySelector('[data-grok-send]');
  const paintPhotos = () => {
    const list = mediaOf(selected);
    dialog.querySelector('[data-script-photos]').innerHTML = list.length ? `<div class="native-compose-photos"><span class="mu">Фото скрипта уйдут вместе с текстом · ${list.length}</span><div class="pgrid">${list.map(item => `<div class="pth"><img src="${/^data:image\/(png|jpeg|webp);base64,/.test(item.data || '') ? esc(item.data) : ''}" alt="${esc(item.name)}"><span class="pn">${esc(item.name)}</span></div>`).join('')}</div></div>` : '';
  };
  const syncSend = () => { sendButton.disabled = busy || !draftedFor || !message.value.trim() || !form.elements.confirmed.checked; };
  const clearDraft = () => { draftedFor = ''; message.value = ''; form.elements.confirmed.checked = false; form.elements.confirmed.disabled = true; syncSend(); };
  form.elements.script.onchange = event => {
    generation += 1;
    selected = scripts.find(s => s.id === event.target.value);
    form.elements.preferred.value = recruiterToken(selected) ? '' : c.preferredName || oneWord;
    clearDraft(); paintPhotos();
  };
  message.oninput = () => { form.elements.confirmed.checked = false; syncSend(); };
  form.elements.confirmed.onchange = syncSend;
  dialog.querySelector('[data-grok-request]').onclick = async () => {
    if (busy) return;
    const ticket = generation;
    busy = true; syncSend(); status.textContent = 'Собираю текст из скрипта на этом Mac…';
    try {
      const text = localTelegramText(selected, c, {name: form.elements.preferred.value.trim(), manager: form.elements.manager.value.trim()});
      if (ticket !== generation || !dialog.isConnected) return;
      draftedFor = text;
      message.value = draftedFor;
      form.elements.confirmed.disabled = !draftedFor;
      form.elements.confirmed.checked = false;
      status.textContent = draftedFor ? 'Проверьте текст и фото. Отправка начнётся только после галочки и кнопки «Отправить в Telegram».' : 'Черновик пустой.';
    } catch (error) {
      if (ticket !== generation || !dialog.isConnected) return;
      clearDraft();
      status.textContent = error.message;
    } finally { busy = false; syncSend(); if (dialog.isConnected) paintPhotos(); }
  };
  sendButton.onclick = async () => {
    if (busy || !draftedFor || !form.elements.confirmed.checked || !message.value.trim()) return;
    busy = true; syncSend();
    try {
      const text = message.value.trim();
      rejectPrivateFields(text, c);
      const photos = scriptPhotoPayload(selected);
      const result = await nativeBridge('telegramConfirmedSend', {url: link.url, text, confirmed: true, photos});
      if (result?.sent !== true) throw Error('Сообщение не отправлено.');
      S.cfg.managerName = form.elements.manager.value.trim();
      selected.lastUsed = Date.now();
      eventFor(c, 'script', 'Отправлено в привязанный Telegram после подтверждения, шаблон «' + selected.title + '»');
      save();
      dialog.close();
      toast('Сообщение отправлено в привязанный Telegram.');
    } catch (error) { status.textContent = error.message; }
    finally { busy = false; syncSend(); }
  };
  form.onsubmit = event => event.preventDefault();
  paintPhotos();
}
