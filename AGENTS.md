# Agent instructions

Tusch v2 is built with Effect and Effect UI; `docs/v2/` is the spec. The project
rules live in `docs/rules/`. Read them before changing code:

- `docs/rules/architecture.md`: the stack, where code goes, routes, dependency
  rules, server, storage and security
- `docs/rules/code-style.md`: Effect APIs, Schema first, tagged errors, Effect UI
  components, naming and text
- `docs/rules/forms.md`: a user action, from Message to domain command
- `docs/rules/styling.md`: the Kit, CSS Modules, cascade layers and tokens
- `docs/rules/testing.md`: playwright-bdd scenarios, Effect tests, mocked AI
- `docs/rules/workflow.md`: issues, labels, branches, PRs, CI
- `docs/rules/pipeline.md`: Tusch's steps for each role of the agent pipeline, whose
  protocol and skills come from [peppeli](https://github.com/erikhayry/peppeli),
  and the rules for the v2 issues

`CLAUDE.md` imports the same files for Claude Code.
