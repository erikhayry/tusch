// Steps for AI requests and their activity card, shared by the composer and Settings
// (REQ-032, REQ-041 to REQ-043, REQ-375, REQ-447, REQ-449).
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import type { Locale } from '#lib/features/settings/contracts/language.ts';
import { m } from '#lib/paraglide/messages.js';
import { MOCK_MODELS } from '#lib/server/ai/mock/responses.ts';
import { activityCard, announcements, anyActivityCard, expectTimerSilent } from '../activityCard';
import { Given, Then, When } from '../bdd';
import type { Ctx } from '../bdd';
import { ARTICLE, setUpAi } from '../createdComic';
import { ComposerPage } from '../composer/pages/composerPage';
import { activate, tabTo, typeInto } from '../keyboard';
import { control, type Plan } from '../requests';
import { keyCookie, SettingsPage } from '../settings/pages/settingsPage';
import { storedComics } from '../storage';
import { VIEWS } from '../views';
import { WorkspacePage } from '../workspace/pages/workspacePage';
import { STORY } from './comics';

const COMIC_ADDRESS = /\/comic\/[0-9a-f-]{36}$/;

/** Fills in the composer and presses Create comic, the request held or failed as planned. */
async function startComic(page: Page, ctx: Ctx, source: string, plan: Plan, locale: Locale = 'en') {
	await setUpAi(page);
	ctx.requests = await control(page, 'comic', plan);
	ctx.card = 'comic';
	ctx.typed = source;
	if (locale !== 'en') {
		const settings = new SettingsPage(page);
		await settings.goto();
		await settings.choose('Language', 'Svenska');
	}
	const composer = new ComposerPage(page, locale);
	await composer.goto();
	await composer.fill({ source });
	await composer.create();
}

/** Types a key on Settings and presses Save key, the check held or failed as planned. */
async function startKeyCheck(page: Page, ctx: Ctx, key: string, plan: Plan) {
	ctx.requests = await control(page, 'key', plan);
	ctx.card = 'key';
	ctx.typed = key;
	const settings = new SettingsPage(page);
	await settings.goto();
	await typeInto(page, settings.keyInput, key);
	await activate(page, settings.saveKeyButton);
}

/** Picks the models on Settings and presses Save models, the save held or failed as planned. */
async function startModelsSave(page: Page, ctx: Ctx, plan: Plan, presses = 1) {
	ctx.requests = await control(page, 'models', plan);
	const settings = new SettingsPage(page);
	await settings.goto();
	await settings.chooseModels(MOCK_MODELS[0], MOCK_MODELS[1]);
	// chooseModels pressed it once; a quick second press while it saves.
	for (let press = 1; press < presses; press++) {
		await page.keyboard.press('Enter');
	}
}

const card = (page: Page, ctx: Ctx, state: 'running' | 'failed') =>
	activityCard(page, ctx.card ?? 'comic', state);

/** The card's whole alert as one line: what failed, why and what to do. */
const alertText = async (page: Page, ctx: Ctx) =>
	((await card(page, ctx, 'failed').getByRole('alert').innerText()) ?? '').replace(/\s+/g, ' ');

// REQ-032

When(
	/^I (save the models on Settings|make a comic from an article), pressing it twice in a row$/,
	async ({ page, ctx }, action: string) => {
		if (action === 'save the models on Settings') {
			await startModelsSave(page, ctx, { hold: true }, 2);
			ctx.requests?.finish();
			await expect(
				new SettingsPage(page).modelsGroup.getByRole('status').filter({ hasText: m.modelsSaved() }),
			).toBeVisible();
			return;
		}
		await setUpAi(page);
		ctx.requests = await control(page, 'comic', { hold: true });
		const composer = new ComposerPage(page);
		await composer.goto();
		await composer.fill({ source: ARTICLE });
		await tabTo(page, composer.submit);
		await page.keyboard.press('Enter');
		await page.keyboard.press('Enter');
		ctx.requests.finish();
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	},
);

