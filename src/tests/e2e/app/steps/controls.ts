import { expect, type Page, test } from '@playwright/test';
import { Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { tabTo } from '../../keyboard';
import { storedComic } from '../../storage';
import { VIEWS } from '../../views';
import { bottomBar, focusInBar } from '../../workspace/toolbar';

type Reading = { name: string; byKeyboard: boolean; byMouse: boolean };

// What the When step read, for the Then step: kept per page, as scenarios run in parallel.
const READINGS = new WeakMap<Page, Reading[]>();

/** The address of each place the scenario names, once the comic is made. */
async function addressOf(page: Page, place: string, comicUrl: string): Promise<string> {
	switch (place) {
		case 'my library':
			return VIEWS.library;
		case 'Settings':
			return VIEWS.settings;
		case 'the comic page':
			return comicUrl;
		default: {
			const comic = await storedComic(page, comicUrl);
			return `${new URL(comicUrl).pathname}/panel/${comic.panels[0]?.id}`;
		}
	}
}

/**
 * The names of the visible buttons that show only an icon: every word in them is hidden from a
 * screen reader, so the name comes from `aria-label` or the label it points to.
 */
function iconButtonNames(page: Page): Promise<string[]> {
	return page.evaluate(() =>
		[...document.querySelectorAll<HTMLButtonElement>('button')]
			.filter((button) => button.checkVisibility())
			// A switch or other role is named by its own label; only a button's name is its icon's.
			.filter((button) => (button.getAttribute('role') ?? 'button') === 'button')
			.filter((button) => {
				const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
				for (let node = walker.nextNode(); node; node = walker.nextNode()) {
					const hidden = node.parentElement?.closest('[aria-hidden="true"]');
					if (node.textContent?.trim() && !hidden) {
						return false;
					}
				}
				return true;
			})
			// A Kit Select's trigger is named by its label, through `aria-labelledby`.
			.map(
				(button) =>
					button.getAttribute('aria-label') ??
					(button.getAttribute('aria-labelledby') ?? '')
						.split(' ')
						.map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
						.filter((text) => text !== '')
						.join(' '),
			),
	);
}

When(
	/^I open (my library|the comic page|the comic's panel|Settings) and move to each button that shows only an icon, with the keyboard and with the mouse$/,
	async ({ page, ctx }, place: string) => {
		await gotoHydrated(page, await addressOf(page, place, ctx.comicUrl!));
		const readings: Reading[] = [];
		const names = await iconButtonNames(page);
		// Each is reached by Tab as a keyboard user does, from the top: the panel's Delete sits in
		// the right panel, past the Pages list and the canvas (#801).
		test.info().setTimeout(test.info().timeout + names.length * 5_000);
		for (const name of names) {
			const button = page.getByRole('button', { name, exact: true });
			await expect(button, `a button that shows only an icon has a name`).toHaveCount(1);
			const tip = page.getByText(name, { exact: true });
			// The editor's bottom bar is one Tab stop; the arrow keys move along it (#795).
			if ((await bottomBar(page).getByRole('button', { name, exact: true }).count()) > 0) {
				await focusInBar(page, button);
			} else {
				await tabTo(page, button);
			}
			const byKeyboard = await tip.isVisible();
			await page.keyboard.press('Escape');
			await page.mouse.move(0, 0);
			await button.hover();
			await expect(tip).toBeVisible();
			readings.push({ name, byKeyboard, byMouse: await tip.isVisible() });
			await page.mouse.move(0, 0);
		}
		READINGS.set(page, readings);
	},
);

Then(
	'each one shows its name beside it, and a screen reader reads the same name',
	async ({ page }) => {
		for (const { name, byKeyboard, byMouse } of READINGS.get(page) ?? []) {
			expect(name, 'a name a screen reader reads').not.toBe('');
			expect(byKeyboard, `"${name}" shows its name on keyboard focus`).toBe(true);
			expect(byMouse, `"${name}" shows its name under the mouse`).toBe(true);
			await expect(page.getByRole('button', { name, exact: true })).toHaveAccessibleName(name);
		}
	},
);
