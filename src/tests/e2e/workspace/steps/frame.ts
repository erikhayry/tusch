// The editor's frame: side panels instead of the header (#794).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { storedComic } from '../../storage';
import { UPRIGHT } from '../../safeArea';
import { WorkspacePage } from '../pages/workspacePage';
import { newEpisodeLink } from '../../episodes';
import { castTab } from './cast';

const libraryLink = (page: Page) => page.getByRole('link', { name: m.library(), exact: true });

/** The addresses of the scenario's comic: its page, its first panel and its first character. */
async function addressesOf(page: Page, comicUrl: string) {
	const comic = await storedComic(page, comicUrl);
	const [panel] = comic.panels;
	const [character] = comic.characters;
	return [comicUrl, `${comicUrl}/panel/${panel!.id}`, `${comicUrl}/cast/${character!.id}`];
}

// REQ-294-1

When('I open its comic page, its first panel and its cast', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
	ctx.views = await addressesOf(page, ctx.comicUrl!);
});

Then(
	'none has the header, and each has a left panel whose "Library" button takes me to my library',
	async ({ page, ctx }) => {
		for (const address of ctx.views ?? []) {
			await gotoHydrated(page, address);
			await expect(new WorkspacePage(page).title, address).toBeVisible();
			// The shared header is the page's banner; the editor has its own bar instead.
			await expect(page.getByRole('banner'), address).toHaveCount(0);
			await expect(page.getByRole('navigation', { name: m.mainNavigation() })).toHaveCount(0);
			await activate(page, libraryLink(page));
			await expect(page, address).toHaveURL((url) => url.pathname === '/');
		}
	},
);

Then(
	'the left panel has "Settings", which opens Settings over the comic',
	async ({ page, ctx }) => {
		await gotoHydrated(page, ctx.comicUrl!);
		await activate(page, page.getByRole('link', { name: m.settings(), exact: true }));
		await expect(page.getByRole('dialog', { name: m.settings() })).toBeVisible();
		// The comic stays open under the dialog (#793).
		await expect(new WorkspacePage(page).title).toBeAttached();
	},
);

// REQ-794-1

Then(
	'the left panel has the tabs "Pages" and "Cast", with "Pages" chosen and listing "Cover and settings", the cover and every panel',
	async ({ page, ctx }) => {
		const tabs = page.getByRole('tablist', { name: m.workspaceTabs() }).getByRole('tab');
		await expect(tabs).toHaveText([m.pagesTab(), m.inspectorCast()]);
		await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
		const pages = page.getByRole('tabpanel', { name: m.pagesTab(), exact: true });
		// A link to the cover from 48em, where Cover and settings is the cover's right panel (#806).
		await expect(
			pages.getByRole('link', { name: m.coverAndSettings(), exact: true }),
		).toBeVisible();
		const workspace = new WorkspacePage(page);
		await expect(pages.getByRole('navigation', { name: m.storyboard() })).toBeVisible();
		await expect(workspace.cover).toBeVisible();
		const { panels } = await storedComic(page, ctx.comicUrl!);
		await expect(workspace.panels).toHaveCount(panels.length);
	},
);

Then('"Cast" lists the characters and offers "New episode"', async ({ page, ctx }) => {
	const cast = await castTab(page);
	const { characters } = await storedComic(page, ctx.comicUrl!);
	for (const { name } of characters) {
		await expect(cast.getByText(name, { exact: true }).first()).toBeVisible();
	}
	// From 48em it is the chosen character's "New episode with this cast" (#807).
	await expect(await newEpisodeLink(page)).toBeVisible();
});

// REQ-539-1: the frame stays; only the panels' insides scroll.

/** Scrolls the page and every box that scrolls inside it to the bottom; says whether any did. */
const scrollEverythingDown = (page: Page) =>
	page.evaluate(() => {
		window.scrollTo(0, document.documentElement.scrollHeight);
		let scrolled = window.scrollY > 0;
		for (const el of document.querySelectorAll('main *')) {
			if (el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY === 'auto') {
				el.scrollTop = el.scrollHeight;
				scrolled ||= el.scrollTop > 0;
			}
		}
		return scrolled;
	});

When(
	'I open its first panel on a phone and on a wide screen and scroll to the bottom',
	async ({ page, ctx }) => {
		const [, panel] = await addressesOf(page, ctx.comicUrl!);
		ctx.headers = [];
		// Low screens, so something scrolls whatever the comic holds.
		for (const width of [UPRIGHT.viewport.width, 1280]) {
			await page.setViewportSize({ width, height: 480 });
			await gotoHydrated(page, panel!);
			await expect(new WorkspacePage(page).title).toBeVisible();
			expect(await scrollEverythingDown(page), `${width}px wide scrolled`).toBe(true);
			const top = async (locator: ReturnType<Page['locator']>) =>
				(await locator.boundingBox())?.y ?? Number.NaN;
			ctx.headers.push({
				width,
				top: Math.max(await top(new WorkspacePage(page).title), await top(libraryLink(page))),
				scrolled: 1,
			});
		}
	},
);

Then('the comic\'s title and "Library" are still at the top of the screen', async ({ ctx }) => {
	expect(ctx.headers).toHaveLength(2);
	for (const { width, top } of ctx.headers ?? []) {
		expect(top, `${width}px wide`).toBeGreaterThanOrEqual(0);
		expect(top, `${width}px wide`).toBeLessThan(120);
	}
});
