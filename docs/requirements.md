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

## Generation API

## Accessibility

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
