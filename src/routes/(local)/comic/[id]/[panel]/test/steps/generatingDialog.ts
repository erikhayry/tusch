import { m } from '#lib/paraglide/messages.js';
import type { Comic } from '#lib/types/index.ts';
import { expect, type Page } from '@playwright/test';
import { errorRegion } from '../../../../../../../tests/e2e/aiFailures';
import { comicFrom, Given, Then, When, type Ctx } from '../../../../../../../tests/e2e/bdd';
import { storedComic } from '../../../../../../../tests/e2e/createdComic';
import {
	cancelGenerationButton,
	CREATE_IMAGE_REQUEST,
	firstPanelHeading,
	generatingDialog,
	holdImageRequestsForever,
} from '../../../../../../../tests/e2e/generatingOverlay';
import { gotoHydrated } from '../../../../../../../tests/e2e/gotoHydrated';
import { holdRequest } from '../../../../../../../tests/e2e/holdRequest';
import { panelImages } from '../../../../../../../tests/e2e/imageFormat';
import { activate } from '../../../../../../../tests/e2e/keyboard';
import { storedFiles } from '../../../../../../../tests/e2e/storage';

const firstPanel = (comic: Comic) => {
	const [panel] = comic.panels;
	if (!panel) {
		throw new Error(`comic ${comic.id} has no panel`);
	}
	return panel;
};

const panelUrl = (comic: Comic) => `/comic/${comic.id}/${firstPanel(comic).id}`;
const timer = (page: Page) => generatingDialog(page).getByRole('timer');

/** The image panel 1 has stored now. */
async function storedImage(page: Page, comic: Comic) {
	return (await storedComic(page, comic.id)).panels.find(({ id }) => id === firstPanel(comic).id)
		?.image;
}

Given(/^my system asks for (full|reduced) motion$/, async ({ page }, motion: string) => {
	await page.emulateMedia({ reducedMotion: motion === 'reduced' ? 'reduce' : 'no-preference' });
});

When(
	/^I open panel 1( from the comic page)? and press "(.+)" while the AI (is still working|holds its answer)$/,
	async ({ page, ctx }, fromComicPage: string | undefined, button: string, ai: string) => {
		const comic = comicFrom(ctx);
		if (fromComicPage) {
			// Arrive by an in-app link, so Back is a client-side navigation.
			await gotoHydrated(page, `/comic/${comic.id}`);
			const title = firstPanel(comic).editorialTitle || m.panel({ number: 1 });
			await activate(page, page.getByRole('link', { name: title }).first());
			await expect(page).toHaveURL(new RegExp(`${panelUrl(comic)}$`));
		} else {
			await gotoHydrated(page, panelUrl(comic));
		}
		ctx.panelImage = await storedImage(page, comic);
		ctx.filesBefore = await storedFiles(page);
		ctx.prompts = [];
		page.on('dialog', (prompt) => {
			ctx.prompts?.push(prompt.type());
			void prompt.dismiss();
		});
		if (ai === 'is still working') {
			ctx.aborted = await holdImageRequestsForever(page);
		} else {
			ctx.release = await holdRequest(page, CREATE_IMAGE_REQUEST);
		}
		await activate(page, page.getByRole('button', { name: button, exact: true }));
		await expect(generatingDialog(page)).toBeVisible();
	},
);

// REQ-301-1

Then(
	'a {string} dialog names panel 1, its title and the {string} being made',
	async ({ page, ctx }, name: string, variants: string) => {
		expect(name).toBe(m.generatingImageTitle());
		const dialog = generatingDialog(page);
		const title = firstPanel(comicFrom(ctx)).editorialTitle;
		expect(title).not.toBe('');
		await expect(dialog).toContainText(m.panel({ number: 1 }));
		await expect(dialog).toContainText(title);
		const all = [
			m.generatingImageBoth(),
			m.generatingImagePortrait(),
			m.generatingImageLandscape(),
		];
		expect(all).toContain(variants);
		await expect(dialog).toContainText(variants);
		// "portrait" is inside "portrait and landscape", so only the shorter names can be absent.
		for (const other of all.filter((name) => !variants.includes(name))) {
			await expect(dialog).not.toContainText(other);
		}
	},
);

Then(
	'it has a timer counting up from 0:00, a {string} progress bar, a note and a {string} button, and no other loader shows',
	async ({ page }, progress: string, cancel: string) => {
		expect([progress, cancel]).toEqual([m.generatingImageProgress(), m.cancelGeneration()]);
		const dialog = generatingDialog(page);
		await expect(timer(page)).toHaveText('0:00');
		await expect(timer(page)).toHaveText(/^0:0[1-9]$/);
		await expect(dialog.getByText(m.generatingImageElapsed(), { exact: true })).toBeVisible();
		await expect(dialog.getByRole('progressbar', { name: progress })).toBeVisible();
		await expect(dialog.getByText(m.generatingImageNote())).toBeVisible();
		await expect(cancelGenerationButton(page)).toBeVisible();
		// The dialog replaces the page's own loader: no second bar, label or seconds timer.
		await expect(page.getByRole('progressbar')).toHaveCount(1);
		await expect(page.getByText(m.loadingCreatePanelImage())).toBeHidden();
		await expect(page.getByText(m.elapsedSeconds({ seconds: 0 }), { exact: true })).toBeHidden();
	},
);

