/* Read-only operations helpers. They never write payroll, never send a chat, and never copy phone, INN, or SNILS into a message. */
const OpsModel = (() => {
  const rank = {'Недозвон': 0, 'В работе': 1, 'Взять в работу': 2, 'Сбор документов': 3, 'Заселение': 4, 'Стажировка': 5};
  const hints = {
    'Недозвон': 'Следующий шаг: повторить звонок',
    'В работе': 'Следующий шаг: связаться и взять в работу',
    'Взять в работу': 'Следующий шаг: запросить документы',
    'Сбор документов': 'Следующий шаг: дождаться недостающего документа',
    'Заселение': 'Следующий шаг: подтвердить заселение',
    'Стажировка': 'Следующий шаг: отметить выход на смену',
    'Вышел на смену': 'Кандидат вышел на смену',
    'Отказ': 'Отказ зафиксирован',
    'Не дошёл': 'Исторический статус «Не дошёл»'
  };
  const stageTitles = {
    'В работе': 'Связаться и взять в работу',
    'Взять в работу': 'Запросить документы',
    'Сбор документов': 'Дождаться недостающего документа',
    'Заселение': 'Подтвердить заселение',
    'Стажировка': 'Отметить выход на смену'
  };
  const actions = {
    contacted: {status: 'Взять в работу', event: 'Связались', clearNextContact: true},
    'waiting-docs': {status: 'Сбор документов', event: 'Ждём документ', clearNextContact: false}
  };
  const closed = new Set(['Вышел на смену', 'Отказ', 'Не дошёл']);
  function hint(status) { return hints[status] || 'Следующий шаг не задан для этого статуса'; }
  function quick(status, action) {
    const plan = actions[action];
    if (!plan) throw Error('Неизвестное действие');
    if (closed.has(status)) return {status: null, clearNextContact: false, event: null};
    const current = rank[status], target = rank[plan.status];
    const advance = current === undefined || current < target;
    return {status: advance ? plan.status : null, clearNextContact: plan.clearNextContact, event: plan.event};
  }
  function stageTask({from, to, tasks} = {}) {
    if (closed.has(from) || closed.has(to)) return null;
    const next = rank[to];
    if (next === undefined) return null;
    const current = rank[from];
    if (current !== undefined && current >= next) return null;
    const title = stageTitles[to];
    if (!title) return null;
    const open = (tasks || []).filter(task => task && !task.done && !task.suspended && !task.autoContract?.superseded);
    if (open.some(task => task.stageKey === to || task.title === title)) return null;
    if (to === 'Сбор документов' && open.some(task => task.autoContract && (task.autoContract.kind === 'collect' || task.autoContract.kind === 'submit'))) return null;
    return {title, stageKey: to};
  }
  function safeText(value) {
    return String(value || '').replace(/\d{10,}/g, '…').slice(0, 300);
  }
  function timeline({log, events, tasks, documents, chats} = {}) {
    const rows = [];
    for (const item of log || []) if (item && item.t) rows.push({at: item.t, kind: 'status', text: safeText('Статус: ' + (item.s || ''))});
    for (const item of events || []) if (item && item.at) rows.push({at: item.at, kind: item.type || 'event', text: safeText(item.text)});
    for (const task of tasks || []) {
      if (task && task.createdAt) rows.push({at: task.createdAt, kind: 'task', text: safeText('Задача: ' + (task.title || ''))});
      if (task && task.done && task.completedAt) rows.push({at: task.completedAt, kind: 'task', text: safeText('Задача выполнена: ' + (task.title || ''))});
    }
    for (const doc of documents || []) if (doc && doc.at) rows.push({at: doc.at, kind: 'document', text: safeText('Документ: ' + (doc.title || ''))});
    for (const chat of chats || []) if (chat && chat.at) rows.push({at: chat.at, kind: 'chat', text: safeText('Чат ' + (chat.service || '') + ' привязан')});
    return rows.sort((a, b) => String(a.at).localeCompare(String(b.at)) || a.kind.localeCompare(b.kind) || a.text.localeCompare(b.text, 'ru'));
  }
  function context({status, project, tasks, now = new Date()} = {}) {
    const open = (tasks || []).filter(task => task && !task.done && !task.suspended);
    open.sort((a, b) => {
      const left = a.when ? Date.parse(a.when) : Infinity, right = b.when ? Date.parse(b.when) : Infinity;
      if (left !== right) return left - right;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
    const nearest = open.find(task => !task.when || Date.parse(task.when) >= +now) || open[0];
    return {stage: status || '', project: project || '', task: nearest ? nearest.title || '' : '', hint: hint(status)};
  }
  function addDays(iso, count) {
    const date = new Date(iso + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + count);
    return date.toISOString().slice(0, 10);
  }
  function daysInclusive(from, to) {
    const start = Date.parse(from + 'T00:00:00Z'), end = Date.parse(to + 'T00:00:00Z');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
    return Math.round((end - start) / 86400000) + 1;
  }
  function forecast({entries, month, staff, candidates} = {}) {
    const bounds = fotMonthBounds(month);
    if (!bounds) return null;
    const seen = new Set(), projects = new Set(), rows = [];
    let fact = 0;
    for (const entry of entries || []) {
      if (!entry || !entry.from || !entry.to) continue;
      const from = entry.from > bounds.from ? entry.from : bounds.from;
      const to = entry.to < bounds.to ? entry.to : bounds.to;
      if (to < from) continue;
      const amount = Number(entry.fact);
      if (!Number.isFinite(amount)) continue;
      fact += amount;
      for (let day = from, guard = 0; day <= to && guard < 40; day = addDays(day, 1), guard++) seen.add(day);
      projects.add(entry.project || '');
      rows.push({id: entry.id || '', project: entry.project || '', from: entry.from, to: entry.to, fact: amount});
    }
    const covered = seen.size, monthDays = daysInclusive(bounds.from, bounds.to);
    const estimate = covered > 0 ? Math.round((fact / covered) * monthDays * 100) / 100 : null;
    const people = (staff || []).filter(person => person && person.status === 'Работает' && person.desktopArchive?.archived !== true && projects.has(person.project));
    const pipeline = (candidates || []).filter(person => person && projects.has(person.project) && person.desktopArchive?.archived !== true && !closed.has(person.status)).length;
    return {
      fact, estimate, covered, monthDays, label: 'оценка', pipeline,
      rows,
      staff: people.map(person => ({id: person.id, name: person.name || '', project: person.project || '', status: person.status || ''}))
    };
  }
  function csv(rows) {
    const cell = value => '"' + String(value ?? '').replace(/"/g, '""') + '"';
    const lines = [['Проект', 'С', 'По', 'ФОТ'].map(cell).join(';')];
    for (const row of rows || []) lines.push([row.project, row.from, row.to, row.fact].map(cell).join(';'));
    return lines.join('\n') + '\n';
  }
  function printable({month, rows, estimate} = {}) {
    const escHtml = value => String(value ?? '').replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch]));
    const list = rows || [];
    const total = Math.round(list.reduce((sum, row) => sum + Number(row.fact || 0), 0) * 100) / 100;
    const body = list.map(row => `<tr><td>${escHtml(row.project)}</td><td>${escHtml(row.from)}</td><td>${escHtml(row.to)}</td><td>${Number(row.fact).toFixed(2)}</td></tr>`).join('');
    const note = estimate == null ? '' : `<p>Оценка: ${Number(estimate).toFixed(2)}. В базу не записывается.</p>`;
    return `<!doctype html><html lang="ru"><meta charset="utf-8"><title>ФОТ ${escHtml(month || '')}</title><body><h1>ФОТ ${escHtml(month || 'все периоды')}</h1><table><thead><tr><th>Проект</th><th>С</th><th>По</th><th>ФОТ</th></tr></thead><tbody>${body}</tbody></table><p>Итого: ${total.toFixed(2)}</p>${note}</body></html>`;
  }
  function linkState(key, url, normalize) {
    if (!url) return 'missing';
    try { normalize(key, url); return 'current'; }
    catch { return 'stale'; }
  }
  return {hint, quick, stageTask, timeline, context, forecast, csv, printable, linkState};
})();
