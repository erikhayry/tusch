# Playful ideas: design spec

A second layer on the canvas editor ([design.md](../design.md)), agreed with Erik on 2026-12-20. The screenshots are captures of a clickable prototype with made-up data. Agents can't open the prototype, so everything needed is here.

When things disagree: approved scenarios win, then `docs/rules/`, then `../design.md`, then this file, then the pictures.

## The idea

**The tool stays calm. The comic leaks into it.** Working controls keep the neutral look. The moments around the work (starting, waiting, finishing, failing, empty screens) are drawn like a comic.

## Rules for all of it

- **Never in the way.** An effect never delays a result, blocks a click or moves focus. It stops when the user acts.
- **Real information stays.** The timer, the error text and the buttons are always visible. No made-up progress.
- **Still version.** With reduced motion, show the finished picture without movement (REQ-301-6, REQ-735-1).
- **Decoration is silent.** Screen readers skip Blot, sound effects and textures. What happened is announced as today.
- **Contrast.** Every style's colours go through `src/styles/tokens.test.ts` with the same limits as the app's.
- **No extra cost.** Everything is drawn in advance and bundled. No AI calls, nothing from another origin (REQ-294-5).
- **Light to load.** Style fonts load only when that style is used, with just the letters needed. REQ-039 still passes.
- **The comic doesn't change.** Styles dress the app, never the panels, the Reader, print or the downloaded file.
- **Words are translated.** Sound effects and Blot's lines are in English and Swedish. The manga sound effect is a drawing, so it needs no Japanese font.

## Style packs

Five styles have a pack. All others, custom styles included, keep the neutral look.

| Style                 | Heading font  | Background | Text      | Line      | Accent    | Border, radius |
| --------------------- | ------------- | ---------- | --------- | --------- | --------- | -------------- |
| Manga                 | Reggae One    | `#ffffff`  | `#111111` | `#111111` | `#111111` | 3px, 0px       |
| Noir                  | Special Elite | `#141417`  | `#f5f1e8` | `#5d5a55` | `#c8202f` | 1px, 0px       |
| Pop art               | Bangers       | `#ffffff`  | `#16161d` | `#16161d` | `#d4006f` | 3px, 0px       |
| Watercolour storybook | Caveat Brush  | `#fffefb`  | `#2b3b4d` | `#b9ccd8` | `#35699c` | 2px, 18px      |
| Newspaper strip       | Abril Fatface | `#f2eee2`  | `#221f1a` | `#221f1a` | `#a12a22` | 1px, 0px       |

Text on the accent is white. Body text, fields and small labels stay in Inter. Noir is dark whatever the user's appearance setting is. Headings in Pop art are in capitals.

**Manga**

```css
/* behind the dialog */
background:
	radial-gradient(#8d8d8d 1.6px, transparent 2px) 0 0 / 8px 8px,
	#dcdcdc;
/* the dialog's top bar */
background:
	repeating-conic-gradient(from 0deg at 78% 190%, #111111 0deg 0.7deg, transparent 0.7deg 4deg),
	#ffffff;
/* the editor's canvas */
background:
	radial-gradient(#9c9c9c 1.5px, transparent 1.9px) 0 0 / 8px 8px,
	#e9e9e9;
```

**Noir**

```css
/* behind the dialog */
background:
	repeating-linear-gradient(172deg, rgba(255, 236, 190, 0.15) 0px 26px, transparent 26px 62px),
	#0b0b0d;
/* the dialog's top bar */
background:
	linear-gradient(100deg, transparent 30%, rgba(255, 236, 190, 0.2) 55%, transparent 80%), #141417;
/* the editor's canvas */
background:
	repeating-linear-gradient(172deg, rgba(255, 236, 190, 0.13) 0 30px, transparent 30px 70px),
	#0b0b0d;
```

**Pop art**

```css
/* behind the dialog */
background:
	radial-gradient(#ff5fae 5px, transparent 5.4px) 0 0 / 18px 18px,
	#ffe14d;
/* the dialog's top bar */
background:
	radial-gradient(rgba(0, 160, 220, 0.55) 4px, transparent 4.4px) 0 0 / 14px 14px,
	#ffffff;
/* the editor's canvas */
background:
	radial-gradient(#ff8fc6 5px, transparent 5.5px) 0 0 / 20px 20px,
	#ffe14d;
```

