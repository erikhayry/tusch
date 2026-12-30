# v2 requirements

Every scenario under `src` has one row here, with a verdict for v2 and the v2 issue that brings it back. Of the 458 scenarios, 263 are carried, 171 reworded and 24 retired. The spec is `ux-proposal.md` and `engineering-requirements.md`; this file says what becomes of v1's scenarios under it.

- **Carried**: the scenario keeps its id and its words. Its issue rewrites only the step definitions and page objects.
- **Reworded**: the behaviour stays and the id stays, but the words name a v1 control that v2 replaces. The new words are under "Reworded scenarios", and the issue writes them into the feature file.
- **Retired**: v2's design removes what the scenario checks. The note says why. Its issue deletes it from the feature file.

New behaviour (the AI activity card's own states, page edit mode, kids mode, #650's narrow workspace) gets new `REQ-<issue>-<n>` scenarios in its own issue, not here.

## How the verdicts were made

1. **v1's words stay unless v2 replaces the control.** Quoted text in a scenario, such as a button label or an error message, is kept when v2 still has that control, because the proposal's copy is a starting point ("Localisation"). So "Create comic", "Generate new image", "Add Cover", "Undo crop fix" and the provider error messages stay. A scenario is reworded when the control itself changes: "Comic settings" (now the Comic details sheet), the Theme menu and the language menu (now in Settings), the progress dialogs (now the AI activity card), the header's "Comics" link (now "Library"), the panel list's rows and cards (now the storyboard), "Restore previous image" (one name everywhere: "Restore previous", design principle 4), and the delete confirmations (the confirm button repeats the action).
2. **Place words map to v2's places, unchanged.** Step definitions read them as follows:

   | Scenario says                                | v2 place                                        |
   | -------------------------------------------- | ----------------------------------------------- |
   | my library                                   | the Library, `/`                                |
   | the "Create New Comic" page, the create page | the composer, `/new`                            |
   | the comic page, its comic page               | the workspace on the cover, `/comic/{id}`       |
   | panel N, its panel page, the panel list      | the workspace on that panel, and its storyboard |
   | the viewer, read the comic                   | the Reader, `/comic/{id}/read`                  |
   | the welcome section                          | the first-run section of the empty Library      |
   | the crop dialog, a thumbnail's dialog        | the crop inspector                              |
   | a comic's card in my library                 | its tile                                        |

3. **A row's issue is the first one in which every step can pass.** Most scenarios start with "I made a comic", which works from #635, and some need a later screen (a removed cover, a page layout, the Reader). Such a row moves to the later issue, and both issues' scenario lists are edited. The note says "Moved from #n".
4. **An outline is not split.** A Scenario Outline whose rows need different issues is brought back by the issue in its row, with the rows that can run there. Each issue the note names adds its rows when it is built.
5. **Comics are made through the UI** (`docs/rules/testing.md`, "Build for real usage"). Fixtures only stand in for data v1 saved: example comics from an earlier visit, unversioned snapshots and old page formats.

## Decisions taken in this pass

- **Changing the image format moves to #641.** Variants can't be tested without it. #641 opens the Comic details sheet with only the image format; #649 adds the rest of the sheet.
- **The global navigation is two links at every width**, "Library" and "Settings", so there is no phone menu (REQ-468-2, REQ-294-4 retired).
- **The models dialog stays.** It opens after a first saved key, on Settings as in first run, so REQ-480-1 … REQ-480-4 keep their words.
- **Reference chips start off.** A chip sends a crop only once the user chooses one, as in v1 (REQ-100-2 is carried).
- **The activity card keeps v1's button names** ("Cancel generation", "Try again", "Close"). It takes focus on start without trapping it, and gives focus to the result, or to "Try again" after a failure.
- **Activating a head crop opens the crop inspector**, which links to its panel (REQ-472-2 is carried).

## Every scenario

Ordered by the issue that brings it back, then by id.

