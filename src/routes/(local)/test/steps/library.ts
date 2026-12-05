import { m } from '#lib/paraglide/messages.js';
import { baseLocale, locales } from '#lib/paraglide/runtime.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { EXAMPLES } from '../../../../examples/examples';
import { comicFrom, Given, Then, When } from '../../../../tests/e2e/bdd';
import { styleName } from '../../../../tests/e2e/comicStyles';
import { deleteCover } from '../../../../tests/e2e/cover';
import { storedComic } from '../../../../tests/e2e/createdComic';
import { exampleTitles } from '../../../../tests/e2e/examples';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../tests/e2e/keyboard';
import { LANDING_COPY, metaLine } from '../../../../tests/e2e/landingCopy';
import { storedComics } from '../../../../tests/e2e/storage';
import { CreatePage } from '../../comic/create/test/utils/createPage';
import { HeaderPage } from '../../../../tests/e2e/utils/headerPage';
import { LandingPage } from '../utils/landingPage';

const MISSING_IMAGE = '/missing-image.svg';

/** Each comic card has one "Read <title>" link; the create tile has none. */
async function expectLibraryTitles(page: Page, titles: string[]) {
	for (const title of titles) {
		await expect(new LandingPage(page).readLink(title)).toBeVisible();
	}
	await expect(
		page.getByRole('list', { name: m.comics() }).getByRole('link', { name: /^Read / }),
	).toHaveCount(titles.length);
}

/** The text sits in a 3:4 box: it, or an ancestor inside the card, is 3 wide for 4 tall. */
async function expectPortraitBox(text: Locator) {
	const ratios = await text.evaluate((element) => {
		const found: number[] = [];
		for (
			let node: Element | null = element;
			node && node.tagName !== 'LI';
			node = node.parentElement
		) {
			const { width, height } = node.getBoundingClientRect();
			found.push(width / height);
		}
		return found;
	});
	expect(ratios.some((ratio) => Math.abs(ratio - 3 / 4) < 0.02)).toBe(true);
}

/** Top-left corners of every grid cell, the create tile included. */
function cardCorners(landingPage: LandingPage) {
	return landingPage.cards.evaluateAll((items) =>
		items.map((item) => {
			const { x, y } = item.getBoundingClientRect();
			return { x: Math.round(x), y: Math.round(y) };
		}),
	);
}

Given('I have never used the app', async () => {
	// Every scenario starts from fresh storage; the app seeds the examples on the first visit.
});

Given(
	'I made a comic with {int} panel in the {string} style from the article {string}',
	async ({ page, ctx }, count: number, style: string, url: string) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.fillUrl(url);
		await createPage.setPanelCount(String(count));
		await createPage.chooseStyle(style);
		await createPage.submit();
		await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		ctx.comic = await storedComic(page, page.url().split('/').at(-1) ?? '');
	},
);

Given('I removed its cover', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	await deleteCover(page);
	await expect(page.getByRole('button', { name: m.addCover() })).toBeVisible();
});

// playwright-bdd matches steps by text, whatever the keyword: this serves the Given and the Then.
Given(
	'my library shows {string} with {int} next to it',
	async ({ page }, heading: string, count: number) => {
		// Stay on the library after a delete: a reload could beat the save and show the old count.
		const landingPage = new LandingPage(page);
		if (new URL(page.url()).pathname !== '/') {
			await landingPage.goto();
		}
		await expect(page.getByRole('heading', { name: heading })).toBeVisible();
		await expect(
			landingPage.comicsHeading.locator('xpath=..').getByText(String(count), { exact: true }),
		).toBeVisible();
	},
);

When('I open my library', async ({ page }) => {
	await new LandingPage(page).goto();
});

When('I open my library on a {int} px wide screen', async ({ page }, width: number) => {
	await page.setViewportSize({ width, height: 800 });
	await new LandingPage(page).goto();
});

When('I delete it from my library', async ({ page, ctx }) => {
	const landingPage = await new LandingPage(page).goto();
	await activate(page, landingPage.deleteComicButton(comicFrom(ctx).title));
});

