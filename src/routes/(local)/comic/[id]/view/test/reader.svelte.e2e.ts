import { analyzeSettled } from '../../../../../../tests/e2e/axe';
import { expect, test, type Page } from '@playwright/test';
import { luminance } from '../../../../../../tests/e2e/contrast';
import { pageColours } from './utils/pageColours';
import { ViewPage } from './utils/viewPage';
import { createViewableComic } from './utils/viewableComic';

async function expectNoAxeViolations(page: Page) {
	await page.waitForLoadState('networkidle');
	const { violations } = await analyzeSettled(page);
	expect(
		violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.target.join(' ')) })),
	).toEqual([]);
}

test.describe('the reader follows the colour scheme', { tag: ['@REQ-044', '@REQ-035'] }, () => {
	test('is dark in the dark scheme and light in the light one, and passes axe in both', async ({
		page,
	}) => {
		const comic = await createViewableComic(page);
		const view = new ViewPage(page, comic.id);
		for (const scheme of ['light', 'dark'] as const) {
			await page.emulateMedia({ colorScheme: scheme });
			await view.goto();
			const colours = await pageColours(page);
			expect(colours.colorScheme).toContain(scheme);
			const darker = luminance(colours.background) < luminance(colours.text);
			expect(darker).toBe(scheme === 'dark');
			await expectNoAxeViolations(page);
		}
	});
});
