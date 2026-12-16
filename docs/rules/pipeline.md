# Pipeline notes

Tusch's own steps for peppeli's role skills
([erikhayry/peppeli](https://github.com/erikhayry/peppeli)). Each role reads its
section; the general rules are peppeli's protocol (`plugin/protocol.md` there), and
the commands are in `peppeli.config.json`. Where this file and the protocol
disagree, this file wins.

## Planner

- Start from `architecture.md` to find the code an idea affects.
- Scenarios name controls in plain words ("I delete it from my library") and
  quote only what the user types or reads as data (`testing.md`, "Scenarios").
  Start them from a comic the user made ("Given I made a comic from the article
  …"), not a bundled example (`testing.md`, "Build for real usage").
- When text changes, add a **Copy** section to the ticket after the scenarios:
  a table of message key, `en` and `sv-se`. That is where you review the words.
- **Views affected** are the views in `src/tests/e2e/views.ts` whose screenshot
  baselines should change.

## Tester

- Scenarios go in a feature file next to the route they exercise
  (`src/routes/**/test/<area>.feature`), with steps in `test/steps/<area>.ts`
  or, when shared, `src/tests/e2e/steps/` (`testing.md`, "Scenarios"). Plain
  tests live next to the route too: `src/routes/**/test/*.svelte.e2e.ts`.
- Follow `testing.md`: page objects, `gotoHydrated`, role and name selectors with
  `m.*()` messages, keyboard-only driving, `await expect(...)`, the mock gateway
  and `mock-error:<kind>` markers for failures, and test-only hooks
  (`page.route`, `page.addInitScript`) rather than mocks of internal modules.
- Run one test or scenario with `pnpm run test:one "<title>"` (runs `bddgen` first).

## Developer

- Follow the existing path for a feature (`architecture.md`, `forms.md`): contract
  → command or workflow → form or component → route action map, the way
  `add caption` did.
- Svelte components: Svelte 5 runes only, and run the Svelte autofixer
  (`mcp__plugin_svelte_svelte__svelte-autofixer`) until it reports no issues.
- New views or UI get a screenshot: add the view to `src/tests/e2e/views.ts`.
- **Screenshots:** `pnpm screenshots:update` works in both places; never download
  or copy baselines by hand.
  - In the CI container (agent runs on GitHub: `GITHUB_ACTIONS=true` and
    `PLAYWRIGHT_SCREENSHOTS=1`) it renders the baselines in place into
    `src/tests/e2e/__screenshots__/`. Look at the changed images, then commit them.
  - Locally: push first. It runs CI, renders the baselines there and copies them
    into `src/tests/e2e/__screenshots__/`. Look at the changed images, then commit
    them.
- Merge conflicts in `src/tests/e2e/__screenshots__/*.png`: finish the merge with
  either side, then run `pnpm screenshots:update` and commit the new images.

## Reviewer

Apply these subagents' checklists to the diff (read `.claude/agents/<name>.md`;
on GitHub, inline rather than as a subagent):

| Subagent        | When the diff touches               | Blocking findings                                      |
| --------------- | ----------------------------------- | ------------------------------------------------------ |
| `a11y-reviewer` | `.svelte` files, CSS or `messages/` | critical and serious                                   |
| `ux-reviewer`   | `.svelte` files, CSS or `messages/` | none: post as notes, inline where they point at a line |
| `db-expert`     | a path listed in its Scope          | critical and serious                                   |

Security items besides peppeli's list (blocking if high or critical):

- the API key never reaches the browser (REQ-029); cookie flags are intact
- server actions validate input and return `fail(400)`
- no `event.fetch` to internal APIs, and no new action exposed on a route that
  doesn't use it (REQ-033)
- no prompts in logs, errors or client bundles

The full suite is CI's job (`workflow.md`, "An agent's GitHub token lasts 60
minutes"): run `pnpm test:affected` in the foreground with a 600000 ms timeout,
and rely on the PR's CI run for the rest.

## Tech lead

- REQ-001 … REQ-052 are legacy sequential ids and keep their numbers
  (`requirements.lastLegacyId`); every newer requirement is `REQ-<issue>-<n>`.
- List the tests for a requirement with
  `pnpm exec playwright test --list --grep @REQ-019`; for an issue-scoped id,
  anchor the end: `--grep "@REQ-98-1(?!\d)"`.

## v2 rewrite

Issues labelled `v2` rebuild Tusch on Effect and Effect UI. They are listed, in
order, in the tracking issue "v2: rebuild Tusch on Effect and Effect UI".

- **The spec** is `docs/v2/ux-proposal.md` (what the user sees),
  `docs/v2/engineering-requirements.md` (how the code is written) and
  `docs/v2/wireframes/` (where things sit). The wireframes are low-fidelity:
  scenarios are the contract, not the pictures.
- **Where they disagree with another file in `docs/rules/`**, the v2 docs win
  until that file is rewritten for the new stack.
- **The stack is decided.** Effect, Effect UI and the Kit, with no fallback to
  SvelteKit. Where a Kit module falls short, write that part in Effect UI.
- **Worked on this machine, one issue at a time**, in the tracking issue's order:
  the first open issue whose "After" issues are merged. The agents on GitHub
  don't work `v2` issues, so never add a `status:*` label to one (a status label
  starts them). The 90-minute limit and the 60-minute token don't apply; run the
  checks and the full suite before pushing.
- **Merging.** One PR per issue, with `Closes #<n>`. When every check on it has
  passed, the agent merges it itself: `gh pr merge <n> --merge --admin`
  (allowed for `v2` PRs by the repository owner on 2026-12-16). Never merge with
  a failing or pending check.
- **Decide, don't block.** When the ticket, the spec or the stack leaves a
  choice open, or a problem has more than one fix, pick one and carry on. This
  replaces "Don't guess" in peppeli's protocol for these issues. In your comment
  on the issue add a `Decision:` line per choice: two or three lettered options,
  `a` the one you took, marked `(rec)`, and one line on why. Mention each login
  in `notify`. Such a comment may run past the 10-line limit.
- **Nothing waits for a human.** A change needed under `.github/` or `.claude/`,
  or to `peppeli.config.json`, is noted on the human settings issue, and the work
  is done so that CI passes without it.
- **Scenarios.** A carried scenario keeps its id and its words; only its steps
  and page objects are rewritten. A reworded or new scenario is written by the
  agent and listed in its comment for review after the fact.
  `docs/v2/requirements.md` says which scenarios are carried, reworded or
  retired, and which issue brings each back.
- **Effect APIs** are never written from memory: read
  `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/90_ui` first.
