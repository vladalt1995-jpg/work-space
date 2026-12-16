// Inserts a confirmed draft into the open Telegram Web composer.
// The send control is clicked only when send === true and the visible text matches.
if (location.origin !== 'https://web.telegram.org') return {drafted:false, sent:false, reason:'host'};
const sameChat = () => location.href === destination && globalThis.workSpaceRouteToken === token;
const webA = location.pathname === '/a/';
const read = node => String(node && (node.innerText != null && node.innerText !== '' ? node.innerText : node.textContent) || '');
const norm = value => String(value || '').replace(/\r\n/g, '\n').replace(/\u00a0/g, ' ').trim();
const selector = webA ? '#MiddleColumn .Composer.is-chat-composer #editable-message-text[contenteditable="true"]' : '.chat.active .input-message-input[contenteditable="true"]';
const deadline = Date.now() + 12000;
let editor = null;
while (Date.now() < deadline) {
  if (!sameChat()) return {drafted:false, sent:false, reason:'route'};
  editor = document.querySelector(selector);
  if (editor && !editor.closest('[inert],[aria-readonly="true"],[aria-disabled="true"],[aria-hidden="true"]')) break;
  editor = null;
  await new Promise(resolve => setTimeout(resolve, 200));
}
if (!editor) return {drafted:false, sent:false, reason:'composer'};
if (norm(read(editor)) && norm(read(editor)) !== norm(text)) return {drafted:false, sent:false, reason:'draft'};
editor.focus();
if (!sameChat()) return {drafted:false, sent:false, reason:'route'};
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
if (!webA && norm(read(editor)) !== norm(text)) {
  editor.textContent = String(text || '');
  editor.dispatchEvent(new InputEvent('input', {bubbles:true, inputType:'insertText', data:String(text || '')}));
}
if (norm(read(editor)) !== norm(text)) return {drafted:false, sent:false, reason:'composer'};
if (!sameChat()) return {drafted:true, sent:false, reason:'route'};
const outgoing = Array.isArray(photos) ? photos : [];
let attached = 0;
if (outgoing.length) {
  const input = document.querySelector(webA ? '#MiddleColumn .Composer.is-chat-composer input[type="file"]' : '.chat.active .chat-input input[type="file"]');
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
// Web A reuses one control for recording, editing, scheduling and sending.
// Give the editor a chance to update, never click a different mode.
const control = webA ? '#MiddleColumn .Composer.is-chat-composer button.main-button.send' : '.chat.active .chat-input .btn-send.send';
let button;
for (let attempt = 0; attempt < 10; attempt++) {
  if (!sameChat()) return {drafted:true, sent:false, attached, reason:'route'};
  if (editor !== document.querySelector(selector) || norm(read(editor)) !== norm(text)) return {drafted:false, sent:false, reason:'composer'};
  button = document.querySelector(control + ':not(:disabled):not([aria-disabled="true"]):not(.not-ready)');
  if (button) break;
  await new Promise(resolve => setTimeout(resolve, 100));
}
if (!button) return {drafted:true, sent:false, attached, reason:'no-send'};
button.click();
return {drafted:true, sent:true, attached};
