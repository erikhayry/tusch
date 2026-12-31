// The Library's banner and the covers that flick through their panels (#826).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { allowForImages, makeImage, stored } from '../../panelImages';
import { storeComics, storedComic, storedComics } from '../../storage';
import { canvasPanel, WIDE } from '../../workspace/canvas';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { LibraryPage } from '../pages/libraryPage';

const banner = (page: Page) => page.getByRole('region', { name: m.latestComic(), exact: true });
const pictures = (page: Page) => banner(page).locator('[aria-hidden="true"] img');

const editLink = async (page: Page, ctx: Ctx) => {
	const { title } = await stored(page, ctx);
	return page.getByRole('link', { name: m.editComic({ title }), exact: true });
};
const tileOf = async (page: Page, ctx: Ctx) =>
	new LibraryPage(page).tiles.filter({ has: await editLink(page, ctx) }).last();
/** The pictures in a tile's cover: the cover itself, then the panels it flicks through. */
const coverPictures = async (page: Page, ctx: Ctx) =>
	(await tileOf(page, ctx)).locator('[aria-hidden="true"] img');

Given('its first {int} panels have an image', async ({ page, ctx, $testInfo }, count: number) => {
	allowForImages($testInfo, count);
	for (let number = 1; number <= count; number++) {
		await makeImage(page, ctx, number);
	}
});

When('I open the Library on a 1280 px wide screen', async ({ page }) => {
	await page.setViewportSize(WIDE);
	await gotoHydrated(page, '/');
});

// REQ-826-1

Then(
	'a banner named "Latest comic" shows the comic\'s title and {string}',
	async ({ page, ctx }, missing: string) => {
		const { title } = await stored(page, ctx);
		await expect(banner(page)).toBeVisible();
		await expect(banner(page).getByText(title, { exact: true })).toBeVisible();
		await expect(banner(page).getByText(missing, { exact: true })).toBeVisible();
	},
);

Then('the banner says {string}', async ({ page }, missing: string) => {
	await expect(banner(page).getByText(missing, { exact: true })).toBeVisible();
});

Then(
	"the banner is filled with the comic's cover, hidden from screen readers",
	async ({ page }) => {
		await expect(pictures(page)).toHaveCount(1);
		await expect(pictures(page)).toBeVisible();
		await expect(banner(page).getByRole('img')).toHaveCount(0);
		await expect(banner(page).locator('[data-slanted]')).toHaveCount(0);
	},
);

Then(
	'the banner has "Keep drawing" and "Read", each described by the comic\'s title',
	async ({ page, ctx }) => {
		const { title } = await stored(page, ctx);
		for (const name of [m.keepDrawing(), m.read()]) {
			const link = banner(page).getByRole('link', { name, exact: true });
			await expect(link).toBeVisible();
			await expect(link).toHaveAccessibleDescription(title);
		}
		await expect(banner(page).getByRole('link', { name: m.read(), exact: true })).toHaveAttribute(
			'href',
			/\/read$/,
		);
	},
);

// REQ-826-2

Then(
	"the banner shows {int} of the comic's pictures as slanted panels",
	async ({ page }, count: number) => {
		await expect(pictures(page)).toHaveCount(count);
		const slants = await banner(page)
			.locator('[data-slanted] > *')
			.evaluateAll((panels) => panels.map((panel) => getComputedStyle(panel).rotate));
		expect(slants).toHaveLength(count);
		for (const slant of slants) {
			expect(slant).toMatch(/^-?\d+(\.\d+)?deg$/);
			expect(Number.parseFloat(slant)).not.toBe(0);
		}
		// Next to each other they lean opposite ways.
		expect(Math.sign(Number.parseFloat(slants[0]!))).toBe(
			-Math.sign(Number.parseFloat(slants[1]!)),
		);
	},
);

// REQ-826-3

When('I press "Keep drawing" in the banner', async ({ page }) => {
	await activate(page, banner(page).getByRole('link', { name: m.keepDrawing(), exact: true }));
});

Then('the editor opens with panel {int} selected', async ({ page, ctx }, number: number) => {
	const { id, panels } = await stored(page, ctx);
	await expect(page).toHaveURL(new RegExp(`/comic/${id}/panel/${panels[number - 1]!.id}$`));
	await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
});

// REQ-826-4

