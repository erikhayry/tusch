import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import {
	createComic,
	generatePanelImage,
	storedComic,
} from '../../../../../../../tests/e2e/createdComic';
import {
	IMAGE_FORMATS,
	orientationsOf,
	panelImages,
	setImageFormat,
	type ImageFormat,
} from '../../../../../../../tests/e2e/imageFormat';
import { closeFailedDialog } from '../../../../../../../tests/e2e/generatingOverlay';
import { activate, typeInto } from '../../../../../../../tests/e2e/keyboard';
import {
	corruptPng,
	photoPng,
	textFile,
	type PhotoFile,
} from '../../../../../../../tests/e2e/photo';
import { storedFiles } from '../../../../../../../tests/e2e/storage';
import { CREATE_PANEL_IMAGE_ACTION } from '#lib/features/panels/contracts/createPanelImage.ts';
import { gotoPanel, referenceOptions } from '../utils/characterReferences';

const fileInput = (page: Page) => page.getByLabel(m.attachPhoto());
const preview = (page: Page) => page.getByRole('img', { name: m.attachedPhotoAlt() });
const removeButton = (page: Page) => page.getByRole('button', { name: m.removePhoto() });
const addImage = (page: Page) => page.getByRole('button', { name: m.addImage() });
const generateNew = (page: Page) => page.getByRole('button', { name: m.generateNewImage() });
const mockImage = (page: Page) => page.getByRole('img', { name: 'mock alt text' }).first();

/** The bodies of the create-panel-image requests, recorded from the first attach or submit on. */
function bodies(page: Page, ctx: Ctx): string[] {
	if (!ctx.requestBodies) {
		const recorded: string[] = [];
		ctx.requestBodies = recorded;
		page.on('request', (request) => {
			if (request.method() === 'POST' && request.url().includes(`?/${CREATE_PANEL_IMAGE_ACTION}`)) {
				recorded.push(request.postData() ?? '');
			}
		});
	}
	return ctx.requestBodies;
}

// Each image the form sends (reference, current image, photo) is one data URL.
const imageCount = (body: string) => body.match(/data:image\//g)?.length ?? 0;

async function attach(page: Page, ctx: Ctx, file: PhotoFile) {
	bodies(page, ctx);
	ctx.photoSize = file.buffer.length;
	await fileInput(page).setInputFiles(file);
}

async function submit(page: Page, ctx: Ctx, button: ReturnType<typeof addImage>) {
	const sent = bodies(page, ctx);
	const before = sent.length;
	await activate(page, button);
	await expect.poll(() => sent.length).toBeGreaterThan(before);
}

Given(
	'I made a comic in {string} format from the article {string}',
	async ({ page, ctx }, format: string, url: string) => {
		const key = (Object.keys(IMAGE_FORMATS) as ImageFormat[]).find(
			(candidate) => IMAGE_FORMATS[candidate]() === format,
		);
		if (!key) {
			throw new Error(`Unknown image format "${format}"`);
		}
		const comicId = await createComic(page, url);
		await setImageFormat(page, comicId, key);
		ctx.comic = await storedComic(page, comicId);
	},
);

Given('its first and second panels have an image', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	for (const panel of comic.panels.slice(0, 2)) {
		await generatePanelImage(page, comic.id, panel.id);
	}
});

When('I open panel {int}', async ({ page, ctx }, number: number) => {
	const comic = comicFrom(ctx);
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`The comic has no panel ${number}`);
	}
	await gotoPanel(page, comic.id, panel.id);
});

When('I attach a PNG photo', async ({ page, ctx }) => {
	await attach(page, ctx, await photoPng(page, { width: 40, height: 30 }));
});

When(
	'I attach a {int} by {int} PNG photo',
	async ({ page, ctx }, width: number, height: number) => {
		await attach(page, ctx, await photoPng(page, { width, height, noisy: true }));
	},
);

When('I attach a text file as my photo', async ({ page, ctx }) => {
	await attach(page, ctx, textFile());
});

When('I attach a corrupt PNG file as my photo', async ({ page, ctx }) => {
	await attach(page, ctx, corruptPng());
});

When('I remove the photo', async ({ page }) => {
	await activate(page, removeButton(page));
});

When('I type the instructions {string}', async ({ page }, text: string) => {
	await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), text);
});

