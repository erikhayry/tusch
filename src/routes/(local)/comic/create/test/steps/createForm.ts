import { m } from '#lib/paraglide/messages.js';
import { baseLocale, locales, localizeHref, type Locale } from '#lib/paraglide/runtime.js';
import { expect, type Page } from '@playwright/test';
import { Given, Then, When, type Ctx } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { storedComics } from '../../../../../../tests/e2e/storage';
import { createComic } from '../../../../../../tests/e2e/createdComic';
import { CreatePage as SettingsPage } from '../../../../../settings/test/utils/createPage';
import { CreatePage } from '../utils/createPage';

const PHONE = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 800 };
const SWEDISH: Locale = locales.find((locale) => locale !== baseLocale) ?? baseLocale;
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const ARTICLE = 'https://example.com/article';
const VALID_STORY = 'A lighthouse keeper finds a message in a bottle.';
const TOO_SHORT = 'too short';
// What the schema library says when a field has no message of ours (Zod's default copy).
const LIBRARY_DEFAULT = /too small|expected|invalid input/i;
const GENERIC_ENGLISH = /submitted values are invalid/i;

/** The language the user is reading, from the page's path (an English path has no prefix). */
function currentLocale(page: Page): Locale {
	return new URL(page.url()).pathname.startsWith(`/${SWEDISH}`) ? SWEDISH : baseLocale;
}

async function openCreatePage(page: Page, locale: Locale = baseLocale) {
	await gotoHydrated(page, localizeHref('/comic/create', { locale }));
	return new CreatePage(page, locale);
}

const colorOf = (locator: ReturnType<Page['locator']>) =>
	locator.evaluate((el) => getComputedStyle(el).color);

/** Resolve a design token to the colour the browser computes for it. */
const tokenColor = (page: Page, token: string) =>
	page.evaluate((name) => {
		const probe = document.createElement('span');
		probe.style.color = `var(${name})`;
		document.body.append(probe);
		const color = getComputedStyle(probe).color;
		probe.remove();
		return color;
	}, token);

// REQ-296-1

When(
	'I open the "Create New Comic" page on a phone, then on a wide screen',
	async ({ page, ctx }) => {
		ctx.backLinkAbove = [];
		for (const viewport of [PHONE, WIDE]) {
			await page.setViewportSize(viewport);
			const createPage = await openCreatePage(page);
			const back = page.getByRole('main').getByRole('link', { name: m.backToComics() });
			await expect(back).toBeVisible();
			const backBox = await back.boundingBox();
			const headingBox = await createPage.heading.boundingBox();
			ctx.backLinkAbove.push((backBox?.y ?? Infinity) < (headingBox?.y ?? 0));
		}
	},
);

Then('a "Back to comics" link sits above the heading', async ({ ctx }) => {
	expect(ctx.backLinkAbove).toEqual([true, true]);
});

Then('it opens my library', async ({ page }) => {
	for (const viewport of [PHONE, WIDE]) {
		await page.setViewportSize(viewport);
		await openCreatePage(page);
		const back = page.getByRole('main').getByRole('link', { name: m.backToComics() });
		await activate(page, back);
		await expect(page).toHaveURL(/\/$/);
	}
});

// REQ-296-2

Then(
	'the form ends with "Needs an OpenAI key" and a "Settings" link that opens Settings',
	async ({ page }) => {
		const form = page.locator('form');
		await expect(form.getByText(m.createComicNeedsKey())).toBeVisible();
		const settings = form.getByRole('link', { name: m.settings() });
		await activate(page, settings);
		await expect(page).toHaveURL(/\/settings$/);
	},
);

Then('a "Cancel" link that opens my library and makes no comic', async ({ page }) => {
	const createPage = await openCreatePage(page);
	const before = (await storedComics(page)).length;
	await activate(page, page.locator('form').getByRole('link', { name: m.cancel() }));
	await expect(page).toHaveURL(/\/$/);
	expect((await storedComics(page)).length).toBe(before);
	await expect(createPage.heading).toBeHidden();
});

Then('a "Create comic" button', async ({ page }) => {
	const createPage = await openCreatePage(page);
	await expect(createPage.submitButton).toBeVisible();
});

