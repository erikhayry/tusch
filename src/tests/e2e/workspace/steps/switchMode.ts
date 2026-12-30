// Switching a comic between Panels and Pages in Cover and settings, and drawing the landscapes
// a switch to Pages leaves missing (#898).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { activityCard } from '../../activityCard';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activate } from '../../keyboard';
import { escapeRegExp, formatNamed, makeImage, openComic, stored } from '../../panelImages';
import { API_PATHS, control } from '../../requests';
import { storedFiles } from '../../storage';
import { canvas, canvasPage, canvasPanel } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { leftPanel, showPages } from '../tabs';

/** Picks a mode in Cover and settings and waits until the comic is stored in it. */
async function chooseMode(page: Page, ctx: Ctx, name: string) {
	const format = formatNamed(name);
	const workspace = await openComic(page, ctx);
	await workspace.openDetails();
	await workspace.chooseFormat(format, !ctx.cannotSave);
	if (!ctx.cannotSave) {
		await expect.poll(async () => (await stored(page, ctx)).imageFormat).toBe(format);
	}
	return workspace;
}

/** What a switch must leave as it was: the pages and every panel's images. */
const kept = (comic: Comic) => ({
	pages: comic.pages,
	images: comic.panels.map(({ id, image }) => ({ id, image })),
});

/** The left panel's rows that say a panel needs a landscape image. */
async function needingLandscape(page: Page) {
	await showPages(page);
	return leftPanel(page).getByText(m.needsLandscape(), { exact: true });
}

/** The status bar's card while Draw all landscapes draws `current` of `total`. */
const landscapeCard = (page: Page, current: number, total: number) =>
	page.getByRole('region', {
		name: new RegExp(`^${escapeRegExp(m.drawingLandscapes({ current, total, drawing: '' }))}`),
	});

/**
 * Holds each panel image request until the step lets it go, one at a time, so the status bar
 * can be read for each in turn.
 */
async function holdEach(page: Page) {
	const held: Array<() => void> = [];
	const bodies: string[] = [];
	await page.route(
		(url) => url.pathname === API_PATHS.panelImage,
		async (route) => {
			if (route.request().method() !== 'POST') {
				return route.fallback();
			}
			bodies.push(route.request().postData() ?? '');
			await new Promise<void>((resolve) => held.push(resolve));
			await route.continue().catch(() => undefined);
		},
	);
	return { held, bodies };
}

/** Presses Draw all landscapes in the open Cover and settings. */
async function drawAll(page: Page, ctx: Ctx) {
	const workspace = await openComic(page, ctx);
	await workspace.openDetails();
	await activate(
		page,
		workspace.details.getByRole('button', { name: m.drawAllLandscapes(), exact: true }),
	);
}

Then(
	'"Format" offers "Panels" and "Pages", with "Panels" chosen and its line {string}',
	async ({ page }, line: string) => {
		const workspace = new WorkspacePage(page);
		const radios = workspace.formatGroup.getByRole('radio');
		await expect(radios).toHaveText([m.comicModePanels(), m.comicModePages()]);
		await expect(workspace.formatRadio('portrait')).toHaveAttribute('aria-checked', 'true');
		// The chosen one is described by its line, so a screen reader hears it there.
		await expect(workspace.formatRadio('portrait')).toHaveAccessibleDescription(line);
		await expect(workspace.details.getByText(line, { exact: true })).toBeVisible();
		await expect(workspace.details.getByText(m.comicModePagesHint(), { exact: true })).toBeHidden();
	},
);

When(
	'I choose {string} as its format in Cover and settings, then {string}',
	async ({ page, ctx }, first: string, then: string) => {
		ctx.comic = await stored(page, ctx);
		await chooseMode(page, ctx, first);
		await chooseMode(page, ctx, then);
	},
);

Given('panels 1 and 2 have a portrait image', async ({ page, ctx }) => {
	await makeImage(page, ctx, 1);
	await makeImage(page, ctx, 2);
	const panels = (await stored(page, ctx)).panels.slice(0, 2);
	expect(panels.map(({ image }) => [Boolean(image?.portrait), Boolean(image?.landscape)])).toEqual([
		[true, false],
		[true, false],
	]);
});

/** Notes what is stored before a switch, which must make and remove no image. */
async function chooseAfterNoting(page: Page, ctx: Ctx, name: string) {
	ctx.filesBefore = await storedFiles(page);
	ctx.comic = await stored(page, ctx);
	await chooseMode(page, ctx, name);
}

When(
	'I choose {string} as its format in Cover and settings',
	async ({ page, ctx }, name: string) => {
		await chooseAfterNoting(page, ctx, name);
	},
);

Given(
	'I chose {string} as its format in Cover and settings',
	async ({ page, ctx }, name: string) => {
		await chooseAfterNoting(page, ctx, name);
	},
);

Then(
	'its pages, layouts and images are as they were, and the canvas shows its pages again',
	async ({ page, ctx }) => {
		expect(kept(await stored(page, ctx))).toEqual(kept(ctx.comic!));
		await expect(canvasPage(page, 1)).toBeVisible();
	},
);

Then(
	'the canvas shows {int} pages, each holding one panel, in order',
	async ({ page, ctx }, count: number) => {
		const comic = await stored(page, ctx);
		// A comic made in Panels may have stored no pages, and then has one per panel.
		const pages = comic.pages ?? comic.panels.map(({ id }) => ({ slots: [id] }));
		expect(pages.map(({ slots }) => slots)).toEqual(comic.panels.map(({ id }) => [id]));
		for (let number = 1; number <= count; number++) {
			await expect(
				canvasPage(page, number).getByRole('link', { name: m.panelNumber({ number }) }),
			).toHaveCount(1);
		}
		await expect(canvasPage(page, count + 1)).toHaveCount(0);
		await expect(canvas(page)).toBeVisible();
	},
);

