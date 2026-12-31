# User actions

Every user action follows one path: a **Message**, the pure **`update`**, a
**Command** for any side effect, a **workflow** when assets are staged, and one
**domain command** that writes the comic. There is no form library, no form
action and no global store outside the comic repository service.

## The path

1. **Message.** A view event (submit, click, key) sends a Message from the
   component's `TaggedEnum`. Messages carry raw input; they decide nothing.
2. **`update`.** It decodes the input with the contract's Schema. Invalid input
   becomes a field error in the Model, and no Command runs. Valid input sets the
   Model's loading state and returns a Command.
3. **Command.** The side effect runs here, never in `update` or `view`:
   - Server work calls the typed API client (`architecture.md`, "Data flow").
   - Local work runs a client command or a workflow.
   - Its overlap mode is chosen on purpose. No mode ignores a repeat, so `update`
     issues nothing while the Model says an AI request runs, and a duplicate
     submit never runs twice (REQ-032).
   - Cancel interrupts the Command's fiber. An AI request belongs to the comic:
     moving between panels, pages and the cast keeps it running, and leaving the
     comic interrupts it (REQ-301-4).
4. **Result Message.** The Command ends with a success or a typed failure
   Message. `update` clears the loading state and shows the result or the error.
5. **Workflow.** After a successful server result, a workflow stages assets in
   OPFS, then runs one domain command. If that write fails, it deletes what it
   staged (REQ-025). Workflows live in `features/<feature>/client/workflows/`.
6. **Domain command.** One copy-on-write update of the comic and exactly one
   persistence write of the versioned snapshot (`comic-commands.ts` and the
   `*-commands.ts` beside it, by what they change): a new command
   is built on `ComicRepository.change`.
