// A new comic with an earlier comic's characters: the New episode tab (REQ-499, REQ-581).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { Given, Then, When, type Ctx } from '../../bdd';
import { createComic } from '../../createdComic';
import { makeEpisode, newEpisodeLink, startEpisode } from '../../episodes';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { stored } from '../../panelImages';
import { control } from '../../requests';
import { STORY } from '../../steps/comics';
import { storedComic, storedComics } from '../../storage';
import { WorkspacePage } from '../../workspace/pages/workspacePage';
import { castLinks } from '../../workspace/steps/cast';
import { activityCard } from '../../activityCard';
import { LibraryPage } from '../../library/pages/libraryPage';
import { ComposerPage } from '../pages/composerPage';

/** The earlier comic, as it was before the scenario made its next episode. */
const earlier = (ctx: Ctx) => ctx.before as Comic;

/** The body of the last create-comic request. */
const lastRequest = (ctx: Ctx) =>
	JSON.parse(ctx.requests!.bodies.at(-1)!) as {
		storyKind?: string;
		previousPanels?: unknown[];
		previousCharacters?: unknown[];
	};

const FORMATS = {
	'Portrait and landscape': 'both',
	Portrait: 'portrait',
	Landscape: 'landscape',
} as const;

/** "Characters from" and the earlier comic's title, above the composer's tabs. */
const charactersFrom = (page: Page) =>
	page.getByRole('dialog').getByText(m.charactersFrom(), { exact: true }).locator('xpath=..');

// REQ-499-1, REQ-791: New episode in the New comic dialog.

/** The characters a new episode takes, listed under "Characters from" (#791). */
const castOf = (page: Page, title: string) =>
	page.getByRole('dialog').getByRole('list', { name: m.charactersFromTitle({ title }) });

When('I open its comic page and choose "New episode"', async ({ page, ctx }) => {
	await startEpisode(page, ctx);
});

/** The New comic dialog is open over the comic on New episode, from that comic (#791). */
async function expectEpisodeDialog(page: Page, ctx: Ctx) {
	const comic = earlier(ctx);
	const composer = new ComposerPage(page);
	await expect(composer.dialog).toBeVisible();
	// The comic stays open under the dialog (#791).
	await expect(new WorkspacePage(page).title).toBeAttached();
	await expect(composer.newEpisode).toHaveAttribute('aria-selected', 'true');
	await expect(charactersFrom(page)).toHaveText(`${m.charactersFrom()} ${comic.title}`);
	return comic;
}

Then(
	`the "New comic" dialog opens over the comic on "New episode", with "Characters from" and the comic's title at the top, and its characters`,
	async ({ page, ctx }) => {
		const comic = await expectEpisodeDialog(page, ctx);
		await expect(castOf(page, comic.title).getByRole('listitem')).toHaveText(
			comic.characters.map(({ name }) => name),
		);
	},
);

// REQ-807-3: from the chosen character's "New episode with this cast".

Then(
	`the "New comic" dialog opens over the comic on "New episode", with "Characters from" and the comic's title`,
	async ({ page, ctx }) => {
		await expectEpisodeDialog(page, ctx);
	},
);

When('I open New episode from its comic page and close it', async ({ page, ctx }) => {
	const link = await newEpisodeLink(page);
	// From 48em it is on a chosen character, so that is where the comic was left (#807).
	ctx.openedFrom = page.url();
	await activate(page, link);
	const composer = new ComposerPage(page);
	await expect(composer.dialog).toBeVisible();
	await activate(page, composer.dialog.getByRole('button', { name: m.close(), exact: true }));
	await expect(composer.dialog).toHaveCount(0);
});

/** Panel 1's image, still being made under the dialog, then made (#791). */
async function expectImageGoesOn(page: Page, ctx: Ctx) {
	await expect(activityCard(page, 'panel', 'running')).toBeVisible();
	expect(ctx.requests?.aborted).toHaveLength(0);
	ctx.requests?.finish();
	await expect(new WorkspacePage(page).image).toBeVisible({ timeout: 30_000 });
}

