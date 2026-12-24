# Engineering requirements: Effect and Effect UI

This tab holds the code quality requirements for rebuilding Tusch with Effect v4 for all logic and Effect UI (`effect/ui`) for the front end. They are condensed from the brief "Tusch code quality requirements: Effect + Effect UI", dated 2026-12-16. Items marked _(verify)_ name an API whose exact v4 name must be checked in the shipped docs before use.

## Stack

| Concern      | Before                                      | After                                                                |
| ------------ | ------------------------------------------- | -------------------------------------------------------------------- |
| UI framework | SvelteKit, Svelte 5 runes                   | Effect UI components: Model, Message, update, view                   |
| Components   | shadcn-svelte                               | Effect UI Kit (`effect/ui/kit`, headless)                            |
| Data types   | Zod                                         | Effect `Schema`                                                      |
| Errors       | Result unions, SvelteKit `fail` and `error` | Tagged errors in the Effect error channel                            |
| Dependencies | Imports and factories                       | Services supplied as `Layer`s                                        |
| Side effects | Form enhancers, async functions             | Effect UI `Command`s and `Subscription`s, `Effect.gen`               |
| Server       | Form actions, server-rendered pages         | Static client app plus an Effect `HttpApi` on Vercel Functions       |
| Routing      | File routes                                 | Effect UI `Route` with Schema-typed params                           |
| i18n         | Paraglide                                   | Paraglide, kept                                                      |
| Styling      | Tailwind v4, shadcn theme                   | Plain CSS: CSS Modules, cascade layers, Tusch's own tokens           |
| Tests        | Playwright                                  | playwright-bdd for all E2E, Effect tests for the rest, Bombadil kept |

## Agent set-up before writing Effect code

1. Never write Effect APIs from memory. Read `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/90_ui` first.
2. Vendor Effect as a read-only reference under `repos/effect` with `git subtree`. Exclude `repos/**` from search, watching and auto-import, and never import from it or edit it. Read its `LLMS.md` and the examples under `examples/ui`.
3. Install the Effect language service. Its diagnostics are part of the typecheck.
4. Confirm every _(verify)_ API name in those docs before using it. The names confirmed so far are in `docs/rules/styling.md`, "Kit notes".

## Checks that fail CI

All of these run in CI's `checks` job. Typecheck, lint and the requirement check also run before push. Prettier and ESLint `--fix` run on staged files before commit. Don't fix CI by weakening a check or retrying: a flaky test is a bug to file.

| Check            | Requirement                                                                                                                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typecheck        | `tsc` with `strict: true`, plus Effect language service errors: missing services, floating effects, unyielded effects                                                                                                                                                                       |
| Prettier         | Tabs (width 2), single quotes, trailing commas everywhere, print width 100                                                                                                                                                                                                                  |
| ESLint           | JS and typescript-eslint recommended, braces on every block, no non-null assertions (except E2E code), Effect's LSP-based lint rules                                                                                                                                                        |
| Stylelint        | Raw values (colours, lengths, percentages other than `100%`) only in custom-property declarations in the tokens file. Mobile first, with `min-width: 48em` as the only media width. `outline` only under `:focus-visible`. Every rule in a cascade layer. No `!important`, no ID selectors. |
| CSS Modules      | Every class used exists in its module, and every class in a module is used                                                                                                                                                                                                                  |
| Effect tests     | `vitest run` green                                                                                                                                                                                                                                                                          |
| Dependency rules | dependency-cruiser enforces the rules under "Architecture"                                                                                                                                                                                                                                  |
| File size        | At most 300 lines of code in a file, 400 for tests and 250 for CSS                                                                                                                                                                                                                          |
| Messages         | `en.json` and `sv-se.json` have the same keys, and every key is used                                                                                                                                                                                                                        |
| knip             | No unused files, exports, types or dependencies                                                                                                                                                                                                                                             |
| Requirement ids  | Exactly one `@REQ-…` tag per scenario, with no unknown, duplicate or malformed ids, and none on skipped tests                                                                                                                                                                               |
| Changelog        | A user-facing change adds `changelog/<issue>.<type>.md` with one sentence                                                                                                                                                                                                                   |
| SonarCloud       | Quality gate passes, with at most 3% duplicated new lines                                                                                                                                                                                                                                   |
| E2E              | All scenarios green, including axe in both schemes, Tab order and focus, no sideways scroll at 320 px, the Lighthouse budget, Bombadil and screenshot baselines (REQ-035 … REQ-040, REQ-383-1)                                                                                              |
| Packages         | Only versions published at least 7 days ago; frozen lockfile                                                                                                                                                                                                                                |

