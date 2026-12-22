// The story check after a comic is written, before it opens (#886).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { type Ctx, Given, Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { SettingsPage } from '../../settings/pages/settingsPage';
import { storedComics } from '../../storage';
import { switchOff } from '../../workspace/steps/askBeforeDrawing';
import { inBar, pressInBar } from '../../workspace/toolbar';
import { ComposerPage } from '../pages/composerPage';
import { ask } from './storyQuestions';

const ARTICLE_CHECK = 'mock-story-check';

const check = (page: Page) =>
	new ComposerPage(page).dialog.getByRole('region', { name: m.storyCheckTitle(), exact: true });

const things = (page: Page) => check(page).getByRole('listitem');

const button = (page: Page, name: string) => check(page).getByRole('button', { name, exact: true });

const checking = (page: Page) => page.getByRole('region', { name: m.checkingStory(), exact: true });

/** The comic New comic just wrote: the last one stored. */
async function written(page: Page): Promise<Comic> {
	const comics = await storedComics(page);
	return comics.at(-1) as unknown as Comic;
}

const captionsOf = async (page: Page, number: number) =>
	(await written(page)).panels[number - 1]!.captions;

/** Keeps the comic as it was written, once the check shows, to compare with later. */
async function remember(page: Page, ctx: Ctx) {
	await expect(check(page)).toBeVisible();
	ctx.before = await written(page);
}

Given('I switched off "Check after drawing" in Settings', async ({ page }) => {
	await new SettingsPage(page).goto();
	await switchOff(page, 'Check after drawing');
});

When(
	'I ask for a comic from the article {string} while the AI is slow to check the story',
	async ({ page, ctx }, source: string) => {
		await ask(page, ctx, { source, instructions: ARTICLE_CHECK }, {}, {}, { hold: true });
	},
);

When(
	"I ask for a comic from the article {string} while the story check can't be reached",
	async ({ page, ctx }, source: string) => {
		await ask(page, ctx, { source, instructions: ARTICLE_CHECK }, {}, {}, { failFirst: 1 });
	},
);

Then(
	'"Story check" lists 3 things, each with its fix and "Ignore", with focus on the first fix',
	async ({ page }) => {
		await expect(things(page)).toHaveCount(3);
		const fixes = ['Add a caption', 'Change panel 2', 'Say when it is'];
		for (const [at, fix] of fixes.entries()) {
			const thing = things(page).nth(at);
			await expect(thing.getByRole('button', { name: fix, exact: true })).toBeVisible();
			await expect(thing.getByRole('button', { name: /^Ignore: / })).toHaveText(m.ignore());
		}
		const first = button(page, 'Add a caption');
		await expect(first).toBeFocused();
		await expect(first).toHaveAccessibleDescription('Panel 1 never says where we are.');
		await expect(new ComposerPage(page).source).toBeHidden();
	},
);

Then('the comic is written, and has not opened yet', async ({ page, ctx }) => {
	expect(ctx.requests!.bodies).toHaveLength(1);
	expect(ctx.checkRequests!.bodies).toHaveLength(1);
	await expect(page).toHaveURL(/\/new/);
	expect((await written(page)).panels.length).toBeGreaterThan(2);
});

When('I press the fix {string}', async ({ page, ctx }, fix: string) => {
	await remember(page, ctx);
	await activate(page, button(page, fix));
});

Then(
	/^the first thing says "Fixed", with focus on (?:the fix )?"(.+)"$/,
	async ({ page }, next: string) => {
		const first = things(page).first();
		await expect(first.getByRole('status')).toHaveText(m.storyFixed());
		await expect(first.getByRole('button')).toHaveCount(0);
		await expect(button(page, next)).toBeFocused();
	},
);

Then(
	'panel 1 of the written comic has only the caption {string}',
	async ({ page }, caption: string) => {
		await expect.poll(() => captionsOf(page, 1)).toEqual([caption]);
	},
);

When('I press "Open the comic" in the story check', async ({ page, ctx }) => {
	if (ctx.before === undefined) {
		await remember(page, ctx);
	}
	await activate(page, button(page, m.openTheComic()));
});

When('I press "Undo" in the editor the comic opened in', async ({ page }) => {
	await pressInBar(page, inBar(page, m.undo()));
});

Then(
	'panel 1 of the written comic has its captions as they were written',
	async ({ page, ctx }) => {
		const before = ctx.before as Comic;
		await expect.poll(() => captionsOf(page, 1)).toEqual(before.panels[0]!.captions);
		await expect(inBar(page, m.undo())).toBeDisabled();
	},
);

When('I press "Ignore" for each of the 3 things', async ({ page, ctx }) => {
	await remember(page, ctx);
	for (const left of [3, 2, 1]) {
		await expect(things(page)).toHaveCount(left);
		await activate(
			page,
			things(page)
				.first()
				.getByRole('button', { name: /^Ignore: / }),
		);
	}
});

Then("the comic's text is as it was written, with nothing to undo", async ({ page, ctx }) => {
	const before = ctx.before as Comic;
	expect((await written(page)).panels).toEqual(before.panels);
	await expect(inBar(page, m.undo())).toBeDisabled();
});

Then('the story was checked once, and no error shows', async ({ page, ctx }) => {
	expect(ctx.checkRequests!.bodies).toHaveLength(1);
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
});

Then('the story was never checked', async ({ ctx }) => {
	expect(ctx.checkRequests!.bodies).toHaveLength(0);
});

Then('the dialog\'s footer says "Checking the story" with the time', async ({ page }) => {
	await expect(checking(page)).toContainText(m.elapsedSoFar({ time: '0:00' }));
});

When('I press "Cancel generation" while the story is checked', async ({ page, ctx }) => {
	await activate(page, checking(page).getByRole('button', { name: m.cancelGeneration() }));
	await expect.poll(() => ctx.checkRequests!.aborted.length).toBe(1);
	ctx.checkRequests!.finish();
});
