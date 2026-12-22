// The AI asks before it draws a panel (#880): Next in the Redraw box, the questions, and the
// "Ask before drawing" setting.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { panelFiles, stored } from '../../panelImages';
import { control, type Plan } from '../../requests';
import { WorkspacePage } from '../pages/workspacePage';
import { canvasPanel, openWide, selectOnCanvas } from '../canvas';
import { inBar, pressInBar } from '../toolbar';

const BUTTONS = { Next: m.next, Draw: m.draw } as const;

const questionsBox = (page: Page) =>
	page.getByRole('dialog', { name: m.beforeIDrawPanel({ number: 1 }), exact: true });

/** Opens Draw on panel 1 from the bottom bar, writes the instruction and presses the box's button. */
async function sendBrief(
	page: Page,
	ctx: Ctx,
	text: string,
	button: keyof typeof BUTTONS,
	questions: Plan = {},
) {
	const workspace = new WorkspacePage(page);
	ctx.questionRequests = await control(page, 'panelQuestions', questions);
	ctx.requests = await control(page, 'panelImage');
	// A scenario that opened Settings over the comic is already there, and a reload would
	// hide whether the switch counts at once.
	if (!(await inBar(page, m.draw()).isVisible())) {
		await openWide(page, ctx.comicUrl!);
	}
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	ctx.panelBefore = (await stored(page, ctx)).panels[0];
	await selectOnCanvas(page, 1);
	await pressInBar(page, inBar(page, m.draw()));
	await typeInto(page, workspace.instructions, text);
	await expect(workspace.send).toHaveText(BUTTONS[button]());
	await activate(page, workspace.send);
}

When(
	/^I open Draw on panel 1, write "([^"]*)" and press "(Next|Draw)"$/,
	async ({ page, ctx }, text: string, button: keyof typeof BUTTONS) => {
		await sendBrief(page, ctx, text, button);
	},
);

When(
	'I open Draw on panel 1, write {string} and press "Next" while the AI is slow to read',
	async ({ page, ctx }, text: string) => {
		await sendBrief(page, ctx, text, 'Next', { hold: true });
	},
);

When(
	'I open Draw on panel 1, write {string} and press "Next" while the questions can\'t be reached',
	async ({ page, ctx }, text: string) => {
		await sendBrief(page, ctx, text, 'Next', { failFirst: 1 });
	},
);

/** The instruction of the image request the browser sent. */
async function sentInstruction(ctx: Ctx) {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	return (JSON.parse(ctx.requests!.bodies.at(-1)!) as { instructions: string }).instructions;
}

/** Panel 1 has a new image, on the canvas too. */
async function expectDrawn(page: Page, ctx: Ctx) {
	await expect
		.poll(() => panelFiles(page, ctx, 0), { timeout: 30_000 })
		.not.toEqual(ctx.panelFilesBefore);
	await expect(canvasPanel(page, 1).locator('img')).toBeVisible();
}

Then(
	'the AI read the brief once, and panel 1 is drawn with the instruction {string}',
	async ({ page, ctx }, text: string) => {
		expect(await sentInstruction(ctx)).toBe(text);
		expect(ctx.questionRequests!.bodies).toHaveLength(1);
		expect(ctx.questionRequests!.bodies[0]).toContain(text);
		await expectDrawn(page, ctx);
	},
);

Then(
	'a "Before I draw panel 1" box says what the AI will draw and asks 2 questions, each with its first answer picked and marked "Recommended", with focus on the first answer',
	async ({ page }) => {
		const box = questionsBox(page);
		await expect(box).toBeVisible();
		await expect(box.getByText(m.drawPlan())).toBeVisible();
		const groups = box.getByRole('radiogroup');
		await expect(groups).toHaveCount(2);
		for (const group of await groups.all()) {
			const first = group.getByRole('radio').first();
			await expect(first).toHaveAttribute('aria-checked', 'true');
			await expect(first).toContainText(m.recommended());
			await expect(group.getByRole('radio', { checked: true })).toHaveCount(1);
		}
		await expect(groups.first().getByRole('radio').first()).toBeFocused();
	},
);