**Watercolour storybook**

```css
/* behind the dialog */
background:
	radial-gradient(
			closest-side,
			rgba(120, 180, 205, 0.75),
			rgba(120, 180, 205, 0.5) 82%,
			transparent
		) -160px -120px /
		760px 620px no-repeat,
	radial-gradient(
			closest-side,
			rgba(244, 190, 150, 0.75),
			rgba(244, 190, 150, 0.45) 80%,
			transparent
		)
		900px 420px / 800px 660px no-repeat,
	radial-gradient(closest-side, rgba(170, 205, 150, 0.7), rgba(170, 205, 150, 0.4) 84%, transparent)
		260px 560px / 560px 460px no-repeat,
	#fbf8f0;
/* the dialog's top bar */
background:
	radial-gradient(closest-side, rgba(120, 180, 205, 0.6), transparent) 380px -60px / 420px 180px
		no-repeat,
	#fffefb;
```

**Newspaper strip**

```css
/* behind the dialog */
background:
	repeating-linear-gradient(0deg, rgba(34, 31, 26, 0.13) 0px 2px, transparent 2px 9px),
	repeating-linear-gradient(90deg, #cfc8b6 0px 250px, #bdb5a2 250px 270px);
/* the dialog's top bar */
background:
	linear-gradient(0deg, #221f1a 0px 1px, transparent 1px 4px, #221f1a 4px 6px, transparent 6px),
	#f2eee2;
```

**Dots in Pop art:** the canvas in picture 16 is too loud and competes with the comic. Make it much paler, for example `#ffd9ea` dots on `#fff6c9`.

In the **New comic dialog** the pack dresses everything. In the **editor** it changes only three things: the canvas, the accent colour and the headings.

## Blot

Blot is a drop of ink, and Tusch's mascot. Originals in `art/`:

| File                           | Used for                               |
| ------------------------------ | -------------------------------------- |
| `blot.svg`                     | Resting                                |
| `blot-writing.svg`             | The start screen's "Write it yourself" |
| `blot-splat.svg`               | Errors                                 |
| `strip-1.svg` to `strip-4.svg` | The waiting strip, without captions    |

Blot never blames the user and never jokes about the reason for an error.

## Pictures

|           |                                                                                                                                                                                                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| New comic | [manga](screenshots/01-new-comic-manga.png), [noir](screenshots/02-new-comic-noir.png), [pop art](screenshots/03-new-comic-pop-art.png), [watercolour](screenshots/04-new-comic-watercolour.png), [newspaper](screenshots/05-new-comic-newspaper.png), [custom](screenshots/06-new-comic-custom.png) |
| Waiting   | [strip](screenshots/07-waiting-strip.png)                                                                                                                                                                                                                                                            |
| Drawing   | [pencils](screenshots/08-drawing-pencils.png), [ink](screenshots/09-drawing-ink.png), [colour](screenshots/10-drawing-colour.png), [done](screenshots/11-drawing-done.png)                                                                                                                           |
| Start     | [start screen](screenshots/12-start-screen.png)                                                                                                                                                                                                                                                      |
| Library   | [banner and covers](screenshots/13-library.png)                                                                                                                                                                                                                                                      |
| Editor    | [manga](screenshots/14-editor-manga.png), [noir](screenshots/15-editor-noir.png), [pop art](screenshots/16-editor-pop-art.png)                                                                                                                                                                       |
| Error     | [splat](screenshots/17-error.png)                                                                                                                                                                                                                                                                    |
| Dragging  | [loose](screenshots/18-drag-loose.png), [snapped](screenshots/19-drag-snapped.png)                                                                                                                                                                                                                   |
| No image  | [sketch](screenshots/20-sketch.png)                                                                                                                                                                                                                                                                  |
| Cast      | [peeking](screenshots/21-cast.png)                                                                                                                                                                                                                                                                   |
| Opening   | [closed](screenshots/22-opening-closed.png), [open](screenshots/23-opening-open.png)                                                                                                                                                                                                                 |
