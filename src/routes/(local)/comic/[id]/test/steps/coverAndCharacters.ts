import { m } from '#lib/paraglide/messages.js';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Locator, type Page } from '@playwright/test';
import {
	errorRegion,
	expectFriendlyAiError,
	NO_IMAGE,
	NO_IMAGE_ONCE,
	openDetails,
	submitWithInstructions,
} from '../../../../../../tests/e2e/aiFailures';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { deleteCover } from '../../../../../../tests/e2e/cover';
import {
	deletePanel,
	generatePanelImage,
	imagesFromPanel,
	storedComic,
	type CharacterImage,
} from '../../../../../../tests/e2e/createdComic';
import { closeFailedDialog, failedDialog } from '../../../../../../tests/e2e/generatingOverlay';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { panelRows } from '../../../../../../tests/e2e/pages';
import {
	formatNamed,
	NO_LANDSCAPE,
	orientationsOf,
	setImageFormat,
	variantCaption,
} from '../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../tests/e2e/storage';
import { LandingPage } from '../../../../test/utils/landingPage';
import { PanelPage } from '../../[panel]/test/utils/panelPage';
import { characterSection, characterTile, cropDialog } from '../utils/comicPage';
import {
	activateVisible,
	cropOf,
	currentCrop,
	expectFilesGone,
	filesOf,
	fixButton,
	fixCrop,
	headControl,
	openCropDialog,
	readMarks,
	storedCrops,
	undoButton,
	undoFix,
	type Crop,
} from '../utils/cropFix';

const addCoverButton = (page: Page) =>
	page.getByRole('button', { name: m.addCover(), exact: true });

/** The comic page's cover images: its variants share the cover's alt text. */
const coverImages = (page: Page, alt: string): Locator =>
	page.getByRole('img', { name: alt, exact: true });

async function storedCover(page: Page, comicId: string) {
	await expect.poll(async () => (await storedComic(page, comicId)).cover).toBeDefined();
	const { cover } = await storedComic(page, comicId);
	if (!cover) {
		throw new Error('comic has no cover');
	}
	return cover;
}

// REQ-011

Given('it is {string} and has no cover', async ({ page, ctx }, label: string) => {
	const { id } = comicFrom(ctx);
	const format = formatNamed(label);
	await setImageFormat(page, id, format);
	await gotoHydrated(page, `/comic/${id}`);
	await deleteCover(page);
	await expect(addCoverButton(page)).toBeVisible();
	expect((await storedComic(page, id)).cover).toBeUndefined();
	ctx.filesBefore = await storedFiles(page);
});

// Each failure is a marker in the cover's instructions, read by the mock AI.
const COVER_FAILURES: Record<string, string> = {
	", and the AI's first answer has no image": NO_IMAGE_ONCE,
	', and the landscape image fails': NO_LANDSCAPE,
	', and no answer has an image': NO_IMAGE,
};

When(/^I ask for a new cover(.*)$/, async ({ page }, failure: string) => {
	if (failure === '') {
		await activate(page, addCoverButton(page));
		return;
	}
	const marker = COVER_FAILURES[failure];
	expect(marker, `unknown cover failure "${failure}"`).toBeDefined();
	await submitWithInstructions(page, addCoverButton(page), marker);
});

Then('a portrait and a landscape cover show', async ({ page, ctx }) => {
	const cover = await storedCover(page, comicFrom(ctx).id);
	await expect(coverImages(page, cover.alt)).toHaveCount(2);
	expect(await orientationsOf(coverImages(page, cover.alt))).toEqual(['landscape', 'portrait']);
	await expect(errorRegion(page)).toBeEmpty();
});

Then("only a landscape cover shows, and my library's card shows it", async ({ page, ctx }) => {
	const { id, title } = comicFrom(ctx);
	const cover = await storedCover(page, id);
	expect(cover.portrait).toBeUndefined();
	await expect(coverImages(page, cover.alt)).toHaveCount(1);
	expect(await orientationsOf(coverImages(page, cover.alt))).toEqual(['landscape']);
	await expect(variantCaption(page, 'landscape')).toBeVisible();
	await expect(variantCaption(page, 'portrait')).toBeHidden();

	const landing = await new LandingPage(page).goto();
	const image = landing.card(title).locator('img');
	await expect(image).toBeVisible();
	// Waits for the lazy-loaded image; a bare natural-size read of an unloaded one says portrait.
	expect(await orientationsOf(image)).toEqual(['landscape']);
});

