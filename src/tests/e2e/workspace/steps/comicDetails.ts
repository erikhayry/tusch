// Comic details and the image format (REQ-006, REQ-103-1, REQ-416-2, REQ-416-3).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic, ImageFormat } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { ARTICLE, createComic } from '../../createdComic';
import { gotoHydrated } from '../../gotoHydrated';
import { exportComicData, importFile } from '../../comicFile';
import { activate, chooseOption, tabTo, typeInto } from '../../keyboard';
import { comicOf, formatNamed, openComic, stored } from '../../panelImages';
import { LANDSCAPE, ReaderPage } from '../../reader/pages/readerPage';
import { STORY } from '../../steps/comics';
import { modeNamed } from '../../composer/pages/composerPage';
import { WorkspacePage } from '../pages/workspacePage';

/** A `comics_db` snapshot v1 saved before comics had an image format (src/tests/fixtures). */
const BEFORE_FORMATS = readFileSync(
	path.resolve(import.meta.dirname, '../../../fixtures/comics-db-v1.json'),
	'utf8',
);

/** Opens the comic's Cover and settings, from its workspace. */
export async function openDetails(page: Page, ctx: Ctx) {
	const workspace = await openComic(page, ctx);
	await workspace.openDetails();
	return workspace;
}

async function expectFormat(page: Page, ctx: Ctx, format: ImageFormat) {
	const workspace = await openDetails(page, ctx);
	await expect(workspace.formatRadio(format)).toHaveAttribute('aria-checked', 'true');
}

When(
	/^I make a comic from the article "([^"]*)" (?:without changing the format|in the format "([^"]*)")$/,
	async ({ page, ctx }, url: string, format: string | null) => {
		ctx.comicUrl = await createComic(
			page,
			format ? { source: url, format: modeNamed(format) } : { source: url },
		);
	},
);

Given(
	'my browser stores a comic saved before comics had an image format',
	async ({ page, ctx }) => {
		const { comics } = JSON.parse(BEFORE_FORMATS) as { comics: Comic[] };
		const [comic] = comics;
		expect(comic?.imageFormat).toBeUndefined();
		await page.addInitScript((raw) => {
			// Once per tab, so the app's own writes survive a reload.
			if (sessionStorage.getItem('seeded-v1')) {
				return;
			}
			sessionStorage.setItem('seeded-v1', '1');
			localStorage.setItem('comics_db', raw);
		}, BEFORE_FORMATS);
		ctx.comicUrl = `/comic/${comic?.id}`;
	},
);

When('I open it', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
});

Then(
	'its Cover and settings show the image format {string}',
	async ({ page, ctx }, name: string) => {
		await expectFormat(page, ctx, formatNamed(name));
	},
);

Then(
	/^its cover has (a portrait image and no landscape image|a portrait and a landscape image|a landscape image and no portrait one)$/,
	async ({ page, ctx }, cover: string) => {
		const image = (await stored(page, ctx)).cover;
		expect(Boolean(image?.portrait)).toBe(cover.startsWith('a portrait'));
		expect(Boolean(image?.landscape)).toBe(cover.includes('a landscape image'));
	},
);

Given('I set its image format to {string}', async ({ page, ctx }, name: string) => {
	await (await openComic(page, ctx)).setImageFormat(formatNamed(name));
});

When('I open its Cover and settings', async ({ page, ctx }) => {
	await openDetails(page, ctx);
});

/** Picks an image format in Cover and settings, where it applies at once, and reloads. */
async function chooseFormatAndReload(page: Page, ctx: Ctx, name: string) {
	const workspace = await openComic(page, ctx);
	if (!(await workspace.details.isVisible())) {
		await workspace.openDetails();
	}
	await workspace.chooseFormat(formatNamed(name));
	await gotoHydrated(page, page.url());
}

When(
	'I save {string} as its image format and reload the page',
	async ({ page, ctx }, name: string) => {
		await chooseFormatAndReload(page, ctx, name);
	},
);

