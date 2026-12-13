import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { errorRegion } from '../../../../../../tests/e2e/aiFailures';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../tests/e2e/createdComic';
import {
	CREATE_COVER_REQUEST,
	cancelGenerationButton,
	holdImageRequestsForever,
} from '../../../../../../tests/e2e/generatingOverlay';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { holdRequest } from '../../../../../../tests/e2e/holdRequest';
import { activate, typeInto } from '../../../../../../tests/e2e/keyboard';
import { confirmDeletion } from '../../../../../../tests/e2e/confirm';

const generatingDialog = (page: Page) =>
	page.getByRole('dialog', { name: m.generatingCoverTitle() });
const addCoverButton = (page: Page) => page.getByRole('button', { name: m.addCover() });
const timer = (page: Page) => generatingDialog(page).getByRole('timer');

// The scenario text quotes the copy; look it up so a reworded message fails here, not silently.
const VARIANT_COPY: Record<string, () => string> = {
	'portrait and landscape': () => m.generatingImageBoth(),
	portrait: () => m.generatingImagePortrait(),
	landscape: () => m.generatingImageLandscape(),
};

/** Start a cover with its request held open, so the dialog stays up. */
async function startCover(page: Page, ctx: { release?: () => void }) {
	ctx.release = await holdRequest(page, CREATE_COVER_REQUEST);
	await activate(page, addCoverButton(page));
	await expect(generatingDialog(page)).toBeVisible();
}

Given('I removed its landscape cover', async ({ page, ctx }) => {
	await gotoHydrated(page, `/comic/${comicFrom(ctx).id}`);
	await activate(page, page.getByRole('button', { name: m.removeLandscapeCover(), exact: true }));
	await confirmDeletion(page);
	await expect(page.getByRole('button', { name: m.createLandscapeCover() })).toBeVisible();
});

When('I add a cover', async ({ page, ctx }) => {
	await startCover(page, ctx);
});

When('I create the landscape cover', async ({ page, ctx }) => {
	ctx.release = await holdRequest(page, CREATE_COVER_REQUEST);
	await activate(page, page.getByRole('button', { name: m.createLandscapeCover(), exact: true }));
	await expect(generatingDialog(page)).toBeVisible();
});

When('I add a cover and it finishes', async ({ page, ctx }) => {
	await startCover(page, ctx);
	ctx.release?.();
});

When('I add a cover and it fails', async ({ page, ctx }) => {
	await typeInto(
		page,
		page.getByRole('textbox', { name: m.instructions() }),
		'mock-error:upstream',
	);
	// The mock's provider error, which the dialog shows (steps/progressErrors.ts).
	ctx.failed = { bodies: [], message: 'boom' };
	await startCover(page, ctx);
	ctx.release?.();
});

When('I add a cover and cancel the generation', async ({ page, ctx }) => {
	ctx.aborted = await holdImageRequestsForever(page, CREATE_COVER_REQUEST);
	await activate(page, addCoverButton(page));
	await expect(generatingDialog(page)).toBeVisible();
	await activate(page, cancelGenerationButton(page));
});

When('I add a cover and go back to my library', async ({ page, ctx }) => {
	ctx.prompts = [];
	page.on('dialog', (prompt) => {
		ctx.prompts?.push(prompt.type());
		void prompt.dismiss();
	});
	ctx.aborted = await holdImageRequestsForever(page, CREATE_COVER_REQUEST);
	await activate(page, addCoverButton(page));
	await expect(generatingDialog(page)).toBeVisible();
	// The dialog is modal, so the page behind is inert and its links can't take focus. Back is
	// the way out: the comic was made from /comic/create, so one Back lands there (a client-side
	// navigation, so leaving destroys the form rather than unloading the page).
	await page.goBack();
	await expect(page).toHaveURL(/\/comic\/create$/);
});

