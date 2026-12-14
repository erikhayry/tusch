import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { imagesFromPanel, storedComic } from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { variantCaption } from '../../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import {
	corruptPng,
	photoPng,
	textFile,
	type PhotoFile,
} from '../../../../../../../tests/e2e/photo';
import { storedFiles, storedImageSize } from '../../../../../../../tests/e2e/storage';
import { ViewPage } from '../../../view/test/utils/viewPage';
import { gotoPanel } from '../utils/characterReferences';
import { PanelPage } from '../utils/panelPage';

type StoredImage = { portrait?: { src: string }; landscape?: { src: string }; alt: string };

const imageInput = (page: Page) => page.getByLabel(m.uploadImage(), { exact: true });
const coverInput = (page: Page) => page.getByLabel(m.uploadCover(), { exact: true });

const imageFiles = (image?: StoredImage) =>
	[image?.portrait?.src, image?.landscape?.src].filter((src): src is string => Boolean(src));

async function panelOf(page: Page, ctx: Ctx, number: number) {
	const comic = await storedComic(page, comicFrom(ctx).id);
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`The comic has no panel ${number}`);
	}
	return panel;
}

/** Requests that are not page loads, nor plain file loads: what would reach the server. */
function recordServerRequests(page: Page, ctx: Ctx) {
	const recorded: string[] = [];
	ctx.serverRequests = recorded;
	page.on('request', (request) => {
		const isData = ['fetch', 'xhr'].includes(request.resourceType());
		if (!request.isNavigationRequest() && (isData || request.method() !== 'GET')) {
			recorded.push(`${request.method()} ${request.url()}`);
		}
	});
}

async function upload(
	page: Page,
	ctx: Ctx,
	file: PhotoFile,
	size?: { width: number; height: number },
) {
	const comic = comicFrom(ctx);
	const panel = await panelOf(page, ctx, 1);
	ctx.upload = size;
	ctx.panelImageBefore = panel.image;
	ctx.replacedHeads = imagesFromPanel(await storedComic(page, comic.id), panel.id).map(
		({ head }) => head.src,
	);
	// Heads are object URLs; record which file is behind each (REQ-162-1).
	await PanelPage.recordImageFileNames(page);
	recordServerRequests(page, ctx);
	await gotoPanel(page, comic.id, panel.id);
	await imageInput(page).setInputFiles(file);
}

async function uploadPng(page: Page, ctx: Ctx, width: number, height: number) {
	await upload(page, ctx, await photoPng(page, { width, height }), { width, height });
	const before = JSON.stringify(ctx.panelImageBefore);
	await expect
		.poll(async () => JSON.stringify((await panelOf(page, ctx, 1)).image))
		.not.toBe(before);
	await expect(page.getByText(m.imageUploaded(), { exact: true })).toBeVisible();
	ctx.uploadedFiles = imageFiles((await panelOf(page, ctx, 1)).image);
}

When('I open panel {int} and upload a PNG image', async ({ page, ctx }, number: number) => {
	expect(number).toBe(1);
	await uploadPng(page, ctx, 40, 30);
});

When(
	'I open panel {int} and upload a {int} by {int} PNG image',
	async ({ page, ctx }, number: number, width: number, height: number) => {
		expect(number).toBe(1);
		await uploadPng(page, ctx, width, height);
	},
);

When('I open panel 1 and upload a text file as its image', async ({ page, ctx }) => {
	await upload(page, ctx, textFile());
});

When('I open panel 1 and upload a corrupt PNG file as its image', async ({ page, ctx }) => {
	await upload(page, ctx, corruptPng());
});

When('I restore the previous image', async ({ page }) => {
	const panelPage = new PanelPage(page);
	await activate(page, panelPage.restoreImageButton);
	await expect(panelPage.restoreImageButton).toBeHidden();
});

