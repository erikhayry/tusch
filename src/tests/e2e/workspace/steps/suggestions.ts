// Other ways to say a caption, a line or a scene, in the right panel (#887).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/comic.ts';
import { MOCK_TEXT_SUGGESTIONS } from '#lib/server/ai/mock/assistant-responses.ts';
import { type Ctx, Then, When } from '../../bdd';
import { setUpAi } from '../../createdComic';
import { activate } from '../../keyboard';
import { stored } from '../../panelImages';
import { control, type Plan } from '../../requests';
import { openWide, selectOnCanvas } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { inBar, pressInBar } from '../toolbar';
import { PanelTextPart } from './panelText';
import { sceneField } from './writtenComic';

type Which = 'caption' | 'line' | 'scene';

const [FIRST] = MOCK_TEXT_SUGGESTIONS.suggestions;
/** In a caption, the mock has no other ways to say it. */
const NO_WAYS = 'mock-no-suggestions';

const inspector = (page: Page) => new WorkspacePage(page).inspector;

/** A text's "Suggest" button, named for its text. */
const suggestButton = (page: Page, which: Which) =>
	inspector(page).getByRole('button', {
		name:
			which === 'caption'
				? m.suggestForCaption({ number: 1 })
				: which === 'line'
					? m.suggestForLine({ number: 1 })
					: m.suggestForScene(),
		exact: true,
	});

const ways = (page: Page) =>
	inspector(page).getByRole('group', { name: m.otherWays(), exact: true });

const before = (ctx: Ctx) => ctx.before as Comic;

/** Opens the panel wide, with the bottom bar's Undo, and keeps the comic as it is now. */
async function open(page: Page, ctx: Ctx, panel: number) {
	// Asking needs a key, saved as a user would; a comic made with the AI has one.
	await setUpAi(page);
	await openWide(page, ctx.comicUrl!);
	ctx.before = await stored(page, ctx);
	await selectOnCanvas(page, panel);
}

async function suggest(page: Page, ctx: Ctx, which: Which, panel: number, plan: Plan = {}) {
	await open(page, ctx, panel);
	ctx.requests = await control(page, 'textSuggestions', plan);
	await activate(page, suggestButton(page, which));
}

async function pickFirst(page: Page) {
	const first = ways(page).getByRole('button', { name: FIRST!.text });
	await expect(first).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(ways(page)).toHaveCount(0);
}

const panelNow = async (page: Page, ctx: Ctx, number: number) =>
	(await stored(page, ctx)).panels[number - 1]!;

When(
	/^I press "Suggest" for the (first caption|first line|scene) of panel (\d+)( and pick the first suggestion)?$/,
	async ({ page, ctx }, text: string, panel: string, pick: string | null) => {
		const which: Which = text === 'scene' ? 'scene' : text === 'first line' ? 'line' : 'caption';
		await suggest(page, ctx, which, Number(panel));
		if (pick !== null) {
			await pickFirst(page);
		}
	},
);

// REQ-887-1

Then(
	'"Other ways to say it" lists 3 suggestions, each with a few words on how it differs',
	async ({ page }) => {
		const rows = ways(page).getByRole('listitem');
		await expect(rows).toHaveCount(3);
		for (const [at, { text, note }] of MOCK_TEXT_SUGGESTIONS.suggestions.entries()) {
			await expect(rows.nth(at)).toContainText(text);
			await expect(rows.nth(at)).toContainText(note);
		}
		await expect(ways(page)).toContainText(m.suggestionHintCaption());
	},
);

Then('focus is on the first suggestion', async ({ page }) => {
	await expect(ways(page).getByRole('button', { name: FIRST!.text })).toBeFocused();
});

// REQ-887-2

Then(
	'the first caption of panel 1 is that suggestion, and the others are as they were',
	async ({ page, ctx }) => {
		const [, ...others] = before(ctx).panels[0]!.captions;
		await expect
			.poll(async () => (await panelNow(page, ctx, 1)).captions)
			.toEqual([FIRST!.text, ...others]);
		await expect(
			new PanelTextPart(page).list('caption').getByRole('listitem').first(),
		).toContainText(FIRST!.text);
	},
);

Then('focus is on the "Edit" button of that caption', async ({ page }) => {
	await expect(new PanelTextPart(page).button('caption', 'edit', 1)).toBeFocused();
});

When('I press "Undo" after the suggestion', async ({ page }) => {
	await pressInBar(page, inBar(page, m.undo()));
});