When('I include the current image', async ({ page }) => {
	await activate(page, page.getByRole('checkbox', { name: m.includeImage() }), 'Space');
});

When('I pick a character from the other panel', async ({ page }) => {
	const option = referenceOptions(page).first();
	await activate(page, option);
	await expect(option).toHaveAttribute('aria-pressed', 'true');
});

When('I add the image', async ({ page, ctx }) => {
	await submit(page, ctx, addImage(page));
});

When('I generate a new image', async ({ page, ctx }) => {
	await submit(page, ctx, generateNew(page));
});

Then('I see a preview of the photo and a way to remove it', async ({ page }) => {
	await expect(preview(page)).toBeVisible();
	await expect(removeButton(page)).toBeVisible();
});

Then('the preview is gone', async ({ page }) => {
	await expect(preview(page)).toHaveCount(0);
	await expect(removeButton(page)).toHaveCount(0);
});

Then('the request has the photo and the instructions', async ({ page, ctx }) => {
	const sent = bodies(page, ctx);
	expect(sent.length).toBeGreaterThan(0);
	for (const body of sent) {
		expect(imageCount(body)).toBe(1);
		expect(body).toContain('Use the house in the photo as the background');
	}
});

Then('the request has no photo', async ({ page, ctx }) => {
	const sent = bodies(page, ctx);
	expect(sent.length).toBeGreaterThan(0);
	for (const body of sent) {
		expect(imageCount(body)).toBe(0);
	}
});

Then('the request has the photo, the current image and the character', async ({ page, ctx }) => {
	const sent = bodies(page, ctx);
	expect(sent.length).toBeGreaterThan(0);
	for (const body of sent) {
		expect(body).toMatch(/name="includeImage"/);
		// The current image, the character's crop and the photo.
		expect(imageCount(body)).toBeGreaterThanOrEqual(3);
	}
});

Then('the request has the photo once', async ({ page, ctx }) => {
	await expect.poll(() => bodies(page, ctx).length).toBe(1);
	expect(imageCount(bodies(page, ctx)[0] ?? '')).toBe(1);
});

Then('the panel has a portrait and a landscape image', async ({ page }) => {
	await expect(panelImages(page)).toHaveCount(2);
	expect(await orientationsOf(panelImages(page))).toEqual(['landscape', 'portrait']);
});

Then('the panel has the new image', async ({ page }) => {
	await expect(mockImage(page)).toBeVisible();
});

Then('the request is under 4 MB and the photo is smaller than the file', async ({ page, ctx }) => {
	const sent = bodies(page, ctx);
	expect(sent.length).toBeGreaterThan(0);
	for (const body of sent) {
		expect(body.length).toBeLessThan(4 * 1024 * 1024);
		const [photo = ''] = body.match(/data:image\/[a-z+]+;base64,[A-Za-z0-9+/=]+/) ?? [];
		expect(photo).not.toBe('');
		// Base64 is 4 characters for 3 bytes.
		expect((photo.length * 3) / 4).toBeLessThan(ctx.photoSize ?? 0);
	}
});

Then('I am asked to choose a PNG, JPEG or WebP image', async ({ page }) => {
	await expect(page.getByText(m.attachPhotoInvalid(), { exact: true })).toBeVisible();
});

Then('no photo preview is shown', async ({ page }) => {
	await expect(preview(page)).toHaveCount(0);
});

Then('no request is sent', async ({ page, ctx }) => {
	expect(bodies(page, ctx)).toEqual([]);
});

Then('no photo is attached', async ({ page }) => {
	await expect(preview(page)).toHaveCount(0);
	expect(await fileInput(page).evaluate((input: HTMLInputElement) => input.files?.length)).toBe(0);
});

Then('the photo is still attached', async ({ page }) => {
	await expect(preview(page)).toBeVisible();
	expect(await fileInput(page).evaluate((input: HTMLInputElement) => input.files?.length)).toBe(1);
});

Then('I see an error', async ({ page }) => {
	// The dialog shows it (REQ-447-1); close it to get back to the form.
	await closeFailedDialog(page, m.generationFailedImageTitle());
});

Then('my browser storage holds no copy of the photo', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const stored = JSON.stringify(await storedComic(page, comic.id));
	expect(stored).not.toContain('data:image');
	// Every stored file is one the comic itself points at: a copy of the photo would be extra.
	for (const name of await storedFiles(page)) {
		expect(stored).toContain(name);
	}
});
