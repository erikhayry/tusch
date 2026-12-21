// Editing a page on the canvas from 48em, where page edit mode no longer opens (#800).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activityCard } from '../../activityCard';
import { activate, typeInto } from '../../keyboard';
import { selectPage } from '../../pageLayouts';
import { stored } from '../../panelImages';
import { control } from '../../requests';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, canvasCover, canvasPage, canvasPanel, openWide, selectOnCanvas } from '../canvas';

/** A box of the selected panel on the canvas, a button named by its number and text. */
const captionOn = (page: Page, text: string) =>
	canvas(page).getByRole('button', { name: m.editCaptionText({ number: 1, text }), exact: true });

// REQ-800-1

When(
	"I press panel 1's first caption on the canvas, type {string} and press Enter",
	async ({ page, ctx }, text: string) => {
		// Only the selected panel's boxes are buttons, so the first press selects it.
		await selectOnCanvas(page, 1);
		const [caption] = (await stored(page, ctx)).panels[0]!.captions;
		await activate(page, captionOn(page, caption!));
		const field = canvas(page).getByRole('textbox', {
			name: m.editCaption({ number: 1 }),
			exact: true,
		});
		await expect(field).toBeFocused();
		await typeInto(page, field, text);
		await page.keyboard.press('Enter');
	},
);

Then(
	"the canvas shows {string} as panel 1's first caption, with focus on it",
	async ({ page }, text: string) => {
		await expect(captionOn(page, text)).toBeFocused();
	},
);

Then(
	"panel 1's first caption is still {string} after a reload",
	async ({ page, ctx }, text: string) => {
		await page.reload();
		await expect(captionOn(page, text)).toBeVisible();
		expect((await stored(page, ctx)).panels[0]!.captions[0]).toBe(text);
	},
);

// REQ-800-2, REQ-720-3

When('I select panel 1 on the canvas', async ({ page, ctx }) => {
	await openWide(page, ctx.comicUrl!);
	await selectOnCanvas(page, 1);
});

When('I edit line 1 in the right panel to {string}', async ({ page }, text: string) => {
	const { inspector } = new WorkspacePage(page);
	await activate(
		page,
		inspector.getByRole('button', { name: m.editLine({ number: 1 }), exact: true }),
	);
	const field = inspector.getByRole('textbox', { name: m.lineNumber({ number: 1 }), exact: true });
	await expect(field).toBeFocused();
	await typeInto(page, field, text);
	await page.keyboard.press('Enter');
});

Then("the canvas shows {string} as panel 1's first line", async ({ page }, text: string) => {
	await expect(
		canvas(page).getByRole('button', { name: m.editLineText({ number: 1, text }), exact: true }),
	).toBeVisible();
});

When('I make its image from its image controls in the right panel', async ({ page }) => {
	await new WorkspacePage(page).makeImage();
});

Then('panel 1 on the canvas shows its new image', async ({ page }) => {
	const image = canvasPanel(page, 1).locator('img');
	await expect(image).toBeVisible();
	await expect
		.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
		.toBeGreaterThan(0);
});

// REQ-800-3: the App holds the panel image while the comic is open (#738).

When(
	'I select panel 1 on the canvas and start its image while the AI is still working',
	async ({ page, ctx }) => {
		await openWide(page, ctx.comicUrl!);
		await selectOnCanvas(page, 1);
		ctx.requests = await control(page, 'panelImage', { hold: true });
		ctx.card = 'panel';
		await new WorkspacePage(page).startImage();
		await expect(activityCard(page, 'panel', 'running')).toBeVisible();
	},
);

When('I select page {int} and then the cover', async ({ page, ctx }, number: number) => {
	await selectPage(page, ctx, number);
	await activate(page, canvasCover(page));
	await expect(page).toHaveURL(new URL(ctx.comicUrl!, page.url()).href);
});

Then(
	'the request is still running, and the canvas and the Pages list mark panel 1 as being drawn',
	async ({ page, ctx }) => {
		const frame = canvas(page)
			.locator('div', {
				has: page.getByRole('link', { name: m.panelNumber({ number: 1 }), exact: true }),
			})
			.last();
		await expect(frame.getByText(m.drawingNow(), { exact: true })).toBeVisible();
		await expect(new WorkspacePage(page).panels.first()).toContainText(m.drawingNow());
		expect(ctx.requests?.aborted).toHaveLength(0);
	},
);

// REQ-800-4

Then(
	"the canvas shows page {int} in view, and page edit mode doesn't open",
	async ({ page }, number: number) => {
		await expect(canvasPage(page, number)).toBeInViewport();
		// Page edit mode's page strip and its way back never show.
		await expect(page.getByRole('navigation', { name: m.pageStrip() })).toHaveCount(0);
		await expect(page.getByRole('link', { name: m.backToStoryboard(), exact: true })).toHaveCount(
			0,
		);
	},
);
