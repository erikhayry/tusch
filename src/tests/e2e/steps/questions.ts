// The AI's questions, answered with a button each (#1020), in the Redraw box and in New comic.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Then, When } from '../bdd';
import { answers } from '../questions';

const answer = (page: Page, name: string) =>
	answers(page.getByRole('dialog')).filter({ hasText: name });

/** The answer pressed last is the only one picked to its question. */
async function expectPicked(page: Page, ctx: Ctx) {
	const picked = answer(page, ctx.answer!);
	const question = page.getByRole('dialog').getByRole('group').filter({ hasText: ctx.answer! });
	await expect(picked).toHaveAttribute('aria-pressed', 'true');
	await expect(question.getByRole('button', { pressed: true })).toHaveCount(1);
}

Then(
	'each of the {int} questions has {int} buttons to answer with',
	async ({ page }, questions: number, count: number) => {
		const groups = page.getByRole('dialog').getByRole('group');
		await expect(groups).toHaveCount(questions);
		for (const group of await groups.all()) {
			await expect(group.getByRole('button')).toHaveCount(count);
		}
	},
);

/** Arrows from the focused answer to the one named, in the same question, and presses it. */
When('I press the answer {string}', async ({ page, ctx }, name: string) => {
	const target = answer(page, name);
	const focused = answers(page.getByRole('dialog')).and(page.locator(':focus'));
	await expect(focused).toHaveCount(1);
	for (
		let step = 0;
		step < 3 && !(await target.evaluate((el) => el === document.activeElement));
		step++
	) {
		await page.keyboard.press('ArrowDown');
	}
	await expect(target).toBeFocused();
	await page.keyboard.press('Enter');
	ctx.answer = name;
});

When('I go back and press the answer {string}', async ({ page, ctx }, name: string) => {
	await page.keyboard.press('Shift+Tab');
	// Shift + Tab comes to the question's picked answer; the arrow moves on to the next.
	await page.keyboard.press('ArrowDown');
	await expect(answer(page, name)).toBeFocused();
	await page.keyboard.press('Enter');
	ctx.answer = name;
});

Then(
	"it is the one answer picked to its question, with focus on the next question's {string}",
	async ({ page, ctx }, next: string) => {
		await expectPicked(page, ctx);
		await expect(answer(page, next)).toBeFocused();
	},
);

Then(
	/^it is the one answer picked to its question, with focus on "(Draw|Make the outline)"$/,
	async ({ page, ctx }, button: string) => {
		await expectPicked(page, ctx);
		const name = button === 'Draw' ? m.draw() : m.makeOutline();
		await expect(page.getByRole('dialog').getByRole('button', { name, exact: true })).toBeFocused();
	},
);

Then('no image was asked for', async ({ ctx }) => {
	expect(ctx.requests!.bodies).toHaveLength(0);
});