Then(
	'only the portrait cover shows, with the error that the landscape one failed',
	async ({ page, ctx }) => {
		await expect(errorRegion(page)).toContainText(m.landscapeImageFailed());
		const cover = await storedCover(page, comicFrom(ctx).id);
		expect(cover.portrait).toBeDefined();
		expect(cover.landscape).toBeUndefined();
		await expect(coverImages(page, cover.alt)).toHaveCount(1);
		expect(await orientationsOf(coverImages(page, cover.alt))).toEqual(['portrait']);
		await expect(variantCaption(page, 'portrait')).toBeVisible();
	},
);

Then(
	'a friendly error with details shows, and no cover or file is saved',
	async ({ page, ctx }) => {
		const { id } = comicFrom(ctx);
		const url = page.url();
		await expectFriendlyAiError(page, m.aiNoImage());
		await openDetails(page);
		expect((await storedComic(page, id)).cover).toBeUndefined();
		expect(await storedFiles(page)).toEqual(ctx.filesBefore);
		expect(page.url()).toBe(url);
	},
);

// REQ-012

When('I delete its whole cover', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	await deleteCover(page);
});

Then('the comic page shows no cover and offers {string}', async ({ page, ctx }, add: string) => {
	expect(add).toBe(m.addCover());
	const comic = comicFrom(ctx);
	await expect(addCoverButton(page)).toBeVisible();
	await expect(coverImages(page, String(comic.cover?.alt))).toHaveCount(0);
	expect((await storedComic(page, comic.id)).cover).toBeUndefined();
});

// REQ-013

const panelItems = (page: Page) => panelRows(page);

Then(
	'the comic has one panel fewer, and panel {int} is the one that was panel {int}',
	async ({ page, ctx }, now: number, was: number) => {
		const before = comicFrom(ctx);
		await expect(panelItems(page)).toHaveCount(before.panels.length - 1);
		const after = await storedComic(page, before.id);
		expect(after.panels.map(({ id }) => id)).toEqual(
			before.panels.filter((_, index) => index !== now - 1).map(({ id }) => id),
		);
		expect(after.panels[now - 1]?.id).toBe(before.panels[was - 1]?.id);
		await expect(panelItems(page).nth(now - 1)).toContainText(
			before.panels[was - 1]?.editorialTitle ?? '',
		);
	},
);

// REQ-014

Then(
	'each character has a thumbnail for each panel it appears in, and previewing it shows the crop from the panel image',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		expect(comic.characters.length).toBeGreaterThan(0);
		for (const character of comic.characters) {
			const panels = comic.panels.filter((panel) =>
				panel.image?.portrait?.characters?.some(({ id }) => id === character.id),
			);
			expect(panels.length).toBeGreaterThan(0);
			for (const panel of panels) {
				const number = comic.panels.indexOf(panel) + 1;
				const entry = characterTile(page, character.name, number);
				await expect(entry.getByText(m.characterCropMissing())).toBeVisible();
				await activate(
					page,
					entry.getByRole('button', {
						name: m.characterPreviewCrop({ name: character.name, number }),
					}),
				);
				// Example images ship in static/, not OPFS; the preview still reads them.
				await expect(entry.locator('img[src^="blob:"]')).toBeVisible();
			}
		}
	},
);

// REQ-101-1

// Head sizes of the first two characters in the mock panel image (PANEL_IMAGE_DATA), in the
// comic's order.
const HEAD_SIZES = [
	[170, 200],
	[190, 220],
];

/** Each character's number of stored crops from the panel. */
async function cropCounts(page: Page, comicId: string, panelId: string): Promise<number[]> {
	const { characters } = await storedComic(page, comicId);
	return characters.map(({ images }) => images.filter((image) => image.panelId === panelId).length);
}

