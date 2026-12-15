import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { addPanelThroughPopup } from '../../../../../../tests/e2e/addPanel';
import { errorRegion, failedGeneration } from '../../../../../../tests/e2e/aiFailures';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../tests/e2e/bdd';
import { deleteCover } from '../../../../../../tests/e2e/cover';
import { ARTICLE_URL, storedComic } from '../../../../../../tests/e2e/createdComic';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { holdRequest } from '../../../../../../tests/e2e/holdRequest';
import { activate } from '../../../../../../tests/e2e/keyboard';
import { storedComics } from '../../../../../../tests/e2e/storage';
import { LandingPage } from '../../../../test/utils/landingPage';
import { CreatePage } from '../utils/createPage';

const STORY_FIRST_LINE = 'A lighthouse keeper finds a message in a bottle.';
const STORY = `${STORY_FIRST_LINE}\nIt leads her to a hidden cove.`;
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;
const CREATE_COMIC_REQUEST = /\?\/create-comic/;
// The mock gateway fails any request whose prompt holds this marker, so a stored comic whose
// instructions carry it proves the instructions reach that request's prompt (REQ-372-3).
const FAILING_MARKER = 'mock-error:upstream';

const dialog = (page: Page) => page.getByRole('dialog', { name: m.creatingComicTitle() });
const timer = (page: Page) => dialog(page).getByRole('timer');
const cancelButton = (page: Page) => page.getByRole('button', { name: m.cancelGeneration() });

/** Make a comic through the create form, as a user does, and return it as stored. */
async function makeComic(
	page: Page,
	{
		url,
		story,
		instructions,
		keepForm,
	}: { url?: string; story?: string; instructions?: string; keepForm?: boolean },
) {
	// A generated style lives in the form only (REQ-602), so opening the page again would lose it.
	const createPage = keepForm ? new CreatePage(page) : await new CreatePage(page).goto();
	if (url !== undefined) {
		await createPage.fillUrl(url);
	}
	if (story !== undefined) {
		await createPage.pasteStory(story);
	}
	if (instructions !== undefined) {
		await createPage.typeInstructions(instructions);
	}
	await createPage.submit();
	await expect(page).toHaveURL(COMIC_URL);
	return storedComic(page, page.url().split('/').at(-1) ?? '');
}

/** Hold create comic requests for good; only an abort from the browser ends them. */
async function holdForever(page: Page, ctx: Ctx) {
	ctx.aborted = [];
	page.on('requestfailed', (request) => {
		if (CREATE_COMIC_REQUEST.test(request.url())) {
			ctx.aborted?.push(request.failure()?.errorText ?? 'failed');
		}
	});
	await page.route(CREATE_COMIC_REQUEST, () => new Promise<void>(() => {}));
}

/** Fill the create form with `url` and submit it, with the request held until `release()`. */
async function startMaking(page: Page, url: string) {
	const createPage = await new CreatePage(page).goto();
	const release = await holdRequest(page, CREATE_COMIC_REQUEST);
	await createPage.fillUrl(url);
	await createPage.submit();
	await expect(dialog(page)).toBeVisible();
	return { createPage, release };
}

/**
 * A request the provider fails: the dialog shows the error (REQ-447-1), and once it is closed the
 * user is back on the form with focus on the button.
 */
async function failMaking(page: Page) {
	const { createPage, release } = await startMaking(page, `${ARTICLE_URL}/${FAILING_MARKER}`);
	release();
	// Named by the failure now, no longer "Creating comic…".
	const failed = page.getByRole('dialog', { name: m.generationFailedComicTitle() });
	const close = failed.getByRole('button', { name: m.closeDialog(), exact: true });
	await expect(close).toBeVisible();
	await expect(cancelButton(page)).toHaveCount(0);
	await activate(page, close);
	await expect(failed).toBeHidden();
	await expect(page.getByText(m.done(), { exact: true })).toHaveCount(0);
	await expect(page).toHaveURL(/\/comic\/create$/);
	return createPage;
}

const sourceTerm = (page: Page) => page.locator('dt', { hasText: m.source() });
const instructionsTerm = (page: Page) =>
	page.locator('dt', { hasText: m.comicSettingsInstructions() });

When('I make a comic from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comic = await makeComic(page, { url, keepForm: ctx.generatedStyle !== undefined });
});

When('I make a comic from a story', async ({ page, ctx }) => {
	ctx.comic = await makeComic(page, { story: STORY });
});

