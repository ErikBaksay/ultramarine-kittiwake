# Ultramarine Kittiwake working agreement

Start with [the roadmap](docs/roadmap.md). Read only the relevant parts of [design](docs/design.md) or [engineering](docs/engineering.md). Treat proposals as provisional. Preserve the user's global instructions.

## Team and model routing

Erik owns creative direction and driving feel. Atlas is the lead for the current task, responsible for scope, integration and the local commit. Roles are assignments, not always-running agents. See [the playbook](docs/workflow.md) for specialist briefs, model IDs, escalation and measurement.

- Label each team member and their individual proposals, briefs and reports as `Name | Role` using the [roster](docs/workflow.md#specialist-roster).
- Use one agent by default. Finish small work in the active session. Use scripts for repeated checks.
- For a new session or explicitly requested model selection, target Luna Low for mechanical edits, Luna Extra High for bounded logic with a clear check, Sol Low for established code patterns and Sol Medium for general implementation. Use Terra Medium for visual inspection and Astra Low for design synthesis or polish. For independent follow-ups to an approved reference, prefer the smallest suitable model and effort from the playbook. Pass only the reference, owned files, constraints and acceptance check. Verify the actual model selection before reporting usage.
- Define the outcome, allowed scope and cheapest meaningful check. Delegate only bounded independent work when the benefit outweighs duplicated context. Keep one writer per file and integration with Atlas. No recursive delegation.
- Return paths, evidence and unresolved risks. Diagnose a failed check before spending more effort. Leave subjective visual QA to Erik unless requested.
- Keep decisions in the roadmap and domain details in the relevant guide. Read only the sections needed. Avoid duplicate histories and raw logs.

## Git

Check `git status --short` before editing. Preserve existing changes. Only Atlas may write to Git, using `git add --` with explicit task files and `git commit -m` with a concise Conventional Commit message. Review the staged diff first. Create one local commit per completed change. If existing staged or mixed edits prevent isolation, leave Git untouched and report it. No pushes or other Git writes.
