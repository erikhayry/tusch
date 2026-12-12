import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { storedComics } from '../../../../../tests/e2e/storage';
import { tabTo } from '../../../../../tests/e2e/keyboard';
import { COMIC_STYLES } from '../../../../../tests/e2e/comicStyles';
import { CreatePage } from './utils/createPage';

const STORY = 'A lighthouse keeper finds a message in a bottle.\nIt leads her to a hidden cove.';
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

test(
	'arrow keys move the style choice and Tab leaves the group in one stop',
	{ tag: '@REQ-037' },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const anime = createPage.styleRadio(m.styleAnime());
		const marvel = createPage.styleRadio(m.styleClassicMarvel());
		const franco = createPage.styleRadio(m.styleFrancoBelgian());

		await tabTo(page, anime);
		await page.keyboard.press('ArrowRight');
		await expect(marvel).toBeChecked();
		await expect(marvel).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(franco).toBeChecked();
		await expect(franco).toBeFocused();

		// One tab stop: the next Tab skips the unchecked radios and lands on the footer.
		await page.keyboard.press('Tab');
		await expect(page.locator('form').getByRole('link', { name: m.settings() })).toBeFocused();
	},
);

test(
	'a focused style radio shows the focus ring on its card, with no horizontal scroll at 320px',
	{ tag: ['@REQ-038', '@REQ-040'] },
	async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 640 });
		const createPage = await new CreatePage(page).goto();
		const anime = createPage.styleRadio(m.styleAnime());

		await tabTo(page, anime);
		// shadcn-svelte's choice card draws the ring on the card (a box-shadow) while its radio has focus.
		const card = anime.locator('xpath=ancestor::label');
		await expect.poll(() => card.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');

		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			),
		).toBe(true);
	},
);

for (const { id, name } of COMIC_STYLES().slice(1)) {
	test(
		`a comic is created with the ${id} style chosen by keyboard`,
		{ tag: '@REQ-005' },
		async ({ page }) => {
			const createPage = await new CreatePage(page).goto();
			await createPage.pasteStory(STORY);
			await createPage.chooseStyle(name);
			await createPage.submit();

			await expect(page).toHaveURL(COMIC_URL);
			await expect(page.locator('dt', { hasText: m.comicStyle() }).locator('+ dd')).toContainText(
				name,
			);
			expect((await storedComics(page)).map((comic) => comic.style)).toContain(id);
		},
	);
}
