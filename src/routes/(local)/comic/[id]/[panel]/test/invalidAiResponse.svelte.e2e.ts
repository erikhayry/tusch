import { analyzeSettled } from '../../../../../../tests/e2e/axe';
import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import {
	expectFriendlyAiError,
	NO_IMAGE,
	openDetails,
	submitWithInstructions,
} from '../../../../../../tests/e2e/aiFailures';
import { createComicAtFirstPanel } from '../../../../../../tests/e2e/createdComic';

const addImage = (page: Page) => page.getByRole('button', { name: m.addImage() });

test.describe('when every response has no image', () => {
	test(
		'hides the technical message until "Show details" is opened',
		{ tag: '@REQ-035' },
		async ({ page }) => {
			await createComicAtFirstPanel(page);
			await submitWithInstructions(page, addImage(page), NO_IMAGE);
			await expectFriendlyAiError(page, m.aiNoImage());

			await openDetails(page);

			const { violations } = await analyzeSettled(page);
			expect(
				violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((n) => n.target) })),
			).toEqual([]);
		},
	);
});
