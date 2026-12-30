// The cover's removal confirmation on a phone, where Cover and settings is a modal sheet (#1068).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { coverOf } from '../../covers';
import { gotoHydrated } from '../../gotoHydrated';
import { activate } from '../../keyboard';
import { WorkspacePage } from '../../workspace/pages/workspacePage';

When(
	/^I open Cover and settings at 480 by 1100 px, press "Redraw" and then "Remove image"( and confirm)?$/,
	async ({ page, ctx }, confirm: string | undefined) => {
		await page.setViewportSize({ width: 480, height: 1100 });
		const workspace = new WorkspacePage(page);
		await gotoHydrated(page, ctx.comicUrl!);
		await workspace.openDetails();
		await activate(page, workspace.details.getByRole('button', { name: m.redraw(), exact: true }));
		await activate(page, workspace.removeImage);
		if (confirm) {
			await activate(
				page,
				workspace.removeDialog.getByRole('button', { name: m.removeImage(), exact: true }),
			);
		}
	},
);

Then(
	'a dialog asks {string} with {string} and {string}, both fully visible and usable',
	async ({ page }, question: string, cancel: string, confirm: string) => {
		const dialog = new WorkspacePage(page).removeDialog;
		await expect(dialog).toBeVisible();
		await expect(dialog).toHaveAccessibleName(question);
		const view = page.viewportSize() as NonNullable<ReturnType<typeof page.viewportSize>>;
		for (const name of [cancel, confirm]) {
			const button = dialog.getByRole('button', { name, exact: true });
			await expect(button).toBeVisible();
			const box = await button.boundingBox();
			expect(box).not.toBeNull();
			expect(box!.x).toBeGreaterThanOrEqual(0);
			expect(box!.y).toBeGreaterThanOrEqual(0);
			expect(box!.x + box!.width).toBeLessThanOrEqual(view.width);
			expect(box!.y + box!.height).toBeLessThanOrEqual(view.height);
			// Usable: the button itself, not something over it, takes a press at its middle.
			const hit = await button.evaluate((el) => {
				const r = el.getBoundingClientRect();
				const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
				return top !== null && el.contains(top);
			});
			expect(hit, `"${name}" is covered`).toBe(true);
		}
	},
);

Then('the cover has no image', async ({ page, ctx }) => {
	await expect.poll(() => coverOf(page, ctx)).toBeUndefined();
});
