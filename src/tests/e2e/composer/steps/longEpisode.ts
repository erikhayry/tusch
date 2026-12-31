// A new episode of more than 20 panels is written in parts, like any long comic (#1129).
import { expect } from '@playwright/test';
import type { Comic } from '#lib/types/comic.ts';
import { Then, When } from '../../bdd';
import { setUpAi } from '../../createdComic';
import { startEpisode } from '../../episodes';
import { watchFooter } from '../../footerTexts';
import { LibraryPage } from '../../library/pages/libraryPage';
import { stored } from '../../panelImages';
import { control } from '../../requests';
import { STORY } from '../../steps/comics';
import { COMIC_ADDRESS } from '../../startedRequest';

When(
	'I make a new episode of it with {int} panels as {string}',
	async ({ page, ctx }, panels: number, story: string) => {
		await watchFooter(page);
		// The comic's page is open already, and the watch starts with the next page that loads.
		await page.reload();
		await setUpAi(page);
		const composer = await startEpisode(page, ctx);
		ctx.requests = await control(page, 'comic');
		ctx.partRequests = await control(page, 'morePanels');
		const continued = story === 'Continue the story';
		await composer.fill({
			storyKind: continued ? 'continue' : 'new',
			...(continued ? {} : { source: STORY }),
			panels: String(panels),
		});
		await composer.create();
		await expect(page).toHaveURL(COMIC_ADDRESS, { timeout: 30_000 });
		ctx.comicUrls = [...(ctx.comicUrls ?? [ctx.comicUrl!]), page.url()];
		ctx.comicUrl = page.url();
	},
);

Then(
	'the new comic has every earlier character with the same name and description',
	async ({ page, ctx }) => {
		const made = await stored(page, ctx);
		const before = (ctx.before as Comic).characters;
		const named = ({ name, description }: Comic['characters'][number]) => ({ name, description });
		expect(made.characters.slice(0, before.length).map(named)).toEqual(before.map(named));
	},
);

Then('my library shows both comics as one series', async ({ page, ctx }) => {
	const library = new LibraryPage(page);
	await library.goto();
	const episodes = await library.openSeries((ctx.before as Comic).title);
	await expect(
		episodes.getByRole('listitem').filter({ has: page.getByRole('heading') }),
	).toHaveCount(2);
});
