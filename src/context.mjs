import fs from 'node:fs';
import { recordCompaction } from './analytics.mjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { assert, ensure, execute, replaceFile, safePath } from './lib.mjs';

const ANSI_PATTERN = /\x1B(?:\[[0-?]*[ -/]*[@-~]|[@-Z\\-_])/g;
const SIGNAL_PATTERN = /\b(?:error|err!|fail|failed|failure|exception|panic|fatal|warn|warning|assert|traceback|not ok|enoent|eacces|typeerror|referenceerror|syntaxerror)\b|[✖✗×]|:\d+:\d+/i;

export function stripAnsi(text) {
  return String(text ?? '')
    .replace(ANSI_PATTERN, '')
    .replace(/\r\n/g, '\n')
    .replace(/^.*\r/gm, '');
}

function collectSummary(maxLines) {
  const limit = Math.min(1000, Math.max(10, Math.trunc(Number(maxLines) || 40)));
  const headCount = Math.min(5, Math.floor(limit * 0.2));
  const tailCount = Math.min(10, Math.floor(limit * 0.3));
  const middleLimit = limit - headCount - tailCount;
  const first = [];
  const tail = [];
  const signals = [];
  let totalLines = 0;
  let keepNext = false;

  return {
    add(line) {
      const index = totalLines++;
      const shown = line.length <= 1000 ? line : line.slice(0, 1000) + '…';
      const entry = { index, line: shown };
      if (index < limit) first.push(entry);
      tail.push(entry);
      if (tail.length > tailCount) tail.shift();
      if (index >= headCount && signals.length < middleLimit) {
        const signal = SIGNAL_PATTERN.test(line);
        if (signal || (keepNext && line.trim())) signals.push(entry);
        keepNext = signal;
      }
    },
    finish() {
      const selected = totalLines <= limit
        ? first
        : [
            ...first.slice(0, headCount),
            ...signals.filter(entry => entry.index < totalLines - tailCount),
            ...tail
          ];
      const lines = [];
      let previous = -1;
      for (const { index, line } of selected) {
        const gap = index - previous - 1;
        if (gap > 0) lines.push('... (' + gap + ' lines omitted) ...');
        lines.push(line);
        previous = index;
      }
      return { totalLines, shownLines: selected.length, omittedLines: totalLines - selected.length, lines };
    }
  };
}

export function compactOutput(rawText, { maxLines = 40 } = {}) {
  const collector = collectSummary(maxLines);
  const lines = stripAnsi(rawText).split('\n');
  if (lines.at(-1) === '') lines.pop();
  for (const line of lines) collector.add(line);
  return collector.finish();
}

async function* logLines(file) {
  const input = typeof file === 'string'
    ? fs.createReadStream(file, { encoding: 'utf8' })
    : file.createReadStream({ encoding: 'utf8', start: 0, autoClose: false });
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) yield stripAnsi(line);
  } finally {
    lines.close();
    if (typeof file === 'string') input.destroy();
  }
}