Then('the first caption of panel 1 is as it was before the suggestion', async ({ page, ctx }) => {
	const { captions } = before(ctx).panels[0]!;
	await expect.poll(async () => (await panelNow(page, ctx, 1)).captions).toEqual(captions);
	await expect(new PanelTextPart(page).list('caption').getByRole('listitem').first()).toContainText(
		captions[0]!,
	);
});

// REQ-887-3

Then(
	'the first line of panel 2 is that suggestion, said by the same character',
	async ({ page, ctx }) => {
		const [line, ...others] = before(ctx).panels[1]!.dialogue;
		await expect
			.poll(async () => (await panelNow(page, ctx, 2)).dialogue)
			.toEqual([{ characterId: line!.characterId, text: FIRST!.text }, ...others]);
	},
);

// REQ-887-4

Then(
	"the scene of panel 1 is that suggestion, and focus is in the scene's field",
	async ({ page, ctx }) => {
		await expect
			.poll(async () => (await panelNow(page, ctx, 1)).visualDescription)
			.toBe(FIRST!.text);
		const field = sceneField(inspector(page));
		await expect(field).toHaveValue(FIRST!.text);
		await expect(field).toBeFocused();
	},
);

// REQ-887-5

When(
	/^I press "Suggest" for the first caption of panel 1 while (the AI has no other ways|the AI can't be reached)$/,
	async ({ page, ctx }, trouble: string) => {
		if (trouble.includes('no other ways')) {
			await open(page, ctx, 1);
			await new PanelTextPart(page).edit('caption', 1, NO_WAYS);
		}
		await suggest(page, ctx, 'caption', 1, trouble.includes('reached') ? { failFirst: 1 } : {});
	},
);

Then(
	'"Other ways to say it" says {string}, and the caption is as it was',
	async ({ page, ctx }, what: string) => {
		await expect(ways(page)).toContainText(what);
		await expect(ways(page).getByRole('listitem')).toHaveCount(0);
		expect((await panelNow(page, ctx, 1)).captions).toEqual(before(ctx).panels[0]!.captions);
		// Close puts it away, with focus back on the button that asked.
		await activate(page, ways(page).getByRole('button', { name: m.close(), exact: true }));
		await expect(ways(page)).toHaveCount(0);
		await expect(suggestButton(page, 'caption')).toBeFocused();
	},
);

// REQ-887-6

When(
	'I press "Suggest" for the first caption of panel 1 while the AI is slow, then press "Cancel"',
	async ({ page, ctx }) => {
		await suggest(page, ctx, 'caption', 1, { hold: true });
		await expect(ways(page)).toContainText(m.thinkingOfOtherWays());
		// It says so before the request has gone out, and there must be one to stop.
		await expect.poll(() => ctx.requests!.bodies.length).toBe(1);
		await activate(page, ways(page).getByRole('button', { name: m.cancel(), exact: true }));
	},
);

Then(
	'the request for other ways is stopped, and focus is on that caption\'s "Suggest" button',
	async ({ page, ctx }) => {
		await expect(ways(page)).toHaveCount(0);
		await expect.poll(() => ctx.requests!.aborted.length).toBe(1);
		await expect(suggestButton(page, 'caption')).toBeFocused();
		ctx.requests!.finish();
		expect((await panelNow(page, ctx, 1)).captions).toEqual(before(ctx).panels[0]!.captions);
	},
);

// REQ-887-7

Then(
	"the AI was sent that line, its speaker's name, and panels 1, 2 and 3",
	async ({ page, ctx }) => {
		await expect(ways(page).getByRole('listitem')).toHaveCount(3);
		const comic = before(ctx);
		const [line] = comic.panels[1]!.dialogue;
		const speaker = comic.characters.find(({ id }) => id === line!.characterId)!.name;
		const [body] = ctx.requests!.bodies;
		const sent = JSON.parse(body!) as {
			kind: string;
			text: string;
			speaker: string;
			panel: { scene: string };
			before: { scene: string };
			after: { scene: string };
		};
		expect(ctx.requests!.bodies).toHaveLength(1);
		expect({ kind: sent.kind, text: sent.text, speaker: sent.speaker }).toEqual({
			kind: 'line',
			text: line!.text,
			speaker,
		});
		expect([sent.before.scene, sent.panel.scene, sent.after.scene]).toEqual(
			comic.panels.slice(0, 3).map(({ visualDescription }) => visualDescription),
		);
	},
);
