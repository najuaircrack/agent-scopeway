# Optional specialist roles

Scopeway includes focused original workflow skills. A larger specialist role library is optional and fetched from a pinned public source only when requested. A role supplies a perspective and technique; it grants no permission, persistent memory, tools or verified past experience.

Run `scopeway roles discover` to inspect candidate source paths. Select a path with `scopeway roles import --path engineering/engineering-senior-developer.md`. Use the actual path returned by discovery; examples can change between pinned versions. Add `--native` to create a repository-local Codex role. Importing a role does not launch a worker.

The importer uses the immutable public revision recorded by `roles list`, validates frontmatter, retains the full original Markdown, records its SHA-256 and source path, and preserves the upstream MIT license. Native instructions add the project's authority and code-first constraints. Existing modified role files are never silently overwritten. To select a new source revision, update and review the source pin and license in the toolkit first.

The [public source](https://github.com/msitarzewski/agency-agents/tree/6eb926312021d8389d5d5748bc00ff1570cbaf4e) is MIT-licensed. A local role collection's upstream revision cannot be inferred from matching filenames. Scopeway therefore imports from this reviewed public source rather than exporting local private prompts.

Role source files remain local project files. Include their upstream license and catalog if redistributing them. Native adapter files are explicit opt-ins; no account settings or global role libraries are changed.
