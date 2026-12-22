// The way from the Library into the editor (#832): what moves is read from the animations the
// page starts, recorded as they start.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { comicOf, stored } from '../../panelImages';
import { canvas, canvasCover, canvasPanel, WIDE } from '../../workspace/canvas';

type Moved = {
	cover: boolean;
	page: string | null;
	from: string;
	delay: number;
	ends: number;
	inView: boolean;
	box: { left: number; top: number; width: number; height: number };
};
type Recording = Window & { moved?: Moved[]; slow?: number };

/** Records every animation the cover or a page starts; `slow` stretches them. */
const record = (slow: number) => {
	const page = window as Recording;
	page.slow = slow;
	if (page.moved) {
		return;
	}
	page.moved = [];
	const animate = Element.prototype.animate;
	Element.prototype.animate = function (keyframes, options) {
		const box = this.getBoundingClientRect();
		const timing = typeof options === 'object' ? options : {};
		const first = Array.isArray(keyframes) ? keyframes[0] : undefined;
		if (this.hasAttribute('data-cover') || this.hasAttribute('data-page')) {
			page.moved?.push({
				cover: this.hasAttribute('data-cover'),
				page: this.getAttribute('data-page'),
				from: String(first?.['transform'] ?? ''),
				delay: Number(timing.delay ?? 0),
				ends: Number(timing.delay ?? 0) + Number(timing.duration ?? 0),
				inView: box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth,
				box: { left: box.left, top: box.top, width: box.width, height: box.height },
			});
		}
		const animation = animate.call(this, keyframes, options);
		animation.playbackRate = 1 / (page.slow ?? 1);
		return animation;
	};
};

const moved = (page: Page) => page.evaluate(() => (window as Recording).moved ?? []);

async function openFromTile(page: Page, ctx: Ctx, slow = 1) {
	const { title } = await stored(page, ctx);
	await page.setViewportSize(WIDE);
	await gotoHydrated(page, '/');
	await page.evaluate(record, slow);
	const edit = page.getByRole('link', { name: m.editComic({ title }), exact: true });
	await edit.scrollIntoViewIfNeeded();
	ctx.coverBefore = await page
		.getByRole('listitem')
		.filter({ has: edit })
		.last()
		.locator('[data-cover]')
		.evaluate((cover) => {
			const { left, top, width, height } = cover.getBoundingClientRect();
			return { left, top, width, height };
		});
	await activate(page, edit);
	await expect(canvasCover(page)).toBeVisible();
}

When(
	'I open the comic from its tile in the Library on a 1280 px wide screen',
	async ({ page, ctx }) => {
		await openFromTile(page, ctx);
	},
);

When(
	'I open the comic from its tile in the Library on a 1280 px wide screen, with the motion slowed down',
	async ({ page, ctx }) => {
		await openFromTile(page, ctx, 20);
	},
);

When('I open the comic by its address on a 1280 px wide screen', async ({ page, ctx }) => {
	await page.setViewportSize(WIDE);
	await page.addInitScript(record, 1);
	await gotoHydrated(page, comicOf(ctx));
});

When(
	'I read the comic from its tile in the Library and go on to its editor by its address',
	async ({ page, ctx }) => {
		const { title } = await stored(page, ctx);
		await page.setViewportSize(WIDE);
		await gotoHydrated(page, '/');
		await page.evaluate(record, 1);
		await activate(page, page.getByRole('link', { name: m.readComic({ title }), exact: true }));
		await expect(page).toHaveURL(/\/read$/);
		// Within the page, as a link in the app would: a load would start from nothing anyway.
		await page.evaluate(
			(address) => {
				history.pushState(null, '', address);
				dispatchEvent(new PopStateEvent('popstate'));
			},
			new URL(comicOf(ctx), 'http://tusch').pathname,
		);
	},
);

// REQ-832-1

Then(
	'the cover moves from where its tile showed it to its place on the canvas',
	async ({ page, ctx }) => {
		await expect.poll(async () => (await moved(page)).filter(({ cover }) => cover)).toHaveLength(1);
		const [cover] = (await moved(page)).filter((each) => each.cover);
		const zoom = await canvasCover(page).evaluate(
			(element) => Number.parseFloat(getComputedStyle(element.parentElement!).zoom) || 1,
		);
		const from = ctx.coverBefore!;
		const [x, y, wide, tall] = [...cover!.from.matchAll(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)].map(Number);
		expect(x).toBeCloseTo((from.left - cover!.box.left) / zoom, 0);
		expect(y).toBeCloseTo((from.top - cover!.box.top) / zoom, 0);
		expect(wide).toBeCloseTo(from.width / cover!.box.width, 1);
		expect(tall).toBeCloseTo(from.height / cover!.box.height, 1);
		// It starts away from its place.
		expect(Math.abs(x!) + Math.abs(y!)).toBeGreaterThan(10);
	},
);

Then(
	'the pages in view slide out from under it, one after another, and no other page moves',
	async ({ page }) => {
		const pages = (await moved(page)).filter((each) => !each.cover);
		expect(pages.length).toBeGreaterThan(1);
		for (const each of pages) {
			expect(each.inView, `page ${each.page}`).toBe(true);
			expect(each.from).toContain('translate');
		}
		const delays = pages.map(({ delay }) => delay);
		expect(delays).toEqual([...delays].sort((a, b) => a - b));
		expect(delays[0]).toBeLessThan(delays.at(-1)!);
		// A long comic has pages out of view, and they stay where they are.
		const all = await canvas(page).locator('[data-page]').count();
		expect(pages.length).toBeLessThan(all);
	},
);

Then('it all ends within a second', async ({ page }) => {
	const ends = (await moved(page)).map((each) => each.ends);
	expect(Math.max(...ends)).toBeLessThan(1_000);
	await expect
		.poll(() => page.evaluate(() => document.getAnimations().length), { timeout: 2_000 })
		.toBe(0);
});

// REQ-832-2

Then('I can select panel 1 while the pages still move', async ({ page }) => {
	const moving = () =>
		page.evaluate(
			() => document.getAnimations().filter(({ playState }) => playState === 'running').length,
		);
	await expect.poll(moving).toBeGreaterThan(0);
	await activate(page, canvasPanel(page, 1));
	await expect(canvasPanel(page, 1)).toHaveAttribute('aria-current', 'true');
	expect(await moving()).toBeGreaterThan(0);
});

// REQ-832-3 to -5

Then('the canvas shows the comic and nothing moved', async ({ page }) => {
	await expect(canvasCover(page)).toBeVisible();
	await expect(canvasPanel(page, 1)).toBeVisible();
	// Past the frame the motion would have started on.
	await page.evaluate(
		() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
	);
	expect(await moved(page)).toEqual([]);
});
