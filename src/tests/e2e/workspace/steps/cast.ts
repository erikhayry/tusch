// The Cast tab: a card per character with its look, count and thumbnails (REQ-014, REQ-047,
// REQ-297-3, REQ-472-1, REQ-472-3).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { storedExamples } from '../../examples';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { PANELS_OR_PAGES, pickTab } from '../tabs';
import { WorkspacePage } from '../pages/workspacePage';
import { filesOf, makeImage, stored } from '../../panelImages';
import { storeComics, storedFiles } from '../../storage';

/** Opens the Cast tab, where the character cards are. */
export const castTab = (page: Page) => pickTab(page, m.inspectorCast);

/** The characters the Cast tab lists, each a link to its own address (#900: not in Pages). */
export async function castLinks(page: Page) {
	const tab = await castTab(page);
	return tab
		.getByRole('link')
		.filter({ hasNotText: new RegExp(`^(${m.newEpisode()}|${m.newEpisodeWithCast()})$`) });
}

/** Opens the Pages tab, where the cover and the panels are. */
export const pagesTab = (page: Page) => pickTab(page, PANELS_OR_PAGES);

/** A character's card, found by its name. */
const card = (panel: ReturnType<Page['locator']>, name: string) =>
	panel
		.getByRole('listitem')
		.filter({ has: panel.page().getByRole('heading', { name, exact: true }) });

/** From 48em the Cast tab lists the characters, and the right panel shows the chosen one (#807). */
const isWide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 768;

/** A character's row in the Cast tab from 48em, a link to its address. */
export const castRow = (tab: Locator, name: string) =>
	tab.getByRole('link').filter({ has: tab.page().getByText(name, { exact: true }) });

/** Where the Cast tab says how many panels a character is in: its row, or a phone's card. */
export async function castEntry(page: Page, name: string) {
	const tab = await castTab(page);
	return isWide(page) ? castRow(tab, name) : card(tab, name);
}

/**
 * Where a character's look and thumbnails are: from 48em, its row chosen in the Cast tab shows
 * them in the right panel; a phone has them on its card.
 */
export async function showCharacter(page: Page, name: string) {
	const tab = await castTab(page);
	if (!isWide(page)) {
		return card(tab, name);
	}
	const row = castRow(tab, name);
	if ((await row.getAttribute('aria-current')) !== 'page') {
		await activate(page, row);
	}
	await expect(row).toHaveAttribute('aria-current', 'page');
	const { inspector } = new WorkspacePage(page);
	await expect(inspector.getByRole('heading', { name, exact: true })).toBeVisible();
	return inspector;
}

