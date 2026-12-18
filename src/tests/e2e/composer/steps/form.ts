import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Then, When } from '../../bdd';
import { ARTICLE, setUpAi, submitComic } from '../../createdComic';
import { activate, typeInto } from '../../keyboard';
import { toRgb } from '../../app/pages/installedApp';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { STORY } from '../../steps/comics';
import { storedComics } from '../../storage';
import { ComposerPage } from '../pages/composerPage';

const composerOf = (page: Page, ctx: Ctx) => new ComposerPage(page, ctx.locale ?? 'en');

/** Spaces as Intl writes them in Swedish numbers, read as plain spaces. */
const plain = (text: string) => text.replace(/[\s\u00a0\u202f]+/g, ' ');

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Text inside a live region is read out on every change; a count must not be. */
const announced = (locator: Locator) =>
	locator.evaluate((el) => el.closest('[aria-live], [role="status"], [role="alert"]') !== null);

/** The composer is still open, and the library has the comics it had (none, unless a step counted). */
async function expectStillOnTheForm(page: Page, ctx: Ctx) {
	await expect(page).toHaveURL(/\/new(\?|$)/);
	expect(await storedComics(page)).toHaveLength(ctx.comicsBefore ?? 0);
}

When('I open the "Create New Comic" page', async ({ page, ctx }) => {
	await composerOf(page, ctx).goto();
});

When('I open the "Create New Comic" page and open "More options"', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	await composer.goto();
	await composer.openMoreOptions();
});

When('I open "More options"', async ({ page, ctx }) => {
	await composerOf(page, ctx).openMoreOptions();
});

// REQ-296-2

Then('the form ends with a "Create comic" button', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	const last = composer.form.locator('button, input, textarea, [role="radio"]').last();
	await expect(last).toHaveAccessibleName(m.createComicSubmit());
	await expect(last).toHaveAttribute('type', 'submit');
});

Then(
	'on a 390 px wide phone "Create comic" is in view without scrolling',
	async ({ page, ctx }) => {
		await page.setViewportSize({ width: 390, height: 844 });
		await composerOf(page, ctx).goto();
		await expect(composerOf(page, ctx).submit).toBeInViewport({ ratio: 1 });
	},
);

// REQ-296-3, REQ-307-1

Then('the "Source" field is described by {string}', async ({ page, ctx }, text: string) => {
	await expect(composerOf(page, ctx).source).toHaveAccessibleDescription(text);
});

Then('the source field shows no character count', async ({ page, ctx }) => {
	await expect(composerOf(page, ctx).source).toHaveAccessibleDescription(m.composerSourceHint());
});

When('I paste a story of 9,990 characters', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	await composer.enter(composer.source, 'x'.repeat(9_990));
});

Then(
	'the field shows {string}, as part of its description and not announced on each change',
	async ({ page, ctx }, count: string) => {
		const composer = composerOf(page, ctx);
		await expect(composer.source).toHaveAccessibleDescription(new RegExp(escape(count)));
		expect(await announced(page.getByText(count, { exact: true }))).toBe(false);
	},
);

Then('in Swedish it reads {string}', async ({ page, ctx }, count: string) => {
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.choose('Language', 'Svenska');
	ctx.locale = 'sv-se';
	const composer = composerOf(page, ctx);
	await composer.goto();
	await composer.enter(composer.source, 'x'.repeat(9_990));
	await expect.poll(async () => plain(await describe(composer.source))).toContain(count);
});

/** The field's accessible description, as a screen reader reads it. */
function describe(field: Locator) {
	return field.evaluate((el) =>
		(el.getAttribute('aria-describedby') ?? '')
			.split(' ')
			.map((id) => document.getElementById(id)?.textContent ?? '')
			.join(' '),
	);
}

Then(
	'above 10,000 the count turns red and "Create comic" is still rejected',
	async ({ page, ctx }) => {
		const composer = composerOf(page, ctx);
		await composer.enter(composer.source, 'x'.repeat(10_001));
		const count = composer.page.locator('#composer-source-count');
		const [red, green, blue] = await toRgb(
			page,
			await count.evaluate((el) => getComputedStyle(el).color),
		);
		expect(red, 'red').toBeGreaterThan(green);
		expect(red, 'red').toBeGreaterThan(blue);
		await composer.create();
		await expect(composer.source).toHaveAttribute('aria-invalid', 'true');
		await expectStillOnTheForm(page, ctx);
	},
);

// REQ-289-1, REQ-289-2

Then('"More options" is closed', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	await expect(composer.moreOptions).toHaveAttribute('aria-expanded', 'false');
	await expect(composer.panelCount).toHaveCount(0);
});

Then('"Number of panels" is empty, described by {string}', async ({ page, ctx }, hint: string) => {
	const composer = composerOf(page, ctx);
	await expect(composer.panelCount).toHaveValue('');
	await expect(composer.panelCount).toHaveAccessibleDescription(hint);
});

