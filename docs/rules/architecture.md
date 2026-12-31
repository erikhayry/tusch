# Architecture

Tusch is a local-first app built with Effect and Effect UI (v2, from the
"v2 rewrite" issues). It is a static client plus one Effect `HttpApi` on a
Vercel Function. Comic metadata lives in `localStorage`, images in OPFS, and
the server only proxies AI generation. The spec is `docs/v2/`; where a rule
names code that a v2 issue hasn't built yet, it says "from #n".

## Stack

There is no SvelteKit, Svelte, shadcn-svelte, Tailwind or Zod in v2, and no
server rendering or form actions.

## Dependency rules

Enforced by dependency-cruiser (`.dependency-cruiser.cjs`, `pnpm run lint:deps`,
part of `pnpm run lint`). Change a rule there in the same PR as here.

- Server code (`src/lib/server/**`, `api/`) never imports components, client
  code (`src/lib/client/**`, any `features/*/client`) or client state.
- The client never imports server code: it calls the server only through the
  client derived from the shared API definition (`HttpApiClient.make(TuschApi)`). The Effect language service also rejects a global `fetch`.
- Contracts and the API definition (`src/lib/api/`) import neither side; both
  sides import them.
- Components send Messages and run client commands and workflows through
  Commands. They never import asset storage (`src/lib/client/assets/`),
  persistence (`features/*/client/persistence…`), crop or ID generation
  (`crop` and `ids` under `src/lib/client/` or a feature's `client/`), and never
  write the comic store directly.
- Only the AI gateway's OpenAI Layer (`src/lib/server/ai/openai-*`) imports the
  OpenAI SDK. The Gemini Layer (`src/lib/server/ai/gemini-*`) is the only code that
  calls Gemini's REST API, and nothing outside `src/lib/server/ai/` imports it (the
  dependency rule checks imports, not URLs). The provider router picks one per call
  by the credentials' provider. Server use cases (`src/lib/server/generation/`) call
  the generation service directly, never their own API.
- Nothing imports from `repos/`, and there are no circular imports.

## Data flow (one user action)

`forms.md` describes each step:

1. A view event sends a Message.
2. `update` decodes the input with the contract's Schema. Invalid input becomes
   a field error, and no request is sent.
3. Server work is a Command that calls the typed API client. The request goes to
   the handler, then the generation service, then `AiGateway`. The endpoint
   decodes its input and answers 400 with a typed error when it is invalid.
4. The result Message updates the loading and error state. Loading and global
   errors each have one owner component.
5. After a successful server result, a workflow stages assets in OPFS and runs
   one domain command.
6. That command makes one copy-on-write update and exactly one persistence write
   of the versioned snapshot.

## Routes

