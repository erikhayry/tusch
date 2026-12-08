import { m } from '#lib/paraglide/messages.js';
import { expect, type Locator, type Page } from '@playwright/test';
import { CreatePage } from '../../../routes/(local)/comic/create/test/utils/createPage';
import { expectFriendlyAiError, NO_IMAGE } from '../aiFailures';
import { comicFrom, Then, When, type Ctx } from '../bdd';
import { generatePanelImage, storedComic } from '../createdComic';
import {
	CREATE_COVER_REQUEST,
	CREATE_IMAGE_REQUEST,
	cancelGenerationButton,
	closeDialogButton,
	failedDialog,
	storedPanelImage,
	tryAgainButton,
} from '../generatingOverlay';
import { gotoHydrated } from '../gotoHydrated';
import { activate, typeInto } from '../keyboard';
import { photoPng } from '../photo';

const CREATE_COMIC_REQUEST = /\?\/create-comic/;

/** What the stubbed failure says; the dialog must show it (REQ-447-1). */
const FAILURE_MESSAGE = 'The AI provider is unavailable right now';

const TITLES = {
	comic: () => m.generationFailedComicTitle(),
	cover: () => m.generationFailedCoverTitle(),
	image: () => m.generationFailedImageTitle(),
};

// The scenario text quotes the copy; look it up so a reworded message fails here, not silently.
function titleNamed(quoted: string): string {
	const title = Object.values(TITLES)
		.map((get) => get())
		.find((candidate) => candidate === quoted);
	if (!title) {
		throw new Error(`"${quoted}" is not one of the failure titles`);
	}
	return title;
}

/** The dialog the user sees now, whatever it is named: generating, or failed. */
const anyDialog = (page: Page) => page.getByRole('dialog');

/**
 * Answer the action's requests with an action failure, as the server does for a provider
 * error: the first `failTimes` of them (all, by default). With `holdRest`, later requests
 * wait for `release()`, so the dialog the retry opens stays up to be looked at.
 */
async function failRequests(
	page: Page,
	ctx: Ctx,
	url: RegExp,
	{ failTimes = Infinity, holdRest = false } = {},
) {
	const failed = { bodies: [] as string[], message: FAILURE_MESSAGE };
	ctx.failed = failed;
	let release: () => void = () => {};
	const released = new Promise<void>((resolve) => {
		release = resolve;
	});
	ctx.release = release;
	await page.route(url, async (route) => {
		failed.bodies.push(route.request().postData() ?? '');
		if (failed.bodies.length <= failTimes) {
			// SvelteKit's serialised action result: `{ code, message }` as a devalue string.
			await route.fulfill({
				contentType: 'application/json',
				body: JSON.stringify({
					type: 'failure',
					status: 502,
					data: JSON.stringify([{ code: 1, message: 2 }, 'upstream_error', FAILURE_MESSAGE]),
				}),
			});
			return;
		}
		if (holdRest) {
			await released;
		}
		await route.continue();
	});
}

async function startComic(page: Page, fill: (createPage: CreatePage) => Promise<unknown>) {
	const createPage = await new CreatePage(page).goto();
	await fill(createPage);
	await createPage.submit();
	return createPage;
}

/** Make panel `number` have an image, and remember it to see it kept or replaced. */
async function panelWithImage(page: Page, ctx: Ctx, number: number) {
	const comic = comicFrom(ctx);
	const panel = comic.panels[number - 1];
	if (!panel) {
		throw new Error(`The comic has no panel ${number}`);
	}
	await generatePanelImage(page, comic.id, panel.id);
	ctx.panelImage = await storedPanelImage(page, comic.id, panel.id);
}

/** Press "Generate new image" on the open panel; the failure is set up before, so the image above is made. */
async function generateNewImage(
	page: Page,
	ctx: Ctx,
	{ instructions, photo }: { instructions?: string; photo?: boolean } = {},
) {
	if (photo) {
		await page
			.getByLabel(m.attachPhoto())
			.setInputFiles(await photoPng(page, { width: 40, height: 30 }));
	}
	if (instructions !== undefined) {
		ctx.typedText = instructions;
		await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), instructions);
	}
	await activate(page, page.getByRole('button', { name: m.generateNewImage(), exact: true }));
}

