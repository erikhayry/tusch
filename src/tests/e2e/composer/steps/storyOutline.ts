// The outline before a comic's panels are written (#885).
import { expect, type Page } from '@playwright/test';
import { PANELS_PER_LAYOUT } from '#lib/types/comic.ts';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate, tabTo, typeInto } from '../../keyboard';
import { storedComic } from '../../storage';
import { ComposerPage } from '../pages/composerPage';
import { ask, questions, sentComic } from './storyQuestions';

const outline = (page: Page) =>
	new ComposerPage(page).dialog.getByRole('form', { name: m.outlineTitle(), exact: true });

const line = (page: Page, number: number) =>
	outline(page).getByLabel(m.pageNumber({ number }), { exact: true });

const panelsOf = (page: Page, number: number) =>
	outline(page).getByRole('radiogroup', { name: m.outlinePanels({ number }), exact: true });

const button = (page: Page, name: string) =>
	outline(page).getByRole('button', { name, exact: true });

const writing = (page: Page) => page.getByRole('region', { name: m.writingOutline(), exact: true });

/** Picks a page's number of panels: Tab reaches the picked one, the arrows move and pick. */
async function givePanels(page: Page, number: number, count: number) {
	const group = panelsOf(page, number);
	const wanted = group.getByRole('radio', { name: String(count), exact: true });
	await tabTo(page, group.getByRole('radio', { checked: true }));
	for (let presses = 0; presses < 3; presses++) {
		if ((await wanted.getAttribute('aria-checked')) === 'true') {
			break;
		}
		await page.keyboard.press('ArrowRight');
	}
	await expect(wanted).toHaveAttribute('aria-checked', 'true');
}

When(
	'I ask for a comic from the article {string} while the AI is slow to write the outline',
	async ({ page, ctx }, source: string) => {
		await ask(page, ctx, { source, instructions: 'mock-outline' }, {}, { hold: true });
	},
);

When(
	"I ask for a comic from the article {string} while the outline can't be reached",
	async ({ page, ctx }, source: string) => {
		await ask(page, ctx, { source, instructions: 'mock-outline' }, {}, { failFirst: 1 });
	},
);

Then(
	'"The outline" shows 3 pages with 2, 1 and 4 panels, with focus on the first line',
	async ({ page }) => {
		await expect(outline(page)).toBeVisible();
		await expect(outline(page).getByRole('listitem')).toHaveCount(3);
		for (const [at, count] of [2, 1, 4].entries()) {
			await expect(line(page, at + 1)).not.toHaveValue('');
			await expect(panelsOf(page, at + 1).getByRole('radio', { checked: true })).toHaveText(
				String(count),
			);
		}
		await expect(line(page, 1)).toBeFocused();
		await expect(new ComposerPage(page).source).toBeHidden();
	},
);

Then(
	'the outline was written from my answers, and no comic is being written yet',
	async ({ ctx }) => {
		expect(ctx.outlineRequests!.bodies).toHaveLength(1);
		expect(JSON.parse(ctx.outlineRequests!.bodies[0]!)).toMatchObject({
			answers: [
				{ question: 'Whose story is it?', answer: 'A soldier' },
				{ question: 'How does it end?', answer: 'With the shots' },
			],
		});
		expect(ctx.requests!.bodies).toHaveLength(0);
	},
);

When(
	"I change page {int}'s line to {string} and give it {int} panels",
	async ({ page }, number: number, text: string, count: number) => {
		await expect(line(page, 1)).toBeFocused();
		await typeInto(page, line(page, number), text);
		await givePanels(page, number, count);
	},
);

When('I move page 3 up, delete page 3 and add a page {string}', async ({ page }, text: string) => {
	const moved = await line(page, 3).inputValue();
	await activate(page, button(page, m.movePageUp({ number: 3 })));
	await expect(line(page, 2)).toHaveValue(moved);
	await activate(page, button(page, m.deleteOutlinePage({ number: 3 })));
	await expect(outline(page).getByRole('listitem')).toHaveCount(2);
	// The row went, and focus with it to Add page.
	await expect(button(page, m.addPage())).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(line(page, 3)).toBeFocused();
	await page.keyboard.type(text);
});

When('I press "Write the panels" in the outline', async ({ page }) => {
	await activate(page, button(page, m.writePanels()));
});

Then(
	'the comic is written from the outline {string} with {int} panels, {string} with {int} panels and {string} with {int} panels',
	async (
		{ ctx },
		first: string,
		firstPanels: number,
		second: string,
		secondPanels: number,
		third: string,
		thirdPanels: number,
	) => {
		expect((await sentComic(ctx)).outline).toEqual([
			{ line: first, panels: firstPanels },
			{ line: second, panels: secondPanels },
			{ line: third, panels: thirdPanels },
		]);
	},
);

Then('the comic has 10 panels on 3 pages of 4, 4 and 2', async ({ page }) => {
	const comic = await storedComic(page, page.url());
	expect(comic.panels).toHaveLength(10);
	expect(comic.pages!.map(({ layout }) => PANELS_PER_LAYOUT[layout])).toEqual([4, 4, 2]);
	// Every place holds a panel, in the comic's order.
	expect(comic.pages!.flatMap(({ slots }) => slots)).toEqual(comic.panels.map(({ id }) => id));
});

When("I change page 2's line to {string} and go back", async ({ page }, text: string) => {
	await expect(line(page, 1)).toBeFocused();
	await typeInto(page, line(page, 2), text);
	await activate(page, button(page, m.backToForm()));
});

Then('the questions show again with {string} picked', async ({ page }, answer: string) => {
	const form = questions(page);
	await expect(outline(page)).toHaveCount(0);
	await expect(form.getByRole('radio', { name: answer, exact: true })).toHaveAttribute(
		'aria-checked',
		'true',
	);
	await expect(form.getByRole('radio').first()).toBeFocused();
});

When('I press "Make the outline" again', async ({ page }) => {
	await activate(page, questions(page).getByRole('button', { name: m.makeOutline(), exact: true }));
});

Then(
	"page 2's line is {string}, and the outline was written once",
	async ({ page, ctx }, text: string) => {
		await expect(line(page, 2)).toHaveValue(text);
		await expect(line(page, 1)).toBeFocused();
		expect(ctx.outlineRequests!.bodies).toHaveLength(1);
	},
);

When('I go back from the outline', async ({ page }) => {
	await activate(page, button(page, m.backToForm()));
});

Then('the dialog\'s footer says "Writing the outline" with the time', async ({ page }) => {
	await expect(writing(page)).toContainText(m.elapsedSoFar({ time: '0:00' }));
});

When('I press "Cancel generation" while the outline is written', async ({ page, ctx }) => {
	await activate(page, writing(page).getByRole('button', { name: m.cancelGeneration() }));
	await expect.poll(() => ctx.outlineRequests!.aborted.length).toBe(1);
	ctx.outlineRequests!.finish();
});

When('I empty every line and press "Write the panels"', async ({ page }) => {
	await expect(line(page, 1)).toBeFocused();
	for (const number of [1, 2, 3]) {
		await typeInto(page, line(page, number), '');
	}
	await activate(page, button(page, m.writePanels()));
});

Then(
	'the outline says {string} with focus on the first line, and nothing is sent',
	async ({ page, ctx }, text: string) => {
		await expect(outline(page).getByRole('alert')).toHaveText(text);
		await expect(line(page, 1)).toBeFocused();
		await expect(line(page, 1)).toHaveAccessibleDescription(text);
		expect(ctx.requests!.bodies).toHaveLength(0);
	},
);