| Id         | Scenario                                                                                   | Feature file                                                         | Verdict  | Issue | Note                                                                                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- | -------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| REQ-326-1  | A first visit starts with an empty library                                                 | `routes/(local)/test/library.feature`                                | carried  | #622  | The skeleton's first scenario: an empty Library.                                                                                                                                                                                                                      |
| REQ-342-2  | The locale files have the same keys and every key is used                                  | `tests/e2e/messages.feature`                                         | carried  | #623  |                                                                                                                                                                                                                                                                       |
| REQ-026    | Corrupt stored comics are kept aside and I start over                                      | `routes/(local)/test/library.feature`                                | carried  | #625  | Moved from #638: the persistence service keeps corrupt data aside, and the empty Library from #622 shows the result.                                                                                                                                                  |
| REQ-294-1  | Every view but the viewer has a header with the Tusch wordmark                             | `tests/e2e/header.feature`                                           | carried  | #627  |                                                                                                                                                                                                                                                                       |
| REQ-294-2  | The header has main navigation on wide screens                                             | `tests/e2e/header.feature`                                           | reworded | #627  | [New words](#req-294-2) Gone in #794: no scenario proves it now.                                                                                                                                                                                                      |
| REQ-294-4  | The phone header keeps the navigation in a menu                                            | `tests/e2e/language.feature`                                         | retired  | #627  | The header holds only the wordmark, "Library" and "Settings" at every width. Language and theme are in Settings (REQ-294-3, REQ-419-1).                                                                                                                               |
| REQ-311-1  | The nested comic views show a breadcrumb in the header                                     | `tests/e2e/breadcrumb.feature`                                       | retired  | #627  | v2 has no breadcrumb: the global navigation holds only Library and Settings, and the workspace top bar names the comic ("Information architecture").                                                                                                                  |
| REQ-311-2  | A breadcrumb title is one line, and an empty title is named                                | `tests/e2e/breadcrumb.feature`                                       | retired  | #627  | v2 has no breadcrumb. An empty title reads "Untitled comic" in the workspace (REQ-236-3).                                                                                                                                                                             |
| REQ-311-3  | Other views have no breadcrumb                                                             | `tests/e2e/breadcrumb.feature`                                       | retired  | #627  | v2 has no breadcrumb on any view.                                                                                                                                                                                                                                     |
| REQ-311-4  | The panel page has no "Back to Comic" link                                                 | `tests/e2e/breadcrumb.feature`                                       | retired  | #627  | v2 has no panel page with a back link; the panel is a selection in the workspace.                                                                                                                                                                                     |
| REQ-330-1  | The wide container is 1900 px and shares its edges with the header                         | `tests/e2e/wideContainer.feature`                                    | reworded | #627  | #627 brings it back with the library rows; #635 and #637 add theirs. The raw view is no longer a page. [New words](#req-330-1)                                                                                                                                        |
| REQ-330-3  | On wide screens only the main column grows                                                 | `tests/e2e/wideContainer.feature`                                    | retired  | #627  | It measures v1's two-column comic page and panel page. The workspace's three regions are laid out by container queries (proposal, "Where the code requirements change this design").                                                                                  |
| REQ-342-1  | The breadcrumb nav is named in both languages                                              | `tests/e2e/breadcrumb.feature`                                       | retired  | #627  | v2 has no breadcrumb navigation to name. Every landmark's name is a message in both languages, which REQ-342-2 and the axe scan check.                                                                                                                                |
| REQ-468-1  | The wide header shows its links as buttons with icons                                      | `tests/e2e/header.feature`                                           | reworded | #627  | [New words](#req-468-1)                                                                                                                                                                                                                                               |
| REQ-468-2  | The phone menu's links have the same icons                                                 | `tests/e2e/header.feature`                                           | retired  | #627  | v2's global navigation has only "Library" and "Settings", which stay in the header at every width, so there is no phone menu.                                                                                                                                         |
| REQ-539-2  | Nothing scrolls under the notch                                                            | `tests/e2e/header.feature`                                           | carried  | #627  |                                                                                                                                                                                                                                                                       |
| REQ-033    | Routes accept only the actions their forms use                                             | `tests/e2e/everyView.feature`                                        | reworded | #628  | The HttpApi replaces v1's form actions (proposal, "Scenarios this design rewords"). [New words](#req-033)                                                                                                                                                             |
| REQ-035    | Every view passes an axe scan                                                              | `tests/e2e/everyView.feature`                                        | carried  | #628  |                                                                                                                                                                                                                                                                       |
| REQ-037    | Every control can be operated with the keyboard alone                                      | `tests/e2e/everyView.feature`                                        | reworded | #628  | The rows name v1 controls and need screens from later issues. #628 brings it back with the Tab row; #632, #635, #644 and #645 add theirs. [New words](#req-037)                                                                                                       |
| REQ-038    | The focused control has a visible focus indicator                                          | `tests/e2e/everyView.feature`                                        | carried  | #628  | #628 brings it back with the Tab row; #635 adds the create page rows.                                                                                                                                                                                                 |
| REQ-040    | No view scrolls horizontally at 320 px                                                     | `tests/e2e/everyView.feature`                                        | carried  | #628  |                                                                                                                                                                                                                                                                       |
| REQ-294-5  | Fonts load from the app's own origin                                                       | `tests/e2e/header.feature`                                           | carried  | #628  | Moved from #627: it runs over every view in the registry.                                                                                                                                                                                                             |
| REQ-71-1   | Generation steps are available as stateless JSON endpoints                                 | `routes/api/generate/test/generate.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-71-2   | Generation endpoints take the OpenAI key only from the Authorization header                | `routes/api/generate/test/generate.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-71-3   | Generation endpoint failures are readable JSON                                             | `routes/api/generate/test/generate.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-316-1  | A script makes one swatch image per preset style through the JSON API                      | `routes/api/generate/test/swatches.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-316-2  | The script covers every preset style or only the ones named                                | `routes/api/generate/test/swatches.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-316-3  | A failed style is reported and its file kept                                               | `routes/api/generate/test/swatches.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-343-1  | The JSON endpoint trims a custom style before checking it                                  | `routes/api/generate/test/generate.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-358-1  | Generation endpoints take the models from request headers                                  | `routes/api/generate/test/generate.feature`                          | carried  | #629  |                                                                                                                                                                                                                                                                       |
| REQ-93-1   | The app has a web app manifest and icons                                                   | `tests/e2e/pwa.feature`                                              | carried  | #631  | #631 brings it back with the library row; #637 adds the comic row.                                                                                                                                                                                                    |
| REQ-93-4   | A new service worker takes over and deletes old caches                                     | `tests/e2e/pwa.feature`                                              | carried  | #631  |                                                                                                                                                                                                                                                                       |
| REQ-479-1  | The app icon is in the comic's colours                                                     | `tests/e2e/pwa.feature`                                              | carried  | #631  |                                                                                                                                                                                                                                                                       |
| REQ-479-2  | Add Tusch to an iPhone home screen                                                         | `tests/e2e/pwa.feature`                                              | carried  | #631  |                                                                                                                                                                                                                                                                       |
| REQ-479-3  | The launch screen matches the app                                                          | `tests/e2e/pwa.feature`                                              | carried  | #631  |                                                                                                                                                                                                                                                                       |
| REQ-479-4  | The status bar follows my system's colour scheme                                           | `tests/e2e/pwa.feature`                                              | carried  | #631  |                                                                                                                                                                                                                                                                       |
| REQ-479-9  | Without a notch nothing moves                                                              | `tests/e2e/pwa.feature`                                              | carried  | #631  |                                                                                                                                                                                                                                                                       |
| REQ-028    | A key is stored only once OpenAI accepts it                                                | `routes/settings/test/key.feature`                                   | carried  | #632  | The welcome section is the first-run section. #632 brings it back with the Settings rows; #639 adds the first-run rows.                                                                                                                                               |
| REQ-029    | The key never reaches the browser                                                          | `routes/settings/test/key.feature`                                   | carried  | #632  | #632 brings it back with the Settings and library rows; #639 adds the first-run row.                                                                                                                                                                                  |
| REQ-030    | Users choose the text and image models                                                     | `routes/settings/test/models.feature`                                | reworded | #632  | [New words](#req-030)                                                                                                                                                                                                                                                 |
| REQ-034    | Settings is reachable from the start page                                                  | `routes/settings/test/key.feature`                                   | reworded | #632  | v2 Settings has no "Back" link: the global navigation leads to the Library. [New words](#req-034)                                                                                                                                                                     |
| REQ-234-4  | Settings shows whether a key is saved                                                      | `routes/settings/test/key.feature`                                   | carried  | #632  |                                                                                                                                                                                                                                                                       |
| REQ-234-5  | Settings uses plain labels                                                                 | `routes/settings/test/key.feature`                                   | carried  | #632  | #632 brings it back with the English rows; #633 adds the Swedish rows.                                                                                                                                                                                                |
| REQ-294-6  | Text fields are at least 16 px on narrow screens                                           | `tests/e2e/header.feature`                                           | carried  | #632  | Moved from #627. #632 brings it back with the Settings row; #635 adds the create page row.                                                                                                                                                                            |
| REQ-300-1  | Model controls are disabled without a key                                                  | `routes/settings/test/models.feature`                                | reworded | #632  | [New words](#req-300-1)                                                                                                                                                                                                                                               |
| REQ-330-2  | The viewer and settings keep their own width caps                                          | `tests/e2e/wideContainer.feature`                                    | carried  | #635  | Moved from #627, then from #632: its Given makes a comic, which the composer (#635) first allows. #635 brings it back with the Settings row; #652 adds the viewer row.                                                                                                |
| REQ-449-5  | A key OpenAI rejects, or no key, is not shown as a failure                                 | `tests/e2e/quickGenerations.feature`                                 | reworded | #632  | Moved from #640: it is about the key on Settings. [New words](#req-449-5)                                                                                                                                                                                             |
| REQ-469-1  | No current models without a key                                                            | `routes/settings/test/models.feature`                                | retired  | #632  | v2 shows the chosen models in their pickers, not in a separate list. Without a key, "Add your API key above to choose models." stands in place of the pickers (REQ-300-1).                                                                                            |
| REQ-469-2  | The current models show once I save a key and choose models                                | `routes/settings/test/models.feature`                                | reworded | #632  | [New words](#req-469-2)                                                                                                                                                                                                                                               |
| REQ-480-2  | Put off choosing models                                                                    | `routes/settings/test/models.feature`                                | reworded | #632  | [New words](#req-480-2)                                                                                                                                                                                                                                               |
| REQ-480-3  | No models dialog once models are saved                                                     | `routes/settings/test/models.feature`                                | carried  | #632  |                                                                                                                                                                                                                                                                       |
| REQ-480-4  | No models dialog for an invalid key                                                        | `routes/settings/test/models.feature`                                | carried  | #632  |                                                                                                                                                                                                                                                                       |
| REQ-031    | Settings works before a key is stored                                                      | `routes/settings/test/key.feature`                                   | carried  | #633  | Moved from #632: both rows check the instructions field.                                                                                                                                                                                                              |
| REQ-050    | Global instructions are saved in the browser                                               | `routes/settings/test/globalInstructions.feature`                    | carried  | #633  |                                                                                                                                                                                                                                                                       |
| REQ-052    | Too-long global instructions are rejected                                                  | `routes/settings/test/globalInstructions.feature`                    | carried  | #633  |                                                                                                                                                                                                                                                                       |
| REQ-294-3  | The header switches language at every width                                                | `tests/e2e/header.feature`                                           | reworded | #633  | Moved from #627: the language control is in Settings. [New words](#req-294-3)                                                                                                                                                                                         |
| REQ-300-2  | Global instructions show a live character counter                                          | `routes/settings/test/globalInstructions.feature`                    | carried  | #633  |                                                                                                                                                                                                                                                                       |
| REQ-419-1  | Choose a theme from the header                                                             | `tests/e2e/theme.feature`                                            | reworded | #633  | The proposal moves the Theme menu to Settings ("Scenarios this design rewords"). [New words](#req-419-1)                                                                                                                                                              |
| REQ-419-2  | Light wins over a dark system                                                              | `tests/e2e/theme.feature`                                            | reworded | #633  | [New words](#req-419-2)                                                                                                                                                                                                                                               |
| REQ-419-3  | My choice is remembered with no flash                                                      | `tests/e2e/theme.feature`                                            | reworded | #633  | [New words](#req-419-3)                                                                                                                                                                                                                                               |
| REQ-419-4  | Go back to following my system                                                             | `tests/e2e/theme.feature`                                            | reworded | #633  | [New words](#req-419-4)                                                                                                                                                                                                                                               |
| REQ-419-6  | Choose a theme in the reader                                                               | `tests/e2e/theme.feature`                                            | retired  | #633  | v2's Reader bar holds only "Back to editing", "Download" and "Library", with no theme control. The theme is chosen in Settings (REQ-419-1), and the Reader follows it (REQ-419-5).                                                                                    |
| REQ-419-8  | The Theme menu works with a keyboard and a screen reader                                   | `tests/e2e/theme.feature`                                            | reworded | #633  | [New words](#req-419-8)                                                                                                                                                                                                                                               |
| REQ-444-2  | Switching to Swedish on a phone                                                            | `tests/e2e/language.feature`                                         | reworded | #635  | Moved from #627: the language control is in Settings. Moved from #633: its Given makes a comic, which the composer (#635) first allows. [New words](#req-444-2)                                                                                                       |
| REQ-444-3  | Switching back to English on a phone                                                       | `tests/e2e/language.feature`                                         | reworded | #635  | Moved from #627, then from #633: its Given makes a comic. [New words](#req-444-3)                                                                                                                                                                                     |
| REQ-479-5  | The status bar follows my theme choice                                                     | `tests/e2e/pwa.feature`                                              | reworded | #633  | Moved from #631: the theme is chosen in Settings. [New words](#req-479-5)                                                                                                                                                                                             |
| REQ-489-1  | Save instructions waits until the page has loaded                                          | `routes/settings/test/globalInstructions.feature`                    | retired  | #633  | v2 has no server rendering: Settings renders once its script runs, so no control can be pressed before it works.                                                                                                                                                      |
| REQ-007    | Invalid input is rejected with a message                                                   | `routes/(local)/comic/create/test/createForm.feature`                | carried  | #635  |                                                                                                                                                                                                                                                                       |
| REQ-051    | Global instructions are added to every AI generation                                       | `routes/settings/test/globalInstructions.feature`                    | carried  | #635  | Moved from #633: every row makes or changes a comic. #635 brings it back with the comic rows; #640, #645 and #648 add theirs.                                                                                                                                         |
| REQ-201-1  | An invalid field is marked and explained next to it                                        | `routes/(local)/comic/create/test/createForm.feature`                | carried  | #635  |                                                                                                                                                                                                                                                                       |
| REQ-201-2  | The invalid-input message is in my language                                                | `routes/(local)/comic/create/test/createForm.feature`                | carried  | #635  |                                                                                                                                                                                                                                                                       |
| REQ-201-3  | A corrected field is no longer marked invalid                                              | `routes/(local)/comic/create/test/createForm.feature`                | carried  | #635  |                                                                                                                                                                                                                                                                       |
| REQ-289-1  | A new comic has the number of panels I chose                                               | `routes/(local)/comic/create/test/createForm.feature`                | reworded | #635  | The panel count always shows in the New comic dialog (#789). [New words](#req-289-1)                                                                                                                                                                                  |
| REQ-289-2  | A panel count outside 1 to 100 is rejected                                                 | `routes/(local)/comic/create/test/createForm.feature`                | carried  | #635  |                                                                                                                                                                                                                                                                       |
| REQ-296-1  | The create page links back to my comics                                                    | `routes/(local)/comic/create/test/createForm.feature`                | retired  | #635  | The global navigation's "Library" link is on every page, so the composer has no back link of its own.                                                                                                                                                                 |
| REQ-296-2  | The form ends with a key note, Settings, Cancel and "Create comic"                         | `routes/(local)/comic/create/test/createForm.feature`                | reworded | #635  | v2 asks for a key in the first-run key step when it is needed (#639), so the composer has no key note, Settings link or Cancel. [New words](#req-296-2)                                                                                                               |
| REQ-296-3  | The URL and story fields explain themselves                                                | `routes/(local)/comic/create/test/createForm.feature`                | reworded | #635  | v2 has one source field for a link, a story or both. [New words](#req-296-3)                                                                                                                                                                                          |
| REQ-306-1  | The comic style is a choice of twenty cards, with Anime chosen                             | `routes/(local)/comic/create/test/styleCards.feature`                | reworded | #635  | #635 builds the built-in styles; "Custom" and saved styles follow them in #660 (REQ-604-1). [New words](#req-306-1)                                                                                                                                                   |
| REQ-306-2  | The style cards sit three per row on a wide screen                                         | `routes/(local)/comic/create/test/styleCards.feature`                | reworded | #635  | [New words](#req-306-2)                                                                                                                                                                                                                                               |
| REQ-307-1  | The story field counts what I type                                                         | `routes/(local)/comic/create/test/createForm.feature`                | reworded | #635  | v2 shows the count only near a limit. [New words](#req-307-1)                                                                                                                                                                                                         |
| REQ-344-1  | Each preset style card shows a picture of the style                                        | `routes/(local)/comic/create/test/styleCards.feature`                | reworded | #635  | [New words](#req-344-1)                                                                                                                                                                                                                                               |
| REQ-349-1  | Every text request uses a schema OpenAI's strict mode accepts                              | `routes/(local)/comic/create/test/strictSchema.feature`              | carried  | #635  | Moved from #629: its rows make a comic, insert a panel and fix a crop through the UI. #635 brings it back with the first row; #645 and #647 add theirs.                                                                                                               |
| REQ-372-1  | The form has an optional "Instructions" field with a counter                               | `routes/(local)/comic/create/test/creating.feature`                  | reworded | #635  | Moved from #636: the composer builds the field. The proposal says up front that the instructions can't be changed later. [New words](#req-372-1)                                                                                                                      |
| REQ-372-2  | Instructions longer than 500 characters are rejected                                       | `routes/(local)/comic/create/test/creating.feature`                  | carried  | #635  | Moved from #636: the composer checks the field.                                                                                                                                                                                                                       |
| REQ-410-1  | Making a comic keeps my language                                                           | `tests/e2e/language.feature`                                         | carried  | #635  | Moved from #627: it makes a comic.                                                                                                                                                                                                                                    |
| REQ-416-1  | The create form asks for the image format, preset to "Portrait only"                       | `routes/(local)/comic/create/test/imageFormat.feature`               | reworded | #635  | The image format always shows in the New comic dialog (#789), and "Portrait and landscape" says what it costs. [New words](#req-416-1)                                                                                                                                |
| REQ-470-1  | The source URL field shows a readable example in my language                               | `routes/(local)/comic/create/test/sourceUrl.feature`                 | reworded | #635  | v2 has one source field for a link or a story. [New words](#req-470-1)                                                                                                                                                                                                |
| REQ-481-1  | The style cards stack one per row on a narrow screen                                       | `routes/(local)/comic/create/test/styleCards.feature`                | reworded | #635  | v2's style grid has two columns on a narrow screen, and the 19 built-in styles come first. [New words](#req-481-1)                                                                                                                                                    |
| REQ-485-1  | Tabbing through the form on a phone never hides a control behind the "Create comic" bar    | `routes/(local)/comic/create/test/styleCards.feature`                | reworded | #635  | v2 has no bar with "Cancel" and "Create comic" pinned to the bottom. [New words](#req-485-1)                                                                                                                                                                          |
| REQ-506-1  | The AI picks the number of panels when I leave it empty                                    | `routes/(local)/comic/create/test/createForm.feature`                | reworded | #635  | [New words](#req-506-1)                                                                                                                                                                                                                                               |
| REQ-005    | I make a comic from an article, a story or both                                            | `routes/(local)/comic/create/test/creating.feature`                  | carried  | #636  |                                                                                                                                                                                                                                                                       |
| REQ-009    | A provider failure shows a readable message                                                | `tests/e2e/aiFailures.feature`                                       | reworded | #636  | The card words each failure itself; the server's English sentence is behind "Show details". [New words](#req-009)                                                                                                                                                     |
| REQ-032    | Submissions show progress and can't be doubled                                             | `tests/e2e/progress.feature`                                         | reworded | #636  | v2 has no global progress bar: quick saves show their state in place, and AI requests in the activity card. #636 brings it back with the models and comic rows; #643 adds the restore row. [New words](#req-032)                                                      |
| REQ-041    | A running submission shows what is running                                                 | `tests/e2e/progress.feature`                                         | reworded | #636  | v2 has no global loader. [New words](#req-041)                                                                                                                                                                                                                        |
| REQ-042    | A running submission shows the seconds elapsed                                             | `tests/e2e/progress.feature`                                         | reworded | #636  | v2 shows the elapsed time in the activity card only. [New words](#req-042)                                                                                                                                                                                            |
| REQ-043    | Screen readers hear the start and the end, not the ticks                                   | `tests/e2e/progress.feature`                                         | reworded | #636  | [New words](#req-043)                                                                                                                                                                                                                                                 |
| REQ-92-1   | An AI action offers an opt-in "Notify me when it's done" switch                            | `routes/(local)/test/notifications.feature`                          | reworded | #636  | The activity card holds the switch. #636 brings it back with the comic row; #640 and #645 add theirs. [New words](#req-92-1)                                                                                                                                          |
| REQ-92-2   | A finished AI action in a hidden tab shows one notification                                | `routes/(local)/test/notifications.feature`                          | carried  | #636  | #636 brings it back with the comic row; #640, #645, #647 and #648 add theirs.                                                                                                                                                                                         |
| REQ-185-2  | An unusable AI answer shows a friendly message with details                                | `tests/e2e/aiFailures.feature`                                       | carried  | #636  | #636 brings it back with the comic row; #640 and #648 add theirs.                                                                                                                                                                                                     |
| REQ-301-6  | Reduced motion slows the spinner                                                           | `routes/(local)/comic/[id]/[panel]/test/generatingDialog.feature`    | reworded | #636  | Moved from #640: the card has no spinner, and the elapsed time is the progress signal ("The activity card"). Making a comic is the first card a user sees. [New words](#req-301-6)                                                                                    |
| REQ-375-1  | Making a comic opens a progress dialog                                                     | `routes/(local)/comic/create/test/creating.feature`                  | reworded | #636  | The AI activity card replaces the progress dialog ("Scenarios this design rewords"). [New words](#req-375-1)                                                                                                                                                          |
| REQ-375-2  | The dialog holds focus and is announced once                                               | `routes/(local)/comic/create/test/creating.feature`                  | reworded | #636  | The card doesn't trap focus, so the focus rules are rewritten for it ("Scenarios this design rewords"). [New words](#req-375-2)                                                                                                                                       |
| REQ-375-3  | "Cancel generation" stops making the comic                                                 | `routes/(local)/comic/create/test/creating.feature`                  | reworded | #636  | [New words](#req-375-3)                                                                                                                                                                                                                                               |
| REQ-447-1  | A failed generation shows the error in the dialog                                          | `tests/e2e/progressErrors.feature`                                   | reworded | #636  | The activity card replaces the dialog. #636 brings it back with the comic and key rows; #640, #645 and #647 add theirs. [New words](#req-447-1) Gone in #1082: replaced by REQ-828-1.                                                                                 |
| REQ-447-2  | Try again sends the same request again                                                     | `tests/e2e/progressErrors.feature`                                   | reworded | #636  | #636 brings it back with the comic and key rows; #640, #642, #645, #647 and #648 add theirs. [New words](#req-447-2)                                                                                                                                                  |
| REQ-447-3  | Close keeps what I typed and leaves no error on the page                                   | `tests/e2e/progressErrors.feature`                                   | reworded | #636  | [New words](#req-447-3)                                                                                                                                                                                                                                               |
| REQ-449-1  | Adding a panel, fixing a crop or saving a key opens the progress dialog                    | `tests/e2e/quickGenerations.feature`                                 | reworded | #636  | The activity card replaces the dialog. #636 brings it back with the key row; #645 and #647 add theirs. [New words](#req-449-1)                                                                                                                                        |
| REQ-449-2  | Cancel generation aborts the request and changes nothing                                   | `tests/e2e/quickGenerations.feature`                                 | reworded | #636  | #636 brings it back with the key row; #645 and #647 add theirs. [New words](#req-449-2)                                                                                                                                                                               |
| REQ-449-4  | Close after a failed crop fix or key check gives focus back                                | `tests/e2e/quickGenerations.feature`                                 | reworded | #636  | #636 brings it back with the key row; #647 adds the crop row. [New words](#req-449-4)                                                                                                                                                                                 |
| REQ-010    | The comic page shows the comic and its panels                                              | `routes/(local)/comic/[id]/test/comicPage.feature`                   | reworded | #637  | v2's workspace shows the panels in the storyboard. #637 brings it back with the rows that need no panel images; #640 adds the complete comic. The composer always makes a cover, so the row without one is now "a comic without panel images". [New words](#req-010)  |
| REQ-023    | Every local comic and panel is directly addressable                                        | `routes/(local)/test/addresses.feature`                              | carried  | #637  | Moved from #627: it needs a comic and the workspace.                                                                                                                                                                                                                  |
| REQ-024    | Missing comics and panels show not found                                                   | `routes/(local)/test/addresses.feature`                              | carried  | #637  | Moved from #627: it needs two comics and the workspace. #627 builds not found; this scenario proves it.                                                                                                                                                               |
| REQ-236-1  | The comic's title is the comic page's only h1                                              | `routes/(local)/comic/[id]/test/comicPage.feature`                   | carried  | #637  |                                                                                                                                                                                                                                                                       |
| REQ-236-2  | The comic page's headings have no skipped level                                            | `routes/(local)/comic/[id]/test/comicPage.feature`                   | retired  | #637  | v2's workspace has no cards. A skipped heading level fails the axe scan over every view (REQ-035).                                                                                                                                                                    |
| REQ-236-3  | A comic with an empty title shows "Untitled comic"                                         | `routes/(local)/comic/[id]/test/comicPage.feature`                   | carried  | #637  |                                                                                                                                                                                                                                                                       |
| REQ-297-2  | A panel's row shows its number, title and caption and line counts                          | `routes/(local)/comic/[id]/test/comicPage.feature`                   | retired  | #637  | v2's storyboard shows panels as thumbnails in their page's layout, not as rows with counts. The inspector shows the captions and lines themselves.                                                                                                                    |
| REQ-298-2  | The panel page links to the previous and next panel                                        | `routes/(local)/comic/[id]/[panel]/test/panelNavigation.feature`     | reworded | #637  | v2 has "Previous" and "Next" on the stage, not at the ends of a panel list. #637 brings it back with the wide rows; #650 adds the phone rows. [New words](#req-298-2)                                                                                                 |
| REQ-298-3  | The panel page links to the reader                                                         | `routes/(local)/comic/[id]/[panel]/test/panelNavigation.feature`     | reworded | #637  | The proposal puts "Read" in the workspace top bar ("Scenarios this design rewords", REQ-87-1). #650 adds the phone row. [New words](#req-298-3)                                                                                                                       |
| REQ-323-1  | The panel page has a breadcrumb, or a top bar on a narrow screen                           | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | retired  | #637  | v2 has no breadcrumb and no panel page top bar: the panel is a selection in the workspace, whose top bar holds the title and "Read".                                                                                                                                  |
| REQ-323-3  | The panel page is four headed cards                                                        | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | retired  | #637  | It checks v1's four cards and its side-by-side variants. v2's stage shows variant tabs (REQ-103-4), and the inspector holds the text (#644).                                                                                                                          |
| REQ-398-1  | Rename a comic I made                                                                      | `routes/(local)/comic/[id]/test/title.feature`                       | carried  | #638  | Moved from #637: its last step reads the Library, which lists comics from #638. Gone in #806: no scenario proves it now.                                                                                                                                              |
| REQ-398-2  | The new title is kept after a reload                                                       | `routes/(local)/comic/[id]/test/title.feature`                       | carried  | #637  |                                                                                                                                                                                                                                                                       |
| REQ-398-3  | Cancel editing the title                                                                   | `routes/(local)/comic/[id]/test/title.feature`                       | carried  | #637  | Gone in #806: no scenario proves it now.                                                                                                                                                                                                                              |
| REQ-398-4  | An empty title is refused                                                                  | `routes/(local)/comic/[id]/test/title.feature`                       | carried  | #637  |                                                                                                                                                                                                                                                                       |
| REQ-398-5  | Spaces around the title are removed                                                        | `routes/(local)/comic/[id]/test/title.feature`                       | carried  | #637  |                                                                                                                                                                                                                                                                       |
| REQ-398-6  | Rename an example comic                                                                    | `routes/(local)/comic/[id]/test/title.feature`                       | reworded | #637  | v2 ships no example comics, and drops a stored one the visitor never changed (REQ-326-2), so only one they changed can be renamed (#638). [New words](#req-398-6)                                                                                                     |
| REQ-468-3  | Everything that looks like a button shows a pointer                                        | `tests/e2e/header.feature`                                           | carried  | #637  | Moved from #627: it needs a comic in the workspace.                                                                                                                                                                                                                   |
| REQ-471-1  | Nothing on the comic page touches the next thing at <width> px                             | `routes/(local)/comic/[id]/test/spacing.feature`                     | retired  | #637  | It checks the spacing of v1's cards. The screenshot baselines over every view (#663) show v2's spacing.                                                                                                                                                               |
| REQ-473-1  | The cover column is on the left on a wide screen                                           | `routes/(local)/comic/[id]/test/cardLayout.feature`                  | retired  | #637  | It places v1's cards in two columns. The workspace has a storyboard, a stage and an inspector instead.                                                                                                                                                                |
| REQ-473-2  | On a phone the cards stack cover first                                                     | `routes/(local)/comic/[id]/test/cardLayout.feature`                  | retired  | #637  | It orders v1's cards on a phone. The narrow workspace has the Pages, Panel and Cast tabs instead (#650).                                                                                                                                                              |
| REQ-487-1  | A long title without spaces fits a phone on <page>                                         | `routes/(local)/comic/[id]/test/title.feature`                       | carried  | #637  | #637 brings it back with the comic page row; #638 adds the library row.                                                                                                                                                                                               |
| REQ-539-1  | The header stays at the top while I scroll                                                 | `tests/e2e/header.feature`                                           | carried  | #637  | Moved from #627: it needs a comic in the workspace.                                                                                                                                                                                                                   |
| REQ-001    | My library lists every comic and leads to a new one                                        | `routes/(local)/test/library.feature`                                | reworded | #638  | [New words](#req-001)                                                                                                                                                                                                                                                 |
| REQ-002    | Delete a comic I made                                                                      | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-003    | An empty library says so and offers a new comic                                            | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-008    | Making a comic keeps the comics I already have                                             | `routes/(local)/comic/create/test/creating.feature`                  | carried  | #638  | Moved from #636: it checks my library.                                                                                                                                                                                                                                |
| REQ-225-5  | Deleting a comic moves focus to the next comic, and the last one to the heading            | `tests/e2e/removalFocus.feature`                                     | reworded | #638  | v2's Delete is in the tile's menu. [New words](#req-225-5)                                                                                                                                                                                                            |
| REQ-235-1  | A card shows the comic's cover, title and actions                                          | `routes/(local)/test/library.feature`                                | reworded | #638  | [New words](#req-235-1)                                                                                                                                                                                                                                               |
| REQ-235-3  | The library fits the screen and loads later covers lazily                                  | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-295-1  | A card says the comic's style and number of panels                                         | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-295-2  | The heading counts my comics                                                               | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-295-3  | The last tile starts a new comic                                                           | `routes/(local)/test/library.feature`                                | retired  | #638  | v2 has no "Create New Comic" tile: the Library header's "New comic" button (REQ-001) starts a comic, and Settings is in the global navigation.                                                                                                                        |
| REQ-326-2  | Unchanged example comics from an earlier visit are removed                                 | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-326-3  | An example comic I changed stays as an ordinary comic                                      | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-454-1  | Deleting asks first, and Cancel keeps the comic                                            | `routes/(local)/test/library.feature`                                | reworded | #638  | [New words](#req-454-1)                                                                                                                                                                                                                                               |
| REQ-532-1  | "Your comics" is the library's main heading                                                | `routes/(local)/test/library.feature`                                | carried  | #638  |                                                                                                                                                                                                                                                                       |
| REQ-234-1  | A new visitor is welcomed with the key form                                                | `routes/(local)/test/welcome.feature`                                | reworded | #639  | v2's first run offers two equal paths, not a key form ("First run and settings"). [New words](#req-234-1)                                                                                                                                                             |
| REQ-234-2  | The welcome section is gone once I have made a comic                                       | `routes/(local)/test/welcome.feature`                                | carried  | #639  |                                                                                                                                                                                                                                                                       |
| REQ-234-3  | A key can be saved from the welcome section                                                | `routes/settings/test/key.feature`                                   | reworded | #639  | Moved from #632: v2's first run leads to the composer, not to a link. [New words](#req-234-3)                                                                                                                                                                         |
| REQ-480-1  | Choose models right after saving a key in the welcome section                              | `routes/(local)/test/welcome.feature`                                | carried  | #639  |                                                                                                                                                                                                                                                                       |
| REQ-532-2  | The welcome section sits above the main heading                                            | `routes/(local)/test/welcome.feature`                                | carried  | #639  |                                                                                                                                                                                                                                                                       |
| REQ-015    | A panel image can be generated                                                             | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | carried  | #640  |                                                                                                                                                                                                                                                                       |
| REQ-016    | A panel image can be replaced                                                              | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | carried  | #640  | Gone in #1082: replaced by REQ-802-2.                                                                                                                                                                                                                                 |
| REQ-025    | Image files never leak or dangle                                                           | `routes/(local)/test/files.feature`                                  | carried  | #640  | Moved from #638: every row needs a panel image. #640 brings it back with the image rows; #641, #645, #647 and #648 add theirs, and #638's comic deletion row comes with #640.                                                                                         |
| REQ-036    | A missing image file shows a placeholder                                                   | `routes/(local)/test/files.feature`                                  | carried  | #640  | Moved from #638: every row needs a panel image. #640 brings it back with the panel and library rows; #651 adds the viewer row.                                                                                                                                        |
| REQ-92-3   | Clicking the notification opens the page the result belongs to                             | `routes/(local)/test/notifications.feature`                          | carried  | #640  | Moved from #636: its rows make a panel image and a cover. #640 brings it back with the panel row; #648 adds the cover row.                                                                                                                                            |
| REQ-92-4   | Denied or missing notifications change nothing else                                        | `routes/(local)/test/notifications.feature`                          | reworded | #640  | Moved from #636: the activity card replaces both dialogs. #640 brings it back with the panel image rows; #645 adds the insert rows. [New words](#req-92-4)                                                                                                            |
| REQ-93-3   | The service worker leaves other requests to the network                                    | `tests/e2e/pwa.feature`                                              | carried  | #640  | Moved from #631: it presses "Generate new image".                                                                                                                                                                                                                     |
| REQ-172-1  | The current-image preview has valid size attributes                                        | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | retired  | #640  | v2 has no preview of the current image in the Generate drawer: the image stays on the stage above it. Image sizes are covered by the CLS budget (REQ-039).                                                                                                            |
| REQ-185-1  | An image request that gets no image is tried once more                                     | `tests/e2e/aiFailures.feature`                                       | carried  | #640  | Moved from #636: its rows make a panel image and a cover. #640 brings it back with the panel row; #648 adds the cover row.                                                                                                                                            |
| REQ-238-1  | Each panel in the list is a card with its image or a placeholder, and its number and title | `routes/(local)/comic/[id]/[panel]/test/panelList.feature`           | carried  | #640  | Moved from #637: it needs a panel image. The panel list is the storyboard; since #892 each panel is a one-line row there, with a small picture beside its number and title.                                                                                           |
| REQ-301-1  | Making a panel image opens a dialog that says what is being made                           | `routes/(local)/comic/[id]/[panel]/test/generatingDialog.feature`    | reworded | #640  | The activity card on the stage replaces the dialog. #640 brings it back with the "Portrait only" row; #641 adds the others. [New words](#req-301-1) Gone in #804: no scenario proves it now.                                                                          |
| REQ-301-2  | The dialog holds focus and gives it back when it closes                                    | `routes/(local)/comic/[id]/[panel]/test/generatingDialog.feature`    | reworded | #640  | The card doesn't trap focus ("Scenarios this design rewords"). Focus goes to the result, as the proposal's "Accessibility" says. [New words](#req-301-2) Gone in #804: no scenario proves it now.                                                                     |
| REQ-301-3  | Cancel generation aborts the request and keeps the panel as it was                         | `routes/(local)/comic/[id]/[panel]/test/generatingDialog.feature`    | reworded | #640  | [New words](#req-301-3)                                                                                                                                                                                                                                               |
| REQ-301-4  | Leaving the panel page aborts the generation                                               | `routes/(local)/comic/[id]/[panel]/test/generatingDialog.feature`    | reworded | #640  | The proposal keeps a request running while the user moves around the comic, and cancels it when they leave the comic ("Scenarios this design rewords"). [New words](#req-301-4)                                                                                       |
| REQ-301-5  | Screen readers hear one announcement, not the timer                                        | `routes/(local)/comic/[id]/[panel]/test/generatingDialog.feature`    | reworded | #640  | [New words](#req-301-5)                                                                                                                                                                                                                                               |
| REQ-323-6  | Controls on the panel page are at least 24 px tall                                         | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | reworded | #640  | Moved from #637: it needs a panel image. v2 has no dialogue avatars of fixed sizes. #650 adds the phone row. [New words](#req-323-6)                                                                                                                                  |
| REQ-412-2  | A look changed by an instruction is kept for later panels                                  | `routes/(local)/comic/[id]/[panel]/test/characterLook.feature`       | carried  | #640  |                                                                                                                                                                                                                                                                       |
| REQ-412-3  | The changed look is kept after a reload                                                    | `routes/(local)/comic/[id]/[panel]/test/characterLook.feature`       | carried  | #640  |                                                                                                                                                                                                                                                                       |
| REQ-412-4  | An image made without an instruction leaves the descriptions alone                         | `routes/(local)/comic/[id]/[panel]/test/characterLook.feature`       | carried  | #640  |                                                                                                                                                                                                                                                                       |
| REQ-412-5  | A failed image leaves the descriptions alone                                               | `routes/(local)/comic/[id]/[panel]/test/characterLook.feature`       | carried  | #640  |                                                                                                                                                                                                                                                                       |
| REQ-423-1  | A panel image leaves room for captions and speech                                          | `routes/(local)/comic/[id]/test/imageRoom.feature`                   | carried  | #640  |                                                                                                                                                                                                                                                                       |
| REQ-423-2  | A panel without captions or speech still leaves the room                                   | `routes/(local)/comic/[id]/test/imageRoom.feature`                   | carried  | #644  | Moved from #640: its panel has no captions or speech, which only the inspector's text editing (#644) can make.                                                                                                                                                        |
| REQ-447-4  | Escape closes the dialog once it shows an error                                            | `tests/e2e/progressErrors.feature`                                   | reworded | #640  | Moved from #636: it makes a panel image. The card has no Escape key of its own, so Close is the way out. [New words](#req-447-4) Gone in #804: no scenario proves it now.                                                                                             |
| REQ-447-5  | The error is announced and takes focus                                                     | `tests/e2e/progressErrors.feature`                                   | reworded | #640  | Moved from #636: it makes a panel image. [New words](#req-447-5) Gone in #804: no scenario proves it now.                                                                                                                                                             |
| REQ-447-6  | An unusable AI response shows a friendly message and details in the dialog                 | `tests/e2e/progressErrors.feature`                                   | reworded | #640  | Moved from #636: it makes a panel image. [New words](#req-447-6)                                                                                                                                                                                                      |
| REQ-468-4  | A disabled button keeps the default cursor                                                 | `tests/e2e/header.feature`                                           | reworded | #640  | Moved from #627: v2 has no disabled "Save models" button (Settings shows "Add your API key above to choose models." in place of the pickers). A disabled Generate while a request runs is the case left. [New words](#req-468-4)                                      |
| REQ-006    | A new comic is "Portrait only" and gets only a portrait cover                              | `routes/(local)/comic/create/test/imageFormat.feature`               | reworded | #641  | Moved from #635: v2 shows the format in Comic details, which #641 opens with the image format. [New words](#req-006)                                                                                                                                                  |
| REQ-018    | Generated panel images produce character crops                                             | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | carried  | #641  | Moved from #637: it sets the image format (#641).                                                                                                                                                                                                                     |
| REQ-103-1  | The image format is a Comic settings choice I can change at any time                       | `routes/(local)/comic/[id]/test/comicPage.feature`                   | reworded | #641  | Moved from #637: #641 adds the image format to Comic details. [New words](#req-103-1) Gone in #806: no scenario proves it now.                                                                                                                                        |
| REQ-103-2  | A panel image is generated once per variant the image format asks for                      | `routes/(local)/comic/[id]/[panel]/test/imageVariants.feature`       | carried  | #641  |                                                                                                                                                                                                                                                                       |
| REQ-103-3  | A panel image keeps the variant that succeeded                                             | `routes/(local)/comic/[id]/[panel]/test/imageVariants.feature`       | carried  | #641  |                                                                                                                                                                                                                                                                       |
| REQ-103-4  | The panel page labels each stored variant of the panel image                               | `routes/(local)/comic/[id]/[panel]/test/imageVariants.feature`       | reworded | #641  | v2 shows the variants as tabs on the stage, only when the format asks for both ("Panel stage"). [New words](#req-103-4)                                                                                                                                               |
| REQ-279-1  | A panel page offers to create a missing image variant                                      | `routes/(local)/comic/[id]/[panel]/test/imageVariants.feature`       | reworded | #641  | v2 offers a missing variant on its own tab. With one format there are no tabs, so v1's switch rows go. [New words](#req-279-1) Gone in #803: no scenario proves it now.                                                                                               |
| REQ-279-2  | Either variant of a panel image can be removed alone                                       | `routes/(local)/comic/[id]/[panel]/test/imageVariants.feature`       | reworded | #641  | v2 names the action "Remove this version". [New words](#req-279-2) Gone in #803: no scenario proves it now.                                                                                                                                                           |
| REQ-279-3  | Character crops follow the variant that is created or removed                              | `routes/(local)/comic/[id]/[panel]/test/imageVariants.feature`       | carried  | #641  |                                                                                                                                                                                                                                                                       |
| REQ-416-2  | A new comic gets the image format I chose and a cover to match                             | `routes/(local)/comic/create/test/imageFormat.feature`               | reworded | #641  | Moved from #635. [New words](#req-416-2)                                                                                                                                                                                                                              |
| REQ-416-3  | Comics made before this keep "Portrait and landscape"                                      | `routes/(local)/comic/create/test/imageFormat.feature`               | reworded | #641  | Moved from #635: v2 ships no example comics. A v1 comic with no image format is the case left. [New words](#req-416-3)                                                                                                                                                |
| REQ-354-1  | Attach a photo and remove it again                                                         | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-2  | A photo is sent with the instructions                                                      | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-3  | A removed photo is not sent                                                                | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-5  | Both formats get the photo                                                                 | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-6  | A large photo is scaled down before it is sent                                             | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-7  | A file that is not a usable image is refused                                               | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-8  | The photo is used once and not kept                                                        | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-354-9  | The photo stays attached when generating fails                                             | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-584-1  | An uploaded image fills the shape it has                                                   | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | reworded | #642  | v2 shows the variant as a tab only when the format asks for both, so the check names the variant instead of a caption. [New words](#req-584-1)                                                                                                                        |
| REQ-584-3  | The other shape can be made from an uploaded image                                         | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-584-4  | Dialogue heads don't come from the replaced image                                          | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-584-5  | Uploading needs no API key and sends nothing to the server                                 | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-584-6  | A large image is scaled down before it is stored                                           | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-584-7  | A file that is not a usable image is refused                                               | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #642  |                                                                                                                                                                                                                                                                       |
| REQ-017    | A panel image can be removed                                                               | `routes/(local)/comic/[id]/[panel]/test/restore.feature`             | reworded | #643  | v2 offers Generate and Upload equally on a panel with no image ("Panel stage"). [New words](#req-017) Gone in #803: no scenario proves it now.                                                                                                                        |
| REQ-048    | A replaced panel image can be restored, one step back                                      | `routes/(local)/comic/[id]/[panel]/test/restore.feature`             | reworded | #643  | v2 names the action "Restore previous" everywhere (design principle 4). [New words](#req-048) Gone in #803: no scenario proves it now.                                                                                                                                |
| REQ-049    | Restoring a panel image drops the crops of the replaced image                              | `routes/(local)/comic/[id]/[panel]/test/restore.feature`             | carried  | #643  |                                                                                                                                                                                                                                                                       |
| REQ-162-1  | Dialogue heads show the crop from the current panel image                                  | `routes/(local)/comic/[id]/[panel]/test/restore.feature`             | carried  | #643  |                                                                                                                                                                                                                                                                       |
| REQ-176-1  | Focus moves to "Generate new image" after restoring a panel image                          | `routes/(local)/comic/[id]/[panel]/test/restore.feature`             | carried  | #643  | Gone in #1082: replaced by REQ-803-4.                                                                                                                                                                                                                                 |
| REQ-176-2  | Focus moves to "Add Image" after removing a panel image                                    | `routes/(local)/comic/[id]/[panel]/test/restore.feature`             | carried  | #643  |                                                                                                                                                                                                                                                                       |
| REQ-584-2  | An uploaded image replaces the panel's image and the old one can be restored               | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | reworded | #643  | Moved from #642: it restores. v2 names the action "Restore previous" everywhere (design principle 4). [New words](#req-584-2)                                                                                                                                         |
| REQ-019    | Captions can be added, changed and removed                                                 | `routes/(local)/comic/[id]/[panel]/test/panelText.feature`           | carried  | #644  |                                                                                                                                                                                                                                                                       |
| REQ-020    | Dialogue lines can be changed and removed                                                  | `routes/(local)/comic/[id]/[panel]/test/panelText.feature`           | carried  | #644  |                                                                                                                                                                                                                                                                       |
| REQ-022    | Changes persist locally across reloads                                                     | `routes/(local)/test/addresses.feature`                              | carried  | #644  | Moved from #627: it renames the comic (#637) and adds a caption (#644).                                                                                                                                                                                               |
| REQ-225-1  | Deleting a caption moves focus to the caption that took its place                          | `tests/e2e/removalFocus.feature`                                     | carried  | #644  |                                                                                                                                                                                                                                                                       |
| REQ-225-2  | Deleting the last caption moves focus to the one before it, then to the heading            | `tests/e2e/removalFocus.feature`                                     | carried  | #644  |                                                                                                                                                                                                                                                                       |
| REQ-225-3  | Deleting a line of dialogue moves focus to the next line, and the only one to the heading  | `tests/e2e/removalFocus.feature`                                     | reworded | #644  | v2's inspector heads the lines "Dialogue". [New words](#req-225-3)                                                                                                                                                                                                    |
| REQ-495-1  | A panel's scene shows its time of day and season as words                                  | `tests/e2e/seasons.feature`                                          | reworded | #644  | Moved from #635: v2 shows the setting as chips in the inspector. [New words](#req-495-1)                                                                                                                                                                              |
| REQ-495-2  | A panel's scene shows its time of day and season in Swedish                                | `tests/e2e/seasons.feature`                                          | reworded | #644  | Moved from #635. [New words](#req-495-2)                                                                                                                                                                                                                              |
| REQ-013    | A panel can be deleted                                                                     | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #645  | The file's panel deletion: #645. Gone in #1082: replaced by REQ-323-5.                                                                                                                                                                                                |
| REQ-021    | Each place to add a panel is offered once, and a panel can go before the first             | `routes/(local)/comic/[id]/[panel]/test/panelList.feature`           | carried  | #645  | Moved from #637: the panel list is the storyboard, and adding panels is #645. Gone in #805: no scenario proves it now.                                                                                                                                                |
| REQ-190-1  | A panel without a title still has a named link                                             | `routes/(local)/comic/[id]/[panel]/test/panelList.feature`           | carried  | #645  | Moved from #637.                                                                                                                                                                                                                                                      |
| REQ-225-4  | Deleting a panel on the comic's page moves focus to the panel that took its place          | `tests/e2e/removalFocus.feature`                                     | reworded | #645  | v2 deletes a panel from the inspector, so focus goes to the panel that took its place. [New words](#req-225-4)                                                                                                                                                        |
| REQ-237-1  | "Add Panel after panel N" makes the new panel panel N+1                                    | `routes/(local)/comic/[id]/[panel]/test/panelList.feature`           | carried  | #645  | Moved from #637.                                                                                                                                                                                                                                                      |
| REQ-238-2  | The panel list is one row that scrolls in its own box at every width                       | `routes/(local)/comic/[id]/[panel]/test/panelList.feature`           | reworded | #645  | Moved from #637: it adds panels. v2's storyboard is a column beside the stage, not a row above it. #645 brings it back with the wide row; #650 adds the phone rows. [New words](#req-238-2)                                                                           |
| REQ-298-1  | The panel page shows the panel's position above its heading                                | `routes/(local)/comic/[id]/[panel]/test/panelNavigation.feature`     | carried  | #645  | Moved from #637: it adds an untitled panel.                                                                                                                                                                                                                           |
| REQ-323-2  | Add-panel buttons are "+" buttons in the panel list                                        | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | reworded | #645  | Moved from #637: v2 adds panels from the storyboard. [New words](#req-323-2) Gone in #805: no scenario proves it now.                                                                                                                                                 |
| REQ-323-5  | A panel can be deleted from its page                                                       | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | reworded | #645  | Moved from #637: v2 deletes a panel from the inspector, with a confirmation. [New words](#req-323-5)                                                                                                                                                                  |
| REQ-445-1  | An add-panel button opens the popup                                                        | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | carried  | #645  | Gone in #805: no scenario proves it now.                                                                                                                                                                                                                              |
| REQ-445-2  | The instruction is sent with the new panel                                                 | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | carried  | #645  |                                                                                                                                                                                                                                                                       |
| REQ-445-3  | A panel can be added without an instruction                                                | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | carried  | #645  |                                                                                                                                                                                                                                                                       |
| REQ-445-4  | Cancel closes the popup without adding a panel                                             | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | carried  | #645  |                                                                                                                                                                                                                                                                       |
| REQ-445-5  | Escape closes the popup without adding a panel                                             | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | carried  | #645  |                                                                                                                                                                                                                                                                       |
| REQ-445-6  | The instruction is not kept for the next panel                                             | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | carried  | #645  |                                                                                                                                                                                                                                                                       |
| REQ-445-7  | A comic without panels gets its first panel through the popup                              | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | reworded | #645  | v2 shows the panels in the storyboard. [New words](#req-445-7) Gone in #805: no scenario proves it now.                                                                                                                                                               |
| REQ-449-3  | Close after a failed panel reopens the popup with my instruction                           | `tests/e2e/quickGenerations.feature`                                 | reworded | #645  | Moved from #640: it adds a panel. [New words](#req-449-3)                                                                                                                                                                                                             |
| REQ-532-3  | The plus buttons sit centred between the panel images                                      | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | retired  | #645  | It places v1's plus buttons between images in the panel list. v2's add-panel buttons sit between storyboard thumbnails (REQ-323-2).                                                                                                                                   |
| REQ-532-4  | The first plus button is level with the first image                                        | `routes/(local)/comic/[id]/[panel]/test/addPanel.feature`            | retired  | #645  | It places v1's first plus button. See REQ-323-2.                                                                                                                                                                                                                      |
| REQ-014    | Characters show the panels they appear in, and preview a crop not stored yet               | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #646  |                                                                                                                                                                                                                                                                       |
| REQ-047    | Deleting a panel removes its character images                                              | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #646  |                                                                                                                                                                                                                                                                       |
| REQ-297-3  | A character shows how many panels it appears in                                            | `routes/(local)/comic/[id]/test/comicPage.feature`                   | carried  | #646  | Moved from #637: the appearance count is on the Cast tab.                                                                                                                                                                                                             |
| REQ-472-1  | Each character is a card of small, same-size thumbnails                                    | `routes/(local)/comic/[id]/test/characters.feature`                  | carried  | #646  | Gone in #807: no scenario proves it now.                                                                                                                                                                                                                              |
| REQ-472-3  | A panel without a stored crop shows a placeholder with its action                          | `routes/(local)/comic/[id]/test/characters.feature`                  | reworded | #646  | v2 marks a crop that was never stored with a dashed border and "Preview" ("Cast"). [New words](#req-472-3)                                                                                                                                                            |
| REQ-100-1  | The panel image form offers character references from other panels                         | `routes/(local)/comic/[id]/[panel]/test/characterReferences.feature` | reworded | #647  | v2 shows each reference as a chip, off until the user chooses a crop. [New words](#req-100-1)                                                                                                                                                                         |
| REQ-100-2  | Chosen character references are sent to the image model                                    | `routes/(local)/comic/[id]/[panel]/test/characterReferences.feature` | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-101-1  | The comic page shows each character's stored images                                        | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  | Moved from #646: activating a head crop opens the crop inspector.                                                                                                                                                                                                     |
| REQ-219-1  | A character crop can be fixed with AI                                                      | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  | The file's crop scenarios: #647.                                                                                                                                                                                                                                      |
| REQ-219-2  | A crop fix can be undone one step                                                          | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-219-3  | Crop fixes leave no stray files                                                            | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-219-4  | A failed crop fix changes nothing                                                          | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-228-1  | A second crop fix starts from the first fix                                                | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-228-2  | The crop dialog marks the crop it shows                                                    | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-323-4  | Character references are toggle buttons                                                    | `routes/(local)/comic/[id]/[panel]/test/panelDesign.feature`         | reworded | #647  | Moved from #637: v2 shows references as chips in the Generate drawer. [New words](#req-323-4)                                                                                                                                                                         |
| REQ-354-4  | A photo is sent with the current image and a character                                     | `routes/(local)/comic/[id]/[panel]/test/attachPhoto.feature`         | carried  | #647  | Moved from #642: it picks a character reference.                                                                                                                                                                                                                      |
| REQ-411-1  | Removing a panel image removes its character images                                        | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | carried  | #647  | Moved from #640: it checks the references offered for panel 2 (#647) and the Cast (#646).                                                                                                                                                                             |
| REQ-411-2  | Character images kept from a replaced image go too                                         | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | carried  | #647  | Moved from #640.                                                                                                                                                                                                                                                      |
| REQ-411-3  | Character images from other panels stay                                                    | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | carried  | #647  | Moved from #640.                                                                                                                                                                                                                                                      |
| REQ-411-4  | The character images stay removed after a reload                                           | `routes/(local)/comic/[id]/[panel]/test/panelImage.feature`          | carried  | #647  | Moved from #640.                                                                                                                                                                                                                                                      |
| REQ-412-1  | A chosen reference is named and its look wins                                              | `routes/(local)/comic/[id]/[panel]/test/characterLook.feature`       | carried  | #647  | Moved from #640: it chooses a reference.                                                                                                                                                                                                                              |
| REQ-439-1  | A silent character in the panel's image can be chosen as a reference                       | `routes/(local)/comic/[id]/[panel]/test/characterReferences.feature` | reworded | #647  | v2 offers references as chips, each with a menu of crops. [New words](#req-439-1)                                                                                                                                                                                     |
| REQ-439-2  | The chosen silent character's reference is sent with the new image                         | `routes/(local)/comic/[id]/[panel]/test/characterReferences.feature` | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-439-3  | Silent and speaking characters are listed in the comic's character order                   | `routes/(local)/comic/[id]/[panel]/test/characterReferences.feature` | reworded | #647  | [New words](#req-439-3)                                                                                                                                                                                                                                               |
| REQ-439-4  | A panel without an image still offers only its speakers                                    | `routes/(local)/comic/[id]/[panel]/test/characterReferences.feature` | carried  | #647  |                                                                                                                                                                                                                                                                       |
| REQ-472-2  | A thumbnail opens the crop in a dialog                                                     | `routes/(local)/comic/[id]/test/characters.feature`                  | carried  | #647  | Moved from #646: the dialog is the crop inspector.                                                                                                                                                                                                                    |
| REQ-497-1  | Saying a crop is not the character asks first                                              | `routes/(local)/comic/[id]/test/characters.feature`                  | reworded | #647  | v2 names the action "Not this character", and its confirmation repeats it ("Undo model"). [New words](#req-497-1)                                                                                                                                                     |
| REQ-497-2  | Removing a wrong mark removes that panel from the character's card                         | `routes/(local)/comic/[id]/test/characters.feature`                  | reworded | #647  | [New words](#req-497-2)                                                                                                                                                                                                                                               |
| REQ-497-3  | Removing the last mark leaves the card empty                                               | `routes/(local)/comic/[id]/test/characters.feature`                  | reworded | #647  | [New words](#req-497-3)                                                                                                                                                                                                                                               |
| REQ-497-4  | A removed mark no longer shows next to the character's lines                               | `routes/(local)/comic/[id]/test/characters.feature`                  | reworded | #647  | [New words](#req-497-4)                                                                                                                                                                                                                                               |
| REQ-497-5  | A removed mark is no longer offered as a reference                                         | `routes/(local)/comic/[id]/test/characters.feature`                  | reworded | #647  | [New words](#req-497-5)                                                                                                                                                                                                                                               |
| REQ-011    | A cover can be generated with the variants the image format asks for                       | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #648  | The file's cover scenarios: #648.                                                                                                                                                                                                                                     |
| REQ-012    | A cover can be deleted                                                                     | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-225-6  | Deleting the cover moves focus to "Add Cover"                                              | `tests/e2e/removalFocus.feature`                                     | carried  | #648  | The file's cover removal: #648 builds the cover.                                                                                                                                                                                                                      |
| REQ-235-2  | A comic without a cover shows "No cover yet"                                               | `routes/(local)/test/library.feature`                                | reworded | #648  | Moved from #638: it needs a removed cover. [New words](#req-235-2)                                                                                                                                                                                                    |
| REQ-280-1  | The comic page shows, creates and removes cover variants                                   | `routes/(local)/comic/[id]/test/coverAndCharacters.feature`          | reworded | #648  | v2 shows cover variants as tabs, like a panel image ("Cover"). [New words](#req-280-1) Gone in #803: no scenario proves it now.                                                                                                                                       |
| REQ-372-3  | A comic's instructions reach every generation for it                                       | `routes/(local)/comic/create/test/creating.feature`                  | carried  | #648  | Moved from #636: it makes a panel image (#640), inserts a panel (#645) and adds a cover (#648).                                                                                                                                                                       |
| REQ-413-1  | Generate a new cover with instructions                                                     | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  | Gone in #803: no scenario proves it now.                                                                                                                                                                                                                              |
| REQ-413-2  | Send the current cover as reference                                                        | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  | Gone in #803: no scenario proves it now.                                                                                                                                                                                                                              |
| REQ-413-3  | Restore the previous cover                                                                 | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-413-4  | The previous cover can still be restored after a reload                                    | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-413-5  | Only the cover just before the latest one is kept                                          | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-413-6  | A cover that was never replaced has nothing to restore                                     | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-413-7  | Deleting the cover drops the previous one                                                  | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-413-8  | Focus moves to "Generate new cover" after a restore                                        | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-413-9  | A cover missing a variant offers both forms                                                | `routes/(local)/comic/[id]/test/regenerateCover.feature`             | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-414-1  | Adding a cover opens a progress dialog                                                     | `routes/(local)/comic/[id]/test/cover.feature`                       | reworded | #648  | The activity card on the cover replaces the dialog. [New words](#req-414-1)                                                                                                                                                                                           |
| REQ-414-2  | Creating a missing cover variant names that variant                                        | `routes/(local)/comic/[id]/test/cover.feature`                       | reworded | #648  | [New words](#req-414-2)                                                                                                                                                                                                                                               |
| REQ-414-3  | The new cover shows when it is ready                                                       | `routes/(local)/comic/[id]/test/cover.feature`                       | reworded | #648  | Focus goes to the result after an AI request (proposal, "Accessibility"). [New words](#req-414-3)                                                                                                                                                                     |
| REQ-414-4  | A failed cover shows the error                                                             | `routes/(local)/comic/[id]/test/cover.feature`                       | reworded | #648  | [New words](#req-414-4)                                                                                                                                                                                                                                               |
| REQ-414-5  | Cancel generation keeps the comic without a cover                                          | `routes/(local)/comic/[id]/test/cover.feature`                       | reworded | #648  | [New words](#req-414-5)                                                                                                                                                                                                                                               |
| REQ-414-6  | Leaving the comic page cancels the cover                                                   | `routes/(local)/comic/[id]/test/cover.feature`                       | carried  | #648  |                                                                                                                                                                                                                                                                       |
| REQ-414-7  | The dialog keeps focus and is announced once                                               | `routes/(local)/comic/[id]/test/cover.feature`                       | reworded | #648  | The card doesn't trap focus ("Scenarios this design rewords"). [New words](#req-414-7)                                                                                                                                                                                |
| REQ-423-3  | The cover leaves room for the title                                                        | `routes/(local)/comic/[id]/test/imageRoom.feature`                   | carried  | #648  | Moved from #640: it adds a cover.                                                                                                                                                                                                                                     |
| REQ-584-8  | An uploaded cover replaces the cover and the old one can be restored                       | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #648  | Moved from #642: it uploads a cover.                                                                                                                                                                                                                                  |
| REQ-027    | The raw view shows the comic data                                                          | `routes/(local)/test/addresses.feature`                              | reworded | #649  | Moved from #627: the raw data is in Comic details. [New words](#req-027)                                                                                                                                                                                              |
| REQ-105-1  | A comic keeps and shows the story it was made from                                         | `routes/(local)/comic/create/test/creating.feature`                  | reworded | #649  | Moved from #636: the source and story are in Comic details. [New words](#req-105-1)                                                                                                                                                                                   |
| REQ-297-1  | The comic page shows the panel and character counts                                        | `routes/(local)/comic/[id]/test/comicPage.feature`                   | reworded | #649  | Moved from #637: the counts are in Comic details ("Comic details and box looks"). [New words](#req-297-1)                                                                                                                                                             |
| REQ-372-4  | Comic settings show the instructions read-only                                             | `routes/(local)/comic/create/test/creating.feature`                  | reworded | #649  | Moved from #636. The proposal moves the instructions to the Comic details sheet ("Scenarios this design rewords"). [New words](#req-372-4)                                                                                                                            |
| REQ-498-1  | A new comic starts with its style's look                                                   | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #649  | v2's box looks are in Comic details. [New words](#req-498-1)                                                                                                                                                                                                          |
| REQ-498-4  | The chosen look is kept after a reload                                                     | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #649  | [New words](#req-498-4)                                                                                                                                                                                                                                               |
| REQ-540-6  | A colour code that isn't a colour is refused                                               | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #649  | [New words](#req-540-6)                                                                                                                                                                                                                                               |
| REQ-479-7  | Nothing hides under the home bar                                                           | `tests/e2e/pwa.feature`                                              | reworded | #650  | Moved from #631: v2 has no "Prev" and "Next" bar at the bottom of a panel. [New words](#req-479-7)                                                                                                                                                                    |
| REQ-479-8  | Dialogs and the phone menu stay clear of the notch and the home bar                        | `tests/e2e/pwa.feature`                                              | reworded | #650  | Moved from #631: v2 has no phone menu; the Generate sheet is its bottom sheet. [New words](#req-479-8)                                                                                                                                                                |
| REQ-539-3  | The panel bar sticks below the header on a phone                                           | `tests/e2e/header.feature`                                           | reworded | #650  | Moved from #627: v2's narrow workspace has tabs, not a panel bar. [New words](#req-539-3) Gone in #810: no scenario proves it now.                                                                                                                                    |
| REQ-539-4  | The header never hides what I tab to                                                       | `tests/e2e/header.feature`                                           | carried  | #650  | Moved from #627: it needs the narrow workspace. Gone in #810: no scenario proves it now.                                                                                                                                                                              |
| REQ-603-1  | The bottom bar reaches the bottom of the screen                                            | `tests/e2e/pwa.feature`                                              | reworded | #650  | Moved from #631: the Generate sheet is the bar at the bottom in v2. [New words](#req-603-1)                                                                                                                                                                           |
| REQ-044    | Every page follows my system's colour scheme until I choose one                            | `tests/e2e/theme.feature`                                            | reworded | #651  | Moved from #633: it opens the workspace and the Reader. The theme is chosen in Settings. [New words](#req-044)                                                                                                                                                        |
| REQ-87-2   | The viewer shows the comic as a reader sees it                                             | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-87-4   | The viewer handles panels without an image and comics without panels                       | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-93-2   | The app opens offline after one online visit                                               | `tests/e2e/pwa.feature`                                              | carried  | #651  | Moved from #631: every row needs a comic with images, and the last needs the Reader.                                                                                                                                                                                  |
| REQ-103-5  | The viewer shows the panel image variant that fits the screen                              | `routes/(local)/comic/[id]/view/test/variants.feature`               | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-280-2  | The viewer shows the cover variant that fits the screen                                    | `routes/(local)/comic/[id]/view/test/variants.feature`               | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-283-1  | Viewer captions and dialogue are boxes over the panel image                                | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-283-2  | Viewer panels without an image show boxes below the heading                                | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-283-3  | Viewer speech boxes label the speaker in bold                                              | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-283-4  | A panel with a landscape image fills the width of a landscape screen                       | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | reworded | #651  | The composer now makes a portrait-only comic (#636), so it is made "Portrait and landscape" first. [New words](#req-283-4)                                                                                                                                            |
| REQ-283-5  | The viewer's cover is full width with the title as an inverted caption on it               | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-417-1  | A portrait-only panel looks like a phone screen on a landscape screen                      | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-417-2  | A panel whose landscape image failed looks like a phone screen                             | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-417-3  | A panel without an image in a portrait-only comic looks like a phone screen                | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-417-5  | A portrait-only panel fills the width of a phone screen                                    | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-419-5  | The reader follows my choice                                                               | `tests/e2e/theme.feature`                                            | reworded | #651  | Moved from #633: it needs the Reader. [New words](#req-419-5)                                                                                                                                                                                                         |
| REQ-459-1  | A portrait-only cover looks like a phone screen on a landscape screen                      | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-459-2  | A cover with a landscape image fills the width of a landscape screen                       | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | reworded | #651  | The composer now makes a portrait-only comic (#636), so its cover gets a landscape version first. [New words](#req-459-2)                                                                                                                                             |
| REQ-459-3  | A portrait-only cover fills the width of a phone screen                                    | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-459-4  | A portrait-only comic without a cover shows a phone-shaped frame on a landscape screen     | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  |                                                                                                                                                                                                                                                                       |
| REQ-459-5  | A comic without a cover shows a frame as wide as a landscape screen                        | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | reworded | #651  | The composer now makes a portrait-only comic (#636), so it is made "Portrait and landscape" first. [New words](#req-459-5)                                                                                                                                            |
| REQ-482-1  | A comic's style gives its captions and speech bubbles their look                           | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #651  | #651 brings it back without the "Custom" row; #660 adds it.                                                                                                                                                                                                           |
| REQ-498-2  | I give the captions another style's look                                                   | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-498-2) Gone in #806: no scenario proves it now.                                                                                                                                                                 |
| REQ-498-3  | I give the speech bubbles another style's look                                             | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-498-3)                                                                                                                                                                                                          |
| REQ-498-5  | The title box follows the chosen caption look                                              | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-498-5)                                                                                                                                                                                                          |
| REQ-540-1  | I give the captions my own light colour                                                    | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-540-1) Gone in #806: no scenario proves it now.                                                                                                                                                                 |
| REQ-540-2  | I give the speech bubbles my own dark colour                                               | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-540-2)                                                                                                                                                                                                          |
| REQ-540-3  | My own colour stays the same in dark mode                                                  | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-540-3)                                                                                                                                                                                                          |
| REQ-540-4  | I go back to the look's own colour                                                         | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #651  | Moved from #649: it reads the comic. [New words](#req-540-4)                                                                                                                                                                                                          |
| REQ-584-9  | The reader shows uploaded images                                                           | `routes/(local)/comic/[id]/[panel]/test/uploadImage.feature`         | carried  | #651  | Moved from #642: it uploads a cover and reads the comic.                                                                                                                                                                                                              |
| REQ-87-1   | The comic page links to the viewer and the viewer links back                               | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | reworded | #652  | The proposal puts "Read" in the workspace top bar and "Library" in the global navigation ("Scenarios this design rewords"). [New words](#req-87-1)                                                                                                                    |
| REQ-87-3   | The viewer shows no editing data or controls                                               | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | reworded | #652  | Moved from #651: v2's Reader bar has a "Download" menu and no theme button. [New words](#req-87-3)                                                                                                                                                                    |
| REQ-299-1  | The viewer has its own sticky header                                                       | `routes/(local)/comic/[id]/view/test/viewerChrome.feature`           | reworded | #652  | v2's Reader bar holds "Back to editing", "Download" and "Library", and fades while reading ("Reader"). [New words](#req-299-1)                                                                                                                                        |
| REQ-299-2  | The viewer ends with an ending block                                                       | `routes/(local)/comic/[id]/view/test/viewerChrome.feature`           | reworded | #652  | [New words](#req-299-2)                                                                                                                                                                                                                                               |
| REQ-410-2  | Moving around the app keeps my language                                                    | `tests/e2e/language.feature`                                         | reworded | #652  | Moved from #627: the Reader's link back is "Library". [New words](#req-410-2)                                                                                                                                                                                         |
| REQ-474-1  | Back to editing comes first among the end links                                            | `routes/(local)/comic/[id]/view/test/reading.feature`                | reworded | #652  | Moved from #651: v2's end card repeats the bar's three actions. [New words](#req-474-1)                                                                                                                                                                               |
| REQ-479-6  | Nothing hides under the notch                                                              | `tests/e2e/pwa.feature`                                              | carried  | #652  | Moved from #631: it opens a comic, a panel and the Reader.                                                                                                                                                                                                            |
| REQ-88-1   | The viewer's "Download comic" links save one .html file named after the comic              | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | reworded | #653  | The file's downloaded-file scenarios: #653. v2's Reader has "Download" in its bar and on its end card, and no theme button. [New words](#req-88-1)                                                                                                                    |
| REQ-88-2   | The downloaded file is self-contained                                                      | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #653  |                                                                                                                                                                                                                                                                       |
| REQ-88-3   | The downloaded file switches between image variants                                        | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #653  |                                                                                                                                                                                                                                                                       |
| REQ-88-4   | A missing image file is exported without an image                                          | `routes/(local)/comic/[id]/view/test/viewerContent.feature`          | carried  | #653  |                                                                                                                                                                                                                                                                       |
| REQ-89-1   | Printing uses A4 portrait pages with the comic's pages                                     | `routes/(local)/comic/[id]/view/test/viewerChrome.feature`           | carried  | #653  | The file's print scenarios: #653.                                                                                                                                                                                                                                     |
| REQ-89-2   | Printed pages are white with dark text                                                     | `routes/(local)/comic/[id]/view/test/viewerChrome.feature`           | carried  | #653  |                                                                                                                                                                                                                                                                       |
| REQ-89-3   | Printing hides the viewer's chrome                                                         | `routes/(local)/comic/[id]/view/test/viewerChrome.feature`           | carried  | #653  |                                                                                                                                                                                                                                                                       |
| REQ-89-4   | Printing shows the portrait variant                                                        | `routes/(local)/comic/[id]/view/test/viewerChrome.feature`           | carried  | #653  |                                                                                                                                                                                                                                                                       |
| REQ-417-6  | The downloaded file shows a portrait-only panel like the viewer                            | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #653  | Moved from #651: it downloads the comic.                                                                                                                                                                                                                              |
| REQ-418-1  | The speaker's name and the line are separate words in <where>                              | `routes/(local)/comic/[id]/view/test/reading.feature`                | carried  | #653  | Moved from #651: it prints and downloads the comic.                                                                                                                                                                                                                   |
| REQ-419-7  | The downloaded comic follows the system of whoever opens it                                | `tests/e2e/theme.feature`                                            | reworded | #653  | Moved from #633: it downloads the comic. [New words](#req-419-7)                                                                                                                                                                                                      |
| REQ-459-6  | The downloaded file shows a portrait-only cover like the viewer                            | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #653  | Moved from #651: it downloads the comic.                                                                                                                                                                                                                              |
| REQ-482-2  | The downloaded file gives captions and speech bubbles the style's look                     | `routes/(local)/comic/[id]/view/test/viewer.feature`                 | carried  | #653  | Moved from #651: it downloads the comic.                                                                                                                                                                                                                              |
| REQ-498-6  | The downloaded file follows the chosen looks                                               | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #653  | Moved from #649: it downloads the comic. [New words](#req-498-6)                                                                                                                                                                                                      |
| REQ-540-5  | The title box and the downloaded file use my own colour                                    | `routes/(local)/comic/[id]/test/boxLooks.feature`                    | reworded | #653  | Moved from #649: it downloads the comic. [New words](#req-540-5)                                                                                                                                                                                                      |
| REQ-90-1   | The comic page exports the comic data as one .json file                                    | `routes/(local)/comic/[id]/test/exportData.feature`                  | reworded | #654  | v2 exports from the "Share and export" menu ("Share and export menu"). [New words](#req-90-1)                                                                                                                                                                         |
| REQ-90-2   | The exported file is a versioned envelope with the images embedded                         | `routes/(local)/comic/[id]/test/exportData.feature`                  | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-90-3   | A missing image file is left out of the export                                             | `routes/(local)/comic/[id]/test/exportData.feature`                  | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-493-1  | Import a comic file into my library                                                        | `routes/(local)/test/importComic.feature`                            | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-493-2  | Importing a comic I already have adds a separate copy                                      | `routes/(local)/test/importComic.feature`                            | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-493-3  | A file that isn't a Tusch comic file is refused                                            | `routes/(local)/test/importComic.feature`                            | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-493-4  | A damaged comic file is refused                                                            | `routes/(local)/test/importComic.feature`                            | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-493-5  | A comic file from a newer version is refused                                               | `routes/(local)/test/importComic.feature`                            | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-493-6  | Importing without enough storage space saves nothing                                       | `routes/(local)/test/importComic.feature`                            | carried  | #654  |                                                                                                                                                                                                                                                                       |
| REQ-495-3  | An imported comic's setting shows every season and time of day in Swedish                  | `tests/e2e/seasons.feature`                                          | reworded | #654  | Moved from #635: it imports a comic, and the setting is in Comic details. [New words](#req-495-3)                                                                                                                                                                     |
| REQ-374-1  | A comic with no panels can get its first panel from the comic page                         | `routes/(local)/comic/[id]/test/exportData.feature`                  | reworded | #655  | Moved from #654: it adds a first panel to a page. [New words](#req-374-1) Gone in #805: no scenario proves it now.                                                                                                                                                    |
| REQ-496-1  | A new comic has one panel per page                                                         | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #655  |                                                                                                                                                                                                                                                                       |
| REQ-593-3  | Moving a panel into a full slot swaps the two                                              | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #655  |                                                                                                                                                                                                                                                                       |
| REQ-593-4  | Moved panels stay where I put them after a reload                                          | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #655  |                                                                                                                                                                                                                                                                       |
| REQ-593-5  | Move a panel to a page's side                                                              | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #655  | v2 names a page's tray "Not in comic" ("Storyboard"). Since #892 the Pages list shows one "Not in comic" area for every page's tray. [New words](#req-593-5)                                                                                                          |
| REQ-593-6  | Move a panel from the side into an empty slot                                              | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #655  | [New words](#req-593-6)                                                                                                                                                                                                                                               |
| REQ-593-7  | Add an empty page                                                                          | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #655  |                                                                                                                                                                                                                                                                       |
| REQ-593-8  | Delete an empty page                                                                       | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #655  | v2 shows "Delete page" on every page, enabled only when the page is empty ("Storyboard"). Since #892 it is in the page's settings, opened by the page's settings button, not on every page in the list. [New words](#req-593-8) Gone in #1082: replaced by REQ-798-6. |
| REQ-593-10 | A new panel after a full page gets a page of its own                                       | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #655  | [New words](#req-593-10)                                                                                                                                                                                                                                              |
| REQ-593-11 | A comic saved before pages held their own panels keeps its pages                           | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #655  |                                                                                                                                                                                                                                                                       |
| REQ-593-12 | The reader shows only the panels on a page                                                 | `routes/(local)/comic/[id]/view/test/pages.feature`                  | reworded | #655  | Moved from #652: it moves a panel off a page. Its move names the tray "Page 1, not in comic", as REQ-593-5 does.                                                                                                                                                      |
| REQ-593-13 | The downloaded file shows only the panels on a page                                        | `routes/(local)/comic/[id]/view/test/pagesDownloaded.feature`        | reworded | #655  | Moved from #653: it moves a panel off a page. Its move names the tray "Page 1, not in comic", as REQ-593-5 does.                                                                                                                                                      |
| REQ-594-1  | Each page shows its grid with its panels' thumbnails                                       | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #655  | v2's pages are in the storyboard, and selecting a thumbnail shows the panel on the stage. [New words](#req-594-1) Gone in #796: no scenario proves it now.                                                                                                            |
| REQ-594-5  | The comic page has no Panels card and no strip hints                                       | `routes/(local)/comic/[id]/test/pages.feature`                       | retired  | #655  | It checks that v1's comic page lost its old Panels card. v2's workspace never had one.                                                                                                                                                                                |
| REQ-496-2  | Choosing a layout keeps each page's panels                                                 | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #656  | Layouts are changed and saved in page edit mode. Gone in #798: no scenario proves it now.                                                                                                                                                                             |
| REQ-496-3  | A page's layout is kept after a reload                                                     | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #656  | Gone in #798: no scenario proves it now.                                                                                                                                                                                                                              |
| REQ-496-4  | Deleting a panel leaves its slot empty                                                     | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #656  | It sets a layout first.                                                                                                                                                                                                                                               |
| REQ-496-5  | The reader shows a page's panels side by side on a landscape screen                        | `routes/(local)/comic/[id]/view/test/pages.feature`                  | carried  | #656  | Moved from #652: it sets a page layout, which page edit mode does.                                                                                                                                                                                                    |
| REQ-496-6  | The reader shows one panel per screen on a phone                                           | `routes/(local)/comic/[id]/view/test/pages.feature`                  | retired  | #656  | Replaced by REQ-1029-1: a page keeps its layout on a phone too (#1029).                                                                                                                                                                                               |
| REQ-496-7  | Printing the reader follows the page layouts                                               | `routes/(local)/comic/[id]/view/test/pages.feature`                  | carried  | #656  | Moved from #652.                                                                                                                                                                                                                                                      |
| REQ-525-1  | The downloaded file shows a page's panels side by side on a landscape screen               | `routes/(local)/comic/[id]/view/test/pagesDownloaded.feature`        | carried  | #656  | Moved from #653: it sets a page layout.                                                                                                                                                                                                                               |
| REQ-525-2  | The downloaded file shows one panel per screen on a phone                                  | `routes/(local)/comic/[id]/view/test/pagesDownloaded.feature`        | retired  | #656  | Replaced by REQ-1029-4: a page keeps its layout on a phone too (#1029).                                                                                                                                                                                               |
| REQ-525-3  | Printing the downloaded file follows the page layouts                                      | `routes/(local)/comic/[id]/view/test/pagesDownloaded.feature`        | carried  | #656  | Moved from #653.                                                                                                                                                                                                                                                      |
| REQ-593-1  | A layout with fewer slots puts the extra panels on the side                                | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #656  | v2 names a page's tray "Not in comic", and Move to… lists it by that name. [New words](#req-593-1) Gone in #798: no scenario proves it now.                                                                                                                           |
| REQ-593-2  | Move a panel into an empty slot                                                            | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #656  | It sets a layout first.                                                                                                                                                                                                                                               |
| REQ-593-9  | A new panel goes into the next empty slot of its page                                      | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #656  | v2 adds panels from the storyboard, so there is no going back to the comic page. [New words](#req-593-9)                                                                                                                                                              |
| REQ-594-2  | A page's grid has the shape of its layout, as on a wide screen                             | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #656  | It sets layouts. Gone in #796: no scenario proves it now.                                                                                                                                                                                                             |
| REQ-594-3  | The grid changes only when I save the pages                                                | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #656  | The proposal moves "Save the pages" to the Save bar in page edit mode ("Scenarios this design rewords"). [New words](#req-594-3) Gone in #798: no scenario proves it now.                                                                                             |
| REQ-594-4  | Under each page, a row per panel lets me move or delete it                                 | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #656  | The proposal replaces the rows under each page with "Move to…" on storyboard thumbnails ("Scenarios this design rewords"). [New words](#req-594-4)                                                                                                                    |
| REQ-595-1  | Each image format offers the layouts its images fit                                        | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #656  | v2 changes a layout only in page edit mode, whose picker offers the layouts that fit ("Page edit mode"). [New words](#req-595-1)                                                                                                                                      |
| REQ-595-2  | A page keeps a layout that no longer fits its image format, with a note                    | `routes/(local)/comic/[id]/test/pages.feature`                       | reworded | #656  | v2 marks such a page with a warning icon and a shorter note ("Storyboard"). [New words](#req-595-2)                                                                                                                                                                   |
| REQ-595-3  | Picking a layout that fits removes the note                                                | `routes/(local)/comic/[id]/test/pages.feature`                       | carried  | #656  |                                                                                                                                                                                                                                                                       |
| REQ-583-1  | "Quick strip" asks only for the source and the style                                       | `routes/(local)/comic/create/test/quickStrip.feature`                | reworded | #657  | v2's composer has a "Quick strip" tab with one source field, and no key note. [New words](#req-583-1)                                                                                                                                                                 |
| REQ-583-2  | One press makes the whole strip                                                            | `routes/(local)/comic/create/test/quickStrip.feature`                | reworded | #657  | The activity card replaces the dialog. [New words](#req-583-2)                                                                                                                                                                                                        |
| REQ-583-3  | A quick strip keeps the style I chose                                                      | `routes/(local)/comic/create/test/quickStrip.feature`                | reworded | #657  | [New words](#req-583-3)                                                                                                                                                                                                                                               |
| REQ-583-4  | A panel image that can't be made doesn't lose the strip                                    | `routes/(local)/comic/create/test/quickStrip.feature`                | reworded | #657  | v2 marks the panels and lists them in a banner ("Submitting"). [New words](#req-583-4)                                                                                                                                                                                |
| REQ-583-5  | A quick strip that fails keeps what I typed                                                | `routes/(local)/comic/create/test/quickStrip.feature`                | carried  | #657  |                                                                                                                                                                                                                                                                       |
| REQ-585-1  | The viewer shows a quick strip's panels in one row                                         | `routes/(local)/comic/[id]/view/test/strip.feature`                  | carried  | #657  |                                                                                                                                                                                                                                                                       |
| REQ-585-2  | A quick strip wraps on a phone                                                             | `routes/(local)/comic/[id]/view/test/strip.feature`                  | carried  | #657  |                                                                                                                                                                                                                                                                       |
| REQ-585-3  | The downloaded quick strip reads the same                                                  | `routes/(local)/comic/[id]/view/test/strip.feature`                  | carried  | #657  |                                                                                                                                                                                                                                                                       |
| REQ-585-4  | A printed quick strip keeps its row                                                        | `routes/(local)/comic/[id]/view/test/strip.feature`                  | carried  | #657  |                                                                                                                                                                                                                                                                       |
| REQ-585-5  | A comic that isn't a quick strip still reads one panel after another                       | `routes/(local)/comic/[id]/view/test/strip.feature`                  | carried  | #657  |                                                                                                                                                                                                                                                                       |
| REQ-494-1  | "Write it yourself" asks only for a title, a style and an image format                     | `routes/(local)/comic/create/test/writtenComic.feature`              | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-494-2  | A written comic starts empty, without the AI                                               | `routes/(local)/comic/create/test/writtenComic.feature`              | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-494-3  | A written comic needs a title                                                              | `routes/(local)/comic/create/test/writtenComic.feature`              | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-494-4  | I add a character with a name and a look                                                   | `routes/(local)/comic/[id]/test/addCharacter.feature`                | reworded | #658  | v2 shows characters on the Cast tab. [New words](#req-494-4)                                                                                                                                                                                                          |
| REQ-494-5  | A character needs a name and a look                                                        | `routes/(local)/comic/[id]/test/addCharacter.feature`                | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-494-6  | Cancel and Escape add no character                                                         | `routes/(local)/comic/[id]/test/addCharacter.feature`                | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-494-7  | The cover is drawn from my words                                                           | `routes/(local)/comic/[id]/test/addCharacter.feature`                | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-494-8  | A comic made from an article has no "Add character"                                        | `routes/(local)/comic/[id]/test/addCharacter.feature`                | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-524-1  | "Add panel" asks what happens in the picture                                               | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-524-2  | My panel is added without the AI                                                           | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | reworded | #658  | v2 shows the panels in the storyboard. [New words](#req-524-2)                                                                                                                                                                                                        |
| REQ-524-3  | A panel needs a picture description                                                        | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-524-4  | I add a speech bubble for a character                                                      | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-524-5  | I change what happens in the picture                                                       | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-524-6  | The panel image is drawn from my words                                                     | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-524-7  | An image instruction does not rewrite my character                                         | `routes/(local)/comic/[id]/[panel]/test/writtenPanels.feature`       | carried  | #658  |                                                                                                                                                                                                                                                                       |
| REQ-499-1  | The comic page offers a new comic with these characters                                    | `routes/(local)/comic/create/test/fromComic.feature`                 | reworded | #659  | v2 calls it "New episode", in the workspace top bar ("Top bar", "Creating a comic"). [New words](#req-499-1)                                                                                                                                                          |
| REQ-499-2  | The earlier comic's style and image format are chosen, and I can change them               | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-499-4  | Continuing the story needs no URL or story                                                 | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-499-5  | A new story still needs a URL or a story                                                   | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-499-6  | The characters keep their names and looks                                                  | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-499-7  | The earlier comic is left as it was                                                        | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-533-1  | Comics made from each other are grouped in my library                                      | `routes/(local)/test/library.feature`                                | reworded | #659  | Moved from #638: series are built in #659. [New words](#req-533-1)                                                                                                                                                                                                    |
| REQ-533-2  | A comic made from a grouped comic joins the same group, whatever its story                 | `routes/(local)/test/library.feature`                                | reworded | #659  | Moved from #638. [New words](#req-533-2)                                                                                                                                                                                                                              |
| REQ-533-3  | A comic not made from another stays a single card                                          | `routes/(local)/test/library.feature`                                | reworded | #659  | Moved from #638. [New words](#req-533-3)                                                                                                                                                                                                                              |
| REQ-533-4  | Deleting the first comic of a group keeps the rest together                                | `routes/(local)/test/library.feature`                                | reworded | #659  | Moved from #638. [New words](#req-533-4)                                                                                                                                                                                                                              |
| REQ-533-5  | A group with one comic left becomes a single card                                          | `routes/(local)/test/library.feature`                                | reworded | #659  | Moved from #638. [New words](#req-533-5)                                                                                                                                                                                                                              |
| REQ-581-1  | Writing it yourself is offered for a new comic with these characters                       | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-581-2  | A comic I write from an earlier one starts with its characters and no panels               | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-581-3  | A comic I write from an earlier one joins its group in my library                          | `routes/(local)/comic/create/test/fromComic.feature`                 | reworded | #659  | v2 shows a series as a stack. [New words](#req-581-3)                                                                                                                                                                                                                 |
| REQ-581-4  | A comic I write from an earlier one still needs a title                                    | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #659  |                                                                                                                                                                                                                                                                       |
| REQ-97-1   | Choosing Custom shows a text area with a counter                                           | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-97-2   | A custom style description must be 10 to 500 characters                                    | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-97-3   | My style description is used for every image of the comic                                  | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-97-4   | A custom comic shows "Custom" and its description                                          | `routes/(local)/comic/create/test/customStyle.feature`               | reworded | #660  | v2's style facts are in Comic details. [New words](#req-97-4)                                                                                                                                                                                                         |
| REQ-344-2  | The Custom card shows an empty frame where the picture would be                            | `routes/(local)/comic/create/test/styleCards.feature`                | reworded | #660  | Moved from #635: the Custom card comes with #660, after the saved styles. [New words](#req-344-2)                                                                                                                                                                     |
| REQ-499-3  | A custom style is carried over with its description                                        | `routes/(local)/comic/create/test/fromComic.feature`                 | carried  | #660  | Moved from #659: it needs the Custom style.                                                                                                                                                                                                                           |
| REQ-602-1  | Generate a style from a few words                                                          | `routes/(local)/comic/create/test/customStyle.feature`               | reworded | #660  | Style generation runs in the activity card ("AI operations"). [New words](#req-602-1)                                                                                                                                                                                 |
| REQ-602-2  | Generating needs a few words first                                                         | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-602-3  | Generate again replaces the description and the picture                                    | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-602-4  | A comic made after generating uses the description as I left it                            | `routes/(local)/comic/create/test/customStyle.feature`               | reworded | #660  | [New words](#req-602-4)                                                                                                                                                                                                                                               |
| REQ-602-5  | A failed generation keeps what I wrote                                                     | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-602-6  | The description is kept when the picture can't be made                                     | `routes/(local)/comic/create/test/customStyle.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-604-1  | Save a generated style                                                                     | `routes/(local)/comic/create/test/savedStyles.feature`               | reworded | #660  | v2 lists saved styles under "Your styles", after the built-in styles and before "Custom" ("Style picker"). [New words](#req-604-1)                                                                                                                                    |
| REQ-604-2  | "Save style" appears only after a style is generated                                       | `routes/(local)/comic/create/test/savedStyles.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-604-3  | Make a comic in a saved style                                                              | `routes/(local)/comic/create/test/savedStyles.feature`               | reworded | #660  | [New words](#req-604-3)                                                                                                                                                                                                                                               |
| REQ-604-4  | Delete a saved style after confirming                                                      | `routes/(local)/comic/create/test/savedStyles.feature`               | reworded | #660  | v2 deletes a saved style from its card's menu, and the confirmation says comics made in it keep it ("Style picker"). [New words](#req-604-4)                                                                                                                          |
| REQ-604-5  | Cancelling the delete keeps the style                                                      | `routes/(local)/comic/create/test/savedStyles.feature`               | carried  | #660  |                                                                                                                                                                                                                                                                       |
| REQ-185-3  | Unexpected AI failures are reported to Sentry without private data                         | `tests/e2e/aiFailures.feature`                                       | carried  | #661  | Error monitoring is #661.                                                                                                                                                                                                                                             |
| REQ-039    | Core views meet the web vitals budget                                                      | `tests/e2e/webVitals/webVitals.feature`                              | carried  | #662  |                                                                                                                                                                                                                                                                       |
| REQ-383-1  | A robot explores the app and finds no errors                                               | `tests/e2e/explore/explore.feature`                                  | carried  | #662  |                                                                                                                                                                                                                                                                       |

## Reworded scenarios

Each keeps its id. Its issue writes it into the feature file in place of the v1 words.

### REQ-294-2

#627.

```gherkin
@REQ-294-2
Scenario Outline: The header has main navigation
  When I open <page> on a 1024 px wide screen
  Then the header's navigation links "Library" and "Settings", marking "<current>" as the current page
  Examples:
    | page       | current  |
    | my library | Library  |
    | Settings   | Settings |
