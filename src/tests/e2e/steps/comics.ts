import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../bdd';
import { activityCard } from '../activityCard';
import { createComic, setUpAi, submitComic } from '../createdComic';
import { createComicWithCover } from '../coveredComic';
import { watchFooter } from '../footerTexts';
import { gotoHydrated } from '../gotoHydrated';
import { SettingsPage } from '../settings/pages/settingsPage';
import { WorkspacePage } from '../workspace/pages/workspacePage';
import { castLinks } from '../workspace/steps/cast';

/** A story long enough for the composer, and its own words, not a link. */
export const STORY =
	'A small fox finds a lantern in the woods and lights the way home for her friends.';

// A comic is Panels unless a scenario about pages makes it a Pages comic (#895, #896).
Given(
	/^I made a (Pages )?comic (?:with (\d+) panels )?from the article "([^"]*)"$/,
	async ({ page, ctx }, pages: unknown, panels: unknown, url: string) => {
		await createComicWithCover(page, ctx, {
			source: url,
			...(pages ? { format: 'both' as const } : {}),
			// A number capture arrives as a number.
			...(panels === undefined || panels === null ? {} : { panels: String(panels) }),
		});
	},
);

When('I make a comic from a story', async ({ page, ctx }) => {
	if (ctx.cannotSave) {
		// It can't be kept, so no workspace opens: the card fails instead (#1077).
		await setUpAi(page);
		ctx.card = 'comic';
		await submitComic(page, { source: STORY });
		await expect(activityCard(page, 'comic', 'failed')).toBeVisible({ timeout: 30_000 });
		return;
	}
	ctx.comicUrl = await createComic(page, { source: STORY });
});

When(
	/^I make a comic from the article "([^"]*)"( and a story)?$/,
	async ({ page, ctx }, url: string, story: string | undefined) => {
		const source = story ? `${url} ${STORY}` : url;
		// On the composer already, the comic is made from what the form holds, such as a
		// generated style (REQ-602-4); elsewhere, from a fresh form.
		if (new URL(page.url()).pathname === '/new') {
			await submitComic(page, { source });
			await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/, { timeout: 30_000 });
			ctx.comicUrl = page.url();
			return;
		}
		ctx.comicUrl = await createComic(page, { source });
	},
);

When(
	'I make a comic with {int} panels from the article {string}',
	async ({ page, ctx }, panels: number, url: string) => {
		await watchFooter(page);
		ctx.comicUrl = await createComic(page, { source: url, panels: String(panels) });
	},
);

When(
	'I make a comic from the article {string} and leave the number of panels empty',
	async ({ page, ctx }, url: string) => {
		ctx.comicUrl = await createComic(page, { source: url });
	},
);

Given('I chose Swedish', async ({ page, ctx }) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.choose('Language', 'Svenska');
	ctx.locale = 'sv-se';
});

When('I make a comic in Swedish from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comicUrl = await createComic(page, { source: url }, 'sv-se');
});

async function expectMadeComic(page: Page) {
	const workspace = new WorkspacePage(page);
	await expect(workspace.title).not.toHaveText('');
	expect(await workspace.panels.count()).toBeGreaterThan(0);
	expect(await (await castLinks(page)).count()).toBeGreaterThan(0);
}

Then('its comic page opens with a title, characters and panels', async ({ page }) => {
	await expectMadeComic(page);
});

// REQ-762-1: the mock answers a link request with no panels unless web search was asked for.
Then(
	'its comic page opens with a title, characters and panels made from the article',
	async ({ page }) => {
		await expectMadeComic(page);
	},
);

Then('its workspace lists {int} panels', async ({ page }, panels: number) => {
	await expect(new WorkspacePage(page).panels).toHaveCount(panels);
});

Then(
	'the comic is made, and its workspace lists the panels the AI chose, from 1 to 30',
	async ({ page }) => {
		const count = await new WorkspacePage(page).panels.count();
		expect(count).toBeGreaterThanOrEqual(1);
		expect(count).toBeLessThanOrEqual(30);
	},
);

/** The workspace in a language: its address, its sections and its title. */
async function expectWorkspaceIn(page: import('@playwright/test').Page, locale: 'en' | 'sv-se') {
	const workspace = new WorkspacePage(page, locale);
	await expect(page.locator('html')).toHaveAttribute('lang', locale);
	// On a phone the storyboard is in the Pages list, and the canvas of pages is the page (#810).
	const phone = (page.viewportSize()?.width ?? 0) < 768;
	await expect(
		phone
			? page.getByRole('group', { name: m.canvasLabel({}, { locale }), exact: true })
			: workspace.panels.first(),
	).toBeVisible();
	await expect(page).toHaveTitle(new RegExp(`· ${m.tusch({}, { locale })}$`));
}

Then("the comic's page is in Swedish", async ({ page }) => {
	await expectWorkspaceIn(page, 'sv-se');
});

Then(
	/^the comic's workspace is in (Swedish|English) when I open it$/,
	async ({ page, ctx }, language: string) => {
		await gotoHydrated(page, new URL(ctx.comicUrl ?? '/').pathname);
		await expectWorkspaceIn(page, language === 'Swedish' ? 'sv-se' : 'en');
	},
);
