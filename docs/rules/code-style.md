# Code style

Formatting is enforced by Prettier (`prettier.config.js`: tabs of width 2, single
quotes, trailing commas everywhere, print width 100) and ESLint. Run
`pnpm run lint`; fix with `pnpm run format`.

Every `if`, `else`, `for` and `while` body uses braces, even a single statement
(`curly: ['error', 'all']`). Write `if (!panel) { return … }`, not
`if (!panel) return …`: a brace-less body breaks when a second line is added
later and the new line silently runs outside the `if`.

## File size

A file does one job and can be read in one sitting: at most 300 lines of code, 400
for tests (`src/tests/`, `*.test.ts`) and 250 for CSS, not counting blank lines and
comments. `pnpm run lint` enforces it (`max-lines` in ESLint, `tusch/max-lines` in
stylelint, the limits in `scripts/file-sizes.mjs`).

- Split by responsibility, never by line count: no `part-2.ts` or catch-all
  `utils.ts`. In a component, move out selectors, Commands or a section of the view.
  In CSS, give each sub-component its own module.
- A large component keeps its entry file (`panel-image.ts`: `init`, `subscriptions`, `view` and
  its Layers) and puts the rest in a folder named after it: `model.ts` has the Model, the
  Messages and the definition (`PanelImageDef`), and each `*-updates.ts` a record of handlers
  about one thing, written with `PanelImageDef.update('Tag', …)` and spread into `update`.
- Every file is within the limits; there is no list of exceptions. When a change needs room,
  move something out first.
- Never pass by disabling the rule, deleting useful comments or squeezing code together.

## Effect APIs

Effect UI is in public preview, and its API names change. Never write an Effect
API from memory:

1. Read `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/90_ui`
   first.
