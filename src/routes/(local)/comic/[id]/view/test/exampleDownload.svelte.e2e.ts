import { expect, test } from '@playwright/test';
import { EXAMPLE_KEPT, seedComics } from '../../../../../../tests/e2e/examples';
import { downloadComic, loadedImageCount, openOffline } from './utils/downloadedComic';
import { ViewPage } from './utils/viewPage';

/**
 * REQ-88-2's "bundled example images too": only a stored example from an earlier visit has
 * images in static/ rather than OPFS (the app no longer seeds it, #326).
 */
test(
	'embeds the bundled images of an example comic',
	{ tag: ['@REQ-88-2'] },
	async ({ page, browser }) => {
		await seedComics(page, [EXAMPLE_KEPT]);
		const view = await new ViewPage(page, EXAMPLE_KEPT.id).goto();
		const viewerImages = await view.images.count();
		expect(viewerImages).toBeGreaterThan(0);

		const { html } = await downloadComic(view);

		const offline = await openOffline(browser, html);
		expect(await loadedImageCount(offline)).toBe(viewerImages);
		const sources = await offline
			.locator('img')
			.evaluateAll((images) => images.map((image) => (image as HTMLImageElement).currentSrc));
		expect(sources.every((src) => src.startsWith('data:'))).toBe(true);
	},
);
