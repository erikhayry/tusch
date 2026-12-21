# Pipeline notes

Tusch's own steps for peppeli's role skills
([erikhayry/peppeli](https://github.com/erikhayry/peppeli)). Each role reads its
section; the general rules are peppeli's protocol (`plugin/protocol.md` there), and
the commands are in `peppeli.config.json`. Where this file and the protocol
disagree, this file wins.

## Every role

- Scratch output (logs, JSON, downloaded artifacts, probes) goes under `.agent-tmp/` at
  the repo root, which is gitignored. Write there and leave it: don't remove files one
  by one (#876).
- Read files with the Read tool and search with Grep, not `cat`, `sed`, `head` or
  `grep` in Bash. A Bash call is for running something (#876).
- Run each command from the repo root, one per Bash call, with paths from the root
  and no `cd … &&` in front: a compound command or a `cd` is often refused, which
  costs a turn and a retry (#875).

## Planner

- Start from `architecture.md` to find the code an idea affects, and from
  `docs/v2/ux-proposal.md` for where it sits in the app.
- Scenarios name controls in plain words ("I delete it from my library") and
  quote only what the user types or reads as data (`testing.md`, "Scenarios").
  Start them from a comic the user made ("Given I made a comic from the article
  …"), not a bundled example (`testing.md`, "Build for real usage").
- When text changes, add a **Copy** section to the ticket after the scenarios:
  a table of message key, `en` and `sv-se`. That is where you review the words.
- **Views affected** are the views in the views registry
  (`src/tests/e2e/views.ts`) whose screenshot baselines should change.

## Tester

- Scenarios go in the feature file for their place in the app,
  `src/tests/e2e/<area>/<topic>.feature`, with steps in `<area>/steps/` and page
  objects in `<area>/pages/`; shared steps go in `src/tests/e2e/steps/`
  (`testing.md`, "Scenarios"). E2E is scenarios only.
- Follow `testing.md`: page objects, `gotoHydrated`, role and name selectors with
  `m.*()` messages, keyboard-only driving, `await expect(...)`, the mock gateway
  and `mock-error:<kind>` markers for failures, and test-only hooks
  (`page.route`, `page.addInitScript`) rather than mocks of internal modules.
- Effect tests for the `update`, Commands and workflows behind a scenario sit next
  to that code and name the requirement id in their title.
- Run one scenario with `pnpm run test:one "<title>"` (runs `bddgen` first), and
  the Effect tests with `pnpm run test:unit`.

## Developer

- **While you work, run the quick checks**, each in seconds: the scenario you are on
  with `pnpm run test:one "<title>"`, `pnpm run check:changed` and
  `pnpm run test:unit:changed` (`testing.md`, "Running"). Run the commands in
  `commands.checks` and `commands.test` once, when the scenarios pass, not after every
  edit: the typecheck alone is over a minute.
- Follow the path for a user action (`forms.md`): contract → domain command and
  workflow → endpoint and handler for server work → Message, `update` and Command
  in the component.
- Read the Effect docs before writing Effect code, and never write an Effect API
  from memory (`code-style.md`, "Effect APIs"). The typecheck includes the Effect
  language service.
- Build every control from the Kit, style it with its CSS Module and the tokens
  (`styling.md`), and record any Kit gap under "Kit notes".
- New views or UI get an entry in the views registry, which gives them the checks
  over every view and a screenshot.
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
on GitHub, inline rather than as a subagent).

| Subagent        | When the diff touches                                       | Blocking findings                                      |
| --------------- | ----------------------------------------------------------- | ------------------------------------------------------ |
| `a11y-reviewer` | components (`src/lib/components/`), CSS or `messages/`      | critical and serious                                   |
| `ux-reviewer`   | components (`src/lib/components/`), CSS or `messages/`      | none: post as notes, inline where they point at a line |
| `db-expert`     | a path listed in its Scope, `src/lib/types/` or persistence | critical and serious                                   |

Security items besides peppeli's list (blocking if high or critical;
`architecture.md`, "Security"):

- the API key never reaches the browser (REQ-029); the cookie flags are intact
- every endpoint decodes its input and answers 400 with a typed error
- the client reaches the server only through the typed API client, and no
  endpoint is added that the UI doesn't call (REQ-033)
- no prompts in logs, errors, client bundles or Sentry

The checks and the suite are CI's job (`workflow.md`, "An agent's GitHub token lasts
60 minutes"): the developer ran them before handing off, CI runs all of them on the PR
you open, and the pipeline sends a failure back to `/peppeli:develop`. Run only the
issue's own scenarios, each with `pnpm run test:one "<title>"`, to see them pass.

## Tech lead

- REQ-001 … REQ-052 are legacy sequential ids and keep their numbers
  (`requirements.lastLegacyId`); every newer requirement is `REQ-<issue>-<n>`.
- List the scenarios for a requirement with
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
