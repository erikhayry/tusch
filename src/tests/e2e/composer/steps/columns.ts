// The composer's scrolling columns and the keyboard (#943).

import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When } from '../../bdd';
import { ComposerPage } from '../pages/composerPage';

const column = (page: Page, name: string) =>
	new ComposerPage(page).dialog.getByRole('group', { name, exact: true });

const isFocused = (locator: Locator) =>
	locator.evaluate((el) => el === document.activeElement).catch(() => false);

Given('I open New comic on a 1024 by 700 px screen', async ({ page }) => {
	await page.setViewportSize({ width: 1024, height: 700 });
	await new ComposerPage(page).goto();
});

Then('the dialog has no accessibility violations', async ({ page }) => {
	const { violations } = await new AxeBuilder({ page }).analyze();
	expect(violations.map(({ id }) => id)).toEqual([]);
});

When(
	'I press Shift+Tab from "Cancel generation" until focus is on the column named {string}',
	async ({ page }, name: string) => {
		const composer = new ComposerPage(page);
		await expect(
			composer.dialog.getByRole('button', { name: m.cancelGeneration(), exact: true }),
		).toBeFocused();
		const target = column(page, name);
		// The column really has more than it shows: else there is nothing to scroll.
		expect(await target.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
		for (let presses = 0; presses < 10 && !(await isFocused(target)); presses++) {
			await page.keyboard.press('Shift+Tab');
		}
		await expect(target).toBeFocused();
	},
);

When('I press End', async ({ page }) => {
	await page.keyboard.press('End');
});

Then('the column has scrolled to {string}', async ({ page }, label: string) => {
	const composer = new ComposerPage(page);
	const field = composer.dialog.getByLabel(label, { exact: true });
	const box = column(page, m.composerDetailsLabel());
	await expect
		.poll(async () => {
			const [inner, outer] = await Promise.all([field.boundingBox(), box.boundingBox()]);
			return (
				inner !== null &&
				outer !== null &&
				inner.y >= outer.y &&
				inner.y + inner.height <= outer.y + outer.height
			);
		})
		.toBe(true);
	// End went all the way: the column shows its last line.
	await expect
		.poll(() => box.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop))
		.toBeLessThanOrEqual(1);
});

/** Whether each stop of a Tab walk through the dialog was a scroll box. */
const walked = new WeakMap<Page, ReadonlyArray<boolean>>();

When('I press Tab through the dialog', async ({ page }) => {
	const stops: Array<boolean> = [];
	const seen = new Set<string>();
	// The dialog keeps focus inside it, so the walk ends where it began.
	for (let presses = 0; presses < 80; presses++) {
		await page.keyboard.press('Tab');
		const stop = await page.evaluate(() => {
			const el = document.activeElement as HTMLElement;
			el.dataset.walk ??= String(document.querySelectorAll('[data-walk]').length);
			const { overflowY } = getComputedStyle(el);
			const control = /^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName);
			return { id: el.dataset.walk, box: !control && /auto|scroll/.test(overflowY) };
		});
		if (seen.has(stop.id)) {
			break;
		}
		seen.add(stop.id);
		stops.push(stop.box);
	}
	walked.set(page, stops);
});

Then('focus never lands on a column itself, only on its fields', async ({ page }) => {
	const stops = walked.get(page) ?? [];
	expect(stops.length).toBeGreaterThan(5);
	expect(stops.filter((box) => box)).toEqual([]);
	await expect(
		new ComposerPage(page).dialog.getByRole('group', { name: m.composerDetailsLabel() }),
	).toHaveCount(0);
});
