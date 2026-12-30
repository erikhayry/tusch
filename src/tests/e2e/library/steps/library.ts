import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { styleName } from '#lib/components/comic-styles/comic-styles.ts';
import { Given, Then, When } from '../../bdd';
import { createComic } from '../../createdComic';
import { createComicWithCover } from '../../coveredComic';
import { storedExamples } from '../../examples';
import { activate } from '../../keyboard';
import { storeComics, storedComic, storedComics } from '../../storage';
import { LibraryPage } from '../pages/libraryPage';

/** The title of the comic "I made a comic …" made. */
const madeTitle = async (page: Parameters<typeof storedComic>[0], address: string) =>
	(await storedComic(page, address)).title;

When('I open my library', async ({ page }) => {
	await new LibraryPage(page).goto();
});

Given(
	'I made five comics from the article {string}',
	async ({ page, ctx, $testInfo }, url: string) => {
		$testInfo.setTimeout($testInfo.timeout + 60_000);
		ctx.comicUrls = [];
		for (let made = 0; made < 5; made++) {
			ctx.comicUrls.push(await createComicWithCover(page, ctx, { source: url }));
		}
	},
);

Then('it lists my comic', async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await expect(library.tile(await madeTitle(page, ctx.comicUrl!))).toHaveCount(1);
});

Then(
	'its tile\'s "Read" action opens the comic in the Reader, and its "Edit" action opens it in the workspace',
	async ({ page, ctx }) => {
		const library = new LibraryPage(page);
		const title = await madeTitle(page, ctx.comicUrl!);
		await activate(page, library.read(title));
		await expect(page).toHaveURL(`${ctx.comicUrl}/read`);
		await library.goto();
		await activate(page, library.edit(title));
		await expect(page).toHaveURL(ctx.comicUrl!);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
		await library.goto();
	},
);

Then('above the comics it offers {string}, which opens the composer', async ({ page }, title) => {
	expect(title).toBe(m.fullComic());
	const library = new LibraryPage(page);
	// The ways to start come before the comics, under the welcome if it shows (#787).
	const cards = library.wayToStart(title);
	expect(
		await cards.evaluate(
			(card, heading) =>
				heading !== null &&
				Boolean(card.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING),
			await library.heading.elementHandle(),
		),
	).toBe(true);
	await activate(page, cards);
	await expect(page).toHaveURL((url) => url.pathname === '/new');
});

Then(
	'its tile shows its cover, its title and its style and panel count, none of them a link',
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		const tile = new LibraryPage(page).tile(comic.title);
		await expect(tile.locator('img')).toBeVisible();
		await expect(tile.getByText(styleName(comic.style), { exact: false })).toBeVisible();
		// Only the actions are links.
		await expect(tile.getByRole('link')).toHaveCount(2);
		for (const link of await tile.getByRole('link').all()) {
			await expect(link).not.toHaveText(comic.title);
		}
	},
);

Then('a screen reader skips the cover', async ({ page, ctx }) => {
	const tile = new LibraryPage(page).tile(await madeTitle(page, ctx.comicUrl!));
	await expect(tile.getByRole('img')).toHaveCount(0);
});

Then(
	'the tile\'s "Read <title>" and "Edit <title>" actions open the Reader and the workspace',
	async ({ page, ctx }) => {
		const library = new LibraryPage(page);
		const title = await madeTitle(page, ctx.comicUrl!);
		await expect(library.read(title)).toHaveAttribute(
			'href',
			`${new URL(ctx.comicUrl!).pathname}/read`,
		);
		await expect(library.edit(title)).toHaveAttribute('href', new URL(ctx.comicUrl!).pathname);
	},
);

Then(
	'the tile has a menu button named for the comic, whose menu offers "Delete"',
	async ({ page, ctx }) => {
		const library = new LibraryPage(page);
		const title = await madeTitle(page, ctx.comicUrl!);
		await activate(page, library.menuButton(title));
		await expect(library.menuButton(title)).toHaveAttribute('aria-expanded', 'true');
		await expect(page.getByRole('menuitem', { name: m.deleteAction(), exact: true })).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(library.menuButton(title)).toBeFocused();
	},
);

// REQ-235-3: the grid, and which covers load at once.

/** The top-left corner of each tile. */
const corners = (library: LibraryPage) =>
	library.tiles.evaluateAll((tiles) =>
		tiles.map((tile) => {
			const { x, y } = tile.getBoundingClientRect();
			return { x: Math.round(x), y: Math.round(y) };
		}),
	);

Then('I see one card per row and no sideways scrolling', async ({ page }) => {
	const library = new LibraryPage(page);
	await expect(library.tiles).toHaveCount(5);
	const found = await corners(library);
	expect(new Set(found.map(({ x }) => x)).size).toBe(1);
	expect(new Set(found.map(({ y }) => y)).size).toBe(found.length);
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
	);
	expect(overflow).toBeLessThanOrEqual(0);
});

