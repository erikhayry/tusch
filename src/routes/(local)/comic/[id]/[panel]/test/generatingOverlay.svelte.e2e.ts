import { analyzeSettled } from '../../../../../../tests/e2e/axe';
import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import {
	generatingDialog,
	holdImageRequestsForever,
} from '../../../../../../tests/e2e/generatingOverlay';
import { comicWithImage } from '../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../tests/e2e/keyboard';

for (const colorScheme of ['light', 'dark'] as const) {
	test(
		`axe finds no violations with the dialog open in the ${colorScheme} scheme`,
		{ tag: '@REQ-035' },
		async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await comicWithImage(page, 'both');
			await holdImageRequestsForever(page);
			await activate(page, page.getByRole('button', { name: m.generateNewImage(), exact: true }));
			await expect(generatingDialog(page)).toBeVisible();

			const { violations } = await analyzeSettled(page);

			expect(
				violations.map(({ id, impact, nodes }) => ({
					id,
					impact,
					nodes: nodes.map((node) => node.target.join(' ')),
				})),
			).toEqual([]);
		},
	);
}
