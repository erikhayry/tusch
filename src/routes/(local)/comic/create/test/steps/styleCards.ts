import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { Then, When, type SwatchBox } from '../../../../../../tests/e2e/bdd';
import { STYLE_CARDS } from '../../../../../../tests/e2e/comicStyles';
import { tabTo } from '../../../../../../tests/e2e/keyboard';
import { CreatePage } from '../utils/createPage';

const CARD_COUNT = STYLE_CARDS().length;
const TOLERANCE = 1.5;
const NAMES = STYLE_CARDS().map(({ name }) => name);
const PRESET_COUNT = CARD_COUNT - 1;

When(
	'I open the "Create New Comic" page on a {int} px wide screen, then on a {int} px wide screen',
	async ({ page, ctx }, first: number, second: number) => {
		ctx.styleGrids = [];
		ctx.screenWidths = [first, second];
		for (const width of [first, second]) {
			await page.setViewportSize({ width, height: 800 });
			await new CreatePage(page).goto();
			const cards = page.getByRole('group', { name: m.comicStyles() }).locator('label');
			await expect(cards).toHaveCount(CARD_COUNT);
			ctx.styleGrids.push(
				await cards.evaluateAll((els, names) => {
					const parent = els[0].parentElement?.getBoundingClientRect();
					const swatches: SwatchBox[] = els.map((el, index) => {
						const image = el.querySelector('img');
						const box = image?.getBoundingClientRect();
						const style = getComputedStyle(el);
						const name = [...el.querySelectorAll('*')].find(
							(node) => node.children.length === 0 && node.textContent?.trim() === names[index],
						);
						return {
							hasImage: !!image,
							src: image?.getAttribute('src') ?? null,
							alt: image?.getAttribute('alt') ?? null,
							loading: image?.getAttribute('loading') ?? null,
							width: image?.getAttribute('width') ?? null,
							height: image?.getAttribute('height') ?? null,
							fit: image ? getComputedStyle(image).objectFit : '',
							imageWidth: box?.width ?? 0,
							imageHeight: box?.height ?? 0,
							imageTop: box?.top ?? 0,
							nameTop: name?.getBoundingClientRect().top ?? 0,
							cardInnerWidth:
								el.getBoundingClientRect().width -
								Number.parseFloat(style.borderLeftWidth) -
								Number.parseFloat(style.borderRightWidth),
						};
					});
					return {
						swatches,
						container: { x: parent?.x ?? 0, right: parent?.right ?? 0 },
						cards: els.map((el) => {
							const { x, right, y, width } = el.getBoundingClientRect();
							return { x, right, y: Math.round(y), width };
						}),
					};
				}, NAMES),
			);
		}
	},
);

Then(
	'the twenty comic styles are shown one per row, in order, each as wide as the form',
	async ({ ctx }) => {
		expect(ctx.styleGrids).toHaveLength(2);
		for (const { cards, container } of ctx.styleGrids ?? []) {
			expect(cards).toHaveLength(CARD_COUNT);
			for (const [index, card] of cards.entries()) {
				expect(Math.abs(card.x - container.x)).toBeLessThan(TOLERANCE);
				expect(Math.abs(card.right - container.right)).toBeLessThan(TOLERANCE);
				if (index > 0) {
					expect(card.y).toBeGreaterThan(cards[index - 1].y);
				}
			}
		}
	},
);

Then(
	"the twenty comic styles are shown in rows of 3, 3, 3, 3, 3, 3 and 2, each row filling the form's width",
	async ({ ctx }) => {
		expect(ctx.styleGrids).toHaveLength(2);
		for (const { cards, container } of ctx.styleGrids ?? []) {
			const rows = [...new Set(cards.map(({ y }) => y))].map((y) =>
				cards.filter((card) => card.y === y),
			);
			expect(rows.map((row) => row.length)).toEqual([3, 3, 3, 3, 3, 3, 2]);
			expect(rows.flat()).toEqual(cards);
			for (const [index, row] of rows.entries()) {
				expect(Math.abs(row[0].x - container.x)).toBeLessThan(TOLERANCE);
				// Only a full row reaches the right edge; the last, short row leaves a column empty.
				if (row.length === 3) {
					expect(Math.abs(row[2].right - container.right)).toBeLessThan(TOLERANCE);
				}
				if (index > 0) {
					expect(row[0].y).toBeGreaterThan(rows[index - 1][0].y);
				}
			}
		}
	},
);

const group = (page: Page) => page.getByRole('group', { name: m.comicStyles() });
/** The style card (label) of a radio named so. */
const cardOf = (page: Page, name: string): Locator =>
	group(page).locator('label', { has: page.getByText(name, { exact: true }) });
const topOf = (locator: Locator) => locator.evaluate((el) => el.getBoundingClientRect().top);

Then(
	/^it has a required "Comic style" choice of twenty cards, in this order: .* each with its name and a one-line description$/,
	async ({ page }) => {
		await expect(group(page)).toBeVisible();
		await expect(group(page).getByRole('radio')).toHaveCount(CARD_COUNT);
		await Promise.all(
			STYLE_CARDS().map(async ({ name, description }, index) => {
				await expect(group(page).getByRole('radio').nth(index)).toHaveAccessibleName(name);
				await expect(group(page).getByText(description)).toBeVisible();
			}),
		);
		// shadcn-svelte's radio group marks the group as required, not each radio.
		await expect(
			page.getByRole('radiogroup', { name: m.comicStyles(), exact: true }),
		).toHaveAttribute('aria-required', 'true');
	},
);

