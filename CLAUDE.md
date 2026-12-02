# Claude instructions

Tusch is a local-first SvelteKit (Svelte 5) app that turns a source article into
a comic using OpenAI. Comic metadata lives in `localStorage`, images in OPFS;
the server only proxies AI generation.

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
`css-reviewer` (styling conventions), `ux-reviewer` (flow, states, copy; advisory)
and `db-expert` (local storage, schemas and OPFS). `docs/rules/pipeline.md` says
when the reviewer applies each one. peppeli brings `pipeline-expert`.

## Commands

| Task            | Command                             |
| --------------- | ----------------------------------- |
| Install         | `pnpm install`                      |
| Dev server      | `pnpm run dev`                      |
| Typecheck       | `pnpm run check`                    |
| Lint / format   | `pnpm run lint` / `pnpm run format` |
| Lint CSS only   | `pnpm run lint:css`                 |
| E2E (mocked AI) | `pnpm run test:e2e`                 |
| One test        | `pnpm run test:one "<title>"`       |

## Plans

- `docs/agent-workflow-plan.md`: how the agent pipeline was built (work packages AW0–AW13); it now lives in peppeli.
- `docs/data-flow-refactor-plan.md`: the completed refactor; background for the module boundaries.