When(
	/^I pick the next answer, "([^"]*)", and press "(Draw|Skip questions)"$/,
	async ({ page }, answer: string, button: string) => {
		const box = questionsBox(page);
		const picked = box.getByRole('radio', { name: answer, exact: true });
		await expect(box.getByRole('radio').first()).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(picked).toBeFocused();
		await expect(picked).toHaveAttribute('aria-checked', 'true');
		await activate(
			page,
			box.getByRole('button', {
				name: button === 'Draw' ? m.draw() : m.skipQuestions(),
				exact: true,
			}),
		);
	},
);

Then(
	"the image request's instruction has {string} and {string}",
	async ({ ctx }, first: string, second: string) => {
		const lines = (await sentInstruction(ctx)).split('\n');
		expect(lines).toContain(first);
		expect(lines).toContain(second);
	},
);

Then(
	'panel 1 is drawn, and its scene now ends with {string}',
	async ({ page, ctx }, added: string) => {
		await expectDrawn(page, ctx);
		const scene = (await stored(page, ctx)).panels[0]!.visualDescription;
		expect(scene).toBe(`${ctx.panelBefore!.visualDescription} ${added}`);
	},
);

Then('panel 1 is drawn, and its scene is as it was', async ({ page, ctx }) => {
	await expectDrawn(page, ctx);
	const scene = (await stored(page, ctx)).panels[0]!.visualDescription;
	expect(scene).toBe(ctx.panelBefore!.visualDescription);
});

Then('the box says "Reading panel 1" with focus on "Cancel"', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.box.getByRole('status')).toHaveText(m.readingPanel({ number: 1 }));
	await expect(workspace.box.getByRole('button', { name: m.cancel(), exact: true })).toBeFocused();
});

When('I press "Cancel" in the box', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await activate(page, workspace.box.getByRole('button', { name: m.cancel(), exact: true }));
});

Then(
	'the box has my instruction {string} again with focus on "Next", and nothing was drawn',
	async ({ page, ctx }, text: string) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.instructions).toHaveValue(text);
		await expect(workspace.send).toHaveText(m.next());
		await expect(workspace.send).toBeFocused();
		await expect.poll(() => ctx.questionRequests!.aborted.length).toBe(1);
		ctx.questionRequests!.finish();
		expect(ctx.requests!.bodies).toHaveLength(0);
		expect(await panelFiles(page, ctx, 0)).toEqual(ctx.panelFilesBefore);
	},
);

Given(
	'I switched off "Ask before drawing" in Settings, opened over the comic',
	async ({ page, ctx }) => {
		await openWide(page, ctx.comicUrl!);
		await activate(page, page.getByRole('link', { name: m.settings(), exact: true }));
		const settings = page.getByRole('dialog', { name: m.settings() });
		const ask = settings.getByRole('switch', { name: m.askBeforeDrawing(), exact: true });
		await expect(ask).toHaveAttribute('aria-checked', 'true');
		await expect(ask).toHaveAccessibleDescription(m.askBeforeDrawingHint());
		await activate(page, ask, 'Space');
		await expect(ask).toHaveAttribute('aria-checked', 'false');
		await activate(page, settings.getByRole('button', { name: m.close(), exact: true }));
		await expect(settings).toHaveCount(0);
	},
);

Then(
	'panel 1 is drawn with the instruction {string}, and the AI never read the brief',
	async ({ page, ctx }, text: string) => {
		expect(await sentInstruction(ctx)).toBe(text);
		await expectDrawn(page, ctx);
		expect(ctx.questionRequests!.bodies).toHaveLength(0);
	},
);

Then(
	'panel 1 is drawn with the instruction {string}, and no error shows',
	async ({ page, ctx }, text: string) => {
		expect(await sentInstruction(ctx)).toBe(text);
		await expectDrawn(page, ctx);
		expect(ctx.questionRequests!.bodies).toHaveLength(1);
		await expect(page.getByRole('alert')).toHaveCount(0);
	},
);