Then(
	"I am back on the comic's panel 1, and its image is still being made until it appears",
	async ({ page, ctx }) => {
		await expect(page).toHaveURL(/\/comic\/[^/]+\/panel\//);
		await expectImageGoesOn(page, ctx);
	},
);

Then(
	"I am back on the comic where I opened it, and panel 1's image is still being made until it appears",
	async ({ page, ctx }) => {
		await expect(page).toHaveURL(ctx.openedFrom!);
		await expectImageGoesOn(page, ctx);
	},
);

Given(
	'I made a second comic, titled {string}, from a story',
	async ({ page, ctx }, title: string) => {
		ctx.comicUrl = await createComic(page, { source: STORY });
		await new WorkspacePage(page).rename(title);
		await expect.poll(async () => (await storedComic(page, page.url())).title).toBe(title);
	},
);

When('I choose "New episode" from my library\'s ways to start', async ({ page }) => {
	const library = new LibraryPage(page);
	await library.goto();
	await activate(page, library.wayToStart(m.newEpisode()));
});

Then(
	'the "New comic" dialog opens on "New episode", asking "Characters from" with my comics, the newest first',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await expect(composer.dialog).toBeVisible();
		await expect(composer.newEpisode).toHaveAttribute('aria-selected', 'true');
		const picker = composer.dialog.getByRole('combobox', { name: m.charactersFrom() });
		await expect(picker).toHaveText(m.pickEpisodeComic());
		await tabTo(page, picker);
		await page.keyboard.press('Enter');
		const comics = (await storedComics(page)) as Comic[];
		const titles = comics.map(({ title }) => title).toReversed();
		await expect(page.getByRole('option')).toHaveText(titles);
		// Escape closes the list and leaves New comic open.
		await page.keyboard.press('Escape');
		await expect(page.getByRole('option')).toHaveCount(0);
		await expect(composer.dialog).toBeVisible();
	},
);

Then('it shows the characters of {string}', async ({ page }, title: string) => {
	const comic = ((await storedComics(page)) as Comic[]).find((each) => each.title === title)!;
	await expect(page).toHaveURL(new RegExp(`episodeOf=${comic.id}`));
	await expect(castOf(page, title).getByRole('listitem')).toHaveText(
		comic.characters.map(({ name }) => name),
	);
});

Then('making the comic adds it to the stack of {string}', async ({ page, ctx }, title: string) => {
	// The key is saved already: the scenario's comics were made with it.
	ctx.requests = await control(page, 'comic');
	await new ComposerPage(page).create();
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/, { timeout: 30_000 });
	await expect(new WorkspacePage(page).title).toBeVisible();
	const library = new LibraryPage(page);
	await library.goto();
	const episodes = await library.openSeries(title);
	await expect(
		episodes.getByRole('listitem').filter({ has: page.getByRole('heading') }),
	).toHaveCount(2);
});

When('I open my library and choose "New episode" from the ways to start', async ({ page }) => {
	const library = new LibraryPage(page);
	await library.goto();
	await activate(page, library.wayToStart(m.newEpisode()));
});

Then(
	/^it says "([^"]*)" and "Create comic" can't make anything$/,
	async ({ page }, line: string) => {
		const composer = new ComposerPage(page);
		await expect(composer.submit).toHaveAccessibleDescription(line);
		await activate(page, composer.submit);
		await expect(composer.dialog).toBeVisible();
		expect(await storedComics(page)).toHaveLength(0);
	},
);

// REQ-499-2

Given(
	/^I made a comic in the "([^"]*)" style with "(Portrait and landscape|Portrait|Landscape)" images$/,
	async ({ page, ctx }, style: string, format: keyof typeof FORMATS) => {
		ctx.comicUrl = await createComic(page, {
			source: 'https://example.com/article',
			style,
			format: FORMATS[format],
		});
	},
);