## Code style

**Schema first.** Every app-owned data shape is an Effect `Schema` and the single source of truth. That covers entities, route params, component Models and Messages, form values, stored snapshots, API payloads, prompt DTOs and AI responses.

- TypeScript types are derived from schemas, never written in parallel. Schemas are composed rather than repeated.
- Untrusted data is decoded at every boundary: form input, `localStorage` and OPFS reads, route params, HTTP requests and responses, and AI output. A decode failure is a typed error, never a thrown exception.
- Framework-owned types stay TypeScript types. Behaviour contracts (AI gateway, asset store, comic persistence) are services, with a `Context` tag and a `Layer`.
- Each fixed set of values (error codes, message names, statuses, formats) is defined once and imported, never repeated as a string literal.

**Errors.** Each expected failure kind is one tagged error class (`Data.TaggedError` or `Schema.TaggedError`), recovered with `Effect.catchTag`. Defects stay out of the error channel and are caught only at boundaries.

- Commands and workflows declare their errors in their signature. A workflow that staged assets rolls them back on failure.
- Provider failures are mapped to typed errors in one place on the server, then to an HTTP status and `{ code, message }`.
- Users never see raw JSON, a stack trace or "Internal Error": every message is translated and says what to do.

**Effect usage.** Effects are written with `Effect.gen`, and reusable ones are named with `Effect.fn`. There are no globals: the gateway, storage, clock, router and ID generator are all services. `Effect.runPromise` appears only at the program edge, and time comes from `Clock`.

**Effect UI components.**

- One definition per component: a Schema Model, `TaggedEnum` Messages, `init`, `update`, `subscriptions` and `view`.
- All state changes happen in the pure `update`. Side effects are returned as Commands or Subscriptions. Each Command's overlap mode (`concurrent`, `switch` or `queue`) is chosen on purpose. No mode ignores a repeat, so `update` issues nothing while the Model says a run is going, and a duplicate submit never runs twice.
- State is read from the model, never from closures. Logic stays out of `view`. Sibling instances get `.key(id)`. Services come from `Component.provide`, so a missing one is a compile error.

**Naming and text.**

- Files are kebab-case and components PascalCase. Schemas end in `Schema` and errors in `Error`. Services are named for their capability (`AiGateway`, `AssetStore`, `ComicPersistence`). No `!` non-null assertions.
- Every user-visible string, including alt text and `aria-label`, is a message in both locale files. Messages hold plain words only. Symbols are drawn in the view inside `aria-hidden` elements.
- Comments explain why, not what. Dead code is deleted, and duplication is kept to a minimum.

## Architecture

