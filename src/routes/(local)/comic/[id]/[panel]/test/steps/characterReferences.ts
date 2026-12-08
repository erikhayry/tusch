import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import { storedFileBase64 } from '../../../../../../../tests/e2e/storage';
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
