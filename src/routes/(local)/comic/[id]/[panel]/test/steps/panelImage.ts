import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../../tests/e2e/bdd';
import {
	generatePanelImage,
	imagesFromPanel,
	storedComic,
} from '../../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../../tests/e2e/storage';
import { characterSection } from '../../../test/utils/comicPage';
import { referenceOption, speakers } from '../utils/characterReferences';
import { PanelPage } from '../utils/panelPage';
import { confirmDeletion } from '../../../../../../../tests/e2e/confirm';

/** The panel at a 1-based number, as the user counts them. */
function panelAt(comic: { panels: { id: string }[] }, number: number) {
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`The comic has no panel ${number}`);
	}
	return panel;
}

async function gotoPanelNumber(
	page: Page,
	comic: { id: string; panels: { id: string }[] },
	n: number,
) {
	await gotoHydrated(page, `/comic/${comic.id}/${panelAt(comic, n).id}`);
}

const headLabel = (name: string, number: number, title: string) =>
	m.characterHeadAlt({ name, number, title });

Given('I generated an image for panel {int}', async ({ page, ctx }, number: number) => {
	const comic = comicFrom(ctx);
	await generatePanelImage(page, comic.id, panelAt(comic, number).id);
});

Given(
	'I generated images for panels {int} and {int}',
	async ({ page, ctx }, first: number, second: number) => {
		const comic = comicFrom(ctx);
		for (const number of [first, second]) {
			await generatePanelImage(page, comic.id, panelAt(comic, number).id);
		}
	},
);

Given('I generated a new image for panel {int}', async ({ page, ctx }, number: number) => {
	const comic = comicFrom(ctx);
	const panelPage = new PanelPage(page);
	await gotoPanelNumber(page, comic, number);
	const before = (await storedComic(page, comic.id)).panels[number - 1]?.image;
	await activate(page, panelPage.replaceImageButton);
	await expect(panelPage.restoreImageButton).toBeVisible();
	expect((await storedComic(page, comic.id)).panels[number - 1]?.image).not.toEqual(before);
});

async function removeImage(
	{ page, ctx }: { page: Page; ctx: Parameters<typeof comicFrom>[0] },
	number: number,
) {
	const comic = comicFrom(ctx);
	const panelPage = new PanelPage(page);
	const panelId = panelAt(comic, number).id;
	await gotoPanelNumber(page, comic, number);
	// Every crop file the metadata names now, to check later that none stays saved.
	ctx.cropFiles = imagesFromPanel(await storedComic(page, comic.id), panelId).flatMap((image) => [
		image.head.src,
		image.full.src,
	]);
	expect(ctx.cropFiles).not.toEqual([]);
	// With both variants, only each variant has a remove button (REQ-279-2).
	const landscape = page.getByRole('button', { name: m.removeLandscapeImage(), exact: true });
	if (await landscape.isVisible()) {
		await activate(page, landscape);
		await confirmDeletion(page);
	}
	await activate(page, panelPage.deleteImageButton);
	await confirmDeletion(page);
	await expect(panelPage.createImageButton).toBeVisible();
}

// Registered for both keywords: "Given I removed …" and "When I remove …" are one action.
When('I remove the image of panel {int}', removeImage);
Given('I removed the image of panel {int}', removeImage);

Then(
	'panel {int} no longer offers any character from panel {int} as a reference image',
	async ({ page, ctx }, target: number, source: number) => {
		const comic = comicFrom(ctx);
		await gotoPanelNumber(page, comic, target);
		await expect(page.getByRole('button', { name: m.addImage() })).toBeVisible();
		for (const { name } of comic.characters) {
			await expect(referenceOption(page, name, source)).toHaveCount(0);
		}
	},
);

Then(
	'the characters on the comic page no longer show images from panel {int}',
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		const title = comic.panels[number - 1]?.editorialTitle;
		for (const { name } of comic.characters) {
			await expect(characterSection(page, name).getByText(m.characterNoImages())).toBeVisible();
			await expect(
				characterSection(page, name).getByLabel(headLabel(name, number, title ?? '')),
			).toHaveCount(0);
		}
	},
);

async function expectCropFilesGone(page: Page, files: string[] | undefined) {
	expect(files).not.toEqual([]);
	await expect
		.poll(async () => {
			const stored = await storedFiles(page);
			return (files ?? []).filter((file) => stored.includes(file));
		})
		.toEqual([]);
}

for (const sentence of [
	'those character images are no longer saved in this browser',
	'no character images from either image of panel 1 are saved in this browser',
]) {
	Then(sentence, async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		await expectCropFilesGone(page, ctx.cropFiles);
		expect(imagesFromPanel(await storedComic(page, comic.id), panelAt(comic, 1).id)).toEqual([]);
	});
}

Then(
	'panel {int} still offers the characters from panel {int} as reference images',
	async ({ page, ctx }, target: number, source: number) => {
		const comic = comicFrom(ctx);
		await gotoPanelNumber(page, comic, target);
		const current = await storedComic(page, comic.id);
		const inTarget = speakers(current, panelAt(current, target).id);
		expect(inTarget).not.toEqual([]);
		for (const { name } of inTarget) {
			await expect(referenceOption(page, name, source)).toBeVisible();
		}
	},
);

Then(
	'the characters on the comic page still show their images from panel {int}',
	async ({ page, ctx }, number: number) => {
		const comic = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${comic.id}`);
		const title = comic.panels[number - 1]?.editorialTitle ?? '';
		for (const { name } of comic.characters) {
			await expect(
				characterSection(page, name).getByLabel(headLabel(name, number, title)),
			).toBeVisible();
		}
	},
);

Then('the characters themselves are still in the comic', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	const stored = await storedComic(page, comic.id);
	expect(stored.characters.map(({ id }) => id)).toEqual(comic.characters.map(({ id }) => id));
	for (const { name } of comic.characters) {
		await expect(characterSection(page, name)).toBeVisible();
	}
});
