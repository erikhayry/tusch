// The Cast tab: a card per character with its look, count and thumbnails (REQ-014, REQ-047,
// REQ-297-3, REQ-472-1, REQ-472-3).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { storedExamples } from '../../examples';
import { gotoHydrated } from '../../gotoHydrated';
import { tabTo } from '../../keyboard';
import { filesOf, makeImage, stored } from '../../panelImages';
import { storeComics, storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

/**
 * Opens the inspector's Cast tab, where the character cards are: Tab reaches the selected tab
 * (the tabs keep one Tab stop), the arrows move to Cast, and Enter picks it.
 */
export async function castTab(page: Page) {
	const workspace = new WorkspacePage(page);
	const tab = workspace.inspector.getByRole('tab', { name: m.inspectorCast(), exact: true });
	if ((await tab.getAttribute('aria-selected')) !== 'true') {
		await tabTo(page, workspace.inspector.locator('[role="tab"][aria-selected="true"]'));
		await page.keyboard.press('ArrowRight');
		await expect(tab).toBeFocused();
		await page.keyboard.press('Enter');
	}
	await expect(tab).toHaveAttribute('aria-selected', 'true');
	return workspace.inspector.getByRole('tabpanel');
}

/** A character's card, found by its name. */
const card = (panel: ReturnType<Page['locator']>, name: string) =>
	panel
		.getByRole('listitem')
		.filter({ has: panel.page().getByRole('heading', { name, exact: true }) });

/** A card's thumbnails: a stored crop opens the crop inspector, a preview opens its panel. */
const tilesOf = (each: ReturnType<Page['locator']>) => each.getByRole('list').getByRole('listitem');

/** The panels whose image places a character that has no stored crop from it. */
const unstored = (comic: Comic, character: Comic['characters'][number]) =>
	comic.panels.flatMap((panel, index) =>
		(panel.image?.portrait ?? panel.image?.landscape)?.characters?.some(
			({ id }) => id === character.id,
		) && !character.images.some(({ panelId }) => panelId === panel.id)
			? [index + 1]
			: [],
	);

// REQ-014, REQ-472-3

Given(
	'my browser stores an example comic from an earlier visit whose crops were never made',
	async ({ page, ctx }) => {
		// Changed, as a kept one must be: an example nobody changed is dropped (REQ-326-2). Its
		// panel images place the characters, but only a panel image made in the app stores crops.
		const [example] = storedExamples('The keepers');
		await storeComics(page, [example]);
		ctx.comicUrl = `/comic/${example?.id}`;
		ctx.comic = example as unknown as Comic;
	},
);

When('I open the comic page at 1280 px', async ({ page, ctx }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await gotoHydrated(page, ctx.comicUrl!);
});

Then(
	'each character has a thumbnail for each panel it appears in, and previewing it shows the crop from the panel image',
	async ({ page, ctx }) => {
		const comic = ctx.comic!;
		const cast = await castTab(page);
		expect(comic.characters.length).toBeGreaterThan(0);
		for (const character of comic.characters) {
			const numbers = unstored(comic, character);
			expect(numbers.length).toBeGreaterThan(0);
			for (const number of numbers) {
				const tile = cast.getByRole('link', {
					name: m.castPreviewIn({ name: character.name, number }),
					exact: true,
				});
				// Example images ship with the app, not in this browser's storage; the preview reads them.
				await expect(tile.locator('img[src^="blob:"]')).toBeVisible();
			}
		}
	},
);

Then(
	`each character's crop for such a panel has a dashed border and the label "Preview"`,
	async ({ page, ctx }) => {
		const comic = ctx.comic!;
		const cast = await castTab(page);
		for (const character of comic.characters) {
			for (const number of unstored(comic, character)) {
				const tile = cast.getByRole('link', {
					name: m.castPreviewIn({ name: character.name, number }),
					exact: true,
				});
				await expect(tile).toContainText(m.cropPreview());
				const head = tile.locator('img, span[aria-hidden="true"]').first();
				await expect(head).toHaveCSS('border-top-style', 'dashed');
			}
		}
	},
);

// REQ-472-1, REQ-297-3

Given('its first two panels have an image', async ({ page, ctx }) => {
	await makeImage(page, ctx, 1);
	await makeImage(page, ctx, 2);
});

/** Each character's card says it is in `count` panels and has as many thumbnails. */
async function expectCounts(page: Page, ctx: Ctx, count: number) {
	const comic = await stored(page, ctx);
	await gotoHydrated(page, ctx.comicUrl!);
	const cast = await castTab(page);
	for (const character of comic.characters) {
		const each = card(cast, character.name);
		await expect(each).toContainText(
			count === 1 ? m.appearsInOne() : m.appearsInMany({ count: String(count) }),
		);
		await expect(tilesOf(each)).toHaveCount(count);
	}
}

Then(
	/^each character is a card with its name, "Appears in (\d+) panels" and one thumbnail for each of those panels$/,
	async ({ page, ctx }, count: string) => {
		await expectCounts(page, ctx, Number(count));
	},
);

Then(
	'every thumbnail is the same small square, with its panel number under it',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const cast = await castTab(page);
		const sizes = new Set<string>();
		for (const character of comic.characters) {
			const links = tilesOf(card(cast, character.name));
			for (const [index, link] of (await links.all()).entries()) {
				const image = link.locator('img').first();
				await expect(image).toBeVisible();
				const box = (await image.boundingBox())!;
				expect(Math.round(box.width)).toBe(Math.round(box.height));
				sizes.add(`${Math.round(box.width)}`);
				const label = link.getByText(m.panelNumber({ number: index + 1 }), { exact: true });
				await expect(label).toBeVisible();
				expect((await label.boundingBox())!.y).toBeGreaterThan(box.y + box.height - 1);
			}
		}
		expect(sizes.size).toBe(1);
		// Small: a thumbnail, not a picture.
		expect(Number([...sizes][0])).toBeLessThanOrEqual(96);
	},
);

