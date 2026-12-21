// A style of the user's own: described, or generated from a few words (REQ-97, REQ-344-2,
// REQ-499-3, REQ-602).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { ARTICLE, createComic, setUpAi } from '../../createdComic';
import { activate, typeInto } from '../../keyboard';
import { makeImage, openPanel, stored } from '../../panelImages';
import { control } from '../../requests';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { storedComics } from '../../storage';
import { LibraryPage } from '../../library/pages/libraryPage';
import { openDetails } from '../../workspace/steps/comicDetails';
import { makeCover } from '../../workspace/steps/cover';
import { addPanel } from '../../workspace/steps/panels';
import { ComposerPage } from '../pages/composerPage';

const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;
const TYPED = 'Loose ink and flat colour';
const GLOBAL_INSTRUCTIONS = 'Keep every scene friendly';

type ImageRequest = { customStyle?: string; style?: string; globalInstructions?: string };

/** Opens the composer, unless it is open, with the Custom card chosen. */
async function chooseCustom(page: Page) {
	await setUpAi(page);
	const composer = new ComposerPage(page);
	if (!(await composer.submit.isVisible())) {
		await composer.goto();
	}
	await composer.chooseStyle(m.styleCustomName());
	await expect(composer.customStyle).toBeVisible();
	return composer;
}

/** The picture in a style card: an image, or none while it shows its empty frame. */
const pictureOf = (card: Locator) => card.locator('img');

/** A box's width over its height. */
const ratioOf = async (locator: Locator) => {
	const box = await locator.boundingBox();
	return box ? box.width / box.height : 0;
};

// REQ-97-1, REQ-602-1

When(
	'I choose the {string} comic style on the "Create New Comic" page',
	async ({ page }, style: string) => {
		await setUpAi(page);
		await new ComposerPage(page).goto();
		await new ComposerPage(page).chooseStyle(style);
	},
);

Then(
	'a required {string} text area appears below the style cards, its counter reading {string}',
	async ({ page }, label: string, count: string) => {
		const composer = new ComposerPage(page);
		const field = page.getByLabel(label, { exact: true });
		await expect(field).toBeVisible();
		await expect(field).toHaveAttribute('required', '');
		const cards = await composer.styleGroup.boundingBox();
		const box = await field.boundingBox();
		expect(box!.y).toBeGreaterThanOrEqual(cards!.y + cards!.height);
		await expect(composer.customStyleCount).toHaveText(count);
		// The count is part of the field's description: a screen reader hears it there.
		await expect(field).toHaveAccessibleDescription(new RegExp(count));
	},
);

Then('the counter follows what I type', async ({ page }) => {
	const composer = new ComposerPage(page);
	await typeInto(page, composer.customStyle, TYPED);
	await expect(composer.customStyleCount).toHaveText(`${TYPED.length} of 500`);
	await page.keyboard.type('!!');
	await expect(composer.customStyleCount).toHaveText(`${TYPED.length + 2} of 500`);
});

When('I choose {string} again and make the comic', async ({ page, ctx }, style: string) => {
	const composer = new ComposerPage(page);
	await composer.enter(composer.source, ARTICLE);
	await composer.chooseStyle(style);
	ctx.customStyleShown = await composer.customStyle.isVisible();
	ctx.requests = await control(page, 'comic');
	await composer.create();
	await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	ctx.comicUrl = page.url();
});

Then(
	`the text area is gone, my description isn't sent, and the comic's style is {string} with no description`,
	async ({ page, ctx }, style: string) => {
		expect(ctx.customStyleShown).toBe(false);
		const [body] = ctx.requests!.bodies;
		expect(body).not.toContain(TYPED);
		expect(JSON.parse(body!)).not.toHaveProperty('customStyle');
		const comic = await stored(page, ctx);
		expect(comic.style).toBe(style.toLowerCase());
		expect(comic.customStyle).toBeUndefined();
	},
);

// REQ-97-2

When(
	'I try to make a comic in the {string} style with a description that is empty, {int} characters, only spaces, or {int} characters',
	async ({ page, ctx }, _style: string, short: number, long: number) => {
		ctx.requests = await control(page, 'comic');
		ctx.tries = [];
		// One at a time: each try is read before the next replaces its description.
		for (const text of ['', 'x'.repeat(short), ' '.repeat(20), 'x'.repeat(long)]) {
			const composer = await chooseCustom(page);
			await composer.enter(composer.source, ARTICLE);
			await composer.enter(composer.customStyle, text);
			await composer.create();
			const error = page.locator('#composer-custom-style-error');
			await expect(error).toBeVisible();
			ctx.tries.push({
				text,
				message: (await error.textContent()) ?? '',
				sent: ctx.requests.bodies.length,
				onComposer: new URL(page.url()).pathname === '/new',
			});
		}
	},
);