```

### REQ-330-1

#627. #627 brings it back with the library rows; #635 and #637 add theirs. The raw view is no longer a page.

```gherkin
@REQ-330-1
Scenario Outline: The wide container is 1900 px and shares its edges with the header
  When I open <view> on a <width> px wide screen
  Then <check>
  Examples:
    | view                       | width | check                                                                              |
    | my library                 | 2400  | the main content is 1900 px wide and centred, and the header bar has the same edges |
    | the composer               | 2400  | the main content is 1900 px wide and centred, and the header bar has the same edges |
    | a comic's workspace        | 2400  | the main content is 1900 px wide and centred, and the header bar has the same edges |
    | my library                 | 1280  | the main content fills the window                                                  |
```

### REQ-468-1

#627.

```gherkin
@REQ-468-1
Scenario: The header shows its links with icons
  When I open my library on a wide screen
  Then the header shows "Library" and "Settings" as links, each with an icon a screen reader skips
  And "Library" is marked as the current page and looks different from "Settings"
```

### REQ-033

#628. The HttpApi replaces v1's form actions (proposal, "Scenarios this design rewords").

```gherkin
@REQ-033
Scenario: The API answers only the endpoints the UI calls
  When a client sends a request to each path under "/api"
  Then only the endpoints the UI calls answer
  And every other path gets 404 as JSON
