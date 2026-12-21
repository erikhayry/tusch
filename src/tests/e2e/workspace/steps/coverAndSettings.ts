// Cover and settings in the right panel, each change applied at once (#806).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { tabTo } from '../../keyboard';
import { comicOf, stored } from '../../panelImages';
import { LibraryPage } from '../../library/pages/libraryPage';
import { ReaderPage, LANDSCAPE } from '../../reader/pages/readerPage';
import { expectOwnColourLook, expectWordLook } from '../../reader/steps/boxLooks';
import { canvasPanel } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { openDetails } from './comicDetails';

Then(
	`the right panel shows "Cover and settings": the cover's "Redraw", "Title", "Image format", "Caption look" with its corner radius and own colour, the same three for speech bubbles, then the read-only facts and "View raw data"`,
	async ({ page }) => {
		const { inspector } = new WorkspacePage(page);
		await expect(
			inspector.getByRole('heading', { name: m.coverAndSettings(), exact: true }),
		).toBeVisible();
		// Each group comes after the one before; within a box's group, its look comes first.
		const groups = [
			[inspector.getByRole('button', { name: m.redraw(), exact: true })],
			[inspector.getByLabel(m.titleLabel(), { exact: true })],
			[inspector.getByRole('radiogroup', { name: m.imageFormat() })],
			[inspector.getByRole('combobox', { name: m.captionLook(), exact: true })],
			[
				inspector.getByRole('slider', { name: m.captionRadius() }),
				inspector.getByRole('switch', { name: m.ownCaptionColour() }),
			],
			[inspector.getByRole('combobox', { name: m.speechBubbleLook(), exact: true })],
			[
				inspector.getByRole('slider', { name: m.speechRadius() }),
				inspector.getByRole('switch', { name: m.ownBubbleColour() }),
			],
			[inspector.getByRole('region', { name: m.readOnly() })],
			[inspector.getByRole('button', { name: m.viewRawData() })],
		];
		for (const control of groups.flat()) {
			await expect(control).toBeVisible();
		}
		for (let index = 1; index < groups.length; index++) {
			for (const earlier of groups[index - 1]!) {
				for (const later of groups[index]!) {
					const next = await later.elementHandle();
					const follows = await earlier.evaluate(
						(element, other) =>
							other !== null &&
							Boolean(element.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING),
						next,
					);
					expect(follows, `group ${index + 1} comes after group ${index}`).toBe(true);
				}
			}
		}
	},
);

/** Panel 1's first caption or speech bubble, drawn on the canvas, found by its text. */
export async function canvasBox(page: Page, ctx: Ctx, which: string): Promise<Locator> {
	const [panel] = (await stored(page, ctx)).panels;
	const text = which === 'captions' ? panel!.captions[0]! : panel!.dialogue[0]!.text;
	return canvasPanel(page, 1).getByText(text, { exact: true }).first();
}

Then(
	/^panel 1's (captions|speech bubbles) on the canvas are ([a-z]+) (.+), with no Save step$/,
	async ({ page, ctx }, which: string, word: string, rest: string) => {
		// The canvas draws the new look once the written comic comes back.
		await expect(async () => {
			await expectWordLook(page, await canvasBox(page, ctx, which), word, rest);
		}).toPass();
		await expect(
			new WorkspacePage(page).inspector.getByRole('button', { name: m.save(), exact: true }),
		).toHaveCount(0);
		ctx.boxLook = { which, word, rest };
	},
);

Then(
	/^panel 1's (captions|speech bubbles) on the canvas are "(#[0-9A-Fa-f]{6})" (.+)$/,
	async ({ page, ctx }, which: string, hex: string, rest: string) => {
		await expect(async () => {
			await expectOwnColourLook(page, await canvasBox(page, ctx, which), hex, rest);
		}).toPass();
	},
);

Then('the Reader shows them the same way, also after a reload', async ({ page, ctx }) => {
	const { which, word, rest } = ctx.boxLook!;
	await page.setViewportSize(LANDSCAPE);
	const reader = new ReaderPage(page, comicOf(ctx));
	for (const load of [() => reader.goto(), () => gotoHydrated(page, page.url())]) {
		await load();
		const box = (which === 'captions' ? reader.captions() : reader.speech()).first();
		await expectWordLook(page, box, word, rest);
	}
});

When(
	'I change "Title" in Cover and settings to {string} and press Enter',
	async ({ page, ctx }, title: string) => {
		const workspace = await openDetails(page, ctx);
		await workspace.rename(title);
	},
);

Then(
	'the left panel and the cover show {string}, and my library lists it, also after a reload',
	async ({ page, ctx }, title: string) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.title).toHaveText(title);
		await expect.poll(async () => (await stored(page, ctx)).title).toBe(title);
		// The canvas draws the cover's picture; its title box is the Reader's.
		const reader = new ReaderPage(page, comicOf(ctx));
		await reader.goto();
		await expect(reader.title).toHaveText(title);
		const library = new LibraryPage(page);
		await library.goto();
		await expect(library.tile(title)).toHaveCount(1);
		await gotoHydrated(page, page.url());
		await expect(library.tile(title)).toHaveCount(1);
	},
);

When(
	'I type {string} in "Title" in Cover and settings and press Escape',
	async ({ page, ctx }, text: string) => {
		ctx.originalTitle = (await stored(page, ctx)).title;
		const workspace = await openDetails(page, ctx);
		await tabTo(page, workspace.titleField);
		await page.keyboard.press('ControlOrMeta+A');
		await page.keyboard.insertText(text);
		await page.keyboard.press('Escape');
	},
);

Then(`"Title" shows the comic's title as it was, and nothing is saved`, async ({ page, ctx }) => {
	const workspace = new WorkspacePage(page);
	await expect(workspace.titleField).toHaveValue(ctx.originalTitle!);
	// Leaving the field afterwards saves nothing either.
	await page.keyboard.press('Tab');
	await expect(workspace.title).toHaveText(ctx.originalTitle!);
	expect((await stored(page, ctx)).title).toBe(ctx.originalTitle);
});
