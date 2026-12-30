// Moving a caption or a line, and leaving or emptying an edit, in the right panel (REQ-1078-1,
// REQ-1078-2, REQ-1078-3).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Panel } from '#lib/types/comic.ts';
import { Then, When, type Ctx } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { openPanel, stored } from '../../panelImages';
import { PanelTextPart } from './panelText';

type Kind = 'caption' | 'line';

/** Panel `number`'s texts of `kind`, as stored now. */
async function storedTexts(page: Page, ctx: Ctx, number: number, kind: Kind) {
	const panel = (await stored(page, ctx)).panels[number - 1] as Panel;
	return kind === 'caption' ? panel.captions : panel.dialogue.map(({ text }) => text);
}

// REQ-1078-1

When(
	/^I open panel (\d+) and move its first (caption|line) down$/,
	async ({ page, ctx }, panel: string, kind: Kind) => {
		await openPanel(page, ctx, Number(panel));
		ctx.before = await storedTexts(page, ctx, Number(panel), kind);
		expect((ctx.before as string[]).length).toBeGreaterThanOrEqual(2);
		const down = kind === 'caption' ? m.moveCaptionDown : m.moveLineDown;
		await activate(
			page,
			new PanelTextPart(page).region.getByRole('button', {
				name: down({ number: 1 }),
				exact: true,
			}),
		);
	},
);

Then(
	/^its first two (captions|lines) have changed places, with focus on that (caption|line)'s move button, also after a reload$/,
	async ({ page, ctx }, _plural: string, kind: Kind) => {
		const [first, second, ...rest] = ctx.before as string[];
		const expected = [second, first, ...rest];
		const panelNumber = 2;
		const part = new PanelTextPart(page);
		// The moved text is second now, and is the last one when there are two: only Up is left.
		const up = kind === 'caption' ? m.moveCaptionUp : m.moveLineUp;
		await expect(
			part.region.getByRole('button', { name: up({ number: 2 }), exact: true }),
		).toBeFocused();
		await expect.poll(() => storedTexts(page, ctx, panelNumber, kind)).toEqual(expected);
		await page.reload();
		await expect(page.locator('html[data-hydrated]')).toBeAttached();
		await expect
			.poll(async () => (await part.texts(kind)).map((row) => row.replace(/\s+/g, ' ')))
			.toEqual(expected.map((text) => expect.stringContaining(text)));
	},
);

// REQ-1078-2

When(
	/^I start editing panel 1's first caption, type "([^"]*)" and press ("Cancel"|Escape)$/,
	async ({ page, ctx }, text: string, wayOut: string) => {
		await openPanel(page, ctx, 1);
		ctx.before = await storedTexts(page, ctx, 1, 'caption');
		const part = new PanelTextPart(page);
		await activate(page, part.button('caption', 'edit', 1));
		const field = part.region.getByLabel(m.captionNumber({ number: 1 }), { exact: true });
		await expect(field).toBeFocused();
		await typeInto(page, field, text);
		await expect(field).toHaveValue(text);
		if (wayOut === 'Escape') {
			await page.keyboard.press('Escape');
		} else {
			await activate(page, part.region.getByRole('button', { name: m.cancel(), exact: true }));
		}
	},
);

Then('the caption is as it was, and nothing is saved', async ({ page, ctx }) => {
	const part = new PanelTextPart(page);
	const before = ctx.before as string[];
	await expect(part.region.getByLabel(m.captionNumber({ number: 1 }), { exact: true })).toHaveCount(
		0,
	);
	await expect(part.list('caption').getByRole('listitem').first()).toContainText(before[0]!);
	await expect(part.button('caption', 'edit', 1)).toBeFocused();
	expect(await storedTexts(page, ctx, 1, 'caption')).toEqual(before);
	// Nothing was kept, so there is no step to undo (the bar is there on a wide screen).
	await page.reload();
	await expect(page.locator('html[data-hydrated]')).toBeAttached();
	expect(await storedTexts(page, ctx, 1, 'caption')).toEqual(before);
});

// REQ-1078-3

When(/^I empty panel 1's first caption and press "Save"$/, async ({ page, ctx }) => {
	await openPanel(page, ctx, 1);
	ctx.before = await storedTexts(page, ctx, 1, 'caption');
	const part = new PanelTextPart(page);
	await activate(page, part.button('caption', 'edit', 1));
	const field = part.region.getByLabel(m.captionNumber({ number: 1 }), { exact: true });
	await expect(field).toBeFocused();
	await typeInto(page, field, '');
	await activate(page, part.region.getByRole('button', { name: m.save(), exact: true }));
});

Then('I see {string} and the stored caption is as it was', async ({ page, ctx }, words: string) => {
	expect(words).toBe(m.textEmpty());
	const region = new PanelTextPart(page).region;
	await expect(region.getByText(words, { exact: true })).toBeVisible();
	expect(await storedTexts(page, ctx, 1, 'caption')).toEqual(ctx.before);
});
