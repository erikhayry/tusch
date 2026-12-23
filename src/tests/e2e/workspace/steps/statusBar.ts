// The editor's status bar: a drawing and its failure above the bottom bar (#804).
import { expect, type Locator, type Page } from '@playwright/test';
import { m } from '#lib/paraglide/messages.js';
import { activityCard, announcements, anyActivityCard } from '../../activityCard';
import { type Ctx, Then, When } from '../../bdd';
import { gotoHydrated } from '../../gotoHydrated';
import { activate, tabTo } from '../../keyboard';
import { escapeRegExp, openPanel, startImage, stored } from '../../panelImages';
import { expectAnnouncedOnce } from '../../steps/activity';
import { canvas, canvasPanel, selectOnCanvas } from '../canvas';
import { WorkspacePage } from '../pages/workspacePage';
import { fakeNotifications } from '../../app/steps/notifications';
import { pressWhileWorking } from './panelImage';
import { PanelTextPart } from './panelText';

/** Panel `number`'s first caption on the canvas, a button once the panel is selected (#800). */
async function firstCaptionOnCanvas(page: Page, ctx: Ctx, number: number) {
	const [text] = (await stored(page, ctx)).panels[number - 1]!.captions;
	return canvas(page).getByRole('button', {
		name: m.editCaptionText({ number: 1, text: text! }),
		exact: true,
	});
}

const toolbar = (page: Page) => page.getByRole('toolbar', { name: m.editorToolbar() });

/** Where a locator is on the screen. */
async function boxOf(locator: Locator) {
	const box = await locator.boundingBox();
	expect(box).not.toBeNull();
	return box!;
}

/** A panel's frame on the canvas: its link, with its mark beside it. */
const canvasFrame = (page: Page, number: number) => canvasPanel(page, number).locator('xpath=..');

// The browser has notifications, not yet allowed, so the status bar offers them (REQ-92).
When(
	/^I open Redraw on panel 1 and press "([^"]*)" while the AI is still working$/,
	async ({ page, ctx }, button: string) => {
		// The fake is in place from the next load on.
		await fakeNotifications(page, 'default');
		await gotoHydrated(page, page.url());
		await pressWhileWorking(page, ctx, button);
	},
);

When(
	/^I redraw panel 1 while the AI (?:is still working|holds its answer)$/,
	async ({ page, ctx }) => {
		// Draw for a panel with no image yet, Redraw for one with an image.
		const drawn = (await stored(page, ctx)).panels[0]?.image !== undefined;
		await pressWhileWorking(page, ctx, drawn ? m.redraw() : m.draw());
	},
);

Then('panel 1 shows a pencil sketch with "Drawing" and the time on it', async ({ page }) => {
	const frame = canvasFrame(page, 1);
	await expect(frame.getByText(m.drawingNow(), { exact: true })).toBeVisible();
	await expect(frame.getByText(/^\d+:\d\d$/)).toBeVisible();
	await expect(canvasPanel(page, 1).locator('[data-pencils]')).toBeVisible();
});

Then(
	/^the status bar above the bottom bar names panel 1, its title and the "([^"]*)" being made, with a timer from 0:00, the note "([^"]*)", "Notify me when it's done" and "Cancel generation"$/,
	async ({ page, ctx }, variants: string, note: string) => {
		const title = (await stored(page, ctx)).panels[0]?.editorialTitle ?? '';
		const bar = page.getByRole('region', {
			name: m.drawingPanelImage({ number: 1, title, variants }),
			exact: true,
		});
		await expect(bar).toContainText(/0:0\d so far/);
		await expect(bar.getByText(note, { exact: true })).toBeVisible();
		await expect(bar.getByRole('switch', { name: m.notifyWhenDone() })).toBeVisible();
		await expect(bar.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
		const [barBox, bottomBar] = [await boxOf(bar), await boxOf(toolbar(page))];
		expect(barBox.y + barBox.height).toBeLessThanOrEqual(bottomBar.y);
	},
);

Then('no other loader shows', async ({ page }) => {
	await expect(page.getByRole('progressbar')).toHaveCount(0);
	await expect(page.getByText(/\d+:\d\d so far/)).toHaveCount(1);
	await expect(anyActivityCard(page, 'panel')).toHaveCount(1);
});

Then(
	/^focus is where it was, and a screen reader hears "([^"]*)" once$/,
	async ({ page, ctx }, text: string) => {
		// The box gave focus back to the Redraw that opened it; it stays there past the beat in
		// which a card would have taken it, the timer's first second.
		const workspace = new WorkspacePage(page);
		await expect(workspace.generate).toBeFocused();
		await expect(anyActivityCard(page, ctx.card ?? 'panel')).toContainText(/0:0[1-9] so far/);
		await expect(workspace.generate).toBeFocused();
		await expectAnnouncedOnce(page, text);
	},
);