```

### REQ-037

#628. The rows name v1 controls and need screens from later issues. #628 brings it back with the Tab row; #632, #635, #644 and #645 add theirs.

```gherkin
@REQ-037
Scenario Outline: Every control can be operated with the keyboard alone
  Given <setup>
  When <action>
  Then <result>
  Examples:
    | setup                                                         | action                                                                 | result                                       |
    | the app runs                                                  | I press Tab through each view                                          | Tab reached every control, in order          |
    | I saved my OpenAI key                                         | I choose "gpt-6-luna" as the text model with the keyboard              | the text model shows "gpt-6-luna"            |
    | I have no OpenAI key saved                                    | I type an article address and press Enter on "Create comic"            | the new comic opens in the workspace         |
    | I made a comic from the article "https://example.com/article" | I type "KEYBOARD CAPTION" as a new caption on panel 1 and press Enter  | panel 1's last caption is "KEYBOARD CAPTION" |
    | I made a comic from the article "https://example.com/article" | I press Space on "Delete panel" for panel 3 and confirm                | the comic has one panel fewer                |
```

### REQ-030

#632.

```gherkin
@REQ-030
Scenario: Users choose the text and image models
  Given I saved my OpenAI key
  When I save the models "gpt-6-luna" and "gpt-image-2.5-flare" on Settings
  Then the model pickers show "gpt-6-luna" and "gpt-image-2.5-flare", also after a reload
