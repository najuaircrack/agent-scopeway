import path from 'node:path';
import { exists, gitChangedFiles, readJson, readText, safePath, slash, writeAtomic } from './lib.mjs';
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
    cardAnatomyRule: 'Cap cards to 3-4 scannable data points with 1 visual anchor (logo/icon/avatar) and <=1 primary action; move secondary metadata behind progressive disclosure.',
    scrollbarRule: 'Style scrollbars with project tokens (scrollbar-width: thin, scrollbar-color, scrollbar-gutter: stable, and matching ::-webkit-scrollbar) instead of leaving default OS chrome.',
    targetSizeMinPx: 44,
    notes: 'Use existing project design tokens. Copy universal ergonomics and math from blueprints, never the example paint job.'
  },
  psychologyPrinciples: [
    'Hick’s Law: Minimize choices in the primary flow; move secondary controls to menus or disclosures.',
    'Fitts’s Law: Make primary actions visually clear, reachable, and at least 44x44px on touch devices.',
    'Jakob’s Law: Reuse familiar interaction patterns from this app instead of inventing novel widgets.',
    'Miller’s Law & Card Anatomy: Chunk cards into 3-4 scannable points with a clear visual anchor instead of flat data dumps.',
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

const CARD_OPEN_PATTERN = /<(article)\b[^>]*>|<(div|section)\b[^>]*\bclass(?:Name)?=["'][^"']*\bcard\b[^"']*["'][^>]*>/gi;
const CARD_FIELD_PATTERN = /<(?:p|li|dd|span|h[1-6])\b/gi;
const CARD_ACTION_PATTERN = /<button\b/gi;
const CARD_VISUAL_ANCHOR_PATTERN = /<(?:svg|img|picture)\b|\b(?:logo|avatar|icon|thumbnail|brand-mark)\b/i;

function extractCardBlocks(content) {
  const blocks = [];
  CARD_OPEN_PATTERN.lastIndex = 0;
  let match;
  while ((match = CARD_OPEN_PATTERN.exec(content)) !== null) {
    const tag = (match[1] ?? match[2]).toLowerCase();
    const bodyStart = match.index + match[0].length;
    const tagScan = new RegExp(`<(\\/?)${tag}\\b[^>]*>`, 'gi');
    tagScan.lastIndex = bodyStart;
    let depth = 1;
    let bodyEnd = -1;
    let inner;
    while ((inner = tagScan.exec(content)) !== null) {
      if (inner[1] === '/') {
        depth--;
        if (depth === 0) {
          bodyEnd = inner.index;
          break;
        }
      } else if (!inner[0].endsWith('/>')) {
        depth++;
      }
    }
    if (bodyEnd >= bodyStart) {
      blocks.push({ index: match.index, body: content.slice(bodyStart, bodyEnd) });
      CARD_OPEN_PATTERN.lastIndex = bodyEnd + tag.length + 3;
    }
  }
  return blocks;
}

function scanCardBloat(file, content) {
  const warnings = [];
  if (!/\.(?:tsx|jsx|vue|svelte|html)$/i.test(file)) return warnings;
  for (const { index, body } of extractCardBlocks(content)) {
    const visibleBody = body.replace(/<details\b[\s\S]*?<\/details>/gi, '');
    const fieldCount = (visibleBody.match(CARD_FIELD_PATTERN) ?? []).length;
    const actionCount = (visibleBody.match(CARD_ACTION_PATTERN) ?? []).length;
    const hasVisualAnchor = CARD_VISUAL_ANCHOR_PATTERN.test(visibleBody);
    const reasons = [];
    if (fieldCount >= 8) {
      reasons.push(`overstuffed card (${fieldCount} text/metadata elements; cap to 3-4 scannable points and move secondary data behind progressive disclosure)`);
    }
    if (actionCount >= 3) {
      reasons.push(`competing card actions (${actionCount} buttons; keep at most 1 primary action per card)`);
    }
    if (fieldCount >= 5 && !hasVisualAnchor) {
      reasons.push('missing visual anchor (add a logo, avatar, thumbnail, or icon so the card is scannable without reading every line)');
    }
    if (reasons.length > 0) {
      const line = content.slice(0, index).split(/\r?\n/).length;
      warnings.push({ file, line, reasons });
    }
  }
  return warnings;
}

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
  const cardWarnings = [];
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

    cardWarnings.push(...scanCardBloat(file, content));
  }

  const passed = violations.length === 0 && (!strict || (stateWarnings.length === 0 && cardWarnings.length === 0));
  return {
    schemaVersion: 2,
    kind: 'ux-check',
    passed,
    contract: exists(safePath(root, contractPath)) ? contractPath : '(built-in defaults)',
    checkedFiles: uiFiles,
    violations,
    stateWarnings,
    cardWarnings,
    principles: contract.psychologyPrinciples ?? []
  };
}
