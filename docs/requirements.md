# Requirements

The older ledger of how Tusch must behave. Requirements are moving to scenarios
in feature files (`src/**/*.feature`; `docs/rules/testing.md`, "Scenarios"), one
area at a time. Owned by the tech lead.

- Add no new entries here: a new requirement is a scenario.
- A requirement moves with its id, and its entry is deleted here in the same
  commit. `pnpm run check:requirements` reads both places until this file is empty.
- Every active requirement is proven by at least one E2E test tagged with its id:
  `test('…', { tag: '@REQ-012' }, async ({ page }) => …)`.
- `Proven by: gap` marks a requirement with no E2E test yet. Gaps are closed by
  AW4 (#29); add none without a linked issue.
- Requirements that no longer apply are deleted (git history keeps them).
- `pnpm run check:requirements` (also in CI) checks ids, tags and gaps.

## Comic page

## Panel page

## Persistence and navigation

## Settings and API key

## Feedback

## Security

### REQ-033 Routes accept only the actions their forms use

- Status: active
- Statement: each page accepts POSTs only to the form actions its own forms use (the start page: delete, the key form and the models dialog that follows a key save, #480); any other action name returns 404.
- Why: limits what a crafted request can trigger (e.g. no AI generation from the settings page).
- Proven by: tagged tests

## Generation API

## Accessibility

### REQ-035 Every view passes an axe scan

- Status: active
- Statement: every view (landing, create, comic, view, panel, raw, not found, settings) has no axe violations, in both the light and the dark colour scheme: each has a page title, a main landmark, labelled form controls and sufficient colour contrast.
- Why: screen-reader and keyboard users must be able to use every view; tests select by role and name, so missing labels break both.
- Proven by: tagged tests

### REQ-037 Every control can be operated with the keyboard alone

- Status: active
- Statement: every interactive control (links, buttons, form fields, selects) can be reached with Tab, in a sensible order, and operated with the keyboard alone (Enter/Space, typing, arrow keys).
- Why: keyboard-only users must be able to use every view; axe doesn't check operability. The E2E suite itself drives the UI by keyboard, so it doubles as this check.
- Proven by: tagged tests

### REQ-038 The focused control has a visible focus indicator

- Status: active
- Statement: when a control receives focus by keyboard, it shows a visible indicator (non-zero outline or box-shadow, distinct from its unfocused state). The indicator uses the accent colour in both colour schemes, and the accent has at least 3:1 contrast against the background of the active scheme.
- Why: keyboard users must see where they are (WCAG 2.4.7); axe doesn't check it.
- Proven by: tagged tests

### REQ-040 No view scrolls horizontally at 320 px

- Status: active
- Statement: at a viewport 320 CSS px wide, no view (landing, create, comic, view, panel, raw, not found, settings) scrolls horizontally: the document is no wider than the viewport, and long content such as the raw JSON wraps or scrolls inside its own box. On the comic page only the panel strip scrolls sideways, inside its card.
- Why: WCAG 1.4.10 (Reflow); users on narrow screens or at high zoom must not have to scroll in two directions.
- Proven by: tagged tests

## Appearance

## Performance

### REQ-039 Core views meet the web vitals budget

- Status: active
- Statement: the landing, comic and panel views, audited by Lighthouse (desktop preset) on the production build, meet LCP ≤ 2.5 s, CLS ≤ 0.1 and TBT ≤ 200 ms (median of 3 runs). A view that exceeds a budget fails the check, and the failure names the view and the metric.
- Why: nothing else stops a change from making the app slow or visually unstable. TBT is the lab proxy for INP, which Lighthouse navigation audits can't measure.
- Proven by: tagged tests

### REQ-316-1 A script makes one swatch image per preset style through the JSON API

- Status: active
- Statement: `node scripts/style-swatches.mjs` sends one fixed panel prompt (the same scene for every style: one character, head and shoulders) to `POST /api/generate/panel-image` on `--base-url` (default `http://localhost:5173`) with `style: <id>`, `imageFormat: landscape` and the models from `--text-model` and `--image-model` (REQ-358-1; without both it exits non-zero with a message and sends no request), and writes the returned landscape image unchanged to `<out>/<style-id>.webp` (`--out`, default `static/styles`). The key comes from `OPENAI_API_KEY` and is sent as `Authorization: Bearer`; it is never printed.
- Why: the style cards need swatch art that the pipeline can't make, so the owner makes it locally with their own key (#316).
- Proven by: tagged tests

### REQ-316-2 The script covers every preset style or only the ones named

- Status: active
- Statement: with no `--style` the script makes a swatch for every preset style (the ten in REQ-306-1, not Custom); each `--style <id>` (repeatable) limits it to those styles and leaves the other files untouched; an unknown id exits non-zero, names the id and makes no request.
- Why: updating one style must not change the others' images (#316).
- Proven by: tagged tests

### REQ-316-3 A failed style is reported and its file kept

- Status: active
- Statement: a style whose request fails is reported by id with the endpoint's `message`, its existing file is kept, the other styles still run, and the script exits non-zero; without `OPENAI_API_KEY` it exits non-zero with a message and sends no request.
- Why: one failed request must not lose a good image or hide the failure (#316).
- Proven by: tagged tests

### REQ-349-1 Every text request uses a schema OpenAI's strict mode accepts

- Status: active
- Statement: the structured-output schema of every text request the server sends to the AI provider (create comic, insert panel, fix character crop) is accepted by OpenAI's strict mode, so creating a comic, inserting a panel and fixing a character crop work on a comic the user created. The mock gateway builds the same text format as the real one, so a rejected schema fails the request in E2E too.
- Why: `previous` on character images made the API reject every create-comic request in production (#349).
- Proven by: tagged tests
