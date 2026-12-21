# Tusch UX proposal

Exported on 2026-12-16 from the Claude doc [Tusch UX proposal](https://claude.ai/artifact/YTzYffedNardqYHj8AAeT5), which stays the source. The wireframes are low-fidelity: they show where things sit, not sizes, colours or final copy. Approved scenarios are the contract, not the pictures.

## Summary

Tusch should be rebuilt around three places: a **Library** that shelves comics as covers and series, a **Comic workspace** where a storyboard of pages is the hub for every edit, and a **Reader** that shows only the finished comic. One **New comic composer** replaces the four separate creation paths, and one **AI activity pattern** covers every long request: progress, cancel, retry, partial success and notification.

This proposal is based on the functional requirements in Tusch UX (UI-free), taken from `main` at `11ecb745`. It keeps the behaviour behind every functional requirement, but not every scenario’s wording: “Scenarios this design rewords” lists the ones that name today’s controls. REQ ids appear where a design choice depends on one. Presentation-only scenarios (the requirement index) are replaced by this design.

### Design principles

1. **The comic is the interface.** Editing happens on the storyboard and on the panel itself, not in forms about the panel. What the user sees while editing is close to what the reader will show.
2. **Start in one sentence, refine later.** Creation asks only for the source and style. Panel count, instructions and image format sit behind "More options", with sensible defaults.
3. **AI is a visible, interruptible collaborator.** Every request shows what it is doing and how long it has taken. Each one can be cancelled and can be retried with the same inputs. Nothing is lost on failure.
4. **One step back, everywhere, named the same.** Images, covers and crops all keep one previous version. The design shows this as one control, "Restore previous", in the same place each time.
5. **Say what is permanent.** Comic instructions cannot be changed later, leaving a page cancels generation, and delete has no undo. The UI says this before the user commits, not after.
6. **No AI needed to begin.** A written comic and uploaded images work without a key, so first run never blocks on OpenAI setup.

## Users and the jobs they come to do

The design is built for one person working alone in their own browser, who brings their own OpenAI key and cares how the comic looks. There are four main jobs:

| Job                                | Typical trigger                        | What success looks like                                                   |
| ---------------------------------- | -------------------------------------- | ------------------------------------------------------------------------- |
| Turn something I read into a comic | An article URL or a story              | A readable comic with a cover in a few minutes, with little configuration |
| Make a quick joke or summary       | A short story or a link                | A 3–4 panel strip in one action (REQ-583)                                 |
| Author a comic myself              | My own script, characters and pictures | Full control and no AI rewriting what I wrote (REQ-494, REQ-524)          |
| Continue a series                  | An earlier comic I liked               | The same cast, looking the same, in a new episode (REQ-499, REQ-533)      |

### Where the requirements create UX risk

The redesign must handle these points, which the requirements make unavoidable:

- **Irreversible choices at creation.** Comic instructions are read-only after creation (REQ-372-4), and so are style and source. Users need to know this before they submit.
- **Two kinds of comic with different powers.** A written comic can add characters, write scenes and add speech lines. A generated comic cannot (REQ-494-8, REQ-524). The same screen must not offer controls that then fail.
- **Long, costly AI requests that die on navigation.** Leaving a page aborts generation without asking (REQ-301-4, REQ-414-6). Users must be told that they need to stay.
- **Image variants double the work.** "Portrait and landscape" makes two images per generation (REQ-103-2). This affects cost and time, so it should be a choice the user understands.
- **Explicit save on page layout, autosave everywhere else.** Page arrangement is saved only when the user saves it (REQ-594-3). Every other edit saves at once (REQ-022). The workspace must make this one exception obvious.
- **Crop quality drives consistency.** Character references come from crops (REQ-439). A wrong crop quietly harms every later image, so crops need to be easy to review and fix.

## Information architecture

Tusch has four places, and the comic workspace is the only place where editing happens. The Library, composer and Reader each lead into the workspace and back out of it.

![Every path leads into the comic workspace](wireframes/information-architecture.png)

_Tusch information architecture · 4 places, 1 hub_

The Library opens a comic in the Reader by default, with Edit one click away. The composer always lands in the workspace, and the workspace starts a new episode back in the composer.

- **Global navigation** has only two items: Library (the app name) and Settings. Everything else is reached from the comic that the user is in.
- **Addresses**: `/` Library, `/new` composer, `/comic/{id}` workspace on the cover, `/comic/{id}/panel/{panel}` workspace on a panel, `/comic/{id}/read` Reader, `/settings`. These keep every comic and panel addressable (REQ-023, REQ-024).
- **More addresses**: `/comic/{id}/page/{n}` is page edit mode, and `/comic/{id}/cast/{character}` is a character in the Cast tab, because selecting one changes the URL. Comic details and the crop inspector are overlays with no address.
- **Not found** pages for a missing comic or panel link back to the Library, or to the comic when only the panel is missing.

### Main screens at a glance

![Editing tools live only in the comic workspace](wireframes/main-screens.png)

_Main screens · low-fidelity wireframes, wide layout_

These are low-fidelity layouts for wide screens. Grey blocks stand in for covers, images and text, and the highlighted frame is the only screen with editing tools.

## First run and settings

On first run, the user picks a path and is never sent to a settings form first. The welcome screen is the empty Library (REQ-003, REQ-326-1). It shows two equal options:

- **Make a comic with AI.** This opens an inline key step: paste the key, Tusch checks it (cancellable, with elapsed time), then shows a short "Pick your models" step that the user can skip (REQ-234-1, REQ-234-3, REQ-480). After that, the composer opens with the cursor in the source field.
- **Write one yourself.** This opens the composer in Write mode, with no key needed (REQ-494-1).

An **Import a comic** link sits under both options. The key prompt stays on the empty Library until the first comic exists, and then goes away (REQ-234-2).

### Settings

Settings is one page with four groups, in this order. Each saves on its own.

| Group                        | Contents                                                                                         | Key behaviours                                                                                                                                                                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI                       | Key status ("Key saved" or "No key", never the key itself), Replace key, text model, image model | The key is checked before saving, and a rejected key keeps the old one (REQ-028). Model lists are empty but the page still works when the key has expired (REQ-031). Without a key, the model pickers are replaced by "Add a key to choose models" (REQ-300-1). |
| Instructions for every comic | Global instructions, with a 0/1000 counter                                                       | Explain that they are added to every generation, before the comic's own instructions (REQ-051, REQ-372-3). Saving an empty field clears them. Text over the limit is refused inline.                                                                            |
| Language                     | English, Svenska                                                                                 | Applies at once and holds during generation (REQ-410).                                                                                                                                                                                                          |
| Appearance                   | System, Light, Dark                                                                              | Applies at once, with no flash on load (REQ-419).                                                                                                                                                                                                               |

Model choice is the setting most likely to confuse users. Each picker should show a one-line hint next to it, "Used for writing panels" and "Used for drawing images", rather than just the model id.

![First run offers two equal paths, and Settings has four groups](wireframes/first-run-and-settings.png)

_First run and Settings · low-fidelity wireframes, wide layout_

The two first-run options have equal weight, and neither opens a settings form. Each Settings group saves on its own.

## Creating a comic: one composer

All four ways to make a comic go through one **New comic composer**. A mode switch at the top sets which fields show, and inputs the user typed are kept when switching modes. The composer opens from the Library's "New comic" button, and from any comic's "New episode" action with Continue preselected.

| Mode                       | Fields shown                                                                               | Defaults                                                               | Primary action                               |
| -------------------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------- |
| Full comic                 | Source (URL and/or story), style, More options                                             | Anime, portrait only, AI picks the panel count                         | Make comic                                   |
| Quick strip                | Source, style                                                                              | Newspaper strip, portrait                                              | Make strip                                   |
| Write my own               | Title, style, image format                                                                 | Anime, portrait only                                                   | Start writing                                |
| New episode (from a comic) | Story mode (Continue or New story), source if New story, style, image format, More options | The earlier comic's style and format, Continue (REQ-499-2 … REQ-499-5) | Make episode, or "Write it myself" (REQ-581) |

### Source field

- One combined field accepts a URL, a story or both. A pasted URL turns into a link chip with the story area below it. This matches "at least one of URL or story" (REQ-007) without two competing required fields.
- Show a live character count against 20–10,000 only once the user is near a limit. Messages are in plain words in the user's language (REQ-201, REQ-307-1).

### More options (closed by default)

- **Number of panels**: a stepper from 1 to 100, empty by default, labelled "Let the AI decide (up to 30)" (REQ-289).
- **Instructions for this comic**: up to 500 characters, with a lock icon and the note "Sent with every generation for this comic. Can't be changed later." (REQ-372).
- **Image format**, worded by where the comic will be read: "Phones (portrait)", "Wide screens (landscape)" or "Both, two images per panel". The "Both" option says plainly that it takes twice as long and costs twice as much (REQ-416, REQ-103-2).

### Style picker

The style picker is a visual grid of example pictures, not a dropdown, because style is the most visible choice the user makes.

- Show the 19 presets in their fixed order, each with its 4:3 example and one-line description (REQ-306-1, REQ-344-1). Next come **Your styles**, the saved styles, then a **Custom** tile (REQ-604-1).
- **Custom** opens an inline panel with two ways in. "Describe it" is a 10–500 character field. "Generate from a few words" fills that field and makes an example picture (REQ-602). Below the result sits **Save as my style**, with a name of up to 40 characters, shown only after a generation (REQ-604-1).
- If style generation fails, the user's words stay in place and Make comic remains available (REQ-602-5). If only the picture fails, an inline note says so and keeps the description (REQ-602-6).
- Deleting a saved style is done from its tile's menu, with a confirmation that says existing comics are unaffected (REQ-604-4).

### Submitting

- Submitting changes the composer into the **AI activity card** (see "AI operations, undo and errors"), placed where the form was. The inputs stay underneath, folded, so Cancel and Retry return the user to exactly what they typed (REQ-375-3, REQ-447-2).
- When the comic is ready, Tusch opens it in the workspace. For a quick strip with missing images, the workspace opens with those panels marked "Needs an image" and a banner listing them (REQ-583-4).

![The composer asks for source and style, and folds the rest away](wireframes/composer.png)

_Composer · Full comic with More options open, Custom style, New episode_

More options is closed by default. It is drawn open here to show its three fields.

## Comic workspace

The workspace is one screen with three regions: a **storyboard** on the left, the **panel stage** in the centre and an **inspector** on the right. Every panel, the cover and every character can be reached from it, whether or not they have images (REQ-010). The storyboard is the hub. Selecting a page slot, the cover or a character changes what the stage and inspector show, and the URL changes too, so each panel keeps its own address (REQ-023).

### Top bar

- The **title** can be edited in place. Enter saves, Escape abandons, spaces are trimmed and an empty title is refused inline (REQ-398).
- A **comic type badge** shows Generated, Strip or Written. The badge explains why some controls are missing. For example, "Written comics let you add characters and write scenes."
- **Read**, **Share and export** (see "Reading, sharing and export"), **New episode**, and a menu with Comic details and Delete.

### Storyboard (left)

- The cover comes first, then each page as a small grid drawn in its layout's shape, with thumbnails in its slots (REQ-594-1, REQ-594-2). Panel numbers follow reading order. Each page has a **Not in comic** tray under it for its side panels (REQ-593-5).
- **Moving panels** works by dragging onto a slot or tray, and also by keyboard or a "Move to…" menu on each thumbnail that lists every page, slot and tray. An empty slot leaves the old slot empty, a full slot swaps the two panels, and moving out of a tray puts the panel back on a page (REQ-593-2 … REQ-593-6).
- **Layout** is shown on each page and changed only in page edit mode, so one screen holds the unsaved state. A page whose layout no longer fits shows a warning icon and the text "This layout doesn't fit portrait-only images" (REQ-595-2).
- **Add panel** is in the bottom bar (#805): its box opens beside the page the new panel goes on, after the selected panel, first when the cover or nothing is selected, or into a selected empty slot, and the new panel is selected (REQ-237-1). **Add page** sits at the end. **Delete page** is only enabled for an empty page (REQ-593-7, REQ-593-8).

### Page edit mode

> **Phones only, until row 19 (#800).** From 48em the editor's canvas does all of this: a caption
> or a line is edited in place on the selected panel, its text in the right panel, a page's layout
> and its panels' places on the canvas (#798, #799), and an image is made from the right panel while
> the user moves around the comic. There `/comic/{id}/page/{n}?mode=edit` opens the canvas at that
> page, and the Pages list has no **Edit page**. What follows holds on a phone.

Page mode shows one page large, drawn as readers will see it, with every page edit in one place. The user opens it with **Edit page** on a storyboard page, or by double-clicking one. It has its own address, `/comic/{id}/page/{n}`, so it survives a reload.

![Page mode edits one page as readers will see it](wireframes/page-edit-mode.png)

_Page edit mode · wide layout, page 2 with an unsaved layout change_

**What is on screen**

- **Top bar**: Back to storyboard, the page number, and Delete page. Delete is only enabled when the page has no panels (REQ-593-8).
- **Toolbar**: the layout picker draws each layout as a small icon and offers only layouts that fit the image format (REQ-595-1). **Preview as** switches between Wide screen and Phone. Phone shows the portrait variants one panel at a time, as the reader does on narrow screens (REQ-103-5, REQ-496-6).
- **Page strip** (left): every page as a thumbnail, used to move between pages without leaving page mode.
- **Page canvas** (centre): the panels in their slots, with real images and caption and speech boxes in the comic's box looks. An empty slot is drawn dashed, and a panel with no image shows its text over an empty frame, as in the reader (REQ-87-4).
- **Not in comic** tray (under the page): this page's side panels (REQ-593-5).
- **Inspector** (right): the selected panel's captions and dialogue, plus Open panel, Move to… and Regenerate image.

**How it works**

- **Select and edit text.** Clicking a slot selects that panel. Clicking a caption or speech box on the canvas edits its text in place, and the inspector shows the same text in a list. Text edits save at once (REQ-019, REQ-020, REQ-022).
- **Change the layout.** Picking a layout reflows the canvas at once as a preview. Panels keep their order, extra slots are left empty, and panels that no longer fit move to the tray (REQ-593-1). The change only takes effect when the user presses **Save** in the bar at the bottom, and Discard returns the old layout (REQ-594-3).
- **Move panels.** Dragging a panel onto an empty slot moves it there. Dragging onto a full slot swaps the two panels. Dragging between the tray and a slot moves it on or off the page. Move to… does the same by keyboard, and also reaches other pages (REQ-593-2 … REQ-593-6).
- **Fill an empty slot.** An empty slot can be selected, and then the bottom bar's **Add panel** fills it (#805). It uses the AI or, in written comics, a scene the user writes. It also offers **Move a panel here**, which lists the tray and other pages (REQ-445, REQ-524-1, REQ-593-9).
- **Make images.** Regenerate image opens the same Generate drawer as the panel stage, docked under the canvas. The AI activity card covers only that slot, so the rest of the page stays visible (REQ-015, REQ-301).
- **Leave page mode.** If a layout change has not been saved, leaving asks whether to save or discard it. A generation in progress keeps running, because page mode is inside the comic.

On narrow screens, page mode shows the page scaled to the screen width. The inspector and Generate drawer become a bottom sheet, the page strip becomes previous and next arrows, and Move to… replaces dragging.

### Panel stage (centre)

The panel is shown large, with its captions and speech boxes drawn in the comic's box looks, so the user edits on something close to the reader's view.

- **Variant tabs**, Portrait and Landscape, appear only when the format asks for both. A missing variant shows an empty frame; the Redraw box offers to make it, keeping the existing one (REQ-803-1).
- The stage itself has only **Draw** or **Redraw** and **Upload**, once, under the tabs. The other image actions are in the Redraw box (#803).
- **Previous and Next** move through panels in reading order (REQ-298-2). On a panel with no image, the stage offers Generate and Upload equally, and in a written comic Upload comes first.

### Generate drawer (the Redraw box)

The right panel's Redraw and the bottom bar's open the Redraw box (#802), titled "Redraw panel n", or "Draw panel n" for a panel without an image. From 48em it opens beside the panel's page on the canvas and stays on screen, never over the panel when there is room; on a phone it is a sheet along the bottom with the image above it. Escape, its close button or a press outside closes it, and focus goes back to the button that opened it. Focus leaving doesn't close it, since a photo's file chooser takes focus from the page. Its primary button is "Redraw" or "Draw", and Upload sits beside it.

- **Versions, removing and restoring** (#803) sit under a line at the foot of the box: "Create landscape image" or "Create portrait image" for a missing version, "Remove this version" (the version the stage shows) when both exist, **Remove image**, and **Restore previous** when a previous image exists, which survives a reload (REQ-803-2 … REQ-803-4, REQ-584). Removing asks first. The box stays open after removing or restoring, and focus goes to its own Redraw, or Draw once the image is gone.

- **Instructions** ("What should change?") is a free text field. Under it, a note says: "Changing someone's look here updates their description for later images." This applies in generated comics only (REQ-412). Written comics say: "Drawn exactly from your scene and looks." (REQ-524-6, REQ-524-7).
- **Redraw current** is a switch, on by default, with a hint: on, the current image goes along as the starting point; off, the AI draws a new picture from the scene. It is hidden when the panel has no image (REQ-354-2, #802).
- **References** show one chip per character in the panel, each with the crop that will be sent and a menu to pick another panel's crop. They follow the comic's character order (REQ-439, REQ-100-1). A chip whose crop was marked "Not this character" is never offered (REQ-497).
- **Attach a photo** accepts PNG, JPEG or WebP. It shows a thumbnail with a remove button, and a note: "Used once, not saved." (REQ-354).

![The image stays on screen while the user writes instructions](wireframes/workspace-panel.png)

_Workspace on a panel · wide layout, generated comic, Generate drawer open_

The drawer opens under the stage. The storyboard and the inspector stay in place beside it.

### Inspector (right): panel text and details

- **Order (#801).** A selected panel's settings sit in the right panel in one order: "Panel n of total" and its name with **Delete panel** beside it (a danger icon with a tooltip), **Redraw** (its image and image controls, until row 13's Redraw box), **Captions**, **Dialogue**, the scene, its setting, the page's layout and "Take out of the comic".
- **Captions** come first, then **Dialogue**. Each line can be edited in place and removed, and captions have "Add caption" (REQ-019, REQ-020). In written comics, "Add line" asks for a character and the text (REQ-524-4).
- **Scene** is a field in written comics, holding what happens in the picture (REQ-524-5). In generated comics it is shown as text under "How the AI described this scene" (#801).
- **Setting chips** show year, place, time of day and season, localised (REQ-495). They are hidden for written comics, which have none.
- **Delete panel** sits beside the panel's name (#801). Its confirmation says that the images and this panel's character crops go too, and that the characters stay (REQ-013, REQ-323-5).

### Cast

Cast is a tab in the inspector, and the comic's characters also appear as a strip on the storyboard.

- From 48em the Cast tab lists a row per character: a small picture of its face (the first head crop, or its initials, in a Kit Avatar, hidden from screen readers), its name and an appearance count. Choosing one gives it an address and shows it in the right panel: the name, the look (structured for AI looks, free text for user looks) with Change look, one same-size head crop per panel with its number, and **New episode with this cast** (#807).
- A phone keeps a card per character in the Cast tab, with all of that, and **New episode** above them. Selecting a crop jumps to that panel (REQ-014, REQ-101-1).
- **Crop inspector**: a crop opens over the full panel image with the crop box drawn on it, next to the full-body crop (REQ-472-2, REQ-228-2). It has three actions. **Fix crop** asks the AI to find the character again, and its result replaces the crop (REQ-219). **Undo fix** goes one step back. **Not this character** needs confirmation and removes that panel from the character's appearances and references (REQ-497).
- Crops that were never stored show a dashed border and the label "Preview" (REQ-472-3).
- In written comics, **Add character** takes a name and a look of up to 500 characters (REQ-494-4). Generated comics show no add button. A one-line note explains that the AI casts generated comics.

![Every crop can be reviewed and fixed from the Cast tab](wireframes/cast-and-crop-inspector.png)

_Cast tab and crop inspector · wide layout_

A dashed crop is a preview that was never stored. The crop inspector opens over the workspace and has no address.

### Cover

- Selecting the cover in the storyboard puts it on the stage with the title drawn over it, as the reader shows it (REQ-283-5). It has the same actions and variant tabs as a panel image.
- The cover is drawn from the same box, "Redraw cover" or "Draw cover", opened by the bottom bar's Redraw too and anchored beside the cover on the canvas. It has **Redraw current**, on by default, instead of character references, and the same versions, Remove image and Restore previous (REQ-803-5).
- Removing the cover warns that Restore previous will no longer be available (REQ-413-7, REQ-413-9).

### Cover and settings and box looks

Cover and settings (#806, once Comic details) is the right panel while the cover is selected,
under the cover's own image actions; from 48em the Pages list links to it. A phone opens it as a
sheet from the Pages list, and so does a quick strip, which has no cover to select. Each change
applies at once: a text field (the title, a colour code) on Enter or when it is left, and Escape
puts it back.

- **Title**: a field; an empty title is refused next to it and the old one stays (REQ-398).

- **Read-only facts**, each with a lock icon: style (and custom description), source link, story, instructions and setting (REQ-97-4, REQ-372-4, REQ-105-1, REQ-495-3). Panel and character counts appear here too (REQ-297-1).
- **Image format** can be changed. The control warns when pages will no longer fit their layout and links to them (REQ-103-1, REQ-595-2).
- **Caption and speech-bubble looks**: two pickers, each with a live sample box, a corner radius and an optional colour well that takes #RRGGBB, plus "Use the look's colour" (REQ-498, REQ-540, #786). The sample also shows the title box, which uses the caption colours swapped (REQ-498-5).
- **View raw data** shows the comic's JSON (REQ-027).

![Comic details shows what is locked and what can still change](wireframes/cover-and-comic-details.png)

_Cover on the stage and the Comic details sheet · wide layout_

The locked facts carry a lock icon. Image format and the two box looks are the only things the sheet changes.

## AI operations, undo and errors

Every AI request uses one component, the **AI activity card**, so users learn one behaviour. It covers creating a comic or strip, the cover, a panel image, inserting a panel, fixing a crop, generating a style and checking a key (REQ-375, REQ-301, REQ-414, REQ-449).

### The activity card

- It appears in place of the thing being made: the composer or a crop. It does not take over the whole screen, so the user keeps their context.
- In the editor, a panel's image or the cover draws in the **status bar** above the bottom bar (#804), so the rest of the comic stays usable: on the canvas the panel is dimmed with "Drawing" and the time. Focus stays with the user while it draws, and moves to the new image when it ends only if the user is still where the drawing started; otherwise a screen reader hears "Panel n is ready". A failure stays in the status bar, with focus on "Try again", until the user tries again or closes it, whichever panel they select. On a phone the status bar sits along the foot of the screen on every tab.
- It shows a plain description ("Drawing panel 4, portrait and landscape"), elapsed time, Cancel, and **Notify me when done** (REQ-375-1, REQ-92).
- It also shows a fixed note: **"Stay in** **this comic.** **Leaving cancels it."** The requirements abort on navigation without asking (REQ-301-4), so this note is how users find out before they lose work. A request belongs to the comic, not to the panel. Moving between panels, pages and the cast keeps it running, and the storyboard marks the panel being drawn. Links are never made inert: the Back button can’t be, and a dead link tells a keyboard user nothing. In the composer, where no comic exists yet, the note says “Stay on this page”.
- Animation follows reduced-motion settings (REQ-301-6). The elapsed-time text is the progress signal, not a spinner.
- One request runs per comic at a time. While it runs, Generate elsewhere in that comic is unavailable and says why.

### Outcomes

| Outcome                   | What the user sees                                                                             | What is kept                                                           |
| ------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Success                   | The result appears in place, with a brief "Restore previous" offer when something was replaced | The new result, plus one previous version                              |
| Cancelled                 | The card closes, with no message                                                               | Everything as it was, inputs included (REQ-375-3)                      |
| Partial success           | The result, plus an inline note: "Landscape didn't work. Try again for landscape"              | The variant that worked (REQ-103-3, REQ-011)                           |
| Failure                   | An error card in place, with a plain reason, **Try again**, **Dismiss** and "Show details"     | All inputs, including the attached photo (REQ-447, REQ-354, REQ-185-2) |
| Notification (tab hidden) | A system notification naming the comic and panel, which opens it on click                      | No change (REQ-92)                                                     |

![One card covers every AI request, in place of the thing being made](wireframes/ai-activity-card.png)

_AI activity card · running, failed and partly done_

The three states share one frame, so the card looks the same wherever it appears. In the composer, the note reads “Stay on this page”.

### Error messages

Each provider failure gets its own plain sentence and a next step (REQ-009):

- **Rejected key**: "OpenAI didn't accept your key." The card includes a **Replace key** link that opens the key step inline.
- **Rate limited**: "OpenAI is busy or your limit is reached. Wait a minute and try again."
- **No image returned** (after the server's own retry): "The AI didn't return an image. Try again." (REQ-185-1).
- **Unusable answer**: a friendly sentence, with technical details behind "Show details" (REQ-185-2).

### Undo model

Tusch keeps one previous version for panel images, the cover and crops (REQ-048, REQ-413-3, REQ-219-3). The design shows this the same way everywhere:

- One control, **Restore previous**, in the same spot on the stage or crop inspector. It is shown only when a previous version exists.
- After any replacement, a short toast offers Restore previous, so the user does not have to look for it.
- Destructive actions with no undo use a confirmation that names what is lost. These are deleting a comic, a page, a panel, a cover or a saved style, and marking "Not this character". The confirm button repeats the action ("Delete comic"), never "OK".

## Reading, sharing and export

The Reader shows the finished comic and almost nothing else. All ways of getting a comic out of Tusch are grouped in one **Share and export** menu, worded by what the user wants to do rather than by file format.

### Reader

- The reader opens on the cover with the title over it. Panels follow page by page, and layouts are honoured on wide screens. Narrow screens show one panel at a time (REQ-87-2, REQ-496-5, REQ-496-6). A quick strip shows a single row under its title, with no cover (REQ-585).
- Chrome is limited to a slim top bar with **Back to editing**, **Download** and **Library**. It fades while reading and returns on scroll-up, tap or keyboard focus, and never fades while it holds focus (REQ-87-1).
- The **end card** says "The end" and gives the panel count. It repeats the three actions, plus **Make the next episode** to lead into the series flow (REQ-299-2, REQ-499-1).
- Empty panels show their text over an outlined frame, and missing files show a placeholder, never a broken image (REQ-87-4, REQ-036).

### Share and export menu

| Menu item                          | Result                                     | Note shown in the menu             |
| ---------------------------------- | ------------------------------------------ | ---------------------------------- |
| Download to read anywhere          | One self-contained `.html` file (REQ-88)   | "Works offline, no editing"        |
| Print or save as PDF               | The browser's print dialog, A4 (REQ-89)    | "Portrait images, white pages"     |
| Back up or move to another browser | A `.json` export with every image (REQ-90) | "Can be imported into Tusch again" |

The menu also has a privacy line: "Your comic stays in this browser until you download or export it." This turns the local-first model into a reason to trust Tusch.

![The Reader shows the comic, and one menu gets it out of Tusch](wireframes/reader-and-share.png)

_Reader, end card and the Share and export menu_

The end card repeats the top bar’s three actions and adds the way into the next episode.

### Import

- Import lives in the Library's New menu and on the empty Library, and dragging a `.json` file onto the Library also works.
- Import never overwrites. An existing comic is added as a separate copy, and the toast says "Imported as a copy" (REQ-493-2).
- Each refusal gets its own sentence: not a Tusch comic, damaged, made by a newer version of Tusch, or too big for this browser's storage (REQ-493-3 … REQ-493-6).

## Library and series

The Library is a shelf of covers. Series are shown as stacks, so a user can see at a glance which comics share a cast.

- **Header**: "Your comics" with the count (REQ-295-2), a primary **New comic** button, and a New menu with Quick strip, Write my own and Import.
- **Comic tile**: the cover, or a plain frame with the title when there is no cover. Under it are the title, then style and panel count, for example "Anime · 12 panels" (REQ-235, REQ-295-1). The cover and title are not links (REQ-235-1). The tile has two named actions, Read and Edit, so no control sits inside another and each is one step (REQ-001). The tile menu has New episode and Delete.
- **Series stack**: comics in a group appear as one stacked tile, labelled with the first comic's title and "3 episodes" (REQ-533-1, REQ-533-2). Opening the stack lists its episodes in the order they were made, with "New episode" at the end. When a group shrinks to one comic, that comic shows as an ordinary tile (REQ-533-5).
- **Delete** needs confirmation that names the comic and says its images go too. In a series, the confirmation says the next episode becomes the head (REQ-454-1, REQ-533-4).
- **Empty state**: the first-run choice described in "First run and settings" (REQ-003).
- **Loading**: the first four covers load at once and the rest load lazily, with fixed tile sizes so nothing shifts (REQ-235-3, REQ-039 CLS).

![Each tile has two named actions, and a series is one stack](wireframes/library.png)

_Library · tiles, series stack, menus and an open series_

Both menus are drawn open. A comic with no cover shows its title in a plain frame.

## Kids mode

Kids mode is a simpler kind of comic in which the child writes every word and the AI only draws. It has two goals: getting kids writing, and teaching them to give the AI clear instructions. It is a new requirement. It builds on the written comic (REQ-494, REQ-524), which already keeps the AI away from the text.

### Rules

| Rule                                                                                                                                 | Reason                                               | Builds on                                |
| ------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- | ---------------------------------------- |
| The AI never writes text. Generated comics, quick strips, AI-written panels, style generation and look rewrites are all unavailable. | The child does all the writing                       | Written comic (REQ-494, REQ-524)         |
| Images are drawn only from what the child wrote: scene, speech, boxes of words, character looks and their instruction                | The words have to matter for the picture             | REQ-524-6                                |
| Portrait only, with no format choice                                                                                                 | Fewer choices, and a good fit for tablets and phones | REQ-416                                  |
| No pages: panels read one after another, with no layouts and no "Not in comic" tray                                                  | Pages are an adult layout task                       | Stored as one panel per page (REQ-496-1) |
| No uploading of images                                                                                                               | The child makes pictures by describing them          | Turns off REQ-584                        |
| Every image and the cover can be redrawn with an instruction                                                                         | Teaches talking to the AI                            | REQ-015, REQ-016                         |
| Instructions never change the looks the child wrote                                                                                  | The child's words stay theirs                        | REQ-524-7                                |

**Kept, in simpler form:** title, style (a short list), characters with a name and a look, scenes, speech, boxes of words, cover, Reader, download and print. **Hidden:** comic instructions, image format, crop tools, box looks, JSON export and raw data. Character references are still sent automatically, so characters keep looking the same.

### Starting a kids comic

The composer has one short form with three questions:

1. **What's your comic called?** (required)
2. **Pick a style**, shown as large example pictures. The list is 6 presets, with no Custom style: Watercolour storybook, Crayon drawing, Pixel art, Anime, Pencil sketch and Pop art.
3. **Who is in your story?** At least one character, with a name and "What do they look like?" written in the child's own words (up to 500 characters).

**Start writing** opens panel 1. No key prompt appears for the child, because the grown-up sets the key up beforehand.

### Writing a panel

![Kids write every word; the AI only draws](wireframes/kids-panel.png)

_Kids mode panel screen · portrait, write first, then talk to the AI_

- **Write first, then draw.** The panel screen has three numbered steps: what happens, who is in it, and what they say. Guiding questions sit under the scene box ("Who is there? Where are they? What happens?"). They are prompts for the child's own thinking, not AI suggestions.
- **Draw my picture** appears on a panel with no image. It becomes available once the scene has at least 5 words, in English and Swedish, so drawing is a reward for writing.
- **Your story so far: 142 words** is shown as encouragement and counts every word the child wrote in the comic.
- **Boxes of words** (captions) and speech are typed by the child, and drawn on the picture in the reader.

### Talking to the AI

Redrawing with an instruction is the part that teaches. It is designed as a conversation the child can see.

- **Talk to the AI** is a free text field under the picture. The child says what to change, then presses **Redraw my picture**.
- **Tip chips** (Colours, Size, Where, Feelings) add a sentence starter to the field, such as "Make the … colour …". The child finishes the sentence, so the chips never write the instruction for them.
- After a redraw, the old and new pictures are shown side by side with **Keep the new one** and **Go back to the last one**. Comparing them shows the child how their words changed the picture. This uses the existing one-step Restore previous (REQ-016).
- **Last time you asked: …** is shown under the field, so the child can see what they said and try saying it differently.
- Failures use plain, kind words: "The AI couldn't draw that. Try saying it a different way." Retry keeps their instruction (REQ-447).

### Reading

The Reader shows the portrait cover, then one panel after another, as it does on narrow screens (REQ-496-6, REQ-585-5). The end card says "The end" and adds "You wrote 142 words". Download and print work as for any comic.

### Decisions for kids mode

- **A fourth kind of comic.** A kids comic lives in the normal app, beside generated, strip and written comics. There is no locked mode and no PIN. It starts from the composer and the Library’s New menu.
- **Library.** There is one shared Library. A kids comic’s tile carries a “Kids” badge.
- **Safety.** Every image prompt in a kids comic gets kid-safe wording, on top of OpenAI's moderation. A refused picture shows a gentle message.
- **Styles.** Six presets and no Custom style, because style generation is AI-written text.
- **Word threshold.** Five words before Draw my picture, the same in English and Swedish.
- **Timing.** Kids mode is built after the first release, as its own set of issues.

## Responsive, accessibility and localisation

The non-functional targets are fixed (REQ-035 … REQ-040, REQ-383-1). This section gives the design decisions that meet them.

### Narrow screens (down to 320 px)

- The workspace becomes three tabs, **Pages**, **Panel** and **Cast**. A drawing's status bar stays along the foot of the screen on whichever tab is active (#804).
- The generate drawer becomes a bottom sheet. The stage keeps the image on screen above it.
- The storyboard shows one page per row, with a "Move to…" menu instead of drag, because drag is unreliable on touch and at small sizes.
- The composer's style grid becomes two columns. More options stays closed.

![On narrow screens the workspace becomes three tabs](wireframes/workspace-narrow.png)

_Workspace on a narrow screen · Pages tab, Panel tab, Generate sheet_

The status bar stays at the foot of the screen whichever tab is open, and the image stays above the Generate sheet.

### Accessibility

- Every drag action has an equivalent through a menu or keyboard: moving panels, reordering and choosing references (REQ-037).
- Focus goes to the result after each AI request: the new image, the new panel, or the error card's first action. The activity card announces start, finish and failure politely. Focus is never left on a removed element.
- Captions and speech in the stage and reader are real text, not baked into images, so they can be read aloud and translated.
- Colour is never the only signal. The layout warning, "Not in comic" trays and Preview crops each carry an icon and text.
- User-picked box colours keep the black-or-white text rule for contrast (REQ-540-2). App colours are tested at 4.5:1 for text and 3:1 for focus rings in both themes.

### Localisation

- Design for Swedish string length. Labels can wrap to two lines, and buttons never truncate.
- Numbers and dates use the language's formatting, for example "10 000" (REQ-307-1). Time of day and season use the localised words (REQ-495).
- All copy in this proposal is a starting point. Final strings are needed in English and Swedish before build (REQ-342-2).

## Building it with Effect UI

Each screen in this proposal becomes an Effect UI Component. The headless modules in `effect/ui/kit` provide keyboard, focus and ARIA behaviour, and Tusch provides its own markup and styles. Effect UI is in public preview and ships in the `effect` package from 4.2.0 ([Effect UI](https://ui.effect.website/), read 2026-12-16).

The full code quality requirements for the Effect stack are in [Engineering requirements](engineering-requirements.md). The parts that change this design are under "Where the code requirements change this design" below.

### Architecture

- **Components.** Each region is a Component with its own Model, Messages, `update` and `view`, built with `Html.component`. The workspace is the parent of Storyboard, PanelStage, Inspector and PageMode. Props flow down and events flow up, which matches the select-in-storyboard, show-in-stage design.
- **Routing.** The addresses in "Information architecture" become typed `Route`s, with Schema-typed path params: comic id, panel id and page number. The browser uses `BrowserRouter.layer`, and tests use `Router.memory`. Not-found handling (REQ-024) lives in the route decoder.
- **Local data as a service.** The comic repository (localStorage snapshot and OPFS files) is an Effect service, provided to the app with `Component.provide`. The Zod schemas in `src/lib/types` are ported to Effect Schema, and must decode today’s stored snapshot unchanged (REQ-022, REQ-025, REQ-026).
- **Shared state.** The open comic is exposed to the workspace's children with a Provider (`shares`), so the storyboard, stage and inspector all read one Model without prop drilling.
- **Queries.** `Query.Service` caches key status and the model lists (REQ-030, REQ-031), with `AsyncResult` states for loading, success and failure.
- **AI operations as Commands.** Each long request is a Command running in a fiber. **Cancel** interrupts that fiber. The workspace Component owns these Commands, so a change of panel or page inside the comic leaves them running. Leaving the comic unmounts the workspace and interrupts them (REQ-301-4, REQ-414-6). Elapsed time is a Subscription on a clock. Retry runs the same Command again with the same inputs (REQ-447).
- **Code splitting.** `Component.lazy` loads the workspace, page mode, reader and kids mode on demand, to stay inside the Library's LCP and TBT budget (REQ-039).
- **Tests.** Every requirement is a playwright-bdd scenario run by keyboard against a production build, with the AI mocked. Effect tests (`it.effect`, `HtmlPlay`) cover each `update`, Command and workflow, using test Layers and `Router.memory`. Both locate elements by role and translated name, never by CSS class.

### Kit modules by screen

| Tusch UI           | Kit modules                                                                                                                                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Global navigation  | NavigationLinks, Menu (the New menu)                                                                                                                                                                                                                                |
| Library            | a plain grid with lazy-loaded covers (no virtual list: a library holds tens of comics, and each one stays in the page for screen readers and find-in-page), ContextMenu and Menu (tile actions), AlertDialog (delete), FileDrop (drag-in import), Toast and Toaster |
| Composer           | Tabs (modes), Form, Fieldset, Field, Input, NumberField (panels, 1–100), RadioGroup (image format), Collapsible (More options), RadioGroup with ListNavigation (style grid), AlertDialog (delete saved style)                                                       |
| Storyboard         | SortableGroup and SortableList (panels across slots, trays and pages), Menu (Move to…), Toolbar                                                                                                                                                                     |
| Page edit mode     | SortableGroup, ToggleGroup (layouts, Preview as), Toolbar, AlertDialog (unsaved layout on leave)                                                                                                                                                                    |
| Panel stage        | Tabs (Portrait and Landscape), Drawer (Generate drawer, a bottom sheet on narrow screens), FileDrop (upload and attach photo), Switch (use current image), Toolbar, Tooltip                                                                                         |
| Inspector and cast | Tabs (Panel and Cast), Accordion (AI scene description), Input, Combobox (speaker for a new line), Avatar (head crops), PreviewCard (crop on hover), Dialog (crop inspector), AlertDialog (Not this character, delete panel)                                        |
| Comic details      | Drawer, Select (caption and speech looks), Field with Input (#RRGGBB colour), Switch (own colour on or off)                                                                                                                                                         |
| AI activity card   | Progress (indeterminate, with elapsed time), Collapsible (Show details), Toast (Restore previous offer)                                                                                                                                                             |
| Reader             | ScrollArea, Swipe (one panel at a time on narrow screens), Menu (Download)                                                                                                                                                                                          |
| Settings           | Form, Field, Input (key), Select (models), ToggleGroup (language), RadioGroup (theme)                                                                                                                                                                               |
| Kids mode          | Button (tip chips), a persistent alert (kind error messages)                                                                                                                                                                                                        |

### What Tusch has to supply

- **Design tokens and styles.** The kit is headless and has no theme system. Tusch's own tokens live in src/styles/tokens.css, in OKLCH: comic red, sunny yellow and pop cyan on warm paper, Inter for text and Bangers for headings, in light and dark. They must meet the contrast targets (REQ-038, REQ-040). The wireframes in this proposal are deliberately neutral and take these tokens in the visual design.
- **Box looks.** The comic's caption and speech styles (`boxLooks.ts`) stay as Tusch's own code. They render inside the stage, the page canvas and the reader, and in the downloaded HTML, which has no script (REQ-88-2). The browser builds that file, with a standalone stylesheet that imports the same tokens file.
- **The canvas parts.** The page canvas, the crop box overlay and the storyboard's layout grids are custom markup. They use the Sortable and Positioning primitives for behaviour.

### Where the code requirements change this design

Most of the brief fits the proposal as it is. Several rules add work to the design.

| Code requirement                                                    | Effect on this proposal                                                                                                                                | Resolution                                                                                                                                                                                                         |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Long AI work shows progress                                         | The old modal progress dialog is not carried over                                                                                                      | Progress shows in place, in the AI activity card, with elapsed time and Cancel. A request keeps running while the user moves inside the comic. Leaving the comic cancels it with no prompt (REQ-301-4, REQ-414-6). |
| Errors persist as an Alert until the next submission, never a toast | Already true of the error card. The kids mode row in "Kit modules by screen" listed a toast, and is now an alert                                       | Toasts are used only for non-errors: the Restore previous offer and "Imported as a copy". Restore previous also stays on the stage, so nothing depends on the toast                                                |
| One breakpoint, `min-width: 48em`, mobile first                     | The narrow layouts all switch at 48em: workspace tabs, bottom-sheet drawer, page-strip arrows. Three workspace columns are tight at 768 px             | Use container queries inside the workspace. The inspector sits under the stage until the workspace is wide enough for three columns                                                                                |
| E2E is keyboard only, with no clicks                                | Every drag needs a keyboard path. That is already in the design, through Move to… in the storyboard and page mode                                      | Scenarios for moving panels, choosing layouts and reference crops use Move to…, ToggleGroup and arrow keys                                                                                                         |
| Every control is a Kit component                                    | The page canvas, crop overlay and layout grids are custom markup                                                                                       | Only the drawing is custom. Selecting a slot, editing a caption in place and moving a crop use Kit components such as Toggle, Popover with Input, and Sortable                                                     |
| Messages are plain words, with no symbols                           | Tip chip starters such as "Make the … colour …" use placeholder symbols                                                                                | Write starters as plain words the child completes, such as "Change the colour of". Draw any icon in the view, hidden from screen readers                                                                           |
| Every view is in the views registry                                 | New views: composer modes, workspace (panel, cover, cast), page mode, crop inspector, comic details, settings, and the kids composer, panel and reader | Each goes into the registry, so axe, Tab order, 320 px and screenshot checks cover it                                                                                                                              |
| A scenario is a requirement, approved before tests                  | Page mode, kids mode, the activity card and the composer are new behaviour                                                                             | Write `REQ-<issue>-<n>` scenarios for each from this proposal, and get them approved before building                                                                                                               |
| A duplicate submit must not run twice                               | Every AI action, including Redraw my picture                                                                                                           | Each AI action's `update` issues nothing while the Model says one is running (no overlap mode ignores repeats, `docs/rules/styling.md`, "Kit notes"). Cancel interrupts the fiber                                  |
| One persistence write per domain command                            | Page mode Save, each panel move, and Keep the new one in kids mode                                                                                     | Each is one domain command and one snapshot write                                                                                                                                                                  |
| The server is stateless and exposes only used endpoints             | "The AI never writes text in kids mode" can't be enforced by the server                                                                                | Enforce it in the client contracts: a kids comic's Schema allows only image Commands. A scenario proves no text endpoint is called.                                                                                |

### Risks and checks

- **Public preview.** Pin the `effect` version and plan for API changes. The per-module APIs are documented in `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/90_ui`, not on the website.
- **Accessibility is not certified.** The kit covers keyboard, focus and ARIA but claims no WCAG conformance, so the axe, keyboard and 320 px checks stay as release gates (REQ-035, REQ-037).
- **Platform requirement.** The AI proxy is one Effect HttpApi, deployed as a single Vercel Function beside a static Effect UI client, with no server rendering. The existing server code and its scenarios need porting from SvelteKit. The rules about keys, cookies and Sentry hold either way (REQ-029, REQ-185-3).
- **Offline and install.** Confirm that the service worker and manifest set-up works with Effect UI's browser host and lazy chunks (REQ-93). Confirmed in #631: the build writes every chunk into the worker's precache list (`architecture.md`, "Installed app and offline").

## Delivery plan

v1 has no production users, so v2 is a full rebuild that is released once, when it is complete. The only v1 data to keep is the comics that test users saved. The stack is Effect and Effect UI, with no fallback. Phase 1 builds the riskiest parts first: `effect` 4.2.0 was published on 2026-12-02 (npm), two weeks before this proposal.

| Phase                  | Builds                                                                                                                                                                                                                                                                                                                         | Done when                                                                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0. Ground rules        | The requirement pass, and the rules docs for the new stack                                                                                                                                                                                                                                                                     | Every scenario is marked carried, reworded or retired, and the reworded ones are approved                                                                                                                |
| 1. Foundations         | v1’s app code removed. The skeleton as a static client and one Vercel Function, the static checks, tokens and cascade layers, the Schema port with snapshot tests, the persistence, asset and AI services, the HttpApi, the app shell and routes, the views registry, install and offline, and stories for the risky Kit parts | An empty Library renders from a v1 snapshot. axe, keyboard-only and 320 px pass on it. Install and offline work (REQ-93). SortableGroup moves an item between two lists by keyboard. CI runs v2’s checks |
| 2. First comic         | Settings, first run, the AI activity card, the composer in Full comic mode, the workspace shell, the Library                                                                                                                                                                                                                   | A user makes a comic, cancels one, and finds the comic in the Library                                                                                                                                    |
| 3. Edit                | Workspace: panel images and the Generate drawer, variants, upload, restore, panel text, Cast and crops, cover, Comic details, the narrow layout                                                                                                                                                                                | Their carried scenarios pass                                                                                                                                                                             |
| 4. Read and share      | Reader, download, print, export, import                                                                                                                                                                                                                                                                                        | Their carried scenarios pass                                                                                                                                                                             |
| 5. Pages               | Storyboard pages and page edit mode                                                                                                                                                                                                                                                                                            | The REQ-593, REQ-594 and REQ-595 scenarios pass                                                                                                                                                          |
| 6. More ways to create | Quick strip, Write my own, New episode and series, custom and saved styles                                                                                                                                                                                                                                                     | Their carried scenarios pass                                                                                                                                                                             |
| 7. Release             | Error monitoring, Bombadil, the web vitals audit, screenshot baselines                                                                                                                                                                                                                                                         | Every carried and reworded scenario passes, and no v1 scenario is still parked                                                                                                                           |

Creating comes before reading because every scenario makes its comic through the UI. Kids mode is built after phase 7, as its own set of issues.

**Rules for the issues**

- One issue is one slice a user can reach, with its scenarios. It lists the REQ ids it carries, rewords and retires.
- v1’s feature files stay when its code is removed. Each phase brings its scenarios back as it builds their screens.
- A carried scenario keeps its id and its words. Only its step definitions and page objects are rewritten. A reworded scenario is written by the agent and listed for review after the fact.
- The first issue is the requirement pass. It marks each of the 458 requirement ids tagged in the repository as carried, reworded, retired or new. This proposal cites about 170 of them.
- Changes to `.github/`, `.claude/` and `peppeli.config.json` are one human issue, done before production. That covers CI for v2, the agents’ rules for the new stack and the Vercel set-up. No other issue waits for it.
- The prototype tests in “Validation plan” run during phases 0 to 2, so the workspace issues are written from tested flows.

**When an agent hits a problem.** It decides and carries on, and stays inside Effect: where a Kit module falls short, Tusch writes that part itself. Its comment lists the options, marks the one it took and mentions Erik.

### Saved comics from v1

Test users have v1 comics in their browsers, and v2 runs on the same origin. Those comics must open in v2.

- **Comics.** v2 decodes the v1 `comics_db` snapshot at version 2, and the version 1 and unversioned formats that v1 still reads. Snapshots saved from v1 are fixtures in the Effect tests.
- **Images.** OPFS file names and folders stay as they are, so no image is copied or renamed.
- **Everything else is set again**: the key, the models, saved styles, global instructions, language and theme.
- Old addresses get no redirects, and an installed v1 gets no update path.

### Scenarios this design rewords

These scenarios name a v1 control, so their behaviour is kept and their words change. They were found by reading the scenarios this proposal cites. The requirement pass completes the list.

| Scenario                        | Says today                                                               | Becomes                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| REQ-375-1, REQ-301-2, REQ-414-7 | A modal progress dialog that holds focus on “Cancel generation”          | The in-place AI activity card, with focus rules rewritten for a card that doesn’t trap focus |
| REQ-301-4                       | Going back from the panel page aborts the generation                     | Leaving the comic aborts it, and moving between panels doesn’t                               |
| REQ-001, REQ-235-1              | Each card has a “Read” link, and its cover and title are not links       | Kept: the tile has Read and Edit actions                                                     |
| REQ-419-1                       | A “Theme” menu in the header                                             | The Appearance group in Settings                                                             |
| REQ-87-1                        | “Back” and “View comic” links on the comic page                          | Read in the workspace top bar, and Library in global navigation                              |
| REQ-372-4                       | “Comic settings” show the instructions                                   | The Comic details sheet shows them                                                           |
| REQ-594-3, REQ-594-4            | “Save the pages” on the comic page, with a row per panel under each page | The Save bar in page edit mode, and Move to… on storyboard thumbnails                        |
| REQ-033                         | Each route’s form action map                                             | The HttpApi exposes only the endpoints the UI calls                                          |

## Open questions and validation

### Requirement changes worth considering

The design works within today's requirements. These changes would remove the biggest sources of friction, and each needs a decision before build:

| Requirement today                                       | Friction it causes                                          | Suggested change                                                                                                                                             |
| ------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Leaving a page aborts generation (REQ-301-4, REQ-414-6) | A user can lose a long, paid request by clicking a link     | In v2.0, keep requests running while the user moves around the comic. Later, keep them running across the whole app and show them in a global activity tray. |
| Comic instructions are read-only (REQ-372-4)            | A mistake can't be fixed without making a new comic         | Allow edits that apply to future generations only                                                                                                            |
| Generated comics can't add characters (REQ-494-8)       | Users can't bring in a missing person                       | Allow adding a character with a user look to any comic                                                                                                       |
| Page layouts need an explicit save (REQ-594-3)          | This is the only non-autosaved edit, and it is easy to miss | Autosave layouts, with Restore previous like everything else                                                                                                 |
| One undo step for images and crops                      | A second regeneration loses the first image for good        | Keep a short history, for example the last 3 versions, within storage limits                                                                                 |

Recommended: take the first row into v2.0 within one comic, because it decides which Component owns AI requests. Keep the explicit Save for layouts, held in page edit mode only. The other three rows add stored data and can follow v2.0 without rework.

### Open questions

- Should the composer show an estimated cost or image count before Make comic? This matters most for "Both" formats and high panel counts.
- Is "New episode" the right name for making a comic from another comic's characters, or does "Same cast, new comic" test better for New story mode?
- Is OPFS storage usage worth surfacing, for example "Using 240 MB of this browser's storage", before imports fail for size?

### Validation plan

1. **Clickable prototype** of four flows: first run to first comic, fixing a wrong character crop, rearranging pages, and continuing a series.
2. **Moderated tests with 5–6 people** who have not used Tusch, in English and Swedish, including one keyboard-only and one screen-reader session.
3. **Measures**: time from landing to a first readable comic; success fixing a crop without help; whether people notice the unsaved-layout bar; and whether anyone leaves during a generation by mistake.
4. **Rewrite the presentation-only scenarios** listed in the requirement index against the chosen design. Keep the functional REQ ids as they are.