| Concern                                                                | Location                                                                    |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Domain schemas                                                         | `src/lib/types/`                                                            |
| Feature contracts: names, input, result and error schemas, prompt DTOs | `src/lib/features/<feature>/contracts/`                                     |
| Client comic state, commands, workflows                                | `src/lib/features/comics/client/`, `comic-commands.ts`, `workflows/`        |
| Asset storage (OPFS)                                                   | `src/lib/client/assets/`                                                    |
| Layer wiring                                                           | `src/lib/client/layers.ts`, `src/lib/server/layers.ts`                      |
| Components and their CSS Modules                                       | `src/lib/components/<name>/`                                                |
| AI gateway service (OpenAI and mock Layers)                            | `src/lib/server/ai/`                                                        |
| Generation use cases                                                   | `src/lib/server/generation/`                                                |
| HTTP API definition, shared by both sides                              | `src/lib/api/tusch-api.ts`, built from the contracts                        |
| HTTP API handlers                                                      | `src/lib/server/api/`                                                       |
| Vercel Function entry, wiring only                                     | `src/lib/server/vercel-function.ts`, bundled by `scripts/vercel-output.mjs` |
| Tokens, reset, base and print styles                                   | `src/styles/`                                                               |
| Translations                                                           | `messages/en.json`, `messages/sv-se.json`                                   |

**Dependency rules**

- Server code never imports components, client code or client state. Contracts import neither side.
- Components send Messages and run client commands and workflows through Commands. They never import storage, crop or ID generation, and never write the store directly.
- Only the AI gateway Layer imports the OpenAI SDK. Server use cases call the generation service directly, never their own API.
- The client calls the server only through the client derived from the shared API definition. There are no circular imports.

**Data flow for one user action**

1. A view event sends a Message.
2. `update` decodes the input with the contract's Schema. Invalid input becomes a field error, with no request.
3. Server work is a Command that calls the typed API client, which reaches the handler, then the generation service, then `AiGateway`. The endpoint decodes its input and returns 400 with a typed error when it is invalid.
4. The result Message updates loading and error state. Loading and global errors each have one owner component.
5. After a successful server result, a workflow stages assets in OPFS and runs one domain command.
6. That command makes one copy-on-write update and exactly one persistence write of the versioned snapshot.

**Routes.** Every route is client-rendered. Local comic state is loaded once, in a shared parent. Params are decoded with Schema, and a route either has complete data or shows not-found. The server exposes only the endpoints the UI uses (REQ-033). The UI does not need to work before JavaScript loads.

**Server and deployment (Vercel)**

- The client is a static `vite build`. Every non-`/api` path rewrites to `index.html`. Prerendering the shell with `HtmlServerVite.plugin` is optional.
- The API is one `HttpApi` definition built from the feature contracts, with status annotations on its errors. It is implemented with `HttpApiBuilder` and exported as a web handler (`HttpRouter.toWebHandler`) from one Vercel Function (Node.js, Fluid compute, `maxDuration` around 300 s).
- The client uses `HttpApiClient.make(TuschApi)`, so client and server decode with the same schemas.
- The handler is built once per instance from `ServerLive`. `PLAYWRIGHT_TEST=true` swaps in the mock `AiGateway` Layer and nothing else.
- `POST /api/settings/key` checks the key and stores it in an `HttpOnly; Secure; SameSite=Strict; Path=/api` cookie. `GET /api/settings/status` says whether a key is set, never what it is.
- `vite dev` mounts the same handler on `/api`. E2E runs against `vite build` plus a small Node server, so tests exercise production code.

**Storage (critical and serious review findings block).** A change that breaks decoding of a stored snapshot needs a version bump and a migration. Stored data is decoded before use. Each domain command writes once. Image workflows roll back if the metadata write fails, and clean up orphans (REQ-025).

**Security (high and critical findings block).** The key never reaches the browser (REQ-029). Every endpoint decodes its input. Prompts never appear in logs, errors, bundles or Sentry. Sentry sends no cookies, headers, bodies, query params, user info or AI input or output, and masks anything that looks like an OpenAI key.

## Styling and UI