When(
	'I try to make a comic with {string} panels from the article {string}',
	async ({ page }, panels: string, url: string) => {
		await setUpAi(page);
		await submitComic(page, { source: url, panels });
	},
);

Then('I see {string} and no comic is made', async ({ page, ctx }, message: string) => {
	await expect(composerOf(page, ctx).form.getByText(message, { exact: true })).toBeVisible();
	await expectStillOnTheForm(page, ctx);
});

When('I set it to 3 and try again', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	await typeInto(page, composer.panelCount, '3');
	await composer.create();
});

Then('the message is gone', async ({ page }) => {
	await expect(page.getByText(m.createComicPanelCountError(), { exact: true })).toHaveCount(0);
	await expect(page).toHaveURL(/\/comic\//);
});

// REQ-007

const INVALID_SOURCES: Record<string, string> = {
	'neither a URL nor a story': '',
	'the URL "INVALID_URL"': 'INVALID_URL',
	'a story shorter than 20 characters': 'Too short',
	'a story longer than 10,000 characters': 'x'.repeat(10_001),
};

When(
	/^I try to make a comic with (neither a URL nor a story|the URL "INVALID_URL"|a story shorter than 20 characters|a story longer than 10,000 characters)$/,
	async ({ page }, input: string) => {
		await setUpAi(page);
		await submitComic(page, { source: INVALID_SOURCES[input] ?? '' });
	},
);

Then(
	'I see an error, never raw JSON or "Internal Error", I stay on the form and no comic is made',
	async ({ page, ctx }) => {
		const composer = composerOf(page, ctx);
		await expect(composer.source).toHaveAttribute('aria-invalid', 'true');
		const description = await describe(composer.source);
		expect(description).not.toMatch(/[{}]|Internal Error/);
		await expectStillOnTheForm(page, ctx);
	},
);

When('I fix it and try again', async ({ page, ctx }) => {
	const composer = composerOf(page, ctx);
	await composer.enter(composer.source, ARTICLE);
	await composer.create();
});

Then('the error is gone', async ({ page }) => {
	await expect(page).toHaveURL(/\/comic\//);
	await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
});

// REQ-201

const FIELDS = {
	'a story shorter than 20 characters': 'story',
	'an empty API key': 'key',
} as const;

/** The field a scenario submitted, in the language it is shown in. */
function fieldOf(page: Page, ctx: Ctx) {
	return ctx.field === 'key'
		? new SettingsPage(page, ctx.locale ?? 'en').keyInput
		: composerOf(page, ctx).source;
}

async function submitField(page: Page, ctx: Ctx, field: keyof typeof FIELDS) {
	ctx.field = FIELDS[field];
	if (ctx.field === 'key') {
		const settings = new SettingsPage(page, ctx.locale ?? 'en');
		await settings.goto();
		await typeInto(page, settings.keyInput, '');
		await activate(page, settings.saveKeyButton);
	} else {
		const composer = composerOf(page, ctx);
		await composer.goto();
		await composer.enter(composer.source, 'Too short');
		await composer.create();
	}
}

const SUBMIT =
	/^I submit(?:ted)? (a story shorter than 20 characters|an empty API key) on (?:the "Create New Comic" page|Settings)$/;
When(SUBMIT, async ({ page, ctx }, field: keyof typeof FIELDS) => submitField(page, ctx, field));

Then(
	"that field is marked invalid and its description says why, in my words, not the schema library's",
	async ({ page, ctx }) => {
		const field = fieldOf(page, ctx);
		await expect(field).toHaveAttribute('aria-invalid', 'true');
		const why = ctx.field === 'key' ? m.byokRequired() : m.createComicStoryTooShort({ min: 20 });
		await expect(field).toHaveAccessibleDescription(new RegExp(escape(why)));
		expect(await describe(field)).not.toMatch(/Expected|minLength|schema/i);
	},
);

Then('neither the field nor the error says {string}', async ({ page, ctx }, text: string) => {
	const field = fieldOf(page, ctx);
	await expect(field).toHaveAttribute('aria-invalid', 'true');
	expect(await describe(field)).not.toContain(text);
	await expect(page.getByText(text)).toHaveCount(0);
});

When('I correct it and submit again', async ({ page, ctx }) => {
	if (ctx.field === 'key') {
		const settings = new SettingsPage(page, ctx.locale ?? 'en');
		await settings.saveKey('sk-corrected-key');
	} else {
		const composer = composerOf(page, ctx);
		await composer.enter(composer.source, STORY);
		await composer.create();
	}
});

Then('the field is no longer marked invalid and its message is gone', async ({ page, ctx }) => {
	const field = fieldOf(page, ctx);
	await expect(field).not.toHaveAttribute('aria-invalid', 'true');
	const why = ctx.field === 'key' ? m.byokRequired() : m.createComicStoryTooShort({ min: 20 });
	await expect(page.getByText(why, { exact: true })).toHaveCount(0);
});
