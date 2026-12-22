// Undo of a layout, a move, a panel taken out, a look and the image format (#809).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { pagesOf } from '#lib/features/comics/client/comic-pages.ts';
import type { Comic } from '#lib/types/comic.ts';
import { type Ctx, Given, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { setPageLayout } from '../../pageLayouts';
import { formatNamed, makeImage, openComic, stored } from '../../panelImages';
import { dragAndDrop } from '../../pointer';
import { expectWordLook } from '../../reader/steps/boxLooks';
import { expectFocus } from '../../keyboard';
import { canvasPage, canvasPanel } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { inBar, pressInBar } from '../toolbar';
import { changingPages, ready } from './canvasMoves';
import { giveOwnColour } from './comicDetails';
import { canvasBox } from './coverAndSettings';
import { takeOut } from './pagesOnCanvas';

/** The comic as it was before the scenario's change. */
const before = (ctx: Ctx) => ctx.before as Comic;

/** Keeps the comic as it is now, for a Then to compare with. */
const remember = async (page: Page, ctx: Ctx) => {
	ctx.before = await stored(page, ctx);
};

const pressUndo = (page: Page) => pressInBar(page, inBar(page, m.undo()));

/** Where every panel is now, and in which order, against the comic as it was. */
async function expectPagesAsBefore(page: Page, ctx: Ctx) {
	const was = before(ctx);
	await expect.poll(async () => pagesOf(await stored(page, ctx))).toEqual(pagesOf(was));
	expect((await stored(page, ctx)).panels.map(({ id }) => id)).toEqual(
		was.panels.map(({ id }) => id),
	);
}

// REQ-809-1, REQ-809-2

When(
	/^I set page (\d+)'s layout to "([^"]+)" and press "Undo"$/,
	async ({ page, ctx }, number: string, layout: string) => {
		await remember(page, ctx);
		await setPageLayout(page, ctx, Number(number), layout);
		await pressUndo(page);
	},
);

Then(
	`page 1's layout is "1 panel" with its panels as before, also after a reload`,
	async ({ page, ctx }) => {
		await expectPagesAsBefore(page, ctx);
		await gotoHydrated(page, page.url());
		await expect(canvasPage(page, 1).first()).toHaveAccessibleName(
			m.pageLabel({ number: 1, layout: m.layoutOne() }),
		);
		await expectPagesAsBefore(page, ctx);
	},
);

Then('page 1 holds both panels again, numbered as before', async ({ page, ctx }) => {
	await expectPagesAsBefore(page, ctx);
	const [first, second] = before(ctx).panels;
	await expect(canvasPanel(page, 1)).toHaveAttribute('href', new RegExp(`/panel/${first!.id}$`));
	await expect(canvasPanel(page, 2)).toHaveAttribute('href', new RegExp(`/panel/${second!.id}$`));
});

// REQ-809-3, REQ-809-4

When(
	'I drag panel {int} on the canvas onto panel {int} and press "Undo"',
	async ({ page, ctx }, panel: number, onto: number) => {
		await ready(page, ctx);
		await remember(page, ctx);
		await changingPages(page, ctx, () =>
			dragAndDrop(page, canvasPanel(page, panel), canvasPanel(page, onto)),
		);
		// Storing the move comes first; then the editor redraws the pages and gives focus to the
		// moved panel under its new number. A person sees that before the next key: pressed
		// sooner, the Tab toward Undo is pulled back to the panel (#936).
		const moved = canvasPanel(page, onto);
		await expect(moved).toHaveAttribute(
			'href',
			new RegExp(`/panel/${before(ctx).panels[panel - 1]!.id}$`),
		);
		await expectFocus(page, moved);
		await pressUndo(page);
	},
);

Then('panels 1 and 3 are back in their slots', async ({ page, ctx }) => {
	await expectPagesAsBefore(page, ctx);
});

When(
	'I take panel {int} out of the comic and press "Undo"',
	async ({ page, ctx }, number: number) => {
		await openComic(page, ctx);
		await remember(page, ctx);
		await takeOut(page, ctx, number);
		await pressUndo(page);
	},
);

Then('it is panel 2 in its slot again', async ({ page, ctx }) => {
	await expectPagesAsBefore(page, ctx);
	await expect(canvasPanel(page, 2)).toHaveAttribute(
		'href',
		new RegExp(`/panel/${before(ctx).panels[1]!.id}$`),
	);
});

// REQ-809-5

When(
	'I give the captions my own colour {string} in Cover and settings and press "Undo"',
	async ({ page, ctx }, code: string) => {
		await remember(page, ctx);
		await giveOwnColour(page, ctx, 'caption', code);
		await expect
			.poll(async () => JSON.stringify((await stored(page, ctx)).boxLooks))
			.toContain(code.toUpperCase());
		await pressUndo(page);
	},
);

Then(
	/^panel 1's captions are ([a-z]+) (.+) again$/,
	async ({ page, ctx }, word: string, rest: string) => {
		// Turning on my own colour and typing its code are two changes: Undo takes back the colour,
		// and the look shows as the style's again.
		await expect
			.poll(async () => (await stored(page, ctx)).boxLooks?.captionColour)
			.toBeUndefined();
		// The canvas draws the old look once the comic comes back.
		await expect(async () => {
			await expectWordLook(page, await canvasBox(page, ctx, 'captions'), word, rest);
		}).toPass();
	},
);

// REQ-809-6

When(
	'I choose {string} as its image format and press "Undo"',
	async ({ page, ctx }, name: string) => {
		const workspace = await openComic(page, ctx);
		await remember(page, ctx);
		await workspace.openDetails();
		await workspace.chooseFormat(formatNamed(name));
		await pressUndo(page);
	},
);

Then(
	'its image format is {string} again, and no image was made or removed',
	async ({ page, ctx }, name: string) => {
		const format = formatNamed(name);
		await expect.poll(async () => (await stored(page, ctx)).imageFormat ?? 'both').toBe(format);
		const workspace = new WorkspacePage(page);
		await expect(workspace.formatRadio(format)).toHaveAttribute('aria-checked', 'true');
		const images = (comic: Comic) =>
			comic.panels.map(({ image, previousImage }) => ({ image, previousImage }));
		expect(images(await stored(page, ctx))).toEqual(images(before(ctx)));
	},
);

// REQ-809-7

Given('then I generated an image for panel {int}', async ({ page, ctx }, number: number) => {
	const was = before(ctx);
	// The new image replaces an earlier one, which "Restore previous" offers.
	if ((await stored(page, ctx)).panels[number - 1]?.image === undefined) {
		await makeImage(page, ctx, number);
	}
	await makeImage(page, ctx, number);
	ctx.before = was;
	ctx.comic = await stored(page, ctx);
});

Then(
	`panel 1 keeps its new image, its caption is as it was, and "Restore previous" still offers the earlier image`,
	async ({ page, ctx }) => {
		const [panel] = before(ctx).panels;
		await expect
			.poll(async () => (await stored(page, ctx)).panels[0]?.captions[0])
			.toBe(panel!.captions[0]);
		const [now] = (await stored(page, ctx)).panels;
		const [made] = ctx.comic!.panels;
		expect(now?.image).toEqual(made?.image);
		expect(now?.previousImage).toEqual(made?.previousImage);
		expect(now?.previousImage).toBeDefined();
		const workspace = new WorkspacePage(page);
		await expect(workspace.image).toBeVisible();
		await workspace.openBox();
		await expect(workspace.restore).toBeVisible();
	},
);
