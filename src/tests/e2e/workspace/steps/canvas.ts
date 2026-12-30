// The comic on the canvas (#796).
import { randomUUID } from 'node:crypto';
import { expect, type Page, test } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComicWithCover } from '../../coveredComic';
import { exportComicData, importFile, jsonFile } from '../../comicFile';
import { activate, tabTo } from '../../keyboard';
import { stored } from '../../panelImages';
import { storedComic } from '../../storage';
import { LAYOUT_NAMES } from '#lib/components/workspace/page-layouts.ts';
import { WorkspacePage } from '../pages/workspacePage';
import {
	canvas,
	canvasCover,
	canvasPage,
	canvasPanel,
	openWide,
	selectOnCanvas,
	WIDE,
} from '../canvas';

// An import lands on its comic, marked as a copy when this browser has the comic already.
const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}(\?imported=copy)?$/;

// REQ-796-1

Then(
	'the canvas shows the cover, then each page labelled with its name and layout',
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		await expect(canvasCover(page)).toBeVisible();
		const pages = comic.pages ?? comic.panels.map(() => ({ layout: 'one' as const }));
		const labels = pages.map(({ layout }, at) =>
			m.pageLabel({ number: at + 1, layout: LAYOUT_NAMES[layout]() }),
		);
		const frames = canvas(page).getByRole('group');
		await expect(frames).toHaveCount(labels.length);
		for (const [at, label] of labels.entries()) {
			await expect(frames.nth(at)).toHaveAccessibleName(label);
			// Its label is read as the frame's name; its settings button is beside it (#890).
			await expect(frames.nth(at).getByText(label, { exact: true })).toBeVisible();
			await expect(
				frames.nth(at).getByRole('link', { name: m.pageSettings({ number: at + 1 }), exact: true }),
			).toBeAttached();
		}
		// The cover comes before the first page, in the order the canvas reads in (#797 sets the
		// pages in rows).
		const after = await frames
			.first()
			.evaluate(
				(first, cover) =>
					cover !== null &&
					first.compareDocumentPosition(cover) === Node.DOCUMENT_POSITION_PRECEDING,
				await canvasCover(page).elementHandle(),
			);
		expect(after).toBe(true);
	},
);

Then(
	"page 1 shows panel 1 and an empty slot side by side, with panel 1's captions and speech in the comic's looks",
	async ({ page, ctx }) => {
		const { panels } = await stored(page, ctx);
		const first = canvasPage(page, 1);
		const panel = first.getByRole('link', { name: m.panelNumber({ number: 1 }), exact: true });
		const empty = first.getByText(m.emptySlot(), { exact: true });
		await expect(panel).toBeVisible();
		await expect(empty).toBeVisible();
		const [left, right] = await Promise.all([panel.boundingBox(), empty.boundingBox()]);
		expect(Math.abs(left!.y - right!.y)).toBeLessThan(left!.height / 2);
		expect(left!.x).toBeLessThan(right!.x);
		// The boxes are drawn as the Reader draws them, in the comic's looks.
		const [caption] = panels[0]!.captions;
		const [line] = panels[0]!.dialogue;
		await expect(panel.getByText(caption!, { exact: true })).toBeVisible();
		await expect(panel.getByText(line!.text, { exact: true })).toBeVisible();
		await expect(panel.getByText(caption!, { exact: true })).toHaveClass(/box/);
	},
);

// REQ-796-2

When(
	'I open its comic page on a 1280 px wide screen and select panel {int} on the canvas',
	async ({ page, ctx }, number: number) => {
		await openWide(page, ctx.comicUrl!);
		await selectOnCanvas(page, number);
	},
);

Then(
	'panel {int} is outlined, the right panel shows panel {int}, and the Pages list marks it as current',
	async ({ page, ctx }, number: number, shown: number) => {
		expect(shown).toBe(number);
		const onCanvas = canvasPanel(page, number);
		await expect(onCanvas).toHaveAttribute('aria-current', 'true');
		await expect(canvas(page).locator('[aria-current="true"]')).toHaveCount(1);
		// The outline is the accent colour, not the transparent border the others have.
		const colour = await onCanvas.evaluate((el) => getComputedStyle(el).borderTopColor);
		expect(colour).not.toBe('rgba(0, 0, 0, 0)');
		const workspace = new WorkspacePage(page);
		const { panels } = await stored(page, ctx);
		await expect(
			workspace.inspector.getByText(m.panelOfTotal({ number, total: panels.length }), {
				exact: true,
			}),
		).toBeVisible();
		await expect(workspace.panels.nth(number - 1)).toHaveAttribute('aria-current', 'page');
	},
);

Then('panel {int} is still selected and in view', async ({ page }, number: number) => {
	await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
	await expect(canvasPanel(page, number)).toBeInViewport();
});

// REQ-796-3

Given('I selected panel {int} on the canvas', async ({ page, ctx }, number: number) => {
	await openWide(page, ctx.comicUrl!);
	await selectOnCanvas(page, number);
});

