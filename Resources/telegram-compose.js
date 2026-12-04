// Inserts a confirmed draft into the open Telegram Web composer.
// The send control is clicked only when send === true and the visible text matches.
if (location.hostname !== 'web.telegram.org') return {drafted:false, sent:false, reason:'host'};
const read = node => String(node && (node.innerText != null && node.innerText !== '' ? node.innerText : node.textContent) || '');
const norm = value => String(value || '').replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ').trim();
const selector = '.input-message-input[contenteditable="true"], #editable-message-text, #MiddleColumn [contenteditable="true"][role="textbox"]';
const deadline = Date.now() + 12000;
let editor = null;
while (Date.now() < deadline) {
  editor = document.querySelector(selector);
  if (editor) break;
  await new Promise(resolve => setTimeout(resolve, 200));
}
if (!editor) return {drafted:false, sent:false, reason:'composer'};
editor.focus();
const selection = window.getSelection && window.getSelection();
if (selection && document.createRange) {
  const range = document.createRange();
  range.selectNodeContents(editor);
  selection.removeAllRanges();
  selection.addRange(range);
}
if (typeof document.execCommand === 'function') {
  if (norm(read(editor))) document.execCommand('delete', false, null);
  document.execCommand('insertText', false, String(text || ''));
}
if (norm(read(editor)) !== norm(text)) {
  editor.textContent = String(text || '');
  editor.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText', data:String(text || '')}));
}
if (norm(read(editor)) !== norm(text)) return {drafted:false, sent:false, reason:'composer'};
const outgoing = Array.isArray(photos) ? photos : [];
let attached = 0;
if (outgoing.length) {
  const input = document.querySelector('#MiddleColumn input[type="file"], .Composer input[type="file"], input[type="file"]');
  if (!input || typeof DataTransfer === 'undefined' || typeof File === 'undefined') return {drafted:true, sent:false, attached:0, reason:'photo'};
  const transfer = new DataTransfer();
  for (const photo of outgoing) {
    const binary = atob(String(photo.base64 || ''));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
    transfer.items.add(new File([bytes], String(photo.name || 'photo'), {type:String(photo.mime || 'image/jpeg')}));
  }
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', {bubbles:true}));
  attached = input.files ? input.files.length : 0;
  if (attached !== outgoing.length) return {drafted:true, sent:false, attached, reason:'photo'};
}
if (send !== true) return {drafted:true, sent:false, attached};
const button = document.querySelector('button.send, .Button.send, .btn-send, button[aria-label="Send"], button[aria-label="Отправить"], button[title="Send"], button[title="Отправить"]');
if (!button) return {drafted:true, sent:false, attached, reason:'no-send'};
button.click();
return {drafted:true, sent:true, attached};
