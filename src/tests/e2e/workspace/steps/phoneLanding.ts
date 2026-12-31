// A panel that lands tilts, grows and says "Snap!": on a phone none of it may widen the page (#1110).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { createComicWithCover } from '../../coveredComic';
import { ARTICLE } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { pickMenuItem } from '../../pageLayouts';
import { WorkspacePage } from '../pages/workspacePage';
import { panelSheet } from '../phone';
import { focusWithin } from '../tabs';

/** How long the landing is watched: its effect lasts under a second (#829). */
const WATCH_MS = 1500;

/** Starts noting the widest the page gets, every frame, until the time is up. */
const watchWidth = (ms: number) => {
	const seen = { widest: 0, screen: 0, frames: 0 };
	Object.assign(window, { widthSeen: seen });
	const start = performance.now();
	const frame = () => {
		seen.widest = Math.max(seen.widest, document.documentElement.scrollWidth);
		seen.screen = document.documentElement.clientWidth;
		seen.frames += 1;
		if (performance.now() - start < ms) {
			requestAnimationFrame(frame);
		}
	};
	requestAnimationFrame(frame);
};

const seenWidth = (page: Page) =>
	page.evaluate(
		() =>
			(window as unknown as { widthSeen: { widest: number; screen: number; frames: number } })
				.widthSeen,
	);

Given('I am editing a comic on a {int} px wide screen', async ({ page, ctx }, width: number) => {
	// The effect is switched off by reduced motion, so it needs motion on.
	await page.emulateMedia({ reducedMotion: 'no-preference' });
	await createComicWithCover(page, ctx, { source: ARTICLE });
	await page.setViewportSize({ width, height: 844 });
	await gotoHydrated(page, ctx.comicUrl!);
	const workspace = new WorkspacePage(page);
	await workspace.openPanel(2);
	await focusWithin(panelSheet(page));
});

When('I move panel {int} to place {int}', async ({ page }, panel: number, place: number) => {
	await page.evaluate(watchWidth, WATCH_MS);
	await pickMenuItem(
		page,
		panelSheet(page).getByRole('button', { name: m.movePanelTo({ number: panel }), exact: true }),
		m.placeInOrder({ number: place }),
	);
	await expect(page.getByText(m.snapped(), { exact: true })).toBeVisible();
});

Then('the page is never wider than the screen while the panel lands', async ({ page }) => {
	// Every frame of the landing has been seen, and "Snap!" is gone again.
	await expect(page.getByText(m.snapped(), { exact: true })).toHaveCount(0);
	await expect.poll(async () => (await seenWidth(page)).frames).toBeGreaterThan(30);
	const { widest, screen } = await seenWidth(page);
	expect(widest).toBeLessThanOrEqual(screen);
});
