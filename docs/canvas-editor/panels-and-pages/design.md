# Panels and Pages: design spec

Agreed with Erik on 2026-12-21. Today a comic has three image formats: portrait only, landscape only, or both. They become two modes. The screenshots are captures of the prototype, with made-up data; agents can't open the prototype.

When things disagree: approved scenarios win, then `docs/rules/`, then `../design.md`, then this file, then the pictures.

## The two modes

| Mode       | Stored image format | Images per panel                           | Pages in the editor                         | Reader                                               |
| ---------- | ------------------- | ------------------------------------------ | ------------------------------------------- | ---------------------------------------------------- |
| **Panels** | `portrait`          | One, portrait                              | None: the panels in reading order           | One panel after another                              |
| **Pages**  | `both`              | Two: portrait, and landscape drawn from it | Pages with layouts, page settings, Add page | Pages on wide screens, one panel at a time on phones |

"Landscape only" is no longer offered. There are no users yet, so nothing needs migrating: a stored `landscape` comic still decodes (the v1 fixtures have one, and they never change) and opens in **Pages** mode with its landscape images. Its portraits are drawn on the next redraw.

## New comic

"Image format" becomes **Format**: **Panels** or **Pages**, with Panels picked from the start.

- Panels: "One portrait image per panel, read one after another. Best on phones." [Picture](screenshots/01-new-comic-panels.png)
- Pages: "Panels on pages, read as pages on wide screens. Two images per panel: each landscape is drawn after you approve its portrait." [Picture](screenshots/02-new-comic-pages.png)

The second sentence depends on the AI loop (#882). Until that is merged, keep today's line about twice the time and cost.

Quick strips keep their own row. Kids comics are always Panels and don't show the choice. Written comics get the same choice.

## The editor

**Pages mode** is the editor as it is, with the page settings from #889: [picture](screenshots/03-pages-mode.png).

**Panels mode** hides everything about pages: [picture](screenshots/04-panels-mode.png).

- The canvas shows the cover, then the panels in reading order in rows, each labelled with its number. No page frames, layouts or page labels.
- The left tab is called **Panels**, and lists "Cover and settings", the panels in order, and "Not in comic". No page rows, no page settings, no Add page.
- Moving a panel (by drag or "Move to…") changes its place in the order. "Not in comic" stays.
- A panel's settings are the same in both modes: [picture](screenshots/05-panels-mode-panel.png).
- Add panel puts the new panel after the selected one.

## Switching

In **Cover and settings**, "Format" with the same two choices and a line saying what each means. Switching applies at once and Undo takes it back (#809).

**Panels to Pages** ([picture](screenshots/06-back-to-pages.png)):

- The pages come back as they were. A comic that was always Panels gets one page per panel, in order.
- Panels with a portrait but no landscape show "Needs landscape" in the list, and Cover and settings says how many, with "Until then the Reader shows their portrait." and **Draw all landscapes**.
- Landscapes are never drawn by themselves, since each costs a drawing. They are drawn one by one from a panel's Redraw, or all at once from that button, one after another in the status bar: [picture](screenshots/07-landscapes-drawn.png).

**Pages to Panels:** layouts, pages and landscape images are kept, only hidden. Reading order follows the pages. Nothing is deleted, so switching back costs nothing.

## Reading

A Panels comic reads one panel after another everywhere: the Reader, the downloaded file and print, even on a wide screen: [picture](screenshots/08-reader-panels.png). A Pages comic reads as today.

## Data

- `ImageFormatSchema` keeps its three values, so stored comics decode. Only `portrait` and `both` are offered; `landscape` is treated as `both` wherever the UI asks which mode a comic is in.
- A comic always keeps its pages. A Panels comic's pages are kept and maintained (one panel per new page), so switching needs no conversion.
- `LAYOUTS_PER_FORMAT.portrait` is no longer offered anywhere in the UI, since a Panels comic shows no layouts.
