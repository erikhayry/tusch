import { m } from '#lib/paraglide/messages.js';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { COMIC_STYLES } from '../../../../../tests/e2e/comicStyles';
import { tabTo } from '../../../../../tests/e2e/keyboard';
import { storedComics } from '../../../../../tests/e2e/storage';
import { CreatePage } from './utils/createPage';

const STORY = 'A lighthouse keeper finds a message in a bottle.\nIt leads her to a hidden cove.';
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

const cardOf = (page: Page, name: string): Locator =>
	page.getByRole('group', { name: m.comicStyles() }).locator('label', {
		has: page.getByText(name, { exact: true }),
	});

const topOf = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().top);

test(
	'each preset card shows its lazy, decorative swatch image',
	{ tag: '@REQ-344-1' },
	async ({ page }) => {
		await new CreatePage(page).goto();

		for (const { id, name } of COMIC_STYLES()) {
			const card = cardOf(page, name);
			await card.scrollIntoViewIfNeeded();
			const images = card.locator('img');
			await expect(images).toHaveCount(1);
			const image = images.first();
			await expect(image).toHaveAttribute('src', new RegExp(`/styles/${id}\\.webp$`));
			await expect(image).toHaveAttribute('alt', '');
			await expect(image).toHaveAttribute('loading', 'lazy');
			await expect(image).toHaveAttribute('width', /^\d+$/);
			await expect(image).toHaveAttribute('height', /^\d+$/);
			await expect
				.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
				.toBeGreaterThan(0);
		}
	},
);

test.describe(
	'the swatch fills the card above its name',
	{ tag: ['@REQ-344-1', '@REQ-040'] },
	() => {
		for (const [width, height] of [
			[1280, 800],
			[320, 640],
		]) {
			test(`each swatch is card-wide, 4:3 and above the name at ${width}px`, async ({ page }) => {
				await page.setViewportSize({ width, height });
				await new CreatePage(page).goto();

				for (const { name } of COMIC_STYLES()) {
					const card = cardOf(page, name);
					const image = card.locator('img');
					await expect(image).toHaveCount(1);
					const cardBox = await card.evaluate((el) => {
						const { x, width } = el.getBoundingClientRect();
						const style = getComputedStyle(el);
						return { x, width, border: parseFloat(style.borderLeftWidth) };
					});
					const imageBox = await image.evaluate((el) => {
						const { x, width, height } = el.getBoundingClientRect();
						return { x, width, height, fit: getComputedStyle(el).objectFit };
					});
					// Edge to edge: as wide as the card inside its border.
					expect(Math.abs(imageBox.width - (cardBox.width - 2 * cardBox.border))).toBeLessThan(1.5);
					expect(Math.abs(imageBox.height - (imageBox.width * 3) / 4)).toBeLessThanOrEqual(1);
					expect(imageBox.fit).toBe('cover');
					expect(await topOf(image)).toBeLessThan(
						await topOf(card.getByText(name, { exact: true })),
					);
				}
			});
		}
	},
);

test(
	'the swatch adds nothing to the radio name and the chosen style is still sent',
	{ tag: ['@REQ-344-1', '@REQ-306-1'] },
	async ({ page }) => {
		const createPage = await new CreatePage(page).goto();
		const anime = createPage.styleRadio(m.styleAnime());

		await createPage.pasteStory(STORY);
		await tabTo(page, anime);
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		await page.keyboard.press('ArrowRight');
		const manga = createPage.styleRadio(m.styleManga());
		await expect(manga).toBeFocused();
		await expect(manga).toHaveAccessibleName(m.styleManga());
		await expect(manga).toBeChecked();

		await createPage.submit();
		await expect(page).toHaveURL(COMIC_URL);
		expect((await storedComics(page)).map((comic) => comic.style)).toContain('manga');
	},
);

test(
	'the Custom card has a neutral hidden 4:3 frame and no image',
	{ tag: '@REQ-344-2' },
	async ({ page }) => {
		await new CreatePage(page).goto();
		const custom = cardOf(page, m.styleCustom());
		const ukiyo = cardOf(page, m.styleUkiyoE());

		await expect(custom.locator('img')).toHaveCount(0);
		// The frame is the one decorative, aria-hidden child that holds no text.
		const frame = custom.locator('[aria-hidden="true"]').first();
		await expect(frame).toBeAttached();
		const box = await frame.evaluate((el) => {
			const { width, height } = el.getBoundingClientRect();
			const label = el.closest('label')?.getBoundingClientRect();
			const style = getComputedStyle(el);
			return {
				width,
				height,
				cardWidth: label?.width ?? 0,
				border: parseFloat(style.borderTopWidth),
			};
		});
		expect(box.width).toBeGreaterThan(0);
		expect(Math.abs(box.height - (box.width * 3) / 4)).toBeLessThanOrEqual(1);
		expect(box.width).toBeGreaterThan(box.cardWidth * 0.8);
		expect(box.border).toBeGreaterThan(0);

		const names = (card: Locator, name: string) => topOf(card.getByText(name, { exact: true }));
		expect(
			Math.abs((await names(custom, m.styleCustom())) - (await names(ukiyo, m.styleUkiyoE()))),
		).toBeLessThanOrEqual(1);
	},
);
