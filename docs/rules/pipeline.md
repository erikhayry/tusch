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
- `Changes REQ-0xx` for a requirement still in `docs/requirements.md`: move it to
  a scenario with its id and delete the entry in the same commit.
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
| `css-reviewer`  | `.svelte` files or CSS              | critical and serious                                   |
| `ux-reviewer`   | `.svelte` files, CSS or `messages/` | none: post as notes, inline where they point at a line |
| `db-expert`     | a path listed in its Scope          | critical and serious                                   |

Security items besides peppeli's list (blocking if high or critical):

- the API key never reaches the browser (REQ-029); cookie flags are intact
- server actions validate input and return `fail(400)`
- no `event.fetch` to internal APIs, and no new action exposed on a route that
  doesn't use it (REQ-033)
- no prompts in logs, errors or client bundles

`pnpm run test:e2e` takes about three minutes: run it in the foreground with a
600000 ms timeout.

## Tech lead

- REQ-001 … REQ-052 are legacy sequential ids and keep their numbers
  (`requirements.lastLegacyId`); every newer requirement is `REQ-<issue>-<n>`.
- List the tests for a requirement with
  `pnpm exec playwright test --list --grep @REQ-019`; for an issue-scoped id,
  anchor the end: `--grep "@REQ-98-1(?!\d)"`.