const headCrop = (page: Page, comic: Comic, index: number) =>
	headControl(page, cropOf({ ...comic, characters: comic.characters.slice(index) }));

Then('each character says {string} and shows no crop', async ({ page, ctx }, none: string) => {
	expect(none).toBe(m.characterNoImages());
	const comic = comicFrom(ctx);
	for (const { name } of comic.characters) {
		const section = characterSection(page, name);
		await expect(section.getByText(none)).toBeVisible();
		await expect(section.getByRole('img')).toHaveCount(0);
	}
});

When(
	'I generate an image for panel {int} and open the comic page again',
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		const panel = comic.panels[number - 1];
		await generatePanelImage(page, comic.id, panel.id);
		// The mock places every character in the panel image, so each gets a crop.
		await expect
			.poll(() => cropCounts(page, comic.id, panel.id))
			.toEqual(comic.characters.map(() => 1));
		await gotoHydrated(page, `/comic/${comic.id}`);
		ctx.comic = await storedComic(page, comic.id);
	},
);

When(
	'I generate a new image for panel {int} and reload the comic page',
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		const panel = comic.panels[number - 1];
		await gotoHydrated(page, `/comic/${comic.id}/${panel.id}`);
		await activate(page, page.getByRole('button', { name: m.generateNewImage() }));
		await expect
			.poll(() => cropCounts(page, comic.id, panel.id))
			.toEqual(comic.characters.map(() => 2));
		await gotoHydrated(page, `/comic/${comic.id}`);
	},
);

Then(
	'each character shows one head crop for panel 1, named after the character and the panel, at its own size',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		for (const [index, { name }] of comic.characters.entries()) {
			const control = headCrop(page, comic, index);
			await expect(control).toHaveCount(1);
			await expect(control.locator('img')).toHaveCount(1);
			await expect(characterSection(page, name).getByText(m.characterNoImages())).toHaveCount(0);
			const size = HEAD_SIZES[index];
			if (size) {
				await expect
					.poll(() =>
						control
							.locator('img')
							.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight]),
					)
					.toEqual(size);
			}
		}
	},
);

Then(
	"activating the first character's head crop shows its full-body crop in a dialog",
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const crop = cropOf(comic);
		const full = cropDialog(page).getByRole('img', { name: m.characterFullAlt(crop.params) });
		await expect(full).toBeHidden();
		await activate(page, headControl(page, crop));
		await expect(full.and(page.locator('img[src^="blob:"]'))).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(cropDialog(page)).toBeHidden();
	},
);

Then('each character still shows one head crop for panel 1', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	for (const index of comic.characters.keys()) {
		const head = headCrop(page, comic, index).locator('img');
		await expect(head).toHaveCount(1);
		await expect(head).toHaveAttribute('src', /^blob:/);
	}
});

// REQ-219-1

When("I open the first character's crop for panel 1", async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await gotoHydrated(page, `/comic/${comic.id}`);
	await openCropDialog(page, cropOf(comic));
});

Then('it offers {string} and no {string}', async ({ page, ctx }, fix: string, undo: string) => {
	const crop = cropOf(comicFrom(ctx));
	expect(m.fixCharacterCrop(crop.params)).toContain(fix);
	expect(m.undoCharacterCropFix(crop.params)).toContain(undo);
	await expect(fixButton(page, crop)).toBeVisible();
	await expect(undoButton(page, crop)).toHaveCount(0);
});

When('I fix the crop', async ({ page, ctx }) => {
	const crop = cropOf(comicFrom(ctx));
	ctx.cropsBefore = [await currentCrop(page, crop)];
	await fixCrop(page, crop);
});

const cropsBefore = (ctx: { cropsBefore?: unknown[] }) => (ctx.cropsBefore ?? []) as Crop[];

