import { m } from '#lib/paraglide/messages.js';
import type { ImageFormat } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import { createComic, IMAGE_FORMATS, imagesFromPanel, storedComic } from './createdComic';
import { gotoHydrated } from './gotoHydrated';
import { activate, chooseRadio } from './keyboard';

export { IMAGE_FORMATS };
export type { ImageFormat };

/** Mock markers that fail one variant's image request (`docs/rules/testing.md`). */
export const NO_PORTRAIT = 'mock-error:no-portrait';
export const NO_LANDSCAPE = 'mock-error:no-landscape';

/** The mock's alt text, shared by every generated panel image. */
export const MOCK_IMAGE_ALT = 'mock alt text';

/** The format a scenario names, by the label the user reads. */
export function formatNamed(label: string): ImageFormat {
	const found = Object.entries(IMAGE_FORMATS).find(([, text]) => text() === label);
	if (!found) {
		throw new Error(`No image format is called "${label}"`);
	}
	return found[0] as ImageFormat;
}

/** The comic page's image format choice: shadcn-svelte's Radio Group (#455). */
export const imageFormatGroup = (page: Page) =>
	page.getByRole('radiogroup', { name: m.imageFormat(), exact: true });

/** The create form's image format: a native select. */
export const imageFormatSelect = (page: Page) =>
	page.getByRole('combobox', { name: m.imageFormat(), exact: true });

/** The label of the chosen format: the create form's select, or the comic page's checked radio. */
export async function selectedImageFormat(page: Page): Promise<string> {
	if ((await imageFormatSelect(page).count()) > 0) {
		return imageFormatSelect(page).evaluate(
			(element) => (element as HTMLSelectElement).selectedOptions[0]?.textContent?.trim() ?? '',
		);
	}
	return imageFormatGroup(page)
		.getByRole('radio', { checked: true })
		.evaluate((element) => {
			const id = element.getAttribute('id');
			return document.querySelector(`label[for="${id}"]`)?.textContent?.trim() ?? '';
		});
}

export const saveImageFormatButton = (page: Page) =>
	page.getByRole('button', { name: m.saveImageFormat(), exact: true });

/** Choose the comic's image format on its page and save it, with the keyboard. */
export async function setImageFormat(page: Page, comicId: string, format: ImageFormat) {
	await gotoHydrated(page, `/comic/${comicId}`);
	// Fail here, clearly, when the setting is missing, instead of tabbing 80 times.
	await expect(imageFormatGroup(page)).toBeVisible();
	await chooseRadio(page, imageFormatGroup(page), IMAGE_FORMATS[format]());
	await expect.poll(() => selectedImageFormat(page)).toBe(IMAGE_FORMATS[format]());
	await activate(page, saveImageFormatButton(page));
	// The save is a client command: wait until it is stored, or a navigation or reload can outrun it.
	await expect.poll(async () => (await storedComic(page, comicId)).imageFormat).toBe(format);
}

/** A comic made through the UI with the given image format, and its first panel (no image yet). */
export async function createComicWithFormat(page: Page, format: ImageFormat) {
	const comicId = await createComic(page);
	// A new comic is "Portrait only" (REQ-416-2), so every format is set, as a user does.
	await setImageFormat(page, comicId, format);
	const panel = (await storedComic(page, comicId)).panels[0];
	if (!panel) {
		throw new Error('created comic has no panel');
	}
	return { comicId, panelId: panel.id };
}

/** The panel page's generated images (the mock gives every one the same alt text). */
export const panelImages = (page: Page) =>
	page.getByRole('img', { name: MOCK_IMAGE_ALT, exact: true });

/** The caption a stored variant shows on the panel page (REQ-103-4). */
export const variantCaption = (page: Page, variant: 'portrait' | 'landscape') =>
	page.getByText(variant === 'portrait' ? m.portraitImage() : m.landscapeImage(), {
		exact: true,
	});

/** Which way a loaded image is oriented, from its natural size. */
export async function orientationOf(image: Locator): Promise<'portrait' | 'landscape'> {
	const size = await image.evaluate((element) => ({
		width: (element as HTMLImageElement).naturalWidth,
		height: (element as HTMLImageElement).naturalHeight,
	}));
	return size.width > size.height ? 'landscape' : 'portrait';
}

/**
 * The orientations of the given images, once they have all loaded. After a media or viewport
 * switch the browser picks a new `<picture>` source asynchronously and the old image still
 * counts as loaded, so poll this (`expect.poll(() => orientationsOf(…))`) for the expected value.
 */
export async function orientationsOf(images: Locator): Promise<string[]> {
	await expect
		.poll(() =>
			images.evaluateAll((elements) =>
				elements.every((element) => (element as HTMLImageElement).naturalWidth > 0),
			),
		)
		.toBe(true);
	const orientations = await Promise.all((await images.all()).map(orientationOf));
	return orientations.sort((a, b) => a.localeCompare(b));
}

/** A created comic whose first panel has an image made under `format` (what a user does). */
export async function comicWithImage(page: Page, format: ImageFormat) {
	const { comicId, panelId } = await createComicWithFormat(page, format);
	await gotoHydrated(page, `/comic/${comicId}/${panelId}`);
	await activate(page, page.getByRole('button', { name: m.addImage() }));
	await expect(panelImages(page).first()).toBeVisible();
	await expect
		.poll(async () => imagesFromPanel(await storedComic(page, comicId), panelId).length)
		.toBeGreaterThan(0);
	return { comicId, panelId };
}

/** The Portrait/Landscape switch: two controls named by the variant (REQ-279-1). */
export function variantSwitch(page: Page, variant: 'portrait' | 'landscape') {
	const name = variant === 'portrait' ? m.portraitImage() : m.landscapeImage();
	return page
		.getByRole('radio', { name, exact: true })
		.or(page.getByRole('tab', { name, exact: true }))
		.or(page.getByRole('button', { name, exact: true }));
}