Then('it ran once', ({ ctx }) => {
	expect(ctx.requests?.bodies).toHaveLength(1);
});

// REQ-041, REQ-042, REQ-043

When(
	/^I (save the models on Settings|save the models on Settings and it fails|make a comic from an article) and it is still running after (\d+) seconds$/,
	async ({ page, ctx, $testInfo }, action: string, seconds: string) => {
		// The wait is the point of the scenario, so it gets its own time on top of the test's.
		$testInfo.setTimeout($testInfo.timeout + Number(seconds) * 1000);
		if (action === 'make a comic from an article') {
			await startComic(page, ctx, ARTICLE, { hold: true });
			await expect(card(page, ctx, 'running')).toBeVisible();
		} else {
			await startModelsSave(page, ctx, { hold: true, failOnFinish: action.endsWith('fails') });
		}
		await page.waitForTimeout(Number(seconds) * 1000);
	},
);

When('it finishes', ({ ctx }) => {
	ctx.requests?.finish();
});

Then('the {string} group says {string}', async ({ page }, group: string, text: string) => {
	expect(group).toBe('Models');
	await expect(new SettingsPage(page).modelsGroup).toContainText(text);
});

Then('the activity card says {string}', async ({ page }, text: string) => {
	await expect(page.getByRole('region', { name: text, exact: true })).toBeVisible();
});

Then('the activity card shows {string}', async ({ page, ctx }, time: string) => {
	await expect(card(page, ctx, 'running')).toContainText(m.elapsedSoFar({ time }));
});

Then('the card and its time are gone', async ({ page }) => {
	await expect(new WorkspacePage(page).title).toBeVisible({ timeout: 30_000 });
	await expect(anyActivityCard(page, 'comic')).toHaveCount(0);
	await expect(page.getByText(/\d+:\d\d so far/)).toHaveCount(0);
});

Then(
	/^"([^"]*)" is announced once, and the ticking time is in no live region$/,
	async ({ page }, text: string) => {
		await expect(announcements(page, text)).toHaveCount(1);
		await expectTimerSilent(page);
	},
);

Then('{string} is announced', async ({ page }, text: string) => {
	await expect(announcements(page, text)).toHaveCount(1);
});

Then('the error is shown, and {string} is not announced', async ({ page }, text: string) => {
	await expect(new SettingsPage(page).modelsGroup.getByRole('alert')).toBeVisible();
	await expect(announcements(page, text)).toHaveCount(0);
});

Then('the new comic opens in the workspace', async ({ page }) => {
	await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
	await expect(new WorkspacePage(page).title).toBeVisible();
});

// REQ-447, REQ-449

/** How "… and it fails" and "… and it fails the first time" plan the request. */
const failurePlan = (firstOnly: string | undefined): Plan =>
	firstOnly ? { failFirst: 1, hold: true } : { failFirst: Number.MAX_SAFE_INTEGER };

/** The text in the first quotes of a step's phrase, if any. */
const quoted = (phrase: string) => /"([^"]*)"/.exec(phrase)?.[1];

When(
	/^I (create another comic|create a comic from the (?:article|story) "[^"]*"|save the key "[^"]*" on Settings) and it fails( the first time)?$/,
	async ({ page, ctx }, action: string, firstOnly: string | undefined) => {
		const plan = failurePlan(firstOnly);
		if (action.startsWith('save the key')) {
			await startKeyCheck(page, ctx, quoted(action) ?? '', plan);
		} else {
			await startComic(page, ctx, quoted(action) ?? STORY, plan);
		}
		await expect(card(page, ctx, 'failed')).toBeVisible({ timeout: 30_000 });
	},
);

When(
	/^I save the key "([^"]*)" on Settings while the AI is still working$/,
	async ({ page, ctx }, key: string) => {
		await startKeyCheck(page, ctx, key, { hold: true });
		await expect(card(page, ctx, 'running')).toBeVisible();
	},
);

