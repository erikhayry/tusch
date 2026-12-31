# Testing

## Three layers

| Layer        | Tool                                                                                                 | Covers                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| E2E          | playwright-bdd scenarios only, against a production build                                            | Every requirement, through the UI                                                                                                       |
| Effect tests | `@effect/vitest` (`it.effect`), `HtmlPlay`, `HtmlScene`, `Story.check`, `Story.explore`, `TestClock` | Schemas, `update` and Commands, domain commands and workflows (including rollback), services, migrations, API handlers, prompt builders |
| Bombadil     | Property-based exploration                                                                           | 2 minutes at 320 px: no console errors, error pages, uncaught exceptions or sideways scroll                                             |

- Every requirement is a scenario (see "Requirements"). There are no plain
  Playwright tests: E2E is scenarios only.
- Prove behaviour through the UI, or an HTTP request for the API. Inject failures
  with test-only hooks (`mock-error:` markers, `page.addInitScript`, `page.route`),
  never with mocks of internal modules.
- `pnpm run test:unit` runs the Effect tests (`vitest run`, from #621).

## Scenarios

New behaviour is written as Gherkin scenarios, run by
[playwright-bdd](https://vitalets.github.io/playwright-bdd/). Each scenario is one
requirement, and the human approves it before tests are written (`pipeline.md`).
For v2 issues, `docs/v2/requirements.md` says which v1 scenarios are carried,
reworded or retired, and `pipeline.md`, "v2 rewrite", says who approves.

- There are no file routes, so E2E lives by place: `src/tests/e2e/<area>/`, one
  folder per place in the app (`library`, `composer`, `workspace`, `reader`,
  `settings`, `app` for checks over the whole app, `api` for the HTTP API). Each
  holds `<topic>.feature` files, `steps/` and `pages/` (page objects). Steps that
  several areas share go in `src/tests/e2e/steps/` (from #622).
- Write steps in plain user words, the way the approved scenario reads. Quote what
  the user types or reads as data (a URL, a title). Name controls in plain words
  ("I delete it from my library"), and let the step find them through `m.*()`
  messages.
- Place words map to v2's places: "my library" is `/`, "the create page" the
  composer, "the comic page" the editor with the cover selected, "the viewer" the Reader
  (`docs/v2/requirements.md`, "How the verdicts were made").
- Import `Given`, `When` and `Then` from `src/tests/e2e/bdd.ts`, and pass data
  between steps through its `ctx` fixture (the comic "Given I made a comic …"
  created).
- Reuse an existing step before writing a new one: `pnpm exec bddgen export`
  lists them.
- A step about the installed app takes the `installed` fixture (`bdd.ts`, #834): a page in a
  real app window, since `display-mode: standalone` can't be emulated.
- `bddgen` writes a test per scenario into `.features-gen/` (gitignored);
  `pnpm run test:e2e` and `pnpm run test:one` run it first.
- A check that covers every view is one `Scenario Outline`, with the views
  registry as its examples.

## Driving the UI

- Navigate with `gotoHydrated(page, url)` (`src/tests/e2e/gotoHydrated.ts`), or a
  page object's `goto()` that uses it. It waits for `<html data-hydrated>`, which
  the app sets once it is interactive.
- Drive the UI by keyboard only (REQ-037): no `.click()`, `.fill()`, `.check()` or
  `.selectOption()` on controls. Use the helpers in `src/tests/e2e/keyboard.ts`:
  `tabTo` (Tab until focused, asserted with `toBeFocused()`), `activate`
  (Enter or Space), `typeInto`, `chooseOption`. The one exception is file inputs,
  which may use `setInputFiles`, and a pointer drag of a panel in the storyboard (`src/tests/e2e/pointer.ts`, REQ-713), which keeps "Move to…" as its keyboard path, and a press of the dimmed area under a box (`pressAt`), which Escape closes too. Kit menus open with Enter on their trigger, move
  with the arrow keys and pick with Enter. A drag always has a keyboard path, such
  as "Move to…".
- Select by role and accessible name using the translation, not raw strings:
  `page.getByRole('button', { name: m.addCaption() })`. Use `{ exact: true }` when
  text could also match a label. Never select by CSS class.
- Always `await expect(locator)…` web-first assertions.
- Page objects hold locators and setup, so a step reads as behaviour only.
- Share helpers instead of copying them: put them in `src/tests/e2e/` (OPFS and
  stored-comic reads in `storage.ts`).
- Scenarios run in parallel, even within one file: a scenario never depends on
  another having run. The `sentry` project is the exception; its scenarios share
  the stub's event list and run one at a time.
- Each scenario starts from empty storage, and the Library starts empty. Make
  comics through the UI (`createComic` in `src/tests/e2e/createdComic.ts`).

## Effect tests

- Effect tests sit next to the code they test, as `<name>.test.ts`.
- Dependencies come from test Layers: the mock `AiGateway`, an in-memory
  `AssetStore`, `KeyValueStore.layerMemory`, `Router.memory` and `TestHost.layer()`. Never mock a module.
- Time is controlled only through `TestClock`.
- Components are driven by keyboard through `HtmlPlay`, and found by role and
  translated name, as in E2E.
- A Play has no browser defaults and runs no mounts: activate a button with
  `play.click` (what Enter and Space deliver), and prove focus moved by a mount
  (into a dialog, sheet or menu, and back) in a `*.document.test.ts` that runs
  in happy-dom (`// @vitest-environment happy-dom`, `BrowserHost`,
  `src/lib/components/kit/document-harness.ts`) or in E2E (`styling.md`, "Kit
  notes").
- Assertions check typed errors by tag.
- Tests share no state.
- An Effect test that covers part of a requirement names its id in its title.
- Snapshots saved by v1 are fixtures: every one must still decode (REQ-022,
  REQ-025, REQ-026).

## AI is always mocked

E2E runs against a production build with `PLAYWRIGHT_TEST=true`, which swaps in
the mock `AiGateway` Layer (`src/lib/server/ai/mock-gateway.ts`) and nothing else.
Never call the real API.

Drive failures from the UI with markers in submitted text:

- `mock-error:auth`, `mock-error:permission`, `mock-error:rate-limit`, `mock-error:upstream`: the gateway
  fails with that error (any request whose messages contain the marker; a text
  request's API key and text model count too, and an image request's API key and two models)
- an API key containing `invalid`: key validation fails
- `mock-error:no-characters`: a create-comic request gets the usual response with
  no characters
- `mock-error:one-character`: the same with only the first character, for the
  singular counts (REQ-297-1)
- A Google key (#60): the mock lists only `gemini-luna` and `gemini-flare-image` for it and
  answers no other models, so a comic made with them proves the provider reached the server.
- `mock-error:refused`: the gateway fails as when OpenAI's safety system refuses a request,
  answered as 422 `content_refused` (#756)
- `mock-error:no-image`: an image request gets a response without an image (every
  attempt, so the one retry fails too; in its messages or the API key)
- `mock-error:no-image-once`: only the first image request of a request gets no
  image; the server's retry succeeds
- `mock-error:invalid-text`: a text request gets a response whose data doesn't
  match the schema
- `mock-error:invalid-crop` (from #647): a crop fix gets boxes outside the image, so the
  server rejects them (in the API key too, since the crop request has no user text)
- `mock-error:no-panels`: a create-comic request gets `panels: []`, so the server
  rejects it as `ai_no_panels` (REQ-762-2)
- A create-comic request with a `Source URL:` line but without web search gets
  `panels: []` too, as the model can't open a page it isn't allowed to read (REQ-762-1).
  Every link request asks for web search, so only a request the server builds without
  it gets no panels
- `mock-error:empty-title`: a create-comic request gets `title: ''`
- `mock-error:no-portrait`, `mock-error:no-landscape`: that variant of a "Portrait
  and landscape" panel image gets no image; the other is still made (REQ-103-3)

Before a panel is drawn the AI reads the brief and may ask (#880). The mock has nothing to
ask, so "Before I draw" shows its plan and waits for Draw (#980; `WorkspacePage.draw()`
presses both buttons); an instruction containing `mock-ask` gets two
questions (`MOCK_PANEL_QUESTIONS` in `mock/assistant-responses.ts`), the first with an answer that
adds a sentence to the scene. A scenario holds or fails that request as `panelQuestions`
(`requests.ts`).

Before a comic is written from a link the AI reads the article and may ask about the story
(#884). The mock has nothing to ask, so the comic is written as it always was; "Instructions
for this comic" containing `mock-ask` get two questions (`MOCK_STORY_QUESTIONS`). A scenario
holds or fails that request as `storyQuestions`, and reads the answers from the body of the
`comic` request.

The outline (#885) works the same way: the mock gives none unless the instructions contain
`mock-outline`, which gets three pages (`MOCK_OUTLINE`). The request is `storyOutline`, and
a comic made with an `outline` gets the sum of its pages' panels.

The story check after writing (#886) reports nothing unless the comic's instructions contain
`mock-story-check`, which gets three things (`MOCK_STORY_CHECK`: a caption for panel 1, a
scene for panel 2, a caption for panel 3), or `mock-story-check-one`, which gets the first.
The request is `storyCheck`.

"Suggest" for a text (#887) always gets the same three (`MOCK_TEXT_SUGGESTIONS`), unless the
text contains `mock-no-suggestions`, which gets none. The request is `textSuggestions`.

After a panel is drawn the AI checks the image (#881). The mock has nothing to report, so
no check shows and a drawing ends as it always did. An instruction containing `mock-review`
gets a check where everything matches, and one containing `mock-miss` gets one miss
(`MOCK_MISS`), whose fix has no marker, so the redraw it asks for reports nothing. A
scenario holds or fails that request as `panelReview`.

A Pages comic draws the portrait alone while "Check after drawing" is on (#882): the
"Portrait drawn" box opens after every such drawing, and the landscape is a request of its
own after "Approve portrait". A scenario that needs both images from one request switches
the check off first. Before that landscape the mock has nothing to ask about the framing;
an instruction containing `mock-frame` gets one question (`MOCK_FRAMING_QUESTION`).

A request's prompt isn't visible in the UI, so the mock also checks rules in it:
an image request without the built-in "keep the text areas clear" rule gets no
image, so a scenario that sees the image proves the prompt has it (REQ-423). A panel image
request needs the rule that updates looks or, for a kids comic, the kid-safe rule that
replaces it (#756).

A panel image request whose user instruction is not empty gets a changed
description for the comic's first character: the instruction goes into its hair
and top-of-outfit fields (REQ-412-2), so a scenario can change a look and see it
carried into the next panel. An instruction holding a `mock-error:` marker changes
no look, so the marker doesn't fail the comic's later requests too.

The markers are read per request, never from shared state, since scenarios run
in parallel against one server.

## Build for real usage

- Features and tests must work for what users actually do: comics they create,
  not only the bundled examples.
- A test setup must not use a shortcut real users can't reach. If the mock blocks
  a real-usage scenario, fix the mock instead of working around it.
- Fixtures stand in only for data v1 saved: example comics from an earlier visit,
  older snapshot formats and old page formats.

## Running

- `pnpm run test:e2e` builds and runs every scenario (Chromium).
- One scenario by title: `pnpm run test:one "<title>"`.
- While working: `pnpm test:affected` runs only the scenarios your change can
  reach since `origin/main` (`--dry-run` to see the list and why). It is a quick
  check, not proof. A file every page depends on (`messages/`, `src/styles/`, the
  shared steps) runs the whole suite; with `--fast` it runs only the checks over every
  view, and a file that reaches more than two areas does the same. Agents on GitHub
  use `--fast`, and CI runs everything.
- While working, for the rest: `pnpm run test:unit:changed` runs the Effect tests that
  import a file changed since `origin/main`, and `pnpm run check:changed` runs `tsc`
  and the Effect diagnostics on the changed files only (about 10 seconds, against 70
  for `pnpm run check`).
- Rerun what failed last time: `pnpm test:failed`.
- Before pushing: `pnpm run check`, `pnpm run lint`, `pnpm run test:unit` and the
  full E2E suite. For flakiness, a cold build and `--repeat-each`.

## Accessibility

- The checks over every view (`src/tests/e2e/app/everyView.feature`)
  run axe (`@axe-core/playwright`) on every view in the registry, in the light and
  the dark scheme, and fail on any violation (REQ-035). They also check Tab order
  and focus rings (REQ-037, REQ-038) and sideways scrolling at 320 px (REQ-040).
- A new view goes in the views registry (`src/tests/e2e/views.ts`), which gives it
  the checks and a screenshot. The proposal's new views (composer modes, the
  workspace on a panel, the cover and the cast, a page, the crop inspector,
  Cover and settings) each get an entry.
- Views of a comic share one comic per scenario, made through the UI the first time
  a check needs it (`comicIds` in `src/tests/e2e/everyView.ts`), so a check only reads
  it. Each scenario starts from empty storage, so a worker can't share one. The font
  check (REQ-294-5) opens each in a fresh context with that comic's stored data.
- The REQ-033 scenario (`src/tests/e2e/app/api.feature`) checks that the API answers
  only the endpoints in its definition, and 404 as JSON for every other path under
  `/api/`. An endpoint is added to the definition only with the UI that calls it
  (`forms.md`, "Adding a feature").

## Exploring (Bombadil)

`src/tests/e2e/app/explore.feature` (REQ-383-1) lets
[Bombadil](https://github.com/antithesishq/bombadil) click and type through the
mocked app for 2 minutes at 320 px. In every state it checks `src/tests/e2e/explore/spec.ts`: no
console errors, no error page, no uncaught exceptions or unhandled rejections,
and no sideways scrolling.

- It runs in its own Playwright project, `explore`, after the others. In CI it
  runs on a runner of its own in the `audit` job (`workflow.md`, "CI").
- A failure attaches Bombadil's output and trace. Replay a violation with
  `node_modules/.bin/bombadil browser test --reproduce <trace>`.
- An app-wide invariant goes in `spec.ts`.
- It always runs in CI. Locally it is skipped unless `PLAYWRIGHT_BOMBADIL=1`.

## Stress testing

`pnpm stress` lets several Bombadil robots loose for as long as you like (`--for 8h`), locally
only; the `stress-test` skill runs it, checks what it finds and files the issues.

- It adds to the CI robot's checks (`src/tests/stress/spec.ts`): stored comics stay readable
  with every panel in one place, no image loses its file, nothing loads for ever, a dialog
  fits the screen, a menu opens by its button, no text is crushed to a few letters a line,
  nothing covers the comic, no raw values, no server defects and no input the server refuses.
- Each round starts at another place, screen size, language and setting (`scripts/stress-rounds.mjs`),
  in comics `seed.ts` made through the UI. Robots also drag, import damaged files, resize, and
  type long words and the mock's failure markers.
- `stress-results/` (ignored by git, emptied at each start) holds `summary.json` and up to four
  traces of each kind of violation. Its `seed.json` belongs to those traces: a replay needs both.
- It runs Playwright's headless shell: in full Chromium every run after a worker's first times
  out. A file to pick is given by its whole path, or Chromium kills the page.
- A check that CI should make too moves to `src/tests/e2e/explore/spec.ts`.

## Performance

- The REQ-039 scenario (`app/webVitals.feature`) audits the Library, a comic and a panel from the
  registry with Lighthouse CI (`@lhci/cli`, desktop preset, median of 3 runs) and
  fails on any metric over budget.
- The budget (LCP 2500 ms, CLS 0.1, TBT 200 ms) lives in `src/tests/e2e/webVitals/budget.ts`. A
  view that misses it gets a temporary override above its measured median, linking
  the ticket that fixes it. If CI variance causes flakes, widen headroom; don't
  retry.
- The audit prints each view's medians beside their limits, so a view that creeps up shows in
  the `audit` job's log before it fails.
- It always runs in CI, in the `audit` job. Locally it is skipped unless
  `PLAYWRIGHT_WEB_VITALS=1`.

## Requirements

- **A scenario is a requirement.** It carries one id tag, on the line above
  `Scenario:` (`@REQ-383-1`).
- A new behaviour needs a scenario in the same PR.
- Skipped scenarios must not be tagged; they prove nothing.
- Ids: REQ-001 … REQ-052 are legacy; new requirements are `REQ-<issue>-<n>`
  (`@REQ-98-1`), so parallel tickets can't collide.
- `pnpm run check:requirements` (in CI) fails on unknown, duplicate, malformed or
  new sequential ids, a scenario without exactly one id, and tagged skipped
  scenarios. It reads `src` only.
- Run the scenarios for one requirement: `pnpm exec playwright test --grep @REQ-019`,
  or list them with `pnpm run test:list @REQ-019`. For an issue-scoped id, anchor
  the end: `--grep "@REQ-98-1(?!\d)"`.

## Screenshots

- The screenshot scenario captures every view in the registry with
  `toHaveScreenshot()`, with dark baselines for the Library, a comic and Settings
  (`src/tests/e2e/app/screenshots.feature`). A new view gets a
  screenshot in the same PR.
- A scenario that takes a screenshot goes in a feature file with `screenshots` in its
  name, like `removalConfirmation.screenshots.feature`. `pnpm screenshots:update` and the
  pipeline's regeneration run `playwright test screenshots`, which picks files by that
  word in their path, so a baseline taken anywhere else goes stale.
- Baselines live in `src/tests/e2e/__screenshots__/` and are Linux-only: CI runs
  inside `mcr.microsoft.com/playwright:<version>-noble` (keep the tag in sync with
  `@playwright/test`; `pnpm run check:agent-fixtures` checks it). Locally the
  screenshot scenarios are skipped unless `PLAYWRIGHT_SCREENSHOTS=1`; macOS images
  won't match, so never commit them.
- Intended UI change: run `pnpm screenshots:update`, look at the images and commit
  them. It rewrites only the baselines that no longer match (`--update-snapshots=changed`),
  so anti-aliasing noise in an unchanged view doesn't turn up as a change (#819). Locally it pushes the branch, runs CI with `update_screenshots` and
  downloads the new baselines.
- A missing baseline fails CI with a "commit these baselines" error; the images are
  in the run's `screenshots` artifact.
- Keep views deterministic: the mock gateway, fixed fixtures, no time-dependent
  content. Mask anything volatile rather than retrying.
