// Sending a brief from the Redraw box on panel 1, and what the browser then asked for: shared
// by the questions before a drawing (#880) and the check after it (#881).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../bdd';
import { activate, typeInto } from '../keyboard';
import { panelFiles, stored } from '../panelImages';
import { control, type Plan } from '../requests';
import { WorkspacePage } from './pages/workspacePage';
import { canvasPanel, openWide, selectOnCanvas } from './canvas';
import { inBar, pressInBar } from './toolbar';

/** The button's text; "Next and then Draw" also approves what the AI will draw (#980). */
const BUTTONS = { Next: m.next, 'Next and then Draw': m.next, Draw: m.draw } as const;

export type BriefButton = keyof typeof BUTTONS;

/**
 * Opens Draw on panel 1 from the bottom bar, writes the instruction and presses the box's
 * button. A panel that has an image has `redraw` there instead.
 */
export async function sendBrief(
	page: Page,
	ctx: Ctx,
	text: string,
	button: BriefButton,
	questions: Plan = {},
	reviews: Plan = {},
	redraw = false,
) {
	const open = redraw ? m.redraw() : m.draw();
	const workspace = new WorkspacePage(page);
	ctx.questionRequests = await control(page, 'panelQuestions', questions);
	ctx.reviewRequests = await control(page, 'panelReview', reviews);
	ctx.requests = await control(page, 'panelImage');
	// A scenario that opened Settings over the comic is already there, and a reload would
	// hide whether the switch counts at once.
	if (!(await inBar(page, open).isVisible())) {
		await openWide(page, ctx.comicUrl!);
	}
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	ctx.panelBefore = (await stored(page, ctx)).panels[0];
	await selectOnCanvas(page, 1);
	await pressInBar(page, inBar(page, open));
	await typeInto(page, workspace.instructions, text);
	await expect(workspace.send).toHaveText(BUTTONS[button]());
	await activate(page, workspace.send);
	if (button === 'Next and then Draw') {
		await activate(page, workspace.approve);
	}
}

/** The instruction of the image request the browser sent. */
export async function sentInstruction(ctx: Ctx) {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	return (JSON.parse(ctx.requests!.bodies.at(-1)!) as { instructions: string }).instructions;
}

/** Panel 1 has a new image, on the canvas too. */
export async function expectDrawn(page: Page, ctx: Ctx, before = ctx.panelFilesBefore) {
	await expect.poll(() => panelFiles(page, ctx, 0), { timeout: 30_000 }).not.toEqual(before);
	await expect(canvasPanel(page, 1).locator('img')).toBeVisible();
}