Then('panels 1 and 2 show "Needs landscape" in the Pages list', async ({ page }) => {
	await expect(await needingLandscape(page)).toHaveCount(2);
	// The marks are on panels 1 and 2's rows, in order.
	for (const number of [1, 2]) {
		await expect(
			leftPanel(page)
				.getByRole('link')
				.filter({ hasText: m.panelNumber({ number }) })
				.filter({ hasText: m.needsLandscape() }),
		).toHaveCount(1);
	}
});

Then(
	'Cover and settings says {int} panels need a landscape image, that the Reader shows their portrait until then, and offers "Draw all landscapes"',
	async ({ page, ctx }, count: number) => {
		const workspace = await openComic(page, ctx);
		await workspace.openDetails();
		await expect(workspace.details.getByText(m.landscapesNeeded({ count }))).toBeVisible();
		await expect(
			workspace.details.getByRole('button', { name: m.drawAllLandscapes(), exact: true }),
		).toBeVisible();
	},
);

Then('no image was made or removed', async ({ page, ctx }) => {
	expect(await storedFiles(page)).toEqual(ctx.filesBefore);
	const images = (comic: Comic) => comic.panels.map(({ image }) => image);
	expect(images(await stored(page, ctx))).toEqual(images(ctx.comic!));
});

/** The run's held requests, for the steps after "Draw all landscapes". */
const runs = new WeakMap<Page, Awaited<ReturnType<typeof holdEach>>>();

When('I press "Draw all landscapes" while the AI holds each answer', async ({ page, ctx }) => {
	runs.set(page, await holdEach(page));
	await drawAll(page, ctx);
});

Then(
	'the status bar says "Landscape 1 of 2" for panel 1, then "Landscape 2 of 2" for panel 2',
	async ({ page }) => {
		const run = runs.get(page)!;
		await expect(landscapeCard(page, 1, 2)).toBeVisible();
		await expect.poll(() => run.held.length).toBe(1);
		await expect(canvasPanel(page, 1)).toBeVisible();
		run.held[0]!();
		await expect(landscapeCard(page, 2, 2)).toBeVisible();
		await expect.poll(() => run.held.length).toBe(2);
		run.held[1]!();
		await expect(landscapeCard(page, 2, 2)).toHaveCount(0);
		// Each asks for the landscape alone, from the panel's portrait as it is (#898, question 1a).
		const asked = run.bodies.map((body) => JSON.parse(body) as Record<string, unknown>);
		expect(asked).toMatchObject([
			{ imageFormat: 'landscape', instructions: '' },
			{ imageFormat: 'landscape', instructions: '' },
		]);
		expect(asked.every(({ existingImage }) => typeof existingImage === 'string')).toBe(true);
	},
);

Then(
	'each panel has a landscape image beside the portrait it had, and none needs a landscape any more',
	async ({ page, ctx }) => {
		const before = ctx.comic!.panels.slice(0, 2);
		await expect
			.poll(async () =>
				(await stored(page, ctx)).panels.slice(0, 2).map(({ image }) => Boolean(image?.landscape)),
			)
			.toEqual([true, true]);
		const after = (await stored(page, ctx)).panels.slice(0, 2);
		expect(after.map(({ image }) => image?.portrait)).toEqual(
			before.map(({ image }) => image?.portrait),
		);
		await expect(await needingLandscape(page)).toHaveCount(0);
	},
);

When(
	'I press "Draw all landscapes" while the AI holds each answer, and cancel the first',
	async ({ page, ctx }) => {
		const run = await holdEach(page);
		runs.set(page, run);
		await drawAll(page, ctx);
		const card = landscapeCard(page, 1, 2);
		await expect(card).toBeVisible();
		// The status bar shows before the request is sent: cancel one the AI is holding.
		await expect.poll(() => run.held.length).toBe(1);
		await activate(page, card.getByRole('button', { name: m.cancelGeneration(), exact: true }));
		await expect(card).toHaveCount(0);
	},
);

Then(
	'nothing more is drawn, and both panels still need a landscape image',
	async ({ page, ctx }) => {
		expect(runs.get(page)!.bodies).toHaveLength(1);
		const panels = (await stored(page, ctx)).panels.slice(0, 2);
		expect(panels.map(({ image }) => Boolean(image?.landscape))).toEqual([false, false]);
		await expect(await needingLandscape(page)).toHaveCount(2);
	},
);

// REQ-1080-4

When('I press "Draw all landscapes" and the first one fails', async ({ page, ctx }) => {
	ctx.requests = await control(page, 'panelImage', { failFirst: Number.MAX_SAFE_INTEGER });
	await drawAll(page, ctx);
	await expect(activityCard(page, 'panel', 'failed')).toBeVisible({ timeout: 30_000 });
});

Then(
	'nothing more is drawn, and both panels still say "Needs landscape"',
	async ({ page, ctx }) => {
		await expect(activityCard(page, 'panel', 'failed')).toHaveCount(0);
		// Only the first panel was asked: the run ended with the failure.
		expect(ctx.requests?.bodies).toHaveLength(1);
		const panels = (await stored(page, ctx)).panels.slice(0, 2);
		expect(panels.map(({ image }) => Boolean(image?.landscape))).toEqual([false, false]);
		await expect(await needingLandscape(page)).toHaveCount(2);
	},
);
