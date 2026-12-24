import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { ARTICLE, setUpAi, submitComic } from '../../createdComic';
import { activate, chooseOption, typeInto } from '../../keyboard';
import { toRgb } from '../../app/pages/installedApp';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { KidsComposerPage } from '../../kidsComic';
import { STORY } from '../../steps/comics';
import { storedComics } from '../../storage';
import { LibraryPage } from '../../library/pages/libraryPage';
import { PORTRAIT } from '../../reader/pages/readerPage';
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

// REQ-296-2

Then(
	'"Create comic" ends the form, in view without scrolling, while the styles scroll',
	async ({ page, ctx }) => {
		const composer = composerOf(page, ctx);
		for (const width of ctx.widths ?? []) {
			await page.setViewportSize({ width, height: 844 });
			const last = composer.form.locator('button, input, textarea, [role="radio"]').last();
			await expect(last, `at ${width} px`).toHaveAccessibleName(m.createComicSubmit());
			await expect(last, `at ${width} px`).toHaveAttribute('type', 'submit');
			await expect(composer.submit, `at ${width} px`).toBeInViewport({ ratio: 1 });
			// Some style cards are out of view: the styles scroll, and Create comic stays.
			const cards = await composer.styleGroup.getByRole('radio').all();
			const shown = await Promise.all(
				cards.map((card) =>
					card.evaluate((el) => {
						const box = el.getBoundingClientRect();
						return box.top >= 0 && box.bottom <= window.innerHeight;
					}),
				),
			);
			expect(shown.includes(false), `at ${width} px`).toBe(true);
		}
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

Then(
	'"Number of panels" shows without opening anything, empty, described by {string}',
	async ({ page, ctx }, hint: string) => {
		const composer = composerOf(page, ctx);
		await expect(composer.panelCount).toBeVisible();
		await expect(composer.panelCount).toHaveValue('');
		await expect(composer.panelCount).toHaveAccessibleDescription(hint);
	},
);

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

// REQ-789-1, REQ-789-2: New comic is a dialog over the library.

/** New comic is open on that kind, with the library underneath it. */
async function expectOverLibrary(page: Page, ctx: Ctx, title: string, kind: string) {
	const composer = composerOf(page, ctx);
	await expect(page).toHaveURL(/\/new(\?|$)/);
	await expect(page.getByRole('dialog', { name: title })).toBeVisible();
	await expect(new LibraryPage(page).wayToStart(kind)).toBeAttached();
	await expect(composer.kind(kind)).toHaveAttribute('aria-selected', 'true');
}

Then(
	'a {string} dialog opens over my library with {string} chosen and focus in {string}',
	async ({ page, ctx }, title: string, kind: string, field: string) => {
		await expectOverLibrary(page, ctx, title, kind);
		await expect(composerOf(page, ctx).dialog.getByLabel(field, { exact: true })).toBeFocused();
	},
);

// New comic's or Settings' Close (#789, #793).
When('I close it', async ({ page }) => {
	const dialog = page.getByRole('dialog');
	await activate(page, dialog.getByRole('button', { name: m.close(), exact: true }));
	await expect(dialog).toHaveCount(0);
});

// After a reload New comic opened from its address, with no trigger to give focus back to (#838).
When(/^I close it with (Escape|"Close")$/, async ({ page }, how: string) => {
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	if (how === 'Escape') {
		await page.keyboard.press('Escape');
	} else {
		await activate(page, dialog.getByRole('button', { name: m.close(), exact: true }));
	}
	await expect(dialog).toHaveCount(0);
});

Then('I see my library, with focus on {string}', async ({ page }, name: string) => {
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('dialog')).toHaveCount(0);
	const library = new LibraryPage(page);
	// A way to start opened New comic; the side panel's link opened Settings.
	await expect(
		library.wayToStart(name).or(library.side.getByRole('link', { name, exact: true })),
	).toBeFocused();
});

Given('I opened New comic on {string} from my library', async ({ page, ctx }, kind: string) => {
	await new LibraryPage(page).goto();
	await activate(page, new LibraryPage(page).wayToStart(kind));
	await expectOverLibrary(page, ctx, m.newComic(), kind);
});

Then(
	'the {string} dialog opens over my library with {string} chosen',
	async ({ page, ctx }, title: string, kind: string) => {
		await expectOverLibrary(page, ctx, title, kind);
	},
);

// REQ-789-3, REQ-792-1: Create comic and Start writing say what is missing, and can still be
// pressed.

/** The footer's button, the line it shows while something is missing, and its AI mark (#1027). */
const footer = (page: Page, ctx: Ctx, name: string) =>
	name === m.kidsStartWriting()
		? { button: new KidsComposerPage(page).startWriting, line: m.missingKidsFields(), mark: '' }
		: { button: composerOf(page, ctx).submit, line: m.missingSource(), mark: m.usesAi() };

Then(
	/^"(Create comic|Start writing)" looks dimmed, with "([^"]*)" above it$/,
	async ({ page, ctx }, name: string, line: string) => {
		const { button, mark } = footer(page, ctx, name);
		await expect(button).toHaveCSS('border-style', 'dashed');
		// Write it yourself asks for a title, and uses no AI.
		const uses = line === m.missingTitle() ? '' : mark;
		await expect(button).toHaveAccessibleDescription(`${line} ${uses}`.trim());
		const above = await page.getByRole('dialog').getByText(line, { exact: true }).boundingBox();
		const box = await button.boundingBox();
		expect(above!.y + above!.height).toBeLessThanOrEqual(box!.y);
	},
);

