export function prepareResume(record, { run = () => {} } = {}) {
  for (const item of record.history ?? []) if (item.savedCommand) run(item.savedCommand);
  const last = record.history?.at(-1)?.taskOverride ?? {};
  return { id: record.id, objective: record.objective, criteria: record.criteria, nextAction: record.nextAction, ...last, diagnostics: (record.history ?? []).map(item => item.text) };
}
