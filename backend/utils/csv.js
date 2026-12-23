// Values starting with = + - @ would run as formulas in a spreadsheet, so they are quoted as text.
function cell(value) {
  if (value == null) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (typeof value !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// columns: [[header, row => value], ...]
function toCsv(columns, rows) {
  const lines = [columns.map(([h]) => cell(h)).join(',')];
  rows.forEach((row) => lines.push(columns.map(([, get]) => cell(get(row))).join(',')));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function sendCsv(res, filename, columns, rows) {
  res.set('Content-Type', 'text/csv; charset=utf-8');
  res.set('Content-Disposition', `attachment; filename="${filename}"`);
  res.set('Cache-Control', 'no-store');
  return res.send(toCsv(columns, rows));
}

module.exports = { toCsv, sendCsv };
