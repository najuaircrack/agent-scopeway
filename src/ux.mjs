import path from 'node:path';
import { assert, exists, gitChangedFiles, readJson, readText, safePath, slash, writeAtomic } from './lib.mjs';
import { loadConfig } from './config.mjs';

export const DEFAULT_UX_CONTRACT = {
  schemaVersion: 2,
  designSystem: {
    goldenComponent: null,
    brandIdentity: {
      accentHue: 'Set a product-specific OKLCH hue instead of copying example defaults.',
      fontPairing: 'Choose typography matching the product domain (editorial serif, geometric sans, or technical mono).',
      cornerPersonality: 'Choose sharp (2-4px), rounded (8-12px), or squircle (16-20px) and apply concentric outer = inner + inset math.'
    },
    swapTestRule: 'If swapping the logo and brand name leaves a generic template, customize the layout hierarchy and tokens around the real product.',
    primaryActionRule: 'Every screen or section has one clear primary action (Hick’s Law).',
    targetSizeMinPx: 44,
    notes: 'Use existing project design tokens. Copy universal ergonomics and math from blueprints, never the example paint job.'
  },
  psychologyPrinciples: [
    'Hick’s Law: Minimize choices in the primary flow; move secondary controls to menus or disclosures.',
    'Fitts’s Law: Make primary actions visually clear, reachable, and at least 44x44px on touch devices.',
    'Jakob’s Law: Reuse familiar interaction patterns from this app instead of inventing novel widgets.',
    'Peak-End & Recovery: Make errors calm, specific, and recoverable in one click without dead-ending the user.'
  ],
  requiredStates: ['empty', 'loading', 'error', 'mobile'],
  bannedPatterns: [
    {
      id: 'generic-purple-gradient',
      pattern: 'bg-gradient-to-[a-z]+\\s+[^"\'`]*(?:purple|indigo|violet|fuchsia)',
      reason: 'Avoid generic off-palette purple/indigo gradients; use the project palette.'
    },
    {
      id: 'lorem-ipsum',
      pattern: 'lorem\\s+ipsum',
      reason: 'Never ship Lorem Ipsum placeholder text; use real domain copy.'
    },
    {
      id: 'browser-alert',
      pattern: '\\b(?:window\\.)?(?:alert|confirm|prompt)\\s*\\(',
      reason: 'Use in-app accessible feedback/dialogs instead of blocking browser alerts.'
    },
    {
      id: 'unfinished-todo-comment',
      pattern: '(?://|/\\*|<!--)\\s*(?:TODO|FIXME)\\b',
      reason: 'Resolve unfinished TODO/FIXME comments before finishing UI work.'
    }
  ]
};

const STATE_SIGNALS = {
  empty: /\b(?:empty|no[A-Z][a-z]+|length\s*===?\s*0|isEmpty|emptyState)\b/i,
  loading: /\b(?:loading|isLoading|pending|isPending|skeleton|spinner|Suspense)\b/i,
  error: /\b(?:error|isError|onError|catch|retry|fallback|errorState)\b/i,
  mobile: /(?:@media\s*\(|sm:|md:|lg:|max-width|min-width|responsive|clamp\()/i
};

export function initUxContract(root, { force = false } = {}) {
  const config = loadConfig(root);
  const contractPath = config.ux?.contract ?? '.scopeway/ux.json';
  const target = safePath(root, contractPath);
  if (exists(target) && !force) {
    return { schemaVersion: 2, created: false, path: contractPath, contract: readJson(root, contractPath) };
  }
  writeAtomic(root, contractPath, DEFAULT_UX_CONTRACT);
  return { schemaVersion: 2, created: true, path: contractPath, contract: DEFAULT_UX_CONTRACT };
}

export async function checkUx(root, { files, base, strict = false } = {}) {
  const config = loadConfig(root);
  const contractPath = config.ux?.contract ?? '.scopeway/ux.json';
  const contract = exists(safePath(root, contractPath)) ? readJson(root, contractPath) : DEFAULT_UX_CONTRACT;
  const uiExtensions = new Set((config.ux?.uiExtensions ?? ['.tsx', '.jsx', '.vue', '.svelte', '.html', '.css', '.scss']).map(ext => ext.toLowerCase()));

  const candidates = files?.length ? files.map(slash) : await gitChangedFiles(root, base);
  const uiFiles = candidates.filter(file => uiExtensions.has(path.extname(file).toLowerCase()) && exists(safePath(root, file)));

  const compiledBanned = (contract.bannedPatterns ?? []).map(rule => ({
    id: rule.id,
    reason: rule.reason,
    regex: new RegExp(rule.pattern, 'i')
  }));

  const violations = [];
  const stateWarnings = [];
  const requiredStates = contract.requiredStates ?? ['empty', 'loading', 'error', 'mobile'];

  for (const file of uiFiles) {
    const content = readText(root, file);
    const lines = content.split(/\r?\n/);

    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      for (const rule of compiledBanned) {
        if (rule.regex.test(line)) {
          violations.push({ file, line: index + 1, rule: rule.id, reason: rule.reason });
        }
      }
    }

    const isInteractiveView =
      /\.(?:tsx|jsx|vue|svelte|html)$/i.test(file) &&
      lines.length >= 25 &&
      /\b(?:fetch\s*\(|useQuery|useEffect|useState|async\s|onSubmit|\.map\s*\(|createSignal|onMount)\b/.test(content);
    if (isInteractiveView) {
      const missingStates = requiredStates.filter(state => STATE_SIGNALS[state] && !STATE_SIGNALS[state].test(content));
      if (missingStates.length > 0) {
        stateWarnings.push({
          file,
          missingStates,
          note: 'Confirm whether this interactive view needs explicit handling for these UX states.'
        });
      }
    }
  }

  const passed = violations.length === 0 && (!strict || stateWarnings.length === 0);
  return {
    schemaVersion: 2,
    kind: 'ux-check',
    passed,
    contract: exists(safePath(root, contractPath)) ? contractPath : '(built-in defaults)',
    checkedFiles: uiFiles,
    violations,
    stateWarnings,
    principles: contract.psychologyPrinciples ?? []
  };
}
