// The AI asks before it draws a panel (#880): Next in the Redraw box, the questions, and the
// "Ask before drawing" setting.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../../bdd';
import { Given, Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { panelFiles, stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';
import { openWide } from '../canvas';
import { expectDrawn, sendBrief, sentInstruction } from '../drawBrief';

const questionsBox = (page: Page) =>
	page.getByRole('dialog', { name: m.beforeIDrawPanel({ number: 1 }), exact: true });

When(
	/^I open Draw on panel 1, write "([^"]*)" and press "(Next|Draw)"( and then "Draw")?$/,
	async ({ page, ctx }, text: string, button: 'Next' | 'Draw', approved?: string) => {
		await sendBrief(page, ctx, text, approved ? 'Next and then Draw' : button);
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

/** The box waits for Draw, which has focus and is described by `line`; no image was asked for. */
async function expectWaiting(page: Page, ctx: Ctx, line: string) {
	const box = questionsBox(page);
	await expect(box.getByText(line)).toBeVisible();
	await expect(box.getByRole('radiogroup')).toHaveCount(0);
	const draw = box.getByRole('button', { name: m.draw(), exact: true });
	await expect(draw).toBeFocused();
	await expect(draw).toHaveAccessibleDescription(new RegExp(line));
	expect(ctx.requests!.bodies).toHaveLength(0);
}

Then(
	'a "Before I draw panel 1" box says what the AI will draw, with focus on "Draw", and nothing is drawn yet',
	async ({ page, ctx }) => {
		await expectWaiting(page, ctx, m.drawPlan());
	},
);

Then(
	'the "Before I draw panel 1" box says the brief couldn\'t be read, with focus on "Draw", and nothing is drawn yet',
	async ({ page, ctx }) => {
		await expectWaiting(page, ctx, m.planUnread());
	},
);

When(
	/^I press "(Draw|Change the brief)" in the "Before I draw" box$/,
	async ({ page }, button: string) => {
		const name = button === 'Draw' ? m.draw() : m.changeBrief();
		await activate(page, questionsBox(page).getByRole('button', { name, exact: true }));
	},
);

/** The brief is back as it was typed, with focus on Next, and no image was asked for. */
async function expectBrief(page: Page, ctx: Ctx, text: string) {
	const workspace = new WorkspacePage(page);
	await expect(workspace.instructions).toHaveValue(text);
	await expect(workspace.send).toHaveText(m.next());
	await expect(workspace.send).toBeFocused();
	expect(ctx.requests!.bodies).toHaveLength(0);
}

Then(
	'the box has my instruction {string} again with focus on "Next", and nothing is drawn yet',
	async ({ page, ctx }, text: string) => {
		await expectBrief(page, ctx, text);
	},
);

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
		await expectBrief(page, ctx, text);
		await expect.poll(() => ctx.questionRequests!.aborted.length).toBe(1);
		ctx.questionRequests!.finish();
		expect(ctx.requests!.bodies).toHaveLength(0);
		expect(await panelFiles(page, ctx, 0)).toEqual(ctx.panelFilesBefore);
	},
);

const SWITCHES = {
	'Ask before drawing': [m.askBeforeDrawing, m.askBeforeDrawingHint],
	'Check after drawing': [m.checkAfterDrawing, m.checkAfterDrawingHint],
} as const;

/** Switches one of the AI's steps off in the open Settings dialog, and closes it. */
export async function switchOff(page: Page, name: keyof typeof SWITCHES) {
	const [label, hint] = SWITCHES[name];
	const settings = page.getByRole('dialog', { name: m.settings() });
	const toggle = settings.getByRole('switch', { name: label(), exact: true });
	await expect(toggle).toHaveAttribute('aria-checked', 'true');
	await expect(toggle).toHaveAccessibleDescription(hint());
	await activate(page, toggle, 'Space');
	await expect(toggle).toHaveAttribute('aria-checked', 'false');
	await activate(page, settings.getByRole('button', { name: m.close(), exact: true }));
	await expect(settings).toHaveCount(0);
}

Given(
	/^I switched off "(Ask before drawing|Check after drawing)" in Settings, opened over the comic$/,
	async ({ page, ctx }, name: keyof typeof SWITCHES) => {
		await openWide(page, ctx.comicUrl!);
		await activate(page, page.getByRole('link', { name: m.settings(), exact: true }));
		await switchOff(page, name);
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
