// A panel that draws itself: pencils while its image is made, then ink, colour and a sound (#824).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { anyActivityCard } from '../../activityCard';
import { type Ctx, Then, When } from '../../bdd';
import { openPanel, startImage, stored } from '../../panelImages';
import { canvas, canvasPanel, canvasPicture, selectOnCanvas } from '../canvas';

const BACKDROPS = { 'speed lines': 'lines', dots: 'dots', light: 'lamp' } as const;

const pencils = (page: Page) => canvasPanel(page, 1).locator('[data-pencils]');
const effect = (page: Page) => canvas(page).locator('[data-inking], [data-sound]');

type Seen = { inked: string[]; sounds: { text: string; hidden: boolean }[]; at: number };

/** Records the ink and the sound effect as they are added and drawn: both are gone in seconds. */
const watchEffect = () => {
	const seen: Seen = { inked: [], sounds: [], at: 0 };
	Object.assign(window, { drawingEffect: seen });
	new MutationObserver((records) => {
		for (const node of records.flatMap(({ addedNodes }) => [...addedNodes])) {
			if (!(node instanceof HTMLElement)) {
				continue;
			}
			for (const each of [node, ...node.querySelectorAll<HTMLElement>('*')]) {
				if (getComputedStyle(each).display === 'none') {
					continue;
				}
				if (each.dataset.inking !== undefined) {
					seen.inked.push(...each.getAnimations({ subtree: true }).map(nameOf));
				}
				if (each.dataset.sound !== undefined) {
					seen.sounds.push({
						text: each.textContent ?? '',
						hidden: each.closest('[aria-hidden="true"]') !== null,
					});
				}
			}
		}
	}).observe(document, { childList: true, subtree: true });

	function nameOf(animation: Animation) {
		return animation instanceof CSSAnimation ? animation.animationName : '';
	}
};

const seenEffect = (page: Page) =>
	page.evaluate(() => (window as unknown as { drawingEffect: Seen }).drawingEffect);

/** Starts panel 1's image with the effect being watched, and holds the AI's answer. */
async function startWatched(page: Page, ctx: Ctx) {
	await openPanel(page, ctx, 1);
	await page.evaluate(watchEffect);
	await startImage(page, ctx, { hold: true });
	await expect(pencils(page)).toBeVisible();
}

/** Panel 1 on the canvas shows its picture, with nothing over it. */
async function expectFinished(page: Page) {
	await expect(pencils(page)).toHaveCount(0);
	await expect(effect(page)).toHaveCount(0);
	await expect(canvasPicture(page, 1)).toBeVisible();
}

// REQ-824-1, REQ-824-5

Then(
	/^panel 1 shows a pencil sketch over (?:moving (speed lines|dots|light)|a still background), with "Drawing" and the time on it$/,
	async ({ page }, backdrop: keyof typeof BACKDROPS | null) => {
		const frame = canvasPanel(page, 1).locator('xpath=..');
		await expect(frame.getByText(m.drawingNow(), { exact: true })).toBeVisible();
		await expect(frame.getByText(/^\d+:\d\d$/)).toBeVisible();
		if (backdrop) {
			await expect(pencils(page)).toHaveAttribute('data-pencils', BACKDROPS[backdrop]);
		}
		await expect(pencils(page)).toBeVisible();
		const moving = await pencils(page).evaluate(
			(el) =>
				el.getAnimations({ subtree: true }).filter(({ playState }) => playState === 'running')
					.length,
		);
		expect(moving > 0).toBe(Boolean(backdrop));
	},
);

// REQ-824-2

When('I draw panel 1', async ({ page, ctx }) => {
	await startWatched(page, ctx);
	ctx.requests?.finish();
});

Then(
	"its new image is inked and then coloured, and lands with {string}, which screen readers don't hear",
	async ({ page }, sound: string) => {
		await expect
			.poll(async () => (await seenEffect(page)).sounds)
			.toEqual([{ text: sound, hidden: true }]);
		// The pencils and the ink are wiped away, one after the other.
		const { inked } = await seenEffect(page);
		expect(inked.filter((name) => name.includes('wipe'))).toHaveLength(2);
	},
);

Then('after a moment only the finished image is left', async ({ page }) => {
	await expectFinished(page);
});

// REQ-824-3, REQ-824-5

When('I draw panel 1 and select panel 2 as soon as the new image lands', async ({ page, ctx }) => {
	await startWatched(page, ctx);
	// Held still, so choosing panel 2 is what ends the effect, not its own end.
	await page.clock.install();
	const now = await page.evaluate(() => performance.timeOrigin + performance.now());
	await page.clock.pauseAt(now + 1000);
	ctx.requests?.finish();
	await expect(effect(page)).toHaveCount(2);
	await selectOnCanvas(page, 2);
});

Then('panel 1 shows its finished image at once, with no sound effect', async ({ page }) => {
	await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
	await expect(canvas(page).locator('[data-sound]:visible')).toHaveCount(0);
	await expect(canvas(page).locator('[data-inking]:visible')).toHaveCount(0);
	await expect(pencils(page).filter({ visible: true })).toHaveCount(0);
	await expect(canvasPicture(page, 1)).toBeVisible();
});

// REQ-824-4

Then('panel 1 shows its old image, and nothing was inked', async ({ page, ctx }) => {
	await expectFinished(page);
	expect((await stored(page, ctx)).panels[0]).toEqual(ctx.panelBefore);
});
