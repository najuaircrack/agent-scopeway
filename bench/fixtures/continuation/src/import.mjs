export function parseImport(text) {
  const lines = text.trim().split('\n');
  if (lines[0] !== 'id,name,quantity') return { records: [], errors: [{ line: 1, code: 'invalid-header' }] };
  const records = [], errors = [];
  for (const [index, line] of lines.slice(1).filter(Boolean).entries()) {
    const [id, name, raw] = line.split(',').map(value => value.trim());
    const quantity = parseInt(raw, 10);
    if (!id || !name || !Number.isSafeInteger(quantity) || quantity < 1) errors.push({ line: index + 2, code: 'invalid-row' });
    else records.push({ id, name, quantity });
  }
  return { records, errors };
}
