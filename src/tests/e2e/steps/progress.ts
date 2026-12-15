import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { CreatePage } from '../../../routes/(local)/comic/create/test/utils/createPage';
import { PanelPage } from '../../../routes/(local)/comic/[id]/[panel]/test/utils/panelPage';
import { CreatePage as SettingsPage } from '../../../routes/settings/test/utils/createPage';
import { Given, Then, When } from '../bdd';
import { holdRequest } from '../holdRequest';
import { FAILURE_RESULT } from '../stubbedFailure';
import { activate } from '../keyboard';

const SAVE_MODELS_REQUEST = /\?\/config/;
const CREATE_COMIC_REQUEST = /\?\/create-comic/;
const COMIC_URL = /\/comic\/[0-9a-f-]{36}$/;

/** What the running submission waits on, per page: let it through, then see it end. */
const running = new WeakMap<Page, { release: () => void; finished: () => Promise<void> }>();

const loaderBar = (page: Page) => page.getByTestId('loader-test-id').getByRole('progressbar');
const comicDialog = (page: Page) => page.getByRole('dialog', { name: m.creatingComicTitle() });
const announced = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

// REQ-032

Given('I made a comic whose panel 1 has an image I replaced', async ({ page }) => {
	const { panelPage } = await PanelPage.openWithImage(page, 'both');
	await activate(page, panelPage.replaceImageButton);
	await expect(panelPage.restoreImageButton).toBeVisible();
});

When(
	/^I (save the models on Settings|restore panel 1's previous image), pressing it twice in a row$/,
	async ({ page, ctx }, action: string) => {
		let runs = 0;
		if (action === 'save the models on Settings') {
			page.on('request', (request) => {
				if (request.method() === 'POST' && SAVE_MODELS_REQUEST.test(request.url())) {
					runs += 1;
				}
			});
			const settings = await new SettingsPage(page).goto();
			const release = await holdRequest(page, SAVE_MODELS_REQUEST);
			await activate(page, settings.saveModelsButton);
			await page.keyboard.press('Enter');
			await expect(loaderBar(page)).toBeVisible();
			release();
			await expect(loaderBar(page)).toBeHidden();
		} else {
			// Slow the file removal, so the restore still runs when the second press arrives.
			await page.evaluate(() => {
				const removed: string[] = [];
				(window as unknown as { __removed: string[] }).__removed = removed;
				const original = FileSystemDirectoryHandle.prototype.removeEntry;
				FileSystemDirectoryHandle.prototype.removeEntry = async function (name, options) {
					removed.push(name);
					await new Promise((resolve) => setTimeout(resolve, 1000));
					return original.call(this, name, options);
				};
			});
			const panelPage = new PanelPage(page);
			await activate(page, panelPage.restoreImageButton);
			await page.keyboard.press('Enter');
			await expect(loaderBar(page)).toBeVisible();
			await expect(panelPage.restoreImageButton).toBeHidden();
			const removed = await page.evaluate(
				() => (window as unknown as { __removed: string[] }).__removed,
			);
			// A restore removes each file of the replaced image once; a second run would repeat them.
			expect(removed.length).toBeGreaterThan(0);
			runs = Math.max(...removed.map((name) => removed.filter((other) => other === name).length));
		}
		ctx.url = String(runs);
	},
);

Then('a progress bar showed while it ran, and it ran once', async ({ page, ctx }) => {
	await expect(loaderBar(page)).toBeHidden();
	expect(ctx.url).toBe('1');
});

// REQ-041, REQ-042, REQ-043

async function startHeld(page: Page, request: RegExp, submit: () => Promise<void>) {
	const release = await holdRequest(page, request);
	await submit();
	return release;
}

When(
	/^I save the models on Settings( and it fails)? and it is still running after (\d+) seconds$/,
	async ({ page }, fails: string | undefined, seconds: number) => {
		await page.clock.install();
		const settings = await new SettingsPage(page).goto();
		let release: () => void = () => {};
		if (fails) {
			// Held like the others, so the loader stays up, and answered with a failure once released.
			const released = new Promise<void>((resolve) => {
				release = resolve;
			});
			await page.route(SAVE_MODELS_REQUEST, async (route) => {
				await released;
				await route.fulfill(FAILURE_RESULT);
			});
		} else {
			release = await holdRequest(page, SAVE_MODELS_REQUEST);
		}
		await activate(page, settings.saveModelsButton);
		await expect(loaderBar(page)).toBeVisible();
		await page.clock.runFor(Number(seconds) * 1000);
		running.set(page, {
			release,
			finished: () =>
				fails
					? expect(page.getByTestId('error-test-id')).toBeVisible()
					: expect(loaderBar(page)).toHaveCount(0),
		});
	},
);

When(
	/^I make a comic from an article and it is still running after (\d+) seconds$/,
	async ({ page }, seconds: number) => {
		await page.clock.install();
		const create = await new CreatePage(page).goto();
		await create.fillUrl('https://example.com/article');
		const release = await startHeld(page, CREATE_COMIC_REQUEST, async () => {
			await create.submit();
		});
		await expect(comicDialog(page)).toBeVisible();
		await page.clock.runFor(Number(seconds) * 1000);
		running.set(page, { release, finished: () => expect(page).toHaveURL(COMIC_URL) });
	},
);

When('it finishes', async ({ page }) => {
	const submission = running.get(page);
	expect(submission).toBeDefined();
	submission?.release();
	await submission?.finished();
});

Then(
	/^the loader reads "([^"]*)" over a progress bar with no value named by it$/,
	async ({ page }, label: string) => {
		expect(label).toBe(m.loadingSaveSettings());
		await expect(page.getByText(label)).toBeVisible();
		await expect(page.getByText(m.loading(), { exact: true })).toBeHidden();
		await expect(loaderBar(page)).not.toHaveAttribute('value');
		await expect(loaderBar(page)).toHaveAccessibleName(label);
	},
);

