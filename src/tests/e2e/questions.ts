// The AI's questions before it makes something (#880, #884, #1020): a group of buttons each.
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';

/** Every answer in `box`, of all its questions in order. */
export const answers = (box: Locator) => box.locator('button[aria-pressed]');

/** `count` questions, each with its first answer picked and recommended, focus on the first. */
export async function expectQuestions(box: Locator, count: number) {
	const groups = box.getByRole('group');
	await expect(groups).toHaveCount(count);
	for (const group of await groups.all()) {
		const first = group.getByRole('button').first();
		await expect(first).toHaveAttribute('aria-pressed', 'true');
		await expect(first).toContainText(m.recommended());
		await expect(group.getByRole('button', { pressed: true })).toHaveCount(1);
	}
	await expect(answers(box).first()).toBeFocused();
}

/** Moves from the first answer to the next, which must be `name`, and presses it. */
export async function pickNext(page: Page, box: Locator, name: string) {
	const next = box.getByRole('button', { name, exact: true });
	await expect(answers(box).first()).toBeFocused();
	await page.keyboard.press('ArrowDown');
	await expect(next).toBeFocused();
	await expect(next).toHaveAttribute('aria-pressed', 'false');
	await page.keyboard.press('Enter');
	await expect(next).toHaveAttribute('aria-pressed', 'true');
}
