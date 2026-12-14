import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import {
	errorRegion,
	failedGeneration,
	NO_IMAGE,
	submitWithInstructions,
} from '../../../../../../../tests/e2e/aiFailures';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { confirmDeletion } from '../../../../../../../tests/e2e/confirm';
import {
	generatePanelImage,
	imagesFromPanel,
	storedComic,
} from '../../../../../../../tests/e2e/createdComic';
import {
	formatNamed,
	NO_LANDSCAPE,
	NO_PORTRAIT,
	orientationsOf,
	panelImages,
	setImageFormat,
	variantCaption,
	variantSwitch,
} from '../../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../../tests/e2e/storage';
import { gotoPanel } from '../utils/characterReferences';
import { PanelPage } from '../utils/panelPage';

type Variant = 'portrait' | 'landscape';

const other = (variant: Variant): Variant => (variant === 'portrait' ? 'landscape' : 'portrait');

const createButton = (page: Page, variant: Variant) =>
	page.getByRole('button', {
		name: variant === 'portrait' ? m.createPortraitImage() : m.createLandscapeImage(),
		exact: true,
	});

const removeVariantButton = (page: Page, variant: Variant) =>
	page.getByRole('button', {
		name: variant === 'portrait' ? m.removePortraitImage() : m.removeLandscapeImage(),
		exact: true,
	});

const removeImageButton = (page: Page) =>
	page.getByRole('button', { name: m.removeImage(), exact: true });

/** Fail on a missing button, not on a timeout while tabbing for it. */
async function press(page: Page, button: Locator) {
	await expect(button).toBeVisible();
	await activate(page, button);
}

