import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { errorRegion } from '../../../../../tests/e2e/aiFailures';
import { deleteCover } from '../../../../../tests/e2e/cover';
import { gotoHydrated } from '../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../tests/e2e/keyboard';
import { storedComics } from '../../../../../tests/e2e/storage';
import { CreatePage } from './utils/createPage';
import { addPanelThroughPopup } from '../../../../../tests/e2e/addPanel';

const URL_SOURCE = 'https://example.com/article';
const INSTRUCTIONS = 'Make it funny and focus on the second half';
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const MARKER = 'mock-error:upstream';

/** A URL-only comic made through the UI, with or without instructions; returns its ids. */
async function createComic(page: Page, instructions?: string) {
	const createPage = await new CreatePage(page).goto();
	await createPage.fillUrl(URL_SOURCE);
	if (instructions !== undefined) {
		await createPage.typeInstructions(instructions);
	}
	await createPage.submit();
	await expect(page).toHaveURL(COMIC_URL);
	const id = page.url().split('/').at(-1) ?? '';
	const comic = (await storedComics(page)).find((stored) => stored.id === id) as {
		panels: { id: string }[];
	};
	return { id, panelId: comic.panels[0].id };
}

/** Put a failing marker in the stored instructions (or add them), so later prompts fail. */
async function markInstructions(page: Page, id: string) {
	await page.evaluate(
		({ comicId, marker }) => {
			const db = JSON.parse(localStorage.getItem('comics_db') ?? '{}');
			for (const comic of db.comics) {
				if (comic.id === comicId) {
					comic.instructions = `${comic.instructions ?? ''} ${marker}`.trim();
				}
			}
			localStorage.setItem('comics_db', JSON.stringify(db));
		},
		{ comicId: id, marker: MARKER },
	);
}

test(
	'the Instructions field sits after the story and before the panel count',
	{
		tag: '@REQ-372-1',
	},
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();

		await expect(createPage.instructionsInput).toBeVisible();
		await expect(createPage.instructionsInput).not.toHaveAttribute('required', '');
		const story = await createPage.storyInput.boundingBox();
		const instructions = await createPage.instructionsInput.boundingBox();
		const panelCount = await createPage.panelCountInput.boundingBox();
		expect(story && instructions && instructions.y > story.y).toBe(true);
		expect(instructions && panelCount && panelCount.y > instructions.y).toBe(true);
	},
);

test(
	'the Instructions counter reads "<n> of 500" and follows the text',
	{
		tag: '@REQ-372-1',
	},
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		await expect(createPage.instructionsCount).toHaveText('0 of 500');

		await createPage.typeInstructions('hello');
		await expect(createPage.instructionsCount).toHaveText('5 of 500');
		await page.keyboard.type('!!');
		await expect(createPage.instructionsCount).toHaveText('7 of 500');
	},
);

test.describe('the length of the instructions', { tag: '@REQ-372-2' }, () => {
	test('501 characters show a field error and send no generation request', async ({ page }) => {
		const requests: string[] = [];
		page.on('request', (request) => {
			if (request.method() === 'POST' && request.url().includes('?/')) {
				requests.push(request.url());
			}
		});
		const createPage = await new CreatePage(page).goto();
		await createPage.fillUrl(URL_SOURCE);
		await createPage.typeInstructions('x'.repeat(501));
		await createPage.submitToServer();

		const message = m.createComicInstructionsTooLong({ max: 500 });
		await expect(page.getByText(message, { exact: true })).toBeVisible();
		await expect(createPage.instructionsInput).toHaveAttribute('aria-invalid', 'true');
		await expect(createPage.instructionsInput).toHaveAccessibleDescription(
			new RegExp(message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
		);
		await expect(page).toHaveURL(/\/comic\/create$/);
		expect(requests).toEqual([]);
	});

	test('500 characters are accepted and stored', async ({ page }) => {
		const { id } = await createComic(page, 'y'.repeat(500));
		const stored = (await storedComics(page)).find((comic) => comic.id === id);

		expect(stored?.instructions).toBe('y'.repeat(500));
	});

	for (const [name, text] of [
		['empty', ''],
		['whitespace only', '   \n  '],
	] as const) {
		test(`${name} instructions create a comic with none`, async ({ page }) => {
			const { id } = await createComic(page, text);
			const stored = (await storedComics(page)).find((comic) => comic.id === id);

			expect(stored?.instructions ?? null).toBeNull();
		});
	}
});

test.describe('the instructions reach every generation', { tag: '@REQ-372-3' }, () => {
	test('are stored trimmed on the comic, which still parses', async ({ page }) => {
		const { id } = await createComic(page, `  ${INSTRUCTIONS}  `);
		const stored = (await storedComics(page)).find((comic) => comic.id === id);

		expect(stored?.instructions).toBe(INSTRUCTIONS);
	});

	test('a marker in them reaches the create comic prompt', async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		await createPage.fillUrl(URL_SOURCE);
		await createPage.typeInstructions(`Be funny ${MARKER}`);
		await createPage.submit();

		await expect(errorRegion(page)).toBeVisible();
		await expect(page).toHaveURL(/\/comic\/create$/);
	});

	test('a later panel image, insert panel and cover use the stored instructions', async ({
		page,
	}) => {
		const { id, panelId } = await createComic(page, INSTRUCTIONS);
		// Saving a cover writes the whole snapshot, so the made cover must land before the edit below.
		await expect(page.getByRole('button', { name: m.deleteCover(), exact: true })).toBeVisible();
		await markInstructions(page, id);

		await gotoHydrated(page, `/comic/${id}/${panelId}`);
		await activate(page, page.getByRole('button', { name: m.addImage() }));
		await expect(errorRegion(page)).toBeVisible();

		await gotoHydrated(page, `/comic/${id}/${panelId}`);
		const panels = page.getByRole('list', { name: m.panels() }).getByRole('listitem');
		const before = await panels.count();
		await addPanelThroughPopup(
			page,
			page.getByRole('button', { name: m.addPanelBefore({ number: 1 }) }),
		);
		await expect(errorRegion(page)).toBeVisible();
		await expect(panels).toHaveCount(before);

		await gotoHydrated(page, `/comic/${id}`);
		await deleteCover(page);
		await activate(page, page.getByRole('button', { name: m.addCover(), exact: true }));
		await expect(errorRegion(page)).toBeVisible();
	});

	test('a comic without instructions generates as before', async ({ page }) => {
		const { id, panelId } = await createComic(page);

		await gotoHydrated(page, `/comic/${id}/${panelId}`);
		await activate(page, page.getByRole('button', { name: m.addImage() }));
		await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
		await expect(errorRegion(page)).toBeHidden();
	});
});

test.describe('Comic settings', { tag: '@REQ-372-4' }, () => {
	const term = (page: Page) => page.locator('dt', { hasText: m.comicSettingsInstructions() });

	test('show the instructions read-only under an Instructions term', async ({ page }) => {
		await createComic(page, INSTRUCTIONS);

		await expect(term(page)).toBeVisible();
		await expect(term(page).locator('+ dd')).toHaveText(INSTRUCTIONS);
		await expect(
			page.getByRole('textbox', { name: m.createComicInstructionsLabel(), exact: true }),
		).toHaveCount(0);
	});

	test('show no Instructions term for a comic without them', async ({ page }) => {
		await createComic(page);

		await expect(page.getByRole('heading', { name: m.comicSettings(), exact: true })).toBeVisible();
		await expect(term(page)).toHaveCount(0);
	});
});
