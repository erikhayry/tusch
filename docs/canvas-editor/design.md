# Canvas editor: design spec

The design behind the epic "Canvas editor and the Effect UI look". It was agreed with Erik on 2026-12-20 in a clickable prototype. The screenshots in `screenshots/` are captures of that prototype, at 1440 × 900 (phone: 390 × 844).

**What wins when things disagree:** approved scenarios, then the rules in `docs/rules/`, then this file, then the pictures. Where this design changes `docs/v2/ux-proposal.md`, this file wins.

**What the pictures don't prove:** the prototype shows one generated, portrait-only comic with made-up data. The style thumbnails are stand-ins: keep the app's own pictures. "Must keep" below lists what the pictures leave out. A feature missing from a picture is not removed.

## The idea

Tusch should feel like a desktop design tool, not a website. Four rules:

1. **The whole comic is the workspace.** Cover, pages and spare panels lie side by side on one canvas. It replaces the storyboard, the panel stage and page edit mode.
2. **The page never scrolls.** The canvas moves and zooms. Only the insides of panels, dialogs and lists scroll.
3. **Where a control goes:** things you adjust while looking at the comic go in a side panel. One-off actions go in a small popover next to what they change. Modal dialogs are only for starting, deleting or app settings.
4. **The comic is the most colourful thing on screen.** Controls are neutral. Black marks the main action, blue marks what is selected.

## Look

Taken from Effect's own pages (`repos/effect/examples/ui/launch/src/styles.css` and `showcase/kit.css`). The Kit is headless, so these are our styles, in `src/styles/tokens.css`.

### Colours

| Role           | Light                        | Dark                         | Used for                                     |
| -------------- | ---------------------------- | ---------------------------- | -------------------------------------------- |
| Background     | `oklch(1 0 0)`               | `oklch(0.141 0.005 285.823)` | Panels, dialogs, inputs                      |
| Text           | `oklch(0.21 0.006 285.885)`  | `oklch(0.985 0 0)`           | Text, and the main button's fill             |
| Muted          | `oklch(0.967 0.001 286.375)` | `oklch(0.21 0.006 285.885)`  | Selected rows; the canvas in light           |
| Muted text     | `oklch(0.442 0.017 285.786)` | `oklch(0.705 0.015 286.067)` | Labels, hints                                |
| Card           | `oklch(0.985 0 0)`           | `oklch(0.175 0.005 285.85)`  | Popovers, menus, the library's side panel    |
| Divider        | `oklch(0.92 0.004 286.32)`   | `oklch(0.274 0.006 286.033)` | Decorative lines only                        |
| Control border | `oklch(0.64 0.015 286)`      | `oklch(0.49 0.015 286)`      | Inputs, outline buttons, switches            |
| Accent         | `oklch(0.55 0.2 270)`        | `oklch(0.55 0.2 270)`        | Selection, checked states, active tab, focus |
| Accent text    | `oklch(0.55 0.2 270)`        | `oklch(0.74 0.14 270)`       | Text and focus rings in the accent colour    |
| Danger         | `oklch(0.53 0.2 27)`         | `oklch(0.7 0.18 27)`         | Delete, errors                               |
| Positive       | `oklch(0.5 0.14 150)`        | `oklch(0.7 0.14 150)`        | The "done" dot                               |

> **Contrast trap.** Effect's own border greys are 1.3:1 and 1.5:1 on white, and `src/styles/tokens.test.ts` requires 3:1. That is why **Control border** is darker here than in the screenshots. Use the light Divider only where a line carries no meaning. Effect's danger and positive colours also fail as text on dark, so the dark values above are ours. The test decides: if a pair fails, adjust our value, never the test.

### Everything else

