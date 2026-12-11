import path from 'node:path';
import { slash } from './lib.mjs';

function outcomes(cases, contract, complete) {
  return {
    suitePassed: complete && cases.length > 0 && cases.every(test => test.status !== 'failed'),
    tests: contract.requirements.map(({ test }) => {
      const matches = cases.filter(row => row.name === test.name && (!test.file || row.file === test.file));
      const status = matches.length === 0 ? 'missing' : matches.length > 1 ? 'ambiguous' : matches[0].status;
      return { ...test, status };
    })
  };
}

function xmlValue(text) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return text.replace(/&([^;]+);/g, (_, entity) => {
    if (Object.hasOwn(entities, entity)) return entities[entity];
    if (/^#(?:\d+|x[0-9a-f]+)$/i.test(entity)) {
      const hex = entity[1].toLowerCase() === 'x';
      const value = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (value > 0 && value <= 0x10ffff && (value < 0xd800 || value > 0xdfff)) return String.fromCodePoint(value);
    }
    throw new Error('Invalid XML entity: ' + entity);
  });
}

function xmlAttributes(text) {
  const attributes = Object.create(null);
  const pattern = /\s+([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let offset = 0;
  while (text.slice(offset).trim()) {
    pattern.lastIndex = offset;
    const match = pattern.exec(text);
    if (!match || Object.hasOwn(attributes, match[1])) throw new Error('Invalid XML attributes');
    attributes[match[1]] = xmlValue(match[2] ?? match[3]);
    offset = pattern.lastIndex;
  }
  return attributes;
}

function reportFile(file, root) {
  if (!file) return null;
  const normalized = slash(file);
  if (path.posix.isAbsolute(normalized) || path.win32.isAbsolute(normalized)) {
    if (!root || !path.isAbsolute(normalized)) return null;
    return slash(path.relative(root, normalized));
  }
  return path.posix.normalize(normalized);
}

export function parseJunitXml(xmlText, contract, { root } = {}) {
  const tokens = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<\/?[A-Za-z_][\w:.-]*(?:"[^"]*"|'[^']*'|[^<>"'])*>|[^<]+/g;
  const cases = [];
  const stack = [];
  let end = 0;
  let complete = true;
  let hasRoot = false;
  let reportedFailure = false;
  let activeCase;
  try {
    for (const match of xmlText.matchAll(tokens)) {
      if (match.index !== end) throw new Error('Invalid XML markup');
      const token = match[0];
      end = match.index + token.length;
      if (!token.startsWith('<') || /^<(?:!--|!\[CDATA\[|\?)/.test(token)) {
        if (!token.startsWith('<') && !stack.length && token.trim()) throw new Error('Unexpected XML text');
        continue;
      }
      const [, closing, qualified, rawAttrs] = /^<(\/?)([A-Za-z_][\w:.-]*)([\s\S]*)>$/.exec(token);
      const name = qualified.split(':').at(-1);
      if (closing) {
        const element = stack.pop();
        if (rawAttrs.trim() || element?.qualified !== qualified) throw new Error('Mismatched XML tag');
        if (element.expected !== undefined && cases.length - element.first !== element.expected) complete = false;
        if (name === 'testcase') activeCase = undefined;
        continue;
      }
      const selfClosing = rawAttrs.endsWith('/');
      const attrs = xmlAttributes(selfClosing ? rawAttrs.slice(0, -1) : rawAttrs);
      const parent = stack.at(-1)?.name;
      if (!stack.length) {
        if (hasRoot || !['testsuite', 'testsuites'].includes(name)) throw new Error('Expected a JUnit suite');
        hasRoot = true;
      }
      const element = { qualified, name, first: cases.length };
      if (name === 'testsuite' || name === 'testsuites') {
        if (parent && parent !== 'testsuite' && parent !== 'testsuites') throw new Error('Unexpected JUnit suite');
        if (attrs.tests !== undefined) {
          if (!/^\d+$/.test(attrs.tests)) throw new Error('Invalid JUnit test count');
          element.expected = Number(attrs.tests);
          if (selfClosing && element.expected !== 0) complete = false;
        }
        reportedFailure ||= Number(attrs.failures) > 0 || Number(attrs.errors) > 0;
      } else if (name === 'testcase') {
        if (parent !== 'testsuite' || activeCase || typeof attrs.name !== 'string' || !attrs.name.trim()) throw new Error('Invalid JUnit testcase');
        const test = { name: attrs.name, file: reportFile(attrs.file, root), status: 'passed' };
        cases.push(test);
        if (!selfClosing) activeCase = test;
      } else if ((name === 'failure' || name === 'error') && parent === 'testcase') {
        activeCase.status = 'failed';
      } else if ((name === 'failure' || name === 'error') && ['testsuite', 'testsuites'].includes(parent)) {
        reportedFailure = true;
      } else if (name === 'skipped' && parent === 'testcase' && activeCase.status === 'passed') {
        activeCase.status = 'skipped';
      }
      if (!selfClosing) stack.push(element);
    }
  } catch {
    complete = false;
  }
  return outcomes(cases, contract, complete && hasRoot && end === xmlText.length && !stack.length && !reportedFailure);
}

export function parseTapOutput(tapText, contract) {
  const cases = [];
  const scopes = new Map();
  const root = { points: 0, plan: null };
  scopes.set(0, root);
  let complete = true;
  let diagnostic;

  for (const line of tapText.split(/\r?\n/)) {
    const indent = /^\s*/.exec(line)[0].length;
    const content = line.trim();
    if (diagnostic !== undefined) {
      if (indent === diagnostic && content === '...') diagnostic = undefined;
      continue;
    }
    if (content === '---') {
      diagnostic = indent;
      continue;
    }
    if (/^Bail out!/i.test(content)) {
      complete = false;
      break;
    }
    const plan = /^1\.\.(\d+)(?:\s+#.*)?$/.exec(content);
    const point = /^(ok|not ok)(?:\s+|$)(.*)$/.exec(content);
    if (!plan && !point) continue;

    for (const [depth, scope] of scopes) {
      if (depth > indent) {
        complete &&= scope.plan === scope.points;
        scopes.delete(depth);
      }
    }
    if (!scopes.has(indent)) scopes.set(indent, { points: 0, plan: null });
    const scope = scopes.get(indent);
    if (plan) {
      if (scope.plan !== null) complete = false;
      scope.plan = Number(plan[1]);
    } else {
      scope.points++;
      let description = point[2];
      const number = /^(\d+)(?:\s+|$)/.exec(description);
      if (number) {
        complete &&= Number(number[1]) === scope.points;
        description = description.slice(number[0].length);
      }
      description = description.replace(/^-\s*/, '').trim();
      const directive = /(?:^|\s+)#\s*(?:SKIP|TODO)\b/i.exec(description);
      const name = (directive ? description.slice(0, directive.index) : description).trim();
      const status = directive ? 'skipped' : point[1] === 'ok' ? 'passed' : 'failed';
      cases.push({ name, status });
    }
  }

  for (const scope of scopes.values()) complete &&= scope.plan === scope.points;
  return outcomes(cases, contract, complete && root.points > 0 && diagnostic === undefined);
}
