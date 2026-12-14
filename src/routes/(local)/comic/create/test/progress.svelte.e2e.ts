import { analyzeSettled } from '../../../../../tests/e2e/axe';
import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { CreatePage } from './utils/createPage';

const CREATE_COMIC_REQUEST = /\?\/create-comic/;
const ARTICLE = 'https://example.com/article';

const dialog = (page: Page) => page.getByRole('dialog', { name: m.creatingComicTitle() });

/** Hold create comic requests for good; only an abort from the browser ends them. */
async function holdForever(page: Page): Promise<string[]> {
	const aborted: string[] = [];
	page.on('requestfailed', (request) => {
		if (CREATE_COMIC_REQUEST.test(request.url())) {
			aborted.push(request.failure()?.errorText ?? 'failed');
		}
	});
	await page.route(CREATE_COMIC_REQUEST, () => new Promise<void>(() => {}));
	return aborted;
}

async function openDialog(page: Page, url = ARTICLE) {
	const createPage = await new CreatePage(page).goto();
	await createPage.fillUrl(url);
	await createPage.submit();
	await expect(dialog(page)).toBeVisible();
	return createPage;
}

test(
	'the open dialog passes axe and fits 320 px',
	{ tag: ['@REQ-035', '@REQ-040'] },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await holdForever(page);
		await openDialog(page);

		const { violations } = await analyzeSettled(page);
		expect(
			violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((n) => n.target.join(' ')) })),
		).toEqual([]);
		const { scrollWidth, clientWidth } = await page.evaluate(() => ({
			scrollWidth: document.documentElement.scrollWidth,
			clientWidth: document.documentElement.clientWidth,
		}));
		expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
	},
);
