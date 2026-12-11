import { assert, execute, exists, readText, safePath, writeAtomic } from './lib.mjs';

const ANSI_PATTERN = /\x1B(?:[@-Z\\-_]|\[[0-?]*[ -/]*[@-~])/g;
const SIGNAL_PATTERN = /\b(?:error|err!|fail|failed|failure|exception|panic|fatal|warn|warning|assert|traceback|not ok|enoent|eacces|typeerror|referenceerror|syntaxerror)\b|[✖✗×]|:\d+:\d+/i;

export function stripAnsi(text) {
  return String(text ?? '')
    .replace(ANSI_PATTERN, '')
    .replace(/\r\n/g, '\n')
    .replace(/^.*\r/gm, '');
}

export function compactOutput(rawText, { maxLines = 40 } = {}) {
  const limit = Math.max(10, Number(maxLines) || 40);
  const cleaned = stripAnsi(rawText);
  const rawLines = cleaned.split('\n');
  if (rawLines.length > 0 && rawLines[rawLines.length - 1] === '') rawLines.pop();

  if (rawLines.length <= limit) {
    return {
      totalLines: rawLines.length,
      shownLines: rawLines.length,
      omittedLines: 0,
      lines: rawLines
    };
  }

  const keep = new Set();
  const headCount = Math.min(5, Math.floor(limit * 0.2));
  const tailCount = Math.min(10, Math.floor(limit * 0.3));

  for (let i = 0; i < headCount; i++) keep.add(i);
  for (let i = Math.max(0, rawLines.length - tailCount); i < rawLines.length; i++) keep.add(i);

  for (let i = headCount; i < rawLines.length - tailCount && keep.size < limit; i++) {
    if (SIGNAL_PATTERN.test(rawLines[i])) {
      keep.add(i);
      if (i + 1 < rawLines.length - tailCount && keep.size < limit && rawLines[i + 1].trim()) {
        keep.add(i + 1);
      }
    }
  }

  const ordered = [...keep].sort((a, b) => a - b);
  const lines = [];
  for (let idx = 0; idx < ordered.length; idx++) {
    const lineNo = ordered[idx];
    if (idx > 0 && lineNo > ordered[idx - 1] + 1) {
      const gap = lineNo - ordered[idx - 1] - 1;
      lines.push(`... (${gap} lines omitted) ...`);
    }
    lines.push(rawLines[lineNo]);
  }

  return {
    totalLines: rawLines.length,
    shownLines: ordered.length,
    omittedLines: rawLines.length - ordered.length,
    lines
  };
}

export async function runCompact(root, commandArgs, { maxLines = 40, out = '.work/last-run.log', timeoutMs = 180000 } = {}) {
  assert(Array.isArray(commandArgs) && commandArgs.length > 0, 'Provide a command to run, e.g. `scopeway run -- npm test`');
  const [executable, ...args] = commandArgs;
  const execution = await execute(executable, args, {
    cwd: root,
    timeoutMs,
    maxOutputBytes: 4 * 1024 * 1024
  });

  const combined = [execution.output, execution.errorOutput].filter(Boolean).join('\n');
  const cleaned = stripAnsi(combined);
  writeAtomic(root, out, cleaned.endsWith('\n') || !cleaned ? cleaned : `${cleaned}\n`);

  const summary = compactOutput(cleaned, { maxLines });
  return {
    schemaVersion: 2,
    kind: 'compact-run',
    command: commandArgs.join(' '),
    exitCode: execution.exitCode,
    passed: execution.exitCode === 0 && !execution.timedOut,
    elapsedMs: execution.elapsedMs,
    totalLines: summary.totalLines,
    shownLines: summary.shownLines,
    omittedLines: summary.omittedLines,
    logFile: out,
    ...(summary.omittedLines > 0
      ? { hint: `Use \`scopeway search "<query>" --file ${out}\` to inspect omitted lines.` }
      : {}),
    output: summary.lines
  };
}

function tokenize(text) {
  return (String(text ?? '').toLowerCase().match(/[a-z0-9_./:-]+/g) ?? []).filter(token => token.length >= 2);
}

export function searchFile(root, { file = '.work/last-run.log', query, limit = 5, chunkLines = 12 } = {}) {
  assert(typeof query === 'string' && query.trim().length > 0, 'Provide a non-empty search query');
  const target = safePath(root, file);
  assert(exists(target), `File not found: ${file}`);

  const queryTerms = [...new Set(tokenize(query))];
  assert(queryTerms.length > 0, 'Search query must contain at least one searchable term');

  const cleaned = stripAnsi(readText(root, file));
  const lines = cleaned.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();

  const size = Math.max(4, Number(chunkLines) || 12);
  const chunks = [];
  for (let start = 0; start < lines.length; start += size) {
    const slice = lines.slice(start, start + size);
    const text = slice.join('\n');
    const tokens = tokenize(text);
    const freq = new Map();
    for (const token of tokens) freq.set(token, (freq.get(token) ?? 0) + 1);
    chunks.push({
      startLine: start + 1,
      endLine: start + slice.length,
      text,
      length: tokens.length,
      freq
    });
  }

  const totalChunks = chunks.length;
  const avgLen = totalChunks > 0 ? chunks.reduce((sum, c) => sum + c.length, 0) / totalChunks : 1;
  const k1 = 1.5;
  const b = 0.75;

  const docFreq = new Map();
  for (const term of queryTerms) {
    let df = 0;
    for (const chunk of chunks) {
      if (chunk.freq.has(term)) df++;
    }
    docFreq.set(term, df);
  }

  const scored = [];
  for (const chunk of chunks) {
    let score = 0;
    for (const term of queryTerms) {
      const tf = chunk.freq.get(term) ?? 0;
      if (tf === 0) continue;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));
      score += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (chunk.length / (avgLen || 1)))));
    }
    if (score > 0) {
      scored.push({
        startLine: chunk.startLine,
        endLine: chunk.endLine,
        score: Number(score.toFixed(3)),
        snippet: chunk.text
      });
    }
  }

  scored.sort((a, bItem) => bItem.score - a.score || a.startLine - bItem.startLine);
  const topK = Math.max(1, Number(limit) || 5);

  return {
    schemaVersion: 2,
    kind: 'context-search',
    file,
    query,
    totalLines: lines.length,
    totalChunks,
    matchedChunks: scored.length,
    results: scored.slice(0, topK)
  };
}
