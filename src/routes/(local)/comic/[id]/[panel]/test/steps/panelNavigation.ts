import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../../../../tests/e2e/addPanel';
import { comicFrom, Given, Then } from '../../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { PanelCardsPage } from '../utils/panelCardsPage';

const NAMES: Record<string, () => string> = {
	Prev: () => m.previousPanel(),
	Next: () => m.nextPanel(),
};
const nameOf = (word: string) => NAMES[word]?.() ?? word;
const pagerLink = (page: Page, word: string) =>
	page.getByRole('link', { name: nameOf(word), exact: true });
const position = (page: Page, number: number, total: number) =>
	page.getByText(m.panelOfTotal({ number, total }), { exact: true });

async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error('expected a visible element');
	}
	return box;
}

/** The bottom of `locator` is in the last 80 px of the screen, at the top and after scrolling. */
async function expectPinnedToBottom(page: Page, locator: Locator) {
	const height = page.viewportSize()?.height ?? 0;
	for (const scrollTo of [0, 300]) {
		await page.evaluate((y) => window.scrollTo(0, y), scrollTo);
		const box = await boxOf(locator);
		expect(box.y + box.height).toBeLessThanOrEqual(height + 1);
		expect(box.y + box.height).toBeGreaterThan(height - 80);
	}
}

// REQ-298-1

Given('I added an untitled panel before panel 1', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await new PanelCardsPage(page, comic.id).open(0);
	await addPanelThroughPopup(
		page,
		page.getByRole('button', { name: m.addPanelBefore({ number: 1 }), exact: true }),
	);
	await expect(page.getByRole('progressbar')).toBeHidden();
	// The mock's new panel has an empty title, as a real one can.
	await expect
		.poll(async () => (await storedComic(page, comic.id)).panels[0]?.editorialTitle)
		.toBe('');
	ctx.comic = await storedComic(page, comic.id);
});

Then(
	/^it shows "Panel (\d+) of" the panel count above a heading that reads ("Panel \d+"|its title)$/,
	async ({ page, ctx }, number: number, heading: string) => {
		const comic = comicFrom(ctx);
		const panel = comic.panels[Number(number) - 1];
		const name = heading === 'its title' ? (panel?.editorialTitle ?? '') : heading.slice(1, -1);
		expect(name).not.toBe('');
		if (heading !== 'its title') {
			expect(panel?.editorialTitle).toBe('');
			expect(name).toBe(m.panel({ number: Number(number) }));
		}
		const shown = position(page, Number(number), comic.panels.length);
		// The page's own <h1> can read "Panel 1" too; the panel's heading is the last one.
		const title = page.getByRole('heading', { name, exact: true }).last();
		await expect(shown).toBeVisible();
		await expect(title).toBeVisible();
		expect((await boxOf(shown)).y).toBeLessThan((await boxOf(title)).y);
	},
);

// REQ-298-2

Then(
	'Next opens panel {int}, then Prev opens panel {int} and then panel {int}',
	async ({ page, ctx }, next: number, prev: number, first: number) => {
		const comic = comicFrom(ctx);
		const steps: [string, number][] = [
			['Next', next],
			['Prev', prev],
			['Prev', first],
		];
		for (const [word, number] of steps) {
			await activate(page, pagerLink(page, word));
			await expect(page).toHaveURL(`/comic/${comic.id}/${comic.panels[number - 1]?.id}`);
			await expect(position(page, number, comic.panels.length)).toBeVisible();
		}
	},
);

Then(
	'{string} and {string} are chevron links at the two ends of the panel list, named for screen readers',
	async ({ page, ctx }, prevWord: string, nextWord: string) => {
		const cards = new PanelCardsPage(page, comicFrom(ctx).id);
		const prev = pagerLink(page, prevWord);
		const next = pagerLink(page, nextWord);
		for (const [link, word] of [
			[prev, prevWord],
			[next, nextWord],
		] as const) {
			// A chevron icon, hidden from assistive tech; the word is there for screen readers only.
			await expect(link.locator('svg[aria-hidden="true"]')).toHaveCount(1);
			await expect(link.locator('.sr-only')).toHaveText(nameOf(word));
		}
		const first = await boxOf(cards.link(0));
		const last = await boxOf(cards.link((await cards.items.count()) - 1));
		const list = await boxOf(cards.list);
		const prevBox = await boxOf(prev);
		const nextBox = await boxOf(next);
		expect(prevBox.x + prevBox.width).toBeLessThanOrEqual(first.x + 1);
		expect(nextBox.x).toBeGreaterThanOrEqual(last.x + last.width - 1);
		for (const box of [prevBox, nextBox]) {
			expect(box.y).toBeLessThan(list.y + list.height);
			expect(box.y + box.height).toBeGreaterThan(list.y);
		}
	},
);

Then(
	'{string} and {string} are links that read their name beside an arrow, pinned to the bottom while I scroll',
	async ({ page }, prevWord: string, nextWord: string) => {
		for (const word of [prevWord, nextWord]) {
			const link = pagerLink(page, word);
			// The word beside an arrow icon that is hidden from assistive tech.
			await expect(link).toHaveText(nameOf(word));
			await expect(link.locator('svg[aria-hidden="true"]')).toHaveCount(1);
			await expectPinnedToBottom(page, link);
		}
	},
);

Then(
	/^"(Prev|Next)" is shown, marked disabled and not a link,( pinned to the bottom,)? and "(Prev|Next)" is a link$/,
	async ({ page }, disabledWord: string, pinned: string | undefined, otherWord: string) => {
		const name = nameOf(disabledWord);
		await expect(pagerLink(page, disabledWord)).toHaveCount(0);
		// Not a link: named by its text, or by aria-label where it is an icon.
		const disabled = page
			.locator(`[aria-disabled="true"][aria-label="${name}"]`)
			.or(page.locator('[aria-disabled="true"]').filter({ hasText: name }))
			.filter({ visible: true });
		await expect(disabled).toHaveCount(1);
		await expect(pagerLink(page, otherWord)).toBeVisible();
		if (pinned) {
			await expectPinnedToBottom(page, disabled);
		}
	},
);

// REQ-298-3

Then("the comic's viewer opens", async ({ page, ctx }) => {
	await expect(page).toHaveURL(`/comic/${comicFrom(ctx).id}/view`);
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(comicFrom(ctx).title);
});