Then(
	/^the (?:activity card|status bar) says "([^"]*)" and shows the error$/,
	async ({ page, ctx }, title: string) => {
		const failed = card(page, ctx, 'failed');
		await expect(failed).toBeVisible();
		await expect(failed.getByText(title, { exact: true })).toBeVisible();
		// The reason and what to do come after the title.
		expect((await alertText(page, ctx)).length).toBeGreaterThan(title.length + 10);
	},
);

Then(
	'it has "Try again" and "Close", and no timer or "Cancel generation"',
	async ({ page, ctx }) => {
		const failed = card(page, ctx, 'failed');
		await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeVisible();
		await expect(failed.getByRole('button', { name: m.close(), exact: true })).toBeVisible();
		await expect(failed.getByRole('button', { name: m.cancelGeneration() })).toHaveCount(0);
		await expect(failed.getByText(/\d+:\d\d so far/)).toHaveCount(0);
	},
);

When('I choose "Try again"', async ({ page, ctx }) => {
	await activate(
		page,
		card(page, ctx, 'failed').getByRole('button', { name: m.tryAgain(), exact: true }),
	);
});

When(/^I choose "Close"(?: in the activity card)?$/, async ({ page, ctx }) => {
	const failed = card(page, ctx, 'failed');
	// The card moves focus to "Try again" once it settles (REQ-375-2). Tabbing on before that
	// lands lets the late focus take Enter, which then tries again instead of closing (#702).
	await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeFocused();
	await activate(page, failed.getByRole('button', { name: m.close(), exact: true }));
});

When('I press "Cancel generation" in the activity card', async ({ page, ctx }) => {
	await activate(
		page,
		card(page, ctx, 'running').getByRole('button', { name: m.cancelGeneration() }),
	);
});

Then(
	'the activity card shows the timer from {string} and "Cancel generation" again',
	async ({ page, ctx }, time: string) => {
		const running = card(page, ctx, 'running');
		await expect(running).toContainText(m.elapsedSoFar({ time }));
		await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
	},
);