Then(
	'both stored crops are new files with new sizes, and the card still has one thumbnail for panel 1',
	async ({ page, ctx }) => {
		const crop = cropOf(comicFrom(ctx));
		const [before] = cropsBefore(ctx);
		const after = await currentCrop(page, crop);
		expect(after.id).toBe(before.id);
		for (const part of ['head', 'full'] as const) {
			expect(after[part].src).not.toBe(before[part].src);
			expect([after[part].width, after[part].height]).not.toEqual([
				before[part].width,
				before[part].height,
			]);
		}
		expect(await storedFiles(page)).toEqual(expect.arrayContaining(filesOf(after)));
		await page.keyboard.press('Escape');
		await expect(headControl(page, crop)).toHaveCount(1);
	},
);

Then(
	"the panel page shows the fixed head next to that character's lines",
	async ({ page, ctx }) => {
		const crop = cropOf(comicFrom(ctx));
		const fixed = await currentCrop(page, crop);
		await PanelPage.recordImageFileNames(page);
		await gotoHydrated(page, `/comic/${crop.comicId}/${crop.panelId}`);
		const panelPage = new PanelPage(page);
		await expect(panelPage.dialogueCharacterImage.first()).toBeVisible();
		expect(await panelPage.dialogueCharacterImageFileNames()).toContain(fixed.head.src);
	},
);

// REQ-219-2

Given(
	"I fixed the first character's crop for panel {int} twice",
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		const crop = cropOf(comic, number);
		await gotoHydrated(page, `/comic/${comic.id}`);
		const first = await fixCrop(page, crop);
		const second = await fixCrop(page, crop);
		expect(second.head.src).not.toBe(first.head.src);
		ctx.cropsBefore = [first];
	},
);

When('I reload the comic page and undo the crop fix', async ({ page, ctx }) => {
	const crop = cropOf(comicFrom(ctx));
	await gotoHydrated(page, `/comic/${crop.comicId}`);
	await undoFix(page, crop);
});

Then('the crops of the first fix are back, with no previous version', async ({ page, ctx }) => {
	const [first] = cropsBefore(ctx);
	const restored = await currentCrop(page, cropOf(comicFrom(ctx)));
	expect(restored.head).toEqual(first.head);
	expect(restored.full).toEqual(first.full);
	expect(restored.previous).toBeUndefined();
});

Then(
	'{string} is gone and focus is on {string}',
	async ({ page, ctx }, undo: string, fix: string) => {
		const crop = cropOf(comicFrom(ctx));
		expect(m.undoCharacterCropFix(crop.params)).toContain(undo);
		expect(m.fixCharacterCrop(crop.params)).toContain(fix);
		await expect(undoButton(page, crop)).toHaveCount(0);
		await expect(fixButton(page, crop)).toBeFocused();
	},
);

// REQ-219-3

/** What each action leaves: the files that must go, and the ones in use that must stay. */
type Leftovers = { gone: string[]; kept: string[] };

const withPrevious = (crop: Crop) => {
	if (!crop.previous) {
		throw new Error('a fixed crop must keep its previous version');
	}
	return [...filesOf(crop), ...filesOf(crop.previous)];
};

const CROP_ACTIONS: Record<string, (page: Page, comic: Comic) => Promise<Leftovers>> = {
	"fix the first character's crop and undo the fix": async (page, comic) => {
		const crop = cropOf(comic);
		const original = await currentCrop(page, crop);
		const fixed = await fixCrop(page, crop);
		await undoFix(page, crop);
		return { gone: filesOf(fixed), kept: filesOf(original) };
	},
	"fix the first character's crop twice": async (page, comic) => {
		const crop = cropOf(comic);
		const original = await currentCrop(page, crop);
		const first = await fixCrop(page, crop);
		const second = await fixCrop(page, crop);
		return { gone: filesOf(original), kept: [...filesOf(first), ...filesOf(second)] };
	},
	"fix the first character's crop and delete panel 1": async (page, comic) => {
		const fixed = await fixCrop(page, cropOf(comic));
		const gone = withPrevious(fixed);
		expect(await storedFiles(page)).toEqual(expect.arrayContaining(gone));
		await deletePanel(page, comic.id, 1);
		return { gone, kept: [] };
	},
	"replace panel 1's image, fix the first character's crop and restore the previous image": async (
		page,
		comic,
	) => {
		const crop = cropOf(comic);
		const panelPage = new PanelPage(page);
		// A replaced panel image: the card's crop now comes from the new image.
		await gotoHydrated(page, `/comic/${comic.id}/${crop.panelId}`);
		await activate(page, panelPage.replaceImageButton);
		await expect(panelPage.restoreImageButton).toBeVisible();
		await gotoHydrated(page, `/comic/${comic.id}`);
		const fixed = await fixCrop(page, crop);
		const gone = withPrevious(fixed);
		await gotoHydrated(page, `/comic/${comic.id}/${crop.panelId}`);
		await activate(page, panelPage.restoreImageButton);
		await expect(panelPage.restoreImageButton).toBeHidden();
		await expect
			.poll(async () => (await storedCrops(page, crop)).map(({ id }) => id))
			.not.toContain(fixed.id);
		return { gone, kept: filesOf(await currentCrop(page, crop)) };
	},
};

