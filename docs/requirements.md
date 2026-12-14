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
