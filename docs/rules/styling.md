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
- Kit state is styled through the ARIA and data attributes the Kit sets
  _(verify)_, not through extra classes.

## Files and layers

- **CSS Modules** sit next to each component (`<name>.module.css`) and are applied
  with `.class(styles.root)` _(verify)_. The only global classes are in the base
  layer.
- **Cascade layers** are declared once, in this order: `reset`, `tokens`, `base`,
  `kit`, `components`, `utilities`, in `src/styles/index.css`, which `src/main.ts`
  imports. Every rule sits in a layer.
- `src/styles/` holds the tokens, reset, base and print styles.
- No `!important` and no ID selectors.

## Tokens

- Tokens live only in `src/styles/tokens.css`, in OKLCH. A missing value becomes
  a new token; a raw value anywhere else fails stylelint.
- Colour roles: paper, ink, surface, muted, primary (comic red), secondary (sunny
  yellow), accent (pop cyan), danger, focus and border, each with an `-on-` text
  pair, plus `frame-1` … `frame-5` for placeholder frames.
- There are also space, size, type, radius, border, duration and easing tokens.
- Fonts: Inter for text and controls, Bangers for headings and the wordmark.
  Both are bundled and served from the app's origin (REQ-294-5).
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
downloaded file all draw from that table, so they match. A user's own colour
(REQ-540) is an inline background that stays the same in dark mode, with black
or white text by WCAG contrast.

## Layout

- Mobile first, with one breakpoint, `min-width: 48em`. Use logical properties.
- Inside the workspace, container queries decide when the three regions fit
  side by side; below that, the inspector sits under the stage and narrow screens
  get the Pages, Panel and Cast tabs (#650).
- No view scrolls sideways at 320 px (REQ-040).

## Feedback and focus

- Errors persist as an Alert until the next submission; field errors sit next to
  their field (`forms.md`).
- Long AI work shows the AI activity card in place of the thing being made. Its
  elapsed time is the progress signal; any animation respects reduced motion.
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

## Kit notes

From #630: what works, what Tusch writes itself, and the confirmed name of every
_(verify)_ API.

## Tests

REQ-035, REQ-037, REQ-038, REQ-039 and REQ-040 must pass. Every visual change
updates the screenshot baselines (`testing.md`, "Screenshots").
