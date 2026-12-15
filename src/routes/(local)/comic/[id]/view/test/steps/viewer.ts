import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { submitWithInstructions } from '../../../../../../../tests/e2e/aiFailures';
import { comicFrom, Given, Then, When } from '../../../../../../../tests/e2e/bdd';
import {
	generatePanelImage,
	imagesFromPanel,
	storedComic,
} from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import {
	IMAGE_FORMATS,
	NO_LANDSCAPE,
	setImageFormat,
} from '../../../../../../../tests/e2e/imageFormat';
import {
	downloadComic,
	LANDSCAPE_VIEWPORT,
	loadedImageCount,
	openOffline,
	PORTRAIT_VIEWPORT,
} from '../utils/downloadedComic';
import { placeholderFrames } from '../utils/placeholderFrames';
import { ViewPage } from '../utils/viewPage';

/** The 9:16 box of a phone screen, 90% of the screen tall (REQ-417). */
const PHONE_RATIO = 9 / 16;
const PANEL_HEIGHT_SHARE = 0.9;

type Box = { x: number; y: number; width: number; height: number };

/** The page the reader is read on: the downloaded file once one is open, else the viewer. */
const readerPage = (page: Page, reader?: Page) => reader ?? page;

Given('I set its image format to {string}', async ({ page, ctx }, label: string) => {
	const format = (Object.keys(IMAGE_FORMATS) as (keyof typeof IMAGE_FORMATS)[]).find(
		(key) => IMAGE_FORMATS[key]() === label,
	);
	if (!format) {
		throw new Error(`Unknown image format "${label}"`);
	}
	await setImageFormat(page, comicFrom(ctx).id, format);
});

Given("I created the first panel's image", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await generatePanelImage(page, comic.id, comic.panels[0].id);
});

Given(
	"I created the first panel's image, but only the portrait image was made",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const panelId = comic.panels[0].id;
		await gotoHydrated(page, `/comic/${comic.id}/${panelId}`);
		await submitWithInstructions(
			page,
			page.getByRole('button', { name: m.addImage() }),
			NO_LANDSCAPE,
		);
		await expect
			.poll(async () => imagesFromPanel(await storedComic(page, comic.id), panelId).length)
			.toBeGreaterThan(0);
	},
);

