import fs from 'node:fs';
import path from 'node:path';
import { assert, execute, exists, gitChangedFiles, gitExec, readText, safePath, slash } from './lib.mjs';
import { loadConfig } from './config.mjs';

const CODE_EXTENSIONS = new Set([
  '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts',
  '.py', '.go', '.rs', '.java', '.c', '.cpp', '.h', '.hpp', '.cs', '.rb', '.php', '.swift', '.kt'
]);
const SIZE_ONLY_EXTENSIONS = new Set(['.css', '.scss', '.html']);
const JS_TS_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts']);
const TEMP_ARTIFACT = /^(?:\.tmp[-._]?|tmp[-._]).+|(?:\.tmp|debug\.log)$/i;

const NARRATING_COMMENT = /^\s*(?:\/\/|#)\s*(?:import|export|define|create|initialize|set|get|return|check if|loop through|iterate over|increment|decrement|update the|call the)\b/i;
const RATIONALE_WORD = /\b(?:because|since|workaround|required|avoid|otherwise|prevent|invariant|quirk|safari|windows|linux|race)\b/i;
const DIRECTIVE_COMMENT = /^\s*(?:\/\/|#)\s*(?:@ts-|eslint-|prettier-|biome-|istanbul|c8\s|noqa|type:|region|endregion)/i;
const COMMENT_PLACEHOLDER = /\b(?:TODO|FIXME|XXX|PLACEHOLDER)\b/i;
const COMMENT_TRUNCATION = /(?:\.\.\.\s*(?:rest|existing|unchanged|more|omitted|remaining|similar|etc)\b|omitted\s+for\s+brevity|left\s+as\s+an?\s+exercise|implement\s+the\s+rest|same\s+as\s+above)/i;
const CODE_TOKENS = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|(\/\/.*|\/\*.*?(?:\*\/|$))/g;
const PYTHON_TOKENS = /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(#.*)/g;

function stubPatternFor(ext) {
  if (ext === '.rs') return /\b(?:todo|unimplemented)!\s*\(/;
  if (ext === '.py') return /\braise\s+NotImplementedError\b/;
  if (ext === '.go') return /\bpanic\(\s*["'`]not implemented/i;
  if (ext === '.java' || ext === '.cs') return /\bthrow\s+new\s+(?:UnsupportedOperationException|NotImplementedException)\s*\(/;
  return /throw\s+new\s+Error\(\s*['"`]not implemented/i;
}

export function scanWorkspaceHygiene(root) {
  const issues = [];
  if (!exists(root)) return issues;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.isFile() && TEMP_ARTIFACT.test(entry.name)) {
      issues.push({
        file: entry.name,
        line: 1,
        rule: 'temp-artifact',
        severity: 'warning',
        message: `Remove leftover temporary artifact "${entry.name}" from repository root.`
      });
    }
  }
  return issues;
}

function findUnusedNamedImports(content, file) {
  const issues = [];
  const importPattern = /(?:^|\r?\n)\s*import\s+(?:type\s+)?\{([^}]+)\}\s*from\s*['"][^'"]+['"]/g;
  let match;
  while ((match = importPattern.exec(content)) !== null) {
    const lineNumber = content.slice(0, match.index).split(/\r?\n/).length + (match[0].startsWith('\n') || match[0].startsWith('\r') ? 1 : 0);
    const names = match[1]
      .split(',')
      .map(part => part.trim().replace(/^type\s+/, ''))
      .filter(Boolean)
      .map(part => {
        const asMatch = /\bas\s+([A-Za-z_$][A-Za-z0-9_$]*)$/.exec(part);
        return asMatch ? asMatch[1] : part;
      })
      .filter(name => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name));
    for (const name of names) {
      const escaped = name.replace(/\$/g, '\\$');
      const occurrences = content.match(new RegExp(`(?<![A-Za-z0-9_$])${escaped}(?![A-Za-z0-9_$])`, 'g'))?.length ?? 0;
      if (occurrences <= 1) {
        issues.push({
          file,
          line: lineNumber,
          rule: 'unused-import',
          severity: 'warning',
          message: `Unused import "${name}"; remove it to keep code clean.`
        });
      }
    }
  }
  return issues;
}

function commentsIn(line, tokens) {
  return [...line.matchAll(tokens)].map(match => match[1]).filter(Boolean);
}

export function scanCodeHygiene(root, files, options = {}) {
  const maxCommentRatio = options.maxCommentRatio ?? 0.3;
  const maxFileLines = options.maxFileLines ?? 600;
  const disallowConsoleLog = options.disallowConsoleLog ?? false;
  const disallowPlaceholders = options.disallowPlaceholders ?? true;

  const issues = [];
  const checked = [];

  for (const rawFile of files) {
    const file = slash(rawFile);
    const ext = path.extname(file).toLowerCase();
    const tokens = ext === '.py' ? PYTHON_TOKENS : CODE_TOKENS;
    const isCode = CODE_EXTENSIONS.has(ext);
    const isSizeOnly = SIZE_ONLY_EXTENSIONS.has(ext);
    if (!isCode && !isSizeOnly) continue;
    if (!exists(safePath(root, file))) continue;
    const isTestFile = /(?:^|\/)(?:tests?|__tests__)\/|\.(?:test|spec)\.[^.]+$/i.test(file);
    const stubPattern = stubPatternFor(ext);

    const content = readText(root, file);
    const lines = content.split(/\r?\n/);
    checked.push(file);

    if (lines.length > maxFileLines && !isTestFile) {
      issues.push({
        file,
        line: 1,
        rule: 'max-file-lines',
        severity: 'warning',
        message: `File has ${lines.length} lines (limit ${maxFileLines}); consider splitting by responsibility.`
      });
    }

    if (isSizeOnly) continue;
    if (JS_TS_EXTENSIONS.has(ext) && !isTestFile) {
      issues.push(...findUnusedNamedImports(content, file));
    }

    let commentLines = 0;
    let codeLines = 0;
    let inBlockComment = false;

    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      const trimmed = line.trim();
      if (!trimmed) continue;

      let isCommentLine = false;
      let comments = [];
      if (inBlockComment) {
        isCommentLine = true;
        commentLines++;
        const end = trimmed.indexOf('*/');
        comments = end === -1 ? [trimmed] : [trimmed.slice(0, end + 2), ...commentsIn(trimmed.slice(end + 2), tokens)];
      } else if (trimmed.startsWith('/*')) {
        isCommentLine = true;
        if (!trimmed.startsWith('/**')) commentLines++;
        comments = commentsIn(trimmed, tokens);
      } else if (trimmed.startsWith('//') || (ext === '.py' && trimmed.startsWith('#'))) {
        isCommentLine = true;
        comments = [trimmed];
        if (!DIRECTIVE_COMMENT.test(trimmed)) commentLines++;
        if (NARRATING_COMMENT.test(trimmed) && !RATIONALE_WORD.test(trimmed) && !DIRECTIVE_COMMENT.test(trimmed)) {
          issues.push({
            file,
            line: index + 1,
            rule: 'narrating-comment',
            severity: 'warning',
            message: `Remove obvious narrating comment: "${trimmed.slice(0, 70)}"`
          });
        }
      } else {
        codeLines++;
        comments = commentsIn(trimmed, tokens);
      }
      inBlockComment = comments.some(comment => comment.startsWith('/*') && !comment.endsWith('*/')) ||
        (inBlockComment && !trimmed.includes('*/'));

      if (disallowPlaceholders && !isTestFile && (comments.some(comment => COMMENT_PLACEHOLDER.test(comment)) || (!isCommentLine && stubPattern.test(line)))) {
        issues.push({
          file,
          line: index + 1,
          rule: 'placeholder',
          severity: 'error',
          message: 'Unresolved placeholder, TODO, or unimplemented stub found in code.'
        });
      }

      const truncation = comments.find(comment => COMMENT_TRUNCATION.test(comment));
      if (disallowPlaceholders && !isTestFile && truncation) {
        issues.push({
          file,
          line: index + 1,
          rule: 'lazy-truncation',
          severity: 'error',
          message: `Lazy truncation comment found ("${truncation.slice(0, 70)}"); write the full implementation.`
        });
      }

      if (disallowConsoleLog && !isTestFile && !isCommentLine && /\bconsole\.log\s*\(/.test(line)) {
        issues.push({
          file,
          line: index + 1,
          rule: 'debug-log',
          severity: 'error',
          message: 'Remove debug console.log statement.'
        });
      }
    }

    if (codeLines >= 20) {
      const ratio = commentLines / (commentLines + codeLines);
      if (ratio > maxCommentRatio) {
        issues.push({
          file,
          line: 1,
          rule: 'excessive-comments',
          severity: 'warning',
          message: `Comment ratio is ${Math.round(ratio * 100)}% (limit ${Math.round(maxCommentRatio * 100)}%); keep code self-explanatory.`
        });
      }
    }
  }

  const errors = issues.filter(issue => issue.severity === 'error');
  const warnings = issues.filter(issue => issue.severity === 'warning');
  return {
    passed: errors.length === 0,
    checkedFiles: checked,
    errors: errors.length,
    warnings: warnings.length,
    issues
  };
}

export async function runCheck(root, { only, files, base, hygiene: enableHygiene, strict = false } = {}) {
  const config = loadConfig(root);
  const selectedIds = only ? [only] : Object.keys(config.commands);
  const commandResults = [];

  for (const commandId of selectedIds) {
    const command = config.commands[commandId];
    assert(command, `Unknown configured command: ${commandId}`);
    const cwd = safePath(root, command.cwd ?? '.', { allowRoot: true, allowMissing: false });
    const result = await execute(command.executable, command.args, { cwd });
    commandResults.push({
      id: commandId,
      passed: result.exitCode === 0 && !result.timedOut,
      exitCode: result.exitCode,
      timedOut: result.timedOut,
      elapsedMs: result.elapsedMs,
      ...(result.exitCode !== 0 || result.timedOut ? { output: result.output.slice(-2000), errorOutput: result.errorOutput.slice(-2000) } : {})
    });
  }

  const runHygiene = enableHygiene !== false && config.hygiene?.enabled !== false;
  let hygieneResult = null;
  if (runHygiene) {
    let targetFiles = files?.length ? files : [];
    if (!targetFiles.length) {
      targetFiles = await gitChangedFiles(root, base);
      if (!targetFiles.length && base === undefined) {
        const previous = await gitExec(root, ['rev-parse', '--verify', 'HEAD^'], { codes: [0, 128] });
        if (previous.exitCode === 0) targetFiles = await gitChangedFiles(root, previous.output.trim());
      }
    }
    hygieneResult = scanCodeHygiene(root, targetFiles, config.hygiene);
    const workspaceIssues = scanWorkspaceHygiene(root);
    if (workspaceIssues.length > 0) {
      hygieneResult.issues.push(...workspaceIssues);
      hygieneResult.warnings += workspaceIssues.length;
    }
  }

  const commandsPassed = commandResults.every(item => item.passed);
  const hygienePassed = !hygieneResult || (hygieneResult.passed && (!strict || hygieneResult.warnings === 0));

  return {
    schemaVersion: 2,
    kind: 'scopeway-check',
    passed: commandsPassed && hygienePassed,
    commands: commandResults,
    hygiene: hygieneResult
  };
}
