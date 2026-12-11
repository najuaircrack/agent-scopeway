export const BLOCK_START = '<!-- scopeway:begin -->';
export const BLOCK_END = '<!-- scopeway:end -->';

export function agentsMdBlock() {
  return `${BLOCK_START}
## Agent Scopeway Workflow

Follow these 4 rules so every session produces clean, consistent, verified work:

### 1. Copy Golden Blueprints First (No Guessing)
- Before editing or creating a file, run \`npx scopeway blueprint match --file <path>\`.
- If a blueprint exists, **imitate its exact structure, conventions, and golden example file** instead of inventing a new style.
- When you establish a new core pattern or solve a hard architectural problem, save it with \`npx scopeway blueprint add\` so future sessions and smaller models stay at the same quality bar.

### 2. Clean Code & Anti-Slop
- Write clean, readable, self-explanatory code. **Do not add obvious narrating comments** (only explain non-obvious invariants or external constraints).
- Leave zero \`TODO\`/\`FIXME\` placeholders, unused code, or debug logs.
- For UI work, read \`.scopeway/ux.json\` (or run \`npx scopeway ux check\`). Follow the project's real tokens, avoid banned AI-slop patterns, and build **empty, loading, error/recovery, and mobile states**—never ship only the happy path.

### 3. Communicate Simply & Teach With Flowcharts
- **Routine work:** Execute quietly without long essays. Report a concise 3–5 bullet summary when done.
- **Critical decisions** (architecture, database schema, auth/security, public API, major UX tradeoffs): **Stop first.** Show a small Mermaid flowchart, explain the 2 options in plain English (max 5 lines), and ask the user before proceeding.
- **Task complete:** Run \`npx scopeway explain\` and include a short **"How it works now"** plain-English explanation + Mermaid flowchart of the changed flow so the user understands their own codebase.

### 4. Never Claim Done Without Proof
- Run \`npx scopeway check\` to pass tests, lint, and code hygiene checks.
- If \`scopeway.acceptance.json\` exists, commit your changes and run \`npx scopeway verify run\` then \`npx scopeway verify check --require\`. Missing, failed, skipped, or stale tests mean the task is unfinished.
${BLOCK_END}`;
}

export function adapterPointer(relativeToAgents = 'AGENTS.md') {
  return `${BLOCK_START}
## Agent Scopeway

Read [${relativeToAgents}](${relativeToAgents}) before making changes. Follow its Blueprint, Anti-Slop, 3-Mode Communication (flowcharts on critical decisions & completion), and Verification rules.
${BLOCK_END}`;
}

export function upsertMarkedBlock(existing, block) {
  const startIndex = existing.indexOf(BLOCK_START);
  const endIndex = existing.indexOf(BLOCK_END);
  if (startIndex >= 0 && endIndex > startIndex) {
    const afterEnd = endIndex + BLOCK_END.length;
    return existing.slice(0, startIndex) + block + existing.slice(afterEnd);
  }
  if (!existing.trim()) return block + '\n';
  const separator = existing.endsWith('\n\n') ? '' : existing.endsWith('\n') ? '\n' : '\n\n';
  return existing + separator + block + '\n';
}