Then(
	/^on its comic page each character says "Appears in (\d+) panels?", as many as its thumbnails$/,
	async ({ page, ctx }, count: string) => {
		await expectCounts(page, ctx, Number(count));
	},
);

// REQ-047

/** A character's crops from a panel, as stored in `comic`. */
const cropsFrom = (comic: Comic, panelId: string) =>
	comic.characters.flatMap(({ images }) => images.filter((image) => image.panelId === panelId));
const cropFiles = (crops: ReturnType<typeof cropsFrom>) =>
	crops.flatMap(({ head, full }) => [head.src, full.src]);

Then(
	"the characters stay, without their images from panel 1 or those images' files",
	async ({ page, ctx }) => {
		const before = ctx.comic!;
		const gone = before.panels[0]!.id;
		const removed = cropFiles(cropsFrom(before, gone));
		expect(removed.length).toBeGreaterThan(0);
		await expect.poll(async () => cropsFrom(await stored(page, ctx), gone)).toEqual([]);
		const after = await stored(page, ctx);
		expect(after.characters.map(({ id }) => id)).toEqual(before.characters.map(({ id }) => id));
		await expect.poll(() => storedFiles(page)).not.toContain(removed[0]);
		const files = await storedFiles(page);
		expect(removed.filter((file) => files.includes(file))).toEqual([]);
	},
);

Then("the panel image's file is gone", async ({ page, ctx }) => {
	const files = filesOf(ctx.comic!.panels[0]!.image);
	expect(files.length).toBeGreaterThan(0);
	const stored_ = await storedFiles(page);
	expect(files.filter((file) => stored_.includes(file))).toEqual([]);
});

Then('their images and files from panel 2 are kept', async ({ page, ctx }) => {
	const kept = cropsFrom(ctx.comic!, ctx.comic!.panels[1]!.id);
	expect(kept.length).toBeGreaterThan(0);
	expect(cropsFrom(await stored(page, ctx), ctx.comic!.panels[1]!.id)).toEqual(kept);
	const files = await storedFiles(page);
	expect(cropFiles(kept).filter((file) => !files.includes(file))).toEqual([]);
});

Then('after a reload the images from panel 1 are still gone', async ({ page, ctx }) => {
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	expect(cropsFrom(await stored(page, ctx), ctx.comic!.panels[0]!.id)).toEqual([]);
	const cast = await castTab(page);
	for (const character of ctx.comic!.characters) {
		await expect(
			cast.getByRole('button', { name: m.castHeadIn({ name: character.name, number: 1 }) }),
		).toHaveCount(
			// Panel 1 is now the one that was panel 2, which keeps its crops.
			cropsFrom(ctx.comic!, ctx.comic!.panels[1]!.id).some(({ id }) =>
				character.images.some((image) => image.id === id),
			)
				? 1
				: 0,
		);
	}
});
