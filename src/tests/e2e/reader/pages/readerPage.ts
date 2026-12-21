import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { gotoHydrated } from '../../gotoHydrated';

/** A landscape screen and a phone held upright, as the Reader's scenarios name them. */
export const LANDSCAPE = { width: 1280, height: 720 };
export const PORTRAIT = { width: 390, height: 844 };

export type Box = { x: number; y: number; width: number; height: number };

/** The element's box once it is visible. */
export async function boxOf(locator: Locator): Promise<Box> {
	await expect(locator).toBeVisible();
	const box = await locator.boundingBox();
	expect(box).not.toBeNull();
	return box!;
}

/** `inner` lies inside `outer`, give or take a rounding pixel. */
export function expectInside(inner: Box, outer: Box) {
	expect(inner.x).toBeGreaterThanOrEqual(outer.x - 1);
	expect(inner.y).toBeGreaterThanOrEqual(outer.y - 1);
	expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
	expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
}

/** The Reader at `/comic/<id>/read` (docs/v2/ux-proposal.md, "Reader"). */
export class ReaderPage {
	readonly main: Locator;
	readonly title: Locator;
	readonly panelHeadings: Locator;
	/** Every image a reader sees: the cover and the panels'. */
	readonly images: Locator;
	/** The cover's box: the picture the title sits over, an image or an empty frame. */
	readonly cover: Locator;
	readonly coverImage: Locator;
	/** The Reader's own bar, the page's only banner (REQ-299-1). */
	readonly bar: Locator;
	/** The end card after the last panel (REQ-299-2). */
	readonly endCard: Locator;

	constructor(
		readonly page: Page,
		/** The comic's address, as "I made a comic …" keeps it. */
		readonly comicUrl: string,
	) {
		this.main = page.getByRole('main');
		this.title = this.main.getByRole('heading', { level: 1 });
		this.panelHeadings = this.main.getByRole('heading', { level: 2 });
		this.images = this.main.getByRole('img');
		this.cover = this.title.locator('xpath=../..');
		this.coverImage = this.cover.getByRole('img');
		this.bar = page.getByRole('banner');
		this.endCard = this.main.getByRole('region', { name: m.theEnd() });
	}

	get address() {
		return `${new URL(this.comicUrl, 'http://tusch').pathname}/read`;
	}

	async goto() {
		await gotoHydrated(this.page, this.address);
		await expect(this.title).toBeVisible();
		return this;
	}

	/** Back to editing, Download and Library, in that order, in the bar or on the end card. */
	actions(scope: Locator) {
		return [
			scope.getByRole('link', { name: m.backToEditing(), exact: true }),
			scope.getByRole('button', { name: m.download(), exact: true }),
			scope.getByRole('link', { name: m.library(), exact: true }),
		] as const;
	}

	panelHeading(number: number, scope: Page | Locator = this.main) {
		return scope.getByRole('heading', { name: m.panelNumber({ number }), level: 2, exact: true });
	}

	/** Panel `number`'s section, found by its hidden heading (searched inside each section). */
	panelSection(number: number) {
		return this.main.locator('section', { has: this.panelHeading(number, this.page) });
	}

	panelImage(number: number) {
		return this.panelSection(number).getByRole('img');
	}

	/** Panel `number`'s picture box: its image or its empty frame, under its boxes. */
	panelFrame(number: number) {
		return this.panelSection(number).locator('xpath=./div');
	}

	/** A caption holds no speaker's name; a speech bubble starts with one in `<strong>`. */
	captions(scope: Locator = this.main) {
		return scope.getByRole('listitem').filter({ hasNot: this.page.locator('strong') });
	}

	speech(scope: Locator = this.main) {
		return scope.getByRole('listitem').filter({ has: this.page.locator('strong') });
	}

	/**
	 * Waits until every image on the page has its file, and fails at once, naming it, when one
	 * can't load, rather than polling until the test times out (#856).
	 */
	async imagesLoaded() {
		const main = await this.main.elementHandle();
		const outcome = await this.page.waitForFunction((root) => {
			const images = [...(root?.querySelectorAll('img') ?? [])];
			// An image with no source yet is still being read from storage, not broken.
			const broken = images.find(
				(image) => image.complete && image.naturalWidth === 0 && image.currentSrc !== '',
			);
			if (broken) {
				return { broken: broken.currentSrc };
			}
			return images.every((image) => image.complete && image.naturalWidth > 0)
				? { broken: null }
				: false;
		}, main);
		const { broken } = (await outcome.jsonValue()) as { broken: string | null };
		expect(broken, `an image failed to load: ${broken}`).toBeNull();
	}
}
