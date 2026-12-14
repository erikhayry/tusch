# Testing

## E2E is the only test layer

- Write Playwright E2E tests only: scenarios (below) and plain tests. There is no
  unit-test runner: Vitest and all unit/component tests were removed (AW5). Don't
  add `*.spec.ts` files.
- Every requirement is a scenario, or an entry in `docs/requirements.md` with at
  least one E2E test.
- Prove behaviour through the UI (or an HTTP request, as in
  the REQ-033 scenario in `src/tests/e2e/everyView.feature`); inject failures with test-only hooks
  (`mock-error:` markers, `page.addInitScript`, `page.route`) rather than mocks
  of internal modules.
- `pnpm generate page` scaffolds a route with an E2E test and a page object.

## Where and how

- Tests live next to their route: `src/routes/**/test/*.svelte.e2e.ts`, with a
  page object in `test/utils/` (e.g. `(local)/comic/create/test/utils/createPage.ts`).
- Navigate with `gotoHydrated(page, url)` (`src/tests/e2e/gotoHydrated.ts`), or
  a page object's async `goto()` that uses it. It waits for `<html data-hydrated>`;
  interacting earlier can turn a submit into a native POST.
- Drive the UI by keyboard only (REQ-037): no `.click()`, `.fill()`, `.check()`
  or `.selectOption()` on controls. Use the helpers in
  `src/tests/e2e/keyboard.ts`: `tabTo` (Tab until focused, asserted with
  `toBeFocused()`), `activate` (Enter/Space), `typeInto`, `chooseOption`
  (`<select>`). The one exception is file inputs, which may use
  `setInputFiles` because a native file dialog can't be driven. shadcn-svelte
  menus (`Dropdown Menu`) open with Enter on their trigger, move with the
  arrow keys and pick with Enter; their choices have the role `menuitemradio`
  (see `chooseTheme` in `src/tests/e2e/theme.ts`). Wait for
  `gotoHydrated` before pressing keys. A lint rule is deliberately not used;
  this is a convention.
- Select by role and accessible name using the translation, not raw strings:
  `page.getByRole('button', { name: m.addCaption() })`. Use `{ exact: true }`
  when text could also match a label (`getByText` is case-insensitive).
- Always `await expect(locator)…` web-first assertions.
- Share helpers instead of copying them between test files: put them in
  `src/tests/e2e/` (e.g. `storage.ts` for OPFS and stored-panel reads), and
  loop over cases that differ in one step (see `code-style.md`, "Duplication").
- Tests run in parallel, even within one file (`fullyParallel`; CI deals single tests
  into its shards): a test never depends on another having run. The `sentry` project is the
  exception; its tests share the stub's event list and run one at a time.