Then('on a 390 px wide phone "Create comic" is in view without scrolling', async ({ page }) => {
	await page.setViewportSize(PHONE);
	const createPage = await openCreatePage(page);
	await expect(page.getByRole('main')).toBeVisible();
	expect(await page.evaluate(() => window.scrollY)).toBe(0);
	await expect(createPage.submitButton).toBeInViewport({ ratio: 1 });
});

// REQ-296-3

Then('{string} is described by {string}', async ({ page }, label: string, description: string) => {
	const field = page.getByRole('textbox', { name: label, exact: true });
	const escaped = description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	await expect(field).toHaveAccessibleDescription(new RegExp(`^${escaped}`));
});

// REQ-307-1

Then('the story field shows {string} beside its label', async ({ page }, count: string) => {
	const createPage = new CreatePage(page);
	await expect(createPage.storyCount).toHaveText(count);
	const label = await page.getByText(m.yourStory(), { exact: false }).first().boundingBox();
	const box = await createPage.storyCount.boundingBox();
	expect(label && box && box.x > label.x + label.width).toBe(true);
});

When('I type and paste a story', async ({ page, ctx }) => {
	const createPage = new CreatePage(page);
	// Empty it first, then type key by key and paste the rest, so both inputs are counted.
	await createPage.pasteStory('');
	await page.keyboard.press('Delete');
	await page.keyboard.type('hello');
	await page.keyboard.insertText(' world');
	ctx.storyLength = 'hello world'.length;
});

Then(
	"the count follows it, as part of the field's description and not announced on each change",
	async ({ page, ctx }) => {
		const createPage = new CreatePage(page);
		const count = `${ctx.storyLength} of 10,000`;
		await expect(createPage.storyCount).toHaveText(count);
		await expect(createPage.storyInput).toHaveAccessibleDescription(
			`${m.createComicStoryHint()} ${count}`,
		);
		await expect(createPage.storyInput).toHaveAccessibleName(`${m.yourStory()} ${m.optional()}`);
		const live = await createPage.storyCount.evaluate(
			(el) => el.closest('[aria-live], [role="status"], [role="alert"], output') !== null,
		);
		expect(live).toBe(false);
	},
);

Then('in Swedish it reads like {string}', async ({ page }, text: string) => {
	await openCreatePage(page, SWEDISH);
	const spaces = '[\\s\\u00a0\\u202f]';
	const pattern = text.split(' ').join(spaces);
	await expect(page.getByText(new RegExp(`^${pattern}$`))).toBeVisible();
});

Then('above 10,000 the count turns red and "Create comic" is still rejected', async ({ page }) => {
	const createPage = await openCreatePage(page);
	const before = (await storedComics(page)).length;
	const muted = await tokenColor(page, '--muted-foreground');
	const danger = await tokenColor(page, '--destructive');
	expect(muted).not.toBe(danger);

	await createPage.pasteStory('x'.repeat(10_000));
	await expect(createPage.storyCount).toHaveText('10,000 of 10,000');
	await expect.poll(() => colorOf(createPage.storyCount)).toBe(muted);

	await createPage.pasteStory('x'.repeat(10_001));
	await expect(createPage.storyCount).toHaveText('10,001 of 10,000');
	await expect.poll(() => colorOf(createPage.storyCount)).toBe(danger);

	await createPage.submit();
	await expect(createPage.error).toBeVisible();
	await expect(page).toHaveURL(/\/comic\/create$/);
	expect((await storedComics(page)).length).toBe(before);
});

// REQ-289-1

Then(
	'{string} sits between the story and the comic style, empty, with the hint {string}',
	async ({ page }, label: string, hint: string) => {
		const field = page.getByRole('spinbutton', { name: label, exact: true });
		await expect(field).toBeVisible();
		await expect(field).toHaveValue('');
		await expect(field).toHaveAccessibleDescription(hint);
		// The style choice posts through the radio group's one hidden input (shadcn-svelte, #451).
		const fields = page.locator(
			'form[action$="create-comic"] :is(input[name="url"], textarea, input[type="number"], input[name="style"])',
		);
		const names = ['url', 'story', 'comicInstructions', 'panelCount', 'style'];
		await expect(fields).toHaveCount(names.length);
		for (const [index, name] of names.entries()) {
			await expect(fields.nth(index)).toHaveAttribute('name', name);
		}
	},
);