7. **Undo step.** A change the editor can undo becomes a step (#808, #809): the
   data before and after it (`text-history.ts`), which one domain command,
   `restoreText`, puts back in one write. A text or title change is reported by the
   component that made it, with the text taken from the comic as it was submitted.
   A change to the pages, the box looks or the image format is found by the editor
   itself, which compares the comic before and after (`comicSteps`), so no other
   component needs to know about Undo; adding or deleting a panel or a page is no
   step, and drops the steps of the pages. The history lives in the editor's Model
   until the comic is closed. A part that keeps its own picks over the saved data
   (the looks form, the image format) drops them when Undo or Redo puts that data
   back. No step makes or removes an image: images keep their own Restore previous.

## Contract first

Each operation has a contract in `src/lib/features/<feature>/contracts/<operation>.ts`
that owns:

- its name, as part of a fixed set (`code-style.md`, "Fixed value sets")
- the input Schema, with the field rules and translated field messages
- for server work, the result and error Schemas and the prompt DTO, which the
  `HttpApi` definition is built from (`src/lib/api/tusch-api.ts`)

Both sides import the contract, and the contract imports neither side.

## Controls

- Fields are Kit components: `Form`, `Fieldset`, `Field`, `Input`, `NumberField`,
  `RadioGroup`, `Select`, `Switch` and `Combobox` (`docs/v2/ux-proposal.md`, "Kit
  modules by screen"). Each control has a visible label, or an `aria-label` where
  there is no room.
- A field error sits next to its field and is linked with `aria-describedby`. A
  control that needs explaining gets a short helper line, linked the same way.
- Text that only the browser keeps (settings, saved styles) still goes through a
  Message, `update` and a Command, with no request. Its feedback is in an
  always-rendered status element.

## Loading and errors

- Loading and global errors each have one owner component; other components only
  send Messages.
- Long AI work shows the AI activity card (`src/lib/components/activity-card/`) in
  place of the thing being made: what is being made, the elapsed time, "Cancel
  generation" and the note about staying. A failure keeps every input and offers
  "Try again" and "Close"; a partial result offers to try the missing part again.
  The owner words each state, keys the card per request so its clock starts at
  0:00, and maps its events (Cancelled, TriedAgain, Closed) to its own Messages.
  `docs/v2/ux-proposal.md`, "AI operations, undo and errors", has its states.
- In the editor, a drawing (a panel's image or the cover) shows in the **status bar**
  above the bottom bar instead, its owner the panel image component, so the rest of the
  comic stays usable: the panel being drawn shows a pencil sketch on the canvas, with
  "Drawing" and the time, and a failure stays in the status bar until the user tries again
  or closes it (#804).
- A key the provider didn't accept (`notSetUp`) is put right in the failure itself (#1056):
  `failureWords` names the provider saved last, and the card, or "Other ways to say it", draws
  `NewKey` (`components/settings/new-key.ts`). It saves as Settings does (`SaveKey`), then the
  failed action is tried again at once; with no models chosen it points to Settings instead. A
  link to Settings closes New comic and loses what was typed, so its cards pass `choosesModels`:
  the failure closes and New comic's own models dialog opens (#1001), and closing that gives focus back to
  Create comic or Generate style, whichever failed.
  It is no `<form>`, as a failure can show inside one. A new place that shows `failureWords`
  draws it too.
- Errors persist as an Alert until the next submission, never as a toast. Toasts
  are only for non-errors, such as the "Restore previous" offer.
- Removals ask first with an AlertDialog whose confirm button repeats the action
  ("Delete comic"), never "OK".
- After an AI request, focus goes to the result: the new image, the new panel, or
  the error card's first action. Focus is never left on a removed element.
- A drawing in the editor leaves focus with the user as it starts: the Redraw box gives
  it back to the button that opened it, and the start is announced once. When it ends,
  focus moves to the new image only if it is still there, in the status bar, or gone
  with what held it; otherwise it stays, and a screen reader hears "Panel n is ready"
  (#804). A failure's card takes focus on "Try again".
- Before a panel is drawn, the Redraw box's "Next" has the AI read the brief (#880): focus
  goes to Cancel while it reads, to the first answer when it asks, and back to "Next" after
  Cancel. No image is drawn before the user presses Draw in "Before I draw" (#980): with
  nothing to ask it shows what the AI will draw, after a failed or unreadable answer it says
  the brief couldn't be read, and both have focus on Draw and "Change the brief" to go back. The cover and kids comics are never asked about.
- Before a comic is written from a link, Create comic has the AI read the article (#884):
  the footer's card says "Reading the article", and when it asks, "A few questions first"
  takes the form's place in New comic, with focus on the first answer. The form stays mounted
  under it, so Back, Escape and Close bring it back as it was typed, with focus on Create
  comic. "Skip questions" writes with the recommendations. Nothing to ask, a failed request
  or "Ask before drawing" off writes the comic at once. A typed story, a quick strip, a
  written comic and a kids comic are never asked about. The questions' list is the shared
  `QuestionList` (`components/questions/`), which the Redraw box uses too.
- Then the AI writes an outline (#885): the card says "Writing the outline", and "The
  outline" takes the form's place, with focus on the first page's line. Its rows are changed
  by pure helpers (`composer/outline.ts`); each keeps an id, so a moved row keeps its field.
  Deleting a page moves focus to Add page, and adding one to the new line. "Write the panels"
  sends the pages that have a line; with none it says why and sends nothing. Back goes to the
  questions and keeps the outline, and going on from them asks for no new one; with no
  questions Back is the form's. No outline or a failed request writes the comic at once.
- A comic of more than 20 panels is written part by part (#1074): the same card says "Writing
  panels 21 to 40 of 100", so it is announced once and its clock goes on. The Model's `long`
  holds what is written, so "Try again" goes on from the part that failed, as long as the form
  still asks for the same comic; a changed form or Close starts over, and Cancel drops it.
  Nothing is saved until every part is written.
- Once the AI has written a comic, its story is checked before it opens (#886): the card
  says "Checking the story", and "Story check" takes the form's place, with focus on the
  first fix. A fix is one `RestoreText` of its panel's new text; then it says "Fixed" and
  focus goes to the next fix, or to "Open the comic". Ignore takes a thing away, and the last
  one opens the comic. "Open the comic" emits the fixes' steps (`ComposerEvents.FixedStory`)
  to the App, which gives them to the editor as `undoable`: its Undo starts with them, as
  long as their text is still in place. Cancel while the story is checked opens the comic.
  Nothing to report, a failed request or "Check after drawing" off opens it at once. A quick
  strip, a written comic and a kids comic are never checked.
- "Suggest" beside a caption, a line or a written comic's scene, in the right panel, asks
  the AI for other ways to say it (#887): "Other ways to say it" opens under the text, with
  Cancel while it is asked, and focus goes to the first suggestion. Picking one is the same
  `ChangePanelText` as an edit, so it is one write and one step of Undo, and focus goes where
  an edit leaves it. No suggestions and a failed request say so there, with the failure's own
  words, and Close gives focus back to "Suggest". One text is asked about at a time, and a
  text that moves or is removed takes its list along. A generated comic's scene is the AI's
  own, shown as text, and has no "Suggest".
- After a panel is drawn the AI checks the image (#881), and its check opens in the Redraw
  box's place a few seconds later, unasked. It takes focus, on Keep it or Approve, only if
  focus is still where the drawing left it (the new image, Redraw, Draw or the status bar);
  otherwise focus stays and a screen reader hears "The check of panel n is ready". That is
  decided before the box opens: a Kit `Popover` opened with `initialFocus: false` puts focus
  back where it was, so a focus Command sent after it opens doesn't hold. A press outside
  closes the check and leaves focus where the press put it; Close, Escape and Keep it give
  it back to Redraw. A failed, unreadable or empty check shows nothing.
- In a Pages comic with "Check after drawing" on, Redraw draws the portrait only (#882,
  `portraitFirst` in `workspace/panel-image.ts`), and its box always opens, as "Portrait drawn"
  when the AI reports nothing. "Approve portrait" saves the approval, asks about the framing
  once if "Ask before drawing" is on, and draws the landscape from the portrait; "Not now"
  draws nothing. The landscape's check compares it with the portrait and ends in "Done".
  On a Landscape tab with a portrait and no landscape, the heading and the button say "Draw",
  and Draw is "Approve portrait" without the check: it sends the same Message (#1057). The
  panel image draws that heading itself, since it follows the variant tab.
  Drawing a portrait alone switches to the Portrait tab, so what came is what shows.
  Two or more portraits drawn this way and left unapproved show "Approve all" in the status
  bar, which approves them in one write and draws their landscapes one after another.
- A portrait redrawn alone keeps the landscape the panel had, marked "Landscape out of date"
  on the canvas, in the Pages list and under the image (#883, `hasOutOfDateLandscape`).
  Nothing redraws it but "Redraw landscape to match" there: "Approve portrait" then only
  approves, and "Approve all" leaves it out. The Reader shows it until it is redrawn.
- Buttons that replace one another inside a form get their own `key`. Without one the view
  turns the pressed `type="button"` into the submit button in place, while its click is
  still being handled, and the browser then submits the form with it (#880).

## Adding a feature

A new operation needs:

1. a contract (input Schema; result, error and prompt Schemas for server work)
2. a domain command, and a workflow if it stages assets
3. for server work, an endpoint in the `HttpApi` definition and a handler in
   `src/lib/server/api/` that calls the generation service
4. the Message, `update` branch and Command in the component that offers it
5. messages in both locale files
6. a scenario, and Effect tests for the `update`, Command and workflow
   (`testing.md`)

No other feature's code changes. The server exposes the new endpoint only
because the UI calls it (REQ-033).
