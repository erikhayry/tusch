import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Comic } from '#lib/types/index.ts';
import {
	createComicWithoutImages,
	generatePanelImage,
	storedComic,
} from '../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../tests/e2e/keyboard';
import { characterPanelEntries, characterSection } from './utils/comicPage';
import { confirmDeletion } from '../../../../../tests/e2e/confirm';

/**
 * A comic made through the UI; with `times`, its first panel gets an image that many
 * times (and so stored crops), and the comic page is open. Returns the stored comic.
 */
async function comicWithPanelImage(page: Page, times: 0 | 1 | 2 = 1): Promise<Comic> {
	const comic = await createComicWithoutImages(page);
	const [panel] = comic.panels;
	// The mock places every character of the comic in the panel image, so each gets a crop.
	const each = (count: number) => comic.characters.map(() => count);
	if (times > 0) {
		await generatePanelImage(page, comic.id, panel.id);
		await expect.poll(() => storedCropCounts(page, comic.id, panel.id)).toEqual(each(1));
	}
	if (times === 2) {
		await activate(page, page.getByRole('button', { name: m.generateNewImage() }));
		await expect.poll(() => storedCropCounts(page, comic.id, panel.id)).toEqual(each(2));
	}
	await gotoHydrated(page, `/comic/${comic.id}`);
	return storedComic(page, comic.id);
}

/** Stored crops of every character taken from the panel. */
async function storedCropCounts(page: Page, comicId: string, panelId: string): Promise<number[]> {
	const { characters } = await storedComic(page, comicId);
	return characters.map(
		(character) => character.images.filter((image) => image.panelId === panelId).length,
	);
}

// Head sizes of the first two characters in the mock panel image (PANEL_IMAGE_DATA), in the
// comic's order; a third character reuses the first position.
const HEAD_SIZES = [
	{ index: 0, width: 170, height: 200 },
	{ index: 1, width: 190, height: 220 },
];

/** The comic's character at `index`. */
function characterAt(comic: Comic, index: number) {
	const character = comic.characters[index];
	if (!character) {
		throw new Error(`comic ${comic.id} has no character ${index}`);
	}
	return character;
}

const firstPanelTitle = (comic: Comic) => comic.panels[0]?.editorialTitle ?? '';

const headAlt = (comic: Comic, name: string) =>
	m.characterHeadAlt({ name, number: 1, title: firstPanelTitle(comic) });
const fullAlt = (comic: Comic, name: string) =>
	m.characterFullAlt({ name, number: 1, title: firstPanelTitle(comic) });

/** The control that reveals a full-body crop, named after character and panel. */
const headControl = (page: Page, comic: Comic, name: string): Locator =>
	characterSection(page, name).getByLabel(headAlt(comic, name));

const previewCrop = (name: string) => m.characterPreviewCrop({ name, number: 1 });

const panelEntry = (page: Page, comic: Comic, name: string): Locator =>
	characterPanelEntries(page, name).filter({ hasText: firstPanelTitle(comic) });

test.describe('character gallery', () => {
	test(
		'a comic without panel images shows "No images yet" and no crops',
		{ tag: '@REQ-101-1' },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page, 0);

			for (const character of comic.characters) {
				const section = characterSection(page, character.name);
				await expect(section.getByText(m.characterNoImages())).toBeVisible();
				await expect(section.getByRole('img')).toHaveCount(0);
			}
		},
	);

	test(
		'shows one head crop per generated character, named after character and panel',
		{ tag: ['@REQ-101-1', '@REQ-018'] },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page);

			for (const { name } of comic.characters) {
				const section = characterSection(page, name);
				await expect(headControl(page, comic, name)).toHaveCount(1);
				await expect(headControl(page, comic, name).locator('img')).toHaveCount(1);
				await expect(section.getByText(m.characterNoImages())).toHaveCount(0);
			}
		},
	);

	for (const { index, width, height } of HEAD_SIZES) {
		test(
			`the head crop of character ${index + 1} has that character's own size`,
			{ tag: '@REQ-101-1' },
			async ({ page }) => {
				const comic = await comicWithPanelImage(page);
				const { name } = characterAt(comic, index);

				const head = headControl(page, comic, name).locator('img');
				await expect(head).toBeVisible();
				await expect
					.poll(() =>
						head.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]),
					)
					.toEqual([width, height]);
			},
		);
	}

	test(
		'activating a head crop shows its full-body crop',
		{ tag: '@REQ-101-1' },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page);
			const { name } = characterAt(comic, 0);
			const section = characterSection(page, name);
			const control = headControl(page, comic, name);
			const full = section.getByRole('img', { name: fullAlt(comic, name) });
			await expect(full).toBeHidden();

			await activate(page, control);

			await expect(full).toBeVisible();
			await expect(full.and(page.locator('img[src^="blob:"]'))).toBeVisible();
		},
	);

	test(
		'a panel image generated twice shows only the latest head crop',
		{ tag: '@REQ-101-1' },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page, 2);

			for (const { name } of comic.characters) {
				await expect(headControl(page, comic, name)).toHaveCount(1);
			}
		},
	);

	test(
		'deleting the panel removes its crop and brings back "No images yet"',
		{ tag: ['@REQ-101-1', '@REQ-047'] },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page);
			const { name } = characterAt(comic, 0);
			await expect(headControl(page, comic, name)).toHaveCount(1);

			await activate(page, page.getByRole('button', { name: m.deletePanel({ number: 1 }) }));
			await confirmDeletion(page);

			const section = characterSection(page, name);
			await expect(headControl(page, comic, name)).toHaveCount(0);
			await expect(section.getByRole('img')).toHaveCount(0);
			await expect(section.getByText(m.characterNoImages())).toBeVisible();
		},
	);

	test(
		'still shows the head crop after a reload',
		{ tag: ['@REQ-101-1', '@REQ-022'] },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page);
			const head = headControl(page, comic, characterAt(comic, 0).name).locator('img');
			await expect(head).toBeVisible();

			await gotoHydrated(page, `/comic/${comic.id}`);

			await expect(head).toBeVisible();
			await expect(head).toHaveAttribute('src', /^blob:/);
		},
	);
});

test.describe('character panel list', () => {
	test(
		'offers no "create" for a panel with a stored crop',
		{ tag: '@REQ-014' },
		async ({ page }) => {
			const comic = await comicWithPanelImage(page);

			for (const { name } of comic.characters) {
				const entry = panelEntry(page, comic, name);
				await expect(entry).toBeVisible();
				await expect(entry.getByRole('button', { name: previewCrop(name) })).toHaveCount(0);
				await expect(entry).not.toContainText('Is generated');
			}
		},
	);
});
