// Undo and Redo of the text and the title, in the bottom bar and by shortcut (#808).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { stored } from '../../panelImages';
import type { Comic } from '#lib/types/comic.ts';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, canvasCover, openWide, selectOnCanvas } from '../canvas';
import { inBar, pressInBar } from '../toolbar';
import { PanelTextPart } from './panelText';

/** The comic as it was before the scenario changed it. */
const before = (ctx: Ctx) => ctx.before as Comic;

/** Panel `number`'s first caption, as stored now. */
const firstCaption = async (page: Page, ctx: Ctx, number = 1) =>
	(await stored(page, ctx)).panels[number - 1]!.captions[0];

/** Changes panel 1's first caption in the right panel, and waits for it to be kept. */
async function changeFirstCaption(page: Page, ctx: Ctx, text: string) {
	await openWide(page, ctx.comicUrl!);
	ctx.before = await stored(page, ctx);
	await selectOnCanvas(page, 1);
	await new PanelTextPart(page).edit('caption', 1, text);
	await expect.poll(() => firstCaption(page, ctx)).toBe(text);
}

/** Panel 1's first caption on the canvas, a button named by its number and text. */
const captionOnCanvas = (page: Page, text: string) =>
	canvas(page).getByRole('button', { name: m.editCaptionText({ number: 1, text }), exact: true });

const pressStep = (page: Page, name: string) => pressInBar(page, inBar(page, name));

// REQ-808-1

When(
	`I change panel 1's first caption to {string} and press "Undo" in the bottom bar`,
	async ({ page, ctx }, text: string) => {
		await changeFirstCaption(page, ctx, text);
		await pressStep(page, m.undo());
	},
);

Then(
	"panel 1's first caption is as it was, on the canvas and in the right panel",
	async ({ page, ctx }) => {
		const [caption] = before(ctx).panels[0]!.captions;
		await expect.poll(() => firstCaption(page, ctx)).toBe(caption);
		await expect(captionOnCanvas(page, caption!)).toBeVisible();
		// The item holds its Edit, Move and Delete buttons too.
		await expect(
			new PanelTextPart(page).list('caption').getByRole('listitem').first(),
		).toContainText(caption!);
	},
);

Then("panel 1's first caption is {string} again", async ({ page, ctx }, text: string) => {
	await expect.poll(() => firstCaption(page, ctx)).toBe(text);
	await expect(captionOnCanvas(page, text)).toBeVisible();
});

// REQ-808-2

When(
	`I type {string} into panel 1's first caption, then select panel 2 and press "Undo"`,
	async ({ page, ctx }, text: string) => {
		await changeFirstCaption(page, ctx, text);
		await selectOnCanvas(page, 2);
		await pressStep(page, m.undo());
	},
);

Then("panel 1's first caption is as it was before I typed, in one step", async ({ page, ctx }) => {
	await expect.poll(() => firstCaption(page, ctx)).toBe(before(ctx).panels[0]!.captions[0]);
	// That one press undid all of it: nothing is left to undo.
	await expect(inBar(page, m.undo())).toHaveAttribute('aria-disabled', 'true');
});

// REQ-808-3

Given("I changed panel 1's first caption to {string}", async ({ page, ctx }, text: string) => {
	await changeFirstCaption(page, ctx, text);
});

