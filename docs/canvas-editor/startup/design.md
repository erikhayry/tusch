# Startup screen: design spec

What the installed app shows from the tap on its icon until the library is there. Agreed direction from Erik, 2026-12-20: a still picture that turns into an animated loader. The screenshots are captures of a clickable prototype, which agents can't open.

It belongs to the playful layer (#821) and follows the rules in `docs/canvas-editor/playful/design.md`.

## The idea

The phone can only show a still picture while the app starts. Today that is the black "T" on white (REQ-479-1, REQ-479-3), and it stays so. **Our first frame is that same picture, so nobody sees the handover.** Then the T comes alive.

| Step | Time from our first frame | What happens                                                                      | Picture                                 |
| ---- | ------------------------- | --------------------------------------------------------------------------------- | --------------------------------------- |
| 1    | 0 to 0.25 s               | Nothing moves. Same T, same place, same size                                      | [still](screenshots/01-still.png)       |
| 2    | 0.25 to 0.75 s            | A drop of ink swells at the foot of the T and falls                               | [drip](screenshots/02-drip.png)         |
| 3    | 0.75 to 1 s               | It lands, opens its eyes and is Blot. The T slides into its place in the wordmark | [Blot](screenshots/03-blot.png)         |
| 4    | 1 to 2.5 s                | Blot hops, and every landing stamps a letter: U, S, C, H                          | [stamping](screenshots/04-stamping.png) |
| 5    | Until the app is ready    | Blot hops back and forth on the letters, which give way under him                 | [TUSCH](screenshots/05-tusch.png)       |
| 6    | 0.4 s                     | The app opens in a circle with an edge of ink, from where Blot is                 | [opening](screenshots/06-opening.png)   |

Also: [dark](screenshots/07-dark.png), [too slow](screenshots/08-slow.png), [on a computer](screenshots/09-computer.png).

## Rules

- **Never hold the app back.** When it is ready, go straight to step 6 from wherever the animation is. No shortest time.
- **A quick start shows no animation.** Ready within 0.45 s: the still picture fades into the app in under 0.2 s.
- **Only the installed app.** In a browser tab nothing changes.
- **Every address.** It also covers a start on a comic or the Reader, and opens onto that screen.
- **Once per start.** Not when moving between screens, and not when the app comes back from the background.
- **Too slow:** after 8 s, "This is taking longer than usual." and "Reload" appear. They work even when the app's code never arrives.
- **Reduced motion:** the still T, then the app. The slow message still comes.
- **Screen readers** hear "Opening Tusch" once. The pictures are skipped, and focus goes where it goes today.
- **No flash:** light or dark is right from our first frame, also for a choice made in Settings. The status bar matches.

## The still picture on each system

| System       | What it shows                                                               | What we do                                                                                                                                                            |
| ------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android      | Makes a picture itself from the manifest's icon, name and background colour | Keep icon and white. The manifest has one background colour, so a dark user gets white first. Add `color_scheme_dark`, new in the standard, for browsers that read it |
| iPhone, iPad | Nothing, unless each screen size has its own image                          | Add `apple-touch-startup-image` links, upright and on its side, light and dark                                                                                        |
| Computer     | A plain window                                                              | Nothing to do: our first frame is the first picture                                                                                                                   |

Sizes of the T on Android differ between versions. Measure on a real phone and match the most common one. A small jump on the others is fine.

## Building it

- **In `index.html`, before any script.** Inline SVG and CSS next to `#app`, written in by a Vite plugin as the theme script is. Nothing to download, and no font: the letters are paths in `letters.svg`, and the T in step 1 is the path in `static/icon.svg`.
- **CSS animations on `transform` and `opacity` only.** The browser is busy reading the app's code meanwhile, so an animation run by script would stutter. The slow message is a CSS delay and "Reload" is a plain link, so they need no script.
- **Show it only with** `@media (display-mode: standalone)`, and check that iOS agrees.
- **End it** when the app's first real screen is drawn, not when its empty frame is. `src/main.ts` knows when the app is mounted (`data-hydrated`).
- **The status bar's colour** is set by script late today (`src/styles/theme-color.ts`). Set it with the theme script instead, so that it is right in the first frame.
- **iOS images:** make them with a script from `static/icon.svg`, as plain PNGs with few colours. **Leave them out of the offline files.** `vite.config.ts` stores everything in `static/` for offline use, and dozens of images would be downloaded by everyone.
- **Budget:** at most 6 kB more in `index.html`, compressed. REQ-039 still passes.

## Not part of this

- A new app icon.
- Sound.
- A startup screen in browser tabs.