When('I make a comic from the article {string} and a story', async ({ page, ctx }, url: string) => {
	ctx.comic = await makeComic(page, { url, story: STORY });
});

Then('its comic page opens with a title, characters and panels', async ({ page, ctx }) => {
	const comic = comicFrom(ctx);
	await expect(page).toHaveURL(COMIC_URL);
	await expect(page.getByRole('heading', { name: comic.title, exact: true })).toBeVisible();
	expect(comic.title).not.toBe('');
	expect(comic.characters.length).toBeGreaterThan(0);
	expect(comic.panels.length).toBeGreaterThan(0);
});

When('I reload its comic page', async ({ page }) => {
	await page.reload();
	await expect(page.locator('html')).toHaveAttribute('data-hydrated');
});

Then('its {string} shows the story and no link', async ({ page }, label: string) => {
	expect(label).toBe(m.source());
	await expect(sourceTerm(page)).toBeVisible();
	await expect(page.getByText(STORY_FIRST_LINE)).toBeVisible();
	await expect(page.getByRole('link', { name: /^https?:\/\// })).toHaveCount(0);
});

Then('its {string} shows the link and the story', async ({ page }, label: string) => {
	expect(label).toBe(m.source());
	await expect(sourceTerm(page)).toBeVisible();
	await expect(page.getByRole('link', { name: ARTICLE_URL })).toBeVisible();
	await expect(page.getByText(STORY_FIRST_LINE)).toBeVisible();
});

When(
	'I load the {string} page afresh and make another comic',
	async ({ page }, pageName: string) => {
		expect(pageName).toBe(m.createNewComic());
		// A full page load straight onto /comic/create, the case a data-loss bug once hit.
		await makeComic(page, { url: ARTICLE_URL });
	},
);

Then('my library lists both comics', async ({ page }) => {
	const comics = await storedComics(page);
	expect(comics).toHaveLength(2);
	const landingPage = await new LandingPage(page).goto();
	// Searched in the whole library: the new comic is in the earlier one's group (REQ-533).
	for (const { id } of comics) {
		await expect(
			landingPage.page.getByRole('main').locator(`a[href="/comic/${id}/view"]`),
		).toBeVisible();
	}
});

Then(
	'an optional {string} field sits between the story and {string}',
	async ({ page }, field: string, next: string) => {
		const createPage = new CreatePage(page);
		expect(field).toBe(m.createComicInstructionsLabel());
		expect(next).toBe(m.createComicPanelCount());
		await expect(createPage.instructionsInput).toBeVisible();
		await expect(createPage.instructionsInput).not.toHaveAttribute('required', '');
		const story = await createPage.storyInput.boundingBox();
		const instructions = await createPage.instructionsInput.boundingBox();
		const panelCount = await createPage.panelCountInput.boundingBox();
		expect(story && instructions && instructions.y > story.y).toBe(true);
		expect(instructions && panelCount && panelCount.y > instructions.y).toBe(true);
	},
);

Then(
	"it shows {string}, which follows what I type, like the story's counter",
	async ({ page }, initial: string) => {
		const createPage = new CreatePage(page);
		await expect(createPage.storyCount).toHaveText('0 of 10,000');
		await expect(createPage.instructionsCount).toHaveText(initial);

		await createPage.typeInstructions('hello');
		await expect(createPage.instructionsCount).toHaveText('5 of 500');
		await page.keyboard.type('!!');
		await expect(createPage.instructionsCount).toHaveText('7 of 500');
	},
);

When(
	'I try to make a comic with {int} characters of instructions',
	async ({ page, ctx }, length: number) => {
		ctx.requestBodies = [];
		page.on('request', (request) => {
			if (request.method() === 'POST' && request.url().includes('?/')) {
				ctx.requestBodies?.push(request.url());
			}
		});
		const createPage = await new CreatePage(page).goto();
		await createPage.fillUrl(ARTICLE_URL);
		await createPage.typeInstructions('x'.repeat(length));
		await createPage.submitToServer();
	},
);

Then('the field says {string} and nothing is sent', async ({ page, ctx }, message: string) => {
	const createPage = new CreatePage(page);
	expect(message).toBe(m.createComicInstructionsTooLong({ max: 500 }));
	await expect(page.getByText(message, { exact: true })).toBeVisible();
	await expect(createPage.instructionsInput).toHaveAttribute('aria-invalid', 'true');
	await expect(createPage.instructionsInput).toHaveAccessibleDescription(
		new RegExp(message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')),
	);
	await expect(page).toHaveURL(/\/comic\/create$/);
	expect(ctx.requestBodies).toEqual([]);
});

When('I make a comic with instructions of only spaces', async ({ page, ctx }) => {
	// The form still holds the URL from the rejected try.
	const createPage = new CreatePage(page);
	await createPage.typeInstructions('   \n  ');
	await createPage.submit();
	await expect(page).toHaveURL(COMIC_URL);
	ctx.comic = await storedComic(page, page.url().split('/').at(-1) ?? '');
});

Then('the comic has no instructions', async ({ ctx }) => {
	expect(comicFrom(ctx).instructions ?? null).toBeNull();
});

Given('I made a comic with the instructions {string}', async ({ page, ctx }, text: string) => {
	ctx.comic = await makeComic(page, { url: ARTICLE_URL, instructions: text });
	// Saving a cover writes the whole snapshot, so the made cover must land before the edit below.
	await expect(page.getByRole('button', { name: m.deleteCover(), exact: true })).toBeVisible();
});

When('I later make a panel image, insert a panel and add a cover', async ({ page, ctx }) => {
	const { id, panels } = comicFrom(ctx);
	const panelId = panels[0]?.id ?? '';
	await page.evaluate(
		({ comicId, marker }) => {
			const db = JSON.parse(localStorage.getItem('comics_db') ?? '{}');
			for (const comic of db.comics) {
				if (comic.id === comicId) {
					comic.instructions = `${comic.instructions ?? ''} ${marker}`.trim();
				}
			}
			localStorage.setItem('comics_db', JSON.stringify(db));
		},
		{ comicId: id, marker: FAILING_MARKER },
	);
	// A panel image or cover shows its error in the dialog (REQ-447-1); insert panel still on the page.
	const errorShown = () =>
		expect
			.poll(async () => {
				const inDialog = await failedGeneration(page)
					.getByRole('button', { name: m.tryAgain(), exact: true })
					.isVisible();
				return inDialog || (await errorRegion(page).innerText()).trim() !== '';
			})
			.toBe(true)
			.then(
				() => true,
				() => false,
			);
	ctx.generationErrors = [];

	await gotoHydrated(page, `/comic/${id}/${panelId}`);
	await activate(page, page.getByRole('button', { name: m.addImage() }));
	ctx.generationErrors.push(await errorShown());

	await gotoHydrated(page, `/comic/${id}/${panelId}`);
	await addPanelThroughPopup(
		page,
		page.getByRole('button', { name: m.addPanelBefore({ number: 1 }) }),
	);
	ctx.generationErrors.push(await errorShown());

	await gotoHydrated(page, `/comic/${id}`);
	await deleteCover(page);
	await activate(page, page.getByRole('button', { name: m.addCover(), exact: true }));
	ctx.generationErrors.push(await errorShown());
});

Then(
	"each request carries the comic's instructions, after my global instructions",
	async ({ ctx }) => {
		// Each failed because the marker, stored only in the comic's instructions, reached its prompt.
		expect(ctx.generationErrors).toEqual([true, true, true]);
	},
);

Then('a comic without instructions sends the same requests as before', async ({ page }) => {
	const { id, panels } = await makeComic(page, { url: ARTICLE_URL });

	await gotoHydrated(page, `/comic/${id}/${panels[0]?.id}`);
	await activate(page, page.getByRole('button', { name: m.addImage() }));
	await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
	await expect(errorRegion(page)).toBeHidden();
});

When('I make a comic with the instructions {string}', async ({ page, ctx }, text: string) => {
	ctx.comic = await makeComic(page, { url: ARTICLE_URL, instructions: text });
});

Then(
	'its {string} show {string} {string}, not as a field I can edit',
	async ({ page }, settings: string, term: string, text: string) => {
		expect([settings, term]).toEqual([m.comicSettings(), m.comicSettingsInstructions()]);
		await expect(instructionsTerm(page)).toBeVisible();
		await expect(instructionsTerm(page).locator('+ dd')).toHaveText(text);
		await expect(
			page.getByRole('textbox', { name: m.createComicInstructionsLabel(), exact: true }),
		).toHaveCount(0);
	},
);

Then(
	'a comic made without instructions shows no {string} there',
	async ({ page }, term: string) => {
		expect(term).toBe(m.comicSettingsInstructions());
		await makeComic(page, { url: ARTICLE_URL });

		await expect(page.getByRole('heading', { name: m.comicSettings(), exact: true })).toBeVisible();
		await expect(instructionsTerm(page)).toHaveCount(0);
	},
);

When('I start making a comic from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.release = (await startMaking(page, url)).release;
});

Then(
	'a {string} dialog shows a timer from 0:00, a {string} progress bar, a note and {string}',
	async ({ page }, title: string, progress: string, cancel: string) => {
		expect([title, progress, cancel]).toEqual([
			m.creatingComicTitle(),
			m.creatingComicProgress(),
			m.cancelGeneration(),
		]);
		await expect(timer(page)).toHaveText('0:00');
		await expect(dialog(page).getByRole('progressbar', { name: progress })).toBeVisible();
		await expect(dialog(page).getByText(m.creatingComicNote())).toBeVisible();
		await expect(cancelButton(page)).toBeVisible();
		await expect(page.getByText(m.loadingCreateComic())).toBeHidden();
	},
);

Then(
	'the dialog closes when the comic opens, and shows the error when making it fails',
	async ({ page, ctx }) => {
		ctx.release?.();
		await expect(page).toHaveURL(COMIC_URL);
		await expect(dialog(page)).toBeHidden();

		await failMaking(page);
	},
);

Then(
	"Tab stays in the dialog, Escape does nothing and the page behind can't be reached",
	async ({ page }) => {
		await expect(cancelButton(page)).toBeFocused();
		await expect(dialog(page)).toHaveAttribute('aria-modal', 'true');

		for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Tab']) {
			await page.keyboard.press(key);
			await expect(cancelButton(page)).toBeFocused();
		}
		// Twice: Chrome closes a modal on a second Escape even when the first was prevented.
		await page.keyboard.press('Escape');
		await page.keyboard.press('Escape');
		await expect(dialog(page)).toBeVisible();
	},
);

Then(
	'a screen reader hears {string} once, and not the timer',
	async ({ page }, announcement: string) => {
		expect(announcement).toBe(m.creatingComicAnnouncement());
		const spoken = dialog(page).getByText(announcement, { exact: true });
		await expect(spoken).toHaveCount(1);
		expect(await spoken.evaluate((el) => Boolean(el.closest('[role="status"], [aria-live]')))).toBe(
			true,
		);
		expect(
			await timer(page).evaluate((el) =>
				el.closest(
					'[role="status"], [role="alert"], [role="log"], [aria-live]:not([aria-live="off"])',
				),
			),
		).toBeNull();
		await expect(timer(page)).not.toHaveText('0:00');
		await expect(spoken).toHaveCount(1);
	},
);

Then('with reduced motion the spinner turns slowly', async ({ page }) => {
	const durations = () =>
		dialog(page).evaluate((el) =>
			el.getAnimations({ subtree: true }).map((a) => Number(a.effect?.getTiming().duration)),
		);
	expect(await durations()).toContain(1000);

	await page.emulateMedia({ reducedMotion: 'reduce' });

	await expect.poll(durations).toContain(2400);
	expect(await durations()).not.toContain(1000);
});

Then(
	'when it closes after a failure, focus is back on {string}',
	async ({ page, ctx }, button: string) => {
		expect(button).toBe(m.createComicSubmit());
		ctx.release?.();
		await expect(page).toHaveURL(COMIC_URL);

		const createPage = await failMaking(page);
		await expect(createPage.submitButton).toBeFocused();
	},
);

When(
	'I start making a comic from the article {string} and press {string}',
	async ({ page, ctx }, url: string, cancel: string) => {
		expect(cancel).toBe(m.cancelGeneration());
		await holdForever(page, ctx);
		const createPage = await new CreatePage(page).goto();
		ctx.comicsBefore = (await storedComics(page)).length;
		await createPage.fillUrl(url);
		await createPage.submit();
		await expect(dialog(page)).toBeVisible();

		await activate(page, cancelButton(page));
	},
);

Then(
	'the dialog closes, no comic is made, no error shows and the form keeps what I typed',
	async ({ page, ctx }) => {
		const createPage = new CreatePage(page);
		await expect(dialog(page)).toBeHidden();
		await expect.poll(() => ctx.aborted?.length).toBe(1);
		await expect(createPage.urlInput).toHaveValue(ARTICLE_URL);
		await expect(createPage.error).toBeHidden();
		await expect(page).toHaveURL(/\/comic\/create$/);
		expect((await storedComics(page)).length).toBe(ctx.comicsBefore);
	},
);
