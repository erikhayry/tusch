import AxeBuilder from '@axe-core/playwright';
import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Page } from '@playwright/test';
import { holdRequest } from '../../../../../tests/e2e/holdRequest';
import { CreatePage } from './utils/createPage';
import { activate } from '../../../../../tests/e2e/keyboard';

const CREATE_COMIC_REQUEST = /\?\/create-comic/;
const ARTICLE = 'https://example.com/article';
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

const dialog = (page: Page) => page.getByRole('dialog', { name: m.creatingComicTitle() });
const cancel = (page: Page) => page.getByRole('button', { name: m.cancelGeneration() });
const timer = (page: Page) => dialog(page).getByRole('timer');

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
	'submitting opens the dialog instead of the global loader',
	{ tag: ['@REQ-375-1', '@REQ-041', '@REQ-042'] },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const release = await holdRequest(page, CREATE_COMIC_REQUEST);
		await createPage.fillUrl(ARTICLE);
		await createPage.submit();

		const modal = dialog(page);
		await expect(modal).toBeVisible();
		await expect(timer(page)).toHaveText('0:00');
		await expect(modal.getByRole('progressbar', { name: m.creatingComicProgress() })).toBeVisible();
		await expect(modal.getByText(m.creatingComicNote())).toBeVisible();
		await expect(cancel(page)).toBeVisible();
		await expect(page.getByText(m.loadingCreateComic())).toBeHidden();
		await expect(page.getByRole('progressbar')).toHaveCount(1);
		await expect(page.getByText(m.elapsedSeconds({ seconds: 0 }), { exact: true })).toBeHidden();

		release();
		await expect(page).toHaveURL(COMIC_URL);
		await expect(dialog(page)).toBeHidden();
	},
);

test(
	'a failed request closes the dialog and shows the error',
	{ tag: ['@REQ-375-1'] },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const release = await holdRequest(page, CREATE_COMIC_REQUEST);
		await createPage.fillUrl('https://example.com/mock-error:upstream');
		await createPage.submit();
		await expect(dialog(page)).toBeVisible();

		release();

		await expect(createPage.error).toBeVisible();
		await expect(dialog(page)).toBeHidden();
		await expect(page.getByText(m.done(), { exact: true })).toHaveCount(0);
		await expect(page).toHaveURL(/\/comic\/create$/);
	},
);

test(
	'Tab stays on Cancel generation, Escape does nothing and focus returns to the create button',
	{ tag: ['@REQ-375-2'] },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const release = await holdRequest(page, CREATE_COMIC_REQUEST);
		await createPage.fillUrl('https://example.com/mock-error:upstream');
		await createPage.submit();
		await expect(dialog(page)).toBeVisible();
		await expect(cancel(page)).toBeFocused();
		expect(await dialog(page).evaluate((el) => el.matches(':modal'))).toBe(true);

		for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Tab']) {
			await page.keyboard.press(key);
			await expect(cancel(page)).toBeFocused();
		}
		// Twice: Chrome closes a modal on a second Escape even when the first was prevented.
		await page.keyboard.press('Escape');
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeVisible();

		release();

		await expect(dialog(page)).toBeHidden();
		await expect(createPage.submitButton).toBeFocused();
	},
);

test(
	'the announcement is read once and the timer is outside any live region',
	{ tag: ['@REQ-375-2', '@REQ-043'] },
	async ({ page }) => {
		await holdForever(page);
		await openDialog(page);

		const announcement = dialog(page).getByText(m.creatingComicAnnouncement(), { exact: true });
		await expect(announcement).toHaveCount(1);
		expect(
			await announcement.evaluate((el) => Boolean(el.closest('[role="status"], [aria-live]'))),
		).toBe(true);
		await expect(timer(page)).toHaveAttribute('role', 'timer');
		expect(
			await timer(page).evaluate((el) =>
				el.closest(
					'[role="status"], [role="alert"], [role="log"], [aria-live]:not([aria-live="off"])',
				),
			),
		).toBeNull();
		await expect(timer(page)).not.toHaveText('0:00');
		await expect(announcement).toHaveCount(1);
	},
);

for (const { motion, expected, absent } of [
	{ motion: 'no-preference', expected: [900, 1400], absent: [2400] },
	{ motion: 'reduce', expected: [2400], absent: [900, 1400] },
] as const) {
	test(`animation durations with ${motion} motion`, { tag: ['@REQ-375-2'] }, async ({ page }) => {
		await page.emulateMedia({ reducedMotion: motion });
		await holdForever(page);
		await openDialog(page);

		const durations = await dialog(page).evaluate((el) =>
			el.getAnimations({ subtree: true }).map((a) => Number(a.effect?.getTiming().duration)),
		);

		for (const duration of expected) {
			expect(durations).toContain(duration);
		}
		for (const duration of absent) {
			expect(durations).not.toContain(duration);
		}
	});
}

test(
	'Cancel generation aborts the request, keeps the input and creates no comic',
	{ tag: ['@REQ-375-3'] },
	async ({ page }) => {
		const aborted = await holdForever(page);
		const createPage = await new CreatePage(page).goto();
		await createPage.pasteStory('A cat finds a map.');
		const comicsBefore = await page.evaluate(
			() => JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}').comics.length,
		);
		await createPage.submit();
		await expect(dialog(page)).toBeVisible();

		await activate(page, cancel(page));

		await expect(dialog(page)).toBeHidden();
		await expect.poll(() => aborted.length).toBe(1);
		await expect(createPage.storyInput).toHaveValue('A cat finds a map.');
		await expect(createPage.error).toBeHidden();
		await expect(page).toHaveURL(/\/comic\/create$/);
		expect(
			await page.evaluate(
				() => JSON.parse(localStorage.getItem('comics_db') ?? '{"comics":[]}').comics.length,
			),
		).toBe(comicsBefore);
	},
);

test(
	'the open dialog passes axe and fits 320 px',
	{ tag: ['@REQ-035', '@REQ-040', '@REQ-375-1'] },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		await holdForever(page);
		await openDialog(page);

		const { violations } = await new AxeBuilder({ page }).analyze();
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
