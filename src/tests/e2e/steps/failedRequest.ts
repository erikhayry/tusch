// Steps for an AI request that failed: its card, "Try again" and "Close", and
// Blot's speech bubble around the error.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { anyActivityCard } from '../activityCard';
import { Then, When } from '../bdd';
import { activate } from '../keyboard';
import { WorkspacePage } from '../workspace/pages/workspacePage';
import { STORY } from './comics';
import {
	COMIC_ADDRESS,
	alertText,
	card,
	failurePlan,
	quoted,
	startComic,
	startKeyCheck,
} from '../startedRequest';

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
	// A long comic names the part that failed instead of the comic (#1074).
	const failed = card(page, ctx, 'failed').or(
		page.getByRole('region', { name: /^Couldn't write panels \d+ to \d+$/ }),
	);
	await activate(page, failed.getByRole('button', { name: m.tryAgain(), exact: true }));
});

When(/^I choose "Close"(?: in the activity card)?$/, async ({ page, ctx }) => {
	const failed = card(page, ctx, 'failed');
	// The card moves focus to "Try again" once it settles (REQ-375-2). Tabbing on before that
	// lands lets the late focus take Enter, which then tries again instead of closing (#702).
	await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeFocused();
	await activate(page, failed.getByRole('button', { name: m.close(), exact: true }));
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
			// The photo goes ahead again with each try, so each image request names a new file.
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

// a failure in Blot's speech bubble.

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
		// The card is inside the screen: the bubble doesn't push it out.
		const wider = await failedCard(page).evaluate((card) => {
			const own = card.getBoundingClientRect();
			return own.right > document.documentElement.clientWidth + 0.5 || own.left < -0.5;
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
