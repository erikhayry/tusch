import { Given, When } from '../bdd';
import { gotoHydrated } from '../gotoHydrated';
import { setSafeArea, UPRIGHT } from '../safeArea';
import { VIEWS } from '../views';

/** The places a step names, in the user's words (docs/rules/testing.md, "Scenarios"). */
const PLACES: Record<string, string> = {
	'my library': VIEWS.library,
	'the composer': VIEWS.composer,
	Settings: VIEWS.settings,
};

When(
	/^I open (my library|the composer|Settings|the comic page|its comic page) on a (\d+) px wide screen$/,
	async ({ page, ctx }, place: string, width: string) => {
		ctx.widths = [Number(width)];
		await page.setViewportSize({ width: Number(width), height: 1200 });
		await gotoHydrated(page, place.endsWith('comic page') ? ctx.comicUrl! : (PLACES[place] ?? '/'));
	},
);

When('I open my library on a wide screen', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 768 });
	await gotoHydrated(page, VIEWS.library);
});

Given('I installed Tusch on a phone with a notch', async ({ page }) => {
	await setSafeArea(page, UPRIGHT);
});
