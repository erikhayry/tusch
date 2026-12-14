import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../../tests/e2e/bdd';
import {
	generatePanelImage,
	imagesFromPanel,
	storedComic,
} from '../../../../../../../tests/e2e/createdComic';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { panelImageSrc, storedFileBase64 } from '../../../../../../../tests/e2e/storage';
import { PanelPage } from '../utils/panelPage';
import { formParts } from '../utils/characterLook';
import {
	chooseReference,
	gotoPanel,
	referenceOption,
	referenceOptions,
	speakers,
	submitAndCaptureBody,
} from '../utils/characterReferences';
import type { Comic } from '#lib/types/index.ts';

const panelAt = (comic: Comic, number: number) => {
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`the comic has no panel ${number}`);
	}
	return panel;
};

/** Characters in panel `number`'s image (it has a crop of them) who don't speak in it. */
const silentIn = (comic: Comic, number: number) => {
	const panel = panelAt(comic, number);
	const talking = speakers(comic, panel.id).map(({ id }) => id);
	return comic.characters.filter(
		({ id, images }) => !talking.includes(id) && images.some((image) => image.panelId === panel.id),
	);
};

/** The silent character of panel 2 that also has a crop from panel 1. */
async function silentWithCropFrom(page: Page, comicId: string, from: number, panel: number) {
	const comic = await storedComic(page, comicId);
	const source = panelAt(comic, from).id;
	const silent = silentIn(comic, panel).find(({ images }) =>
		images.some((image) => image.panelId === source),
	);
	expect(
		silent,
		`a silent character of panel ${panel} with a crop from panel ${from}`,
	).toBeDefined();
	return { comic, silent, source };
}

Then(
	"a character who is in its image but doesn't speak in it is offered as {string}",
	async ({ page, ctx }, label: string) => {
		const { silent } = await silentWithCropFrom(page, comicFrom(ctx).id, 1, 2);
		const option = page.getByRole('button', {
			name: label.replace('<name>', silent?.name ?? '\u0000'),
			exact: true,
		});
		await expect(option).toBeVisible();
		await expect(option).toHaveAttribute('aria-pressed', 'false');
	},
);

When(
	"I make a new image for panel 2 with a silent character's reference from panel 1 chosen",
	async ({ page, ctx }) => {
		const { comic, silent, source } = await silentWithCropFrom(page, comicFrom(ctx).id, 1, 2);
		const crop = silent?.images.find((image) => image.panelId === source);
		await gotoPanel(page, comic.id, panelAt(comic, 2).id);
		await expect(referenceOption(page, silent?.name ?? '', 1)).toBeVisible();
		await chooseReference(page, silent?.name ?? '', 1);
		const body = await submitAndCaptureBody(
			page,
			page.getByRole('button', { name: m.generateNewImage() }),
		);
		ctx.panelImageRequest = {
			body,
			reference: {
				characterId: silent?.id ?? '',
				full: crop ? await storedFileBase64(page, crop.full.src) : '',
			},
		};
	},
);

const sentReference = (ctx: Parameters<typeof comicFrom>[0]) =>
	formParts(ctx.panelImageRequest?.body ?? '').find(({ value }) =>
		value.includes(ctx.panelImageRequest?.reference?.full || '\u0000'),
	);

Then("the AI gets that character's image from panel 1", async ({ ctx }) => {
	expect(sentReference(ctx), 'the silent character’s full-body crop is sent').toBeDefined();
});

Then('it is told which character that reference shows', async ({ ctx }) => {
	const comic = comicFrom(ctx);
	const character = comic.characters.find(
		({ id }) => id === ctx.panelImageRequest?.reference?.characterId,
	);
	const value = sentReference(ctx)?.value ?? '';
	expect(
		value.includes(character?.id ?? '\u0000') || value.includes(character?.name ?? '\u0000'),
		'the reference names its character',
	).toBe(true);
});

Then(
	'the "Reference image for <name>" groups follow the order of the comic\'s characters, whether or not they speak',
	async ({ page, ctx }) => {
		const { comic } = await silentWithCropFrom(page, comicFrom(ctx).id, 1, 2);
		const offered = comic.characters.filter(({ images }) =>
			images.some((image) => image.panelId !== panelAt(comic, 2).id),
		);
		expect(offered.length).toBeGreaterThan(speakers(comic, panelAt(comic, 2).id).length);
		const marker = '\u0001';
		const [before = '', after = ''] = m.characterReference({ character: marker }).split(marker);
		const legends = await page.locator('fieldset > legend').allTextContents();
		const shown = legends
			.filter((text) => text.startsWith(before) && text.endsWith(after))
			.map((text) => text.slice(before.length, text.length - after.length));
		expect(shown).toEqual(offered.map(({ name }) => name));
	},
);

Then(
	"a character who doesn't speak in panel 2 is not offered as a reference",
	async ({ page, ctx }) => {
		const comic = await storedComic(page, comicFrom(ctx).id);
		const talking = speakers(comic, panelAt(comic, 2).id).map(({ id }) => id);
		const silent = comic.characters.filter(({ id }) => !talking.includes(id));
		expect(silent, 'the comic has a character who is silent in panel 2').not.toEqual([]);
		await expect(referenceOptions(page).first()).toBeVisible();
		for (const { name } of silent) {
			await expect(referenceOptions(page, name)).toHaveCount(0);
			await expect(referenceOption(page, name, 1)).toHaveCount(0);
		}
	},
);

// REQ-100-1

Then('its image form offers no character references', async ({ page }) => {
	const panelPage = new PanelPage(page);
	// The form is there (add or replace), so no toggle means no character qualifies.
	await expect(panelPage.createImageButton.or(panelPage.replaceImageButton)).toBeVisible();
	await expect(referenceOptions(page)).toHaveCount(0);
});