Then('I see several cards per row, none narrower than 220 px', async ({ page }) => {
	const library = new LibraryPage(page);
	await expect(library.tiles).toHaveCount(5);
	expect(new Set((await corners(library)).map(({ x }) => x)).size).toBeGreaterThan(1);
	for (const width of await library.tiles.evaluateAll((tiles) =>
		tiles.map((tile) => tile.getBoundingClientRect().width),
	)) {
		expect(width).toBeGreaterThanOrEqual(220);
	}
});

Then('only the first four covers load right away; the later ones load lazily', async ({ page }) => {
	const covers = new LibraryPage(page).tiles.locator('img');
	await expect(covers).toHaveCount(5);
	const loading = await covers.evaluateAll((images) =>
		images.map((image) => image.getAttribute('loading')),
	);
	expect(loading).toEqual(['eager', 'eager', 'eager', 'eager', 'lazy']);
});

// what a tile and the heading say.

Given(
	'I made a comic with {int} panel in the {string} style from the article {string}',
	async ({ page, ctx }, panels: number, style: string, url: string) => {
		ctx.comicUrl = await createComic(page, { source: url, panels: String(panels), style });
	},
);

Then('its card reads {string}', async ({ page, ctx }, text: string) => {
	const tile = new LibraryPage(page).tile(await madeTitle(page, ctx.comicUrl!));
	await expect(tile.getByText(text, { exact: true })).toBeVisible();
});

Then(/^my library shows "Your comics" with (\d+) next to it$/, async ({ page }, count: string) => {
	const library = new LibraryPage(page);
	if (new URL(page.url()).pathname !== '/') {
		await library.goto();
	}
	await expect(library.heading).toBeVisible();
	await expect(
		library.heading.locator('xpath=..').getByText(new RegExp(`^${count}$`)),
	).toBeVisible();
});

// REQ-002, REQ-003, REQ-454-1 and REQ-225-5: deleting.

When('I delete it from my library', async ({ page, ctx }) => {
	ctx.originalTitle = await madeTitle(page, ctx.comicUrl!);
	const library = new LibraryPage(page);
	if (new URL(page.url()).pathname !== '/') {
		await library.goto();
	}
	if (ctx.cannotSave) {
		// Nothing can go, so the tile stays and there is no count to wait for (#1077).
		await library.chooseDelete(library.tile(ctx.originalTitle));
		await activate(page, library.dialog.getByRole('button', { name: m.deleteComicConfirm() }));
		return;
	}
	await library.delete(library.tile(ctx.originalTitle));
});

Then('my library still shows it, with its cover', async ({ page, ctx }) => {
	const cover = new LibraryPage(page).tile(ctx.originalTitle!).locator('img').first();
	await expect(cover).toBeVisible();
	await expect
		.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth))
		.toBeGreaterThan(0);
});

Then('my library no longer shows it', async ({ page, ctx }) => {
	await expect(new LibraryPage(page).tile(ctx.originalTitle!)).toHaveCount(0);
});

Then('it is no longer saved in this browser', async ({ page, ctx }) => {
	const id = new URL(ctx.comicUrl!).pathname.split('/')[2];
	await expect
		.poll(async () => (await storedComics(page)).map((comic) => comic.id))
		.not.toContain(id);
});

Then('my library is empty', async ({ page }) => {
	const library = new LibraryPage(page);
	await expect(library.heading).toBeVisible();
	await expect(library.emptyMessage).toBeVisible();
	await expect(library.tiles).toHaveCount(0);
	await expect(page).toHaveURL(/\/$/);
});

Then('my library is still empty after I reload it', async ({ page }) => {
	await page.reload();
	await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
	await expect(new LibraryPage(page).emptyMessage).toBeVisible();
});

When('I choose "Delete" from its tile\'s menu in my library', async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await library.goto();
	await library.chooseDelete(library.tile(await madeTitle(page, ctx.comicUrl!)));
});

Then(
	'a dialog names the comic, says its images are deleted too, and offers "Cancel" and "Delete comic"',
	async ({ page, ctx }) => {
		const dialog = new LibraryPage(page).dialog;
		const title = await madeTitle(page, ctx.comicUrl!);
		await expect(dialog).toHaveAccessibleName(m.deleteComicTitle({ title }));
		await expect(dialog).toHaveAccessibleDescription(m.deleteComicDescription());
		await expect(dialog.getByRole('button', { name: m.cancel(), exact: true })).toBeFocused();
		await expect(dialog.getByRole('button', { name: m.deleteComicConfirm() })).toBeVisible();
	},
);

When('I choose "Cancel"', async ({ page }) => {
	const dialog = new LibraryPage(page).dialog;
	await activate(page, dialog.getByRole('button', { name: m.cancel(), exact: true }));
});