Then(
	/^the text area shows "([^"]+)" \(or "([^"]+)" for (\d+)\) and no comic is made$/,
	async ({ page, ctx }, short: string, long: string, length: string) => {
		expect(ctx.tries).toHaveLength(4);
		for (const attempt of ctx.tries ?? []) {
			expect(attempt.message).toBe(attempt.text.length === Number(length) ? long : short);
			expect(attempt.sent).toBe(0);
			expect(attempt.onComposer).toBe(true);
		}
		await expect(new ComposerPage(page).customStyle).toHaveAttribute('aria-invalid', 'true');
		expect(await storedComics(page)).toEqual([]);
	},
);

Then(
	'a description of {int} or of {int} characters makes the comic',
	async ({ page }, short: number, long: number) => {
		// One at a time: each comic is made before the next form is filled in.
		for (const text of ['x'.repeat(short), 'y'.repeat(long)]) {
			const address = await createComic(page, { source: ARTICLE, customStyle: text });
			expect(address).toMatch(COMIC_ADDRESS);
		}
		expect(await storedComics(page)).toHaveLength(2);
	},
);

// REQ-97-3, REQ-97-4, REQ-499-3

Given(
	'I made a comic from the article {string} in the {string} style, described {string}',
	async ({ page, ctx }, url: string, style: string, description: string) => {
		ctx.comicUrl = await createComic(page, { source: url, style, customStyle: description });
		ctx.typed = description;
	},
);

When(
	'I make its cover, a panel image and an inserted panel, and later a new panel image',
	async ({ page, ctx, $testInfo }) => {
		// Four images through the UI, one after another.
		$testInfo.setTimeout(90_000);
		await new SettingsPage(page).goto();
		await new SettingsPage(page).saveInstructions(GLOBAL_INSTRUCTIONS);
		const images = await control(page, 'panelImage');
		await makeImage(page, ctx, 1);
		// It records its own request, in ctx.requests.
		await makeCover(page, ctx);
		const covers = ctx.requests!.bodies;
		await openPanel(page, ctx, 1);
		await addPanel(page, ctx, m.addPanelAfter({ number: 1 }), '');
		await makeImage(page, ctx, 2);
		await makeImage(page, ctx, 1);
		expect(images.bodies).toHaveLength(3);
		ctx.sent = [...images.bodies, ...covers];
	},
);

Then(
	'each of them is made with my description in place of a preset style, and my global instructions still follow it',
	async ({ page, ctx }) => {
		const description = (await stored(page, ctx)).customStyle;
		expect(description).toBe(ctx.typed);
		expect(ctx.sent).toHaveLength(4);
		for (const body of ctx.sent ?? []) {
			const request = JSON.parse(body) as ImageRequest & { comic?: ImageRequest };
			expect(request.customStyle).toBe(description);
			expect(request.style ?? request.comic?.style).toBe('custom');
			expect(request.globalInstructions).toBe(GLOBAL_INSTRUCTIONS);
		}
		// The mock draws nothing for a prompt without exactly one style, followed by the global
		// instructions: every image made proves the prompt had them in that order.
		const comic = await stored(page, ctx);
		expect(comic.cover?.portrait ?? comic.cover?.landscape).toBeDefined();
		expect(comic.panels.slice(0, 2).every((panel) => panel.image !== undefined)).toBe(true);
	},
);

Then(
	'{string} is chosen and its description reads {string}',
	async ({ page }, style: string, description: string) => {
		const composer = new ComposerPage(page);
		await expect(
			composer.styleGroup.getByRole('radio', { name: style, exact: true }),
		).toHaveAttribute('aria-checked', 'true');
		await expect(composer.customStyle).toHaveValue(description);
	},
);

// REQ-344-2

Then(
	'the {string} card shows an empty bordered 4:3 frame instead of a picture, which a screen reader skips',
	async ({ page }, name: string) => {
		const card = new ComposerPage(page).styleGroup.getByRole('radio', { name, exact: true });
		await expect(pictureOf(card)).toHaveCount(0);
		const frame = card.locator('[aria-hidden="true"]').first();
		await expect(frame).toBeVisible();
		expect(Math.abs((await ratioOf(frame)) - 4 / 3)).toBeLessThan(0.02);
		const border = await frame.evaluate((el) => getComputedStyle(el).borderTopWidth);
		expect(parseFloat(border)).toBeGreaterThan(0);
		await expect(card).toHaveAccessibleName(name);
	},
);

