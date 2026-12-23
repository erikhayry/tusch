// The crops of a panel that was replaced or deleted go from the references, the Cast tab and
// storage (REQ-411, REQ-497-5).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { openPanel, stored } from '../../panelImages';
import { storedFiles } from '../../storage';
import { castTab, showCharacter } from './cast';
import {
	cropFrom,
	menuOf,
	openDrawer,
	panelAt,
	panelLabel,
	referencedFiles,
	references,
	speaks,
} from '../references';

// REQ-411

Then(
	'panel 2 no longer offers any character from panel 1 as a reference image',
	async ({ page, ctx }) => {
		await openPanel(page, ctx, 2);
		await openDrawer(page);
		// Panel 1 was the only panel with crops, so no character has one to offer.
		await expect(references(page)).toHaveCount(0);
	},
);

Then(
	'panel 3 still offers the characters from panel 2 as reference images',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await openPanel(page, ctx, 3);
		await openDrawer(page);
		const offered = comic.characters.filter(
			(character) => speaks(comic, 3, character) && cropFrom(comic, 2, character),
		);
		expect(offered.length).toBeGreaterThan(0);
		for (const { name } of offered) {
			expect(await menuOf(page, name)).toEqual([m.noReference(), panelLabel(2)]);
		}
	},
);

/** Opens the comic's Cast tab. */
async function cast(page: Page, ctx: Ctx) {
	await gotoHydrated(page, ctx.comicUrl!);
	await castTab(page);
}

const castThumb = (tab: Locator, name: string, number: number) =>
	tab.getByRole('button', { name: m.castHeadIn({ name, number }), exact: true });

Then(
	'the characters on the comic page no longer show images from panel 1',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await cast(page, ctx);
		for (const { name } of comic.characters) {
			const tab = await showCharacter(page, name);
			await expect(card(tab, name)).toBeVisible();
			await expect(castThumb(tab, name, 1)).toHaveCount(0);
			await expect(
				tab.getByRole('link', { name: m.castPreviewIn({ name, number: 1 }), exact: true }),
			).toHaveCount(0);
		}
	},
);

Then(
	'the characters on the comic page still show their images from panel 2',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		await cast(page, ctx);
		for (const { name } of comic.characters) {
			await expect(castThumb(await showCharacter(page, name), name, 2)).toBeVisible();
		}
	},
);

const card = (tab: Locator, name: string) => tab.getByRole('heading', { name, exact: true });

Then('the characters themselves are still in the comic', async ({ page, ctx }) => {
	const comic = await stored(page, ctx);
	expect(comic.characters.length).toBeGreaterThan(0);
	for (const character of comic.characters) {
		expect(cropFrom(comic, 2, character)).toBeDefined();
	}
});

/** No crop of panel 1 is kept, and every file in this browser is one the comic refers to. */
async function expectNoCropsOfPanel1(page: Page, ctx: Ctx) {
	const comic = await stored(page, ctx);
	const panelId = panelAt(comic, 1).id;
	expect(
		comic.characters.flatMap(({ images }) => images.filter((image) => image.panelId === panelId)),
	).toEqual([]);
	const referenced = referencedFiles(comic);
	expect((await storedFiles(page)).filter((file) => !referenced.has(file))).toEqual([]);
}

Then(
	/^(?:those character images are no longer saved in this browser|no character images from either image of panel 1 are saved in this browser)$/,
	async ({ page, ctx }) => {
		await expectNoCropsOfPanel1(page, ctx);
	},
);

// REQ-497-5

Then(
	"the first character's reference chip offers the crop from panel 2 but not panel 1",
	async ({ page, ctx }) => {
		const [first] = (await stored(page, ctx)).characters;
		expect(await menuOf(page, first!.name)).toEqual([m.noReference(), panelLabel(2)]);
	},
);
