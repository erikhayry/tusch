// The bottom bar of the editor on a phone, and the toast above it (#1005).
import { expect } from '@playwright/test';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { boxOf, PORTRAIT as PHONE } from '../../reader/pages/readerPage';
import { WorkspacePage } from '../pages/workspacePage';
import { bottomBar } from '../toolbar';

Then('"Panels", "Cast" and "Add panel" in the bottom bar take one line each', async ({ page }) => {
	const buttons = bottomBar(page).getByRole('button');
	await expect(buttons).toHaveCount(3);
	const lines = await buttons.evaluateAll((all) =>
		all.map((button) => {
			const text = document.createRange();
			text.selectNodeContents(button);
			// One top per line of text; the icon has no text of its own.
			return new Set(
				[...text.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.bottom / 8)),
			).size;
		}),
	);
	expect(lines).toEqual([1, 1, 1]);
});

When('I redraw panel 1 on a phone', async ({ page, ctx }) => {
	await page.setViewportSize(PHONE);
	await gotoHydrated(page, ctx.comicUrl!);
	const workspace = new WorkspacePage(page);
	await workspace.openPanel(1);
	await workspace.makeImage();
});

Then(
	'the toast {string} shows and the whole bottom bar is free',
	async ({ page }, title: string) => {
		const toast = new WorkspacePage(page).toasts.filter({ hasText: title });
		await expect(toast).toBeVisible();
		await expect(async () => {
			const [above, bar] = [await boxOf(toast), await boxOf(bottomBar(page))];
			expect(above.y + above.height).toBeLessThanOrEqual(bar.y);
		}).toPass();
	},
);