When('I read the comic on a landscape screen', async ({ page, ctx }) => {
	await page.setViewportSize(LANDSCAPE_VIEWPORT);
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

When('I read the comic on a landscape screen in the dark scheme', async ({ page, ctx }) => {
	await page.emulateMedia({ colorScheme: 'dark' });
	await page.setViewportSize(LANDSCAPE_VIEWPORT);
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

When('I read the comic on a phone', async ({ page, ctx }) => {
	await page.setViewportSize(PORTRAIT_VIEWPORT);
	await new ViewPage(page, comicFrom(ctx).id).goto();
});

const SCREENS = { 'a landscape screen': LANDSCAPE_VIEWPORT, 'a phone': PORTRAIT_VIEWPORT };

When(
	/^I download the comic and open the file on (a landscape screen|a phone)$/,
	async ({ page, browser, ctx }, screen: keyof typeof SCREENS) => {
		const view = await new ViewPage(page, comicFrom(ctx).id).goto();
		const { html } = await downloadComic(view);
		ctx.reader = await openOffline(browser, html, SCREENS[screen]);
	},
);

/**
 * The first panel's image once loaded. The <img> is rendered hidden until its file is read from
 * OPFS, and a hidden element isn't found by role, so wait for it to be visible rather than count.
 */
async function firstPanelImageBox(page: Page, comicId: string): Promise<Box> {
	const image = new ViewPage(page, comicId).panelImage(1);
	await expect(image, 'the first panel has an image').toBeVisible();
	await loadedImageCount(page);
	return (await image.boundingBox()) as Box;
}

/** The first panel's placeholder frame: its largest decorative element without an image. */
async function firstPanelFrameBox(page: Page, comicId: string): Promise<Box> {
	const section = new ViewPage(page, comicId).panelSection(1);
	const frames = await placeholderFrames(section, 0);
	const [largest] = frames
		.filter((frame) => !frame.hasImage)
		.sort((a, b) => b.width * b.height - a.width * a.height);
	// A downloaded file draws no frame for a panel without an image: the panel itself is the box.
	return largest ?? ((await section.boundingBox()) as Box);
}

async function mainBox(page: Page): Promise<Box> {
	return (await page.getByRole('main').boundingBox()) as Box;
}

async function expectPhoneShapedAndCentred(page: Page, box: Box) {
	const viewport = page.viewportSize();
	const main = await mainBox(page);
	expect(viewport).not.toBeNull();
	const height = viewport?.height ?? 0;
	expect(box.height).toBeCloseTo(height * PANEL_HEIGHT_SHARE, -1);
	expect(box.width / box.height).toBeCloseTo(PHONE_RATIO, 1);
	expect(box.x + box.width / 2).toBeCloseTo(main.x + main.width / 2, -1);
}

Then(
	'the first panel is phone-shaped, nearly as tall as the screen and centred',
	async ({ page, ctx }) => {
		const reader = readerPage(page, ctx.reader);
		await expectPhoneShapedAndCentred(reader, await firstPanelImageBox(reader, comicFrom(ctx).id));
	},
);

Then(
	"the first panel's empty frame is phone-shaped, nearly as tall as the screen and centred",
	async ({ page, ctx }) => {
		const reader = readerPage(page, ctx.reader);
		await expectPhoneShapedAndCentred(reader, await firstPanelFrameBox(reader, comicFrom(ctx).id));
	},
);

async function expectFullWidthAndNearlyScreenTall(page: Page, box: Box) {
	const main = await mainBox(page);
	const height = page.viewportSize()?.height ?? 0;
	expect(box.width).toBeGreaterThanOrEqual(main.width * 0.9);
	expect(box.height).toBeGreaterThan(height * 0.8);
	expect(box.height).toBeLessThan(height);
}

/** The first panel's image, or its empty frame when the comic's user hasn't made one yet. */
async function firstPanelBox(page: Page, comicId: string, reader: Page = page): Promise<Box> {
	// The comic is stored in the app's page; a downloaded file (the reader) has no storage.
	const [panel] = (await storedComic(page, comicId)).panels;
	return panel?.image ? firstPanelImageBox(reader, comicId) : firstPanelFrameBox(reader, comicId);
}

Then(
	'the first panel is as wide as the reader and nearly as tall as the screen',
	async ({ page, ctx }) => {
		const reader = readerPage(page, ctx.reader);
		await expectFullWidthAndNearlyScreenTall(
			reader,
			await firstPanelBox(page, comicFrom(ctx).id, reader),
		);
	},
);

/**
 * The cover: the box holding the comic's `<h1>`, whether it shows an image or an empty frame.
 * Found by what it holds, not by class names, so it works in the downloaded file too.
 */
async function coverBox(page: Page): Promise<Box> {
	const title = page.getByRole('heading', { level: 1 });
	await expect(title).toBeVisible();
	await loadedImageCount(page);
	return (await title.locator('..').boundingBox()) as Box;
}

for (const subject of ['the cover', "the cover's empty frame"]) {
	Then(
		`${subject} is phone-shaped, nearly as tall as the screen and centred`,
		async ({ page, ctx }) => {
			const reader = readerPage(page, ctx.reader);
			await expectPhoneShapedAndCentred(reader, await coverBox(reader));
		},
	);
	Then(`${subject} is as wide as the reader and nearly as tall as the screen`, async ({ page }) => {
		await expectFullWidthAndNearlyScreenTall(page, await coverBox(page));
	});
}

// Not "on screen": the cover is a panel's 90dvh, so below the header it ends past a short screen.
Then('the top of the first panel is below it', async ({ page, ctx }) => {
	const cover = await coverBox(page);
	const first = await new ViewPage(page, comicFrom(ctx).id).panelSection(1).boundingBox();
	const coverBottom = cover.y + cover.height;
	expect(first?.y).toBeGreaterThanOrEqual(coverBottom);
	expect(first?.y).toBeLessThan(coverBottom + 100);
});

Then('the top of the next panel shows below it', async ({ page, ctx }) => {
	const id = comicFrom(ctx).id;
	const box = await firstPanelBox(page, id);
	const next = await new ViewPage(page, id).panelSection(2).boundingBox();
	expect(next?.y).toBeGreaterThan(box.y + box.height);
});