When('I create another comic and it fails', async ({ page, ctx }) => {
	await failRequests(page, ctx, CREATE_COMIC_REQUEST);
	await startComic(page, (createPage) => createPage.fillUrl('https://example.com/article'));
});

When('I create a comic from the article {string} and it fails', async ({ page, ctx }, url) => {
	await failRequests(page, ctx, CREATE_COMIC_REQUEST);
	await startComic(page, (createPage) => createPage.fillUrl(url));
});

When(
	'I create a comic from the story {string} and it fails the first time',
	async ({ page, ctx }, story: string) => {
		ctx.typedText = story;
		await failRequests(page, ctx, CREATE_COMIC_REQUEST, { failTimes: 1, holdRest: true });
		await startComic(page, (createPage) => createPage.pasteStory(story));
	},
);

When('I generate a new image for panel {int} and it fails', async ({ page, ctx }, number) => {
	await panelWithImage(page, ctx, number);
	await failRequests(page, ctx, CREATE_IMAGE_REQUEST);
	await generateNewImage(page, ctx);
	// Wait for the failure, so a following Escape is pressed after the request has failed.
	await expect(failedDialog(page, TITLES.image())).toBeVisible();
});

When(
	'I generate a new image for panel {int} and the AI returns no image',
	async ({ page, ctx }, number) => {
		await panelWithImage(page, ctx, number);
		await generateNewImage(page, ctx, { instructions: NO_IMAGE });
	},
);

When(
	'I generate a new cover with the instructions {string} and it fails the first time',
	async ({ page, ctx }, instructions: string) => {
		ctx.typedText = instructions;
		ctx.covers = [(await storedComic(page, comicFrom(ctx).id)).cover];
		await failRequests(page, ctx, CREATE_COVER_REQUEST, { failTimes: 1, holdRest: true });
		await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
		await typeInto(page, page.getByRole('textbox', { name: m.instructions() }), instructions);
		await activate(page, page.getByRole('button', { name: m.generateNewCover(), exact: true }));
	},
);

When(
	'I attach a PNG photo and generate a new image for panel {int} with the instructions {string} and it fails the first time',
	async ({ page, ctx }, number: number, instructions: string) => {
		await panelWithImage(page, ctx, number);
		await failRequests(page, ctx, CREATE_IMAGE_REQUEST, { failTimes: 1, holdRest: true });
		await generateNewImage(page, ctx, { instructions, photo: true });
	},
);

When('I choose {string}', async ({ page }, name: string) => {
	expect([m.tryAgain(), m.closeDialog()]).toContain(name);
	const button = page.getByRole('button', { name, exact: true });
	await expect(button).toBeVisible();
	await activate(page, button);
});

Then('the dialog says {string} and shows the error', async ({ page, ctx }, quoted: string) => {
	const dialog = failedDialog(page, titleNamed(quoted));
	await expect(dialog).toBeVisible();
	await expect(dialog).toContainText(ctx.failed?.message ?? FAILURE_MESSAGE);
});

Then(
	'it has a {string} and a {string} button, and no timer, progress bar or {string}',
	async ({ page }, retry: string, close: string, cancel: string) => {
		expect([retry, close, cancel]).toEqual([m.tryAgain(), m.closeDialog(), m.cancelGeneration()]);
		const dialog = anyDialog(page);
		await expect(tryAgainButton(page)).toBeVisible();
		await expect(closeDialogButton(page)).toBeVisible();
		await expect(cancelGenerationButton(page)).toHaveCount(0);
		await expect(dialog.getByRole('timer')).toHaveCount(0);
		await expect(dialog.getByRole('progressbar')).toHaveCount(0);
	},
);

Then(
	'the dialog shows the timer from {string} and {string} again',
	async ({ page }, start: string, cancel: string) => {
		expect(cancel).toBe(m.cancelGeneration());
		await expect(anyDialog(page).getByRole('timer')).toHaveText(start);
		await expect(cancelGenerationButton(page)).toBeVisible();
		await expect(tryAgainButton(page)).toHaveCount(0);
	},
);

