---
name: stress-test
description: Lets Bombadil robots loose in the mocked app for as long as asked (minutes, or overnight), checks by hand what they broke, files an issue per real bug and ends with a visual report. Use when the user asks to stress test, fuzz or "run Bombadil on" the app.
argument-hint: [how long, such as 10m or 8h] [what to look at most]
---

# Stress test

Asked for: $ARGUMENTS

The result is **issues** for the bugs that are real, and **a visual report** of what was
done. Fix nothing: a fix goes through the issue. How it works is in
`docs/rules/testing.md`, "Stress testing". The AI is always mocked.

## 1. Set up

- Work in a worktree of `origin/main` of its own, not the user's checkout: the campaign
  builds `dist/` and must not see code change under it. Run `pnpm install --frozen-lockfile`.
- List what is known, so nothing is filed twice: `gh issue list --state open --limit 100`.

## 2. Shake down, then run

1. `pnpm stress --for 10m`. Read `stress-results/summary.json`: with many `errored` runs or a
   check that fires on a fault of its own, correct that first. Never drop or loosen a check to
   make a violation go away; write down why each change was right.
2. Before you trust a new or changed check, see it fire: put its fault in the seeded comic or
   use a live bug. Robots act some 20 times a second and soon leave the page, so
   `eventually(…).within(2, 'seconds')` mostly passes by itself; ask for "not in two states in a
   row" with `next`.
3. Copy `stress-results/` elsewhere if you want to keep it: each start empties it.
4. `pnpm stress --for <time>` in the background. With no time given, 1 hour. It prints `NEW …`
   for each new kind of violation and `DONE` at the end; watch for those, don't poll.
   For a night on a Mac, start it with `caffeinate -i`.
   Leave the spec and scripts alone while it runs: each round reads them again.

## 3. Check every violation by hand

A violation is a lead, not a bug. For each kind in `summary.json`:

1. `node_modules/.bin/bombadil trace <trace> --state <a>..<b>` shows the steps before it, and
   `--screenshots <dir>` the screen. Look at the pictures.
2. Find the cause in the code, then reproduce it from the seeded start in a plain Playwright
   script in `.agent-tmp/`, by itself, in the fewest steps a user could take. The robots' port
   serves the same build while the campaign runs.
3. Decide: a bug, the check's or the setup's fault, or not reproduced. Every kind ends in the
   report as one of these. Several kinds with one cause are one bug, and one kind can have
   two causes: look at every trace saved for it, not only the first.

Try the neighbours of a real bug too (another width, language, layout or panel): they say how
far it reaches, and often why the existing scenario missed it.

Look by eye as well while the robots play: open every view at widths on both sides of each
breakpoint and between them (320, 390, 600, 704, 744, 767, 768, 820, 1000, 1280) and read the
screenshots. The first campaign's two worst bugs, an empty editor at 744 px and crushed style
cards at 768, broke no check there was. Then write the check that would have caught it.

## 4. File the issues

One per cause, in peppeli's format (`## Goal`, `## Done when` with scenarios, then Why,
Existing requirements, Out of scope and Notes with the cause, `file:line` and measured
numbers). Say what was reproduced and what was only seen by a robot.

1. Search again, open and closed: `gh issue list --state all --search "<words>"`.
2. `pnpm exec peppeli check-issue --body <file>` must pass.
3. `gh issue create --label type:bug --label local --label status:needs-approval --body-file <file>`,
   all labels in that one command: `local` keeps the GitHub agents off until the user has
   read it. Don't comment on it afterwards.

## 5. Report

Publish one page (an artifact, private to the user) that someone who saw nothing of this can
read in two minutes: what was run (robots, actions, hours, commit), where the robots went,
each bug with its screenshot, the steps to see it and its issue's link, and the leads that
turned out to be nothing, with why. Take every number from `summary.json`. Say what was not
covered. No keys or personal details in screenshots.

End your answer with the report's link, the issues, and anything you changed in the spec.