- Every control, surface and feedback state is a Kit component. Never hand-build something the Kit has.
- **CSS Modules** sit next to each component and are applied with `.class(styles.root)`. The only global classes are in the base layer.
- **Cascade layers** are declared once: `reset, tokens, base, kit, components, utilities`. Kit state is styled through the ARIA and data attributes the Kit sets (`docs/rules/styling.md`, "Kit notes"), not extra classes.
- **Tokens** live only in `src/styles/tokens.css`, in OKLCH. Colour roles are paper, ink, surface, muted, primary (comic red), secondary (sunny yellow), accent (pop cyan), danger, focus and border, each with an `-on-` text pair, plus `frame-1…5`. There are also space, size, type (Inter for body, Bangers for display), radius, border, duration and easing tokens. A missing value becomes a new token.
- **Dark mode** comes from `prefers-color-scheme` and `:root[data-theme='dark']`, applied before first paint. In dark mode the paper becomes ink navy and colours brighten. Print always uses light values.
- **Responsive** layouts are mobile first, with one breakpoint at `48em`, logical properties and container queries.
- **Print** has one `@page` rule (A4 portrait) and print rules inside each module. The downloaded comic's stylesheet imports the same tokens. Caption and speech looks come from one table of token references.
- **UI rules**
  - Fonts are bundled and served from the app's origin.
  - Text contrast is at least 4.5:1 and focus rings at least 3:1, and every control has a visible focus ring.
  - Errors persist until the next submission as an Alert, not a toast. Field errors sit next to their field and are linked with `aria-describedby`.
  - Long AI work shows progress in place of the thing being made, in the AI activity card on the main tab. Its animation respects reduced motion.
  - Removals ask first with an AlertDialog. Icon-only buttons have a Tooltip.
  - The downloaded comic has no script and follows the system colour scheme.
- **Accessibility: WCAG 2.2 AA** (critical and serious findings block). Native elements come before ARIA, and every control has a visible label. Everything works by keyboard, and focus moves into dialogs and back. Progress, results and errors reach screen readers. Animations respect reduced motion.

## Testing

| Layer        | Tool                                                                                                 | Covers                                                                                                                                  |
| ------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| E2E          | playwright-bdd scenarios only, against a production build                                            | Every requirement, through the UI                                                                                                       |
| Effect tests | `@effect/vitest` (`it.effect`), `HtmlPlay`, `HtmlScene`, `Story.check`, `Story.explore`, `TestClock` | Schemas, `update` and Commands, domain commands and workflows (including rollback), services, migrations, API handlers, prompt builders |
| Bombadil     | Property-based exploration                                                                           | 2 minutes at 320 px, in CI on its own runner: no console errors, error pages, uncaught exceptions or sideways scroll                    |

- **A scenario is a requirement.** Each one is approved by a human before tests are written and carries exactly one id. New ids are `REQ-<issue>-<n>`. Checks that cover every view are one `Scenario Outline` each, using the views registry as examples. An Effect test that covers part of a requirement names its id in the title.
- **E2E style.** Steps use plain user words and page objects. Tests wait for `data-hydrated` and use the keyboard only, with no `.click()` or `.fill()` except on file inputs. Locators use role and translated name. Scenarios run in parallel from empty storage, and create comics through the UI. AI is always mocked, with failures driven by markers such as `mock-error:auth` in the submitted text. Screenshot baselines are Linux-only.
- **Effect test style.** Dependencies come from test Layers (mock `AiGateway`, in-memory `AssetStore`, `KeyValueStore.layerMemory`, `Router.memory`, `TestHost.layer()`), never module mocks. Time is controlled only through `TestClock`. Components are driven by keyboard through `HtmlPlay`. Assertions check typed errors by tag. Tests share no state.

## Process

- One issue, one branch (`issue-<n>-<slug>`), one focused PR, never stacked.
- The PR body gives what and why, `Closes #<n>`, the tests added, what was left out, follow-up issues and a one-sentence release note.
- Commit subjects are imperative, and the body explains why. Never commit secrets or `.env*` files.
- Before pushing, run the typecheck, full lint, Effect tests and E2E, and report the results honestly.
- When a convention changes, update the rules docs in the same PR.
