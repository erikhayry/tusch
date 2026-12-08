import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../../../../tests/e2e/bdd';
import { tabTo } from '../../../../../../../tests/e2e/keyboard';
import { downloadComic, openOffline } from '../utils/downloadedComic';
import { openPrinted, type PrintTarget } from '../utils/printedComic';
import { ViewPage } from '../utils/viewPage';

const PLACES = {
	'the printed viewer': 'viewer',
	'the printed downloaded file': 'downloaded file',
	'the downloaded file on screen': undefined,
} as const satisfies Record<string, PrintTarget | undefined>;

When(
	/^I open it in (the printed viewer|the printed downloaded file|the downloaded file on screen)$/,
	async ({ page, browser, ctx }, where: keyof typeof PLACES) => {
		const comic = comicFrom(ctx);
		const target = PLACES[where];
		if (target) {
			ctx.opened = await openPrinted(target, { page, browser }, comic);
			return;
		}
		const view = await new ViewPage(page, comic.id).goto();
		const { html } = await downloadComic(view);
		ctx.opened = await openOffline(browser, html);
	},
);

/** The comic's dialogue lines whose speaker is in the cast, as a bubble shows them. */
function spokenLines(comic: ReturnType<typeof comicFrom>) {
	return comic.panels
		.flatMap(({ dialogue }) => dialogue)
		.flatMap(({ characterId, text }) => {
			const name = comic.characters.find(({ id }) => id === characterId)?.name;
			return name ? [{ name, text }] : [];
		});
}

function openedPage(ctx: Parameters<typeof comicFrom>[0]): Page {
	if (!ctx.opened) {
		throw new Error('No page yet: use "When I open it in …" first');
	}
	return ctx.opened;
}

/** Each bubble is a list item holding the speaker's name in `<strong>`. */
const bubbles = (page: Page) => page.getByRole('listitem').filter({ has: page.locator('strong') });

Then("each speech bubble shows the speaker's name, a space and then the line", async ({ ctx }) => {
	const lines = spokenLines(comicFrom(ctx));
	expect(lines.length).toBeGreaterThan(0);
	const page = openedPage(ctx);
	await expect(bubbles(page)).toHaveCount(lines.length);
	// The DOM text, not innerText: CSS uppercases the name.
	const texts = await bubbles(page).evaluateAll((items) =>
		items.map((item) => item.textContent ?? ''),
	);
	for (const [index, { name, text }] of lines.entries()) {
		expect(texts[index].trim()).toBe(`${name} ${text}`);
	}
});

Then("the name and the line don't touch", async ({ ctx }) => {
	const page = openedPage(ctx);
	const gaps = await bubbles(page).evaluateAll((items) =>
		items.map((item) => {
			const name = item.querySelector('strong');
			if (!name) {
				return { visible: false };
			}
			// The first letter of the line after the name, not the space before it.
			const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
			let letter: DOMRect | undefined;
			for (let node = walker.nextNode(); node && !letter; node = walker.nextNode()) {
				const start = node.textContent?.search(/\S/) ?? -1;
				if (
					start >= 0 &&
					name.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING &&
					!name.contains(node)
				) {
					const range = document.createRange();
					range.setStart(node, start);
					range.setEnd(node, start + 1);
					letter = range.getBoundingClientRect();
				}
			}
			const box = name.getBoundingClientRect();
			// A line that wraps below the name doesn't touch it either.
			return {
				visible: !!letter && (letter.left > box.right + 1 || letter.top >= box.bottom - 1),
			};
		}),
	);
	expect(gaps.length).toBeGreaterThan(0);
	for (const gap of gaps) {
		expect(gap).toEqual({ visible: true });
	}
});

/** The end links a scenario names, by the label the user reads. */
const END_LINKS = {
	'Back to editing': () => m.backToEditing(),
	'Download comic': () => m.downloadComic(),
	'All comics': () => m.allComics(),
} as const;

When('I read it to the end', async ({ page, ctx }) => {
	const view = await new ViewPage(page, comicFrom(ctx).id).goto();
	const end = view.main.getByText(m.theEnd());
	await end.scrollIntoViewIfNeeded();
	await expect(end).toBeVisible();
});

Then(
	'the end links are {string}, {string} and {string}, in that order on screen and by Tab',
	async ({ page }, first: string, second: string, third: string) => {
		const links = [first, second, third].map((label) => {
			const name = END_LINKS[label as keyof typeof END_LINKS];
			expect(name, `an end link called "${label}"`).toBeDefined();
			return page.getByRole('main').getByRole('link', { name: name(), exact: true });
		});
		const lefts: number[] = [];
		for (const link of links) {
			lefts.push((await link.boundingBox())?.x ?? Number.NaN);
		}
		expect([...lefts].sort((a, b) => a - b)).toEqual(lefts);
		// Tab from the first to each next one: no other stop in between.
		await tabTo(page, links[0]);
		for (const link of links.slice(1)) {
			await page.keyboard.press('Tab');
			await expect(link).toBeFocused();
		}
	},
);
