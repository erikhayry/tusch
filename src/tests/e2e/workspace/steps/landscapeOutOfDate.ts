// A landscape made before its portrait was redrawn is marked, and redrawn only when asked (#883).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../../bdd';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, openWide, selectOnCanvas } from '../canvas';
import { expectDrawn, sendBrief } from '../drawBrief';
import { showPages } from '../tabs';
import { checkBox } from './checkAfterDrawing';

const imageOf = async (page: Page, ctx: Ctx) => (await stored(page, ctx)).panels[0]!.image;

const matchButton = (page: Page) =>
	page.getByRole('button', { name: m.redrawLandscapeToMatch(), exact: true });

/** Every place that says so: the canvas, the Pages list and under the image. */
const marks = (page: Page) => page.getByText(m.landscapeOutOfDate(), { exact: true });

When('I redraw panel 1 with {string}', async ({ page, ctx }, text: string) => {
	ctx.panelBefore = (await stored(page, ctx)).panels[0];
	await sendBrief(page, ctx, text, 'Next and then Draw', {}, {}, true);
	await expectDrawn(page, ctx);
	await expect(checkBox(page, 'Portrait drawn')).toBeVisible();
});

Then('panel 1 has a new portrait and the landscape it had', async ({ page, ctx }) => {
	const before = ctx.panelBefore!.image!;
	const image = await imageOf(page, ctx);
	expect(image?.portrait?.src).not.toBe(before.portrait?.src);
	expect(image?.landscape?.src).toBe(before.landscape!.src);
	// One request, for the portrait alone.
	expect(ctx.requests!.bodies).toHaveLength(1);
	expect(ctx.requests!.bodies[0]).toContain('"imageFormat":"portrait"');
});

Then('the "Portrait drawn" box says the landscape is now out of date', async ({ page }) => {
	await expect(checkBox(page, 'Portrait drawn').getByText(m.landscapeNowOutOfDate())).toBeVisible();
});

Then(
	'panel 1 is marked "Landscape out of date" on the canvas, in the Pages list and under its image',
	async ({ page, ctx }) => {
		if (!(await canvas(page).isVisible())) {
			await openWide(page, ctx.comicUrl!);
		}
		await selectOnCanvas(page, 1);
		await showPages(page);
		await expect(canvas(page).getByText(m.landscapeOutOfDate(), { exact: true })).toBeVisible();
		await expect(marks(page)).toHaveCount(3);
		await expect(
			new WorkspacePage(page).inspector.getByText(m.landscapeOutOfDateNote()),
		).toBeVisible();
		await expect(matchButton(page)).toBeVisible();
	},
);

When('I ask for the landscape to be redrawn to match', async ({ page }) => {
	await activate(page, matchButton(page));
});

Then(
	'the landscape is drawn again from the new portrait, and nothing marks panel 1 as out of date',
	async ({ page, ctx }) => {
		const before = ctx.panelBefore!.image!;
		await expect
			.poll(async () => (await imageOf(page, ctx))?.landscape?.src, { timeout: 30_000 })
			.not.toBe(before.landscape!.src);
		expect(ctx.requests!.bodies).toHaveLength(2);
		const asked = JSON.parse(ctx.requests!.bodies[1]!) as {
			imageFormat: string;
			existingImage?: string;
		};
		expect(asked.imageFormat).toBe('landscape');
		expect(asked.existingImage).toMatch(/^data:image\//);
		const image = await imageOf(page, ctx);
		expect(image?.landscapeOf).toBe(image?.portrait?.src);
		await expect(marks(page)).toHaveCount(0);
		await expect(matchButton(page)).toHaveCount(0);
	},
);

Then(
	'no landscape was asked for, and panel 1 is still marked "Landscape out of date"',
	async ({ page, ctx }) => {
		await expect(checkBox(page, 'Portrait drawn')).toBeHidden();
		await expect
			.poll(async () => {
				const image = await imageOf(page, ctx);
				return image?.approved !== undefined && image.approved === image.portrait?.src;
			})
			.toBe(true);
		expect(ctx.requests!.bodies).toHaveLength(1);
		expect(ctx.questionRequests!.bodies.filter((body) => body.includes('"framing"'))).toHaveLength(
			0,
		);
		await expect(canvas(page).getByText(m.landscapeOutOfDate(), { exact: true })).toBeVisible();
		await expect(matchButton(page)).toBeVisible();
	},
);