When('I delete every comic from my library', async ({ page }) => {
	const landingPage = new LandingPage(page);
	// A user who chose another language gets to the library through the header, so it is kept.
	// Read the locale from the path: paraglide's url strategy is off in this (Node) process.
	const { pathname } = new URL(page.url());
	const locale =
		locales.find(
			(candidate) =>
				candidate !== baseLocale &&
				(pathname === `/${candidate}` || pathname.startsWith(`/${candidate}/`)),
		) ?? baseLocale;
	if (locale !== baseLocale) {
		await activate(
			page,
			new HeaderPage(page).mainNav(locale).getByRole('link', { name: m.comics({}, { locale }) }),
		);
	} else {
		await landingPage.goto();
	}
	await landingPage.deleteAllComics();
});

Then('my library no longer shows it', async ({ page, ctx }) => {
	await expect(new LandingPage(page).card(comicFrom(ctx).title)).toBeHidden();
});

Then('it is no longer saved in this browser', async ({ page, ctx }) => {
	const { id } = comicFrom(ctx);
	await expect
		.poll(async () => (await storedComics(page)).map((comic) => comic.id))
		.not.toContain(id);
});

Then('it lists my comic and the three example comics', async ({ page, ctx }) => {
	await expectLibraryTitles(page, [comicFrom(ctx).title, ...exampleTitles()]);
});

Then('each comic\'s "Read" link opens that comic', async ({ page, ctx }) => {
	const landingPage = new LandingPage(page);
	const { id, title } = comicFrom(ctx);
	for (const comic of [comicFrom(ctx), ...EXAMPLES]) {
		await expect(landingPage.readLink(comic.title)).toHaveAttribute(
			'href',
			`/comic/${comic.id}/view`,
		);
	}
	await activate(page, landingPage.readLink(title));
	await expect(page).toHaveURL(new RegExp(`/comic/${id}/view$`));
	await landingPage.goto();
});

Then('it has a "Create New Comic" link', async ({ page }) => {
	await expect(new LandingPage(page).createTile).toHaveAttribute('href', '/comic/create');
});

Then(
	'its card shows its cover, its title and its style and panel count, none of them a link',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		const card = new LandingPage(page).card(comic.title);
		const image = card.locator('img');
		await expect(image).toHaveCount(1);
		await expect(image).toBeVisible();
		await expect(image).not.toHaveAttribute('src', MISSING_IMAGE);
		await expect(card.getByText(comic.title, { exact: true })).toBeVisible();
		await expect(card.getByText(metaLine(comic, false), { exact: true })).toBeVisible();
		await expect(card.getByRole('link').locator('img')).toHaveCount(0);
		await expect(card.getByRole('link', { name: comic.title, exact: true })).toHaveCount(0);
	},
);

Then('a screen reader skips the cover', async ({ page, ctx }) => {
	const image = new LandingPage(page).card(comicFrom(ctx).title).locator('img');
	await expect(image).toHaveAttribute('alt', '');
});

Then(
	'the card\'s "Read <title>" and "Edit <title>" links open the reader and the comic page',
	async ({ page, ctx }) => {
		const { id, title } = comicFrom(ctx);
		const landingPage = new LandingPage(page);
		await expect(landingPage.card(title).getByRole('link')).toHaveCount(2);
		await expect(landingPage.readLink(title)).toHaveAttribute('href', `/comic/${id}/view`);
		await expect(landingPage.editLink(title)).toHaveAttribute('href', `/comic/${id}`);

		await activate(page, landingPage.editLink(title));
		await expect(page).toHaveURL(new RegExp(`/comic/${id}$`));

		await landingPage.goto();
		await activate(page, landingPage.readLink(title));
		await expect(page).toHaveURL(new RegExp(`/comic/${id}/view$`));
	},
);

Then('the card has an icon-only "Delete Comic <title>" button', async ({ page, ctx }) => {
	const { title } = comicFrom(ctx);
	const landingPage = new LandingPage(page);
	await landingPage.goto();
	await expect(landingPage.card(title).getByRole('link').getByRole('button')).toHaveCount(0);
	const button = landingPage.deleteComicButton(title);
	// Icon-only: the name comes from aria-label and the button has no visible text.
	await expect(button).toHaveAttribute('aria-label', m.deleteComic({ title }));
	await expect(button).toHaveText('');
});