Then("the comic's dialog shows in place of the loader", async ({ page }) => {
	await expect(comicDialog(page)).toBeVisible();
	await expect(page.getByText(m.loadingCreateComic())).toBeHidden();
	await expect(page.getByRole('progressbar')).toHaveCount(1);
	await expect(loaderBar(page)).toHaveCount(0);
});

Then(/^(the|no) loader shows "([^"]*)"$/, async ({ page }, which: string, seconds: string) => {
	const elapsed = page.getByText(seconds, { exact: true });
	if (which === 'the') {
		await expect(elapsed).toBeVisible();
	} else {
		await expect(comicDialog(page)).toBeVisible();
		await expect(elapsed).toBeHidden();
	}
});

Then('the loader and its seconds are gone', async ({ page }) => {
	await expect(loaderBar(page)).toHaveCount(0);
	await expect(page.getByText(/^\d+ s$/)).toHaveCount(0);
});

Then(
	'{string} is announced once, and the ticking time is in no live region',
	async ({ page }, text: string) => {
		await expect(announced(page, text)).toHaveCount(1);
		const ticking = page
			.getByText(/^\d+ s$/)
			.or(comicDialog(page).getByRole('timer'))
			.first();
		await expect(ticking).toBeVisible();
		expect(
			await ticking.evaluate((el) =>
				el.closest(
					'[role="status"], [role="alert"], [role="log"], [aria-live]:not([aria-live="off"])',
				),
			),
		).toBeNull();
	},
);

Then('{string} is announced', async ({ page }, text: string) => {
	expect(text).toBe(m.done());
	await expect(announced(page, text)).toHaveCount(1);
});

Then('the error is shown, and {string} is not announced', async ({ page }, text: string) => {
	await expect(page.getByTestId('error-test-id')).toBeVisible();
	await expect(announced(page, text)).toHaveCount(0);
});

Then("the new comic's page opens", async ({ page }) => {
	await expect(page).toHaveURL(COMIC_URL);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});
