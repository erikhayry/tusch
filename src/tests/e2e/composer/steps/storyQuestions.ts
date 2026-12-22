// The AI asks about the story before it writes a comic from a link (#884).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { type Ctx, Given, Then, When } from '../../bdd';
import { setUpAi } from '../../createdComic';
import { activate } from '../../keyboard';
import { control, type Plan } from '../../requests';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { STORY } from '../../steps/comics';
import { storedComics } from '../../storage';
import { switchOff } from '../../workspace/steps/askBeforeDrawing';
import { type ComicFields, ComposerPage } from '../pages/composerPage';

/** The questions, in New comic, in the form's place. */
export const questions = (page: Page) =>
	new ComposerPage(page).dialog.getByRole('form', { name: m.storyQuestionsTitle(), exact: true });

const reading = (page: Page) => page.getByRole('region', { name: m.readingArticle(), exact: true });

/** Fills in New comic and presses Create comic, with each of its requests recorded. */
export async function ask(
	page: Page,
	ctx: Ctx,
	fields: ComicFields,
	plan: Plan = {},
	outlinePlan: Plan = {},
	checkPlan: Plan = {},
) {
	await setUpAi(page);
	ctx.storyRequests = await control(page, 'storyQuestions', plan);
	ctx.outlineRequests = await control(page, 'storyOutline', outlinePlan);
	ctx.checkRequests = await control(page, 'storyCheck', checkPlan);
	ctx.requests = await control(page, 'comic');
	ctx.typed = fields.source ?? '';
	const composer = new ComposerPage(page);
	await composer.goto();
	await composer.fill(fields);
	await composer.create();
}

When(
	'I ask for a comic from the article {string} with the instructions {string}',
	async ({ page, ctx }, source: string, instructions: string) => {
		await ask(page, ctx, { source, instructions });
	},
);

When(
	'I ask for a comic from the article {string} while the AI is slow to read',
	async ({ page, ctx }, source: string) => {
		await ask(page, ctx, { source }, { hold: true });
	},
);

When(
	"I ask for a comic from the article {string} while the questions can't be reached",
	async ({ page, ctx }, source: string) => {
		await ask(page, ctx, { source, instructions: 'mock-ask' }, { failFirst: 1 });
	},
);

When('I ask for a comic from a story', async ({ page, ctx }) => {
	await ask(page, ctx, { source: STORY });
});

When('I ask for a quick strip from the article {string}', async ({ page, ctx }, source: string) => {
	await ask(page, ctx, { mode: 'strip', source });
});

Given('I switched off "Ask before drawing" in Settings', async ({ page }) => {
	await new SettingsPage(page).goto();
	await switchOff(page, 'Ask before drawing');
});

Then(
	'"A few questions first" says what the AI found and asks 2 questions, each with its first answer picked and marked "Recommended", with focus on the first answer',
	async ({ page }) => {
		const form = questions(page);
		await expect(form).toBeVisible();
		await expect(form.getByText(m.storyFound())).toBeVisible();
		const groups = form.getByRole('radiogroup');
		await expect(groups).toHaveCount(2);
		for (const group of await groups.all()) {
			const first = group.getByRole('radio').first();
			await expect(first).toHaveAttribute('aria-checked', 'true');
			await expect(first).toContainText(m.recommended());
			await expect(group.getByRole('radio', { checked: true })).toHaveCount(1);
		}
		await expect(groups.first().getByRole('radio').first()).toBeFocused();
	},
);

Then('the form is out of sight, and no comic is being written yet', async ({ page, ctx }) => {
	const composer = new ComposerPage(page);
	await expect(composer.source).toBeHidden();
	await expect(composer.submit).toBeHidden();
	expect(ctx.storyRequests!.bodies).toHaveLength(1);
	expect(ctx.requests!.bodies).toHaveLength(0);
});