Then(
	/^the same (story|key|panel|instructions and photo) is sent again, and when it finishes (the new comic opens|panel 1 shows the new image|I see "[^"]*")$/,
	async ({ page, ctx }, input: string, result: string) => {
		const message = quoted(result);
		// The retry goes out after the photos are sent again, so wait for it rather than read
		// the count at once.
		await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBe(2);
		const bodies = ctx.requests?.bodies ?? [];
		if (input.endsWith('photo')) {
			// The photo goes ahead again with each try, so each image request names a new file (REQ-551).
			await expect.poll(() => ctx.photoRequests?.bodies.length ?? 0).toBe(2);
			expect(bodies[1]).toMatch(/"photoIds":\[/);
		} else {
			expect(bodies[1]).toBe(bodies[0]);
		}
		expect(bodies[1]).toContain(ctx.typed);
		ctx.requests?.finish();
		if (result === 'panel 1 shows the new image') {
			await expect(anyActivityCard(page, 'panel')).toHaveCount(0, { timeout: 30_000 });
			await expect(new WorkspacePage(page).image).toBeVisible();
		} else if (message === undefined) {
			expect(result).toBe('the new comic opens');
			await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		} else {
			await expect(page.getByRole('status').filter({ hasText: message })).toBeVisible();
		}
	},
);

Then('the card closes and focus is on "Create comic"', async ({ page, ctx }) => {
	await expect(anyActivityCard(page, ctx.card ?? 'comic')).toHaveCount(0);
	await expect(new ComposerPage(page).submit).toBeFocused();
});

Then('the composer still holds {string}', async ({ page }, text: string) => {
	await expect(new ComposerPage(page).source).toHaveValue(text);
});

Then('the page shows no error', async ({ page }) => {
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

Then(
	/^an activity card says "([^"]*)", has a timer counting up from 0:00, the note "([^"]*)" and a "Cancel generation" button, and no other loader shows$/,
	async ({ page }, title: string, note: string) => {
		const running = page.getByRole('region', { name: title, exact: true });
		await expect(running).toContainText(/0:0\d so far/);
		const first = await running.getByText(/\d+:\d\d so far/).innerText();
		await expect(running.getByText(/\d+:\d\d so far/)).not.toHaveText(first, { timeout: 5000 });
		await expect(running.getByText(note, { exact: true })).toBeVisible();
		await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
		await expect(page.getByRole('progressbar')).toHaveCount(0);
		await expect(page.getByText(/\d+:\d\d so far/)).toHaveCount(1);
	},
);

Then(
	'the card closes, the browser aborted the request and no key is saved, with no error on the page',
	async ({ page, context, ctx }) => {
		await expect(anyActivityCard(page, 'key')).toHaveCount(0);
		await expect.poll(() => ctx.requests?.aborted.length).toBe(1);
		const cookie = await keyCookie(context);
		expect(decodeURIComponent(cookie?.value ?? '')).not.toBe(ctx.typed);
		await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
	},
);

Then(
	/^the card closes, focus is back on "([^"]*)" and the key field still holds "([^"]*)"$/,
	async ({ page }, button: string, key: string) => {
		const settings = new SettingsPage(page);
		await expect(anyActivityCard(page, 'key')).toHaveCount(0);
		await expect(
			settings.keyGroup.getByRole('button', { name: button, exact: true }),
		).toBeFocused();
		await expect(settings.keyInput).toHaveValue(key);
	},
);

// REQ-375, REQ-301-6

When('I start making a comic from the article {string}', async ({ page, ctx }, url: string) => {
	await startComic(page, ctx, url, { hold: true });
	await expect(card(page, ctx, 'running')).toBeVisible();
});

// Long enough for the fields' column to run past a 700 px high window (#943).
const LONG_STORY = Array.from({ length: 12 }, () => STORY).join('\n\n');

When(
	'I start making a comic from the article {string} with a long story',
	async ({ page, ctx }, url: string) => {
		await startComic(page, ctx, `${url}\n\n${LONG_STORY}`, { hold: true });
		await expect(card(page, ctx, 'running')).toBeVisible();
	},
);

When(
	'I start making a comic from the article {string} and press "Cancel generation"',
	async ({ page, ctx }, url: string) => {
		await startComic(page, ctx, url, { hold: true });
		await activate(
			page,
			card(page, ctx, 'running').getByRole('button', { name: m.cancelGeneration() }),
		);
	},
);

Then(
	/^the dialog's footer says "([^"]*)", shows the time from 0:00, the note "([^"]*)" and "Cancel generation"$/,
	async ({ page }, title: string, note: string) => {
		const composer = new ComposerPage(page);
		// The card sits in New comic, after the form's last field (#790).
		const running = composer.form.getByRole('region', { name: title, exact: true });
		await expect(running).toContainText(m.elapsedSoFar({ time: '0:00' }));
		await expect(composer.submit).toHaveCount(0);
		await expect(running.getByText(note, { exact: true })).toBeVisible();
		await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
	},
);

Then(
	"what I typed stays in view above it, and can't be changed until it ends",
	async ({ page, ctx }) => {
		const { source } = new ComposerPage(page);
		await expect(source).toHaveValue(ctx.typed ?? '');
		await expect(source).toBeInViewport();
		await expect(source).toBeDisabled();
		const field = await source.boundingBox();
		const running = await card(page, ctx, 'running').boundingBox();
		expect(field!.y + field!.height).toBeLessThanOrEqual(running!.y);
	},
);

Then('no other loading bar or seconds counter shows', async ({ page }) => {
	await expect(page.getByRole('progressbar')).toHaveCount(0);
	await expect(page.getByText(/\d+:\d\d so far/)).toHaveCount(1);
	await expect(page.getByText(/\b\d+ s\b/)).toHaveCount(0);
});

Then(
	'the new comic opens when it is ready, and the error shows in the footer when making it fails',
	async ({ page, ctx }) => {
		ctx.requests?.finish();
		await expect(new WorkspacePage(page).title).toBeVisible({ timeout: 30_000 });
		await expect(anyActivityCard(page, 'comic')).toHaveCount(0);
		await startComic(page, ctx, ARTICLE, { failFirst: 1 });
		await expect(card(page, ctx, 'failed')).toBeVisible();
		await expect(new ComposerPage(page).form.getByRole('alert').first()).toBeVisible();
		await expect(page).toHaveURL((url) => url.pathname === VIEWS.composer);
	},
);

Then(
	/^focus is on "Cancel generation" in the (?:card, and Tab can leave the card|footer, and Tab can leave it)$/,
	async ({ page, ctx }) => {
		await expectFocusLeaves(page, ctx);
	},
);

/** Focus is on the running card's Cancel, and Tab takes it out of the card (REQ-375-2). */
async function expectFocusLeaves(page: Page, ctx: Ctx) {
	const running = card(page, ctx, 'running');
	await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeFocused();
	await page.keyboard.press('Tab');
	expect(
		await running.evaluate(
			(el) => document.activeElement !== null && !el.contains(document.activeElement),
		),
	).toBe(true);
}

/** `text` reaches a screen reader once, and the ticking time never does. */
export async function expectAnnouncedOnce(page: Page, text: string) {
	await expect(announcements(page, text)).toHaveCount(1);
	await expectTimerSilent(page);
}

Then('a screen reader hears {string} once, and not the timer', async ({ page }, text: string) => {
	await expectAnnouncedOnce(page, text);
});

Then('when making it fails, focus is on the footer\'s "Try again"', async ({ page, ctx }) => {
	ctx.requests?.finish(true);
	await expect(
		card(page, ctx, 'failed').getByRole('button', { name: m.tryAgain(), exact: true }),
	).toBeFocused();
});

Then(
	'the card closes, no comic is made, no error shows and the composer keeps what I typed',
	async ({ page, ctx }) => {
		await expect(anyActivityCard(page, 'comic')).toHaveCount(0);
		await expect(new ComposerPage(page).source).toHaveValue(ctx.typed ?? '');
		await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
		expect(await storedComics(page)).toHaveLength(0);
	},
);

Given(/^my system asks for (full|reduced) motion$/, async ({ page }, motion: string) => {
	await page.emulateMedia({ reducedMotion: motion === 'reduced' ? 'reduce' : 'no-preference' });
});

/** The card's elapsed time moves on from what it shows now. */
async function expectTimerCounts(page: Page, ctx: Ctx) {
	const time = card(page, ctx, 'running').getByText(/\d+:\d\d so far/);
	const first = await time.innerText();
	await expect(time).not.toHaveText(first, { timeout: 5000 });
}

Then("the card's timer counts up", async ({ page, ctx }) => {
	await expectTimerCounts(page, ctx);
});

Then('nothing in the card moves, and its timer still counts up', async ({ page, ctx }) => {
	const moving = await card(page, ctx, 'running').evaluate(
		(el) =>
			el
				.getAnimations({ subtree: true })
				.filter((animation) => Number(animation.effect?.getComputedTiming().duration ?? 0) > 0)
				.length,
	);
	expect(moving).toBe(0);
	await expectTimerCounts(page, ctx);
});

// REQ-823: a comic strip to read while the comic is written.

/** The strip's panels, by their bundled drawings: decoration, so they have no role or name. */
const stripPanels = (page: Page) => page.getByRole('dialog').locator('img[src^="/strip/"]');

async function expectCaptions(page: Page, captions: ReadonlyArray<string>) {
	await expect(stripPanels(page)).toHaveCount(4);
	for (const caption of captions) {
		await expect(page.getByRole('dialog').getByText(caption, { exact: true })).toBeAttached();
	}
}

/** Each panel's opacity and animation, in reading order. */
const stripMotion = (page: Page) =>
	stripPanels(page).evaluateAll((pictures) =>
		pictures.map((picture) => {
			const style = getComputedStyle(picture.parentElement ?? picture);
			return {
				opacity: Number(style.opacity),
				animated: style.animationName !== 'none',
				endless: style.animationIterationCount === 'infinite',
			};
		}),
	);

Then(
	'a strip of four panels shows where the comic styles were, captioned {string}, {string}, {string} and {string}',
	async ({ page }, first: string, second: string, third: string, fourth: string) => {
		const composer = new ComposerPage(page);
		await expectCaptions(page, [first, second, third, fourth]);
		await expect(stripPanels(page).first()).toBeVisible();
		await expect(composer.styleGroup).toHaveCount(0);
	},
);

Then('a screen reader finds nothing in the strip', async ({ page }) => {
	const hidden = await stripPanels(page).evaluateAll((pictures) =>
		pictures.map(
			(picture) =>
				picture.closest('[aria-hidden="true"]') !== null && picture.getAttribute('alt') === '',
		),
	);
	expect(hidden).toEqual([true, true, true, true]);
});

Then(
	'the first panel is there from the start, and the other three appear after it in turn, over and over',
	async ({ page }) => {
		const [first, ...rest] = await stripMotion(page);
		expect(first).toMatchObject({ opacity: 1, animated: false });
		expect(rest.map(({ animated, endless }) => animated && endless)).toEqual([true, true, true]);
		// Four seconds a panel: just after the start only the first one shows.
		expect(rest.map(({ opacity }) => opacity)).toEqual([0, 0, 0]);
	},
);

Then('all four panels show from the start, and nothing in the strip moves', async ({ page }) => {
	expect(await stripMotion(page)).toEqual(
		Array.from({ length: 4 }, () => ({ opacity: 1, animated: false, endless: false })),
	);
});

When('the comic is ready', async ({ ctx }) => {
	ctx.requests?.finish();
});

Then('the new comic opens, with no strip', async ({ page }) => {
	await expect(new WorkspacePage(page).title).toBeVisible({ timeout: 30_000 });
	await expect(page.locator('img[src^="/strip/"]')).toHaveCount(0);
});

When(
	/^I start making a comic from the article "([^"]*)" and it (fails|is cancelled)$/,
	async ({ page, ctx }, url: string, end: string) => {
		await startComic(page, ctx, url, { hold: true, failOnFinish: end === 'fails' });
		await expect(stripPanels(page)).toHaveCount(4);
		if (end === 'fails') {
			ctx.requests?.finish();
			await expect(card(page, ctx, 'failed')).toBeVisible();
		} else {
			await activate(
				page,
				card(page, ctx, 'running').getByRole('button', { name: m.cancelGeneration() }),
			);
		}
	},
);

Then(
	'the strip is gone and the comic styles are back, with {string} still chosen',
	async ({ page }, style: string) => {
		const composer = new ComposerPage(page);
		await expect(stripPanels(page)).toHaveCount(0);
		await expect(composer.styleGroup.getByRole('radio', { name: style })).toBeChecked();
	},
);

When(
	'I start making a comic from the article {string} with the app in Swedish',
	async ({ page, ctx }, url: string) => {
		await startComic(page, ctx, url, { hold: true }, 'sv-se');
	},
);

Then(
	"the strip's captions are {string}, {string}, {string} and {string}",
	async ({ page }, first: string, second: string, third: string, fourth: string) => {
		const composer = new ComposerPage(page, 'sv-se');
		await expect(composer.dialog).toBeVisible();
		await expectCaptions(page, [first, second, third, fourth]);
	},
);

When(
	'I start making a comic from the article {string} on a 320 px wide phone',
	async ({ page, ctx }, url: string) => {
		await page.setViewportSize({ width: 320, height: 720 });
		await startComic(page, ctx, url, { hold: true });
	},
);

Then(
	"the strip shows two panels per row, and the page doesn't scroll sideways",
	async ({ page }) => {
		const boxes = await stripPanels(page).evaluateAll((pictures) =>
			pictures.map((picture) => picture.getBoundingClientRect().top),
		);
		expect(boxes[0]).toBe(boxes[1]);
		expect(boxes[2]).toBe(boxes[3]);
		expect(boxes[2]).toBeGreaterThan(boxes[0]!);
		const right = await stripPanels(page).evaluateAll((pictures) =>
			Math.max(...pictures.map((picture) => picture.getBoundingClientRect().right)),
		);
		expect(right).toBeLessThanOrEqual(320);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			),
		).toBe(true);
	},
);

