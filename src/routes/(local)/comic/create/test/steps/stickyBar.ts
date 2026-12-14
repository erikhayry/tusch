import { m } from '#lib/paraglide/messages.js';
import { expect } from '@playwright/test';
import { Then, When } from '../../../../../../tests/e2e/bdd';
import { CreatePage } from '../utils/createPage';

// Short, so the sticky bar overlaps controls further down the form.
const PHONE_HEIGHT = 640;
const MAX_STOPS = 80;

When('I choose the "Custom" comic style', async ({ page, ctx }) => {
	// The Tab step below opens the page again at each width and repeats this choice.
	await new CreatePage(page).chooseStyle(m.styleCustom());
	ctx.customChosen = true;
});

When('I Tab from "Back to comics" to "Create comic"', async ({ page, ctx }) => {
	ctx.tabStops = [];
	for (const width of ctx.screenWidths ?? []) {
		await page.setViewportSize({ width, height: PHONE_HEIGHT });
		const createPage = new CreatePage(page);
		await createPage.goto();
		if (ctx.customChosen) {
			await createPage.chooseStyle(m.styleCustom());
		}
		await page.evaluate(() => window.scrollTo(0, 0));
		await page.getByRole('main').getByRole('link', { name: m.backToComics() }).focus();

		const stops = [];
		for (let presses = 0; presses < MAX_STOPS; presses++) {
			await page.keyboard.press('Tab');
			const stop = await page.evaluate(() => {
				const el = document.activeElement;
				const barElement = document.querySelector('[data-sticky-footer]');
				const bar = barElement?.getBoundingClientRect();
				const box = el?.getBoundingClientRect();
				return {
					name: el?.getAttribute('aria-label') ?? el?.textContent?.trim() ?? el?.id ?? '',
					// "Cancel" and "Create comic" are the bar itself, so it can't cover them.
					inBar: Boolean(el && barElement?.contains(el)),
					top: box?.top ?? 0,
					bottom: box?.bottom ?? 0,
					barTop: bar?.top ?? Number.NaN,
					viewport: window.innerHeight,
				};
			});
			stops.push(stop);
			if (await createPage.submitButton.evaluate((el) => el === document.activeElement)) {
				break;
			}
		}
		await expect(createPage.submitButton).toBeFocused();
		ctx.tabStops.push({ width, stops });
	}
});

Then(
	'each control I reach is fully in view and not covered by the bar with "Cancel" and "Create comic"',
	async ({ ctx }) => {
		expect(ctx.tabStops).toHaveLength(2);
		for (const { width, stops } of ctx.tabStops ?? []) {
			for (const stop of stops.filter(({ inBar }) => !inBar)) {
				const where = `${stop.name} at ${width} px`;
				expect(stop.top, `${where}: top`).toBeGreaterThanOrEqual(0);
				expect(stop.bottom, `${where}: bottom`).toBeLessThanOrEqual(stop.viewport);
				// Nothing of it may reach below the bar's top edge.
				expect(stop.bottom, `${where}: under the bar`).toBeLessThanOrEqual(stop.barTop + 0.5);
			}
		}
	},
);