Then(
	'its card shows "No cover yet" in a box the shape of a cover, with no picture',
	async ({ page, ctx }) => {
		const card = new LandingPage(page).card(comicFrom(ctx).title);
		const text = card.getByText(LANDING_COPY.noCoverYet);
		await expect(text).toBeVisible();
		await expect(card.locator('img')).toHaveCount(0);
		await expectPortraitBox(text);
	},
);

Then('I see one card per row and no sideways scrolling', async ({ page }) => {
	const landingPage = new LandingPage(page);
	await expect(landingPage.cards.locator('img').first()).toBeVisible();
	const corners = await cardCorners(landingPage);
	expect(new Set(corners.map((corner) => corner.x)).size).toBe(1);
	expect(new Set(corners.map((corner) => corner.y)).size).toBe(corners.length);
	const { scrollWidth, clientWidth } = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		clientWidth: document.documentElement.clientWidth,
	}));
	expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
});

Then('I see several cards per row, none narrower than 220 px', async ({ page }) => {
	const landingPage = new LandingPage(page);
	await expect(landingPage.cards.locator('img').first()).toBeVisible();
	const corners = await cardCorners(landingPage);
	expect(new Set(corners.map((corner) => corner.x)).size).toBeGreaterThan(1);
	const widths = await landingPage.cards.evaluateAll((items) =>
		items.map((item) => item.getBoundingClientRect().width),
	);
	for (const width of widths) {
		expect(width).toBeGreaterThanOrEqual(220);
	}
});

Then('only the first four covers load right away; the later ones load lazily', async ({ page }) => {
	const landingPage = new LandingPage(page);
	await expect(landingPage.cards.locator('img').first()).toBeVisible();
	const loading = await landingPage.cards
		.locator('img')
		.evaluateAll((images) => images.map((image) => image.getAttribute('loading')));
	expect(loading.length).toBeGreaterThan(4);
	expect(loading.slice(0, 4)).not.toContain('lazy');
	expect(loading.slice(4)).toEqual(loading.slice(4).map(() => 'lazy'));
});

Then('its card reads {string}', async ({ page, ctx }, text: string) => {
	const comic = comicFrom(ctx);
	// The stored comic must say what the card is expected to read.
	expect(`${styleName(comic.style)} · ${LANDING_COPY.panelCount(comic.panels.length)}`).toBe(text);
	await expect(
		new LandingPage(page).card(comic.title).getByText(text, { exact: true }),
	).toBeVisible();
});

Then(
	'each example comic\'s card reads "Example", its style and its panel count, such as "Example · Anime · 3 panels"',
	async ({ page }) => {
		const landingPage = new LandingPage(page);
		for (const example of EXAMPLES) {
			await expect(
				landingPage.card(example.title).getByText(metaLine(example, true), { exact: true }),
			).toBeVisible();
		}
	},
);

Then('its last tile is "Create New Comic" and it opens the create page', async ({ page }) => {
	const landingPage = new LandingPage(page);
	await expect(landingPage.createTile).toHaveCount(1);
	await expect(landingPage.createTile).toHaveAttribute('href', '/comic/create');
	await expect(landingPage.cards).toHaveCount(EXAMPLES.length + 2);
	await expect(
		landingPage.cards.last().getByRole('link', { name: LANDING_COPY.createTile }),
	).toBeVisible();
});

Then(
	'the page body has no other "Create New Comic" link and no "Settings" link',
	async ({ page }) => {
		const main = page.getByRole('main');
		await expect(main.getByRole('link', { name: LANDING_COPY.createTile })).toHaveCount(1);
		await expect(main.getByRole('link', { name: m.settings() })).toHaveCount(0);
		await activate(page, new LandingPage(page).createTile);
		await expect(page).toHaveURL(/\/comic\/create$/);
	},
);

Then('I am on the "Create New Comic" page', async ({ page }) => {
	await expect(page).toHaveURL(/\/comic\/create$/);
	await expect(page.getByRole('heading', { name: m.createNewComic() })).toBeVisible();
});

Then('when I open my library again it shows the three example comics', async ({ page }) => {
	await gotoHydrated(page, '/');
	await expectLibraryTitles(page, exampleTitles());
});

Then('it shows exactly the three example comics', async ({ page }) => {
	await expectLibraryTitles(page, exampleTitles());
});
