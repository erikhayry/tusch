import { Given, test } from '../bdd';
import { createComic, storedComic } from '../createdComic';

// Through the UI with the mock AI, as a user makes one (testing.md, "Build for real usage").
// Both variants: the cover and panel scenarios that use this step assume a portrait and a
// landscape image; a new comic is "Portrait only" (REQ-416-1), so the format is chosen here.
Given('I made a comic from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comic = await storedComic(page, await createComic(page, url, { imageFormat: 'both' }));
});

Given('I made five comics from the article {string}', async ({ page, ctx }, url: string) => {
	// Five covers, so there are more than the four that load right away (REQ-235-3).
	test.slow();
	for (let made = 0; made < 5; made++) {
		ctx.comic = await storedComic(page, await createComic(page, url));
	}
});