When(
	'I choose {string} as its image format in Cover and settings and reload the page',
	async ({ page, ctx }, name: string) => {
		await chooseFormatAndReload(page, ctx, name);
	},
);

Then('its image format is {string}', async ({ page, ctx }, name: string) => {
	const format = formatNamed(name);
	expect((await stored(page, ctx)).imageFormat).toBe(format);
	await expectFormat(page, ctx, format);
	await expect(page.getByRole('status').filter({ hasText: m.imageFormatNotSaved() })).toHaveCount(
		0,
	);
});

// The comic's facts, its raw data and the looks of its boxes (REQ-027, REQ-105-1, REQ-297-1,
// REQ-372-4, REQ-498-1, REQ-498-4, REQ-540-6).

/** The sheet's "Read only" part, which holds what was fixed when the comic was made. */
const facts = (details: Locator) => details.getByRole('region', { name: m.readOnly() });

/** A fact's value by its label, among the locked facts. */
const fact = (details: Locator, label: string) =>
	facts(details)
		.getByRole('definition')
		.filter({
			has: details.page().locator(`xpath=preceding-sibling::dt[normalize-space(.)="${label}"]`),
		});

type BoxKind = 'caption' | 'speech';

/** "captions" or "speech bubbles", as a scenario names them. */
const kindNamed = (which: string): BoxKind => (which === 'captions' ? 'caption' : 'speech');

/** Each box's own-colour switch and colour code field (REQ-540). */
const OWN_COLOUR = {
	caption: { switch: m.ownCaptionColour, code: m.captionColourCode },
	speech: { switch: m.ownBubbleColour, code: m.speechColourCode },
} as const;

/** The comic's stored looks, as JSON, to see a write land. */
const storedLooks = async (page: Page, ctx: Ctx) =>
	JSON.stringify((await stored(page, ctx)).boxLooks ?? null);

/** Runs a change to the looks and waits until it is written: each applies at once (#806). */
async function written(page: Page, ctx: Ctx, change: () => Promise<void>) {
	const before = await storedLooks(page, ctx);
	await change();
	await expect.poll(() => storedLooks(page, ctx)).not.toBe(before);
}

/** Turns on a box's own colour and types its code, written on Enter. */
export async function giveOwnColour(page: Page, ctx: Ctx, kind: BoxKind, code: string) {
	const { details } = await openDetails(page, ctx);
	await written(page, ctx, () =>
		activate(page, details.getByRole('switch', { name: OWN_COLOUR[kind].switch() }), 'Space'),
	);
	await typeInto(page, details.getByRole('textbox', { name: OWN_COLOUR[kind].code() }), code);
	await page.keyboard.press('Enter');
	return details;
}

const lookPicker = (details: Locator, kind: BoxKind) =>
	details.getByRole('combobox', {
		name: kind === 'caption' ? m.captionLook() : m.speechBubbleLook(),
		exact: true,
	});

When(
	'I made a comic with {int} panels from the article {string}',
	async ({ page, ctx }, panels: number, url: string) => {
		ctx.comicUrl = await createComic(page, { source: url, panels: String(panels) });
	},
);

When('I reload its workspace', async ({ page, ctx }) => {
	await gotoHydrated(page, ctx.comicUrl!);
});

When('I open "View raw data" in its Cover and settings', async ({ page, ctx }) => {
	const workspace = await openDetails(page, ctx);
	await activate(page, workspace.details.getByRole('button', { name: m.viewRawData() }));
});

Then(
	/^it shows the comic's id, title and story as JSON, (and no source|and its source)$/,
	async ({ page, ctx }, source: string) => {
		const comic = await stored(page, ctx);
		const raw = JSON.parse(
			(await new WorkspacePage(page).details.locator('pre').textContent()) ?? '',
		) as Comic;
		expect(raw.id).toBe(comic.id);
		expect(raw.title).toBe(comic.title);
		expect(raw.story).toBe(STORY);
		if (source === 'and no source') {
			expect(raw.source).toBeUndefined();
		} else {
			expect(raw.source).toBe(ARTICLE);
		}
	},
);

