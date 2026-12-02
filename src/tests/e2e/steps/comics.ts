import { Given } from '../bdd';
import { createComic, storedComic } from '../createdComic';

// Through the UI with the mock AI, as a user makes one (testing.md, "Build for real usage").
Given('I made a comic from the article {string}', async ({ page, ctx }, url: string) => {
	ctx.comic = await storedComic(page, await createComic(page, url));
});