```

### REQ-034

#632. v2 Settings has no "Back" link: the global navigation leads to the Library.

```gherkin
@REQ-034
Scenario: Settings is reachable from the start page
  When I open my library
  And I follow "Settings" in the header
  Then I see a page titled "Settings"
  When I follow "Library" in the header
  Then I see my library
```

### REQ-300-1

#632.

```gherkin
@REQ-300-1
Scenario Outline: Model pickers need a key
  Given <earlier>
  When <action>
  Then <state>
  Examples:
    | earlier                    | action                                                         | state                                                                          |
    | I have no OpenAI key saved | I open Settings in English                                     | the model pickers are replaced by "Add your API key above to choose models." |
    | I saved my OpenAI key      | I open Settings in English                                     | the model pickers show, and Tab reaches them                                  |
    | I have no OpenAI key saved | I save the key "sk-new-key" on Settings, choosing models later | the model pickers show, and Tab reaches them                                  |
```

### REQ-449-5

#632. Moved from #640: it is about the key on Settings.

```gherkin
@REQ-449-5
Scenario Outline: A key OpenAI rejects, or no key, is not shown as a failure
  Given I have no OpenAI key saved
  When I save <key> on Settings
  Then the activity card closes by itself, and "<message>" shows under the key field with no "Try again"
  Examples:
    | key            | message                                                |
    | an invalid key | OpenAI didn't accept this key. Check it and try again. |
    | an empty key   | Enter your OpenAI API key.                             |
```

### REQ-469-2

#632.

```gherkin
@REQ-469-2
Scenario: The chosen models show once I save a key and choose models
  Given I'm on Settings before saving an OpenAI key
  When I save my OpenAI key there and save the models "gpt-6-luna" and "gpt-image-2.5-flare" in the dialog that opens
  Then the model pickers show "gpt-6-luna" and "gpt-image-2.5-flare", without a reload
```

### REQ-480-2

#632.

```gherkin
@REQ-480-2
Scenario: Put off choosing models
  Given I'm on Settings before saving an OpenAI key
  When I save my OpenAI key there
  And I close the models dialog with "Later"
  Then the model pickers show no chosen model yet
```

### REQ-294-3

#633. Moved from #627: the language control is in Settings.

```gherkin
@REQ-294-3
Scenario Outline: Settings switches the language at every width
  When I open Settings on a <width> px wide screen
  Then its "Language" group shows "English" chosen
  When I choose "Svenska" there
  Then Settings is in Swedish at once, and "Svenska" is chosen
  When I choose "English" there
  Then Settings is in English
  Examples:
    | width |
    | 1024  |
    | 320   |
```

### REQ-419-1

#633. The proposal moves the Theme menu to Settings ("Scenarios this design rewords").

```gherkin
@REQ-419-1
Scenario: Choose a theme in Settings
  Given my system asks for a light colour scheme
  And I open Settings
  When I choose "Dark" in the "Appearance" group
  Then the page turns dark right away
  And focus stays on "Dark"
```

### REQ-419-2

#633.

```gherkin
@REQ-419-2
Scenario: Light wins over a dark system
  Given my system asks for a dark colour scheme
  When I choose "Light" in the "Appearance" group in Settings
  Then the page is light
```

### REQ-419-3

#633.

```gherkin
@REQ-419-3
Scenario: My choice is remembered with no flash
  Given my system asks for a light colour scheme
  And I chose "Dark" in the "Appearance" group in Settings
  When I come back to the settings page later
  Then it is dark from the first paint, never light first
  And the "Appearance" group shows "Dark" chosen
```

### REQ-419-4

#633.

```gherkin
@REQ-419-4
Scenario: Go back to following my system
  Given my system asks for a light colour scheme
  And I chose "Dark" in the "Appearance" group in Settings
  When I choose "System" there
  Then the page is light again
```

### REQ-419-8

#633.

```gherkin
@REQ-419-8
Scenario: The theme choice works with a keyboard and a screen reader
  Given I open Settings
  When I Tab to the "Appearance" group
  Then I hear a group of three choices "System", "Light" and "Dark", with the current one chosen
  When I press the down arrow
  Then the next choice is chosen and applied at once
```

### REQ-444-2

#635. Moved from #627: the language control is in Settings. Moved from #633: its Given makes a comic.

```gherkin
@REQ-444-2
Scenario: Switching to Swedish on a phone
  Given I made a comic from the article "https://example.com/article"
  And I'm on Settings on a phone
  When I choose "Svenska" in the "Language" group
  Then Settings is in Swedish
  And the comic's workspace is in Swedish when I open it
```

### REQ-444-3

#635. Moved from #627, then from #633.

```gherkin
@REQ-444-3
Scenario: Switching back to English on a phone
  Given I made a comic from the article "https://example.com/article"
  And I'm on Settings in Swedish on a phone
  When I choose "English" in the "Language" group
  Then Settings is in English
  And the comic's workspace is in English when I open it
```

### REQ-479-5

#633. Moved from #631: the theme is chosen in Settings.

```gherkin
@REQ-479-5
Scenario: The status bar follows my theme choice
  Given my system asks for a light colour scheme
  And I open Settings
  When I choose "Dark" in the "Appearance" group
  Then the browser's bar turns the header's navy right away
```

### REQ-289-1

#635, reworded in #789. The panel count always shows in the New comic dialog.

```gherkin
@REQ-289-1
Scenario: A new comic has the number of panels I chose
  When I open the "Create New Comic" page
  Then "Number of panels" shows without opening anything, empty, described by "Let the AI decide (up to 30)"
  When I make a comic with 100 panels from the article "https://example.com/article"
  Then its workspace lists 100 panels
```

### REQ-296-2

#635. v2 asks for a key in the first-run key step when it is needed (#639), so the composer has no key note, Settings link or Cancel.

```gherkin
@REQ-296-2
Scenario: "Create comic" is always in view
  When I open the "Create New Comic" page on a 390 px wide phone, then on a 1280 px wide screen
  Then "Create comic" ends the form, in view without scrolling, while the styles scroll
```

### REQ-296-3

#635. v2 has one source field for a link, a story or both.

```gherkin
@REQ-296-3
Scenario: The source field explains itself
  When I open the "Create New Comic" page
  Then the "Source" field is described by "A link to an article, your own story, or both. A story is 20–10,000 characters."
```

### REQ-306-1

#635. #635 builds the built-in styles; "Custom" and saved styles follow them in #660 (REQ-604-1).

```gherkin
@REQ-306-1
Scenario: The comic style is a choice of cards, with Anime chosen
  When I open the "Create New Comic" page
  Then it has a required "Comic style" choice whose first cards are, in this order: "Anime", "Classic Marvel", "Franco-Belgian", "Manga", "Noir", "Newspaper strip", "Watercolour storybook", "Webtoon", "Pop art", "Ukiyo-e", "Pencil sketch", "Linocut", "Engraving", "Pixel art", "Art nouveau", "Risograph", "Crayon drawing", "Graffiti" and "Stained glass", each with its name and a one-line description
  And "Anime" is chosen, shown by more than colour
  And the arrow keys move the choice, and Tab leaves the cards in one stop
```

### REQ-306-2

#635.

```gherkin
@REQ-306-2
Scenario: The style cards sit at least three per row on a wide screen
  When I open the "Create New Comic" page on a 768 px wide screen, then on a 1280 px wide screen
  Then the comic styles are shown in rows of at least three, each row filling the form's width
```

### REQ-307-1

#635. v2 shows the count only near a limit.

```gherkin
@REQ-307-1
Scenario: The source field counts a long story
  When I open the "Create New Comic" page
  Then the source field shows no character count
  When I paste a story of 9,990 characters
  Then the field shows "9,990 of 10,000", as part of its description and not announced on each change
  And in Swedish it reads "9 990 av 10 000"
  And above 10,000 the count turns red and "Create comic" is still rejected
```

### REQ-344-1

#635.

```gherkin
@REQ-344-1
Scenario: Each built-in style card shows a picture of the style
  When I open the "Create New Comic" page on a 320 px wide screen, then on a 1280 px wide screen
  Then each built-in style's card shows its picture above its name, filling the card's width at 4:3, the same in light and dark
  And the pictures load lazily and a screen reader skips them, so each card's name is only its style's name
```

### REQ-372-1

#635. Moved from #636: the composer builds the field. The proposal says up front that the instructions can't be changed later.

```gherkin
@REQ-372-1
Scenario: New comic has an optional "Instructions for this comic" field with a counter
  When I open the "Create New Comic" page
  Then it shows an optional "Instructions for this comic" field, described by "Sent with every generation for this comic. Can't be changed later."
  And it shows "0 of 500", which follows what I type
```

### REQ-416-1

#635, reworded in #789 and #895. The format is Panels or Pages, each described, and "Landscape only" is no longer offered.

```gherkin
@REQ-416-1
Scenario: New comic asks for the format, Panels or Pages, preset to Panels
  When I open the "Create New Comic" page
  Then it shows a "Format" choice with "Panels" and "Pages"
  And "Panels" is chosen
  And "Panels" is described by "One portrait image per panel, read one after another. Best on phones."
  And "Pages" is described by "Panels on pages, read as pages on wide screens. Two images per panel, so it takes twice as long and costs twice as much."
```

### REQ-470-1

#635. v2 has one source field for a link or a story.

```gherkin
@REQ-470-1
Scenario: The source field shows a readable example in my language
  When I open the "Create New Comic" page in English, then in Swedish, on a 320 px wide screen
  Then the "Source" field's example has the link "https://example.com/article", then "https://example.com/artikel"
  And each example fits the field
```

### REQ-481-1

#635. v2's style grid has two columns on a narrow screen, and the 19 built-in styles come first.

```gherkin
@REQ-481-1
Scenario: The style cards sit two per row on a narrow screen
  When I open the "Create New Comic" page on a 320 px wide screen, then on a 767 px wide screen
  Then the comic styles are shown two per row, in order
  And the page doesn't scroll sideways
```

### REQ-485-1

#635. v2 has no bar with "Cancel" and "Create comic" pinned to the bottom.

```gherkin
@REQ-485-1
Scenario: Tabbing through New comic on a phone keeps each control in view
  When I open the "Create New Comic" page on a 320 px wide screen, then on a 390 px wide screen
  And I Tab from the first control to "Create comic"
  Then each control I reach is fully in view
```

### REQ-506-1

#635.

```gherkin
@REQ-506-1
Scenario: The AI picks the number of panels when I leave it empty
  When I make a comic from the article "https://example.com/article" and leave the number of panels empty
  Then the comic is made, and its workspace lists the panels the AI chose, from 1 to 30
```

### REQ-032

#636. v2 has no global progress bar: quick saves show their state in place, and AI requests in the activity card. #636 brings it back with the models and comic rows; #643 adds the restore row.

```gherkin
@REQ-032
Scenario Outline: Submissions can't be doubled
  Given <setup>
  When I <action>, pressing it twice in a row
  Then it ran once
  Examples:
    | setup                                                | action                           |
    | I saved my OpenAI key                                | save the models on Settings      |
    | I saved my OpenAI key                                | make a comic from an article     |
    | I made a comic whose panel 1 has an image I replaced | restore panel 1's previous image |