Then(
	'the dialog\'s footer says "Reading the article" with the time, and what I typed stays in view above it',
	async ({ page, ctx }) => {
		const composer = new ComposerPage(page);
		await expect(reading(page)).toContainText(m.elapsedSoFar({ time: '0:00' }));
		await expect(composer.source).toHaveValue(ctx.typed!);
		await expect(composer.source).toBeDisabled();
	},
);

When('I press "Cancel generation" in the footer', async ({ page }) => {
	await activate(page, reading(page).getByRole('button', { name: m.cancelGeneration() }));
});

/** The form again, as it was typed, with nothing made. */
export async function expectFormBack(page: Page, ctx: Ctx) {
	const composer = new ComposerPage(page);
	await expect(questions(page)).toHaveCount(0);
	await expect(composer.source).toHaveValue(ctx.typed!);
	await expect(composer.source).toBeEnabled();
	await expect(composer.submit).toBeFocused();
	expect(ctx.requests!.bodies).toHaveLength(0);
	expect(await storedComics(page)).toHaveLength(0);
}

Then(
	'the form is back with what I typed, the reading was stopped and no comic was made',
	async ({ page, ctx }) => {
		await expect(reading(page)).toHaveCount(0);
		await expect.poll(() => ctx.storyRequests!.aborted.length).toBe(1);
		ctx.storyRequests!.finish();
		await expectFormBack(page, ctx);
	},
);

When(
	/^I pick the next answer about the story, "([^"]*)", and press "(Make the outline|Skip questions)"$/,
	async ({ page }, answer: string, button: string) => {
		const form = questions(page);
		const picked = form.getByRole('radio', { name: answer, exact: true });
		await expect(form.getByRole('radio').first()).toBeFocused();
		await page.keyboard.press('ArrowDown');
		await expect(picked).toBeFocused();
		await expect(picked).toHaveAttribute('aria-checked', 'true');
		await activate(
			page,
			form.getByRole('button', {
				name: button === 'Skip questions' ? m.skipQuestions() : m.makeOutline(),
				exact: true,
			}),
		);
	},
);

/** The answers the request that writes the comic was sent with. */
const sentAnswers = async (ctx: Ctx): Promise<unknown> => (await sentComic(ctx)).answers;

/** What the request that writes the comic was sent with. */
export async function sentComic(ctx: Ctx) {
	await expect.poll(() => ctx.requests!.bodies.length).toBe(1);
	return JSON.parse(ctx.requests!.bodies[0]!) as { answers?: unknown; outline?: unknown };
}

Then(
	'the comic is written with {string} answered {string} and {string} answered {string}',
	async ({ ctx }, first: string, firstAnswer: string, second: string, secondAnswer: string) => {
		expect(await sentAnswers(ctx)).toEqual([
			{ question: first, answer: firstAnswer },
			{ question: second, answer: secondAnswer },
		]);
	},
);

Then('the AI read the article once, and the comic was written with no answers', async ({ ctx }) => {
	expect(ctx.storyRequests!.bodies).toHaveLength(1);
	expect(ctx.storyRequests!.bodies[0]).toContain(ctx.typed!);
	expect(await sentAnswers(ctx)).toBeUndefined();
});

When(/^I leave the questions with (Back|Escape)$/, async ({ page }, way: string) => {
	const form = questions(page);
	await expect(form.getByRole('radio').first()).toBeFocused();
	if (way === 'Escape') {
		await page.keyboard.press('Escape');
		return;
	}
	await activate(page, form.getByRole('button', { name: m.backToForm(), exact: true }));
});

Then(
	'the form is back with what I typed and focus on "Create comic", and no comic was made',
	async ({ page, ctx }) => {
		await expectFormBack(page, ctx);
	},
);

Then('the AI never read the article first', async ({ ctx }) => {
	expect(ctx.storyRequests!.bodies).toHaveLength(0);
	expect(ctx.outlineRequests!.bodies).toHaveLength(0);
	expect(await sentAnswers(ctx)).toBeUndefined();
});

Then('no error shows', async ({ page }) => {
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});
