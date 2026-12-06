import { m } from '#lib/paraglide/messages.js';
import { expect, type Page } from '@playwright/test';
import { comicFrom, Given, Then, When } from '../../../../../../tests/e2e/bdd';
import { gotoHydrated } from '../../../../../../tests/e2e/gotoHydrated';
import { activate } from '../../../../../../tests/e2e/keyboard';

// The prompt isn't visible in the UI. The mock gateway gives no image to a request
// without the rule (testing.md, "AI is always mocked"), so an image proves the request had it.

async function openFirstPanel(page: Page, comicId: string, panelId: string) {
	await gotoHydrated(page, `/comic/${comicId}/${panelId}`);
}

function firstPanelId(ctx: Parameters<typeof comicFrom>[0]): string {
	const panel = comicFrom(ctx).panels[0];
	if (!panel) {
		throw new Error('The comic has no first panel');
	}
	return panel.id;
}

/** Removes every item: each button is named with its number, and the list renumbers after a removal. */
async function removeAll(page: Page, nameOf: (number: number) => string) {
	const first = page.getByRole('button', { name: nameOf(1), exact: true });
	const numbered = (number: number) =>
		page.getByRole('button', { name: nameOf(number), exact: true });
	let count = 0;
	while ((await numbered(count + 1).count()) > 0) {
		count += 1;
	}
	for (let left = count; left > 0; left--) {
		await activate(page, first);
		await expect(numbered(left)).toHaveCount(0);
	}
}

Given('its first panel has no captions or speech', async ({ page, ctx }) => {
	await openFirstPanel(page, comicFrom(ctx).id, firstPanelId(ctx));
	await removeAll(page, (number) => m.deleteCaption({ number }));
	await removeAll(page, (number) => m.deleteDialogue({ number }));
});

// One action, whether or not the panel was emptied first.
for (const phrase of ['I add an image to its first panel', 'I add an image to that panel']) {
	When(phrase, async ({ page, ctx }) => {
		const comicId = comicFrom(ctx).id;
		await openFirstPanel(page, comicId, firstPanelId(ctx));
		await activate(page, page.getByRole('button', { name: m.addImage() }));
	});
}

When('I add a cover', async ({ page }) => {
	await activate(page, page.getByRole('button', { name: m.addCover(), exact: true }));
});

const PANEL_ROOM =
	'the image request asks to keep the top-left quarter and the bottom band free of faces, heads and key action, with only background there';
const PANEL_ROOM_AGAIN =
	'the image request still asks to keep the top-left quarter and the bottom band clear';

for (const step of [PANEL_ROOM, PANEL_ROOM_AGAIN]) {
	Then(step, async ({ page }) => {
		await expect(page.getByRole('img', { name: 'mock alt text' }).first()).toBeVisible();
		await expect(page.getByRole('alert')).toHaveCount(0);
	});
}

Then(
	'the cover request asks to keep the top-left corner free of faces, heads and key action, with only background there',
	async ({ page }) => {
		await expect(page.getByRole('button', { name: m.addCover(), exact: true })).toHaveCount(0);
		await expect(page.getByRole('alert')).toHaveCount(0);
	},
);