```

### REQ-009

#636. The proposal words each provider failure in its own translated sentence ("Error messages"), so the card no longer shows the server's English message: it sits behind "Show details". The rate-limit sentence is unchanged.

```gherkin
@REQ-009
Scenario Outline: A provider failure shows a readable message
  When making a comic from a story fails with <failure>
  Then the activity card says "<message>", never raw JSON or "Internal Error"
  And the server's own words are behind "Show details"
  And I stay on the "Create New Comic" page
  Examples:
    | failure           | message                                           |
    | a rejected key    | OpenAI didn't accept the key                      |
    | a rate limit      | AI provider rate limit reached, try again shortly |
    | an upstream error | OpenAI couldn't answer just now.                  |
```

### REQ-041

#636. v2 has no global loader.

```gherkin
@REQ-041
Scenario Outline: A running submission shows what is running
  Given I saved my OpenAI key
  When I <action> and it is still running after 1 seconds
  Then <shows>
  Examples:
    | action                       | shows                                         |
    | save the models on Settings  | the "Models" group says "Saving settings"     |
    | make a comic from an article | the activity card says "Creating comic"       |
```

### REQ-042

#636. v2 shows the elapsed time in the activity card only.

```gherkin
@REQ-042
Scenario: A running AI request shows the time elapsed
  Given I saved my OpenAI key
  When I make a comic from an article and it is still running after 12 seconds
  Then the activity card shows "0:12"
  When it finishes
  Then the card and its time are gone
```

### REQ-043

#636. The models group ends on "Models saved.", as Settings already says, rather than a bare "Done" that doesn't say what was done.

```gherkin
@REQ-043
Scenario Outline: Screen readers hear the start and the end, not the ticks
  Given I saved my OpenAI key
  When I <action> and it is still running after 5 seconds
  Then "<start>" is announced once, and the ticking time is in no live region
  When it finishes
  Then <end>
  Examples:
    | action                                   | start                                              | end                                             |
    | save the models on Settings              | Saving settings                                    | "Models saved." is announced                             |
    | save the models on Settings and it fails | Saving settings                                    | the error is shown, and "Models saved." is not announced |
    | make a comic from an article             | Creating comic. This can take a couple of minutes. | the new comic opens in the workspace            |
```

### REQ-92-1

#636. The activity card holds the switch. #636 brings it back with the comic row; #640 and #645 add theirs.

```gherkin
@REQ-92-1
Scenario Outline: An AI action offers an opt-in "Notify me when it's done" switch
  Given my browser can show notifications and hasn't been asked yet
  When I start <action>, and it is still running
  Then the activity card offers "Notify me when it's done", and nothing has asked for permission yet
  When I turn it on
  Then the browser asks once, and the switch stays on and can't be turned off
  Examples:
    | action                                           |
    | making a comic                                   |
    | an image for panel 1 of a comic I made           |
    | inserting a panel after panel 1 of a comic I made |
```

### REQ-301-6

#636. Moved from #640: the card has no spinner, and the elapsed time is the progress signal ("The activity card"). Making a comic is the first card a user sees.

```gherkin
@REQ-301-6
Scenario Outline: Reduced motion stills the card
  Given my system asks for <motion> motion
  When I start making a comic from the article "https://example.com/article"
  Then <check>
  Examples:
    | motion  | check                                                    |
    | full    | the card's timer counts up                               |
    | reduced | nothing in the card moves, and its timer still counts up |
```

### REQ-375-1

#636. The AI activity card replaces the progress dialog ("Scenarios this design rewords").

```gherkin
@REQ-375-1
Scenario: Making a comic shows its progress in the dialog's footer
  When I start making a comic from the article "https://example.com/article"
  Then the dialog's footer says "Creating comic", shows the time from 0:00, the note "Stay on this page. Leaving cancels it." and "Cancel generation"
  And what I typed stays in view above it, and can't be changed until it ends
  And no other loading bar or seconds counter shows
  And the new comic opens when it is ready, and the error shows in the footer when making it fails
```

### REQ-375-2

#636. The card doesn't trap focus, so the focus rules are rewritten for it ("Scenarios this design rewords").

```gherkin
@REQ-375-2
Scenario: The footer takes focus without trapping it, and is announced once
  When I start making a comic from the article "https://example.com/article"
  Then focus is on "Cancel generation" in the footer, and Tab can leave it
  And a screen reader hears "Creating comic. This can take a couple of minutes." once, and not the timer
  And when making it fails, focus is on the footer's "Try again"
```

### REQ-375-3

#636.

```gherkin
@REQ-375-3
Scenario: "Cancel generation" stops making the comic
  When I start making a comic from the article "https://example.com/article" and press "Cancel generation"
  Then the card closes, no comic is made, no error shows and the composer keeps what I typed
```

### REQ-447-1

#636. The activity card replaces the dialog. #636 brings it back with the comic and key rows; #640, #645 and #647 add theirs.

```gherkin
@REQ-447-1
Scenario Outline: A failed generation shows the error in the activity card
  Given I made a comic from the article "https://example.com/article"
  When I <start> and it fails
  Then the activity card says "<title>" and shows the error
  And it has "Try again" and "Close", and no timer or "Cancel generation"
  Examples:
    | start                                      | title                       |
    | create another comic                       | Couldn't create the comic   |
    | save the key "sk-new-key" on Settings      | Couldn't check the API key  |
    | generate a new image for panel 1           | Couldn't generate the image |
    | add a panel after panel 1                  | Couldn't add the panel      |
    | fix the first character's crop for panel 1 | Couldn't fix the crop       |
```

### REQ-447-2

#636. #636 brings it back with the comic and key rows; #640, #642, #645, #647 and #648 add theirs.

```gherkin
@REQ-447-2
Scenario Outline: Try again sends the same request again
  Given I made a comic from the article "https://example.com/article"
  When I <start> and it fails the first time
  And I choose "Try again"
  Then the activity card shows the timer from "0:00" and "Cancel generation" again
  And the same <input> is sent again, and when it finishes <result>
  Examples:
    | start                                                                                        | input                  | result                                         |
    | create a comic from the story "A cat on the moon who wants to go home"                      | story                  | the new comic opens                            |
    | save the key "sk-new-key" on Settings                                                        | key                    | I see "Key saved. You can now create a comic." |
    | generate a new image for panel 1                                                             | panel                  | panel 1 shows the new image                    |
    | attach a PNG photo and generate a new image for panel 1 with the instructions "Make it blue" | instructions and photo | panel 1 shows the new image                    |
    | add a panel after panel 1 with the instruction "The cat steals the map"                      | instruction            | panel 2 shows                                  |
    | fix the first character's crop for panel 1                                                   | panel image            | the crop dialog offers "Undo crop fix"         |
    | generate a new cover with the instructions "Make it blue"                                    | instructions           | the new cover shows                            |
```

### REQ-447-3

#636.

```gherkin
@REQ-447-3
Scenario: Close keeps what I typed and leaves no error on the page
  When I create a comic from the article "https://example.com/article" and it fails
  And I choose "Close" in the activity card
  Then the card closes and focus is on "Create comic"
  And the composer still holds "https://example.com/article"
  And the page shows no error
```

### REQ-449-1

#636. The activity card replaces the dialog. #636 brings it back with the key row; #645 and #647 add theirs.

```gherkin
@REQ-449-1
Scenario Outline: Adding a panel, fixing a crop or saving a key shows the activity card
  Given I made a comic from the article "https://example.com/article"
  When I <start> while the AI is still working
  Then an activity card says "<title>", has a timer counting up from 0:00, the note "Usually takes less than a minute. <stay>" and a "Cancel generation" button, and no other loader shows
  Examples:
    | start                                                                   | title            | stay                                    |
    | save the key "sk-new-key" on Settings                                   | Checking API key | Stay on this page.                      |
    | add a panel after panel 1 with the instruction "The cat steals the map" | Adding panel     | Stay in this comic. Leaving cancels it. |
    | fix the first character's crop for panel 1                              | Fixing crop      | Stay in this comic. Leaving cancels it. |
```

### REQ-449-2

#636. #636 brings it back with the key row; #645 and #647 add theirs.

```gherkin
@REQ-449-2
Scenario Outline: Cancel generation aborts the request and changes nothing
  Given I made a comic from the article "https://example.com/article"
  When I <start> while the AI is still working
  And I press "Cancel generation" in the activity card
  Then the card closes, the browser aborted the request and <unchanged>, with no error on the page
  Examples:
    | start                                                                   | unchanged                           |
    | save the key "sk-new-key" on Settings                                   | no key is saved                     |
    | add a panel after panel 1 with the instruction "The cat steals the map" | the comic still has the same panels |
    | fix the first character's crop for panel 1                              | both crops are unchanged            |
```

### REQ-449-4

#636. #636 brings it back with the key row; #647 adds the crop row.

```gherkin
@REQ-449-4
Scenario Outline: Close after a failed crop fix or key check gives focus back
  Given I made a comic from the article "https://example.com/article"
  When I <start> and it fails
  And I choose "Close" in the activity card
  Then the card closes, focus is back on "<button>" and <kept>
  And the page shows no error
  Examples:
    | start                                      | button   | kept                                   |
    | save the key "sk-new-key" on Settings      | Save key | the key field still holds "sk-new-key" |
    | fix the first character's crop for panel 1 | Fix crop | both crops are unchanged               |
```

### REQ-010

#637. v2's workspace shows the panels in the storyboard. #637 brings it back with the rows that need no panel images; #640 adds the complete comic. The composer always makes a cover, so the row without one is now "a comic without panel images".

```gherkin
@REQ-010
Scenario Outline: The workspace shows the comic and its panels
  Given I made <comic> from the article "https://example.com/article"
  When I open its comic page
  Then it shows the comic's title, its cover if it has one, and every panel in the storyboard with its image if it has one
  And selecting a panel shows it on the stage, with its captions and dialogue in the inspector
  Examples:
    | comic                        |
    | a comic without panel images |
    | a one-panel comic            |
    | a complete comic             |
```

### REQ-298-2

#637. v2 has "Previous" and "Next" on the stage, not at the ends of a panel list. #637 brings it back with the wide rows; #650 adds the phone rows.

```gherkin
@REQ-298-2
Scenario Outline: The stage moves to the previous and next panel
  Given I made a comic from the article "https://example.com/article"
  When I open its <which> panel on a <width> px wide screen
  Then <check>
  Examples:
    | which  | width | check                                                                |
    | second | 1280  | "Next" opens panel 3, then "Previous" opens panel 2 and then panel 1 |
    | first  | 1280  | "Previous" is shown and marked disabled, and "Next" works            |
    | last   | 1280  | "Next" is shown and marked disabled, and "Previous" works            |
    | first  | 320   | "Previous" is shown and marked disabled, and "Next" works            |
    | last   | 320   | "Next" is shown and marked disabled, and "Previous" works            |
```

### REQ-298-3

#637. The proposal puts "Read" in the workspace top bar ("Scenarios this design rewords", REQ-87-1). #650 adds the phone row.

```gherkin
@REQ-298-3
Scenario Outline: The workspace links to the reader
  Given I made a comic from the article "https://example.com/article"
  When I open its second panel on a <width> px wide screen
  And I follow "Read" in the top bar
  Then the comic's Reader opens
  Examples:
    | width |
    | 1280  |
    | 320   |
```

### REQ-398-6

#637. v2 ships no example comics, and drops a stored one the visitor never changed (REQ-326-2), so only one they changed can be renamed (#638).

```gherkin
@REQ-398-6
Scenario: Rename an example comic I changed on an earlier visit
  Given my browser stores the three bundled example comics from an earlier visit, one renamed "The keepers"
  When I open it and change its title to "Moon landing"
  Then the comic page shows the title "Moon landing"
```

### REQ-001

#638.

```gherkin
@REQ-001
Scenario: My library lists every comic and leads to a new one
  Given I made a comic from the article "https://example.com/article"
  When I open my library
  Then it lists my comic
  And its tile's "Read" action opens the comic in the Reader, and its "Edit" action opens it in the workspace
  And it has a "New comic" button that opens the composer
```

### REQ-225-5

#638. v2's Delete is in the tile's menu.

```gherkin
@REQ-225-5
Scenario: Deleting a comic moves focus to the next comic, and the last one to the heading
  Given I made two comics from the article "https://example.com/article"
  When I delete the first comic in my library
  Then focus is on the menu button of the comic that is left
  When I delete the first comic in my library
  Then focus is on the "Your comics" heading
```

### REQ-235-1

#638.

```gherkin
@REQ-235-1
Scenario: A tile shows the comic's cover, title and actions
  Given I made a comic from the article "https://example.com/article"
  When I open my library
  Then its tile shows its cover, its title and its style and panel count, none of them a link
  And a screen reader skips the cover
  And the tile's "Read <title>" and "Edit <title>" actions open the Reader and the workspace
  And the tile has a menu button named for the comic, whose menu offers "Delete"
```

### REQ-454-1

#638.

```gherkin
@REQ-454-1
Scenario: Deleting asks first, and Cancel keeps the comic
  Given I made a comic from the article "https://example.com/article"
  When I choose "Delete" from its tile's menu in my library
  Then a dialog names the comic, says its images are deleted too, and offers "Cancel" and "Delete comic"
  When I choose "Cancel"
  Then the dialog closes, focus is back on the tile's menu button and my library still shows it
```

### REQ-234-1

#639. v2's first run offers two equal paths, not a key form ("First run and settings").

```gherkin
@REQ-234-1
Scenario: A new visitor is welcomed with two ways to start
  Given I have never used the app
  When I open my library
  Then the welcome section offers "Make a comic with AI" and "Write one yourself", with equal weight
  And neither opens Settings
```

### REQ-234-3

#639. Moved from #632: v2's first run leads to the composer, not to a link.

```gherkin
@REQ-234-3
Scenario Outline: A key can be saved in the first-run key step
  Given I have never used the app
  When I choose "Make a comic with AI" in my empty library, save the key "<key>" and close any dialog that opens
  Then <result>
  Examples:
    | key            | result                                                                                                        |
    | sk-new-key     | the models dialog had opened, and the composer opens with focus in the source field                          |
    | an invalid key | no dialog had opened, and the key step says "OpenAI didn't accept this key. Check it and try again." under its key field |
```

### REQ-92-4

#640. Moved from #636: the activity card replaces both dialogs. #640 brings it back with the panel image rows; #645 adds the insert rows.

```gherkin
@REQ-92-4
Scenario Outline: Denied or missing notifications change nothing else
  Given <browser>
  When I start <action> of a comic I made, and it is still running
  Then the activity card shows <shows>, and nothing has asked for permission
  Examples:
    | browser                              | action                          | shows                                                     |
    | my browser has blocked notifications | an image for panel 1            | "Notifications are blocked in your browser" and no switch |
    | my browser can't show notifications  | an image for panel 1            | neither a switch nor a note                               |
    | my browser has blocked notifications | inserting a panel after panel 1 | "Notifications are blocked in your browser" and no switch |
    | my browser can't show notifications  | inserting a panel after panel 1 | neither a switch nor a note                               |
```

### REQ-301-1

#640. The activity card on the stage replaces the dialog. #640 brings it back with the "Portrait only" row; #641 adds the others.

```gherkin
@REQ-301-1
Scenario Outline: Making a panel image shows a card that says what is being made
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has a "<made as>" image and the comic is now "<now>"
  When I open panel 1 and press "<button>" while the AI is still working
  Then an activity card on the stage names panel 1, its title and the "<variants>" being made
  And it has a timer counting up from 0:00, the note "Stay in this comic. Leaving cancels it." and a "Cancel generation" button, and no other loader shows
  Examples:
    | made as                | now                    | button                 | variants               |
    | Portrait only          | Portrait only          | Generate new image     | portrait               |
    | Portrait and landscape | Portrait and landscape | Generate new image     | portrait and landscape |
    | Portrait only          | Portrait and landscape | Create landscape image | landscape              |
    | Landscape only         | Portrait and landscape | Create portrait image  | portrait               |
```

### REQ-301-2

#640. The card doesn't trap focus ("Scenarios this design rewords"). Focus goes to the result, as the proposal's "Accessibility" says.

```gherkin
@REQ-301-2
Scenario Outline: The card takes focus without trapping it, and focus goes to the new image
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has <image>
  When I open panel 1 and press "<button>" while the AI holds its answer
  Then focus is on "Cancel generation" in the card, and Tab can leave the card
  When the AI answers
  Then the card gives way to the new image with no error, and focus is on the new image
  Examples:
    | image    | button             |
    | an image | Generate new image |
    | no image | Add Image          |
```

### REQ-301-3

#640.

```gherkin
@REQ-301-3
Scenario: Cancel generation aborts the request and keeps the panel as it was
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has an image
  When I open panel 1 and press "Generate new image" while the AI is still working
  And I press "Cancel generation" in the activity card
  Then the card closes and the browser aborted the request
  And panel 1 is as it was, with no error and nothing to restore, also after a reload
```

### REQ-301-4

#640. The proposal keeps a request running while the user moves around the comic, and cancels it when they leave the comic ("Scenarios this design rewords").

```gherkin
@REQ-301-4
Scenario: Leaving the comic aborts the generation, and moving between panels doesn't
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has an image
  When I open panel 1 and press "Generate new image" while the AI is still working
  And I move to panel 2
  Then the request is still running, and the storyboard marks panel 1 as being drawn
  When I go to my library
  Then my library opens with no prompt, and the browser aborted the request
  And panel 1 is as it was, with no error and nothing to restore, also after a reload
```

### REQ-301-5

#640.

```gherkin
@REQ-301-5
Scenario: Screen readers hear one announcement, not the timer
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has an image
  When I open panel 1 and press "Generate new image" while the AI is still working
  Then "Generating image. This can take a couple of minutes." is in a live region once, and the timer ticks outside any live region
```

### REQ-323-6

#640. Moved from #637: it needs a panel image. v2 has no dialogue avatars of fixed sizes. #650 adds the phone row.

```gherkin
@REQ-323-6
Scenario Outline: Controls in the workspace are at least 24 px tall
  Given I made a comic from the article "https://example.com/article"
  And I generated an image for panel 1
  When I open its first panel on a <width> px wide screen
  Then every visible button and link outside the site header is at least 24 px tall
  Examples:
    | width |
    | 1280  |
    | 320   |
```

### REQ-447-4

#640. Moved from #636: it makes a panel image. The card has no Escape key of its own, so Close is the way out.

```gherkin
@REQ-447-4
Scenario: Close gives the panel back once the card shows an error
  Given I made a comic from the article "https://example.com/article"
  When I generate a new image for panel 1 and it fails
  And I choose "Close" in the activity card
  Then the card closes, focus is on "Generate new image" and the panel keeps its image
```

### REQ-447-5

#640. Moved from #636: it makes a panel image.

```gherkin
@REQ-447-5
Scenario: The error is announced and takes focus
  Given I made a comic from the article "https://example.com/article"
  When I generate a new image for panel 1 and it fails
  Then focus is on "Try again" in the activity card, and a screen reader hears "Couldn't generate the image" and the error once
```

### REQ-447-6

#640. Moved from #636: it makes a panel image.

```gherkin
@REQ-447-6
Scenario: An unusable AI response shows a friendly message and details in the card
  Given I made a comic from the article "https://example.com/article"
  When I generate a new image for panel 1 and the AI returns no image
  Then the activity card shows "The AI didn't return an image. Try again." and a collapsed "Show details" with the technical message
```

### REQ-468-4

#640. Moved from #627: v2 has no disabled "Save models" button (Settings shows "Add your API key above to choose models." in place of the pickers). A disabled Generate while a request runs is the case left.

```gherkin
@REQ-468-4
Scenario: A disabled button keeps the default cursor
  Given I made a comic from the article "https://example.com/article"
  And panel 1's image is being made
  When I move to panel 2
  Then its "Add Image" button is disabled, says why, and shows the default cursor
```

### REQ-006

#641. Moved from #635: v2 shows the format in Comic details, which #641 opens with the image format. Reworded in #895: a new comic is Panels. Reworded in #1075: the cover is drawn by hand after the comic opens.

```gherkin
@REQ-006
Scenario: A new comic is Panels and its cover is drawn as a portrait only
  When I make a comic from the article "https://example.com/article" without changing the format
  And I select its cover and press "Draw"
  Then its Cover and settings show the image format "Portrait only"
  And its cover has a portrait image and no landscape image
```

### REQ-103-1

#641. Moved from #637: #641 adds the image format to Comic details.

```gherkin
@REQ-103-1
Scenario: The image format is a Comic details choice I can change at any time
  Given I made a comic from the article "https://example.com/article"
  When I open its Comic details
  Then it offers "Image format": "Portrait and landscape", "Portrait only" or "Landscape only"
  When I save "Landscape only" as its image format and reload the page
  Then its image format is "Landscape only"
  When I save "Portrait only" as its image format and reload the page
  Then its image format is "Portrait only"
```

### REQ-103-4

#641. v2 shows the variants as tabs on the stage, only when the format asks for both ("Panel stage").

```gherkin
@REQ-103-4
Scenario Outline: The stage shows each stored variant of the panel image
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has a "<format>" image and the comic is now "<format>"
  When I open panel 1
  Then <check>
  Examples:
    | format                 | check                                                       |
    | Portrait and landscape | the stage has the tabs "Portrait" and "Landscape"           |
    | Portrait only          | the stage shows the portrait image, with no variant tabs    |
    | Landscape only         | the stage shows the landscape image, with no variant tabs   |
```

### REQ-279-1

#641. v2 offers a missing variant on its own tab. With one format there are no tabs, so v1's switch rows go.

```gherkin
@REQ-279-1
Scenario Outline: The stage offers to create a missing image variant
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has <image> and the comic is now "Portrait and landscape"
  When I open panel 1 <and>
  Then <result>
  Examples:
    | image                            | and                                                    | result                                                                |
    | a "Portrait only" image          | , choose the "Landscape" tab and create the landscape image | both images show, and the portrait image is the same file as before |
    | a "Landscape only" image         | , choose the "Portrait" tab and create the portrait image   | both images show, and the landscape image is the same file as before |
    | a "Portrait only" image          | , choose the "Landscape" tab and create the landscape image, which fails | the generation fails, and the panel image and its files are unchanged |
    | a "Portrait and landscape" image | and look at both tabs                                  | no "Create … image" button is offered                                 |
    | no image                         | and look at the stage                                  | no "Create … image" button is offered                                 |
