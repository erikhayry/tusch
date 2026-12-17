// Removing a panel's image and restoring the previous one (REQ-017, REQ-048, REQ-049,
// REQ-162-1, REQ-176-1, REQ-176-2, REQ-584-2).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import {
	expectHeads,
	filesOf,
	formatNamed,
	makeImage,
	openComic,
	openPanel,
	stored,
} from '../../panelImages';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

/** Panel 1 as stored now, kept as one of the images a scenario went through. */
async function keep(page: Page, ctx: Ctx) {
	const panel = (await stored(page, ctx)).panels[0];
	ctx.imageFiles = [...(ctx.imageFiles ?? []), filesOf(panel?.image)];
	return panel;
}

/** The files of panel 1's crops, from a stored comic. */
const cropFilesOf = (comic: Comic, cropIds: ReadonlyArray<string>) =>
	comic.characters
		.flatMap(({ images }) => images)
		.filter(({ id }) => cropIds.includes(id))
		.flatMap(({ head, full }) => [head.src, full.src]);

When('I remove the image of panel 1', async ({ page, ctx }) => {
	const workspace = await openPanel(page, ctx, 1);
	await workspace.removeWholeImage();
});

Then(
	'panel 1 has no image and offers {string} and {string}',
	async ({ page, ctx }, first: string, second: string) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.stage.getByText(m.noPanelImage())).toBeVisible();
		for (const name of [first, second]) {
			await expect(workspace.stage.getByRole('button', { name, exact: true })).toBeVisible();
		}
		const panel = (await stored(page, ctx)).panels[0];
		expect([panel?.image, panel?.previousImage]).toEqual([undefined, undefined]);
	},
);

Then(
	'focus is on "Add Image", and pressing Enter there makes a new image',
	async ({ page, ctx }) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.generate).toBeFocused();
		await expect(workspace.generate).toHaveText(m.addImage());
		await page.keyboard.press('Enter');
		await expect(workspace.send).toBeVisible();
		await activate(page, workspace.send);
		await expect.poll(async () => (await stored(page, ctx)).panels[0]?.image).toBeDefined();
		await expect(workspace.image).toBeVisible();
	},
);

Then('it offers no {string}', async ({ page }, name: string) => {
	await expect(page.getByRole('button', { name, exact: true })).toHaveCount(0);
});

// REQ-048: the first replacement makes both variants, so restoring brings both back.
When('I replace its image and reload the page', async ({ page, ctx }) => {
	await keep(page, ctx);
	const workspace = await openComic(page, ctx);
	await workspace.setImageFormat(formatNamed('Portrait and landscape'));
	await makeImage(page, ctx);
	ctx.panelBefore = await keep(page, ctx);
	await page.reload();
});

When('I replace its image again and restore the previous image', async ({ page, ctx }) => {
	await makeImage(page, ctx);
	await keep(page, ctx);
	await restore(page);
});

/** Presses Restore previous on the stage and waits for it to go: one step back. */
async function restore(page: Page) {
	const workspace = new WorkspacePage(page);
	await expect(workspace.restore).toBeVisible();
	await activate(page, workspace.restore);
	await expect(workspace.restore).toHaveCount(0);
	return workspace;
}

When('I restore the previous image', async ({ page }) => {
	await restore(page);
});

Then(
	'the image from before the last replacement is back with both its variants, and nothing is left to restore',
	async ({ page, ctx }) => {
		const panel = (await stored(page, ctx)).panels[0];
		expect(panel?.image).toEqual(ctx.panelBefore?.image);
		expect([Boolean(panel?.image?.portrait), Boolean(panel?.image?.landscape)]).toEqual([
			true,
			true,
		]);
		expect(panel?.previousImage).toBeUndefined();
		await expect(new WorkspacePage(page).image).toBeVisible();
		await expect(page.getByRole('button', { name: m.restorePrevious() })).toHaveCount(0);
	},
);

Then('the files of the other two images are deleted', async ({ page, ctx }) => {
	const [first = [], kept = [], last = []] = ctx.imageFiles ?? [];
	const files = await storedFiles(page);
	for (const file of [...first, ...last]) {
		expect(files).not.toContain(file);
	}
	for (const file of kept) {
		expect(files).toContain(file);
	}
});

/** Opens panel 1, keeps its image, makes a new one and keeps that too. */
async function replace(page: Page, ctx: Ctx) {
	await openPanel(page, ctx, 1);
	ctx.before = await stored(page, ctx);
	ctx.panelBefore = await keep(page, ctx);
	await makeImage(page, ctx);
	await keep(page, ctx);
}

When('I open panel 1 and replace its image', async ({ page, ctx }) => {
	await replace(page, ctx);
});

When('I open panel 1, replace its image and restore the previous image', async ({ page, ctx }) => {
	await replace(page, ctx);
	ctx.typed = JSON.stringify(await stored(page, ctx));
	await restore(page);
});

Then('the first image is back and focus is on "Generate new image"', async ({ page, ctx }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.generate).toBeFocused();
	await expect(workspace.generate).toHaveText(m.generateNewImage());
	expect((await stored(page, ctx)).panels[0]?.image).toEqual(ctx.panelBefore?.image);
});

Then(
	"panel 1's crops are the first image's again, the replaced image's crop files are deleted, and every line shows a head",
	async ({ page, ctx }) => {
		const after = await stored(page, ctx);
		const panel = after.panels[0];
		expect(panel?.imageCropIds).toEqual(ctx.panelBefore?.imageCropIds);
		const replaced = JSON.parse(ctx.typed ?? '{}') as Comic;
		const replacedCrops = cropFilesOf(replaced, replaced.panels[0]?.imageCropIds ?? []);
		expect(replacedCrops.length).toBeGreaterThan(0);
		const files = await storedFiles(page);
		for (const file of replacedCrops) {
			expect(files).not.toContain(file);
		}
		for (const file of cropFilesOf(after, panel?.imageCropIds ?? [])) {
			expect(files).toContain(file);
		}
		await expectHeads(page);
	},
);

Then('every head next to a line is a crop from the new image', async ({ page, ctx }) => {
	const before = new Set((ctx.before as Comic).panels[0]?.imageCropIds ?? []);
	const panel = (await stored(page, ctx)).panels[0];
	expect(panel?.imageCropIds?.length ?? 0).toBeGreaterThan(0);
	expect(panel?.imageCropIds?.filter((id) => before.has(id))).toEqual([]);
	// The stage draws each line's head from the image's own crops, and all of them load.
	await expectHeads(page);
});

// REQ-584-2
Then('panel 1 shows my image and offers "Restore previous"', async ({ page, ctx }) => {
	const panel = (await stored(page, ctx)).panels[0];
	const workspace = new WorkspacePage(page);
	await expect(
		workspace.stage.getByRole('img', { name: panel?.visualDescription, exact: true }),
	).toBeVisible();
	await expect(workspace.restore).toBeVisible();
	ctx.imageFiles = [filesOf(panel?.image)];
});

Then('the generated image is back, and the file of my image is deleted', async ({ page, ctx }) => {
	const panel = (await stored(page, ctx)).panels[0];
	expect(panel?.image).toEqual(ctx.panelBefore?.image);
	const files = await storedFiles(page);
	for (const file of ctx.imageFiles?.[0] ?? []) {
		expect(files).not.toContain(file);
	}
	await expectHeads(page);
});
