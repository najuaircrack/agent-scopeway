export type ParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string };

export type JobState =
  | { readonly kind: 'queued'; readonly enqueuedAt: string }
  | { readonly kind: 'running'; readonly workerId: string }
  | { readonly kind: 'done'; readonly exitCode: number };

export function parseJobState(input: unknown): ParseResult<JobState> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: 'Expected an object.' };
  }
  const record = input as Record<string, unknown>;
  if (record.kind === 'queued' && typeof record.enqueuedAt === 'string' && record.enqueuedAt.trim()) {
    return { ok: true, value: { kind: 'queued', enqueuedAt: record.enqueuedAt } };
  }
  if (record.kind === 'running' && typeof record.workerId === 'string' && record.workerId.trim()) {
    return { ok: true, value: { kind: 'running', workerId: record.workerId } };
  }
  if (record.kind === 'done' && typeof record.exitCode === 'number' && Number.isInteger(record.exitCode)) {
    return { ok: true, value: { kind: 'done', exitCode: record.exitCode } };
  }
  return { ok: false, error: 'Unrecognized or incomplete job state.' };
}

function assertNever(value: never): never {
  throw new Error(`Unhandled state: ${JSON.stringify(value)}`);
}

export function describeJobState(state: JobState): string {
  switch (state.kind) {
    case 'queued':
      return `Queued since ${state.enqueuedAt}`;
    case 'running':
      return `Running on ${state.workerId}`;
    case 'done':
      return `Completed with exit code ${state.exitCode}`;
    default:
      return assertNever(state);
  }
}