Then('its name lines up with the names of the other cards in its row', async ({ page }) => {
	const group = new ComposerPage(page).styleGroup;
	const names = await group.getByRole('radio').evaluateAll((cards) =>
		cards.map((card) => ({
			top: Math.round(card.getBoundingClientRect().top),
			name: Math.round(card.querySelector('[id$="-name"]')?.getBoundingClientRect().top ?? -1),
			custom: card.getAttribute('aria-labelledby') === 'style-custom-name',
		})),
	);
	const custom = names.find((card) => card.custom)!;
	const row = names.filter((card) => card.top === custom.top && !card.custom);
	expect(row.length).toBeGreaterThan(0);
	for (const other of row) {
		expect(Math.abs(other.name - custom.name)).toBeLessThanOrEqual(1);
	}
});

Then('its tile in my library shows the style {string}', async ({ page }, style: string) => {
	const library = new LibraryPage(page);
	await library.goto();
	await expect(library.tiles.first()).toContainText(`${style} · `);
});

// REQ-602

When(
	'I type {string} in "Describe your style" and press "Generate style"',
	async ({ page, ctx }, words: string) => {
		ctx.requests = await control(page, 'style', { hold: true });
		ctx.typed = words;
		await new ComposerPage(page).startStyle(words);
	},
);

Then(
	`while it works an activity card says {string}, and the button can't be pressed again`,
	async ({ page, ctx }, progress: string) => {
		const composer = new ComposerPage(page);
		await expect(page.getByRole('dialog').getByText(progress, { exact: true })).toBeVisible();
		await expect(composer.generateStyle).toHaveCount(0);
		expect(ctx.requests!.bodies).toHaveLength(1);
		ctx.requests!.finish();
	},
);

Then(
	'"Describe your style" then holds a longer description made from my words, which I can still edit',
	async ({ page, ctx }) => {
		const field = new ComposerPage(page).customStyle;
		await expect(field).toHaveValue(new RegExp(`^${ctx.typed}, .+`));
		await expect(field).toBeFocused();
		await expect(field).toBeEditable();
		await page.keyboard.press('End');
		await page.keyboard.type('!');
		await expect(field).toHaveValue(/!$/);
	},
);

Then(
	'the {string} card shows an example picture at 4:3 in place of its empty frame, which a screen reader skips',
	async ({ page }, name: string) => {
		const card = new ComposerPage(page).styleGroup.getByRole('radio', { name, exact: true });
		const picture = pictureOf(card);
		await expect(picture).toBeVisible();
		await expect(picture).toHaveAttribute('alt', '');
		expect(Math.abs((await ratioOf(picture)) - 4 / 3)).toBeLessThan(0.02);
		await expect(card.getByRole('img')).toHaveCount(0);
		await expect(card).toHaveAccessibleName(name);
	},
);

Then('the button now reads {string}', async ({ page }, name: string) => {
	await expect(new ComposerPage(page).generateStyle).toHaveText(name);
});

When(
	'I press "Generate style" with "Describe your style" empty or only spaces',
	async ({ page, ctx }) => {
		ctx.requests = await control(page, 'style');
		ctx.tries = [];
		const composer = new ComposerPage(page);
		for (const text of ['', '   ']) {
			await composer.enter(composer.customStyle, text);
			await activate(page, composer.generateStyle);
			const error = page.locator('#composer-custom-style-error');
			await expect(error).toBeVisible();
			ctx.tries.push({
				text,
				message: (await error.textContent()) ?? '',
				sent: ctx.requests.bodies.length,
				onComposer: true,
			});
		}
	},
);

Then(
	'the text area shows {string}, nothing is sent, and the frame stays empty',
	async ({ page, ctx }, message: string) => {
		for (const attempt of ctx.tries ?? []) {
			expect(attempt.message).toBe(message);
			expect(attempt.sent).toBe(0);
		}
		const composer = new ComposerPage(page);
		await expect(composer.customStyle).toBeFocused();
		await expect(pictureOf(composer.custom)).toHaveCount(0);
	},
);

Given('I generated a style from {string}', async ({ page, ctx }, words: string) => {
	await chooseCustom(page);
	ctx.typed = words;
	await new ComposerPage(page).makeStyle(words);
});

