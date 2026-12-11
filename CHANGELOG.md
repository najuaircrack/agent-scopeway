# Changelog

## 0.2.0

Streamlined Agent Scopeway into a focused, zero-dependency toolkit:

- **Golden Blueprints (`scopeway blueprint`)**: Record reference examples, architectural rationale, and concrete Do/Don't rules so smaller models match strong-model quality.
- **Clean Code & Hygiene (`scopeway check`)**: Run configured tests/linters plus automated code-hygiene checks (catches `TODO`/`FIXME` placeholders, obvious narrating comments, debug logs, and excessive comment ratios).
- **1 Opinionated UI/UX Gate (`scopeway ux`)**: Replaces 30+ generic design skill files with one project UX contract (`.scopeway/ux.json`) grounded in UX psychology, banned AI-slop detectors, and `empty`/`loading`/`error`/`mobile` state checks.
- **Commit-Bound Multi-Runner Verification (`scopeway verify`)**: Binds acceptance criteria to the current Git commit SHA without static 200-file arrays; supports `node:test`, JUnit XML (Vitest/Jest/Pytest/Go/Cargo), and TAP.
- **Visual Explain & 3-Mode Communication (`scopeway explain`, `AGENTS.md`)**: Generates concise plain-English + Mermaid flowchart summaries of changes and establishes quiet routine execution with flowchart pauses on critical decisions.
- **Lightweight Init (`scopeway init`)**: Removed heavy `.scopeway/runtime/` vendoring, base64 install receipts, regex import graph, literal search, and remote role importer.

## 0.1.0

Initial prototype with vendored installation, JSON task state machine, context routing, bundled skill catalog, and PR acceptance pilot. Archived locally on the `v0.1-archive` branch.