When(
	'I make a comic with {int} panels from the article {string}',
	async ({ page }, panels: number, url: string) => {
		await createComic(page, url, { panels });
	},
);

Then('its comic page lists {int} panels', async ({ page }, panels: number) => {
	await expect(page).toHaveURL(COMIC_URL);
	await expect(page.locator('ul[aria-labelledby="panels"] > li')).toHaveCount(panels);
});

// REQ-506-1

When(
	'I make a comic from the article {string} and leave {string} empty',
	async ({ page }, url: string, label: string) => {
		const createPage = await openCreatePage(page);
		expect(label).toBe(`${m.createComicPanelCount()} ${m.optional()}`);
		await expect(createPage.panelCountInput).toHaveValue('');
		await createPage.fillUrl(url);
		await createPage.submit();
	},
);

Then(
	'the comic is made, and its comic page lists the panels the AI chose, from 1 to 30',
	async ({ page }) => {
		await expect(page).toHaveURL(COMIC_URL);
		const panels = page.locator('ul[aria-labelledby="panels"] > li');
		await expect(panels.first()).toBeVisible();
		const count = await panels.count();
		expect(count).toBeGreaterThanOrEqual(1);
		expect(count).toBeLessThanOrEqual(30);
	},
);

// REQ-289-2

When(
	'I try to make a comic with {string} panels from the article {string}',
	async ({ page }, count: string, url: string) => {
		const createPage = await openCreatePage(page);
		await createPage.fillUrl(url);
		await createPage.setPanelCount(count);
		await createPage.submitToServer();
	},
);

Then('I see {string} and no comic is made', async ({ page, ctx }, message: string) => {
	const createPage = new CreatePage(page);
	await expect(createPage.error).toContainText(message);
	// A form started from a comic keeps its `?from=` query after a failed submit.
	await expect(page).toHaveURL(/\/comic\/create(\?.*)?$/);
	// A step that made a comic first says how many there were; otherwise the library is empty.
	expect(await storedComics(page)).toHaveLength(ctx.comicsBefore ?? 0);
});

When('I set it to {int} and try again', async ({ page }, count: number) => {
	const createPage = new CreatePage(page);
	await createPage.setPanelCount(String(count));
	await createPage.submit();
});

Then('the message is gone', async ({ page }) => {
	await expect(page).toHaveURL(COMIC_URL);
	await expect(new CreatePage(page).error).toBeHidden();
});

// REQ-007

When(
	/^I try to make a comic with (neither a URL nor a story|the URL "INVALID_URL"|a story shorter than 20 characters|a story longer than 10,000 characters)$/,
	async ({ page }, input: string) => {
		const createPage = await openCreatePage(page);
		if (input.startsWith('the URL')) {
			await createPage.fillUrl('INVALID_URL');
		} else if (input.includes('shorter')) {
			await createPage.pasteStory('Too short story');
		} else if (input.includes('longer')) {
			await createPage.pasteStory('x'.repeat(10_001));
		}
		await createPage.submit();
	},
);

Then(
	'I see an error, never raw JSON or "Internal Error", I stay on the form and no comic is made',
	async ({ page }) => {
		const { error } = new CreatePage(page);
		await expect(error).toBeVisible();
		await expect(error).not.toContainText('{');
		await expect(error).not.toContainText('Internal Error');
		await expect(page).toHaveURL(/\/comic\/create$/);
		expect(await storedComics(page)).toHaveLength(0);
	},
);

When('I fix it and try again', async ({ page }) => {
	const createPage = new CreatePage(page);
	await typeInto(page, createPage.storyInput, '');
	await createPage.fillUrl(ARTICLE);
	await createPage.submit();
});

Then('the error is gone', async ({ page }) => {
	await expect(page).toHaveURL(COMIC_URL);
	await expect(new CreatePage(page).error).toBeHidden();
});

// REQ-201-1, REQ-201-2, REQ-201-3

const FIELDS = 'a story shorter than 20 characters|an empty API key';
const PAGES = 'the "Create New Comic" page|Settings';

