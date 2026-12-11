import path from 'node:path';
import { exists, gitDiffBase, gitExec, readText, safePath } from './lib.mjs';
import { matchBlueprints } from './blueprints.mjs';

function areaOf(file) {
  const parts = file.split('/');
  return parts.length === 1 ? 'root' : parts[0];
}

function nodeId(label) {
  return 'n_' + label.replace(/[^a-zA-Z0-9]/g, '_');
}

function relativeImports(file, content, changedSet) {
  const edges = [];
  const dir = path.posix.dirname(file);
  const pattern = /\b(?:import|export)\s+(?:[^;"'`]*?\s+from\s*)?["'](\.[^"'\r\n]+)["']/g;
  let match;
  while ((match = pattern.exec(content)) !== null) {
    const resolved = path.posix.normalize(path.posix.join(dir, match[1]));
    for (const candidate of [resolved, `${resolved}.mjs`, `${resolved}.js`, `${resolved}.ts`, `${resolved}.tsx`]) {
      if (changedSet.has(candidate) && candidate !== file) {
        edges.push({ from: file, to: candidate });
        break;
      }
    }
  }
  return edges;
}

export async function generateExplain(root, { base } = {}) {
  const ref = await gitDiffBase(root, base);
  const [nameStatus, numstat, untracked] = await Promise.all([
    gitExec(root, ['diff', '--relative', '--name-status', '-z', ref, '--']),
    gitExec(root, ['diff', '--relative', '--numstat', '-z', ref, '--']),
    base === undefined ? gitExec(root, ['ls-files', '--others', '--exclude-standard', '-z', '--']) : { output: '' }
  ]);

  const stats = new Map();
  const counts = numstat.output.split('\0');
  for (let index = 0; index < counts.length - 1; index++) {
    const [, added, removed, current] = /^(.*?)\t(.*?)\t([\s\S]*)$/.exec(counts[index]);
    const file = current || counts[index += 2];
    stats.set(file, { added: Number(added) || 0, removed: Number(removed) || 0 });
  }

  const entries = [];
  const changed = nameStatus.output.split('\0');
  for (let index = 0; index < changed.length - 1;) {
    const status = changed[index++][0];
    if (status === 'R' || status === 'C') index++;
    const file = changed[index++];
    const delta = stats.get(file) ?? { added: 0, removed: 0 };
    entries.push({ status, file, ...delta });
  }
  for (const file of untracked.output.split('\0').filter(Boolean)) {
    entries.push({ status: 'A', file, added: 0, removed: 0 });
  }

  const byArea = new Map();
  for (const entry of entries) {
    const area = areaOf(entry.file);
    if (!byArea.has(area)) byArea.set(area, []);
    byArea.get(area).push(entry);
  }

  const allFiles = entries.map(item => item.file);
  const changedSet = new Set(allFiles);
  const importEdges = [];
  for (const file of allFiles) {
    if (!/\.(?:[cm]?js|[cm]?ts|jsx|tsx)$/i.test(file)) continue;
    if (!exists(safePath(root, file))) continue;
    importEdges.push(...relativeImports(file, readText(root, file), changedSet));
  }

  const matchedBlueprints = allFiles.length ? matchBlueprints(root, allFiles).matches : [];
  const totalAdded = entries.reduce((sum, item) => sum + item.added, 0);
  const totalRemoved = entries.reduce((sum, item) => sum + item.removed, 0);

  const areas = [...byArea.entries()].map(([name, items]) => ({
    area: name,
    count: items.length,
    files: items
  }));

  const mermaidLines = ['flowchart LR'];
  if (importEdges.length > 0 && importEdges.length <= 20) {
    for (const edge of importEdges) {
      mermaidLines.push(`    ${nodeId(edge.from)}["${edge.from}"] --> ${nodeId(edge.to)}["${edge.to}"]`);
    }
  } else {
    mermaidLines.push('    Change["Current Change"]');
    for (const group of areas) {
      mermaidLines.push(`    Change --> ${nodeId(group.area)}["${group.area} (${group.count} file${group.count === 1 ? '' : 's'})"]`);
    }
  }

  const markdownLines = [
    '## How This Change Fits Together',
    '',
    entries.length === 0
      ? 'No uncommitted changes found (pass `--base <commit>` to explain a committed range).'
      : `Changed **${entries.length}** file${entries.length === 1 ? '' : 's'} across **${areas.length}** area${areas.length === 1 ? '' : 's'} (\`+${totalAdded} / -${totalRemoved}\`):`,
    ''
  ];

  if (entries.length > 0) {
    markdownLines.push('```mermaid', ...mermaidLines, '```', '');
    for (const group of areas) {
      markdownLines.push(
        `- **${group.area}/**: ${group.files
          .map(f => `\`${path.posix.basename(f.file)}\` (${f.status}${f.added || f.removed ? `, +${f.added}/-${f.removed}` : ''})`)
          .join(', ')}`
      );
    }
    markdownLines.push('');
  }

  if (matchedBlueprints.length) {
    markdownLines.push('### Golden Blueprints Applied');
    for (const bp of matchedBlueprints) {
      markdownLines.push(`- **${bp.title}** (\`${bp.id}\`)${bp.example ? ` — reference: \`${bp.example}\`` : ''}`);
    }
    markdownLines.push('');
  }

  return {
    schemaVersion: 2,
    kind: 'explain-summary',
    base: base ?? 'HEAD',
    totalFiles: entries.length,
    totalAdded,
    totalRemoved,
    areas,
    importEdges,
    blueprints: matchedBlueprints.map(bp => bp.id),
    mermaid: mermaidLines.join('\n'),
    markdown: markdownLines.join('\n') + '\n'
  };
}