/** A character who speaks in panels 1 and 2, so panel 1's image has a crop of them. */
async function sharedSpeaker(page: Page, comicId: string) {
	const comic = await storedComic(page, comicId);
	const [a, b] = comic.panels;
	const shared = speakers(comic, b.id).find(({ id }) =>
		speakers(comic, a.id).some((speaker) => speaker.id === id),
	);
	expect(shared, 'a character who speaks in panels 1 and 2').toBeDefined();
	const crop = shared?.images.find(({ panelId }) => panelId === a.id);
	expect(crop, 'a crop of that character from panel 1').toBeDefined();
	return {
		comic,
		a,
		b,
		name: shared?.name ?? '',
		crop: crop ?? { head: { src: '' }, full: { src: '' } },
	};
}

Then(
	'a character who speaks in panel 2 is offered as {string}, released, with its head crop as thumbnail',
	async ({ page, ctx }, label: string) => {
		const { name } = await sharedSpeaker(page, comicFrom(ctx).id);
		expect(label.replace('<name>', name)).toBe(
			m.characterReferenceOption({ character: name, number: 1 }),
		);
		await expect(referenceOptions(page, name)).toHaveCount(1);
		const option = referenceOption(page, name, 1);
		await expect(option).toBeVisible();
		await expect(option).toHaveAttribute('aria-pressed', 'false');
		const thumbnail = option.locator('img');
		await expect(thumbnail).toHaveCount(1);
		await expect
			.poll(() => thumbnail.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
			.toBe(true);
	},
);

When('I open the panel that was panel {int}', async ({ page, ctx }, number: number) => {
	// ctx holds the comic as it was before the deletion.
	const comic = comicFrom(ctx);
	await gotoPanel(page, comic.id, panelAt(comic, number).id);
});

// REQ-100-2

/** Every crop of panel 1, as the bytes a form would send. */
async function cropsOfPanel1(page: Page, comic: Comic) {
	const crops = [];
	for (const image of imagesFromPanel(comic, panelAt(comic, 1).id)) {
		crops.push({
			head: await storedFileBase64(page, image.head.src),
			full: await storedFileBase64(page, image.full.src),
		});
	}
	return crops;
}

When(
	/^I (add panel 2's image with a shared speaker's reference from panel 1 chosen|add panel 2's image with no reference chosen|replace panel 2's image, including the current image, with a shared speaker's reference from panel 1)$/,
	async ({ page, ctx }, action: string) => {
		const { comic, b, name, crop } = await sharedSpeaker(page, comicFrom(ctx).id);
		const replace = action.startsWith('replace');
		if (replace) {
			await generatePanelImage(page, comic.id, b.id);
		}
		await gotoPanel(page, comic.id, b.id);
		const panelPage = new PanelPage(page);
		const before = await panelImageSrc(page, comic.id, b.id);
		if (replace) {
			await activate(page, page.getByRole('checkbox', { name: m.includeImage() }), 'Space');
		}
		if (!action.includes('no reference')) {
			await chooseReference(page, name, 1);
		} else {
			await expect(referenceOption(page, name, 1)).toHaveAttribute('aria-pressed', 'false');
		}
		const body = await submitAndCaptureBody(
			page,
			replace ? panelPage.replaceImageButton : panelPage.createImageButton,
		);
		ctx.panelImage = before;
		ctx.panelImageRequest = {
			body,
			reference: { characterId: '', full: await storedFileBase64(page, crop.full.src) },
		};
		ctx.cropFiles = (await cropsOfPanel1(page, comic)).flatMap(({ head, full }) => [head, full]);
	},
);

async function expectSavedImage(page: Page, ctx: Parameters<typeof comicFrom>[0], isNew: boolean) {
	const comic = comicFrom(ctx);
	const b = panelAt(comic, 2);
	await expect(new PanelPage(page).newImage).toBeVisible();
	await expect.poll(() => panelImageSrc(page, comic.id, b.id)).toBeDefined();
	if (isNew) {
		await expect.poll(() => panelImageSrc(page, comic.id, b.id)).not.toBe(ctx.panelImage);
	}
	await expect
		.poll(async () => imagesFromPanel(await storedComic(page, comic.id), b.id))
		.not.toEqual([]);
}

const sentBody = (ctx: Parameters<typeof comicFrom>[0]) => ctx.panelImageRequest?.body ?? '';
const chosenFull = (ctx: Parameters<typeof comicFrom>[0]) =>
	ctx.panelImageRequest?.reference?.full ?? '\u0000';

Then(
	"the AI gets that character's full-body crop and no other crop, and the image is saved",
	async ({ page, ctx }) => {
		const body = sentBody(ctx);
		expect(body).toContain(chosenFull(ctx));
		for (const crop of ctx.cropFiles ?? []) {
			if (crop !== chosenFull(ctx)) {
				expect(body).not.toContain(crop);
			}
		}
		await expectSavedImage(page, ctx, false);
	},
);

Then('the AI gets no character crop, and the image is saved', async ({ page, ctx }) => {
	const body = sentBody(ctx);
	expect(ctx.cropFiles?.length).toBeGreaterThan(0);
	for (const crop of ctx.cropFiles ?? []) {
		expect(body).not.toContain(crop);
	}
	await expectSavedImage(page, ctx, false);
});

Then(
	"the AI gets the current image and that character's full-body crop, and the image is new",
	async ({ page, ctx }) => {
		const body = sentBody(ctx);
		expect(body).toContain(chosenFull(ctx));
		expect(body).toMatch(/name="includeImage"/);
		expect(body).toContain('data:image');
		await expectSavedImage(page, ctx, true);
	},
);
