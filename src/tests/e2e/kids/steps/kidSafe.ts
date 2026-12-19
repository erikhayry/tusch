import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then } from '../../bdd';
import { API_PATHS } from '../../requests';
import { KidsPanelPage } from '../pages/kidsPanelPage';

Then('the picture was asked for as a kids picture', async ({ ctx }) => {
	const [body] = ctx.requests!.bodies;
	expect((JSON.parse(body!) as { kids?: boolean }).kids).toBe(true);
});

Then("I'm told {string} and {string}", async ({ page }, message: string, next: string) => {
	expect([message, next]).toEqual([m.kidsDrawFailed(), m.kidsDrawFailedNext()]);
	const alert = page.getByRole('main').getByRole('alert');
	await expect(alert).toContainText(message);
	await expect(alert).toContainText(next);
	await expect(page.getByRole('button', { name: m.tryAgain(), exact: true })).toBeFocused();
});

Then('what happens still reads {string}', async ({ page }, scene: string) => {
	await expect(new KidsPanelPage(page).scene).toHaveValue(scene);
});

Given('I note every request the app sends to make comics', async ({ page, ctx }) => {
	const requests: string[] = [];
	ctx.comicRequests = requests;
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (request.method() === 'POST' && pathname.startsWith(API_PATHS.comic)) {
			requests.push(pathname);
		}
	});
});

Then('the app asked the AI only for pictures', async ({ ctx }) => {
	expect(ctx.comicRequests).toContain(API_PATHS.panelImage);
	expect(new Set(ctx.comicRequests)).toEqual(new Set([API_PATHS.panelImage]));
});