When('I select the cover', async ({ page, ctx }) => {
	await activate(page, canvasCover(page));
	await expect(page).toHaveURL(new URL(ctx.comicUrl!, page.url()).href);
});

Then(`the right panel shows the cover's image actions and its settings`, async ({ page }) => {
	const { inspector } = new WorkspacePage(page);
	await expect(
		inspector.getByRole('heading', { name: m.coverAndSettings(), exact: true }),
	).toBeVisible();
	await expect(inspector.getByRole('button', { name: m.redraw(), exact: true })).toBeVisible();
	await expect(inspector.getByLabel(m.titleLabel(), { exact: true })).toBeVisible();
});

// REQ-796-4

When(
	'I open its page {int} by its address on a 1280 px wide screen',
	async ({ page, ctx }, number: number) => {
		await openWide(page, `${ctx.comicUrl}/page/${number}`);
	},
);

Then('the canvas shows page {int} in view', async ({ page }, number: number) => {
	await expect(canvasPage(page, number)).toBeInViewport();
});

// REQ-796-5

When(
	'I open its comic page on a 1280 px wide screen and Tab through the canvas',
	async ({ page, ctx }) => {
		await openWide(page, ctx.comicUrl!);
		await page.setViewportSize({ width: WIDE.width, height: 600 });
		const comic = await storedComic(page, ctx.comicUrl!);
		test.info().setTimeout(test.info().timeout + comic.panels.length * 1_000);
		const reached: string[] = [];
		const issues: string[] = [];
		// A panel with no image has "Draw" after it (#830).
		const expected =
			1 + comic.panels.length * 2 + comic.panels.filter(({ image }) => image === undefined).length;
		// Tab from before the canvas until every item on it was reached.
		await canvasCover(page).evaluate((el) => {
			const before = document.createElement('span');
			before.tabIndex = -1;
			el.before(before);
			before.focus();
			before.remove();
		});
		for (let presses = 0; presses < expected + 5 && reached.length < expected; presses++) {
			await page.keyboard.press('Tab');
			// Measured once the browser has scrolled the focused item into view and drawn it.
			await page.evaluate(
				() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
			);
			const state = await page.evaluate(() => {
				const el = document.activeElement;
				const canvas = el?.closest('[data-page]')?.parentElement ?? el?.parentElement;
				if (
					!(el instanceof HTMLElement) ||
					!canvas?.contains(el) ||
					!el.closest('[role="group"]')
				) {
					return null;
				}
				// In view: inside the window and inside the box that scrolls it, along both axes
				// (#797 sets the pages in rows), or, for one bigger than that, filling it.
				const box = el.getBoundingClientRect();
				const shown = { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth };
				for (let up = el.parentElement; up !== null; up = up.parentElement) {
					const { overflowX, overflowY } = getComputedStyle(up);
					if ([overflowX, overflowY].some((value) => value === 'auto' || value === 'scroll')) {
						const area = up.getBoundingClientRect();
						shown.top = Math.max(shown.top, area.top);
						shown.left = Math.max(shown.left, area.left);
						shown.bottom = Math.min(shown.bottom, area.bottom);
						shown.right = Math.min(shown.right, area.right);
					}
				}
				const seen = (from: number, to: number, start: number, end: number) =>
					Math.min(to, end) - Math.max(from, start) >= Math.min(to - from, end - start) - 1;
				const inView =
					seen(box.top, box.bottom, shown.top, shown.bottom) &&
					seen(box.left, box.right, shown.left, shown.right);
				const ring = getComputedStyle(el).outlineStyle !== 'none';
				// A panel's name is its first child, unseen; a page's settings button is named by
				// its label (#890).
				const name =
					el.getAttribute('aria-label') ?? (el.firstElementChild ?? el).textContent ?? '';
				return {
					name,
					inView: inView
						? true
						: `${Math.round(box.left)},${Math.round(box.top)} outside ${Math.round(shown.left)},${Math.round(shown.top)} to ${Math.round(shown.right)},${Math.round(shown.bottom)}`,
					ring,
				};
			});
			if (state === null) {
				continue;
			}
			reached.push(state.name);
			if (!state.inView || !state.ring) {
				issues.push(`${state.name}: inView ${state.inView}, ring ${state.ring}`);
			}
		}
		ctx.canvasWalk = { reached, issues };
	},
);

Then(
	'I reach the cover, then each page and its panels in reading order, each in view with a visible focus ring',
	async ({ page, ctx }) => {
		const comic = await storedComic(page, ctx.comicUrl!);
		const expected = [
			m.cover(),
			...comic.panels.flatMap(({ image }, at) => [
				m.pageSettings({ number: at + 1 }),
				m.panelNumber({ number: at + 1 }),
				...(image === undefined ? [m.drawPanelNoImage({ number: at + 1 })] : []),
			]),
		];
		expect(ctx.canvasWalk!.reached).toEqual(expected);
		expect(ctx.canvasWalk!.issues).toEqual([]);
	},
);