- Each test starts from fresh storage (Playwright context); the library
  starts empty (#326). Create data through the UI when a test needs a user-made comic
  (see `createComic` in `src/tests/e2e/createdComic.ts`).

## Scenarios

New behaviour is written as Gherkin scenarios, run by
[playwright-bdd](https://vitalets.github.io/playwright-bdd/). Each scenario is
one requirement (see "Requirements") and the human approves it before tests are
written (`pipeline.md`).

- Feature files live next to their route: `src/routes/**/test/<area>.feature`
  (e.g. `(local)/test/library.feature`). App-wide ones go in `src/tests/e2e/`.
- Write steps in plain user words, the way the approved scenario reads. Quote
  what the user types or reads as data (a URL, a title). Name controls in plain
  words ("I delete it from my library"), and let the step find them through
  `m.*()` messages, as every test does.
- Step definitions: next to the route in `test/steps/<area>.ts`, or in
  `src/tests/e2e/steps/` when several areas share them. Import `Given`, `When`,
  `Then` from `src/tests/e2e/bdd.ts`. Reuse page objects and the keyboard
  helpers; every rule under "Where and how" applies to steps.
- Pass data between steps through the `ctx` fixture (`bdd.ts`), e.g. the comic
  that "Given I made a comic …" created.
- Reuse an existing step before writing a new one: `pnpm exec bddgen export`
  lists them.
- `bddgen` writes a test per scenario into `.features-gen/` (gitignored);
  `pnpm run test:e2e` and `pnpm run test:one` run it first.

## Exploring (Bombadil)

`src/tests/e2e/explore/explore.feature` (REQ-383-1) lets
[Bombadil](https://github.com/antithesishq/bombadil), a property-based tester,
click and type through the mocked app for 2 minutes at 320 px wide, starting at
`/settings` (server-rendered, so it has links before any script runs). In every
state it reaches it checks `src/tests/e2e/explore/spec.ts`: no console errors, no
error page (a form rejecting input with 400 is expected), no uncaught exceptions
or unhandled rejections, and no sideways scrolling.
The one rejection it lets through is a failed import of the app's own
`/_app/immutable/` module (#415), and the console error that same import logs: the
robot left the page mid-import, and SvelteKit owns that import, so the app can't catch it. One server serves one build, so under
test that file can't really be missing.

- It runs in its own Playwright project, `explore`, after all the others and
  after the web-vitals audit, so the two don't compete for the CPU. In CI each runs
  on a runner of its own in the `audit` job, beside the E2E shards (`workflow.md`, "CI").
  `pnpm run test:one` and `test:list` pass `--no-deps`, so a single test doesn't
  pull in the whole suite.
- A failure attaches Bombadil's output and trace. Replay a violation with
  `node_modules/.bin/bombadil browser test --reproduce <trace>`, and see what the
  robot saw with `node_modules/.bin/bombadil trace <trace> --screenshots <dir>`.
- An app-wide invariant goes in `spec.ts`. Like web vitals, it is a non-
  Playwright tool driven from a tagged scenario, so `check:requirements` sees it.
- It always runs in CI. Locally it is skipped unless `PLAYWRIGHT_BOMBADIL=1`.
- It runs on Playwright's Chromium (`CHROME`), so CI needs no second browser.

## AI is always mocked

E2E runs against a production build with `PLAYWRIGHT_TEST=true`, which swaps in
`src/lib/server/ai/mock-gateway.ts` (canned responses from
`src/tests/mock/openAi/openAiResponse.ts`). Never call the real API.

Drive failures from the UI with markers in submitted text:

- `mock-error:auth`, `mock-error:rate-limit`, `mock-error:upstream`: the gateway
  throws that error (any request whose messages contain the marker; a text request's
  API key and text model count too, and an image request's two models)
- an API key containing `invalid`: key validation returns `success: false`
- `mock-error:no-characters`: a create-comic request gets the usual response with no
  characters, so a comic without characters can be made through the UI
- `mock-error:one-character`: the same with only the first character, for the
  singular counts (REQ-297-1)
- `mock-error:no-image`: an image request gets a response without an image
  (every attempt, so the one retry fails too; in its messages or the API key)
- `mock-error:no-image-once`: only the first image request of a request gets no
  image; the server's retry succeeds
- `mock-error:invalid-text`: a text request gets a response whose data doesn't
  match the schema
- `mock-error:invalid-crop`: a crop fix gets boxes outside the image, so the server
  rejects them (in the API key too, since the crop request has no user text)
- `mock-error:no-panels`: a create-comic request gets the usual response with
  `panels: []`, so the server rejects it as `invalid_ai_response` (REQ-373-1)
- `mock-error:empty-title`: a create-comic request gets the usual response with
  `title: ''`, so a comic with an empty title can be made through the UI
- `mock-error:no-portrait`, `mock-error:no-landscape`: the portrait (or landscape)
  request of a "Portrait and landscape" panel image gets no image, told apart by
  the requested `size`; the other variant is still made (REQ-103-3)

A request's prompt isn't visible in the UI, so the mock also checks rules in it: an
image request without the built-in "keep the text areas clear" rule (a cover's own
for the cover) gets no image, so a scenario that sees the image proves the prompt
has it (REQ-423). The mock imports the rule's text from `utils/ai/utils/messages.ts`.

The response markers are read per request, never from shared state, since tests
run in parallel against one server.

A panel image request whose `USER INSTRUCTION` is not empty gets a changed
description for the comic's first character: the instruction is put in its hair
and top-of-outfit fields (REQ-412-2). The image's other characters, and every
request with no instruction, keep their descriptions, so a test can change a
character's look on a created comic and see it carried into the next panel.

## Build for real usage

- Features and tests must work for what users actually do: comics they create,
  not only the bundled examples.
- A test setup must not use a shortcut real users can't reach (e.g. seeded
  example data when the feature must also work on a created comic). If the mock
  blocks a real-usage scenario, fix the mock instead of working around it.
- When a test deviates from the ticket's setup, the real-usage scenario must
  still be covered.

## Running

- `pnpm run test:e2e` builds and runs everything (Chromium).
- One test or scenario by title: `pnpm run test:one "<title>"`.
- One area: `pnpm exec playwright test comic/create`. Parentheses in paths are
  regex, so escape them or pass a substring. Run `pnpm exec bddgen` first when
  feature files changed.
- While working: `pnpm test:affected` runs only the tests your change can reach
  since `origin/main` (committed or not; `--base <ref>` for another base,
  `--dry-run` to see the list and why). A test that imports a changed file runs;
  a route that imports one runs the tests in its nearest `test/` folder and their
  scenarios; a `.svelte` or `.css` change also runs the view checks
  (`a11y`, `keyboard`, `header` …); messages, `app.html`, hooks, the mock, config
  and the lockfile run everything (`scripts/test-affected.mjs`). It is a quick
  check, not proof.
- Rerun what failed last time: `pnpm test:failed`.
- Before pushing: `pnpm run check`, `pnpm run lint`, and the full E2E suite.
  For flakiness, `rm -rf build && pnpm run test:e2e` (cold) and `--repeat-each`.

## Accessibility

- The REQ-035 scenario (`src/tests/e2e/everyView.feature`) runs axe
  (`@axe-core/playwright`) on every view in `src/tests/e2e/views.ts`, in both the
  light and the dark colour scheme, and fails on **any** violation. The same file
  holds the other checks over every view: Tab order and focus indicators (REQ-037,
  REQ-038), no sideways scrolling at 320 px (REQ-040) and the route action maps
  (REQ-033). It runs locally too, unlike the screenshots.
- A new view goes in `views.ts`, which gives it both a screenshot and an axe
  scan.
- A check over every view imports `test` from `views.ts` and calls
  `openView(name)`, which returns the view's page. Views of a comic share one
  comic per worker, made through the UI the first time a test needs it (that test
  gets the making's time on top of its own), so the check must only read it; a test that changes a comic makes its own
  (`createCompleteComic`). Narrow views open at phone width, and a check that
  doesn't run `VIEW_ACTIONS` loops over `PLAIN_VIEWS`.
- Pages render through `Page.svelte`, which sets the document title and the
  `<main>` landmark. Every form control needs a label (a visible `<label>`, or
  `aria-label` when there's no room for one).

## Performance

- The REQ-039 scenario (`src/tests/e2e/webVitals/webVitals.feature`) audits `landing`, `comic` and
  `panel` from `views.ts` with Lighthouse CI (`@lhci/cli`, desktop preset,
  Playwright's Chromium, median of 3 runs) against the preview server on port
  4173 and fails on any metric over budget. Like Bombadil ("Exploring"), it is a
  non-Playwright tool (`webVitals/audit.ts`) driven from a tagged scenario,
  so `check:requirements` sees it.
- The budget (LCP 2500 ms, CLS 0.1, TBT 200 ms) lives in
  `src/tests/e2e/webVitals/budget.ts`. A view that misses it gets a temporary
  entry in `VIEW_BUDGET_OVERRIDES` above its measured median, linking the ticket
  that fixes it. If CI variance causes flakes, widen headroom; don't retry.
- It always runs in CI. Locally it is skipped unless `PLAYWRIGHT_WEB_VITALS=1`
  (it takes about 2 minutes).
- It is its own Playwright project, `audit`, which runs after the tests, so they
  don't load the CPU it measures. In CI it runs in the `audit` job, on a runner of
  its own (`workflow.md`, "CI").

## Requirements

- **A scenario is a requirement.** It carries one id tag, on the line above
  `Scenario:` (`@REQ-383-1`); the generated test carries it too.
- **`docs/requirements.md` is the older ledger**, moving to feature files one
  area at a time (a ticket per area). A requirement moves with its id: the
  scenario takes the tag and the entry is deleted in the same commit. Add no new
  entries there.
- Every plain E2E test proves one or more requirements and carries their ids as
  Playwright tags:
  `test('add caption', { tag: ['@REQ-019', '@REQ-022'] }, async ({ page }) => …)`.
  Tag a `test.describe` to cover all its tests. It may tag a scenario's id too.
- A new behaviour needs a scenario in the same PR. Closing a gap in the ledger:
  tag the test and delete `gap` from the entry.
- Skipped tests and scenarios must not be tagged; they prove nothing.
- Ids: REQ-001 … REQ-052 are legacy; new requirements are
  `REQ-<issue>-<n>` (e.g. `@REQ-98-1`), so parallel tickets can't collide.
- `pnpm run check:requirements` (in CI) fails on unknown, duplicate, malformed or
  new sequential ids, a scenario without exactly one id, untested ledger entries,
  stale gaps and tagged skipped tests or scenarios.
- Run the tests for one requirement: `pnpm exec playwright test --grep @REQ-019`,
  or list them with `pnpm run test:list @REQ-019`.
  For an issue-scoped id, anchor the end so `@REQ-98-1` doesn't also match
  `@REQ-98-10`: `--grep "@REQ-98-1(?!\d)"`.

## Screenshots

- `src/tests/e2e/screenshots.e2e.ts` captures every view in `views.ts` with
  `toHaveScreenshot()`. **A new view gets a screenshot test in the same PR.**
  `landing`, `comic` and `settings` also have dark baselines (`*-dark.png`).
- Baselines live in `src/tests/e2e/__screenshots__/` and are **Linux-only**: CI
  runs inside `mcr.microsoft.com/playwright:<version>-noble` (keep the tag in
  sync with `@playwright/test`; `pnpm run check:agent-fixtures` checks every
  workflow's tag against the lockfile). Locally the screenshot tests are skipped
  unless `PLAYWRIGHT_SCREENSHOTS=1`; macOS images won't match, so never commit them.
- **Intended UI change:** run `pnpm screenshots:update`, look at the images, and
  commit them. Locally it pushes the branch first, runs CI with
  `update_screenshots` and downloads the new baselines. Inside the CI container
  (agent runs on GitHub, where `GITHUB_ACTIONS=true` and `PLAYWRIGHT_SCREENSHOTS=1`
  are set) it renders them in place instead, since the agent token can't dispatch
  workflows. GitHub's image diff in the PR is the visual review.
- A missing baseline fails CI with a "commit these baselines" error; the images
  are in the run's `screenshots` artifact. Diffs of failed comparisons are in
  `screenshot-diffs-<shard>`.
- Keep views deterministic: mock gateway, fixed stored fixtures, no time-dependent
  content. Mask anything volatile (`mask: [locator]`) rather than retrying.