export async function runCompact(root, commandArgs, { maxLines = 40, out = '.work/last-run.log', timeoutMs = 180000 } = {}) {
  assert(Array.isArray(commandArgs) && commandArgs.length > 0, 'Provide a command to run, e.g. scopeway run -- npm test');
  const [executable, ...args] = commandArgs;
  const target = safePath(root, out);
  ensure(path.dirname(target));
  const temporary = target + '.' + randomUUID() + '.tmp';
  const descriptor = fs.openSync(temporary, 'wx', 0o600);
  let execution;
  let launchError;
  try {
    try {
      execution = await execute(executable, args, { cwd: root, timeoutMs, outputFd: descriptor });
      if (execution.timedOut) fs.writeSync(descriptor, '\nScopeway: command timed out.\n');
    } catch (error) {
      launchError = error.message;
      execution = error.execution ?? { exitCode: null, elapsedMs: 0 };
      fs.writeSync(descriptor, 'Scopeway: ' + launchError + '\n');
    } finally {
      fs.closeSync(descriptor);
    }

    const collector = collectSummary(maxLines);
    for await (const line of logLines(temporary)) collector.add(line);
    const summary = collector.finish();
    const rawBytes = fs.statSync(temporary).size;
    replaceFile(temporary, target);
    const usage = recordCompaction(root, rawBytes, Buffer.byteLength(summary.lines.join('\n')));
    return {
      schemaVersion: 2,
      kind: 'compact-run',
      command: commandArgs.join(' '),
      exitCode: execution.exitCode,
      passed: !launchError && execution.exitCode === 0 && !execution.timedOut,
      timedOut: Boolean(execution.timedOut),
      ...(launchError ? { launchError } : {}),
      elapsedMs: execution.elapsedMs,
      totalLines: summary.totalLines,
      shownLines: summary.shownLines,
      omittedLines: summary.omittedLines,
      logFile: out,
      usage,
      ...(summary.omittedLines > 0 ? { hint: 'Use scopeway search "<query>" --file ' + out + ' to inspect omitted lines.' } : {}),
      output: summary.lines
    };
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

function words(text) {
  return text.toLowerCase().matchAll(/[\p{L}\p{N}_./:-]{2,}/gu);
}

async function* logChunks(file, size, terms, includeText) {
  let endLine = 0;
  let startLine = 1;
  let length = 0;
  let frequency = new Map();
  let lines = [];
  for await (const line of logLines(file)) {
    endLine++;
    if (includeText) lines.push(line.slice(0, 1000));
    for (const [word] of words(line)) {
      length++;
      if (terms.has(word)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    }
    if (endLine - startLine + 1 === size) {
      yield { startLine, endLine, length, frequency, lines };
      startLine = endLine + 1;
      length = 0;
      frequency = new Map();
      lines = [];
    }
  }
  if (endLine >= startLine) yield { startLine, endLine, length, frequency, lines };
}

export async function searchFile(root, { file = '.work/last-run.log', query, limit = 5, chunkLines = 12 } = {}) {
  assert(typeof query === 'string' && query.trim().length > 0, 'Provide a non-empty search query');
  const target = safePath(root, file, { allowMissing: false });
  const terms = new Set([...words(query)].map(([word]) => word));
  assert(terms.size > 0, 'Search query must contain at least one searchable term');

  const size = Math.min(1000, Math.max(4, Math.trunc(Number(chunkLines) || 12)));
  const topK = Math.min(100, Math.max(1, Math.trunc(Number(limit) || 5)));
  const handle = await fs.promises.open(target, 'r');
  try {
    assert((await handle.stat()).isFile(), 'Expected an ordinary log file');
    return { schemaVersion: 2, kind: 'context-search', file, query, ...await rankChunks(handle, terms, size, topK) };
  } finally {
    await handle.close();
  }
}

async function rankChunks(handle, terms, size, topK) {
  const docFreq = new Map();
  let totalLines = 0;
  let totalChunks = 0;
  let totalWords = 0;
  let matchedChunks = 0;

  for await (const chunk of logChunks(handle, size, terms, false)) {
    totalLines = chunk.endLine;
    totalChunks++;
    totalWords += chunk.length;
    if (chunk.frequency.size) matchedChunks++;
    for (const term of chunk.frequency.keys()) docFreq.set(term, (docFreq.get(term) ?? 0) + 1);
  }

  const results = [];
  const averageLength = totalWords / totalChunks || 1;
  if (matchedChunks > 0) {
    for await (const chunk of logChunks(handle, size, terms, true)) {
      if (!chunk.frequency.size) continue;
      let score = 0;
      for (const [term, frequency] of chunk.frequency) {
        const containing = docFreq.get(term);
        if (!containing) continue;
        const idf = Math.log(1 + (totalChunks - containing + 0.5) / (containing + 0.5));
        score += idf * ((frequency * 2.5) / (frequency + 1.5 * (0.25 + 0.75 * (chunk.length / averageLength))));
      }
      if (results.length === topK && score <= results.at(-1).score) continue;
      results.push({ startLine: chunk.startLine, endLine: chunk.endLine, score, snippet: chunk.lines.join('\n') });
      results.sort((a, b) => b.score - a.score || a.startLine - b.startLine);
      if (results.length > topK) results.pop();
    }
  }

  return {
    totalLines,
    totalChunks,
    matchedChunks,
    results: results.map(result => ({ ...result, score: Number(result.score.toFixed(3)) }))
  };
}
