import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { changeTitle } from '../../comic/[id]/test/steps/title';
import { comicFrom, Then, When } from '../../../../tests/e2e/bdd';
import { storedComic } from '../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../tests/e2e/keyboard';
import { rawComic } from '../../../../tests/e2e/rawComic';

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

// REQ-022

When(
	'I rename it to {string} and add the caption {string} to panel 1',
	async ({ page, ctx }, title: string, caption: string) => {
		const comic = comicFrom(ctx);
		await changeTitle(page, comic.id, title);
		await gotoHydrated(page, `/comic/${comic.id}/${comic.panels[0]?.id}`);
		await typeInto(page, page.getByRole('textbox', { name: m.newCaption() }), caption);
		await activate(page, page.getByRole('button', { name: m.addCaption() }));
		await expect(
			page.getByRole('list', { name: m.captions() }).getByRole('listitem').last(),
		).toContainText(caption);
	},
);

Then(
	"the comic is titled {string} and panel 1 shows {string}, read from my browser's storage",
	async ({ page, ctx }, title: string, caption: string) => {
		const comic = comicFrom(ctx);
		await expect(page.getByText(caption, { exact: true })).toBeVisible();
		await gotoHydrated(page, `/comic/${comic.id}`);
		await expect(page.getByRole('heading', { name: title, level: 1, exact: true })).toBeVisible();
		const stored = await storedComic(page, comic.id);
		expect(stored.title).toBe(title);
		expect(stored.panels[0]?.captions).toContain(caption);
	},
);

// REQ-023

When(
	/^I open (its comic page|its first panel) by its address, then reload it$/,
	async ({ page, ctx }, address: string) => {
		const comic = comicFrom(ctx);
		const url =
			address === 'its comic page'
				? `/comic/${comic.id}`
				: `/comic/${comic.id}/${comic.panels[0]?.id}`;
		await gotoHydrated(page, url);
		await page.reload();
	},
);

Then(
	/^it shows (the comic's title|"Panel 1") as its heading$/,
	async ({ page, ctx }, heading: string) => {
		const name = heading === "the comic's title" ? comicFrom(ctx).title : m.panel({ number: 1 });
		await expect(page.getByRole('heading', { name, level: 1, exact: true })).toBeVisible();
	},
);

// REQ-024

const ADDRESSES: Record<
	string,
	(ctx: { madeComics?: { id: string; panels: { id: string }[] }[] }) => string
> = {
	"a comic that doesn't exist": () => `/comic/${MISSING_ID}`,
	"the viewer of a comic that doesn't exist": () => `/comic/${MISSING_ID}/view`,
	"a panel that doesn't exist in my comic": ({ madeComics }) =>
		`/comic/${madeComics?.[0]?.id}/${MISSING_ID}`,
	'my first comic with a panel of my second comic': ({ madeComics }) =>
		`/comic/${madeComics?.[0]?.id}/${madeComics?.[1]?.panels[0]?.id}`,
};

When(
	/^I open (a comic that doesn't exist|the viewer of a comic that doesn't exist|a panel that doesn't exist in my comic|my first comic with a panel of my second comic)$/,
	async ({ page, ctx }, address: string) => {
		const url = ADDRESSES[address]?.(ctx);
		expect(url).toBeDefined();
		await gotoHydrated(page, url ?? '/');
	},
);

Then('a 404 page says {string}', async ({ page }, message: string) => {
	await expect(page.getByRole('heading', { name: '404' })).toBeVisible();
	await expect(page.getByText(message, { exact: true })).toBeVisible();
});

// REQ-027

When('I open its raw view', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}/raw`);
});

Then(
	/^it shows the comic's id, title and story as JSON, (and no source|and its source)$/,
	async ({ page, ctx }, source: string) => {
		const comic = comicFrom(ctx);
		const raw = await rawComic(page);
		expect(raw).toMatchObject({ id: comic.id, title: comic.title, story: comic.story });
		expect(raw.story).toBeTruthy();
		if (source === 'and no source') {
			expect(raw).not.toHaveProperty('source');
		} else {
			expect(raw.source).toBe(comic.source);
			expect(raw.source).toBeTruthy();
		}
	},
);
