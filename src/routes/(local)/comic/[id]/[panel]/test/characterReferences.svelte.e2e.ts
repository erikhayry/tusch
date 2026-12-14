import { analyzeSettled } from '../../../../../../tests/e2e/axe';
import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../tests/e2e/storage';
import {
	chooseReference,
	cropBytes,
	createComicWithImageOnFirstPanel,
	gotoPanel,
	referenceOption,
	submitAndCaptureBody,
} from './utils/characterReferences';

const addImage = (page: Page) => page.getByRole('button', { name: m.addImage() });

test.describe('character references on the panel image form', () => {
	test(
		'leaves the panel, files and metadata unchanged when generation fails',
		{ tag: ['@REQ-025'] },
		async ({ page }) => {
			const { comicId, b, shared, imagesOfA } = await createComicWithImageOnFirstPanel(page);
			const chosen = imagesOfA.find(({ id }) => shared.images.some((image) => image.id === id));
			if (!chosen) {
				throw new Error('mock comic needs a crop of the shared speaker');
			}
			const bytes = await cropBytes(page, chosen);
			await gotoPanel(page, comicId, b.id);
			const metadata = await storedComic(page, comicId);
			const files = await storedFiles(page);

			await chooseReference(page, shared.name, 1);
			await typeInto(
				page,
				page.getByRole('textbox', { name: m.instructions() }),
				'mock-error:upstream',
			);
			const body = await submitAndCaptureBody(page, addImage(page));

			expect(body).toContain(bytes.full);
			await expect(
				page.getByRole('dialog', { name: m.generationFailedImageTitle() }),
			).toBeVisible();
			expect(await storedComic(page, comicId)).toEqual(metadata);
			await activate(page, page.getByRole('button', { name: m.closeDialog(), exact: true }));
			expect(await storedFiles(page)).toEqual(files);
			await expect(addImage(page)).toBeVisible();
		},
	);

	for (const colorScheme of ['light', 'dark'] as const) {
		test(
			`the picker has no axe violations in the ${colorScheme} colour scheme`,
			{ tag: ['@REQ-035'] },
			async ({ page }) => {
				await page.emulateMedia({ colorScheme });
				const { comicId, b, shared } = await createComicWithImageOnFirstPanel(page);
				await gotoPanel(page, comicId, b.id);
				await expect(referenceOption(page, shared.name, 1)).toBeVisible();

				const { violations } = await analyzeSettled(page);

				expect(
					violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((n) => n.target) })),
				).toEqual([]);
			},
		);
	}

	test.describe('at 320 px', { tag: ['@REQ-040'] }, () => {
		test.use({ viewport: { width: 320, height: 640 } });

		test('the picker does not scroll horizontally', async ({ page }) => {
			const { comicId, b, shared } = await createComicWithImageOnFirstPanel(page);
			await gotoPanel(page, comicId, b.id);
			await expect(referenceOption(page, shared.name, 1)).toBeVisible();

			const { scrollWidth, clientWidth } = await page.evaluate(() => ({
				scrollWidth: document.documentElement.scrollWidth,
				clientWidth: document.documentElement.clientWidth,
			}));

			expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
		});
	});
});