When(
	/^I (fix the first character's crop and undo the fix|fix the first character's crop twice|fix the first character's crop and delete panel 1|replace panel 1's image, fix the first character's crop and restore the previous image)$/,
	async ({ page, ctx }, action: string) => {
		const run = CROP_ACTIONS[action];
		expect(run, `unknown crop action "${action}"`).toBeDefined();
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		const { gone, kept } = await run(page, comic);
		ctx.cropFiles = gone;
		ctx.filesBefore = kept;
	},
);

Then(
	/^(?:the fixed crop's files|the original crop's files|the fixed crop's files and its previous) are gone from storage, and the crops in use are kept$/,
	async ({ page, ctx }) => {
		await expectFilesGone(page, ctx.cropFiles ?? []);
		expect(await storedFiles(page)).toEqual(expect.arrayContaining(ctx.filesBefore ?? []));
	},
);

// REQ-219-4

When(
	"I fix the first character's crop for panel {int} and the AI fails with {string}",
	async ({ page, ctx }, number: number, marker: string) => {
		const comic = comicFrom(ctx);
		const crop = cropOf(comic, number);
		// The marker sits in the API key, as a user's bad key would: the crop request has no user text.
		await page
			.context()
			.addCookies([{ name: KEY_COOKIE_NAME, value: marker, url: 'http://localhost:4173' }]);
		await gotoHydrated(page, `/comic/${comic.id}`);
		ctx.cropsBefore = [await currentCrop(page, crop)];
		await openCropDialog(page, crop);
		await activateVisible(page, fixButton(page, crop));
	},
);

Then(
	/^I see (".+"|an error, never raw JSON), both crops are unchanged and no "(.+)" is offered$/,
	async ({ page, ctx }, error: string, undo: string) => {
		const crop = cropOf(comicFrom(ctx));
		expect(m.undoCharacterCropFix(crop.params)).toContain(undo);
		// The failure shows in the progress dialog (REQ-449); close it to see the crops again.
		const failed = failedDialog(page, m.generationFailedCropTitle());
		await expect(failed).toBeVisible();
		if (error.startsWith('"')) {
			await expect(failed).toContainText(error.slice(1, -1));
		} else {
			await expect(failed).not.toContainText('{');
		}
		await closeFailedDialog(page, m.generationFailedCropTitle());
		expect(await currentCrop(page, crop)).toEqual(cropsBefore(ctx)[0]);
		await expect(undoButton(page, crop)).toHaveCount(0);
	},
);

// REQ-047

const cropFilesOf = (images: CharacterImage[]) =>
	images.flatMap(({ head, full }) => [head.src, full.src]);

Then(
	"the characters stay, without their images from panel 1 or those images' files",
	async ({ page, ctx }) => {
		const before = comicFrom(ctx);
		const [first] = before.panels;
		const fromFirst = imagesFromPanel(before, first.id);
		expect(fromFirst).not.toEqual([]);
		const after = await storedComic(page, before.id);
		expect(after.characters.map(({ id }) => id)).toEqual(before.characters.map(({ id }) => id));
		expect(imagesFromPanel(after, first.id)).toEqual([]);
		await expectFilesGone(page, cropFilesOf(fromFirst));
	},
);

Then("the panel image's file is gone", async ({ page, ctx }) => {
	const [first] = comicFrom(ctx).panels;
	const files = [first.image?.portrait?.src, first.image?.landscape?.src].filter(
		(src): src is string => Boolean(src),
	);
	expect(files.length).toBeGreaterThan(0);
	await expectFilesGone(page, files);
});

Then('their images and files from panel 2 are kept', async ({ page, ctx }) => {
	const before = comicFrom(ctx);
	const [first, second] = before.panels;
	const kept = imagesFromPanel(before, second.id);
	expect(kept).not.toEqual([]);
	// The same character has crops from both panels, and keeps only panel 2's.
	const shared = before.characters.find(
		({ images }) =>
			images.some(({ panelId }) => panelId === first.id) &&
			images.some(({ panelId }) => panelId === second.id),
	);
	expect(shared).toBeDefined();
	const after = await storedComic(page, before.id);
	expect(imagesFromPanel(after, second.id)).toEqual(kept);
	expect(after.characters.find(({ id }) => id === shared?.id)?.images).toEqual(
		shared?.images.filter(({ panelId }) => panelId === second.id),
	);
	expect(await storedFiles(page)).toEqual(expect.arrayContaining(cropFilesOf(kept)));
});

Then('after a reload the images from panel 1 are still gone', async ({ page, ctx }) => {
	const { id, panels } = comicFrom(ctx);
	await page.reload();
	await expect(panelItems(page).first()).toBeVisible();
	expect(imagesFromPanel(await storedComic(page, id), panels[0].id)).toEqual([]);
});

// REQ-228-1

Given(
	"I fixed the first character's crop for panel {int}",
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		ctx.cropsBefore = [await fixCrop(page, cropOf(comic, number))];
	},
);

When('I reload the comic page and fix the crop again', async ({ page, ctx }) => {
	const crop = cropOf(comicFrom(ctx));
	await gotoHydrated(page, `/comic/${crop.comicId}`);
	await fixCrop(page, crop);
});

Then('both stored crops are smaller than after the first fix', async ({ page, ctx }) => {
	const [first] = cropsBefore(ctx);
	const second = await currentCrop(page, cropOf(comicFrom(ctx)));
	for (const part of ['head', 'full'] as const) {
		expect(second[part].width * second[part].height).toBeLessThan(
			first[part].width * first[part].height,
		);
	}
});

// REQ-228-2

When(
	"I fix the first character's crop for panel {int} and reload the comic page",
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		const crop = cropOf(comic, number);
		await gotoHydrated(page, `/comic/${comic.id}`);
		ctx.cropsBefore = [await currentCrop(page, crop)];
		ctx.marksBefore = await readMarks(page, crop);
		await fixCrop(page, crop);
		await gotoHydrated(page, `/comic/${comic.id}`);
	},
);

/** The marks' sizes are the boxes' sizes in the panel image, the crops' sizes are those scaled. */
Then(
	'the marks on the panel image in its dialog are where the fixed crops were cut',
	async ({ page, ctx }) => {
		const crop = cropOf(comicFrom(ctx));
		const [original] = cropsBefore(ctx);
		const fixed = await currentCrop(page, crop);
		const before = ctx.marksBefore ?? [];
		const after = await readMarks(page, crop);
		// [full, head]: the same ratio of fixed to original size as the stored crops have.
		const ratios = [fixed.full.width / original.full.width, fixed.head.width / original.head.width];
		after.forEach((mark, index) => {
			expect(mark.width).toBeCloseTo(before[index].width * ratios[index], 2);
			expect(mark.left).toBeGreaterThan(before[index].left);
		});
	},
);

When('I undo the crop fix', async ({ page, ctx }) => {
	await undoFix(page, cropOf(comicFrom(ctx)));
});

Then('the marks are back where they were before the fix', async ({ page, ctx }) => {
	const marks = await readMarks(page, cropOf(comicFrom(ctx)));
	expect(marks).toEqual(ctx.marksBefore);
});
