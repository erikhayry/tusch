import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { createComic } from '../../../../../tests/e2e/createdComic';
import { activate } from '../../../../../tests/e2e/keyboard';
import { pageGroup } from '../../../../../tests/e2e/pages';
import { storedFileSizes } from '../../../../../tests/e2e/storage';

const MAX_IMAGE_BYTES = 100 * 1024;

test(
	'a created comic gets small mock cover and panel images and still gets character crops',
	{ tag: ['@REQ-006'] },
	async ({ page }) => {
		// "Portrait and landscape", so the cover has both variants (REQ-416-2).
		await createComic(page, 'https://example.com/a', { imageFormat: 'both' });
		// The generated cover is stored with both variants, so each one has its own remove button.
		await expect(
			page.getByRole('button', { name: m.removeLandscapeCover(), exact: true }),
		).toBeVisible();

		await activate(page, pageGroup(page, 1).getByRole('link').first());
		await activate(page, page.getByRole('button', { name: m.addImage() }));
		await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
		// Crops of the comic's own characters sit next to the dialogue.
		await expect(
			page.getByRole('list', { name: m.dialogues() }).getByRole('img').first(),
		).toBeVisible();

		await expect.poll(async () => (await storedFileSizes(page)).length).toBeGreaterThanOrEqual(2);
		const sizes = await storedFileSizes(page);
		for (const size of sizes) {
			expect(size).toBeGreaterThan(0);
			expect(size).toBeLessThan(MAX_IMAGE_BYTES);
		}
	},
);
