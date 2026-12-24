// The Redraw box beside the panel (#802): it opens from the bottom bar's Draw or Redraw and
// from the right panel's, beside the page on the canvas, and sends what should change.
import { expect, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { Then, When, type Ctx } from '../../bdd';
import { activate, typeInto } from '../../keyboard';
import { panelFiles } from '../../panelImages';
import { control } from '../../requests';
import { WorkspacePage } from '../pages/workspacePage';
import { canvas, canvasPanel, canvasPicture, openWide, selectOnCanvas } from '../canvas';
import { inBar, pressInBar } from '../toolbar';

/** Selects panel `number` on the canvas and presses the bottom bar's Draw or Redraw. */
async function openFromBar(page: Page, ctx: Ctx, number: number, button: string) {
	await openWide(page, ctx.comicUrl!);
	await selectOnCanvas(page, number);
	await pressInBar(page, inBar(page, button));
}

When(
	/^I select panel (\d+)(?:, which has no image,)? and press "(Draw|Redraw)" in the bottom bar$/,
	async ({ page, ctx }, number: string, button: string) => {
		await openFromBar(page, ctx, Number(number), button === 'Draw' ? m.draw() : m.redraw());
	},
);

/** Whether two boxes on the screen overlap. */
const overlaps = (
	a: { x: number; y: number; width: number; height: number },
	b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

Then(
	/^a "Redraw panel (\d+)" box opens beside the page without covering panel \1, with focus in "What should change\?"$/,
	async ({ page }, number: string) => {
		const workspace = new WorkspacePage(page);
		const box = page.getByRole('dialog', {
			name: m.redrawPanel({ number: Number(number) }),
			exact: true,
		});
		await expect(box).toBeVisible();
		await expect(box.getByLabel(m.whatShouldChange(), { exact: true })).toBeFocused();
		await expect(workspace.instructions).toBeFocused();
		// Where they come to rest: the canvas may still be gliding the panel into view, and the box
		// moves along with it.
		await expect
			.poll(async () => {
				const shown = await box.boundingBox();
				const panel = await canvasPanel(page, Number(number)).boundingBox();
				return shown !== null && panel !== null && !overlaps(shown, panel);
			})
			.toBe(true);
	},
);

Then(
	'it has "Redraw current" switched on, "Attach a photo", "Upload", the character references and a "Next" button',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'true');
		await expect(workspace.useCurrentImage).toHaveAccessibleName(m.redrawCurrent());
		await expect(workspace.useCurrentImage).toHaveAccessibleDescription(m.redrawCurrentHint());
		await expect(workspace.attachPhoto).toBeVisible();
		await expect(
			workspace.box.getByRole('button', { name: m.uploadImage(), exact: true }),
		).toBeVisible();
		const references = workspace.box.getByRole('group', { name: m.characterReferences() });
		await expect(references.getByRole('button').first()).toBeVisible();
		await expect(workspace.send).toHaveText(m.next());
	},
);

When('I press Escape', async ({ page }) => {
	await page.keyboard.press('Escape');
});

Then('the box closes and focus is back on "Redraw"', async ({ page }) => {
	await expect(new WorkspacePage(page).box).toHaveCount(0);
	await expect(inBar(page, m.redraw())).toBeFocused();
});

/** Redraws panel 1 from the bottom bar: Redraw current as `current` leaves it, then Redraw. */
async function redraw(page: Page, ctx: Ctx, instruction: string, current: boolean) {
	const workspace = new WorkspacePage(page);
	ctx.panelFilesBefore = await panelFiles(page, ctx, 0);
	ctx.requests = await control(page, 'panelImage');
	await openFromBar(page, ctx, 1, m.redraw());
	if (instruction !== '') {
		await typeInto(page, workspace.instructions, instruction);
	}
	if (!current) {
		await activate(page, workspace.useCurrentImage, 'Space');
		await expect(workspace.useCurrentImage).toHaveAttribute('aria-checked', 'false');
	}
	await workspace.draw();
}

When(
	'I redraw panel 1 with the instruction {string}',
	async ({ page, ctx }, instruction: string) => {
		await redraw(page, ctx, instruction, true);
	},
);

When('I turn off "Redraw current" and redraw panel 1', async ({ page, ctx }) => {
	await redraw(page, ctx, '', false);
});

/** The image request the browser sent. */
async function sent(ctx: Ctx) {
	await expect.poll(() => ctx.requests?.bodies.length ?? 0).toBeGreaterThan(0);
	return JSON.parse(ctx.requests!.bodies.at(-1)!) as {
		instruction?: string;
		image?: string;
		includeImage?: boolean;
	};
}

/** Panel 1's stored image is new, and the canvas draws it. */
async function expectNewImage(page: Page, ctx: Ctx) {
	await expect
		.poll(() => panelFiles(page, ctx, 0), { timeout: 30_000 })
		.not.toEqual(ctx.panelFilesBefore);
	const image = canvasPicture(page, 1);
	await expect(image).toBeVisible();
}

Then(
	'the image request has the current image and the instruction, and panel 1 shows the new image',
	async ({ page, ctx }) => {
		const body = await sent(ctx);
		expect(body.includeImage).toBe(true);
		expect(body.image).toMatch(/^data:image\//);
		expect(JSON.stringify(body)).toContain('Make it rain harder');
		await expectNewImage(page, ctx);
	},
);

Then(
	'the image request has no current image, and panel 1 shows the new image',
	async ({ page, ctx }) => {
		const body = await sent(ctx);
		expect(body.includeImage).not.toBe(true);
		expect(body.image).toBeUndefined();
		await expectNewImage(page, ctx);
	},
);

Then(
	'a "Draw panel 1" box opens with no "Redraw current" and a "Next" button',
	async ({ page }) => {
		const workspace = new WorkspacePage(page);
		await expect(
			page.getByRole('dialog', { name: m.drawPanel({ number: 1 }), exact: true }),
		).toBeVisible();
		await expect(workspace.instructions).toBeFocused();
		await expect(workspace.useCurrentImage).toHaveCount(0);
		await expect(workspace.send).toHaveText(m.next());
	},
);

// REQ-1004-1

When(
	'I select panel 1, scroll the canvas to its end and press "Draw" in the bottom bar',
	async ({ page, ctx }) => {
		await openWide(page, ctx.comicUrl!);
		await selectOnCanvas(page, 1);
		await canvas(page).evaluate((box) => box.scrollTo(0, box.scrollHeight));
		await expect(canvasPanel(page, 1)).not.toBeInViewport();
		await pressInBar(page, inBar(page, m.draw()));
	},
);

Then(
	'panel 1 is in view on the canvas, with the "Draw panel 1" box right beside it',
	async ({ page }) => {
		const box = page.getByRole('dialog', { name: m.drawPanel({ number: 1 }), exact: true });
		await expect(box).toBeVisible();
		await expect(canvasPanel(page, 1)).toBeInViewport({ ratio: 0.9 });
		await expect(async () => {
			const [shown, panel] = [await box.boundingBox(), await canvasPanel(page, 1).boundingBox()];
			expect(shown && panel).toBeTruthy();
			const gap = Math.max(
				shown!.x - (panel!.x + panel!.width),
				panel!.x - (shown!.x + shown!.width),
			);
			expect(gap).toBeGreaterThanOrEqual(0);
			expect(gap).toBeLessThan(48);
		}).toPass();
	},
);