```

### REQ-279-2

#641. v2 names the action "Remove this version".

```gherkin
@REQ-279-2
Scenario Outline: Either variant of a panel image can be removed alone
  Given I made a comic from the article "https://example.com/article"
  And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
  When I open panel 1, choose the "<Removed>" tab and press "Remove this version"
  Then only the <kept> image is left, the <removed> file is deleted, and nothing is offered to restore
  Examples:
    | Removed   | removed   | kept      |
    | Landscape | landscape | portrait  |
    | Portrait  | portrait  | landscape |
```

### REQ-416-2

#641. Moved from #635. Reworded in #895: the composer offers Panels and Pages, not "Landscape only".

```gherkin
@REQ-416-2
Scenario: A Pages comic's cover is drawn as a portrait and a landscape
  When I make a comic from the article "https://example.com/article" in the format "Pages"
  And I select its cover and press "Draw"
  Then its Cover and settings show the image format "Portrait and landscape"
  And its cover has a portrait and a landscape image
```

### REQ-416-3

#641. Moved from #635: v2 ships no example comics. A v1 comic with no image format is the case left.

```gherkin
@REQ-416-3
Scenario: Comics saved before image formats keep "Portrait and landscape"
  Given my browser stores a comic saved before comics had an image format
  When I open it
  Then its Comic details show the image format "Portrait and landscape"
```

### REQ-584-1

#642. v2 shows the variant as a tab only when the format asks for both, so the check names the variant instead of a caption.

```gherkin
@REQ-584-1
Scenario Outline: An uploaded image fills the shape it has
  Given I made a comic from the article "https://example.com/article"
  When I open panel 1 and upload a <width> by <height> PNG image
  Then panel 1 shows my image as its <variant> image, described by the panel's scene, also after a reload
  Examples:
    | width | height | variant   |
    | 300   | 400    | portrait  |
    | 400   | 300    | landscape |
    | 400   | 400    | landscape |
```

### REQ-017

#643. v2 offers Generate and Upload equally on a panel with no image ("Panel stage").

```gherkin
@REQ-017
Scenario: A panel image can be removed
  Given I made a comic from the article "https://example.com/article"
  And I generated an image for panel 1
  When I remove the image of panel 1
  Then panel 1 has no image and offers "Add Image" and "Upload"
```

### REQ-048

#643. v2 names the action "Restore previous" everywhere (design principle 4).

```gherkin
@REQ-048
Scenario: A replaced panel image can be restored, one step back
  Given I made a comic from the article "https://example.com/article"
  And I generated an image for panel 1
  When I open panel 1
  Then it offers no "Restore previous"
  When I replace its image and reload the page
  Then it offers "Restore previous"
  When I replace its image again and restore the previous image
  Then the image from before the last replacement is back with both its variants, and nothing is left to restore
  And the files of the other two images are deleted
```

### REQ-584-2

#643. Moved from #642: it restores. v2 names the action "Restore previous" everywhere (design principle 4).

```gherkin
@REQ-584-2
Scenario: An uploaded image replaces the panel's image and the old one can be restored
  Given I made a comic from the article "https://example.com/article"
  And I generated an image for panel 1
  When I open panel 1 and upload a PNG image
  Then panel 1 shows my image and offers "Restore previous"
  When I restore the previous image
  Then the generated image is back, and the file of my image is deleted
```

### REQ-225-3

#644. v2's inspector heads the lines "Dialogue".

```gherkin
@REQ-225-3
Scenario: Deleting a line of dialogue moves focus to the next line, and the only one to the heading
  Given I made a comic from the article "https://example.com/article"
  When I delete dialogue line 1 of panel 2
  Then focus is on the Delete button of dialogue line 1
  When I delete dialogue line 1 of panel 2
  Then focus is on the Dialogue heading
```

### REQ-495-1

#644. Moved from #635: v2 shows the setting as chips in the inspector.

```gherkin
@REQ-495-1
Scenario: A panel's setting shows its time of day and season as words
  Given I made a comic from the article "https://example.com/article"
  When I open its first panel
  Then its setting chips include "Morning" and "Spring", named "Time of day" and "Season"
```

### REQ-495-2

#644. Moved from #635.

```gherkin
@REQ-495-2
Scenario: A panel's setting shows its time of day and season in Swedish
  Given I made a comic from the article "https://example.com/article"
  And I chose Swedish
  When I open its first panel
  Then its setting chips include "Morgon" and "Vår", named "Tid på dygnet" and "Årstid"
```

### REQ-225-4

#645. v2 deletes a panel from the inspector, so focus goes to the panel that took its place.

```gherkin
@REQ-225-4
Scenario: Deleting a panel moves focus to the panel that took its place
  Given I made a comic from the article "https://example.com/article"
  When I delete panel 1 and confirm
  Then panel 1 is the one that was panel 2, and focus is on its thumbnail in the storyboard
```

### REQ-238-2

#645. Moved from #637: it adds panels. v2's storyboard is a column beside the stage, not a row above it. #645 brings it back with the wide row; #650 adds the phone rows.

```gherkin
@REQ-238-2
Scenario Outline: The storyboard keeps the current panel in view
  Given I made a comic from the article "https://example.com/article"
  And I added panels until it has 16
  When I open its <which> panel on a <width> px wide screen
  Then the page does not scroll sideways
  And <check>
  Examples:
    | which | width | check                                                                                          |
    | last  | 1280  | its thumbnail in the storyboard is in view and is the only one marked as the current panel   |
    | last  | 320   | on the "Pages" tab, its thumbnail is in view and is the only one marked as the current panel |
```

### REQ-323-2

#645. Moved from #637: v2 adds panels from the storyboard.

```gherkin
@REQ-323-2
Scenario: Add-panel buttons are icon buttons in the storyboard
  Given I made a comic from the article "https://example.com/article"
  When I open its first panel on a 1280 px wide screen
  Then the page's only add-panel buttons are icons in the storyboard, one before panel 1 and one after each panel, each named by a tooltip
```

### REQ-323-5

#645. Moved from #637: v2 deletes a panel from the inspector, with a confirmation.

```gherkin
@REQ-323-5
Scenario Outline: A panel can be deleted from the inspector
  Given I made <comic> from the article "https://example.com/article"
  And I generated an image for panel <number>
  When I press "Delete panel" in the inspector for panel <number> and confirm
  Then <opens> is on the stage, and the comic no longer has that panel or its image files
  Examples:
    | comic             | number | opens               |
    | a comic           | 2      | panel 1             |
    | a comic           | 1      | the new first panel |
    | a one-panel comic | 1      | the cover           |
```

### REQ-445-7

#645. v2 shows the panels in the storyboard.

```gherkin
@REQ-445-7
Scenario: A comic without panels gets its first panel through the popup
  Given I made a comic from the article "https://example.com/article"
  And I deleted all its panels
  When I press "Add panel" in the storyboard and add it with the instruction "The cat steals the map"
  Then the new panel shows in the storyboard
  And the AI is told "The cat steals the map" for the new panel
```

### REQ-449-3

#645. Moved from #640: it adds a panel.

```gherkin
@REQ-449-3
Scenario: Close after a failed panel reopens the popup with my instruction
  Given I made a comic from the article "https://example.com/article"
  When I add a panel after panel 1 with the instruction "The cat steals the map" and it fails
  And I choose "Close" in the activity card
  Then the "Add panel after panel 1" popup is open again with "The cat steals the map" in its field, and focus is in that field
  And the comic still has the same panels and the page shows no error
```

### REQ-472-3

#646. v2 marks a crop that was never stored with a dashed border and "Preview" ("Cast").

```gherkin
@REQ-472-3
Scenario: A panel without a stored crop shows a preview
  Given my browser stores an example comic from an earlier visit whose crops were never made
  When I open the comic page at 1280 px
  Then each character's crop for such a panel has a dashed border and the label "Preview"
```

### REQ-100-1

#647. v2 shows each reference as a chip, off until the user chooses a crop.

```gherkin
@REQ-100-1
Scenario: Generate offers character references from other panels
  Given I made a comic from the article "https://example.com/article"
  When I open panel 2 and open Generate
  Then it offers no character references
  Given I generated an image for panel 1
  When I open panel 2 and open Generate
  Then a character who speaks in panel 2 has a reference chip, off, whose menu offers its head crop from panel 1
  When I open panel 1 and open Generate
  Then it offers no character references
  When I delete panel 1
  And I open the panel that was panel 2 and open Generate
  Then it offers no character references
```

### REQ-323-4

#647. Moved from #637: v2 shows references as chips in the Generate drawer.

```gherkin
@REQ-323-4
Scenario Outline: Character references are chips with a choice of crop
  Given I made a comic from the article "https://example.com/article"
  And its first and second panels have an image
  When I open panel 3 and open Generate
  Then <check>
  Examples:
    | check                                                                                                                      |
    | the character who speaks in panels 1, 2 and 3 has one reference chip, off, whose menu offers its crops from panels 1 and 2 |
    | choosing one of those crops shows it on the chip, and choosing "No reference" turns the chip off again                    |
    | adding the image with one of that character's crops chosen sends only that reference                                     |
```

### REQ-439-1

#647. v2 offers references as chips, each with a menu of crops.

```gherkin
@REQ-439-1
Scenario: A silent character in the panel's image can be chosen as a reference
  Given I made a comic from the article "https://example.com/article"
  And I generated images for panels 1 and 2
  When I open panel 2 and open Generate
  Then a character who is in its image but doesn't speak in it has a reference chip, whose menu offers its crop from panel 1
```

### REQ-439-3

#647.

```gherkin
@REQ-439-3
Scenario: Silent and speaking characters are listed in the comic's character order
  Given I made a comic from the article "https://example.com/article"
  And I generated images for panels 1 and 2
  When I open panel 2 and open Generate
  Then the reference chips follow the order of the comic's characters, whether or not they speak
```

### REQ-497-1

#647. v2 names the action "Not this character", and its confirmation repeats it ("Undo model").

```gherkin
@REQ-497-1
Scenario: Saying a crop is not the character asks first
  Given I made a comic from the article "https://example.com/article"
  And its first two panels have an image
  When I open the comic page at 1280 px and activate the first character's thumbnail for panel 1
  And I press "Not this character" and then "Cancel"
  Then the dialog still shows the crop and the card still says "Appears in 2 panels"
```

### REQ-497-2

#647.

```gherkin
@REQ-497-2
Scenario: Removing a wrong mark removes that panel from the character's card
  Given I made a comic from the article "https://example.com/article"
  And its first two panels have an image
  When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
  Then the dialog closes and the character's card says "Appears in 1 panel" with only the thumbnail for panel 2
  And the change is still there after I reload the page
```

### REQ-497-3

#647.

```gherkin
@REQ-497-3
Scenario: Removing the last mark leaves the card empty
  Given I made a comic from the article "https://example.com/article"
  And only its first panel has an image
  When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
  Then the character's card says "No images yet"
```

### REQ-497-4

#647.

```gherkin
@REQ-497-4
Scenario: A removed mark no longer shows next to the character's lines
  Given I made a comic from the article "https://example.com/article"
  And its first two panels have an image
  When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
  And I open panel 1
  Then the character's lines in that panel show no head image
```

### REQ-497-5

#647.

```gherkin
@REQ-497-5
Scenario: A removed mark is no longer offered as a reference
  Given I made a comic from the article "https://example.com/article"
  And its first two panels have an image
  When I say the first character's crop in panel 1 is not them and confirm with "Not this character"
  And I open panel 3 and open Generate
  Then the first character's reference chip offers the crop from panel 2 but not panel 1
```

### REQ-235-2

#648. Moved from #638: it needs a removed cover.

```gherkin
@REQ-235-2
Scenario: A comic without a cover shows its title in a plain frame
  Given I made a comic from the article "https://example.com/article"
  And I removed its cover
  When I open my library
  Then its tile shows the comic's title in a plain frame the shape of a cover, with no picture
```

### REQ-280-1

#648. v2 shows cover variants as tabs, like a panel image ("Cover").

```gherkin
@REQ-280-1
Scenario Outline: The cover shows, creates and removes its variants
  Given I made a comic from the article "https://example.com/article"
  And I removed its landscape cover
  When I open its cover and <action>
  Then <result>
  Examples:
    | action                                                             | result                                                                                                      |
    | look at it                                                         | the "Portrait" tab shows the portrait cover, and the "Landscape" tab offers only "Create landscape cover"   |
    | create the landscape cover                                         | both tabs show a cover, the portrait one is the same file as before, and no create button is left          |
    | create the landscape cover and remove the portrait version         | only the landscape cover is left, the portrait file is deleted, and "Delete Cover" applies                 |
    | create the landscape cover after the portrait cover's file is gone | no landscape cover is made, and the page shows no error                                                     |
    | open it again after the portrait cover's file is gone              | the cover opens without an error                                                                            |
```

### REQ-414-1

#648. The activity card on the cover replaces the dialog.

```gherkin
@REQ-414-1
Scenario: Adding a cover shows the activity card
  Given I made a comic from the article "https://example.com/article"
  And I removed its cover
  When I add a cover
  Then an activity card on the cover says "Generating cover", "portrait and landscape", with a timer from "0:00" and a "Cancel generation" button
  And no other loading bar or seconds counter shows
```

### REQ-414-2

#648.

```gherkin
@REQ-414-2
Scenario: Creating a missing cover variant names that variant
  Given I made a comic from the article "https://example.com/article"
  And I removed its landscape cover
  When I create the landscape cover
  Then the activity card on the cover says "Generating cover" and "landscape"
```

### REQ-414-3

#648. Focus goes to the result after an AI request (proposal, "Accessibility").

```gherkin
@REQ-414-3
Scenario: The new cover shows when it is ready
  Given I made a comic from the article "https://example.com/article"
  And I removed its cover
  When I add a cover and it finishes
  Then the card gives way to the cover, and focus is on the new cover
```

### REQ-414-4

#648.

```gherkin
@REQ-414-4
Scenario: A failed cover shows the error
  Given I made a comic from the article "https://example.com/article"
  And I removed its cover
  When I add a cover and it fails
  Then the activity card says "Couldn't generate the cover" and shows the error
  When I choose "Close"
  Then the card closes, focus is back on "Add Cover" and the comic still has no cover
```

### REQ-414-5

#648.

```gherkin
@REQ-414-5
Scenario: Cancel generation keeps the comic without a cover
  Given I made a comic from the article "https://example.com/article"
  And I removed its cover
  When I add a cover and cancel the generation
  Then the card closes, no error shows and the comic still has no cover, also after a reload
```

### REQ-414-7

#648. The card doesn't trap focus ("Scenarios this design rewords").

```gherkin
@REQ-414-7
Scenario: The card takes focus without trapping it, and is announced once
  Given I made a comic from the article "https://example.com/article"
  And I removed its cover
  When I add a cover
  Then focus is on "Cancel generation" in the card, Tab can leave the card, and a screen reader hears "Generating cover. This can take a couple of minutes." once
```

### REQ-027

#649. Moved from #627: the raw data is in Comic details.

```gherkin
@REQ-027
Scenario Outline: Comic details show the raw comic data
  When <making>
  And I open "View raw data" in its Comic details
  Then it shows the comic's id, title and story as JSON, <source>
  Examples:
    | making                                                                    | source         |
    | I make a comic from a story                                               | and no source  |
    | I make a comic from the article "https://example.com/article" and a story | and its source |
```

### REQ-105-1

#649. Moved from #636: the source and story are in Comic details.

```gherkin
@REQ-105-1
Scenario: A comic keeps and shows the story it was made from
  When I make a comic from a story
  And I reload its workspace
  Then its Comic details show the story and no source link
  When I make a comic from the article "https://example.com/article" and a story
  Then its Comic details show the link and the story
```

### REQ-297-1

#649. Moved from #637: the counts are in Comic details ("Comic details and box looks").

```gherkin
@REQ-297-1
Scenario Outline: Comic details show the panel and character counts
  Given I made a comic with <panels> panels from the article "<article>"
  When I open its Comic details
  Then they say "<meta>"
  Examples:
    | panels | article                                              | meta                    |
    | 3      | https://example.com/article                          | 3 panels · 3 characters |
    | 1      | https://example.com/article/mock-error:one-character | 1 panel · 1 character   |
    | 1      | https://example.com/article/mock-error:no-characters | 1 panel                 |
```

### REQ-372-4

#649. Moved from #636. The proposal moves the instructions to the Comic details sheet ("Scenarios this design rewords").

```gherkin
@REQ-372-4
Scenario: Comic details show the instructions read-only
  When I make a comic with the instructions "Make it funny"
  Then its Comic details show "Instructions" "Make it funny" with a lock, not as a field I can edit
  And a comic made without instructions shows no "Instructions" there
```

### REQ-498-1

#649. v2's box looks are in Comic details.

```gherkin
@REQ-498-1
Scenario: A new comic starts with its style's look
  Given I made a comic with 1 panel in the "Noir" style from the article "https://example.com/article"
  When I open its Comic details
  Then they show "Noir" as the look of captions and of speech bubbles
```

### REQ-498-4

#649.

```gherkin
@REQ-498-4
Scenario: The chosen look is kept after a reload
  Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
  When I choose the "Noir" look for captions in Comic details and save it
  And I reload the page
  Then Comic details show "Noir" as the look of captions and "Manga" as the look of speech bubbles
```

### REQ-540-6

#649.

```gherkin
@REQ-540-6
Scenario: A colour code that isn't a colour is refused
  Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
  When I give the captions my own colour "pink" in Comic details and save it
  Then I see "Enter a colour code like #FFB3C6." next to the caption colour
```

### REQ-479-7

#650. Moved from #631: v2 has no "Prev" and "Next" bar at the bottom of a panel.

```gherkin
@REQ-479-7
Scenario: Nothing hides under the home bar
  Given I installed Tusch on a phone with a home bar
  When I open a panel of a comic I made and the composer
  Then every control at the bottom of the screen stays clear of the home bar
```

### REQ-479-8

#650. Moved from #631: v2 has no phone menu; the Generate sheet is its bottom sheet.

```gherkin
@REQ-479-8
Scenario: Sheets and dialogs stay clear of the notch and the home bar
  Given I installed Tusch on a phone with a notch and a home bar
  When I open the Generate sheet on a panel and the "Delete panel" confirmation
  Then all their content and buttons stay clear of both
```

### REQ-539-3

#650. Moved from #627: v2's narrow workspace has tabs, not a panel bar.

```gherkin
@REQ-539-3
Scenario: The workspace tabs stick below the header on a phone
  Given I made a comic from the article "https://example.com/article"
  When I open its first panel on a phone and scroll down
  Then the "Pages", "Panel" and "Cast" tabs stay just below the header, not hidden behind it
```

### REQ-603-1

#650. Moved from #631: the Generate sheet is the bar at the bottom in v2.

```gherkin
@REQ-603-1
Scenario: The Generate sheet reaches the bottom of the screen
  Given I installed Tusch on a phone with a home bar
  And I made a comic from the article "https://example.com/article"
  When I open Generate on its second panel, upright and on its side, and scroll so content passes under the sheet
  Then the sheet's background fills the screen down to its bottom edge, with no page content showing below it
  And its buttons stay clear of the home bar
```

### REQ-044

#651. Moved from #633: it opens the workspace and the Reader. The theme is chosen in Settings.

```gherkin
@REQ-044
Scenario: Every page follows my system's colour scheme until I choose one
  Given I made a comic from the article "https://example.com/article"
  And I have never chosen a theme
  When I open my library, the comic's workspace and the Reader with a light and then a dark colour scheme on my system
  Then each page is light, then dark, without a reload
  And the "Appearance" group in Settings shows "System" chosen
```

### REQ-419-5

#651. Moved from #633: it needs the Reader.

```gherkin
@REQ-419-5
Scenario: The reader follows my choice
  Given I made a comic from the article "https://example.com/article"
  And my system asks for a dark colour scheme
  And I chose "Light" in the "Appearance" group in Settings
  When I read it
  Then the reader is light
```

### REQ-498-2

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-498-2
Scenario: I give the captions another style's look
  Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
  When I choose the "Noir" look for captions in Comic details and save it
  And I read the comic on a landscape screen
  Then its captions are dark boxes with light text and no border
  And its speech bubbles are white ovals with a thick border
```

### REQ-498-3

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-498-3
Scenario: I give the speech bubbles another style's look
  Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
  When I choose the "Pop art" look for speech bubbles in Comic details and save it
  And I read the comic on a landscape screen
  Then its speech bubbles are white ovals, thick border, bold capitals
  And its captions are white square boxes with a thin border
```

### REQ-498-5

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-498-5
Scenario: The title box follows the chosen caption look
  Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
  When I choose the "Noir" look for captions in Comic details and save it
  And I read the comic on a landscape screen
  Then the title is a light box with dark text
```

### REQ-540-1

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-540-1
Scenario: I give the captions my own light colour
  Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
  When I give the captions my own colour "#FFB3C6" in Comic details and save it
  And I read the comic on a landscape screen
  Then its captions are "#FFB3C6" square boxes with black text and a thick border
```

### REQ-540-2

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-540-2
Scenario: I give the speech bubbles my own dark colour
  Given I made a comic with 1 panel in the "Anime" style from the article "https://example.com/article"
  When I give the speech bubbles my own colour "#1E3A8A" in Comic details and save it
  And I read the comic on a landscape screen
  Then its speech bubbles are "#1E3A8A" ovals with white text and a thin border
```

