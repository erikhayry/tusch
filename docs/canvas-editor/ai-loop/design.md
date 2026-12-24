# AI loop: design spec

How Tusch gets better pictures and stories from the AI: it asks before it makes something, and checks what it made. Agreed with Erik on 2026-12-21, from a clickable prototype that agents can't open. The screenshots are captures of it, with made-up data.

When things disagree: approved scenarios win, then `docs/rules/`, then `../design.md`, then this file, then the pictures.

## The idea

It works the way Tusch's own agent pipeline does: plan, ask, build, review. Text answers are quick and cheap; images are slow and cost more. So **a short text round comes before every drawing, and a check comes after it.**

## A panel image

| Step         | What happens                                                                                                                                                                                           | Picture                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1. Brief     | As today: redraw the current image or start new, which characters to match, photos, an instruction. The button says "Next"                                                                             | [brief](screenshots/01-brief.png)                                                        |
| 1b. Reading  | "Reading panel 2": a few seconds, text only                                                                                                                                                            | [reading](screenshots/12-reading-the-brief.png)                                          |
| 2. Questions | The AI reads the brief, the scene, the cast, the current image and the panels around it. It says in one line what it will draw, and asks up to three questions, each with its recommended answer first | [questions](screenshots/02-questions.png)                                                |
| 3. Drawing   | As today, in the status bar                                                                                                                                                                            | [drawing](screenshots/13-drawing-portrait.png)                                           |
| 4. Review    | The AI looks at the new image against the brief and the cast, and lists what matches and what doesn't                                                                                                  | [one thing off](screenshots/03-review-off.png), [right](screenshots/04-review-right.png) |
| 5. Approve   | "Approve portrait". A miss offers "Redraw with that fixed", which writes the fix into the instruction                                                                                                  |                                                                                          |

**Rules**

- **Only ask when something is unclear.** With nothing to ask, the box still says in one line what will be drawn, and nothing is drawn before "Draw" (#980). "Change the brief" goes back.
- **Three questions at most**, each with three answers (two when a third would be filler), a button per answer. The first is the recommendation and is picked from the start. Pressing one picks it and moves on to the next question, and after the last to "Draw" (#1020). "Skip questions" draws with the recommendations.
- **Questions come from things the AI can see:** the scene against a character's look, continuity with the panels around it (time of day, clothes, who is there), a character in the scene with no look attached, a vague instruction.
- **Answers are kept.** They go into the instruction that is sent, and into the scene where they change it, so the next redraw starts from them.
- **The review never blocks.** "Keep it" closes it. A failed review shows nothing.
- **Two settings,** both on from the start: "Ask before drawing" and "Check after drawing". With both off, it works as today.
- **Kids comics** are left out: their flow stays as it is.

## Portrait and landscape

For a comic set to both formats:

1. **The portrait goes through the whole loop alone.** The landscape is not drawn yet.
2. **"Approve portrait" starts the landscape**, drawn from the approved portrait so the people, colours and moment stay the same. Today the server already draws the landscape from the portrait, in the same request.
3. **The landscape asks once at most,** about the framing only: [landscape question](screenshots/05-landscape-question.png).
4. **It draws in the background.** The user can keep working: [drawing](screenshots/06-landscape-drawing.png). Its review compares it with the portrait: [both done](screenshots/14-both-done.png).
5. **A rejected portrait never costs a landscape.**
6. **Redrawing the portrait later** marks the landscape out of date, with "Redraw landscape to match". It is not redrawn by itself, since that costs a drawing: [out of date](screenshots/07-landscape-out-of-date.png).
7. **Until the landscape exists,** the Reader shows the portrait in its place, as it does today when a version is missing.
8. When **several panels** are drawn at once, all portraits come first. Their landscapes follow as each is approved, or after "Approve all".

The New comic hint for "Both" changes from "costs twice as much" to say that the landscape is drawn after each portrait is approved.

## A new comic

| Step           | What happens                                                                                                       | Picture                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| 1. Read        | As today: "Reading the article" with the time                                                                      | [reading](screenshots/15-reading-the-article.png) |
| 2. Questions   | One line on what it found, then up to three questions about the story: whose story, how it ends, what to leave out | [questions](screenshots/08-story-questions.png)   |
| 3. Outline     | One line per page, with its number of panels. Every line can be changed, moved or deleted, and pages added         | [outline](screenshots/09-outline.png)             |
| 4. Writing     | As today, from the outline                                                                                         | [writing](screenshots/16-writing-panels.png)      |
| 5. Story check | Up to three things to fix, each with a one-click fix and "Ignore"                                                  | [story check](screenshots/10-story-check.png)     |

**Per panel,** a "Suggest" button next to a caption, speech or scene gives three alternatives, each with a few words on how it differs. Picking one replaces the text, and Undo takes it back: [suggestions](screenshots/11-suggestions.png).

**Rules**

- The same "Recommended" pattern and "Skip questions" as for images.
- The outline is the user's: what is written follows it, and the number of panels follows its counts.
- The check only reports what a reader would notice: a character who appears unexplained, too many words for a bubble, two panels showing the same moment, a jump in time.
- Leaving the dialog cancels, as today (REQ-301-4).

## Building it

- **New text endpoints, one per question.** For example: questions about a panel, a review of an image (sending the image), questions about a source, an outline, a story check, suggestions for one text. Each is a contract, an endpoint and a handler like the ones there are (`docs/rules/forms.md`, "Adding a feature").
- **Structured answers.** Every answer is decoded with a Schema: a plan line, a list of questions with answers and the recommended one, a list of checks. An answer that doesn't decode counts as "nothing to ask" or "nothing to report", never as an error the user sees; before a panel is drawn, the box says the brief couldn't be read and waits for "Draw" (#980).
- **The mock gateway** answers these too, with markers to make it ask, report a miss or find nothing (`docs/rules/testing.md`, "AI is always mocked").
- **Cost and time:** a text model call each, a few seconds. Say so in the settings' hint. The review sends the image, so it uses a model that can see images.
- **Prompts never appear in logs or Sentry** (`docs/rules/architecture.md`, "Security").
