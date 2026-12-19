// Uploading one's own picture as a panel's image (REQ-584) and attaching a photo in the
// Generate drawer (REQ-354, REQ-447-2).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { ImageVariant } from '#lib/types/comic.ts';
import { activityCard, anyActivityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { createComic } from '../../createdComic';
import { activate, typeInto } from '../../keyboard';
import { comicOf, formatNamed, openPanel, stored, VARIANT_TABS } from '../../panelImages';
import { openCover } from '../../covers';
import { ReaderPage } from '../../reader/pages/readerPage';
import { NOT_PICTURES, pngFile, sizeOf } from '../../pictures';
import { control, type Plan } from '../../requests';
import { storedFiles } from '../../storage';
import { WorkspacePage } from '../pages/workspacePage';

Given(
	'I made a comic in {string} format from the article {string}',
	async ({ page, ctx }, format: string, url: string) => {
		ctx.comicUrl = await createComic(page, { source: url, format: formatNamed(format) });
	},
);

// Uploading (REQ-584)

/** Uploads a picture to panel 1 and notes every API request sent meanwhile (REQ-584-5). */
async function upload(page: Page, ctx: Ctx, file: Parameters<WorkspacePage['chooseFile']>[1]) {
	const workspace = await openPanel(page, ctx, 1);
	ctx.panelBefore = (await stored(page, ctx)).panels[0];
	const calls: string[] = [];
	ctx.apiCalls = calls;
	page.on('request', (request) => {
		if (new URL(request.url()).pathname.startsWith('/api/')) {
			calls.push(request.url());
		}
	});
	await workspace.chooseFile(workspace.upload, file);
	return workspace;
}

When(
	/^I open panel 1 and upload a ((?:\d+ by \d+ )?)PNG image$/,
	async ({ page, ctx }, size: string) => {
		const { width, height } = sizeOf(size);
		await upload(page, ctx, await pngFile(page, width, height));
		// The picture is in the comic once its files are.
		await expect
			.poll(async () => (await stored(page, ctx)).panels[0]?.image)
			.not.toEqual(ctx.panelBefore?.image);
	},
);

When(
	/^I open panel 1 and upload (a text file|a corrupt PNG file) as its image$/,
	async ({ page, ctx }, file: string) => {
		await upload(page, ctx, NOT_PICTURES[file]!);
	},
);

/** Panel 1's stage shows `variant`, on its tab when the format has tabs. */
async function showVariant(page: Page, variant: ImageVariant) {
	const workspace = new WorkspacePage(page);
	if ((await workspace.variantTabs.count()) > 0) {
		await workspace.pickVariant(VARIANT_TABS[variant]());
	}
	return workspace;
}

Then(
	/^panel 1 shows my image as its (portrait|landscape) image, described by the panel's scene, also after a reload$/,
	async ({ page, ctx }, variant: ImageVariant) => {
		const check = async () => {
			const panel = (await stored(page, ctx)).panels[0];
			const shown = panel?.image?.[variant];
			// The 300 by 400 picture, or the 400 wide ones.
			expect(shown?.width).toBe(variant === 'portrait' ? 300 : 400);
			expect(panel?.image?.alt).toBe(panel?.visualDescription);
			expect(await storedFiles(page)).toContain(shown?.src);
			const workspace = await showVariant(page, variant);
			const image = workspace.stage.getByRole('img', {
				name: panel?.visualDescription,
				exact: true,
			});
			await expect(image).toBeVisible();
			expect(await image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
		};
		await check();
		await page.reload();
		await check();
	},
);

// REQ-584-3: the missing shape is on its own tab.
/** The variant whose tab offers to create it, for "Create … image". */
const CREATES: Record<string, ImageVariant> = {
	[m.createPortraitImage()]: 'portrait',
	[m.createLandscapeImage()]: 'landscape',
};

// REQ-584-3: a missing shape is offered on its own tab. REQ-048: Restore previous is on the stage.
Then('it offers {string}', async ({ page }, name: string) => {
	const variant = CREATES[name];
	const workspace = variant ? await showVariant(page, variant) : new WorkspacePage(page);
	await expect(workspace.stage.getByRole('button', { name, exact: true }).first()).toBeVisible();
});

Then('no head next to its lines is a crop of the replaced image', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	const panel = comic.panels[0];
	const replaced = new Set(ctx.panelBefore?.imageCropIds ?? []);
	expect(replaced.size).toBeGreaterThan(0);
	expect(panel?.imageCropIds?.some((id) => replaced.has(id)) ?? false).toBe(false);
	// The crops of the replaced image stay only for "Restore previous".
	expect(panel?.previousImage?.cropIds).toEqual(ctx.panelBefore?.imageCropIds);
	const lines = new WorkspacePage(page).inspector.getByRole('list').last().getByRole('listitem');
	await expect(lines.first()).toBeVisible();
	await expect(lines.locator('img')).toHaveCount(0);
});

Then('panel 1 shows my image, and no request was sent to the server', async ({ page, ctx }) => {
	const panel = (await stored(page, ctx)).panels[0];
	await expect(
		new WorkspacePage(page).stage.getByRole('img', { name: panel?.visualDescription, exact: true }),
	).toBeVisible();
	expect(ctx.apiCalls).toEqual([]);
});

Then(
	/^the stored (portrait|landscape) image is (\d+) by (\d+)$/,
	async ({ page, ctx }, variant: ImageVariant, width: string, height: string) => {
		const shown = (await stored(page, ctx)).panels[0]?.image?.[variant];
		expect([shown?.width, shown?.height]).toEqual([Number(width), Number(height)]);
		// The file itself is that size, not only what the comic says.
		const drawn = await page.evaluate(async (src) => {
			const root = await navigator.storage.getDirectory();
			const bitmap = await createImageBitmap(await (await root.getFileHandle(src)).getFile());
			return [bitmap.width, bitmap.height];
		}, shown?.src ?? '');
		expect(drawn).toEqual([Number(width), Number(height)]);
	},
);

Then('I am asked to choose a PNG, JPEG or WebP image', async ({ page }) => {
	await expect(new WorkspacePage(page).chooseImage).toBeVisible();
});

Then('panel 1 still has its generated image and nothing to restore', async ({ page, ctx }) => {
	const panel = (await stored(page, ctx)).panels[0];
	expect(panel?.image).toEqual(ctx.panelBefore?.image);
	expect(panel?.previousImage).toBeUndefined();
});

// Attaching a photo (REQ-354)

/** Opens the Generate drawer on the panel shown, unless it is open. */
async function openDrawer(page: Page) {
	const workspace = new WorkspacePage(page);
	if (!(await workspace.send.isVisible())) {
		await activate(page, workspace.generate);
	}
	return workspace;
}

/** The drawer's file chooser given `count` pictures at once, watching the requests from here on. */
async function choose(page: Page, ctx: Ctx, count: number, size = '', plan: Plan = {}) {
	ctx.requests ??= await control(page, 'panelImage', plan);
	ctx.photoRequests ??= await control(page, 'photo');
	ctx.card = 'panel';
	const workspace = await openDrawer(page);
	const { width, height } = sizeOf(size);
	const file = await pngFile(page, width, height);
	ctx.pictureBytes = file.buffer.length;
	await workspace.chooseFile(
		workspace.attachPhoto,
		Array.from({ length: count }, () => file),
	);
	return workspace;
}

/** Attaches pictures in the drawer, and waits for each one's preview. */
async function attach(page: Page, ctx: Ctx, size = '', plan: Plan = {}, count = 1) {
	const workspace = await choose(page, ctx, count, size, plan);
	await expect(workspace.photoPreviews).toHaveCount(count);
	return workspace;
}

When(/^I attach a ((?:\d+ by \d+ )?)PNG photo$/, async ({ page, ctx }, size: string) => {
	await attach(page, ctx, size);
});

const COUNTS: Record<string, number> = { two: 2 };
const countOf = (word: string) => COUNTS[word] ?? Number(word);

When(
	/^I attach (\d+|two) ((?:\d+ by \d+ )?)PNG photos$/,
	async ({ page, ctx }, count: string, size: string) => {
		await attach(page, ctx, size, {}, countOf(count));
	},
);

// The drawer takes four; the rest of what was chosen is left out (REQ-551-1).
When(/^I choose (\d+) PNG photos at once$/, async ({ page, ctx }, count: string) => {
	await choose(page, ctx, Number(count));
});

When(
	/^I attach (a text file|a corrupt PNG file) as my photo$/,
	async ({ page, ctx }, file: string) => {
		ctx.requests ??= await control(page, 'panelImage');
		ctx.photoRequests ??= await control(page, 'photo');
		const workspace = await openDrawer(page);
		await workspace.chooseFile(workspace.attachPhoto, NOT_PICTURES[file]!);
	},
);

/** Every attached photo shows, and the browser could draw it. */
async function expectPreviews(page: Page, count: number) {
	const workspace = new WorkspacePage(page);
	await expect(workspace.photoPreviews).toHaveCount(count);
	for (const preview of await workspace.photoPreviews.all()) {
		await expect(preview).toBeVisible();
		expect(await preview.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
	}
	return workspace;
}

Then('I see a preview of the photo and a way to remove it', async ({ page }) => {
	const workspace = await expectPreviews(page, 1);
	await expect(workspace.removePhoto).toBeVisible();
});

Then('I see a preview of each photo and a way to remove it', async ({ page }) => {
	const workspace = await expectPreviews(page, 3);
	await expect(workspace.removePhotos).toHaveCount(3);
	for (const n of [1, 2, 3]) {
		await expect(workspace.removePhotoNumber(n)).toBeVisible();
	}
});

When(/^I choose "Remove photo (\d+)"$/, async ({ page }, n: string) => {
	await activate(page, new WorkspacePage(page).removePhotoNumber(Number(n)));
});

Then('I see the previews of the other {int} photos', async ({ page }, count: number) => {
	const workspace = await expectPreviews(page, count);
	await expect(workspace.removePhotos).toHaveCount(count);
});

Then('{int} photos are attached', async ({ page }, count: number) => {
	await expectPreviews(page, count);
});

Then('{string} is no longer offered', async ({ page }, name: string) => {
	await expect(
		new WorkspacePage(page).stage.getByRole('button', { name, exact: true }),
	).toHaveCount(0);
});

Then('I read {string}', async ({ page }, text: string) => {
	await expect(new WorkspacePage(page).stage.getByText(text, { exact: true })).toBeVisible();
});

When('I remove the photo', async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await activate(page, workspace.removePhoto);
	// Focus goes back to the button that attaches one.
	await expect(workspace.attachPhoto).toBeFocused();
});

Then(/^(?:the preview is gone|no photo preview is shown)$/, async ({ page }) => {
	await expect(new WorkspacePage(page).photoPreview).toHaveCount(0);
});

When('I type the instructions {string}', async ({ page, ctx }, text: string) => {
	const workspace = await openDrawer(page);
	ctx.typed = text;
	await typeInto(page, workspace.instructions, text);
});

When('I add the image', async ({ page, ctx }) => {
	ctx.requests ??= await control(page, 'panelImage');
	ctx.card = 'panel';
	const workspace = await openDrawer(page);
	await activate(page, workspace.send);
});

/** The image request the browser sent, once it has. */
async function sentRequest(ctx: Ctx) {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	return JSON.parse(ctx.requests?.bodies[0] ?? '{}') as { photoIds?: string[] };
}

/** Every data URL in a request body, wherever it sits. */
const dataUrlsIn = (body: string) => body.match(/data:image\/[^"]*/g) ?? [];

/** The one photo a request still holds inside it, which the image request no longer does. */
const photosIn = (body: unknown) =>
	JSON.stringify(body).match(/"photoImage":"data:image\/[^"]*"/g) ?? [];

/** What each photo's own request sent, once the browser has sent `count` of them. */
async function sentPhotos(ctx: Ctx, count: number) {
	await expect.poll(() => ctx.photoRequests?.bodies.length ?? 0).toBeGreaterThanOrEqual(count);
	return ctx.photoRequests?.bodies ?? [];
}

Then('each photo is sent ahead in a request of its own', async ({ ctx }) => {
	const bodies = await sentPhotos(ctx, 3);
	expect(bodies).toHaveLength(3);
	// Each carries one photo, and none the instructions.
	for (const body of bodies) {
		expect(dataUrlsIn(body)).toHaveLength(1);
		expect(body).not.toContain(ctx.typed);
	}
});

Then(
	'the image request uses those 3 photos and the instructions, with no photo inside it',
	async ({ ctx }) => {
		const body = await sentRequest(ctx);
		expect(body.photoIds).toHaveLength(3);
		expect(new Set(body.photoIds).size).toBe(3);
		expect(photosIn(body)).toHaveLength(0);
		expect(JSON.stringify(body)).not.toContain('data:image');
		expect(JSON.stringify(body)).toContain(ctx.typed);
	},
);

Then(/^the request has (no photo|the photo once)$/, async ({ ctx }, photo: string) => {
	const body = await sentRequest(ctx);
	const count = photo === 'no photo' ? 0 : 1;
	expect(body.photoIds ?? []).toHaveLength(count);
	expect(ctx.photoRequests?.bodies ?? []).toHaveLength(count);
});

/** The panel's new image came, and the card has gone. */
async function newImage(page: Page, ctx: Ctx) {
	await expect(anyActivityCard(page, 'panel')).toHaveCount(0, { timeout: 30_000 });
	await expect(new WorkspacePage(page).image).toBeVisible();
	return (await stored(page, ctx)).panels[0]?.image;
}

Then('the panel has the new image', async ({ page, ctx }) => {
	expect(await newImage(page, ctx)).toBeDefined();
});

Then('the panel has a portrait and a landscape image', async ({ page, ctx }) => {
	const image = await newImage(page, ctx);
	expect([Boolean(image?.portrait), Boolean(image?.landscape)]).toEqual([true, true]);
});

Then('each photo is sent in a request under 4 MB, smaller than its file', async ({ ctx }) => {
	const bodies = await sentPhotos(ctx, 2);
	expect(bodies).toHaveLength(2);
	for (const body of bodies) {
		expect(body.length).toBeLessThan(4 * 1024 * 1024);
		const [photo = ''] = dataUrlsIn(body);
		expect(Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64').length).toBeLessThan(
			ctx.pictureBytes ?? 0,
		);
	}
});

Then('no request is sent', async ({ ctx }) => {
	expect(ctx.requests?.bodies).toEqual([]);
	expect(ctx.photoRequests?.bodies ?? []).toEqual([]);
});

Then('no photo is attached', async ({ page }) => {
	const workspace = await openDrawer(page);
	await expect(workspace.attachPhoto).toBeVisible();
	await expect(workspace.photoPreview).toHaveCount(0);
});

Then('my browser storage holds no copy of the photo', async ({ page, ctx }) => {
	const saved = await page.evaluate(() => Object.values({ ...localStorage }).join('\n'));
	expect(saved).not.toContain('data:image');
	// Every image file belongs to the comic: none is a kept photo.
	const comic = JSON.stringify(await stored(page, ctx));
	for (const file of await storedFiles(page)) {
		expect(comic).toContain(file);
	}
});

Then('I see an error', async ({ page }) => {
	await expect(activityCard(page, 'panel', 'failed')).toBeVisible({ timeout: 30_000 });
});

/** Closes the error card, and the drawer has `count` photos in it. */
async function stillAttached(page: Page, count: number) {
	const card = activityCard(page, 'panel', 'failed');
	await activate(page, card.getByRole('button', { name: m.close(), exact: true }));
	await expectPreviews(page, count);
}

Then('the photo is still attached', async ({ page }) => {
	await stillAttached(page, 1);
});

Then('both photos are still attached', async ({ page }) => {
	await stillAttached(page, 2);
});

// REQ-447-2: Try again sends the photo again.
When(
	/^I attach a PNG photo and generate a new image for panel 1 with the instructions "([^"]*)" and it fails the first time$/,
	async ({ page, ctx }, text: string) => {
		await openPanel(page, ctx, 1);
		const workspace = await attach(page, ctx, '', { failFirst: 1, hold: true });
		ctx.typed = text;
		await typeInto(page, workspace.instructions, text);
		await activate(page, workspace.send);
		await expect(activityCard(page, 'panel', 'failed')).toBeVisible({ timeout: 30_000 });
	},
);

// REQ-584-9

Given("I uploaded a PNG image as the cover and as panel 1's image", async ({ page, ctx }) => {
	const before = await stored(page, ctx);
	const cover = await openCover(page, ctx);
	await cover.chooseFile(cover.upload, await pngFile(page, 300, 400));
	await expect.poll(async () => (await stored(page, ctx)).cover).not.toEqual(before.cover);
	await upload(page, ctx, await pngFile(page, 300, 400));
	await expect
		.poll(async () => (await stored(page, ctx)).panels[0]?.image)
		.not.toEqual(ctx.panelBefore?.image);
});

Then('the cover and panel 1 show my images', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	const reader = new ReaderPage(page, comicOf(ctx));
	const shown = [
		[reader.coverImage, comic.cover?.portrait],
		[reader.panelImage(1), comic.panels[0]?.image?.portrait],
	] as const;
	for (const [image, file] of shown) {
		expect(file, 'the uploaded image is stored').toBeDefined();
		await expect(image).toBeVisible();
		// The file the Reader draws is the one stored for it, at the size it was stored.
		await expect
			.poll(() =>
				image.evaluate((element) => {
					const { naturalWidth, naturalHeight } = element as HTMLImageElement;
					return [naturalWidth, naturalHeight];
				}),
			)
			.toEqual([file!.width, file!.height]);
	}
});