When('I select the cover and press Ctrl or Cmd + Z', async ({ page }) => {
	await activate(page, canvasCover(page));
	await expect(page).not.toHaveURL(/\/panel\//);
	await page.keyboard.press('ControlOrMeta+z');
});

Then("panel 1's first caption is as it was", async ({ page, ctx }) => {
	await expect.poll(() => firstCaption(page, ctx)).toBe(before(ctx).panels[0]!.captions[0]);
});

When('I press Ctrl or Cmd + Shift + Z', async ({ page }) => {
	await page.keyboard.press('ControlOrMeta+Shift+z');
});

Then('it is {string} again', async ({ page, ctx }, text: string) => {
	await expect.poll(() => firstCaption(page, ctx)).toBe(text);
});

// REQ-808-4

When(
	"I type {string} in panel 2's first caption and press Ctrl or Cmd + Z there",
	async ({ page }, text: string) => {
		await selectOnCanvas(page, 2);
		const part = new PanelTextPart(page);
		await activate(page, part.button('caption', 'edit', 1));
		const field = part.region.getByLabel(m.captionNumber({ number: 1 }), { exact: true });
		await expect(field).toBeFocused();
		await page.keyboard.press('End');
		await page.keyboard.type(text);
		await expect(field).toHaveValue(new RegExp(`${text}$`));
		await page.keyboard.press('ControlOrMeta+z');
	},
);

Then(
	"the browser undoes my typing in that field, and panel 1's caption is still {string}",
	async ({ page, ctx }, text: string) => {
		const field = new PanelTextPart(page).region.getByLabel(m.captionNumber({ number: 1 }), {
			exact: true,
		});
		await expect(field).toBeFocused();
		await expect(field).toHaveValue(before(ctx).panels[1]!.captions[0]!);
		await expect.poll(() => firstCaption(page, ctx)).toBe(text);
		// The editor took no step: the change to panel 1 can still be undone.
		await expect(inBar(page, m.undo())).not.toHaveAttribute('aria-disabled', 'true');
	},
);

// REQ-808-5

When(
	'I rename it to {string} in Cover and settings and press "Undo"',
	async ({ page, ctx }, title: string) => {
		await openWide(page, ctx.comicUrl!);
		ctx.originalTitle = (await stored(page, ctx)).title;
		await new WorkspacePage(page).rename(title);
		await expect.poll(async () => (await stored(page, ctx)).title).toBe(title);
		await pressStep(page, m.undo());
	},
);

Then(
	'the left panel and the cover show the old title, also after a reload',
	async ({ page, ctx }) => {
		const title = ctx.originalTitle!;
		const workspace = new WorkspacePage(page);
		await expect.poll(async () => (await stored(page, ctx)).title).toBe(title);
		await expect(workspace.title).toHaveText(title);
		// Cover and settings is the cover's right panel: its "Title" shows the old one too.
		await expect(workspace.titleField).toHaveValue(title);
		await page.reload();
		await expect(page.locator('html[data-hydrated]')).toBeAttached();
		await expect(workspace.title).toHaveText(title);
		await expect(workspace.titleField).toHaveValue(title);
	},
);

// REQ-808-6

When('I go to my library and open the comic again', async ({ page, ctx }) => {
	const { title } = await stored(page, ctx);
	await activate(page, page.getByRole('link', { name: m.library(), exact: true }));
	const library = new LibraryPage(page);
	await expect(library.tile(title)).toHaveCount(1);
	await activate(page, library.edit(title));
	await expect(canvas(page)).toBeVisible();
});

Then(
	`"Undo" and "Redo" are disabled, and panel 1's first caption is {string}`,
	async ({ page, ctx }, text: string) => {
		await expect(inBar(page, m.undo())).toHaveAttribute('aria-disabled', 'true');
		await expect(inBar(page, m.redo())).toHaveAttribute('aria-disabled', 'true');
		expect(await firstCaption(page, ctx)).toBe(text);
	},
);

// REQ-808-7

Then(
	'a screen reader hears {string} once, and "Redo" is enabled',
	async ({ page }, words: string) => {
		const heard = page.getByRole('status').filter({ hasText: words });
		await expect(heard).toHaveCount(1);
		await expect(heard).toHaveText(m.undid({ change: m.changeCaption({ number: 1 }) }));
		await expect(inBar(page, m.redo())).not.toHaveAttribute('aria-disabled', 'true');
		// Focus stayed on Undo, which has nothing more to undo.
		await expect(inBar(page, m.undo())).toBeFocused();
	},
);
