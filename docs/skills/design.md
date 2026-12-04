# Design skills

A fresh Scopeway installation includes 30 design skills in the 54-skill default library. Two use pinned upstream guidance from BoardUI and shadcn/ui. Scopeway wrote the other 28. All ship as MIT-licensed text through the same repository-local dispatcher. [Toolkit and installation trust](toolkit.md) · [Scopeway design principles](../design/principles.md)

## Find guidance for the change

Run these commands from a repository with Scopeway installed:

```sh
node tools/scopeway.mjs skills list --category design
node tools/scopeway.mjs skills match --query "BoardUI design system"
node tools/scopeway.mjs skills show boardui
node tools/scopeway.mjs skills show shadcn
```

The category list shows compact metadata for the selected design skills. Matching searches the selected toolkit by keyword and phrase and returns up to three suggestions by default. `skills show` verifies and loads the named entry. Upgrades preserve explicit selections, so an existing project may list fewer than 30. [Skill selection and upgrades](../workflows/skills.md)

## Included skills

| Area | Skills |
| --- | --- |
| Direction, accessibility, and review | `design-preferences`, `web-accessibility`, `visual-qa` |
| Product structure and content | `information-architecture`, `navigation-design`, `content-design`, `editorial-layout`, `empty-state-design` |
| Dashboards and records | `dashboard-layout`, `data-tables`, `data-visualization` |
| Interaction | `forms-and-input`, `interaction-states`, `interaction-feedback`, `ux-psychology`, `motion-design` |
| Icons | `icon-selection`, `icon-system`, `custom-svg-icons`, `accessible-icons` |
| Upstream design systems | `boardui`, `shadcn` |
| Components and CSS | `css-architecture`, `component-styling` |
| Visual systems | `design-tokens`, `borders-and-surfaces`, `typography`, `color-and-contrast`, `spacing-and-density`, `dark-mode` |

## Use the skills in context

Start from the affected screen or component, the user’s task, and the project’s approved design decisions. `route --file <path>` finds applicable project instructions, rules, skills, and registered checks. For a new interface, `design brief BRIEF_JSON` turns the agreed brief into a plan with interaction outcomes and verification requirements. Load additional skills when the change needs them. [Design workflow](../workflows/design.md)

Use `dashboard-layout` for a generic Kanban board. Use `boardui` on a BoardUI project, where the upstream catalog identifies real components, templates and tokens. Use `shadcn` for the owning shadcn/ui project, including composition, customization and registries. For a spacing or border requirement, use the relevant visual skill and inspect the result at the affected viewport with `visual-qa`.

Use the project’s existing components, tokens, and supported browser targets. Scopeway adapts the upstream files for permission-neutral loading and records the revision, license and changes in the catalog. Installing a skill does not invoke the BoardUI or shadcn CLI. [BoardUI upstream](https://github.com/BoardUI/boardui/tree/c87984b6bb7cb691a1cd560e9ae2a75a7ffb6c89/plugins/boardui/skills/boardui) · [shadcn/ui upstream](https://github.com/shadcn-ui/ui/tree/9c96bbc1bbcc076aa14f7cf55af1da479220f8bf/skills/shadcn)