Then(
	'I see the {string} dialog with {string}, a timer from {string}, a progress bar and a {string} button',
	async ({ page }, title: string, variants: string, start: string, cancel: string) => {
		expect([title, cancel]).toEqual([m.generatingCoverTitle(), m.cancelGeneration()]);
		const dialog = generatingDialog(page);
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(VARIANT_COPY[variants]());
		await expect(timer(page)).toHaveText(start);
		await expect(
			dialog.getByRole('progressbar', { name: m.generatingCoverProgress() }),
		).toBeVisible();
		await expect(dialog.getByText(m.generatingCoverNote())).toBeVisible();
		await expect(cancelGenerationButton(page)).toBeVisible();
	},
);

Then('no other loading bar or seconds counter shows', async ({ page }) => {
	await expect(page.getByRole('progressbar')).toHaveCount(1);
	await expect(page.getByText(m.elapsedSeconds({ seconds: 0 }), { exact: true })).toBeHidden();
});

Then(
	'I see the {string} dialog with {string}',
	async ({ page }, _title: string, variant: string) => {
		const dialog = generatingDialog(page);
		await expect(dialog).toBeVisible();
		await expect(dialog).toContainText(VARIANT_COPY[variant]());
		await expect(dialog).not.toContainText(VARIANT_COPY['portrait and landscape']());
	},
);

Then(
	'the dialog closes, the cover shows and focus is on the {string} heading',
	async ({ page }, heading: string) => {
		await expect(generatingDialog(page)).toBeHidden();
		await expect(page.getByRole('img', { name: /./ }).first()).toBeVisible();
		await expect(addCoverButton(page)).toBeHidden();
		await expect(page.getByRole('heading', { name: heading, exact: true })).toBeFocused();
	},
);

Then(
	'the dialog closes, focus is back on {string} and the comic still has no cover',
	async ({ page, ctx }, button: string) => {
		await expect(page.getByRole('dialog')).toBeHidden();
		await expect(page.getByRole('button', { name: button, exact: true })).toBeFocused();
		await expect(errorRegion(page)).toBeEmpty();
		expect((await storedComic(page, comicFrom(ctx).id)).cover).toBeUndefined();
	},
);

Then(
	'the dialog closes, no error shows and the comic still has no cover, also after a reload',
	async ({ page, ctx }) => {
		await expect(generatingDialog(page)).toBeHidden();
		await expect.poll(() => ctx.aborted?.length).toBe(1);
		await expect(errorRegion(page)).toBeHidden();
		await expect(addCoverButton(page)).toBeVisible();
		const { id } = comicFrom(ctx);
		expect((await storedComic(page, id)).cover).toBeUndefined();

		await gotoHydrated(page, `/comic/${id}`);
		await expect(addCoverButton(page)).toBeVisible();
		expect((await storedComic(page, id)).cover).toBeUndefined();
	},
);

Then(
	"I'm not asked to confirm, and when I open the comic again it has no cover",
	async ({ page, ctx }) => {
		await expect.poll(() => ctx.aborted?.length).toBe(1);
		expect(ctx.prompts).toEqual([]);
		const { id } = comicFrom(ctx);
		await gotoHydrated(page, `/comic/${id}`);
		await expect(addCoverButton(page)).toBeVisible();
		await expect(generatingDialog(page)).toBeHidden();
		expect((await storedComic(page, id)).cover).toBeUndefined();
	},
);

Then(
	'Tab stays on {string}, Escape leaves the dialog open, and a screen reader hears {string} once',
	async ({ page }, cancelName: string, announcement: string) => {
		const cancel = page.getByRole('button', { name: cancelName });
		await expect(cancel).toBeFocused();
		for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Tab']) {
			await page.keyboard.press(key);
			await expect(cancel).toBeFocused();
		}
		// Twice: Chrome closes a modal on a second Escape even when the first was prevented.
		await page.keyboard.press('Escape');
		await page.keyboard.press('Escape');
		await expect(generatingDialog(page)).toBeVisible();
		await expect(cancel).toBeFocused();

		const spoken = generatingDialog(page).getByText(announcement, { exact: true });
		await expect(spoken).toHaveCount(1);
		expect(announcement).toBe(m.generatingCoverAnnouncement());
		expect(
			await spoken.evaluate((el) =>
				el.closest('[role="status"], [role="alert"], [aria-live]:not([aria-live="off"])')
					? true
					: false,
			),
		).toBe(true);
	},
);
