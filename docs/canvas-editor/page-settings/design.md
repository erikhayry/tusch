# Page and panel settings: design spec

Agreed with Erik on 2026-12-21. Today the right panel mixes the two: a selected panel also shows its page's layout. This splits them. The screenshots are captures of the prototype, with made-up data; agents can't open the prototype.

When things disagree: approved scenarios win, then `docs/rules/`, then `../design.md`, then this file, then the pictures.

## The rule

**Clicking a panel opens the panel's settings. A page's settings button opens the page's settings.** Neither shows the other's controls.

## A panel

[Picture](screenshots/01-panel.png). The right panel holds: the name and Delete, Redraw (Draw with no image), Caption, Speech and Scene, and then "Take out of the comic" with "It waits under the cover, and readers never see it."

- No layout and nothing else about the page.
- A panel out of the comic shows "This panel is kept, but readers never see it." and "Put back in the comic": [picture](screenshots/04-out-of-comic.png).

## A page

A **page settings button** (Lucide `sliders-horizontal`, so it isn't mistaken for the app's Settings gear) sits on each page's row in the Pages list and next to the page's label on the canvas. Its name is "Settings for page n". Pressing it selects the page, outlines it in the accent and opens the page's settings: [picture](screenshots/02-page.png).

- **Name and Delete page.** Delete is disabled unless the page is empty, with "Only an empty page can be deleted." (REQ-798-7), and asks first (REQ-798-6): [empty page](screenshots/05-empty-page.png).
- **Layout,** every layout the image format allows (REQ-595-1), applied at once, with "Applies at once. Panels that no longer fit wait under the cover."
- **Panels on this page,** each with its place ("place 2"). Choosing one opens that panel's settings.
- **How full it is:** "Every place is filled." or "3 empty places.", and with room "Add panel to this page", which fills the first empty place: [picture](screenshots/03-page-room.png).

The page's address, `/comic/{id}/page/{n}`, opens it with its settings (as it opens the page today).

## The Pages list

The prototype's list is a compact tree: "Cover and settings" first, each page a row with its layout in small text and its settings button, its panels below as one-line rows with a small picture, one "Not in comic" area at the bottom, and Add page at the foot. The live list still shows big thumbnails with a Move button and Delete page on every page: [prototype and today side by side](screenshots/06-pages-list-today.png).

## On a phone

The same split: a tap on a panel opens the panel's sheet, the page's settings button opens the page's sheet. The prototype shows only the wide screen.
