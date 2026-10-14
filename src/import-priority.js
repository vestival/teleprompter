import { ActionError } from './actions.js';

const ID = /^[A-Z]+-?\d+$/;

// First cell of a CSV line; handles a quoted cell that may contain commas.
function firstCell(line) {
  const t = line.trimStart();
  if (t.startsWith('"')) {
    const end = t.indexOf('"', 1);
    return (end === -1 ? t.slice(1) : t.slice(1, end)).trim();
  }
  return t.split(',')[0].trim();
}

// parseIds(text, 'csv'|'json') -> unique ids in order. csv: first column; a first row that is not an id is a header.
export function parseIds(text, format) {
  let ids;
  if (format === 'json') {
    let data;
    try { data = JSON.parse(text); } catch { throw new ActionError('bad_request', 'invalid JSON'); }
    if (!Array.isArray(data)) throw new ActionError('bad_request', 'JSON must be an array of ids or {id} objects');
    ids = data.map((x) => (typeof x === 'string' ? x : x?.id)).filter((x) => typeof x === 'string').map((x) => x.trim());
  } else if (format === 'csv') {
    const cells = String(text).split(/\r?\n/).filter((l) => l.trim()).map(firstCell);
    ids = cells.length && !ID.test(cells[0]) ? cells.slice(1) : cells;
  } else {
    throw new ActionError('bad_request', 'format must be csv or json');
  }
  return [...new Set(ids.filter(Boolean))];
}
