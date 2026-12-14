import { expect, test, type BrowserContext } from '@playwright/test';
import { KEY_COOKIE_NAME } from '#lib/utils/cookies.ts';
import { createComic } from '../../../tests/e2e/createdComic';
import { KEY_COPY } from '../../../tests/e2e/keyCopy';
import { LandingPage } from './utils/landingPage';

const ORIGIN = 'http://localhost:4173';

const keyCookie = async (context: BrowserContext) =>
	(await context.cookies()).find(({ name }) => name === KEY_COOKIE_NAME);

const setKeyCookie = (context: BrowserContext, value: string) =>
	context.addCookies([{ name: KEY_COOKIE_NAME, value, url: ORIGIN, httpOnly: true }]);

test.describe('welcome section', () => {
	test('is hidden when a key is stored', { tag: '@REQ-234-2' }, async ({ page, context }) => {
		await setKeyCookie(context, 'mock key');

		const landingPage = await new LandingPage(page).goto();

		await expect(landingPage.comicsHeading).toBeVisible();
		await expect(landingPage.welcomeHeading).toHaveCount(0);
		await expect(landingPage.keyInput).toHaveCount(0);
	});

	test(
		'is hidden once the user has created a comic, even without a key',
		{ tag: '@REQ-234-2' },
		async ({ page, context }) => {
			// A real user needs a key to generate; the comic is made through the UI, then the key is gone.
			await setKeyCookie(context, 'mock key');
			await createComic(page);
			await context.clearCookies({ name: KEY_COOKIE_NAME });
			expect(await keyCookie(context)).toBeUndefined();

			const landingPage = await new LandingPage(page).goto();

			await expect(landingPage.comicsHeading).toBeVisible();
			await expect(landingPage.welcomeHeading).toHaveCount(0);
		},
	);

	test(
		'never exposes the API key, shown or hidden',
		{ tag: ['@REQ-234-2'] },
		async ({ page, context }) => {
			const secret = 'sk-secret-welcome-value';
			const landingPage = await new LandingPage(page).goto();
			await expect(landingPage.welcomeHeading).toBeVisible();
			await landingPage.saveKey(secret);
			await expect(landingPage.welcome.getByText(KEY_COPY.keySaved)).toBeVisible();

			// Welcome hidden: the key is in the cookie now.
			await page.reload();
			await expect(landingPage.comicsHeading).toBeVisible();
			await expect(landingPage.welcomeHeading).toHaveCount(0);
			expect(await page.content()).not.toContain(secret);
			expect(await page.evaluate(() => document.cookie)).not.toContain(secret);

			// A cookie with a known value set directly, as on a returning visit.
			const otherSecret = 'sk-secret-cookie-value';
			await setKeyCookie(context, otherSecret);
			await page.reload();
			await expect(landingPage.comicsHeading).toBeVisible();
			expect(await page.content()).not.toContain(otherSecret);
			expect(await page.evaluate(() => document.cookie)).not.toContain(otherSecret);
		},
	);
});
