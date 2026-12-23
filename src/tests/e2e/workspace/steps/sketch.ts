// A panel with no image shows a ready-made sketch, its scene and "Draw" (#830).
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When } from '../../bdd';
import { activate } from '../../keyboard';
import { openComic, stored } from '../../panelImages';
import { canvas, canvasPanel, WIDE } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';

const sketches = (page: Page) => page.locator('[data-sketch]');
/** Panel `number`'s frame on the canvas: its link, and what is drawn beside it. */
const frameOf = (page: Page, number: number) => canvasPanel(page, number).locator('..');
const drawOn = (page: Page, number: number) =>
	frameOf(page, number).getByRole('button', {
		name: m.drawPanelNoImage({ number }),
		exact: true,
	});

/** The sketch each panel shows, in the comic's order. */
const shown = (page: Page) =>
	canvas(page)
		.locator('[data-sketch]')
		.evaluateAll((all) => all.map((sketch) => sketch.getAttribute('data-sketch')));

When('I open the comic on the canvas', async ({ page, ctx }) => {
	await page.setViewportSize(WIDE);
	await openComic(page, ctx);
	await expect(canvas(page)).toBeVisible();
});

// REQ-830-1

Then('every panel shows a sketch, with its scene in three lines at most', async ({ page, ctx }) => {
	const { panels } = await stored(page, ctx);
	await expect(canvas(page).locator('[data-sketch]')).toHaveCount(panels.length);
	for (const [index, panel] of panels.entries()) {
		const sketch = frameOf(page, index + 1).locator('[data-sketch]');
		// The picture is a mask over the comic's pencil colour.
		expect(
			await sketch.evaluate((element) => getComputedStyle(element, '::before').maskImage),
		).toContain('sketch-');
		const scene = frameOf(page, index + 1).locator('[data-scene]');
		await expect(scene).toHaveText(panel.visualDescription.trim());
		const lines = await scene.evaluate((element) => {
			const { lineHeight, paddingTop, paddingBottom } = getComputedStyle(element);
			const inner =
				element.clientHeight - Number.parseFloat(paddingTop) - Number.parseFloat(paddingBottom);
			return inner / Number.parseFloat(lineHeight);
		});
		expect(lines).toBeLessThanOrEqual(3.1);
	}
});

Then('every panel has a {string} button over its sketch', async ({ page, ctx }, name: string) => {
	expect(name).toBe(m.draw());
	const { panels } = await stored(page, ctx);
	for (const [index] of panels.entries()) {
		const button = drawOn(page, index + 1);
		await expect(button).toBeVisible();
		await expect(button).toHaveText(name);
	}
});

// REQ-830-2

Then(
	'a panel where nobody speaks sketches a place, one speaker a person, and more people together',
	async ({ page, ctx }) => {
		const { panels } = await stored(page, ctx);
		const expected = panels.map(({ dialogue }) => {
			const speakers = new Set(dialogue.map(({ characterId }) => characterId)).size;
			return speakers === 0 ? 'place' : speakers === 1 ? 'one' : 'together';
		});
		await expect.poll(() => shown(page)).toEqual(expected);
		ctx.sketches = expected;
	},
);

Then('every panel has the sketch it had', async ({ page, ctx }) => {
	await expect.poll(() => shown(page)).toEqual(ctx.sketches);
});

// REQ-830-3

When("I press {string} on panel {int}'s sketch", async ({ page }, name: string, number: number) => {
	expect(name).toBe(m.draw());
	await activate(page, drawOn(page, number));
});

Then(
	'panel {int} is selected and its box opens, with focus in "What should change?"',
	async ({ page }, number: number) => {
		await expect(canvasPanel(page, number)).toHaveAttribute('aria-current', 'true');
		const workspace = new WorkspacePage(page);
		await expect(workspace.box).toBeVisible();
		await expect(workspace.instructions).toBeFocused();
	},
);

// REQ-830-4

Then(
	"panel {int}'s sketch and scene are hidden from screen readers",
	async ({ page }, number: number) => {
		await expect(frameOf(page, number).locator('[data-sketch]')).toHaveAttribute(
			'aria-hidden',
			'true',
		);
		// The link is still named by the panel's number alone.
		await expect(canvasPanel(page, number)).toHaveAccessibleName(m.panelNumber({ number }));
	},
);

Then('its button is named {string}', async ({ page }, name: string) => {
	expect(name).toBe(m.drawPanelNoImage({ number: 2 }));
	await expect(drawOn(page, 2)).toHaveAccessibleName(name);
});

// REQ-830-5

Then(
	'panel {int} shows its image, with no sketch and no "Draw" over it',
	async ({ page }, number: number) => {
		await expect(frameOf(page, number).locator('a > img')).toBeVisible();
		await expect(frameOf(page, number).locator('[data-sketch]')).toHaveCount(0);
		await expect(frameOf(page, number).getByRole('button', { name: m.draw() })).toHaveCount(0);
	},
);

Then('panel {int} still shows its sketch', async ({ page }, number: number) => {
	await expect(frameOf(page, number).locator('[data-sketch]')).toBeVisible();
	await expect(drawOn(page, number)).toBeVisible();
});

// REQ-830-6

Then('no panel shows a sketch', async ({ page }) => {
	await expect(page.getByRole('main')).toBeVisible();
	await expect(sketches(page)).toHaveCount(0);
});
