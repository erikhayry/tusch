import { m } from '#lib/paraglide/messages.js';
import { expect, test } from '@playwright/test';
import { storedComics } from '../../../../../tests/e2e/storage';
import { tabTo } from '../../../../../tests/e2e/keyboard';
import { COMIC_STYLES, STYLE_CARDS } from '../../../../../tests/e2e/comicStyles';
import { CreatePage } from './utils/createPage';

const STORY = 'A lighthouse keeper finds a message in a bottle.\nIt leads her to a hidden cove.';
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const CARD_COUNT = STYLE_CARDS().length;

test(
	'the comic style is a radio group of eleven cards with Anime checked',
	{ tag: '@REQ-306-1' },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const group = page.getByRole('group', { name: m.comicStyles() });

		await expect(group).toBeVisible();
		await expect(group.getByRole('radio')).toHaveCount(CARD_COUNT);
		for (const [index, { name, description }] of STYLE_CARDS().entries()) {
			await expect(group.getByRole('radio').nth(index)).toHaveAccessibleName(name);
			await expect(group.getByText(description)).toBeVisible();
		}
		// The group is required: shadcn-svelte's radio group marks the group, not each radio.
		await expect(page.getByRole('radiogroup')).toHaveAttribute('aria-required', 'true');
		await expect(createPage.styleRadio(m.styleAnime())).toBeChecked();
		await expect(page.getByRole('combobox', { name: m.comicStyles() })).toHaveCount(0);
	},
);

test(
	'arrow keys move the style choice and Tab leaves the group in one stop',
	{ tag: ['@REQ-306-1', '@REQ-037'] },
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
	'the checked card has a different border colour from the others',
	{ tag: '@REQ-306-1' },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const border = (name: string) =>
			createPage
				.styleRadio(name)
				.locator('xpath=ancestor::label')
				.evaluate((el) => getComputedStyle(el).borderTopColor);

		await expect(createPage.styleRadio(m.styleAnime())).toBeChecked();
		expect(await border(m.styleAnime())).not.toBe(await border(m.styleClassicMarvel()));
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
