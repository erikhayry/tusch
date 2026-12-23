import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Then, When } from '../../bdd';
import { ARTICLE, setUpAi, submitComic } from '../../createdComic';
import { tabTo } from '../../keyboard';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { storedComics } from '../../storage';
import { ComposerPage } from '../pages/composerPage';

const composerOf = (page: Page, ctx: Ctx) => new ComposerPage(page, ctx.locale ?? 'en');

type Box = { x: number; y: number; width: number; height: number };

/** Each style card's box, in the order the page has them. */
async function cardBoxes(page: Page, ctx: Ctx): Promise<Box[]> {
	const cards = composerOf(page, ctx).styleGroup.getByRole('radio');
	return cards.evaluateAll((els) =>
		els.map((el) => {
			const { x, y, width, height } = el.getBoundingClientRect();
			return { x, y, width, height };
		}),
	);
}

/** The cards as rows: cards whose tops line up share a row, in reading order. */
function rows(boxes: Box[]): Box[][] {
	const byRow = new Map<number, Box[]>();
	for (const box of boxes) {
		const top = Math.round(box.y);
		byRow.set(top, [...(byRow.get(top) ?? []), box]);
	}
	return [...byRow.entries()].sort(([a], [b]) => a - b).map(([, row]) => row);
}

/** Runs `check` at each width the scenario named. */
async function atEachWidth(page: Page, ctx: Ctx, check: (width: number) => Promise<void>) {
	for (const width of ctx.widths ?? []) {
		await page.setViewportSize({ width, height: 900 });
		await check(width);
	}
}

When(
	/^I open the "Create New Comic" page on a (\d+) px wide (?:phone|screen)(?:, then on a (\d+) px wide screen)?$/,
	async ({ page, ctx }, first: string, second: string | undefined) => {
		ctx.widths = [Number(first), ...(second ? [Number(second)] : [])];
		await page.setViewportSize({ width: Number(first), height: 900 });
		await composerOf(page, ctx).goto();
	},
);

// REQ-481-1, REQ-306-2

Then('the comic styles are shown two per row, in order', async ({ page, ctx }) => {
	await atEachWidth(page, ctx, async (width) => {
		const boxes = await cardBoxes(page, ctx);
		const grid = rows(boxes);
		expect(
			grid.slice(0, -1).every((row) => row.length === 2),
			`at ${width} px`,
		).toBe(true);
		expect(grid.at(-1)?.length, `at ${width} px`).toBeLessThanOrEqual(2);
		// Reading order is the page's order: each row left to right, then the next row.
		expect(grid.flat()).toEqual(boxes);
		for (const row of grid) {
			expect(row.map(({ x }) => x)).toEqual([...row.map(({ x }) => x)].sort((a, b) => a - b));
		}
	});
});

Then("the page doesn't scroll sideways", async ({ page, ctx }) => {
	await atEachWidth(page, ctx, async (width) => {
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
		);
		expect(overflow, `at ${width} px`).toBeLessThanOrEqual(0);
	});
});

Then(
	'the comic styles are shown three per row, filling the style column',
	async ({ page, ctx }) => {
		await atEachWidth(page, ctx, async (width) => {
			const group = await composerOf(page, ctx).styleGroup.boundingBox();
			const full = rows(await cardBoxes(page, ctx)).slice(0, -1);
			expect(full.length, `at ${width} px`).toBeGreaterThan(0);
			for (const row of full) {
				expect(row.length, `at ${width} px`).toBe(3);
				const first = row[0]!;
				const last = row.at(-1)!;
				expect(Math.abs(first.x - group!.x), `at ${width} px`).toBeLessThanOrEqual(1);
				expect(
					Math.abs(last.x + last.width - (group!.x + group!.width)),
					`at ${width} px`,
				).toBeLessThanOrEqual(1);
			}
		});
	},
);

// REQ-306-1

Then(
	/^it has a required "Comic style" choice whose first cards are, in this order: (.+), each with its name and a one-line description$/,
	async ({ page, ctx }, list: string) => {
		const names = [...list.matchAll(/"([^"]+)"/g)].map(([, name]) => name!);
		const group = composerOf(page, ctx).styleGroup;
		await expect(group).toHaveAttribute('aria-required', 'true');
		const cards = group.getByRole('radio');
		for (const [index, name] of names.entries()) {
			await expect(cards.nth(index)).toHaveAccessibleName(name);
			await expect(cards.nth(index)).toHaveAccessibleDescription(/\S/);
		}
	},
);

