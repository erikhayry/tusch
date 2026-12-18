// Editing a page on page mode's canvas (REQ-720).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import {
	canvasPanel as panelOn,
	openPageMode,
	pageCanvas as canvas,
	panelIds,
	pickMenuItem,
	pickOnCanvas,
} from '../../pageLayouts';
import { activityCard } from '../../activityCard';
import { stored } from '../../panelImages';
import { control } from '../../requests';
import { WorkspacePage } from '../pages/workspacePage';

/** The canvas's slot `slot`, counted from 1. */
const slotOn = (page: Page, slot: number) => canvas(page).locator(`li[data-slot="${slot - 1}"]`);

When(
	"I press panel 1's first caption on the canvas, type {string} and press Enter",
	async ({ page, ctx }, text: string) => {
		const [caption] = (await stored(page, ctx)).panels[0]!.captions;
		await activate(
			page,
			canvas(page).getByRole('button', {
				name: m.editCaptionText({ number: 1, text: caption! }),
				exact: true,
			}),
		);
		const field = canvas(page).getByRole('textbox', { name: m.editCaption({ number: 1 }) });
		await expect(field).toBeFocused();
		await typeInto(page, field, text);
		await page.keyboard.press('Enter');
	},
);

Then(
	"the canvas shows {string} as panel 1's first caption, with focus on it",
	async ({ page }, text: string) => {
		await expect(
			canvas(page).getByRole('button', {
				name: m.editCaptionText({ number: 1, text }),
				exact: true,
			}),
		).toBeFocused();
	},
);

Then(
	"panel 1's first caption is still {string} after a reload",
	async ({ page, ctx }, text: string) => {
		await page.reload();
		await expect(
			canvas(page).getByRole('button', {
				name: m.editCaptionText({ number: 1, text }),
				exact: true,
			}),
		).toBeVisible();
		expect((await stored(page, ctx)).panels[0]!.captions[0]).toBe(text);
	},
);

When('I open page 1 in page edit mode and pick panel 1 on the canvas', async ({ page, ctx }) => {
	await openPageMode(page, ctx, 1);
	await pickOnCanvas(page, 1);
});