// REQ-301-2

Then(
	'focus stays on {string} through Tab, Shift+Tab and Escape',
	async ({ page }, cancel: string) => {
		expect(cancel).toBe(m.cancelGeneration());
		const button = cancelGenerationButton(page);
		await expect(button).toBeFocused();
		await expect(generatingDialog(page)).toHaveAttribute('aria-modal', 'true');
		// Escape twice: Chrome closes a modal on a second Escape even when the first was prevented.
		for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Tab', 'Escape', 'Escape']) {
			await page.keyboard.press(key);
			await expect(button).toBeFocused();
		}
		await expect(generatingDialog(page)).toBeVisible();
	},
);

When('the AI answers', async ({ ctx }) => {
	expect(ctx.release).toBeDefined();
	ctx.release?.();
});

Then(
	/^the dialog closes, the new image shows with no error, and focus is on ("Generate new image"|the panel's heading)$/,
	async ({ page, ctx }, focus: string) => {
		await expect(generatingDialog(page)).toBeHidden();
		await expect(panelImages(page).first()).toBeVisible();
		await expect(errorRegion(page)).toBeHidden();
		const target =
			focus === "the panel's heading"
				? await firstPanelHeading(page, comicFrom(ctx).id)
				: page.getByRole('button', { name: m.generateNewImage(), exact: true });
		await expect(target).toBeFocused();
	},
);

// REQ-301-3, REQ-301-4

When('I press {string} in the dialog', async ({ page }, name: string) => {
	expect(name).toBe(m.cancelGeneration());
	await activate(page, cancelGenerationButton(page));
});

const abortedOf = (ctx: Ctx) => ctx.aborted ?? [];

Then('the dialog closes and the browser aborted the request', async ({ page, ctx }) => {
	await expect(generatingDialog(page)).toBeHidden();
	await expect.poll(() => abortedOf(ctx).length).toBe(1);
});

When('I go back', async ({ page }) => {
	await page.goBack();
});

Then(
	'the comic page opens with no prompt, and the browser aborted the request',
	async ({ page, ctx }) => {
		await expect(page).toHaveURL(new RegExp(`/comic/${comicFrom(ctx).id}$`));
		await expect.poll(() => abortedOf(ctx).length).toBe(1);
		expect(ctx.prompts).toEqual([]);
	},
);

Then(
	'panel 1 is as it was, with no error and nothing to restore, also after a reload',
	async ({ page, ctx }) => {
		const comic = comicFrom(ctx);
		if (!page.url().endsWith(panelUrl(comic))) {
			await gotoHydrated(page, panelUrl(comic));
		}
		for (const reload of [false, true]) {
			if (reload) {
				await gotoHydrated(page, panelUrl(comic));
			}
			await expect(generatingDialog(page)).toBeHidden();
			await expect(panelImages(page)).toHaveCount(2);
			await expect(errorRegion(page)).toBeHidden();
			await expect(page.getByRole('button', { name: m.restorePreviousImage() })).toBeHidden();
			expect(await storedImage(page, comic)).toEqual(ctx.panelImage);
			expect(await storedFiles(page)).toEqual(ctx.filesBefore);
		}
	},
);

// REQ-301-5

Then(
	'{string} is in a live region once, and the timer ticks outside any live region',
	async ({ page }, announcementText: string) => {
		expect(announcementText).toBe(m.generatingImageAnnouncement());
		const announcement = generatingDialog(page).getByText(announcementText, { exact: true });
		await expect(announcement).toHaveCount(1);
		const live =
			'[role="status"], [role="alert"], [role="log"], [aria-live]:not([aria-live="off"])';
		expect(await announcement.evaluate((el, selector) => !!el.closest(selector), live)).toBe(true);
		await expect(timer(page)).toHaveAttribute('role', 'timer');
		expect(await timer(page).evaluate((el, selector) => !!el.closest(selector), live)).toBe(false);
		// The timer keeps ticking without adding to what is announced.
		await expect(timer(page)).not.toHaveText('0:00');
		await expect(announcement).toHaveCount(1);
	},
);

// REQ-301-6

Then("the dialog's spinner turns once every {float} s", async ({ page }, seconds: number) => {
	const durations = await generatingDialog(page).evaluate((dialog) =>
		dialog
			.getAnimations({ subtree: true })
			.map((animation) => Number(animation.effect?.getTiming().duration)),
	);
	const expected = seconds * 1000;
	expect(durations).toContain(expected);
	expect(durations).not.toContain(expected === 1000 ? 2400 : 1000);
});