const firstPanel = (comic: Comic) => {
	const [panel] = comic.panels;
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel`);
	}
	return panel;
};

async function storedImage(page: Page, comic: Comic) {
	return (await storedComic(page, comic.id)).panels.find(({ id }) => id === firstPanel(comic).id)
		?.image;
}

/** The panel's crops, with their files. */
async function panelCrops(page: Page, comic: Comic) {
	return imagesFromPanel(await storedComic(page, comic.id), firstPanel(comic).id).map((crop) => ({
		id: crop.id,
		head: crop.head.src,
		files: [crop.head.src, crop.full.src],
	}));
}

/** What a step read before acting, to compare with afterwards. */
type Before = { image?: unknown; files: string[]; crops: Awaited<ReturnType<typeof panelCrops>> };

async function remember(page: Page, ctx: Ctx) {
	const comic = comicFrom(ctx);
	const before: Before = {
		image: await storedImage(page, comic),
		files: await storedFiles(page),
		crops: await panelCrops(page, comic),
	};
	ctx.panelImage = before;
}

const before = (ctx: Ctx) => ctx.panelImage as Before;

const openFirstPanel = (page: Page, comic: Comic) =>
	gotoPanel(page, comic.id, firstPanel(comic).id);

// REQ-103-2

Then(
	/^panel 1 has (a landscape and a portrait image|only a portrait image|only a landscape image), with head crops next to its lines$/,
	async ({ page, ctx }, images: string) => {
		const expected = images.startsWith('a landscape')
			? ['landscape', 'portrait']
			: [images.includes('portrait') ? 'portrait' : 'landscape'];
		await expect(panelImages(page)).toHaveCount(expected.length);
		expect(await orientationsOf(panelImages(page))).toEqual(expected);
		await expect
			.poll(async () => (await panelCrops(page, comicFrom(ctx))).length)
			.toBeGreaterThan(0);
		await expect(new PanelPage(page).dialogueCharacterImage.first()).toBeVisible();
	},
);

// REQ-103-3

const FAILING: Record<string, string> = {
	'the landscape image': NO_LANDSCAPE,
	'the portrait image': NO_PORTRAIT,
	'every image': NO_IMAGE,
};

When(
	/^I open panel 1 and add its image while (the landscape image|the portrait image|every image) fails$/,
	async ({ page, ctx }, failing: string) => {
		const comic = comicFrom(ctx);
		await openFirstPanel(page, comic);
		await remember(page, ctx);
		await submitWithInstructions(page, new PanelPage(page).createImageButton, FAILING[failing]);
	},
);

Then(
	/^only the (portrait|landscape) image is saved, also after a reload, and the error says the (landscape|portrait) image failed$/,
	async ({ page, ctx }, kept: string, failed: string) => {
		await expect(errorRegion(page)).toContainText(
			failed === 'landscape' ? m.landscapeImageFailed() : m.portraitImageFailed(),
		);
		for (const reload of [false, true]) {
			if (reload) {
				await page.reload();
			}
			await expect(panelImages(page)).toHaveCount(1);
			expect(await orientationsOf(panelImages(page))).toEqual([kept]);
			await expect(variantCaption(page, kept as Variant)).toBeVisible();
		}
		const image = await storedImage(page, comicFrom(ctx));
		expect(image?.[kept as Variant]).toBeDefined();
		expect(image?.[failed as Variant]).toBeUndefined();
	},
);

Then('the generation fails and nothing is saved', async ({ page, ctx }) => {
	await expect(failedGeneration(page)).toBeVisible();
	await expect(panelImages(page)).toHaveCount(0);
	expect(await storedFiles(page)).toEqual(before(ctx).files);
	expect(await storedImage(page, comicFrom(ctx))).toBeUndefined();
});

// REQ-103-4, REQ-279-1, REQ-279-2, REQ-279-3: a panel image made under one format, viewed under another.

Given(
	/^panel 1 has (no image|a "(?:Portrait only|Landscape only|Portrait and landscape)" image) and the comic is now "(.+)"$/,
	async ({ page, ctx }, image: string, now: string) => {
		const comic = comicFrom(ctx);
		const madeAs = /"(.+)"/.exec(image)?.[1];
		if (madeAs) {
			await setImageFormat(page, comic.id, formatNamed(madeAs));
			await generatePanelImage(page, comic.id, firstPanel(comic).id);
			await expect.poll(async () => (await panelCrops(page, comic)).length).toBeGreaterThan(0);
		}
		if (now !== madeAs) {
			await setImageFormat(page, comic.id, formatNamed(now));
		}
		ctx.comic = await storedComic(page, comic.id);
	},
);

Then(
	/^its images are captioned ("Landscape" and "Portrait"|"Portrait" only|"Landscape" only)$/,
	async ({ page }, captions: string) => {
		const shown: Variant[] = captions.includes(' and ')
			? ['landscape', 'portrait']
			: [captions.includes('Portrait') ? 'portrait' : 'landscape'];
		await expect(panelImages(page)).toHaveCount(shown.length);
		expect(await orientationsOf(panelImages(page))).toEqual(shown);
		for (const variant of ['portrait', 'landscape'] as const) {
			if (shown.includes(variant)) {
				await expect(variantCaption(page, variant)).toBeVisible();
			} else {
				await expect(variantCaption(page, variant)).toBeHidden();
			}
		}
	},
);

When(
	/^I open panel 1 (and create the (?:portrait|landscape) image|and create the landscape image, which fails|and look at its image section|and switch it to "(?:Portrait|Landscape)")$/,
	async ({ page, ctx }, action: string) => {
		const comic = comicFrom(ctx);
		await PanelPage.recordImageFileNames(page);
		await openFirstPanel(page, comic);
		await remember(page, ctx);
		if (action.endsWith(', which fails')) {
			await expect(createButton(page, 'landscape')).toBeVisible();
			await submitWithInstructions(page, createButton(page, 'landscape'), NO_IMAGE);
		} else if (action.startsWith('and create')) {
			const variant: Variant = action.includes('portrait') ? 'portrait' : 'landscape';
			await expect(createButton(page, other(variant))).toBeHidden();
			await press(page, createButton(page, variant));
			await expect(panelImages(page)).toHaveCount(2);
		} else if (action.startsWith('and switch')) {
			const variant: Variant = action.includes('Portrait') ? 'portrait' : 'landscape';
			await press(page, variantSwitch(page, variant));
		}
	},
);

Then(
	/^both images show, and the (portrait|landscape) image is the same file as before$/,
	async ({ page, ctx }, kept: string) => {
		await expect(panelImages(page)).toHaveCount(2);
		expect(await orientationsOf(panelImages(page))).toEqual(['landscape', 'portrait']);
		await expect(variantCaption(page, 'portrait')).toBeVisible();
		await expect(variantCaption(page, 'landscape')).toBeVisible();
		const image = await storedImage(page, comicFrom(ctx));
		const old = before(ctx).image as typeof image;
		expect(image?.[kept as Variant]?.src).toBe(old?.[kept as Variant]?.src);
		expect(image?.[other(kept as Variant)]?.src).toBeTruthy();
		await expect(createButton(page, 'portrait')).toBeHidden();
		await expect(createButton(page, 'landscape')).toBeHidden();
	},
);

Then(
	'the generation fails, and the panel image and its files are unchanged',
	async ({ page, ctx }) => {
		await expect(failedGeneration(page)).toBeVisible();
		await expect(panelImages(page)).toHaveCount(1);
		expect(await storedImage(page, comicFrom(ctx))).toEqual(before(ctx).image);
		expect(await storedFiles(page)).toEqual(before(ctx).files);
	},
);

Then('no "Create … image" button is offered', async ({ page }) => {
	await expect(
		new PanelPage(page).createImageButton
			.or(removeImageButton(page))
			.or(removeVariantButton(page, 'portrait'))
			.first(),
	).toBeVisible();
	await expect(createButton(page, 'portrait')).toBeHidden();
	await expect(createButton(page, 'landscape')).toBeHidden();
});

Then(
	/^"Create (portrait|landscape) image" shows in its place, and the comic is still "(.+)" after a reload$/,
	async ({ page, ctx }, variant: string, format: string) => {
		const comic = comicFrom(ctx);
		await expect(createButton(page, variant as Variant)).toBeVisible();
		await expect(panelImages(page)).toHaveCount(0);
		await page.reload();
		// The switch only changes the view: the stored variant shows again.
		await expect(panelImages(page)).toHaveCount(1);
		expect(await orientationsOf(panelImages(page))).toEqual([other(variant as Variant)]);
		expect((await storedComic(page, comic.id)).imageFormat).toBe(formatNamed(format));
	},
);

// REQ-279-2, REQ-279-3

When(
	/^I open panel 1 and remove the (portrait|landscape) image$/,
	async ({ page, ctx }, removed: string) => {
		const comic = comicFrom(ctx);
		await PanelPage.recordImageFileNames(page);
		await openFirstPanel(page, comic);
		await expect(panelImages(page)).toHaveCount(2);
		await remember(page, ctx);
		// Two variants: the per-variant buttons, not the plain "Remove image".
		await expect(removeImageButton(page)).toBeHidden();
		await press(page, removeVariantButton(page, removed as Variant));
		await confirmDeletion(page);
		await expect(panelImages(page)).toHaveCount(1);
	},
);

Then(
	/^only the (portrait|landscape) image is left, the (portrait|landscape) file is deleted, and "Remove image" applies with no restore point$/,
	async ({ page, ctx }, kept: string, removed: string) => {
		const old = before(ctx).image as Awaited<ReturnType<typeof storedImage>>;
		const removedFile = old?.[removed as Variant]?.src;
		expect(removedFile).toBeTruthy();
		expect(await orientationsOf(panelImages(page))).toEqual([kept]);
		await expect(variantCaption(page, removed as Variant)).toBeHidden();
		await expect(variantCaption(page, kept as Variant)).toBeVisible();
		await expect.poll(() => storedFiles(page)).not.toContain(removedFile);
		const image = await storedImage(page, comicFrom(ctx));
		expect(image?.[kept as Variant]?.src).toBe(old?.[kept as Variant]?.src);
		expect(image?.[removed as Variant]).toBeUndefined();
		await expect(removeImageButton(page)).toBeVisible();
		await expect(removeVariantButton(page, kept as Variant)).toBeHidden();
		await expect(page.getByRole('button', { name: m.restorePreviousImage() })).toBeHidden();
	},
);

Then(
	"panel 1's character crops are all new, the heads next to its lines are those crops, and the old crop files are deleted",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const old = before(ctx).crops;
		expect(old.length).toBeGreaterThan(0);
		await expect
			.poll(async () => {
				const ids = (await panelCrops(page, comic)).map(({ id }) => id);
				return ids.length > 0 && ids.every((id) => !old.some((crop) => crop.id === id));
			})
			.toBe(true);
		const heads = (await panelCrops(page, comic)).map(({ head }) => head);
		const panelPage = new PanelPage(page);
		await expect(panelPage.dialogueCharacterImage.first()).toBeVisible();
		await expect
			.poll(async () => {
				const shown = await panelPage.dialogueCharacterImageFileNames();
				return shown.length > 0 && shown.every((name) => heads.includes(name));
			})
			.toBe(true);
		const files = await storedFiles(page);
		for (const file of old.flatMap((crop) => crop.files)) {
			expect(files).not.toContain(file);
		}
	},
);