// REQ-828: a failure in Blot's speech bubble.

/** The failed card, whatever it is named in the language shown. */
const failedCard = (page: Page) => page.locator('section[data-state="failed"]');

/** The bubble: what holds the card's alert. */
const bubble = (page: Page) => failedCard(page).getByRole('alert').locator('xpath=..');

const splat = (page: Page) => failedCard(page).locator('img[src="/blot-splat.svg"]');

Then(
	'the error is in a speech bubble that starts with {string}, beside Blot as a splat',
	async ({ page }, word: string) => {
		await expect(bubble(page).locator(':scope > *').first()).toHaveText(word);
		await expect(splat(page)).toBeVisible();
		// The burst is drawn behind the words.
		expect(
			await bubble(page).evaluate((element) => getComputedStyle(element, '::after').clipPath),
		).toContain('polygon');
	},
);

Then(
	'a screen reader hears what failed, and neither {string} nor Blot',
	async ({ page, ctx }, word: string) => {
		expect(await alertText(page, ctx)).toContain(m.generationFailedComicTitle());
		expect(await alertText(page, ctx)).not.toContain(word);
		const hidden = failedCard(page).locator('[aria-hidden="true"]');
		await expect(hidden.filter({ hasText: word })).toHaveCount(1);
		await expect(splat(page)).toHaveAttribute('aria-hidden', 'true');
		await expect(splat(page)).toHaveAttribute('alt', '');
	},
);

