// Making a quick strip from the composer (REQ-583-1 … REQ-583-5).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard } from '../../activityCard';
import { Then, When } from '../../bdd';
import { setUpAi, submitComic } from '../../createdComic';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { openComic, stored } from '../../panelImages';
import { makeQuickStrip, STRIP_STORY } from '../../quickStrip';
import { control } from '../../requests';
import { storedComics } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { ComposerPage } from '../pages/composerPage';

const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;
// The mock gateway fails any request whose prompt holds this marker (docs/rules/testing.md).
const UPSTREAM_FAILURE = 'mock-error:upstream';

When('I open the "Create New Comic" page and choose "Quick strip"', async ({ page }) => {
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.chooseMode('strip');
});

Then(
	'the form shows the "Source" field and the comic style, with "Newspaper strip" chosen',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await expect(composer.source).toBeVisible();
		await expect(
			composer.styleGroup.getByRole('radio', { name: m.styleNewspaperStrip(), exact: true }),
		).toHaveAttribute('aria-checked', 'true');
	},
);

Then('it has no title, instructions, number of panels or image format field', async ({ page }) => {
	const composer = new ComposerPage(page);
	await expect(composer.form.getByLabel(m.titleLabel(), { exact: true })).toHaveCount(0);
	await expect(composer.moreOptions).toHaveCount(0);
	await expect(composer.instructions).toHaveCount(0);
	await expect(composer.panelCount).toHaveCount(0);
	await expect(composer.formatGroup).toHaveCount(0);
});

Then('it ends with "Create comic"', async ({ page }) => {
	const composer = new ComposerPage(page);
	await expect(composer.form.getByRole('button').last()).toHaveAccessibleName(
		m.createComicSubmit(),
	);
});

When('I make a quick strip from the article {string}', async ({ page, ctx }, url: string) => {
	await setUpAi(page);
	// Held, so the step sees the card while the strip is made.
	ctx.requests = await control(page, 'comic', { hold: true });
	await submitComic(page, { mode: 'strip', source: url });
	await expect(activityCard(page, 'comic', 'running')).toBeVisible();
	ctx.requests.finish();
	await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	ctx.comicUrl = page.url();
});

Then(
	'the activity card says "Creating comic" until the strip opens in its workspace',
	async ({ page }) => {
		await expect(new WorkspacePage(page).title).toBeVisible();
		await expect(activityCard(page, 'comic', 'running')).toHaveCount(0);
	},
);

Then(
	'the workspace shows a title, characters and 3 or 4 panels, each with a portrait image and no landscape image',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		expect(comic.title).not.toBe('');
		await expect(new WorkspacePage(page).title).toHaveText(comic.title);
		expect(comic.characters.length).toBeGreaterThan(0);
		expect([3, 4]).toContain(comic.panels.length);
		for (const panel of comic.panels) {
			expect(panel.image?.portrait).toBeDefined();
			expect(panel.image?.landscape).toBeUndefined();
		}
	},
);

Then('it has no cover image', async ({ page, ctx }) => {
	expect((await stored(page, ctx)).cover).toBeUndefined();
});

Then('my library lists it', async ({ page, ctx }) => {
	const { title } = await stored(page, ctx);
	const library = new LibraryPage(page);
	await library.goto();
	await expect(library.tile(title)).toHaveCount(1);
});

When(
	'I make a quick strip in the {string} style from a story',
	async ({ page, ctx }, style: string) => {
		ctx.comicUrl = await makeQuickStrip(page, STRIP_STORY, style);
	},
);

Then(
	'its Comic details show the {string} style and the {string} image format',
	async ({ page, ctx }, style: string, format: string) => {
		const workspace = await openComic(page, ctx);
		await workspace.openDetails();
		await expect(
			workspace.details.locator('dt', { hasText: m.detailsStyle() }).locator('+ dd'),
		).toHaveText(new RegExp(String.raw`^\s*${style}`));
		await expect(workspace.formatGroup.getByRole('radio', { name: format })).toHaveAttribute(
			'aria-checked',
			'true',
		);
	},
);

When(
	"I make a quick strip from a story and one panel's image can't be made",
	async ({ page, ctx }) => {
		await setUpAi(page);
		// A test-only hook: the first panel image request fails, the others go through.
		ctx.requests = await control(page, 'panelImage', { failFirst: 1 });
		ctx.comicUrl = await makeQuickStrip(page, STRIP_STORY);
	},
);

Then(
	'its workspace opens with every panel, and that panel has no image and is marked "Needs an image"',
	async ({ page, ctx }) => {
		const comic = await stored(page, ctx);
		expect([3, 4]).toContain(comic.panels.length);
		const missing = comic.panels.flatMap((panel, index) => (panel.image ? [] : [index + 1]));
		expect(missing).toHaveLength(1);
		const workspace = new WorkspacePage(page);
		for (const [index] of comic.panels.entries()) {
			const thumbnail = workspace.panels.nth(index);
			await expect(thumbnail).toBeVisible();
			if (missing.includes(index + 1)) {
				await expect(thumbnail).toContainText(m.needsImage());
			} else {
				await expect(thumbnail).not.toContainText(m.needsImage());
			}
		}
		ctx.missingPanel = missing[0];
	},
);

Then('a banner lists the panels that need an image', async ({ page, ctx }) => {
	const banner = page
		.getByRole('main')
		.locator('div', { has: page.getByText(m.stripNeedsImages()) })
		.last();
	await expect(banner).toBeVisible();
	await expect(banner.getByRole('link')).toHaveText([m.panelNumber({ number: ctx.missingPanel! })]);
});

When('I make a quick strip from a story and the AI fails', async ({ page, ctx }) => {
	await setUpAi(page);
	ctx.comicsBefore = (await storedComics(page)).length;
	await submitComic(page, {
		mode: 'strip',
		source: `${STRIP_STORY} ${UPSTREAM_FAILURE}`,
		style: m.styleNoir(),
	});
});

Then(
	'I see the error, no comic is made, and the form still has "Quick strip", my story and my style',
	async ({ page, ctx }) => {
		const failed = activityCard(page, 'comic', 'failed');
		await expect(failed).toBeVisible();
		await activate(page, failed.getByRole('button', { name: m.close(), exact: true }));
		await expect(failed).toHaveCount(0);
		await expect(page).toHaveURL(/\/new$/);
		expect((await storedComics(page)).length).toBe(ctx.comicsBefore);
		const composer = new ComposerPage(page);
		await expect(composer.quickStrip).toHaveAttribute('aria-selected', 'true');
		await expect(composer.source).toHaveValue(new RegExp(UPSTREAM_FAILURE));
		await expect(
			composer.styleGroup.getByRole('radio', { name: m.styleNoir(), exact: true }),
		).toHaveAttribute('aria-checked', 'true');
	},
);
