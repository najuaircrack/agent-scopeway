# Design coverage map

The [interaction guide](interaction-principles.md) contains every behavior below with applicability, a neutral example, and an observable review case. The [rule pack](../../rules/design.json) gives each a stable routing identity. Selecting the pack does not require adding all effects to every interface.

| Interaction principle | Rule |
| --- | --- |
| 1. Visual stability | DES-011 |
| 2. Shared element transitions | DES-012 |
| 3. Chunking | DES-013 |
| 4. Direct manipulation | DES-014 |
| 5. User control and freedom | DES-015 |
| 6. Animated numbers | DES-016 |
| 7. Menu aim | DES-017 |
| 8. Loading states | DES-018 |
| 9. Elevation | DES-019 |
| 10. Modal scrims | DES-020 |
| 11. State changes in place | DES-021 |
| 12. Discoverability of more content | DES-022 |
| 13. Inline validation | DES-023 |
| 14. Native scrolling | DES-024 |
| 15. Change visibility | DES-025 |
| 16. Progressive disclosure | DES-026 |
| 17. Related movement | DES-027 |
| 18. System status | DES-028 |
| 19. Action notices | DES-029 |
| 20. Task endings | DES-030 |
| 21. Learning in context | DES-031 |

| Supporting capability | Owning rules and implementation |
| --- | --- |
| Audit, brief, preference, correction, and scope | DES-001 through DES-010; design-preferences skill and design workflow. |
| Tokens, typography, color, reflow, targets, focus, and semantics | DES-032 through DES-039; existing target primitives and web-accessibility skill. |
| Dialogs, deliberate defaults, corners, support, and themes | DES-040 through DES-044; target component owner and rendered checks. |
| Task composition, collections, pagination, and bounded search | DES-045 through DES-049; collection owner and explicit authorized providers. |
| Charts and truthful data | DES-050 through DES-052; actual data contract and question-led representation. |
| Motion, configurable styling, artwork, and optional characters | DES-053 through DES-058; target design system and actual-host review. |
| Rendered journey, states, and evidence limits | DES-059 through DES-061; current task's input identity, observations, and limitations. |
| Skill triggers, authority, provenance, integrity, native mode, maintenance, and code quality | DES-062 through DES-070; skills/catalog.json, src/skills.mjs, behavior tests, and skills workflow. |

Brand values, exact pixel dimensions, component libraries, model names, and worker counts are configurable. The three profiles are inspectable policy presets; their presence does not apply settings or grant authority. Skill trigger cases are maintained inputs for behavioral evaluation, not claims that every skill has already passed a real-agent study.