### REQ-540-3

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-540-3
Scenario: My own colour stays the same in dark mode
  Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
  When I give the captions my own colour "#FFB3C6" in Comic details and save it
  And I read the comic on a landscape screen in the dark scheme
  Then its captions are "#FFB3C6" square boxes with black text and a thick border
```

### REQ-540-4

#651. Moved from #649: it reads the comic.

```gherkin
@REQ-540-4
Scenario: I go back to the look's own colour
  Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
  And I gave the captions my own colour "#FFB3C6"
  When I turn off my own colour for captions in Comic details and save it
  And I read the comic on a landscape screen
  Then its captions are yellow square boxes with a thick border
```

### REQ-459-5

#651. The composer now makes a portrait-only comic (#636), so it is made "Portrait and landscape" first.

```gherkin
@REQ-459-5
Scenario: A comic without a cover shows a frame as wide as a landscape screen
  Given I made a comic from the article "https://example.com/article"
  And I set its image format to "Portrait and landscape"
  And I removed its cover
  When I read the comic on a landscape screen
  Then the cover's empty frame is as wide as the reader and nearly as tall as the screen
```

### REQ-459-2

#651. The composer now makes a portrait-only comic (#636), so its cover gets a landscape version first.

```gherkin
@REQ-459-2
Scenario: A cover with a landscape image fills the width of a landscape screen
  Given I made a comic from the article "https://example.com/article"
  And its cover has a portrait and a landscape variant
  When I read the comic on a landscape screen
  Then the cover is as wide as the reader and nearly as tall as the screen
  And the top of the first panel is below it
```

### REQ-283-4

#651. The composer now makes a portrait-only comic (#636), so it is made "Portrait and landscape" first.

```gherkin
@REQ-283-4
Scenario: A panel with a landscape image fills the width of a landscape screen
  Given I made a comic from the article "https://example.com/article"
  And I set its image format to "Portrait and landscape"
  And I created the first panel's image
  When I read the comic on a landscape screen
  Then the first panel is as wide as the reader and nearly as tall as the screen
  And the top of the next panel shows below it
```

### REQ-87-1

#652. The proposal puts "Read" in the workspace top bar and "Library" in the global navigation ("Scenarios this design rewords").

```gherkin
@REQ-87-1
Scenario: The workspace links to the Reader and the Reader links back
  Given I made a comic with a cover and an image for its first panel
  When I open its comic page
  Then its top bar has a "Read" link, and the global navigation a "Library" link
  When I follow "Read"
  Then the Reader opens, with a "Back to editing" link in its bar and another on its end card
  When I follow "Back to editing" in the Reader's bar
  Then I'm back in its workspace
```

### REQ-87-3

#652. Moved from #651: v2's Reader bar has a "Download" menu and no theme button.

```gherkin
@REQ-87-3
Scenario: The viewer shows no editing data or controls
  Given I made a comic with a cover and an image for its first panel
  When I open the viewer
  Then it has no form, and no button but "Download"
  And it shows no visual descriptions, character looks, style, source, story, character list, setting or head crops
```

### REQ-299-1

#652. v2's Reader bar holds "Back to editing", "Download" and "Library", and fades while reading ("Reader").

```gherkin
@REQ-299-1
Scenario Outline: The Reader has its own bar
  Given I made a comic with a cover and an image for its first panel from the article "https://example.com/article"
  When I read the comic on <screen>
  Then <check>
  Examples:
    | screen             | check                                                                                                          |
    | a landscape screen | its only banner holds "Back to editing", "Download" and "Library", with no wordmark and no global navigation   |
    | a landscape screen | the bar fades as I scroll down, and comes back when I scroll up                                               |
    | a landscape screen | the bar comes back when I Tab to it, and doesn't fade while it holds focus                                    |
    | a phone            | "Back to editing", "Download" and "Library" are at least 36 px, with those names, and Tab reaches them         |
```

### REQ-299-2

#652.

```gherkin
@REQ-299-2
Scenario Outline: The Reader ends with an end card
  Given I made <comic> from the article "https://example.com/article"
  When I read it to the end
  Then after the last panel it shows "The end", <count>, and "Back to editing", "Download" and "Library"
  And "Library" opens my library, and "Back to editing" opens its workspace
  Examples:
    | comic                                                 | count           |
    | a comic with a cover and an image for its first panel | the panel count |
    | a one-panel comic                                     | "1 panel"       |
```

### REQ-410-2

#652. Moved from #627: the Reader's link back is "Library".

```gherkin
@REQ-410-2
Scenario: Moving around the app keeps my language
  Given I made a comic from the article "https://example.com/article"
  And I chose Swedish
  When I open it from my library, open its first panel, go back to its cover, read it and follow "Library" in the Reader's bar
  Then every page I land on is in Swedish
```

### REQ-474-1

#652. Moved from #651: v2's end card repeats the bar's three actions.

```gherkin
@REQ-474-1
Scenario: Back to editing comes first on the end card
  Given I made a comic from the article "https://example.com/article"
  When I read it to the end
  Then the end card's actions are "Back to editing", "Download" and "Library", in that order on screen and by Tab
```

### REQ-88-1

#653. The file's downloaded-file scenarios: #653. v2's Reader has "Download" in its bar and on its end card, and no theme button.

```gherkin
@REQ-88-1
Scenario Outline: The Reader's "Download" saves one .html file named after the comic
  Given I made a comic titled "<title>"
  When I open the viewer
  Then its bar and its end card each have "Download", and the viewer has no form and no button but "Download"
  And both save the same file, "<file>"
  Examples:
    | title                   | file                       |
    | My comic                | My comic.html              |
    |                         | Untitled comic.html        |
    | Who? A/B: "x" <y> \|z\| | Who- A-B- -x- -y- -z-.html |
```

### REQ-419-7

#653. Moved from #633: it downloads the comic.

```gherkin
@REQ-419-7
Scenario: The downloaded comic follows the system of whoever opens it
  Given I made a comic from the article "https://example.com/article"
  And I chose "Dark" in the "Appearance" group in Settings
  When I download it and open the file with a light, then a dark colour scheme on my system
  Then the file is light, then dark
  And it has no theme control
```

### REQ-498-6

#653. Moved from #649: it downloads the comic.

```gherkin
@REQ-498-6
Scenario: The downloaded file follows the chosen looks
  Given I made a comic with 1 panel in the "Manga" style from the article "https://example.com/article"
  When I choose the "Noir" look for captions in Comic details and save it
  And I download the comic and open the file on a landscape screen
  Then its captions are dark boxes with light text and no border
  And its speech bubbles are white ovals with a thick border
```

### REQ-540-5

#653. Moved from #649: it downloads the comic.

```gherkin
@REQ-540-5
Scenario: The title box and the downloaded file use my own colour
  Given I made a comic with 1 panel in the "Classic Marvel" style from the article "https://example.com/article"
  When I give the captions my own colour "#FFB3C6" in Comic details and save it
  And I download the comic and open the file on a landscape screen
  Then its captions are "#FFB3C6" square boxes with black text and a thick border
  And the title is a black box with "#FFB3C6" text
```

### REQ-90-1

#654. v2 exports from the "Share and export" menu ("Share and export menu").

```gherkin
@REQ-90-1
Scenario Outline: The Share and export menu saves the comic data as one .json file
  Given I made a comic titled "<title>"
  When I open "Share and export" in its workspace
  Then it has "Back up or move to another browser", which downloads a file
  And it saves one file, "<file>"
  Examples:
    | title                   | file                       |
    | My comic                | My comic.json              |
    |                         | Untitled comic.json        |
    | Who? A/B: "x" <y> \|z\| | Who- A-B- -x- -y- -z-.json |
```

### REQ-495-3

#654. Moved from #635: it imports a comic, and the setting is in Comic details.

```gherkin
@REQ-495-3
Scenario: An imported comic's setting shows every season and time of day in Swedish
  Given I have a Tusch comic file whose setting has every season and every time of day
  And I chose Swedish
  When I import that file from my library
  Then its Comic details list the seasons "Vår", "Sommar", "Höst" and "Vinter" under "Årstider"
  And the times "Gryning", "Morgon", "Mitt på dagen", "Eftermiddag", "Skymning" and "Natt" under "Tid på dygnet"
```

### REQ-374-1

#655. Moved from #654: it adds a first panel to a page.

```gherkin
@REQ-374-1
Scenario: A comic with no panels can get its first panel from the storyboard
  Given I made a comic from the article "https://example.com/article"
  And I deleted all its panels
  Then the storyboard says "No panels yet." with an "Add panel" button, and no pages
  When I press "Add panel" in the storyboard and add it with the instruction "The cat steals the map"
  Then the new panel shows on page 1 in the storyboard, and "No panels yet." and its button are gone, also after a reload
```

### REQ-593-5

#655. v2 names a page's tray "Not in comic" ("Storyboard").

```gherkin
@REQ-593-5
Scenario: Move a panel to a page's tray
  Given I made a comic from the article "https://example.com/article"
  When I move panel 3 to "Page 1, not in comic"
  Then page 1 holds panel 1, with the panel that was 3 in its "Not in comic" tray
  And page 3 has no panels
```

### REQ-593-6

#655.

```gherkin
@REQ-593-6
Scenario: Move a panel from the tray into an empty slot
  Given I made a comic from the article "https://example.com/article"
  And I moved panel 3 to "Page 1, not in comic"
  When I move the panel in page 1's tray to "Page 3, slot 1"
  Then page 3 holds it again and page 1's tray is empty
```

### REQ-593-8

#655. v2 shows "Delete page" on every page, enabled only when the page is empty ("Storyboard").

```gherkin
@REQ-593-8
Scenario: Delete an empty page
  Given I made a comic with 3 panels from the article "https://example.com/article"
  And I moved panel 3 to "Page 1, not in comic"
  When I delete page 3 and confirm
  Then the comic has 2 pages
  And "Delete page" is disabled for pages 1 and 2, which hold panels
```

### REQ-593-10

#655.

```gherkin
@REQ-593-10
Scenario: A new panel after a full page gets a page of its own
  Given I made a comic from the article "https://example.com/article"
  When I add a panel after panel 1 and leave the instruction empty
  Then page 2 holds only the new panel and its layout is "1 panel"
  And page 3 holds the panel that was 2
```

### REQ-594-1

#655. v2's pages are in the storyboard, and selecting a thumbnail shows the panel on the stage.

```gherkin
@REQ-594-1
Scenario: Each page shows its grid with its panels' thumbnails
  Given I made a comic with 3 panels from the article "https://example.com/article"
  When I open its comic page
  Then the storyboard shows pages 1, 2 and 3, each a grid of one slot holding its panel's thumbnail
  And selecting a thumbnail shows that panel on the stage
```

### REQ-593-1

#656. v2 names a page's tray "Not in comic", and Move to… lists it by that name.

```gherkin
@REQ-593-1
Scenario: A layout with fewer slots puts the extra panels in the tray
  Given I made a comic from the article "https://example.com/article"
  And I set page 1's layout to "2 side by side" and saved the pages
  And I moved panel 2 to "Page 1, slot 2"
  When I set page 1's layout to "1 panel" and save the pages
  Then page 1 holds panel 1, with panel 2 in its "Not in comic" tray
```

### REQ-593-9

#656. v2 adds panels from the storyboard, so there is no going back to the comic page.

```gherkin
@REQ-593-9
Scenario: A new panel goes into the next empty slot of its page
  Given I made a comic from the article "https://example.com/article"
  And I set page 1's layout to "2 side by side" and saved the pages
  When I add a panel after panel 1 and leave the instruction empty
  Then page 1 holds panel 1 and the new panel
```

### REQ-594-3

#656. The proposal moves "Save the pages" to the Save bar in page edit mode ("Scenarios this design rewords").

```gherkin
@REQ-594-3
Scenario: The grid changes only when I save the page
  Given I made a comic from the article "https://example.com/article"
  When I open page 1 in page edit mode and choose "2 side by side" as its layout without saving
  Then the canvas shows the new layout, and the Save bar says the layout isn't saved
  And page 1's grid in the storyboard still shows one slot
  When I press "Discard"
  Then page 1's layout is still "1 panel"
```

### REQ-594-4

#656. The proposal replaces the rows under each page with "Move to…" on storyboard thumbnails ("Scenarios this design rewords").

Since #892 the Pages list's rows have no Move menus: "Move to…" is in each panel's settings, and the scenario says so.

```gherkin
@REQ-594-4
Scenario: Each thumbnail lets me move its panel
  Given I made a comic from the article "https://example.com/article"
  And I set page 1's layout to "2 side by side" and saved the pages
  And I moved panel 3 to "Page 1, slot 2"
  When I open its comic page
  Then page 1's thumbnails are panels 1 and 3, in slot order, each with a "Move to…" menu that lists every page, slot and tray
```

### REQ-595-1

#656. v2 changes a layout only in page edit mode, whose picker offers the layouts that fit ("Page edit mode"). Since #896 a Panels ("Portrait only") comic has no layouts, so only the formats with pages offer them.

```gherkin
@REQ-595-1
Scenario Outline: Each image format offers the layouts its images fit
  Given I made a comic in "<format>" format from the article "https://example.com/article"
  When I open page 1 in page edit mode
  Then its layout picker offers <layouts>, in that order
  Examples:
    | format                 | layouts                                                                          |
    | Portrait only          | "1 panel", "2 side by side" and "4 in a grid"                                    |
    | Landscape only         | "1 panel" and "2 stacked"                                                        |
    | Portrait and landscape | "1 panel", "2 stacked", "2 side by side", "1 big and 2 small" and "4 in a grid" |
```

### REQ-595-2

#656. v2 marks such a page with a warning icon and a shorter note ("Storyboard"). Since #896 a Panels comic shows no layouts, so the scenario switches to "Landscape only" with "2 side by side" instead, and REQ-595-3 picks "2 stacked".

```gherkin
@REQ-595-2
Scenario: A page keeps a layout that no longer fits its image format, with a warning
  Given I made a comic in "Portrait and landscape" format from the article "https://example.com/article"
  And I set page 1's layout to "2 stacked" and saved the pages
  When I save "Portrait only" as its image format and reload the page
  Then page 1's layout is still "2 stacked", with a warning icon and "This layout doesn't fit portrait-only images"
  And page 2 has no warning
```

### REQ-583-1

#657. v2's composer has a "Quick strip" tab with one source field, and no key note.

```gherkin
@REQ-583-1
Scenario: "Quick strip" asks only for the source and the style
  When I open the "Create New Comic" page and choose "Quick strip"
  Then the form shows the "Source" field and the comic style, with "Newspaper strip" chosen
  And it has no title, instructions, number of panels or image format field
  And it ends with "Create comic"
```

### REQ-583-2

#657. The activity card replaces the dialog.

```gherkin
@REQ-583-2
Scenario: One press makes the whole strip
  When I make a quick strip from the article "https://example.com/article"
  Then the activity card says "Creating comic" until the strip opens in its workspace
  And the workspace shows a title, characters and 3 or 4 panels, each with a portrait image and no landscape image
  And it has no cover image
  And my library lists it
```

### REQ-583-3

#657.

```gherkin
@REQ-583-3
Scenario: A quick strip keeps the style I chose
  When I make a quick strip in the "Noir" style from a story
  Then its Comic details show the "Noir" style and the "Portrait only" image format
```

### REQ-583-4

#657. v2 marks the panels and lists them in a banner ("Submitting").

```gherkin
@REQ-583-4
Scenario: A panel image that can't be made doesn't lose the strip
  When I make a quick strip from a story and one panel's image can't be made
  Then its workspace opens with every panel, and that panel has no image and is marked "Needs an image"
  And a banner lists the panels that need an image
```

### REQ-494-4

#658. v2 shows characters on the Cast tab.

```gherkin
@REQ-494-4
Scenario: I add a character with a name and a look
  Given I wrote a comic myself titled "The Lost Map"
  When I press "Add character" and add "Mira" who looks "Tall woman in her 40s, red coat, grey bob"
  Then the dialog closes and the Cast tab shows "Mira" with "Tall woman in her 40s, red coat, grey bob" and "No images yet"
  And she is still there after I reload the page
```

### REQ-524-2

#658. v2 shows the panels in the storyboard.

```gherkin
@REQ-524-2
Scenario: My panel is added without the AI
  Given I wrote a comic myself titled "The Lost Map"
  And I have not saved an OpenAI key
  When I add a panel with "Mira unfolds an old map on a kitchen table"
  Then the new panel shows in the storyboard
  And the inspector shows "Mira unfolds an old map on a kitchen table" as its scene, with no time of day, season or year
```

### REQ-499-1

#659. v2 calls it "New episode", in the workspace top bar ("Top bar", "Creating a comic").

```gherkin
@REQ-499-1
Scenario: The workspace offers a new episode with these characters
  Given I made a comic from the article "https://example.com/article"
  When I open its comic page and choose "New episode"
  Then the "New comic" dialog opens over the comic on "New episode", with "Characters from" and the comic's title at the top, and its characters
```

### REQ-533-1

#659. Moved from #638: series are built in #659.

```gherkin
@REQ-533-1
Scenario: Comics made from each other are stacked in my library
  Given I made a comic from the article "https://example.com/article"
  And I made a new episode from it
  When I open my library
  Then I see one stack labelled with the first comic's title and "2 episodes"
  And opening the stack lists both comics, the first one first
  And my library shows "Your comics" with 2 next to it
```

### REQ-533-2

#659. Moved from #638.

```gherkin
@REQ-533-2
Scenario: A comic made from an episode joins the same stack, whatever its story
  Given I made a comic from the article "https://example.com/article"
  And I made a new episode from it
  And from that episode I made another one, choosing "New story"
  When I open my library
  Then I see one stack labelled with the first comic's title and "3 episodes", listing them in the order they were made
```

### REQ-533-3

#659. Moved from #638.

```gherkin
@REQ-533-3
Scenario: A comic not made from another stays a single tile
  Given I made two comics from the article "https://example.com/article"
  When I open my library
  Then I see no stack, and both comics are single tiles
```

### REQ-533-4

#659. Moved from #638.

```gherkin
@REQ-533-4
Scenario: Deleting the first comic of a stack keeps the rest together
  Given I made a comic from the article "https://example.com/article"
  And I made two new episodes from it
  When I delete the first comic from my library
  Then the other two stay one stack, labelled with the second comic's title and "2 episodes"
```

### REQ-533-5

#659. Moved from #638.

```gherkin
@REQ-533-5
Scenario: A stack with one comic left becomes a single tile
  Given I made a comic from the article "https://example.com/article"
  And I made a new episode from it
  When I delete the first comic from my library
  Then I see no stack, and the new episode is an ordinary tile
```

### REQ-581-3

#659. v2 shows a series as a stack.

```gherkin
@REQ-581-3
Scenario: A comic I write from an earlier one joins its stack in my library
  Given I made a comic from the article "https://example.com/article"
  When I start a new comic with its characters and write it myself titled "Part Two"
  Then I see one stack labelled with the earlier comic's title and "2 episodes"
  And the earlier comic has the same title, characters and panels as before
```

### REQ-97-4

#660. v2's style facts are in Comic details.

```gherkin
@REQ-97-4
Scenario: A custom comic shows "Custom" and its description
  Given I made a comic from the article "https://example.com/article" in the "Custom" style, described "Soft watercolour washes with loose pencil lines"
  Then its tile in my library shows the style "Custom"
  And its Comic details show the style "Custom" with my description under it, locked
```

### REQ-344-2

#660. Moved from #635: the Custom card comes with #660, after the saved styles.

```gherkin
@REQ-344-2
Scenario: The Custom card shows an empty frame where the picture would be
  When I open the "Create New Comic" page
  Then the "Custom" card shows an empty bordered 4:3 frame instead of a picture, which a screen reader skips
  And its name lines up with the names of the other cards in its row
```

### REQ-602-1

#660. Style generation runs in the activity card ("AI operations").

```gherkin
@REQ-602-1
Scenario: Generate a style from a few words
  Given I choose the "Custom" comic style on the "Create New Comic" page
  When I type "moody 90s neon cyberpunk" in "Describe your style" and press "Generate style"
  Then while it works an activity card says "Generating style", and the button can't be pressed again
  And "Describe your style" then holds a longer description made from my words, which I can still edit
  And the "Custom" card shows an example picture at 4:3 in place of its empty frame, which a screen reader skips
  And the button now reads "Generate again"
```

### REQ-602-4

#660.

```gherkin
@REQ-602-4
Scenario: A comic made after generating uses the description as I left it
  Given I generated a style from "moody 90s neon cyberpunk" and edited the description
  When I make a comic from the article "https://example.com/article"
  Then its Comic details show the style "Custom" with my edited description under it
```

### REQ-604-1

#660. v2 lists saved styles under "Your styles", after the built-in styles and before "Custom" ("Style picker").

```gherkin
@REQ-604-1
Scenario: Save a generated style
  Given I generated a style from "moody 90s neon cyberpunk" on the "Create New Comic" page
  When I press the "Save style" button
  Then a card with the style's name, its description and its example picture appears under "Your styles", after "Stained glass" and before "Custom", and it is chosen
  And the "Custom" card is back to an empty frame with an empty "Describe your style"
  And the card is still there after I reload the page
```

### REQ-604-3

#660.

```gherkin
@REQ-604-3
Scenario: Make a comic in a saved style
  Given I saved a style from "moody 90s neon cyberpunk"
  When I choose its card and make a comic from the article "https://example.com/article"
  Then the comic's cover and panel images are made with the saved description in place of a preset style
  And its Comic details show the style "Custom" with that description under it
```

### REQ-604-4

#660. v2 deletes a saved style from its card's menu, and the confirmation says comics made in it keep it ("Style picker").

```gherkin
@REQ-604-4
Scenario: Delete a saved style after confirming
  Given I saved a style from "moody 90s neon cyberpunk" and made a comic in it
  When I choose "Delete style" from its card's menu
  Then a dialog says comics already made in it are not changed
  When I confirm
  Then its card is gone, also after a reload, and "Anime" is chosen
  And the comic still shows the style "Custom" with the saved description
```
