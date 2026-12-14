import { m } from '#lib/paraglide/messages.js';
import { ComicSchema, type Comic, type ImageFormat } from '#lib/types/index.ts';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { gotoHydrated } from './gotoHydrated';
import { activate, chooseOption, typeInto } from './keyboard';
import { confirmDeletion } from './confirm';
import { CreatePage } from '../../routes/(local)/comic/create/test/utils/createPage';

export type CharacterImage = Comic['characters'][number]['images'][number];

export const ARTICLE_URL = 'https://example.com/article';

/** What one step of setting up a comic through the UI may take on a loaded runner (#534). */
const SETUP_STEP_TIMEOUT = 10_000;

/**
 * Give the running test the time a setup step takes, on top of its own budget. A test that
 * makes its comic through the UI pays for those clicks, so its own checks keep the usual
 * 10 s: under load (4 workers on 4 CPUs) making the comic alone used it up (#534, #421).
 * Outside a test, e.g. in a worker fixture, there is no budget to extend.
 */
export function budgetSetupStep() {
	let info;
	try {
		info = test.info();
	} catch {
		return;
	}
	// 0 means no timeout (e.g. --debug); adding to it would set one.
	if (info.timeout > 0) {
		info.setTimeout(info.timeout + SETUP_STEP_TIMEOUT);
	}
}

/** What the create form asks for; left out, the form's defaults apply. `style` is the style card's name. */
type ComicOptions = { url?: string; panels?: number; imageFormat?: ImageFormat; style?: string };

/** The comic's image format choices, as the user sees them (REQ-103-1, REQ-416-1). */
export const IMAGE_FORMATS = {
	both: () => m.imageFormatBoth(),
	portrait: () => m.imageFormatPortrait(),
	landscape: () => m.imageFormatLandscape(),
};

/** Create a comic through the UI (mock AI), as a user does, and return its id. */
export async function createComic(
	page: Page,
	url = ARTICLE_URL,
	{ panels, imageFormat, style }: Pick<ComicOptions, 'panels' | 'imageFormat' | 'style'> = {},
): Promise<string> {
	budgetSetupStep();
	await gotoHydrated(page, '/comic/create');
	await typeInto(page, page.getByRole('textbox', { name: /url/i }), url);
	if (panels !== undefined) {
		const count = page.getByRole('spinbutton', { name: m.createComicPanelCount() });
		await typeInto(page, count, String(panels));
	}
	if (style !== undefined) {
		await new CreatePage(page).chooseStyle(style);
	}
	if (imageFormat !== undefined) {
		const format = page.getByRole('combobox', { name: m.imageFormat(), exact: true });
		// Fail here, clearly, when the choice is missing, instead of tabbing 80 times.
		await expect(format).toBeVisible();
		await chooseOption(page, format, IMAGE_FORMATS[imageFormat]());
	}
	await activate(page, page.getByRole('button', { name: m.createComicSubmit() }));
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	const id = page.url().split('/').at(-1);
	if (!id) {
		throw new Error('created comic has no id');
	}
	return id;
}

/** Create a comic through the UI and open its first panel, which has no image yet. */
export async function createComicAtFirstPanel(page: Page) {
	const comicId = await createComic(page);
	const panel = (await storedComic(page, comicId)).panels[0];
	if (!panel) {
		throw new Error('created comic has no panel');
	}
	await gotoHydrated(page, `/comic/${comicId}/${panel.id}`);
	return { comicId, panelId: panel.id };
}

/** The comic as persisted in `localStorage`, validated. */
export async function storedComic(page: Page, comicId: string): Promise<Comic> {
	const stored = await page.evaluate((id) => {
		const { comics } = JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}');
		return comics.find((comic: { id: string }) => comic.id === id);
	}, comicId);
	return ComicSchema.parse(stored);
}

export function imagesFromPanel(comic: Comic, panelId: string): CharacterImage[] {
	return comic.characters.flatMap((character) =>
		character.images.filter((image) => image.panelId === panelId),
	);
}

export async function deletePanel(page: Page, comicId: string, number: number) {
	budgetSetupStep();
	await gotoHydrated(page, `/comic/${comicId}`);
	const panels = page.locator('ul[aria-labelledby="panels"] > li');
	const before = await panels.count();
	await activate(page, page.getByRole('button', { name: m.deletePanel({ number }) }));
	await confirmDeletion(page);
	await expect(panels).toHaveCount(before - 1);
}

/** The preview of the current image in a create-image form; it sits right before the "include current image" field. */
export function currentImagePreview(page: Page): Locator {
	return page.locator('form img:has(+ input[type="hidden"] + [data-slot="field"])');
}

/** Assert the preview's `width`/`height` attributes are bare integers and it renders 50 px wide. */
export async function expectValidPreviewSize(preview: Locator) {
	await expect(preview).toHaveAttribute('width', '50');
	await expect(preview).toHaveAttribute('height', '75');
	await expect.poll(async () => (await preview.boundingBox())?.width).toBe(50);
}

/** Generate the panel's image through the UI; the mock returns crops for the comic's characters. */
export async function generatePanelImage(page: Page, comicId: string, panelId: string) {
	budgetSetupStep();
	await gotoHydrated(page, `/comic/${comicId}/${panelId}`);
	await activate(page, page.getByRole('button', { name: m.addImage() }));
	// `.first()`: a "Portrait and landscape" comic shows two images with the same alt text.
	await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
	await expect
		.poll(async () => imagesFromPanel(await storedComic(page, comicId), panelId))
		.not.toEqual([]);
}

/** A comic made through the UI with no panel image yet (replaces the example without images). */
export async function createComicWithoutImages(
	page: Page,
	{ url = ARTICLE_URL, panels, imageFormat }: ComicOptions = {},
): Promise<Comic> {
	return storedComic(page, await createComic(page, url, { panels, imageFormat }));
}

/**
 * A "complete" comic made through the UI (mock AI), as a user makes one: a cover, an
 * image on every panel and so crops for the characters in them. Replaces the bundled
 * complete example. Returns the stored comic, read after the last image is saved.
 *
 * Three panels by default, like the example it replaces: every panel image is a
 * generation, and the views and many tests make this comic first. "Portrait and
 * landscape" by default too, since those tests read both variants (a new comic is
 * "Portrait only", REQ-416-1).
 */
export async function createCompleteComic(
	page: Page,
	{ url = ARTICLE_URL, panels = 3, imageFormat = 'both', style }: ComicOptions = {},
): Promise<Comic> {
	const comicId = await createComic(page, url, { panels, imageFormat, style });
	for (const panel of (await storedComic(page, comicId)).panels) {
		await generatePanelImage(page, comicId, panel.id);
	}
	await gotoHydrated(page, `/comic/${comicId}`);
	return storedComic(page, comicId);
}
