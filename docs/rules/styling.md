# Styling

The UI is built from [shadcn-svelte](https://shadcn-svelte.com) components (#448), styled
with Tailwind CSS v4. `src/app.css` holds the Tailwind import, the shadcn-svelte theme and
the comic palette; it is imported once in `src/routes/+layout.svelte`.

## The library wins

- Every visible control, surface and feedback state is a shadcn-svelte component, added with
  the CLI into `src/lib/components/ui/` (imported as `#lib/components/ui/<name>/index.js`)
  and used as generated. Don't write a replacement, and don't restyle one with your own CSS.
- App components (`Comic`, `Panel`, the forms …) are compositions of library components. Lay
  them out with Tailwind utilities on the library components and on plain wrappers.
- Where a rule here, a requirement or an older convention contradicts how shadcn-svelte does
  something, the library's way is adopted and the rule or requirement is rewritten in the same
  PR (REQ-038 and REQ-328-1 are examples, #451).
- The shadcn-svelte agent skill (`skills add huntabyte/shadcn-svelte`) gives agents the
  library's conventions; follow it (`Field` for forms, namespace imports, Svelte 5 runes).

## Adding a component

`components.json` holds the CLI settings (style `vega`, base colour `neutral`, the `#lib`
aliases). Add a component with

```sh
pnpm dlx shadcn-svelte@latest add <name> --no-deps-install
pnpm install
```

`--no-deps-install` because the CLI asks for the newest dependency versions, which the
7-day cooldown rejects (`workflow.md`, "Dependencies"): keep the versions pnpm installs.
Run `pnpm run format` and `eslint --fix` on the new files (the CLI writes double quotes and
brace-less `if`s). Otherwise leave generated files as they are; a library update replaces them.

## Theme and palette

- The theme variables are shadcn-svelte's (`--background`, `--foreground`, `--primary`,
  `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`,
  `--chart-1` … `--chart-5`, `--sidebar-*`, `--radius`), in OKLCH: light values in `:root`,
  dark values in `.dark`, and the Tailwind names that map to them in `@theme inline`. Only
  their values are Tusch's.
- The palette is vibrant and playful, like a comic: warm paper background and ink text, a bold
  comic red as primary, a sunny yellow as secondary, a pop cyan as accent, a magenta-red for
  destructive actions, a bright blue focus ring, and near-black ink borders. In dark mode the
  paper turns ink navy and the colours brighten.
- Every text pair passes 4.5:1 and `--ring` 3:1 against the background, in both schemes
  (axe `color-contrast`, REQ-035; REQ-038). Fix a failing pair by changing the
  `-foreground` variable, not by toning the colour down.
- Fonts come from fontsource, as shadcn-svelte's font items do: Inter
  (`@fontsource-variable/inter`) as `--font-sans` for text and controls, and Bangers
  (`@fontsource/bangers`) as `--font-heading` for headings and the wordmark only. Vite bundles
  them, so they load from the app's origin (REQ-294-5).

## Dark mode

- `mode-watcher` (`<ModeWatcher />` in the root layout) sets the `dark` class on `<html>`
  before first paint: the system scheme until the user picks Light or Dark in the Theme menu
  (REQ-419), which stores the choice.
- The dark values are for the screen only (`@media screen` around `.dark`): printed, every
  page is light paper whatever the scheme (REQ-89-2). The `dark:` variant stays the library's
  one-line form; the printed reader hides the controls that use it.
- The downloaded comic has no script and no build step (REQ-88-2): `comic-html.ts` copies the
  theme's `:root` block, and its dark block as a `screen and (prefers-color-scheme: dark)`
  query, so the file follows the system of whoever opens it (REQ-419-7). Its own rules are in
  `comic-document.css`, which mirrors the reader's utilities and declares its own tokens
  (stylelint treats it like `app.css`).

## Reader

The reader (`/comic/[id]/view`) follows the scheme like every page (REQ-044). Captions and
speech bubbles take their look from the comic's style: colour, corners, border, italic, capitals
and weight, one table in `components/panelBoxes/boxLooks.ts` (REQ-482-1). The reader turns it into
Tailwind classes and the downloaded file into inline CSS from the same table, so the two match. The
colours are theme tokens (`secondary`, `card`, `muted`, `accent`, and `ink` for Noir's dark box),
except a user's own colour (REQ-540): an inline background that stays the same in dark mode, with
black or white text by WCAG contrast (`ownTextColour`). The title box is the caption's colours swapped in every style (REQ-283-5). Placeholder
frames use `--chart-*` (the cover `--chart-4`, panels `--chart-1`, `--chart-3`, `--chart-5` by
index). Print layout uses `print:` utilities; the one
`@page` rule (A4 portrait, REQ-89-1) is in `app.css`.

## No custom CSS

- No component has a `<style>` block, and `app.css` holds only the imports, the theme
  variables, shadcn-svelte's base layer, the plain-element typography (Tailwind `@apply`
  only) and the one `@page` rule (#458).
- Layout is Tailwind utilities on library components and plain wrappers. A value Tailwind has
  no utility for is an arbitrary value in the class (`max-w-[70rem]`), not a new token.
- The one stylesheet outside that is `comic-document.css`, for the downloaded file
  ("Dark mode").

## Feedback

- Errors are an `Alert` (`Error.svelte`); global errors persist until the next submission, so
  they are not toasts. Field errors are `Field.Error`.
- Long AI work shows a `Dialog` (`ProgressDialog`) with a `Spinner`, an indeterminate
  `Progress` and an `Alert` note. It is controlled by the submission: Escape and a click outside
  are ignored and it has no close button (REQ-301-2); it is mounted only while open.
- With reduced motion the spinner turns once per 2.4 s (`motion-reduce:`, REQ-301-6).
- A removal asks first: `ConfirmRemoval` (an `Alert Dialog`) sits inside the form it confirms
  and its confirm button submits that form by id (`DeleteItemForm`, the remove-variant forms).
- Icon-only buttons get a `Tooltip` with their name (provider in the root layout).
- Editing in place opens a `Popover` holding the form (`EditTextFieldForm`, `EditTitleForm`);
  the Popover moves focus in and back to its trigger. Adding a panel opens a `Dialog`.

## Focus

Library components draw focus with `focus-visible:ring-*` and `outline-none`. Anything else
focusable (plain links, the raw view's `<pre>`) gets an outline in `--ring` from the base layer
of `app.css`.
Every focusable control shows a visible focus indicator (REQ-038).

## Stylelint

`pnpm run lint` runs stylelint (`stylelint.config.js`, `pnpm run lint:css`) on `src/app.css`
and `comic-document.css` (and would check any `<style>` block). It enforces, for that CSS
(Tailwind classes in markup aren't checked):

- no colour literals, length units or percentages other than `100%` outside custom property
  declarations; in `app.css` custom properties live only in `:root`, `.dark` and `@theme`
  (`tusch/custom-property-in-root`)
- no `max-*` or `device-*` media features, range syntax or `min-width` value other than `48em`
- `outline*` only under `:focus-visible` (`tusch/outline-focus-visible`)

## Tests

REQ-035, REQ-037, REQ-038, REQ-039 and REQ-040 (no horizontal scroll at 320 px) must pass.
Every visual change updates the screenshot baselines (`testing.md`, "Screenshots").
