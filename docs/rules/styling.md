# Styling

Tusch's UI is built from the Effect UI Kit (`effect/ui/kit`), which is headless:
it gives keyboard, focus and ARIA behaviour, and Tusch gives the markup and the
styles. The CSS is plain CSS: CSS Modules, cascade layers and Tusch's own tokens.
`docs/v2/ux-proposal.md` is the design.

## The Kit wins

- Every control, surface and feedback state is a Kit component. Never hand-build
  something the Kit has.
- Where a Kit module falls short, write that part in Effect UI, and record it
  under "Kit notes". The page canvas, the crop box overlay and the storyboard's
  layout grids are custom markup, but their behaviour still comes from Kit
  primitives (Sortable, Positioning, Toggle, Popover).
- Kit state is styled through the ARIA and data attributes the Kit sets ("Kit
  notes"), not through extra classes.

## Shared controls

- Buttons, fields, switches, radios and toggles are styled once, in
  `src/lib/components/kit/controls.module.css`, which a screen imports as `kit`
  (`import kit from '../kit/controls.module.css'`) and names one class from:
  `kit.button` (outline, most buttons), `kit.primary` (the main action, one per region),
  `kit.danger` (Delete, and an AlertDialog's confirm), `kit.iconButton` (with its name in a
  Tooltip whose popup is `surface.tip`), `kit.field` (inputs and selects), `kit.textarea`,
  `kit.switch` with `kit.thumb`, `kit.radio` with `kit.dot`, and `kit.item` in a menu. What opens over the page comes from
  `kit/surfaces.module.css`, imported as `surface`: `surface.popup` for menus and popovers,
  `surface.backdrop` and `surface.dialog` for dialogs and alert dialogs, `surface.tip`. A Toast
  is `toast.toast` from `kit/toast.module.css`. A Slider is `kit.slider` (its control) with
  `kit.track`, `kit.range` and `kit.sliderThumb`. A bottom sheet keeps its
  own layout class, for the safe areas, with the same look.
- A button that sends something to the AI, or opens what does, is marked (#1027): its
  attributes come from `usesAi()` and its label from `aiLabel()`
  (`src/lib/components/ai-mark/`). It keeps its kind and gets a sparkle and a border in the
  AI's own colour (`--ai`, and `--ai-on-primary` on the main button); a screen reader hears
  "Uses AI" after its name. Pass `usesAi()` whatever else describes the button. What the user does by hand
  (Upload, a written panel) is never marked.
- A screen's own module holds only layout: where a control sits, never how it looks.
- Selected, checked and pressed use the accent, through the Kit's attributes
  (`aria-checked`, `aria-pressed`).
- A control kind no screen uses yet comes with the first ticket that uses it (knip and
  the CSS Modules check fail on unused classes).

## Files and layers

- **CSS Modules** sit next to each component (`<name>.module.css`) and are applied
  with `.class(styles.root)`. The only global classes are in the base
  layer.
- **Cascade layers** are declared once, in this order: `reset`, `tokens`, `base`,
  `kit`, `components`, `utilities`, in `src/styles/index.css`, which `src/main.ts`
  imports. Every rule sits in a layer.
- `src/styles/` holds the tokens, reset, base and print styles.
- No `!important` and no ID selectors.

## Tokens

- Tokens live only in `src/styles/tokens.css`, in OKLCH. A missing value becomes
  a new token; a raw value anywhere else fails stylelint.
- The app takes the Effect UI Kit's look (`docs/canvas-editor/design.md`, "Look"):
  neutral controls, black (white in dark) for the main action and blue for what is
  selected, so the comic is the most colourful thing on screen.
- Colour roles: paper and surface (the background), ink and primary (the text colour,
  which fills the main button), card (popovers and menus), muted (selected rows),
  secondary (the current place), accent (blue: selection, checked states, the active
  tab), danger, focus and border (the control border, darker than Effect's greys so it
  passes 3:1), each with an `-on-` text pair. Accent text, positive and divider (lines
  that carry no meaning) have none. A comic's placeholder frames are its own (`--comic-frame-*`, below).
- There are also space, size, type, radius, border, duration and easing tokens. The space
  scale is roomy on purpose, and a heading has `--space-heading` under it on top of its
  container's gap (#979, `base.css`): add air by token, not per component.
- A comic has tokens of its own, `--comic-*`: the colours, type, radii, borders and
  spacing its boxes, title box, page and empty frames are drawn with, on the canvas, in the
  Reader, the downloaded file and print. Nothing a comic draws uses an app token, and
  nothing in the app's UI uses a `--comic-*` token, so restyling the app never changes a
  comic someone made or a file they download.
- Fonts: Inter for text, controls and headings, JetBrains Mono for numbers and small
  labels, and Bangers only for the wordmark and comic titles. All three are bundled and
  served from the app's origin (REQ-294-5). Text is 14 px; text fields stay 16 px
  (`--text-field`, REQ-294-6).
- Icons are Lucide's (`lucide`), drawn by `icon()` (`src/lib/components/icon/`): 16 px, a
  2 px stroke, in the text's colour and hidden from screen readers.
- Every text pair passes 4.5:1 and the focus ring and borders 3:1 against their
  background, in both schemes (REQ-035, REQ-038). `src/styles/tokens.test.ts`
  computes each ratio from the tokens, so a new role or frame gets a row there.
  Fix a failing pair by changing the `-on-` token, not by toning the colour down.

## Dark mode and print

- Dark values come from `prefers-color-scheme` and `:root[data-theme='dark']`,
  applied before first paint. Each colour token is `light-dark(light, dark)`, and
  `color-scheme` picks the scheme. A script that Vite inlines at the top of
  `<head>` (`src/styles/theme-script.ts`) sets `data-theme` from the stored
  choice (`src/lib/features/settings/contracts/theme.ts`). The user picks System,
  Light or Dark under "Appearance" in Settings (REQ-419). In dark mode the paper
  turns ink navy and the colours brighten.
- Print always uses the light values. There is one `@page` rule (A4 portrait,
  REQ-89-1), and print rules sit inside each module.
- The downloaded comic has no script (REQ-88-2). The browser builds it, with a
  standalone stylesheet that imports the same tokens and follows the system
  colour scheme of whoever opens it (REQ-419-7).

## Box looks

Captions and speech bubbles take their look from the comic's style: colour,
corners, border, italic, capitals and weight, in one table of token references
(`boxLooks.ts`, from #649). The stage, the page canvas, the Reader and the
downloaded file all draw from that table, so they match. The table refers only to
`--comic-*` tokens ("Tokens"). A user's own colour
(REQ-540) is an inline background that stays the same in dark mode, with black
or white text by WCAG contrast. A user's own corner radius (#786) is an
inline `--box-radius`, 0 to 24 px, that each shape class reads before the
look's own corners; the title box takes the caption's.

On the canvas a box's text and room follow the panel's size (#984): each panel is a size
container, and its boxes take a share of its shorter side (`--comic-canvas-text`), never more
than the comic's own size. The canvas is a preview, so the picture matters more than reading
the text there; the panel's settings list all of it, and a box being edited has the app's text
size. The zoom is CSS `zoom`, so the share holds at every zoom.

## Layout

- Mobile first, with one breakpoint, `min-width: 48em`. Use logical properties.
- The editor's layout comes from the window at the same 48em, in its CSS as in its script, never
  from a container query: `em` there is the container's own text size, so the two switched at
  different widths and left the comic covered between them (#1098). Under it the canvas is
  the page, with a fixed bottom bar and sheets (#810); from it the side panels frame the
  canvas, beside it from about 80em and over it between the two (#794, #811).
- No view scrolls sideways at 320 px (REQ-040).

## Feedback and focus

- Errors persist as an Alert until the next submission; field errors sit next to
  their field (`forms.md`).
- The Library's banner (#826, `bannerOf` in `library/tiles.ts`) is a region named "Latest
  comic", over the tiles while all comics show: the comic changed last (`editedAt`, #969; made
  last among those with none), how many panels have no
  image, "Keep drawing" (the first of those, or the comic) and "Read", both described by the
  title. Four panel pictures show slanted; fewer, and the cover fills it; no picture, no banner.
  The pictures are decoration, and the title is no heading, so each comic has one.
- A tile's cover flicks through the comic's first three panel pictures while the pointer or
  focus is on the tile (`fanOf`, `.fan`). Only the tile they came to last draws them (`fanned`
  in the Library's Model), so nothing more loads when the Library opens. With reduced motion
  the first one shows, still; a screen with no hover keeps its covers still.
- A panel with no image shows a sketch on the canvas (#830, `workspace/sketch.ts`): one of three
  ready-made drawings (`static/sketch-*.svg`: a place, one person, people together), picked by
  how many characters the panel has, drawn through a CSS mask in `--comic-sketch`. The start of
  its scene sits between its captions and lines, three lines at most, and "Draw" is a button
  beside the panel's link, named with the panel's number and that it has no image. The sketch
  and scene are hidden from screen readers. The Reader, print and exports don't show it.
- A panel being drawn shows that sketch over a background that moves by the comic's style:
  speed lines, dots or a lamp (#824, `workspace/drawing-effect.ts`). The new image is then
  wiped in as ink, coloured, and lands with a sound effect, in about two seconds. All of it
  lies over the finished image, so choosing something else, editing a box or drawing again
  only drops it; `inking.ts` decides when, by the pictures the panel had before. It is hidden
  from screen readers, and with reduced motion the sketch is still and the image simply shows.
- Opening a comic from its tile's Edit moves the cover from the tile to its place on the canvas,
  and the pages in view slide out from under it (#832, `components/opening.ts`). The Library's
  list notes where the cover was (`NoteOpening`), on the document element, and a marker in the canvas's layer
  reads it once (`DealPages`) and moves them with the Web Animations API, in under a second.
  Nothing waits for it. An address opened from a link, a reload, reduced motion, or a note
  older than a second and a half shows the editor as it is; a page out of view never moves.
- A failed AI request is a small comic panel (#828, `activity-card/`): Blot as a splat
  (`static/blot-splat.svg`) and the message in a jagged speech bubble (`--shape-burst`), with
  one playful word above the same text and buttons. Blot and the word are hidden from screen
  readers. It takes the comic's own colours (`--comic-*`), so it looks the same in light and
  dark, and maps the app's roles inside it to them. Nothing in it moves. With a key field
  it is taller than a small phone, so the status bar and the card in New comic's footer scroll inside, short
  of the dialog's height (#1056).
- Long AI work shows the AI activity card in place of the thing being made. Its
  elapsed time is the progress signal; any animation respects reduced motion.
- While a comic is written, New comic shows a four-panel strip about Blot where the styles
  were (#823, `waiting-strip/`, drawings in `static/strip/`). It is decoration: hidden from
  screen readers, never the progress signal, and its panels appear in turn only without
  reduced motion (`--duration-strip`).
- Removals ask first with an AlertDialog. Icon-only buttons get a Tooltip with
  their name.
- Every focusable control shows a visible focus ring in the focus colour.
  `outline` appears only under `:focus-visible`.
- Colour is never the only signal: warnings, trays and preview crops also carry
  an icon and text.

## Accessibility

WCAG 2.2 AA; critical and serious findings block (`a11y-reviewer`). Native
elements come before ARIA, and every control has a visible label. Everything
works by keyboard, and focus moves into dialogs and back. Progress, results and
errors reach screen readers. The Kit claims no WCAG conformance, so the axe,
keyboard and 320 px checks stay release gates (`testing.md`, "Accessibility").

## Stylelint and CSS Modules

`pnpm run lint` checks (`stylelint.config.js`, `stylelint-plugins/` and
`scripts/check-css-modules.mjs`):

- raw values (colours, lengths, percentages other than `100%`) only in
  custom-property declarations in `src/styles/tokens.css`
- `min-width: 48em` as the only media width; no `max-*` or `device-*` features
- `outline*` only under `:focus-visible`
- every rule in a cascade layer; no `!important` and no ID selectors
- every class a component uses exists in its module, every class in a module is
  used, and every module is imported; classes are named in code (`styles.title`),
  never picked at run time
- at most 250 lines of code in a file (`code-style.md`, "File size")

## Kit notes

Proved in #630 by the stories in `src/lib/components/kit/`: a `*.test.ts` Play on
`TestHost` for what the Kit decides, and a `*.document.test.ts` in happy-dom
(`BrowserHost`, `document-harness.ts`) for what its mounts do in a browser.

**What works** (Effect 4.2.1):

- `SortableGroup` moves a row between two lists by keyboard, into an empty list
  too: activate the handle, Right or Left to the next list, activate again. Focus
  stays on the moved row's handle. It is the storyboard's keyboard path.
- `Tabs` (`makeTabs({ value })` for typed values): the arrows move and wrap,
  Home and End jump, and with `activateOnFocus` the focused tab's panel shows.
- `RadioGroup`: a roving tabindex, so Tab stops only on the chosen radio, and the
  arrow keys move and pick. Settings' Language and Appearance groups use it, with no
  Save button (REQ-419-8).
- `Menu`: ArrowDown on the trigger opens it on the first item, the arrows move
  the highlight, Enter picks, Escape closes, and focus goes back to the trigger.
- `AlertDialog`: `role="alertdialog"`, `aria-modal`, labelled by its `title`.
  Focus goes to the `initialFocus` part on open, and back to the trigger on
  Escape. A press outside asks nothing.
- `Drawer` with `swipeDirection: 'down'` is the bottom sheet: modal, with
  `data-swipe-direction="down"`, focus moves in and back as for a dialog.
- `ToggleGroup` (`makeToggleGroup({ value })` for typed values): one Tab stop, the pressed
  item or else the first, and the arrow keys move between items. Pressing the pressed item
  emits `[]`, so a picker that must keep a choice ignores it. The page tools' layout picker
  uses it (#656, `workspace/layout-picker.ts`).
- `Router.blocked(key, f)` as a Subscription stops every navigation while it is returned, and
  sends the stopped one to `f`; releasing the block and running `Router.Retry` in the same
  update goes on. Proved for page mode (#656), which #810 retired; nothing uses it now.
- A Command is cancelled with `$.run(Command.interrupt(TheCommand))` from
  `update`: its answer never arrives, and `h.isRunning` turns false once its
  fiber exits.
- Kit state is styled through the attributes the parts set: `aria-selected`,
  `aria-expanded`, `data-highlighted`, `data-open`, `data-starting-style`,
  `data-ending-style`, `data-swipe-direction`, `data-drop-target` and
  `data-drop-position`. Each module's JSDoc lists its own.

**What Tusch writes itself:**

- A repeated AI submit is ignored by the Model, not the Command: Effect UI has
  no overlap mode that ignores a new run (`concurrent`, `switch` and `queue`
  only), because `update` would still apply the Model change. `update` issues
  nothing while the Model says a run is going (REQ-032).
  `command-cancel.test.ts` checks this as a `Story.check` property.
- Dragging a panel between a page's slots and trays (REQ-713): `SortableGroup`
  has no fixed-slot target or swap, so the storyboard runs a small pointer layer
  (`storyboard.ts`). A press on a thumbnail becomes a drag after 6 px; each slot and
  tray takes `pointerenter` and `pointerleave`, and a document `pointerup` drops. The
  drop runs `MovePanel`, as "Move to…" does. The thumbnail cancels the browser's own
  `dragstart`, which would otherwise take the pointer. Touch and screens under 48em
  don't drag. The target is marked with `data-drop-target`. The canvas has the same layer, in the
  workspace, for its slots and "Not in comic" (#799).
- The cast peeks over the right panel (#831, `castPeek` in `workspace/cast-rows.ts`): above the
  chosen character, each character's head crop is a small framed link, lowered behind the row's
  edge; the chosen one, and one with the pointer or focus, rises. The chosen one's first line
  (`lineOf`) is in a bubble under the row, hidden from screen readers like the faces, whose links
  are named with the character. A large cast scrolls sideways.
- A panel dragged on the canvas is a loose sheet (#829): its frame is marked `data-dragged`,
  and the `LiftDragged` mount (`workspace/canvas-mounts.ts`) writes where the pointer took it
  and how far it leans as `--drag-x`, `--drag-y` and `--drag-tilt`, so no pointer move goes
  through the Model. It takes no pointer events, so the place under it hears the pointer.
  Dropped on a place it waits unseen (`data-landing`) while the move is written, then its slot
  lands (`data-snapped`) with one word, hidden from screen readers, for `--duration-snap`;
  "Move to…" lands the same way. With reduced motion it follows the pointer but neither leans
  nor says the word.
- A cast row's face (#807): the Kit `Avatar`'s image takes a URL, but head crops are files in
  OPFS that `StoredImage` and `CropPreview` draw, so the face is drawn inside the Avatar's root,
  and its fallback gives the initials when there is no crop.
- The side panels over the canvas on a medium screen (#811): not a Kit `Drawer` or `Popover`,
  whose portal would draw them again and drop what they hold (the panel image and a drawing's
  status bar). The panels stay where they are, and CSS lifts them over the canvas from a data
  attribute, with a scrim over the canvas alone that closes them (#993); Escape is a row of the editor's document shortcuts, and focus moves with
  `HtmlCommand.focus`.
- What lies over the page dims it with `--backdrop`, darker in the dark theme (#993). A phone's
  sheet of the selected panel or page dims nothing, as the comic above it is in use: it has
  `--shadow-sheet`, a stronger edge and a handle instead (`overlay.module.css`).
- Nothing else so far: no other Kit module fell short.

**Testing the Kit** (also `testing.md`, "Effect tests"):

- A Play has no browser defaults: Enter or Space on a native `<button>` doesn't
  become its `click`. Activate a button with `play.click`, which is what those
  keys deliver. Other keys use `play.press`.
- A Play resolves mounts by hand, so nothing a mount does happens there: focus
  moving into a popup, dialog or sheet, focus coming back, and Escape on a
  dialog. Prove those in a `*.document.test.ts`, or in E2E.
- `Expect` has no `.not` and no accessible-description matcher; flags such as
  `toBeDisabled(false)` take the opposite.

**Confirmed names**, for each _(verify)_ in `docs/v2/` and these rules:

| Marked                                 | Confirmed                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------- |
| `Schema.TaggedError`                   | `Schema.TaggedError<Self>()('Tag', fields, { httpApiStatus })`            |
| `Effect.fn`                            | `Effect.fn('name')(function* …)`, and `Effect.fnUntraced`                 |
| `Html.component`                       | `Html.component({ name, props, model, message, … }).make({ … })`          |
| `.class(styles.root)`                  | `h.div.class(styles.root)`                                                |
| Kit state attributes                   | the `aria-*` and `data-*` attributes above                                |
| `HttpApiClient.make(TuschApi)`         | `HttpApiClient.make` from `effect/http-api`                               |
| Web handler                            | `HttpRouter.toWebHandler` from `effect/http`                              |
| `HtmlServerVite.plugin`                | `HtmlServerVite.plugin` from `effect/ui/html` (prerendering stays unused) |
| `BrowserRouter.layer`, `Router.memory` | both, from `effect/ui/html` and `effect/ui`                               |
| `KeyValueStore.layerMemory`            | from `effect/persistence`                                                 |
| `TestHost.layer()`                     | from `effect/ui/testing`                                                  |
| An overlap mode that ignores repeats   | none exists: the Model guard above replaces it                            |

## Tests

REQ-035, REQ-037, REQ-038, REQ-039 and REQ-040 must pass. Every visual change
updates the screenshot baselines (`testing.md`, "Screenshots").
