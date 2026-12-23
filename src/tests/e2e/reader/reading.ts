// Opens the comic in the Reader, and reads what its steps compare with the page.
import { expect, type Locator, type Page } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';
import type { Ctx } from '../bdd';
import { comicOf, stored } from '../panelImages';
import { boxOf, expectInside, LANDSCAPE, PORTRAIT, ReaderPage } from './pages/readerPage';

/** An empty panel's frame colour, cycled by its number, and the cover's (REQ-87-4). */
const PANEL_TONES = ['--comic-frame-1', '--comic-frame-3', '--comic-frame-5'];

export const SCREENS = { landscape: LANDSCAPE, portrait: PORTRAIT } as const;

export const readerOf = (page: Page, ctx: Ctx) => new ReaderPage(page, comicOf(ctx));

export async function read(page: Page, ctx: Ctx, screen: keyof typeof SCREENS = 'landscape') {
	await page.setViewportSize(SCREENS[screen]);
	const reader = await readerOf(page, ctx).goto();
	await reader.imagesLoaded();
	ctx.comic = await stored(page, ctx);
	return reader;
}

export const comicIn = (ctx: Ctx) => {
	expect(ctx.comic, 'the comic was read').toBeDefined();
	return ctx.comic!;
};

/** The texts a reader reads in a panel: its captions, then each line. */
export const textsOf = ({ captions, dialogue }: Comic['panels'][number]) => [
	...captions,
	...dialogue.map(({ text }) => text),
];

/** A colour token as the browser computes it, so `oklch()` values compare as strings. */
export const tokenColour = (page: Page, token: string) =>
	page.evaluate((name) => {
		const probe = document.body.appendChild(document.createElement('div'));
		probe.style.backgroundColor = `var(${name})`;
		const colour = getComputedStyle(probe).backgroundColor;
		probe.remove();
		return colour;
	}, token);

export const backgroundOf = (locator: Locator) =>
	locator.evaluate((element) => getComputedStyle(element).backgroundColor);

/** Panel `number` has no image: its texts lie over a frame about a screen tall, in its tone. */
export async function expectEmptyFrame(page: Page, ctx: Ctx, number: number) {
	const reader = readerOf(page, ctx);
	const panel = comicIn(ctx).panels[number - 1];
	expect(panel?.image).toBeUndefined();
	await expect(reader.panelImage(number)).toHaveCount(0);
	const frame = reader.panelFrame(number);
	const box = await boxOf(frame);
	expect(box.width).toBeGreaterThanOrEqual((await boxOf(reader.main)).width * 0.9);
	expect(box.height).toBeGreaterThan(LANDSCAPE.height * 0.8);
	expect(box.height).toBeLessThan(LANDSCAPE.height);
	const empty = frame.locator('[aria-hidden="true"]').first();
	expect(await backgroundOf(empty)).toBe(
		await tokenColour(page, PANEL_TONES[(number - 1) % PANEL_TONES.length]!),
	);
	for (const text of textsOf(panel!)) {
		expectInside(await boxOf(reader.panelSection(number).getByText(text)), box);
	}
}
