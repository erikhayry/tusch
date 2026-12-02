import { expect } from '@playwright/test';
import { comicFrom, Then, When } from '../../../../tests/e2e/bdd';
import { activate } from '../../../../tests/e2e/keyboard';
import { storedComics } from '../../../../tests/e2e/storage';
import { LandingPage } from '../utils/landingPage';

When('I delete it from my library', async ({ page, ctx }) => {
	const landingPage = await new LandingPage(page).goto();
	await activate(page, landingPage.deleteComicButton(comicFrom(ctx).title));
});

Then('my library no longer shows it', async ({ page, ctx }) => {
	await expect(new LandingPage(page).card(comicFrom(ctx).title)).toBeHidden();
});

Then('it is no longer saved in this browser', async ({ page, ctx }) => {
	const { id } = comicFrom(ctx);
	await expect
		.poll(async () => (await storedComics(page)).map((comic) => comic.id))
		.not.toContain(id);
});
