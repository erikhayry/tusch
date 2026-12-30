// Undo and Redo of a line of speech and of a written scene (REQ-1078-4, REQ-1078-5).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Given, Then, When, type Ctx } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { stored } from '../../panelImages';
import { addWrittenPanel, writeComic } from '../../writtenComic';
import { WorkspacePage } from '../pages/workspacePage';
import { openWide, selectOnCanvas } from '../canvas';
import { inBar, pressInBar } from '../toolbar';
import { PanelTextPart } from './panelText';
import { sceneField } from './writtenComic';

/** Panel `number`'s first line, as stored now. */
const firstLine = async (page: Page, ctx: Ctx, number: number) =>
	(await stored(page, ctx)).panels[number - 1]!.dialogue[0]?.text;

const scene = async (page: Page, ctx: Ctx) =>
	(await stored(page, ctx)).panels[0]?.visualDescription;

/** What the status region says, once. */
const heard = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words });

// REQ-1078-4

When(
	`I change panel 2's first line to {string} and press "Undo"`,
	async ({ page, ctx }, text: string) => {
		await openWide(page, ctx.comicUrl!);
		ctx.before = await firstLine(page, ctx, 2);
		await selectOnCanvas(page, 2);
		await new PanelTextPart(page).edit('line', 1, text);
		await expect.poll(() => firstLine(page, ctx, 2)).toBe(text);
		await pressInBar(page, inBar(page, m.undo()));
	},
);

Then(
	'the line is as it was, and a screen reader hears {string}',
	async ({ page, ctx }, words: string) => {
		expect(words).toBe(m.undid({ change: m.changeLine({ number: 2 }) }));
		await expect.poll(() => firstLine(page, ctx, 2)).toBe(ctx.before);
		await expect(heard(page, words)).toHaveCount(1);
	},
);

Then(
	'the line is {string} again, and a screen reader hears {string}',
	async ({ page, ctx }, text: string, words: string) => {
		expect(words).toBe(m.redid({ change: m.changeLine({ number: 2 }) }));
		await expect.poll(() => firstLine(page, ctx, 2)).toBe(text);
		await expect(heard(page, words)).toHaveCount(1);
	},
);

// REQ-1078-5

Given('I wrote a comic myself with a panel where {string}', async ({ page, ctx }, text: string) => {
	ctx.comicUrl = await writeComic(page, { title: 'The Lost Map' });
	await addWrittenPanel(page, ctx, text);
});

When('I change what happens to {string} and press "Undo"', async ({ page, ctx }, text: string) => {
	await openWide(page, ctx.comicUrl!);
	await selectOnCanvas(page, 1);
	const { inspector } = new WorkspacePage(page);
	await typeInto(page, sceneField(inspector), text);
	await activate(page, inspector.getByRole('button', { name: m.save(), exact: true }));
	await expect.poll(() => scene(page, ctx)).toBe(text);
	await pressInBar(page, inBar(page, m.undo()));
});

Then(
	"panel 1's scene is {string} again, also after a reload",
	async ({ page, ctx }, text: string) => {
		const field = () => sceneField(new WorkspacePage(page).inspector);
		await expect.poll(() => scene(page, ctx)).toBe(text);
		await expect(field()).toHaveValue(text);
		await page.reload();
		await expect(page.locator('html[data-hydrated]')).toBeAttached();
		await expect.poll(() => scene(page, ctx)).toBe(text);
		await expect(field()).toHaveValue(text);
	},
);