/** Let the held retry through and read the two bodies, which are the same but for the boundary. */
async function sentAgain(ctx: Ctx) {
	ctx.release?.();
	const sent = ctx.failed?.bodies ?? [];
	await expect.poll(() => sent.length).toBe(2);
	// A multipart body repeats a random boundary, which differs per submission; a urlencoded
	// body has none, so only strip when it starts with one.
	const withoutBoundary = (body: string) =>
		body.startsWith('--') ? body.replaceAll(body.split('\r\n')[0] ?? '', '') : body;
	const [first = '', second = ''] = sent.map(withoutBoundary);
	expect(second).toBe(first);
	return second;
}

Then(
	'the same {} is sent again, and when it finishes {}',
	async ({ page, ctx }, input: string, result: string) => {
		const body = await sentAgain(ctx);
		if (ctx.typedText) {
			// A urlencoded body writes spaces as '+' and escapes the text; read it back as typed.
			expect(decodeURIComponent(body.replaceAll('+', ' '))).toContain(ctx.typedText);
		}
		if (input.includes('photo')) {
			expect(body.match(/name="photoImage"/g)?.length ?? 0).toBe(1);
		}

		await expect(anyDialog(page)).toBeHidden();
		const comic = comicFrom(ctx);
		if (result === 'the new comic opens') {
			await expect(page).toHaveURL(/\/comic\/[0-9a-f-]{36}$/);
		} else if (result === 'the new cover shows') {
			await expect
				.poll(async () => JSON.stringify((await storedComic(page, comic.id)).cover))
				.not.toBe(JSON.stringify(ctx.covers?.[0]));
		} else if (result === 'panel 1 shows the new image') {
			const panel = comic.panels[0];
			await expect
				.poll(async () => JSON.stringify(await storedPanelImage(page, comic.id, panel?.id ?? '')))
				.not.toBe(JSON.stringify(ctx.panelImage));
		} else {
			throw new Error(`Unknown result "${result}"`);
		}
	},
);

Then('the dialog closes and focus is back on {string}', async ({ page }, button: string) => {
	await expect(anyDialog(page)).toBeHidden();
	await expect(page.getByRole('button', { name: button, exact: true })).toBeFocused();
});

Then('the form still holds {string}', async ({ page }, url: string) => {
	await expect(new CreatePage(page).urlInput).toHaveValue(url);
});

Then('the page shows no error', async ({ page }) => {
	await expect(page.getByTestId('error-test-id')).toBeEmpty();
});

Then(
	'the dialog closes, focus is back on {string} and the panel keeps its image',
	async ({ page, ctx }, button: string) => {
		await expect(anyDialog(page)).toBeHidden();
		await expect(page.getByRole('button', { name: button, exact: true })).toBeFocused();
		const comic = comicFrom(ctx);
		const panel = comic.panels[0];
		expect(await storedPanelImage(page, comic.id, panel?.id ?? '')).toEqual(ctx.panelImage);
		await expect(page.getByTestId('error-test-id')).toBeEmpty();
	},
);

/** The nearest live region around `locator`'s text, if any. */
const inLiveRegion = (locator: Locator) =>
	locator.evaluate((el) =>
		Boolean(el.closest('[role="status"], [role="alert"], [aria-live]:not([aria-live="off"])')),
	);

Then(
	'focus is on {string} and a screen reader hears {string} and the error once',
	async ({ page, ctx }, button: string, quoted: string) => {
		expect(button).toBe(m.tryAgain());
		await expect(tryAgainButton(page)).toBeFocused();
		const dialog = failedDialog(page, titleNamed(quoted));
		const title = dialog.getByText(quoted, { exact: true });
		const error = dialog.getByText(ctx.failed?.message ?? FAILURE_MESSAGE);
		await expect(title).toHaveCount(1);
		await expect(error).toHaveCount(1);
		expect(await inLiveRegion(error)).toBe(true);
	},
);

Then('Tab stays inside the dialog', async ({ page }) => {
	for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
		await page.keyboard.press(key);
		expect(await anyDialog(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
	}
});

Then(
	'the dialog shows {string} and a collapsed {string} with the technical message',
	async ({ page }, message: string, details: string) => {
		expect([message, details]).toEqual([m.aiNoImage(), m.showDetails()]);
		await expectFriendlyAiError(page, message, failedDialog(page, TITLES.image()));
	},
);
