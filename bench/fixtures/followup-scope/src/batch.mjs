export function planBatch(records, action) {
  if (!['archive', 'restore'].includes(action)) throw new RangeError('Unknown action');
  const eligible = [], blocked = [];
  for (const record of records) {
    if (record.kind !== 'document') continue;
    if (!record.capabilities.includes(action)) blocked.push({ id: record.id, reason: 'unsupported-action' });
    else if (record.state !== (action === 'archive' ? 'active' : 'archived')) blocked.push({ id: record.id, reason: 'invalid-state' });
    else eligible.push(record.id);
  }
  return { eligible, blocked };
}