/** A card's thumbnails: a stored crop opens the crop inspector, a preview opens its panel. */
// A character's thumbnails, and not the faces over the right panel (#831), which are a list too.
export const tilesOf = (each: Locator) => each.locator('ul:not(nav > ul) > li');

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
		expect(comic.characters.length).toBeGreaterThan(0);
		for (const character of comic.characters) {
			const cast = await showCharacter(page, character.name);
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
		for (const character of comic.characters) {
			const cast = await showCharacter(page, character.name);
			for (const number of unstored(comic, character)) {
				const tile = cast.getByRole('link', {
					name: m.castPreviewIn({ name: character.name, number }),
					exact: true,
				});
				// From 48em the right panel numbers it too: "Panel n, preview" (#807).
				await expect(tile).toContainText(
					isWide(page) ? m.panelPreview({ number }) : m.cropPreview(),
				);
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

/**
 * Each character's row in the Cast tab says it is in `count` panels, and as many thumbnails are
 * in its card (#900: a row says "In n panels", the chosen character's card "Appears in…").
 */
async function expectCounts(page: Page, ctx: Ctx, count: number) {
	const comic = await stored(page, ctx);
	await gotoHydrated(page, ctx.comicUrl!);
	for (const character of comic.characters) {
		const cast = await showCharacter(page, character.name);
		await expect(await castEntry(page, character.name)).toContainText(inPanels(count));
		await expect(tilesOf(cast)).toHaveCount(count);
	}
}

Then(
	'every thumbnail is the same small square, with its panel number under it',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const sizes = new Set<string>();
		for (const character of comic.characters) {
			const cast = await showCharacter(page, character.name);
			const links = tilesOf(cast);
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
	/^in the Cast tab at 1280 px each character's row says "In (\d+) panels?", as many as its thumbnails$/,
	async ({ page, ctx }, count: string) => {
		await page.setViewportSize({ width: 1280, height: 900 });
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
	for (const character of ctx.comic!.characters) {
		const cast = await showCharacter(page, character.name);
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

// REQ-807-1: from 48em, the Cast tab lists a row per character.

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A Cast tab row's count (#900): "In 1 panel" or "In n panels" ("I 1 ruta", "I n rutor"). */
const inPanels = (count: number) =>
	count === 1 ? m.inPanelsOne() : m.inPanelsMany({ count: String(count) });

/**
 * Says a character is in `count` panels, in the words of where it is shown: "In…" in a Cast tab
 * row, "Appears in…" on the chosen character's card (#900). For steps whose scenarios are about
 * something else (REQ-497).
 */
export const panelCount = (count: number) =>
	new RegExp(
		`(?:${inPanels(count)}|${count === 1 ? m.appearsInOne() : m.appearsInMany({ count: String(count) })})`,
	);

/** "In 1 panel" or "In n panels", whatever n. */
const COUNT = new RegExp(`^(${m.inPanelsOne()}|${m.inPanelsMany({ count: '\\d+' })})$`);

When('I open the Cast tab at 1280 px', async ({ page, ctx }) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await gotoHydrated(page, ctx.comicUrl!);
	await castTab(page);
});

Then(
	/^each character is a row with a small picture of its face, its name and "In 2 panels" or its own count$/,
	async ({ page, ctx }) => {
		const { characters } = await stored(page, ctx);
		const tab = await castTab(page);
		const counts: string[] = [];
		for (const { name } of characters) {
			const row = castRow(tab, name);
			await expect(row).toHaveCount(1);
			const count = row.getByText(/^\D+\d+\D+$/);
			await expect(count).toHaveText(COUNT);
			counts.push((await count.textContent()) ?? '');
			// A small picture of the face: the head crop, or the initials when there is none.
			const face = row.locator('[aria-hidden="true"]').first();
			await expect(face).toBeVisible();
			const box = (await face.boundingBox())!;
			expect(box.width).toBeLessThanOrEqual(48);
			expect(box.width).toBe(box.height);
		}
		expect(counts).toContain(inPanels(2));
	},
);

Then('a screen reader skips the picture', async ({ page, ctx }) => {
	const { characters } = await stored(page, ctx);
	const tab = await castTab(page);
	for (const { name } of characters) {
		const row = castRow(tab, name);
		await expect(row.locator('img, [aria-hidden="true"]').first()).toHaveAttribute(
			'aria-hidden',
			'true',
		);
		// The row's name is the character's and its count, with nothing from the picture.
		await expect(row).toHaveAccessibleName(
			new RegExp(`^${escaped(name)} ${COUNT.source.slice(1)}`),
		);
	}
});

// REQ-807-2: the chosen character in the right panel.

When('I choose the first character in the Cast tab', async ({ page, ctx }) => {
	const [first] = (await stored(page, ctx)).characters;
	ctx.character = first!.name;
	await showCharacter(page, first!.name);
});

Then(
	"the right panel shows its name, its look and one same-size thumbnail for each panel it appears in, with that panel's number",
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		const character = comic.characters.find(({ name }) => name === ctx.character)!;
		const { inspector } = new WorkspacePage(page);
		await expect(
			inspector.getByRole('heading', { name: character.name, exact: true }),
		).toBeVisible();
		await expect(
			inspector.getByRole('heading', { name: m.characterLook(), exact: true }),
		).toBeVisible();
		const tiles = tilesOf(inspector);
		const numbers = comic.panels.flatMap((panel, index) =>
			(panel.image?.portrait ?? panel.image?.landscape)?.characters?.some(
				({ id }) => id === character.id,
			)
				? [index + 1]
				: [],
		);
		await expect(tiles).toHaveCount(numbers.length);
		const sizes = new Set<string>();
		for (const [index, tile] of (await tiles.all()).entries()) {
			await expect(tile).toContainText(m.panelNumber({ number: numbers[index]! }));
			const box = (await tile.locator('img, [aria-hidden="true"]').first().boundingBox())!;
			sizes.add(`${Math.round(box.width)}x${Math.round(box.height)}`);
		}
		expect([...sizes]).toHaveLength(1);
	},
);

Then('the address names the character, also after a reload', async ({ page, ctx }) => {
	const character = (await stored(page, ctx)).characters.find(
		({ name }) => name === ctx.character,
	)!;
	await expect(page).toHaveURL(new RegExp(`/cast/${character.id}$`));
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	await expect(
		new WorkspacePage(page).inspector.getByRole('heading', { name: character.name, exact: true }),
	).toBeVisible();
});
