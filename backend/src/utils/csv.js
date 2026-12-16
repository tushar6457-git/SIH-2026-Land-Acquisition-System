/**
 * RFC 4180 CSV serializer with UTF-8 BOM (Excel Hindi support), CRLF line endings,
 * and spreadsheet formula-injection neutralization.
 */

const UTF8_BOM = '\uFEFF';
const FORMULA_PREFIX_RE = /^[\s]*[=+\-@\t\r]/;

function sanitizeCsvCell(value) {
  const raw = String(value ?? '');
  const singleLine = raw.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const neutralized =
    FORMULA_PREFIX_RE.test(raw) || FORMULA_PREFIX_RE.test(singleLine)
      ? `'${singleLine}`
      : singleLine;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

function buildCsv(headers, rows, options = { includeBom: true }) {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  const body = lines.join('\r\n');
  return options.includeBom ? `${UTF8_BOM}${body}` : body;
}

module.exports = {
  UTF8_BOM,
  sanitizeCsvCell,
  buildCsv
};
