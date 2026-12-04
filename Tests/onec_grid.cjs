const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const context = vm.createContext({});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../Resources/onec-grid.js'), 'utf8'), context);
const Grid = vm.runInContext('OnecGrid', context);
const staff = [
  {id: 's1', name: 'Сидоров Сидор', project: 'Склад'},
  {id: 's2', name: 'Другой Человек', project: 'Склад'},
  {id: 's3', name: 'Одинаковый Имя', phone: '+7 900 000-00-01'},
  {id: 's4', name: 'Одинаковый Имя', phone: '+7 900 000-00-02'}
];
const period = '2026-11';
const paste = [
  'ФИО\tТелефон\tСумма выплаты',
  'Сидоров Сидор\t+7 999 000-11-22\t1 500,50',
  'Неизвестный Курьер\t89991112233\t200'
].join('\n');
const rows = Grid.parse(paste, staff, null, period);
assert.equal(rows.length, 2);
assert.equal(rows[0].staffId, 's1');
assert.equal(rows[0].advance, 1500.5);
assert.equal(rows[0].period, period);
assert.equal(rows[0].project, 'Склад');
assert.equal(rows[0].sv, undefined);
assert.equal(rows[0].phone, '+7 999 000-11-22');
assert.equal(rows[1].match, 'none');
assert.equal(Grid.matchStaff('Одинаковый Имя', staff).state, 'ambiguous');
assert.equal(Grid.matchStaff('Одинаковый Имя', staff, '+7 900 000-00-02').staffId, 's4');
const vertical = Grid.parse(['Сидоров Сидор', '+7 999 000-11-22', '1500.50'].join('\n'), staff, null, period);
assert.equal(vertical[0].staffId, 's1');
assert.equal(vertical[0].advance, 1500.5);
const oldSheet = [
  'Номер запроса\tДата\tПроект\tМенеджер\tСВ\tОфис\tФИО курьера\tТелефон\tГород\tДата работы\tПериод оплаты\tАванс',
  '100\t13.11.2026\tЧужой\tИванов\tПетров\tОфис 1\tСидоров Сидор\t+7 999 000-11-22\tМосква\t12.11.2026\t10.11.2026-16.11.2026\t1 500,50'
].join('\n');
const ignored = Grid.parse(oldSheet, staff, null, period);
assert.equal(ignored[0].staffId, 's1');
assert.equal(ignored[0].advance, 1500.5);
assert.equal(ignored[0].period, period);
assert.equal(ignored[0].sv, undefined);
assert.equal(ignored[0].city, undefined);
const stored = Grid.storedRow(rows[0]);
assert.deepEqual(Object.keys(stored).sort().join(','), Grid.kept.slice().sort().join(','));
assert.equal(stored.sv, undefined);
const accepted = [];
assert.throws(() => Grid.approve(rows, accepted, '2026-11-13T12:00:00Z'));
const grid = Grid.approve([rows[0]], accepted, '2026-11-13T12:00:00Z', () => 'grid-a');
accepted.push(grid);
assert.equal(grid.rows[0].advance, 1500.5);
assert.equal(JSON.stringify(grid).includes('Петров'), false);
assert.equal(JSON.stringify(grid).includes('Москва'), false);
const again = Grid.parse(paste.replace('1 500,50', '9 999,00'), staff, null, period);
const split = Grid.classify(again, accepted);
const amountRow = split.diffs.find(row => row.diff === 'amount');
assert.equal(amountRow.lockedAdvance, 1500.5);
assert.equal(amountRow.fio, 'Сидоров Сидор');
assert.equal(grid.rows[0].advance, 1500.5);
Grid.approve([amountRow], accepted, '2026-11-14T12:00:00Z');
assert.equal(grid.rows[0].advance, 9999);
const newbie = Grid.parse('Другой Человек\t+7 900 111-22-33\t300', staff, null, period);
const extra = Grid.classify(newbie, accepted);
assert.equal(extra.diffs[0].diff, 'new');
const second = Grid.approve(extra.diffs, accepted, '2026-11-14T12:00:00Z', () => 'grid-b');
accepted.push(second);
assert.equal(grid.rows[0].advance, 9999);
assert.equal(Grid.editAdvance(accepted, grid.id, grid.rows[0].id, '1600,5'), 1600.5);
assert.equal(grid.rows[0].advance, 1600.5);
assert.equal(Grid.totals([], '2026-11').total, 0);
assert.equal(Grid.totals(accepted, '2026-11').total, 1900.5);
assert.equal(Grid.totals(accepted, '2026-10').total, 0);
const found = Grid.search(accepted, '9990001122');
assert.equal(found.length, 1);
assert.equal(found[0].fio, 'Сидоров Сидор');
assert.equal(Grid.search(accepted, 'Другой').length, 1);
const list = Grid.listing(accepted);
assert.equal(list[0].count, 1);
assert.equal(list[0].project, 'Склад');
console.log('PASS: 1C paste parses, matches FIO, searches phone, and leaves accepted advances locked');
