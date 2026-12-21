// Steps for AI requests and their activity card, shared by the composer and Settings
// (REQ-032, REQ-041 to REQ-043, REQ-375, REQ-447, REQ-449).
import { expect, type Page } from '@playwright/test';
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
async function startComic(page: Page, ctx: Ctx, source: string, plan: Plan) {
	await setUpAi(page);
	ctx.requests = await control(page, 'comic', plan);
	ctx.card = 'comic';
	ctx.typed = source;
	const composer = new ComposerPage(page);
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