Then('"Anime" is chosen, shown by more than colour', async ({ page, ctx }) => {
	const group = composerOf(page, ctx).styleGroup;
	const chosen = group.getByRole('radio', { name: m.styleAnime(), exact: true });
	await expect(chosen).toHaveAttribute('aria-checked', 'true');
	// The chosen card's ring is filled and the others' are empty: a shape, not only a colour.
	const fill = (card: typeof chosen) =>
		card.evaluate((el) => {
			const ring = el.querySelector('[data-checked], span span') ?? el;
			return getComputedStyle(ring).backgroundColor;
		});
	const other = group.getByRole('radio', { name: m.styleNoir(), exact: true });
	expect(await fill(chosen)).not.toBe(await fill(other));
});

Then(
	'the arrow keys move the choice, and Tab leaves the cards in one stop',
	async ({ page, ctx }) => {
		const group = composerOf(page, ctx).styleGroup;
		await tabTo(page, group.locator('[role="radio"][aria-checked="true"]'));
		await page.keyboard.press('ArrowRight');
		const next = group.getByRole('radio', { name: m.styleClassicMarvel(), exact: true });
		await expect(next).toHaveAttribute('aria-checked', 'true');
		await expect(next).toBeFocused();
		await page.keyboard.press('Tab');
		await expect(composerOf(page, ctx).source).toBeFocused();
	},
);

// REQ-344-1

Then(
	"each built-in style's card shows its picture above its name, filling the card's width at 4:3, the same in light and dark",
	async ({ page, ctx }) => {
		// The built-in cards: Custom and saved styles have pictures of their own (REQ-344-2).
		const cards = composerOf(page, ctx)
			.styleGroup.getByRole('radio')
			.filter({ has: page.locator('img[src^="/styles/"]') });
		const read = () =>
			cards.evaluateAll((els) =>
				els.map((card) => {
					const picture = card.querySelector('img');
					const name = card.querySelector('[id$="-name"]');
					const style = getComputedStyle(card);
					const inner =
						card.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
					const box = picture?.getBoundingClientRect();
					return {
						src: picture?.getAttribute('src') ?? null,
						fills: box !== undefined && Math.abs(box.width - inner) <= 1,
						ratio: box ? box.width / box.height : 0,
						above: box !== undefined && box.bottom <= (name?.getBoundingClientRect().top ?? 0),
					};
				}),
			);
		await atEachWidth(page, ctx, async (width) => {
			const schemes = [];
			for (const colorScheme of ['light', 'dark'] as const) {
				await page.emulateMedia({ colorScheme });
				schemes.push(await read());
			}
			const [light, dark] = schemes;
			expect(light?.length, `at ${width} px`).toBe(19);
			for (const card of light ?? []) {
				expect(card.src, `at ${width} px`).toMatch(/^\/styles\/.+\.webp$/);
				expect(card.fills, `${card.src} fills its card at ${width} px`).toBe(true);
				expect(Math.abs(card.ratio - 4 / 3), `${card.src} at ${width} px`).toBeLessThan(0.02);
				expect(card.above, `${card.src} sits above its name at ${width} px`).toBe(true);
			}
			expect(dark).toEqual(light);
		});
	},
);

Then(
	"the pictures load lazily and a screen reader skips them, so each card's name is only its style's name",
	async ({ page, ctx }) => {
		const group = composerOf(page, ctx).styleGroup;
		const pictures = group.locator('img');
		await expect(pictures).toHaveCount(19);
		for (const picture of await pictures.all()) {
			await expect(picture).toHaveAttribute('loading', 'lazy');
			await expect(picture).toHaveAttribute('alt', '');
		}
		await expect(group.getByRole('img')).toHaveCount(0);
		await expect(group.getByRole('radio').first()).toHaveAccessibleName(m.styleAnime());
	},
);

// REQ-485-1