/** Submit what the field's row names on its page, in the language the user is reading. */
async function submitRejected(page: Page, ctx: Ctx, field: string) {
	const locale = currentLocale(page);
	ctx.rejectedField = field.includes('story') ? 'story' : 'key';
	if (ctx.rejectedField === 'story') {
		const createPage = await openCreatePage(page, locale);
		await createPage.pasteStory(TOO_SHORT);
		await createPage.submitToServer();
		return;
	}
	await gotoHydrated(page, localizeHref('/settings', { locale }));
	await new SettingsPage(page, locale).submit('');
}

When(new RegExp(`^I submit (${FIELDS}) on (?:${PAGES})$`), async ({ page, ctx }, field: string) => {
	await submitRejected(page, ctx, field);
});

Given(
	new RegExp(`^I submitted (${FIELDS}) on (?:${PAGES})$`),
	async ({ page, ctx }, field: string) => {
		await submitRejected(page, ctx, field);
		const input =
			ctx.rejectedField === 'story'
				? new CreatePage(page).storyInput
				: new SettingsPage(page).keyInput;
		await expect(input).toHaveAttribute('aria-invalid', 'true');
	},
);

Then(
	"that field is marked invalid and its description says why, in my words, not the schema library's",
	async ({ page, ctx }) => {
		if (ctx.rejectedField === 'story') {
			const createPage = new CreatePage(page);
			await expect(createPage.storyInput).toHaveAttribute('aria-invalid', 'true');
			// The field points at its hint, its count and now its own error message.
			await expect
				.poll(() =>
					createPage.storyInput.evaluate(
						(el) => (el.getAttribute('aria-describedby') ?? '').split(' ').length,
					),
				)
				.toBeGreaterThan(2);
			await expect(createPage.storyInput).not.toHaveAccessibleDescription(LIBRARY_DEFAULT);
			await expect(page).toHaveURL(/\/comic\/create$/);
			expect(await storedComics(page)).toHaveLength(0);
			return;
		}
		const settings = new SettingsPage(page);
		await expect(settings.keyInput).toHaveAttribute('aria-invalid', 'true');
		await expect(settings.keyInput).not.toHaveAccessibleDescription(LIBRARY_DEFAULT);
		await expect(settings.keyInput).toHaveAccessibleDescription(/\S/);
		await expect(settings.error).not.toContainText(GENERIC_ENGLISH);
	},
);

Then(
	'neither the field nor the error says "Submitted values are invalid"',
	async ({ page, ctx }) => {
		if (ctx.rejectedField === 'story') {
			const createPage = new CreatePage(page, SWEDISH);
			await expect(createPage.storyInput).toHaveAttribute('aria-invalid', 'true');
			await expect(createPage.storyInput).not.toHaveAccessibleDescription(LIBRARY_DEFAULT);
			await expect(createPage.storyInput).not.toHaveAccessibleDescription(GENERIC_ENGLISH);
			await expect(createPage.error).not.toContainText(GENERIC_ENGLISH);
			return;
		}
		const settings = new SettingsPage(page, SWEDISH);
		await expect(settings.keyInput).toHaveAttribute('aria-invalid', 'true');
		await expect(settings.error).toContainText(/\S/);
		await expect(settings.error).not.toContainText(GENERIC_ENGLISH);
		await expect(settings.keyInput).not.toHaveAccessibleDescription(GENERIC_ENGLISH);
	},
);

When('I correct it and submit again', async ({ page, ctx }) => {
	if (ctx.rejectedField === 'story') {
		const createPage = new CreatePage(page);
		await createPage.pasteStory(VALID_STORY);
		// A bad panel count keeps the request failing, so the form stays on screen.
		await createPage.setPanelCount('0');
		await createPage.submit();
		await expect(createPage.error).toContainText(m.createComicPanelCountError());
		return;
	}
	await new SettingsPage(page).submit();
});

Then('the field is no longer marked invalid and its message is gone', async ({ page, ctx }) => {
	if (ctx.rejectedField === 'story') {
		const createPage = new CreatePage(page);
		await expect(createPage.storyInput).not.toHaveAttribute('aria-invalid', 'true');
		await expect(createPage.storyInput).toHaveAccessibleDescription(
			new RegExp(`^${m.createComicStoryHint()} [\\d,]+ of 10,000$`),
		);
		return;
	}
	const settings = new SettingsPage(page);
	await expect(settings.successMessage).toBeVisible();
	await expect(settings.keyInput).toHaveCount(0);
});
