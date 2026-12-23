// A dragged panel is a loose sheet: it lifts, leans and lands with "Snap!" (#829).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { was } from '../../pageLayouts';
import { stored } from '../../panelImages';
import { dragOver, drop } from '../../pointer';
import { canvas, canvasPanel } from '../canvas';
import { changingPages, ready } from './canvasMoves';

const dragged = (page: Page) => canvas(page).locator('[data-dragged]');
const snaps = (page: Page) => canvas(page).getByText(m.snapped(), { exact: true });
const linkOf = (page: Page, panelId: string) =>
	canvas(page).locator(`a[href$="/panel/${panelId}"]`);

/** How far `locator` leans, in degrees, from what its styles resolve to. */
const leanOf = (locator: Locator) =>
	locator.evaluate((element) => {
		const { rotate } = getComputedStyle(element);
		return rotate === 'none' ? 0 : Number.parseFloat(rotate);
	});

/** Where the pointer was last put, as the page heard it. */
const pointerOf = (page: Page) =>
	page.evaluate(() => (window as unknown as { pointerAt: { x: number; y: number } }).pointerAt);

/** Has the page keep where the pointer is, since Playwright doesn't say. */
const hearPointer = (page: Page) =>
	page.evaluate(() => {
		document.addEventListener('pointermove', ({ clientX, clientY }) =>
			Object.assign(window, { pointerAt: { x: clientX, y: clientY } }),
		);
	});

/** Sweeps the pointer sideways and back, fast, and says how far the dragged panel leant at most. */
async function sweep(page: Page) {
	const from = await pointerOf(page);
	let most = 0;
	for (const dx of [30, 60, 90, 60, 30, 0]) {
		await page.mouse.move(from.x + dx, from.y);
		most = Math.max(most, Math.abs(await leanOf(dragged(page))));
	}
	return most;
}

/** Records every "Snap!" that is added: whether a screen reader would hear it, and whose it is. */
const watchLandings = (word: string) => {
	if ('landings' in window) {
		return;
	}
	const landings: { hidden: boolean; shown: boolean; href: string | null }[] = [];
	Object.assign(window, { landings });
	const seen = new WeakSet<Node>();
	new MutationObserver((records) => {
		const added = records
			.flatMap((record) => [...record.addedNodes])
			.filter((node) => node instanceof HTMLElement)
			.flatMap((node) => [node, ...node.querySelectorAll<HTMLElement>('*')]);
		for (const node of added) {
			// One batch may name a node twice: added itself, and inside a parent added before it.
			if (node.children.length === 0 && node.textContent === word && !seen.has(node)) {
				seen.add(node);
				landings.push({
					hidden: node.closest('[aria-hidden="true"]') !== null,
					shown: getComputedStyle(node).display !== 'none',
					href: node.parentElement?.querySelector('a')?.getAttribute('href') ?? null,
				});
			}
		}
	}).observe(document, { childList: true, subtree: true });
};

Given('I watch how panels land on the canvas', async ({ page }) => {
	// On this page, and on the next one a step opens.
	await page.addInitScript(watchLandings, m.snapped());
	await page.evaluate(watchLandings, m.snapped());
});

const landings = (page: Page) =>
	page.evaluate(
		() =>
			(window as unknown as { landings?: { hidden: boolean; shown: boolean; href: string }[] })
				.landings ?? [],
	);

// REQ-829-1

Then('the panel I drag is under the pointer, lifted with a shadow', async ({ page }) => {
	await hearPointer(page);
	// One more move, so the page says where the pointer is.
	const box = await dragged(page).boundingBox();
	await page.mouse.move(box!.x + box!.width / 2 + 2, box!.y + box!.height / 2);
	await expect(dragged(page)).toHaveCount(1);
	await expect(async () => {
		const at = await pointerOf(page);
		const own = (await dragged(page).boundingBox())!;
		expect(at.x).toBeGreaterThan(own.x);
		expect(at.x).toBeLessThan(own.x + own.width);
		expect(at.y).toBeGreaterThan(own.y);
		expect(at.y).toBeLessThan(own.y + own.height);
	}).toPass();
	expect(await dragged(page).evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe(
		'none',
	);
	// The place under it still hears the pointer.
	expect(await dragged(page).evaluate((element) => getComputedStyle(element).pointerEvents)).toBe(
		'none',
	);
});

// REQ-829-2, REQ-829-6

Then('the panel I drag leans while the pointer moves sideways', async ({ page }) => {
	await hearPointer(page);
	const box = await dragged(page).boundingBox();
	await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
	await expect(async () => expect(await sweep(page)).toBeGreaterThan(0)).toPass();
});

Then('it hangs straight once the pointer rests', async ({ page }) => {
	await expect.poll(() => leanOf(dragged(page))).toBe(0);
});

Then("it doesn't lean while the pointer moves sideways", async ({ page }) => {
	expect(await sweep(page)).toBe(0);
});

// REQ-829-3, REQ-829-5

Then(
	"the panel that was {int} landed with {string}, which screen readers don't hear",
	async ({ page, ctx }, panel: number, word: string) => {
		expect(word).toBe(m.snapped());
		await expect
			.poll(() => landings(page))
			.toEqual([{ hidden: true, shown: true, href: expect.stringMatching(`${was(ctx, panel)}$`) }]);
		// It has landed: nothing holds it loose.
		const frame = linkOf(page, was(ctx, panel)).locator('..');
		await expect(frame).not.toHaveAttribute('data-dragged');
		expect(await frame.evaluate((element) => element.style.getPropertyValue('--drag-x'))).toBe('');
	},
);

Then('{string} is gone after a moment', async ({ page }, word: string) => {
	expect(word).toBe(m.snapped());
	await expect(snaps(page)).toHaveCount(0);
});

// REQ-829-4

When(
	'I drag panel {int} on the canvas over panel {int} and let go outside every place',
	async ({ page, ctx }, panel: number, over: number) => {
		await ready(page, ctx);
		ctx.dragBefore = {
			pages: JSON.stringify((await stored(page, ctx)).pages ?? null),
		};
		await dragOver(page, canvasPanel(page, panel), canvasPanel(page, over));
		// Off the canvas, over the left side panel.
		const box = (await canvas(page).boundingBox())!;
		await page.mouse.move(box.x / 2, box.y + box.height / 2, { steps: 6 });
		await drop(page);
	},
);

Then(
	'panel {int} is back where it was, straight, and the comic is as it was',
	async ({ page, ctx }, panel: number) => {
		await expect(dragged(page)).toHaveCount(0);
		// Nothing moves it any more: it sits in its own slot.
		const frame = canvasPanel(page, panel).locator('..');
		await expect
			.poll(() => frame.evaluate((element) => getComputedStyle(element).translate))
			.toMatch(/^(none|0px)$/);
		expect(await frame.evaluate((element) => element.style.getPropertyValue('--drag-x'))).toBe('');
		expect(await leanOf(canvasPanel(page, panel).locator('..'))).toBe(0);
		expect(JSON.stringify((await stored(page, ctx)).pages ?? null)).toBe(ctx.dragBefore?.pages);
	},
);

Then('no panel landed with {string}', async ({ page }, word: string) => {
	expect(word).toBe(m.snapped());
	await expect(dragged(page)).toHaveCount(0);
	expect((await landings(page)).filter(({ shown }) => shown)).toEqual([]);
});

// REQ-829-6

When('I drop it', async ({ page, ctx }) => {
	await changingPages(page, ctx, () => drop(page));
});