Given("I uploaded a PNG image as the cover and as panel 1's image", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}`);
	await coverInput(page).setInputFiles(await photoPng(page, { width: 300, height: 400 }));
	await expect.poll(async () => (await storedComic(page, comic.id)).cover?.alt).toBe(comic.title);
	await uploadPng(page, ctx, 400, 300);
});

When('I read the comic', async ({ page, ctx }) => {
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

/** The panel's image is the user's: described by the scene, with the uploaded size (scaled if large). */
async function expectMyImage(page: Page, ctx: Ctx) {
	const { visualDescription } = await panelOf(page, ctx, 1);
	const image = page.getByRole('img', { name: visualDescription, exact: true });
	await expect(image).toBeVisible();
	const upload = ctx.upload;
	expect(upload).toBeDefined();
	await expect
		.poll(() =>
			image.evaluate((element) => [
				(element as HTMLImageElement).naturalWidth,
				(element as HTMLImageElement).naturalHeight,
			]),
		)
		.toEqual([upload?.width, upload?.height]);
}

Then(
	"panel 1 shows my image captioned {string}, described by the panel's scene, also after a reload",
	async ({ page, ctx }, caption: string) => {
		const shape = caption === m.portraitImage() ? 'portrait' : 'landscape';
		expect([m.portraitImage(), m.landscapeImage()]).toContain(caption);
		await expectMyImage(page, ctx);
		await expect(variantCaption(page, shape)).toBeVisible();
		await page.reload();
		await expectMyImage(page, ctx);
		await expect(variantCaption(page, shape)).toBeVisible();
	},
);

Then('panel 1 shows my image and offers {string}', async ({ page, ctx }, restore: string) => {
	expect(restore).toBe(m.restorePreviousImage());
	await expectMyImage(page, ctx);
	await expect(new PanelPage(page).restoreImageButton).toBeVisible();
	expect(ctx.uploadedFiles?.length).toBeGreaterThan(0);
});

Then('the generated image is back, and the file of my image is deleted', async ({ page, ctx }) => {
	await expect(new PanelPage(page).newImage).toBeVisible();
	await expect.poll(async () => (await panelOf(page, ctx, 1)).image).toEqual(ctx.panelImageBefore);
	const mine = ctx.uploadedFiles ?? [];
	expect(mine.length).toBeGreaterThan(0);
	await expect
		.poll(async () => (await storedFiles(page)).filter((name) => mine.includes(name)))
		.toEqual([]);
});

Then('it offers {string}', async ({ page }, name: string) => {
	if (name === m.createLandscapeImage()) {
		await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
		return;
	}
	expect(name).toBe(m.restorePreviousImage());
	const panelPage = new PanelPage(page);
	await expect(panelPage.newImage).toBeVisible();
	await expect(panelPage.restoreImageButton).toBeVisible();
});

Then('no head next to its lines is a crop of the replaced image', async ({ page, ctx }) => {
	const replaced = ctx.replacedHeads ?? [];
	expect(replaced.length).toBeGreaterThan(0);
	await expectMyImage(page, ctx);
	await expect
		.poll(async () =>
			(await new PanelPage(page).dialogueCharacterImageFileNames()).filter((name) =>
				replaced.includes(name),
			),
		)
		.toEqual([]);
});

Then('panel 1 shows my image, and no request was sent to the server', async ({ page, ctx }) => {
	await expectMyImage(page, ctx);
	expect(ctx.serverRequests).toEqual([]);
});

Then('the stored landscape image is {int} by {int}', async ({ page, ctx }, width, height) => {
	await expect.poll(async () => (await panelOf(page, ctx, 1)).image?.landscape?.src).toBeTruthy();
	const src = (await panelOf(page, ctx, 1)).image?.landscape?.src ?? '';
	expect(await storedImageSize(page, src)).toEqual({ width, height });
});

Then('panel 1 still has its generated image and nothing to restore', async ({ page, ctx }) => {
	const panelPage = new PanelPage(page);
	await expect(panelPage.newImage).toBeVisible();
	await expect(panelPage.restoreImageButton).toBeHidden();
	expect((await panelOf(page, ctx, 1)).image).toEqual(ctx.panelImageBefore);
});

Then('the cover and panel 1 show my images', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const { visualDescription } = await panelOf(page, ctx, 1);
	const view = new ViewPage(page, comic.id);
	await expect(page.getByRole('img', { name: comic.title, exact: true })).toBeVisible();
	await expect(view.panelImage(1)).toBeVisible();
	await expect(view.panelImage(1)).toHaveAccessibleName(visualDescription);
});
