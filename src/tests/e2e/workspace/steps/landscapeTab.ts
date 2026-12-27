// The Landscape tab of a panel that has a portrait and no landscape yet (#1057).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import type { Ctx } from '../../bdd';
import { Given, Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { openPanel, panelFiles, VARIANT_TABS } from '../../panelImages';
import { expectDrawn, sendBrief } from '../drawBrief';
import { outsideBox, WorkspacePage } from '../pages/workspacePage';
import { checkBox } from './checkAfterDrawing';

/** The words a scenario quotes for the heading and the button. */
const WORDS: Record<string, () => string> = { Draw: m.draw, Redraw: m.redraw };

/**
 * The button under the picture, by its name alone: the one that draws a landscape from its
 * portrait need not open a box.
 */
const buttonUnder = (page: Page, word: string) =>
	new WorkspacePage(page).stage
		.getByRole('button', { name: word, exact: true })
		.and(outsideBox(page));

/** The heading over the picture and the button under it, which say the same. */
async function expectWords(page: Page, quoted: string) {
	const word = WORDS[quoted]!();
	await expect(
		page.getByRole('main').getByRole('heading', { level: 2, name: word, exact: true }),
	).toBeVisible();
	await expect(buttonUnder(page, word)).toBeVisible();
}

async function openLandscape(page: Page, ctx: Ctx) {
	const workspace = await openPanel(page, ctx, 1);
	await workspace.pickVariant(VARIANT_TABS.landscape());
}

Given('I drew panel 1\'s portrait and closed the "Portrait drawn" box', async ({ page, ctx }) => {
	await sendBrief(page, ctx, 'A rainy night', 'Next and then Draw');
	await expectDrawn(page, ctx);
	const box = checkBox(page, 'Portrait drawn');
	await activate(page, box.getByRole('button', { name: m.close(), exact: true }));
	await expect(box).toBeHidden();
	// The portrait alone: the steps that follow compare with it.
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	expect(ctx.panelFilesBefore).toHaveLength(1);
});

When('I open panel 1 and choose "Landscape"', async ({ page, ctx }) => {
	await openLandscape(page, ctx);
});

When('I choose "Portrait"', async ({ page }) => {
	await new WorkspacePage(page).pickVariant(VARIANT_TABS.portrait());
});

When('I open panel 1, choose "Landscape" and press "Draw"', async ({ page, ctx }) => {
	await openLandscape(page, ctx);
	const draw = buttonUnder(page, m.draw());
	await expect(draw).toBeVisible();
	await activate(page, draw);
});

Then(
	'the heading over the picture and the button under "No landscape image yet" say "Draw"',
	async ({ page }) => {
		await expect(new WorkspacePage(page).stage.getByText(m.noLandscapeImage())).toBeVisible();
		await expectWords(page, 'Draw');
	},
);

Then(
	'the heading over the picture and the button under it say {string}',
	async ({ page }, word: string) => {
		await expectWords(page, word);
	},
);