- Every route is rendered in the client. The addresses are those in
  `docs/v2/ux-proposal.md`, "Information architecture": `/`, `/new`,
  `/comic/{id}`, `/comic/{id}/panel/{panel}`, `/comic/{id}/page/{n}`,
  `/comic/{id}/cast/{character}`, `/comic/{id}/read` and `/settings`. `/new?mode=strip`
  opens the composer on its Quick strip tab, `/new?mode=written` on Write it yourself,
  `/new?mode=kids` on Kids comic, and `/new?episodeOf={id}` on New episode, with that comic's
  characters (one it lacks is not found). The composer is the "New comic" dialog over the
  Library, which keeps its key so closing finds it as it was (#789); picking a kind replaces
  the address, and Close replaces it with `/`. A new episode opened from a comic is drawn
  over that comic instead: the App keeps the comic's route (`under`), draws its screen with
  its own key, and keeps its panel image, so an image being made goes on (#791).
  `/new?mode=episode` opens New episode with a picker of comics, and the chosen one is its
  `episodeOf`.
- Settings is a dialog too, over the screen it was opened from (#793): the App keeps that
  route (`under`) for both overlays, draws its screen with its own key, and Close replaces
  the address with it. A reload of `/settings` opens it over the Library. The App's head
  gives the page the dialog's title, since the screen under it sets one too.
- Params are decoded with Schema. A route either has complete data or shows
  not found (REQ-024). An address whose params don't decode matches the
  catch-all `NotFound` route; one that names a comic, panel, page or character
  the library doesn't have is found by `resolveComicRoute`, in the App.
- Local comic state is loaded once, in the shared parent (the App's
  `ListComics` query), never per page.
- The browser uses `BrowserRouter.layer` and Effect tests use `Router.memory`.
- `Component.lazy` loads the workspace, a kids comic's cover and panel screens and the Reader on demand, to keep
  the Library inside the web vitals budget (REQ-039). Only the App imports
  their modules, and only through it.
- The App also holds a comic's panel image, lazily, as a bound child
  (`Component.child`) while the comic is open in the workspace,
  and places it in their `panelImage` slot. So an image request runs on between
  the two, and leaving the comic ends it (REQ-301-4, #738).
- The language isn't in the address: Paraglide keeps the choice in
  `localStorage` and a first visit follows the browser's language.
- The language and theme are app-wide state in the `Preferences` provider
  (`src/lib/components/preferences/`), which the App hosts and reads. Settings
  sends it the user's choice; a new language is shared only once Paraglide has
  it, so every reader redraws in it with no reload (REQ-294-3). A component
  whose text must follow a switch while it is on screen reads the provider.
- The shared header is drawn only on not found, a page with no frame of its own (the
  dialogs are drawn over the screen they were opened from). The Library has a side panel with the wordmark, Import and
  Settings instead, and draws its own `<main>` (#787). The editor (a comic, its panels, cast
  and pages) is a frame of side panels: the left one has a header with the way back to the Library, the
  title on one line, "Saved in this browser" and the toggle that hides the side panels, then the
  Pages and Cast tabs (the arrow keys choose), and at its foot Add page and Settings (#900);
  the Pages list is a compact tree: "Cover and settings", then each page a row that folds (the
  fold kept per comic in `localStorage`, `folded_pages`, `features/settings/client/folded-pages.ts`),
  with its layout and its settings button, its panels one line each, and one "Not in comic" area
  (#892); the right one Read and Share above what is
  selected; from 48em only the panels' insides scroll (#794, #811). From 48em the Cast tab lists the
  characters as rows, and the chosen one, at its own address, fills the right panel (#807,
  `workspace/cast-rows.ts`, `CastTab`'s `one` layout). A bottom bar under the canvas
  has the selected panel's Draw or Redraw, Undo and Redo of the text, the title, layouts, moves, looks and the image format (#809), with Ctrl
  or Cmd + Z and Shift + Z outside a text field (#808, `forms.md`), and Add panel, whose box opens beside the page the new
  panel goes on: after the selected panel, first with the cover or nothing selected, or into a
  selected empty slot (#805). Hidden on a large screen, nothing of the
  side panels stays, their headers neither, and the toggle is last in the bottom bar, with
  focus (#979); the choice is kept in `localStorage` (`side_panels`,
  `features/settings/client/side-panels.ts`) (#795). That choice holds from about 80em; between
  48em and that the side panels start hidden, the toggle opens both over the canvas with focus in
  the left one, a new selection opens the right one over it, and Escape closes them, giving focus
  back (#811). From 48em the middle of the editor is a canvas of the
  whole comic, the cover and then every page, with what is selected, its image and its
  Previous and Next in the right panel (#796, `workspace/canvas.ts`). On a phone the canvas is the
  page itself: the cover and pages stack in one column under a sticky title bar with Read and More
  (the export's ways out and Settings), and the bottom bar is fixed, with Pages, Cast and Add panel.
  Pages and Cast each open their list as a sheet, and choosing a page there brings it into view. A
  panel or page that is selected opens as a sheet above the bottom bar, not modal, so the canvas
  above it stays usable, with "What should change?" ("Anything to add?" before the first image, #983) and Draw first; closing it keeps the selection
  and gives focus back to it on the canvas. A drawing's status bar sits just above the bottom bar
  (#810).
  A Panels comic (`isPanelsComic`, stored as `portrait`) shows no pages (#896): the canvas has the
  cover, then each panel in reading order with its number, the left tab is "Panels" and lists them
  with "Not in comic" and no pages, layouts or Add page, and Move to… and dragging move a panel in
  that order (`movePanelInOrder`: the panels refill the slots they filled, so the stored pages and
  layouts stay for Pages). Add panel gives the new panel a page of its own, and a page's address
  selects that page's first panel.
  Cover and settings switches a comic between Panels and Pages at once, with Undo (#898): Pages
  keeps its pages and images while hidden, so switching back loses nothing. A Pages panel with a
  portrait and no landscape says "Needs landscape" (`panelsNeedingLandscape`), and Cover and
  settings' "Draw all landscapes" asks the panel image, through the App, to draw them one after
  another from their portraits, in the status bar; Cancel or closing a failure ends the run.
  The pages sit in rows on a scroll box that moves by dragging its empty space; its layer
  zooms from the bottom bar (CSS `zoom`, so Tab and bringing into view still work), and a
  page draws its pictures once it comes near the view (#797, `workspace/canvas-mounts.ts`). Until
  then its panels are neither styled nor laid out (`content-visibility`), so a comic of 100
  panels opens fast (#1035); they keep their size, Tab and screen readers.
  `/comic/{id}/page/{n}` opens the canvas at that page with the page selected (`?mode=edit`, from
  page edit mode's time, still decodes and opens the same, #810). The selected
  panel's captions and lines are edited in place on the canvas, and the canvas marks a panel being
  drawn
  there. With the cover selected the right panel is "Cover and settings": the title, writer, image format and
  box looks, each applied at once, and what was fixed when the comic was made; a phone and a quick
  strip open it as a sheet (#806, `comic-details/`). For a selected panel the right panel holds only the panel's
  own settings (#891), ending with "Take out of the comic" or "Put back in the comic"; a panel out of the comic waits in its own
  page's tray, has no number, and shows in one "Not in comic" area under the cover (#798,
  `workspace/page-tools.ts`). Each page has a settings button, beside its label on the canvas and on
  its row in the Pages list, which selects the page and opens its own settings in the right panel:
  the layout, the panels on it with their places, how many places are empty, "Add panel to this
  page", which opens Add panel's box for the first empty place, and Delete page (#890,
  `workspace/page-summary.ts`). A panel on the canvas moves by dragging it onto a slot, which
  swaps a full one, or onto "Not in comic"; the right panel's "Move to…" is its keyboard path, and
  an empty slot can be selected, for Add panel to fill, and has "Move a panel here" (#799, #805, the workspace's drag layer). The Reader has its own bar, and reads a Panels comic one panel per page
  everywhere, its portraits in a phone's shape, the downloaded file and print too (`readPages`, #897).
  A Pages comic's page keeps its layout on a portrait screen too, a whole page in view at once, and
  a cell grows rather than cut its text off (`reader/pages.module.css`, #1029). Every view's content is in one `<main>`, and its title is `<view> · Tusch`.
- The UI doesn't need to work before its script loads.

## Installed app and offline

- `static/manifest.webmanifest` and the icons beside it make Tusch installable; `index.html`
  links them with the iOS home-screen tags. `theme-color` follows the header's colour in the
  scheme shown (`src/styles/theme-color.ts`, REQ-479-4).
- From the tap on its icon until the app is there, the installed app shows the icon's "T"
  (#834, `src/startup/`). `withStartup` writes it into `index.html` with its styles and script
  inline, so it draws before the stylesheet and works when the app's code never arrives: after
  8 seconds it says so, with "Reload". A browser tab never shows it (`display-mode`). The app
  takes it away once `<main>` has something in it (`end-startup.ts`). After a quarter of a second
  the "T" drips Blot, who stamps the rest of the word until then (#835, `blot-scene.ts`): CSS
  animations of `transform`, `translate`, `scale` and `opacity` only, since the browser is busy
  with the app's code. The page stays within 6 kB of what it was, compressed.
- The stylesheet is asked for by an inline script, so it doesn't hold back that first paint, and
  stays in `<head>`, ahead of the lazy screens' styles. `main.ts` waits for it (`stylesLoaded`).
- iOS needs a launch picture per screen size: add a new iPhone or iPad to
  `src/startup/launch-images.ts` and run `node scripts/launch-images.mjs`. They are not
  precached.
- The service worker (`src/service-worker/sw.ts`) is built as `/sw.js` by the
  `serviceWorker` plugin in `vite.config.ts`, which writes the build's files, lazy chunks
  included, and a version into it. It is registered only in a production build.
- It precaches those files, answers a navigation from the network, or with the cached shell when
  offline or when the network takes over a second (#834), and leaves `/api/`, other origins and every non-GET request to the network. Each
  build has one cache; a new worker deletes the others (REQ-93-4).

## Server and deployment (Vercel)

- `pnpm run build:vercel` (`vercel.json`'s build command) writes the deployment in
  Vercel's Build Output API format (`scripts/vercel-output.mjs`): the static client
  from `vite build`, one bundled Node function for every `/api` path, and routes that
  send every other path to `index.html`. Nothing lives under `api/`: Vercel would
  build a file there on its own, unbundled, and route to it first.
- The API is one `HttpApi` definition built from the feature contracts, with a
  status annotation on each error. It is implemented with `HttpApiBuilder` and
  exported as a web handler (`HttpRouter.toWebHandler`) from one Vercel Function, `src/lib/server/vercel-function.ts`
  (Node.js, Fluid compute, `maxDuration` around 300 s).
- The server exposes only the endpoints the UI calls (REQ-033).
- The handler is built once per instance from `ServerLive`. `PLAYWRIGHT_TEST=true`
  swaps in the mock `AiGateway` Layer and nothing else.
- `POST /api/settings/key` checks the key with its provider, OpenAI or Google (by listing its models), and stores
  it in an `HttpOnly; Secure; SameSite=Strict; Path=/api` cookie; a rejected key leaves an
  earlier one in place. `GET /api/settings/status` says whether a key is set, never what
  it is, and names the chosen models. `GET /api/settings/models` lists the models the key
  may use, and `POST /api/settings/models` keeps the two chosen ones in cookies of the
  same kind (`src/lib/server/api/settings.ts`).
- The app makes comics through `POST /api/comics`, with the key and models read from
  those cookies on the server (`SavedAccess`, `src/lib/server/api/comics.ts`), so the key
  never reaches the page. The `/api/generate/*` endpoints run the same use cases for
  scripts, which send the key as `Authorization: Bearer` and never the cookie (REQ-71-2).
  `POST /api/comics/story-questions` gets the request a comic from a link is about to be
  made with, reads the source and answers with what it found and up to three questions about
  the story (#884, `askStoryQuestions`); the answers picked go back as `answers` in the
  request that writes the comic, and the browser treats any failure as nothing to ask.
  `POST /api/comics/story-outline` gets the same request with those answers and returns an
  outline, one line per page with 1, 2 or 4 panels (#885, `outlineStory`). The outline the
  user leaves goes back as `outline` in the request that writes the comic: the comic then
  has the sum of its panels, and the server gives it those pages (`pagesFromOutline`). Any
  failure is no outline.
  `POST /api/comics/more-panels` writes the next part of a comic of more than 20 panels (#1074,
  `writeMorePanels`): one request for all of them runs past the function's time limit. The
  browser asks `POST /api/comics` for the first 20 with `inParts`, then this for each next 20,
  with the request, the title, the characters and every panel so far; it adds the outline's pages
  and saves the comic once it is whole (`features/comics/client/write-long-comic.ts`). A new
  episode is written the same way (#1129), each part also sent the earlier comic's panels when the
  story continues. A count the AI picks, a quick strip and `/api/generate/comic` are one request.
  `POST /api/comics/story-check` gets a written comic's text, its panels in order, and
  answers with up to three things a reader would notice, each with one panel's new text
  (#886, `checkStory`); it never adds, removes or moves a panel. Any failure is nothing to
  report.
  `POST /api/comics/text-suggestions` gets one caption, line or scene with its panel, the
  panels before and after it and the line's speaker, and answers with up to three other ways
  to say it, each with a few words on how it differs (#887, `suggestTexts`). An answer that
  can't be read is no suggestions; a failed request is an error, since the user asked.
  `POST /api/comics/panel-questions` reads a panel's brief before it is drawn and answers
  with what the AI will draw and up to three questions (#880, `askPanelQuestions`), each with
  three answers, or two when a third would be filler, a button each (#1020, `QuestionList`); the
  browser shows both before it draws, and on any failure says the brief couldn't be read (#980).
  `POST /api/comics/panel-review` gets the image a drawing made, with its brief, and answers
  with what matches and what doesn't, each miss with the sentence a redraw is asked with
  (#881, `reviewPanelImage`); any failure is nothing to report. With `framing`, panel-questions
  gets an approved portrait and asks one question at most, about how its landscape is framed;
  with `portrait`, panel-review compares a landscape with the portrait it was drawn from (#882).
  `POST /api/comics/style` makes a custom style from a few words, its name, description
  and example picture, for the composer's Custom card only (REQ-602).
- `vite dev` mounts the same handler on `/api`, and so does `vite preview`, which
  serves the production build to E2E, so tests exercise production code
  (`src/lib/server/node-adapter.ts`).

## Storage

Critical and serious review findings here block a PR (`db-expert`).

- A change that breaks decoding of a stored snapshot needs a version bump and a
  migration. v2 decodes v1's `comics_db` snapshot at version 2, and the version 1
  and unversioned formats v1 still reads (`docs/v2/ux-proposal.md`, "Saved comics
  from v1"). OPFS file names and folders stay as v1 wrote them.
- Stored data is decoded before use; a decode failure is a typed error.
- `ComicPersistence` (`features/comics/client/comic-persistence.ts`) reads and
  writes `comics_db`; the root provides `ComicRepository`, which loads it once.
  A snapshot that fails to decode is kept in `comics_db_invalid` (REQ-026).
- A v1 fixture (`src/tests/fixtures/comics-db-*.json`) never changes. Each has
  what v1 read from it beside it (`*.v1-read.json`), and v2 must read the same.
- Each domain command writes once.
- Image workflows roll back if the metadata write fails, and clean up orphaned
  files (REQ-025). Each runs inside `runAssetWorkflow`
  (`features/comics/client/workflows/asset-workflow.ts`): it stages files through
  `stage`, runs one domain command, deletes what it staged if it fails or is
  cancelled, and on success deletes the files no comic refers to any more. The whole
  run holds `AssetStore.exclusive` (a Web Lock shared by the tabs, released when a page
  goes), as does `saveStyle`.
- A page that goes while a picture is saved leaves its files behind, so each start of the
  app runs a sweep (`features/comics/client/unused-pictures.ts`, #1100) under the same lock.
  It removes the `.webp` files no comic and no saved style names, and it removes nothing
  while the stored comics or saved styles can't be read whole, or `comics_db_invalid` holds
  a library, since a file a broken entry names would look unused.
- `AssetStore` (`src/lib/client/assets/`) keeps images as v1 did: `<uuid>.webp` at
  the OPFS root, referred to by that name. A name starting with `/` is a bundled
  file, never stored or deleted.
- The key's provider (#60) is a cookie beside the key, `openai` or `google`, and a key with
  none is OpenAI's: the key's own cookie is still called `tusch_openai_key`, so earlier keys
  stay. Saving the other provider's key drops the chosen models. `/api/generate/*` is OpenAI
  only. The browser keeps the name of the last saved provider as `ai_provider` in
  `localStorage`, shared by `Preferences`, so a message can say "Google" or "OpenAI"
  (`failureWords`, `named`). The one request that sends it is the save of a new key typed in a
  failure (`NewKey`, #1056), which is for that provider; which provider an AI request goes to
  is still read from the cookie.
- Drawing with Gemini takes two calls (#777, `gemini-images.ts`): the image model draws, then
  the text model writes the description and the boxes from the picture.
- A backup of the whole library (#290) is one `.json` file: a first line with its format, version
  and count, then each comic's own file (the one "Back up or move to another browser" saves) on a
  line of its own, so it is written and read one comic at a time
  (`features/comics/contracts/library-backup.ts`). Settings makes it and the Library's Import
  reads it (`workflows/restore-backup.ts`): each comic keeps its id, series and `editedAt`, one
  the library has as late is left out, and a later version is added as a copy. It never
  replaces a comic. Keeping the file in a cloud drive is the user's: Tusch signs in nowhere.
- Settings' "Storage" (#1031) adds up what Tusch keeps each time Settings opens (`GetStorageUse`,
  `features/comics/client/storage-use.ts`): every file in OPFS, the comics and the saved styles.
  What the browser allows is its own estimate; its total isn't used, since it counts the app's
  cached files too.
- "Use AI" (#1028), first in Settings, is kept in `localStorage` as `use_ai`, `on` or `off`
  (`features/settings/client/use-ai.ts`); anything else reads as on. `main.ts` reads it before
  the first draw, and the `Preferences` provider shares it as `ai`. **Anything that calls the AI
  is drawn only while `ai` is true**, so a new AI action reads it too. Off, New comic has only
  Write it yourself and New episode, both by hand (`byHand`); a new panel is the scene the user
  writes; the image's removal and Restore previous are under it, as there is no Redraw box; and a
  saved key stays as it is.
- "Ask before drawing" (#880) is kept in `localStorage` as `ask_before_drawing`, `on` or
  `off` (`features/settings/client/ai-loop.ts`); anything else reads as on. Settings
  writes it, and the Redraw box reads it through the `GetAiLoop` query. "Check after
  drawing" (#881) is kept the same way, as `check_after_drawing`; it also turns a new
  comic's story check on and off (#886).
- A panel image's `approved` (#881) names the file of the picture the user approved: the
  portrait, or the landscape of an image with no portrait. It counts only while the image
  still has that file, so no workflow that replaces a picture has to clear it. Old comics
  have none.
- A comic's `editedAt` (#969) is when a change to it was last saved, in milliseconds since 1970. `ComicRepository.change` sets it on every comic its change made or replaced, so no
  command does; a comic left as it was keeps its own, and a command that ran counts as a
  change, even one that set what was already there. A comic from a backup keeps the time it
  comes with (`change`'s `restoring`). Old comics have none, which counts as
  older than any with one. The Library's banner shows the comic with the latest.
- A panel image's `landscapeOf` (#883) names the file of the picture its landscape was drawn
  to match: the portrait as it then was. The landscape is out of date while the image has
  another portrait (`landscapeOutOfDate`, `src/lib/types/comic.ts`), so only the two writers
  set it: a portrait redrawn alone keeps the landscape and what it named (`savePanelImage`
  with `keepLandscape`), and a landscape drawn from the portrait names that one
  (`savePanelVariant`). Old comics have none, and none is ever marked.
- A comic's `writer` (#1030) is the name or names typed in Cover and settings, shown as "By …"
  under the title wherever the title is drawn over the cover. An empty one takes the key away.
- Saved styles are kept as v1 kept them: a JSON list under `saved_styles_db` in
  `localStorage`, each style's example picture a file in OPFS
  (`features/comics/client/saved-style-store.ts`, REQ-604). A style that doesn't decode is
  left out. No comic refers to a saved style: a comic made in one keeps its own copy of
  the description, so asset workflows never touch these files.

## Security

High and critical review findings here block a PR.

- The key never reaches the browser (REQ-029), and the cookie flags above stay
  as they are.
- Every endpoint decodes its input.
- Prompts never appear in logs, errors, bundles or Sentry.
- Sentry sends no cookies, headers, bodies, query params, user info or AI input
  or output, and masks anything that looks like an OpenAI or Google key (`docs/rules/workflow.md`,
  "Error monitoring (Sentry)").
