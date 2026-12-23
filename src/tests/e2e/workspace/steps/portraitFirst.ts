// A Pages comic draws the portrait alone, and its landscape once the portrait is approved (#882).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { MOCK_FRAMING_QUESTION } from '#lib/server/ai/mock/assistant-responses.ts';
import type { Ctx } from '../../bdd';
import { Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { panelFiles, stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';
import { selectOnCanvas } from '../canvas';
import { expectDrawn, sendBrief } from '../drawBrief';
import { inBar, pressInBar } from '../toolbar';
import { anyCheck, checkBox } from './checkAfterDrawing';

type ImageRequest = { imageFormat?: string; existingImage?: string; instructions: string };

const imageRequests = (ctx: Ctx) =>
	ctx.requests!.bodies.map((body) => JSON.parse(body) as ImageRequest);

const imageOf = async (page: Page, ctx: Ctx, index = 0) =>
	(await stored(page, ctx)).panels[index]!.image;

const framingBox = (page: Page) =>
	page.getByRole('dialog', { name: m.landscapeForPanel({ number: 1 }), exact: true });

const statusBar = (page: Page) => page.locator('#panel-image-status');

/** The landscape is there, drawn in a request of its own from the portrait as it is. */
async function expectLandscapeFromPortrait(page: Page, ctx: Ctx) {
	await expect.poll(() => ctx.requests!.bodies.length).toBe(2);
	const [first, second] = imageRequests(ctx);
	expect(first!.imageFormat).toBe('portrait');
	expect(second!.imageFormat).toBe('landscape');
	expect(second!.existingImage).toMatch(/^data:image\//);
	await expect
		.poll(async () => (await imageOf(page, ctx))?.landscape !== undefined, { timeout: 30_000 })
		.toBe(true);
	// The portrait is the one that was approved, untouched.
	const [portrait] = ctx.panelFilesBefore!;
	expect((await imageOf(page, ctx))?.portrait?.src).toBe(portrait);
	return second!;
}

const approved = async (page: Page, ctx: Ctx, index = 0) => {
	const image = await imageOf(page, ctx, index);
	return image?.approved !== undefined && image.approved === image.portrait?.src;
};

Then(
	'only panel 1\'s portrait is drawn, and a "Portrait drawn" box says the landscape follows approval, with focus on "Approve portrait"',
	async ({ page, ctx }) => {
		await expectDrawn(page, ctx);
		const box = checkBox(page, 'Portrait drawn');
		await expect(box).toBeVisible();
		await expect(box.getByText(m.landscapeAfterApproval())).toBeVisible();
		await expect(box.getByRole('button', { name: m.approvePortrait(), exact: true })).toBeFocused();
		expect(imageRequests(ctx).map(({ imageFormat }) => imageFormat)).toEqual(['portrait']);
		const image = await imageOf(page, ctx);
		expect(image?.portrait).toBeDefined();
		expect(image?.landscape).toBeUndefined();
	},
);

Then(
	"panel 1's landscape is drawn from its portrait, which is saved as approved",
	async ({ page, ctx }) => {
		const landscape = await expectLandscapeFromPortrait(page, ctx);
		expect(landscape.instructions).toBe('');
		await expect.poll(() => approved(page, ctx)).toBe(true);
		// The AI had nothing to ask about the framing, and was asked once.
		expect(
			ctx.questionRequests!.bodies.filter((body) => body.includes('"framing":true')),
		).toHaveLength(1);
	},
);

Then(
	'a "Landscape for panel 1" box asks one question about the framing, with its first answer picked and focused',
	async ({ page, ctx }) => {
		const box = framingBox(page);
		await expect(box).toBeVisible();
		await expect(box.getByText(m.landscapeFramingHint())).toBeVisible();
		await expect(box.getByText(MOCK_FRAMING_QUESTION.question)).toBeVisible();
		await expect(box.getByRole('radiogroup')).toHaveCount(1);
		const first = box.getByRole('radio').first();
		await expect(first).toHaveAttribute('aria-checked', 'true');
		await expect(first).toContainText(m.recommended());
		await expect(first).toBeFocused();
		// The approved portrait was sent to be looked at.
		const asked = ctx.questionRequests!.bodies.at(-1)!;
		expect(asked).toContain('"framing":true');
		expect(asked).toContain('data:image/');
		expect(ctx.requests!.bodies).toHaveLength(1);
	},
);

When('I pick the next answer and press "Draw landscape"', async ({ page }) => {
	const box = framingBox(page);
	const picked = box.getByRole('radio', { name: MOCK_FRAMING_QUESTION.answers[1].text });
	await expect(box.getByRole('radio').first()).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(picked).toHaveAttribute('aria-checked', 'true');
	await activate(page, box.getByRole('button', { name: m.drawLandscape(), exact: true }));
});

Then(
	"panel 1's landscape is drawn from its portrait, asked with that answer",
	async ({ page, ctx }) => {
		const landscape = await expectLandscapeFromPortrait(page, ctx);
		expect(landscape.instructions).toBe(
			`${MOCK_FRAMING_QUESTION.question} ${MOCK_FRAMING_QUESTION.answers[1].text}`,
		);
	},
);

When('I press "Not now" in the "Landscape for panel 1" box', async ({ page }) => {
	const box = framingBox(page);
	await activate(page, box.getByRole('button', { name: m.notNow(), exact: true }));
	await expect(box).toBeHidden();
});

Then(
	/^(\d+) image requests? (?:was|were) sent, for the portrait alone, and panel 1 has no landscape$/,
	async ({ page, ctx }, count: string) => {
		await expect.poll(() => ctx.requests!.bodies.length).toBe(Number(count));
		// A second request is a redraw of the portrait: the answer pressed left the first as it was.
		if (Number(count) > 1) {
			await expectDrawn(page, ctx);
		}
		expect(imageRequests(ctx).every(({ imageFormat }) => imageFormat === 'portrait')).toBe(true);
		expect((await imageOf(page, ctx))?.landscape).toBeUndefined();
		await expect(framingBox(page)).toHaveCount(0);
	},
);

Then("panel 1's portrait is saved as approved", async ({ page, ctx }) => {
	await expect.poll(() => approved(page, ctx)).toBe(true);
});

Then(
	'a "Looks right" box says the landscape was checked against the approved portrait, with focus on "Done"',
	async ({ page, ctx }) => {
		await expectLandscapeFromPortrait(page, ctx);
		const box = checkBox(page, 'Looks right');
		await expect(box.getByText(m.reviewLandscapeAgainst({ number: 1 }))).toBeVisible();
		await expect(box.getByRole('button', { name: m.done(), exact: true })).toBeFocused();
		// The check got the landscape and the portrait it came from.
		await expect.poll(() => ctx.reviewRequests!.bodies.length).toBe(2);
		const { image, portrait } = JSON.parse(ctx.reviewRequests!.bodies[1]!) as {
			image: string;
			portrait?: string;
		};
		expect(portrait).toMatch(/^data:image\//);
		expect(image).not.toBe(portrait);
	},
);

When('I draw panels 1 and 2 and close the check of each', async ({ page, ctx }) => {
	const workspace = new WorkspacePage(page);
	await sendBrief(page, ctx, 'A rainy night', 'Next and then Draw');
	const close = async () => {
		const box = checkBox(page, 'Portrait drawn');
		await activate(page, box.getByRole('button', { name: m.close(), exact: true }));
		await expect(box).toBeHidden();
	};
	await expectDrawn(page, ctx);
	await close();
	const before = await panelFiles(page, ctx, 1);
	await selectOnCanvas(page, 2);
	await pressInBar(page, inBar(page, m.draw()));
	await typeInto(page, workspace.instructions, 'A sunny day');
	await workspace.draw();
	await expect.poll(() => panelFiles(page, ctx, 1), { timeout: 30_000 }).not.toEqual(before);
	await close();
});

Then(
	'the status bar says {int} portraits wait for my approval',
	async ({ page, ctx }, count: number) => {
		await expect(statusBar(page).getByRole('status')).toHaveText(m.portraitsWaiting({ count }));
		expect(ctx.requests!.bodies).toHaveLength(count);
	},
);

When('I press "Approve all" in the status bar', async ({ page }) => {
	await activate(page, statusBar(page).getByRole('button', { name: m.approveAll(), exact: true }));
});

Then(
	'panels 1 and 2 get their landscapes, each from its portrait, and both are saved as approved',
	async ({ page, ctx }) => {
		for (const index of [0, 1]) {
			await expect
				.poll(async () => (await imageOf(page, ctx, index))?.landscape !== undefined, {
					timeout: 30_000,
				})
				.toBe(true);
			expect(await approved(page, ctx, index)).toBe(true);
		}
		const landscapes = imageRequests(ctx).slice(2);
		expect(landscapes.map(({ imageFormat }) => imageFormat)).toEqual(['landscape', 'landscape']);
		expect(landscapes.every(({ existingImage }) => existingImage?.startsWith('data:image/'))).toBe(
			true,
		);
		await expect(statusBar(page)).toHaveCount(0);
		await expect(anyCheck(page)).toHaveCount(0);
	},
);

Then(
	"panel 1's portrait and landscape are drawn in one request, and nothing waits for approval",
	async ({ page, ctx }) => {
		await expectDrawn(page, ctx);
		expect(imageRequests(ctx).map(({ imageFormat }) => imageFormat)).toEqual(['both']);
		const image = await imageOf(page, ctx);
		expect(image?.portrait).toBeDefined();
		expect(image?.landscape).toBeDefined();
		expect(ctx.reviewRequests!.bodies).toHaveLength(0);
		await expect(anyCheck(page)).toHaveCount(0);
	},
);