Then("the new image shows with no error, and focus is on panel 1's new image", async ({ page }) => {
	const workspace = new WorkspacePage(page);
	await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
	await expect(workspace.image).toBeVisible();
	await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
	await expect(workspace.imageFrame).toBeFocused();
});

When(
	'I draw panel 1 and select panel 2 while it draws, and the AI answers',
	async ({ page, ctx }) => {
		await startImage(page, ctx, { hold: true });
		await expect(activityCard(page, 'panel', 'running')).toBeVisible();
		await selectOnCanvas(page, 2);
		// Then on into panel 2's text, where the user goes on working while it draws: its first
		// caption on the canvas, a few Tabs on, rather than the right panel's, some 60 Tabs away
		// on a slow runner (#904).
		await tabTo(page, await firstCaptionOnCanvas(page, ctx, 2));
		ctx.requests?.finish();
		await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
	},
);

Then(
	'focus stays in panel 2 and a screen reader hears that panel 1 is ready',
	async ({ page, ctx }) => {
		await expect(await firstCaptionOnCanvas(page, ctx, 2)).toBeFocused();
		await expect(announcements(page, m.panelReady({ number: 1 }))).toHaveCount(1);
	},
);

When(
	'I select panel 2 and change its first caption to {string}',
	async ({ page, ctx }, text: string) => {
		await openPanel(page, ctx, 2);
		await new PanelTextPart(page).edit('caption', 1, text);
	},
);

Then(
	"panel 2's caption is {string} and the status bar still shows panel 1 being drawn",
	async ({ page, ctx }, text: string) => {
		await expect.poll(async () => (await stored(page, ctx)).panels[1]?.captions[0]).toBe(text);
		const title = (await stored(page, ctx)).panels[0]?.editorialTitle ?? '';
		const running = activityCard(page, 'panel', 'running');
		await expect(running).toBeVisible();
		await expect(running).toHaveAccessibleName(
			new RegExp(
				`^${escapeRegExp(m.drawingPanelImage({ number: 1, title, variants: '@@' })).replace('@@', '.+')}$`,
			),
		);
	},
);

Then(
	'the status bar says "Couldn\'t generate the image" and shows the error, with "Try again" and "Close", and no timer or "Cancel generation"',
	async ({ page }) => {
		const failed = activityCard(page, 'panel', 'failed');
		await expect(failed).toBeVisible();
		await expect(failed.getByRole('alert')).toContainText(m.generationFailedImageTitle());
		for (const name of [m.tryAgain(), m.close()]) {
			await expect(failed.getByRole('button', { name, exact: true })).toBeVisible();
		}
		await expect(failed.getByText(/so far/)).toHaveCount(0);
		await expect(failed.getByRole('button', { name: m.cancelGeneration() })).toHaveCount(0);
		const [barBox, bottomBar] = [await boxOf(failed), await boxOf(toolbar(page))];
		expect(barBox.y + barBox.height).toBeLessThanOrEqual(bottomBar.y);
	},
);

Then('focus is on "Try again", and a screen reader hears it once', async ({ page }) => {
	const failed = activityCard(page, 'panel', 'failed');
	await expect(failed.getByRole('button', { name: m.tryAgain(), exact: true })).toBeFocused();
	await expect(failed.getByRole('alert')).toHaveCount(1);
});

Then('it stays when I select another panel', async ({ page, ctx }) => {
	await selectOnCanvas(page, 2);
	await expect(activityCard(page, 'panel', 'failed')).toBeVisible();
	expect(ctx.requests?.aborted ?? []).toHaveLength(0);
});

When('I choose "Close" in the status bar', async ({ page }) => {
	const failed = activityCard(page, 'panel', 'failed');
	await activate(page, failed.getByRole('button', { name: m.close(), exact: true }));
});

Then(
	'the status bar closes, focus is on "Redraw" and the panel keeps its image',
	async ({ page, ctx }) => {
		const workspace = new WorkspacePage(page);
		await expect(anyActivityCard(page, 'panel')).toHaveCount(0);
		await expect(workspace.generate).toHaveText(m.redraw());
		await expect(workspace.generate).toBeFocused();
		await expect(workspace.image).toBeVisible();
		expect((await stored(page, ctx)).panels[0]).toEqual(ctx.panelBefore);
	},
);

Then(
	'the status bar with "Cancel generation" shows above the bottom of the screen',
	async ({ page }) => {
		const running = activityCard(page, 'panel', 'running');
		await expect(running).toBeVisible();
		await expect(running.getByRole('button', { name: m.cancelGeneration() })).toBeVisible();
		const box = await boxOf(running);
		const height = page.viewportSize()?.height ?? 0;
		expect(box.y + box.height).toBeLessThanOrEqual(height);
		expect(box.y + box.height).toBeGreaterThan(height / 2);
	},
);
