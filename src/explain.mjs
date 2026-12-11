import path from 'node:path';
import { gitExec, slash } from './lib.mjs';
import { matchBlueprints } from './blueprints.mjs';

function areaOf(file) {
  const parts = slash(file).split('/');
  if (parts.length === 1) return 'root';
  return parts[0];
}

function nodeId(label) {
  return 'area_' + label.replace(/[^a-zA-Z0-9]/g, '_');
}

export async function generateExplain(root, { base } = {}) {
  const ref = base ?? 'HEAD';
  const nameStatus = await gitExec(root, ['diff', '--name-status', ref], { codes: [0, 128] });
  const untracked = base ? { output: '' } : await gitExec(root, ['ls-files', '--others', '--exclude-standard']);

  const entries = [];
  if (nameStatus.exitCode === 0) {
    for (const line of nameStatus.output.split(/\r?\n/).filter(Boolean)) {
      const [status, ...rest] = line.split('\t');
      const file = slash(rest.at(-1) ?? '');
      if (file) entries.push({ status: status[0], file });
    }
  }
  for (const line of untracked.output.split(/\r?\n/).filter(Boolean)) {
    entries.push({ status: 'A', file: slash(line) });
  }

  const byArea = new Map();
  for (const entry of entries) {
    const area = areaOf(entry.file);
    if (!byArea.has(area)) byArea.set(area, []);
    byArea.get(area).push(entry);
  }

  const allFiles = entries.map(item => item.file);
  const matchedBlueprints = allFiles.length ? matchBlueprints(root, allFiles).matches : [];

  const areas = [...byArea.entries()].map(([name, items]) => ({
    area: name,
    count: items.length,
    files: items
  }));

  const mermaidLines = ['flowchart LR', '    Change["Current Change"]'];
  for (const group of areas) {
    const id = nodeId(group.area);
    mermaidLines.push(`    Change --> ${id}["${group.area} (${group.count} file${group.count === 1 ? '' : 's'})"]`);
  }
  if (matchedBlueprints.length) {
    mermaidLines.push('    BP["Matched Blueprints"]');
    for (const bp of matchedBlueprints) {
      const id = nodeId('bp_' + bp.id);
      mermaidLines.push(`    BP --> ${id}["${bp.title}"]`);
    }
  }

  const markdownLines = [
    '## How This Change Fits Together',
    '',
    entries.length === 0
      ? 'No uncommitted changes found (pass `--base <commit>` to explain a committed range).'
      : `Changed **${entries.length}** file${entries.length === 1 ? '' : 's'} across **${areas.length}** area${areas.length === 1 ? '' : 's'}:`,
    ''
  ];

  if (entries.length > 0) {
    markdownLines.push('```mermaid', ...mermaidLines, '```', '');
    for (const group of areas) {
      markdownLines.push(`- **${group.area}/**: ${group.files.map(f => `\`${path.posix.basename(f.file)}\` (${f.status})`).join(', ')}`);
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

  markdownLines.push(
    '### Next Steps',
    '- Run `scopeway check` to verify tests and code hygiene.',
    '- Review any critical decisions with the user before merging.'
  );

  return {
    schemaVersion: 2,
    kind: 'explain-summary',
    base: ref,
    totalFiles: entries.length,
    areas,
    blueprints: matchedBlueprints.map(bp => bp.id),
    mermaid: mermaidLines.join('\n'),
    markdown: markdownLines.join('\n') + '\n'
  };
}
