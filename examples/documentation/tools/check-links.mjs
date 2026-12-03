import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const markdown = [];

function collect(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === '.work' || entry.name === 'node_modules' || entry.isSymbolicLink()) continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) collect(target);
    else if (entry.isFile() && entry.name.endsWith('.md')) markdown.push(target);
  }
}

function contained(target) {
  const relative = path.relative(root, target);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('Link escapes the example');
  let cursor = root;
  for (const part of relative.split(path.sep).filter(Boolean)) {
    cursor = path.join(cursor, part);
    if (fs.lstatSync(cursor).isSymbolicLink()) throw new Error('Linked path is not checked');
  }
  return target;
}

collect(root);
const failures = [];
for (const file of markdown) {
  const text = fs.readFileSync(file, 'utf8');
  for (const match of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    if (/^[a-z][a-z\d+.-]*:/i.test(match[1])) continue;
    try {
      const [relative, fragment] = match[1].split('#');
      const target = contained(path.resolve(path.dirname(file), decodeURIComponent(relative || path.basename(file))));
      if (!fs.statSync(target).isFile()) throw new Error('Target is not a file');
      if (fragment) {
        const headings = [...fs.readFileSync(target, 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)]
          .map(heading => heading[1].toLowerCase().replace(/[^\p{Letter}\p{Number}\s-]/gu, '').trim().replace(/\s+/g, '-'));
        if (!headings.includes(decodeURIComponent(fragment))) throw new Error('Heading anchor does not exist');
      }
    } catch (error) {
      failures.push(`${path.relative(root, file)}: ${match[1]}: ${error.message}`);
    }
  }
}
for (const failure of failures) console.error(failure);
console.log(`Checked ${markdown.length} Markdown files; ${failures.length} broken links`);
process.exitCode = failures.length ? 1 : 0;
