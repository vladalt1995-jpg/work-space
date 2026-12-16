const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const script = fs.readFileSync(__dirname + '/../Resources/telegram-compose.js', 'utf8');
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
function harness(options) {
  let clock = 0;
  const editor = {
    text: options.stuck || '',
    get innerText() { return options.stuck || this.text; },
    set textContent(value) { if (!options.stuck) this.text = value; },
    closest() { return options.readonly ? {} : null; },
    focus() {},
    dispatchEvent() {}
  };
  const clicks = {count: 0};
  const input = options.input === false ? null : {files: [], dispatchEvent() {}};
  const button = options.button === false ? null : {click() { clicks.count += 1; }};
  const document = {
    createRange() { return {selectNodeContents() {},}; },
    execCommand(command, _show, value) {
      if (options.stuck) return false;
      if (command === 'insertText') editor.text = value;
      if (command === 'delete') editor.text = '';
      return true;
    },
    querySelector(selector) {
      if (selector.includes('contenteditable') || selector.includes('editable-message-text')) return options.editor === false ? null : editor;
      if (selector === '#MiddleColumn .Composer.is-chat-composer input[type="file"]') return input;
      if (selector.includes('button.main-button.send') && (!options.delay || clock)) return button;
      return null;
    }
  };
  class DataTransfer {
    constructor() { const files = []; this.files = files; this.items = {add(file) { files.push(file); }}; }
  }
  const context = vm.createContext({
    location: new URL(`https://${options.host || 'web.telegram.org'}/a/#123`),
    destination: 'https://web.telegram.org/a/#123', token: 'first', workSpaceRouteToken: 'first',
    document, window: {getSelection() { return {removeAllRanges() {}, addRange() {}}; }},
    text: options.text, photos: options.photos || [], send: options.send,
    Date: {now: () => clock}, setTimeout(fn) {
      clock += 200;
      if (options.switchChat) context.location.hash = '#456';
      if (options.cancel) context.workSpaceRouteToken = 'second';
      fn();
    },
    DataTransfer, File: class { constructor(_bits, name, opts) { this.name = name; this.type = opts.type; } },
    Uint8Array, atob: value => Buffer.from(value, 'base64').toString('binary'),
    InputEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    Event: class { constructor(type, init) { this.type = type; Object.assign(this, init); } }
  });
  return {clicks, input, run: () => vm.runInContext('(async()=>{ ' + script + ' })()', context)};
}
(async () => {
  let page = harness({text: 'Здравствуйте', send: false});
  let result = await page.run();
  assert.equal(result.sent, false);
  assert.equal(page.clicks.count, 0);
  page = harness({text: 'Здравствуйте', send: true});
  result = await page.run();
  assert.equal(result.sent, true);
  assert.equal(page.clicks.count, 1);
  page = harness({text: 'Здравствуйте', send: 'true'});
  result = await page.run();
  assert.equal(result.sent, false);
  assert.equal(page.clicks.count, 0);
  page = harness({host: 'web.max.ru', text: 'Здравствуйте', send: true});
  result = await page.run();
  assert.equal(result.reason, 'host');
  assert.equal(page.clicks.count, 0);
  page = harness({text: 'Здравствуйте', send: true, stuck: 'чужой текст'});
  result = await page.run();
  assert.equal(result.reason, 'draft');
  assert.equal(page.clicks.count, 0);
  for (const opts of [{switchChat:true}, {cancel:true}, {readonly:true}]) {
    page = harness({text:'Тест', send:true, delay:true, ...opts});
    assert.equal((await page.run()).reason, opts.readonly ? 'composer' : 'route');
    assert.equal(page.clicks.count, 0);
  }
  page = harness({text:'Тест', send:true, delay:true});
  assert.equal((await page.run()).sent, true);
  assert.equal(page.clicks.count, 1);
  page = harness({text: 'Здравствуйте', send: true, photos: [{name: 'pass.png', mime: 'image/png', base64: png}]});
  result = await page.run();
  assert.equal(result.sent, true);
  assert.equal(result.attached, 1);
  assert.equal(page.clicks.count, 1);
  page = harness({text: 'Здравствуйте', send: true, photos: [{name: 'pass.png', mime: 'image/png', base64: png}], input: false});
  result = await page.run();
  assert.equal(result.reason, 'photo');
  assert.equal(page.clicks.count, 0);
  page = harness({text: 'Здравствуйте', send: true, button: false});
  result = await page.run();
  assert.equal(result.reason, 'no-send');
  assert.equal(result.drafted, true);
  console.log('PASS: Telegram composer sends only on boolean confirm, after the visible text matches, and keeps a failed photo off the send control.');
})().catch(error => { console.error(error); process.exitCode = 1; });