Then('the Library lists the comic and has no banner', async ({ page, ctx }) => {
	await expect(await editLink(page, ctx)).toBeVisible();
	await expect(banner(page)).toHaveCount(0);
});

// REQ-826-5

Then("the comic's tile has loaded only its cover", async ({ page, ctx }) => {
	await expect(await editLink(page, ctx)).toBeVisible();
	await expect(await coverPictures(page, ctx)).toHaveCount(1);
});

When("I Tab to the comic's tile", async ({ page, ctx }) => {
	const tile = await tileOf(page, ctx);
	await tabTo(page, tile.getByRole('link').first());
});

Then(
	'its cover flicks through its {int} panel pictures, one at a time',
	async ({ page, ctx }, count: number) => {
		const all = await coverPictures(page, ctx);
		await expect(all).toHaveCount(1 + count);
		const fan = (await tileOf(page, ctx)).locator('[aria-hidden="true"] > span').last();
		await expect(fan).toBeVisible();
		const turns = await fan.locator(':scope > *').evaluateAll((each) =>
			each.map((picture) => {
				const { animationName, animationDelay, animationIterationCount } =
					getComputedStyle(picture);
				return { animationName, animationDelay, animationIterationCount };
			}),
		);
		expect(turns).toHaveLength(count);
		for (const turn of turns) {
			expect(turn.animationName).not.toBe('none');
			expect(turn.animationIterationCount).toBe('infinite');
		}
		// Each starts after the one before, so one shows at a time.
		const delays = turns.map(({ animationDelay }) => Number.parseFloat(animationDelay));
		expect(delays[1]).toBeGreaterThan(delays[0]!);
	},
);

Then('Read, Edit and the menu are on the tile as before', async ({ page, ctx }) => {
	const { title } = await stored(page, ctx);
	const tile = await tileOf(page, ctx);
	await expect(tile.getByRole('link', { name: m.readComic({ title }), exact: true })).toBeVisible();
	await expect(tile.getByRole('link', { name: m.editComic({ title }), exact: true })).toBeVisible();
	await expect(tile.getByRole('button')).toHaveCount(1);
});

// REQ-826-6

Then('its cover shows its first panel picture and nothing moves', async ({ page, ctx }) => {
	const fan = (await tileOf(page, ctx)).locator('[aria-hidden="true"] > span').last();
	await expect(fan).toBeVisible();
	const shown = await fan.locator(':scope > *').evaluateAll((each) =>
		each.map((picture) => {
			const { animationName, opacity } = getComputedStyle(picture);
			return { animationName, opacity };
		}),
	);
	expect(shown.map(({ animationName }) => animationName)).toEqual(shown.map(() => 'none'));
	expect(shown.map(({ opacity }) => opacity)).toEqual(['1', ...shown.slice(1).map(() => '0')]);
});

// REQ-969-1, REQ-969-2

const NTH = { first: 0, second: 1 } as const;

/** Whose banner it is: "Keep drawing" and "Read" lead into that comic. */
const expectBannerFor = async (page: Page, ctx: Ctx, nth: keyof typeof NTH) => {
	const id = new URL(ctx.comicUrls![NTH[nth]]!).pathname.split('/')[2]!;
	await expect(banner(page).getByRole('link', { name: m.read(), exact: true })).toHaveAttribute(
		'href',
		`/comic/${id}/read`,
	);
};

When(
	'I open the first of them and change its title to {string}',
	async ({ page, ctx }, title: string) => {
		const address = ctx.comicUrls![0]!;
		await gotoHydrated(page, address);
		const workspace = new WorkspacePage(page);
		await workspace.rename(title);
		await expect.poll(async () => (await storedComic(page, address)).title).toBe(title);
	},
);

Given(
	'my browser stores them as an earlier version of Tusch did, with no time of a change',
	async ({ page }) => {
		const comics = await storedComics(page);
		await storeComics(
			page,
			comics.map((comic) =>
				Object.fromEntries(Object.entries(comic).filter(([key]) => key !== 'editedAt')),
			),
		);
	},
);

Then(
	'the banner is for the first comic and shows {string}',
	async ({ page, ctx }, title: string) => {
		await expectBannerFor(page, ctx, 'first');
		await expect(banner(page).getByText(title, { exact: true })).toBeVisible();
	},
);

Then('the banner is for the second comic', async ({ page, ctx }) => {
	await expectBannerFor(page, ctx, 'second');
});