Then('pressing Enter on a panel selects it', async ({ page }) => {
	// The walk ends on the last panel's "Draw" when it has no image (#830): its panel is before it.
	if (await page.locator(':focus').evaluate((el) => el.tagName !== 'A')) {
		await page.keyboard.press('Shift+Tab');
	}
	const last = page.locator(':focus');
	const name = await last.evaluate((el) => el.firstElementChild?.textContent ?? '');
	await expect(last).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/panel\//);
	await expect(canvas(page).getByRole('link', { name, exact: true })).toHaveAttribute(
		'aria-current',
		'true',
	);
});

// REQ-796-6, REQ-796-7

When('I choose panel {int} in the Pages list', async ({ page, ctx }, number: number) => {
	if (!(await canvas(page).isVisible())) {
		await openWide(page, ctx.comicUrl!);
	}
	// Each panel in the Pages list has its link, Move and Add after it.
	const workspace = new WorkspacePage(page);
	await tabTo(page, workspace.panels.nth(number - 1), 40 + number * 4);
	// Records the canvas's offset every frame from here, so a glide shows as a run of frames
	// that each moved (REQ-797-5).
	await canvas(page).evaluate((box) => {
		const offsets: string[] = [];
		Object.assign(window, { canvasOffsets: offsets });
		const tick = () => {
			offsets.push(`${box.scrollLeft},${box.scrollTop}`);
			if (offsets.length < 120) {
				requestAnimationFrame(tick);
			}
		};
		requestAnimationFrame(tick);
	});
	// Records what its page's images do from here: whether blurred copies stood in for them,
	// and whether anything transitioned or animated on them (#902).
	await canvas(page).evaluate((box, at) => {
		const log = { sawCopy: false, animated: false };
		Object.assign(window, { smallCopyLog: log });
		const frame = () => box.querySelector(`[data-page="${at}"]`);
		log.sawCopy = frame()?.querySelector('img[data-small]') != null;
		const tick = (frames: number) => {
			const images = [...(frame()?.querySelectorAll('img') ?? [])];
			log.sawCopy ||= images.some((img) => img.hasAttribute('data-small'));
			log.animated ||= document
				.getAnimations()
				.some((each) => images.includes((each.effect as KeyframeEffect | null)?.target as never));
			if (frames < 120) {
				requestAnimationFrame(() => tick(frames + 1));
			}
		};
		requestAnimationFrame(() => tick(0));
	}, number);
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/panel\//);
	await expect(workspace.position(number)).toBeVisible();
});

Then('panel {int} is selected and in view on the canvas', async ({ page }, number: number) => {
	await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
	await expect(canvasPanel(page, number)).toBeInViewport();
});

// REQ-796-7: a long comic, made from a real one: exported, grown to 100 panels with images,
// and imported, as a user moves a comic between browsers.

Given(
	'I made a comic from the article {string} and generated images until it has {int} panels with images',
	async ({ page, ctx }, source: string, total: number) => {
		// Making the comic, and importing a hundred panels' images.
		test.info().setTimeout(test.info().timeout + 60_000);
		ctx.comicUrl = await createComicWithCover(page, ctx, { source });
		const file = await exportComicData(page, ctx.comicUrl);
		const json = file.json as unknown as {
			comic: Record<string, unknown> & { panels: Record<string, unknown>[]; cover: unknown };
		};
		const [first] = json.comic.panels;
		json.comic = {
			...json.comic,
			title: 'A long comic',
			pages: undefined,
			panels: Array.from({ length: total }, (_, at) => ({
				...first,
				id: randomUUID(),
				editorialTitle: `Panel ${at + 1}`,
				image: json.comic.cover,
			})),
		};
		ctx.importFile = jsonFile(json, 'long.json');
		await importFile(page, ctx);
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 60_000 });
		// The import is a comic of its own, under an id of its own.
		ctx.comicUrl = new URL(page.url()).pathname;
		expect((await storedComic(page, ctx.comicUrl)).panels).toHaveLength(total);
	},
);

/** Which pages' pictures have loaded, by page number. */
const loadedPages = (page: Page) =>
	canvas(page).evaluate((canvas) =>
		[...canvas.querySelectorAll('[data-page]')]
			.filter((frame) =>
				[...frame.querySelectorAll('img:not([data-small])')].some(
					(img) => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0,
				),
			)
			.map((frame) => Number(frame.getAttribute('data-page'))),
	);

Then('only the images of the pages in view and next to it have loaded', async ({ page }) => {
	await expect.poll(() => loadedPages(page)).toContain(1);
	const loaded = await loadedPages(page);
	// The pages in view and a quarter of the view around it: a few of the hundred, and none of
	// the rows far from it (#797 sets them in rows of 11).
	expect(loaded.length).toBeLessThan(25);
	expect(loaded.filter((number) => number > 50)).toEqual([]);
});

Then("its page's images load", async ({ page }) => {
	await expect.poll(() => loadedPages(page)).toContain(100);
});