Then(
	"the dialog closes, focus is back on the tile's menu button and my library still shows it",
	async ({ page, ctx }) => {
		const library = new LibraryPage(page);
		const title = await madeTitle(page, ctx.comicUrl!);
		await expect(library.dialog).toHaveCount(0);
		await expect(library.menuButton(title)).toBeFocused();
		await expect(library.tile(title)).toHaveCount(1);
	},
);

When('I delete the first comic in my library', async ({ page }) => {
	const library = new LibraryPage(page);
	if (new URL(page.url()).pathname !== '/') {
		await library.goto();
	}
	await library.delete(library.tiles.first());
});

Then('focus is on the menu button of the comic that is left', async ({ page }) => {
	const library = new LibraryPage(page);
	await expect(library.tiles).toHaveCount(1);
	await expect(library.menuButtonOf(library.tiles.first())).toBeFocused();
});

Then('focus is on the "Your comics" heading', async ({ page }) => {
	await expect(new LibraryPage(page).heading).toBeFocused();
});

// v1's example comics from an earlier visit.

Given(
	'my browser also stores the three bundled example comics from an earlier visit',
	async ({ page }) => {
		await storeComics(page, [...(await storedComics(page)), ...storedExamples()]);
	},
);

Given(
	'my browser stores the three bundled example comics from an earlier visit, one renamed {string}',
	async ({ page, ctx }, title: string) => {
		const examples = storedExamples(title);
		ctx.comicUrl = `/comic/${examples[0]!.id}`;
		await storeComics(page, examples);
	},
);

Then('it lists {string}', async ({ page }, title: string) => {
	await expect(new LibraryPage(page).tile(title)).toHaveCount(1);
});

Then('its card reads its style and panel count with no "Example" part', async ({ page, ctx }) => {
	const comic = await storedComic(page, ctx.comicUrl!);
	const tile = new LibraryPage(page).tile(comic.title);
	const details = `${styleName(comic.style)} · ${
		comic.panels.length === 1 ? m.panelCountOne() : m.panelCountMany({ count: comic.panels.length })
	}`;
	await expect(tile.getByText(details, { exact: true })).toBeVisible();
	await expect(tile).not.toContainText('Example');
});

Then('only my comic is saved in this browser', async ({ page, ctx }) => {
	const id = new URL(ctx.comicUrl!).pathname.split('/')[2];
	await expect.poll(async () => (await storedComics(page)).map((comic) => comic.id)).toEqual([id]);
});

Then('only {string} is saved in this browser', async ({ page }, title: string) => {
	await expect
		.poll(async () => (await storedComics(page)).map((comic) => comic.title))
		.toEqual([title]);
});

// REQ-532-1

Then('the page\'s only main heading is "Your comics"', async ({ page }) => {
	await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(m.yourComics());
});

Then('"Tusch" shows only once on the page, as the side panel\'s wordmark', async ({ page }) => {
	await expect(page.getByText(m.tusch(), { exact: true })).toHaveCount(1);
	await expect(new LibraryPage(page).side.getByText(m.tusch(), { exact: true })).toBeVisible();
});

// Making a comic keeps the comics I already have (REQ-008).

Then('my library shows {string}', async ({ page }, title: string) => {
	const library = new LibraryPage(page);
	await library.goto();
	await expect(library.tile(title)).toHaveCount(1);
});

When('I load the "Create New Comic" page afresh and make another comic', async ({ page, ctx }) => {
	ctx.comicUrls = [ctx.comicUrl!, await createComic(page)];
});

Then('my library lists both comics', async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await library.goto();
	// Two episodes of one series are one stack: opened, it lists both (REQ-533-1).
	const series = library.seriesButtons;
	if ((await series.count()) > 0) {
		await activate(page, series.first());
	}
	await expect(library.readLinks).toHaveCount(2);
	const ids = (ctx.comicUrls ?? []).map((address) => new URL(address).pathname.split('/')[2]);
	expect((await storedComics(page)).map((comic) => comic.id).sort()).toEqual(ids.sort());
});

// the browser gives a popover a 3 px black border, which showed around every menu.

When("I open its tile's menu in my library", async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await library.goto();
	await activate(page, library.menuButton(await madeTitle(page, ctx.comicUrl!)));
});

Then("nothing outside the menu's own thin border is drawn around it", async ({ page }) => {
	const menu = page.getByRole('menu');
	await expect(menu).toBeVisible();
	const { own, around } = await menu.evaluate((element) => {
		const box = getComputedStyle(element.closest('[popover]')!);
		return {
			own: getComputedStyle(element).borderTopWidth,
			around: [box.borderTopWidth, box.paddingTop, box.backgroundColor],
		};
	});
	expect(own).toBe('1px');
	expect(around).toEqual(['0px', '0px', 'rgba(0, 0, 0, 0)']);
});