When('I open "Show details" on a 320 px wide screen', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 720 });
	const details = failedCard(page).getByRole('button', { name: m.showDetails(), exact: true });
	await activate(page, details);
	await expect(details).toHaveAttribute('aria-expanded', 'true');
});

Then(
	"nothing in the bubble spills outside it, and the page doesn't scroll sideways",
	async ({ page }) => {
		const spilled = await bubble(page).evaluate((element) => {
			const box = element.getBoundingClientRect();
			return [...element.querySelectorAll('*')]
				.map((child) => ({ name: child.tagName, at: child.getBoundingClientRect() }))
				.filter(
					({ at }) =>
						at.width > 0 &&
						(at.left < box.left ||
							at.right > box.right ||
							at.top < box.top ||
							at.bottom > box.bottom),
				)
				.map(({ name }) => name);
		});
		expect(spilled).toEqual([]);
		// The card is as wide as what it stands in, never wider: the bubble doesn't push it out.
		const wider = await failedCard(page).evaluate((card) => {
			const own = card.getBoundingClientRect();
			const around = card.parentElement?.getBoundingClientRect();
			return around === undefined || own.right > around.right + 0.5 || own.left < around.left - 0.5;
		});
		expect(wider).toBe(false);
		expect(
			await page.evaluate(
				() => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
			),
		).toBe(true);
	},
);

When('I create a comic with the app in Swedish and it fails', async ({ page, ctx }) => {
	await startComic(page, ctx, STORY, failurePlan(undefined), 'sv-se');
	await expect(failedCard(page)).toBeVisible({ timeout: 30_000 });
});

Then('the bubble starts with {string}', async ({ page }, word: string) => {
	await expect(bubble(page).locator(':scope > *').first()).toHaveText(word);
});

Then('the bubble passes the accessibility check', async ({ page }) => {
	const { violations } = await new AxeBuilder({ page })
		.include('section[data-state="failed"]')
		.analyze();
	expect(violations.map(({ id }) => id)).toEqual([]);
});
