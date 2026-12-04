/* 1C paste drafts. Accepted advances change only through editAdvance. */
const OnecGrid = (() => {
  const columns = ['request', 'rowDate', 'project', 'manager', 'sv', 'office', 'fio', 'phone', 'city', 'workDate', 'period', 'advance'];
  const kept = ['id', 'staffId', 'fio', 'project', 'period', 'advance', 'rowDate', 'phone'];
  function norm(value) { return String(value || '').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru'); }
  function digits(value) { return String(value || '').replace(/\D/g, ''); }
  function amount(value) {
    const text = String(value || '').replace(/\s/g, '').replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
    return Math.round(Number(text) * 100) / 100;
  }
  function headerKey(cell) {
    const name = norm(cell);
    if (!name) return null;
    if (name.includes('дата работы')) return 'workDate';
    if (name.includes('период')) return 'period';
    if (name.includes('фио')) return 'fio';
    if (name.includes('телефон')) return 'phone';
    if (name.includes('аванс') || name.includes('сумма')) return 'advance';
    if (name.includes('проект')) return 'project';
    if (name.includes('менеджер')) return 'manager';
    if (name === 'св' || name.startsWith('св ')) return 'sv';
    if (name.includes('офис')) return 'office';
    if (name.includes('город')) return 'city';
    if (name.includes('номер')) return 'request';
    if (name === 'дата' || name.startsWith('дата ')) return 'rowDate';
    return null;
  }
  function matchStaff(fio, staff, phone) {
    const key = norm(fio);
    const hits = (staff || []).filter(person => person && norm(person.name) === key);
    if (!key || !hits.length) return {staffId: null, state: 'none'};
    if (hits.length === 1) return {staffId: hits[0].id, state: 'matched'};
    const needle = digits(phone).slice(-10);
    if (needle.length >= 7) {
      const byPhone = hits.filter(person => digits(person.phone).slice(-10) === needle);
      if (byPhone.length === 1) return {staffId: byPhone[0].id, state: 'matched'};
    }
    return {staffId: null, state: 'ambiguous'};
  }
  function parse(text, staff, identify, period) {
    const next = identify || (n => 'row-' + n);
    const periodText = String(period || '').trim();
    const lines = String(text || '').replace(/\r/g, '').split('\n').map(line => line.trim()).filter(Boolean);
    if (!lines.length) return [];
    const table = lines.map(line => line.split('\t').map(cell => cell.trim()));
    const headerMap = table[0].map(headerKey);
    const headed = headerMap.includes('fio') && (headerMap.includes('advance') || headerMap.includes('phone'));
    let records;
    if (headed) {
      const index = {};
      headerMap.forEach((key, i) => { if (key === 'fio' || key === 'phone' || key === 'advance') index[key] = i; });
      const read = (cells, key) => index[key] == null || cells[index[key]] == null ? '' : String(cells[index[key]]).trim();
      records = table.slice(1).filter(cells => cells.some(cell => cell)).map(cells => ({fio: read(cells, 'fio'), phone: read(cells, 'phone'), advance: amount(read(cells, 'advance'))}));
    } else if (table.some(cells => cells.length >= 3)) {
      records = table.filter(cells => cells.some(cell => cell)).map(cells => ({fio: cells[0] || '', phone: cells[1] || '', advance: amount(cells[2])}));
    } else {
      records = [];
      for (let i = 0; i < lines.length; i += 3) records.push({fio: lines[i] || '', phone: lines[i + 1] || '', advance: amount(lines[i + 2])});
    }
    return records.map((record, number) => {
      const hit = matchStaff(record.fio, staff, record.phone);
      const person = (staff || []).find(item => item && item.id === hit.staffId);
      return {
        id: next(number + 1), staffId: hit.staffId, match: hit.state,
        fio: person && person.name ? person.name : record.fio, project: person && person.project || '', period: periodText,
        advance: record.advance, rowDate: '', phone: record.phone
      };
    });
  }
  function storedRow(row) {
    const out = {};
    for (const key of kept) out[key] = row[key];
    return out;
  }
  function week(row) { return norm(row.project) + '|' + norm(row.period); }
  function person(row) { return (row.staffId || norm(row.fio)) + '|' + norm(row.period); }
  function samePerson(a, b) {
    if (a.staffId && b.staffId) return a.staffId === b.staffId;
    return !!norm(a.fio) && norm(a.fio) === norm(b.fio);
  }
  function classify(rows, accepted) {
    const fresh = [], diffs = [];
    const priors = (accepted || []).flatMap(grid => (grid.rows || []).map(item => ({...item, period: item.period || grid.period || '', gridId: grid.id})));
    const periods = new Set(priors.map(item => norm(item.period)));
    for (const row of rows || []) {
      const prior = priors.find(item => norm(item.period) === norm(row.period) && samePerson(item, row));
      if (!prior) {
        if (periods.has(norm(row.period))) diffs.push({...row, diff: 'new'});
        else fresh.push(row);
      } else if (Number(prior.advance) !== Number(row.advance)) diffs.push({...row, diff: 'amount', lockedAdvance: prior.advance, priorGridId: prior.gridId, priorRowId: prior.id});
    }
    return {fresh, diffs};
  }
  function approve(rows, accepted, stamp, identify) {
    const incoming = rows || [];
    if (!incoming.length) throw Error('Нет строк для принятия');
    if (incoming.some(row => !row.staffId || row.advance == null || !String(row.period || '').trim())) throw Error('Укажите период, человека и сумму у каждой строки');
    const grids = accepted || [];
    const fresh = [];
    for (const row of incoming) {
      let prior = null;
      for (const grid of grids) for (const item of grid.rows || []) {
        const period = item.period || grid.period || '';
        if (norm(period) === norm(row.period) && samePerson(item, row)) prior = item;
      }
      if (prior) {
        prior.advance = row.advance;
        if (row.phone) prior.phone = row.phone;
      } else fresh.push(row);
    }
    return fresh.length ? accept(fresh, grids, stamp, identify) : null;
  }
  function accept(rows, accepted, stamp, identify) {
    const next = identify || (n => 'grid-' + n);
    const incoming = rows || [];
    if (!incoming.length) throw Error('Нет строк для принятия');
    if (incoming.some(row => !row.staffId || row.advance == null)) throw Error('Выберите карточку и проверьте аванс у каждой строки');
    const prior = new Set((accepted || []).flatMap(grid => (grid.rows || []).map(person)));
    if (incoming.some(row => prior.has(person(row)))) throw Error('Сохранённый аванс не изменяется повторной вставкой');
    const project = [...new Set(incoming.map(row => row.project))][0] || '';
    const period = [...new Set(incoming.map(row => row.period))][0] || '';
    return {
      id: next(1), acceptedAt: stamp || new Date().toISOString(),
      project: incoming.every(row => row.project === project) ? project : 'Несколько',
      period: incoming.every(row => row.period === period) ? period : 'Несколько',
      rows: incoming.map(storedRow)
    };
  }
  function editAdvance(grids, gridId, rowId, value) {
    const next = amount(value);
    if (next == null) throw Error('Введите сумму аванса');
    let found = false;
    for (const grid of grids || []) if (grid.id === gridId) for (const row of grid.rows || []) if (row.id === rowId) { row.advance = next; found = true; }
    if (!found) throw Error('Строка выплаты не найдена');
    return next;
  }
  function monthOf(value) {
    const iso = /^(\d{4})-(\d{2})/.exec(String(value || ''));
    if (iso) return iso[1] + '-' + iso[2];
    const ru = /(\d{2})\.(\d{2})\.(\d{4})/.exec(String(value || ''));
    return ru ? ru[3] + '-' + ru[2] : '';
  }
  function inMonth(row, month) {
    if (!month) return true;
    if (monthOf(row.rowDate) === month || monthOf(row.period) === month || String(row.period || '') === month) return true;
    return (String(row.period || '').match(/\d{2}\.\d{2}\.\d{4}/g) || []).some(date => monthOf(date) === month);
  }
  function totals(grids, month) {
    const rows = (grids || []).flatMap(grid => grid.rows || []).filter(row => inMonth(row, month));
    const people = new Map();
    for (const row of rows) {
      const key = row.staffId || norm(row.fio);
      const item = people.get(key) || {staffId: row.staffId || '', fio: row.fio, advance: 0};
      item.advance = Math.round((item.advance + Number(row.advance)) * 100) / 100;
      people.set(key, item);
    }
    const total = Math.round(rows.reduce((sum, row) => sum + Number(row.advance), 0) * 100) / 100;
    return {total, count: rows.length, people: [...people.values()]};
  }
  function listing(grids) {
    return (grids || []).map(grid => ({
      id: grid.id, date: String(grid.acceptedAt || '').slice(0, 10), project: grid.project || '', period: grid.period || '',
      count: (grid.rows || []).length,
      total: Math.round((grid.rows || []).reduce((sum, row) => sum + Number(row.advance), 0) * 100) / 100
    }));
  }
  function search(grids, query) {
    const name = norm(query);
    const phone = digits(query);
    const needle = phone.length >= 7 ? phone.slice(-10) : '';
    const hits = [];
    for (const grid of grids || []) for (const row of grid.rows || []) {
      const rowPhone = digits(row.phone).slice(-10);
      if ((name && norm(row.fio).includes(name)) || (needle && rowPhone === needle)) hits.push({gridId: grid.id, rowId: row.id, fio: row.fio, phone: row.phone, project: row.project, period: row.period, advance: row.advance});
    }
    return hits;
  }
  return {parse, matchStaff, classify, accept, approve, editAdvance, storedRow, totals, listing, search, kept};
})();
globalThis.OnecGrid = OnecGrid;
