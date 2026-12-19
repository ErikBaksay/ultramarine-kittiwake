# Ultramarine Kittiwake working agreement

Start with [the roadmap](docs/roadmap.md). Read only the relevant parts of [design](docs/design.md) or [engineering](docs/engineering.md). Treat proposals as provisional. Preserve the user's global instructions.

## Proposed team

These are roles for assignments. No background agents are configured.

| Role | Responsibility |
| --- | --- |
| Erik, creative director | Priorities, art approval and driving feel |
| Atlas, technical director | Scope, interfaces, architecture, integration and local commits |
| Saga, art director | Art proposals, reference sheets, asset generation and consistency |
| Axel, vehicle engineer | Controls, handling, assists, surface response and traffic |
| Rune, engine engineer | Rendering, streaming, world tools and memory budgets |
| Vera, QA and performance engineer | Reproducible benchmarks, regressions and targeted tests |

## Workflow

1. Atlas defines one outcome, acceptance criteria and relevant files. Use a single agent by default.
2. Delegate only when independent work justifies the overhead. Give each specialist a narrow brief, agreed interfaces, separate file ownership and one relevant check. For a harbour, Saga could prepare scenery while Rune handles loading and Vera prepares the benchmark route.
3. Return only changed paths, results and unresolved risks. Atlas integrates, reviews the diff and checks the combined outcome. Leave subjective visual QA to Erik unless requested.
4. Keep current decisions and progress in the roadmap. Update the relevant design or engineering reference when a decision changes. Avoid duplicate histories, large logs, unnecessary screenshots and repeated context.
5. Automate repeated asset processing and tests. Approve a small sample before producing a batch.

## Git

Check `git status --short` before editing. Preserve existing changes. Only Atlas may write to Git, using `git add --` with explicit task files and `git commit -m` with a concise Conventional Commit message. Review the staged diff first. Create one local commit per completed change. If existing staged or mixed edits prevent isolation, leave Git untouched and report it. No pushes or other Git writes.