Then('"Source" is marked invalid and says why, and no comic is made', async ({ page, ctx }) => {
	const { source } = composerOf(page, ctx);
	await expect(source).toHaveAttribute('aria-invalid', 'true');
	await expect(source).toHaveAccessibleDescription(new RegExp(escape(m.createComicSourceHint())));
	await expectStillOnTheForm(page, ctx);
});

When('I type a story of {int} characters', async ({ page, ctx }, length: number) => {
	const composer = composerOf(page, ctx);
	await composer.enter(composer.source, 'x'.repeat(length));
});

Then(
	/^"(Create comic|Start writing)" no longer looks dimmed and the line is gone$/,
	async ({ page, ctx }, name: string) => {
		const { button, line, mark } = footer(page, ctx, name);
		await expect(button).toHaveCSS('border-style', 'solid');
		await expect(button).toHaveAccessibleDescription(mark);
		await expect(page.getByRole('dialog').getByText(line, { exact: true })).toHaveCount(0);
	},
);

// REQ-790-1, REQ-790-2: typed text stays when the kind changes.

const KINDS = {
	'Full comic': 'full',
	'Quick strip': 'strip',
	'Write it yourself': 'written',
	'Kids comic': 'kids',
} as const;

const kindOf = (name: string) => KINDS[name as keyof typeof KINDS];

Given(
	'I opened the "Create New Comic" page and typed a story of {int} characters in "Source"',
	async ({ page, ctx }, length: number) => {
		const composer = composerOf(page, ctx);
		await composer.goto();
		ctx.typed = STORY.slice(0, length);
		await composer.enter(composer.source, ctx.typed);
	},
);

When(
	/^I choose "Write it yourself", type the title "([^"]*)", then choose "Quick strip" and then "Full comic"$/,
	async ({ page, ctx }, title: string) => {
		const composer = composerOf(page, ctx);
		await composer.chooseMode('written');
		await typeInto(page, composer.title, title);
		await composer.chooseMode('strip');
		await composer.chooseMode('full');
	},
);

When(
	/^I choose "(Full comic|Quick strip|Write it yourself|Kids comic)"$/,
	async ({ page, ctx }, kind: string) => {
		await composerOf(page, ctx).chooseMode(kindOf(kind));
	},
);

// New episode's comic, in its picker (#791).
When('I choose {string} in "Characters from"', async ({ page, ctx }, title: string) => {
	const picker = composerOf(page, ctx).dialog.getByRole('combobox', { name: m.charactersFrom() });
	await chooseOption(page, picker, title);
	await expect(picker).toHaveText(title);
});

Then('"Source" still holds my story', async ({ page, ctx }) => {
	await expect(composerOf(page, ctx).source).toHaveValue(ctx.typed ?? '');
});

Then('"Title" still holds {string}', async ({ page, ctx }, title: string) => {
	await expect(composerOf(page, ctx).title).toHaveValue(title);
});

// REQ-1006-1

When('I choose {string} from the ways to start on a phone', async ({ page }, kind: string) => {
	await page.setViewportSize(PORTRAIT);
	const library = new LibraryPage(page);
	await library.goto();
	await activate(page, library.wayToStart(kind));
});

Then(
	'the title "New comic", "Close" and the kinds of comic are in view, and no field has the cursor',
	async ({ page }) => {
		const { dialog, modes } = new ComposerPage(page);
		await expect(dialog.getByRole('button', { name: m.close(), exact: true })).toBeFocused();
		await expect(dialog.getByRole('heading', { name: m.newComic(), exact: true })).toBeInViewport();
		await expect(modes).toBeInViewport({ ratio: 1 });
	},
);
