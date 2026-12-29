// A new AI comic has no cover until the user draws it (REQ-1075-1, REQ-006, REQ-416-2).
import { expect } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { anyActivityCard } from '../../activityCard';
import { Then, When } from '../../bdd';
import { coverOf, openCover, stageButton } from '../../covers';
import { createComic } from '../../createdComic';
import { makeEpisode } from '../../episodes';
import { STORY } from '../../steps/comics';
import { makeCover } from '../../workspace/steps/cover';
import { WorkspacePage } from '../../workspace/pages/workspacePage';

When(
	/^I make a comic (from a typed story|as a new episode of a comic I made)$/,
	async ({ page, ctx }, from: string) => {
		if (from === 'from a typed story') {
			ctx.comicUrl = await createComic(page, { source: STORY });
			return;
		}
		ctx.comicUrl = await createComic(page);
		await makeEpisode(page, ctx);
	},
);

Then(
	'its comic page opens with its panels, shows no cover and offers {string}',
	async ({ page, ctx }, name: string) => {
		const workspace = new WorkspacePage(page);
		expect(await workspace.panels.count()).toBeGreaterThan(0);
		expect(await coverOf(page, ctx)).toBeUndefined();
		await openCover(page, ctx);
		await expect(workspace.stage.locator('img')).toHaveCount(0);
		await expect(workspace.stage.getByText(m.noCoverImage(), { exact: true })).toBeVisible();
		await expect(stageButton(page, name)).toBeVisible();
	},
);

Then('no cover is being drawn', async ({ page, ctx }) => {
	await expect(anyActivityCard(page, 'cover')).toHaveCount(0);
	// The page keeps what it asked for since it loaded: it asked for no cover image.
	const asked = await page.evaluate(
		() =>
			performance
				.getEntriesByType('resource')
				.filter((entry) => new URL(entry.name).pathname === '/api/comics/cover-image').length,
	);
	expect(asked).toBe(0);
	expect(await coverOf(page, ctx)).toBeUndefined();
});

When('I select its cover and press {string}', async ({ page, ctx }, name: string) => {
	expect(name).toBe(m.draw());
	// A cover that is there offers "Redraw" instead.
	await openCover(page, ctx);
	await expect(stageButton(page, name)).toBeVisible();
	await makeCover(page, ctx);
});
