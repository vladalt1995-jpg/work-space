/* Named calendar months for the payroll filter and the new-entry period. */
function fotMonthChoices(selected, recordMonths, year, names) {
  const years = new Set([year - 1, year, year + 1]);
  const add = value => {
    const match = /^(\d{4})-(\d{2})$/.exec(value || '');
    if (!match) return;
    const month = Number(match[2]);
    if (month >= 1 && month <= 12) years.add(Number(match[1]));
  };
  (recordMonths || []).forEach(add);
  add(selected);
  const options = [{value: '', label: 'Все месяцы'}];
  [...years].sort((a, b) => a - b).forEach(item => {
    for (let month = 1; month <= 12; month++) {
      const value = item + '-' + String(month).padStart(2, '0');
      options.push({value, label: names[month - 1] + ' ' + item});
    }
  });
  return options;
}
function fotMonthBounds(value) {
  const match = /^(\d{4})-(\d{2})$/.exec(value || '');
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const last = new Date(year, month, 0).getDate();
  return {from: value + '-01', to: value + '-' + String(last).padStart(2, '0')};
}
function fotMonthSeries(entries, monthOf) {
  const totals = Object.create(null);
  for (const row of entries || []) {
    const month = monthOf(row);
    if (!/^\d{4}-\d{2}$/.test(month || '')) continue;
    const amount = Number(row && row.fact);
    if (!Number.isFinite(amount)) continue;
    totals[month] = (totals[month] || 0) + amount;
  }
  return Object.keys(totals).sort().map(month => ({month, total: totals[month]}));
}