When('I edit line 1 in the inspector to {string}', async ({ page }, text: string) => {
	const inspector = page.getByRole('complementary');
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

When('I make its image from the drawer under the canvas', async ({ page }) => {
	const dock = page.getByRole('region', { name: m.panelImageDock({ number: 1 }), exact: true });
	await expect(dock).toBeVisible();
	await new WorkspacePage(page).makeImage();
});

// REQ-738-1: the App holds the panel image, so its request outlives page mode.

When(
	'I open page 1 in page edit mode, pick panel 1 on the canvas and start its image while the AI is still working',
	async ({ page, ctx }) => {
		await openPageMode(page, ctx, 1);
		await pickOnCanvas(page, 1);
		ctx.requests = await control(page, 'panelImage', { hold: true });
		ctx.card = 'panel';
		await new WorkspacePage(page).startImage();
		await expect(activityCard(page, 'panel', 'running')).toBeVisible();
	},
);

Then(
	"the drawer under the canvas still shows panel 1's image being made",
	async ({ page, ctx }) => {
		const dock = page.getByRole('region', { name: m.panelImageDock({ number: 1 }), exact: true });
		await expect(dock.locator(activityCard(page, 'panel', 'running'))).toBeVisible();
		expect(ctx.requests?.aborted).toHaveLength(0);
	},
);

Then('panel 1 on the canvas shows its new image', async ({ page }) => {
	const image = panelOn(page, 1).locator('img');
	await expect(image).toBeVisible();
	await expect
		.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
		.toBeGreaterThan(0);
});

When('I press "Add panel here" in slot 2 and add the panel', async ({ page, ctx }) => {
	ctx.panelsAsMade ??= await panelIds(page, ctx);
	await activate(
		page,
		canvas(page).getByRole('button', { name: m.addPanelHereSlot({ slot: 2 }), exact: true }),
	);
	const field = canvas(page).getByLabel(m.addPanelInstruction(), { exact: true });
	await expect(field).toBeFocused();
	await activate(page, canvas(page).getByRole('button', { name: m.addPanel(), exact: true }));
});

Then('the new panel fills slot 2 on the canvas, with focus on it', async ({ page }) => {
	// The comic had three panels; the new one is the second, after panel 1.
	await expect(
		slotOn(page, 2).getByRole('button', { name: m.panelNumber({ number: 2 }) }),
	).toBeFocused();
});

When(
	'I move panel {int} into slot {int} with "Move a panel here"',
	async ({ page, ctx }, number: number, slot: number) => {
		ctx.panelsAsMade ??= await panelIds(page, ctx);
		await pickMenuItem(
			page,
			canvas(page).getByRole('button', { name: m.movePanelHereSlot({ slot }), exact: true }),
			m.panelNumber({ number }),
		);
	},
);

When('I go back to the storyboard', async ({ page }) => {
	await activate(page, page.getByRole('link', { name: m.backToStoryboard(), exact: true }));
	await expect(new WorkspacePage(page).storyboard).toBeVisible();
});

Then(
	'panel {int} fills slot {int} on the canvas, with focus on it',
	async ({ page }, number: number, slot: number) => {
		await expect(
			slotOn(page, slot).getByRole('button', { name: m.panelNumber({ number }), exact: true }),
		).toBeFocused();
	},
);

// Delete page and the narrow layout (#721).
const PHONE = { width: 320, height: 700 };
// Page mode's one complementary region: its inspector, named by whatever it shows.
const inspectorOf = (page: Page) => page.getByRole('complementary');

When('I delete the page and confirm', async ({ page }) => {
	const top = page.getByRole('heading', { level: 1 });
	const number = Number(/\d+/.exec(await top.innerText())?.[0]);
	await activate(
		page,
		page.getByRole('button', { name: m.deletePageNumber({ number }), exact: true }),
	);
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toBeVisible();
	await activate(page, dialog.getByRole('button', { name: m.deletePage(), exact: true }));
});

Then('the storyboard opens with focus on {string}', async ({ page, ctx }, name: string) => {
	await expect(page).toHaveURL(new URL(ctx.comicUrl!, page.url()).href);
	await expect(page.getByRole('button', { name, exact: true })).toBeFocused();
});

Then('"Delete page" is disabled', async ({ page }) => {
	await expect(
		page.getByRole('button', { name: m.deletePageNumber({ number: 1 }), exact: true }),
	).toBeDisabled();
});

When('I open page {int} in page edit mode on a phone', async ({ page, ctx }, number: number) => {
	await page.setViewportSize(PHONE);
	await openPageMode(page, ctx, number);
});

Then(
	'it says {string} between {string} and {string}',
	async ({ page }, at: string, previous: string, next: string) => {
		const strip = page.getByRole('navigation', { name: m.pageStrip() });
		const [before, middle, after] = await Promise.all(
			[
				strip.getByRole('link', { name: previous, exact: true }),
				strip.getByText(at, { exact: true }),
				strip.getByRole('link', { name: next, exact: true }),
			].map(async (part) => {
				await expect(part).toBeVisible();
				return (await part.boundingBox())!.x;
			}),
		);
		expect(before).toBeLessThan(middle!);
		expect(middle).toBeLessThan(after!);
		// The full strip is for wider screens.
		await expect(strip.getByRole('list')).toBeHidden();
	},
);

Then(
	'page {int} is open in page edit mode, with no {string}',
	async ({ page }, number: number, name: string) => {
		await expect(
			page.getByRole('heading', { level: 1, name: m.pageNumber({ number }), exact: true }),
		).toBeVisible();
		await expect(page.getByRole('link', { name, exact: true })).toHaveCount(0);
	},
);

When(
	'I open page 1 in page edit mode on a phone and pick panel 1 on the canvas',
	async ({ page, ctx }) => {
		await page.setViewportSize(PHONE);
		await openPageMode(page, ctx, 1);
		await pickOnCanvas(page, 1);
	},
);

Then('the inspector is a sheet along the bottom of the screen', async ({ page }) => {
	const sheet = inspectorOf(page);
	await expect(sheet).toBeVisible();
	await expect(sheet).toHaveCSS('position', 'fixed');
	const box = (await sheet.boundingBox())!;
	expect(Math.round(box.y + box.height)).toBe(PHONE.height);
	expect(Math.round(box.width)).toBe(PHONE.width);
});

When('I close the inspector sheet', async ({ page }) => {
	await activate(page, inspectorOf(page).getByRole('button', { name: m.close(), exact: true }));
});

Then('focus is back on panel 1 on the canvas', async ({ page }) => {
	await expect(panelOn(page, 1)).toBeFocused();
	await expect(panelOn(page, 1)).toHaveAttribute('aria-pressed', 'false');
	await expect(inspectorOf(page)).not.toHaveCSS('position', 'fixed');
});