2. Effect is vendored read-only under `repos/effect` (`git subtree`, from #621).
   Read its `LLMS.md` and the examples under `examples/ui`. Never import from
   `repos/`, edit it or let search, watching or auto-import reach into it.
3. The Effect language service is installed, and its diagnostics are part of the
   typecheck (`pnpm run check`). They are Effect's lint rules: `tsconfig.json`
   names the ones that fail the check, among them floating and unyielded
   effects, missing services, `Date.now()` (use `Clock`), `Math.random()`, a
   global `fetch` and `extends Error`.
4. A name marked _(verify)_ in `docs/v2/` or these rules is confirmed in those
   docs before use. `styling.md`, "Kit notes", records the confirmed names (from
   #630).

## Schema first

- Every app-owned data shape is an Effect `Schema`, and that schema is the single
  source of truth: entities, route params, component Models and Messages, form
  values, stored snapshots, API payloads, prompt DTOs and AI responses.
- TypeScript types are derived from schemas, never written in parallel. Compose
  schemas instead of repeating fields.
- Untrusted data is decoded at every boundary: form input, `localStorage` and OPFS
  reads, route params, HTTP requests and responses, and AI output. A decode
  failure is a typed error, never a thrown exception.
- Framework-owned types stay TypeScript types: no schema that only mirrors a
  framework callback or a DOM attribute.
- Behaviour contracts (`AiGateway`, `AssetStore`, `ComicPersistence`) are
  services, each with a `Context` tag and a `Layer`. The data they pass is
  Schema.

## AI answers

- Every AI request whose answer the app reads names a response schema
  (`responseSchema` on `AiTextRequest` and `AiImageRequest`), and the gateway sends
  it as the provider's JSON response format: OpenAI's `text.format` of type
  `json_schema`, strict (`strictTextFormat`), and Gemini's
  `responseMimeType: 'application/json'` with `responseJsonSchema` (`answerIn`).
  Never ask for JSON in the prompt alone, and never read an answer out of free text.
- One request returns everything one step shows: a round's questions come with
  their answers, never in a second request.
- The two calls with no schema are Gemini's web search and its image model, which
  take none; a second call with the schema writes the answer the app reads.
- Each provider has a test per answer that its request carries the format
  (`openai-gateway.test.ts`, `gemini-response-format.test.ts`). A new answer is
  added to `ANSWER_SCHEMAS` (`src/lib/server/generation/answer-schemas.ts`), which
  the typecheck asks for, and is then tested with the others.
- Why: without the format a model answers in prose now and then, the answer fails
  to decode, and the user sees nothing to choose from.

## Fixed value sets

- A fixed set of values (error codes, Message names, statuses, image formats) is
  defined once, as a Schema literal union or a `const` with `as const`, and every
  use imports it. Never repeat the string literal at a call site.
- Why: a misspelt literal compiles when the type is `string`, and the same code
  spelled in several places drifts apart.
- Changing the user-facing text of a message is a separate concern from the code
  value: the code is an identifier, not copy.

## Errors

- Each expected failure kind is one tagged error class (`Data.TaggedError` or
  `Schema.TaggedError`), recovered with `Effect.catchTag`.
- Defects stay out of the error channel and are caught only at boundaries.
- Commands and workflows declare their errors in their signature. A workflow
  that staged assets rolls them back on failure.
- Provider failures are mapped to typed errors in one place on the server, then
  to an HTTP status and `{ code, message }` (`toApiError`, and for generation
  `toGenerationError`, which adds a safety refusal, in
  `src/lib/server/generation/results.ts`, `src/lib/api/api-error.ts`).
- Users never see raw JSON, a stack trace or "Internal Error": every message is
  translated and says what to do next.

## Effect usage

- Effects are written with `Effect.gen`, and reusable ones are named with
  `Effect.fn`.
- No globals: the AI gateway, storage, clock, router and ID generator are all
  services.
- `Effect.runPromise` appears only at the program edge. Time comes from `Clock`,
  never `Date.now()`.

## Effect UI components

- One definition per component: a Schema Model, `TaggedEnum` Messages, `init`,
  `update`, `subscriptions` and `view` (`Html.component`).
- All state changes happen in the pure `update`. Side effects are returned as
  Commands or Subscriptions.
- Each Command's overlap mode (`concurrent`, `switch` or `queue`) is chosen on
  purpose. No mode ignores a repeat, so a duplicate submit is ignored by the
  Model: `update` issues nothing while a run is going (`styling.md`, "Kit notes").
- State is read from the Model, never from closures. Logic stays out of `view`:
  a derived value is a selector, a pure function tested on its own.
- Sibling instances get `.key(id)`. Services come from `Component.provide`, so a
  missing one is a compile error.
- Every control, surface and feedback state is a Kit component (`styling.md`).

## No non-null assertions

- Never use the `!` operator. Narrow with a guard (`?.`, `if`, `Option`) and
  render or return nothing when data is missing. ESLint enforces it.
- Exception: E2E steps, page objects and helpers under `src/tests/` may use `!`;
  a wrong assumption fails the test instead of crashing the app.

## Naming

- Files are kebab-case (`comic-commands.ts`, `activity-card.ts`), components are
  PascalCase (`ActivityCard`).
- Schemas end in `Schema` and errors in `Error`. Services are named for their
  capability (`AiGateway`, `AssetStore`, `ComicPersistence`).

## User-visible text

- Every user-visible string (labels, alt text, `aria-label`, buttons, empty
  states) is a message in both `messages/en.json` and `messages/sv-se.json`,
  used as `m.key()`. No hard-coded text in components.
- The two locale files must have the same keys, and every key must be used in
  `src`. `pnpm run lint:messages` (`scripts/check-messages.mjs`, part of
  `pnpm run lint`) fails otherwise: add a key to both files, or delete it.
- Message strings hold plain words only: no arrows, ×, icons or other decorative
  symbols, because screen readers read them aloud. Draw a symbol in the view inside
  an `aria-hidden` element.

## Unused code

`pnpm run knip` (in CI) fails on unused files, exports, types and dependencies.
Export only what another module imports, and delete dead code instead of keeping
it "for later".

## Duplication

Keep duplication as low as possible, in app and test code alike (SonarCloud
gates new duplicated lines at 3%). Share a helper instead of copying one, and
use a Scenario Outline for scenarios that differ in one step. Never fix
duplication with `sonar.cpd.exclusions`; it is only for fixture data.

## Comments

Comment the _why_: constraints, ordering, non-obvious trade-offs. Don't narrate
what the code does.
