# Team and model playbook

Optimise for **accepted work per unit of usage**. A cheap first attempt that requires a rewrite can cost more than a good first pass. Quality, performance and Erik's creative decisions remain acceptance conditions.

## Pick the task before the model

For a fresh general development session, start with **Sol Medium**. For a known task, use the table directly. In an existing session, finish short work where the context already lives. Never launch another agent just to use a smaller model.

| Model ID | Effort | Choose when | Example and check |
| --- | --- | --- | --- |
| No model | — | A deterministic tool can do the work | Count texture bytes from dimensions and formats |
| `gpt-6-luna` | `low` | Output is obvious and edits are mechanical | Add approved paint entries and validate the manifest |
| `gpt-6-luna` | `xhigh` | Reasoning is substantial but rules and expected results are explicit | Derive chunk border cases from a written coordinate convention and compare with known fixtures |
| `gpt-6.2-sol` | `low` | A close code example exists and the change is local | Add a second input binding using the existing pattern and test both bindings |
| `gpt-6.2-sol` | `medium` | New behaviour, ordinary debugging or a few interacting modules | Implement a snow spray pool and verify its cap under sustained slip |
| `gpt-6.1-terra` | `medium` | The key evidence is visual or requires browser interaction | Inspect a reported sprite seam at the affected zoom and reproduce it |
| `gpt-6.3-astra` | `low` | A clear brief calls for judgement, coherence or polish | Turn the chosen coastal concept into reusable camera, scale and lighting rules |
| `gpt-6.2-sol` | `xhigh` | A reproducible engineering fault needs several linked experiments | Isolate a streaming hitch across decode, upload and eviction with a replay |
| `gpt-6.3-astra` | `medium` | A consequential decision spans systems or conflicting requirements | Resolve camera perspective versus sprite cost using gameplay evidence and memory estimates |

These are starting choices for the available models. The rows are independent, with no assumed price order. Extra High is spelled `xhigh` in model settings. Reserve higher efforts for an identified unresolved question with a concrete verification plan. No automatic climb through every effort level.

The person starting a session selects the main model. This document does not change it. When a specific specialist model is requested and available, give it a self-contained assignment with the exact ID and effort. Otherwise expect inheritance. Check availability when versions change. Never claim a different model ran based on a role name alone.

## Specialist roster

Erik approves the look and feel. Atlas owns integration. One person or agent can wear several hats. The task table takes precedence over role defaults.

| Name | Role | Usual starting choice | Deliverable |
| --- | --- | --- | --- |
| Atlas | Technical Director | Sol Medium | Scope, interfaces, integrated result, sole local commit |
| Saga | Art Director | Astra Low | Comparable concepts and approved visual rules. Use the image tool for actual artwork |
| Liv | Visual Designer | Terra Medium | Visual concepts, requested crops or browser evidence of scale, seams or occlusion |
| Axel | Vehicle Dynamics Engineer | Sol Medium | Handling changes with repeatable steering and braking inputs |
| Rune | Rendering Engineer | Sol Medium | Sprite batching, streaming and measured texture residency |
| Eira | World Designer | Astra Low | Route rhythm, landmarks and layout briefs for approved regions |
| Nils | Traffic Engineer | Sol Medium | Lane following and junction cases |
| Mika | Asset Pipeline Engineer | Sol Low | Format adapters and validation using existing tools |
| Freya | Sound Designer | Sol Medium | Original engine and surface sounds with bounded active voices |
| Vera | Performance Engineer | Sol Medium | Reproducible route and before/after frame-time evidence |
| Olli | Test Engineer | Luna Extra High | Boundary fixtures from explicit rules, independent of the implementation |
| Ida | Documentation Specialist | Luna Low | Manifest entries and concise decision updates from supplied facts |
| Bo | Release Engineer | Sol Low | Routine packaging checks. Use Sol Medium to establish Pages deployment |

## Run one assignment

1. **Define done.** Identify the observable change, what must stay intact and the smallest check that can catch a wrong result. For subjective work agree on a sample before making a batch.
2. **Choose the worker.** Keep linked decisions and edits together. Split only if separate outputs can be checked independently and the handoff saves meaningful time or context. Default to zero helpers. Usually one is enough. Never run a standing panel of reviewers.
3. **Bound the context.** Give the relevant symbols, ranges, small fixtures or one crop. Skip chat history, full logs and unrelated docs. Use the same worker for a follow-up when its existing evidence matters.
4. **Verify once.** Prefer deterministic checks. Recheck affected behaviour after a fix. For high-impact changes, use independent review only for a named residual risk, such as a cache that grows across laps. Reviewers report reproducible findings. Atlas reviews the final diff and follows [the working agreement](../AGENTS.md).
5. **Diagnose before escalation.** Missing fixture or unclear requirement? Supply evidence or resolve the decision. Obvious local defect? Fix in place. If the same failure survives one informed correction, stop blind retries. Hand off the failing example, attempted fix and remaining question to the appropriate specialist. Go directly to the model suited to that question.

### Compact handoff example

> **Olli | Test Engineer**
>
> Read only the chunk coordinate contract. Own the boundary fixture file exclusively. Cover zero, negative positions and exact shared edges. Every point belongs to one chunk. Run the fixture check. Return the path, result and any ambiguous rule in five lines or fewer. No Git writes or delegation.

For the first kilometre, keep camera and driving feel together until Erik approves a playable sample. Once the coordinate contract is stable, Rune can implement streaming while Olli independently derives edge cases. If validation is a simple formula, run it directly. For a reported hitch, start with Vera's trace before asking anyone to redesign the renderer.

## Improve the routes with evidence

No project comparisons have run yet. At a milestone, sample recurring tasks where model choice could materially change cost. Use ordinary work first. Avoid rerunning every task on multiple models.

- Capture a short row where usage is available. Include task type, model and effort, first-pass acceptance, retries, total tokens or credits including helpers and review, elapsed time and later regressions. Mark unavailable values unknown. Keep credits and tokens separate.
- Compare similar tasks with the same acceptance criteria. Divide total usage across all attempts, including failed ones, by accepted outcomes. With zero accepted outcomes, report failure. Track first-pass acceptance and rework alongside that figure.
- If a choice remains uncertain, replay a small representative set from equivalent starting states. Good candidates are negative-coordinate fixtures, a capped particle effect and a visual seam. Use the same checks for each candidate and Erik's judgement for creative work.
- Prefer the lower measured usage when quality holds. Investigate regressions before changing defaults. Record a durable change and its evidence in [the roadmap](roadmap.md). Avoid per-task paperwork for trivial edits.

## Basis for the recommendations

- [OpenAI model selection](https://developers.openai.com/api/docs/guides/model-selection) informs the model and effort choices. Sol Low for pattern-based edits is a project hypothesis.
- [OpenAI subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) covers inheritance and extra usage. [OpenAI harness engineering](https://openai.com/index/harness-engineering/) informs the short instruction file and linked references.
- [Anthropic's multi-agent research system](https://www.anthropic.com/engineering/multi-agent-research-system) explains coordination costs and when parallelism helps. Its research workload does not establish game development costs.
- [Anthropic's agent evaluation guide](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents) informs outcome checks, repeatable tasks and regression tracking.
