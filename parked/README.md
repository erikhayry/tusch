# Parked

v1's scenarios and translations, kept while v2 is rebuilt (#621). Nothing here is
built, linted for use or counted by `pnpm run check:requirements`, which reads `src`
only.

- `src/…/*.feature`: every v1 feature file, at its v1 path. An issue that brings a
  scenario back moves it into `src/tests/e2e/<area>/` (docs/rules/testing.md,
  "Scenarios"); `docs/v2/requirements.md` says which issue brings back which.
- `messages/en.json`, `messages/sv-se.json`: v1's translations that v2 doesn't use
  yet. A key moves back to `messages/` in the issue that first uses it, so the
  messages check (every key used) stays strict.