When('I start a new comic with its characters', async ({ page, ctx }) => {
	await startEpisode(page, ctx);
});

Then(
	/^"([^"]*)" and "([^"]*)" are chosen on the form$/,
	async ({ page }, style: string, format: string) => {
		const composer = new ComposerPage(page);
		await expect(composer.styleGroup.getByRole('radio', { name: style })).toHaveAttribute(
			'aria-checked',
			'true',
		);
		await expect(composer.formatGroup.getByRole('radio', { name: format })).toHaveAttribute(
			'aria-checked',
			'true',
		);
	},
);

When('I choose {string} and make the comic', async ({ page, ctx }, style: string) => {
	const composer = new ComposerPage(page);
	await composer.chooseStyle(style);
	await composer.create();
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/, { timeout: 30_000 });
	ctx.comicUrl = page.url();
});

Then('the new comic is in the {string} style', async ({ page, ctx }, style: string) => {
	const comic = await stored(page, ctx);
	expect(comic.style).toBe(style.toLowerCase());
	expect(comic.imageFormat).toBe(earlier(ctx).imageFormat ?? 'both');
});

// REQ-499-4, REQ-499-5

Then('"Continue the story" is chosen over "New story"', async ({ page }) => {
	const composer = new ComposerPage(page);
	await expect(composer.storyGroup.getByRole('radio', { name: m.continueStory() })).toHaveAttribute(
		'aria-checked',
		'true',
	);
	await expect(composer.storyGroup.getByRole('radio', { name: m.newStory() })).toHaveAttribute(
		'aria-checked',
		'false',
	);
	// A continued story needs no URL or story, so the form asks for none.
	await expect(composer.source).toHaveCount(0);
});

When('I make the comic without a URL or a story', async ({ page, ctx }) => {
	ctx.comicUrl = await makeEpisode(page, ctx);
});

Then('its comic page opens', async ({ page }) => {
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
	await expect(new WorkspacePage(page).title).toBeVisible();
});

Then("the AI was given the earlier comic's panels to continue from", ({ ctx }) => {
	const body = lastRequest(ctx);
	expect(body.storyKind).toBe('continue');
	expect(body.previousPanels).toHaveLength(earlier(ctx).panels.length);
});

When(
	'I start a new comic with its characters, choose "New story" and leave the URL and story empty',
	async ({ page, ctx }) => {
		await setUpAndCount(page, ctx);
		const composer = await startEpisode(page, ctx);
		await composer.chooseStoryKind('new');
		await composer.create();
	},
);

When('I add a story and make the comic', async ({ page, ctx }) => {
	ctx.requests = await control(page, 'comic');
	const composer = new ComposerPage(page);
	await composer.enter(composer.source, STORY);
	await composer.create();
	await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/, { timeout: 30_000 });
	ctx.comicUrl = page.url();
});

Then("the AI was not given the earlier comic's panels", ({ ctx }) => {
	const body = lastRequest(ctx);
	expect(body.storyKind).toBe('new');
	expect(body.previousPanels).toBeUndefined();
	expect(body.previousCharacters).toHaveLength(earlier(ctx).characters.length);
});

// REQ-499-6, REQ-499-7

When('I make a new comic with its characters', async ({ page, ctx }) => {
	await makeEpisode(page, ctx);
});

Then(
	'the new comic has every earlier character with the same name and description, red hair and green coat included',
	async ({ page, ctx }) => {
		const made = await stored(page, ctx);
		const before = earlier(ctx).characters;
		expect(
			made.characters
				.slice(0, before.length)
				.map(({ name, description }) => ({ name, description })),
		).toEqual(before.map(({ name, description }) => ({ name, description })));
		// The first panel's instruction changed a look; the new comic keeps it (REQ-412-2).
		expect(
			before.some(({ description }) => description?.facialFeatures.hairStyleAndColor === ctx.typed),
		).toBe(true);
	},
);