When('I Tab from the first control to "Create comic"', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	ctx.findings = {};
	await atEachWidth(page, ctx, async (width) => {
		const hidden: string[] = [];
		// The first control is the dialog's Close button, reached back from Source, where
		// New comic opens.
		const close = composer.dialog.getByRole('button', { name: m.close(), exact: true });
		for (
			let presses = 0;
			presses < 40 && !(await close.evaluate((el) => el === document.activeElement));
			presses++
		) {
			await page.keyboard.press('Shift+Tab');
		}
		await expect(close).toBeFocused();
		for (let presses = 0; presses < 80; presses++) {
			const reading = await page.evaluate(() => {
				const el = document.activeElement as HTMLElement | null;
				const bar = document.querySelector('form [type="submit"]')?.parentElement;
				if (!el) {
					return null;
				}
				// The kind's panel takes focus as a tab panel does; it is no control (#789).
				if (el.getAttribute('role') === 'tabpanel') {
					return { name: '', inView: true, submit: false };
				}
				const box = el.getBoundingClientRect();
				const limit =
					bar && !bar.contains(el) ? bar.getBoundingClientRect().top : window.innerHeight;
				return {
					name:
						el.getAttribute('aria-label') ??
						(el.textContent?.trim().slice(0, 30) ||
							`${el.tagName.toLowerCase()}#${el.id} ${Math.round(box.top)}-${Math.round(box.bottom)}/${Math.round(limit)}`),
					inView: box.top >= 0 && box.bottom <= limit + 0.5,
					submit: el.getAttribute('type') === 'submit',
				};
			});
			if (reading && !reading.inView) {
				hidden.push(reading.name);
			}
			if (!reading || reading.submit) {
				break;
			}
			await page.keyboard.press('Tab');
		}
		ctx.findings![`${width}`] = hidden;
	});
});

Then('each control I reach is fully in view', async ({ ctx }) => {
	for (const [width, hidden] of Object.entries(ctx.findings ?? {})) {
		expect(hidden, `controls not fully in view at ${width} px`).toEqual([]);
	}
	expect(Object.keys(ctx.findings ?? {})).toHaveLength(2);
});

// REQ-416-1

Then(
	'it shows a {string} choice with {string} and {string}',
	async ({ page }, group: string, first: string, second: string) => {
		const names = [first, second];
		const radios = page.getByRole('radiogroup', { name: group }).getByRole('radio');
		await expect(radios).toHaveCount(names.length);
		for (const [index, name] of names.entries()) {
			await expect(radios.nth(index)).toHaveAccessibleName(name);
		}
	},
);

Then('{string} is chosen', async ({ page }, name: string) => {
	await expect(page.getByRole('radio', { name, exact: true })).toHaveAttribute(
		'aria-checked',
		'true',
	);
});

Then('{string} is described by {string}', async ({ page }, name: string, hint: string) => {
	await expect(page.getByRole('radio', { name, exact: true })).toHaveAccessibleDescription(hint);
});

// REQ-372-1, REQ-372-2