Then(
	'"Anime" is chosen, its card showing a checked radio and a border in the primary colour',
	async ({ page }) => {
		const anime = new CreatePage(page).styleRadio(m.styleAnime());
		await expect(anime).toBeChecked();
		const primary = await page.evaluate(() => {
			const probe = document.createElement('div');
			// shadcn-svelte's choice card draws a checked card's border as the primary colour at 30% (light scheme).
			probe.style.borderColor = 'color-mix(in oklab, var(--primary) 30%, transparent)';
			probe.style.borderStyle = 'solid';
			document.body.append(probe);
			const colour = getComputedStyle(probe).borderTopColor;
			probe.remove();
			return colour;
		});
		const card = cardOf(page, m.styleAnime());
		await expect
			.poll(() => card.evaluate((el) => getComputedStyle(el).borderTopColor))
			.toBe(primary);
	},
);

Then('the arrow keys move the choice, and Tab leaves the cards in one stop', async ({ page }) => {
	const createPage = new CreatePage(page);
	const marvel = createPage.styleRadio(m.styleClassicMarvel());
	const franco = createPage.styleRadio(m.styleFrancoBelgian());

	await tabTo(page, createPage.styleRadio(m.styleAnime()));
	await page.keyboard.press('ArrowRight');
	await expect(marvel).toBeChecked();
	await expect(marvel).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(franco).toBeChecked();
	await expect(franco).toBeFocused();

	// One tab stop: the next Tab skips the unchecked radios and lands on the footer.
	await page.keyboard.press('Tab');
	await expect(page.locator('form').getByRole('link', { name: m.settings() })).toBeFocused();
});

Then(
	`each card but "Custom" shows its style's picture above its name, filling the card's width at 4:3, the same in light and dark`,
	async ({ page, ctx }) => {
		expect(ctx.styleGrids).toHaveLength(2);
		for (const { swatches } of ctx.styleGrids ?? []) {
			for (const swatch of swatches.slice(0, PRESET_COUNT)) {
				expect(swatch.hasImage).toBe(true);
				// Edge to edge: as wide as the card inside its border.
				expect(Math.abs(swatch.imageWidth - swatch.cardInnerWidth)).toBeLessThan(TOLERANCE);
				expect(Math.abs(swatch.imageHeight - (swatch.imageWidth * 3) / 4)).toBeLessThanOrEqual(1);
				expect(swatch.fit).toBe('cover');
				expect(swatch.imageTop).toBeLessThan(swatch.nameTop);
			}
		}

		const pictures = (await Promise.all(
			NAMES.slice(0, PRESET_COUNT).map(async (name) => {
				const image = cardOf(page, name).locator('img');
				return { src: await image.getAttribute('src'), box: await image.boundingBox() };
			}),
		)) as { src: string | null; box: { width: number; height: number } | null }[];
		await page.emulateMedia({ colorScheme: 'dark' });
		await Promise.all(
			NAMES.slice(0, PRESET_COUNT).map(async (name, index) => {
				const image = cardOf(page, name).locator('img');
				await expect(image).toHaveAttribute('src', pictures[index].src ?? '');
				const box = await image.boundingBox();
				expect(box?.width).toBeCloseTo(pictures[index].box?.width ?? 0, 0);
				expect(box?.height).toBeCloseTo(pictures[index].box?.height ?? 0, 0);
			}),
		);
	},
);

Then(
	"the pictures load lazily and a screen reader skips them, so each card's name is only its style's name",
	async ({ page }) => {
		await Promise.all(
			STYLE_CARDS()
				.slice(0, PRESET_COUNT)
				.map(async ({ id, name }) => {
					const card = cardOf(page, name);
					await card.scrollIntoViewIfNeeded();
					const image = card.locator('img');
					await expect(image).toHaveCount(1);
					await expect(image).toHaveAttribute('src', new RegExp(String.raw`/styles/${id}\.webp$`));
					await expect(image).toHaveAttribute('alt', '');
					await expect(image).toHaveAttribute('loading', 'lazy');
					await expect(image).toHaveAttribute('width', /^\d+$/);
					await expect(image).toHaveAttribute('height', /^\d+$/);
					await expect
						.poll(() => image.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
						.toBeGreaterThan(0);
					await expect(new CreatePage(page).styleRadio(name)).toHaveAccessibleName(name);
				}),
		);
	},
);

Then(
	'the "Custom" card shows an empty bordered 4:3 frame instead of a picture, which a screen reader skips',
	async ({ page }) => {
		const custom = cardOf(page, m.styleCustom());
		await expect(custom.locator('img')).toHaveCount(0);
		// The frame is the one decorative, aria-hidden child that holds no text.
		const frame = custom.locator('[aria-hidden="true"]').first();
		await expect(frame).toBeAttached();
		const box = await frame.evaluate((el) => {
			const { width, height } = el.getBoundingClientRect();
			const label = el.closest('label')?.getBoundingClientRect();
			return {
				width,
				height,
				cardWidth: label?.width ?? 0,
				border: Number.parseFloat(getComputedStyle(el).borderTopWidth),
				text: el.textContent?.trim() ?? '',
			};
		});
		expect(box.text).toBe('');
		expect(box.width).toBeGreaterThan(0);
		expect(Math.abs(box.height - (box.width * 3) / 4)).toBeLessThanOrEqual(1);
		expect(box.width).toBeGreaterThan(box.cardWidth * 0.8);
		expect(box.border).toBeGreaterThan(0);
	},
);

Then(/^its name lines up with "(.+)"'s$/, async ({ page }, other: string) => {
	const nameTop = (card: Locator, name: string) => topOf(card.getByText(name, { exact: true }));
	const custom = await nameTop(cardOf(page, m.styleCustom()), m.styleCustom());
	const reference = await nameTop(cardOf(page, other), other);
	expect(Math.abs(custom - reference)).toBeLessThanOrEqual(1);
});
