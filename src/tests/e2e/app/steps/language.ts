// Moving around the app keeps the chosen language (REQ-410-2).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { comicOf, stored } from '../../panelImages';
import { WorkspacePage } from '../../workspace/pages/workspacePage';

/** The language of every page landed on, in order. */
const LANDED = new WeakMap<Page, string[]>();

When(
	`I open it from my library, open its first panel, go back to its cover, read it and follow "Library" in the Reader's bar`,
	async ({ page, ctx }) => {
		const locale: Locale = 'sv-se';
		const t = { locale };
		const { title } = await stored(page, ctx);
		const landed: string[] = [];
		const land = async () => {
			// Each view's title ends in "· Tusch" once it has drawn in its language.
			await expect(page).toHaveTitle(new RegExp(`· ${m.tusch({}, t)}$`));
			landed.push((await page.locator('html').getAttribute('lang')) ?? '');
		};

		const library = new LibraryPage(page);
		await library.goto();
		await expect(page.getByRole('heading', { level: 1, name: m.yourComics({}, t) })).toBeVisible();
		await land();

		await activate(page, page.getByRole('link', { name: m.editComic({ title }, t), exact: true }));
		const workspace = new WorkspacePage(page, locale);
		await expect(page).toHaveURL(new RegExp(`${new URL(comicOf(ctx), 'http://tusch').pathname}$`));
		await land();

		await workspace.openPanel(1);
		await land();

		await workspace.open(workspace.cover);
		await expect(page).not.toHaveURL(/\/panel\//);
		await land();

		await activate(
			page,
			page.getByRole('main').getByRole('link', { name: m.read({}, t), exact: true }),
		);
		await expect(page).toHaveURL(/\/read$/);
		await expect(page.getByRole('link', { name: m.backToEditing({}, t) }).first()).toBeVisible();
		await land();

		await activate(
			page,
			page.getByRole('banner').getByRole('link', { name: m.library({}, t), exact: true }),
		);
		await expect(page.getByRole('heading', { level: 1, name: m.yourComics({}, t) })).toBeVisible();
		await land();

		LANDED.set(page, landed);
	},
);

Then('every page I land on is in Swedish', async ({ page }) => {
	const landed = LANDED.get(page) ?? [];
	expect(landed).toHaveLength(6);
	expect(new Set(landed)).toEqual(new Set(['sv-se']));
});