Then(
	/^its Cover and settings show (the story and no source link|the link and the story)$/,
	async ({ page, ctx }, shown: string) => {
		const { details } = await openDetails(page, ctx);
		await expect(fact(details, m.detailsStory())).toHaveText(STORY);
		const link = fact(details, m.source()).getByRole('link');
		if (shown.startsWith('the link')) {
			await expect(link).toHaveAttribute('href', ARTICLE);
		} else {
			await expect(link).toHaveCount(0);
		}
	},
);

Then('they say {string}', async ({ page }, meta: string) => {
	await expect(
		facts(new WorkspacePage(page).details).getByText(meta, { exact: true }),
	).toBeVisible();
});

Then(
	'its Cover and settings show {string} {string} with a lock, not as a field I can edit',
	async ({ page, ctx }, label: string, value: string) => {
		const { details } = await openDetails(page, ctx);
		await expect(fact(details, label)).toHaveText(value);
		await expect(details.getByRole('textbox', { name: label })).toHaveCount(0);
		await expect(details.getByText(value, { exact: true })).toHaveCount(1);
	},
);

Then(
	'a comic made without instructions shows no {string} there',
	async ({ page, ctx }, label: string) => {
		ctx.comicUrl = await createComic(page, { source: ARTICLE });
		const { details } = await openDetails(page, ctx);
		await expect(fact(details, m.detailsStory())).toHaveCount(0);
		await expect(facts(details).getByRole('term').filter({ hasText: label })).toHaveCount(0);
	},
);

Then(
	'they show {string} as the look of captions and of speech bubbles',
	async ({ page }, look: string) => {
		const { details } = new WorkspacePage(page);
		await expect(lookPicker(details, 'caption')).toHaveText(look);
		await expect(lookPicker(details, 'speech')).toHaveText(look);
	},
);

When(
	/^I choose the "([^"]*)" look for (captions|speech bubbles) in Cover and settings$/,
	async ({ page, ctx }, look: string, which: string) => {
		const { details } = await openDetails(page, ctx);
		await written(page, ctx, () => chooseOption(page, lookPicker(details, kindNamed(which)), look));
	},
);

Then(
	'Cover and settings show {string} as the look of captions and {string} as the look of speech bubbles',
	async ({ page, ctx }, caption: string, speech: string) => {
		const { details } = await openDetails(page, ctx);
		await expect(lookPicker(details, 'caption')).toHaveText(caption);
		await expect(lookPicker(details, 'speech')).toHaveText(speech);
	},
);

When(
	/^I give the (captions|speech bubbles) my own colour "([^"]*)" in Cover and settings$/,
	async ({ page, ctx }, which: string, code: string) => {
		await giveOwnColour(page, ctx, kindNamed(which), code);
		if (/^#[0-9a-f]{6}$/i.test(code.trim())) {
			await expect
				.poll(async () => JSON.stringify((await stored(page, ctx)).boxLooks))
				.toContain(code.trim().toUpperCase());
		}
	},
);

Given('I gave the captions my own colour {string}', async ({ page, ctx }, code: string) => {
	await giveOwnColour(page, ctx, 'caption', code);
	await expect
		.poll(async () => (await stored(page, ctx)).boxLooks?.captionColour)
		.toBe(code.toUpperCase());
});

When('I turn off my own colour for captions in Cover and settings', async ({ page, ctx }) => {
	const { details } = await openDetails(page, ctx);
	const own = details.getByRole('switch', { name: OWN_COLOUR.caption.switch() });
	await expect(own).toBeChecked();
	await written(page, ctx, () => activate(page, own, 'Space'));
	await expect(own).not.toBeChecked();
});

