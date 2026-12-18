// Editing a page on page mode's canvas (REQ-720).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { openPageMode, panelIds, pickMenuItem } from '../../pageLayouts';
import { stored } from '../../panelImages';
import { WorkspacePage } from '../pages/workspacePage';

/** Page 1's canvas, and the button that picks panel `number` on it. */
const canvas = (page: Page) => page.getByLabel(m.pagePanels({ number: 1 }), { exact: true });
const panelOn = (page: Page, number: number) =>
	canvas(page).getByRole('button', { name: m.panelNumber({ number }), exact: true });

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
	await activate(page, panelOn(page, 1));
	await expect(panelOn(page, 1)).toHaveAttribute('aria-pressed', 'true');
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
