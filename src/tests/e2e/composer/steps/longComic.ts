// A comic of more than 20 panels is written in parts of 20, and the footer says which (#1074).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { setUpAi } from '../../createdComic';
import { footerTexts, forgetFooterTexts, watchFooter } from '../../footerTexts';
import { activate } from '../../keyboard';
import { control, type Plan } from '../../requests';
import { storedComics } from '../../storage';
import { COMIC_ADDRESS } from '../../startedRequest';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { ComposerPage } from '../pages/composerPage';

const PART_SIZE = 20;
const WRITING = /^Writing panels (\d+) to (\d+) of (\d+)$/;

/** The footer's card, named for the part being written or the one that failed. */
const footerCard = (page: Page, title: string) =>
	new ComposerPage(page).form.getByRole('region', { name: title, exact: true });

/**
 * Types the form and presses Create comic with the later parts' requests planned: the first
 * 20 panels are the `comic` request, each next 20 the `morePanels` one.
 */
async function startLongComic(
	page: Page,
	ctx: Ctx,
	fields: { panels: number; url: string },
	parts: Plan,
) {
	await watchFooter(page);
	await setUpAi(page);
	ctx.requests = await control(page, 'comic');
	ctx.partRequests = await control(page, 'morePanels', parts);
	ctx.card = 'comic';
	ctx.typed = fields.url;
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.fill({ source: fields.url, panels: String(fields.panels) });
	await composer.create();
}

// The third part's request is the one that fails, so writing panels 61 to 80 is what shows it.
Given(
	'I start making a comic with {int} panels from the article {string}',
	async ({ page, ctx }, panels: number, url: string) => {
		await startLongComic(page, ctx, { panels, url }, { failAt: 3 });
	},
);

When(
	/^I start making a comic with (\d+) panels from the article "([^"]*)" and press "Cancel generation" while panels (\d+) to (\d+) are written$/,
	async ({ page, ctx }, panels: string, url: string, from: string, to: string) => {
		await startLongComic(page, ctx, { panels: Number(panels), url }, { holdAt: 2 });
		const writing = footerCard(page, `Writing panels ${from} to ${to} of ${panels}`);
		await expect(writing).toBeVisible();
		await activate(page, writing.getByRole('button', { name: m.cancelGeneration() }));
		await expect(page.getByText(/Writing panels/)).toHaveCount(0);
	},
);

When('writing panels {int} to {int} fails', async ({ page }, from: number, to: number) => {
	await expect(footerCard(page, `Couldn't write panels ${from} to ${to}`)).toBeVisible();
});

Then(
	/^the footer says "(Couldn't write panels \d+ to \d+)" with "Try again", and my library has no new comic$/,
	async ({ page }, title: string) => {
		const failed = footerCard(page, title);
		await expect(failed).toBeVisible();
		await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeVisible();
		expect(await storedComics(page)).toHaveLength(0);
		// Only what the footer says from here on shows where the retry started.
		await forgetFooterTexts(page);
	},
);

Then(
	/^the footer says "(Writing panels \d+ to \d+ of \d+)", and the comic opens with (\d+) panels$/,
	async ({ page, ctx }, first: string, panels: string) => {
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		await expect(new WorkspacePage(page).panels).toHaveCount(Number(panels));
		// It went on from the part that failed, so no earlier part was written again.
		expect((await footerTexts(page)).find((text) => WRITING.test(text))).toBe(first);
		expect(ctx.requests?.bodies).toHaveLength(1);
		expect(ctx.partRequests?.bodies).toHaveLength(Number(panels) / PART_SIZE);
	},
);

Then(
	/^the dialog's footer says "(Writing panels 1 to \d+ of \d+)", then each next part, up to "(Writing panels \d+ to \d+ of \d+)"$/,
	async ({ page }, first: string, last: string) => {
		const total = Number(WRITING.exec(last)?.[3]);
		const expected = Array.from({ length: total / PART_SIZE }, (_, part) => {
			const from = part * PART_SIZE + 1;
			return `Writing panels ${from} to ${from + PART_SIZE - 1} of ${total}`;
		});
		expect(expected[0]).toBe(first);
		expect(expected.at(-1)).toBe(last);
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		expect((await footerTexts(page)).filter((text) => WRITING.test(text))).toEqual(expected);
	},
);

Then(
	'the dialog\'s footer says "Creating comic" until it opens, and never "Writing panels"',
	async ({ page }) => {
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		const texts = await footerTexts(page);
		expect(texts.length).toBeGreaterThan(0);
		expect(texts.every((text) => text === m.creatingComicProgress())).toBe(true);
	},
);