Then(
	'it shows an optional {string} field, described by {string}',
	async ({ page, ctx }, label: string, hint: string) => {
		const field = composerOf(page, ctx).instructions;
		await expect(field).toHaveAccessibleName(label);
		await expect(field).not.toHaveAttribute('aria-required', 'true');
		await expect(field).toHaveAccessibleDescription(new RegExp(hint.replace(/[.']/g, '.')));
	},
);

Then('it shows {string}, which follows what I type', async ({ page, ctx }, count: string) => {
	const composer = composerOf(page, ctx);
	await expect(composer.instructions).toHaveAccessibleDescription(new RegExp(count));
	await composer.enter(composer.instructions, 'Make it funny');
	await expect(composer.instructions).toHaveAccessibleDescription(/13 of 500/);
});

When(
	'I try to make a comic with {int} characters of instructions',
	async ({ page, ctx }, length: number) => {
		await setUpAi(page);
		ctx.sent = [];
		page.on('request', (request) => {
			if (new URL(request.url()).pathname.startsWith('/api/comics')) {
				ctx.sent?.push(request.url());
			}
		});
		await submitComic(page, { source: ARTICLE, instructions: 'x'.repeat(length) });
	},
);

Then('the field says {string} and nothing is sent', async ({ page, ctx }, message: string) => {
	const field = composerOf(page, ctx).instructions;
	await expect(field).toHaveAccessibleDescription(new RegExp(message.replace('.', '\\.')));
	await expect(page).toHaveURL(/\/new$/);
	expect(ctx.sent).toEqual([]);
});

When('I make a comic with instructions of only spaces', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	await composer.enter(composer.instructions, '   ');
	await composer.create();
	await expect(page).toHaveURL(/\/comic\//);
});

Then('the comic has no instructions', async ({ page }) => {
	const [comic] = await storedComics(page);
	expect(comic).toBeDefined();
	expect(comic?.instructions).toBeUndefined();
});

// REQ-470-1

When(
	'I open the "Create New Comic" page in English, then in Swedish, on a {int} px wide screen',
	async ({ page, ctx }, width: number) => {
		await page.setViewportSize({ width, height: 900 });
		ctx.examples = [];
		for (const locale of ['en', 'sv-se'] as const) {
			if (locale === 'sv-se') {
				const settings = new SettingsPage(page);
				await settings.goto();
				await settings.choose('Language', 'Svenska');
			}
			const composer = new ComposerPage(page, locale);
			await composer.goto();
			ctx.examples.push(
				await composer.source.evaluate((el) => ({
					placeholder: el.getAttribute('placeholder') ?? '',
					fits: el.scrollWidth <= el.clientWidth,
				})),
			);
		}
	},
);

Then(
	'the "Source" field\'s example has the link {string}, then {string}',
	async ({ ctx }, english: string, swedish: string) => {
		expect(ctx.examples?.[0]?.placeholder).toContain(english);
		expect(ctx.examples?.[1]?.placeholder).toContain(swedish);
	},
);

Then('each example fits the field', async ({ ctx }) => {
	expect(ctx.examples?.map(({ fits }) => fits)).toEqual([true, true]);
});

// REQ-962: New comic at 320 px, where the form is as wide as its column.

Then(
	'the fields have the same margin on the left and the right, and nothing in the form reaches past the screen',
	async ({ page, ctx }) => {
		const { dialog } = composerOf(page, ctx);
		await expect(dialog).toBeVisible();
		const measured = await dialog.evaluate((element) => {
			const screen = document.documentElement.clientWidth;
			const style = getComputedStyle(element);
			const box = element.getBoundingClientRect();
			const left = box.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
			const right = box.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth);
			// The fields that fill their row.
			const wide = [
				...element.querySelectorAll('textarea, input[type="url"], input[type="text"]'),
			].filter((each) => each.getBoundingClientRect().width > 0);
			return {
				past: [...element.querySelectorAll('*')]
					.filter((each) => {
						const at = each.getBoundingClientRect();
						if (at.width === 0 || at.right <= screen + 0.5) {
							return false;
						}
						return true;
					})
					.map((each) => `${each.tagName}.${each.className}`),
				fields: wide.map((each) => {
					const at = each.getBoundingClientRect();
					return { name: each.tagName, left: at.left - left, right: right - at.right };
				}),
			};
		});
		expect(measured.fields.length).toBeGreaterThan(0);
		for (const field of measured.fields) {
			expect(Math.abs(field.left - field.right), JSON.stringify(field)).toBeLessThanOrEqual(1);
		}
		expect(measured.past).toEqual([]);
	},
);

// REQ-1002-1: the bar sits in the form, pinned to the foot of the scrolling dialog.
Then(
	'the bar with "Create comic" reaches the bottom of the screen, scrolled to the top and to the end',
	async ({ page, ctx }) => {
		const composer = composerOf(page, ctx);
		const height = page.viewportSize()!.height;
		for (const top of [0, 100_000]) {
			await composer.dialog.evaluate((dialog, to) => {
				for (const box of [dialog, ...dialog.querySelectorAll('*')]) {
					box.scrollTop = to;
				}
			}, top);
			// What is drawn on the screen's last rows belongs to the bar, or is the dialog itself.
			const under = await composer.submit.evaluate((submit, y) => {
				const bar = submit.parentElement!;
				const at = document.elementFromPoint(innerWidth / 2, y);
				return at !== null && (bar.contains(at) || at.contains(bar));
			}, height - 2);
			expect(under).toBe(true);
			expect(
				await composer.submit.evaluate((submit) => {
					const bar = submit.parentElement!.getBoundingClientRect();
					return Math.round(innerHeight - bar.bottom);
				}),
			).toBeLessThanOrEqual(0);
		}
	},
);
