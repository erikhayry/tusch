import { expect, test } from '@playwright/test';
import { boxOf } from './utils/boxes';
import { placeholderFrames } from './utils/placeholderFrames';
import { ViewPage } from './utils/viewPage';
import { createViewableComic, removeStoredFile } from './utils/viewableComic';

test.describe('viewer edge cases', () => {
	test(
		'a cover and a panel image whose files are missing show the placeholder',
		{ tag: '@REQ-036' },
		async ({ page }) => {
			const comic = await createViewableComic(page);
			// A cover has two variants (REQ-280-2): both files are missing, so the cover shows the placeholder.
			const coverSrcs = [comic.cover?.landscape?.src, comic.cover?.portrait?.src];
			const panelSrc = comic.panels[0].image?.portrait?.src;
			expect(coverSrcs.every(Boolean)).toBe(true);
			expect(panelSrc).toBeTruthy();
			for (const coverSrc of coverSrcs) {
				await removeStoredFile(page, String(coverSrc));
			}
			await removeStoredFile(page, String(panelSrc));

			const view = await new ViewPage(page, comic.id).goto();

			await expect(view.images).toHaveCount(2);
			for (const image of await view.images.all()) {
				await expect(image).toHaveAttribute('src', '/missing-image.svg');
			}
			// A missing file is not a missing image: no coloured frame replaces the placeholder.
			const main = await boxOf(view.main);
			expect(await placeholderFrames(view.panelSection(1), main.width * 0.9)).toEqual([]);
		},
	);
});