Then('the AI may add a character the story needs', async ({ page, ctx }) => {
	const made = await stored(page, ctx);
	const known = new Set(earlier(ctx).characters.map(({ id }) => id));
	expect(made.characters.length).toBeGreaterThanOrEqual(known.size);
	// Any added character is new, never a second copy of an earlier one.
	expect(new Set(made.characters.map(({ id }) => id)).size).toBe(made.characters.length);
});

Then(
	'the earlier comic has the same title, characters and panels as before',
	async ({ page, ctx }) => {
		const before = earlier(ctx);
		const now = await storedComic(page, ctx.comicUrls![0]!);
		expect({ title: now.title, characters: now.characters, panels: now.panels }).toEqual({
			title: before.title,
			characters: before.characters,
			panels: before.panels,
		});
	},
);

// REQ-581

When(
	'I start a new comic with its characters and choose "Write it yourself"',
	async ({ page, ctx }) => {
		const composer = await startEpisode(page, ctx);
		await composer.chooseMode('written');
	},
);

Then(
	`the form shows "Characters from" and the comic's title, "Title", the comic style and the image format`,
	async ({ page, ctx }) => {
		const composer = new ComposerPage(page);
		await expect(charactersFrom(page)).toHaveText(`${m.charactersFrom()} ${earlier(ctx).title}`);
		await expect(composer.title).toBeVisible();
		await expect(composer.styleGroup).toBeVisible();
		await expect(composer.formatGroup).toBeVisible();
	},
);

Then(
	'it has no "Continue the story" or "New story" choice, no URL, story, number of panels or instructions field, and no "Needs an OpenAI key" note',
	async ({ page }) => {
		const composer = new ComposerPage(page);
		await expect(composer.storyGroup).toHaveCount(0);
		await expect(composer.source).toHaveCount(0);
		await expect(composer.panelCount).toHaveCount(0);
		await expect(composer.instructions).toHaveCount(0);
		await expect(composer.form.getByText(/needs an OpenAI key/i)).toHaveCount(0);
	},
);

When(
	'I start a new comic with its characters and write it myself titled {string}',
	async ({ page, ctx }, title: string) => {
		await makeEpisode(page, ctx, { mode: 'written', title });
	},
);

Then(
	'its comic page opens with the title {string} and {string}',
	async ({ page }, title: string, empty: string) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.title).toHaveText(title);
		await expect(workspace.storyboard.getByText(empty, { exact: true })).toBeVisible();
	},
);

Then(
	'it has every earlier character with the same name and look, and no character images',
	async ({ page, ctx }) => {
		const made = await stored(page, ctx);
		expect(made.written).toBe(true);
		expect(
			made.characters.map(({ name, description, look }) => ({ name, description, look })),
		).toEqual(
			earlier(ctx).characters.map(({ name, description, look }) => ({ name, description, look })),
		);
		expect(made.characters.every(({ images }) => images.length === 0)).toBe(true);
		await expect(await castLinks(page)).toHaveCount(made.characters.length);
	},
);

When(
	'I start a new comic with its characters, choose "Write it yourself", leave "Title" empty and press "Create comic"',
	async ({ page, ctx }) => {
		await setUpAndCount(page, ctx);
		const composer = await startEpisode(page, ctx);
		await composer.chooseMode('written');
		await composer.create();
	},
);

/** Counts the comics there are, for a step that says no comic is made. */
async function setUpAndCount(page: Page, ctx: Ctx) {
	ctx.comicsBefore = (await storedComics(page)).length;
}

// REQ-807-3: New episode from the chosen character, in the right panel from 48em.

When(
	'I choose the first character in the Cast tab and press "New episode with this cast"',
	async ({ page, ctx }) => {
		await gotoHydrated(page, ctx.comicUrl!);
		ctx.before = await stored(page, ctx);
		await activate(page, await newEpisodeLink(page));
	},
);
