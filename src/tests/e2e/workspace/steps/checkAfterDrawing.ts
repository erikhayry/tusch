// The AI checks the image it drew (#881): the check in the Redraw box's place, its answers,
// and the "Check after drawing" setting.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { MOCK_MISS } from '#lib/server/ai/mock/assistant-responses.ts';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { panelFiles, stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';
import { expectDrawn, sendBrief, sentInstruction } from '../drawBrief';

const TITLES = {
	'One thing is off': m.reviewOneOff,
	'Looks right': m.reviewLooksRight,
	'Portrait drawn': m.portraitDrawn,
} as const;
type Title = keyof typeof TITLES;
const ANSWERS = {
	'Keep it': m.keepIt,
	'Redraw with that fixed': m.redrawWithThatFixed,
	Approve: m.approve,
	'Approve portrait': m.approvePortrait,
	Done: m.done,
	Close: m.close,
} as const;
type Answer = keyof typeof ANSWERS;

export const checkBox = (page: Page, title: Title) =>
	page.getByRole('dialog', { name: TITLES[title](), exact: true });

export const anyCheck = (page: Page) =>
	page.getByRole('dialog', {
		name: new RegExp(
			`^(${Object.values(TITLES)
				.map((title) => title())
				.join('|')})$`,
		),
	});

Then(
	/^panel 1 is drawn, and a "(One thing is off|Looks right)" box lists what matches and (what is off|nothing off), with focus on "(Keep it|Approve)"$/,
	async ({ page, ctx }, title: Title, off: string, focused: Answer) => {
		await expectDrawn(page, ctx);
		const box = checkBox(page, title);
		await expect(box).toBeVisible();
		await expect(box.getByText(m.reviewCheckedAgainst({ number: 1 }))).toBeVisible();
		const lines = box.getByRole('listitem');
		await expect(lines.filter({ hasText: m.reviewMatches() })).not.toHaveCount(0);
		const misses = lines.filter({ hasText: m.reviewOff() });
		if (off === 'what is off') {
			await expect(misses).toHaveCount(1);
			await expect(misses).toContainText(MOCK_MISS.text);
		} else {
			await expect(misses).toHaveCount(0);
		}
		await expect(box.getByRole('button', { name: ANSWERS[focused](), exact: true })).toBeFocused();
		// The image was sent to be looked at, once.
		expect(ctx.reviewRequests!.bodies).toHaveLength(1);
		expect(ctx.reviewRequests!.bodies[0]).toContain('data:image/');
	},
);

When(
	/^I press "(Keep it|Redraw with that fixed|Approve|Approve portrait|Close)" in the "(One thing is off|Looks right|Portrait drawn)" box$/,
	async ({ page, ctx }, answer: Answer, title: Title) => {
		await expectDrawn(page, ctx);
		const box = checkBox(page, title);
		await expect(box).toBeVisible();
		ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
		await activate(page, box.getByRole('button', { name: ANSWERS[answer](), exact: true }));
	},
);

Then(
	'panel 1 is drawn again from its image, with the fix as the instruction',
	async ({ page, ctx }) => {
		await expect.poll(() => ctx.requests!.bodies.length).toBe(2);
		expect(await sentInstruction(ctx)).toBe(MOCK_MISS.fix);
		expect(ctx.requests!.bodies[1]).toContain('data:image/');
		await expectDrawn(page, ctx);
	},
);

Then('no check shows', async ({ page, ctx }) => {
	// The redraw is checked too; asked with the fix alone, it has nothing to report.
	await expect.poll(() => ctx.reviewRequests!.bodies.length).toBe(2);
	await expect(anyCheck(page)).toHaveCount(0);
});

Then(
	'no check shows, focus is on "Redraw", and the image is the one that was drawn',
	async ({ page, ctx }) => {
		await expect(anyCheck(page)).toHaveCount(0);
		await expect(new WorkspacePage(page).generate).toBeFocused();
		expect(await panelFiles(page, ctx, 0)).toEqual(ctx.panelFilesBefore);
		expect(ctx.requests!.bodies).toHaveLength(1);
	},
);

Then("no check shows, and panel 1's image is saved as approved", async ({ page, ctx }) => {
	await expect(anyCheck(page)).toHaveCount(0);
	await expect
		.poll(async () => {
			const image = (await stored(page, ctx)).panels[0]!.image;
			return image?.approved !== undefined && image.approved === image.portrait?.src;
		})
		.toBe(true);
	expect(await panelFiles(page, ctx, 0)).toEqual(ctx.panelFilesBefore);
});

When(
	'I open Draw on panel 1, write {string} and press "Next" and then "Draw" while the check can\'t be reached',
	async ({ page, ctx }, text: string) => {
		await sendBrief(page, ctx, text, 'Next and then Draw', {}, { failFirst: 1 });
	},
);

Then(
	'panel 1 is drawn, the check was asked for once, and neither a check nor an error shows',
	async ({ page, ctx }) => {
		await expectDrawn(page, ctx);
		await expect.poll(() => ctx.reviewRequests!.bodies.length).toBe(1);
		await expect(anyCheck(page)).toHaveCount(0);
		await expect(page.getByRole('alert')).toHaveCount(0);
	},
);

Then('panel 1 is drawn, and the AI never checked it', async ({ page, ctx }) => {
	await expectDrawn(page, ctx);
	await expect(new WorkspacePage(page).generate).toBeVisible();
	expect(ctx.reviewRequests!.bodies).toHaveLength(0);
	await expect(anyCheck(page)).toHaveCount(0);
});