When(
	'I change the description to {string} and press "Generate again"',
	async ({ page, ctx }, words: string) => {
		ctx.requests = await control(page, 'style');
		await new ComposerPage(page).makeStyle(words);
	},
);

Then(
	'the description is replaced by a new one made from {string}, and the picture by a new one',
	async ({ page, ctx }, words: string) => {
		const composer = new ComposerPage(page);
		await expect(composer.customStyle).toHaveValue(new RegExp(`^${words}, `));
		expect(JSON.parse(ctx.requests!.bodies.at(-1)!)).toMatchObject({ words });
		await expect(pictureOf(composer.custom)).toBeVisible();
	},
);

Given(
	'I generated a style from {string} and edited the description',
	async ({ page, ctx }, words: string) => {
		const composer = await chooseCustom(page);
		await composer.makeStyle(words);
		await composer.customStyle.press('End');
		await page.keyboard.type(', at night');
		ctx.typed = await composer.customStyle.inputValue();
	},
);

Given(
	'I chose the {string} comic style and typed {string}',
	async ({ page, ctx }, style: string, words: string) => {
		await setUpAi(page);
		const composer = new ComposerPage(page);
		await composer.goto();
		await composer.chooseStyle(style);
		await composer.enter(composer.customStyle, words);
		ctx.typed = words;
	},
);

When('I press "Generate style" and the AI fails', async ({ page, ctx }) => {
	ctx.requests = await control(page, 'style', { failFirst: 1 });
	await activate(page, new ComposerPage(page).generateStyle);
});

Then(
	`I see an error, never raw JSON or "Internal Error", "Describe your style" still reads {string} and the frame stays empty`,
	async ({ page }, words: string) => {
		const composer = new ComposerPage(page);
		const failed = page.getByRole('dialog').getByText(m.generationFailedStyleTitle(), {
			exact: true,
		});
		await expect(failed).toBeVisible();
		const text = (await page.getByRole('dialog').textContent()) ?? '';
		expect(text).not.toContain('Internal Error');
		expect(text).not.toMatch(/[{}]/);
		await expect(composer.customStyle).toHaveValue(words);
		await expect(pictureOf(composer.custom)).toHaveCount(0);
	},
);

Then('I can still make the comic with my own words', async ({ page, ctx }) => {
	const composer = new ComposerPage(page);
	await composer.enter(composer.source, ARTICLE);
	await composer.create();
	await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	ctx.comicUrl = page.url();
	expect((await stored(page, ctx)).customStyle).toBe(ctx.typed);
});

When(
	`I press "Generate style" and the description is made but the picture isn't`,
	async ({ page, ctx }) => {
		// The mock draws no picture for a prompt with this marker; the description holds the words.
		ctx.typed = 'neon mock-error:no-image';
		await new ComposerPage(page).startStyle(ctx.typed);
	},
);

Then(
	'"Describe your style" holds the new description, the frame stays empty, and I see {string}',
	async ({ page, ctx }, note: string) => {
		const composer = new ComposerPage(page);
		await expect(composer.customStyle).toHaveValue(new RegExp(`^${ctx.typed}, .+`));
		await expect(pictureOf(composer.custom)).toHaveCount(0);
		await expect(page.getByRole('status').filter({ hasText: note })).toBeVisible();
	},
);

/** The style fact in the comic's Comic details, as its definition reads. */
export async function expectStyleFact(page: Page, ctx: Ctx, style: string, description: string) {
	const { details } = await openDetails(page, ctx);
	const fact = details
		.getByRole('region', { name: m.readOnly() })
		.getByRole('definition')
		.filter({
			has: page.locator(`xpath=preceding-sibling::dt[normalize-space(.)="${m.detailsStyle()}"]`),
		});
	await expect(fact).toContainText(style);
	await expect(fact).toContainText(description);
	// Locked: shown as text, never as a field to change (REQ-97-4).
	await expect(details.getByRole('textbox', { name: m.detailsStyle() })).toHaveCount(0);
}

Then(
	'its Cover and settings show the style {string} with my description under it, locked',
	async ({ page, ctx }, style: string) => {
		await expectStyleFact(page, ctx, style, ctx.typed!);
	},
);

Then(
	'its Cover and settings show the style {string} with my edited description under it',
	async ({ page, ctx }, style: string) => {
		await expectStyleFact(page, ctx, style, ctx.typed!);
	},
);
