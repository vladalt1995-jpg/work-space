const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../Resources/fot-months.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../Resources/ops-model.js'), 'utf8'), context);
const Ops = vm.runInContext('OpsModel', context);

assert.equal(Ops.hint('Сбор документов'), 'Следующий шаг: дождаться недостающего документа');
const forward = Ops.quick('В работе', 'contacted');
assert.equal(forward.status, 'Взять в работу');
assert.equal(forward.event, 'Связались');
assert.equal(forward.clearNextContact, true);
const same = Ops.quick('Сбор документов', 'waiting-docs');
assert.equal(same.status, null);
assert.equal(same.event, 'Ждём документ');
const later = Ops.quick('Стажировка', 'waiting-docs');
assert.equal(later.status, null);
assert.equal(Ops.quick('Вышел на смену', 'contacted').event, null);

const feed = Ops.timeline({
  log: [{t: '2026-03-01T10:00:00Z', s: 'В работе'}],
  events: [{at: '2026-03-02T10:00:00Z', type: 'edit', text: 'ИНН 770123456789 изменён'}],
  tasks: [{title: 'Позвонить', createdAt: '2026-03-01T09:00:00Z', done: true, completedAt: '2026-03-03T10:00:00Z'}],
  documents: [{at: '2026-03-02T12:00:00Z', title: 'Паспорт.pdf'}],
  chats: [{at: '2026-03-04T10:00:00Z', service: 'MAX'}]
});
assert.equal(feed.map(row => row.kind).join(','), 'task,status,edit,document,task,chat');
assert.equal(feed[2].text.includes('770123456789'), false);
assert.equal(feed.at(-1).text, 'Чат MAX привязан');

const card = {status: 'Сбор документов', project: 'Склад', phone: '+79990001122', inn: '770123456789'};
const ctx = Ops.context({status: card.status, project: card.project, tasks: [
  {title: 'Позже', when: '2026-05-02T09:00', done: false, createdAt: '2026-05-01T00:00:00Z'},
  {title: 'Ближе', when: '2026-05-01T09:00', done: false, createdAt: '2026-05-01T00:00:00Z'}
], now: new Date('2026-04-01T00:00:00Z')});
assert.equal(JSON.stringify(Object.keys(ctx).sort()), JSON.stringify(['hint', 'project', 'stage', 'task']));
assert.equal(ctx.task, 'Ближе');
assert.equal(JSON.stringify(ctx).includes('79990001122'), false);
assert.equal(JSON.stringify(ctx).includes('770123456789'), false);

const entry = {id: 'p1', project: 'Склад', from: '2026-02-01', to: '2026-02-14', fact: 1400};
const before = entry.fact;
const report = Ops.forecast({
  entries: [entry, {id: 'other', project: 'Другой', from: '2026-03-01', to: '2026-03-07', fact: 900}],
  month: '2026-02',
  staff: [
    {id: 's1', name: 'Иван', project: 'Склад', status: 'Работает'},
    {id: 's2', name: 'Пётр', project: 'Склад', status: 'Уволен', phone: '79991112233'},
    {id: 's3', name: 'Анна', project: 'Другой', status: 'Работает'}
  ],
  candidates: [
    {id: 'c1', project: 'Склад', status: 'Стажировка'},
    {id: 'c2', project: 'Склад', status: 'Вышел на смену'},
    {id: 'c3', project: 'Другой', status: 'В работе'}
  ]
});
assert.equal(entry.fact, before);
assert.equal(report.fact, 1400);
assert.equal(report.covered, 14);
assert.equal(report.monthDays, 28);
assert.equal(report.estimate, 2800);
assert.equal(report.label, 'оценка');
assert.equal(report.pipeline, 1);
assert.equal(JSON.stringify(report.staff.map(person => ({id: person.id, name: person.name, project: person.project, status: person.status}))), JSON.stringify([{id: 's1', name: 'Иван', project: 'Склад', status: 'Работает'}]));
assert.equal(JSON.stringify(report.staff).includes('79991112233'), false);
const csv = Ops.csv(report.rows);
assert.match(csv, /^"Проект";"С";"По";"ФОТ"/);
assert.equal(csv.includes('Другой'), false);
assert.equal(csv.includes('7999'), false);
assert.equal(Ops.linkState('max', '', () => {}), 'missing');
assert.equal(Ops.linkState('max', 'https://web.max.ru/#1', () => {}), 'current');
assert.equal(Ops.linkState('max', 'https://web.max.ru/', () => { throw Error('stale'); }), 'stale');
assert.equal(Ops.forecast({entries: [], month: '2026-13'}), null);
const created = Ops.stageTask({from: 'В работе', to: 'Взять в работу', tasks: []});
assert.equal(created.title, 'Запросить документы');
assert.equal(Ops.stageTask({from: 'В работе', to: 'Взять в работу', tasks: [{title: created.title, done: false, stageKey: 'Взять в работу'}]}), null);
assert.equal(Ops.stageTask({from: 'Стажировка', to: 'Сбор документов', tasks: []}), null);
assert.equal(Ops.stageTask({from: 'В работе', to: 'Вышел на смену', tasks: []}), null);
assert.equal(Ops.stageTask({from: 'Отказ', to: 'В работе', tasks: []}), null);
assert.equal(Ops.quick('Отказ', 'contacted').status, null);
assert.equal(Ops.stageTask({from: 'Взять в работу', to: 'Сбор документов', tasks: [{title: 'Собрать документы для трудового договора', done: false, autoContract: {kind: 'collect'}}]}), null);
const page = Ops.printable({month: '2026-02', rows: report.rows, estimate: report.estimate});
const csvTotal = Ops.csv(report.rows).trim().split('\n').slice(1).reduce((sum, line) => sum + Number(line.split(';').at(-1).replace(/"/g, '')), 0);
assert.equal(page.includes('Итого: ' + csvTotal.toFixed(2)), true);
assert.equal(page.includes('Оценка: ' + Number(report.estimate).toFixed(2)), true);
assert.equal(page.includes('В базу не записывается'), true);
console.log('PASS: timeline, today actions, payroll estimate, printable page, stage task, and chat context stay inside existing fields');
