# Claude instructions

Tusch is a local-first app that turns a source article into a comic using
OpenAI. v2 is being rebuilt on Effect and Effect UI: a static client plus one
Effect `HttpApi` on a Vercel Function, specified in `docs/v2/` and worked through
the `v2` issues (`docs/rules/pipeline.md`, "v2 rewrite"). Comic metadata lives in
`localStorage`, images in OPFS; the server only proxies AI generation. Never
write an Effect API from memory (`docs/rules/code-style.md`, "Effect APIs").

Build for real usage: features and tests must work for comics users create, not
only the bundled examples (`docs/rules/testing.md`, "Build for real usage").

Follow these rules (derived from the current code; update them in the same PR
when a convention changes):

@docs/rules/architecture.md
@docs/rules/code-style.md
@docs/rules/forms.md
@docs/rules/styling.md
@docs/rules/testing.md
@docs/rules/workflow.md

## Agent pipeline

The label-driven agent pipeline comes from [peppeli](https://github.com/erikhayry/peppeli) v2
(a dev dependency, a Claude Code plugin and shared workflows). The human approves
BDD scenarios before tests are written; an approver App merges clean PRs, and the
human sees a PR only when it needs them (`docs/rules/workflow.md`, "Where you come
in"). Its role skills are
`/peppeli:plan`, `/peppeli:test`, `/peppeli:develop`, `/peppeli:reviewer`,
`/peppeli:triage`, `/peppeli:tech-lead` and `/peppeli:automate`; they follow peppeli's
protocol (`plugin/protocol.md` there), Tusch's commands and settings in
`peppeli.config.json`, every file in `docs/rules/`, and Tusch's own steps per role
in `docs/rules/pipeline.md`. On GitHub, `agents.yml`, `pipeline.yml` and
`regenerate.yml` call peppeli's workflows (`docs/rules/workflow.md`, "Running the
pipeline on GitHub"). A change to the pipeline itself is made in peppeli.

Tusch's own subagents live in `.claude/agents/`: `a11y-reviewer` (accessibility),
`ux-reviewer` (flow, states, copy; advisory) and `db-expert` (local storage, schemas and OPFS). `docs/rules/pipeline.md` says
when the reviewer applies each one. peppeli brings `pipeline-expert`.

## Commands

| Task            | Command                             |
| --------------- | ----------------------------------- |
| Install         | `pnpm install`                      |
| Dev server      | `pnpm run dev`                      |
| Typecheck       | `pnpm run check`                    |
| Effect tests    | `pnpm run test:unit`                |
| Lint / format   | `pnpm run lint` / `pnpm run format` |
| Lint CSS only   | `pnpm run lint:css`                 |
| E2E (mocked AI) | `pnpm run test:e2e`                 |
| One test        | `pnpm run test:one "<title>"`       |

## Plans

- `docs/agent-workflow-plan.md`: how the agent pipeline was built (work packages AW0–AW13); it now lives in peppeli.
- `docs/v2/`: the v2 spec (UX proposal, engineering requirements, wireframes) and
  `requirements.md`, which says what becomes of each v1 scenario.
- `docs/data-flow-refactor-plan.md`: v1's completed refactor.
