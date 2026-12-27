# Workflow

## Issues and labels

- Work is tracked in GitHub issues. The labels come from peppeli
  (`pnpm exec peppeli sync-labels` creates or updates them).
- `status:*` is the pipeline state; an issue has exactly one. Only pick up an
  issue whose label matches your role, and finish by swapping it to the next
  state (peppeli's protocol, "State").
- If you can't finish (ambiguous requirement, repeated failures, turn/time cap),
  set `status:blocked` and comment **why** and what a human must decide.
- `type:bug` work starts with an E2E test that reproduces the bug.

## Where you come in

1. **Questions:** the planner asks numbered questions; option `a` is always its
   recommendation. Reply `1a 2b 3: <text>`.
2. **Scenarios:** it writes Given/When/Then scenarios. Add `status:approved`,
   or comment what to change. Nothing is built before you approve.
3. **The PR** only when it needs you: the approver (`pikku-matti`, a GitHub App)
   approves a clean PR and turns on auto-merge. You get `status:needs-human` and
   a comment saying why when the reviewer left notes, SonarCloud found new
   issues, a screenshot baseline changed, workflow files changed, or another
   check failed. After you comment on a PR, it comes back to you.

A change to an approved scenario's meaning comes back to you as
`status:needs-approval`. Every comment that needs you mentions `@erikhayry`
(`notify` in `peppeli.config.json`), so GitHub notifies you.

## Running the pipeline on GitHub

The pipeline comes from [peppeli](https://github.com/erikhayry/peppeli). Tusch keeps
three short workflows that call peppeli's at `@v2`, so a change there reaches Tusch
when the tag moves, with no commit here:

| Workflow         | Does                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------- |
| `ci.yml`         | The one required check, `test` (see "CI"); Tusch's own                                |
| `agents.yml`     | Runs a role skill when a label, comment or merge asks for one                         |
| `pipeline.yml`   | Upkeep with no AI: keeps pipeline PRs mergeable, `main` green, and approves clean PRs |
| `regenerate.yml` | Started by `pipeline.yml`: renders one PR's screenshot baselines again                |
| `claude.yml`     | Ad-hoc `@claude` mentions; not part of the pipeline; Tusch's own                      |

What starts which role, and what the upkeep does, is in peppeli's
`docs/upkeep.md`. Tusch's settings for both (commands, setup, the Playwright
container, plugins, merge rules, SonarCloud) are in
`peppeli.config.json`; agents never change it, and the workflows read it from
`main` only. Tusch's own steps per role are in `pipeline.md`.

Specific to Tusch:

- When the pipeline merges `main` into a waiting PR, `messages/*.json` are merged
  per key. If both sides changed a screenshot baseline, `main`'s image is taken
  and `regenerate.yml` renders the baselines again from the merged code; look at
  them in the PR's diff.
- The PR's SonarCloud result counts like CI: a failed quality gate sends the
  issue back to `/peppeli:develop` with the findings.
- Only a **human** adding `type:bug` starts the planner. Bugs that agents file as
  follow-ups wait for you to add a `status:*` label. To skip planning for a bug
  with clear reproduction steps, write its Goal and Done when yourself and add
  `status:approved`: an issue that already has a `status:*` label isn't planned.
  (`status:needs-tests` on an issue nobody approved fails the PR's issue gate.)
- **Gates are on** (`gates` in the config; peppeli's `docs/upkeep.md`, "Gates"). Every
  issue has a **Goal** and a **Done when**: Given/When/Then scenarios, or, when a
  scenario doesn't fit, one line saying why and checks that each end in "Verified by:".
  An issue without them gets a comment and loses its `status:*` label. A PR from an
  `issue-<n>-…` branch fails `checks` unless its issue was approved and each scenario
  it promises has a tagged test (`peppeli check-issue --pr`).
- **Local work goes through the same steps.** In Claude Code, a hook
  (`.claude/settings.json`) blocks `gh issue create` with no Goal and Done when, a
  commit or PR on an issue branch whose issue isn't approved, and edits there that
  don't come from a role's subagent. Run `/peppeli:run <issue>`: it starts each role as
  its own agent and asks you for the approval, which it records as `status:approved`
  with `local`, the label that keeps the GitHub agents off the issue. Every question,
  answer and handoff is a comment on the issue.
- **WIP limit: ten issues in progress** (#183; `wipLimit` in the config). An
  eleventh approved issue gets the `queued` label and starts when a slot frees up.
  Scenarios waiting for your approval take no slot.
- **Agent time limit: 90 minutes** (`agentTimeout` in the config). A run that
  hits the limit blocks its issue with a comment.
- **An agent's GitHub token lasts 60 minutes.** `claude-code-action` mints it when
  the run starts, so a run that is still working after an hour can't push, comment
  or move its label, and the issue blocks after two such runs (#510, #511, #447).
  That is why agents run `pnpm test:affected --fast` (`test` in the config), not the
  full suite: on a 4-CPU runner, with each command capped at 10 minutes, the full suite
  took 30 to 60 minutes per run. `--fast` never falls back to the whole suite
  (`testing.md`, "Running"). CI runs everything on the PR in shards and sends a
  failure back to `/peppeli:develop`.
- **The developer agent runs on Sonnet** (`roles.develop` in the config), not peppeli's
  default Haiku: in December 2026 a develop run took 35 minutes (median), an issue
  needed 2.7 of them and one in eight failed, which cost more time than the model saved.
- **Approver:** the App's id and key are the secrets `APPROVER_CLIENT_ID` and
  `APPROVER_PRIVATE_KEY`; `approve` in the config names its bot and the files
  that always need you (screenshot baselines). `main` requires one approval and
  dismisses stale approvals, so a push after approval needs a new one. Your own
  non-pipeline PRs need an approval too; merge them as admin (bypass).
- To take over by hand, run the same skill locally (`/peppeli:develop 42`) or move
  the label yourself.
- **Bookkeeping:** every agent run on GitHub appends a row to `costs.csv` on the
  `bookkeeping` branch and updates one "Cost so far" comment on the issue (an
  API-price estimate, not the subscription bill). `trust.csv` there measures how
  far to trust the agents (#181). The weekly audit copies both to `docs/`
  (`docs/costs.md`, `docs/trust.md`). Local runs aren't recorded.
- **A change to the pipeline itself** (a skill, a workflow, a script) is a PR in
  peppeli, not here (peppeli's `docs/releasing.md`).

## Branches and PRs

- One issue, one branch, one PR. Branch from `main` as `issue-<n>-<slug>`.
  **Never stack PRs**: `main` deletes merged branches, but a stack merged
  out of order still misses `main`.
- `main` is protected: CI (`test`, see "CI") must pass; no force-push.
- PR body: what changed and why, `Closes #<n>`, the tests added, anything
  deliberately left out, follow-ups as new issues (not TODOs), and a
  **Release note**: one user-facing sentence, or "No user-facing change".
- **Changelog:** a user-facing change adds `changelog/<issue>.<type>.md` holding
  that sentence (`changelog/README.md`), in the same PR. One file per issue, so
  open PRs never conflict on it; never edit `CHANGELOG.md`. `pnpm run changelog`
  prints the whole list.
- Keep PRs focused: no unrelated formatting or refactors. File an issue instead.
- Commit messages: imperative subject; body explains why.
- Never commit secrets or `.env*` files.

## CI

`ci.yml` runs its jobs side by side, and `test`, the only required check, passes
only when they all did:

| Job      | Does                                                                                                                       |
| -------- | -------------------------------------------------------------------------------------------------------------------------- |
| `scope`  | Decides full or light (below)                                                                                              |
| `checks` | Typecheck, lint, Effect tests, the requirement ids, changelog entries, knip, the issue gate and the pipeline script checks |
| `e2e`    | The E2E suite in 4 shards, one runner each                                                                                 |
| `audit`  | Web vitals and Bombadil, each alone on a runner of its own (`testing.md`)                                                  |
| `test`   | Waits for the others, merges the shards' reports and uploads `ci-failures` and `screenshots`                               |

Every check `checks` runs is listed in `docs/v2/engineering-requirements.md`,
"Checks that fail CI": the typecheck with the Effect language service, Prettier,
ESLint, stylelint, CSS Modules, the Effect tests, dependency-cruiser, the messages
check, knip, the requirement ids and the changelog.

`checks` also fails when a commit by an agent changes `.github/` or `.claude/`
(`pnpm exec peppeli check-agent-commits`, which also covers `peppeli.config.json`).
`test` runs even when a job it needs failed (`if: !cancelled()`): a required check
skipped that way would count as passed.

- **Light scope:** when a change touches only `docs/`, `changelog/`, `.claude/`
  or top-level `*.md` files, `e2e` and `audit` are skipped (`pnpm exec peppeli ci-scope`);
  the static checks still run. Nothing the app is built from changed, so a slow
  or flaky test can't hold up a docs PR.
- Runs on `main` are never cancelled: every merge gets its own result. On a
  branch, a newer run replaces the older one.
- A failed run lists the failed tests on the summary page of its `test` job
  (`pnpm exec peppeli ci-failures`, from the merged report).
- `e2e` deals the tests into its shards by how long each took (`scripts/ci-shard.mjs`),
  slowest first, each to the shard with the least time so far: the slowest shard is how
  long CI takes. Playwright's `--shard` gives each a contiguous slice, and the slow comic
  and panel tests sort together. A run on `main` that passed saves the times in the
  Actions cache (`test-durations-*`); `scope` restores the newest and hands it to every
  shard as an artifact, so they all deal from the same file. With no times yet, the
  tests are dealt one at a time. A test title must not contain `›`.
- To add a shard, add it to `e2e`'s matrix and to its `SHARD` total.
- `scope` installs nothing, since every other job waits for it: it runs peppeli's CLI
  from a checkout of `erikhayry/peppeli@v2`.
- Don't fix CI by making a check weaker or by retrying. A flaky test is a bug:
  file it.

## Git hooks

Installed automatically by `pnpm install` (`simple-git-hooks`, configured in `package.json`):

| Hook       | Runs                                                                                   |
| ---------- | -------------------------------------------------------------------------------------- |
| pre-commit | Prettier + ESLint `--fix` on **staged files** (`lint-staged`)                          |
| pre-push   | `pnpm run check`, `pnpm run test:unit`, `pnpm run lint`, `pnpm run check:requirements` |

The pre-push hook does nothing on GitHub (`GITHUB_ACTIONS`): an agent there runs the same
checks itself before it hands off, and CI runs them on the PR, so the hook only repeated
them on every push.

`pnpm run check` is the typecheck (`tsc`, strict, with the Effect language service).
It, `pnpm run build` and `pnpm run dev` compile the messages first
(`pnpm run compile:messages`), since `vite.config.ts` loads the API handler, which
imports them; a fresh clone or Vercel's build has none yet.

E2E runs in CI, not in hooks. Use `--no-verify` only in an emergency, and say so in the PR.

## Vercel

Vercel deploys `main` only (`vercel.json`, `git.deploymentEnabled`); branches
and PRs get no preview deployments. v2 deploys a static client and one Vercel
Function for `/api` (`architecture.md`, "Server and deployment"). `vercel.json`
sets framework "Other" and `pnpm run build:vercel`, which writes `.vercel/output`
(the static files, the function with its `maxDuration` and the routes); the
dashboard overrides none of it. Production has no server API key: AI
features need the visitor's own key in Settings. Try a branch locally with
`pnpm run dev`.

## Error monitoring (Sentry)

Sentry reports errors from the client and from the Vercel Function to the Sentry
project `erik-portin-vz/tusch` (v1 used `@sentry/sveltekit`).

- It's on only where `PUBLIC_SENTRY_DSN` is set: Vercel production. Local dev,
  CI and E2E runs send nothing. The client reads it at build time
  (`src/lib/client/monitoring.ts`) and loads `@sentry/browser` on its own, after the app,
  for its uncaught errors and unhandled rejections. The function reads it at run time
  (`ErrorReporter`, `src/lib/server/error-reporter.ts`).
- The function reports only failures the user can't fix (REQ-185-3): an AI answer the
  app can't use, a missing image, any other provider failure, and defects. A rejected
  key, a missing permission, a rate limit or invalid input sends nothing. Each report
  is a fresh error with the failure's code and message, never the request; a defect
  sends only its name. The access middlewares report, through `reportFailures`
  (`src/lib/server/api/report-failures.ts`), so every endpoint does.
- Privacy, in one options module shared by both sides (`src/lib/monitoring/sentry-options.ts`):
  no cookies, headers, request bodies, query params, local variables, source lines,
  breadcrumbs, user info or AI inputs/outputs. Anything that looks like an OpenAI or Google key is
  masked. Keep it that way: the key must never leave the server (REQ-029).
- E2E proves it with a second preview server whose DSN points at a stub
  (`scripts/sentry-stub.mjs`), in the `sentry` Playwright project.
- Readable stack traces come from source maps (#733). Where Vercel has `SENTRY_AUTH_TOKEN`
  (a Sentry auth token that can upload source maps), the client and the function are built
  with hidden maps, and `pnpm run build:vercel` injects a debug id into each script,
  uploads the maps (`scripts/source-maps.mjs`, with `@sentry/cli`) and deletes them, so
  they are never deployed. With no token nothing is uploaded; a failed upload only warns.

## Dependencies

Dependabot (`.github/dependabot.yml`) opens grouped weekly PRs for npm
packages and GitHub Actions. They go through CI like any PR; the agents ignore
them (bot sender). `@playwright/test` is excluded: bump it by hand together
with the CI container tag and the screenshot baselines. Bump the `container:`
tag in `ci.yml` and `container` in `peppeli.config.json`; until both match the locked version,
`pnpm run check:agent-fixtures` fails (`scripts/check-container-tags.sh`).
Changing those files is a human step (peppeli's protocol, "Workflow and agent
files").

`peppeli` itself is a git dependency on its `v1` tag
(`github:erikhayry/peppeli#v1`). The lockfile pins a commit, so the CLI only
changes here when you run `pnpm update peppeli`; the workflows and the plugin
follow the tag on their own.

**Cooldown:** pnpm installs only versions published at least 7 days ago
(`minimumReleaseAge` in `pnpm-workspace.yaml`; `pnpm install --frozen-lockfile`
rejects a lockfile that breaks it), and Dependabot waits 7 days before
proposing a release. To add a newer package, pick a version older than 7 days
(`npm view <pkg> time`); don't relax the policy.

## Before pushing

```sh
pnpm run check
pnpm run lint
pnpm run test:unit
pnpm run test:e2e
```

While working, the quick versions (`testing.md`, "Running") answer in seconds:
`pnpm run check:changed`, `pnpm run test:unit:changed` and `pnpm test:affected`.
They are for speed, not proof: the four above still run before a push.

Report results honestly in the PR, including skipped or flaky tests.

## Docs to keep current

- `docs/v2/`: the v2 spec; `docs/v2/requirements.md` says what becomes of each v1 scenario
- `docs/data-flow-refactor-plan.md`: v1's refactor, done
- `docs/agent-workflow-plan.md`: how the pipeline was built; it now lives in peppeli
- `docs/rules/*`: update in the same PR when a convention changes