- **Fonts:** Inter for text, JetBrains Mono for numbers and small labels (layout names, timers, zoom, px values), Bangers only for the wordmark and for comic titles. Add `@fontsource-variable/jetbrains-mono`; fonts stay on our own origin (REQ-294-5).
- **Type:** 14 px controls and body, 12 px labels and hints, 11 px mono labels, 16 px dialog titles, 26 px library heading. Text fields stay at least 16 px on narrow screens (REQ-294-6).
- **Radius:** 4 px inside a group, 6 px buttons and inputs, 7 px cards, 8 px panels, popovers and dialogs. The comic's own boxes don't use these.
- **Control height:** 32 px with a mouse, 44 px on touch. Never under 24 px (REQ-323-6).
- **Shadow:** popovers and menus `0 6px 16px -8px rgb(0 0 0 / 0.5)`; dialog backdrop `rgb(0 0 0 / 0.3)`.
- **Icons:** [Lucide](https://lucide.dev), 16 px, 2 px stroke, as inline SVG hidden from screen readers.
- **Wordmark:** "TUSCH" in Bangers, in the text colour.

### Buttons

| Kind    | Look                          | When                                            |
| ------- | ----------------------------- | ----------------------------------------------- |
| Primary | Black fill (white in dark)    | One per region: Redraw, Create comic, Add panel |
| Outline | Control border on background  | Most buttons                                    |
| Ghost   | No border until hover         | Icon buttons and toolbars                       |
| Danger  | Danger-coloured icon or label | Delete; the confirm button in an AlertDialog    |

## Kit modules

| In Tusch                                   | Kit module                                |
| ------------------------------------------ | ----------------------------------------- |
| Pages / Cast                               | `Tabs`                                    |
| A page's panels in the list                | `Collapsible`                             |
| Image format, page layout                  | `ToggleGroup`                             |
| Redraw current                             | `Toggle`                                  |
| Redraw and Add panel boxes                 | `Popover` with `Field`                    |
| Export, "Move to…", tile menu              | `Menu`                                    |
| New comic, Settings, crop inspector        | `Dialog`                                  |
| Delete, "Not this character"               | `AlertDialog`                             |
| Caption and speech look                    | `Select`                                  |
| Corner radius                              | `Slider`                                  |
| Own colour                                 | `Switch` with `Field` and `Input`         |
| Number of panels                           | `NumberField`                             |
| Continue / New story, language, appearance | `RadioGroup`                              |
| Done messages                              | `Toast`                                   |
| Failures                                   | An Alert in the status bar, never a Toast |
| Bottom bar                                 | `Toolbar` with `Separator`                |
| Cast pictures                              | `Avatar`                                  |
| A panel on a phone                         | `Drawer`, `swipeDirection: 'down'`        |
| Icon-only buttons                          | `Tooltip`                                 |

The canvas surface (moving, zooming, page frames) is custom markup. Selecting, opening and moving things on it still uses Kit primitives (`docs/rules/styling.md`, "The Kit wins").

## Screens

### Editor

![Editor with a panel selected](screenshots/02-editor-panel.png)

- **Canvas.** The cover first, then the pages in order, each labelled with its name and layout. Spare panels sit in a dashed "Not in comic" area under the cover. Panels are drawn with their captions and speech in the comic's own looks.
- **Moving around.** Drag the empty canvas to move. Minus, plus and the percentage (which fits the comic to the window) zoom. Choosing a panel in the list, or tabbing to it, brings it into view.
- **Selecting.** A click on a panel selects it, outlines it in blue and shows it in the right panel. A click on the empty canvas or the cover shows "Cover and settings". The address changes as today.
- **Left panel (244 px).** Library button, comic title, "Saved in this browser", a hide button. Tabs **Pages** and **Cast**. At the bottom, Add page and Settings.
- **Right panel (268 px).** Read and Export at the top, then whatever is selected.
- **Bottom bar.** Redraw (Draw for a panel with no image), Add panel, Undo, Redo, zoom.

![Both side panels hidden](screenshots/10-side-panels-hidden.png)

**Hiding the side panels** leaves the title, Read, Export and the bottom bar. The choice is remembered in this browser.

![Moved and zoomed](screenshots/11-moved-and-zoomed.png)

### Panel selected

The right panel shows, in order: name and Delete, Redraw (Draw with no image), Captions, Dialogue, Scene, Layout of the page, Take out of the comic. Text saves as you type, as today. The picture shows one caption and one line: a panel can have several of each, with add and remove for both.

![Redraw box](screenshots/01-editor-redraw.png)

**Redraw box.** It opens beside the page, never over the selected panel when there is room. It holds:

- an instruction field ("What should change?"). With no image yet, the scene and "Anything to add? (optional)" instead (#983)
- **Redraw current**, on by default. On: the current image goes along as the starting point. Off: the AI draws a new picture from the scene. Hidden when the panel has no image
- Photo (up to 4), and Upload your own image instead
- one chip per character with the crop to use as reference. The picture leaves these out; they are required (REQ-323-4, REQ-439)
- a primary button, "Redraw" or "Draw"

![Panel taken out of the comic](screenshots/06-not-in-comic.png)

**Take out of the comic** moves the panel to its page's tray and leaves an empty slot. **Put back in the comic** uses the next empty slot. Dragging and "Move to…" keep working.

![Layout changed](screenshots/07-change-layout.png)

**Layout** is changed here and applies at once. Panels that no longer fit move to "Not in comic". Only layouts that fit the image format are offered (REQ-595-1); there are five in all, the picture shows three.

![Add a panel](screenshots/08-add-panel.png)

### Drawing and failures

![Drawing a panel](screenshots/12-drawing.png)

The panel being drawn is dimmed, with "Drawing" and the time on it. A status bar above the bottom bar says the same and has Notify me and Cancel generation. Everything else stays usable. The note that leaving the comic cancels the drawing must be visible in the status bar (REQ-301-1).

![Drawing failed](screenshots/13-drawing-failed.png)

A failure stays in the same place until the next try or Close. It is an Alert, takes focus on "Try again" (REQ-447-5), and has Show details. When a drawing is done, a toast offers Restore previous, and the panel's Redraw box offers it too.

### Cover and settings

![Cover and settings](screenshots/03-cover-and-settings.png)

This replaces the Comic details sheet, so looks change while you see the comic. In order: the cover's own image actions, Title, Image format, Caption look, its corner radius and own colour, the same three for speech, then the read-only facts (style, source, story, instructions, setting, counts) and View raw data. Changes apply at once, with no Save button.

![Own radius and colour](screenshots/04-own-looks.png)

**Corner radius** is new: 0 to 24 px, separate for captions and speech.

- Unset means the look's own shape. The slider then shows that shape's value, and an oval look shows 24.
- Setting it overrides the look. A small reset button goes back to the look's own.
- It stays when the user picks another look, as an own colour does.
- The cover's title box follows the caption's radius (as REQ-498-5 does for colour).
- The canvas, the Reader, the downloaded file and print all draw it the same.

### Cast

![A character](screenshots/05-cast.png)

The Cast tab lists the characters with a face and how many panels they are in. Choosing one shows the look and the panels it appears in, and offers a new episode with the same cast. A crop opens the crop inspector as today.

### Export and reading

![Export menu](screenshots/09-export.png)

The menu has the three ways out plus the line "Your comic stays in this browser until you download or export it."

![Reader](screenshots/22-reader.png)

The Reader keeps its own behaviour. Only its bar and end card take the new control styles.

### Library

![Library](screenshots/14-library.png)

A side panel with the wordmark, filters, Import and Settings. The main area has five ways to start, then the comics. Keep the heading "Your comics" with its count, the Read, Edit and menu actions on each tile, and the stacks for series: the picture leaves them out.

### New comic

![Full comic](screenshots/15-new-full-comic.png)

One dialog in three columns: the kind of comic, the style, the rest. It opens over whatever the user was looking at. `/new` and its `mode` and `episodeOf` links keep working and open it over the library. Typed text survives switching kind.

- The button is dimmed until the form can be sent, and a line above it says what is missing. It can still be pressed and focused, and then shows the field errors as today.
- "Number of panels", "Image format" and "Instructions" show directly. There is no "More options".

![Creating](screenshots/16-new-creating.png)

While the AI writes, the footer shows the time, "Stay on this page. Leaving cancels it." and Cancel generation. What was typed stays visible.

| Kind              | Picture                                                  | Fields                                                                 |
| ----------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| Quick strip       | [17-new-quick-strip](screenshots/17-new-quick-strip.png) | Source, style                                                          |
| Write it yourself | [18-new-written](screenshots/18-new-written.png)         | Title, style, image format                                             |
| New episode       | [19-new-episode](screenshots/19-new-episode.png)         | Cast (shown), story, style, format, instructions; or write it yourself |
| Kids comic        | [20-new-kids](screenshots/20-new-kids.png)               | Title, one of six styles, characters                                   |

### Settings

![Settings](screenshots/21-settings.png)

A dialog over the current screen. `/settings` keeps working and opens it over the library. The picture is a sketch: keep every field, hint and check that Settings has today (key, both models, counter, language, appearance).

### Dark

![Dark](screenshots/23-dark.png)

Dark follows the same roles. Comic pages stay white, because that is the paper.

### Phone

| The comic                                | A panel                                  |
| ---------------------------------------- | ---------------------------------------- |
| ![Phone](screenshots/24-phone-comic.png) | ![Panel](screenshots/25-phone-panel.png) |

Under `48em` there is no canvas to move. Pages stack and scroll. A tap on a panel opens its sheet, with the image still visible above. A bar at the bottom has Pages, Cast and Add panel. The status bar sits above it.

Between a phone and about 70em wide, start with the side panels hidden, and open them over the canvas.

## Must keep

These work today and are missing or simplified in the pictures. Losing one is a bug.

- **Panels:** several captions and lines each, the speaker choice, the setting (year, place, time of day, season), "How the AI described this scene", the panel's title and position, Previous and Next.
- **Images:** portrait and landscape versions, making or removing one version, Restore previous, reference crops, up to 4 photos, upload, "Needs an image" notes.
- **Pages:** all five layouts, the note when a layout no longer fits, adding a panel into an empty slot or before the first panel, "Move to…" for keyboards, drag and drop, deleting an empty page, editing a caption directly on the page (REQ-720-1).
- **Cast:** changing a look, adding a character to a written comic, the crop inspector with Fix crop, Undo crop fix, the crop box and Not this character.
- **New comic:** custom style, generating a style, saved styles, the character counter, dropping a file to import.
- **Library:** first-run welcome with the key step, stacks, the Kids badge, delete with its confirmation.
- **Everywhere:** Swedish, keyboard only, 320 px, offline, no flash of the wrong theme, notifications, the kids screens.

## Not part of this

- A search or command palette. It was tried and removed on purpose.
- New AI abilities, a history of versions, or anything on the server.
- Redesigning the kids' own panel, cover and reader screens. They only take the new colours and controls.