Then('I see {string} next to the caption colour', async ({ page, ctx }, text: string) => {
	const field = new WorkspacePage(page).details.getByRole('textbox', {
		name: m.captionColourCode(),
	});
	await expect(field).toHaveAccessibleDescription(new RegExp(text.replace(/[.#]/g, '\\$&')));
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	expect((await stored(page, ctx)).boxLooks?.captionColour).toBeUndefined();
});

// Corner radius (#786)

/** "caption" or "speech bubbles", singular or plural, as a scenario names them. */
const radiusKind = (which: string): BoxKind => (which.startsWith('caption') ? 'caption' : 'speech');

const radiusSlider = (details: Locator, kind: BoxKind) =>
	details.getByRole('slider', {
		name: kind === 'caption' ? m.captionRadius() : m.speechRadius(),
	});

/** Moves a box's radius slider to `px` by the arrow keys, 1 px a press, each written at once. */
async function setRadius(page: Page, ctx: Ctx, kind: BoxKind, px: number) {
	const { details } = await openDetails(page, ctx);
	const slider = radiusSlider(details, kind);
	await tabTo(page, slider);
	const from = Number(await slider.getAttribute('aria-valuenow'));
	const key = px > from ? 'ArrowRight' : 'ArrowLeft';
	for (let step = 0; step < Math.abs(px - from); step++) {
		await page.keyboard.press(key);
	}
	await expect(slider).toHaveAttribute('aria-valuetext', m.radiusValue({ px: String(px) }));
	await expect.poll(async () => (await stored(page, ctx)).boxLooks?.[`${kind}Radius`]).toBe(px);
	return details;
}

Then(
	/^the (caption|speech bubble) corner radius shows (\d+) px, from the look$/,
	async ({ page, ctx }, which: string, px: string) => {
		const { details } = await openDetails(page, ctx);
		const slider = radiusSlider(details, radiusKind(which));
		await expect(slider).toHaveAttribute('aria-valuetext', m.radiusValue({ px }));
		await expect(slider).toHaveAccessibleDescription(m.radiusFromLook());
	},
);

When(
	/^I set the (captions?|speech bubbles?) corner radius to (\d+) px in Cover and settings$/,
	async ({ page, ctx }, which: string, px: string) => {
		await setRadius(page, ctx, radiusKind(which), Number(px));
	},
);

Given(
	/^I set the (caption|speech bubble) corner radius to (\d+) px$/,
	async ({ page, ctx }, which: string, px: string) => {
		await setRadius(page, ctx, radiusKind(which), Number(px));
	},
);

Given(
	'I set the caption corner radius to {int} px and exported its data',
	async ({ page, ctx }, px: number) => {
		await setRadius(page, ctx, 'caption', px);
		// The export is in the comic's own header, on the cover.
		await gotoHydrated(page, comicOf(ctx));
		ctx.exported = await exportComicData(page, comicOf(ctx));
	},
);

When(
	/^I choose "Use the look's corners" for (captions|speech bubbles) in Cover and settings$/,
	async ({ page, ctx }, which: string) => {
		const { details } = await openDetails(page, ctx);
		const corners = details.getByRole('group', {
			name: radiusKind(which) === 'caption' ? m.captionRadius() : m.speechRadius(),
		});
		await written(page, ctx, () =>
			activate(page, corners.getByRole('button', { name: m.useLookRadius() })),
		);
	},
);

Then(
	'Cover and settings show the caption corner radius as {int} px, set by me',
	async ({ page, ctx }, px: number) => {
		const { details } = await openDetails(page, ctx);
		const slider = radiusSlider(details, 'caption');
		await expect(slider).toHaveAttribute('aria-valuetext', m.radiusValue({ px: String(px) }));
		// Set by the user: the way back to the look's corners is offered, not "From the look".
		await expect(details.getByRole('button', { name: m.useLookRadius() })).toBeVisible();
	},
);

When(
	'I import that file in another browser and read the comic',
	async ({ browser, baseURL, ctx }) => {
		const context = await browser.newContext(baseURL === undefined ? {} : { baseURL });
		const another = await context.newPage();
		ctx.another = another;
		await gotoHydrated(another, '/');
		await importFile(another, ctx);
		await expect(another).toHaveURL(/\/comic\/[0-9a-f-]{36}(\?.*)?$/);
		ctx.comicUrl = new URL(another.url()).pathname;
		await another.setViewportSize(LANDSCAPE);
		await new ReaderPage(another, ctx.comicUrl).goto();
	},
);
